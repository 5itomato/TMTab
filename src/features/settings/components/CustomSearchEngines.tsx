import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Disclosure } from '@/shared/components/Disclosure'
import { Dialog } from '@/shared/components/Dialog'
import { useSettings } from '@/shared/contexts/SettingsContext'
import type { CustomSearchEngine } from '@/shared/types/settings'
import {
  MAX_CUSTOM_SEARCH_ENGINES,
  addCustomSearchEngine,
  editCustomSearchEngine,
  getCustomSearchHostname,
  removeCustomSearchEngine,
  validateCustomSearchEngine,
} from '@/features/search/services/custom-search-engines'
import './custom-search-engines.css'

interface EditorSelection {
  readonly engine: CustomSearchEngine
  readonly editing: boolean
  readonly trigger: HTMLButtonElement
}

function EngineEditor({
  selection,
  onClose,
}: {
  readonly selection: EditorSelection
  readonly onClose: () => void
}) {
  const { settings, updateSettings, isSaving } = useSettings()
  const [name, setName] = useState(selection.engine.name)
  const [urlTemplate, setUrlTemplate] = useState(selection.engine.urlTemplate)
  const [shortcut, setShortcut] = useState(selection.engine.shortcut)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const composing = useRef(false)
  const hostname = getCustomSearchHostname(urlTemplate.trim())
  const busy = saving || isSaving
  const close = () => {
    if (!pending.current && !composing.current) onClose()
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || busy || composing.current) return
    setError(null)
    try {
      const engine = validateCustomSearchEngine(
        { id: selection.engine.id, name, urlTemplate, shortcut },
        settings.customSearchEngines.filter(
          (item) => !selection.editing || item.id !== selection.engine.id,
        ),
      )
      pending.current = true
      setSaving(true)
      await updateSettings((current) =>
        selection.editing
          ? editCustomSearchEngine(current, engine)
          : addCustomSearchEngine(current, engine),
      )
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请重试。')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      title={selection.editing ? '编辑搜索引擎' : '添加搜索引擎'}
      className="custom-engine-dialog"
      dismissible={!saving}
      onClose={close}
    >
      <form
        className="custom-engine-form"
        onSubmit={(event) => void submit(event)}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={() => {
          composing.current = false
        }}
        onKeyDownCapture={(event) => {
          const composingKey =
            composing.current || event.nativeEvent.isComposing || event.keyCode === 229
          if (composingKey && (event.key === 'Enter' || event.key === 'Escape'))
            event.preventDefault()
        }}
        aria-busy={saving}
      >
        <div className="custom-engine-scroll">
          <fieldset disabled={busy} className="custom-engine-fields">
            <label className="field-label" htmlFor="custom-engine-name">
              引擎名称
            </label>
            <input
              id="custom-engine-name"
              data-autofocus
              className="field-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={32}
              required
              autoComplete="off"
              placeholder="例如：文档搜索"
            />
            <label className="field-label" htmlFor="custom-engine-url">
              搜索网址模板
            </label>
            <input
              id="custom-engine-url"
              className="field-input url-input"
              value={urlTemplate}
              onChange={(event) => setUrlTemplate(event.target.value)}
              maxLength={2048}
              required
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              inputMode="url"
              aria-describedby="custom-engine-url-hint custom-engine-destination"
              placeholder="https://example.org/search?q={query}"
            />
            <p id="custom-engine-url-hint" className="field-hint">
              在搜索网址的关键词位置填入一个 {'{query}'}，只支持不含账户信息的 HTTP/HTTPS 网址。
            </p>
            <p id="custom-engine-destination" className="custom-engine-destination" role="status">
              {hostname ? `搜索时打开：${hostname}` : '填写有效模板后显示目标网站。'}
            </p>
            <label className="field-label" htmlFor="custom-engine-shortcut">
              快捷指令（可选）
            </label>
            <input
              id="custom-engine-shortcut"
              className="field-input"
              value={shortcut}
              onChange={(event) => setShortcut(event.target.value)}
              maxLength={12}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-describedby="custom-engine-shortcut-hint"
              placeholder="例如：doc"
            />
            <p id="custom-engine-shortcut-hint" className="field-hint">
              以字母开头，使用 1–12 位字母或数字；不区分大小写。输入 !doc 和关键词即可临时搜索。
            </p>
          </fieldset>
        </div>
        <div className="custom-engine-footer">
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={saving}
              onClick={close}
            >
              取消
            </button>
            <button type="submit" className="button button-primary" disabled={busy}>
              {saving ? '正在保存…' : selection.editing ? '保存修改' : '保存引擎'}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}

function EngineRemoval({
  engine,
  onClose,
}: {
  readonly engine: CustomSearchEngine
  readonly onClose: () => void
}) {
  const { settings, updateSettings, isSaving } = useSettings()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef(false)
  const current = settings.customSearchEngines.find((item) => item.id === engine.id) ?? engine
  const close = () => {
    if (!pending.current) onClose()
  }
  const remove = async () => {
    if (pending.current || isSaving) return
    pending.current = true
    setSaving(true)
    setError(null)
    try {
      await updateSettings((latest) => removeCustomSearchEngine(latest, engine.id))
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '移除失败，请重试。')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      title="移除搜索引擎"
      className="custom-engine-dialog"
      dismissible={!saving}
      onClose={close}
    >
      <div className="custom-engine-removal">
        <p>
          确认移除「{current.name}」（{getCustomSearchHostname(current.urlTemplate)}）？
        </p>
        <p className="field-hint">移除时如果它是当前默认引擎，将同时改回 Google。</p>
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
            disabled={saving}
            onClick={close}
          >
            取消
          </button>
          <button
            type="button"
            className="button button-danger"
            disabled={saving || isSaving}
            onClick={() => void remove()}
          >
            {saving ? '正在移除…' : '确认移除'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export function CustomSearchEngines() {
  const { settings, isSaving } = useSettings()
  const addButton = useRef<HTMLButtonElement>(null)
  const [editor, setEditor] = useState<EditorSelection | null>(null)
  const [removal, setRemoval] = useState<{
    engine: CustomSearchEngine
    trigger: HTMLButtonElement
  } | null>(null)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (editor || removal || !returnFocus.current) return
    // Child Dialog passive cleanup closes the modal first; focus only after it finishes.
    const trigger = returnFocus.current
    const frame = requestAnimationFrame(() => {
      returnFocus.current = null
      const fallback = addButton.current?.disabled
        ? addButton.current
            .closest('.disclosure')
            ?.querySelector<HTMLButtonElement>('.disclosure-trigger')
        : addButton.current
      if (trigger.isConnected && !trigger.disabled) trigger.focus({ preventScroll: true })
      else fallback?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [editor, removal])
  const close = () => {
    returnFocus.current = editor?.trigger ?? removal?.trigger ?? null
    setEditor(null)
    setRemoval(null)
  }
  return (
    <Disclosure
      title="自定义搜索引擎"
      description={`${settings.customSearchEngines.length}/${MAX_CUSTOM_SEARCH_ENGINES}`}
    >
      <div className="custom-engines">
        <p className="setting-hint">
          添加常用的搜索网站，或用短指令临时切换。配置保存在本机，搜索时才打开目标网站。
        </p>
        {settings.customSearchEngines.length > 0 ? (
          <ul className="custom-engine-list">
            {settings.customSearchEngines.map((engine) => (
              <li key={engine.id} className="custom-engine-row">
                <div className="custom-engine-info">
                  <strong>{engine.name}</strong>
                  <span>{getCustomSearchHostname(engine.urlTemplate)}</span>
                  {engine.shortcut && (
                    <span className="custom-engine-command">!{engine.shortcut}</span>
                  )}
                </div>
                <div className="custom-engine-actions">
                  <button
                    type="button"
                    className="text-button"
                    disabled={isSaving}
                    aria-label={`编辑${engine.name}`}
                    onClick={(event) =>
                      setEditor({ engine, editing: true, trigger: event.currentTarget })
                    }
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    disabled={isSaving}
                    aria-label={`移除${engine.name}`}
                    onClick={(event) => setRemoval({ engine, trigger: event.currentTarget })}
                  >
                    移除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="field-hint">还没有自定义引擎。可以先添加一个搜索网站。</p>
        )}
        <button
          ref={addButton}
          type="button"
          className="button button-secondary"
          disabled={isSaving || settings.customSearchEngines.length >= MAX_CUSTOM_SEARCH_ENGINES}
          onClick={(event) =>
            setEditor({
              engine: {
                id: `custom:${crypto.randomUUID()}`,
                name: '',
                urlTemplate: '',
                shortcut: '',
              },
              editing: false,
              trigger: event.currentTarget,
            })
          }
        >
          添加引擎
        </button>
        {settings.customSearchEngines.length >= MAX_CUSTOM_SEARCH_ENGINES && (
          <p className="field-hint">已保存 10 个引擎；移除一个后可继续添加。</p>
        )}
      </div>
      {editor && <EngineEditor selection={editor} onClose={close} />}
      {removal && <EngineRemoval engine={removal.engine} onClose={close} />}
    </Disclosure>
  )
}
