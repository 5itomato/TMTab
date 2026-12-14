import { validateLayoutSettings } from '@/features/workspace/model'
import { validateWeatherSettings } from '@/features/weather/services/weather-model'
import type { QuickLinkItem, QuickLinksRecord } from '@/features/quick-links/types'
import { normalizeQuickLinks } from '@/features/quick-links/services/link-operations'
import {
  getSafeLinkUrl,
  isHistoryShortcut,
  normalizeLinkTitle,
} from '@/features/quick-links/services/link-url'
import type { Settings } from '@/shared/types/settings'
import { THEME_STYLE_IDS, isLegacyThemeStyle } from '@/shared/constants/theme-styles'
import { COLOR_PRESETS, LEGACY_COLOR_PRESET_IDS } from '@/shared/constants/color-schemes'
import { isAssetId, normalizeStoredSettings } from '@/shared/services/settings-model'
import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from '@/shared/services/image-processing'
import { parseShortcutColor } from '@/shared/utils/shortcut-color'
import {
  BUILTIN_SEARCH_ENGINE_IDS,
  validateCustomSearchEngines,
} from '@/features/search/services/custom-search-engines'

export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024
export const MAX_BACKUP_IMAGE_BYTES = 32 * 1024 * 1024
export const BACKUP_IMAGE_DECODE_TIMEOUT_MS = 10_000

export type BackupImageType = 'image/jpeg' | 'image/png' | 'image/webp'
export interface BackupAsset {
  readonly id: string
  readonly type: BackupImageType
  readonly data: string
}
export interface BackupFile {
  readonly format: 'tmt-tab-backup'
  readonly version: 1
  readonly createdAt: string
  readonly settings: Settings
  readonly quickLinks: QuickLinksRecord
  readonly assets: readonly BackupAsset[]
}
export interface BackupSummary {
  readonly links: number
  readonly folders: number
  readonly images: number
  readonly createdAt: string
}
export interface ParsedBackup {
  readonly settings: Settings
  readonly items: readonly QuickLinkItem[]
  readonly assets: ReadonlyMap<string, Blob>
  readonly summary: BackupSummary
}

const validated = new WeakMap<ParsedBackup, ParsedBackup>()
const isImageType = (type: string): type is BackupImageType =>
  type === 'image/jpeg' || type === 'image/png' || type === 'image/webp'

function record(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`备份中的${name}格式无效。`)
  }
  return value as Record<string, unknown>
}

function keys(value: Record<string, unknown>, allowed: readonly string[], name: string): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error(`备份中的${name}包含无法识别的字段，请使用兼容版本导出的文件。`)
  }
}

function choice(value: unknown, allowed: readonly string[], name: string): void {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new Error(`备份中的${name}无效。`)
  }
}

function numbers(value: Record<string, unknown>, names: readonly string[]): void {
  if (names.some((name) => typeof value[name] !== 'number' || !Number.isFinite(value[name]))) {
    throw new Error('备份中的外观数值格式无效。')
  }
}

function strings(value: Record<string, unknown>, names: readonly string[]): void {
  if (names.some((name) => typeof value[name] !== 'string')) {
    throw new Error('备份中的外观字段格式无效。')
  }
}

/** A partial object must never be mistaken for a complete replacement of the user's settings. */
export function validateBackupSettings(value: unknown): Settings {
  const settings = record(value, '设置')
  keys(
    settings,
    [
      'workspaceLayout',
      'savedLayouts',
      'selectedLayoutId',
      'schemaVersion',
      'themeStyle',
      'theme',
      'colorScheme',
      'uiFontFamily',
      'clockFontFamily',
      'showClock',
      'showDate',
      'showSearch',
      'showQuickLinks',
      'showWeather',
      'weather',
      'showTodos', // Read-only compatibility; normalization discards this retired option.
      'clockFormat',
      'dateFormat',
      'searchEngine',
      'customSearchEngines',
      'searchAppearance',
      'shortcutAppearance',
      'background',
    ],
    '设置',
  )
  if (settings.schemaVersion !== 1) throw new Error('备份中的设置版本不受支持。')
  for (const name of ['showClock', 'showDate', 'showSearch', 'showQuickLinks']) {
    if (typeof settings[name] !== 'boolean') throw new Error('备份缺少完整的组件显示设置。')
  }
  for (const name of ['uiFontFamily', 'clockFontFamily']) {
    if (settings[name] !== null && typeof settings[name] !== 'string') {
      throw new Error('备份中的字体设置格式无效。')
    }
  }
  choice(settings.theme, ['auto', 'light', 'dark'], '主题模式')
  if (settings.themeStyle !== undefined && !isLegacyThemeStyle(settings.themeStyle))
    choice(settings.themeStyle, THEME_STYLE_IDS, '主题风格')
  choice(settings.clockFormat, ['12h', '24h'], '时间格式')
  choice(settings.dateFormat, ['full', 'short', 'iso'], '日期格式')
  const customSearchEngines = validateCustomSearchEngines(settings.customSearchEngines)
  choice(
    settings.searchEngine,
    [...BUILTIN_SEARCH_ENGINE_IDS, ...customSearchEngines.map((engine) => engine.id)],
    '搜索引擎',
  )
  const search = record(settings.searchAppearance, '搜索外观')
  keys(search, ['width', 'height', 'opacity', 'borderRadius'], '搜索外观')
  numbers(search, ['width', 'height', 'opacity', 'borderRadius'])
  const shortcuts = record(settings.shortcutAppearance, '快捷方式外观')
  keys(
    shortcuts,
    ['size', 'opacity', 'borderRadius', 'iconScale', 'backgroundColor'],
    '快捷方式外观',
  )
  numbers(shortcuts, ['size', 'opacity', 'borderRadius'])
  // Older version-one backups omit these fields; normalization supplies their defaults.
  if (shortcuts.iconScale !== undefined) numbers(shortcuts, ['iconScale'])
  if (
    shortcuts.backgroundColor !== undefined &&
    shortcuts.backgroundColor !== null &&
    !parseShortcutColor(shortcuts.backgroundColor)
  ) {
    throw new Error('备份中的快捷方式背景颜色无效。')
  }
  const background = record(settings.background, '背景')
  keys(
    background,
    [
      'mode',
      'builtinId',
      'assetId',
      'solidColor',
      'gradientFrom',
      'gradientTo',
      'gradientDirection',
      'blur',
      'brightness',
      'maskOpacity',
    ],
    '背景',
  )
  choice(background.mode, ['builtin', 'image', 'solid', 'gradient'], '背景模式')
  choice(background.builtinId, ['mist', 'mountains', 'forest'], '内置背景')
  numbers(background, ['gradientDirection', 'blur', 'brightness', 'maskOpacity'])
  strings(background, ['solidColor', 'gradientFrom', 'gradientTo'])
  if (background.assetId !== undefined && !isAssetId(background.assetId)) {
    throw new Error('备份中的背景图片引用无效。')
  }
  if (background.mode === 'image' && !background.assetId) throw new Error('备份缺少背景图片引用。')
  const scheme = record(settings.colorScheme, '配色')
  keys(scheme, ['preset', 'custom'], '配色')
  choice(
    scheme.preset,
    [...COLOR_PRESETS.map(({ id }) => id), ...LEGACY_COLOR_PRESET_IDS, 'custom'],
    '配色方案',
  )
  const custom = record(scheme.custom, '自定义配色')
  keys(custom, ['light', 'dark'], '自定义配色')
  for (const mode of ['light', 'dark']) {
    const colors = record(custom[mode], '自定义配色')
    keys(colors, ['accent', 'surface', 'text'], '自定义配色')
    strings(colors, ['accent', 'surface', 'text'])
  }
  validateLayoutSettings(settings)
  if (
    'weather' in settings ||
    'showWeather' in settings ||
    'weather' in ((settings.workspaceLayout as Record<string, unknown>) ?? {})
  ) {
    if (typeof settings.showWeather !== 'boolean') throw new Error('备份中的天气显示设置无效。')
    validateWeatherSettings(settings.weather)
  }
  return normalizeStoredSettings(settings)
}

function validateLinks(value: unknown): QuickLinkItem[] {
  const source = record(value, '快捷方式')
  keys(source, ['schemaVersion', 'items'], '快捷方式')
  if (source.schemaVersion !== 2) throw new Error('备份中的快捷方式版本不受支持。')
  const items = normalizeQuickLinks(source)
  const check = (value: unknown) => {
    const item = record(value, '快捷方式')
    keys(
      item,
      item.kind === 'folder'
        ? ['kind', 'id', 'title', 'order', 'children', 'backgroundColor', 'iconSize', 'fontSize']
        : [
            'kind',
            'id',
            'title',
            'order',
            'url',
            'iconAssetId',
            'iconSvg',
            'iconSource',
            'backgroundColor',
            'iconSize',
            'fontSize',
          ],
      '快捷方式',
    )
    for (const field of ['iconSize', 'fontSize']) {
      if (item[field] !== undefined) numbers(item, [field])
    }
    const color = item.backgroundColor
    if (
      color !== undefined &&
      color !== null &&
      (typeof color !== 'string' ||
        (color.trim() !== '' && color.trim() !== 'transparent' && !parseShortcutColor(color)))
    ) {
      throw new Error('备份中的快捷方式背景颜色无效。')
    }
    if (!isAssetId(item.id)) throw new Error('备份中的快捷方式标识无效。')
    normalizeLinkTitle(item.title as string)
    if (item.kind === 'folder') (item.children as unknown[]).forEach(check)
    else if (
      getSafeLinkUrl(item.url as string) === null &&
      !isHistoryShortcut(item.url as string)
    ) {
      throw new Error(
        `备份中的网站「${item.title as string}」地址无效，只支持不含账户信息的 HTTP 或 HTTPS 地址。`,
      )
    }
  }
  ;(source.items as unknown[]).forEach(check)
  return items
}

export function referencedAssetIds(
  settings: Settings,
  items: readonly QuickLinkItem[],
): Set<string> {
  const ids = new Set<string>()
  if (settings.background.assetId) ids.add(settings.background.assetId)
  for (const item of items) {
    for (const link of item.kind === 'folder' ? item.children : [item]) {
      if (link.iconAssetId) ids.add(link.iconAssetId)
    }
  }
  return ids
}

/** Validate the decoded image without re-encoding it, including closing a decoder that finishes late. */
export async function validateBackupImage(blob: Blob): Promise<void> {
  if (!isImageType(blob.type) || !blob.size || blob.size > MAX_IMAGE_BYTES) {
    throw new Error('备份图片必须是 10 MiB 以内的 JPEG、PNG 或 WebP。')
  }
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  const signature =
    blob.type === 'image/png'
      ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte)
      : blob.type === 'image/jpeg'
        ? header[0] === 255 && header[1] === 216 && header[2] === 255
        : [82, 73, 70, 70].every((byte, index) => header[index] === byte) &&
          [87, 69, 66, 80].every((byte, index) => header[index + 8] === byte)
  if (!signature) throw new Error('备份图片内容与文件格式不符。')
  let expired = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const decoding = Promise.resolve()
    .then(() => createImageBitmap(blob))
    .then((bitmap) => {
      if (expired) bitmap.close()
      return bitmap
    })
  try {
    const bitmap = await Promise.race([
      decoding,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          expired = true
          reject(new Error('备份图片解码超时，请检查文件后重试。'))
        }, BACKUP_IMAGE_DECODE_TIMEOUT_MS)
      }),
    ])
    try {
      if (
        bitmap.width < 1 ||
        bitmap.height < 1 ||
        bitmap.width * bitmap.height > MAX_IMAGE_PIXELS
      ) {
        throw new Error('备份图片分辨率不能超过 2400 万像素。')
      }
    } finally {
      bitmap.close()
    }
  } catch (error) {
    throw new Error(
      error instanceof Error ? `备份图片无法读取：${error.message}` : '备份图片无法读取。',
    )
  } finally {
    expired = true
    if (timer !== undefined) clearTimeout(timer)
  }
}

function encodedSize(data: unknown): number {
  if (
    typeof data !== 'string' ||
    !data.length ||
    data.length % 4 !== 0 ||
    data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 ||
    !/^[a-z\d+/]*={0,2}$/i.test(data)
  )
    throw new Error('备份图片编码无效或超过 10 MiB。')
  const bytes = (data.length / 4) * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)
  if (bytes < 1 || bytes > MAX_IMAGE_BYTES) throw new Error('备份图片不能超过 10 MiB。')
  return bytes
}

function copy(parsed: ParsedBackup): ParsedBackup {
  return {
    settings: structuredClone(parsed.settings),
    items: structuredClone(parsed.items),
    assets: new Map(parsed.assets),
    summary: { ...parsed.summary },
  }
}

/** Retrieve the validated snapshot, unaffected by UI objects changed after the confirmation preview. */
export function getValidatedBackup(parsed: ParsedBackup): ParsedBackup {
  const snapshot = validated.get(parsed)
  if (!snapshot) throw new Error('请先选择并验证 TMTab 备份文件。')
  return copy(snapshot)
}

export async function parseBackup(input: string | Blob): Promise<ParsedBackup> {
  if (typeof input !== 'string' && input.size > MAX_BACKUP_FILE_BYTES) {
    throw new Error('备份文件不能超过 50 MiB。')
  }
  const text = typeof input === 'string' ? input : await input.text()
  if (
    text.length > MAX_BACKUP_FILE_BYTES ||
    new TextEncoder().encode(text).byteLength > MAX_BACKUP_FILE_BYTES
  ) {
    throw new Error('备份文件不能超过 50 MiB。')
  }
  let value: unknown
  try {
    value = JSON.parse(text) as unknown
  } catch {
    throw new Error('请选择有效的 TMTab JSON 备份文件。')
  }
  const envelope = record(value, '文件')
  keys(
    envelope,
    ['format', 'version', 'createdAt', 'settings', 'quickLinks', 'todos', 'assets'],
    '文件',
  )
  if (envelope.format !== 'tmt-tab-backup') throw new Error('这不是 TMTab 备份文件。')
  if (envelope.version !== 1) throw new Error('此备份版本不受支持，请使用兼容版本的 TMTab。')
  const createdAt = envelope.createdAt
  if (
    typeof createdAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(createdAt) ||
    !Number.isFinite(Date.parse(createdAt))
  )
    throw new Error('备份创建时间无效。')
  const settings = validateBackupSettings(envelope.settings)
  const items = validateLinks(envelope.quickLinks)
  // Version-one backups may contain the removed todo feature. It is not restored.
  const references = referencedAssetIds(settings, items)
  if (!Array.isArray(envelope.assets)) throw new Error('备份中的图片列表格式无效。')
  const entries = new Map<string, BackupAsset>()
  let totalBytes = 0
  for (const value of envelope.assets) {
    const asset = record(value, '图片')
    keys(asset, ['id', 'type', 'data'], '图片')
    if (!isAssetId(asset.id) || entries.has(asset.id)) throw new Error('备份图片标识无效或重复。')
    if (!references.has(asset.id)) throw new Error('备份包含未使用的图片。')
    if (typeof asset.type !== 'string' || !isImageType(asset.type))
      throw new Error('备份图片格式不受支持。')
    totalBytes += encodedSize(asset.data)
    if (totalBytes > MAX_BACKUP_IMAGE_BYTES) throw new Error('备份图片总量不能超过 32 MiB。')
    entries.set(asset.id, { id: asset.id, type: asset.type, data: asset.data as string })
  }
  if (references.size !== entries.size) throw new Error('备份缺少被引用的背景或网站图标。')
  const assets = new Map<string, Blob>()
  for (const entry of entries.values()) {
    let binary: string
    try {
      binary = atob(entry.data)
      if (btoa(binary) !== entry.data) throw new Error('Non-canonical base64')
    } catch {
      throw new Error('备份图片编码无效。')
    }
    const blob = new Blob([Uint8Array.from(binary, (character) => character.charCodeAt(0))], {
      type: entry.type,
    })
    await validateBackupImage(blob)
    assets.set(entry.id, blob)
  }
  const parsed: ParsedBackup = {
    settings,
    items,
    assets,
    summary: {
      links: items.reduce(
        (count, item) => count + (item.kind === 'folder' ? item.children.length : 1),
        0,
      ),
      folders: items.filter((item) => item.kind === 'folder').length,
      images: assets.size,
      createdAt,
    },
  }
  validated.set(parsed, copy(parsed))
  return parsed
}

export async function encodeBackupAsset(id: string, blob: Blob): Promise<BackupAsset> {
  await validateBackupImage(blob)
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunks: string[] = []
  for (let offset = 0; offset < bytes.length; offset += 32_768) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 32_768)))
  }
  return { id, type: blob.type as BackupImageType, data: btoa(chunks.join('')) }
}

export function createBackupEnvelope(
  settings: Settings,
  items: readonly QuickLinkItem[],
  assets: readonly BackupAsset[],
  createdAt = new Date().toISOString(),
): BackupFile {
  return {
    format: 'tmt-tab-backup',
    version: 1,
    createdAt,
    settings: validateBackupSettings(settings),
    quickLinks: { schemaVersion: 2, items: validateLinks({ schemaVersion: 2, items }) },
    assets,
  }
}
