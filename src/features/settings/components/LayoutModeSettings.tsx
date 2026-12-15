import { Check } from 'lucide-react'
import { LAYOUT_MODES } from '@/features/workspace/registry'
import type { LayoutMode } from '@/features/workspace/types'
import { useSettings } from '@/shared/contexts/SettingsContext'
import './layout-mode-settings.css'

function LayoutWireframe({ mode }: { readonly mode: LayoutMode }) {
  if (mode === 'centered') {
    return (
      <span className="layout-wireframe is-centered" aria-hidden="true">
        <span className="wf-stage">
          <span className="wf-clock" />
          <span className="wf-search">
            <i />
          </span>
          <span className="wf-icons">
            <i />
            <i />
            <i />
            <i />
          </span>
        </span>
      </span>
    )
  }
  return (
    <span className="layout-wireframe is-dashboard" aria-hidden="true">
      <span className="wf-topbar">
        <span className="wf-time-pill" />
        <span className="wf-search-pill">
          <i />
        </span>
        <span className="wf-stat-pill" />
      </span>
      <span className="wf-bento">
        <span className="wf-tile" />
        <span className="wf-tile" />
        <span className="wf-tile" />
        <span className="wf-group">
          <i />
          <i />
        </span>
        <span className="wf-group">
          <i />
          <i />
        </span>
      </span>
    </span>
  )
}

export function LayoutModeSettings() {
  const { settings, updateSettings } = useSettings()

  return (
    <div className="layout-mode-options" role="group" aria-label="布局模式">
      {LAYOUT_MODES.map(({ id, label, description }) => {
        const active = settings.layoutMode === id
        return (
          <button
            key={id}
            type="button"
            className="layout-mode-card"
            aria-pressed={active}
            onClick={() => {
              if (!active) void updateSettings({ layoutMode: id }).catch(() => undefined)
            }}
          >
            <LayoutWireframe mode={id} />
            <span className="layout-mode-meta">
              <span className="layout-mode-name">
                {label}
                {active && <Check size={14} aria-hidden="true" />}
              </span>
              <span className="layout-mode-desc">{description}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
