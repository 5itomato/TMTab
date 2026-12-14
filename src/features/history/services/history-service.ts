import { getSafeLinkUrl } from '@/features/quick-links/services/link-url'

export interface HistoryEntry {
  readonly id: string
  readonly url: string
  readonly title: string
  readonly lastVisitTime: number
}

export async function searchHistory(query: string): Promise<HistoryEntry[]> {
  if (typeof chrome === 'undefined' || !chrome.history?.search) {
    throw new Error('历史记录仅在 Chrome 扩展中可用，请安装扩展并允许读取历史记录。')
  }
  const items = await chrome.history.search({ text: query.trim(), startTime: 0, maxResults: 100 })
  return items
    .flatMap((item) => {
      const url = getSafeLinkUrl(item.url ?? '')
      return url
        ? [
            {
              id: item.id,
              url,
              title: item.title?.trim() || url,
              lastVisitTime: Number.isFinite(item.lastVisitTime) ? item.lastVisitTime! : 0,
            },
          ]
        : []
    })
    .sort((left, right) => right.lastVisitTime - left.lastVisitTime)
}

/** Chrome's local favicon cache; no third-party favicon service or host access. */
export function historyFaviconUrl(url: string): string | undefined {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) return undefined
  const favicon = new URL(chrome.runtime.getURL('/_favicon/'))
  favicon.searchParams.set('pageUrl', url)
  favicon.searchParams.set('size', '32')
  return favicon.href
}
