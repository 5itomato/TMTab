import { renderToString } from 'react-dom/server'
import { App } from '../src/app/App'
import { SettingsProvider } from '../src/shared/contexts/SettingsContext'
import { ThemeProvider } from '../src/shared/contexts/ThemeContext'

// This renderer runs only in the build/dev server. React never generates the first
// document in the browser; hydration reuses this tree after the first paint.
export function renderStartup() {
  return renderToString(
    <SettingsProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </SettingsProvider>,
  )
}
