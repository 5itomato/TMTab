import { LayoutGrid, PanelTop } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'

export function LayoutModeButton() {
  const { settings, updateSettings } = useSettings()
  const next = settings.layoutMode === 'dashboard' ? 'centered' : 'dashboard'
  const label = settings.layoutMode === 'dashboard' ? '切换为居中式布局' : '切换为控制台布局'

  return (
    <button
      type="button"
      className="settings-trigger layout-trigger"
      aria-label={label}
      title={label}
      onClick={() => {
        void updateSettings({ layoutMode: next }).catch(() => undefined)
      }}
    >
      <LayoutGrid
        className="layout-icon-centered"
        size={17}
        strokeWidth={1.65}
        aria-hidden="true"
      />
      <PanelTop className="layout-icon-dashboard" size={17} strokeWidth={1.65} aria-hidden="true" />
    </button>
  )
}
