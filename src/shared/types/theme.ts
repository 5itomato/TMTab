import type { THEME_STYLE_IDS } from '../constants/theme-styles'

export type ThemeMode = 'light' | 'dark' | 'auto'

export type ResolvedTheme = 'light' | 'dark'

export type ThemeStyle = (typeof THEME_STYLE_IDS)[number]

export type ColorSchemePreset = 'horizon' | 'tide' | 'graphite'

export interface ThemeColors {
  readonly accent: string
  readonly surface: string
  readonly text: string
}

export interface ColorScheme {
  readonly preset: ColorSchemePreset
}

export interface ColorSchemePatch {
  readonly preset?: ColorSchemePreset
}

export type ColorSchemeUpdate = ColorSchemePatch | ((current: ColorScheme) => ColorSchemePatch)
