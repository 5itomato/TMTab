import { useCallback, useMemo, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const mediaQuery = useMemo(
    () => (typeof window === 'undefined' ? undefined : window.matchMedia(query)),
    [query],
  )
  const subscribe = useCallback(
    (onChange: () => void) => {
      mediaQuery?.addEventListener('change', onChange)
      return () => mediaQuery?.removeEventListener('change', onChange)
    },
    [mediaQuery],
  )
  return useSyncExternalStore(
    subscribe,
    () => mediaQuery?.matches ?? false,
    () => mediaQuery?.matches ?? false,
  )
}
