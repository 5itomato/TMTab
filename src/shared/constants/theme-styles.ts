import type { ThemeStyle } from '../types/theme'

export const THEME_STYLE_IDS = ['horizon'] as const
export const DEFAULT_THEME_STYLE: ThemeStyle = 'horizon'

export function isThemeStyle(value: unknown): value is ThemeStyle {
  return value === DEFAULT_THEME_STYLE
}

export function isLegacyThemeStyle(value: unknown): boolean {
  return ['apple', 'claude', 'neo-brutal', 'glass', 'terminal', 'paper'].includes(value as string)
}
