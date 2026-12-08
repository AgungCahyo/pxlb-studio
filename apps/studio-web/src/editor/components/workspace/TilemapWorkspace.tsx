import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  TILE_SIZE_PRESETS,
  addTilemapLayerInDocument,
  applyTilemapCellEditsInDocument,
  composeTileTransformState,
  duplicateTilemapLayerInDocument,
  ensureDocHasTilemap,
  getTilemapCellFromLayer,
  removeTilemapLayerInDocument,
  reorderTilemapLayerInDocument,
  resizeTilemapInDocument,
  setActiveTilemapLayerInDocument,
  setDocumentTilemap,
  updateTilemapLayerInDocument,
  type Id,
  type ProjectDocument,
  type TileRotation,
  type TilemapCell,
  type TilemapCellPlacement,
  type TilemapLayer,
  type TilemapProjectData,
  type TilesetAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { downloadBlob } from '../../export'
import { isEditableInputTag } from '../../hooks/useKeyboardShortcuts'
import {
  fitContentView,
  nextZoomStep,
  useContentZoomGestures,
  zoomContentTowardPointer,
} from '../../canvas/canvasZoom'
import { NumericInput } from '../../input/NumericInput'
import { InspectorSection, PropertySliderRow } from '../inspector/InspectorPrimitives'
import { CanvasZoomBar } from './CanvasZoomBar'
import { getTilesetDisplayDefinitions } from '../../tilemap/tileBitmapCache'
import {
  collectTilesetTerrainEntries,
  paintTerrainCellsInDocument,
} from '../../tilemap/terrainRules'
import {
  buildTilemapExportJson,
  computeTileRectPlacements,
  copyTilemapSelection,
  deleteTilemapSelection,
  exportTilemapPngBytes,
  floodFillTilemapLayer,
  moveTilemapSelection,
  normalizeTilemapSelection,
  pasteTilemapBlock,
  readTilemapSelectionCells,
  stepTileCellsBresenham,
  transformTilemapSelection,
  type TilemapClipboard,
  type TilemapSelectionRect,
} from '../../tilemap/tilemapEngine'
import { drawTilemapViewport } from '../../tilemap/tilemapRenderer'
import { TileThumbCanvas } from './TileThumbCanvas'

export type TilemapToolId =
  | 'brush'
  | 'terrain'
  | 'eraser'
  | 'rect'
  | 'fill'
  | 'eyedropper'
  | 'select'
  | 'move'
  | 'pan'

export interface TilemapWorkspaceProps {
  readonly documentModel: ProjectDocument
  readonly checkerLight: boolean
  readonly isMobileWorkspace: boolean
  readonly suspended?: boolean
  readonly preferredTilesetId?: Id | null
  readonly preferredTileId?: Id | null
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onNotify: (msg: string) => void
  readonly onOpenTilesetEditor: (tilesetId?: Id) => void
}

function countLayerCells(layer: TilemapLayer): number {
  let total = 0
  for (const chunk of Object.values(layer.chunks)) {
    for (let i = 0; i < chunk.indices.length; i += 1) {
      if ((chunk.indices[i] ?? 0) > 0) total += 1
    }
  }
  return total
}

function findTopVisibleCellAt(
  tilemap: TilemapProjectData,
  activeLayerId: Id,
  col: number,
  row: number,
): TilemapCell | null {
  const chunkSize = tilemap.chunkSize ?? 16
  const active = tilemap.layers.find((l) => l.id === activeLayerId)
  if (active && active.visible) {
    const direct = getTilemapCellFromLayer(active, col, row, chunkSize)
    if (direct) return direct
  }
  for (let i = tilemap.layers.length - 1; i >= 0; i -= 1) {
    const layer = tilemap.layers[i]!
    if (!layer.visible) continue
    const hit = getTilemapCellFromLayer(layer, col, row, chunkSize)
    if (hit) return hit
  }
  return null
}

export function TilemapWorkspace({
  documentModel,
  checkerLight,
  isMobileWorkspace,
  suspended = false,
  preferredTilesetId,
  preferredTileId,
  onCommitDocument,
  onNotify,
  onOpenTilesetEditor,
}: TilemapWorkspaceProps) {
  const t = useStudioText()
  const [liveDocOverride, setLiveDocOverride] = useState<ProjectDocument | null>(null)
  const displayDoc = liveDocOverride ?? documentModel

  const fallbackTilemapRef = useRef<{ docId: Id; data: TilemapProjectData } | null>(null)
  const getStableTilemap = useCallback((doc: ProjectDocument): TilemapProjectData => {
    if (doc.tilemap !== undefined) return doc.tilemap
    if (!fallbackTilemapRef.current || fallbackTilemapRef.current.docId !== doc.id) {
      fallbackTilemapRef.current = {
        docId: doc.id,
        data: ensureDocHasTilemap(doc),
      }
    }
    return fallbackTilemapRef.current.data
  }, [])

  const withMaterializedTilemap = useCallback(
    (doc: ProjectDocument): ProjectDocument => {
      if (doc.tilemap !== undefined) return doc
      return setDocumentTilemap(doc, getStableTilemap(doc))
    },
    [getStableTilemap],
  )

  const baseTilemap = useMemo(() => getStableTilemap(displayDoc), [displayDoc, getStableTilemap])
  const tilesets = useMemo(
    () => Object.values(displayDoc.tilesets ?? {}) as TilesetAsset[],
    [displayDoc.tilesets],
  )

  const [selectedTilesetId, setSelectedTilesetId] = useState<Id | null>(
    () => preferredTilesetId ?? baseTilemap.activeTilesetId ?? tilesets[0]?.id ?? null,
  )
  const [selectedTileId, setSelectedTileId] = useState<Id | null>(preferredTileId ?? null)
  const [searchQuery, setSearchQuery] = useState('')
  const [mobileTab, setMobileTab] = useState<'palette' | 'canvas' | 'layers'>('canvas')

  const [activeTool, setActiveTool] = useState<TilemapToolId>('brush')
  const [brushFlipX, setBrushFlipX] = useState(false)
  const [brushFlipY, setBrushFlipY] = useState(false)
  const [brushRotation, setBrushRotation] = useState<TileRotation>(0)
  const [showGrid, setShowGrid] = useState(() => baseTilemap.gridVisible ?? true)
  const [isPlayingAnim, setIsPlayingAnim] = useState(false)
  const [animationTimeMs, setAnimationTimeMs] = useState(0)

  const [zoom, setZoom] = useState(2)
  const [pan, setPan] = useState({ x: 32, y: 32 })
  const [hoverCell, setHoverCell] = useState<{ readonly col: number; readonly row: number } | null>(null)
  const [rectPreview, setRectPreview] = useState<TilemapSelectionRect | null>(null)
  const [selection, setSelection] = useState<TilemapSelectionRect | null>(null)
  const [clipboard, setClipboard] = useState<TilemapClipboard | null>(null)
  const [pasteArmed, setPasteArmed] = useState(false)
  const [moveGhost, setMoveGhost] = useState<{
    readonly col: number
    readonly row: number
    readonly widthCols: number
    readonly heightRows: number
    readonly cells: readonly (TilemapCell | null)[]
  } | null>(null)

  const [colsInput, setColsInput] = useState(baseTilemap.columns)
  const [rowsInput, setRowsInput] = useState(baseTilemap.rows)
  const [tileWInput, setTileWInput] = useState(baseTilemap.tileWidth)
  const [tileHInput, setTileHInput] = useState(baseTilemap.tileHeight)
  const [exportScale, setExportScale] = useState<1 | 2 | 4>(2)

  const [renamingLayerId, setRenamingLayerId] = useState<Id | null>(null)
  const [layerNameDraft, setLayerNameDraft] = useState('')

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const spaceDownRef = useRef(false)
  const strokeRef = useRef<
    | {
        readonly mode: 'paint' | 'erase'
        readonly pointerId: number
        readonly layerId: Id
        readonly cellValue: TilemapCell | null
        lastCol: number
        lastRow: number
        workingDoc: ProjectDocument
        changed: boolean
      }
    | {
        readonly mode: 'terrain'
        readonly pointerId: number
        readonly layerId: Id
        readonly tilesetId: Id
        lastCol: number
        lastRow: number
        workingDoc: ProjectDocument
        changed: boolean
      }
    | {
        readonly mode: 'rect' | 'select'
        readonly pointerId: number
        readonly startCol: number
        readonly startRow: number
        endCol: number
        endRow: number
      }
    | {
        readonly mode: 'move'
        readonly pointerId: number
        readonly layerId: Id
        readonly sourceRect: TilemapSelectionRect
        readonly offsetCol: number
        readonly offsetRow: number
        readonly cells: readonly (TilemapCell | null)[]
        destCol: number
        destRow: number
      }
    | {
        readonly mode: 'pan'
        readonly pointerId: number
        readonly startX: number
        readonly startY: number
        readonly basePanX: number
        readonly basePanY: number
      }
    | null
  >(null)

  // Sync preferred tileset & tile when routed from Tileset Editor
  useEffect(() => {
    if (preferredTilesetId && displayDoc.tilesets?.[preferredTilesetId]) {
      setSelectedTilesetId(preferredTilesetId)
    }
  }, [preferredTilesetId, displayDoc.tilesets])

  useEffect(() => {
    if (preferredTileId) {
      setSelectedTileId(preferredTileId)
    }
  }, [preferredTileId])

  useEffect(() => {
    setColsInput(baseTilemap.columns)
    setRowsInput(baseTilemap.rows)
    setTileWInput(baseTilemap.tileWidth)
    setTileHInput(baseTilemap.tileHeight)
  }, [baseTilemap.columns, baseTilemap.rows, baseTilemap.tileWidth, baseTilemap.tileHeight])

  const resolvedTileset = useMemo<TilesetAsset | null>(() => {
    if (selectedTilesetId && displayDoc.tilesets?.[selectedTilesetId]) {
      return displayDoc.tilesets[selectedTilesetId]!
    }
    if (baseTilemap.activeTilesetId && displayDoc.tilesets?.[baseTilemap.activeTilesetId]) {
      return displayDoc.tilesets[baseTilemap.activeTilesetId]!
    }
    return tilesets[0] ?? null
  }, [selectedTilesetId, baseTilemap.activeTilesetId, displayDoc.tilesets, tilesets])

  const hasAuthoredTerrain = useMemo(
    () => collectTilesetTerrainEntries(resolvedTileset).length > 0,
    [resolvedTileset],
  )

  const paletteDefs = useMemo<TilesetTileDefinition[]>(
    () => (resolvedTileset ? [...getTilesetDisplayDefinitions(resolvedTileset)] : []),
    [resolvedTileset],
  )

  const filteredPaletteDefs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return paletteDefs
    return paletteDefs.filter(
      (def) =>
        def.name.toLowerCase().includes(q) ||
        def.id.toLowerCase().includes(q) ||
        (def.collision?.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false),
    )
  }, [paletteDefs, searchQuery])

  useEffect(() => {
    if (paletteDefs.length === 0) {
      if (selectedTileId !== null) setSelectedTileId(null)
      return
    }
    if (!selectedTileId || !paletteDefs.some((d) => d.id === selectedTileId)) {
      setSelectedTileId(paletteDefs[0]!.id)
    }
  }, [paletteDefs, selectedTileId])

  const activeLayer = useMemo(
    () =>
      baseTilemap.layers.find((l) => l.id === baseTilemap.activeLayerId) ??
      baseTilemap.layers[0]!,
    [baseTilemap.layers, baseTilemap.activeLayerId],
  )

  const activeBrushCell = useMemo<TilemapCell | null>(() => {
    if (!resolvedTileset || !selectedTileId) return null
    return {
      tilesetId: resolvedTileset.id,
      tileId: selectedTileId,
      flipX: brushFlipX,
      flipY: brushFlipY,
      rotation: brushRotation,
    }
  }, [resolvedTileset, selectedTileId, brushFlipX, brushFlipY, brushRotation])

  const totalNonEmptyCells = useMemo(
    () => baseTilemap.layers.reduce((sum, l) => sum + countLayerCells(l), 0),
    [baseTilemap.layers],
  )

  const pinchingRef = useRef(false)
  const suspendedRef = useRef(suspended)
  suspendedRef.current = suspended

  const applyZoomAt = useCallback((nextZoom: number, pointer?: { x: number; y: number }) => {
    const vp = viewportRef.current
    const rect = vp?.getBoundingClientRect()
    const contentWidth = Math.max(1, baseTilemap.columns * baseTilemap.tileWidth)
    const contentHeight = Math.max(1, baseTilemap.rows * baseTilemap.tileHeight)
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
  }, [baseTilemap.columns, baseTilemap.rows, baseTilemap.tileWidth, baseTilemap.tileHeight, pan, zoom])

  const fitMapToViewport = useCallback(() => {
    const vp = viewportRef.current
    if (!vp) return
    const rect = vp.getBoundingClientRect()
    const mapPxW = Math.max(1, baseTilemap.columns * baseTilemap.tileWidth)
    const mapPxH = Math.max(1, baseTilemap.rows * baseTilemap.tileHeight)
    const fitted = fitContentView(rect.width, rect.height, mapPxW, mapPxH, 40)
    setZoom(fitted.zoom)
    setPan({ x: fitted.panX, y: fitted.panY })
  }, [baseTilemap.columns, baseTilemap.rows, baseTilemap.tileWidth, baseTilemap.tileHeight])

  useContentZoomGestures({
    viewportRef,
    enabled: !suspended,
    pinchingRef,
    getState: () => ({
      zoom,
      pan,
      contentWidth: Math.max(1, baseTilemap.columns * baseTilemap.tileWidth),
      contentHeight: Math.max(1, baseTilemap.rows * baseTilemap.tileHeight),
    }),
    onChange: (next) => {
      setZoom(next.zoom)
      setPan(next.pan)
    },
  })

  const didInitialFitRef = useRef(false)
  useEffect(() => {
    if (suspendedRef.current) return
    if (!didInitialFitRef.current) {
      didInitialFitRef.current = true
      fitMapToViewport()
    }
  }, [fitMapToViewport])

  // Animated tile playback clock
  useEffect(() => {
    if (!isPlayingAnim || suspended) return
    let raf = 0
    let lastTs = performance.now()
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(250, now - lastTs))
      lastTs = now
      setAnimationTimeMs((prev) => prev + dt)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [isPlayingAnim, suspended])

  // Render interactive tilemap viewport
  useEffect(() => {
    if (suspended) return
    const vp = viewportRef.current
    const canvas = canvasRef.current
    if (!vp || !canvas) return

    const draw = () => {
      const rect = vp.getBoundingClientRect()
      const cssW = Math.max(1, Math.round(rect.width))
      const cssH = Math.max(1, Math.round(rect.height))
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1

      drawTilemapViewport(canvas, cssW, cssH, dpr, {
        doc: displayDoc,
        tilemap: baseTilemap,
        panX: pan.x,
        panY: pan.y,
        zoom,
        showGrid,
        checkerLight,
        hoverCell,
        previewStamp:
          pasteArmed || activeTool === 'pan' || activeTool === 'eraser' || activeTool === 'select' || activeTool === 'move' || activeTool === 'eyedropper' || activeTool === 'terrain'
            ? null
            : activeBrushCell,
        rectPreview,
        selection,
        moveGhost,
        pasteGhost:
          pasteArmed && clipboard && hoverCell
            ? { col: hoverCell.col, row: hoverCell.row, clipboard }
            : null,
        animationTimeMs: isPlayingAnim || animationTimeMs > 0 ? animationTimeMs : undefined,
      })
    }

    draw()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => draw())
    ro.observe(vp)
    return () => ro.disconnect()
  }, [
    displayDoc,
    baseTilemap,
    pan,
    zoom,
    showGrid,
    checkerLight,
    hoverCell,
    activeTool,
    activeBrushCell,
    rectPreview,
    selection,
    moveGhost,
    pasteArmed,
    clipboard,
    suspended,
    isPlayingAnim,
    animationTimeMs,
  ])

  const clientPointToCell = useCallback(
    (clientX: number, clientY: number): { readonly col: number; readonly row: number } | null => {
      const vp = viewportRef.current
      if (!vp) return null
      const rect = vp.getBoundingClientRect()
      const cellW = baseTilemap.tileWidth * zoom
      const cellH = baseTilemap.tileHeight * zoom
      if (cellW <= 0 || cellH <= 0) return null
      const col = Math.floor((clientX - rect.left - pan.x) / cellW)
      const row = Math.floor((clientY - rect.top - pan.y) / cellH)
      if (col < 0 || row < 0 || col >= baseTilemap.columns || row >= baseTilemap.rows) {
        return null
      }
      return { col, row }
    },
    [baseTilemap.columns, baseTilemap.rows, baseTilemap.tileWidth, baseTilemap.tileHeight, pan, zoom],
  )

  const clientPointToClampedCell = useCallback(
    (clientX: number, clientY: number): { readonly col: number; readonly row: number } | null => {
      const vp = viewportRef.current
      if (!vp) return null
      const rect = vp.getBoundingClientRect()
      const cellW = baseTilemap.tileWidth * zoom
      const cellH = baseTilemap.tileHeight * zoom
      if (cellW <= 0 || cellH <= 0) return null
      const rawCol = Math.floor((clientX - rect.left - pan.x) / cellW)
      const rawRow = Math.floor((clientY - rect.top - pan.y) / cellH)
      return {
        col: Math.max(0, Math.min(baseTilemap.columns - 1, rawCol)),
        row: Math.max(0, Math.min(baseTilemap.rows - 1, rawRow)),
      }
    },
    [baseTilemap.columns, baseTilemap.rows, baseTilemap.tileWidth, baseTilemap.tileHeight, pan, zoom],
  )

  const applyBrushTransformOp = useCallback((op: 'flip-h' | 'flip-v' | 'rotate-cw' | 'reset') => {
    if (op === 'reset') {
      setBrushFlipX(false)
      setBrushFlipY(false)
      setBrushRotation(0)
      return
    }
    const next = composeTileTransformState(
      { flipX: brushFlipX, flipY: brushFlipY, rotation: brushRotation },
      op,
    )
    setBrushFlipX(next.flipX)
    setBrushFlipY(next.flipY)
    setBrushRotation(next.rotation)
  }, [brushFlipX, brushFlipY, brushRotation])

  const commitSelectionCopy = useCallback((): TilemapClipboard | null => {
    if (!selection) return null
    const docReady = withMaterializedTilemap(documentModel)
    const tm = ensureDocHasTilemap(docReady)
    const copied = copyTilemapSelection(docReady, tm.activeLayerId, selection)
    if (!copied) return null
    setClipboard(copied)
    onNotify(t('tmw.toast.copied', { w: copied.widthCols, h: copied.heightRows }))
    return copied
  }, [selection, documentModel, onNotify, t])

  const commitSelectionDelete = useCallback(
    (reasonLabel: string) => {
      if (!selection) return
      const docReady = withMaterializedTilemap(documentModel)
      const tm = ensureDocHasTilemap(docReady)
      const layer = tm.layers.find((l) => l.id === tm.activeLayerId)
      if (!layer || layer.locked) {
        onNotify(t('tmw.toast.layerLocked'))
        return
      }
      const nextDoc = deleteTilemapSelection(docReady, layer.id, selection)
      if (nextDoc !== docReady) {
        onCommitDocument(nextDoc, reasonLabel)
      }
    },
    [selection, documentModel, onCommitDocument, onNotify, t],
  )

  const commitSelectionCut = useCallback(() => {
    if (!selection) return
    const docReady = withMaterializedTilemap(documentModel)
    const tm = ensureDocHasTilemap(docReady)
    const layer = tm.layers.find((l) => l.id === tm.activeLayerId)
    if (!layer || layer.locked) {
      onNotify(t('tmw.toast.layerLocked'))
      return
    }
    const copied = copyTilemapSelection(docReady, layer.id, selection)
    if (!copied) return
    setClipboard(copied)
    const nextDoc = deleteTilemapSelection(docReady, layer.id, selection)
    onCommitDocument(nextDoc, t('tmw.history.cut'))
    onNotify(t('tmw.toast.cut', { w: copied.widthCols, h: copied.heightRows }))
  }, [selection, documentModel, onCommitDocument, onNotify, t])

  const stampClipboardAt = useCallback(
    (destCol: number, destRow: number) => {
      if (!clipboard) return
      const docReady = withMaterializedTilemap(documentModel)
      const tm = ensureDocHasTilemap(docReady)
      const layer = tm.layers.find((l) => l.id === tm.activeLayerId)
      if (!layer || layer.locked) {
        onNotify(t('tmw.toast.layerLocked'))
        return
      }
      const pasted = pasteTilemapBlock(docReady, layer.id, clipboard, destCol, destRow, false)
      onCommitDocument(pasted.document, t('tmw.history.paste'))
      if (pasted.selection) setSelection(pasted.selection)
      setPasteArmed(false)
      onNotify(t('tmw.toast.pasted', { w: clipboard.widthCols, h: clipboard.heightRows }))
    },
    [clipboard, documentModel, onCommitDocument, onNotify, t],
  )

  const commitSelectionTransform = useCallback(
    (op: 'flip-h' | 'flip-v' | 'rotate-cw') => {
      if (!selection) return
      const docReady = withMaterializedTilemap(documentModel)
      const tm = ensureDocHasTilemap(docReady)
      const layer = tm.layers.find((l) => l.id === tm.activeLayerId)
      if (!layer || layer.locked) {
        onNotify(t('tmw.toast.layerLocked'))
        return
      }
      const res = transformTilemapSelection(docReady, layer.id, selection, op)
      onCommitDocument(res.document, t('tmw.history.transform'))
      setSelection(res.selection)
    },
    [selection, documentModel, onCommitDocument, onNotify, t],
  )

  // Scoped keyboard shortcuts for Tilemap Editor
  useEffect(() => {
    if (suspended) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"], .gallery-backdrop')) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        isEditableInputTag(
          target.tagName,
          target instanceof HTMLInputElement ? target.type : undefined,
          target.isContentEditable,
        )
      ) {
        return
      }

      if (e.code === 'Space') {
        spaceDownRef.current = true
      }

      const mod = e.metaKey || e.ctrlKey
      const k = e.key.toLowerCase()

      if (mod && k === 'c') {
        if (selection) {
          e.preventDefault()
          commitSelectionCopy()
        }
        return
      }
      if (mod && k === 'x') {
        if (selection) {
          e.preventDefault()
          commitSelectionCut()
        }
        return
      }
      if (mod && k === 'v') {
        if (clipboard) {
          e.preventDefault()
          if (hoverCell) {
            stampClipboardAt(hoverCell.col, hoverCell.row)
          } else {
            setPasteArmed(true)
            onNotify(t('tmw.pasteModeActive'))
          }
        }
        return
      }
      if (mod && k === '0') {
        e.preventDefault()
        fitMapToViewport()
        return
      }
      if (mod && k === '1') {
        e.preventDefault()
        applyZoomAt(1)
        return
      }
      if (!mod && (e.key === '+' || e.key === '=')) {
        e.preventDefault()
        applyZoomAt(nextZoomStep(zoom, 1))
        return
      }
      if (!mod && (e.key === '-' || e.key === '_')) {
        e.preventDefault()
        applyZoomAt(nextZoomStep(zoom, -1))
        return
      }
      if (mod && k === 'a') {
        e.preventDefault()
        setSelection({
          col: 0,
          row: 0,
          width: baseTilemap.columns,
          height: baseTilemap.rows,
        })
        return
      }
      if (mod || e.altKey) return

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection) {
          e.preventDefault()
          commitSelectionDelete(t('tmw.history.delete'))
        }
        return
      }
      if (e.key === 'Escape') {
        if (pasteArmed) {
          setPasteArmed(false)
        } else if (selection) {
          setSelection(null)
        }
        return
      }

      if (k === 'b') setActiveTool('brush')
      else if (k === 't') setActiveTool('terrain')
      else if (k === 'e') setActiveTool('eraser')
      else if (k === 'u') setActiveTool('rect')
      else if (k === 'g') setActiveTool('fill')
      else if (k === 'i') setActiveTool('eyedropper')
      else if (k === 'm') setActiveTool('select')
      else if (k === 'v' && e.shiftKey) {
        e.preventDefault()
        applyBrushTransformOp('flip-v')
      } else if (k === 'v') {
        setActiveTool('move')
      } else if (k === 'f') {
        applyBrushTransformOp('flip-v')
      } else if (k === 'h') {
        applyBrushTransformOp('flip-h')
      } else if (k === 'r') {
        applyBrushTransformOp('rotate-cw')
      } else if (k === '0') {
        applyBrushTransformOp('reset')
      } else if (e.key === '#') {
        setShowGrid((v) => !v)
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [
    selection,
    clipboard,
    hoverCell,
    pasteArmed,
    baseTilemap.columns,
    baseTilemap.rows,
    commitSelectionCopy,
    commitSelectionCut,
    commitSelectionDelete,
    stampClipboardAt,
    applyBrushTransformOp,
    onNotify,
    t,
    suspended,
    zoom,
    applyZoomAt,
    fitMapToViewport,
  ])

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    const vp = viewportRef.current
    if (!vp) return

    if (e.button === 1 || activeTool === 'pan' || spaceDownRef.current) {
      e.preventDefault()
      strokeRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        basePanX: pan.x,
        basePanY: pan.y,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    if (e.button !== 0) return

    const cellPt = clientPointToCell(e.clientX, e.clientY)
    if (!cellPt) return

    if (pasteArmed && clipboard) {
      stampClipboardAt(cellPt.col, cellPt.row)
      return
    }

    if (activeTool === 'eyedropper') {
      const hit = findTopVisibleCellAt(baseTilemap, activeLayer.id, cellPt.col, cellPt.row)
      if (hit) {
        setSelectedTilesetId(hit.tilesetId)
        setSelectedTileId(hit.tileId)
        setBrushFlipX(hit.flipX)
        setBrushFlipY(hit.flipY)
        setBrushRotation(hit.rotation)
        setActiveTool('brush')
      }
      return
    }

    if (activeTool === 'select') {
      strokeRef.current = {
        mode: 'select',
        pointerId: e.pointerId,
        startCol: cellPt.col,
        startRow: cellPt.row,
        endCol: cellPt.col,
        endRow: cellPt.row,
      }
      setSelection(normalizeTilemapSelection(cellPt.col, cellPt.row, cellPt.col, cellPt.row, baseTilemap.columns, baseTilemap.rows))
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    if (activeTool === 'move') {
      if (activeLayer.locked) {
        onNotify(t('tmw.toast.layerLocked'))
        return
      }
      const sourceRect = selection ?? { col: cellPt.col, row: cellPt.row, width: 1, height: 1 }
      if (!selection) {
        setSelection(sourceRect)
      }
      const docReady = withMaterializedTilemap(documentModel)
      const cells = readTilemapSelectionCells(docReady, activeLayer.id, sourceRect)
      strokeRef.current = {
        mode: 'move',
        pointerId: e.pointerId,
        layerId: activeLayer.id,
        sourceRect,
        offsetCol: cellPt.col - sourceRect.col,
        offsetRow: cellPt.row - sourceRect.row,
        cells,
        destCol: sourceRect.col,
        destRow: sourceRect.row,
      }
      setMoveGhost({
        col: sourceRect.col,
        row: sourceRect.row,
        widthCols: sourceRect.width,
        heightRows: sourceRect.height,
        cells,
      })
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    if (activeLayer.locked) {
      onNotify(t('tmw.toast.layerLocked'))
      return
    }

    if (activeTool === 'fill') {
      if (!activeBrushCell) return
      const docReady = withMaterializedTilemap(documentModel)
      const filled = floodFillTilemapLayer(
        docReady,
        activeLayer.id,
        cellPt.col,
        cellPt.row,
        activeBrushCell,
      )
      if (filled !== docReady) {
        onCommitDocument(filled, t('tmw.history.fill'))
      }
      return
    }

    if (activeTool === 'rect') {
      if (!activeBrushCell) return
      strokeRef.current = {
        mode: 'rect',
        pointerId: e.pointerId,
        startCol: cellPt.col,
        startRow: cellPt.row,
        endCol: cellPt.col,
        endRow: cellPt.row,
      }
      setRectPreview({ col: cellPt.col, row: cellPt.row, width: 1, height: 1 })
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    if (activeTool === 'terrain') {
      if (!resolvedTileset || !hasAuthoredTerrain) {
        onNotify('Author 4-edge terrain bits on tiles in Tileset Editor first.')
        return
      }
      const docReady = withMaterializedTilemap(documentModel)
      const painted = paintTerrainCellsInDocument(
        docReady,
        activeLayer.id,
        resolvedTileset.id,
        [{ col: cellPt.col, row: cellPt.row }],
      )
      strokeRef.current = {
        mode: 'terrain',
        pointerId: e.pointerId,
        layerId: activeLayer.id,
        tilesetId: resolvedTileset.id,
        lastCol: cellPt.col,
        lastRow: cellPt.row,
        workingDoc: painted.document,
        changed: painted.document !== docReady,
      }
      setLiveDocOverride(painted.document)
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    // Brush or Eraser drag painting
    const isErase = activeTool === 'eraser'
    const stampCell = isErase ? null : activeBrushCell
    if (!isErase && !stampCell) return

    const docReady = withMaterializedTilemap(documentModel)
    const nextDoc = applyTilemapCellEditsInDocument(docReady, activeLayer.id, [
      { col: cellPt.col, row: cellPt.row, cell: stampCell },
    ])
    const changed = nextDoc !== docReady
    strokeRef.current = {
      mode: isErase ? 'erase' : 'paint',
      pointerId: e.pointerId,
      layerId: activeLayer.id,
      cellValue: stampCell,
      lastCol: cellPt.col,
      lastRow: cellPt.row,
      workingDoc: nextDoc,
      changed,
    }
    setLiveDocOverride(nextDoc)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const hover = clientPointToCell(e.clientX, e.clientY)
    setHoverCell(hover)

    const stroke = strokeRef.current
    if (!stroke || stroke.pointerId !== e.pointerId) return

    if (stroke.mode === 'pan') {
      setPan({
        x: Math.round(stroke.basePanX + (e.clientX - stroke.startX)),
        y: Math.round(stroke.basePanY + (e.clientY - stroke.startY)),
      })
      return
    }

    const clamped = clientPointToClampedCell(e.clientX, e.clientY)
    if (!clamped) return

    if (stroke.mode === 'select') {
      stroke.endCol = clamped.col
      stroke.endRow = clamped.row
      setSelection(
        normalizeTilemapSelection(
          stroke.startCol,
          stroke.startRow,
          clamped.col,
          clamped.row,
          baseTilemap.columns,
          baseTilemap.rows,
        ),
      )
      return
    }

    if (stroke.mode === 'rect') {
      stroke.endCol = clamped.col
      stroke.endRow = clamped.row
      setRectPreview(
        normalizeTilemapSelection(
          stroke.startCol,
          stroke.startRow,
          clamped.col,
          clamped.row,
          baseTilemap.columns,
          baseTilemap.rows,
        ),
      )
      return
    }

    if (stroke.mode === 'move') {
      const nextDestCol = clamped.col - stroke.offsetCol
      const nextDestRow = clamped.row - stroke.offsetRow
      stroke.destCol = nextDestCol
      stroke.destRow = nextDestRow
      setMoveGhost({
        col: nextDestCol,
        row: nextDestRow,
        widthCols: stroke.sourceRect.width,
        heightRows: stroke.sourceRect.height,
        cells: stroke.cells,
      })
      return
    }

    if (stroke.mode === 'terrain') {
      if (clamped.col === stroke.lastCol && clamped.row === stroke.lastRow) return
      const pts = stepTileCellsBresenham(stroke.lastCol, stroke.lastRow, clamped.col, clamped.row)
      const painted = paintTerrainCellsInDocument(
        stroke.workingDoc,
        stroke.layerId,
        stroke.tilesetId,
        pts,
      )
      if (painted.document !== stroke.workingDoc) {
        stroke.workingDoc = painted.document
        stroke.changed = true
        setLiveDocOverride(painted.document)
      }
      stroke.lastCol = clamped.col
      stroke.lastRow = clamped.row
      return
    }

    // Paint / erase Bresenham stroke interpolation
    if (stroke.mode !== 'paint' && stroke.mode !== 'erase') return
    if (clamped.col === stroke.lastCol && clamped.row === stroke.lastRow) return
    const pts = stepTileCellsBresenham(stroke.lastCol, stroke.lastRow, clamped.col, clamped.row)
    const edits: TilemapCellPlacement[] = pts.map((pt) => ({
      col: pt.col,
      row: pt.row,
      cell: stroke.cellValue,
    }))
    const updated = applyTilemapCellEditsInDocument(stroke.workingDoc, stroke.layerId, edits)
    if (updated !== stroke.workingDoc) {
      stroke.workingDoc = updated
      stroke.changed = true
      setLiveDocOverride(updated)
    }
    stroke.lastCol = clamped.col
    stroke.lastRow = clamped.row
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>, cancelled = false) => {
    const stroke = strokeRef.current
    if (!stroke || stroke.pointerId !== e.pointerId) return
    strokeRef.current = null

    if (stroke.mode === 'pan' || stroke.mode === 'select') {
      return
    }

    if (stroke.mode === 'rect') {
      setRectPreview(null)
      if (cancelled || !activeBrushCell) return
      const docReady = withMaterializedTilemap(documentModel)
      const edits = computeTileRectPlacements(
        stroke.startCol,
        stroke.startRow,
        stroke.endCol,
        stroke.endRow,
        baseTilemap.columns,
        baseTilemap.rows,
        activeBrushCell,
      )
      const nextDoc = applyTilemapCellEditsInDocument(docReady, activeLayer.id, edits)
      if (nextDoc !== docReady) {
        onCommitDocument(nextDoc, t('tmw.history.rect'))
      }
      return
    }

    if (stroke.mode === 'move') {
      setMoveGhost(null)
      if (cancelled) return
      if (stroke.destCol === stroke.sourceRect.col && stroke.destRow === stroke.sourceRect.row) {
        return
      }
      const docReady = withMaterializedTilemap(documentModel)
      const moved = moveTilemapSelection(
        docReady,
        stroke.layerId,
        stroke.sourceRect,
        stroke.destCol,
        stroke.destRow,
      )
      onCommitDocument(moved.document, t('tmw.history.move'))
      setSelection(moved.selection)
      return
    }

    // Paint / Erase / Terrain commit
    if (stroke.mode !== 'paint' && stroke.mode !== 'erase' && stroke.mode !== 'terrain') return
    const finalDoc = stroke.workingDoc
    const didChange = stroke.changed
    setLiveDocOverride(null)
    if (!cancelled && (didChange || documentModel.tilemap === undefined)) {
      onCommitDocument(
        finalDoc,
        stroke.mode === 'erase'
          ? t('tmw.history.erase')
          : stroke.mode === 'terrain'
            ? 'Paint terrain'
            : t('tmw.history.paint'),
      )
    }
  }

  const handleApplyMapResize = (
    overrideTileSize?: number,
  ) => {
    const nextTW = overrideTileSize ?? tileWInput
    const nextTH = overrideTileSize ?? tileHInput
    const docReady = withMaterializedTilemap(documentModel)
    const resized = resizeTilemapInDocument(docReady, {
      columns: colsInput,
      rows: rowsInput,
      tileWidth: nextTW,
      tileHeight: nextTH,
    })
    onCommitDocument(resized, 'Resize tilemap')
    const tm = ensureDocHasTilemap(resized)
    onNotify(
      t('tmw.toast.resized', {
        cols: tm.columns,
        rows: tm.rows,
        tw: tm.tileWidth,
        th: tm.tileHeight,
      }),
    )
  }

  const handleExportPng = () => {
    const bytes = exportTilemapPngBytes(displayDoc, exportScale)
    const slug =
      displayDoc.meta.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'tilemap'
    downloadBlob(
      new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' }),
      `${slug}-${exportScale}x.png`,
    )
    onNotify(t('tmw.toast.exportedPng', { scale: exportScale }))
  }

  const handleExportJson = () => {
    const jsonText = buildTilemapExportJson(displayDoc)
    const slug =
      displayDoc.meta.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'tilemap'
    downloadBlob(new Blob([jsonText], { type: 'application/json' }), `${slug}-tilemap.json`)
    onNotify(t('tmw.toast.exportedJson'))
  }

  const layersTopToBottom = useMemo(
    () => [...baseTilemap.layers].reverse(),
    [baseTilemap.layers],
  )

  const toolButtons: ReadonlyArray<readonly [TilemapToolId, Parameters<typeof Icon>[0]['name'], string, string]> = [
    ['brush', 'brush', `${t('tmw.tool.brush')} (B)`, 'tm-ws-tool-brush'],
    ['terrain', 'wand', 'Terrain Brush (T)', 'tm-ws-tool-terrain'],
    ['eraser', 'eraser', `${t('tmw.tool.eraser')} (E)`, 'tm-ws-tool-eraser'],
    ['rect', 'rect', `${t('tmw.tool.rect')} (U)`, 'tm-ws-tool-rect'],
    ['fill', 'fill', `${t('tmw.tool.fill')} (G)`, 'tm-ws-tool-fill'],
    ['eyedropper', 'eyedropper', `${t('tmw.tool.eyedropper')} (I)`, 'tm-ws-tool-eyedropper'],
    ['select', 'selection', `${t('tmw.tool.select')} (M)`, 'tm-ws-tool-select'],
    ['move', 'move', `${t('tmw.tool.move')} (V)`, 'tm-ws-tool-move'],
    ['pan', 'hand', t('tmw.tool.pan'), 'tm-ws-tool-pan'],
  ]

  return (
    <section
      className="tile-ws-shell tilemap-ws-shell"
      data-testid="tm-ws-root"
      aria-label={t('tmw.workspaceAria')}
    >
      {isMobileWorkspace ? (
        <div className="tile-ws-mobile-tabs" role="tablist">
          {(
            [
              ['palette', t('tmw.tab.palette'), 'tm-ws-tab-palette'],
              ['canvas', t('tmw.tab.canvas'), 'tm-ws-tab-canvas'],
              ['layers', t('tmw.tab.layers'), 'tm-ws-tab-layers'],
            ] as const
          ).map(([tabId, label, testId]) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={mobileTab === tabId}
              data-testid={testId}
              className={`mini-button ${mobileTab === tabId ? 'active' : ''}`}
              onClick={() => setMobileTab(tabId)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="tile-ws-grid">
        {/* LEFT: Tileset Palette & Orientation */}
        <aside
          className={`tile-ws-pane tile-ws-left bevel-panel ${isMobileWorkspace && mobileTab !== 'palette' ? 'is-mobile-hidden' : ''}`}
          data-testid="tm-ws-left"
        >
          <div className="tile-ws-section">
            <div className="tile-ws-head">
              <span className="inspector-section-title">{t('tmw.paletteTitle')}</span>
              {resolvedTileset ? (
                <button
                  type="button"
                  className="mini-button"
                  data-testid="tm-ws-edit-tileset-btn"
                  onClick={() => onOpenTilesetEditor(resolvedTileset.id)}
                >
                  {t('tmw.editTilesetBtn')}
                </button>
              ) : null}
            </div>

            {tilesets.length === 0 ? (
              <div className="tile-ws-empty-cta">
                <p className="panel-note">{t('tmw.noTilesetsCta')}</p>
                <button
                  type="button"
                  className="button button-accent"
                  data-testid="tm-ws-open-tileset-btn"
                  onClick={() => onOpenTilesetEditor()}
                >
                  {t('tmw.openTilesetEditor')}
                </button>
              </div>
            ) : (
              <>
                <select
                  value={resolvedTileset?.id ?? ''}
                  aria-label={t('tmw.tilesetSelectAria')}
                  data-testid="tm-ws-tileset-select"
                  onChange={(e) => {
                    const nextId = e.target.value
                    setSelectedTilesetId(nextId)
                    if (documentModel.tilemap) {
                      onCommitDocument(
                        setDocumentTilemap(documentModel, {
                          ...documentModel.tilemap,
                          activeTilesetId: nextId,
                        }),
                        'Select tileset',
                      )
                    }
                  }}
                >
                  {tilesets.map((ts) => (
                    <option key={ts.id} value={ts.id}>
                      {ts.name} ({ts.tileWidth}×{ts.tileHeight})
                    </option>
                  ))}
                </select>

                <input
                  type="search"
                  value={searchQuery}
                  placeholder={t('tsw.searchTilesPlaceholder')}
                  data-testid="tm-ws-tile-search"
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </>
            )}
          </div>

          {resolvedTileset ? (
            <>
              <div className="tile-ws-section">
                <div className="tile-ws-head">
                  <span className="inspector-section-title">{t('tmw.transformTitle')}</span>
                  <span className="tile-ws-meta tabular">
                    {brushRotation}°{brushFlipX ? ' H' : ''}{brushFlipY ? ' V' : ''}
                  </span>
                </div>
                <div className="tile-ws-transform-bar">
                  <div className="tile-ws-transform-preview">
                    {activeBrushCell ? (
                      <TileThumbCanvas
                        doc={displayDoc}
                        tilesetId={activeBrushCell.tilesetId}
                        tileId={activeBrushCell.tileId}
                        flipX={activeBrushCell.flipX}
                        flipY={activeBrushCell.flipY}
                        rotation={activeBrushCell.rotation}
                        size={36}
                      />
                    ) : null}
                  </div>
                  <div className="tile-ws-btn-row compact">
                    <button
                      type="button"
                      className={`mini-button ${brushFlipX ? 'active' : ''}`}
                      data-testid="tm-ws-flip-h"
                      aria-label={`${t('tmw.flipH')} (H)`}
                      title={`${t('tmw.flipH')} (H)`}
                      onClick={() => applyBrushTransformOp('flip-h')}
                    >
                      <Icon name="flip-h" />
                    </button>
                    <button
                      type="button"
                      className={`mini-button ${brushFlipY ? 'active' : ''}`}
                      data-testid="tm-ws-flip-v"
                      aria-label={`${t('tmw.flipV')} (F)`}
                      title={`${t('tmw.flipV')} (F)`}
                      onClick={() => applyBrushTransformOp('flip-v')}
                    >
                      <Icon name="flip-v" />
                    </button>
                    <button
                      type="button"
                      className={`mini-button ${brushRotation !== 0 ? 'active' : ''}`}
                      data-testid="tm-ws-rotate-90"
                      aria-label={`${t('tmw.rotate90')} (R)`}
                      title={`${t('tmw.rotate90')} (R)`}
                      onClick={() => applyBrushTransformOp('rotate-cw')}
                    >
                      <Icon name="rotate-cw" />
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="tm-ws-reset-transform"
                      aria-label={`${t('tmw.resetTransform')} (0)`}
                      title={`${t('tmw.resetTransform')} (0)`}
                      onClick={() => applyBrushTransformOp('reset')}
                    >
                      <Icon name="restore" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="tile-ws-section tile-ws-library-section">
                {filteredPaletteDefs.length === 0 ? (
                  <p className="panel-note">{t('tsw.noTilesMatch')}</p>
                ) : (
                  <div className="tile-ws-library-grid" data-testid="tm-ws-tile-grid">
                    {filteredPaletteDefs.map((def, idx) => {
                      const active = selectedTileId === def.id
                      return (
                        <button
                          key={def.id}
                          type="button"
                          className={`tile-ws-thumb-card ${active ? 'active' : ''}`}
                          data-testid={`tm-ws-tile-${idx}`}
                          data-tile-id={def.id}
                          title={def.name}
                          aria-label={def.name}
                          onClick={() => {
                            setSelectedTileId(def.id)
                            if (activeTool === 'eraser' || activeTool === 'pan' || activeTool === 'eyedropper') {
                              setActiveTool('brush')
                            }
                          }}
                        >
                          <TileThumbCanvas
                            doc={displayDoc}
                            tilesetId={resolvedTileset.id}
                            tileId={def.id}
                            size={48}
                          />
                          <span className="tile-ws-thumb-name">{def.name}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </aside>

        {/* CENTER: Tool Rail + Map Grid Canvas + Contextual Selection Bar */}
        <main
          className={`tile-ws-pane tile-ws-center bevel-panel ${isMobileWorkspace && mobileTab !== 'canvas' ? 'is-mobile-hidden' : ''}`}
          data-testid="tm-ws-center"
        >
          <div className="tile-ws-canvas-bar">
            <div className="tile-ws-tool-rail" role="toolbar" aria-label={t('tmw.workspaceAria')}>
              {toolButtons.map(([id, icon, label, testId]) => (
                <button
                  key={id}
                  type="button"
                  className={`mini-button ${activeTool === id ? 'active' : ''}`}
                  data-testid={testId}
                  aria-label={label}
                  aria-pressed={activeTool === id}
                  title={label}
                  onClick={() => setActiveTool(id)}
                >
                  <Icon name={icon} />
                </button>
              ))}
              <span className="hud-divider" aria-hidden="true" />
              <button
                type="button"
                className={`mini-button ${showGrid ? 'active' : ''}`}
                data-testid="tm-ws-grid-toggle"
                aria-label={`${t('tmw.toggleGrid')} (#)`}
                aria-pressed={showGrid}
                title={`${t('tmw.toggleGrid')} (#)`}
                onClick={() => setShowGrid((v) => !v)}
              >
                <Icon name="grid" />
              </button>
              <button
                type="button"
                className={`mini-button ${isPlayingAnim ? 'active' : ''}`}
                data-testid="tm-ws-anim-play"
                aria-label={isPlayingAnim ? 'Pause animated tiles' : 'Play animated tiles'}
                aria-pressed={isPlayingAnim}
                title={isPlayingAnim ? 'Pause animated tiles' : 'Play animated tiles'}
                onClick={() => setIsPlayingAnim((v) => !v)}
              >
                <Icon name={isPlayingAnim ? 'pause' : 'play'} />
              </button>
            </div>

            <div className="tile-ws-btn-row compact">
              <span className="tile-ws-meta tabular" aria-label={t('tmw.hoverCellAria')}>
                {resolvedTileset ? `${resolvedTileset.name} · ` : ''}
                {activeLayer.name}
                {' · '}
                {hoverCell
                  ? `${hoverCell.col}, ${hoverCell.row}`
                  : `${baseTilemap.columns}×${baseTilemap.rows}`}
              </span>
              <CanvasZoomBar
                zoom={zoom}
                testIdPrefix="tm-ws"
                onStep={(direction) => applyZoomAt(nextZoomStep(zoom, direction))}
                onSetZoom={(next) => applyZoomAt(next)}
                onFit={fitMapToViewport}
              />
            </div>
          </div>

          <div
            ref={viewportRef}
            className={`tile-ws-sheet-viewport tool-${activeTool} ${pasteArmed ? 'paste-armed' : ''}`}
          >
            <canvas
              ref={canvasRef}
              className="tile-ws-sheet-canvas"
              data-testid="tm-ws-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => handlePointerUp(e, false)}
              onPointerCancel={(e) => handlePointerUp(e, true)}
              onPointerLeave={() => setHoverCell(null)}
            />
            {selection !== null || clipboard !== null || pasteArmed ? (
              <div className="tile-ws-sel-bar" data-testid="tm-ws-sel-bar">
                {selection ? (
                  <span className="tile-ws-meta tabular">
                    {t('tmw.selectionStatus', { w: selection.width, h: selection.height })}
                  </span>
                ) : null}
                {pasteArmed ? (
                  <span className="tile-ws-meta">{t('tmw.pasteModeActive')}</span>
                ) : null}
                <div className="tile-ws-btn-row compact">
                  {selection ? (
                    <>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-copy-btn"
                        onClick={commitSelectionCopy}
                      >
                        <Icon name="duplicate" />
                        <span>{t('tmw.copySelection')}</span>
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-cut-btn"
                        onClick={commitSelectionCut}
                      >
                        <Icon name="cut" />
                        <span>{t('tmw.cutSelection')}</span>
                      </button>
                    </>
                  ) : null}
                  {clipboard ? (
                    pasteArmed ? (
                      <button
                        type="button"
                        className="mini-button active"
                        data-testid="tm-ws-cancel-paste-btn"
                        onClick={() => setPasteArmed(false)}
                      >
                        <Icon name="close" />
                        <span>{t('tmw.cancelPaste')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-paste-btn"
                        onClick={() => setPasteArmed(true)}
                      >
                        <Icon name="paste" />
                        <span>{t('tmw.pasteClipboard')}</span>
                      </button>
                    )
                  ) : null}
                  {selection ? (
                    <>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-sel-flip-h"
                        aria-label={t('tmw.flipH')}
                        onClick={() => commitSelectionTransform('flip-h')}
                      >
                        <Icon name="flip-h" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-sel-flip-v"
                        aria-label={t('tmw.flipV')}
                        onClick={() => commitSelectionTransform('flip-v')}
                      >
                        <Icon name="flip-v" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-sel-rotate"
                        aria-label={t('tmw.rotate90')}
                        onClick={() => commitSelectionTransform('rotate-cw')}
                      >
                        <Icon name="rotate-cw" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-delete-sel-btn"
                        aria-label={t('tmw.deleteSelection')}
                        onClick={() => commitSelectionDelete(t('tmw.history.delete'))}
                      >
                        <Icon name="trash" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="tm-ws-clear-sel-btn"
                        onClick={() => setSelection(null)}
                      >
                        {t('tmw.clearSelection')}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
            {totalNonEmptyCells === 0 && tilesets.length > 0 ? (
              <div className="tile-ws-canvas-hint">{t('tmw.emptyLayerHint')}</div>
            ) : null}
          </div>
        </main>

        {/* RIGHT: Layers Stack, Map Dimensions, PNG/JSON Export */}
        <aside
          className={`tile-ws-pane tile-ws-right bevel-panel ${isMobileWorkspace && mobileTab !== 'layers' ? 'is-mobile-hidden' : ''}`}
          data-testid="tm-ws-right"
        >
          <div className="tile-ws-section">
            <div className="tile-ws-head">
              <span className="inspector-section-title">{t('tmw.layersTitle')}</span>
              <div className="tile-ws-btn-row compact">
                <button
                  type="button"
                  className="mini-button"
                  data-testid="tm-ws-add-layer"
                  aria-label={t('tmw.addLayer')}
                  title={t('tmw.addLayer')}
                  onClick={() => {
                    const docReady = withMaterializedTilemap(documentModel)
                    const added = addTilemapLayerInDocument(docReady, {
                      insertAfterLayerId: baseTilemap.activeLayerId,
                    })
                    onCommitDocument(added.document, 'Add tilemap layer')
                  }}
                >
                  <Icon name="plus" />
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="tm-ws-dup-layer"
                  aria-label={t('tmw.duplicateLayer')}
                  title={t('tmw.duplicateLayer')}
                  onClick={() => {
                    const docReady = withMaterializedTilemap(documentModel)
                    const duped = duplicateTilemapLayerInDocument(docReady, baseTilemap.activeLayerId)
                    onCommitDocument(duped.document, 'Duplicate tilemap layer')
                  }}
                >
                  <Icon name="duplicate" />
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="tm-ws-del-layer"
                  aria-label={t('tmw.deleteLayer')}
                  title={t('tmw.deleteLayer')}
                  disabled={baseTilemap.layers.length <= 1}
                  onClick={() => {
                    const docReady = withMaterializedTilemap(documentModel)
                    onCommitDocument(
                      removeTilemapLayerInDocument(docReady, baseTilemap.activeLayerId),
                      'Delete tilemap layer',
                    )
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            </div>

            <div className="tile-ws-layer-list" data-testid="tm-ws-layer-list">
              {layersTopToBottom.map((layer) => {
                const isActive = layer.id === baseTilemap.activeLayerId
                const realIdx = baseTilemap.layers.findIndex((l) => l.id === layer.id)
                const cellCount = countLayerCells(layer)
                return (
                  <div
                    key={layer.id}
                    className={`tile-ws-layer-row ${isActive ? 'active' : ''}`}
                    data-testid={`tm-ws-layer-row-${layer.id}`}
                  >
                    <div className="tile-ws-layer-main">
                      <button
                        type="button"
                        className="mini-button"
                        data-testid={`tm-ws-layer-vis-${layer.id}`}
                        aria-label={t('tmw.layerVisibleAria')}
                        aria-pressed={layer.visible}
                        onClick={() => {
                          const docReady = withMaterializedTilemap(documentModel)
                          onCommitDocument(
                            updateTilemapLayerInDocument(docReady, layer.id, {
                              visible: !layer.visible,
                            }),
                            'Toggle tilemap layer visibility',
                          )
                        }}
                      >
                        <Icon name={layer.visible ? 'eye' : 'eye-off'} />
                      </button>

                      <button
                        type="button"
                        className="mini-button"
                        data-testid={`tm-ws-layer-lock-${layer.id}`}
                        aria-label={t('tmw.layerLockAria')}
                        aria-pressed={layer.locked}
                        onClick={() => {
                          const docReady = withMaterializedTilemap(documentModel)
                          onCommitDocument(
                            updateTilemapLayerInDocument(docReady, layer.id, {
                              locked: !layer.locked,
                            }),
                            'Toggle tilemap layer lock',
                          )
                        }}
                      >
                        <Icon name={layer.locked ? 'lock' : 'unlock'} />
                      </button>

                      {renamingLayerId === layer.id ? (
                        <input
                          type="text"
                          value={layerNameDraft}
                          autoFocus
                          aria-label={t('tmw.layerRenameAria')}
                          data-testid={`tm-ws-layer-name-${layer.id}`}
                          onChange={(e) => setLayerNameDraft(e.target.value)}
                          onBlur={() => {
                            setRenamingLayerId(null)
                            if (layerNameDraft.trim() && layerNameDraft.trim() !== layer.name) {
                              const docReady = withMaterializedTilemap(documentModel)
                              onCommitDocument(
                                updateTilemapLayerInDocument(docReady, layer.id, {
                                  name: layerNameDraft.trim(),
                                }),
                                'Rename tilemap layer',
                              )
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur()
                            } else if (e.key === 'Escape') {
                              setRenamingLayerId(null)
                            }
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          className="tile-ws-layer-select"
                          onClick={() => {
                            if (documentModel.tilemap) {
                              onCommitDocument(
                                setActiveTilemapLayerInDocument(documentModel, layer.id),
                                'Select tilemap layer',
                              )
                            }
                          }}
                          onDoubleClick={() => {
                            setRenamingLayerId(layer.id)
                            setLayerNameDraft(layer.name)
                          }}
                        >
                          <span className="tile-ws-layer-name">{layer.name}</span>
                          <span className="tile-ws-meta tabular">
                            {t('tmw.layerCellsMeta', { count: cellCount })}
                          </span>
                        </button>
                      )}

                      <div className="tile-ws-btn-row compact">
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`tm-ws-layer-up-${layer.id}`}
                          aria-label={t('tmw.moveLayerUp')}
                          disabled={realIdx >= baseTilemap.layers.length - 1}
                          onClick={() => {
                            const docReady = withMaterializedTilemap(documentModel)
                            onCommitDocument(
                              reorderTilemapLayerInDocument(docReady, layer.id, realIdx + 1),
                              'Move tilemap layer up',
                            )
                          }}
                        >
                          <Icon name="up" />
                        </button>
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`tm-ws-layer-down-${layer.id}`}
                          aria-label={t('tmw.moveLayerDown')}
                          disabled={realIdx <= 0}
                          onClick={() => {
                            const docReady = withMaterializedTilemap(documentModel)
                            onCommitDocument(
                              reorderTilemapLayerInDocument(docReady, layer.id, realIdx - 1),
                              'Move tilemap layer down',
                            )
                          }}
                        >
                          <Icon name="down" />
                        </button>
                      </div>
                    </div>

                    <PropertySliderRow
                      label={t('tmw.layerOpacityAria')}
                      valueText={`${layer.opacity}%`}
                      min={0}
                      max={100}
                      value={layer.opacity}
                      ariaLabel={t('tmw.layerOpacityAria')}
                      testId={`tm-ws-layer-opacity-${layer.id}`}
                      onChange={(opacity) => {
                        const docReady = withMaterializedTilemap(displayDoc)
                        const next = updateTilemapLayerInDocument(docReady, layer.id, { opacity })
                        onCommitDocument(next, 'Change tilemap layer opacity')
                      }}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          <div className="tile-ws-section">
            <InspectorSection
              className="tile-ws-inspector"
              title={t('tmw.mapSetupTitle')}
              badge={`${baseTilemap.columns * baseTilemap.tileWidth}×${baseTilemap.rows * baseTilemap.tileHeight}px`}
            >
            <div className="tile-ws-presets">
              {TILE_SIZE_PRESETS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`mini-button tabular ${baseTilemap.tileWidth === sz && baseTilemap.tileHeight === sz ? 'active' : ''}`}
                  data-testid={`tm-ws-preset-${sz}`}
                  onClick={() => {
                    setTileWInput(sz)
                    setTileHInput(sz)
                    handleApplyMapResize(sz)
                  }}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>

            <div className="tile-ws-form-grid">
              <label>
                <span>{t('tmw.colsLabel')}</span>
                <NumericInput min={1} max={1024} value={colsInput} data-testid="tm-ws-cols-input" commitOnValidChange onCommit={setColsInput} />
              </label>
              <label>
                <span>{t('tmw.rowsLabel')}</span>
                <NumericInput min={1} max={1024} value={rowsInput} data-testid="tm-ws-rows-input" commitOnValidChange onCommit={setRowsInput} />
              </label>
              <label>
                <span>{t('tmw.tileWLabel')}</span>
                <NumericInput min={1} max={256} value={tileWInput} data-testid="tm-ws-tw-input" commitOnValidChange onCommit={setTileWInput} />
              </label>
              <label>
                <span>{t('tmw.tileHLabel')}</span>
                <NumericInput min={1} max={256} value={tileHInput} data-testid="tm-ws-th-input" commitOnValidChange onCommit={setTileHInput} />
              </label>
            </div>

            <button
              type="button"
              className="button"
              data-testid="tm-ws-resize-btn"
              onClick={() => handleApplyMapResize()}
            >
              {t('tmw.applyResize')}
            </button>
            </InspectorSection>
          </div>

          <div className="tile-ws-section">
            <div className="tile-ws-head">
              <span className="inspector-section-title">{t('tmw.exportTitle')}</span>
            </div>
            <label className="tile-ws-scale-row">
              <span>{t('tmw.exportScaleLabel')}</span>
              <select
                value={exportScale}
                data-testid="tm-ws-export-scale"
                onChange={(e) => setExportScale(Number(e.target.value) as 1 | 2 | 4)}
              >
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
            </label>
            <div className="tile-ws-btn-row">
              <button
                type="button"
                className="button button-accent"
                data-testid="tm-ws-export-png-btn"
                onClick={handleExportPng}
              >
                <Icon name="export" />
                <span>{t('tmw.exportPng')}</span>
              </button>
              <button
                type="button"
                className="button"
                data-testid="tm-ws-export-json-btn"
                onClick={handleExportJson}
              >
                <Icon name="save" />
                <span>{t('tmw.exportJson')}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  )
}
