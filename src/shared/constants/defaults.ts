import { DEFAULT_LAYOUT_MODE } from '@/features/workspace/registry'
import type { ActiveSettings, Settings } from '../types/settings'
import { DEFAULT_COLOR_SCHEME } from './color-schemes'
import { DEFAULT_THEME_STYLE } from './theme-styles'
export { DEFAULT_QUICK_LINKS } from './default-links'

export const DEFAULT_ACTIVE_SETTINGS: ActiveSettings = {
  schemaVersion: 1,
  layoutMode: DEFAULT_LAYOUT_MODE,
  centeredCardOpacity: 0.7,
  centeredCardBlur: true,
  themeStyle: DEFAULT_THEME_STYLE,
  theme: 'auto',
  colorScheme: DEFAULT_COLOR_SCHEME,
  uiFontFamily: null,
  clockFontFamily: null,
  showClock: true,
  showDate: true,
  showSearch: true,
  showQuickLinks: true,
  useBrowserFavicon: false,
  clockFormat: '24h',
  dateFormat: 'full',
  searchEngine: 'google',
  customSearchEngines: [],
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
}
