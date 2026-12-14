export interface WeatherCity {
  readonly id: number
  readonly name: string
  readonly admin1: string
  readonly country: string
  readonly latitude: number
  readonly longitude: number
  readonly timezone: string
}
export interface WeatherSettings {
  readonly enabled: boolean
  readonly city: WeatherCity | null
  readonly unit: 'celsius' | 'fahrenheit'
  readonly updateMode: 'manual' | 'hourly'
}
export interface WeatherData {
  readonly cityId: number
  readonly temperature: number | null
  readonly apparentTemperature: number | null
  readonly code: number | null
  readonly isDay: boolean | null
  readonly timezone: string
  readonly validAt: number
  readonly fetchedAt: number
}
export type WeatherError = 'offline' | 'timeout' | 'unavailable' | 'rate-limit'
export interface WeatherState {
  readonly status: 'idle' | 'ready' | 'stale' | 'error'
  readonly data: WeatherData | null
  readonly error: WeatherError | null
  readonly nextRequestAt: number
  readonly cacheError: boolean
}
