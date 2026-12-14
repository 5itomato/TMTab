import { useEffect, useRef, useState, type FormEvent } from 'react'
import { History, ImagePlus, Link2 } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import { historyFaviconUrl } from '@/features/history/services/history-service'
import { SiteMark } from './SiteMark'
import { HISTORY_SHORTCUT_URL, normalizeLinkUrl } from '../services/link-url'
import { getLinkIconSource } from '../services/link-operations'
import { normalizeShortcutAppearance } from '../services/shortcut-appearance'
import { shortcutStyle } from '../services/shortcut-style'
import { isSvgIconFile, readSvgIconFile, sanitizeSvgIcon } from '../services/svg-icon'
import { readCachedFavicon } from '../services/cached-favicon'
import { ShortcutAppearanceControls } from './ShortcutAppearanceControls'
import type { ContainerId, QuickLink, QuickLinkFolder, ShortcutAppearance } from '../types'
import './shortcut-form.css'

interface LinkFormDialogProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly onSubmit: (
    title: string,
    url: string,
    iconFile?: File | null,
    containerId?: ContainerId,
    appearance?: ShortcutAppearance,
  ) => Promise<void>
  readonly onAppearancePreview?: (appearance: ShortcutAppearance) => void
  readonly editLink?: QuickLink
  readonly folders?: readonly QuickLinkFolder[]
  readonly initialContainerId?: ContainerId
}

export function LinkFormDialog({
  open,
  onClose,
  onSubmit,
  editLink,
  folders,
  initialContainerId = null,
  onAppearancePreview,
}: LinkFormDialogProps) {
  const [appearance, setAppearance] = useState(() => normalizeShortcutAppearance(editLink))
  const [colorValid, setColorValid] = useState(true)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [svgOpen, setSvgOpen] = useState(false)
  const [title, setTitle] = useState(editLink?.title ?? '')
  const [url, setUrl] = useState(editLink?.url ?? '')
  const [iconFile, setIconFile] = useState<File | null | undefined>()
  const [preview, setPreview] = useState<string | null>(null)
  const [svgInput, setSvgInput] = useState('')
  const [svgPreview, setSvgPreview] = useState<string | null>(null)
  const [iconError, setIconError] = useState<string | null>(null)
  const [readingIcon, setReadingIcon] = useState(false)
  const [readingFavicon, setReadingFavicon] = useState(false)
  const [faviconMessage, setFaviconMessage] = useState<string | null>(null)
  const [failedFavicon, setFailedFavicon] = useState<string | null>(null)
  const [draggingIcon, setDraggingIcon] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [containerId, setContainerId] = useState<ContainerId>(initialContainerId)
  const fileInput = useRef<HTMLInputElement>(null)
  const iconSelection = useRef(0)
  const faviconRead = useRef<AbortController | null>(null)
  const keepsSavedIcon = iconFile !== null && editLink && getLinkIconSource(editLink) === 'custom'
  const canResetIcon = Boolean(
    preview || keepsSavedIcon || svgInput || iconError || readingIcon || readingFavicon,
  )
  let faviconUrl: string | undefined
  try {
    const normalized = normalizeLinkUrl(url)
    if (normalized !== HISTORY_SHORTCUT_URL) faviconUrl = historyFaviconUrl(normalized)
  } catch {
    // A partially entered URL has no browser-cache candidate yet.
  }

  const cancelFaviconRead = () => {
    faviconRead.current?.abort()
    faviconRead.current = null
  }

  const changeUrl = (value: string) => {
    cancelFaviconRead()
    setUrl(value)
    setReadingFavicon(false)
    setFaviconMessage(null)
    setFailedFavicon(null)
  }

  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  const changeSvgInput = (value: string) => {
    iconSelection.current += 1
    cancelFaviconRead()
    setReadingIcon(false)
    setReadingFavicon(false)
    setFaviconMessage(null)
    setSvgInput(value)
    setSvgPreview(null)
    setIconError(null)
    setError(null)
    if (!value.trim()) return
    try {
      setSvgPreview(sanitizeSvgIcon(value))
    } catch (reason) {
      setIconError(reason instanceof Error ? reason.message : 'SVG 图标无效，请检查源码')
    }
  }

  const selectIconFile = async (file: File) => {
    const selection = ++iconSelection.current
    cancelFaviconRead()
    setSvgInput('')
    setSvgPreview(null)
    setIconError(null)
    setError(null)
    setReadingIcon(false)
    setReadingFavicon(false)
    setFaviconMessage(null)
    if (isSvgIconFile(file)) {
      setReadingIcon(true)
      try {
        const safePreview = await readSvgIconFile(file)
        if (selection !== iconSelection.current) return
        setIconFile(file)
        setPreview(safePreview)
      } catch (reason) {
        if (selection !== iconSelection.current) return
        setIconError(reason instanceof Error ? reason.message : 'SVG 图标无效，请检查文件')
      } finally {
        if (selection === iconSelection.current) setReadingIcon(false)
      }
      return
    }
    const isRaster =
      [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/x-icon',
        'image/vnd.microsoft.icon',
      ].includes(file.type) ||
      (!file.type && /\.ico$/i.test(file.name))
    if (!isRaster || file.size > 10 * 1024 * 1024) {
      setIconError('请选择 10MB 以内的 JPEG、PNG、WebP、ICO 图片，或 64KB 以内的 SVG 图标')
      return
    }
    setIconFile(file)
    setPreview(URL.createObjectURL(file))
  }

  const selectFavicon = async () => {
    if (!faviconUrl || faviconRead.current || saving) return
    const selection = ++iconSelection.current
    const request = new AbortController()
    faviconRead.current = request
    setReadingFavicon(true)
    setReadingIcon(false)
    setFaviconMessage(null)
    try {
      const file = await readCachedFavicon(faviconUrl, request.signal)
      if (request.signal.aborted || selection !== iconSelection.current) return
      const nextPreview = URL.createObjectURL(file)
      setIconFile(file)
      setPreview(nextPreview)
      setSvgInput('')
      setSvgPreview(null)
      setIconError(null)
      setError(null)
      setFailedFavicon(null)
      setFaviconMessage('已选用缓存图标，保存后应用到快捷方式。')
    } catch (reason) {
      if (request.signal.aborted || selection !== iconSelection.current) return
      const message =
        reason instanceof Error && reason.message.startsWith('浏览器图标缓存')
          ? reason.message
          : '暂时无法读取网站图标'
      setFaviconMessage(
        preview || svgPreview || keepsSavedIcon
          ? `${message}，已保留当前图标；可重试或上传图片。`
          : `${message}，继续使用默认图标；可重试或上传图片。`,
      )
    } finally {
      if (faviconRead.current === request) {
        faviconRead.current = null
        setReadingFavicon(false)
      }
    }
  }

  const clearIconDraft = (file: null | undefined) => {
    iconSelection.current += 1
    cancelFaviconRead()
    setReadingIcon(false)
    setReadingFavicon(false)
    setFaviconMessage(null)
    setIconFile(file)
    setPreview(null)
    setSvgInput('')
    setSvgPreview(null)
    setIconError(null)
    setError(null)
  }

  const close = () => {
    if (saving) return
    clearIconDraft(undefined)
    onClose()
  }

  useEffect(
    () => () => {
      iconSelection.current += 1
      faviconRead.current?.abort()
      faviconRead.current = null
    },
    [open],
  )

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || !colorValid || iconError || readingIcon || readingFavicon) return
    setError(null)
    if (!title.trim()) {
      setError('请输入网站名称')
      return
    }
    try {
      const normalizedUrl = normalizeLinkUrl(url)
      const submittedIcon = svgPreview
        ? new File(
            [
              Uint8Array.from(atob(svgPreview.slice(svgPreview.indexOf(',') + 1)), (char) =>
                char.charCodeAt(0),
              ),
            ],
            'icon.svg',
            { type: 'image/svg+xml' },
          )
        : iconFile
      setSaving(true)
      await onSubmit(
        title.trim(),
        normalizedUrl,
        submittedIcon,
        folders ? containerId : undefined,
        appearance,
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={editLink ? '编辑网站' : '添加网站'}
      className="shortcut-editor"
      dismissible={!saving}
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
              <label className="field-label" htmlFor="link-title">
                网站名称
              </label>
              <input
                data-autofocus
                id="link-title"
                className="field-input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={80}
                placeholder="例如：我的博客"
                required
                autoComplete="off"
              />
              <label className="field-label" htmlFor="link-url">
                网址
              </label>
              <input
                id="link-url"
                className="field-input url-input"
                type="text"
                inputMode="url"
                value={url}
                onChange={(event) => changeUrl(event.target.value)}
                placeholder="https://example.com"
                required
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              {!editLink && (
                <div className="shortcut-history-choice">
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setTitle('历史记录')
                      changeUrl(HISTORY_SHORTCUT_URL)
                    }}
                  >
                    <History size={14} aria-hidden="true" />
                    添加历史记录入口
                  </button>
                </div>
              )}
              {folders && (folders.length > 0 || containerId !== null) && (
                <>
                  <label className="field-label" htmlFor="link-container">
                    所在位置
                  </label>
                  <select
                    id="link-container"
                    className="field-input"
                    value={containerId ?? ''}
                    onChange={(event) => setContainerId(event.target.value || null)}
                  >
                    <option value="">主页</option>
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.title}
                      </option>
                    ))}
                    {containerId && !folders.some((folder) => folder.id === containerId) && (
                      <option value={containerId}>原文件夹（已移除）</option>
                    )}
                  </select>
                </>
              )}
            </div>
            <section className="shortcut-icon-panel" aria-labelledby="link-icon-heading">
              <h3 id="link-icon-heading" className="field-label">
                图标
              </h3>
              <div
                className={'shortcut-icon-zone' + (draggingIcon ? ' is-dragging' : '')}
                role="group"
                aria-label="图标上传区域"
                onDragOver={(event) => {
                  event.preventDefault()
                  if (!saving) setDraggingIcon(true)
                }}
                onDragLeave={(event) => {
                  if (
                    !(event.relatedTarget instanceof Node) ||
                    !event.currentTarget.contains(event.relatedTarget)
                  )
                    setDraggingIcon(false)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  setDraggingIcon(false)
                  const file = event.dataTransfer.files[0]
                  if (!saving && file) void selectIconFile(file)
                }}
              >
                <div className="shortcut-preview-stage">
                  <div
                    className="quick-link shortcut-preview shortcut-form-preview"
                    style={shortcutStyle(appearance)}
                    aria-hidden="true"
                  >
                    <div className="link-anchor">
                      <SiteMark
                        title={title}
                        url={url}
                        assetId={keepsSavedIcon ? editLink.iconAssetId : undefined}
                        svg={keepsSavedIcon ? editLink.iconSvg : undefined}
                        previewUrl={svgPreview ?? preview}
                      />
                      <span className="link-title">{title || '网站预览'}</span>
                    </div>
                  </div>
                </div>
                <div className="shortcut-icon-actions">
                  <div className="shortcut-icon-buttons">
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => fileInput.current?.click()}
                    >
                      <ImagePlus size={15} aria-hidden="true" />
                      上传图标
                    </button>
                    {canResetIcon && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => clearIconDraft(null)}
                      >
                        使用默认图标
                      </button>
                    )}
                  </div>
                  {faviconUrl && (
                    <div className="shortcut-favicon-choice" aria-busy={readingFavicon}>
                      <button
                        type="button"
                        className="button button-secondary button-small"
                        disabled={readingFavicon}
                        onClick={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          void selectFavicon()
                        }}
                      >
                        {failedFavicon !== faviconUrl ? (
                          <img
                            key={faviconUrl}
                            src={faviconUrl}
                            width={18}
                            height={18}
                            alt=""
                            onError={() => setFailedFavicon(faviconUrl!)}
                          />
                        ) : (
                          <Link2 size={16} aria-hidden="true" />
                        )}
                        {readingFavicon ? '读取中…' : '使用网站图标'}
                      </button>
                      <span className="field-hint">来自浏览器缓存</span>
                    </div>
                  )}
                  <p className="shortcut-drop-hint">
                    {draggingIcon ? '松开即可预览图标' : '也可拖入图片或 SVG'}
                  </p>
                </div>
                <label className="sr-only" htmlFor="link-icon">
                  网站图标
                </label>
                <input
                  id="link-icon"
                  ref={fileInput}
                  type="file"
                  className="sr-only"
                  tabIndex={-1}
                  accept="image/jpeg,image/png,image/webp,image/svg+xml,.svg,image/x-icon,image/vnd.microsoft.icon,.ico"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void selectIconFile(file)
                  }}
                />
              </div>
              <p className="field-hint shortcut-icon-hint">
                JPEG、PNG、WebP、ICO ≤10MB；SVG ≤64KB。
              </p>
              {faviconUrl && (
                <p role="status" className="field-hint shortcut-favicon-status">
                  {readingFavicon
                    ? '正在读取浏览器缓存…'
                    : (faviconMessage ??
                      (failedFavicon === faviconUrl
                        ? '缓存预览不可用，可重试或使用默认图标。'
                        : ''))}
                </p>
              )}
              {readingIcon && (
                <p role="status" className="field-hint">
                  正在读取 SVG 图标…
                </p>
              )}
            </section>
            <Disclosure
              title="自定义外观"
              description="背景色、图标与文字大小"
              open={appearanceOpen || !colorValid}
              onOpenChange={(expanded) => {
                if (expanded || colorValid) setAppearanceOpen(expanded)
              }}
              className="shortcut-editor-disclosure"
            >
              <ShortcutAppearanceControls
                value={appearance}
                onValidityChange={setColorValid}
                onChange={(next) => {
                  setAppearance(next)
                  onAppearancePreview?.(next)
                }}
              />
            </Disclosure>
            <Disclosure
              title="粘贴 SVG 源码"
              description="使用矢量图标"
              open={svgOpen || Boolean(iconError && svgInput.trim())}
              onOpenChange={(expanded) => {
                if (expanded || !(iconError && svgInput.trim())) setSvgOpen(expanded)
              }}
              className="shortcut-editor-disclosure"
            >
              <label className="field-label" htmlFor="link-icon-svg">
                SVG 图标源码
              </label>
              <textarea
                id="link-icon-svg"
                className="field-input svg-icon-input"
                value={svgInput}
                onChange={(event) => changeSvgInput(event.target.value)}
                rows={3}
                aria-invalid={Boolean(iconError && svgInput.trim())}
                aria-describedby={
                  iconError && svgInput.trim()
                    ? 'link-icon-svg-hint link-form-error'
                    : 'link-icon-svg-hint'
                }
                placeholder="粘贴 <svg>…</svg> 或 SVG Base64 Data URI"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <p id="link-icon-svg-hint" className="field-hint">
                粘贴后即可预览；清空后恢复之前选择的图标。
              </p>
            </Disclosure>
          </fieldset>
        </div>
        <div className="shortcut-editor-footer">
          {(iconError || error) && (
            <p id="link-form-error" role="alert" className="form-error">
              {iconError || error}
            </p>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={close}
              disabled={saving}
            >
              取消
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={
                saving || readingIcon || readingFavicon || !colorValid || Boolean(iconError)
              }
            >
              {saving ? '正在保存…' : editLink ? '保存修改' : '添加网站'}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
