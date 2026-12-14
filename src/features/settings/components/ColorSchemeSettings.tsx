import { useId, useRef, useState } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { Disclosure } from '@/shared/components/Disclosure'
import { COLOR_PRESETS, DEFAULT_COLOR_SCHEME } from '@/shared/constants/color-schemes'
import { useTheme } from '@/shared/contexts/ThemeContext'
import {
  contrastRatio,
  customColorPatch,
  normalizeHexColor,
  resolveSchemeColors,
} from '@/shared/services/color-scheme'
import type { ResolvedTheme, ThemeColors } from '@/shared/types/theme'
import './color-scheme-settings.css'

const COLOR_FIELDS = [
  { channel: 'accent', label: '主色' },
  { channel: 'surface', label: '底色' },
  { channel: 'text', label: '文字' },
] as const
const MODES = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
] as const

interface ColorFieldProps {
  readonly label: string
  readonly modeLabel: string
  readonly color: string
  readonly onChange: (color: string) => Promise<void>
}

function ColorField({ label, modeLabel, color, onChange }: ColorFieldProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const editVersion = useRef(0)
  const value = draft ?? color
  const invalid = draft !== null && normalizeHexColor(draft) === null

  const edit = (value: string) => {
    const version = ++editVersion.current
    setDraft(value)
    const next = normalizeHexColor(value)
    if (!next || next === color) return
    void onChange(next)
      .catch(() => undefined)
      .finally(() => {
        if (version === editVersion.current) setDraft(null)
      })
  }

  return (
    <div className="palette-field">
      <label htmlFor={id}>{label}</label>
      <input
        className="palette-picker"
        type="color"
        value={normalizeHexColor(value) ?? color}
        aria-label={`${modeLabel}${label}选色器`}
        onChange={(event) => edit(event.target.value)}
      />
      <input
        id={id}
        className="palette-hex"
        type="text"
        value={value}
        aria-label={`${modeLabel}${label} HEX`}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-hint` : undefined}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => edit(event.target.value)}
        onBlur={() => {
          // Incomplete text is never persisted; leaving it restores the last valid color.
          editVersion.current += 1
          setDraft(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            if (!invalid) setDraft(null)
          }
        }}
      />
      {invalid && (
        <span id={`${id}-hint`} className="palette-field-hint">
          输入完整色值，例如 #304C44
        </span>
      )}
    </div>
  )
}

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
  const palettes = resolveSchemeColors(colorScheme)
  const [customOpen, setCustomOpen] = useState(colorScheme.preset === 'custom')

  const updateColor = (mode: ResolvedTheme, channel: keyof ThemeColors, color: string) =>
    setColorScheme((current) => customColorPatch(current, mode, channel, color))

  return (
    <div className="palette-settings">
      <div className="palette-options" role="group" aria-label="配色方案">
        {COLOR_PRESETS.map(({ id, label, colors }) => (
          <button
            key={id}
            type="button"
            aria-pressed={colorScheme.preset === id}
            onClick={() => {
              setCustomOpen(false)
              void setColorScheme({ preset: id }).catch(() => undefined)
            }}
          >
            <PaletteSwatch colors={colors[resolved]} />
            <span className="palette-name">
              {label}
              {colorScheme.preset === id && <Check size={14} aria-hidden="true" />}
            </span>
          </button>
        ))}
        <button
          type="button"
          aria-pressed={colorScheme.preset === 'custom'}
          onClick={() => {
            setCustomOpen(true)
            void setColorScheme({ preset: 'custom' }).catch(() => undefined)
          }}
        >
          <PaletteSwatch colors={colorScheme.custom[resolved]} />
          <span className="palette-name">
            自定义{colorScheme.preset === 'custom' && <Check size={14} aria-hidden="true" />}
          </span>
        </button>
      </div>
      <Disclosure
        title="自定义色值"
        description="浅色与深色分别设置"
        open={customOpen}
        onOpenChange={setCustomOpen}
        className="palette-custom-disclosure"
      >
        <div className="palette-editors">
          {MODES.map(({ id, label }) => {
            const colors = palettes[id]
            const textContrast = contrastRatio(colors.text, colors.surface)
            const accentContrast = contrastRatio(colors.accent, colors.surface)
            return (
              <fieldset key={id} className="setting-fieldset palette-mode">
                <legend>{label}配色</legend>
                {COLOR_FIELDS.map(({ channel, label: fieldLabel }) => (
                  <ColorField
                    key={channel}
                    label={fieldLabel}
                    modeLabel={label}
                    color={colors[channel]}
                    onChange={(color) => updateColor(id, channel, color)}
                  />
                ))}
                {(textContrast < 4.5 || accentContrast < 3) && (
                  <p className="palette-warning" role="status">
                    <CircleAlert size={14} aria-hidden="true" />
                    <span>
                      {textContrast < 4.5
                        ? `文字与底色对比度较低（${textContrast.toFixed(2)}:1），建议加大明暗差异。`
                        : '主色与底色较接近，建议加大明暗差异。'}
                    </span>
                  </p>
                )}
              </fieldset>
            )
          })}
        </div>
      </Disclosure>
      <button
        className="text-button palette-reset"
        type="button"
        aria-label="恢复默认配色"
        onClick={() =>
          void setColorScheme({
            ...DEFAULT_COLOR_SCHEME,
          }).catch(() => undefined)
        }
      >
        恢复默认
      </button>
    </div>
  )
}
