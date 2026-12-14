import { useLayoutEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { SettingsGearButton } from '@/shared/components/SettingsGearButton'
import { ThemeModeButton } from '@/shared/components/ThemeModeButton'
import { QuickAccessLauncher } from '@/features/quick-access/components/QuickAccessLauncher'
import { BackgroundLayer } from '@/features/background'
import { Clock, DateDisplay } from '@/features/clock'
import { SearchBar } from '@/features/search'
import { QuickLinksGrid } from '@/features/quick-links'
import { LayoutAdjustmentLoader } from '@/features/workspace/components/LayoutAdjustmentLoader'
import { WeatherWidgetLoader } from '@/features/weather/components/WeatherWidgetLoader'
import { WORKSPACE_WIDGETS, workspaceVariables } from '@/features/workspace/registry'
import type { WorkspaceWidgetId, WorkspaceZone } from '@/features/workspace/types'
import { SettingsPanel } from '@/features/settings'
import { appearanceVariables } from '@/shared/constants/appearance'
import { applyStyleVariables } from '@/shared/services/document-appearance'
import type { AppearancePreview, BackgroundSettings } from '@/shared/types/settings'

export function App() {
  const { settings, isLoading, error, retry } = useSettings()
  const [adjustingLayout, setAdjustingLayout] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [backgroundPreview, setBackgroundPreview] = useState<Partial<BackgroundSettings> | null>(
    null,
  )
  const [appearancePreview, setAppearancePreview] = useState<AppearancePreview | null>(null)

  useLayoutEffect(() => {
    const variables = appearanceVariables(
      { ...settings, background: { ...settings.background, ...backgroundPreview } },
      appearancePreview,
    )
    applyStyleVariables(document.documentElement.style, {
      ...variables,
      ...workspaceVariables(settings.workspaceLayout),
      '--workspace-weather-size': `${settings.workspaceLayout.weather.size}px`,
      '--workspace-weather-opacity': String(settings.workspaceLayout.weather.opacity),
    })
  }, [settings, backgroundPreview, appearancePreview])

  const closeSettings = () => {
    setSettingsOpen(false)
    setBackgroundPreview(null)
    setAppearancePreview(null)
  }

  const renderWidget = (id: WorkspaceWidgetId, zone: WorkspaceZone) => {
    const widget = WORKSPACE_WIDGETS.find((widget) => widget.id === id)!
    return (
      <div
        key={id}
        hidden={
          !settings[widget.visibility] ||
          (id === 'weather' && (isLoading || !settings.weather.enabled))
        }
        className={`workspace-widget${id === 'clock' ? ' clock-section' : ''}`}
        data-startup-widget={id}
        data-workspace-zone={zone}
        aria-label={widget.label}
      >
        {id === 'clock' ? (
          <Clock />
        ) : id === 'date' ? (
          <DateDisplay />
        ) : id === 'search' ? (
          <SearchBar />
        ) : id === 'weather' ? (
          !isLoading && settings.weather.enabled && settings.showWeather ? (
            <WeatherWidgetLoader />
          ) : null
        ) : (
          <QuickLinksGrid />
        )}
      </div>
    )
  }
  const zoneWidgets = (zone: WorkspaceZone) =>
    settings.workspaceLayout.order
      .filter((id) => settings.workspaceLayout.zones[id] === zone)
      .map((id) => renderWidget(id, zone))

  return (
    <div className="new-tab">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <header className="page-header">
        <div className="brand">
          <picture className="brand-logo">
            <img
              src="/assets/tmtab-icon.svg"
              alt=""
              decoding="async"
              fetchPriority="high"
              draggable={false}
            />
          </picture>
          <span className="brand-name">TMTab</span>
        </div>
        <div className="header-actions">
          <QuickAccessLauncher />
          <ThemeModeButton />
          <SettingsGearButton onClick={() => setSettingsOpen(true)} />
        </div>
      </header>

      <main id="main-content" className="main-content" aria-busy={isLoading}>
        <BackgroundLayer preview={backgroundPreview} />
        {error && (
          <div className="page-notice" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => {
                void retry().catch(() => undefined)
              }}
            >
              <RotateCcw size={14} aria-hidden="true" /> 重新读取
            </button>
          </div>
        )}
        <div className="home-stage">
          <div className="home-hero">
            <div className="hero-content">{zoneWidgets('hero')}</div>
          </div>
          <div className="home-workspace">
            <div className="widgets-layout">{zoneWidgets('workspace')}</div>
          </div>
        </div>
        {isLoading && (
          <p className="sr-only" role="status">
            正在读取你的设置
          </p>
        )}
      </main>

      {adjustingLayout && <LayoutAdjustmentLoader onClose={() => setAdjustingLayout(false)} />}
      {settingsOpen && (
        <SettingsPanel
          open
          onClose={closeSettings}
          onBackgroundPreview={setBackgroundPreview}
          onAppearancePreview={setAppearancePreview}
          onAdjustLayout={() => {
            closeSettings()
            setAdjustingLayout(true)
          }}
        />
      )}
    </div>
  )
}
