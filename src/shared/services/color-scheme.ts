import { asRecord as record } from '@/shared/utils/as-record'
import { COLOR_PRESET_COLORS, DEFAULT_COLOR_SCHEME } from '../constants/color-schemes'
import type {
  ColorScheme,
  ColorSchemePatch,
  ColorSchemePreset,
  ResolvedTheme,
  ThemeColors,
} from '../types/theme'

export function normalizeColorScheme(
  value: unknown,
  fallbackPreset?: ColorSchemePreset,
): ColorScheme {
  const source = record(value)
  const preset =
    typeof source.preset === 'string' && Object.hasOwn(COLOR_PRESET_COLORS, source.preset)
      ? (source.preset as ColorSchemePreset)
      : undefined
  return {
    preset: preset ?? fallbackPreset ?? DEFAULT_COLOR_SCHEME.preset,
  }
}

export function applyColorSchemePatch(
  current: ColorScheme,
  patch: ColorSchemePatch | undefined,
): ColorScheme {
  return normalizeColorScheme({ ...current, ...patch })
}

export function resolveSchemeColors(
  scheme: ColorScheme,
): Readonly<Record<ResolvedTheme, ThemeColors>> {
  return COLOR_PRESET_COLORS[scheme.preset] ?? COLOR_PRESET_COLORS.horizon
}

function rgb(hex: string): readonly number[] {
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16))
}

function mix(from: string, to: string, amount: number): string {
  const target = rgb(to)
  return `#${rgb(from)
    .map((value, index) =>
      Math.round(value * (1 - amount) + target[index] * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase()
}

function luminance(hex: string): number {
  const [red, green, blue] = rgb(hex).map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

export function contrastRatio(first: string, second: string): number {
  const values = [luminance(first), luminance(second)]
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05)
}

function readableTone(candidate: string, backgrounds: readonly string[], minimum: number): string {
  const score = (color: string) => Math.min(...backgrounds.map((bg) => contrastRatio(color, bg)))
  if (score(candidate) >= minimum) return candidate
  const endpoint = score('#000000') > score('#FFFFFF') ? '#000000' : '#FFFFFF'
  for (let step = 1; step <= 24; step += 1) {
    const next = mix(candidate, endpoint, step / 24)
    if (score(next) >= minimum) return next
  }
  return endpoint
}

/** Derive cohesive surface, glass, border, and contrast-verified foreground tokens from a preset. */
export function themeColorVariables(
  colors: ThemeColors,
  mode: ResolvedTheme,
): Readonly<Record<string, string>> {
  const { accent, surface, text } = colors
  const darkSurface = luminance(surface) < 0.25
  const black = '#000000'
  const white = '#FFFFFF'
  const controlEndpoint =
    contrastRatio(black, surface) > contrastRatio(white, surface) ? black : white
  const readableSurface = (color: string) => readableTone(color, [controlEndpoint], 4.5)
  const raised = readableSurface(
    darkSurface ? mix(surface, white, 0.09) : mix(surface, white, 0.92),
  )
  const soft = readableSurface(mix(surface, darkSurface ? black : text, darkSurface ? 0.18 : 0.035))
  const selected = readableSurface(mix(surface, accent, darkSurface ? 0.17 : 0.09))
  const glassSurface = mix(
    surface,
    darkSurface ? white : black,
    mode === 'dark' ? 0.18 : 0.24,
  )
  const backgrounds = [surface, raised, soft, selected, glassSurface]
  const accentInk = readableTone(surface, [accent], 4.5)
  const shadowColor = rgb(luminance(surface) < luminance(text) ? surface : text).join(' ')
  const dangerSurface = mix(surface, darkSurface ? '#FCA5A5' : '#DC2626', 0.075)
  const danger = readableTone(darkSurface ? '#F0AB99' : '#A04436', [dangerSurface], 4.5)
  const controlInk = readableTone(text, backgrounds, 4.5)
  const focus = readableTone(accent, backgrounds, 3)
  return {
    '--ink': text,
    '--surface': surface,
    '--accent': accent,
    '--surface-raised': raised,
    '--surface-soft': soft,
    '--selected': selected,
    '--border': mix(surface, text, darkSurface ? 0.18 : 0.12),
    '--control-ink': controlInk,
    '--muted': readableTone(mix(text, surface, 0.36), backgrounds, 4.5),
    '--accent-ink': accentInk,
    '--focus': focus,
    '--danger': danger,
    '--danger-surface': dangerSurface,
    '--shadow-color': shadowColor,
    '--shadow': 'none',
    '--scene-control': `rgb(${rgb(surface).join(' ')} / ${mode === 'dark' ? 88 : 86}%)`,
    '--workspace-ink': controlInk,
    '--workspace-focus': focus,
  }
}
