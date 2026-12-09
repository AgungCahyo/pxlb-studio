/**
 * Exact sRGB to linear RGB conversion matching Three.js SRGBToLinear.
 *
 * c <= 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4)
 */
export function srgbToLinear(c: number): number {
  return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4)
}

export function srgbBytesToLinearRgb(r: number, g: number, b: number): readonly [number, number, number] {
  return [srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255)]
}

export function hexToRgb(
  hex: string | undefined,
  fallback: readonly [number, number, number] = [200, 200, 200],
): [number, number, number] {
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
