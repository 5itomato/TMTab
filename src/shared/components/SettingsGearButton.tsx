import { Settings } from 'lucide-react'

export function SettingsGearButton({ onClick }: { readonly onClick: () => void }) {
  return (
    <button type="button" className="settings-trigger" onClick={onClick} aria-label="打开设置">
      <Settings size={18} strokeWidth={1.5} aria-hidden="true" />
      <span>设置</span>
    </button>
  )
}
