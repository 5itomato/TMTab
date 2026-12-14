import { useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { parseShortcutColor } from '@/shared/utils/shortcut-color'
import {
  SHORTCUT_ICON_SIZE_MIN,
  SHORTCUT_ICON_SIZE_MAX,
  SHORTCUT_FONT_SIZE_MIN,
  SHORTCUT_FONT_SIZE_MAX,
} from '../services/shortcut-appearance'
import type { ShortcutAppearance } from '../types'

export function ShortcutAppearanceControls({
  value,
  context = 'link',
  onChange,
  onValidityChange,
}: {
  readonly value: ShortcutAppearance
  readonly context?: 'link' | 'folder'
  readonly onChange: (value: ShortcutAppearance) => void
  readonly onValidityChange: (valid: boolean) => void
}) {
  const id = useId()
  const [color, setColor] = useState(
    value.backgroundColor === 'transparent' ? '' : value.backgroundColor,
  )
  const parsed = parseShortcutColor(color)
  const invalid = Boolean(color.trim() && color.trim() !== 'transparent' && !parsed)
  const editColor = (raw: string) => {
    setColor(raw)
    const parsed = parseShortcutColor(raw)
    const valid = !raw.trim() || raw.trim() === 'transparent' || Boolean(parsed)
    onValidityChange(valid)
    if (valid) onChange({ ...value, backgroundColor: parsed?.css ?? 'transparent' })
  }
  return (
    <div className="shortcut-item-controls">
      <label className="field-label" htmlFor={`${id}-color`}>
        背景颜色
      </label>
      <div className="shortcut-item-color">
        <input
          type="color"
          aria-label="选择背景颜色"
          value={parsed?.hex ?? '#ffffff'}
          onChange={(event) => editColor(event.target.value)}
        />
        <input
          id={`${id}-color`}
          className="field-input"
          type="text"
          value={color}
          placeholder={context === 'folder' ? '留空使用默认背景' : '留空为透明 · Hex / RGB / RGBA'}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => editColor(event.target.value)}
        />
        <button type="button" className="text-button" onClick={() => editColor('')}>
          <RotateCcw size={13} aria-hidden="true" />
          {context === 'folder' ? '恢复默认背景' : '恢复透明'}
        </button>
      </div>
      {invalid && (
        <p id={`${id}-error`} className="form-error" role="alert">
          {context === 'folder'
            ? '请输入有效的 Hex、RGB 或 RGBA 颜色，或留空使用默认背景。'
            : '请输入有效的 Hex、RGB 或 RGBA 颜色，或留空使用透明背景。'}
        </p>
      )}
      <div className="shortcut-item-sizes">
        {(
          [
            [
              'iconSize',
              context === 'folder' ? '缩略图大小' : '图标大小',
              SHORTCUT_ICON_SIZE_MIN,
              SHORTCUT_ICON_SIZE_MAX,
            ],
            ['fontSize', '文字大小', SHORTCUT_FONT_SIZE_MIN, SHORTCUT_FONT_SIZE_MAX],
          ] as const
        ).map(([field, label, min, max]) => (
          <div className="shortcut-item-range" key={field}>
            <label className="field-label" htmlFor={`${id}-${field}`}>
              {label}
            </label>
            <output htmlFor={`${id}-${field}`}>{value[field]} px</output>
            <input
              id={`${id}-${field}`}
              type="range"
              min={min}
              max={max}
              step="1"
              value={value[field]}
              aria-valuetext={`${value[field]} 像素`}
              onChange={(event) => onChange({ ...value, [field]: Number(event.target.value) })}
            />
          </div>
        ))}
      </div>
      <p className="field-hint">
        {context === 'folder'
          ? '仅调整当前文件夹；留空保留主题背景，缩略图与文字独立缩放。'
          : '仅调整当前网站；图标与文字独立缩放，外框尺寸保持不变。'}
      </p>
    </div>
  )
}
