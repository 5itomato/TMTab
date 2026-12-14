import { asRecord } from '@/shared/utils/as-record'
import type { Settings, SettingsPatch } from '@/shared/types/settings'
import type { WeatherCity, WeatherData, WeatherSettings } from '../types'

const fail = (): never => {
  throw new Error('天气数据或配置格式无效。')
}
const number = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const text = (value: unknown, empty = false): value is string =>
  typeof value === 'string' &&
  value.length <= 120 &&
  (empty || value.trim().length > 0) &&
  [...value].every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
const exact = (value: Record<string, unknown>, keys: string[]) => {
  if (Object.keys(value).length !== keys.length || keys.some((key) => !(key in value))) fail()
}
export function validTimezone(value: unknown): value is string {
  if (!text(value)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}
export function validateWeatherCity(value: unknown): WeatherCity {
  const city = asRecord(value)
  exact(city, ['id', 'name', 'admin1', 'country', 'latitude', 'longitude', 'timezone'])
  if (
    !number(city.id, 1, Number.MAX_SAFE_INTEGER) ||
    !Number.isInteger(city.id) ||
    !text(city.name) ||
    !text(city.admin1, true) ||
    !text(city.country, true) ||
    !number(city.latitude, -90, 90) ||
    !number(city.longitude, -180, 180) ||
    !validTimezone(city.timezone)
  )
    fail()
  return { ...city } as unknown as WeatherCity
}
export function validateWeatherSettings(value: unknown): WeatherSettings {
  const source = asRecord(value)
  exact(source, ['enabled', 'city', 'unit', 'updateMode'])
  if (
    typeof source.enabled !== 'boolean' ||
    !['celsius', 'fahrenheit'].includes(String(source.unit)) ||
    !['manual', 'hourly'].includes(String(source.updateMode))
  )
    fail()
  const city = source.city === null ? null : validateWeatherCity(source.city)
  if (source.enabled && !city) fail()
  return {
    enabled: source.enabled as boolean,
    city,
    unit: source.unit as WeatherSettings['unit'],
    updateMode: source.updateMode as WeatherSettings['updateMode'],
  }
}
export function normalizeWeatherSettings(value: unknown): WeatherSettings {
  const source = asRecord(value)
  let city: WeatherCity | null = null
  try {
    city = validateWeatherCity(source.city)
  } catch {
    /* Invalid local data stays on disk. */
  }
  return {
    enabled: source.enabled === true && city !== null,
    city,
    unit: source.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius',
    updateMode: source.updateMode === 'manual' ? 'manual' : 'hourly',
  }
}
/** Used within the existing metadata transaction, so concurrent sibling edits survive. */
export function weatherSettingsPatch(
  current: Settings,
  patch: Partial<WeatherSettings>,
): SettingsPatch {
  return {
    weather: validateWeatherSettings({ ...current.weather, ...patch }),
    ...(patch.enabled === true ? { showWeather: true } : {}),
  }
}
export function weatherCacheKey(settings: WeatherSettings): string {
  const city = settings.city
  return JSON.stringify([
    'open-meteo',
    'icon_seamless',
    city?.id,
    city?.latitude,
    city?.longitude,
    settings.unit,
  ])
}
export function parseWeatherResponse(
  value: unknown,
  settings: WeatherSettings,
  now: number,
): WeatherData {
  const source = asRecord(value),
    current = asRecord(source.current),
    units = asRecord(source.current_units)
  const temperatureUnit = settings.unit === 'fahrenheit' ? '°F' : '°C'
  if (
    !settings.city ||
    !validTimezone(source.timezone) ||
    units.time !== 'unixtime' ||
    units.interval !== 'seconds' ||
    units.temperature_2m !== temperatureUnit ||
    units.apparent_temperature !== temperatureUnit ||
    units.weather_code !== 'wmo code' ||
    units.is_day !== '' ||
    !number(current.time, (now - 86400000) / 1000, (now + 3600000) / 1000) ||
    !number(current.interval, 1, 86400)
  )
    fail()
  const temperature = (value: unknown) => {
    if (value === null || value === undefined) return null
    if (
      !number(
        value,
        settings.unit === 'fahrenheit' ? -200 : -130,
        settings.unit === 'fahrenheit' ? 200 : 70,
      )
    )
      return fail()
    return value
  }
  if (
    current.weather_code != null &&
    (!number(current.weather_code, 0, 9999) || !Number.isInteger(current.weather_code))
  )
    fail()
  if (current.is_day != null && current.is_day !== 0 && current.is_day !== 1) fail()
  return {
    cityId: settings.city!.id,
    temperature: temperature(current.temperature_2m),
    apparentTemperature: temperature(current.apparent_temperature),
    code: current.weather_code == null ? null : (current.weather_code as number),
    isDay: current.is_day == null ? null : current.is_day === 1,
    timezone: source.timezone as string,
    validAt: (current.time as number) * 1000,
    fetchedAt: now,
  }
}
export function parseCityResults(value: unknown): WeatherCity[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail()
  const source = asRecord(value)
  if (source.results === undefined && !source.error) return []
  if (!Array.isArray(source.results) || source.results.length > 5) return fail()
  const cities: WeatherCity[] = []
  for (const item of source.results) {
    const candidate = asRecord(item)
    try {
      const city = validateWeatherCity({
        id: candidate.id,
        name: candidate.name,
        admin1: candidate.admin1 ?? '',
        country: candidate.country ?? '',
        latitude: candidate.latitude,
        longitude: candidate.longitude,
        timezone: candidate.timezone,
      })
      if (!cities.some(({ id }) => id === city.id)) cities.push(city)
    } catch {
      /* Invalid candidates are never selectable. */
    }
  }
  return cities
}
export function weatherDescription(code: number | null): string {
  if (code === 0) return '晴'
  if (code === 1) return '大部晴朗'
  if (code === 2) return '多云'
  if (code === 3) return '阴'
  if (code === 45 || code === 48) return '雾'
  if ([51, 53, 55, 56, 57].includes(code!)) return '毛毛雨'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code!)) return '雨'
  if ([71, 73, 75, 77, 85, 86].includes(code!)) return '雪'
  if ([95, 96, 99].includes(code!)) return '雷雨'
  return '天气状态未知'
}
