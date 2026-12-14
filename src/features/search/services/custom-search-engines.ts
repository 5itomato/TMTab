import type { CustomSearchEngine, Settings, SettingsPatch } from '../../../shared/types/settings'

export const MAX_CUSTOM_SEARCH_ENGINES = 10
export const BUILTIN_SEARCH_ENGINE_IDS = [
  'google',
  'bing',
  'baidu',
  'duckduckgo',
  'github',
  'youtube',
] as const
const BUILTIN_SHORTCUTS = ['g', 'b', 'bd', 'd', 'gh', 'yt']
const marker = '_tmt_query_'

/** Only a path, query or fragment may contain the query; validation never requests the site. */
export function getCustomSearchHostname(template: string): string | null {
  if (
    !template ||
    template.length > 2048 ||
    !/^https?:\/\//i.test(template) ||
    [...template].some(
      (character) => character <= ' ' || character === '\u007f' || character === '\\',
    ) ||
    template.split('{query}').length !== 2
  )
    return null
  try {
    const url = new URL(template.replace('{query}', marker))
    return url.hostname && !url.hostname.includes(marker) && !url.username && !url.password
      ? url.hostname
      : null
  } catch {
    return null
  }
}

function readEngine(value: unknown): CustomSearchEngine | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const { id } = record
  const name = typeof record.name === 'string' ? record.name.trim() : ''
  const urlTemplate = typeof record.urlTemplate === 'string' ? record.urlTemplate.trim() : ''
  const shortcut = typeof record.shortcut === 'string' ? record.shortcut.trim().toLowerCase() : null
  if (
    typeof id !== 'string' ||
    !/^custom:[a-z0-9_-]{1,180}$/i.test(id) ||
    !name ||
    name.length > 32 ||
    !getCustomSearchHostname(urlTemplate) ||
    shortcut === null ||
    (shortcut !== '' &&
      (!/^[a-z][a-z0-9]{0,11}$/.test(shortcut) || BUILTIN_SHORTCUTS.includes(shortcut)))
  )
    return null
  return { id: id as CustomSearchEngine['id'], name, urlTemplate, shortcut }
}

/** Stored records remain untouched; the view uses only the first ten valid, unique entries. */
export function normalizeCustomSearchEngines(value: unknown): readonly CustomSearchEngine[] {
  if (!Array.isArray(value)) return []
  const engines: CustomSearchEngine[] = []
  for (const candidate of value) {
    const engine = readEngine(candidate)
    if (
      engine &&
      !engines.some(
        (item) =>
          item.id === engine.id || (engine.shortcut !== '' && item.shortcut === engine.shortcut),
      )
    ) {
      engines.push(engine)
      if (engines.length === MAX_CUSTOM_SEARCH_ENGINES) break
    }
  }
  return engines
}

export function validateCustomSearchEngine(
  value: unknown,
  existing: readonly CustomSearchEngine[] = [],
): CustomSearchEngine {
  const candidate = value as Partial<CustomSearchEngine> | null
  if (
    typeof candidate?.shortcut === 'string' &&
    BUILTIN_SHORTCUTS.includes(candidate.shortcut.trim().toLowerCase())
  ) {
    throw new Error('快捷指令已被内置引擎使用，请换一个指令。')
  }
  const engine = readEngine(value)
  if (!engine) {
    throw new Error(
      '请输入 1–32 字符的名称、含一个 {query} 的 HTTP/HTTPS 网址，以及以字母开头的 1–12 位字母或数字指令（可留空）；网址不能含账户信息，关键词不能位于域名或端口。',
    )
  }
  if (existing.some((item) => item.id === engine.id))
    throw new Error('引擎标识重复，请重新打开添加表单。')
  if (engine.shortcut && existing.some((item) => item.shortcut === engine.shortcut)) {
    throw new Error('快捷指令已被其他自定义引擎使用，请换一个指令。')
  }
  return engine
}

/** Backups must reject malformed entries, unknown fields, duplicates and overflow as a whole. */
export function validateCustomSearchEngines(value: unknown): readonly CustomSearchEngine[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_CUSTOM_SEARCH_ENGINES) {
    throw new Error('自定义搜索引擎必须是最多 10 项的列表。')
  }
  const engines: CustomSearchEngine[] = []
  for (const candidate of value) {
    if (
      candidate &&
      typeof candidate === 'object' &&
      Object.keys(candidate).some((key) => !['id', 'name', 'urlTemplate', 'shortcut'].includes(key))
    ) {
      throw new Error('自定义搜索引擎包含无法识别的字段。')
    }
    engines.push(validateCustomSearchEngine(candidate, engines))
  }
  return engines
}

export function addCustomSearchEngine(current: Settings, value: CustomSearchEngine): SettingsPatch {
  if (current.customSearchEngines.length >= MAX_CUSTOM_SEARCH_ENGINES)
    throw new Error('最多保存 10 个自定义搜索引擎，请先移除一个。')
  return {
    customSearchEngines: [
      ...current.customSearchEngines,
      validateCustomSearchEngine(value, current.customSearchEngines),
    ],
  }
}

export function editCustomSearchEngine(
  current: Settings,
  value: CustomSearchEngine,
): SettingsPatch {
  if (!current.customSearchEngines.some((item) => item.id === value.id))
    throw new Error('这个搜索引擎已在其他标签页移除，请取消编辑。')
  const engine = validateCustomSearchEngine(
    value,
    current.customSearchEngines.filter((item) => item.id !== value.id),
  )
  return {
    customSearchEngines: current.customSearchEngines.map((item) =>
      item.id === value.id ? engine : item,
    ),
  }
}

export function removeCustomSearchEngine(
  current: Settings,
  id: CustomSearchEngine['id'],
): SettingsPatch {
  return {
    customSearchEngines: current.customSearchEngines.filter((item) => item.id !== id),
    ...(current.searchEngine === id ? { searchEngine: 'google' } : {}),
  }
}
