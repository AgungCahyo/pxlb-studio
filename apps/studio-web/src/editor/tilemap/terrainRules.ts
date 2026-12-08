import {
  applyTilemapCellEditsInDocument,
  getTilemapCellFromLayer,
  type Id,
  type ProjectDocument,
  type TilemapCellPlacement,
  type TilesetAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'

export const TERRAIN_BIT_N = 1
export const TERRAIN_BIT_E = 2
export const TERRAIN_BIT_S = 4
export const TERRAIN_BIT_W = 8

export interface ParsedTerrainMask {
  readonly terrainName: string
  readonly bits: number
}

function normalizeTerrainName(name: string | undefined): string {
  const trimmed = (name ?? '').trim().replace(/:/g, '')
  return trimmed.length > 0 ? trimmed : 'Terrain'
}

export function formatTerrainMask(bits: number, terrainName = 'Terrain'): string {
  const cleanName = normalizeTerrainName(terrainName)
  const b = bits & 0b1111
  let flags = ''
  if ((b & TERRAIN_BIT_N) !== 0) flags += 'N'
  if ((b & TERRAIN_BIT_E) !== 0) flags += 'E'
  if ((b & TERRAIN_BIT_S) !== 0) flags += 'S'
  if ((b & TERRAIN_BIT_W) !== 0) flags += 'W'
  return `${cleanName}:${flags || '0'}`
}

export function parseTerrainMask(raw: string | undefined): ParsedTerrainMask | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null

  const colonIdx = trimmed.indexOf(':')
  const terrainName = colonIdx > 0 ? normalizeTerrainName(trimmed.slice(0, colonIdx)) : 'Terrain'
  const maskPart = (colonIdx > 0 ? trimmed.slice(colonIdx + 1) : trimmed).trim().toUpperCase()

  if (maskPart === '0' || maskPart === 'NONE') {
    return { terrainName, bits: 0 }
  }
  if (/^[01]{4}$/.test(maskPart)) {
    const bits =
      (maskPart[0] === '1' ? TERRAIN_BIT_N : 0) |
      (maskPart[1] === '1' ? TERRAIN_BIT_E : 0) |
      (maskPart[2] === '1' ? TERRAIN_BIT_S : 0) |
      (maskPart[3] === '1' ? TERRAIN_BIT_W : 0)
    return { terrainName, bits }
  }
  if (/^\d+$/.test(maskPart)) {
    const num = Number.parseInt(maskPart, 10)
    if (Number.isInteger(num) && num >= 0 && num <= 15) {
      return { terrainName, bits: num }
    }
  }
  if (/^[NESW]+$/.test(maskPart)) {
    let bits = 0
    if (maskPart.includes('N')) bits |= TERRAIN_BIT_N
    if (maskPart.includes('E')) bits |= TERRAIN_BIT_E
    if (maskPart.includes('S')) bits |= TERRAIN_BIT_S
    if (maskPart.includes('W')) bits |= TERRAIN_BIT_W
    return { terrainName, bits }
  }
  return null
}

export interface TerrainTileEntry {
  readonly definition: TilesetTileDefinition
  readonly localIndex: number
  readonly terrainName: string
  readonly bits: number
}

export function collectTilesetTerrainEntries(
  tileset: TilesetAsset | null | undefined,
): TerrainTileEntry[] {
  if (!tileset?.definitions) return []
  const out: TerrainTileEntry[] = []
  tileset.definitions.forEach((def, localIndex) => {
    const parsed = parseTerrainMask(def.terrainMask)
    if (!parsed) return
    out.push({
      definition: def,
      localIndex,
      terrainName: parsed.terrainName,
      bits: parsed.bits,
    })
  })
  return out
}

export function getTilesetTerrainName(tileset: TilesetAsset | null | undefined): string | null {
  const entries = collectTilesetTerrainEntries(tileset)
  return entries[0]?.terrainName ?? null
}

export function validateSingleTerrainAssignment(
  tileset: TilesetAsset,
  editingTileIds: readonly Id[],
  proposedTerrainName: string,
): { readonly ok: true; readonly terrainName: string } | { readonly ok: false; readonly existingTerrainName: string } {
  const normalizedProposed = normalizeTerrainName(proposedTerrainName)
  const editingSet = new Set(editingTileIds)
  for (const def of tileset.definitions ?? []) {
    if (editingSet.has(def.id)) continue
    const parsed = parseTerrainMask(def.terrainMask)
    if (!parsed) continue
    if (parsed.terrainName.toLowerCase() !== normalizedProposed.toLowerCase()) {
      return { ok: false, existingTerrainName: parsed.terrainName }
    }
  }
  return { ok: true, terrainName: normalizedProposed }
}

function popcount4(value: number): number {
  let v = value & 0b1111
  let count = 0
  while (v > 0) {
    count += v & 1
    v >>= 1
  }
  return count
}

export function selectTerrainDefinitionForBits(
  entries: readonly TerrainTileEntry[],
  desiredBits: number,
): TerrainTileEntry | null {
  if (entries.length === 0) return null
  const masked = desiredBits & 0b1111
  const exact = entries.find((e) => e.bits === masked)
  if (exact) return exact

  let best = entries[0]!
  let bestDiff = popcount4(best.bits ^ masked)
  for (let i = 1; i < entries.length; i += 1) {
    const candidate = entries[i]!
    const diff = popcount4(candidate.bits ^ masked)
    if (diff < bestDiff) {
      best = candidate
      bestDiff = diff
    }
  }
  return best
}

/**
 * Paint one or more orthogonal rectangle grid coordinates using the single terrain rule set
 * authored on `tilesetId`. Updates each painted cell and its 4 orthogonal terrain neighbors.
 */
export function paintTerrainCellsInDocument(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id,
  coords: readonly { readonly col: number; readonly row: number }[],
): { readonly document: ProjectDocument; readonly paintedCount: number } {
  const tilemap = doc.tilemap
  if (!tilemap || coords.length === 0) return { document: doc, paintedCount: 0 }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, paintedCount: 0 }
  const tileset = doc.tilesets?.[tilesetId]
  if (!tileset) return { document: doc, paintedCount: 0 }

  const entries = collectTilesetTerrainEntries(tileset)
  if (entries.length === 0) return { document: doc, paintedCount: 0 }

  const terrainTileIds = new Set(entries.map((e) => e.definition.id))
  const paintedSet = new Set<string>()
  const validCoords: Array<{ readonly col: number; readonly row: number }> = []
  for (const pt of coords) {
    if (pt.col < 0 || pt.row < 0 || pt.col >= tilemap.columns || pt.row >= tilemap.rows) continue
    const key = `${pt.col},${pt.row}`
    if (paintedSet.has(key)) continue
    paintedSet.add(key)
    validCoords.push(pt)
  }
  if (validCoords.length === 0) return { document: doc, paintedCount: 0 }

  const chunkSize = tilemap.chunkSize
  const isTerrainAt = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c >= tilemap.columns || r >= tilemap.rows) return false
    if (paintedSet.has(`${c},${r}`)) return true
    const existing = getTilemapCellFromLayer(layer, c, r, chunkSize)
    return existing !== null && existing.tilesetId === tilesetId && terrainTileIds.has(existing.tileId)
  }

  const affectedMap = new Map<string, { readonly col: number; readonly row: number }>()
  for (const pt of validCoords) {
    affectedMap.set(`${pt.col},${pt.row}`, pt)
    const neighbors = [
      { col: pt.col, row: pt.row - 1 },
      { col: pt.col + 1, row: pt.row },
      { col: pt.col, row: pt.row + 1 },
      { col: pt.col - 1, row: pt.row },
    ]
    for (const n of neighbors) {
      if (isTerrainAt(n.col, n.row)) {
        affectedMap.set(`${n.col},${n.row}`, n)
      }
    }
  }

  const placements: TilemapCellPlacement[] = []
  for (const pt of affectedMap.values()) {
    const bits =
      (isTerrainAt(pt.col, pt.row - 1) ? TERRAIN_BIT_N : 0) |
      (isTerrainAt(pt.col + 1, pt.row) ? TERRAIN_BIT_E : 0) |
      (isTerrainAt(pt.col, pt.row + 1) ? TERRAIN_BIT_S : 0) |
      (isTerrainAt(pt.col - 1, pt.row) ? TERRAIN_BIT_W : 0)
    const chosen = selectTerrainDefinitionForBits(entries, bits)
    if (!chosen) continue
    placements.push({
      col: pt.col,
      row: pt.row,
      cell: {
        tilesetId,
        tileId: chosen.definition.id,
        flipX: false,
        flipY: false,
        rotation: 0,
      },
    })
  }

  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, placements)
  return { document: nextDoc, paintedCount: validCoords.length }
}
