import { LayoutSettings } from '@/features/workspace/components/LayoutSettings'
import { useState } from 'react'
import { HardDrive, Monitor, Palette } from 'lucide-react'
import { Dialog } from '@/shared/components/Dialog'
import { Disclosure } from '@/shared/components/Disclosure'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { ThemeSelector } from './ThemeSelector'
import { ColorSchemeSettings } from './ColorSchemeSettings'
import { BackgroundSettings } from './BackgroundSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { WidgetToggles } from './WidgetToggles'
import { ClockSettings } from './ClockSettings'
import { SearchSettings } from './SearchSettings'
import { FontSettings } from './FontSettings'
import { SettingsSaveStatus } from './SettingsSaveStatus'
import { BackupSettings } from '@/features/backup/components/BackupSettings'
import { BookmarkImportSection } from '@/features/bookmarks/components/BookmarkImportSection'
import type {
  AppearancePreview,
  BackgroundSettings as BackgroundSettingsType,
} from '@/shared/types/settings'
import './settings-panel.css'

export interface SettingsPanelProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly onAdjustLayout: () => void
  readonly onBackgroundPreview: (preview: Partial<BackgroundSettingsType> | null) => void
  readonly onAppearancePreview: (preview: AppearancePreview | null) => void
}

const TABS = [
  { id: 'appearance', label: '外观', Icon: Palette, description: '让每次打开，都合你心意。' },
  {
    id: 'display',
    label: '显示',
    Icon: Monitor,
    description: '按自己的习惯，安排搜索与常用内容。',
  },
  { id: 'data', label: '数据', Icon: HardDrive, description: '带走你的设置，收藏更多常去的网站。' },
] as const
type TabId = (typeof TABS)[number]['id']

export function SettingsPanel({
  open,
  onClose,
  onBackgroundPreview,
  onAppearancePreview,
  onAdjustLayout,
}: SettingsPanelProps) {
  const { error, isSaving, retry } = useSettings()
  const [activeTab, setActiveTab] = useState<TabId>('appearance')
  const [restoring, setRestoring] = useState(false)
  const [weatherConfigRequest, setWeatherConfigRequest] = useState(0)
  const selectTab = (id: TabId) => {
    setActiveTab(id)
    onBackgroundPreview(null)
    onAppearancePreview(null)
  }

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
                <h3>明暗模式</h3>
                <ThemeSelector />
              </section>
              <section className="settings-section">
                <h3>主题预设</h3>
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
              <section className="settings-section">
                <AppearanceSettings onPreview={onAppearancePreview} />
              </section>
            </>
          )}
          {activeTab === 'display' && (
            <>
              <section className="settings-section">
                <h3>页面内容</h3>
                <WidgetToggles
                  onConfigureWeather={() => setWeatherConfigRequest((current) => current + 1)}
                />
              </section>
              <section className="settings-section">
                <LayoutSettings
                  onAdjustLayout={onAdjustLayout}
                  weatherConfigRequest={weatherConfigRequest}
                />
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
