import type { PaletteSwatchCoord, PaletteTextureData } from './types'

/**
 * Exact sRGB to linear RGB conversion matching Three.js SRGBToLinear.
 */
export function srgbChannelToLinear(c: number): number {
  return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4)
}

export function srgbBytesToLinearRgb(
  r: number,
  g: number,
  b: number,
): readonly [number, number, number] {
  return [
    srgbChannelToLinear(r / 255),
    srgbChannelToLinear(g / 255),
    srgbChannelToLinear(b / 255),
  ]
}

export function packRgbaKey(r: number, g: number, b: number, a: number): number {
  return (((r & 0xff) << 24) | ((g & 0xff) << 16) | ((b & 0xff) << 8) | (a & 0xff)) >>> 0
}

export function unpackRgbaKey(key: number): readonly [number, number, number, number] {
  return [(key >>> 24) & 0xff, (key >>> 16) & 0xff, (key >>> 8) & 0xff, key & 0xff] as const
}

/**
 * Builds a compact padded swatch texture (3x3 pixels per unique RGB color) so every greedy quad
 * maps to the exact texel center without bleeding and preserves 100% of greedy quad merging.
 * Note: Stored top-down (row 0 = top), matching Three.js DataTexture default `flipY = false`.
 */
export function buildPaletteSwatchTexture(colorKeys: Iterable<number>): PaletteTextureData {
  const uniqueRgbKeys: number[] = []
  const seenRgb = new Set<number>()

  for (const rgbaKey of colorKeys) {
    if (rgbaKey === 0) continue
    // Alpha goes on vertex color / material blend; palette texture encodes RGB cleanly
    const rgbKey = (rgbaKey & 0xffffff00) >>> 0
    if (!seenRgb.has(rgbKey)) {
      seenRgb.add(rgbKey)
      uniqueRgbKeys.push(rgbKey)
    }
  }
  uniqueRgbKeys.sort((a, b) => a - b)

  const colorCount = uniqueRgbKeys.length
  if (colorCount === 0) {
    const rgbaBytes = new Uint8ClampedArray(4)
    rgbaBytes[0] = 255
    rgbaBytes[1] = 255
    rgbaBytes[2] = 255
    rgbaBytes[3] = 255
    return {
      width: 1,
      height: 1,
      rgbaBytes,
      swatchByColorKey: new Map(),
      colorCount: 0,
    }
  }

  const cellSize = 3
  const cols = Math.min(64, Math.max(1, Math.ceil(Math.sqrt(colorCount))))
  const rows = Math.ceil(colorCount / cols)
  const width = cols * cellSize
  const height = rows * cellSize
  const rgbaBytes = new Uint8ClampedArray(width * height * 4)
  const swatchByRgb = new Map<number, PaletteSwatchCoord>()

  for (let i = 0; i < colorCount; i += 1) {
    const rgbKey = uniqueRgbKeys[i]!
    const [r, g, b] = unpackRgbaKey(rgbKey)
    const cellX = i % cols
    const cellY = Math.floor(i / cols)
    const basePx = cellX * cellSize
    const basePy = cellY * cellSize

    for (let dy = 0; dy < cellSize; dy += 1) {
      for (let dx = 0; dx < cellSize; dx += 1) {
        const px = basePx + dx
        const py = basePy + dy
        const off = (py * width + px) * 4
        rgbaBytes[off] = r
        rgbaBytes[off + 1] = g
        rgbaBytes[off + 2] = b
        rgbaBytes[off + 3] = 255
      }
    }

    const centerPx = basePx + 1
    const centerPy = basePy + 1
    swatchByRgb.set(rgbKey, {
      u: (centerPx + 0.5) / width,
      v: (centerPy + 0.5) / height,
      cellX,
      cellY,
    })
  }

  // Also map full RGBA keys directly for fast lookup during quad emission
  const swatchByColorKey = new Map<number, PaletteSwatchCoord>()
  for (const rgbaKey of colorKeys) {
    if (rgbaKey === 0) continue
    const coord = swatchByRgb.get((rgbaKey & 0xffffff00) >>> 0)
    if (coord) {
      swatchByColorKey.set(rgbaKey, coord)
    }
  }

  return {
    width,
    height,
    rgbaBytes,
    swatchByColorKey,
    colorCount,
  }
}
