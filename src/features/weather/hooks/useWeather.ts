import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getStorageAdapter } from '@/shared/services/storage-adapter'
import { getWeatherService, WEATHER_CACHE_KEY, WEATHER_FRESH_MS } from '../services/weather-service'
import type { WeatherSettings, WeatherState } from '../types'

const subscribeVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}
const visible = () => document.visibilityState === 'visible'
const initial: WeatherState = {
  status: 'idle',
  data: null,
  error: null,
  nextRequestAt: 0,
  cacheError: false,
}
export function useWeather(settings: WeatherSettings) {
  const pageVisible = useSyncExternalStore(subscribeVisibility, visible, () => false)
  const serialized = JSON.stringify(settings)
  const [snapshot, setSnapshot] = useState({ key: serialized, state: initial, loading: false })
  const refresh = useRef<() => void>(() => undefined)
  useEffect(() => {
    if (!pageVisible) return
    const config = JSON.parse(serialized) as WeatherSettings
    const controller = new AbortController()
    let running = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let cooldown: ReturnType<typeof setTimeout> | undefined
    const run = async (force = false, cacheOnly = false) => {
      if (running || controller.signal.aborted) return
      running = true
      if (!cacheOnly) setSnapshot((previous) => ({ ...previous, loading: true }))
      try {
        const state = await getWeatherService().get(
          cacheOnly ? { ...config, updateMode: 'manual' } : config,
          { showWeather: true, pageVisible: true, force, signal: controller.signal },
        )
        if (controller.signal.aborted) return
        setSnapshot({ key: serialized, state, loading: false })
        clearTimeout(timer)
        clearTimeout(cooldown)
        // Errors wait a whole interval. Visibility changes first recheck shared cache/cooldown.
        const delay =
          state.error || !state.data
            ? WEATHER_FRESH_MS
            : Math.max(60000, state.data.fetchedAt + WEATHER_FRESH_MS - Date.now())
        timer = setTimeout(() => void run(), delay)
        if (state.nextRequestAt > Date.now())
          cooldown = setTimeout(
            () => setSnapshot((previous) => ({ ...previous })),
            Math.min(state.nextRequestAt - Date.now() + 50, 2147483647),
          )
      } catch {
        if (!controller.signal.aborted)
          setSnapshot({
            key: serialized,
            state: { ...initial, status: 'error', error: 'unavailable' },
            loading: false,
          })
      } finally {
        running = false
      }
    }
    refresh.current = () => {
      void run(true)
    }
    void run()
    const unsubscribe = getStorageAdapter().subscribe(WEATHER_CACHE_KEY, () => {
      void run(false, true)
    })
    return () => {
      controller.abort()
      clearTimeout(timer)
      clearTimeout(cooldown)
      unsubscribe()
      refresh.current = () => undefined
    }
  }, [serialized, pageVisible])
  const state = snapshot.key === serialized ? snapshot.state : initial
  return {
    ...state,
    loading: pageVisible && snapshot.loading,
    cooling: state.nextRequestAt > Date.now(),
    refresh: () => refresh.current(),
  }
}
