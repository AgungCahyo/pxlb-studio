import { useEffect, useMemo, useState } from 'react'
import {
  TILE_SIZE_PRESETS,
  type GridConfig,
  type Id,
  type ProjectDocument,
  type TilesetAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { downloadBlob } from '../../export'
import { decodeTilesetSourceRgba, getTilesetDisplayDefinitions } from '../../tilemap/tileBitmapCache'
import {
  clampSlicingRule,
  createTilesetFromClassic2D,
  deleteTilesetAndUnusedSourceInDocument,
  exportTilesetSheetAndMetadata,
  renameTilesetInDocument,
  resliceTilesetInDocument,
} from '../../tilemap/tilemapEngine'
import { nextZoomStep } from '../../canvas/canvasZoom'
import { NumericInput } from '../../input/NumericInput'
import { StudioColorField } from '../StudioColorField'
import { CanvasZoomBar } from './CanvasZoomBar'
import { TilesetSourcePreviewCanvas, useTilesetSourceViewport } from './TilesetSourcePreviewCanvas'

export async function decodeTilesetImageFileToRgba(file: File): Promise<{
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    try {
      const w = Math.max(1, bitmap.width)
      const h = Math.max(1, bitmap.height)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D context unavailable')
      ctx.drawImage(bitmap, 0, 0)
      const imgData = ctx.getImageData(0, 0, w, h)
      return { rgba: new Uint8ClampedArray(imgData.data), width: w, height: h }
    } finally {
      bitmap.close()
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Failed to decode image'))
      el.src = url
    })
    const w = Math.max(1, img.naturalWidth || img.width)
    const h = Math.max(1, img.naturalHeight || img.height)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    ctx.drawImage(img, 0, 0)
    const imgData = ctx.getImageData(0, 0, w, h)
    return { rgba: new Uint8ClampedArray(imgData.data), width: w, height: h }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export interface TilesetSlicerDrawerProps {
  readonly open: boolean
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly checkerLight: boolean
  readonly gridConfig?: GridConfig
  readonly tilesets: readonly TilesetAsset[]
  readonly resolvedTileset: TilesetAsset | null
  readonly selectedTileIds: readonly Id[]
  readonly onSelectTileset: (tilesetId: Id | null) => void
  readonly onSelectTileIds: (tileIds: readonly Id[]) => void
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onNotify: (msg: string) => void
  readonly onTriggerUpload: () => void
  readonly onCreateEmptyTileset: (tileWidth: number, tileHeight: number) => void
  readonly onClose: () => void
}

export function TilesetSlicerDrawer({
  open,
  documentModel,
  activeLayerId,
  checkerLight,
  gridConfig,
  tilesets,
  resolvedTileset,
  selectedTileIds,
  onSelectTileset,
  onSelectTileIds,
  onCommitDocument,
  onNotify,
  onTriggerUpload,
  onCreateEmptyTileset,
  onClose,
}: TilesetSlicerDrawerProps) {
  const t = useStudioText()
  const [renameDraft, setRenameDraft] = useState('')
  const [sliceW, setSliceW] = useState(16)
  const [sliceH, setSliceH] = useState(16)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [spacingX, setSpacingX] = useState(0)
  const [spacingY, setSpacingY] = useState(0)
  const [skipEmpty, setSkipEmpty] = useState(true)
  const [transparentKey, setTransparentKey] = useState<string | null>(null)

  useEffect(() => {
    if (!resolvedTileset) {
      setRenameDraft('')
      return
    }
    setRenameDraft(resolvedTileset.name)
    const rule = clampSlicingRule(
      resolvedTileset.slicing,
      resolvedTileset.tileWidth,
      resolvedTileset.tileHeight,
    )
    setSliceW(rule.tileWidth)
    setSliceH(rule.tileHeight)
    setOffsetX(rule.offsetX)
    setOffsetY(rule.offsetY)
    setSpacingX(rule.spacingX)
    setSpacingY(rule.spacingY)
    setSkipEmpty(rule.skipEmpty)
    setTransparentKey(resolvedTileset.transparentColor ?? null)
  }, [
    resolvedTileset?.id,
    resolvedTileset?.name,
    resolvedTileset?.tileWidth,
    resolvedTileset?.tileHeight,
    resolvedTileset?.slicing,
    resolvedTileset?.transparentColor,
  ])

  const displayDefs = useMemo<readonly TilesetTileDefinition[]>(
    () => (resolvedTileset ? getTilesetDisplayDefinitions(resolvedTileset) : []),
    [resolvedTileset],
  )

  const sourceAsset = useMemo(() => {
    if (!resolvedTileset?.sourceAssetId) return null
    return documentModel.tilesetSources?.[resolvedTileset.sourceAssetId] ?? null
  }, [documentModel.tilesetSources, resolvedTileset])

  const decodedSource = useMemo(
    () => (sourceAsset ? decodeTilesetSourceRgba(sourceAsset) : null),
    [sourceAsset],
  )

  const sourceViewport = useTilesetSourceViewport({
    enabled: open,
    sourceWidth: decodedSource?.width ?? 0,
    sourceHeight: decodedSource?.height ?? 0,
    fitTriggerKey: sourceAsset?.id ?? null,
    padding: 28,
  })

  if (!open) return null

  const handleApplySlicing = (
    overridePatch?: Partial<{
      tileWidth: number
      tileHeight: number
      skipEmpty: boolean
      transparentColor: string | null
    }>,
  ) => {
    if (!resolvedTileset) return
    const nextW = overridePatch?.tileWidth ?? sliceW
    const nextH = overridePatch?.tileHeight ?? sliceH
    const nextSkip = overridePatch?.skipEmpty ?? skipEmpty
    const nextTransparent =
      overridePatch && 'transparentColor' in overridePatch
        ? overridePatch.transparentColor
        : transparentKey
    const nextDoc = resliceTilesetInDocument(
      documentModel,
      resolvedTileset.id,
      {
        tileWidth: nextW,
        tileHeight: nextH,
        offsetX,
        offsetY,
        spacingX,
        spacingY,
        skipEmpty: nextSkip,
      },
      nextTransparent,
    )
    onCommitDocument(nextDoc, `Slice tileset ${resolvedTileset.name}`)
    const nextCount = nextDoc.tilesets?.[resolvedTileset.id]?.definitions?.length ?? 0
    onNotify(t('tsw.toast.resliced', { name: resolvedTileset.name, count: nextCount }))
  }

  const handleCreateFrom2D = () => {
    const result = createTilesetFromClassic2D(documentModel, {
      mode: 'composite',
      activeLayerId,
      slicing: {
        tileWidth: sliceW,
        tileHeight: sliceH,
        offsetX: 0,
        offsetY: 0,
        spacingX: 0,
        spacingY: 0,
        skipEmpty: true,
      },
    })
    onCommitDocument(result.document, 'Capture tileset from 2D')
    onSelectTileset(result.tileset.id)
    if (result.tileset.definitions?.[0]) {
      onSelectTileIds([result.tileset.definitions[0].id])
    }
    onNotify(t('tsw.toast.captured2d', { count: result.tileset.definitions?.length ?? 0 }))
  }

  const handleCommitRename = () => {
    if (!resolvedTileset) return
    const trimmed = renameDraft.trim()
    if (!trimmed || trimmed === resolvedTileset.name) {
      setRenameDraft(resolvedTileset.name)
      return
    }
    onCommitDocument(renameTilesetInDocument(documentModel, resolvedTileset.id, trimmed), 'Rename tileset')
  }

  const handleDeleteTileset = (ts: TilesetAsset) => {
    const nextDoc = deleteTilesetAndUnusedSourceInDocument(documentModel, ts.id)
    onCommitDocument(nextDoc, `Delete tileset ${ts.name}`)
    const remaining = Object.keys(nextDoc.tilesets ?? {})
    onSelectTileset(remaining[0] ?? null)
    onNotify(t('tsw.toast.deletedSet', { name: ts.name }))
  }

  const handleExportTileset = () => {
    if (!resolvedTileset) return
    const exported = exportTilesetSheetAndMetadata(documentModel, resolvedTileset.id, 1)
    if (!exported) return
    const slug =
      resolvedTileset.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'tileset'
    downloadBlob(
      new Blob([exported.pngBytes.buffer as ArrayBuffer], { type: 'image/png' }),
      `${slug}-sheet.png`,
    )
    downloadBlob(new Blob([exported.jsonText], { type: 'application/json' }), `${slug}-tileset.json`)
    onNotify(t('tsw.toast.exported'))
  }

  const handleSelectTileFromSheet = (tileId: Id, shiftKey: boolean) => {
    if (shiftKey) {
      onSelectTileIds(
        selectedTileIds.includes(tileId)
          ? selectedTileIds.length > 1
            ? selectedTileIds.filter((id) => id !== tileId)
            : selectedTileIds
          : [...selectedTileIds, tileId],
      )
    } else {
      onSelectTileIds([tileId])
    }
  }

  return (
    <section
      className="tile-ws-slicer-drawer bevel-panel"
      data-testid="tm-ws-slicer-panel"
      aria-label={t('tsw.slicingTitle')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="tile-ws-drawer-head">
        <div className="tile-ws-drawer-title">
          <Icon name="tiles" />
          <span>{t('tsw.slicingTitle')}</span>
          {resolvedTileset && decodedSource ? (
            <span className="tile-ws-meta tabular">
              {decodedSource.width}×{decodedSource.height}px · {displayDefs.length}
            </span>
          ) : null}
        </div>
        <div className="tile-ws-btn-row compact">
          <button
            type="button"
            className="mini-button"
            data-testid="ts-ws-upload-btn"
            onClick={onTriggerUpload}
          >
            <Icon name="image" />
            <span>{t('tsw.uploadSheet')}</span>
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="ts-ws-from-2d-btn"
            onClick={handleCreateFrom2D}
          >
            <Icon name="tiles" />
            <span>{t('tsw.fromCanvas')}</span>
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="ts-ws-new-empty-btn"
            onClick={() => onCreateEmptyTileset(sliceW, sliceH)}
          >
            <Icon name="plus" />
            <span>{t('tsw.newEmptyTileset')}</span>
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="tm-ws-slicer-close"
            aria-label={t('tmw.cancelPaste')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div className="tile-ws-slicer-body">
        <div className="tile-ws-slicer-preview-col">
          <div className="tile-ws-canvas-bar">
            {resolvedTileset ? (
              <div className="tile-ws-rename-row">
                <input
                  type="text"
                  className="tile-ws-set-rename"
                  value={renameDraft}
                  aria-label={t('tsw.tilesetNameLabel')}
                  data-testid="ts-ws-rename-input"
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={handleCommitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                />
                <button
                  type="button"
                  className="mini-button"
                  data-testid="ts-ws-delete-set-btn"
                  aria-label={t('tsw.deleteTileset')}
                  title={t('tsw.deleteTileset')}
                  onClick={() => handleDeleteTileset(resolvedTileset)}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ) : (
              <span className="tile-ws-meta">{t('tsw.tilesetsTitle')}</span>
            )}
            <CanvasZoomBar
              zoom={sourceViewport.zoom}
              testIdPrefix="ts-ws"
              onStep={(direction) =>
                sourceViewport.applyZoomAt(nextZoomStep(sourceViewport.zoom, direction))
              }
              onSetZoom={(next) => sourceViewport.applyZoomAt(next)}
              onFit={sourceViewport.fitToViewport}
            />
          </div>

          <TilesetSourcePreviewCanvas
            viewport={sourceViewport}
            decodedSource={decodedSource}
            tileset={resolvedTileset}
            displayDefs={displayDefs}
            selectedTileIds={selectedTileIds}
            checkerLight={checkerLight}
            active={open}
            {...(gridConfig ? { gridConfig } : {})}
            slicingOverride={{
              tileWidth: sliceW,
              tileHeight: sliceH,
              offsetX,
              offsetY,
              spacingX,
              spacingY,
              skipEmpty,
            }}
            transparentColorOverride={transparentKey}
            canvasTestId="ts-ws-sheet-canvas"
            viewportClassName="tile-ws-slicer-viewport"
            emptyMessage={t('tsw.noSourcePreview')}
            onSelectTileId={handleSelectTileFromSheet}
          />
        </div>

        <div className="tile-ws-slicer-form-col">
          {tilesets.length > 0 ? (
            <div className="tile-ws-set-chips" data-testid="ts-ws-set-list">
              {tilesets.map((ts, idx) => (
                <button
                  key={ts.id}
                  type="button"
                  className={`mini-button ${resolvedTileset?.id === ts.id ? 'active' : ''}`}
                  data-testid={`ts-ws-set-item-${idx}`}
                  onClick={() => onSelectTileset(ts.id)}
                >
                  {ts.name} ({ts.definitions?.length ?? 0})
                </button>
              ))}
            </div>
          ) : null}

          <div className="tile-ws-presets">
            {TILE_SIZE_PRESETS.map((sz) => (
              <button
                key={sz}
                type="button"
                className={`mini-button tabular ${sliceW === sz && sliceH === sz ? 'active' : ''}`}
                data-testid={`ts-ws-preset-${sz}`}
                onClick={() => {
                  setSliceW(sz)
                  setSliceH(sz)
                  if (resolvedTileset) {
                    handleApplySlicing({ tileWidth: sz, tileHeight: sz })
                  }
                }}
              >
                {sz}×{sz}
              </button>
            ))}
          </div>

          <div className="tile-ws-form-grid">
            <label>
              <span>
                {t('tsw.tileSizeLabel')} ({t('tsw.widthShort')})
              </span>
              <NumericInput
                min={1}
                max={256}
                value={sliceW}
                data-testid="ts-ws-slice-w"
                commitOnValidChange
                onCommit={setSliceW}
              />
            </label>
            <label>
              <span>
                {t('tsw.tileSizeLabel')} ({t('tsw.heightShort')})
              </span>
              <NumericInput
                min={1}
                max={256}
                value={sliceH}
                data-testid="ts-ws-slice-h"
                commitOnValidChange
                onCommit={setSliceH}
              />
            </label>
            <label>
              <span>{t('tsw.offsetLabel')} X</span>
              <NumericInput
                min={0}
                max={256}
                value={offsetX}
                data-testid="ts-ws-offset-x"
                commitOnValidChange
                onCommit={setOffsetX}
              />
            </label>
            <label>
              <span>{t('tsw.offsetLabel')} Y</span>
              <NumericInput
                min={0}
                max={256}
                value={offsetY}
                data-testid="ts-ws-offset-y"
                commitOnValidChange
                onCommit={setOffsetY}
              />
            </label>
            <label>
              <span>{t('tsw.spacingLabel')} X</span>
              <NumericInput
                min={0}
                max={256}
                value={spacingX}
                data-testid="ts-ws-spacing-x"
                commitOnValidChange
                onCommit={setSpacingX}
              />
            </label>
            <label>
              <span>{t('tsw.spacingLabel')} Y</span>
              <NumericInput
                min={0}
                max={256}
                value={spacingY}
                data-testid="ts-ws-spacing-y"
                commitOnValidChange
                onCommit={setSpacingY}
              />
            </label>
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={skipEmpty}
              data-testid="ts-ws-skip-empty"
              onChange={(e) => setSkipEmpty(e.target.checked)}
            />
            <span>{t('tsw.skipEmptyTiles')}</span>
          </label>

          <div className="tile-ws-colorkey-row">
            <span>{t('tsw.transparentKey')}</span>
            <StudioColorField
              label={t('tsw.transparentKey')}
              value={transparentKey ?? '#ff00ff'}
              testId="ts-ws-colorkey-input"
              onChange={setTransparentKey}
            />
            {transparentKey !== null ? (
              <button
                type="button"
                className="mini-button"
                onClick={() => setTransparentKey(null)}
              >
                {t('tsw.clearColorKey')}
              </button>
            ) : null}
          </div>

          <div className="tile-ws-btn-row">
            <button
              type="button"
              className="button button-accent"
              data-testid="ts-ws-reslice-btn"
              disabled={!resolvedTileset}
              onClick={() => handleApplySlicing()}
            >
              {t('tsw.applyReslice')}
            </button>
            <button
              type="button"
              className="button"
              data-testid="ts-ws-export-btn"
              disabled={!resolvedTileset}
              onClick={handleExportTileset}
            >
              <Icon name="export" />
              <span>{t('tsw.exportPngJson')}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
