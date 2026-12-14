import type { WorkspaceLayout } from './types'

/** Reparent existing wrappers before hydration; native input and pointer identity survives. */
export function repairWorkspaceNodes(root: ParentNode, layout: WorkspaceLayout): void {
  const hero = root.querySelector<HTMLElement>('.hero-content')
  const workspace = root.querySelector<HTMLElement>('.widgets-layout')
  for (const id of layout.order) {
    const node = root.querySelector<HTMLElement>(`[data-startup-widget="${id}"]`)
    if (!node) continue
    const zone = layout.zones[id]
    node.dataset.workspaceZone = zone
    ;(zone === 'hero' ? hero : workspace)?.append(node)
  }
}
