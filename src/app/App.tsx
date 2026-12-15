import { useLayoutEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { LayoutModeButton } from '@/shared/components/LayoutModeButton'
import { SettingsGearButton } from '@/shared/components/SettingsGearButton'
import { ThemeModeButton } from '@/shared/components/ThemeModeButton'
import { QuickAccessLauncher } from '@/features/quick-access/components/QuickAccessLauncher'
import { BackgroundLayer } from '@/features/background'
import { Clock, DateDisplay } from '@/features/clock'
import { SearchBar } from '@/features/search'
import { QuickLinksGrid } from '@/features/quick-links'
import { WeatherWidgetLoader } from '@/features/weather/components/WeatherWidgetLoader'
import { SettingsPanel } from '@/features/settings'
import { appearanceVariables } from '@/shared/constants/appearance'
import { applyStyleVariables } from '@/shared/services/document-appearance'
import type { BackgroundSettings } from '@/shared/types/settings'

export function App() {
  const { settings, isLoading, error, retry } = useSettings()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [backgroundPreview, setBackgroundPreview] = useState<Partial<BackgroundSettings> | null>(
    null,
  )
  const [cardOpacityPreview, setCardOpacityPreview] = useState<number | null>(null)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.layoutMode = settings.layoutMode
    const variables = appearanceVariables({
      background: {
        ...settings.background,
        ...backgroundPreview,
      },
      centeredCardOpacity: cardOpacityPreview ?? settings.centeredCardOpacity,
      centeredCardBlur: settings.centeredCardBlur,
    })
    applyStyleVariables(root.style, variables)
  }, [
    settings.layoutMode,
    settings.background,
    settings.centeredCardOpacity,
    settings.centeredCardBlur,
    backgroundPreview,
    cardOpacityPreview,
  ])

  const closeSettings = () => {
    setSettingsOpen(false)
    setBackgroundPreview(null)
    setCardOpacityPreview(null)
  }

  const showWeatherWidget = !isLoading && settings.weather.enabled && settings.showWeather

  return (
    <div className="new-tab" data-layout-mode={settings.layoutMode}>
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
          <LayoutModeButton />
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
            <div className="hero-content">
              <div className="hero-time-group" hidden={!settings.showClock && !settings.showDate}>
                <div
                  hidden={!settings.showClock}
                  className="workspace-widget clock-section"
                  data-startup-widget="clock"
                  aria-label="时间"
                >
                  <Clock />
                </div>
                <div
                  hidden={!settings.showDate}
                  className="workspace-widget"
                  data-startup-widget="date"
                  aria-label="日期"
                >
                  <DateDisplay />
                </div>
              </div>
              <div
                hidden={!showWeatherWidget}
                className="workspace-widget"
                data-startup-widget="weather"
                aria-label="天气"
              >
                {showWeatherWidget ? <WeatherWidgetLoader /> : null}
              </div>
              <div
                hidden={!settings.showSearch}
                className="workspace-widget"
                data-startup-widget="search"
                aria-label="搜索框"
              >
                <SearchBar />
              </div>
            </div>
          </div>
          <div className="home-workspace">
            <div className="widgets-layout">
              <div
                hidden={!settings.showQuickLinks}
                className="workspace-widget"
                data-startup-widget="links"
                aria-label="常用网站"
              >
                <QuickLinksGrid />
              </div>
            </div>
          </div>
        </div>
        {isLoading && (
          <p className="sr-only" role="status">
            正在读取你的设置
          </p>
        )}
      </main>

      {settingsOpen && (
        <SettingsPanel
          open
          onClose={closeSettings}
          onBackgroundPreview={setBackgroundPreview}
          onCardOpacityPreview={setCardOpacityPreview}
        />
      )}
    </div>
  )
}
