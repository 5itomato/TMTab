import { useClock } from '../hooks/useClock'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { formatTime } from '@/shared/utils/date-format'

export function Clock() {
  const now = useClock()
  const { settings } = useSettings()
  return (
    <div className="clock" hidden={!settings.showClock}>
      <time dateTime={now.toISOString()}>{formatTime(now, settings.clockFormat)}</time>
      <span className="clock-period" hidden={settings.clockFormat !== '12h'}>
        {now.getHours() < 12 ? '上午' : '下午'}
      </span>
    </div>
  )
}
