import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/shared/contexts/ThemeContext'

export function ThemeModeButton() {
  const { resolved, setTheme } = useTheme()
  return (
    <button
      type="button"
      className="settings-trigger mode-trigger"
      aria-label="切换明暗模式"
      title="切换明暗模式"
      onClick={() => {
        void setTheme(resolved === 'dark' ? 'light' : 'dark').catch(() => undefined)
      }}
    >
      <Moon className="mode-icon-light" size={18} strokeWidth={1.7} aria-hidden="true" />
      <Sun className="mode-icon-dark" size={18} strokeWidth={1.7} aria-hidden="true" />
    </button>
  )
}
