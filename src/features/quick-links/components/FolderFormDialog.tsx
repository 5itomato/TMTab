import { useState, type FormEvent } from 'react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import type { QuickLinkFolder, ShortcutAppearance } from '../types'
import { normalizeShortcutAppearance } from '../services/shortcut-appearance'
import { ShortcutAppearanceControls } from './ShortcutAppearanceControls'
import { ShortcutPreview } from './FolderMark'
import './shortcut-form.css'

interface Props {
  readonly folder?: QuickLinkFolder
  readonly noun?: string
  readonly onSubmit: (title: string, appearance: ShortcutAppearance) => Promise<void>
  readonly onAppearancePreview?: (appearance: ShortcutAppearance) => void
  readonly onClose: () => void
}

export function FolderFormDialog({
  folder,
  noun = '文件夹',
  onSubmit,
  onClose,
  onAppearancePreview,
}: Props) {
  const [appearance, setAppearance] = useState(() => normalizeShortcutAppearance(folder))
  const [colorValid, setColorValid] = useState(true)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [title, setTitle] = useState(folder?.title ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || !colorValid) return
    if (!title.trim()) return setError(`请输入${noun}名称`)
    setSaving(true)
    setError(null)
    try {
      await onSubmit(title.trim(), appearance)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      title={folder ? `编辑${noun}` : `新建${noun}`}
      className="shortcut-editor folder-editor"
      dismissible={!saving}
      onClose={() => {
        if (!saving) onClose()
      }}
    >
      <form
        className="link-form shortcut-editor-form"
        onSubmit={(event) => {
          void submit(event)
        }}
      >
        <div className="shortcut-editor-scroll">
          <fieldset className="form-fields shortcut-editor-layout" disabled={saving}>
            <div className="shortcut-editor-main">
              <label className="field-label" htmlFor="folder-title">
                {noun}名称
              </label>
              <input
                id="folder-title"
                className="field-input"
                data-autofocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="例如：工作、阅读、稍后再看"
                maxLength={80}
                autoComplete="off"
                required
              />
            </div>
            <div className="shortcut-folder-preview">
              <div className="shortcut-preview-stage">
                <div className="shortcut-form-preview">
                  <ShortcutPreview
                    item={{
                      kind: 'folder',
                      id: folder?.id ?? 'preview',
                      order: 0,
                      children: folder?.children ?? [],
                      title: title || '文件夹预览',
                      ...appearance,
                    }}
                  />
                </div>
              </div>
              <p className="field-hint">
                {folder?.children.length ? (
                  <>包含 {folder.children.length} 个网站</>
                ) : (
                  '可添加网站，或拖入已有网站。'
                )}
              </p>
            </div>
            <Disclosure
              title="自定义外观"
              description="背景色、缩略图与文字大小"
              open={appearanceOpen || !colorValid}
              onOpenChange={(expanded) => {
                if (expanded || colorValid) setAppearanceOpen(expanded)
              }}
              className="shortcut-editor-disclosure"
            >
              <ShortcutAppearanceControls
                context="folder"
                value={appearance}
                onValidityChange={setColorValid}
                onChange={(next) => {
                  setAppearance(next)
                  onAppearancePreview?.(next)
                }}
              />
            </Disclosure>
          </fieldset>
        </div>
        <div className="shortcut-editor-footer">
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={saving}
              onClick={onClose}
            >
              取消
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={saving || !colorValid}
            >
              {saving ? '正在保存…' : folder ? '保存修改' : `新建${noun}`}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
