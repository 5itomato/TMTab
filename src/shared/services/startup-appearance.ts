import { appearanceVariables, resolveSceneTone } from '../constants/appearance'
import { DEFAULT_ACTIVE_SETTINGS as DEFAULT_SETTINGS } from '../constants/defaults'
import type { ActiveSettings, Settings } from '../types/settings'
import { fontFamilyStack } from '../utils/font-family'
import { applyDocumentTheme, resolveTheme } from './document-theme'
import { asRecord, normalizeBaseSettings } from './settings-base-model'
import { applyStyleVariables } from './document-appearance'

export const STARTUP_CACHE_KEY = 'tmt_startup_v1'

/** This is a disposable first-paint cache, never the authoritative settings record. */
export function readStartupSettings(): ActiveSettings | undefined {
  try {
    const cache = asRecord(JSON.parse(window.localStorage.getItem(STARTUP_CACHE_KEY) ?? 'null'))
    if (cache.version !== 1 || asRecord(cache.settings).schemaVersion !== 1) return undefined
    return normalizeBaseSettings(cache.settings)
  } catch {
    // Disabled storage, an old schema or corrupt JSON must not prevent opening a new tab.
    return undefined
  }
}

export function cacheStartupSettings(settings: Settings): void {
  try {
    const value = JSON.stringify({ version: 1, settings: normalizeBaseSettings(settings) })
    if (window.localStorage.getItem(STARTUP_CACHE_KEY) !== value) {
      window.localStorage.setItem(STARTUP_CACHE_KEY, value)
    }
  } catch {
    // The persistent local/sync records remain usable when the fast cache is unavailable.
  }
}

export function applyStartupAppearance(settings = readStartupSettings() ?? DEFAULT_SETTINGS): void {
  const resolved = resolveTheme(settings.theme)
  applyDocumentTheme(settings.colorScheme, resolved, settings.themeStyle)
  const root = document.documentElement
  root.dataset.layoutMode = settings.layoutMode
  root.dataset.sceneTone = resolveSceneTone(settings.background, resolved)
  const style = root.style
  if (settings.uiFontFamily) {
    style.setProperty('--font-ui', fontFamilyStack(settings.uiFontFamily, 'ui'))
  } else {
    style.removeProperty('--font-ui')
  }
  if (settings.clockFontFamily) {
    style.setProperty('--font-clock', fontFamilyStack(settings.clockFontFamily, 'clock'))
  } else {
    style.removeProperty('--font-clock')
  }
  applyStyleVariables(style, appearanceVariables(settings))
}
