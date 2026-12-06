import type {
  DocumentEffect,
  EffectBlendMode,
  EffectFalloff,
  LightingRenderMode,
} from '@pxlb/document'

export interface EffectApplyOptions {
  readonly lightingModeOverride?: LightingRenderMode
  readonly quality?: 'draft' | 'full'
  readonly selectionMask?: Uint8Array | null
  readonly useCache?: boolean
  readonly forceCpu?: boolean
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

function hexToRgbTuple(hex: string): readonly [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const num = Number.parseInt(clean, 16)
  if (Number.isNaN(num)) return [255, 255, 255]
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function effectBrightness(r: number, g: number, b: number): number {
  return 0.6 * luminance(r, g, b) + 0.4 * Math.max(r, g, b)
}

function evalFalloff(tNorm: number, falloff: EffectFalloff | undefined): number {
  const t = clampUnit(tNorm)
  if (t <= 0.001) return 0
  const d = 1 - t // 0 at source edge, 1 at max radius
  switch (falloff) {
    case 'exponential': {
      const base = Math.exp(-3.4)
      return Math.max(0, (Math.exp(-3.4 * d) - base) / (1 - base))
    }
    case 'inverse-square':
      return Math.max(0, 1 / (1 + 11 * d * d) - 1 / 12) * (12 / 11)
    case 'stepped': {
      if (t >= 0.67) return 1
      if (t >= 0.34) return 0.58
      if (t > 0.04) return 0.25
      return 0
    }
    case 'linear':
    default:
      return t
  }
}

interface PixelBounds {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

function computeFloatBufferBounds(
  buf: Float32Array,
  width: number,
  height: number,
  pad: number,
): PixelBounds | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    for (let x = 0; x < width; x += 1) {
      if ((buf[(row + x) * 4 + 3] ?? 0) > 0.05) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0 || maxY < 0) return null
  const p = Math.max(0, Math.ceil(pad))
  return {
    minX: Math.max(0, minX - p),
    minY: Math.max(0, minY - p),
    maxX: Math.min(width - 1, maxX + p),
    maxY: Math.min(height - 1, maxY + p),
  }
}

/** Separable 1D box/Gaussian blur in O(ROI_W*ROI_H*R) on 4-channel Float32Array with sparse ROI skipping. */
function separableBlurRgba(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
  pixelated: boolean,
): Float32Array {
  const r = Math.max(0, Math.round(radius))
  if (r <= 0) return new Float32Array(src)
  const n = width * height
  const bounds = computeFloatBufferBounds(src, width, height, r)
  if (bounds === null) return new Float32Array(n * 4)

  const temp = new Float32Array(n * 4)
  const dst = new Float32Array(n * 4)
  const sigma = Math.max(0.65, r * 0.45)
  const twoSigmaSq = 2 * sigma * sigma
  const weights = new Float32Array(r * 2 + 1)
  let weightSum = 0
  for (let k = -r; k <= r; k += 1) {
    const w = pixelated ? 1 : Math.exp(-(k * k) / twoSigmaSq)
    weights[k + r] = w
    weightSum += w
  }
  const invSum = weightSum > 0 ? 1 / weightSum : 1
  for (let i = 0; i < weights.length; i += 1) {
    weights[i] = weights[i]! * invSum
  }

  const hMinY = Math.max(0, bounds.minY - r)
  const hMaxY = Math.min(height - 1, bounds.maxY + r)
  for (let y = hMinY; y <= hMaxY; y += 1) {
    const rowBase = y * width
    for (let x = bounds.minX; x <= bounds.maxX; x += 1) {
      let sr = 0
      let sg = 0
      let sb = 0
      let sa = 0
      for (let k = -r; k <= r; k += 1) {
        const sx = Math.max(0, Math.min(width - 1, x + k))
        const off = (rowBase + sx) * 4
        const w = weights[k + r]!
        sr += (src[off] ?? 0) * w
        sg += (src[off + 1] ?? 0) * w
        sb += (src[off + 2] ?? 0) * w
        sa += (src[off + 3] ?? 0) * w
      }
      const dOff = (rowBase + x) * 4
      temp[dOff] = sr
      temp[dOff + 1] = sg
      temp[dOff + 2] = sb
      temp[dOff + 3] = sa
    }
  }

  for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
    for (let x = bounds.minX; x <= bounds.maxX; x += 1) {
      let sr = 0
      let sg = 0
      let sb = 0
      let sa = 0
      for (let k = -r; k <= r; k += 1) {
        const sy = Math.max(0, Math.min(height - 1, y + k))
        const off = (sy * width + x) * 4
        const w = weights[k + r]!
        sr += (temp[off] ?? 0) * w
        sg += (temp[off + 1] ?? 0) * w
        sb += (temp[off + 2] ?? 0) * w
        sa += (temp[off + 3] ?? 0) * w
      }
      const dOff = (y * width + x) * 4
      dst[dOff] = sr
      dst[dOff + 1] = sg
      dst[dOff + 2] = sb
      dst[dOff + 3] = sa
    }
  }
  return dst
}

/** O(W*H) exact squared Euclidean distance transform (Felzenszwalb-Huttenlocher). */
function computeDistanceField(
  mask: Uint8Array,
  width: number,
  height: number,
  targetVal: 0 | 1,
): Float32Array {
  const n = width * height
  const INF = 1e12
  const f = new Float32Array(n)
  const d = new Float32Array(n)
  const maxDim = Math.max(width, height)
  const v = new Int32Array(maxDim)
  const z = new Float32Array(maxDim + 1)

  const dt1d = (len: number, read: (i: number) => number, write: (i: number, val: number) => void) => {
    let k = 0
    v[0] = 0
    z[0] = -INF
    z[1] = INF
    for (let q = 1; q < len; q += 1) {
      let s = 0
      while (true) {
        const r = v[k]!
        s = ((read(q) + q * q) - (read(r) + r * r)) / (2 * q - 2 * r)
        if (s > z[k]!) break
        k -= 1
      }
      k += 1
      v[k] = q
      z[k] = s
      z[k + 1] = INF
    }
    k = 0
    for (let q = 0; q < len; q += 1) {
      while (z[k + 1]! < q) k += 1
      const r = v[k]!
      const diff = q - r
      write(q, diff * diff + read(r))
    }
  }

  for (let x = 0; x < width; x += 1) {
    dt1d(
      height,
      (y) => (mask[y * width + x] === targetVal ? 0 : INF),
      (y, val) => {
        f[y * width + x] = val
      },
    )
  }

  for (let y = 0; y < height; y += 1) {
    const row = y * width
    dt1d(
      width,
      (x) => f[row + x]!,
      (x, val) => {
        d[row + x] = Math.sqrt(val)
      },
    )
  }

  return d
}

function quantizeStep(v: number, steps: number): number {
  const s = Math.max(1, Math.round(steps))
  if (v <= 0) return 0
  return Math.min(1, Math.ceil(v * s) / s)
}

function compositeOverlayPixel(
  dst: Uint8ClampedArray,
  off: number,
  ovR: number,
  ovG: number,
  ovB: number,
  ovA: number,
  blendMode: EffectBlendMode,
): void {
  if (ovA <= 0.0005) return
  const a = clampUnit(ovA)
  const dr = dst[off] ?? 0
  const dg = dst[off + 1] ?? 0
  const db = dst[off + 2] ?? 0
  const da = (dst[off + 3] ?? 0) / 255

  if (blendMode === 'add') {
    // Preserve clean additive RGB + raise alpha smoothly where transparent
    const outA = Math.max(da, a)
    if (da <= 0.001) {
      dst[off] = clampByte(ovR)
      dst[off + 1] = clampByte(ovG)
      dst[off + 2] = clampByte(ovB)
      dst[off + 3] = clampByte(a * 255)
    } else {
      dst[off] = clampByte(dr + ovR * a)
      dst[off + 1] = clampByte(dg + ovG * a)
      dst[off + 2] = clampByte(db + ovB * a)
      dst[off + 3] = clampByte(clampUnit(da + a * (1 - da)) * 255)
      if (outA < da) dst[off + 3] = clampByte(da * 255)
    }
    return
  }

  if (blendMode === 'screen') {
    if (da <= 0.001) {
      dst[off] = clampByte(ovR)
      dst[off + 1] = clampByte(ovG)
      dst[off + 2] = clampByte(ovB)
      dst[off + 3] = clampByte(a * 255)
    } else {
      const sr = 255 - ((255 - dr) * (255 - ovR)) / 255
      const sg = 255 - ((255 - dg) * (255 - ovG)) / 255
      const sb = 255 - ((255 - db) * (255 - ovB)) / 255
      dst[off] = clampByte(dr + (sr - dr) * a)
      dst[off + 1] = clampByte(dg + (sg - dg) * a)
      dst[off + 2] = clampByte(db + (sb - db) * a)
      dst[off + 3] = clampByte(clampUnit(da + a * (1 - da)) * 255)
    }
    return
  }

  if (blendMode === 'multiply') {
    if (da <= 0.001) return
    const mr = (dr * ovR) / 255
    const mg = (dg * ovG) / 255
    const mb = (db * ovB) / 255
    dst[off] = clampByte(dr + (mr - dr) * a)
    dst[off + 1] = clampByte(dg + (mg - dg) * a)
    dst[off + 2] = clampByte(db + (mb - db) * a)
    return
  }

  if (blendMode === 'overlay') {
    if (da <= 0.001) {
      dst[off] = clampByte(ovR)
      dst[off + 1] = clampByte(ovG)
      dst[off + 2] = clampByte(ovB)
      dst[off + 3] = clampByte(a * 255)
      return
    }
    const ch = (base: number, top: number) =>
      base < 128 ? (2 * base * top) / 255 : 255 - (2 * (255 - base) * (255 - top)) / 255
    dst[off] = clampByte(dr + (ch(dr, ovR) - dr) * a)
    dst[off + 1] = clampByte(dg + (ch(dg, ovG) - dg) * a)
    dst[off + 2] = clampByte(db + (ch(db, ovB) - db) * a)
    dst[off + 3] = clampByte(clampUnit(da + a * (1 - da)) * 255)
    return
  }

  // 'normal' Porter-Duff source-over
  const outA = a + da * (1 - a)
  if (outA <= 0.0005) return
  dst[off] = clampByte((ovR * a + dr * da * (1 - a)) / outA)
  dst[off + 1] = clampByte((ovG * a + dg * da * (1 - a)) / outA)
  dst[off + 2] = clampByte((ovB * a + db * da * (1 - a)) / outA)
  dst[off + 3] = clampByte(outA * 255)
}

function compositeShadowBehind(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  shadowR: number,
  shadowG: number,
  shadowB: number,
  shadowAlphas: Float32Array,
  selectionMask?: Uint8Array | null,
): void {
  const n = shadowAlphas.length
  for (let p = 0; p < n; p += 1) {
    if (selectionMask && (selectionMask[p] ?? 0) === 0) continue
    const shA = clampUnit(shadowAlphas[p] ?? 0)
    if (shA <= 0.001) continue
    const off = p * 4
    const fgA = (src[off + 3] ?? 0) / 255
    if (fgA >= 0.999) continue
    const outA = fgA + shA * (1 - fgA)
    if (outA <= 0.001) continue
    const fgR = src[off] ?? 0
    const fgG = src[off + 1] ?? 0
    const fgB = src[off + 2] ?? 0
    dst[off] = clampByte((fgR * fgA + shadowR * shA * (1 - fgA)) / outA)
    dst[off + 1] = clampByte((fgG * fgA + shadowG * shA * (1 - fgA)) / outA)
    dst[off + 2] = clampByte((fgB * fgA + shadowB * shA * (1 - fgA)) / outA)
    dst[off + 3] = clampByte(outA * 255)
  }
}

function buildAlphaMask(pixels: Uint8ClampedArray, threshold = 16): Uint8Array {
  const n = Math.floor(pixels.length / 4)
  const mask = new Uint8Array(n)
  for (let p = 0; p < n; p += 1) {
    if ((pixels[p * 4 + 3] ?? 0) >= threshold) mask[p] = 1
  }
  return mask
}

function bayer2x2(x: number, y: number): number {
  const m = ((y & 1) << 1) | (x & 1)
  return m === 0 ? 0.15 : m === 3 ? 0.35 : m === 1 ? 0.65 : 0.85
}

export function applySingleEffectCpu(
  input: Uint8ClampedArray,
  width: number,
  height: number,
  effect: DocumentEffect,
  options: EffectApplyOptions = {},
): Uint8ClampedArray {
  if (!effect.enabled || width <= 0 || height <= 0) return input
  const n = width * height
  const out = new Uint8ClampedArray(input)
  const mode: LightingRenderMode = options.lightingModeOverride ?? effect.lightingMode
  const pixelated = mode === 'pixelated'
  const draftScale = options.quality === 'draft' ? 0.8 : 1
  const mask = effect.selectionOnly ? (options.selectionMask ?? null) : null
  const p = effect.params
  const [cr, cg, cb] = hexToRgbTuple(p.color)
  const [sr, sg, sb] = hexToRgbTuple(p.secondColor ?? p.color)
  const intensity = Math.max(0, p.intensity / 100)
  const opacity = clampUnit(p.opacity / 100)
  if (opacity <= 0.001) return out
  const radius = Math.max(0, Math.round(p.radius * draftScale))

  switch (effect.type) {
    case 'glow': {
      const lumBuf = new Float32Array(n * 4)
      for (let i = 0; i < n; i += 1) {
        const off = i * 4
        const a = (input[off + 3] ?? 0) / 255
        if (a <= 0) continue
        const r = input[off] ?? 0
        const g = input[off + 1] ?? 0
        const b = input[off + 2] ?? 0
        const lum = Math.max(0.25, luminance(r, g, b) / 255)
        const lumW = a * lum
        lumBuf[off] = (r * 0.45 + cr * 0.55) * lumW
        lumBuf[off + 1] = (g * 0.45 + cg * 0.55) * lumW
        lumBuf[off + 2] = (b * 0.45 + cb * 0.55) * lumW
        lumBuf[off + 3] = lumW * 255
      }
      const spreadBoost = 1 + (p.spread ?? 0) / 100
      const blurred = separableBlurRgba(lumBuf, width, height, Math.max(1, radius), pixelated)
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const blurredW = (blurred[off + 3] ?? 0) / 255
        const rawGlowA = clampUnit(blurredW * spreadBoost)
        let weight = evalFalloff(rawGlowA, p.falloff) * intensity * opacity * 0.72
        if (pixelated) weight = quantizeStep(weight, 4)
        if (weight <= 0.002) continue
        const denom = Math.max(0.001, blurredW)
        compositeOverlayPixel(
          out,
          off,
          Math.min(255, (blurred[off] ?? 0) / denom),
          Math.min(255, (blurred[off + 1] ?? 0) / denom),
          Math.min(255, (blurred[off + 2] ?? 0) / denom),
          weight,
          effect.blendMode,
        )
      }
      return out
    }

    case 'bloom': {
      const thresh = p.threshold ?? 150
      const bright = new Float32Array(n * 4)
      for (let i = 0; i < n; i += 1) {
        const off = i * 4
        const a = (input[off + 3] ?? 0) / 255
        if (a <= 0) continue
        const r = input[off] ?? 0
        const g = input[off + 1] ?? 0
        const b = input[off + 2] ?? 0
        const lum = effectBrightness(r, g, b)
        if (lum <= thresh) continue
        const excess = ((lum - thresh) / Math.max(1, 255 - thresh)) * a
        bright[off] = (r * 0.65 + cr * 0.35) * excess
        bright[off + 1] = (g * 0.65 + cg * 0.35) * excess
        bright[off + 2] = (b * 0.65 + cb * 0.35) * excess
        bright[off + 3] = excess * 255
      }
      const tight = separableBlurRgba(bright, width, height, Math.max(1, Math.round(radius * 0.5)), pixelated)
      const wide = separableBlurRgba(bright, width, height, Math.max(2, radius), pixelated)
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const blurredW = ((tight[off + 3] ?? 0) * 0.55 + (wide[off + 3] ?? 0) * 0.45) / 255
        const w = clampUnit(blurredW)
        let alpha = evalFalloff(w, p.falloff) * intensity * opacity * 0.85
        if (pixelated) alpha = quantizeStep(alpha, 3)
        if (alpha <= 0.002) continue
        const denom = Math.max(0.001, blurredW)
        const rr = ((tight[off] ?? 0) * 0.55 + (wide[off] ?? 0) * 0.45) / denom
        const gg = ((tight[off + 1] ?? 0) * 0.55 + (wide[off + 1] ?? 0) * 0.45) / denom
        const bb = ((tight[off + 2] ?? 0) * 0.55 + (wide[off + 2] ?? 0) * 0.45) / denom
        compositeOverlayPixel(out, off, rr, gg, bb, alpha, effect.blendMode)
      }
      return out
    }

    case 'inner-glow': {
      const alphaMask = buildAlphaMask(input)
      const distOut = computeDistanceField(alphaMask, width, height, 0)
      const rad = Math.max(1, radius)
      const choke = clampUnit((p.spread ?? 0) / 100) * 0.6
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const fgA = (input[off + 3] ?? 0) / 255
        if (fgA <= 0.02) continue
        const d = distOut[i] ?? 9999
        if (d > rad + 0.5) continue
        const dEffective = pixelated ? Math.ceil(d) : d
        const rawT = clampUnit(1 - Math.max(0, dEffective - 1) / rad)
        const choked = clampUnit((rawT + choke) / Math.max(0.1, 1 - choke))
        let w = evalFalloff(choked, p.falloff) * intensity * opacity * fgA
        if (pixelated) w = quantizeStep(w, 3)
        compositeOverlayPixel(out, off, cr, cg, cb, w, effect.blendMode)
      }
      return out
    }

    case 'outer-glow': {
      const alphaMask = buildAlphaMask(input)
      const distIn = computeDistanceField(alphaMask, width, height, 1)
      const rad = Math.max(1, radius)
      const spreadNorm = clampUnit((p.spread ?? 0) / 100) * rad * 0.65
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        if ((input[off + 3] ?? 0) >= 245) continue
        const d = distIn[i] ?? 9999
        if (d <= 0.001 || d > rad) continue
        const dStep = pixelated ? Math.round(d) : d
        const adj = Math.max(0, dStep - spreadNorm)
        const normT = clampUnit(1 - adj / Math.max(1, rad - spreadNorm))
        let w = evalFalloff(normT, p.falloff) * intensity * opacity * (1 - (input[off + 3] ?? 0) / 255)
        if (pixelated) w = quantizeStep(w, 4)
        compositeOverlayPixel(out, off, cr, cg, cb, w, effect.blendMode)
      }
      return out
    }

    case 'light-beam': {
      const ox = ((p.positionX ?? 25) / 100) * width
      const oy = ((p.positionY ?? 12) / 100) * height
      const radAngle = ((p.angle ?? 55) * Math.PI) / 180
      const dx = Math.cos(radAngle)
      const dy = Math.sin(radAngle)
      const beamLen = Math.max(4, ((p.length ?? 85) / 100) * Math.hypot(width, height))
      const waist = Math.max(1, radius * 0.5)
      const coneSpread = Math.tan(((p.spread ?? 32) * Math.PI) / 360)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const sx = pixelated ? Math.floor(x) + 0.5 : x + 0.5
          const sy = pixelated ? Math.floor(y) + 0.5 : y + 0.5
          const vx = sx - ox
          const vy = sy - oy
          const proj = vx * dx + vy * dy
          if (proj < -1 || proj > beamLen) continue
          const perp = Math.abs(-vx * dy + vy * dx)
          const halfWidth = waist + Math.max(0, proj) * coneSpread
          if (perp > halfWidth) continue
          const alongT = clampUnit(1 - Math.max(0, proj) / beamLen)
          const radialT = clampUnit(1 - perp / Math.max(0.5, halfWidth))
          let beamStrength = evalFalloff(alongT * radialT, p.falloff) * intensity * opacity * 0.78
          if (pixelated) {
            const bands = 4
            beamStrength = quantizeStep(beamStrength - bayer2x2(x, y) * 0.14, bands)
          }
          if (beamStrength <= 0.002) continue
          compositeOverlayPixel(out, i * 4, cr, cg, cb, beamStrength, effect.blendMode)
        }
      }
      return out
    }

    case 'light-streak': {
      const radAngle = ((p.angle ?? 0) * Math.PI) / 180
      const dirX = Math.cos(radAngle)
      const dirY = Math.sin(radAngle)
      const perpX = -dirY
      const perpY = dirX
      const len = Math.max(2, Math.round(p.length ?? 20))
      const thick = Math.max(1, Math.round(Math.max(1, radius) * 0.5))
      const thresh = p.threshold ?? 145
      const streakBuf = new Float32Array(n * 4)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          const off = i * 4
          const a = (input[off + 3] ?? 0) / 255
          if (a <= 0.05) continue
          const lum = effectBrightness(input[off] ?? 0, input[off + 1] ?? 0, input[off + 2] ?? 0)
          if (lum < thresh) continue
          const srcPower = ((lum - thresh) / Math.max(1, 255 - thresh)) * a
          for (let s = -len; s <= len; s += 1) {
            const dAlong = Math.abs(s) / len
            const wAlong = evalFalloff(1 - dAlong, p.falloff)
            if (wAlong <= 0.01) continue
            for (let t = -thick; t <= thick; t += 1) {
              const dPerp = Math.abs(t) / Math.max(1, thick + 0.5)
              const wPerp = 1 - dPerp * 0.85
              const tx = Math.round(x + dirX * s + perpX * t)
              const ty = Math.round(y + dirY * s + perpY * t)
              if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue
              const ti = (ty * width + tx) * 4
              const contrib = srcPower * wAlong * wPerp
              if (contrib > (streakBuf[ti + 3] ?? 0)) {
                streakBuf[ti] = cr
                streakBuf[ti + 1] = cg
                streakBuf[ti + 2] = cb
                streakBuf[ti + 3] = contrib
              }
            }
          }
        }
      }
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        let a = clampUnit((streakBuf[i * 4 + 3] ?? 0) * intensity * opacity)
        if (pixelated) a = quantizeStep(a, 4)
        if (a <= 0.002) continue
        compositeOverlayPixel(out, i * 4, cr, cg, cb, a, effect.blendMode)
      }
      return out
    }

    case 'light-trail': {
      const radAngle = ((p.angle ?? 200) * Math.PI) / 180
      const dirX = Math.cos(radAngle)
      const dirY = Math.sin(radAngle)
      const startOffset = Math.max(0, Math.round(p.distance ?? 0))
      const steps = Math.max(2, Math.round(p.length ?? 18))
      const trailA = new Float32Array(n)
      const trailT = new Float32Array(n)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const off = (y * width + x) * 4
          const srcA = (input[off + 3] ?? 0) / 255
          if (srcA <= 0.08) continue
          for (let k = 1; k <= steps; k += 1) {
            const distFromSrc = startOffset + k
            const tx = Math.round(x + dirX * distFromSrc)
            const ty = Math.round(y + dirY * distFromSrc)
            if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue
            const ti = ty * width + tx
            const tNorm = k / steps
            const decay = evalFalloff(1 - tNorm, p.falloff) * srcA
            if (decay > (trailA[ti] ?? 0)) {
              trailA[ti] = decay
              trailT[ti] = tNorm
            }
          }
        }
      }
      if (!pixelated && radius > 1) {
        // Lightly soften perpendicular wake in smooth mode with premultiplied alpha so empty pixels stay clean
        const trailRgba = new Float32Array(n * 4)
        for (let i = 0; i < n; i += 1) {
          const a = trailA[i] ?? 0
          if (a <= 0.001) continue
          const t = trailT[i] ?? 0
          trailRgba[i * 4] = (cr + (sr - cr) * t) * a
          trailRgba[i * 4 + 1] = (cg + (sg - cg) * t) * a
          trailRgba[i * 4 + 2] = (cb + (sb - cb) * t) * a
          trailRgba[i * 4 + 3] = a * 255
        }
        const soft = separableBlurRgba(trailRgba, width, height, Math.min(2, Math.round(radius * 0.4)), false)
        for (let i = 0; i < n; i += 1) {
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          const softW = (soft[off + 3] ?? 0) / 255
          const weight = clampUnit(softW * intensity * opacity * (1 - (input[off + 3] ?? 0) / 510))
          if (weight <= 0.002) continue
          const denom = Math.max(0.001, softW)
          compositeOverlayPixel(
            out,
            off,
            Math.min(255, (soft[off] ?? 0) / denom),
            Math.min(255, (soft[off + 1] ?? 0) / denom),
            Math.min(255, (soft[off + 2] ?? 0) / denom),
            weight,
            effect.blendMode,
          )
        }
      } else {
        for (let i = 0; i < n; i += 1) {
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          const t = trailT[i] ?? 0
          let weight = clampUnit((trailA[i] ?? 0) * intensity * opacity)
          if (pixelated) weight = quantizeStep(weight, 4)
          if (weight <= 0.002) continue
          compositeOverlayPixel(
            out,
            off,
            cr + (sr - cr) * t,
            cg + (sg - cg) * t,
            cb + (sb - cb) * t,
            weight,
            effect.blendMode,
          )
        }
      }
      return out
    }

    case 'neon-line': {
      // Edge / stroke ridge detection -> intense inner core + vivid neon outer tube halo
      const coreMask = new Uint8Array(n)
      const edgeEnergy = new Float32Array(n)
      const thresh = p.threshold ?? 90
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          const off = i * 4
          const a = input[off + 3] ?? 0
          if (a < 32) continue
          const lum = effectBrightness(input[off] ?? 0, input[off + 1] ?? 0, input[off + 2] ?? 0)
          const lLeft = x > 0 ? (input[(i - 1) * 4 + 3] ?? 0) : 0
          const lRight = x + 1 < width ? (input[(i + 1) * 4 + 3] ?? 0) : 0
          const lUp = y > 0 ? (input[(i - width) * 4 + 3] ?? 0) : 0
          const lDown = y + 1 < height ? (input[(i + width) * 4 + 3] ?? 0) : 0
          const isBoundary = lLeft < 64 || lRight < 64 || lUp < 64 || lDown < 64
          if (isBoundary || lum >= thresh) {
            const aNorm = clampUnit(a / 255)
            coreMask[i] = 1
            edgeEnergy[i] = isBoundary
              ? aNorm
              : clampUnit(((lum - thresh) / Math.max(1, 255 - thresh)) * aNorm)
          }
        }
      }
      const dist = computeDistanceField(coreMask, width, height, 1)
      const rad = Math.max(1, radius)
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        if (coreMask[i] === 1) {
          // Hot inner core (secondColor mixed toward crisp bright core), scaled by AA alpha
          const aNorm = clampUnit((input[off + 3] ?? 0) / 255)
          const e = Math.min(aNorm, Math.max(0.55 * aNorm, edgeEnergy[i] ?? 0.6 * aNorm))
          compositeOverlayPixel(
            out,
            off,
            sr * 0.75 + cr * 0.25,
            sg * 0.75 + cg * 0.25,
            sb * 0.75 + cb * 0.25,
            clampUnit(e * opacity * Math.min(1, intensity * 0.85)),
            effect.blendMode,
          )
          continue
        }
        const d = dist[i] ?? 9999
        if (d > rad) continue
        const dVal = pixelated ? Math.round(d) : d
        let halo = evalFalloff(clampUnit(1 - dVal / rad), p.falloff ?? 'inverse-square')
        halo *= intensity * opacity * (1 + (p.spread ?? 0) / 160)
        if (pixelated) halo = quantizeStep(halo, 3)
        compositeOverlayPixel(out, off, cr, cg, cb, halo, effect.blendMode)
      }
      return out
    }

    case 'light-rays': {
      const ox = ((p.positionX ?? 50) / 100) * width
      const oy = ((p.positionY ?? 15) / 100) * height
      const rayCount = Math.max(1, Math.round(p.frequency ?? 8))
      const maxLen = Math.max(8, ((p.length ?? 75) / 100) * Math.hypot(width, height))
      const maxSamples = options.quality === 'draft' ? 14 : 36
      const samples = Math.min(maxSamples, Math.max(6, Math.round(maxLen * 0.45)))
      let hasTransparentAreas = false
      for (let i = 0; i < n; i += 1) {
        if ((input[i * 4 + 3] ?? 0) < 245) {
          hasTransparentAreas = true
          break
        }
      }
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const vx = x + 0.5 - ox
          const vy = y + 0.5 - oy
          const dist = Math.hypot(vx, vy)
          if (dist > maxLen) continue
          const ang = Math.atan2(vy, vx)
          const angularBand = 0.5 + 0.5 * Math.cos(ang * rayCount)
          // March back toward light source; foreground silhouettes (or dark shapes on opaque canvas) cast volumetric shadows
          let transmission = 1
          for (let s = 1; s <= samples; s += 1) {
            const frac = s / (samples + 1)
            const sx = Math.round(ox + vx * frac)
            const sy = Math.round(oy + vy * frac)
            if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
              const sOff = (sy * width + sx) * 4
              const occl = hasTransparentAreas
                ? (input[sOff + 3] ?? 0) / 255
                : Math.max(0, 1 - luminance(input[sOff] ?? 0, input[sOff + 1] ?? 0, input[sOff + 2] ?? 0) / 96)
              transmission *= 1 - occl * 0.22
              if (transmission < 0.08) break
            }
          }
          const radialFade = evalFalloff(clampUnit(1 - dist / maxLen), p.falloff)
          let rayVal = radialFade * (0.35 + 0.65 * angularBand) * transmission * intensity * opacity * 0.72
          if (pixelated) {
            rayVal = quantizeStep(rayVal - bayer2x2(x, y) * 0.12, 4)
          }
          if (rayVal <= 0.002) continue
          compositeOverlayPixel(out, i * 4, cr, cg, cb, rayVal, effect.blendMode)
        }
      }
      return out
    }

    case 'lens-flare': {
      const fx = ((p.positionX ?? 30) / 100) * width
      const fy = ((p.positionY ?? 25) / 100) * height
      const cx = width * 0.5
      const cy = height * 0.5
      const scaleFactor = (p.scale ?? 100) / 100
      const mainR = Math.max(2, radius * scaleFactor)
      const ghostCount = Math.max(1, Math.round(p.frequency ?? 5))
      const axisAngle = ((p.angle ?? 35) * Math.PI) / 180
      const cosA = Math.cos(axisAngle)
      const sinA = Math.sin(axisAngle)
      const ghosts: { x: number; y: number; r: number; t: number }[] = []
      for (let g = 1; g <= ghostCount; g += 1) {
        const k = (g / ghostCount) * 1.85 - 0.3
        ghosts.push({
          x: fx + (cx - fx) * k,
          y: fy + (cy - fy) * k,
          r: Math.max(1.5, mainR * (0.28 + ((g % 3) + 1) * 0.16)),
          t: g / ghostCount,
        })
      }
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const vx = x + 0.5 - fx
          const vy = y + 0.5 - fy
          const dMain = Math.hypot(vx, vy)
          let flareStrength = 0
          let mixT = 0
          if (dMain <= mainR * 2.2) {
            const core = Math.exp(-dMain / Math.max(1, mainR * 0.35))
            const rx = vx * cosA + vy * sinA
            const ry = -vx * sinA + vy * cosA
            const spike =
              Math.max(
                Math.exp(-Math.abs(rx) * 1.15) * Math.exp(-Math.abs(ry) / Math.max(1.5, mainR * 1.1)),
                Math.exp(-Math.abs(ry) * 1.15) * Math.exp(-Math.abs(rx) / Math.max(1.5, mainR * 1.1)),
              ) * 0.85
            flareStrength = Math.max(flareStrength, Math.min(1, core + spike))
          }
          for (const g of ghosts) {
            const dg = Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y)
            if (dg <= g.r) {
              const ring = Math.abs(dg - g.r * 0.72) < Math.max(0.9, g.r * 0.25) ? 0.48 : 0.22
              const gVal = ring * (1 - dg / (g.r * 1.1))
              if (gVal > flareStrength) {
                flareStrength = gVal
                mixT = g.t
              }
            }
          }
          let finalA = clampUnit(flareStrength * intensity * opacity * 0.85)
          if (pixelated) finalA = quantizeStep(finalA, 4)
          if (finalA <= 0.002) continue
          compositeOverlayPixel(
            out,
            i * 4,
            cr + (sr - cr) * mixT,
            cg + (sg - cg) * mixT,
            cb + (sb - cb) * mixT,
            finalA,
            effect.blendMode,
          )
        }
      }
      return out
    }

    case 'emissive': {
      const thresh = p.threshold ?? 135
      const boost = Math.max(0, (p.scale ?? 135) / 100 - 0.45)
      const emitMap = new Float32Array(n * 4)
      for (let i = 0; i < n; i += 1) {
        const off = i * 4
        const a = (input[off + 3] ?? 0) / 255
        if (a <= 0.05) continue
        const r = input[off] ?? 0
        const g = input[off + 1] ?? 0
        const b = input[off + 2] ?? 0
        const lum = effectBrightness(r, g, b)
        if (lum < thresh) continue
        const emissiveWeight = ((lum - thresh) / Math.max(1, 255 - thresh)) * a
        emitMap[off] = (r * 0.4 + cr * 0.6) * emissiveWeight
        emitMap[off + 1] = (g * 0.4 + cg * 0.6) * emissiveWeight
        emitMap[off + 2] = (b * 0.4 + cb * 0.6) * emissiveWeight
        emitMap[off + 3] = emissiveWeight * 255
        if (!mask || (mask[i] ?? 0) > 0) {
          // Self-illuminate emissive core surface pixels
          out[off] = clampByte(r + (cr * 0.55 + r * 0.45) * emissiveWeight * boost * opacity)
          out[off + 1] = clampByte(g + (cg * 0.55 + g * 0.45) * emissiveWeight * boost * opacity)
          out[off + 2] = clampByte(b + (cb * 0.55 + b * 0.45) * emissiveWeight * boost * opacity)
        }
      }
      const spilled = separableBlurRgba(emitMap, width, height, Math.max(1, radius), pixelated)
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const spillW = (spilled[off + 3] ?? 0) / 255
        let spillA = evalFalloff(clampUnit(spillW), p.falloff) * intensity * opacity * 0.68
        if (pixelated) spillA = quantizeStep(spillA, 3)
        if (spillA <= 0.002) continue
        const denom = Math.max(0.001, spillW)
        compositeOverlayPixel(
          out,
          off,
          Math.min(255, (spilled[off] ?? 0) / denom),
          Math.min(255, (spilled[off + 1] ?? 0) / denom),
          Math.min(255, (spilled[off + 2] ?? 0) / denom),
          spillA,
          effect.blendMode,
        )
      }
      return out
    }

    case 'drop-shadow':
    case 'soft-shadow': {
      const isSoft = effect.type === 'soft-shadow'
      const radAngle = ((p.angle ?? 135) * Math.PI) / 180
      const dist = (p.distance ?? (isSoft ? 5 : 4)) * draftScale
      const ox = Math.round(Math.cos(radAngle) * dist)
      const oy = Math.round(Math.sin(radAngle) * dist)
      const blurRad = Math.max(isSoft ? 2 : 0, Math.round((p.blur ?? (isSoft ? 8 : 3)) * draftScale))
      const shadowRgba = new Float32Array(n * 4)
      const spreadRatio = clampUnit((p.spread ?? 0) / 100)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const sx = x - ox
          const sy = y - oy
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue
          const srcA = (input[(sy * width + sx) * 4 + 3] ?? 0) / 255
          if (srcA <= 0.01) continue
          const dOff = (y * width + x) * 4
          shadowRgba[dOff + 3] = srcA * 255
        }
      }
      const processed =
        blurRad > 0
          ? separableBlurRgba(shadowRgba, width, height, blurRad, pixelated)
          : shadowRgba
      const alphas = new Float32Array(n)
      for (let i = 0; i < n; i += 1) {
        const y = Math.floor(i / width)
        const x = i - y * width
        let a = clampUnit((processed[i * 4 + 3] ?? 0) / 255)
        if (spreadRatio > 0) a = clampUnit(a * (1 + spreadRatio * 1.4))
        a *= opacity * (isSoft ? 0.88 : 1)
        if (pixelated && isSoft) {
          a = a > bayer2x2(x, y) ? quantizeStep(a, 2) : 0
        } else if (pixelated) {
          a = a >= 0.38 ? opacity : 0
        }
        alphas[i] = a
      }
      compositeShadowBehind(input, out, cr, cg, cb, alphas, mask)
      return out
    }

    case 'inner-shadow': {
      const radAngle = ((p.angle ?? 135) * Math.PI) / 180
      const dist = Math.max(1, (p.distance ?? 3) * draftScale)
      const ox = Math.round(Math.cos(radAngle) * dist)
      const oy = Math.round(Math.sin(radAngle) * dist)
      const blurRad = Math.max(0, Math.round((p.blur ?? 2) * draftScale))
      const invRgba = new Float32Array(n * 4)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          const sx = x - ox
          const sy = y - oy
          const shiftedOpaque =
            sx >= 0 && sy >= 0 && sx < width && sy < height
              ? (input[(sy * width + sx) * 4 + 3] ?? 0) / 255
              : 0
          invRgba[i * 4 + 3] = (1 - shiftedOpaque) * 255
        }
      }
      const blurred =
        blurRad > 0 ? separableBlurRgba(invRgba, width, height, blurRad, pixelated) : invRgba
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const fgA = (input[off + 3] ?? 0) / 255
        if (fgA <= 0.02) continue
        let shA = clampUnit((blurred[off + 3] ?? 0) / 255) * opacity * fgA
        if (pixelated) shA = shA >= 0.42 ? opacity * fgA : 0
        if (shA <= 0.002) continue
        out[off] = clampByte((out[off] ?? 0) * (1 - shA) + cr * shA)
        out[off + 1] = clampByte((out[off + 1] ?? 0) * (1 - shA) + cg * shA)
        out[off + 2] = clampByte((out[off + 2] ?? 0) * (1 - shA) + cb * shA)
      }
      return out
    }

    case 'hard-shadow': {
      const radAngle = ((p.angle ?? 135) * Math.PI) / 180
      const dist = Math.max(1, Math.round((p.distance ?? 3) * draftScale))
      const steps = Math.max(1, Math.round(p.frequency ?? 1))
      const alphas = new Float32Array(n)
      for (let step = 1; step <= steps; step += 1) {
        const d = Math.max(1, Math.round((dist * step) / steps))
        const ox = Math.round(Math.cos(radAngle) * d)
        const oy = Math.round(Math.sin(radAngle) * d)
        const stepOpacity = opacity * (1 - (step - 1) / (steps + 0.5))
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const sx = x - ox
            const sy = y - oy
            if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue
            const srcA = (input[(sy * width + sx) * 4 + 3] ?? 0) / 255
            const solid = pixelated ? (srcA >= 0.5 ? 1 : 0) : clampUnit(srcA)
            const candidate = solid * stepOpacity
            const di = y * width + x
            if (candidate > (alphas[di] ?? 0)) alphas[di] = candidate
          }
        }
      }
      compositeShadowBehind(input, out, cr, cg, cb, alphas, mask)
      return out
    }

    case 'pixelated-glow': {
      const alphaMask = buildAlphaMask(input)
      const distIn = computeDistanceField(alphaMask, width, height, 1)
      const rad = Math.max(1, radius)
      const bands = Math.max(2, Math.round(p.frequency ?? 3))
      const spreadNorm = clampUnit((p.spread ?? 20) / 100) * 0.4
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          // Discrete integer Chebyshev/Euclidean step glow
          const d = Math.floor(distIn[i] ?? 9999)
          if (d <= 0 || d > rad) continue
          const t = clampUnit(1 - d / (rad + 1))
          const boosted = clampUnit(t + spreadNorm)
          const stepVal = Math.ceil(boosted * bands) / bands
          const w = clampUnit(stepVal * intensity * opacity * 0.8)
          if (w <= 0.002) continue
          compositeOverlayPixel(out, off, cr, cg, cb, w, effect.blendMode)
        }
      }
      return out
    }

    case 'color-glow': {
      const colorSrc = new Float32Array(n * 4)
      for (let i = 0; i < n; i += 1) {
        const off = i * 4
        const a = (input[off + 3] ?? 0) / 255
        if (a <= 0.01) continue
        colorSrc[off] = cr * a
        colorSrc[off + 1] = cg * a
        colorSrc[off + 2] = cb * a
        colorSrc[off + 3] = a * 255
      }
      const blurred = separableBlurRgba(colorSrc, width, height, Math.max(1, radius), pixelated)
      const spreadGain = 1 + (p.spread ?? 20) / 100
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        let w = evalFalloff(clampUnit(((blurred[off + 3] ?? 0) / 255) * spreadGain), p.falloff) * intensity * opacity * 0.78
        if (pixelated) w = quantizeStep(w, 4)
        compositeOverlayPixel(out, off, cr, cg, cb, w, effect.blendMode)
      }
      return out
    }

    case 'gradient-glow': {
      const alphaMask = buildAlphaMask(input)
      const distIn = computeDistanceField(alphaMask, width, height, 1)
      const rad = Math.max(1, radius)
      const ang = ((p.angle ?? 45) * Math.PI) / 180
      const dx = Math.cos(ang)
      const dy = Math.sin(ang)
      const maxSpan = Math.max(1, Math.hypot(width, height))
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const d = pixelated ? Math.round(distIn[i] ?? 9999) : (distIn[i] ?? 9999)
          if (d <= 0.001 || d > rad) continue
          const radialT = clampUnit(d / rad)
          const dirT = clampUnit(0.5 + (((x - width * 0.5) * dx + (y - height * 0.5) * dy) / maxSpan))
          const gradT = pixelated
            ? Math.round(clampUnit(radialT * 0.7 + dirT * 0.3) * 3) / 3
            : clampUnit(radialT * 0.7 + dirT * 0.3)
          let w = evalFalloff(1 - radialT, p.falloff) * intensity * opacity * (1 + (p.spread ?? 0) / 200)
          if (pixelated) w = quantizeStep(w, 4)
          compositeOverlayPixel(
            out,
            i * 4,
            cr + (sr - cr) * gradT,
            cg + (sg - cg) * gradT,
            cb + (sb - cb) * gradT,
            w,
            effect.blendMode,
          )
        }
      }
      return out
    }

    case 'gradient': {
      const gradType = p.gradientType ?? 'linear'
      const ox = ((p.positionX ?? 50) / 100) * width
      const oy = ((p.positionY ?? 50) / 100) * height
      const ang = ((p.angle ?? 135) * Math.PI) / 180
      const dx = Math.cos(ang)
      const dy = Math.sin(ang)
      const scaleRatio = Math.max(0.1, (p.scale ?? 100) / 100)
      const halfProjSpan = Math.max(1, (Math.abs(dx) * width + Math.abs(dy) * height) * 0.5 * scaleRatio)
      const radialSpan = Math.max(1, Math.hypot(width, height) * 0.5 * scaleRatio)
      const bands = Math.max(2, Math.round(p.frequency ?? 5))

      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          const aByte = input[off + 3] ?? 0
          if (aByte === 0) continue

          const vx = x + 0.5 - ox
          const vy = y + 0.5 - oy
          let t: number
          if (gradType === 'radial') {
            t = clampUnit(Math.hypot(vx, vy) / radialSpan)
          } else if (gradType === 'reflected') {
            t = clampUnit(Math.abs(vx * dx + vy * dy) / halfProjSpan)
          } else {
            t = clampUnit(0.5 + (vx * dx + vy * dy) / (halfProjSpan * 2))
          }

          if (pixelated) {
            t = bands <= 1 ? Math.round(t) : Math.round(t * (bands - 1)) / (bands - 1)
          }

          const gr = cr + (sr - cr) * t
          const gg = cg + (sg - cg) * t
          const gb = cb + (sb - cb) * t

          const dr = input[off] ?? 0
          const dg = input[off + 1] ?? 0
          const db = input[off + 2] ?? 0
          let outR = gr
          let outG = gg
          let outB = gb

          if (effect.blendMode === 'add') {
            outR = clampByte(dr + gr * opacity)
            outG = clampByte(dg + gg * opacity)
            outB = clampByte(db + gb * opacity)
          } else if (effect.blendMode === 'screen') {
            const srCol = 255 - ((255 - dr) * (255 - gr)) / 255
            const sgCol = 255 - ((255 - dg) * (255 - gg)) / 255
            const sbCol = 255 - ((255 - db) * (255 - gb)) / 255
            outR = clampByte(dr + (srCol - dr) * opacity)
            outG = clampByte(dg + (sgCol - dg) * opacity)
            outB = clampByte(db + (sbCol - db) * opacity)
          } else if (effect.blendMode === 'multiply') {
            const mr = (dr * gr) / 255
            const mg = (dg * gg) / 255
            const mb = (db * gb) / 255
            outR = clampByte(dr + (mr - dr) * opacity)
            outG = clampByte(dg + (mg - dg) * opacity)
            outB = clampByte(db + (mb - db) * opacity)
          } else if (effect.blendMode === 'overlay') {
            const ch = (base: number, top: number) =>
              base < 128 ? (2 * base * top) / 255 : 255 - (2 * (255 - base) * (255 - top)) / 255
            outR = clampByte(dr + (ch(dr, gr) - dr) * opacity)
            outG = clampByte(dg + (ch(dg, gg) - dg) * opacity)
            outB = clampByte(db + (ch(db, gb) - db) * opacity)
          } else {
            outR = clampByte(dr + (gr - dr) * opacity)
            outG = clampByte(dg + (gg - dg) * opacity)
            outB = clampByte(db + (gb - db) * opacity)
          }

          out[off] = outR
          out[off + 1] = outG
          out[off + 2] = outB
          out[off + 3] = aByte
        }
      }
      return out
    }

    case 'chromatic-glow': {
      const shift = Math.max(1, Math.round(p.chromatic ?? 3))
      const ang = ((p.angle ?? 0) * Math.PI) / 180
      const sx = Math.round(Math.cos(ang) * shift)
      const sy = Math.round(Math.sin(ang) * shift)
      const srcField = new Float32Array(n * 4)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          const rx = Math.max(0, Math.min(width - 1, x + sx))
          const ry = Math.max(0, Math.min(height - 1, y + sy))
          const bx = Math.max(0, Math.min(width - 1, x - sx))
          const by = Math.max(0, Math.min(height - 1, y - sy))
          const aR = (input[(ry * width + rx) * 4 + 3] ?? 0) / 255
          const aG = (input[i * 4 + 3] ?? 0) / 255
          const aB = (input[(by * width + bx) * 4 + 3] ?? 0) / 255
          const off = i * 4
          srcField[off] = (sr * 0.65 + 255 * 0.35) * aR
          srcField[off + 1] = ((cg + sg) * 0.5) * aG
          srcField[off + 2] = (cb * 0.65 + 255 * 0.35) * aB
          srcField[off + 3] = Math.max(aR, aG, aB) * 255
        }
      }
      const blurred = separableBlurRgba(srcField, width, height, Math.max(1, radius), pixelated)
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const blurW = (blurred[off + 3] ?? 0) / 255
        let w = clampUnit(blurW * intensity * opacity * 0.72)
        if (pixelated) w = quantizeStep(w, 4)
        if (w <= 0.002) continue
        const denom = Math.max(0.001, blurW)
        compositeOverlayPixel(
          out,
          off,
          Math.min(255, (blurred[off] ?? 0) / denom),
          Math.min(255, (blurred[off + 1] ?? 0) / denom),
          Math.min(255, (blurred[off + 2] ?? 0) / denom),
          w,
          effect.blendMode,
        )
      }
      return out
    }

    case 'light-diffusion': {
      const thresh = p.threshold ?? 115
      const veil = new Float32Array(n * 4)
      for (let i = 0; i < n; i += 1) {
        const off = i * 4
        const a = (input[off + 3] ?? 0) / 255
        if (a <= 0.01) continue
        const r = input[off] ?? 0
        const g = input[off + 1] ?? 0
        const b = input[off + 2] ?? 0
        const lum = effectBrightness(r, g, b)
        const gate = lum >= thresh ? 0.35 + ((lum - thresh) / Math.max(1, 255 - thresh)) * 0.65 : 0.12 * (lum / Math.max(1, thresh))
        veil[off] = (r * 0.7 + cr * 0.3) * gate * a
        veil[off + 1] = (g * 0.7 + cg * 0.3) * gate * a
        veil[off + 2] = (b * 0.7 + cb * 0.3) * gate * a
        veil[off + 3] = gate * a * 255
      }
      const blurR = Math.max(0, Math.round((p.blur ?? radius) * draftScale))
      const mist = blurR > 0 ? separableBlurRgba(veil, width, height, blurR, pixelated) : veil
      for (let i = 0; i < n; i += 1) {
        if (mask && (mask[i] ?? 0) === 0) continue
        const off = i * 4
        const mistW = (mist[off + 3] ?? 0) / 255
        let w = clampUnit(mistW * intensity * opacity * 0.62)
        if (pixelated) w = quantizeStep(w, 4)
        if (w <= 0.002) continue
        const denom = Math.max(0.001, mistW)
        compositeOverlayPixel(
          out,
          off,
          Math.min(255, (mist[off] ?? 0) / denom),
          Math.min(255, (mist[off + 1] ?? 0) / denom),
          Math.min(255, (mist[off + 2] ?? 0) / denom),
          w,
          effect.blendMode,
        )
      }
      return out
    }

    case 'crt': {
      const chroma = Math.max(0, Math.round(p.chromatic ?? 1))
      const scanFactor = 1 - clampUnit((p.scanlineOpacity ?? 28) / 100)
      for (let y = 0; y < height; y += 1) {
        const lineFactor = (y & 1) === 1 ? scanFactor : 1
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          if ((input[off + 3] ?? 0) === 0) continue
          const rX = Math.max(0, x - chroma)
          const bX = Math.min(width - 1, x + chroma)
          const r = input[(y * width + rX) * 4] ?? 0
          const g = input[off + 1] ?? 0
          const b = input[(y * width + bX) * 4 + 2] ?? 0
          out[off] = clampByte(r * lineFactor)
          out[off + 1] = clampByte(g * lineFactor)
          out[off + 2] = clampByte(b * lineFactor)
        }
      }
      return out
    }

    case 'vignette': {
      const cx = (width - 1) / 2
      const cy = (height - 1) / 2
      const maxD = Math.hypot(cx, cy) || 1
      const innerR = clampUnit((p.radius ?? 68) / 100)
      const strength = clampUnit(p.intensity / 100)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          if ((input[off + 3] ?? 0) === 0) continue
          const dNorm = Math.hypot(x - cx, y - cy) / maxD
          if (dNorm <= innerR) continue
          const t = clampUnit((dNorm - innerR) / Math.max(0.05, 1 - innerR))
          const dark = clampUnit(1 - t * t * strength)
          out[off] = clampByte((out[off] ?? 0) * dark + cr * (1 - dark))
          out[off + 1] = clampByte((out[off + 1] ?? 0) * dark + cg * (1 - dark))
          out[off + 2] = clampByte((out[off + 2] ?? 0) * dark + cb * (1 - dark))
        }
      }
      return out
    }

    case 'round-pixel': {
      const roundScale = clampUnit((p.roundness ?? 55) / 100)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x
          if (mask && (mask[i] ?? 0) === 0) continue
          const off = i * 4
          const a = input[off + 3] ?? 0
          if (a === 0) continue
          const leftA = x > 0 ? (input[(y * width + x - 1) * 4 + 3] ?? 0) : 0
          const rightA = x + 1 < width ? (input[(y * width + x + 1) * 4 + 3] ?? 0) : 0
          const upA = y > 0 ? (input[((y - 1) * width + x) * 4 + 3] ?? 0) : 0
          const downA = y + 1 < height ? (input[((y + 1) * width + x) * 4 + 3] ?? 0) : 0
          const emptyNeighbors =
            (leftA === 0 ? 1 : 0) +
            (rightA === 0 ? 1 : 0) +
            (upA === 0 ? 1 : 0) +
            (downA === 0 ? 1 : 0)
          if (emptyNeighbors >= 2) {
            out[off + 3] = Math.round(a * (1 - roundScale * 0.45))
          }
        }
      }
      return out
    }
  }
}
