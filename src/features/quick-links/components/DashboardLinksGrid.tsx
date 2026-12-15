import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Copy,
  ExternalLink,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UnfoldVertical,
} from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { cn } from '@/shared/utils/cn'
import { useQuickLinks } from '../hooks/useQuickLinks'
import { fetchBrandLogoSvg } from '../services/brand-logo-service'
import { findItem, findLinkLocation, getContainerItems } from '../services/link-operations'
import { SHORTCUT_DRAG_CONFIG } from '../services/drag-config'
import { containerDropId, draggableId } from '../services/drag-intent'
import { getSafeLinkUrl, isHistoryShortcut } from '../services/link-url'
import { getSiteHostname } from '../services/site-brand'
import { normalizeShortcutAppearance } from '../services/shortcut-appearance'
import { shortcutStyle } from '../services/shortcut-style'
import { FolderFormDialog } from './FolderFormDialog'
import { LinkFormDialog } from './LinkFormDialog'
import { SiteMark } from './SiteMark'
import {
  ShortcutContextMenu,
  type ShortcutMenuAction,
  type ShortcutMenuPosition,
} from './ShortcutContextMenu'
import type {
  ContainerId,
  QuickLink,
  QuickLinkFolder,
  QuickLinkItem,
  QuickLinkPatch,
  ShortcutAppearance,
} from '../types'
import '@/styles/dashboard.css'

const HistoryPanel = lazy(() => import('@/features/history/components/HistoryPanel'))

function changedAppearance(
  item: QuickLinkItem,
  next?: ShortcutAppearance,
): Partial<ShortcutAppearance> {
  if (!next) return {}
  const previous = normalizeShortcutAppearance(item)
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => previous[key as keyof ShortcutAppearance] !== value,
    ),
  )
}

function linkSubtitle(url: string): string {
  if (isHistoryShortcut(url)) return '浏览历史'
  const host = getSiteHostname(url)
  return host ? host.replace(/^www\./, '') : '网址无效'
}

interface OpenShortcutMenu {
  readonly itemId: string
  readonly trigger: HTMLElement
  readonly position: ShortcutMenuPosition
}

interface TileProps {
  readonly link: QuickLink
  readonly compact?: boolean
  readonly disabled: boolean
  readonly reducedMotion: boolean
  readonly onEdit: (link: QuickLink) => void
  readonly onHistory: () => void
  readonly onOpenMenu: (
    item: QuickLinkItem,
    trigger: HTMLElement,
    position?: ShortcutMenuPosition,
  ) => void
}

function TileContent({ link, compact }: { readonly link: QuickLink; readonly compact?: boolean }) {
  const subtitle = linkSubtitle(link.url)
  const hasTint = Boolean(link.backgroundColor && link.backgroundColor !== 'transparent')
  return (
    <>
      <span
        className={cn('dash-tile-icon', { 'has-tint': hasTint })}
        style={
          hasTint ? ({ '--dash-icon-tint': link.backgroundColor } as CSSProperties) : undefined
        }
        aria-hidden="true"
      >
        <SiteMark
          url={link.url}
          title={link.title}
          svg={link.iconSvg}
          assetId={link.iconAssetId}
          iconSource={link.iconSource}
        />
      </span>
      <span className="dash-tile-meta">
        <span className="dash-tile-title">{link.title}</span>
        <span className="dash-tile-host">{subtitle}</span>
      </span>
      {!compact && <ArrowUpRight className="dash-tile-arrow" size={15} aria-hidden="true" />}
    </>
  )
}

function SortableDashboardTile({
  link,
  compact = false,
  disabled,
  reducedMotion,
  onEdit,
  onHistory,
  onOpenMenu,
}: TileProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: draggableId(link.id),
    data: { type: 'link', itemId: link.id },
    disabled,
  })
  const safeUrl = getSafeLinkUrl(link.url)
  const history = isHistoryShortcut(link.url)
  const style: CSSProperties = {
    ...shortcutStyle(link),
    transform: CSS.Transform.toString(transform),
    transition: reducedMotion ? undefined : transition,
  }
  const handleContextMenu = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault()
    onOpenMenu(link, event.currentTarget, { x: event.clientX, y: event.clientY })
  }
  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault()
      onOpenMenu(link, event.currentTarget)
    }
  }
  const sharedClass = cn('link-anchor', compact ? 'dash-subtile' : 'dash-tile', {
    'is-dragging': isDragging,
  })

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn('dash-tile-slot', { 'is-dragging': isDragging })}
      data-item-id={link.id}
      data-item-kind="link"
      {...attributes}
      {...listeners}
    >
      {safeUrl ? (
        <a
          href={safeUrl}
          className={sharedClass}
          title={`${link.title} (${linkSubtitle(link.url)})`}
          aria-label={link.title}
          aria-describedby="shortcut-menu-instructions"
          aria-keyshortcuts="Shift+F10"
          draggable={false}
          onContextMenu={handleContextMenu}
          onKeyDown={handleKeyDown}
        >
          <TileContent link={link} compact={compact} />
        </a>
      ) : (
        <button
          type="button"
          className={sharedClass}
          title={link.title}
          aria-label={history ? link.title : `${link.title}，网址无效，请编辑`}
          aria-haspopup={history ? 'dialog' : undefined}
          aria-describedby="shortcut-menu-instructions"
          aria-keyshortcuts="Shift+F10"
          disabled={disabled}
          onClick={() => (history ? onHistory() : onEdit(link))}
          onContextMenu={handleContextMenu}
          onKeyDown={handleKeyDown}
        >
          <TileContent link={link} compact={compact} />
        </button>
      )}
    </div>
  )
}

function DashboardGroupCard({
  folder,
  disabled,
  reducedMotion,
  onEdit,
  onHistory,
  onOpenMenu,
  onAddToFolder,
}: {
  readonly folder: QuickLinkFolder
  readonly disabled: boolean
  readonly reducedMotion: boolean
  readonly onEdit: (link: QuickLink) => void
  readonly onHistory: () => void
  readonly onOpenMenu: (
    item: QuickLinkItem,
    trigger: HTMLElement,
    position?: ShortcutMenuPosition,
  ) => void
  readonly onAddToFolder: (folderId: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: containerDropId(folder.id),
    data: { type: 'container', containerId: folder.id },
  })
  const hasTint = Boolean(folder.backgroundColor && folder.backgroundColor !== 'transparent')

  return (
    <article
      ref={setNodeRef}
      className={cn('dash-group-card', { 'is-drop-over': isOver })}
      data-item-id={folder.id}
      data-item-kind="folder"
      data-container-id={folder.id}
    >
      <header
        className="dash-group-header"
        onContextMenu={(event) => {
          event.preventDefault()
          onOpenMenu(folder, event.currentTarget, { x: event.clientX, y: event.clientY })
        }}
      >
        <div className="dash-group-title-wrap">
          <span
            className="dash-group-dot"
            style={hasTint ? { backgroundColor: folder.backgroundColor } : undefined}
            aria-hidden="true"
          />
          <h3 className="dash-group-title">{folder.title}</h3>
          <span className="dash-group-count" aria-label={`${folder.children.length} 个网站`}>
            {folder.children.length}
          </span>
        </div>
        <div className="dash-group-actions">
          <button
            type="button"
            className="dash-group-btn"
            aria-label={`向「${folder.title}」添加网站`}
            title="向此分组添加网站"
            disabled={disabled}
            onClick={() => onAddToFolder(folder.id)}
          >
            <Plus size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="dash-group-btn link-anchor"
            aria-label={`「${folder.title}」操作菜单`}
            title="分组操作"
            aria-keyshortcuts="Shift+F10"
            disabled={disabled}
            onClick={(event) => onOpenMenu(folder, event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                event.preventDefault()
                onOpenMenu(folder, event.currentTarget)
              }
            }}
          >
            <MoreHorizontal size={15} aria-hidden="true" />
          </button>
        </div>
      </header>
      <SortableContext
        id={containerDropId(folder.id)}
        items={folder.children.map((child) => draggableId(child.id))}
        strategy={rectSortingStrategy}
      >
        <div className="dash-group-body">
          {folder.children.map((link) => (
            <SortableDashboardTile
              key={link.id}
              link={link}
              compact
              disabled={disabled}
              reducedMotion={reducedMotion}
              onEdit={onEdit}
              onHistory={onHistory}
              onOpenMenu={onOpenMenu}
            />
          ))}
          {folder.children.length === 0 && (
            <button
              type="button"
              className="dash-group-empty"
              disabled={disabled}
              onClick={() => onAddToFolder(folder.id)}
            >
              <Plus size={15} aria-hidden="true" />
              <span>添加网站</span>
            </button>
          )}
        </div>
      </SortableContext>
    </article>
  )
}

function DashboardRootDropZone({
  links,
  hasFolders,
  isDraggingLink,
  disabled,
  reducedMotion,
  onEdit,
  onHistory,
  onOpenMenu,
}: {
  readonly links: readonly QuickLink[]
  readonly hasFolders: boolean
  readonly isDraggingLink: boolean
  readonly disabled: boolean
  readonly reducedMotion: boolean
  readonly onEdit: (link: QuickLink) => void
  readonly onHistory: () => void
  readonly onOpenMenu: (
    item: QuickLinkItem,
    trigger: HTMLElement,
    position?: ShortcutMenuPosition,
  ) => void
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: containerDropId(null),
    data: { type: 'container', containerId: null },
  })

  if (!links.length && !isDraggingLink) return null

  return (
    <div
      ref={setNodeRef}
      className={cn('dash-root-section', {
        'is-drop-over': isOver,
        'is-drop-placeholder': !links.length && isDraggingLink,
      })}
      data-container-id="root"
    >
      {hasFolders && links.length > 0 && <h3 className="dash-subheading">网站</h3>}
      {links.length > 0 ? (
        <SortableContext
          id={containerDropId(null)}
          items={links.map((link) => draggableId(link.id))}
          strategy={rectSortingStrategy}
        >
          <div className="dash-root-grid">
            {links.map((link) => (
              <SortableDashboardTile
                key={link.id}
                link={link}
                disabled={disabled}
                reducedMotion={reducedMotion}
                onEdit={onEdit}
                onHistory={onHistory}
                onOpenMenu={onOpenMenu}
              />
            ))}
          </div>
        </SortableContext>
      ) : (
        <div className="dash-root-drop-hint">拖放到此处移出分组</div>
      )}
    </div>
  )
}

export function DashboardLinksGrid() {
  const [historyOpen, setHistoryOpen] = useState(false)
  const { settings } = useSettings()
  const {
    items,
    isLoading,
    isSaving,
    error,
    addLink,
    updateLink,
    removeLink,
    reorderItems,
    createFolder,
    renameFolder,
    dissolveFolder,
    moveItem,
    retry,
  } = useQuickLinks()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [form, setForm] = useState<{ link?: QuickLink; containerId: ContainerId } | null>(null)
  const [folderForm, setFolderForm] = useState<{ folder?: QuickLinkFolder } | null>(null)
  const [appearancePreview, setAppearancePreview] = useState<{
    id: string
    value: Partial<ShortcutAppearance>
  } | null>(null)
  const [deleteItem, setDeleteItem] = useState<QuickLinkItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<OpenShortcutMenu | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: SHORTCUT_DRAG_CONFIG.activationDistance },
    }),
  )

  const renderedItems = useMemo<readonly QuickLinkItem[]>(() => {
    const apply = <T extends QuickLinkItem>(item: T): T =>
      item.id === appearancePreview?.id ? { ...item, ...appearancePreview.value } : item
    return items.map(
      (item): QuickLinkItem =>
        item.kind === 'folder'
          ? apply<QuickLinkFolder>({
              ...item,
              children: item.children.map((child) => apply(child)),
            })
          : apply(item),
    )
  }, [items, appearancePreview])

  const rootLinks = useMemo(
    () => renderedItems.filter((item): item is QuickLink => item.kind === 'link'),
    [renderedItems],
  )
  const folders = useMemo(
    () => renderedItems.filter((item): item is QuickLinkFolder => item.kind === 'folder'),
    [renderedItems],
  )
  const totalLinks = useMemo(
    () => rootLinks.length + folders.reduce((sum, folder) => sum + folder.children.length, 0),
    [rootLinks.length, folders],
  )

  const busy = isLoading || isSaving
  const activeDragLink = useMemo(() => {
    if (!draggingId) return null
    const found = findItem(renderedItems, draggingId)
    return found?.kind === 'link' ? found : null
  }, [draggingId, renderedItems])

  const openMenu = (item: QuickLinkItem, trigger: HTMLElement, position?: ShortcutMenuPosition) => {
    triggerRef.current = trigger
    const rect = trigger.getBoundingClientRect()
    setContextMenu({
      itemId: item.id,
      trigger,
      position: position ?? { x: rect.left + rect.width / 2, y: rect.bottom + 6 },
    })
  }

  const closeMenu = (restoreFocus: boolean) => {
    const trigger = contextMenu?.trigger
    setContextMenu(null)
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true })
  }

  const selectMenuAction = (action: () => void) => {
    closeMenu(true)
    setActionError(null)
    action()
  }

  const runAction = async (task: () => Promise<unknown>, message: string, fallback: string) => {
    setActionError(null)
    setActionMessage(null)
    try {
      await task()
      setActionMessage(message)
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : fallback)
    }
  }

  const handleDragStart = (event: DragStartEvent) => {
    const itemId = event.active.data.current?.itemId
    if (typeof itemId === 'string') {
      setContextMenu(null)
      setDraggingId(itemId)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const itemId = event.active.data.current?.itemId
    const over = event.over
    setDraggingId(null)
    if (typeof itemId !== 'string' || !over) return

    const source = findLinkLocation(items, itemId)
    if (!source) return

    const overData = over.data.current
    if (overData?.type === 'container') {
      const targetContainer = (overData.containerId ?? null) as ContainerId
      if (targetContainer === source.containerId) return
      void runAction(
        () =>
          moveItem({
            itemId,
            sourceContainerId: source.containerId,
            targetContainerId: targetContainer,
          }),
        targetContainer ? '已移入分组' : '已移出分组',
        '移动网站失败，请重试',
      )
      return
    }

    if (overData?.type === 'link' && typeof overData.itemId === 'string') {
      const overId = overData.itemId
      if (overId === itemId) return
      const target = findLinkLocation(items, overId)
      if (!target) return
      if (target.containerId === source.containerId) {
        void runAction(
          () => reorderItems(source.containerId, itemId, overId),
          '已调整顺序',
          '调整顺序失败，请重试',
        )
      } else {
        void runAction(
          () =>
            moveItem({
              itemId,
              sourceContainerId: source.containerId,
              targetContainerId: target.containerId,
              targetId: overId,
              placement: 'before',
            }),
          target.containerId ? '已移入分组' : '已移出分组',
          '移动网站失败，请重试',
        )
      }
    }
  }

  const menuItem = contextMenu ? findItem(items, contextMenu.itemId) : undefined
  const menuActions: ShortcutMenuAction[] = []
  if (menuItem) {
    const location = findLinkLocation(items, menuItem.id)
    const containerId = location ? location.containerId : null
    const siblings = getContainerItems(items, containerId)
    const index = siblings.findIndex((entry) => entry.id === menuItem.id)
    const moveStep = (delta: -1 | 1) => {
      const neighbor = siblings[index + delta]
      if (!neighbor) return
      selectMenuAction(() => {
        void runAction(
          () => reorderItems(containerId, menuItem.id, neighbor.id),
          `已调整「${menuItem.title}」的顺序`,
          '调整顺序失败，请重试',
        )
      })
    }

    if (menuItem.kind === 'folder') {
      menuActions.push(
        {
          id: 'add-child',
          label: '添加网站到此分组',
          icon: <Plus size={15} aria-hidden="true" />,
          disabled: busy,
          onSelect: () => selectMenuAction(() => setForm({ containerId: menuItem.id })),
        },
        {
          id: 'edit-folder',
          label: '编辑分组',
          icon: <Pencil size={15} aria-hidden="true" />,
          disabled: busy,
          onSelect: () => selectMenuAction(() => setFolderForm({ folder: menuItem })),
        },
        {
          id: 'move-prev',
          label: '向前移动',
          icon: <ArrowUp size={15} aria-hidden="true" />,
          disabled: busy || index <= 0,
          onSelect: () => moveStep(-1),
        },
        {
          id: 'move-next',
          label: '向后移动',
          icon: <ArrowDown size={15} aria-hidden="true" />,
          disabled: busy || index < 0 || index >= siblings.length - 1,
          onSelect: () => moveStep(1),
        },
        {
          id: 'delete-folder',
          label: menuItem.children.length ? '解散分组' : '删除空分组',
          icon: menuItem.children.length ? (
            <UnfoldVertical size={15} aria-hidden="true" />
          ) : (
            <Trash2 size={15} aria-hidden="true" />
          ),
          destructive: true,
          disabled: busy,
          onSelect: () =>
            selectMenuAction(() => {
              setDeleteError(null)
              setDeleteItem(menuItem)
            }),
        },
      )
    } else {
      const safeUrl = getSafeLinkUrl(menuItem.url)
      const history = isHistoryShortcut(menuItem.url)
      if (safeUrl) {
        menuActions.push({
          id: 'open-new-tab',
          label: '在新标签页打开',
          icon: <ExternalLink size={15} aria-hidden="true" />,
          onSelect: () =>
            selectMenuAction(() => {
              window.open(safeUrl, '_blank', 'noopener,noreferrer')
            }),
        })
      } else if (history) {
        menuActions.push({
          id: 'open-history',
          label: '打开历史记录',
          icon: <ExternalLink size={15} aria-hidden="true" />,
          onSelect: () => selectMenuAction(() => setHistoryOpen(true)),
        })
      }
      menuActions.push({
        id: 'edit-link',
        label: '编辑网站',
        icon: <Pencil size={15} aria-hidden="true" />,
        disabled: busy,
        onSelect: () => selectMenuAction(() => setForm({ link: menuItem, containerId })),
      })
      if (safeUrl) {
        menuActions.push({
          id: 'refresh-icon',
          label: '刷新图标',
          icon: <RefreshCw size={15} aria-hidden="true" />,
          disabled: busy,
          onSelect: () =>
            selectMenuAction(() => {
              setActionError(null)
              setActionMessage('正在刷新图标…')
              void (async () => {
                try {
                  const resolved = await fetchBrandLogoSvg(menuItem.url)
                  await updateLink(menuItem.id, {
                    autoIconSvg: resolved.kind === 'svg' ? resolved.dataUri : null,
                  })
                  setActionMessage(
                    resolved.kind === 'none'
                      ? settings.useBrowserFavicon
                        ? '未找到品牌 Logo，已使用浏览器缓存图标'
                        : '未找到品牌 Logo，已使用文本图标'
                      : '已更新品牌图标',
                  )
                } catch (reason) {
                  setActionError(reason instanceof Error ? reason.message : '刷新图标失败，请重试')
                  setActionMessage(null)
                }
              })()
            }),
        })
        menuActions.push({
          id: 'copy-url',
          label: '复制网址',
          icon: <Copy size={15} aria-hidden="true" />,
          onSelect: () =>
            selectMenuAction(() => {
              void navigator.clipboard?.writeText(safeUrl).then(
                () => setActionMessage('已复制网址'),
                () => setActionError('无法复制网址，请检查剪贴板权限'),
              )
            }),
        })
      }
      menuActions.push(
        {
          id: 'move-prev',
          label: '向前移动',
          icon: <ArrowUp size={15} aria-hidden="true" />,
          disabled: busy || index <= 0,
          onSelect: () => moveStep(-1),
        },
        {
          id: 'move-next',
          label: '向后移动',
          icon: <ArrowDown size={15} aria-hidden="true" />,
          disabled: busy || index < 0 || index >= siblings.length - 1,
          onSelect: () => moveStep(1),
        },
        {
          id: 'delete-link',
          label: '删除网站',
          icon: <Trash2 size={15} aria-hidden="true" />,
          destructive: true,
          disabled: busy,
          onSelect: () =>
            selectMenuAction(() => {
              setDeleteError(null)
              setDeleteItem(menuItem)
            }),
        },
      )
    }
  }

  const handleLinkSubmit = async (
    title: string,
    url: string,
    iconFile?: File | null,
    containerId: ContainerId = null,
    appearance?: ShortcutAppearance,
    autoIconSvg?: string | null,
  ) => {
    setActionError(null)
    if (form?.link) {
      const patch: QuickLinkPatch = {
        ...changedAppearance(form.link, appearance),
        ...(title !== form.link.title ? { title } : {}),
        ...(url !== form.link.url ? { url } : {}),
        ...(iconFile !== undefined ? { iconFile } : {}),
        ...(iconFile === undefined && autoIconSvg !== undefined ? { autoIconSvg } : {}),
        ...(containerId !== form.containerId
          ? { containerId, expectedContainerId: form.containerId }
          : {}),
      }
      await updateLink(form.link.id, patch)
      setActionMessage(`已保存「${title}」`)
    } else {
      await addLink(
        title,
        url,
        iconFile ?? undefined,
        containerId,
        appearance,
        autoIconSvg ?? undefined,
      )
      setActionMessage(`已添加「${title}」`)
    }
    setAppearancePreview(null)
    setForm(null)
  }

  const handleFolderSubmit = async (title: string, appearance: ShortcutAppearance) => {
    setActionError(null)
    if (folderForm?.folder) {
      await renameFolder(
        folderForm.folder.id,
        title === folderForm.folder.title ? undefined : title,
        changedAppearance(folderForm.folder, appearance),
      )
      setActionMessage(`已更新分组「${title}」`)
    } else {
      await createFolder(title, appearance)
      setActionMessage(`已创建分组「${title}」`)
    }
    setAppearancePreview(null)
    setFolderForm(null)
  }

  const handleDelete = async () => {
    if (!deleteItem || deleting) return
    setDeleting(true)
    setDeleteError(null)
    try {
      if (deleteItem.kind === 'folder' && deleteItem.children.length > 0) {
        await dissolveFolder(deleteItem.id)
        setActionMessage(`已解散分组「${deleteItem.title}」`)
      } else {
        await removeLink(deleteItem.id)
        setActionMessage(`已删除「${deleteItem.title}」`)
      }
      setDeleteItem(null)
    } catch (reason) {
      setDeleteError(reason instanceof Error ? reason.message : '操作失败，请重试')
    } finally {
      setDeleting(false)
    }
  }

  const openAddLink = (event: ReactPointerEvent<HTMLElement> | null) => {
    event?.stopPropagation()
    setForm({ containerId: null })
  }

  return (
    <section className="quick-links dashboard-links" aria-label="常用网站" aria-busy={busy}>
      <div className="dash-toolbar">
        <div className="dash-toolbar-heading">
          <h2>常用网站</h2>
          <span className="dash-stats-pill">
            {totalLinks} 个网站{folders.length > 0 ? ` · ${folders.length} 个分组` : ''}
          </span>
        </div>
        <div className="dash-toolbar-actions">
          <button
            type="button"
            className="dash-action-button"
            disabled={busy}
            onClick={() => setFolderForm({})}
          >
            <FolderPlus size={15} aria-hidden="true" />
            <span>新建分组</span>
          </button>
          <button
            type="button"
            className="dash-action-button is-primary"
            data-add-website
            disabled={busy}
            onClick={() => openAddLink(null)}
          >
            <Plus size={15} aria-hidden="true" />
            <span>添加网站</span>
          </button>
        </div>
      </div>

      <p id="shortcut-menu-instructions" className="sr-only">
        右键或按 Shift+F10 打开菜单，拖动排序或归入分组。
      </p>

      {error && (
        <p className="inline-error" role="alert">
          {error}
          <button
            type="button"
            onClick={() => {
              void retry().catch(() => undefined)
            }}
          >
            重新读取
          </button>
        </p>
      )}
      {actionError && (
        <p className="inline-error" role="alert">
          {actionError}
        </p>
      )}
      {actionMessage && (
        <p className="sr-only" role="status">
          {actionMessage}
        </p>
      )}

      {renderedItems.length === 0 ? (
        <div className="dash-empty-card">
          <p className="dash-empty-title">暂无常用网站</p>
          <p className="dash-empty-desc">添加网站或新建分组开始使用。</p>
          <div className="dash-empty-actions">
            <button
              type="button"
              className="button button-primary"
              disabled={busy}
              onClick={() => setForm({ containerId: null })}
            >
              <Plus size={16} aria-hidden="true" />
              添加网站
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => setFolderForm({})}
            >
              <FolderPlus size={16} aria-hidden="true" />
              新建分组
            </button>
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDraggingId(null)}
        >
          <div className="dash-canvas">
            <DashboardRootDropZone
              links={rootLinks}
              hasFolders={folders.length > 0}
              isDraggingLink={activeDragLink !== null}
              disabled={busy}
              reducedMotion={reducedMotion}
              onEdit={(link) => setForm({ link, containerId: null })}
              onHistory={() => setHistoryOpen(true)}
              onOpenMenu={openMenu}
            />
            {folders.length > 0 && (
              <div className="dash-groups-section">
                {rootLinks.length > 0 && <h3 className="dash-subheading">分组</h3>}
                <div className="dash-groups-grid">
                  {folders.map((folder) => (
                    <DashboardGroupCard
                      key={folder.id}
                      folder={folder}
                      disabled={busy}
                      reducedMotion={reducedMotion}
                      onEdit={(link) => setForm({ link, containerId: folder.id })}
                      onHistory={() => setHistoryOpen(true)}
                      onOpenMenu={openMenu}
                      onAddToFolder={(folderId) => setForm({ containerId: folderId })}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
          {typeof document !== 'undefined' &&
            createPortal(
              <DragOverlay dropAnimation={null}>
                {activeDragLink ? (
                  <div className="dash-tile dash-drag-overlay">
                    <TileContent link={activeDragLink} />
                  </div>
                ) : null}
              </DragOverlay>,
              document.body,
            )}
        </DndContext>
      )}

      {contextMenu && menuItem && (
        <ShortcutContextMenu
          trigger={contextMenu.trigger}
          label={`${menuItem.title}的操作`}
          position={contextMenu.position}
          actions={menuActions}
          onClose={closeMenu}
        />
      )}

      {form && (
        <LinkFormDialog
          open
          editLink={form.link}
          folders={folders}
          initialContainerId={form.containerId}
          onClose={() => {
            setAppearancePreview(null)
            setForm(null)
          }}
          onAppearancePreview={(value) => {
            if (form.link)
              setAppearancePreview({ id: form.link.id, value: changedAppearance(form.link, value) })
          }}
          onSubmit={handleLinkSubmit}
        />
      )}

      {folderForm && (
        <FolderFormDialog
          folder={folderForm.folder}
          noun="分组"
          onClose={() => {
            setAppearancePreview(null)
            setFolderForm(null)
          }}
          onAppearancePreview={(value) => {
            if (folderForm.folder)
              setAppearancePreview({
                id: folderForm.folder.id,
                value: changedAppearance(folderForm.folder, value),
              })
          }}
          onSubmit={handleFolderSubmit}
        />
      )}

      {deleteItem && (
        <Dialog
          open
          title={
            deleteItem.kind === 'link'
              ? '删除网站'
              : deleteItem.children.length
                ? '解散分组'
                : '删除空分组'
          }
          dismissible={!deleting}
          onClose={() => {
            if (!deleting) setDeleteItem(null)
          }}
        >
          <div className="dialog-content">
            <p className="dialog-copy">
              {deleteItem.kind === 'link'
                ? `确认从常用网站中移除「${deleteItem.title}」？`
                : deleteItem.children.length
                  ? `解散「${deleteItem.title}」后，其中的 ${deleteItem.children.length} 个网站将移回主页。`
                  : `确认删除空分组「${deleteItem.title}」？`}
            </p>
            {deleteError && (
              <p className="form-error" role="alert">
                {deleteError}
              </p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={deleting}
                onClick={() => setDeleteItem(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="button button-danger"
                disabled={deleting}
                onClick={() => void handleDelete()}
              >
                {deleting
                  ? '正在处理…'
                  : deleteItem.kind === 'folder' && deleteItem.children.length
                    ? '解散分组'
                    : '确认删除'}
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {historyOpen &&
        createPortal(
          <Suspense fallback={null}>
            <HistoryPanel onClose={() => setHistoryOpen(false)} />
          </Suspense>,
          document.body,
        )}
    </section>
  )
}
