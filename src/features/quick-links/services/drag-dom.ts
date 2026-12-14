import type { ContainerId, QuickLinkItem } from '../types'
import { getContainerItems } from './link-operations'
import type { MeasuredContainer, Rect } from './drag-intent'

function intersection(first: Rect, second: Rect): Rect {
  const left = Math.max(first.left, second.left)
  const top = Math.max(first.top, second.top)
  return {
    left,
    top,
    width: Math.max(0, Math.min(first.left + first.width, second.left + second.width) - left),
    height: Math.max(0, Math.min(first.top + first.height, second.top + second.height) - top),
  }
}

/** Normal grid layouts do not clip; adaptive widgets use their actual scrollport. */
export function getWidgetsScrollportRect(element: HTMLElement | null): Rect | null {
  const widgets = element?.closest<HTMLElement>('.widgets-layout')
  if (!widgets) return null
  const style = getComputedStyle(widgets)
  const clipping = ['auto', 'scroll', 'hidden', 'clip']
  if (!clipping.includes(style.overflowX) && !clipping.includes(style.overflowY)) return null
  const bounds = widgets.getBoundingClientRect()
  return {
    left: bounds.left + widgets.clientLeft,
    top: bounds.top + widgets.clientTop,
    width: widgets.clientWidth,
    height: widgets.clientHeight,
  }
}

function visibleContainerRect(element: HTMLElement, id: ContainerId): Rect {
  let rect: Rect
  if (id === null) {
    rect = (element.closest('.shortcut-pages-viewport') ?? element).getBoundingClientRect()
  } else {
    const returnTarget = element
      .closest('.folder-expansion.is-compact-exit')
      ?.querySelector<HTMLElement>('[data-folder-return-target]')
    if (returnTarget) {
      rect = returnTarget.getBoundingClientRect()
    } else {
      const panel = element.closest('.folder-panel') ?? element
      rect = panel.getBoundingClientRect()
      for (const selector of ['.folder-expansion-clip', '.folder-expansion']) {
        const clip = element.closest(selector)
        if (clip) rect = intersection(rect, clip.getBoundingClientRect())
      }
    }
  }
  const widgets = getWidgetsScrollportRect(element)
  return widgets ? intersection(rect, widgets) : rect
}

export function findItemElement(scope: HTMLElement | null, id: string): HTMLElement | undefined {
  return Array.from(scope?.querySelectorAll<HTMLElement>('[data-item-id]') ?? []).find(
    (element) => element.dataset.itemId === id,
  )
}

export function measureContainers(
  scope: HTMLElement | null,
  items: readonly QuickLinkItem[],
): MeasuredContainer[] {
  return Array.from(scope?.querySelectorAll<HTMLElement>('.links-grid[data-container-id]') ?? [])
    .filter((element) => !element.closest('[inert]'))
    .map((element) => {
      const id: ContainerId =
        element.dataset.containerId === 'root' ? null : element.dataset.containerId!
      const compactExit = Boolean(element.closest('.folder-expansion.is-compact-exit'))
      const entries = compactExit ? [] : getContainerItems(items, id)
      const rect = visibleContainerRect(element, id)
      const content = element.closest<HTMLElement>('.folder-panel-content')
      const contentBounds = content?.getBoundingClientRect()
      const itemBounds =
        content && contentBounds
          ? intersection(rect, {
              left: contentBounds.left + content.clientLeft,
              top: contentBounds.top + content.clientTop,
              width: content.clientWidth,
              height: content.clientHeight,
            })
          : rect
      return {
        id,
        rect,
        // The compact pill restores the panel; it is never an empty-folder drop target.
        acceptsDrop: !compactExit,
        items: entries.flatMap((item) => {
          const node = findItemElement(element, item.id)
          const icon = node?.querySelector<HTMLElement>('.link-anchor > .site-mark')
          if (!node || !icon) return []
          const itemRect = node.getBoundingClientRect()
          const visible = intersection(itemBounds, itemRect)
          return visible.width > 0 && visible.height > 0
            ? [{ item, rect: itemRect, iconRect: icon.getBoundingClientRect() }]
            : []
        }),
      }
    })
    .filter(({ rect }) => rect.width > 0 && rect.height > 0)
}
