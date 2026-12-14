import type { QuickLinkItem } from '@/features/quick-links/types'
import {
  MAX_QUICK_ACCESS_QUERY,
  searchQuickLinks,
} from '@/features/quick-access/services/quick-access-model'
import { getHttpUrl } from '../constants'

export function canSuggestSavedLinks(input: string): boolean {
  const value = input.trim()
  return Boolean(
    value && value.length <= MAX_QUICK_ACCESS_QUERY && !value.startsWith('!') && !getHttpUrl(value),
  )
}

export function suggestSavedLinks(items: readonly QuickLinkItem[], input: string) {
  return canSuggestSavedLinks(input)
    ? searchQuickLinks(items, input.trim()).results.slice(0, 6)
    : []
}
