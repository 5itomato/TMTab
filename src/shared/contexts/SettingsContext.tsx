import {
  createContext,
  useContext,
  useMemo,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { getSettingsFirstSnapshot, settingsResource, updateAppSettings } from '../services/app-data'
import type { Settings, SettingsUpdate } from '../types/settings'
import { useDocumentFonts } from '../hooks/useDocumentFonts'
import { useStartupReady } from '../hooks/useStartupReady'
import { getDataRepository } from '../services/data-repository'
import { scheduleWhenIdle } from '../services/deferred-task'

interface SettingsContextValue {
  readonly settings: Settings
  readonly isLoading: boolean
  readonly isSaving: boolean
  readonly error: string | null
  readonly updateSettings: (update: SettingsUpdate) => Promise<void>
  readonly retry: () => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

interface SettingsProviderProps {
  readonly children: ReactNode
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const snapshot = useSyncExternalStore(
    settingsResource.subscribe,
    settingsResource.getSnapshot,
    getSettingsFirstSnapshot,
  )
  useDocumentFonts(snapshot.value)
  useStartupReady(snapshot.value, snapshot.isLoading)
  useEffect(() => {
    void settingsResource.ensureLoaded()
  }, [])
  useEffect(() => {
    if (snapshot.isLoading || snapshot.error) return
    return scheduleWhenIdle(() => getDataRepository().appearanceSync.start())
  }, [snapshot.isLoading, snapshot.error])
  const value = useMemo(
    () => ({
      settings: snapshot.value,
      isLoading: snapshot.isLoading,
      isSaving: snapshot.isSaving,
      error: snapshot.error,
      updateSettings: updateAppSettings,
      retry: settingsResource.retry,
    }),
    [snapshot],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- Keep the public context hook alongside its provider.
export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider')
  }
  return context
}
