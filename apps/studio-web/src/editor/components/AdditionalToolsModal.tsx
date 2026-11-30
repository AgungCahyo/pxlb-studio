import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { Icon } from '../icons'
import { bringFloatingSurface } from './floatingStack'
import { FloatingToolPanel } from './FloatingToolPanel'
import { StudioColorField } from './StudioColorField'
import {
  TEXT_FONT_MIN,
  textFontMax,
  type TextPlacement,
  type TextPlacementHandler,
  type TextPlacementPhase,
} from './textPlacement'
import { NumericInput } from '../input/NumericInput'
import { PALETTE_PRESETS } from '../model'
import {
  DEFAULT_COLOR_ADJUSTMENT,
  DEFAULT_LEVELS_PARAMS,
  createDefaultPostProcessEffect,
  generateColorHarmonies,
  type AaCorner,
  type ColorAdjustmentMode,
  type ColorAdjustmentParams,
  type ColorAdjustmentTone,
  type ColorHarmonyMode,
  type LevelsChannel,
  type LevelsParams,
  type OutlineConfig,
  type PostProcessEffect,
  type TextToolParams,
} from '../pixquareTools'

export type AdditionalToolTab =
  | 'color-replace'
  | 'color-adjustment'
  | 'levels'
  | 'outline'
  | 'text'
  | 'color-helper'
  | 'anti-aliasing'
  | 'color-remap'
  | 'post-processing'
  | 'modifiers'

interface AdditionalToolsModalProps {
  readonly activeColor: string
  readonly secondaryColor: string
  readonly paletteColors: readonly string[]
  readonly docWidth: number
  readonly docHeight: number
  readonly documentId: string
  readonly histogramBins: readonly number[]
  readonly levelsChannel: LevelsChannel
  readonly postProcessing: readonly PostProcessEffect[]
  readonly animationSpeedMultiplier: number
  readonly hasSelection: boolean
  readonly onChangeLevelsChannel: (ch: LevelsChannel) => void
  readonly onApplyColorReplace: (opts: {
    fromHex: string
    toHex: string
    tolerance: number
    allFrames: boolean
  }) => void
  readonly onApplyColorAdjustment: (params: ColorAdjustmentParams, allFrames: boolean) => void
  readonly onApplyLevels: (params: LevelsParams, allFrames: boolean) => void
  readonly onApplyOutline: (config: OutlineConfig, allFrames: boolean) => void
  readonly onApplyText: (params: TextToolParams) => void
  readonly onTextPreview?: (params: TextToolParams | null) => void
  readonly placementRef?: MutableRefObject<TextPlacementHandler | null>
  readonly onApplyAutoAa: (corners: readonly AaCorner[], intensity: number, allFrames: boolean) => void
  readonly onApplyColorRemap: (colors: readonly string[], targetCount: number) => void
  readonly onSelectColor: (hex: string) => void
  readonly onAppendPaletteColors: (colors: readonly string[], label: string) => void
  readonly onUpdatePostProcessing: (next: readonly PostProcessEffect[]) => void
  readonly onChangeAnimationSpeed: (multiplier: number) => void
  readonly onBakeAnimationSpeed: (multiplier: number) => void
  readonly openTabs: readonly AdditionalToolTab[]
  readonly onActivateTab: (tab: AdditionalToolTab) => void
  readonly onCloseTab: (tab: AdditionalToolTab) => void
}

const TOOL_TABS: readonly { readonly id: AdditionalToolTab; readonly label: string }[] = [
  { id: 'color-replace', label: 'Color Replace' },
  { id: 'color-adjustment', label: 'Adjustment' },
  { id: 'levels', label: 'Levels' },
  { id: 'outline', label: 'Outline' },
  { id: 'text', label: 'Text' },
  { id: 'color-helper', label: 'Color Helper' },
  { id: 'anti-aliasing', label: 'Anti-Alias' },
  { id: 'color-remap', label: 'Remap' },
  { id: 'post-processing', label: 'Post-FX' },
  { id: 'modifiers', label: 'Modifiers' },
]

export function AdditionalToolsModal({
  activeColor,
  secondaryColor,
  paletteColors,
  docWidth,
  docHeight,
  documentId,
  histogramBins,
  levelsChannel,
  postProcessing,
  animationSpeedMultiplier,
  hasSelection,
  onChangeLevelsChannel,
  onApplyColorReplace,
  onApplyColorAdjustment,
  onApplyLevels,
  onApplyOutline,
  onApplyText,
  onTextPreview,
  placementRef,
  onApplyAutoAa,
  onApplyColorRemap,
  onSelectColor,
  onAppendPaletteColors,
  onUpdatePostProcessing,
  onChangeAnimationSpeed,
  onBakeAnimationSpeed,
  openTabs,
  onActivateTab,
  onCloseTab,
}: AdditionalToolsModalProps) {
  // Shared scope
  const [allFrames, setAllFrames] = useState(false)

  // Color Replace
  const [replaceFrom, setReplaceFrom] = useState(activeColor)
  const [replaceTo, setReplaceTo] = useState(secondaryColor)
  const [replaceTol, setReplaceTol] = useState(0)

  // Color Adjustment
  const [adj, setAdj] = useState<ColorAdjustmentParams>(DEFAULT_COLOR_ADJUSTMENT)

  // Levels
  const [levels, setLevels] = useState<LevelsParams>(DEFAULT_LEVELS_PARAMS)

  // Outline
  const [outlineColor, setOutlineColor] = useState(activeColor)
  const [outlineCorners, setOutlineCorners] = useState<'4-way' | '8-way'>('4-way')
  const [outlineAlign, setOutlineAlign] = useState<'outside' | 'inside'>('outside')
  const [ignoredColors, setIgnoredColors] = useState<string[]>([])
  const [ignoreCandidate, setIgnoreCandidate] = useState(secondaryColor)

  // Text
  const [textValue, setTextValue] = useState('PIXEL')
  const [fontFamily, setFontFamily] = useState('monospace')
  const [customFonts, setCustomFonts] = useState<string[]>([])
  const [fontSize, setFontSize] = useState(10)
  const [textColor, setTextColor] = useState(activeColor)
  const [textAa, setTextAa] = useState(false)
  const [textThreshold, setTextThreshold] = useState(128)
  const [textX, setTextX] = useState(2)
  const [textY, setTextY] = useState(4)
  const [textPreviewOn, setTextPreviewOn] = useState(false)
  const [textColorActive, setTextColorActive] = useState(false)
  const [fontImportError, setFontImportError] = useState('')
  const fontInputRef = useRef<HTMLInputElement | null>(null)
  const liveTextRef = useRef({ x: textX, y: textY, fontSize })
  const textSnapRef = useRef<TextPlacement | null>(null)
  const textUndoRef = useRef<TextPlacement[]>([])
  const textRedoRef = useRef<TextPlacement[]>([])
  const [boundDocumentId, setBoundDocumentId] = useState(documentId)
  if (boundDocumentId !== documentId) {
    setBoundDocumentId(documentId)
    setTextPreviewOn(false)
    setTextX((value) => Math.min(value, Math.max(0, docWidth - 1)))
    setTextY((value) => Math.min(value, Math.max(0, docHeight - 1)))
    setFontSize((value) => Math.min(textFontMax(docHeight), Math.max(TEXT_FONT_MIN, value)))
    textUndoRef.current = []
    textRedoRef.current = []
  }
  liveTextRef.current = { x: textX, y: textY, fontSize }

  const applyPlacement = (next: TextPlacement): void => {
    setTextX(next.x)
    setTextY(next.y)
    setFontSize(next.fontSize)
  }

  useEffect(() => {
    if (placementRef === undefined) return
    placementRef.current = (next, phase: TextPlacementPhase) => {
      if (phase === 'start') {
        textSnapRef.current = liveTextRef.current
        return
      }
      applyPlacement(next)
      if (phase !== 'end') return
      const start = textSnapRef.current
      textSnapRef.current = null
      if (start === null) return
      if (start.x === next.x && start.y === next.y && start.fontSize === next.fontSize) return
      textUndoRef.current.push(start)
      textRedoRef.current = []
    }
    return () => {
      placementRef.current = null
    }
  }, [placementRef])

  const textOpen = openTabs.includes('text')
  const frontTab = openTabs[openTabs.length - 1]

  useEffect(() => {
    if (frontTab !== undefined) bringFloatingSurface(frontTab)
  }, [frontTab])

  useEffect(() => {
    if (textOpen) setTextPreviewOn(true)
  }, [textOpen])

  useEffect(() => {
    if (!textOpen) return
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select') !== null) return
      const mod = event.ctrlKey || event.metaKey
      if (!mod) return
      const key = event.key.toLowerCase()
      const undo = key === 'z' && !event.shiftKey
      const redo = key === 'y' || (key === 'z' && event.shiftKey)
      if (!undo && !redo) return
      if (undo && textUndoRef.current.length === 0) return
      if (redo && textRedoRef.current.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      const current = liveTextRef.current
      if (undo) {
        const previous = textUndoRef.current.pop()
        if (previous === undefined) return
        textRedoRef.current.push(current)
        applyPlacement(previous)
      } else {
        const next = textRedoRef.current.pop()
        if (next === undefined) return
        textUndoRef.current.push(current)
        applyPlacement(next)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [textOpen])

  useEffect(() => {
    if (!textColorActive) return
    setTextColor(activeColor)
  }, [activeColor, textColorActive])

  useEffect(() => {
    if (onTextPreview === undefined) return
    if (!textOpen || !textPreviewOn) {
      onTextPreview(null)
      return
    }
    onTextPreview({
      text: textValue,
      fontFamily,
      fontSize,
      color: textColor,
      antiAlias: textAa,
      threshold: textThreshold,
      x: textX,
      y: textY,
    })
  }, [
    fontFamily,
    fontSize,
    onTextPreview,
    textAa,
    textColor,
    textOpen,
    textPreviewOn,
    textThreshold,
    textValue,
    textX,
    textY,
  ])

  // Color Helper
  const [helperMode, setHelperMode] = useState<ColorHarmonyMode>('hsl-ramp')
  const [helperBase, setHelperBase] = useState(activeColor)
  const [helperAutoUpdate, setHelperAutoUpdate] = useState(true)
  const [helperCount, setHelperCount] = useState(6)

  // Anti-Aliasing
  const [aaIntensity, setAaIntensity] = useState(60)
  const [aaCorners, setAaCorners] = useState<AaCorner[]>(['tl', 'tr', 'bl', 'br'])

  // Color Remap
  const [remapPresetKey, setRemapPresetKey] = useState<string>(Object.keys(PALETTE_PRESETS)[1] ?? 'PICO-8 (16)')
  const [remapTargetCount, setRemapTargetCount] = useState(16)

  const harmonyBase = helperAutoUpdate ? activeColor : helperBase
  const harmonySwatches = useMemo(
    () => generateColorHarmonies(harmonyBase, helperMode, helperCount),
    [harmonyBase, helperCount, helperMode],
  )

  const histogramMax = useMemo(
    () => Math.max(1, ...histogramBins),
    [histogramBins],
  )

  if (openTabs.length === 0) return null

  const toggleCorner = (c: AaCorner) => {
    setAaCorners((prev) =>
      prev.includes(c) ? (prev.length > 1 ? prev.filter((x) => x !== c) : prev) : [...prev, c],
    )
  }

  return (
    <>
      {openTabs.map((tab) => {
        const panelTitle = TOOL_TABS.find((item) => item.id === tab)?.label ?? 'Tool'
        return (
    <FloatingToolPanel
      key={tab}
      open
      title={panelTitle}
      {...(hasSelection ? { note: 'Selection masked' } : {})}
      anchorSelector="[data-testid='additional-tools']"
      positionKey={tab}
      testId="tool-panel"
      cascade={openTabs.indexOf(tab)}
      closeOnEscape={tab === frontTab}
      onActivate={() => onActivateTab(tab)}
      onClose={() => onCloseTab(tab)}
    >
        <div className="additional-tools-body">
          {(tab === 'color-replace' ||
            tab === 'color-adjustment' ||
            tab === 'levels' ||
            tab === 'outline' ||
            tab === 'anti-aliasing') ? (
            <label className="check-row scope-row">
              <input
                type="checkbox"
                checked={allFrames}
                onChange={(e) => setAllFrames(e.target.checked)}
              />
              <span>Apply to all frames on active layer</span>
            </label>
          ) : null}

          {tab === 'color-replace' ? (
            <div className="settings-group">
              <div className="tool-color-pair">
                <label className="select-row">
                  <span>From Color</span>
                  <div className="color-chip-row">
                    <StudioColorField
                      label="Replace from color"
                      value={replaceFrom}
                      paletteColors={paletteColors}
                      onChange={setReplaceFrom}
                    />
                    <button type="button" onClick={() => setReplaceFrom(activeColor)}>
                      Use Primary
                    </button>
                  </div>
                </label>
                <label className="select-row">
                  <span>To Color</span>
                  <div className="color-chip-row">
                    <StudioColorField
                      label="Replace to color"
                      value={replaceTo}
                      paletteColors={paletteColors}
                      onChange={setReplaceTo}
                    />
                    <button type="button" onClick={() => setReplaceTo(secondaryColor)}>
                      Use Secondary
                    </button>
                  </div>
                </label>
              </div>
              <label className="select-row">
                <span>Tolerance ({replaceTol})</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={replaceTol}
                  onChange={(e) => setReplaceTol(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() =>
                  onApplyColorReplace({
                    fromHex: replaceFrom,
                    toHex: replaceTo,
                    tolerance: replaceTol,
                    allFrames,
                  })
                }
              >
                Apply Color Replace
              </button>
            </div>
          ) : null}

          {tab === 'color-adjustment' ? (
            <div className="settings-group">
              <div className="segment-row">
                <button
                  type="button"
                  className={adj.mode === 'hsv' ? 'active' : ''}
                  onClick={() => setAdj((p) => ({ ...p, mode: 'hsv' as ColorAdjustmentMode }))}
                >
                  HSV
                </button>
                <button
                  type="button"
                  className={adj.mode === 'rgb' ? 'active' : ''}
                  onClick={() => setAdj((p) => ({ ...p, mode: 'rgb' as ColorAdjustmentMode }))}
                >
                  RGB
                </button>
              </div>
              <label className="select-row">
                <span>Tone Range</span>
                <select
                  value={adj.tone}
                  onChange={(e) =>
                    setAdj((p) => ({ ...p, tone: e.target.value as ColorAdjustmentTone }))
                  }
                >
                  <option value="all">All Tones</option>
                  <option value="highlights">Highlights</option>
                  <option value="midtones">Midtones</option>
                  <option value="shadows">Shadows</option>
                </select>
              </label>
              {adj.mode === 'hsv' ? (
                <>
                  <label className="select-row">
                    <span>Hue ({adj.hue}°)</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={adj.hue}
                      onChange={(e) => setAdj((p) => ({ ...p, hue: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="select-row">
                    <span>Saturation ({adj.saturation})</span>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={adj.saturation}
                      onChange={(e) => setAdj((p) => ({ ...p, saturation: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="select-row">
                    <span>Brightness ({adj.brightness})</span>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={adj.brightness}
                      onChange={(e) => setAdj((p) => ({ ...p, brightness: Number(e.target.value) }))}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="select-row">
                    <span>Red ({adj.red})</span>
                    <input
                      type="range"
                      min={-255}
                      max={255}
                      value={adj.red}
                      onChange={(e) => setAdj((p) => ({ ...p, red: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="select-row">
                    <span>Green ({adj.green})</span>
                    <input
                      type="range"
                      min={-255}
                      max={255}
                      value={adj.green}
                      onChange={(e) => setAdj((p) => ({ ...p, green: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="select-row">
                    <span>Blue ({adj.blue})</span>
                    <input
                      type="range"
                      min={-255}
                      max={255}
                      value={adj.blue}
                      onChange={(e) => setAdj((p) => ({ ...p, blue: Number(e.target.value) }))}
                    />
                  </label>
                </>
              )}
              <div className="settings-inline-actions">
                <button type="button" onClick={() => setAdj(DEFAULT_COLOR_ADJUSTMENT)}>
                  Reset
                </button>
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => onApplyColorAdjustment(adj, allFrames)}
                >
                  Apply Adjustment
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'levels' ? (
            <div className="settings-group">
              <div className="segment-row">
                {(['rgb', 'r', 'g', 'b', 'a'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    className={levelsChannel === ch ? 'active' : ''}
                    onClick={() => {
                      onChangeLevelsChannel(ch)
                      setLevels((p) => ({ ...p, channel: ch }))
                    }}
                  >
                    {ch.toUpperCase()}
                  </button>
                ))}
              </div>
              <svg className="levels-histogram" viewBox="0 0 256 64" preserveAspectRatio="none">
                {histogramBins.map((count, i) => {
                  const h = Math.round((count / histogramMax) * 60)
                  if (h <= 0) return null
                  return (
                    <rect
                      key={i}
                      x={i}
                      y={64 - h}
                      width={1}
                      height={h}
                      fill={
                        levelsChannel === 'r'
                          ? '#ef4444'
                          : levelsChannel === 'g'
                            ? '#22c55e'
                            : levelsChannel === 'b'
                              ? '#3b82f6'
                              : '#d1d5db'
                      }
                    />
                  )
                })}
              </svg>
              <label className="select-row">
                <span>Input Black ({levels.inBlack})</span>
                <input
                  type="range"
                  min={0}
                  max={250}
                  value={levels.inBlack}
                  onChange={(e) => setLevels((p) => ({ ...p, inBlack: Math.min(p.inWhite - 1, Number(e.target.value)) }))}
                />
              </label>
              <label className="select-row">
                <span>Gamma ({levels.gamma.toFixed(2)})</span>
                <input
                  type="range"
                  min={20}
                  max={300}
                  value={Math.round(levels.gamma * 100)}
                  onChange={(e) => setLevels((p) => ({ ...p, gamma: Number(e.target.value) / 100 }))}
                />
              </label>
              <label className="select-row">
                <span>Input White ({levels.inWhite})</span>
                <input
                  type="range"
                  min={5}
                  max={255}
                  value={levels.inWhite}
                  onChange={(e) => setLevels((p) => ({ ...p, inWhite: Math.max(p.inBlack + 1, Number(e.target.value)) }))}
                />
              </label>
              <label className="select-row">
                <span>Output Range ({levels.outBlack}..{levels.outWhite})</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={254}
                    aria-label="Levels output black"
                    value={levels.outBlack}
                    onCommit={(outBlack) => setLevels((p) => ({ ...p, outBlack }))}
                  />
                  <NumericInput
                    min={1}
                    max={255}
                    aria-label="Levels output white"
                    value={levels.outWhite}
                    onCommit={(outWhite) => setLevels((p) => ({ ...p, outWhite }))}
                  />
                </div>
              </label>
              <div className="settings-inline-actions">
                <button type="button" onClick={() => setLevels({ ...DEFAULT_LEVELS_PARAMS, channel: levelsChannel })}>
                  Reset
                </button>
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => onApplyLevels({ ...levels, channel: levelsChannel }, allFrames)}
                >
                  Apply Levels
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'outline' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Outline Color</span>
                <div className="color-chip-row">
                  <StudioColorField
                    label="Outline color"
                    value={outlineColor}
                    paletteColors={paletteColors}
                    onChange={setOutlineColor}
                  />
                  <button type="button" onClick={() => setOutlineColor(activeColor)}>
                    Active Color
                  </button>
                </div>
              </label>
              <label className="select-row">
                <span>Corners</span>
                <select
                  value={outlineCorners}
                  onChange={(e) => setOutlineCorners(e.target.value as '4-way' | '8-way')}
                >
                  <option value="4-way">4-Way (Cardinal)</option>
                  <option value="8-way">8-Way (Include Diagonals)</option>
                </select>
              </label>
              <label className="select-row">
                <span>Alignment</span>
                <select
                  value={outlineAlign}
                  onChange={(e) => setOutlineAlign(e.target.value as 'outside' | 'inside')}
                >
                  <option value="outside">Outside Shape</option>
                  <option value="inside">Inside Shape</option>
                </select>
              </label>
              <details className="tool-fold">
                <summary>Ignore colors</summary>
                <div className="select-row">
                  <span>Color</span>
                  <div className="color-chip-row">
                    <StudioColorField
                      label="Outline ignore color"
                      value={ignoreCandidate}
                      paletteColors={paletteColors}
                      onChange={setIgnoreCandidate}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const hex = ignoreCandidate.toLowerCase()
                        if (!ignoredColors.includes(hex)) setIgnoredColors((p) => [...p, hex])
                      }}
                    >
                      + Ignore
                    </button>
                  </div>
                </div>
                {ignoredColors.length > 0 ? (
                  <div className="ignored-swatches-row">
                    {ignoredColors.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className="ignored-chip"
                        style={{ backgroundColor: hex }}
                        title={`Remove ${hex} from ignore list`}
                        onClick={() => setIgnoredColors((p) => p.filter((c) => c !== hex))}
                      >
                        ×
                      </button>
                    ))}
                  </div>
                ) : null}
              </details>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() =>
                  onApplyOutline(
                    {
                      color: outlineColor,
                      corners: outlineCorners,
                      alignment: outlineAlign,
                      ignoredColors,
                    },
                    allFrames,
                  )
                }
              >
                Apply Outline
              </button>
            </div>
          ) : null}

          {tab === 'text' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Text</span>
                <input
                  type="text"
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  placeholder="Enter pixel text..."
                />
              </label>
              <label className="select-row">
                <span>Font</span>
                <div className="color-chip-row">
                  <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
                    <option value="monospace">Monospace</option>
                    <option value="sans-serif">Sans-Serif</option>
                    <option value="serif">Serif</option>
                    {customFonts.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => fontInputRef.current?.click()}>
                    + Font
                  </button>
                  <input
                    ref={fontInputRef}
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    className="hidden-input"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      const fontName = file.name.replace(/\.[^.]+$/, '')
                      void file
                        .arrayBuffer()
                        .then((buf) => {
                          const face = new FontFace(fontName, buf)
                          return face.load().then((loaded) => {
                            document.fonts.add(loaded)
                            setCustomFonts((prev) => (prev.includes(fontName) ? prev : [...prev, fontName]))
                            setFontFamily(fontName)
                            setFontImportError('')
                          })
                        })
                        .catch(() => {
                          setFontImportError('Could not load that font file')
                        })
                      e.target.value = ''
                    }}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>Size ({fontSize}px)</span>
                <input
                  type="range"
                  min={5}
                  max={textFontMax(docHeight)}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                />
              </label>
              <label className="select-row">
                <span>Position (X, Y)</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={Math.max(0, docWidth - 1)}
                    aria-label="Text position X"
                    value={textX}
                    onCommit={(value) => {
                      const current = liveTextRef.current
                      if (current.x === value) return
                      textUndoRef.current.push(current)
                      textRedoRef.current = []
                      setTextX(value)
                    }}
                  />
                  <NumericInput
                    min={0}
                    max={Math.max(0, docHeight - 1)}
                    aria-label="Text position Y"
                    value={textY}
                    onCommit={(value) => {
                      const current = liveTextRef.current
                      if (current.y === value) return
                      textUndoRef.current.push(current)
                      textRedoRef.current = []
                      setTextY(value)
                    }}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>Color</span>
                <StudioColorField
                  label="Text color"
                  value={textColor}
                  paletteColors={paletteColors}
                  onChange={setTextColor}
                  onOpenChange={setTextColorActive}
                />
              </label>
              {fontImportError !== '' ? <p className="text-font-error">{fontImportError}</p> : null}
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="text-preview-toggle"
                  checked={textPreviewOn}
                  onChange={(e) => setTextPreviewOn(e.target.checked)}
                />
                <span>Preview</span>
              </label>
              <details className="tool-fold">
                <summary>Rendering</summary>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={textAa}
                    onChange={(e) => setTextAa(e.target.checked)}
                  />
                  <span>Anti-aliasing</span>
                </label>
                {!textAa ? (
                  <label className="select-row">
                    <span>Alpha Threshold ({textThreshold})</span>
                    <input
                      type="range"
                      min={16}
                      max={240}
                      value={textThreshold}
                      onChange={(e) => setTextThreshold(Number(e.target.value))}
                    />
                  </label>
                ) : null}
              </details>
              <p className="panel-note">
                Preview only. These pixels are not part of the artwork until you stamp.
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() =>
                  onApplyText({
                    text: textValue,
                    fontFamily,
                    fontSize,
                    color: textColor,
                    antiAlias: textAa,
                    threshold: textThreshold,
                    x: textX,
                    y: textY,
                  })
                }
              >
                Stamp Text onto Active Cel
              </button>
            </div>
          ) : null}

          {tab === 'color-helper' ? (
            <div className="settings-group">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={helperAutoUpdate}
                  onChange={(e) => setHelperAutoUpdate(e.target.checked)}
                />
                <span>Auto-update from active primary color</span>
              </label>
              {!helperAutoUpdate ? (
                <label className="select-row">
                  <span>Base Color</span>
                  <StudioColorField
                    label="Harmony base color"
                    value={helperBase}
                    paletteColors={paletteColors}
                    onChange={setHelperBase}
                  />
                </label>
              ) : null}
              <label className="select-row">
                <span>Harmony Mode</span>
                <select
                  value={helperMode}
                  onChange={(e) => setHelperMode(e.target.value as ColorHarmonyMode)}
                >
                  <option value="hsl-ramp">Hue-Shifted Ramp</option>
                  <option value="complementary">Complementary</option>
                  <option value="analogous">Analogous</option>
                  <option value="triadic">Triadic</option>
                  <option value="tetradic">Tetradic</option>
                  <option value="shades-tints">Shades &amp; Tints</option>
                </select>
              </label>
              <label className="select-row">
                <span>Swatch Count ({helperCount})</span>
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={helperCount}
                  onChange={(e) => setHelperCount(Number(e.target.value))}
                />
              </label>
              <div className="harmony-strip">
                {harmonySwatches.map((hex, i) => (
                  <button
                    key={`${hex}-${i}`}
                    type="button"
                    className="harmony-swatch"
                    style={{ backgroundColor: hex }}
                    title={`Select ${hex.toUpperCase()}`}
                    onClick={() => onSelectColor(hex)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => onAppendPaletteColors(harmonySwatches, `Added ${harmonySwatches.length} harmony colors`)}
              >
                Add All Harmonies to Palette
              </button>
            </div>
          ) : null}

          {tab === 'anti-aliasing' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Intensity ({aaIntensity}%)</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={aaIntensity}
                  onChange={(e) => setAaIntensity(Number(e.target.value))}
                />
              </label>
              <div className="select-row">
                <span>Target L-Corners</span>
                <div className="segment-row">
                  {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      className={aaCorners.includes(corner) ? 'active' : ''}
                      onClick={() => toggleCorner(corner)}
                    >
                      {corner.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => onApplyAutoAa(aaCorners, aaIntensity, allFrames)}
              >
                Apply Auto Anti-Aliasing
              </button>
            </div>
          ) : null}

          {tab === 'color-remap' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Target Preset Palette</span>
                <select
                  value={remapPresetKey}
                  onChange={(e) => setRemapPresetKey(e.target.value)}
                >
                  <option value="__current__">Current Palette ({paletteColors.length})</option>
                  {Object.keys(PALETTE_PRESETS).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-row">
                <span>Reduce Palette Colors ({remapTargetCount})</span>
                <input
                  type="range"
                  min={2}
                  max={Math.max(2, Math.min(64, paletteColors.length))}
                  value={Math.min(remapTargetCount, Math.max(2, paletteColors.length))}
                  onChange={(e) => setRemapTargetCount(Number(e.target.value))}
                />
              </label>
              <div className="settings-inline-actions">
                <button
                  type="button"
                  onClick={() => onApplyColorRemap(paletteColors, remapTargetCount)}
                >
                  Reduce to {remapTargetCount} Colors
                </button>
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => {
                    const colors =
                      remapPresetKey === '__current__'
                        ? paletteColors
                        : (PALETTE_PRESETS[remapPresetKey] ?? paletteColors)
                    onApplyColorRemap(colors, colors.length)
                  }}
                >
                  Remap to Selected Palette
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'post-processing' ? (
            <div className="settings-group">
              <div className="fx-add-bar">
                <span>Add Effect:</span>
                {(
                  [
                    ['crt', 'CRT'],
                    ['vignette', 'Vignette'],
                    ['bloom', 'Bloom'],
                    ['round-pixel', 'Round Pixel'],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      onUpdatePostProcessing([...postProcessing, createDefaultPostProcessEffect(type)])
                    }
                  >
                    + {label}
                  </button>
                ))}
              </div>
              {postProcessing.length === 0 ? (
                <p className="panel-note">
                  No active post-processing effects. Add CRT, Vignette, Bloom, or Round Pixel above.
                </p>
              ) : (
                <div className="fx-stack-list">
                  {postProcessing.map((fx, idx) => (
                    <div key={fx.id} className="fx-card">
                      <div className="fx-card-head">
                        <label className="check-row">
                          <input
                            type="checkbox"
                            checked={fx.enabled}
                            onChange={(e) =>
                              onUpdatePostProcessing(
                                postProcessing.map((item) =>
                                  item.id === fx.id ? { ...item, enabled: e.target.checked } : item,
                                ),
                              )
                            }
                          />
                          <strong>{fx.type.toUpperCase()}</strong>
                        </label>
                        <div className="head-actions">
                          {idx > 0 ? (
                            <button
                              type="button"
                              className="mini-button"
                              aria-label="Move effect up"
                              onClick={() => {
                                const next = [...postProcessing]
                                const tmp = next[idx - 1]!
                                next[idx - 1] = fx
                                next[idx] = tmp
                                onUpdatePostProcessing(next)
                              }}
                            >
                              <Icon name="up" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="mini-button"
                            aria-label="Remove effect"
                            onClick={() =>
                              onUpdatePostProcessing(postProcessing.filter((item) => item.id !== fx.id))
                            }
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      </div>
                      {fx.type === 'crt' ? (
                        <div className="fx-sliders">
                          <label className="select-row">
                            <span>Scanlines ({fx.scanlineOpacity}%)</span>
                            <input
                              type="range"
                              min={0}
                              max={90}
                              value={fx.scanlineOpacity}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'crt'
                                      ? { ...it, scanlineOpacity: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                          <label className="select-row">
                            <span>Chromatic Shift ({fx.chromatic}px)</span>
                            <input
                              type="range"
                              min={0}
                              max={3}
                              value={fx.chromatic}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'crt'
                                      ? { ...it, chromatic: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                        </div>
                      ) : null}
                      {fx.type === 'vignette' ? (
                        <div className="fx-sliders">
                          <label className="select-row">
                            <span>Intensity ({fx.intensity}%)</span>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              value={fx.intensity}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'vignette'
                                      ? { ...it, intensity: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                          <label className="select-row">
                            <span>Radius ({fx.radius}%)</span>
                            <input
                              type="range"
                              min={20}
                              max={95}
                              value={fx.radius}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'vignette'
                                      ? { ...it, radius: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                        </div>
                      ) : null}
                      {fx.type === 'bloom' ? (
                        <div className="fx-sliders">
                          <label className="select-row">
                            <span>Threshold ({fx.threshold})</span>
                            <input
                              type="range"
                              min={60}
                              max={250}
                              value={fx.threshold}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'bloom'
                                      ? { ...it, threshold: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                          <label className="select-row">
                            <span>Intensity ({fx.intensity}%)</span>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              value={fx.intensity}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'bloom'
                                      ? { ...it, intensity: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                        </div>
                      ) : null}
                      {fx.type === 'round-pixel' ? (
                        <div className="fx-sliders">
                          <label className="select-row">
                            <span>Roundness ({fx.roundness}%)</span>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              value={fx.roundness}
                              onChange={(e) =>
                                onUpdatePostProcessing(
                                  postProcessing.map((it) =>
                                    it.id === fx.id && it.type === 'round-pixel'
                                      ? { ...it, roundness: Number(e.target.value) }
                                      : it,
                                  ),
                                )
                              }
                            />
                          </label>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === 'modifiers' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Playback Speed Multiplier ({animationSpeedMultiplier.toFixed(2)}×)</span>
                <input
                  type="range"
                  min={25}
                  max={400}
                  step={5}
                  value={Math.round(animationSpeedMultiplier * 100)}
                  onChange={(e) => onChangeAnimationSpeed(Number(e.target.value) / 100)}
                />
              </label>
              <div className="preset-chips">
                {[0.5, 1, 1.5, 2, 3].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={Math.abs(animationSpeedMultiplier - s) < 0.01 ? 'active' : ''}
                    onClick={() => onChangeAnimationSpeed(s)}
                  >
                    {s}×
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => onBakeAnimationSpeed(animationSpeedMultiplier)}
              >
                Bake Speed Into All Frame Durations
              </button>
              <p className="panel-note">
                Adjusting playback multiplier previews animation speed non-destructively. Baking scales every frame&apos;s millisecond duration permanently (undoable).
              </p>
            </div>
          ) : null}
        </div>
    </FloatingToolPanel>
        )
      })}
    </>
  )
}
