import { useRef, useState, type ChangeEvent } from 'react'
import { Check, ImagePlus, Upload } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { useBackground } from '@/features/background/hooks/useBackground'
import { DEFAULT_SETTINGS } from '@/shared/constants/defaults'
import { BACKGROUND_APPEARANCE_LIMITS } from '@/shared/constants/appearance'
import type {
  BackgroundMode,
  BackgroundSettings as BackgroundSettingsType,
} from '@/shared/types/settings'
import { RangeControl } from './RangeControl'
import { useNumberPreview } from './useNumberPreview'

const MODES: readonly { id: BackgroundMode; label: string }[] = [
  { id: 'builtin', label: '风景' },
  { id: 'image', label: '上传' },
  { id: 'solid', label: '纯色' },
  { id: 'gradient', label: '渐变' },
]
const SCENES = [
  { id: 'mist', name: '雾岸' },
  { id: 'mountains', name: '远山' },
  { id: 'forest', name: '林间' },
] as const
const SOLID_COLORS = ['#DCE5DE', '#526B60', '#243A35', '#E7E1D6', '#B8CAD1', '#304C44']
const GRADIENTS = [
  ['#DCE5DE', '#526B60'],
  ['#C4D1DA', '#5C7388'],
  ['#E7DECA', '#A8967F'],
  ['#304C44', '#132B24'],
]

type BackgroundNumberField = 'brightness' | 'blur' | 'maskOpacity'

export function BackgroundSettings({
  onPreview,
}: {
  readonly onPreview: (preview: Partial<BackgroundSettingsType> | null) => void
}) {
  const { settings, updateSettings } = useSettings()
  const { imageUrl, error, uploadImage, clearImage } = useBackground()
  const bg = settings.background
  const [modeDraft, setModeDraft] = useState<BackgroundMode | null>(null)
  const [uploadBusy, setUploadBusy] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [maskResetKey, setMaskResetKey] = useState(0)
  const uploadSequence = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const mode = modeDraft ?? bg.mode
  const { values, preview, clearPreviews } = useNumberPreview<BackgroundNumberField>(onPreview)
  const update = (patch: Partial<BackgroundSettingsType>) => updateSettings({ background: patch })
  const isDefaultMask =
    Math.round(bg.maskOpacity * 100) === Math.round(DEFAULT_SETTINGS.background.maskOpacity * 100)

  const chooseMode = (next: BackgroundMode) => {
    clearPreviews()
    if (next === 'image' && !bg.assetId) setModeDraft('image')
    else {
      setModeDraft(null)
      void update({ mode: next }).catch(() => undefined)
    }
  }
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const sequence = ++uploadSequence.current
    setUploadBusy(true)
    setUploadError(null)
    try {
      await uploadImage(file)
      if (sequence === uploadSequence.current) setModeDraft(null)
    } catch (reason) {
      if (sequence === uploadSequence.current)
        setUploadError(reason instanceof Error ? reason.message : '图片保存失败，请重试')
    } finally {
      if (sequence === uploadSequence.current) setUploadBusy(false)
    }
  }

  return (
    <>
      <section className="settings-section">
        <h3>背景来源</h3>
        <div className="control-stack">
          <div className="segmented background-modes" role="group" aria-label="背景类型">
            {MODES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                disabled={uploadBusy || removeBusy}
                onClick={() => chooseMode(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'builtin' && (
            <div className="scene-options" role="group" aria-label="内置风景">
              {SCENES.map((scene) => (
                <button
                  key={scene.id}
                  type="button"
                  className="scene-option"
                  aria-pressed={bg.mode === 'builtin' && bg.builtinId === scene.id}
                  onClick={() => {
                    void update({ mode: 'builtin', builtinId: scene.id }).catch(() => undefined)
                  }}
                >
                  <span className="scene-thumbnail">
                    <img src={`/backgrounds/${scene.id}.webp`} alt="" />
                    {bg.mode === 'builtin' && bg.builtinId === scene.id && (
                      <span className="scene-check">
                        <Check size={12} aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span>{scene.name}</span>
                </button>
              ))}
            </div>
          )}
          {mode === 'image' && (
            <div className="upload-controls">
              <button
                type="button"
                className={`background-upload${imageUrl ? ' has-image' : ''}`}
                onClick={() => fileInput.current?.click()}
              >
                {imageUrl && <img src={imageUrl} alt="当前上传的背景" />}
                <span className="upload-callout">
                  {imageUrl ? (
                    <ImagePlus size={20} aria-hidden="true" />
                  ) : (
                    <Upload size={23} strokeWidth={1.5} aria-hidden="true" />
                  )}
                  <span>{uploadBusy ? '正在处理图片…' : imageUrl ? '更换图片' : '选择图片'}</span>
                </span>
              </button>
              <input
                ref={fileInput}
                type="file"
                className="sr-only"
                tabIndex={-1}
                aria-label="上传背景图片"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  void upload(event)
                }}
              />
              <p className="setting-hint">支持 JPEG、PNG、WebP，上限 10 MB，仅保存在本机。</p>
              {bg.assetId && (
                <button
                  type="button"
                  className="text-button"
                  disabled={removeBusy}
                  onClick={() => {
                    ++uploadSequence.current
                    setRemoveBusy(true)
                    void clearImage()
                      .then(() => {
                        setModeDraft(null)
                        setUploadError(null)
                      })
                      .catch((reason: unknown) =>
                        setUploadError(
                          reason instanceof Error ? reason.message : '移除失败，请重试',
                        ),
                      )
                      .finally(() => {
                        setRemoveBusy(false)
                        setUploadBusy(false)
                      })
                  }}
                >
                  {removeBusy ? '正在移除…' : '移除已上传图片'}
                </button>
              )}
            </div>
          )}
          {(uploadError || error) && (
            <p role="alert" className="form-error">
              {uploadError || error}
            </p>
          )}
          {mode === 'solid' && (
            <div className="control-stack">
              <div className="color-swatches" role="group" aria-label="推荐纯色">
                {SOLID_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    style={{ background: color }}
                    aria-label={`背景颜色 ${color}`}
                    aria-pressed={bg.solidColor === color}
                    onClick={() => {
                      void update({ solidColor: color }).catch(() => undefined)
                    }}
                  >
                    {bg.solidColor === color && <Check size={17} aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <label className="color-control">
                <span>自定义颜色</span>
                <input
                  type="color"
                  aria-label="自定义背景颜色"
                  value={bg.solidColor}
                  onChange={(event) => {
                    void update({ solidColor: event.target.value }).catch(() => undefined)
                  }}
                />
              </label>
            </div>
          )}
          {mode === 'gradient' && (
            <div className="control-stack">
              <div className="gradient-presets" role="group" aria-label="推荐渐变">
                {GRADIENTS.map(([from, to]) => (
                  <button
                    key={from}
                    type="button"
                    aria-label={`从 ${from} 到 ${to} 的渐变`}
                    aria-pressed={bg.gradientFrom === from && bg.gradientTo === to}
                    style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
                    onClick={() => {
                      void update({ gradientFrom: from, gradientTo: to }).catch(() => undefined)
                    }}
                  />
                ))}
              </div>
              <div className="color-pair">
                <label className="color-control">
                  <span>起点</span>
                  <input
                    type="color"
                    aria-label="渐变起点颜色"
                    value={bg.gradientFrom}
                    onChange={(event) => {
                      void update({ gradientFrom: event.target.value }).catch(() => undefined)
                    }}
                  />
                </label>
                <label className="color-control">
                  <span>终点</span>
                  <input
                    type="color"
                    aria-label="渐变终点颜色"
                    value={bg.gradientTo}
                    onChange={(event) => {
                      void update({ gradientTo: event.target.value }).catch(() => undefined)
                    }}
                  />
                </label>
              </div>
              <label className="select-control">
                <span>渐变方向</span>
                <select
                  value={bg.gradientDirection}
                  onChange={(event) => {
                    void update({ gradientDirection: Number(event.target.value) }).catch(
                      () => undefined,
                    )
                  }}
                >
                  {[45, 90, 135, 180].map((degrees) => (
                    <option key={degrees} value={degrees}>
                      {degrees}°
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      </section>
      <section className="settings-section">
        <h3>画面调整</h3>
        <div key={mode} className="background-adjustments">
          <div>
            <RangeControl
              key={maskResetKey}
              label="背景遮罩透明度"
              displayLabel="背景遮罩"
              value={bg.maskOpacity * 100}
              previewValue={
                values?.maskOpacity === undefined ? undefined : values.maskOpacity * 100
              }
              min={BACKGROUND_APPEARANCE_LIMITS.maskOpacity.min * 100}
              max={BACKGROUND_APPEARANCE_LIMITS.maskOpacity.max * 100}
              suffix="%"
              stacked
              onPreview={(value) => preview({ maskOpacity: value / 100 })}
              onCommit={(value) => update({ maskOpacity: value / 100 })}
            />
            {!isDefaultMask && (
              <button
                type="button"
                className="text-button mask-reset"
                aria-label="恢复默认背景遮罩"
                onClick={() => {
                  const maskOpacity = DEFAULT_SETTINGS.background.maskOpacity
                  const release = preview({ maskOpacity })
                  setMaskResetKey((key) => key + 1)
                  void update({ maskOpacity })
                    .catch(() => undefined)
                    .finally(release)
                }}
              >
                恢复默认
              </button>
            )}
          </div>
          <RangeControl
            label="亮度"
            value={bg.brightness * 100}
            previewValue={values?.brightness === undefined ? undefined : values.brightness * 100}
            min={20}
            max={100}
            suffix="%"
            stacked
            onPreview={(value) => preview({ brightness: value / 100 })}
            onCommit={(value) => update({ brightness: value / 100 })}
          />
          {mode !== 'solid' && (
            <RangeControl
              label="模糊"
              value={bg.blur}
              previewValue={values?.blur}
              min={0}
              max={20}
              suffix="px"
              stacked
              onPreview={(value) => preview({ blur: value })}
              onCommit={(value) => update({ blur: value })}
            />
          )}
        </div>
      </section>
    </>
  )
}
