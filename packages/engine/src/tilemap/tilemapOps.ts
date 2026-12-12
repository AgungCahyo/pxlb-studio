import {
  applyTilemapCellEditsInDocument,
  getTilemapCellFromLayer,
  tilemapCellsEqual,
  transformTilemapCell,
  type CellGridCoord,
  type CellGridSpan,
  type Id,
  type ProjectDocument,
  type TileCellTransformOp,
  type TilemapCell,
  type TilemapCellPlacement,
} from '@pxlb/document'
import { refreshTerrainNeighborsInDocument } from './terrainSolver'

export interface TilemapSelectionRect {
  readonly col: number
  readonly row: number
  readonly width: number
  readonly height: number
}

export interface TilemapClipboard {
  readonly widthCols: number
  readonly heightRows: number
  readonly cells: readonly (TilemapCell | null)[]
}

export function stepTileCellsBresenham(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Array<{ readonly col: number; readonly row: number }> {
  const out: Array<{ readonly col: number; readonly row: number }> = []
  let cx = Math.round(x0)
  let cy = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - cx)
  const dy = -Math.abs(ty - cy)
  const sx = cx < tx ? 1 : -1
  const sy = cy < ty ? 1 : -1
  let err = dx + dy

  while (true) {
    out.push({ col: cx, row: cy })
    if (cx === tx && cy === ty) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      cx += sx
    }
    if (e2 <= dx) {
      err += dx
      cy += sy
    }
  }
  return out
}

export function expandTileSpanFootprintCoords(
  anchorCol: number,
  anchorRow: number,
  cellSpan: CellGridSpan | undefined,
  maxCols: number,
  maxRows: number,
): CellGridCoord[] {
  const spanCols = Math.max(1, Math.round(cellSpan?.cols ?? 1))
  const spanRows = Math.max(1, Math.round(cellSpan?.rows ?? 1))
  const out: CellGridCoord[] = []
  for (let dr = 0; dr < spanRows; dr += 1) {
    const row = anchorRow + dr
    if (row < 0 || row >= maxRows) continue
    for (let dc = 0; dc < spanCols; dc += 1) {
      const col = anchorCol + dc
      if (col < 0 || col >= maxCols) continue
      out.push({ col, row })
    }
  }
  return out
}

export function normalizeTilemapSelection(
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
  maxCols: number,
  maxRows: number,
): TilemapSelectionRect | null {
  if (maxCols <= 0 || maxRows <= 0) return null
  const c0 = Math.max(0, Math.min(maxCols - 1, Math.min(Math.round(aCol), Math.round(bCol))))
  const c1 = Math.max(0, Math.min(maxCols - 1, Math.max(Math.round(aCol), Math.round(bCol))))
  const r0 = Math.max(0, Math.min(maxRows - 1, Math.min(Math.round(aRow), Math.round(bRow))))
  const r1 = Math.max(0, Math.min(maxRows - 1, Math.max(Math.round(aRow), Math.round(bRow))))
  return {
    col: c0,
    row: r0,
    width: c1 - c0 + 1,
    height: r1 - r0 + 1,
  }
}

export function computeTileRectPlacements(
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
  columns: number,
  rows: number,
  cell: TilemapCell | null,
): TilemapCellPlacement[] {
  const rect = normalizeTilemapSelection(aCol, aRow, bCol, bRow, columns, rows)
  if (!rect) return []
  const placements: TilemapCellPlacement[] = []
  for (let row = rect.row; row < rect.row + rect.height; row += 1) {
    for (let col = rect.col; col < rect.col + rect.width; col += 1) {
      placements.push({ col, row, cell })
    }
  }
  return placements
}

export function floodFillTilemapLayer(
  doc: ProjectDocument,
  layerId: Id,
  startCol: number,
  startRow: number,
  fillCell: TilemapCell | null,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc
  if (
    startCol < 0 ||
    startRow < 0 ||
    startCol >= tilemap.columns ||
    startRow >= tilemap.rows
  ) {
    return doc
  }

  const chunkSize = tilemap.chunkSize
  const target = getTilemapCellFromLayer(layer, startCol, startRow, chunkSize)
  if (tilemapCellsEqual(target, fillCell)) return doc

  const total = tilemap.columns * tilemap.rows
  const visited = new Uint8Array(total)
  const queue: number[] = [startCol, startRow]
  visited[startRow * tilemap.columns + startCol] = 1
  const edits: TilemapCellPlacement[] = []

  for (let i = 0; i < queue.length; i += 2) {
    const col = queue[i]!
    const row = queue[i + 1]!
    edits.push({ col, row, cell: fillCell })

    const neighbors: Array<readonly [number, number]> = [
      [col - 1, row],
      [col + 1, row],
      [col, row - 1],
      [col, row + 1],
    ]
    for (const [nc, nr] of neighbors) {
      if (nc < 0 || nr < 0 || nc >= tilemap.columns || nr >= tilemap.rows) continue
      const idx = nr * tilemap.columns + nc
      if (visited[idx] === 1) continue
      const candidate = getTilemapCellFromLayer(layer, nc, nr, chunkSize)
      if (!tilemapCellsEqual(candidate, target)) continue
      visited[idx] = 1
      queue.push(nc, nr)
    }
  }

  return applyTilemapCellEditsInDocument(doc, layerId, edits)
}

export function readTilemapSelectionCells(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
): (TilemapCell | null)[] {
  const tilemap = doc.tilemap
  if (!tilemap) return []
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer) return []
  const cells = new Array<TilemapCell | null>(rect.width * rect.height).fill(null)
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      cells[dy * rect.width + dx] = getTilemapCellFromLayer(
        layer,
        rect.col + dx,
        rect.row + dy,
        tilemap.chunkSize,
      )
    }
  }
  return cells
}

export function copyTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
): TilemapClipboard | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  const cells = readTilemapSelectionCells(doc, layerId, rect)
  return {
    widthCols: rect.width,
    heightRows: rect.height,
    cells,
  }
}

export function deleteTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const edits: TilemapCellPlacement[] = []
  const deletedCoords: Array<{ readonly col: number; readonly row: number }> = []
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      const col = rect.col + dx
      const row = rect.row + dy
      edits.push({ col, row, cell: null })
      deletedCoords.push({ col, row })
    }
  }
  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, edits)
  return refreshTerrainNeighborsInDocument(nextDoc, layerId, deletedCoords)
}

export function pasteTilemapBlock(
  doc: ProjectDocument,
  layerId: Id,
  clipboard: TilemapClipboard,
  destCol: number,
  destRow: number,
  overwriteEmpty = true,
): { readonly document: ProjectDocument; readonly selection: TilemapSelectionRect | null } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, selection: null }
  const edits: TilemapCellPlacement[] = []
  for (let dy = 0; dy < clipboard.heightRows; dy += 1) {
    for (let dx = 0; dx < clipboard.widthCols; dx += 1) {
      const cell = clipboard.cells[dy * clipboard.widthCols + dx] ?? null
      if (!overwriteEmpty && cell === null) continue
      const col = destCol + dx
      const row = destRow + dy
      if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
      edits.push({ col, row, cell })
    }
  }
  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, edits)
  const selection = normalizeTilemapSelection(
    destCol,
    destRow,
    destCol + clipboard.widthCols - 1,
    destRow + clipboard.heightRows - 1,
    tilemap.columns,
    tilemap.rows,
  )
  return { document: nextDoc, selection }
}

export function moveTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  sourceRect: TilemapSelectionRect,
  destCol: number,
  destRow: number,
): { readonly document: ProjectDocument; readonly selection: TilemapSelectionRect | null } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, selection: sourceRect }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, selection: sourceRect }

  const block = readTilemapSelectionCells(doc, layerId, sourceRect)
  const edits: TilemapCellPlacement[] = []

  for (let dy = 0; dy < sourceRect.height; dy += 1) {
    for (let dx = 0; dx < sourceRect.width; dx += 1) {
      edits.push({ col: sourceRect.col + dx, row: sourceRect.row + dy, cell: null })
    }
  }
  for (let dy = 0; dy < sourceRect.height; dy += 1) {
    for (let dx = 0; dx < sourceRect.width; dx += 1) {
      const cell = block[dy * sourceRect.width + dx] ?? null
      if (cell === null) continue
      const col = destCol + dx
      const row = destRow + dy
      if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
      edits.push({ col, row, cell })
    }
  }

  const byKey = new Map<string, TilemapCellPlacement>()
  for (const edit of edits) {
    byKey.set(`${edit.col},${edit.row}`, edit)
  }

  const allEdits = Array.from(byKey.values())
  let nextDoc = applyTilemapCellEditsInDocument(doc, layerId, allEdits)
  nextDoc = refreshTerrainNeighborsInDocument(
    nextDoc,
    layerId,
    allEdits.map((e) => ({ col: e.col, row: e.row })),
  )
  const nextSelection = normalizeTilemapSelection(
    destCol,
    destRow,
    destCol + sourceRect.width - 1,
    destRow + sourceRect.height - 1,
    tilemap.columns,
    tilemap.rows,
  )
  return { document: nextDoc, selection: nextSelection }
}

export function transformTilemapSelection(
  doc: ProjectDocument,
  layerId: Id,
  rect: TilemapSelectionRect,
  op: TileCellTransformOp,
): { readonly document: ProjectDocument; readonly selection: TilemapSelectionRect } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, selection: rect }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, selection: rect }

  const block = readTilemapSelectionCells(doc, layerId, rect)
  const editsMap = new Map<string, TilemapCellPlacement>()

  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      editsMap.set(`${rect.col + dx},${rect.row + dy}`, {
        col: rect.col + dx,
        row: rect.row + dy,
        cell: null,
      })
    }
  }

  const newW = op === 'rotate-cw' || op === 'rotate-ccw' ? rect.height : rect.width
  const newH = op === 'rotate-cw' || op === 'rotate-ccw' ? rect.width : rect.height

  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      const cell = block[dy * rect.width + dx] ?? null
      if (!cell) continue
      let nx = dx
      let ny = dy
      if (op === 'flip-h') {
        nx = rect.width - 1 - dx
      } else if (op === 'flip-v') {
        ny = rect.height - 1 - dy
      } else if (op === 'rotate-cw') {
        nx = rect.height - 1 - dy
        ny = dx
      } else if (op === 'rotate-ccw') {
        nx = dy
        ny = rect.width - 1 - dx
      }
      const destCol = rect.col + nx
      const destRow = rect.row + ny
      if (destCol < 0 || destRow < 0 || destCol >= tilemap.columns || destRow >= tilemap.rows) {
        continue
      }
      editsMap.set(`${destCol},${destRow}`, {
        col: destCol,
        row: destRow,
        cell: transformTilemapCell(cell, op),
      })
    }
  }

  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, Array.from(editsMap.values()))
  const nextSelection =
    normalizeTilemapSelection(
      rect.col,
      rect.row,
      rect.col + newW - 1,
      rect.row + newH - 1,
      tilemap.columns,
      tilemap.rows,
    ) ?? rect
  return { document: nextDoc, selection: nextSelection }
}
