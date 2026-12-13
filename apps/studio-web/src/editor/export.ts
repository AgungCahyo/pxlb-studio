import {
  buildExtendedSpriteSheetMetadata,
  encodeIndexedPngBytes,
  encodePaletteGridRgba,
  packSpriteSheetFrames,
  type SheetMetadataFrameEntry,
  type SpriteSheetMetadataFormat,
} from './formats'

export type { SpriteSheetMetadataFormat }

/** Browser-only PNG, Sprite Sheet, and Animated GIF89a export adapters. Exports pixels only. */
export async function encodePng(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('Canvas 2D context is unavailable')
  context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error('PNG encoding failed'))
      else resolve(blob)
    }, 'image/png')
  })
}

export function encodeIndexedPngBlob(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  paletteColors: readonly string[],
): Blob {
  const bytes = encodeIndexedPngBytes(pixels, width, height, paletteColors)
  return new Blob([new Uint8Array(bytes)], { type: 'image/png' })
}

export async function encodePalettePngBlob(
  colors: readonly string[],
  swatchSize = 16,
  columns = 16,
): Promise<Blob> {
  const grid = encodePaletteGridRgba(colors, swatchSize, columns)
  return encodePng(grid.pixels, grid.width, grid.height)
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function pngFilename(title: string, suffix = ''): string {
  const safe = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${safe || 'pxlb-artwork'}${suffix}.png`
}

export function exportFilename(title: string, ext: string, suffix = ''): string {
  const safe = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${safe || 'pxlb-artwork'}${suffix}.${ext}`
}

export interface PixelBounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export function scaleRgbaNearest(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  scale: number,
): { pixels: Uint8ClampedArray; width: number; height: number } {
  const s = Math.max(1, Math.min(16, Math.round(scale)))
  if (s === 1) return { pixels: new Uint8ClampedArray(pixels), width, height }
  const outWidth = width * s
  const outHeight = height * s
  const out = new Uint8ClampedArray(outWidth * outHeight * 4)
  for (let y = 0; y < outHeight; y += 1) {
    const sy = Math.floor(y / s)
    for (let x = 0; x < outWidth; x += 1) {
      const sx = Math.floor(x / s)
      const srcOff = (sy * width + sx) * 4
      const dstOff = (y * outWidth + x) * 4
      out[dstOff] = pixels[srcOff] ?? 0
      out[dstOff + 1] = pixels[srcOff + 1] ?? 0
      out[dstOff + 2] = pixels[srcOff + 2] ?? 0
      out[dstOff + 3] = pixels[srcOff + 3] ?? 0
    }
  }
  return { pixels: out, width: outWidth, height: outHeight }
}

export function computeTrimBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): PixelBounds | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = pixels[(y * width + x) * 4 + 3] ?? 0
      if (a > 0) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

export function cropRgba(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  bounds: PixelBounds,
): Uint8ClampedArray {
  const srcHeight = srcWidth > 0 ? Math.floor(pixels.length / (srcWidth * 4)) : 0
  const out = new Uint8ClampedArray(bounds.width * bounds.height * 4)
  for (let y = 0; y < bounds.height; y += 1) {
    const sy = bounds.y + y
    if (sy < 0 || sy >= srcHeight) continue
    for (let x = 0; x < bounds.width; x += 1) {
      const sx = bounds.x + x
      if (sx < 0 || sx >= srcWidth) continue
      const srcOff = (sy * srcWidth + sx) * 4
      const dstOff = (y * bounds.width + x) * 4
      out[dstOff] = pixels[srcOff] ?? 0
      out[dstOff + 1] = pixels[srcOff + 1] ?? 0
      out[dstOff + 2] = pixels[srcOff + 2] ?? 0
      out[dstOff + 3] = pixels[srcOff + 3] ?? 0
    }
  }
  return out
}

export type SpriteSheetLayout = 'horizontal' | 'vertical' | 'grid' | 'packed'

export function composeSpriteSheetRgba(
  frames: readonly Uint8ClampedArray[],
  frameWidth: number,
  frameHeight: number,
  layout: SpriteSheetLayout,
  columns = 4,
  outerPadding = 0,
  innerPadding = 0,
  frameDurationsMs?: readonly number[],
): {
  pixels: Uint8ClampedArray
  width: number
  height: number
  entries: SheetMetadataFrameEntry[]
} {
  if (layout === 'packed') {
    const packed = packSpriteSheetFrames(frames, frameWidth, frameHeight, outerPadding, innerPadding)
    return {
      pixels: packed.pixels,
      width: packed.width,
      height: packed.height,
      entries: packed.placements.map((p, idx) => ({
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        trimX: p.trimX,
        trimY: p.trimY,
        sourceW: p.sourceW,
        sourceH: p.sourceH,
        durationMs: frameDurationsMs?.[idx] ?? 100,
      })),
    }
  }
  const count = Math.max(1, frames.length)
  const cols =
    layout === 'horizontal'
      ? count
      : layout === 'vertical'
        ? 1
        : Math.max(1, Math.min(count, Math.round(columns)))
  const rows = Math.ceil(count / cols)
  const padOut = Math.max(0, Math.round(outerPadding))
  const padIn = Math.max(0, Math.round(innerPadding))

  const sheetWidth = Math.max(1, padOut * 2 + cols * frameWidth + Math.max(0, cols - 1) * padIn)
  const sheetHeight = Math.max(1, padOut * 2 + rows * frameHeight + Math.max(0, rows - 1) * padIn)
  const out = new Uint8ClampedArray(sheetWidth * sheetHeight * 4)
  const entries: SheetMetadataFrameEntry[] = []

  frames.forEach((framePixels, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    const ox = padOut + col * (frameWidth + padIn)
    const oy = padOut + row * (frameHeight + padIn)
    entries.push({
      x: ox,
      y: oy,
      w: frameWidth,
      h: frameHeight,
      trimX: 0,
      trimY: 0,
      sourceW: frameWidth,
      sourceH: frameHeight,
      durationMs: frameDurationsMs?.[index] ?? 100,
    })
    for (let y = 0; y < frameHeight; y += 1) {
      for (let x = 0; x < frameWidth; x += 1) {
        const srcOff = (y * frameWidth + x) * 4
        const dstOff = ((oy + y) * sheetWidth + (ox + x)) * 4
        out[dstOff] = framePixels[srcOff] ?? 0
        out[dstOff + 1] = framePixels[srcOff + 1] ?? 0
        out[dstOff + 2] = framePixels[srcOff + 2] ?? 0
        out[dstOff + 3] = framePixels[srcOff + 3] ?? 0
      }
    }
  })

  return { pixels: out, width: sheetWidth, height: sheetHeight, entries }
}

export async function encodeSpriteSheetPng(
  frames: readonly Uint8ClampedArray[],
  frameWidth: number,
  frameHeight: number,
  layout: SpriteSheetLayout,
  columns = 4,
  outerPadding = 0,
  innerPadding = 0,
  scale = 1,
): Promise<Blob> {
  const sheet = composeSpriteSheetRgba(
    frames,
    frameWidth,
    frameHeight,
    layout,
    columns,
    outerPadding,
    innerPadding,
  )
  const scaled = scaleRgbaNearest(sheet.pixels, sheet.width, sheet.height, scale)
  return encodePng(scaled.pixels, scaled.width, scaled.height)
}

export interface GifFrameInput {
  readonly pixels: Uint8ClampedArray
  readonly delayMs: number
}

function lzwCompressGif(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize
  const eoiCode = clearCode + 1
  const out: number[] = []
  let bitBuffer = 0
  let bitCount = 0

  const writeBits = (code: number, size: number) => {
    bitBuffer |= code << bitCount
    bitCount += size
    while (bitCount >= 8) {
      out.push(bitBuffer & 0xff)
      bitBuffer >>= 8
      bitCount -= 8
    }
  }

  let codeSize = minCodeSize + 1
  let nextCode = eoiCode + 1
  let dict = new Map<string, number>()

  const resetDict = () => {
    dict = new Map()
    codeSize = minCodeSize + 1
    nextCode = eoiCode + 1
  }

  resetDict()
  writeBits(clearCode, codeSize)

  if (indices.length > 0) {
    let prefix = String(indices[0]!)
    for (let i = 1; i < indices.length; i += 1) {
      const k = indices[i]!
      const combined = `${prefix},${k}`
      if (dict.has(combined)) {
        prefix = combined
      } else {
        const prefixCode = prefix.includes(',') ? dict.get(prefix)! : Number(prefix)
        writeBits(prefixCode, codeSize)
        if (nextCode < 4096) {
          dict.set(combined, nextCode)
          nextCode += 1
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize += 1
          }
        } else {
          writeBits(clearCode, codeSize)
          resetDict()
        }
        prefix = String(k)
      }
    }
    const lastCode = prefix.includes(',') ? dict.get(prefix)! : Number(prefix)
    writeBits(lastCode, codeSize)
  }

  writeBits(eoiCode, codeSize)
  if (bitCount > 0) out.push(bitBuffer & 0xff)
  return new Uint8Array(out)
}

function quantizeFrameToPalette256(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): { paletteBytes: Uint8Array; indices: Uint8Array; colorTablePower: number; hasAlpha: boolean } {
  const colorMap = new Map<number, number>()
  const colors: number[] = [0x000000] // Index 0 reserved for transparent
  let hasAlpha = false

  for (let i = 0; i < width * height; i += 1) {
    const off = i * 4
    const a = pixels[off + 3] ?? 0
    if (a < 128) {
      hasAlpha = true
      continue
    }
    const r = pixels[off] ?? 0
    const g = pixels[off + 1] ?? 0
    const b = pixels[off + 2] ?? 0
    const key = (r << 16) | (g << 8) | b
    if (!colorMap.has(key) && colors.length < 256) {
      colorMap.set(key, colors.length)
      colors.push(key)
    }
  }

  let tableSize = 4
  let power = 1 // 2^(power+1) entries; min power 1 -> 4 entries
  while (tableSize < colors.length && power < 7) {
    power += 1
    tableSize = 1 << (power + 1)
  }

  const paletteBytes = new Uint8Array(tableSize * 3)
  for (let i = 0; i < colors.length; i += 1) {
    const c = colors[i]!
    paletteBytes[i * 3] = (c >> 16) & 0xff
    paletteBytes[i * 3 + 1] = (c >> 8) & 0xff
    paletteBytes[i * 3 + 2] = c & 0xff
  }

  const indices = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i += 1) {
    const off = i * 4
    const a = pixels[off + 3] ?? 0
    if (a < 128) {
      indices[i] = 0
      continue
    }
    const r = pixels[off] ?? 0
    const g = pixels[off + 1] ?? 0
    const b = pixels[off + 2] ?? 0
    const exact = colorMap.get((r << 16) | (g << 8) | b)
    if (exact !== undefined) {
      indices[i] = exact
      continue
    }
    // Nearest fallback if frame exceeded 255 colors
    let bestIdx = 1
    let bestDist = Infinity
    for (let ci = 1; ci < colors.length; ci += 1) {
      const c = colors[ci]!
      const cr = (c >> 16) & 0xff
      const cg = (c >> 8) & 0xff
      const cb = c & 0xff
      const d = (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2
      if (d < bestDist) {
        bestDist = d
        bestIdx = ci
      }
    }
    indices[i] = bestIdx
  }

  return { paletteBytes, indices, colorTablePower: power, hasAlpha }
}

/** Pure TypeScript Animated GIF89a encoder with infinite Netscape 2.0 loop & LZW compression. */
export function encodeAnimatedGif(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale = 1,
): Uint8Array {
  const s = Math.max(1, Math.min(8, Math.round(scale)))
  const outWidth = width * s
  const outHeight = height * s
  const bytes: number[] = []

  const pushStr = (str: string) => {
    for (let i = 0; i < str.length; i += 1) bytes.push(str.charCodeAt(i))
  }
  const pushU16 = (val: number) => {
    bytes.push(val & 0xff, (val >> 8) & 0xff)
  }

  pushStr('GIF89a')
  pushU16(outWidth)
  pushU16(outHeight)
  bytes.push(0x70, 0x00, 0x00) // No global color table

  // Netscape 2.0 infinite loop extension
  bytes.push(0x21, 0xff, 0x0b)
  pushStr('NETSCAPE2.0')
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00)

  for (const frame of frames) {
    const scaled = scaleRgbaNearest(frame.pixels, width, height, s)
    const { paletteBytes, indices, colorTablePower, hasAlpha } = quantizeFrameToPalette256(
      scaled.pixels,
      scaled.width,
      scaled.height,
    )
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10))

    // Graphic Control Extension
    bytes.push(
      0x21,
      0xf9,
      0x04,
      hasAlpha ? 0x09 : 0x04, // disposal=2 (restore background) if transparent, else 1; transparent flag bit
      delayCs & 0xff,
      (delayCs >> 8) & 0xff,
      0x00,
      0x00,
    )

    // Image Descriptor with Local Color Table
    bytes.push(0x2c)
    pushU16(0)
    pushU16(0)
    pushU16(scaled.width)
    pushU16(scaled.height)
    bytes.push(0x80 | colorTablePower)
    for (let i = 0; i < paletteBytes.length; i += 1) {
      bytes.push(paletteBytes[i]!)
    }

    const minCodeSize = Math.max(2, colorTablePower + 1)
    bytes.push(minCodeSize)
    const compressed = lzwCompressGif(indices, minCodeSize)
    for (let pos = 0; pos < compressed.length; pos += 255) {
      const chunk = compressed.subarray(pos, Math.min(compressed.length, pos + 255))
      bytes.push(chunk.length)
      for (let k = 0; k < chunk.length; k += 1) bytes.push(chunk[k]!)
    }
    bytes.push(0x00) // Block Terminator
  }

  bytes.push(0x3b) // GIF Trailer
  return new Uint8Array(bytes)
}

export function encodeAnimatedGifBlob(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale = 1,
): Blob {
  const raw = encodeAnimatedGif(frames, width, height, scale)
  return new Blob([new Uint8Array(raw)], { type: 'image/gif' })
}

export type ImageExportFormat = 'png' | 'jpeg' | 'bmp'
export type AnimationExportDirection = 'forward' | 'reverse' | 'ping-pong'

export function encodeBmpBlob(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Blob {
  const rowStride = width * 4
  const pixelArraySize = rowStride * height
  const fileSize = 54 + pixelArraySize
  const buf = new ArrayBuffer(fileSize)
  const view = new DataView(buf)
  view.setUint8(0, 0x42) // B
  view.setUint8(1, 0x4d) // M
  view.setUint32(2, fileSize, true)
  view.setUint32(10, 54, true)
  view.setUint32(14, 40, true) // DIB header size
  view.setInt32(18, width, true)
  view.setInt32(22, -height, true) // top-down
  view.setUint16(26, 1, true)
  view.setUint16(28, 32, true)
  view.setUint32(34, pixelArraySize, true)

  const out = new Uint8Array(buf)
  for (let i = 0; i < width * height; i += 1) {
    const s = i * 4
    const d = 54 + s
    out[d] = pixels[s + 2] ?? 0 // B
    out[d + 1] = pixels[s + 1] ?? 0 // G
    out[d + 2] = pixels[s] ?? 0 // R
    out[d + 3] = pixels[s + 3] ?? 255 // A
  }
  return new Blob([buf], { type: 'image/bmp' })
}

export async function encodeImageByFormat(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  format: ImageExportFormat,
): Promise<Blob> {
  if (format === 'bmp') return encodeBmpBlob(pixels, width, height)
  if (format === 'png') return encodePng(pixels, width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  const tmp = document.createElement('canvas')
  tmp.width = width
  tmp.height = height
  tmp.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  ctx.drawImage(tmp, 0, 0)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encoding failed'))), 'image/jpeg', 0.95)
  })
}

export function applyWatermarkRgba(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): { pixels: Uint8ClampedArray; width: number; height: number } {
  const barH = 14
  const nextH = height + barH
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = nextH
  const ctx = canvas.getContext('2d')
  if (!ctx) return { pixels, width, height }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  ctx.fillStyle = '#111419'
  ctx.fillRect(0, height, width, barH)
  ctx.fillStyle = '#e5e7eb'
  ctx.font = 'bold 9px monospace'
  ctx.textBaseline = 'middle'
  ctx.fillText('MADE WITH PXLB', 4, height + barH / 2)
  const out = ctx.getImageData(0, 0, width, nextH).data
  return { pixels: new Uint8ClampedArray(out), width, height: nextH }
}

export function orderFramesByDirection<T>(
  frames: readonly T[],
  direction: AnimationExportDirection,
): T[] {
  if (frames.length <= 1 || direction === 'forward') return [...frames]
  if (direction === 'reverse') return [...frames].reverse()
  // ping-pong without duplicating endpoints
  const midRev = frames.slice(1, frames.length - 1).reverse()
  return [...frames, ...midRev]
}

export function buildSpriteSheetJsonMetadata(
  title: string,
  frameCount: number,
  frameWidth: number,
  frameHeight: number,
  layout: SpriteSheetLayout,
  columns: number,
  outerPadding: number,
  innerPadding: number,
  scale: number,
): string {
  const cols =
    layout === 'horizontal'
      ? Math.max(1, frameCount)
      : layout === 'vertical'
        ? 1
        : Math.max(1, Math.min(frameCount, columns))
  const frames: Record<string, { x: number; y: number; w: number; h: number }> = {}
  for (let i = 0; i < frameCount; i += 1) {
    const c = i % cols
    const r = Math.floor(i / cols)
    frames[`frame_${i}`] = {
      x: (outerPadding + c * (frameWidth + innerPadding)) * scale,
      y: (outerPadding + r * (frameHeight + innerPadding)) * scale,
      w: frameWidth * scale,
      h: frameHeight * scale,
    }
  }
  return JSON.stringify({ meta: { app: 'PXLB Studio', title, scale }, frames }, null, 2)
}

export function buildSpriteSheetMetadataFormatted(
  format: SpriteSheetMetadataFormat,
  title: string,
  sheetWidth: number,
  sheetHeight: number,
  entries: readonly SheetMetadataFrameEntry[],
  scale: number,
): string {
  return buildExtendedSpriteSheetMetadata(format, title, sheetWidth, sheetHeight, entries, scale)
}
