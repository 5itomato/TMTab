import type { QuickLink, QuickLinkItem } from '@/features/quick-links/types'
import { getSafeLinkUrl } from '@/features/quick-links/services/link-url'

export const MAX_QUICK_ACCESS_RESULTS = 50
export const MAX_QUICK_ACCESS_QUERY = 200

export interface QuickAccessResult {
  readonly link: QuickLink
  readonly href: string
  readonly hostname: string
  readonly folderTitle?: string
}

const normalizeQuery = (value: string) => value.normalize('NFKC').toLowerCase()

export function searchQuickLinks(items: readonly QuickLinkItem[], input: string) {
  const query = normalizeQuery(input.slice(0, MAX_QUICK_ACCESS_QUERY)).trim()
  const terms = query.split(/\s+/).filter(Boolean)
  const matches: (QuickAccessResult & { score: number })[] = []
  const collect = (link: QuickLink, folderTitle?: string) => {
    const href = getSafeLinkUrl(link.url)
    if (!href) return
    const hostname = new URL(href).hostname
    const title = normalizeQuery(link.title)
    const haystack = normalizeQuery(`${link.title} ${href} ${folderTitle ?? ''}`)
    if (!terms.every((term) => haystack.includes(term))) return
    matches.push({
      link,
      href,
      hostname,
      folderTitle,
      score: !query || title.startsWith(query) ? 0 : title.includes(query) ? 1 : 2,
    })
  }
  for (const item of items) {
    if (item.kind === 'folder') item.children.forEach((link) => collect(link, item.title))
    else collect(item)
  }
  // Stable sorting keeps each saved container's order when matches are equally relevant.
  matches.sort((first, second) => first.score - second.score)
  return { results: matches.slice(0, MAX_QUICK_ACCESS_RESULTS), total: matches.length }
}
