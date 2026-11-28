import {
  addLayer,
  createEmptyPixelBuffer,
  createId,
  findCel,
  moveLayer,
  removeLayer,
  setCelBuffer,
  setCelTilemapContent,
  setDocumentTileset,
  setLayerMetadata,
  setLayerTilesetId,
  UNASSIGNED_TILE_INDEX,
  type Id,
  type ProjectDocument,
  type TilemapContent,
  type TilemapLayerConfig,
  type TilesetAsset,
  type TilesetTile,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  readRgbaPixel,
  writeRgbaPixel,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import { encodePng } from './export'
import {
  clearWorkingPixel,
  hexToRgb,
  isWorkingPixelZero,
  materializeCelForCanvasEdit,
  nearestPaletteIndexForRgb,
  packRgbaU32,
  readWorkingPixelValue,
  syncLinkedCelBuffer,
  unpackRgbaU32,
  writeWorkingPixelValue,
} from './model'

export type TilePlacementMode = 'single' | 'random' | 'order'

export interface ExtractedTile {
  readonly id: string
  readonly signature: string
  readonly tileWidth: number
  readonly tileHeight: number
  readonly indices: Uint8Array
  readonly rgbaData?: Uint8ClampedArray
  readonly firstGridX: number
  readonly firstGridY: number
  readonly tileIndex?: number
}

export function computeTileSignature(data: Uint8Array | Uint32Array): string {
  let out = ''
  for (let i = 0; i < data.length; i += 1) {
    out += (data[i] ?? 0).toString(36)
    if (i < data.length - 1) out += ','
  }
  return out
}

export function extractTileAtGrid(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
  gridX: number,
  gridY: number,
  tileWidth: number,
  tileHeight: number,
): Uint8Array {
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const indices = new Uint8Array(tw * th)
  const isRgba = working.kind === 'rgba8'
  for (let y = 0; y < th; y += 1) {
    const py = gridY * th + y
    if (py < 0 || py >= docHeight) continue
    for (let x = 0; x < tw; x += 1) {
      const px = gridX * tw + x
      if (px < 0 || px >= docWidth) continue
      const off = py * docWidth + px
      if (isRgba) {
        const pxRgba = readRgbaPixel(working, off)
        indices[y * tw + x] = pxRgba.a === 0 ? 0 : 1
      } else {
        indices[y * tw + x] = working.readByte(off)
      }
    }
  }
  return indices
}

export function extractTileValuesAtGrid(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
  gridX: number,
  gridY: number,
  tileWidth: number,
  tileHeight: number,
): Uint32Array {
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const values = new Uint32Array(tw * th)
  for (let y = 0; y < th; y += 1) {
    const py = gridY * th + y
    if (py < 0 || py >= docHeight) continue
    for (let x = 0; x < tw; x += 1) {
      const px = gridX * tw + x
      if (px < 0 || px >= docWidth) continue
      values[y * tw + x] = readWorkingPixelValue(working, py * docWidth + px)
    }
  }
  return values
}

export function valuesToTileRgba(
  values: Uint32Array | Uint8Array,
  isRgba: boolean,
  doc: ProjectDocument,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(values.length * 4)
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i] ?? 0
    if (isRgba) {
      const c = unpackRgbaU32(v)
      out[i * 4] = c.r
      out[i * 4 + 1] = c.g
      out[i * 4 + 2] = c.b
      out[i * 4 + 3] = c.a
    } else if (v !== 0) {
      const rgb = hexToRgb(doc.palette.colors[v] ?? '#000000')
      out[i * 4] = rgb.r
      out[i * 4 + 1] = rgb.g
      out[i * 4 + 2] = rgb.b
      out[i * 4 + 3] = 255
    }
  }
  return out
}

export function extractUniqueTilesFromWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
  tileWidth: number,
  tileHeight: number,
  includeEmpty = false,
  doc?: ProjectDocument,
): ExtractedTile[] {
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const cols = Math.floor(docWidth / tw)
  const rows = Math.floor(docHeight / th)
  const isRgba = working.kind === 'rgba8'
  const seen = new Map<string, ExtractedTile>()

  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      const vals = extractTileValuesAtGrid(working, docWidth, docHeight, gx, gy, tw, th)
      let nonZero = false
      for (let i = 0; i < vals.length; i += 1) {
        if ((vals[i] ?? 0) !== 0) {
          nonZero = true
          break
        }
      }
      if (!includeEmpty && !nonZero) continue
      const sig = computeTileSignature(vals)
      if (!seen.has(sig)) {
        const indices = new Uint8Array(tw * th)
        const rgbaData = doc ? valuesToTileRgba(vals, isRgba, doc) : undefined
        for (let i = 0; i < vals.length; i += 1) {
          const v = vals[i] ?? 0
          if (!isRgba) {
            indices[i] = v & 0xff
          } else if (v !== 0) {
            const c = unpackRgbaU32(v)
            indices[i] = doc ? nearestPaletteIndexForRgb(doc.palette, c.r, c.g, c.b) : 1
          }
        }
        seen.set(sig, {
          id: `tile-${gx}-${gy}`,
          signature: sig,
          tileWidth: tw,
          tileHeight: th,
          indices,
          ...(rgbaData !== undefined ? { rgbaData } : {}),
          firstGridX: gx,
          firstGridY: gy,
        })
      }
    }
  }
  return Array.from(seen.values())
}

export function stampTileIntoWorking(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  gridX: number,
  gridY: number,
  tileWidth: number,
  tileHeight: number,
  tileIndices: Uint8Array,
  tileRgbaData?: Uint8ClampedArray,
): boolean {
  const { width, height } = doc.canvas
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const isRgba = working.kind === 'rgba8'
  let changed = false
  for (let y = 0; y < th; y += 1) {
    const py = gridY * th + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < tw; x += 1) {
      const px = gridX * tw + x
      if (px < 0 || px >= width) continue
      const cellOff = y * tw + x
      const off = py * width + px
      if (isRgba && tileRgbaData !== undefined) {
        const r = tileRgbaData[cellOff * 4] ?? 0
        const g = tileRgbaData[cellOff * 4 + 1] ?? 0
        const b = tileRgbaData[cellOff * 4 + 2] ?? 0
        const a = tileRgbaData[cellOff * 4 + 3] ?? 0
        const nextVal = a === 0 ? 0 : packRgbaU32(r, g, b, a)
        if (readWorkingPixelValue(working, off) !== nextVal) {
          writeWorkingPixelValue(working, off, nextVal, doc.palette)
          changed = true
        }
      } else if (isRgba) {
        const palIdx = tileIndices[cellOff] ?? 0
        if (palIdx === 0) {
          if (!isWorkingPixelZero(working, off)) {
            clearWorkingPixel(working, off, doc.palette)
            changed = true
          }
        } else {
          const rgb = hexToRgb(doc.palette.colors[palIdx] ?? '#000000')
          const nextVal = packRgbaU32(rgb.r, rgb.g, rgb.b, 255)
          if (readWorkingPixelValue(working, off) !== nextVal) {
            writeRgbaPixel(working, off, { r: rgb.r, g: rgb.g, b: rgb.b, a: 255 })
            changed = true
          }
        }
      } else {
        let nextVal = tileIndices[cellOff] ?? 0
        if (nextVal === 0 && tileRgbaData !== undefined && (tileRgbaData[cellOff * 4 + 3] ?? 0) >= 128) {
          nextVal = nearestPaletteIndexForRgb(
            doc.palette,
            tileRgbaData[cellOff * 4] ?? 0,
            tileRgbaData[cellOff * 4 + 1] ?? 0,
            tileRgbaData[cellOff * 4 + 2] ?? 0,
          )
        }
        if (working.readByte(off) !== nextVal) {
          writeWorkingPixelValue(working, off, nextVal, doc.palette)
          changed = true
        }
      }
    }
  }
  return changed
}

export function eraseTileInWorking(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  gridX: number,
  gridY: number,
  tileWidth: number,
  tileHeight: number,
): boolean {
  const { width, height } = doc.canvas
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  let changed = false
  for (let y = 0; y < th; y += 1) {
    const py = gridY * th + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < tw; x += 1) {
      const px = gridX * tw + x
      if (px < 0 || px >= width) continue
      const off = py * width + px
      if (!isWorkingPixelZero(working, off)) {
        clearWorkingPixel(working, off, doc.palette)
        changed = true
      }
    }
  }
  return changed
}

export function floodFillTileGrid(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  startGridX: number,
  startGridY: number,
  tileWidth: number,
  tileHeight: number,
  tileIndices: Uint8Array,
  tileRgbaData?: Uint8ClampedArray,
): boolean {
  const { width, height } = doc.canvas
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const cols = Math.floor(width / tw)
  const rows = Math.floor(height / th)
  if (startGridX < 0 || startGridY < 0 || startGridX >= cols || startGridY >= rows) return false

  const targetSig = computeTileSignature(
    extractTileValuesAtGrid(working, width, height, startGridX, startGridY, tw, th),
  )
  const fillSig =
    working.kind === 'rgba8' && tileRgbaData !== undefined
      ? computeTileSignature(
          new Uint32Array(
            Array.from({ length: tw * th }, (_, i) => {
              const a = tileRgbaData[i * 4 + 3] ?? 0
              return a === 0
                ? 0
                : packRgbaU32(
                    tileRgbaData[i * 4] ?? 0,
                    tileRgbaData[i * 4 + 1] ?? 0,
                    tileRgbaData[i * 4 + 2] ?? 0,
                    a,
                  )
            }),
          ),
        )
      : computeTileSignature(tileIndices)
  if (targetSig === fillSig) return false

  const visited = new Uint8Array(cols * rows)
  const stack: number[] = [startGridX, startGridY]
  let changed = false

  while (stack.length > 0) {
    const gy = stack.pop()!
    const gx = stack.pop()!
    const key = gy * cols + gx
    if (visited[key] === 1) continue
    visited[key] = 1
    const sig = computeTileSignature(extractTileValuesAtGrid(working, width, height, gx, gy, tw, th))
    if (sig !== targetSig) continue
    if (stampTileIntoWorking(working, doc, gx, gy, tw, th, tileIndices, tileRgbaData)) {
      changed = true
    }
    if (gx > 0) { stack.push(gx - 1); stack.push(gy) }
    if (gx < cols - 1) { stack.push(gx + 1); stack.push(gy) }
    if (gy > 0) { stack.push(gx); stack.push(gy - 1) }
    if (gy < rows - 1) { stack.push(gx); stack.push(gy + 1) }
  }
  return changed
}

export async function exportTilesetPngBlob(
  tiles: readonly ExtractedTile[],
  doc: ProjectDocument,
  columns = 8,
): Promise<Blob> {
  if (tiles.length === 0) {
    return encodePng(new Uint8ClampedArray(4), 1, 1)
  }
  const tw = tiles[0]!.tileWidth
  const th = tiles[0]!.tileHeight
  const cols = Math.max(1, Math.min(tiles.length, columns))
  const rows = Math.ceil(tiles.length / cols)
  const outW = cols * tw
  const outH = rows * th
  const rgba = new Uint8ClampedArray(outW * outH * 4)

  tiles.forEach((tile, idx) => {
    const gx = idx % cols
    const gy = Math.floor(idx / cols)
    for (let y = 0; y < th; y += 1) {
      for (let x = 0; x < tw; x += 1) {
        const cellOff = y * tw + x
        const outOff = ((gy * th + y) * outW + (gx * tw + x)) * 4
        if (tile.rgbaData !== undefined) {
          const a = tile.rgbaData[cellOff * 4 + 3] ?? 0
          if (a === 0) continue
          rgba[outOff] = tile.rgbaData[cellOff * 4] ?? 0
          rgba[outOff + 1] = tile.rgbaData[cellOff * 4 + 1] ?? 0
          rgba[outOff + 2] = tile.rgbaData[cellOff * 4 + 2] ?? 0
          rgba[outOff + 3] = a
        } else {
          const palIdx = tile.indices[cellOff] ?? 0
          if (palIdx === 0) continue
          const rgb = hexToRgb(doc.palette.colors[palIdx] ?? '#000000')
          rgba[outOff] = rgb.r
          rgba[outOff + 1] = rgb.g
          rgba[outOff + 2] = rgb.b
          rgba[outOff + 3] = 255
        }
      }
    }
  })

  return encodePng(rgba, outW, outH)
}

export function convertRasterLayerToTilemap(
  doc: ProjectDocument,
  layerId: Id,
  tileConfig: TilemapLayerConfig = { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
): { document: ProjectDocument; newLayerId: Id } | null {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'raster') return null
  if (doc.rootLayerIds[0] === layerId) return null

  const parentId = layer.parentId
  const siblings = parentId === null ? doc.rootLayerIds : (doc.layers[parentId]?.children ?? [])
  const origIdx = Math.max(1, siblings.indexOf(layerId))

  const savedBuffers = doc.frames.map((frame) => findCel(doc, layerId, frame.id)?.buffer ?? null)

  let next = removeLayer(doc, layerId)
  next = addLayer(next, {
    name: layer.name,
    kind: 'tilemap',
    parentId,
    opacity: layer.opacity,
    blend: layer.blend,
    visible: layer.visible,
    locked: layer.locked,
    alphaLock: layer.alphaLock,
    colorTag: layer.colorTag ?? null,
    tilemapConfig: tileConfig,
  })

  const afterSiblings = parentId === null ? next.rootLayerIds : (next.layers[parentId]?.children ?? [])
  const newLayerId = afterSiblings[afterSiblings.length - 1]
  if (newLayerId === undefined) return null
  next = moveLayer(next, newLayerId, { parentId, index: Math.min(origIdx, Math.max(0, afterSiblings.length - 1)) })

  next.frames.forEach((frame, idx) => {
    const buf = savedBuffers[idx]
    const dst = findCel(next, newLayerId, frame.id)
    if (buf !== null && buf !== undefined && dst !== null) {
      next = setCelBuffer(next, dst.id, buf)
    }
  })
  const ensured = ensureTilesetForTilemapLayer(next, newLayerId)
  return ensured.document ? ensured : { document: next, newLayerId }
}

// ============================================================================
// P0-2 & P1-4 Persistent TilesetAsset, UInt16 TilemapContent, Dedupe, Clean Empty, Reorder & Placement Modes
// ============================================================================

function extractedTileToAssetTile(doc: ProjectDocument, tile: ExtractedTile, index: number): TilesetTile {
  const tw = Math.max(1, tile.tileWidth)
  const th = Math.max(1, tile.tileHeight)
  const buf = createEmptyPixelBuffer(doc.colorMode, tw, th, doc.colorMode === 'indexed8' ? doc.palette.id : undefined)
  const working = createWorkingFromImmutable(buf)
  for (let i = 0; i < tw * th; i += 1) {
    if (doc.colorMode === 'rgba8' && tile.rgbaData !== undefined) {
      const a = tile.rgbaData[i * 4 + 3] ?? 0
      if (a > 0) {
        writeRgbaPixel(working, i, {
          r: tile.rgbaData[i * 4] ?? 0,
          g: tile.rgbaData[i * 4 + 1] ?? 0,
          b: tile.rgbaData[i * 4 + 2] ?? 0,
          a,
        })
      }
    } else if (doc.colorMode === 'rgba8') {
      const idx = tile.indices[i] ?? 0
      if (idx !== 0) {
        const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
        writeRgbaPixel(working, i, { r: rgb.r, g: rgb.g, b: rgb.b, a: 255 })
      }
    } else {
      const idx = tile.indices[i] ?? 0
      if (idx !== 0) writeWorkingPixelValue(working, i, idx, doc.palette)
    }
  }
  return {
    id: tile.id || `tile-${index}`,
    buffer: commitWorkingBuffer(working),
  }
}

export function tilesetTileToExtractedTile(
  tile: TilesetTile,
  tileIndex: number,
  doc: ProjectDocument,
): ExtractedTile {
  const tw = tile.buffer.width
  const th = tile.buffer.height
  const vals = new Uint32Array(tw * th)
  const indices = new Uint8Array(tw * th)
  const rgbaData = new Uint8ClampedArray(tw * th * 4)
  const isRgba = tile.buffer.kind === 'rgba8'

  for (let i = 0; i < tw * th; i += 1) {
    if (isRgba) {
      const r = tile.buffer.data.byteAt(i * 4)
      const g = tile.buffer.data.byteAt(i * 4 + 1)
      const b = tile.buffer.data.byteAt(i * 4 + 2)
      const a = tile.buffer.data.byteAt(i * 4 + 3)
      rgbaData[i * 4] = r
      rgbaData[i * 4 + 1] = g
      rgbaData[i * 4 + 2] = b
      rgbaData[i * 4 + 3] = a
      vals[i] = a === 0 ? 0 : packRgbaU32(r, g, b, a)
      indices[i] = a === 0 ? 0 : nearestPaletteIndexForRgb(doc.palette, r, g, b)
    } else {
      const idx = tile.buffer.data.byteAt(i)
      vals[i] = idx
      indices[i] = idx
      if (idx !== 0) {
        const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
        rgbaData[i * 4] = rgb.r
        rgbaData[i * 4 + 1] = rgb.g
        rgbaData[i * 4 + 2] = rgb.b
        rgbaData[i * 4 + 3] = 255
      }
    }
  }

  return {
    id: tile.id,
    signature: computeTileSignature(vals),
    tileWidth: tw,
    tileHeight: th,
    indices,
    rgbaData,
    firstGridX: 0,
    firstGridY: 0,
    tileIndex,
  }
}

function isTilesetTileEmpty(tile: TilesetTile): boolean {
  if (tile.buffer.kind === 'rgba8') {
    for (let i = 3; i < tile.buffer.data.length; i += 4) {
      if (tile.buffer.data.byteAt(i) !== 0) return false
    }
    return true
  }
  for (let i = 0; i < tile.buffer.data.length; i += 1) {
    if (tile.buffer.data.byteAt(i) !== 0) return false
  }
  return true
}

function computeAssetTileSignature(tile: TilesetTile): string {
  const vals = new Uint32Array(tile.buffer.width * tile.buffer.height)
  if (tile.buffer.kind === 'rgba8') {
    for (let i = 0; i < vals.length; i += 1) {
      const a = tile.buffer.data.byteAt(i * 4 + 3)
      vals[i] =
        a === 0
          ? 0
          : packRgbaU32(
              tile.buffer.data.byteAt(i * 4),
              tile.buffer.data.byteAt(i * 4 + 1),
              tile.buffer.data.byteAt(i * 4 + 2),
              a,
            )
    }
  } else {
    for (let i = 0; i < vals.length; i += 1) {
      vals[i] = tile.buffer.data.byteAt(i)
    }
  }
  return computeTileSignature(vals)
}

export function ensureTilesetForTilemapLayer(
  doc: ProjectDocument,
  layerId: Id,
): { document: ProjectDocument; newLayerId: Id; tileset: TilesetAsset } {
  const layer = doc.layers[layerId]
  const cfg = layer?.tilemapConfig ?? { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false }
  const tw = Math.max(1, cfg.tileWidth)
  const th = Math.max(1, cfg.tileHeight)
  const cols = Math.max(1, Math.floor(doc.canvas.width / tw))
  const rows = Math.max(1, Math.floor(doc.canvas.height / th))

  let next = doc
  let tilesetId = layer?.tilesetId
  let existingTileset = tilesetId !== undefined ? next.tilesets?.[tilesetId] : undefined

  if (existingTileset === undefined || existingTileset.tileWidth !== tw || existingTileset.tileHeight !== th) {
    tilesetId = tilesetId ?? createId('tileset')
    const sigToIndex = new Map<string, number>()
    const tiles: TilesetTile[] = []

    for (const frame of next.frames) {
      const cel = findCel(next, layerId, frame.id)
      if (cel === null) continue
      const { working } = materializeCelForCanvasEdit(next, cel)
      const tileIndices = new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX)
      for (let gy = 0; gy < rows; gy += 1) {
        for (let gx = 0; gx < cols; gx += 1) {
          const vals = extractTileValuesAtGrid(working, next.canvas.width, next.canvas.height, gx, gy, tw, th)
          if (!vals.some((v) => v !== 0)) continue
          const sig = computeTileSignature(vals)
          let idx = sigToIndex.get(sig)
          if (idx === undefined) {
            idx = tiles.length
            sigToIndex.set(sig, idx)
            const indices = new Uint8Array(tw * th)
            const rgbaData = next.colorMode === 'rgba8' ? valuesToTileRgba(vals, true, next) : undefined
            for (let i = 0; i < vals.length; i += 1) {
              indices[i] = next.colorMode === 'rgba8' ? (vals[i] ? 1 : 0) : (vals[i]! & 0xff)
            }
            tiles.push(
              extractedTileToAssetTile(
                next,
                {
                  id: `tile-${idx}`,
                  signature: sig,
                  tileWidth: tw,
                  tileHeight: th,
                  indices,
                  ...(rgbaData !== undefined ? { rgbaData } : {}),
                  firstGridX: gx,
                  firstGridY: gy,
                },
                idx,
              ),
            )
          }
          tileIndices[gy * cols + gx] = idx
        }
      }
      next = setCelTilemapContent(next, cel.id, { cols, rows, tileIndices })
    }

    existingTileset = {
      id: tilesetId,
      name: `${layer?.name ?? 'Tileset'} Tiles`,
      tileWidth: tw,
      tileHeight: th,
      tiles,
    }
    next = setDocumentTileset(next, existingTileset)
    next = setLayerTilesetId(next, layerId, tilesetId)
  }

  return { document: next, newLayerId: layerId, tileset: existingTileset }
}

/**
 * P0-2: Deduplicates identical tiles on a tilemap layer across its TilesetAsset and cell pixels/tileIndices,
 * clearing redundant duplicate tiles while keeping canonical instances mapped across all cels.
 */
export function dedupeTilesetInDocument(
  doc: ProjectDocument,
  layerId: Id,
): { document: ProjectDocument; removedCount: number; uniqueCount: number } {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') {
    return { document: doc, removedCount: 0, uniqueCount: 0 }
  }
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  let next = ensured.document
  const tileset = ensured.tileset
  const cfg = layer.tilemapConfig ?? { tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight, wrapEdges: true, syncMatchingTiles: false }
  const tw = Math.max(1, cfg.tileWidth)
  const th = Math.max(1, cfg.tileHeight)
  const cols = Math.max(1, Math.floor(next.canvas.width / tw))
  const rows = Math.max(1, Math.floor(next.canvas.height / th))

  // Also scan cels in case manual painting introduced duplicate cells or un-indexed cells
  const canonicalTiles: TilesetTile[] = []
  const sigToNewIndex = new Map<string, number>()
  const oldIndexToNew = new Map<number, number>()

  tileset.tiles.forEach((tile, oldIdx) => {
    const sig = computeAssetTileSignature(tile)
    const existing = sigToNewIndex.get(sig)
    if (existing !== undefined) {
      oldIndexToNew.set(oldIdx, existing)
    } else {
      const nextIdx = canonicalTiles.length
      sigToNewIndex.set(sig, nextIdx)
      oldIndexToNew.set(oldIdx, nextIdx)
      canonicalTiles.push(tile)
    }
  })

  // Discover any painted cells not yet indexed in tileset
  const seenSignaturesOnCanvas = new Set<string>()
  let removedFromCanvas = 0
  for (const frame of next.frames) {
    const cel = findCel(next, layerId, frame.id)
    if (cel === null) continue
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(next, cel)
    const prevContent = cel.tilemapContent
    const nextIndices = new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX)
    let celChanged = false

    for (let gy = 0; gy < rows; gy += 1) {
      for (let gx = 0; gx < cols; gx += 1) {
        const cellIdx = gy * cols + gx
        const prevTileId = prevContent?.tileIndices[cellIdx]
        if (prevTileId !== undefined && prevTileId !== UNASSIGNED_TILE_INDEX) {
          const mapped = oldIndexToNew.get(prevTileId) ?? UNASSIGNED_TILE_INDEX
          nextIndices[cellIdx] = mapped
          if (mapped !== prevTileId) celChanged = true
        }
        const vals = extractTileValuesAtGrid(working, next.canvas.width, next.canvas.height, gx, gy, tw, th)
        if (!vals.some((v) => v !== 0)) continue
        const sig = computeTileSignature(vals)
        if (!sigToNewIndex.has(sig)) {
          const idx = canonicalTiles.length
          sigToNewIndex.set(sig, idx)
          const indices = new Uint8Array(tw * th)
          const rgbaData = next.colorMode === 'rgba8' ? valuesToTileRgba(vals, true, next) : undefined
          for (let i = 0; i < vals.length; i += 1) {
            indices[i] = next.colorMode === 'rgba8' ? (vals[i] ? 1 : 0) : (vals[i]! & 0xff)
          }
          canonicalTiles.push(
            extractedTileToAssetTile(
              next,
              {
                id: `tile-${idx}`,
                signature: sig,
                tileWidth: tw,
                tileHeight: th,
                indices,
                ...(rgbaData !== undefined ? { rgbaData } : {}),
                firstGridX: gx,
                firstGridY: gy,
              },
              idx,
            ),
          )
          nextIndices[cellIdx] = idx
          seenSignaturesOnCanvas.add(sig)
        } else {
          const mappedIdx = sigToNewIndex.get(sig)!
          nextIndices[cellIdx] = mappedIdx
          if (seenSignaturesOnCanvas.has(sig)) {
            removedFromCanvas += 1
          } else {
            seenSignaturesOnCanvas.add(sig)
          }
        }
      }
    }

    if (celChanged || cel.tilemapContent === undefined) {
      next = setCelTilemapContent(next, cel.id, { cols, rows, tileIndices: nextIndices })
      next = syncLinkedCelBuffer(next, cel.id, commitWorkingBuffer(working), {
        offCanvasPixels: preservedOffCanvas,
      })
    } else if (nextIndices.some((v, idx) => v !== cel.tilemapContent!.tileIndices[idx])) {
      next = setCelTilemapContent(next, cel.id, { cols, rows, tileIndices: nextIndices })
    }
  }

  const removedInTileset = Math.max(0, tileset.tiles.length - canonicalTiles.length)
  next = setDocumentTileset(next, {
    ...tileset,
    tiles: canonicalTiles,
  })
  return {
    document: next,
    removedCount: Math.max(removedInTileset, removedFromCanvas),
    uniqueCount: canonicalTiles.length,
  }
}

/**
 * P0-2: Removes empty (all-zero / all-transparent) tiles from the TilesetAsset and sets any cel
 * cells pointing to empty tiles to UNASSIGNED_TILE_INDEX (0xffff).
 */
export function cleanEmptyTilesInDocument(
  doc: ProjectDocument,
  layerId: Id,
): { document: ProjectDocument; removedCount: number } {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') {
    return { document: doc, removedCount: 0 }
  }
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  let next = ensured.document
  const tileset = ensured.tileset

  const keptTiles: TilesetTile[] = []
  const oldToNew = new Map<number, number>()
  let removedCount = 0

  tileset.tiles.forEach((tile, oldIdx) => {
    if (isTilesetTileEmpty(tile)) {
      oldToNew.set(oldIdx, UNASSIGNED_TILE_INDEX)
      removedCount += 1
    } else {
      const nextIdx = keptTiles.length
      oldToNew.set(oldIdx, nextIdx)
      keptTiles.push(tile)
    }
  })

  for (const frame of next.frames) {
    const cel = findCel(next, layerId, frame.id)
    if (cel === null) continue
    const cfg = layer.tilemapConfig ?? { tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight, wrapEdges: true, syncMatchingTiles: false }
    const tw = Math.max(1, cfg.tileWidth)
    const th = Math.max(1, cfg.tileHeight)
    const cols = Math.max(1, Math.floor(next.canvas.width / tw))
    const rows = Math.max(1, Math.floor(next.canvas.height / th))
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(next, cel)
    let bufferChanged = false

    const nextIndices = (cel.tilemapContent?.tileIndices ?? new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX)).map(
      (oldIdx, cellIdx) => {
        const gx = cellIdx % cols
        const gy = Math.floor(cellIdx / cols)
        const vals = extractTileValuesAtGrid(working, next.canvas.width, next.canvas.height, gx, gy, tw, th)
        const cellHasPixels = vals.some((v) => v !== 0)
        if (!cellHasPixels) {
          return UNASSIGNED_TILE_INDEX
        }
        if (oldIdx === UNASSIGNED_TILE_INDEX) return UNASSIGNED_TILE_INDEX
        const mapped = oldToNew.get(oldIdx) ?? UNASSIGNED_TILE_INDEX
        if (mapped === UNASSIGNED_TILE_INDEX) {
          if (eraseTileInWorking(working, next, gx, gy, tw, th)) bufferChanged = true
        }
        return mapped
      },
    )

    if (bufferChanged) {
      next = syncLinkedCelBuffer(next, cel.id, commitWorkingBuffer(working), {
        offCanvasPixels: preservedOffCanvas,
      })
    }
    next = setCelTilemapContent(next, cel.id, { cols, rows, tileIndices: nextIndices })
  }

  next = setDocumentTileset(next, {
    ...tileset,
    tiles: keptTiles,
  })
  return { document: next, removedCount }
}

/** Reorder a tile inside a TilesetAsset and remap all referencing TilemapContent cel grids. */
export function reorderTileInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  fromIndex: number,
  toIndex: number,
): ProjectDocument {
  const tileset = doc.tilesets?.[tilesetId]
  if (tileset === undefined) return doc
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= tileset.tiles.length ||
    toIndex >= tileset.tiles.length ||
    fromIndex === toIndex
  ) {
    return doc
  }

  const nextTiles = [...tileset.tiles]
  const [moved] = nextTiles.splice(fromIndex, 1)
  if (moved === undefined) return doc
  nextTiles.splice(toIndex, 0, moved)

  const idToNewIdx = new Map<string, number>()
  nextTiles.forEach((t, idx) => idToNewIdx.set(t.id, idx))
  const oldToNew = new Map<number, number>()
  tileset.tiles.forEach((t, oldIdx) => {
    oldToNew.set(oldIdx, idToNewIdx.get(t.id) ?? oldIdx)
  })

  let next = setDocumentTileset(doc, { ...tileset, tiles: nextTiles })
  for (const layer of Object.values(next.layers)) {
    if (layer.kind !== 'tilemap' || layer.tilesetId !== tilesetId) continue
    for (const frame of next.frames) {
      const cel = findCel(next, layer.id, frame.id)
      if (cel?.tilemapContent === undefined) continue
      const mapped = cel.tilemapContent.tileIndices.map((idx) =>
        idx === UNASSIGNED_TILE_INDEX ? idx : (oldToNew.get(idx) ?? idx),
      )
      next = setCelTilemapContent(next, cel.id, {
        ...cel.tilemapContent,
        tileIndices: mapped,
      })
    }
  }
  return next
}

export function selectTileForPlacement(
  selectedTileIndices: readonly number[],
  mode: TilePlacementMode,
  stepIndex: number,
  gridX = 0,
  gridY = 0,
): number | null {
  if (selectedTileIndices.length === 0) return null
  if (mode === 'single' || selectedTileIndices.length === 1) {
    return selectedTileIndices[0] ?? null
  }
  if (mode === 'order') {
    const idx = ((stepIndex % selectedTileIndices.length) + selectedTileIndices.length) % selectedTileIndices.length
    return selectedTileIndices[idx] ?? null
  }
  // Deterministic hash PRNG for 'random' placement mode
  let h = (Math.imul(gridX + 1, 73856093) ^ Math.imul(gridY + 1, 19349663) ^ Math.imul(stepIndex + 1, 83492791)) >>> 0
  h = Math.imul(h ^ (h >>> 15), h | 1)
  h ^= h + Math.imul(h ^ (h >>> 7), h | 61)
  const pick = ((h ^ (h >>> 14)) >>> 0) % selectedTileIndices.length
  return selectedTileIndices[pick] ?? null
}

/** Helper used when updating tilemap dimensions via UI tile-size controls. */
export function updateTilemapGridDimensions(
  doc: ProjectDocument,
  layerId: Id,
  tileWidth: number,
  tileHeight: number,
): ProjectDocument {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') return doc
  const prevCfg = layer.tilemapConfig ?? { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false }
  const tw = Math.max(1, Math.min(256, Math.round(tileWidth)))
  const th = Math.max(1, Math.min(256, Math.round(tileHeight)))
  const updated = setLayerMetadata(doc, layerId, {
    tilemapConfig: { ...prevCfg, tileWidth: tw, tileHeight: th },
  })
  return ensureTilesetForTilemapLayer(updated, layerId).document
}

export { UNASSIGNED_TILE_INDEX, type TilemapContent, type TilesetAsset, type TilesetTile }
