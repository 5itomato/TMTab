import { boundedNumber as number } from '@/shared/utils/bounded-number'
import { asRecord as record } from '@/shared/utils/as-record'
import type { WorkspaceLayout, WorkspaceWidgetId, WorkspaceZone } from './types'

export const WORKSPACE_WIDGETS = [
  {
    id: 'clock',
    label: '时间',
    visibility: 'showClock',
    zones: ['hero', 'workspace'],
    size: { min: 40, max: 160 },
    defaultSize: 104,
  },
  {
    id: 'date',
    label: '日期',
    visibility: 'showDate',
    zones: ['hero', 'workspace'],
    size: { min: 12, max: 36 },
    defaultSize: 17,
  },
  {
    id: 'weather',
    label: '天气',
    visibility: 'showWeather',
    zones: ['hero', 'workspace'],
    size: { min: 12, max: 28 },
    defaultSize: 16,
  },
  {
    id: 'search',
    label: '搜索框',
    visibility: 'showSearch',
    zones: ['hero', 'workspace'],
    size: { min: 280, max: 960 },
    defaultSize: 640,
  },
  {
    id: 'links',
    label: '常用网站',
    visibility: 'showQuickLinks',
    zones: ['workspace'],
    size: { min: 280, max: 1440 },
    defaultSize: 1440,
  },
] as const

export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayout = {
  version: 1,
  order: ['clock', 'date', 'weather', 'search', 'links'],
  zones: { clock: 'hero', date: 'hero', weather: 'hero', search: 'hero', links: 'workspace' },
  clock: { size: 104, opacity: 1 },
  date: { size: 17, opacity: 1 },
  weather: { size: 16, opacity: 1 },
  linksWidth: 1440,
}
export const isWidgetId = (value: unknown): value is WorkspaceWidgetId =>
  DEFAULT_WORKSPACE_LAYOUT.order.includes(value as WorkspaceWidgetId)
export const supportsZone = (id: WorkspaceWidgetId, zone: unknown): zone is WorkspaceZone =>
  zone === 'workspace' || (zone === 'hero' && id !== 'links')

/** Small active projection shared with the synchronous bootstrap; profiles stay deferred. */
export function normalizeWorkspaceLayout(value: unknown): WorkspaceLayout {
  const source = record(value)
  const zones = record(source.zones)
  const order = Array.isArray(source.order) ? source.order.filter(isWidgetId) : []
  // Legacy order stays intact; weather is inserted after date without moving old peers.
  if (order.length && !order.includes('weather'))
    order.splice(order.indexOf('date') + 1, 0, 'weather')
  const text = (id: 'clock' | 'date' | 'weather', min: number, max: number) => {
    const value = record(source[id])
    return {
      size: number(value.size, min, max, DEFAULT_WORKSPACE_LAYOUT[id].size),
      opacity: number(value.opacity, 0, 1, 1),
    }
  }
  return {
    version: 1,
    order: [...new Set([...order, ...DEFAULT_WORKSPACE_LAYOUT.order])],
    zones: Object.fromEntries(
      DEFAULT_WORKSPACE_LAYOUT.order.map((id) => [
        id,
        supportsZone(id, zones[id]) ? zones[id] : DEFAULT_WORKSPACE_LAYOUT.zones[id],
      ]),
    ) as WorkspaceLayout['zones'],
    clock: text('clock', 40, 160),
    date: text('date', 12, 36),
    weather: text('weather', 12, 28),
    linksWidth: number(source.linksWidth, 280, 1440, 1440),
  }
}

export function workspaceVariables(layout: WorkspaceLayout): Record<`--${string}`, string> {
  return {
    '--workspace-clock-scale': String(layout.clock.size / 104),
    '--workspace-clock-opacity': String(layout.clock.opacity),
    '--workspace-date-size': `${layout.date.size}px`,
    '--workspace-date-opacity': String(layout.date.opacity),
    '--workspace-links-width': `${layout.linksWidth}px`,
  }
}
