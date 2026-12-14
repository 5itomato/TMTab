import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { QuickLinkItem } from '../types'
import { gridCapacity } from '../services/grid-capacity'
import type {
  PageDirection,
  ShortcutPageSnapshot,
  ShortcutPagingHandle,
} from '../services/shortcut-paging'

/** Pagination is view state; the repository keeps one ordered list. */
export function ShortcutPager({
  items,
  initialPage = 0,
  initialCapacity,
  disabled,
  revealItemId,
  controlRef,
  dragging = false,
  pageEdge,
  onLayoutReady,
  children,
}: {
  readonly items: readonly QuickLinkItem[]
  readonly initialPage?: number
  readonly initialCapacity?: number
  readonly disabled: boolean
  readonly revealItemId?: string | null
  readonly controlRef?: RefObject<ShortcutPagingHandle | null>
  readonly dragging?: boolean
  readonly pageEdge?: PageDirection | null
  readonly onLayoutReady?: () => void
  readonly children: (items: readonly QuickLinkItem[], inactive: boolean) => ReactNode
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [capacity, setCapacity] = useState(initialCapacity ?? (items.length || 1))
  const [selected, setSelected] = useState(initialPage)
  const [lastPropReveal, setLastPropReveal] = useState(revealItemId)
  const [controlReveal, setControlReveal] = useState<{ id: string } | null>(null)
  const propRevealChanged = lastPropReveal !== revealItemId
  if (propRevealChanged) {
    setLastPropReveal(revealItemId)
    if (controlReveal) setControlReveal(null)
  }
  const revealRequest = !propRevealChanged && controlReveal ? controlReveal : revealItemId
  const revealId = typeof revealRequest === 'object' ? revealRequest?.id : revealRequest
  const revealIndex = items.findIndex((item) => item.id === revealId)
  const [lastReveal, setLastReveal] = useState({
    request: revealRequest,
    index: revealIndex,
    capacity,
  })
  const revealChanged =
    lastReveal.request !== revealRequest ||
    lastReveal.index !== revealIndex ||
    lastReveal.capacity !== capacity
  if (revealChanged) {
    setLastReveal({ request: revealRequest, index: revealIndex, capacity })
  }
  const pages = Math.max(1, Math.ceil(items.length / capacity))
  const requestedPage =
    revealChanged && revealIndex >= 0 ? Math.floor(revealIndex / capacity) : selected
  const page = Math.min(requestedPage, pages - 1)
  if (selected !== page) setSelected(page)
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null)
  const suppressClick = useRef(false)
  const wheel = useRef({ last: -Infinity, total: 0, time: 0 })
  const resizeFocus = useRef<{ id: string; element: HTMLElement } | null>(null)
  const snapshot = useRef<ShortcutPageSnapshot | null>(null)
  const readyCallback = useRef(onLayoutReady)
  const lastDragging = useRef(dragging)
  const [transitioning, setTransitioning] = useState(false)

  useLayoutEffect(() => {
    readyCallback.current = onLayoutReady
  }, [onLayoutReady])

  useLayoutEffect(() => {
    if (!controlRef) return
    const handle: ShortcutPagingHandle = {
      getSnapshot: () => {
        const current = snapshot.current
        const element = viewport.current
        return current && element ? { ...current, rect: element.getBoundingClientRect() } : null
      },
      step: (direction) => {
        const current = snapshot.current
        if (!current || current.transitioning || (disabled && !dragging)) return false
        const next = Math.max(0, Math.min(current.pages - 1, current.page + direction))
        if (next === current.page) return false
        snapshot.current = { ...current, transitioning: true }
        setTransitioning(true)
        setSelected(next)
        return true
      },
      reveal: (itemId) => {
        if (snapshot.current) snapshot.current = { ...snapshot.current, transitioning: true }
        setTransitioning(true)
        setControlReveal({ id: itemId })
      },
    }
    controlRef.current = handle
    return () => {
      if (controlRef.current === handle) controlRef.current = null
    }
  }, [controlRef, disabled, dragging])

  useEffect(() => {
    if (!disabled && !dragging) return
    const pending = gesture.current
    gesture.current = null
    wheel.current.total = 0
    if (pending && viewport.current?.hasPointerCapture(pending.id))
      viewport.current.releasePointerCapture(pending.id)
  }, [disabled, dragging])

  useLayoutEffect(() => {
    const element = viewport.current
    const active = document.activeElement
    const pending = resizeFocus.current
    resizeFocus.current = null
    if (pending && element && (active === pending.element || active === document.body)) {
      const index = items.findIndex((item) => item.id === pending.id)
      const anchors = element.querySelectorAll<HTMLElement>(
        '.shortcut-page:not([inert]) .link-anchor',
      )
      const target =
        index >= 0 && Math.floor(index / capacity) === page ? anchors[index % capacity] : undefined
      // Reflow can remount a card in another page; restore by item, before the next key event.
      ;(target ?? element).focus({ preventScroll: true })
      return
    }
    if (active instanceof HTMLElement && element?.contains(active) && active.closest('[inert]'))
      element.focus({ preventScroll: true })
  }, [page, capacity, items])

  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return
    let frame: number | undefined
    let timeout: ReturnType<typeof setTimeout> | undefined
    const clearReady = () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (timeout !== undefined) clearTimeout(timeout)
      frame = undefined
      timeout = undefined
    }
    const finish = () => {
      clearReady()
      frame = requestAnimationFrame(() => {
        frame = undefined
        if (!snapshot.current) return
        snapshot.current = {
          ...snapshot.current,
          rect: element.getBoundingClientRect(),
          transitioning: false,
        }
        setTransitioning(false)
        readyCallback.current?.()
      })
    }
    const measure = () => {
      const grid = element.querySelector<HTMLElement>('.shortcut-page:not([inert]) .links-grid')
      const card = grid?.querySelector<HTMLElement>('.link-anchor')
      if (!grid || !element.clientHeight) return
      const style = getComputedStyle(grid)
      const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length
      const next = card
        ? gridCapacity(
            element.clientWidth,
            element.clientHeight,
            columns,
            card.getBoundingClientRect().height,
            parseFloat(style.rowGap) || 0,
          )
        : capacity
      const active = document.activeElement
      if (next !== capacity && active instanceof HTMLElement && element.contains(active)) {
        const anchors = Array.from(
          element.querySelectorAll<HTMLElement>('.shortcut-page:not([inert]) .link-anchor'),
        )
        const index = anchors.indexOf(active)
        const item = index >= 0 ? items[page * capacity + index] : undefined
        if (item) resizeFocus.current = { id: item.id, element: active }
      }
      if (next !== capacity) {
        clearReady()
        if (snapshot.current) snapshot.current = { ...snapshot.current, transitioning: true }
        setTransitioning(true)
        setCapacity(next)
        return
      }
      const previous = snapshot.current
      const rect = element.getBoundingClientRect()
      const visibleItemIds = items
        .slice(page * capacity, (page + 1) * capacity)
        .map((item) => item.id)
      const changed =
        !previous ||
        previous.page !== page ||
        previous.pages !== pages ||
        previous.capacity !== capacity ||
        previous.rect.left !== rect.left ||
        previous.rect.top !== rect.top ||
        previous.rect.width !== rect.width ||
        previous.rect.height !== rect.height ||
        visibleItemIds.join('\0') !== previous.visibleItemIds.join('\0') ||
        lastDragging.current !== dragging
      lastDragging.current = dragging
      snapshot.current = {
        rect,
        page,
        pages,
        capacity,
        visibleItemIds,
        transitioning: Boolean(previous?.transitioning || changed),
      }
      if (!changed && !previous?.transitioning) return
      if (!changed && (frame !== undefined || timeout !== undefined)) return
      clearReady()
      setTransitioning(true)
      if (!dragging && previous && track.current) {
        const trackStyle = getComputedStyle(track.current)
        const seconds = (value: string) =>
          Math.max(
            ...value
              .split(',')
              .map((part) => parseFloat(part) * (part.trim().endsWith('ms') ? 1 : 1000)),
          )
        const duration =
          seconds(trackStyle.transitionDuration) + seconds(trackStyle.transitionDelay)
        const offset = new DOMMatrixReadOnly(trackStyle.transform).m41
        if (duration > 0 && Math.abs(offset + page * element.clientWidth) > 0.5) {
          timeout = setTimeout(finish, duration + 32)
          return
        }
      }
      finish()
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    const grid = element.querySelector('.shortcut-page:not([inert]) .links-grid')
    const card = grid?.querySelector('.link-anchor')
    if (grid) observer?.observe(grid)
    if (card) observer?.observe(card)
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === track.current && event.propertyName === 'transform') finish()
    }
    const currentTrack = track.current
    currentTrack?.addEventListener('transitionend', onTransitionEnd)
    return () => {
      clearReady()
      observer?.disconnect()
      currentTrack?.removeEventListener('transitionend', onTransitionEnd)
    }
  }, [items, page, pages, capacity, dragging, controlReveal])

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || disabled || dragging || pages < 2) return
      event.preventDefault()
      const now = performance.now()
      const state = wheel.current
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      const scaled =
        delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1)
      if (now - state.last < 450) return
      if (now - state.time > 180 || Math.sign(scaled) !== Math.sign(state.total)) state.total = 0
      state.time = now
      state.total += scaled
      if (Math.abs(state.total) < 40) return
      if (element.contains(document.activeElement)) element.focus({ preventScroll: true })
      setSelected(Math.max(0, Math.min(pages - 1, page + Math.sign(state.total))))
      state.last = now
      state.total = 0
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [disabled, dragging, page, pages])

  return (
    <div
      className={`shortcut-pager${dragging ? ' is-dragging' : ''}`}
      data-page={page}
      data-capacity={capacity}
      data-page-edge={pageEdge === -1 ? 'previous' : pageEdge === 1 ? 'next' : undefined}
      data-page-transitioning={transitioning || undefined}
    >
      <div
        ref={viewport}
        className="shortcut-pages-viewport"
        tabIndex={-1}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault()
            event.stopPropagation()
            suppressClick.current = false
          }
        }}
        onPointerDownCapture={(event) => {
          suppressClick.current = false
          if (
            disabled ||
            dragging ||
            pages < 2 ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
          )
            return
          if ((event.target as Element).closest('a, button, [data-item-id], .quick-link')) return
          gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
          if (event.pointerType === 'mouse') event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const start = gesture.current
          if (disabled || dragging || !start || start.id !== event.pointerId) return
          if (Math.abs(event.clientX - start.x) > 12) suppressClick.current = true
        }}
        onPointerUp={(event) => {
          const start = gesture.current
          gesture.current = null
          if (disabled || dragging || !start || start.id !== event.pointerId) return
          const dx = event.clientX - start.x
          if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(event.clientY - start.y) * 1.3) return
          suppressClick.current = true
          if (event.currentTarget.contains(document.activeElement))
            event.currentTarget.focus({ preventScroll: true })
          setSelected(Math.max(0, Math.min(pages - 1, page + (dx < 0 ? 1 : -1))))
        }}
        onPointerCancel={() => {
          gesture.current = null
        }}
      >
        <div
          ref={track}
          className="shortcut-pages-track"
          style={{ transform: `translate3d(-${page * 100}%, 0, 0)` }}
        >
          {Array.from({ length: pages }, (_, index) => (
            <div
              key={index}
              className="shortcut-page"
              aria-hidden={index !== page}
              inert={index !== page}
            >
              {children(items.slice(index * capacity, (index + 1) * capacity), index !== page)}
            </div>
          ))}
        </div>
      </div>
      <nav className="shortcut-page-dots" aria-label="快捷方式分页">
        {pages > 1 &&
          Array.from({ length: pages }, (_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`第 ${index + 1} 页`}
              data-page={index}
              aria-current={index === page ? 'page' : undefined}
              disabled={disabled || dragging}
              onClick={() => setSelected(index)}
            >
              <span />
            </button>
          ))}
        <span className="sr-only" role="status">
          第 {page + 1} 页，共 {pages} 页
        </span>
      </nav>
    </div>
  )
}
