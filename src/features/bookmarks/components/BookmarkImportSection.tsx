import { lazy, Suspense, useEffect, useState } from 'react'
import { Bookmark, ShieldCheck } from 'lucide-react'
import {
  checkBookmarksPermission,
  requestBookmarksPermission,
  revokeBookmarksPermission,
  type BookmarksPermission,
} from '../services/bookmarks-api'
import './bookmark-import.css'

const BookmarkImportDialog = lazy(() =>
  import('./BookmarkImportDialog').then((module) => ({ default: module.BookmarkImportDialog })),
)

export function BookmarkImportSection() {
  const [permission, setPermission] = useState<BookmarksPermission | 'checking'>('checking')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void checkBookmarksPermission().then((value) => {
      if (active) setPermission(value)
    })
    return () => {
      active = false
    }
  }, [])

  const openImport = async () => {
    if (busy || permission === 'checking' || permission === 'unavailable') return
    setError(null)
    setNotice(null)
    if (permission === 'granted') {
      setOpen(true)
      return
    }
    setBusy(true)
    try {
      // Request directly from the click handler so Chrome can show its prompt.
      const granted = await requestBookmarksPermission()
      if (!granted) {
        setPermission('prompt')
        setError('未获得书签读取权限，浏览器书签未被读取，其他功能不受影响。')
        return
      }
      setPermission('granted')
      setOpen(true)
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const removed = await revokeBookmarksPermission()
      if (!removed) {
        setError('无法撤销书签权限，请在扩展管理页中操作。')
        return
      }
      setOpen(false)
      setPermission(await checkBookmarksPermission())
      setNotice('书签权限已撤销；已经导入的网站继续保留。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="settings-section bookmark-import-section" aria-busy={busy}>
      <h3>浏览器书签导入</h3>
      {permission === 'unavailable' ? (
        <p className="field-hint bookmark-import-notice">仅在 Chrome 扩展中可用。</p>
      ) : permission === 'granted' ? (
        <p className="field-hint bookmark-import-notice">
          仅读取书签创建快捷方式副本，不改动原书签。
        </p>
      ) : (
        <p className="field-hint bookmark-import-notice">
          授权后仅读取一次并创建副本，不改动原书签。
        </p>
      )}
      <div className="bookmark-import-actions">
        <button
          type="button"
          className="button button-secondary"
          disabled={permission === 'checking' || permission === 'unavailable' || busy}
          onClick={() => void openImport()}
        >
          <Bookmark size={16} aria-hidden="true" />
          从浏览器书签导入
        </button>
        {permission === 'granted' && (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => void revoke()}
          >
            撤销书签权限
          </button>
        )}
      </div>
      {error && (
        <p className="form-error bookmark-import-message" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="bookmark-import-message" role="status">
          <ShieldCheck size={15} aria-hidden="true" /> {notice}
        </p>
      )}
      {open && (
        <Suspense fallback={<p role="status">正在准备书签导入…</p>}>
          <BookmarkImportDialog onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </section>
  )
}
