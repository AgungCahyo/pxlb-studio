import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import type { DocumentEffect, Id, LayerNode } from '@pxlb/document'
import { Icon } from '../icons'
import type { MessageId } from '../locale'
import { useStudioText } from '../localeContext'
import { bringFloatingSurface } from './floatingStack'
import { EffectsPanel } from './EffectsPanel'
import { FloatingToolPanel } from './FloatingToolPanel'
import { setColorDragData } from '../colorDrag'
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
  DEFAULT_TEXT_TOOL_CONFIG,
  TEXT_FONT_PRESETS,
  TEXT_TOOL_BOUNDS,
  loadPersistedTextToolConfig,
  savePersistedTextToolConfig,
  type PersistedTextToolConfig,
} from '../tools/toolSystem'
import {
  DEFAULT_COLOR_ADJUSTMENT,
  DEFAULT_LEVELS_PARAMS,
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
  type TextAlignMode,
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
  readonly recentColors?: readonly string[]
  readonly docWidth: number
  readonly docHeight: number
  readonly documentId: string
  readonly layers: readonly LayerNode[]
  readonly activeLayerId: Id
  readonly documentEffects: readonly DocumentEffect[]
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
  readonly onCommitEffects: (next: readonly DocumentEffect[], label: string) => void
  readonly onBakeEffect?: (effectId: Id) => void
  readonly onPreviewEffects?: (next: readonly DocumentEffect[] | null) => void
  readonly onUpdatePostProcessing: (next: readonly PostProcessEffect[]) => void
  readonly onChangeAnimationSpeed: (multiplier: number) => void
  readonly onBakeAnimationSpeed: (multiplier: number) => void
  readonly textToolConfig?: PersistedTextToolConfig | undefined
  readonly onUpdateTextToolConfig?: ((patch: Partial<PersistedTextToolConfig>) => void) | undefined
  readonly onResetTextToolConfig?: (() => void) | undefined
  readonly openTabs: readonly AdditionalToolTab[]
  readonly onActivateTab: (tab: AdditionalToolTab) => void
  readonly onCloseTab: (tab: AdditionalToolTab) => void
}

const TOOL_TABS: readonly { readonly id: AdditionalToolTab; readonly labelKey: MessageId }[] = [
  { id: 'color-replace', labelKey: 'addTools.tab.replace' },
  { id: 'color-adjustment', labelKey: 'addTools.tab.adjust' },
  { id: 'levels', labelKey: 'addTools.tab.levels' },
  { id: 'outline', labelKey: 'addTools.tab.outline' },
  { id: 'text', labelKey: 'addTools.tab.text' },
  { id: 'color-helper', labelKey: 'addTools.tab.colorHelper' },
  { id: 'anti-aliasing', labelKey: 'addTools.extra.tabAaShort' },
  { id: 'color-remap', labelKey: 'addTools.extra.tabRemapShort' },
  { id: 'post-processing', labelKey: 'addTools.tab.postFx' },
  { id: 'modifiers', labelKey: 'addTools.tab.modifiers' },
]

export function AdditionalToolsModal({
  activeColor,
  secondaryColor,
  paletteColors,
  recentColors = [],
  docWidth,
  docHeight,
  documentId,
  layers,
  activeLayerId,
  documentEffects,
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
  onCommitEffects,
  onBakeEffect,
  onPreviewEffects,
  onUpdatePostProcessing,
  onChangeAnimationSpeed,
  onBakeAnimationSpeed,
  textToolConfig: externalTextToolConfig,
  onUpdateTextToolConfig,
  onResetTextToolConfig,
  openTabs,
  onActivateTab,
  onCloseTab,
}: AdditionalToolsModalProps) {
  const t = useStudioText()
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

  // Text (single source of truth via externalTextToolConfig when provided)
  const [fallbackTextCfg, setFallbackTextCfg] = useState<PersistedTextToolConfig>(() =>
    loadPersistedTextToolConfig(),
  )
  const resolvedTextCfg = externalTextToolConfig ?? fallbackTextCfg
  const updateSharedTextConfig = (patch: Partial<PersistedTextToolConfig>): void => {
    if (onUpdateTextToolConfig !== undefined) {
      onUpdateTextToolConfig(patch)
      return
    }
    setFallbackTextCfg((curr) => {
      const next = { ...curr, ...patch }
      savePersistedTextToolConfig(next)
      return next
    })
  }
  const resetSharedTextConfig = (): void => {
    if (onResetTextToolConfig !== undefined) {
      onResetTextToolConfig()
      return
    }
    setFallbackTextCfg(DEFAULT_TEXT_TOOL_CONFIG)
    savePersistedTextToolConfig(DEFAULT_TEXT_TOOL_CONFIG)
  }

  const fontFamily = resolvedTextCfg.fontFamily
  const fontSize = Math.min(textFontMax(docHeight), Math.max(TEXT_FONT_MIN, resolvedTextCfg.fontSize))
  const textAa = resolvedTextCfg.antiAlias
  const textThreshold = resolvedTextCfg.threshold
  const textAlign: TextAlignMode = resolvedTextCfg.align
  const textLineSpacing = resolvedTextCfg.lineSpacing
  const textLetterSpacing = resolvedTextCfg.letterSpacing

  const [textValue, setTextValue] = useState('PIXEL')
  const [customFonts, setCustomFonts] = useState<string[]>([])
  const [textColor, setTextColor] = useState(activeColor)
  const [textX, setTextX] = useState(2)
  const [textY, setTextY] = useState(4)
  const [textPreviewOn, setTextPreviewOn] = useState(false)
  const [textColorActive, setTextColorActive] = useState(false)
  const [fontImportError, setFontImportError] = useState('')
  const fontInputRef = useRef<HTMLInputElement | null>(null)
  const liveTextRef = useRef({ x: textX, y: textY, fontSize })
  const colorDragged = useRef(false)
  const textSnapRef = useRef<TextPlacement | null>(null)
  const textUndoRef = useRef<TextPlacement[]>([])
  const textRedoRef = useRef<TextPlacement[]>([])
  const [boundDocumentId, setBoundDocumentId] = useState(documentId)
  if (boundDocumentId !== documentId) {
    setBoundDocumentId(documentId)
    setTextPreviewOn(false)
    setTextX((value) => Math.min(value, Math.max(0, docWidth - 1)))
    setTextY((value) => Math.min(value, Math.max(0, docHeight - 1)))
    textUndoRef.current = []
    textRedoRef.current = []
  }
  liveTextRef.current = { x: textX, y: textY, fontSize }

  const applyPlacement = (next: TextPlacement): void => {
    setTextX(next.x)
    setTextY(next.y)
    updateSharedTextConfig({ fontSize: next.fontSize })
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
      align: textAlign,
      lineSpacing: textLineSpacing,
      letterSpacing: textLetterSpacing,
    })
  }, [
    fontFamily,
    fontSize,
    onTextPreview,
    textAa,
    textAlign,
    textColor,
    textLetterSpacing,
    textLineSpacing,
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
        const tabEntry = TOOL_TABS.find((item) => item.id === tab)
        const panelTitle = tabEntry !== undefined ? t(tabEntry.labelKey) : ''
        return (
    <FloatingToolPanel
      key={tab}
      open
      title={panelTitle}
      {...(hasSelection ? { note: t('addTools.selectionMasked') } : {})}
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
              <span>{t('addTools.applyAllFrames')}</span>
            </label>
          ) : null}

          {tab === 'color-replace' ? (
            <div className="settings-group">
              <div className="tool-color-pair">
                <label className="select-row">
                  <span>{t('addTools.replace.from')}</span>
                  <div className="color-chip-row">
                    <StudioColorField
                      label={t('addTools.extra.replaceFromAria')}
                      value={replaceFrom}
                      paletteColors={paletteColors}
                      onChange={setReplaceFrom}
                    />
                    <button type="button" className="button" onClick={() => setReplaceFrom(activeColor)}>
                      {t('addTools.replace.usePrimary')}
                    </button>
                  </div>
                </label>
                <label className="select-row">
                  <span>{t('addTools.replace.to')}</span>
                  <div className="color-chip-row">
                    <StudioColorField
                      label={t('addTools.extra.replaceToAria')}
                      value={replaceTo}
                      paletteColors={paletteColors}
                      onChange={setReplaceTo}
                    />
                    <button type="button" className="button" onClick={() => setReplaceTo(secondaryColor)}>
                      {t('addTools.replace.useSecondary')}
                    </button>
                  </div>
                </label>
              </div>
              <label className="select-row">
                <span>{t('addTools.replace.tol')} ({replaceTol})</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={replaceTol}
                    onChange={(e) => setReplaceTol(Number(e.target.value))}
                  />
                  <NumericInput
                    data-testid="color-replace-tol-num"
                    aria-label={t('addTools.replace.tol')}
                    min={0}
                    max={100}
                    defaultValue={0}
                    commitOnValidChange
                    value={replaceTol}
                    onCommit={setReplaceTol}
                  />
                </div>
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
                {t('addTools.replace.apply')}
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
                <span>{t('addTools.adjust.toneRange')}</span>
                <select
                  value={adj.tone}
                  onChange={(e) =>
                    setAdj((p) => ({ ...p, tone: e.target.value as ColorAdjustmentTone }))
                  }
                >
                  <option value="all">{t('addTools.adjust.all')}</option>
                  <option value="highlights">{t('addTools.adjust.highlights')}</option>
                  <option value="midtones">{t('addTools.adjust.midtones')}</option>
                  <option value="shadows">{t('addTools.adjust.shadows')}</option>
                </select>
              </label>
              {adj.mode === 'hsv' ? (
                <>
                  <label className="select-row">
                    <span>{t('addTools.adjust.hue')} ({adj.hue}°)</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={adj.hue}
                        onChange={(e) => setAdj((p) => ({ ...p, hue: Number(e.target.value) }))}
                      />
                      <NumericInput
                        data-testid="color-adj-hue-num"
                        aria-label={t('addTools.adjust.hue')}
                        min={-180}
                        max={180}
                        defaultValue={0}
                        commitOnValidChange
                        value={adj.hue}
                        onCommit={(hue) => setAdj((p) => ({ ...p, hue }))}
                      />
                    </div>
                  </label>
                  <label className="select-row">
                    <span>{t('addTools.adjust.saturation')} ({adj.saturation})</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={adj.saturation}
                        onChange={(e) => setAdj((p) => ({ ...p, saturation: Number(e.target.value) }))}
                      />
                      <NumericInput
                        data-testid="color-adj-saturation-num"
                        aria-label={t('addTools.adjust.saturation')}
                        min={-100}
                        max={100}
                        defaultValue={0}
                        commitOnValidChange
                        value={adj.saturation}
                        onCommit={(saturation) => setAdj((p) => ({ ...p, saturation }))}
                      />
                    </div>
                  </label>
                  <label className="select-row">
                    <span>{t('addTools.adjust.brightness')} ({adj.brightness})</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={adj.brightness}
                        onChange={(e) => setAdj((p) => ({ ...p, brightness: Number(e.target.value) }))}
                      />
                      <NumericInput
                        data-testid="color-adj-brightness-num"
                        aria-label={t('addTools.adjust.brightness')}
                        min={-100}
                        max={100}
                        defaultValue={0}
                        commitOnValidChange
                        value={adj.brightness}
                        onCommit={(brightness) => setAdj((p) => ({ ...p, brightness }))}
                      />
                    </div>
                  </label>
                </>
              ) : (
                <>
                  <label className="select-row">
                    <span>{t('addTools.adjust.red')} ({adj.red})</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        min={-255}
                        max={255}
                        value={adj.red}
                        onChange={(e) => setAdj((p) => ({ ...p, red: Number(e.target.value) }))}
                      />
                      <NumericInput
                        data-testid="color-adj-red-num"
                        aria-label={t('addTools.adjust.red')}
                        min={-255}
                        max={255}
                        defaultValue={0}
                        commitOnValidChange
                        value={adj.red}
                        onCommit={(red) => setAdj((p) => ({ ...p, red }))}
                      />
                    </div>
                  </label>
                  <label className="select-row">
                    <span>{t('addTools.adjust.green')} ({adj.green})</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        min={-255}
                        max={255}
                        value={adj.green}
                        onChange={(e) => setAdj((p) => ({ ...p, green: Number(e.target.value) }))}
                      />
                      <NumericInput
                        data-testid="color-adj-green-num"
                        aria-label={t('addTools.adjust.green')}
                        min={-255}
                        max={255}
                        defaultValue={0}
                        commitOnValidChange
                        value={adj.green}
                        onCommit={(green) => setAdj((p) => ({ ...p, green }))}
                      />
                    </div>
                  </label>
                  <label className="select-row">
                    <span>{t('addTools.adjust.blue')} ({adj.blue})</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        min={-255}
                        max={255}
                        value={adj.blue}
                        onChange={(e) => setAdj((p) => ({ ...p, blue: Number(e.target.value) }))}
                      />
                      <NumericInput
                        data-testid="color-adj-blue-num"
                        aria-label={t('addTools.adjust.blue')}
                        min={-255}
                        max={255}
                        defaultValue={0}
                        commitOnValidChange
                        value={adj.blue}
                        onCommit={(blue) => setAdj((p) => ({ ...p, blue }))}
                      />
                    </div>
                  </label>
                </>
              )}
              <div className="settings-inline-actions">
                <button type="button" className="button button-subtle" onClick={() => setAdj(DEFAULT_COLOR_ADJUSTMENT)}>
                  {t('common.reset')}
                </button>
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => onApplyColorAdjustment(adj, allFrames)}
                >
                  {t('addTools.adjust.apply')}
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
                <span>{t('addTools.levels.black')} ({levels.inBlack})</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={0}
                    max={250}
                    value={levels.inBlack}
                    onChange={(e) => setLevels((p) => ({ ...p, inBlack: Math.min(p.inWhite - 1, Number(e.target.value)) }))}
                  />
                  <NumericInput
                    data-testid="levels-in-black-num"
                    aria-label={t('addTools.levels.black')}
                    min={0}
                    max={Math.max(0, levels.inWhite - 1)}
                    defaultValue={0}
                    commitOnValidChange
                    value={levels.inBlack}
                    onCommit={(inBlack) => setLevels((p) => ({ ...p, inBlack: Math.min(p.inWhite - 1, inBlack) }))}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.levels.gamma')} ({levels.gamma.toFixed(2)})</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={20}
                    max={300}
                    value={Math.round(levels.gamma * 100)}
                    onChange={(e) => setLevels((p) => ({ ...p, gamma: Number(e.target.value) / 100 }))}
                  />
                  <NumericInput
                    data-testid="levels-gamma-num"
                    aria-label={t('addTools.levels.gamma')}
                    min={0.2}
                    max={3}
                    integer={false}
                    step={0.05}
                    fineStep={0.01}
                    defaultValue={1}
                    commitOnValidChange
                    value={Number(levels.gamma.toFixed(2))}
                    onCommit={(gamma) => setLevels((p) => ({ ...p, gamma }))}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.levels.white')} ({levels.inWhite})</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={5}
                    max={255}
                    value={levels.inWhite}
                    onChange={(e) => setLevels((p) => ({ ...p, inWhite: Math.max(p.inBlack + 1, Number(e.target.value)) }))}
                  />
                  <NumericInput
                    data-testid="levels-in-white-num"
                    aria-label={t('addTools.levels.white')}
                    min={Math.min(255, levels.inBlack + 1)}
                    max={255}
                    defaultValue={255}
                    commitOnValidChange
                    value={levels.inWhite}
                    onCommit={(inWhite) => setLevels((p) => ({ ...p, inWhite: Math.max(p.inBlack + 1, inWhite) }))}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.levels.output')} ({levels.outBlack}..{levels.outWhite})</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={254}
                    aria-label={t('addTools.extra.outBlackAria')}
                    value={levels.outBlack}
                    onCommit={(outBlack) => setLevels((p) => ({ ...p, outBlack }))}
                  />
                  <NumericInput
                    min={1}
                    max={255}
                    aria-label={t('addTools.extra.outWhiteAria')}
                    value={levels.outWhite}
                    onCommit={(outWhite) => setLevels((p) => ({ ...p, outWhite }))}
                  />
                </div>
              </label>
              <div className="settings-inline-actions">
                <button type="button" className="button button-subtle" onClick={() => setLevels({ ...DEFAULT_LEVELS_PARAMS, channel: levelsChannel })}>
                  {t('common.reset')}
                </button>
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => onApplyLevels({ ...levels, channel: levelsChannel }, allFrames)}
                >
                  {t('addTools.levels.apply')}
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'outline' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('addTools.outline.color')}</span>
                <div className="color-chip-row">
                  <StudioColorField
                    label={t('addTools.outline.color')}
                    value={outlineColor}
                    paletteColors={paletteColors}
                    onChange={setOutlineColor}
                  />
                  <button type="button" className="button" onClick={() => setOutlineColor(activeColor)}>
                    {t('addTools.outline.activeColor')}
                  </button>
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.outline.corners')}</span>
                <select
                  value={outlineCorners}
                  onChange={(e) => setOutlineCorners(e.target.value as '4-way' | '8-way')}
                >
                  <option value="4-way">{t('addTools.extra.outline4way')}</option>
                  <option value="8-way">{t('addTools.extra.outline8way')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('addTools.outline.alignment')}</span>
                <select
                  value={outlineAlign}
                  onChange={(e) => setOutlineAlign(e.target.value as 'outside' | 'inside')}
                >
                  <option value="outside">{t('addTools.outline.outside')}</option>
                  <option value="inside">{t('addTools.outline.inside')}</option>
                </select>
              </label>
              <details className="tool-fold">
                <summary>{t('addTools.outline.ignore')}</summary>
                <div className="select-row">
                  <span>{t('addTools.text.color')}</span>
                  <div className="color-chip-row">
                    <StudioColorField
                      label={t('addTools.outline.ignore')}
                      value={ignoreCandidate}
                      paletteColors={paletteColors}
                      onChange={setIgnoreCandidate}
                    />
                    <button
                      type="button"
                      className="button"
                      onClick={() => {
                        const hex = ignoreCandidate.toLowerCase()
                        if (!ignoredColors.includes(hex)) setIgnoredColors((p) => [...p, hex])
                      }}
                    >
                      {t('addTools.outline.addIgnore')}
                    </button>
                  </div>
                </div>
                {ignoredColors.length > 0 ? (
                  <div className="ignored-swatches-row">
                    {ignoredColors.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        draggable
                        className="ignored-chip color-drag-source"
                        style={{ backgroundColor: hex }}
                        title={t('addTools.extra.removeIgnoreTitle', { hex })}
                        onDragStart={(event) => {
                          colorDragged.current = true
                          setColorDragData(event, hex)
                        }}
                        onClick={() => {
                          if (colorDragged.current) {
                            colorDragged.current = false
                            return
                          }
                          setIgnoredColors((p) => p.filter((c) => c !== hex))
                        }}
                      >
                        <Icon name="close" />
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
                {t('addTools.outline.apply')}
              </button>
            </div>
          ) : null}

          {tab === 'text' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('addTools.text.label')}</span>
                <input
                  type="text"
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  placeholder={t('addTools.extra.textPlaceholder')}
                />
              </label>
              <label className="select-row">
                <span>{t('addTools.text.font')}</span>
                <div className="color-chip-row">
                  <select
                    data-testid="text-font-select"
                    value={fontFamily}
                    onChange={(e) => updateSharedTextConfig({ fontFamily: e.target.value })}
                  >
                    {TEXT_FONT_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset === 'monospace'
                          ? t('addTools.text.fontMono')
                          : preset === 'sans-serif'
                            ? t('addTools.text.fontSans')
                            : preset === 'serif'
                              ? t('addTools.text.fontSerif')
                              : preset}
                      </option>
                    ))}
                    {customFonts.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="button" onClick={() => fontInputRef.current?.click()}>
                    {t('addTools.text.addFont')}
                  </button>
                  <input
                    ref={fontInputRef}
                    data-testid="text-font-upload"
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
                            updateSharedTextConfig({ fontFamily: fontName })
                            setFontImportError('')
                          })
                        })
                        .catch(() => {
                          setFontImportError(t('addTools.extra.fontLoadError'))
                        })
                      e.target.value = ''
                    }}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.text.size', { px: fontSize })}</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={TEXT_FONT_MIN}
                    max={textFontMax(docHeight)}
                    value={fontSize}
                    onChange={(e) => updateSharedTextConfig({ fontSize: Number(e.target.value) })}
                  />
                  <NumericInput
                    data-testid="text-font-size-num"
                    aria-label={t('addTools.text.size', { px: fontSize })}
                    min={TEXT_FONT_MIN}
                    max={textFontMax(docHeight)}
                    defaultValue={Math.min(textFontMax(docHeight), DEFAULT_TEXT_TOOL_CONFIG.fontSize)}
                    commitOnValidChange
                    value={fontSize}
                    onCommit={(val) => updateSharedTextConfig({ fontSize: val })}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.text.pos')}</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={Math.max(0, docWidth - 1)}
                    aria-label={t('addTools.text.posXAria')}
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
                    aria-label={t('addTools.text.posYAria')}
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
                <span>{t('addTools.text.color')}</span>
                <StudioColorField
                  label={t('addTools.text.colorAria')}
                  value={textColor}
                  paletteColors={paletteColors}
                  onChange={setTextColor}
                  onOpenChange={setTextColorActive}
                />
              </label>
              {fontImportError !== '' ? (
                <p className="text-font-error" data-testid="text-font-error">
                  {fontImportError}
                </p>
              ) : null}
              <div className="select-row">
                <span>{t('addTools.text.align')}</span>
                <div className="segment-row" role="group" aria-label={t('addTools.text.align')}>
                  {(
                    [
                      ['left', 'addTools.text.alignLeft'],
                      ['center', 'addTools.text.alignCenter'],
                      ['right', 'addTools.text.alignRight'],
                    ] as const
                  ).map(([alignMode, labelKey]) => (
                    <button
                      key={alignMode}
                      type="button"
                      className={textAlign === alignMode ? 'active' : ''}
                      data-testid={`text-align-${alignMode}`}
                      aria-pressed={textAlign === alignMode}
                      onClick={() => updateSharedTextConfig({ align: alignMode })}
                    >
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
              </div>
              <label className="select-row">
                <span>{t('addTools.text.lineSpacing')} ({textLineSpacing}px)</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    data-testid="text-line-spacing"
                    min={TEXT_TOOL_BOUNDS.lineSpacing.min}
                    max={TEXT_TOOL_BOUNDS.lineSpacing.max}
                    step={1}
                    value={textLineSpacing}
                    onChange={(e) => updateSharedTextConfig({ lineSpacing: Number(e.target.value) })}
                  />
                  <NumericInput
                    data-testid="text-line-spacing-num"
                    aria-label={t('addTools.text.lineSpacing')}
                    min={TEXT_TOOL_BOUNDS.lineSpacing.min}
                    max={TEXT_TOOL_BOUNDS.lineSpacing.max}
                    defaultValue={DEFAULT_TEXT_TOOL_CONFIG.lineSpacing}
                    commitOnValidChange
                    value={textLineSpacing}
                    onCommit={(val) => updateSharedTextConfig({ lineSpacing: val })}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('addTools.text.letterSpacing')} ({textLetterSpacing}px)</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    data-testid="text-letter-spacing"
                    min={TEXT_TOOL_BOUNDS.letterSpacing.min}
                    max={TEXT_TOOL_BOUNDS.letterSpacing.max}
                    step={1}
                    value={textLetterSpacing}
                    onChange={(e) => updateSharedTextConfig({ letterSpacing: Number(e.target.value) })}
                  />
                  <NumericInput
                    data-testid="text-letter-spacing-num"
                    aria-label={t('addTools.text.letterSpacing')}
                    min={TEXT_TOOL_BOUNDS.letterSpacing.min}
                    max={TEXT_TOOL_BOUNDS.letterSpacing.max}
                    defaultValue={DEFAULT_TEXT_TOOL_CONFIG.letterSpacing}
                    commitOnValidChange
                    value={textLetterSpacing}
                    onCommit={(val) => updateSharedTextConfig({ letterSpacing: val })}
                  />
                </div>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="text-preview-toggle"
                  checked={textPreviewOn}
                  onChange={(e) => setTextPreviewOn(e.target.checked)}
                />
                <span>{t('addTools.text.preview')}</span>
              </label>
              <details className="tool-fold">
                <summary>{t('addTools.text.rendering')}</summary>
                <label className="check-row">
                  <input
                    type="checkbox"
                    data-testid="text-aa-toggle"
                    checked={textAa}
                    onChange={(e) => updateSharedTextConfig({ antiAlias: e.target.checked })}
                  />
                  <span>{t('addTools.text.aa')}</span>
                </label>
                {!textAa ? (
                  <label className="select-row">
                    <span>{t('addTools.text.alphaThresh')} ({textThreshold})</span>
                    <div className="slider-num-pair">
                      <input
                        type="range"
                        data-testid="text-alpha-threshold"
                        min={TEXT_TOOL_BOUNDS.threshold.min}
                        max={TEXT_TOOL_BOUNDS.threshold.max}
                        value={textThreshold}
                        onChange={(e) => updateSharedTextConfig({ threshold: Number(e.target.value) })}
                      />
                      <NumericInput
                        data-testid="text-alpha-threshold-num"
                        aria-label={t('addTools.text.alphaThresh')}
                        min={TEXT_TOOL_BOUNDS.threshold.min}
                        max={TEXT_TOOL_BOUNDS.threshold.max}
                        defaultValue={DEFAULT_TEXT_TOOL_CONFIG.threshold}
                        commitOnValidChange
                        value={textThreshold}
                        onCommit={(val) => updateSharedTextConfig({ threshold: val })}
                      />
                    </div>
                  </label>
                ) : null}
              </details>
              <p className="panel-note">
                {t('addTools.extra.textPreviewNote')}
              </p>
              <div className="settings-inline-actions">
                <button
                  type="button"
                  className="button button-subtle"
                  data-testid="text-reset-defaults"
                  onClick={resetSharedTextConfig}
                >
                  {t('addTools.text.resetDefaults')}
                </button>
                <button
                  type="button"
                  className="button button-accent"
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
                      align: textAlign,
                      lineSpacing: textLineSpacing,
                      letterSpacing: textLetterSpacing,
                    })
                  }
                >
                  {t('addTools.text.stampBtn')}
                </button>
              </div>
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
                <span>{t('addTools.extra.autoUpdatePrimary')}</span>
              </label>
              {!helperAutoUpdate ? (
                <label className="select-row">
                  <span>{t('addTools.helper.baseColor')}</span>
                  <StudioColorField
                    label={t('addTools.helper.baseColor')}
                    value={helperBase}
                    paletteColors={paletteColors}
                    onChange={setHelperBase}
                  />
                </label>
              ) : null}
              <label className="select-row">
                <span>{t('addTools.helper.mode')}</span>
                <select
                  value={helperMode}
                  onChange={(e) => setHelperMode(e.target.value as ColorHarmonyMode)}
                >
                  <option value="hsl-ramp">{t('addTools.extra.harmonyHueShift')}</option>
                  <option value="complementary">{t('addTools.helper.comp')}</option>
                  <option value="analogous">{t('addTools.helper.analog')}</option>
                  <option value="triadic">{t('addTools.helper.triad')}</option>
                  <option value="tetradic">{t('addTools.helper.tetrad')}</option>
                  <option value="shades-tints">{t('addTools.extra.harmonyShadesTints')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('addTools.helper.swatches')} ({helperCount})</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={2}
                    max={12}
                    value={helperCount}
                    onChange={(e) => setHelperCount(Number(e.target.value))}
                  />
                  <NumericInput
                    data-testid="color-helper-count-num"
                    aria-label={t('addTools.helper.swatches')}
                    min={2}
                    max={12}
                    defaultValue={6}
                    commitOnValidChange
                    value={helperCount}
                    onCommit={setHelperCount}
                  />
                </div>
              </label>
              <div className="harmony-strip">
                {harmonySwatches.map((hex, i) => (
                  <button
                    key={`${hex}-${i}`}
                    type="button"
                    draggable
                    className="harmony-swatch color-drag-source"
                    style={{ backgroundColor: hex }}
                    title={t('addTools.extra.selectHexTitle', { hex: hex.toUpperCase() })}
                    onDragStart={(event) => {
                      colorDragged.current = true
                      setColorDragData(event, hex)
                    }}
                    onClick={() => {
                      if (colorDragged.current) {
                        colorDragged.current = false
                        return
                      }
                      onSelectColor(hex)
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() =>
                  onAppendPaletteColors(
                    harmonySwatches,
                    t('addTools.extra.addedHarmonies', { count: harmonySwatches.length }),
                  )
                }
              >
                {t('addTools.helper.addAll')}
              </button>
            </div>
          ) : null}

          {tab === 'anti-aliasing' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('addTools.aa.intensity')} ({aaIntensity}%)</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={aaIntensity}
                    onChange={(e) => setAaIntensity(Number(e.target.value))}
                  />
                  <NumericInput
                    data-testid="aa-intensity-num"
                    aria-label={t('addTools.aa.intensity')}
                    min={10}
                    max={100}
                    defaultValue={60}
                    commitOnValidChange
                    value={aaIntensity}
                    onCommit={setAaIntensity}
                  />
                </div>
              </label>
              <div className="select-row">
                <span>{t('addTools.aa.corners')}</span>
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
                {t('addTools.aa.apply')}
              </button>
            </div>
          ) : null}

          {tab === 'color-remap' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('addTools.remap.targetPreset')}</span>
                <select
                  value={remapPresetKey}
                  onChange={(e) => setRemapPresetKey(e.target.value)}
                >
                  <option value="__current__">
                    {t('addTools.extra.currentPaletteCount', { count: paletteColors.length })}
                  </option>
                  {Object.keys(PALETTE_PRESETS).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-row">
                <span>{t('addTools.remap.reduceColors')} ({remapTargetCount})</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={2}
                    max={Math.max(2, Math.min(64, paletteColors.length))}
                    value={Math.min(remapTargetCount, Math.max(2, paletteColors.length))}
                    onChange={(e) => setRemapTargetCount(Number(e.target.value))}
                  />
                  <NumericInput
                    data-testid="color-remap-count-num"
                    aria-label={t('addTools.remap.reduceColors')}
                    min={2}
                    max={Math.max(2, Math.min(64, paletteColors.length))}
                    defaultValue={Math.min(16, Math.max(2, paletteColors.length))}
                    commitOnValidChange
                    value={Math.min(remapTargetCount, Math.max(2, paletteColors.length))}
                    onCommit={setRemapTargetCount}
                  />
                </div>
              </label>
              <div className="settings-inline-actions">
                <button
                  type="button"
                  className="button"
                  onClick={() => onApplyColorRemap(paletteColors, remapTargetCount)}
                >
                  {t('addTools.remap.reduceBtn', { count: remapTargetCount })}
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
                  {t('addTools.remap.remapBtn')}
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'post-processing' ? (
            <EffectsPanel
              effects={documentEffects}
              layers={layers}
              activeLayerId={activeLayerId}
              activeColor={activeColor}
              paletteColors={paletteColors}
              recentColors={recentColors}
              docWidth={docWidth}
              docHeight={docHeight}
              hasSelection={hasSelection}
              legacyPostProcessing={postProcessing}
              onCommitEffects={onCommitEffects}
              defaultCategory="post"
              {...(onBakeEffect ? { onBakeEffect } : {})}
              {...(onPreviewEffects ? { onPreviewEffects } : {})}
              onClearLegacyPostProcessing={() => onUpdatePostProcessing([])}
            />
          ) : null}

          {tab === 'modifiers' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('addTools.modifiers.speedMult')} ({animationSpeedMultiplier.toFixed(2)}×)</span>
                <div className="slider-num-pair">
                  <input
                    type="range"
                    min={25}
                    max={400}
                    step={5}
                    value={Math.round(animationSpeedMultiplier * 100)}
                    onChange={(e) => onChangeAnimationSpeed(Number(e.target.value) / 100)}
                  />
                  <NumericInput
                    data-testid="modifiers-speed-num"
                    aria-label={t('addTools.modifiers.speedMult')}
                    min={0.25}
                    max={4}
                    integer={false}
                    step={0.05}
                    fineStep={0.01}
                    defaultValue={1}
                    commitOnValidChange
                    value={Number(animationSpeedMultiplier.toFixed(2))}
                    onCommit={onChangeAnimationSpeed}
                  />
                </div>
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
                {t('addTools.modifiers.bakeBtn')}
              </button>
              <p className="panel-note">
                {t('addTools.modifiers.note')}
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
