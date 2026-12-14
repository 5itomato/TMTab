import { boundedNumber } from '@/shared/utils/bounded-number'
import { asRecord as record } from '@/shared/utils/as-record'
import { DEFAULT_ACTIVE_SETTINGS as DEFAULT_SETTINGS } from '../constants/defaults'
import { SEARCH_APPEARANCE_LIMITS, SHORTCUT_APPEARANCE_LIMITS } from '../constants/appearance'
import { normalizeShortcutColor } from '../utils/shortcut-color'

export function appearanceNumber(
  value: unknown,
  { min, max }: { readonly min: number; readonly max: number },
  fallback: number,
): number {
  return boundedNumber(value, min, max, fallback)
}
/** Shared validation boundary for storage, backup import, patches and startup cache. */
export function normalizeAppearance(searchValue: unknown, shortcutValue: unknown) {
  const search = record(searchValue)
  const shortcuts = record(shortcutValue)
  const searchDefaults = DEFAULT_SETTINGS.searchAppearance
  const shortcutDefaults = DEFAULT_SETTINGS.shortcutAppearance
  return {
    searchAppearance: {
      width: appearanceNumber(search.width, SEARCH_APPEARANCE_LIMITS.width, searchDefaults.width),
      height: appearanceNumber(
        search.height,
        SEARCH_APPEARANCE_LIMITS.height,
        searchDefaults.height,
      ),
      opacity: appearanceNumber(
        search.opacity,
        SEARCH_APPEARANCE_LIMITS.opacity,
        searchDefaults.opacity,
      ),
      borderRadius: appearanceNumber(
        search.borderRadius,
        SEARCH_APPEARANCE_LIMITS.borderRadius,
        searchDefaults.borderRadius,
      ),
    },
    shortcutAppearance: {
      iconScale: appearanceNumber(
        shortcuts.iconScale,
        SHORTCUT_APPEARANCE_LIMITS.iconScale,
        shortcutDefaults.iconScale,
      ),
      backgroundColor: normalizeShortcutColor(shortcuts.backgroundColor),
      size: appearanceNumber(
        shortcuts.size,
        SHORTCUT_APPEARANCE_LIMITS.size,
        shortcutDefaults.size,
      ),
      opacity: appearanceNumber(
        shortcuts.opacity,
        SHORTCUT_APPEARANCE_LIMITS.opacity,
        shortcutDefaults.opacity,
      ),
      borderRadius: appearanceNumber(
        shortcuts.borderRadius,
        SHORTCUT_APPEARANCE_LIMITS.borderRadius,
        shortcutDefaults.borderRadius,
      ),
    },
  }
}
