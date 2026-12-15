import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { createPortal } from 'react-dom'
import { DndContext, DragOverlay, useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import {
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Copy,
  ExternalLink,
  FolderOpen,
  FolderPlus,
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
import { useShortcutDrag, type ShortcutDrag, type ShortcutDrop } from '../hooks/useShortcutDrag'
import { useGridMotion } from '../hooks/useGridMotion'
import { findItem, findLinkLocation, getContainerItems } from '../services/link-operations'
import { findItemElement, getWidgetsScrollportRect } from '../services/drag-dom'
import { SHORTCUT_DRAG_CONFIG } from '../services/drag-config'
import type { ShortcutPagingHandle } from '../services/shortcut-paging'
import { focusShortcutFromKeyboard } from '../services/shortcut-interaction'
import { containerDropId, DRAG_DISTANCE, draggableId } from '../services/drag-intent'
import { getSafeLinkUrl } from '../services/link-url'
import { normalizeShortcutAppearance } from '../services/shortcut-appearance'
import { SortableShortcut } from './SortableShortcut'
import { ShortcutPreview } from './FolderMark'
import { SettlingShortcut, type Settlement } from './SettlingShortcut'
import { FolderFormDialog } from './FolderFormDialog'
import { LinkFormDialog } from './LinkFormDialog'
import { ShortcutPager } from './ShortcutPager'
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
import '@/styles/quick-links.css'

type DragController = ReturnType<typeof useShortcutDrag>
const HistoryPanel = lazy(() => import('@/features/history/components/HistoryPanel'))
// Only edited fields are committed, preserving unrelated changes from other tabs.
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

interface OpenShortcutMenu {
  readonly itemId: string
  readonly trigger: HTMLElement
  readonly position: ShortcutMenuPosition
}

function LinkGrid({
  items,
  containerId,
  dragController,
  expandedId,
  settlingId,
  disabled,
  reducedMotion,
  onEdit,
  onHistory,
  onOpenFolder,
  onOpenMenu,
  onAdd,
  inactive = false,
}: {
  readonly items: readonly QuickLinkItem[]
  readonly containerId: ContainerId
  readonly dragController: DragController
  readonly expandedId: string | null
  readonly settlingId?: string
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
  readonly onAdd: () => void
  readonly inactive?: boolean
}) {
  const { setNodeRef } = useDroppable({
    id: containerDropId(containerId),
    data: { type: 'container', containerId },
    disabled: inactive,
  })
  const { drag, preview } = dragController
  const emptyTarget = preview?.intent.containerId === containerId && !preview.intent.targetId
  if (inactive)
    return (
      <div className="links-grid">
        {items.map((item) => (
          <ShortcutPreview key={item.id} item={item} />
        ))}
      </div>
    )
  return (
    <SortableContext
      id={containerDropId(containerId)}
      items={items.map((item) => draggableId(item.id))}
      strategy={rectSortingStrategy}
      disabled={inactive}
    >
      <div
        ref={setNodeRef}
        className={cn('links-grid', { 'empty-drop-target': emptyTarget })}
        data-container-id={containerId ?? 'root'}
      >
        {items.map((item) => (
          <SortableShortcut
            key={item.id}
            item={item}
            containerId={containerId}
            drag={drag}
            preview={preview}
            expanded={expandedId === item.id}
            hidden={settlingId === item.id}
            disabled={disabled || inactive}
            reducedMotion={reducedMotion}
            onEdit={onEdit}
            onHistory={onHistory}
            onOpenFolder={onOpenFolder}
            onOpenMenu={onOpenMenu}
          />
        ))}
        {items.length === 0 && (
          <button type="button" className="empty-links" disabled={disabled} onClick={onAdd}>
            <Plus size={20} aria-hidden="true" />
            <span>{containerId ? '暂无网站' : '暂无常用网站'}</span>
            <span className="empty-link-action">添加网站</span>
          </button>
        )}
      </div>
    </SortableContext>
  )
}

export function QuickLinksGrid({
  initialPage = 0,
  initialCapacity,
}: {
  readonly initialPage?: number
  readonly initialCapacity?: number
}) {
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
    mergeLinks,
    retry,
  } = useQuickLinks()
  const scope = useRef<HTMLElement>(null)
  const shortcutStage = useRef<HTMLDivElement>(null)
  const folderExpansion = useRef<HTMLDivElement>(null)
  const paging = useRef<ShortcutPagingHandle | null>(null)
  const outsidePress = useRef<{
    pointerId: number
    x: number
    y: number
    moved: boolean
    restoreFocus: boolean
  } | null>(null)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [form, setForm] = useState<{ link?: QuickLink; containerId: ContainerId } | null>(null)
  const [folderForm, setFolderForm] = useState<{ folder?: QuickLinkFolder } | null>(null)
  const [appearancePreview, setAppearancePreview] = useState<{
    id: string
    value: Partial<ShortcutAppearance>
  } | null>(null)
  const previewItem = <T extends QuickLinkItem>(item: T): T =>
    item.id === appearancePreview?.id ? { ...item, ...appearancePreview.value } : item
  const [deleteItem, setDeleteItem] = useState<QuickLinkItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<OpenShortcutMenu | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [closedFolder, setClosedFolder] = useState<QuickLinkFolder | null>(null)
  const [folderPanelPosition, setFolderPanelPosition] = useState<{
    top: number
    bottom: number
  } | null>(null)
  const [settlement, setSettlement] = useState<Settlement | null>(null)
  const folders = items.filter((item): item is QuickLinkFolder => item.kind === 'folder')
  const openFolder = folders.find((folder) => folder.id === expandedId)
  const panelFolder = openFolder ?? closedFolder
  const busy = isLoading || isSaving || settlement !== null
  const finishSettlement = useCallback(() => setSettlement(null), [])

  const commitDrop = async (drag: ShortcutDrag, drop: ShortcutDrop | null) => {
    const from = (
      document.querySelector('.shortcut-drag-overlay') ??
      findItemElement(scope.current, drag.item.id)
    )?.getBoundingClientRect()
    const returnFolderId =
      drag.sourcePanelCoversRoot && drop?.intent.containerId === null && !drop.grouped
        ? (drag.sourceContainerId ?? undefined)
        : undefined
    if (from && !reducedMotion)
      setSettlement({ item: drag.item, from, grouped: false, returnFolderId })
    let targetId = drag.item.id
    let grouped = false
    let committed = false
    setActionError(null)
    try {
      if (drop) {
        const { intent } = drop
        if (drop.grouped && intent.group) {
          if (intent.group.kind === 'merge') {
            targetId = await mergeLinks({
              activeId: drag.item.id,
              sourceContainerId: drag.sourceContainerId,
              targetId: intent.group.targetId,
            })
          } else {
            await moveItem({
              itemId: drag.item.id,
              sourceContainerId: drag.sourceContainerId,
              targetContainerId: intent.group.targetId,
            })
            targetId = intent.group.targetId
          }
          grouped = true
          setExpandedId(targetId)
          setClosedFolder(null)
        } else {
          await moveItem({
            itemId: drag.item.id,
            sourceContainerId: drag.sourceContainerId,
            targetContainerId: intent.containerId,
            targetId: intent.targetId,
            placement: intent.placement,
          })
        }
        committed = true
        if (!grouped && drag.sourceContainerId !== null && intent.containerId === null)
          setActionMessage(`${drag.item.title}已移到主页`)
      }
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '移动失败，请重试')
    } finally {
      // Reveal from the authoritative order, including a cancellation on another page.
      // The pager also retains a reveal requested just before the resource's next render.
      if (committed && (grouped || drop?.intent.containerId === null)) {
        paging.current?.reveal(targetId)
      } else if (!committed) {
        paging.current?.reveal(drag.sourceContainerId ?? drag.item.id)
      }
      if (from && !reducedMotion)
        setSettlement({
          item: drag.item,
          from,
          targetId,
          grouped,
          returnFolderId: committed ? returnFolderId : undefined,
        })
    }
  }
  const dragController = useShortcutDrag({
    items,
    scope,
    paging,
    onDrop: (drag, drop) => {
      void commitDrop(drag, drop)
    },
  })
  const { drag, preview, folderExitCandidate, pageEdge } = dragController
  const menuItem = contextMenu ? findItem(items, contextMenu.itemId) : undefined
  const menuContainer =
    menuItem?.kind === 'link' ? findLinkLocation(items, menuItem.id)?.containerId : null
  const menuVisible = Boolean(
    menuItem &&
    !busy &&
    !drag &&
    !form &&
    !folderForm &&
    !deleteItem &&
    (menuContainer === null || menuContainer === expandedId),
  )
  const closeContextMenu = useCallback(
    (restoreFocus: boolean) => {
      setContextMenu(null)
      if (!restoreFocus || !contextMenu) return
      const currentAnchor = findItemElement(
        scope.current,
        contextMenu.itemId,
      )?.querySelector<HTMLElement>('.link-anchor')
      const trigger = contextMenu.trigger.isConnected
        ? contextMenu.trigger
        : (currentAnchor ?? scope.current?.querySelector<HTMLElement>('[data-add-website]'))
      focusShortcutFromKeyboard(trigger)
    },
    [contextMenu],
  )
  useEffect(() => {
    if (!contextMenu || menuVisible) return
    // Wait for a moved or deleted card's DOM to settle before choosing the focus fallback.
    const frame = requestAnimationFrame(() => closeContextMenu(true))
    return () => cancelAnimationFrame(frame)
  }, [contextMenu, menuVisible, closeContextMenu])
  const openContextMenu = (
    item: QuickLinkItem,
    trigger: HTMLElement,
    position?: ShortcutMenuPosition,
  ) => {
    if (busy || drag) return
    outsidePress.current = null
    dragController.suppressGestureClick()
    const rect = trigger.getBoundingClientRect()
    setActionMessage(null)
    setContextMenu({
      itemId: item.id,
      trigger,
      position: position ?? { x: rect.left + 6, y: rect.bottom + 6 },
    })
  }
  const layoutRevision = useMemo(
    () =>
      JSON.stringify([
        items.map((item) => item.id),
        expandedId,
        items.flatMap((item) =>
          item.kind === 'folder' && item.id === expandedId
            ? [[item.title, item.children.map((link) => link.id)]]
            : [],
        ),
      ]),
    [items, expandedId],
  )
  useGridMotion(scope, layoutRevision, reducedMotion, drag !== null)

  const closeFolder = useCallback(
    (restoreFocus = true) => {
      if (!openFolder || drag || busy) return
      setClosedFolder(openFolder)
      setExpandedId(null)
      if (restoreFocus) {
        focusShortcutFromKeyboard(
          findItemElement(scope.current, openFolder.id)?.querySelector<HTMLElement>('.link-anchor'),
        )
      }
    },
    [busy, drag, openFolder],
  )
  const toggleFolder = (folder: QuickLinkFolder) => {
    if (drag || busy) return
    if (expandedId === folder.id) closeFolder()
    else {
      setExpandedId(folder.id)
      setClosedFolder(null)
    }
  }
  const openFolderId = openFolder?.id
  const closeFolderRef = useRef(closeFolder)
  closeFolderRef.current = closeFolder
  useEffect(() => {
    if (!openFolderId) return
    const isInsideFolder = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false
      if (target instanceof Element && target.closest('dialog, [role="menu"]')) return true
      const element = target instanceof Element ? target : target.parentElement
      const trigger = element?.closest<HTMLElement>('.link-anchor')
      return Boolean(
        (trigger?.closest<HTMLElement>('[data-item-id]')?.dataset.itemId === openFolderId &&
          trigger.contains(target)) ||
        folderExpansion.current?.contains(target),
      )
    }
    const isOtherFolderTrigger = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return false
      const trigger = target.closest<HTMLElement>('[data-item-kind="folder"] .link-anchor')
      const item = trigger?.closest<HTMLElement>('[data-item-id]')
      return Boolean(trigger && item?.dataset.itemId !== openFolderId)
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (event.isPrimary === false || event.button !== 0 || isInsideFolder(event.target)) {
        outsidePress.current = null
        return
      }
      outsidePress.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        restoreFocus:
          document.activeElement instanceof Node &&
          Boolean(folderExpansion.current?.contains(document.activeElement)),
      }
    }
    const handlePointerMove = (event: PointerEvent) => {
      const press = outsidePress.current
      if (!press || press.pointerId !== event.pointerId) return
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_DISTANCE)
        press.moved = true
    }
    const handlePointerUp = (event: PointerEvent) => {
      const press = outsidePress.current
      outsidePress.current = null
      if (
        !press ||
        press.pointerId !== event.pointerId ||
        event.button !== 0 ||
        press.moved ||
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_DISTANCE ||
        isInsideFolder(event.target) ||
        isOtherFolderTrigger(event.target)
      )
        return
      // A pointerdown may already have focused the clicked search field or another shortcut.
      const active = document.activeElement
      closeFolderRef.current(
        press.restoreFocus &&
          (active === document.body ||
            Boolean(active && folderExpansion.current?.contains(active))),
      )
    }
    const clearPointer = (event: PointerEvent) => {
      if (outsidePress.current?.pointerId === event.pointerId) outsidePress.current = null
    }
    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('pointermove', handlePointerMove, true)
    document.addEventListener('pointerup', handlePointerUp, true)
    document.addEventListener('pointercancel', clearPointer, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('pointermove', handlePointerMove, true)
      document.removeEventListener('pointerup', handlePointerUp, true)
      document.removeEventListener('pointercancel', clearPointer, true)
      outsidePress.current = null
    }
  }, [openFolderId])
  useLayoutEffect(() => {
    const stage = shortcutStage.current
    const section = scope.current
    const panel = folderExpansion.current?.querySelector<HTMLElement>('.folder-panel')
    const heading = panel?.querySelector<HTMLElement>('.folder-panel-heading')
    const content = panel?.querySelector<HTMLElement>('.folder-panel-content')
    if (!openFolderId || !stage || !section || !panel || !heading || !content || drag || settlement)
      return
    const anchor = findItemElement(scope.current, openFolderId)?.querySelector<HTMLElement>(
      '.link-anchor',
    )
    if (!anchor) return
    const update = () => {
      const stageRect = stage.getBoundingClientRect()
      const sectionRect = section.getBoundingClientRect()
      const anchorRect = anchor.getBoundingClientRect()
      const scrollport = getWidgetsScrollportRect(stage)
      const visibleTop = Math.max(sectionRect.top, scrollport?.top ?? sectionRect.top, 0)
      const visibleBottom = Math.max(
        visibleTop,
        Math.min(
          sectionRect.bottom,
          scrollport ? scrollport.top + scrollport.height : sectionRect.bottom,
          window.innerHeight,
        ),
      )
      const panelStyle = getComputedStyle(panel)
      const headingStyle = getComputedStyle(heading)
      const contentHeight =
        content.scrollHeight +
        heading.offsetHeight +
        parseFloat(headingStyle.marginBottom) +
        parseFloat(panelStyle.paddingTop) +
        parseFloat(panelStyle.paddingBottom) +
        parseFloat(panelStyle.borderTopWidth) +
        parseFloat(panelStyle.borderBottomWidth)
      const desiredHeight = Math.min(contentHeight, visibleBottom - visibleTop)
      const gap = 14
      const belowTop = Math.max(visibleTop, anchorRect.bottom + gap)
      const aboveBottom = Math.min(visibleBottom, anchorRect.top - gap)
      const position =
        visibleBottom - belowTop >= desiredHeight
          ? { top: belowTop - stageRect.top, bottom: stageRect.bottom - visibleBottom }
          : aboveBottom - visibleTop >= desiredHeight
            ? { top: visibleTop - stageRect.top, bottom: stageRect.bottom - aboveBottom }
            : { top: visibleTop - stageRect.top, bottom: stageRect.bottom - visibleBottom }
      setFolderPanelPosition((previous) =>
        previous?.top === position.top && previous.bottom === position.bottom ? previous : position,
      )
    }
    update()
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => update())
    observer?.observe(stage)
    observer?.observe(anchor)
    observer?.observe(section)
    observer?.observe(heading)
    observer?.observe(content)
    const scrollport = stage.closest<HTMLElement>('.widgets-layout')
    scrollport?.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      observer?.disconnect()
      scrollport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [openFolderId, items, drag, settlement])
  useEffect(() => {
    if (!closedFolder) return
    const timer = setTimeout(() => setClosedFolder(null), reducedMotion ? 0 : 260)
    return () => clearTimeout(timer)
  }, [closedFolder, reducedMotion])
  useEffect(() => {
    if (openFolderId)
      focusShortcutFromKeyboard(
        scope.current?.querySelector<HTMLElement>('.folder-panel-heading h3'),
      )
  }, [openFolderId])

  const editLink = (link: QuickLink) =>
    setForm({ link, containerId: findLinkLocation(items, link.id)?.containerId ?? null })
  const askDelete = (item: QuickLinkItem) => {
    setDeleteError(null)
    setDeleteItem(item)
  }
  const selectMenuAction = (action: () => void) => {
    // Dialog captures the active element when it mounts; never leave it pointing to a menu item.
    closeContextMenu(true)
    setActionError(null)
    action()
  }
  const menuSiblings = menuItem ? getContainerItems(items, menuContainer ?? null) : []
  const menuIndex = menuSiblings.findIndex((item) => item.id === menuItem?.id)
  const moveFromMenu = (offset: -1 | 1) => {
    const neighbor = menuSiblings[menuIndex + offset]
    if (!menuItem || !neighbor) return
    selectMenuAction(() => {
      void reorderItems(menuContainer ?? null, menuItem.id, neighbor.id)
        .then(() => setActionMessage(`${menuItem.title}的位置已更新`))
        .catch((reason: unknown) =>
          setActionError(reason instanceof Error ? reason.message : '移动失败，请重试'),
        )
    })
  }
  const orderingActions: ShortcutMenuAction[] = [
    {
      id: 'move-backward',
      label: '向前移动',
      icon: <ArrowUp size={15} aria-hidden="true" />,
      disabled: menuIndex <= 0,
      onSelect: () => moveFromMenu(-1),
    },
    {
      id: 'move-forward',
      label: '向后移动',
      icon: <ArrowDown size={15} aria-hidden="true" />,
      disabled: menuIndex < 0 || menuIndex === menuSiblings.length - 1,
      onSelect: () => moveFromMenu(1),
    },
  ]
  const menuActions: ShortcutMenuAction[] = []
  if (menuItem?.kind === 'link') {
    const safeUrl = getSafeLinkUrl(menuItem.url)
    menuActions.push(
      {
        id: 'open',
        label: '在新标签页打开',
        icon: <ExternalLink size={15} aria-hidden="true" />,
        disabled: !safeUrl,
        onSelect: () =>
          selectMenuAction(() => {
            if (safeUrl) window.open(safeUrl, '_blank', 'noopener,noreferrer')
          }),
      },
      {
        id: 'copy',
        label: '复制网址',
        icon: <Copy size={15} aria-hidden="true" />,
        disabled: !safeUrl,
        onSelect: () =>
          selectMenuAction(() => {
            if (!safeUrl) return
            void (async () => {
              try {
                await navigator.clipboard.writeText(safeUrl)
                setActionMessage('已复制网址')
              } catch {
                setActionMessage('复制失败，请在编辑网站中复制')
              }
            })()
          }),
      },
      {
        id: 'edit',
        label: '编辑网站',
        icon: <Pencil size={15} aria-hidden="true" />,
        onSelect: () => selectMenuAction(() => editLink(menuItem)),
      },
      ...(safeUrl
        ? [
            {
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
                      setActionError(
                        reason instanceof Error ? reason.message : '刷新图标失败，请重试',
                      )
                      setActionMessage(null)
                    }
                  })()
                }),
            },
          ]
        : []),
      ...orderingActions,
      {
        id: 'delete',
        label: '删除网站',
        icon: <Trash2 size={15} aria-hidden="true" />,
        destructive: true,
        onSelect: () => selectMenuAction(() => askDelete(menuItem)),
      },
    )
  } else if (menuItem?.kind === 'folder') {
    menuActions.push(
      {
        id: 'open',
        label: expandedId === menuItem.id ? '收起文件夹' : '打开文件夹',
        icon:
          expandedId === menuItem.id ? (
            <ChevronUp size={16} aria-hidden="true" />
          ) : (
            <FolderOpen size={16} aria-hidden="true" />
          ),
        onSelect: () => selectMenuAction(() => toggleFolder(menuItem)),
      },
      {
        id: 'add',
        label: '添加网站',
        icon: <Plus size={15} aria-hidden="true" />,
        onSelect: () => selectMenuAction(() => setForm({ containerId: menuItem.id })),
      },
      {
        id: 'rename',
        label: '编辑文件夹',
        icon: <Pencil size={15} aria-hidden="true" />,
        onSelect: () => selectMenuAction(() => setFolderForm({ folder: menuItem })),
      },
      ...orderingActions,
      {
        id: 'delete',
        label: menuItem.children.length ? '解散文件夹' : '删除空文件夹',
        icon: menuItem.children.length ? (
          <UnfoldVertical size={15} aria-hidden="true" />
        ) : (
          <Trash2 size={15} aria-hidden="true" />
        ),
        destructive: true,
        onSelect: () => selectMenuAction(() => askDelete(menuItem)),
      },
    )
  }
  const handleSubmit = async (
    title: string,
    url: string,
    iconFile?: File | null,
    containerId: ContainerId = null,
    appearance?: ShortcutAppearance,
    autoIconSvg?: string | null,
  ) => {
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
    } else {
      const id = await addLink(
        title,
        url,
        iconFile ?? undefined,
        containerId,
        appearance,
        autoIconSvg ?? undefined,
      )
      paging.current?.reveal(containerId ?? id)
    }
    setAppearancePreview(null)
    setForm(null)
  }
  const gridProps = {
    dragController,
    expandedId,
    settlingId: settlement?.item.id,
    disabled: busy,
    reducedMotion,
    onEdit: editLink,
    onHistory: () => setHistoryOpen(true),
    onOpenFolder: toggleFolder,
    onOpenMenu: openContextMenu,
  }
  const groupHint = preview?.intent.group
    ? preview.ready
      ? preview.intent.group.kind === 'merge'
        ? '松开，合并为文件夹'
        : '松开，移入文件夹'
      : '松开按插入线排序，继续停留可放入文件夹'
    : null
  const compactFolderExit = Boolean(
    (folderExitCandidate && drag?.sourcePanelCoversRoot) ||
    (settlement?.returnFolderId && settlement.returnFolderId === panelFolder?.id),
  )
  const hint = pageEdge
    ? pageEdge === -1
      ? '停留片刻翻到上一页，再移回网格选择插入位置'
      : '停留片刻翻到下一页，再移回网格选择插入位置'
    : groupHint
      ? `${folderExitCandidate ? '已进入移出候选，' : ''}${groupHint}`
      : folderExitCandidate
        ? preview
          ? '已进入移出候选，松开按指示位置放到主页'
          : '已进入移出候选，移到主页插入位置；此处松开将回弹'
        : drag
          ? '移动到插入线排序，停在图标中央归组'
          : (actionMessage ?? '')
  const label = (id: string | number) =>
    findItem(items, String(id).replace(/^item:/, ''))?.title ?? '网站'

  return (
    <section
      ref={scope}
      className="quick-links"
      data-shortcut-dragging={drag ? 'true' : undefined}
      data-folder-exit={folderExitCandidate ? 'true' : undefined}
      data-folder-exit-mode={compactFolderExit ? 'compact' : undefined}
      style={
        {
          '--shortcut-page-edge-width': `${SHORTCUT_DRAG_CONFIG.pageEdgeWidth}px`,
          '--shortcut-insertion-transition': `${SHORTCUT_DRAG_CONFIG.insertionTransitionMs}ms`,
          '--shortcut-group-dwell': `${SHORTCUT_DRAG_CONFIG.groupDwellMs}ms`,
        } as CSSProperties
      }
      aria-label="常用网站"
      aria-busy={isLoading}
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !contextMenu &&
          !drag &&
          openFolder &&
          !(event.target instanceof Element && event.target.closest('dialog'))
        ) {
          event.preventDefault()
          closeFolder()
        }
      }}
    >
      <div className="section-heading">
        <h2>常用网站</h2>
        <div className="quick-links-actions">
          <button
            type="button"
            className="add-link-button"
            disabled={busy || Boolean(drag)}
            onClick={() => setFolderForm({})}
          >
            <FolderPlus size={15} aria-hidden="true" />
            <span>新建文件夹</span>
          </button>
          <button
            type="button"
            className="add-link-button"
            disabled={busy || Boolean(drag)}
            data-add-website
            aria-label="添加网站"
            title="添加网站"
            onClick={() => setForm({ containerId: null })}
          >
            <Plus size={15} aria-hidden="true" />
            <span>添加网站</span>
          </button>
        </div>
      </div>
      <p id="shortcut-menu-instructions" className="sr-only">
        右键、触屏长按或按 Shift+F10
        打开网站菜单，可编辑、删除或调整顺序。拖动图标到插入线排序，停在页面边缘翻页；文件夹内拖动排序，移出面板后可放到主页。
      </p>
      {(error || actionError) && (
        <p className="inline-error" role="alert">
          {actionError ?? error}
          <button
            type="button"
            onClick={() => {
              setActionError(null)
              void retry().catch(() => undefined)
            }}
          >
            重新读取
          </button>
        </p>
      )}
      {isLoading ? (
        <p className="empty-links" role="status">
          正在读取常用网站…
        </p>
      ) : (
        <DndContext
          {...dragController}
          onDragStart={(event) => {
            closeContextMenu(false)
            setActionMessage(null)
            dragController.onDragStart(event)
          }}
          accessibility={{
            screenReaderInstructions: {
              draggable:
                '拖动图标到插入线排序，停在页面边缘翻页，按 Escape 取消。键盘按 Shift+F10 打开菜单，选择向前或向后移动。',
            },
            announcements: {
              onDragStart: ({ active }) => `已拿起${label(active.id)}。`,
              onDragOver: ({ over }) =>
                over ? `移至${label(over.id)}的位置。` : '移出可放置区域。',
              onDragEnd: () => '已放下。',
              onDragCancel: () => '已取消排序。',
            },
          }}
        >
          <div ref={shortcutStage} className="shortcut-stage">
            <ShortcutPager
              initialPage={initialPage}
              initialCapacity={initialCapacity}
              items={items.map(previewItem)}
              revealItemId={expandedId}
              controlRef={paging}
              dragging={Boolean(drag || settlement)}
              pageEdge={pageEdge}
              onLayoutReady={dragController.onLayoutReady}
              disabled={busy || Boolean(drag) || Boolean(contextMenu) || Boolean(openFolder)}
            >
              {(pageItems, inactive) =>
                inactive ? (
                  <div className="links-grid">
                    {pageItems.map((item) => (
                      <ShortcutPreview key={item.id} item={item} />
                    ))}
                  </div>
                ) : (
                  <LinkGrid
                    {...gridProps}
                    items={pageItems}
                    containerId={null}
                    onAdd={() => setForm({ containerId: null })}
                  />
                )
              }
            </ShortcutPager>
            {panelFolder && (
              <div
                ref={folderExpansion}
                className={cn('folder-expansion', {
                  'is-open': Boolean(openFolder),
                  'is-exit-candidate': folderExitCandidate,
                  'is-compact-exit': compactFolderExit,
                })}
                inert={!openFolder}
                aria-hidden={!openFolder}
                style={folderPanelPosition ?? undefined}
              >
                {compactFolderExit && (
                  <div
                    className="folder-return-target"
                    data-folder-return-target
                    aria-hidden="true"
                  >
                    <FolderOpen size={14} aria-hidden="true" />
                    <span>拖回「{panelFolder.title}」继续内部排序</span>
                  </div>
                )}
                <div className="folder-expansion-clip">
                  <section
                    id="quick-links-folder-panel"
                    className="folder-panel"
                    aria-label={panelFolder.title}
                    onClick={(event) => {
                      if (
                        event.target instanceof Element &&
                        event.target.closest('a.link-anchor[href]')
                      )
                        closeFolder()
                    }}
                    onAuxClick={(event) => {
                      if (
                        event.button === 1 &&
                        event.target instanceof Element &&
                        event.target.closest('a.link-anchor[href]')
                      )
                        closeFolder()
                    }}
                  >
                    <div className="folder-panel-heading">
                      <div className="folder-heading-title">
                        <h3 tabIndex={-1}>{panelFolder.title}</h3>
                        <span>{panelFolder.children.length} 个网站</span>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => closeFolder()}
                        aria-label="收起文件夹"
                        disabled={busy || Boolean(drag)}
                      >
                        <ChevronUp size={18} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="folder-panel-content">
                      <LinkGrid
                        {...gridProps}
                        items={panelFolder.children.map(previewItem)}
                        containerId={panelFolder.id}
                        inactive={!openFolder}
                        onAdd={() => setForm({ containerId: panelFolder.id })}
                      />
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
          {createPortal(
            <DragOverlay
              className={cn(
                'shortcut-drag-overlay',
                preview?.ready && preview.intent.group && 'is-grouping',
              )}
              dropAnimation={null}
              zIndex={30}
            >
              {drag ? <ShortcutPreview item={drag.item} /> : null}
            </DragOverlay>,
            document.body,
          )}
        </DndContext>
      )}
      {/* Keep action feedback out of flow so clearing it never shifts the drag targets. */}
      <div
        className={cn(
          'drag-hint',
          (drag || actionMessage) && 'is-visible',
          preview?.ready && 'is-ready',
        )}
        aria-live="polite"
        role="status"
      >
        {hint}
      </div>
      {settlement && (
        <SettlingShortcut settlement={settlement} scope={scope} onDone={finishSettlement} />
      )}
      {menuVisible && contextMenu && menuItem && (
        <ShortcutContextMenu
          trigger={contextMenu.trigger}
          label={`${menuItem.title}的操作`}
          position={contextMenu.position}
          actions={menuActions}
          onClose={closeContextMenu}
        />
      )}
      {historyOpen &&
        createPortal(
          <Suspense fallback={null}>
            <HistoryPanel onClose={() => setHistoryOpen(false)} />
          </Suspense>,
          document.body,
        )}
      {form && (
        <LinkFormDialog
          open
          editLink={form.link}
          folders={folders}
          initialContainerId={form.containerId}
          onSubmit={handleSubmit}
          onAppearancePreview={(value) => {
            if (form.link)
              setAppearancePreview({ id: form.link.id, value: changedAppearance(form.link, value) })
          }}
          onClose={() => {
            setForm(null)
            setAppearancePreview(null)
          }}
        />
      )}
      {folderForm && (
        <FolderFormDialog
          folder={folderForm.folder}
          onClose={() => {
            setFolderForm(null)
            setAppearancePreview(null)
          }}
          onAppearancePreview={(value) => {
            if (folderForm.folder)
              setAppearancePreview({
                id: folderForm.folder.id,
                value: changedAppearance(folderForm.folder, value),
              })
          }}
          onSubmit={async (title, appearance) => {
            if (folderForm.folder)
              await renameFolder(
                folderForm.folder.id,
                title === folderForm.folder.title ? undefined : title,
                changedAppearance(folderForm.folder, appearance),
              )
            else {
              const id = await createFolder(title, appearance)
              paging.current?.reveal(id)
              setExpandedId(id)
              setClosedFolder(null)
            }
            setFolderForm(null)
            setAppearancePreview(null)
          }}
        />
      )}
      {deleteItem && (
        <Dialog
          open
          title={
            deleteItem.kind === 'link'
              ? '删除网站'
              : deleteItem.children.length
                ? '解散文件夹'
                : '删除空文件夹'
          }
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
                  : `确认删除空文件夹「${deleteItem.title}」？`}
            </p>
            {deleteError && (
              <p role="alert" className="form-error">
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
                onClick={() => {
                  setDeleting(true)
                  const operation =
                    deleteItem.kind === 'link'
                      ? removeLink(deleteItem.id)
                      : dissolveFolder(deleteItem.id)
                  void operation
                    .then(() => {
                      if (deleteItem.id === expandedId) {
                        setExpandedId(null)
                        setClosedFolder(null)
                      }
                      setDeleteItem(null)
                    })
                    .catch((reason: unknown) =>
                      setDeleteError(reason instanceof Error ? reason.message : '操作失败，请重试'),
                    )
                    .finally(() => setDeleting(false))
                }}
              >
                {deleting
                  ? '正在处理…'
                  : deleteItem.kind === 'folder' && deleteItem.children.length
                    ? '解散文件夹'
                    : '确认删除'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
