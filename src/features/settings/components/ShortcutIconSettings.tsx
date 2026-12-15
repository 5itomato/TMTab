import { useSettings } from '@/shared/contexts/SettingsContext'

export function ShortcutIconSettings() {
  const { settings, updateSettings } = useSettings()
  return (
    <div className="control-stack">
      <div className="toggle-row">
        <span id="label-use-browser-favicon" className="toggle-label-stack">
          <span>使用浏览器缓存图标</span>
          <span className="toggle-label-hint">未匹配到品牌 Logo 时替代文本图标</span>
        </span>
        <button
          type="button"
          className="toggle"
          role="switch"
          aria-checked={settings.useBrowserFavicon}
          aria-labelledby="label-use-browser-favicon"
          onClick={() => {
            void updateSettings((current) => ({
              useBrowserFavicon: !current.useBrowserFavicon,
            })).catch(() => undefined)
          }}
        >
          <span />
        </button>
      </div>
      <p className="setting-hint">新增或刷新时优先获取高清品牌 Logo，未匹配默认显示文本。</p>
    </div>
  )
}
