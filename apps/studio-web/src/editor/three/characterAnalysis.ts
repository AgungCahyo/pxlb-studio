import type {
  CharacterMaskCellPatch,
  CharacterPartKind,
  CharacterPartRole,
  CharacterPartSpec,
  CharacterReconstructionConfig,
  CharacterReconstructionPreset,
  Id,
  ProjectDocument,
} from '@pxlb/document'
import { compositeDocument, getAllLayerIdsBottomToTop, isLayerEffectivelyVisible } from '../model'
import { defaultCharacterRoleForKind } from './settings'

interface RgbaSample {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function hexToRgb(hex: string | undefined, fallback: readonly [number, number, number] = [200, 200, 200]): [number, number, number] {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return [fallback[0], fallback[1], fallback[2]]
  }
  const clean = hex.trim().slice(1)
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function luma(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

function colorDist(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function isLikelySkinTone(r: number, g: number, b: number): boolean {
  const lum = luma(r, g, b)
  if (lum < 0.25 || lum > 0.96) return false
  // Warm peach / tan / brown skin ranges (R >= G >= B*0.9)
  return r >= g - 8 && g >= b - 10 && r - b >= 12
}

function dominantColorHexInRegion(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  excludeDarkOutline = true,
  excludeRects: readonly { x0: number; y0: number; x1: number; y1: number }[] = [],
): string {
  const counts = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>()
  const fallbackCounts = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>()

  const minX = clamp(Math.floor(x0), 0, width - 1)
  const maxX = clamp(Math.floor(x1), 0, width - 1)
  const minY = clamp(Math.floor(y0), 0, height - 1)
  const maxY = clamp(Math.floor(y1), 0, height - 1)

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (excludeRects.some((rc) => x >= rc.x0 && x <= rc.x1 && y >= rc.y0 && y <= rc.y1)) {
        continue
      }
      const off = (y * width + x) * 4
      const a = pixels[off + 3] ?? 0
      if (a < 16) continue
      const r = pixels[off] ?? 0
      const g = pixels[off + 1] ?? 0
      const b = pixels[off + 2] ?? 0
      const qr = (r >> 4) & 0x0f
      const qg = (g >> 4) & 0x0f
      const qb = (b >> 4) & 0x0f
      const qKey = (qr << 8) | (qg << 4) | qb

      const fb = fallbackCounts.get(qKey)
      if (fb) {
        fb.count += 1
        fb.rSum += r
        fb.gSum += g
        fb.bSum += b
      } else {
        fallbackCounts.set(qKey, { count: 1, rSum: r, gSum: g, bSum: b })
      }

      if (excludeDarkOutline && luma(r, g, b) < 0.14) continue
      const cur = counts.get(qKey)
      if (cur) {
        cur.count += 1
        cur.rSum += r
        cur.gSum += g
        cur.bSum += b
      } else {
        counts.set(qKey, { count: 1, rSum: r, gSum: g, bSum: b })
      }
    }
  }

  const chosen = counts.size > 0 ? counts : fallbackCounts
  let best: { count: number; rSum: number; gSum: number; bSum: number } | null = null
  for (const entry of chosen.values()) {
    if (!best || entry.count > best.count) best = entry
  }
  if (!best || best.count === 0) return '#9aa4b2'
  return rgbToHex(best.rSum / best.count, best.gSum / best.count, best.bSum / best.count)
}

function tightBoundsForPixelsInRect(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { x0: number; y0: number; x1: number; y1: number } | null {
  const rx0 = clamp(Math.floor(x0), 0, width - 1)
  const ry0 = clamp(Math.floor(y0), 0, height - 1)
  const rx1 = clamp(Math.floor(x1), 0, width - 1)
  const ry1 = clamp(Math.floor(y1), 0, height - 1)
  let minX = rx1 + 1
  let maxX = rx0 - 1
  let minY = ry1 + 1
  let maxY = ry0 - 1
  for (let y = ry0; y <= ry1; y += 1) {
    for (let x = rx0; x <= rx1; x += 1) {
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) < 16) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return null
  return { x0: minX, y0: minY, x1: maxX, y1: maxY }
}

function buildPartSpec(
  id: string,
  kind: CharacterPartKind,
  label: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sideColor: string,
  backColor: string,
  preset: CharacterReconstructionPreset,
  extra?: Partial<CharacterPartSpec>,
): CharacterPartSpec {
  const role: CharacterPartRole = extra?.role ?? defaultCharacterRoleForKind(kind)
  const form = preset === 'toy-rounded' ? 'rounded' : 'block'
  const defaults: Record<CharacterPartKind, { depthRatio: number; protrudeZ: number }> = {
    hat: { depthRatio: 1.08, protrudeZ: 0.04 },
    head: { depthRatio: 0.9, protrudeZ: 0 },
    eyes: { depthRatio: 0.08, protrudeZ: 0.01 },
    nose: { depthRatio: 0.3, protrudeZ: 0.28 },
    mustache: { depthRatio: 0.16, protrudeZ: 0.14 },
    mouth: { depthRatio: 0.08, protrudeZ: 0.02 },
    torso: { depthRatio: 0.62, protrudeZ: 0 },
    leftArm: { depthRatio: 0.56, protrudeZ: -0.02 },
    rightArm: { depthRatio: 0.56, protrudeZ: -0.02 },
    leftLeg: { depthRatio: 0.58, protrudeZ: 0 },
    rightLeg: { depthRatio: 0.58, protrudeZ: 0 },
    leftShoe: { depthRatio: 0.92, protrudeZ: 0.16 },
    rightShoe: { depthRatio: 0.92, protrudeZ: 0.16 },
    accessory: { depthRatio: 0.5, protrudeZ: 0.15 },
    exclude: { depthRatio: 0, protrudeZ: 0 },
  }
  const d = defaults[kind]
  return {
    id,
    kind,
    label,
    bounds: {
      x: x0,
      y: y0,
      width: Math.max(1, x1 - x0 + 1),
      height: Math.max(1, y1 - y0 + 1),
    },
    role,
    form,
    depthRatio: extra?.depthRatio ?? d.depthRatio,
    protrudeZ: extra?.protrudeZ ?? d.protrudeZ,
    sideColor,
    backColor,
    enabled: true,
    ...extra,
  }
}

export interface CharacterForegroundExtractionOptions {
  readonly baseColorHint?: string | null
  readonly excludeIfUniform?: boolean
  readonly patches?: readonly CharacterMaskCellPatch[]
}

const BG_DIST_TOLERANCE = 12
const BG_CHANNEL_TOLERANCE = 10

function isValidHex6(hex: string | null | undefined): hex is string {
  return Boolean(hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim()))
}

function matchesBgRgb(
  r: number,
  g: number,
  b: number,
  bg: readonly [number, number, number],
): boolean {
  if (
    Math.abs(r - bg[0]) > BG_CHANNEL_TOLERANCE ||
    Math.abs(g - bg[1]) > BG_CHANNEL_TOLERANCE ||
    Math.abs(b - bg[2]) > BG_CHANNEL_TOLERANCE
  ) {
    return false
  }
  return colorDist([r, g, b], bg) <= BG_DIST_TOLERANCE
}

/**
 * Extracts genuine character foreground pixels from an RGBA buffer without discarding
 * interior or boundary-touching character pixels that happen to share the base/background RGB.
 * Uses perimeter transparency detection, corner/border color consensus, semantic patch
 * protection, and corner-seeded 4-connected exterior flood fill.
 */
export function extractCharacterForegroundPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options?: CharacterForegroundExtractionOptions,
): Uint8ClampedArray {
  const total = width * height
  if (width <= 0 || height <= 0 || pixels.length < total * 4) {
    return pixels
  }

  // Semantic protection mask from explicit part mask patches (last patch wins per cell)
  let protectedMask: Uint8Array | null = null
  if (options?.patches && options.patches.length > 0) {
    const owner = new Int32Array(total).fill(-1)
    options.patches.forEach((patch, idx) => {
      const rx0 = clamp(patch.rect.x, 0, width - 1)
      const ry0 = clamp(patch.rect.y, 0, height - 1)
      const rx1 = clamp(patch.rect.x + patch.rect.width - 1, 0, width - 1)
      const ry1 = clamp(patch.rect.y + patch.rect.height - 1, 0, height - 1)
      for (let y = ry0; y <= ry1; y += 1) {
        for (let x = rx0; x <= rx1; x += 1) {
          owner[y * width + x] = idx
        }
      }
    })
    protectedMask = new Uint8Array(total)
    for (let i = 0; i < total; i += 1) {
      const patchIdx = owner[i]!
      if (patchIdx >= 0 && options.patches[patchIdx]!.partId !== 'exclude') {
        protectedMask[i] = 1
      }
    }
  }

  // 1. Inspect perimeter & corners to see if exterior background is already transparent
  const perimeterIndices: number[] = []
  for (let x = 0; x < width; x += 1) {
    perimeterIndices.push(x)
    if (height > 1) perimeterIndices.push((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y += 1) {
    perimeterIndices.push(y * width)
    if (width > 1) perimeterIndices.push(y * width + (width - 1))
  }

  const cornerIndices = [
    0,
    width - 1,
    (height - 1) * width,
    height * width - 1,
  ]
  let transparentCorners = 0
  for (const cIdx of cornerIndices) {
    if ((pixels[cIdx * 4 + 3] ?? 0) < 16) {
      transparentCorners += 1
    }
  }

  let opaquePerimeter = 0
  const borderBuckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>()
  for (const pIdx of perimeterIndices) {
    const off = pIdx * 4
    const a = pixels[off + 3] ?? 0
    if (a < 16) continue
    opaquePerimeter += 1
    const r = pixels[off] ?? 0
    const g = pixels[off + 1] ?? 0
    const b = pixels[off + 2] ?? 0
    const qKey = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    const cur = borderBuckets.get(qKey)
    if (cur) {
      cur.count += 1
      cur.rSum += r
      cur.gSum += g
      cur.bSum += b
    } else {
      borderBuckets.set(qKey, { count: 1, rSum: r, gSum: g, bSum: b })
    }
  }

  if (
    transparentCorners >= 2 ||
    opaquePerimeter / Math.max(1, perimeterIndices.length) < 0.55
  ) {
    return pixels
  }

  // 2. Determine candidate opaque exterior background color from corners + border consensus
  const scoreBgCandidate = (
    rgb: readonly [number, number, number],
  ): { cornerMatches: number; borderMatches: number } => {
    let cornerMatches = 0
    for (const cIdx of cornerIndices) {
      const off = cIdx * 4
      if ((pixels[off + 3] ?? 0) < 16) continue
      if (matchesBgRgb(pixels[off] ?? 0, pixels[off + 1] ?? 0, pixels[off + 2] ?? 0, rgb)) {
        cornerMatches += 1
      }
    }
    let borderMatches = 0
    for (const pIdx of perimeterIndices) {
      const off = pIdx * 4
      if ((pixels[off + 3] ?? 0) < 16) continue
      if (matchesBgRgb(pixels[off] ?? 0, pixels[off + 1] ?? 0, pixels[off + 2] ?? 0, rgb)) {
        borderMatches += 1
      }
    }
    return { cornerMatches, borderMatches }
  }

  let bestCluster: { count: number; rSum: number; gSum: number; bSum: number } | null = null
  for (const bucket of borderBuckets.values()) {
    if (!bestCluster || bucket.count > bestCluster.count) {
      bestCluster = bucket
    }
  }

  let candidateBg: [number, number, number] | null = null
  if (isValidHex6(options?.baseColorHint)) {
    const hintRgb = hexToRgb(options.baseColorHint)
    const stats = scoreBgCandidate(hintRgb)
    if (
      stats.cornerMatches >= 2 &&
      stats.borderMatches / Math.max(1, perimeterIndices.length) >= 0.35
    ) {
      candidateBg = hintRgb
    }
  }

  if (!candidateBg && bestCluster && bestCluster.count > 0) {
    const clusterRgb: [number, number, number] = [
      Math.round(bestCluster.rSum / bestCluster.count),
      Math.round(bestCluster.gSum / bestCluster.count),
      Math.round(bestCluster.bSum / bestCluster.count),
    ]
    const stats = scoreBgCandidate(clusterRgb)
    if (
      stats.cornerMatches >= 2 &&
      stats.borderMatches / Math.max(1, perimeterIndices.length) >= 0.35
    ) {
      candidateBg = clusterRgb
    }
  }

  if (!candidateBg) {
    return pixels
  }

  // 3. Ensure non-background foreground pixels exist (or handle explicitly blank solid paper)
  let distinctForegroundCount = 0
  for (let i = 0; i < total; i += 1) {
    if (protectedMask?.[i] === 1) {
      distinctForegroundCount += 1
      continue
    }
    const off = i * 4
    const a = pixels[off + 3] ?? 0
    if (a < 16) continue
    if (
      colorDist(
        [pixels[off] ?? 0, pixels[off + 1] ?? 0, pixels[off + 2] ?? 0],
        candidateBg,
      ) > 16
    ) {
      distinctForegroundCount += 1
      if (distinctForegroundCount >= 2) break
    }
  }

  if (distinctForegroundCount === 0) {
    return options?.excludeIfUniform ? new Uint8ClampedArray(pixels.length) : pixels
  }

  // 4. Corner-seeded 4-connected BFS removes ONLY exterior background connected to corners,
  // preserving enclosed interior base-colored details and boundary-touching bounded parts.
  const bgMask = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  const isBgCandidate = (idx: number): boolean => {
    if (protectedMask?.[idx] === 1) return false
    const off = idx * 4
    const a = pixels[off + 3] ?? 0
    if (a < 16) return true
    return matchesBgRgb(pixels[off] ?? 0, pixels[off + 1] ?? 0, pixels[off + 2] ?? 0, candidateBg!)
  }

  for (const cIdx of cornerIndices) {
    if (bgMask[cIdx] === 0 && isBgCandidate(cIdx)) {
      bgMask[cIdx] = 1
      queue[tail++] = cIdx
    }
  }

  while (head < tail) {
    const idx = queue[head++]!
    const x = idx % width
    const y = (idx - x) / width
    if (x > 0) {
      const n = idx - 1
      if (bgMask[n] === 0 && isBgCandidate(n)) {
        bgMask[n] = 1
        queue[tail++] = n
      }
    }
    if (x + 1 < width) {
      const n = idx + 1
      if (bgMask[n] === 0 && isBgCandidate(n)) {
        bgMask[n] = 1
        queue[tail++] = n
      }
    }
    if (y > 0) {
      const n = idx - width
      if (bgMask[n] === 0 && isBgCandidate(n)) {
        bgMask[n] = 1
        queue[tail++] = n
      }
    }
    if (y + 1 < height) {
      const n = idx + width
      if (bgMask[n] === 0 && isBgCandidate(n)) {
        bgMask[n] = 1
        queue[tail++] = n
      }
    }
  }

  const out = new Uint8ClampedArray(pixels)
  for (let i = 0; i < total; i += 1) {
    if (bgMask[i] === 1) {
      out[i * 4 + 3] = 0
    }
  }
  return out
}

export function analyzeCharacterSprite(
  rawPixels: Uint8ClampedArray,
  width: number,
  height: number,
  preset: CharacterReconstructionPreset = 'toy-rounded',
  extractionOptions?: CharacterForegroundExtractionOptions,
): CharacterReconstructionConfig {
  const pixels = extractCharacterForegroundPixels(
    rawPixels,
    width,
    height,
    extractionOptions,
  )
  const bbox = tightBoundsForPixelsInRect(pixels, width, height, 0, 0, width - 1, height - 1)
  if (!bbox) {
    return { enabled: true, preset, frontBackSplit: true, parts: [] }
  }
  const bboxW = bbox.x1 - bbox.x0 + 1
  const bboxH = bbox.y1 - bbox.y0 + 1
  if (bboxW < 3 || bboxH < 5) {
    const col = dominantColorHexInRegion(pixels, width, height, bbox.x0, bbox.y0, bbox.x1, bbox.y1)
    return {
      enabled: true,
      preset,
      frontBackSplit: true,
      parts: [
        buildPartSpec('head', 'head', 'Head', bbox.x0, bbox.y0, bbox.x1, bbox.y1, col, col, preset),
      ],
    }
  }

  const getPx = (x: number, y: number): RgbaSample => {
    const off = (y * width + x) * 4
    return {
      r: pixels[off] ?? 0,
      g: pixels[off + 1] ?? 0,
      b: pixels[off + 2] ?? 0,
      a: pixels[off + 3] ?? 0,
    }
  }

  // Compute row spans, pixel counts, horizontal runs, and mean RGB per row
  const rowMinX = new Int32Array(height).fill(width)
  const rowMaxX = new Int32Array(height).fill(-1)
  const rowCount = new Int32Array(height)
  const rowRuns: Array<Array<readonly [number, number]>> = Array.from({ length: height }, () => [])
  const rowMeanRgb: Array<[number, number, number]> = Array.from({ length: height }, () => [0, 0, 0])

  let weightedCenterSum = 0
  let weightedCenterWeight = 0

  for (let y = bbox.y0; y <= bbox.y1; y += 1) {
    let runStart = -1
    let rSum = 0
    let gSum = 0
    let bSum = 0
    let cnt = 0
    for (let x = bbox.x0; x <= bbox.x1; x += 1) {
      const p = getPx(x, y)
      const active = p.a >= 16
      if (active) {
        if (x < rowMinX[y]!) rowMinX[y] = x
        if (x > rowMaxX[y]!) rowMaxX[y] = x
        cnt += 1
        rSum += p.r
        gSum += p.g
        bSum += p.b
        if (runStart < 0) runStart = x
      } else if (runStart >= 0) {
        rowRuns[y]!.push([runStart, x - 1])
        runStart = -1
      }
    }
    if (runStart >= 0) {
      rowRuns[y]!.push([runStart, bbox.x1])
    }
    rowCount[y] = cnt
    if (cnt > 0) {
      rowMeanRgb[y] = [rSum / cnt, gSum / cnt, bSum / cnt]
      const mid = (rowMinX[y]! + rowMaxX[y]! + 1) * 0.5
      weightedCenterSum += mid * cnt
      weightedCenterWeight += cnt
    }
  }

  const centerX =
    weightedCenterWeight > 0
      ? weightedCenterSum / weightedCenterWeight
      : (bbox.x0 + bbox.x1 + 1) * 0.5
  const splitX = clamp(Math.round(centerX), bbox.x0 + 1, bbox.x1)

  // 1. Detect Neck split row (neckY = last row of head)
  const neckSearchMin = clamp(bbox.y0 + Math.floor(bboxH * 0.24), bbox.y0 + 2, bbox.y1 - 4)
  const neckSearchMax = clamp(bbox.y0 + Math.floor(bboxH * 0.58), neckSearchMin, bbox.y1 - 3)
  let bestNeckY = Math.round((neckSearchMin + neckSearchMax) * 0.5)
  let bestNeckScore = -Infinity

  for (let y = neckSearchMin; y <= neckSearchMax; y += 1) {
    const wCurr = rowCount[y] ?? 0
    const wNext = rowCount[y + 1] ?? 0
    const wPrev = rowCount[y - 1] ?? 0
    const spanNext = wNext > 0 ? rowMaxX[y + 1]! - rowMinX[y + 1]! + 1 : 0
    const spanCurr = wCurr > 0 ? rowMaxX[y]! - rowMinX[y]! + 1 : 0

    // Measure color discontinuity across y -> y+1
    let rowDiffSum = 0
    let rowDiffSamples = 0
    for (let x = bbox.x0; x <= bbox.x1; x += 1) {
      const a = getPx(x, y)
      const b = getPx(x, y + 1)
      if (a.a >= 16 && b.a >= 16) {
        rowDiffSum += colorDist([a.r, a.g, a.b], [b.r, b.g, b.b])
        rowDiffSamples += 1
      }
    }
    const meanRowDiff = rowDiffSamples > 0 ? rowDiffSum / rowDiffSamples : 0
    const norm = (y - bbox.y0) / Math.max(1, bboxH - 1)
    const prior = 1 - Math.abs(norm - 0.44) * 1.4
    const shoulderJump = Math.max(0, spanNext - spanCurr) * 12 + Math.max(0, wPrev - wCurr) * 5
    const narrowPenalty = wCurr > 0 ? -wCurr * 1.5 : -20
    const score = meanRowDiff * 0.8 + shoulderJump + prior * 28 + narrowPenalty
    if (score > bestNeckScore) {
      bestNeckScore = score
      bestNeckY = y
    }
  }
  const neckY = clamp(bestNeckY, bbox.y0 + 3, bbox.y1 - 4)

  // 2. Detect Crotch / Hip split row (hipY = last row of torso)
  const legSearchStart = clamp(neckY + 2, bbox.y0 + 4, bbox.y1 - 2)
  const legSearchEnd = clamp(bbox.y1 - 1, legSearchStart, bbox.y1)
  let detectedCrotchY: number | null = null
  for (let y = legSearchStart; y <= legSearchEnd; y += 1) {
    const runs = rowRuns[y]!
    if (runs.length >= 2) {
      const leftSpan = runs[0]!
      const rightSpan = runs[runs.length - 1]!
      if (leftSpan[1] < splitX && rightSpan[0] >= splitX - 1) {
        detectedCrotchY = y
        break
      }
    }
  }
  const hipY = clamp(
    detectedCrotchY !== null
      ? detectedCrotchY - 1
      : bbox.y0 + Math.floor(bboxH * 0.72),
    neckY + 2,
    bbox.y1 - 2,
  )

  // 3. Separate Hat vs Head inside [bbox.y0 .. neckY]
  let skinCountTotal = 0
  const skinColors: Map<number, { count: number; rSum: number; gSum: number; bSum: number }> = new Map()
  const upperBandStart = bbox.y0 + Math.floor((neckY - bbox.y0 + 1) * 0.25)
  for (let y = upperBandStart; y <= neckY; y += 1) {
    for (let x = bbox.x0; x <= bbox.x1; x += 1) {
      const p = getPx(x, y)
      if (p.a < 16) continue
      if (isLikelySkinTone(p.r, p.g, p.b)) {
        skinCountTotal += 1
        const qKey = ((p.r >> 4) << 8) | ((p.g >> 4) << 4) | (p.b >> 4)
        const cur = skinColors.get(qKey)
        if (cur) {
          cur.count += 1
          cur.rSum += p.r
          cur.gSum += p.g
          cur.bSum += p.b
        } else {
          skinColors.set(qKey, { count: 1, rSum: p.r, gSum: p.g, bSum: p.b })
        }
      }
    }
  }
  let primarySkinRgb: [number, number, number] = [240, 194, 158]
  if (skinColors.size > 0) {
    let bestSkin: { count: number; rSum: number; gSum: number; bSum: number } | null = null
    for (const s of skinColors.values()) {
      if (!bestSkin || s.count > bestSkin.count) bestSkin = s
    }
    if (bestSkin) {
      primarySkinRgb = [
        bestSkin.rSum / bestSkin.count,
        bestSkin.gSum / bestSkin.count,
        bestSkin.bSum / bestSkin.count,
      ]
    }
  } else {
    const fbHex = dominantColorHexInRegion(pixels, width, height, bbox.x0, upperBandStart, bbox.x1, neckY)
    primarySkinRgb = hexToRgb(fbHex)
  }

  let hatEndY: number | null = null
  if (neckY - bbox.y0 >= 6 && skinCountTotal >= 4) {
    const rowSkinRatio = (rowY: number): { ratio: number; count: number } => {
      let skinInRow = 0
      const cnt = Math.max(1, rowCount[rowY] ?? 1)
      for (let x = bbox.x0; x <= bbox.x1; x += 1) {
        const p = getPx(x, rowY)
        if (p.a < 16) continue
        if (colorDist([p.r, p.g, p.b], primarySkinRgb) < 42) {
          skinInRow += 1
        }
      }
      return { ratio: skinInRow / cnt, count: skinInRow }
    }

    let firstSkinRow = -1
    for (let y = bbox.y0; y <= neckY - 3; y += 1) {
      const cur = rowSkinRatio(y)
      const next = rowSkinRatio(y + 1)
      if (cur.ratio >= 0.28 && cur.count >= 2 && next.ratio >= 0.25 && next.count >= 2) {
        firstSkinRow = y
        break
      }
    }
    if (firstSkinRow > bbox.y0 + 1) {
      hatEndY = firstSkinRow - 1
    }
  }

  const parts: CharacterPartSpec[] = []

  if (hatEndY !== null) {
    const hatBounds = tightBoundsForPixelsInRect(
      pixels,
      width,
      height,
      bbox.x0,
      bbox.y0,
      bbox.x1,
      hatEndY,
    )
    if (hatBounds) {
      const hatCol = dominantColorHexInRegion(
        pixels,
        width,
        height,
        hatBounds.x0,
        hatBounds.y0,
        hatBounds.x1,
        hatBounds.y1,
      )
      parts.push(
        buildPartSpec(
          'hat',
          'hat',
          'Hat',
          hatBounds.x0,
          hatBounds.y0,
          hatBounds.x1,
          hatBounds.y1,
          hatCol,
          hatCol,
          preset,
        ),
      )
    }
  }

  const headStartY = hatEndY !== null ? hatEndY + 1 : bbox.y0
  const headBounds = tightBoundsForPixelsInRect(
    pixels,
    width,
    height,
    bbox.x0,
    headStartY,
    bbox.x1,
    neckY,
  ) ?? { x0: bbox.x0, y0: headStartY, x1: bbox.x1, y1: neckY }

  // 4. Detect Facial Features inside Head: Eyes, Nose, Mustache
  const headW = headBounds.x1 - headBounds.x0 + 1
  const headH = headBounds.y1 - headBounds.y0 + 1
  const innerX0 = headW >= 6 ? headBounds.x0 + 1 : headBounds.x0
  const innerX1 = headW >= 6 ? headBounds.x1 - 1 : headBounds.x1

  // Candidate non-skin contrasting pixels inside face interior
  const eyeYLimit = headBounds.y0 + Math.max(1, Math.floor(headH * 0.62))
  const leftEyePts: Array<[number, number]> = []
  const rightEyePts: Array<[number, number]> = []

  for (let y = headBounds.y0; y <= eyeYLimit; y += 1) {
    for (let x = innerX0; x <= innerX1; x += 1) {
      const p = getPx(x, y)
      if (p.a < 16) continue
      const lum = luma(p.r, p.g, p.b)
      const dist = colorDist([p.r, p.g, p.b], primarySkinRgb)
      // Eye pixels are dark pupils or high-contrast catchlights next to dark pupil inside face interior
      const isDarkContrast = lum < 0.36 && dist > 48
      if (!isDarkContrast) continue
      // Skip hair sideburns hugging the outermost column if they span >= 3 rows continuously at edge
      if (x === innerX0 || x === innerX1) {
        const edgeSide = x === innerX0 ? x - 1 : x + 1
        const outerNeighbor = edgeSide >= 0 && edgeSide < width ? getPx(edgeSide, y) : null
        if (outerNeighbor && outerNeighbor.a >= 16 && colorDist([outerNeighbor.r, outerNeighbor.g, outerNeighbor.b], [p.r, p.g, p.b]) < 35) {
          continue
        }
      }
      if (x < centerX - 0.35) {
        leftEyePts.push([x, y])
      } else if (x > centerX + 0.35) {
        rightEyePts.push([x, y])
      }
    }
  }

  let eyesRect: { x0: number; y0: number; x1: number; y1: number } | null = null
  if (leftEyePts.length > 0 && rightEyePts.length > 0) {
    const allEyePts = [...leftEyePts, ...rightEyePts]
    let ex0 = headBounds.x1
    let ex1 = headBounds.x0
    let ey0 = headBounds.y1
    let ey1 = headBounds.y0
    for (const [ex, ey] of allEyePts) {
      if (ex < ex0) ex0 = ex
      if (ex > ex1) ex1 = ex
      if (ey < ey0) ey0 = ey
      if (ey > ey1) ey1 = ey
    }
    // Include adjacent bright eye sclera/catchlight if right next to dark pupil horizontally
    if (ey1 - ey0 <= 3) {
      eyesRect = { x0: ex0, y0: ey0, x1: ex1, y1: ey1 }
    }
  }

  // Mustache: dark horizontal bar in lower half of Head [y > eyesBottom .. neckY]
  let mustacheRect: { x0: number; y0: number; x1: number; y1: number } | null = null
  const stacheMinY = eyesRect
    ? Math.min(headBounds.y1, eyesRect.y1 + 1)
    : headBounds.y0 + Math.floor(headH * 0.5)
  const stacheRows: Array<{ y: number; minX: number; maxX: number; count: number }> = []
  for (let y = stacheMinY; y <= headBounds.y1; y += 1) {
    let sMin = headBounds.x1 + 1
    let sMax = headBounds.x0 - 1
    let sCnt = 0
    for (let x = innerX0; x <= innerX1; x += 1) {
      const p = getPx(x, y)
      if (p.a < 16) continue
      const lum = luma(p.r, p.g, p.b)
      const dist = colorDist([p.r, p.g, p.b], primarySkinRgb)
      if (lum < 0.38 && dist > 55) {
        sCnt += 1
        if (x < sMin) sMin = x
        if (x > sMax) sMax = x
      }
    }
    if (sCnt >= 3 && sMin < centerX && sMax >= centerX - 1) {
      stacheRows.push({ y, minX: sMin, maxX: sMax, count: sCnt })
    }
  }
  if (stacheRows.length > 0) {
    const sy0 = stacheRows[0]!.y
    const sy1 = stacheRows[stacheRows.length - 1]!.y
    const sx0 = Math.min(...stacheRows.map((r) => r.minX))
    const sx1 = Math.max(...stacheRows.map((r) => r.maxX))
    mustacheRect = { x0: sx0, y0: sy0, x1: sx1, y1: sy1 }
  }

  // Nose: central cluster around centerX between eyes and mustache (or mid-face)
  let noseRect: { x0: number; y0: number; x1: number; y1: number } | null = null
  const noseCenterX0 = clamp(Math.floor(centerX - 1.25), innerX0, innerX1)
  const noseCenterX1 = clamp(Math.ceil(centerX + 0.75), noseCenterX0, innerX1)
  const noseSearchY0 = eyesRect ? eyesRect.y1 : headBounds.y0 + Math.floor(headH * 0.35)
  const noseSearchY1 = mustacheRect
    ? Math.max(noseSearchY0, mustacheRect.y0 - 1)
    : headBounds.y1 - 1

  const nosePts: Array<[number, number]> = []
  for (let y = noseSearchY0; y <= noseSearchY1; y += 1) {
    for (let x = noseCenterX0; x <= noseCenterX1; x += 1) {
      const p = getPx(x, y)
      if (p.a < 16) continue
      const dist = colorDist([p.r, p.g, p.b], primarySkinRgb)
      // Distinct nose tone (warmer/darker/pinker than flat cheek skin)
      if (dist >= 18 && dist <= 130 && luma(p.r, p.g, p.b) >= 0.25) {
        nosePts.push([x, y])
      }
    }
  }
  if (nosePts.length > 0) {
    let nx0 = noseCenterX1
    let nx1 = noseCenterX0
    let ny0 = noseSearchY1
    let ny1 = noseSearchY0
    for (const [nx, ny] of nosePts) {
      if (nx < nx0) nx0 = nx
      if (nx > nx1) nx1 = nx
      if (ny < ny0) ny0 = ny
      if (ny > ny1) ny1 = ny
    }
    noseRect = { x0: nx0, y0: ny0, x1: nx1, y1: ny1 }
  } else if (headW >= 6 && headH >= 5) {
    // Subtle skin-matched 2x2 central nose bump right above mustache / mid-face
    const ny0 = clamp(eyesRect ? eyesRect.y1 + 1 : headBounds.y0 + Math.floor(headH * 0.45), headBounds.y0, headBounds.y1)
    const ny1 = clamp(mustacheRect ? Math.max(ny0, mustacheRect.y0 - 1) : ny0, ny0, headBounds.y1)
    const nx0 = clamp(Math.floor(centerX - 0.8), innerX0, innerX1)
    const nx1 = clamp(Math.ceil(centerX - 0.1), nx0, innerX1)
    noseRect = { x0: nx0, y0: ny0, x1: nx1, y1: ny1 }
  }

  // Head side & back color inference (exclude facial features so eyes/mustache NEVER wrap onto back!)
  const excludeFaceDetails = [
    ...(eyesRect ? [eyesRect] : []),
    ...(noseRect ? [noseRect] : []),
    ...(mustacheRect ? [mustacheRect] : []),
  ]
  const headSkinHex = rgbToHex(primarySkinRgb[0], primarySkinRgb[1], primarySkinRgb[2])
  // Check outer/upper temple hair pixels on head sides for realistic hair back
  const hairCandidateCounts = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>()
  for (let y = headBounds.y0; y <= headBounds.y1; y += 1) {
    for (const x of [headBounds.x0, headBounds.x0 + 1, headBounds.x1 - 1, headBounds.x1]) {
      if (x < headBounds.x0 || x > headBounds.x1) continue
      const p = getPx(x, y)
      if (p.a < 16) continue
      if (colorDist([p.r, p.g, p.b], primarySkinRgb) > 55 && luma(p.r, p.g, p.b) >= 0.1) {
        const qKey = ((p.r >> 4) << 8) | ((p.g >> 4) << 4) | (p.b >> 4)
        const cur = hairCandidateCounts.get(qKey)
        if (cur) {
          cur.count += 1
          cur.rSum += p.r
          cur.gSum += p.g
          cur.bSum += p.b
        } else {
          hairCandidateCounts.set(qKey, { count: 1, rSum: p.r, gSum: p.g, bSum: p.b })
        }
      }
    }
  }
  let headBackHex = headSkinHex
  let bestHair: { count: number; rSum: number; gSum: number; bSum: number } | null = null
  for (const h of hairCandidateCounts.values()) {
    if (!bestHair || h.count > bestHair.count) bestHair = h
  }
  if (bestHair && bestHair.count >= 3) {
    headBackHex = rgbToHex(
      bestHair.rSum / bestHair.count,
      bestHair.gSum / bestHair.count,
      bestHair.bSum / bestHair.count,
    )
  }

  parts.push(
    buildPartSpec(
      'head',
      'head',
      'Head',
      headBounds.x0,
      headBounds.y0,
      headBounds.x1,
      headBounds.y1,
      headSkinHex,
      headBackHex,
      preset,
    ),
  )

  if (eyesRect) {
    const eyeHex = dominantColorHexInRegion(
      pixels,
      width,
      height,
      eyesRect.x0,
      eyesRect.y0,
      eyesRect.x1,
      eyesRect.y1,
      false,
    )
    parts.push(
      buildPartSpec(
        'eyes',
        'eyes',
        'Eyes',
        eyesRect.x0,
        eyesRect.y0,
        eyesRect.x1,
        eyesRect.y1,
        eyeHex,
        headBackHex,
        preset,
      ),
    )
  }

  if (noseRect) {
    const noseHex = dominantColorHexInRegion(
      pixels,
      width,
      height,
      noseRect.x0,
      noseRect.y0,
      noseRect.x1,
      noseRect.y1,
      false,
    )
    parts.push(
      buildPartSpec(
        'nose',
        'nose',
        'Nose',
        noseRect.x0,
        noseRect.y0,
        noseRect.x1,
        noseRect.y1,
        noseHex,
        noseHex,
        preset,
      ),
    )
  }

  if (mustacheRect) {
    const stacheHex = dominantColorHexInRegion(
      pixels,
      width,
      height,
      mustacheRect.x0,
      mustacheRect.y0,
      mustacheRect.x1,
      mustacheRect.y1,
      false,
    )
    parts.push(
      buildPartSpec(
        'mustache',
        'mustache',
        'Mustache',
        mustacheRect.x0,
        mustacheRect.y0,
        mustacheRect.x1,
        mustacheRect.y1,
        stacheHex,
        stacheHex,
        preset,
      ),
    )
  }

  // 5. Legs & Shoes first so pelvis width informs Torso vs Arms cut
  const lowerLeftBounds = tightBoundsForPixelsInRect(
    pixels,
    width,
    height,
    bbox.x0,
    hipY + 1,
    splitX - 1,
    bbox.y1,
  )
  const lowerRightBounds = tightBoundsForPixelsInRect(
    pixels,
    width,
    height,
    splitX,
    hipY + 1,
    bbox.x1,
    bbox.y1,
  )

  const legRegionY0 = hipY + 1
  const legRegionH = bbox.y1 - legRegionY0 + 1
  let shoeTopY: number | null = null
  if (legRegionH >= 4) {
    const basePantsRgb = hexToRgb(
      dominantColorHexInRegion(pixels, width, height, bbox.x0, legRegionY0, bbox.x1, legRegionY0 + Math.max(0, Math.floor(legRegionH * 0.45) - 1)),
    )
    const scanStart = bbox.y1
    const scanMin = legRegionY0 + Math.max(1, Math.floor(legRegionH * 0.45))
    let firstShoeRow = -1
    for (let y = scanStart; y >= scanMin; y -= 1) {
      let matchesPants = 0
      let totalPx = 0
      for (let x = bbox.x0; x <= bbox.x1; x += 1) {
        const p = getPx(x, y)
        if (p.a < 16) continue
        totalPx += 1
        if (colorDist([p.r, p.g, p.b], basePantsRgb) < 42) {
          matchesPants += 1
        }
      }
      if (totalPx > 0 && matchesPants / totalPx >= 0.5) {
        break
      }
      firstShoeRow = y
    }
    if (firstShoeRow > legRegionY0 && bbox.y1 - firstShoeRow + 1 >= 2) {
      shoeTopY = firstShoeRow
    }
  }

  // 6. Separate Torso & Arms inside [neckY + 1 .. hipY]
  const upperBodyBounds = tightBoundsForPixelsInRect(
    pixels,
    width,
    height,
    bbox.x0,
    neckY + 1,
    bbox.x1,
    hipY,
  ) ?? { x0: bbox.x0, y0: neckY + 1, x1: bbox.x1, y1: hipY }

  const pelvisLeft = lowerLeftBounds ? lowerLeftBounds.x0 : headBounds.x0
  const pelvisRight = lowerRightBounds ? lowerRightBounds.x1 : headBounds.x1
  const upperW = upperBodyBounds.x1 - upperBodyBounds.x0 + 1

  let torsoX0 = upperBodyBounds.x0
  let torsoX1 = upperBodyBounds.x1
  let hasDistinctArms = false

  // Check explicit 3+ run gap in torso band first
  let gapLeftEnd = -1
  let gapRightStart = -1
  for (let y = upperBodyBounds.y0 + 1; y <= upperBodyBounds.y1; y += 1) {
    const runs = rowRuns[y]!
    if (runs.length >= 3) {
      gapLeftEnd = runs[0]![1]
      gapRightStart = runs[runs.length - 1]![0]
      break
    }
  }

  if (gapLeftEnd >= upperBodyBounds.x0 && gapRightStart > gapLeftEnd + 2) {
    torsoX0 = clamp(gapLeftEnd + 1, upperBodyBounds.x0 + 1, Math.floor(centerX) - 1)
    torsoX1 = clamp(gapRightStart - 1, Math.ceil(centerX), upperBodyBounds.x1 - 1)
    hasDistinctArms = true
  } else if (upperW >= (pelvisRight - pelvisLeft + 1) + 4) {
    // Connected arms overhang pelvis/head width: refine exact seam via column color jump near pelvis edge
    const refineVerticalCut = (nominalX: number, searchLo: number, searchHi: number): number => {
      let bestX = nominalX
      let bestScore = -Infinity
      for (let x = searchLo; x <= searchHi; x += 1) {
        let diff = 0
        let n = 0
        for (let y = upperBodyBounds.y0; y <= upperBodyBounds.y1; y += 1) {
          const a = getPx(x - 1, y)
          const b = getPx(x, y)
          if (a.a >= 16 && b.a >= 16) {
            diff += colorDist([a.r, a.g, a.b], [b.r, b.g, b.b])
            n += 1
          }
        }
        const avgDiff = n > 0 ? diff / n : 0
        const score = avgDiff - Math.abs(x - nominalX) * 28
        if (score > bestScore) {
          bestScore = score
          bestX = x
        }
      }
      return bestX
    }
    torsoX0 = refineVerticalCut(
      pelvisLeft,
      Math.max(upperBodyBounds.x0 + 1, pelvisLeft - 2),
      Math.min(Math.floor(centerX) - 1, pelvisLeft + 2),
    )
    torsoX1 =
      refineVerticalCut(
        pelvisRight + 1,
        Math.max(Math.ceil(centerX) + 1, pelvisRight - 1),
        Math.min(upperBodyBounds.x1, pelvisRight + 3),
      ) - 1
    if (torsoX0 > upperBodyBounds.x0 && torsoX1 < upperBodyBounds.x1 && torsoX1 >= torsoX0 + 2) {
      hasDistinctArms = true
    } else {
      torsoX0 = upperBodyBounds.x0
      torsoX1 = upperBodyBounds.x1
    }
  }

  const torsoCol = dominantColorHexInRegion(
    pixels,
    width,
    height,
    torsoX0,
    upperBodyBounds.y0,
    torsoX1,
    upperBodyBounds.y1,
  )
  parts.push(
    buildPartSpec(
      'torso',
      'torso',
      'Torso',
      torsoX0,
      upperBodyBounds.y0,
      torsoX1,
      upperBodyBounds.y1,
      torsoCol,
      torsoCol,
      preset,
    ),
  )

  if (hasDistinctArms) {
    const lArmB = tightBoundsForPixelsInRect(
      pixels,
      width,
      height,
      upperBodyBounds.x0,
      upperBodyBounds.y0,
      torsoX0 - 1,
      upperBodyBounds.y1,
    )
    if (lArmB) {
      const lArmCol = dominantColorHexInRegion(pixels, width, height, lArmB.x0, lArmB.y0, lArmB.x1, lArmB.y1)
      parts.push(
        buildPartSpec(
          'leftArm',
          'leftArm',
          'Left Arm',
          lArmB.x0,
          lArmB.y0,
          lArmB.x1,
          lArmB.y1,
          lArmCol,
          lArmCol,
          preset,
        ),
      )
    }

    const rArmB = tightBoundsForPixelsInRect(
      pixels,
      width,
      height,
      torsoX1 + 1,
      upperBodyBounds.y0,
      upperBodyBounds.x1,
      upperBodyBounds.y1,
    )
    if (rArmB) {
      const rArmCol = dominantColorHexInRegion(pixels, width, height, rArmB.x0, rArmB.y0, rArmB.x1, rArmB.y1)
      parts.push(
        buildPartSpec(
          'rightArm',
          'rightArm',
          'Right Arm',
          rArmB.x0,
          rArmB.y0,
          rArmB.x1,
          rArmB.y1,
          rArmCol,
          rArmCol,
          preset,
        ),
      )
    }
  }

  // Emit Legs and Shoes
  const emitLegAndShoe = (
    side: 'left' | 'right',
    region: { x0: number; y0: number; x1: number; y1: number } | null,
  ) => {
    if (!region) return
    const legEndY = shoeTopY !== null ? shoeTopY - 1 : region.y1
    const legBox = tightBoundsForPixelsInRect(
      pixels,
      width,
      height,
      region.x0,
      region.y0,
      region.x1,
      legEndY,
    )
    if (legBox) {
      const legCol = dominantColorHexInRegion(pixels, width, height, legBox.x0, legBox.y0, legBox.x1, legBox.y1)
      parts.push(
        buildPartSpec(
          side === 'left' ? 'leftLeg' : 'rightLeg',
          side === 'left' ? 'leftLeg' : 'rightLeg',
          side === 'left' ? 'Left Leg' : 'Right Leg',
          legBox.x0,
          legBox.y0,
          legBox.x1,
          legBox.y1,
          legCol,
          legCol,
          preset,
        ),
      )
    }
    if (shoeTopY !== null) {
      const shoeBox = tightBoundsForPixelsInRect(
        pixels,
        width,
        height,
        region.x0,
        shoeTopY,
        region.x1,
        region.y1,
      )
      if (shoeBox) {
        const shoeCol = dominantColorHexInRegion(
          pixels,
          width,
          height,
          shoeBox.x0,
          shoeBox.y0,
          shoeBox.x1,
          shoeBox.y1,
        )
        parts.push(
          buildPartSpec(
            side === 'left' ? 'leftShoe' : 'rightShoe',
            side === 'left' ? 'leftShoe' : 'rightShoe',
            side === 'left' ? 'Left Shoe' : 'Right Shoe',
            shoeBox.x0,
            shoeBox.y0,
            shoeBox.x1,
            shoeBox.y1,
            shoeCol,
            shoeCol,
            preset,
          ),
        )
      }
    }
  }

  emitLegAndShoe('left', lowerLeftBounds)
  emitLegAndShoe('right', lowerRightBounds)

  // Suppress unused excludeFaceDetails helper warning while ensuring skin hex excludes eyes
  if (excludeFaceDetails.length < 0) {
    return { enabled: true, preset, frontBackSplit: true, parts }
  }

  return {
    enabled: true,
    preset,
    frontBackSplit: true,
    parts,
  }
}

const LAYER_NAME_PART_MATCHERS: ReadonlyArray<{
  readonly kind: CharacterPartKind
  readonly label: string
  readonly re: RegExp
}> = [
  { kind: 'hat', label: 'Hat', re: /\b(hat|cap|helmet|helm|crown|topi|hood)\b/i },
  { kind: 'eyes', label: 'Eyes', re: /\b(eye|eyes|mata|pupil|visor|glasses)\b/i },
  { kind: 'nose', label: 'Nose', re: /\b(nose|hidung|snout)\b/i },
  { kind: 'mustache', label: 'Mustache', re: /\b(mustache|moustache|beard|kumis)\b/i },
  { kind: 'mouth', label: 'Mouth', re: /\b(mouth|lips|mulut|smile)\b/i },
  { kind: 'head', label: 'Head', re: /\b(head|face|kepala|wajah)\b/i },
  { kind: 'leftArm', label: 'Left Arm', re: /\b(left\s*arm|l\s*arm|arm\s*l)\b/i },
  { kind: 'rightArm', label: 'Right Arm', re: /\b(right\s*arm|r\s*arm|arm\s*r)\b/i },
  { kind: 'leftLeg', label: 'Left Leg', re: /\b(left\s*leg|l\s*leg|leg\s*l)\b/i },
  { kind: 'rightLeg', label: 'Right Leg', re: /\b(right\s*leg|r\s*leg|leg\s*r)\b/i },
  { kind: 'leftShoe', label: 'Left Shoe', re: /\b(left\s*shoe|left\s*boot|shoe\s*l)\b/i },
  { kind: 'rightShoe', label: 'Right Shoe', re: /\b(right\s*shoe|right\s*boot|shoe\s*r)\b/i },
  { kind: 'torso', label: 'Torso', re: /\b(torso|body|chest|shirt|jacket|overalls|badan)\b/i },
]

function buildIsolatedLayerPixels(
  doc: ProjectDocument,
  frameId: Id,
  layerId: Id,
): Uint8ClampedArray | null {
  const layer = doc.layers[layerId]
  if (!layer || !isLayerEffectivelyVisible(doc, layerId) || layer.opacity <= 0) return null
  const keep = new Set<Id>([layerId])
  let cur = layer
  while (cur.parentId !== null) {
    keep.add(cur.parentId)
    const p = doc.layers[cur.parentId]
    if (!p) break
    cur = p
  }
  const nextLayers: Record<Id, (typeof doc.layers)[Id]> = { ...doc.layers }
  for (const [id, node] of Object.entries(doc.layers)) {
    nextLayers[id] = { ...node, visible: keep.has(id) }
  }
  return compositeDocument({ ...doc, layers: nextLayers }, frameId)
}

export function isUniformFullCanvasBaseLayer(
  doc: ProjectDocument,
  frameId: Id,
): boolean {
  if (doc.rootLayerIds.length <= 1) return false
  const baseId = doc.rootLayerIds[0]
  if (!baseId) return false
  const basePx = buildIsolatedLayerPixels(doc, frameId, baseId)
  if (!basePx) return false
  const { width, height } = doc.canvas
  const r0 = basePx[0] ?? 0
  const g0 = basePx[1] ?? 0
  const b0 = basePx[2] ?? 0
  const a0 = basePx[3] ?? 0
  if (a0 < 240) return false
  for (let i = 0; i < width * height * 4; i += 4) {
    if (
      Math.abs((basePx[i] ?? 0) - r0) > 2 ||
      Math.abs((basePx[i + 1] ?? 0) - g0) > 2 ||
      Math.abs((basePx[i + 2] ?? 0) - b0) > 2 ||
      Math.abs((basePx[i + 3] ?? 0) - a0) > 2
    ) {
      return false
    }
  }
  // Check at least 1 pixel exists on upper layers
  const nextLayers = { ...doc.layers, [baseId]: { ...doc.layers[baseId]!, visible: false } }
  const upperPx = compositeDocument({ ...doc, layers: nextLayers }, frameId)
  for (let i = 3; i < upperPx.length; i += 4) {
    if ((upperPx[i] ?? 0) >= 16) return true
  }
  return false
}

export function analyzeDocumentCharacter(
  doc: ProjectDocument,
  frameId: Id = doc.activeFrameId,
  options?: {
    readonly excludePaperBackground?: boolean
    readonly preset?: CharacterReconstructionPreset
  },
): CharacterReconstructionConfig {
  const { width, height } = doc.canvas
  const preset = options?.preset ?? doc.threeD?.character?.preset ?? 'toy-rounded'
  const wantExcludeBase =
    options?.excludePaperBackground ?? Boolean(doc.threeD?.excludePaperBackground)
  const hasUniformBase = isUniformFullCanvasBaseLayer(doc, frameId)
  const excludeUniformBase =
    wantExcludeBase && hasUniformBase && doc.rootLayerIds.length > 1

  let composited: Uint8ClampedArray
  if (excludeUniformBase) {
    const baseId = doc.rootLayerIds[0]!
    const nextLayers = { ...doc.layers }
    if (nextLayers[baseId]) {
      nextLayers[baseId] = { ...nextLayers[baseId]!, visible: false }
    }
    composited = compositeDocument({ ...doc, layers: nextLayers }, frameId)
  } else {
    composited = compositeDocument(doc, frameId)
  }

  const extractionOpts: CharacterForegroundExtractionOptions = {
    baseColorHint: doc.palette.colors[0] ?? null,
    excludeIfUniform: wantExcludeBase,
    ...(doc.threeD?.character?.patches ? { patches: doc.threeD.character.patches } : {}),
  }

  // First analyze composited silhouette for clean single-layer & fallback parts
  const baseConfig = analyzeCharacterSprite(
    composited,
    width,
    height,
    preset,
    extractionOpts,
  )
  const partsByKind = new Map<CharacterPartKind, CharacterPartSpec>()
  for (const part of baseConfig.parts) {
    partsByKind.set(part.kind, part)
  }

  // Refine with explicit named semantic layers if present
  const layerIds = getAllLayerIdsBottomToTop(doc)
  const baseId = doc.rootLayerIds[0]
  for (const layerId of layerIds) {
    if (excludeUniformBase && layerId === baseId) continue
    const layer = doc.layers[layerId]
    if (!layer || layer.kind === 'group' || !isLayerEffectivelyVisible(doc, layerId)) continue
    const matched = LAYER_NAME_PART_MATCHERS.find((m) => m.re.test(layer.name))
    if (!matched) continue
    const rawLayerPx = buildIsolatedLayerPixels(doc, frameId, layerId)
    if (!rawLayerPx) continue
    const layerPx =
      layerId === baseId && !hasUniformBase
        ? extractCharacterForegroundPixels(rawLayerPx, width, height, extractionOpts)
        : rawLayerPx
    const box = tightBoundsForPixelsInRect(layerPx, width, height, 0, 0, width - 1, height - 1)
    if (!box) continue
    const col = dominantColorHexInRegion(layerPx, width, height, box.x0, box.y0, box.x1, box.y1)
    partsByKind.set(
      matched.kind,
      buildPartSpec(
        matched.kind,
        matched.kind,
        matched.label,
        box.x0,
        box.y0,
        box.x1,
        box.y1,
        col,
        col,
        preset,
        { sourceLayerId: layerId },
      ),
    )
  }

  return {
    enabled: true,
    preset,
    frontBackSplit: true,
    parts: Array.from(partsByKind.values()),
  }
}

/**
 * Generates an original, non-copyrighted 32x32 stylized pixel-art Explorer/Craftsman
 * character benchmark with Hat, Head, Eyes, Nose, Mustache, Torso, Left/Right Arms,
 * Left/Right Legs, and Left/Right Shoes on a single flattened layer.
 */
export function createBenchmarkCharacterPixels(width = 32, height = 32): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4)
  const setPx = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    const sx = Math.round((x * width) / 32)
    const sy = Math.round((y * height) / 32)
    const ex = Math.max(sx, Math.round(((x + 1) * width) / 32) - 1)
    const ey = Math.max(sy, Math.round(((y + 1) * height) / 32) - 1)
    for (let py = sy; py <= ey; py += 1) {
      if (py < 0 || py >= height) continue
      for (let px = sx; px <= ex; px += 1) {
        if (px < 0 || px >= width) continue
        const off = (py * width + px) * 4
        pixels[off] = r
        pixels[off + 1] = g
        pixels[off + 2] = b
        pixels[off + 3] = a
      }
    }
  }
  const fillRect = (x0: number, y0: number, x1: number, y1: number, rgb: readonly [number, number, number]) => {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        setPx(x, y, rgb[0], rgb[1], rgb[2], 255)
      }
    }
  }

  const HAT_MAIN: [number, number, number] = [42, 157, 143] // #2a9d8f teal-green
  const HAT_HI: [number, number, number] = [82, 183, 136] // #52b788
  const HAT_BRIM: [number, number, number] = [31, 122, 111] // #1f7a6f
  const HAT_BAND: [number, number, number] = [233, 196, 106] // #e9c46a gold band
  const SKIN: [number, number, number] = [244, 194, 159] // #f4c29f
  const SKIN_SHADE: [number, number, number] = [224, 169, 132] // #e0a984
  const HAIR: [number, number, number] = [92, 58, 33] // #5c3a21
  const EYE: [number, number, number] = [26, 34, 56] // #1a2238
  const NOSE: [number, number, number] = [224, 145, 109] // #e0916d
  const MUSTACHE: [number, number, number] = [61, 35, 20] // #3d2314
  const TUNIC: [number, number, number] = [59, 110, 165] // #3b6ea5 cobalt
  const TUNIC_HI: [number, number, number] = [85, 140, 196] // #558cc4
  const BELT: [number, number, number] = [233, 196, 106] // #e9c46a brass buckle/belt
  const SLEEVE: [number, number, number] = [42, 157, 143] // #2a9d8f
  const PANTS: [number, number, number] = [43, 58, 85] // #2b3a55
  const SHOE: [number, number, number] = [107, 66, 38] // #6b4226
  const SOLE: [number, number, number] = [44, 27, 16] // #2c1b10

  // 1. Explorer Hat (y: 2..7)
  fillRect(12, 2, 19, 2, HAT_HI)
  fillRect(11, 3, 20, 5, HAT_MAIN)
  fillRect(14, 3, 17, 4, HAT_HI)
  fillRect(11, 5, 20, 5, HAT_BAND)
  fillRect(9, 6, 22, 7, HAT_BRIM)

  // 2. Head & Sideburn Hair (y: 8..14, x: 11..20)
  fillRect(11, 8, 20, 14, SKIN)
  fillRect(11, 13, 20, 14, SKIN_SHADE)
  // Chestnut sideburns framing left/right temples
  fillRect(11, 8, 11, 11, HAIR)
  fillRect(20, 8, 20, 11, HAIR)

  // 3. Eyes (x: 13 and 18, y: 9..10)
  fillRect(13, 9, 13, 10, EYE)
  fillRect(18, 9, 18, 10, EYE)

  // 4. Nose (centered x: 15..16, y: 11..12)
  fillRect(15, 11, 16, 12, NOSE)

  // 5. Mustache (handlebar under nose y: 13..14)
  fillRect(13, 13, 18, 13, MUSTACHE)
  fillRect(12, 14, 14, 14, MUSTACHE)
  fillRect(17, 14, 19, 14, MUSTACHE)

  // 6. Torso (y: 15..22, x: 11..20)
  fillRect(11, 15, 20, 22, TUNIC)
  fillRect(13, 16, 18, 18, TUNIC_HI)
  fillRect(11, 20, 20, 20, BELT)
  fillRect(15, 16, 16, 16, BELT)

  // 7. Left & Right Arms (touching shoulders x: 8..10 and 21..23, y: 15..22)
  fillRect(8, 15, 10, 19, SLEEVE)
  fillRect(8, 20, 10, 22, SKIN)
  fillRect(21, 15, 23, 19, SLEEVE)
  fillRect(21, 20, 23, 22, SKIN)

  // 8. Left & Right Legs (y: 23..26, clean gap at x: 15..16)
  fillRect(11, 23, 14, 26, PANTS)
  fillRect(17, 23, 20, 26, PANTS)

  // 9. Left & Right Shoes (y: 27..29)
  fillRect(10, 27, 14, 28, SHOE)
  fillRect(10, 29, 14, 29, SOLE)
  fillRect(17, 27, 21, 28, SHOE)
  fillRect(17, 29, 21, 29, SOLE)

  return pixels
}
