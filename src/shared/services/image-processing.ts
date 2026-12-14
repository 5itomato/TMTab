export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_IMAGE_PIXELS = 24_000_000
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const ICON_TYPES = new Set(['image/x-icon', 'image/vnd.microsoft.icon'])

export function validateImageFile(file: Blob, kind: 'background' | 'icon' = 'background'): void {
  const type = file.type.toLowerCase()
  const isIcon =
    kind === 'icon' &&
    (ICON_TYPES.has(type) || (!type && file instanceof File && /\.ico$/i.test(file.name)))
  if (!IMAGE_TYPES.has(type) && !isIcon) {
    throw new Error(
      kind === 'icon' ? '请选择 JPEG、PNG、WebP 或 ICO 图标。' : '请选择 JPEG、PNG 或 WebP 图片。',
    )
  }
  if (file.size === 0) throw new Error('这张图片是空文件，请选择其它图片。')
  if (file.size > MAX_IMAGE_BYTES) throw new Error('图片不能超过 10 MB，请压缩后重试。')
}

export async function prepareImage(file: Blob, kind: 'background' | 'icon'): Promise<Blob> {
  validateImageFile(file, kind)
  return resizeImage(
    file,
    kind,
    kind === 'icon'
      ? '无法读取这张图标，请选择有效的 JPEG、PNG、WebP 或 ICO 文件。'
      : '无法读取这张图片，请选择有效的 JPEG、PNG 或 WebP 文件。',
  )
}

async function resizeImage(
  file: Blob,
  kind: 'background' | 'icon',
  decodeError: string,
): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(decodeError)
  }
  try {
    if (bitmap.width < 1 || bitmap.height < 1 || bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
      throw new Error('图片分辨率不能超过 2400 万像素，请缩小后重试。')
    }
    const scale = Math.min(
      1,
      (kind === 'background' ? 2560 : 128) / Math.max(bitmap.width, bitmap.height),
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法处理图片，请重新打开标签页后重试。')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob)
          else reject(new Error('图片处理失败，请选择另一张图片。'))
        },
        'image/webp',
        kind === 'background' ? 0.88 : 0.92,
      )
    })
  } finally {
    bitmap.close()
  }
}

/** Decodes legacy local data directly; never fetches a URL or executes SVG content. */
export function legacyDataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\r\n]+)$/i.exec(dataUrl)
  if (!match) throw new Error('旧图片数据无法读取。原始数据已保留，可重试迁移。')
  let binary: string
  try {
    binary = atob(match[2])
  } catch {
    throw new Error('旧图片数据不完整，原始数据已保留。')
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  const blob = new Blob([bytes], { type: match[1].toLowerCase() })
  validateImageFile(blob)
  return blob
}

export async function legacyAssetId(dataUrl: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dataUrl))
  return `legacy-${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}
