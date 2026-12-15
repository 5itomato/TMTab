import { BACKGROUND_APPEARANCE_LIMITS } from '../constants/appearance'
import { STORAGE_KEYS } from '../constants/storage-keys'
import type { Settings } from '../types/settings'
import { normalizeSettings } from './settings-model'

type AppearanceValue = number
type AppearanceSection = 'background'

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

/** The only appearance fields permitted in Chrome sync. */
export const APPEARANCE_SYNC_FIELDS = {
  maskOpacity: field(
    'background',
    'maskOpacity',
    numeric(BACKGROUND_APPEARANCE_LIMITS.maskOpacity),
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
  }
  for (const name of APPEARANCE_FIELDS) {
    const descriptor = APPEARANCE_SYNC_FIELDS[name]
    sections[descriptor.section][descriptor.property] = values[name]
  }
  return normalizeSettings({ ...settings, ...sections })
}
