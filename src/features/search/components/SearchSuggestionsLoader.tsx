import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import {
  searchPanelPlacement,
  searchViewport,
  visibleSearchAnchor,
} from '../services/search-panel-placement'
import './search-suggestions.css'

export type SuggestionDirection = 'first' | 'last'
export type SuggestionNavigation = (direction: SuggestionDirection) => boolean

export interface SearchSuggestionsProps {
  readonly query: string
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly composingRef: RefObject<boolean>
  readonly navigationRef: RefObject<SuggestionNavigation | null>
  readonly pendingFocusRef: RefObject<SuggestionDirection | null>
  readonly onDismiss: (returnFocus: boolean) => void
}

/** Query suggestions are optional behavior and never enter the native startup path. */
export function SearchSuggestionsLoader(props: SearchSuggestionsProps) {
  const { query, inputRef, composingRef, pendingFocusRef, onDismiss } = props
  const [Content, setContent] = useState<ComponentType<SearchSuggestionsProps> | null>(null)
  const [loadError, setLoadError] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (Content || loadError) return
    let active = true
    const fail = () => {
      if (!active) return
      active = false
      pendingFocusRef.current = null
      setLoadError(true)
    }
    const timer = window.setTimeout(fail, 5000)
    void import('./SearchSuggestions').then(
      (module) => {
        window.clearTimeout(timer)
        if (active) setContent(() => module.default)
      },
      () => {
        window.clearTimeout(timer)
        fail()
      },
    )
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [Content, loadError, pendingFocusRef])

  useLayoutEffect(() => {
    const panel = panelRef.current
    const form = inputRef.current?.closest('form')
    if (!panel || !form) return
    const place = () => {
      if (!visibleSearchAnchor(form)) {
        onDismiss(false)
        return
      }
      const bounds = form.getBoundingClientRect()
      const borderHeight = panel.offsetHeight - panel.clientHeight
      const preferred = Math.min(360, panel.scrollHeight + borderHeight)
      const position = searchPanelPlacement(bounds, searchViewport(), preferred, 8)
      Object.assign(panel.style, {
        position: 'fixed',
        zIndex: '30',
        left: `${position.left}px`,
        top: `${position.top}px`,
        right: 'auto',
        bottom: 'auto',
        width: `${position.width}px`,
        maxHeight: `${position.maxHeight}px`,
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(panel)
    observer.observe(form)
    const hero = form.closest('.home-hero')
    if (hero) observer.observe(hero)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
    }
  }, [query, Content, loadError, inputRef, onDismiss])

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const form = inputRef.current?.closest('form')
      if (
        event.target instanceof Node &&
        !form?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      )
        onDismiss(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [inputRef, onDismiss])

  return createPortal(
    <div
      ref={panelRef}
      id="search-suggestions"
      className="search-suggestions"
      role="region"
      aria-label="已保存的网站建议"
      onKeyDown={(event) => {
        if (event.key === 'Tab') {
          const form = inputRef.current?.closest('form')
          const target = event.shiftKey
            ? form?.querySelector<HTMLElement>('.search-submit')
            : [
                ...document.querySelectorAll<HTMLElement>(
                  'button, a[href], input, select, textarea, [tabindex]',
                ),
              ].find(
                (node) =>
                  node.tabIndex >= 0 &&
                  !node.matches(':disabled') &&
                  node.getClientRects().length > 0 &&
                  !panelRef.current?.contains(node) &&
                  form &&
                  Boolean(form.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING),
              )
          if (target) {
            event.preventDefault()
            onDismiss(false)
            target.focus({ preventScroll: true })
          }
          return
        }
        if (
          event.key !== 'Escape' ||
          composingRef.current ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229
        )
          return
        event.preventDefault()
        event.stopPropagation()
        onDismiss(true)
      }}
    >
      {Content ? (
        <Content {...props} />
      ) : loadError ? (
        <div className="search-suggestions-notice" role="status">
          <p>网站建议暂不可用，仍可按 Enter 搜索。</p>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              pendingFocusRef.current = null
              inputRef.current?.focus({ preventScroll: true })
              setLoadError(false)
            }}
          >
            重试网站建议
          </button>
        </div>
      ) : (
        <p className="search-suggestions-notice" role="status">
          正在查找已保存的网站…
        </p>
      )}
    </div>,
    document.body,
  )
}
