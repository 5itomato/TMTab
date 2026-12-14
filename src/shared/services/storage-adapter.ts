export interface StorageTransaction {
  read<T>(key: string): Promise<T | undefined>
  /** Read related records in one storage request, while the metadata lock is held. */
  readMany(keys: readonly string[]): Promise<Record<string, unknown>>
  write<T>(key: string, value: T): Promise<void>
  /** Commit related local metadata together before notifying consumers. */
  writeMany(values: Record<string, unknown>): Promise<void>
  remove(key: string): Promise<void>
}

export type StorageListener<T> = (value: T | undefined, error?: Error) => void

/** Optional capability; normal application records always use the local adapter. */
export interface SyncStorageArea {
  read(keys: readonly string[]): Promise<Record<string, unknown>>
  write(values: Record<string, unknown>): Promise<void>
  subscribe(keys: readonly string[], listener: () => void): () => void
}

export interface StorageAdapter {
  readonly sync?: SyncStorageArea
  read<T>(key: string): Promise<T | undefined>
  write<T>(key: string, value: T): Promise<void>
  remove(key: string): Promise<void>
  update<T>(key: string, updater: (current: T | undefined) => T | Promise<T>): Promise<T>
  transaction<T>(operation: (transaction: StorageTransaction) => Promise<T>): Promise<T>
  subscribe<T>(key: string, listener: StorageListener<T>): () => void
  readLegacy<T>(key: string): Promise<T | undefined>
}

export const METADATA_LOCK = 'tmt-tab:metadata:v1'
const localQueues = new Map<string, Promise<unknown>>()

/** Chrome extension pages and localhost share this origin-wide Web Lock across tabs. */
export async function withWriteLock<T>(
  operation: () => Promise<T>,
  name = METADATA_LOCK,
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(name, { mode: 'exclusive' }, operation)
  }
  // In-memory tests and non-secure previews have no Web Locks. Extension pages always do.
  const previous = localQueues.get(name) ?? Promise.resolve()
  const current = previous.catch(() => undefined).then(operation)
  localQueues.set(name, current)
  try {
    return await current
  } finally {
    if (localQueues.get(name) === current) localQueues.delete(name)
  }
}

export function toError(error: unknown, fallback = '本机数据暂时无法保存，请重试。'): Error {
  return error instanceof Error ? error : new Error(typeof error === 'string' ? error : fallback)
}

interface StorageBackend extends StorageTransaction {
  readonly sync?: SyncStorageArea
  subscribe<T>(key: string, listener: StorageListener<T>): () => void
  readLegacy<T>(key: string): Promise<T | undefined>
}

function wrapBackend(backend: StorageBackend): StorageAdapter {
  return {
    sync: backend.sync,
    read: <T>(key: string) => backend.read<T>(key),
    readLegacy: <T>(key: string) => backend.readLegacy<T>(key),
    subscribe: <T>(key: string, listener: StorageListener<T>) => backend.subscribe(key, listener),
    write: <T>(key: string, value: T) => withWriteLock(() => backend.write(key, value)),
    remove: (key: string) => withWriteLock(() => backend.remove(key)),
    transaction: <T>(operation: (transaction: StorageTransaction) => Promise<T>) =>
      withWriteLock(() => operation(backend)),
    update: <T>(key: string, updater: (current: T | undefined) => T | Promise<T>) =>
      withWriteLock(async () => {
        const next = await updater(await backend.read<T>(key))
        await backend.write(key, next)
        return next
      }),
  }
}

export function createChromeStorageAdapter(api: typeof chrome.storage): StorageAdapter {
  return wrapBackend({
    sync:
      typeof api.sync?.get === 'function' && typeof api.sync?.set === 'function'
        ? {
            read: (keys) => api.sync.get([...keys]),
            write: (values) => api.sync.set(values),
            subscribe(keys, listener) {
              const onChange = (
                changes: Record<string, chrome.storage.StorageChange>,
                area: string,
              ) => {
                if (area === 'sync' && keys.some((key) => key in changes)) listener()
              }
              api.onChanged.addListener(onChange)
              return () => api.onChanged.removeListener(onChange)
            },
          }
        : undefined,
    async read<T>(key: string) {
      const values = await api.local.get(key)
      return values[key] as T | undefined
    },
    readMany: (keys) => api.local.get([...keys]),
    async write<T>(key: string, value: T) {
      await api.local.set({ [key]: value })
    },
    async writeMany(values) {
      await api.local.set(values)
    },
    async remove(key: string) {
      await api.local.remove(key)
    },
    async readLegacy<T>(key: string) {
      if (!api.sync?.get) return undefined
      const values = await api.sync.get(key)
      return values[key] as T | undefined
    },
    subscribe<T>(key: string, listener: StorageListener<T>) {
      const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        if (area === 'local' && key in changes) listener(changes[key].newValue as T | undefined)
      }
      api.onChanged.addListener(onChange)
      return () => api.onChanged.removeListener(onChange)
    },
  })
}

const PREVIEW_CHANGE = 'tmt-tab:local-storage-change'

export function createLocalStorageAdapter(
  storage: Storage,
  target: Window = window,
): StorageAdapter {
  const parse = <T>(value: string | null): T | undefined =>
    value === null ? undefined : (JSON.parse(value) as T)
  return wrapBackend({
    async read<T>(key: string) {
      return parse<T>(storage.getItem(key))
    },
    async readMany(keys) {
      const values: Record<string, unknown> = {}
      for (const key of keys) {
        const raw = storage.getItem(key)
        if (raw !== null) values[key] = parse(raw)
      }
      return values
    },
    async write<T>(key: string, value: T) {
      const serialized = JSON.stringify(value)
      storage.setItem(key, serialized)
      target.dispatchEvent(new CustomEvent(PREVIEW_CHANGE, { detail: { key, value: serialized } }))
    },
    async writeMany(values) {
      const entries = Object.entries(values).map(([key, value]) => {
        const serialized = JSON.stringify(value)
        if (serialized === undefined) throw new Error('无法保存未定义的本机数据。')
        return { key, serialized, previous: storage.getItem(key) }
      })
      const written: typeof entries = []
      try {
        for (const entry of entries) {
          storage.setItem(entry.key, entry.serialized)
          written.push(entry)
        }
      } catch (error) {
        // Free the new values first, so restoring the original snapshot cannot exceed
        // the quota that the unchanged records fitted before this batch started.
        for (const entry of written) storage.removeItem(entry.key)
        for (const entry of written)
          if (entry.previous !== null) storage.setItem(entry.key, entry.previous)
        throw error
      }
      for (const { key, serialized: value } of entries)
        target.dispatchEvent(new CustomEvent(PREVIEW_CHANGE, { detail: { key, value } }))
    },
    async remove(key: string) {
      storage.removeItem(key)
      target.dispatchEvent(new CustomEvent(PREVIEW_CHANGE, { detail: { key, value: null } }))
    },
    async readLegacy<T>() {
      return undefined as T | undefined
    },
    subscribe<T>(key: string, listener: StorageListener<T>) {
      const notify = (raw: string | null) => {
        try {
          listener(parse<T>(raw))
        } catch (error) {
          listener(undefined, toError(error, '本机数据格式无效，请重试。'))
        }
      }
      const onChange = (event: StorageEvent) => {
        if (event.storageArea !== storage || (event.key !== key && event.key !== null)) return
        try {
          // Storage events are queued. Read the final value instead of briefly exposing
          // an intermediate batch value that may already have been rolled back.
          notify(storage.getItem(key))
        } catch (error) {
          listener(undefined, toError(error))
        }
      }
      const onOwnChange = (event: Event) => {
        const detail = (event as CustomEvent<{ key: string; value: string | null }>).detail
        if (detail.key === key) notify(detail.value)
      }
      target.addEventListener('storage', onChange)
      target.addEventListener(PREVIEW_CHANGE, onOwnChange)
      return () => {
        target.removeEventListener('storage', onChange)
        target.removeEventListener(PREVIEW_CHANGE, onOwnChange)
      }
    },
  })
}

/** Injectable storage for tests; all operations follow the same locking and subscription contract. */
export function createMemoryStorageAdapter(
  initial: Record<string, unknown> = {},
  legacy: Record<string, unknown> = {},
): StorageAdapter {
  const values = new Map(Object.entries(structuredClone(initial)))
  const listeners = new Map<string, Set<StorageListener<unknown>>>()
  const notify = (key: string, value: unknown) =>
    listeners.get(key)?.forEach((listener) => listener(structuredClone(value)))
  return wrapBackend({
    async read<T>(key: string) {
      return structuredClone(values.get(key)) as T | undefined
    },
    async readMany(keys) {
      return structuredClone(
        Object.fromEntries(
          keys.filter((key) => values.has(key)).map((key) => [key, values.get(key)]),
        ),
      )
    },
    async write<T>(key: string, value: T) {
      values.set(key, structuredClone(value))
      notify(key, value)
    },
    async writeMany(entries) {
      const copied = structuredClone(entries)
      for (const [key, value] of Object.entries(copied)) values.set(key, value)
      for (const [key, value] of Object.entries(copied)) notify(key, value)
    },
    async remove(key: string) {
      values.delete(key)
      notify(key, undefined)
    },
    async readLegacy<T>(key: string) {
      return structuredClone(legacy[key]) as T | undefined
    },
    subscribe<T>(key: string, listener: StorageListener<T>) {
      const set = listeners.get(key) ?? new Set<StorageListener<unknown>>()
      set.add(listener as StorageListener<unknown>)
      listeners.set(key, set)
      return () => {
        set.delete(listener as StorageListener<unknown>)
      }
    },
  })
}

let adapter: StorageAdapter | undefined

export function getStorageAdapter(): StorageAdapter {
  if (!adapter) {
    adapter =
      typeof chrome !== 'undefined' && chrome.storage?.local
        ? createChromeStorageAdapter(chrome.storage)
        : createLocalStorageAdapter(window.localStorage)
  }
  return adapter
}
