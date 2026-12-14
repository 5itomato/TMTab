/** Pointer policies shared by startup, sorting, folder boundaries and pagination. */
export const SHORTCUT_ACTIVATION_DISTANCE = 8
export const SHORTCUT_LONG_PRESS_MS = 500

export const SHORTCUT_DRAG_CONFIG = {
  activationDistance: SHORTCUT_ACTIVATION_DISTANCE,
  pageEdgeWidth: 40,
  pageEdgeTolerance: 12,
  pageDwellMs: 650,
  folderExitDistance: 24,
  folderReentryDistance: 8,
  insertionTransitionMs: 120,
  groupDwellMs: 450,
  longPressMs: SHORTCUT_LONG_PRESS_MS,
} as const
