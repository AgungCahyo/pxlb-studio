import type { PaletteArrangement } from '@pxlb/document'

export const DEFAULT_PALETTE_COLUMNS = 8
export const MIN_PALETTE_COLUMNS = 2
export const MAX_PALETTE_COLUMNS = 16

export type PaletteDragMode = 'reorder' | 'swap'

export type PaletteBoardCell =
  | { readonly kind: 'color'; readonly color: string; readonly slotIndex: number }
  | { readonly kind: 'gap'; readonly slotIndex: number }
  | { readonly kind: 'pad'; readonly slotIndex: number }

export function clampPaletteColumns(columns?: number): number {
  if (typeof columns !== 'number' || !Number.isFinite(columns)) {
    return DEFAULT_PALETTE_COLUMNS
  }
  return Math.max(MIN_PALETTE_COLUMNS, Math.min(MAX_PALETTE_COLUMNS, Math.round(columns)))
}

export function syncPaletteLayoutSlots(
  colors: readonly string[],
  currentSlots?: readonly (string | null)[],
): (string | null)[] {
  const normalizedColors: string[] = []
  const seenColor = new Set<string>()
  for (const hex of colors) {
    const lower = hex.toLowerCase()
    if (!seenColor.has(lower)) {
      seenColor.add(lower)
      normalizedColors.push(lower)
    }
  }
  if (currentSlots === undefined) {
    return [...normalizedColors]
  }
  const colorSet = new Set(normalizedColors)
  const placed = new Set<string>()
  const result: (string | null)[] = []

  for (const slot of currentSlots) {
    if (slot === null) {
      result.push(null)
      continue
    }
    const lower = slot.toLowerCase()
    if (colorSet.has(lower) && !placed.has(lower)) {
      result.push(lower)
      placed.add(lower)
    } else {
      result.push(null)
    }
  }

  for (const hex of normalizedColors) {
    if (!placed.has(hex)) {
      result.push(hex)
      placed.add(hex)
    }
  }

  return result
}

export function togglePalettePlacementBox(
  slots: readonly (string | null)[],
  slotIndex: number,
): (string | null)[] {
  if (!Number.isInteger(slotIndex) || slotIndex < 0) {
    return [...slots]
  }
  const next = [...slots]
  if (slotIndex >= next.length) {
    while (next.length <= slotIndex) {
      next.push(null)
    }
    return next
  }
  if (next[slotIndex] === null) {
    next.splice(slotIndex, 1)
  } else {
    next.splice(slotIndex, 0, null)
  }
  return next
}

export function movePalettePlacementSlot(
  slots: readonly (string | null)[],
  fromIndex: number,
  toIndex: number,
  mode: PaletteDragMode = 'reorder',
): (string | null)[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slots.length ||
    fromIndex === toIndex
  ) {
    return [...slots]
  }
  const moving = slots[fromIndex]
  if (moving === null || moving === undefined) {
    return [...slots]
  }

  const next = [...slots]
  if (toIndex >= next.length) {
    while (next.length <= toIndex) {
      next.push(null)
    }
    next[toIndex] = moving
    next[fromIndex] = null
    return next
  }

  const target = next[toIndex]
  if (target === null || target === undefined) {
    next[toIndex] = moving
    next[fromIndex] = null
    return next
  }

  if (mode === 'swap') {
    next[toIndex] = moving
    next[fromIndex] = target
    return next
  }

  const [removed] = next.splice(fromIndex, 1)
  if (removed !== undefined) {
    next.splice(toIndex, 0, removed)
  }
  return next
}

export function buildAnywhereBoardCells(
  slots: readonly (string | null)[],
  columns: number,
  minRows = 0,
): PaletteBoardCell[] {
  const cols = clampPaletteColumns(columns)
  const rowCount = Math.max(1, minRows, Math.ceil(Math.max(1, slots.length) / cols))
  const totalCells = rowCount * cols
  const cells: PaletteBoardCell[] = []
  for (let idx = 0; idx < totalCells; idx += 1) {
    if (idx < slots.length) {
      const entry = slots[idx]
      cells.push(
        entry === null || entry === undefined
          ? { kind: 'gap', slotIndex: idx }
          : { kind: 'color', color: entry, slotIndex: idx },
      )
    } else {
      cells.push({ kind: 'pad', slotIndex: idx })
    }
  }
  return cells
}

export function resolvePaletteArrangement(arrangement?: PaletteArrangement): PaletteArrangement {
  return arrangement === 'anywhere' ? 'anywhere' : 'packed'
}
