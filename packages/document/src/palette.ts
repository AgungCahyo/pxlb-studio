import type { Id } from './ids'
import { MAX_PALETTE_COLORS } from './constants'
import type { Palette, PaletteArrangement } from './types'

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export function isValidPaletteColor(value: string): boolean {
  return HEX_COLOR.test(value)
}

export interface PaletteLayoutOptions {
  readonly arrangement?: PaletteArrangement
  readonly columns?: number
  readonly layoutSlots?: readonly (string | null)[]
}

export function createPalette(
  id: Id,
  colors: readonly string[],
  indexed = true,
  layout?: PaletteLayoutOptions,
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
    ...(layout?.arrangement !== undefined ? { arrangement: layout.arrangement } : {}),
    ...(layout?.columns !== undefined ? { columns: layout.columns } : {}),
    ...(layout?.layoutSlots !== undefined ? { layoutSlots: [...layout.layoutSlots] } : {}),
  }
}

export function addPaletteColor(palette: Palette, color: string): Palette {
  if (palette.colors.length >= MAX_PALETTE_COLORS) {
    throw new Error(`Palette already has ${MAX_PALETTE_COLORS} colors`)
  }
  if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  const nextColors = [...palette.colors, color]
  if (palette.layoutSlots === undefined) {
    return { ...palette, colors: nextColors }
  }
  const lower = color.toLowerCase()
  const alreadyInSlots = palette.layoutSlots.some(
    (slot) => slot !== null && slot.toLowerCase() === lower,
  )
  return {
    ...palette,
    colors: nextColors,
    layoutSlots: alreadyInSlots ? [...palette.layoutSlots] : [...palette.layoutSlots, color],
  }
}

export function setPaletteColor(palette: Palette, index: number, color: string): Palette {
  if (!Number.isInteger(index) || index < 0 || index >= palette.colors.length) {
    throw new Error(`Palette index out of range: ${index}`)
  }
  if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  const previous = palette.colors[index]!
  const colors = [...palette.colors]
  colors[index] = color
  if (palette.layoutSlots === undefined) {
    return { ...palette, colors }
  }
  const prevLower = previous.toLowerCase()
  const nextLower = color.toLowerCase()
  const nextHasColor = colors.some((c) => c.toLowerCase() === nextLower)
  const stillHasPrev = colors.some((c) => c.toLowerCase() === prevLower)
  let replaced = false
  const nextSlots: (string | null)[] = []
  for (const slot of palette.layoutSlots) {
    if (slot === null) {
      nextSlots.push(null)
      continue
    }
    const slotLower = slot.toLowerCase()
    if (!replaced && slotLower === prevLower && !stillHasPrev) {
      replaced = true
      if (!nextSlots.some((s) => s !== null && s.toLowerCase() === nextLower)) {
        nextSlots.push(color)
      }
      continue
    }
    if (nextHasColor && slotLower === nextLower && nextSlots.some((s) => s !== null && s.toLowerCase() === nextLower)) {
      continue
    }
    nextSlots.push(slot)
  }
  return { ...palette, colors, layoutSlots: nextSlots }
}

export function assertPaletteIndex(palette: Palette, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= palette.colors.length) {
    throw new Error(`Palette index out of range: ${index}`)
  }
}
