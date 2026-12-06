import type { EffectFalloff, LightingRenderMode, Palette } from '@pxlb/document'
import {
  isTransparentIndexedIndex,
  parsePaletteColor,
  readRgbaPixel,
  writePaletteIndex,
  writeRgbaPixel,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import { hexToRgb, type Point } from '../model'

export type LightingToolId =
  | 'light-brush'
  | 'light-beam'
  | 'light-streak'
  | 'light-trail'
  | 'neon-pen'

export type LightingToolBlend = 'add' | 'screen' | 'normal'

export interface LightingToolOptions {
  readonly lightingMode: LightingRenderMode
  readonly intensity: number // 10..200
  readonly glowRadius: number // 1..32
  readonly spread: number // 5..90 deg (for light-beam cone)
  readonly falloff: EffectFalloff
  readonly glowColor: string | null // null => uses activeColor
  readonly blendMode: LightingToolBlend
}

export const DEFAULT_LIGHTING_TOOL_OPTIONS: LightingToolOptions = {
  lightingMode: 'pixelated',
  intensity: 115,
  glowRadius: 5,
  spread: 26,
  falloff: 'exponential',
  glowColor: null,
  blendMode: 'add',
}

export function isLightingTool(tool: string): tool is LightingToolId {
  return (
    tool === 'light-brush' ||
    tool === 'light-beam' ||
    tool === 'light-streak' ||
    tool === 'light-trail' ||
    tool === 'neon-pen'
  )
}

function clampByte(v: number): number {
  if (v <= 0) return 0
  if (v >= 255) return 255
  return Math.round(v)
}

function clampUnit(v: number): number {
  if (v <= 0) return 0
  if (v >= 1) return 1
  return v
}

function evalToolFalloff(tNorm: number, falloff: EffectFalloff): number {
  const t = clampUnit(tNorm)
  if (t <= 0.001) return 0
  const d = 1 - t
  switch (falloff) {
    case 'exponential': {
      const base = Math.exp(-3.2)
      return Math.max(0, (Math.exp(-3.2 * d) - base) / (1 - base))
    }
    case 'inverse-square':
      return Math.max(0, 1 / (1 + 10 * d * d) - 1 / 11) * (11 / 10)
    case 'stepped': {
      if (t >= 0.68) return 1
      if (t >= 0.35) return 0.56
      if (t > 0.04) return 0.25
      return 0
    }
    case 'linear':
    default:
      return t
  }
}

function bayerThreshold(x: number, y: number): number {
  const idx = ((y & 1) << 1) | (x & 1)
  return idx === 0 ? 0.15 : idx === 3 ? 0.35 : idx === 1 ? 0.62 : 0.85
}

function quantizeLevel(v: number, steps: number): number {
  if (v <= 0.01) return 0
  const s = Math.max(2, steps)
  return Math.min(1, Math.ceil(v * s) / s)
}

function writeBlendedLightPixel(
  working: WorkingPixelBuffer,
  x: number,
  y: number,
  width: number,
  height: number,
  rgb: readonly [number, number, number],
  weight: number,
  blendMode: LightingToolBlend,
  alphaLock: boolean,
  palette: Palette,
  selectionMask: Uint8Array | null | undefined,
): void {
  if (x < 0 || y < 0 || x >= width || y >= height || weight <= 0.002) return
  if (selectionMask && (selectionMask[y * width + x] ?? 0) === 0) return
  const w = clampUnit(weight)

  const pixelIndex = y * width + x

  if (working.kind === 'rgba8') {
    const cur = readRgbaPixel(working, pixelIndex)
    if (alphaLock && cur.a === 0) return
    const da = cur.a / 255
    let outR = rgb[0]
    let outG = rgb[1]
    let outB = rgb[2]
    let outA = cur.a
    if (blendMode === 'add') {
      if (da <= 0.004) {
        outR = rgb[0]
        outG = rgb[1]
        outB = rgb[2]
        outA = clampByte(w * 255)
      } else {
        outR = clampByte(cur.r + rgb[0] * w)
        outG = clampByte(cur.g + rgb[1] * w)
        outB = clampByte(cur.b + rgb[2] * w)
        outA = alphaLock ? cur.a : clampByte(clampUnit(da + w * (1 - da)) * 255)
      }
    } else if (blendMode === 'screen') {
      if (da <= 0.004) {
        outA = clampByte(w * 255)
      } else {
        const sr = 255 - ((255 - cur.r) * (255 - rgb[0])) / 255
        const sg = 255 - ((255 - cur.g) * (255 - rgb[1])) / 255
        const sb = 255 - ((255 - cur.b) * (255 - rgb[2])) / 255
        outR = clampByte(cur.r + (sr - cur.r) * w)
        outG = clampByte(cur.g + (sg - cur.g) * w)
        outB = clampByte(cur.b + (sb - cur.b) * w)
        outA = alphaLock ? cur.a : clampByte(clampUnit(da + w * (1 - da)) * 255)
      }
    } else {
      const combA = w + da * (1 - w)
      if (combA <= 0.002) return
      outR = clampByte((rgb[0] * w + cur.r * da * (1 - w)) / combA)
      outG = clampByte((rgb[1] * w + cur.g * da * (1 - w)) / combA)
      outB = clampByte((rgb[2] * w + cur.b * da * (1 - w)) / combA)
      outA = alphaLock ? cur.a : clampByte(combA * 255)
    }
    writeRgbaPixel(working, pixelIndex, { r: outR, g: outG, b: outB, a: outA })
    return
  }

  // Indexed8 mode: blend color cleanly against current indexed pixel & quantize to palette
  const curIdx = working.readByte(pixelIndex)
  const isTransparent = isTransparentIndexedIndex(curIdx, { mode: 'empty-index-0' })
  if (alphaLock && isTransparent) return
  if (isTransparent && w < 0.22) return
  const baseHex = palette.colors[curIdx] ?? '#000000'
  const base = parsePaletteColor(baseHex)
  let tr = rgb[0]
  let tg = rgb[1]
  let tb = rgb[2]
  if (!isTransparent) {
    if (blendMode === 'add') {
      tr = clampByte(base.r + rgb[0] * w)
      tg = clampByte(base.g + rgb[1] * w)
      tb = clampByte(base.b + rgb[2] * w)
    } else if (blendMode === 'screen') {
      const sr = 255 - ((255 - base.r) * (255 - rgb[0])) / 255
      const sg = 255 - ((255 - base.g) * (255 - rgb[1])) / 255
      const sb = 255 - ((255 - base.b) * (255 - rgb[2])) / 255
      tr = clampByte(base.r + (sr - base.r) * w)
      tg = clampByte(base.g + (sg - base.g) * w)
      tb = clampByte(base.b + (sb - base.b) * w)
    } else {
      tr = clampByte(base.r + (rgb[0] - base.r) * w)
      tg = clampByte(base.g + (rgb[1] - base.g) * w)
      tb = clampByte(base.b + (rgb[2] - base.b) * w)
    }
  }
  let bestIndex = isTransparent ? 1 : 0
  let bestDist = Infinity
  const start = isTransparent ? 1 : 0
  for (let i = start; i < palette.colors.length; i += 1) {
    const c = parsePaletteColor(palette.colors[i] ?? '#000000')
    const dist = (c.r - tr) ** 2 + (c.g - tg) ** 2 + (c.b - tb) ** 2
    if (dist < bestDist) {
      bestDist = dist
      bestIndex = i
    }
  }
  writePaletteIndex(working, pixelIndex, bestIndex, palette)
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): { dist: number; t: number } {
  const vx = bx - ax
  const vy = by - ay
  const lenSq = vx * vx + vy * vy
  if (lenSq <= 0.0001) return { dist: Math.hypot(px - ax, py - ay), t: 0 }
  const t = clampUnit(((px - ax) * vx + (py - ay) * vy) / lenSq)
  return { dist: Math.hypot(px - (ax + vx * t), py - (ay + vy * t)), t }
}

/**
 * Light Brush: continuous radial light dab/segment with bright core and configurable halo.
 */
export function paintLightBrushSegment(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  from: Point,
  to: Point,
  brushSize: number,
  opacityPercent: number,
  hexColor: string,
  alphaLock: boolean,
  palette: Palette,
  options: LightingToolOptions,
  selectionMask?: Uint8Array | null,
  stampTrack?: Float32Array,
): void {
  const rgb = hexToRgb(hexColor)
  const haloSource = hexToRgb(options.glowColor ?? hexColor)
  const coreRgb: readonly [number, number, number] = [
    Math.min(255, Math.round(rgb.r * 0.6 + 255 * 0.4)),
    Math.min(255, Math.round(rgb.g * 0.6 + 255 * 0.4)),
    Math.min(255, Math.round(rgb.b * 0.6 + 255 * 0.4)),
  ]
  const haloRgb: readonly [number, number, number] = [haloSource.r, haloSource.g, haloSource.b]
  const coreRadius = Math.max(0.5, brushSize / 2)
  const haloRadius = Math.max(coreRadius + 1, coreRadius + options.glowRadius)
  const pad = Math.ceil(haloRadius) + 1
  const minX = Math.max(0, Math.floor(Math.min(from.x, to.x) - pad))
  const maxX = Math.min(width - 1, Math.ceil(Math.max(from.x, to.x) + pad))
  const minY = Math.max(0, Math.floor(Math.min(from.y, to.y) - pad))
  const maxY = Math.min(height - 1, Math.ceil(Math.max(from.y, to.y) + pad))
  const pixelated = options.lightingMode === 'pixelated'
  const strength = clampUnit(opacityPercent / 100) * (options.intensity / 100)

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const { dist } = distToSegment(x + 0.5, y + 0.5, from.x + 0.5, from.y + 0.5, to.x + 0.5, to.y + 0.5)
      const dEff = pixelated ? Math.round(dist) : dist
      if (dEff > haloRadius) continue
      const isCore = dEff <= coreRadius
      const norm = isCore
        ? 1
        : evalToolFalloff(1 - (dEff - coreRadius) / Math.max(1, haloRadius - coreRadius), options.falloff) * 0.72
      let w = clampUnit(norm * strength)
      if (pixelated && !isCore) {
        w = quantizeLevel(w, 3)
      }
      if (w <= 0.004) continue
      const idx = y * width + x
      if (stampTrack) {
        const prev = stampTrack[idx] ?? 0
        if (w <= prev + 0.01) continue
        const delta = clampUnit(w - prev)
        stampTrack[idx] = w
        w = delta
      }
      const c = isCore ? coreRgb : haloRgb
      writeBlendedLightPixel(
        working,
        x,
        y,
        width,
        height,
        c,
        w,
        options.blendMode,
        alphaLock,
        palette,
        selectionMask,
      )
    }
  }
}

/**
 * Light Beam Tool: directional conical volumetric light beam defined by drag gesture (from -> to).
 */
export function paintLightBeamDrag(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  from: Point,
  to: Point,
  brushSize: number,
  opacityPercent: number,
  hexColor: string,
  alphaLock: boolean,
  palette: Palette,
  options: LightingToolOptions,
  selectionMask?: Uint8Array | null,
): void {
  const rgb = hexToRgb(options.glowColor ?? hexColor)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const rawLen = Math.hypot(dx, dy)
  const len = Math.max(4, rawLen)
  const ux = rawLen > 0.01 ? dx / rawLen : 1
  const uy = rawLen > 0.01 ? dy / rawLen : 0
  const waist = Math.max(1, brushSize * 0.65)
  const tanHalf = Math.tan(((options.spread ?? 26) * Math.PI) / 360)
  const maxHalf = waist + len * tanHalf
  const pad = Math.ceil(maxHalf + 2)
  const minX = Math.max(0, Math.floor(Math.min(from.x, to.x) - pad))
  const maxX = Math.min(width - 1, Math.ceil(Math.max(from.x, to.x) + pad))
  const minY = Math.max(0, Math.floor(Math.min(from.y, to.y) - pad))
  const maxY = Math.min(height - 1, Math.ceil(Math.max(from.y, to.y) + pad))
  const pixelated = options.lightingMode === 'pixelated'
  const strength = clampUnit(opacityPercent / 100) * (options.intensity / 100)

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const vx = x + 0.5 - (from.x + 0.5)
      const vy = y + 0.5 - (from.y + 0.5)
      const proj = vx * ux + vy * uy
      if (proj < -1 || proj > len) continue
      const perp = Math.abs(-vx * uy + vy * ux)
      const halfW = waist + Math.max(0, proj) * tanHalf
      if (perp > halfW) continue
      const along = evalToolFalloff(1 - Math.max(0, proj) / len, options.falloff)
      const across = clampUnit(1 - perp / Math.max(0.5, halfW))
      let w = clampUnit(along * across * strength * 0.9)
      if (pixelated) {
        w = w > bayerThreshold(x, y) * 0.18 ? quantizeLevel(w, 4) : 0
      }
      writeBlendedLightPixel(
        working,
        x,
        y,
        width,
        height,
        [rgb.r, rgb.g, rgb.b],
        w,
        options.blendMode,
        alphaLock,
        palette,
        selectionMask,
      )
    }
  }
}

/**
 * Light Streak Tool: directional high-energy flare streak anchored on drag gesture.
 */
export function paintLightStreakDrag(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  from: Point,
  to: Point,
  brushSize: number,
  opacityPercent: number,
  hexColor: string,
  alphaLock: boolean,
  palette: Palette,
  options: LightingToolOptions,
  selectionMask?: Uint8Array | null,
): void {
  const rgb = hexToRgb(hexColor)
  const wingRgb = hexToRgb(options.glowColor ?? hexColor)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const rawLen = Math.hypot(dx, dy)
  const len = Math.max(4, rawLen)
  const ux = rawLen > 0.01 ? dx / rawLen : 1
  const uy = rawLen > 0.01 ? dy / rawLen : 0
  const halfThick = Math.max(1, brushSize * 0.5 + options.glowRadius * 0.35)
  const pad = Math.ceil(halfThick + 2)
  const minX = Math.max(0, Math.floor(Math.min(from.x, to.x) - pad))
  const maxX = Math.min(width - 1, Math.ceil(Math.max(from.x, to.x) + pad))
  const minY = Math.max(0, Math.floor(Math.min(from.y, to.y) - pad))
  const maxY = Math.min(height - 1, Math.ceil(Math.max(from.y, to.y) + pad))
  const pixelated = options.lightingMode === 'pixelated'
  const strength = clampUnit(opacityPercent / 100) * (options.intensity / 100)

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const vx = x + 0.5 - (from.x + 0.5)
      const vy = y + 0.5 - (from.y + 0.5)
      const proj = vx * ux + vy * uy
      if (proj < -0.5 || proj > len) continue
      const perp = Math.abs(-vx * uy + vy * ux)
      const tAlong = proj / len
      // Taper streak width along ends while keeping hot center spine
      const localHalf = Math.max(0.75, halfThick * (1 - Math.abs(tAlong - 0.35) * 0.72))
      if (perp > localHalf) continue
      const wingFalloff = evalToolFalloff(1 - perp / localHalf, options.falloff)
      const tipFade = Math.sin(clampUnit(tAlong) * Math.PI * 0.92 + 0.08)
      let w = clampUnit(wingFalloff * tipFade * strength)
      if (pixelated) w = quantizeLevel(w, 4)
      const hot = perp <= Math.max(0.75, brushSize * 0.3)
      const c: readonly [number, number, number] = hot
        ? [
            Math.min(255, Math.round(rgb.r * 0.45 + 255 * 0.55)),
            Math.min(255, Math.round(rgb.g * 0.45 + 255 * 0.55)),
            Math.min(255, Math.round(rgb.b * 0.45 + 255 * 0.55)),
          ]
        : [wingRgb.r, wingRgb.g, wingRgb.b]
      writeBlendedLightPixel(
        working,
        x,
        y,
        width,
        height,
        c,
        w,
        options.blendMode,
        alphaLock,
        palette,
        selectionMask,
      )
    }
  }
}

/**
 * Light Trail Tool: draws a tapered luminous ribbon along the user's stroke path.
 */
export function paintLightTrailPath(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  points: readonly Point[],
  brushSize: number,
  opacityPercent: number,
  hexColor: string,
  alphaLock: boolean,
  palette: Palette,
  options: LightingToolOptions,
  selectionMask?: Uint8Array | null,
): void {
  if (points.length === 0) return
  const rgb = hexToRgb(hexColor)
  const tailRgb = hexToRgb(options.glowColor ?? hexColor)
  const strength = clampUnit(opacityPercent / 100) * (options.intensity / 100)
  const maxR = Math.max(1, brushSize * 0.5 + options.glowRadius * 0.6)
  const pixelated = options.lightingMode === 'pixelated'

  // Compute bounding box & max weight field over the path so there are no segment overlap seams
  let minX = width
  let minY = height
  let maxX = 0
  let maxY = 0
  for (const pt of points) {
    minX = Math.min(minX, Math.floor(pt.x - maxR - 2))
    minY = Math.min(minY, Math.floor(pt.y - maxR - 2))
    maxX = Math.max(maxX, Math.ceil(pt.x + maxR + 2))
    maxY = Math.max(maxY, Math.ceil(pt.y + maxR + 2))
  }
  minX = Math.max(0, minX)
  minY = Math.max(0, minY)
  maxX = Math.min(width - 1, maxX)
  maxY = Math.min(height - 1, maxY)
  const segCount = Math.max(1, points.length - 1)

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      let bestW = 0
      let bestT = 0
      if (points.length === 1) {
        const d = Math.hypot(x + 0.5 - (points[0]!.x + 0.5), y + 0.5 - (points[0]!.y + 0.5))
        if (d <= maxR) {
          bestW = evalToolFalloff(1 - d / maxR, options.falloff)
          bestT = 1
        }
      } else {
        for (let s = 0; s < segCount; s += 1) {
          const a = points[s]!
          const b = points[s + 1]!
          const { dist, t } = distToSegment(x + 0.5, y + 0.5, a.x + 0.5, a.y + 0.5, b.x + 0.5, b.y + 0.5)
          const pathT = (s + t) / segCount
          const localR = Math.max(0.8, maxR * (0.28 + 0.72 * pathT))
          if (dist > localR) continue
          const w = evalToolFalloff(1 - dist / localR, options.falloff) * (0.25 + 0.75 * pathT)
          if (w > bestW) {
            bestW = w
            bestT = pathT
          }
        }
      }
      let finalW = clampUnit(bestW * strength)
      if (pixelated) finalW = quantizeLevel(finalW, 4)
      if (finalW <= 0.004) continue
      const mr = Math.round(tailRgb.r + (rgb.r - tailRgb.r) * bestT)
      const mg = Math.round(tailRgb.g + (rgb.g - tailRgb.g) * bestT)
      const mb = Math.round(tailRgb.b + (rgb.b - tailRgb.b) * bestT)
      // Hot bright tip near head of trail
      const tipBoost = bestT > 0.75 ? (bestT - 0.75) * 1.4 : 0
      writeBlendedLightPixel(
        working,
        x,
        y,
        width,
        height,
        [
          Math.min(255, Math.round(mr + (255 - mr) * tipBoost * 0.4)),
          Math.min(255, Math.round(mg + (255 - mg) * tipBoost * 0.4)),
          Math.min(255, Math.round(mb + (255 - mb) * tipBoost * 0.4)),
        ],
        finalW,
        options.blendMode,
        alphaLock,
        palette,
        selectionMask,
      )
    }
  }
}

/**
 * Neon Pen: renders a crisp colored core tube surrounded by a configurable luminous outer glow.
 */
export function paintNeonPenPath(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  points: readonly Point[],
  brushSize: number,
  opacityPercent: number,
  coreHex: string,
  alphaLock: boolean,
  palette: Palette,
  options: LightingToolOptions,
  selectionMask?: Uint8Array | null,
): void {
  if (points.length === 0) return
  const coreRgb = hexToRgb(coreHex)
  const haloRgb = hexToRgb(options.glowColor ?? coreHex)
  const coreR = Math.max(0.5, brushSize / 2)
  const totalR = coreR + Math.max(1, options.glowRadius)
  const pixelated = options.lightingMode === 'pixelated'
  const op = clampUnit(opacityPercent / 100)
  const glowStrength = op * (options.intensity / 100)

  let minX = width
  let minY = height
  let maxX = 0
  let maxY = 0
  for (const pt of points) {
    minX = Math.min(minX, Math.floor(pt.x - totalR - 2))
    minY = Math.min(minY, Math.floor(pt.y - totalR - 2))
    maxX = Math.max(maxX, Math.ceil(pt.x + totalR + 2))
    maxY = Math.max(maxY, Math.ceil(pt.y + totalR + 2))
  }
  minX = Math.max(0, minX)
  minY = Math.max(0, minY)
  maxX = Math.min(width - 1, maxX)
  maxY = Math.min(height - 1, maxY)
  const segCount = Math.max(1, points.length - 1)

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      let minDist = Infinity
      if (points.length === 1) {
        minDist = Math.hypot(x + 0.5 - (points[0]!.x + 0.5), y + 0.5 - (points[0]!.y + 0.5))
      } else {
        for (let s = 0; s < segCount; s += 1) {
          const a = points[s]!
          const b = points[s + 1]!
          const { dist } = distToSegment(x + 0.5, y + 0.5, a.x + 0.5, a.y + 0.5, b.x + 0.5, b.y + 0.5)
          if (dist < minDist) minDist = dist
        }
      }
      const d = pixelated ? Math.round(minDist) : minDist
      if (d > totalR) continue
      if (d <= coreR) {
        // High-contrast bright tube core
        const hotCore: readonly [number, number, number] = [
          Math.min(255, Math.round(coreRgb.r * 0.55 + 255 * 0.45)),
          Math.min(255, Math.round(coreRgb.g * 0.55 + 255 * 0.45)),
          Math.min(255, Math.round(coreRgb.b * 0.55 + 255 * 0.45)),
        ]
        writeBlendedLightPixel(
          working,
          x,
          y,
          width,
          height,
          hotCore,
          op,
          'normal',
          alphaLock,
          palette,
          selectionMask,
        )
      } else {
        let haloW =
          evalToolFalloff(1 - (d - coreR) / Math.max(1, options.glowRadius), options.falloff) *
          glowStrength
        if (pixelated) haloW = quantizeLevel(haloW, 3)
        writeBlendedLightPixel(
          working,
          x,
          y,
          width,
          height,
          [haloRgb.r, haloRgb.g, haloRgb.b],
          haloW,
          options.blendMode,
          alphaLock,
          palette,
          selectionMask,
        )
      }
    }
  }
}
