import { afterFirstContentfulPaint } from './first-paint'
import { startStartupRecovery } from './startup-recovery'

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

// The complete HTML view is already usable. Load behavior after its first paint.
afterFirstContentfulPaint(() => {
  performance.mark(document.hidden ? 'tmt:hidden-start' : 'tmt:first-frame-painted')
  void import('./render-app')
    .then(({ startApp }) => {
      if (document.documentElement.dataset.composing === 'true') {
        document.addEventListener('compositionend', () => startApp(root), { once: true })
      } else startApp(root)
    })
    .catch(() => {
      startStartupRecovery()
    })
})
