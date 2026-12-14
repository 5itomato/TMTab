import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Globe,
  History,
  LoaderCircle,
  Pin,
  Search,
  SearchX,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { useQuickLinks } from '@/features/quick-links/hooks/useQuickLinks'
import type { QuickLinkItem } from '@/features/quick-links/types'
import { historyFaviconUrl, searchHistory, type HistoryEntry } from '../services/history-service'
import { hasHistoryShortcut, pinHistoryEntry } from '../services/history-shortcuts'
import './history.css'

function HistoryIcon({ url }: { readonly url: string }) {
  const [failed, setFailed] = useState(false)
  const src = historyFaviconUrl(url)
  return src && !failed ? (
    <img className="history-favicon" src={src} alt="" onError={() => setFailed(true)} />
  ) : (
    <Globe className="history-favicon" size={24} aria-hidden="true" />
  )
}

interface PinState {
  readonly status: 'pending' | 'saved' | 'error'
  readonly snapshot?: readonly QuickLinkItem[]
}

export default function HistoryPanel({ onClose }: { readonly onClose: () => void }) {
  const { items } = useQuickLinks()
  const [query, setQuery] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<{
    entries: HistoryEntry[]
    error: string | null
    loading: boolean
  }>({ entries: [], error: null, loading: true })
  const [attempt, setAttempt] = useState(0)
  const [pins, setPins] = useState<Record<string, PinState>>({})
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  const pendingPins = useRef(new Set<string>())
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(
      () => {
        void searchHistory(query).then(
          (entries) => {
            if (active) setResult({ entries, error: null, loading: false })
          },
          () => {
            if (active)
              setResult({
                entries: [],
                error:
                  typeof chrome === 'undefined' || !chrome.history?.search
                    ? '历史记录仅在 Chrome 扩展中可用，请安装扩展并允许读取历史记录。'
                    : '无法读取历史记录，请检查扩展权限后重试。',
                loading: false,
              })
          },
        )
      },
      query ? 250 : 0,
    )
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, attempt])

  const changeQuery = (value: string) => {
    setQuery(value)
    setResult({ entries: [], error: null, loading: true })
    setNotice(null)
  }
  const clearQuery = () => {
    changeQuery('')
    searchInput.current?.focus()
  }
  const pin = async (entry: HistoryEntry) => {
    if (pendingPins.current.has(entry.url)) return
    pendingPins.current.add(entry.url)
    setPins((current) => ({ ...current, [entry.url]: { status: 'pending' } }))
    setNotice(null)
    try {
      const outcome = await pinHistoryEntry(entry)
      // Keep acknowledgement if refresh fails; a newer snapshot takes precedence.
      setPins((current) => ({ ...current, [entry.url]: { status: 'saved', snapshot: items } }))
      setNotice({
        text: outcome === 'added' ? '已固定到快捷方式，可在主页打开。' : '此网站已在快捷方式中。',
        error: false,
      })
    } catch {
      setPins((current) => ({ ...current, [entry.url]: { status: 'error' } }))
      setNotice({ text: '固定失败，请点击该记录旁的重试按钮。', error: true })
    } finally {
      pendingPins.current.delete(entry.url)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="历史记录"
      variant="drawer"
      className="history-panel"
      description="找回最近访问的页面，将常用网站固定到主页。"
    >
      <div className="history-search">
        <div className="history-search-control">
          <Search size={18} aria-hidden="true" />
          <label htmlFor="history-search" className="sr-only">
            搜索历史记录
          </label>
          <input
            ref={searchInput}
            id="history-search"
            data-autofocus
            className="history-search-input"
            type="search"
            placeholder="搜索标题或网址"
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="icon-button"
              onClick={clearQuery}
              aria-label="清除搜索"
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="history-search-caption">
          <span>最近访问</span>
          <span>
            {result.loading ? '正在查找…' : `${result.entries.length} 条记录 · 最多 100 条`}
          </span>
        </div>
      </div>
      {notice && (
        <p
          className={`history-notice${notice.error ? ' is-error' : ''}`}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}
      <div className="history-results" aria-busy={result.loading}>
        {result.loading && (
          <>
            <p className="sr-only" role="status">
              正在读取历史记录…
            </p>
            <div className="history-skeletons" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="history-skeleton" key={index}>
                  <span className="history-skeleton-icon" />
                  <span className="history-skeleton-copy">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        {result.error && (
          <div className="history-empty">
            <ShieldCheck size={32} aria-hidden="true" />
            <h3>暂时无法显示历史记录</h3>
            <p role="alert">{result.error}</p>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setResult({ entries: [], error: null, loading: true })
                setAttempt((value) => value + 1)
              }}
            >
              重试
            </button>
          </div>
        )}
        {!result.loading && !result.error && !result.entries.length && (
          <div className="history-empty">
            {query ? (
              <SearchX size={34} aria-hidden="true" />
            ) : (
              <History size={34} aria-hidden="true" />
            )}
            <h3 role="status">没有匹配的历史记录</h3>
            <p>
              {query
                ? '试试更短的关键词，或清除搜索查看最近访问。'
                : '浏览过的网站会出现在这里，方便你随时找回。'}
            </p>
            {query && (
              <button type="button" className="button button-secondary" onClick={clearQuery}>
                查看全部记录
              </button>
            )}
          </div>
        )}
        <ul className="history-list">
          {result.entries.map((entry) => {
            const state = pins[entry.url]
            const saved =
              hasHistoryShortcut(items, entry.url) ||
              (state?.status === 'saved' && state.snapshot === items)
            const pending = state?.status === 'pending'
            const failed = state?.status === 'error' && !saved
            const action = pending
              ? '正在固定'
              : saved
                ? '已固定'
                : failed
                  ? '重试固定'
                  : '固定到快捷方式'
            return (
              <li key={entry.id} className="history-row">
                <a
                  className="history-entry"
                  href={entry.url}
                  title={`${entry.title}\n${entry.url}`}
                >
                  <HistoryIcon key={entry.url} url={entry.url} />
                  <span className="history-entry-text">
                    <span className="history-title">{entry.title}</span>
                    <span className="history-url">{entry.url}</span>
                    <time
                      dateTime={
                        entry.lastVisitTime
                          ? new Date(entry.lastVisitTime).toISOString()
                          : undefined
                      }
                    >
                      {entry.lastVisitTime
                        ? new Date(entry.lastVisitTime).toLocaleString('zh-CN')
                        : '访问时间未知'}
                    </time>
                  </span>
                </a>
                <button
                  type="button"
                  className={`history-pin${saved ? ' is-saved' : ''}${failed ? ' is-error' : ''}`}
                  aria-label={`${action}：${entry.title}`}
                  title={action}
                  disabled={pending || saved}
                  onClick={() => {
                    void pin(entry)
                  }}
                >
                  {pending ? (
                    <LoaderCircle className="history-pin-spinner" size={16} aria-hidden="true" />
                  ) : saved ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Pin size={16} aria-hidden="true" />
                  )}
                  <span>{pending ? '固定中' : saved ? '已固定' : failed ? '重试' : '固定'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="history-footer">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>历史记录仅在本机查看，固定的网站会保存到快捷方式。</span>
      </div>
    </Dialog>
  )
}
