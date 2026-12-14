import { useMemo, useSyncExternalStore } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { getDataRepository } from '@/shared/services/data-repository'
import type { AppearanceSyncSnapshot } from '@/shared/services/appearance-sync'

const unavailable: AppearanceSyncSnapshot = { status: 'unavailable', error: null }
const noSubscription = () => () => undefined
const unavailableSnapshot = () => unavailable

export function SettingsSaveStatus({
  error,
  isSaving,
}: {
  readonly error: string | null
  readonly isSaving: boolean
}) {
  const sync = useMemo(() => {
    try {
      return getDataRepository().appearanceSync
    } catch {
      return undefined
    }
  }, [])
  const snapshot = useSyncExternalStore(
    sync?.subscribe ?? noSubscription,
    sync?.getSnapshot ?? unavailableSnapshot,
  )
  const message = error
    ? '请处理上方提示后重试'
    : isSaving
      ? '正在保存…'
      : snapshot.status === 'retrying'
        ? '已在本机保存，外观同步稍后重试'
        : snapshot.status === 'pending'
          ? '已在本机保存，等待同步外观'
          : snapshot.status === 'unavailable'
            ? '设置自动保存在本机'
            : '设置自动保存'
  return (
    <div className="settings-footer appearance-sync-status" role="status">
      {error || snapshot.status === 'retrying' ? (
        <CircleAlert size={14} aria-hidden="true" />
      ) : (
        <Check size={14} aria-hidden="true" />
      )}
      <span>{message}</span>
      {!error && !isSaving && snapshot.status === 'retrying' && (
        <button
          type="button"
          className="text-button"
          onClick={() => {
            void sync?.flush()
          }}
        >
          重试同步
        </button>
      )}
    </div>
  )
}
