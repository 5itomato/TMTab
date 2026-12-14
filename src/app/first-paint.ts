/** Application CSS must not join the render-blocking set before the static view paints. */
export function afterFirstContentfulPaint(task: () => void): () => void {
  let active = true
  let observer: PerformanceObserver | undefined
  const cleanup = () => {
    observer?.disconnect()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
  const run = () => {
    if (!active) return
    active = false
    cleanup()
    task()
  }
  const onVisibilityChange = () => {
    // Hidden documents may never paint; they still need working event handlers.
    if (document.hidden) run()
  }
  if (document.hidden || performance.getEntriesByName('first-contentful-paint').length) {
    run()
  } else {
    observer = new PerformanceObserver((records) => {
      if (records.getEntries().some((entry) => entry.name === 'first-contentful-paint')) run()
    })
    observer.observe({ type: 'paint', buffered: true })
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
  return () => {
    active = false
    cleanup()
  }
}
