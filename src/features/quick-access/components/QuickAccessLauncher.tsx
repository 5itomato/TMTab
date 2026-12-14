import { useEffect, useState, type ComponentType } from 'react'
import { Search } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { quickAccessKey } from '../services/quick-access-keys'
import './quick-access-trigger.css'

export interface QuickAccessContentProps {
  readonly onClose: () => void
}

/** Keep the keyboard entry point small; load the site picker only after an explicit request. */
export function QuickAccessLauncher() {
  const [open, setOpen] = useState(false)
  const [Content, setContent] = useState<ComponentType<QuickAccessContentProps> | null>(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      const action = quickAccessKey(event)
      if (action === 'open') {
        event.preventDefault()
        setOpen(true)
      } else if (action === 'search') {
        const search = document.querySelector<HTMLInputElement>('.search-input')
        if (search && search.getClientRects().length > 0) {
          event.preventDefault()
          search.focus()
        }
      }
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [])

  useEffect(() => {
    if (!open || Content || loadError) return
    let active = true
    void import('./QuickAccessContent').then(
      (module) => {
        if (active) setContent(() => module.default)
      },
      () => {
        if (active) setLoadError(true)
      },
    )
    return () => {
      active = false
    }
  }, [open, Content, loadError])

  return (
    <>
      <button
        type="button"
        className="settings-trigger quick-access-trigger"
        aria-label="查找网站"
        aria-keyshortcuts="Alt+K"
        title="查找网站 (Alt+K)"
        onClick={() => setOpen(true)}
      >
        <Search size={17} strokeWidth={1.6} aria-hidden="true" />
        <span>查找网站</span>
        <kbd aria-hidden="true">Alt K</kbd>
      </button>
      {open && (
        <Dialog
          open
          title="查找网站"
          className="quick-access-dialog"
          onClose={() => setOpen(false)}
        >
          {Content ? (
            <Content onClose={() => setOpen(false)} />
          ) : (
            <div className="dialog-content">
              {loadError ? (
                <div role="alert">
                  <p>网站列表暂时无法加载，请重新加载此页。</p>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => window.location.reload()}
                  >
                    重新加载此页
                  </button>
                </div>
              ) : (
                <p role="status">正在查找网站…</p>
              )}
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}
