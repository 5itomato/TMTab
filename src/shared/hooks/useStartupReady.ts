import { useLayoutEffect } from 'react'
import type { Settings } from '../types/settings'

export function useStartupReady(
  { uiFontFamily, clockFontFamily, showClock }: Settings,
  isLoading: boolean,
): void {
  useLayoutEffect(() => {
    const root = document.documentElement
    if (root.dataset.startup === 'loading') {
      root.dataset.startup = 'ready'
      performance.mark('tmt:app-ready')
      queueMicrotask(() => {
        const pending = window.__tmtEarlyActions ?? []
        window.__tmtEarlyActions = []
        pending.forEach((replay) => replay())
      })
    }
  }, [uiFontFamily, clockFontFamily, showClock, isLoading])
}
