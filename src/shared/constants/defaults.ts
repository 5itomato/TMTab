import { DEFAULT_WORKSPACE_LAYOUT } from '@/features/workspace/registry'
import type { ActiveSettings, Settings } from '../types/settings'
import { DEFAULT_COLOR_SCHEME } from './color-schemes'
import { DEFAULT_THEME_STYLE } from './theme-styles'
export { DEFAULT_QUICK_LINKS } from './default-links'

export const DEFAULT_ACTIVE_SETTINGS: ActiveSettings = {
  schemaVersion: 1,
  workspaceLayout: DEFAULT_WORKSPACE_LAYOUT,
  themeStyle: DEFAULT_THEME_STYLE,
  theme: 'auto',
  colorScheme: DEFAULT_COLOR_SCHEME,
  uiFontFamily: null,
  clockFontFamily: null,
  showClock: true,
  showDate: true,
  showSearch: true,
  showQuickLinks: true,
  clockFormat: '24h',
  dateFormat: 'full',
  searchEngine: 'google',
  customSearchEngines: [],
  searchAppearance: {
    width: 640,
    height: 60,
    opacity: 1,
    borderRadius: 16,
  },
  shortcutAppearance: {
    iconScale: 1,
    backgroundColor: null,
    size: 52,
    opacity: 1,
    borderRadius: 14,
  },
  background: {
    mode: 'builtin',
    builtinId: 'mist',
    solidColor: '#243A35',
    gradientFrom: '#DCE5DE',
    gradientTo: '#526B60',
    gradientDirection: 135,
    blur: 0,
    brightness: 1,
    maskOpacity: 1,
  },
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_ACTIVE_SETTINGS,
  weather: { enabled: false, city: null, unit: 'celsius', updateMode: 'hourly' },
  showWeather: false,
  savedLayouts: [],
  selectedLayoutId: null,
}
