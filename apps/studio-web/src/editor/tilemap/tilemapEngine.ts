import {
  addTilemapLayerInDocument,
  applyTilemapCellEditsInDocument,
  composeTileTransformState,
  createEmptyTilemapData,
  createIdFactory,
  decodeTilePixelMask,
  encodeTilePixelMask,
  ensureDocHasTilemap,
  findCel,
  getTilemapCellFromLayer,
  getTilesetSources,
  isFullTilePixelMask,
  normalizeTileRotation,
  remapTilePixelMaskToRect,
  removeTilesetFromDocument,
  removeTilesetSourceAssetInDocument,
  resolveTileDefinitionSourceAssetId,
  retireClassicTilemapLayer,
  setDocumentTilemap,
  setDocumentTileset,
  setTilesetSourceAssetInDocument,
  UNASSIGNED_TILE_INDEX,
  type CellGridSpan,
  type Id,
  type PixelPoint,
  type ProjectDocument,
  type TileAlternativeDefinition,
  type TileAnchor,
  type TileAnimationFrameRef,
  type TileCollisionSpec,
  type TileTerrainRule,
  type TilemapCellPlacement,
  type TilemapProjectData,
  type TilesetAsset,
  type TilesetSlicingMode,
  type TilesetSlicingRule,
  type TilesetSourceAsset,
  type TilesetSourceBinding,
  type TilesetTile,
  type TilesetTileDefinition,
} from '@pxlb/document'
import {
  clampSlicingRule,
  copyTilemapSelection,
  computeTileRectPlacements,
  deleteTilemapSelection,
  expandTileSpanFootprintCoords,
  floodFillTilemapLayer,
  moveTilemapSelection,
  normalizeTilemapSelection,
  pasteTilemapBlock,
  readTilemapSelectionCells,
  renderTilemapCompositeRgba as renderTilemapCompositeEngineRgba,
  resolveAnimatedTileId,
  sliceSourceIntoTileDefinitions,
  stepTileCellsBresenham,
  transformTilemapSelection,
  type TilemapClipboard,
  type TilemapSelectionRect,
} from '@pxlb/engine'
import { scaleRgbaNearest } from '../export'
import { encodeRgbaPngBytes } from '../formats'
import { compositeDocument, hexToRgb } from '../model'
import { decodeTilesetTileBuffer, ensureTilesetForTilemapLayer } from '../tileset'
import {
  clampAtlasRect,
  combineAtlasSelectionObjects,
  detectOpaqueObjectsWithMasks,
  extractSelectionMaskFromDefinition,
  mergeAtlasRects,
  splitAtlasRectAtAxis,
  subdivideAtlasRectGrid,
  trimAtlasObjectToOpaquePixels,
  trimMaskToNonZeroPixels,
  type AtlasDetectedObject,
  type AtlasRect,
  type AtlasSelectionCombineMode,
} from './atlasSlicer'
import {
  bytesToPngBase64,
  computeRgbaHash,
  decodeTilesetSourceRgba,
  extractTileRgbaFromSource,
  getTilesetDisplayDefinitions,
  resolveLegacyTileRgba,
  resolveTileRgba,
} from './tileBitmapCache'

const makeTsId = createIdFactory('tileset')

export {
  clampSlicingRule,
  composeTileTransformState,
  computeTileRectPlacements,
  copyTilemapSelection,
  deleteTilemapSelection,
  expandTileSpanFootprintCoords,
  floodFillTilemapLayer,
  moveTilemapSelection,
  normalizeTilemapSelection,
  pasteTilemapBlock,
  readTilemapSelectionCells,
  resolveAnimatedTileId,
  sliceSourceIntoTileDefinitions,
  stepTileCellsBresenham,
  transformTilemapSelection,
  type TilemapClipboard,
  type TilemapSelectionRect,
}

export function createTilesetFromRgbaSource(
  doc: ProjectDocument,
  options: {
    readonly name: string
    readonly sourceName: string
    readonly rgba: Uint8ClampedArray
    readonly width: number
    readonly height: number
    readonly slicing?: Partial<TilesetSlicingRule>
    readonly slicingMode?: TilesetSlicingMode
    readonly autoDetectOptions?: {
      readonly mergeGapPx?: number
      readonly minSize?: number
      readonly colorTolerance?: number
      readonly autoBgFromBorder?: boolean
    }
    readonly transparentColor?: string | null
  },
): { readonly document: ProjectDocument; readonly tileset: TilesetAsset; readonly source: TilesetSourceAsset } {
  const w = Math.max(1, Math.round(options.width))
  const h = Math.max(1, Math.round(options.height))
  const pngBytes = encodeRgbaPngBytes(options.rgba, w, h)
  const contentHash = computeRgbaHash(options.rgba)
  const existingMatch = Object.values(doc.tilesetSources ?? {}).find(
    (s) => s.width === w && s.height === h && s.contentHash === contentHash,
  )

  const source: TilesetSourceAsset = existingMatch ?? {
    id: makeTsId('src'),
    name: options.sourceName.trim() || options.name.trim() || 'Spritesheet',
    width: w,
    height: h,
    contentHash,
    pngBase64: bytesToPngBase64(pngBytes),
    createdAt: new Date().toISOString(),
  }

  const slicingMode: TilesetSlicingMode = options.slicingMode ?? 'grid'
  const rule = clampSlicingRule(options.slicing)
  const defs: TilesetTileDefinition[] =
    slicingMode === 'atlas'
      ? detectOpaqueObjectsWithMasks(options.rgba, w, h, {
          transparentColor: options.transparentColor ?? null,
          mergeGapPx: options.autoDetectOptions?.mergeGapPx ?? 0,
          minSize: options.autoDetectOptions?.minSize ?? 1,
          colorTolerance: options.autoDetectOptions?.colorTolerance,
          autoBgFromBorder: options.autoDetectOptions?.autoBgFromBorder,
        }).map((obj, idx) => ({
          id: makeTsId('tile'),
          name: `Object ${idx + 1}`,
          sourceId: source.id,
          x: obj.x,
          y: obj.y,
          width: obj.width,
          height: obj.height,
          ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
        }))
      : sliceSourceIntoTileDefinitions(
          options.rgba,
          w,
          h,
          rule,
          options.transparentColor ?? null,
          [],
          { idGenerator: () => makeTsId('tile'), sourceId: source.id },
        )
  const usableWidth = Math.max(
    1,
    w - Math.max(0, rule.marginLeft ?? 0) - Math.max(0, rule.marginRight ?? 0) - Math.max(0, rule.offsetX),
  )
  const cols = Math.max(
    1,
    Math.min(16, Math.floor(usableWidth / Math.max(1, rule.tileWidth + rule.spacingX))),
  )
  const sourceBinding: TilesetSourceBinding = {
    id: source.id,
    sourceAssetId: source.id,
    name: source.name,
  }
  const tileset: TilesetAsset = {
    id: makeTsId('ts'),
    name: options.name.trim() || 'Tileset',
    tileWidth: rule.tileWidth,
    tileHeight: rule.tileHeight,
    tiles: [],
    tilesPerRow: cols,
    sourceAssetId: source.id,
    sources: [sourceBinding],
    slicingMode,
    slicing: rule,
    definitions: defs,
    ...(options.transparentColor ? { transparentColor: options.transparentColor } : {}),
  }

  let next = existingMatch ? doc : setTilesetSourceAssetInDocument(doc, source)
  next = setDocumentTileset(next, tileset)
  if (next.tilemap && !next.tilemap.activeTilesetId) {
    next = setDocumentTilemap(next, {
      ...next.tilemap,
      activeTilesetId: tileset.id,
    })
  }
  return { document: next, tileset, source }
}

export function addTilesetSourceToTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  options: {
    readonly sourceName: string
    readonly rgba: Uint8ClampedArray
    readonly width: number
    readonly height: number
  },
): {
  readonly document: ProjectDocument
  readonly source: TilesetSourceAsset | null
  readonly binding: TilesetSourceBinding | null
} {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return { document: doc, source: null, binding: null }
  const w = Math.max(1, Math.round(options.width))
  const h = Math.max(1, Math.round(options.height))
  const pngBytes = encodeRgbaPngBytes(options.rgba, w, h)
  const contentHash = computeRgbaHash(options.rgba)
  const existingMatch = Object.values(doc.tilesetSources ?? {}).find(
    (s) => s.width === w && s.height === h && s.contentHash === contentHash,
  )
  const source: TilesetSourceAsset = existingMatch ?? {
    id: makeTsId('src'),
    name: options.sourceName.trim() || `Spritesheet ${getTilesetSources(ts).length + 1}`,
    width: w,
    height: h,
    contentHash,
    pngBase64: bytesToPngBase64(pngBytes),
    createdAt: new Date().toISOString(),
  }

  const currentBindings = [...getTilesetSources(ts)]
  const alreadyBound = currentBindings.find((b) => b.sourceAssetId === source.id)
  const binding: TilesetSourceBinding = alreadyBound ?? {
    id: source.id,
    sourceAssetId: source.id,
    name: source.name,
  }
  const nextBindings = alreadyBound ? currentBindings : [...currentBindings, binding]
  let next = existingMatch ? doc : setTilesetSourceAssetInDocument(doc, source)
  next = setDocumentTileset(next, {
    ...ts,
    sourceAssetId: ts.sourceAssetId ?? source.id,
    sources: nextBindings,
  })
  return { document: next, source, binding }
}

export interface RgbaTilesetImportInput {
  readonly name: string
  readonly sourceName: string
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
}

export function createTilesetsFromRgbaSources(
  doc: ProjectDocument,
  entries: readonly RgbaTilesetImportInput[],
  options: {
    readonly slicing?: Partial<TilesetSlicingRule>
    readonly slicingMode?: TilesetSlicingMode
    readonly autoDetectOptions?: {
      readonly mergeGapPx?: number
      readonly minSize?: number
      readonly colorTolerance?: number
      readonly autoBgFromBorder?: boolean
    }
    readonly transparentColor?: string | null
  } = {},
): {
  readonly document: ProjectDocument
  readonly tilesets: readonly TilesetAsset[]
  readonly totalTiles: number
} {
  let workingDoc = doc
  const created: TilesetAsset[] = []
  let totalTiles = 0

  for (const entry of entries) {
    const res = createTilesetFromRgbaSource(workingDoc, {
      name: entry.name,
      sourceName: entry.sourceName,
      rgba: entry.rgba,
      width: entry.width,
      height: entry.height,
      ...(options.slicing ? { slicing: options.slicing } : {}),
      ...(options.slicingMode ? { slicingMode: options.slicingMode } : {}),
      ...(options.autoDetectOptions ? { autoDetectOptions: options.autoDetectOptions } : {}),
      ...(options.transparentColor !== undefined ? { transparentColor: options.transparentColor } : {}),
    })
    workingDoc = res.document
    created.push(res.tileset)
    totalTiles += res.tileset.definitions?.length ?? 0
  }

  return {
    document: workingDoc,
    tilesets: created,
    totalTiles,
  }
}

export function createTilesetFromClassic2D(
  doc: ProjectDocument,
  options: {
    readonly mode: 'composite' | 'active-layer'
    readonly activeLayerId?: Id
    readonly slicing?: Partial<TilesetSlicingRule>
    readonly name?: string
  },
): { readonly document: ProjectDocument; readonly tileset: TilesetAsset; readonly source: TilesetSourceAsset } {
  let sourceDoc = doc
  if (options.mode === 'active-layer' && options.activeLayerId && doc.layers[options.activeLayerId]) {
    const targetLayer = doc.layers[options.activeLayerId]!
    sourceDoc = {
      ...doc,
      rootLayerIds: [targetLayer.id],
      layers: {
        [targetLayer.id]: {
          ...targetLayer,
          visible: true,
          opacity: 100,
          blend: 'normal',
          parentId: null,
        },
      },
    }
  }
  const rgba = compositeDocument(sourceDoc, sourceDoc.activeFrameId)
  const titleBase =
    options.mode === 'active-layer' && options.activeLayerId
      ? doc.layers[options.activeLayerId]?.name ?? doc.meta.title
      : doc.meta.title
  return createTilesetFromRgbaSource(doc, {
    name: options.name?.trim() || `${titleBase} Tileset`,
    sourceName: `${titleBase}.png`,
    rgba,
    width: doc.canvas.width,
    height: doc.canvas.height,
    slicing: options.slicing,
  })
}

export function resliceTilesetInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  slicingPatch: Partial<TilesetSlicingRule>,
  transparentColor?: string | null,
  sourceId?: Id,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return doc
  const nextRule = clampSlicingRule({ ...(ts.slicing ?? {}), ...slicingPatch }, ts.tileWidth, ts.tileHeight)
  const nextTransparent = transparentColor !== undefined ? transparentColor : (ts.transparentColor ?? null)
  const resolvedSourceAssetId = resolveTileDefinitionSourceAssetId(ts, sourceId ? { sourceId } : null)
  const targetBindingId = sourceId ?? resolvedSourceAssetId
  const source = resolvedSourceAssetId ? doc.tilesetSources?.[resolvedSourceAssetId] : undefined
  let nextDefs = ts.definitions ?? []
  if (source) {
    const decoded = decodeTilesetSourceRgba(source)
    if (decoded) {
      const existingForTarget = nextDefs.filter(
        (d) => !targetBindingId || !d.sourceId || d.sourceId === targetBindingId,
      )
      const otherSources = nextDefs.filter(
        (d) => targetBindingId && d.sourceId && d.sourceId !== targetBindingId,
      )
      const sliced = sliceSourceIntoTileDefinitions(
        decoded.pixels,
        decoded.width,
        decoded.height,
        nextRule,
        nextTransparent,
        existingForTarget,
        {
          idGenerator: () => makeTsId('tile'),
          ...(targetBindingId !== undefined ? { sourceId: targetBindingId } : {}),
        },
      )
      nextDefs = otherSources.length > 0 ? [...otherSources, ...sliced] : sliced
    }
  }
  const updated: TilesetAsset = {
    ...ts,
    tileWidth: nextRule.tileWidth,
    tileHeight: nextRule.tileHeight,
    slicingMode: 'grid',
    slicing: nextRule,
    definitions: nextDefs,
    ...(nextTransparent ? { transparentColor: nextTransparent } : { transparentColor: null }),
  }
  return setDocumentTileset(doc, updated)
}

export function setTilesetSlicingModeInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  mode: TilesetSlicingMode,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || (ts.slicingMode ?? 'grid') === mode) return doc
  return setDocumentTileset(doc, { ...ts, slicingMode: mode })
}

export function setTilesetTransparentColorInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  transparentColor: string | null,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return doc
  const normalized = transparentColor && transparentColor.trim().length > 0 ? transparentColor.trim() : null
  if ((ts.transparentColor ?? null) === normalized) return doc
  return setDocumentTileset(doc, {
    ...ts,
    transparentColor: normalized,
  })
}

export function addManualTileDefinitionInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  rect: AtlasRect,
  options: {
    readonly name?: string
    readonly sourceId?: Id
    readonly anchor?: TileAnchor
    readonly maskBase64?: string
    readonly trimToContent?: boolean
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
  } = {},
): { readonly document: ProjectDocument; readonly tileId: Id | null } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return { document: doc, tileId: null }
  const sourceAssetId = resolveTileDefinitionSourceAssetId(
    ts,
    options.sourceId ? { sourceId: options.sourceId } : null,
  )
  const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  const clamped = decoded
    ? clampAtlasRect(rect, decoded.width, decoded.height)
    : {
        x: Math.max(0, Math.round(rect.x)),
        y: Math.max(0, Math.round(rect.y)),
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
      }
  if (!clamped) return { document: doc, tileId: null }

  let finalObj: AtlasDetectedObject = clamped
  if (options.maskBase64) {
    const rawMask = decodeTilePixelMask(options.maskBase64, rect.width, rect.height)
    if (rawMask) {
      const remapped =
        clamped.x === rect.x &&
        clamped.y === rect.y &&
        clamped.width === rect.width &&
        clamped.height === rect.height
          ? rawMask
          : remapTilePixelMaskToRect(rawMask, rect, clamped)
      const trimmedMask = trimMaskToNonZeroPixels(clamped, remapped)
      if (!trimmedMask) return { document: doc, tileId: null }
      finalObj = trimmedMask.object
    }
  }

  if (options.trimToContent && decoded) {
    const trimmedObj = trimAtlasObjectToOpaquePixels(decoded.pixels, decoded.width, decoded.height, finalObj, {
      transparentColor:
        options.transparentColor !== undefined ? options.transparentColor : ts.transparentColor,
      colorTolerance: options.colorTolerance,
      autoBgFromBorder: options.autoBgFromBorder,
    })
    if (!trimmedObj) {
      return { document: doc, tileId: null }
    }
    finalObj = trimmedObj
  }

  const existingDefs = ts.definitions ?? []
  const newId = makeTsId('tile')
  const bindingId = options.sourceId ?? sourceAssetId
  const def: TilesetTileDefinition = {
    id: newId,
    name: options.name?.trim() || `Object ${existingDefs.length + 1}`,
    ...(bindingId !== undefined ? { sourceId: bindingId } : {}),
    x: finalObj.x,
    y: finalObj.y,
    width: finalObj.width,
    height: finalObj.height,
    ...(finalObj.maskBase64 ? { maskBase64: finalObj.maskBase64 } : {}),
    ...(options.anchor ? { anchor: options.anchor } : {}),
  }
  const updated: TilesetAsset = {
    ...ts,
    slicingMode: 'atlas',
    definitions: [...existingDefs, def],
  }
  return { document: setDocumentTileset(doc, updated), tileId: newId }
}

export function applyAtlasSelectionMaskInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  selection: AtlasDetectedObject,
  options: {
    readonly mode?: AtlasSelectionCombineMode
    readonly targetTileId?: Id | null
    readonly sourceId?: Id
    readonly name?: string
    readonly anchor?: TileAnchor
  } = {},
): {
  readonly document: ProjectDocument
  readonly tileId: Id | null
  readonly action: 'created' | 'updated' | 'deleted' | 'noop'
} {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return { document: doc, tileId: null, action: 'noop' }
  const mode = options.mode ?? 'replace'
  const sourceAssetId = resolveTileDefinitionSourceAssetId(
    ts,
    options.sourceId ? { sourceId: options.sourceId } : null,
  )
  const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
  const clamped = source
    ? clampAtlasRect(selection, source.width, source.height)
    : {
        x: Math.max(0, Math.round(selection.x)),
        y: Math.max(0, Math.round(selection.y)),
        width: Math.max(1, Math.round(selection.width)),
        height: Math.max(1, Math.round(selection.height)),
      }
  if (!clamped) return { document: doc, tileId: null, action: 'noop' }

  let incomingObj: AtlasDetectedObject = clamped
  if (selection.maskBase64) {
    const rawMask = decodeTilePixelMask(selection.maskBase64, selection.width, selection.height)
    if (rawMask) {
      const remapped =
        clamped.x === selection.x &&
        clamped.y === selection.y &&
        clamped.width === selection.width &&
        clamped.height === selection.height
          ? rawMask
          : remapTilePixelMaskToRect(rawMask, selection, clamped)
      const trimmedMask = trimMaskToNonZeroPixels(clamped, remapped)
      if (!trimmedMask) return { document: doc, tileId: null, action: 'noop' }
      incomingObj = trimmedMask.object
    }
  }

  const existingDefs = ts.definitions ?? []
  const targetDef =
    options.targetTileId && mode !== 'replace'
      ? existingDefs.find((d) => d.id === options.targetTileId) ?? null
      : null

  if (!targetDef) {
    if (mode === 'subtract') {
      return { document: doc, tileId: null, action: 'noop' }
    }
    const newId = makeTsId('tile')
    const bindingId = options.sourceId ?? sourceAssetId
    const createdDef: TilesetTileDefinition = {
      id: newId,
      name: options.name?.trim() || `Object ${existingDefs.length + 1}`,
      ...(bindingId !== undefined ? { sourceId: bindingId } : {}),
      x: incomingObj.x,
      y: incomingObj.y,
      width: incomingObj.width,
      height: incomingObj.height,
      ...(incomingObj.maskBase64 ? { maskBase64: incomingObj.maskBase64 } : {}),
      ...(options.anchor ? { anchor: options.anchor } : {}),
    }
    return {
      document: setDocumentTileset(doc, {
        ...ts,
        slicingMode: 'atlas',
        definitions: [...existingDefs, createdDef],
      }),
      tileId: newId,
      action: 'created',
    }
  }

  const combined = combineAtlasSelectionObjects(targetDef, incomingObj, mode)
  if (!combined) {
    const nextDefs = existingDefs.filter((d) => d.id !== targetDef.id)
    return {
      document: setDocumentTileset(doc, {
        ...ts,
        slicingMode: 'atlas',
        definitions: nextDefs,
      }),
      tileId: null,
      action: 'deleted',
    }
  }

  const nextDefs = existingDefs.map((def) => {
    if (def.id !== targetDef.id) return def
    const { maskBase64: _prevMask, ...rest } = def
    return {
      ...rest,
      x: combined.x,
      y: combined.y,
      width: combined.width,
      height: combined.height,
      ...(combined.maskBase64 ? { maskBase64: combined.maskBase64 } : {}),
    }
  })

  return {
    document: setDocumentTileset(doc, {
      ...ts,
      slicingMode: 'atlas',
      definitions: nextDefs,
    }),
    tileId: targetDef.id,
    action: 'updated',
  }
}

export function trimTileDefinitionsInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileIds: readonly Id[],
  transparentColor?: string | null,
  options: {
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
  } = {},
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions || tileIds.length === 0) return doc
  const keyColor = transparentColor !== undefined ? transparentColor : ts.transparentColor
  const targetIds = new Set(tileIds)
  let changed = false
  const nextDefs = ts.definitions.map((def) => {
    if (!targetIds.has(def.id)) return def
    const sourceAssetId = resolveTileDefinitionSourceAssetId(ts, def)
    const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
    const decoded = source ? decodeTilesetSourceRgba(source) : null
    if (!decoded) return def
    const trimmed = trimAtlasObjectToOpaquePixels(decoded.pixels, decoded.width, decoded.height, def, {
      transparentColor: keyColor,
      colorTolerance: options.colorTolerance,
      autoBgFromBorder: options.autoBgFromBorder,
    })
    if (!trimmed) return def
    if (
      trimmed.x === def.x &&
      trimmed.y === def.y &&
      trimmed.width === def.width &&
      trimmed.height === def.height &&
      (trimmed.maskBase64 ?? undefined) === (def.maskBase64 ?? undefined)
    ) {
      return def
    }
    changed = true
    const { maskBase64: _oldMask, ...rest } = def
    return {
      ...rest,
      x: trimmed.x,
      y: trimmed.y,
      width: trimmed.width,
      height: trimmed.height,
      ...(trimmed.maskBase64 ? { maskBase64: trimmed.maskBase64 } : {}),
    }
  })
  if (!changed) return doc
  return setDocumentTileset(doc, {
    ...ts,
    slicingMode: 'atlas',
    definitions: nextDefs,
  })
}

export function mergeTileDefinitionsInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileIds: readonly Id[],
): { readonly document: ProjectDocument; readonly mergedTileId: Id | null } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions || tileIds.length < 2) {
    return { document: doc, mergedTileId: tileIds[0] ?? null }
  }
  const idSet = new Set(tileIds)
  const selectedDefs = ts.definitions.filter((def) => idSet.has(def.id))
  if (selectedDefs.length < 2) {
    return { document: doc, mergedTileId: selectedDefs[0]?.id ?? null }
  }
  const unionRect = mergeAtlasRects(selectedDefs)
  if (!unionRect) {
    return { document: doc, mergedTileId: selectedDefs[0]!.id }
  }
  const hasAnyMask = selectedDefs.some((d) => Boolean(d.maskBase64))
  let mergedMaskBase64: string | undefined
  if (hasAnyMask) {
    const unionMask = new Uint8Array(unionRect.width * unionRect.height)
    for (const part of selectedDefs) {
      const partMask = extractSelectionMaskFromDefinition(part)
      for (let py = 0; py < part.height; py += 1) {
        const dy = part.y + py - unionRect.y
        for (let px = 0; px < part.width; px += 1) {
          if (partMask[py * part.width + px]) {
            unionMask[dy * unionRect.width + (part.x + px - unionRect.x)] = 1
          }
        }
      }
    }
    if (!isFullTilePixelMask(unionMask, unionRect.width, unionRect.height)) {
      mergedMaskBase64 = encodeTilePixelMask(unionMask, unionRect.width, unionRect.height)
    }
  }

  const primary = selectedDefs[0]!
  const removeIds = new Set(selectedDefs.slice(1).map((d) => d.id))
  const nextDefs: TilesetTileDefinition[] = []
  for (const def of ts.definitions) {
    if (removeIds.has(def.id)) continue
    if (def.id === primary.id) {
      const { maskBase64: _oldMask, ...rest } = def
      nextDefs.push({
        ...rest,
        x: unionRect.x,
        y: unionRect.y,
        width: unionRect.width,
        height: unionRect.height,
        ...(mergedMaskBase64 ? { maskBase64: mergedMaskBase64 } : {}),
      })
    } else {
      nextDefs.push(def)
    }
  }
  return {
    document: setDocumentTileset(doc, {
      ...ts,
      slicingMode: 'atlas',
      definitions: nextDefs,
    }),
    mergedTileId: primary.id,
  }
}

export function splitTileDefinitionByIslandsInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  options: {
    readonly mergeGapPx?: number
    readonly minSize?: number
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
  } = {},
): { readonly document: ProjectDocument; readonly createdTileIds: readonly Id[] } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return { document: doc, createdTileIds: [] }
  const idx = ts.definitions.findIndex((d) => d.id === tileId)
  if (idx < 0) return { document: doc, createdTileIds: [] }
  const target = ts.definitions[idx]!
  const sourceAssetId = resolveTileDefinitionSourceAssetId(ts, target)
  const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  if (!decoded) return { document: doc, createdTileIds: [] }

  const keyColor =
    options.transparentColor !== undefined ? options.transparentColor : ts.transparentColor
  const targetMask = target.maskBase64
    ? decodeTilePixelMask(target.maskBase64, target.width, target.height)
    : null
  const islands = detectOpaqueObjectsWithMasks(decoded.pixels, decoded.width, decoded.height, {
    region: target,
    ...(targetMask ? { mask: targetMask } : {}),
    transparentColor: keyColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    mergeGapPx: options.mergeGapPx ?? 0,
    minSize: options.minSize ?? 1,
  })
  if (islands.length === 0) return { document: doc, createdTileIds: [] }
  if (islands.length === 1) {
    const only = islands[0]!
    const nextDefs = ts.definitions.map((d) => {
      if (d.id !== tileId) return d
      const { maskBase64: _oldMask, ...rest } = d
      return {
        ...rest,
        x: only.x,
        y: only.y,
        width: only.width,
        height: only.height,
        ...(only.maskBase64 ? { maskBase64: only.maskBase64 } : {}),
      }
    })
    return {
      document: setDocumentTileset(doc, { ...ts, slicingMode: 'atlas', definitions: nextDefs }),
      createdTileIds: [tileId],
    }
  }

  const createdIds: Id[] = []
  const { maskBase64: _targetOldMask, ...targetBase } = target
  const replacements: TilesetTileDefinition[] = islands.map((obj, subIdx) => {
    const id = subIdx === 0 ? target.id : makeTsId('tile')
    createdIds.push(id)
    return {
      ...(subIdx === 0 ? targetBase : {}),
      id,
      name: `${target.name}_${subIdx + 1}`,
      ...(target.sourceId !== undefined ? { sourceId: target.sourceId } : {}),
      x: obj.x,
      y: obj.y,
      width: obj.width,
      height: obj.height,
      ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
      ...(target.anchor ? { anchor: target.anchor } : {}),
    }
  })

  const nextDefs = [...ts.definitions]
  nextDefs.splice(idx, 1, ...replacements)
  return {
    document: setDocumentTileset(doc, {
      ...ts,
      slicingMode: 'atlas',
      definitions: nextDefs,
    }),
    createdTileIds: createdIds,
  }
}

export function splitTileDefinitionAtAxisInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  axis: 'x' | 'y',
  splitAt?: number,
): { readonly document: ProjectDocument; readonly createdTileIds: readonly Id[] } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return { document: doc, createdTileIds: [] }
  const idx = ts.definitions.findIndex((d) => d.id === tileId)
  if (idx < 0) return { document: doc, createdTileIds: [] }
  const target = ts.definitions[idx]!
  const parts = splitAtlasRectAtAxis(target, axis, splitAt)
  if (!parts) return { document: doc, createdTileIds: [] }

  const srcMask = target.maskBase64
    ? decodeTilePixelMask(target.maskBase64, target.width, target.height)
    : null
  const { maskBase64: _targetOldMask, ...targetBase } = target
  const createdIds: Id[] = [target.id, makeTsId('tile')]
  const replacements: TilesetTileDefinition[] = parts.map((rect, subIdx) => {
    let subMaskBase64: string | undefined
    if (srcMask) {
      const subMask = remapTilePixelMaskToRect(srcMask, target, rect)
      if (!isFullTilePixelMask(subMask, rect.width, rect.height)) {
        subMaskBase64 = encodeTilePixelMask(subMask, rect.width, rect.height)
      }
    }
    return {
      ...(subIdx === 0 ? targetBase : {}),
      id: createdIds[subIdx]!,
      name: `${target.name}_${subIdx + 1}`,
      ...(target.sourceId !== undefined ? { sourceId: target.sourceId } : {}),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      ...(subMaskBase64 ? { maskBase64: subMaskBase64 } : {}),
      ...(target.anchor ? { anchor: target.anchor } : {}),
    }
  })

  const nextDefs = [...ts.definitions]
  nextDefs.splice(idx, 1, ...replacements)
  return {
    document: setDocumentTileset(doc, {
      ...ts,
      slicingMode: 'atlas',
      definitions: nextDefs,
    }),
    createdTileIds: createdIds,
  }
}

export function subdivideTileDefinitionGridInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  cols: number,
  rows: number,
  options: {
    readonly trimToContent?: boolean
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
  } = {},
): { readonly document: ProjectDocument; readonly createdTileIds: readonly Id[] } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return { document: doc, createdTileIds: [] }
  const idx = ts.definitions.findIndex((d) => d.id === tileId)
  if (idx < 0) return { document: doc, createdTileIds: [] }
  const target = ts.definitions[idx]!
  const rawCells = subdivideAtlasRectGrid(target, cols, rows)
  if (rawCells.length <= 1) return { document: doc, createdTileIds: [] }

  const sourceAssetId = resolveTileDefinitionSourceAssetId(ts, target)
  const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  const keyColor =
    options.transparentColor !== undefined ? options.transparentColor : ts.transparentColor
  const srcMask = target.maskBase64
    ? decodeTilePixelMask(target.maskBase64, target.width, target.height)
    : null

  const finalObjs: AtlasDetectedObject[] = []
  for (const cell of rawCells) {
    let candidate: AtlasDetectedObject = cell
    if (srcMask) {
      const subMask = remapTilePixelMaskToRect(srcMask, target, cell)
      if (!isFullTilePixelMask(subMask, cell.width, cell.height)) {
        candidate = { ...cell, maskBase64: encodeTilePixelMask(subMask, cell.width, cell.height) }
      }
    }
    if (options.trimToContent && decoded) {
      const trimmed = trimAtlasObjectToOpaquePixels(decoded.pixels, decoded.width, decoded.height, candidate, {
        transparentColor: keyColor,
        colorTolerance: options.colorTolerance,
        autoBgFromBorder: options.autoBgFromBorder,
      })
      if (trimmed) finalObjs.push(trimmed)
    } else {
      finalObjs.push(candidate)
    }
  }
  if (finalObjs.length === 0) return { document: doc, createdTileIds: [] }

  const createdIds: Id[] = []
  const { maskBase64: _targetOldMask, ...targetBase } = target
  const replacements: TilesetTileDefinition[] = finalObjs.map((obj, subIdx) => {
    const id = subIdx === 0 ? target.id : makeTsId('tile')
    createdIds.push(id)
    return {
      ...(subIdx === 0 ? targetBase : {}),
      id,
      name: `${target.name}_${subIdx + 1}`,
      ...(target.sourceId !== undefined ? { sourceId: target.sourceId } : {}),
      x: obj.x,
      y: obj.y,
      width: obj.width,
      height: obj.height,
      ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
      ...(target.anchor ? { anchor: target.anchor } : {}),
    }
  })

  const nextDefs = [...ts.definitions]
  nextDefs.splice(idx, 1, ...replacements)
  return {
    document: setDocumentTileset(doc, {
      ...ts,
      slicingMode: 'atlas',
      definitions: nextDefs,
    }),
    createdTileIds: createdIds,
  }
}

export function applyAutoDetectedObjectsInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  options: {
    readonly region?: AtlasRect
    readonly targetTileIdToReplace?: Id
    readonly sourceId?: Id
    readonly mergeGapPx?: number
    readonly minSize?: number
    readonly replace?: boolean
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
  } = {},
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return doc
  const existingDefs = ts.definitions ?? []
  const targetDef = options.targetTileIdToReplace
    ? existingDefs.find((d) => d.id === options.targetTileIdToReplace)
    : undefined
  const sourceAssetId = resolveTileDefinitionSourceAssetId(
    ts,
    targetDef ?? (options.sourceId ? { sourceId: options.sourceId } : null),
  )
  const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  if (!decoded) return doc

  const scopedRegion = options.region ?? targetDef
  const bindingId = options.sourceId ?? targetDef?.sourceId ?? sourceAssetId

  const nextTransparent =
    options.transparentColor !== undefined ? options.transparentColor : (ts.transparentColor ?? null)
  const detected = detectOpaqueObjectsWithMasks(decoded.pixels, decoded.width, decoded.height, {
    ...(scopedRegion ? { region: scopedRegion } : {}),
    transparentColor: nextTransparent,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    mergeGapPx: options.mergeGapPx ?? 0,
    minSize: options.minSize ?? 1,
  })

  if (targetDef) {
    if (detected.length === 0) return doc
    const targetIdx = existingDefs.findIndex((d) => d.id === targetDef.id)
    const { maskBase64: _targetOldMask, ...targetBase } = targetDef
    const replacements: TilesetTileDefinition[] = detected.map((obj, subIdx) => ({
      ...(subIdx === 0 ? targetBase : {}),
      id: subIdx === 0 ? targetDef.id : makeTsId('tile'),
      name:
        detected.length === 1
          ? targetDef.name
          : `${targetDef.name}_${subIdx + 1}`,
      ...(bindingId !== undefined ? { sourceId: bindingId } : {}),
      x: obj.x,
      y: obj.y,
      width: obj.width,
      height: obj.height,
      ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
      ...(targetDef.anchor ? { anchor: targetDef.anchor } : {}),
    }))
    const nextDefs = [...existingDefs]
    nextDefs.splice(targetIdx, 1, ...replacements)
    return setDocumentTileset(doc, {
      ...ts,
      slicingMode: 'atlas',
      definitions: nextDefs,
      ...(nextTransparent ? { transparentColor: nextTransparent } : { transparentColor: null }),
    })
  }

  const existingByKey = new Map<string, TilesetTileDefinition>()
  for (const def of existingDefs) {
    existingByKey.set(`${def.sourceId ?? ''}|${def.x},${def.y},${def.width},${def.height}:${def.maskBase64 ?? ''}`, def)
  }

  const replace = options.replace ?? true
  let nextDefs: TilesetTileDefinition[]
  if (replace) {
    nextDefs = detected.map((obj, idx) => {
      const preserved = existingByKey.get(`${bindingId ?? ''}|${obj.x},${obj.y},${obj.width},${obj.height}:${obj.maskBase64 ?? ''}`)
      if (preserved) return preserved
      return {
        id: makeTsId('tile'),
        name: `Object ${idx + 1}`,
        ...(bindingId !== undefined ? { sourceId: bindingId } : {}),
        x: obj.x,
        y: obj.y,
        width: obj.width,
        height: obj.height,
        ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
      }
    })
  } else {
    nextDefs = [...existingDefs]
    let seq = existingDefs.length + 1
    for (const obj of detected) {
      const key = `${bindingId ?? ''}|${obj.x},${obj.y},${obj.width},${obj.height}:${obj.maskBase64 ?? ''}`
      if (existingByKey.has(key)) continue
      const added: TilesetTileDefinition = {
        id: makeTsId('tile'),
        name: `Object ${seq}`,
        ...(bindingId !== undefined ? { sourceId: bindingId } : {}),
        x: obj.x,
        y: obj.y,
        width: obj.width,
        height: obj.height,
        ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
      }
      nextDefs.push(added)
      existingByKey.set(key, added)
      seq += 1
    }
  }

  return setDocumentTileset(doc, {
    ...ts,
    slicingMode: 'atlas',
    definitions: nextDefs,
    ...(nextTransparent ? { transparentColor: nextTransparent } : { transparentColor: null }),
  })
}

export function renameTilesetInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  name: string,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  const trimmed = name.trim()
  if (!ts || !trimmed) return doc
  return setDocumentTileset(doc, { ...ts, name: trimmed })
}

export function duplicateTilesetInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  copySuffix = 'Copy',
): { readonly document: ProjectDocument; readonly duplicatedTileset: TilesetAsset | null } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return { document: doc, duplicatedTileset: null }
  const id = makeTsId('ts')
  const suffix = copySuffix.trim() || 'Copy'
  const clonedDefs = (ts.definitions ?? []).map((def) => ({
    ...def,
    id: makeTsId('tile'),
    ...(def.alternatives
      ? {
          alternatives: def.alternatives.map((alt) => ({
            ...alt,
            id: makeTsId('alt'),
          })),
        }
      : {}),
  }))
  const duplicated: TilesetAsset = {
    ...ts,
    id,
    name: `${ts.name} ${suffix}`.trim(),
    tiles: ts.tiles.map((tile) => ({ ...tile })),
    definitions: clonedDefs,
  }
  let next = setDocumentTileset(doc, duplicated)
  if (next.tilemap) {
    next = setDocumentTilemap(next, {
      ...next.tilemap,
      activeTilesetId: id,
    })
  }
  return { document: next, duplicatedTileset: duplicated }
}


export function deleteTilesetAndUnusedSourceInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  const candidateSourceIds = new Set<Id>()
  if (ts?.sourceAssetId) candidateSourceIds.add(ts.sourceAssetId)
  for (const b of ts?.sources ?? []) {
    candidateSourceIds.add(b.sourceAssetId)
  }
  let next = removeTilesetFromDocument(doc, tilesetId)
  for (const srcId of candidateSourceIds) {
    const stillUsed = Object.values(next.tilesets ?? {}).some(
      (other) =>
        other.sourceAssetId === srcId ||
        Boolean(other.sources?.some((b) => b.sourceAssetId === srcId)),
    )
    if (!stillUsed) {
      next = removeTilesetSourceAssetInDocument(next, srcId)
    }
  }
  return next
}

function normalizeAlternative(alt: Partial<TileAlternativeDefinition>, fallbackId: Id): TileAlternativeDefinition {
  const prob =
    alt.probability !== undefined && Number.isFinite(alt.probability) && alt.probability > 0
      ? alt.probability
      : undefined
  const zIndex =
    alt.zIndex !== undefined && Number.isFinite(alt.zIndex) && alt.zIndex !== 0
      ? Math.round(alt.zIndex)
      : undefined
  return {
    id: alt.id && alt.id.trim().length > 0 ? alt.id : fallbackId,
    ...(alt.name !== undefined && alt.name.trim().length > 0 ? { name: alt.name.trim() } : {}),
    ...(alt.flipX ? { flipX: true } : {}),
    ...(alt.flipY ? { flipY: true } : {}),
    ...(alt.transpose ? { transpose: true } : {}),
    ...(alt.rotation !== undefined && alt.rotation !== 0
      ? { rotation: normalizeTileRotation(alt.rotation) }
      : {}),
    ...(alt.modulate !== undefined && alt.modulate.trim().length > 0
      ? { modulate: alt.modulate.trim() }
      : {}),
    ...(prob !== undefined ? { probability: prob } : {}),
    ...(alt.renderingOrigin !== undefined
      ? {
          renderingOrigin: {
            x: Math.round(alt.renderingOrigin.x),
            y: Math.round(alt.renderingOrigin.y),
          },
        }
      : {}),
    ...(alt.ySortOrigin !== undefined && Number.isFinite(alt.ySortOrigin)
      ? { ySortOrigin: Math.round(alt.ySortOrigin) }
      : {}),
    ...(zIndex !== undefined ? { zIndex } : {}),
    ...(alt.terrainRule !== undefined ? { terrainRule: alt.terrainRule } : {}),
    ...(alt.collision !== undefined ? { collision: alt.collision } : {}),
    ...(alt.customData !== undefined ? { customData: alt.customData } : {}),
  }
}

export function updateTileDefinitionInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  patch: {
    readonly name?: string
    readonly sourceId?: Id | undefined
    readonly x?: number
    readonly y?: number
    readonly width?: number
    readonly height?: number
    readonly cellSpan?: CellGridSpan | null | undefined
    readonly renderingOrigin?: PixelPoint | null | undefined
    readonly ySortOrigin?: number | null | undefined
    readonly maskBase64?: string | null | undefined
    readonly anchor?: TileAnchor | undefined
    readonly collision?: TileCollisionSpec | undefined
    readonly customData?: Readonly<Record<string, string | number | boolean>> | undefined
    readonly terrainMask?: string | undefined
    readonly terrainRule?: TileTerrainRule | undefined
    readonly animation?: readonly TileAnimationFrameRef[] | undefined
    readonly alternatives?: readonly TileAlternativeDefinition[] | null | undefined
  },
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return doc
  const nextDefs = ts.definitions.map((def) => {
    if (def.id !== tileId) return def
    const effectiveSourceId = 'sourceId' in patch ? patch.sourceId : def.sourceId
    const sourceAssetId = resolveTileDefinitionSourceAssetId(
      ts,
      effectiveSourceId !== undefined ? { sourceId: effectiveSourceId } : def,
    )
    const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined
    const rawX = patch.x !== undefined ? Math.max(0, Math.round(patch.x)) : def.x
    const rawY = patch.y !== undefined ? Math.max(0, Math.round(patch.y)) : def.y
    const rawW = patch.width !== undefined ? Math.max(1, Math.round(patch.width)) : def.width
    const rawH = patch.height !== undefined ? Math.max(1, Math.round(patch.height)) : def.height
    const clampedRect = source
      ? clampAtlasRect({ x: rawX, y: rawY, width: rawW, height: rawH }, source.width, source.height) ?? {
          x: rawX,
          y: rawY,
          width: rawW,
          height: rawH,
        }
      : { x: rawX, y: rawY, width: rawW, height: rawH }
    let next: TilesetTileDefinition = {
      ...def,
      ...(patch.name !== undefined ? { name: patch.name.trim() || def.name } : {}),
      x: clampedRect.x,
      y: clampedRect.y,
      width: clampedRect.width,
      height: clampedRect.height,
    }
    if ('sourceId' in patch) {
      if (patch.sourceId) {
        next = { ...next, sourceId: patch.sourceId }
      } else {
        const { sourceId: _removed, ...rest } = next
        next = rest
      }
    }
    if ('cellSpan' in patch) {
      if (patch.cellSpan && (patch.cellSpan.cols > 1 || patch.cellSpan.rows > 1)) {
        next = {
          ...next,
          cellSpan: {
            cols: Math.max(1, Math.min(32, Math.round(patch.cellSpan.cols))),
            rows: Math.max(1, Math.min(32, Math.round(patch.cellSpan.rows))),
          },
        }
      } else {
        const { cellSpan: _removed, ...rest } = next
        next = rest
      }
    }
    if ('renderingOrigin' in patch) {
      if (
        patch.renderingOrigin &&
        (Math.round(patch.renderingOrigin.x) !== 0 || Math.round(patch.renderingOrigin.y) !== 0)
      ) {
        next = {
          ...next,
          renderingOrigin: {
            x: Math.round(patch.renderingOrigin.x),
            y: Math.round(patch.renderingOrigin.y),
          },
        }
      } else {
        const { renderingOrigin: _removed, ...rest } = next
        next = rest
      }
    }
    if ('ySortOrigin' in patch) {
      if (
        patch.ySortOrigin !== null &&
        patch.ySortOrigin !== undefined &&
        Number.isFinite(patch.ySortOrigin)
      ) {
        next = { ...next, ySortOrigin: Math.round(patch.ySortOrigin) }
      } else {
        const { ySortOrigin: _removed, ...rest } = next
        next = rest
      }
    }
    if ('maskBase64' in patch) {
      if (patch.maskBase64) {
        next = { ...next, maskBase64: patch.maskBase64 }
      } else {
        const { maskBase64: _removed, ...rest } = next
        next = rest
      }
    } else if (
      def.maskBase64 &&
      (clampedRect.x !== def.x ||
        clampedRect.y !== def.y ||
        clampedRect.width !== def.width ||
        clampedRect.height !== def.height)
    ) {
      const oldMask = decodeTilePixelMask(def.maskBase64, def.width, def.height)
      if (oldMask) {
        const remapped = remapTilePixelMaskToRect(oldMask, def, clampedRect)
        if (!isFullTilePixelMask(remapped, clampedRect.width, clampedRect.height)) {
          next = {
            ...next,
            maskBase64: encodeTilePixelMask(remapped, clampedRect.width, clampedRect.height),
          }
        } else {
          const { maskBase64: _removed, ...rest } = next
          next = rest
        }
      }
    }
    if ('anchor' in patch) {
      if (patch.anchor !== undefined) {
        next = { ...next, anchor: patch.anchor }
      } else {
        const { anchor: _removed, ...rest } = next
        next = rest
      }
    }
    if ('collision' in patch) {
      if (patch.collision !== undefined) {
        next = { ...next, collision: patch.collision }
      } else {
        const { collision: _removed, ...rest } = next
        next = rest
      }
    }
    if ('customData' in patch) {
      if (patch.customData !== undefined) {
        next = { ...next, customData: patch.customData }
      } else {
        const { customData: _removed, ...rest } = next
        next = rest
      }
    }
    if ('terrainMask' in patch) {
      if (patch.terrainMask !== undefined && patch.terrainMask.trim().length > 0) {
        next = { ...next, terrainMask: patch.terrainMask.trim() }
      } else {
        const { terrainMask: _removed, ...rest } = next
        next = rest
      }
    }
    if ('terrainRule' in patch) {
      if (patch.terrainRule !== undefined) {
        next = { ...next, terrainRule: patch.terrainRule }
      } else {
        const { terrainRule: _removed, ...rest } = next
        next = rest
      }
    }
    if ('animation' in patch) {
      const normalizedAnim = (patch.animation ?? [])
        .filter((f) => typeof f.tileId === 'string' && f.tileId.length > 0)
        .map((f) => ({
          tileId: f.tileId,
          durationMs: Math.max(16, Math.round(Number.isFinite(f.durationMs) ? f.durationMs : 150)),
        }))
      if (normalizedAnim.length > 0) {
        next = { ...next, animation: normalizedAnim }
      } else {
        const { animation: _removed, ...rest } = next
        next = rest
      }
    }
    if ('alternatives' in patch) {
      if (patch.alternatives && patch.alternatives.length > 0) {
        next = {
          ...next,
          alternatives: patch.alternatives.map((a) => normalizeAlternative(a, makeTsId('alt'))),
        }
      } else {
        const { alternatives: _removed, ...rest } = next
        next = rest
      }
    }
    return next
  })
  return setDocumentTileset(doc, { ...ts, definitions: nextDefs })
}

export function addAlternativeToTileInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  alt: Partial<TileAlternativeDefinition> = {},
): { readonly document: ProjectDocument; readonly alternativeId: Id | null } {
  const ts = doc.tilesets?.[tilesetId]
  const def = ts?.definitions?.find((d) => d.id === tileId)
  if (!ts || !def) return { document: doc, alternativeId: null }
  const existing = def.alternatives ?? []
  const altId = alt.id && alt.id.trim().length > 0 ? alt.id : makeTsId('alt')
  const created = normalizeAlternative(
    {
      name: `Alt ${existing.length + 1}`,
      ...alt,
      id: altId,
    },
    altId,
  )
  return {
    document: updateTileDefinitionInTileset(doc, tilesetId, tileId, {
      alternatives: [...existing, created],
    }),
    alternativeId: created.id,
  }
}

export function updateAlternativeInTileInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  alternativeId: Id,
  patch: Partial<TileAlternativeDefinition>,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  const def = ts?.definitions?.find((d) => d.id === tileId)
  if (!ts || !def?.alternatives) return doc
  if (!def.alternatives.some((a) => a.id === alternativeId)) return doc
  const nextAlts = def.alternatives.map((a) =>
    a.id === alternativeId ? normalizeAlternative({ ...a, ...patch, id: a.id }, a.id) : a,
  )
  return updateTileDefinitionInTileset(doc, tilesetId, tileId, { alternatives: nextAlts })
}

export function deleteAlternativeInTileInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  alternativeId: Id,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  const def = ts?.definitions?.find((d) => d.id === tileId)
  if (!ts || !def?.alternatives) return doc
  const nextAlts = def.alternatives.filter((a) => a.id !== alternativeId)
  return updateTileDefinitionInTileset(doc, tilesetId, tileId, {
    alternatives: nextAlts.length > 0 ? nextAlts : null,
  })
}

export function reorderTilesetDefinitionsInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  fromIndex: number,
  toIndex: number,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return doc
  if (
    fromIndex < 0 ||
    fromIndex >= ts.definitions.length ||
    toIndex < 0 ||
    toIndex >= ts.definitions.length ||
    fromIndex === toIndex
  ) {
    return doc
  }
  const next = [...ts.definitions]
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return doc
  next.splice(toIndex, 0, moved)
  return setDocumentTileset(doc, { ...ts, definitions: next })
}

export function duplicateTileDefinitionInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
): { readonly document: ProjectDocument; readonly duplicatedTileId: Id | null } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return { document: doc, duplicatedTileId: null }
  const idx = ts.definitions.findIndex((d) => d.id === tileId)
  if (idx < 0) return { document: doc, duplicatedTileId: null }
  const src = ts.definitions[idx]!
  const copyId = makeTsId('tile')
  const copy: TilesetTileDefinition = {
    ...src,
    id: copyId,
    name: `${src.name} Copy`,
  }
  const nextDefs = [...ts.definitions]
  nextDefs.splice(idx + 1, 0, copy)
  return {
    document: setDocumentTileset(doc, { ...ts, definitions: nextDefs }),
    duplicatedTileId: copyId,
  }
}

export function deleteTileDefinitionInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return doc
  const nextDefs = ts.definitions.filter((d) => d.id !== tileId)
  return setDocumentTileset(doc, { ...ts, definitions: nextDefs })
}

export function exportTilesetSheetAndMetadata(
  doc: ProjectDocument,
  tilesetId: Id,
  scale = 1,
): { readonly pngBytes: Uint8Array; readonly jsonText: string } | null {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return null
  const defs = getTilesetDisplayDefinitions(ts)
  const primarySourceId = resolveTileDefinitionSourceAssetId(ts)
  const source = primarySourceId ? doc.tilesetSources?.[primarySourceId] : undefined
  const safeScale = Math.max(1, Math.min(8, Math.round(scale)))

  let sheetRgba: Uint8ClampedArray
  let sheetW: number
  let sheetH: number

  if (source) {
    const decoded = decodeTilesetSourceRgba(source)
    if (decoded) {
      sheetW = decoded.width
      sheetH = decoded.height
      sheetRgba = extractTileRgbaFromSource(
        decoded.pixels,
        decoded.width,
        decoded.height,
        { x: 0, y: 0, width: decoded.width, height: decoded.height },
        ts.transparentColor,
      )
    } else {
      sheetW = Math.max(1, ts.tileWidth)
      sheetH = Math.max(1, ts.tileHeight)
      sheetRgba = new Uint8ClampedArray(sheetW * sheetH * 4)
    }
  } else {
    const cols = Math.max(1, ts.tilesPerRow ?? 8)
    const rows = Math.max(1, Math.ceil(Math.max(1, defs.length) / cols))
    sheetW = cols * ts.tileWidth
    sheetH = rows * ts.tileHeight
    sheetRgba = new Uint8ClampedArray(sheetW * sheetH * 4)
    defs.forEach((def, idx) => {
      const gx = idx % cols
      const gy = Math.floor(idx / cols)
      const tile = resolveTileRgba(doc, tilesetId, def.id)
      for (let y = 0; y < tile.height; y += 1) {
        const py = gy * ts.tileHeight + y
        if (py >= sheetH) continue
        for (let x = 0; x < tile.width; x += 1) {
          const px = gx * ts.tileWidth + x
          if (px >= sheetW) continue
          const srcOff = (y * tile.width + x) * 4
          const dstOff = (py * sheetW + px) * 4
          sheetRgba[dstOff] = tile.pixels[srcOff] ?? 0
          sheetRgba[dstOff + 1] = tile.pixels[srcOff + 1] ?? 0
          sheetRgba[dstOff + 2] = tile.pixels[srcOff + 2] ?? 0
          sheetRgba[dstOff + 3] = tile.pixels[srcOff + 3] ?? 0
        }
      }
    })
  }

  const scaled = scaleRgbaNearest(sheetRgba, sheetW, sheetH, safeScale)
  const pngBytes = encodeRgbaPngBytes(scaled.pixels, scaled.width, scaled.height)
  const jsonText = JSON.stringify(
    {
      format: 'pxlb-tileset',
      version: 2,
      id: ts.id,
      name: ts.name,
      tileWidth: ts.tileWidth,
      tileHeight: ts.tileHeight,
      imageWidth: sheetW,
      imageHeight: sheetH,
      slicingMode: ts.slicingMode ?? 'grid',
      slicing: ts.slicing ?? null,
      transparentColor: ts.transparentColor ?? null,
      ...(ts.sources && ts.sources.length > 0 ? { sources: ts.sources } : {}),
      ...(ts.terrainSets && ts.terrainSets.length > 0 ? { terrainSets: ts.terrainSets } : {}),
      ...(ts.terrains && ts.terrains.length > 0 ? { terrains: ts.terrains } : {}),
      ...(ts.nineSlices && ts.nineSlices.length > 0 ? { nineSlices: ts.nineSlices } : {}),
      tiles: defs,
    },
    null,
    2,
  )
  return { pngBytes, jsonText }
}

export function renderTilemapCompositeRgba(
  doc: ProjectDocument,
  options?: { readonly animationTimeMs?: number },
): {
  readonly pixels: Uint8ClampedArray
  readonly width: number
  readonly height: number
} {
  return renderTilemapCompositeEngineRgba(doc, {
    sourceLookup: decodeTilesetSourceRgba,
    legacyLookup: resolveLegacyTileRgba,
    ...(options?.animationTimeMs !== undefined ? { animationTimeMs: options.animationTimeMs } : {}),
  })
}

export function exportTilemapPngBytes(doc: ProjectDocument, scale = 1): Uint8Array {
  const composite = renderTilemapCompositeRgba(doc)
  const safeScale = Math.max(1, Math.min(16, Math.round(scale)))
  const scaled = scaleRgbaNearest(composite.pixels, composite.width, composite.height, safeScale)
  return encodeRgbaPngBytes(scaled.pixels, scaled.width, scaled.height)
}

export function buildTilemapExportJson(doc: ProjectDocument): string {
  const tm: TilemapProjectData = ensureDocHasTilemap(doc)
  const referencedTilesets = new Set<Id>()
  const serializedLayers = tm.layers.map((layer) => {
    const cells: Array<Record<string, unknown>> = []
    for (let row = 0; row < tm.rows; row += 1) {
      for (let col = 0; col < tm.columns; col += 1) {
        const cell = getTilemapCellFromLayer(layer, col, row, tm.chunkSize)
        if (!cell) continue
        referencedTilesets.add(cell.tilesetId)
        for (const ov of cell.overlays ?? []) {
          referencedTilesets.add(ov.tilesetId)
        }
        cells.push({
          col,
          row,
          tilesetId: cell.tilesetId,
          tileId: cell.tileId,
          flipX: cell.flipX,
          flipY: cell.flipY,
          rotation: cell.rotation,
          ...(cell.transpose ? { transpose: true } : {}),
          ...(cell.alternativeId !== undefined ? { alternativeId: cell.alternativeId } : {}),
          ...(cell.zIndex !== undefined && cell.zIndex !== 0 ? { zIndex: cell.zIndex } : {}),
          ...(cell.terrainId !== undefined ? { terrainId: cell.terrainId } : {}),
          ...(cell.manualOverride ? { manualOverride: true } : {}),
          ...(cell.overlays && cell.overlays.length > 0 ? { overlays: cell.overlays } : {}),
        })
      }
    }
    return {
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      locked: layer.locked,
      opacity: layer.opacity,
      blend: layer.blend,
      ...(layer.ySortEnabled ? { ySortEnabled: true } : {}),
      ...(layer.zIndex !== undefined && layer.zIndex !== 0 ? { zIndex: layer.zIndex } : {}),
      cells,
    }
  })

  const tilesets = Array.from(referencedTilesets)
    .map((tsId) => doc.tilesets?.[tsId])
    .filter((ts): ts is TilesetAsset => ts !== undefined)
    .map((ts) => ({
      id: ts.id,
      name: ts.name,
      tileWidth: ts.tileWidth,
      tileHeight: ts.tileHeight,
      ...(ts.sources && ts.sources.length > 0 ? { sources: ts.sources } : {}),
      ...(ts.terrainSets && ts.terrainSets.length > 0 ? { terrainSets: ts.terrainSets } : {}),
      ...(ts.terrains && ts.terrains.length > 0 ? { terrains: ts.terrains } : {}),
      ...(ts.nineSlices && ts.nineSlices.length > 0 ? { nineSlices: ts.nineSlices } : {}),
      definitions: getTilesetDisplayDefinitions(ts),
    }))

  return JSON.stringify(
    {
      format: 'pxlb-tilemap',
      version: 2,
      title: doc.meta.title,
      columns: tm.columns,
      rows: tm.rows,
      tileWidth: tm.tileWidth,
      tileHeight: tm.tileHeight,
      pixelWidth: tm.columns * tm.tileWidth,
      pixelHeight: tm.rows * tm.tileHeight,
      tilesets,
      layers: serializedLayers,
    },
    null,
    2,
  )
}

function tileBufferToRgba(
  doc: ProjectDocument,
  tile: TilesetTile,
  tileWidth: number,
  tileHeight: number,
): Uint8ClampedArray {
  const buf = decodeTilesetTileBuffer(doc, tile, tileWidth, tileHeight)
  const out = new Uint8ClampedArray(tileWidth * tileHeight * 4)
  const raw = buf.data.toUint8Array()
  if (buf.kind === 'rgba8') {
    out.set(raw.subarray(0, out.length))
    return out
  }
  for (let i = 0; i < tileWidth * tileHeight; i += 1) {
    const index = raw[i] ?? 0
    if (index === 0) continue
    const rgb = hexToRgb(doc.palette.colors[index] ?? '#000000')
    const off = i * 4
    out[off] = rgb.r
    out[off + 1] = rgb.g
    out[off + 2] = rgb.b
    out[off + 3] = 255
  }
  return out
}

export function migrateClassicTilemapLayers(doc: ProjectDocument): ProjectDocument {
  const classicIds = Object.values(doc.layers)
    .filter((layer) => layer.kind === 'tilemap')
    .map((layer) => layer.id)
  if (classicIds.length === 0) return doc

  let next = doc
  for (const layerId of classicIds) {
    if (next.layers[layerId]?.kind !== 'tilemap') continue
    const ensured = ensureTilesetForTilemapLayer(next, layerId)
    next = ensured.document
    const layer = next.layers[layerId]
    const tileset = ensured.tileset
    const cel = findCel(next, layerId, next.activeFrameId)
    const content = cel?.tilemapContent
    if (tileset.tiles.length > 0 && content !== undefined && content !== null) {
      const tileWidth = tileset.tileWidth
      const tileHeight = tileset.tileHeight
      const columns = Math.max(1, tileset.tiles.length)
      const sheet = new Uint8ClampedArray(columns * tileWidth * tileHeight * 4)
      tileset.tiles.forEach((tile, index) => {
        const rgba = tileBufferToRgba(next, tile, tileWidth, tileHeight)
        const originX = index * tileWidth
        for (let y = 0; y < tileHeight; y += 1) {
          for (let x = 0; x < tileWidth; x += 1) {
            const src = (y * tileWidth + x) * 4
            const dst = (y * columns * tileWidth + originX + x) * 4
            sheet[dst] = rgba[src] ?? 0
            sheet[dst + 1] = rgba[src + 1] ?? 0
            sheet[dst + 2] = rgba[src + 2] ?? 0
            sheet[dst + 3] = rgba[src + 3] ?? 0
          }
        }
      })
      const created = createTilesetFromRgbaSource(next, {
        name: tileset.name,
        sourceName: `${tileset.name}.png`,
        rgba: sheet,
        width: columns * tileWidth,
        height: tileHeight,
        slicing: { tileWidth, tileHeight, skipEmpty: false },
      })
      next = created.document
      const definitions = created.tileset.definitions ?? []
      let targetLayerId: Id
      if (next.tilemap === undefined) {
        const tilemap = createEmptyTilemapData({
          columns: content.columns,
          rows: content.rows,
          tileWidth,
          tileHeight,
          activeTilesetId: created.tileset.id,
          layerName: layer?.name ?? 'Tilemap',
        })
        next = setDocumentTilemap(next, tilemap)
        targetLayerId = tilemap.activeLayerId
      } else {
        const added = addTilemapLayerInDocument(next, {
          name: layer?.name ?? 'Tilemap',
          activate: true,
        })
        next = added.document
        targetLayerId = added.layerId
      }
      const edits: TilemapCellPlacement[] = []
      for (let row = 0; row < content.rows; row += 1) {
        for (let col = 0; col < content.columns; col += 1) {
          const index = content.tileIndices[row * content.columns + col]
          if (index === undefined || index === UNASSIGNED_TILE_INDEX || index >= definitions.length) {
            continue
          }
          const definition = definitions[index]
          if (definition === undefined) continue
          edits.push({
            col,
            row,
            cell: {
              tilesetId: created.tileset.id,
              tileId: definition.id,
              flipX: false,
              flipY: false,
              rotation: 0,
            },
          })
        }
      }
      if (edits.length > 0) {
        next = applyTilemapCellEditsInDocument(next, targetLayerId, edits)
      }
    }
    next = retireClassicTilemapLayer(next, layerId)
  }
  return next
}
