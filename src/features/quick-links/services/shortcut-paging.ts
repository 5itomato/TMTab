import type { Rect } from './drag-intent'

export type PageDirection = -1 | 1

export interface ShortcutPageLayout {
  readonly page: number
  readonly capacity: number
}

export interface ShortcutPageSnapshot {
  readonly rect: Rect
  readonly page: number
  readonly pages: number
  readonly capacity: number
  readonly visibleItemIds: readonly string[]
  readonly transitioning: boolean
}

/** Local viewport navigation; ordered shortcut records remain authoritative. */
export interface ShortcutPagingHandle {
  getSnapshot(): ShortcutPageSnapshot | null
  step(direction: PageDirection): boolean
  reveal(itemId: string): void
}
