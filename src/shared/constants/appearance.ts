import type { BackgroundSettings } from '../types/settings'

export const BACKGROUND_APPEARANCE_LIMITS = {
  maskOpacity: { min: 0, max: 1 },
} as const

export const CENTERED_CARD_LIMITS = {
  opacity: { min: 0, max: 1 },
} as const

function hexLuma(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return Number.isFinite(n) && hex.length === 7
    ? (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 255000
    : 0.5
}

export function resolveSceneTone(
  bg: BackgroundSettings,
  theme: 'light' | 'dark',
): 'light' | 'dark' {
  if (theme === 'dark' || bg.mode === 'image') return 'dark'
  if (bg.mode === 'solid') return hexLuma(bg.solidColor) * bg.brightness < 0.44 ? 'dark' : 'light'
  if (bg.mode === 'gradient')
    return ((hexLuma(bg.gradientFrom) + hexLuma(bg.gradientTo)) / 2) * bg.brightness < 0.44
      ? 'dark'
      : 'light'
  return bg.builtinId === 'forest' || bg.brightness < 0.55 ? 'dark' : 'light'
}

export function appearanceVariables(
  settings: Pick<
    import('../types/settings').Settings,
    'background' | 'centeredCardOpacity' | 'centeredCardBlur'
  >,
): Record<`--${string}`, string> {
  return {
    '--background-mask-opacity': String(settings.background.maskOpacity),
    '--stage-opacity': String(settings.centeredCardOpacity),
    '--stage-backdrop': settings.centeredCardBlur ? 'blur(var(--glass-blur))' : 'none',
  }
}
