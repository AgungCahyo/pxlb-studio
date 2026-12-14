import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  DEFAULT_GRID_CONFIG,
  applyTilemapCellEditsInDocument,
  composeTileTransformState,
  ensureDocHasTilemap,
  getTilemapCellFromLayer,
  normalizeGridConfig,
  pushOverlayToTilemapCell,
  resizeTilemapInDocument,
  resolveTileDefinitionSourceAssetId,
  setDocumentTilemap,
  type GridConfig,
  type Id,
  type ProjectDocument,
  type TileRotation,
  type TilemapCell,
  type TilemapCellPlacement,
  type TilemapProjectData,
  type TilesetAsset,
  type TilesetSlicingMode,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { canvasToGridCell } from '../../grid/gridGeometry'
import { Icon } from '../../icons'
import { useStudioLocale, useStudioText } from '../../localeContext'
import { downloadBlob } from '../../export'
import { isEditableInputTag } from '../../hooks/useKeyboardShortcuts'
import {
  fitContentView,
  nextZoomStep,
  useContentZoomGestures,
  zoomContentTowardPointer,
} from '../../canvas/canvasZoom'
import { CanvasZoomBar } from './CanvasZoomBar'
import { getTilesetDisplayDefinitions, decodeTilesetSourceRgba } from '../../tilemap/tileBitmapCache'
import {
  computeNineSlicePlacements,
  eraseTerrainCellsInDocument,
  floodFillTerrainInDocument,
  getCellTerrainId,
  paintNineSliceRectInDocument,
  paintTerrainCellsInDocument,
  previewTerrainPlacements,
  reapplyAutotileSelectionInDocument,
  rectTerrainInDocument,
  refreshTerrainNeighborsInDocument,
  resolveDefinitionTerrainRule,
  resolveTilesetTerrains,
  setSelectionManualOverrideInDocument,
} from '../../tilemap/terrainRules'
import {
  buildTilemapExportJson,
  computeTileRectPlacements,
  copyTilemapSelection,
  createTilesetFromClassic2D,
  createTilesetFromRgbaSource,
  createTilesetsFromRgbaSources,
  deleteTilemapSelection,
  type RgbaTilesetImportInput,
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
import { TilesetSlicerDrawer, decodeTilesetImageFileToRgba } from './TilesetSlicerDrawer'
import { TilePropertiesPopover } from './TilePropertiesPopover'
import { useTilesetSourceViewport } from './TilesetSourcePreviewCanvas'
import { AutotileDrawer } from './AutotileDrawer'
import { TilePalettePanel } from './TilePalettePanel'
import { TilemapLayersPanel } from './TilemapLayersPanel'
import { StudioContextMenu } from '../../contextMenu/StudioContextMenu'
import { buildTilemapCanvasContextMenu } from '../../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  isEditableContextTarget,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../../contextMenu/contextMenuTypes'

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
  readonly activeLayerId: Id
  readonly checkerLight: boolean
  readonly isMobileWorkspace: boolean
  readonly suspended?: boolean
  readonly gridConfig?: GridConfig
  readonly onUpdateGridConfig?: (next: GridConfig) => void
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onNotify: (msg: string) => void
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
  activeLayerId,
  checkerLight,
  isMobileWorkspace,
  suspended = false,
  gridConfig,
  onUpdateGridConfig,
  onCommitDocument,
  onNotify,
}: TilemapWorkspaceProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const [canvasContextMenu, setCanvasContextMenu] = useState<ContextMenuRequest | null>(null)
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

  const baseTilemap = useMemo(() => getStableTilemap(displayDoc), [displayDoc, getStableTilemap])
  const tilesets = useMemo(
    () => Object.values(displayDoc.tilesets ?? {}) as TilesetAsset[],
    [displayDoc.tilesets],
  )

  const [selectedTilesetId, setSelectedTilesetId] = useState<Id | null>(
    () => baseTilemap.activeTilesetId ?? tilesets[0]?.id ?? null,
  )

  const withMaterializedTilemap = useCallback(
    (doc: ProjectDocument, activeTsOverride?: Id | null): ProjectDocument => {
      const targetTsId = activeTsOverride ?? selectedTilesetId
      if (doc.tilemap !== undefined) {
        if (targetTsId && doc.tilesets?.[targetTsId] && doc.tilemap.activeTilesetId !== targetTsId) {
          return setDocumentTilemap(doc, { ...doc.tilemap, activeTilesetId: targetTsId })
        }
        return doc
      }
      const tm = getStableTilemap(doc)
      return setDocumentTilemap(doc, {
        ...tm,
        ...(targetTsId && doc.tilesets?.[targetTsId] ? { activeTilesetId: targetTsId } : {}),
      })
    },
    [getStableTilemap, selectedTilesetId],
  )
  const [selectedTileIds, setSelectedTileIds] = useState<readonly Id[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  // Compact attached palette & contextual drawer state
  const [paletteWidth, setPaletteWidth] = useState(252)
  const [paletteCollapsed, setPaletteCollapsed] = useState(false)
  const [sourcePreviewOpen, setSourcePreviewOpen] = useState(true)
  const [mobilePaletteView, setMobilePaletteView] = useState<'tiles' | 'sheet'>('tiles')
  const [desktopLayersOpen, setDesktopLayersOpen] = useState(true)
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false)
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true)
  const [slicerOpen, setSlicerOpen] = useState(false)
  const [tilePropsOpen, setTilePropsOpen] = useState(false)
  const [autotileOpen, setAutotileOpen] = useState(false)

  const [activeTool, setActiveTool] = useState<TilemapToolId>('brush')
  const [activeTerrainId, setActiveTerrainId] = useState<Id | null>(null)
  const [terrainSubMode, setTerrainSubMode] = useState<'paint' | 'rect' | 'fill' | 'erase'>('paint')
  const [connectMapEdges, setConnectMapEdges] = useState(false)
  const [rectMode, setRectMode] = useState<'fill' | 'nineSlice'>('fill')
  const [activeNineSliceId, setActiveNineSliceId] = useState<Id | null>(null)
  const [brushFlipX, setBrushFlipX] = useState(false)
  const [brushFlipY, setBrushFlipY] = useState(false)
  const [brushRotation, setBrushRotation] = useState<TileRotation>(0)
  const [brushTranspose, setBrushTranspose] = useState(false)
  const [brushAlternativeId, setBrushAlternativeId] = useState<Id | undefined>(undefined)
  const [paintLayerMode, setPaintLayerMode] = useState<'replace' | 'stack'>('replace')
  const [showGrid, setShowGrid] = useState(() => baseTilemap.gridVisible ?? true)
  const [localGridConfig, setLocalGridConfig] = useState<GridConfig>(
    () => gridConfig ?? DEFAULT_GRID_CONFIG,
  )
  const effectiveGridConfig = gridConfig ?? localGridConfig
  const updateEffectiveGrid = useCallback(
    (next: GridConfig) => {
      const normalized = normalizeGridConfig(next)
      if (onUpdateGridConfig) {
        onUpdateGridConfig(normalized)
      } else {
        setLocalGridConfig(normalized)
      }
    },
    [onUpdateGridConfig],
  )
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

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const pendingUploadModeRef = useRef<TilesetSlicingMode>('grid')
  const triggerTilesetUpload = (mode: TilesetSlicingMode = 'grid') => {
    pendingUploadModeRef.current = mode
    uploadInputRef.current?.click()
  }
  const spaceDownRef = useRef(false)
  const touchPendingTapRef = useRef<{
    readonly pointerId: number
    readonly kind: 'paste' | 'eyedropper' | 'fill' | 'terrain-fill'
    readonly col: number
    readonly row: number
    readonly startX: number
    readonly startY: number
    moved: boolean
  } | null>(null)
  const strokeRef = useRef<
    | {
        readonly mode: 'paint' | 'erase'
        readonly pointerId: number
        readonly layerId: Id
        readonly cellValue: TilemapCell | null
        readonly paintLayerMode: 'replace' | 'stack'
        readonly visitedKeys: Set<string>
        readonly coords: Array<{ readonly col: number; readonly row: number }>
        lastCol: number
        lastRow: number
        workingDoc: ProjectDocument
        changed: boolean
      }
    | {
        readonly mode: 'terrain' | 'terrain-erase'
        readonly pointerId: number
        readonly layerId: Id
        readonly tilesetId: Id
        lastCol: number
        lastRow: number
        workingDoc: ProjectDocument
        changed: boolean
      }
    | {
        readonly mode: 'rect' | 'terrain-rect' | 'select'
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

  const terrains = useMemo(
    () => resolveTilesetTerrains(resolvedTileset),
    [resolvedTileset],
  )
  const resolvedTerrainId = useMemo(
    () =>
      activeTerrainId && terrains.some((tr) => tr.id === activeTerrainId)
        ? activeTerrainId
        : terrains[0]?.id ?? null,
    [activeTerrainId, terrains],
  )
  const nineSlices = useMemo(
    () => resolvedTileset?.nineSlices ?? [],
    [resolvedTileset?.nineSlices],
  )
  const resolvedNineSliceId = useMemo(
    () =>
      activeNineSliceId && nineSlices.some((ns) => ns.id === activeNineSliceId)
        ? activeNineSliceId
        : nineSlices[0]?.id ?? null,
    [activeNineSliceId, nineSlices],
  )
  const hasAuthoredTerrain = useMemo(
    () =>
      Boolean(
        resolvedTileset &&
          terrains.length > 0 &&
          (resolvedTileset.definitions ?? []).some(
            (def) => resolveDefinitionTerrainRule(def, terrains) !== null,
          ),
      ),
    [resolvedTileset, terrains],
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

  // Preserve active tile selection whenever definitions change cleanly
  useEffect(() => {
    if (paletteDefs.length === 0) {
      if (selectedTileIds.length > 0) setSelectedTileIds([])
      setTilePropsOpen(false)
      return
    }
    const valid = selectedTileIds.filter((id) => paletteDefs.some((d) => d.id === id))
    if (valid.length === 0) {
      setSelectedTileIds([paletteDefs[0]!.id])
    } else if (valid.length !== selectedTileIds.length) {
      setSelectedTileIds(valid)
    }
  }, [paletteDefs, selectedTileIds])

  const selectedTileId = selectedTileIds[selectedTileIds.length - 1] ?? null
  const activeTileDef = useMemo(
    () => (selectedTileId ? paletteDefs.find((d) => d.id === selectedTileId) ?? null : null),
    [paletteDefs, selectedTileId],
  )

  const activeLayer = useMemo(
    () =>
      baseTilemap.layers.find((l) => l.id === baseTilemap.activeLayerId) ??
      baseTilemap.layers[0]!,
    [baseTilemap.layers, baseTilemap.activeLayerId],
  )

  useEffect(() => {
    if (
      brushAlternativeId !== undefined &&
      !activeTileDef?.alternatives?.some((alt) => alt.id === brushAlternativeId)
    ) {
      setBrushAlternativeId(undefined)
    }
  }, [activeTileDef, brushAlternativeId])

  const activeBrushCell = useMemo<TilemapCell | null>(() => {
    if (!resolvedTileset || !selectedTileId) return null
    return {
      tilesetId: resolvedTileset.id,
      tileId: selectedTileId,
      flipX: brushFlipX,
      flipY: brushFlipY,
      rotation: brushRotation,
      ...(brushTranspose ? { transpose: true } : {}),
      ...(brushAlternativeId !== undefined ? { alternativeId: brushAlternativeId } : {}),
    }
  }, [
    resolvedTileset,
    selectedTileId,
    brushFlipX,
    brushFlipY,
    brushRotation,
    brushTranspose,
    brushAlternativeId,
  ])

  const sourceAsset = useMemo(() => {
    if (!resolvedTileset) return null
    const sourceAssetId = resolveTileDefinitionSourceAssetId(resolvedTileset, activeTileDef)
    if (!sourceAssetId) return null
    return displayDoc.tilesetSources?.[sourceAssetId] ?? null
  }, [activeTileDef, displayDoc.tilesetSources, resolvedTileset])

  const decodedSource = useMemo(
    () => (sourceAsset ? decodeTilesetSourceRgba(sourceAsset) : null),
    [sourceAsset],
  )

  const sourcePreviewActive =
    !suspended &&
    Boolean(resolvedTileset) &&
    (isMobileWorkspace
      ? mobileSheetOpen && mobilePaletteView === 'sheet'
      : !paletteCollapsed && sourcePreviewOpen)

  const paletteSourceViewport = useTilesetSourceViewport({
    enabled: sourcePreviewActive,
    sourceWidth: decodedSource?.width ?? 0,
    sourceHeight: decodedSource?.height ?? 0,
    fitTriggerKey: sourceAsset?.id ?? null,
    padding: 8,
  })

  const totalNonEmptyCells = useMemo(() => {
    let total = 0
    for (const layer of baseTilemap.layers) {
      for (const chunk of Object.values(layer.chunks)) {
        for (let i = 0; i < chunk.indices.length; i += 1) {
          if ((chunk.indices[i] ?? 0) > 0) total += 1
        }
      }
    }
    return total
  }, [baseTilemap.layers])

  const handleSelectTileFromPalette = useCallback(
    (tileId: Id, shiftKey: boolean, source: 'palette' | 'sheet' = 'palette') => {
      if (shiftKey) {
        setSelectedTileIds((prev) =>
          prev.includes(tileId)
            ? prev.length > 1
              ? prev.filter((id) => id !== tileId)
              : prev
            : [...prev, tileId],
        )
      } else {
        setSelectedTileIds([tileId])
      }
      if (activeTool === 'eraser' || activeTool === 'pan' || activeTool === 'eyedropper') {
        setActiveTool('brush')
      }
      if (source === 'palette') {
        const def = paletteDefs.find((d) => d.id === tileId)
        if (def && sourcePreviewActive) {
          paletteSourceViewport.ensureRectVisible(def)
        }
      } else if (source === 'sheet' && typeof document !== 'undefined') {
        requestAnimationFrame(() => {
          const card = document.querySelector(
            `[data-testid="tm-ws-tile-grid"] [data-tile-id="${tileId}"]`,
          )
          card?.scrollIntoView({ block: 'nearest' })
        })
      }
    },
    [activeTool, paletteDefs, paletteSourceViewport, sourcePreviewActive],
  )

  const handleSelectTilesetId = useCallback((nextId: Id | null) => {
    setSelectedTilesetId(nextId)
  }, [])

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (selectedFiles.length === 0) return

    const files =
      selectedFiles.length > 1
        ? [...selectedFiles].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
          )
        : selectedFiles

    const settled = await Promise.allSettled(
      files.map(async (file): Promise<RgbaTilesetImportInput> => {
        const { rgba, width, height } = await decodeTilesetImageFileToRgba(file)
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'Spritesheet'
        return {
          name: baseName,
          sourceName: file.name,
          rgba,
          width,
          height,
        }
      }),
    )

    const entries: RgbaTilesetImportInput[] = []
    let failedCount = 0
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') entries.push(outcome.value)
      else failedCount += 1
    }

    if (entries.length === 0) {
      onNotify(t('tsw.toast.importFailed'))
      return
    }

    const importMode = pendingUploadModeRef.current
    pendingUploadModeRef.current = 'grid'
    const defaultW = resolvedTileset?.slicing?.tileWidth ?? 16
    const defaultH = resolvedTileset?.slicing?.tileHeight ?? 16
    const result = createTilesetsFromRgbaSources(documentModel, entries, {
      slicingMode: importMode,
      slicing: {
        tileWidth: defaultW,
        tileHeight: defaultH,
        offsetX: 0,
        offsetY: 0,
        spacingX: 0,
        spacingY: 0,
        skipEmpty: true,
      },
      transparentColor: resolvedTileset?.transparentColor ?? null,
    })

    const firstTs = result.tilesets[0]
    if (!firstTs) {
      onNotify(t('tsw.toast.importFailed'))
      return
    }

    const nextDoc = withMaterializedTilemap(result.document, firstTs.id)
    const historyLabel =
      result.tilesets.length === 1
        ? `Import tileset ${firstTs.name}`
        : `Import ${result.tilesets.length} tilesets`
    onCommitDocument(nextDoc, historyLabel)
    setSelectedTilesetId(firstTs.id)
    if (firstTs.definitions?.[0]) {
      setSelectedTileIds([firstTs.definitions[0].id])
    }
    if (activeTool === 'eraser' || activeTool === 'pan' || activeTool === 'eyedropper') {
      setActiveTool('brush')
    }
    if (result.tilesets.length === 1) {
      onNotify(t('tsw.toast.importedSheet', { name: firstTs.name, count: result.totalTiles }))
    } else {
      onNotify(
        t('tsw.toast.importedMultipleSheets', {
          sets: result.tilesets.length,
          count: result.totalTiles,
        }),
      )
    }
    if (failedCount > 0) {
      onNotify(t('tsw.toast.importFailed'))
    }
  }

  const handleCreateFrom2D = () => {
    const defaultW = resolvedTileset?.slicing?.tileWidth ?? 16
    const defaultH = resolvedTileset?.slicing?.tileHeight ?? 16
    const result = createTilesetFromClassic2D(documentModel, {
      mode: 'composite',
      activeLayerId,
      slicing: {
        tileWidth: defaultW,
        tileHeight: defaultH,
        offsetX: 0,
        offsetY: 0,
        spacingX: 0,
        spacingY: 0,
        skipEmpty: true,
      },
    })
    const nextDoc = withMaterializedTilemap(result.document, result.tileset.id)
    onCommitDocument(nextDoc, t('tmw.history.captureFrom2d'))
    setSelectedTilesetId(result.tileset.id)
    const count = result.tileset.definitions?.length ?? 0
    if (result.tileset.definitions?.[0]) {
      setSelectedTileIds([result.tileset.definitions[0].id])
    }
    if (activeTool === 'eraser' || activeTool === 'pan' || activeTool === 'eyedropper') {
      setActiveTool('brush')
    }
    onNotify(t('tsw.toast.captured2d', { count }))
  }

  const handleCreateEmptyTileset = (tileW = 16, tileH = 16) => {
    const safeW = Math.max(1, tileW)
    const safeH = Math.max(1, tileH)
    const blankRgba = new Uint8ClampedArray(safeW * 4 * safeH * 4 * 4)
    const name = t('tsw.defaultTilesetName', { n: tilesets.length + 1 })
    const result = createTilesetFromRgbaSource(documentModel, {
      name,
      sourceName: `${name.toLowerCase().replace(/\s+/g, '_')}.png`,
      rgba: blankRgba,
      width: safeW * 4,
      height: safeH * 4,
      slicing: {
        tileWidth: safeW,
        tileHeight: safeH,
        skipEmpty: false,
      },
    })
    const nextDoc = withMaterializedTilemap(result.document, result.tileset.id)
    onCommitDocument(nextDoc, t('tmw.history.createEmptySet', { name }))
    setSelectedTilesetId(result.tileset.id)
    if (result.tileset.definitions?.[0]) {
      setSelectedTileIds([result.tileset.definitions[0].id])
    }
    onNotify(t('tsw.toast.emptyCreated', { name }))
  }

  const pinchingRef = useRef(false)
  const suspendedRef = useRef(suspended)
  suspendedRef.current = suspended

  const applyZoomAt = useCallback(
    (nextZoom: number, pointer?: { x: number; y: number }) => {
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
    },
    [baseTilemap.columns, baseTilemap.rows, baseTilemap.tileWidth, baseTilemap.tileHeight, pan, zoom],
  )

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

  const cancelActiveStroke = useCallback(() => {
    strokeRef.current = null
    touchPendingTapRef.current = null
    setLiveDocOverride(null)
    setRectPreview(null)
    setMoveGhost(null)
    setHoverCell(null)
  }, [])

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
    onGestureStart: cancelActiveStroke,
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

  const previewPlacements = useMemo<TilemapCellPlacement[] | null>(() => {
    if (pasteArmed || !resolvedTileset) return null
    if (rectPreview) {
      if (activeTool === 'terrain' && terrainSubMode === 'rect' && hasAuthoredTerrain) {
        const coords: Array<{ readonly col: number; readonly row: number }> = []
        for (let r = rectPreview.row; r < rectPreview.row + rectPreview.height; r += 1) {
          for (let c = rectPreview.col; c < rectPreview.col + rectPreview.width; c += 1) {
            coords.push({ col: c, row: r })
          }
        }
        return previewTerrainPlacements(displayDoc, activeLayer.id, resolvedTileset.id, coords, {
          ...(resolvedTerrainId ? { terrainId: resolvedTerrainId } : {}),
          connectMapEdges,
        })
      }
      if (activeTool === 'rect' && rectMode === 'nineSlice' && resolvedNineSliceId) {
        const tpl = nineSlices.find((ns) => ns.id === resolvedNineSliceId)
        if (tpl) {
          return computeNineSlicePlacements(
            baseTilemap.columns,
            baseTilemap.rows,
            resolvedTileset.id,
            tpl,
            rectPreview.col,
            rectPreview.row,
            rectPreview.col + rectPreview.width - 1,
            rectPreview.row + rectPreview.height - 1,
          )
        }
      }
      return null
    }
    if (!hoverCell) return null
    if (activeTool === 'terrain' && hasAuthoredTerrain) {
      if (terrainSubMode === 'erase') {
        return [{ col: hoverCell.col, row: hoverCell.row, cell: null }]
      }
      if (terrainSubMode === 'paint' || terrainSubMode === 'fill') {
        return previewTerrainPlacements(
          displayDoc,
          activeLayer.id,
          resolvedTileset.id,
          [hoverCell],
          {
            ...(resolvedTerrainId ? { terrainId: resolvedTerrainId } : {}),
            connectMapEdges,
          },
        )
      }
    }
    return null
  }, [
    pasteArmed,
    resolvedTileset,
    rectPreview,
    activeTool,
    terrainSubMode,
    hasAuthoredTerrain,
    displayDoc,
    activeLayer.id,
    resolvedTerrainId,
    connectMapEdges,
    rectMode,
    resolvedNineSliceId,
    nineSlices,
    baseTilemap.columns,
    baseTilemap.rows,
    hoverCell,
  ])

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
          pasteArmed ||
          activeTool === 'pan' ||
          activeTool === 'eraser' ||
          activeTool === 'select' ||
          activeTool === 'move' ||
          activeTool === 'eyedropper' ||
          activeTool === 'terrain' ||
          (activeTool === 'rect' && rectMode === 'nineSlice')
            ? null
            : activeBrushCell,
        previewPlacements,
        highlightManualOverrides: activeTool === 'terrain',
        rectPreview,
        selection,
        moveGhost,
        pasteGhost:
          pasteArmed && clipboard && hoverCell
            ? { col: hoverCell.col, row: hoverCell.row, clipboard }
            : null,
        animationTimeMs: isPlayingAnim || animationTimeMs > 0 ? animationTimeMs : undefined,
        gridConfig: effectiveGridConfig,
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
    effectiveGridConfig,
    checkerLight,
    hoverCell,
    activeTool,
    rectMode,
    activeBrushCell,
    previewPlacements,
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

  const applyBrushTransformOp = useCallback(
    (op: 'flip-h' | 'flip-v' | 'rotate-cw' | 'transpose' | 'reset') => {
      if (op === 'reset') {
        setBrushFlipX(false)
        setBrushFlipY(false)
        setBrushRotation(0)
        setBrushTranspose(false)
        return
      }
      if (op === 'transpose') {
        setBrushTranspose((prev) => !prev)
        return
      }
      const next = composeTileTransformState(
        {
          flipX: brushFlipX,
          flipY: brushFlipY,
          rotation: brushRotation,
          transpose: brushTranspose,
        },
        op,
      )
      setBrushFlipX(next.flipX)
      setBrushFlipY(next.flipY)
      setBrushRotation(next.rotation)
      setBrushTranspose(false)
    },
    [brushFlipX, brushFlipY, brushRotation, brushTranspose],
  )

  const commitSelectionCopy = useCallback((): TilemapClipboard | null => {
    if (!selection) return null
    const docReady = withMaterializedTilemap(documentModel)
    const tm = ensureDocHasTilemap(docReady)
    const copied = copyTilemapSelection(docReady, tm.activeLayerId, selection)
    if (!copied) return null
    setClipboard(copied)
    onNotify(t('tmw.toast.copied', { w: copied.widthCols, h: copied.heightRows }))
    return copied
  }, [selection, documentModel, onNotify, t, withMaterializedTilemap])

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
    [selection, documentModel, onCommitDocument, onNotify, t, withMaterializedTilemap],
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
  }, [selection, documentModel, onCommitDocument, onNotify, t, withMaterializedTilemap])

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
    [clipboard, documentModel, onCommitDocument, onNotify, t, withMaterializedTilemap],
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
    [selection, documentModel, onCommitDocument, onNotify, t, withMaterializedTilemap],
  )

  const commitSelectionAutotileReapply = useCallback(() => {
    if (!selection) return
    const docReady = withMaterializedTilemap(documentModel)
    const tm = ensureDocHasTilemap(docReady)
    const layer = tm.layers.find((l) => l.id === tm.activeLayerId)
    if (!layer || layer.locked) {
      onNotify(t('tmw.toast.layerLocked'))
      return
    }
    const nextDoc = reapplyAutotileSelectionInDocument(docReady, layer.id, selection, {
      connectMapEdges,
    })
    if (nextDoc !== docReady) {
      onCommitDocument(nextDoc, t('tmw.history.autotileSelection'))
    }
  }, [selection, documentModel, connectMapEdges, onCommitDocument, onNotify, t, withMaterializedTilemap])

  const commitSelectionManualLock = useCallback(
    (locked: boolean) => {
      if (!selection) return
      const docReady = withMaterializedTilemap(documentModel)
      const tm = ensureDocHasTilemap(docReady)
      const layer = tm.layers.find((l) => l.id === tm.activeLayerId)
      if (!layer || layer.locked) {
        onNotify(t('tmw.toast.layerLocked'))
        return
      }
      const nextDoc = setSelectionManualOverrideInDocument(docReady, layer.id, selection, locked)
      if (nextDoc !== docReady) {
        onCommitDocument(
          nextDoc,
          locked ? t('tmw.history.lockTiles') : t('tmw.history.unlockTiles'),
        )
      }
    },
    [selection, documentModel, onCommitDocument, onNotify, t, withMaterializedTilemap],
  )

  // Scoped keyboard shortcuts for unified Tilemap & Tileset workspace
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
        if (e.key === 'Escape') {
          target.blur()
        }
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
        if (tilePropsOpen) {
          setTilePropsOpen(false)
        } else if (autotileOpen) {
          setAutotileOpen(false)
        } else if (slicerOpen) {
          setSlicerOpen(false)
        } else if (mobileLayersOpen) {
          setMobileLayersOpen(false)
        } else if (pasteArmed) {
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

    const onBlur = () => {
      spaceDownRef.current = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [
    selection,
    clipboard,
    hoverCell,
    pasteArmed,
    tilePropsOpen,
    autotileOpen,
    slicerOpen,
    mobileLayersOpen,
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

  const handleResizerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (isMobileWorkspace || paletteCollapsed) return
    e.preventDefault()
    const startX = e.clientX
    const baseWidth = paletteWidth
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(192, Math.min(400, Math.round(baseWidth + (ev.clientX - startX))))
      setPaletteWidth(next)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    const vp = viewportRef.current
    if (!vp) return
    touchPendingTapRef.current = null
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return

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
      if (e.pointerType === 'touch') {
        touchPendingTapRef.current = {
          pointerId: e.pointerId,
          kind: 'paste',
          col: cellPt.col,
          row: cellPt.row,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        return
      }
      stampClipboardAt(cellPt.col, cellPt.row)
      return
    }

    if (activeTool === 'eyedropper') {
      if (e.pointerType === 'touch') {
        touchPendingTapRef.current = {
          pointerId: e.pointerId,
          kind: 'eyedropper',
          col: cellPt.col,
          row: cellPt.row,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        return
      }
      const hit = findTopVisibleCellAt(baseTilemap, activeLayer.id, cellPt.col, cellPt.row)
      if (hit) {
        setSelectedTilesetId(hit.tilesetId)
        setSelectedTileIds([hit.tileId])
        setBrushFlipX(hit.flipX)
        setBrushFlipY(hit.flipY)
        setBrushRotation(hit.rotation)
        setBrushTranspose(Boolean(hit.transpose))
        setBrushAlternativeId(hit.alternativeId)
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
      setSelection(
        normalizeTilemapSelection(
          cellPt.col,
          cellPt.row,
          cellPt.col,
          cellPt.row,
          baseTilemap.columns,
          baseTilemap.rows,
        ),
      )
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
      if (e.pointerType === 'touch') {
        touchPendingTapRef.current = {
          pointerId: e.pointerId,
          kind: 'fill',
          col: cellPt.col,
          row: cellPt.row,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        return
      }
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
      if (rectMode === 'nineSlice') {
        if (!resolvedTileset || !resolvedNineSliceId) {
          setAutotileOpen(true)
          return
        }
      } else if (!activeBrushCell) {
        return
      }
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
        onNotify(t('tmw.autotile.noRulesToast'))
        setAutotileOpen(true)
        return
      }
      const docReady = withMaterializedTilemap(documentModel)
      const terrainOpts = {
        ...(resolvedTerrainId ? { terrainId: resolvedTerrainId } : {}),
        connectMapEdges,
      }

      if (terrainSubMode === 'fill') {
        if (e.pointerType === 'touch') {
          touchPendingTapRef.current = {
            pointerId: e.pointerId,
            kind: 'terrain-fill',
            col: cellPt.col,
            row: cellPt.row,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          return
        }
        const filled = floodFillTerrainInDocument(
          docReady,
          activeLayer.id,
          resolvedTileset.id,
          cellPt.col,
          cellPt.row,
          terrainOpts,
        )
        if (filled.document !== docReady) {
          onCommitDocument(filled.document, t('tmw.history.terrainFill'))
        }
        return
      }

      if (terrainSubMode === 'rect') {
        strokeRef.current = {
          mode: 'terrain-rect',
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

      if (terrainSubMode === 'erase') {
        const nextDoc = eraseTerrainCellsInDocument(
          docReady,
          activeLayer.id,
          [{ col: cellPt.col, row: cellPt.row }],
          { connectMapEdges },
        )
        strokeRef.current = {
          mode: 'terrain-erase',
          pointerId: e.pointerId,
          layerId: activeLayer.id,
          tilesetId: resolvedTileset.id,
          lastCol: cellPt.col,
          lastRow: cellPt.row,
          workingDoc: nextDoc,
          changed: nextDoc !== docReady,
        }
        setLiveDocOverride(nextDoc)
        e.currentTarget.setPointerCapture(e.pointerId)
        return
      }

      const painted = paintTerrainCellsInDocument(
        docReady,
        activeLayer.id,
        resolvedTileset.id,
        [{ col: cellPt.col, row: cellPt.row }],
        terrainOpts,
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
    const baseStampCell = isErase ? null : activeBrushCell
    if (!isErase && !baseStampCell) return

    const activePaintMode = paintLayerMode
    const prepareCellAt = (doc: ProjectDocument, col: number, row: number): TilemapCell | null => {
      if (!baseStampCell) return null
      const ts = doc.tilesets?.[baseStampCell.tilesetId]
      const stampDef = ts?.definitions?.find((d) => d.id === baseStampCell.tileId)
      const tsTerrains = resolveTilesetTerrains(ts)
      const stampRule = stampDef ? resolveDefinitionTerrainRule(stampDef, tsTerrains) : null
      const layerObj = doc.tilemap?.layers.find((l) => l.id === activeLayer.id)
      const existing = layerObj
        ? getTilemapCellFromLayer(layerObj, col, row, doc.tilemap?.chunkSize ?? 16)
        : null
      const existingTerrain = existing
        ? getCellTerrainId(existing, doc.tilesets?.[existing.tilesetId])
        : null
      const effectiveTerrainId = stampRule?.terrainId ?? existingTerrain
      const stampedCell: TilemapCell = effectiveTerrainId
        ? {
            ...baseStampCell,
            terrainId: effectiveTerrainId,
            manualOverride: true,
          }
        : baseStampCell
      if (activePaintMode === 'stack' && existing !== null) {
        return pushOverlayToTilemapCell(existing, stampedCell)
      }
      return stampedCell
    }

    const docReady = withMaterializedTilemap(documentModel)
    const pt = { col: cellPt.col, row: cellPt.row }
    let nextDoc = applyTilemapCellEditsInDocument(docReady, activeLayer.id, [
      { col: pt.col, row: pt.row, cell: prepareCellAt(docReady, pt.col, pt.row) },
    ])
    if (isErase && nextDoc !== docReady) {
      nextDoc = refreshTerrainNeighborsInDocument(nextDoc, activeLayer.id, [pt], {
        connectMapEdges,
      })
    }
    const changed = nextDoc !== docReady
    strokeRef.current = {
      mode: isErase ? 'erase' : 'paint',
      pointerId: e.pointerId,
      layerId: activeLayer.id,
      cellValue: baseStampCell,
      paintLayerMode: activePaintMode,
      visitedKeys: new Set([`${pt.col},${pt.row}`]),
      coords: [pt],
      lastCol: cellPt.col,
      lastRow: cellPt.row,
      workingDoc: nextDoc,
      changed,
    }
    setLiveDocOverride(nextDoc)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    const pendingTap = touchPendingTapRef.current
    if (pendingTap && pendingTap.pointerId === e.pointerId && !pendingTap.moved) {
      if (Math.hypot(e.clientX - pendingTap.startX, e.clientY - pendingTap.startY) > 10) {
        pendingTap.moved = true
      }
    }
    const hover = e.pointerType === 'touch' ? null : clientPointToCell(e.clientX, e.clientY)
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

    if (stroke.mode === 'rect' || stroke.mode === 'terrain-rect') {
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
        {
          ...(resolvedTerrainId ? { terrainId: resolvedTerrainId } : {}),
          connectMapEdges,
        },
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

    if (stroke.mode === 'terrain-erase') {
      if (clamped.col === stroke.lastCol && clamped.row === stroke.lastRow) return
      const pts = stepTileCellsBresenham(stroke.lastCol, stroke.lastRow, clamped.col, clamped.row)
      const nextDoc = eraseTerrainCellsInDocument(stroke.workingDoc, stroke.layerId, pts, {
        connectMapEdges,
      })
      if (nextDoc !== stroke.workingDoc) {
        stroke.workingDoc = nextDoc
        stroke.changed = true
        setLiveDocOverride(nextDoc)
      }
      stroke.lastCol = clamped.col
      stroke.lastRow = clamped.row
      return
    }

    // Paint / erase Bresenham stroke interpolation
    if (stroke.mode !== 'paint' && stroke.mode !== 'erase') return
    if (clamped.col === stroke.lastCol && clamped.row === stroke.lastRow) return
    const rawPts = stepTileCellsBresenham(stroke.lastCol, stroke.lastRow, clamped.col, clamped.row)
    const pts =
      stroke.mode === 'paint' && stroke.paintLayerMode === 'stack'
        ? rawPts.filter((pt) => {
            const key = `${pt.col},${pt.row}`
            if (stroke.visitedKeys.has(key)) return false
            stroke.visitedKeys.add(key)
            return true
          })
        : rawPts
    if (pts.length > 0) {
      const edits: TilemapCellPlacement[] = pts.map((pt) => {
        if (stroke.mode === 'erase' || !stroke.cellValue) {
          return { col: pt.col, row: pt.row, cell: null }
        }
        const ts = stroke.workingDoc.tilesets?.[stroke.cellValue.tilesetId]
        const stampDef = ts?.definitions?.find((d) => d.id === stroke.cellValue!.tileId)
        const tsTerrains = resolveTilesetTerrains(ts)
        const stampRule = stampDef ? resolveDefinitionTerrainRule(stampDef, tsTerrains) : null
        const layerObj = stroke.workingDoc.tilemap?.layers.find((l) => l.id === stroke.layerId)
        const existing = layerObj
          ? getTilemapCellFromLayer(
              layerObj,
              pt.col,
              pt.row,
              stroke.workingDoc.tilemap?.chunkSize ?? 16,
            )
          : null
        const existingTerrain = existing
          ? getCellTerrainId(existing, stroke.workingDoc.tilesets?.[existing.tilesetId])
          : null
        const effectiveTerrainId = stampRule?.terrainId ?? existingTerrain
        const stampedCell: TilemapCell = effectiveTerrainId
          ? { ...stroke.cellValue, terrainId: effectiveTerrainId, manualOverride: true }
          : stroke.cellValue
        if (stroke.paintLayerMode === 'stack' && existing !== null) {
          return {
            col: pt.col,
            row: pt.row,
            cell: pushOverlayToTilemapCell(existing, stampedCell),
          }
        }
        return {
          col: pt.col,
          row: pt.row,
          cell: stampedCell,
        }
      })
      let updated = applyTilemapCellEditsInDocument(stroke.workingDoc, stroke.layerId, edits)
      if (stroke.mode === 'erase' && updated !== stroke.workingDoc) {
        updated = refreshTerrainNeighborsInDocument(updated, stroke.layerId, pts, {
          connectMapEdges,
        })
      }
      if (updated !== stroke.workingDoc) {
        stroke.workingDoc = updated
        stroke.changed = true
        setLiveDocOverride(updated)
      }
      stroke.coords.push(...pts)
    }
    stroke.lastCol = clamped.col
    stroke.lastRow = clamped.row
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>, cancelled = false) => {
    if (e.pointerType === 'touch') {
      setHoverCell(null)
    }
    const pendingTap = touchPendingTapRef.current
    if (pendingTap && pendingTap.pointerId === e.pointerId) {
      touchPendingTapRef.current = null
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // Ignore capture errors
      }
      if (!cancelled && !pinchingRef.current && !pendingTap.moved) {
        if (pendingTap.kind === 'paste' && clipboard) {
          stampClipboardAt(pendingTap.col, pendingTap.row)
        } else if (pendingTap.kind === 'eyedropper') {
          const hit = findTopVisibleCellAt(baseTilemap, activeLayer.id, pendingTap.col, pendingTap.row)
          if (hit) {
            setSelectedTilesetId(hit.tilesetId)
            setSelectedTileIds([hit.tileId])
            setBrushFlipX(hit.flipX)
            setBrushFlipY(hit.flipY)
            setBrushRotation(hit.rotation)
            setBrushTranspose(Boolean(hit.transpose))
            setBrushAlternativeId(hit.alternativeId)
            setActiveTool('brush')
          }
        } else if (pendingTap.kind === 'fill' && activeBrushCell) {
          const docReady = withMaterializedTilemap(documentModel)
          const filled = floodFillTilemapLayer(
            docReady,
            activeLayer.id,
            pendingTap.col,
            pendingTap.row,
            activeBrushCell,
          )
          if (filled !== docReady) {
            onCommitDocument(filled, t('tmw.history.fill'))
          }
        } else if (pendingTap.kind === 'terrain-fill' && resolvedTileset) {
          const docReady = withMaterializedTilemap(documentModel)
          const filled = floodFillTerrainInDocument(
            docReady,
            activeLayer.id,
            resolvedTileset.id,
            pendingTap.col,
            pendingTap.row,
            {
              ...(resolvedTerrainId ? { terrainId: resolvedTerrainId } : {}),
              connectMapEdges,
            },
          )
          if (filled.document !== docReady) {
            onCommitDocument(filled.document, t('tmw.history.terrainFill'))
          }
        }
      }
      return
    }

    const stroke = strokeRef.current
    if (!stroke || stroke.pointerId !== e.pointerId) return
    strokeRef.current = null

    if (stroke.mode === 'pan' || stroke.mode === 'select') {
      return
    }

    if (stroke.mode === 'terrain-rect') {
      setRectPreview(null)
      if (cancelled || !resolvedTileset) return
      const docReady = withMaterializedTilemap(documentModel)
      const res = rectTerrainInDocument(
        docReady,
        activeLayer.id,
        resolvedTileset.id,
        stroke.startCol,
        stroke.startRow,
        stroke.endCol,
        stroke.endRow,
        {
          ...(resolvedTerrainId ? { terrainId: resolvedTerrainId } : {}),
          connectMapEdges,
        },
      )
      if (res.document !== docReady) {
        onCommitDocument(res.document, t('tmw.history.terrainRect'))
      }
      return
    }

    if (stroke.mode === 'rect') {
      setRectPreview(null)
      if (cancelled) return
      const docReady = withMaterializedTilemap(documentModel)
      if (rectMode === 'nineSlice' && resolvedTileset && resolvedNineSliceId) {
        const nextDoc = paintNineSliceRectInDocument(
          docReady,
          activeLayer.id,
          resolvedTileset.id,
          resolvedNineSliceId,
          stroke.startCol,
          stroke.startRow,
          stroke.endCol,
          stroke.endRow,
        )
        if (nextDoc !== docReady) {
          onCommitDocument(nextDoc, t('tmw.history.nineSlice'))
        }
        return
      }
      if (!activeBrushCell) return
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
    if (
      stroke.mode !== 'paint' &&
      stroke.mode !== 'erase' &&
      stroke.mode !== 'terrain' &&
      stroke.mode !== 'terrain-erase'
    ) {
      return
    }
    let finalDoc = stroke.workingDoc
    if (!cancelled && stroke.mode === 'paint' && stroke.changed) {
      finalDoc = refreshTerrainNeighborsInDocument(finalDoc, stroke.layerId, stroke.coords, {
        connectMapEdges,
      })
    }
    const didChange = stroke.changed
    setLiveDocOverride(null)
    if (!cancelled && (didChange || documentModel.tilemap === undefined)) {
      onCommitDocument(
        finalDoc,
        stroke.mode === 'erase'
          ? t('tmw.history.erase')
          : stroke.mode === 'terrain-erase'
            ? t('tmw.history.terrainErase')
            : stroke.mode === 'terrain'
              ? t('tmw.history.terrainPaint')
              : t('tmw.history.paint'),
      )
    }
  }

  const handleApplyMapResize = (overrideTileSize?: number) => {
    const nextTW = overrideTileSize ?? tileWInput
    const nextTH = overrideTileSize ?? tileHInput
    const docReady = withMaterializedTilemap(documentModel)
    const resized = resizeTilemapInDocument(docReady, {
      columns: colsInput,
      rows: rowsInput,
      tileWidth: nextTW,
      tileHeight: nextTH,
    })
    onCommitDocument(resized, t('tmw.history.resizeMap'))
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

  const toolButtons: ReadonlyArray<
    readonly [TilemapToolId, Parameters<typeof Icon>[0]['name'], string, string]
  > = [
    ['brush', 'brush', `${t('tmw.tool.brush')} (B)`, 'tm-ws-tool-brush'],
    ['terrain', 'wand', `${t('tmw.tool.terrain')} (T)`, 'tm-ws-tool-terrain'],
    ['eraser', 'eraser', `${t('tmw.tool.eraser')} (E)`, 'tm-ws-tool-eraser'],
    ['rect', 'rect', `${t('tmw.tool.rect')} (U)`, 'tm-ws-tool-rect'],
    ['fill', 'fill', `${t('tmw.tool.fill')} (G)`, 'tm-ws-tool-fill'],
    ['eyedropper', 'eyedropper', `${t('tmw.tool.eyedropper')} (I)`, 'tm-ws-tool-eyedropper'],
    ['select', 'selection', `${t('tmw.tool.select')} (M)`, 'tm-ws-tool-select'],
    ['move', 'move', `${t('tmw.tool.move')} (V)`, 'tm-ws-tool-move'],
    ['pan', 'hand', t('tmw.tool.pan'), 'tm-ws-tool-pan'],
  ]

  const toggleSlicerDrawer = () => {
    setSlicerOpen((v) => {
      const next = !v
      if (next) {
        setTilePropsOpen(false)
        setAutotileOpen(false)
      }
      return next
    })
  }

  const toggleTilePropsPopover = () => {
    setTilePropsOpen((v) => {
      const next = !v
      if (next) {
        setSlicerOpen(false)
        setAutotileOpen(false)
      }
      return next
    })
  }

  const toggleAutotileDrawer = () => {
    setAutotileOpen((v) => {
      const next = !v
      if (next) {
        setSlicerOpen(false)
        setTilePropsOpen(false)
      }
      return next
    })
  }

  const palettePanel = (
    <TilePalettePanel
      isMobileWorkspace={isMobileWorkspace}
      displayDoc={displayDoc}
      tilesets={tilesets}
      resolvedTileset={resolvedTileset}
      paletteDefs={paletteDefs}
      filteredPaletteDefs={filteredPaletteDefs}
      selectedTileIds={selectedTileIds}
      activeTileDef={activeTileDef}
      activeBrushCell={activeBrushCell}
      searchQuery={searchQuery}
      paletteWidth={paletteWidth}
      paletteCollapsed={paletteCollapsed}
      sourcePreviewOpen={sourcePreviewOpen}
      sourcePreviewActive={sourcePreviewActive}
      decodedSource={decodedSource}
      paletteSourceViewport={paletteSourceViewport}
      checkerLight={checkerLight}
      mobileSheetOpen={mobileSheetOpen}
      mobilePaletteView={mobilePaletteView}
      autotileOpen={autotileOpen}
      slicerOpen={slicerOpen}
      tilePropsOpen={tilePropsOpen}
      activeTool={activeTool}
      rectMode={rectMode}
      terrains={terrains}
      resolvedTerrainId={resolvedTerrainId}
      nineSlices={nineSlices}
      resolvedNineSliceId={resolvedNineSliceId}
      brushFlipX={brushFlipX}
      brushFlipY={brushFlipY}
      brushRotation={brushRotation}
      brushTranspose={brushTranspose}
      brushAlternativeId={brushAlternativeId}
      paintLayerMode={paintLayerMode}
      onSearchQueryChange={setSearchQuery}
      onSelectTilesetId={handleSelectTilesetId}
      onSelectTileFromPalette={handleSelectTileFromPalette}
      onDoubleClickTile={(tileId) => {
        handleSelectTileFromPalette(tileId, false)
        setSlicerOpen(false)
        setTilePropsOpen(true)
      }}
      onSetPaletteCollapsed={setPaletteCollapsed}
      onSetSourcePreviewOpen={setSourcePreviewOpen}
      onSetMobileSheetOpen={setMobileSheetOpen}
      onSetMobilePaletteView={setMobilePaletteView}
      onToggleAutotileDrawer={toggleAutotileDrawer}
      onToggleSlicerDrawer={toggleSlicerDrawer}
      onToggleTilePropsPopover={toggleTilePropsPopover}
      onApplyBrushTransformOp={applyBrushTransformOp}
      onSelectAlternativeId={setBrushAlternativeId}
      onSetPaintLayerMode={setPaintLayerMode}
      onSelectQuickTerrain={(tid) => {
        setActiveTerrainId(tid)
        setTerrainSubMode('paint')
        setActiveTool('terrain')
      }}
      onSelectQuickNineSlice={(nid) => {
        setActiveNineSliceId(nid)
        setRectMode('nineSlice')
        setActiveTool('rect')
      }}
      onTriggerUpload={(mode) => triggerTilesetUpload(mode)}
      onCreateFrom2D={handleCreateFrom2D}
      onCreateEmptyTileset={() => handleCreateEmptyTileset(16, 16)}
      onResizerPointerDown={handleResizerPointerDown}
    />
  )

  const renderLayersPanel = (showCloseButton: boolean) => (
    <TilemapLayersPanel
      documentModel={documentModel}
      displayDoc={displayDoc}
      baseTilemap={baseTilemap}
      showCloseButton={showCloseButton}
      colsInput={colsInput}
      rowsInput={rowsInput}
      tileWInput={tileWInput}
      tileHInput={tileHInput}
      exportScale={exportScale}
      effectiveGridConfig={effectiveGridConfig}
      showGrid={showGrid}
      onColsInputChange={setColsInput}
      onRowsInputChange={setRowsInput}
      onTileWInputChange={setTileWInput}
      onTileHInputChange={setTileHInput}
      onExportScaleChange={setExportScale}
      onUpdateEffectiveGrid={updateEffectiveGrid}
      onShowGrid={setShowGrid}
      onApplyMapResize={handleApplyMapResize}
      onExportPng={handleExportPng}
      onExportJson={handleExportJson}
      withMaterializedTilemap={withMaterializedTilemap}
      onCommitDocument={onCommitDocument}
      onClose={showCloseButton ? () => setMobileLayersOpen(false) : undefined}
    />
  )

  useEffect(() => {
    if (suspended || tilePropsOpen || autotileOpen || slicerOpen) {
      setCanvasContextMenu(null)
    }
  }, [suspended, tilePropsOpen, autotileOpen, slicerOpen])

  const openTilemapCanvasContextMenu = (
    anchor: ContextMenuAnchor,
    cellPt: { readonly col: number; readonly row: number } | null,
    returnFocusTo: HTMLElement | null,
  ) => {
    const insideSelection = Boolean(
      selection &&
        cellPt &&
        cellPt.col >= selection.col &&
        cellPt.col < selection.col + selection.width &&
        cellPt.row >= selection.row &&
        cellPt.row < selection.row + selection.height,
    )
    const topCell = cellPt
      ? findTopVisibleCellAt(baseTilemap, activeLayer.id, cellPt.col, cellPt.row)
      : null

    setCanvasContextMenu(
      buildTilemapCanvasContextMenu({
        locale,
        anchor,
        col: cellPt?.col ?? null,
        row: cellPt?.row ?? null,
        hasCellAtPointer: topCell !== null,
        hasSelection: selection !== null,
        insideSelection,
        hasClipboard: clipboard !== null,
        pasteArmed,
        layerLocked: activeLayer.locked,
        showGrid,
        returnFocusTo,
        actions: {
          onPickTileHere: () => {
            if (!topCell) return
            setSelectedTilesetId(topCell.tilesetId)
            setSelectedTileIds([topCell.tileId])
            setBrushFlipX(topCell.flipX)
            setBrushFlipY(topCell.flipY)
            setBrushRotation(topCell.rotation)
            setBrushTranspose(Boolean(topCell.transpose))
            setBrushAlternativeId(topCell.alternativeId)
            setActiveTool('brush')
          },
          onPasteHere: () => {
            if (!cellPt) return
            stampClipboardAt(cellPt.col, cellPt.row)
          },
          onCancelPaste: () => setPasteArmed(false),
          onEraseCellHere: () => {
            if (!cellPt || activeLayer.locked) return
            const docReady = withMaterializedTilemap(documentModel)
            const edited = applyTilemapCellEditsInDocument(docReady, activeLayer.id, [
              { col: cellPt.col, row: cellPt.row, cell: null },
            ])
            const finalDoc = refreshTerrainNeighborsInDocument(
              edited,
              activeLayer.id,
              [{ col: cellPt.col, row: cellPt.row }],
              { connectMapEdges },
            )
            onCommitDocument(finalDoc, t('tmw.history.erase'))
          },
          onCopySelection: () => {
            commitSelectionCopy()
          },
          onCutSelection: commitSelectionCut,
          onDeleteSelection: () => commitSelectionDelete(t('tmw.history.delete')),
          onFlipSelectionH: () => commitSelectionTransform('flip-h'),
          onFlipSelectionV: () => commitSelectionTransform('flip-v'),
          onRotateSelectionCw: () => commitSelectionTransform('rotate-cw'),
          onDeselect: () => setSelection(null),
          onSelectAll: () =>
            setSelection({
              col: 0,
              row: 0,
              width: baseTilemap.columns,
              height: baseTilemap.rows,
            }),
          onToggleGrid: () => setShowGrid((v) => !v),
          onFitView: fitMapToViewport,
        },
      }),
    )
  }

  const handleViewportContextKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isEditableContextTarget(e.target) || !isContextMenuKeyEvent(e)) return
    e.preventDefault()
    e.stopPropagation()
    const vp = viewportRef.current
    const cellPt = selection
      ? {
          col: Math.floor(selection.col + selection.width / 2),
          row: Math.floor(selection.row + selection.height / 2),
        }
      : (hoverCell ?? { col: 0, row: 0 })
    const anchor =
      selection && vp
        ? (() => {
            const rect = vp.getBoundingClientRect()
            return {
              clientX: Math.round(
                rect.left + pan.x + (selection.col + selection.width / 2) * baseTilemap.tileWidth * zoom,
              ),
              clientY: Math.round(
                rect.top + pan.y + (selection.row + selection.height / 2) * baseTilemap.tileHeight * zoom,
              ),
            }
          })()
        : getKeyboardContextAnchor(vp)
    openTilemapCanvasContextMenu(anchor, cellPt, vp)
  }

  const shellStyle = !isMobileWorkspace
    ? ({
        '--tm-palette-w': `${paletteCollapsed ? 42 : paletteWidth}px`,
      } as CSSProperties)
    : undefined

  return (
    <section
      className={`tile-ws-shell tilemap-ws-shell ${isMobileWorkspace ? 'is-mobile-layout' : ''}`}
      data-testid="tm-ws-root"
      aria-label={t('tmw.workspaceAria')}
      style={shellStyle}
    >
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept="image/*"
        className="sr-only"
        data-testid="ts-ws-upload-input"
        onChange={handleImportFileChange}
      />

      <div className="tile-ws-stage">
        {/* DESKTOP LEFT: Compact, Resizable, Collapsible Tileset Palette */}
        {!isMobileWorkspace ? palettePanel : null}

        {/* PRIMARY: Map Canvas & Compact Tool Strip (Always visible on desktop & mobile) */}
        <main className="tile-ws-pane tile-ws-center bevel-panel" data-testid="tm-ws-center">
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
                aria-label={isPlayingAnim ? t('tmw.pauseAnimTiles') : t('tmw.playAnimTiles')}
                aria-pressed={isPlayingAnim}
                title={isPlayingAnim ? t('tmw.pauseAnimTiles') : t('tmw.playAnimTiles')}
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
                  ? effectiveGridConfig.type !== 'square'
                    ? (() => {
                        const centerPt = {
                          x: (hoverCell.col + 0.5) * baseTilemap.tileWidth,
                          y: (hoverCell.row + 0.5) * baseTilemap.tileHeight,
                        }
                        const mapped = canvasToGridCell(centerPt, {
                          ...effectiveGridConfig,
                          cellWidth:
                            effectiveGridConfig.type === 'isometric' ||
                            effectiveGridConfig.type === 'diamond'
                              ? baseTilemap.tileWidth
                              : effectiveGridConfig.cellWidth,
                          cellHeight:
                            effectiveGridConfig.type === 'diamond'
                              ? baseTilemap.tileHeight
                              : effectiveGridConfig.cellHeight,
                        })
                        return `${hoverCell.col}, ${hoverCell.row} (${mapped.col}, ${mapped.row})`
                      })()
                    : `${hoverCell.col}, ${hoverCell.row}`
                  : `${baseTilemap.columns}×${baseTilemap.rows}`}
              </span>
              <CanvasZoomBar
                zoom={zoom}
                testIdPrefix="tm-ws"
                onStep={(direction) => applyZoomAt(nextZoomStep(zoom, direction))}
                onSetZoom={(next) => applyZoomAt(next)}
                onFit={fitMapToViewport}
              />
              {isMobileWorkspace ? (
                <button
                  type="button"
                  className={`mini-button ${mobileLayersOpen ? 'active' : ''}`}
                  data-testid="tm-ws-mobile-layers-btn"
                  aria-expanded={mobileLayersOpen}
                  aria-label={t('tmw.toggleLayers')}
                  onClick={() => setMobileLayersOpen((v) => !v)}
                >
                  <Icon name="tiles" />
                  <span>{t('tmw.tab.layers')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className={`mini-button ${desktopLayersOpen ? 'active' : ''}`}
                  data-testid="tm-ws-layers-toggle-btn"
                  aria-expanded={desktopLayersOpen}
                  aria-label={t('tmw.toggleLayers')}
                  title={t('tmw.toggleLayers')}
                  onClick={() => setDesktopLayersOpen((v) => !v)}
                >
                  <Icon name={desktopLayersOpen ? 'right' : 'left'} />
                </button>
              )}
            </div>
          </div>

          {activeTool === 'terrain' || (activeTool === 'rect' && nineSlices.length > 0) ? (
            <div className="tile-ws-tool-subbar" data-testid="tm-ws-tool-subbar">
              {activeTool === 'terrain' ? (
                <>
                  {terrains.length > 0 ? (
                    <select
                      value={resolvedTerrainId ?? ''}
                      aria-label={t('tmw.autotile.tabTerrain')}
                      data-testid="tm-ws-active-terrain-select"
                      onChange={(e) => setActiveTerrainId(e.target.value)}
                    >
                      {terrains.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.name} ({tr.mode})
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <div className="tile-ws-btn-row compact">
                    {(
                      [
                        ['paint', 'tmw.autotile.modePaint'],
                        ['rect', 'tmw.autotile.modeRect'],
                        ['fill', 'tmw.autotile.modeFill'],
                        ['erase', 'tmw.autotile.modeErase'],
                      ] as const
                    ).map(([modeId, msgKey]) => (
                      <button
                        key={modeId}
                        type="button"
                        className={`mini-button ${terrainSubMode === modeId ? 'active' : ''}`}
                        data-testid={`tm-ws-terrain-mode-${modeId}`}
                        aria-pressed={terrainSubMode === modeId}
                        onClick={() => setTerrainSubMode(modeId)}
                      >
                        <span>{t(msgKey)}</span>
                      </button>
                    ))}
                  </div>
                  <label className="tile-ws-subbar-check">
                    <input
                      type="checkbox"
                      checked={connectMapEdges}
                      data-testid="tm-ws-edge-connect-toggle"
                      onChange={(e) => setConnectMapEdges(e.target.checked)}
                    />
                    <span>{t('tmw.autotile.connectEdges')}</span>
                  </label>
                  <button
                    type="button"
                    className={`mini-button ${autotileOpen ? 'active' : ''}`}
                    data-testid="tm-ws-subbar-autotile-btn"
                    onClick={toggleAutotileDrawer}
                  >
                    <Icon name="wand" />
                    <span>{t('tmw.autotile.openStudio')}</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="tile-ws-btn-row compact">
                    <button
                      type="button"
                      className={`mini-button ${rectMode === 'fill' ? 'active' : ''}`}
                      data-testid="tm-ws-rect-mode-fill"
                      aria-pressed={rectMode === 'fill'}
                      onClick={() => setRectMode('fill')}
                    >
                      <span>{t('tmw.autotile.rectFillMode')}</span>
                    </button>
                    <button
                      type="button"
                      className={`mini-button ${rectMode === 'nineSlice' ? 'active' : ''}`}
                      data-testid="tm-ws-rect-mode-nineslice"
                      aria-pressed={rectMode === 'nineSlice'}
                      onClick={() => setRectMode('nineSlice')}
                    >
                      <span>{t('tmw.autotile.rectNineSliceMode')}</span>
                    </button>
                  </div>
                  {rectMode === 'nineSlice' ? (
                    <select
                      value={resolvedNineSliceId ?? ''}
                      aria-label={t('tmw.autotile.tabNineSlice')}
                      data-testid="tm-ws-active-nineslice-select"
                      onChange={(e) => setActiveNineSliceId(e.target.value)}
                    >
                      {nineSlices.map((ns) => (
                        <option key={ns.id} value={ns.id}>
                          {ns.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          <div
            ref={viewportRef}
            tabIndex={0}
            className={`tile-ws-sheet-viewport tool-${activeTool} ${pasteArmed ? 'paste-armed' : ''}`}
            onKeyDown={handleViewportContextKeyDown}
          >
            <canvas
              ref={canvasRef}
              className="tile-ws-sheet-canvas"
              data-testid="tm-ws-canvas"
              data-zoom={zoom}
              data-pan-x={pan.x}
              data-pan-y={pan.y}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => handlePointerUp(e, false)}
              onPointerCancel={(e) => handlePointerUp(e, true)}
              onPointerLeave={() => setHoverCell(null)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                const cellPt = clientPointToCell(e.clientX, e.clientY)
                openTilemapCanvasContextMenu(
                  { clientX: e.clientX, clientY: e.clientY },
                  cellPt,
                  viewportRef.current,
                )
              }}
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
                      {hasAuthoredTerrain ? (
                        <>
                          <button
                            type="button"
                            className="mini-button"
                            data-testid="tm-ws-sel-autotile-btn"
                            onClick={commitSelectionAutotileReapply}
                          >
                            <Icon name="wand" />
                            <span>{t('tmw.autotile.reapplyBtn')}</span>
                          </button>
                          <button
                            type="button"
                            className="mini-button"
                            data-testid="tm-ws-sel-lock-btn"
                            onClick={() => commitSelectionManualLock(true)}
                          >
                            <span>{t('tmw.autotile.lockBtn')}</span>
                          </button>
                          <button
                            type="button"
                            className="mini-button"
                            data-testid="tm-ws-sel-unlock-btn"
                            onClick={() => commitSelectionManualLock(false)}
                          >
                            <span>{t('tmw.autotile.unlockBtn')}</span>
                          </button>
                        </>
                      ) : null}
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

        {/* DESKTOP RIGHT: Collapsible Layers & Map Setup Inspector */}
        {!isMobileWorkspace && desktopLayersOpen ? (
          <aside className="tile-ws-pane tile-ws-right bevel-panel" data-testid="tm-ws-right">
            {renderLayersPanel(false)}
          </aside>
        ) : null}
      </div>

      {/* MOBILE BOTTOM SHEET: Persistent Collapsible Tile Palette */}
      {isMobileWorkspace ? palettePanel : null}

      {/* MOBILE LAYERS & MAP DRAWER */}
      {isMobileWorkspace && mobileLayersOpen ? (
        <div
          className="tile-ws-mobile-drawer-backdrop"
          data-testid="tm-ws-layers-backdrop"
          onClick={() => setMobileLayersOpen(false)}
        >
          <aside
            className="tile-ws-pane tile-ws-right is-mobile-drawer bevel-panel"
            data-testid="tm-ws-right"
            onClick={(e) => e.stopPropagation()}
          >
            {renderLayersPanel(true)}
          </aside>
        </div>
      ) : null}

      {/* CONTEXTUAL OVERLAYS: Tile Properties Inspector, Autotile Studio & Spritesheet Slicer */}
      <TilePropertiesPopover
        open={tilePropsOpen}
        documentModel={displayDoc}
        resolvedTileset={resolvedTileset}
        displayDefs={paletteDefs}
        selectedTileIds={selectedTileIds}
        onSelectTileIds={setSelectedTileIds}
        onCommitDocument={onCommitDocument}
        onNotify={onNotify}
        onOpenAutotileDrawer={() => {
          setTilePropsOpen(false)
          setSlicerOpen(false)
          setAutotileOpen(true)
        }}
        onClose={() => setTilePropsOpen(false)}
      />

      <AutotileDrawer
        open={autotileOpen}
        documentModel={displayDoc}
        resolvedTileset={resolvedTileset}
        displayDefs={paletteDefs}
        selectedTileIds={selectedTileIds}
        activeTerrainId={resolvedTerrainId}
        activeNineSliceId={resolvedNineSliceId}
        onSelectTerrainId={setActiveTerrainId}
        onSelectNineSliceId={setActiveNineSliceId}
        onSelectTileIds={setSelectedTileIds}
        onPaintWithTerrain={(tid) => {
          setActiveTerrainId(tid)
          setTerrainSubMode('paint')
          setActiveTool('terrain')
        }}
        onPaintWithNineSlice={(nid) => {
          setActiveNineSliceId(nid)
          setRectMode('nineSlice')
          setActiveTool('rect')
        }}
        onCommitDocument={onCommitDocument}
        onNotify={onNotify}
        onClose={() => setAutotileOpen(false)}
      />

      <TilesetSlicerDrawer
        open={slicerOpen}
        documentModel={displayDoc}
        activeLayerId={activeLayerId}
        checkerLight={checkerLight}
        gridConfig={effectiveGridConfig}
        tilesets={tilesets}
        resolvedTileset={resolvedTileset}
        selectedTileIds={selectedTileIds}
        onSelectTileset={handleSelectTilesetId}
        onSelectTileIds={setSelectedTileIds}
        onCommitDocument={onCommitDocument}
        onNotify={onNotify}
        onTriggerUpload={(mode) => triggerTilesetUpload(mode ?? 'grid')}
        onCreateEmptyTileset={handleCreateEmptyTileset}
        onClose={() => setSlicerOpen(false)}
      />

      <StudioContextMenu request={canvasContextMenu} onClose={() => setCanvasContextMenu(null)} />
    </section>
  )
}
