import type { CSSProperties } from 'react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { useBackgroundScene } from '../hooks/useBackgroundScene'
import type { BackgroundSettings } from '@/shared/types/settings'

export function BackgroundLayer({
  preview,
}: {
  readonly preview?: Partial<BackgroundSettings> | null
}) {
  const { settings } = useSettings()
  const background = { ...settings.background, ...preview }
  const { current, previous, error, retry } = useBackgroundScene(background)
  const style: CSSProperties = {
    background:
      background.mode === 'gradient'
        ? `linear-gradient(${background.gradientDirection}deg, ${background.gradientFrom}, ${background.gradientTo})`
        : background.mode === 'solid'
          ? background.solidColor
          : undefined,
    filter:
      background.blur || background.brightness !== 1
        ? `blur(${background.blur}px) brightness(${background.brightness})`
        : undefined,
    transform: background.blur ? 'scale(1.06)' : undefined,
  }

  return (
    <>
      <div className="scene" aria-hidden="true">
        <div className="scene-image" style={style}>
          {previous && (
            <div
              className="scene-photo-previous"
              style={{ backgroundImage: `url(${JSON.stringify(previous.url)})` }}
            />
          )}
          {current && (
            <img
              key={current.url}
              src={current.url}
              alt=""
              decoding="sync"
              fetchPriority="high"
              className={previous ? 'scene-photo-enter' : undefined}
            />
          )}
        </div>
        <div className="scene-scrim" />
      </div>
      {error && (
        <div className="background-warning" role="status">
          <span>{error}</span>
          <button type="button" onClick={retry}>
            重试
          </button>
        </div>
      )}
    </>
  )
}
