export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '')
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16)
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 }
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0')
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
    else if (max === gn) h = ((bn - rn) / d + 2) / 6
    else h = ((rn - gn) / d + 4) / 6
  }
  const s = max === 0 ? 0 : d / max
  return { h: Math.round(h * 360), s: Math.round(s * 100), v: Math.round(max * 100) }
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hn = ((h % 360) + 360) % 360
  const sn = Math.min(100, Math.max(0, s)) / 100
  const vn = Math.min(100, Math.max(0, v)) / 100
  const c = vn * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = vn - c
  let rn = 0
  let gn = 0
  let bn = 0
  if (hn < 60) [rn, gn, bn] = [c, x, 0]
  else if (hn < 120) [rn, gn, bn] = [x, c, 0]
  else if (hn < 180) [rn, gn, bn] = [0, c, x]
  else if (hn < 240) [rn, gn, bn] = [0, x, c]
  else if (hn < 300) [rn, gn, bn] = [x, 0, c]
  else [rn, gn, bn] = [c, 0, x]
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  }
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h /= 6
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) }
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hn = (((h % 360) + 360) % 360) / 360
  const sn = Math.min(100, Math.max(0, s)) / 100
  const ln = Math.min(100, Math.max(0, l)) / 100
  if (sn === 0) {
    const val = Math.round(ln * 255)
    return { r: val, g: val, b: val }
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn
  const p = 2 * ln - q
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  }
}

export function generateColorRamp(startHex: string, endHex: string, steps: number): string[] {
  const count = Math.max(2, Math.min(16, Math.round(steps)))
  const a = hexToRgb(startHex)
  const b = hexToRgb(endHex)
  const result: string[] = []
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1)
    result.push(
      rgbToHex(
        a.r + (b.r - a.r) * t,
        a.g + (b.g - a.g) * t,
        a.b + (b.b - a.b) * t,
      ),
    )
  }
  return result
}

export function sortPaletteColors(
  colors: readonly string[],
  mode: 'hue' | 'luminance' | 'chroma',
): string[] {
  if (colors.length <= 2) return [...colors]
  const [paper, ...rest] = colors
  const sorted = [...rest].sort((a, b) => {
    const ra = hexToRgb(a)
    const rb = hexToRgb(b)
    if (mode === 'luminance') {
      const la = 0.2126 * ra.r + 0.7152 * ra.g + 0.0722 * ra.b
      const lb = 0.2126 * rb.r + 0.7152 * rb.g + 0.0722 * rb.b
      return la - lb
    }
    if (mode === 'chroma') {
      const ca = Math.max(ra.r, ra.g, ra.b) - Math.min(ra.r, ra.g, ra.b)
      const cb = Math.max(rb.r, rb.g, rb.b) - Math.min(rb.r, rb.g, rb.b)
      if (cb !== ca) return cb - ca
      return rgbToHsv(ra.r, ra.g, ra.b).h - rgbToHsv(rb.r, rb.g, rb.b).h
    }
    const ha = rgbToHsv(ra.r, ra.g, ra.b)
    const hb = rgbToHsv(rb.r, rb.g, rb.b)
    if (ha.h !== hb.h) return ha.h - hb.h
    return ha.v - hb.v
  })
  return paper !== undefined ? [paper, ...sorted] : sorted
}
