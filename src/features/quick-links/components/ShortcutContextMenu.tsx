import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/shared/utils/cn'

export interface ShortcutMenuPosition {
  readonly x: number
  readonly y: number
}

export interface ShortcutMenuAction {
  readonly id: string
  readonly label: string
  readonly icon: ReactNode
  readonly disabled?: boolean
  readonly destructive?: boolean
  readonly onSelect: () => void
}

interface Props {
  readonly trigger?: HTMLElement
  readonly label: string
  readonly position: ShortcutMenuPosition
  readonly actions: readonly ShortcutMenuAction[]
  readonly onClose: (restoreFocus: boolean) => void
}

function viewportGeometry(): string {
  const viewport = window.visualViewport
  return [
    window.innerWidth,
    window.innerHeight,
    viewport?.width ?? window.innerWidth,
    viewport?.height ?? window.innerHeight,
    viewport?.offsetLeft ?? 0,
    viewport?.offsetTop ?? 0,
    viewport?.scale ?? 1,
  ].join(':')
}

export function ShortcutContextMenu({ label, position, actions, onClose, trigger }: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  const openingViewport = useRef('')
  const openingScroll = useRef(new Map<HTMLElement, string>())

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    openingViewport.current = viewportGeometry()
    openingScroll.current.clear()
    for (let ancestor = trigger; ancestor; ancestor = ancestor.parentElement ?? undefined) {
      openingScroll.current.set(ancestor, `${ancestor.scrollLeft}:${ancestor.scrollTop}`)
    }
    const viewport = window.visualViewport
    const left = viewport?.offsetLeft ?? 0
    const top = viewport?.offsetTop ?? 0
    const width = viewport?.width ?? window.innerWidth
    const height = viewport?.height ?? window.innerHeight
    menu.style.maxWidth = `${Math.max(0, width - 16)}px`
    menu.style.maxHeight = `${Math.max(0, height - 16)}px`
    const rect = menu.getBoundingClientRect()
    menu.style.left = `${Math.max(left + 8, Math.min(position.x, left + width - rect.width - 8))}px`
    menu.style.top = `${Math.max(top + 8, Math.min(position.y, top + height - rect.height - 8))}px`
    const initialFocus = menu.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? menu
    initialFocus.focus({ preventScroll: true })
  }, [position, trigger])

  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) onClose(false)
    }
    const dismissScroll = (event: Event) => {
      // A carousel can queue a focus-related scroll before this menu opens.
      // Only a changed ancestor position invalidates the menu's measured placement.
      if (
        event.target instanceof HTMLElement &&
        openingScroll.current.get(event.target) ===
          `${event.target.scrollLeft}:${event.target.scrollTop}`
      )
        return
      if (!(event.target instanceof Node && menuRef.current?.contains(event.target))) onClose(true)
    }
    const dismissResize = () => {
      // Chrome can deliver a queued resize after the menu has measured that same viewport.
      if (viewportGeometry() !== openingViewport.current) onClose(true)
    }
    const dismissWindow = () => onClose(false)
    document.addEventListener('pointerdown', dismissOutside, true)
    window.addEventListener('scroll', dismissScroll, true)
    window.addEventListener('resize', dismissResize)
    window.addEventListener('blur', dismissWindow)
    window.visualViewport?.addEventListener('resize', dismissResize)
    window.visualViewport?.addEventListener('scroll', dismissResize)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      window.removeEventListener('scroll', dismissScroll, true)
      window.removeEventListener('resize', dismissResize)
      window.removeEventListener('blur', dismissWindow)
      window.visualViewport?.removeEventListener('resize', dismissResize)
      window.visualViewport?.removeEventListener('scroll', dismissResize)
    }
  }, [onClose])

  return createPortal(
    <div
      ref={menuRef}
      id="shortcut-context-menu"
      role="menu"
      aria-label={label}
      tabIndex={-1}
      className="shortcut-context-menu"
      style={{ left: position.x, top: position.y }}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          onClose(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose(true)
          return
        }
        if (event.key === 'Tab') {
          // Restore the card before native Tab navigation chooses the next control.
          onClose(true)
          return
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        event.stopPropagation()
        const choices = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'),
        )
        if (!choices.length) return
        const index = choices.findIndex((choice) => choice === document.activeElement)
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? choices.length - 1
              : (index + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
        choices[next].focus({ preventScroll: true })
      }}
    >
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={action.disabled}
          className={cn('shortcut-menu-item', action.destructive && 'is-destructive')}
          onClick={action.onSelect}
          onPointerMove={(event) => {
            if (event.pointerType !== 'touch') event.currentTarget.focus({ preventScroll: true })
          }}
        >
          {action.icon}
          <span>{action.label}</span>
        </button>
      ))}
    </div>,
    document.body,
  )
}
