import type { Settings, SettingsPatch } from '@/shared/types/settings'
import {
  DEFAULT_WORKSPACE_LAYOUT,
  WORKSPACE_WIDGETS,
  normalizeWorkspaceLayout,
  supportsZone,
} from './registry'
import type { LayoutSnapshot, SavedLayout, WorkspaceWidgetId, WorkspaceZone } from './types'

export const MAX_SAVED_LAYOUTS = 8
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
const fail = (): never => {
  throw new Error('备份中的布局格式、范围或引用无效。')
}
const exactKeys = (value: Record<string, unknown>, names: readonly string[]) => {
  if (Object.keys(value).length !== names.length || names.some((name) => !(name in value))) fail()
}
const validNumber = (value: unknown, min: number, max: number) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail()
}
export function validateWorkspaceLayout(value: unknown) {
  const source = object(value)
  const legacy = !('weather' in source)
  const ids = WORKSPACE_WIDGETS.filter(({ id }) => !legacy || id !== 'weather').map(({ id }) => id)
  exactKeys(source, [
    'version',
    'order',
    'zones',
    'clock',
    'date',
    'linksWidth',
    ...(legacy ? [] : ['weather']),
  ])
  if (
    source.version !== 1 ||
    !Array.isArray(source.order) ||
    source.order.length !== ids.length ||
    new Set(source.order).size !== ids.length ||
    ids.some((id) => !(source.order as unknown[]).includes(id))
  )
    fail()
  const zones = object(source.zones)
  exactKeys(zones, ids)
  for (const id of ids) if (!supportsZone(id, zones[id])) fail()
  for (const id of (legacy ? ['clock', 'date'] : ['clock', 'date', 'weather']) as (
    | 'clock'
    | 'date'
    | 'weather'
  )[]) {
    const text = object(source[id])
    exactKeys(text, ['size', 'opacity'])
    validNumber(text.size, id === 'clock' ? 40 : 12, id === 'clock' ? 160 : id === 'date' ? 36 : 28)
    validNumber(text.opacity, 0, 1)
  }
  validNumber(source.linksWidth, 280, 1440)
  return normalizeWorkspaceLayout(source)
}
function name(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || [...value.trim()].length > 32)
    throw new Error('布局名称须为 1–32 个字符。')
  return value.trim()
}
function id(value: unknown): value is string {
  return typeof value === 'string' && /^layout:[a-z\d_-]{1,80}$/i.test(value)
}
function validateSnapshot(value: unknown): LayoutSnapshot {
  const source = object(value)
  const layout = validateWorkspaceLayout(source.layout)
  const legacy = !('weather' in object(source.layout))
  if (!legacy && typeof source.showWeather !== 'boolean') fail()
  if (legacy && 'showWeather' in source) fail()
  for (const key of ['showClock', 'showDate', 'showSearch', 'showQuickLinks'])
    if (typeof source[key] !== 'boolean') fail()
  const search = object(source.search)
  exactKeys(search, ['width', 'height', 'opacity'])
  validNumber(search.width, 280, 960)
  validNumber(search.height, 44, 88)
  validNumber(search.opacity, 0, 1)
  const shortcuts = object(source.shortcuts)
  exactKeys(shortcuts, ['size', 'opacity'])
  validNumber(shortcuts.size, 32, 96)
  validNumber(shortcuts.opacity, 0, 1)
  return {
    layout,
    showClock: source.showClock as boolean,
    showDate: source.showDate as boolean,
    showSearch: source.showSearch as boolean,
    showQuickLinks: source.showQuickLinks as boolean,
    showWeather: legacy ? false : (source.showWeather as boolean),
    search: {
      width: search.width as number,
      height: search.height as number,
      opacity: search.opacity as number,
    },
    shortcuts: {
      size: shortcuts.size as number,
      opacity: shortcuts.opacity as number,
    },
  }
}
export function validateSavedLayouts(value: unknown): readonly SavedLayout[] {
  if (!Array.isArray(value) || value.length > MAX_SAVED_LAYOUTS) return fail()
  const ids = new Set<string>()
  return value.map((value) => {
    const source = object(value)
    exactKeys(source, [
      'id',
      'name',
      'layout',
      'showClock',
      'showDate',
      'showSearch',
      'showQuickLinks',
      ...('weather' in object(source.layout) ? ['showWeather'] : []),
      'search',
      'shortcuts',
    ])
    if (!id(source.id) || ids.has(source.id)) return fail()
    ids.add(source.id)
    return { ...validateSnapshot(source), id: source.id, name: name(source.name) }
  })
}
export function normalizeLayoutProfiles(value: unknown, selected: unknown) {
  const profiles: SavedLayout[] = []
  if (Array.isArray(value))
    for (const candidate of value) {
      try {
        const [profile] = validateSavedLayouts([candidate])
        if (profiles.length < MAX_SAVED_LAYOUTS && !profiles.some(({ id }) => id === profile.id))
          profiles.push(profile)
      } catch {
        /* Render safe valid profiles without rewriting the persisted raw record. */
      }
    }
  return {
    savedLayouts: profiles,
    selectedLayoutId: profiles.some(({ id }) => id === selected) ? (selected as string) : null,
  }
}
export function validateLayoutSettings(source: Record<string, unknown>): void {
  const present = ['workspaceLayout', 'savedLayouts', 'selectedLayoutId'].filter(
    (key) => source[key] !== undefined,
  )
  if (!present.length) return
  if (present.length !== 3) fail()
  validateWorkspaceLayout(source.workspaceLayout)
  const search = object(source.searchAppearance)
  validNumber(search.width, 280, 960)
  validNumber(search.height, 44, 88)
  validNumber(search.opacity, 0, 1)
  const shortcuts = object(source.shortcutAppearance)
  validNumber(shortcuts.size, 32, 96)
  validNumber(shortcuts.opacity, 0, 1)
  const profiles = validateSavedLayouts(source.savedLayouts)
  if (
    source.selectedLayoutId !== null &&
    !profiles.some(({ id }) => id === source.selectedLayoutId)
  )
    fail()
}
export function captureLayout(current: Settings): LayoutSnapshot {
  return {
    layout: structuredClone(current.workspaceLayout),
    showClock: current.showClock,
    showDate: current.showDate,
    showSearch: current.showSearch,
    showQuickLinks: current.showQuickLinks,
    showWeather: current.showWeather,
    search: {
      width: current.searchAppearance.width,
      height: current.searchAppearance.height,
      opacity: current.searchAppearance.opacity,
    },
    shortcuts: {
      size: current.shortcutAppearance.size,
      opacity: current.shortcutAppearance.opacity,
    },
  }
}
export function moveWidget(
  current: Settings,
  widget: WorkspaceWidgetId,
  zone: WorkspaceZone,
  before?: WorkspaceWidgetId,
): SettingsPatch {
  if (!supportsZone(widget, zone)) throw new Error('这个组件不能移到所选区域。')
  const layout = current.workspaceLayout
  const order = layout.order.filter((id) => id !== widget)
  const index = before && before !== widget ? order.indexOf(before) : -1
  order.splice(index < 0 ? order.length : index, 0, widget)
  return { workspaceLayout: { ...layout, zones: { ...layout.zones, [widget]: zone }, order } }
}
export function configureWidget(
  current: Settings,
  widget: WorkspaceWidgetId,
  values: { size?: number; opacity?: number; height?: number },
): SettingsPatch {
  if (widget === 'clock' || widget === 'date' || widget === 'weather')
    return {
      workspaceLayout: normalizeWorkspaceLayout({
        ...current.workspaceLayout,
        [widget]: { ...current.workspaceLayout[widget], ...values },
      }),
    }
  if (widget === 'search')
    return {
      searchAppearance: {
        ...(values.size === undefined ? {} : { width: values.size }),
        ...(values.height === undefined ? {} : { height: values.height }),
        ...(values.opacity === undefined ? {} : { opacity: values.opacity }),
      },
    }
  return {
    ...(values.size === undefined
      ? {}
      : {
          workspaceLayout: normalizeWorkspaceLayout({
            ...current.workspaceLayout,
            linksWidth: values.size,
          }),
        }),
    ...(values.opacity === undefined ? {} : { shortcutAppearance: { opacity: values.opacity } }),
  }
}
export function resolveWidgetPlacement(
  layout: Settings['workspaceLayout'],
  widget: WorkspaceWidgetId,
  zone: WorkspaceZone,
  target?: WorkspaceWidgetId,
  after = false,
): { zone: WorkspaceZone; before?: WorkspaceWidgetId } | null {
  if (!supportsZone(widget, zone) || target === widget) return null
  const peers = layout.order.filter((id) => id !== widget && layout.zones[id] === zone)
  const index = target ? peers.indexOf(target) : -1
  return { zone, ...(index < 0 ? {} : { before: after ? peers[index + 1] : peers[index] }) }
}
export function saveLayout(
  current: Settings,
  profileId: string,
  profileName: string,
): SettingsPatch {
  if (current.savedLayouts.length >= MAX_SAVED_LAYOUTS)
    throw new Error('最多保存 8 个布局方案；移除一个后可继续保存。')
  if (!id(profileId) || current.savedLayouts.some(({ id }) => id === profileId))
    throw new Error('布局标识无效或已存在。')
  return {
    savedLayouts: [
      ...current.savedLayouts,
      { ...captureLayout(current), id: profileId, name: name(profileName) },
    ],
    selectedLayoutId: profileId,
  }
}
function find(current: Settings, profileId: string) {
  const profile = current.savedLayouts.find(({ id }) => id === profileId)
  if (!profile) throw new Error('这个布局已在其他标签页移除，请重新选择。')
  return profile
}
export function updateLayout(
  current: Settings,
  profileId: string,
  profileName: string,
): SettingsPatch {
  find(current, profileId)
  return {
    savedLayouts: current.savedLayouts.map((profile) =>
      profile.id === profileId
        ? { ...captureLayout(current), id: profileId, name: name(profileName) }
        : profile,
    ),
    selectedLayoutId: profileId,
  }
}
export function applyLayout(current: Settings, profileId: string): SettingsPatch {
  const {
    layout,
    search,
    shortcuts,
    showClock,
    showDate,
    showSearch,
    showQuickLinks,
    showWeather,
  } = find(current, profileId)
  return {
    workspaceLayout: layout,
    searchAppearance: search,
    shortcutAppearance: shortcuts,
    showClock,
    showDate,
    showSearch,
    showQuickLinks,
    showWeather,
    selectedLayoutId: profileId,
  }
}
export function removeLayout(current: Settings, profileId: string): SettingsPatch {
  return {
    savedLayouts: current.savedLayouts.filter(({ id }) => id !== profileId),
    selectedLayoutId: current.selectedLayoutId === profileId ? null : current.selectedLayoutId,
  }
}
export function isLayoutModified(current: Settings): boolean {
  const profile = current.savedLayouts.find(({ id }) => id === current.selectedLayoutId)
  if (!profile) return false
  const snapshot = validateSnapshot(profile)
  return JSON.stringify(captureLayout(current)) !== JSON.stringify(snapshot)
}
export function resetLayout(): SettingsPatch {
  return {
    workspaceLayout: DEFAULT_WORKSPACE_LAYOUT,
    showClock: true,
    showDate: true,
    showSearch: true,
    showQuickLinks: true,
    showWeather: false,
    searchAppearance: { width: 640, height: 56, opacity: 1 },
    shortcutAppearance: { size: 52, opacity: 1 },
  }
}
