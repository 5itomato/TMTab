import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { CornerDownLeft, Search, X } from 'lucide-react'
import { useQuickLinks } from '@/features/quick-links/hooks/useQuickLinks'
import { SiteMark } from '@/features/quick-links/components/SiteMark'
import { HighlightedText } from '@/shared/components/HighlightedText'
import {
  MAX_QUICK_ACCESS_QUERY,
  MAX_QUICK_ACCESS_RESULTS,
  searchQuickLinks,
} from '../services/quick-access-model'
import type { QuickAccessContentProps } from './QuickAccessLauncher'
import './quick-access.css'

export default function QuickAccessContent({ onClose }: QuickAccessContentProps) {
  const { items, isLoading, error, retry } = useQuickLinks()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const composing = useRef(false)
  const countId = useId()
  const helpId = useId()
  const { results, total } = useMemo(() => searchQuickLinks(items, query), [items, query])
  const selectedIndex = Math.max(
    0,
    results.findIndex((result) => result.link.id === selectedId),
  )

  useEffect(() => {
    input.current?.focus()
  }, [])

  const focusResult = (index: number) => {
    const result = results[index]
    if (!result) return
    setSelectedId(result.link.id)
    const anchor = list.current?.querySelectorAll<HTMLAnchorElement>('a[href]')[index]
    anchor?.focus({ preventScroll: true })
    anchor?.scrollIntoView({ block: 'nearest' })
  }
  const composingKey = (event: KeyboardEvent) =>
    composing.current || event.nativeEvent.isComposing || event.keyCode === 229

  return (
    <div
      className="quick-access-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (!composingKey(event)) onClose()
        }
      }}
    >
      <div className="quick-access-search">
        <Search size={18} aria-hidden="true" />
        <input
          ref={input}
          data-autofocus
          type="text"
          className="quick-access-input"
          aria-label="搜索常用网站"
          aria-describedby={`${countId} ${helpId}`}
          placeholder="网站名称、网址或文件夹"
          value={query}
          maxLength={MAX_QUICK_ACCESS_QUERY}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            setSelectedId(null)
          }}
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
          onKeyDown={(event) => {
            if (composingKey(event)) {
              if (event.key === 'Enter') event.preventDefault()
              return
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              focusResult(event.key === 'ArrowDown' ? selectedIndex : results.length - 1)
            } else if (event.key === 'Enter') {
              event.preventDefault()
              const anchor =
                list.current?.querySelectorAll<HTMLAnchorElement>('a[href]')[selectedIndex]
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                anchor?.dispatchEvent(
                  new MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    ctrlKey: event.ctrlKey,
                    metaKey: event.metaKey,
                    shiftKey: event.shiftKey,
                    altKey: event.altKey,
                  }),
                )
              } else anchor?.click()
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="icon-button quick-access-clear"
            aria-label="清除搜索"
            title="清除搜索"
            onClick={() => {
              setQuery('')
              setSelectedId(null)
              input.current?.focus({ preventScroll: true })
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {error && (
        <div className="quick-access-error form-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              void retry()
            }}
          >
            重新读取
          </button>
        </div>
      )}
      <p id={countId} className="quick-access-count" role="status">
        {isLoading
          ? '正在读取常用网站…'
          : total > MAX_QUICK_ACCESS_RESULTS
            ? `找到 ${total} 个网站，显示前 ${MAX_QUICK_ACCESS_RESULTS} 个`
            : `找到 ${total} 个网站`}
      </p>
      {results.length > 0 ? (
        <ul ref={list} className="quick-access-results" aria-label="搜索结果">
          {results.map((result, index) => (
            <li key={result.link.id}>
              <a
                href={result.href}
                className={`quick-access-result${index === selectedIndex ? ' is-selected' : ''}`}
                aria-label={`${result.link.title}，${result.folderTitle ?? '主页'}`}
                tabIndex={index === selectedIndex ? 0 : -1}
                onFocus={() => setSelectedId(result.link.id)}
                onKeyDown={(event) => {
                  if (composingKey(event) || event.ctrlKey || event.metaKey || event.altKey) return
                  const key = event.key
                  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return
                  event.preventDefault()
                  if (key === 'ArrowUp' && index === 0) input.current?.focus()
                  else
                    focusResult(
                      key === 'Home'
                        ? 0
                        : key === 'End'
                          ? results.length - 1
                          : (index + (key === 'ArrowDown' ? 1 : -1)) % results.length,
                    )
                }}
              >
                <SiteMark
                  url={result.href}
                  title={result.link.title}
                  svg={result.link.iconSvg}
                  assetId={result.link.iconAssetId}
                  iconSource={result.link.iconSource}
                />
                <span className="quick-access-result-text">
                  <strong>
                    <HighlightedText text={result.link.title} query={query} />
                  </strong>
                  <span>
                    <HighlightedText text={result.hostname} query={query} />
                  </span>
                </span>
                <span className="quick-access-location">{result.folderTitle ?? '主页'}</span>
                {index === selectedIndex && (
                  <span className="quick-access-enter" aria-hidden="true">
                    <CornerDownLeft size={13} />
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        !isLoading && (
          <p className="quick-access-empty">
            {query.trim()
              ? '没有匹配的网站，试试名称、网址或文件夹名。'
              : '先在常用网站中添加一个网站。'}
          </p>
        )
      )}
      <p id={helpId} className="quick-access-help">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> 选择
        </span>
        <span>
          <kbd>Enter</kbd> 打开
        </span>
        <span>
          <kbd>Esc</kbd> 关闭
        </span>
      </p>
    </div>
  )
}
