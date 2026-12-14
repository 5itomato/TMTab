import type { QuickLink, QuickLinkItem } from '@/features/quick-links/types'
import { normalizeQuickLinks } from '@/features/quick-links/services/link-operations'
import { DEFAULT_SETTINGS } from '@/shared/constants/defaults'
import { STORAGE_KEYS } from '@/shared/constants/storage-keys'
import { getDataRepository, type DataRepository } from '@/shared/services/data-repository'
import { asRecord, normalizeStoredSettings } from '@/shared/services/settings-model'
import type { Settings } from '@/shared/types/settings'
import {
  MAX_BACKUP_FILE_BYTES,
  MAX_BACKUP_IMAGE_BYTES,
  createBackupEnvelope,
  encodeBackupAsset,
  getValidatedBackup,
  referencedAssetIds,
  type BackupFile,
  type ParsedBackup,
} from './backup-model'

function newId(reserved: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const id = crypto.randomUUID()
    if (!reserved.has(id)) {
      reserved.add(id)
      return id
    }
  }
  throw new Error('无法准备新的恢复数据，请重试。')
}

function itemIds(items: readonly QuickLinkItem[]): string[] {
  return items.flatMap((item) =>
    item.kind === 'folder' ? [item.id, ...item.children.map((child) => child.id)] : [item.id],
  )
}

export function createBackupService(repository: DataRepository = getDataRepository()) {
  return {
    async exportBackup(): Promise<BackupFile> {
      // Finish any old-format migration before taking one consistent snapshot under the lock.
      await Promise.all([repository.loadSettings(), repository.loadQuickLinks()])
      const snapshot = await repository.adapter.transaction(async (transaction) => {
        const settings = normalizeStoredSettings(await transaction.read(STORAGE_KEYS.SETTINGS))
        const items = normalizeQuickLinks(await transaction.read(STORAGE_KEYS.QUICK_LINKS))
        const assets = new Map<string, Blob>()
        let bytes = 0
        for (const id of referencedAssetIds(settings, items)) {
          const blob = await repository.assets.get(id)
          if (!blob) throw new Error('备份引用的本机图片已不可用，请重新上传背景或网站图标后再试。')
          bytes += blob.size
          if (bytes > MAX_BACKUP_IMAGE_BYTES) throw new Error('备份图片总量不能超过 32 MiB。')
          assets.set(id, blob)
        }
        return { settings, items, assets, createdAt: new Date().toISOString() }
      })
      // Blob values are immutable. Encoding and image validation never hold the metadata lock.
      const assets = []
      for (const [id, blob] of snapshot.assets) assets.push(await encodeBackupAsset(id, blob))
      const file = createBackupEnvelope(
        snapshot.settings,
        snapshot.items,
        assets,
        snapshot.createdAt,
      )
      if (new Blob([JSON.stringify(file)]).size > MAX_BACKUP_FILE_BYTES) {
        throw new Error('备份文件不能超过 50 MiB。')
      }
      return file
    },

    async importBackup(parsed: ParsedBackup): Promise<void> {
      const snapshot = getValidatedBackup(parsed)
      const imageIds = new Map<string, string>()
      const created: string[] = []
      const reserved = new Set<string>([...snapshot.assets.keys(), ...itemIds(snapshot.items)])
      let committed = false
      let previousImages = new Set<string>()
      try {
        for (const [oldId, blob] of snapshot.assets) {
          let id: string | undefined
          // Never overwrite an existing image, even if a generated identifier collides.
          for (let attempt = 0; attempt < 20; attempt += 1) {
            const candidate = newId(reserved)
            if (!(await repository.assets.get(candidate))) {
              id = candidate
              break
            }
          }
          if (!id) throw new Error('无法准备新的图片存储位置，请重试。')
          created.push(id)
          await repository.assets.put(blob, id)
          imageIds.set(oldId, id)
        }
        await repository.adapter.transaction(async (transaction) => {
          const rawSettings = await transaction.read(STORAGE_KEYS.SETTINGS)
          const rawLinks = await transaction.read(STORAGE_KEYS.QUICK_LINKS)
          let current: Settings = DEFAULT_SETTINGS
          // An explicitly confirmed restore can recover corrupted current metadata. If its
          // references cannot be understood, keep those old assets rather than deleting them.
          try {
            current = normalizeStoredSettings(rawSettings)
            const currentItems = normalizeQuickLinks(rawLinks)
            previousImages = referencedAssetIds(current, currentItems)
            itemIds(currentItems).forEach((id) => reserved.add(id))
          } catch {
            /* Retain unknown old image references during recovery. */
          }
          const remapLink = (link: QuickLink): QuickLink => ({
            ...link,
            id: newId(reserved),
            ...(link.iconAssetId ? { iconAssetId: imageIds.get(link.iconAssetId)! } : {}),
          })
          const items: QuickLinkItem[] = snapshot.items.map((item) =>
            item.kind === 'folder'
              ? { ...item, id: newId(reserved), children: item.children.map(remapLink) }
              : remapLink(item),
          )
          const next: Settings = {
            ...snapshot.settings,
            weather: { ...snapshot.settings.weather, enabled: false },
            background: {
              ...snapshot.settings.background,
              ...(snapshot.settings.background.assetId
                ? { assetId: imageIds.get(snapshot.settings.background.assetId)! }
                : {}),
            },
          }
          const migration = asRecord(await transaction.read(STORAGE_KEYS.MIGRATION))
          await repository.appearanceSync.saveIn(
            transaction,
            current,
            next,
            {
              [STORAGE_KEYS.QUICK_LINKS]: { schemaVersion: 2, items },
              [STORAGE_KEYS.MIGRATION]: { ...migration, settings: true, quickLinks: true },
              [STORAGE_KEYS.RESTORE_EPOCH]: newId(reserved),
            },
            true,
          )
        })
        committed = true
      } finally {
        if (!committed) {
          // All identifiers were newly allocated and no metadata transaction committed.
          await Promise.allSettled(created.map((id) => repository.assets.remove(id)))
        }
      }
      // Cleanup can race a later user edit. Recheck references under the repository lock,
      // and never report a durable successful restore as failed because cleanup is unavailable.
      await Promise.allSettled([...previousImages].map((id) => repository.removeUnusedAsset(id)))
    },
  }
}
