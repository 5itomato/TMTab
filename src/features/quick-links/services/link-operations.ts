import { asRecord, isAssetId } from '@/shared/services/settings-model'
import { normalizeShortcutAppearance } from './shortcut-appearance'
import { sanitizeSvgIcon } from './svg-icon'
import type {
  ContainerId,
  MergeLinksInput,
  MoveItemInput,
  QuickLink,
  QuickLinkFolder,
  QuickLinkIconSource,
  QuickLinkItem,
  ShortcutAppearance,
} from '../types'

const invalidRecord = () => new Error('网站列表格式无效，原始记录已保留，请重试。')
const missingLink = () => new Error('这个网站已在其它标签页删除，请重新添加。')
const changedLocation = () => new Error('网站的位置已在其它标签页更改，请重试。')

function reindex<T extends QuickLinkItem>(items: readonly T[]): T[] {
  return items.map((item, order) => ({ ...item, order }))
}

export function getLinkIconSource(
  link: Pick<QuickLink, 'iconAssetId' | 'iconSvg' | 'iconSource'>,
): QuickLinkIconSource {
  return link.iconSource ?? (link.iconAssetId || link.iconSvg ? 'custom' : 'auto')
}

/** Legacy arrays are repaired without losing editable URLs; versioned records are validated. */
export function normalizeQuickLinks(value: unknown): QuickLinkItem[] {
  if (value === undefined) return []
  const versioned = !Array.isArray(value)
  const record = asRecord(value)
  if (versioned && typeof record.schemaVersion === 'number' && record.schemaVersion > 2) {
    throw new Error('这些网站来自更新版本的 TMTab，请更新扩展后再试。')
  }
  if (versioned && (record.schemaVersion !== 2 || !Array.isArray(record.items))) {
    throw invalidRecord()
  }
  const source: unknown[] = Array.isArray(value) ? value : (record.items as unknown[])
  const seen = new Set<string>()

  function normalizeItem(value: unknown, index: number, parentPath: string): QuickLinkItem {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalidRecord()
    const item = asRecord(value)
    const isFolder = item.kind === 'folder'
    if (item.kind !== undefined && item.kind !== 'link' && !isFolder) throw invalidRecord()
    if (isFolder && (parentPath !== '' || !Array.isArray(item.children))) throw invalidRecord()
    if (
      versioned &&
      (typeof item.id !== 'string' ||
        !item.id ||
        seen.has(item.id) ||
        typeof item.title !== 'string' ||
        typeof item.order !== 'number' ||
        !Number.isFinite(item.order) ||
        item.kind === undefined ||
        (!isFolder && typeof item.url !== 'string') ||
        (!isFolder && item.iconAssetId !== undefined && !isAssetId(item.iconAssetId)) ||
        (!isFolder && item.iconSvg !== undefined && typeof item.iconSvg !== 'string') ||
        (!isFolder &&
          item.iconSource !== undefined &&
          item.iconSource !== 'auto' &&
          item.iconSource !== 'custom'))
    ) {
      throw invalidRecord()
    }
    const baseId =
      typeof item.id === 'string' && item.id ? item.id : `legacy-link-${parentPath}${index}`
    let id = baseId
    let suffix = 0
    while (seen.has(id)) {
      id = `${baseId}-${parentPath}${index}-${suffix}`
      suffix += 1
    }
    seen.add(id)
    const common = {
      ...normalizeShortcutAppearance(item),
      id,
      title: typeof item.title === 'string' ? item.title : isFolder ? '新建文件夹' : '未命名网站',
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : index,
    }
    if (isFolder) {
      const children = (item.children as unknown[]).map((child, childIndex) => {
        const normalized = normalizeItem(child, childIndex, `${index}-`)
        if (normalized.kind !== 'link') throw invalidRecord()
        return normalized
      })
      return {
        ...common,
        kind: 'folder',
        children: reindex(children.sort((a, b) => a.order - b.order)),
      }
    }
    return {
      ...common,
      kind: 'link',
      // Invalid legacy URLs stay editable. Only HTTP(S) anchors may navigate.
      url: typeof item.url === 'string' ? item.url : '',
      ...(isAssetId(item.iconAssetId) ? { iconAssetId: item.iconAssetId } : {}),
      ...(item.iconSvg !== undefined ? { iconSvg: sanitizeSvgIcon(item.iconSvg as string) } : {}),
      ...(item.iconSource === 'auto' || item.iconSource === 'custom'
        ? { iconSource: item.iconSource }
        : {}),
    }
  }

  return reindex(
    source.map((item, index) => normalizeItem(item, index, '')).sort((a, b) => a.order - b.order),
  )
}

export interface LinkLocation {
  readonly link: QuickLink
  readonly containerId: ContainerId
  readonly index: number
}

export function findLinkLocation(
  items: readonly QuickLinkItem[],
  id: string,
): LinkLocation | undefined {
  for (const [index, item] of items.entries()) {
    if (item.kind === 'link') {
      if (item.id === id) return { link: item, containerId: null, index }
    } else {
      const childIndex = item.children.findIndex((link) => link.id === id)
      if (childIndex !== -1)
        return { link: item.children[childIndex], containerId: item.id, index: childIndex }
    }
  }
}

export function findItem(items: readonly QuickLinkItem[], id: string): QuickLinkItem | undefined {
  return items.find((item) => item.id === id) ?? findLinkLocation(items, id)?.link
}

export function getContainerItems(
  items: readonly QuickLinkItem[],
  containerId: ContainerId,
): readonly QuickLinkItem[] {
  if (containerId === null) return items
  const folder = items.find((item) => item.id === containerId && item.kind === 'folder')
  return folder?.kind === 'folder' ? folder.children : []
}

function requireFolder(items: readonly QuickLinkItem[], id: string): QuickLinkFolder {
  const item = items.find((item) => item.id === id)
  if (!item || item.kind !== 'folder') {
    throw new Error('这个文件夹已在其它标签页更改或解散，请重试。')
  }
  return item
}

function requireContainer(
  items: readonly QuickLinkItem[],
  containerId: ContainerId,
): readonly QuickLinkItem[] {
  return containerId === null ? items : requireFolder(items, containerId).children
}

function replaceContainer(
  items: readonly QuickLinkItem[],
  containerId: ContainerId,
  children: readonly QuickLinkItem[],
): QuickLinkItem[] {
  if (containerId === null) return reindex(children)
  requireFolder(items, containerId)
  const links = children.map((item) => {
    if (item.kind !== 'link') throw new Error('文件夹内不能再创建文件夹。')
    return item
  })
  return items.map((item) =>
    item.id === containerId && item.kind === 'folder'
      ? { ...item, children: reindex(links) }
      : item,
  )
}

export function addLinkToContainer(
  items: readonly QuickLinkItem[],
  link: QuickLink,
  containerId: ContainerId,
): QuickLinkItem[] {
  if (findItem(items, link.id)) throw new Error('网站标识重复，请重试。')
  return replaceContainer(items, containerId, [...requireContainer(items, containerId), link])
}

export function removeLinkById(items: readonly QuickLinkItem[], id: string): QuickLinkItem[] {
  const location = findLinkLocation(items, id)
  if (!location) return [...items]
  return replaceContainer(
    items,
    location.containerId,
    getContainerItems(items, location.containerId).filter((item) => item.id !== id),
  )
}

export function updateLinkById(
  items: readonly QuickLinkItem[],
  id: string,
  patch: Partial<
    Pick<QuickLink, 'title' | 'url' | 'iconAssetId' | 'iconSvg' | 'iconSource'> & ShortcutAppearance
  >,
): QuickLinkItem[] {
  const location = findLinkLocation(items, id)
  if (!location) throw missingLink()
  return replaceContainer(
    items,
    location.containerId,
    getContainerItems(items, location.containerId).map((item) =>
      item.id === id ? { ...location.link, ...patch } : item,
    ),
  )
}

export function reorderItemsById(
  items: readonly QuickLinkItem[],
  containerId: ContainerId,
  activeId: string,
  overId: string,
): QuickLinkItem[] {
  const children = requireContainer(items, containerId)
  const activeIndex = children.findIndex((item) => item.id === activeId)
  const overIndex = children.findIndex((item) => item.id === overId)
  if (activeIndex === -1 || overIndex === -1 || activeIndex === overIndex) return [...items]
  const next = [...children]
  const [moved] = next.splice(activeIndex, 1)
  next.splice(overIndex, 0, moved)
  return replaceContainer(items, containerId, next)
}

export function moveItemById(
  items: readonly QuickLinkItem[],
  { itemId, sourceContainerId, targetContainerId, targetId, placement = 'before' }: MoveItemInput,
): QuickLinkItem[] {
  const source = requireContainer(items, sourceContainerId)
  const item = source.find((candidate) => candidate.id === itemId)
  if (!item) {
    if (findItem(items, itemId)) throw changedLocation()
    throw missingLink()
  }
  const destination = requireContainer(items, targetContainerId)
  if (item.kind === 'folder' && targetContainerId !== null)
    throw new Error('文件夹内不能再创建文件夹。')
  if (targetId === itemId && sourceContainerId === targetContainerId) return [...items]
  if (targetId !== undefined && !destination.some((candidate) => candidate.id === targetId))
    throw new Error('放置目标已在其它标签页更改，请重试。')

  const removed = replaceContainer(
    items,
    sourceContainerId,
    source.filter((candidate) => candidate.id !== itemId),
  )
  const next = [...requireContainer(removed, targetContainerId)]
  const targetIndex =
    targetId === undefined ? next.length : next.findIndex((item) => item.id === targetId)
  next.splice(targetIndex + (targetId !== undefined && placement === 'after' ? 1 : 0), 0, item)
  return replaceContainer(removed, targetContainerId, next)
}

export function createFolderItem(
  items: readonly QuickLinkItem[],
  id: string,
  title: string,
  appearance?: Partial<ShortcutAppearance>,
): QuickLinkItem[] {
  if (findItem(items, id)) throw new Error('文件夹标识重复，请重试。')
  return [
    ...items,
    {
      ...normalizeShortcutAppearance(appearance),
      kind: 'folder',
      id,
      title,
      order: items.length,
      children: [],
    },
  ]
}

export function renameFolderById(
  items: readonly QuickLinkItem[],
  id: string,
  title?: string,
  appearance?: Partial<ShortcutAppearance>,
): QuickLinkItem[] {
  requireFolder(items, id)
  return items.map((item) =>
    item.id === id
      ? {
          ...item,
          ...(title !== undefined ? { title } : {}),
          ...normalizeShortcutAppearance({ ...item, ...appearance }),
        }
      : item,
  )
}

export function dissolveFolderById(items: readonly QuickLinkItem[], id: string): QuickLinkItem[] {
  const folder = requireFolder(items, id)
  return reindex(items.flatMap((item) => (item.id === id ? [...folder.children] : [item])))
}

export function mergeLinksIntoFolder(
  items: readonly QuickLinkItem[],
  { activeId, sourceContainerId, targetId }: MergeLinksInput,
  folderId: string,
): QuickLinkItem[] {
  const active = findLinkLocation(items, activeId)
  if (!active) throw missingLink()
  if (active.containerId !== sourceContainerId) throw changedLocation()
  const target = items.find((item) => item.id === targetId)
  if (!target || target.kind !== 'link') throw new Error('合并目标已在其它标签页更改，请重试。')
  if (activeId === targetId) throw new Error('请选择两个不同的网站来创建文件夹。')
  if (findItem(items, folderId)) throw new Error('文件夹标识重复，请重试。')

  const removed = removeLinkById(items, activeId)
  return reindex(
    removed.map((item) =>
      item.id === targetId
        ? {
            ...normalizeShortcutAppearance(undefined),
            kind: 'folder' as const,
            id: folderId,
            title: '新建文件夹',
            order: item.order,
            children: reindex([target, active.link]),
          }
        : item,
    ),
  )
}
