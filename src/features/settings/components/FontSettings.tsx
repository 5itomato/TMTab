import { useId, useRef, useState } from 'react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import {
  fontFamilyStack,
  MAX_FONT_LIST_LENGTH,
  normalizeFontFamilyList,
} from '@/shared/utils/font-family'
import './font-settings.css'

interface FontChoiceProps {
  readonly kind: 'ui' | 'clock'
  readonly family: string | null
  readonly instructionsId: string
  readonly onSave: (family: string | null) => Promise<void>
}

function FontChoice({ kind, family, instructionsId, onSave }: FontChoiceProps) {
  const id = useId()
  const label = kind === 'clock' ? '时钟字体' : '界面字体'
  // A clean field follows saved changes from other tabs without replacing an active edit.
  const [draft, setDraft] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const saving = useRef(false)
  const value = draft ?? family ?? ''
  const previewFonts = normalizeFontFamilyList(value)

  const save = async (value: string) => {
    // Enter followed by blur is one commit. Keep the input focused while saving.
    if (saving.current) return
    const next = normalizeFontFamilyList(value)
    if (next === family) {
      setDraft(null)
      setSaveFailed(false)
      return
    }
    saving.current = true
    setIsSaving(true)
    setSaveFailed(false)
    try {
      await onSave(next)
      setDraft(null)
    } catch {
      setSaveFailed(true)
    } finally {
      saving.current = false
      setIsSaving(false)
    }
  }

  return (
    <div
      className="font-choice"
      aria-busy={isSaving}
      onBlur={(event) => {
        // Moving to Reset should discard the draft, not save it just before resetting.
        if (!event.currentTarget.contains(event.relatedTarget) && draft !== null) {
          void save(value)
        }
      }}
      onKeyDown={(event) => {
        // Escape closes the native dialog without blur; commit before the field unmounts.
        if (
          event.key === 'Escape' &&
          !event.nativeEvent.isComposing &&
          event.nativeEvent.keyCode !== 229 &&
          draft !== null
        ) {
          void save(value)
        }
      }}
    >
      <div className="font-choice-heading">
        <label htmlFor={id}>{label}</label>
        <button
          type="button"
          className="font-reset-button"
          disabled={isSaving || (family === null && value === '')}
          aria-label={`恢复默认${label}`}
          onClick={() => {
            setDraft('')
            void save('')
          }}
        >
          恢复默认
        </button>
      </div>
      <input
        id={id}
        type="text"
        className="font-name-input"
        value={value}
        placeholder={
          kind === 'clock' ? '例如：Arial, "PingFang SC"' : '例如："PingFang SC"，"Microsoft YaHei"'
        }
        maxLength={MAX_FONT_LIST_LENGTH}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        readOnly={isSaving}
        aria-describedby={`${id}-description ${instructionsId}${saveFailed ? ` ${id}-error` : ''}`}
        onChange={(event) => {
          setDraft(event.target.value)
          setSaveFailed(false)
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            !event.nativeEvent.isComposing &&
            event.nativeEvent.keyCode !== 229
          ) {
            event.preventDefault()
            void save(value)
          }
        }}
      />
      <p id={`${id}-description`} className="font-choice-description">
        {kind === 'clock' ? '时间与上午、下午标记' : '日期、搜索、快捷方式和设置'}
      </p>
      <div
        className={`font-preview-${kind}`}
        style={{
          fontFamily: previewFonts
            ? fontFamilyStack(previewFonts, kind)
            : `var(--font-${kind}-default)`,
        }}
        aria-label={`${label}预览`}
      >
        {kind === 'clock' ? (
          <>
            <span>09:41</span>
            <span className="font-preview-period">上午</span>
          </>
        ) : (
          <>
            <span>搜索或输入网址</span>
            <span className="font-preview-latin">Aa 123</span>
          </>
        )}
      </div>
      {saveFailed && (
        <div id={`${id}-error`} className="font-feedback" role="alert">
          <p>{label}未保存，页面仍使用原来的字体。请重试。</p>
          <button
            type="button"
            className="text-button"
            disabled={isSaving}
            onClick={() => void save(value)}
          >
            重试保存{label}
          </button>
        </div>
      )}
    </div>
  )
}

export function FontSettings() {
  const { settings, updateSettings } = useSettings()
  const instructionsId = useId()

  return (
    <div className="font-settings">
      <div className="font-choices">
        <FontChoice
          kind="ui"
          family={settings.uiFontFamily}
          instructionsId={instructionsId}
          onSave={(family) => updateSettings({ uiFontFamily: family })}
        />
        <FontChoice
          kind="clock"
          family={settings.clockFontFamily}
          instructionsId={instructionsId}
          onSave={(family) => updateSettings({ clockFontFamily: family })}
        />
      </div>
      <p id={instructionsId} className="setting-hint font-local-note">
        用逗号分隔本机字体名称，按 Enter 或移开焦点应用；留空恢复默认。
      </p>
    </div>
  )
}
