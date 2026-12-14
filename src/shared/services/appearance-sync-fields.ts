import {
  BACKGROUND_APPEARANCE_LIMITS,
  SEARCH_APPEARANCE_LIMITS,
  SHORTCUT_APPEARANCE_LIMITS,
} from '../constants/appearance'
import { STORAGE_KEYS } from '../constants/storage-keys'
import type { Settings } from '../types/settings'
import { parseShortcutColor } from '../utils/shortcut-color'
import { normalizeSettings } from './settings-model'

type AppearanceValue = number | string | null
type AppearanceSection = 'background' | 'searchAppearance' | 'shortcutAppearance'

function numeric({ min, max }: { readonly min: number; readonly max: number }) {
  return (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : undefined
}

function field<S extends AppearanceSection>(
  section: S,
  property: keyof Settings[S],
  normalize: (value: unknown) => AppearanceValue | undefined,
) {
  return {
    section,
    property,
    key: `${STORAGE_KEYS.APPEARANCE_SYNC_PREFIX}${section}.${String(property)}`,
    read: (settings: Settings): AppearanceValue => normalize(settings[section][property])!,
    normalize,
  }
}

/** The only appearance fields permitted in Chrome sync. Null is an explicit theme-color reset. */
export const APPEARANCE_SYNC_FIELDS = {
  maskOpacity: field(
    'background',
    'maskOpacity',
    numeric(BACKGROUND_APPEARANCE_LIMITS.maskOpacity),
  ),
  searchWidth: field('searchAppearance', 'width', numeric(SEARCH_APPEARANCE_LIMITS.width)),
  searchHeight: field('searchAppearance', 'height', numeric(SEARCH_APPEARANCE_LIMITS.height)),
  searchOpacity: field('searchAppearance', 'opacity', numeric(SEARCH_APPEARANCE_LIMITS.opacity)),
  searchRadius: field(
    'searchAppearance',
    'borderRadius',
    numeric(SEARCH_APPEARANCE_LIMITS.borderRadius),
  ),
  shortcutSize: field('shortcutAppearance', 'size', numeric(SHORTCUT_APPEARANCE_LIMITS.size)),
  shortcutOpacity: field(
    'shortcutAppearance',
    'opacity',
    numeric(SHORTCUT_APPEARANCE_LIMITS.opacity),
  ),
  shortcutRadius: field(
    'shortcutAppearance',
    'borderRadius',
    numeric(SHORTCUT_APPEARANCE_LIMITS.borderRadius),
  ),
  shortcutIconScale: field(
    'shortcutAppearance',
    'iconScale',
    numeric(SHORTCUT_APPEARANCE_LIMITS.iconScale),
  ),
  shortcutBackgroundColor: field('shortcutAppearance', 'backgroundColor', (value) =>
    value === null ? null : parseShortcutColor(value)?.css,
  ),
} as const

export type AppearanceSyncField = keyof typeof APPEARANCE_SYNC_FIELDS
export type AppearanceSyncValues = Record<AppearanceSyncField, AppearanceValue>
export const APPEARANCE_FIELDS = Object.keys(APPEARANCE_SYNC_FIELDS) as AppearanceSyncField[]
export const APPEARANCE_SYNC_KEYS = Object.fromEntries(
  APPEARANCE_FIELDS.map((name) => [name, APPEARANCE_SYNC_FIELDS[name].key]),
) as Readonly<Record<AppearanceSyncField, string>>

export function valuesFrom(settings: Settings): AppearanceSyncValues {
  return Object.fromEntries(
    APPEARANCE_FIELDS.map((name) => [name, APPEARANCE_SYNC_FIELDS[name].read(settings)]),
  ) as AppearanceSyncValues
}

export function settingsWith(settings: Settings, values: AppearanceSyncValues): Settings {
  const sections: Record<AppearanceSection, Record<string, unknown>> = {
    background: { ...settings.background },
    searchAppearance: { ...settings.searchAppearance },
    shortcutAppearance: { ...settings.shortcutAppearance },
  }
  for (const name of APPEARANCE_FIELDS) {
    const descriptor = APPEARANCE_SYNC_FIELDS[name]
    sections[descriptor.section][descriptor.property] = values[name]
  }
  return normalizeSettings({ ...settings, ...sections })
}
