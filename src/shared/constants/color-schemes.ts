import type { ColorScheme, ColorSchemePreset, ResolvedTheme, ThemeColors } from '../types/theme'

interface ColorPreset {
  readonly id: Exclude<ColorSchemePreset, 'custom'>
  readonly label: string
  readonly colors: Readonly<Record<ResolvedTheme, ThemeColors>>
}

export const DEFAULT_COLOR_SCHEME: ColorScheme = {
  preset: 'horizon',
  custom: {
    light: { accent: '#C4473D', surface: '#F5F7FA', text: '#243441' },
    dark: { accent: '#F29A8C', surface: '#17232F', text: '#E7EEF4' },
  },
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
] as const

type ColorTriplet = readonly [string, string, string]

function colors([accent, surface, text]: ColorTriplet): ThemeColors {
  return { accent, surface, text }
}

function palette(light: ColorTriplet, dark: ColorTriplet) {
  return { light: colors(light), dark: colors(dark) }
}

/** Shared by startup and runtime; picker labels stay outside the startup graph. */
export const COLOR_PRESET_COLORS = {
  horizon: DEFAULT_COLOR_SCHEME.custom,
  tide: /* @__PURE__ */ palette(
    ['#3267A8', '#F3F7FB', '#23364A'],
    ['#93BEEA', '#182638', '#E5EFF8'],
  ),
  grove: /* @__PURE__ */ palette(
    ['#42715F', '#F4F8F6', '#2A3D35'],
    ['#A1CBB6', '#1C2B27', '#E5F0E9'],
  ),
  graphite: /* @__PURE__ */ palette(
    ['#505F73', '#F5F6F8', '#2B333D'],
    ['#BBC5D4', '#242A33', '#ECEFF5'],
  ),
} satisfies Readonly<
  Record<Exclude<ColorSchemePreset, 'custom'>, Readonly<Record<ResolvedTheme, ThemeColors>>>
>

function colorPresetOptions(): readonly ColorPreset[] {
  return [
    { id: 'horizon', label: '番茄', colors: COLOR_PRESET_COLORS.horizon },
    { id: 'tide', label: '海湾', colors: COLOR_PRESET_COLORS.tide },
    { id: 'grove', label: '桉叶', colors: COLOR_PRESET_COLORS.grove },
    { id: 'graphite', label: '石墨', colors: COLOR_PRESET_COLORS.graphite },
  ]
}

export const COLOR_PRESETS = /* @__PURE__ */ colorPresetOptions()
