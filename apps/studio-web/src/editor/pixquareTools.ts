import {
  addPaletteColorToDocument,
  createEmptyPixelBuffer,
  createPalette,
  findCel,
  setCelBuffer,
  type Id,
  type Palette,
  type ProjectDocument,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  convertIndexed8ToRgba8,
  createWorkingFromImmutable,
  readRgbaPixel,
  writePaletteIndex,
  writeRgbaPixel,
  type IndexedTransparencyPolicy,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import {
  clampPaletteColumns,
  syncPaletteLayoutSlots,
} from './palettePlacement'
import {
  applyClipboardToMaterializedCel,
  clearWorkingPixel,
  coversStrokeOpacity,
  ellipsePoints,
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  isWorkingPixelZero,
  linePoints,
  materializeCelForCanvasEdit,
  nearestPaletteIndexForRgb,
  packRgbaU32,
  paintPixelWithOpacity,
  polygonFillPoints,
  readWorkingPixelValue,
  rectFilledPoints,
  rectOutlinePoints,
  replaceDocumentPalette,
  resolveColorIndex,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  roundedRectPoints,
  syncLinkedCelBuffer,
  unpackRgbaU32,
  writeWorkingPixelValue,
  type EditorSelection,
  type PixelClipboard,
  type Point,
  type SelectionRect,
  type ShapeMode,
  type StrokeOpacityBlendContext,
} from './model'

const EMPTY_INDEX_0: IndexedTransparencyPolicy = { mode: 'empty-index-0' }
const PAPER_INDEX_0: IndexedTransparencyPolicy = { mode: 'paper-index-0' }

function parseColorWithAlpha(spec: string): { r: number; g: number; b: number; a: number } {
  const clean = spec.trim()
  if (/^#[0-9a-fA-F]{8}$/.test(clean)) {
    const r = parseInt(clean.slice(1, 3), 16)
    const g = parseInt(clean.slice(3, 5), 16)
    const b = parseInt(clean.slice(5, 7), 16)
    const a = parseInt(clean.slice(7, 9), 16)
    return { r, g, b, a }
  }
  const rgb = hexToRgb(clean)
  return { r: rgb.r, g: rgb.g, b: rgb.b, a: 255 }
}

function formatHexWithOptionalAlpha(r: number, g: number, b: number, a: number): string {
  const base = rgbToHex(r, g, b)
  if (a >= 255) return base
  return `${base}${Math.max(0, Math.min(255, Math.round(a))).toString(16).padStart(2, '0')}`
}

function resolveOrNearestIndex(
  doc: ProjectDocument,
  r: number,
  g: number,
  b: number,
  cache: Map<string, number>,
  minIndex = 1,
): { document: ProjectDocument; index: number } {
  const hex = rgbToHex(r, g, b)
  const cacheKey = `${minIndex}:${hex}`
  const cached = cache.get(cacheKey)
  if (cached !== undefined) return { document: doc, index: cached }
  const res = resolveColorIndex(doc, hex, minIndex)
  if (res !== null) {
    cache.set(cacheKey, res.index)
    return res
  }
  const nearest = nearestPaletteIndexForRgb(doc.palette, r, g, b)
  cache.set(cacheKey, nearest)
  return { document: doc, index: nearest }
}

// ============================================================================
// 1. Color Adjustment (HSV / RGB + Tone Range: All / Highlights / Midtones / Shadows)
// ============================================================================

export type ColorAdjustmentTone = 'all' | 'highlights' | 'midtones' | 'shadows'
export type ColorAdjustmentMode = 'hsv' | 'rgb'

export interface ColorAdjustmentParams {
  readonly mode: ColorAdjustmentMode
  readonly tone: ColorAdjustmentTone
  readonly hue: number // -180..180
  readonly saturation: number // -100..100
  readonly brightness: number // -100..100
  readonly red: number // -255..255
  readonly green: number // -255..255
  readonly blue: number // -255..255
  readonly alpha: number // -100..100
}

export const DEFAULT_COLOR_ADJUSTMENT: ColorAdjustmentParams = {
  mode: 'hsv',
  tone: 'all',
  hue: 0,
  saturation: 0,
  brightness: 0,
  red: 0,
  green: 0,
  blue: 0,
  alpha: 0,
}

function toneWeight(r: number, g: number, b: number, tone: ColorAdjustmentTone): number {
  if (tone === 'all') return 1
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  if (tone === 'shadows') return lum < 0.45 ? 1 - lum / 0.45 : 0
  if (tone === 'highlights') return lum > 0.55 ? (lum - 0.55) / 0.45 : 0
  // midtones: bell curve centered at 0.5
  return Math.max(0, 1 - Math.abs(lum - 0.5) * 2.5)
}

export function adjustRgbaColor(
  r: number,
  g: number,
  b: number,
  a: number,
  params: ColorAdjustmentParams,
): { r: number; g: number; b: number; a: number } {
  const w = toneWeight(r, g, b, params.tone)
  if (w <= 0) return { r, g, b, a }

  let nr = r
  let ng = g
  let nb = b
  if (params.mode === 'hsv') {
    const hsv = rgbToHsv(r, g, b)
    const nh = (hsv.h + params.hue * w + 360) % 360
    const ns = Math.max(0, Math.min(100, hsv.s + params.saturation * w))
    const nv = Math.max(0, Math.min(100, hsv.v + params.brightness * w))
    const rgb = hsvToRgb(nh, ns, nv)
    nr = rgb.r
    ng = rgb.g
    nb = rgb.b
  } else {
    nr = Math.max(0, Math.min(255, Math.round(r + params.red * w)))
    ng = Math.max(0, Math.min(255, Math.round(g + params.green * w)))
    nb = Math.max(0, Math.min(255, Math.round(b + params.blue * w)))
  }
  const na = Math.max(0, Math.min(255, Math.round(a + (params.alpha * 2.55) * w)))
  return { r: nr, g: ng, b: nb, a: na }
}

export function applyColorAdjustmentToWorking(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  doc: ProjectDocument,
  params: ColorAdjustmentParams,
  isBase: boolean,
  mask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  let nextDoc = doc
  const cache = new Map<string, number>()
  let changed = false
  const total = width * height
  const isRgba = working.kind === 'rgba8'

  for (let i = 0; i < total; i += 1) {
    if (mask !== null && mask !== undefined && mask[i] !== 1) continue
    if (isRgba) {
      const px = readRgbaPixel(working, i)
      if (!isBase && px.a === 0) continue
      const adj = adjustRgbaColor(px.r, px.g, px.b, px.a, params)
      const nextA = isBase ? 255 : adj.a
      if (adj.r !== px.r || adj.g !== px.g || adj.b !== px.b || nextA !== px.a) {
        writeRgbaPixel(
          working,
          i,
          nextA === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: adj.r, g: adj.g, b: adj.b, a: nextA },
        )
        changed = true
      }
      continue
    }
    const idx = working.readByte(i)
    if (!isBase && idx === 0) continue
    const hex = nextDoc.palette.colors[idx] ?? '#000000'
    const rgb = hexToRgb(hex)
    const adj = adjustRgbaColor(rgb.r, rgb.g, rgb.b, 255, params)
    if (!isBase && adj.a < 128) {
      if (idx !== 0) {
        writePaletteIndex(working, i, 0, nextDoc.palette)
        changed = true
      }
      continue
    }
    const res = resolveOrNearestIndex(nextDoc, adj.r, adj.g, adj.b, cache, isBase ? 0 : 1)
    nextDoc = res.document
    if (res.index !== idx) {
      writePaletteIndex(working, i, res.index, nextDoc.palette)
      changed = true
    }
  }
  return { document: nextDoc, changed }
}

// ============================================================================
// 2. Levels Adjustment + Histogram
// ============================================================================

export type LevelsChannel = 'rgb' | 'r' | 'g' | 'b' | 'a'

export interface LevelsParams {
  readonly channel: LevelsChannel
  readonly inBlack: number // 0..254
  readonly gamma: number // 0.2..3.0
  readonly inWhite: number // 1..255
  readonly outBlack: number // 0..255
  readonly outWhite: number // 0..255
}

export const DEFAULT_LEVELS_PARAMS: LevelsParams = {
  channel: 'rgb',
  inBlack: 0,
  gamma: 1,
  inWhite: 255,
  outBlack: 0,
  outWhite: 255,
}

export function computeHistogram(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  doc: ProjectDocument,
  channel: LevelsChannel,
  isBase: boolean,
  mask?: Uint8Array | null,
): Uint32Array {
  const bins = new Uint32Array(256)
  const total = width * height
  const isRgba = working.kind === 'rgba8'
  for (let i = 0; i < total; i += 1) {
    if (mask !== null && mask !== undefined && mask[i] !== 1) continue
    if (isRgba) {
      const px = readRgbaPixel(working, i)
      if (!isBase && px.a === 0) {
        if (channel === 'a') bins[0] = (bins[0] ?? 0) + 1
        continue
      }
      let v = 0
      if (channel === 'r') v = px.r
      else if (channel === 'g') v = px.g
      else if (channel === 'b') v = px.b
      else if (channel === 'a') v = px.a
      else v = Math.round(0.299 * px.r + 0.587 * px.g + 0.114 * px.b)
      const clamped = Math.max(0, Math.min(255, v))
      bins[clamped] = (bins[clamped] ?? 0) + 1
      continue
    }
    const idx = working.readByte(i)
    if (!isBase && idx === 0) {
      if (channel === 'a') bins[0] = (bins[0] ?? 0) + 1
      continue
    }
    const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
    let v = 0
    if (channel === 'r') v = rgb.r
    else if (channel === 'g') v = rgb.g
    else if (channel === 'b') v = rgb.b
    else if (channel === 'a') v = 255
    else v = Math.round(0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b)
    const clamped = Math.max(0, Math.min(255, v))
    bins[clamped] = (bins[clamped] ?? 0) + 1
  }
  return bins
}

function mapLevelValue(val: number, p: LevelsParams): number {
  const span = Math.max(1, p.inWhite - p.inBlack)
  const norm = Math.max(0, Math.min(1, (val - p.inBlack) / span))
  const invGamma = 1 / Math.max(0.1, Math.min(5, p.gamma))
  const curved = Math.pow(norm, invGamma)
  return Math.max(0, Math.min(255, Math.round(p.outBlack + curved * (p.outWhite - p.outBlack))))
}

export function applyLevelsToWorking(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  doc: ProjectDocument,
  params: LevelsParams,
  isBase: boolean,
  mask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  let nextDoc = doc
  const cache = new Map<string, number>()
  let changed = false
  const total = width * height
  const isRgba = working.kind === 'rgba8'

  for (let i = 0; i < total; i += 1) {
    if (mask !== null && mask !== undefined && mask[i] !== 1) continue
    if (isRgba) {
      const px = readRgbaPixel(working, i)
      if (!isBase && px.a === 0) continue
      let nr = px.r
      let ng = px.g
      let nb = px.b
      let na = px.a
      if (params.channel === 'rgb') {
        nr = mapLevelValue(nr, params)
        ng = mapLevelValue(ng, params)
        nb = mapLevelValue(nb, params)
      } else if (params.channel === 'r') {
        nr = mapLevelValue(nr, params)
      } else if (params.channel === 'g') {
        ng = mapLevelValue(ng, params)
      } else if (params.channel === 'b') {
        nb = mapLevelValue(nb, params)
      } else if (params.channel === 'a') {
        na = isBase ? 255 : mapLevelValue(na, params)
      }
      if (nr !== px.r || ng !== px.g || nb !== px.b || na !== px.a) {
        writeRgbaPixel(
          working,
          i,
          na === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: nr, g: ng, b: nb, a: na },
        )
        changed = true
      }
      continue
    }
    const idx = working.readByte(i)
    if (!isBase && idx === 0) continue
    const rgb = hexToRgb(nextDoc.palette.colors[idx] ?? '#000000')
    let r = rgb.r
    let g = rgb.g
    let b = rgb.b
    if (params.channel === 'rgb') {
      r = mapLevelValue(r, params)
      g = mapLevelValue(g, params)
      b = mapLevelValue(b, params)
    } else if (params.channel === 'r') {
      r = mapLevelValue(r, params)
    } else if (params.channel === 'g') {
      g = mapLevelValue(g, params)
    } else if (params.channel === 'b') {
      b = mapLevelValue(b, params)
    } else if (params.channel === 'a') {
      const na = mapLevelValue(255, params)
      if (!isBase && na < 128) {
        writePaletteIndex(working, i, 0, nextDoc.palette)
        changed = true
      }
      continue
    }
    const res = resolveOrNearestIndex(nextDoc, r, g, b, cache, isBase ? 0 : 1)
    nextDoc = res.document
    if (res.index !== idx) {
      writePaletteIndex(working, i, res.index, nextDoc.palette)
      changed = true
    }
  }
  return { document: nextDoc, changed }
}

// ============================================================================
// 3. Color Replace with Tolerance
// ============================================================================

export function replaceColorWithTolerance(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  fromHex: string,
  toHex: string,
  tolerance: number,
  doc: ProjectDocument,
  isBase: boolean,
  mask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  const fromRgb = hexToRgb(fromHex)
  const maxDistSq = tolerance * tolerance * 3
  const isRgba = working.kind === 'rgba8'

  if (isRgba) {
    const toParsed = parseColorWithAlpha(toHex)
    let changed = false
    const total = width * height
    for (let i = 0; i < total; i += 1) {
      if (mask !== null && mask !== undefined && mask[i] !== 1) continue
      const px = readRgbaPixel(working, i)
      if (!isBase && px.a === 0) continue
      const dr = px.r - fromRgb.r
      const dg = px.g - fromRgb.g
      const db = px.b - fromRgb.b
      const matches = tolerance <= 0 ? (dr === 0 && dg === 0 && db === 0) : (dr * dr + dg * dg + db * db <= maxDistSq)
      if (matches && (px.r !== toParsed.r || px.g !== toParsed.g || px.b !== toParsed.b || px.a !== toParsed.a)) {
        writeRgbaPixel(working, i, { r: toParsed.r, g: toParsed.g, b: toParsed.b, a: isBase ? 255 : toParsed.a })
        changed = true
      }
    }
    return { document: doc, changed }
  }

  const res = resolveColorIndex(doc, toHex, isBase ? 0 : 1)
  const nextDoc = res !== null ? res.document : doc
  const toRgb = hexToRgb(toHex)
  const targetIndex = res !== null ? res.index : nearestPaletteIndexForRgb(nextDoc.palette, toRgb.r, toRgb.g, toRgb.b)

  let changed = false
  const total = width * height
  for (let i = 0; i < total; i += 1) {
    if (mask !== null && mask !== undefined && mask[i] !== 1) continue
    const idx = working.readByte(i)
    if (!isBase && idx === 0) continue
    const cHex = (nextDoc.palette.colors[idx] ?? '#000000').toLowerCase()
    let matches = cHex === fromHex.toLowerCase()
    if (!matches && tolerance > 0) {
      const rgb = hexToRgb(cHex)
      const dr = rgb.r - fromRgb.r
      const dg = rgb.g - fromRgb.g
      const db = rgb.b - fromRgb.b
      matches = dr * dr + dg * dg + db * db <= maxDistSq
    }
    if (matches && idx !== targetIndex) {
      writePaletteIndex(working, i, targetIndex, nextDoc.palette)
      changed = true
    }
  }
  return { document: nextDoc, changed }
}

// ============================================================================
// 4. Configurable Outline (4-way / 8-way, Outside / Inside, Ignored Colors)
// ============================================================================

export interface OutlineConfig {
  readonly color: string
  readonly corners: '4-way' | '8-way'
  readonly alignment: 'outside' | 'inside'
  readonly ignoredColors: readonly string[]
}

export function applyConfigurableOutline(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  doc: ProjectDocument,
  config: OutlineConfig,
  isBase: boolean,
  mask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  const isRgba = working.kind === 'rgba8'
  const res = isRgba ? null : resolveColorIndex(doc, config.color, isBase ? 0 : 1)
  const nextDoc = res !== null ? res.document : doc
  const parsedColor = parseColorWithAlpha(config.color)
  const outlineIdx = isRgba
    ? 1
    : res !== null
      ? res.index
      : nearestPaletteIndexForRgb(nextDoc.palette, parsedColor.r, parsedColor.g, parsedColor.b)
  const outlineVal = isRgba
    ? packRgbaU32(parsedColor.r, parsedColor.g, parsedColor.b, parsedColor.a)
    : outlineIdx

  const copy = new Uint32Array(width * height)
  for (let i = 0; i < copy.length; i += 1) copy[i] = readWorkingPixelValue(working, i)

  const ignoredSet = new Set(config.ignoredColors.map((c) => c.toLowerCase()))
  const isEmpty = (val: number): boolean => {
    if (isRgba) {
      const px = unpackRgbaU32(val)
      if (px.a === 0) return true
      return ignoredSet.has(rgbToHex(px.r, px.g, px.b).toLowerCase())
    }
    if (!isBase && val === 0) return true
    if (isBase && val === 0) return true
    const hex = (nextDoc.palette.colors[val] ?? '').toLowerCase()
    return ignoredSet.has(hex)
  }

  const dirs =
    config.corners === '8-way'
      ? [
          [-1, 0], [1, 0], [0, -1], [0, 1],
          [-1, -1], [1, -1], [-1, 1], [1, 1],
        ]
      : [
          [-1, 0], [1, 0], [0, -1], [0, 1],
        ]

  let changed = false
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const off = y * width + x
      if (mask !== null && mask !== undefined && mask[off] !== 1) continue
      const selfVal = copy[off] ?? 0
      const selfEmpty = isEmpty(selfVal)

      if (config.alignment === 'outside') {
        if (!selfEmpty) continue
        const touchesSolid = dirs.some(([dx, dy]) => {
          const nx = x + (dx ?? 0)
          const ny = y + (dy ?? 0)
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) return false
          return !isEmpty(copy[ny * width + nx] ?? 0)
        })
        if (touchesSolid && selfVal !== outlineVal) {
          writeWorkingPixelValue(working, off, outlineVal, nextDoc.palette)
          changed = true
        }
      } else {
        if (selfEmpty) continue
        const touchesEmpty = dirs.some(([dx, dy]) => {
          const nx = x + (dx ?? 0)
          const ny = y + (dy ?? 0)
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) return true
          return isEmpty(copy[ny * width + nx] ?? 0)
        })
        if (touchesEmpty && selfVal !== outlineVal) {
          writeWorkingPixelValue(working, off, outlineVal, nextDoc.palette)
          changed = true
        }
      }
    }
  }
  return { document: nextDoc, changed }
}

// ============================================================================
// 5. Auto Anti-Aliasing (AA)
// ============================================================================

export type AaCorner = 'tl' | 'tr' | 'bl' | 'br'

export interface AutoAaConfig {
  readonly intensity: number // 10..100
  readonly corners: readonly AaCorner[]
}

export function applyAutoAntiAliasing(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  doc: ProjectDocument,
  config: AutoAaConfig,
  isBase: boolean,
  mask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  const isRgba = working.kind === 'rgba8'
  let nextDoc = doc
  const copy = new Uint32Array(width * height)
  for (let i = 0; i < copy.length; i += 1) copy[i] = readWorkingPixelValue(working, i)

  const cornerSet = new Set(config.corners)
  const weight = Math.max(0.1, Math.min(0.9, config.intensity / 100)) * 0.55
  const cache = new Map<string, number>()
  let changed = false

  const bgRgb = hexToRgb(nextDoc.palette.colors[0] ?? '#ffffff')
  const isSolid = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false
    const v = copy[y * width + x] ?? 0
    return isRgba ? (v & 0xff) > 0 : v !== 0
  }
  const colorAt = (x: number, y: number): { r: number; g: number; b: number } => {
    const v = copy[y * width + x] ?? 0
    if (isRgba) return unpackRgbaU32(v)
    return hexToRgb(nextDoc.palette.colors[v] ?? '#000000')
  }

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const off = y * width + x
      if (mask !== null && mask !== undefined && mask[off] !== 1) continue
      if (isSolid(x, y)) continue

      const top = isSolid(x, y - 1)
      const bottom = isSolid(x, y + 1)
      const left = isSolid(x - 1, y)
      const right = isSolid(x + 1, y)

      let matchCorner: [number, number, number, number] | null = null
      if (cornerSet.has('tl') && top && left && !bottom && !right) {
        matchCorner = [x - 1, y, x, y - 1]
      } else if (cornerSet.has('tr') && top && right && !bottom && !left) {
        matchCorner = [x + 1, y, x, y - 1]
      } else if (cornerSet.has('bl') && bottom && left && !top && !right) {
        matchCorner = [x - 1, y, x, y + 1]
      } else if (cornerSet.has('br') && bottom && right && !top && !left) {
        matchCorner = [x + 1, y, x, y + 1]
      }

      if (matchCorner === null) continue
      const [ax, ay, bx, by] = matchCorner
      const cA = colorAt(ax, ay)
      const cB = colorAt(bx, by)
      const avgR = Math.round((cA.r + cB.r) * 0.5)
      const avgG = Math.round((cA.g + cB.g) * 0.5)
      const avgB = Math.round((cA.b + cB.b) * 0.5)

      if (isRgba) {
        if (isBase) {
          writeRgbaPixel(working, off, {
            r: Math.round(bgRgb.r * (1 - weight) + avgR * weight),
            g: Math.round(bgRgb.g * (1 - weight) + avgG * weight),
            b: Math.round(bgRgb.b * (1 - weight) + avgB * weight),
            a: 255,
          })
        } else {
          writeRgbaPixel(working, off, {
            r: avgR,
            g: avgG,
            b: avgB,
            a: Math.max(16, Math.min(255, Math.round(weight * 255))),
          })
        }
        changed = true
        continue
      }

      const nr = isBase ? Math.round(bgRgb.r * (1 - weight) + avgR * weight) : Math.round(avgR * weight + 255 * (1 - weight))
      const ng = isBase ? Math.round(bgRgb.g * (1 - weight) + avgG * weight) : Math.round(avgG * weight + 255 * (1 - weight))
      const nb = isBase ? Math.round(bgRgb.b * (1 - weight) + avgB * weight) : Math.round(avgB * weight + 255 * (1 - weight))

      const res = resolveOrNearestIndex(nextDoc, nr, ng, nb, cache, isBase ? 0 : 1)
      nextDoc = res.document
      writePaletteIndex(working, off, res.index, nextDoc.palette)
      changed = true
    }
  }
  return { document: nextDoc, changed }
}

// ============================================================================
// 6. Color Remap & Palette Reduction & Unused Color Cleanup
// ============================================================================

export function remapDocumentToPalette(
  doc: ProjectDocument,
  targetColors: readonly string[],
): ProjectDocument {
  if (targetColors.length === 0) return doc
  const normalized = targetColors.map((c) => c.toLowerCase()).slice(0, 256)
  const layout =
    doc.palette.arrangement === 'anywhere'
      ? {
          arrangement: 'anywhere' as const,
          columns: clampPaletteColumns(doc.palette.columns),
          layoutSlots: syncPaletteLayoutSlots(normalized, doc.palette.layoutSlots),
        }
      : doc.palette.arrangement !== undefined || doc.palette.columns !== undefined
        ? {
            ...(doc.palette.arrangement !== undefined ? { arrangement: doc.palette.arrangement } : {}),
            ...(doc.palette.columns !== undefined ? { columns: clampPaletteColumns(doc.palette.columns) } : {}),
          }
        : undefined
  const targetPalette = createPalette(doc.palette.id, normalized, doc.palette.indexed, layout)
  const oldToNew = new Uint8Array(doc.palette.colors.length)
  oldToNew[0] = 0
  for (let i = 1; i < doc.palette.colors.length; i += 1) {
    const rgb = hexToRgb(doc.palette.colors[i] ?? '#000000')
    oldToNew[i] = targetPalette.colors.length > 1 ? nearestPaletteIndexForRgb(targetPalette, rgb.r, rgb.g, rgb.b) : 0
  }

  const nextCels = { ...doc.cels }
  let lastUpdatedCel: ProjectDocument['cels'][string] | null = null
  for (const cel of Object.values(doc.cels)) {
    if (cel.buffer.kind !== 'indexed8') continue
    const working = createWorkingFromImmutable(cel.buffer)
    const total = working.width * working.height
    for (let p = 0; p < total; p += 1) {
      const oldIdx = working.readByte(p)
      if (oldIdx === 0) continue
      const mapped = oldToNew[oldIdx] ?? 1
      writePaletteIndex(working, p, mapped, targetPalette)
    }
    const committed = commitWorkingBuffer(working)
    const remappedOffCanvas = cel.offCanvasPixels?.map((pixel) => ({
      x: pixel.x,
      y: pixel.y,
      value: pixel.value === 0 ? 0 : (oldToNew[pixel.value] ?? 1),
    }))
    const updatedCel = {
      ...cel,
      buffer: committed,
      ...(remappedOffCanvas !== undefined ? { offCanvasPixels: remappedOffCanvas } : {}),
    }
    nextCels[cel.id] = updatedCel
    lastUpdatedCel = updatedCel
  }
  const next: ProjectDocument = { ...doc, palette: targetPalette, cels: nextCels }
  return lastUpdatedCel
    ? setCelBuffer(next, lastUpdatedCel.id, lastUpdatedCel.buffer, {
        offsetX: lastUpdatedCel.offsetX,
        offsetY: lastUpdatedCel.offsetY,
        offCanvasPixels: lastUpdatedCel.offCanvasPixels,
      })
    : next
}

export function reducePaletteColorsMedian(
  colors: readonly string[],
  targetCount: number,
): string[] {
  if (colors.length <= 2) return [...colors]
  const paper = colors[0] ?? '#ffffff'
  const working = colors.slice(1).map((hex) => ({ hex, ...hexToRgb(hex) }))
  const limit = Math.max(1, Math.min(255, targetCount - 1))

  while (working.length > limit) {
    let bestI = 0
    let bestJ = 1
    let bestDist = Infinity
    for (let i = 0; i < working.length; i += 1) {
      const a = working[i]!
      for (let j = i + 1; j < working.length; j += 1) {
        const b = working[j]!
        const d = (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2
        if (d < bestDist) {
          bestDist = d
          bestI = i
          bestJ = j
        }
      }
    }
    const a = working[bestI]!
    const b = working[bestJ]!
    working[bestI] = {
      hex: rgbToHex((a.r + b.r) / 2, (a.g + b.g) / 2, (a.b + b.b) / 2),
      r: (a.r + b.r) / 2,
      g: (a.g + b.g) / 2,
      b: (a.b + b.b) / 2,
    }
    working.splice(bestJ, 1)
  }

  return [paper, ...working.map((c) => c.hex)]
}

export function reduceDocumentPalette(
  doc: ProjectDocument,
  targetCount: number,
): ProjectDocument {
  const reduced = reducePaletteColorsMedian(doc.palette.colors, targetCount)
  return remapDocumentToPalette(doc, reduced)
}

export function removeUnusedPaletteColors(doc: ProjectDocument): ProjectDocument {
  const used = new Set<number>([0])
  for (const cel of Object.values(doc.cels)) {
    if (cel.buffer.kind !== 'indexed8') continue
    for (let i = 0; i < cel.buffer.data.length; i += 1) {
      used.add(cel.buffer.data.byteAt(i))
    }
    if (cel.offCanvasPixels) {
      for (const pixel of cel.offCanvasPixels) {
        used.add(pixel.value)
      }
    }
  }
  const nextColors: string[] = [doc.palette.colors[0] ?? '#ffffff']
  const remap = new Uint8Array(doc.palette.colors.length)
  for (let i = 1; i < doc.palette.colors.length; i += 1) {
    if (used.has(i)) {
      remap[i] = nextColors.length
      nextColors.push(doc.palette.colors[i]!)
    }
  }
  if (nextColors.length === doc.palette.colors.length) return doc
  if (nextColors.length === 1) nextColors.push('#000000')
  const updatedPaletteDoc = replaceDocumentPalette(doc, nextColors)
  const nextCels = { ...updatedPaletteDoc.cels }
  let lastUpdatedCel: ProjectDocument['cels'][string] | null = null
  for (const cel of Object.values(doc.cels)) {
    if (cel.buffer.kind !== 'indexed8') continue
    const working = createWorkingFromImmutable(cel.buffer)
    for (let p = 0; p < working.width * working.height; p += 1) {
      const idx = working.readByte(p)
      const mapped = remap[idx] ?? idx
      if (mapped !== idx) writePaletteIndex(working, p, mapped, updatedPaletteDoc.palette)
    }
    const committed = commitWorkingBuffer(working)
    const remappedOffCanvas = cel.offCanvasPixels?.map((pixel) => ({
      x: pixel.x,
      y: pixel.y,
      value: remap[pixel.value] ?? pixel.value,
    }))
    const updatedCel = {
      ...cel,
      buffer: committed,
      ...(remappedOffCanvas !== undefined ? { offCanvasPixels: remappedOffCanvas } : {}),
    }
    nextCels[cel.id] = updatedCel
    lastUpdatedCel = updatedCel
  }
  const next: ProjectDocument = { ...updatedPaletteDoc, cels: nextCels }
  return lastUpdatedCel
    ? setCelBuffer(next, lastUpdatedCel.id, lastUpdatedCel.buffer, {
        offsetX: lastUpdatedCel.offsetX,
        offsetY: lastUpdatedCel.offsetY,
        offCanvasPixels: lastUpdatedCel.offCanvasPixels,
      })
    : next
}

// ============================================================================
// 7. Color Helper Harmonies
// ============================================================================

export type ColorHarmonyMode =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'tetradic'
  | 'shades-tints'
  | 'hsl-ramp'

export function generateColorHarmonies(
  baseHex: string,
  mode: ColorHarmonyMode,
  count = 6,
): string[] {
  const rgb = hexToRgb(baseHex)
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
  const n = Math.max(2, Math.min(12, Math.round(count)))
  const out: string[] = []

  const pushHsl = (h: number, s: number, l: number) => {
    const c = hslToRgb(((h % 360) + 360) % 360, Math.max(0, Math.min(100, s)), Math.max(5, Math.min(95, l)))
    out.push(rgbToHex(c.r, c.g, c.b))
  }

  if (mode === 'complementary') {
    for (let i = 0; i < n; i += 1) {
      const t = i / (n - 1)
      if (i < n / 2) pushHsl(hsl.h, hsl.s, 25 + t * 50)
      else pushHsl(hsl.h + 180, hsl.s, 25 + (1 - t) * 50)
    }
    return out
  }
  if (mode === 'analogous') {
    for (let i = 0; i < n; i += 1) {
      const offset = ((i - (n - 1) / 2) / Math.max(1, n - 1)) * 60
      pushHsl(hsl.h + offset, hsl.s, hsl.l)
    }
    return out
  }
  if (mode === 'triadic') {
    const angles = [0, 120, 240]
    for (let i = 0; i < n; i += 1) {
      const a = angles[i % 3] ?? 0
      const lShift = Math.floor(i / 3) * 14 - 7
      pushHsl(hsl.h + a, hsl.s, hsl.l + lShift)
    }
    return out
  }
  if (mode === 'tetradic') {
    const angles = [0, 90, 180, 270]
    for (let i = 0; i < n; i += 1) {
      const a = angles[i % 4] ?? 0
      const lShift = Math.floor(i / 4) * 14 - 7
      pushHsl(hsl.h + a, hsl.s, hsl.l + lShift)
    }
    return out
  }
  if (mode === 'shades-tints') {
    for (let i = 0; i < n; i += 1) {
      const t = i / (n - 1)
      pushHsl(hsl.h, hsl.s, 12 + t * 76)
    }
    return out
  }
  // 'hsl-ramp': Pixquare-style hue-shifting ramp (cooler darks, warmer/brighter highlights)
  for (let i = 0; i < n; i += 1) {
    const t = i / (n - 1) - 0.5
    pushHsl(hsl.h + t * 42, hsl.s - Math.abs(t) * 18, Math.max(10, Math.min(92, hsl.l + t * 58)))
  }
  return out
}

// ============================================================================
// 8. Palette File Parsers (.hex, .gpl, .pal) & Lospec Curated + Fetch
// ============================================================================

export function parsePaletteFileText(text: string, filename = 'palette.hex'): string[] {
  const lower = filename.toLowerCase()
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0)

  if (lower.endsWith('.gpl')) {
    const colors: string[] = []
    for (const line of lines) {
      if (line.startsWith('GIMP') || line.startsWith('Name:') || line.startsWith('Columns:') || line.startsWith('#')) continue
      const match = /^(\d+)\s+(\d+)\s+(\d+)/.exec(line)
      if (match) {
        colors.push(rgbToHex(Number(match[1]), Number(match[2]), Number(match[3])))
      }
    }
    return colors
  }

  if (lower.endsWith('.pal')) {
    const colors: string[] = []
    for (const line of lines) {
      if (line === 'JASC-PAL' || line === '0100' || /^\d+$/.test(line)) continue
      const match = /^(\d+)\s+(\d+)\s+(\d+)$/.exec(line)
      if (match) {
        colors.push(rgbToHex(Number(match[1]), Number(match[2]), Number(match[3])))
      }
    }
    return colors
  }

  // Fallback / .hex format
  const matches = text.match(/#?[0-9a-fA-F]{6}\b/g) ?? []
  const seen = new Set<string>()
  const colors: string[] = []
  for (const m of matches) {
    const hex = (m.startsWith('#') ? m : `#${m}`).toLowerCase()
    if (!seen.has(hex)) {
      seen.add(hex)
      colors.push(hex)
    }
  }
  return colors
}

export interface LospecPaletteEntry {
  readonly slug: string
  readonly name: string
  readonly author: string
  readonly colors: readonly string[]
}

export const CURATED_LOSPEC_PALETTES: readonly LospecPaletteEntry[] = [
  {
    slug: 'resurrect-64',
    name: 'Resurrect 64',
    author: 'Kerrie Lake',
    colors: [
      '#ffffff', '#2e222f', '#3e3546', '#625565', '#966c6c', '#ab947a', '#694f62', '#7f708a',
      '#9babb2', '#c7dcd0', '#feaae4', '#fb6b1d', '#e83b3b', '#831c5d', '#c32454', '#f04f78',
      '#f68181', '#fca790', '#fdcbb0', '#e3c896', '#ab9b8e', '#754e5d', '#4d2b32', '#7a4841',
      '#ad7757', '#c09473', '#d7b594', '#e7d5b3', '#f79617', '#f9c22b', '#fbff86', '#91db69',
      '#1ebc73', '#0b8a8f', '#0b5e65', '#4d9be6', '#8fd3ff', '#4d65b4', '#484a77', '#30e1b9',
      '#8ff8e2', '#165a4c', '#239063', '#0b5e65', '#323e4f', '#3f2832', '#743f39', '#b86f50',
    ],
  },
  {
    slug: 'pear36',
    name: 'Pear 36',
    author: 'PineappleOnPizza',
    colors: [
      '#ffffff', '#5e315b', '#8c3f5d', '#ba6156', '#f2a65e', '#ffe478', '#cfff70', '#8fde5d',
      '#3ca370', '#3d6e70', '#323e4f', '#322947', '#473b78', '#4b5bab', '#4da6ff', '#66ffe3',
      '#ffffeb', '#c2c2d1', '#7e7e8f', '#606070', '#43434f', '#272736', '#3e2347', '#57294b',
      '#964253', '#e36956', '#ffb570', '#ff9166', '#eb564b', '#b0305c', '#73275c', '#422445',
      '#5a265e', '#80366b', '#bd4882', '#ff6b97',
    ],
  },
  {
    slug: 'slso8',
    name: 'SLSO8',
    author: 'Luis Miguel Maldonado',
    colors: ['#ffffff', '#0d2b45', '#203c56', '#544e68', '#8d697a', '#d08159', '#ffaa5e', '#ffd4a3', '#ffecd6'],
  },
  {
    slug: 'oil-6',
    name: 'Oil 6',
    author: 'GrafxKid',
    colors: ['#ffffff', '#fbf5ef', '#f2d3ab', '#c69fa5', '#8b6d9c', '#494d7e', '#272744'],
  },
  {
    slug: 'nyx8',
    name: 'Nyx8',
    author: 'Javier Guerrero',
    colors: ['#ffffff', '#08141e', '#0f2a3f', '#20394f', '#f6d6bd', '#c3a38a', '#997577', '#816271', '#4e495f'],
  },
  {
    slug: 'dream-haze-8',
    name: 'Dream Haze 8',
    author: 'Yuriy',
    colors: ['#ffffff', '#3c42c4', '#6e51c8', '#a065cd', '#ce79d2', '#d68fb8', '#dda2a3', '#eac4ae', '#f4dfbe'],
  },
]

export async function fetchLospecPalette(
  slugInput: string,
  options?: { readonly signal?: AbortSignal },
): Promise<LospecPaletteEntry> {
  const signal = options?.signal
  if (signal?.aborted) {
    throw new DOMException('Lospec fetch aborted', 'AbortError')
  }
  const slug = slugInput
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/lospec\.com\/palette-list\//, '')
    .replace(/\.json$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    throw new Error('Enter a Lospec palette slug (e.g. endesga-32)')
  }
  const curated = CURATED_LOSPEC_PALETTES.find((p) => p.slug === slug)
  try {
    const res = await fetch(
      `https://lospec.com/palette-list/${encodeURIComponent(slug)}.json`,
      signal ? { signal } : undefined,
    )
    if (signal?.aborted) {
      throw new DOMException('Lospec fetch aborted', 'AbortError')
    }
    if (!res.ok) {
      if (curated) return curated
      throw new Error(`Palette "${slug}" not found on Lospec`)
    }
    const data = (await res.json()) as { name?: string; author?: string; colors?: unknown[] }
    if (signal?.aborted) {
      throw new DOMException('Lospec fetch aborted', 'AbortError')
    }
    const rawColors = Array.isArray(data.colors) ? data.colors : []
    const validHex = rawColors.flatMap((c) => {
      if (typeof c !== 'string') return []
      const cleaned = c.trim().replace(/^#/, '').toLowerCase()
      return /^[0-9a-f]{6}$/.test(cleaned) ? [`#${cleaned}`] : []
    })
    const normalized = ['#ffffff', ...validHex]
    const deduped = [...new Set(normalized)].slice(0, 256)
    return {
      slug,
      name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : slug,
      author: typeof data.author === 'string' && data.author.trim() ? data.author.trim() : 'Lospec',
      colors: deduped,
    }
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      throw err instanceof Error ? err : new DOMException('Lospec fetch aborted', 'AbortError')
    }
    if (curated) return curated
    throw err instanceof Error ? err : new Error('Failed to fetch Lospec palette')
  }
}

// ============================================================================
// 9. Post-Processing Effects (CRT, Vignette, Bloom, Round Pixel)
// ============================================================================

export type PostProcessEffect =
  | {
      readonly id: string
      readonly type: 'crt'
      readonly enabled: boolean
      readonly scanlineOpacity: number // 0..100
      readonly chromatic: number // 0..3
      readonly curvature: number // 0..50
    }
  | {
      readonly id: string
      readonly type: 'vignette'
      readonly enabled: boolean
      readonly intensity: number // 0..100
      readonly radius: number // 20..100
    }
  | {
      readonly id: string
      readonly type: 'bloom'
      readonly enabled: boolean
      readonly threshold: number // 0..255
      readonly radius: number // 1..6
      readonly intensity: number // 0..100
    }
  | {
      readonly id: string
      readonly type: 'round-pixel'
      readonly enabled: boolean
      readonly roundness: number // 0..100
      readonly contiguous: boolean
    }

export function createDefaultPostProcessEffect(type: PostProcessEffect['type']): PostProcessEffect {
  const id = `fx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  if (type === 'crt') {
    return { id, type: 'crt', enabled: true, scanlineOpacity: 35, chromatic: 1, curvature: 12 }
  }
  if (type === 'vignette') {
    return { id, type: 'vignette', enabled: true, intensity: 45, radius: 65 }
  }
  if (type === 'bloom') {
    return { id, type: 'bloom', enabled: true, threshold: 175, radius: 2, intensity: 55 }
  }
  return { id, type: 'round-pixel', enabled: true, roundness: 45, contiguous: true }
}

export function applyPostProcessingPipeline(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  effects: readonly PostProcessEffect[],
): Uint8ClampedArray {
  const active = effects.filter((e) => e.enabled)
  if (active.length === 0) return pixels
  let buf = new Uint8ClampedArray(pixels)

  for (const fx of active) {
    if (fx.type === 'round-pixel') {
      const next = new Uint8ClampedArray(buf)
      const factor = 1 - Math.max(0.05, Math.min(0.45, (fx.roundness / 100) * 0.35))
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const off = (y * width + x) * 4
          if ((buf[off + 3] ?? 0) === 0) continue
          const r = buf[off] ?? 0
          const g = buf[off + 1] ?? 0
          const b = buf[off + 2] ?? 0
          let edgeScore = 0
          const neighbors = [
            [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1],
          ] as const
          for (const [nx, ny] of neighbors) {
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
              edgeScore += 1
              continue
            }
            const nOff = (ny * width + nx) * 4
            if ((buf[nOff + 3] ?? 0) === 0) {
              edgeScore += 1
            } else if (!fx.contiguous && (buf[nOff] !== r || buf[nOff + 1] !== g || buf[nOff + 2] !== b)) {
              edgeScore += 0.5
            }
          }
          if (edgeScore >= 2) {
            next[off] = Math.round(r * factor)
            next[off + 1] = Math.round(g * factor)
            next[off + 2] = Math.round(b * factor)
          }
        }
      }
      buf = next
    } else if (fx.type === 'bloom') {
      const next = new Uint8ClampedArray(buf)
      const rad = Math.max(1, Math.min(6, Math.round(fx.radius)))
      const strength = fx.intensity / 100
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          let accR = 0
          let accG = 0
          let accB = 0
          let wSum = 0
          for (let dy = -rad; dy <= rad; dy += 1) {
            const sy = y + dy
            if (sy < 0 || sy >= height) continue
            for (let dx = -rad; dx <= rad; dx += 1) {
              const sx = x + dx
              if (sx < 0 || sx >= width) continue
              const sOff = (sy * width + sx) * 4
              const sa = buf[sOff + 3] ?? 0
              if (sa === 0) continue
              const sr = buf[sOff] ?? 0
              const sg = buf[sOff + 1] ?? 0
              const sb = buf[sOff + 2] ?? 0
              const lum = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb
              if (lum >= fx.threshold) {
                const dist = Math.hypot(dx, dy)
                const w = Math.max(0, 1 - dist / (rad + 1))
                accR += sr * w
                accG += sg * w
                accB += sb * w
                wSum += w
              }
            }
          }
          if (wSum > 0) {
            const off = (y * width + x) * 4
            next[off] = Math.min(255, Math.round((buf[off] ?? 0) + (accR / wSum) * strength * 0.5))
            next[off + 1] = Math.min(255, Math.round((buf[off + 1] ?? 0) + (accG / wSum) * strength * 0.5))
            next[off + 2] = Math.min(255, Math.round((buf[off + 2] ?? 0) + (accB / wSum) * strength * 0.5))
          }
        }
      }
      buf = next
    } else if (fx.type === 'vignette') {
      const intensity = fx.intensity / 100
      const radNorm = Math.max(0.2, fx.radius / 100)
      const cx = (width - 1) / 2
      const cy = (height - 1) / 2
      const maxDist = Math.max(1, Math.hypot(cx, cy))
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const off = (y * width + x) * 4
          if ((buf[off + 3] ?? 0) === 0) continue
          const d = Math.hypot(x - cx, y - cy) / maxDist
          if (d <= radNorm) continue
          const falloff = Math.min(1, (d - radNorm) / Math.max(0.05, 1 - radNorm))
          const mul = Math.max(0, 1 - falloff * falloff * intensity)
          buf[off] = Math.round((buf[off] ?? 0) * mul)
          buf[off + 1] = Math.round((buf[off + 1] ?? 0) * mul)
          buf[off + 2] = Math.round((buf[off + 2] ?? 0) * mul)
        }
      }
    } else if (fx.type === 'crt') {
      const next = new Uint8ClampedArray(buf)
      const shift = Math.round(fx.chromatic)
      const scanMul = 1 - Math.max(0, Math.min(0.85, fx.scanlineOpacity / 100))
      const curv = fx.curvature / 100
      for (let y = 0; y < height; y += 1) {
        const ny = (y / Math.max(1, height - 1)) * 2 - 1
        const isScanline = (y & 1) === 1
        for (let x = 0; x < width; x += 1) {
          const nx = (x / Math.max(1, width - 1)) * 2 - 1
          const sxBase = curv > 0 ? Math.round(((nx * (1 + curv * ny * ny * 0.25) + 1) * 0.5) * (width - 1)) : x
          const syBase = curv > 0 ? Math.round(((ny * (1 + curv * nx * nx * 0.25) + 1) * 0.5) * (height - 1)) : y
          const dstOff = (y * width + x) * 4
          if (sxBase < 0 || syBase < 0 || sxBase >= width || syBase >= height) {
            next[dstOff] = 0
            next[dstOff + 1] = 0
            next[dstOff + 2] = 0
            continue
          }
          const rx = Math.max(0, Math.min(width - 1, sxBase - shift))
          const bx = Math.max(0, Math.min(width - 1, sxBase + shift))
          const rOff = (syBase * width + rx) * 4
          const gOff = (syBase * width + sxBase) * 4
          const bOff = (syBase * width + bx) * 4
          const mul = isScanline ? scanMul : 1
          next[dstOff] = Math.round((buf[rOff] ?? 0) * mul)
          next[dstOff + 1] = Math.round((buf[gOff + 1] ?? 0) * mul)
          next[dstOff + 2] = Math.round((buf[bOff + 2] ?? 0) * mul)
          next[dstOff + 3] = buf[gOff + 3] ?? 255
        }
      }
      buf = next
    }
  }
  return buf
}

// ============================================================================
// 10. Liquify Warp & RotSprite Crisp Rotation
// ============================================================================

export type LiquifyMode = 'push' | 'expand' | 'shrink'

export function applyLiquifyBrush(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  pt: Point,
  prevPt: Point,
  options: { readonly mode: LiquifyMode; readonly size: number; readonly intensity: number },
  doc: ProjectDocument,
  mask?: Uint8Array | null,
): boolean {
  const radius = Math.max(1.5, options.size / 2)
  const strength = Math.max(0.1, Math.min(1, options.intensity / 100))
  const minX = Math.max(0, Math.floor(pt.x - radius - 1))
  const maxX = Math.min(width - 1, Math.ceil(pt.x + radius + 1))
  const minY = Math.max(0, Math.floor(pt.y - radius - 1))
  const maxY = Math.min(height - 1, Math.ceil(pt.y + radius + 1))

  const snapshot = new Uint32Array(width * height)
  for (let i = 0; i < snapshot.length; i += 1) snapshot[i] = readWorkingPixelValue(working, i)

  const moveX = pt.x - prevPt.x
  const moveY = pt.y - prevPt.y
  let changed = false

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const off = y * width + x
      if (mask !== null && mask !== undefined && mask[off] !== 1) continue
      const dx = x - pt.x
      const dy = y - pt.y
      const dist = Math.hypot(dx, dy)
      if (dist > radius) continue
      const falloff = (1 - dist / radius) * strength

      let sx = x
      let sy = y
      if (options.mode === 'push') {
        sx = Math.round(x - moveX * falloff)
        sy = Math.round(y - moveY * falloff)
      } else if (options.mode === 'expand') {
        sx = Math.round(x - dx * falloff * 0.45)
        sy = Math.round(y - dy * falloff * 0.45)
      } else {
        sx = Math.round(x + dx * falloff * 0.45)
        sy = Math.round(y + dy * falloff * 0.45)
      }
      if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue
      const sampled = snapshot[sy * width + sx] ?? 0
      if (sampled !== snapshot[off]) {
        writeWorkingPixelValue(working, off, sampled, doc.palette)
        changed = true
      }
    }
  }
  return changed
}

/**
 * Crisp RotSprite-style pixel rotation (Scale2x upsample + nearest rotated downsample)
 * so diagonal edges stay clean pixel art on both indexed8 and rgba8 buffers.
 */
export function rotateWorkingBufferAngle(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  angleDeg: number,
  doc: ProjectDocument,
  region?: SelectionRect | null,
  mask?: Uint8Array | null,
): void {
  const rx = region ? region.x : 0
  const ry = region ? region.y : 0
  const rw = region ? region.width : width
  const rh = region ? region.height : height
  if (rw <= 0 || rh <= 0) return

  const src = new Uint32Array(rw * rh)
  const maskSlice = mask ? new Uint8Array(rw * rh) : null
  for (let y = 0; y < rh; y += 1) {
    const py = ry + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < rw; x += 1) {
      const px = rx + x
      if (px < 0 || px >= width) continue
      const off = py * width + px
      if (mask !== null && mask !== undefined) {
        if (mask[off] !== 1) continue
        maskSlice![y * rw + x] = 1
        src[y * rw + x] = readWorkingPixelValue(working, off)
        clearWorkingPixel(working, off, doc.palette)
      } else {
        src[y * rw + x] = readWorkingPixelValue(working, off)
      }
    }
  }

  // 2x EPX / Scale2x upsample for edge preservation
  const upW = rw * 2
  const upH = rh * 2
  const up = new Uint32Array(upW * upH)
  const at = (x: number, y: number): number =>
    x >= 0 && y >= 0 && x < rw && y < rh ? (src[y * rw + x] ?? 0) : 0

  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      const p = at(x, y)
      const a = at(x, y - 1)
      const b = at(x + 1, y)
      const c = at(x - 1, y)
      const d = at(x, y + 1)
      let p1 = p
      let p2 = p
      let p3 = p
      let p4 = p
      if (c === a && c !== d && a !== b) p1 = a
      if (a === b && a !== c && b !== d) p2 = b
      if (d === c && d !== b && c !== a) p3 = c
      if (b === d && b !== a && d !== c) p4 = d
      up[(y * 2) * upW + (x * 2)] = p1
      up[(y * 2) * upW + (x * 2 + 1)] = p2
      up[(y * 2 + 1) * upW + (x * 2)] = p3
      up[(y * 2 + 1) * upW + (x * 2 + 1)] = p4
    }
  }

  const rad = (-angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const cx = (rw - 1) / 2
  const cy = (rh - 1) / 2

  for (let y = 0; y < rh; y += 1) {
    const py = ry + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < rw; x += 1) {
      const px = rx + x
      if (px < 0 || px >= width) continue
      const dx = x - cx
      const dy = y - cy
      const sx = dx * cos - dy * sin + cx
      const sy = dx * sin + dy * cos + cy
      const ux = Math.round(sx * 2)
      const uy = Math.round(sy * 2)
      const val = ux >= 0 && uy >= 0 && ux < upW && uy < upH ? (up[uy * upW + ux] ?? 0) : 0
      const off = py * width + px
      if (maskSlice !== null) {
        if (maskSlice[y * rw + x] === 1 || val !== 0) {
          writeWorkingPixelValue(working, off, val, doc.palette)
        }
      } else {
        writeWorkingPixelValue(working, off, val, doc.palette)
      }
    }
  }
}

// ============================================================================
// 11. Drawing Enhancements: Blur, Stabilizer, Angle Snap, Bezier Curve, Polygon, Custom Brush, Text
// ============================================================================

export function applyBlurStamp(
  working: WorkingPixelBuffer,
  cx: number,
  cy: number,
  size: number,
  width: number,
  height: number,
  doc: ProjectDocument,
  isBase: boolean,
  mask?: Uint8Array | null,
  opacity = 100,
  tileWrap?: { readonly tileWidth: number; readonly tileHeight: number } | null,
): { document: ProjectDocument; changed: boolean } {
  if (opacity <= 0) return { document: doc, changed: false }
  const isRgba = working.kind === 'rgba8'
  const alpha = Math.max(0, Math.min(1, opacity / 100))
  const half = Math.floor(size / 2)
  const rawX0 = cx - half
  const rawY0 = cy - half
  const rawX1 = rawX0 + size - 1
  const rawY1 = rawY0 + size - 1
  const x0 = tileWrap !== null && tileWrap !== undefined ? rawX0 : Math.max(0, rawX0)
  const y0 = tileWrap !== null && tileWrap !== undefined ? rawY0 : Math.max(0, rawY0)
  const x1 = tileWrap !== null && tileWrap !== undefined ? rawX1 : Math.min(width - 1, rawX1)
  const y1 = tileWrap !== null && tileWrap !== undefined ? rawY1 : Math.min(height - 1, rawY1)

  const snap = new Uint32Array(width * height)
  for (let i = 0; i < snap.length; i += 1) snap[i] = readWorkingPixelValue(working, i)

  const tw = tileWrap ? Math.max(1, tileWrap.tileWidth) : width
  const th = tileWrap ? Math.max(1, tileWrap.tileHeight) : height
  const tileOriginX = tileWrap ? Math.floor(cx / tw) * tw : 0
  const tileOriginY = tileWrap ? Math.floor(cy / th) * th : 0
  const resolveTileCoord = (px: number, py: number): { tx: number; ty: number } => {
    if (!tileWrap) return { tx: px, ty: py }
    return {
      tx: tileOriginX + ((((px - tileOriginX) % tw) + tw) % tw),
      ty: tileOriginY + ((((py - tileOriginY) % th) + th) % th),
    }
  }

  let nextDoc = doc
  const cache = new Map<string, number>()
  let changed = false

  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      const { tx, ty } = resolveTileCoord(px, py)
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue
      const off = ty * width + tx
      if (mask !== null && mask !== undefined && mask[off] !== 1) continue
      const selfVal = snap[off] ?? 0
      if (isRgba) {
        const selfPx = unpackRgbaU32(selfVal)
        if (!isBase && selfPx.a === 0) continue
        let sumR = 0
        let sumG = 0
        let sumB = 0
        let sumA = 0
        let weightSum = 0
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const n = resolveTileCoord(tx + dx, ty + dy)
            if (n.tx < 0 || n.ty < 0 || n.tx >= width || n.ty >= height) continue
            const nPx = unpackRgbaU32(snap[n.ty * width + n.tx] ?? 0)
            if (!isBase && nPx.a === 0) continue
            const w = dx === 0 && dy === 0 ? 2 : 1
            sumR += nPx.r * w
            sumG += nPx.g * w
            sumB += nPx.b * w
            sumA += nPx.a * w
            weightSum += w
          }
        }
        if (weightSum === 0) continue
        const outR = Math.round(selfPx.r + (sumR / weightSum - selfPx.r) * alpha)
        const outG = Math.round(selfPx.g + (sumG / weightSum - selfPx.g) * alpha)
        const outB = Math.round(selfPx.b + (sumB / weightSum - selfPx.b) * alpha)
        const outA = isBase ? 255 : Math.round(selfPx.a + (sumA / weightSum - selfPx.a) * alpha)
        if (outR !== selfPx.r || outG !== selfPx.g || outB !== selfPx.b || outA !== selfPx.a) {
          writeRgbaPixel(working, off, { r: outR, g: outG, b: outB, a: outA })
          changed = true
        }
        continue
      }

      if (!isBase && selfVal === 0) continue
      let sumR = 0
      let sumG = 0
      let sumB = 0
      let count = 0
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const n = resolveTileCoord(tx + dx, ty + dy)
          if (n.tx < 0 || n.ty < 0 || n.tx >= width || n.ty >= height) continue
          const nIdx = snap[n.ty * width + n.tx] ?? 0
          if (!isBase && nIdx === 0) continue
          const rgb = hexToRgb(nextDoc.palette.colors[nIdx] ?? '#000000')
          sumR += rgb.r
          sumG += rgb.g
          sumB += rgb.b
          count += 1
        }
      }
      if (count === 0) continue
      const avgR = sumR / count
      const avgG = sumG / count
      const avgB = sumB / count
      const orig = hexToRgb(nextDoc.palette.colors[selfVal] ?? '#000000')
      const outR = alpha < 1 ? orig.r + (avgR - orig.r) * alpha : avgR
      const outG = alpha < 1 ? orig.g + (avgG - orig.g) * alpha : avgG
      const outB = alpha < 1 ? orig.b + (avgB - orig.b) * alpha : avgB
      const res = resolveOrNearestIndex(nextDoc, outR, outG, outB, cache, isBase ? 0 : 1)
      nextDoc = res.document
      if (res.index !== selfVal) {
        writePaletteIndex(working, off, res.index, nextDoc.palette)
        changed = true
      }
    }
  }
  return { document: nextDoc, changed }
}

/**
 * One exponential follow step. The smoothing factor is still clamped to 95 so a
 * value of 100 keeps moving. The fractional position is kept; callers round only
 * when choosing the pixel to stamp.
 */
export function advanceStabilizer(
  prevX: number,
  prevY: number,
  targetX: number,
  targetY: number,
  stabilizer0to100: number,
): { x: number; y: number } {
  const s = Math.max(0, Math.min(95, stabilizer0to100)) / 100
  if (s <= 0) return { x: targetX, y: targetY }
  const alpha = 1 - s
  return {
    x: prevX + (targetX - prevX) * alpha,
    y: prevY + (targetY - prevY) * alpha,
  }
}

export function stabilizePoint(prev: Point, target: Point, stabilizer0to100: number): Point {
  const next = advanceStabilizer(prev.x, prev.y, target.x, target.y, stabilizer0to100)
  return { x: Math.round(next.x), y: Math.round(next.y) }
}

export function snapPointToPixelAngle(origin: Point, target: Point): Point {
  const dx = target.x - origin.x
  const dy = target.y - origin.y
  const len = Math.hypot(dx, dy)
  if (len === 0) return target
  // Pixquare clean pixel-art angles: 0, 26.565 (2:1), 45, 63.435 (1:2), 90...
  const allowedAngles = [0, Math.atan2(1, 2), Math.PI / 4, Math.atan2(2, 1), Math.PI / 2]
  const rawAngle = Math.atan2(Math.abs(dy), Math.abs(dx))
  let bestAngle = allowedAngles[0]!
  let bestDiff = Infinity
  for (const a of allowedAngles) {
    const diff = Math.abs(rawAngle - a)
    if (diff < bestDiff) {
      bestDiff = diff
      bestAngle = a
    }
  }
  const sx = dx < 0 ? -1 : 1
  const sy = dy < 0 ? -1 : 1
  return {
    x: origin.x + Math.round(Math.cos(bestAngle) * len) * sx,
    y: origin.y + Math.round(Math.sin(bestAngle) * len) * sy,
  }
}

export function cubicBezierPoints(p0: Point, p1: Point, p2: Point, p3: Point): Point[] {
  const approxLen =
    Math.hypot(p1.x - p0.x, p1.y - p0.y) +
    Math.hypot(p2.x - p1.x, p2.y - p1.y) +
    Math.hypot(p3.x - p2.x, p3.y - p2.y)
  const steps = Math.max(12, Math.min(400, Math.ceil(approxLen * 2)))
  const raw: Point[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const u = 1 - t
    const x = Math.round(u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x)
    const y = Math.round(u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y)
    raw.push({ x, y })
  }
  const stitched: Point[] = []
  const seen = new Set<string>()
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[Math.max(0, i - 1)]!
    const b = raw[i]!
    for (const pt of linePoints(a, b)) {
      const k = `${pt.x},${pt.y}`
      if (!seen.has(k)) {
        seen.add(k)
        stitched.push(pt)
      }
    }
  }
  return stitched
}

export function resolveShapeBounds(
  origin: Point,
  to: Point,
  perfectRatio: boolean,
  centerOrigin: boolean,
): { from: Point; to: Point } {
  let dx = to.x - origin.x
  let dy = to.y - origin.y
  if (perfectRatio) {
    const mag = Math.max(Math.abs(dx), Math.abs(dy))
    dx = (dx < 0 ? -1 : 1) * mag
    dy = (dy < 0 ? -1 : 1) * mag
  }
  if (centerOrigin) {
    return {
      from: { x: origin.x - dx, y: origin.y - dy },
      to: { x: origin.x + dx, y: origin.y + dy },
    }
  }
  return {
    from: origin,
    to: { x: origin.x + dx, y: origin.y + dy },
  }
}

function buildRoundedRotatedPolygonPoints(
  floatVertices: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  filled: boolean,
  cornerRadius: number,
  rotationDeg = 0,
  centerX = 0,
  centerY = 0,
): Point[] {
  const n = floatVertices.length
  if (n === 0) return []
  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const rotatePt = (vx: number, vy: number) =>
    Math.abs(rotationDeg % 360) < 0.5
      ? { x: vx, y: vy }
      : {
          x: centerX + (vx - centerX) * cos - (vy - centerY) * sin,
          y: centerY + (vx - centerX) * sin + (vy - centerY) * cos,
        }

  const clampedRadius = Math.max(0, cornerRadius)
  let polyVertices: Point[]
  if (clampedRadius > 0) {
    polyVertices = []
    for (let i = 0; i < n; i += 1) {
      const prev = floatVertices[(i - 1 + n) % n]!
      const curr = floatVertices[i]!
      const next = floatVertices[(i + 1) % n]!
      const vx1 = prev.x - curr.x
      const vy1 = prev.y - curr.y
      const vx2 = next.x - curr.x
      const vy2 = next.y - curr.y
      const len1 = Math.hypot(vx1, vy1)
      const len2 = Math.hypot(vx2, vy2)
      if (len1 < 1 || len2 < 1) {
        const rp = rotatePt(curr.x, curr.y)
        polyVertices.push({ x: Math.round(rp.x), y: Math.round(rp.y) })
        continue
      }
      const ux1 = vx1 / len1
      const uy1 = vy1 / len1
      const ux2 = vx2 / len2
      const uy2 = vy2 / len2
      const dot = Math.max(-0.9999, Math.min(0.9999, ux1 * ux2 + uy1 * uy2))
      const halfAngle = Math.acos(dot) / 2
      const tanHalf = Math.max(0.05, Math.tan(halfAngle))
      const tangentDist = Math.min(clampedRadius / tanHalf, len1 * 0.45, len2 * 0.45)
      if (tangentDist <= 0.35) {
        const rp = rotatePt(curr.x, curr.y)
        polyVertices.push({ x: Math.round(rp.x), y: Math.round(rp.y) })
        continue
      }
      const ax = curr.x + ux1 * tangentDist
      const ay = curr.y + uy1 * tangentDist
      const bx = curr.x + ux2 * tangentDist
      const by = curr.y + uy2 * tangentDist
      const steps = Math.max(3, Math.ceil(tangentDist * 1.5))
      for (let s = 0; s <= steps; s += 1) {
        const u = s / steps
        const inv = 1 - u
        const rpt = rotatePt(
          inv * inv * ax + 2 * inv * u * curr.x + u * u * bx,
          inv * inv * ay + 2 * inv * u * curr.y + u * u * by,
        )
        const px = Math.round(rpt.x)
        const py = Math.round(rpt.y)
        const last = polyVertices[polyVertices.length - 1]
        if (last === undefined || last.x !== px || last.y !== py) {
          polyVertices.push({ x: px, y: py })
        }
      }
    }
    if (polyVertices.length >= 2) {
      const first = polyVertices[0]!
      const last = polyVertices[polyVertices.length - 1]!
      if (first.x === last.x && first.y === last.y) {
        polyVertices.pop()
      }
    }
  } else {
    polyVertices = floatVertices.map((v) => {
      const rp = rotatePt(v.x, v.y)
      return {
        x: Math.round(rp.x),
        y: Math.round(rp.y),
      }
    })
  }

  const seen = new Set<string>()
  const out: Point[] = []
  const pushPt = (p: Point) => {
    const k = `${p.x},${p.y}`
    if (!seen.has(k)) {
      seen.add(k)
      out.push(p)
    }
  }
  for (let i = 0; i < polyVertices.length; i += 1) {
    const a = polyVertices[i]!
    const b = polyVertices[(i + 1) % polyVertices.length]!
    for (const p of linePoints(a, b)) pushPt(p)
  }
  if (filled) {
    for (const p of polygonFillPoints(polyVertices)) pushPt(p)
  }
  return out
}

export function regularPolygonPoints(
  from: Point,
  to: Point,
  sides: number,
  filled: boolean,
  rotationDeg = 0,
  cornerRadius = 0,
): Point[] {
  const cx = (from.x + to.x) / 2
  const cy = (from.y + to.y) / 2
  const rx = Math.max(1, Math.abs(to.x - from.x) / 2)
  const ry = Math.max(1, Math.abs(to.y - from.y) / 2)
  const n = Math.max(3, Math.min(12, Math.round(sides)))
  const rotRad = ((rotationDeg - 90) * Math.PI) / 180
  const floatVertices: { x: number; y: number }[] = []
  for (let i = 0; i < n; i += 1) {
    const theta = rotRad + (i * Math.PI * 2) / n
    floatVertices.push({
      x: cx + Math.cos(theta) * rx,
      y: cy + Math.sin(theta) * ry,
    })
  }
  return buildRoundedRotatedPolygonPoints(floatVertices, filled, cornerRadius)
}

export function rotatedRectPoints(
  from: Point,
  to: Point,
  cornerRadius: number,
  filled: boolean,
  rotationDeg = 0,
): Point[] {
  if (Math.abs(rotationDeg % 360) < 0.5) {
    return cornerRadius > 0
      ? roundedRectPoints(from, to, cornerRadius, filled)
      : filled
        ? rectFilledPoints(from, to)
        : rectOutlinePoints(from, to)
  }
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const floatVertices = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]
  return buildRoundedRotatedPolygonPoints(floatVertices, filled, cornerRadius, rotationDeg, cx, cy)
}

export function rotatedEllipsePoints(
  from: Point,
  to: Point,
  filled: boolean,
  rotationDeg = 0,
): Point[] {
  if (Math.abs(rotationDeg % 360) < 0.5) {
    return ellipsePoints(from, to, filled)
  }
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const rx = Math.max(0.5, (x1 - x0 + 1) / 2)
  const ry = Math.max(0.5, (y1 - y0 + 1) / 2)
  const maxR = Math.ceil(Math.hypot(rx, ry)) + 1
  const rad = (-rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const inside = new Set<string>()
  const points: Point[] = []

  for (let y = Math.floor(cy - maxR); y <= Math.ceil(cy + maxR); y += 1) {
    for (let x = Math.floor(cx - maxR); x <= Math.ceil(cx + maxR); x += 1) {
      const dx = x - cx
      const dy = y - cy
      const ux = (dx * cos - dy * sin) / rx
      const uy = (dx * sin + dy * cos) / ry
      if (ux * ux + uy * uy <= 1.02) {
        inside.add(`${x},${y}`)
        if (filled) points.push({ x, y })
      }
    }
  }
  if (filled) return points
  for (const key of inside) {
    const [xs, ys] = key.split(',')
    const x = Number(xs)
    const y = Number(ys)
    if (
      !inside.has(`${x - 1},${y}`) ||
      !inside.has(`${x + 1},${y}`) ||
      !inside.has(`${x},${y - 1}`) ||
      !inside.has(`${x},${y + 1}`)
    ) {
      points.push({ x, y })
    }
  }
  return points
}

export function rasterizeShapePoints({
  shapeMode,
  origin,
  end,
  perfectRatio,
  centerOrigin,
  polygonSides,
  cornerRadius,
  rotationDeg = 0,
}: {
  readonly shapeMode: ShapeMode
  readonly origin: Point
  readonly end: Point
  readonly perfectRatio: boolean
  readonly centerOrigin: boolean
  readonly polygonSides: number
  readonly cornerRadius: number
  readonly rotationDeg?: number
}): Point[] {
  const bounds = resolveShapeBounds(origin, end, perfectRatio, centerOrigin)
  if (shapeMode === 'rect-outline') {
    return rotatedRectPoints(bounds.from, bounds.to, cornerRadius, false, rotationDeg)
  }
  if (shapeMode === 'rect-filled') {
    return rotatedRectPoints(bounds.from, bounds.to, cornerRadius, true, rotationDeg)
  }
  if (shapeMode === 'ellipse-outline') {
    return rotatedEllipsePoints(bounds.from, bounds.to, false, rotationDeg)
  }
  if (shapeMode === 'ellipse-filled') {
    return rotatedEllipsePoints(bounds.from, bounds.to, true, rotationDeg)
  }
  if (shapeMode === 'polygon-outline') {
    return regularPolygonPoints(bounds.from, bounds.to, polygonSides, false, rotationDeg, cornerRadius)
  }
  return regularPolygonPoints(bounds.from, bounds.to, polygonSides, true, rotationDeg, cornerRadius)
}

export type BrushSpacingMode = 'continuous' | 'aligned'

export interface CustomBrushStamp {
  readonly id: string
  readonly name: string
  readonly width: number
  readonly height: number
  readonly pixels: readonly (string | null)[]
  readonly collection?: string
  readonly spacingMode?: BrushSpacingMode
  readonly spacingPx?: number
}

export interface CustomObjectStamp {
  readonly id: string
  readonly name: string
  readonly collection: string
  readonly width: number
  readonly height: number
  readonly pixels: readonly (string | null)[]
}

export function captureCustomBrushFromWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  doc: ProjectDocument,
  region: SelectionRect,
  name: string,
  mask?: Uint8Array | null,
  opts?: {
    readonly collection?: string
    readonly spacingMode?: BrushSpacingMode
    readonly spacingPx?: number
  },
): CustomBrushStamp | null {
  const isRgba = working.kind === 'rgba8'
  let minX = region.width
  let minY = region.height
  let maxX = -1
  let maxY = -1
  for (let ry = 0; ry < region.height; ry += 1) {
    for (let rx = 0; rx < region.width; rx += 1) {
      const off = (region.y + ry) * docWidth + (region.x + rx)
      if (mask !== null && mask !== undefined && mask[off] !== 1) continue
      if (!isWorkingPixelZero(working, off)) {
        if (rx < minX) minX = rx
        if (ry < minY) minY = ry
        if (rx > maxX) maxX = rx
        if (ry > maxY) maxY = ry
      }
    }
  }
  if (maxX < minX || maxY < minY) return null
  const w = maxX - minX + 1
  const h = maxY - minY + 1
  const pixels: (string | null)[] = []
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const off = (region.y + minY + y) * docWidth + (region.x + minX + x)
      if (mask !== null && mask !== undefined && mask[off] !== 1) {
        pixels.push(null)
        continue
      }
      if (isRgba) {
        const px = readRgbaPixel(working, off)
        pixels.push(px.a === 0 ? null : formatHexWithOptionalAlpha(px.r, px.g, px.b, px.a))
      } else {
        const idx = working.readByte(off)
        pixels.push(idx === 0 ? null : (doc.palette.colors[idx] ?? '#000000'))
      }
    }
  }
  return {
    id: `cbrush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `Brush ${w}x${h}`,
    width: w,
    height: h,
    pixels,
    ...(opts?.collection ? { collection: opts.collection } : {}),
    ...(opts?.spacingMode ? { spacingMode: opts.spacingMode } : {}),
    ...(opts?.spacingPx !== undefined ? { spacingPx: opts.spacingPx } : {}),
  }
}

export function captureCustomObjectFromWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  doc: ProjectDocument,
  region: SelectionRect,
  name: string,
  mask?: Uint8Array | null,
  collection = 'Default',
): CustomObjectStamp | null {
  const captured = captureCustomBrushFromWorking(working, docWidth, doc, region, name, mask, {
    collection,
  })
  if (captured === null) return null
  return {
    id: `cobj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `Object ${captured.width}x${captured.height}`,
    collection: collection.trim() || 'Default',
    width: captured.width,
    height: captured.height,
    pixels: captured.pixels,
  }
}

export function stampCustomBrush(
  working: WorkingPixelBuffer,
  cx: number,
  cy: number,
  stamp: CustomBrushStamp,
  doc: ProjectDocument,
  alphaLock: boolean,
  actingAsEraser: boolean,
  mask?: Uint8Array | null,
  opacity = 100,
  blendCtx?: StrokeOpacityBlendContext,
): { document: ProjectDocument; changed: boolean } {
  const isRgba = working.kind === 'rgba8'
  let nextDoc = blendCtx?.document ?? doc
  const ox = cx - Math.floor(stamp.width / 2)
  const oy = cy - Math.floor(stamp.height / 2)
  const { width, height } = doc.canvas
  const cache = new Map<string, number>()
  let changed = false

  for (let sy = 0; sy < stamp.height; sy += 1) {
    const py = oy + sy
    if (py < 0 || py >= height) continue
    for (let sx = 0; sx < stamp.width; sx += 1) {
      const px = ox + sx
      if (px < 0 || px >= width) continue
      const hex = stamp.pixels[sy * stamp.width + sx] ?? null
      if (hex === null) continue
      const off = py * width + px
      if (mask !== null && mask !== undefined && mask[off] !== 1) continue
      if (alphaLock && isWorkingPixelZero(working, off)) continue
      if (!isRgba && blendCtx === undefined && opacity < 100 && !coversStrokeOpacity(px, py, opacity)) continue

      if (actingAsEraser) {
        if (paintPixelWithOpacity(working, off, 0, nextDoc.palette, opacity, alphaLock, true, blendCtx)) {
          if (blendCtx) nextDoc = blendCtx.document
          changed = true
        }
        continue
      }

      const parsed = parseColorWithAlpha(hex)
      if (isRgba) {
        const effAlpha = blendCtx?.activeAlpha !== undefined ? Math.round((parsed.a * blendCtx.activeAlpha) / 255) : parsed.a
        if (blendCtx !== undefined || opacity < 100 || effAlpha < 255) {
          if (
            paintPixelWithOpacity(
              working,
              off,
              1,
              nextDoc.palette,
              opacity,
              alphaLock,
              false,
              blendCtx,
              rgbToHex(parsed.r, parsed.g, parsed.b),
              effAlpha,
            )
          ) {
            changed = true
          }
        } else {
          writeRgbaPixel(working, off, { r: parsed.r, g: parsed.g, b: parsed.b, a: parsed.a })
          changed = true
        }
        continue
      }

      const res = resolveOrNearestIndex(
        nextDoc,
        parsed.r,
        parsed.g,
        parsed.b,
        cache,
        blendCtx?.isBaseLayer ? 0 : 1,
      )
      nextDoc = res.document
      if (blendCtx !== undefined) {
        blendCtx.document = nextDoc
        if (
          paintPixelWithOpacity(
            working,
            off,
            res.index,
            blendCtx.document.palette,
            opacity,
            alphaLock,
            false,
            blendCtx,
          )
        ) {
          nextDoc = blendCtx.document
          changed = true
        }
      } else if (working.readByte(off) !== res.index) {
        writePaletteIndex(working, off, res.index, nextDoc.palette)
        changed = true
      }
    }
  }
  return { document: nextDoc, changed }
}

// ============================================================================
// 12. Text Rasterizer (Canvas 2D Font Rendering with Alpha Threshold / Pixel-Crisp)
// ============================================================================

export type TextAlignMode = 'left' | 'center' | 'right'

export interface TextToolParams {
  readonly text: string
  readonly fontFamily: string
  readonly fontSize: number
  readonly color: string
  readonly antiAlias: boolean
  readonly threshold: number // 0..255
  readonly x: number
  readonly y: number
  readonly align?: TextAlignMode | undefined
  readonly lineSpacing?: number | undefined
  readonly letterSpacing?: number | undefined
}

const GENERIC_CANVAS_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'emoji',
  'math',
  'fangsong',
])

/** Canvas font shorthand. Generic families stay bare; imported names are quoted. */
export function canvasFontShorthand(fontSize: number, fontFamily: string): string {
  const size = Math.max(4, Math.round(fontSize))
  const family = fontFamily.trim() || 'sans-serif'
  if (GENERIC_CANVAS_FAMILIES.has(family.toLowerCase())) return `${size}px ${family}`
  const escaped = family.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `${size}px "${escaped}"`
}

export interface TextSampleRgb {
  readonly r: number
  readonly g: number
  readonly b: number
}

/**
 * Indexed text sample. `destination` is null when the cel pixel is transparent.
 * Anti-aliased edges blend with that pixel. Empty pixels stay empty below coverage 96.
 */
export function indexedTextSample(
  coverage: number,
  antiAlias: boolean,
  threshold: number,
  text: TextSampleRgb,
  destination: TextSampleRgb | null,
): TextSampleRgb | null {
  if (coverage <= 0) return null
  if (!antiAlias) {
    if (coverage < threshold) return null
    return text
  }
  if (coverage >= 250) return text
  if (destination === null) {
    if (coverage < 96) return null
    return text
  }
  const f = coverage / 255
  return {
    r: Math.round(destination.r * (1 - f) + text.r * f),
    g: Math.round(destination.g * (1 - f) + text.g * f),
    b: Math.round(destination.b * (1 - f) + text.b * f),
  }
}

export interface TextCoverageData {
  readonly coverage: Uint8ClampedArray
  readonly originX: number
  readonly originY: number
  readonly blockWidth: number
  readonly blockHeight: number
}

export interface TextStampPreviewResult {
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
  readonly blockWidth: number
  readonly blockHeight: number
  readonly layerOpacity: number
  readonly changed: boolean
}

export function computeTextLineOffsets(
  lineWidths: readonly number[],
  align: TextAlignMode,
): { readonly blockWidth: number; readonly offsets: readonly number[] } {
  const blockWidth = Math.max(4, ...lineWidths.map((w) => Math.ceil(w)))
  const offsets = lineWidths.map((lineWidth) => {
    if (align === 'center') return Math.round((blockWidth - lineWidth) / 2)
    if (align === 'right') return Math.round(blockWidth - lineWidth)
    return 0
  })
  return { blockWidth, offsets }
}

export function rasterizeTextCoverage(
  params: TextToolParams,
  width: number,
  height: number,
): TextCoverageData {
  const lines = params.text.split(/\r?\n/)
  const lineH = Math.max(6, Math.round(params.fontSize * 1.15))
  const lineSpacing = Math.round(params.lineSpacing ?? 0)
  const letterSpacing = Math.round(params.letterSpacing ?? 0)
  const align: TextAlignMode = params.align ?? 'left'
  const lineStep = Math.max(4, lineH + lineSpacing)
  const originX = Math.round(params.x)
  const originY = Math.round(params.y)
  const defaultWidth = Math.max(4, Math.round(params.fontSize * 0.6))
  const blockHeight = Math.max(lineH, lineH + Math.max(0, lines.length - 1) * lineStep)
  const coverage = new Uint8ClampedArray(width * height)

  if (typeof document === 'undefined' || width <= 0 || height <= 0) {
    return { coverage, originX, originY, blockWidth: defaultWidth, blockHeight }
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return { coverage, originX, originY, blockWidth: defaultWidth, blockHeight }
  }

  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = params.color
  ctx.font = canvasFontShorthand(params.fontSize, params.fontFamily)
  ctx.textBaseline = 'top'

  let measured = 4
  if (params.text.trim()) {
    const measureWithTracking = (line: string): number => {
      if (letterSpacing === 0 || line.length <= 1) {
        return Math.ceil(ctx.measureText(line).width)
      }
      const glyphs = Array.from(line)
      let total = 0
      for (let g = 0; g < glyphs.length; g += 1) {
        total += ctx.measureText(glyphs[g]!).width
        if (g < glyphs.length - 1) total += letterSpacing
      }
      return Math.max(0, Math.ceil(total))
    }

    const lineWidths = lines.map(measureWithTracking)
    const layout = computeTextLineOffsets(lineWidths, align)
    measured = layout.blockWidth

    lines.forEach((line, idx) => {
      const lineX = originX + (layout.offsets[idx] ?? 0)
      const lineY = originY + idx * lineStep
      if (letterSpacing === 0 || line.length <= 1) {
        ctx.fillText(line, lineX, lineY)
      } else {
        const glyphs = Array.from(line)
        let cursorX = lineX
        for (let g = 0; g < glyphs.length; g += 1) {
          const ch = glyphs[g]!
          ctx.fillText(ch, cursorX, lineY)
          cursorX += ctx.measureText(ch).width + letterSpacing
        }
      }
    })
    const imgData = ctx.getImageData(0, 0, width, height).data
    for (let i = 0; i < width * height; i += 1) {
      coverage[i] = imgData[i * 4 + 3] ?? 0
    }
  }

  return {
    coverage,
    originX,
    originY,
    blockWidth: Math.max(1, Math.round(measured)),
    blockHeight,
  }
}

export function applyTextCoverageToWorking(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  params: TextToolParams,
  isBase: boolean,
  coverage: Uint8ClampedArray,
  mask?: Uint8Array | null,
  previewOverlayRgba?: Uint8ClampedArray | null,
): { document: ProjectDocument; changed: boolean } {
  const { width, height } = doc.canvas
  const total = width * height
  if (!params.text.trim()) return { document: doc, changed: false }

  const baseRgb = hexToRgb(params.color)
  const isRgba = working.kind === 'rgba8'
  let nextDoc = doc
  const cache = new Map<string, number>()
  let changed = false

  for (let i = 0; i < total; i += 1) {
    if (mask !== null && mask !== undefined && mask[i] !== 1) continue
    const a = coverage[i] ?? 0
    if (a === 0) continue
    if (!params.antiAlias && a < params.threshold) continue

    if (isRgba) {
      const dst = readRgbaPixel(working, i)
      const effA = params.antiAlias ? a / 255 : 1
      const dstA = dst.a / 255
      const outA = effA + dstA * (1 - effA)
      if (outA <= 0) continue
      const outR = Math.round((baseRgb.r * effA + dst.r * dstA * (1 - effA)) / outA)
      const outG = Math.round((baseRgb.g * effA + dst.g * dstA * (1 - effA)) / outA)
      const outB = Math.round((baseRgb.b * effA + dst.b * dstA * (1 - effA)) / outA)
      const finalA = isBase ? 255 : Math.round(outA * 255)
      writeRgbaPixel(working, i, { r: outR, g: outG, b: outB, a: finalA })
      if (previewOverlayRgba !== null && previewOverlayRgba !== undefined) {
        const off = i * 4
        if (isBase || dst.a === 0 || !params.antiAlias) {
          previewOverlayRgba[off] = outR
          previewOverlayRgba[off + 1] = outG
          previewOverlayRgba[off + 2] = outB
          previewOverlayRgba[off + 3] = finalA
        } else {
          // Overlaying an anti-aliased edge onto a non-empty translucent cel composites associatively
          // against editor-canvas via source-over alpha, matching the final post-commit pixel.
          previewOverlayRgba[off] = baseRgb.r
          previewOverlayRgba[off + 1] = baseRgb.g
          previewOverlayRgba[off + 2] = baseRgb.b
          previewOverlayRgba[off + 3] = a
        }
      }
      changed = true
      continue
    }

    const destIndex = working.readByte(i)
    const destTransparent = destIndex === 0 && !isBase
    const destHex = destTransparent ? null : (nextDoc.palette.colors[destIndex] ?? null)
    const sample = indexedTextSample(
      a,
      params.antiAlias,
      params.threshold,
      baseRgb,
      destHex === null ? null : hexToRgb(destHex),
    )
    if (sample === null) continue
    const res = resolveOrNearestIndex(nextDoc, sample.r, sample.g, sample.b, cache, isBase ? 0 : 1)
    nextDoc = res.document
    if (previewOverlayRgba !== null && previewOverlayRgba !== undefined) {
      if (res.index !== 0 || isBase) {
        const resolvedHex = nextDoc.palette.colors[res.index]
        const resolvedRgb = resolvedHex !== undefined ? hexToRgb(resolvedHex) : sample
        const off = i * 4
        previewOverlayRgba[off] = resolvedRgb.r
        previewOverlayRgba[off + 1] = resolvedRgb.g
        previewOverlayRgba[off + 2] = resolvedRgb.b
        previewOverlayRgba[off + 3] = 255
      }
    }
    if (working.readByte(i) !== res.index) {
      writePaletteIndex(working, i, res.index, nextDoc.palette)
      changed = true
    }
  }
  return { document: nextDoc, changed }
}

export function rasterizeTextToWorking(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  params: TextToolParams,
  isBase: boolean,
  mask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  if (!params.text.trim()) return { document: doc, changed: false }
  const { width, height } = doc.canvas
  const cov = rasterizeTextCoverage(params, width, height)
  return applyTextCoverageToWorking(working, doc, params, isBase, cov.coverage, mask)
}

/**
 * Pure non-mutating preview rasterizer that produces the exact pixels
 * that `rasterizeTextToWorking` will write when stamped onto the active cel.
 */
export function renderTextStampPreview(
  doc: ProjectDocument,
  activeLayerId: Id,
  params: TextToolParams,
  mask?: Uint8Array | null,
): TextStampPreviewResult {
  const { width, height } = doc.canvas
  const cov = rasterizeTextCoverage(params, width, height)
  const rgba = new Uint8ClampedArray(width * height * 4)
  const layer = doc.layers[activeLayerId]
  const layerOpacity = layer ? Math.max(0, Math.min(1, layer.opacity / 100)) : 1

  if (!params.text.trim()) {
    return {
      rgba,
      width,
      height,
      originX: cov.originX,
      originY: cov.originY,
      blockWidth: cov.blockWidth,
      blockHeight: cov.blockHeight,
      layerOpacity,
      changed: false,
    }
  }

  const cel = findCel(doc, activeLayerId, doc.activeFrameId)
  if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
    return {
      rgba,
      width,
      height,
      originX: cov.originX,
      originY: cov.originY,
      blockWidth: cov.blockWidth,
      blockHeight: cov.blockHeight,
      layerOpacity,
      changed: false,
    }
  }

  const { working } = materializeCelForCanvasEdit(doc, cel)
  const res = applyTextCoverageToWorking(
    working,
    doc,
    params,
    doc.rootLayerIds[0] === activeLayerId,
    cov.coverage,
    mask,
    rgba,
  )

  return {
    rgba,
    width,
    height,
    originX: cov.originX,
    originY: cov.originY,
    blockWidth: cov.blockWidth,
    blockHeight: cov.blockHeight,
    layerOpacity,
    changed: res.changed,
  }
}

// ============================================================================
// 13. Apply Cel Operation Across Active Cel or All Frames
// ============================================================================

export function applyOpAcrossFrames(
  doc: ProjectDocument,
  layerId: string,
  allFrames: boolean,
  op: (working: WorkingPixelBuffer, currentDoc: ProjectDocument, isBase: boolean) => { document: ProjectDocument; changed: boolean },
): { document: ProjectDocument; changed: boolean } {
  const isBase = doc.rootLayerIds[0] === layerId
  const frames = allFrames ? doc.frames : doc.frames.filter((f) => f.id === doc.activeFrameId)
  let nextDoc = doc
  let anyChanged = false
  for (const frame of frames) {
    const cel = findCel(nextDoc, layerId, frame.id)
    if (cel === null) continue
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(nextDoc, cel)
    const result = op(working, nextDoc, isBase)
    nextDoc = result.document
    if (result.changed) {
      nextDoc = syncLinkedCelBuffer(nextDoc, cel.id, commitWorkingBuffer(working), {
        offCanvasPixels: preservedOffCanvas,
      })
      anyChanged = true
    }
  }
  return { document: nextDoc, changed: anyChanged }
}

// ============================================================================
// 14. P1-2 Interactive Selection Transform Resampling (Scale, Rotate, Skew, Perspective)
// ============================================================================

export interface PerspectiveCorners {
  readonly tl: Point
  readonly tr: Point
  readonly br: Point
  readonly bl: Point
}

export interface SelectionTransformParams {
  readonly dx: number
  readonly dy: number
  readonly scaleX: number
  readonly scaleY: number
  readonly rotationDeg: number
  readonly skewX: number
  readonly skewY: number
  readonly perspectiveCorners?: PerspectiveCorners | null
}

function solveLinear8x8(A: number[][], b: number[]): number[] | null {
  const n = 8
  const M = A.map((row, i) => [...row, b[i]!])
  for (let col = 0; col < n; col += 1) {
    let pivotRow = col
    let maxVal = Math.abs(M[col]![col]!)
    for (let r = col + 1; r < n; r += 1) {
      const v = Math.abs(M[r]![col]!)
      if (v > maxVal) {
        maxVal = v
        pivotRow = r
      }
    }
    if (maxVal < 1e-10) return null
    if (pivotRow !== col) {
      const tmp = M[col]!
      M[col] = M[pivotRow]!
      M[pivotRow] = tmp
    }
    const pivot = M[col]![col]!
    for (let j = col; j <= n; j += 1) M[col]![j] = M[col]![j]! / pivot
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue
      const factor = M[r]![col]!
      if (factor === 0) continue
      for (let j = col; j <= n; j += 1) {
        M[r]![j] = M[r]![j]! - factor * M[col]![j]!
      }
    }
  }
  return M.map((row) => row[n]!)
}

/**
 * Computes planar homography mapping unit square [0,1]^2 -> quad (tl, tr, br, bl),
 * then returns its 3x3 inverse mapping screen (x, y) -> unit square (u, v).
 */
function computeQuadToUnitInverseHomography(corners: PerspectiveCorners): readonly number[] | null {
  const src: readonly [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  const dst: readonly [number, number][] = [
    [corners.tl.x, corners.tl.y],
    [corners.tr.x, corners.tr.y],
    [corners.br.x, corners.br.y],
    [corners.bl.x, corners.bl.y],
  ]
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i += 1) {
    const [u, v] = src[i]!
    const [x, y] = dst[i]!
    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v])
    b.push(x)
    A.push([0, 0, 0, u, v, 1, -y * u, -y * v])
    b.push(y)
  }
  const h = solveLinear8x8(A, b)
  if (h === null) return null
  const [h0, h1, h2, h3, h4, h5, h6, h7] = h as [number, number, number, number, number, number, number, number]
  const h8 = 1
  const det =
    h0 * (h4 * h8 - h5 * h7) -
    h1 * (h3 * h8 - h5 * h6) +
    h2 * (h3 * h7 - h4 * h6)
  if (Math.abs(det) < 1e-10) return null
  const invDet = 1 / det
  return [
    (h4 * h8 - h5 * h7) * invDet,
    (h2 * h7 - h1 * h8) * invDet,
    (h1 * h5 - h2 * h4) * invDet,
    (h5 * h6 - h3 * h8) * invDet,
    (h0 * h8 - h2 * h6) * invDet,
    (h2 * h3 - h0 * h5) * invDet,
    (h3 * h7 - h4 * h6) * invDet,
    (h1 * h6 - h0 * h7) * invDet,
    (h0 * h4 - h1 * h3) * invDet,
  ]
}

export function pointHitsTransformedSelection(
  point: { readonly x: number; readonly y: number },
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  dx: number,
  dy: number,
  scaleX: number,
  scaleY: number,
  rotationDeg: number,
  pad = 2,
): boolean {
  const cx = rect.x + rect.width / 2 + dx
  const cy = rect.y + rect.height / 2 + dy
  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const ddx = point.x - cx
  const ddy = point.y - cy
  const localX = ddx * cos + ddy * sin
  const localY = -ddx * sin + ddy * cos
  const hw = (Math.max(1, rect.width) * Math.abs(scaleX)) / 2 + pad
  const hh = (Math.max(1, rect.height) * Math.abs(scaleY)) / 2 + pad
  return Math.abs(localX) <= hw && Math.abs(localY) <= hh
}

export type TransformPivot =
  | 'auto'
  | 'nw'
  | 'n'
  | 'ne'
  | 'w'
  | 'c'
  | 'e'
  | 'sw'
  | 's'
  | 'se'

const TRANSFORM_PIVOT_NORM_MAP: Record<Exclude<TransformPivot, 'auto'>, { readonly px: number; readonly py: number }> = {
  nw: { px: -1, py: -1 },
  n: { px: 0, py: -1 },
  ne: { px: 1, py: -1 },
  w: { px: -1, py: 0 },
  c: { px: 0, py: 0 },
  e: { px: 1, py: 0 },
  sw: { px: -1, py: 1 },
  s: { px: 0, py: 1 },
  se: { px: 1, py: 1 },
}

const OPPOSITE_HANDLE_PIVOT_MAP: Record<string, { readonly px: number; readonly py: number }> = {
  nw: { px: 1, py: 1 },
  n: { px: 0, py: 1 },
  ne: { px: -1, py: 1 },
  e: { px: -1, py: 0 },
  se: { px: -1, py: -1 },
  s: { px: 0, py: -1 },
  sw: { px: 1, py: -1 },
  w: { px: 1, py: 0 },
}

export function resolveTransformPivotNorm(
  pivot: TransformPivot,
  handleKind?: string,
): { readonly px: number; readonly py: number } {
  if (pivot === 'auto') {
    if (handleKind !== undefined && OPPOSITE_HANDLE_PIVOT_MAP[handleKind] !== undefined) {
      return OPPOSITE_HANDLE_PIVOT_MAP[handleKind]!
    }
    return { px: 0, py: 0 }
  }
  return TRANSFORM_PIVOT_NORM_MAP[pivot]
}

export function computePivotWorldPoint(input: {
  readonly centerX: number
  readonly centerY: number
  readonly width: number
  readonly height: number
  readonly scaleX: number
  readonly scaleY: number
  readonly rotationDeg: number
  readonly pivotNormX: number
  readonly pivotNormY: number
}): { readonly x: number; readonly y: number } {
  const hw = (Math.max(1, input.width) * Math.abs(input.scaleX)) / 2
  const hh = (Math.max(1, input.height) * Math.abs(input.scaleY)) / 2
  const lx = input.pivotNormX * hw
  const ly = input.pivotNormY * hh
  const rad = (input.rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: input.centerX + lx * cos - ly * sin,
    y: input.centerY + lx * sin + ly * cos,
  }
}

export function computePivotRotationOffset(input: {
  readonly width: number
  readonly height: number
  readonly scaleX: number
  readonly scaleY: number
  readonly startRotDeg: number
  readonly nextRotDeg: number
  readonly pivotNormX: number
  readonly pivotNormY: number
}): { readonly shiftDocX: number; readonly shiftDocY: number } {
  if (input.pivotNormX === 0 && input.pivotNormY === 0) {
    return { shiftDocX: 0, shiftDocY: 0 }
  }
  const hw = (Math.max(1, input.width) * Math.abs(input.scaleX)) / 2
  const hh = (Math.max(1, input.height) * Math.abs(input.scaleY)) / 2
  const lx = input.pivotNormX * hw
  const ly = input.pivotNormY * hh
  const rad0 = (input.startRotDeg * Math.PI) / 180
  const rad1 = (input.nextRotDeg * Math.PI) / 180
  const p0x = lx * Math.cos(rad0) - ly * Math.sin(rad0)
  const p0y = lx * Math.sin(rad0) + ly * Math.cos(rad0)
  const p1x = lx * Math.cos(rad1) - ly * Math.sin(rad1)
  const p1y = lx * Math.sin(rad1) + ly * Math.cos(rad1)
  return {
    shiftDocX: p0x - p1x,
    shiftDocY: p0y - p1y,
  }
}

function clampTransformScale(value: number): number {
  const sign = value < 0 ? -1 : 1
  const magnitude = Math.max(0.05, Math.abs(value))
  return Number((sign * magnitude).toFixed(2))
}

function clampSignedMagnitude(rawMag: number): number {
  const sign = rawMag < 0 ? -1 : 1
  const magnitude = Math.max(0.05, Number(Math.abs(rawMag).toFixed(2)))
  return sign * magnitude
}

/** Scale change for a handle drag, measured along the selection's rotated axes with optional pivot anchor. */
export function scaleFromTransformHandle(input: {
  readonly kind: string
  readonly dxDoc: number
  readonly dyDoc: number
  readonly rotationDeg: number
  readonly width: number
  readonly height: number
  readonly startScaleX: number
  readonly startScaleY: number
  readonly shiftLock: boolean
  readonly pivotNormX?: number
  readonly pivotNormY?: number
  readonly anchorOpposite?: boolean
}): {
  readonly scaleX: number
  readonly scaleY: number
  readonly shiftDocX: number
  readonly shiftDocY: number
} {
  const rw = Math.max(1, input.width)
  const rh = Math.max(1, input.height)
  const rad = (input.rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const localDx = input.dxDoc * cos + input.dyDoc * sin
  const localDy = -input.dxDoc * sin + input.dyDoc * cos
  const east = input.kind === 'e' || input.kind === 'ne' || input.kind === 'se'
  const west = input.kind === 'w' || input.kind === 'nw' || input.kind === 'sw'
  const north = input.kind === 'n' || input.kind === 'ne' || input.kind === 'nw'
  const south = input.kind === 's' || input.kind === 'se' || input.kind === 'sw'
  const hx = east ? 1 : west ? -1 : 0
  const hy = south ? 1 : north ? -1 : 0

  let px = input.pivotNormX ?? 0
  let py = input.pivotNormY ?? 0
  if (input.anchorOpposite && input.pivotNormX === undefined && input.pivotNormY === undefined) {
    const opp = resolveTransformPivotNorm('auto', input.kind)
    px = opp.px
    py = opp.py
  }

  const sign0X = input.startScaleX < 0 ? -1 : 1
  const sign0Y = input.startScaleY < 0 ? -1 : 1
  const mag0X = Math.max(0.05, Math.abs(input.startScaleX))
  const mag0Y = Math.max(0.05, Math.abs(input.startScaleY))

  const hasPivotExplicit =
    input.pivotNormX !== undefined || input.pivotNormY !== undefined || input.anchorOpposite === true
  if (!hasPivotExplicit) {
    const sxDelta = east ? localDx / (rw / 2) : west ? -localDx / (rw / 2) : 0
    const syDelta = south ? localDy / (rh / 2) : north ? -localDy / (rh / 2) : 0
    let nextSx = clampTransformScale(input.startScaleX + sxDelta)
    let nextSy = clampTransformScale(input.startScaleY + syDelta)
    if (input.shiftLock && (east || west || north || south)) {
      const uniform = input.kind === 'n' || input.kind === 's' ? nextSy : nextSx
      nextSx = uniform
      nextSy = uniform
    }
    return {
      scaleX: east || west || input.shiftLock ? nextSx : input.startScaleX,
      scaleY: north || south || input.shiftLock ? nextSy : input.startScaleY,
      shiftDocX: 0,
      shiftDocY: 0,
    }
  }

  const leverX = hx !== 0 && hx !== px ? (hx - px) * (rw / 2) : 0
  const leverY = hy !== 0 && hy !== py ? (hy - py) * (rh / 2) : 0
  const rawMagX = leverX !== 0 ? mag0X + localDx / leverX : mag0X
  const rawMagY = leverY !== 0 ? mag0Y + localDy / leverY : mag0Y

  let effMagX = leverX !== 0 ? clampSignedMagnitude(rawMagX) : mag0X
  let effMagY = leverY !== 0 ? clampSignedMagnitude(rawMagY) : mag0Y
  let activeX = leverX !== 0
  let activeY = leverY !== 0

  if (input.shiftLock && (activeX || activeY)) {
    let uniformMag: number
    if (activeX && activeY) {
      uniformMag =
        Math.abs(rawMagX - mag0X) >= Math.abs(rawMagY - mag0Y) ? effMagX : effMagY
    } else if (activeY) {
      uniformMag = effMagY
    } else {
      uniformMag = effMagX
    }
    effMagX = uniformMag
    effMagY = uniformMag
    activeX = true
    activeY = true
  }

  const nextScaleX = activeX ? clampTransformScale(sign0X * effMagX) : input.startScaleX
  const nextScaleY = activeY ? clampTransformScale(sign0Y * effMagY) : input.startScaleY
  const shiftLocalX = activeX ? px * (rw / 2) * (mag0X - effMagX) : 0
  const shiftLocalY = activeY ? py * (rh / 2) * (mag0Y - effMagY) : 0

  return {
    scaleX: nextScaleX,
    scaleY: nextScaleY,
    shiftDocX: shiftLocalX * cos - shiftLocalY * sin,
    shiftDocY: shiftLocalX * sin + shiftLocalY * cos,
  }
}

export function applySelectionTransformToMaterializedCel(
  baseWorking: WorkingPixelBuffer,
  baseOffCanvas: readonly { readonly x: number; readonly y: number; readonly value: number }[],
  width: number,
  height: number,
  selection: EditorSelection,
  params: SelectionTransformParams,
  palette: Palette,
): {
  working: WorkingPixelBuffer
  offCanvasPixels: { x: number; y: number; value: number }[]
  transformedSelection: EditorSelection
} {
  const outWorking = createWorkingFromImmutable(commitWorkingBuffer(baseWorking))
  const isRgba = outWorking.kind === 'rgba8'
  const offCanvasMap = new Map<string, { x: number; y: number; value: number }>()
  for (const pixel of baseOffCanvas) {
    if (pixel.value !== 0) {
      offCanvasMap.set(`${pixel.x},${pixel.y}`, { x: pixel.x, y: pixel.y, value: pixel.value })
    }
  }

  const { rect } = selection
  const rw = Math.max(1, rect.width)
  const rh = Math.max(1, rect.height)
  const srcVals = new Uint32Array(rw * rh)
  const srcSelected = new Uint8Array(rw * rh)

  const offSelectedSet = new Set<string>()
  if (selection.offCanvasCoords) {
    for (const p of selection.offCanvasCoords) {
      offSelectedSet.add(`${p.x},${p.y}`)
    }
  }

  for (let ry = 0; ry < rh; ry += 1) {
    const sy = rect.y + ry
    for (let rx = 0; rx < rw; rx += 1) {
      const sx = rect.x + rx
      let isSel = false
      let val = 0
      if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
        const off = sy * width + sx
        if (selection.mask[off] === 1) {
          isSel = true
          val = readWorkingPixelValue(outWorking, off)
          if (val !== 0) clearWorkingPixel(outWorking, off, palette)
        }
      } else if (offSelectedSet.has(`${sx},${sy}`)) {
        isSel = true
        const key = `${sx},${sy}`
        const found = offCanvasMap.get(key)
        if (found !== undefined) {
          val = isRgba ? (found.value >>> 0) : (found.value & 0xff)
          offCanvasMap.delete(key)
        }
      }
      if (isSel) {
        srcSelected[ry * rw + rx] = 1
        srcVals[ry * rw + rx] = val
      }
    }
  }

  const nextMask = new Uint8Array(width * height)
  const nextOffCoords: Point[] = []
  let minSelX = Infinity
  let minSelY = Infinity
  let maxSelX = -Infinity
  let maxSelY = -Infinity

  const writeDestPoint = (tx: number, ty: number, val: number): void => {
    if (tx < minSelX) minSelX = tx
    if (ty < minSelY) minSelY = ty
    if (tx > maxSelX) maxSelX = tx
    if (ty > maxSelY) maxSelY = ty
    if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
      nextMask[ty * width + tx] = 1
      if (val !== 0) writeWorkingPixelValue(outWorking, ty * width + tx, val, palette)
    } else {
      nextOffCoords.push({ x: tx, y: ty })
      if (val !== 0) offCanvasMap.set(`${tx},${ty}`, { x: tx, y: ty, value: val })
    }
  }

  const persp = params.perspectiveCorners ?? null
  if (persp !== null) {
    const invH = computeQuadToUnitInverseHomography(persp)
    if (invH !== null) {
      const xs = [persp.tl.x, persp.tr.x, persp.br.x, persp.bl.x]
      const ys = [persp.tl.y, persp.tr.y, persp.br.y, persp.bl.y]
      const minX = Math.floor(Math.min(...xs)) - 1
      const maxX = Math.ceil(Math.max(...xs)) + 1
      const minY = Math.floor(Math.min(...ys)) - 1
      const maxY = Math.ceil(Math.max(...ys)) + 1
      for (let ty = minY; ty <= maxY; ty += 1) {
        for (let tx = minX; tx <= maxX; tx += 1) {
          const px = tx + 0.5
          const py = ty + 0.5
          const w = invH[6]! * px + invH[7]! * py + invH[8]!
          if (Math.abs(w) < 1e-8) continue
          const u = (invH[0]! * px + invH[1]! * py + invH[2]!) / w
          const v = (invH[3]! * px + invH[4]! * py + invH[5]!) / w
          if (u < 0 || v < 0 || u >= 1 || v >= 1) continue
          const rx = Math.min(rw - 1, Math.max(0, Math.floor(u * rw)))
          const ry = Math.min(rh - 1, Math.max(0, Math.floor(v * rh)))
          const cell = ry * rw + rx
          if (srcSelected[cell] !== 1) continue
          writeDestPoint(tx, ty, srcVals[cell] ?? 0)
        }
      }
    }
  } else {
    const cx = rect.x + rw / 2
    const cy = rect.y + rh / 2
    const tcx = cx + params.dx
    const tcy = cy + params.dy
    const rad = (params.rotationDeg * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const sxFactor = Math.abs(params.scaleX) < 0.05 ? (params.scaleX < 0 ? -0.05 : 0.05) : params.scaleX
    const syFactor = Math.abs(params.scaleY) < 0.05 ? (params.scaleY < 0 ? -0.05 : 0.05) : params.scaleY
    const kx = params.skewX
    const ky = params.skewY

    // Forward 2x2: M = R * Shear * Scale
    // Scale: [sx, 0; 0, sy]
    // Shear: [1, kx; ky, 1]
    // Combined Linear:
    const a00 = sxFactor * (cos - sin * ky)
    const a01 = syFactor * (cos * kx - sin)
    const a10 = sxFactor * (sin + cos * ky)
    const a11 = syFactor * (sin * kx + cos)
    const det = a00 * a11 - a01 * a10

    if (Math.abs(det) > 1e-6) {
      const invDet = 1 / det
      const i00 = a11 * invDet
      const i01 = -a01 * invDet
      const i10 = -a10 * invDet
      const i11 = a00 * invDet

      const corners = [
        { x: -rw / 2, y: -rh / 2 },
        { x: rw / 2, y: -rh / 2 },
        { x: rw / 2, y: rh / 2 },
        { x: -rw / 2, y: rh / 2 },
      ].map((c) => ({
        x: tcx + a00 * c.x + a01 * c.y,
        y: tcy + a10 * c.x + a11 * c.y,
      }))
      const minX = Math.floor(Math.min(...corners.map((c) => c.x))) - 1
      const maxX = Math.ceil(Math.max(...corners.map((c) => c.x))) + 1
      const minY = Math.floor(Math.min(...corners.map((c) => c.y))) - 1
      const maxY = Math.ceil(Math.max(...corners.map((c) => c.y))) + 1

      for (let ty = minY; ty <= maxY; ty += 1) {
        for (let tx = minX; tx <= maxX; tx += 1) {
          const ddx = tx + 0.5 - tcx
          const ddy = ty + 0.5 - tcy
          const localX = i00 * ddx + i01 * ddy + rw / 2
          const localY = i10 * ddx + i11 * ddy + rh / 2
          const rx = Math.floor(localX)
          const ry = Math.floor(localY)
          if (rx < 0 || ry < 0 || rx >= rw || ry >= rh) continue
          const cell = ry * rw + rx
          if (srcSelected[cell] !== 1) continue
          writeDestPoint(tx, ty, srcVals[cell] ?? 0)
        }
      }
    }
  }

  const transformedSelection: EditorSelection =
    maxSelX >= minSelX && maxSelY >= minSelY
      ? {
          rect: {
            x: minSelX,
            y: minSelY,
            width: maxSelX - minSelX + 1,
            height: maxSelY - minSelY + 1,
          },
          mask: nextMask,
          docWidth: width,
          docHeight: height,
          ...(nextOffCoords.length > 0 ? { offCanvasCoords: nextOffCoords } : {}),
        }
      : selection

  return {
    working: outWorking,
    offCanvasPixels: Array.from(offCanvasMap.values()),
    transformedSelection,
  }
}

export function applyClipboardTransformToMaterializedCel(
  baseWorking: WorkingPixelBuffer,
  baseOffCanvas: readonly { readonly x: number; readonly y: number; readonly value: number }[],
  width: number,
  height: number,
  clipboard: PixelClipboard,
  destX: number,
  destY: number,
  params: SelectionTransformParams,
  palette: Palette,
): {
  working: WorkingPixelBuffer
  offCanvasPixels: { x: number; y: number; value: number }[]
  transformedSelection: EditorSelection | null
} {
  const isIdentityTransform =
    params.scaleX === 1 &&
    params.scaleY === 1 &&
    params.rotationDeg === 0 &&
    params.skewX === 0 &&
    params.skewY === 0 &&
    (params.perspectiveCorners ?? null) === null
  if (isIdentityTransform) {
    const res = applyClipboardToMaterializedCel(
      baseWorking,
      baseOffCanvas,
      width,
      height,
      clipboard,
      destX + Math.round(params.dx),
      destY + Math.round(params.dy),
      palette,
    )
    return {
      working: res.working,
      offCanvasPixels: res.offCanvasPixels,
      transformedSelection: res.pastedSelection,
    }
  }

  const outWorking = createWorkingFromImmutable(commitWorkingBuffer(baseWorking))
  const offCanvasMap = new Map<string, { x: number; y: number; value: number }>()
  for (const pixel of baseOffCanvas) {
    if (pixel.value !== 0) {
      offCanvasMap.set(`${pixel.x},${pixel.y}`, { x: pixel.x, y: pixel.y, value: pixel.value })
    }
  }

  const emptyClipWorking = createWorkingFromImmutable(
    baseWorking.kind === 'indexed8'
      ? createEmptyPixelBuffer('indexed8', width, height, palette.id)
      : createEmptyPixelBuffer('rgba8', width, height),
  )
  const stamped = applyClipboardToMaterializedCel(
    emptyClipWorking,
    [],
    width,
    height,
    clipboard,
    destX,
    destY,
    palette,
  )
  if (stamped.pastedSelection === null) {
    return {
      working: outWorking,
      offCanvasPixels: Array.from(offCanvasMap.values()),
      transformedSelection: null,
    }
  }

  const warped = applySelectionTransformToMaterializedCel(
    stamped.working,
    stamped.offCanvasPixels,
    width,
    height,
    stamped.pastedSelection,
    params,
    palette,
  )

  const totalCells = width * height
  for (let i = 0; i < totalCells; i += 1) {
    const val = readWorkingPixelValue(warped.working, i)
    if (val !== 0) {
      writeWorkingPixelValue(outWorking, i, val, palette)
    }
  }
  for (const px of warped.offCanvasPixels) {
    if (px.value !== 0) {
      offCanvasMap.set(`${px.x},${px.y}`, { x: px.x, y: px.y, value: px.value })
    }
  }

  return {
    working: outWorking,
    offCanvasPixels: Array.from(offCanvasMap.values()),
    transformedSelection: warped.transformedSelection,
  }
}

/** Evaluates stylus pressure [0..1] through configurable curve presets or custom gamma. */
export type PressureCurvePreset = 'linear' | 'soft' | 'firm' | 'custom'

export function evaluatePressureCurve(
  rawPressure: number,
  curve: PressureCurvePreset = 'linear',
  customGamma = 1,
): number {
  const clamped = Math.max(0.05, Math.min(1, Number.isFinite(rawPressure) ? rawPressure : 1))
  if (curve === 'soft') return Math.pow(clamped, 0.55)
  if (curve === 'firm') return Math.pow(clamped, 1.8)
  if (curve === 'custom') {
    const g = Math.max(0.25, Math.min(4, customGamma))
    return Math.pow(clamped, g)
  }
  return clamped
}

export function stampCustomObject(
  working: WorkingPixelBuffer,
  cx: number,
  cy: number,
  obj: CustomObjectStamp,
  doc: ProjectDocument,
  alphaLock: boolean,
  mask?: Uint8Array | null,
  opacity = 100,
  blendCtx?: StrokeOpacityBlendContext,
): { document: ProjectDocument; changed: boolean } {
  return stampCustomBrush(
    working,
    cx,
    cy,
    obj,
    doc,
    alphaLock,
    false,
    mask,
    opacity,
    blendCtx,
  )
}

/** Suppress unused imports if only used cleanly for helper clarity. */
export { addPaletteColorToDocument, convertIndexed8ToRgba8, EMPTY_INDEX_0, PAPER_INDEX_0 }
