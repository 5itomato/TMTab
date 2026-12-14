import type { PointerEvent as ReactPointerEvent } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { cn } from '@/shared/utils/cn'
import type { ContainerId, QuickLink, QuickLinkFolder, QuickLinkItem } from '../types'
import type { DropPreview, ShortcutDrag } from '../hooks/useShortcutDrag'
import { useShortcutContextMenu } from '../hooks/useShortcutContextMenu'
import { draggableId } from '../services/drag-intent'
import { LinkCard } from './LinkCard'
import { FolderMark } from './FolderMark'
import { shortcutStyle } from '../services/shortcut-style'
import type { ShortcutMenuPosition } from './ShortcutContextMenu'

interface Props {
  readonly item: QuickLinkItem
  readonly containerId: ContainerId
  readonly drag: ShortcutDrag | null
  readonly preview: DropPreview | null
  readonly expanded: boolean
  readonly hidden: boolean
  readonly disabled: boolean
  readonly reducedMotion: boolean
  readonly onEdit: (link: QuickLink) => void
  readonly onHistory: () => void
  readonly onOpenFolder: (folder: QuickLinkFolder) => void
  readonly onOpenMenu: (
    item: QuickLinkItem,
    trigger: HTMLElement,
    position?: ShortcutMenuPosition,
  ) => void
}

export function SortableShortcut({
  item,
  containerId,
  drag,
  preview,
  expanded,
  hidden,
  disabled,
  reducedMotion,
  onEdit,
  onHistory,
  onOpenFolder,
  onOpenMenu,
}: Props) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: draggableId(item.id),
    data: { type: 'item', itemId: item.id, containerId },
    disabled,
    transition: reducedMotion ? null : { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  })
  const menuGestures = useShortcutContextMenu({
    disabled: disabled || Boolean(drag),
    onOpen: (trigger, position) => onOpenMenu(item, trigger, position),
  })
  const pointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (
      disabled ||
      event.button !== 0 ||
      event.isPrimary === false ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      !['mouse', 'touch', 'pen'].includes(event.pointerType)
    )
      return
    listeners?.onPointerDown?.(event)
  }
  const target = preview?.intent.targetId === item.id
  const groupCandidate = target && Boolean(preview.intent.group)
  const grouping = groupCandidate && preview.ready
  return (
    <div
      ref={setNodeRef}
      data-item-id={item.id}
      data-item-kind={item.kind}
      {...menuGestures}
      data-drop-state={groupCandidate ? (preview.ready ? 'ready' : 'pending') : undefined}
      className={cn('sortable-link', {
        'is-dragging': isDragging,
        'is-settling': hidden,
        'is-group-candidate': grouping,
        'is-group-ready': grouping,
        'is-group-pending': groupCandidate && !preview.ready,
        'insert-before': target && !grouping && preview.intent.placement === 'before',
        'insert-after': target && !grouping && preview.intent.placement === 'after',
      })}
      style={{
        transform: drag ? undefined : CSS.Transform.toString(transform),
        transition: drag ? undefined : transition,
      }}
    >
      <div data-item-motion={item.id}>
        {item.kind === 'link' ? (
          <LinkCard
            link={item}
            onEdit={onEdit}
            onHistory={onHistory}
            onPointerDown={pointerDown}
            disabled={disabled}
          />
        ) : (
          <div
            className={cn('quick-link folder-card', expanded && 'is-expanded')}
            style={shortcutStyle(item)}
          >
            <button
              type="button"
              className="link-anchor"
              aria-label={item.title}
              aria-describedby="shortcut-menu-instructions"
              aria-keyshortcuts="Shift+F10"
              aria-expanded={expanded}
              aria-controls="quick-links-folder-panel"
              title={`${item.title}，${item.children.length} 个网站`}
              onClick={() => onOpenFolder(item)}
              onPointerDown={pointerDown}
            >
              <FolderMark folder={item} />
              <span className="link-title">{item.title}</span>
              <span className="sr-only">{item.children.length} 个网站</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
