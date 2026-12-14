import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { GripVertical, SlidersHorizontal } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { WORKSPACE_WIDGETS, isWidgetId } from '../registry'
import { moveWidget, resolveWidgetPlacement } from '../model'
import type { WorkspaceWidgetId, WorkspaceZone } from '../types'
import type { LayoutAdjustmentProps } from './LayoutAdjustmentLoader'
import { WidgetConfiguration } from './WidgetConfiguration'
import './layout-editor.css'

interface Gesture {
  readonly id: WorkspaceWidgetId
  readonly pointerId: number
  readonly abort: AbortController
  readonly trigger: HTMLElement
  moved: boolean
  placement: ReturnType<typeof resolveWidgetPlacement>
}
export function LayoutAdjustment({ onClose }: LayoutAdjustmentProps) {
  const { settings, updateSettings, isSaving } = useSettings()
  const [nodes, setNodes] = useState(() => [
    ...document.querySelectorAll<HTMLElement>('.workspace-widget'),
  ])
  const [configuration, setConfiguration] = useState<WorkspaceWidgetId | null>(null)
  const [dragging, setDragging] = useState<WorkspaceWidgetId | null>(null)
  const [error, setError] = useState<string | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const current = useRef(settings)
  const closeButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const pending = useRef(false)
  useLayoutEffect(() => {
    current.current = settings
  }, [settings])
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const next = [...document.querySelectorAll<HTMLElement>('.workspace-widget')]
      setNodes((previous) =>
        previous.length === next.length && previous.every((node, index) => node === next[index])
          ? previous
          : next,
      )
    })
    observer.observe(document.querySelector('.main-content')!, { subtree: true, childList: true })
    return () => observer.disconnect()
  }, [])
  const clearHints = () => {
    document
      .querySelectorAll<HTMLElement>('[data-layout-drop], [data-layout-dragging]')
      .forEach((node) => {
        delete node.dataset.layoutDrop
        delete node.dataset.layoutDragging
      })
  }
  const cancelGesture = () => {
    const active = gesture.current
    if (!active) return
    active.abort.abort()
    gesture.current = null
    clearHints()
    setDragging(null)
    if (active.trigger.isConnected) active.trigger.focus({ preventScroll: true })
  }
  useEffect(() => {
    document.documentElement.dataset.layoutAdjusting = 'true'
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      gesture.current?.abort.abort()
      gesture.current = null
      clearHints()
      delete document.documentElement.dataset.layoutAdjusting
      if (previous?.isConnected) previous.focus({ preventScroll: true })
      else document.querySelector<HTMLElement>('.settings-trigger')?.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.keyCode === 229 ||
        document.querySelector('dialog[open]')
      )
        return
      event.preventDefault()
      if (gesture.current) cancelGesture()
      else if (!pending.current) onClose()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  useEffect(() => {
    if (configuration || !returnFocus.current) return
    const target = returnFocus.current
    const frame = requestAnimationFrame(() => {
      returnFocus.current = null
      if (target.isConnected) target.focus({ preventScroll: true })
      else closeButton.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [configuration])
  const begin = (event: ReactPointerEvent<HTMLButtonElement>, id: WorkspaceWidgetId) => {
    if (
      pending.current ||
      isSaving ||
      gesture.current ||
      event.button !== 0 ||
      !event.isPrimary ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey
    )
      return
    event.preventDefault()
    const abort = new AbortController()
    const active: Gesture = {
      id,
      pointerId: event.pointerId,
      abort,
      trigger: event.currentTarget,
      moved: false,
      placement: null,
    }
    gesture.current = active
    const x = event.clientX,
      y = event.clientY
    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== active.pointerId) return
      if (!active.moved && Math.hypot(pointer.clientX - x, pointer.clientY - y) < 6) return
      active.moved = true
      pointer.preventDefault()
      clearHints()
      setDragging(id)
      document
        .querySelector<HTMLElement>(`[data-startup-widget="${id}"]`)
        ?.setAttribute('data-layout-dragging', '')
      const hit = document.elementFromPoint(pointer.clientX, pointer.clientY)
      const target = hit?.closest<HTMLElement>('.workspace-widget')
      const zone: WorkspaceZone | undefined = hit?.closest('.home-workspace')
        ? 'workspace'
        : hit?.closest('.home-hero')
          ? 'hero'
          : undefined
      if (!zone) {
        active.placement = null
        return
      }
      const targetId = target?.dataset.startupWidget
      const after = target
        ? pointer.clientY >=
          target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2
        : false
      active.placement = resolveWidgetPlacement(
        current.current.workspaceLayout,
        id,
        zone,
        isWidgetId(targetId) ? targetId : undefined,
        after,
      )
      if (active.placement) {
        const hint =
          target && targetId !== id
            ? target
            : document.querySelector<HTMLElement>(
                zone === 'hero' ? '.hero-content' : '.widgets-layout',
              )
        if (hint) hint.dataset.layoutDrop = after ? 'after' : 'before'
      }
      const scrollport = hit?.closest<HTMLElement>(
        zone === 'hero' ? '.hero-content' : '.widgets-layout',
      )
      if (scrollport) {
        const rect = scrollport.getBoundingClientRect()
        if (pointer.clientY < rect.top + 40) scrollport.scrollTop -= 12
        else if (pointer.clientY > rect.bottom - 40) scrollport.scrollTop += 12
      }
    }
    const finish = (pointer: PointerEvent) => {
      if (pointer.pointerId !== active.pointerId) return
      const placement = active.moved ? active.placement : null
      cancelGesture()
      if (!placement) return
      pending.current = true
      setError(null)
      void updateSettings((latest) => moveWidget(latest, id, placement.zone, placement.before))
        .catch((reason) =>
          setError(reason instanceof Error ? reason.message : '移动失败，请重试。'),
        )
        .finally(() => {
          pending.current = false
          requestAnimationFrame(() =>
            document
              .querySelector<HTMLElement>(`[data-layout-handle="${id}"]`)
              ?.focus({ preventScroll: true }),
          )
        })
    }
    const additionalPointer = (pointer: PointerEvent) => {
      if (pointer.pointerId !== active.pointerId) cancelGesture()
    }
    window.addEventListener('pointermove', move, { passive: false, signal: abort.signal })
    window.addEventListener('pointerup', finish, { signal: abort.signal })
    window.addEventListener('pointercancel', cancelGesture, { signal: abort.signal })
    window.addEventListener('pointerdown', additionalPointer, { signal: abort.signal })
    window.addEventListener('blur', cancelGesture, { signal: abort.signal })
  }
  const close = () => {
    if (!pending.current) {
      cancelGesture()
      onClose()
    }
  }
  return (
    <>
      {nodes
        .filter((node) => !node.hidden)
        .map((node) => {
          const id = node.dataset.startupWidget
          if (!isWidgetId(id)) return null
          const label = WORKSPACE_WIDGETS.find((widget) => widget.id === id)!.label
          return createPortal(
            <div className="layout-widget-toolbar">
              <button
                type="button"
                className="layout-drag-handle"
                data-layout-handle={id}
                disabled={isSaving}
                aria-label={`拖动${label}组件`}
                onPointerDown={(event) => begin(event, id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  returnFocus.current = event.currentTarget
                  setConfiguration(id)
                }}
              >
                <GripVertical size={16} aria-hidden="true" />
                {label}
              </button>
              <button
                type="button"
                className="layout-config-trigger"
                disabled={isSaving}
                aria-label={`配置${label}`}
                onClick={(event) => {
                  cancelGesture()
                  returnFocus.current = event.currentTarget
                  setConfiguration(id)
                }}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                配置
              </button>
            </div>,
            node,
            id,
          )
        })}
      <div className="layout-adjustment-bar">
        <p role="status">
          {dragging
            ? '拖到风景区或工作区的落位提示，Esc 取消。'
            : '拖动手柄调整位置；配置中可用键盘移动、调整尺寸和透明度。'}
        </p>
        <button
          ref={closeButton}
          type="button"
          className="button button-primary"
          disabled={isSaving}
          onClick={close}
        >
          完成调整
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {configuration && (
        <Dialog
          open
          title={`${WORKSPACE_WIDGETS.find(({ id }) => id === configuration)!.label}配置`}
          className="layout-configuration-dialog"
          onClose={() => setConfiguration(null)}
        >
          <div className="layout-configuration-scroll">
            <WidgetConfiguration widget={configuration} />
          </div>
        </Dialog>
      )}
    </>
  )
}
