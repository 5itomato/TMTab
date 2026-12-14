import { useEffect, useRef, useState } from 'react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { weatherSettingsPatch } from '../services/weather-model'
import { getWeatherService } from '../services/weather-service'
import type { WeatherCity, WeatherSettings as WeatherConfiguration } from '../types'
import './weather.css'

export function WeatherSettings() {
  const { settings, updateSettings, isSaving } = useSettings()
  const [query, setQuery] = useState('')
  const [cities, setCities] = useState<WeatherCity[]>([])
  const [searched, setSearched] = useState(false)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const search = useRef<AbortController | null>(null)
  const composing = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    const hide = () => {
      if (document.visibilityState !== 'visible') {
        search.current?.abort()
        setSearching(false)
      }
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      mounted.current = false
      search.current?.abort()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])
  const save = async (patch: Partial<WeatherConfiguration>) => {
    setSaveError(null)
    try {
      await updateSettings((current) => weatherSettingsPatch(current, patch))
    } catch (reason) {
      if (mounted.current)
        setSaveError(reason instanceof Error ? reason.message : '天气设置保存失败，请重试。')
    }
  }
  const lookup = async () => {
    if (composing.current || document.visibilityState !== 'visible') return
    search.current?.abort()
    const controller = new AbortController()
    search.current = controller
    setSearching(true)
    setError(null)
    setCities([])
    setSearched(false)
    try {
      const cities = await getWeatherService().searchCities(query, controller.signal)
      if (!controller.signal.aborted) {
        setCities(cities)
        setSearched(true)
      }
    } catch (reason) {
      if (!controller.signal.aborted)
        setError(reason instanceof Error ? reason.message : '城市查找失败。')
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }
  return (
    <div className="weather-settings">
      <p className="setting-hint">
        免费接口仅限个人／非商业用途。点击「查找城市」才向 Open-Meteo
        发送城市名。启用后，页面可见时发送所选城市中心坐标；服务也会收到 IP，服务器日志可能保留 90
        天。不读取 GPS、IP 定位、浏览历史、网站列表或网页搜索词。
        <a href="https://open-meteo.com/en/terms" target="_blank" rel="noopener noreferrer">
          服务条款与隐私
        </a>
      </p>
      <form
        className="weather-search"
        onSubmit={(event) => {
          event.preventDefault()
          void lookup()
        }}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={() => {
          composing.current = false
        }}
        onKeyDownCapture={(event) => {
          if (
            (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) &&
            ['Enter', 'Escape'].includes(event.key)
          ) {
            event.preventDefault()
            event.stopPropagation()
          }
        }}
      >
        <label htmlFor="weather-city-query">查找城市名称</label>
        <div className="weather-search-row">
          <input
            id="weather-city-query"
            className="field-input"
            value={query}
            maxLength={120}
            autoComplete="off"
            placeholder="输入城市名，例如 Berlin"
            onChange={(event) => {
              search.current?.abort()
              setSearching(false)
              setCities([])
              setSearched(false)
              setQuery(event.target.value)
            }}
          />
          <button
            type="submit"
            className="button button-secondary"
            disabled={searching || query.trim().length < 2}
          >
            查找城市
          </button>
        </div>
      </form>
      {searching && <p role="status">正在查找城市…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {searched && !cities.length && <p role="status">没有找到城市，请使用其他名称再试。</p>}
      {cities.length > 0 && (
        <ul className="weather-candidates" aria-label="城市候选">
          {cities.map((city) => (
            <li key={city.id}>
              <button
                type="button"
                className="button button-secondary"
                disabled={isSaving}
                onClick={() => {
                  void save({ city })
                }}
              >
                {city.name} · {city.admin1 || '行政区未提供'} · {city.country || '国家未提供'}
                {settings.weather.city?.id === city.id ? '（已选择）' : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="field-hint">
        已选城市：
        {settings.weather.city
          ? `${settings.weather.city.name} · ${settings.weather.city.admin1} · ${settings.weather.city.country}`
          : '尚未选择城市'}
        {settings.weather.city &&
          `（城市中心 ${settings.weather.city.latitude}, ${settings.weather.city.longitude}）`}
      </p>
      <div className="weather-preferences">
        <label>
          温度单位
          <select
            value={settings.weather.unit}
            disabled={isSaving}
            onChange={(event) => {
              void save({ unit: event.target.value as WeatherConfiguration['unit'] })
            }}
          >
            <option value="celsius">摄氏 °C</option>
            <option value="fahrenheit">华氏 °F</option>
          </select>
        </label>
        <label>
          天气更新方式
          <select
            value={settings.weather.updateMode}
            disabled={isSaving}
            onChange={(event) => {
              void save({ updateMode: event.target.value as WeatherConfiguration['updateMode'] })
            }}
          >
            <option value="hourly">每 60 分钟</option>
            <option value="manual">手动</option>
          </select>
        </label>
      </div>
      <p className="field-hint">
        {settings.weather.updateMode === 'manual'
          ? '手动模式只复用已有缓存，点击「获取天气」或「刷新」才请求。'
          : '仅在页面可见且天气显示时检查缓存，最多每 60 分钟自动获取。'}
        刷新有 60
        秒冷却；关闭后停止请求并保留城市配置。布局中的「天气」只控制显示，启用后才允许联网。
      </p>
      <button
        type="button"
        className="button button-primary"
        disabled={isSaving || (!settings.weather.enabled && !settings.weather.city)}
        onClick={() => {
          void save({ enabled: !settings.weather.enabled })
        }}
      >
        {settings.weather.enabled ? '关闭天气' : '启用天气'}
      </button>
      {saveError && (
        <p className="form-error" role="alert">
          {saveError}
        </p>
      )}
      <p className="weather-attribution">
        天气为模型数据，非实时气象站观测。数据：
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
        </a>
        ／
        <a href="https://www.dwd.de/" target="_blank" rel="noopener noreferrer">
          DWD ICON
        </a>
        ；城市：
        <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">
          GeoNames
        </a>
        。TMTab 提供中文摘要和格式化。
        <a href="https://open-meteo.com/en/licence" target="_blank" rel="noopener noreferrer">
          数据许可
        </a>{' '}
        ·{' '}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
        >
          CC BY 4.0
        </a>{' '}
        ·{' '}
        <a
          href="https://github.com/open-meteo/geocoding-api#data-license"
          target="_blank"
          rel="noopener noreferrer"
        >
          城市接口许可
        </a>
      </p>
    </div>
  )
}
