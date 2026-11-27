import {
  assertPaletteIndex,
  MAX_PALETTE_COLORS,
  type Id,
  type Palette,
  type PixelBuffer,
} from '@pxlb/document'
import { immutableReadByte } from './immutable-buffer'
import { assertPixelIndex } from './shared'
import {
  DEFAULT_INDEXED_TRANSPARENCY_POLICY,
  isTransparentIndexedIndex,
  type IndexedTransparencyPolicy,
  type ResolvedIndexedColor,
} from './transparency'
import type { WorkingPixelBuffer } from './working-buffer'

interface PaletteLinkedBuffer {
  readonly kind: 'indexed8' | 'rgba8'
  readonly paletteId?: Id | null
}

export function assertBufferPaletteLink(
  buffer: PaletteLinkedBuffer,
  palette: Palette,
): void {
  if (buffer.kind !== 'indexed8') {
    throw new Error('Palette link is only valid for indexed8 buffers')
  }
  if (buffer.paletteId === undefined || buffer.paletteId === null) {
    throw new Error('Indexed8 buffer has no palette id')
  }
  if (buffer.paletteId !== palette.id) {
    throw new Error('Buffer palette id does not match palette')
  }
  if (!palette.indexed) {
    throw new Error('Palette is not indexed')
  }
  if (palette.maxColors !== MAX_PALETTE_COLORS) {
    throw new Error(`Palette maxColors must be ${MAX_PALETTE_COLORS}`)
  }
  if (palette.colors.length === 0 || palette.colors.length > MAX_PALETTE_COLORS) {
    throw new Error('Palette color count is invalid')
  }
}

export function assertPixelBufferPaletteLink(
  buffer: PixelBuffer,
  palette: Palette,
): void {
  assertBufferPaletteLink(buffer, palette)
}

export function assertWorkingPaletteLink(
  working: WorkingPixelBuffer,
  palette: Palette,
): void {
  assertBufferPaletteLink(working, palette)
}

export function lookupPaletteColor(palette: Palette, index: number): string {
  assertPaletteIndex(palette, index)
  const color = palette.colors[index]
  if (color === undefined) throw new Error(`Palette color missing at index ${index}`)
  return color
}

export function resolveIndexedColor(
  palette: Palette,
  index: number,
  policy: IndexedTransparencyPolicy = DEFAULT_INDEXED_TRANSPARENCY_POLICY,
): ResolvedIndexedColor {
  return {
    index,
    color: lookupPaletteColor(palette, index),
    transparent: isTransparentIndexedIndex(index, policy),
  }
}

export function readPaletteIndex(
  working: WorkingPixelBuffer,
  pixelIndex: number,
): number {
  if (working.kind !== 'indexed8') {
    throw new Error('readPaletteIndex requires an indexed8 working buffer')
  }
  assertPixelIndex(pixelIndex, working.width, working.height)
  return working.readByte(pixelIndex)
}

export function immutableReadPaletteIndex(
  buffer: PixelBuffer,
  pixelIndex: number,
): number {
  if (buffer.kind !== 'indexed8') {
    throw new Error('immutableReadPaletteIndex requires an indexed8 buffer')
  }
  assertPixelIndex(pixelIndex, buffer.width, buffer.height)
  return immutableReadByte(buffer, pixelIndex)
}

export function writePaletteIndex(
  working: WorkingPixelBuffer,
  pixelIndex: number,
  index: number,
  palette: Palette,
): void {
  assertBufferPaletteLink(working, palette)
  assertPixelIndex(pixelIndex, working.width, working.height)
  assertPaletteIndex(palette, index)
  working.writeByte(pixelIndex, index)
}

export function resolveIndexedPixel(
  working: WorkingPixelBuffer,
  pixelIndex: number,
  palette: Palette,
  policy: IndexedTransparencyPolicy = DEFAULT_INDEXED_TRANSPARENCY_POLICY,
): ResolvedIndexedColor {
  assertBufferPaletteLink(working, palette)
  assertPixelIndex(pixelIndex, working.width, working.height)
  return resolveIndexedColor(palette, readPaletteIndex(working, pixelIndex), policy)
}
