import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export type ReleasePreview = () => void

/** Each edit owns only its fields; settling an older save cannot clear another edit. */
export function useFieldPreview<Field extends string, Value = number>(
  onPreview: (values: Partial<Record<Field, Value>> | null) => void,
) {
  const entries = useRef(new Map<Field, { value: Value; owner: symbol }>())
  const active = useRef(true)
  const notify = useRef(onPreview)
  const [values, setValues] = useState<Partial<Record<Field, Value>> | null>(null)

  useLayoutEffect(() => {
    notify.current = onPreview
  }, [onPreview])

  useLayoutEffect(() => {
    active.current = true
    const currentEntries = entries.current
    return () => {
      active.current = false
      currentEntries.clear()
      notify.current(null)
    }
  }, [])

  const publish = useCallback(() => {
    if (!active.current) return
    const next: Partial<Record<Field, Value>> = {}
    for (const [field, entry] of entries.current) next[field] = entry.value
    const value = entries.current.size ? next : null
    setValues(value)
    notify.current(value)
  }, [])

  const preview = useCallback(
    (patch: Partial<Record<Field, Value>>): ReleasePreview => {
      const owner = Symbol('preview')
      for (const [field, value] of Object.entries(patch) as [Field, Value | undefined][]) {
        if (value !== undefined) entries.current.set(field, { value, owner })
      }
      publish()
      return () => {
        let changed = false
        for (const [field, entry] of entries.current) {
          if (entry.owner === owner) {
            entries.current.delete(field)
            changed = true
          }
        }
        if (changed) publish()
      }
    },
    [publish],
  )

  const clearPreviews = useCallback(() => {
    entries.current.clear()
    publish()
  }, [publish])

  return { values, preview, clearPreviews }
}
