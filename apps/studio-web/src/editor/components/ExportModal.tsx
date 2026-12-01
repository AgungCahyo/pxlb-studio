import { useEffect, useRef, useState } from 'react'
import { Icon } from '../icons'
import { NumericInput } from '../input/NumericInput'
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
  onExportActiveLayerPng,
  onImportPxBytes,
  onImportSpriteSheet,
}: ExportModalProps) {
  const t = useStudioText()
  const [tab, setTab] = useState<'png' | 'sheet' | 'gif' | 'timelapse' | 'backup'>('png')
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

  useEffect(() => {
    if (open && !exportWasOpen.current) {
      setGifFrom(1)
      setGifTo(frameCount)
    }
    exportWasOpen.current = open
  }, [open, frameCount])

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
    <div
      className="gallery-backdrop"
      data-testid="export-modal"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="export" />
          <span>Export Studio — {docTitle}</span>
          <button
            type="button"
            className="mini-button"
            aria-label={t('export.close')}
            onClick={onClose}
          >
            <Icon name="chevron" />
          </button>
        </header>

        <div className="settings-tabs">
          <button
            type="button"
            className={`settings-tab ${tab === 'png' ? 'active' : ''}`}
            onClick={() => setTab('png')}
          >
            {t('export.tab.image')}
          </button>
          <button
            type="button"
            className={`settings-tab ${tab === 'sheet' ? 'active' : ''}`}
            onClick={() => setTab('sheet')}
          >
            {t('export.tab.sheet')}
          </button>
          <button
            type="button"
            className={`settings-tab ${tab === 'gif' ? 'active' : ''}`}
            onClick={() => setTab('gif')}
          >
            {t('export.tab.animation')}
          </button>
          {onExportTimelapseVideo !== undefined ? (
            <button
              type="button"
              className={`settings-tab ${tab === 'timelapse' ? 'active' : ''}`}
              data-testid="export-tab-timelapse"
              onClick={() => setTab('timelapse')}
            >
              {t('export.tab.timelapse')}
            </button>
          ) : null}
          <button
            type="button"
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
                  <option value="png">PNG (Lossless Alpha)</option>
                  <option value="bmp">BMP (Bitmap)</option>
                  <option value="jpeg">JPEG</option>
                </select>
              </label>
              <label className="select-row">
                <span>Pixel Scale (Nearest)</span>
                <select value={pngScale} onChange={(e) => setPngScale(Number(e.target.value))}>
                  {[1, 2, 4, 8, 12, 16].map((s) => (
                    <option key={s} value={s}>
                      {s}× ({docWidth * s} × {docHeight * s} px)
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
                <span>Trim transparent borders</span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  disabled={selection === null}
                  checked={selectionOnly && selection !== null}
                  onChange={(e) => setSelectionOnly(e.target.checked)}
                />
                <span>
                  Selection region only{' '}
                  {selection !== null ? `(${selection.rect.width}×${selection.rect.height})` : '(none active)'}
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
                  <span>Indexed Palette PNG (Color Type 3)</span>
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
                Output preview: {trimEdges ? 'Auto-cropped · ' : ''}
                {outPngW} × {outPngH} px {pngFormat.toUpperCase()}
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
                Download Scaled {pngFormat.toUpperCase()}
              </button>
              {onExportActiveLayerPng !== undefined ? (
                <button
                  type="button"
                  className="full-width-btn"
                  data-testid="export-active-layer-png"
                  onClick={() => {
                    onExportActiveLayerPng()
                    onClose()
                  }}
                >
                  Download Active Layer Only PNG
                </button>
              ) : null}
            </div>
          ) : null}

          {tab === 'sheet' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Sheet Layout ({frameCount} frames)</span>
                <select
                  data-testid="sheet-layout-select"
                  value={sheetLayout}
                  onChange={(e) => setSheetLayout(e.target.value as SpriteSheetLayout)}
                >
                  <option value="horizontal">Horizontal Strip</option>
                  <option value="vertical">Vertical Strip</option>
                  <option value="grid">Grid Matrix</option>
                  <option value="packed">Packed (Trimmed Atlas)</option>
                </select>
              </label>
              {sheetLayout === 'grid' ? (
                <label className="select-row">
                  <span>Columns</span>
                  <NumericInput
                    min={1}
                    max={32}
                    aria-label="Sprite sheet columns"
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
                <span>Outer / Inner Spacing</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={32}
                    aria-label="Outer spacing"
                    value={outerPadding}
                    onCommit={setOuterPadding}
                  />
                  <NumericInput
                    min={0}
                    max={32}
                    aria-label="Inner spacing"
                    value={innerPadding}
                    onCommit={setInnerPadding}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>Export Scale</span>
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
                <span>Also download frame coordinates JSON</span>
              </label>
              {sheetJson ? (
                <label className="select-row">
                  <span>Metadata Format</span>
                  <select
                    data-testid="sheet-metadata-format"
                    value={sheetMetaFormat}
                    onChange={(e) => setSheetMetaFormat(e.target.value as SpriteSheetMetadataFormat)}
                  >
                    <option value="pxlb">PXLB JSON</option>
                    <option value="aseprite">Aseprite JSON Hash</option>
                    <option value="unity">Unity Sprite JSON</option>
                    <option value="godot">Godot SpriteFrames JSON</option>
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
                Download Sprite Sheet PNG
              </button>
              {onImportSpriteSheet ? (
                <>
                  <hr className="menu-divider" />
                  <label className="select-row">
                    <span>Import Slice Size (W × H)</span>
                    <div className="layer-props-pair">
                      <NumericInput
                        min={4}
                        max={256}
                        aria-label="Import slice width"
                        value={sliceW}
                        onCommit={setSliceW}
                      />
                      <NumericInput
                        min={4}
                        max={256}
                        aria-label="Import slice height"
                        value={sliceH}
                        onCommit={setSliceH}
                      />
                    </div>
                  </label>
                  <button
                    type="button"
                    className="full-width-btn"
                    onClick={() => sheetImportRef.current?.click()}
                  >
                    Import Sprite Sheet as Frames...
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
                  <option value="gif">GIF (.gif)</option>
                  <option value="apng">APNG (.png)</option>
                  <option value="mov">MOV (.mov)</option>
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
                      {s}× ({docWidth * s} × {docHeight * s} px)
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
                    aria-label="Animation from frame"
                    value={Math.min(gifFrom, Math.max(1, frameCount))}
                    onCommit={setGifFrom}
                  />
                  <NumericInput
                    min={1}
                    max={Math.max(1, frameCount)}
                    aria-label="Animation to frame"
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
                  ? 'GIF89a, up to 256 colors, infinite loop. Delays follow the timeline in centiseconds.'
                  : gifFormat === 'apng'
                    ? 'Lossless APNG saved as .png, infinite loop, full alpha. Other viewers show the first frame.'
                    : 'QuickTime .mov, lossless 32-bit frames. Desktop players open it. Browsers usually cannot play this raw video.'}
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
                  ? `Recorded stream: ${timelapseFrameCount} ${timelapseFrameCount === 1 ? 'frame' : 'frames'} · ${formatTimelapseBytes(timelapseByteLength)}`
                  : 'No automatic frames stored yet — exports current 1-frame canvas snapshot.'}
              </p>
              <label className="select-row">
                <span>{t('export.format')}</span>
                <select
                  data-testid="export-timelapse-format"
                  value={timelapseFormat}
                  onChange={(e) => setTimelapseFormat(e.target.value as TimelapseVideoFormat)}
                >
                  <option value="mov">MOV (.mov · 24fps Video)</option>
                  <option value="apng">APNG (.png · 24fps)</option>
                  <option value="gif">GIF (.gif · 24fps)</option>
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
                      {speed === 1 ? '1× (24 fps)' : `${speed}×`}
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
                      {s}× ({docWidth * s} × {docHeight * s} px)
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
                Output: {timelapseSummary.outputFrames}{' '}
                {timelapseSummary.outputFrames === 1 ? 'frame' : 'frames'} · 24 fps constant ·{' '}
                {timelapseSummary.durationSeconds.toFixed(2)}s · {timelapseSummary.width} ×{' '}
                {timelapseSummary.height} px {timelapseFormat.toUpperCase()}
              </p>
              <p className="panel-note">
                Constant 24 fps playback. Repeats frames below 1× and skips frames above 1×.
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

          {tab === 'backup' ? (
            <div className="settings-group">
              <p className="panel-note">
                Save or restore full multi-layer, multi-frame `.pxlb.json`, `.px`, `.aseprite`, or `.psd` files.
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportProjectJson()
                  onClose()
                }}
              >
                Download .pxlb.json Project
              </button>
              {onExportPx ? (
                <button
                  type="button"
                  className="full-width-btn"
                  data-testid="export-px-btn"
                  onClick={() => {
                    onExportPx()
                    onClose()
                  }}
                >
                  Download .px (Pixquare Binary)
                </button>
              ) : null}
              {onExportAseprite ? (
                <button
                  type="button"
                  className="full-width-btn"
                  data-testid="export-aseprite-btn"
                  onClick={() => {
                    onExportAseprite()
                    onClose()
                  }}
                >
                  Download .aseprite
                </button>
              ) : null}
              {onExportPsd ? (
                <button
                  type="button"
                  className="full-width-btn"
                  data-testid="export-psd-btn"
                  onClick={() => {
                    onExportPsd()
                    onClose()
                  }}
                >
                  Download .psd (Photoshop Layers)
                </button>
              ) : null}
              {onExportPxtl ? (
                <>
                  <button
                    type="button"
                    className="full-width-btn"
                    data-testid="export-pxtl-btn"
                    onClick={() => {
                      void onExportPxtl()
                      onClose()
                    }}
                  >
                    {timelapseFrameCount > 0
                      ? 'Download .pxtl timelapse recording'
                      : 'Download .pxtl timelapse snapshot'}
                  </button>
                  <p className="panel-note tabular" data-testid="export-pxtl-meta">
                    {timelapseFrameCount > 0
                      ? `Recorded stream: ${timelapseFrameCount} ${timelapseFrameCount === 1 ? 'frame' : 'frames'} · ${formatTimelapseBytes(timelapseByteLength)}`
                      : 'No automatic frames stored yet — exports current 1-frame canvas snapshot.'}
                  </p>
                </>
              ) : null}
              {onImportPxtlBytes ? (
                <button
                  type="button"
                  className="full-width-btn"
                  onClick={() => pxtlInputRef.current?.click()}
                >
                  Read .pxtl timelapse...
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
                className="full-width-btn"
                onClick={() => importInputRef.current?.click()}
              >
                Import .pxlb.json / .px / .aseprite / .psd...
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
    </div>
  )
}
