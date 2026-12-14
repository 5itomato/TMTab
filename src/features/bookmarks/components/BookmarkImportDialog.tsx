import { useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, Search, ShieldCheck } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { useQuickLinks } from '@/features/quick-links/hooks/useQuickLinks'
import type { ContainerId, ImportLinksResult } from '@/features/quick-links/types'
import {
  collectBookmarkCandidates,
  existingLinkUrls,
  type BookmarkCandidate,
  type BookmarkTreeNode,
} from '../services/bookmark-model'
import { readBookmarksTree } from '../services/bookmarks-api'
import './bookmark-import.css'

export function BookmarkImportDialog({ onClose }: { readonly onClose: () => void }) {
  const { items, isLoading, addLinks } = useQuickLinks()
  const [tree, setTree] = useState<readonly BookmarkTreeNode[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [target, setTarget] = useState<ContainerId>(null)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportLinksResult | null>(null)
  const firstControl = useRef<HTMLInputElement>(null)
  const doneButton = useRef<HTMLButtonElement>(null)
  const focused = useRef(false)

  useEffect(() => {
    let active = true
    setTree(null)
    setLoadError(null)
    setQuery('')
    setSelected(new Set())
    setResult(null)
    setError(null)
    focused.current = false
    readBookmarksTree().then(
      (nodes) => {
        if (active) setTree(nodes)
      },
      (reason) => {
        if (active)
          setLoadError(reason instanceof Error ? reason.message : '无法读取浏览器书签，请重试。')
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  const folders = useMemo(() => items.filter((item) => item.kind === 'folder'), [items])
  const collection = useMemo(
    () => (tree ? collectBookmarkCandidates(tree, existingLinkUrls(items)) : null),
    [tree, items],
  )
  const importable = useMemo(
    () => collection?.candidates.filter((candidate) => !candidate.duplicate) ?? [],
    [collection],
  )
  const needle = query.trim().toLocaleLowerCase()
  const visible = useMemo(() => {
    if (!collection) return []
    if (!needle) return collection.candidates
    return collection.candidates.filter((candidate) =>
      [candidate.title, candidate.url, candidate.path].some((value) =>
        value.toLocaleLowerCase().includes(needle),
      ),
    )
  }, [collection, needle])
  const visibleImportable = useMemo(
    () => visible.filter((candidate) => !candidate.duplicate),
    [visible],
  )
  const selectedCount = importable.filter((candidate) => selected.has(candidate.id)).length
  const allVisibleSelected =
    visibleImportable.length > 0 &&
    visibleImportable.every((candidate) => selected.has(candidate.id))

  useEffect(() => {
    if (collection && !focused.current) {
      focused.current = true
      firstControl.current?.focus({ preventScroll: true })
    }
  }, [collection])
  useEffect(() => {
    // The primary import button unmounts with the result; keep keyboard flow on "完成".
    if (result) doneButton.current?.focus({ preventScroll: true })
  }, [result])
  useEffect(() => {
    if (target !== null && !folders.some((folder) => folder.id === target)) setTarget(null)
  }, [folders, target])

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const toggleAll = () => {
    setSelected((current) => {
      const next = new Set(current)
      for (const candidate of visibleImportable) {
        if (allVisibleSelected) next.delete(candidate.id)
        else next.add(candidate.id)
      }
      return next
    })
  }
  const runImport = async () => {
    if (!selectedCount || importing || result) return
    setImporting(true)
    setError(null)
    try {
      const chosen = importable.filter((candidate) => selected.has(candidate.id))
      const outcome = await addLinks(
        chosen.map((candidate) => ({ title: candidate.title, url: candidate.url })),
        target,
      )
      setResult(outcome)
      setSelected(new Set())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '导入失败，原有快捷方式未改变，请重试。')
    } finally {
      setImporting(false)
    }
  }

  const close = () => {
    if (!importing) onClose()
  }

  return (
    <Dialog
      open
      title="从浏览器书签导入"
      description="只读取一次书签树并创建快捷方式副本，不修改或删除浏览器原始书签。"
      className="bookmark-import-dialog"
      onClose={close}
    >
      <div className="bookmark-import-body" aria-busy={importing}>
        {loadError ? (
          <div className="bookmark-import-state" role="alert">
            <ShieldCheck size={30} aria-hidden="true" />
            <p>{loadError}</p>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              重试
            </button>
          </div>
        ) : !collection ? (
          <div className="bookmark-import-state" role="status">
            <p>正在读取浏览器书签…</p>
          </div>
        ) : collection.candidates.length === 0 ? (
          <div className="bookmark-import-state">
            <ShieldCheck size={30} aria-hidden="true" />
            <p>没有可导入的 HTTP(S) 网站书签。</p>
          </div>
        ) : (
          <>
            <div className="bookmark-import-toolbar">
              <label className="bookmark-select-all">
                <input
                  ref={firstControl}
                  type="checkbox"
                  checked={allVisibleSelected}
                  disabled={!visibleImportable.length || importing || Boolean(result)}
                  onChange={toggleAll}
                />
                <span>{needle ? '全选筛选结果' : '全选可导入项'}</span>
              </label>
              <span className="bookmark-import-count" role="status">
                {needle ? `筛选 ${visible.length} 项 · ` : ''}
                已选 {selectedCount} / {importable.length} 个可导入
              </span>
            </div>
            <label className="bookmark-import-filter">
              <Search size={16} strokeWidth={1.7} aria-hidden="true" />
              <input
                type="search"
                value={query}
                placeholder="筛选标题、网址或来源"
                aria-label="筛选书签"
                disabled={importing || Boolean(result)}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            {visible.length === 0 ? (
              <p className="bookmark-import-hint" role="status">
                没有匹配的书签。
              </p>
            ) : (
              <ul className="bookmark-import-list" aria-label="浏览器书签">
                {visible.map((candidate) => (
                  <BookmarkRow
                    key={candidate.id}
                    candidate={candidate}
                    checked={selected.has(candidate.id)}
                    disabled={importing || Boolean(result)}
                    onToggle={() => toggle(candidate.id)}
                  />
                ))}
              </ul>
            )}
            {collection.truncated > 0 && (
              <p className="bookmark-import-hint" role="status">
                书签较多，仅显示前 {collection.candidates.length} 个；另有 {collection.truncated}{' '}
                个未显示。
              </p>
            )}
            {collection.skippedInvalid > 0 && (
              <p className="bookmark-import-hint">
                已忽略 {collection.skippedInvalid} 个非 HTTP(S) 书签。
              </p>
            )}
            <div className="bookmark-import-target">
              <label htmlFor="bookmark-import-target">导入到</label>
              <select
                id="bookmark-import-target"
                value={target ?? ''}
                disabled={importing || isLoading || Boolean(result)}
                onChange={(event) => setTarget(event.target.value || null)}
              >
                <option value="">主页</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.title}
                  </option>
                ))}
              </select>
              <p className="field-hint">
                嵌套书签路径只用于识别来源；导入后统一放入主页或一个现有文件夹。
              </p>
            </div>
            {importable.length === 0 && (
              <p className="bookmark-import-hint" role="status">
                列出的网站都已存在于快捷方式中。
              </p>
            )}
          </>
        )}
        {error && (
          <p className="form-error bookmark-import-error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <p className="bookmark-import-result" role="status">
            已导入 {result.added} 个网站
            {result.duplicates ? `，跳过 ${result.duplicates} 个已存在网站` : ''}
            {result.invalid ? `，忽略 ${result.invalid} 个无效地址` : ''}。
          </p>
        )}
      </div>
      <div className="bookmark-import-footer">
        <button
          ref={doneButton}
          type="button"
          className="button button-secondary"
          disabled={importing}
          onClick={close}
        >
          {result ? '完成' : '取消'}
        </button>
        {!result && (
          <button
            type="button"
            className="button button-primary"
            disabled={!selectedCount || importing}
            onClick={() => void runImport()}
          >
            {importing ? '正在导入…' : `导入 ${selectedCount} 个网站`}
          </button>
        )}
      </div>
    </Dialog>
  )
}

function BookmarkRow({
  candidate,
  checked,
  disabled,
  onToggle,
}: {
  readonly candidate: BookmarkCandidate
  readonly checked: boolean
  readonly disabled: boolean
  readonly onToggle: () => void
}) {
  return (
    <li className={`bookmark-import-row${candidate.duplicate ? ' is-duplicate' : ''}`}>
      <label className="bookmark-import-label">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled || candidate.duplicate}
          onChange={onToggle}
        />
        <span className="bookmark-import-icon" aria-hidden="true">
          <Bookmark size={16} strokeWidth={1.7} />
        </span>
        <span className="bookmark-import-text">
          <span className="bookmark-import-title">{candidate.title}</span>
          <span className="bookmark-import-url">{candidate.url}</span>
          {candidate.path && <span className="bookmark-import-path">来自 {candidate.path}</span>}
        </span>
        {candidate.duplicate && <span className="bookmark-import-badge">已存在</span>}
      </label>
    </li>
  )
}
