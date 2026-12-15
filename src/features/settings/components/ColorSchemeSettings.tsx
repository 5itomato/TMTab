import { Check } from 'lucide-react'
import { COLOR_PRESETS } from '@/shared/constants/color-schemes'
import { useTheme } from '@/shared/contexts/ThemeContext'
import type { ThemeColors } from '@/shared/types/theme'
import './color-scheme-settings.css'

function PaletteSwatch({ colors }: { readonly colors: ThemeColors }) {
  return (
    <span
      className="palette-swatch"
      style={{ backgroundColor: colors.surface, color: colors.text }}
      aria-hidden="true"
    >
      <span className="palette-preview-clock">10:24</span>
      <span className="palette-preview-search">
        <i style={{ backgroundColor: colors.text }} />
        <i style={{ backgroundColor: colors.accent }} />
      </span>
      <span className="palette-preview-links">
        <i style={{ backgroundColor: colors.accent }} />
        <i style={{ backgroundColor: colors.text }} />
        <i style={{ backgroundColor: colors.accent }} />
      </span>
    </span>
  )
}

export function ColorSchemeSettings() {
  const { colorScheme, resolved, setColorScheme } = useTheme()

  return (
    <div className="palette-settings">
      <div className="palette-options" role="group" aria-label="配色方案">
        {COLOR_PRESETS.map(({ id, label, note, colors }) => {
          const active = colorScheme.preset === id
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (!active) void setColorScheme({ preset: id }).catch(() => undefined)
              }}
            >
              <PaletteSwatch colors={colors[resolved]} />
              <span className="palette-name">
                <span>
                  {label}
                  <small className="palette-note">{note}</small>
                </span>
                {active && <Check size={14} aria-hidden="true" />}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
