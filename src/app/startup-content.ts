import { repairWorkspaceNodes } from '../features/workspace/startup'
import {
  prepareStartupPaging,
  setStartupPage,
} from '../features/quick-links/services/startup-paging'
import { getStartupBackground, readStartupImage } from '../shared/services/startup-images'
import {
  readStartupLinks,
  renderStartupLinks,
} from '../features/quick-links/services/startup-links'
import { formatDate, formatTime } from '../shared/utils/date-format'
import {
  getEngine,
  getHttpUrl,
  getSearchCommand,
  resolveSearchTarget,
} from '../features/search/constants'
import { quickAccessKey } from '../features/quick-access/services/quick-access-keys'
import {
  SHORTCUT_ACTIVATION_DISTANCE,
  SHORTCUT_LONG_PRESS_MS,
} from '../features/quick-links/services/drag-config'
import {
  installShortcutInteraction,
  isShortcutKeyboardInput,
} from '../features/quick-links/services/shortcut-interaction'

installShortcutInteraction()

const root = document.documentElement
const ready = () => root.dataset.startup === 'ready'
const enqueue = (action: () => void) => (window.__tmtEarlyActions ??= []).push(action)
function listen<K extends keyof WindowEventMap>(
  type: K,
  listener: (event: WindowEventMap[K]) => void,
  signal: AbortSignal,
) {
  window.addEventListener(type, listener, { capture: true, signal })
}
function onDocument<K extends keyof DocumentEventMap>(
  type: K,
  listener: (event: DocumentEventMap[K]) => void,
  capture = false,
) {
  document.addEventListener(type, listener, capture)
}
function query<T extends Element = HTMLElement>(selector: string): T | null {
  return document.querySelector<T>(selector)
}
function replayPointer(type: string, event: PointerEvent, target: EventTarget = document) {
  target.dispatchEvent(new PointerEvent(type, event))
}

const settings = window.__tmtStartupSettings
const cachedLinks = readStartupLinks()
const images: Record<string, string | undefined> = Object.create(null)
for (const item of (cachedLinks ?? []).flatMap((item) =>
  item.kind === 'folder' ? item.children : [item],
)) {
  if (item.iconAssetId) images[item.iconAssetId] = readStartupImage(item.iconAssetId)
}
const backgroundUrl = settings
  ? getStartupBackground(settings.background)
  : '/backgrounds/mist.webp'
window.__tmtFirstFrame = {
  settings: settings ?? null,
  ...(cachedLinks ? { links: cachedLinks } : {}),
  images,
  backgroundUrl,
}
const now = new Date()
root.dataset.startupTime = now.toISOString()
function hidden(selector: string, value: boolean) {
  const element = query(selector)
  if (element) element.hidden = value
}
if (settings) {
  hidden('[data-startup-widget="clock"]', !settings.showClock)
  hidden('[data-startup-widget="date"]', !settings.showDate)
  hidden('[data-startup-widget="search"]', !settings.showSearch)
  repairWorkspaceNodes(document, settings.workspaceLayout)
  hidden('.clock-period', settings.clockFormat !== '12h')
  hidden('.clock', !settings.showClock)
  hidden('.date-display', !settings.showDate)
  hidden('.search-form', !settings.showSearch)
  hidden('[data-startup-widget="links"]', !settings.showQuickLinks)
}
const clock = query<HTMLTimeElement>('.clock time')
const date = query<HTMLTimeElement>('.date-display time')
if (clock) {
  clock.textContent = formatTime(now, settings?.clockFormat ?? '24h')
  clock.dateTime = now.toISOString()
}
if (date) {
  date.textContent = formatDate(now, settings?.dateFormat ?? 'full')
  date.dateTime = formatDate(now, 'iso')
}
const period = query('.clock-period')
if (period) period.textContent = now.getHours() < 12 ? '上午' : '下午'
const customEngines = settings?.customSearchEngines ?? []
const engine = getEngine(settings?.searchEngine ?? 'google', customEngines)
const trigger = query('.engine-trigger')
trigger?.setAttribute('aria-label', `搜索引擎：${engine.name}`)
const engineName = trigger?.querySelector('span')
if (engineName) engineName.textContent = engine.name
const links = query('.quick-links')
if (links && cachedLinks) links.innerHTML = renderStartupLinks(cachedLinks)
if (links) prepareStartupPaging(links)
const scene = query('.scene-image')
if (scene && settings) {
  const background = settings.background
  const source = backgroundUrl
  let image = scene.querySelector('img')
  if (source) {
    if (!image) {
      image = document.createElement('img')
      image.alt = ''
      image.decoding = 'sync'
      image.fetchPriority = 'high'
      scene.append(image)
    }
    image.setAttribute('src', source)
  } else image?.remove()
  const fill =
    background.mode === 'solid'
      ? background.solidColor
      : background.mode === 'gradient'
        ? `linear-gradient(${background.gradientDirection}deg, ${background.gradientFrom}, ${background.gradientTo})`
        : ''
  const filter =
    background.blur || background.brightness !== 1
      ? `blur(${background.blur}px) brightness(${background.brightness})`
      : ''
  const transform = background.blur ? 'scale(1.06)' : ''
  const style = [
    fill && `background:${fill}`,
    filter && `filter:${filter}`,
    transform && `transform:${transform}`,
  ]
    .filter(Boolean)
    .join(';')
  if (style) scene.setAttribute('style', style)
  else scene.removeAttribute('style')
}

// Native navigation and search work even if React never arrives. During IME
// composition, keep Enter in the input. React takes ownership at its first commit.
let composing = false
function updateSearchHint(input: HTMLInputElement) {
  const command = getSearchCommand(input.value, customEngines)
  input.classList.toggle('has-search-command', Boolean(command))
  const hint = query('#search-command-hint')
  if (hint) {
    hint.textContent = command?.hint ?? ''
    hint.hidden = !command
  }
}
onDocument('compositionstart', () => {
  composing = true
  root.dataset.composing = 'true'
})
onDocument('compositionend', () => {
  composing = false
  delete root.dataset.composing
})
onDocument('input', (event) => {
  if (
    ready() ||
    !(event.target instanceof HTMLInputElement) ||
    !event.target.matches('.search-input')
  )
    return
  event.target.classList.toggle('url-input', Boolean(getHttpUrl(event.target.value)))
  updateSearchHint(event.target)
})

// Resolve by item ID on replay: authoritative links or cached icons can replace
// the static markup before the deferred grid takes ownership of the request.
function findShortcutTrigger(itemId: string): HTMLElement | null {
  const item = [...document.querySelectorAll<HTMLElement>('.quick-links [data-item-id]')].find(
    (item) => item.dataset.itemId === itemId,
  )
  return item?.querySelector<HTMLElement>('.link-anchor') ?? null
}

function queueShortcutMenu(event: MouseEvent | KeyboardEvent) {
  const itemId =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('.quick-links [data-item-id]')?.dataset.itemId
      : undefined
  if (itemId === undefined) return false
  const keyboard = event instanceof KeyboardEvent || isShortcutKeyboardInput()
  event.preventDefault()
  enqueue(() => {
    root.dataset.shortcutInput = keyboard ? 'keyboard' : 'pointer'
    findShortcutTrigger(itemId)?.dispatchEvent(
      event instanceof KeyboardEvent
        ? new KeyboardEvent('keydown', event)
        : new MouseEvent('contextmenu', event),
    )
  })
  return true
}

onDocument(
  'contextmenu',
  (event) => {
    if (!ready()) queueShortcutMenu(event)
  },
  true,
)
onDocument(
  'keydown',
  (event) => {
    if (ready() || event.defaultPrevented) return
    if (composing || event.isComposing || event.keyCode === 229) {
      if (
        event.key === 'Enter' &&
        event.target instanceof HTMLInputElement &&
        event.target.matches('.search-input')
      )
        event.preventDefault()
      return
    }
    // Preventing the key's native default also prevents a duplicate contextmenu.
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      if (!event.repeat) queueShortcutMenu(event)
      return
    }
    if (event.target instanceof Element && event.target.closest('.engine-trigger')) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        enqueue(() => {
          query('.engine-trigger')?.dispatchEvent(new KeyboardEvent('keydown', event))
        })
        return
      }
    }
    if (
      event.key === 'Escape' &&
      event.target instanceof HTMLInputElement &&
      event.target.matches('.search-input')
    ) {
      event.target.value = ''
      event.target.classList.remove('url-input')
      updateSearchHint(event.target)
      return
    }
    if (query('dialog[open]')) return
    const action = quickAccessKey(event)
    if (action === 'open') {
      event.preventDefault()
      // Click reaches React's committed handler even before passive hotkeys install.
      enqueue(() => {
        if (!query('dialog[open]')) query<HTMLButtonElement>('.quick-access-trigger')?.click()
      })
    } else if (action === 'search') {
      const input = query<HTMLInputElement>('.search-input')
      if (input && input.getClientRects().length > 0) {
        event.preventDefault()
        input.focus()
      }
    }
  },
  true,
)
// A press can begin on the static links and cross the drag threshold after hydration.
// Preserve that native sequence so the interactive grid receives its original start.
onDocument(
  'pointerdown',
  (start) => {
    if (
      ready() ||
      !['mouse', 'touch', 'pen'].includes(start.pointerType) ||
      !start.isPrimary ||
      start.button !== 0 ||
      start.ctrlKey ||
      start.metaKey ||
      start.altKey ||
      start.shiftKey ||
      !(start.target instanceof Element)
    )
      return
    const target = start.target.closest<HTMLElement>('.quick-links .link-anchor')
    const itemId = target?.closest<HTMLElement>('[data-item-id]')?.dataset.itemId
    if (!target || itemId === undefined) return
    let latest = start
    let moved = false
    let ended = false
    let cancelled = false
    let opened = false
    let terminalFrame: number | undefined
    const movement = new AbortController()
    const invalidation = new AbortController()
    let clickSuppression: AbortController | undefined
    const preventClick = (event: MouseEvent) => {
      if (event.detail <= 0) return
      event.preventDefault()
      event.stopPropagation()
      if (event.type === 'click') clearClickSuppression()
    }
    const clearClickSuppression = () => {
      clickSuppression?.abort()
    }
    const suppressRelease = () => {
      clickSuppression = new AbortController()
      listen('mousedown', preventClick, clickSuppression.signal)
      listen('click', preventClick, clickSuppression.signal)
      listen('pointerdown', clearClickSuppression, clickSuppression.signal)
    }
    const stopMovement = () => {
      clearTimeout(timer)
      movement.abort()
    }
    const stop = () => {
      stopMovement()
      if (terminalFrame !== undefined) cancelAnimationFrame(terminalFrame)
      invalidation.abort()
    }
    const move = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return
      latest = event
      if (
        !opened &&
        !moved &&
        Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) >
          SHORTCUT_ACTIVATION_DISTANCE
      ) {
        moved = true
        clearTimeout(timer)
        suppressRelease()
      }
    }
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return
      latest = event
      ended = true
      stopMovement()
    }
    const cancel = () => {
      cancelled = true
      stop()
      clearClickSuppression()
    }
    const additionalPointer = (event: PointerEvent) => {
      if (event.isTrusted) cancel()
    }
    const cancelPointer = (event: PointerEvent) => {
      if (event.pointerId === start.pointerId) cancel()
    }
    const timer =
      start.pointerType === 'mouse'
        ? undefined
        : setTimeout(() => {
            const trigger = findShortcutTrigger(itemId)
            if (moved || !trigger) return
            opened = true
            suppressRelease()
            trigger.dispatchEvent(
              new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: start.clientX,
                clientY: start.clientY,
              }),
            )
          }, SHORTCUT_LONG_PRESS_MS)
    listen('pointermove', move, movement.signal)
    listen('pointerup', finish, movement.signal)
    listen('pointercancel', cancelPointer, invalidation.signal)
    listen('pointerdown', additionalPointer, invalidation.signal)
    if (start.pointerType !== 'mouse') listen('scroll', cancel, movement.signal)
    listen('blur', cancel, invalidation.signal)
    enqueue(() => {
      stopMovement()
      clearClickSuppression()
      const trigger = findShortcutTrigger(itemId)
      if (cancelled || opened || !trigger || (ended && !moved)) {
        stop()
        return
      }
      if (!ended) stop()
      root.dataset.shortcutInput = 'pointer'
      replayPointer('pointerdown', start, trigger)
      if (moved) replayPointer('pointermove', latest)
      if (ended)
        terminalFrame = requestAnimationFrame(() => {
          if (cancelled) return
          replayPointer('pointerup', latest)
          stop()
        })
    })
  },
  true,
)
onDocument('submit', (event) => {
  if (
    ready() ||
    !(event.target instanceof HTMLFormElement) ||
    !event.target.matches('.search-form')
  )
    return
  event.preventDefault()
  if (composing) return
  const input = event.target.querySelector<HTMLInputElement>('.search-input')
  const target = resolveSearchTarget(input?.value ?? '', engine, customEngines)
  if (target) window.location.assign(target)
})
onDocument(
  'click',
  (event) => {
    if (ready() || !(event.target instanceof Element)) return
    const control = event.target.closest<HTMLElement>('#root button')
    if (!control || control.matches('.search-submit')) return
    event.preventDefault()
    if (control.dataset.page !== undefined) {
      setStartupPage(control.closest<HTMLElement>('.shortcut-pager')!, Number(control.dataset.page))
      return
    }
    const keyboard = isShortcutKeyboardInput()
    const shortcut = Boolean(control.closest('.quick-links'))
    const itemId = control.closest<HTMLElement>('.quick-links [data-item-id]')?.dataset.itemId
    enqueue(() => {
      if (!shortcut) {
        if (control.isConnected) control.click()
        return
      }
      const trigger = itemId === undefined ? control : findShortcutTrigger(itemId)
      if (!trigger?.isConnected) return
      root.dataset.shortcutInput = keyboard ? 'keyboard' : 'pointer'
      trigger.dispatchEvent(new MouseEvent('click', event))
    })
  },
  true,
)
performance.mark('tmt:static-ready')
