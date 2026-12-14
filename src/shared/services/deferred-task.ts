/** Yield a paint opportunity without leaving background tabs waiting on a suspended RAF. */
export function scheduleAfterPaint(task: () => void): () => void {
  let active = true
  let frame: number | undefined
  let timer: ReturnType<typeof setTimeout>
  const run = () => {
    if (!active) return
    active = false
    clearTimeout(timer)
    if (frame !== undefined) cancelAnimationFrame(frame)
    task()
  }
  timer = setTimeout(run, document.hidden ? 0 : 100)
  if (!document.hidden && typeof requestAnimationFrame === 'function') {
    frame = requestAnimationFrame(() => {
      if (!active) return
      clearTimeout(timer)
      // RAF runs before paint; a following task gives the browser a chance to present it.
      timer = setTimeout(run, 0)
    })
  }
  return () => {
    active = false
    clearTimeout(timer)
    if (frame !== undefined) cancelAnimationFrame(frame)
  }
}

/** Optional work starts after paint, preferably while the main thread has spare time. */
export function scheduleWhenIdle(task: () => void, timeout = 300): () => void {
  let active = true
  let idle: number | undefined
  const cancelPaint = scheduleAfterPaint(() => {
    const run = () => {
      if (!active) return
      active = false
      task()
    }
    if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(run, { timeout })
    else run()
  })
  return () => {
    active = false
    cancelPaint()
    if (idle !== undefined) cancelIdleCallback(idle)
  }
}
