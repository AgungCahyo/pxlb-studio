import {
  UNASSIGNED_TILE_INDEX,
  DEFAULT_ENGINE_VERSION,
  assertValidDocument,
  createEmptyPixelBuffer,
  createIdFactory,
  createPixelBufferFromBytes,
  migrateTileSystemDocument,
  normalizeArtworkStats,
  normalizeDocumentEffects,
  normalizeGridConfig,
  normalizePerspectiveGuideConfig,
  type ArtworkStats,
  type BlendMode,
  type Cel,
  type DocumentEffect,
  type Frame,
  type FrameTag,
  type GridConfig,
  type Guide,
  type Id,
  type LayerNode,
  type PaletteArrangement,
  type PerspectiveGuideConfig,
  type PixelBuffer,
  type Project3DSettings,
  type ProjectDocument,
  type ReferenceLayerConfig,
  type TextObject,
  type TilemapContent,
  type TilemapProjectData,
  type TilesetArrangement,
  type TilesetAsset,
  type TilesetSlicingMode,
  type TilesetSlicingRule,
  type TilesetSourceAsset,
  type TilesetTile,
  type TilesetTileDefinition,
} from '@pxlb/document'
import {
  decodeVolumetricBinary,
  encodeVolumetricBinary,
} from '@pxlb/volumetric'
import { importedCanvasEdge } from './canvasLimitsCore'
import { hexToRgb, rgbToHex } from './colorUtils'
import { clampPaletteColumns, syncPaletteLayoutSlots } from './palettePlacement'
import { normalizeProject3DSettings } from './three/settings'

const makeId = createIdFactory('px')

function ensureUniqueId(id: string, existing: Set<string>): string {
  let candidate = id || makeId('doc')
  while (existing.has(candidate)) {
    candidate = makeId('doc')
  }
  existing.add(candidate)
  return candidate
}

// ============================================================================
// Pure-TypeScript RFC 1950 Zlib (Adler-32 + RFC 1951 Deflate / Full Inflate)
// Works synchronously in both browser and Node/Vitest without external packages.
// ============================================================================

function adler32(data: Uint8Array): number {
  let a = 1
  let b = 0
  const MOD = 65521
  for (let i = 0; i < data.length; i += 1) {
    a = (a + data[i]!) % MOD
    b = (b + a) % MOD
  }
  return ((b << 16) | a) >>> 0
}

/** Compress bytes using RFC 1950 zlib stream (uncompressed stored blocks, 100% compliant). */
export function zlibCompress(input: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535
  const blockCount = Math.max(1, Math.ceil(input.length / MAX_BLOCK))
  const out = new Uint8Array(2 + input.length + blockCount * 5 + 4)
  // CMF = 0x78 (Deflate, 32K window), FLG = 0x01 (FCHECK makes 0x7801 % 31 === 0)
  out[0] = 0x78
  out[1] = 0x01

  let pos = 2
  if (input.length === 0) {
    out[pos++] = 0x01 // BFINAL=1, BTYPE=00 (stored)
    out[pos++] = 0x00
    out[pos++] = 0x00
    out[pos++] = 0xff
    out[pos++] = 0xff
  } else {
    let offset = 0
    while (offset < input.length) {
      const len = Math.min(MAX_BLOCK, input.length - offset)
      const isFinal = offset + len >= input.length
      out[pos++] = isFinal ? 0x01 : 0x00
      out[pos++] = len & 0xff
      out[pos++] = (len >>> 8) & 0xff
      const nlen = (~len) & 0xffff
      out[pos++] = nlen & 0xff
      out[pos++] = (nlen >>> 8) & 0xff
      out.set(input.subarray(offset, offset + len), pos)
      pos += len
      offset += len
    }
  }

  const chk = adler32(input)
  out[pos++] = (chk >>> 24) & 0xff
  out[pos++] = (chk >>> 16) & 0xff
  out[pos++] = (chk >>> 8) & 0xff
  out[pos++] = chk & 0xff
  return out.subarray(0, pos)
}

interface HuffmanTree {
  readonly counts: Int32Array
  readonly symbols: Int32Array
}

function buildHuffmanTree(lengths: readonly number[], numSymbols: number): HuffmanTree {
  const MAX_BITS = 15
  const counts = new Int32Array(MAX_BITS + 1)
  for (let i = 0; i < numSymbols; i += 1) {
    const len = lengths[i] ?? 0
    if (len > 0 && len <= MAX_BITS) counts[len] = (counts[len] ?? 0) + 1
  }
  const offsets = new Int32Array(MAX_BITS + 1)
  let total = 0
  for (let bits = 1; bits <= MAX_BITS; bits += 1) {
    offsets[bits] = total
    total += counts[bits]!
  }
  const symbols = new Int32Array(total)
  for (let sym = 0; sym < numSymbols; sym += 1) {
    const len = lengths[sym] ?? 0
    if (len !== 0) {
      const idx = offsets[len]!
      symbols[idx] = sym
      offsets[len] = idx + 1
    }
  }
  return { counts, symbols }
}

const FIXED_LIT_TREE: HuffmanTree = (() => {
  const lens = new Array<number>(288)
  for (let i = 0; i <= 143; i += 1) lens[i] = 8
  for (let i = 144; i <= 255; i += 1) lens[i] = 9
  for (let i = 256; i <= 279; i += 1) lens[i] = 7
  for (let i = 280; i <= 287; i += 1) lens[i] = 8
  return buildHuffmanTree(lens, 288)
})()

const FIXED_DIST_TREE: HuffmanTree = (() => {
  const lens = new Array<number>(32).fill(5)
  return buildHuffmanTree(lens, 32)
})()

const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115,
  131, 163, 195, 227, 258,
]
const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
]
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537,
  2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
]
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12,
  13, 13,
]
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

export function deflateRawDecompress(
  src: Uint8Array,
  startOffset = 0,
  maxBytes = 64 * 1024 * 1024,
): Uint8Array {
  let bytePos = startOffset
  let bitBuf = 0
  let bitCount = 0

  const ensureBits = (n: number) => {
    while (bitCount < n) {
      if (bytePos >= src.length) throw new Error('Unexpected end of deflate stream')
      bitBuf |= src[bytePos++]! << bitCount
      bitCount += 8
    }
  }

  const readBits = (n: number): number => {
    if (n === 0) return 0
    ensureBits(n)
    const v = bitBuf & ((1 << n) - 1)
    bitBuf >>>= n
    bitCount -= n
    return v
  }

  const alignToByte = () => {
    bitBuf = 0
    bitCount = 0
  }

  const decodeSymbol = (tree: HuffmanTree): number => {
    let code = 0
    let first = 0
    let index = 0
    for (let len = 1; len <= 15; len += 1) {
      code |= readBits(1)
      const count = tree.counts[len]!
      if (code - count < first) {
        return tree.symbols[index + (code - first)]!
      }
      index += count
      first += count
      first <<= 1
      code <<= 1
    }
    throw new Error('Invalid Huffman symbol in deflate stream')
  }

  const out: number[] = []
  const pushByte = (b: number) => {
    if (out.length >= maxBytes) {
      throw new Error('Deflate stream exceeds maximum allowed size')
    }
    out.push(b)
  }

  let bfinal = 0
  while (bfinal === 0) {
    bfinal = readBits(1)
    const btype = readBits(2)
    if (btype === 0) {
      alignToByte()
      if (bytePos + 4 > src.length) throw new Error('Truncated stored block')
      const len = src[bytePos]! | (src[bytePos + 1]! << 8)
      const nlen = src[bytePos + 2]! | (src[bytePos + 3]! << 8)
      bytePos += 4
      if ((len ^ 0xffff) !== nlen) throw new Error('Corrupt stored block length')
      if (bytePos + len > src.length) throw new Error('Truncated stored block data')
      for (let i = 0; i < len; i += 1) pushByte(src[bytePos++]!)
    } else if (btype === 1 || btype === 2) {
      let litTree = FIXED_LIT_TREE
      let distTree = FIXED_DIST_TREE
      if (btype === 2) {
        const hlit = readBits(5) + 257
        const hdist = readBits(5) + 1
        const hclen = readBits(4) + 4
        const clLens = new Array<number>(19).fill(0)
        for (let i = 0; i < hclen; i += 1) {
          clLens[CL_ORDER[i]!] = readBits(3)
        }
        const clTree = buildHuffmanTree(clLens, 19)
        const total = hlit + hdist
        const lens = new Array<number>(total).fill(0)
        let idx = 0
        while (idx < total) {
          const sym = decodeSymbol(clTree)
          if (sym < 16) {
            lens[idx++] = sym
          } else if (sym === 16) {
            const rep = readBits(2) + 3
            const prev = idx > 0 ? lens[idx - 1]! : 0
            for (let k = 0; k < rep && idx < total; k += 1) lens[idx++] = prev
          } else if (sym === 17) {
            const rep = readBits(3) + 3
            for (let k = 0; k < rep && idx < total; k += 1) lens[idx++] = 0
          } else if (sym === 18) {
            const rep = readBits(7) + 11
            for (let k = 0; k < rep && idx < total; k += 1) lens[idx++] = 0
          }
        }
        litTree = buildHuffmanTree(lens.slice(0, hlit), hlit)
        distTree = buildHuffmanTree(lens.slice(hlit, total), hdist)
      }

      while (true) {
        const sym = decodeSymbol(litTree)
        if (sym < 256) {
          pushByte(sym)
        } else if (sym === 256) {
          break
        } else {
          const lenIdx = sym - 257
          if (lenIdx < 0 || lenIdx >= LENGTH_BASE.length) {
            throw new Error('Invalid deflate length code')
          }
          const length = LENGTH_BASE[lenIdx]! + readBits(LENGTH_EXTRA[lenIdx]!)
          const distSym = decodeSymbol(distTree)
          if (distSym < 0 || distSym >= DIST_BASE.length) {
            throw new Error('Invalid deflate distance code')
          }
          const distance = DIST_BASE[distSym]! + readBits(DIST_EXTRA[distSym]!)
          for (let i = 0; i < length; i += 1) {
            const ref = out.length - distance
            pushByte(ref >= 0 ? out[ref]! : 0)
          }
        }
      }
    } else {
      throw new Error('Reserved deflate block type 3')
    }
  }

  return new Uint8Array(out)
}

/** Decompress RFC 1950 zlib stream (stored, fixed Huffman, and dynamic Huffman). */
export function zlibDecompress(src: Uint8Array): Uint8Array {
  if (src.length < 6) throw new Error('Invalid zlib stream: too short')
  const cmf = src[0]!
  const flg = src[1]!
  if ((cmf & 0x0f) !== 8 || ((cmf << 8) | flg) % 31 !== 0) {
    throw new Error('Invalid zlib header')
  }
  const hasFdict = (flg & 0x20) !== 0
  return deflateRawDecompress(src, hasFdict ? 6 : 2)
}

// ============================================================================
// Little-Endian Binary Writer & Reader + IEEE 754 Float16
// ============================================================================

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder('utf-8')

function float16ToNumber(bits: number): number {
  const s = (bits & 0x8000) !== 0 ? -1 : 1
  const e = (bits >> 10) & 0x1f
  const f = bits & 0x03ff
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024)
  if (e === 31) return f === 0 ? s * Infinity : NaN
  return s * Math.pow(2, e - 15) * (1 + f / 1024)
}

function numberToFloat16(val: number): number {
  if (Number.isNaN(val)) return 0x7e00
  const sign = val < 0 || Object.is(val, -0) ? 0x8000 : 0
  const abs = Math.abs(val)
  if (abs === 0) return sign
  if (!Number.isFinite(abs)) return sign | 0x7c00
  const exp = Math.floor(Math.log2(abs))
  if (exp < -14) {
    const sub = Math.round(abs / Math.pow(2, -24))
    return sign | Math.min(0x03ff, sub)
  }
  if (exp > 15) return sign | 0x7c00
  const mant = Math.round((abs / Math.pow(2, exp) - 1) * 1024)
  if (mant >= 1024) {
    const e2 = exp + 1
    if (e2 > 15) return sign | 0x7c00
    return sign | ((e2 + 15) << 10)
  }
  return sign | ((exp + 15) << 10) | mant
}

class BinaryWriter {
  private buf: Uint8Array
  private view: DataView
  private pos = 0

  constructor(initialCapacity = 4096) {
    this.buf = new Uint8Array(initialCapacity)
    this.view = new DataView(this.buf.buffer)
  }

  private ensure(extra: number): void {
    if (this.pos + extra <= this.buf.length) return
    let nextCap = this.buf.length * 2
    while (nextCap < this.pos + extra) nextCap *= 2
    const next = new Uint8Array(nextCap)
    next.set(this.buf.subarray(0, this.pos))
    this.buf = next
    this.view = new DataView(this.buf.buffer)
  }

  writeU8(v: number): void {
    this.ensure(1)
    this.view.setUint8(this.pos, v & 0xff)
    this.pos += 1
  }

  writeU16(v: number): void {
    this.ensure(2)
    this.view.setUint16(this.pos, v & 0xffff, true)
    this.pos += 2
  }

  writeI16(v: number): void {
    this.ensure(2)
    this.view.setInt16(this.pos, v, true)
    this.pos += 2
  }

  writeU32(v: number): void {
    this.ensure(4)
    this.view.setUint32(this.pos, v >>> 0, true)
    this.pos += 4
  }

  writeI32(v: number): void {
    this.ensure(4)
    this.view.setInt32(this.pos, v | 0, true)
    this.pos += 4
  }

  writeU64(v: number): void {
    this.ensure(8)
    const lo = v >>> 0
    const hi = Math.floor(v / 0x100000000) >>> 0
    this.view.setUint32(this.pos, lo, true)
    this.view.setUint32(this.pos + 4, hi, true)
    this.pos += 8
  }

  writeF16(v: number): void {
    this.writeU16(numberToFloat16(v))
  }

  writeF32(v: number): void {
    this.ensure(4)
    this.view.setFloat32(this.pos, v, true)
    this.pos += 4
  }

  writeF64(v: number): void {
    this.ensure(8)
    this.view.setFloat64(this.pos, v, true)
    this.pos += 8
  }

  writeBytes(bytes: Uint8Array): void {
    this.ensure(bytes.length)
    this.buf.set(bytes, this.pos)
    this.pos += bytes.length
  }

  writeZeros(count: number): void {
    this.ensure(count)
    this.buf.fill(0, this.pos, this.pos + count)
    this.pos += count
  }

  writeDumbString(str: string): Uint8Array {
    const encoded = textEncoder.encode(str)
    this.writeBytes(encoded)
    return encoded
  }

  writeLengthPrefixedString(str: string): void {
    const encoded = textEncoder.encode(str)
    this.writeU16(encoded.length)
    this.writeBytes(encoded)
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.pos)
  }
}

class BinaryReader {
  private readonly view: DataView
  private pos = 0

  constructor(private readonly buf: Uint8Array, start = 0, private readonly limit = buf.length) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
    this.pos = start
  }

  get remaining(): number {
    return Math.max(0, this.limit - this.pos)
  }

  get offset(): number {
    return this.pos
  }

  slice(length: number): BinaryReader {
    const end = Math.min(this.limit, this.pos + length)
    const sub = new BinaryReader(this.buf, this.pos, end)
    this.pos = end
    return sub
  }

  skip(n: number): void {
    this.pos = Math.min(this.limit, this.pos + n)
  }

  readU8(fallback = 0): number {
    if (this.remaining < 1) return fallback
    const v = this.view.getUint8(this.pos)
    this.pos += 1
    return v
  }

  readU16(fallback = 0): number {
    if (this.remaining < 2) return fallback
    const v = this.view.getUint16(this.pos, true)
    this.pos += 2
    return v
  }

  readI16(fallback = 0): number {
    if (this.remaining < 2) return fallback
    const v = this.view.getInt16(this.pos, true)
    this.pos += 2
    return v
  }

  readU32(fallback = 0): number {
    if (this.remaining < 4) return fallback
    const v = this.view.getUint32(this.pos, true)
    this.pos += 4
    return v
  }

  readI32(fallback = 0): number {
    if (this.remaining < 4) return fallback
    const v = this.view.getInt32(this.pos, true)
    this.pos += 4
    return v
  }

  readU64(fallback = 0): number {
    if (this.remaining < 8) return fallback
    const lo = this.view.getUint32(this.pos, true)
    const hi = this.view.getUint32(this.pos + 4, true)
    this.pos += 8
    return hi * 0x100000000 + lo
  }

  readF16(fallback = 0): number {
    if (this.remaining < 2) return fallback
    return float16ToNumber(this.readU16())
  }

  readF32(fallback = 0): number {
    if (this.remaining < 4) return fallback
    const v = this.view.getFloat32(this.pos, true)
    this.pos += 4
    return v
  }

  readBytes(length: number): Uint8Array {
    const actual = Math.min(this.remaining, Math.max(0, length))
    const out = this.buf.slice(this.pos, this.pos + actual)
    this.pos += actual
    return out
  }

  readDumbString(length: number): string {
    return textDecoder.decode(this.readBytes(length))
  }

  readString(fallback = ''): string {
    if (this.remaining < 2) return fallback
    const len = this.readU16()
    return this.readDumbString(len)
  }
}

// ============================================================================
// Blend Mode Mapping & Composite Helpers
// ============================================================================

const BLEND_TO_CODE: Readonly<Record<string, number>> = {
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

const CODE_TO_BLEND: readonly BlendMode[] = [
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

function writeRgbaTagColor(w: BinaryWriter, hex: string | null | undefined): void {
  if (!hex) {
    w.writeU8(0)
    w.writeU8(0)
    w.writeU8(0)
    w.writeU8(0)
    return
  }
  const { r, g, b } = hexToRgb(hex)
  w.writeU8(r)
  w.writeU8(g)
  w.writeU8(b)
  w.writeU8(255)
}

function readRgbaTagColor(r: BinaryReader): { r: number; g: number; b: number; a: number } {
  return { r: r.readU8(), g: r.readU8(), b: r.readU8(), a: r.readU8() }
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',')
  if (comma < 0 || typeof atob !== 'function') return new Uint8Array(0)
  const b64 = dataUrl.slice(comma + 1)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToPngDataUrl(bytes: Uint8Array): string {
  if (bytes.length === 0 || typeof btoa !== 'function') return ''
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return `data:image/png;base64,${btoa(bin)}`
}

function premultiplyRgba(straight: Uint8Array): Uint8Array {
  const out = new Uint8Array(straight.length)
  for (let i = 0; i < straight.length; i += 4) {
    const a = straight[i + 3] ?? 0
    if (a === 255) {
      out[i] = straight[i]!
      out[i + 1] = straight[i + 1]!
      out[i + 2] = straight[i + 2]!
      out[i + 3] = 255
    } else if (a > 0) {
      out[i] = Math.round(((straight[i] ?? 0) * a) / 255)
      out[i + 1] = Math.round(((straight[i + 1] ?? 0) * a) / 255)
      out[i + 2] = Math.round(((straight[i + 2] ?? 0) * a) / 255)
      out[i + 3] = a
    }
  }
  return out
}

function unpremultiplyRgba(premul: Uint8Array): Uint8Array {
  const out = new Uint8Array(premul.length)
  for (let i = 0; i < premul.length; i += 4) {
    const a = premul[i + 3] ?? 0
    if (a === 255) {
      out[i] = premul[i]!
      out[i + 1] = premul[i + 1]!
      out[i + 2] = premul[i + 2]!
      out[i + 3] = 255
    } else if (a > 0) {
      out[i] = Math.min(255, Math.round(((premul[i] ?? 0) * 255) / a))
      out[i + 1] = Math.min(255, Math.round(((premul[i + 1] ?? 0) * 255) / a))
      out[i + 2] = Math.min(255, Math.round(((premul[i + 2] ?? 0) * 255) / a))
      out[i + 3] = a
    }
  }
  return out
}

function writeEntryModel(w: BinaryWriter, entryType: number, id: string): void {
  const idBytes = textEncoder.encode(id)
  const contentLen = 1 + idBytes.length
  // Entry Header (16 bytes)
  w.writeU32(contentLen)
  w.writeU8(entryType)
  w.writeZeros(11)
  // Entry Content
  w.writeU8(idBytes.length)
  w.writeBytes(idBytes)
}

function readEntryModel(r: BinaryReader): { entryType: number; id: string } {
  const header = r.slice(16)
  const size = header.readU32()
  const entryType = header.readU8()
  const content = r.slice(size)
  const idLen = content.readU8()
  const id = content.readDumbString(idLen)
  return { entryType, id }
}

function writeFrameModel(
  w: BinaryWriter,
  frame: Frame,
  contentId: string,
  celOpacity: number,
  zIndexOverride: number | null,
  customData?: string | null,
): void {
  const frameIdBytes = textEncoder.encode(frame.id)
  const contentIdBytes = textEncoder.encode(contentId)
  const cw = new BinaryWriter(256)
  cw.writeBytes(frameIdBytes)
  cw.writeU32(Math.max(20, Math.round(frame.durationMs)))
  cw.writeU8(0) // Selected
  cw.writeBytes(contentIdBytes)
  // 2 means use Layer opacity; 0..1 when cel overrides opacity
  cw.writeF16(celOpacity >= 100 ? 2 : Math.max(0, Math.min(1, celOpacity / 100)))
  cw.writeI16(zIndexOverride ?? 0)
  if (customData && customData.length > 0) {
    cw.writeU64(1)
    const strWriter = new BinaryWriter(128)
    strWriter.writeLengthPrefixedString(customData)
    const strBytes = strWriter.toUint8Array()
    // CustomData header (16 bytes)
    cw.writeU64(strBytes.length)
    cw.writeU8(0)
    cw.writeZeros(7)
    cw.writeBytes(strBytes)
  } else {
    cw.writeU64(0)
  }
  const content = cw.toUint8Array()

  // Frame Header (32 bytes)
  w.writeU32(content.length)
  w.writeU8(frameIdBytes.length)
  w.writeU8(contentIdBytes.length)
  w.writeZeros(26)
  w.writeBytes(content)
}

interface ParsedPxFrame {
  id: string
  durationMs: number
  contentId: string
  opacity: number
  zIndexOverride: number | null
  customData: string | null
}

function readFrameModel(r: BinaryReader, fallbackIndex: number): ParsedPxFrame {
  const header = r.slice(32)
  const size = header.readU32()
  const idLen = header.readU8()
  const contentIdLen = header.readU8()
  const content = r.slice(size)
  const id = content.readDumbString(idLen) || `frame_${fallbackIndex}`
  const durationMs = Math.max(20, content.readU32(100))
  content.readU8(0) // Selected
  const contentId = content.readDumbString(contentIdLen)
  const rawOpacity = content.remaining >= 2 ? content.readF16(2) : 2
  const opacity = rawOpacity > 1.5 ? 100 : Math.round(Math.max(0, Math.min(1, rawOpacity)) * 100)
  const zRaw = content.remaining >= 2 ? content.readI16(0) : 0
  const zIndexOverride = zRaw !== 0 ? zRaw : null
  let customData: string | null = null
  if (content.remaining >= 8) {
    const customCount = content.readU64(0)
    if (customCount > 0 && content.remaining >= 16) {
      const ch = content.slice(16)
      const cSize = ch.readU64(0)
      const cType = ch.readU8(0)
      const cBody = content.slice(cSize)
      if (cType === 0) customData = cBody.readString()
    }
  }
  return { id, durationMs, contentId, opacity, zIndexOverride, customData }
}

// ============================================================================
// Public Encoder & Decoder
// ============================================================================

export function encodePxBinary(doc: ProjectDocument): Uint8Array {
  const isIndexed = doc.colorMode === 'indexed8'
  const w = new BinaryWriter(16384)
  const docIdBytes = textEncoder.encode(doc.id)

  // Collect attached cropping/clipping mask IDs per base layer/group in sibling lists
  const attachedCroppingMasks = new Map<string, string[]>()
  const attachedClippingMasks = new Map<string, string[]>()
  const maskChildIds = new Set<string>()
  const collectAttachedMasks = (siblings: readonly string[]): void => {
    let currentOwnerId: string | null = null
    for (const id of siblings) {
      const l = doc.layers[id]
      if (!l) continue
      if (currentOwnerId !== null && l.croppingMask === true) {
        const arr = attachedCroppingMasks.get(currentOwnerId) ?? []
        arr.push(id)
        attachedCroppingMasks.set(currentOwnerId, arr)
        maskChildIds.add(id)
        continue
      }
      if (currentOwnerId !== null && l.clippingMask === true) {
        const arr = attachedClippingMasks.get(currentOwnerId) ?? []
        arr.push(id)
        attachedClippingMasks.set(currentOwnerId, arr)
        maskChildIds.add(id)
        continue
      }
      currentOwnerId = id
    }
  }
  collectAttachedMasks(doc.rootLayerIds)
  for (const l of Object.values(doc.layers)) {
    if (l.kind === 'group') collectAttachedMasks(l.children)
  }

  const entryTypeOf = (id: string): number => {
    const layer = doc.layers[id]
    return layer?.kind === 'group'
      ? 1
      : layer?.kind === 'reference'
        ? 2
        : layer?.kind === 'tilemap'
          ? 3
          : layer?.kind === 'magic'
            ? 4
            : 0
  }

  // Root entries (non-mask nodes; masks live in their owner's cropping/clipping lists)
  const rootNonMaskIds = doc.rootLayerIds.filter((id) => !maskChildIds.has(id))
  w.writeU64(rootNonMaskIds.length)
  for (const rootId of rootNonMaskIds) {
    writeEntryModel(w, entryTypeOf(rootId), rootId)
  }

  const allLayers = Object.values(doc.layers)
  const groups = allLayers.filter((l) => l.kind === 'group')
  const regularLayers = allLayers.filter((l) => l.kind === 'raster')
  const refLayers = allLayers.filter((l) => l.kind === 'reference')
  const tilemapLayers = allLayers.filter((l) => l.kind === 'tilemap')

  // Groups
  w.writeU64(groups.length)
  for (const grp of groups) {
    const idBytes = textEncoder.encode(grp.id)
    const nameBytes = textEncoder.encode(grp.name)
    const gw = new BinaryWriter(256)
    gw.writeBytes(idBytes)
    gw.writeBytes(nameBytes)
    const grpChildren = grp.children.filter((cid) => !maskChildIds.has(cid))
    gw.writeU64(grpChildren.length)
    for (const cid of grpChildren) {
      writeEntryModel(gw, entryTypeOf(cid), cid)
    }
    gw.writeF16(grp.opacity / 100)
    gw.writeU8(grp.visible ? 1 : 0)
    gw.writeU8(grp.locked ? 1 : 0)
    gw.writeU8(0) // selected
    gw.writeU8(grp.alphaLock ? 1 : 0)
    gw.writeU8(grp.collapsed ? 0 : 1) // expanded
    const grpCrops = attachedCroppingMasks.get(grp.id) ?? []
    const grpClips = attachedClippingMasks.get(grp.id) ?? []
    gw.writeU64(grpCrops.length)
    for (const cid of grpCrops) writeEntryModel(gw, entryTypeOf(cid), cid)
    gw.writeU64(grpClips.length)
    for (const cid of grpClips) writeEntryModel(gw, entryTypeOf(cid), cid)
    writeRgbaTagColor(gw, grp.colorTag)
    const content = gw.toUint8Array()
    // Group header (32 bytes)
    w.writeU32(content.length)
    w.writeU8(idBytes.length)
    w.writeU8(nameBytes.length)
    w.writeU8(0b00001111)
    w.writeZeros(25)
    w.writeBytes(content)
  }

  // Regular Layers + FrameContents
  const frameContentsToWrite: {
    id: string
    uncompressedLen: number
    compressed: Uint8Array
  }[] = []
  const seenFrameContentIds = new Set<string>()

  w.writeU64(regularLayers.length)
  for (const layer of regularLayers) {
    const idBytes = textEncoder.encode(layer.id)
    const nameBytes = textEncoder.encode(layer.name)
    const lw = new BinaryWriter(512)
    lw.writeBytes(idBytes)
    lw.writeBytes(nameBytes)
    lw.writeU64(doc.frames.length)
    for (const frame of doc.frames) {
      const cel = Object.values(doc.cels).find(
        (c) => c.layerId === layer.id && c.frameId === frame.id,
      )
      const sourceCel = cel?.linkedFrom ? doc.cels[cel.linkedFrom] ?? cel : cel
      const contentId = sourceCel?.id ?? makeId(`fc_${layer.id}_${frame.id}`)
      writeFrameModel(
        lw,
        frame,
        contentId,
        cel?.opacity ?? 100,
        cel?.zIndexOverride ?? null,
        cel?.customData ?? null,
      )
      if (!seenFrameContentIds.has(contentId)) {
        seenFrameContentIds.add(contentId)
        const buf = sourceCel?.buffer
        let rawBytes: Uint8Array
        if (buf && buf.kind === 'indexed8') {
          rawBytes = buf.data.toUint8Array()
        } else if (buf && buf.kind === 'rgba8') {
          rawBytes = premultiplyRgba(buf.data.toUint8Array())
        } else {
          rawBytes = new Uint8Array(doc.canvas.width * doc.canvas.height * (isIndexed ? 1 : 4))
        }
        frameContentsToWrite.push({
          id: contentId,
          uncompressedLen: rawBytes.length,
          compressed: zlibCompress(rawBytes),
        })
      }
    }
    lw.writeF16(layer.opacity / 100)
    lw.writeU8(layer.visible ? 1 : 0)
    lw.writeU8(layer.locked ? 1 : 0)
    lw.writeU8(0) // selected
    lw.writeU8(layer.alphaLock ? 1 : 0)
    lw.writeU16(BLEND_TO_CODE[layer.blend] ?? 0)
    lw.writeU8(layer.linkOnDuplicate ? 1 : 0)
    const layerCrops = attachedCroppingMasks.get(layer.id) ?? []
    const layerClips = attachedClippingMasks.get(layer.id) ?? []
    lw.writeU64(layerCrops.length) // cropping masks
    for (const cid of layerCrops) writeEntryModel(lw, entryTypeOf(cid), cid)
    lw.writeU64(layerClips.length) // clipping masks
    for (const cid of layerClips) writeEntryModel(lw, entryTypeOf(cid), cid)
    writeRgbaTagColor(lw, layer.colorTag)
    lw.writeU64(0) // Fxs
    const content = lw.toUint8Array()

    w.writeU32(content.length)
    w.writeU8(idBytes.length)
    w.writeU8(nameBytes.length)
    w.writeU8(0b00001111)
    w.writeZeros(25)
    w.writeBytes(content)
  }

  // FrameContents
  w.writeU64(frameContentsToWrite.length)
  for (const fc of frameContentsToWrite) {
    const idBytes = textEncoder.encode(fc.id)
    const contentLen = idBytes.length + fc.compressed.length
    // FrameContent Header (32 bytes)
    w.writeU64(contentLen)
    w.writeU8(idBytes.length)
    w.writeU32(fc.uncompressedLen)
    w.writeU32(fc.compressed.length)
    w.writeU8(0b00000001)
    w.writeZeros(14)
    w.writeBytes(idBytes)
    w.writeBytes(fc.compressed)
  }

  // Palette ([ARGBColor], skip index 0 paper sentinel if present so index 0 stays palette start or keep full colors)
  w.writeU64(doc.palette.colors.length)
  for (const hex of doc.palette.colors) {
    const { r, g, b } = hexToRgb(hex)
    w.writeU8(r)
    w.writeU8(g)
    w.writeU8(b)
    w.writeU8(255)
  }

  // ReferenceLayers + PNG datas
  const refPngs: Uint8Array[] = []
  w.writeU64(refLayers.length)
  for (const rl of refLayers) {
    const firstFrame = rl.referenceConfig?.frames[0]
    const pngBytes = firstFrame?.dataUrl ? dataUrlToBytes(firstFrame.dataUrl) : new Uint8Array(0)
    refPngs.push(pngBytes)
    const idBytes = textEncoder.encode(rl.id)
    const nameBytes = textEncoder.encode(rl.name)
    const rw = new BinaryWriter(256)
    rw.writeBytes(idBytes)
    rw.writeBytes(pngBytes)
    rw.writeBytes(nameBytes)
    rw.writeF16(rl.opacity / 100)
    rw.writeU8(rl.visible ? 1 : 0)
    rw.writeU8(0) // selected
    rw.writeI32(rl.referenceConfig?.offsetX ?? 0)
    rw.writeI32(rl.referenceConfig?.offsetY ?? 0)
    rw.writeU32(
      Math.max(1, Math.round((firstFrame?.width ?? doc.canvas.width) * (rl.referenceConfig?.scale ?? 1))),
    )
    rw.writeU32(
      Math.max(1, Math.round((firstFrame?.height ?? doc.canvas.height) * (rl.referenceConfig?.scale ?? 1))),
    )
    rw.writeF32(0) // rotation
    writeRgbaTagColor(rw, rl.colorTag)
    rw.writeU8(0) // flip axes
    const content = rw.toUint8Array()
    // ReferenceLayer Header (32 bytes)
    w.writeU32(content.length)
    w.writeU64(pngBytes.length)
    w.writeU8(idBytes.length)
    w.writeU8(nameBytes.length)
    w.writeZeros(18)
    w.writeBytes(content)
  }

  // PNG data for reference images [[Byte]]
  w.writeU64(refPngs.length)
  for (const png of refPngs) {
    w.writeU64(png.length)
    w.writeBytes(png)
  }

  // SymmetryLines [] (encode X/Y if active)
  const symLines: { id: string; ox: number; oy: number; angle: number }[] = []
  if (doc.symmetry.x) {
    symLines.push({ id: 'sym-x', ox: doc.canvas.width / 2, oy: doc.canvas.height / 2, angle: 0 })
  }
  if (doc.symmetry.y) {
    symLines.push({
      id: 'sym-y',
      ox: doc.canvas.width / 2,
      oy: doc.canvas.height / 2,
      angle: Math.PI / 2,
    })
  }
  w.writeU64(symLines.length)
  for (const s of symLines) {
    const idBytes = textEncoder.encode(s.id)
    const sw = new BinaryWriter(64)
    sw.writeBytes(idBytes)
    sw.writeU8(56)
    sw.writeU8(189)
    sw.writeU8(248)
    sw.writeU8(255)
    sw.writeU8(0) // selected
    sw.writeU8(1) // enabled
    sw.writeF32(s.ox)
    sw.writeF32(s.oy)
    sw.writeF32(s.angle)
    sw.writeU8(1)
    sw.writeU8(0) // mirror
    const content = sw.toUint8Array()
    // SymmetryLine header (16 bytes)
    w.writeU32(content.length)
    w.writeU8(idBytes.length)
    w.writeU8(0b00000011)
    w.writeZeros(10)
    w.writeBytes(content)
  }

  // Tags
  const tags = doc.frames[0]?.tags ?? []
  w.writeU64(tags.length)
  for (const tag of tags) {
    const idBytes = textEncoder.encode(tag.id)
    const nameBytes = textEncoder.encode(tag.label)
    const tw = new BinaryWriter(64)
    tw.writeBytes(idBytes)
    tw.writeBytes(nameBytes)
    tw.writeU16(tag.start)
    tw.writeU16(tag.end)
    tw.writeU8(0) // selected
    writeRgbaTagColor(tw, tag.color)
    tw.writeU8(0) // forward
    tw.writeU16(0) // loop count
    const content = tw.toUint8Array()
    // Tag header (16 bytes)
    w.writeU32(content.length)
    w.writeU8(idBytes.length)
    w.writeU8(nameBytes.length)
    w.writeZeros(10)
    w.writeBytes(content)
  }

  // Tilesets
  const tilesets = Object.values(doc.tilesets ?? {})
  w.writeU64(tilesets.length)
  for (const ts of tilesets) {
    const tsw = new BinaryWriter(1024)
    tsw.writeLengthPrefixedString(ts.id)
    tsw.writeLengthPrefixedString(ts.name)
    tsw.writeU32(ts.tileWidth)
    tsw.writeU32(ts.tileHeight)
    tsw.writeU64(ts.tiles.length)
    for (const tile of ts.tiles) {
      const tileRaw = tile.pixels.length > 0 ? dataUrlToBytes(`data:application/octet-stream;base64,${tile.pixels}`) : new Uint8Array(0)
      const compressed = zlibCompress(tileRaw)
      tsw.writeU64(compressed.length)
      tsw.writeBytes(compressed)
    }
    tsw.writeU16(ts.tilesPerRow ?? 6)
    writeRgbaTagColor(tsw, ts.gridColor ?? '#000000')
    if (ts.arrangement === 'anywhere' || ts.layoutSlots !== undefined) {
      const idToDense = new Map<number, number>()
      ts.tiles.forEach((tile, denseIdx) => idToDense.set(tile.id, denseIdx))
      const slots = ts.layoutSlots ?? ts.tiles.map((_, idx) => idx)
      tsw.writeU8(ts.arrangement === 'anywhere' ? 1 : 0)
      tsw.writeU16(slots.length)
      for (const slot of slots) {
        if (slot === null) {
          tsw.writeU16(UNASSIGNED_TILE_INDEX)
        } else {
          tsw.writeU16(idToDense.get(slot) ?? UNASSIGNED_TILE_INDEX)
        }
      }
    }
    const content = tsw.toUint8Array()
    // Tileset header (32 bytes)
    w.writeU32(content.length)
    w.writeZeros(28)
    w.writeBytes(content)
  }

  // TilemapLayers + TilemapFrameContents
  const tilemapContents: { id: string; data: TilemapContent }[] = []
  w.writeU64(tilemapLayers.length)
  for (const tl of tilemapLayers) {
    const tlw = new BinaryWriter(256)
    tlw.writeLengthPrefixedString(tl.id)
    tlw.writeLengthPrefixedString(tl.tilesetId ?? '')
    tlw.writeLengthPrefixedString(tl.name)
    tlw.writeU64(doc.frames.length)
    for (const frame of doc.frames) {
      const cel = Object.values(doc.cels).find(
        (c) => c.layerId === tl.id && c.frameId === frame.id,
      )
      const tcId = `${cel?.id ?? `${tl.id}_${frame.id}`}_tm`
      writeFrameModel(
        tlw,
        frame,
        tcId,
        cel?.opacity ?? 100,
        cel?.zIndexOverride ?? null,
        cel?.customData ?? null,
      )
      if (cel?.tilemapContent) {
        tilemapContents.push({ id: tcId, data: cel.tilemapContent })
      } else {
        const tw = tl.tilemapConfig?.tileWidth ?? 8
        const th = tl.tilemapConfig?.tileHeight ?? 8
        const cols = Math.max(1, Math.ceil(doc.canvas.width / tw))
        const rows = Math.max(1, Math.ceil(doc.canvas.height / th))
        tilemapContents.push({
          id: tcId,
          data: {
            tileWidth: tw,
            tileHeight: th,
            columns: cols,
            rows,
            tileIndices: new Array(cols * rows).fill(UNASSIGNED_TILE_INDEX),
          },
        })
      }
    }
    tlw.writeF16(tl.opacity / 100)
    tlw.writeU8(tl.visible ? 1 : 0)
    tlw.writeU8(tl.locked ? 1 : 0)
    tlw.writeU8(0) // selected
    tlw.writeU8(tl.alphaLock ? 1 : 0)
    tlw.writeU16(BLEND_TO_CODE[tl.blend] ?? 0)
    tlw.writeU8(tl.linkOnDuplicate ? 1 : 0)
    writeRgbaTagColor(tlw, tl.colorTag)
    const content = tlw.toUint8Array()
    // TilemapLayer header (32 bytes)
    w.writeU32(content.length)
    w.writeZeros(28)
    w.writeBytes(content)
  }

  // TilemapFrameContent[]
  w.writeU64(tilemapContents.length)
  for (const tmc of tilemapContents) {
    const tcw = new BinaryWriter(512)
    tcw.writeLengthPrefixedString(tmc.id)
    tcw.writeU32(tmc.data.tileWidth)
    tcw.writeU32(tmc.data.tileHeight)
    tcw.writeU64(tmc.data.tileIndices.length * 2) // NOTE: UInt64 byte length per spec!
    for (const tileIdx of tmc.data.tileIndices) {
      tcw.writeU16(tileIdx)
    }
    const content = tcw.toUint8Array()
    // TilemapFrameContent header (32 bytes)
    w.writeU64(content.length)
    w.writeZeros(24)
    w.writeBytes(content)
  }

  // Color depth: 0 = RGB, 1 = Indexed
  w.writeU8(isIndexed ? 1 : 0)

  // Stats: Header (16 bytes) + 16 bytes body
  const stats = normalizeArtworkStats(doc.stats)
  w.writeU16(16)
  w.writeZeros(14)
  w.writeU32(stats.timeSpentSeconds)
  w.writeU32(stats.strokeCount)
  w.writeU32(stats.undoCount)
  w.writeU32(stats.redoCount)

  // Ignore byte
  w.writeU8(0)

  // CanvasGrid: Size + 2 ARGBColor
  const legacyGridW = Math.max(1, Math.min(512, Math.round(doc.grid?.cellWidth ?? 16)))
  const legacyGridH = Math.max(1, Math.min(512, Math.round(doc.grid?.cellHeight ?? 16)))
  w.writeU32(legacyGridW)
  w.writeU32(legacyGridH)
  w.writeU8(42)
  w.writeU8(46)
  w.writeU8(56)
  w.writeU8(255)
  w.writeU8(32)
  w.writeU8(36)
  w.writeU8(44)
  w.writeU8(255)

  // GuideLine (14 bytes header + body)
  w.writeU32(0)
  w.writeU16(14)
  w.writeU8(0)
  w.writeZeros(7)
  w.writeU32(16)
  w.writeU32(16)
  w.writeU8(62)
  w.writeU8(99)
  w.writeU8(221)
  w.writeU8(255)
  w.writeU8(1)
  w.writeU8(0)

  // Post-processors []
  w.writeU64(0)

  // PaletteOrganization Header (16 bytes, 0 = Packed, 1 = Anywhere)
  const palArrangement = doc.palette.arrangement === 'anywhere' ? 'anywhere' : 'packed'
  const palColumns = doc.palette.columns !== undefined ? clampPaletteColumns(doc.palette.columns) : undefined
  const palSyncedSlots =
    palArrangement === 'anywhere'
      ? syncPaletteLayoutSlots(doc.palette.colors, doc.palette.layoutSlots)
      : undefined
  if (palArrangement === 'anywhere' && palSyncedSlots !== undefined) {
    const cols = palColumns ?? clampPaletteColumns(doc.palette.columns)
    const rows = Math.max(1, Math.ceil(Math.max(1, palSyncedSlots.length) / cols))
    const poBody = new BinaryWriter(16 + palSyncedSlots.length)
    poBody.writeU32(cols)
    poBody.writeU32(rows)
    poBody.writeU64(palSyncedSlots.length)
    for (const slot of palSyncedSlots) {
      poBody.writeU8(slot === null ? 1 : 0)
    }
    const poBytes = poBody.toUint8Array()
    w.writeU16(poBytes.length)
    w.writeU8(1)
    w.writeZeros(13)
    w.writeBytes(poBytes)
  } else {
    w.writeU16(0)
    w.writeU8(0)
    w.writeZeros(13)
  }

  // Should record timelapse
  w.writeU8(0)

  // Tiled corners
  w.writeU8(0)

  // Modifiers []
  w.writeU64(0)

  // Pixel size (1, 1)
  w.writeU32(1)
  w.writeU32(1)

  // Magic layers []
  w.writeU64(0)

  // Optional PXLB extension preserving exact sparse Anywhere hex slots & non-packed columns
  if (palArrangement === 'anywhere' && palSyncedSlots !== undefined) {
    const extBytes = textEncoder.encode(
      JSON.stringify({
        columns: palColumns ?? 8,
        layoutSlots: palSyncedSlots,
      }),
    )
    w.writeBytes(textEncoder.encode('PXPL'))
    w.writeU32(extBytes.length)
    w.writeBytes(extBytes)
  }

  // Optional PXLB extension preserving non-destructive Lighting & Visual Effects stack
  if (doc.effects && doc.effects.length > 0) {
    const fxBytes = textEncoder.encode(JSON.stringify(doc.effects))
    w.writeBytes(textEncoder.encode('PXFX'))
    w.writeU32(fxBytes.length)
    w.writeBytes(fxBytes)
  }

  // Optional PXLB extension preserving guides, slices, cel spatial overflow, text objects, 3D settings, grid, and perspective guides
  const hasGuides = doc.guides.length > 0
  const hasSlices = (doc.slices?.length ?? 0) > 0
  const hasTextObjects = Object.keys(doc.textObjects).length > 0
  const hasThreeD = doc.threeD !== undefined
  const hasGrid = doc.grid !== undefined
  const hasPerspectiveGuides = doc.perspectiveGuides !== undefined
  const celIds = Object.values(doc.cels).map((cel) => ({
    layerId: cel.layerId,
    frameId: cel.frameId,
    id: cel.id,
  }))
  const celSpatial = Object.values(doc.cels)
    .filter(
      (cel) =>
        (cel.offsetX !== undefined && cel.offsetX !== 0) ||
        (cel.offsetY !== undefined && cel.offsetY !== 0) ||
        (cel.offCanvasPixels !== undefined && cel.offCanvasPixels.length > 0),
    )
    .map((cel) => ({
      layerId: cel.layerId,
      frameId: cel.frameId,
      ...(cel.offsetX !== undefined && cel.offsetX !== 0 ? { offsetX: cel.offsetX } : {}),
      ...(cel.offsetY !== undefined && cel.offsetY !== 0 ? { offsetY: cel.offsetY } : {}),
      ...(cel.offCanvasPixels !== undefined && cel.offCanvasPixels.length > 0
        ? { offCanvasPixels: cel.offCanvasPixels }
        : {}),
    }))
  if (
    hasGuides ||
    hasSlices ||
    hasTextObjects ||
    hasThreeD ||
    hasGrid ||
    hasPerspectiveGuides ||
    celIds.length > 0 ||
    celSpatial.length > 0
  ) {
    const exPayload = {
      ...(hasGuides ? { guides: doc.guides } : {}),
      ...(hasSlices ? { slices: doc.slices } : {}),
      ...(hasTextObjects ? { textObjects: doc.textObjects } : {}),
      ...(hasThreeD ? { threeD: doc.threeD } : {}),
      ...(hasGrid ? { grid: doc.grid } : {}),
      ...(hasPerspectiveGuides ? { perspectiveGuides: doc.perspectiveGuides } : {}),
      ...(celIds.length > 0 ? { celIds } : {}),
      ...(celSpatial.length > 0 ? { celSpatial } : {}),
    }
    const exBytes = textEncoder.encode(JSON.stringify(exPayload))
    w.writeBytes(textEncoder.encode('PXEX'))
    w.writeU32(exBytes.length)
    w.writeBytes(exBytes)
  }

  // Optional PXLB extension preserving six-view volumetric 3D pipeline data
  if (doc.volumetric !== undefined) {
    const rawVolBytes = encodeVolumetricBinary(doc.volumetric)
    const compressedVolBytes = zlibCompress(rawVolBytes)
    w.writeBytes(textEncoder.encode('PXVL'))
    w.writeU32(compressedVolBytes.length)
    w.writeBytes(compressedVolBytes)
  }

  // Optional PXLB extension preserving Tileset sources, tile definitions/slicing, and Tilemap workspace data
  const tilesetMeta = Object.values(doc.tilesets ?? {})
    .filter(
      (ts) =>
        ts.sourceAssetId !== undefined ||
        ts.sources !== undefined ||
        ts.slicingMode !== undefined ||
        ts.slicing !== undefined ||
        ts.definitions !== undefined ||
        ts.terrains !== undefined ||
        ts.terrainSets !== undefined ||
        ts.nineSlices !== undefined ||
        ts.transparentColor !== undefined,
    )
    .map((ts) => ({
      id: ts.id,
      ...(ts.sourceAssetId !== undefined ? { sourceAssetId: ts.sourceAssetId } : {}),
      ...(ts.sources !== undefined ? { sources: ts.sources } : {}),
      ...(ts.slicingMode !== undefined ? { slicingMode: ts.slicingMode } : {}),
      ...(ts.slicing !== undefined ? { slicing: ts.slicing } : {}),
      ...(ts.definitions !== undefined ? { definitions: ts.definitions } : {}),
      ...(ts.terrains !== undefined ? { terrains: ts.terrains } : {}),
      ...(ts.terrainSets !== undefined ? { terrainSets: ts.terrainSets } : {}),
      ...(ts.nineSlices !== undefined ? { nineSlices: ts.nineSlices } : {}),
      ...(ts.transparentColor !== undefined ? { transparentColor: ts.transparentColor } : {}),
    }))
  const hasSources = doc.tilesetSources !== undefined && Object.keys(doc.tilesetSources).length > 0
  if (hasSources || tilesetMeta.length > 0 || doc.tilemap !== undefined) {
    const tmPayload = {
      version: 1,
      ...(hasSources ? { tilesetSources: doc.tilesetSources } : {}),
      ...(tilesetMeta.length > 0 ? { tilesetMeta } : {}),
      ...(doc.tilemap !== undefined ? { tilemap: doc.tilemap } : {}),
    }
    const compressedTmBytes = zlibCompress(textEncoder.encode(JSON.stringify(tmPayload)))
    w.writeBytes(textEncoder.encode('PXTM'))
    w.writeU32(compressedTmBytes.length)
    w.writeBytes(compressedTmBytes)
  }

  const body = w.toUint8Array()
  const artworkContentSize = docIdBytes.length + 8 + body.length
  const totalSize = 64 + artworkContentSize

  const out = new BinaryWriter(totalSize)
  // Artwork Header (64 bytes)
  out.writeU64(totalSize)
  out.writeU8(docIdBytes.length)
  out.writeU16(2)
  out.writeZeros(53)
  // Artwork Content
  out.writeBytes(docIdBytes)
  out.writeU32(doc.canvas.width)
  out.writeU32(doc.canvas.height)
  out.writeBytes(body)
  return out.toUint8Array()
}

export function decodePxBinary(bytes: Uint8Array, filenameHint = 'Imported Artwork'): ProjectDocument {
  if (bytes.length < 72) {
    throw new Error('Invalid .px file: file header is too small')
  }
  const r = new BinaryReader(bytes)
  const artworkHeader = r.slice(64)
  artworkHeader.readU64() // total file size
  const docIdLen = artworkHeader.readU8()
  artworkHeader.readU16() // compat version

  const rawDocId = r.readDumbString(docIdLen) || makeId('px_import')
  const canvasWidth = importedCanvasEdge(r.readU32(32))
  const canvasHeight = importedCanvasEdge(r.readU32(32))

  // Root entries
  const rootCount = r.readU64(0)
  const rootEntries: { entryType: number; id: string }[] = []
  for (let i = 0; i < rootCount && r.remaining >= 16; i += 1) {
    rootEntries.push(readEntryModel(r))
  }

  // Groups
  const groupCount = r.readU64(0)
  const parsedGroups = new Map<
    string,
    {
      id: string
      name: string
      children: string[]
      opacity: number
      visible: boolean
      locked: boolean
      alphaLock: boolean
      collapsed: boolean
      colorTag: string | null
      cropIds: string[]
      clipIds: string[]
    }
  >()
  const maskRoles = new Map<string, 'cropping' | 'clipping'>()
  const ownerMasks = new Map<string, string[]>()
  for (let i = 0; i < groupCount && r.remaining >= 32; i += 1) {
    const gh = r.slice(32)
    const size = gh.readU32()
    const idLen = gh.readU8()
    const nameLen = gh.readU8()
    const gc = r.slice(size)
    const id = gc.readDumbString(idLen) || makeId('group')
    const name = gc.readDumbString(nameLen) || `Group ${i + 1}`
    const childCount = gc.readU64(0)
    const children: string[] = []
    for (let c = 0; c < childCount && gc.remaining >= 16; c += 1) {
      children.push(readEntryModel(gc).id)
    }
    const opacity = Math.round(Math.max(0, Math.min(1, gc.readF16(1))) * 100)
    const visible = gc.readU8(1) !== 0
    const locked = gc.readU8(0) !== 0
    gc.readU8(0) // selected
    const alphaLock = gc.readU8(0) !== 0
    const expanded = gc.readU8(1) !== 0
    const cropIds: string[] = []
    const clipIds: string[] = []
    const cropCount = gc.readU64(0)
    for (let k = 0; k < cropCount && gc.remaining >= 16; k += 1) {
      const mId = readEntryModel(gc).id
      cropIds.push(mId)
      maskRoles.set(mId, 'cropping')
    }
    const clipCount = gc.readU64(0)
    for (let k = 0; k < clipCount && gc.remaining >= 16; k += 1) {
      const mId = readEntryModel(gc).id
      clipIds.push(mId)
      maskRoles.set(mId, 'clipping')
    }
    if (cropIds.length > 0 || clipIds.length > 0) {
      ownerMasks.set(id, [...cropIds, ...clipIds])
    }
    const tagRgba = gc.remaining >= 4 ? readRgbaTagColor(gc) : { r: 0, g: 0, b: 0, a: 0 }
    parsedGroups.set(id, {
      id,
      name,
      children,
      opacity,
      visible,
      locked,
      alphaLock,
      collapsed: !expanded,
      colorTag: tagRgba.a > 0 ? rgbToHex(tagRgba.r, tagRgba.g, tagRgba.b) : null,
      cropIds,
      clipIds,
    })
  }

  // Regular Layers
  const layerCount = r.readU64(0)
  interface ParsedPxLayer {
    kind: 'raster' | 'tilemap'
    id: string
    tilesetId?: string
    name: string
    frames: ParsedPxFrame[]
    opacity: number
    visible: boolean
    locked: boolean
    alphaLock: boolean
    blend: BlendMode
    linkOnDuplicate: boolean
    colorTag: string | null
  }
  const parsedRasterLayers: ParsedPxLayer[] = []
  for (let i = 0; i < layerCount && r.remaining >= 32; i += 1) {
    const lh = r.slice(32)
    const size = lh.readU32()
    const idLen = lh.readU8()
    const nameLen = lh.readU8()
    const lc = r.slice(size)
    const id = lc.readDumbString(idLen) || makeId('layer')
    const name = lc.readDumbString(nameLen) || `Layer ${i + 1}`
    const fCount = lc.readU64(0)
    const frames: ParsedPxFrame[] = []
    for (let f = 0; f < fCount && lc.remaining >= 32; f += 1) {
      frames.push(readFrameModel(lc, f))
    }
    const opacity = Math.round(Math.max(0, Math.min(1, lc.readF16(1))) * 100)
    const visible = lc.readU8(1) !== 0
    const locked = lc.readU8(0) !== 0
    lc.readU8(0) // selected
    const alphaLock = lc.readU8(0) !== 0
    const blend = CODE_TO_BLEND[lc.readU16(0)] ?? 'normal'
    const linkOnDuplicate = lc.remaining >= 1 ? lc.readU8(0) !== 0 : false
    const cropIds: string[] = []
    const clipIds: string[] = []
    if (lc.remaining >= 8) {
      const cropCount = lc.readU64(0)
      for (let k = 0; k < cropCount && lc.remaining >= 16; k += 1) {
        const mId = readEntryModel(lc).id
        cropIds.push(mId)
        maskRoles.set(mId, 'cropping')
      }
    }
    if (lc.remaining >= 8) {
      const clipCount = lc.readU64(0)
      for (let k = 0; k < clipCount && lc.remaining >= 16; k += 1) {
        const mId = readEntryModel(lc).id
        clipIds.push(mId)
        maskRoles.set(mId, 'clipping')
      }
    }
    if (cropIds.length > 0 || clipIds.length > 0) {
      ownerMasks.set(id, [...cropIds, ...clipIds])
    }
    const tagRgba = lc.remaining >= 4 ? readRgbaTagColor(lc) : { r: 0, g: 0, b: 0, a: 0 }
    parsedRasterLayers.push({
      kind: 'raster',
      id,
      name,
      frames,
      opacity,
      visible,
      locked,
      alphaLock,
      blend,
      linkOnDuplicate,
      colorTag: tagRgba.a > 0 ? rgbToHex(tagRgba.r, tagRgba.g, tagRgba.b) : null,
    })
  }

  // FrameContents
  const fcCount = r.readU64(0)
  const frameContents = new Map<
    string,
    { uncompressedLen: number; decompressed: Uint8Array }
  >()
  for (let i = 0; i < fcCount && r.remaining >= 32; i += 1) {
    const fch = r.slice(32)
    const size = fch.readU64()
    const idLen = fch.readU8()
    const uncompressedLen = fch.readU32()
    const colorDataLen = fch.readU32()
    const fcc = r.slice(size)
    const id = fcc.readDumbString(idLen)
    let compressed: Uint8Array
    if (fcc.remaining === colorDataLen) {
      compressed = fcc.readBytes(colorDataLen)
    } else if (fcc.remaining >= colorDataLen + 8) {
      const arrayLen = fcc.readU64()
      compressed = fcc.readBytes(arrayLen)
    } else {
      compressed = fcc.readBytes(fcc.remaining)
    }
    const decompressed = compressed.length > 0 ? zlibDecompress(compressed) : new Uint8Array(uncompressedLen)
    frameContents.set(id, { uncompressedLen, decompressed })
  }

  // Palette
  const paletteCount = r.readU64(0)
  const paletteColors: string[] = []
  for (let i = 0; i < paletteCount && r.remaining >= 4; i += 1) {
    const c = readRgbaTagColor(r)
    paletteColors.push(rgbToHex(c.r, c.g, c.b))
  }
  const normalizedPaletteColors =
    paletteColors.length >= 2
      ? paletteColors.slice(0, 256)
      : ['#ffffff', '#000000', '#3e63dd', '#30a46c', ...paletteColors]

  // ReferenceLayers
  const refLayerCount = r.remaining >= 8 ? r.readU64(0) : 0
  const parsedRefLayers: {
    id: string
    name: string
    opacity: number
    visible: boolean
    colorTag: string | null
    offsetX: number
    offsetY: number
    pngBytes: Uint8Array
    width: number
    height: number
  }[] = []
  for (let i = 0; i < refLayerCount && r.remaining >= 32; i += 1) {
    const rh = r.slice(32)
    const size = rh.readU32()
    const pngLen = rh.readU64()
    const idLen = rh.readU8()
    const nameLen = rh.readU8()
    const rc = r.slice(size)
    const id = rc.readDumbString(idLen) || makeId('ref')
    const pngBytes = rc.readBytes(pngLen)
    const name = rc.readDumbString(nameLen) || `Ref ${i + 1}`
    const opacity = Math.round(Math.max(0, Math.min(1, rc.readF16(1))) * 100)
    const visible = rc.readU8(1) !== 0
    rc.readU8(0) // selected
    const offsetX = rc.readI32(0)
    const offsetY = rc.readI32(0)
    const width = Math.max(1, rc.readU32(canvasWidth))
    const height = Math.max(1, rc.readU32(canvasHeight))
    rc.readF32(0) // rotation
    const tagRgba = rc.remaining >= 4 ? readRgbaTagColor(rc) : { r: 0, g: 0, b: 0, a: 0 }
    parsedRefLayers.push({
      id,
      name,
      opacity,
      visible,
      colorTag: tagRgba.a > 0 ? rgbToHex(tagRgba.r, tagRgba.g, tagRgba.b) : null,
      offsetX,
      offsetY,
      pngBytes,
      width,
      height,
    })
  }

  // Reference PNG data list (fallback if not inline in layer)
  if (r.remaining >= 8) {
    const pngListCount = r.readU64(0)
    for (let i = 0; i < pngListCount && r.remaining >= 8; i += 1) {
      const len = r.readU64(0)
      const bytes = r.readBytes(len)
      if (parsedRefLayers[i] && parsedRefLayers[i]!.pngBytes.length === 0) {
        parsedRefLayers[i]!.pngBytes = bytes
      }
    }
  }

  // SymmetryLines
  let symX = false
  let symY = false
  if (r.remaining >= 8) {
    const symCount = r.readU64(0)
    for (let i = 0; i < symCount && r.remaining >= 16; i += 1) {
      const sh = r.slice(16)
      const size = sh.readU32()
      const idLen = sh.readU8()
      const sc = r.slice(size)
      sc.readDumbString(idLen)
      readRgbaTagColor(sc)
      sc.readU8(0) // selected
      const enabled = sc.readU8(1) !== 0
      sc.readF32(0)
      sc.readF32(0)
      const angle = sc.readF32(0)
      if (enabled) {
        if (Math.abs(Math.sin(angle)) < 0.4) symX = true
        else symY = true
      }
    }
  }

  // Tags
  const parsedTags: FrameTag[] = []
  if (r.remaining >= 8) {
    const tagCount = r.readU64(0)
    for (let i = 0; i < tagCount && r.remaining >= 16; i += 1) {
      const th = r.slice(16)
      const size = th.readU32()
      const idLen = th.readU8()
      const nameLen = th.readU8()
      const tc = r.slice(size)
      const id = tc.readDumbString(idLen) || makeId('tag')
      const label = tc.readDumbString(nameLen) || `Tag ${i + 1}`
      const start = tc.readU16(0)
      const end = tc.readU16(start)
      tc.readU8(0) // selected
      const rgba = readRgbaTagColor(tc)
      parsedTags.push({
        id,
        label,
        start,
        end,
        color: rgba.a > 0 ? rgbToHex(rgba.r, rgba.g, rgba.b) : '#3e63dd',
      })
    }
  }

  // Tilesets
  const tilesets: Record<Id, TilesetAsset> = {}
  if (r.remaining >= 8) {
    const tsCount = r.readU64(0)
    for (let i = 0; i < tsCount && r.remaining >= 32; i += 1) {
      const tsh = r.slice(32)
      const size = tsh.readU32()
      const tsc = r.slice(size)
      const id = tsc.readString() || makeId('tileset')
      const name = tsc.readString() || `Tileset ${i + 1}`
      const tileWidth = Math.max(1, tsc.readU32(8))
      const tileHeight = Math.max(1, tsc.readU32(8))
      const tLen = tsc.readU64(0)
      const tiles: TilesetTile[] = []
      for (let t = 0; t < tLen && tsc.remaining >= 8; t += 1) {
        const compLen = tsc.readU64(0)
        const comp = tsc.readBytes(compLen)
        const raw = comp.length > 0 ? zlibDecompress(comp) : new Uint8Array(0)
        let b64 = ''
        if (raw.length > 0 && typeof btoa === 'function') {
          let bin = ''
          for (let j = 0; j < raw.length; j += 0x8000) {
            bin += String.fromCharCode(...raw.subarray(j, j + 0x8000))
          }
          b64 = btoa(bin)
        }
        tiles.push({ id: t, pixels: b64 })
      }
      const tilesPerRow = tsc.remaining >= 2 ? tsc.readU16(6) : 6
      const gridRgba = tsc.remaining >= 4 ? readRgbaTagColor(tsc) : { r: 0, g: 0, b: 0, a: 255 }
      let arrangement: TilesetArrangement | undefined
      let layoutSlots: (number | null)[] | undefined
      if (tsc.remaining >= 3) {
        arrangement = tsc.readU8(0) === 1 ? 'anywhere' : 'packed'
        const slotCount = tsc.readU16(0)
        const rawSlots: (number | null)[] = []
        const seenSlotIds = new Set<number>()
        for (let s = 0; s < slotCount && tsc.remaining >= 2; s += 1) {
          const val = tsc.readU16(UNASSIGNED_TILE_INDEX)
          if (val === UNASSIGNED_TILE_INDEX || val >= tiles.length || seenSlotIds.has(val)) {
            rawSlots.push(null)
          } else {
            seenSlotIds.add(val)
            rawSlots.push(val)
          }
        }
        if (arrangement === 'anywhere') {
          for (let t = 0; t < tiles.length; t += 1) {
            if (!seenSlotIds.has(t)) rawSlots.push(t)
          }
          layoutSlots = rawSlots
        }
      }
      tilesets[id] = {
        id,
        name,
        tileWidth,
        tileHeight,
        tiles,
        tilesPerRow,
        ...(arrangement !== undefined ? { arrangement } : {}),
        ...(layoutSlots !== undefined ? { layoutSlots } : {}),
        gridColor: rgbToHex(gridRgba.r, gridRgba.g, gridRgba.b),
      }
    }
  }

  // TilemapLayers
  const parsedTilemapLayers: ParsedPxLayer[] = []
  if (r.remaining >= 8) {
    const tmCount = r.readU64(0)
    for (let i = 0; i < tmCount && r.remaining >= 32; i += 1) {
      const tlh = r.slice(32)
      const size = tlh.readU32()
      const tlc = r.slice(size)
      const id = tlc.readString() || makeId('tm')
      const tilesetId = tlc.readString()
      const name = tlc.readString() || `Tilemap ${i + 1}`
      const fCount = tlc.readU64(0)
      const frames: ParsedPxFrame[] = []
      for (let f = 0; f < fCount && tlc.remaining >= 32; f += 1) {
        frames.push(readFrameModel(tlc, f))
      }
      const opacity = Math.round(Math.max(0, Math.min(1, tlc.readF16(1))) * 100)
      const visible = tlc.readU8(1) !== 0
      const locked = tlc.readU8(0) !== 0
      tlc.readU8(0) // selected
      const alphaLock = tlc.readU8(0) !== 0
      const blend = CODE_TO_BLEND[tlc.readU16(0)] ?? 'normal'
      const linkOnDuplicate = tlc.remaining >= 1 ? tlc.readU8(0) !== 0 : false
      const tagRgba = tlc.remaining >= 4 ? readRgbaTagColor(tlc) : { r: 0, g: 0, b: 0, a: 0 }
      parsedTilemapLayers.push({
        kind: 'tilemap',
        id,
        tilesetId,
        name,
        frames,
        opacity,
        visible,
        locked,
        alphaLock,
        blend,
        linkOnDuplicate,
        colorTag: tagRgba.a > 0 ? rgbToHex(tagRgba.r, tagRgba.g, tagRgba.b) : null,
      })
    }
  }

  // TilemapFrameContents
  const tilemapContents = new Map<string, TilemapContent>()
  if (r.remaining >= 8) {
    const tmcCount = r.readU64(0)
    for (let i = 0; i < tmcCount && r.remaining >= 32; i += 1) {
      const tch = r.slice(32)
      const size = tch.readU64()
      const tcc = r.slice(size)
      const id = tcc.readString()
      const tileWidth = Math.max(1, tcc.readU32(8))
      const tileHeight = Math.max(1, tcc.readU32(8))
      const byteLength = tcc.readU64(0)
      const indexCount = Math.floor(byteLength / 2)
      const tileIndices: number[] = []
      for (let idx = 0; idx < indexCount && tcc.remaining >= 2; idx += 1) {
        tileIndices.push(tcc.readU16(UNASSIGNED_TILE_INDEX))
      }
      const columns = Math.max(1, Math.ceil(canvasWidth / tileWidth))
      const rows = Math.max(1, Math.ceil(canvasHeight / tileHeight))
      tilemapContents.set(id, { tileWidth, tileHeight, columns, rows, tileIndices })
    }
  }

  // Color depth: 0 = RGB (rgba8), 1 = Indexed (indexed8)
  const colorDepth = r.remaining >= 1 ? r.readU8(0) : 0
  const colorMode: ProjectDocument['colorMode'] = colorDepth === 1 ? 'indexed8' : 'rgba8'

  // Optional trailing sections: Stats -> Ignore byte -> CanvasGrid -> GuideLine -> Post-processors -> PaletteOrganization
  let paletteArrangement: PaletteArrangement | undefined
  let paletteColumns: number | undefined
  let paletteLayoutSlots: (string | null)[] | undefined
  let parsedStats: ArtworkStats | undefined
  let parsedEffects: DocumentEffect[] | undefined
  let parsedGuides: Guide[] = []
  let parsedSlices: ProjectDocument['slices']
  const parsedCelIds = new Map<string, Id>()
  const parsedCelSpatial = new Map<
    string,
    {
      readonly offsetX?: number
      readonly offsetY?: number
      readonly offCanvasPixels?: Cel['offCanvasPixels']
    }
  >()
  let parsedTextObjects: Record<Id, TextObject> = {}
  let parsedThreeD: Project3DSettings | undefined
  let parsedGrid: GridConfig | undefined
  let parsedPerspectiveGuides: PerspectiveGuideConfig | undefined
  let parsedVolumetricBytes: Uint8Array | undefined
  let parsedTilesetSources: Record<Id, TilesetSourceAsset> | undefined
  let parsedTilesetMeta:
    | Array<{
        id: Id
        sourceAssetId?: Id
        sources?: TilesetAsset['sources']
        slicingMode?: TilesetSlicingMode
        slicing?: TilesetSlicingRule
        definitions?: readonly TilesetTileDefinition[]
        terrains?: TilesetAsset['terrains']
        terrainSets?: TilesetAsset['terrainSets']
        nineSlices?: TilesetAsset['nineSlices']
        transparentColor?: string | null
      }>
    | undefined
  let parsedTilemap: TilemapProjectData | undefined

  if (r.remaining >= 16) {
    // Stats (16 byte header + body)
    const stH = r.slice(16)
    const stSize = stH.readU16()
    if (r.remaining >= stSize) {
      const stBody = r.slice(stSize)
      if (stBody.remaining >= 16) {
        parsedStats = normalizeArtworkStats({
          timeSpentSeconds: stBody.readU32(0),
          strokeCount: stBody.readU32(0),
          undoCount: stBody.readU32(0),
          redoCount: stBody.readU32(0),
        })
      }
    }
    // Ignore byte
    if (r.remaining >= 1) r.readU8(0)
    // CanvasGrid (16 bytes)
    let legacyGridW = 16
    let legacyGridH = 16
    if (r.remaining >= 16) {
      legacyGridW = r.readU32(16)
      legacyGridH = r.readU32(16)
      r.readBytes(8)
    }
    // GuideLine (14 byte header + body)
    if (r.remaining >= 14) {
      const glH = r.slice(14)
      glH.readU32(0)
      const glSize = glH.readU16()
      if (r.remaining >= glSize) r.readBytes(glSize)
    }
    // Post-processors
    if (r.remaining >= 8) {
      const ppCount = r.readU64(0)
      for (let i = 0; i < ppCount && r.remaining >= 16; i += 1) {
        const ppH = r.slice(16)
        const ppSize = ppH.readU16()
        if (r.remaining >= ppSize) r.readBytes(ppSize)
      }
    }
    // PaletteOrganization (16 byte header + body)
    if (r.remaining >= 16) {
      const poH = r.slice(16)
      const poSize = poH.readU16()
      const poType = poH.readU8()
      if (poType === 1 && poSize > 0 && r.remaining >= poSize) {
        const poC = r.slice(poSize)
        const cols = clampPaletteColumns(poC.readU32(8))
        poC.readU32(1) // rows
        const boolCount = poC.readU64(0)
        const parsedSlots: (string | null)[] = []
        let colorCursor = 0
        for (let b = 0; b < boolCount && poC.remaining >= 1; b += 1) {
          const isEmpty = poC.readU8(0) !== 0
          if (isEmpty) {
            parsedSlots.push(null)
          } else if (colorCursor < normalizedPaletteColors.length) {
            parsedSlots.push(normalizedPaletteColors[colorCursor]!)
            colorCursor += 1
          } else {
            parsedSlots.push(null)
          }
        }
        while (colorCursor < normalizedPaletteColors.length) {
          parsedSlots.push(normalizedPaletteColors[colorCursor]!)
          colorCursor += 1
        }
        paletteArrangement = 'anywhere'
        paletteColumns = cols
        paletteLayoutSlots = syncPaletteLayoutSlots(normalizedPaletteColors, parsedSlots)
      } else {
        if (poSize > 0 && r.remaining >= poSize) r.readBytes(poSize)
        paletteArrangement = 'packed'
      }
    }
    // Advance past Timelapse (1), Tiled corners (1), Modifiers, PixelSize (8), MagicLayers to check optional PXPL/PXFX extensions
    if (r.remaining >= 2) r.readBytes(2)
    if (r.remaining >= 8) {
      const modCount = r.readU64(0)
      for (let i = 0; i < modCount && r.remaining >= 16; i += 1) {
        const mh = r.slice(16)
        const mSize = mh.readU64(0)
        if (r.remaining >= mSize) r.readBytes(mSize)
      }
    }
    if (r.remaining >= 8) r.readBytes(8) // Pixel size
    if (r.remaining >= 8) {
      const mlCount = r.readU64(0)
      if (mlCount === 0) {
        while (r.remaining >= 8) {
          const magic = r.readDumbString(4)
          const extLen = r.readU32(0)
          if (extLen <= 0 || r.remaining < extLen) break
          const rawBytes = r.readBytes(extLen)
          if (magic === 'PXPL') {
            try {
              const parsedExt = JSON.parse(textDecoder.decode(rawBytes)) as {
                columns?: number
                layoutSlots?: (string | null)[]
              }
              if (typeof parsedExt.columns === 'number') {
                paletteColumns = clampPaletteColumns(parsedExt.columns)
              }
              if (Array.isArray(parsedExt.layoutSlots)) {
                paletteArrangement = 'anywhere'
                paletteLayoutSlots = syncPaletteLayoutSlots(
                  normalizedPaletteColors,
                  parsedExt.layoutSlots.map((s) => (typeof s === 'string' ? s : null)),
                )
              }
            } catch {
              // Ignore malformed extension
            }
          } else if (magic === 'PXFX') {
            try {
              const parsed = normalizeDocumentEffects(JSON.parse(textDecoder.decode(rawBytes)))
              if (parsed.length > 0) {
                parsedEffects = parsed
              }
            } catch {
              // Ignore malformed extension
            }
          } else if (magic === 'PXEX') {
            try {
              const parsedEx = JSON.parse(textDecoder.decode(rawBytes)) as {
                guides?: Guide[]
                slices?: ProjectDocument['slices']
                textObjects?: Record<Id, TextObject>
                threeD?: unknown
                grid?: Partial<GridConfig>
                perspectiveGuides?: Partial<PerspectiveGuideConfig>
                celIds?: Array<{ layerId?: string; frameId?: string; id?: string }>
                celSpatial?: Array<{
                  layerId?: string
                  frameId?: string
                  offsetX?: number
                  offsetY?: number
                  offCanvasPixels?: Array<{ x?: number; y?: number; value?: number }>
                }>
              }
              if (Array.isArray(parsedEx.guides)) {
                parsedGuides = parsedEx.guides.filter(
                  (g): g is Guide =>
                    Boolean(g) &&
                    typeof g.id === 'string' &&
                    (g.orientation === 'horizontal' || g.orientation === 'vertical') &&
                    typeof g.position === 'number' &&
                    Number.isFinite(g.position),
                )
              }
              if (Array.isArray(parsedEx.slices)) {
                parsedSlices = parsedEx.slices.filter(
                  (s) =>
                    Boolean(s) &&
                    typeof s.id === 'string' &&
                    typeof s.name === 'string' &&
                    Number.isFinite(s.x) &&
                    Number.isFinite(s.y) &&
                    Number.isFinite(s.width) &&
                    Number.isFinite(s.height) &&
                    s.width >= 1 &&
                    s.height >= 1,
                )
              }
              if (parsedEx.textObjects && typeof parsedEx.textObjects === 'object') {
                parsedTextObjects = parsedEx.textObjects
              }
              if (parsedEx.threeD !== undefined) {
                parsedThreeD = normalizeProject3DSettings(parsedEx.threeD)
              }
              if (parsedEx.grid && typeof parsedEx.grid === 'object') {
                parsedGrid = normalizeGridConfig(parsedEx.grid)
              }
              if (parsedEx.perspectiveGuides && typeof parsedEx.perspectiveGuides === 'object') {
                parsedPerspectiveGuides = normalizePerspectiveGuideConfig(
                  parsedEx.perspectiveGuides,
                  canvasWidth,
                  canvasHeight,
                )
              }
              if (Array.isArray(parsedEx.celIds)) {
                for (const entry of parsedEx.celIds) {
                  if (
                    entry &&
                    typeof entry.layerId === 'string' &&
                    typeof entry.frameId === 'string' &&
                    typeof entry.id === 'string' &&
                    entry.id.length > 0
                  ) {
                    parsedCelIds.set(`${entry.layerId}\0${entry.frameId}`, entry.id)
                  }
                }
              }
              if (Array.isArray(parsedEx.celSpatial)) {
                for (const entry of parsedEx.celSpatial) {
                  if (entry && typeof entry.layerId === 'string' && typeof entry.frameId === 'string') {
                    const ox =
                      typeof entry.offsetX === 'number' && Number.isFinite(entry.offsetX)
                        ? Math.round(entry.offsetX)
                        : undefined
                    const oy =
                      typeof entry.offsetY === 'number' && Number.isFinite(entry.offsetY)
                        ? Math.round(entry.offsetY)
                        : undefined
                    const offCanvas = Array.isArray(entry.offCanvasPixels)
                      ? entry.offCanvasPixels.filter(
                          (p): p is { x: number; y: number; value: number } =>
                            Boolean(p) &&
                            typeof p.x === 'number' &&
                            Number.isInteger(p.x) &&
                            typeof p.y === 'number' &&
                            Number.isInteger(p.y) &&
                            typeof p.value === 'number' &&
                            Number.isInteger(p.value) &&
                            p.value >= 0,
                        )
                      : undefined
                    parsedCelSpatial.set(`${entry.layerId}\0${entry.frameId}`, {
                      ...(ox !== undefined && ox !== 0 ? { offsetX: ox } : {}),
                      ...(oy !== undefined && oy !== 0 ? { offsetY: oy } : {}),
                      ...(offCanvas !== undefined && offCanvas.length > 0
                        ? { offCanvasPixels: offCanvas }
                        : {}),
                    })
                  }
                }
              }
            } catch {
              // Ignore malformed extension
            }
          } else if (magic === 'PXVL') {
            try {
              parsedVolumetricBytes = zlibDecompress(rawBytes)
            } catch {
              // Ignore malformed volumetric extension
            }
          } else if (magic === 'PXTM') {
            try {
              const rawTm = zlibDecompress(rawBytes)
              const parsedTm = JSON.parse(textDecoder.decode(rawTm)) as {
                tilesetSources?: Record<Id, TilesetSourceAsset>
                tilesetMeta?: Array<{
                  id: Id
                  sourceAssetId?: Id
                  sources?: TilesetAsset['sources']
                  slicingMode?: TilesetSlicingMode
                  slicing?: TilesetSlicingRule
                  definitions?: readonly TilesetTileDefinition[]
                  terrains?: TilesetAsset['terrains']
                  terrainSets?: TilesetAsset['terrainSets']
                  nineSlices?: TilesetAsset['nineSlices']
                  transparentColor?: string | null
                }>
                tilemap?: TilemapProjectData
              }
              if (parsedTm.tilesetSources && typeof parsedTm.tilesetSources === 'object') {
                parsedTilesetSources = parsedTm.tilesetSources
              }
              if (Array.isArray(parsedTm.tilesetMeta)) {
                parsedTilesetMeta = parsedTm.tilesetMeta
              }
              if (parsedTm.tilemap && typeof parsedTm.tilemap === 'object') {
                parsedTilemap = parsedTm.tilemap
              }
            } catch {
              // Ignore malformed tilemap extension
            }
          } else {
            break
          }
        }
      }
    }
    if (
      parsedGrid === undefined &&
      (legacyGridW !== 16 || legacyGridH !== 16) &&
      legacyGridW >= 1 &&
      legacyGridW <= 512 &&
      legacyGridH >= 1 &&
      legacyGridH <= 512
    ) {
      parsedGrid = normalizeGridConfig({ cellWidth: legacyGridW, cellHeight: legacyGridH })
    }
  }

  // Build frames array from first layer that has frames (or default 1 frame)
  const frameSource =
    parsedRasterLayers[0]?.frames.length
      ? parsedRasterLayers[0].frames
      : parsedTilemapLayers[0]?.frames ?? []
  const frames: Frame[] =
    frameSource.length > 0
      ? frameSource.map((f, idx) => ({
          id: f.id,
          name: `Frame ${idx + 1}`,
          durationMs: f.durationMs,
          tags: idx === 0 ? parsedTags : [],
        }))
      : [{ id: makeId('frame'), name: 'Frame 1', durationMs: 100, tags: parsedTags }]

  // Assemble layers & parentId map
  const childParentMap = new Map<string, string>()
  for (const grp of parsedGroups.values()) {
    for (const cid of grp.children) childParentMap.set(cid, grp.id)
  }

  const layers: Record<Id, LayerNode> = {}
  const cels: Record<Id, Cel> = {}
  const paletteId = makeId('palette')

  // Expand any attached cropping/clipping masks into sibling positions right after their owner
  const expandMasksInList = (ids: readonly string[], parentId: Id | null): string[] => {
    const out: string[] = []
    const seen = new Set<string>(ids)
    for (const id of ids) {
      out.push(id)
      const masks = ownerMasks.get(id)
      if (masks) {
        for (const mId of masks) {
          if (!seen.has(mId)) {
            seen.add(mId)
            out.push(mId)
            if (parentId !== null) childParentMap.set(mId, parentId)
          }
        }
      }
    }
    return out
  }
  for (const grp of parsedGroups.values()) {
    grp.children = expandMasksInList(grp.children, grp.id)
  }

  const rolePatchFor = (id: Id): Partial<LayerNode> => {
    const role = maskRoles.get(id)
    if (role === 'cropping') return { croppingMask: true }
    if (role === 'clipping') return { clippingMask: true }
    return {}
  }

  for (const grp of parsedGroups.values()) {
    layers[grp.id] = {
      id: grp.id,
      parentId: childParentMap.get(grp.id) ?? null,
      kind: 'group',
      name: grp.name,
      visible: grp.visible,
      locked: grp.locked,
      opacity: grp.opacity,
      blend: 'normal',
      children: grp.children,
      alphaLock: grp.alphaLock,
      collapsed: grp.collapsed,
      colorTag: grp.colorTag,
      ...rolePatchFor(grp.id),
    }
  }

  for (const rl of parsedRefLayers) {
    const refCfg: ReferenceLayerConfig = {
      frames: rl.pngBytes.length
        ? [{ width: rl.width, height: rl.height, dataUrl: bytesToPngDataUrl(rl.pngBytes) }]
        : [],
      offsetX: rl.offsetX,
      offsetY: rl.offsetY,
      scale: 1,
    }
    layers[rl.id] = {
      id: rl.id,
      parentId: childParentMap.get(rl.id) ?? null,
      kind: 'reference',
      name: rl.name,
      visible: rl.visible,
      locked: false,
      opacity: rl.opacity,
      blend: 'normal',
      children: [],
      alphaLock: false,
      colorTag: rl.colorTag,
      referenceConfig: refCfg,
      ...rolePatchFor(rl.id),
    }
  }

  const seenContentCelId = new Map<string, Id>()
  const usedCelIds = new Set<Id>()
  const celIdFor = (layerId: Id, frameId: Id): Id => {
    const stored = parsedCelIds.get(`${layerId}\0${frameId}`)
    if (stored !== undefined && !usedCelIds.has(stored)) {
      usedCelIds.add(stored)
      return stored
    }
    const minted = makeId('cel')
    usedCelIds.add(minted)
    return minted
  }
  const buildLayerCels = (pl: ParsedPxLayer) => {
    frames.forEach((frame, fIdx) => {
      const pf = pl.frames[fIdx]
      const celId = celIdFor(pl.id, frame.id)
      const contentKey = pf?.contentId ?? ''
      const linkedFrom = contentKey && seenContentCelId.has(contentKey)
        ? seenContentCelId.get(contentKey)!
        : null
      if (contentKey && !seenContentCelId.has(contentKey)) {
        seenContentCelId.set(contentKey, celId)
      }

      if (pl.kind === 'tilemap') {
        const tmContent = contentKey ? tilemapContents.get(contentKey) : undefined
        const buffer: PixelBuffer =
          colorMode === 'indexed8'
            ? createEmptyPixelBuffer('indexed8', canvasWidth, canvasHeight, paletteId)
            : createEmptyPixelBuffer('rgba8', canvasWidth, canvasHeight)
        cels[celId] = {
          id: celId,
          layerId: pl.id,
          frameId: frame.id,
          buffer,
          opacity: pf?.opacity ?? 100,
          zIndexOverride: pf?.zIndexOverride ?? null,
          linkedFrom,
          customData: pf?.customData ?? null,
          ...(tmContent ? { tilemapContent: tmContent } : {}),
        }
        return
      }

      const fc = contentKey ? frameContents.get(contentKey) : undefined
      let buffer: PixelBuffer =
        colorMode === 'indexed8'
          ? createEmptyPixelBuffer('indexed8', canvasWidth, canvasHeight, paletteId)
          : createEmptyPixelBuffer('rgba8', canvasWidth, canvasHeight)
      if (fc) {
        const expectedIndexed = canvasWidth * canvasHeight
        const expectedRgba = expectedIndexed * 4
        if (colorMode === 'indexed8' && fc.decompressed.length >= expectedIndexed && fc.decompressed.length < expectedRgba) {
          const clamped = new Uint8Array(expectedIndexed)
          const maxIdx = Math.max(0, normalizedPaletteColors.length - 1)
          for (let p = 0; p < expectedIndexed; p += 1) {
            clamped[p] = Math.min(maxIdx, fc.decompressed[p]!)
          }
          buffer = createPixelBufferFromBytes('indexed8', canvasWidth, canvasHeight, paletteId, clamped)
        } else if (fc.decompressed.length >= expectedRgba) {
          const straight = unpremultiplyRgba(fc.decompressed.subarray(0, expectedRgba))
          if (colorMode === 'rgba8') {
            buffer = createPixelBufferFromBytes('rgba8', canvasWidth, canvasHeight, straight)
          } else {
            // Convert RGBA into nearest palette index
            const idxBytes = new Uint8Array(expectedIndexed)
            const paletteRgbs = normalizedPaletteColors.map((hex) => hexToRgb(hex))
            for (let p = 0; p < expectedIndexed; p += 1) {
              const off = p * 4
              if ((straight[off + 3] ?? 0) < 128) continue
              const rr = straight[off] ?? 0
              const gg = straight[off + 1] ?? 0
              const bb = straight[off + 2] ?? 0
              let bestIdx = 1
              let bestDist = Infinity
              for (let pi = 0; pi < paletteRgbs.length; pi += 1) {
                const c = paletteRgbs[pi]!
                const d = (c.r - rr) ** 2 + (c.g - gg) ** 2 + (c.b - bb) ** 2
                if (d < bestDist) {
                  bestDist = d
                  bestIdx = pi
                }
              }
              idxBytes[p] = bestIdx
            }
            buffer = createPixelBufferFromBytes('indexed8', canvasWidth, canvasHeight, paletteId, idxBytes)
          }
        }
      }

      const spatial = parsedCelSpatial.get(`${pl.id}\0${frame.id}`)
      cels[celId] = {
        id: celId,
        layerId: pl.id,
        frameId: frame.id,
        buffer,
        opacity: pf?.opacity ?? 100,
        zIndexOverride: pf?.zIndexOverride ?? null,
        linkedFrom,
        customData: pf?.customData ?? null,
        ...(spatial?.offsetX !== undefined && spatial.offsetX !== 0
          ? { offsetX: spatial.offsetX }
          : {}),
        ...(spatial?.offsetY !== undefined && spatial.offsetY !== 0
          ? { offsetY: spatial.offsetY }
          : {}),
        ...(spatial?.offCanvasPixels !== undefined && spatial.offCanvasPixels.length > 0
          ? { offCanvasPixels: spatial.offCanvasPixels }
          : {}),
      }
    })
  }

  for (const pl of parsedRasterLayers) {
    layers[pl.id] = {
      id: pl.id,
      parentId: childParentMap.get(pl.id) ?? null,
      kind: 'raster',
      name: pl.name,
      visible: pl.visible,
      locked: pl.locked,
      opacity: pl.opacity,
      blend: pl.blend,
      children: [],
      alphaLock: pl.alphaLock,
      linkOnDuplicate: pl.linkOnDuplicate,
      colorTag: pl.colorTag,
      ...rolePatchFor(pl.id),
    }
    buildLayerCels(pl)
  }

  for (const tl of parsedTilemapLayers) {
    const ts = tl.tilesetId ? tilesets[tl.tilesetId] : undefined
    layers[tl.id] = {
      id: tl.id,
      parentId: childParentMap.get(tl.id) ?? null,
      kind: 'tilemap',
      name: tl.name,
      visible: tl.visible,
      locked: tl.locked,
      opacity: tl.opacity,
      blend: tl.blend,
      children: [],
      alphaLock: tl.alphaLock,
      linkOnDuplicate: tl.linkOnDuplicate,
      colorTag: tl.colorTag,
      ...(tl.tilesetId ? { tilesetId: tl.tilesetId } : {}),
      tilemapConfig: {
        tileWidth: ts?.tileWidth ?? 8,
        tileHeight: ts?.tileHeight ?? 8,
        wrapEdges: true,
        syncMatchingTiles: true,
      },
      ...rolePatchFor(tl.id),
    }
    buildLayerCels(tl)
  }

  let rootLayerIds = expandMasksInList(
    rootEntries.map((e) => e.id).filter((id) => layers[id] !== undefined),
    null,
  ).filter((id) => layers[id] !== undefined)
  if (rootLayerIds.length === 0) {
    const fallbackId = makeId('layer_base')
    layers[fallbackId] = {
      id: fallbackId,
      parentId: null,
      kind: 'raster',
      name: 'Paper Base',
      visible: true,
      locked: false,
      opacity: 100,
      blend: 'normal',
      children: [],
      alphaLock: false,
    }
    for (const frame of frames) {
      const cid = makeId('cel')
      cels[cid] = {
        id: cid,
        layerId: fallbackId,
        frameId: frame.id,
        buffer:
          colorMode === 'indexed8'
            ? createEmptyPixelBuffer('indexed8', canvasWidth, canvasHeight, paletteId)
            : createEmptyPixelBuffer('rgba8', canvasWidth, canvasHeight),
        opacity: 100,
        zIndexOverride: null,
        linkedFrom: null,
      }
    }
    rootLayerIds = [fallbackId]
  }

  const now = new Date().toISOString()
  const title = filenameHint.replace(/\.(px|pxlb\.json|json)$/i, '').trim() || 'Imported Artwork'

  if (parsedTilesetMeta !== undefined) {
    for (const meta of parsedTilesetMeta) {
      const existing = tilesets[meta.id]
      if (!existing) continue
      tilesets[meta.id] = {
        ...existing,
        ...(meta.sourceAssetId !== undefined ? { sourceAssetId: meta.sourceAssetId } : {}),
        ...(meta.sources !== undefined ? { sources: meta.sources } : {}),
        ...(meta.slicingMode !== undefined ? { slicingMode: meta.slicingMode } : {}),
        ...(meta.slicing !== undefined ? { slicing: meta.slicing } : {}),
        ...(meta.definitions !== undefined ? { definitions: meta.definitions } : {}),
        ...(meta.terrains !== undefined ? { terrains: meta.terrains } : {}),
        ...(meta.terrainSets !== undefined ? { terrainSets: meta.terrainSets } : {}),
        ...(meta.nineSlices !== undefined ? { nineSlices: meta.nineSlices } : {}),
        ...(meta.transparentColor !== undefined ? { transparentColor: meta.transparentColor } : {}),
      }
    }
  }

  const parsedVolumetric = parsedVolumetricBytes
    ? decodeVolumetricBinary(parsedVolumetricBytes, { colorMode, paletteId }) ?? undefined
    : undefined

  const doc: ProjectDocument = {
    id: ensureUniqueId(rawDocId, new Set()),
    projectVersion: 1,
    pixelVersion: colorMode === 'rgba8' ? 2 : 1,
    engineVersion: DEFAULT_ENGINE_VERSION,
    legacySourceVersion: null,
    meta: {
      title,
      createdAt: now,
      updatedAt: now,
      authorHint: null,
      tags: [],
      sourceAttribution: 'PXLB .px import',
    },
    canvas: {
      width: canvasWidth,
      height: canvasHeight,
      background: 'checker',
    },
    colorMode,
    palette: {
      id: paletteId,
      colors: normalizedPaletteColors,
      maxColors: 256,
      indexed: colorMode === 'indexed8',
      ...(paletteArrangement !== undefined ? { arrangement: paletteArrangement } : {}),
      ...(paletteColumns !== undefined ? { columns: paletteColumns } : {}),
      ...(paletteLayoutSlots !== undefined ? { layoutSlots: paletteLayoutSlots } : {}),
    },
    rootLayerIds,
    layers,
    frames,
    activeFrameId: frames[0]!.id,
    cels,
    ...(Object.keys(tilesets).length > 0 ? { tilesets } : {}),
    ...(parsedTilesetSources !== undefined && Object.keys(parsedTilesetSources).length > 0
      ? { tilesetSources: parsedTilesetSources }
      : {}),
    selection: null,
    guides: parsedGuides,
    ...(parsedSlices !== undefined && parsedSlices.length > 0 ? { slices: parsedSlices } : {}),
    symmetry: { x: symX, y: symY, axes: [] },
    textObjects: parsedTextObjects,
    stats: parsedStats ?? normalizeArtworkStats(null),
    ...(parsedThreeD !== undefined ? { threeD: parsedThreeD } : {}),
    ...(parsedEffects !== undefined && parsedEffects.length > 0
      ? { effects: parsedEffects }
      : {}),
    ...(parsedVolumetric !== undefined ? { volumetric: parsedVolumetric } : {}),
    ...(parsedTilemap !== undefined ? { tilemap: parsedTilemap } : {}),
    ...(parsedGrid !== undefined ? { grid: parsedGrid } : {}),
    ...(parsedPerspectiveGuides !== undefined ? { perspectiveGuides: parsedPerspectiveGuides } : {}),
  }
  const migratedDoc = migrateTileSystemDocument(doc)
  assertValidDocument(migratedDoc)
  return migratedDoc
}
