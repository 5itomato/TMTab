import { useEffect, useRef, useState } from 'react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import { useSettings } from '@/shared/contexts/SettingsContext'
import type { SettingsUpdate } from '@/shared/types/settings'
import {
  applyLayout,
  isLayoutModified,
  MAX_SAVED_LAYOUTS,
  removeLayout,
  resetLayout,
  saveLayout,
  updateLayout,
} from '../model'
import { WORKSPACE_WIDGETS } from '../registry'
import { WidgetConfiguration } from './WidgetConfiguration'
import { WeatherSettingsLoader } from '@/features/weather/components/WeatherSettingsLoader'
import './layout-editor.css'

export function LayoutSettings({
  onAdjustLayout,
  weatherConfigRequest = 0,
}: {
  readonly onAdjustLayout: () => void
  readonly weatherConfigRequest?: number
}) {
  const { settings, updateSettings, isSaving } = useSettings()
  const [draft, setDraft] = useState<{ selection: string | null; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [weatherOpen, setWeatherOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const composing = useRef(false)
  const [removal, setRemoval] = useState<{
    id: string
    name: string
    trigger: HTMLButtonElement
  } | null>(null)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const adjustButton = useRef<HTMLButtonElement>(null)
  const weatherConfigAnchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!weatherConfigRequest) return
    setWeatherOpen(true)
    const frame = requestAnimationFrame(() => {
      const anchor = weatherConfigAnchor.current
      anchor?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
      // Keep keyboard flow with the revealed section instead of the off-screen hint.
      anchor?.querySelector<HTMLElement>('.disclosure-trigger')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [weatherConfigRequest])
  const selected = settings.savedLayouts.find(({ id }) => id === settings.selectedLayoutId)
  const name = draft?.selection === settings.selectedLayoutId ? draft.name : (selected?.name ?? '')
  const disabled = pending || isSaving
  const execute = async (update: SettingsUpdate): Promise<boolean> => {
    if (busy.current || isSaving) return false
    busy.current = true
    setPending(true)
    setError(null)
    try {
      await updateSettings(update)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '布局保存失败，请重试。')
      return false
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const closeRemoval = () => {
    if (busy.current) return
    returnFocus.current = removal?.trigger ?? null
    setRemoval(null)
  }
  useEffect(() => {
    if (removal || !returnFocus.current) return
    const target = returnFocus.current
    const frame = requestAnimationFrame(() => {
      returnFocus.current = null
      if (target.isConnected && !target.disabled) target.focus({ preventScroll: true })
      else adjustButton.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [removal])
  return (
    <div className="layout-settings">
      <div className="layout-management-heading">
        <h3>布局方案</h3>
        <span role="status">
          {selected
            ? `${selected.name}${isLayoutModified(settings) ? ' · 已修改' : ' · 已应用'}`
            : '当前布局'}
          （{settings.savedLayouts.length}/{MAX_SAVED_LAYOUTS}）
        </span>
      </div>
      <p className="setting-hint">
        保存组件的位置、显示、尺寸和透明度，随时切换。网站内容、搜索引擎、字体、主题与背景继续保留。
      </p>
      <label className="field-label" htmlFor="workspace-layout-selection">
        切换布局方案
      </label>
      <select
        id="workspace-layout-selection"
        value={settings.selectedLayoutId ?? ''}
        disabled={disabled || !settings.savedLayouts.length}
        onChange={(event) => {
          const id = event.target.value
          if (id) void execute((current) => applyLayout(current, id))
        }}
      >
        <option value="" disabled>
          选择已保存方案
        </option>
        {settings.savedLayouts.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <form
        className="layout-save-form"
        aria-busy={pending}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={() => {
          composing.current = false
        }}
        onKeyDownCapture={(event) => {
          if (
            (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) &&
            ['Enter', 'Escape'].includes(event.key)
          )
            event.preventDefault()
        }}
        onSubmit={(event) => {
          event.preventDefault()
          if (!composing.current)
            void execute((current) => saveLayout(current, `layout:${crypto.randomUUID()}`, name))
        }}
      >
        <label className="field-label" htmlFor="workspace-layout-name">
          方案名称
        </label>
        <input
          id="workspace-layout-name"
          className="field-input"
          value={name}
          maxLength={32}
          required
          autoComplete="off"
          disabled={disabled}
          placeholder="例如：日常、阅读、专注"
          onChange={(event) =>
            setDraft({ selection: settings.selectedLayoutId, name: event.target.value })
          }
        />
        <div className="layout-actions">
          <button
            type="submit"
            className="button button-primary"
            disabled={disabled || settings.savedLayouts.length >= MAX_SAVED_LAYOUTS}
          >
            保存为新方案
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={disabled || !selected}
            onClick={() => {
              if (selected) void execute((current) => applyLayout(current, selected.id))
            }}
          >
            应用此方案
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={disabled || !selected}
            onClick={() => {
              if (selected && !composing.current)
                void execute((current) => updateLayout(current, selected.id, name))
            }}
          >
            更新此方案
          </button>
          <button
            type="button"
            className="text-button"
            disabled={disabled || !selected}
            onClick={(event) => {
              if (selected) {
                setError(null)
                setRemoval({ id: selected.id, name: selected.name, trigger: event.currentTarget })
              }
            }}
          >
            移除方案
          </button>
        </div>
      </form>
      {settings.savedLayouts.length >= MAX_SAVED_LAYOUTS && (
        <p className="field-hint">已保存 8 个方案；移除一个后可继续保存。</p>
      )}
      {!settings.savedLayouts.length && (
        <p className="field-hint">还没有保存方案。调整好组件后，为当前布局起一个名字。</p>
      )}
      <div className="layout-actions">
        <button
          ref={adjustButton}
          type="button"
          className="button button-secondary"
          disabled={disabled}
          onClick={onAdjustLayout}
        >
          调整组件布局
        </button>
        <button
          type="button"
          className="text-button"
          disabled={disabled}
          onClick={() => void execute(resetLayout())}
        >
          恢复默认布局
        </button>
      </div>
      <p className="field-hint">恢复默认只重置组件布局、显示、尺寸和透明度；保存的方案继续保留。</p>
      {!removal && error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="layout-config-list">
        {WORKSPACE_WIDGETS.map(({ id, label }) => {
          const disclosure = (
            <Disclosure
              key={id}
              title={`${label}配置`}
              description={settings.workspaceLayout.zones[id] === 'hero' ? '风景区' : '工作区'}
              {...(id === 'weather' ? { open: weatherOpen, onOpenChange: setWeatherOpen } : {})}
            >
              <WidgetConfiguration widget={id} />
              {id === 'weather' && weatherOpen && <WeatherSettingsLoader />}
            </Disclosure>
          )
          return id === 'weather' ? (
            <div key={id} ref={weatherConfigAnchor}>
              {disclosure}
            </div>
          ) : (
            disclosure
          )
        })}
      </div>
      {removal && (
        <Dialog
          open
          title="移除布局方案"
          dismissible={!pending}
          onClose={closeRemoval}
          className="layout-removal-dialog"
        >
          <div className="layout-confirmation">
            <p>
              确认移除「
              {settings.savedLayouts.find(({ id }) => id === removal.id)?.name ?? removal.name}」？
            </p>
            <p className="field-hint">当前组件布局继续保留；这只移除保存的方案。</p>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="form-actions">
              <button
                data-autofocus
                type="button"
                className="button button-secondary"
                disabled={pending}
                onClick={closeRemoval}
              >
                取消
              </button>
              <button
                type="button"
                className="button button-danger"
                disabled={disabled}
                onClick={() =>
                  void execute((current) => removeLayout(current, removal.id)).then((saved) => {
                    if (saved) {
                      returnFocus.current = removal.trigger
                      setRemoval(null)
                    }
                  })
                }
              >
                {pending ? '正在移除…' : '确认移除'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
