import type { CSSProperties } from 'react'
import { normalizeShortcutAppearance } from './shortcut-appearance'

export function shortcutStyle(value: unknown): CSSProperties {
  const appearance = normalizeShortcutAppearance(value)
  return {
    '--shortcut-item-background': appearance.backgroundColor,
    '--shortcut-item-icon-size': `${appearance.iconSize}px`,
    '--shortcut-item-font-size': `${appearance.fontSize}px`,
  } as CSSProperties
}
