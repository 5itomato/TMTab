import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragStartEvent,
} from '@dnd-kit/core'
import type { ContainerId, QuickLinkItem } from '../types'
import { findItem, findLinkLocation } from '../services/link-operations'
import { getWidgetsScrollportRect, measureContainers } from '../services/drag-dom'
import { SHORTCUT_DRAG_CONFIG } from '../services/drag-config'
import type { PageDirection, ShortcutPagingHandle } from '../services/shortcut-paging'
import {
  containerDropId,
  containsPoint,
  DRAG_DISTANCE,
  draggableId,
  GROUP_DWELL_MS,
  isFolderExitCandidate,
  panelCoversRoot,
  resolvePageEdge,
  resolvePointerDrop,
  type Point,
  type PointerDrop,
  type Rect,
} from '../services/drag-intent'

export interface ShortcutDrag {
  readonly item: QuickLinkItem
  readonly sourceContainerId: ContainerId
  readonly sourcePanelCoversRoot: boolean
}

export interface ShortcutDrop {
  readonly intent: PointerDrop
  readonly grouped: boolean
}

export interface DropPreview {
  readonly intent: PointerDrop
  readonly ready: boolean
}

interface Options {
  readonly items: readonly QuickLinkItem[]
  readonly scope: RefObject<HTMLElement | null>
  readonly paging?: RefObject<ShortcutPagingHandle | null>
  readonly onDrop: (drag: ShortcutDrag, drop: ShortcutDrop | null) => void
}

function sameIntent(first: PointerDrop, second: PointerDrop): boolean {
  return (
    first.containerId === second.containerId &&
    first.targetId === second.targetId &&
    first.placement === second.placement &&
    first.group?.targetId === second.group?.targetId &&
    first.group?.kind === second.group?.kind
  )
}

export function useShortcutDrag({ items, scope, paging, onDrop }: Options) {
  const environment = useRef({ items, scope, paging, onDrop })
  const [drag, setDrag] = useState<ShortcutDrag | null>(null)
  const [preview, setPreview] = useState<DropPreview | null>(null)
  const [folderExitCandidate, setFolderExitCandidate] = useState(false)
  const [pageEdge, setPageEdge] = useState<PageDirection | null>(null)
  const active = useRef<ShortcutDrag | null>(null)
  const pointer = useRef<Point | null>(null)
  const pointerId = useRef<number | null>(null)
  const pointerType = useRef('mouse')
  const gestureGeneration = useRef(0)
  const committedGesture = useRef<ShortcutDrag | null>(null)
  const pendingRelease = useRef<{
    gesture: ShortcutDrag
    init: PointerEventInit
  } | null>(null)
  const cancellingSensor = useRef(false)
  const sourcePanel = useRef<Rect | null>(null)
  const exitingFolder = useRef(false)
  const folderReentry = useRef<Rect | null>(null)
  const currentPreview = useRef<DropPreview | null>(null)
  const handledGesture = useRef(false)
  const group = useRef<{ targetId: string; kind: string; since: number } | null>(null)
  const groupTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pageHover = useRef<{ direction: PageDirection; page: number } | null>(null)
  const refresh = useRef<() => void>(() => undefined)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: DRAG_DISTANCE },
      onActivation: ({ event }) => {
        if (!(event instanceof PointerEvent)) return
        pointerId.current = event.pointerId
        pointerType.current = event.pointerType
        gestureGeneration.current += 1
        pointer.current = { x: event.clientX, y: event.clientY }
      },
    }),
  )

  const clearGroup = useCallback(() => {
    if (groupTimer.current !== undefined) clearTimeout(groupTimer.current)
    groupTimer.current = undefined
    group.current = null
  }, [])

  const clearPageDwell = useCallback(() => {
    if (pageTimer.current !== undefined) clearTimeout(pageTimer.current)
    pageTimer.current = undefined
    pageHover.current = null
  }, [])

  const updatePreview = useCallback((next: DropPreview | null) => {
    currentPreview.current = next
    setPreview((previous) =>
      previous && next && previous.ready === next.ready && sameIntent(previous.intent, next.intent)
        ? previous
        : next,
    )
  }, [])

  // Collision feedback, visible insertion and release all use this same policy.
  const evaluatePointer = useCallback((current: ShortcutDrag, point: Point) => {
    const latest = environment.current
    const containers = measureContainers(latest.scope.current, latest.items)
    let exiting = false
    let eligible = containers
    if (current.sourceContainerId !== null) {
      const panel = containers.find((container) => container.id === current.sourceContainerId)
      let exitBounds = panel?.rect ?? sourcePanel.current
      const reentry = folderReentry.current
      if (reentry && exitBounds && panel?.acceptsDrop !== false) {
        if (panel && containsPoint(panel.rect, point)) folderReentry.current = null
        else {
          // Restoring the panel must not immediately eject a pointer that just reached its pill.
          const left = Math.min(reentry.left, exitBounds.left)
          const top = Math.min(reentry.top, exitBounds.top)
          exitBounds = {
            left,
            top,
            width:
              Math.max(reentry.left + reentry.width, exitBounds.left + exitBounds.width) - left,
            height:
              Math.max(reentry.top + reentry.height, exitBounds.top + exitBounds.height) - top,
          }
        }
      }
      // A clipped return target cannot re-enter through the stale drag-start panel rectangle.
      exiting =
        exitingFolder.current && !panel
          ? true
          : Boolean(exitBounds && isFolderExitCandidate(exitBounds, point, exitingFolder.current))
      if (exitingFolder.current && panel?.acceptsDrop === false && !exiting)
        folderReentry.current = panel.rect
      if (exiting) folderReentry.current = null
      eligible = containers.filter((container) =>
        exiting ? container.id === null : container.id === current.sourceContainerId,
      )
    }
    const pointerPanel = eligible.find(
      (container) => container.id !== null && containsPoint(container.rect, point),
    )
    const root = containers.find((container) => container.id === null)
    const rootEligible =
      (current.sourceContainerId === null || exiting) && !pointerPanel && Boolean(root)
    const snapshot = rootEligible ? (latest.paging?.current?.getSnapshot() ?? null) : null
    const page = snapshot && root ? { ...snapshot, rect: root.rect } : null
    const widgets = getWidgetsScrollportRect(latest.scope.current)
    const insideWidgets =
      !widgets || (widgets.width > 0 && widgets.height > 0 && containsPoint(widgets, point))
    // Keep the existing edge tolerance inside the visible widgets scrollport.
    const edge = rootEligible && insideWidgets ? resolvePageEdge(page, point) : null
    const intent =
      edge || page?.transitioning
        ? null
        : resolvePointerDrop(eligible, current.item, current.sourceContainerId, point)
    return { intent, exiting, edge, page, returnOnly: pointerPanel?.acceptsDrop === false }
  }, [])

  const refreshPreview = useCallback(() => {
    const current = active.current
    const point = pointer.current
    if (!current || !point) return
    const evaluation = evaluatePointer(current, point)
    if (evaluation.exiting !== exitingFolder.current) {
      clearGroup()
      exitingFolder.current = evaluation.exiting
      setFolderExitCandidate(evaluation.exiting)
    }
    if (evaluation.page?.transitioning) {
      clearGroup()
      clearPageDwell()
      updatePreview(null)
      return
    }
    const { edge, page, intent } = evaluation
    setPageEdge(edge)
    if (edge && page) {
      clearGroup()
      updatePreview(null)
      if (pageHover.current?.direction !== edge || pageHover.current.page !== page.page) {
        clearPageDwell()
        pageHover.current = { direction: edge, page: page.page }
        pageTimer.current = setTimeout(() => {
          pageTimer.current = undefined
          const held = pageHover.current
          const gesture = active.current
          const location = pointer.current
          pageHover.current = null
          if (held && gesture && location) {
            const next = evaluatePointer(gesture, location)
            if (
              next.edge === held.direction &&
              next.page?.page === held.page &&
              !next.page.transitioning
            )
              environment.current.paging?.current?.step(held.direction)
          }
          refresh.current()
        }, SHORTCUT_DRAG_CONFIG.pageDwellMs)
      }
      return
    }
    clearPageDwell()
    if (!intent) {
      clearGroup()
      updatePreview(null)
      return
    }
    if (!intent.group) {
      clearGroup()
    } else if (
      group.current?.targetId !== intent.group.targetId ||
      group.current.kind !== intent.group.kind
    ) {
      clearGroup()
      group.current = {
        targetId: intent.group.targetId,
        kind: intent.group.kind,
        since: performance.now(),
      }
      groupTimer.current = setTimeout(() => {
        groupTimer.current = undefined
        // Recheck geometry: scrolling or another tab may have changed the target during the dwell.
        refresh.current()
      }, GROUP_DWELL_MS)
    }
    const ready = Boolean(
      intent.group && group.current && performance.now() - group.current.since >= GROUP_DWELL_MS,
    )
    if (intent.group && !ready && groupTimer.current === undefined && group.current) {
      groupTimer.current = setTimeout(
        () => {
          groupTimer.current = undefined
          refresh.current()
        },
        Math.max(1, GROUP_DWELL_MS - (performance.now() - group.current.since)),
      )
    }
    updatePreview({ intent, ready })
  }, [clearGroup, clearPageDwell, evaluatePointer, updatePreview])

  const reset = useCallback(() => {
    clearGroup()
    clearPageDwell()
    active.current = null
    pointerId.current = null
    pointer.current = null
    committedGesture.current = null
    pendingRelease.current = null
    sourcePanel.current = null
    exitingFolder.current = false
    folderReentry.current = null
    setDrag(null)
    setFolderExitCandidate(false)
    setPageEdge(null)
    updatePreview(null)
  }, [clearGroup, clearPageDwell, updatePreview])

  const onDragCancel = useCallback(() => {
    if (active.current) environment.current.onDrop(active.current, null)
    reset()
  }, [reset])

  const cancelSensor = useCallback(() => {
    const current = active.current
    const id = pointerId.current
    pendingRelease.current = null
    handledGesture.current = true
    if (id !== null) {
      cancellingSensor.current = true
      document.dispatchEvent(
        new PointerEvent('pointercancel', {
          bubbles: true,
          pointerId: id,
          pointerType: pointerType.current,
          isPrimary: true,
        }),
      )
      cancellingSensor.current = false
    }
    // dnd-kit can cancel before its sensor context has committed the activation.
    // In that window it omits onDragCancel; settle the same gesture exactly once.
    if (active.current === current) onDragCancel()
  }, [onDragCancel])

  const onLayoutReady = useCallback(() => {
    refreshPreview()
    const release = pendingRelease.current
    if (!release || active.current !== release.gesture) return
    const latest = environment.current
    const page = latest.paging?.current?.getSnapshot()
    if (
      committedGesture.current !== release.gesture ||
      (latest.paging && (!page || page.transitioning))
    )
      return
    pendingRelease.current = null
    pointer.current = { x: release.init.clientX!, y: release.init.clientY! }
    refreshPreview()
    document.dispatchEvent(new PointerEvent('pointerup', release.init))
  }, [refreshPreview])

  useLayoutEffect(() => {
    environment.current = { items, scope, paging, onDrop }
    refresh.current = refreshPreview
    if (drag === active.current) committedGesture.current = drag
    onLayoutReady()
  }, [items, scope, paging, onDrop, drag, refreshPreview, onLayoutReady, folderExitCandidate])

  useLayoutEffect(() => {
    const down = (event: PointerEvent) => {
      if (pointerId.current !== null) {
        event.preventDefault()
        event.stopPropagation()
        cancelSensor()
      } else if (event.isPrimary && event.button === 0) {
        handledGesture.current = false
      }
    }
    const move = (event: PointerEvent) => {
      if (pointerId.current === null) return
      if (pointerId.current !== event.pointerId) {
        // The stock PointerSensor does not filter move/end events by pointer identity.
        event.stopPropagation()
        return
      }
      if (pendingRelease.current) return
      pointer.current = { x: event.clientX, y: event.clientY }
      if (active.current) refresh.current()
    }
    const end = (event: PointerEvent) => {
      if (pointerId.current === null || cancellingSensor.current) return
      if (pointerId.current !== event.pointerId) {
        event.stopPropagation()
        cancelSensor()
        return
      }
      move(event)
      const current = active.current
      if (event.type === 'pointercancel') {
        const generation = gestureGeneration.current
        pendingRelease.current = null
        // Let the existing sensor detach before clearing a pre-commit activation.
        queueMicrotask(() => {
          if (active.current === current && gestureGeneration.current === generation) onDragCancel()
        })
        return
      }
      if (!current) {
        pointerId.current = null
        return
      }
      const latest = environment.current
      const page = latest.paging?.current?.getSnapshot()
      const ready =
        committedGesture.current === current &&
        (!latest.paging || Boolean(page && !page.transitioning))
      if (!event.isTrusted && !ready) {
        // Queued startup/lazy releases wait for the actual committed pager slots.
        event.stopPropagation()
        const evaluation = evaluatePointer(current, { x: event.clientX, y: event.clientY })
        if (
          evaluation.returnOnly ||
          (evaluation.page &&
            resolvePageEdge({ ...evaluation.page, transitioning: false }, pointer.current!))
        ) {
          cancelSensor()
          return
        }
        pendingRelease.current = {
          gesture: current,
          init: {
            bubbles: true,
            cancelable: true,
            pointerId: event.pointerId,
            pointerType: event.pointerType,
            isPrimary: event.isPrimary,
            button: event.button,
            buttons: 0,
            clientX: event.clientX,
            clientY: event.clientY,
          },
        }
        clearGroup()
        clearPageDwell()
        updatePreview(null)
      } else if (committedGesture.current !== current) {
        event.stopPropagation()
        cancelSensor()
      }
    }
    const blur = () => {
      if (pointerId.current !== null) cancelSensor()
    }
    const layoutChanged = () => refresh.current()
    const suppressReleaseMouseEvent = (event: MouseEvent) => {
      // dnd-kit stops propagation at document, but leaves anchors' default navigation intact.
      // A completed drag or long press must not also navigate or select a menu item on release.
      // Touch release also sends a compatibility mousedown before click. Cancel it before it
      // focuses the original anchor and dismisses the freshly opened menu via blur.
      // The next pointer press restores ordinary clicks, while keyboard activation remains usable.
      if (handledGesture.current && event.detail > 0) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', end, true)
    window.addEventListener('pointercancel', end, true)
    window.addEventListener('blur', blur)
    window.addEventListener('scroll', layoutChanged, true)
    window.addEventListener('resize', layoutChanged)
    window.addEventListener('mousedown', suppressReleaseMouseEvent, true)
    window.addEventListener('click', suppressReleaseMouseEvent, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', end, true)
      window.removeEventListener('pointercancel', end, true)
      window.removeEventListener('blur', blur)
      window.removeEventListener('scroll', layoutChanged, true)
      window.removeEventListener('resize', layoutChanged)
      window.removeEventListener('mousedown', suppressReleaseMouseEvent, true)
      window.removeEventListener('click', suppressReleaseMouseEvent, true)
      if (groupTimer.current !== undefined) clearTimeout(groupTimer.current)
      if (pageTimer.current !== undefined) clearTimeout(pageTimer.current)
      pendingRelease.current = null
    }
  }, [cancelSensor, onDragCancel, clearGroup, clearPageDwell, updatePreview, evaluatePointer])

  const collisionDetection: CollisionDetection = (args) => {
    const current = active.current
    if (!current) return []
    const point = args.pointerCoordinates
    if (!point) return []
    const { intent } = evaluatePointer(current, point)
    return intent
      ? [
          {
            id: intent.targetId
              ? draggableId(intent.targetId)
              : containerDropId(intent.containerId),
          },
        ]
      : []
  }

  function onDragStart(event: DragStartEvent) {
    const id = String(event.active.data.current?.itemId ?? '')
    const item = findItem(items, id)
    if (!item) return
    const sourceContainerId =
      item.kind === 'folder' ? null : (findLinkLocation(items, id)?.containerId ?? null)
    const containers = measureContainers(scope.current, items)
    const panel =
      sourceContainerId === null
        ? null
        : (containers.find((container) => container.id === sourceContainerId)?.rect ?? null)
    const root = containers.find((container) => container.id === null)?.rect
    const current: ShortcutDrag = {
      item,
      sourceContainerId,
      sourcePanelCoversRoot: Boolean(panel && root && panelCoversRoot(panel, root)),
    }
    active.current = current
    committedGesture.current = null
    pendingRelease.current = null
    sourcePanel.current = panel
    exitingFolder.current = false
    folderReentry.current = null
    handledGesture.current = true
    clearGroup()
    clearPageDwell()
    setDrag(current)
    setFolderExitCandidate(false)
    setPageEdge(null)
    updatePreview(null)
    scope.current?.querySelectorAll<HTMLElement>('[data-item-motion]').forEach((node) => {
      node.getAnimations().forEach((animation) => animation.cancel())
    })
    refreshPreview()
  }

  function onDragEnd() {
    const current = active.current
    if (!current) return reset()
    let drop: ShortcutDrop | null = null
    const intent = pointer.current ? evaluatePointer(current, pointer.current).intent : null
    if (intent) {
      const displayed = currentPreview.current
      const grouped = Boolean(
        intent.group &&
        displayed?.ready &&
        sameIntent(displayed.intent, intent) &&
        group.current?.targetId === intent.group.targetId &&
        group.current.kind === intent.group.kind &&
        performance.now() - group.current.since >= GROUP_DWELL_MS,
      )
      drop = { intent, grouped }
    }
    onDrop(current, drop)
    reset()
  }

  return {
    drag,
    preview,
    folderExitCandidate,
    pageEdge,
    sensors,
    collisionDetection,
    onDragStart,
    onDragMove: refreshPreview,
    onDragOver: refreshPreview,
    onDragEnd,
    onDragCancel,
    onLayoutReady,
    suppressGestureClick: () => {
      handledGesture.current = true
    },
  }
}
