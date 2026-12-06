import { useEffect, useRef, useState } from 'react'
import { StudioModal } from './StudioModal'
import { DisclosureGroup } from './inspector/InspectorPrimitives'
import { handleTablistKeyDown } from './tablistKeyboard'
import type {
  Project3DSettings,
  ThreeDGeneratorKind,
  ThreeDMaterialFinish,
  ThreeDSurfaceMode,
} from '@pxlb/document'
import { Icon } from '../icons'
import { NumericInput } from '../input/NumericInput'
import {
  DEFAULT_3D_SETTINGS,
  THREE_FINISH_PRESETS,
  normalizeProject3DSettings,
  resolveEffectiveGenerator,
  syncSettingsWithGenerator,
} from '../three/settings'
import { isThreeDEnabled } from '../config/featureFlags'
import type { AnimatedContainerFormat } from '../animatedContainers'
import type {
  AnimationExportDirection,
  ImageExportFormat,
  SpriteSheetLayout,
  SpriteSheetMetadataFormat,
} from '../export'
import type { EditorSelection } from '../model'
import { useStudioText } from '../localeContext'
import { formatTimelapseBytes } from '../timelapseStorage'
import {
  TIMELAPSE_SPEED_PRESETS,
  computeTimelapseVideoSummary,
  type TimelapseVideoFormat,
  type TimelapseVideoOptions,
} from '../timelapseVideo'

export interface PngExportOptions {
  readonly scale: number
  readonly trim: boolean
  readonly selectionOnly: boolean
  readonly format: ImageExportFormat
  readonly watermark: boolean
  readonly indexed?: boolean
}

export interface SpriteSheetExportOptions {
  readonly layout: SpriteSheetLayout
  readonly columns: number
  readonly outerPadding: number
  readonly innerPadding: number
  readonly scale: number
  readonly direction: AnimationExportDirection
  readonly includeJson: boolean
  readonly metadataFormat?: SpriteSheetMetadataFormat
}

export interface GifExportOptions {
  readonly format: AnimatedContainerFormat
  readonly scale: number
  readonly direction: AnimationExportDirection
  readonly fromFrame: number
  readonly toFrame: number
  readonly watermark: boolean
}

export type TimelapseVideoExportOptions = TimelapseVideoOptions

interface ExportModalProps {
  readonly open: boolean
  readonly docTitle: string
  readonly docWidth: number
  readonly docHeight: number
  readonly frameCount: number
  readonly selection: EditorSelection | null
  readonly onClose: () => void
  readonly onExportPng: (opts: PngExportOptions) => void
  readonly onExportSpriteSheet: (opts: SpriteSheetExportOptions) => void
  readonly onExportGif: (opts: GifExportOptions) => void
  readonly onExportTimelapseVideo?: (opts: TimelapseVideoExportOptions) => Promise<void> | void
  readonly onExportProjectJson: () => void
  readonly onImportProjectJson: (jsonText: string) => void
  readonly onExportPxtl?: () => Promise<void> | void
  readonly timelapseFrameCount?: number
  readonly timelapseByteLength?: number
  readonly onImportPxtlBytes?: (bytes: Uint8Array) => void
  readonly onExportPx?: () => void
  readonly onExportAseprite?: () => void
  readonly onExportPsd?: () => void
  readonly onExportGlb?: (
    opts: Project3DSettings,
    exportOpts?: { readonly animated?: boolean },
  ) => Promise<void> | void
  readonly threeDSettings?: Project3DSettings
  readonly volumetricSummary?: {
    readonly width: number
    readonly height: number
    readonly depth: number
    readonly voxelCount: number
  } | null | undefined
  readonly onExportActiveLayerPng?: () => void
  readonly onImportPxBytes?: (bytes: Uint8Array, fileName: string) => void
  readonly onImportSpriteSheet?: (file: File, sliceW: number, sliceH: number) => void
}

export function ExportModal({
  open,
  docTitle,
  docWidth,
  docHeight,
  frameCount,
  selection,
  onClose,
  onExportPng,
  onExportSpriteSheet,
  onExportGif,
  onExportTimelapseVideo,
  onExportProjectJson,
  onImportProjectJson,
  onExportPxtl,
  timelapseFrameCount = 0,
  timelapseByteLength = 0,
  onImportPxtlBytes,
  onExportPx,
  onExportAseprite,
  onExportPsd,
  onExportGlb,
  threeDSettings,
  volumetricSummary = null,
  onExportActiveLayerPng,
  onImportPxBytes,
  onImportSpriteSheet,
}: ExportModalProps) {
  const t = useStudioText()
  const [tab, setTab] = useState<'png' | 'sheet' | 'gif' | 'timelapse' | '3d' | 'backup'>('png')
  const [glbOpts, setGlbOpts] = useState<Project3DSettings>(() =>
    normalizeProject3DSettings(threeDSettings ?? DEFAULT_3D_SETTINGS),
  )
  const [exportAnimatedGlb, setExportAnimatedGlb] = useState(false)
  const [threeDOverridesOpen, setThreeDOverridesOpen] = useState(false)
  const [pngScale, setPngScale] = useState(4)
  const [pngFormat, setPngFormat] = useState<ImageExportFormat>('png')
  const [pngIndexed, setPngIndexed] = useState(false)
  const [trimEdges, setTrimEdges] = useState(false)
  const [selectionOnly, setSelectionOnly] = useState(false)
  const [watermark, setWatermark] = useState(false)

  const [sheetLayout, setSheetLayout] = useState<SpriteSheetLayout>('horizontal')
  const [sheetColumns, setSheetColumns] = useState(4)
  const [outerPadding, setOuterPadding] = useState(0)
  const [innerPadding, setInnerPadding] = useState(0)
  const [sheetScale, setSheetScale] = useState(2)
  const [sheetDirection, setSheetDirection] = useState<AnimationExportDirection>('forward')
  const [sheetJson, setSheetJson] = useState(true)
  const [sheetMetaFormat, setSheetMetaFormat] = useState<SpriteSheetMetadataFormat>('pxlb')
  const [sliceW, setSliceW] = useState(docWidth)
  const [sliceH, setSliceH] = useState(docHeight)

  const [gifScale, setGifScale] = useState(4)
  const [gifFormat, setGifFormat] = useState<AnimatedContainerFormat>('gif')
  const [gifDirection, setGifDirection] = useState<AnimationExportDirection>('forward')
  const [gifFrom, setGifFrom] = useState(1)
  const [gifTo, setGifTo] = useState(frameCount)
  const [timelapseFormat, setTimelapseFormat] = useState<TimelapseVideoFormat>('mov')
  const [timelapseSpeed, setTimelapseSpeed] = useState(1)
  const [timelapseScale, setTimelapseScale] = useState(4)
  const exportWasOpen = useRef(false)

  const threeDAllowed = isThreeDEnabled() && onExportGlb !== undefined

  useEffect(() => {
    if (!threeDAllowed && tab === '3d') {
      setTab('png')
    }
  }, [threeDAllowed, tab])

  useEffect(() => {
    if (open && !exportWasOpen.current) {
      setGifFrom(1)
      setGifTo(frameCount)
      setThreeDOverridesOpen(false)
      if (!threeDAllowed) {
        setTab((prev) => (prev === '3d' ? 'png' : prev))
      }
      if (threeDSettings !== undefined) {
        setGlbOpts(normalizeProject3DSettings(threeDSettings))
      }
    }
    exportWasOpen.current = open
  }, [open, frameCount, threeDSettings, threeDAllowed])

  const importInputRef = useRef<HTMLInputElement | null>(null)
  const pxtlInputRef = useRef<HTMLInputElement | null>(null)
  const sheetImportRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  const outPngW =
    selectionOnly && selection !== null ? selection.rect.width * pngScale : docWidth * pngScale
  const outPngH =
    selectionOnly && selection !== null ? selection.rect.height * pngScale : docHeight * pngScale
  const timelapseSummary = computeTimelapseVideoSummary(
    timelapseFrameCount,
    docWidth,
    docHeight,
    timelapseSpeed,
    timelapseScale,
    watermark,
  )

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="gallery-backdrop"
      backdropTestId="export-modal"
      role="dialog"
      ariaLabel={t('export.extra.title', { title: docTitle })}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="export" />
          <span>{t('export.extra.title', { title: docTitle })}</span>
          <button
            type="button"
            className="mini-button"
            title={t('export.close')}
            aria-label={t('export.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div
          className="settings-tabs"
          role="tablist"
          aria-label={t('export.extra.title', { title: docTitle })}
          onKeyDown={(e) => {
            const visibleTabs: ('png' | 'sheet' | 'gif' | 'timelapse' | '3d' | 'backup')[] = [
              'png',
              'sheet',
              'gif',
              ...(onExportTimelapseVideo !== undefined ? (['timelapse'] as const) : []),
              ...(threeDAllowed ? (['3d'] as const) : []),
              'backup',
            ]
            handleTablistKeyDown(e, visibleTabs, tab, setTab)
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'png'}
            tabIndex={tab === 'png' ? 0 : -1}
            className={`settings-tab ${tab === 'png' ? 'active' : ''}`}
            onClick={() => setTab('png')}
          >
            {t('export.tab.image')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sheet'}
            tabIndex={tab === 'sheet' ? 0 : -1}
            className={`settings-tab ${tab === 'sheet' ? 'active' : ''}`}
            onClick={() => setTab('sheet')}
          >
            {t('export.tab.sheet')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'gif'}
            tabIndex={tab === 'gif' ? 0 : -1}
            className={`settings-tab ${tab === 'gif' ? 'active' : ''}`}
            onClick={() => setTab('gif')}
          >
            {t('export.tab.animation')}
          </button>
          {onExportTimelapseVideo !== undefined ? (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'timelapse'}
              tabIndex={tab === 'timelapse' ? 0 : -1}
              className={`settings-tab ${tab === 'timelapse' ? 'active' : ''}`}
              data-testid="export-tab-timelapse"
              onClick={() => setTab('timelapse')}
            >
              {t('export.tab.timelapse')}
            </button>
          ) : null}
          {threeDAllowed ? (
            <button
              type="button"
              role="tab"
              aria-selected={tab === '3d'}
              tabIndex={tab === '3d' ? 0 : -1}
              className={`settings-tab ${tab === '3d' ? 'active' : ''}`}
              data-testid="export-tab-3d"
              onClick={() => setTab('3d')}
            >
              {t('export.tab.threeD')}
            </button>
          ) : null}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backup'}
            tabIndex={tab === 'backup' ? 0 : -1}
            className={`settings-tab ${tab === 'backup' ? 'active' : ''}`}
            onClick={() => setTab('backup')}
          >
            {t('export.tab.project')}
          </button>
        </div>

        <div className="export-body">
          {tab === 'png' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('export.format')}</span>
                <select value={pngFormat} onChange={(e) => setPngFormat(e.target.value as ImageExportFormat)}>
                  <option value="png">{t('export.extra.fmtPng')}</option>
                  <option value="bmp">{t('export.extra.fmtBmp')}</option>
                  <option value="jpeg">{t('export.extra.fmtJpeg')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.extra.pixelScale')}</span>
                <select value={pngScale} onChange={(e) => setPngScale(Number(e.target.value))}>
                  {[1, 2, 4, 8, 12, 16].map((s) => (
                    <option key={s} value={s}>
                      {t('export.extra.scaleDim', {
                        scale: s,
                        w: docWidth * s,
                        h: docHeight * s,
                      })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={trimEdges}
                  onChange={(e) => setTrimEdges(e.target.checked)}
                />
                <span>{t('export.trim')}</span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  disabled={selection === null}
                  checked={selectionOnly && selection !== null}
                  onChange={(e) => setSelectionOnly(e.target.checked)}
                />
                <span>
                  {t('export.extra.selectionRegion')}{' '}
                  {selection !== null
                    ? `(${selection.rect.width}×${selection.rect.height})`
                    : t('export.extra.noneActive')}
                </span>
              </label>
              {pngFormat === 'png' ? (
                <label className="check-row">
                  <input
                    type="checkbox"
                    data-testid="export-png-indexed"
                    checked={pngIndexed}
                    onChange={(e) => setPngIndexed(e.target.checked)}
                  />
                  <span>{t('export.extra.indexedPlte')}</span>
                </label>
              ) : null}
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={watermark}
                  onChange={(e) => setWatermark(e.target.checked)}
                />
                <span>{t('export.watermark')}</span>
              </label>
              <p className="panel-note tabular">
                {t('export.extra.previewLine', {
                  label: t('export.previewLabel'),
                  cropped: trimEdges ? t('export.extra.autoCropped') : '',
                  w: outPngW,
                  h: outPngH,
                  format: pngFormat.toUpperCase(),
                })}
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportPng({
                    scale: pngScale,
                    trim: trimEdges,
                    selectionOnly: selectionOnly && selection !== null,
                    format: pngFormat,
                    watermark,
                    indexed: pngFormat === 'png' && pngIndexed,
                  })
                  onClose()
                }}
              >
                {t('export.downloadScaled', { format: pngFormat.toUpperCase() })}
              </button>
              {onExportActiveLayerPng !== undefined ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  data-testid="export-active-layer-png"
                  onClick={() => {
                    onExportActiveLayerPng()
                    onClose()
                  }}
                >
                  {t('export.downloadActiveLayer')}
                </button>
              ) : null}
            </div>
          ) : null}

          {tab === 'sheet' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('export.extra.sheetLayoutCount', { count: frameCount })}</span>
                <select
                  data-testid="sheet-layout-select"
                  value={sheetLayout}
                  onChange={(e) => setSheetLayout(e.target.value as SpriteSheetLayout)}
                >
                  <option value="horizontal">{t('export.layout.horizontal')}</option>
                  <option value="vertical">{t('export.layout.vertical')}</option>
                  <option value="grid">{t('export.layout.grid')}</option>
                  <option value="packed">{t('export.extra.layoutPackedAtlas')}</option>
                </select>
              </label>
              {sheetLayout === 'grid' ? (
                <label className="select-row">
                  <span>{t('export.columns')}</span>
                  <NumericInput
                    min={1}
                    max={32}
                    aria-label={t('export.extra.colsAria')}
                    value={sheetColumns}
                    onCommit={setSheetColumns}
                  />
                </label>
              ) : null}
              <label className="select-row">
                <span>{t('export.direction')}</span>
                <select
                  value={sheetDirection}
                  onChange={(e) => setSheetDirection(e.target.value as AnimationExportDirection)}
                >
                  <option value="forward">{t('export.direction.forward')}</option>
                  <option value="reverse">{t('export.direction.reverse')}</option>
                  <option value="ping-pong">{t('export.direction.pingPong')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.extra.outerInnerSpacing')}</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={32}
                    aria-label={t('export.extra.outerSpacingAria')}
                    value={outerPadding}
                    onCommit={setOuterPadding}
                  />
                  <NumericInput
                    min={0}
                    max={32}
                    aria-label={t('export.extra.innerSpacingAria')}
                    value={innerPadding}
                    onCommit={setInnerPadding}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('export.exportScale')}</span>
                <select value={sheetScale} onChange={(e) => setSheetScale(Number(e.target.value))}>
                  {[1, 2, 4, 8].map((s) => (
                    <option key={s} value={s}>
                      {s}×
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={sheetJson}
                  onChange={(e) => setSheetJson(e.target.checked)}
                />
                <span>{t('export.includeJson')}</span>
              </label>
              {sheetJson ? (
                <label className="select-row">
                  <span>{t('export.metaFormat')}</span>
                  <select
                    data-testid="sheet-metadata-format"
                    value={sheetMetaFormat}
                    onChange={(e) => setSheetMetaFormat(e.target.value as SpriteSheetMetadataFormat)}
                  >
                    <option value="pxlb">{t('export.extra.metaPxlb')}</option>
                    <option value="aseprite">{t('export.extra.metaAse')}</option>
                    <option value="unity">{t('export.extra.metaUnity')}</option>
                    <option value="godot">{t('export.extra.metaGodot')}</option>
                  </select>
                </label>
              ) : null}
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportSpriteSheet({
                    layout: sheetLayout,
                    columns: sheetColumns,
                    outerPadding,
                    innerPadding,
                    scale: sheetScale,
                    direction: sheetDirection,
                    includeJson: sheetJson,
                    metadataFormat: sheetMetaFormat,
                  })
                  onClose()
                }}
              >
                {t('export.downloadSheet')}
              </button>
              {onImportSpriteSheet ? (
                <>
                  <hr className="menu-divider" />
                  <label className="select-row">
                    <span>{t('export.importSliceSize')}</span>
                    <div className="layer-props-pair">
                      <NumericInput
                        min={4}
                        max={256}
                        aria-label={t('export.extra.sliceWidthAria')}
                        value={sliceW}
                        onCommit={setSliceW}
                      />
                      <NumericInput
                        min={4}
                        max={256}
                        aria-label={t('export.extra.sliceHeightAria')}
                        value={sliceH}
                        onCommit={setSliceH}
                      />
                    </div>
                  </label>
                  <button
                    type="button"
                    className="button full-width-btn"
                    onClick={() => sheetImportRef.current?.click()}
                  >
                    {t('export.importSheetBtn')}
                  </button>
                  <input
                    ref={sheetImportRef}
                    className="hidden-input"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) {
                        onImportSpriteSheet(file, sliceW, sliceH)
                        onClose()
                      }
                      e.target.value = ''
                    }}
                  />
                </>
              ) : null}
            </div>
          ) : null}

          {tab === 'gif' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('export.format')} ({frameCount})</span>
                <select
                  data-testid="export-animation-format"
                  value={gifFormat}
                  onChange={(e) => setGifFormat(e.target.value as AnimatedContainerFormat)}
                >
                  <option value="gif">{t('export.extra.animFmtGif')}</option>
                  <option value="apng">{t('export.extra.animFmtApng')}</option>
                  <option value="mov">{t('export.extra.animFmtMov')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.scale')}</span>
                <select
                  data-testid="export-animation-scale"
                  value={gifScale}
                  onChange={(e) => setGifScale(Number(e.target.value))}
                >
                  {[1, 2, 4, 6, 8].map((s) => (
                    <option key={s} value={s}>
                      {t('export.extra.scaleDim', {
                        scale: s,
                        w: docWidth * s,
                        h: docHeight * s,
                      })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.direction')}</span>
                <select
                  data-testid="export-animation-direction"
                  value={gifDirection}
                  onChange={(e) => setGifDirection(e.target.value as AnimationExportDirection)}
                >
                  <option value="forward">{t('export.direction.forward')}</option>
                  <option value="reverse">{t('export.direction.reverse')}</option>
                  <option value="ping-pong">{t('export.direction.pingPong')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.frameRange')}</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={1}
                    max={Math.max(1, frameCount)}
                    aria-label={t('export.extra.animFromAria')}
                    value={Math.min(gifFrom, Math.max(1, frameCount))}
                    onCommit={setGifFrom}
                  />
                  <NumericInput
                    min={1}
                    max={Math.max(1, frameCount)}
                    aria-label={t('export.extra.animToAria')}
                    value={Math.min(gifTo, Math.max(1, frameCount))}
                    onCommit={setGifTo}
                  />
                </div>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={watermark}
                  onChange={(e) => setWatermark(e.target.checked)}
                />
                <span>{t('export.watermark')}</span>
              </label>
              <p className="panel-note">
                {gifFormat === 'gif'
                  ? t('export.extra.gifNote')
                  : gifFormat === 'apng'
                    ? t('export.extra.apngNote')
                    : t('export.extra.movNote')}
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                data-testid="export-animation-download"
                onClick={() => {
                  onExportGif({
                    format: gifFormat,
                    scale: gifScale,
                    direction: gifDirection,
                    fromFrame: Math.min(gifFrom, gifTo),
                    toFrame: Math.max(gifFrom, gifTo),
                    watermark,
                  })
                  onClose()
                }}
              >
                {gifFormat === 'gif'
                  ? t('export.downloadGif')
                  : gifFormat === 'apng'
                    ? t('export.downloadApng')
                    : t('export.downloadMov')}
              </button>
            </div>
          ) : null}

          {tab === 'timelapse' && onExportTimelapseVideo !== undefined ? (
            <div className="settings-group">
              <p className="panel-note tabular" data-testid="export-timelapse-meta">
                {timelapseFrameCount > 0
                  ? timelapseFrameCount === 1
                    ? t('export.extra.tlRecordedSingle', {
                        count: timelapseFrameCount,
                        size: formatTimelapseBytes(timelapseByteLength),
                      })
                    : t('export.extra.tlRecordedPlural', {
                        count: timelapseFrameCount,
                        size: formatTimelapseBytes(timelapseByteLength),
                      })
                  : t('export.extra.tlEmptyNote')}
              </p>
              <label className="select-row">
                <span>{t('export.format')}</span>
                <select
                  data-testid="export-timelapse-format"
                  value={timelapseFormat}
                  onChange={(e) => setTimelapseFormat(e.target.value as TimelapseVideoFormat)}
                >
                  <option value="mov">{t('export.extra.tlFmtMov')}</option>
                  <option value="apng">{t('export.extra.tlFmtApng')}</option>
                  <option value="gif">{t('export.extra.tlFmtGif')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.speedMultiplier')}</span>
                <select
                  data-testid="export-timelapse-speed"
                  value={String(timelapseSpeed)}
                  onChange={(e) => setTimelapseSpeed(Number(e.target.value))}
                >
                  {TIMELAPSE_SPEED_PRESETS.map((speed) => (
                    <option key={speed} value={String(speed)}>
                      {speed === 1 ? t('export.extra.tlSpeed1x') : `${speed}×`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-row">
                <span>{t('export.scale')}</span>
                <select
                  data-testid="export-timelapse-scale"
                  value={timelapseScale}
                  onChange={(e) => setTimelapseScale(Number(e.target.value))}
                >
                  {[1, 2, 4, 6, 8].map((s) => (
                    <option key={s} value={s}>
                      {t('export.extra.scaleDim', {
                        scale: s,
                        w: docWidth * s,
                        h: docHeight * s,
                      })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="export-timelapse-watermark"
                  checked={watermark}
                  onChange={(e) => setWatermark(e.target.checked)}
                />
                <span>{t('export.watermark')}</span>
              </label>
              <p className="panel-note tabular" data-testid="export-timelapse-preview">
                {timelapseSummary.outputFrames === 1
                  ? t('export.extra.tlOutputSingle', {
                      count: timelapseSummary.outputFrames,
                      sec: timelapseSummary.durationSeconds.toFixed(2),
                      w: timelapseSummary.width,
                      h: timelapseSummary.height,
                      format: timelapseFormat.toUpperCase(),
                    })
                  : t('export.extra.tlOutputPlural', {
                      count: timelapseSummary.outputFrames,
                      sec: timelapseSummary.durationSeconds.toFixed(2),
                      w: timelapseSummary.width,
                      h: timelapseSummary.height,
                      format: timelapseFormat.toUpperCase(),
                    })}
              </p>
              <p className="panel-note">
                {t('export.extra.tlPlaybackNote')}
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                data-testid="export-timelapse-download"
                onClick={() => {
                  void onExportTimelapseVideo({
                    format: timelapseFormat,
                    speedMultiplier: timelapseSpeed,
                    scale: timelapseScale,
                    watermark,
                  })
                  onClose()
                }}
              >
                {t('export.downloadTimelapse')}
              </button>
            </div>
          ) : null}

          {tab === '3d' && threeDAllowed && onExportGlb !== undefined ? (
            <div className="settings-group">
              {volumetricSummary ? (
                <>
                  <p className="panel-note export-3d-live-note" data-testid="export-3d-volumetric-summary">
                    {t('export.threeD.volumetricSummary', {
                      w: volumetricSummary.width,
                      h: volumetricSummary.height,
                      d: volumetricSummary.depth,
                      voxels: volumetricSummary.voxelCount,
                    })}
                  </p>
                  <p className="panel-note">{t('export.threeD.volumetricNote')}</p>
                </>
              ) : (
                <>
                  <p className="panel-note">{t('export.threeD.desc')}</p>
                  <p className="panel-note export-3d-live-note" data-testid="export-3d-live-note">
                    {t('export.three.usingProjectSettings')}
                  </p>
                  {(glbOpts.workflow === 'character' ||
                    (glbOpts.character?.enabled && glbOpts.character.parts.length > 0) ||
                    (glbOpts.layerRoles && Object.keys(glbOpts.layerRoles).length > 0)) ? (
                    <p className="panel-note" data-testid="export-3d-parts-summary">
                      {t('export.threeD.partsSummary', {
                        workflow:
                          glbOpts.workflow === 'character'
                            ? t('three.workflow.character')
                            : t('three.workflow.object'),
                        count:
                          glbOpts.workflow === 'character' && glbOpts.character?.enabled
                            ? glbOpts.character.parts.filter((p) => p.enabled !== false).length
                            : Object.keys(glbOpts.layerRoles ?? {}).length,
                      })}
                    </p>
                  ) : null}
                  <DisclosureGroup
                    label={t('export.three.overrideToggle')}
                    expanded={threeDOverridesOpen}
                    onToggle={() => setThreeDOverridesOpen((v) => !v)}
                    toggleTestId="export-3d-overrides-toggle"
                    panelTestId="export-3d-overrides-panel"
                  >
                    <label className="select-row">
                      <span>{t('three.modeLabel')}</span>
                      <select
                        data-testid="export-3d-mode"
                        value={resolveEffectiveGenerator(glbOpts)}
                        onChange={(e) =>
                          setGlbOpts((prev) =>
                            syncSettingsWithGenerator(prev, e.target.value as ThreeDGeneratorKind),
                          )
                        }
                      >
                        <option value="extruded">{t('three.mode.extruded')}</option>
                        <option value="inflate">{t('three.mode.inflate')}</option>
                        <option value="lathe">{t('three.mode.lathe')}</option>
                        <option value="layered">{t('three.mode.layered')}</option>
                        <option value="voxels">{t('three.mode.voxels')}</option>
                      </select>
                    </label>
                    <label className="select-row">
                      <span>
                        {t('three.depthLabel')} ({glbOpts.extrusionDepth.toFixed(1)}×)
                      </span>
                      <input
                        type="range"
                        data-testid="export-3d-depth"
                        min={0.2}
                        max={6.0}
                        step={0.1}
                        value={glbOpts.extrusionDepth}
                        onChange={(e) =>
                          setGlbOpts((prev) => ({
                            ...prev,
                            extrusionDepth: parseFloat(e.target.value),
                          }))
                        }
                      />
                    </label>
                    {resolveEffectiveGenerator(glbOpts) === 'layered' ? (
                      <label className="select-row">
                        <span>
                          {t('three.layerSpacingLabel')} ({glbOpts.layerSpacing.toFixed(1)}×)
                        </span>
                        <input
                          type="range"
                          data-testid="export-3d-layer-spacing"
                          min={0.1}
                          max={3.0}
                          step={0.1}
                          value={glbOpts.layerSpacing}
                          onChange={(e) =>
                            setGlbOpts((prev) => ({
                              ...prev,
                              layerSpacing: parseFloat(e.target.value),
                            }))
                          }
                        />
                      </label>
                    ) : null}
                    <label className="select-row">
                      <span>{t('three.finishLabel')}</span>
                      <select
                        data-testid="export-3d-finish"
                        value={glbOpts.finish}
                        onChange={(e) => {
                          const finish = e.target.value as ThreeDMaterialFinish
                          const preset = THREE_FINISH_PRESETS[finish]
                          setGlbOpts((prev) => ({
                            ...prev,
                            finish,
                            roughness: preset.roughness,
                            metalness: preset.metalness,
                          }))
                        }}
                      >
                        <option value="matte">{t('three.finish.matte')}</option>
                        <option value="satin">{t('three.finish.satin')}</option>
                        <option value="gloss">{t('three.finish.gloss')}</option>
                        <option value="metallic">{t('three.finish.metallic')}</option>
                      </select>
                    </label>
                    <label className="select-row">
                      <span>{t('three.surfaceModeLabel')}</span>
                      <select
                        data-testid="export-3d-surface-mode"
                        value={glbOpts.surfaceMode ?? 'vertex'}
                        onChange={(e) =>
                          setGlbOpts((prev) => ({
                            ...prev,
                            surfaceMode: e.target.value as ThreeDSurfaceMode,
                          }))
                        }
                      >
                        <option value="vertex">{t('three.surfaceMode.vertexHuman')}</option>
                        <option value="texture">{t('three.surfaceMode.textureHuman')}</option>
                      </select>
                    </label>
                    {resolveEffectiveGenerator(glbOpts) !== 'inflate' &&
                    resolveEffectiveGenerator(glbOpts) !== 'lathe' ? (
                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid="export-3d-bevel"
                          checked={glbOpts.bevel}
                          onChange={(e) =>
                            setGlbOpts((prev) => ({ ...prev, bevel: e.target.checked }))
                          }
                        />
                        <span>{t('three.bevel')}</span>
                      </label>
                    ) : null}
                    <label className="check-row">
                      <input
                        type="checkbox"
                        data-testid="export-3d-exclude-base"
                        checked={Boolean(glbOpts.excludePaperBackground)}
                        onChange={(e) =>
                          setGlbOpts((prev) => ({
                            ...prev,
                            excludePaperBackground: e.target.checked,
                          }))
                        }
                      />
                      <span>{t('three.excludeBase')}</span>
                    </label>
                  </DisclosureGroup>
                  {frameCount > 1 ? (
                    <label className="check-row">
                      <input
                        type="checkbox"
                        data-testid="export-3d-animated"
                        checked={exportAnimatedGlb}
                        onChange={(e) => setExportAnimatedGlb(e.target.checked)}
                      />
                      <span>{t('export.threeD.animated', { count: frameCount })}</span>
                    </label>
                  ) : null}
                </>
              )}
              <button
                type="button"
                className="button button-accent full-width-btn"
                data-testid="export-glb-download"
                onClick={() => {
                  void onExportGlb(glbOpts, {
                    animated: !volumetricSummary && exportAnimatedGlb && frameCount > 1,
                  })
                  onClose()
                }}
              >
                {t('export.threeD.downloadBtn')}
              </button>
            </div>
          ) : null}

          {tab === 'backup' ? (
            <div className="settings-group">
              <p className="panel-note">
                {t('export.extra.backupIntro')}
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportProjectJson()
                  onClose()
                }}
              >
                {t('export.extra.downloadPxlbBtn')}
              </button>
              {onExportPx ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  data-testid="export-px-btn"
                  onClick={() => {
                    onExportPx()
                    onClose()
                  }}
                >
                  {t('export.extra.downloadPxBtn')}
                </button>
              ) : null}
              {onExportAseprite ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  data-testid="export-aseprite-btn"
                  onClick={() => {
                    onExportAseprite()
                    onClose()
                  }}
                >
                  {t('export.extra.downloadAseBtn')}
                </button>
              ) : null}
              {onExportPsd ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  data-testid="export-psd-btn"
                  onClick={() => {
                    onExportPsd()
                    onClose()
                  }}
                >
                  {t('export.extra.downloadPsdBtn')}
                </button>
              ) : null}
              {onExportPxtl ? (
                <>
                  <button
                    type="button"
                    className="button full-width-btn"
                    data-testid="export-pxtl-btn"
                    onClick={() => {
                      void onExportPxtl()
                      onClose()
                    }}
                  >
                    {timelapseFrameCount > 0
                      ? t('export.extra.downloadPxtlRecBtn')
                      : t('export.extra.downloadPxtlSnapBtn')}
                  </button>
                  <p className="panel-note tabular" data-testid="export-pxtl-meta">
                    {timelapseFrameCount > 0
                      ? timelapseFrameCount === 1
                        ? t('export.extra.tlRecordedSingle', {
                            count: timelapseFrameCount,
                            size: formatTimelapseBytes(timelapseByteLength),
                          })
                        : t('export.extra.tlRecordedPlural', {
                            count: timelapseFrameCount,
                            size: formatTimelapseBytes(timelapseByteLength),
                          })
                      : t('export.extra.tlEmptyNote')}
                  </p>
                </>
              ) : null}
              {onImportPxtlBytes ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  onClick={() => pxtlInputRef.current?.click()}
                >
                  {t('export.extra.readPxtlBtn')}
                </button>
              ) : null}
              <input
                ref={pxtlInputRef}
                className="hidden-input"
                type="file"
                accept=".pxtl"
                data-testid="import-pxtl"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file === undefined || onImportPxtlBytes === undefined) return
                  void file.arrayBuffer().then((buf) => {
                    onImportPxtlBytes(new Uint8Array(buf))
                    onClose()
                  })
                }}
              />
              <button
                type="button"
                className="button full-width-btn"
                onClick={() => importInputRef.current?.click()}
              >
                {t('export.extra.importProjectBtn')}
              </button>
              <input
                ref={importInputRef}
                className="hidden-input"
                type="file"
                data-testid="import-project-input"
                accept=".json,.pxlb,.pxlb.json,.px,.ase,.aseprite,.psd"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file === undefined) return
                  const lower = file.name.toLowerCase()
                  if (
                    (lower.endsWith('.px') ||
                      lower.endsWith('.ase') ||
                      lower.endsWith('.aseprite') ||
                      lower.endsWith('.psd')) &&
                    onImportPxBytes
                  ) {
                    void file.arrayBuffer().then((buf) => {
                      onImportPxBytes(new Uint8Array(buf), file.name)
                      onClose()
                    })
                  } else {
                    void file.text().then((text) => {
                      onImportProjectJson(text)
                      onClose()
                    })
                  }
                  e.target.value = ''
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
    </StudioModal>
  )
}
