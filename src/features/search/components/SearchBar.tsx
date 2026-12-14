import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, X } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { getEngine, getHttpUrl, getSearchCommand, resolveSearchTarget } from '../constants'
import { EngineSelector } from './EngineSelector'
import { canSuggestSavedLinks } from '../services/search-suggestions-model'
import {
  SearchSuggestionsLoader,
  type SuggestionDirection,
  type SuggestionNavigation,
} from './SearchSuggestionsLoader'

const subscribeHydration = () => () => {}
const isClientHydrated = () => true
const isServerHydrated = () => false

export function SearchBar() {
  const { settings } = useSettings()
  const [query, setQuery] = useState(() =>
    typeof document === 'undefined'
      ? ''
      : (document.querySelector<HTMLInputElement>('.search-input')?.value ?? ''),
  )
  const composing = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigationRef = useRef<SuggestionNavigation | null>(null)
  const pendingFocusRef = useRef<SuggestionDirection | null>(null)
  const [focused, setFocused] = useState(false)
  const [composingInput, setComposingInput] = useState(false)
  const hydrated = useSyncExternalStore(subscribeHydration, isClientHydrated, isServerHydrated)
  const command = getSearchCommand(query, settings.customSearchEngines)
  const isUrl = !command && Boolean(getHttpUrl(query))
  const suggestionsOpen =
    settings.showSearch && focused && !composingInput && canSuggestSavedLinks(query)

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active && document.activeElement === inputRef.current) setFocused(true)
    })
    return () => {
      active = false
    }
  }, [])

  const dismissSuggestions = (returnFocus: boolean) => {
    pendingFocusRef.current = null
    if (returnFocus) inputRef.current?.focus({ preventScroll: true })
    setFocused(false)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (composing.current) return
    const target = resolveSearchTarget(
      query,
      getEngine(settings.searchEngine, settings.customSearchEngines),
      settings.customSearchEngines,
    )
    if (target) window.location.assign(target)
  }

  return (
    <form
      hidden={!settings.showSearch}
      onSubmit={submit}
      onBlur={(event) => {
        const next = event.relatedTarget
        if (
          next !== inputRef.current &&
          !(next instanceof Node && document.getElementById('search-suggestions')?.contains(next))
        )
          dismissSuggestions(false)
      }}
      className="search-form"
      role="search"
      aria-label="网页搜索"
    >
      <div className="search-surface">
        <EngineSelector />
        <div className="search-query">
          <input
            ref={inputRef}
            className={`search-input${getHttpUrl(query) ? ' url-input' : ''}${command ? ' has-search-command' : ''}`}
            type="text"
            aria-label="搜索或输入网址"
            aria-describedby="search-command-hint"
            aria-controls={suggestionsOpen ? 'search-suggestions' : undefined}
            placeholder="搜索或输入网址"
            value={query}
            onFocus={() => setFocused(true)}
            onPointerDown={() => {
              pendingFocusRef.current = null
            }}
            onChange={(event) => {
              pendingFocusRef.current = null
              setQuery(event.target.value)
              setFocused(true)
            }}
            onCompositionStart={() => {
              composing.current = true
              pendingFocusRef.current = null
              setComposingInput(true)
            }}
            onCompositionEnd={() => {
              composing.current = false
              setComposingInput(false)
            }}
            onKeyDown={(event) => {
              const composingKey =
                composing.current || event.nativeEvent.isComposing || event.keyCode === 229
              if (event.key === 'Enter' && composingKey) event.preventDefault()
              if (composingKey) return
              if (event.key === 'Escape') {
                pendingFocusRef.current = null
                setQuery('')
              }
              if (
                ['ArrowDown', 'ArrowUp'].includes(event.key) &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey &&
                !event.shiftKey &&
                canSuggestSavedLinks(query)
              ) {
                const direction = event.key === 'ArrowDown' ? 'first' : 'last'
                if (navigationRef.current) {
                  if (navigationRef.current(direction)) event.preventDefault()
                } else {
                  event.preventDefault()
                  pendingFocusRef.current = direction
                  setFocused(true)
                }
              }
            }}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          <p
            id="search-command-hint"
            className="search-command-hint"
            role="status"
            hidden={!command}
          >
            {command?.hint ?? ''}
          </p>
        </div>
        {hydrated && query.length > 0 && (
          <button
            type="button"
            className="search-clear"
            aria-label="清空搜索"
            title="清空搜索 (Esc)"
            onClick={() => {
              pendingFocusRef.current = null
              setQuery('')
              inputRef.current?.focus({ preventScroll: true })
            }}
          >
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <button
          type="submit"
          className="search-submit"
          aria-label="搜索"
          title={hydrated && isUrl ? '打开网址 (Enter)' : '搜索 (Enter)'}
        >
          {hydrated && isUrl ? (
            <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <ArrowRight size={20} strokeWidth={1.8} aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="search-shortcuts" aria-hidden="true">
        <span>
          <kbd>/</kbd> 快速搜索
        </span>
        <span>
          <kbd>Enter</kbd> 打开
        </span>
      </div>
      {suggestionsOpen && (
        <SearchSuggestionsLoader
          query={query}
          inputRef={inputRef}
          composingRef={composing}
          navigationRef={navigationRef}
          pendingFocusRef={pendingFocusRef}
          onDismiss={dismissSuggestions}
        />
      )}
    </form>
  )
}
