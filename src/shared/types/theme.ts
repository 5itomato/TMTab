import type { THEME_STYLE_IDS } from '../constants/theme-styles'

export type ThemeMode = 'light' | 'dark' | 'auto'

export type ResolvedTheme = 'light' | 'dark'

export type ThemeStyle = (typeof THEME_STYLE_IDS)[number]

export type ColorSchemePreset = 'horizon' | 'tide' | 'grove' | 'graphite' | 'custom'

export interface ThemeColors {
  readonly accent: string
  readonly surface: string
  readonly text: string
}

export interface ColorScheme {
  readonly preset: ColorSchemePreset
  readonly custom: Readonly<Record<ResolvedTheme, ThemeColors>>
}

export interface ColorSchemePatch {
  readonly preset?: ColorSchemePreset
  readonly custom?: {
    readonly light?: Partial<ThemeColors>
    readonly dark?: Partial<ThemeColors>
  }
}

export type ColorSchemeUpdate = ColorSchemePatch | ((current: ColorScheme) => ColorSchemePatch)
