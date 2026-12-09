import {
  addLayer,
  createEmptyPixelBuffer,
  createIdFactory,
  createPixelBufferFromBytes,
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
  type PixelBuffer,
  type ProjectDocument,
  type TilemapContent,
  type TilemapLayerConfig,
  type TilesetArrangement,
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

const createId = createIdFactory('pxlb')

function uint8ToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return ''
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToUint8(base64: string): Uint8Array {
  if (!base64) return new Uint8Array(0)
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}
import { scaleRgbaNearest } from './export'
import {
  decodePngRgbaBytes,
  decodeTaggedJsonBytes,
  decodeZipArchive,
  encodeRgbaPngBytes,
  encodeTaggedJsonBytes,
  encodeZipArchive,
  type ZipArchiveEntry,
} from './formats'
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

export function extractExtractedTileAtGrid(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
  gridX: number,
  gridY: number,
  tileWidth: number,
  tileHeight: number,
  doc?: ProjectDocument,
): ExtractedTile {
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const vals = extractTileValuesAtGrid(working, docWidth, docHeight, gridX, gridY, tw, th)
  const isRgba = working.kind === 'rgba8'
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
  return {
    id: `tile-${gridX}-${gridY}`,
    signature: computeTileSignature(vals),
    tileWidth: tw,
    tileHeight: th,
    indices,
    ...(rgbaData !== undefined ? { rgbaData } : {}),
    firstGridX: gridX,
    firstGridY: gridY,
  }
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

export interface TileFloodPlacementCell {
  readonly gx: number
  readonly gy: number
  readonly tileIndex?: number
}

export function floodFillTileGridWithPlacement(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  startGridX: number,
  startGridY: number,
  tileWidth: number,
  tileHeight: number,
  tiles: readonly Pick<ExtractedTile, 'indices' | 'rgbaData' | 'tileIndex'>[],
  mode: TilePlacementMode,
  startStepIndex = 0,
): { changed: boolean; stepsUsed: number; placedCells: TileFloodPlacementCell[] } {
  if (tiles.length === 0) return { changed: false, stepsUsed: 0, placedCells: [] }
  const { width, height } = doc.canvas
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const cols = Math.floor(width / tw)
  const rows = Math.floor(height / th)
  if (startGridX < 0 || startGridY < 0 || startGridX >= cols || startGridY >= rows) {
    return { changed: false, stepsUsed: 0, placedCells: [] }
  }

  const effectiveTiles = mode === 'single' || tiles.length === 1 ? [tiles[0]!] : tiles
  const targetSig = computeTileSignature(
    extractTileValuesAtGrid(working, width, height, startGridX, startGridY, tw, th),
  )

  const candidateSigs = effectiveTiles.map((candidate) =>
    working.kind === 'rgba8' && candidate.rgbaData !== undefined
      ? computeTileSignature(
          new Uint32Array(
            Array.from({ length: tw * th }, (_, i) => {
              const a = candidate.rgbaData![i * 4 + 3] ?? 0
              return a === 0
                ? 0
                : packRgbaU32(
                    candidate.rgbaData![i * 4] ?? 0,
                    candidate.rgbaData![i * 4 + 1] ?? 0,
                    candidate.rgbaData![i * 4 + 2] ?? 0,
                    a,
                  )
            }),
          ),
        )
      : computeTileSignature(candidate.indices),
  )

  if (candidateSigs.every((sig) => sig === targetSig)) {
    return { changed: false, stepsUsed: 0, placedCells: [] }
  }

  const visited = new Uint8Array(cols * rows)
  const queue: Array<readonly [number, number]> = [[startGridX, startGridY]]
  visited[startGridY * cols + startGridX] = 1
  const candidateIndices = effectiveTiles.map((_, idx) => idx)
  const placedCells: TileFloodPlacementCell[] = []
  let stepsUsed = 0
  let changed = false

  for (let head = 0; head < queue.length; head += 1) {
    const [gx, gy] = queue[head]!
    const sig = computeTileSignature(extractTileValuesAtGrid(working, width, height, gx, gy, tw, th))
    if (sig !== targetSig) continue

    const pickedIdx = selectTileForPlacement(
      candidateIndices,
      mode,
      startStepIndex + stepsUsed,
      gx,
      gy,
    )
    const chosen = pickedIdx !== null ? effectiveTiles[pickedIdx] : effectiveTiles[0]
    stepsUsed += 1
    if (chosen !== undefined) {
      if (stampTileIntoWorking(working, doc, gx, gy, tw, th, chosen.indices, chosen.rgbaData)) {
        changed = true
      }
      placedCells.push({
        gx,
        gy,
        ...(chosen.tileIndex !== undefined ? { tileIndex: chosen.tileIndex } : {}),
      })
    }

    const neighbors: Array<readonly [number, number]> = [
      [gx - 1, gy],
      [gx + 1, gy],
      [gx, gy - 1],
      [gx, gy + 1],
    ]
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
      const nKey = ny * cols + nx
      if (visited[nKey] === 1) continue
      const nSig = computeTileSignature(extractTileValuesAtGrid(working, width, height, nx, ny, tw, th))
      if (nSig !== targetSig) continue
      visited[nKey] = 1
      queue.push([nx, ny])
    }
  }

  return { changed, stepsUsed, placedCells }
}

export type TilesetExportFormat = 'pxts' | 'png'

export interface TilesetExportOptions {
  readonly format: TilesetExportFormat
  readonly individualPngs: boolean
  readonly scale: number
  readonly borderPadding: number
  readonly innerPadding: number
  readonly indicesStartAtZero?: boolean
}

export const DEFAULT_TILESET_EXPORT_OPTIONS: TilesetExportOptions = {
  format: 'png',
  individualPngs: false,
  scale: 1,
  borderPadding: 0,
  innerPadding: 0,
}

export function clampTilesetExportScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1
  return Math.max(1, Math.min(16, Math.round(scale)))
}

export function clampTilesetExportPadding(padding: number): number {
  if (!Number.isFinite(padding)) return 0
  return Math.max(0, Math.min(64, Math.round(padding)))
}

function extractedTileToRgbaBuffer(tile: ExtractedTile, doc: ProjectDocument): Uint8ClampedArray {
  const tw = Math.max(1, tile.tileWidth)
  const th = Math.max(1, tile.tileHeight)
  const rgba = new Uint8ClampedArray(tw * th * 4)
  for (let i = 0; i < tw * th; i += 1) {
    if (tile.rgbaData !== undefined) {
      const a = tile.rgbaData[i * 4 + 3] ?? 0
      if (a === 0) continue
      rgba[i * 4] = tile.rgbaData[i * 4] ?? 0
      rgba[i * 4 + 1] = tile.rgbaData[i * 4 + 1] ?? 0
      rgba[i * 4 + 2] = tile.rgbaData[i * 4 + 2] ?? 0
      rgba[i * 4 + 3] = a
    } else {
      const palIdx = tile.indices[i] ?? 0
      if (palIdx === 0) continue
      const rgb = hexToRgb(doc.palette.colors[palIdx] ?? '#000000')
      rgba[i * 4] = rgb.r
      rgba[i * 4 + 1] = rgb.g
      rgba[i * 4 + 2] = rgb.b
      rgba[i * 4 + 3] = 255
    }
  }
  return rgba
}

export function computeTilesetSheetDimensions(
  tiles: readonly ExtractedTile[],
  columns = 8,
  gridCells?: readonly TilesetGridCell[],
  options?: Pick<Partial<TilesetExportOptions>, 'scale' | 'borderPadding' | 'innerPadding'>,
): {
  readonly width: number
  readonly height: number
  readonly columns: number
  readonly rows: number
  readonly tileCount: number
  readonly tileWidth: number
  readonly tileHeight: number
} {
  const activeTiles =
    gridCells !== undefined
      ? gridCells.filter((c): c is Extract<TilesetGridCell, { kind: 'tile' }> => c.kind === 'tile').map((c) => c.tile)
      : tiles
  if (activeTiles.length === 0) {
    return { width: 1, height: 1, columns: 1, rows: 1, tileCount: 0, tileWidth: 8, tileHeight: 8 }
  }
  const tw = activeTiles[0]!.tileWidth
  const th = activeTiles[0]!.tileHeight
  const totalSlots = gridCells !== undefined ? gridCells.length : tiles.length
  const cols =
    gridCells !== undefined
      ? clampTilesPerRow(columns)
      : Math.max(1, Math.min(totalSlots, clampTilesPerRow(columns)))
  const rows = Math.max(1, Math.ceil(totalSlots / cols))
  const padOut = clampTilesetExportPadding(options?.borderPadding ?? 0)
  const padIn = clampTilesetExportPadding(options?.innerPadding ?? 0)
  const scale = clampTilesetExportScale(options?.scale ?? 1)
  const baseW = Math.max(1, padOut * 2 + cols * tw + Math.max(0, cols - 1) * padIn)
  const baseH = Math.max(1, padOut * 2 + rows * th + Math.max(0, rows - 1) * padIn)
  return {
    width: baseW * scale,
    height: baseH * scale,
    columns: cols,
    rows,
    tileCount: activeTiles.length,
    tileWidth: tw,
    tileHeight: th,
  }
}

export function composeTilesetSheetRgba(
  tiles: readonly ExtractedTile[],
  doc: ProjectDocument,
  columns = 8,
  gridCells?: readonly TilesetGridCell[],
  options?: Pick<Partial<TilesetExportOptions>, 'scale' | 'borderPadding' | 'innerPadding'>,
): { readonly pixels: Uint8ClampedArray; readonly width: number; readonly height: number } {
  const activeTiles =
    gridCells !== undefined
      ? gridCells.filter((c): c is Extract<TilesetGridCell, { kind: 'tile' }> => c.kind === 'tile').map((c) => c.tile)
      : tiles
  if (activeTiles.length === 0) {
    return { pixels: new Uint8ClampedArray(4), width: 1, height: 1 }
  }
  const tw = activeTiles[0]!.tileWidth
  const th = activeTiles[0]!.tileHeight
  const totalSlots = gridCells !== undefined ? gridCells.length : tiles.length
  const cols =
    gridCells !== undefined
      ? clampTilesPerRow(columns)
      : Math.max(1, Math.min(totalSlots, clampTilesPerRow(columns)))
  const rows = Math.max(1, Math.ceil(totalSlots / cols))
  const padOut = clampTilesetExportPadding(options?.borderPadding ?? 0)
  const padIn = clampTilesetExportPadding(options?.innerPadding ?? 0)
  const scale = clampTilesetExportScale(options?.scale ?? 1)
  const baseW = Math.max(1, padOut * 2 + cols * tw + Math.max(0, cols - 1) * padIn)
  const baseH = Math.max(1, padOut * 2 + rows * th + Math.max(0, rows - 1) * padIn)
  const rgba = new Uint8ClampedArray(baseW * baseH * 4)

  const paintTileAt = (tile: ExtractedTile, slotIdx: number) => {
    const gx = slotIdx % cols
    const gy = Math.floor(slotIdx / cols)
    const ox = padOut + gx * (tw + padIn)
    const oy = padOut + gy * (th + padIn)
    for (let y = 0; y < th; y += 1) {
      for (let x = 0; x < tw; x += 1) {
        const cellOff = y * tw + x
        const outOff = ((oy + y) * baseW + (ox + x)) * 4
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
  }

  if (gridCells !== undefined) {
    gridCells.forEach((cell, slotIdx) => {
      if (cell.kind === 'tile') {
        paintTileAt(cell.tile, slotIdx)
      }
    })
  } else {
    tiles.forEach((tile, idx) => {
      paintTileAt(tile, idx)
    })
  }

  return scaleRgbaNearest(rgba, baseW, baseH, scale)
}

export async function exportTilesetPngBlob(
  tiles: readonly ExtractedTile[],
  doc: ProjectDocument,
  columns = 8,
  gridCells?: readonly TilesetGridCell[],
  options?: Pick<Partial<TilesetExportOptions>, 'scale' | 'borderPadding' | 'innerPadding'>,
): Promise<Blob> {
  const composed = composeTilesetSheetRgba(tiles, doc, columns, gridCells, options)
  const bytes = encodeRgbaPngBytes(composed.pixels, composed.width, composed.height)
  return new Blob([new Uint8Array(bytes)], { type: 'image/png' })
}

export function buildIndividualTilePngEntries(
  tiles: readonly ExtractedTile[],
  doc: ProjectDocument,
  options?: Pick<Partial<TilesetExportOptions>, 'scale' | 'indicesStartAtZero'>,
): ZipArchiveEntry[] {
  const scale = clampTilesetExportScale(options?.scale ?? 1)
  const startAtZero = Boolean(options?.indicesStartAtZero)
  return tiles.map((tile, idx) => {
    const rawRgba = extractedTileToRgbaBuffer(tile, doc)
    const scaled = scaleRgbaNearest(rawRgba, tile.tileWidth, tile.tileHeight, scale)
    const pngBytes = encodeRgbaPngBytes(scaled.pixels, scaled.width, scaled.height)
    const displayNum = startAtZero ? idx : idx + 1
    return {
      name: `tile-${String(displayNum).padStart(3, '0')}.png`,
      data: pngBytes,
    }
  })
}

export function exportTilesetIndividualPngsZipBlob(
  tiles: readonly ExtractedTile[],
  doc: ProjectDocument,
  options?: Pick<Partial<TilesetExportOptions>, 'scale' | 'indicesStartAtZero'>,
): Blob {
  const entries = buildIndividualTilePngEntries(tiles, doc, options)
  const zipBytes = encodeZipArchive(entries)
  return new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' })
}

export interface PxtsSerializedTile {
  readonly id: number
  readonly pixelsBase64: string
  readonly rgbaBase64: string
  readonly signature?: string
}

export interface PxtsTilesetPayload {
  readonly version: 1
  readonly id: string
  readonly name: string
  readonly tileWidth: number
  readonly tileHeight: number
  readonly tilesPerRow: number
  readonly arrangement: TilesetArrangement
  readonly layoutSlots?: readonly (number | null)[]
  readonly gridColor?: string
  readonly colorMode: ProjectDocument['colorMode']
  readonly paletteColors: readonly string[]
  readonly tiles: readonly PxtsSerializedTile[]
}

export function encodeTilesetPxtsBytes(doc: ProjectDocument, layerId: Id): Uint8Array {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') {
    throw new Error('Selected layer is not a tilemap layer')
  }
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const workingDoc = ensured.document
  const ts = ensured.tileset
  const tiles: PxtsSerializedTile[] = ts.tiles.map((tile, idx) => {
    const extracted = tilesetTileToExtractedTile(tile, idx, workingDoc, ts.tileWidth, ts.tileHeight)
    const rgba = extracted.rgbaData ?? extractedTileToRgbaBuffer(extracted, workingDoc)
    return {
      id: tile.id,
      pixelsBase64: tile.pixels,
      rgbaBase64: uint8ToBase64(new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)),
      ...(tile.signature !== undefined ? { signature: tile.signature } : {}),
    }
  })

  const payload: PxtsTilesetPayload = {
    version: 1,
    id: ts.id,
    name: sanitizeTilesetName(ts.name, `${layer.name} Tiles`),
    tileWidth: ts.tileWidth,
    tileHeight: ts.tileHeight,
    tilesPerRow: clampTilesPerRow(ts.tilesPerRow ?? DEFAULT_TILESET_COLUMNS),
    arrangement: ts.arrangement ?? 'packed',
    ...(ts.layoutSlots !== undefined ? { layoutSlots: [...ts.layoutSlots] } : {}),
    ...(ts.gridColor !== undefined ? { gridColor: ts.gridColor } : {}),
    colorMode: workingDoc.colorMode,
    paletteColors: [...workingDoc.palette.colors],
    tiles,
  }
  return encodeTaggedJsonBytes('PXTS', payload)
}

export function decodeTilesetPxtsBytes(bytes: Uint8Array): PxtsTilesetPayload {
  const parsed = decodeTaggedJsonBytes(bytes, 'PXTS') as Partial<PxtsTilesetPayload> | null
  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    typeof parsed.tileWidth !== 'number' ||
    typeof parsed.tileHeight !== 'number' ||
    !Array.isArray(parsed.tiles)
  ) {
    throw new Error('Invalid .pxts tileset file')
  }

  const tileWidth = Math.max(1, Math.min(64, Math.round(parsed.tileWidth)))
  const tileHeight = Math.max(1, Math.min(64, Math.round(parsed.tileHeight)))
  const arrangement: TilesetArrangement = parsed.arrangement === 'anywhere' ? 'anywhere' : 'packed'
  const paletteColors = Array.isArray(parsed.paletteColors)
    ? parsed.paletteColors.filter((c): c is string => typeof c === 'string')
    : []
  const tiles: PxtsSerializedTile[] = parsed.tiles
    .filter((t): t is PxtsSerializedTile => Boolean(t && typeof t === 'object'))
    .map((t, idx) => ({
      id: typeof t.id === 'number' && Number.isFinite(t.id) ? t.id : idx,
      pixelsBase64: typeof t.pixelsBase64 === 'string' ? t.pixelsBase64 : '',
      rgbaBase64: typeof t.rgbaBase64 === 'string' ? t.rgbaBase64 : '',
      ...(typeof t.signature === 'string' ? { signature: t.signature } : {}),
    }))

  return {
    version: 1,
    id: typeof parsed.id === 'string' && parsed.id.length > 0 ? parsed.id : createId('tileset'),
    name: sanitizeTilesetName(typeof parsed.name === 'string' ? parsed.name : 'Tileset'),
    tileWidth,
    tileHeight,
    tilesPerRow: clampTilesPerRow(parsed.tilesPerRow ?? DEFAULT_TILESET_COLUMNS),
    arrangement,
    ...(Array.isArray(parsed.layoutSlots)
      ? {
          layoutSlots: parsed.layoutSlots.map((slot) =>
            typeof slot === 'number' && Number.isFinite(slot) ? slot : null,
          ),
        }
      : {}),
    ...(typeof parsed.gridColor === 'string' ? { gridColor: parsed.gridColor } : {}),
    colorMode: parsed.colorMode === 'indexed8' ? 'indexed8' : 'rgba8',
    paletteColors,
    tiles,
  }
}

export function exportTilesetPxtsBlob(doc: ProjectDocument, layerId: Id): Blob {
  const bytes = encodeTilesetPxtsBytes(doc, layerId)
  return new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' })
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
  const buf: PixelBuffer =
    doc.colorMode === 'indexed8'
      ? createEmptyPixelBuffer('indexed8', tw, th, doc.palette.id)
      : createEmptyPixelBuffer('rgba8', tw, th)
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
  const committed = commitWorkingBuffer(working)
  return {
    id: index,
    pixels: uint8ToBase64(committed.data.toUint8Array()),
    signature: tile.signature,
  }
}

export function decodeTilesetTileBuffer(
  doc: ProjectDocument,
  tile: TilesetTile,
  tileWidth: number,
  tileHeight: number,
): PixelBuffer {
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const pixelCount = tw * th
  let bytes: Uint8Array = new Uint8Array(0)
  try {
    bytes = base64ToUint8(tile.pixels)
  } catch {
    bytes = new Uint8Array(0)
  }

  if (doc.colorMode === 'rgba8') {
    if (bytes.length === pixelCount * 4) {
      return createPixelBufferFromBytes('rgba8', tw, th, bytes)
    }
    if (bytes.length === pixelCount) {
      const rgba = new Uint8Array(pixelCount * 4)
      for (let i = 0; i < pixelCount; i += 1) {
        const idx = bytes[i] ?? 0
        if (idx === 0) continue
        const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
        rgba[i * 4] = rgb.r
        rgba[i * 4 + 1] = rgb.g
        rgba[i * 4 + 2] = rgb.b
        rgba[i * 4 + 3] = 255
      }
      return createPixelBufferFromBytes('rgba8', tw, th, rgba)
    }
    return createEmptyPixelBuffer('rgba8', tw, th)
  }

  if (bytes.length === pixelCount) {
    const maxIdx = Math.max(0, doc.palette.colors.length - 1)
    const clamped = new Uint8Array(pixelCount)
    for (let i = 0; i < pixelCount; i += 1) {
      clamped[i] = Math.min(maxIdx, bytes[i] ?? 0)
    }
    return createPixelBufferFromBytes('indexed8', tw, th, doc.palette.id, clamped)
  }
  if (bytes.length === pixelCount * 4) {
    const idxBytes = new Uint8Array(pixelCount)
    for (let i = 0; i < pixelCount; i += 1) {
      const a = bytes[i * 4 + 3] ?? 0
      if (a < 128) continue
      idxBytes[i] = nearestPaletteIndexForRgb(
        doc.palette,
        bytes[i * 4] ?? 0,
        bytes[i * 4 + 1] ?? 0,
        bytes[i * 4 + 2] ?? 0,
      )
    }
    return createPixelBufferFromBytes('indexed8', tw, th, doc.palette.id, idxBytes)
  }
  return createEmptyPixelBuffer('indexed8', tw, th, doc.palette.id)
}

export function tilesetTileToExtractedTile(
  tile: TilesetTile,
  tileIndex: number,
  doc: ProjectDocument,
  tileWidth?: number,
  tileHeight?: number,
): ExtractedTile {
  const fallbackLayer = Object.values(doc.layers).find((l) => l.kind === 'tilemap')
  const tw = Math.max(1, tileWidth ?? fallbackLayer?.tilemapConfig?.tileWidth ?? 8)
  const th = Math.max(1, tileHeight ?? fallbackLayer?.tilemapConfig?.tileHeight ?? 8)
  const buf = decodeTilesetTileBuffer(doc, tile, tw, th)
  const vals = new Uint32Array(tw * th)
  const indices = new Uint8Array(tw * th)
  const rgbaData = new Uint8ClampedArray(tw * th * 4)
  const isRgba = buf.kind === 'rgba8'

  for (let i = 0; i < tw * th; i += 1) {
    if (isRgba) {
      const r = buf.data.byteAt(i * 4)
      const g = buf.data.byteAt(i * 4 + 1)
      const b = buf.data.byteAt(i * 4 + 2)
      const a = buf.data.byteAt(i * 4 + 3)
      rgbaData[i * 4] = r
      rgbaData[i * 4 + 1] = g
      rgbaData[i * 4 + 2] = b
      rgbaData[i * 4 + 3] = a
      vals[i] = a === 0 ? 0 : packRgbaU32(r, g, b, a)
      indices[i] = a === 0 ? 0 : nearestPaletteIndexForRgb(doc.palette, r, g, b)
    } else {
      const idx = buf.data.byteAt(i)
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
    id: `tile-${tile.id}`,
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

function isTilesetTileEmpty(
  tile: TilesetTile,
  doc: ProjectDocument,
  tw: number,
  th: number,
): boolean {
  const buf = decodeTilesetTileBuffer(doc, tile, tw, th)
  if (buf.kind === 'rgba8') {
    for (let i = 3; i < buf.data.length; i += 4) {
      if (buf.data.byteAt(i) !== 0) return false
    }
    return true
  }
  for (let i = 0; i < buf.data.length; i += 1) {
    if (buf.data.byteAt(i) !== 0) return false
  }
  return true
}

function computeAssetTileSignature(
  tile: TilesetTile,
  doc: ProjectDocument,
  tw: number,
  th: number,
): string {
  const buf = decodeTilesetTileBuffer(doc, tile, tw, th)
  const vals = new Uint32Array(buf.width * buf.height)
  if (buf.kind === 'rgba8') {
    for (let i = 0; i < vals.length; i += 1) {
      const a = buf.data.byteAt(i * 4 + 3)
      vals[i] =
        a === 0
          ? 0
          : packRgbaU32(
              buf.data.byteAt(i * 4),
              buf.data.byteAt(i * 4 + 1),
              buf.data.byteAt(i * 4 + 2),
              a,
            )
    }
  } else {
    for (let i = 0; i < vals.length; i += 1) {
      vals[i] = buf.data.byteAt(i)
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
      next = setCelTilemapContent(next, cel.id, {
        tileWidth: tw,
        tileHeight: th,
        columns: cols,
        rows,
        tileIndices,
      })
    }

    existingTileset = {
      id: tilesetId,
      name: existingTileset?.name ?? `${layer?.name ?? 'Tileset'} Tiles`,
      tileWidth: tw,
      tileHeight: th,
      tiles,
      ...(existingTileset?.tilesPerRow !== undefined ? { tilesPerRow: existingTileset.tilesPerRow } : {}),
      ...(existingTileset?.arrangement !== undefined ? { arrangement: existingTileset.arrangement } : {}),
      ...(existingTileset?.gridColor !== undefined ? { gridColor: existingTileset.gridColor } : {}),
    }
    next = setDocumentTileset(next, existingTileset)
    next = setLayerTilesetId(next, layerId, tilesetId)
  }

  return { document: next, newLayerId: layerId, tileset: existingTileset! }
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

  let nextTileId = tileset.tiles.reduce((m, t) => Math.max(m, t.id), -1) + 1
  tileset.tiles.forEach((tile, oldIdx) => {
    const sig = computeAssetTileSignature(tile, next, tw, th)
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
              nextTileId++,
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
      next = setCelTilemapContent(next, cel.id, {
        tileWidth: tw,
        tileHeight: th,
        columns: cols,
        rows,
        tileIndices: nextIndices,
      })
      next = syncLinkedCelBuffer(next, cel.id, commitWorkingBuffer(working), {
        offCanvasPixels: preservedOffCanvas,
      })
    } else if (nextIndices.some((v, idx) => v !== cel.tilemapContent!.tileIndices[idx])) {
      next = setCelTilemapContent(next, cel.id, {
        tileWidth: tw,
        tileHeight: th,
        columns: cols,
        rows,
        tileIndices: nextIndices,
      })
    }
  }

  const removedInTileset = Math.max(0, tileset.tiles.length - canonicalTiles.length)
  const nextSlots =
    tileset.arrangement === 'anywhere' || tileset.layoutSlots !== undefined
      ? syncTilesetLayoutSlots(canonicalTiles, tileset.layoutSlots)
      : undefined
  next = setDocumentTileset(next, {
    ...tileset,
    tiles: canonicalTiles,
    ...(nextSlots !== undefined ? { layoutSlots: nextSlots } : {}),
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

  const cfgBase = layer.tilemapConfig ?? { tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight, wrapEdges: true, syncMatchingTiles: false }
  const twBase = Math.max(1, cfgBase.tileWidth)
  const thBase = Math.max(1, cfgBase.tileHeight)

  tileset.tiles.forEach((tile, oldIdx) => {
    if (isTilesetTileEmpty(tile, next, twBase, thBase)) {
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
    next = setCelTilemapContent(next, cel.id, {
      tileWidth: tw,
      tileHeight: th,
      columns: cols,
      rows,
      tileIndices: nextIndices,
    })
  }

  const nextCleanedSlots =
    tileset.arrangement === 'anywhere' || tileset.layoutSlots !== undefined
      ? syncTilesetLayoutSlots(keptTiles, tileset.layoutSlots)
      : undefined
  next = setDocumentTileset(next, {
    ...tileset,
    tiles: keptTiles,
    ...(nextCleanedSlots !== undefined ? { layoutSlots: nextCleanedSlots } : {}),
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

  const idToNewIdx = new Map<number, number>()
  nextTiles.forEach((t, idx) => idToNewIdx.set(t.id, idx))
  const oldToNew = new Map<number, number>()
  tileset.tiles.forEach((t, oldIdx) => {
    oldToNew.set(oldIdx, idToNewIdx.get(t.id) ?? oldIdx)
  })

  let nextLayoutSlots = tileset.layoutSlots ? [...tileset.layoutSlots] : undefined
  if (nextLayoutSlots !== undefined) {
    const targetTileId = tileset.tiles[toIndex]?.id
    const fromSlot = nextLayoutSlots.indexOf(moved.id)
    const toSlot = targetTileId !== undefined ? nextLayoutSlots.indexOf(targetTileId) : -1
    if (fromSlot >= 0 && toSlot >= 0 && fromSlot !== toSlot) {
      nextLayoutSlots.splice(fromSlot, 1)
      nextLayoutSlots.splice(toSlot, 0, moved.id)
    } else {
      nextLayoutSlots = syncTilesetLayoutSlots(nextTiles, nextLayoutSlots)
    }
  }

  let next = setDocumentTileset(doc, {
    ...tileset,
    tiles: nextTiles,
    ...(nextLayoutSlots !== undefined ? { layoutSlots: nextLayoutSlots } : {}),
  })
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

export type TileReorderMode = 'move' | 'swap'

export interface ReorderTilesBySlotsOptions {
  readonly mode?: TileReorderMode
  readonly selectedTileIds?: readonly string[]
}

function parseAssetTileNumericId(tileIdStr: string): number | null {
  const match = /^tile-(\d+)$/.exec(tileIdStr)
  if (match !== null) return Number(match[1])
  if (/^\d+$/.test(tileIdStr)) return Number(tileIdStr)
  return null
}

/**
 * Reorders one or multiple tiles by grid slot index using either Move (insert & shift)
 * or Swap (trade two slots while keeping in-between positions unchanged), supporting both
 * Packed and Anywhere (including gap slots) arrangements and remapping TilemapContent indices.
 */
export function reorderTilesBySlotsInDocument(
  doc: ProjectDocument,
  layerId: Id,
  fromSlotIndex: number,
  toSlotIndex: number,
  options: ReorderTilesBySlotsOptions = {},
): ProjectDocument {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') return doc
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const workingDoc = ensured.document
  const tileset = ensured.tileset
  const tilesetId = tileset.id
  if (tileset.tiles.length === 0) return doc

  const isAnywhere = tileset.arrangement === 'anywhere'
  const slots: (number | null)[] = isAnywhere
    ? syncTilesetLayoutSlots(tileset.tiles, tileset.layoutSlots)
    : tileset.tiles.map((t) => t.id)

  if (
    fromSlotIndex < 0 ||
    toSlotIndex < 0 ||
    fromSlotIndex >= slots.length ||
    toSlotIndex >= slots.length ||
    fromSlotIndex === toSlotIndex
  ) {
    return doc
  }

  const sourceTileId = slots[fromSlotIndex]
  if (sourceTileId === null || sourceTileId === undefined) return doc

  const mode: TileReorderMode = options.mode ?? 'move'
  let nextSlots: (number | null)[]

  if (mode === 'swap') {
    nextSlots = [...slots]
    const targetVal = nextSlots[toSlotIndex]!
    nextSlots[toSlotIndex] = sourceTileId
    nextSlots[fromSlotIndex] = targetVal
  } else {
    const validSelectedIds = new Set<number>()
    for (const idStr of options.selectedTileIds ?? []) {
      const numeric = parseAssetTileNumericId(idStr)
      if (numeric !== null) validSelectedIds.add(numeric)
    }
    const movingIds =
      validSelectedIds.size > 1 && validSelectedIds.has(sourceTileId)
        ? validSelectedIds
        : new Set<number>([sourceTileId])

    // If destination itself is inside the moving group, only anchor against non-moving slots if any exist
    const movingSlots: number[] = []
    const beforeOrAt: (number | null)[] = []
    const after: (number | null)[] = []

    slots.forEach((slotVal, slotIdx) => {
      if (slotVal !== null && movingIds.has(slotVal)) {
        movingSlots.push(slotVal)
        return
      }
      if (toSlotIndex > fromSlotIndex) {
        if (slotIdx <= toSlotIndex) beforeOrAt.push(slotVal)
        else after.push(slotVal)
      } else {
        if (slotIdx < toSlotIndex) beforeOrAt.push(slotVal)
        else after.push(slotVal)
      }
    })

    if (movingSlots.length === 0) return doc
    nextSlots = [...beforeOrAt, ...movingSlots, ...after]
  }

  // Check if slot layout actually changed
  const slotsChanged =
    nextSlots.length !== slots.length || nextSlots.some((val, idx) => val !== slots[idx])
  if (!slotsChanged) return doc

  const tileById = new Map<number, TilesetTile>()
  tileset.tiles.forEach((t) => tileById.set(t.id, t))

  const nextTiles: TilesetTile[] = []
  for (const slotVal of nextSlots) {
    if (slotVal === null) continue
    const found = tileById.get(slotVal)
    if (found !== undefined) nextTiles.push(found)
  }
  if (nextTiles.length !== tileset.tiles.length) return doc

  const idToNewIdx = new Map<number, number>()
  nextTiles.forEach((t, idx) => idToNewIdx.set(t.id, idx))
  const oldToNew = new Map<number, number>()
  tileset.tiles.forEach((t, oldIdx) => {
    oldToNew.set(oldIdx, idToNewIdx.get(t.id) ?? oldIdx)
  })

  let next = setDocumentTileset(workingDoc, {
    ...tileset,
    tiles: nextTiles,
    ...(isAnywhere ? { layoutSlots: nextSlots } : {}),
  })

  for (const docLayer of Object.values(next.layers)) {
    if (docLayer.kind !== 'tilemap' || docLayer.tilesetId !== tilesetId) continue
    for (const frame of next.frames) {
      const cel = findCel(next, docLayer.id, frame.id)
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

/**
 * Resolves user-selected tiles in exact selection sequence (preserving multi-pick badge order).
 * Falls back to `[activeTile]` when `selectedTileIds` has no matching tiles.
 */
export function resolveSelectedTilesForPlacement(
  tilesetTiles: readonly ExtractedTile[],
  selectedTileIds: readonly string[],
  activeTile: ExtractedTile | null,
): ExtractedTile[] {
  if (selectedTileIds.length > 0 && tilesetTiles.length > 0) {
    const byId = new Map<string, ExtractedTile>()
    for (const tile of tilesetTiles) {
      byId.set(tile.id, tile)
    }
    const ordered: ExtractedTile[] = []
    const seen = new Set<string>()
    for (const id of selectedTileIds) {
      if (seen.has(id)) continue
      const match = byId.get(id)
      if (match !== undefined) {
        seen.add(id)
        ordered.push(match)
      }
    }
    if (ordered.length > 0) return ordered
  }
  return activeTile !== null ? [activeTile] : []
}

/** Traverses integer tile grid cells between (fromGx, fromGy) and (toGx, toGy), excluding the origin. */
export function stepTileGridCells(
  fromGx: number,
  fromGy: number,
  toGx: number,
  toGy: number,
): Array<{ readonly gx: number; readonly gy: number }> {
  const cells: Array<{ readonly gx: number; readonly gy: number }> = []
  let x0 = Math.trunc(fromGx)
  let y0 = Math.trunc(fromGy)
  const x1 = Math.trunc(toGx)
  const y1 = Math.trunc(toGy)
  const dx = Math.abs(x1 - x0)
  const sx = x0 < x1 ? 1 : -1
  const dy = -Math.abs(y1 - y0)
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  while (x0 !== x1 || y0 !== y1) {
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x0 += sx
    }
    if (e2 <= dx) {
      err += dx
      y0 += sy
    }
    cells.push({ gx: x0, gy: y0 })
  }
  return cells
}

/** Updates cel.tilemapContent.tileIndices for stamped or erased tile grid cells when tilemap metadata exists. */
export function applyTilemapCellAssignments(
  doc: ProjectDocument,
  layerId: Id,
  celId: Id,
  assignments: ReadonlyArray<{ readonly gx: number; readonly gy: number; readonly tileIndex: number }>,
): ProjectDocument {
  if (assignments.length === 0) return doc
  const layer = doc.layers[layerId]
  const cel = doc.cels[celId]
  if (layer === undefined || layer.kind !== 'tilemap' || cel === undefined) return doc
  const cfg = layer.tilemapConfig
  if (cfg === undefined) return doc
  const prevContent = cel.tilemapContent
  if (prevContent === undefined && layer.tilesetId === undefined) return doc

  const tw = Math.max(1, prevContent?.tileWidth ?? cfg.tileWidth)
  const th = Math.max(1, prevContent?.tileHeight ?? cfg.tileHeight)
  const cols = Math.max(1, prevContent?.columns ?? Math.floor(doc.canvas.width / tw))
  const rows = Math.max(1, prevContent?.rows ?? Math.floor(doc.canvas.height / th))
  const nextIndices =
    prevContent !== undefined && prevContent.tileIndices.length === cols * rows
      ? [...prevContent.tileIndices]
      : new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX)

  let modified = prevContent === undefined
  for (const { gx, gy, tileIndex } of assignments) {
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue
    const off = gy * cols + gx
    if (nextIndices[off] !== tileIndex) {
      nextIndices[off] = tileIndex
      modified = true
    }
  }
  if (!modified) return doc

  return setCelTilemapContent(doc, celId, {
    tileWidth: tw,
    tileHeight: th,
    columns: cols,
    rows,
    tileIndices: nextIndices,
  })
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
  if (layer.tilesetId === undefined) {
    return updated
  }
  return ensureTilesetForTilemapLayer(updated, layerId).document
}

export interface TilesetSheetSliceOptions {
  readonly offsetX?: number
  readonly offsetY?: number
  readonly tileWidth?: number
  readonly tileHeight?: number
  readonly horizontalPadding?: number
  readonly verticalPadding?: number
  readonly skipEmpty?: boolean
  readonly skipDuplicates?: boolean
  readonly replaceExisting?: boolean
}

export interface SlicedTilesetCell {
  readonly gx: number
  readonly gy: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly rgbaData: Uint8ClampedArray
  readonly hasPixels: boolean
}

export function sliceTilesetRgbaGrid(
  rgba: Uint8ClampedArray,
  imageWidth: number,
  imageHeight: number,
  options: Pick<
    TilesetSheetSliceOptions,
    'offsetX' | 'offsetY' | 'tileWidth' | 'tileHeight' | 'horizontalPadding' | 'verticalPadding'
  > = {},
): {
  readonly columns: number
  readonly rows: number
  readonly tileWidth: number
  readonly tileHeight: number
  readonly cells: SlicedTilesetCell[]
} {
  const imgW = Math.max(0, Math.floor(imageWidth))
  const imgH = Math.max(0, Math.floor(imageHeight))
  const tw = Math.max(1, Math.min(256, Math.round(options.tileWidth ?? 8)))
  const th = Math.max(1, Math.min(256, Math.round(options.tileHeight ?? 8)))
  const offX = Math.max(0, Math.round(options.offsetX ?? 0))
  const offY = Math.max(0, Math.round(options.offsetY ?? 0))
  const padX = Math.max(0, Math.round(options.horizontalPadding ?? 0))
  const padY = Math.max(0, Math.round(options.verticalPadding ?? 0))

  const stepX = tw + padX
  const stepY = th + padY
  const cols = imgW >= offX + tw ? Math.floor((imgW - offX - tw) / stepX) + 1 : 0
  const rows = imgH >= offY + th ? Math.floor((imgH - offY - th) / stepY) + 1 : 0
  const cells: SlicedTilesetCell[] = []

  for (let gy = 0; gy < rows; gy += 1) {
    const startY = offY + gy * stepY
    for (let gx = 0; gx < cols; gx += 1) {
      const startX = offX + gx * stepX
      const tileRgba = new Uint8ClampedArray(tw * th * 4)
      let hasPixels = false
      for (let y = 0; y < th; y += 1) {
        const sy = startY + y
        for (let x = 0; x < tw; x += 1) {
          const sx = startX + x
          const srcOff = (sy * imgW + sx) * 4
          const dstOff = (y * tw + x) * 4
          const r = rgba[srcOff] ?? 0
          const g = rgba[srcOff + 1] ?? 0
          const b = rgba[srcOff + 2] ?? 0
          const a = rgba[srcOff + 3] ?? 0
          tileRgba[dstOff] = r
          tileRgba[dstOff + 1] = g
          tileRgba[dstOff + 2] = b
          tileRgba[dstOff + 3] = a
          if (a > 0) hasPixels = true
        }
      }
      cells.push({
        gx,
        gy,
        x: startX,
        y: startY,
        width: tw,
        height: th,
        rgbaData: tileRgba,
        hasPixels,
      })
    }
  }

  return { columns: cols, rows, tileWidth: tw, tileHeight: th, cells }
}

function rgbaBufferToTileIndices(
  doc: ProjectDocument,
  rgba: Uint8ClampedArray,
  pixelCount: number,
): Uint8Array {
  const indices = new Uint8Array(pixelCount)
  for (let i = 0; i < pixelCount; i += 1) {
    const a = rgba[i * 4 + 3] ?? 0
    if (a < 128) continue
    indices[i] = nearestPaletteIndexForRgb(
      doc.palette,
      rgba[i * 4] ?? 0,
      rgba[i * 4 + 1] ?? 0,
      rgba[i * 4 + 2] ?? 0,
    )
  }
  return indices
}

function fitRgbaTileBuffer(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8ClampedArray {
  if (srcW === dstW && srcH === dstH && src.length >= dstW * dstH * 4) {
    return src.subarray(0, dstW * dstH * 4)
  }
  const out = new Uint8ClampedArray(dstW * dstH * 4)
  const copyW = Math.min(srcW, dstW)
  const copyH = Math.min(srcH, dstH)
  for (let y = 0; y < copyH; y += 1) {
    for (let x = 0; x < copyW; x += 1) {
      const s = (y * srcW + x) * 4
      const d = (y * dstW + x) * 4
      out[d] = src[s] ?? 0
      out[d + 1] = src[s + 1] ?? 0
      out[d + 2] = src[s + 2] ?? 0
      out[d + 3] = src[s + 3] ?? 0
    }
  }
  return out
}

function applyCandidateTilesToLayer(
  doc: ProjectDocument,
  layerId: Id,
  candidates: readonly {
    readonly width: number
    readonly height: number
    readonly rgbaData: Uint8ClampedArray
    readonly hasPixels: boolean
    readonly originalId?: number
  }[],
  options: {
    readonly targetTileWidth: number
    readonly targetTileHeight: number
    readonly skipEmpty?: boolean
    readonly skipDuplicates?: boolean
    readonly replaceExisting?: boolean
    readonly adoptMetadata?: {
      readonly name?: string
      readonly tilesPerRow?: number
      readonly arrangement?: TilesetArrangement
      readonly layoutSlots?: readonly (number | null)[]
    }
  },
): { document: ProjectDocument; addedCount: number } {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') {
    return { document: doc, addedCount: 0 }
  }

  let ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const replace = Boolean(options.replaceExisting)
  const canAdoptSize = replace || ensured.tileset.tiles.length === 0
  const finalTw = canAdoptSize ? Math.max(1, Math.min(256, Math.round(options.targetTileWidth))) : ensured.tileset.tileWidth
  const finalTh = canAdoptSize ? Math.max(1, Math.min(256, Math.round(options.targetTileHeight))) : ensured.tileset.tileHeight

  let workingDoc = ensured.document
  let tileset = ensured.tileset

  if (canAdoptSize && (finalTw !== tileset.tileWidth || finalTh !== tileset.tileHeight)) {
    const prevCfg = layer.tilemapConfig ?? {
      tileWidth: finalTw,
      tileHeight: finalTh,
      wrapEdges: true,
      syncMatchingTiles: false,
    }
    workingDoc = setLayerMetadata(workingDoc, layerId, {
      tilemapConfig: { ...prevCfg, tileWidth: finalTw, tileHeight: finalTh },
    })
    const cols = Math.max(1, Math.floor(workingDoc.canvas.width / finalTw))
    const rows = Math.max(1, Math.floor(workingDoc.canvas.height / finalTh))
    for (const frame of workingDoc.frames) {
      const cel = findCel(workingDoc, layerId, frame.id)
      if (cel === null) continue
      workingDoc = setCelTilemapContent(workingDoc, cel.id, {
        tileWidth: finalTw,
        tileHeight: finalTh,
        columns: cols,
        rows,
        tileIndices: new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX),
      })
    }
    tileset = {
      ...tileset,
      tileWidth: finalTw,
      tileHeight: finalTh,
    }
    workingDoc = setDocumentTileset(workingDoc, tileset)
  } else if (replace) {
    const cols = Math.max(1, Math.floor(workingDoc.canvas.width / finalTw))
    const rows = Math.max(1, Math.floor(workingDoc.canvas.height / finalTh))
    for (const frame of workingDoc.frames) {
      const cel = findCel(workingDoc, layerId, frame.id)
      if (cel === null) continue
      workingDoc = setCelTilemapContent(workingDoc, cel.id, {
        tileWidth: finalTw,
        tileHeight: finalTh,
        columns: cols,
        rows,
        tileIndices: new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX),
      })
    }
  }

  const baseTiles = replace ? [] : [...tileset.tiles]
  const skipEmpty = options.skipEmpty !== false
  const skipDuplicates = options.skipDuplicates !== false
  const seenSigs = new Set<string>(
    skipDuplicates
      ? baseTiles.map((t) => computeAssetTileSignature(t, workingDoc, finalTw, finalTh))
      : [],
  )
  let nextTileId = baseTiles.reduce((m, t) => Math.max(m, t.id), -1) + 1
  const nextTiles = [...baseTiles]
  const oldIdToNewId = new Map<number, number>()
  let addedCount = 0

  candidates.forEach((cand, idx) => {
    if (skipEmpty && !cand.hasPixels) return
    const fitted = fitRgbaTileBuffer(cand.rgbaData, cand.width, cand.height, finalTw, finalTh)
    const indices = rgbaBufferToTileIndices(workingDoc, fitted, finalTw * finalTh)
    const assetTile = extractedTileToAssetTile(
      workingDoc,
      {
        id: `import-${idx}`,
        signature: '',
        tileWidth: finalTw,
        tileHeight: finalTh,
        indices,
        rgbaData: fitted,
        firstGridX: 0,
        firstGridY: 0,
      },
      nextTileId,
    )
    const sig = computeAssetTileSignature(assetTile, workingDoc, finalTw, finalTh)
    if (skipDuplicates && seenSigs.has(sig)) return
    seenSigs.add(sig)
    if (cand.originalId !== undefined) {
      oldIdToNewId.set(cand.originalId, nextTileId)
    }
    nextTiles.push({ ...assetTile, signature: sig })
    nextTileId += 1
    addedCount += 1
  })

  if (addedCount === 0 && !replace) {
    return { document: workingDoc, addedCount: 0 }
  }

  const meta = options.adoptMetadata
  const nextName =
    meta?.name !== undefined ? sanitizeTilesetName(meta.name, tileset.name) : tileset.name
  const nextArrangement = meta?.arrangement ?? tileset.arrangement
  const nextTilesPerRow = meta?.tilesPerRow ?? tileset.tilesPerRow

  let nextSlots: (number | null)[] | undefined
  if (meta?.layoutSlots !== undefined && nextArrangement === 'anywhere') {
    const mapped = meta.layoutSlots.map((slot) =>
      slot === null ? null : (oldIdToNewId.get(slot) ?? null),
    )
    nextSlots = syncTilesetLayoutSlots(nextTiles, mapped)
  } else if (nextArrangement === 'anywhere' || tileset.layoutSlots !== undefined) {
    nextSlots = syncTilesetLayoutSlots(nextTiles, replace ? undefined : tileset.layoutSlots)
  }

  const nextAsset: TilesetAsset = {
    ...tileset,
    name: nextName,
    tileWidth: finalTw,
    tileHeight: finalTh,
    tiles: nextTiles,
    ...(nextTilesPerRow !== undefined ? { tilesPerRow: nextTilesPerRow } : {}),
    ...(nextArrangement !== undefined ? { arrangement: nextArrangement } : {}),
    ...(nextSlots !== undefined ? { layoutSlots: nextSlots } : {}),
  }

  return {
    document: setDocumentTileset(workingDoc, nextAsset),
    addedCount,
  }
}

/** Slice an RGBA image (with optional offset & padding) into tiles and import them into the layer's TilesetAsset. */
export function importTilesetFromRgba(
  doc: ProjectDocument,
  layerId: Id,
  rgba: Uint8ClampedArray,
  imageWidth: number,
  imageHeight: number,
  options: TilesetSheetSliceOptions = {},
): { document: ProjectDocument; addedCount: number } {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') {
    return { document: doc, addedCount: 0 }
  }
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const targetTw = options.tileWidth ?? ensured.tileset.tileWidth
  const targetTh = options.tileHeight ?? ensured.tileset.tileHeight
  const sliced = sliceTilesetRgbaGrid(rgba, imageWidth, imageHeight, {
    ...options,
    tileWidth: targetTw,
    tileHeight: targetTh,
  })
  if (sliced.cells.length === 0) {
    return { document: ensured.document, addedCount: 0 }
  }
  return applyCandidateTilesToLayer(
    ensured.document,
    layerId,
    sliced.cells.map((cell) => ({
      width: cell.width,
      height: cell.height,
      rgbaData: cell.rgbaData,
      hasPixels: cell.hasPixels,
    })),
    {
      targetTileWidth: sliced.tileWidth,
      targetTileHeight: sliced.tileHeight,
      ...(options.skipEmpty !== undefined ? { skipEmpty: options.skipEmpty } : {}),
      ...(options.skipDuplicates !== undefined ? { skipDuplicates: options.skipDuplicates } : {}),
      ...(options.replaceExisting !== undefined ? { replaceExisting: options.replaceExisting } : {}),
    },
  )
}

export interface IndividualTileImageInput {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly rgba: Uint8ClampedArray
}

function bufferHasVisiblePixels(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if ((rgba[i] ?? 0) > 0) return true
  }
  return false
}

/** Imports an ordered batch of individual tile RGBA images into the layer's TilesetAsset. */
export function importIndividualTileRgbasToDocument(
  doc: ProjectDocument,
  layerId: Id,
  entries: readonly IndividualTileImageInput[],
  options: Pick<TilesetSheetSliceOptions, 'skipEmpty' | 'skipDuplicates' | 'replaceExisting'> = {},
): { document: ProjectDocument; addedCount: number } {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap' || entries.length === 0) {
    return { document: doc, addedCount: 0 }
  }
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const first = entries[0]!
  return applyCandidateTilesToLayer(
    ensured.document,
    layerId,
    entries.map((entry) => ({
      width: Math.max(1, entry.width),
      height: Math.max(1, entry.height),
      rgbaData: entry.rgba,
      hasPixels: bufferHasVisiblePixels(entry.rgba),
    })),
    {
      targetTileWidth: first.width,
      targetTileHeight: first.height,
      ...(options.skipEmpty !== undefined ? { skipEmpty: options.skipEmpty } : {}),
      ...(options.skipDuplicates !== undefined ? { skipDuplicates: options.skipDuplicates } : {}),
      ...(options.replaceExisting !== undefined ? { replaceExisting: options.replaceExisting } : {}),
    },
  )
}

/** Imports a ZIP archive containing individual tile PNGs into the layer's TilesetAsset. */
export function importTilesetFromZipBytes(
  doc: ProjectDocument,
  layerId: Id,
  zipBytes: Uint8Array,
  options: Pick<TilesetSheetSliceOptions, 'skipEmpty' | 'skipDuplicates' | 'replaceExisting'> = {},
): { document: ProjectDocument; addedCount: number; fileCount: number } {
  const rawEntries = decodeZipArchive(zipBytes)
    .filter((e) => !e.name.startsWith('__MACOSX/') && !e.name.split('/').pop()?.startsWith('._') && /\.png$/i.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))

  if (rawEntries.length === 0) {
    throw new Error('No PNG files found inside ZIP archive')
  }

  const decoded: IndividualTileImageInput[] = rawEntries.map((entry) => {
    const img = decodePngRgbaBytes(entry.data)
    return {
      name: entry.name,
      width: img.width,
      height: img.height,
      rgba: img.pixels,
    }
  })
  const res = importIndividualTileRgbasToDocument(doc, layerId, decoded, options)
  return { ...res, fileCount: decoded.length }
}

function decodePxtsTilesToCandidates(
  pxts: ReturnType<typeof decodeTilesetPxtsBytes>,
  fallbackPalette: readonly string[],
) {
  const pixelCount = pxts.tileWidth * pxts.tileHeight
  const paletteForDecode = pxts.paletteColors.length > 0 ? pxts.paletteColors : fallbackPalette
  return pxts.tiles.map((tile) => {
    let rgbaData = new Uint8ClampedArray(pixelCount * 4)
    if (tile.rgbaBase64) {
      const raw = base64ToUint8(tile.rgbaBase64)
      if (raw.length >= pixelCount * 4) {
        rgbaData = new Uint8ClampedArray(raw.subarray(0, pixelCount * 4))
      }
    } else if (tile.pixelsBase64) {
      const raw = base64ToUint8(tile.pixelsBase64)
      if (raw.length >= pixelCount * 4) {
        rgbaData = new Uint8ClampedArray(raw.subarray(0, pixelCount * 4))
      } else if (raw.length >= pixelCount) {
        for (let i = 0; i < pixelCount; i += 1) {
          const idx = raw[i] ?? 0
          if (idx === 0) continue
          const rgb = hexToRgb(paletteForDecode[idx] ?? '#000000')
          rgbaData[i * 4] = rgb.r
          rgbaData[i * 4 + 1] = rgb.g
          rgbaData[i * 4 + 2] = rgb.b
          rgbaData[i * 4 + 3] = 255
        }
      }
    }
    return {
      width: pxts.tileWidth,
      height: pxts.tileHeight,
      rgbaData,
      hasPixels: bufferHasVisiblePixels(rgbaData),
      originalId: tile.id,
    }
  })
}

/** Imports a native `.pxts` binary tileset into a tilemap layer. */
export function importTilesetFromPxtsBytes(
  doc: ProjectDocument,
  layerId: Id,
  bytes: Uint8Array,
  options: { readonly replaceExisting?: boolean; readonly skipDuplicates?: boolean } = {},
): { document: ProjectDocument; addedCount: number; tilesetName: string; replaced: boolean } {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') {
    throw new Error('Selected layer is not a tilemap layer')
  }
  const pxts = decodeTilesetPxtsBytes(bytes)
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const existingTiles = ensured.tileset.tiles
  const replaceExisting = Boolean(options.replaceExisting) || existingTiles.length === 0

  if (
    !replaceExisting &&
    (pxts.tileWidth !== ensured.tileset.tileWidth || pxts.tileHeight !== ensured.tileset.tileHeight)
  ) {
    throw new Error(
      `Tileset size (${pxts.tileWidth}×${pxts.tileHeight}) does not match active layer (${ensured.tileset.tileWidth}×${ensured.tileset.tileHeight})`,
    )
  }

  const candidates = decodePxtsTilesToCandidates(pxts, ensured.document.palette.colors)

  const res = applyCandidateTilesToLayer(ensured.document, layerId, candidates, {
    targetTileWidth: pxts.tileWidth,
    targetTileHeight: pxts.tileHeight,
    skipEmpty: false, // preserve explicit empty/authored slots inside native .pxts archives
    skipDuplicates: replaceExisting ? false : (options.skipDuplicates !== false),
    replaceExisting,
    ...(replaceExisting
      ? {
          adoptMetadata: {
            name: pxts.name,
            tilesPerRow: pxts.tilesPerRow,
            arrangement: pxts.arrangement,
            ...(pxts.layoutSlots !== undefined ? { layoutSlots: pxts.layoutSlots } : {}),
          },
        }
      : {}),
  })

  return {
    document: res.document,
    addedCount: res.addedCount,
    tilesetName: pxts.name,
    replaced: replaceExisting,
  }
}

export function importMultipleTilesetsFromPxtsBytes(
  doc: ProjectDocument,
  layerId: Id,
  entries: ReadonlyArray<{ readonly fileName: string; readonly bytes: Uint8Array }>,
  options: { readonly replaceExisting?: boolean; readonly skipDuplicates?: boolean } = {},
): {
  document: ProjectDocument
  addedCount: number
  tilesetNames: readonly string[]
  replaced: boolean
} {
  let workingDoc = doc
  let totalAdded = 0
  let replacedAny = false
  const tilesetNames: string[] = []

  entries.forEach((entry, index) => {
    const res = importTilesetFromPxtsBytes(workingDoc, layerId, entry.bytes, {
      replaceExisting: index === 0 ? options.replaceExisting : false,
      ...(options.skipDuplicates !== undefined ? { skipDuplicates: options.skipDuplicates } : {}),
    })
    workingDoc = res.document
    totalAdded += res.addedCount
    if (res.replaced) replacedAny = true
    tilesetNames.push(res.tilesetName || entry.fileName)
  })

  return {
    document: workingDoc,
    addedCount: totalAdded,
    tilesetNames,
    replaced: replacedAny,
  }
}

export interface TilesetMergeCandidate {
  readonly key: string
  readonly layerId: Id | null
  readonly layerName: string
  readonly tilesetId: Id | null
  readonly tilesetName: string
  readonly tileWidth: number
  readonly tileHeight: number
  readonly tileCount: number
  readonly compatible: boolean
}

export interface MergeTilesetsOptions {
  readonly skipDuplicates?: boolean
  readonly skipEmpty?: boolean
}

function readOnlyExtractLayerTilesForMerge(
  doc: ProjectDocument,
  layerId: Id,
): { readonly tileWidth: number; readonly tileHeight: number; readonly tiles: ExtractedTile[] } {
  const layer = doc.layers[layerId]
  const cfg = layer?.tilemapConfig ?? { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false }
  const tw = Math.max(1, cfg.tileWidth)
  const th = Math.max(1, cfg.tileHeight)
  const collected: ExtractedTile[] = []
  const seen = new Set<string>()
  for (const frame of doc.frames) {
    const cel = findCel(doc, layerId, frame.id)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) continue
    const { working } = materializeCelForCanvasEdit(doc, cel)
    const extracted = extractUniqueTilesFromWorking(working, doc.canvas.width, doc.canvas.height, tw, th, false, doc)
    for (const tile of extracted) {
      if (seen.has(tile.signature)) continue
      seen.add(tile.signature)
      collected.push(tile)
    }
  }
  return { tileWidth: tw, tileHeight: th, tiles: collected }
}

/** Lists all other document tilesets and tilemap layers with compatibility metadata for merging into `targetLayerId`. */
export function listMergeableTilesetCandidates(
  doc: ProjectDocument,
  targetLayerId: Id | undefined,
): TilesetMergeCandidate[] {
  if (targetLayerId === undefined) return []
  const targetLayer = doc.layers[targetLayerId]
  if (targetLayer === undefined || targetLayer.kind !== 'tilemap') return []

  const targetTilesetId = targetLayer.tilesetId
  const targetTs = targetTilesetId ? doc.tilesets?.[targetTilesetId] : undefined
  const targetTw = Math.max(1, targetTs?.tileWidth ?? targetLayer.tilemapConfig?.tileWidth ?? 8)
  const targetTh = Math.max(1, targetTs?.tileHeight ?? targetLayer.tilemapConfig?.tileHeight ?? 8)

  const candidates: TilesetMergeCandidate[] = []
  const seenTilesetIds = new Set<Id>(targetTilesetId ? [targetTilesetId] : [])

  for (const layer of Object.values(doc.layers)) {
    if (layer.kind !== 'tilemap' || layer.id === targetLayerId) continue
    if (layer.tilesetId && doc.tilesets?.[layer.tilesetId]) {
      const ts = doc.tilesets[layer.tilesetId]!
      if (seenTilesetIds.has(ts.id)) continue
      seenTilesetIds.add(ts.id)
      candidates.push({
        key: `layer:${layer.id}`,
        layerId: layer.id,
        layerName: layer.name,
        tilesetId: ts.id,
        tilesetName: ts.name,
        tileWidth: ts.tileWidth,
        tileHeight: ts.tileHeight,
        tileCount: ts.tiles.length,
        compatible: ts.tileWidth === targetTw && ts.tileHeight === targetTh,
      })
    } else {
      const extracted = readOnlyExtractLayerTilesForMerge(doc, layer.id)
      candidates.push({
        key: `layer:${layer.id}`,
        layerId: layer.id,
        layerName: layer.name,
        tilesetId: null,
        tilesetName: `${layer.name} Tiles`,
        tileWidth: extracted.tileWidth,
        tileHeight: extracted.tileHeight,
        tileCount: extracted.tiles.length,
        compatible: extracted.tileWidth === targetTw && extracted.tileHeight === targetTh,
      })
    }
  }

  for (const ts of Object.values(doc.tilesets ?? {})) {
    if (seenTilesetIds.has(ts.id)) continue
    seenTilesetIds.add(ts.id)
    candidates.push({
      key: `tileset:${ts.id}`,
      layerId: null,
      layerName: 'Detached Tileset',
      tilesetId: ts.id,
      tilesetName: ts.name,
      tileWidth: ts.tileWidth,
      tileHeight: ts.tileHeight,
      tileCount: ts.tiles.length,
      compatible: ts.tileWidth === targetTw && ts.tileHeight === targetTh,
    })
  }

  return candidates
}

function tilesetAssetTilesToCandidates(
  tileset: TilesetAsset,
  doc: ProjectDocument,
): {
  readonly width: number
  readonly height: number
  readonly rgbaData: Uint8ClampedArray
  readonly hasPixels: boolean
}[] {
  const tw = Math.max(1, tileset.tileWidth)
  const th = Math.max(1, tileset.tileHeight)
  return tileset.tiles.map((tile, idx) => {
    const ext = tilesetTileToExtractedTile(tile, idx, doc, tw, th)
    const rgbaData =
      ext.rgbaData !== undefined && ext.rgbaData.length >= tw * th * 4
        ? ext.rgbaData.subarray(0, tw * th * 4)
        : valuesToTileRgba(ext.indices, false, doc)
    return {
      width: tw,
      height: th,
      rgbaData,
      hasPixels: bufferHasVisiblePixels(rgbaData),
    }
  })
}

/**
 * Merges a compatible same-tile-size document tileset or tilemap layer into `targetLayerId`,
 * appending tiles to the receiving tileset while leaving the source tileset unchanged.
 */
export function mergeTilesetsInDocument(
  doc: ProjectDocument,
  targetLayerId: Id,
  source: { readonly layerId?: Id; readonly tilesetId?: Id },
  options: MergeTilesetsOptions = {},
): {
  document: ProjectDocument
  addedCount: number
  sourceName: string
  targetName: string
} {
  const targetLayer = doc.layers[targetLayerId]
  if (targetLayer === undefined || targetLayer.kind !== 'tilemap') {
    throw new Error('Target layer is not a tilemap layer')
  }

  const ensuredTarget = ensureTilesetForTilemapLayer(doc, targetLayerId)
  const targetTw = ensuredTarget.tileset.tileWidth
  const targetTh = ensuredTarget.tileset.tileHeight

  let srcTw = 0
  let srcTh = 0
  let sourceName = ''
  let candidates: {
    readonly width: number
    readonly height: number
    readonly rgbaData: Uint8ClampedArray
    readonly hasPixels: boolean
  }[] = []

  const resolvedTs =
    source.tilesetId !== undefined
      ? doc.tilesets?.[source.tilesetId]
      : source.layerId !== undefined && doc.layers[source.layerId]?.tilesetId
        ? doc.tilesets?.[doc.layers[source.layerId]!.tilesetId!]
        : undefined

  if (resolvedTs !== undefined) {
    if (resolvedTs.id === ensuredTarget.tileset.id) {
      throw new Error('Cannot merge a tileset into itself')
    }
    srcTw = resolvedTs.tileWidth
    srcTh = resolvedTs.tileHeight
    sourceName = resolvedTs.name
    candidates = tilesetAssetTilesToCandidates(resolvedTs, doc)
  } else if (source.layerId !== undefined) {
    if (source.layerId === targetLayerId) {
      throw new Error('Cannot merge a tileset into itself')
    }
    const srcLayer = doc.layers[source.layerId]
    if (srcLayer === undefined || srcLayer.kind !== 'tilemap') {
      throw new Error('Selected merge source is not a tilemap layer')
    }
    const extracted = readOnlyExtractLayerTilesForMerge(doc, source.layerId)
    srcTw = extracted.tileWidth
    srcTh = extracted.tileHeight
    sourceName = `${srcLayer.name} Tiles`
    candidates = extracted.tiles.map((ext) => {
      const rgbaData =
        ext.rgbaData !== undefined && ext.rgbaData.length >= srcTw * srcTh * 4
          ? ext.rgbaData.subarray(0, srcTw * srcTh * 4)
          : valuesToTileRgba(ext.indices, false, doc)
      return {
        width: srcTw,
        height: srcTh,
        rgbaData,
        hasPixels: bufferHasVisiblePixels(rgbaData),
      }
    })
  } else {
    throw new Error('No source tileset selected for merge')
  }

  if (srcTw !== targetTw || srcTh !== targetTh) {
    throw new Error(
      `Cannot merge tilesets with different tile sizes (${targetTw}×${targetTh} vs ${srcTw}×${srcTh})`,
    )
  }

  const res = applyCandidateTilesToLayer(ensuredTarget.document, targetLayerId, candidates, {
    targetTileWidth: targetTw,
    targetTileHeight: targetTh,
    skipEmpty: options.skipEmpty !== false,
    skipDuplicates: options.skipDuplicates !== false,
    replaceExisting: false,
  })

  return {
    document: res.document,
    addedCount: res.addedCount,
    sourceName,
    targetName: ensuredTarget.tileset.name,
  }
}

/**
 * Merges a compatible external `.pxts` binary tileset into `targetLayerId`,
 * enforcing identical tile width × height and keeping existing target placements intact.
 */
export function mergeTilesetFromPxtsBytes(
  doc: ProjectDocument,
  targetLayerId: Id,
  bytes: Uint8Array,
  options: MergeTilesetsOptions = {},
): {
  document: ProjectDocument
  addedCount: number
  sourceName: string
  targetName: string
} {
  const targetLayer = doc.layers[targetLayerId]
  if (targetLayer === undefined || targetLayer.kind !== 'tilemap') {
    throw new Error('Target layer is not a tilemap layer')
  }
  const pxts = decodeTilesetPxtsBytes(bytes)
  const ensuredTarget = ensureTilesetForTilemapLayer(doc, targetLayerId)
  const targetTw = ensuredTarget.tileset.tileWidth
  const targetTh = ensuredTarget.tileset.tileHeight

  if (pxts.tileWidth !== targetTw || pxts.tileHeight !== targetTh) {
    throw new Error(
      `Cannot merge "${pxts.name}" (${pxts.tileWidth}×${pxts.tileHeight}) into ${targetTw}×${targetTh} tileset`,
    )
  }

  const candidates = decodePxtsTilesToCandidates(pxts, ensuredTarget.document.palette.colors)
  const res = applyCandidateTilesToLayer(ensuredTarget.document, targetLayerId, candidates, {
    targetTileWidth: targetTw,
    targetTileHeight: targetTh,
    skipEmpty: options.skipEmpty !== false,
    skipDuplicates: options.skipDuplicates !== false,
    replaceExisting: false,
  })

  return {
    document: res.document,
    addedCount: res.addedCount,
    sourceName: pxts.name,
    targetName: ensuredTarget.tileset.name,
  }
}

export function mergeMultipleTilesetsFromPxtsBytes(
  doc: ProjectDocument,
  targetLayerId: Id,
  entries: ReadonlyArray<{ readonly fileName: string; readonly bytes: Uint8Array }>,
  options: MergeTilesetsOptions = {},
): {
  document: ProjectDocument
  addedCount: number
  sourceNames: readonly string[]
  targetName: string
} {
  let workingDoc = doc
  let totalAdded = 0
  const sourceNames: string[] = []
  let targetName = ''

  for (const entry of entries) {
    const res = mergeTilesetFromPxtsBytes(workingDoc, targetLayerId, entry.bytes, options)
    workingDoc = res.document
    totalAdded += res.addedCount
    sourceNames.push(res.sourceName || entry.fileName)
    targetName = res.targetName
  }

  return {
    document: workingDoc,
    addedCount: totalAdded,
    sourceNames,
    targetName,
  }
}

export const DEFAULT_TILESET_COLUMNS = 5
export const MIN_TILESET_COLUMNS = 1
export const MAX_TILESET_COLUMNS = 16

export type TilesetGridCell =
  | {
      readonly slotIndex: number
      readonly kind: 'tile'
      readonly tile: ExtractedTile
      readonly tileIndex: number
    }
  | {
      readonly slotIndex: number
      readonly kind: 'gap'
    }

export function clampTilesPerRow(columns: number): number {
  if (!Number.isFinite(columns)) return DEFAULT_TILESET_COLUMNS
  return Math.max(MIN_TILESET_COLUMNS, Math.min(MAX_TILESET_COLUMNS, Math.round(columns)))
}

export function sanitizeTilesetName(name: string, fallback = 'Tileset'): string {
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed.slice(0, 64) : fallback
}

export function syncTilesetLayoutSlots(
  tiles: readonly TilesetTile[],
  existingSlots?: readonly (number | null)[],
): (number | null)[] {
  const validIds = new Set<number>(tiles.map((t) => t.id))
  const seen = new Set<number>()
  const result: (number | null)[] = []

  if (existingSlots !== undefined) {
    for (const slot of existingSlots) {
      if (slot === null) {
        result.push(null)
      } else if (validIds.has(slot) && !seen.has(slot)) {
        seen.add(slot)
        result.push(slot)
      }
    }
  }

  for (const tile of tiles) {
    if (!seen.has(tile.id)) {
      seen.add(tile.id)
      result.push(tile.id)
    }
  }

  return result
}

function parseTileNumericId(tile: ExtractedTile, fallbackIndex: number): number {
  const m = /^tile-(\d+)$/.exec(tile.id)
  if (m !== null) return Number(m[1])
  return tile.tileIndex ?? fallbackIndex
}

export function buildTilesetGridCells(
  tiles: readonly ExtractedTile[],
  arrangement: TilesetArrangement = 'packed',
  layoutSlots?: readonly (number | null)[],
  assetTiles?: readonly TilesetTile[],
): TilesetGridCell[] {
  if (arrangement !== 'anywhere' || layoutSlots === undefined) {
    return tiles.map((tile, idx) => ({
      slotIndex: idx,
      kind: 'tile',
      tile,
      tileIndex: idx,
    }))
  }

  const byAssetId = new Map<number, { tile: ExtractedTile; tileIndex: number }>()
  tiles.forEach((tile, idx) => {
    const assetId =
      assetTiles !== undefined && assetTiles.length === tiles.length
        ? assetTiles[idx]!.id
        : parseTileNumericId(tile, idx)
    byAssetId.set(assetId, { tile, tileIndex: idx })
  })

  const cells: TilesetGridCell[] = []
  const placed = new Set<number>()
  for (const slot of layoutSlots) {
    if (slot === null) {
      cells.push({ slotIndex: cells.length, kind: 'gap' })
      continue
    }
    const matched = byAssetId.get(slot)
    if (matched !== undefined && !placed.has(slot)) {
      placed.add(slot)
      cells.push({
        slotIndex: cells.length,
        kind: 'tile',
        tile: matched.tile,
        tileIndex: matched.tileIndex,
      })
    }
  }

  tiles.forEach((tile, idx) => {
    const assetId =
      assetTiles !== undefined && assetTiles.length === tiles.length
        ? assetTiles[idx]!.id
        : parseTileNumericId(tile, idx)
    if (!placed.has(assetId)) {
      placed.add(assetId)
      cells.push({
        slotIndex: cells.length,
        kind: 'tile',
        tile,
        tileIndex: idx,
      })
    }
  })

  return cells
}

export function resolveTilesetOrganization(
  doc: ProjectDocument,
  layerId: Id | undefined,
): {
  readonly name: string
  readonly arrangement: TilesetArrangement
  readonly tilesPerRow: number
  readonly layoutSlots: readonly (number | null)[] | undefined
  readonly assetTiles: readonly TilesetTile[] | undefined
} {
  const layer = layerId !== undefined ? doc.layers[layerId] : undefined
  const ts = layer?.tilesetId !== undefined ? doc.tilesets?.[layer.tilesetId] : undefined
  const fallbackName = layer ? `${layer.name} Tiles` : 'Tileset'
  return {
    name: ts?.name ?? fallbackName,
    arrangement: ts?.arrangement ?? 'packed',
    tilesPerRow: clampTilesPerRow(ts?.tilesPerRow ?? DEFAULT_TILESET_COLUMNS),
    layoutSlots: ts?.layoutSlots,
    assetTiles: ts?.tiles,
  }
}

export function updateTilesetOrganizationInDocument(
  doc: ProjectDocument,
  layerId: Id,
  patch: {
    readonly name?: string
    readonly arrangement?: TilesetArrangement
    readonly tilesPerRow?: number
  },
): ProjectDocument {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') return doc
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const ts = ensured.tileset
  const nextName =
    patch.name !== undefined ? sanitizeTilesetName(patch.name, ts.name) : ts.name
  const nextArrangement = patch.arrangement ?? ts.arrangement ?? 'packed'
  const nextTilesPerRow =
    patch.tilesPerRow !== undefined
      ? clampTilesPerRow(patch.tilesPerRow)
      : ts.tilesPerRow

  let nextAsset: TilesetAsset = {
    ...ts,
    name: nextName,
    arrangement: nextArrangement,
    ...(nextTilesPerRow !== undefined ? { tilesPerRow: nextTilesPerRow } : {}),
  }

  if (nextArrangement === 'anywhere') {
    nextAsset = {
      ...nextAsset,
      layoutSlots: syncTilesetLayoutSlots(ts.tiles, ts.layoutSlots),
    }
  } else {
    const { layoutSlots: _cleared, ...packedRest } = nextAsset
    nextAsset = packedRest
  }

  return setDocumentTileset(ensured.document, nextAsset)
}

export function insertTilesetGapInDocument(
  doc: ProjectDocument,
  layerId: Id,
  insertAtSlot?: number,
): ProjectDocument {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap') return doc
  const ensured = ensureTilesetForTilemapLayer(doc, layerId)
  const ts = ensured.tileset
  const slots = syncTilesetLayoutSlots(ts.tiles, ts.layoutSlots)
  const idx =
    insertAtSlot !== undefined
      ? Math.max(0, Math.min(slots.length, Math.trunc(insertAtSlot)))
      : slots.length
  const nextSlots = [...slots]
  nextSlots.splice(idx, 0, null)

  return setDocumentTileset(ensured.document, {
    ...ts,
    arrangement: 'anywhere',
    layoutSlots: nextSlots,
  })
}

export function removeTilesetGapInDocument(
  doc: ProjectDocument,
  layerId: Id,
  slotIndex: number,
): ProjectDocument {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.kind !== 'tilemap' || !layer.tilesetId) return doc
  const ts = doc.tilesets?.[layer.tilesetId]
  if (ts === undefined || ts.layoutSlots === undefined) return doc
  if (slotIndex < 0 || slotIndex >= ts.layoutSlots.length) return doc
  if (ts.layoutSlots[slotIndex] !== null) return doc

  const nextSlots = [...ts.layoutSlots]
  nextSlots.splice(slotIndex, 1)
  return setDocumentTileset(doc, {
    ...ts,
    layoutSlots: nextSlots,
  })
}

export {
  UNASSIGNED_TILE_INDEX,
  type TilemapContent,
  type TilesetArrangement,
  type TilesetAsset,
  type TilesetTile,
}
