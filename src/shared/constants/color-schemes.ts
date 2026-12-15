import type { ColorScheme, ColorSchemePreset, ResolvedTheme, ThemeColors } from '../types/theme'

interface ColorPreset {
  readonly id: ColorSchemePreset
  readonly label: string
  readonly note: string
  readonly colors: Readonly<Record<ResolvedTheme, ThemeColors>>
}

export const DEFAULT_COLOR_SCHEME: ColorScheme = {
  preset: 'horizon',
}

export const LEGACY_COLOR_PRESET_IDS = [
  'clean',
  'claude',
  'neo-brutal',
  'glass',
  'terminal',
  'paper',
  'mist',
  'bay',
  'dusk',
  'grove',
  'custom',
] as const

type ColorTriplet = readonly [string, string, string]

function colors([accent, surface, text]: ColorTriplet): ThemeColors {
  return { accent, surface, text }
}

function palette(light: ColorTriplet, dark: ColorTriplet) {
  return { light: colors(light), dark: colors(dark) }
}

/** Shared by startup and runtime; curated warm, cool, and neutral palettes tuned for glass surfaces. */
export const COLOR_PRESET_COLORS = {
  horizon: /* @__PURE__ */ palette(
    ['#C24136', '#F7F5F2', '#1F2933'],
    ['#F09082', '#151B22', '#EDF2F7'],
  ),
  tide: /* @__PURE__ */ palette(
    ['#2563EB', '#F2F6FB', '#162436'],
    ['#60A5FA', '#0F172A', '#E6EEF8'],
  ),
  graphite: /* @__PURE__ */ palette(
    ['#3F4A59', '#F5F6F7', '#181A1F'],
    ['#B4C0CE', '#141619', '#ECEEF2'],
  ),
} satisfies Readonly<Record<ColorSchemePreset, Readonly<Record<ResolvedTheme, ThemeColors>>>>

function colorPresetOptions(): readonly ColorPreset[] {
  return [
    { id: 'horizon', label: '番茄', note: '暖调', colors: COLOR_PRESET_COLORS.horizon },
    { id: 'tide', label: '深海', note: '冷调', colors: COLOR_PRESET_COLORS.tide },
    { id: 'graphite', label: '墨岩', note: '中性', colors: COLOR_PRESET_COLORS.graphite },
  ]
}

export const COLOR_PRESETS = /* @__PURE__ */ colorPresetOptions()
