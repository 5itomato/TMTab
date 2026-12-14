import type { ColorScheme, ResolvedTheme, ThemeMode, ThemeStyle } from '../types/theme'
import { DEFAULT_THEME_STYLE } from '../constants/theme-styles'
import { resolveSchemeColors, themeColorVariables } from './color-scheme'
import { applyStyleVariables } from './document-appearance'

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'auto'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
    : mode
}

/** Used by both the blocking head script and React's layout effect. */
export function applyDocumentTheme(
  scheme: ColorScheme,
  resolved: ResolvedTheme,
  themeStyle: ThemeStyle = DEFAULT_THEME_STYLE,
): void {
  const root = document.documentElement
  const palette = resolveSchemeColors(scheme)[resolved]
  root.classList.toggle('dark', resolved === 'dark')
  root.dataset.theme = resolved
  root.dataset.themeStyle = themeStyle
  root.dataset.colorScheme = scheme.preset
  root.style.colorScheme = resolved
  applyStyleVariables(root.style, themeColorVariables(palette, resolved))
  const favicon = document.querySelector<HTMLLinkElement>('#favicon')
  if (favicon) favicon.href = `/favicon-${resolved}.png`
  const browserColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (browserColor) browserColor.content = palette.surface
}
