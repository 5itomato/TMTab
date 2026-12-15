import { useEffect, useRef, useState } from 'react'
import { HardDrive, Image, Palette, SlidersHorizontal } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { LayoutModeSettings } from './LayoutModeSettings'
import { CardMaterialSettings } from './CardMaterialSettings'
import { ThemeSelector } from './ThemeSelector'
import { ColorSchemeSettings } from './ColorSchemeSettings'
import { BackgroundSettings } from './BackgroundSettings'
import { FontSettings } from './FontSettings'
import { WidgetToggles } from './WidgetToggles'
import { ShortcutIconSettings } from './ShortcutIconSettings'
import { SearchSettings } from './SearchSettings'
import { ClockSettings } from './ClockSettings'
import { SettingsSaveStatus } from './SettingsSaveStatus'
import { WeatherSettingsLoader } from '@/features/weather/components/WeatherSettingsLoader'
import { BackupSettings } from '@/features/backup/components/BackupSettings'
import { BookmarkImportSection } from '@/features/bookmarks/components/BookmarkImportSection'
import type { BackgroundSettings as BackgroundSettingsType } from '@/shared/types/settings'
import './settings-panel.css'

export interface SettingsPanelProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly onBackgroundPreview: (preview: Partial<BackgroundSettingsType> | null) => void
  readonly onCardOpacityPreview: (opacity: number | null) => void
}

const TABS = [
  { id: 'appearance', label: '外观', Icon: Palette },
  { id: 'background', label: '背景', Icon: Image },
  { id: 'features', label: '功能', Icon: SlidersHorizontal },
  { id: 'data', label: '数据', Icon: HardDrive },
] as const
type TabId = (typeof TABS)[number]['id']

export function SettingsPanel({
  open,
  onClose,
  onBackgroundPreview,
  onCardOpacityPreview,
}: SettingsPanelProps) {
  const { settings, error, isSaving, retry } = useSettings()
  const [activeTab, setActiveTab] = useState<TabId>('appearance')
  const [restoring, setRestoring] = useState(false)
  const [weatherOpen, setWeatherOpen] = useState(false)
  const [weatherConfigRequest, setWeatherConfigRequest] = useState(0)
  const weatherAnchor = useRef<HTMLDivElement>(null)

  const selectTab = (id: TabId) => {
    setActiveTab(id)
    onBackgroundPreview(null)
    onCardOpacityPreview(null)
  }

  useEffect(() => {
    if (!weatherConfigRequest) return
    const frame = requestAnimationFrame(() => {
      const anchor = weatherAnchor.current
      anchor?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
      anchor?.querySelector<HTMLElement>('.disclosure-trigger')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [weatherConfigRequest])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="设置"
      variant="drawer"
      className="settings-panel"
      dismissible={!restoring}
    >
      <div className="settings-workspace">
        <div
          className="settings-tabs"
          role="tablist"
          aria-label="设置分类"
          aria-orientation="horizontal"
          onKeyDown={(event) => {
            if (restoring) return
            const index = TABS.findIndex((tab) => tab.id === activeTab)
            const next =
              event.key === 'ArrowRight' || event.key === 'ArrowDown'
                ? (index + 1) % TABS.length
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                  ? (index + TABS.length - 1) % TABS.length
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? TABS.length - 1
                      : null
            if (next !== null) {
              event.preventDefault()
              selectTab(TABS[next].id)
              event.currentTarget.querySelectorAll<HTMLButtonElement>('button')[next]?.focus()
            }
          }}
        >
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              id={'settings-tab-' + id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              aria-controls="settings-content"
              tabIndex={activeTab === id ? 0 : -1}
              disabled={restoring}
              onClick={() => selectTab(id)}
            >
              <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div
          id="settings-content"
          className="settings-content"
          role="tabpanel"
          aria-labelledby={'settings-tab-' + activeTab}
          tabIndex={0}
        >
          {error && (
            <div className="form-error" role="alert">
              {error}
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  void retry().catch(() => undefined)
                }}
              >
                重新读取
              </button>
            </div>
          )}
          {activeTab === 'appearance' && (
            <>
              <section className="settings-section">
                <h3>布局模式</h3>
                <LayoutModeSettings />
              </section>
              <section className="settings-section">
                <h3>卡片表面</h3>
                <CardMaterialSettings onOpacityPreview={onCardOpacityPreview} />
              </section>
              <section className="settings-section">
                <h3>主题与配色</h3>
                <div className="control-stack">
                  <ThemeSelector />
                  <ColorSchemeSettings />
                </div>
              </section>
              <section className="settings-section">
                <Disclosure title="字体">
                  <FontSettings />
                </Disclosure>
              </section>
            </>
          )}
          {activeTab === 'background' && <BackgroundSettings onPreview={onBackgroundPreview} />}
          {activeTab === 'features' && (
            <>
              <section className="settings-section">
                <h3>页面模块</h3>
                <WidgetToggles
                  onConfigureWeather={() => {
                    setWeatherOpen(true)
                    setWeatherConfigRequest((current) => current + 1)
                  }}
                />
              </section>
              <section className="settings-section">
                <h3>快捷方式</h3>
                <ShortcutIconSettings />
              </section>
              <section className="settings-section">
                <h3>搜索</h3>
                <SearchSettings />
              </section>
              <section className="settings-section" ref={weatherAnchor}>
                <Disclosure
                  title="天气"
                  description={
                    settings.weather.enabled && settings.weather.city
                      ? settings.weather.city.name
                      : '未启用'
                  }
                  open={weatherOpen}
                  onOpenChange={setWeatherOpen}
                >
                  {weatherOpen && <WeatherSettingsLoader />}
                </Disclosure>
              </section>
              <section className="settings-section">
                <h3>时间与日期</h3>
                <ClockSettings />
              </section>
            </>
          )}
          {activeTab === 'data' && (
            <>
              <BackupSettings onRestoringChange={setRestoring} />
              <BookmarkImportSection />
            </>
          )}
        </div>
      </div>
      <SettingsSaveStatus error={error} isSaving={isSaving} />
    </Dialog>
  )
}
