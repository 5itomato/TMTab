import type { ContainerId, QuickLinkItem } from '../types'
import { SHORTCUT_DRAG_CONFIG } from './drag-config'
import type { PageDirection, ShortcutPageSnapshot } from './shortcut-paging'

export const DRAG_DISTANCE = SHORTCUT_DRAG_CONFIG.activationDistance
export const GROUP_DWELL_MS = SHORTCUT_DRAG_CONFIG.groupDwellMs

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Rect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface MeasuredItem {
  readonly item: QuickLinkItem
  readonly rect: Rect
  readonly iconRect: Rect
}

export interface MeasuredContainer {
  readonly id: ContainerId
  readonly rect: Rect
  readonly items: readonly MeasuredItem[]
  readonly acceptsDrop?: boolean
}

export interface PointerDrop {
  readonly containerId: ContainerId
  readonly targetId?: string
  readonly placement: 'before' | 'after'
  readonly group?: { readonly targetId: string; readonly kind: 'merge' | 'join' }
}

export const draggableId = (id: string) => `item:${id}`
export const containerDropId = (id: ContainerId) => `container:${id ?? 'root'}`

export function containsPoint(rect: Rect, point: Point, fraction = 1): boolean {
  const insetX = (rect.width * (1 - fraction)) / 2
  const insetY = (rect.height * (1 - fraction)) / 2
  return (
    point.x >= rect.left + insetX &&
    point.x <= rect.left + rect.width - insetX &&
    point.y >= rect.top + insetY &&
    point.y <= rect.top + rect.height - insetY
  )
}

export function distanceFromRect(rect: Rect, point: Point): number {
  const x = Math.max(rect.left - point.x, 0, point.x - rect.left - rect.width)
  const y = Math.max(rect.top - point.y, 0, point.y - rect.top - rect.height)
  return Math.hypot(x, y)
}

/** A tolerance band prevents repeated exits; the visible panel always owns its interior. */
export function isFolderExitCandidate(
  rect: Rect,
  point: Point,
  previouslyExiting: boolean,
): boolean {
  if (containsPoint(rect, point)) return false
  const distance = distanceFromRect(rect, point)
  return previouslyExiting
    ? distance > SHORTCUT_DRAG_CONFIG.folderReentryDistance
    : distance >= SHORTCUT_DRAG_CONFIG.folderExitDistance
}

/** A fully covered root needs a temporary visible exit surface to accept a drop. */
export function panelCoversRoot(panel: Rect, root: Rect): boolean {
  return [
    { x: root.left, y: root.top },
    { x: root.left + root.width, y: root.top },
    { x: root.left, y: root.top + root.height },
    { x: root.left + root.width, y: root.top + root.height },
  ].every((point) => distanceFromRect(panel, point) <= SHORTCUT_DRAG_CONFIG.folderReentryDistance)
}

export function resolvePageEdge(
  page: ShortcutPageSnapshot | null,
  point: Point,
): PageDirection | null {
  if (!page || page.transitioning || page.pages < 2) return null
  const { rect } = page
  const tolerance = SHORTCUT_DRAG_CONFIG.pageEdgeTolerance
  if (
    point.y < rect.top - tolerance ||
    point.y > rect.top + rect.height + tolerance ||
    point.x < rect.left - tolerance ||
    point.x > rect.left + rect.width + tolerance
  )
    return null
  const width = Math.min(SHORTCUT_DRAG_CONFIG.pageEdgeWidth, rect.width / 4)
  if (point.x <= rect.left + width && page.page > 0) return -1
  if (point.x >= rect.left + rect.width - width && page.page < page.pages - 1) return 1
  return null
}

/** Pointer intent uses stable slots, never the moving drag overlay's rectangle. */
export function resolvePointerDrop(
  containers: readonly MeasuredContainer[],
  active: QuickLinkItem,
  sourceContainerId: ContainerId,
  point: Point,
): PointerDrop | null {
  const contains = (candidate: MeasuredContainer) => containsPoint(candidate.rect, point)
  // An open panel is visually above the root grid, including its heading and padding.
  const container =
    containers.find((candidate) => candidate.id !== null && contains(candidate)) ??
    containers.find(contains)
  if (
    !container ||
    container.acceptsDrop === false ||
    (active.kind === 'folder' && container.id !== null)
  )
    return null
  if (container.items.some(({ item, rect }) => item.id === active.id && containsPoint(rect, point)))
    return null

  const candidates = container.items.filter(({ item }) => item.id !== active.id)
  let target = candidates.find(({ rect }) => containsPoint(rect, point))
  if (!target) {
    let distance = Infinity
    for (const candidate of candidates) {
      const dx = point.x - candidate.rect.left - candidate.rect.width / 2
      const dy = point.y - candidate.rect.top - candidate.rect.height / 2
      const nextDistance = dx * dx + dy * dy
      if (nextDistance < distance) {
        distance = nextDistance
        target = candidate
      }
    }
  }
  if (!target) return { containerId: container.id, placement: 'after' }
  // Centered children and fractional grid tracks can round to different subpixels.
  // Match the visible icon midpoint so a center drop does not become a no-op.
  const placement =
    point.y < target.rect.top
      ? 'before'
      : point.y > target.rect.top + target.rect.height
        ? 'after'
        : point.x < target.iconRect.left + target.iconRect.width / 2
          ? 'before'
          : 'after'
  const canGroup =
    active.kind === 'link' &&
    container.id === null &&
    target.item.id !== sourceContainerId &&
    containsPoint(target.iconRect, point, 0.6)
  return {
    containerId: container.id,
    targetId: target.item.id,
    placement,
    ...(canGroup
      ? {
          group: {
            targetId: target.item.id,
            kind: target.item.kind === 'folder' ? ('join' as const) : ('merge' as const),
          },
        }
      : {}),
  }
}
