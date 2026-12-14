import { getAssetStore } from '@/shared/services/asset-store'
import {
  cacheStartupImage,
  readFirstFrameImage,
  readVisibleIcon,
  retainRuntimeImage,
} from '@/shared/services/startup-images'
import type { QuickLinkItem } from '../types'

const inFlight = new Map<string, Promise<void>>()

function warmIcon(assetId: string): Promise<void> {
  const visible = readVisibleIcon(assetId) ?? readFirstFrameImage(assetId)
  if (visible) {
    // Retain existing sources before any concurrent warming write can evict them.
    retainRuntimeImage(assetId, visible)
    return Promise.resolve()
  }
  const existing = inFlight.get(assetId)
  if (existing) return existing
  // Defer the store read until the shared promise is registered, including when
  // a storage implementation throws synchronously instead of rejecting.
  const operation = Promise.resolve().then(async () => {
    try {
      const blob = await getAssetStore().get(assetId)
      if (blob) retainRuntimeImage(assetId, (await cacheStartupImage(assetId, blob)) ?? blob)
    } catch {
      // Warming is disposable; the interactive image loader reports recovery errors.
    } finally {
      inFlight.delete(assetId)
    }
  })
  inFlight.set(assetId, operation)
  return operation
}

/** Fill missing full-resolution custom icons after the initial markup is hydrated. */
export async function warmStartupIcons(items: readonly QuickLinkItem[]): Promise<void> {
  const ids = new Set<string>()
  for (const item of items) {
    for (const link of item.kind === 'folder' ? item.children : [item]) {
      if (link.iconAssetId && link.iconSource !== 'auto') ids.add(link.iconAssetId)
    }
  }
  await Promise.all([...ids].map(warmIcon))
}
