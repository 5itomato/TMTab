import { useState, useRef, useLayoutEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { SEARCH_ENGINES, getEngine } from '../constants'
import {
  searchPanelPlacement,
  searchViewport,
  visibleSearchAnchor,
} from '../services/search-panel-placement'

function focusMenuItem(menu: HTMLElement, item: HTMLElement | null | undefined) {
  if (!item) return
  item.focus({ preventScroll: true })
  const bounds = item.getBoundingClientRect()
  const top = menu.getBoundingClientRect().top + menu.clientTop
  const bottom = top + menu.clientHeight
  if (bounds.top < top) menu.scrollTop += bounds.top - top
  else if (bounds.bottom > bottom) menu.scrollTop += bounds.bottom - bottom
}

export function EngineSelector() {
  const { settings, updateSettings } = useSettings()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const engines = [...SEARCH_ENGINES, ...settings.customSearchEngines]
  const engine = getEngine(settings.searchEngine, settings.customSearchEngines)

  useLayoutEffect(() => {
    if (!open) return
    const element = menu.current
    const anchor = container.current
    if (!element || !anchor) return
    const place = () => {
      if (!visibleSearchAnchor(anchor)) {
        setOpen(false)
        return
      }
      const bounds = anchor.getBoundingClientRect()
      const preferred = Math.min(320, window.innerHeight * 0.4, element.scrollHeight + 2)
      const position = searchPanelPlacement(
        { left: bounds.left - 8, top: bounds.top, bottom: bounds.bottom, width: 216 },
        searchViewport(),
        preferred,
        16,
      )
      Object.assign(element.style, {
        position: 'fixed',
        zIndex: '30',
        left: `${position.left}px`,
        top: `${position.top}px`,
        bottom: 'auto',
        width: `${position.width}px`,
        minWidth: '0',
        maxHeight: `${position.maxHeight}px`,
      })
      const active = document.activeElement
      if (active instanceof HTMLElement && element.contains(active)) focusMenuItem(element, active)
    }
    place()
    const active = document.activeElement
    focusMenuItem(
      element,
      active instanceof HTMLElement && element.contains(active)
        ? active
        : element.querySelector<HTMLElement>('[aria-checked="true"]'),
    )
    const observer = new ResizeObserver(place)
    for (const target of [
      anchor,
      anchor.closest('.home-hero'),
      anchor.closest('.hero-content'),
      anchor.closest('.widgets-layout'),
    ]) {
      if (target) observer.observe(target)
    }
    const closeOutside = (event: PointerEvent) => {
      if (
        !container.current?.contains(event.target as Node) &&
        !menu.current?.contains(event.target as Node)
      )
        setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    return () => {
      observer.disconnect()
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
    }
  }, [open, settings.customSearchEngines])

  return (
    <div
      ref={container}
      className="engine-selector"
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          !menu.current?.contains(event.relatedTarget)
        )
          setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="engine-trigger"
        aria-label={`搜索引擎：${engine.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        <span>{engine.name}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={menuId}
            className="engine-menu"
            role="menu"
            aria-label="选择搜索引擎"
            onKeyDown={(event) => {
              if (event.key === 'Tab') {
                event.preventDefault()
                setOpen(false)
                const target = event.shiftKey
                  ? trigger.current
                  : container.current
                      ?.closest('form')
                      ?.querySelector<HTMLInputElement>('.search-input')
                target?.focus({ preventScroll: true })
                return
              }
              if (event.key === 'Escape') {
                event.preventDefault()
                setOpen(false)
                trigger.current?.focus()
                return
              }
              const items = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
              )
              const current = items.findIndex((item) => item === document.activeElement)
              const next =
                event.key === 'ArrowDown'
                  ? (current + 1) % items.length
                  : event.key === 'ArrowUp'
                    ? (current - 1 + items.length) % items.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? items.length - 1
                        : null
              if (next !== null) {
                event.preventDefault()
                focusMenuItem(event.currentTarget, items[next])
              }
            }}
          >
            {engines.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                tabIndex={-1}
                aria-checked={item.id === settings.searchEngine}
                onClick={() => {
                  void updateSettings((current) => ({
                    searchEngine: getEngine(item.id, current.customSearchEngines).id,
                  })).catch(() => undefined)
                  setOpen(false)
                  trigger.current?.focus()
                }}
              >
                <span className="engine-menu-name">{item.name}</span>
                <span className="engine-menu-meta">
                  {item.shortcut && <kbd className="engine-menu-shortcut">!{item.shortcut}</kbd>}
                  {item.id === settings.searchEngine && <Check size={15} aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}
