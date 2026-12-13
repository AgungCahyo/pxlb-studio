import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  DEFAULT_GRID_CONFIG,
  TILE_SIZE_PRESETS,
  type GridConfig,
  type Id,
  type ProjectDocument,
  type TileAnimationFrameRef,
  type TileCollisionSpec,
  type TilesetAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { parseGridColorToRgba } from '../../grid/gridConfig'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { downloadBlob } from '../../export'
import { decodeTilesetSourceRgba, getTilesetDisplayDefinitions } from '../../tilemap/tileBitmapCache'
import {
  TERRAIN_BIT_E,
  TERRAIN_BIT_N,
  TERRAIN_BIT_S,
  TERRAIN_BIT_W,
  formatTerrainMask,
  getTilesetTerrainName,
  parseTerrainMask,
  validateSingleTerrainAssignment,
} from '../../tilemap/terrainRules'
import {
  clampSlicingRule,
  createTilesetFromClassic2D,
  createTilesetFromRgbaSource,
  createTilesetsFromRgbaSources,
  deleteTileDefinitionInDocument,
  deleteTilesetAndUnusedSourceInDocument,
  duplicateTileDefinitionInDocument,
  exportTilesetSheetAndMetadata,
  renameTilesetInDocument,
  reorderTilesetDefinitionsInDocument,
  resliceTilesetInDocument,
  updateTileDefinitionInTileset,
  type RgbaTilesetImportInput,
} from '../../tilemap/tilemapEngine'
import { computeBackingStoreSize } from '../../render'
import { hexToRgb } from '../../model'
import { isEditableInputTag } from '../../hooks/useKeyboardShortcuts'
import {
  fitContentView,
  nextZoomStep,
  useContentZoomGestures,
  zoomContentTowardPointer,
} from '../../canvas/canvasZoom'
import { NumericInput } from '../../input/NumericInput'
import { StudioColorField } from '../StudioColorField'
import { InspectorSection } from '../inspector/InspectorPrimitives'
import { TileThumbCanvas } from './TileThumbCanvas'
import { CanvasZoomBar } from './CanvasZoomBar'
import { decodeTilesetImageFileToRgba } from './TilesetSlicerDrawer'

export interface TilesetWorkspaceProps {
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly checkerLight: boolean
  readonly isMobileWorkspace: boolean
  readonly suspended?: boolean
  readonly initialTilesetId?: Id | null
  readonly gridConfig?: GridConfig
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onNotify: (msg: string) => void
  readonly onPaintInTilemap: (tilesetId: Id, tileId?: Id) => void
}

function serializeCustomDataText(data: Readonly<Record<string, string | number | boolean>> | undefined): string {
  if (!data) return ''
  return Object.entries(data)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join('\n')
}

function parseCustomDataText(raw: string): Record<string, string | number | boolean> | undefined {
  const out: Record<string, string | number | boolean> = {}
  let count = 0
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    const valRaw = line.slice(idx + 1).trim()
    if (!key) continue
    if (valRaw === 'true') out[key] = true
    else if (valRaw === 'false') out[key] = false
    else if (valRaw !== '' && Number.isFinite(Number(valRaw))) out[key] = Number(valRaw)
    else out[key] = valRaw
    count += 1
  }
  return count > 0 ? out : undefined
}

export function TilesetWorkspace({
  documentModel,
  activeLayerId,
  checkerLight,
  isMobileWorkspace,
  suspended = false,
  initialTilesetId,
  gridConfig,
  onCommitDocument,
  onNotify,
  onPaintInTilemap,
}: TilesetWorkspaceProps) {
  const t = useStudioText()
  const tilesets = useMemo(
    () => Object.values(documentModel.tilesets ?? {}) as TilesetAsset[],
    [documentModel.tilesets],
  )

  const [activeTilesetId, setActiveTilesetId] = useState<Id | null>(
    () => initialTilesetId ?? documentModel.tilemap?.activeTilesetId ?? tilesets[0]?.id ?? null,
  )
  const [selectedTileIds, setSelectedTileIds] = useState<readonly Id[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [mobileTab, setMobileTab] = useState<'library' | 'canvas' | 'inspector'>('canvas')
  const [renameDraft, setRenameDraft] = useState('')

  // Slicing form state
  const [sliceW, setSliceW] = useState(16)
  const [sliceH, setSliceH] = useState(16)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [spacingX, setSpacingX] = useState(0)
  const [spacingY, setSpacingY] = useState(0)
  const [skipEmpty, setSkipEmpty] = useState(true)
  const [transparentKey, setTransparentKey] = useState<string | null>(null)

  // Tile properties form state
  const [tileNameDraft, setTileNameDraft] = useState('')
  const [collisionShapeDraft, setCollisionShapeDraft] = useState<'none' | 'full' | 'custom'>('none')
  const [tagsDraft, setTagsDraft] = useState('')
  const [customPropsDraft, setCustomPropsDraft] = useState('')
  const [terrainEnabledDraft, setTerrainEnabledDraft] = useState(false)
  const [terrainNameDraft, setTerrainNameDraft] = useState('Terrain')
  const [terrainBitsDraft, setTerrainBitsDraft] = useState(0)
  const [terrainError, setTerrainError] = useState<string | null>(null)
  const [animFramesDraft, setAnimFramesDraft] = useState<TileAnimationFrameRef[]>([])

  // Sheet viewport zoom & pan
  const [zoom, setZoom] = useState(3)
  const [pan, setPan] = useState({ x: 24, y: 24 })
  const sheetViewportRef = useRef<HTMLDivElement | null>(null)
  const sheetCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const spaceDownRef = useRef(false)
  const pendingTouchSelectRef = useRef<{
    readonly pointerId: number
    readonly tileId: Id
    readonly startX: number
    readonly startY: number
    readonly shiftKey: boolean
    moved: boolean
  } | null>(null)
  const panDragRef = useRef<{ pointerId: number; startX: number; startY: number; basePanX: number; basePanY: number } | null>(null)

  const resolvedTileset = useMemo<TilesetAsset | null>(() => {
    if (activeTilesetId && documentModel.tilesets?.[activeTilesetId]) {
      return documentModel.tilesets[activeTilesetId]!
    }
    return tilesets[0] ?? null
  }, [activeTilesetId, documentModel.tilesets, tilesets])

  useEffect(() => {
    if (initialTilesetId && documentModel.tilesets?.[initialTilesetId]) {
      setActiveTilesetId(initialTilesetId)
    }
  }, [initialTilesetId, documentModel.tilesets])

  useEffect(() => {
    if (!resolvedTileset) {
      setRenameDraft('')
      setSelectedTileIds([])
      return
    }
    setActiveTilesetId(resolvedTileset.id)
    setRenameDraft(resolvedTileset.name)
    const rule = clampSlicingRule(resolvedTileset.slicing, resolvedTileset.tileWidth, resolvedTileset.tileHeight)
    setSliceW(rule.tileWidth)
    setSliceH(rule.tileHeight)
    setOffsetX(rule.offsetX)
    setOffsetY(rule.offsetY)
    setSpacingX(rule.spacingX)
    setSpacingY(rule.spacingY)
    setSkipEmpty(rule.skipEmpty)
    setTransparentKey(resolvedTileset.transparentColor ?? null)
  }, [resolvedTileset?.id, resolvedTileset?.name, resolvedTileset?.tileWidth, resolvedTileset?.tileHeight, resolvedTileset?.slicing, resolvedTileset?.transparentColor])

  const displayDefs = useMemo<readonly TilesetTileDefinition[]>(
    () => (resolvedTileset ? getTilesetDisplayDefinitions(resolvedTileset) : []),
    [resolvedTileset],
  )

  const filteredDefs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return displayDefs
    return displayDefs.filter(
      (def) =>
        def.name.toLowerCase().includes(q) ||
        def.id.toLowerCase().includes(q) ||
        (def.collision?.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false),
    )
  }, [displayDefs, searchQuery])

  useEffect(() => {
    if (displayDefs.length === 0) {
      if (selectedTileIds.length > 0) setSelectedTileIds([])
      return
    }
    const valid = selectedTileIds.filter((id) => displayDefs.some((d) => d.id === id))
    if (valid.length === 0) {
      setSelectedTileIds([displayDefs[0]!.id])
    } else if (valid.length !== selectedTileIds.length) {
      setSelectedTileIds(valid)
    }
  }, [displayDefs, selectedTileIds])

  const primarySelectedTile = useMemo(() => {
    if (selectedTileIds.length !== 1) return null
    return displayDefs.find((d) => d.id === selectedTileIds[0]) ?? null
  }, [displayDefs, selectedTileIds])

  useEffect(() => {
    setTerrainError(null)
    if (!primarySelectedTile) {
      setTileNameDraft('')
      setCollisionShapeDraft('none')
      setTagsDraft('')
      setCustomPropsDraft('')
      setTerrainEnabledDraft(false)
      setTerrainNameDraft(getTilesetTerrainName(resolvedTileset) ?? 'Terrain')
      setTerrainBitsDraft(0)
      setAnimFramesDraft([])
      return
    }
    setTileNameDraft(primarySelectedTile.name)
    if (primarySelectedTile.collision?.solid) {
      setCollisionShapeDraft(primarySelectedTile.collision.shape === 'custom' ? 'custom' : 'full')
    } else {
      setCollisionShapeDraft('none')
    }
    setTagsDraft((primarySelectedTile.collision?.tags ?? []).join(', '))
    setCustomPropsDraft(serializeCustomDataText(primarySelectedTile.customData))
    const parsedTerrain = parseTerrainMask(primarySelectedTile.terrainMask)
    setTerrainEnabledDraft(parsedTerrain !== null)
    setTerrainNameDraft(parsedTerrain?.terrainName ?? getTilesetTerrainName(resolvedTileset) ?? 'Terrain')
    setTerrainBitsDraft(parsedTerrain?.bits ?? 0)
    setAnimFramesDraft(
      (primarySelectedTile.animation ?? []).map((f) => ({ tileId: f.tileId, durationMs: f.durationMs })),
    )
  }, [primarySelectedTile, resolvedTileset])

  const sourceAsset = useMemo(() => {
    if (!resolvedTileset?.sourceAssetId) return null
    return documentModel.tilesetSources?.[resolvedTileset.sourceAssetId] ?? null
  }, [documentModel.tilesetSources, resolvedTileset])

  const decodedSource = useMemo(
    () => (sourceAsset ? decodeTilesetSourceRgba(sourceAsset) : null),
    [sourceAsset],
  )

  const pinchingRef = useRef(false)
  const suspendedRef = useRef(suspended)
  suspendedRef.current = suspended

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
    const fitted = fitContentView(rect.width, rect.height, decodedSource.width, decodedSource.height, 40)
    setZoom(fitted.zoom)
    setPan({ x: fitted.panX, y: fitted.panY })
  }

  useContentZoomGestures({
    viewportRef: sheetViewportRef,
    enabled: !suspended,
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
    onGestureStart: () => {
      panDragRef.current = null
      pendingTouchSelectRef.current = null
    },
  })

  useEffect(() => {
    if (suspendedRef.current || !decodedSource) return
    fitSheetToViewport()
    // Re-fit when switching between source images
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceAsset?.id])

  useEffect(() => {
    if (suspended) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        isEditableInputTag(
          target.tagName,
          target instanceof HTMLInputElement ? target.type : undefined,
          target.isContentEditable,
        )
      ) {
        return
      }
      const key = event.key.toLowerCase()
      if (event.metaKey || event.ctrlKey) {
        if (key === '0') {
          event.preventDefault()
          fitSheetToViewport()
        } else if (key === '1') {
          event.preventDefault()
          applyZoomAt(1)
        }
        return
      }
      if (event.code === 'Space') {
        spaceDownRef.current = true
        return
      }
      if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        applyZoomAt(nextZoomStep(zoom, 1))
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault()
        applyZoomAt(nextZoomStep(zoom, -1))
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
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
      spaceDownRef.current = false
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [suspended, zoom, pan, decodedSource])

  // Render spritesheet preview canvas with slicing grid + selected cells
  useEffect(() => {
    if (suspended) return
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

      // Checkerboard under spritesheet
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

      // Draw source bitmap with optional transparent color key stripped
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

      // Draw slicing grid cell boundaries
      const safeW = Math.max(1, sliceW)
      const safeH = Math.max(1, sliceH)
      const stepX = safeW + Math.max(0, spacingX)
      const stepY = safeH + Math.max(0, spacingY)

      const hasCustomSliceColor =
        gridConfig && gridConfig.color.toLowerCase() !== DEFAULT_GRID_CONFIG.color.toLowerCase()
      ctx.strokeStyle = hasCustomSliceColor
        ? parseGridColorToRgba(gridConfig.color, Math.max(24, Math.min(85, gridConfig.opacity)))
        : 'rgba(255, 255, 255, 0.24)'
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

      // Highlight selected tiles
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
    suspended,
    transparentKey,
    zoom,
  ])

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

    const result = createTilesetsFromRgbaSources(documentModel, entries, {
      slicing: {
        tileWidth: sliceW,
        tileHeight: sliceH,
        offsetX: 0,
        offsetY: 0,
        spacingX: 0,
        spacingY: 0,
        skipEmpty: true,
      },
      transparentColor: transparentKey,
    })

    const firstTs = result.tilesets[0]
    if (!firstTs) {
      onNotify(t('tsw.toast.importFailed'))
      return
    }

    const historyLabel =
      result.tilesets.length === 1
        ? `Import tileset ${firstTs.name}`
        : `Import ${result.tilesets.length} tilesets`
    onCommitDocument(result.document, historyLabel)
    setActiveTilesetId(firstTs.id)
    if (firstTs.definitions?.[0]) {
      setSelectedTileIds([firstTs.definitions[0].id])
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
    onCommitDocument(result.document, t('tmw.history.captureFrom2d'))
    setActiveTilesetId(result.tileset.id)
    const count = result.tileset.definitions?.length ?? 0
    if (result.tileset.definitions?.[0]) {
      setSelectedTileIds([result.tileset.definitions[0].id])
    }
    onNotify(t('tsw.toast.captured2d', { count }))
  }

  const handleCreateEmptyTileset = () => {
    const blankRgba = new Uint8ClampedArray(sliceW * 4 * sliceH * 4 * 4)
    const name = t('tsw.defaultTilesetName', { n: tilesets.length + 1 })
    const result = createTilesetFromRgbaSource(documentModel, {
      name,
      sourceName: `${name.toLowerCase().replace(/\s+/g, '_')}.png`,
      rgba: blankRgba,
      width: sliceW * 4,
      height: sliceH * 4,
      slicing: {
        tileWidth: sliceW,
        tileHeight: sliceH,
        skipEmpty: false,
      },
    })
    onCommitDocument(result.document, t('tsw.history.createEmptySet', { name }))
    setActiveTilesetId(result.tileset.id)
    onNotify(t('tsw.toast.emptyCreated', { name }))
  }

  const handleApplySlicing = (
    overridePatch?: Partial<{ tileWidth: number; tileHeight: number; skipEmpty: boolean; transparentColor: string | null }>,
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
    onCommitDocument(nextDoc, t('tsw.history.sliceSet', { name: resolvedTileset.name }))
    const nextCount = nextDoc.tilesets?.[resolvedTileset.id]?.definitions?.length ?? 0
    onNotify(t('tsw.toast.resliced', { name: resolvedTileset.name, count: nextCount }))
  }

  const handleCommitRename = () => {
    if (!resolvedTileset) return
    const trimmed = renameDraft.trim()
    if (!trimmed || trimmed === resolvedTileset.name) {
      setRenameDraft(resolvedTileset.name)
      return
    }
    onCommitDocument(renameTilesetInDocument(documentModel, resolvedTileset.id, trimmed), t('tsw.history.renameSet'))
  }

  const handleDeleteTileset = (ts: TilesetAsset) => {
    const nextDoc = deleteTilesetAndUnusedSourceInDocument(documentModel, ts.id)
    onCommitDocument(nextDoc, t('tsw.history.deleteSet', { name: ts.name }))
    onNotify(t('tsw.toast.deletedSet', { name: ts.name }))
  }

  const handleSaveTileProperties = () => {
    if (!resolvedTileset || selectedTileIds.length === 0) return
    setTerrainError(null)
    let resolvedTerrainMask: string | undefined = undefined
    if (terrainEnabledDraft) {
      const check = validateSingleTerrainAssignment(resolvedTileset, selectedTileIds, terrainNameDraft)
      if (!check.ok) {
        setTerrainError(
          t('tsw.singleTerrainError', { name: check.existingTerrainName }),
        )
        return
      }
      resolvedTerrainMask = formatTerrainMask(terrainBitsDraft, check.terrainName)
    }

    const parsedTags = tagsDraft
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
    const collision: TileCollisionSpec | undefined =
      collisionShapeDraft === 'none'
        ? undefined
        : {
            solid: true,
            shape: collisionShapeDraft === 'custom' ? 'custom' : 'full',
            ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
          }
    const parsedCustom = parseCustomDataText(customPropsDraft)

    let nextDoc = documentModel
    for (const tileId of selectedTileIds) {
      nextDoc = updateTileDefinitionInTileset(nextDoc, resolvedTileset.id, tileId, {
        ...(selectedTileIds.length === 1 ? { name: tileNameDraft } : {}),
        collision,
        ...(selectedTileIds.length === 1 ? { customData: parsedCustom } : {}),
        terrainMask: resolvedTerrainMask,
        ...(selectedTileIds.length === 1
          ? { animation: animFramesDraft.length > 0 ? animFramesDraft : undefined }
          : {}),
      })
    }
    onCommitDocument(nextDoc, t('tsw.history.updateProps'))
    onNotify(t('tsw.toast.propsSaved'))
  }

  const handleExportTileset = () => {
    if (!resolvedTileset) return
    const exported = exportTilesetSheetAndMetadata(documentModel, resolvedTileset.id, 1)
    if (!exported) return
    const slug = resolvedTileset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tileset'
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
    pendingTouchSelectRef.current = null
    const forcePan = e.button === 1 || (e.button === 0 && (e.altKey || spaceDownRef.current))
    if (forcePan) {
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
    if (!hit) {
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
    if (e.pointerType === 'touch') {
      pendingTouchSelectRef.current = {
        pointerId: e.pointerId,
        tileId: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        shiftKey: e.shiftKey,
        moved: false,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (e.shiftKey) {
      setSelectedTileIds((prev) =>
        prev.includes(hit.id) ? (prev.length > 1 ? prev.filter((id) => id !== hit.id) : prev) : [...prev, hit.id],
      )
    } else {
      setSelectedTileIds([hit.id])
    }
  }

  const handleSheetPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    const touchTap = pendingTouchSelectRef.current
    if (touchTap && touchTap.pointerId === e.pointerId && !touchTap.moved) {
      if (Math.hypot(e.clientX - touchTap.startX, e.clientY - touchTap.startY) > 10) {
        touchTap.moved = true
      }
    }
    const drag = panDragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    setPan({
      x: Math.round(drag.basePanX + (e.clientX - drag.startX)),
      y: Math.round(drag.basePanY + (e.clientY - drag.startY)),
    })
  }

  const handleSheetPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>, cancelled = false) => {
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null
    }
    const touchTap = pendingTouchSelectRef.current
    if (touchTap && touchTap.pointerId === e.pointerId) {
      pendingTouchSelectRef.current = null
      if (!cancelled && !pinchingRef.current && !touchTap.moved) {
        if (touchTap.shiftKey) {
          setSelectedTileIds((prev) =>
            prev.includes(touchTap.tileId)
              ? prev.length > 1
                ? prev.filter((id) => id !== touchTap.tileId)
                : prev
              : [...prev, touchTap.tileId],
          )
        } else {
          setSelectedTileIds([touchTap.tileId])
        }
      }
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore capture errors
    }
  }

  const selectedIndex =
    selectedTileIds.length === 1 ? displayDefs.findIndex((d) => d.id === selectedTileIds[0]) : -1

  return (
    <section
      className="tile-ws-shell tileset-ws-shell"
      data-testid="ts-ws-root"
      aria-label={t('tsw.workspaceAria')}
    >
      {isMobileWorkspace ? (
        <div className="tile-ws-mobile-tabs" role="tablist">
          {(
            [
              ['library', t('tsw.tab.library'), 'ts-ws-tab-library'],
              ['canvas', t('tsw.tab.canvas'), 'ts-ws-tab-canvas'],
              ['inspector', t('tsw.tab.inspector'), 'ts-ws-tab-inspector'],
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
        {/* LEFT: Tilesets & Tile Library */}
        <aside
          className={`tile-ws-pane tile-ws-left bevel-panel ${isMobileWorkspace && mobileTab !== 'library' ? 'is-mobile-hidden' : ''}`}
          data-testid="ts-ws-left"
        >
          <div className="tile-ws-section">
            <div className="tile-ws-head">
              <span className="inspector-section-title">{t('tsw.tilesetsTitle')}</span>
              <span className="tile-ws-meta tabular">{tilesets.length}</span>
            </div>
            <div className="tile-ws-btn-row">
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                data-testid="ts-ws-upload-input"
                onChange={(e) => void handleImportFileChange(e)}
              />
              <button
                type="button"
                className="button button-accent"
                data-testid="ts-ws-upload-btn"
                onClick={() => uploadInputRef.current?.click()}
              >
                <Icon name="image" />
                <span>{t('tsw.uploadSheet')}</span>
              </button>
              <button
                type="button"
                className="button"
                data-testid="ts-ws-from-2d-btn"
                onClick={handleCreateFrom2D}
              >
                <Icon name="tiles" />
                <span>{t('tsw.fromCanvas')}</span>
              </button>
              <button
                type="button"
                className="button"
                data-testid="ts-ws-new-empty-btn"
                onClick={handleCreateEmptyTileset}
              >
                <Icon name="plus" />
                <span>{t('tsw.newEmptyTileset')}</span>
              </button>
            </div>

            {tilesets.length === 0 ? (
              <p className="panel-note">{t('tsw.emptyTilesets')}</p>
            ) : (
              <ul className="tile-ws-set-list" data-testid="ts-ws-set-list">
                {tilesets.map((ts, idx) => {
                  const defs = getTilesetDisplayDefinitions(ts)
                  const active = resolvedTileset?.id === ts.id
                  return (
                    <li
                      key={ts.id}
                      className={`tile-ws-set-row ${active ? 'active' : ''}`}
                      data-testid={`ts-ws-set-item-${idx}`}
                      onClick={() => {
                        if (!active) setActiveTilesetId(ts.id)
                      }}
                    >
                      {active ? (
                        <input
                          type="text"
                          className="tile-ws-set-rename"
                          value={renameDraft}
                          aria-label={t('tsw.tilesetNameLabel')}
                          data-testid="ts-ws-rename-input"
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={handleCommitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur()
                            }
                          }}
                        />
                      ) : (
                        <span className="tile-ws-set-name">{ts.name}</span>
                      )}
                      <span className="tile-ws-meta tabular">
                        {t('tsw.summaryMeta', {
                          w: ts.tileWidth,
                          h: ts.tileHeight,
                          count: defs.length,
                        })}
                      </span>
                      {active ? (
                        <button
                          type="button"
                          className="mini-button tile-ws-set-delete"
                          data-testid="ts-ws-delete-set-btn"
                          aria-label={t('tsw.deleteTileset')}
                          title={t('tsw.deleteTileset')}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteTileset(ts)
                          }}
                        >
                          <Icon name="trash" />
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {resolvedTileset ? (
            <div className="tile-ws-section tile-ws-library-section">
              <div className="tile-ws-head">
                <span className="inspector-section-title">{t('tsw.tileLibraryTitle')}</span>
                <span className="tile-ws-meta tabular">{filteredDefs.length}</span>
              </div>
              <input
                type="search"
                value={searchQuery}
                placeholder={t('tsw.searchTilesPlaceholder')}
                data-testid="ts-ws-tile-search"
                onChange={(e) => setSearchQuery(e.target.value)}
              />

              {selectedIndex >= 0 ? (
                <div className="tile-ws-btn-row compact">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-tile-up"
                    aria-label={t('tsw.moveTileUp')}
                    title={t('tsw.moveTileUp')}
                    disabled={selectedIndex <= 0 || !resolvedTileset.definitions}
                    onClick={() =>
                      onCommitDocument(
                        reorderTilesetDefinitionsInDocument(
                          documentModel,
                          resolvedTileset.id,
                          selectedIndex,
                          selectedIndex - 1,
                        ),
                        t('tsw.history.reorderTile'),
                      )
                    }
                  >
                    <Icon name="up" />
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-tile-down"
                    aria-label={t('tsw.moveTileDown')}
                    title={t('tsw.moveTileDown')}
                    disabled={
                      selectedIndex < 0 ||
                      selectedIndex >= displayDefs.length - 1 ||
                      !resolvedTileset.definitions
                    }
                    onClick={() =>
                      onCommitDocument(
                        reorderTilesetDefinitionsInDocument(
                          documentModel,
                          resolvedTileset.id,
                          selectedIndex,
                          selectedIndex + 1,
                        ),
                        t('tsw.history.reorderTile'),
                      )
                    }
                  >
                    <Icon name="down" />
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-tile-dup"
                    aria-label={t('tsw.duplicateTile')}
                    title={t('tsw.duplicateTile')}
                    disabled={!resolvedTileset.definitions}
                    onClick={() => {
                      const tileId = selectedTileIds[0]
                      if (!tileId) return
                      const res = duplicateTileDefinitionInDocument(
                        documentModel,
                        resolvedTileset.id,
                        tileId,
                      )
                      onCommitDocument(res.document, t('tsw.history.dupTile'))
                      if (res.duplicatedTileId) setSelectedTileIds([res.duplicatedTileId])
                    }}
                  >
                    <Icon name="duplicate" />
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-tile-del"
                    aria-label={t('tsw.deleteTile')}
                    title={t('tsw.deleteTile')}
                    disabled={!resolvedTileset.definitions}
                    onClick={() => {
                      const tileId = selectedTileIds[0]
                      if (!tileId) return
                      onCommitDocument(
                        deleteTileDefinitionInDocument(documentModel, resolvedTileset.id, tileId),
                        t('tsw.history.delTile'),
                      )
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              ) : null}

              {filteredDefs.length === 0 ? (
                <p className="panel-note">{t('tsw.noTilesMatch')}</p>
              ) : (
                <div className="tile-ws-library-grid" data-testid="ts-ws-tile-grid">
                  {filteredDefs.map((def, idx) => {
                    const selected = selectedTileIds.includes(def.id)
                    return (
                      <button
                        key={def.id}
                        type="button"
                        className={`tile-ws-thumb-card ${selected ? 'active' : ''}`}
                        data-testid={`ts-ws-tile-card-${idx}`}
                        data-tile-id={def.id}
                        title={def.name}
                        aria-label={def.name}
                        onClick={(e) => {
                          if (e.shiftKey) {
                            setSelectedTileIds((prev) =>
                              prev.includes(def.id)
                                ? prev.length > 1
                                  ? prev.filter((id) => id !== def.id)
                                  : prev
                                : [...prev, def.id],
                            )
                          } else {
                            setSelectedTileIds([def.id])
                          }
                        }}
                      >
                        <TileThumbCanvas
                          doc={documentModel}
                          tilesetId={resolvedTileset.id}
                          tileId={def.id}
                          size={64}
                        />
                        <span className="tile-ws-thumb-name">{def.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          ) : null}
        </aside>

        {/* CENTER: Interactive Spritesheet Slicing Canvas */}
        <main
          className={`tile-ws-pane tile-ws-center bevel-panel ${isMobileWorkspace && mobileTab !== 'canvas' ? 'is-mobile-hidden' : ''}`}
          data-testid="ts-ws-center"
        >
          <div className="tile-ws-canvas-bar">
            <span className="tile-ws-meta tabular">
              {resolvedTileset && decodedSource
                ? `${resolvedTileset.name} · ${decodedSource.width}×${decodedSource.height}px`
                : resolvedTileset
                  ? resolvedTileset.name
                  : t('tsw.tilesetsTitle')}
            </span>
            <CanvasZoomBar
              zoom={zoom}
              testIdPrefix="ts-ws"
              onStep={(direction) => applyZoomAt(nextZoomStep(zoom, direction))}
              onSetZoom={(next) => applyZoomAt(next)}
              onFit={fitSheetToViewport}
            />
          </div>

          <div
            ref={sheetViewportRef}
            className="tile-ws-sheet-viewport"
          >
            {decodedSource ? (
              <canvas
                ref={sheetCanvasRef}
                className="tile-ws-sheet-canvas"
                data-testid="ts-ws-sheet-canvas"
                data-zoom={zoom}
                data-pan-x={pan.x}
                data-pan-y={pan.y}
                onPointerDown={handleSheetPointerDown}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={(e) => handleSheetPointerUp(e, false)}
                onPointerCancel={(e) => handleSheetPointerUp(e, true)}
              />
            ) : (
              <div className="tile-ws-empty-state">
                <p className="panel-note">{t('tsw.noSourcePreview')}</p>
                <div className="tile-ws-btn-row">
                  <button
                    type="button"
                    className="button button-accent"
                    onClick={() => uploadInputRef.current?.click()}
                  >
                    {t('tsw.uploadSheet')}
                  </button>
                  <button type="button" className="button" onClick={handleCreateFrom2D}>
                    {t('tsw.fromCanvas')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* RIGHT: Slicing, Tile Metadata & Export */}
        <aside
          className={`tile-ws-pane tile-ws-right bevel-panel ${isMobileWorkspace && mobileTab !== 'inspector' ? 'is-mobile-hidden' : ''}`}
          data-testid="ts-ws-right"
        >
          <div className="tile-ws-section">
            <InspectorSection className="tile-ws-inspector" title={t('tsw.slicingTitle')}>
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
                <span>{t('tsw.tileSizeLabel')} ({t('tsw.widthShort')})</span>
                <NumericInput min={1} max={256} value={sliceW} data-testid="ts-ws-slice-w" commitOnValidChange onCommit={setSliceW} />
              </label>
              <label>
                <span>{t('tsw.tileSizeLabel')} ({t('tsw.heightShort')})</span>
                <NumericInput min={1} max={256} value={sliceH} data-testid="ts-ws-slice-h" commitOnValidChange onCommit={setSliceH} />
              </label>
              <label>
                <span>{t('tsw.offsetLabel')} X</span>
                <NumericInput min={0} max={256} value={offsetX} data-testid="ts-ws-offset-x" commitOnValidChange onCommit={setOffsetX} />
              </label>
              <label>
                <span>{t('tsw.offsetLabel')} Y</span>
                <NumericInput min={0} max={256} value={offsetY} data-testid="ts-ws-offset-y" commitOnValidChange onCommit={setOffsetY} />
              </label>
              <label>
                <span>{t('tsw.spacingLabel')} X</span>
                <NumericInput min={0} max={256} value={spacingX} data-testid="ts-ws-spacing-x" commitOnValidChange onCommit={setSpacingX} />
              </label>
              <label>
                <span>{t('tsw.spacingLabel')} Y</span>
                <NumericInput min={0} max={256} value={spacingY} data-testid="ts-ws-spacing-y" commitOnValidChange onCommit={setSpacingY} />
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

            <button
              type="button"
              className="button"
              data-testid="ts-ws-reslice-btn"
              disabled={!resolvedTileset}
              onClick={() => handleApplySlicing()}
            >
              {t('tsw.applyReslice')}
            </button>
            </InspectorSection>
          </div>

          <div className="tile-ws-section">
            <div className="tile-ws-head">
              <span className="inspector-section-title">{t('tsw.tilePropsTitle')}</span>
              {selectedTileIds.length > 1 ? (
                <span className="tile-ws-meta tabular">
                  {t('tsw.multiSelectedCount', { count: selectedTileIds.length })}
                </span>
              ) : null}
            </div>

            {selectedTileIds.length > 0 && resolvedTileset ? (
              <div className="tile-ws-props-form">
                {primarySelectedTile ? (
                  <>
                    <div className="tile-ws-meta tabular">
                      {t('tsw.tileBoundsLabel')}: ({primarySelectedTile.x}, {primarySelectedTile.y}) ·{' '}
                      {primarySelectedTile.width}×{primarySelectedTile.height}
                    </div>
                    <label>
                      <span>{t('tsw.tileName')}</span>
                      <input
                        type="text"
                        value={tileNameDraft}
                        placeholder={t('tsw.tileNamePlaceholder')}
                        data-testid="ts-ws-tile-name-input"
                        onChange={(e) => setTileNameDraft(e.target.value)}
                      />
                    </label>
                  </>
                ) : null}

                <label>
                  <span>{t('tsw.collisionShape')}</span>
                  <select
                    value={collisionShapeDraft}
                    data-testid="ts-ws-tile-collision-select"
                    onChange={(e) =>
                      setCollisionShapeDraft(e.target.value as 'none' | 'full' | 'custom')
                    }
                  >
                    <option value="none">{t('tsw.collisionNone')}</option>
                    <option value="full">{t('tsw.collisionFull')}</option>
                    <option value="custom">{t('tsw.collisionCustom')}</option>
                  </select>
                </label>

                <label>
                  <span>{t('tsw.tagsLabel')}</span>
                  <input
                    type="text"
                    value={tagsDraft}
                    data-testid="ts-ws-tile-tags-input"
                    onChange={(e) => setTagsDraft(e.target.value)}
                  />
                </label>

                {primarySelectedTile ? (
                  <label>
                    <span>{t('tsw.customPropsLabel')}</span>
                    <textarea
                      rows={3}
                      value={customPropsDraft}
                      data-testid="ts-ws-tile-props-textarea"
                      onChange={(e) => setCustomPropsDraft(e.target.value)}
                    />
                  </label>
                ) : null}

                {/* Single-terrain 4-edge connection rule */}
                <div className="tile-ws-subblock" data-testid="ts-ws-terrain-section">
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={terrainEnabledDraft}
                      data-testid="ts-ws-terrain-enable"
                      onChange={(e) => {
                        setTerrainEnabledDraft(e.target.checked)
                        setTerrainError(null)
                      }}
                    />
                    <span>{t('tsw.terrainConnections4Edge')}</span>
                  </label>
                  {terrainEnabledDraft ? (
                    <>
                      <label>
                        <span>{t('tsw.terrainNameSingleLabel')}</span>
                        <input
                          type="text"
                          value={terrainNameDraft}
                          data-testid="ts-ws-terrain-name"
                          onChange={(e) => {
                            setTerrainNameDraft(e.target.value)
                            setTerrainError(null)
                          }}
                        />
                      </label>
                      <div className="tile-ws-btn-row compact">
                        {(
                          [
                            ['N', TERRAIN_BIT_N, 'ts-ws-terrain-n'],
                            ['E', TERRAIN_BIT_E, 'ts-ws-terrain-e'],
                            ['S', TERRAIN_BIT_S, 'ts-ws-terrain-s'],
                            ['W', TERRAIN_BIT_W, 'ts-ws-terrain-w'],
                          ] as const
                        ).map(([label, bit, testId]) => {
                          const activeBit = (terrainBitsDraft & bit) !== 0
                          return (
                            <button
                              key={label}
                              type="button"
                              className={`mini-button tabular ${activeBit ? 'active' : ''}`}
                              data-testid={testId}
                              aria-pressed={activeBit}
                              onClick={() => setTerrainBitsDraft((b) => b ^ bit)}
                            >
                              {label}
                            </button>
                          )
                        })}
                        <button
                          type="button"
                          className="mini-button"
                          data-testid="ts-ws-terrain-clear"
                          onClick={() => {
                            setTerrainEnabledDraft(false)
                            setTerrainBitsDraft(0)
                            setTerrainError(null)
                          }}
                        >
                          {t('tmw.autotile.presetClear')}
                        </button>
                      </div>
                      {terrainError ? (
                        <p className="panel-note" role="alert" data-testid="ts-ws-terrain-error">
                          {terrainError}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </div>

                {/* Animated tile sequence */}
                {primarySelectedTile ? (
                  <div className="tile-ws-subblock" data-testid="ts-ws-anim-section">
                    <div className="tile-ws-head">
                      <span>{t('tsw.tileAnimationTitle')}</span>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="ts-ws-anim-add"
                        onClick={() =>
                          setAnimFramesDraft((prev) => [
                            ...prev,
                            {
                              tileId: primarySelectedTile.id,
                              durationMs: 150,
                            },
                          ])
                        }
                      >
                        <Icon name="plus" />
                      </button>
                    </div>
                    {animFramesDraft.length > 0 ? (
                      <div className="tile-ws-anim-list">
                        {animFramesDraft.map((frame, fIdx) => (
                          <div key={`${fIdx}-${frame.tileId}`} className="tile-ws-anim-row">
                            <select
                              value={frame.tileId}
                              data-testid={`ts-ws-anim-tile-${fIdx}`}
                              onChange={(e) => {
                                const nextId = e.target.value
                                setAnimFramesDraft((prev) =>
                                  prev.map((item, idx) =>
                                    idx === fIdx ? { ...item, tileId: nextId } : item,
                                  ),
                                )
                              }}
                            >
                              {displayDefs.map((def) => (
                                <option key={def.id} value={def.id}>
                                  {def.name}
                                </option>
                              ))}
                            </select>
                            <NumericInput
                              min={16}
                              max={5000}
                              value={frame.durationMs}
                              data-testid={`ts-ws-anim-dur-${fIdx}`}
                              commitOnValidChange
                              onCommit={(ms) =>
                                setAnimFramesDraft((prev) =>
                                  prev.map((item, idx) =>
                                    idx === fIdx ? { ...item, durationMs: ms } : item,
                                  ),
                                )
                              }
                            />
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`ts-ws-anim-del-${fIdx}`}
                              aria-label={t('tsw.removeAnimFrameAria')}
                              onClick={() =>
                                setAnimFramesDraft((prev) => prev.filter((_, idx) => idx !== fIdx))
                              }
                            >
                              <Icon name="trash" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <button
                  type="button"
                  className="button"
                  data-testid="ts-ws-save-props-btn"
                  onClick={handleSaveTileProperties}
                >
                  {t('tsw.applyTileProps')}
                </button>
              </div>
            ) : (
              <p className="panel-note">{t('tsw.noTilesMatch')}</p>
            )}
          </div>

          <div className="tile-ws-section">
            <div className="tile-ws-head">
              <span className="inspector-section-title">{t('tsw.exportTitle')}</span>
            </div>
            <div className="tile-ws-btn-row">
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
              {resolvedTileset ? (
                <button
                  type="button"
                  className="button button-accent"
                  data-testid="ts-ws-paint-tilemap-btn"
                  onClick={() => onPaintInTilemap(resolvedTileset.id, selectedTileIds[0])}
                >
                  <Icon name="brush" />
                  <span>{t('tsw.paintInTilemap')}</span>
                </button>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </section>
  )
}
