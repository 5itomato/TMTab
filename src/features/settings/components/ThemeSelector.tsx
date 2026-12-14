import { Monitor, Moon, Sun } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'

const THEMES = [
  { id: 'light', label: '浅色', Icon: Sun },
  { id: 'dark', label: '深色', Icon: Moon },
  { id: 'auto', label: '跟随系统', Icon: Monitor },
] as const

export function ThemeSelector() {
  const { settings, updateSettings } = useSettings()
  return (
    <div className="segmented theme-options" role="group" aria-label="主题">
      {THEMES.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={settings.theme === id}
          onClick={() => {
            void updateSettings({ theme: id }).catch(() => undefined)
          }}
        >
          <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}
