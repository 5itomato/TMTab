import type { AppearancePreview, Settings } from '../types/settings'

/** Shared by the head bootstrap and live previews so their first visible styles agree. */
export function appearanceVariables(
  settings: Pick<Settings, 'background' | 'searchAppearance' | 'shortcutAppearance'>,
  preview?: AppearancePreview | null,
): Record<`--${string}`, string> {
  const search = { ...settings.searchAppearance, ...preview?.searchAppearance }
  const shortcuts = { ...settings.shortcutAppearance, ...preview?.shortcutAppearance }
  return {
    '--background-mask-opacity': String(settings.background.maskOpacity),
    '--search-width': `${search.width}px`,
    '--search-height': `${search.height}px`,
    '--search-opacity': String(search.opacity),
    '--search-radius': `${search.borderRadius}px`,
    '--shortcut-size': `${shortcuts.size}px`,
    '--shortcut-icon-scale': String(shortcuts.iconScale),
    '--shortcut-background': shortcuts.backgroundColor ?? 'var(--surface)',
    '--shortcut-graphic-background': shortcuts.backgroundColor ?? 'transparent',
    '--shortcut-folder-background': shortcuts.backgroundColor ?? 'var(--surface-soft)',
    '--shortcut-opacity': String(shortcuts.opacity),
    '--shortcut-radius': `${shortcuts.borderRadius}px`,
  }
}
