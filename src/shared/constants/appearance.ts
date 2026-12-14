import type { SearchAppearanceSettings, ShortcutAppearanceSettings } from '../types/settings'

interface AppearanceRange {
  readonly min: number
  readonly max: number
}

export const SEARCH_APPEARANCE_LIMITS = {
  width: { min: 280, max: 960 },
  height: { min: 44, max: 88 },
  opacity: { min: 0, max: 1 },
  borderRadius: { min: 0, max: 44 },
} as const satisfies Readonly<Record<keyof SearchAppearanceSettings, AppearanceRange>>

export const SHORTCUT_APPEARANCE_LIMITS = {
  iconScale: { min: 0.5, max: 1.5 },
  size: { min: 32, max: 96 },
  opacity: { min: 0, max: 1 },
  borderRadius: { min: 0, max: 48 },
} as const satisfies Readonly<
  Record<Exclude<keyof ShortcutAppearanceSettings, 'backgroundColor'>, AppearanceRange>
>

export const BACKGROUND_APPEARANCE_LIMITS = {
  maskOpacity: { min: 0, max: 1 },
} as const

export { appearanceVariables } from '../services/appearance-variables'
