import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSettings } from './SettingsContext'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { ColorScheme, ColorSchemeUpdate, ResolvedTheme, ThemeMode } from '../types/theme'
import { applyColorSchemePatch } from '../services/color-scheme'
import { applyDocumentTheme } from '../services/document-theme'

interface ThemeContextValue {
  readonly theme: ThemeMode
  readonly resolved: ResolvedTheme
  readonly resolvedTheme: ResolvedTheme
  readonly colorScheme: ColorScheme
  readonly setTheme: (mode: ThemeMode) => Promise<void>
  readonly setColorScheme: (update: ColorSchemeUpdate) => Promise<void>
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

interface ThemeProviderProps {
  readonly children: ReactNode
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const { settings, updateSettings } = useSettings()
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  const previewSequence = useRef(0)
  const [previews, setPreviews] = useState<readonly { id: number; update: ColorSchemeUpdate }[]>([])
  const colorScheme = useMemo(
    () =>
      previews.reduce(
        (scheme, change) =>
          applyColorSchemePatch(
            scheme,
            typeof change.update === 'function' ? change.update(scheme) : change.update,
          ),
        settings.colorScheme,
      ),
    [previews, settings.colorScheme],
  )

  const resolved: ResolvedTheme = useMemo(() => {
    if (settings.theme === 'auto') {
      return prefersDark ? 'dark' : 'light'
    }
    return settings.theme
  }, [settings.theme, prefersDark])

  useLayoutEffect(() => {
    applyDocumentTheme(colorScheme, resolved, settings.themeStyle)
  }, [resolved, colorScheme, settings.themeStyle])

  const setTheme = useCallback(
    (mode: ThemeMode) => updateSettings({ theme: mode }),
    [updateSettings],
  )

  const setColorScheme = useCallback(
    async (update: ColorSchemeUpdate) => {
      const id = ++previewSequence.current
      setPreviews((current) => [...current, { id, update }])
      try {
        await updateSettings((current) => ({
          colorScheme: typeof update === 'function' ? update(current.colorScheme) : update,
        }))
      } finally {
        // A settled newer edit also supersedes older previews whose reads are still pending.
        setPreviews((current) => current.filter((preview) => preview.id > id))
      }
    },
    [updateSettings],
  )

  const value = useMemo(
    () => ({
      theme: settings.theme,
      resolved,
      resolvedTheme: resolved,
      colorScheme,
      setTheme,
      setColorScheme,
    }),
    [settings.theme, resolved, colorScheme, setTheme, setColorScheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- Keep the public context hook alongside its provider.
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
