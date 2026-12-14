import { quickLinksResource } from '@/shared/services/app-data'
import { getDataRepository, type DataRepository } from '@/shared/services/data-repository'
import { addLinkToContainer } from '@/features/quick-links/services/link-operations'
import { getSafeLinkUrl, normalizeLinkTitle } from '@/features/quick-links/services/link-url'
import { normalizeShortcutAppearance } from '@/features/quick-links/services/shortcut-appearance'
import type { QuickLinkItem } from '@/features/quick-links/types'
import type { HistoryEntry } from './history-service'

export type HistoryPinResult = 'added' | 'existing'

export function hasHistoryShortcut(items: readonly QuickLinkItem[], url: string): boolean {
  const safeUrl = getSafeLinkUrl(url)
  return Boolean(
    safeUrl &&
    items.some((item) =>
      item.kind === 'folder'
        ? item.children.some((link) => getSafeLinkUrl(link.url) === safeUrl)
        : getSafeLinkUrl(item.url) === safeUrl,
    ),
  )
}

export function createHistoryShortcutsService(repository: DataRepository) {
  return {
    async pin(entry: HistoryEntry): Promise<HistoryPinResult> {
      const url = getSafeLinkUrl(entry.url)
      if (!url) throw new Error('仅支持固定 HTTP 或 HTTPS 网站。')
      const title = normalizeLinkTitle((entry.title.trim() || url).slice(0, 80))
      let result: HistoryPinResult = 'added'
      await repository.updateQuickLinks((items) => {
        // Compare against the latest complete record while holding the shared write lock.
        if (hasHistoryShortcut(items, url)) {
          result = 'existing'
          return items
        }
        return addLinkToContainer(
          items,
          {
            ...normalizeShortcutAppearance(undefined),
            kind: 'link',
            id: crypto.randomUUID(),
            title,
            url,
            iconSource: 'auto',
            order: 0,
          },
          null,
        )
      })
      return result
    },
  }
}

export function pinHistoryEntry(entry: HistoryEntry): Promise<HistoryPinResult> {
  return quickLinksResource.run(() => createHistoryShortcutsService(getDataRepository()).pin(entry))
}
