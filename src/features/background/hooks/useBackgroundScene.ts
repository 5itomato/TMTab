import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { BackgroundSettings } from '@/shared/types/settings'
import { DEFAULT_SETTINGS } from '@/shared/constants/defaults'
import { useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { toError } from '@/shared/services/storage-adapter'
import { getStartupBackground } from '@/shared/services/startup-images'
import { getFirstFrame } from '@/shared/services/first-frame'
import { loadBackgroundImage, type LoadedBackgroundImage } from '../services/background-image'

export const BACKGROUND_TRANSITION_MS = 240

interface SceneState {
  readonly selection: string | null
  readonly frames: readonly LoadedBackgroundImage[]
  readonly error: string | null
}

function backgroundSelection({ mode, builtinId, assetId }: BackgroundSettings): string | null {
  return mode === 'builtin'
    ? `builtin:${builtinId}`
    : mode === 'image'
      ? `asset:${assetId ?? ''}`
      : null
}

export function useBackgroundScene(background: BackgroundSettings) {
  const selection = backgroundSelection(background)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<SceneState>(() => {
    const firstFrame = getFirstFrame()
    const url =
      firstFrame &&
      Object.hasOwn(firstFrame, 'backgroundUrl') &&
      backgroundSelection((firstFrame.settings ?? DEFAULT_SETTINGS).background) === selection
        ? firstFrame.backgroundUrl
        : getStartupBackground(background)
    return { selection, frames: url ? [{ url, release() {} }] : [], error: null }
  })
  const leases = useRef(new Set<LoadedBackgroundImage>())
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const publish = (image: LoadedBackgroundImage, error: string | null) => {
      if (!active) {
        image.release()
        return
      }
      leases.current.add(image)
      setState((previous) => {
        const old = previous.frames.at(-1)
        return {
          selection,
          frames: old && old.url !== image.url ? [old, image] : [image],
          error,
        }
      })
    }
    const load = async () => {
      if (!active) return
      if (!selection) {
        setState({ selection: null, frames: [], error: null })
        return
      }
      const kind = selection.startsWith('builtin:') ? 'builtin' : 'asset'
      const id = selection.slice(selection.indexOf(':') + 1)
      try {
        publish(await loadBackgroundImage({ kind, id }, controller.signal), null)
      } catch (reason) {
        if (!active) return
        const error = toError(reason, '背景图片暂时无法显示，请重试或更换背景。').message
        setState((previous) => ({ ...previous, selection, error }))
        if (selection === 'builtin:mist') return
        try {
          publish(
            await loadBackgroundImage({ kind: 'builtin', id: 'mist' }, controller.signal),
            error,
          )
        } catch {
          // Keep the last decoded scene (or the theme surface) if even the local fallback fails.
        }
      }
    }
    // The first frame already has a stable source. Keep validation cancellable, and
    // begin uncached loads immediately instead of waiting for an idle callback.
    void Promise.resolve().then(load)
    return () => {
      active = false
      controller.abort()
    }
  }, [selection, attempt])

  useEffect(() => {
    if (state.frames.length < 2) return
    const frames = state.frames
    const timer = setTimeout(
      () => {
        setState((current) =>
          current.frames === frames ? { ...current, frames: [frames[1]] } : current,
        )
      },
      reducedMotion ? 0 : BACKGROUND_TRANSITION_MS,
    )
    return () => clearTimeout(timer)
  }, [state.frames, reducedMotion])

  useLayoutEffect(() => {
    for (const image of leases.current) {
      if (!state.frames.includes(image)) {
        image.release()
        leases.current.delete(image)
      }
    }
  }, [state.frames])

  useEffect(() => {
    const images = leases.current
    return () => {
      images.forEach((image) => image.release())
      images.clear()
    }
  }, [])

  const retry = useCallback(() => {
    setState((current) => ({ ...current, error: null }))
    setAttempt((current) => current + 1)
  }, [])

  return {
    current: selection ? state.frames.at(-1) : undefined,
    previous: selection && state.frames.length > 1 ? state.frames[0] : undefined,
    error: state.selection === selection ? state.error : null,
    retry,
  }
}
