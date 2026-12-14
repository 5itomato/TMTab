import { useEffect, useId, useRef, useState } from 'react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import type { SettingsUpdate } from '@/shared/types/settings'
import { configureWidget, moveWidget } from '../model'
import { WORKSPACE_WIDGETS } from '../registry'
import type { WorkspaceWidgetId, WorkspaceZone } from '../types'

/** Draft numbers preview the actual receiving widget; cancellation never becomes a write. */
function WidgetRange({
  label,
  value,
  min,
  max,
  suffix,
  variable,
  widget,
  onCommit,
}: {
  readonly label: string
  readonly value: number
  readonly min: number
  readonly max: number
  readonly suffix: string
  readonly variable: string
  readonly widget: WorkspaceWidgetId
  readonly onCommit: (value: number) => Promise<void>
}) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const pending = useRef<number | null>(null)
  const revision = useRef(0)
  const clamp = (number: number) => Math.min(max, Math.max(min, number))
  const number =
    draft === null || draft.trim() === '' || !Number.isFinite(Number(draft))
      ? value
      : clamp(Number(draft))
  useEffect(() => {
    if (draft === null || pending.current === null) return
    const node = document.querySelector<HTMLElement>(`[data-startup-widget="${widget}"]`)
    if (!node) return
    const previous = node.style.getPropertyValue(variable)
    const next = variable.endsWith('opacity')
      ? String(number / 100)
      : variable.endsWith('scale')
        ? String(number / 104)
        : `${number}px`
    node.style.setProperty(variable, next)
    return () => {
      if (node.style.getPropertyValue(variable) === next) {
        if (previous) node.style.setProperty(variable, previous)
        else node.style.removeProperty(variable)
      }
    }
  }, [draft, number, variable, widget])
  const edit = (raw: string) => {
    revision.current++
    pending.current = raw.trim() && Number.isFinite(Number(raw)) ? clamp(Number(raw)) : null
    setDraft(raw)
  }
  const cancel = () => {
    revision.current++
    pending.current = null
    setDraft(null)
  }
  const commit = () => {
    const next = pending.current
    pending.current = null
    if (next === null) {
      setDraft(null)
      return
    }
    const request = ++revision.current
    void onCommit(next)
      .catch(() => undefined)
      .finally(() => {
        if (revision.current === request) setDraft(null)
      })
  }
  return (
    <div className="layout-range">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={number}
        aria-valuetext={`${number}${suffix}`}
        onChange={(event) => edit(event.target.value)}
        onPointerUp={commit}
        onPointerCancel={cancel}
        onBlur={commit}
        onKeyUp={(event) => {
          if (
            [
              'ArrowUp',
              'ArrowDown',
              'ArrowLeft',
              'ArrowRight',
              'Home',
              'End',
              'PageUp',
              'PageDown',
            ].includes(event.key)
          )
            commit()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            cancel()
          }
        }}
      />
      <span className="layout-number">
        <input
          type="number"
          min={min}
          max={max}
          value={draft ?? value}
          aria-label={`${label}数值`}
          onChange={(event) => edit(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
            if (event.key === 'Enter') {
              event.preventDefault()
              commit()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              cancel()
            }
          }}
        />
        <span>{suffix}</span>
      </span>
    </div>
  )
}

export function WidgetConfiguration({ widget }: { readonly widget: WorkspaceWidgetId }) {
  const { settings, updateSettings, isSaving } = useSettings()
  const composing = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const entry = WORKSPACE_WIDGETS.find(({ id }) => id === widget)!
  const zone = settings.workspaceLayout.zones[widget]
  const peers = settings.workspaceLayout.order.filter(
    (id) => settings.workspaceLayout.zones[id] === zone,
  )
  const index = peers.indexOf(widget)
  const commit = async (update: SettingsUpdate) => {
    setError(null)
    try {
      await updateSettings(update)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请重试。')
      throw reason
    }
  }
  const reorder = (direction: -1 | 1) => {
    void commit((current) => {
      const zone = current.workspaceLayout.zones[widget]
      const peers = current.workspaceLayout.order.filter(
        (id) => current.workspaceLayout.zones[id] === zone,
      )
      const index = peers.indexOf(widget)
      if (index + direction < 0 || index + direction >= peers.length) return {}
      return moveWidget(current, widget, zone, direction < 0 ? peers[index - 1] : peers[index + 2])
    }).catch(() => undefined)
  }
  const size =
    widget === 'clock' || widget === 'date' || widget === 'weather'
      ? settings.workspaceLayout[widget].size
      : widget === 'search'
        ? settings.searchAppearance.width
        : settings.workspaceLayout.linksWidth
  const opacity =
    widget === 'clock' || widget === 'date' || widget === 'weather'
      ? settings.workspaceLayout[widget].opacity
      : widget === 'search'
        ? settings.searchAppearance.opacity
        : settings.shortcutAppearance.opacity
  return (
    <fieldset
      disabled={isSaving}
      className="layout-widget-config"
      onCompositionStart={() => {
        composing.current = true
      }}
      onCompositionEnd={() => {
        composing.current = false
      }}
      onKeyDownCapture={(event) => {
        if (
          (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) &&
          (event.key === 'Enter' || event.key === 'Escape')
        ) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
    >
      <legend className="sr-only">{entry.label}配置</legend>
      <div className="layout-position">
        <label>
          所在区域
          <select
            value={zone}
            aria-label={`${entry.label}所在区域`}
            disabled={entry.zones.length === 1 || isSaving}
            onChange={(event) => {
              const next = event.target.value as WorkspaceZone
              void commit((current) => moveWidget(current, widget, next)).catch(() => undefined)
            }}
          >
            {entry.zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone === 'hero' ? '风景区' : '工作区'}
              </option>
            ))}
          </select>
        </label>
        <div className="layout-reorder">
          <button
            type="button"
            className="button button-secondary"
            disabled={isSaving || index === 0}
            onClick={() => reorder(-1)}
          >
            向前移动
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={isSaving || index === peers.length - 1}
            onClick={() => reorder(1)}
          >
            向后移动
          </button>
        </div>
      </div>
      <WidgetRange
        widget={widget}
        label={widget === 'links' ? '工作区宽度' : widget === 'search' ? '宽度' : '文字大小'}
        value={size}
        min={entry.size.min}
        max={entry.size.max}
        suffix="px"
        variable={
          widget === 'clock'
            ? '--workspace-clock-scale'
            : widget === 'date'
              ? '--workspace-date-size'
              : widget === 'weather'
                ? '--workspace-weather-size'
                : widget === 'search'
                  ? '--search-width'
                  : '--workspace-links-width'
        }
        onCommit={(size) => commit((current) => configureWidget(current, widget, { size }))}
      />
      {widget === 'search' && (
        <WidgetRange
          widget={widget}
          label="高度"
          value={settings.searchAppearance.height}
          min={44}
          max={88}
          suffix="px"
          variable="--search-height"
          onCommit={(height) => commit((current) => configureWidget(current, widget, { height }))}
        />
      )}
      {widget === 'links' && (
        <WidgetRange
          widget={widget}
          label="图标外框大小"
          value={settings.shortcutAppearance.size}
          min={32}
          max={96}
          suffix="px"
          variable="--shortcut-size"
          onCommit={(size) => commit({ shortcutAppearance: { size } })}
        />
      )}
      <WidgetRange
        widget={widget}
        label={
          widget === 'clock' || widget === 'date' || widget === 'weather'
            ? '内容透明度'
            : '表面透明度'
        }
        value={Math.round(opacity * 100)}
        min={0}
        max={100}
        suffix="%"
        variable={
          widget === 'clock'
            ? '--workspace-clock-opacity'
            : widget === 'date'
              ? '--workspace-date-opacity'
              : widget === 'weather'
                ? '--workspace-weather-opacity'
                : widget === 'search'
                  ? '--search-opacity'
                  : '--shortcut-opacity'
        }
        onCommit={(opacity) =>
          commit((current) => configureWidget(current, widget, { opacity: opacity / 100 }))
        }
      />
      {widget === 'clock' && (
        <label className="layout-format">
          时间格式
          <select
            value={settings.clockFormat}
            onChange={(event) =>
              void commit({ clockFormat: event.target.value as '12h' | '24h' }).catch(
                () => undefined,
              )
            }
          >
            <option value="24h">24 小时制</option>
            <option value="12h">12 小时制</option>
          </select>
        </label>
      )}
      {widget === 'date' && (
        <label className="layout-format">
          日期格式
          <select
            value={settings.dateFormat}
            onChange={(event) =>
              void commit({ dateFormat: event.target.value as 'full' | 'short' | 'iso' }).catch(
                () => undefined,
              )
            }
          >
            <option value="full">月日与星期</option>
            <option value="short">月日</option>
            <option value="iso">年-月-日</option>
          </select>
        </label>
      )}
      {widget === 'links' && (
        <p className="field-hint">
          外框和表面适用于所有网站；单项背景、图标和字号在网站编辑中配置。
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </fieldset>
  )
}
