import type { CustomSearchEngine, SearchEngine } from '@/shared/types/settings'

export interface EngineConfig {
  readonly id: SearchEngine
  readonly name: string
  readonly urlTemplate: string
  readonly shortcut: string
}

export const SEARCH_ENGINES: readonly EngineConfig[] = [
  {
    id: 'google',
    name: 'Google',
    urlTemplate: 'https://www.google.com/search?q={query}',
    shortcut: 'g',
  },
  { id: 'bing', name: '必应', urlTemplate: 'https://www.bing.com/search?q={query}', shortcut: 'b' },
  { id: 'baidu', name: '百度', urlTemplate: 'https://www.baidu.com/s?wd={query}', shortcut: 'bd' },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    urlTemplate: 'https://duckduckgo.com/?q={query}',
    shortcut: 'd',
  },
  {
    id: 'github',
    name: 'GitHub',
    urlTemplate: 'https://github.com/search?q={query}',
    shortcut: 'gh',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    urlTemplate: 'https://www.youtube.com/results?search_query={query}',
    shortcut: 'yt',
  },
]

export function getEngine(
  id: SearchEngine,
  customEngines: readonly CustomSearchEngine[] = [],
): EngineConfig {
  return (
    SEARCH_ENGINES.find((engine) => engine.id === id) ??
    customEngines.find((engine) => engine.id === id) ??
    SEARCH_ENGINES[0]
  )
}

export function buildSearchUrl(engine: EngineConfig, query: string): string {
  return engine.urlTemplate.replace('{query}', encodeURIComponent(query.trim()))
}

export function getSearchCommand(input: string, customEngines: readonly CustomSearchEngine[] = []) {
  const match = /^!(\S+)(?:\s+([\s\S]*))?$/.exec(input.trim())
  if (!match) return null
  const shortcut = match[1].toLowerCase()
  const engine =
    SEARCH_ENGINES.find((item) => item.shortcut === shortcut) ??
    customEngines.find((item) => item.shortcut !== '' && item.shortcut === shortcut)
  if (!engine) return null
  const query = match[2]?.trim() ?? ''
  return {
    engine,
    query,
    hint: query ? `${engine.name} · 本次搜索` : `${engine.name} · 请输入关键词`,
  }
}

export function getHttpUrl(input: string): string | null {
  const value = input.trim()
  if (!value || value.startsWith('!') || /\s/.test(value)) return null
  const hasScheme = /^https?:\/\//i.test(value)
  const looksLikeHost =
    /^(?:localhost|(?:[^./?#:\s]+\.)+[^./?#:\s]+|\[[\da-f:.]+\])(?::\d{1,5})?(?:[/?#]|$)/i.test(
      value,
    )
  if (!hasScheme && !looksLikeHost) return null
  try {
    const url = new URL(hasScheme ? value : `https://${value}`)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    )
      return null
    return url.href
  } catch {
    return null
  }
}

export function resolveSearchTarget(
  input: string,
  engine: EngineConfig,
  customEngines: readonly CustomSearchEngine[] = [],
): string | null {
  const command = getSearchCommand(input, customEngines)
  if (command) return command.query ? buildSearchUrl(command.engine, command.query) : null
  const value = input.trim()
  return value ? (getHttpUrl(value) ?? buildSearchUrl(engine, value)) : null
}
