import { getSafeLinkUrl } from '@/features/quick-links/services/link-url'
import type { QuickLinkItem } from '@/features/quick-links/types'

export interface BookmarkTreeNode {
  readonly id?: string
  readonly title?: string
  readonly url?: string
  readonly children?: readonly BookmarkTreeNode[]
}

export interface BookmarkCandidate {
  readonly id: string
  readonly title: string
  readonly url: string
  readonly path: string
  readonly duplicate: boolean
}

export interface BookmarkCollection {
  readonly candidates: readonly BookmarkCandidate[]
  readonly valid: number
  readonly skippedInvalid: number
  readonly truncated: number
}

/** Bound the preview so a very large bookmarks tree cannot freeze the settings panel. */
export const MAX_BOOKMARK_CANDIDATES = 500
const MAX_TITLE_LENGTH = 80

function safeTitle(title: string | undefined, url: string): string {
  const value = title?.trim() || new URL(url).hostname
  return value.length > MAX_TITLE_LENGTH ? `${value.slice(0, MAX_TITLE_LENGTH - 1)}…` : value
}

export function existingLinkUrls(items: readonly QuickLinkItem[]): Set<string> {
  const urls = new Set<string>()
  for (const item of items) {
    if (item.kind === 'folder') {
      for (const link of item.children) {
        const url = getSafeLinkUrl(link.url)
        if (url) urls.add(url)
      }
    } else {
      const url = getSafeLinkUrl(item.url)
      if (url) urls.add(url)
    }
  }
  return urls
}

/**
 * Flattens a browser bookmarks tree into import candidates. The tree is read
 * once and never stored; folders only contribute their path as context.
 */
export function collectBookmarkCandidates(
  nodes: readonly BookmarkTreeNode[],
  existingUrls: ReadonlySet<string> = new Set(),
): BookmarkCollection {
  const seen = new Set(existingUrls)
  const candidates: BookmarkCandidate[] = []
  let valid = 0
  let skippedInvalid = 0
  let index = 0

  const visit = (node: BookmarkTreeNode, path: readonly string[]) => {
    if (node.url) {
      const url = getSafeLinkUrl(node.url)
      if (!url) {
        skippedInvalid += 1
        return
      }
      valid += 1
      if (candidates.length >= MAX_BOOKMARK_CANDIDATES) return
      const title = safeTitle(node.title, url)
      const duplicate = seen.has(url)
      seen.add(url)
      candidates.push({
        id: node.id ?? `bookmark-${index}`,
        title,
        url,
        path: path.join(' / '),
        duplicate,
      })
      index += 1
      return
    }
    if (!node.children?.length) return
    const nextPath = node.title?.trim() ? [...path, node.title.trim()] : path
    for (const child of node.children) visit(child, nextPath)
  }

  for (const node of nodes) visit(node, [])
  return { candidates, valid, skippedInvalid, truncated: Math.max(0, valid - candidates.length) }
}
