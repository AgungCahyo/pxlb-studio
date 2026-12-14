import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  decodeTilePixelMask,
  getDefaultTileAnchor,
  getTilesetSources,
  resolveTileDefinitionSourceAssetId,
  TILE_SIZE_PRESETS,
  type GridConfig,
  type Id,
  type ProjectDocument,
  type TileAnchor,
  type TilesetAsset,
  type TilesetSlicingMode,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioLocale, useStudioText } from '../../localeContext'
import { downloadBlob } from '../../export'
import { decodePngRgbaBytes } from '../../formats'
import {
  decodeTilesetSourceRgba,
  getTilesetDisplayDefinitions,
  sampleSourcePixelHex,
} from '../../tilemap/tileBitmapCache'
import {
  buildLassoSelectionMask,
  buildRectSelectionMask,
  detectObjectSelectionAtPoint,
  trimAtlasObjectToOpaquePixels,
  type AtlasDetectedObject,
  type AtlasPointPickMode,
  type AtlasRect,
  type AtlasSelectionCombineMode,
} from '../../tilemap/atlasSlicer'
import {
  addManualTileDefinitionInDocument,
  addTilesetSourceToTileset,
  applyAtlasSelectionMaskInDocument,
  applyAutoDetectedObjectsInDocument,
  clampSlicingRule,
  createTilesetFromClassic2D,
  deleteTileDefinitionInDocument,
  deleteTilesetAndUnusedSourceInDocument,
  duplicateTileDefinitionInDocument,
  duplicateTilesetInDocument,
  exportTilesetSheetAndMetadata,
  mergeTileDefinitionsInDocument,
  renameTilesetInDocument,
  reorderTilesetDefinitionsInDocument,
  resliceTilesetInDocument,
  setTilesetSlicingModeInDocument,
  setTilesetTransparentColorInDocument,
  splitTileDefinitionAtAxisInDocument,
  splitTileDefinitionByIslandsInDocument,
  subdivideTileDefinitionGridInDocument,
  trimTileDefinitionsInDocument,
  updateTileDefinitionInTileset,
} from '../../tilemap/tilemapEngine'
import { nextZoomStep } from '../../canvas/canvasZoom'
import { NumericInput } from '../../input/NumericInput'
import { StudioColorField } from '../StudioColorField'
import { CanvasZoomBar } from './CanvasZoomBar'
import {
  TilesetSourcePreviewCanvas,
  useTilesetSourceViewport,
  type SourceCanvasInteractionMode,
} from './TilesetSourcePreviewCanvas'
import { StudioContextMenu } from '../../contextMenu/StudioContextMenu'
import {
  buildTilesetItemContextMenu,
  buildTilesetSheetCanvasContextMenu,
  buildTilesetTileContextMenu,
} from '../../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../../contextMenu/useContextMenuLongPress'

function hasPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71 &&
    bytes[4] === 13 &&
    bytes[5] === 10 &&
    bytes[6] === 26 &&
    bytes[7] === 10
  )
}

export async function decodeTilesetImageFileToRgba(file: File): Promise<{
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
}> {
  if (typeof file.arrayBuffer === 'function') {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (hasPngSignature(bytes)) {
        const decoded = decodePngRgbaBytes(bytes)
        return {
          rgba: decoded.pixels,
          width: decoded.width,
          height: decoded.height,
        }
      }
    } catch {
      // Fallback to browser raster decoder for interlaced/16-bit PNGs or unsupported chunks
    }
  }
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
  readonly onTriggerUpload: (mode?: TilesetSlicingMode) => void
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
  const locale = useStudioLocale()
  const [renameDraft, setRenameDraft] = useState('')
  const [sliceW, setSliceW] = useState(16)
  const [sliceH, setSliceH] = useState(16)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [spacingX, setSpacingX] = useState(0)
  const [spacingY, setSpacingY] = useState(0)
  const [marginTop, setMarginTop] = useState(0)
  const [marginBottom, setMarginBottom] = useState(0)
  const [marginLeft, setMarginLeft] = useState(0)
  const [marginRight, setMarginRight] = useState(0)
  const [skipEmpty, setSkipEmpty] = useState(true)
  const [transparentKey, setTransparentKey] = useState<string | null>(null)
  const [slicerTab, setSlicerTab] = useState<TilesetSlicingMode>('grid')
  const [atlasTool, setAtlasTool] = useState<SourceCanvasInteractionMode>('region-edit')
  const [combineMode, setCombineMode] = useState<AtlasSelectionCombineMode>('replace')
  const [pickColorFromSheet, setPickColorFromSheet] = useState(false)
  const [magicPickMode, setMagicPickMode] = useState<AtlasPointPickMode>('island')
  const [trimOnDraw, setTrimOnDraw] = useState(true)
  const [detectGapPx, setDetectGapPx] = useState(0)
  const [detectMinSize, setDetectMinSize] = useState(1)
  const [colorTolerance, setColorTolerance] = useState(0)
  const [autoBgFromBorder, setAutoBgFromBorder] = useState(false)
  const [subgridCols, setSubgridCols] = useState(2)
  const [subgridRows, setSubgridRows] = useState(2)
  const [activeSourceId, setActiveSourceId] = useState<Id | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const addSourceInputRef = useRef<HTMLInputElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()

  const sourceBindings = useMemo(
    () => (resolvedTileset ? getTilesetSources(resolvedTileset) : []),
    [resolvedTileset],
  )

  useEffect(() => {
    if (!resolvedTileset) {
      setRenameDraft('')
      setSlicerTab('grid')
      setActiveSourceId(null)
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
    setMarginTop(rule.marginTop ?? 0)
    setMarginBottom(rule.marginBottom ?? 0)
    setMarginLeft(rule.marginLeft ?? 0)
    setMarginRight(rule.marginRight ?? 0)
    setSkipEmpty(rule.skipEmpty)
    setTransparentKey(resolvedTileset.transparentColor ?? null)
    setSlicerTab(resolvedTileset.slicingMode ?? 'grid')
    setActiveSourceId((prev) => {
      if (prev && sourceBindings.some((s) => s.id === prev || s.sourceAssetId === prev)) {
        return prev
      }
      return sourceBindings[0]?.id ?? resolvedTileset.sourceAssetId ?? null
    })
  }, [
    resolvedTileset?.id,
    resolvedTileset?.name,
    resolvedTileset?.tileWidth,
    resolvedTileset?.tileHeight,
    resolvedTileset?.slicingMode,
    resolvedTileset?.slicing,
    resolvedTileset?.transparentColor,
    resolvedTileset?.sourceAssetId,
    sourceBindings,
  ])

  const allDisplayDefs = useMemo<readonly TilesetTileDefinition[]>(
    () => (resolvedTileset ? getTilesetDisplayDefinitions(resolvedTileset) : []),
    [resolvedTileset],
  )

  const displayDefs = useMemo<readonly TilesetTileDefinition[]>(() => {
    if (!resolvedTileset) return []
    if (sourceBindings.length <= 1 || !activeSourceId) return allDisplayDefs
    return allDisplayDefs.filter(
      (d) =>
        d.sourceId === activeSourceId ||
        (!d.sourceId && activeSourceId === (sourceBindings[0]?.id ?? resolvedTileset.sourceAssetId)),
    )
  }, [allDisplayDefs, resolvedTileset, sourceBindings, activeSourceId])

  const primarySelectedDef = useMemo(() => {
    if (selectedTileIds.length !== 1) return null
    return allDisplayDefs.find((d) => d.id === selectedTileIds[0]) ?? null
  }, [allDisplayDefs, selectedTileIds])

  const primaryMaskPixelCount = useMemo(() => {
    if (!primarySelectedDef?.maskBase64) return null
    const mask = decodeTilePixelMask(
      primarySelectedDef.maskBase64,
      primarySelectedDef.width,
      primarySelectedDef.height,
    )
    if (!mask) return null
    let count = 0
    for (let i = 0; i < mask.length; i += 1) {
      if (mask[i] === 1) count += 1
    }
    return count
  }, [primarySelectedDef])

  const sourceAsset = useMemo(() => {
    if (!resolvedTileset) return null
    const binding = activeSourceId
      ? sourceBindings.find((s) => s.id === activeSourceId || s.sourceAssetId === activeSourceId)
      : sourceBindings[0]
    const targetAssetId =
      binding?.sourceAssetId ??
      resolveTileDefinitionSourceAssetId(resolvedTileset, primarySelectedDef)
    if (!targetAssetId) return null
    return documentModel.tilesetSources?.[targetAssetId] ?? null
  }, [documentModel.tilesetSources, resolvedTileset, sourceBindings, activeSourceId, primarySelectedDef])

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

  useEffect(() => {
    if (!open) setContextMenu(null)
  }, [open])

  if (!open) return null

  const effectiveInteractionMode: SourceCanvasInteractionMode = pickColorFromSheet
    ? 'eyedropper'
    : slicerTab === 'atlas'
      ? atlasTool
      : 'select'

  const handleSetTransparentColor = (nextColor: string | null) => {
    setTransparentKey(nextColor)
    if (resolvedTileset) {
      onCommitDocument(
        setTilesetTransparentColorInDocument(documentModel, resolvedTileset.id, nextColor),
        nextColor ? t('tsw.history.setColorKey') : t('tsw.history.clearColorKey'),
      )
    }
  }

  const handlePickColorAtPoint = (sx: number, sy: number) => {
    if (!decodedSource) return
    const hex = sampleSourcePixelHex(decodedSource, sx, sy)
    setPickColorFromSheet(false)
    if (!hex) return
    handleSetTransparentColor(hex)
  }

  const handleSwitchMode = (mode: TilesetSlicingMode) => {
    setSlicerTab(mode)
    setPickColorFromSheet(false)
    if (resolvedTileset && (resolvedTileset.slicingMode ?? 'grid') !== mode) {
      onCommitDocument(
        setTilesetSlicingModeInDocument(documentModel, resolvedTileset.id, mode),
        t('tsw.history.switchMode', { mode: mode === 'grid' ? t('tsw.modeGrid') : t('tsw.modeAtlas') }),
      )
    }
  }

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
        marginTop,
        marginBottom,
        marginLeft,
        marginRight,
        skipEmpty: nextSkip,
      },
      nextTransparent,
    )
    onCommitDocument(nextDoc, t('tsw.history.sliceSet', { name: resolvedTileset.name }))
    const nextCount = nextDoc.tilesets?.[resolvedTileset.id]?.definitions?.length ?? 0
    onNotify(t('tsw.toast.resliced', { name: resolvedTileset.name, count: nextCount }))
  }

  const handleAutoDetectObjects = (replace: boolean) => {
    if (!resolvedTileset) return
    const nextDoc = applyAutoDetectedObjectsInDocument(documentModel, resolvedTileset.id, {
      mergeGapPx: detectGapPx,
      minSize: detectMinSize,
      replace,
      transparentColor: transparentKey,
      colorTolerance,
      autoBgFromBorder,
    })
    onCommitDocument(
      nextDoc,
      replace
        ? t('tsw.history.detectObjects', { name: resolvedTileset.name })
        : t('tsw.history.appendDetected', { name: resolvedTileset.name }),
    )
    const nextDefs = nextDoc.tilesets?.[resolvedTileset.id]?.definitions ?? []
    if (nextDefs.length > 0 && (!selectedTileIds[0] || !nextDefs.some((d) => d.id === selectedTileIds[0]))) {
      onSelectTileIds([nextDefs[0]!.id])
    }
    onNotify(t('tsw.toast.detectedObjects', { name: resolvedTileset.name, count: nextDefs.length }))
  }

  const handleAutoDetectInsideSelected = () => {
    if (!resolvedTileset || !primarySelectedDef) return
    const prevCount = resolvedTileset.definitions?.length ?? 0
    const nextDoc = applyAutoDetectedObjectsInDocument(documentModel, resolvedTileset.id, {
      targetTileIdToReplace: primarySelectedDef.id,
      mergeGapPx: detectGapPx,
      minSize: detectMinSize,
      transparentColor: transparentKey,
      colorTolerance,
      autoBgFromBorder,
    })
    const nextDefs = nextDoc.tilesets?.[resolvedTileset.id]?.definitions ?? []
    if (nextDoc === documentModel) {
      onNotify(t('tsw.toast.emptyRegion'))
      return
    }
    onCommitDocument(nextDoc, t('tsw.history.detectInside'))
    const delta = Math.max(1, nextDefs.length - prevCount + 1)
    onNotify(t('tsw.toast.detectedObjects', { name: primarySelectedDef.name, count: delta }))
  }

  const commitAtlasSelection = (
    incoming: AtlasDetectedObject,
    historyLabel: string,
    trimIfNewOrAdd: boolean,
  ) => {
    if (!resolvedTileset) return
    let candidate: AtlasDetectedObject | null = incoming
    if (trimIfNewOrAdd && combineMode !== 'subtract' && decodedSource) {
      candidate = trimAtlasObjectToOpaquePixels(
        decodedSource.pixels,
        decodedSource.width,
        decodedSource.height,
        incoming,
        {
          transparentColor: transparentKey,
          colorTolerance,
          autoBgFromBorder,
        },
      )
      if (!candidate) {
        onNotify(t('tsw.toast.emptyRegion'))
        return
      }
    }
    const targetId = combineMode === 'replace' ? null : (selectedTileIds[0] ?? null)
    const res = applyAtlasSelectionMaskInDocument(documentModel, resolvedTileset.id, candidate, {
      mode: combineMode,
      targetTileId: targetId,
    })
    if (res.action === 'deleted') {
      onCommitDocument(res.document, t('tsw.history.subtractEmpty'))
      const remaining = res.document.tilesets?.[resolvedTileset.id]?.definitions ?? []
      onSelectTileIds(remaining[0] ? [remaining[0].id] : [])
      onNotify(t('tsw.toast.maskSubtractedEmpty'))
      return
    }
    if (!res.tileId) return
    onCommitDocument(res.document, historyLabel)
    onSelectTileIds([res.tileId])
  }

  const handleCreateTileRect = (rect: AtlasRect) => {
    if (!resolvedTileset) return
    if (decodedSource) {
      const built = buildRectSelectionMask(rect, decodedSource.width, decodedSource.height)
      if (built) {
        commitAtlasSelection(built.object, t('tsw.history.addManualObj'), trimOnDraw)
        return
      }
    }
    const res = addManualTileDefinitionInDocument(documentModel, resolvedTileset.id, rect, {
      trimToContent: trimOnDraw,
      transparentColor: transparentKey,
      colorTolerance,
      autoBgFromBorder,
    })
    if (!res.tileId) {
      onNotify(t('tsw.toast.emptyRegion'))
      return
    }
    onCommitDocument(res.document, t('tsw.history.addManualObj'))
    onSelectTileIds([res.tileId])
  }

  const handleCreateLasso = (points: readonly { readonly x: number; readonly y: number }[]) => {
    if (!resolvedTileset || !decodedSource) return
    const built = buildLassoSelectionMask(points, decodedSource.width, decodedSource.height)
    if (!built) return
    commitAtlasSelection(built.object, t('tsw.history.lassoObj'), trimOnDraw)
  }

  const handleUpdateTileRect = (tileId: Id, rect: AtlasRect) => {
    if (!resolvedTileset) return
    const nextDoc = updateTileDefinitionInTileset(documentModel, resolvedTileset.id, tileId, rect)
    onCommitDocument(nextDoc, t('tsw.history.resizeObj'))
  }

  const handleMagicPickAtPoint = (sx: number, sy: number) => {
    if (!resolvedTileset || !decodedSource) return
    const detected = detectObjectSelectionAtPoint(
      decodedSource.pixels,
      decodedSource.width,
      decodedSource.height,
      sx,
      sy,
      {
        mode: magicPickMode,
        transparentColor: transparentKey,
        colorTolerance,
        autoBgFromBorder,
        mergeGapPx: detectGapPx,
        searchRadius: 2,
      },
    )
    if (!detected) {
      if (combineMode === 'replace') {
        const hitExisting = displayDefs.find(
          (d) => sx >= d.x && sx < d.x + d.width && sy >= d.y && sy < d.y + d.height,
        )
        if (hitExisting) onSelectTileIds([hitExisting.id])
      }
      return
    }
    if (combineMode === 'replace') {
      const duplicate = displayDefs.find(
        (d) =>
          d.x === detected.x &&
          d.y === detected.y &&
          d.width === detected.width &&
          d.height === detected.height &&
          (d.maskBase64 ?? '') === (detected.maskBase64 ?? ''),
      )
      if (duplicate) {
        onSelectTileIds([duplicate.id])
        return
      }
    }
    commitAtlasSelection(detected, t('tsw.history.pickObj'), false)
  }

  const handleTrimSelected = () => {
    if (!resolvedTileset || selectedTileIds.length === 0) return
    const nextDoc = trimTileDefinitionsInDocument(
      documentModel,
      resolvedTileset.id,
      selectedTileIds,
      transparentKey,
      { colorTolerance, autoBgFromBorder },
    )
    onCommitDocument(nextDoc, t('tsw.history.trimObj'))
  }

  const handleMergeSelected = () => {
    if (!resolvedTileset || selectedTileIds.length < 2) return
    const res = mergeTileDefinitionsInDocument(documentModel, resolvedTileset.id, selectedTileIds)
    onCommitDocument(res.document, t('tsw.history.mergeObj'))
    if (res.mergedTileId) onSelectTileIds([res.mergedTileId])
  }

  const handleSplitSelected = () => {
    if (!resolvedTileset || !primarySelectedDef) return
    const res = splitTileDefinitionByIslandsInDocument(
      documentModel,
      resolvedTileset.id,
      primarySelectedDef.id,
      {
        mergeGapPx: detectGapPx,
        minSize: detectMinSize,
        transparentColor: transparentKey,
        colorTolerance,
        autoBgFromBorder,
      },
    )
    if (res.createdTileIds.length > 1) {
      onCommitDocument(res.document, t('tsw.history.splitIslands'))
      onSelectTileIds(res.createdTileIds)
    } else if (res.createdTileIds.length === 1) {
      if (res.document !== documentModel) {
        onCommitDocument(res.document, t('tsw.history.splitIslands'))
      }
      onNotify(t('tsw.toast.noGapSplitHint'))
    }
  }

  const handleSplitSelectedAtAxis = (axis: 'x' | 'y') => {
    if (!resolvedTileset || !primarySelectedDef) return
    const res = splitTileDefinitionAtAxisInDocument(
      documentModel,
      resolvedTileset.id,
      primarySelectedDef.id,
      axis,
    )
    if (res.createdTileIds.length > 0) {
      onCommitDocument(res.document, axis === 'x' ? t('tsw.history.splitVert') : t('tsw.history.splitHoriz'))
      onSelectTileIds(res.createdTileIds)
    }
  }

  const handleSubdivideSelectedGrid = () => {
    if (!resolvedTileset || !primarySelectedDef) return
    const res = subdivideTileDefinitionGridInDocument(
      documentModel,
      resolvedTileset.id,
      primarySelectedDef.id,
      subgridCols,
      subgridRows,
      { trimToContent: false },
    )
    if (res.createdTileIds.length > 0) {
      onCommitDocument(res.document, t('tsw.history.subslice', { cols: subgridCols, rows: subgridRows }))
      onSelectTileIds(res.createdTileIds)
    }
  }

  const handleDeleteSelected = () => {
    if (!resolvedTileset || selectedTileIds.length === 0) return
    let nextDoc = documentModel
    const removing = new Set(selectedTileIds)
    for (const id of selectedTileIds) {
      nextDoc = deleteTileDefinitionInDocument(nextDoc, resolvedTileset.id, id)
    }
    onCommitDocument(nextDoc, t('tsw.history.delObjs'))
    const remaining = nextDoc.tilesets?.[resolvedTileset.id]?.definitions ?? []
    const fallback = remaining.find((d) => !removing.has(d.id))
    onSelectTileIds(fallback ? [fallback.id] : [])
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
    onCommitDocument(
      renameTilesetInDocument(documentModel, resolvedTileset.id, trimmed),
      t('tsw.history.renameSet'),
    )
  }

  const handleDeleteTileset = (ts: TilesetAsset) => {
    const nextDoc = deleteTilesetAndUnusedSourceInDocument(documentModel, ts.id)
    onCommitDocument(nextDoc, t('tsw.history.deleteSet', { name: ts.name }))
    const remaining = Object.keys(nextDoc.tilesets ?? {})
    onSelectTileset(remaining[0] ?? null)
    onNotify(t('tsw.toast.deletedSet', { name: ts.name }))
  }

  const exportTilesetByRef = (ts: TilesetAsset) => {
    const exported = exportTilesetSheetAndMetadata(documentModel, ts.id, 1)
    if (!exported) return
    const slug =
      ts.name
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

  const handleExportTileset = () => {
    if (!resolvedTileset) return
    exportTilesetByRef(resolvedTileset)
  }

  const openTilesetChipContextMenu = (
    ts: TilesetAsset,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
  ) => {
    setContextMenu(
      buildTilesetItemContextMenu({
        locale,
        anchor,
        tilesetName: ts.name,
        returnFocusTo,
        actions: {
          onRename: () => {
            onSelectTileset(ts.id)
            setRenameDraft(ts.name)
            requestAnimationFrame(() => {
              renameInputRef.current?.focus()
              renameInputRef.current?.select()
            })
          },
          onDuplicate: () => {
            const dup = duplicateTilesetInDocument(documentModel, ts.id, 'Copy')
            if (!dup.duplicatedTileset) return
            onCommitDocument(dup.document, `${t('ctx.tileset.duplicate')} ${ts.name}`)
            onSelectTileset(dup.duplicatedTileset.id)
          },
          onExport: () => exportTilesetByRef(ts),
          onDelete: () => handleDeleteTileset(ts),
        },
      }),
    )
  }

  const openSourcePreviewContextMenu = (
    anchor: ContextMenuAnchor,
    hitTile: TilesetTileDefinition | null,
    returnFocusTo: HTMLElement | null,
  ) => {
    if (hitTile && resolvedTileset) {
      if (!selectedTileIds.includes(hitTile.id)) {
        onSelectTileIds([hitTile.id])
      }
      const defs = resolvedTileset.definitions ?? []
      const explicitIdx = defs.findIndex((d) => d.id === hitTile.id)
      if (explicitIdx >= 0) {
        setContextMenu(
          buildTilesetTileContextMenu({
            locale,
            anchor,
            tileName: hitTile.name,
            canMoveUp: explicitIdx > 0,
            canMoveDown: explicitIdx < defs.length - 1,
            returnFocusTo,
            actions: {
              onDuplicate: () => {
                const res = duplicateTileDefinitionInDocument(
                  documentModel,
                  resolvedTileset.id,
                  hitTile.id,
                )
                onCommitDocument(res.document, t('tsw.history.dupTile'))
                if (res.duplicatedTileId) onSelectTileIds([res.duplicatedTileId])
              },
              ...(decodedSource
                ? {
                    onTrimBounds: () => {
                      const nextDoc = trimTileDefinitionsInDocument(
                        documentModel,
                        resolvedTileset.id,
                        [hitTile.id],
                        transparentKey,
                        { colorTolerance, autoBgFromBorder },
                      )
                      onCommitDocument(nextDoc, t('tsw.history.trimObj'))
                    },
                  }
                : {}),
              onMoveUp: () => {
                if (explicitIdx <= 0) return
                onCommitDocument(
                  reorderTilesetDefinitionsInDocument(
                    documentModel,
                    resolvedTileset.id,
                    explicitIdx,
                    explicitIdx - 1,
                  ),
                  t('tsw.history.reorderTile'),
                )
              },
              onMoveDown: () => {
                if (explicitIdx >= defs.length - 1) return
                onCommitDocument(
                  reorderTilesetDefinitionsInDocument(
                    documentModel,
                    resolvedTileset.id,
                    explicitIdx,
                    explicitIdx + 1,
                  ),
                  t('tsw.history.reorderTile'),
                )
              },
              onDelete: () => {
                const nextDoc = deleteTileDefinitionInDocument(
                  documentModel,
                  resolvedTileset.id,
                  hitTile.id,
                )
                onCommitDocument(nextDoc, t('tsw.history.delObjs'))
                const remaining = nextDoc.tilesets?.[resolvedTileset.id]?.definitions ?? []
                onSelectTileIds(remaining[0] ? [remaining[0].id] : [])
              },
            },
          }),
        )
        return
      }
    }

    setContextMenu(
      buildTilesetSheetCanvasContextMenu({
        locale,
        anchor,
        slicingMode: slicerTab,
        returnFocusTo,
        actions: {
          onResliceOrDetect: () => {
            if (slicerTab === 'atlas') handleAutoDetectObjects(true)
            else handleApplySlicing()
          },
          onZoomIn: () => sourceViewport.applyZoomAt(nextZoomStep(sourceViewport.zoom, 1)),
          onZoomOut: () => sourceViewport.applyZoomAt(nextZoomStep(sourceViewport.zoom, -1)),
          onFitView: sourceViewport.fitToViewport,
        },
      }),
    )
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

  const handleAddSourceFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !resolvedTileset) return
    try {
      const { rgba, width, height } = await decodeTilesetImageFileToRgba(file)
      const sourceName = file.name.replace(/\.[^.]+$/, '') || file.name
      const res = addTilesetSourceToTileset(documentModel, resolvedTileset.id, {
        sourceName,
        rgba,
        width,
        height,
      })
      if (!res.binding) {
        onNotify(t('tsw.toast.importFailed'))
        return
      }
      onCommitDocument(res.document, t('tsw.history.addSheet', { name: sourceName }))
      setActiveSourceId(res.binding.id)
      onNotify(t('tsw.toast.sourceAdded', { name: sourceName, tileset: resolvedTileset.name }))
    } catch {
      onNotify(t('tsw.toast.importFailed'))
    }
  }

  return (
    <section
      className="tile-ws-slicer-drawer bevel-panel"
      data-testid="tm-ws-slicer-panel"
      aria-label={t('tsw.slicingTitle')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        ref={addSourceInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        data-testid="ts-ws-add-source-input"
        onChange={handleAddSourceFileChange}
      />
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
            onClick={() => onTriggerUpload('grid')}
          >
            <Icon name="image" />
            <span>{t('tsw.uploadSheet')}</span>
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="ts-ws-upload-atlas-btn"
            onClick={() => onTriggerUpload('atlas')}
          >
            <Icon name="selection" />
            <span>{t('tsw.importAtlasBtn')}</span>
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
                  ref={renameInputRef}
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

          {slicerTab === 'atlas' && resolvedTileset ? (
            <div className="tile-ws-tool-subbar" data-testid="ts-ws-atlas-toolbar">
              <button
                type="button"
                className={`mini-button ${!pickColorFromSheet && atlasTool === 'region-edit' ? 'active' : ''}`}
                data-testid="ts-ws-tool-edit"
                aria-pressed={!pickColorFromSheet && atlasTool === 'region-edit'}
                onClick={() => {
                  setPickColorFromSheet(false)
                  setAtlasTool('region-edit')
                }}
              >
                <Icon name="move" />
                <span>{t('tsw.toolSelectResize')}</span>
              </button>
              <button
                type="button"
                className={`mini-button ${!pickColorFromSheet && atlasTool === 'draw-rect' ? 'active' : ''}`}
                data-testid="ts-ws-tool-draw"
                aria-pressed={!pickColorFromSheet && atlasTool === 'draw-rect'}
                onClick={() => {
                  setPickColorFromSheet(false)
                  setAtlasTool('draw-rect')
                }}
              >
                <Icon name="rect" />
                <span>{t('tsw.toolDrawBox')}</span>
              </button>
              <button
                type="button"
                className={`mini-button ${!pickColorFromSheet && atlasTool === 'lasso' ? 'active' : ''}`}
                data-testid="ts-ws-tool-lasso"
                aria-pressed={!pickColorFromSheet && atlasTool === 'lasso'}
                onClick={() => {
                  setPickColorFromSheet(false)
                  setAtlasTool('lasso')
                }}
              >
                <Icon name="lasso" />
                <span>{t('tsw.toolLasso')}</span>
              </button>
              <button
                type="button"
                className={`mini-button ${!pickColorFromSheet && atlasTool === 'magic-pick' ? 'active' : ''}`}
                data-testid="ts-ws-tool-pick"
                aria-pressed={!pickColorFromSheet && atlasTool === 'magic-pick'}
                onClick={() => {
                  setPickColorFromSheet(false)
                  setAtlasTool('magic-pick')
                }}
              >
                <Icon name="wand" />
                <span>{t('tsw.toolMagicPick')}</span>
              </button>
              {!pickColorFromSheet &&
              (atlasTool === 'draw-rect' || atlasTool === 'lasso' || atlasTool === 'magic-pick') ? (
                <div className="tile-ws-subbar-group" data-testid="ts-ws-combine-group">
                  <button
                    type="button"
                    className={`mini-button ${combineMode === 'replace' ? 'active' : ''}`}
                    data-testid="ts-ws-combine-replace"
                    aria-pressed={combineMode === 'replace'}
                    onClick={() => setCombineMode('replace')}
                  >
                    <span>{t('tsw.combineReplace')}</span>
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${combineMode === 'add' ? 'active' : ''}`}
                    data-testid="ts-ws-combine-add"
                    aria-pressed={combineMode === 'add'}
                    onClick={() => setCombineMode('add')}
                  >
                    <span>{t('tsw.combineAdd')}</span>
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${combineMode === 'subtract' ? 'active' : ''}`}
                    data-testid="ts-ws-combine-sub"
                    aria-pressed={combineMode === 'subtract'}
                    disabled={selectedTileIds.length === 0}
                    onClick={() => setCombineMode('subtract')}
                  >
                    <span>{t('tsw.combineSubtract')}</span>
                  </button>
                </div>
              ) : null}
              {!pickColorFromSheet && (atlasTool === 'draw-rect' || atlasTool === 'lasso') ? (
                <label className="tile-ws-subbar-check">
                  <input
                    type="checkbox"
                    checked={trimOnDraw}
                    data-testid="ts-ws-trim-on-draw"
                    onChange={(e) => setTrimOnDraw(e.target.checked)}
                  />
                  <span>{t('tsw.autoTrimBox')}</span>
                </label>
              ) : null}
              {!pickColorFromSheet && atlasTool === 'magic-pick' ? (
                <select
                  value={magicPickMode}
                  aria-label={t('tsw.toolMagicPick')}
                  data-testid="ts-ws-pick-mode"
                  onChange={(e) => setMagicPickMode(e.target.value as AtlasPointPickMode)}
                >
                  <option value="island">{t('tsw.pickModeIsland')}</option>
                  <option value="color-match">{t('tsw.pickModeColor')}</option>
                  <option value="color-global">{t('tsw.pickModeColorGlobal')}</option>
                </select>
              ) : null}
            </div>
          ) : null}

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
              marginTop,
              marginBottom,
              marginLeft,
              marginRight,
              skipEmpty,
            }}
            showSlicingGrid={slicerTab === 'grid'}
            interactionMode={effectiveInteractionMode}
            transparentColorOverride={transparentKey}
            colorTolerance={colorTolerance}
            canvasTestId="ts-ws-sheet-canvas"
            viewportClassName="tile-ws-slicer-viewport"
            emptyMessage={t('tsw.noSourcePreview')}
            onSelectTileId={handleSelectTileFromSheet}
            onUpdateTileRect={handleUpdateTileRect}
            onCreateTileRect={handleCreateTileRect}
            onCreateLasso={handleCreateLasso}
            onMagicPickAtPoint={handleMagicPickAtPoint}
            onPickColorAtPoint={handlePickColorAtPoint}
            onDeleteSelectedTiles={handleDeleteSelected}
            onCanvasContextMenu={(e, hitTile) =>
              openSourcePreviewContextMenu(
                { clientX: e.clientX, clientY: e.clientY },
                hitTile,
                e.currentTarget,
              )
            }
            onCanvasContextKey={(e, hitTile) =>
              openSourcePreviewContextMenu(
                getKeyboardContextAnchor(e.currentTarget),
                hitTile,
                e.currentTarget,
              )
            }
          />
        </div>

        <div className="tile-ws-slicer-form-col">
          {tilesets.length > 0 ? (
            <div className="tile-ws-set-chips" data-testid="ts-ws-set-list">
              {tilesets.map((ts, idx) => {
                const longPressSet = bindTouchLongPress((x, y, target) =>
                  openTilesetChipContextMenu(ts, { clientX: x, clientY: y }, target),
                )
                return (
                  <button
                    key={ts.id}
                    type="button"
                    className={`mini-button ${resolvedTileset?.id === ts.id ? 'active' : ''}`}
                    data-testid={`ts-ws-set-item-${idx}`}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      openTilesetChipContextMenu(
                        ts,
                        { clientX: e.clientX, clientY: e.clientY },
                        e.currentTarget,
                      )
                    }}
                    onKeyDown={(e) => {
                      if (!isContextMenuKeyEvent(e)) return
                      e.preventDefault()
                      e.stopPropagation()
                      openTilesetChipContextMenu(
                        ts,
                        getKeyboardContextAnchor(e.currentTarget),
                        e.currentTarget,
                      )
                    }}
                    onPointerDown={longPressSet.onPointerDown}
                    onPointerMove={longPressSet.onPointerMove}
                    onPointerUp={longPressSet.onPointerUp}
                    onPointerCancel={longPressSet.onPointerCancel}
                    onClick={() => {
                      if (consumeSuppressedClick()) return
                      onSelectTileset(ts.id)
                    }}
                  >
                    {ts.name} ({ts.definitions?.length ?? 0})
                  </button>
                )
              })}
            </div>
          ) : null}

          {resolvedTileset ? (
            <div className="tile-ws-source-binding-bar" data-testid="ts-ws-source-bar">
              {sourceBindings.length > 0 ? (
                <select
                  value={activeSourceId ?? sourceBindings[0]?.id ?? ''}
                  aria-label={t('tsw.sourcesTitle')}
                  data-testid="ts-ws-source-select"
                  onChange={(e) => setActiveSourceId(e.target.value)}
                >
                  {sourceBindings.map((sb) => (
                    <option key={sb.id} value={sb.id}>
                      {sb.name ?? documentModel.tilesetSources?.[sb.sourceAssetId]?.name ?? sb.id}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="tile-ws-meta">{t('tsw.sourcesTitle')}</span>
              )}
              <button
                type="button"
                className="mini-button"
                data-testid="ts-ws-add-source-btn"
                onClick={() => addSourceInputRef.current?.click()}
              >
                <Icon name="plus" />
                <span>{t('tsw.addSourceBtn')}</span>
              </button>
            </div>
          ) : null}

          <div className="tile-ws-mode-tabs" role="tablist" aria-label={t('tsw.slicingTitle')}>
            <button
              type="button"
              role="tab"
              aria-selected={slicerTab === 'grid'}
              className={`mini-button ${slicerTab === 'grid' ? 'active' : ''}`}
              data-testid="ts-ws-mode-grid"
              onClick={() => handleSwitchMode('grid')}
            >
              <Icon name="grid" />
              <span>{t('tsw.modeGrid')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={slicerTab === 'atlas'}
              className={`mini-button ${slicerTab === 'atlas' ? 'active' : ''}`}
              data-testid="ts-ws-mode-atlas"
              onClick={() => handleSwitchMode('atlas')}
            >
              <Icon name="selection" />
              <span>{t('tsw.modeAtlas')}</span>
            </button>
          </div>

          {slicerTab === 'grid' ? (
            <>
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
                <label>
                  <span>{t('tsw.marginTopLabel')}</span>
                  <NumericInput
                    min={0}
                    max={256}
                    value={marginTop}
                    data-testid="ts-ws-margin-top"
                    commitOnValidChange
                    onCommit={setMarginTop}
                  />
                </label>
                <label>
                  <span>{t('tsw.marginBottomLabel')}</span>
                  <NumericInput
                    min={0}
                    max={256}
                    value={marginBottom}
                    data-testid="ts-ws-margin-bottom"
                    commitOnValidChange
                    onCommit={setMarginBottom}
                  />
                </label>
                <label>
                  <span>{t('tsw.marginLeftLabel')}</span>
                  <NumericInput
                    min={0}
                    max={256}
                    value={marginLeft}
                    data-testid="ts-ws-margin-left"
                    commitOnValidChange
                    onCommit={setMarginLeft}
                  />
                </label>
                <label>
                  <span>{t('tsw.marginRightLabel')}</span>
                  <NumericInput
                    min={0}
                    max={256}
                    value={marginRight}
                    data-testid="ts-ws-margin-right"
                    commitOnValidChange
                    onCommit={setMarginRight}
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
            </>
          ) : (
            <>
              <div className="tile-ws-form-grid">
                <label>
                  <span>{t('tsw.detectGapLabel')}</span>
                  <NumericInput
                    min={0}
                    max={16}
                    value={detectGapPx}
                    data-testid="ts-ws-detect-gap"
                    commitOnValidChange
                    onCommit={setDetectGapPx}
                  />
                </label>
                <label>
                  <span>{t('tsw.detectMinLabel')}</span>
                  <NumericInput
                    min={1}
                    max={64}
                    value={detectMinSize}
                    data-testid="ts-ws-detect-min"
                    commitOnValidChange
                    onCommit={setDetectMinSize}
                  />
                </label>
                <label>
                  <span>{t('tsw.colorToleranceLabel')}</span>
                  <NumericInput
                    min={0}
                    max={64}
                    value={colorTolerance}
                    data-testid="ts-ws-colorkey-tol"
                    commitOnValidChange
                    onCommit={setColorTolerance}
                  />
                </label>
                <label className="check-row tile-ws-grid-check">
                  <input
                    type="checkbox"
                    checked={autoBgFromBorder}
                    data-testid="ts-ws-auto-bg"
                    onChange={(e) => setAutoBgFromBorder(e.target.checked)}
                  />
                  <span>{t('tsw.autoBgEdges')}</span>
                </label>
              </div>

              <div className="tile-ws-btn-row">
                <button
                  type="button"
                  className="button button-accent"
                  data-testid="ts-ws-auto-detect-btn"
                  disabled={!resolvedTileset || !decodedSource}
                  onClick={() => handleAutoDetectObjects(true)}
                >
                  <Icon name="wand" />
                  <span>{t('tsw.autoDetectReplace')}</span>
                </button>
                <button
                  type="button"
                  className="button"
                  data-testid="ts-ws-auto-detect-append-btn"
                  disabled={!resolvedTileset || !decodedSource}
                  onClick={() => handleAutoDetectObjects(false)}
                >
                  <Icon name="plus" />
                  <span>{t('tsw.autoDetectAppend')}</span>
                </button>
                {primarySelectedDef ? (
                  <button
                    type="button"
                    className="button"
                    data-testid="ts-ws-detect-region-btn"
                    disabled={!resolvedTileset || !decodedSource}
                    onClick={handleAutoDetectInsideSelected}
                  >
                    <Icon name="selection" />
                    <span>{t('tsw.detectInsideRegion')}</span>
                  </button>
                ) : null}
              </div>

              {primarySelectedDef && resolvedTileset ? (
                <div className="tile-ws-subblock" data-testid="ts-ws-obj-inspector">
                  <div className="tile-ws-head">
                    <span className="tile-ws-active-name">{primarySelectedDef.name}</span>
                    <span className="tile-ws-meta tabular" data-testid="ts-ws-obj-mask-meta">
                      {primarySelectedDef.width}×{primarySelectedDef.height}
                      {primarySelectedDef.atlasCoords
                        ? ` · (${primarySelectedDef.atlasCoords.col},${primarySelectedDef.atlasCoords.row})`
                        : ''}
                      {primaryMaskPixelCount !== null
                        ? ` · ${t('tsw.maskedPixelsMeta', { count: primaryMaskPixelCount })}`
                        : ''}
                    </span>
                  </div>
                  <div className="tile-ws-form-grid">
                    <label>
                      <span>X</span>
                      <NumericInput
                        min={0}
                        max={Math.max(0, (decodedSource?.width ?? 2048) - 1)}
                        value={primarySelectedDef.x}
                        data-testid="ts-ws-obj-x"
                        commitOnValidChange
                        onCommit={(x) =>
                          handleUpdateTileRect(primarySelectedDef.id, {
                            x,
                            y: primarySelectedDef.y,
                            width: primarySelectedDef.width,
                            height: primarySelectedDef.height,
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>Y</span>
                      <NumericInput
                        min={0}
                        max={Math.max(0, (decodedSource?.height ?? 2048) - 1)}
                        value={primarySelectedDef.y}
                        data-testid="ts-ws-obj-y"
                        commitOnValidChange
                        onCommit={(y) =>
                          handleUpdateTileRect(primarySelectedDef.id, {
                            x: primarySelectedDef.x,
                            y,
                            width: primarySelectedDef.width,
                            height: primarySelectedDef.height,
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>{t('tsw.widthShort')}</span>
                      <NumericInput
                        min={1}
                        max={decodedSource?.width ?? 2048}
                        value={primarySelectedDef.width}
                        data-testid="ts-ws-obj-w"
                        commitOnValidChange
                        onCommit={(width) =>
                          handleUpdateTileRect(primarySelectedDef.id, {
                            x: primarySelectedDef.x,
                            y: primarySelectedDef.y,
                            width,
                            height: primarySelectedDef.height,
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>{t('tsw.heightShort')}</span>
                      <NumericInput
                        min={1}
                        max={decodedSource?.height ?? 2048}
                        value={primarySelectedDef.height}
                        data-testid="ts-ws-obj-h"
                        commitOnValidChange
                        onCommit={(height) =>
                          handleUpdateTileRect(primarySelectedDef.id, {
                            x: primarySelectedDef.x,
                            y: primarySelectedDef.y,
                            width: primarySelectedDef.width,
                            height,
                          })
                        }
                      />
                    </label>
                  </div>
                  <label className="tile-ws-scale-row">
                    <span>{t('tsw.anchorLabel')}</span>
                    <select
                      value={
                        primarySelectedDef.anchor ??
                        getDefaultTileAnchor(resolvedTileset.slicingMode)
                      }
                      data-testid="ts-ws-obj-anchor"
                      onChange={(e) =>
                        onCommitDocument(
                          updateTileDefinitionInTileset(
                            documentModel,
                            resolvedTileset.id,
                            primarySelectedDef.id,
                            { anchor: e.target.value as TileAnchor },
                          ),
                          t('tsw.history.updateAnchor'),
                        )
                      }
                    >
                      <option value="bottom-left">{t('tsw.anchorBottomLeft')}</option>
                      <option value="top-left">{t('tsw.anchorTopLeft')}</option>
                      <option value="bottom-center">{t('tsw.anchorBottomCenter')}</option>
                      <option value="center">{t('tsw.anchorCenter')}</option>
                    </select>
                  </label>
                </div>
              ) : selectedTileIds.length > 1 ? (
                <div className="tile-ws-subblock">
                  <span className="tile-ws-meta tabular">
                    {t('tsw.multiSelectedCount', { count: selectedTileIds.length })}
                  </span>
                </div>
              ) : null}

              {resolvedTileset && selectedTileIds.length > 0 ? (
                <div className="tile-ws-btn-row compact" data-testid="ts-ws-obj-actions">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-obj-trim-btn"
                    disabled={!decodedSource}
                    onClick={handleTrimSelected}
                  >
                    <span>{t('tsw.trimRegion')}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-obj-merge-btn"
                    disabled={selectedTileIds.length < 2}
                    onClick={handleMergeSelected}
                  >
                    <span>{t('tsw.mergeRegions')}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-obj-split-btn"
                    disabled={!primarySelectedDef || !decodedSource}
                    onClick={handleSplitSelected}
                  >
                    <span>{t('tsw.splitRegion')}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-obj-del-btn"
                    onClick={handleDeleteSelected}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              ) : null}

              {resolvedTileset && primarySelectedDef ? (
                <div className="tile-ws-manual-split-bar" data-testid="ts-ws-manual-split-bar">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-split-v-btn"
                    disabled={primarySelectedDef.width < 2}
                    onClick={() => handleSplitSelectedAtAxis('x')}
                  >
                    <span>{t('tsw.splitVertical')}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-split-h-btn"
                    disabled={primarySelectedDef.height < 2}
                    onClick={() => handleSplitSelectedAtAxis('y')}
                  >
                    <span>{t('tsw.splitHorizontal')}</span>
                  </button>
                  <div className="tile-ws-subgrid-inputs">
                    <NumericInput
                      min={1}
                      max={32}
                      value={subgridCols}
                      data-testid="ts-ws-subgrid-cols"
                      commitOnValidChange
                      onCommit={setSubgridCols}
                    />
                    <span className="tile-ws-meta">×</span>
                    <NumericInput
                      min={1}
                      max={32}
                      value={subgridRows}
                      data-testid="ts-ws-subgrid-rows"
                      commitOnValidChange
                      onCommit={setSubgridRows}
                    />
                  </div>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-subgrid-btn"
                    disabled={subgridCols * subgridRows <= 1}
                    onClick={handleSubdivideSelectedGrid}
                  >
                    <span>{t('tsw.subsliceGrid')}</span>
                  </button>
                </div>
              ) : null}
            </>
          )}

          <div className="tile-ws-colorkey-row">
            <span>{t('tsw.transparentKey')}</span>
            <StudioColorField
              label={t('tsw.transparentKey')}
              value={transparentKey ?? '#ff00ff'}
              testId="ts-ws-colorkey-input"
              onChange={handleSetTransparentColor}
            />
            <button
              type="button"
              className={`mini-button ${pickColorFromSheet ? 'active' : ''}`}
              data-testid="ts-ws-colorkey-pick-btn"
              aria-pressed={pickColorFromSheet}
              aria-label={t('tsw.pickBgColor')}
              title={t('tsw.pickBgColor')}
              disabled={!decodedSource}
              onClick={() => setPickColorFromSheet((v) => !v)}
            >
              <Icon name="eyedropper" />
            </button>
            {transparentKey !== null ? (
              <button
                type="button"
                className="mini-button"
                data-testid="ts-ws-colorkey-clear-btn"
                onClick={() => handleSetTransparentColor(null)}
              >
                {t('tsw.clearColorKey')}
              </button>
            ) : null}
          </div>

          <div className="tile-ws-btn-row">
            {slicerTab === 'grid' ? (
              <button
                type="button"
                className="button button-accent"
                data-testid="ts-ws-reslice-btn"
                disabled={!resolvedTileset}
                onClick={() => handleApplySlicing()}
              >
                {t('tsw.applyReslice')}
              </button>
            ) : null}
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
      <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
    </section>
  )
}
