import type { Settings } from '../types/settings'

export const BACKGROUND_APPEARANCE_LIMITS = {
  maskOpacity: { min: 0, max: 1 },
} as const

export const CENTERED_CARD_LIMITS = {
  opacity: { min: 0, max: 1 },
} as const

export function appearanceVariables(
  settings: Pick<Settings, 'background' | 'centeredCardOpacity' | 'centeredCardBlur'>,
): Record<`--${string}`, string> {
  return {
    '--background-mask-opacity': String(settings.background.maskOpacity),
    '--stage-opacity': String(settings.centeredCardOpacity),
    '--stage-backdrop': settings.centeredCardBlur ? 'blur(var(--glass-blur))' : 'none',
  }
}
