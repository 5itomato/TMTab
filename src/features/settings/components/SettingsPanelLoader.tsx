import { useEffect, useState } from 'react'
import { Dialog } from '@/shared/components/Dialog'
import { getLoadedSettingsPanel, loadSettingsPanel } from '../services/load-settings-panel'
import type { SettingsPanelProps } from './SettingsPanel'

export function SettingsPanelLoader(props: SettingsPanelProps) {
  const [state, setState] = useState(() => ({
    Panel: getLoadedSettingsPanel(),
    failed: false,
  }))

  useEffect(() => {
    let active = true
    void loadSettingsPanel().then(
      ({ SettingsPanel }) => {
        if (active) setState({ Panel: SettingsPanel, failed: false })
      },
      () => {
        if (active) setState({ Panel: undefined, failed: true })
      },
    )
    return () => {
      active = false
    }
  }, [])

  if (state.Panel) return <state.Panel {...props} />

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title="设置"
      variant="drawer"
      className="settings-panel"
    >
      <div className="settings-content">
        {state.failed ? (
          <div className="control-stack">
            <p role="alert">设置暂时无法打开，请重新加载此页后再试。</p>
            <button
              type="button"
              className="button button-primary"
              onClick={() => window.location.reload()}
            >
              重新加载
            </button>
          </div>
        ) : (
          <p role="status">正在打开设置…</p>
        )}
      </div>
    </Dialog>
  )
}
