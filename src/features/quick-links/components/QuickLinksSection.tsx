import {
  Component,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { getQuickLinksFirstSnapshot, quickLinksResource } from '@/shared/services/app-data'
import { renderStartupLinks } from '../services/startup-links'
import { warmStartupIcons } from '../services/warm-startup-icons'
import { SHORTCUT_DRAG_CONFIG } from '../services/drag-config'
import { prepareStartupPaging, setStartupPage } from '../services/startup-paging'
import type { ShortcutPageLayout } from '../services/shortcut-paging'
import {
  focusShortcutFromKeyboard,
  installShortcutInteraction,
  isShortcutKeyboardInput,
} from '../services/shortcut-interaction'
import '@/styles/quick-links.css'

type Grid = (typeof import('./QuickLinksGrid'))['QuickLinksGrid']
type DashboardGrid = (typeof import('./DashboardLinksGrid'))['DashboardLinksGrid']
type Target = { readonly itemId: string } | { readonly action: string }
type Interaction = (
  | {
      readonly type: 'click' | 'contextmenu' | 'keydown'
      readonly target: Target
      readonly init?: MouseEventInit & KeyboardEventInit
    }
  | {
      readonly type: 'drag'
      readonly target: Target
      readonly start: PointerEventInit
      latest: PointerEventInit
      ended: boolean
      canceled: boolean
      replayed: boolean
    }
) & { readonly keyboard: boolean }

const failedMarkup =
  '<p class="inline-error" role="alert">常用网站暂时无法加载，请重新加载页面后再试。<button type="button" data-startup-action="reload">重新加载页面</button></p>'

class QuickLinksBoundary extends Component<
  { readonly children: ReactNode; readonly fallback: ReactNode },
  { readonly failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function interactionTarget(element: EventTarget | null): Target | undefined {
  if (!(element instanceof Element)) return undefined
  const action = element.closest<HTMLElement>('[data-startup-action]')?.dataset.startupAction
  if (action) return { action }
  const itemId = element.closest<HTMLElement>('[data-item-id]')?.dataset.itemId
  return itemId === undefined ? undefined : { itemId }
}

function findTrigger(parent: HTMLElement, target: Target): HTMLElement | null {
  if ('itemId' in target) {
    const item = [...parent.querySelectorAll<HTMLElement>('[data-item-id]')].find(
      (item) => item.dataset.itemId === target.itemId,
    )
    return item?.querySelector<HTMLElement>('.link-anchor') ?? null
  }
  return target.action === 'add-folder'
    ? parent.querySelector<HTMLElement>('.quick-links-actions button, .dash-toolbar-actions button')
    : parent.querySelector<HTMLElement>('[data-add-website]')
}

function pointerInit(event: globalThis.PointerEvent): PointerEventInit {
  return {
    bubbles: true,
    cancelable: true,
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    isPrimary: event.isPrimary,
    button: event.button,
    buttons: event.buttons,
    clientX: event.clientX,
    clientY: event.clientY,
  }
}

function restorePageControlFocus(
  element: HTMLElement | null | undefined,
  previous: HTMLElement | null,
): HTMLElement | null {
  if (!previous || previous.isConnected) return previous
  if (document.activeElement !== document.body) return null
  const target =
    element?.querySelector<HTMLElement>('.shortcut-page-dots button[aria-current="page"]') ??
    element?.querySelector<HTMLElement>('[data-add-website]')
  focusShortcutFromKeyboard(target)
  return target && document.activeElement === target ? target : null
}

export function QuickLinksSection() {
  const { settings } = useSettings()
  const layoutMode = settings.layoutMode
  const useBrowserFavicon = settings.useBrowserFavicon
  const snapshot = useSyncExternalStore(
    quickLinksResource.subscribe,
    quickLinksResource.getSnapshot,
    getQuickLinksFirstSnapshot,
  )
  const [iconRevision, setIconRevision] = useState(0)
  const [firstState] = useState(() => ({
    layoutMode,
    useBrowserFavicon,
    markup:
      typeof document === 'undefined'
        ? undefined
        : document.querySelector('.quick-links[data-startup-links]')?.innerHTML,
  }))
  const [firstPageFocus] = useState(() =>
    typeof document === 'undefined'
      ? null
      : document.querySelector<HTMLElement>('.quick-links .shortcut-page-dots button:focus'),
  )
  const pageFocus = useRef(firstPageFocus)
  const paging = useRef<ShortcutPageLayout>({ page: 0, capacity: snapshot.value.length || 1 })
  const usingFirstMarkup =
    snapshot === getQuickLinksFirstSnapshot() &&
    iconRevision === 0 &&
    layoutMode === firstState.layoutMode &&
    useBrowserFavicon === firstState.useBrowserFavicon &&
    Boolean(firstState.markup)
  const html = useMemo(
    () =>
      usingFirstMarkup
        ? firstState.markup!
        : renderStartupLinks(snapshot.value, iconRevision === 0, layoutMode, useBrowserFavicon),
    [snapshot, iconRevision, layoutMode, useBrowserFavicon, usingFirstMarkup, firstState.markup],
  )
  useEffect(() => {
    if (snapshot.isLoading) return
    let active = true
    void warmStartupIcons(snapshot.value).then(() => {
      if (active) setIconRevision((revision) => revision + 1)
    })
    return () => {
      active = false
    }
  }, [snapshot.value, snapshot.isLoading])
  const initialMarkup = useMemo(() => {
    const error = snapshot.error?.replace(
      /[&<>]/g,
      (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]!,
    )
    return {
      __html:
        html +
        (error
          ? `<p class="inline-error" role="alert">${error}<button type="button" data-startup-action="retry">重新读取</button></p>`
          : ''),
    }
  }, [html, snapshot.error])
  const errorMarkup = useMemo(() => ({ __html: html + failedMarkup }), [html])
  const [GridComponent, setGrid] = useState<Grid | null>(null)
  const [DashboardComponent, setDashboard] = useState<DashboardGrid | null>(null)
  const [failed, setFailed] = useState(false)
  const section = useRef<HTMLElement>(null)
  const parent = useRef<HTMLElement | null>(null)
  const gridModule = useRef<Promise<Grid> | null>(null)
  const dashboardModule = useRef<Promise<DashboardGrid> | null>(null)
  const interaction = useRef<Interaction | null>(null)
  const stopGesture = useRef<(() => void) | null>(null)
  const stopClickSuppression = useRef<(() => void) | null>(null)
  const alive = useRef(true)

  const activeInteractive = layoutMode === 'dashboard' ? DashboardComponent : GridComponent

  // Load DashboardGrid automatically once hydrated into dashboard mode so full interactive features are ready.
  useEffect(() => {
    if (layoutMode !== 'dashboard' || DashboardComponent) return
    dashboardModule.current ??= import('./DashboardLinksGrid').then(
      (module) => module.DashboardLinksGrid,
    )
    void dashboardModule.current
      .then((Component) => {
        if (alive.current) setDashboard(() => Component)
      })
      .catch(() => {
        if (alive.current) setFailed(true)
      })
  }, [layoutMode, DashboardComponent])

  useLayoutEffect(() => {
    const element = section.current
    if (!element || activeInteractive || layoutMode !== 'centered') return
    parent.current = element.parentElement
    const measure = () => {
      const page = usingFirstMarkup
        ? Number(element.querySelector<HTMLElement>('.shortcut-pager')?.dataset.page ?? 0)
        : paging.current.page
      const previous = pageFocus.current
      paging.current = prepareStartupPaging(element, page)
      pageFocus.current = restorePageControlFocus(element, previous)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    const viewport = element.querySelector('.shortcut-pages-viewport')
    const grid = element.querySelector('.shortcut-pages-viewport > .links-grid')
    const card = grid?.querySelector('.link-anchor')
    for (const target of [viewport, grid, card]) if (target) observer?.observe(target)
    return () => observer?.disconnect()
  }, [activeInteractive, html, layoutMode, usingFirstMarkup])

  useLayoutEffect(() => {
    if (layoutMode !== 'centered') return
    const element = section.current ?? parent.current?.querySelector<HTMLElement>('.quick-links')
    pageFocus.current = restorePageControlFocus(element, pageFocus.current)
  })

  useEffect(() => {
    const element = section.current
    if (!element || GridComponent || layoutMode !== 'centered') return
    const check = () => {
      if (!element.getClientRects().length) return
      const grid = element.querySelector('.links-grid')
      if (
        !grid ||
        (snapshot.value.length <= paging.current.capacity &&
          element.scrollHeight <= element.clientHeight + 1 &&
          grid.getBoundingClientRect().bottom <= element.getBoundingClientRect().bottom)
      )
        return
      gridModule.current ??= import('./QuickLinksGrid').then((module) => module.QuickLinksGrid)
      void gridModule.current
        .then((Grid) => {
          if (alive.current) setGrid(() => Grid)
        })
        .catch(() => {
          if (alive.current) setFailed(true)
        })
    }
    check()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(check)
    observer.observe(element)
    const grid = element.querySelector('.links-grid')
    const card = element.querySelector('.link-anchor')
    if (grid) observer.observe(grid)
    if (card) observer.observe(card)
    return () => observer.disconnect()
  }, [GridComponent, html, snapshot.value.length, layoutMode])

  useEffect(() => {
    alive.current = true
    installShortcutInteraction()
    void quickLinksResource.ensureLoaded()
    return () => {
      alive.current = false
      stopGesture.current?.()
      stopClickSuppression.current?.()
    }
  }, [])

  const loadCentered = () => {
    gridModule.current ??= import('./QuickLinksGrid').then((module) => module.QuickLinksGrid)
    return gridModule.current
  }
  const loadDashboard = () => {
    dashboardModule.current ??= import('./DashboardLinksGrid').then(
      (module) => module.DashboardLinksGrid,
    )
    return dashboardModule.current
  }
  const preload = () => {
    if (layoutMode === 'dashboard') void loadDashboard().catch(() => undefined)
    else void loadCentered().catch(() => undefined)
  }
  const activate = (next: Interaction) => {
    interaction.current = next
    parent.current = section.current?.parentElement ?? null
    if (layoutMode === 'dashboard') {
      void Promise.all([loadDashboard(), quickLinksResource.ensureLoaded()])
        .then(([Component]) => {
          if (alive.current) setDashboard(() => Component)
        })
        .catch(() => {
          if (alive.current) setFailed(true)
        })
    } else {
      void Promise.all([loadCentered(), quickLinksResource.ensureLoaded()])
        .then(([Grid]) => {
          if (alive.current) setGrid(() => Grid)
        })
        .catch(() => {
          if (alive.current) setFailed(true)
        })
    }
  }

  useEffect(() => {
    if (!activeInteractive || !parent.current || !interaction.current) return
    const pending = interaction.current
    interaction.current = null
    if (pending.type === 'drag' && pending.canceled) return
    const trigger = findTrigger(parent.current, pending.target)
    if (!trigger) return
    document.documentElement.dataset.shortcutInput = pending.keyboard ? 'keyboard' : 'pointer'
    focusShortcutFromKeyboard(trigger)
    let terminalFrame: number | undefined
    if (pending.type === 'drag') {
      pending.replayed = true
      trigger.dispatchEvent(new PointerEvent('pointerdown', pending.start))
      document.dispatchEvent(new PointerEvent('pointermove', pending.latest))
      if (pending.ended)
        terminalFrame = requestAnimationFrame(() => {
          if (!alive.current || pending.canceled) return
          document.dispatchEvent(new PointerEvent('pointerup', { ...pending.latest, buttons: 0 }))
          stopGesture.current?.()
        })
    } else {
      trigger.dispatchEvent(
        pending.type === 'keydown'
          ? new KeyboardEvent(pending.type, { ...pending.init, bubbles: true, cancelable: true })
          : new MouseEvent(pending.type, { ...pending.init, bubbles: true, cancelable: true }),
      )
    }
    return () => {
      if (terminalFrame !== undefined) cancelAnimationFrame(terminalFrame)
    }
  }, [activeInteractive])

  const pointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const target = interactionTarget(event.target)
    if (
      !target ||
      !('itemId' in target) ||
      event.button !== 0 ||
      event.isPrimary === false ||
      !['mouse', 'touch', 'pen'].includes(event.pointerType) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return
    stopGesture.current?.()
    stopClickSuppression.current?.()
    preload()
    const start = pointerInit(event.nativeEvent)
    const mouse = event.pointerType === 'mouse'
    let pending: Extract<Interaction, { type: 'drag' }> | null = null
    let moved = false
    let opened = false
    const cancelClick = (event: MouseEvent) => {
      if (event.detail <= 0) return
      event.preventDefault()
      event.stopPropagation()
      if (event.type === 'click') stopClickSuppression.current?.()
    }
    const clearClickSuppression = () => {
      window.removeEventListener('mousedown', cancelClick, true)
      window.removeEventListener('click', cancelClick, true)
      window.removeEventListener('pointerdown', clearClickSuppression, true)
      stopClickSuppression.current = null
    }
    const suppressRelease = () => {
      stopClickSuppression.current = clearClickSuppression
      window.addEventListener('mousedown', cancelClick, true)
      window.addEventListener('click', cancelClick, true)
      window.addEventListener('pointerdown', clearClickSuppression, { capture: true, once: true })
    }
    const move = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== start.pointerId) return
      if (opened) return
      if (pending) {
        pending.latest = pointerInit(event)
        return
      }
      if (
        Math.hypot(event.clientX - (start.clientX ?? 0), event.clientY - (start.clientY ?? 0)) <=
        SHORTCUT_DRAG_CONFIG.activationDistance
      )
        return
      moved = true
      clearTimeout(timer)
      pending = {
        type: 'drag',
        target,
        start,
        latest: pointerInit(event),
        ended: false,
        canceled: false,
        replayed: false,
        keyboard: false,
      }
      suppressRelease()
      activate(pending)
    }
    const finish = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== start.pointerId) return
      if (pending) {
        pending.latest = pointerInit(event)
        pending.ended = true
        if (!pending.replayed) {
          stopMovement()
          return
        }
      }
      stopGesture.current?.()
    }
    const cancel = () => {
      if (pending?.canceled) return
      stopGesture.current?.()
      clearClickSuppression()
      if (pending) {
        pending.ended = true
        pending.canceled = true
        if (pending.replayed)
          document.dispatchEvent(
            new PointerEvent('pointercancel', { ...pending.latest, buttons: 0 }),
          )
      }
    }
    const cancelPointer = (event: globalThis.PointerEvent) => {
      if (event.pointerId === start.pointerId) cancel()
    }
    const additionalPointer = (event: globalThis.PointerEvent) => {
      if (event.isTrusted) cancel()
    }
    const timer = mouse
      ? undefined
      : setTimeout(() => {
          if (moved) return
          opened = true
          suppressRelease()
          activate({ type: 'contextmenu', target, init: start, keyboard: false })
        }, SHORTCUT_DRAG_CONFIG.longPressMs)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', cancelPointer, true)
    window.addEventListener('pointerdown', additionalPointer, true)
    window.addEventListener('blur', cancel)
    if (!mouse) window.addEventListener('scroll', cancel, true)
    const stopMovement = () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('scroll', cancel, true)
    }
    stopGesture.current = () => {
      stopMovement()
      window.removeEventListener('pointercancel', cancelPointer, true)
      window.removeEventListener('pointerdown', additionalPointer, true)
      window.removeEventListener('blur', cancel)
      stopGesture.current = null
    }
  }

  const readonlyGrid = (showError: boolean) => (
    <section
      ref={section}
      className={layoutMode === 'dashboard' ? 'quick-links dashboard-links' : 'quick-links'}
      aria-label="常用网站"
      aria-busy="false"
      data-startup-links=""
      onPointerEnter={preload}
      onFocusCapture={(event) => {
        pageFocus.current = event.target.matches('.shortcut-page-dots button') ? event.target : null
        preload()
      }}
      onBlurCapture={() => {
        pageFocus.current = null
      }}
      onPointerDownCapture={pointerDown}
      onClick={(event) => {
        if (!(event.target instanceof Element) || !event.target.closest('button')) return
        const pageControl = event.target.closest<HTMLElement>('button[data-page]')
        if (pageControl) {
          paging.current = setStartupPage(
            pageControl.closest<HTMLElement>('.shortcut-pager')!,
            Number(pageControl.dataset.page),
          )
          return
        }
        const target = interactionTarget(event.target)
        if (!target) return
        event.preventDefault()
        if ('action' in target && target.action === 'reload') {
          window.location.reload()
          return
        }
        if ('action' in target && target.action === 'retry') {
          void quickLinksResource.retry()
          return
        }
        activate({
          type: 'click',
          target,
          keyboard: isShortcutKeyboardInput(),
          init: { detail: event.detail },
        })
      }}
      onContextMenu={(event) => {
        const target = interactionTarget(event.target)
        if (!target || !('itemId' in target)) return
        event.preventDefault()
        stopGesture.current?.()
        activate({
          type: 'contextmenu',
          target,
          keyboard: isShortcutKeyboardInput(),
          init: { clientX: event.clientX, clientY: event.clientY },
        })
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
        const target = interactionTarget(event.target)
        if (!target || !('itemId' in target) || event.repeat) return
        event.preventDefault()
        activate({
          type: 'keydown',
          target,
          keyboard: true,
          init: { key: event.key, shiftKey: event.shiftKey },
        })
      }}
      dangerouslySetInnerHTML={showError ? errorMarkup : initialMarkup}
    />
  )

  if (layoutMode === 'dashboard') {
    return DashboardComponent ? (
      <QuickLinksBoundary fallback={readonlyGrid(true)}>
        <DashboardComponent />
      </QuickLinksBoundary>
    ) : (
      readonlyGrid(failed)
    )
  }

  return GridComponent ? (
    <QuickLinksBoundary fallback={readonlyGrid(true)}>
      <GridComponent initialPage={paging.current.page} initialCapacity={paging.current.capacity} />
    </QuickLinksBoundary>
  ) : (
    readonlyGrid(failed)
  )
}
