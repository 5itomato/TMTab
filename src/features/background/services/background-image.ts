import { getAssetStore } from '@/shared/services/asset-store'
import { cacheStartupImage, readStartupImage } from '@/shared/services/startup-images'

export const BACKGROUND_IMAGE_TIMEOUT_MS = 5_000

export type BackgroundImageSource =
  | { readonly kind: 'builtin'; readonly id: string }
  | { readonly kind: 'asset'; readonly id: string | undefined }

export interface LoadedBackgroundImage {
  readonly url: string
  /** The renderer keeps this lease until its last visible layer has been removed. */
  readonly release: () => void
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
    operation.then(
      (result) => {
        signal.removeEventListener('abort', abort)
        resolve(result)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', abort)
        reject(error)
      },
    )
  })
}

/** Read and decode before changing the visible scene; every abandoned Blob URL is released. */
export async function loadBackgroundImage(
  source: BackgroundImageSource,
  cancellation: AbortSignal,
): Promise<LoadedBackgroundImage> {
  const controller = new AbortController()
  const cancel = () => controller.abort(cancellation.reason)
  cancellation.addEventListener('abort', cancel, { once: true })
  if (cancellation.aborted) cancel()
  const timer = setTimeout(
    () => controller.abort(new Error('背景图片读取超时，请重试。')),
    BACKGROUND_IMAGE_TIMEOUT_MS,
  )
  const { signal } = controller
  let ownedUrl: string | undefined
  let sourceBlob: Blob | undefined
  let image: HTMLImageElement | undefined
  let handedOff = false
  try {
    if (signal.aborted) throw signal.reason
    let url: string
    if (source.kind === 'asset') {
      if (!source.id) throw new Error('这张本机图片已不可用，请重新上传。')
      const blob = await abortable(getAssetStore().get(source.id), signal)
      if (signal.aborted) throw signal.reason
      if (!blob) throw new Error('这张本机图片已不可用，请重新上传。')
      sourceBlob = blob
      const cachedUrl = readStartupImage(source.id)
      url = cachedUrl ?? (ownedUrl = URL.createObjectURL(blob))
    } else url = `/backgrounds/${source.id}.webp`

    image = new Image()
    image.decoding = 'async'
    image.src = url
    try {
      await abortable(image.decode(), signal)
    } catch {
      if (signal.aborted) throw signal.reason
      if (!sourceBlob || ownedUrl) throw new Error('背景图片无法读取，请重试或更换图片。')
      // A disposable cache can be damaged independently of the authoritative file.
      url = ownedUrl = URL.createObjectURL(sourceBlob)
      image.src = url
      try {
        await abortable(image.decode(), signal)
      } catch {
        if (signal.aborted) throw signal.reason
        throw new Error('背景图片无法读取，请重试或更换图片。')
      }
    }
    if (signal.aborted) throw signal.reason
    if (source.kind === 'asset' && source.id && sourceBlob && ownedUrl) {
      void cacheStartupImage(source.id, sourceBlob)
    }
    handedOff = true
    let released = false
    return {
      url,
      release() {
        if (!released && ownedUrl) URL.revokeObjectURL(ownedUrl)
        released = true
      },
    }
  } finally {
    clearTimeout(timer)
    cancellation.removeEventListener('abort', cancel)
    if (!handedOff) {
      image?.removeAttribute('src')
      if (ownedUrl) URL.revokeObjectURL(ownedUrl)
    }
  }
}
