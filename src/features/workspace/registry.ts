import type { LayoutMode } from './types'

export const LAYOUT_MODES = [
  {
    id: 'centered',
    label: '居中式布局',
    description: '时间、搜索与常用网站居中排布',
  },
  {
    id: 'dashboard',
    label: '控制台布局',
    description: '顶部状态栏搭配多栏卡片与分组',
  },
] as const

export const LAYOUT_MODE_IDS = ['centered', 'dashboard'] as const satisfies readonly LayoutMode[]

export const DEFAULT_LAYOUT_MODE: LayoutMode = 'centered'

export const WORKSPACE_WIDGETS = [
  { id: 'clock', label: '时间', visibility: 'showClock' },
  { id: 'date', label: '日期', visibility: 'showDate' },
  { id: 'weather', label: '天气', visibility: 'showWeather' },
  { id: 'search', label: '搜索框', visibility: 'showSearch' },
  { id: 'links', label: '常用网站', visibility: 'showQuickLinks' },
] as const

export function isLayoutMode(value: unknown): value is LayoutMode {
  return value === 'centered' || value === 'dashboard'
}

export function normalizeLayoutMode(value: unknown): LayoutMode {
  return isLayoutMode(value) ? value : DEFAULT_LAYOUT_MODE
}

export function layoutModeLabel(mode: LayoutMode): string {
  return LAYOUT_MODES.find((entry) => entry.id === mode)?.label ?? '居中式布局'
}
