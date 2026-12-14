import type { SavedLayout, WorkspaceLayout } from '@/features/workspace/types'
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

export interface SearchAppearanceSettings {
  readonly width: number
  readonly height: number
  readonly opacity: number
  readonly borderRadius: number
}

export interface ShortcutAppearanceSettings {
  readonly iconScale: number
  /** null follows the current theme. */
  readonly backgroundColor: string | null
  readonly size: number
  readonly opacity: number
  readonly borderRadius: number
}

export interface AppearancePreview {
  readonly searchAppearance?: Partial<SearchAppearanceSettings>
  readonly shortcutAppearance?: Partial<ShortcutAppearanceSettings>
}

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
  readonly weather: WeatherSettings
  readonly showWeather: boolean
  readonly workspaceLayout: WorkspaceLayout
  readonly savedLayouts: readonly SavedLayout[]
  readonly selectedLayoutId: string | null
  readonly schemaVersion: 1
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
  readonly clockFormat: ClockFormat
  readonly dateFormat: DateFormat
  readonly searchEngine: SearchEngine
  readonly customSearchEngines: readonly CustomSearchEngine[]
  readonly searchAppearance: SearchAppearanceSettings
  readonly shortcutAppearance: ShortcutAppearanceSettings
  readonly background: BackgroundSettings
}

/** Only the active first-frame view belongs in the disposable startup cache. */
export type ActiveSettings = Omit<
  Settings,
  'savedLayouts' | 'selectedLayoutId' | 'weather' | 'showWeather'
>

export type SettingsPatch = Partial<
  Omit<
    Settings,
    'background' | 'colorScheme' | 'searchAppearance' | 'shortcutAppearance' | 'schemaVersion'
  >
> & {
  readonly background?: Partial<BackgroundSettings>
  readonly colorScheme?: ColorSchemePatch
  readonly searchAppearance?: Partial<SearchAppearanceSettings>
  readonly shortcutAppearance?: Partial<ShortcutAppearanceSettings>
}

/** Functions run against the latest saved settings inside the metadata write lock. */
export type SettingsUpdate = SettingsPatch | ((current: Settings) => SettingsPatch)
