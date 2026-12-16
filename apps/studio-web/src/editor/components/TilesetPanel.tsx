import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Id, ProjectDocument, TilemapLayerConfig, TilesetArrangement, TilesetTile } from '@pxlb/document'
import { Icon } from '../icons'
import { getStudioPortalTarget } from './StudioModal'
import { NumericInput } from '../input/NumericInput'
import { useStudioLocale, useStudioText } from '../localeContext'
import { computeSteppedNumericValue, evaluateNumericDraft } from '../input/numericDraft'
import {
  buildTilesetGridCells,
  clampTilesetExportPadding,
  clampTilesetExportScale,
  clampTilesPerRow,
  computeTilesetSheetDimensions,
  decodeTilesetPxtsBytes,
  DEFAULT_TILESET_COLUMNS,
  DEFAULT_TILESET_EXPORT_OPTIONS,
  listMergeableTilesetCandidates,
  MAX_TILESET_COLUMNS,
  MIN_TILESET_COLUMNS,
  sanitizeTilesetName,
  sliceTilesetRgbaGrid,
  type ExtractedTile,
  type IndividualTileImageInput,
  type TilePlacementMode,
  type TileReorderMode,
  type TilesetExportFormat,
  type TilesetExportOptions,
  type TilesetSheetSliceOptions,
} from '../tileset'
import { decodePngRgbaBytes, decodeZipArchive } from '../formats'
import { formatDisplayIndex } from '../config/workspaceDefaults'
import { hexToRgb, isLayerEffectivelyLocked } from '../model'
import { StudioContextMenu } from '../contextMenu/StudioContextMenu'
import { buildClassicTilesetSlotContextMenu } from '../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../contextMenu/useContextMenuLongPress'

export type TileToolMode = 'pixel' | 'tile-brush' | 'tile-eraser' | 'tile-eyedropper' | 'tile-bucket'

export type TilesetImportRequest =
  | {
      readonly kind: 'pxts'
      readonly fileName: string
      readonly bytes: Uint8Array
      readonly replaceExisting: boolean
      readonly skipDuplicates: boolean
    }
  | {
      readonly kind: 'pxts-batch'
      readonly files: ReadonlyArray<{ readonly fileName: string; readonly bytes: Uint8Array }>
      readonly replaceExisting: boolean
      readonly skipDuplicates: boolean
    }
  | {
      readonly kind: 'sheet'
      readonly fileName: string
      readonly rgba: Uint8ClampedArray
      readonly imageWidth: number
      readonly imageHeight: number
      readonly options: TilesetSheetSliceOptions
    }
  | {
      readonly kind: 'individual'
      readonly fileName: string
      readonly entries: readonly IndividualTileImageInput[]
      readonly replaceExisting: boolean
      readonly skipDuplicates: boolean
      readonly skipEmpty: boolean
    }

export type TilesetMergeRequest =
  | {
      readonly kind: 'document'
      readonly layerId?: Id
      readonly tilesetId?: Id
      readonly skipDuplicates: boolean
      readonly skipEmpty: boolean
    }
  | {
      readonly kind: 'pxts'
      readonly fileName: string
      readonly bytes: Uint8Array
      readonly skipDuplicates: boolean
      readonly skipEmpty: boolean
    }
  | {
      readonly kind: 'pxts-batch'
      readonly files: ReadonlyArray<{ readonly fileName: string; readonly bytes: Uint8Array }>
      readonly skipDuplicates: boolean
      readonly skipEmpty: boolean
    }

type PendingTilesetImport =
  | {
      readonly kind: 'sheet'
      readonly fileName: string
      readonly rgba: Uint8ClampedArray
      readonly imageWidth: number
      readonly imageHeight: number
    }
  | {
      readonly kind: 'individual'
      readonly fileName: string
      readonly entries: readonly IndividualTileImageInput[]
    }
  | {
      readonly kind: 'pxts-conflict'
      readonly fileName: string
      readonly bytes: Uint8Array
      readonly tilesetName: string
      readonly tileWidth: number
      readonly tileHeight: number
      readonly tileCount: number
    }

function clampImportOffset(val: number): number {
  if (!Number.isFinite(val)) return 0
  return Math.max(0, Math.min(4096, Math.round(val)))
}

function clampImportTileDim(val: number, fallback = 8): number {
  if (!Number.isFinite(val) || val < 1) return Math.max(1, Math.min(256, Math.round(fallback)))
  return Math.max(1, Math.min(256, Math.round(val)))
}

function bufferHasOpaqueOrTranslucentPixel(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if ((rgba[i] ?? 0) > 0) return true
  }
  return false
}

async function decodeImageFileToRgba(file: File): Promise<{
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
}> {
  if (/\.png$/i.test(file.name) || file.type === 'image/png') {
    try {
      const buf = new Uint8Array(await file.arrayBuffer())
      return decodePngRgbaBytes(buf)
    } catch {
      // Fall back to browser bitmap decoder (e.g. interlaced or 16-bit PNG)
    }
  }
  const bitmap = await createImageBitmap(file)
  try {
    const offscreen = window.document.createElement('canvas')
    offscreen.width = bitmap.width
    offscreen.height = bitmap.height
    const ctx = offscreen.getContext('2d')
    if (!ctx) {
      throw new Error('Could not initialize image decode context')
    }
    ctx.drawImage(bitmap, 0, 0)
    const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    return { width: imgData.width, height: imgData.height, pixels: imgData.data }
  } finally {
    bitmap.close()
  }
}

function IndividualTilePreviewThumb({ entry }: { readonly entry: IndividualTileImageInput }) {
  const t = useStudioText()
  const dataUrl = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, entry.width)
    canvas.height = Math.max(1, entry.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    const img = ctx.createImageData(canvas.width, canvas.height)
    img.data.set(entry.rgba.subarray(0, canvas.width * canvas.height * 4))
    ctx.putImageData(img, 0, 0)
    return canvas.toDataURL('image/png')
  }, [entry])

  return (
    <div
      className="tileset-import-batch-thumb"
      title={t('tileset.extra.thumbTitle', { name: entry.name, w: entry.width, h: entry.height })}
    >
      <img src={dataUrl} alt={entry.name} draggable={false} />
    </div>
  )
}

interface TilesetPanelProps {
  readonly open: boolean
  readonly tiles: readonly ExtractedTile[]
  readonly activeTile: ExtractedTile | null
  readonly selectedTileIds?: readonly string[]
  readonly placementMode?: TilePlacementMode
  readonly tilesetName?: string
  readonly arrangement?: TilesetArrangement
  readonly tilesPerRow?: number
  readonly layoutSlots?: readonly (number | null)[]
  readonly assetTiles?: readonly TilesetTile[]
  readonly tileToolMode: TileToolMode
  readonly autoNewTiles: boolean
  readonly indicesStartAtZero?: boolean
  readonly config: TilemapLayerConfig
  readonly document: ProjectDocument
  readonly activeLayerId?: Id
  readonly onSelectTileTool: (mode: TileToolMode) => void
  readonly onSelectTile: (tile: ExtractedTile) => void
  readonly onSelectTiles?: (tileIds: readonly string[]) => void
  readonly onChangePlacementMode?: (mode: TilePlacementMode) => void
  readonly onRenameTileset?: (name: string) => void
  readonly onChangeArrangement?: (mode: TilesetArrangement) => void
  readonly onChangeTilesPerRow?: (cols: number) => void
  readonly onInsertGap?: (afterSlotIndex?: number) => void
  readonly onRemoveGap?: (slotIndex: number) => void
  readonly onReorderTile?: (tileId: string, delta: -1 | 1) => void
  readonly onReorderTilesBySlots?: (
    fromSlotIndex: number,
    toSlotIndex: number,
    mode: TileReorderMode,
    selectedTileIds: readonly string[],
  ) => void
  readonly onToggleAutoNewTiles: (val: boolean) => void
  readonly onUpdateConfig: (cfg: TilemapLayerConfig) => void
  readonly onAddEmptyTile: () => void
  readonly onDuplicateActiveTile: () => void
  readonly onRemoveEmptyTiles: () => void
  readonly onRemoveDuplicateTiles: () => void
  readonly onImportTileset?: (request: TilesetImportRequest) => void
  readonly onMergeTileset?: (request: TilesetMergeRequest) => void
  readonly onNotify?: (message: string) => void
  readonly onExportTileset: (options: TilesetExportOptions) => void
  readonly onClose: () => void
}

function TilePreviewThumb({
  tile,
  paletteColors,
}: {
  readonly tile: ExtractedTile
  readonly paletteColors: readonly string[]
}) {
  const dataUrl = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = tile.tileWidth
    canvas.height = tile.tileHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    const img = ctx.createImageData(tile.tileWidth, tile.tileHeight)
    if (tile.rgbaData && tile.rgbaData.length >= tile.tileWidth * tile.tileHeight * 4) {
      img.data.set(tile.rgbaData.subarray(0, tile.tileWidth * tile.tileHeight * 4))
    } else {
      for (let i = 0; i < tile.indices.length; i += 1) {
        const idx = tile.indices[i] ?? 0
        if (idx === 0) continue
        const rgb = hexToRgb(paletteColors[idx] ?? '#000000')
        const off = i * 4
        img.data[off] = rgb.r
        img.data[off + 1] = rgb.g
        img.data[off + 2] = rgb.b
        img.data[off + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    return canvas.toDataURL('image/png')
  }, [tile, paletteColors])

  return <img src={dataUrl} alt={tile.id} className="tile-thumb-img" draggable={false} />
}

export function TilesetPanel({
  open,
  tiles,
  activeTile,
  selectedTileIds = [],
  placementMode = 'single',
  tilesetName = 'Tileset',
  arrangement = 'packed',
  tilesPerRow = DEFAULT_TILESET_COLUMNS,
  layoutSlots,
  assetTiles,
  tileToolMode,
  autoNewTiles,
  indicesStartAtZero = false,
  config,
  document,
  activeLayerId,
  onSelectTileTool,
  onSelectTile,
  onSelectTiles,
  onChangePlacementMode,
  onRenameTileset,
  onChangeArrangement,
  onChangeTilesPerRow,
  onInsertGap,
  onRemoveGap,
  onReorderTile,
  onReorderTilesBySlots,
  onToggleAutoNewTiles,
  onUpdateConfig,
  onAddEmptyTile,
  onDuplicateActiveTile,
  onRemoveEmptyTiles,
  onRemoveDuplicateTiles,
  onImportTileset,
  onMergeTileset,
  onNotify,
  onExportTileset,
  onClose,
}: TilesetPanelProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const [multiPick, setMultiPick] = useState(false)
  const [reorderMode, setReorderMode] = useState<TileReorderMode>('move')
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState(tilesetName)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()
  const [dimError, setDimError] = useState<string | null>(null)
  const [dimWidthDraft, setDimWidthDraft] = useState(String(config.tileWidth))
  const [dimHeightDraft, setDimHeightDraft] = useState(String(config.tileHeight))
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<TilesetExportFormat>(DEFAULT_TILESET_EXPORT_OPTIONS.format)
  const [exportIndividualPngs, setExportIndividualPngs] = useState(DEFAULT_TILESET_EXPORT_OPTIONS.individualPngs)
  const [exportScale, setExportScale] = useState(DEFAULT_TILESET_EXPORT_OPTIONS.scale)
  const [exportBorderPadding, setExportBorderPadding] = useState(DEFAULT_TILESET_EXPORT_OPTIONS.borderPadding)
  const [exportInnerPadding, setExportInnerPadding] = useState(DEFAULT_TILESET_EXPORT_OPTIONS.innerPadding)
  const [pendingImport, setPendingImport] = useState<PendingTilesetImport | null>(null)
  const [importOffsetX, setImportOffsetX] = useState(0)
  const [importOffsetY, setImportOffsetY] = useState(0)
  const [importTileWidth, setImportTileWidth] = useState(config.tileWidth)
  const [importTileHeight, setImportTileHeight] = useState(config.tileHeight)
  const [importPadX, setImportPadX] = useState(0)
  const [importPadY, setImportPadY] = useState(0)
  const [importSkipEmpty, setImportSkipEmpty] = useState(true)
  const [importSkipDuplicates, setImportSkipDuplicates] = useState(true)
  const [importReplaceExisting, setImportReplaceExisting] = useState(false)
  const [mergeModalOpen, setMergeModalOpen] = useState(false)
  const [selectedMergeKey, setSelectedMergeKey] = useState<string | null>(null)
  const [mergeSkipDuplicates, setMergeSkipDuplicates] = useState(true)
  const [mergeSkipEmpty, setMergeSkipEmpty] = useState(true)
  const importPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [tileDragState, setTileDragState] = useState<{
    readonly startSlot: number
    readonly draggingTileId: string
    readonly hoverSlot: number | null
  } | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const tileDragRef = useRef<{
    pointerId: number
    startSlot: number
    draggingTileId: string
    startX: number
    startY: number
    active: boolean
    hoverSlot: number | null
  } | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const suppressTileClickRef = useRef(false)
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const mergePxtsInputRef = useRef<HTMLInputElement | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setDimWidthDraft(String(config.tileWidth))
    setDimHeightDraft(String(config.tileHeight))
  }, [config.tileWidth, config.tileHeight])

  useEffect(() => {
    if (!renaming) {
      setNameDraft(tilesetName)
    }
  }, [tilesetName, renaming])

  useEffect(() => {
    if (renaming) {
      nameInputRef.current?.focus()
      nameInputRef.current?.select()
    }
  }, [renaming])

  const latestReorderRef = useRef({
    onReorderTilesBySlots,
    reorderMode,
    selectedTileIds,
  })
  latestReorderRef.current = {
    onReorderTilesBySlots,
    reorderMode,
    selectedTileIds,
  }
  const activeWindowDragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!open) {
      activeWindowDragCleanupRef.current?.()
      activeWindowDragCleanupRef.current = null
      tileDragRef.current = null
      setTileDragState(null)
      setExportModalOpen(false)
      setPendingImport(null)
      setMergeModalOpen(false)
      setSelectedMergeKey(null)
    }
  }, [open])

  useEffect(() => {
    if (!exportModalOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setExportModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [exportModalOpen])

  useEffect(() => {
    if (pendingImport === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setPendingImport(null)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [pendingImport])

  useEffect(() => {
    if (!mergeModalOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setMergeModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [mergeModalOpen])

  const mergeCandidates = useMemo(
    () =>
      mergeModalOpen && activeLayerId !== undefined
        ? listMergeableTilesetCandidates(document, activeLayerId)
        : [],
    [mergeModalOpen, document, activeLayerId],
  )

  const activeMergeCandidate = useMemo(() => {
    const compatible = mergeCandidates.filter((c) => c.compatible)
    if (selectedMergeKey !== null) {
      const matched = compatible.find((c) => c.key === selectedMergeKey)
      if (matched !== undefined) return matched
    }
    return compatible[0] ?? null
  }, [mergeCandidates, selectedMergeKey])

  const sheetSlicePreview = useMemo(() => {
    if (pendingImport?.kind !== 'sheet') return null
    return sliceTilesetRgbaGrid(
      pendingImport.rgba,
      pendingImport.imageWidth,
      pendingImport.imageHeight,
      {
        offsetX: importOffsetX,
        offsetY: importOffsetY,
        tileWidth: importTileWidth,
        tileHeight: importTileHeight,
        horizontalPadding: importPadX,
        verticalPadding: importPadY,
      },
    )
  }, [
    pendingImport,
    importOffsetX,
    importOffsetY,
    importTileWidth,
    importTileHeight,
    importPadX,
    importPadY,
  ])

  useEffect(() => {
    if (pendingImport?.kind !== 'sheet' || sheetSlicePreview === null) return
    const canvas = importPreviewCanvasRef.current
    if (!canvas) return
    const imgW = pendingImport.imageWidth
    const imgH = pendingImport.imageHeight
    const maxW = 300
    const maxH = 190
    const intScale = Math.max(1, Math.min(10, Math.floor(Math.min(maxW / Math.max(1, imgW), maxH / Math.max(1, imgH)))))
    const scale = imgW > maxW || imgH > maxH ? Math.min(maxW / imgW, maxH / imgH) : intScale
    const displayW = Math.max(1, Math.round(imgW * scale))
    const displayH = Math.max(1, Math.round(imgH * scale))
    canvas.width = displayW
    canvas.height = displayH
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const srcCanvas = window.document.createElement('canvas')
    srcCanvas.width = imgW
    srcCanvas.height = imgH
    const srcCtx = srcCanvas.getContext('2d')
    if (!srcCtx) return
    const imgData = srcCtx.createImageData(imgW, imgH)
    imgData.data.set(pendingImport.rgba.subarray(0, imgW * imgH * 4))
    srcCtx.putImageData(imgData, 0, 0)

    ctx.clearRect(0, 0, displayW, displayH)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(srcCanvas, 0, 0, displayW, displayH)

    ctx.save()
    ctx.lineWidth = 1
    for (const cell of sheetSlicePreview.cells) {
      const rx = Math.floor(cell.x * scale) + 0.5
      const ry = Math.floor(cell.y * scale) + 0.5
      const rw = Math.max(1, Math.round(cell.width * scale) - 1)
      const rh = Math.max(1, Math.round(cell.height * scale) - 1)
      ctx.strokeStyle = cell.hasPixels ? 'rgba(255, 166, 0, 0.95)' : 'rgba(255, 255, 255, 0.35)'
      ctx.strokeRect(rx, ry, rw, rh)
    }
    ctx.restore()
  }, [pendingImport, sheetSlicePreview])

  useEffect(() => {
    return () => {
      activeWindowDragCleanupRef.current?.()
      activeWindowDragCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!open) setContextMenu(null)
  }, [open])

  if (!open) return null

  const canModifyLayer = activeLayerId === undefined || !isLayerEffectivelyLocked(document, activeLayerId)

  const activeSig = activeTile ? activeTile.signature : ''
  const selectedIdSet = new Set(selectedTileIds)
  const activeIdx = activeTile ? tiles.findIndex((t) => t.id === activeTile.id) : -1
  const resolvedCols = clampTilesPerRow(tilesPerRow)
  const gridCells = buildTilesetGridCells(tiles, arrangement, layoutSlots, assetTiles)
  const activeSlotIdx = activeTile
    ? gridCells.findIndex((cell) => cell.kind === 'tile' && cell.tile.id === activeTile.id)
    : -1

  function findTilesetSlotAtPoint(clientX: number, clientY: number): number | null {
    const gridEl = gridRef.current
    if (gridEl === null) return null
    const slotEls = gridEl.querySelectorAll<HTMLElement>('[data-tileset-slot]')
    for (const el of slotEls) {
      const rect = el.getBoundingClientRect()
      if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
        const raw = el.dataset.tilesetSlot
        if (raw !== undefined && /^\d+$/.test(raw)) {
          return Number(raw)
        }
      }
    }
    return null
  }

  function handleTilePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    slotIndex: number,
    tileId: string,
  ): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (onReorderTilesBySlots === undefined) return
    suppressTileClickRef.current = false
    activeWindowDragCleanupRef.current?.()

    tileDragRef.current = {
      pointerId: event.pointerId,
      startSlot: slotIndex,
      draggingTileId: tileId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      hoverSlot: slotIndex,
    }

    const onWindowPointerMove = (moveEvent: PointerEvent) => {
      const st = tileDragRef.current
      if (st === null || st.pointerId !== moveEvent.pointerId) return
      if (!st.active) {
        if (Math.hypot(moveEvent.clientX - st.startX, moveEvent.clientY - st.startY) < 6) return
        st.active = true
      }
      const nextHover = findTilesetSlotAtPoint(moveEvent.clientX, moveEvent.clientY)
      st.hoverSlot = nextHover
      setTileDragState({
        startSlot: st.startSlot,
        draggingTileId: st.draggingTileId,
        hoverSlot: nextHover,
      })
    }

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerCancel)
      activeWindowDragCleanupRef.current = null
    }

    const onWindowPointerUp = (upEvent: PointerEvent) => {
      const st = tileDragRef.current
      if (st !== null && st.pointerId !== upEvent.pointerId) return
      cleanupListeners()
      tileDragRef.current = null
      setTileDragState(null)
      if (st === null || !st.active) return

      suppressTileClickRef.current = true
      window.setTimeout(() => {
        suppressTileClickRef.current = false
      }, 0)

      const targetSlot = findTilesetSlotAtPoint(upEvent.clientX, upEvent.clientY) ?? st.hoverSlot
      if (targetSlot !== null && targetSlot !== st.startSlot) {
        const latest = latestReorderRef.current
        latest.onReorderTilesBySlots?.(
          st.startSlot,
          targetSlot,
          latest.reorderMode,
          latest.selectedTileIds,
        )
      }
    }

    const onWindowPointerCancel = (cancelEvent: PointerEvent) => {
      const st = tileDragRef.current
      if (st !== null && st.pointerId !== cancelEvent.pointerId) return
      cleanupListeners()
      tileDragRef.current = null
      setTileDragState(null)
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('pointercancel', onWindowPointerCancel)
    activeWindowDragCleanupRef.current = cleanupListeners
  }

  function commitTileDimensions(nextWStr: string, nextHStr: string) {
    const parsedW = evaluateNumericDraft(nextWStr, { min: 1, max: 256, integer: true })
    const parsedH = evaluateNumericDraft(nextHStr, { min: 1, max: 256, integer: true })
    if (!parsedW.ok || !parsedH.ok) {
      const failed = !parsedW.ok ? parsedW : parsedH
      setDimError(failed.ok ? t('tileset.err.enterNumber') : failed.message)
      setDimWidthDraft(String(config.tileWidth))
      setDimHeightDraft(String(config.tileHeight))
      return
    }
    setDimError(null)
    setDimWidthDraft(String(parsedW.value))
    setDimHeightDraft(String(parsedH.value))
    if (parsedW.value !== config.tileWidth || parsedH.value !== config.tileHeight) {
      onUpdateConfig({ ...config, tileWidth: parsedW.value, tileHeight: parsedH.value })
    }
  }

  function commitTilesetName() {
    const cleaned = sanitizeTilesetName(nameDraft, tilesetName)
    setNameDraft(cleaned)
    setRenaming(false)
    if (cleaned !== tilesetName) {
      onRenameTileset?.(cleaned)
    }
  }

  return (
    <section
      className="tileset-window bevel-panel"
      data-testid="tileset-panel"
      aria-label={t('tileset.inspectorAria')}
      style={
        position !== null
          ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto' }
          : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return
          if (event.target instanceof Element && event.target.closest('button, input, select, a') !== null) {
            return
          }
          const panel = event.currentTarget.closest('.tileset-window')
          const rect = panel?.getBoundingClientRect()
          const origX = position?.x ?? rect?.left ?? Math.max(8, window.innerWidth - 260)
          const origY = position?.y ?? rect?.top ?? 58
          dragRef.current = { startX: event.clientX, startY: event.clientY, origX, origY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current
          if (drag === null) return
          const panel = event.currentTarget.closest('.tileset-window')
          const rect = panel?.getBoundingClientRect()
          const panelW = rect?.width ?? 236
          const panelH = rect?.height ?? 280
          setPosition({
            x: Math.max(8, Math.min(Math.max(8, window.innerWidth - panelW - 8), drag.origX + event.clientX - drag.startX)),
            y: Math.max(48, Math.min(Math.max(48, window.innerHeight - panelH - 30), drag.origY + event.clientY - drag.startY)),
          })
        }}
        onPointerUp={(event) => {
          dragRef.current = null
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
      >
        <Icon name="grip" />
        <Icon name="tiles" />
        <span>{t('tileset.title', { w: config.tileWidth, h: config.tileHeight })}</span>
        <span className="panel-subcount tabular">{tiles.length}</span>
        <button type="button" className="mini-button" title={t('tileset.extra.hidePanelAria')} aria-label={t('tileset.extra.hidePanelAria')} onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>

      <div className="tileset-name-bar">
        {renaming ? (
          <form
            className="tileset-name-form"
            onSubmit={(e) => {
              e.preventDefault()
              commitTilesetName()
            }}
          >
            <input
              ref={nameInputRef}
              type="text"
              className="tileset-name-input"
              data-testid="tileset-name-input"
              aria-label={t('tileset.nameAria')}
              maxLength={64}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitTilesetName}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setNameDraft(tilesetName)
                  setRenaming(false)
                }
              }}
            />
            <button
              type="submit"
              className="mini-button active"
              data-testid="tileset-name-confirm"
              aria-label={t('tileset.confirmNameAria')}
              onMouseDown={(e) => e.preventDefault()}
            >
              <Icon name="check" />
            </button>
          </form>
        ) : (
          <>
            <span
              className="tileset-name-label"
              data-testid="tileset-name"
              title={tilesetName}
              onDoubleClick={() => {
                if (onRenameTileset) {
                  setNameDraft(tilesetName)
                  setRenaming(true)
                }
              }}
            >
              {tilesetName}
            </span>
            {onRenameTileset ? (
              <button
                type="button"
                className="mini-button"
                data-testid="tileset-rename-btn"
                aria-label={t('tileset.renameBtn')}
                title={t('tileset.renameBtn')}
                onClick={() => {
                  setNameDraft(tilesetName)
                  setRenaming(true)
                }}
              >
                <Icon name="edit" />
              </button>
            ) : null}
            {onMergeTileset ? (
              <button
                type="button"
                className="mini-button"
                data-testid="tileset-merge-btn"
                aria-label={t('tileset.mergeBtn')}
                title={t('tileset.mergeBtnTitle')}
                onClick={() => {
                  setSelectedMergeKey(null)
                  setMergeSkipDuplicates(true)
                  setMergeSkipEmpty(true)
                  setMergeModalOpen(true)
                }}
              >
                <Icon name="merge" />
              </button>
            ) : null}
          </>
        )}
      </div>

      <div className="tileset-toolbar">
        {(
          [
            ['pixel', 'tileset.tool.editPixels', 'brush'],
            ['tile-brush', 'tileset.tool.brush', 'tiles'],
            ['tile-eraser', 'tileset.tool.eraser', 'eraser'],
            ['tile-eyedropper', 'tileset.tool.pick', 'eyedropper'],
            ['tile-bucket', 'tileset.tool.bucket', 'fill'],
          ] as const
        ).map(([mode, titleKey, icon]) => (
          <button
            key={mode}
            type="button"
            className={`mini-button ${tileToolMode === mode ? 'active' : ''}`}
            data-testid={`tileset-tool-${mode}`}
            title={t(titleKey)}
            aria-label={t(titleKey)}
            onClick={() => onSelectTileTool(mode)}
          >
            <Icon name={icon} />
          </button>
        ))}
        {onSelectTiles ? (
          <button
            type="button"
            data-testid="tileset-multi-pick"
            aria-pressed={multiPick}
            className={`mini-toggle ${multiPick ? 'active' : ''}`}
            title={t('tileset.multiTitle')}
            onClick={() => setMultiPick((v) => !v)}
          >
            {selectedIdSet.size > 1 ? t('tileset.multiCount', { count: selectedIdSet.size }) : t('tileset.multi')}
          </button>
        ) : null}
      </div>

      {onChangePlacementMode ? (
        <div className="tileset-placement-row" role="group" aria-label={t('tileset.placeModeAria')}>
          {(
            [
              ['single', t('tileset.place.single')],
              ['random', t('tileset.place.random')],
              ['order', t('tileset.place.order')],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={placementMode === mode}
              className={`mini-toggle ${placementMode === mode ? 'active' : ''}`}
              data-testid={`tile-place-${mode}`}
              onClick={() => onChangePlacementMode(mode)}
            >
              {label}
            </button>
          ))}
          {(onReorderTilesBySlots || onReorderTile) && activeTile ? (
            <div className="head-actions">
              <button
                type="button"
                className="mini-button"
                title={t('tileset.moveEarlier')}
                aria-label={t('tileset.moveEarlier')}
                disabled={onReorderTilesBySlots ? activeSlotIdx <= 0 : activeIdx <= 0}
                onClick={() => {
                  if (onReorderTilesBySlots && activeSlotIdx > 0) {
                    onReorderTilesBySlots(activeSlotIdx, activeSlotIdx - 1, reorderMode, selectedTileIds)
                  } else {
                    onReorderTile?.(activeTile.id, -1)
                  }
                }}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                className="mini-button"
                title={t('tileset.moveLater')}
                aria-label={t('tileset.moveLater')}
                disabled={
                  onReorderTilesBySlots
                    ? activeSlotIdx < 0 || activeSlotIdx >= gridCells.length - 1
                    : activeIdx < 0 || activeIdx >= tiles.length - 1
                }
                onClick={() => {
                  if (onReorderTilesBySlots && activeSlotIdx >= 0 && activeSlotIdx < gridCells.length - 1) {
                    onReorderTilesBySlots(activeSlotIdx, activeSlotIdx + 1, reorderMode, selectedTileIds)
                  } else {
                    onReorderTile?.(activeTile.id, 1)
                  }
                }}
              >
                <Icon name="right" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {(onChangeArrangement || onChangeTilesPerRow) ? (
        <div className="tileset-org-row">
          {onChangeArrangement ? (
            <div className="tileset-arrangement-group" role="group" aria-label={t('tileset.orgAria')}>
              {(
                [
                  ['packed', t('tileset.org.packed')],
                  ['anywhere', t('tileset.org.anywhere')],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={arrangement === mode}
                  className={`mini-toggle ${arrangement === mode ? 'active' : ''}`}
                  data-testid={`tileset-arrangement-${mode}`}
                  onClick={() => onChangeArrangement(mode)}
                >
                  {label}
                </button>
              ))}
              {arrangement === 'anywhere' && onInsertGap ? (
                <button
                  type="button"
                  className="mini-toggle"
                  data-testid="tileset-add-gap"
                  title={t('tileset.addGapTitle')}
                  onClick={() => {
                    const activeSlot = activeTile
                      ? gridCells.findIndex(
                          (cell) => cell.kind === 'tile' && cell.tile.id === activeTile.id,
                        )
                      : -1
                    onInsertGap(activeSlot >= 0 ? activeSlot + 1 : undefined)
                  }}
                >
                  {t('tileset.addGap')}
                </button>
              ) : null}
            </div>
          ) : null}
          {onChangeTilesPerRow ? (
            <label className="tileset-cols-field" title={t('tileset.colsTitle')}>
              <span>{t('tileset.cols')}</span>
              <NumericInput
                min={MIN_TILESET_COLUMNS}
                max={MAX_TILESET_COLUMNS}
                commitOnValidChange
                data-testid="tileset-tiles-per-row"
                aria-label={t('tileset.colsTitle')}
                value={resolvedCols}
                onCommit={(columns) => onChangeTilesPerRow?.(columns)}
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {onReorderTilesBySlots ? (
        <div className="tileset-reorder-row">
          <span className="tileset-reorder-label">{t('tileset.reorder')}</span>
          <div className="tileset-reorder-group" role="group" aria-label={t('tileset.reorderAria')}>
            {(
              [
                ['move', t('tileset.reorder.move')],
                ['swap', t('tileset.reorder.swap')],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={reorderMode === mode}
                className={`mini-toggle ${reorderMode === mode ? 'active' : ''}`}
                data-testid={`tileset-reorder-${mode}`}
                title={
                  mode === 'move'
                    ? t('tileset.reorder.moveTitle')
                    : t('tileset.reorder.swapTitle')
                }
                onClick={() => setReorderMode(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div
        ref={gridRef}
        className={`tileset-grid ${tileDragState !== null ? 'reordering' : ''}`}
        data-testid="tileset-grid"
        data-arrangement={arrangement}
        data-columns={resolvedCols}
        data-reordering={tileDragState !== null ? 'true' : 'false'}
        data-reorder-mode={reorderMode}
        style={{ gridTemplateColumns: `repeat(${resolvedCols}, minmax(0, 1fr))` }}
      >
        {gridCells.length === 0 ? (
          <p className="panel-note">{t('tileset.emptyNote')}</p>
        ) : (
          gridCells.map((cell) => {
            const openSlotMenu = (
              anchor: ContextMenuAnchor,
              returnFocusTo: HTMLElement | null,
              tileForSlot: ExtractedTile | null,
              displayIdxForSlot: number,
            ) => {
              const displayLabel = tileForSlot
                ? `#${formatDisplayIndex(displayIdxForSlot, indicesStartAtZero)}`
                : t('tileset.gapTitle')
              setContextMenu(
                buildClassicTilesetSlotContextMenu({
                  locale,
                  anchor,
                  slotIndex: cell.slotIndex + 1,
                  tileLabel: displayLabel,
                  isBlankSlot: cell.kind === 'gap',
                  canModifyLayer,
                  returnFocusTo,
                  actions: {
                    onSelectTile: () => {
                      if (tileForSlot) {
                        onSelectTiles?.([tileForSlot.id])
                        onSelectTile(tileForSlot)
                      }
                    },
                    onInsertGapAfter: () => onInsertGap?.(cell.slotIndex + 1),
                    onRemoveBlankSlot: () => onRemoveGap?.(cell.slotIndex),
                  },
                }),
              )
            }
            if (cell.kind === 'gap') {
              const isGapDropTarget =
                tileDragState !== null &&
                tileDragState.hoverSlot === cell.slotIndex &&
                tileDragState.startSlot !== cell.slotIndex
              const longPressGap = bindTouchLongPress((x, y, target) =>
                openSlotMenu({ clientX: x, clientY: y }, target, null, cell.slotIndex),
              )
              return (
                <button
                  key={`gap-${cell.slotIndex}`}
                  type="button"
                  className={`tile-gap-slot ${isGapDropTarget ? `tile-drop-target tile-drop-${reorderMode}` : ''}`}
                  data-testid={`tileset-gap-${cell.slotIndex}`}
                  data-tileset-slot={cell.slotIndex}
                  data-drop-target={isGapDropTarget ? 'true' : undefined}
                  title={t('tileset.gapTitle')}
                  aria-label={t('tileset.gapRemoveAria', { slot: cell.slotIndex + 1 })}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    openSlotMenu({ clientX: e.clientX, clientY: e.clientY }, e.currentTarget, null, cell.slotIndex)
                  }}
                  onKeyDown={(e) => {
                    if (!isContextMenuKeyEvent(e)) return
                    e.preventDefault()
                    e.stopPropagation()
                    openSlotMenu(getKeyboardContextAnchor(e.currentTarget), e.currentTarget, null, cell.slotIndex)
                  }}
                  onPointerDown={longPressGap.onPointerDown}
                  onPointerMove={longPressGap.onPointerMove}
                  onPointerUp={longPressGap.onPointerUp}
                  onPointerCancel={longPressGap.onPointerCancel}
                  onClick={() => {
                    if (consumeSuppressedClick()) return
                    onRemoveGap?.(cell.slotIndex)
                  }}
                >
                  ×
                </button>
              )
            }
            const tile = cell.tile
            const tIdx = cell.tileIndex
            const isSelected =
              selectedIdSet.size > 0
                ? selectedIdSet.has(tile.id)
                : tile.signature === activeSig
            const selOrder = selectedIdSet.size > 1 ? selectedTileIds.indexOf(tile.id) : -1
            const isDraggingSource =
              tileDragState !== null &&
              (tileDragState.startSlot === cell.slotIndex ||
                (reorderMode === 'move' &&
                  selectedIdSet.size > 1 &&
                  selectedIdSet.has(tileDragState.draggingTileId) &&
                  selectedIdSet.has(tile.id)))
            const isDropTarget =
              tileDragState !== null &&
              tileDragState.hoverSlot === cell.slotIndex &&
              !isDraggingSource
            const displayIdx = formatDisplayIndex(tIdx, indicesStartAtZero)
            const longPressTile = bindTouchLongPress((x, y, target) =>
              openSlotMenu({ clientX: x, clientY: y }, target, tile, tIdx),
            )
            return (
              <button
                key={tile.id}
                type="button"
                data-testid={`tileset-tile-${tIdx}`}
                data-tileset-slot={cell.slotIndex}
                data-selected={isSelected ? 'true' : 'false'}
                data-drop-target={isDropTarget ? 'true' : undefined}
                className={`tile-swatch ${isSelected ? 'active' : ''} ${isDraggingSource ? 'tile-dragging' : ''} ${isDropTarget ? `tile-drop-target tile-drop-${reorderMode}` : ''}`}
                title={
                  selOrder >= 0
                    ? t('tileset.tileSelectedTitle', {
                        idx: displayIdx,
                        gx: tile.firstGridX,
                        gy: tile.firstGridY,
                        sel: selOrder + 1,
                      })
                    : t('tileset.tileTitle', {
                        idx: displayIdx,
                        gx: tile.firstGridX,
                        gy: tile.firstGridY,
                      })
                }
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  openSlotMenu({ clientX: e.clientX, clientY: e.clientY }, e.currentTarget, tile, tIdx)
                }}
                onKeyDown={(e) => {
                  if (!isContextMenuKeyEvent(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openSlotMenu(getKeyboardContextAnchor(e.currentTarget), e.currentTarget, tile, tIdx)
                }}
                onPointerDown={(e) => {
                  longPressTile.onPointerDown(e)
                  handleTilePointerDown(e, cell.slotIndex, tile.id)
                }}
                onPointerMove={longPressTile.onPointerMove}
                onPointerUp={longPressTile.onPointerUp}
                onPointerCancel={longPressTile.onPointerCancel}
                onClick={(e) => {
                  if (consumeSuppressedClick()) return
                  if (suppressTileClickRef.current) {
                    suppressTileClickRef.current = false
                    return
                  }
                  if (onSelectTiles && (multiPick || e.shiftKey || e.metaKey || e.ctrlKey)) {
                    const validIds = new Set(tiles.map((t) => t.id))
                    const rawBaseIds =
                      selectedTileIds.length > 0
                        ? selectedTileIds.filter((id) => validIds.has(id))
                        : activeTile !== null && validIds.has(activeTile.id)
                          ? [activeTile.id]
                          : []
                    const baseSet = new Set(rawBaseIds)
                    const next = baseSet.has(tile.id)
                      ? rawBaseIds.filter((id) => id !== tile.id)
                      : [...rawBaseIds, tile.id]
                    const finalIds = next.length > 0 ? next : [tile.id]
                    onSelectTiles(finalIds)
                    if (finalIds.length > 1 && placementMode === 'single') {
                      onChangePlacementMode?.('order')
                    }
                    if (!finalIds.includes(activeTile?.id ?? '')) {
                      const fallbackTile = tiles.find((t) => t.id === finalIds[0]) ?? tile
                      onSelectTile(fallbackTile)
                    } else if (activeTile === null) {
                      onSelectTile(tile)
                    }
                  } else {
                    onSelectTiles?.([tile.id])
                    onSelectTile(tile)
                  }
                }}
              >
                <TilePreviewThumb tile={tile} paletteColors={document.palette.colors} />
                <span className="tile-index-badge tabular">
                  {selOrder >= 0
                    ? `${selOrder + 1}`
                    : `#${displayIdx}`}
                </span>
              </button>
            )
          })
        )}
      </div>

      <div className="tileset-options">
        <div className="tileset-size-row">
          <span>{t('tileset.grid')}</span>
          <input
            className="numeric-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={t('tileset.widthAria')}
            title={dimError ?? undefined}
            aria-invalid={dimError !== null || undefined}
            value={dimWidthDraft}
            onChange={(e) => {
              setDimWidthDraft(e.target.value)
              setDimError(null)
            }}
            onBlur={() => commitTileDimensions(dimWidthDraft, dimHeightDraft)}
            onWheel={(e) => {
              if (window.document.activeElement !== e.currentTarget || e.deltaY === 0) return
              e.preventDefault()
              e.stopPropagation()
              const parsed = evaluateNumericDraft(dimWidthDraft, { min: 1, max: 256, integer: true })
              const base = parsed.ok ? parsed.value : config.tileWidth
              const next = computeSteppedNumericValue(base, e.deltaY < 0 ? 1 : -1, {
                min: 1,
                max: 256,
                step: 1,
                integer: true,
                shiftKey: e.shiftKey,
                altKey: e.altKey,
              })
              const nextStr = String(next)
              setDimWidthDraft(nextStr)
              commitTileDimensions(nextStr, dimHeightDraft)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                e.stopPropagation()
                const parsed = evaluateNumericDraft(dimWidthDraft, { min: 1, max: 256, integer: true })
                const base = parsed.ok ? parsed.value : config.tileWidth
                const next = computeSteppedNumericValue(base, e.key === 'ArrowUp' ? 1 : -1, {
                  min: 1,
                  max: 256,
                  step: 1,
                  integer: true,
                  shiftKey: e.shiftKey,
                  altKey: e.altKey,
                })
                const nextStr = String(next)
                setDimWidthDraft(nextStr)
                commitTileDimensions(nextStr, dimHeightDraft)
                return
              }
              if (e.key === 'Enter') {
                commitTileDimensions(dimWidthDraft, dimHeightDraft)
                return
              }
              if (e.key === 'Escape' && (dimWidthDraft !== String(config.tileWidth) || dimError !== null)) {
                e.preventDefault()
                e.stopPropagation()
                setDimWidthDraft(String(config.tileWidth))
                setDimHeightDraft(String(config.tileHeight))
                setDimError(null)
              }
            }}
          />
          <span className="tileset-size-sep">×</span>
          <input
            className="numeric-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={t('tileset.heightAria')}
            title={dimError ?? undefined}
            aria-invalid={dimError !== null || undefined}
            value={dimHeightDraft}
            onChange={(e) => {
              setDimHeightDraft(e.target.value)
              setDimError(null)
            }}
            onBlur={() => commitTileDimensions(dimWidthDraft, dimHeightDraft)}
            onWheel={(e) => {
              if (window.document.activeElement !== e.currentTarget || e.deltaY === 0) return
              e.preventDefault()
              e.stopPropagation()
              const parsed = evaluateNumericDraft(dimHeightDraft, { min: 1, max: 256, integer: true })
              const base = parsed.ok ? parsed.value : config.tileHeight
              const next = computeSteppedNumericValue(base, e.deltaY < 0 ? 1 : -1, {
                min: 1,
                max: 256,
                step: 1,
                integer: true,
                shiftKey: e.shiftKey,
                altKey: e.altKey,
              })
              const nextStr = String(next)
              setDimHeightDraft(nextStr)
              commitTileDimensions(dimWidthDraft, nextStr)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                e.stopPropagation()
                const parsed = evaluateNumericDraft(dimHeightDraft, { min: 1, max: 256, integer: true })
                const base = parsed.ok ? parsed.value : config.tileHeight
                const next = computeSteppedNumericValue(base, e.key === 'ArrowUp' ? 1 : -1, {
                  min: 1,
                  max: 256,
                  step: 1,
                  integer: true,
                  shiftKey: e.shiftKey,
                  altKey: e.altKey,
                })
                const nextStr = String(next)
                setDimHeightDraft(nextStr)
                commitTileDimensions(dimWidthDraft, nextStr)
                return
              }
              if (e.key === 'Enter') {
                commitTileDimensions(dimWidthDraft, dimHeightDraft)
                return
              }
              if (e.key === 'Escape' && (dimHeightDraft !== String(config.tileHeight) || dimError !== null)) {
                e.preventDefault()
                e.stopPropagation()
                setDimWidthDraft(String(config.tileWidth))
                setDimHeightDraft(String(config.tileHeight))
                setDimError(null)
              }
            }}
          />
          <div className="tileset-size-presets">
            {[8, 16, 24, 32, 48, 64].map((sz) => (
              <button
                key={sz}
                type="button"
                className={config.tileWidth === sz && config.tileHeight === sz ? 'active' : ''}
                title={t('tileset.presetTitle', { size: sz })}
                onClick={() => onUpdateConfig({ ...config, tileWidth: sz, tileHeight: sz })}
              >
                {sz}
              </button>
            ))}
          </div>
          {dimError !== null ? <span className="panel-note">{dimError}</span> : null}
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={autoNewTiles}
            onChange={(e) => onToggleAutoNewTiles(e.target.checked)}
          />
          <span>{t('tileset.autoDetect')}</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={config.syncMatchingTiles}
            onChange={(e) =>
              onUpdateConfig({ ...config, syncMatchingTiles: e.target.checked })
            }
          />
          <span>{t('tileset.syncInstances')}</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={config.wrapEdges}
            onChange={(e) =>
              onUpdateConfig({ ...config, wrapEdges: e.target.checked })
            }
          />
          <span>{t('tileset.wrapEdges')}</span>
        </label>
      </div>

      <div className="tileset-actions">
        <button type="button" data-testid="tileset-add-empty" onClick={onAddEmptyTile}>
          {t('tileset.addEmpty')}
        </button>
        <button
          type="button"
          data-testid="tileset-duplicate"
          disabled={activeTile === null}
          onClick={onDuplicateActiveTile}
        >
          {t('tileset.duplicate')}
        </button>
        <button type="button" data-testid="tileset-dedupe" onClick={onRemoveDuplicateTiles}>
          {t('tileset.dedupe')}
        </button>
        <button type="button" data-testid="tileset-clean-empty" onClick={onRemoveEmptyTiles}>
          {t('tileset.cleanEmpty')}
        </button>
        {onImportTileset ? (
          <>
            <input
              ref={importInputRef}
              type="file"
              multiple
              accept=".pxts,.zip,.png,image/*"
              className="hidden-input"
              data-testid="tileset-import-input"
              aria-label={t('tileset.importModal.aria')}
              onChange={(e) => {
                const fileList = e.target.files ? Array.from(e.target.files) : []
                e.target.value = ''
                if (fileList.length === 0) return

                void (async () => {
                  try {
                    if (fileList.length === 1 && /\.pxts$/i.test(fileList[0]!.name)) {
                      const file = fileList[0]!
                      const bytes = new Uint8Array(await file.arrayBuffer())
                      const decoded = decodeTilesetPxtsBytes(bytes)
                      const matchesSize =
                        decoded.tileWidth === config.tileWidth &&
                        decoded.tileHeight === config.tileHeight
                      if (tiles.length === 0 || matchesSize) {
                        onImportTileset({
                          kind: 'pxts',
                          fileName: file.name,
                          bytes,
                          replaceExisting: tiles.length === 0,
                          skipDuplicates: true,
                        })
                      } else {
                        setImportReplaceExisting(true)
                        setImportSkipDuplicates(false)
                        setPendingImport({
                          kind: 'pxts-conflict',
                          fileName: file.name,
                          bytes,
                          tilesetName: decoded.name,
                          tileWidth: decoded.tileWidth,
                          tileHeight: decoded.tileHeight,
                          tileCount: decoded.tiles.length,
                        })
                      }
                      return
                    }

                    if (fileList.length === 1 && /\.zip$/i.test(fileList[0]!.name)) {
                      const file = fileList[0]!
                      const zipBytes = new Uint8Array(await file.arrayBuffer())
                      const pngEntries = decodeZipArchive(zipBytes)
                        .filter(
                          (entry) =>
                            !entry.name.startsWith('__MACOSX/') &&
                            !entry.name.split('/').pop()?.startsWith('._') &&
                            /\.png$/i.test(entry.name),
                        )
                        .sort((a, b) =>
                          a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
                        )
                      if (pngEntries.length === 0) {
                        onNotify?.(t('tileset.err.noPngInZip'))
                        return
                      }
                      const decodedEntries: IndividualTileImageInput[] = pngEntries.map((entry) => {
                        const img = decodePngRgbaBytes(entry.data)
                        return {
                          name: entry.name,
                          width: img.width,
                          height: img.height,
                          rgba: img.pixels,
                        }
                      })
                      setImportSkipEmpty(true)
                      setImportSkipDuplicates(true)
                      setImportReplaceExisting(tiles.length === 0)
                      setPendingImport({
                        kind: 'individual',
                        fileName: file.name,
                        entries: decodedEntries,
                      })
                      return
                    }

                    if (fileList.length > 1) {
                      const sortedAll = [...fileList].sort((a, b) =>
                        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
                      )
                      const pxtsFiles = sortedAll.filter((f) => /\.pxts$/i.test(f.name))
                      if (pxtsFiles.length > 0 && pxtsFiles.length === sortedAll.length) {
                        const batchFiles = await Promise.all(
                          pxtsFiles.map(async (f) => ({
                            fileName: f.name,
                            bytes: new Uint8Array(await f.arrayBuffer()),
                          })),
                        )
                        const decodedList = batchFiles.map((f) => ({
                          fileName: f.fileName,
                          decoded: decodeTilesetPxtsBytes(f.bytes),
                        }))
                        const baseTw = tiles.length === 0 ? decodedList[0]!.decoded.tileWidth : config.tileWidth
                        const baseTh = tiles.length === 0 ? decodedList[0]!.decoded.tileHeight : config.tileHeight
                        const mismatch = decodedList.find(
                          (item) => item.decoded.tileWidth !== baseTw || item.decoded.tileHeight !== baseTh,
                        )
                        if (mismatch) {
                          onNotify?.(
                            `Tileset size (${mismatch.decoded.tileWidth}×${mismatch.decoded.tileHeight}) in "${mismatch.fileName}" does not match ${baseTw}×${baseTh}`,
                          )
                          return
                        }
                        onImportTileset({
                          kind: 'pxts-batch',
                          files: batchFiles,
                          replaceExisting: tiles.length === 0,
                          skipDuplicates: true,
                        })
                        return
                      }

                      const decodedEntries: IndividualTileImageInput[] = []
                      for (const f of sortedAll) {
                        if (/\.pxts$/i.test(f.name)) continue
                        if (/\.zip$/i.test(f.name)) {
                          const zipBytes = new Uint8Array(await f.arrayBuffer())
                          const pngEntries = decodeZipArchive(zipBytes)
                            .filter(
                              (entry) =>
                                !entry.name.startsWith('__MACOSX/') &&
                                !entry.name.split('/').pop()?.startsWith('._') &&
                                /\.png$/i.test(entry.name),
                            )
                            .sort((a, b) =>
                              a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
                            )
                          for (const entry of pngEntries) {
                            const img = decodePngRgbaBytes(entry.data)
                            decodedEntries.push({
                              name: entry.name,
                              width: img.width,
                              height: img.height,
                              rgba: img.pixels,
                            })
                          }
                          continue
                        }
                        const img = await decodeImageFileToRgba(f)
                        decodedEntries.push({
                          name: f.name,
                          width: img.width,
                          height: img.height,
                          rgba: img.pixels,
                        })
                      }
                      if (decodedEntries.length === 0) {
                        onNotify?.(t('tileset.err.noImages'))
                        return
                      }
                      setImportSkipEmpty(true)
                      setImportSkipDuplicates(true)
                      setImportReplaceExisting(tiles.length === 0)
                      setPendingImport({
                        kind: 'individual',
                        fileName:
                          t('tileset.importModal.batchSummary', {
                            count: decodedEntries.length,
                            dims: `${decodedEntries[0]?.width ?? config.tileWidth}×${decodedEntries[0]?.height ?? config.tileHeight}`,
                            nonEmpty: decodedEntries.length,
                          }).split(' · ')[0] ?? `${decodedEntries.length}`,
                        entries: decodedEntries,
                      })
                      return
                    }

                    const singleFile = fileList[0]!
                    const decoded = await decodeImageFileToRgba(singleFile)
                    setImportOffsetX(0)
                    setImportOffsetY(0)
                    setImportTileWidth(config.tileWidth)
                    setImportTileHeight(config.tileHeight)
                    setImportPadX(0)
                    setImportPadY(0)
                    setImportSkipEmpty(true)
                    setImportSkipDuplicates(true)
                    setImportReplaceExisting(tiles.length === 0)
                    setPendingImport({
                      kind: 'sheet',
                      fileName: singleFile.name,
                      rgba: decoded.pixels,
                      imageWidth: decoded.width,
                      imageHeight: decoded.height,
                    })
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : t('tileset.err.readFailed')
                    onNotify?.(msg)
                  }
                })()
              }}
            />
            <button
              type="button"
              data-testid="tileset-import"
              title={t('tileset.importBtnTitle')}
              onClick={() => importInputRef.current?.click()}
            >
              {t('tileset.importBtn')}
            </button>
          </>
        ) : null}
        <button
          type="button"
          className="accent"
          data-testid="tileset-export-btn"
          onClick={() => setExportModalOpen(true)}
        >
          {t('tileset.exportBtn')}
        </button>
      </div>

      {exportModalOpen && typeof window !== 'undefined'
        ? createPortal(
            <div
              className="gallery-backdrop"
              data-testid="tileset-export-modal"
              onClick={() => setExportModalOpen(false)}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div
                className="export-dialog tileset-export-dialog bevel-panel"
                role="dialog"
                aria-modal="true"
                aria-label={t('tileset.exportModal.aria')}
                onClick={(e) => e.stopPropagation()}
              >
                <header className="dock-head">
                  <Icon name="export" />
                  <span>{t('tileset.exportModal.title', { name: tilesetName })}</span>
                  <button
                    type="button"
                    className="mini-button"
                    aria-label={t('tileset.exportModal.close')}
                    onClick={() => setExportModalOpen(false)}
                  >
                    <Icon name="close" />
                  </button>
                </header>

                <div className="export-body">
                  <div className="settings-group">
                    <label className="select-row">
                      <span>{t('tileset.exportModal.fileType')}</span>
                      <select
                        data-testid="tileset-export-format"
                        aria-label={t('tileset.exportModal.fileType')}
                        value={exportFormat}
                        onChange={(e) => setExportFormat(e.target.value as TilesetExportFormat)}
                      >
                        <option value="png">{t('tileset.exportModal.typePng')}</option>
                        <option value="pxts">{t('tileset.exportModal.typePxts')}</option>
                      </select>
                    </label>

                    {exportFormat === 'png' ? (
                      <>
                        <label className="check-row">
                          <input
                            type="checkbox"
                            data-testid="tileset-export-individual"
                            checked={exportIndividualPngs}
                            onChange={(e) => setExportIndividualPngs(e.target.checked)}
                          />
                          <span>{t('tileset.exportModal.individualPngs')}</span>
                        </label>

                        <div className="tileset-export-stepper-row">
                          <span>{t('tileset.exportModal.sizeMultiplier')}</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.exportModal.decScale')}
                              onClick={() => setExportScale((s) => clampTilesetExportScale(s - 1))}
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-export-scale"
                              aria-label={t('tileset.exportModal.sizeMultiplier')}
                              min={1}
                              max={16}
                              value={exportScale}
                              onCommit={setExportScale}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.exportModal.incScale')}
                              onClick={() => setExportScale((s) => clampTilesetExportScale(s + 1))}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {!exportIndividualPngs ? (
                          <>
                            <div className="tileset-export-stepper-row">
                              <span>{t('tileset.exportModal.borderPadding')}</span>
                              <div className="tileset-export-stepper">
                                <button
                                  type="button"
                                  aria-label={t('tileset.exportModal.decBorder')}
                                  onClick={() => setExportBorderPadding((p) => clampTilesetExportPadding(p - 1))}
                                >
                                  -
                                </button>
                                <NumericInput
                                  commitOnValidChange
                                  data-testid="tileset-export-border-padding"
                                  aria-label={t('tileset.exportModal.borderPadding')}
                                  min={0}
                                  max={64}
                                  value={exportBorderPadding}
                                  onCommit={setExportBorderPadding}
                                />
                                <button
                                  type="button"
                                  aria-label={t('tileset.exportModal.incBorder')}
                                  onClick={() => setExportBorderPadding((p) => clampTilesetExportPadding(p + 1))}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            <div className="tileset-export-stepper-row">
                              <span>{t('tileset.exportModal.innerPadding')}</span>
                              <div className="tileset-export-stepper">
                                <button
                                  type="button"
                                  aria-label={t('tileset.exportModal.decInner')}
                                  onClick={() => setExportInnerPadding((p) => clampTilesetExportPadding(p - 1))}
                                >
                                  -
                                </button>
                                <NumericInput
                                  commitOnValidChange
                                  data-testid="tileset-export-inner-padding"
                                  aria-label={t('tileset.exportModal.innerPadding')}
                                  min={0}
                                  max={64}
                                  value={exportInnerPadding}
                                  onCommit={setExportInnerPadding}
                                />
                                <button
                                  type="button"
                                  aria-label={t('tileset.exportModal.incInner')}
                                  onClick={() => setExportInnerPadding((p) => clampTilesetExportPadding(p + 1))}
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </>
                        ) : null}
                      </>
                    ) : null}

                    {(() => {
                      const scale = clampTilesetExportScale(exportScale)
                      const sheetDims = computeTilesetSheetDimensions(
                        tiles,
                        resolvedCols,
                        arrangement === 'anywhere' ? gridCells : undefined,
                        {
                          scale,
                          borderPadding: exportBorderPadding,
                          innerPadding: exportInnerPadding,
                        },
                      )
                      const summaryText =
                        tiles.length === 0
                          ? t('tileset.exportModal.emptySummary')
                          : exportFormat === 'pxts'
                            ? t('tileset.exportModal.pxtsSummary', {
                                count: tiles.length,
                                w: config.tileWidth,
                                h: config.tileHeight,
                                org: arrangement === 'anywhere' ? t('tileset.org.anywhere') : t('tileset.org.packed'),
                                cols: resolvedCols,
                              })
                            : exportIndividualPngs
                              ? t('tileset.exportModal.individualSummary', {
                                  count: tiles.length,
                                  w: config.tileWidth * scale,
                                  h: config.tileHeight * scale,
                                  scale,
                                })
                              : t('tileset.exportModal.sheetSummary', {
                                  w: sheetDims.width,
                                  h: sheetDims.height,
                                  cols: sheetDims.columns,
                                  rows: sheetDims.rows,
                                  count: tiles.length,
                                })
                      return (
                        <p className="panel-note tabular" data-testid="tileset-export-summary">
                          {summaryText}
                        </p>
                      )
                    })()}

                    <div className="tileset-export-actions">
                      <button
                        type="button"
                        data-testid="tileset-export-cancel"
                        onClick={() => setExportModalOpen(false)}
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        className="button button-accent"
                        data-testid="tileset-export-confirm"
                        disabled={tiles.length === 0}
                        onClick={() => {
                          onExportTileset({
                            format: exportFormat,
                            individualPngs: exportFormat === 'png' && exportIndividualPngs,
                            scale: clampTilesetExportScale(exportScale),
                            borderPadding: clampTilesetExportPadding(exportBorderPadding),
                            innerPadding: clampTilesetExportPadding(exportInnerPadding),
                            indicesStartAtZero,
                          })
                          setExportModalOpen(false)
                        }}
                      >
                        {t('tileset.exportModal.confirm')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            getStudioPortalTarget(),
          )
        : null}

      {pendingImport !== null && typeof window !== 'undefined'
        ? createPortal(
            <div
              className="gallery-backdrop"
              data-testid="tileset-import-modal"
              onClick={() => setPendingImport(null)}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div
                className="export-dialog tileset-import-dialog bevel-panel"
                role="dialog"
                aria-modal="true"
                aria-label={t('tileset.importModal.aria')}
                onClick={(e) => e.stopPropagation()}
              >
                <header className="dock-head">
                  <Icon name="tiles" />
                  <span>{t('tileset.importModal.title', { name: pendingImport.fileName })}</span>
                  <button
                    type="button"
                    className="mini-button"
                    aria-label={t('tileset.importModal.close')}
                    onClick={() => setPendingImport(null)}
                  >
                    <Icon name="close" />
                  </button>
                </header>

                <div className="export-body">
                  {pendingImport.kind === 'sheet' && sheetSlicePreview !== null ? (
                    <div className="settings-group">
                      <div className="tileset-import-preview-wrap">
                        <canvas
                          ref={importPreviewCanvasRef}
                          className="tileset-import-preview-canvas"
                          data-testid="tileset-import-preview"
                        />
                      </div>

                      <div className="tileset-import-grid-controls">
                        <label className="tileset-import-num-field">
                          <span>x</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.extra.decOffsetX')}
                              onClick={() => setImportOffsetX((v) => clampImportOffset(v - 1))}
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-import-offset-x"
                              aria-label={t('tileset.extra.offsetX')}
                              min={0}
                              max={4096}
                              value={importOffsetX}
                              onCommit={setImportOffsetX}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.extra.incOffsetX')}
                              onClick={() => setImportOffsetX((v) => clampImportOffset(v + 1))}
                            >
                              +
                            </button>
                          </div>
                        </label>

                        <label className="tileset-import-num-field">
                          <span>y</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.extra.decOffsetY')}
                              onClick={() => setImportOffsetY((v) => clampImportOffset(v - 1))}
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-import-offset-y"
                              aria-label={t('tileset.extra.offsetY')}
                              min={0}
                              max={4096}
                              value={importOffsetY}
                              onCommit={setImportOffsetY}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.extra.incOffsetY')}
                              onClick={() => setImportOffsetY((v) => clampImportOffset(v + 1))}
                            >
                              +
                            </button>
                          </div>
                        </label>

                        <label className="tileset-import-num-field">
                          <span>{t('tileset.importModal.width')}</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.width')}
                              onClick={() =>
                                setImportTileWidth((v) => clampImportTileDim(v - 1, config.tileWidth))
                              }
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-import-width"
                              aria-label={t('tileset.importModal.width')}
                              min={1}
                              max={256}
                              value={importTileWidth}
                              onCommit={setImportTileWidth}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.width')}
                              onClick={() =>
                                setImportTileWidth((v) => clampImportTileDim(v + 1, config.tileWidth))
                              }
                            >
                              +
                            </button>
                          </div>
                        </label>

                        <label className="tileset-import-num-field">
                          <span>{t('tileset.importModal.height')}</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.height')}
                              onClick={() =>
                                setImportTileHeight((v) => clampImportTileDim(v - 1, config.tileHeight))
                              }
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-import-height"
                              aria-label={t('tileset.importModal.height')}
                              min={1}
                              max={256}
                              value={importTileHeight}
                              onCommit={setImportTileHeight}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.height')}
                              onClick={() =>
                                setImportTileHeight((v) => clampImportTileDim(v + 1, config.tileHeight))
                              }
                            >
                              +
                            </button>
                          </div>
                        </label>

                        <label className="tileset-import-num-field">
                          <span>{t('tileset.importModal.horizPad')}</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.horizPad')}
                              onClick={() => setImportPadX((v) => clampImportOffset(v - 1))}
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-import-pad-x"
                              aria-label={t('tileset.importModal.horizPad')}
                              min={0}
                              max={256}
                              value={importPadX}
                              onCommit={setImportPadX}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.horizPad')}
                              onClick={() => setImportPadX((v) => clampImportOffset(v + 1))}
                            >
                              +
                            </button>
                          </div>
                        </label>

                        <label className="tileset-import-num-field">
                          <span>{t('tileset.importModal.vertPad')}</span>
                          <div className="tileset-export-stepper">
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.vertPad')}
                              onClick={() => setImportPadY((v) => clampImportOffset(v - 1))}
                            >
                              -
                            </button>
                            <NumericInput
                              commitOnValidChange
                              data-testid="tileset-import-pad-y"
                              aria-label={t('tileset.importModal.vertPad')}
                              min={0}
                              max={256}
                              value={importPadY}
                              onCommit={setImportPadY}
                            />
                            <button
                              type="button"
                              aria-label={t('tileset.importModal.vertPad')}
                              onClick={() => setImportPadY((v) => clampImportOffset(v + 1))}
                            >
                              +
                            </button>
                          </div>
                        </label>
                      </div>

                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid="tileset-import-skip-duplicates"
                          checked={importSkipDuplicates}
                          onChange={(e) => setImportSkipDuplicates(e.target.checked)}
                        />
                        <span>{t('tileset.importModal.skipDupes')}</span>
                      </label>

                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid="tileset-import-skip-empty"
                          checked={importSkipEmpty}
                          onChange={(e) => setImportSkipEmpty(e.target.checked)}
                        />
                        <span>{t('tileset.importModal.skipEmpty')}</span>
                      </label>

                      {tiles.length > 0 ? (
                        <label className="check-row">
                          <input
                            type="checkbox"
                            data-testid="tileset-import-replace"
                            checked={importReplaceExisting}
                            onChange={(e) => setImportReplaceExisting(e.target.checked)}
                          />
                          <span>{t('tileset.importModal.replaceExisting', { count: tiles.length })}</span>
                        </label>
                      ) : null}

                      {(() => {
                        const nonEmptyCount = sheetSlicePreview.cells.filter((c) => c.hasPixels).length
                        const candidateCount = importSkipEmpty ? nonEmptyCount : sheetSlicePreview.cells.length
                        return (
                          <p className="panel-note tabular" data-testid="tileset-import-summary">
                            {t('tileset.importModal.sheetSummary', {
                              cols: sheetSlicePreview.columns,
                              rows: sheetSlicePreview.rows,
                              nonEmpty: nonEmptyCount,
                              cells: sheetSlicePreview.cells.length,
                              w: sheetSlicePreview.tileWidth,
                              h: sheetSlicePreview.tileHeight,
                            })}
                            {candidateCount === 0 ? t('tileset.importModal.adjustBounds') : ''}
                          </p>
                        )
                      })()}

                      <div className="tileset-export-actions">
                        <button
                          type="button"
                          className="button"
                          data-testid="tileset-import-cancel"
                          onClick={() => setPendingImport(null)}
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          className="button button-accent"
                          data-testid="tileset-import-confirm"
                          disabled={
                            (importSkipEmpty
                              ? sheetSlicePreview.cells.filter((c) => c.hasPixels).length
                              : sheetSlicePreview.cells.length) === 0
                          }
                          onClick={() => {
                            onImportTileset?.({
                              kind: 'sheet',
                              fileName: pendingImport.fileName,
                              rgba: pendingImport.rgba,
                              imageWidth: pendingImport.imageWidth,
                              imageHeight: pendingImport.imageHeight,
                              options: {
                                offsetX: importOffsetX,
                                offsetY: importOffsetY,
                                tileWidth: importTileWidth,
                                tileHeight: importTileHeight,
                                horizontalPadding: importPadX,
                                verticalPadding: importPadY,
                                skipEmpty: importSkipEmpty,
                                skipDuplicates: importSkipDuplicates,
                                replaceExisting: importReplaceExisting,
                              },
                            })
                            setPendingImport(null)
                          }}
                        >
                          {t('tileset.importModal.confirm')}
                        </button>
                      </div>
                    </div>
                  ) : pendingImport.kind === 'individual' ? (
                    <div className="settings-group">
                      <div className="tileset-import-batch-thumbs" data-testid="tileset-import-batch-thumbs">
                        {pendingImport.entries.slice(0, 32).map((entry, idx) => (
                          <IndividualTilePreviewThumb key={`${entry.name}-${idx}`} entry={entry} />
                        ))}
                      </div>

                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid="tileset-import-skip-duplicates"
                          checked={importSkipDuplicates}
                          onChange={(e) => setImportSkipDuplicates(e.target.checked)}
                        />
                        <span>{t('tileset.importModal.skipDupes')}</span>
                      </label>

                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid="tileset-import-skip-empty"
                          checked={importSkipEmpty}
                          onChange={(e) => setImportSkipEmpty(e.target.checked)}
                        />
                        <span>{t('tileset.importModal.skipEmpty')}</span>
                      </label>

                      {tiles.length > 0 ? (
                        <label className="check-row">
                          <input
                            type="checkbox"
                            data-testid="tileset-import-replace"
                            checked={importReplaceExisting}
                            onChange={(e) => setImportReplaceExisting(e.target.checked)}
                          />
                          <span>{t('tileset.importModal.replaceExisting', { count: tiles.length })}</span>
                        </label>
                      ) : null}

                      {(() => {
                        const first = pendingImport.entries[0]
                        const nonEmpty = pendingImport.entries.filter((e) =>
                          bufferHasOpaqueOrTranslucentPixel(e.rgba),
                        ).length
                        return (
                          <p className="panel-note tabular" data-testid="tileset-import-summary">
                            {t('tileset.importModal.batchSummary', {
                              count: pendingImport.entries.length,
                              dims: first ? `${first.width}×${first.height}` : '0×0',
                              nonEmpty,
                            })}
                          </p>
                        )
                      })()}

                      <div className="tileset-export-actions">
                        <button
                          type="button"
                          className="button"
                          data-testid="tileset-import-cancel"
                          onClick={() => setPendingImport(null)}
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          className="button button-accent"
                          data-testid="tileset-import-confirm"
                          disabled={pendingImport.entries.length === 0}
                          onClick={() => {
                            onImportTileset?.({
                              kind: 'individual',
                              fileName: pendingImport.fileName,
                              entries: pendingImport.entries,
                              replaceExisting: importReplaceExisting,
                              skipDuplicates: importSkipDuplicates,
                              skipEmpty: importSkipEmpty,
                            })
                            setPendingImport(null)
                          }}
                        >
                          {t('tileset.importModal.confirm')}
                        </button>
                      </div>
                    </div>
                  ) : pendingImport.kind === 'pxts-conflict' ? (
                    <div className="settings-group">
                      <p className="panel-note tabular" data-testid="tileset-import-summary">
                        {t('tileset.importModal.conflictSummary', {
                          name: pendingImport.tilesetName,
                          w: pendingImport.tileWidth,
                          h: pendingImport.tileHeight,
                          count: pendingImport.tileCount,
                          curW: config.tileWidth,
                          curH: config.tileHeight,
                        })}
                      </p>
                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid="tileset-import-replace"
                          checked={importReplaceExisting}
                          onChange={(e) => setImportReplaceExisting(e.target.checked)}
                        />
                        <span>{t('tileset.importModal.conflictReplace')}</span>
                      </label>
                      <div className="tileset-export-actions">
                        <button
                          type="button"
                          className="button"
                          data-testid="tileset-import-cancel"
                          onClick={() => setPendingImport(null)}
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          className="button button-accent"
                          data-testid="tileset-import-confirm"
                          disabled={!importReplaceExisting}
                          onClick={() => {
                            onImportTileset?.({
                              kind: 'pxts',
                              fileName: pendingImport.fileName,
                              bytes: pendingImport.bytes,
                              replaceExisting: true,
                              skipDuplicates: false,
                            })
                            setPendingImport(null)
                          }}
                        >
                          {t('tileset.importModal.confirm')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>,
            getStudioPortalTarget(),
          )
        : null}

      {mergeModalOpen && typeof window !== 'undefined'
        ? createPortal(
            <div
              className="gallery-backdrop"
              data-testid="tileset-merge-modal"
              onClick={() => setMergeModalOpen(false)}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div
                className="export-dialog tileset-merge-dialog bevel-panel"
                role="dialog"
                aria-modal="true"
                aria-label={t('tileset.mergeModal.aria')}
                onClick={(e) => e.stopPropagation()}
              >
                <header className="dock-head">
                  <Icon name="tiles" />
                  <span>
                    {t('tileset.mergeModal.title', {
                      name: tilesetName,
                      w: config.tileWidth,
                      h: config.tileHeight,
                    })}
                  </span>
                  <button
                    type="button"
                    className="mini-button"
                    aria-label={t('tileset.mergeModal.close')}
                    onClick={() => setMergeModalOpen(false)}
                  >
                    <Icon name="close" />
                  </button>
                </header>

                <div className="export-body">
                  <div className="settings-group">
                    <div className="tileset-merge-list" data-testid="tileset-merge-list">
                      {mergeCandidates.length === 0 ? (
                        <p className="panel-note" data-testid="tileset-merge-empty">
                          {t('tileset.mergeModal.empty', {
                            w: config.tileWidth,
                            h: config.tileHeight,
                          })}
                        </p>
                      ) : (
                        mergeCandidates.map((cand, idx) => {
                          const isSelected = activeMergeCandidate?.key === cand.key
                          return (
                            <button
                              key={cand.key}
                              type="button"
                              className={`tileset-merge-item ${isSelected ? 'active' : ''}`}
                              data-testid={`tileset-merge-option-${idx}`}
                              data-compatible={String(cand.compatible)}
                              data-layer-name={cand.layerName}
                              disabled={!cand.compatible}
                              onClick={() => setSelectedMergeKey(cand.key)}
                            >
                              <div className="tileset-merge-item-main">
                                <span className="tileset-merge-item-name">{cand.tilesetName}</span>
                                <span className="tileset-merge-item-sub">
                                  {t('tileset.mergeModal.tileCountSub', {
                                    layer: cand.layerName,
                                    count: cand.tileCount,
                                  })}
                                </span>
                              </div>
                              <span
                                className={`tileset-merge-badge tabular ${cand.compatible ? 'compatible' : 'incompatible'}`}
                              >
                                {cand.compatible
                                  ? `${cand.tileWidth}×${cand.tileHeight}`
                                  : t('tileset.mergeModal.incompatible', {
                                      w: cand.tileWidth,
                                      h: cand.tileHeight,
                                    })}
                              </span>
                            </button>
                          )
                        })
                      )}
                    </div>

                    <label className="check-row">
                      <input
                        type="checkbox"
                        data-testid="tileset-merge-skip-duplicates"
                        checked={mergeSkipDuplicates}
                        onChange={(e) => setMergeSkipDuplicates(e.target.checked)}
                      />
                      <span>{t('tileset.importModal.skipDupes')}</span>
                    </label>

                    <label className="check-row">
                      <input
                        type="checkbox"
                        data-testid="tileset-merge-skip-empty"
                        checked={mergeSkipEmpty}
                        onChange={(e) => setMergeSkipEmpty(e.target.checked)}
                      />
                      <span>{t('tileset.importModal.skipEmpty')}</span>
                    </label>

                    <div className="tileset-merge-pxts-row">
                      <input
                        ref={mergePxtsInputRef}
                        type="file"
                        multiple
                        accept=".pxts"
                        className="hidden-input"
                        data-testid="tileset-merge-pxts-input"
                        aria-label={t('tileset.mergeModal.fromPxts')}
                        onChange={(e) => {
                          const files = e.target.files ? Array.from(e.target.files) : []
                          e.target.value = ''
                          if (files.length === 0) return
                          void (async () => {
                            try {
                              if (files.length === 1) {
                                const file = files[0]!
                                const bytes = new Uint8Array(await file.arrayBuffer())
                                onMergeTileset?.({
                                  kind: 'pxts',
                                  fileName: file.name,
                                  bytes,
                                  skipDuplicates: mergeSkipDuplicates,
                                  skipEmpty: mergeSkipEmpty,
                                })
                              } else {
                                const sortedFiles = [...files].sort((a, b) =>
                                  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
                                )
                                const loaded = await Promise.all(
                                  sortedFiles.map(async (file) => ({
                                    fileName: file.name,
                                    bytes: new Uint8Array(await file.arrayBuffer()),
                                  })),
                                )
                                onMergeTileset?.({
                                  kind: 'pxts-batch',
                                  files: loaded,
                                  skipDuplicates: mergeSkipDuplicates,
                                  skipEmpty: mergeSkipEmpty,
                                })
                              }
                              setMergeModalOpen(false)
                            } catch (err) {
                              onNotify?.(
                                err instanceof Error ? err.message : t('tileset.err.readPxtsFailed'),
                              )
                            }
                          })()
                        }}
                      />
                      <button
                        type="button"
                        className="button"
                        data-testid="tileset-merge-pxts-btn"
                        onClick={() => mergePxtsInputRef.current?.click()}
                      >
                        {t('tileset.mergeModal.fromPxts')}
                      </button>
                    </div>

                    <p className="panel-note tabular" data-testid="tileset-merge-summary">
                      {activeMergeCandidate !== null
                        ? t('tileset.mergeModal.summaryMatch', {
                            count: activeMergeCandidate.tileCount,
                            src: activeMergeCandidate.tilesetName,
                            w: activeMergeCandidate.tileWidth,
                            h: activeMergeCandidate.tileHeight,
                            dst: tilesetName,
                          })
                        : t('tileset.mergeModal.summaryHint', {
                            w: config.tileWidth,
                            h: config.tileHeight,
                          })}
                    </p>

                    <div className="tileset-export-actions">
                      <button
                        type="button"
                        className="button"
                        data-testid="tileset-merge-cancel"
                        onClick={() => setMergeModalOpen(false)}
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        className="button button-accent"
                        data-testid="tileset-merge-confirm"
                        disabled={activeMergeCandidate === null}
                        onClick={() => {
                          if (activeMergeCandidate === null) return
                          onMergeTileset?.({
                            kind: 'document',
                            ...(activeMergeCandidate.layerId !== null
                              ? { layerId: activeMergeCandidate.layerId }
                              : {}),
                            ...(activeMergeCandidate.tilesetId !== null
                              ? { tilesetId: activeMergeCandidate.tilesetId }
                              : {}),
                            skipDuplicates: mergeSkipDuplicates,
                            skipEmpty: mergeSkipEmpty,
                          })
                          setMergeModalOpen(false)
                        }}
                      >
                        {t('tileset.mergeModal.confirm')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            getStudioPortalTarget(),
          )
        : null}
      <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
    </section>
  )
}
