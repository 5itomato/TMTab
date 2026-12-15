import { useSettings } from '@/shared/contexts/SettingsContext'
import { formatDate } from '@/shared/utils/date-format'
import type { DateFormat } from '@/shared/types/settings'

const DATE_FORMATS: readonly { id: DateFormat; label: string }[] = [
  { id: 'full', label: '月日与星期' },
  { id: 'short', label: '月日' },
  { id: 'iso', label: '年-月-日' },
]

export function ClockSettings() {
  const { settings, updateSettings } = useSettings()
  const today = new Date()
  return (
    <div className="control-stack">
      <fieldset className="setting-fieldset">
        <legend>时间格式</legend>
        <div className="segmented" role="group" aria-label="时间格式">
          {(['24h', '12h'] as const).map((format) => (
            <button
              key={format}
              type="button"
              aria-pressed={settings.clockFormat === format}
              onClick={() => {
                void updateSettings({ clockFormat: format }).catch(() => undefined)
              }}
            >
              {format === '24h' ? '24 小时制' : '12 小时制'}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="setting-fieldset">
        <legend>日期格式</legend>
        <div className="date-format-grid" role="radiogroup" aria-label="日期格式">
          {DATE_FORMATS.map(({ id, label }) => (
            <label key={id} className="choice-row date-format-option">
              <span>
                <span>{label}</span>
                <span className="choice-detail">{formatDate(today, id)}</span>
              </span>
              <input
                type="radio"
                name="date-format"
                value={id}
                checked={settings.dateFormat === id}
                onChange={() => {
                  void updateSettings({ dateFormat: id }).catch(() => undefined)
                }}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
