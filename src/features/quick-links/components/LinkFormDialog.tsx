import { useEffect, useRef, useState, type FormEvent } from 'react'
import { History, ImagePlus, Link2, RefreshCw } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { historyFaviconUrl } from '@/features/history/services/history-service'
import { SiteMark } from './SiteMark'
import { fetchBrandLogoSvg } from '../services/brand-logo-service'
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
    autoIconSvg?: string | null,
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
  const { settings } = useSettings()
  const [appearance, setAppearance] = useState(() => normalizeShortcutAppearance(editLink))
  const [colorValid, setColorValid] = useState(true)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [svgOpen, setSvgOpen] = useState(false)
  const [title, setTitle] = useState(editLink?.title ?? '')
  const [url, setUrl] = useState(editLink?.url ?? '')
  const [iconFile, setIconFile] = useState<File | null | undefined>()
  const [preview, setPreview] = useState<string | null>(null)
  const [autoBrandSvg, setAutoBrandSvg] = useState<string | null | undefined>()
  const [resolvedBrandUrl, setResolvedBrandUrl] = useState<string | null>(
    editLink ? editLink.url : null,
  )
  const [fetchingBrand, setFetchingBrand] = useState(false)
  const [brandMessage, setBrandMessage] = useState<string | null>(null)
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
  const brandRead = useRef<AbortController | null>(null)

  const keepsSavedCustomIcon = Boolean(
    iconFile !== null &&
    autoBrandSvg === undefined &&
    editLink &&
    getLinkIconSource(editLink) === 'custom',
  )
  const keepsSavedAutoSvg = Boolean(
    iconFile === undefined &&
    autoBrandSvg === undefined &&
    editLink &&
    editLink.iconSource === 'auto' &&
    editLink.iconSvg,
  )
  const hasManualIcon = Boolean(preview || svgPreview || keepsSavedCustomIcon)
  const canResetIcon = Boolean(
    preview ||
    keepsSavedCustomIcon ||
    svgInput ||
    iconError ||
    readingIcon ||
    readingFavicon ||
    autoBrandSvg,
  )

  let normalizedCandidateUrl: string | undefined
  let faviconUrl: string | undefined
  try {
    const normalized = normalizeLinkUrl(url)
    if (normalized !== HISTORY_SHORTCUT_URL) {
      normalizedCandidateUrl = normalized
      faviconUrl = historyFaviconUrl(normalized)
    }
  } catch {
    // A partially entered URL has no icon candidate yet.
  }

  const cancelFaviconRead = () => {
    faviconRead.current?.abort()
    faviconRead.current = null
  }

  const cancelBrandRead = () => {
    brandRead.current?.abort()
    brandRead.current = null
  }

  const changeUrl = (value: string) => {
    cancelFaviconRead()
    cancelBrandRead()
    setUrl(value)
    setReadingFavicon(false)
    setFetchingBrand(false)
    setFaviconMessage(null)
    setBrandMessage(null)
    setFailedFavicon(null)
    setResolvedBrandUrl(null)
    if (!hasManualIcon) setAutoBrandSvg(undefined)
  }

  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  // Automatically resolve HD brand logo when typing a URL without a manual custom icon.
  useEffect(() => {
    if (
      !open ||
      !normalizedCandidateUrl ||
      hasManualIcon ||
      resolvedBrandUrl === normalizedCandidateUrl
    ) {
      return
    }
    const targetUrl = normalizedCandidateUrl
    const selection = iconSelection.current
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      brandRead.current?.abort()
      brandRead.current = controller
      setFetchingBrand(true)
      void fetchBrandLogoSvg(targetUrl, controller.signal)
        .then((result) => {
          if (controller.signal.aborted || selection !== iconSelection.current) return
          setResolvedBrandUrl(targetUrl)
          if (result.kind === 'svg') {
            setAutoBrandSvg(result.dataUri)
            setBrandMessage('已匹配高清品牌 Logo')
          } else if (result.kind === 'builtin') {
            setAutoBrandSvg(null)
            setBrandMessage('已匹配高清品牌 Logo')
          } else {
            setAutoBrandSvg(null)
            setBrandMessage(null)
          }
        })
        .catch(() => {
          // Aborted or failed; fallback remains text or optional browser cache.
        })
        .finally(() => {
          if (brandRead.current === controller) {
            brandRead.current = null
            setFetchingBrand(false)
          }
        })
    }, 360)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      if (brandRead.current === controller) {
        brandRead.current = null
        setFetchingBrand(false)
      }
    }
  }, [open, normalizedCandidateUrl, hasManualIcon, resolvedBrandUrl])

  const refreshBrandLogo = async () => {
    if (!normalizedCandidateUrl || saving) return
    const targetUrl = normalizedCandidateUrl
    const selection = ++iconSelection.current
    cancelFaviconRead()
    cancelBrandRead()
    const controller = new AbortController()
    brandRead.current = controller
    setReadingIcon(false)
    setReadingFavicon(false)
    setFaviconMessage(null)
    setIconError(null)
    setError(null)
    setSvgInput('')
    setSvgPreview(null)
    setPreview(null)
    setIconFile(undefined)
    setFetchingBrand(true)
    setBrandMessage(null)
    try {
      const result = await fetchBrandLogoSvg(targetUrl, controller.signal)
      if (controller.signal.aborted || selection !== iconSelection.current) return
      setResolvedBrandUrl(targetUrl)
      if (result.kind === 'svg') {
        setAutoBrandSvg(result.dataUri)
        setBrandMessage('已获取高清品牌 Logo')
      } else if (result.kind === 'builtin') {
        setAutoBrandSvg(null)
        setBrandMessage('已使用内置高清品牌 Logo')
      } else {
        setAutoBrandSvg(null)
        setBrandMessage(
          settings.useBrowserFavicon
            ? '未找到品牌 Logo，将使用浏览器缓存图标'
            : '未找到品牌 Logo，将使用文本图标',
        )
      }
    } catch {
      if (!controller.signal.aborted && selection === iconSelection.current) {
        setBrandMessage('获取失败，将使用默认文本图标')
      }
    } finally {
      if (brandRead.current === controller) {
        brandRead.current = null
        setFetchingBrand(false)
      }
    }
  }

  const changeSvgInput = (value: string) => {
    iconSelection.current += 1
    cancelFaviconRead()
    cancelBrandRead()
    setReadingIcon(false)
    setReadingFavicon(false)
    setFetchingBrand(false)
    setFaviconMessage(null)
    setBrandMessage(null)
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
    cancelBrandRead()
    setSvgInput('')
    setSvgPreview(null)
    setIconError(null)
    setError(null)
    setReadingIcon(false)
    setReadingFavicon(false)
    setFetchingBrand(false)
    setFaviconMessage(null)
    setBrandMessage(null)
    setAutoBrandSvg(undefined)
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
      setIconError('请选择 10 MB 以内的 JPEG、PNG、WebP、ICO 图片，或 64 KB 以内的 SVG')
      return
    }
    setIconFile(file)
    setPreview(URL.createObjectURL(file))
  }

  const selectFavicon = async () => {
    if (!faviconUrl || faviconRead.current || saving) return
    const selection = ++iconSelection.current
    cancelBrandRead()
    const request = new AbortController()
    faviconRead.current = request
    setReadingFavicon(true)
    setReadingIcon(false)
    setFetchingBrand(false)
    setFaviconMessage(null)
    setBrandMessage(null)
    try {
      const file = await readCachedFavicon(faviconUrl, request.signal)
      if (request.signal.aborted || selection !== iconSelection.current) return
      const nextPreview = URL.createObjectURL(file)
      setIconFile(file)
      setPreview(nextPreview)
      setAutoBrandSvg(undefined)
      setSvgInput('')
      setSvgPreview(null)
      setIconError(null)
      setError(null)
      setFailedFavicon(null)
      setFaviconMessage('已选用浏览器缓存图标，保存后生效')
    } catch (reason) {
      if (request.signal.aborted || selection !== iconSelection.current) return
      const message =
        reason instanceof Error && reason.message.startsWith('浏览器图标缓存')
          ? reason.message
          : '无法读取浏览器缓存图标'
      setFaviconMessage(
        preview || svgPreview || keepsSavedCustomIcon
          ? `${message}，已保留当前图标`
          : `${message}，将继续使用默认图标`,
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
    cancelBrandRead()
    setReadingIcon(false)
    setReadingFavicon(false)
    setFetchingBrand(false)
    setFaviconMessage(null)
    setBrandMessage(null)
    setIconFile(file)
    setAutoBrandSvg(file === null ? null : undefined)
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
      brandRead.current?.abort()
      brandRead.current = null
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
      let finalAutoSvg = autoBrandSvg
      const shouldResolveAutoBrand =
        !submittedIcon &&
        submittedIcon !== null &&
        !keepsSavedCustomIcon &&
        normalizedUrl !== HISTORY_SHORTCUT_URL &&
        resolvedBrandUrl !== normalizedUrl

      if (shouldResolveAutoBrand) {
        cancelBrandRead()
        const resolved = await fetchBrandLogoSvg(normalizedUrl)
        finalAutoSvg = resolved.kind === 'svg' ? resolved.dataUri : null
      }

      await onSubmit(
        title.trim(),
        normalizedUrl,
        submittedIcon,
        folders ? containerId : undefined,
        appearance,
        submittedIcon ? undefined : finalAutoSvg,
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const effectivePreviewSvg =
    autoBrandSvg !== undefined
      ? (autoBrandSvg ?? undefined)
      : keepsSavedCustomIcon || keepsSavedAutoSvg
        ? editLink?.iconSvg
        : undefined
  const effectivePreviewSource = keepsSavedCustomIcon ? 'custom' : 'auto'
  const statusNotice = readingFavicon
    ? '正在读取浏览器缓存…'
    : fetchingBrand
      ? '正在匹配高清品牌 Logo…'
      : (faviconMessage ??
        brandMessage ??
        (faviconUrl && failedFavicon === faviconUrl ? '浏览器缓存图标不可用' : ''))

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
                placeholder="例如：GitHub"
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
                        assetId={keepsSavedCustomIcon ? editLink?.iconAssetId : undefined}
                        svg={effectivePreviewSvg}
                        iconSource={effectivePreviewSource}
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
                    {normalizedCandidateUrl && (
                      <button
                        type="button"
                        className="button button-secondary button-small"
                        disabled={fetchingBrand || readingFavicon}
                        onClick={() => void refreshBrandLogo()}
                      >
                        <RefreshCw
                          size={14}
                          className={fetchingBrand ? 'weather-refresh-spin' : undefined}
                          aria-hidden="true"
                        />
                        {fetchingBrand ? '获取中…' : '刷新图标'}
                      </button>
                    )}
                    {canResetIcon && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => clearIconDraft(null)}
                      >
                        恢复默认
                      </button>
                    )}
                  </div>
                  {faviconUrl && (
                    <div className="shortcut-favicon-choice" aria-busy={readingFavicon}>
                      <button
                        type="button"
                        className="button button-secondary button-small"
                        disabled={readingFavicon || fetchingBrand}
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
                        {readingFavicon ? '读取中…' : '使用浏览器缓存图标'}
                      </button>
                    </div>
                  )}
                  <p className="shortcut-drop-hint">
                    {draggingIcon ? '松开以预览' : '支持拖入图片或 SVG，默认优先匹配品牌 Logo'}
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
                支持 PNG、JPG、WebP、ICO（≤ 10 MB）与 SVG（≤ 64 KB）
              </p>
              {statusNotice && (
                <p role="status" className="field-hint shortcut-favicon-status">
                  {statusNotice}
                </p>
              )}
              {readingIcon && (
                <p role="status" className="field-hint">
                  正在读取 SVG…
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
                粘贴后实时预览，清空恢复原图标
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
