import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { ReleasePreview } from './useNumberPreview'
import './appearance-settings.css'

interface RangeControlProps {
  readonly label: string
  readonly displayLabel?: string
  readonly value: number
  readonly previewValue?: number
  readonly min: number
  readonly max: number
  readonly suffix: 'px' | '%'
  readonly stacked?: boolean
  readonly onPreview: (value: number) => ReleasePreview
  readonly onCommit: (value: number) => Promise<void>
}

const displayNumber = (value: number) => String(Math.round(value * 100) / 100)
const numericValue = (value: string) =>
  value.trim() && Number.isFinite(Number(value)) ? Number(value) : null

export function RangeControl({
  label,
  displayLabel = label,
  value,
  previewValue,
  min,
  max,
  suffix,
  stacked = false,
  onPreview,
  onCommit,
}: RangeControlProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const pending = useRef<number | null>(null)
  const releasePreview = useRef<ReleasePreview | null>(null)
  const revision = useRef(0)
  const saving = useRef(0)
  const mounted = useRef(true)
  const clamp = (number: number) => Math.max(min, Math.min(max, number))
  const inputValue = draft ?? displayNumber(previewValue ?? value)
  const sliderValue = clamp(numericValue(inputValue) ?? previewValue ?? value)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      pending.current = null
      releasePreview.current?.()
    }
  }, [])

  const edit = (raw: string) => {
    revision.current += 1
    setDraft(raw)
    const next = numericValue(raw)
    pending.current = next === null ? null : clamp(next)
    if (next === null) {
      releasePreview.current?.()
      releasePreview.current = null
    } else {
      releasePreview.current = onPreview(clamp(next))
    }
  }

  const commit = () => {
    const next = pending.current
    if (next === null) {
      setDraft(null)
      return
    }
    pending.current = null
    const current = revision.current
    const release = releasePreview.current
    const finish = () => {
      release?.()
      if (releasePreview.current === release) releasePreview.current = null
      if (mounted.current && revision.current === current) setDraft(null)
    }
    // A return to the saved value must still supersede a different write already in flight.
    if (next === value && saving.current === 0) {
      finish()
      return
    }
    saving.current += 1
    void onCommit(next)
      .catch(() => undefined)
      .finally(() => {
        saving.current -= 1
        finish()
      })
  }

  return (
    <div className={`appearance-range${stacked ? ' is-stacked' : ''}`}>
      <label className="appearance-range-label" htmlFor={id}>
        {displayLabel}
      </label>
      <span
        className="appearance-range-track"
        style={
          { '--range-progress': `${((sliderValue - min) / (max - min)) * 100}%` } as CSSProperties
        }
      >
        <span className="appearance-range-fill" aria-hidden="true" />
        <input
          id={id}
          className="appearance-range-slider"
          type="range"
          min={min}
          max={max}
          step={1}
          value={sliderValue}
          aria-label={label}
          aria-valuetext={`${displayNumber(sliderValue)}${suffix}`}
          onChange={(event) => edit(event.target.value)}
          onPointerUp={commit}
          onPointerCancel={commit}
          onKeyUp={commit}
          onKeyDown={(event) => {
            if (event.key === 'Escape') commit()
          }}
          onBlur={commit}
        />
      </span>
      <span className="appearance-number-control">
        <input
          type="number"
          min={min}
          max={max}
          step={1}
          value={inputValue}
          aria-label={`${label}数值`}
          onChange={(event) => edit(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
            if (event.key === 'Enter' || event.key === 'Escape') {
              if (event.key === 'Enter') event.preventDefault()
              commit()
            }
          }}
          onKeyUp={(event) => {
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) {
              commit()
            }
          }}
        />
        <span aria-hidden="true">{suffix}</span>
      </span>
    </div>
  )
}
