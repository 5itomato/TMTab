import { asRecord } from '@/shared/services/settings-model'
import { normalizeShortcutColor } from '@/shared/utils/shortcut-color'
import type { ShortcutAppearance } from '../types'

export const SHORTCUT_ICON_SIZE_MIN = 16
export const SHORTCUT_ICON_SIZE_MAX = 48
export const SHORTCUT_FONT_SIZE_MIN = 10
export const SHORTCUT_FONT_SIZE_MAX = 20

function size(value: unknown, minimum: number, maximum: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, Math.round(value)))
    : fallback
}

/** Item appearance is self-contained and never inherits the older global icon settings. */
export function normalizeShortcutAppearance(value: unknown): ShortcutAppearance {
  const source = asRecord(value)
  return {
    backgroundColor: normalizeShortcutColor(source.backgroundColor) ?? 'transparent',
    iconSize: size(source.iconSize, SHORTCUT_ICON_SIZE_MIN, SHORTCUT_ICON_SIZE_MAX, 32),
    fontSize: size(source.fontSize, SHORTCUT_FONT_SIZE_MIN, SHORTCUT_FONT_SIZE_MAX, 12),
  }
}
