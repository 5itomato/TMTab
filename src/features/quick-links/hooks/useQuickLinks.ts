import { useEffect, useSyncExternalStore } from 'react'
import { quickLinksResource } from '@/shared/services/app-data'
import { getQuickLinksService } from '../services/quick-links-data'
import type {
  ContainerId,
  ImportLinksResult,
  MergeLinksInput,
  MoveItemInput,
  NewLinkInput,
  QuickLinkItem,
  QuickLinkPatch,
  ShortcutAppearance,
} from '../types'

interface UseQuickLinksResult {
  readonly items: readonly QuickLinkItem[]
  readonly isLoading: boolean
  readonly isSaving: boolean
  readonly error: string | null
  readonly addLink: (
    title: string,
    url: string,
    customIconFile?: File,
    containerId?: ContainerId,
    appearance?: Partial<ShortcutAppearance>,
    autoIconSvg?: string,
  ) => Promise<string>
  readonly updateLink: (id: string, updates: QuickLinkPatch) => Promise<void>
  readonly addLinks: (
    links: readonly NewLinkInput[],
    containerId?: ContainerId,
  ) => Promise<ImportLinksResult>
  readonly removeLink: (id: string) => Promise<void>
  readonly reorderItems: (
    containerId: ContainerId,
    activeId: string,
    overId: string,
  ) => Promise<void>
  readonly createFolder: (
    title: string,
    appearance?: Partial<ShortcutAppearance>,
  ) => Promise<string>
  readonly renameFolder: (
    id: string,
    title?: string,
    appearance?: Partial<ShortcutAppearance>,
  ) => Promise<void>
  readonly dissolveFolder: (id: string) => Promise<void>
  readonly moveItem: (input: MoveItemInput) => Promise<void>
  readonly mergeLinks: (input: MergeLinksInput) => Promise<string>
  readonly retry: () => Promise<void>
}

const addLink = (
  title: string,
  url: string,
  file?: File,
  containerId?: ContainerId,
  appearance?: Partial<ShortcutAppearance>,
  autoIconSvg?: string,
) =>
  quickLinksResource.run(() =>
    getQuickLinksService().addLink(title, url, file, containerId, appearance, autoIconSvg),
  )
const updateLink = (id: string, patch: QuickLinkPatch) =>
  quickLinksResource.run(() => getQuickLinksService().updateLink(id, patch))
const addLinks = (links: readonly NewLinkInput[], containerId?: ContainerId) =>
  quickLinksResource.run(() => getQuickLinksService().addLinks(links, containerId))
const removeLink = (id: string) =>
  quickLinksResource.run(() => getQuickLinksService().removeLink(id))
const reorderItems = (containerId: ContainerId, activeId: string, overId: string) =>
  quickLinksResource.run(() => getQuickLinksService().reorderItems(containerId, activeId, overId))
const createFolder = (title: string, appearance?: Partial<ShortcutAppearance>) =>
  quickLinksResource.run(() => getQuickLinksService().createFolder(title, appearance))
const renameFolder = (id: string, title?: string, appearance?: Partial<ShortcutAppearance>) =>
  quickLinksResource.run(() => getQuickLinksService().renameFolder(id, title, appearance))
const dissolveFolder = (id: string) =>
  quickLinksResource.run(() => getQuickLinksService().dissolveFolder(id))
const moveItem = (input: MoveItemInput) =>
  quickLinksResource.run(() => getQuickLinksService().moveItem(input))
const mergeLinks = (input: MergeLinksInput) =>
  quickLinksResource.run(() => getQuickLinksService().mergeLinks(input))

export function useQuickLinks(): UseQuickLinksResult {
  const snapshot = useSyncExternalStore(
    quickLinksResource.subscribe,
    quickLinksResource.getSnapshot,
  )
  useEffect(() => {
    void quickLinksResource.ensureLoaded()
  }, [])
  return {
    items: snapshot.value,
    isLoading: snapshot.isLoading,
    isSaving: snapshot.isSaving,
    error: snapshot.error,
    addLink,
    updateLink,
    addLinks,
    removeLink,
    reorderItems,
    createFolder,
    renameFolder,
    dissolveFolder,
    moveItem,
    mergeLinks,
    retry: quickLinksResource.retry,
  }
}
