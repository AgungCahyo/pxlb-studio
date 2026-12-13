import {
  assertValidDocument,
  createEmptyPixelBuffer,
  createEmptyTilemapData,
  createIdFactory,
  createPixelBufferFromBytes,
  DEFAULT_ENGINE_VERSION,
  getTilemapCellFromLayer,
  setTilemapCellsInLayer,
  type BlendMode,
  type Cel,
  type Frame,
  type FrameTag,
  type Id,
  type LayerNode,
  type PixelBuffer,
  type ProjectDocument,
  type TagDirection,
  type TilemapCellPlacement,
  type TilemapLayer,
  type TilemapProjectData,
  type TilesetAsset,
  type TilesetSourceAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { importedCanvasEdge } from './canvasLimitsCore'
import { hexToRgb, rgbToHex } from './colorUtils'
import { deflateRawDecompress, zlibCompress, zlibDecompress } from './pxFormat'

const makeFmtId = createIdFactory('fmt')

// ============================================================================
// CRC32 + Pure-TypeScript Indexed PNG (Color Type 3) Encoder
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length >>> 0, false)
  out[4] = type.charCodeAt(0)
  out[5] = type.charCodeAt(1)
  out[6] = type.charCodeAt(2)
  out[7] = type.charCodeAt(3)
  out.set(data, 8)
  const checksum = crc32(out.subarray(4, 8 + data.length))
  view.setUint32(8 + data.length, checksum, false)
  return out
}

function parseHexRgbaEntry(hex: string): { r: number; g: number; b: number; a: number } {
  const clean = hex.trim().replace(/^#/, '')
  const rgb = hexToRgb(hex)
  if (clean.length === 8) {
    const a = Number.parseInt(clean.slice(6, 8), 16)
    return { ...rgb, a: Number.isFinite(a) ? a : 255 }
  }
  return { ...rgb, a: 255 }
}

/**
 * Encodes an RGBA pixel buffer as a true PNG Color Type 3 (Indexed-Color, 8-bit) file
 * containing IHDR (colorType=3), PLTE (up to 256 RGB entries), optional tRNS alpha table
 * (supporting both full transparency and translucent alpha entries), zlib IDAT, and IEND.
 */
export function encodeIndexedPngBytes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  paletteColors: readonly string[],
): Uint8Array {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  let hasFullTransparent = false
  const totalPixels = w * h
  for (let i = 0; i < totalPixels; i += 1) {
    if ((rgba[i * 4 + 3] ?? 0) === 0) {
      hasFullTransparent = true
      break
    }
  }

  const colorList: { r: number; g: number; b: number; a: number }[] = []
  const colorMap = new Map<string, number>()
  if (hasFullTransparent) {
    colorList.push({ r: 0, g: 0, b: 0, a: 0 }) // Index 0 = fully transparent
    colorMap.set('0,0,0,0', 0)
  }
  for (const hex of paletteColors) {
    if (colorList.length >= 256) break
    const rgbaEntry = parseHexRgbaEntry(hex)
    const key = `${rgbaEntry.r},${rgbaEntry.g},${rgbaEntry.b},${rgbaEntry.a}`
    if (!colorMap.has(key)) {
      colorMap.set(key, colorList.length)
      colorList.push(rgbaEntry)
    }
  }
  // Ensure every non-zero-alpha pixel (including semi-transparent pixels) has a palette+tRNS entry (up to 256)
  for (let i = 0; i < totalPixels; i += 1) {
    const off = i * 4
    const a = rgba[off + 3] ?? 0
    if (a === 0) continue
    const r = rgba[off] ?? 0
    const g = rgba[off + 1] ?? 0
    const b = rgba[off + 2] ?? 0
    const key = `${r},${g},${b},${a}`
    if (!colorMap.has(key) && colorList.length < 256) {
      colorMap.set(key, colorList.length)
      colorList.push({ r, g, b, a })
    }
  }
  if (colorList.length === 0) {
    colorList.push({ r: 0, g: 0, b: 0, a: 255 })
  }

  const scanlines = new Uint8Array(h * (1 + w))
  const startColorIdx = hasFullTransparent ? 1 : 0
  for (let y = 0; y < h; y += 1) {
    const rowStart = y * (1 + w)
    scanlines[rowStart] = 0 // Filter type 0 (None)
    for (let x = 0; x < w; x += 1) {
      const off = (y * w + x) * 4
      const a = rgba[off + 3] ?? 0
      if (hasFullTransparent && a === 0) {
        scanlines[rowStart + 1 + x] = 0
        continue
      }
      const r = rgba[off] ?? 0
      const g = rgba[off + 1] ?? 0
      const b = rgba[off + 2] ?? 0
      const exact = colorMap.get(`${r},${g},${b},${a}`)
      if (exact !== undefined) {
        scanlines[rowStart + 1 + x] = exact
        continue
      }
      let bestIdx = Math.min(startColorIdx, colorList.length - 1)
      let bestDist = Infinity
      for (let ci = 0; ci < colorList.length; ci += 1) {
        const c = colorList[ci]!
        const dist =
          (c.r - r) ** 2 +
          (c.g - g) ** 2 +
          (c.b - b) ** 2 +
          ((c.a - a) ** 2) * 2
        if (dist < bestDist) {
          bestDist = dist
          bestIdx = ci
        }
      }
      scanlines[rowStart + 1 + x] = bestIdx
    }
  }

  const ihdr = new Uint8Array(13)
  const ihdrView = new DataView(ihdr.buffer)
  ihdrView.setUint32(0, w, false)
  ihdrView.setUint32(4, h, false)
  ihdr[8] = 8 // Bit depth 8
  ihdr[9] = 3 // Color Type 3 (Indexed)
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const plte = new Uint8Array(colorList.length * 3)
  let lastAlphaIdx = -1
  for (let i = 0; i < colorList.length; i += 1) {
    const c = colorList[i]!
    plte[i * 3] = c.r
    plte[i * 3 + 1] = c.g
    plte[i * 3 + 2] = c.b
    if (c.a < 255) lastAlphaIdx = i
  }

  const idatPayload = zlibCompress(scanlines)

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const chunks: Uint8Array[] = [
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('PLTE', plte),
  ]
  if (lastAlphaIdx >= 0) {
    const trnsTable = new Uint8Array(lastAlphaIdx + 1)
    for (let i = 0; i <= lastAlphaIdx; i += 1) {
      trnsTable[i] = colorList[i]!.a
    }
    chunks.push(makePngChunk('tRNS', trnsTable))
  }
  chunks.push(makePngChunk('IDAT', idatPayload))
  chunks.push(makePngChunk('IEND', new Uint8Array(0)))

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0)
  const png = new Uint8Array(totalLen)
  let pos = 0
  for (const chunk of chunks) {
    png.set(chunk, pos)
    pos += chunk.length
  }
  return png
}

/**
 * Encodes an RGBA pixel buffer as a true PNG Color Type 6 (RGBA, 8-bit) file
 * without requiring DOM Canvas APIs.
 */
export function encodeRgbaPngBytes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const ihdr = new Uint8Array(13)
  const ihdrView = new DataView(ihdr.buffer)
  ihdrView.setUint32(0, w, false)
  ihdrView.setUint32(4, h, false)
  ihdr[8] = 8 // Bit depth 8
  ihdr[9] = 6 // Color Type 6 (RGBA)
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const stride = w * 4
  const scanlines = new Uint8Array(h * (1 + stride))
  for (let y = 0; y < h; y += 1) {
    const rowStart = y * (1 + stride)
    scanlines[rowStart] = 0 // Filter type 0 (None)
    const srcStart = y * stride
    const available = Math.min(stride, Math.max(0, rgba.length - srcStart))
    if (available > 0) {
      scanlines.set(rgba.subarray(srcStart, srcStart + available), rowStart + 1)
    }
  }

  const idatPayload = zlibCompress(scanlines)
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const chunks: Uint8Array[] = [
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idatPayload),
    makePngChunk('IEND', new Uint8Array(0)),
  ]
  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0)
  const png = new Uint8Array(totalLen)
  let pos = 0
  for (const chunk of chunks) {
    png.set(chunk, pos)
    pos += chunk.length
  }
  return png
}

function pngPaeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

/**
 * Pure-TypeScript decoder for 8-bit non-interlaced PNGs (Grayscale, RGB, Indexed PLTE/tRNS,
 * Grayscale+Alpha, RGBA). Returns width, height, and RGBA8 pixel buffer.
 */
export function decodePngRgbaBytes(bytes: Uint8Array): {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
} {
  if (
    bytes.length < 33 ||
    bytes[0] !== 137 ||
    bytes[1] !== 80 ||
    bytes[2] !== 78 ||
    bytes[3] !== 71 ||
    bytes[4] !== 13 ||
    bytes[5] !== 10 ||
    bytes[6] !== 26 ||
    bytes[7] !== 10
  ) {
    throw new Error('Invalid PNG signature')
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  let plte: Uint8Array | null = null
  let trns: Uint8Array | null = null
  const idatChunks: Uint8Array[] = []

  let pos = 8
  while (pos + 12 <= bytes.length) {
    const chunkLen = view.getUint32(pos, false)
    const type = String.fromCharCode(bytes[pos + 4]!, bytes[pos + 5]!, bytes[pos + 6]!, bytes[pos + 7]!)
    const dataStart = pos + 8
    const dataEnd = Math.min(bytes.length, dataStart + chunkLen)
    const chunkData = bytes.subarray(dataStart, dataEnd)
    pos = dataEnd + 4

    if (type === 'IHDR' && chunkData.length >= 13) {
      const hv = new DataView(chunkData.buffer, chunkData.byteOffset, chunkData.byteLength)
      width = hv.getUint32(0, false)
      height = hv.getUint32(4, false)
      bitDepth = chunkData[8] ?? 8
      colorType = chunkData[9] ?? 6
      interlace = chunkData[12] ?? 0
    } else if (type === 'PLTE') {
      plte = chunkData
    } else if (type === 'tRNS') {
      trns = chunkData
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData)
    } else if (type === 'IEND') {
      break
    }
  }

  if (width <= 0 || height <= 0 || idatChunks.length === 0) {
    throw new Error('Invalid PNG structure')
  }
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, interlace=${interlace})`)
  }

  const channels =
    colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0
  if (channels === 0) {
    throw new Error(`Unsupported PNG color type ${colorType}`)
  }

  const totalIdat = idatChunks.reduce((s, c) => s + c.length, 0)
  const compressed = new Uint8Array(totalIdat)
  let cOff = 0
  for (const part of idatChunks) {
    compressed.set(part, cOff)
    cOff += part.length
  }
  const raw = zlibDecompress(compressed)
  const bpp = channels
  const stride = width * bpp
  const recon = new Uint8Array(height * stride)

  for (let y = 0; y < height; y += 1) {
    const srcRow = y * (1 + stride)
    if (srcRow >= raw.length) break
    const filter = raw[srcRow] ?? 0
    const dstRow = y * stride
    const prevRow = (y - 1) * stride
    for (let x = 0; x < stride; x += 1) {
      const filt = raw[srcRow + 1 + x] ?? 0
      const a = x >= bpp ? (recon[dstRow + x - bpp] ?? 0) : 0
      const b = y > 0 ? (recon[prevRow + x] ?? 0) : 0
      const c = y > 0 && x >= bpp ? (recon[prevRow + x - bpp] ?? 0) : 0
      let val = filt
      if (filter === 1) val = (filt + a) & 0xff
      else if (filter === 2) val = (filt + b) & 0xff
      else if (filter === 3) val = (filt + Math.floor((a + b) / 2)) & 0xff
      else if (filter === 4) val = (filt + pngPaeth(a, b, c)) & 0xff
      recon[dstRow + x] = val
    }
  }

  const out = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    const o = i * 4
    if (colorType === 6) {
      out[o] = recon[o] ?? 0
      out[o + 1] = recon[o + 1] ?? 0
      out[o + 2] = recon[o + 2] ?? 0
      out[o + 3] = recon[o + 3] ?? 255
    } else if (colorType === 2) {
      const s = i * 3
      const r = recon[s] ?? 0
      const g = recon[s + 1] ?? 0
      const b = recon[s + 2] ?? 0
      const isTrnsKey =
        trns !== null &&
        trns.length >= 6 &&
        r === ((trns[1] ?? 0) & 0xff) &&
        g === ((trns[3] ?? 0) & 0xff) &&
        b === ((trns[5] ?? 0) & 0xff)
      out[o] = r
      out[o + 1] = g
      out[o + 2] = b
      out[o + 3] = isTrnsKey ? 0 : 255
    } else if (colorType === 3) {
      const idx = recon[i] ?? 0
      out[o] = plte?.[idx * 3] ?? 0
      out[o + 1] = plte?.[idx * 3 + 1] ?? 0
      out[o + 2] = plte?.[idx * 3 + 2] ?? 0
      out[o + 3] = trns && idx < trns.length ? (trns[idx] ?? 255) : 255
    } else if (colorType === 4) {
      const s = i * 2
      const v = recon[s] ?? 0
      out[o] = v
      out[o + 1] = v
      out[o + 2] = v
      out[o + 3] = recon[s + 1] ?? 255
    } else {
      const v = recon[i] ?? 0
      const isTrnsGray = trns !== null && trns.length >= 2 && v === ((trns[1] ?? 0) & 0xff)
      out[o] = v
      out[o + 1] = v
      out[o + 2] = v
      out[o + 3] = isTrnsGray ? 0 : 255
    }
  }

  return { width, height, pixels: out }
}

// ============================================================================
// Packed Sprite Sheet Layout & Multi-Engine JSON Metadata (Unity/Godot/Aseprite)
// ============================================================================

export type SpriteSheetMetadataFormat = 'pxlb' | 'aseprite' | 'unity' | 'godot'

export interface PackedSheetFramePlacement {
  readonly frameIndex: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly trimX: number
  readonly trimY: number
  readonly sourceW: number
  readonly sourceH: number
}

function findOpaqueBounds(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } {
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if ((rgba[(y * w + x) * 4 + 3] ?? 0) > 0) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, w: 1, h: 1 }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
}

/** Shelf-packs trimmed frame rectangles into a compact atlas and blits into a single RGBA buffer. */
export function packSpriteSheetFrames(
  frames: readonly Uint8ClampedArray[],
  frameWidth: number,
  frameHeight: number,
  outerPadding = 0,
  innerPadding = 0,
): { pixels: Uint8ClampedArray; width: number; height: number; placements: PackedSheetFramePlacement[] } {
  const padOut = Math.max(0, Math.round(outerPadding))
  const padIn = Math.max(0, Math.round(innerPadding))
  const items = frames.map((rgba, idx) => {
    const b = findOpaqueBounds(rgba, frameWidth, frameHeight)
    return { idx, rgba, trim: b }
  })
  const sorted = [...items].sort((a, b) => b.trim.h - a.trim.h || b.trim.w - a.trim.w)

  const totalArea = sorted.reduce(
    (sum, it) => sum + (it.trim.w + padIn) * (it.trim.h + padIn),
    0,
  )
  const maxItemW = sorted.reduce((m, it) => Math.max(m, it.trim.w), 1)
  const targetWidth = Math.max(maxItemW, Math.ceil(Math.sqrt(Math.max(1, totalArea)) * 1.15))

  let curX = padOut
  let curY = padOut
  let shelfH = 0
  let maxUsedW = padOut
  const placementsByIndex = new Map<number, PackedSheetFramePlacement>()

  for (const it of sorted) {
    if (curX > padOut && curX + it.trim.w + padOut > targetWidth + padOut * 2) {
      curX = padOut
      curY += shelfH + padIn
      shelfH = 0
    }
    placementsByIndex.set(it.idx, {
      frameIndex: it.idx,
      x: curX,
      y: curY,
      w: it.trim.w,
      h: it.trim.h,
      trimX: it.trim.x,
      trimY: it.trim.y,
      sourceW: frameWidth,
      sourceH: frameHeight,
    })
    maxUsedW = Math.max(maxUsedW, curX + it.trim.w + padOut)
    shelfH = Math.max(shelfH, it.trim.h)
    curX += it.trim.w + padIn
  }

  const sheetW = Math.max(1, maxUsedW)
  const sheetH = Math.max(1, curY + shelfH + padOut)
  const out = new Uint8ClampedArray(sheetW * sheetH * 4)

  const placements: PackedSheetFramePlacement[] = []
  for (let i = 0; i < frames.length; i += 1) {
    const p = placementsByIndex.get(i)!
    placements.push(p)
    const src = frames[i]!
    for (let sy = 0; sy < p.h; sy += 1) {
      for (let sx = 0; sx < p.w; sx += 1) {
        const sOff = ((p.trimY + sy) * frameWidth + (p.trimX + sx)) * 4
        const dOff = ((p.y + sy) * sheetW + (p.x + sx)) * 4
        out[dOff] = src[sOff] ?? 0
        out[dOff + 1] = src[sOff + 1] ?? 0
        out[dOff + 2] = src[sOff + 2] ?? 0
        out[dOff + 3] = src[sOff + 3] ?? 0
      }
    }
  }

  return { pixels: out, width: sheetW, height: sheetH, placements }
}

export interface SheetMetadataFrameEntry {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly trimX: number
  readonly trimY: number
  readonly sourceW: number
  readonly sourceH: number
  readonly durationMs: number
}

export function buildExtendedSpriteSheetMetadata(
  format: SpriteSheetMetadataFormat,
  title: string,
  sheetWidth: number,
  sheetHeight: number,
  entries: readonly SheetMetadataFrameEntry[],
  scale: number,
): string {
  const safeName = title.trim().replace(/\s+/g, '_') || 'sprite'
  if (format === 'aseprite') {
    const framesObj: Record<string, unknown> = {}
    entries.forEach((f, idx) => {
      framesObj[`${safeName} ${idx}.aseprite`] = {
        frame: { x: f.x * scale, y: f.y * scale, w: f.w * scale, h: f.h * scale },
        rotated: false,
        trimmed: f.w !== f.sourceW || f.h !== f.sourceH,
        spriteSourceSize: {
          x: f.trimX * scale,
          y: f.trimY * scale,
          w: f.w * scale,
          h: f.h * scale,
        },
        sourceSize: { w: f.sourceW * scale, h: f.sourceH * scale },
        duration: f.durationMs,
      }
    })
    return JSON.stringify(
      {
        frames: framesObj,
        meta: {
          app: 'PXLB Studio',
          version: '1.0',
          format: 'RGBA8888',
          size: { w: sheetWidth * scale, h: sheetHeight * scale },
          scale: '1',
        },
      },
      null,
      2,
    )
  }

  if (format === 'unity') {
    const fullH = sheetHeight * scale
    return JSON.stringify(
      {
        spriteSheet: {
          textureName: safeName,
          textureWidth: sheetWidth * scale,
          textureHeight: fullH,
          sprites: entries.map((f, idx) => ({
            name: `${safeName}_${idx}`,
            rect: {
              x: f.x * scale,
              y: fullH - (f.y + f.h) * scale,
              width: f.w * scale,
              height: f.h * scale,
            },
            pivot: { x: 0.5, y: 0.5 },
            border: { x: 0, y: 0, z: 0, w: 0 },
          })),
        },
      },
      null,
      2,
    )
  }

  if (format === 'godot') {
    const avgMs =
      entries.reduce((sum, f) => sum + f.durationMs, 0) / Math.max(1, entries.length)
    return JSON.stringify(
      {
        resourceType: 'SpriteFrames',
        title,
        atlasSize: { w: sheetWidth * scale, h: sheetHeight * scale },
        animations: [
          {
            name: 'default',
            loop: true,
            speed: Math.round((1000 / Math.max(16, avgMs)) * 100) / 100,
            frames: entries.map((f, idx) => ({
              name: `${safeName}_${idx}`,
              region: { x: f.x * scale, y: f.y * scale, w: f.w * scale, h: f.h * scale },
              margin: {
                x: f.trimX * scale,
                y: f.trimY * scale,
                w: Math.max(0, (f.sourceW - f.w) * scale),
                h: Math.max(0, (f.sourceH - f.h) * scale),
              },
              duration: Math.max(0.1, Number((f.durationMs / Math.max(16, avgMs)).toFixed(3))),
            })),
          },
        ],
      },
      null,
      2,
    )
  }

  const pxlbFrames: Record<string, { x: number; y: number; w: number; h: number; duration: number }> = {}
  entries.forEach((f, idx) => {
    pxlbFrames[`frame_${idx}`] = {
      x: f.x * scale,
      y: f.y * scale,
      w: f.w * scale,
      h: f.h * scale,
      duration: f.durationMs,
    }
  })
  return JSON.stringify({ meta: { app: 'PXLB Studio', title, scale }, frames: pxlbFrames }, null, 2)
}

// ============================================================================
// Palette Export (.gpl / .pal / PNG grid) & Extraction from RGBA Images
// ============================================================================

export function exportGplPalette(colors: readonly string[], name = 'PXLB Palette'): string {
  const lines = [
    'GIMP Palette',
    `Name: ${name}`,
    'Columns: 8',
    '# Exported from PXLB Studio',
  ]
  for (const hex of colors) {
    const { r, g, b } = hexToRgb(hex)
    lines.push(`${String(r).padStart(3, ' ')} ${String(g).padStart(3, ' ')} ${String(b).padStart(3, ' ')}\t${hex.toUpperCase()}`)
  }
  return lines.join('\n') + '\n'
}

export function exportPalPalette(colors: readonly string[]): string {
  const lines = ['JASC-PAL', '0100', String(colors.length)]
  for (const hex of colors) {
    const { r, g, b } = hexToRgb(hex)
    lines.push(`${r} ${g} ${b}`)
  }
  return lines.join('\n') + '\n'
}

export function extractPaletteFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxColors = 256,
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const total = width * height
  for (let i = 0; i < total; i += 1) {
    const off = i * 4
    if ((rgba[off + 3] ?? 0) < 128) continue
    const hex = rgbToHex(rgba[off] ?? 0, rgba[off + 1] ?? 0, rgba[off + 2] ?? 0)
    if (!seen.has(hex)) {
      seen.add(hex)
      out.push(hex)
      if (out.length >= maxColors) break
    }
  }
  return out
}

export function encodePaletteGridRgba(
  colors: readonly string[],
  swatchSize = 16,
  columns = 16,
): { pixels: Uint8ClampedArray; width: number; height: number } {
  const count = Math.max(1, colors.length)
  const cols = Math.min(count, Math.max(1, columns))
  const rows = Math.max(1, Math.ceil(count / cols))
  const w = cols * swatchSize
  const h = rows * swatchSize
  const out = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < colors.length; i += 1) {
    const { r, g, b } = hexToRgb(colors[i]!)
    const gx = (i % cols) * swatchSize
    const gy = Math.floor(i / cols) * swatchSize
    for (let py = 0; py < swatchSize; py += 1) {
      for (let px = 0; px < swatchSize; px += 1) {
        const off = ((gy + py) * w + (gx + px)) * 4
        out[off] = r
        out[off + 1] = g
        out[off + 2] = b
        out[off + 3] = 255
      }
    }
  }
  return { pixels: out, width: w, height: h }
}

// ============================================================================
// Custom Brush (.pxbr) & Custom Object (.pxpc) Binary Codecs
// ============================================================================

export interface SerializedStampEntry {
  readonly id: string
  readonly name: string
  readonly width: number
  readonly height: number
  readonly pixels: readonly (string | null)[]
  readonly collection?: string
  readonly spacingMode?: 'continuous' | 'aligned'
  readonly spacingPx?: number
}

const enc = new TextEncoder()
const dec = new TextDecoder('utf-8')

export function encodeTaggedJsonBytes(magic: string, payload: unknown): Uint8Array {
  const body = zlibCompress(enc.encode(JSON.stringify(payload)))
  const out = new Uint8Array(8 + body.length)
  out[0] = magic.charCodeAt(0)
  out[1] = magic.charCodeAt(1)
  out[2] = magic.charCodeAt(2)
  out[3] = magic.charCodeAt(3)
  new DataView(out.buffer).setUint32(4, 1, true) // version 1
  out.set(body, 8)
  return out
}

export function decodeTaggedJsonBytes(bytes: Uint8Array, expectedMagic: string): unknown {
  if (bytes.length >= 8) {
    const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)
    if (magic === expectedMagic) {
      const raw = zlibDecompress(bytes.subarray(8))
      return JSON.parse(dec.decode(raw))
    }
  }
  // Also tolerate plain UTF-8 JSON exports
  return JSON.parse(dec.decode(bytes))
}

export interface ZipArchiveEntry {
  readonly name: string
  readonly data: Uint8Array
}

export function encodeZipArchive(entries: readonly ZipArchiveEntry[]): Uint8Array {
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let localOffset = 0

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name)
    const data = entry.data
    const sum = crc32(data)

    const localHeader = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(localHeader.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true) // UTF-8 filename flag
    lv.setUint16(8, 0, true) // Store (no compression)
    lv.setUint16(10, 0, true)
    lv.setUint16(12, 0x0021, true)
    lv.setUint32(14, sum, true)
    lv.setUint32(18, data.length >>> 0, true)
    lv.setUint32(22, data.length >>> 0, true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    localHeader.set(nameBytes, 30)

    localParts.push(localHeader, data)

    const cdHeader = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(cdHeader.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, 0, true)
    cv.setUint16(14, 0x0021, true)
    cv.setUint32(16, sum, true)
    cv.setUint32(20, data.length >>> 0, true)
    cv.setUint32(24, data.length >>> 0, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, localOffset >>> 0, true)
    cdHeader.set(nameBytes, 46)

    centralParts.push(cdHeader)
    localOffset += localHeader.length + data.length
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, centralSize >>> 0, true)
  ev.setUint32(16, localOffset >>> 0, true)
  ev.setUint16(20, 0, true)

  const totalSize = localOffset + centralSize + eocd.length
  const out = new Uint8Array(totalSize)
  let pos = 0
  for (const part of localParts) {
    out.set(part, pos)
    pos += part.length
  }
  for (const part of centralParts) {
    out.set(part, pos)
    pos += part.length
  }
  out.set(eocd, pos)
  return out
}

export interface ZipDecodeLimits {
  readonly maxEntries?: number
  readonly maxTotalBytes?: number
  readonly maxEntryBytes?: number
}

export function decodeZipArchive(bytes: Uint8Array, limits?: ZipDecodeLimits): ZipArchiveEntry[] {
  if (bytes.length < 22) throw new Error('Invalid ZIP archive: too short')
  const maxEntries = limits?.maxEntries ?? 1024
  const maxTotalBytes = limits?.maxTotalBytes ?? 64 * 1024 * 1024
  const maxEntryBytes = limits?.maxEntryBytes ?? 16 * 1024 * 1024
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocdOffset = -1
  const minSearch = Math.max(0, bytes.length - 22 - 65535)
  for (let i = bytes.length - 22; i >= minSearch; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP archive: missing EOCD')

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  if (totalEntries > maxEntries) {
    throw new Error(`ZIP archive exceeds maximum entry limit (${maxEntries})`)
  }
  const cdOffset = view.getUint32(eocdOffset + 16, true)
  if (cdOffset > eocdOffset) throw new Error('Invalid ZIP archive: corrupt central directory offset')
  const entries: ZipArchiveEntry[] = []
  let pos = cdOffset
  let totalDecompressed = 0

  for (let i = 0; i < totalEntries && pos + 46 <= eocdOffset; i += 1) {
    if (view.getUint32(pos, true) !== 0x02014b50) {
      throw new Error('Invalid ZIP archive: corrupt central directory entry')
    }
    const method = view.getUint16(pos + 10, true)
    const expectedCrc = view.getUint32(pos + 16, true)
    const compSize = view.getUint32(pos + 20, true)
    const uncompSize = view.getUint32(pos + 24, true)
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    const localHeaderOff = view.getUint32(pos + 42, true)
    if (pos + 46 + nameLen + extraLen + commentLen > eocdOffset) {
      throw new Error('Invalid ZIP archive: truncated central directory entry')
    }
    const name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen))
    pos += 46 + nameLen + extraLen + commentLen

    if (method !== 0 && method !== 8) {
      throw new Error(`Unsupported ZIP compression method (${method}) for ${name}`)
    }
    if (uncompSize > maxEntryBytes || totalDecompressed + uncompSize > maxTotalBytes) {
      throw new Error(`ZIP archive exceeds decompressed size limit for ${name}`)
    }
    if (localHeaderOff + 30 > bytes.length || view.getUint32(localHeaderOff, true) !== 0x04034b50) {
      throw new Error(`Invalid ZIP archive: missing local header for ${name}`)
    }
    const localNameLen = view.getUint16(localHeaderOff + 26, true)
    const localExtraLen = view.getUint16(localHeaderOff + 28, true)
    const dataStart = localHeaderOff + 30 + localNameLen + localExtraLen
    if (dataStart + compSize > bytes.length) {
      throw new Error(`Invalid ZIP archive: truncated payload for ${name}`)
    }
    const rawData = bytes.subarray(dataStart, dataStart + compSize)
    const remainingBudget = Math.min(maxEntryBytes, maxTotalBytes - totalDecompressed)
    const data =
      method === 8 ? deflateRawDecompress(rawData, 0, remainingBudget) : new Uint8Array(rawData)
    if (data.length > remainingBudget) {
      throw new Error(`ZIP archive exceeds decompressed size limit for ${name}`)
    }
    totalDecompressed += data.length
    if (crc32(data) !== expectedCrc) {
      throw new Error(`Invalid ZIP archive: CRC mismatch for ${name}`)
    }
    entries.push({ name, data })
  }

  return entries
}

export function encodePxbrBytes(brushes: readonly SerializedStampEntry[]): Uint8Array {
  return encodeTaggedJsonBytes('PXBR', { version: 1, brushes })
}

export function decodePxbrBytes(bytes: Uint8Array): SerializedStampEntry[] {
  const parsed = decodeTaggedJsonBytes(bytes, 'PXBR') as { brushes?: SerializedStampEntry[] } | SerializedStampEntry[]
  const list = Array.isArray(parsed) ? parsed : (parsed.brushes ?? [])
  return list
    .filter((b) => b && typeof b.width === 'number' && typeof b.height === 'number' && Array.isArray(b.pixels))
    .map((b, idx) => ({
      id: b.id || `cbrush-${Date.now()}-${idx}`,
      name: b.name || `Brush ${idx + 1}`,
      width: Math.max(1, b.width),
      height: Math.max(1, b.height),
      pixels: b.pixels,
      ...(b.collection ? { collection: b.collection } : {}),
      ...(b.spacingMode ? { spacingMode: b.spacingMode } : {}),
      ...(b.spacingPx !== undefined ? { spacingPx: b.spacingPx } : {}),
    }))
}

export function encodePxpcBytes(objects: readonly SerializedStampEntry[]): Uint8Array {
  return encodeTaggedJsonBytes('PXPC', { version: 1, objects })
}

export function decodePxpcBytes(bytes: Uint8Array): SerializedStampEntry[] {
  const parsed = decodeTaggedJsonBytes(bytes, 'PXPC') as { objects?: SerializedStampEntry[] } | SerializedStampEntry[]
  const list = Array.isArray(parsed) ? parsed : (parsed.objects ?? [])
  return list
    .filter((o) => o && typeof o.width === 'number' && typeof o.height === 'number' && Array.isArray(o.pixels))
    .map((o, idx) => ({
      id: o.id || `cobj-${Date.now()}-${idx}`,
      name: o.name || `Object ${idx + 1}`,
      collection: o.collection || 'Default',
      width: Math.max(1, o.width),
      height: Math.max(1, o.height),
      pixels: o.pixels,
    }))
}

// ============================================================================
// .aseprite Binary Encoder & Decoder (Header 0xA5E0, Frames 0xF1FA)
// ============================================================================

const ASE_BLEND_TO_CODE: Readonly<Record<string, number>> = {
  normal: 0,
  multiply: 1,
  screen: 2,
  overlay: 3,
  darken: 4,
  lighten: 5,
  'color-dodge': 6,
  'color-burn': 7,
  'hard-light': 8,
  'soft-light': 9,
  difference: 10,
  exclusion: 11,
  hue: 12,
  saturation: 13,
  color: 14,
  luminosity: 15,
}

const ASE_CODE_TO_BLEND: readonly BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
]

class LeWriter {
  private buf: Uint8Array
  private view: DataView
  pos = 0

  constructor(cap = 4096) {
    this.buf = new Uint8Array(cap)
    this.view = new DataView(this.buf.buffer)
  }

  private ensure(n: number): void {
    if (this.pos + n <= this.buf.length) return
    let nextCap = this.buf.length * 2
    while (nextCap < this.pos + n) nextCap *= 2
    const next = new Uint8Array(nextCap)
    next.set(this.buf.subarray(0, this.pos))
    this.buf = next
    this.view = new DataView(this.buf.buffer)
  }

  u8(v: number): void {
    this.ensure(1)
    this.buf[this.pos++] = v & 0xff
  }

  u16(v: number): void {
    this.ensure(2)
    this.view.setUint16(this.pos, v & 0xffff, true)
    this.pos += 2
  }

  i16(v: number): void {
    this.ensure(2)
    this.view.setInt16(this.pos, v, true)
    this.pos += 2
  }

  u32(v: number): void {
    this.ensure(4)
    this.view.setUint32(this.pos, v >>> 0, true)
    this.pos += 4
  }

  i32(v: number): void {
    this.ensure(4)
    this.view.setInt32(this.pos, v | 0, true)
    this.pos += 4
  }

  zeros(n: number): void {
    this.ensure(n)
    this.buf.fill(0, this.pos, this.pos + n)
    this.pos += n
  }

  bytes(b: Uint8Array): void {
    this.ensure(b.length)
    this.buf.set(b, this.pos)
    this.pos += b.length
  }

  str(s: string): void {
    const b = enc.encode(s)
    this.u16(b.length)
    this.bytes(b)
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.pos)
  }
}

function makeAseChunk(chunkType: number, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(6 + body.length)
  const v = new DataView(out.buffer)
  v.setUint32(0, out.length, true)
  v.setUint16(4, chunkType, true)
  out.set(body, 6)
  return out
}

function flattenLayerHierarchyForAse(
  doc: ProjectDocument,
): { layer: LayerNode; childLevel: number }[] {
  const list: { layer: LayerNode; childLevel: number }[] = []
  const visit = (ids: readonly Id[], depth: number) => {
    for (const id of ids) {
      const layer = doc.layers[id]
      if (layer === undefined) continue
      list.push({ layer, childLevel: depth })
      if (layer.kind === 'group') {
        visit(layer.children, depth + 1)
      }
    }
  }
  visit(doc.rootLayerIds, 0)
  return list
}

function computeRgbaHashLocal(pixels: Uint8ClampedArray | Uint8Array): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b1
  for (let i = 0; i < pixels.length; i += 1) {
    const b = pixels[i]!
    h1 ^= b
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= b + (i & 0xff)
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

function base64ToBytesPng(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64
  const bin = atob(clean.trim())
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

function bytesToBase64Png(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

export function encodeAsepriteBytes(doc: ProjectDocument): Uint8Array {
  const isIndexed = doc.colorMode === 'indexed8'
  const flatLayers = flattenLayerHierarchyForAse(doc)
  const w = doc.canvas.width
  const h = doc.canvas.height
  const fileWriter = new LeWriter(8192)

  const tilesetsList = doc.tilesets ? Object.values(doc.tilesets) : []
  const hasTilemap =
    doc.tilemap !== undefined &&
    doc.tilemap.layers.length > 0 &&
    tilesetsList.length > 0

  // Reserve 128-byte header
  fileWriter.zeros(128)

  doc.frames.forEach((frame, frameIdx) => {
    const chunks: Uint8Array[] = []
    if (frameIdx === 0) {
      // Palette chunk 0x2019
      const pw = new LeWriter(1024)
      const count = doc.palette.colors.length
      pw.u32(count)
      pw.u32(0)
      pw.u32(Math.max(0, count - 1))
      pw.zeros(8)
      for (const hex of doc.palette.colors) {
        const { r, g, b } = hexToRgb(hex)
        pw.u16(0) // no entry name
        pw.u8(r)
        pw.u8(g)
        pw.u8(b)
        pw.u8(255)
      }
      chunks.push(makeAseChunk(0x2019, pw.toUint8Array()))

      // Tileset chunks 0x2023 for each tileset
      if (hasTilemap) {
        tilesetsList.forEach((ts, tsIdx) => {
          const defs = ts.definitions && ts.definitions.length > 0 ? ts.definitions : []
          const tileCount = Math.max(1, defs.length + 1)
          const tw = ts.tileWidth
          const th = ts.tileHeight
          const rawTileBytes = new Uint8Array(tileCount * tw * th * 4)

          const srcAsset = ts.sourceAssetId ? doc.tilesetSources?.[ts.sourceAssetId] : undefined
          let srcDecoded: { width: number; height: number; pixels: Uint8ClampedArray } | null = null
          if (srcAsset) {
            try {
              srcDecoded = decodePngRgbaBytes(base64ToBytesPng(srcAsset.pngBase64))
            } catch {
              // fallback
            }
          }

          defs.forEach((def, defIdx) => {
            const tileIndex = defIdx + 1
            const dstOffset = tileIndex * tw * th * 4
            if (srcDecoded) {
              for (let y = 0; y < th; y += 1) {
                for (let x = 0; x < tw; x += 1) {
                  const sx = def.x + x
                  const sy = def.y + y
                  if (sx >= 0 && sx < srcDecoded.width && sy >= 0 && sy < srcDecoded.height) {
                    const sOff = (sy * srcDecoded.width + sx) * 4
                    const dOff = dstOffset + (y * tw + x) * 4
                    rawTileBytes[dOff] = srcDecoded.pixels[sOff] ?? 0
                    rawTileBytes[dOff + 1] = srcDecoded.pixels[sOff + 1] ?? 0
                    rawTileBytes[dOff + 2] = srcDecoded.pixels[sOff + 2] ?? 0
                    rawTileBytes[dOff + 3] = srcDecoded.pixels[sOff + 3] ?? 0
                  }
                }
              }
            }
          })

          const twr = new LeWriter(rawTileBytes.length + 128)
          twr.u32(tsIdx)
          twr.u32(2 | 4) // include tiles (2) + zlib compressed (4)
          twr.u32(tileCount)
          twr.u16(tw)
          twr.u16(th)
          twr.i16(1) // baseIndex
          twr.zeros(14)
          twr.str(ts.name)
          const compressed = zlibCompress(rawTileBytes)
          twr.u32(compressed.length)
          twr.bytes(compressed)
          chunks.push(makeAseChunk(0x2023, twr.toUint8Array()))
        })
      }

      // Layer chunks 0x2004 for regular layers
      for (const { layer, childLevel } of flatLayers) {
        const lw = new LeWriter(128)
        let flags = 0
        if (layer.visible) flags |= 1
        if (!layer.locked) flags |= 2
        if (layer.alphaLock) flags |= 4
        lw.u16(flags)
        lw.u16(layer.kind === 'group' ? 1 : 0)
        lw.u16(childLevel)
        lw.u16(0)
        lw.u16(0)
        lw.u16(ASE_BLEND_TO_CODE[layer.blend] ?? 0)
        lw.u8(Math.round((layer.opacity / 100) * 255))
        lw.zeros(3)
        lw.str(layer.name)
        chunks.push(makeAseChunk(0x2004, lw.toUint8Array()))
      }

      const resolveTilemapLayerTsIndex = (tmLayer: TilemapLayer): number => {
        for (const chunk of Object.values(tmLayer.chunks)) {
          for (const cell of chunk.palette) {
            if (cell !== null) {
              const idx = tilesetsList.findIndex((ts) => ts.id === cell.tilesetId)
              if (idx >= 0) return idx
            }
          }
        }
        const activeIdx = tilesetsList.findIndex((ts) => ts.id === doc.tilemap?.activeTilesetId)
        return activeIdx >= 0 ? activeIdx : 0
      }

      // Layer chunks 0x2004 for tilemap layers (layerType = 2)
      if (hasTilemap) {
        for (const tmLayer of doc.tilemap!.layers) {
          const tsIdx = resolveTilemapLayerTsIndex(tmLayer)
          const lw = new LeWriter(128)
          let flags = 0
          if (tmLayer.visible) flags |= 1
          if (!tmLayer.locked) flags |= 2
          lw.u16(flags)
          lw.u16(2) // layerType 2 = Tilemap layer
          lw.u16(0)
          lw.u16(0)
          lw.u16(0)
          lw.u16(ASE_BLEND_TO_CODE[tmLayer.blend] ?? 0)
          lw.u8(Math.round((tmLayer.opacity / 100) * 255))
          lw.zeros(3)
          lw.str(tmLayer.name)
          lw.u32(tsIdx)
          chunks.push(makeAseChunk(0x2004, lw.toUint8Array()))
        }
      }

      // Tags chunk 0x2018
      const tags = doc.frames[0]?.tags ?? []
      if (tags.length > 0) {
        const tw = new LeWriter(512)
        tw.u16(tags.length)
        tw.zeros(8)
        for (const tag of tags) {
          tw.u16(tag.start)
          tw.u16(tag.end)
          tw.u8(tag.direction === 'reverse' ? 1 : tag.direction === 'ping-pong' ? 2 : 0)
          tw.u16(tag.loopCount ?? 0)
          tw.zeros(6)
          const { r, g, b } = hexToRgb(tag.color)
          tw.u8(r)
          tw.u8(g)
          tw.u8(b)
          tw.u8(0)
          tw.str(tag.label)
        }
        chunks.push(makeAseChunk(0x2018, tw.toUint8Array()))
      }

      const slices = doc.slices ?? []
      if (slices.length > 0) {
        const sw = new LeWriter(512)
        sw.u32(slices.length)
        for (const slice of slices) {
          sw.u32(1)
          sw.u32(0)
          sw.u32(0)
          sw.str(slice.name)
          sw.u32(0)
          sw.i32(slice.x)
          sw.i32(slice.y)
          sw.u32(slice.width)
          sw.u32(slice.height)
        }
        chunks.push(makeAseChunk(0x2022, sw.toUint8Array()))
      }
    }

    // Cel chunks 0x2005 for every non-group layer
    flatLayers.forEach(({ layer }, layerIdx) => {
      if (layer.kind === 'group') return
      const cel = Object.values(doc.cels).find(
        (c) => c.layerId === layer.id && c.frameId === frame.id,
      )
      const sourceCel = cel?.linkedFrom ? (doc.cels[cel.linkedFrom] ?? cel) : cel
      if (sourceCel === undefined) return
      const raw = new Uint8Array(w * h * (isIndexed ? 1 : 4))
      const bufData = sourceCel.buffer.data.toUint8Array()
      if (isIndexed) {
        if (sourceCel.buffer.kind === 'indexed8') {
          raw.set(bufData.subarray(0, raw.length))
        }
      } else if (sourceCel.buffer.kind === 'rgba8') {
        raw.set(bufData.subarray(0, raw.length))
      } else {
        for (let i = 0; i < w * h; i += 1) {
          const idx = bufData[i] ?? 0
          if (idx === 0) continue
          const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
          raw[i * 4] = rgb.r
          raw[i * 4 + 1] = rgb.g
          raw[i * 4 + 2] = rgb.b
          raw[i * 4 + 3] = 255
        }
      }
      const cw = new LeWriter(raw.length + 64)
      cw.u16(layerIdx)
      cw.i16(0)
      cw.i16(0)
      cw.u8(Math.round(((cel?.opacity ?? 100) / 100) * 255))
      cw.u16(2) // Compressed Image
      cw.i16(sourceCel.zIndexOverride ?? 0)
      cw.zeros(5)
      cw.u16(w)
      cw.u16(h)
      cw.bytes(zlibCompress(raw))
      chunks.push(makeAseChunk(0x2005, cw.toUint8Array()))
    })

    // Cel chunks 0x2005 for tilemap layers (celType = 3 on frame 0, linked celType = 1 on subsequent frames)
    if (hasTilemap) {
      doc.tilemap!.layers.forEach((tmLayer, tmIdx) => {
        const layerIdx = flatLayers.length + tmIdx
        if (frameIdx > 0) {
          const linkWriter = new LeWriter(32)
          linkWriter.u16(layerIdx)
          linkWriter.i16(0)
          linkWriter.i16(0)
          linkWriter.u8(Math.round((tmLayer.opacity / 100) * 255))
          linkWriter.u16(1) // celType 1 = Linked cel -> frame 0
          linkWriter.i16(0)
          linkWriter.zeros(5)
          linkWriter.u16(0)
          chunks.push(makeAseChunk(0x2005, linkWriter.toUint8Array()))
          return
        }
        const cw = doc.tilemap!.columns
        const ch = doc.tilemap!.rows
        const rawTileData = new Uint8Array(cw * ch * 4)
        const dv = new DataView(rawTileData.buffer)

        let layerTs = tilesetsList.find((t) => t.id === doc.tilemap?.activeTilesetId) ?? tilesetsList[0]
        outer: for (const chunk of Object.values(tmLayer.chunks)) {
          for (const cell of chunk.palette) {
            if (cell !== null) {
              const found = tilesetsList.find((t) => t.id === cell.tilesetId)
              if (found) {
                layerTs = found
                break outer
              }
            }
          }
        }
        const defs = layerTs?.definitions ?? []
        const defIndexMap = new Map<Id, number>()
        defs.forEach((d, idx) => defIndexMap.set(d.id, idx))

        for (let r = 0; r < ch; r += 1) {
          for (let c = 0; c < cw; c += 1) {
            const cell = getTilemapCellFromLayer(tmLayer, c, r, doc.tilemap!.chunkSize)
            if (cell === null) {
              dv.setUint32((r * cw + c) * 4, 0, true)
              continue
            }
            const defIdx = defIndexMap.get(cell.tileId)
            const tIndex = defIdx !== undefined ? defIdx + 1 : 1
            let val = tIndex & 0x1fffffff
            const has180 = cell.rotation === 180 || cell.rotation === 270
            const effFlipX = has180 ? !cell.flipX : cell.flipX
            const effFlipY = has180 ? !cell.flipY : cell.flipY
            const effDiag = cell.rotation === 90 || cell.rotation === 270
            if (effFlipX) val |= 0x80000000
            if (effFlipY) val |= 0x40000000
            if (effDiag) val |= 0x20000000
            dv.setUint32((r * cw + c) * 4, val >>> 0, true)
          }
        }

        const celWriter = new LeWriter(rawTileData.length + 64)
        celWriter.u16(layerIdx)
        celWriter.i16(0)
        celWriter.i16(0)
        celWriter.u8(Math.round((tmLayer.opacity / 100) * 255))
        celWriter.u16(3) // celType 3 = Tilemap cel
        celWriter.i16(0)
        celWriter.zeros(5)
        celWriter.u16(cw)
        celWriter.u16(ch)
        celWriter.u16(32) // bitsPerTile
        celWriter.u32(0x1fffffff)
        celWriter.u32(0x80000000)
        celWriter.u32(0x40000000)
        celWriter.u32(0x20000000)
        celWriter.zeros(10)
        celWriter.bytes(zlibCompress(rawTileData))
        chunks.push(makeAseChunk(0x2005, celWriter.toUint8Array()))
      })
    }

    const frameSize = 16 + chunks.reduce((s, c) => s + c.length, 0)
    fileWriter.u32(frameSize)
    fileWriter.u16(0xf1fa)
    fileWriter.u16(chunks.length < 0xffff ? chunks.length : 0xffff)
    fileWriter.u16(Math.max(20, Math.round(frame.durationMs)))
    fileWriter.zeros(2)
    fileWriter.u32(chunks.length)
    for (const c of chunks) fileWriter.bytes(c)
  })

  const out = fileWriter.toUint8Array()
  const hv = new DataView(out.buffer)
  hv.setUint32(0, out.length, true)
  hv.setUint16(4, 0xa5e0, true)
  hv.setUint16(6, doc.frames.length, true)
  hv.setUint16(8, w, true)
  hv.setUint16(10, h, true)
  hv.setUint16(12, isIndexed ? 8 : 32, true)
  hv.setUint32(14, 1, true) // Opacity valid flag
  hv.setUint16(18, Math.max(20, Math.round(doc.frames[0]?.durationMs ?? 100)), true)
  hv.setUint8(28, 0) // transparent index
  hv.setUint16(32, Math.min(256, doc.palette.colors.length), true)
  hv.setUint8(34, 1)
  hv.setUint8(35, 1)
  return out
}

export function decodeAsepritePalette(bytes: Uint8Array): string[] {
  if (bytes.length < 128) return []
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint16(4, true) !== 0xa5e0) return []
  const frameCount = view.getUint16(6, true)
  let pos = 128
  const colors: string[] = []
  for (let f = 0; f < frameCount && pos + 16 <= bytes.length; f += 1) {
    const fSize = view.getUint32(pos, true)
    const fMagic = view.getUint16(pos + 4, true)
    if (fMagic !== 0xf1fa) break
    const oldChunks = view.getUint16(pos + 6, true)
    const newChunks = view.getUint32(pos + 12, true)
    const chunkCount = newChunks !== 0 ? newChunks : oldChunks
    let cPos = pos + 16
    const fEnd = Math.min(bytes.length, pos + fSize)
    for (let c = 0; c < chunkCount && cPos + 6 <= fEnd; c += 1) {
      const cSize = view.getUint32(cPos, true)
      const cType = view.getUint16(cPos + 4, true)
      const cBody = cPos + 6
      if (cType === 0x2019 && cBody + 20 <= fEnd) {
        const count = view.getUint32(cBody, true)
        const first = view.getUint32(cBody + 4, true)
        const last = view.getUint32(cBody + 8, true)
        while (colors.length < count) colors.push('#000000')
        let ePos = cBody + 20
        for (let idx = first; idx <= last && ePos + 6 <= cPos + cSize; idx += 1) {
          const flags = view.getUint16(ePos, true)
          const r = bytes[ePos + 2]!
          const g = bytes[ePos + 3]!
          const b = bytes[ePos + 4]!
          ePos += 6
          if ((flags & 1) !== 0 && ePos + 2 <= cPos + cSize) {
            const nameLen = view.getUint16(ePos, true)
            ePos += 2 + nameLen
          }
          colors[idx] = rgbToHex(r, g, b)
        }
        return colors.slice(0, 256)
      }
      if (cType === 0x0004 && cBody + 2 <= fEnd && colors.length === 0) {
        const packetCount = view.getUint16(cBody, true)
        let pPos = cBody + 2
        for (let p = 0; p < packetCount && pPos + 2 <= cPos + cSize; p += 1) {
          const skip = bytes[pPos++]!
          const cntRaw = bytes[pPos++]!
          const cnt = cntRaw === 0 ? 256 : cntRaw
          for (let s = 0; s < skip; s += 1) colors.push('#000000')
          for (let k = 0; k < cnt && pPos + 3 <= cPos + cSize; k += 1) {
            colors.push(rgbToHex(bytes[pPos]!, bytes[pPos + 1]!, bytes[pPos + 2]!))
            pPos += 3
          }
        }
      }
      cPos += Math.max(6, cSize)
    }
    pos += Math.max(16, fSize)
  }
  return colors.slice(0, 256)
}

export function decodeAsepriteDocument(
  bytes: Uint8Array,
  titleHint = 'Imported Aseprite',
  warnings?: string[],
): ProjectDocument {
  if (bytes.length < 128) throw new Error('Invalid .aseprite file: too short')
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (v.getUint16(4, true) !== 0xa5e0) throw new Error('Invalid .aseprite magic header')
  const frameCount = Math.max(1, v.getUint16(6, true))
  const width = importedCanvasEdge(v.getUint16(8, true))
  const height = importedCanvasEdge(v.getUint16(10, true))
  const depth = v.getUint16(12, true)
  const colorMode = depth === 8 ? 'indexed8' : 'rgba8'
  const transparentIdx = bytes[28] ?? 0
  const extractedPalette = decodeAsepritePalette(bytes)
  const paletteColors =
    extractedPalette.length >= 2
      ? extractedPalette
      : ['#ffffff', '#000000', '#3e63dd', '#30a46c', ...extractedPalette]
  const palette = {
    id: makeFmtId('pal'),
    colors: paletteColors,
    maxColors: 256,
    indexed: colorMode === 'indexed8',
  }

  interface ParsedAseLayer {
    id: string
    name: string
    isGroup: boolean
    isTilemap: boolean
    tilesetIndex: number | null
    childLevel: number
    visible: boolean
    locked: boolean
    alphaLock: boolean
    blend: BlendMode
    opacity: number
  }
  const aseLayers: ParsedAseLayer[] = []
  const aseFrames: { id: string; durationMs: number }[] = []
  const aseTags: FrameTag[] = []
  const aseSlices: NonNullable<ProjectDocument['slices']>[number][] = []

  interface ParsedAseTileset {
    id: number
    name: string
    tileWidth: number
    tileHeight: number
    tileCount: number
    baseIndex: number
    tilesRgba: Uint8Array | null
  }
  const aseTilesets = new Map<number, ParsedAseTileset>()

  interface ParsedAseTilemapCel {
    layerIndex: number
    frameIndex: number
    x: number
    y: number
    columns: number
    rows: number
    bitsPerTile: number
    tileMask: number
    flipXMask: number
    flipYMask: number
    flipDMask: number
    rawTiles: Uint8Array
  }
  const aseTilemapCels: ParsedAseTilemapCel[] = []

  interface ParsedAseCel {
    layerIndex: number
    frameIndex: number
    x: number
    y: number
    w: number
    h: number
    opacity: number
    zIndexOverride: number | null
    linkedToFrame: number | null
    rawPixels: Uint8Array | null
  }
  const aseCels: ParsedAseCel[] = []

  let pos = 128
  for (let f = 0; f < frameCount && pos + 16 <= bytes.length; f += 1) {
    const fSize = v.getUint32(pos, true)
    const fMagic = v.getUint16(pos + 4, true)
    if (fMagic !== 0xf1fa) break
    const oldChunks = v.getUint16(pos + 6, true)
    const durationMs = Math.max(20, v.getUint16(pos + 8, true) || 100)
    const newChunks = v.getUint32(pos + 12, true)
    const chunkCount = newChunks !== 0 ? newChunks : oldChunks
    aseFrames.push({ id: makeFmtId('frame'), durationMs })

    let cPos = pos + 16
    const fEnd = Math.min(bytes.length, pos + fSize)
    for (let c = 0; c < chunkCount && cPos + 6 <= fEnd; c += 1) {
      const cSize = v.getUint32(cPos, true)
      const cType = v.getUint16(cPos + 4, true)
      const b = cPos + 6
      const cEnd = Math.min(fEnd, cPos + cSize)

      if (cType === 0x2004 && b + 18 <= cEnd) {
        const flags = v.getUint16(b, true)
        const layerType = v.getUint16(b + 2, true)
        const childLevel = v.getUint16(b + 4, true)
        const blendCode = v.getUint16(b + 10, true)
        const opByte = bytes[b + 12] ?? 255
        const nameLen = v.getUint16(b + 16, true)
        const nameEnd = Math.min(cEnd, b + 18 + nameLen)
        const name = dec.decode(bytes.subarray(b + 18, nameEnd))
        const isTilemap = layerType === 2
        const tilesetIndex =
          isTilemap && nameEnd + 4 <= cEnd ? v.getUint32(nameEnd, true) : isTilemap ? 0 : null
        aseLayers.push({
          id: makeFmtId('layer'),
          name: name || `Layer ${aseLayers.length + 1}`,
          isGroup: layerType === 1,
          isTilemap,
          tilesetIndex,
          childLevel,
          visible: (flags & 1) !== 0,
          locked: (flags & 2) === 0,
          alphaLock: (flags & 4) !== 0,
          blend: ASE_CODE_TO_BLEND[blendCode] ?? 'normal',
          opacity: Math.round((opByte / 255) * 100),
        })
      } else if (cType === 0x2018 && b + 10 <= cEnd) {
        const tagCount = v.getUint16(b, true)
        let tPos = b + 10
        for (let ti = 0; ti < tagCount && tPos + 19 <= cEnd; ti += 1) {
          const start = v.getUint16(tPos, true)
          const end = v.getUint16(tPos + 2, true)
          const dirCode = bytes[tPos + 4]!
          const repeat = v.getUint16(tPos + 5, true)
          const tr = bytes[tPos + 13]!
          const tg = bytes[tPos + 14]!
          const tb = bytes[tPos + 15]!
          const nLen = v.getUint16(tPos + 17, true)
          const label = dec.decode(bytes.subarray(tPos + 19, Math.min(cEnd, tPos + 19 + nLen)))
          tPos += 19 + nLen
          const direction: TagDirection =
            dirCode === 1 ? 'reverse' : dirCode === 2 ? 'ping-pong' : 'forward'
          aseTags.push({
            id: makeFmtId('tag'),
            label: label || `Tag ${ti + 1}`,
            color: rgbToHex(tr, tg, tb),
            start: Math.max(0, start),
            end: Math.max(0, end),
            direction,
            loopCount: repeat,
          })
        }
      } else if (cType === 0x2005 && b + 16 <= cEnd) {
        const layerIndex = v.getUint16(b, true)
        const cx = v.getInt16(b + 2, true)
        const cy = v.getInt16(b + 4, true)
        const op = Math.round(((bytes[b + 6] ?? 255) / 255) * 100)
        const celType = v.getUint16(b + 7, true)
        const zIdx = v.getInt16(b + 9, true)
        if (celType === 1 && b + 18 <= cEnd) {
          const linkedToFrame = v.getUint16(b + 16, true)
          if (aseLayers[layerIndex]?.isTilemap) {
            const srcTileCel = aseTilemapCels.find(
              (c) => c.layerIndex === layerIndex && c.frameIndex === linkedToFrame,
            )
            if (srcTileCel) {
              aseTilemapCels.push({
                ...srcTileCel,
                frameIndex: f,
              })
            }
          } else {
            aseCels.push({
              layerIndex,
              frameIndex: f,
              x: cx,
              y: cy,
              w: 0,
              h: 0,
              opacity: op,
              zIndexOverride: zIdx !== 0 ? zIdx : null,
              linkedToFrame,
              rawPixels: null,
            })
          }
        } else if ((celType === 0 || celType === 2) && b + 20 <= cEnd) {
          const cw = v.getUint16(b + 16, true)
          const ch = v.getUint16(b + 18, true)
          const payload = bytes.subarray(b + 20, cEnd)
          const rawPixels = celType === 2 ? zlibDecompress(payload) : payload
          aseCels.push({
            layerIndex,
            frameIndex: f,
            x: cx,
            y: cy,
            w: cw,
            h: ch,
            opacity: op,
            zIndexOverride: zIdx !== 0 ? zIdx : null,
            linkedToFrame: null,
            rawPixels,
          })
        } else if (celType === 3 && b + 48 <= cEnd) {
          const cw = v.getUint16(b + 16, true)
          const ch = v.getUint16(b + 18, true)
          const bitsPerTile = v.getUint16(b + 20, true) || 32
          const tileMask = v.getUint32(b + 22, true)
          const flipXMask = v.getUint32(b + 26, true)
          const flipYMask = v.getUint32(b + 30, true)
          const flipDMask = v.getUint32(b + 34, true)
          try {
            const payload = bytes.subarray(b + 48, cEnd)
            const rawTiles = zlibDecompress(payload)
            aseTilemapCels.push({
              layerIndex,
              frameIndex: f,
              x: cx,
              y: cy,
              columns: cw,
              rows: ch,
              bitsPerTile,
              tileMask,
              flipXMask,
              flipYMask,
              flipDMask,
              rawTiles,
            })
          } catch {
            warnings?.push('Aseprite tilemap cel could not be decompressed and was skipped.')
          }
        }
      } else if (cType === 0x2022 && b + 4 <= cEnd) {
        const sliceCount = v.getUint32(b, true)
        let sPos = b + 4
        for (let s = 0; s < sliceCount && sPos + 14 <= cEnd; s += 1) {
          const keyCount = v.getUint32(sPos, true)
          sPos += 4
          sPos += 4
          sPos += 4
          if (sPos + 2 > cEnd) break
          const nameLen = v.getUint16(sPos, true)
          sPos += 2
          const name = dec.decode(bytes.subarray(sPos, Math.min(cEnd, sPos + nameLen)))
          sPos += nameLen
          if (keyCount < 1 || sPos + 16 > cEnd) continue
          sPos += 4
          const x = v.getInt32(sPos, true)
          sPos += 4
          const y = v.getInt32(sPos, true)
          sPos += 4
          const widthPx = v.getUint32(sPos, true)
          sPos += 4
          const heightPx = v.getUint32(sPos, true)
          sPos += 4
          aseSlices.push({
            id: makeFmtId('slice'),
            name: name || `Slice ${aseSlices.length + 1}`,
            x,
            y,
            width: widthPx,
            height: heightPx,
          })
        }
      } else if (cType === 0x2023) {
        if (b + 34 > cEnd) {
          warnings?.push('Aseprite tilemap chunk is incomplete and was skipped.')
        } else {
          try {
            const tilesetId = v.getUint32(b, true)
            const tsFlags = v.getUint32(b + 4, true)
            const tileCount = v.getUint32(b + 8, true)
            const tw = Math.max(1, v.getUint16(b + 12, true))
            const th = Math.max(1, v.getUint16(b + 14, true))
            const baseIndex = v.getInt16(b + 16, true)
            const nameLen = v.getUint16(b + 32, true)
            let cursor = b + 34
            const tsName =
              cursor + nameLen <= cEnd
                ? dec.decode(bytes.subarray(cursor, cursor + nameLen))
                : `Tileset ${tilesetId + 1}`
            cursor += nameLen
            if ((tsFlags & 1) !== 0 && cursor + 8 <= cEnd) {
              cursor += 8
            }
            let tilesRgba: Uint8Array | null = null
            if ((tsFlags & 2) !== 0 && cursor + 4 <= cEnd) {
              const compLen = v.getUint32(cursor, true)
              cursor += 4
              const compPayload = bytes.subarray(cursor, Math.min(cEnd, cursor + compLen))
              const rawTiles = zlibDecompress(compPayload)
              const pixelCount = tileCount * tw * th
              if (rawTiles.length >= pixelCount * 4) {
                tilesRgba = rawTiles.subarray(0, pixelCount * 4)
              } else if (depth === 16 && rawTiles.length >= pixelCount * 2) {
                tilesRgba = new Uint8Array(pixelCount * 4)
                for (let pi = 0; pi < pixelCount; pi += 1) {
                  const lum = rawTiles[pi * 2] ?? 0
                  tilesRgba[pi * 4] = lum
                  tilesRgba[pi * 4 + 1] = lum
                  tilesRgba[pi * 4 + 2] = lum
                  tilesRgba[pi * 4 + 3] = rawTiles[pi * 2 + 1] ?? 0
                }
              } else if (depth === 8 && rawTiles.length >= pixelCount) {
                tilesRgba = new Uint8Array(pixelCount * 4)
                for (let pi = 0; pi < pixelCount; pi += 1) {
                  const idx = rawTiles[pi] ?? 0
                  if (idx === transparentIdx) continue
                  const rgb = hexToRgb(paletteColors[idx] ?? '#000000')
                  tilesRgba[pi * 4] = rgb.r
                  tilesRgba[pi * 4 + 1] = rgb.g
                  tilesRgba[pi * 4 + 2] = rgb.b
                  tilesRgba[pi * 4 + 3] = 255
                }
              }
            }
            aseTilesets.set(tilesetId, {
              id: tilesetId,
              name: tsName || `Tileset ${tilesetId + 1}`,
              tileWidth: tw,
              tileHeight: th,
              tileCount,
              baseIndex,
              tilesRgba,
            })
          } catch {
            warnings?.push('Aseprite tilemap chunk could not be decoded and was skipped.')
          }
        }
      }
      cPos += Math.max(6, cSize)
    }
    pos += Math.max(16, fSize)
  }

  if (aseFrames.length === 0) aseFrames.push({ id: makeFmtId('frame'), durationMs: 100 })
  const hasClassicLayer = aseLayers.some((l) => !l.isTilemap && !l.isGroup)
  if (!hasClassicLayer) {
    aseLayers.unshift({
      id: makeFmtId('layer'),
      name: 'Layer 1',
      isGroup: false,
      isTilemap: false,
      tilesetIndex: null,
      childLevel: 0,
      visible: true,
      locked: false,
      alphaLock: false,
      blend: 'normal',
      opacity: 100,
    })
  }

  // Reconstruct hierarchy via childLevel stack
  const layers: Record<Id, LayerNode> = {}
  const rootLayerIds: Id[] = []
  const parentStack: { id: Id; level: number }[] = []

  for (const al of aseLayers) {
    if (al.isTilemap) continue
    while (parentStack.length > 0 && parentStack[parentStack.length - 1]!.level >= al.childLevel) {
      parentStack.pop()
    }
    const parentId = parentStack.length > 0 ? parentStack[parentStack.length - 1]!.id : null
    if (al.isGroup) {
      layers[al.id] = {
        id: al.id,
        name: al.name,
        kind: 'group',
        visible: al.visible,
        locked: al.locked,
        opacity: al.opacity,
        blend: al.blend,
        alphaLock: al.alphaLock,
        parentId,
        children: [],
        collapsed: false,
      }
      parentStack.push({ id: al.id, level: al.childLevel })
    } else {
      layers[al.id] = {
        id: al.id,
        name: al.name,
        kind: 'raster',
        visible: al.visible,
        locked: al.locked,
        opacity: al.opacity,
        blend: al.blend,
        alphaLock: al.alphaLock,
        parentId,
        children: [],
        collapsed: false,
      }
    }
    if (parentId === null) {
      rootLayerIds.push(al.id)
    } else {
      const parent = layers[parentId]!
      layers[parentId] = { ...parent, children: [...parent.children, al.id] }
    }
  }

  const cels: Record<Id, Cel> = {}
  const celLookup = new Map<string, Cel>()

  aseLayers.forEach((al, lIdx) => {
    if (al.isGroup || al.isTilemap) return
    aseFrames.forEach((af, fIdx) => {
      const parsedCel = aseCels.find((c) => c.layerIndex === lIdx && c.frameIndex === fIdx)
      let buffer: PixelBuffer
      let linkedFrom: Id | null = null
      if (parsedCel?.linkedToFrame !== null && parsedCel?.linkedToFrame !== undefined) {
        const src = celLookup.get(`${al.id}:${parsedCel.linkedToFrame}`)
        if (src !== undefined) {
          linkedFrom = src.id
          buffer = src.buffer
        } else {
          buffer =
            colorMode === 'indexed8'
              ? createEmptyPixelBuffer('indexed8', width, height, palette.id)
              : createEmptyPixelBuffer('rgba8', width, height)
        }
      } else if (parsedCel?.rawPixels) {
        const raw = parsedCel.rawPixels
        if (colorMode === 'indexed8') {
          const dst = new Uint8Array(width * height)
          for (let py = 0; py < parsedCel.h; py += 1) {
            const dy = parsedCel.y + py
            if (dy < 0 || dy >= height) continue
            for (let px = 0; px < parsedCel.w; px += 1) {
              const dx = parsedCel.x + px
              if (dx < 0 || dx >= width) continue
              const idx = raw[py * parsedCel.w + px] ?? 0
              dst[dy * width + dx] = idx === transparentIdx ? 0 : idx
            }
          }
          buffer = createPixelBufferFromBytes('indexed8', width, height, palette.id, dst)
        } else {
          const dst = new Uint8Array(width * height * 4)
          for (let py = 0; py < parsedCel.h; py += 1) {
            const dy = parsedCel.y + py
            if (dy < 0 || dy >= height) continue
            for (let px = 0; px < parsedCel.w; px += 1) {
              const dx = parsedCel.x + px
              if (dx < 0 || dx >= width) continue
              const dOff = (dy * width + dx) * 4
              if (depth === 32) {
                const sOff = (py * parsedCel.w + px) * 4
                dst[dOff] = raw[sOff] ?? 0
                dst[dOff + 1] = raw[sOff + 1] ?? 0
                dst[dOff + 2] = raw[sOff + 2] ?? 0
                dst[dOff + 3] = raw[sOff + 3] ?? 0
              } else if (depth === 16) {
                const sOff = (py * parsedCel.w + px) * 2
                const lum = raw[sOff] ?? 0
                dst[dOff] = lum
                dst[dOff + 1] = lum
                dst[dOff + 2] = lum
                dst[dOff + 3] = raw[sOff + 1] ?? 0
              } else {
                const idx = raw[py * parsedCel.w + px] ?? 0
                if (idx !== transparentIdx) {
                  const rgb = hexToRgb(paletteColors[idx] ?? '#000000')
                  dst[dOff] = rgb.r
                  dst[dOff + 1] = rgb.g
                  dst[dOff + 2] = rgb.b
                  dst[dOff + 3] = 255
                }
              }
            }
          }
          buffer = createPixelBufferFromBytes('rgba8', width, height, dst)
        }
      } else {
        buffer =
          colorMode === 'indexed8'
            ? createEmptyPixelBuffer('indexed8', width, height, palette.id)
            : createEmptyPixelBuffer('rgba8', width, height)
      }

      const celObj: Cel = {
        id: makeFmtId('cel'),
        layerId: al.id,
        frameId: af.id,
        opacity: parsedCel?.opacity ?? 100,
        zIndexOverride: parsedCel?.zIndexOverride ?? null,
        linkedFrom,
        buffer,
      }
      cels[celObj.id] = celObj
      celLookup.set(`${al.id}:${fIdx}`, celObj)
    })
  })

  const frames: Frame[] = aseFrames.map((af, idx) => ({
    id: af.id,
    name: `Frame ${idx + 1}`,
    durationMs: af.durationMs,
    tags:
      idx === 0
        ? aseTags.map((t) => ({
            ...t,
            start: Math.min(aseFrames.length - 1, t.start),
            end: Math.min(aseFrames.length - 1, Math.max(t.start, t.end)),
          }))
        : [],
  }))

  const now = new Date().toISOString()
  const tilesetsRecord: Record<Id, TilesetAsset> = {}
  const tilesetSourcesRecord: Record<Id, TilesetSourceAsset> = {}
  const aseTsIdToDocTs = new Map<
    number,
    { tileset: TilesetAsset; tileIndexToDefId: Map<number, Id> }
  >()

  if (aseTilesets.size > 0) {
    const idFactory = createIdFactory('ase_ts')
    for (const [tsIdx, aseTs] of aseTilesets.entries()) {
      const defCount = Math.max(1, aseTs.tileCount - 1)
      const cols = Math.max(1, Math.min(16, defCount))
      const rows = Math.max(1, Math.ceil(defCount / cols))
      const tw = aseTs.tileWidth
      const th = aseTs.tileHeight
      const sheetW = cols * tw
      const sheetH = rows * th
      const sheetRgba = new Uint8ClampedArray(sheetW * sheetH * 4)

      const definitions: TilesetTileDefinition[] = []
      const tileIndexToDefId = new Map<number, Id>()

      for (let defIdx = 0; defIdx < defCount; defIdx += 1) {
        const aseTileIndex = defIdx + 1
        const gx = defIdx % cols
        const gy = Math.floor(defIdx / cols)
        const dx0 = gx * tw
        const dy0 = gy * th
        if (aseTs.tilesRgba) {
          const srcOffset = aseTileIndex * tw * th * 4
          if (srcOffset + tw * th * 4 <= aseTs.tilesRgba.length) {
            for (let y = 0; y < th; y += 1) {
              for (let x = 0; x < tw; x += 1) {
                const sOff = srcOffset + (y * tw + x) * 4
                const dOff = ((dy0 + y) * sheetW + (dx0 + x)) * 4
                sheetRgba[dOff] = aseTs.tilesRgba[sOff] ?? 0
                sheetRgba[dOff + 1] = aseTs.tilesRgba[sOff + 1] ?? 0
                sheetRgba[dOff + 2] = aseTs.tilesRgba[sOff + 2] ?? 0
                sheetRgba[dOff + 3] = aseTs.tilesRgba[sOff + 3] ?? 0
              }
            }
          }
        }
        const defId = idFactory('tile')
        tileIndexToDefId.set(aseTileIndex, defId)
        definitions.push({
          id: defId,
          name: `Tile ${aseTileIndex}`,
          x: dx0,
          y: dy0,
          width: tw,
          height: th,
        })
      }

      const pngBytes = encodeRgbaPngBytes(sheetRgba, sheetW, sheetH)
      const srcId = idFactory('src')
      tilesetSourcesRecord[srcId] = {
        id: srcId,
        name: `${aseTs.name}.png`,
        width: sheetW,
        height: sheetH,
        contentHash: computeRgbaHashLocal(sheetRgba),
        pngBase64: bytesToBase64Png(pngBytes),
        createdAt: now,
      }

      const tsId = idFactory('ts')
      const tsAsset: TilesetAsset = {
        id: tsId,
        name: aseTs.name,
        tileWidth: tw,
        tileHeight: th,
        tiles: [],
        tilesPerRow: cols,
        sourceAssetId: srcId,
        slicing: {
          tileWidth: tw,
          tileHeight: th,
          offsetX: 0,
          offsetY: 0,
          spacingX: 0,
          spacingY: 0,
          skipEmpty: false,
        },
        definitions,
      }
      tilesetsRecord[tsId] = tsAsset
      aseTsIdToDocTs.set(tsIdx, { tileset: tsAsset, tileIndexToDefId })
    }
  }

  let tilemapData: TilemapProjectData | undefined
  const aseTilemapLayers = aseLayers
    .map((al, lIdx) => ({ al, lIdx }))
    .filter(({ al }) => al.isTilemap)

  if (aseTilemapLayers.length > 0 && aseTsIdToDocTs.size > 0) {
    const firstTsEntry = aseTsIdToDocTs.values().next().value!
    const tileW = firstTsEntry.tileset.tileWidth
    const tileH = firstTsEntry.tileset.tileHeight
    let mapCols = Math.max(1, Math.ceil(width / tileW))
    let mapRows = Math.max(1, Math.ceil(height / tileH))
    for (const cel of aseTilemapCels) {
      mapCols = Math.max(mapCols, cel.x + cel.columns)
      mapRows = Math.max(mapRows, cel.y + cel.rows)
    }

    const baseMap = createEmptyTilemapData({
      columns: mapCols,
      rows: mapRows,
      tileWidth: tileW,
      tileHeight: tileH,
      activeTilesetId: firstTsEntry.tileset.id,
    })

    const parseTileCelPlacements = (
      cel: ParsedAseTilemapCel,
      tsMapping: { tileset: TilesetAsset; tileIndexToDefId: Map<number, Id> },
    ): TilemapCellPlacement[] => {
      if (cel.columns <= 0 || cel.rows <= 0) return []
      const bytesPerTile = cel.bitsPerTile === 16 ? 2 : cel.bitsPerTile === 8 ? 1 : 4
      const dv = new DataView(
        cel.rawTiles.buffer,
        cel.rawTiles.byteOffset,
        cel.rawTiles.byteLength,
      )
      const placements: TilemapCellPlacement[] = []
      for (let r = 0; r < cel.rows; r += 1) {
        const dstRow = cel.y + r
        if (dstRow < 0 || dstRow >= mapRows) continue
        for (let c = 0; c < cel.columns; c += 1) {
          const dstCol = cel.x + c
          if (dstCol < 0 || dstCol >= mapCols) continue
          const off = (r * cel.columns + c) * bytesPerTile
          if (off + bytesPerTile > cel.rawTiles.length) continue
          const rawVal =
            bytesPerTile === 4
              ? dv.getUint32(off, true)
              : bytesPerTile === 2
                ? dv.getUint16(off, true)
                : cel.rawTiles[off]!
          const tIndex = (rawVal & cel.tileMask) >>> 0
          if (tIndex === 0) continue
          const tileId =
            tsMapping.tileIndexToDefId.get(tIndex) ??
            tsMapping.tileset.definitions?.[0]?.id
          if (!tileId) continue

          const fx = ((rawVal & cel.flipXMask) >>> 0) !== 0
          const fy = ((rawVal & cel.flipYMask) >>> 0) !== 0
          const fd = ((rawVal & cel.flipDMask) >>> 0) !== 0
          let flipX = fx
          let flipY = fy
          let rotation: 0 | 90 | 180 | 270 = fd ? 90 : 0
          if (fx && fy) {
            flipX = false
            flipY = false
            rotation = fd ? 270 : 180
          } else if (fd && !fx && fy) {
            flipX = true
            flipY = false
            rotation = 270
          }
          placements.push({
            col: dstCol,
            row: dstRow,
            cell: {
              tilesetId: tsMapping.tileset.id,
              tileId,
              flipX,
              flipY,
              rotation,
            },
          })
        }
      }
      return placements
    }

    const bytesEqual = (a: Uint8Array, b: Uint8Array): boolean => {
      if (a.length !== b.length) return false
      for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) return false
      }
      return true
    }

    const rasterizeTileCelToRgba = (
      cel: ParsedAseTilemapCel,
      aseTs: ParsedAseTileset | undefined,
    ): Uint8Array => {
      const rgba = new Uint8Array(width * height * 4)
      if (!aseTs?.tilesRgba || cel.columns <= 0 || cel.rows <= 0) return rgba
      const tw = aseTs.tileWidth
      const th = aseTs.tileHeight
      const bytesPerTile = cel.bitsPerTile === 16 ? 2 : cel.bitsPerTile === 8 ? 1 : 4
      const dv = new DataView(
        cel.rawTiles.buffer,
        cel.rawTiles.byteOffset,
        cel.rawTiles.byteLength,
      )
      for (let r = 0; r < cel.rows; r += 1) {
        const dstRow = cel.y + r
        for (let c = 0; c < cel.columns; c += 1) {
          const dstCol = cel.x + c
          const off = (r * cel.columns + c) * bytesPerTile
          if (off + bytesPerTile > cel.rawTiles.length) continue
          const rawVal =
            bytesPerTile === 4
              ? dv.getUint32(off, true)
              : bytesPerTile === 2
                ? dv.getUint16(off, true)
                : cel.rawTiles[off]!
          const tIndex = (rawVal & cel.tileMask) >>> 0
          if (tIndex === 0) continue
          const tileOff = tIndex * tw * th * 4
          if (tileOff + tw * th * 4 > aseTs.tilesRgba.length) continue
          const fx = ((rawVal & cel.flipXMask) >>> 0) !== 0
          const fy = ((rawVal & cel.flipYMask) >>> 0) !== 0
          const fd = ((rawVal & cel.flipDMask) >>> 0) !== 0
          for (let py = 0; py < th; py += 1) {
            const dy = dstRow * th + py
            if (dy < 0 || dy >= height) continue
            for (let px = 0; px < tw; px += 1) {
              const dx = dstCol * tw + px
              if (dx < 0 || dx >= width) continue
              let sx = fx ? tw - 1 - px : px
              let sy = fy ? th - 1 - py : py
              if (fd) {
                const tmp = sx
                sx = sy
                sy = tmp
              }
              if (sx < 0 || sx >= tw || sy < 0 || sy >= th) continue
              const sOff = tileOff + (sy * tw + sx) * 4
              const dOff = (dy * width + dx) * 4
              rgba[dOff] = aseTs.tilesRgba[sOff] ?? 0
              rgba[dOff + 1] = aseTs.tilesRgba[sOff + 1] ?? 0
              rgba[dOff + 2] = aseTs.tilesRgba[sOff + 2] ?? 0
              rgba[dOff + 3] = aseTs.tilesRgba[sOff + 3] ?? 0
            }
          }
        }
      }
      return rgba
    }

    const builtStaticLayers: TilemapLayer[] = []

    for (const { al, lIdx } of aseTilemapLayers) {
      const tsIdx = al.tilesetIndex ?? 0
      const tsMapping = aseTsIdToDocTs.get(tsIdx) ?? firstTsEntry
      const layerCels = aseTilemapCels.filter((c) => c.layerIndex === lIdx)
      const frame0Cel = layerCels.find((c) => c.frameIndex === 0)
      const isAnimated =
        aseFrames.length > 1 &&
        layerCels.some(
          (c) =>
            !frame0Cel ||
            c.x !== frame0Cel.x ||
            c.y !== frame0Cel.y ||
            c.columns !== frame0Cel.columns ||
            c.rows !== frame0Cel.rows ||
            !bytesEqual(c.rawTiles, frame0Cel.rawTiles),
        )

      if (isAnimated) {
        const aseTs = aseTilesets.get(tsIdx) ?? aseTilesets.values().next().value
        rootLayerIds.push(al.id)
        layers[al.id] = {
          id: al.id,
          name: al.name,
          kind: 'raster',
          visible: al.visible,
          locked: al.locked,
          opacity: al.opacity,
          blend: al.blend,
          alphaLock: false,
          parentId: null,
          children: [],
          collapsed: false,
        }
        aseFrames.forEach((af, fIdx) => {
          const fCel = layerCels.find((c) => c.frameIndex === fIdx)
          const rgba = fCel ? rasterizeTileCelToRgba(fCel, aseTs) : new Uint8Array(width * height * 4)
          let buffer: PixelBuffer
          if (colorMode === 'indexed8') {
            const indexed = new Uint8Array(width * height)
            for (let pi = 0; pi < width * height; pi += 1) {
              const a = rgba[pi * 4 + 3] ?? 0
              if (a < 128) continue
              const hex = rgbToHex(rgba[pi * 4] ?? 0, rgba[pi * 4 + 1] ?? 0, rgba[pi * 4 + 2] ?? 0)
              const existingIdx = palette.colors.indexOf(hex)
              indexed[pi] = existingIdx >= 0 ? existingIdx : 1
            }
            buffer = createPixelBufferFromBytes('indexed8', width, height, palette.id, indexed)
          } else {
            buffer = createPixelBufferFromBytes('rgba8', width, height, rgba)
          }
          const cid = makeFmtId('cel')
          cels[cid] = {
            id: cid,
            layerId: al.id,
            frameId: af.id,
            opacity: 100,
            zIndexOverride: null,
            linkedFrom: null,
            buffer,
          }
        })
        continue
      }

      let tmLayer: TilemapLayer = {
        id: al.id,
        name: al.name,
        visible: al.visible,
        locked: al.locked,
        opacity: al.opacity,
        blend: al.blend,
        chunks: {},
      }
      const cel = frame0Cel ?? layerCels[0]
      if (cel) {
        const placements = parseTileCelPlacements(cel, tsMapping)
        if (placements.length > 0) {
          tmLayer = setTilemapCellsInLayer(tmLayer, mapCols, mapRows, placements, baseMap.chunkSize)
        }
      }
      builtStaticLayers.push(tmLayer)
    }

    if (builtStaticLayers.length > 0) {
      tilemapData = {
        ...baseMap,
        activeLayerId: builtStaticLayers[0]!.id,
        layers: builtStaticLayers,
      }
    }
  }

  const doc: ProjectDocument = {
    id: makeFmtId('ase'),
    projectVersion: 1,
    pixelVersion: colorMode === 'rgba8' ? 2 : 1,
    engineVersion: DEFAULT_ENGINE_VERSION,
    legacySourceVersion: null,
    meta: {
      title: titleHint,
      createdAt: now,
      updatedAt: now,
      authorHint: null,
      tags: [],
      sourceAttribution: 'Aseprite binary import',
    },
    canvas: { width, height, background: 'checker' },
    colorMode,
    palette,
    rootLayerIds,
    layers,
    frames,
    activeFrameId: frames[0]!.id,
    cels,
    selection: null,
    guides: [],
    symmetry: { x: false, y: false, axes: [] },
    textObjects: {},
    ...(Object.keys(tilesetSourcesRecord).length > 0
      ? { tilesetSources: tilesetSourcesRecord }
      : {}),
    ...(Object.keys(tilesetsRecord).length > 0 ? { tilesets: tilesetsRecord } : {}),
    ...(tilemapData !== undefined ? { tilemap: tilemapData } : {}),
    ...(aseSlices.length > 0 ? { slices: aseSlices } : {}),
  }
  assertValidDocument(doc)
  return doc
}

// ============================================================================
// .psd (Adobe Photoshop v1) Binary Encoder & Decoder
// ============================================================================

const PSD_BLEND_TO_KEY: Readonly<Record<string, string>> = {
  normal: 'norm',
  multiply: 'mul ',
  screen: 'scrn',
  overlay: 'over',
  darken: 'dark',
  lighten: 'lite',
  'color-dodge': 'div ',
  'color-burn': 'idiv',
  'hard-light': 'hLit',
  'soft-light': 'sLit',
  difference: 'diff',
  exclusion: 'smud',
  hue: 'hue ',
  saturation: 'sat ',
  color: 'colr',
  luminosity: 'lum ',
}

const PSD_KEY_TO_BLEND: Readonly<Record<string, BlendMode>> = Object.fromEntries(
  Object.entries(PSD_BLEND_TO_KEY).map(([k, v]) => [v, k as BlendMode]),
)

class BeWriter {
  private buf: Uint8Array
  private view: DataView
  pos = 0

  constructor(cap = 4096) {
    this.buf = new Uint8Array(cap)
    this.view = new DataView(this.buf.buffer)
  }

  private ensure(n: number): void {
    if (this.pos + n <= this.buf.length) return
    let nextCap = this.buf.length * 2
    while (nextCap < this.pos + n) nextCap *= 2
    const next = new Uint8Array(nextCap)
    next.set(this.buf.subarray(0, this.pos))
    this.buf = next
    this.view = new DataView(this.buf.buffer)
  }

  u8(v: number): void {
    this.ensure(1)
    this.buf[this.pos++] = v & 0xff
  }

  u16(v: number): void {
    this.ensure(2)
    this.view.setUint16(this.pos, v & 0xffff, false)
    this.pos += 2
  }

  i16(v: number): void {
    this.ensure(2)
    this.view.setInt16(this.pos, v, false)
    this.pos += 2
  }

  u32(v: number): void {
    this.ensure(4)
    this.view.setUint32(this.pos, v >>> 0, false)
    this.pos += 4
  }

  i32(v: number): void {
    this.ensure(4)
    this.view.setInt32(this.pos, v | 0, false)
    this.pos += 4
  }

  zeros(n: number): void {
    this.ensure(n)
    this.buf.fill(0, this.pos, this.pos + n)
    this.pos += n
  }

  ascii(s: string): void {
    this.ensure(s.length)
    for (let i = 0; i < s.length; i += 1) this.buf[this.pos++] = s.charCodeAt(i) & 0xff
  }

  bytes(b: Uint8Array): void {
    this.ensure(b.length)
    this.buf.set(b, this.pos)
    this.pos += b.length
  }

  pascal4(s: string): void {
    const raw = enc.encode(s).subarray(0, 255)
    this.u8(raw.length)
    this.bytes(raw)
    const pad = (4 - ((1 + raw.length) % 4)) % 4
    this.zeros(pad)
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.pos)
  }
}

function celToStraightRgbaBytes(
  doc: ProjectDocument,
  layerId: Id,
  frameId: Id,
): Uint8Array {
  const w = doc.canvas.width
  const h = doc.canvas.height
  const out = new Uint8Array(w * h * 4)
  const cel = Object.values(doc.cels).find(
    (c) => c.layerId === layerId && c.frameId === frameId,
  )
  const src = cel?.linkedFrom ? (doc.cels[cel.linkedFrom] ?? cel) : cel
  if (src === undefined) return out
  const data = src.buffer.data.toUint8Array()
  if (src.buffer.kind === 'rgba8') {
    out.set(data.subarray(0, out.length))
  } else {
    for (let i = 0; i < w * h; i += 1) {
      const idx = data[i] ?? 0
      if (idx === 0) continue
      const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
      out[i * 4] = rgb.r
      out[i * 4 + 1] = rgb.g
      out[i * 4 + 2] = rgb.b
      out[i * 4 + 3] = 255
    }
  }
  return out
}

export function encodePsdBytes(doc: ProjectDocument): Uint8Array {
  const w = doc.canvas.width
  const h = doc.canvas.height
  const planeLen = w * h
  const rasterLayers = flattenLayerHierarchyForAse(doc)
    .map((entry) => entry.layer)
    .filter((l) => l.kind !== 'group')
  const multiFrame = doc.frames.length > 1

  interface PsdEncodeEntry {
    name: string
    visible: boolean
    opacity: number
    blend: BlendMode
    rgba: Uint8Array | null
    sectionType: number // 0 = normal, 1 = open group, 2 = closed group, 3 = bounding divider
  }

  const psdLayers: PsdEncodeEntry[] = []
  if (multiFrame) {
    doc.frames.forEach((frame, frameIndex) => {
      for (const layer of rasterLayers) {
        const frameLabel = (frame.name || `Frame ${frameIndex + 1}`).replace(/[/\r\n]/g, ' ').slice(0, 48)
        const layerLabel = layer.name.replace(/[/\r\n]/g, ' ').slice(0, 120)
        psdLayers.push({
          name: `PXF${frameIndex}:${frameLabel}/${layerLabel}`,
          visible: layer.visible,
          opacity: layer.opacity,
          blend: layer.blend,
          rgba: celToStraightRgbaBytes(doc, layer.id, frame.id),
          sectionType: 0,
        })
      }
    })
  } else {
    const appendTree = (ids: readonly Id[]) => {
      for (const id of ids) {
        const node = doc.layers[id]
        if (!node) continue
        if (node.kind === 'group') {
          psdLayers.push({
            name: '</Layer group>',
            visible: true,
            opacity: 100,
            blend: 'normal',
            rgba: null,
            sectionType: 3,
          })
          appendTree(node.children)
          psdLayers.push({
            name: node.name,
            visible: node.visible,
            opacity: node.opacity,
            blend: node.blend,
            rgba: null,
            sectionType: node.collapsed ? 2 : 1,
          })
        } else {
          psdLayers.push({
            name: node.name,
            visible: node.visible,
            opacity: node.opacity,
            blend: node.blend,
            rgba: celToStraightRgbaBytes(doc, node.id, doc.activeFrameId),
            sectionType: 0,
          })
        }
      }
    }
    appendTree(doc.rootLayerIds)
  }

  const out = new BeWriter(16384)
  // 1. Header (26 bytes)
  out.ascii('8BPS')
  out.u16(1)
  out.zeros(6)
  out.u16(4) // 4 channels: R, G, B, A
  out.u32(h)
  out.u32(w)
  out.u16(8) // 8-bit
  out.u16(3) // RGB mode

  // 2. Color Mode Data + 3. Image Resources
  out.u32(0)
  out.u32(0)

  // 4. Layer and Mask Information
  const lm = new BeWriter(8192)
  const layerPlanes: Uint8Array[][] = []
  lm.i16(psdLayers.length)
  for (const layer of psdLayers) {
    const isFolderEntry = layer.sectionType !== 0 || layer.rgba === null
    if (isFolderEntry) {
      layerPlanes.push([new Uint8Array(0), new Uint8Array(0), new Uint8Array(0), new Uint8Array(0)])
      lm.i32(0)
      lm.i32(0)
      lm.i32(0)
      lm.i32(0)
    } else {
      const rgba = layer.rgba!
      const rPlane = new Uint8Array(planeLen)
      const gPlane = new Uint8Array(planeLen)
      const bPlane = new Uint8Array(planeLen)
      const aPlane = new Uint8Array(planeLen)
      for (let i = 0; i < planeLen; i += 1) {
        rPlane[i] = rgba[i * 4]!
        gPlane[i] = rgba[i * 4 + 1]!
        bPlane[i] = rgba[i * 4 + 2]!
        aPlane[i] = rgba[i * 4 + 3]!
      }
      layerPlanes.push([aPlane, rPlane, gPlane, bPlane])
      lm.i32(0)
      lm.i32(0)
      lm.i32(h)
      lm.i32(w)
    }
    lm.u16(4)
    const chanDataLen = isFolderEntry ? 2 : 2 + planeLen
    for (const cid of [-1, 0, 1, 2]) {
      lm.i16(cid)
      lm.u32(chanDataLen)
    }
    lm.ascii('8BIM')
    lm.ascii(PSD_BLEND_TO_KEY[layer.blend] ?? 'norm')
    lm.u8(Math.round((layer.opacity / 100) * 255))
    lm.u8(0) // clipping
    lm.u8(layer.visible ? 0 : 2) // bit 1 = hidden
    lm.u8(0)

    const extra = new BeWriter(128)
    extra.u32(0) // mask length
    extra.u32(0) // blending ranges length
    extra.pascal4(layer.name)
    if (layer.sectionType !== 0) {
      extra.ascii('8BIM')
      extra.ascii('lsct')
      extra.u32(4)
      extra.u32(layer.sectionType)
    }
    const extraBytes = extra.toUint8Array()
    lm.u32(extraBytes.length)
    lm.bytes(extraBytes)
  }

  for (const planes of layerPlanes) {
    for (const plane of planes) {
      lm.u16(0) // Raw compression
      if (plane.length > 0) lm.bytes(plane)
    }
  }

  const lmBytes = lm.toUint8Array()
  const layerInfoPadded = lmBytes.length + (lmBytes.length % 2)
  out.u32(4 + layerInfoPadded)
  out.u32(layerInfoPadded)
  out.bytes(lmBytes)
  if (lmBytes.length % 2 !== 0) out.u8(0)

  // 5. Merged Image Data (Composite)
  const compR = new Uint8Array(planeLen)
  const compG = new Uint8Array(planeLen)
  const compB = new Uint8Array(planeLen)
  const compA = new Uint8Array(planeLen)
  for (const layer of rasterLayers) {
    if (!layer.visible) continue
    const rgba = celToStraightRgbaBytes(doc, layer.id, doc.activeFrameId)
    for (let i = 0; i < planeLen; i += 1) {
      const sa = ((rgba[i * 4 + 3] ?? 0) * (layer.opacity / 100)) / 255
      if (sa <= 0) continue
      const da = (compA[i] ?? 0) / 255
      const outA = sa + da * (1 - sa)
      if (outA > 0) {
        compR[i] = Math.round(((rgba[i * 4]! * sa + compR[i]! * da * (1 - sa)) / outA))
        compG[i] = Math.round(((rgba[i * 4 + 1]! * sa + compG[i]! * da * (1 - sa)) / outA))
        compB[i] = Math.round(((rgba[i * 4 + 2]! * sa + compB[i]! * da * (1 - sa)) / outA))
        compA[i] = Math.round(outA * 255)
      }
    }
  }
  out.u16(0) // Raw compression
  out.bytes(compR)
  out.bytes(compG)
  out.bytes(compB)
  out.bytes(compA)
  return out.toUint8Array()
}

function decodePsdPlane(
  bytes: Uint8Array,
  offset: number,
  endOffset: number,
  w: number,
  h: number,
  compression: number,
): Uint8Array {
  const out = new Uint8Array(w * h)
  if (compression === 0) {
    out.set(bytes.subarray(offset, Math.min(endOffset, offset + w * h)))
    return out
  }
  if (compression === 1) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const byteCounts: number[] = []
    let p = offset
    for (let row = 0; row < h && p + 2 <= endOffset; row += 1) {
      byteCounts.push(view.getUint16(p, false))
      p += 2
    }
    for (let row = 0; row < h; row += 1) {
      const rowEnd = Math.min(endOffset, p + (byteCounts[row] ?? 0))
      let dx = 0
      while (p < rowEnd && dx < w) {
        const hdr = (bytes[p++]! << 24) >> 24
        if (hdr >= 0) {
          const count = hdr + 1
          for (let k = 0; k < count && p < rowEnd && dx < w; k += 1) {
            out[row * w + dx++] = bytes[p++]!
          }
        } else if (hdr !== -128) {
          const count = 1 - hdr
          const val = p < rowEnd ? bytes[p++]! : 0
          for (let k = 0; k < count && dx < w; k += 1) {
            out[row * w + dx++] = val
          }
        }
      }
      p = rowEnd
    }
  }
  return out
}

export function decodePsdDocument(bytes: Uint8Array, titleHint = 'Imported PSD'): ProjectDocument {
  if (bytes.length < 26) throw new Error('Invalid .psd file: too small')
  const sig = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)
  if (sig !== '8BPS') throw new Error('Invalid .psd signature')
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const channels = v.getUint16(12, false)
  const fullH = Math.max(1, v.getUint32(14, false))
  const fullW = Math.max(1, v.getUint32(18, false))
  const depth = v.getUint16(22, false)
  const colorMode = v.getUint16(24, false)
  if ((depth !== 8 && depth !== 16) || (colorMode !== 3 && colorMode !== 1 && colorMode !== 2)) {
    throw new Error('Only 8/16-bit RGB, Grayscale, or Indexed PSD files are supported')
  }

  let pos = 26
  const colorModeLen = v.getUint32(pos, false)
  const colorModeStart = pos + 4
  let indexedLut: Uint8Array | null = null
  if (colorMode === 2 && colorModeLen >= 768 && colorModeStart + 768 <= bytes.length) {
    indexedLut = bytes.subarray(colorModeStart, colorModeStart + 768)
  }
  pos = colorModeStart + colorModeLen
  const resLen = v.getUint32(pos, false)
  pos += 4 + resLen
  const lmLen = v.getUint32(pos, false)
  const lmStart = pos + 4
  const lmEnd = Math.min(bytes.length, lmStart + lmLen)

  const docW = importedCanvasEdge(fullW)
  const docH = importedCanvasEdge(fullH)
  const bytesPerSample = depth === 16 ? 2 : 1

  interface ParsedPsdLayer {
    name: string
    top: number
    left: number
    bottom: number
    right: number
    visible: boolean
    opacity: number
    blend: BlendMode
    sectionType: number
    channels: { id: number; dataLen: number }[]
  }
  const parsedLayers: ParsedPsdLayer[] = []
  let channelPayloadStart = lmEnd

  if (lmLen > 4 && lmStart + 4 <= lmEnd) {
    const layerInfoLen = v.getUint32(lmStart, false)
    let lp = lmStart + 4
    const layerInfoEnd = Math.min(lmEnd, lp + layerInfoLen)
    if (lp + 2 <= layerInfoEnd) {
      const layerCountRaw = v.getInt16(lp, false)
      lp += 2
      const layerCount = Math.abs(layerCountRaw)
      for (let i = 0; i < layerCount && lp + 18 <= layerInfoEnd; i += 1) {
        const top = v.getInt32(lp, false)
        const left = v.getInt32(lp + 4, false)
        const bottom = v.getInt32(lp + 8, false)
        const right = v.getInt32(lp + 12, false)
        const chCount = v.getUint16(lp + 16, false)
        lp += 18
        const chList: { id: number; dataLen: number }[] = []
        for (let c = 0; c < chCount && lp + 6 <= layerInfoEnd; c += 1) {
          chList.push({ id: v.getInt16(lp, false), dataLen: v.getUint32(lp + 2, false) })
          lp += 6
        }
        lp += 4 // 8BIM
        const blendKey = String.fromCharCode(
          bytes[lp]!,
          bytes[lp + 1]!,
          bytes[lp + 2]!,
          bytes[lp + 3]!,
        )
        lp += 4
        const opByte = bytes[lp++] ?? 255
        lp += 1 // clipping
        const flags = bytes[lp++] ?? 0
        lp += 1 // filler
        const extraLen = v.getUint32(lp, false)
        lp += 4
        const extraEnd = Math.min(layerInfoEnd, lp + extraLen)
        let ep = lp
        if (ep + 4 <= extraEnd) {
          const maskLen = v.getUint32(ep, false)
          ep += 4 + maskLen
        }
        if (ep + 4 <= extraEnd) {
          const rangeLen = v.getUint32(ep, false)
          ep += 4 + rangeLen
        }
        let name = `Layer ${i + 1}`
        if (ep < extraEnd) {
          const nLen = bytes[ep++]!
          name = dec.decode(bytes.subarray(ep, Math.min(extraEnd, ep + nLen))) || name
          ep += nLen
          const pascalTotal = 1 + nLen
          const pad = (4 - (pascalTotal % 4)) % 4
          ep += pad
        }
        let sectionType = 0
        while (ep + 12 <= extraEnd) {
          const tagSig = String.fromCharCode(bytes[ep]!, bytes[ep + 1]!, bytes[ep + 2]!, bytes[ep + 3]!)
          if (tagSig !== '8BIM' && tagSig !== '8B64') break
          const tagKey = String.fromCharCode(
            bytes[ep + 4]!,
            bytes[ep + 5]!,
            bytes[ep + 6]!,
            bytes[ep + 7]!,
          )
          const dataLen = v.getUint32(ep + 8, false)
          const dataStart = ep + 12
          const dataEnd = Math.min(extraEnd, dataStart + dataLen)
          if ((tagKey === 'lsct' || tagKey === 'lsdk') && dataStart + 4 <= dataEnd) {
            sectionType = v.getUint32(dataStart, false)
          } else if (tagKey === 'luni' && dataStart + 4 <= dataEnd) {
            const charCount = v.getUint32(dataStart, false)
            if (charCount > 0 && dataStart + 4 + charCount * 2 <= dataEnd) {
              let unicodeName = ''
              for (let ci = 0; ci < charCount; ci += 1) {
                const code = v.getUint16(dataStart + 4 + ci * 2, false)
                if (code === 0) break
                unicodeName += String.fromCharCode(code)
              }
              if (unicodeName.length > 0) name = unicodeName
            }
          }
          const paddedLen = dataLen + (dataLen % 2)
          ep = dataStart + paddedLen
        }
        lp = extraEnd
        parsedLayers.push({
          name,
          top,
          left,
          bottom,
          right,
          visible: (flags & 2) === 0,
          opacity: Math.round((opByte / 255) * 100),
          blend: PSD_KEY_TO_BLEND[blendKey] ?? 'normal',
          sectionType,
          channels: chList,
        })
      }
      channelPayloadStart = lp
    }
  }

  const paletteColors =
    indexedLut !== null
      ? Array.from({ length: 256 }, (_, idx) =>
          rgbToHex(indexedLut[idx] ?? 0, indexedLut[256 + idx] ?? 0, indexedLut[512 + idx] ?? 0),
        )
      : ['#ffffff', '#000000', '#3e63dd', '#30a46c']

  const palette = {
    id: makeFmtId('pal'),
    colors: paletteColors,
    maxColors: 256,
    indexed: false,
  }
  const frameId = makeFmtId('frame')
  const frames: Frame[] = [{ id: frameId, name: 'Frame 1', durationMs: 100, tags: [] }]
  const layers: Record<Id, LayerNode> = {}
  const rootLayerIds: Id[] = []
  const cels: Record<Id, Cel> = {}

  const extractSample8 = (plane: Uint8Array | undefined, s: number, fallback: number): number => {
    if (!plane) return fallback
    if (bytesPerSample === 2) {
      return plane[s * 2] ?? fallback
    }
    return plane[s] ?? fallback
  }

  if (parsedLayers.length > 0) {
    let cp = channelPayloadStart
    const groupStack: { children: Id[] }[] = []

    const pushToActiveParent = (layerId: Id): void => {
      if (groupStack.length > 0) {
        groupStack[groupStack.length - 1]!.children.push(layerId)
      } else {
        rootLayerIds.push(layerId)
      }
    }

    for (const pl of parsedLayers) {
      const lw = Math.max(0, pl.right - pl.left)
      const lh = Math.max(0, pl.bottom - pl.top)
      const chMap = new Map<number, Uint8Array>()
      const isDivider = pl.sectionType === 1 || pl.sectionType === 2 || pl.sectionType === 3
      for (const ch of pl.channels) {
        const chEnd = Math.min(lmEnd, cp + ch.dataLen)
        if (!isDivider && lw > 0 && lh > 0 && cp + 2 <= chEnd) {
          const comp = v.getUint16(cp, false)
          chMap.set(ch.id, decodePsdPlane(bytes, cp + 2, chEnd, lw * bytesPerSample, lh, comp))
        }
        cp = chEnd
      }

      if (pl.sectionType === 3) {
        groupStack.push({ children: [] })
        continue
      }

      if (pl.sectionType === 1 || pl.sectionType === 2) {
        const collected = groupStack.pop()?.children ?? []
        const gid = makeFmtId('layer')
        for (const childId of collected) {
          const child = layers[childId]
          if (child) {
            layers[childId] = { ...child, parentId: gid }
          }
        }
        layers[gid] = {
          id: gid,
          name: pl.name,
          kind: 'group',
          visible: pl.visible,
          locked: false,
          opacity: pl.opacity,
          blend: pl.blend,
          alphaLock: false,
          parentId: null,
          children: collected,
          collapsed: pl.sectionType === 2,
        }
        pushToActiveParent(gid)
        continue
      }

      const rgba = new Uint8Array(docW * docH * 4)
      const rCh = chMap.get(0)
      const gCh = chMap.get(1) ?? rCh
      const bCh = chMap.get(2) ?? rCh
      const aCh = chMap.get(-1)
      for (let py = 0; py < lh; py += 1) {
        const dy = pl.top + py
        if (dy < 0 || dy >= docH) continue
        for (let px = 0; px < lw; px += 1) {
          const dx = pl.left + px
          if (dx < 0 || dx >= docW) continue
          const s = py * lw + px
          const d = (dy * docW + dx) * 4
          if (indexedLut !== null) {
            const idx = extractSample8(rCh, s, 0) & 0xff
            rgba[d] = indexedLut[idx] ?? 0
            rgba[d + 1] = indexedLut[256 + idx] ?? 0
            rgba[d + 2] = indexedLut[512 + idx] ?? 0
          } else {
            rgba[d] = extractSample8(rCh, s, 0)
            rgba[d + 1] = extractSample8(gCh, s, 0)
            rgba[d + 2] = extractSample8(bCh, s, 0)
          }
          rgba[d + 3] = aCh ? extractSample8(aCh, s, 255) : 255
        }
      }
      const lid = makeFmtId('layer')
      layers[lid] = {
        id: lid,
        name: pl.name,
        kind: 'raster',
        visible: pl.visible,
        locked: false,
        opacity: pl.opacity,
        blend: pl.blend,
        alphaLock: false,
        parentId: null,
        children: [],
        collapsed: false,
      }
      pushToActiveParent(lid)
      const cid = makeFmtId('cel')
      cels[cid] = {
        id: cid,
        layerId: lid,
        frameId,
        opacity: 100,
        zIndexOverride: null,
        linkedFrom: null,
        buffer: createPixelBufferFromBytes('rgba8', docW, docH, rgba),
      }
    }

    while (groupStack.length > 0) {
      const leftover = groupStack.pop()!
      for (const childId of leftover.children) {
        const child = layers[childId]
        if (child) layers[childId] = { ...child, parentId: null }
        rootLayerIds.push(childId)
      }
    }
  } else {
    // Fallback to Merged Image Data
    let mp = lmEnd
    const comp = mp + 2 <= bytes.length ? v.getUint16(mp, false) : 0
    mp += 2
    const planes: Uint8Array[] = []
    const rowByteWidth = fullW * bytesPerSample
    if (comp === 0) {
      const planeSize = rowByteWidth * fullH
      for (let c = 0; c < channels; c += 1) {
        planes.push(bytes.subarray(mp + c * planeSize, mp + (c + 1) * planeSize))
      }
    } else if (comp === 1) {
      const totalScanlines = fullH * channels
      const counts: number[] = []
      for (let i = 0; i < totalScanlines && mp + 2 <= bytes.length; i += 1) {
        counts.push(v.getUint16(mp, false))
        mp += 2
      }
      for (let c = 0; c < channels; c += 1) {
        const plane = new Uint8Array(rowByteWidth * fullH)
        for (let row = 0; row < fullH; row += 1) {
          const rowEnd = Math.min(bytes.length, mp + (counts[c * fullH + row] ?? 0))
          let dx = 0
          while (mp < rowEnd && dx < rowByteWidth) {
            const hdr = (bytes[mp++]! << 24) >> 24
            if (hdr >= 0) {
              const cnt = hdr + 1
              for (let k = 0; k < cnt && mp < rowEnd && dx < rowByteWidth; k += 1) {
                plane[row * rowByteWidth + dx++] = bytes[mp++]!
              }
            } else if (hdr !== -128) {
              const cnt = 1 - hdr
              const val = mp < rowEnd ? bytes[mp++]! : 0
              for (let k = 0; k < cnt && dx < rowByteWidth; k += 1) {
                plane[row * rowByteWidth + dx++] = val
              }
            }
          }
          mp = rowEnd
        }
        planes.push(plane)
      }
    }
    const rgba = new Uint8Array(docW * docH * 4)
    const rCh = planes[0]
    const gCh = planes[1] ?? rCh
    const bCh = planes[2] ?? rCh
    const aCh = planes[3]
    for (let y = 0; y < docH; y += 1) {
      for (let x = 0; x < docW; x += 1) {
        const s = y * fullW + x
        const d = (y * docW + x) * 4
        if (indexedLut !== null) {
          const idx = extractSample8(rCh, s, 0) & 0xff
          rgba[d] = indexedLut[idx] ?? 0
          rgba[d + 1] = indexedLut[256 + idx] ?? 0
          rgba[d + 2] = indexedLut[512 + idx] ?? 0
        } else {
          rgba[d] = extractSample8(rCh, s, 0)
          rgba[d + 1] = extractSample8(gCh, s, 0)
          rgba[d + 2] = extractSample8(bCh, s, 0)
        }
        rgba[d + 3] = aCh ? extractSample8(aCh, s, 255) : 255
      }
    }
    const lid = makeFmtId('layer')
    rootLayerIds.push(lid)
    layers[lid] = {
      id: lid,
      name: 'Background',
      kind: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      blend: 'normal',
      alphaLock: false,
      parentId: null,
      children: [],
      collapsed: false,
    }
    const cid = makeFmtId('cel')
    cels[cid] = {
      id: cid,
      layerId: lid,
      frameId,
      opacity: 100,
      zIndexOverride: null,
      linkedFrom: null,
      buffer: createPixelBufferFromBytes('rgba8', docW, docH, rgba),
    }
  }

  const now = new Date().toISOString()
  const doc: ProjectDocument = {
    id: makeFmtId('psd'),
    projectVersion: 1,
    pixelVersion: 2,
    engineVersion: DEFAULT_ENGINE_VERSION,
    legacySourceVersion: null,
    meta: {
      title: titleHint,
      createdAt: now,
      updatedAt: now,
      authorHint: null,
      tags: [],
      sourceAttribution: 'PSD binary import',
    },
    canvas: { width: docW, height: docH, background: 'checker' },
    colorMode: 'rgba8',
    palette,
    rootLayerIds,
    layers,
    frames,
    activeFrameId: frameId,
    cels,
    selection: null,
    guides: [],
    symmetry: { x: false, y: false, axes: [] },
    textObjects: {},
  }
  assertValidDocument(doc)
  return doc
}
