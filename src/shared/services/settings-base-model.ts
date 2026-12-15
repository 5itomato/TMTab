import { boundedNumber as bounded } from '@/shared/utils/bounded-number'
import { asRecord } from '../utils/as-record'
export { asRecord } from '../utils/as-record'
import { DEFAULT_ACTIVE_SETTINGS as DEFAULT_SETTINGS } from '../constants/defaults'
import { BACKGROUND_APPEARANCE_LIMITS, CENTERED_CARD_LIMITS } from '../constants/appearance'
import { DEFAULT_THEME_STYLE } from '../constants/theme-styles'
import type { ActiveSettings } from '../types/settings'
import { normalizeFontFamilyList } from '../utils/font-family'
import { normalizeColorScheme } from './color-scheme'
import { normalizeLayoutMode } from '@/features/workspace/registry'
import {
  BUILTIN_SEARCH_ENGINE_IDS,
  normalizeCustomSearchEngines,
} from '@/features/search/services/custom-search-engines'

function choice<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return typeof value === 'string' && (choices as readonly string[]).includes(value)
    ? (value as T)
    : fallback
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback
}

const LEGACY_DIRECTIONS = [
  'to top',
  'to top right',
  'to right',
  'to bottom right',
  'to bottom',
  'to bottom left',
  'to left',
  'to top left',
]

export function isAssetId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9_-]{1,180}$/i.test(value)
}

export function normalizeBaseSettings(value: unknown): ActiveSettings {
  const settings = asRecord(value)
  const background = asRecord(settings.background)
  const defaults = DEFAULT_SETTINGS.background
  const legacyIndex =
    typeof background.gradientDirection === 'string'
      ? LEGACY_DIRECTIONS.indexOf(background.gradientDirection)
      : -1
  const direction = legacyIndex >= 0 ? legacyIndex * 45 : background.gradientDirection
  const customSearchEngines = normalizeCustomSearchEngines(settings.customSearchEngines)
  return {
    schemaVersion: 1,
    layoutMode: normalizeLayoutMode(settings.layoutMode),
    centeredCardOpacity: bounded(
      settings.centeredCardOpacity,
      CENTERED_CARD_LIMITS.opacity.min,
      CENTERED_CARD_LIMITS.opacity.max,
      DEFAULT_SETTINGS.centeredCardOpacity,
    ),
    centeredCardBlur:
      typeof settings.centeredCardBlur === 'boolean'
        ? settings.centeredCardBlur
        : DEFAULT_SETTINGS.centeredCardBlur,
    themeStyle: DEFAULT_THEME_STYLE,
    theme: choice(settings.theme, ['auto', 'light', 'dark'], DEFAULT_SETTINGS.theme),
    colorScheme: normalizeColorScheme(settings.colorScheme),
    uiFontFamily: normalizeFontFamilyList(settings.uiFontFamily),
    clockFontFamily: normalizeFontFamilyList(settings.clockFontFamily),
    showClock: typeof settings.showClock === 'boolean' ? settings.showClock : true,
    showDate: typeof settings.showDate === 'boolean' ? settings.showDate : true,
    showSearch: typeof settings.showSearch === 'boolean' ? settings.showSearch : true,
    showQuickLinks: typeof settings.showQuickLinks === 'boolean' ? settings.showQuickLinks : true,
    useBrowserFavicon:
      typeof settings.useBrowserFavicon === 'boolean'
        ? settings.useBrowserFavicon
        : DEFAULT_SETTINGS.useBrowserFavicon,
    clockFormat: choice(settings.clockFormat, ['12h', '24h'], '24h'),
    dateFormat: choice(settings.dateFormat, ['full', 'short', 'iso'], 'full'),
    searchEngine:
      customSearchEngines.find((engine) => engine.id === settings.searchEngine)?.id ??
      choice(settings.searchEngine, BUILTIN_SEARCH_ENGINE_IDS, 'google'),
    customSearchEngines,
    background: {
      mode: choice(background.mode, ['builtin', 'image', 'solid', 'gradient'], defaults.mode),
      builtinId: choice(background.builtinId, ['mist', 'mountains', 'forest'], 'mist'),
      ...(isAssetId(background.assetId) ? { assetId: background.assetId } : {}),
      solidColor: color(background.solidColor, defaults.solidColor),
      gradientFrom: color(background.gradientFrom, defaults.gradientFrom),
      gradientTo: color(background.gradientTo, defaults.gradientTo),
      gradientDirection: bounded(direction, 0, 360, defaults.gradientDirection),
      blur: bounded(background.blur, 0, 20, defaults.blur),
      brightness: bounded(background.brightness, 0.2, 1, defaults.brightness),
      maskOpacity: bounded(
        background.maskOpacity,
        BACKGROUND_APPEARANCE_LIMITS.maskOpacity.min,
        BACKGROUND_APPEARANCE_LIMITS.maskOpacity.max,
        defaults.maskOpacity,
      ),
    },
  }
}
