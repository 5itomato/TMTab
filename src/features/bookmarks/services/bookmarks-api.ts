import type { BookmarkTreeNode } from './bookmark-model'

export type BookmarksPermission = 'granted' | 'prompt' | 'unavailable'

const hasChrome = () => typeof chrome !== 'undefined'

/**
 * True in an extension page that can ask for the optional permission. The
 * bookmarks namespace itself only appears after a grant, so it cannot be used
 * to detect availability.
 */
export function bookmarksAvailable(): boolean {
  return (
    hasChrome() &&
    typeof chrome.runtime?.id === 'string' &&
    typeof chrome.permissions?.request === 'function' &&
    typeof chrome.permissions?.contains === 'function' &&
    typeof chrome.permissions?.remove === 'function'
  )
}

export async function checkBookmarksPermission(): Promise<BookmarksPermission> {
  if (!bookmarksAvailable() || typeof chrome.permissions?.contains !== 'function')
    return 'unavailable'
  try {
    return (await chrome.permissions.contains({ permissions: ['bookmarks'] }))
      ? 'granted'
      : 'prompt'
  } catch {
    return 'unavailable'
  }
}

/** Must be called from the user's click handler so Chrome can show its prompt. */
export async function requestBookmarksPermission(): Promise<boolean> {
  if (!bookmarksAvailable()) return false
  try {
    return await chrome.permissions.request({ permissions: ['bookmarks'] })
  } catch {
    return false
  }
}

export async function revokeBookmarksPermission(): Promise<boolean> {
  if (!hasChrome() || typeof chrome.permissions?.remove !== 'function') return false
  try {
    return await chrome.permissions.remove({ permissions: ['bookmarks'] })
  } catch {
    return false
  }
}

export async function readBookmarksTree(): Promise<readonly BookmarkTreeNode[]> {
  if (!hasChrome() || typeof chrome.bookmarks?.getTree !== 'function')
    throw new Error('无法访问浏览器书签；请确认已允许权限，并刷新新标签页后重试。')
  return chrome.bookmarks.getTree()
}
