interface AnchorBounds {
  readonly left: number
  readonly top: number
  readonly bottom: number
  readonly width: number
}
interface Viewport {
  readonly width: number
  readonly height: number
  readonly headerBottom: number
}

/** Portals use the viewport rather than a widget's clipping parent as their containing block. */
export function searchPanelPlacement(
  anchor: AnchorBounds,
  viewport: Viewport,
  preferredHeight: number,
  gap: number,
) {
  const gutter = 12
  const width = Math.min(anchor.width, Math.max(0, viewport.width - gutter * 2))
  const left = Math.max(gutter, Math.min(anchor.left, viewport.width - width - gutter))
  const below = Math.max(0, viewport.height - anchor.bottom - gap - gutter)
  const above = Math.max(0, anchor.top - viewport.headerBottom - gap - gutter)
  const flip = below < preferredHeight && above > below
  const maxHeight = Math.min(preferredHeight, flip ? above : below)
  return { left, top: flip ? anchor.top - gap - maxHeight : anchor.bottom + gap, width, maxHeight }
}

/** A popup follows scrolling while its anchor remains visible in the active region. */
export function visibleSearchAnchor(anchor: HTMLElement): boolean {
  if (!anchor.getClientRects().length) return false
  const clip = anchor.closest('.hero-content, .widgets-layout')?.getBoundingClientRect()
  const bounds = anchor.getBoundingClientRect()
  return (
    bounds.bottom > 0 &&
    bounds.top < window.innerHeight &&
    bounds.right > 0 &&
    bounds.left < window.innerWidth &&
    (!clip ||
      (bounds.bottom > clip.top &&
        bounds.top < clip.bottom &&
        bounds.right > clip.left &&
        bounds.left < clip.right))
  )
}
export function searchViewport() {
  const adjustment = document.querySelector('.layout-adjustment-bar')?.getBoundingClientRect().top
  return {
    width: window.innerWidth,
    height: Math.min(window.innerHeight, adjustment ?? window.innerHeight),
    headerBottom: document.querySelector('.page-header')?.getBoundingClientRect().bottom ?? 0,
  }
}
