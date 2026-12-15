import { useState } from 'react'
import { Check } from 'lucide-react'
import { LAYOUT_MODES } from '@/features/workspace/registry'
import type { LayoutMode } from '@/features/workspace/types'
import { CENTERED_CARD_LIMITS } from '@/shared/constants/appearance'
import { DEFAULT_SETTINGS } from '@/shared/constants/defaults'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { RangeControl } from './RangeControl'
import { useNumberPreview } from './useNumberPreview'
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

export function LayoutModeSettings({
  onOpacityPreview,
}: {
  readonly onOpacityPreview: (opacity: number | null) => void
}) {
  const { settings, updateSettings } = useSettings()
  const [resetKey, setResetKey] = useState(0)
  const { values, preview, clearPreviews } = useNumberPreview<'opacity'>((next) => {
    onOpacityPreview(next?.opacity ?? null)
  })
  const defaultOpacity = DEFAULT_SETTINGS.centeredCardOpacity

  return (
    <div className="layout-mode-stack">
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
                clearPreviews()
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

      <div className="centered-material-panel">
        <div className="centered-material-header">
          <span className="centered-material-title">居中主卡片材质</span>
          {settings.layoutMode !== 'centered' && (
            <span className="centered-material-badge">居中布局生效</span>
          )}
        </div>
        <div className="centered-material-opacity">
          <RangeControl
            key={resetKey}
            label="居中主卡片背景不透明度"
            displayLabel="背景不透明度"
            value={settings.centeredCardOpacity * 100}
            previewValue={values?.opacity === undefined ? undefined : values.opacity * 100}
            min={CENTERED_CARD_LIMITS.opacity.min * 100}
            max={CENTERED_CARD_LIMITS.opacity.max * 100}
            suffix="%"
            stacked
            onPreview={(value) => preview({ opacity: value / 100 })}
            onCommit={(value) => updateSettings({ centeredCardOpacity: value / 100 })}
          />
          {Math.round(settings.centeredCardOpacity * 100) !== Math.round(defaultOpacity * 100) && (
            <button
              type="button"
              className="text-button centered-material-reset"
              onClick={() => {
                const release = preview({ opacity: defaultOpacity })
                setResetKey((key) => key + 1)
                void updateSettings({ centeredCardOpacity: defaultOpacity })
                  .catch(() => undefined)
                  .finally(release)
              }}
            >
              恢复推荐透明度（{Math.round(defaultOpacity * 100)}%）
            </button>
          )}
        </div>
        <div className="toggle-row centered-material-blur">
          <span id="label-centered-card-blur">
            <span className="centered-blur-name">毛玻璃效果</span>
            <span className="centered-blur-hint">关闭后移除背景模糊，保留透明度与细边框</span>
          </span>
          <button
            type="button"
            className="toggle"
            role="switch"
            aria-checked={settings.centeredCardBlur}
            aria-labelledby="label-centered-card-blur"
            onClick={() => {
              void updateSettings((current) => ({
                centeredCardBlur: !current.centeredCardBlur,
              })).catch(() => undefined)
            }}
          >
            <span />
          </button>
        </div>
      </div>
    </div>
  )
}
