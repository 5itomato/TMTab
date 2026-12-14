import type { BackgroundSettings } from '../types/settings'
import { getFirstFrame } from './first-frame'

export const STARTUP_IMAGES_CACHE_KEY = 'tmt_startup_images_v1'
// Two million ASCII characters leave room for settings within typical localStorage quotas.
const MAX_CACHE_CHARACTERS = 2 * 1024 * 1024
const RASTER_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i
const RASTER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const runtimeImages = new Map<string, string>()

/** Keep this document's full icon source even when the bounded persistent cache evicts it. */
export function retainRuntimeImage(assetId: string, source: Blob | string): void {
  if (!runtimeImages.has(assetId))
    runtimeImages.set(assetId, typeof source === 'string' ? source : URL.createObjectURL(source))
}
export function readVisibleIcon(assetId?: string): string | undefined {
  return readStartupImage(assetId) ?? (assetId ? runtimeImages.get(assetId) : undefined)
}

interface StartupImage {
  readonly id: string
  readonly url: string
}

let previousRaw: string | null | undefined
let previousImages: StartupImage[] = []

function readImages(): StartupImage[] {
  try {
    const raw = window.localStorage.getItem(STARTUP_IMAGES_CACHE_KEY)
    // Check the raw value on each read so writes from another tab are visible,
    // but scan the potentially large raster payload only when that value changes.
    if (raw === previousRaw) return previousImages
    previousRaw = raw
    previousImages = []
    if (!raw || raw.length > MAX_CACHE_CHARACTERS) return []
    const cache: unknown = JSON.parse(raw)
    if (!cache || typeof cache !== 'object' || !('version' in cache) || cache.version !== 1)
      return []
    if (!('images' in cache) || !Array.isArray(cache.images)) return []
    previousImages = cache.images.filter(
      (image): image is StartupImage =>
        image !== null &&
        typeof image === 'object' &&
        typeof image.id === 'string' &&
        typeof image.url === 'string' &&
        RASTER_DATA_URL.test(image.url),
    )
    return previousImages
  } catch {
    // This disposable cache must never prevent opening a tab or using authoritative assets.
    return []
  }
}

/** Full raster bytes only: no thumbnail-to-original replacement after the first paint. */
export function readStartupImage(assetId?: string): string | undefined {
  return assetId ? readImages().find((image) => image.id === assetId)?.url : undefined
}

/** Hydration must reuse even a missing source captured before another tab changed the cache. */
export function readFirstFrameImage(assetId?: string): string | undefined {
  if (!assetId) return undefined
  const images = getFirstFrame()?.images
  if (images && Object.hasOwn(images, assetId)) {
    const url = images[assetId]
    return typeof url === 'string' && RASTER_DATA_URL.test(url) ? url : undefined
  }
  return readStartupImage(assetId)
}

export function getStartupBackground(background: BackgroundSettings): string | undefined {
  if (background.mode === 'builtin') return `/backgrounds/${background.builtinId}.webp`
  if (background.mode === 'image') return readStartupImage(background.assetId)
  return undefined
}

/** Cache already-processed authoritative image bytes without delaying their visible load. */
export async function cacheStartupImage(assetId: string, blob: Blob): Promise<string | undefined> {
  if (
    !assetId ||
    !RASTER_TYPES.has(blob.type.toLowerCase()) ||
    !blob.size ||
    Math.ceil(blob.size / 3) * 4 + 128 > MAX_CACHE_CHARACTERS
  )
    return undefined
  try {
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.onabort = () => reject(new Error('Image cache read was cancelled.'))
      reader.readAsDataURL(blob)
    })
    if (!RASTER_DATA_URL.test(url)) return undefined
    const images = readImages().filter((image) => image.id !== assetId)
    images.push({ id: assetId, url })
    let value = JSON.stringify({ version: 1, images })
    while (value.length > MAX_CACHE_CHARACTERS && images.length > 1) {
      images.shift()
      value = JSON.stringify({ version: 1, images })
    }
    if (value.length > MAX_CACHE_CHARACTERS) return undefined
    if (window.localStorage.getItem(STARTUP_IMAGES_CACHE_KEY) !== value) {
      window.localStorage.setItem(STARTUP_IMAGES_CACHE_KEY, value)
    }
    return url
  } catch {
    return undefined
  }
}
