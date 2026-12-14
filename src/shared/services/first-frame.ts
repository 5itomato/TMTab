import type { ActiveSettings } from '../types/settings'
import type { QuickLinkItem } from '../../features/quick-links/types'

export interface FirstFrame {
  readonly settings: ActiveSettings | null
  readonly links?: QuickLinkItem[]
  readonly images?: Readonly<Record<string, string | undefined>>
  readonly backgroundUrl?: string
}
declare global {
  interface Window {
    __tmtFirstFrame?: FirstFrame
    __tmtStartupSettings?: ActiveSettings
    __tmtEarlyActions?: (() => void)[]
  }
}

/** Immutable document snapshot; other tabs may update localStorage before React loads. */
export function getFirstFrame(): FirstFrame | undefined {
  return typeof window === 'undefined' ? undefined : window.__tmtFirstFrame
}
