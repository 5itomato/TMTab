import { asRecord as record } from '@/shared/utils/as-record'
import { COLOR_PRESET_COLORS, DEFAULT_COLOR_SCHEME } from '../constants/color-schemes'
import type {
  ColorScheme,
  ColorSchemePatch,
  ColorSchemePreset,
  ResolvedTheme,
  ThemeColors,
} from '../types/theme'

/** Only complete six-digit HEX values reach storage or CSS variables. */
export function normalizeHexColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value.trim())
    ? value.trim().toUpperCase()
    : null
}

function normalizeColors(value: unknown, fallback: ThemeColors): ThemeColors {
  const source = record(value)
  return {
    accent: normalizeHexColor(source.accent) ?? fallback.accent,
    surface: normalizeHexColor(source.surface) ?? fallback.surface,
    text: normalizeHexColor(source.text) ?? fallback.text,
  }
}

export function normalizeColorScheme(
  value: unknown,
  fallbackPreset?: Exclude<ColorSchemePreset, 'custom'>,
): ColorScheme {
  const source = record(value)
  const custom = record(source.custom)
  const preset =
    typeof source.preset === 'string' && Object.hasOwn(COLOR_PRESET_COLORS, source.preset)
      ? (source.preset as Exclude<ColorSchemePreset, 'custom'>)
      : undefined
  return {
    preset:
      source.preset === 'custom'
        ? 'custom'
        : (preset ?? fallbackPreset ?? DEFAULT_COLOR_SCHEME.preset),
    custom: {
      light: normalizeColors(custom.light, DEFAULT_COLOR_SCHEME.custom.light),
      dark: normalizeColors(custom.dark, DEFAULT_COLOR_SCHEME.custom.dark),
    },
  }
}

export function applyColorSchemePatch(
  current: ColorScheme,
  patch: ColorSchemePatch | undefined,
): ColorScheme {
  return normalizeColorScheme({
    ...current,
    ...patch,
    custom: {
      light: { ...current.custom.light, ...patch?.custom?.light },
      dark: { ...current.custom.dark, ...patch?.custom?.dark },
    },
  })
}

export function resolveSchemeColors(
  scheme: ColorScheme,
): Readonly<Record<ResolvedTheme, ThemeColors>> {
  if (scheme.preset === 'custom') return scheme.custom
  return COLOR_PRESET_COLORS[scheme.preset] ?? COLOR_PRESET_COLORS.horizon
}

/** Editing a preset starts with both of its palettes; later edits patch only one channel. */
export function customColorPatch(
  scheme: ColorScheme,
  mode: ResolvedTheme,
  channel: keyof ThemeColors,
  color: string,
): ColorSchemePatch {
  const colors = resolveSchemeColors(scheme)
  return {
    preset: 'custom',
    custom: {
      ...(scheme.preset === 'custom' ? {} : colors),
      [mode]: {
        ...(scheme.preset === 'custom' ? {} : colors[mode]),
        [channel]: color,
      },
    },
  }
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

/** Keep the user's three colors exact and derive the surrounding interface from them. */
export function themeColorVariables(
  colors: ThemeColors,
  mode: ResolvedTheme,
): Readonly<Record<string, string>> {
  const { accent, surface, text } = colors
  const darkSurface = luminance(surface) < 0.25
  const black = '#000000'
  const white = '#FFFFFF'
  // Keep all control surfaces on the same side of the readable foreground threshold.
  // Otherwise a mid-gray custom surface can produce panels needing opposite text colors.
  const controlEndpoint =
    contrastRatio(black, surface) > contrastRatio(white, surface) ? black : white
  const readableSurface = (color: string) => readableTone(color, [controlEndpoint], 4.5)
  const raised = readableSurface(
    darkSurface ? mix(surface, white, 0.1) : mix(surface, white, 0.9),
  )
  const soft = readableSurface(mix(surface, darkSurface ? black : text, darkSurface ? 0.16 : 0.03))
  const selected = readableSurface(mix(surface, accent, darkSurface ? 0.16 : 0.095))
  const glassSurface = mix(
    surface,
    darkSurface ? white : black,
    mode === 'dark' ? 0.2 : 0.28,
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
    '--border': mix(surface, text, darkSurface ? 0.18 : 0.13),
    '--control-ink': controlInk,
    '--muted': readableTone(mix(text, surface, 0.36), backgrounds, 4.5),
    '--accent-ink': accentInk,
    '--focus': focus,
    '--danger': danger,
    '--danger-surface': dangerSurface,
    '--shadow-color': shadowColor,
    '--shadow': 'none',
    '--scene-control': `rgb(${rgb(surface).join(' ')} / ${mode === 'dark' ? 92 : 88}%)`,
    '--workspace-ink': controlInk,
    '--workspace-focus': focus,
  }
}
