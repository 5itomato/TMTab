export type WorkspaceWidgetId = 'clock' | 'date' | 'weather' | 'search' | 'links'
export type WorkspaceZone = 'hero' | 'workspace'

export interface TextWidgetAppearance {
  readonly size: number
  readonly opacity: number
}
export interface WorkspaceLayout {
  readonly version: 1
  readonly order: readonly WorkspaceWidgetId[]
  readonly zones: Readonly<Record<WorkspaceWidgetId, WorkspaceZone>>
  readonly clock: TextWidgetAppearance
  readonly date: TextWidgetAppearance
  readonly weather: TextWidgetAppearance
  readonly linksWidth: number
}

/** A layout owns geometry, visibility and material alpha, never user content. */
export interface LayoutSnapshot {
  readonly layout: WorkspaceLayout
  readonly showClock: boolean
  readonly showDate: boolean
  readonly showSearch: boolean
  readonly showQuickLinks: boolean
  readonly showWeather: boolean
  readonly search: { readonly width: number; readonly height: number; readonly opacity: number }
  readonly shortcuts: { readonly size: number; readonly opacity: number }
}
export interface SavedLayout extends LayoutSnapshot {
  readonly id: string
  readonly name: string
}
