import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
    size: 18,
    strokeWidth: 1.8,
    'aria-hidden': true as const,
  }
  if (code === 0) return isDay === false ? <Moon {...props} /> : <Sun {...props} />
  if (code === 1 || code === 2)
    return isDay === false ? <CloudMoon {...props} /> : <CloudSun {...props} />
  if (code === 45 || code === 48) return <CloudFog {...props} />
  if (code !== null && code !== undefined && [51, 53, 55, 56, 57].includes(code))
    return <CloudDrizzle {...props} />
  if (code !== null && code !== undefined && [61, 63, 65, 66, 67, 80, 81, 82].includes(code))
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
  const popoverId = useId()
  const triggerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [popoverOpen, setPopoverOpen] = useState(false)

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

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== undefined) {
      clearTimeout(closeTimer.current)
      closeTimer.current = undefined
    }
  }, [])

  const openPopover = useCallback(() => {
    cancelClose()
    setPopoverOpen(true)
  }, [cancelClose])

  const scheduleClose = useCallback(() => {
    cancelClose()
    closeTimer.current = setTimeout(() => {
      closeTimer.current = undefined
      setPopoverOpen(false)
    }, 120)
  }, [cancelClose])

  useEffect(() => cancelClose, [cancelClose])

  const measurePopover = useCallback(() => {
    const anchor = triggerRef.current
    const popover = popoverRef.current
    if (!anchor || !popover) return
    const rect = anchor.getBoundingClientRect()
    const popoverWidth = popover.offsetWidth || 272
    const popoverHeight = popover.offsetHeight || 96
    const margin = 10
    const preferBelow = settings.layoutMode === 'dashboard'
    const spaceAbove = rect.top - margin
    const spaceBelow = window.innerHeight - rect.bottom - margin
    const placement: 'above' | 'below' = preferBelow
      ? spaceBelow >= popoverHeight || spaceBelow >= spaceAbove
        ? 'below'
        : 'above'
      : spaceAbove >= popoverHeight || spaceAbove >= spaceBelow
        ? 'above'
        : 'below'
    const rawLeft = preferBelow
      ? rect.right - popoverWidth
      : rect.left + rect.width / 2 - popoverWidth / 2
    const left = Math.max(margin, Math.min(rawLeft, window.innerWidth - popoverWidth - margin))
    const top =
      placement === 'above'
        ? Math.max(margin, rect.top - popoverHeight - 8)
        : Math.min(window.innerHeight - popoverHeight - margin, rect.bottom + 8)
    popover.style.left = `${left}px`
    popover.style.top = `${top}px`
    popover.style.visibility = 'visible'
    popover.dataset.placement = placement
  }, [settings.layoutMode])

  useLayoutEffect(() => {
    if (!popoverOpen) return
    measurePopover()
    const frame = requestAnimationFrame(measurePopover)
    const onResize = () => measurePopover()
    const onScroll = () => setPopoverOpen(false)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopoverOpen(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setPopoverOpen(false)
      }
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [popoverOpen, measurePopover, data])

  const handleBlur = (event: React.FocusEvent) => {
    const next = event.relatedTarget
    if (
      next instanceof Node &&
      (triggerRef.current?.contains(next) || popoverRef.current?.contains(next))
    ) {
      return
    }
    scheduleClose()
  }

  return (
    <section className="weather-widget" aria-label="城市天气" aria-busy={weather.loading}>
      <div
        ref={triggerRef}
        className="weather-current"
        aria-live="polite"
        aria-describedby={popoverOpen ? popoverId : undefined}
        tabIndex={0}
        onMouseEnter={openPopover}
        onMouseLeave={scheduleClose}
        onFocus={openPopover}
        onBlur={handleBlur}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('button')) return
          setPopoverOpen((current) => !current)
        }}
      >
        <span className="weather-summary">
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
        </span>
        <button
          type="button"
          className={`weather-refresh${data ? ' is-compact' : ''}`}
          disabled={weather.loading || weather.cooling}
          onClick={(event) => {
            event.stopPropagation()
            weather.refresh()
          }}
          aria-label={weather.loading ? '正在刷新天气' : '刷新天气'}
          title={
            weather.cooling
              ? `下次可刷新：${time(weather.nextRequestAt)}`
              : weather.loading
                ? '正在获取天气…'
                : '刷新天气'
          }
        >
          <RotateCcw
            className={weather.loading ? 'weather-refresh-spin' : undefined}
            size={13}
            aria-hidden="true"
          />
          {!data && <span>{weather.loading ? '获取中…' : '获取天气'}</span>}
        </button>
      </div>

      {(weather.error || weather.cacheError) && (
        <p className={`weather-notice${weather.error ? ' is-error' : ''}`} role="status">
          {weather.error ? `${errors[weather.error]}。` : ''}
          {weather.cooling ? `下次可刷新：${time(weather.nextRequestAt)}。` : ''}
          {weather.cacheError ? '天气缓存暂时无法读取或保存；设置不受影响。' : ''}
        </p>
      )}

      {popoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="tooltip"
            className="weather-popover"
            style={{ visibility: 'hidden' }}
            onMouseEnter={openPopover}
            onMouseLeave={scheduleClose}
            onFocus={openPopover}
            onBlur={handleBlur}
          >
            <dl className="weather-meta-list">
              {data && (
                <>
                  <div className="weather-meta-row">
                    <dt>数据有效时间</dt>
                    <dd>
                      {weather.status === 'stale' ? '上次 · ' : ''}
                      {time(data.validAt)}
                    </dd>
                  </div>
                  <div className="weather-meta-row">
                    <dt>本机获取时间</dt>
                    <dd>
                      {time(data.fetchedAt)} ({data.timezone})
                    </dd>
                  </div>
                </>
              )}
              {weather.cooling && (
                <div className="weather-meta-row">
                  <dt>下次可刷新</dt>
                  <dd>{time(weather.nextRequestAt)}</dd>
                </div>
              )}
              <div className="weather-meta-row">
                <dt>数据来源</dt>
                <dd>
                  <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
                    Open-Meteo
                  </a>
                </dd>
              </div>
            </dl>
          </div>,
          document.body,
        )}
    </section>
  )
}
