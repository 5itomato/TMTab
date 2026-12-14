import { useLayoutEffect, useRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { QuickLinkItem } from '../types'
import { findItemElement } from '../services/drag-dom'
import type { Rect } from '../services/drag-intent'
import { ShortcutPreview } from './FolderMark'

export interface Settlement {
  readonly item: QuickLinkItem
  readonly from: Rect
  readonly targetId?: string
  readonly grouped: boolean
  readonly returnFolderId?: string
}

export function SettlingShortcut({
  settlement,
  scope,
  onDone,
}: {
  readonly settlement: Settlement
  readonly scope: RefObject<HTMLElement | null>
  readonly onDone: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!settlement.targetId || !ref.current) return
    const target = findItemElement(scope.current, settlement.targetId)
    const destination = (
      settlement.grouped ? target?.querySelector('.link-anchor > .site-mark') : target
    )?.getBoundingClientRect()
    const from = settlement.from
    const x = destination
      ? destination.left + destination.width / 2 - from.left - from.width / 2
      : 0
    const y = destination
      ? destination.top + destination.height / 2 - from.top - from.height / 2
      : 0
    const animation = ref.current.animate(
      [
        { transform: 'translate(0, 0) scale(1.04)', opacity: 1 },
        {
          transform: `translate(${x}px, ${y}px) scale(${settlement.grouped ? 0.35 : 1})`,
          opacity: settlement.grouped || !destination ? 0 : 1,
        },
      ],
      { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
    )
    void animation.finished.then(onDone).catch(() => undefined)
    return () => animation.cancel()
  }, [settlement, scope, onDone])
  return createPortal(
    <div
      ref={ref}
      className="shortcut-settlement"
      style={{ left: settlement.from.left, top: settlement.from.top, width: settlement.from.width }}
    >
      <ShortcutPreview item={settlement.item} />
    </div>,
    document.body,
  )
}
