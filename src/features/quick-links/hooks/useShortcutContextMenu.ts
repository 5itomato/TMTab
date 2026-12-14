import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { SHORTCUT_DRAG_CONFIG } from '../services/drag-config'
import type { ShortcutMenuPosition } from '../components/ShortcutContextMenu'

interface Press {
  readonly pointerId: number
  readonly x: number
  readonly y: number
  readonly trigger: HTMLElement
  canceled: boolean
  opened: boolean
}

interface Options {
  readonly disabled: boolean
  readonly onOpen: (trigger: HTMLElement, position?: ShortcutMenuPosition) => void
}

export function useShortcutContextMenu({ disabled, onOpen }: Options) {
  const press = useRef<Press | null>(null)
  const stopListening = useRef<(() => void) | null>(null)
  const stopPress = useCallback(() => {
    stopListening.current?.()
    stopListening.current = null
  }, [])

  useEffect(() => {
    if (disabled) stopPress()
    return stopPress
  }, [disabled, stopPress])

  const triggerFor = (element: HTMLElement) => element.querySelector<HTMLElement>('.link-anchor')

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    stopPress()
    press.current = null
    if (
      disabled ||
      event.button !== 0 ||
      event.isPrimary === false ||
      !['touch', 'pen'].includes(event.pointerType)
    )
      return
    const trigger = triggerFor(event.currentTarget)
    if (!trigger) return
    const current: Press = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      trigger,
      canceled: false,
      opened: false,
    }
    press.current = current
    const cancel = () => {
      current.canceled = true
      stopPress()
    }
    const move = (event: globalThis.PointerEvent) => {
      if (
        event.pointerId === current.pointerId &&
        Math.hypot(event.clientX - current.x, event.clientY - current.y) >
          SHORTCUT_DRAG_CONFIG.activationDistance
      )
        cancel()
    }
    const finish = (event: globalThis.PointerEvent) => {
      if (event.pointerId === current.pointerId) stopPress()
    }
    const cancelPointer = (event: globalThis.PointerEvent) => {
      if (event.pointerId === current.pointerId) cancel()
    }
    const additionalPointer = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== current.pointerId) cancel()
    }
    const timer = setTimeout(() => {
      stopPress()
      if (current.canceled || !current.trigger.isConnected) return
      current.opened = true
      onOpen(current.trigger, { x: current.x, y: current.y })
    }, SHORTCUT_DRAG_CONFIG.longPressMs)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', cancelPointer, true)
    window.addEventListener('pointerdown', additionalPointer, true)
    window.addEventListener('scroll', cancel, true)
    window.addEventListener('blur', cancel)
    stopListening.current = () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', cancelPointer, true)
      window.removeEventListener('pointerdown', additionalPointer, true)
      window.removeEventListener('scroll', cancel, true)
      window.removeEventListener('blur', cancel)
    }
  }

  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    stopPress()
    if (disabled || press.current?.canceled || press.current?.opened) return
    const trigger = triggerFor(event.currentTarget)
    if (!trigger) return
    if (press.current) press.current.opened = true
    onOpen(
      trigger,
      event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined,
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    event.stopPropagation()
    if (disabled || event.repeat) return
    stopPress()
    press.current = null
    const trigger = triggerFor(event.currentTarget)
    if (trigger) onOpen(trigger)
  }

  return { onPointerDown, onContextMenu, onKeyDown }
}
