import {
  APPEARANCE_FIELDS as FIELDS,
  APPEARANCE_SYNC_FIELDS,
  APPEARANCE_SYNC_KEYS,
  settingsWith,
  valuesFrom,
  type AppearanceSyncValues,
} from './appearance-sync-fields'
import { STORAGE_KEYS } from '../constants/storage-keys'
import type { Settings } from '../types/settings'
import { asRecord, normalizeSettings } from './settings-model'
import {
  toError,
  withWriteLock,
  type StorageAdapter,
  type StorageTransaction,
} from './storage-adapter'

export { APPEARANCE_SYNC_KEYS } from './appearance-sync-fields'

type Pending = Partial<AppearanceSyncValues>
const SYNC_KEYS = Object.values(APPEARANCE_SYNC_KEYS)

const COMMIT_DELAY = 500
// Shared in local storage across tabs: below both Chrome's per-minute and per-hour write quotas.
const WRITE_INTERVAL = 2_500
const MAX_RETRY_DELAY = 60_000
const READ_TIMEOUT = 1_000
const SYNC_LOCK = 'tmt-tab:appearance-sync:v1'

interface SyncState {
  readonly schemaVersion: 1
  readonly pending: Pending
  readonly nextWriteAt: number
  readonly failures: number
}

interface ReconciledSettings {
  readonly settings: Settings
  readonly upload?: Pending
}

type RemoteSnapshot = { readonly values: Record<string, unknown> } | { readonly error: unknown }

export interface AppearanceSyncSnapshot {
  /** idle means Chrome accepted the changes; Chrome does not expose cloud-delivery confirmation. */
  readonly status: 'unavailable' | 'idle' | 'pending' | 'retrying'
  readonly error: string | null
}

function stateFrom(value: unknown): SyncState {
  const record = asRecord(value)
  const candidate = asRecord(record.pending)
  const pending: Pending = {}
  for (const field of FIELDS) {
    const value = APPEARANCE_SYNC_FIELDS[field].normalize(candidate[field])
    if (value !== undefined) pending[field] = value
  }
  return {
    schemaVersion: 1,
    pending,
    nextWriteAt:
      typeof record.nextWriteAt === 'number' && Number.isFinite(record.nextWriteAt)
        ? Math.max(0, Math.min(Date.now() + MAX_RETRY_DELAY, record.nextWriteAt))
        : 0,
    failures:
      typeof record.failures === 'number' && Number.isFinite(record.failures)
        ? Math.max(0, Math.min(8, Math.floor(record.failures)))
        : 0,
  }
}

function hasPending(state: SyncState): boolean {
  return Object.keys(state.pending).length > 0
}

/** Local settings are authoritative while an edit is pending; only allowlisted appearance values leave the device. */
export class AppearanceSync {
  private observing = false
  private initialized = false
  private disposed = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private running: Promise<void> | undefined
  private refreshRequested = false
  private stopRemote?: () => void
  private stopLocal?: () => void
  private listeners = new Set<() => void>()
  private snapshot: AppearanceSyncSnapshot
  private readonly adapter: StorageAdapter

  constructor(adapter: StorageAdapter) {
    this.adapter = adapter
    this.snapshot = { status: adapter.sync ? 'idle' : 'unavailable', error: null }
  }

  getSnapshot = (): AppearanceSyncSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private setStatus(status: AppearanceSyncSnapshot['status'], error: string | null = null) {
    if (this.snapshot.status === status && this.snapshot.error === error) return
    this.snapshot = { status, error }
    this.listeners.forEach((listener) => {
      try {
        listener()
      } catch {
        // A view subscriber cannot turn a durable local save into a failed operation.
      }
    })
  }

  private schedule(delay = COMMIT_DELAY) {
    if (this.disposed || !this.adapter.sync) return
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = setTimeout(
      () => {
        this.timer = undefined
        if (this.observing) void this.flush()
        else this.start()
      },
      Math.max(0, delay),
    )
  }

  /** Start background synchronization after the page has displayed its local settings. */
  start(): void {
    if (this.disposed || this.observing || !this.adapter.sync) return
    try {
      this.observeChanges()
      this.schedule(0)
    } catch (error) {
      this.setStatus('retrying', toError(error).message)
      this.schedule(WRITE_INTERVAL)
    }
  }

  /** Explicit full loads retain their initial sync merge; the startup path calls start later. */
  async initializeIn(transaction: StorageTransaction, settings: Settings): Promise<Settings> {
    if (this.disposed || !this.adapter.sync || this.initialized) return settings
    try {
      this.observeChanges()
      return (await this.reconcileIn(transaction, settings, false, await this.readRemote()))
        .settings
    } catch (error) {
      // A sync or outbox failure must never make a valid local settings record unavailable.
      this.setStatus('retrying', toError(error).message)
      this.schedule(WRITE_INTERVAL)
      return settings
    } finally {
      if (this.observing) this.initialized = true
    }
  }

  private observeChanges(): void {
    if (!this.adapter.sync || this.observing || this.disposed) return
    const stopRemote = this.adapter.sync.subscribe(SYNC_KEYS, () => this.schedule(0))
    try {
      this.stopLocal = this.adapter.subscribe(STORAGE_KEYS.APPEARANCE_SYNC_STATE, (value) => {
        const state = stateFrom(value)
        if (hasPending(state) || state.failures > 0) {
          this.setStatus(
            state.failures ? 'retrying' : 'pending',
            state.failures ? this.snapshot.error : null,
          )
          this.schedule(Math.max(COMMIT_DELAY, state.nextWriteAt - Date.now()))
        } else {
          this.setStatus('idle')
        }
      })
      this.stopRemote = stopRemote
      this.observing = true
    } catch (error) {
      stopRemote()
      throw error
    }
  }

  /** Save the local edit and its outbox atomically; failed local saves must not later reach sync. */
  async saveIn(
    transaction: StorageTransaction,
    current: Settings,
    next: Settings,
    relatedRecords: Readonly<Record<string, unknown>> = {},
    syncAllAppearance = false,
  ): Promise<void> {
    const writeLocal = () =>
      Object.keys(relatedRecords).length
        ? transaction.writeMany({ ...relatedRecords, [STORAGE_KEYS.SETTINGS]: next })
        : transaction.write(STORAGE_KEYS.SETTINGS, next)
    if (!this.adapter.sync) {
      await writeLocal()
      return
    }
    const before = valuesFrom(current)
    const after = valuesFrom(next)
    const changed = FIELDS.filter((field) => syncAllAppearance || before[field] !== after[field])
    if (!changed.length) {
      await writeLocal()
      return
    }
    const state = stateFrom(await transaction.read(STORAGE_KEYS.APPEARANCE_SYNC_STATE))
    const pending = { ...state.pending }
    changed.forEach((field) => {
      pending[field] = after[field]
    })
    await transaction.writeMany({
      ...relatedRecords,
      [STORAGE_KEYS.SETTINGS]: next,
      [STORAGE_KEYS.APPEARANCE_SYNC_STATE]: { ...state, pending },
    })
    // Restoring a backup can precede the first successful settings load. Observe only
    // after its commit; a subscription failure cannot invalidate the durable restore.
    try {
      this.observeChanges()
    } catch {
      /* The outbox remains available for the next settings load or new tab. */
    }
    this.setStatus(
      state.failures ? 'retrying' : 'pending',
      state.failures ? this.snapshot.error : null,
    )
    this.schedule(Math.max(COMMIT_DELAY, state.nextWriteAt - Date.now()))
  }

  private async retryIn(transaction: StorageTransaction, state: SyncState, error: unknown) {
    const failures = Math.min(state.failures + 1, 8)
    const delay = Math.min(MAX_RETRY_DELAY, WRITE_INTERVAL * 2 ** (failures - 1))
    await transaction.write(STORAGE_KEYS.APPEARANCE_SYNC_STATE, {
      ...state,
      failures,
      nextWriteAt: Date.now() + delay,
    } satisfies SyncState)
    this.setStatus(
      'retrying',
      toError(error, '外观已保存在本机，Chrome 同步暂不可用，将自动重试。').message,
    )
    this.schedule(delay)
  }

  private async readRemote(): Promise<RemoteSnapshot> {
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      const values = await Promise.race([
        this.adapter.sync!.read(SYNC_KEYS),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(
            () => reject(new Error('Chrome 外观同步读取超时，将自动重试。')),
            READ_TIMEOUT,
          )
        }),
      ])
      return { values }
    } catch (error) {
      return { error }
    } finally {
      if (timeout !== undefined) clearTimeout(timeout)
    }
  }

  private async reconcileIn(
    transaction: StorageTransaction,
    settings: Settings,
    upload: boolean,
    remote: RemoteSnapshot,
  ): Promise<ReconciledSettings> {
    const state = stateFrom(await transaction.read(STORAGE_KEYS.APPEARANCE_SYNC_STATE))
    if ('error' in remote) {
      await this.retryIn(transaction, state, remote.error)
      return { settings }
    }

    const values = valuesFrom(settings)
    const pending = { ...state.pending }
    for (const field of FIELDS) {
      const raw = remote.values[APPEARANCE_SYNC_KEYS[field]]
      const incoming = APPEARANCE_SYNC_FIELDS[field].normalize(raw)
      if (pending[field] !== undefined) {
        values[field] = pending[field]
        // This snapshot can predate a new pending edit, even if its value matches.
        // Only a completed upload may acknowledge that edit.
      } else if (incoming !== undefined) {
        values[field] = incoming
      } else if (raw === undefined) {
        // Seed only missing cloud keys; never replace a different device's saved preferences with defaults.
        pending[field] = values[field]
      }
    }
    const next = settingsWith(settings, values)
    const nextState: SyncState = {
      ...state,
      pending,
      failures: Object.keys(pending).length ? state.failures : 0,
    }
    const writes: Record<string, unknown> = {}
    if (JSON.stringify(next) !== JSON.stringify(settings)) writes[STORAGE_KEYS.SETTINGS] = next
    if (JSON.stringify(nextState) !== JSON.stringify(state))
      writes[STORAGE_KEYS.APPEARANCE_SYNC_STATE] = nextState
    if (Object.keys(writes).length) await transaction.writeMany(writes)

    if (!hasPending(nextState)) {
      this.setStatus('idle')
      return { settings: next }
    }
    this.setStatus(
      nextState.failures ? 'retrying' : 'pending',
      nextState.failures ? this.snapshot.error : null,
    )
    if (!upload || Date.now() < state.nextWriteAt) {
      this.schedule(Math.max(COMMIT_DELAY, state.nextWriteAt - Date.now()))
      return { settings: next }
    }

    const attempt: SyncState = { ...nextState, nextWriteAt: Date.now() + WRITE_INTERVAL }
    await transaction.write(STORAGE_KEYS.APPEARANCE_SYNC_STATE, attempt)
    return { settings: next, upload: pending }
  }

  /** Keep uploads ordered across tabs without holding up local edits or new-tab initialization. */
  private async upload(pending: Pending): Promise<void> {
    const payload: Record<string, number | string | null> = {}
    for (const field of FIELDS)
      if (pending[field] !== undefined) payload[APPEARANCE_SYNC_KEYS[field]] = pending[field]
    try {
      // Chrome storage writes cannot be cancelled. Retain the sync lock until this settles,
      // so a late old write cannot land after a newer upload; the metadata lock is free.
      await this.adapter.sync!.write(payload)
    } catch (error) {
      await this.adapter.transaction(async (transaction) => {
        const current = stateFrom(await transaction.read(STORAGE_KEYS.APPEARANCE_SYNC_STATE))
        await this.retryIn(transaction, current, error)
      })
      return
    }
    await this.adapter.transaction(async (transaction) => {
      const current = stateFrom(await transaction.read(STORAGE_KEYS.APPEARANCE_SYNC_STATE))
      const remaining = { ...current.pending }
      for (const field of FIELDS) {
        // A different local value may have been saved while Chrome accepted this upload.
        if (pending[field] !== undefined && remaining[field] === pending[field]) {
          delete remaining[field]
        }
      }
      const next: SyncState = { ...current, pending: remaining, failures: 0 }
      await transaction.write(STORAGE_KEYS.APPEARANCE_SYNC_STATE, next)
      this.setStatus(hasPending(next) ? 'pending' : 'idle')
      if (hasPending(next)) this.schedule(Math.max(COMMIT_DELAY, next.nextWriteAt - Date.now()))
    })
  }

  /** Retry pending work or refresh remote values; respects the shared write budget. */
  async flush(): Promise<void> {
    if (this.disposed || !this.observing || !this.adapter.sync) return
    if (this.running) {
      this.refreshRequested = true
      return this.running
    }
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
    this.running = withWriteLock(async () => {
      if (this.disposed) return
      // Only the sync lock is held during Chrome IPC. Other tabs can load local records
      // and edit their outbox while this remote snapshot is pending.
      const remote = await this.readRemote()
      if (this.disposed) return
      const reconciled = await this.adapter.transaction(async (transaction) => {
        const raw = await transaction.read(STORAGE_KEYS.SETTINGS)
        if (raw === undefined) return
        if (asRecord(raw).schemaVersion !== 1) return
        // Re-read local settings and pending edits after the remote read. New local
        // edits must win over values captured before they committed.
        const result = await this.reconcileIn(transaction, normalizeSettings(raw), true, remote)
        this.initialized = true
        return result
      })
      if (reconciled?.upload) await this.upload(reconciled.upload)
    }, SYNC_LOCK).catch((error: unknown) => {
      this.setStatus('retrying', toError(error).message)
      this.schedule(WRITE_INTERVAL)
    })
    try {
      await this.running
    } finally {
      this.running = undefined
      if (this.refreshRequested) {
        this.refreshRequested = false
        this.schedule(0)
      }
    }
  }

  dispose(): void {
    this.disposed = true
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.stopRemote?.()
    this.stopLocal?.()
    this.listeners.clear()
  }
}
