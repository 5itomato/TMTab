import type { Settings, SettingsPatch } from '../types/settings'
import { applyColorSchemePatch } from './color-scheme'
import { asRecord, normalizeBaseSettings } from './settings-base-model'
import { normalizeLayoutProfiles } from '@/features/workspace/model'
import { normalizeWeatherSettings } from '@/features/weather/services/weather-model'
export { asRecord, isAssetId } from './settings-base-model'

/** Reject future records without replacing their raw contents. */
export function normalizeStoredSettings(value: unknown): Settings {
  if (value === undefined) return normalizeSettings(value)
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new Error('设置数据格式无效，原始记录已保留，请重试。')
  const record = asRecord(value)
  const futureLayout = (value: unknown) =>
    typeof asRecord(value).version === 'number' && (asRecord(value).version as number) > 1
  if (
    (typeof record.schemaVersion === 'number' && record.schemaVersion > 1) ||
    futureLayout(record.workspaceLayout) ||
    (Array.isArray(record.savedLayouts) &&
      record.savedLayouts.some((profile) => futureLayout(asRecord(profile).layout)))
  )
    throw new Error('这些设置来自更新版本的 TMTab，请更新扩展后再试。')
  return normalizeSettings(value)
}
export function normalizeSettings(value: unknown): Settings {
  const source = asRecord(value)
  return {
    ...normalizeBaseSettings(value),
    weather: normalizeWeatherSettings(source.weather),
    showWeather: source.showWeather === true,
    ...normalizeLayoutProfiles(source.savedLayouts, source.selectedLayoutId),
  }
}
export function applySettingsPatch(current: Settings, patch: SettingsPatch): Settings {
  return normalizeSettings({
    ...current,
    ...patch,
    background: { ...current.background, ...patch.background },
    colorScheme: applyColorSchemePatch(current.colorScheme, patch.colorScheme),
    searchAppearance: { ...current.searchAppearance, ...patch.searchAppearance },
    shortcutAppearance: { ...current.shortcutAppearance, ...patch.shortcutAppearance },
  })
}
