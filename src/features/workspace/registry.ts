import type { LayoutMode } from './types'

export const LAYOUT_MODES = [
  {
    id: 'centered',
    label: '居中聚焦',
    description: '留白通透，时间、搜索与常用入口居于视觉中心',
  },
  {
    id: 'dashboard',
    label: '控制台',
    description: '宽幅多栏卡片网格，顶部状态条与分组磁贴高效浏览',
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
  return LAYOUT_MODES.find((entry) => entry.id === mode)?.label ?? '居中聚焦'
}
