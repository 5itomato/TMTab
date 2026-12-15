/** Keep the legacy `auto` value compatible; it now selects the bundled default icon. */
export type QuickLinkIconSource = 'auto' | 'custom'

export interface ShortcutAppearance {
  readonly backgroundColor: string
  readonly iconSize: number
  readonly fontSize: number
}

/** Stored records are normalized; optional fields keep legacy input compatible. */
export interface QuickLink extends Partial<ShortcutAppearance> {
  readonly kind: 'link'
  readonly id: string
  readonly title: string
  readonly url: string
  readonly iconAssetId?: string
  /** Sanitized SVG data URI, stored locally without rasterization. */
  readonly iconSvg?: string
  /** Missing source on an existing asset is treated as a user-uploaded icon. */
  readonly iconSource?: QuickLinkIconSource
  readonly order: number
}

export interface QuickLinkFolder extends Partial<ShortcutAppearance> {
  readonly kind: 'folder'
  readonly id: string
  readonly title: string
  readonly order: number
  readonly children: readonly QuickLink[]
}

export type QuickLinkItem = QuickLink | QuickLinkFolder

/** null identifies the root grid; strings identify a single-level folder. */
export type ContainerId = string | null

export interface QuickLinksRecord {
  readonly schemaVersion: 2
  readonly items: readonly QuickLinkItem[]
}

export interface QuickLinkPatch extends Partial<ShortcutAppearance> {
  readonly title?: string
  readonly url?: string
  /** null restores the default icon; undefined keeps the current icon choice. */
  readonly iconFile?: File | null
  /** Auto-fetched HD brand SVG stored with iconSource: 'auto'; null clears to built-in/text/cache fallback. */
  readonly autoIconSvg?: string | null
  /** Omitted keeps the latest location; null moves the link to the root grid. */
  readonly containerId?: ContainerId
  /** Used only with containerId to reject a move from a stale edit dialog. */
  readonly expectedContainerId?: ContainerId
}

export interface NewLinkInput {
  readonly title: string
  readonly url: string
}

export interface ImportLinksResult {
  readonly added: number
  readonly duplicates: number
  readonly invalid: number
}

export interface MoveItemInput {
  readonly itemId: string
  readonly sourceContainerId: ContainerId
  readonly targetContainerId: ContainerId
  readonly targetId?: string
  readonly placement?: 'before' | 'after'
}

export interface MergeLinksInput {
  readonly activeId: string
  readonly sourceContainerId: ContainerId
  /** Only a root-level link can be the target of a new folder. */
  readonly targetId: string
}
