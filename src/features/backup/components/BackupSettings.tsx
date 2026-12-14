import { WORKSPACE_WIDGETS } from '@/features/workspace/registry'
import { captureLayout } from '@/features/workspace/model'
import type { LayoutSnapshot } from '@/features/workspace/types'
import { useEffect, useRef, useState } from 'react'
import { Download, FileJson, Upload } from 'lucide-react'
import { parseBackup, type ParsedBackup } from '../services/backup-model'
import { createBackupService } from '../services/backup-service'
import { getEngine } from '@/features/search/constants'
import { getCustomSearchHostname } from '@/features/search/services/custom-search-engines'
import './backup-settings.css'

type Activity = 'idle' | 'reading' | 'exporting' | 'restoring'

function layoutSizes(snapshot: LayoutSnapshot): string {
  return `时间 ${snapshot.layout.clock.size}px / ${Math.round(snapshot.layout.clock.opacity * 100)}%，日期 ${snapshot.layout.date.size}px / ${Math.round(snapshot.layout.date.opacity * 100)}%，天气 ${snapshot.layout.weather.size}px / ${Math.round(snapshot.layout.weather.opacity * 100)}%，搜索框 ${snapshot.search.width}×${snapshot.search.height}px / ${Math.round(snapshot.search.opacity * 100)}%，网站区 ${snapshot.layout.linksWidth}px、外框 ${snapshot.shortcuts.size}px / ${Math.round(snapshot.shortcuts.opacity * 100)}%。`
}
function layoutOrder(snapshot: LayoutSnapshot): string {
  return snapshot.layout.order
    .map((id) => {
      const widget = WORKSPACE_WIDGETS.find((widget) => widget.id === id)!
      return `${widget.label}（${snapshot.layout.zones[id] === 'hero' ? '风景区' : '工作区'}${snapshot[widget.visibility] ? '' : '、隐藏'}）`
    })
    .join('、')
}

export function BackupSettings({
  onRestoringChange,
}: {
  readonly onRestoringChange: (restoring: boolean) => void
}) {
  const [activity, setActivity] = useState<Activity>('idle')
  const [selection, setSelection] = useState<{ name: string; backup: ParsedBackup } | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const active = useRef(false)
  const operation = useRef(0)
  const phase = useRef<Activity>('idle')
  const downloads = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    active.current = true
    const pendingDownloads = downloads.current
    return () => {
      active.current = false
      operation.current += 1
      for (const [url, timeout] of pendingDownloads) {
        clearTimeout(timeout)
        URL.revokeObjectURL(url)
      }
      pendingDownloads.clear()
    }
  }, [])

  const start = (next: Activity) => {
    phase.current = next
    setActivity(next)
    setError(null)
    setNotice(null)
    return ++operation.current
  }
  const isCurrent = (request: number) => active.current && request === operation.current
  const finish = (request: number) => {
    if (!isCurrent(request)) return
    phase.current = 'idle'
    setActivity('idle')
  }

  const exportFile = async () => {
    if (phase.current !== 'idle') return
    const request = start('exporting')
    try {
      const backup = await createBackupService().exportBackup()
      if (!isCurrent(request)) return
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: 'application/json' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = `tmt-tab-backup-${backup.createdAt.replace(/[:.]/g, '-')}.json`
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
        const timeout = setTimeout(() => {
          URL.revokeObjectURL(url)
          downloads.current.delete(url)
        }, 1_000)
        downloads.current.set(url, timeout)
      }
      setNotice('备份已生成，下载已开始。')
    } catch (reason) {
      if (isCurrent(request))
        setError(reason instanceof Error ? reason.message : '备份导出失败，请重试。')
    } finally {
      finish(request)
    }
  }

  const readFile = async (file: File) => {
    if (phase.current === 'restoring' || phase.current === 'exporting') return
    const request = start('reading')
    setSelection(null)
    setConfirmed(false)
    try {
      const backup = await parseBackup(file)
      if (isCurrent(request)) setSelection({ name: file.name, backup })
    } catch (reason) {
      if (isCurrent(request))
        setError(
          reason instanceof Error ? reason.message : '无法读取这份备份，请选择有效的 JSON 文件。',
        )
    } finally {
      finish(request)
    }
  }

  const restore = async () => {
    if (!selection || !confirmed || phase.current !== 'idle') return
    const request = start('restoring')
    onRestoringChange(true)
    try {
      await createBackupService().importBackup(selection.backup)
      if (isCurrent(request)) {
        setSelection(null)
        setConfirmed(false)
        setNotice('备份已恢复，所有已打开的 TMTab 页面会自动更新。')
      }
    } catch (reason) {
      if (isCurrent(request))
        setError(reason instanceof Error ? reason.message : '恢复失败，原有数据未被替换，请重试。')
    } finally {
      onRestoringChange(false)
      finish(request)
    }
  }

  const busy = activity !== 'idle'
  const restoredEngine =
    selection &&
    getEngine(selection.backup.settings.searchEngine, selection.backup.settings.customSearchEngines)
  return (
    <section className="settings-section backup-settings" aria-busy={busy}>
      <h3>备份与恢复</h3>
      <p className="field-hint">
        导出 JSON 可完整保存快捷方式、文件夹、字体、主题、样式和本机图片。
      </p>
      <p className="field-hint">
        更新时将新版覆盖到原目录，再在扩展管理页点击刷新。卸载扩展或更换目录前请先导出；重新安装后，选择备份文件即可恢复。
      </p>
      <div className="backup-actions">
        <button
          type="button"
          className="button button-primary"
          disabled={busy}
          onClick={() => void exportFile()}
        >
          <Download size={16} aria-hidden="true" />
          {activity === 'exporting' ? '正在导出…' : '导出备份'}
        </button>
        <button
          ref={chooseButton}
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload size={16} aria-hidden="true" /> 选择备份文件
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="选择 JSON 备份"
        hidden
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void readFile(file)
        }}
      />
      <p className="field-hint">支持 TMTab JSON 备份，文件最大 50 MiB。文件选好后可先检查内容。</p>

      {selection && (
        <section className="backup-preview" aria-label="备份预览">
          <h4>
            <FileJson size={18} aria-hidden="true" /> 待恢复的备份
          </h4>
          <p className="backup-file-name">{selection.name}</p>
          <p className="field-hint">
            创建于 {new Date(selection.backup.summary.createdAt).toLocaleString('zh-CN')}
          </p>
          <dl className="backup-counts">
            <div>
              <dt>网站</dt>
              <dd>{selection.backup.summary.links}</dd>
            </div>
            <div>
              <dt>文件夹</dt>
              <dd>{selection.backup.summary.folders}</dd>
            </div>
            <div>
              <dt>图片</dt>
              <dd>{selection.backup.summary.images}</dd>
            </div>
            <div>
              <dt>自定义引擎</dt>
              <dd>{selection.backup.settings.customSearchEngines.length}</dd>
            </div>
          </dl>
          <div className="backup-layout-preview">
            <p className="field-hint">
              备份中的布局方案：{selection.backup.settings.savedLayouts.length} 个；所选方案：
              {selection.backup.settings.savedLayouts.find(
                ({ id }) => id === selection.backup.settings.selectedLayoutId,
              )?.name ?? '未选择'}
              。
            </p>
            <p className="field-hint">
              尺寸与透明度：{layoutSizes(captureLayout(selection.backup.settings))}
            </p>
            <p className="field-hint">
              当前组件顺序：
              {selection.backup.settings.workspaceLayout.order
                .map((id) => {
                  const widget = WORKSPACE_WIDGETS.find((widget) => widget.id === id)!
                  const layout = selection.backup.settings.workspaceLayout
                  return `${widget.label}（${layout.zones[id] === 'hero' ? '风景区' : '工作区'}${selection.backup.settings[widget.visibility] ? '' : '、隐藏'}）`
                })
                .join('、')}
              。
            </p>
            {selection.backup.settings.savedLayouts.length > 0 && (
              <details className="field-hint" style={{ overflowWrap: 'anywhere' }}>
                <summary>保存的方案详情</summary>
                <ul>
                  {selection.backup.settings.savedLayouts.map((profile) => (
                    <li key={profile.id}>
                      <strong>{profile.name}</strong>
                      <p>{layoutOrder(profile)}。</p>
                      <p>{layoutSizes(profile)}</p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          {restoredEngine && (
            <p
              className="field-hint backup-search-destination"
              style={{ overflowWrap: 'anywhere' }}
            >
              恢复后的默认搜索引擎：{restoredEngine.name}（
              {getCustomSearchHostname(restoredEngine.urlTemplate)}）。搜索时会打开这个网站。
            </p>
          )}
          <p className="field-hint">
            天气恢复后保持关闭，需要重新启用。已选城市、单位和更新方式会恢复；不包含天气缓存。
          </p>
          <p className="field-hint">
            恢复会替换当前本机数据，也会更新其他已打开的标签页。建议先导出当前备份。
          </p>
          <label className="backup-confirmation">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>我了解这会替换当前的设置、网站和图片</span>
          </label>
          <div className="backup-actions">
            <button
              type="button"
              className="button button-primary"
              disabled={busy || !confirmed}
              onClick={() => void restore()}
            >
              {activity === 'restoring' ? '正在恢复…' : '恢复这份备份'}
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => {
                setSelection(null)
                setConfirmed(false)
                setError(null)
                chooseButton.current?.focus()
              }}
            >
              取消
            </button>
          </div>
        </section>
      )}
      {(activity === 'reading' || activity === 'restoring') && (
        <p role="status" className="field-hint">
          {activity === 'reading'
            ? '正在检查备份与图片，当前数据保持不变…'
            : '正在恢复备份，请稍候…'}
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="backup-notice">
          {notice}
        </p>
      )}
    </section>
  )
}
