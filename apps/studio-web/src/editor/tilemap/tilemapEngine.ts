import {
  applyTilemapCellEditsInDocument,
  composeTileTransformState,
  createEmptyTilemapData,
  createIdFactory,
  ensureDocHasTilemap,
  findCel,
  getDefaultTileAnchor,
  getTilemapCellFromLayer,
  removeTilesetFromDocument,
  removeTilesetSourceAssetInDocument,
  resolveTilePlacementOffset,
  retireClassicTilemapLayer,
  setDocumentTilemap,
  setDocumentTileset,
  setTilesetSourceAssetInDocument,
  tilemapCellsEqual,
  transformTilemapCell,
  UNASSIGNED_TILE_INDEX,
  addTilemapLayerInDocument,
  type Id,
  type ProjectDocument,
  type TileAnchor,
  type TileAnimationFrameRef,
  type TileCellTransformOp,
  type TileCollisionSpec,
  type TileTerrainRule,
  type TilemapCell,
  type TilemapCellPlacement,
  type TilemapProjectData,
  type TilesetAsset,
  type TilesetSlicingMode,
  type TilesetSlicingRule,
  type TilesetSourceAsset,
  type TilesetTile,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { scaleRgbaNearest } from '../export'
import { encodeRgbaPngBytes } from '../formats'
import { compositeDocument, hexToRgb } from '../model'
import { decodeTilesetTileBuffer, ensureTilesetForTilemapLayer } from '../tileset'
import {
  clampAtlasRect,
  detectOpaqueObjectBounds,
  mergeAtlasRects,
  splitAtlasRectAtAxis,
  subdivideAtlasRectGrid,
  trimRectToOpaquePixels,
  type AtlasRect,
} from './atlasSlicer'
import {
  bytesToPngBase64,
  computeRgbaHash,
  decodeTilesetSourceRgba,
  extractTileRgbaFromSource,
  findTileDefinitionInTileset,
  getTilesetDisplayDefinitions,
  resolveTileRgba,
} from './tileBitmapCache'
import { refreshTerrainNeighborsInDocument } from './terrainRules'

const makeTsId = createIdFactory('tileset')

export interface TilemapSelectionRect {
  readonly col: number
  readonly row: number
  readonly width: number
  readonly height: number
}

export interface TilemapClipboard {
  readonly widthCols: number
  readonly heightRows: number
  readonly cells: readonly (TilemapCell | null)[]
}

export function clampSlicingRule(
  rule: Partial<TilesetSlicingRule> | undefined,
  fallbackW = 16,
  fallbackH = 16,
): TilesetSlicingRule {
  const tileWidth = Math.max(1, Math.min(256, Math.round(rule?.tileWidth ?? fallbackW)))
  const tileHeight = Math.max(1, Math.min(256, Math.round(rule?.tileHeight ?? fallbackH)))
  const offsetX = Math.max(0, Math.round(rule?.offsetX ?? 0))
  const offsetY = Math.max(0, Math.round(rule?.offsetY ?? 0))
  const spacingX = Math.max(0, Math.round(rule?.spacingX ?? 0))
  const spacingY = Math.max(0, Math.round(rule?.spacingY ?? 0))
  return {
    tileWidth,
    tileHeight,
    offsetX,
    offsetY,
    spacingX,
    spacingY,
    skipEmpty: rule?.skipEmpty ?? true,
  }
}

function isRectEmptyInSource(
  pixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  transparentColor?: string | null,
): boolean {
  const target = transparentColor ? hexToRgb(transparentColor) : null
  for (let dy = 0; dy < h; dy += 1) {
    const py = y + dy
    if (py < 0 || py >= srcH) continue
    for (let dx = 0; dx < w; dx += 1) {
      const px = x + dx
      if (px < 0 || px >= srcW) continue
      const off = (py * srcW + px) * 4
      const a = pixels[off + 3] ?? 0
      if (a === 0) continue
      if (
        target &&
        pixels[off] === target.r &&
        pixels[off + 1] === target.g &&
        pixels[off + 2] === target.b
      ) {
        continue
      }
      return false
    }
  }
  return true
}

export function sliceSourceIntoTileDefinitions(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  rule: TilesetSlicingRule,
  transparentColor?: string | null,
  existingDefs: readonly TilesetTileDefinition[] = [],
): TilesetTileDefinition[] {
  const existingByRect = new Map<string, TilesetTileDefinition>()
  for (const def of existingDefs) {
    existingByRect.set(`${def.x},${def.y},${def.width},${def.height}`, def)
  }

  const out: TilesetTileDefinition[] = []
  const stepX = rule.tileWidth + rule.spacingX
  const stepY = rule.tileHeight + rule.spacingY
  let seq = 0

  for (let y = rule.offsetY; y + rule.tileHeight <= srcHeight; y += stepY) {
    for (let x = rule.offsetX; x + rule.tileWidth <= srcWidth; x += stepX) {
      if (
        rule.skipEmpty &&
        isRectEmptyInSource(
          pixels,
          srcWidth,
          srcHeight,
          x,
          y,
          rule.tileWidth,
          rule.tileHeight,
          transparentColor,
        )
      ) {
        continue
      }
      const rectKey = `${x},${y},${rule.tileWidth},${rule.tileHeight}`
      const preserved = existingByRect.get(rectKey)
      if (preserved) {
        out.push(preserved)
      } else {
        out.push({
          id: makeTsId('tile'),
          name: `Tile ${seq}`,
          x,
          y,
          width: rule.tileWidth,
          height: rule.tileHeight,
        })
      }
      seq += 1
    }
  }
  return out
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
      ? detectOpaqueObjectBounds(options.rgba, w, h, {
          transparentColor: options.transparentColor ?? null,
          mergeGapPx: options.autoDetectOptions?.mergeGapPx ?? 0,
          minSize: options.autoDetectOptions?.minSize ?? 1,
          colorTolerance: options.autoDetectOptions?.colorTolerance,
          autoBgFromBorder: options.autoDetectOptions?.autoBgFromBorder,
        }).map((rect, idx) => ({
          id: makeTsId('tile'),
          name: `Object ${idx + 1}`,
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        }))
      : sliceSourceIntoTileDefinitions(
          options.rgba,
          w,
          h,
          rule,
          options.transparentColor ?? null,
        )
  const cols = Math.max(
    1,
    Math.min(16, Math.floor(Math.max(1, w - rule.offsetX) / Math.max(1, rule.tileWidth + rule.spacingX))),
  )
  const tileset: TilesetAsset = {
    id: makeTsId('ts'),
    name: options.name.trim() || 'Tileset',
    tileWidth: rule.tileWidth,
    tileHeight: rule.tileHeight,
    tiles: [],
    tilesPerRow: cols,
    sourceAssetId: source.id,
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
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return doc
  const nextRule = clampSlicingRule({ ...(ts.slicing ?? {}), ...slicingPatch }, ts.tileWidth, ts.tileHeight)
  const nextTransparent = transparentColor !== undefined ? transparentColor : (ts.transparentColor ?? null)
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
  let nextDefs = ts.definitions ?? []
  if (source) {
    const decoded = decodeTilesetSourceRgba(source)
    if (decoded) {
      nextDefs = sliceSourceIntoTileDefinitions(
        decoded.pixels,
        decoded.width,
        decoded.height,
        nextRule,
        nextTransparent,
        ts.definitions ?? [],
      )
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
    readonly anchor?: TileAnchor
    readonly trimToContent?: boolean
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
  } = {},
): { readonly document: ProjectDocument; readonly tileId: Id | null } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return { document: doc, tileId: null }
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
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

  let finalRect = clamped
  if (options.trimToContent && decoded) {
    const trimmed = trimRectToOpaquePixels(decoded.pixels, decoded.width, decoded.height, clamped, {
      transparentColor:
        options.transparentColor !== undefined ? options.transparentColor : ts.transparentColor,
      colorTolerance: options.colorTolerance,
      autoBgFromBorder: options.autoBgFromBorder,
    })
    if (!trimmed) {
      return { document: doc, tileId: null }
    }
    finalRect = trimmed
  }

  const existingDefs = ts.definitions ?? []
  const newId = makeTsId('tile')
  const def: TilesetTileDefinition = {
    id: newId,
    name: options.name?.trim() || `Object ${existingDefs.length + 1}`,
    x: finalRect.x,
    y: finalRect.y,
    width: finalRect.width,
    height: finalRect.height,
    ...(options.anchor ? { anchor: options.anchor } : {}),
  }
  const updated: TilesetAsset = {
    ...ts,
    slicingMode: 'atlas',
    definitions: [...existingDefs, def],
  }
  return { document: setDocumentTileset(doc, updated), tileId: newId }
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
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  if (!decoded) return doc
  const keyColor = transparentColor !== undefined ? transparentColor : ts.transparentColor
  const targetIds = new Set(tileIds)
  let changed = false
  const nextDefs = ts.definitions.map((def) => {
    if (!targetIds.has(def.id)) return def
    const trimmed = trimRectToOpaquePixels(decoded.pixels, decoded.width, decoded.height, def, {
      transparentColor: keyColor,
      colorTolerance: options.colorTolerance,
      autoBgFromBorder: options.autoBgFromBorder,
    })
    if (!trimmed) return def
    if (
      trimmed.x === def.x &&
      trimmed.y === def.y &&
      trimmed.width === def.width &&
      trimmed.height === def.height
    ) {
      return def
    }
    changed = true
    return {
      ...def,
      x: trimmed.x,
      y: trimmed.y,
      width: trimmed.width,
      height: trimmed.height,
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
  const primary = selectedDefs[0]!
  const removeIds = new Set(selectedDefs.slice(1).map((d) => d.id))
  const nextDefs: TilesetTileDefinition[] = []
  for (const def of ts.definitions) {
    if (removeIds.has(def.id)) continue
    if (def.id === primary.id) {
      nextDefs.push({
        ...def,
        x: unionRect.x,
        y: unionRect.y,
        width: unionRect.width,
        height: unionRect.height,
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
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  if (!decoded) return { document: doc, createdTileIds: [] }

  const keyColor =
    options.transparentColor !== undefined ? options.transparentColor : ts.transparentColor
  const islands = detectOpaqueObjectBounds(decoded.pixels, decoded.width, decoded.height, {
    region: target,
    transparentColor: keyColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    mergeGapPx: options.mergeGapPx ?? 0,
    minSize: options.minSize ?? 1,
  })
  if (islands.length === 0) return { document: doc, createdTileIds: [] }
  if (islands.length === 1) {
    const only = islands[0]!
    const nextDefs = ts.definitions.map((d) =>
      d.id === tileId
        ? { ...d, x: only.x, y: only.y, width: only.width, height: only.height }
        : d,
    )
    return {
      document: setDocumentTileset(doc, { ...ts, slicingMode: 'atlas', definitions: nextDefs }),
      createdTileIds: [tileId],
    }
  }

  const createdIds: Id[] = []
  const replacements: TilesetTileDefinition[] = islands.map((rect, subIdx) => {
    const id = subIdx === 0 ? target.id : makeTsId('tile')
    createdIds.push(id)
    return {
      ...(subIdx === 0 ? target : {}),
      id,
      name: `${target.name}_${subIdx + 1}`,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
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

  const createdIds: Id[] = [target.id, makeTsId('tile')]
  const replacements: TilesetTileDefinition[] = parts.map((rect, subIdx) => ({
    ...(subIdx === 0 ? target : {}),
    id: createdIds[subIdx]!,
    name: `${target.name}_${subIdx + 1}`,
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    ...(target.anchor ? { anchor: target.anchor } : {}),
  }))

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

  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  const keyColor =
    options.transparentColor !== undefined ? options.transparentColor : ts.transparentColor

  const finalRects: AtlasRect[] = []
  for (const cell of rawCells) {
    if (options.trimToContent && decoded) {
      const trimmed = trimRectToOpaquePixels(decoded.pixels, decoded.width, decoded.height, cell, {
        transparentColor: keyColor,
        colorTolerance: options.colorTolerance,
        autoBgFromBorder: options.autoBgFromBorder,
      })
      if (trimmed) finalRects.push(trimmed)
    } else {
      finalRects.push(cell)
    }
  }
  if (finalRects.length === 0) return { document: doc, createdTileIds: [] }

  const createdIds: Id[] = []
  const replacements: TilesetTileDefinition[] = finalRects.map((rect, subIdx) => {
    const id = subIdx === 0 ? target.id : makeTsId('tile')
    createdIds.push(id)
    return {
      ...(subIdx === 0 ? target : {}),
      id,
      name: `${target.name}_${subIdx + 1}`,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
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
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
  const decoded = source ? decodeTilesetSourceRgba(source) : null
  if (!decoded) return doc

  const existingDefs = ts.definitions ?? []
  const targetDef = options.targetTileIdToReplace
    ? existingDefs.find((d) => d.id === options.targetTileIdToReplace)
    : undefined
  const scopedRegion = options.region ?? targetDef

  const nextTransparent =
    options.transparentColor !== undefined ? options.transparentColor : (ts.transparentColor ?? null)
  const detected = detectOpaqueObjectBounds(decoded.pixels, decoded.width, decoded.height, {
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
    const replacements: TilesetTileDefinition[] = detected.map((rect, subIdx) => ({
      ...(subIdx === 0 ? targetDef : {}),
      id: subIdx === 0 ? targetDef.id : makeTsId('tile'),
      name:
        detected.length === 1
          ? targetDef.name
          : `${targetDef.name}_${subIdx + 1}`,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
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

  const existingByRect = new Map<string, TilesetTileDefinition>()
  for (const def of existingDefs) {
    existingByRect.set(`${def.x},${def.y},${def.width},${def.height}`, def)
  }

  const replace = options.replace ?? true
  let nextDefs: TilesetTileDefinition[]
  if (replace) {
    nextDefs = detected.map((rect, idx) => {
      const preserved = existingByRect.get(`${rect.x},${rect.y},${rect.width},${rect.height}`)
      if (preserved) return preserved
      return {
        id: makeTsId('tile'),
        name: `Object ${idx + 1}`,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      }
    })
  } else {
    nextDefs = [...existingDefs]
    let seq = existingDefs.length + 1
    for (const rect of detected) {
      const key = `${rect.x},${rect.y},${rect.width},${rect.height}`
      if (existingByRect.has(key)) continue
      const added: TilesetTileDefinition = {
        id: makeTsId('tile'),
        name: `Object ${seq}`,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      }
      nextDefs.push(added)
      existingByRect.set(key, added)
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

export function deleteTilesetAndUnusedSourceInDocument(
  doc: ProjectDocument,
  tilesetId: Id,
): ProjectDocument {
  const sourceId = doc.tilesets?.[tilesetId]?.sourceAssetId
  let next = removeTilesetFromDocument(doc, tilesetId)
  if (sourceId) {
    const stillUsed = Object.values(next.tilesets ?? {}).some((ts) => ts.sourceAssetId === sourceId)
    if (!stillUsed) {
      next = removeTilesetSourceAssetInDocument(next, sourceId)
    }
  }
  return next
}

export function updateTileDefinitionInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  patch: {
    readonly name?: string
    readonly x?: number
    readonly y?: number
    readonly width?: number
    readonly height?: number
    readonly anchor?: TileAnchor | undefined
    readonly collision?: TileCollisionSpec | undefined
    readonly customData?: Readonly<Record<string, string | number | boolean>> | undefined
    readonly terrainMask?: string | undefined
    readonly terrainRule?: TileTerrainRule | undefined
    readonly animation?: readonly TileAnimationFrameRef[] | undefined
  },
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.definitions) return doc
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
  const nextDefs = ts.definitions.map((def) => {
    if (def.id !== tileId) return def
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
    return next
  })
  return setDocumentTileset(doc, { ...ts, definitions: nextDefs })
}

export function resolveAnimatedTileId(
  tileset: TilesetAsset | null | undefined,
  tileId: Id,
  elapsedMs: number,
): Id {
  const def = tileset?.definitions?.find((d) => d.id === tileId)
  const frames = def?.animation
  if (!frames || frames.length === 0) return tileId
  let totalDuration = 0
  for (const frame of frames) {
    totalDuration += Math.max(1, Math.round(Number.isFinite(frame.durationMs) ? frame.durationMs : 1))
  }
  if (totalDuration <= 0) return frames[0]!.tileId
  const mod = ((Math.floor(Math.max(0, elapsedMs)) % totalDuration) + totalDuration) % totalDuration
  let acc = 0
  for (const frame of frames) {
    const dur = Math.max(1, Math.round(Number.isFinite(frame.durationMs) ? frame.durationMs : 1))
    acc += dur
    if (mod < acc) return frame.tileId
  }
  return frames[frames.length - 1]!.tileId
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
  const source = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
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
      version: 1,
      id: ts.id,
      name: ts.name,
      tileWidth: ts.tileWidth,
      tileHeight: ts.tileHeight,
      imageWidth: sheetW,
      imageHeight: sheetH,
      slicingMode: ts.slicingMode ?? 'grid',
      slicing: ts.slicing ?? null,
      transparentColor: ts.transparentColor ?? null,
      ...(ts.terrains && ts.terrains.length > 0 ? { terrains: ts.terrains } : {}),
      ...(ts.nineSlices && ts.nineSlices.length > 0 ? { nineSlices: ts.nineSlices } : {}),
      tiles: defs,
    },
    null,
    2,
  )
  return { pngBytes, jsonText }
}

// ============================================================================
// Tilemap Drawing, Selection, Clipboard, Transform & Export Operations
// ============================================================================

export function stepTileCellsBresenham(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Array<{ readonly col: number; readonly row: number }> {
  const out: Array<{ readonly col: number; readonly row: number }> = []
  let cx = Math.round(x0)
  let cy = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - cx)
  const dy = -Math.abs(ty - cy)
  const sx = cx < tx ? 1 : -1
  const sy = cy < ty ? 1 : -1
  let err = dx + dy

  while (true) {
    out.push({ col: cx, row: cy })
    if (cx === tx && cy === ty) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      cx += sx
    }
    if (e2 <= dx) {
      err += dx
      cy += sy
    }
  }
  return out
}

export function normalizeTilemapSelection(
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
  maxCols: number,
  maxRows: number,
): TilemapSelectionRect | null {
  if (maxCols <= 0 || maxRows <= 0) return null
  const c0 = Math.max(0, Math.min(maxCols - 1, Math.min(Math.round(aCol), Math.round(bCol))))
  const c1 = Math.max(0, Math.min(maxCols - 1, Math.max(Math.round(aCol), Math.round(bCol))))
  const r0 = Math.max(0, Math.min(maxRows - 1, Math.min(Math.round(aRow), Math.round(bRow))))
  const r1 = Math.max(0, Math.min(maxRows - 1, Math.max(Math.round(aRow), Math.round(bRow))))
  return {
    col: c0,
    row: r0,
    width: c1 - c0 + 1,
    height: r1 - r0 + 1,
  }
}

export function computeTileRectPlacements(
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
  columns: number,
  rows: number,
  cell: TilemapCell | null,
): TilemapCellPlacement[] {
  const rect = normalizeTilemapSelection(aCol, aRow, bCol, bRow, columns, rows)
  if (!rect) return []
  const placements: TilemapCellPlacement[] = []
  for (let row = rect.row; row < rect.row + rect.height; row += 1) {
    for (let col = rect.col; col < rect.col + rect.width; col += 1) {
      placements.push({ col, row, cell })
    }
  }
  return placements
}

export function floodFillTilemapLayer(
  doc: ProjectDocument,
  layerId: Id,
  startCol: number,
  startRow: number,
  fillCell: TilemapCell | null,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc
  if (
    startCol < 0 ||
    startRow < 0 ||
    startCol >= tilemap.columns ||
    startRow >= tilemap.rows
  ) {
    return doc
  }

  const chunkSize = tilemap.chunkSize
  const target = getTilemapCellFromLayer(layer, startCol, startRow, chunkSize)
  if (tilemapCellsEqual(target, fillCell)) return doc

  const total = tilemap.columns * tilemap.rows
  const visited = new Uint8Array(total)
  const queue: number[] = [startCol, startRow]
  visited[startRow * tilemap.columns + startCol] = 1
  const edits: TilemapCellPlacement[] = []

  for (let i = 0; i < queue.length; i += 2) {
    const col = queue[i]!
    const row = queue[i + 1]!
    edits.push({ col, row, cell: fillCell })

    const neighbors: Array<readonly [number, number]> = [
      [col - 1, row],
      [col + 1, row],
      [col, row - 1],
      [col, row + 1],
    ]
    for (const [nc, nr] of neighbors) {
      if (nc < 0 || nr < 0 || nc >= tilemap.columns || nr >= tilemap.rows) continue
      const idx = nr * tilemap.columns + nc
      if (visited[idx] === 1) continue
      const candidate = getTilemapCellFromLayer(layer, nc, nr, chunkSize)
      if (!tilemapCellsEqual(candidate, target)) continue
      visited[idx] = 1
      queue.push(nc, nr)
    }
  }

  return applyTilemapCellEditsInDocument(doc, layerId, edits)
}

export function readTilemapSelectionCells(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
): (TilemapCell | null)[] {
  const tilemap = doc.tilemap
  if (!tilemap) return []
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer) return []
  const cells = new Array<TilemapCell | null>(rect.width * rect.height).fill(null)
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      cells[dy * rect.width + dx] = getTilemapCellFromLayer(
        layer,
        rect.col + dx,
        rect.row + dy,
        tilemap.chunkSize,
      )
    }
  }
  return cells
}

export function copyTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
): TilemapClipboard | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  const cells = readTilemapSelectionCells(doc, layerId, rect)
  return {
    widthCols: rect.width,
    heightRows: rect.height,
    cells,
  }
}

export function deleteTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const edits: TilemapCellPlacement[] = []
  const deletedCoords: Array<{ readonly col: number; readonly row: number }> = []
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      const col = rect.col + dx
      const row = rect.row + dy
      edits.push({ col, row, cell: null })
      deletedCoords.push({ col, row })
    }
  }
  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, edits)
  return refreshTerrainNeighborsInDocument(nextDoc, layerId, deletedCoords)
}

export function pasteTilemapBlock(
  doc: ProjectDocument,
  layerId: Id,
  clipboard: TilemapClipboard,
  destCol: number,
  destRow: number,
  overwriteEmpty = true,
): { readonly document: ProjectDocument; readonly selection: TilemapSelectionRect | null } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, selection: null }
  const edits: TilemapCellPlacement[] = []
  for (let dy = 0; dy < clipboard.heightRows; dy += 1) {
    for (let dx = 0; dx < clipboard.widthCols; dx += 1) {
      const cell = clipboard.cells[dy * clipboard.widthCols + dx] ?? null
      if (!overwriteEmpty && cell === null) continue
      const col = destCol + dx
      const row = destRow + dy
      if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
      edits.push({ col, row, cell })
    }
  }
  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, edits)
  const selection = normalizeTilemapSelection(
    destCol,
    destRow,
    destCol + clipboard.widthCols - 1,
    destRow + clipboard.heightRows - 1,
    tilemap.columns,
    tilemap.rows,
  )
  return { document: nextDoc, selection }
}

export function moveTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  sourceRect: TilemapSelectionRect,
  destCol: number,
  destRow: number,
): { readonly document: ProjectDocument; readonly selection: TilemapSelectionRect | null } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, selection: sourceRect }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, selection: sourceRect }

  const block = readTilemapSelectionCells(doc, layerId, sourceRect)
  const edits: TilemapCellPlacement[] = []

  // Clear source cells first
  for (let dy = 0; dy < sourceRect.height; dy += 1) {
    for (let dx = 0; dx < sourceRect.width; dx += 1) {
      edits.push({ col: sourceRect.col + dx, row: sourceRect.row + dy, cell: null })
    }
  }
  // Stamp non-empty moved cells into destination (last edit wins per coordinate!)
  for (let dy = 0; dy < sourceRect.height; dy += 1) {
    for (let dx = 0; dx < sourceRect.width; dx += 1) {
      const cell = block[dy * sourceRect.width + dx] ?? null
      if (cell === null) continue
      const col = destCol + dx
      const row = destRow + dy
      if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
      edits.push({ col, row, cell })
    }
  }

  // Dedupe so clearing source doesn't overwrite overlapping destination cell
  const byKey = new Map<string, TilemapCellPlacement>()
  for (const edit of edits) {
    byKey.set(`${edit.col},${edit.row}`, edit)
  }

  const allEdits = Array.from(byKey.values())
  let nextDoc = applyTilemapCellEditsInDocument(doc, layerId, allEdits)
  nextDoc = refreshTerrainNeighborsInDocument(
    nextDoc,
    layerId,
    allEdits.map((e) => ({ col: e.col, row: e.row })),
  )
  const nextSelection = normalizeTilemapSelection(
    destCol,
    destRow,
    destCol + sourceRect.width - 1,
    destRow + sourceRect.height - 1,
    tilemap.columns,
    tilemap.rows,
  )
  return { document: nextDoc, selection: nextSelection }
}

export function transformTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
  op: TileCellTransformOp,
): { readonly document: ProjectDocument; readonly selection: TilemapSelectionRect } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, selection: rect }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, selection: rect }

  const block = readTilemapSelectionCells(doc, layerId, rect)
  const editsMap = new Map<string, TilemapCellPlacement>()

  // Clear old footprint first
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      editsMap.set(`${rect.col + dx},${rect.row + dy}`, {
        col: rect.col + dx,
        row: rect.row + dy,
        cell: null,
      })
    }
  }

  const newW = op === 'rotate-cw' || op === 'rotate-ccw' ? rect.height : rect.width
  const newH = op === 'rotate-cw' || op === 'rotate-ccw' ? rect.width : rect.height

  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      const cell = block[dy * rect.width + dx] ?? null
      if (!cell) continue
      let nx = dx
      let ny = dy
      if (op === 'flip-h') {
        nx = rect.width - 1 - dx
      } else if (op === 'flip-v') {
        ny = rect.height - 1 - dy
      } else if (op === 'rotate-cw') {
        nx = rect.height - 1 - dy
        ny = dx
      } else if (op === 'rotate-ccw') {
        nx = dy
        ny = rect.width - 1 - dx
      }
      const destCol = rect.col + nx
      const destRow = rect.row + ny
      if (destCol < 0 || destRow < 0 || destCol >= tilemap.columns || destRow >= tilemap.rows) {
        continue
      }
      editsMap.set(`${destCol},${destRow}`, {
        col: destCol,
        row: destRow,
        cell: transformTilemapCell(cell, op),
      })
    }
  }

  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, Array.from(editsMap.values()))
  const nextSelection =
    normalizeTilemapSelection(
      rect.col,
      rect.row,
      rect.col + newW - 1,
      rect.row + newH - 1,
      tilemap.columns,
      tilemap.rows,
    ) ?? rect
  return { document: nextDoc, selection: nextSelection }
}

export function renderTilemapCompositeRgba(
  doc: ProjectDocument,
  options?: { readonly animationTimeMs?: number },
): {
  readonly pixels: Uint8ClampedArray
  readonly width: number
  readonly height: number
} {
  const tilemap = ensureDocHasTilemap(doc)
  const width = Math.max(1, tilemap.columns * tilemap.tileWidth)
  const height = Math.max(1, tilemap.rows * tilemap.tileHeight)
  const out = new Uint8ClampedArray(width * height * 4)

  for (const layer of tilemap.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    const layerAlpha = Math.max(0, Math.min(1, layer.opacity / 100))

    for (let row = 0; row < tilemap.rows; row += 1) {
      for (let col = 0; col < tilemap.columns; col += 1) {
        const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
        if (!cell) continue
        const tileset = doc.tilesets?.[cell.tilesetId]
        const effectiveTileId =
          options?.animationTimeMs !== undefined
            ? resolveAnimatedTileId(tileset, cell.tileId, options.animationTimeMs)
            : cell.tileId
        const def = tileset ? findTileDefinitionInTileset(tileset, effectiveTileId) : null
        const tile = resolveTileRgba(
          doc,
          cell.tilesetId,
          effectiveTileId,
          cell.flipX,
          cell.flipY,
          cell.rotation,
        )
        const { offsetX, offsetY } = resolveTilePlacementOffset(
          tile.width,
          tile.height,
          tilemap.tileWidth,
          tilemap.tileHeight,
          def?.anchor ?? getDefaultTileAnchor(tileset?.slicingMode),
        )
        const destX = col * tilemap.tileWidth + offsetX
        const destY = row * tilemap.tileHeight + offsetY

        for (let py = 0; py < tile.height; py += 1) {
          const gy = destY + py
          if (gy < 0 || gy >= height) continue
          for (let px = 0; px < tile.width; px += 1) {
            const gx = destX + px
            if (gx < 0 || gx >= width) continue
            const srcOff = (py * tile.width + px) * 4
            const srcA = ((tile.pixels[srcOff + 3] ?? 0) / 255) * layerAlpha
            if (srcA <= 0) continue
            const dstOff = (gy * width + gx) * 4
            const dstA = (out[dstOff + 3] ?? 0) / 255
            const outA = srcA + dstA * (1 - srcA)
            if (outA <= 0) continue
            const sr = tile.pixels[srcOff] ?? 0
            const sg = tile.pixels[srcOff + 1] ?? 0
            const sb = tile.pixels[srcOff + 2] ?? 0
            const dr = out[dstOff] ?? 0
            const dg = out[dstOff + 1] ?? 0
            const db = out[dstOff + 2] ?? 0
            out[dstOff] = Math.round((sr * srcA + dr * dstA * (1 - srcA)) / outA)
            out[dstOff + 1] = Math.round((sg * srcA + dg * dstA * (1 - srcA)) / outA)
            out[dstOff + 2] = Math.round((sb * srcA + db * dstA * (1 - srcA)) / outA)
            out[dstOff + 3] = Math.round(outA * 255)
          }
        }
      }
    }
  }

  return { pixels: out, width, height }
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
    const cells: Array<{
      readonly col: number
      readonly row: number
      readonly tilesetId: Id
      readonly tileId: Id
      readonly flipX: boolean
      readonly flipY: boolean
      readonly rotation: 0 | 90 | 180 | 270
      readonly terrainId?: Id
      readonly manualOverride?: boolean
    }> = []
    for (let row = 0; row < tm.rows; row += 1) {
      for (let col = 0; col < tm.columns; col += 1) {
        const cell = getTilemapCellFromLayer(layer, col, row, tm.chunkSize)
        if (!cell) continue
        referencedTilesets.add(cell.tilesetId)
        cells.push({
          col,
          row,
          tilesetId: cell.tilesetId,
          tileId: cell.tileId,
          flipX: cell.flipX,
          flipY: cell.flipY,
          rotation: cell.rotation,
          ...(cell.terrainId !== undefined ? { terrainId: cell.terrainId } : {}),
          ...(cell.manualOverride ? { manualOverride: true } : {}),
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
      ...(ts.terrains && ts.terrains.length > 0 ? { terrains: ts.terrains } : {}),
      ...(ts.nineSlices && ts.nineSlices.length > 0 ? { nineSlices: ts.nineSlices } : {}),
      definitions: getTilesetDisplayDefinitions(ts),
    }))

  return JSON.stringify(
    {
      format: 'pxlb-tilemap',
      version: 1,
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

export { composeTileTransformState }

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

/**
 * Moves classic tilemap layers into `document.tilemap`.
 * After this returns, placements live only in the workspace model.
 */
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
