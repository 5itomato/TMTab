import { useEffect, useRef, useState } from 'react'
import { HardDrive, Monitor, Palette } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { LayoutModeSettings } from './LayoutModeSettings'
import { ThemeSelector } from './ThemeSelector'
import { ColorSchemeSettings } from './ColorSchemeSettings'
import { BackgroundSettings } from './BackgroundSettings'
import { WidgetToggles } from './WidgetToggles'
import { ClockSettings } from './ClockSettings'
import { SearchSettings } from './SearchSettings'
import { FontSettings } from './FontSettings'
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
  { id: 'appearance', label: '外观', Icon: Palette, description: '选择布局、明暗与精选配色。' },
  {
    id: 'display',
    label: '显示',
    Icon: Monitor,
    description: '控制页面模块、天气、搜索引擎与时间格式。',
  },
  { id: 'data', label: '数据', Icon: HardDrive, description: '备份恢复设置，或从书签导入网站。' },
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
          <div className="settings-page-heading">
            <h3>{TABS.find((tab) => tab.id === activeTab)?.label}</h3>
            <p>{TABS.find((tab) => tab.id === activeTab)?.description}</p>
          </div>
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
                <LayoutModeSettings onOpacityPreview={onCardOpacityPreview} />
              </section>
              <section className="settings-section">
                <h3>明暗模式</h3>
                <ThemeSelector />
              </section>
              <section className="settings-section">
                <h3>精选配色</h3>
                <ColorSchemeSettings />
              </section>
              <section className="settings-section">
                <h3>背景</h3>
                <BackgroundSettings onPreview={onBackgroundPreview} />
              </section>
              <section className="settings-section">
                <Disclosure title="字体">
                  <FontSettings />
                </Disclosure>
              </section>
            </>
          )}
          {activeTab === 'display' && (
            <>
              <section className="settings-section">
                <h3>页面内容</h3>
                <WidgetToggles
                  onConfigureWeather={() => {
                    setWeatherOpen(true)
                    setWeatherConfigRequest((current) => current + 1)
                  }}
                />
              </section>
              <section className="settings-section" ref={weatherAnchor}>
                <Disclosure
                  title="天气配置"
                  description={
                    settings.weather.enabled && settings.weather.city
                      ? settings.weather.city.name
                      : '默认关闭'
                  }
                  open={weatherOpen}
                  onOpenChange={setWeatherOpen}
                >
                  {weatherOpen && <WeatherSettingsLoader />}
                </Disclosure>
              </section>
              <section className="settings-section">
                <SearchSettings />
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
