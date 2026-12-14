import { useState, useEffect } from 'react'

export function useClock(): Date {
  const [now, setNow] = useState(
    () =>
      new Date(
        typeof document === 'undefined'
          ? Date.now()
          : (document.documentElement.dataset.startupTime ?? Date.now()),
      ),
  )

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      setNow(new Date())
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20)
    }
    const resume = () => {
      if (document.visibilityState === 'visible') {
        clearTimeout(timer)
        tick()
      }
    }
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', resume)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('focus', resume)
    }
  }, [])

  return now
}
