import type { Id } from './ids'
import { MAX_PALETTE_COLORS } from './constants'
import type { Palette } from './types'

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export function isValidPaletteColor(value: string): boolean {
  return HEX_COLOR.test(value)
}

export function createPalette(
  id: Id,
  colors: readonly string[],
  indexed = true,
): Palette {
  if (colors.length === 0) throw new Error('Palette requires at least one color')
  if (colors.length > MAX_PALETTE_COLORS) {
    throw new Error(`Palette cannot exceed ${MAX_PALETTE_COLORS} colors`)
  }
  for (const color of colors) {
    if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  }
  return {
    id,
    colors: [...colors],
    maxColors: MAX_PALETTE_COLORS,
    indexed,
  }
}

export function addPaletteColor(palette: Palette, color: string): Palette {
  if (palette.colors.length >= MAX_PALETTE_COLORS) {
    throw new Error(`Palette already has ${MAX_PALETTE_COLORS} colors`)
  }
  if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  return { ...palette, colors: [...palette.colors, color] }
}

export function setPaletteColor(palette: Palette, index: number, color: string): Palette {
  if (!Number.isInteger(index) || index < 0 || index >= palette.colors.length) {
    throw new Error(`Palette index out of range: ${index}`)
  }
  if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  const colors = [...palette.colors]
  colors[index] = color
  return { ...palette, colors }
}

export function assertPaletteIndex(palette: Palette, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= palette.colors.length) {
    throw new Error(`Palette index out of range: ${index}`)
  }
}
