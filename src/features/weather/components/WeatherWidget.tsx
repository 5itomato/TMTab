import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { useWeather } from '../hooks/useWeather'
import { weatherDescription } from '../services/weather-model'
import './weather.css'

const errors = {
  offline: '当前离线',
  timeout: '天气请求超时',
  unavailable: '天气服务暂时不可用',
  'rate-limit': '天气服务已限速',
}

function WeatherIcon({
  code,
  isDay,
}: {
  readonly code: number | null | undefined
  readonly isDay: boolean | null | undefined
}) {
  const props = {
    className: 'weather-icon',
    size: 20,
    strokeWidth: 1.8,
    'aria-hidden': true as const,
  }
  if (code === 0) return isDay === false ? <Moon {...props} /> : <Sun {...props} />
  if (code === 1 || code === 2)
    return isDay === false ? <CloudMoon {...props} /> : <CloudSun {...props} />
  if (code === 45 || code === 48) return <CloudFog {...props} />
  if (code !== null && code !== undefined && [51, 53, 55, 56, 57].includes(code))
    return <CloudDrizzle {...props} />
  if (
    code !== null &&
    code !== undefined &&
    [61, 63, 65, 66, 67, 80, 81, 82].includes(code)
  )
    return <CloudRain {...props} />
  if (code !== null && code !== undefined && [71, 73, 75, 77, 85, 86].includes(code))
    return <CloudSnow {...props} />
  if (code !== null && code !== undefined && [95, 96, 99].includes(code))
    return <CloudLightning {...props} />
  return <Cloud {...props} />
}

export function WeatherWidget() {
  const { settings } = useSettings()
  const weather = useWeather(settings.weather)
  const { data } = weather
  const unit = settings.weather.unit === 'fahrenheit' ? '°F' : '°C'
  const temperature = (value: number | null) =>
    value === null ? '暂无温度' : `${Math.round(value)}${unit}`
  const time = (value: number) =>
    new Date(value).toLocaleString('zh-CN', {
      timeZone: data?.timezone ?? settings.weather.city?.timezone,
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  return (
    <section className="weather-widget" aria-label="城市天气" aria-busy={weather.loading}>
      <div className="weather-content" aria-live="polite">
        <div className="weather-current">
          <WeatherIcon code={data?.code} isDay={data?.isDay} />
          {data && <strong className="weather-temp">{temperature(data.temperature)}</strong>}
          <span className="weather-condition">
            {data
              ? weatherDescription(data.code)
              : weather.loading
                ? '正在获取天气…'
                : weather.error
                  ? errors[weather.error]
                  : '尚未获取天气'}
          </span>
          {settings.weather.city?.name && (
            <span className="weather-city">{settings.weather.city.name}</span>
          )}
          {data && (
            <span className="weather-feels">体感 {temperature(data.apparentTemperature)}</span>
          )}
        </div>
        {data && (
          <p className="weather-times">
            {weather.status === 'stale' ? '上次数据 · ' : ''}数据有效时间 {time(data.validAt)} ·
            本机获取时间 {time(data.fetchedAt)}（{data.timezone}）
          </p>
        )}
      </div>
      <div className="weather-controls">
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          天气数据：Open-Meteo
        </a>
        <button
          type="button"
          className="weather-refresh"
          disabled={weather.loading || weather.cooling}
          onClick={weather.refresh}
          aria-label="刷新天气"
        >
          <RotateCcw
            className={weather.loading ? 'weather-refresh-spin' : undefined}
            size={13}
            aria-hidden="true"
          />
          <span>{weather.loading ? '正在获取…' : data ? '刷新' : '获取天气'}</span>
        </button>
      </div>
      {(weather.error || weather.cooling || weather.cacheError) && (
        <p
          className={`weather-notice${weather.error ? ' is-error' : ''}`}
          role="status"
        >
          {weather.error ? `${errors[weather.error]}。` : ''}
          {weather.cooling ? `下次可刷新：${time(weather.nextRequestAt)}。` : ''}
          {weather.cacheError ? '天气缓存暂时无法读取或保存；设置不受影响。' : ''}
        </p>
      )}
    </section>
  )
}
