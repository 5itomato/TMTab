import { asRecord } from '@/shared/utils/as-record'
import {
  getStorageAdapter,
  withWriteLock,
  type StorageAdapter,
} from '@/shared/services/storage-adapter'
import type { WeatherData, WeatherError, WeatherSettings, WeatherState } from '../types'
import {
  normalizeWeatherSettings,
  parseCityResults,
  parseWeatherResponse,
  validTimezone,
  weatherCacheKey,
} from './weather-model'

export const WEATHER_CACHE_KEY = 'tmt_weather_cache_v1'
const CITY_COOLDOWN_KEY = `${WEATHER_CACHE_KEY}:cities`
export const WEATHER_FRESH_MS = 60 * 60 * 1000
const MAX_AGE = 24 * WEATHER_FRESH_MS
const COOLDOWN = 60000
const MAX_JSON_BYTES = 64 * 1024
interface Cache {
  version: 1
  key: string
  data: WeatherData | null
  nextRequestAt: number
  nextAutomaticAt: number
  error: WeatherError | null
}
interface RequestOptions {
  showWeather: boolean
  pageVisible: boolean
  force?: boolean
  signal?: AbortSignal
}
interface Dependencies {
  adapter: StorageAdapter
  fetch?: typeof fetch
  now?: () => number
  timeoutMs?: number
}
class RequestError extends Error {
  readonly kind: WeatherError
  readonly retryAt: number
  constructor(kind: WeatherError, retryAt = 0) {
    super(kind)
    this.kind = kind
    this.retryAt = retryAt
  }
}
const aborted = () => new DOMException('请求已取消', 'AbortError')
const check = (signal?: AbortSignal) => {
  if (signal?.aborted) throw aborted()
}
function cacheFrom(value: unknown, now: number): Cache | null {
  const cache = asRecord(value)
  if (
    cache.version !== 1 ||
    typeof cache.key !== 'string' ||
    cache.key.length > 300 ||
    typeof cache.nextAutomaticAt !== 'number' ||
    !Number.isFinite(cache.nextAutomaticAt) ||
    cache.nextAutomaticAt > now + WEATHER_FRESH_MS ||
    typeof cache.nextRequestAt !== 'number' ||
    !Number.isFinite(cache.nextRequestAt) ||
    cache.nextRequestAt < 0 ||
    cache.nextRequestAt > now + 366 * MAX_AGE ||
    (cache.error !== null &&
      !['offline', 'timeout', 'unavailable', 'rate-limit'].includes(String(cache.error)))
  )
    return null
  let data: WeatherData | null = null
  const candidate = asRecord(cache.data)
  const finite = (key: string, min: number, max: number) =>
    typeof candidate[key] === 'number' &&
    Number.isFinite(candidate[key]) &&
    (candidate[key] as number) >= min &&
    (candidate[key] as number) <= max
  if (
    finite('fetchedAt', now - MAX_AGE, now + 60000) &&
    finite('validAt', now - MAX_AGE, (candidate.fetchedAt as number) + 3600000) &&
    finite('cityId', 1, Number.MAX_SAFE_INTEGER) &&
    validTimezone(candidate.timezone) &&
    ['temperature', 'apparentTemperature'].every(
      (key) => candidate[key] === null || finite(key, -200, 200),
    ) &&
    (candidate.code === null || finite('code', 0, 9999)) &&
    (candidate.isDay === null || typeof candidate.isDay === 'boolean')
  ) {
    data = {
      cityId: candidate.cityId as number,
      temperature: candidate.temperature as number | null,
      apparentTemperature: candidate.apparentTemperature as number | null,
      code: candidate.code as number | null,
      isDay: candidate.isDay as boolean | null,
      timezone: candidate.timezone as string,
      validAt: candidate.validAt as number,
      fetchedAt: candidate.fetchedAt as number,
    }
  }
  return {
    version: 1,
    key: cache.key,
    data,
    nextRequestAt: cache.nextRequestAt,
    nextAutomaticAt: cache.nextAutomaticAt,
    error: cache.error as WeatherError | null,
  }
}

/** One foreground request path, independently locked from user metadata. */
export function createWeatherService(dependencies: Dependencies) {
  const transport = dependencies.fetch ?? fetch
  const now = dependencies.now ?? Date.now
  let memory: Cache | null = null
  let memoryUnsaved = false
  let rateLimitUntil = 0
  let cityCooldown = 0
  async function request(url: URL, signal?: AbortSignal): Promise<unknown> {
    check(signal)
    const controller = new AbortController()
    let timedOut = false
    const onAbort = () => controller.abort()
    signal?.addEventListener('abort', onAbort, { once: true })
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, dependencies.timeoutMs ?? 8000)
    let stop: (() => void) | undefined
    const cancellation = new Promise<never>((_, reject) => {
      stop = () => reject(timedOut ? new RequestError('timeout') : aborted())
      controller.signal.addEventListener('abort', stop, { once: true })
    })
    try {
      return await Promise.race([
        cancellation,
        (async () => {
          const response = await transport(url.toString(), {
            mode: 'cors',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: controller.signal,
          })
          if (response.status === 429) {
            const header = response.headers.get('retry-after')
            const seconds = header?.trim() && /^\d+(?:\.\d+)?$/.test(header) ? Number(header) : NaN
            const retryAt = Number.isFinite(seconds)
              ? now() + seconds * 1000
              : Date.parse(header ?? '')
            throw new RequestError(
              'rate-limit',
              Number.isFinite(retryAt) ? Math.max(now() + COOLDOWN, retryAt) : now() + COOLDOWN,
            )
          }
          if (
            !response.ok ||
            !response.headers.get('content-type')?.toLowerCase().includes('application/json')
          )
            throw new RequestError('unavailable')
          if (Number(response.headers.get('content-length')) > MAX_JSON_BYTES || !response.body)
            throw new RequestError('unavailable')
          const reader = response.body.getReader()
          const cancel = () => {
            void reader.cancel().catch(() => undefined)
          }
          controller.signal.addEventListener('abort', cancel, { once: true })
          try {
            let length = 0,
              text = ''
            const decoder = new TextDecoder()
            while (true) {
              const { value, done } = await reader.read()
              if (done) break
              length += value.byteLength
              if (length > MAX_JSON_BYTES) {
                cancel()
                throw new RequestError('unavailable')
              }
              text += decoder.decode(value, { stream: true })
            }
            check(controller.signal)
            return JSON.parse(text + decoder.decode()) as unknown
          } finally {
            controller.signal.removeEventListener('abort', cancel)
            reader.releaseLock()
          }
        })(),
      ])
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', onAbort)
      if (stop) controller.signal.removeEventListener('abort', stop)
      controller.abort()
    }
  }
  const failure = (reason: unknown) =>
    reason instanceof RequestError
      ? reason
      : new RequestError(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'unavailable',
        )
  return {
    async searchCities(query: string, signal?: AbortSignal) {
      check(signal)
      const name = query.trim()
      if (name.length < 2) return []
      if (name.length > 120) throw new Error('城市名称最多 120 个字符。')
      return withWriteLock(async () => {
        check(signal)
        try {
          const saved = await dependencies.adapter.read<unknown>(CITY_COOLDOWN_KEY)
          if (
            typeof saved === 'number' &&
            Number.isFinite(saved) &&
            saved >= 0 &&
            saved <= now() + 366 * MAX_AGE
          )
            cityCooldown = Math.max(cityCooldown, saved)
        } catch {
          /* Disposable cooloff storage cannot block explicit city configuration. */
        }
        check(signal)
        if (now() < cityCooldown) throw new Error('城市查找暂时不可用，请稍后再试。')
        const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
        url.search = new URLSearchParams({
          name,
          count: '5',
          language: 'zh',
          format: 'json',
        }).toString()
        try {
          const result = await request(url, signal)
          check(signal)
          return parseCityResults(result)
        } catch (reason) {
          check(signal)
          const error = failure(reason)
          cityCooldown = Math.max(now() + COOLDOWN, error.retryAt)
          try {
            await dependencies.adapter.write(CITY_COOLDOWN_KEY, cityCooldown)
          } catch {
            /* Keep local cooloff if the cache is unavailable. */
          }
          check(signal)
          throw new Error(
            error.kind === 'timeout'
              ? '城市查找超时，请稍后重试。'
              : error.kind === 'rate-limit'
                ? '城市查找已限速，请稍后重试。'
                : '城市服务暂时不可用，请稍后重试。',
          )
        }
      }, 'tmt-tab:weather-cities:v1')
    },
    async get(input: WeatherSettings, options: RequestOptions): Promise<WeatherState> {
      check(options.signal)
      const settings = normalizeWeatherSettings(input)
      const empty: WeatherState = {
        status: 'idle',
        data: null,
        error: null,
        nextRequestAt: 0,
        cacheError: false,
      }
      if (!settings.enabled || !settings.city || !options.showWeather || !options.pageVisible)
        return empty
      const key = weatherCacheKey(settings)
      return withWriteLock(async () => {
        check(options.signal)
        let cacheError = false
        memory = cacheFrom(memory, now())
        if (!memory) memoryUnsaved = false
        if (memory?.error === 'rate-limit')
          rateLimitUntil = Math.max(rateLimitUntil, memory.nextRequestAt)
        try {
          const shared = cacheFrom(await dependencies.adapter.read(WEATHER_CACHE_KEY), now())
          if (shared?.error === 'rate-limit')
            rateLimitUntil = Math.max(rateLimitUntil, shared.nextRequestAt)
          // nextAutomaticAt is the completed attempt time plus a fixed hour. An older
          // readable record must not replace a newer local result whose write failed.
          // On a timestamp tie, only an unsaved local attempt takes priority.
          if (
            shared &&
            (!memory ||
              shared.nextAutomaticAt > memory.nextAutomaticAt ||
              (shared.nextAutomaticAt === memory.nextAutomaticAt && !memoryUnsaved))
          ) {
            memory = shared
            memoryUnsaved = false
          }
        } catch {
          cacheError = true
        }
        const matching = memory?.key === key
        const candidate = matching ? memory?.data : null
        const data =
          candidate?.cityId === settings.city!.id &&
          (settings.unit === 'fahrenheit' ||
            [candidate.temperature, candidate.apparentTemperature].every(
              (value) => value === null || (value >= -130 && value <= 70),
            ))
            ? candidate
            : null
        const rateLimited = rateLimitUntil > now()
        const nextRequestAt = Math.max(
          matching ? (memory?.nextRequestAt ?? 0) : 0,
          rateLimited ? rateLimitUntil : 0,
        )
        const previousError = rateLimited ? 'rate-limit' : matching ? (memory?.error ?? null) : null
        const state = (
          data: WeatherData | null,
          error: WeatherError | null,
          nextRequestAt: number,
        ): WeatherState => ({
          status: data
            ? error || now() - data.fetchedAt >= WEATHER_FRESH_MS
              ? 'stale'
              : 'ready'
            : error
              ? 'error'
              : 'idle',
          data,
          error,
          nextRequestAt,
          cacheError: cacheError || memoryUnsaved,
        })
        if (
          now() < nextRequestAt ||
          (!options.force &&
            (settings.updateMode === 'manual' ||
              (matching && now() < memory!.nextAutomaticAt) ||
              (data && now() - data.fetchedAt < WEATHER_FRESH_MS)))
        )
          return state(data, previousError, nextRequestAt)
        const url = new URL('https://api.open-meteo.com/v1/forecast')
        url.search = new URLSearchParams({
          latitude: String(settings.city!.latitude),
          longitude: String(settings.city!.longitude),
          current: 'temperature_2m,apparent_temperature,weather_code,is_day',
          models: 'icon_seamless',
          temperature_unit: settings.unit,
          timeformat: 'unixtime',
          timezone: 'auto',
        }).toString()
        let next: Cache
        try {
          const response = await request(url, options.signal)
          check(options.signal)
          next = {
            version: 1,
            key,
            data: parseWeatherResponse(response, settings, now()),
            error: null,
            nextRequestAt: now() + COOLDOWN,
            nextAutomaticAt: now() + WEATHER_FRESH_MS,
          }
        } catch (reason) {
          check(options.signal)
          const error = failure(reason)
          next = {
            version: 1,
            key,
            data,
            error: error.kind,
            nextRequestAt: Math.max(now() + COOLDOWN, error.retryAt),
            nextAutomaticAt: now() + WEATHER_FRESH_MS,
          }
        }
        check(options.signal)
        memory = next
        memoryUnsaved = true
        // A provider-wide 429 survives adoption of another key's newer shared result.
        if (next.error === 'rate-limit')
          rateLimitUntil = Math.max(rateLimitUntil, next.nextRequestAt)
        try {
          await dependencies.adapter.write(WEATHER_CACHE_KEY, next)
          memoryUnsaved = false
        } catch {
          cacheError = true
        }
        check(options.signal)
        return state(next.data, next.error, next.nextRequestAt)
      }, 'tmt-tab:weather:v1')
    },
  }
}
let service: ReturnType<typeof createWeatherService> | undefined
export function getWeatherService() {
  return (service ??= createWeatherService({ adapter: getStorageAdapter() }))
}
