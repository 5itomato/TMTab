import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from '@/shared/services/image-processing'

const SUPPORTED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
])

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
    operation.then(
      (value) => {
        signal.removeEventListener('abort', abort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', abort)
        reject(error)
      },
    )
  })
}

async function decodeCachedFavicon(url: string, signal: AbortSignal): Promise<File> {
  signal.throwIfAborted()
  const response = await abortable(fetch(url, { signal }), signal)
  if (!response.ok) throw new Error('无法读取浏览器图标缓存')
  const blob = await abortable(response.blob(), signal)
  if (!blob.size || blob.size > MAX_IMAGE_BYTES) throw new Error('浏览器图标缓存大小无效')
  const supported = SUPPORTED_TYPES.has(blob.type)
  // Some Chromium browsers omit Content-Type on _favicon responses. Validate those bytes by
  // decoding them, then normalize to PNG rather than passing an untyped File to the asset service.
  if (
    !supported &&
    !['image/bmp', 'image/x-ms-bmp', '', 'application/octet-stream'].includes(blob.type)
  )
    throw new Error('浏览器图标缓存格式无效')

  const bitmap = await abortable(
    createImageBitmap(blob).then((decoded) => {
      if (signal.aborted) {
        decoded.close()
        throw signal.reason
      }
      return decoded
    }),
    signal,
  )
  try {
    signal.throwIfAborted()
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
      throw new Error('浏览器图标缓存尺寸无效')
    }
    // A MIME type alone does not prove that the preview (or later save) can decode the data.
    if (supported) return new File([blob], 'website-icon', { type: blob.type })
    const scale = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法转换浏览器图标缓存')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const png = await abortable(
      new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(new Error('无法转换浏览器图标缓存'))),
          'image/png',
        ),
      ),
      signal,
    )
    return new File([png], 'website-icon.png', { type: 'image/png' })
  } finally {
    bitmap.close()
  }
}

/** Decode before selecting; Chrome may return BMP. Bound the entire read, including conversion. */
export async function readCachedFavicon(url: string, cancellation?: AbortSignal): Promise<File> {
  const controller = new AbortController()
  const cancel = () => controller.abort(cancellation?.reason)
  cancellation?.addEventListener('abort', cancel, { once: true })
  if (cancellation?.aborted) cancel()
  const timer = setTimeout(() => controller.abort(new Error('浏览器图标缓存读取超时')), 5_000)
  try {
    return await decodeCachedFavicon(url, controller.signal)
  } finally {
    clearTimeout(timer)
    cancellation?.removeEventListener('abort', cancel)
  }
}
