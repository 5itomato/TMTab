import { useEffect, useState, type ComponentType } from 'react'

export interface LayoutAdjustmentProps {
  readonly onClose: () => void
}
export function LayoutAdjustmentLoader(props: LayoutAdjustmentProps) {
  const [Editor, setEditor] = useState<ComponentType<LayoutAdjustmentProps> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    void import('./LayoutAdjustment').then(
      ({ LayoutAdjustment }) => {
        if (active) setEditor(() => LayoutAdjustment)
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
    }
  }, [])
  if (Editor) return <Editor {...props} />
  return (
    <div className="layout-loading" role="status">
      <span>{failed ? '布局调整暂时无法打开，请重试。' : '正在打开布局调整…'}</span>
      <button type="button" className="text-button" onClick={props.onClose}>
        关闭
      </button>
    </div>
  )
}
