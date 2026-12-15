import type { LayoutMode } from '@/features/workspace/types'
import type { WeatherSettings } from '@/features/weather/types'
import type { ColorScheme, ColorSchemePatch, ThemeMode, ThemeStyle } from './theme'

export type ClockFormat = '12h' | '24h'
export type DateFormat = 'full' | 'short' | 'iso'
export type BuiltinSearchEngine = 'google' | 'bing' | 'baidu' | 'duckduckgo' | 'github' | 'youtube'
export type SearchEngine = BuiltinSearchEngine | `custom:${string}`

export interface CustomSearchEngine {
  readonly id: `custom:${string}`
  readonly name: string
  readonly urlTemplate: string
  readonly shortcut: string
}

export type BackgroundMode = 'builtin' | 'image' | 'solid' | 'gradient'
export type BuiltinBackgroundId = 'mist' | 'mountains' | 'forest'

export interface BackgroundSettings {
  readonly mode: BackgroundMode
  readonly builtinId: BuiltinBackgroundId
  readonly assetId?: string
  readonly solidColor: string
  readonly gradientFrom: string
  readonly gradientTo: string
  /** CSS gradient angle, in degrees. */
  readonly gradientDirection: number
  readonly blur: number
  readonly brightness: number
  /** Multiplier for the existing scenery gradient overlay. */
  readonly maskOpacity: number
}

export interface Settings {
  readonly schemaVersion: 1
  readonly layoutMode: LayoutMode
  readonly centeredCardOpacity: number
  readonly centeredCardBlur: boolean
  readonly themeStyle: ThemeStyle
  readonly theme: ThemeMode
  readonly colorScheme: ColorScheme
  /** Normalized font-family list; null preserves the interface's default fonts. */
  readonly uiFontFamily: string | null
  /** Normalized font-family list; null preserves the clock's default fonts. */
  readonly clockFontFamily: string | null
  readonly showClock: boolean
  readonly showDate: boolean
  readonly showSearch: boolean
  readonly showQuickLinks: boolean
  readonly useBrowserFavicon: boolean
  readonly showWeather: boolean
  readonly weather: WeatherSettings
  readonly clockFormat: ClockFormat
  readonly dateFormat: DateFormat
  readonly searchEngine: SearchEngine
  readonly customSearchEngines: readonly CustomSearchEngine[]
  readonly background: BackgroundSettings
}

/** Only the active first-frame view belongs in the disposable startup cache. */
export type ActiveSettings = Omit<Settings, 'weather' | 'showWeather'>

export type SettingsPatch = Partial<
  Omit<Settings, 'background' | 'colorScheme' | 'schemaVersion'>
> & {
  readonly background?: Partial<BackgroundSettings>
  readonly colorScheme?: ColorSchemePatch
}

/** Functions run against the latest saved settings inside the metadata write lock. */
export type SettingsUpdate = SettingsPatch | ((current: Settings) => SettingsPatch)
