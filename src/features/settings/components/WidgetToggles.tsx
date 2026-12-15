import { WORKSPACE_WIDGETS } from '@/features/workspace/registry'
import { useSettings } from '@/shared/contexts/SettingsContext'

export function WidgetToggles({
  onConfigureWeather,
}: {
  readonly onConfigureWeather?: () => void
}) {
  const { settings, updateSettings } = useSettings()
  return (
    <div className="toggle-list">
      {WORKSPACE_WIDGETS.map(({ visibility: id, label }) => (
        <div key={id} className="toggle-row-group">
          <div className="toggle-row">
            <span id={`label-${id}`}>{label}</span>
            <button
              type="button"
              className="toggle"
              role="switch"
              aria-checked={settings[id]}
              aria-labelledby={`label-${id}`}
              onClick={() => {
                void updateSettings((current) => ({ [id]: !current[id] })).catch(() => undefined)
              }}
            >
              <span />
            </button>
          </div>
          {id === 'showWeather' && settings.showWeather && !settings.weather.enabled && (
            <div className="toggle-hint">
              <p className="field-hint" role="status">
                天气尚未启用，请先选择城市并开启
              </p>
              <button type="button" className="text-button" onClick={onConfigureWeather}>
                前往配置
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
