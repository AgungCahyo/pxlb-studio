import {
  addLayer,
  findCel,
  moveLayer,
  removeLayer,
  setCelBuffer,
  type Id,
  type ProjectDocument,
  type TilemapLayerConfig,
} from '@pxlb/document'
import {
  writePaletteIndex,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import { encodePng } from './export'
import { hexToRgb } from './model'

export interface ExtractedTile {
  readonly id: string
  readonly signature: string
  readonly tileWidth: number
  readonly tileHeight: number
  readonly indices: Uint8Array
  readonly firstGridX: number
  readonly firstGridY: number
}

export function computeTileSignature(indices: Uint8Array): string {
  let out = ''
  for (let i = 0; i < indices.length; i += 1) {
    out += (indices[i] ?? 0).toString(36)
    if (i < indices.length - 1) out += ','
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
  for (let y = 0; y < th; y += 1) {
    const py = gridY * th + y
    if (py < 0 || py >= docHeight) continue
    for (let x = 0; x < tw; x += 1) {
      const px = gridX * tw + x
      if (px < 0 || px >= docWidth) continue
      indices[y * tw + x] = working.readByte(py * docWidth + px)
    }
  }
  return indices
}

export function extractUniqueTilesFromWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
  tileWidth: number,
  tileHeight: number,
  includeEmpty = false,
): ExtractedTile[] {
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const cols = Math.floor(docWidth / tw)
  const rows = Math.floor(docHeight / th)
  const seen = new Map<string, ExtractedTile>()

  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      const indices = extractTileAtGrid(working, docWidth, docHeight, gx, gy, tw, th)
      let nonZero = false
      for (let i = 0; i < indices.length; i += 1) {
        if ((indices[i] ?? 0) !== 0) {
          nonZero = true
          break
        }
      }
      if (!includeEmpty && !nonZero) continue
      const sig = computeTileSignature(indices)
      if (!seen.has(sig)) {
        seen.set(sig, {
          id: `tile-${gx}-${gy}`,
          signature: sig,
          tileWidth: tw,
          tileHeight: th,
          indices,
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
      const nextVal = tileIndices[y * tw + x] ?? 0
      const off = py * width + px
      if (working.readByte(off) !== nextVal) {
        writePaletteIndex(working, off, nextVal, doc.palette)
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
): boolean {
  const { width, height } = doc.canvas
  const tw = Math.max(1, tileWidth)
  const th = Math.max(1, tileHeight)
  const cols = Math.floor(width / tw)
  const rows = Math.floor(height / th)
  if (startGridX < 0 || startGridY < 0 || startGridX >= cols || startGridY >= rows) return false

  const targetSig = computeTileSignature(
    extractTileAtGrid(working, width, height, startGridX, startGridY, tw, th),
  )
  const fillSig = computeTileSignature(tileIndices)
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
    const sig = computeTileSignature(extractTileAtGrid(working, width, height, gx, gy, tw, th))
    if (sig !== targetSig) continue
    if (stampTileIntoWorking(working, doc, gx, gy, tw, th, tileIndices)) {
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
        const palIdx = tile.indices[y * tw + x] ?? 0
        if (palIdx === 0) continue
        const rgb = hexToRgb(doc.palette.colors[palIdx] ?? '#000000')
        const off = ((gy * th + y) * outW + (gx * tw + x)) * 4
        rgba[off] = rgb.r
        rgba[off + 1] = rgb.g
        rgba[off + 2] = rgb.b
        rgba[off + 3] = 255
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
  if (doc.rootLayerIds[0] === layerId) return null // preserve base raster layer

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
  return { document: next, newLayerId }
}
