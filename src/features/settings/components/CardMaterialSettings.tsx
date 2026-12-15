import { useState } from 'react'
import { CENTERED_CARD_LIMITS } from '@/shared/constants/appearance'
import { DEFAULT_SETTINGS } from '@/shared/constants/defaults'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { RangeControl } from './RangeControl'
import { useNumberPreview } from './useNumberPreview'

export function CardMaterialSettings({
  onOpacityPreview,
}: {
  readonly onOpacityPreview: (opacity: number | null) => void
}) {
  const { settings, updateSettings } = useSettings()
  const [resetKey, setResetKey] = useState(0)
  const { values, preview } = useNumberPreview<'opacity'>((next) => {
    onOpacityPreview(next?.opacity ?? null)
  })
  const defaultOpacity = DEFAULT_SETTINGS.centeredCardOpacity
  const isDefault =
    Math.round(settings.centeredCardOpacity * 100) === Math.round(defaultOpacity * 100)

  return (
    <div className="control-stack">
      <div className="card-material-opacity">
        <RangeControl
          key={resetKey}
          label="卡片背景透明度"
          displayLabel="背景透明度"
          value={settings.centeredCardOpacity * 100}
          previewValue={values?.opacity === undefined ? undefined : values.opacity * 100}
          min={CENTERED_CARD_LIMITS.opacity.min * 100}
          max={CENTERED_CARD_LIMITS.opacity.max * 100}
          suffix="%"
          stacked
          onPreview={(value) => preview({ opacity: value / 100 })}
          onCommit={(value) => updateSettings({ centeredCardOpacity: value / 100 })}
        />
        <div className="card-material-meta">
          <p className="setting-hint">同时作用于两种布局的卡片表面</p>
          {!isDefault && (
            <button
              type="button"
              className="text-button card-material-reset"
              onClick={() => {
                const release = preview({ opacity: defaultOpacity })
                setResetKey((key) => key + 1)
                void updateSettings({ centeredCardOpacity: defaultOpacity })
                  .catch(() => undefined)
                  .finally(release)
              }}
            >
              恢复默认（{Math.round(defaultOpacity * 100)}%）
            </button>
          )}
        </div>
      </div>
      <div className="toggle-row card-material-blur">
        <span id="label-card-blur">毛玻璃效果</span>
        <button
          type="button"
          className="toggle"
          role="switch"
          aria-checked={settings.centeredCardBlur}
          aria-labelledby="label-card-blur"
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
  )
}
