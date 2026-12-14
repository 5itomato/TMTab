import { useState } from 'react'
import { Disclosure } from '@/shared/components/Disclosure'
import { DEFAULT_SETTINGS } from '@/shared/constants/defaults'
import { SEARCH_APPEARANCE_LIMITS, SHORTCUT_APPEARANCE_LIMITS } from '@/shared/constants/appearance'
import { useSettings } from '@/shared/contexts/SettingsContext'
import type {
  AppearancePreview,
  SearchAppearanceSettings,
  ShortcutAppearanceSettings,
} from '@/shared/types/settings'
import { RangeControl } from './RangeControl'
import { useFieldPreview } from './useFieldPreview'
import './appearance-settings.css'

type SearchField = keyof SearchAppearanceSettings
type ShortcutField = 'size' | 'opacity' | 'borderRadius'
type PreviewField = `search.${SearchField}` | `shortcut.${ShortcutField}`

const SEARCH_FIELDS = [
  { key: 'width', label: '宽度', suffix: 'px' },
  { key: 'height', label: '高度', suffix: 'px' },
  { key: 'opacity', label: '不透明度', suffix: '%' },
  { key: 'borderRadius', label: '圆角', suffix: 'px' },
] as const
const SHORTCUT_FIELDS = [
  { key: 'size', label: '大小', suffix: 'px' },
  { key: 'opacity', label: '不透明度', suffix: '%' },
  { key: 'borderRadius', label: '圆角', suffix: 'px' },
] as const

function changedValues<T extends object>(current: T, defaults: T): Partial<T> {
  const changes: Partial<T> = {}
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    if (current[key] !== defaults[key]) changes[key] = defaults[key]
  }
  return changes
}

export function AppearanceSettings({
  onPreview,
}: {
  readonly onPreview: (preview: AppearancePreview | null) => void
}) {
  const { settings, updateSettings } = useSettings()
  const [resetKeys, setResetKeys] = useState({ search: 0, shortcut: 0 })
  const { values, preview, clearPreviews } = useFieldPreview<PreviewField, number>((values) => {
    if (!values) {
      onPreview(null)
      return
    }
    const search: Partial<SearchAppearanceSettings> = {}
    const shortcut: Partial<ShortcutAppearanceSettings> = {}
    for (const { key } of SEARCH_FIELDS) {
      const value = values[`search.${key}`]
      if (value !== undefined) Object.assign(search, { [key]: value })
    }
    for (const { key } of SHORTCUT_FIELDS) {
      const value = values[`shortcut.${key}`]
      if (value !== undefined) Object.assign(shortcut, { [key]: value })
    }
    onPreview({
      ...(Object.keys(search).length ? { searchAppearance: search } : {}),
      ...(Object.keys(shortcut).length ? { shortcutAppearance: shortcut } : {}),
    })
  })

  const resetSearch = () => {
    const defaults = {
      ...DEFAULT_SETTINGS.searchAppearance,
    }
    const release = preview({
      'search.width': defaults.width,
      'search.height': defaults.height,
      'search.opacity': defaults.opacity,
      'search.borderRadius': defaults.borderRadius,
    })
    setResetKeys((keys) => ({ ...keys, search: keys.search + 1 }))
    void updateSettings((current) => ({
      searchAppearance: changedValues(current.searchAppearance, {
        ...DEFAULT_SETTINGS.searchAppearance,
      }),
    }))
      .catch(() => undefined)
      .finally(release)
  }

  const resetShortcuts = () => {
    const { size, opacity } = DEFAULT_SETTINGS.shortcutAppearance
    const { borderRadius } = DEFAULT_SETTINGS.shortcutAppearance
    const defaults = { size, opacity, borderRadius }
    const release = preview({
      'shortcut.size': defaults.size,
      'shortcut.opacity': defaults.opacity,
      'shortcut.borderRadius': defaults.borderRadius,
    })
    setResetKeys((keys) => ({ ...keys, shortcut: keys.shortcut + 1 }))
    void updateSettings((current) => ({
      shortcutAppearance: changedValues<Pick<ShortcutAppearanceSettings, ShortcutField>>(
        current.shortcutAppearance,
        defaults,
      ),
    }))
      .catch(() => undefined)
      .finally(release)
  }

  return (
    <Disclosure
      title="尺寸与外框"
      onOpenChange={(expanded) => {
        if (!expanded) clearPreviews()
      }}
    >
      <section className="appearance-settings" aria-label="搜索框外观">
        <div className="appearance-heading">
          <h3>搜索框</h3>
          <button
            className="text-button"
            type="button"
            aria-label="恢复默认搜索框外观"
            onClick={resetSearch}
          >
            恢复默认
          </button>
        </div>
        <div key={resetKeys.search} className="appearance-controls">
          {SEARCH_FIELDS.map(({ key, label, suffix }) => {
            const multiplier = key === 'opacity' ? 100 : 1
            const limits = SEARCH_APPEARANCE_LIMITS[key]
            const currentPreview = values?.[`search.${key}`]
            return (
              <RangeControl
                key={key}
                label={`搜索框${label}`}
                displayLabel={label}
                value={settings.searchAppearance[key] * multiplier}
                previewValue={
                  typeof currentPreview === 'number' ? currentPreview * multiplier : undefined
                }
                min={limits.min * multiplier}
                max={limits.max * multiplier}
                suffix={suffix}
                onPreview={(value) => preview({ [`search.${key}`]: value / multiplier })}
                onCommit={(value) =>
                  updateSettings({ searchAppearance: { [key]: value / multiplier } })
                }
              />
            )
          })}
        </div>
        <p className="setting-hint appearance-hint">
          宽度随窗口自动收窄。不透明度调整框体底色，输入文字保持清晰。
        </p>
      </section>
      <section className="appearance-settings" aria-label="快捷方式外框外观">
        <div className="appearance-heading">
          <h3>快捷方式外框</h3>
          <button
            className="text-button"
            type="button"
            aria-label="恢复默认快捷方式外框"
            onClick={resetShortcuts}
          >
            恢复默认
          </button>
        </div>
        <div key={`ranges-${resetKeys.shortcut}`} className="appearance-controls">
          {SHORTCUT_FIELDS.map(({ key, label, suffix }) => {
            const multiplier = key === 'opacity' ? 100 : 1
            const limits = SHORTCUT_APPEARANCE_LIMITS[key]
            const currentPreview = values?.[`shortcut.${key}`]
            return (
              <RangeControl
                key={key}
                label={`快捷方式外框${label}`}
                displayLabel={key === 'size' ? '外框大小' : label}
                value={settings.shortcutAppearance[key] * multiplier}
                previewValue={
                  typeof currentPreview === 'number' ? currentPreview * multiplier : undefined
                }
                min={limits.min * multiplier}
                max={limits.max * multiplier}
                suffix={suffix}
                onPreview={(value) => preview({ [`shortcut.${key}`]: value / multiplier })}
                onCommit={(value) =>
                  updateSettings({ shortcutAppearance: { [key]: value / multiplier } })
                }
              />
            )
          })}
        </div>
        <p className="setting-hint appearance-hint">单个网站的背景、图标和字号可在编辑时设置。</p>
      </section>
    </Disclosure>
  )
}
