import { useClock } from '../hooks/useClock'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { formatDate } from '@/shared/utils/date-format'

export function DateDisplay() {
  const now = useClock()
  const { settings } = useSettings()
  return (
    <p className="date-display" hidden={!settings.showDate}>
      <time dateTime={formatDate(now, 'iso')}>{formatDate(now, settings.dateFormat)}</time>
    </p>
  )
}
