import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { SettingsProvider } from '@/shared/contexts/SettingsContext'
import { ThemeProvider } from '@/shared/contexts/ThemeContext'
import { settingsResource } from '@/shared/services/app-data'
import { cacheStartupSettings } from '@/shared/services/startup-appearance'
import { App } from './App'
import '@/styles/globals.css'
import '@/styles/quick-links.css'
import '@/styles/tokens.css'
import '@/styles/home.css'
import '@/styles/dashboard.css'
import '@/features/workspace/workspace.css'
import '@/styles/controls.css'
import '@/styles/animations.css'

export function startApp(container: HTMLElement) {
  // Subscribe before reading so another tab's changes cannot race initialization.
  // Hydrate the synchronous view immediately; effects reconcile the authoritative record.
  settingsResource.subscribe(() => {
    const snapshot = settingsResource.getSnapshot()
    if (!snapshot.isLoading && !snapshot.error) cacheStartupSettings(snapshot.value)
  })
  hydrateRoot(
    container,
    <StrictMode>
      <SettingsProvider>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </SettingsProvider>
    </StrictMode>,
  )
}
