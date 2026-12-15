import { getDataRepository, type DataRepository } from '@/shared/services/data-repository'
import { prepareImage } from '@/shared/services/image-processing'
import { pendingOperations, type LatestOperations } from '@/shared/services/pending-operations'
import { normalizeLinkTitle, normalizeLinkUrl } from './link-url'
import { normalizeShortcutAppearance } from './shortcut-appearance'
import { isSvgIconFile, readSvgIconFile, sanitizeSvgIcon } from './svg-icon'
import {
  addLinkToContainer,
  createFolderItem,
  dissolveFolderById,
  findLinkLocation,
  mergeLinksIntoFolder,
  moveItemById,
  removeLinkById,
  renameFolderById,
  reorderItemsById,
  updateLinkById,
} from './link-operations'
import type {
  ContainerId,
  ImportLinksResult,
  MergeLinksInput,
  MoveItemInput,
  NewLinkInput,
  QuickLink,
  QuickLinkIconSource,
  QuickLinkItem,
  QuickLinkPatch,
  ShortcutAppearance,
} from '../types'

function normalizeFolderTitle(title: string): string {
  const value = title.trim()
  if (!value) throw new Error('请填写文件夹名称。')
  if (value.length > 80) throw new Error('文件夹名称不能超过 80 个字符。')
  return value
}

function linkUrls(items: readonly QuickLinkItem[]): Set<string> {
  const urls = new Set<string>()
  for (const item of items) {
    if (item.kind === 'folder') {
      for (const link of item.children) urls.add(link.url)
    } else urls.add(item.url)
  }
  return urls
}

export function createQuickLinksService(
  repository: DataRepository,
  transform: typeof prepareImage = prepareImage,
  operations: LatestOperations = pendingOperations,
) {
  async function clean(id?: string) {
    // Cleanup must never turn a successful save into a failure or delete a referenced image.
    try {
      await repository.removeUnusedAsset(id)
    } catch {
      /* Keep the unreferenced Blob if storage is unavailable. */
    }
  }

  return {
    async addLink(
      title: string,
      url: string,
      iconFile?: File,
      containerId: ContainerId = null,
      appearance?: Partial<ShortcutAppearance>,
      autoIconSvg?: string,
    ): Promise<string> {
      const link: QuickLink = {
        ...normalizeShortcutAppearance(appearance),
        kind: 'link',
        id: crypto.randomUUID(),
        title: normalizeLinkTitle(title),
        url: normalizeLinkUrl(url),
        iconSource: iconFile ? 'custom' : 'auto',
        order: 0,
      }
      let assetId: string | undefined
      let iconSvg: string | undefined
      let committed = false
      try {
        if (iconFile) {
          if (isSvgIconFile(iconFile)) iconSvg = await readSvgIconFile(iconFile)
          else assetId = await repository.assets.put(await transform(iconFile, 'icon'))
        } else if (autoIconSvg) {
          iconSvg = sanitizeSvgIcon(autoIconSvg)
        }
        await repository.updateQuickLinks((items) =>
          addLinkToContainer(
            items,
            {
              ...link,
              ...(iconSvg ? { iconSvg } : {}),
              ...(assetId ? { iconAssetId: assetId } : {}),
            },
            containerId,
          ),
        )
        committed = true
        return link.id
      } finally {
        if (!committed) await clean(assetId)
      }
    },
    async addLinks(
      links: readonly NewLinkInput[],
      containerId: ContainerId = null,
    ): Promise<ImportLinksResult> {
      const prepared: NewLinkInput[] = []
      let invalid = 0
      for (const input of links) {
        try {
          prepared.push({
            title: normalizeLinkTitle(input.title),
            url: normalizeLinkUrl(input.url),
          })
        } catch {
          invalid += 1
        }
      }
      let added = 0
      let duplicates = 0
      await repository.updateQuickLinks((items) => {
        let next = [...items]
        const existing = linkUrls(items)
        for (const input of prepared) {
          if (existing.has(input.url)) {
            duplicates += 1
            continue
          }
          next = addLinkToContainer(
            next,
            {
              ...normalizeShortcutAppearance(undefined),
              kind: 'link',
              id: crypto.randomUUID(),
              title: input.title,
              url: input.url,
              iconSource: 'auto',
              order: 0,
            },
            containerId,
          )
          existing.add(input.url)
          added += 1
        }
        return next
      })
      return { added, duplicates, invalid }
    },
    async updateLink(id: string, patch: QuickLinkPatch): Promise<void> {
      const iconMutation = patch.iconFile !== undefined || patch.autoIconSvg !== undefined
      const isCurrent = iconMutation ? operations.begin(`icon:${id}`) : () => true
      const updates: {
        title?: string
        url?: string
        iconAssetId?: string
        iconSvg?: string
        iconSource?: QuickLinkIconSource
        backgroundColor?: string
        iconSize?: number
        fontSize?: number
      } = {}
      const appearance = normalizeShortcutAppearance(patch)
      if (patch.backgroundColor !== undefined) updates.backgroundColor = appearance.backgroundColor
      if (patch.iconSize !== undefined) updates.iconSize = appearance.iconSize
      if (patch.fontSize !== undefined) updates.fontSize = appearance.fontSize
      if (patch.title !== undefined) updates.title = normalizeLinkTitle(patch.title)
      if (patch.url !== undefined) updates.url = normalizeLinkUrl(patch.url)
      let assetId: string | undefined
      let oldAssetId: string | undefined
      let iconChanged = iconMutation
      let committed = false
      let applied = false
      try {
        if (patch.iconFile) {
          if (isSvgIconFile(patch.iconFile)) {
            updates.iconSvg = await readSvgIconFile(patch.iconFile)
          } else {
            const blob = await transform(patch.iconFile, 'icon')
            if (!isCurrent()) return
            assetId = await repository.assets.put(blob)
            updates.iconSvg = undefined
          }
          updates.iconAssetId = assetId
          updates.iconSource = 'custom'
        } else if (patch.iconFile === null) {
          updates.iconAssetId = undefined
          updates.iconSvg = undefined
          updates.iconSource = 'auto'
        } else if (patch.autoIconSvg !== undefined) {
          updates.iconAssetId = undefined
          updates.iconSvg = patch.autoIconSvg ? sanitizeSvgIcon(patch.autoIconSvg) : undefined
          updates.iconSource = 'auto'
        }
        if (!isCurrent()) return
        await repository.updateQuickLinks((items) => {
          const location = findLinkLocation(items, id)
          oldAssetId = location?.link.iconAssetId
          const nextUpdates = { ...updates }
          // Older releases cached downloaded icons. Editing drops only that cache;
          // assets without a source field remain user-uploaded icons.
          if (location?.link.iconSource === 'auto' && patch.iconFile === undefined && oldAssetId) {
            nextUpdates.iconAssetId = undefined
            iconChanged = true
          }
          let next = updateLinkById(items, id, nextUpdates)
          if (patch.containerId !== undefined && location) {
            if (
              patch.expectedContainerId !== undefined &&
              location.containerId !== patch.expectedContainerId
            ) {
              throw new Error('网站的位置已在其它标签页更改，请重试。')
            }
            if (location.containerId !== patch.containerId) {
              next = moveItemById(next, {
                itemId: id,
                sourceContainerId: location.containerId,
                targetContainerId: patch.containerId,
              })
            }
          }
          applied = true
          return next
        }, isCurrent)
        committed = applied
        if (committed && iconChanged) await clean(oldAssetId)
      } catch (error) {
        if (isCurrent()) throw error
      } finally {
        if (!committed) await clean(assetId)
      }
    },
    async removeLink(id: string): Promise<void> {
      operations.cancel(`icon:${id}`)
      let assetId: string | undefined
      await repository.updateQuickLinks((items) => {
        assetId = findLinkLocation(items, id)?.link.iconAssetId
        return removeLinkById(items, id)
      })
      await clean(assetId)
    },
    async reorderItems(containerId: ContainerId, activeId: string, overId: string): Promise<void> {
      await repository.updateQuickLinks((items) =>
        reorderItemsById(items, containerId, activeId, overId),
      )
    },
    async createFolder(title: string, appearance?: Partial<ShortcutAppearance>): Promise<string> {
      const name = normalizeFolderTitle(title)
      const id = crypto.randomUUID()
      await repository.updateQuickLinks((items) => createFolderItem(items, id, name, appearance))
      return id
    },
    async renameFolder(
      id: string,
      title?: string,
      appearance?: Partial<ShortcutAppearance>,
    ): Promise<void> {
      const name = title === undefined ? undefined : normalizeFolderTitle(title)
      await repository.updateQuickLinks((items) => renameFolderById(items, id, name, appearance))
    },
    async dissolveFolder(id: string): Promise<void> {
      await repository.updateQuickLinks((items) => dissolveFolderById(items, id))
    },
    async moveItem(input: MoveItemInput): Promise<void> {
      await repository.updateQuickLinks((items) => moveItemById(items, input))
    },
    async mergeLinks(input: MergeLinksInput): Promise<string> {
      const id = crypto.randomUUID()
      await repository.updateQuickLinks((items) => mergeLinksIntoFolder(items, input, id))
      return id
    },
  }
}

let quickLinksService: ReturnType<typeof createQuickLinksService> | undefined
export function getQuickLinksService() {
  quickLinksService ??= createQuickLinksService(getDataRepository())
  return quickLinksService
}
