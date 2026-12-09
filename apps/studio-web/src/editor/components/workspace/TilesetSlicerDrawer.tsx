import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  TILE_SIZE_PRESETS,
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
  createTilesetFromRgbaSource,
  deleteTilesetAndUnusedSourceInDocument,
  exportTilesetSheetAndMetadata,
  renameTilesetInDocument,
  resliceTilesetInDocument,
} from '../../tilemap/tilemapEngine'
import { computeBackingStoreSize } from '../../render'
import { hexToRgb } from '../../model'
import {
  fitContentView,
  nextZoomStep,
  useContentZoomGestures,
  zoomContentTowardPointer,
} from '../../canvas/canvasZoom'
import { NumericInput } from '../../input/NumericInput'
import { StudioColorField } from '../StudioColorField'
import { CanvasZoomBar } from './CanvasZoomBar'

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

  const [zoom, setZoom] = useState(3)
  const [pan, setPan] = useState({ x: 20, y: 20 })
  const sheetViewportRef = useRef<HTMLDivElement | null>(null)
  const sheetCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const panDragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    basePanX: number
    basePanY: number
  } | null>(null)
  const pinchingRef = useRef(false)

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

  const applyZoomAt = (nextZoom: number, pointer?: { x: number; y: number }) => {
    const vp = sheetViewportRef.current
    const rect = vp?.getBoundingClientRect()
    const contentWidth = decodedSource?.width ?? 1
    const contentHeight = decodedSource?.height ?? 1
    const next = zoomContentTowardPointer({
      zoom,
      pan,
      contentWidth,
      contentHeight,
      pointerX: pointer?.x ?? (rect ? rect.width / 2 : 0),
      pointerY: pointer?.y ?? (rect ? rect.height / 2 : 0),
      nextZoom,
    })
    setZoom(next.zoom)
    setPan(next.pan)
  }

  const fitSheetToViewport = () => {
    const vp = sheetViewportRef.current
    if (!vp || !decodedSource) return
    const rect = vp.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const fitted = fitContentView(
      rect.width,
      rect.height,
      decodedSource.width,
      decodedSource.height,
      28,
    )
    setZoom(fitted.zoom)
    setPan({ x: fitted.panX, y: fitted.panY })
  }

  useContentZoomGestures({
    viewportRef: sheetViewportRef,
    enabled: open,
    pinchingRef,
    getState: () => ({
      zoom,
      pan,
      contentWidth: decodedSource?.width ?? 1,
      contentHeight: decodedSource?.height ?? 1,
    }),
    onChange: (next) => {
      setZoom(next.zoom)
      setPan(next.pan)
    },
  })

  useEffect(() => {
    if (!open || !decodedSource) return
    const id = requestAnimationFrame(() => fitSheetToViewport())
    return () => cancelAnimationFrame(id)
    // Re-fit when opening drawer or switching sheet image
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceAsset?.id])

  useEffect(() => {
    if (!open) return
    const vp = sheetViewportRef.current
    const canvas = sheetCanvasRef.current
    if (!vp || !canvas) return

    const draw = () => {
      const rect = vp.getBoundingClientRect()
      const cssW = Math.max(1, Math.round(rect.width))
      const cssH = Math.max(1, Math.round(rect.height))
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
      const backing = computeBackingStoreSize(cssW, cssH, dpr)
      if (canvas.width !== backing.width) canvas.width = backing.width
      if (canvas.height !== backing.height) canvas.height = backing.height

      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.save()
      ctx.setTransform(backing.scaleX, 0, 0, backing.scaleY, 0, 0)
      ctx.clearRect(0, 0, cssW, cssH)
      ctx.imageSmoothingEnabled = false

      if (!decodedSource || !resolvedTileset) {
        ctx.restore()
        return
      }

      const drawW = decodedSource.width * zoom
      const drawH = decodedSource.height * zoom
      const sq = Math.max(6, Math.min(14, Math.round(zoom * 4)))
      const colsChk = Math.ceil(drawW / sq)
      const rowsChk = Math.ceil(drawH / sq)
      ctx.save()
      ctx.beginPath()
      ctx.rect(pan.x, pan.y, drawW, drawH)
      ctx.clip()
      for (let ry = 0; ry < rowsChk; ry += 1) {
        for (let cx = 0; cx < colsChk; cx += 1) {
          ctx.fillStyle =
            (cx + ry) % 2 === 0
              ? checkerLight
                ? '#ededed'
                : '#262933'
              : checkerLight
                ? '#dadada'
                : '#1f222c'
          ctx.fillRect(pan.x + cx * sq, pan.y + ry * sq, sq, sq)
        }
      }

      const off = document.createElement('canvas')
      off.width = decodedSource.width
      off.height = decodedSource.height
      const offCtx = off.getContext('2d')
      if (offCtx) {
        const pixelsCopy = new Uint8ClampedArray(decodedSource.pixels)
        if (transparentKey) {
          const rgb = hexToRgb(transparentKey)
          for (let i = 0; i < pixelsCopy.length; i += 4) {
            if (
              pixelsCopy[i + 3]! > 0 &&
              pixelsCopy[i] === rgb.r &&
              pixelsCopy[i + 1] === rgb.g &&
              pixelsCopy[i + 2] === rgb.b
            ) {
              pixelsCopy[i + 3] = 0
            }
          }
        }
        const imgData = offCtx.createImageData(decodedSource.width, decodedSource.height)
        imgData.data.set(pixelsCopy)
        offCtx.putImageData(imgData, 0, 0)
        ctx.drawImage(off, pan.x, pan.y, drawW, drawH)
      }
      ctx.restore()

      const safeW = Math.max(1, sliceW)
      const safeH = Math.max(1, sliceH)
      const stepX = safeW + Math.max(0, spacingX)
      const stepY = safeH + Math.max(0, spacingY)

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
      ctx.lineWidth = 1
      for (let y = Math.max(0, offsetY); y + safeH <= decodedSource.height; y += stepY) {
        for (let x = Math.max(0, offsetX); x + safeW <= decodedSource.width; x += stepX) {
          ctx.strokeRect(
            Math.round(pan.x + x * zoom) + 0.5,
            Math.round(pan.y + y * zoom) + 0.5,
            Math.round(safeW * zoom) - 1,
            Math.round(safeH * zoom) - 1,
          )
        }
      }

      const selSet = new Set(selectedTileIds)
      for (const def of displayDefs) {
        if (!selSet.has(def.id)) continue
        const rx = Math.round(pan.x + def.x * zoom)
        const ry = Math.round(pan.y + def.y * zoom)
        const rw = Math.max(2, Math.round(def.width * zoom))
        const rh = Math.max(2, Math.round(def.height * zoom))
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)'
        ctx.fillRect(rx, ry, rw, rh)
        ctx.strokeStyle = '#38bdf8'
        ctx.lineWidth = 2
        ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2)
      }

      ctx.restore()
    }

    draw()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => draw())
    ro.observe(vp)
    return () => ro.disconnect()
  }, [
    open,
    checkerLight,
    decodedSource,
    displayDefs,
    offsetX,
    offsetY,
    pan,
    resolvedTileset,
    selectedTileIds,
    sliceH,
    sliceW,
    spacingX,
    spacingY,
    transparentKey,
    zoom,
  ])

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

  const handleSheetPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    const vp = sheetViewportRef.current
    if (!vp) return
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.preventDefault()
      panDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        basePanX: pan.x,
        basePanY: pan.y,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (e.button !== 0 || !resolvedTileset) return
    const rect = vp.getBoundingClientRect()
    const sx = (e.clientX - rect.left - pan.x) / zoom
    const sy = (e.clientY - rect.top - pan.y) / zoom
    const hit = displayDefs.find(
      (def) => sx >= def.x && sx < def.x + def.width && sy >= def.y && sy < def.y + def.height,
    )
    if (!hit) return
    if (e.shiftKey) {
      onSelectTileIds(
        selectedTileIds.includes(hit.id)
          ? selectedTileIds.length > 1
            ? selectedTileIds.filter((id) => id !== hit.id)
            : selectedTileIds
          : [...selectedTileIds, hit.id],
      )
    } else {
      onSelectTileIds([hit.id])
    }
  }

  const handleSheetPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = panDragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    setPan({
      x: Math.round(drag.basePanX + (e.clientX - drag.startX)),
      y: Math.round(drag.basePanY + (e.clientY - drag.startY)),
    })
  }

  const handleSheetPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null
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
              zoom={zoom}
              testIdPrefix="ts-ws"
              onStep={(direction) => applyZoomAt(nextZoomStep(zoom, direction))}
              onSetZoom={(next) => applyZoomAt(next)}
              onFit={fitSheetToViewport}
            />
          </div>

          <div ref={sheetViewportRef} className="tile-ws-sheet-viewport tile-ws-slicer-viewport">
            {decodedSource ? (
              <canvas
                ref={sheetCanvasRef}
                className="tile-ws-sheet-canvas"
                data-testid="ts-ws-sheet-canvas"
                onPointerDown={handleSheetPointerDown}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={handleSheetPointerUp}
                onPointerCancel={handleSheetPointerUp}
              />
            ) : (
              <div className="tile-ws-empty-state">
                <p className="panel-note">{t('tsw.noSourcePreview')}</p>
              </div>
            )}
          </div>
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
