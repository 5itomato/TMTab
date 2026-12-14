import { DEFAULT_QUICK_LINKS, DEFAULT_SETTINGS } from '../constants/defaults'
import { STORAGE_KEYS } from '../constants/storage-keys'
import type { SettingsPatch, SettingsUpdate } from '../types/settings'
import type { QuickLinkItem } from '@/features/quick-links/types'
import { normalizeQuickLinks } from '@/features/quick-links/services/link-operations'
import { getDataRepository } from './data-repository'
import { normalizeSettings, normalizeStoredSettings } from './settings-model'
import { getStorageAdapter } from './storage-adapter'
import { StorageResource } from './storage-resource'
import { pendingOperations } from './pending-operations'
import { readStartupSettings } from './startup-appearance'
import { readStartupLinks, cacheStartupLinks } from '@/features/quick-links/services/startup-links'
import { getFirstFrame } from './first-frame'

const firstFrame = getFirstFrame()

export const settingsResource = new StorageResource({
  key: STORAGE_KEYS.SETTINGS,
  defaultValue: normalizeSettings(
    firstFrame
      ? (firstFrame.settings ?? DEFAULT_SETTINGS)
      : (readStartupSettings() ?? DEFAULT_SETTINGS),
  ),
  adapter: getStorageAdapter,
  normalize: normalizeStoredSettings,
  initialize: () => getDataRepository().loadLocalSettings(),
})

export const quickLinksResource = new StorageResource<QuickLinkItem[]>({
  key: STORAGE_KEYS.QUICK_LINKS,
  defaultValue:
    getFirstFrame()?.links ??
    readStartupLinks() ??
    DEFAULT_QUICK_LINKS.map((link) => ({ ...link })),
  adapter: getStorageAdapter,
  normalize: normalizeQuickLinks,
  initialize: () => getDataRepository().loadQuickLinks(),
})

const firstSettings = settingsResource.getSnapshot()
const firstLinks = quickLinksResource.getSnapshot()
export const getSettingsFirstSnapshot = () => firstSettings
export const getQuickLinksFirstSnapshot = () => firstLinks

if (typeof window !== 'undefined')
  quickLinksResource.subscribe(() => {
    const snapshot = quickLinksResource.getSnapshot()
    if (!snapshot.isLoading && !snapshot.isSaving && !snapshot.error)
      cacheStartupLinks(snapshot.value)
  })

function cancelPendingBackground(patch: SettingsPatch): void {
  if (
    patch.background &&
    ['mode', 'builtinId', 'assetId'].some((key) => key in patch.background!)
  ) {
    pendingOperations.cancel('background')
  }
}

export async function updateAppSettings(update: SettingsUpdate): Promise<void> {
  // Existing object patches cancel in-flight uploads immediately, before acquiring the lock.
  if (typeof update !== 'function') cancelPendingBackground(update)
  await settingsResource.run(() =>
    getDataRepository().updateSettings((current) => {
      if (typeof update !== 'function') return update
      const patch = update(current)
      cancelPendingBackground(patch)
      return patch
    }),
  )
}
