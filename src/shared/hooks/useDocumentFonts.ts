import { useLayoutEffect } from 'react'
import type { Settings } from '../types/settings'
import { fontFamilyStack } from '../utils/font-family'

export function useDocumentFonts({
  uiFontFamily,
  clockFontFamily,
}: Pick<Settings, 'uiFontFamily' | 'clockFontFamily'>): void {
  useLayoutEffect(() => {
    const style = document.documentElement.style
    const originalUi = style.getPropertyValue('--font-ui')
    const originalClock = style.getPropertyValue('--font-clock')

    if (uiFontFamily) style.setProperty('--font-ui', fontFamilyStack(uiFontFamily, 'ui'))
    else style.removeProperty('--font-ui')

    if (clockFontFamily)
      style.setProperty('--font-clock', fontFamilyStack(clockFontFamily, 'clock'))
    else style.removeProperty('--font-clock')

    return () => {
      if (originalUi) style.setProperty('--font-ui', originalUi)
      else style.removeProperty('--font-ui')
      if (originalClock) style.setProperty('--font-clock', originalClock)
      else style.removeProperty('--font-clock')
    }
  }, [uiFontFamily, clockFontFamily])
}
