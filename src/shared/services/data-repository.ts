import { DEFAULT_QUICK_LINKS, DEFAULT_SETTINGS } from '../constants/defaults'
import { STORAGE_KEYS } from '../constants/storage-keys'
import type { Settings, SettingsPatch } from '../types/settings'
import type { QuickLinkItem, QuickLinksRecord } from '@/features/quick-links/types'
import { normalizeQuickLinks } from '@/features/quick-links/services/link-operations'
import { getAssetStore, type AssetStore } from './asset-store'
import { AppearanceSync } from './appearance-sync'
import { legacyAssetId, legacyDataUrlToBlob } from './image-processing'
import { applySettingsPatch, asRecord, normalizeStoredSettings } from './settings-model'
import { getStorageAdapter, type StorageAdapter, type StorageTransaction } from './storage-adapter'

interface MigrationState {
  readonly settings?: boolean
  readonly quickLinks?: boolean
}

export interface DataRepository {
  readonly adapter: StorageAdapter
  readonly assets: AssetStore
  readonly appearanceSync: AppearanceSync
  /** Local authority and required legacy migration, without appearance synchronization. */
  loadLocalSettings(): Promise<Settings>
  loadSettings(): Promise<Settings>
  loadQuickLinks(): Promise<QuickLinkItem[]>
  updateSettings(
    patch: SettingsPatch | ((current: Settings) => SettingsPatch),
    canCommit?: (transaction: StorageTransaction) => boolean | Promise<boolean>,
  ): Promise<Settings>
  updateQuickLinks(
    update: (items: QuickLinkItem[]) => QuickLinkItem[],
    canCommit?: () => boolean,
  ): Promise<QuickLinkItem[]>
  removeUnusedAsset(id: string | undefined): Promise<void>
}

export function createDataRepository(adapter: StorageAdapter, assets: AssetStore): DataRepository {
  const appearanceSync = new AppearanceSync(adapter)
  async function preserve(transaction: StorageTransaction, key: string, original: unknown) {
    const backup =
      (await transaction.read<Record<string, unknown>>(STORAGE_KEYS.LEGACY_BACKUP)) ?? {}
    if (!(key in backup) && original !== undefined) {
      await transaction.write(STORAGE_KEYS.LEGACY_BACKUP, { ...backup, [key]: original })
    }
  }

  async function importLegacyImage(value: string): Promise<string> {
    const blob = legacyDataUrlToBlob(value)
    const id = await legacyAssetId(value)
    if (!(await assets.get(id))) await assets.put(blob, id)
    return id
  }

  async function mark(
    transaction: StorageTransaction,
    key: keyof MigrationState,
    state: MigrationState,
  ) {
    if (!state[key]) await transaction.write(STORAGE_KEYS.MIGRATION, { ...state, [key]: true })
  }

  async function settingsIn(transaction: StorageTransaction): Promise<Settings> {
    const records = await transaction.readMany([STORAGE_KEYS.SETTINGS, STORAGE_KEYS.MIGRATION])
    const local = records[STORAGE_KEYS.SETTINGS]
    const state = (records[STORAGE_KEYS.MIGRATION] as MigrationState | undefined) ?? {}
    const source =
      local !== undefined
        ? local
        : state.settings
          ? undefined
          : await adapter.readLegacy<unknown>(STORAGE_KEYS.SETTINGS)
    if (source === undefined) {
      const defaults = structuredClone(DEFAULT_SETTINGS)
      await transaction.write(STORAGE_KEYS.SETTINGS, defaults)
      await mark(transaction, 'settings', state)
      return defaults
    }
    const normalized = normalizeStoredSettings(source)
    const record = asRecord(source)
    if (record.schemaVersion === 1) {
      if (local === undefined) await transaction.write(STORAGE_KEYS.SETTINGS, normalized)
      await mark(transaction, 'settings', state)
      return normalized
    }
    let next = normalized
    if (next.background.mode === 'image' && !next.background.assetId) {
      const oldImage = await transaction.read<unknown>(STORAGE_KEYS.BACKGROUND_IMAGE)
      if (typeof oldImage === 'string') {
        const assetId = await importLegacyImage(oldImage)
        next = applySettingsPatch(next, { background: { assetId } })
      } else if (oldImage === undefined) {
        next = applySettingsPatch(next, { background: { mode: 'builtin' } })
      } else {
        throw new Error('旧背景数据无法读取，原始记录已保留，请重试。')
      }
    }
    // The legacy image key and sync records are retained. A local record is backed up before replacement.
    await preserve(transaction, local === undefined ? 'syncSettings' : 'localSettings', source)
    await transaction.write(STORAGE_KEYS.SETTINGS, next)
    await mark(transaction, 'settings', state)
    return next
  }

  function linksRecord(items: readonly QuickLinkItem[]): QuickLinksRecord {
    return { schemaVersion: 2, items }
  }

  async function convertLegacyLink(item: unknown): Promise<Record<string, unknown>> {
    const link = asRecord(item)
    if (typeof link.customIconDataUrl === 'string' && !link.iconAssetId) {
      return { ...link, iconAssetId: await importLegacyImage(link.customIconDataUrl) }
    }
    return link
  }

  async function linksIn(transaction: StorageTransaction): Promise<QuickLinkItem[]> {
    const records = await transaction.readMany([STORAGE_KEYS.QUICK_LINKS, STORAGE_KEYS.MIGRATION])
    const local = records[STORAGE_KEYS.QUICK_LINKS]
    const state = (records[STORAGE_KEYS.MIGRATION] as MigrationState | undefined) ?? {}
    const source =
      local !== undefined
        ? local
        : state.quickLinks
          ? []
          : await adapter.readLegacy<unknown>(STORAGE_KEYS.QUICK_LINKS)
    if (source === undefined) {
      const defaults = normalizeQuickLinks({ schemaVersion: 2, items: DEFAULT_QUICK_LINKS })
      await transaction.write(STORAGE_KEYS.QUICK_LINKS, linksRecord(defaults))
      await mark(transaction, 'quickLinks', state)
      return defaults
    }
    // Validate first. Future versions and malformed trees must never be rewritten as empty lists.
    const normalized = normalizeQuickLinks(source)
    if (!Array.isArray(source)) {
      if (
        local === undefined ||
        JSON.stringify(asRecord(source).items) !== JSON.stringify(normalized)
      )
        await transaction.write(STORAGE_KEYS.QUICK_LINKS, linksRecord(normalized))
      await mark(transaction, 'quickLinks', state)
      return normalized
    }
    const converted: unknown[] = []
    for (const item of source) {
      const entry = asRecord(item)
      if (entry.kind === 'folder') {
        const children: unknown[] = []
        for (const child of entry.children as unknown[]) {
          children.push(await convertLegacyLink(child))
        }
        converted.push({ ...entry, children })
      } else {
        converted.push(await convertLegacyLink(item))
      }
    }
    const next = normalizeQuickLinks(converted)
    const backup =
      (await transaction.read<Record<string, unknown>>(STORAGE_KEYS.LEGACY_BACKUP)) ?? {}
    const originalKey = local === undefined ? 'syncQuickLinks' : 'localQuickLinks'
    const upgradeKey = local === undefined ? 'syncQuickLinksV1' : 'localQuickLinksV1'
    let nextBackup = backup
    if (!state.quickLinks && !(originalKey in nextBackup)) {
      nextBackup = { ...nextBackup, [originalKey]: source }
    }
    // Retain a distinct upgrade snapshot only when the earlier backup has different contents.
    // Inline legacy icons can be large enough that duplicating the same input exceeds quota.
    if (
      !(upgradeKey in nextBackup) &&
      JSON.stringify(nextBackup[originalKey]) !== JSON.stringify(source)
    ) {
      nextBackup = { ...nextBackup, [upgradeKey]: source }
    }
    const writes: Record<string, unknown> = {}
    // Chrome commits the backup with the smaller upgraded record in one quota-checked write.
    // Keep backups first for preview storage, whose fallback writes keys sequentially.
    if (nextBackup !== backup) writes[STORAGE_KEYS.LEGACY_BACKUP] = nextBackup
    writes[STORAGE_KEYS.QUICK_LINKS] = linksRecord(next)
    await transaction.writeMany(writes)
    await mark(transaction, 'quickLinks', state)
    return next
  }

  return {
    adapter,
    assets,
    appearanceSync,
    loadLocalSettings: () => adapter.transaction(settingsIn),
    loadSettings: () =>
      adapter.transaction(async (transaction) =>
        appearanceSync.initializeIn(transaction, await settingsIn(transaction)),
      ),
    loadQuickLinks: () => adapter.transaction(linksIn),
    updateSettings: (patch, canCommit = () => true) =>
      adapter.transaction(async (transaction) => {
        const current = await settingsIn(transaction)
        if (!(await canCommit(transaction))) return current
        const next = applySettingsPatch(
          current,
          typeof patch === 'function' ? patch(current) : patch,
        )
        await appearanceSync.saveIn(transaction, current, next)
        return next
      }),
    updateQuickLinks: (update, canCommit = () => true) =>
      adapter.transaction(async (transaction) => {
        const current = await linksIn(transaction)
        if (!canCommit()) return current
        const next = normalizeQuickLinks(linksRecord(update(current)))
        await transaction.write(STORAGE_KEYS.QUICK_LINKS, linksRecord(next))
        return next
      }),
    async removeUnusedAsset(id) {
      if (!id) return
      await adapter.transaction(async (transaction) => {
        const settings = await transaction.read<Settings>(STORAGE_KEYS.SETTINGS)
        const items = normalizeQuickLinks(await transaction.read<unknown>(STORAGE_KEYS.QUICK_LINKS))
        if (
          settings?.background?.assetId !== id &&
          !items.some((item) =>
            item.kind === 'folder'
              ? item.children.some((link) => link.iconAssetId === id)
              : item.iconAssetId === id,
          )
        ) {
          await assets.remove(id)
        }
      })
    },
  }
}

let repository: DataRepository | undefined
export function getDataRepository(): DataRepository {
  repository ??= createDataRepository(getStorageAdapter(), getAssetStore())
  return repository
}
