import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { useQuickLinks } from '@/features/quick-links/hooks/useQuickLinks'
import { SiteMark } from '@/features/quick-links/components/SiteMark'
import { focusKeyboardTarget } from '@/features/quick-links/services/shortcut-interaction'
import { HighlightedText } from '@/shared/components/HighlightedText'
import { suggestSavedLinks } from '../services/search-suggestions-model'
import type { SearchSuggestionsProps } from './SearchSuggestionsLoader'

export default function SearchSuggestions({
  query,
  inputRef,
  composingRef,
  navigationRef,
  pendingFocusRef,
}: SearchSuggestionsProps) {
  const { items, isLoading, error, retry } = useQuickLinks()
  const results = useMemo(() => suggestSavedLinks(items, query), [items, query])
  const listRef = useRef<HTMLUListElement>(null)
  const focusResult = useCallback((index: number) => {
    const anchor = listRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]')[index]
    if (!anchor) return false
    focusKeyboardTarget(anchor)
    anchor.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    return true
  }, [])

  useLayoutEffect(() => {
    const move = (direction: 'first' | 'last') =>
      focusResult(direction === 'first' ? 0 : results.length - 1)
    navigationRef.current = move
    const pending = pendingFocusRef.current
    if (pending && move(pending)) pendingFocusRef.current = null
    return () => {
      navigationRef.current = null
    }
  }, [results.length, isLoading, error, focusResult, navigationRef, pendingFocusRef])

  if (isLoading)
    return (
      <p className="search-suggestions-notice" role="status">
        正在读取已保存的网站…
      </p>
    )
  if (error)
    return (
      <div className="search-suggestions-notice" role="status">
        <p>网站建议读取失败，仍可按 Enter 搜索。</p>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            inputRef.current?.focus({ preventScroll: true })
            void retry()
          }}
        >
          重新读取网站
        </button>
      </div>
    )
  if (!results.length) return null

  return (
    <>
      <p className="search-suggestions-heading" role="status">
        已保存的网站 · {results.length} 个建议
      </p>
      <ul ref={listRef} className="search-suggestions-list">
        {results.map((result, index) => (
          <li key={result.link.id}>
            <a
              href={result.href}
              className="search-suggestion-link"
              aria-label={`${result.link.title}，${result.folderTitle ?? '主页'}`}
              tabIndex={-1}
              onKeyDown={(event) => {
                if (
                  composingRef.current ||
                  event.nativeEvent.isComposing ||
                  event.keyCode === 229 ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.altKey
                )
                  return
                if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
                event.preventDefault()
                if (event.key === 'ArrowUp' && index === 0) focusKeyboardTarget(inputRef.current)
                else
                  focusResult(
                    event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? results.length - 1
                        : (index + (event.key === 'ArrowDown' ? 1 : -1)) % results.length,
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
              <span className="search-suggestion-text">
                <strong>
                  <HighlightedText text={result.link.title} query={query} />
                </strong>
                <span>
                  <HighlightedText text={result.hostname} query={query} />
                </span>
              </span>
              {result.folderTitle && (
                <span className="search-suggestion-folder">{result.folderTitle}</span>
              )}
            </a>
          </li>
        ))}
      </ul>
      <p className="search-suggestions-help">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> 选择网站
        </span>
        <span>
          <kbd>Enter</kbd> 网页搜索
        </span>
        <span>
          <kbd>Esc</kbd> 返回
        </span>
      </p>
    </>
  )
}
