import {
  applyTilemapCellEditsInDocument,
  autotileModeToTerrainSetMode,
  createIdFactory,
  getTilemapCellFromLayer,
  resolveTileEffectiveData,
  resolveTilesetTerrainGroups,
  setDocumentTileset,
  terrainSetModeToAutotileMode,
  type AutotileRuleMode,
  type Id,
  type ProjectDocument,
  type TerrainSetMode,
  type TileTerrainRule,
  type TilemapCell,
  type TilemapCellPlacement,
  type TilemapLayer,
  type TilemapProjectData,
  type TilesetAsset,
  type TilesetNineSliceTemplate,
  type TilesetTerrainEntry,
  type TilesetTerrainSet,
  type TilesetTerrainSetGroup,
  type TilesetTileDefinition,
} from '@pxlb/document'

const makeAutotileId = createIdFactory('terrain')
const makeTerrainSetId = createIdFactory('tset')
const makeNineSliceId = createIdFactory('nslice')

// Legacy 4-bit orthogonal constants (preserved for 4-edge bitmask compatibility)
export const TERRAIN_BIT_N = 1
export const TERRAIN_BIT_E = 2
export const TERRAIN_BIT_S = 4
export const TERRAIN_BIT_W = 8

// 8-bit Blob peering constants in Tiled/Godot clockwise order: [N, NE, E, SE, S, SW, W, NW]
export const BLOB_BIT_N = 1
export const BLOB_BIT_NE = 2
export const BLOB_BIT_E = 4
export const BLOB_BIT_SE = 8
export const BLOB_BIT_S = 16
export const BLOB_BIT_SW = 32
export const BLOB_BIT_W = 64
export const BLOB_BIT_NW = 128

export const PEERING_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export type PeeringDirection = (typeof PEERING_DIRECTIONS)[number]

export const PEERING_DELTAS: readonly (readonly [number, number])[] = [
  [0, -1], // 0: N
  [1, -1], // 1: NE
  [1, 0], // 2: E
  [1, 1], // 3: SE
  [0, 1], // 4: S
  [-1, 1], // 5: SW
  [-1, 0], // 6: W
  [-1, -1], // 7: NW
]

export const PEERING_BIT_VALUES = [
  BLOB_BIT_N,
  BLOB_BIT_NE,
  BLOB_BIT_E,
  BLOB_BIT_SE,
  BLOB_BIT_S,
  BLOB_BIT_SW,
  BLOB_BIT_W,
  BLOB_BIT_NW,
] as const

export const DEFAULT_TERRAIN_COLORS = [
  '#22c55e',
  '#38bdf8',
  '#f59e0b',
  '#a855f7',
  '#ef4444',
  '#ec4899',
] as const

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
  if (/^[NESW,\s]+$/.test(maskPart) && /[NESW]/.test(maskPart)) {
    let bits = 0
    if (maskPart.includes('N')) bits |= TERRAIN_BIT_N
    if (maskPart.includes('E')) bits |= TERRAIN_BIT_E
    if (maskPart.includes('S')) bits |= TERRAIN_BIT_S
    if (maskPart.includes('W')) bits |= TERRAIN_BIT_W
    return { terrainName, bits }
  }
  return null
}

/**
 * Enforces standard 47-tile Blob corner gating:
 * a diagonal corner is only active when BOTH adjacent orthogonal edges are active.
 */
export function canonicalizeBlobMask(rawMask: number): number {
  const m = rawMask & 0xff
  const n = (m & BLOB_BIT_N) !== 0
  const e = (m & BLOB_BIT_E) !== 0
  const s = (m & BLOB_BIT_S) !== 0
  const w = (m & BLOB_BIT_W) !== 0

  let out = m & (BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_S | BLOB_BIT_W)
  if (n && e && (m & BLOB_BIT_NE) !== 0) out |= BLOB_BIT_NE
  if (e && s && (m & BLOB_BIT_SE) !== 0) out |= BLOB_BIT_SE
  if (s && w && (m & BLOB_BIT_SW) !== 0) out |= BLOB_BIT_SW
  if (w && n && (m & BLOB_BIT_NW) !== 0) out |= BLOB_BIT_NW
  return out
}

export const BLOB_47_CANONICAL_MASKS: readonly number[] = (() => {
  const seen = new Set<number>()
  for (let i = 0; i < 256; i += 1) {
    seen.add(canonicalizeBlobMask(i))
  }
  return Array.from(seen).sort((a, b) => a - b)
})()

// 13 essential structural masks (isolated, 4 outer corners, 4 edges, 2 straights, 2 inner/center)
export const MINIMAL_13_BLOB_MASKS: readonly number[] = [
  0,
  BLOB_BIT_E | BLOB_BIT_S | BLOB_BIT_SE,
  BLOB_BIT_E | BLOB_BIT_S | BLOB_BIT_W | BLOB_BIT_SE | BLOB_BIT_SW,
  BLOB_BIT_S | BLOB_BIT_W | BLOB_BIT_SW,
  BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_S | BLOB_BIT_NE | BLOB_BIT_SE,
  255,
  BLOB_BIT_N | BLOB_BIT_S | BLOB_BIT_W | BLOB_BIT_NW | BLOB_BIT_SW,
  BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_NE,
  BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_W | BLOB_BIT_NW | BLOB_BIT_NE,
  BLOB_BIT_N | BLOB_BIT_W | BLOB_BIT_NW,
  BLOB_BIT_E | BLOB_BIT_W,
  BLOB_BIT_N | BLOB_BIT_S,
  BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_S | BLOB_BIT_W,
]

export function edgeBitsToBlobMask(edgeBits: number): number {
  let mask = 0
  if ((edgeBits & TERRAIN_BIT_N) !== 0) mask |= BLOB_BIT_N
  if ((edgeBits & TERRAIN_BIT_E) !== 0) mask |= BLOB_BIT_E
  if ((edgeBits & TERRAIN_BIT_S) !== 0) mask |= BLOB_BIT_S
  if ((edgeBits & TERRAIN_BIT_W) !== 0) mask |= BLOB_BIT_W
  return mask
}

export function blobMaskToEdgeBits(blobMask: number): number {
  let bits = 0
  if ((blobMask & BLOB_BIT_N) !== 0) bits |= TERRAIN_BIT_N
  if ((blobMask & BLOB_BIT_E) !== 0) bits |= TERRAIN_BIT_E
  if ((blobMask & BLOB_BIT_S) !== 0) bits |= TERRAIN_BIT_S
  if ((blobMask & BLOB_BIT_W) !== 0) bits |= TERRAIN_BIT_W
  return bits
}

export function peeringToBlobMask(peering: readonly (Id | null)[], terrainId: Id): number {
  let mask = 0
  for (let i = 0; i < 8; i += 1) {
    if (peering[i] === terrainId) {
      mask |= PEERING_BIT_VALUES[i]!
    }
  }
  return mask
}

export function blobMaskToPeering(
  blobMask: number,
  terrainId: Id,
  mode: AutotileRuleMode = 'blob47',
): (Id | null)[] {
  const effective = mode === 'blob47' ? canonicalizeBlobMask(blobMask) : blobMask
  return PEERING_BIT_VALUES.map((bit, idx) => {
    if (mode === 'edge4' && idx % 2 === 1) return null
    if (mode === 'corner' && idx % 2 === 0) return null
    return (effective & bit) !== 0 ? terrainId : null
  })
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
  const fromSets = tileset?.terrainSets?.[0]?.terrains[0]?.name
  if (fromSets) return fromSets
  const explicit = tileset?.terrains?.[0]?.name
  if (explicit) return explicit
  const entries = collectTilesetTerrainEntries(tileset)
  return entries[0]?.terrainName ?? null
}

export function validateSingleTerrainAssignment(
  tileset: TilesetAsset,
  editingTileIds: readonly Id[],
  proposedTerrainName: string,
):
  | { readonly ok: true; readonly terrainName: string }
  | { readonly ok: false; readonly existingTerrainName: string } {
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

// ============================================================================
// Structured Multi-Terrain, Terrain Sets, 47-Tile Blob & Alternative Solver
// ============================================================================

export function isLegacyVirtualTerrainId(terrainId: Id): boolean {
  return terrainId.startsWith('legacy:')
}

export function resolveTilesetTerrains(
  tileset: TilesetAsset | null | undefined,
): TilesetTerrainSet[] {
  if (!tileset) return []
  const groups = resolveTilesetTerrainGroups(tileset)
  if (groups.length > 0) {
    return groups.flatMap((group) => {
      const mode = terrainSetModeToAutotileMode(group.mode)
      return group.terrains.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        mode,
      }))
    })
  }

  const explicit = tileset.terrains ?? []
  const out: TilesetTerrainSet[] = explicit.map((t) => ({ ...t }))
  const byId = new Set(out.map((t) => t.id))

  for (const def of tileset.definitions ?? []) {
    if (def.terrainRule) continue
    const parsed = parseTerrainMask(def.terrainMask)
    if (!parsed) continue
    const matchByName = out.find((t) => t.name.toLowerCase() === parsed.terrainName.toLowerCase())
    if (matchByName) continue
    const legacyId = `legacy:${parsed.terrainName}`
    if (!byId.has(legacyId)) {
      byId.add(legacyId)
      out.push({
        id: legacyId,
        name: parsed.terrainName,
        color: DEFAULT_TERRAIN_COLORS[out.length % DEFAULT_TERRAIN_COLORS.length]!,
        mode: 'edge4',
      })
    }
  }
  return out
}

export function resolveDefinitionTerrainRule(
  def: TilesetTileDefinition,
  terrains: readonly TilesetTerrainSet[],
  alternativeId?: Id,
): TileTerrainRule | null {
  if (alternativeId) {
    const eff = resolveTileEffectiveData(def, alternativeId)
    if (eff.terrainRule) return eff.terrainRule
  }
  if (def.terrainRule) {
    return def.terrainRule
  }
  const parsed = parseTerrainMask(def.terrainMask)
  if (!parsed) return null
  const matched = terrains.find(
    (t) =>
      t.id === `legacy:${parsed.terrainName}` ||
      t.name.toLowerCase() === parsed.terrainName.toLowerCase(),
  )
  const terrainId = matched?.id ?? `legacy:${parsed.terrainName}`
  const mode = matched?.mode ?? 'edge4'
  return {
    terrainId,
    peering: blobMaskToPeering(edgeBitsToBlobMask(parsed.bits), terrainId, mode),
    weight: 1,
    probability: 1,
  }
}

export function getCellTerrainId(
  cell: TilemapCell | null | undefined,
  tileset: TilesetAsset | null | undefined,
): Id | null {
  if (!cell) return null
  if (typeof cell.terrainId === 'string' && cell.terrainId.trim().length > 0) {
    return cell.terrainId
  }
  if (!tileset) return null
  const terrains = resolveTilesetTerrains(tileset)
  const def = tileset.definitions?.find((d) => d.id === cell.tileId)
  if (!def) return null
  return resolveDefinitionTerrainRule(def, terrains, cell.alternativeId)?.terrainId ?? null
}

function hashCellCoords(col: number, row: number, terrainId: string, seed = 0): number {
  let h = 2166136261 ^ seed
  for (let i = 0; i < terrainId.length; i += 1) {
    h ^= terrainId.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= (col + 0x9e3779b9) | 0
  h = Math.imul(h, 16777619)
  h ^= (row + 0x85ebca6b) | 0
  h = Math.imul(h, 16777619)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface ScoredTileCandidate {
  readonly definition: TilesetTileDefinition
  readonly alternativeId?: Id
  readonly localIndex: number
  readonly rule: TileTerrainRule
  readonly weight: number
}

function pickWeightedCandidate(
  candidates: readonly ScoredTileCandidate[],
  col: number,
  row: number,
  terrainId: Id,
  variationSeed = 0,
): ScoredTileCandidate | null {
  if (candidates.length === 0) return null
  if (candidates.length === 1) return candidates[0]!
  let totalWeight = 0
  for (const c of candidates) {
    totalWeight += Math.max(0.01, c.weight)
  }
  const r = hashCellCoords(col, row, terrainId, variationSeed) * totalWeight
  let acc = 0
  for (const c of candidates) {
    acc += Math.max(0.01, c.weight)
    if (r < acc) return c
  }
  return candidates[candidates.length - 1]!
}

function getRelevantSlotsForMode(mode: AutotileRuleMode): readonly number[] {
  if (mode === 'edge4') return [0, 2, 4, 6]
  if (mode === 'corner') return [1, 3, 5, 7]
  return [0, 1, 2, 3, 4, 5, 6, 7]
}

function gateSameTerrainDiagonals(
  peering: readonly (Id | null)[],
  targetTerrainId: Id,
): (Id | null)[] {
  const out = [...peering]
  const nSame = out[0] === targetTerrainId
  const eSame = out[2] === targetTerrainId
  const sSame = out[4] === targetTerrainId
  const wSame = out[6] === targetTerrainId
  if (out[1] === targetTerrainId && !(nSame && eSame)) out[1] = null
  if (out[3] === targetTerrainId && !(eSame && sSame)) out[3] = null
  if (out[5] === targetTerrainId && !(sSame && wSame)) out[5] = null
  if (out[7] === targetTerrainId && !(wSame && nSame)) out[7] = null
  return out
}

export function selectTileForTerrainNeighborhood(
  tileset: TilesetAsset,
  terrain: TilesetTerrainSet,
  actualPeering: readonly (Id | null)[],
  col: number,
  row: number,
  variationSeed = 0,
): {
  readonly definition: TilesetTileDefinition
  readonly alternativeId?: Id
  readonly localIndex: number
} | null {
  const terrains = resolveTilesetTerrains(tileset)
  const defs = tileset.definitions ?? []
  const candidates: ScoredTileCandidate[] = []

  defs.forEach((def, localIndex) => {
    const baseRule = resolveDefinitionTerrainRule(def, terrains)
    if (baseRule && baseRule.terrainId === terrain.id) {
      const rawWeight = baseRule.probability ?? baseRule.weight ?? 1
      const weight =
        typeof rawWeight === 'number' && Number.isFinite(rawWeight) && rawWeight > 0
          ? rawWeight
          : 1
      candidates.push({ definition: def, localIndex, rule: baseRule, weight })
    }
    if (def.alternatives) {
      for (const alt of def.alternatives) {
        if (!alt.terrainRule || alt.terrainRule.terrainId !== terrain.id) continue
        const eff = resolveTileEffectiveData(def, alt.id)
        if (!eff.terrainRule || eff.terrainRule.terrainId !== terrain.id) continue
        candidates.push({
          definition: def,
          alternativeId: alt.id,
          localIndex,
          rule: eff.terrainRule,
          weight: eff.probability,
        })
      }
    }
  })
  if (candidates.length === 0) return null

  const slots = getRelevantSlotsForMode(terrain.mode)
  const gatedActual =
    terrain.mode === 'blob47'
      ? gateSameTerrainDiagonals(actualPeering, terrain.id)
      : [...actualPeering]

  // Tier 1: Exact multi-terrain peering match
  const exactMatches = candidates.filter((c) =>
    slots.every((idx) => (c.rule.peering[idx] ?? null) === (gatedActual[idx] ?? null)),
  )
  if (exactMatches.length > 0) {
    const picked = pickWeightedCandidate(exactMatches, col, row, terrain.id, variationSeed)
    if (!picked) return null
    return {
      definition: picked.definition,
      ...(picked.alternativeId !== undefined ? { alternativeId: picked.alternativeId } : {}),
      localIndex: picked.localIndex,
    }
  }

  // Tier 2: Same-terrain binary match (collapse foreign terrains into null)
  const binaryActual = slots.map((idx) => (gatedActual[idx] === terrain.id ? terrain.id : null))
  const binaryMatches = candidates.filter((c) => {
    const rulePeering =
      terrain.mode === 'blob47'
        ? gateSameTerrainDiagonals(c.rule.peering, terrain.id)
        : c.rule.peering
    return slots.every(
      (idx, sIdx) => (rulePeering[idx] === terrain.id ? terrain.id : null) === binaryActual[sIdx],
    )
  })
  if (binaryMatches.length > 0) {
    const picked = pickWeightedCandidate(binaryMatches, col, row, terrain.id, variationSeed)
    if (!picked) return null
    return {
      definition: picked.definition,
      ...(picked.alternativeId !== undefined ? { alternativeId: picked.alternativeId } : {}),
      localIndex: picked.localIndex,
    }
  }

  // Tier 3: Weighted closest-match fallback (prioritizes orthogonal edges over diagonals)
  let bestScore = -Infinity
  let scoredMatches: ScoredTileCandidate[] = []
  for (const c of candidates) {
    let score = 0
    for (const idx of slots) {
      const slotWeight = idx % 2 === 0 ? 3 : 1
      const ruleVal = c.rule.peering[idx] ?? null
      const actualVal = gatedActual[idx] ?? null
      if (ruleVal === actualVal) {
        score += slotWeight + 0.5
      } else if ((ruleVal === terrain.id) === (actualVal === terrain.id)) {
        score += slotWeight * 0.65
      }
    }
    if (score > bestScore + 1e-6) {
      bestScore = score
      scoredMatches = [c]
    } else if (Math.abs(score - bestScore) <= 1e-6) {
      scoredMatches.push(c)
    }
  }
  const picked = pickWeightedCandidate(scoredMatches, col, row, terrain.id, variationSeed)
  if (!picked) return null
  return {
    definition: picked.definition,
    ...(picked.alternativeId !== undefined ? { alternativeId: picked.alternativeId } : {}),
    localIndex: picked.localIndex,
  }
}

// ============================================================================
// Terrain Set & 9-Slice Authoring Helpers on Tilesets
// ============================================================================

function syncFlatTerrainsFromSets(
  terrainSets: readonly TilesetTerrainSetGroup[],
): TilesetTerrainSet[] {
  return terrainSets.flatMap((set) => {
    const mode = terrainSetModeToAutotileMode(set.mode)
    return set.terrains.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      mode,
    }))
  })
}

export function ensureExplicitTerrainsOnTileset(tileset: TilesetAsset): TilesetAsset {
  if (tileset.terrainSets && tileset.terrainSets.length > 0 && tileset.terrains && tileset.terrains.length > 0) {
    return tileset
  }

  const synthesized = resolveTilesetTerrains(tileset)
  if (synthesized.length === 0) return tileset

  const nextTerrains: TilesetTerrainSet[] = synthesized.map((t) => ({
    ...t,
    id: isLegacyVirtualTerrainId(t.id) ? makeAutotileId('ter') : t.id,
  }))
  const oldToNewId = new Map<string, string>()
  synthesized.forEach((oldT, idx) => {
    oldToNewId.set(oldT.id, nextTerrains[idx]!.id)
  })

  let nextTerrainSets: readonly TilesetTerrainSetGroup[]
  if (tileset.terrainSets && tileset.terrainSets.length > 0) {
    nextTerrainSets = tileset.terrainSets
  } else {
    const byMode = new Map<TerrainSetMode, TilesetTerrainEntry[]>()
    for (const t of nextTerrains) {
      const m = autotileModeToTerrainSetMode(t.mode)
      const list = byMode.get(m) ?? []
      list.push({ id: t.id, name: t.name, color: t.color })
      byMode.set(m, list)
    }
    nextTerrainSets = Array.from(byMode.entries()).map(([mode, entries]) => ({
      id: makeTerrainSetId('ts'),
      name:
        entries.length === 1
          ? entries[0]!.name
          : mode === 'corners-and-sides'
            ? 'Terrain Set (Blob)'
            : mode === 'sides'
              ? 'Terrain Set (Sides)'
              : 'Terrain Set (Corners)',
      mode,
      terrains: entries,
    }))
  }

  const setByTerrainId = new Map<Id, Id>()
  for (const g of nextTerrainSets) {
    for (const t of g.terrains) {
      setByTerrainId.set(t.id, g.id)
    }
  }

  const nextDefs = (tileset.definitions ?? []).map((def) => {
    const rule = resolveDefinitionTerrainRule(def, synthesized)
    if (!rule) return def
    const mappedId = oldToNewId.get(rule.terrainId) ?? rule.terrainId
    const terrainSetId = setByTerrainId.get(mappedId)
    return {
      ...def,
      terrainRule: {
        ...(terrainSetId !== undefined ? { terrainSetId } : {}),
        terrainId: mappedId,
        peering: rule.peering.map((p) => (p ? (oldToNewId.get(p) ?? p) : null)),
        ...(rule.weight !== undefined ? { weight: rule.weight } : {}),
        ...(rule.probability !== undefined ? { probability: rule.probability } : {}),
      },
    }
  })

  return {
    ...tileset,
    terrainSets: nextTerrainSets,
    terrains: nextTerrains,
    definitions: nextDefs,
  }
}

export function createTerrainSetGroupInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  options: {
    readonly name: string
    readonly mode?: TerrainSetMode
    readonly initialTerrainName?: string
    readonly initialTerrainColor?: string
  },
): {
  readonly document: ProjectDocument
  readonly terrainSet: TilesetTerrainSetGroup | null
  readonly terrain: TilesetTerrainSet | null
} {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return { document: doc, terrainSet: null, terrain: null }
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const existingSets = ts.terrainSets ?? []
  const existingCount = existingSets.reduce((acc, g) => acc + g.terrains.length, 0)
  const mode: TerrainSetMode = options.mode ?? 'corners-and-sides'

  const terrains: TilesetTerrainEntry[] = []
  let createdTerrain: TilesetTerrainSet | null = null
  if (options.initialTerrainName !== undefined || existingSets.length === 0) {
    const tName = normalizeTerrainName(options.initialTerrainName ?? options.name)
    const color =
      options.initialTerrainColor && /^#[0-9a-f]{6}$/i.test(options.initialTerrainColor)
        ? options.initialTerrainColor
        : DEFAULT_TERRAIN_COLORS[existingCount % DEFAULT_TERRAIN_COLORS.length]!
    const tId = makeAutotileId('ter')
    terrains.push({ id: tId, name: tName, color })
    createdTerrain = {
      id: tId,
      name: tName,
      color,
      mode: terrainSetModeToAutotileMode(mode),
    }
  }

  const group: TilesetTerrainSetGroup = {
    id: makeTerrainSetId('ts'),
    name: normalizeTerrainName(options.name),
    mode,
    terrains,
  }
  const nextSets = [...existingSets, group]
  const nextTs: TilesetAsset = {
    ...ts,
    terrainSets: nextSets,
    terrains: syncFlatTerrainsFromSets(nextSets),
  }
  return {
    document: setDocumentTileset(doc, nextTs),
    terrainSet: group,
    terrain: createdTerrain,
  }
}

export function updateTerrainSetGroupInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  terrainSetId: Id,
  patch: {
    readonly name?: string
    readonly mode?: TerrainSetMode
  },
): ProjectDocument {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return doc
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const sets = ts.terrainSets ?? []
  if (!sets.some((g) => g.id === terrainSetId)) return doc
  const nextSets = sets.map((g) =>
    g.id === terrainSetId
      ? {
          ...g,
          ...(patch.name !== undefined ? { name: normalizeTerrainName(patch.name) } : {}),
          ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
        }
      : g,
  )
  return setDocumentTileset(doc, {
    ...ts,
    terrainSets: nextSets,
    terrains: syncFlatTerrainsFromSets(nextSets),
  })
}

export function deleteTerrainSetGroupInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  terrainSetId: Id,
): ProjectDocument {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return doc
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const sets = ts.terrainSets ?? []
  const target = sets.find((g) => g.id === terrainSetId)
  if (!target) return doc

  const removedIds = new Set(target.terrains.map((t) => t.id))
  const nextSets = sets.filter((g) => g.id !== terrainSetId)
  const nextDefs = (ts.definitions ?? []).map((def) => {
    let nextDef = def
    if (nextDef.terrainRule) {
      if (removedIds.has(nextDef.terrainRule.terrainId)) {
        const { terrainRule: _r, terrainMask: _m, ...rest } = nextDef
        nextDef = rest
      } else if (nextDef.terrainRule.peering.some((p) => p !== null && removedIds.has(p))) {
        nextDef = {
          ...nextDef,
          terrainRule: {
            ...nextDef.terrainRule,
            peering: nextDef.terrainRule.peering.map((p) =>
              p !== null && removedIds.has(p) ? null : p,
            ),
          },
        }
      }
    }
    if (nextDef.alternatives) {
      nextDef = {
        ...nextDef,
        alternatives: nextDef.alternatives.map((alt) => {
          if (!alt.terrainRule) return alt
          if (removedIds.has(alt.terrainRule.terrainId)) {
            const { terrainRule: _r, ...rest } = alt
            return rest
          }
          if (alt.terrainRule.peering.some((p) => p !== null && removedIds.has(p))) {
            return {
              ...alt,
              terrainRule: {
                ...alt.terrainRule,
                peering: alt.terrainRule.peering.map((p) =>
                  p !== null && removedIds.has(p) ? null : p,
                ),
              },
            }
          }
          return alt
        }),
      }
    }
    return nextDef
  })
  return setDocumentTileset(doc, {
    ...ts,
    terrainSets: nextSets,
    terrains: syncFlatTerrainsFromSets(nextSets),
    definitions: nextDefs,
  })
}

export function addTerrainToSetGroupInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  terrainSetId: Id,
  options: {
    readonly name: string
    readonly color?: string
  },
): { readonly document: ProjectDocument; readonly terrain: TilesetTerrainSet | null } {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return { document: doc, terrain: null }
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const sets = ts.terrainSets ?? []
  const group = sets.find((g) => g.id === terrainSetId)
  if (!group) return { document: doc, terrain: null }

  const existingTotal = sets.reduce((acc, g) => acc + g.terrains.length, 0)
  const entry: TilesetTerrainEntry = {
    id: makeAutotileId('ter'),
    name: normalizeTerrainName(options.name),
    color:
      options.color && /^#[0-9a-f]{6}$/i.test(options.color)
        ? options.color
        : DEFAULT_TERRAIN_COLORS[existingTotal % DEFAULT_TERRAIN_COLORS.length]!,
  }
  const nextSets = sets.map((g) =>
    g.id === terrainSetId ? { ...g, terrains: [...g.terrains, entry] } : g,
  )
  const flatTerrain: TilesetTerrainSet = {
    ...entry,
    mode: terrainSetModeToAutotileMode(group.mode),
  }
  return {
    document: setDocumentTileset(doc, {
      ...ts,
      terrainSets: nextSets,
      terrains: syncFlatTerrainsFromSets(nextSets),
    }),
    terrain: flatTerrain,
  }
}

export function createTerrainInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  options: {
    readonly name: string
    readonly color?: string
    readonly mode?: AutotileRuleMode
    readonly terrainSetId?: Id
  },
): { readonly document: ProjectDocument; readonly terrain: TilesetTerrainSet | null } {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return { document: doc, terrain: null }
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const sets = ts.terrainSets ?? []
  const desiredSetMode = autotileModeToTerrainSetMode(options.mode ?? 'blob47')

  let targetSet = options.terrainSetId
    ? sets.find((s) => s.id === options.terrainSetId)
    : sets.find((s) => s.mode === desiredSetMode)

  if (targetSet) {
    return addTerrainToSetGroupInTileset(setDocumentTileset(doc, ts), tilesetId, targetSet.id, {
      name: options.name,
      ...(options.color !== undefined ? { color: options.color } : {}),
    })
  }

  const created = createTerrainSetGroupInTileset(setDocumentTileset(doc, ts), tilesetId, {
    name: options.name,
    mode: desiredSetMode,
    initialTerrainName: options.name,
    ...(options.color !== undefined ? { initialTerrainColor: options.color } : {}),
  })
  return { document: created.document, terrain: created.terrain }
}

export function updateTerrainInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  terrainId: Id,
  patch: {
    readonly name?: string
    readonly color?: string
    readonly mode?: AutotileRuleMode
  },
): ProjectDocument {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return doc
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const sets = ts.terrainSets ?? []
  if (!sets.some((g) => g.terrains.some((t) => t.id === terrainId))) return doc

  const nextSets = sets.map((g) => {
    const contains = g.terrains.some((t) => t.id === terrainId)
    if (!contains) return g
    const nextMode =
      patch.mode !== undefined ? autotileModeToTerrainSetMode(patch.mode) : g.mode
    return {
      ...g,
      mode: nextMode,
      terrains: g.terrains.map((t) =>
        t.id === terrainId
          ? {
              ...t,
              ...(patch.name !== undefined ? { name: normalizeTerrainName(patch.name) } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
            }
          : t,
      ),
    }
  })

  return setDocumentTileset(doc, {
    ...ts,
    terrainSets: nextSets,
    terrains: syncFlatTerrainsFromSets(nextSets),
  })
}

export function deleteTerrainInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  terrainId: Id,
): ProjectDocument {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs) return doc
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const nextSets = (ts.terrainSets ?? [])
    .map((g) => ({
      ...g,
      terrains: g.terrains.filter((t) => t.id !== terrainId),
    }))
    .filter((g) => g.terrains.length > 0 || (ts.terrainSets?.length ?? 0) === 1)

  const nextDefs = (ts.definitions ?? []).map((def) => {
    let updated = def
    if (updated.terrainRule) {
      if (updated.terrainRule.terrainId === terrainId) {
        const { terrainRule: _removed, terrainMask: _maskRemoved, ...rest } = updated
        updated = rest
      } else if (updated.terrainRule.peering.some((p) => p === terrainId)) {
        updated = {
          ...updated,
          terrainRule: {
            ...updated.terrainRule,
            peering: updated.terrainRule.peering.map((p) => (p === terrainId ? null : p)),
          },
        }
      }
    }
    if (updated.alternatives) {
      updated = {
        ...updated,
        alternatives: updated.alternatives.map((alt) => {
          if (!alt.terrainRule) return alt
          if (alt.terrainRule.terrainId === terrainId) {
            const { terrainRule: _r, ...rest } = alt
            return rest
          }
          if (alt.terrainRule.peering.some((p) => p === terrainId)) {
            return {
              ...alt,
              terrainRule: {
                ...alt.terrainRule,
                peering: alt.terrainRule.peering.map((p) => (p === terrainId ? null : p)),
              },
            }
          }
          return alt
        }),
      }
    }
    return updated
  })
  return setDocumentTileset(doc, {
    ...ts,
    terrainSets: nextSets,
    terrains: syncFlatTerrainsFromSets(nextSets),
    definitions: nextDefs,
  })
}

export function setTileTerrainRuleInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  rule: TileTerrainRule | null,
  alternativeId?: Id,
): ProjectDocument {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs?.definitions) return doc
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const terrains = ts.terrains ?? []
  const sets = ts.terrainSets ?? []
  const targetTerrain = rule ? terrains.find((t) => t.id === rule.terrainId) : undefined
  const targetSet = rule
    ? sets.find((g) => g.terrains.some((t) => t.id === rule.terrainId))
    : undefined

  const normalizeRule = (r: TileTerrainRule): TileTerrainRule => {
    const cleanPeering = r.peering.slice(0, 8)
    while (cleanPeering.length < 8) cleanPeering.push(null)
    const setId = r.terrainSetId ?? targetSet?.id
    const prob = r.probability ?? r.weight
    return {
      ...(setId !== undefined ? { terrainSetId: setId } : {}),
      terrainId: r.terrainId,
      peering: cleanPeering,
      ...(r.weight !== undefined && Number.isFinite(r.weight) && r.weight > 0
        ? { weight: r.weight }
        : {}),
      ...(prob !== undefined && Number.isFinite(prob) && prob > 0 ? { probability: prob } : {}),
    }
  }

  const nextDefs = (ts.definitions ?? []).map((def) => {
    if (def.id !== tileId) return def
    if (alternativeId) {
      if (!def.alternatives) return def
      const nextAlts = def.alternatives.map((alt) => {
        if (alt.id !== alternativeId) return alt
        if (!rule) {
          const { terrainRule: _r, ...rest } = alt
          return rest
        }
        return {
          ...alt,
          terrainRule: normalizeRule(rule),
        }
      })
      return { ...def, alternatives: nextAlts }
    }

    if (!rule) {
      const { terrainRule: _r, terrainMask: _m, ...rest } = def
      return rest
    }
    const normalizedRule = normalizeRule(rule)
    const edgeMask = blobMaskToEdgeBits(peeringToBlobMask(normalizedRule.peering, rule.terrainId))
    return {
      ...def,
      terrainRule: normalizedRule,
      terrainMask: formatTerrainMask(edgeMask, targetTerrain?.name ?? 'Terrain'),
    }
  })
  return setDocumentTileset(doc, { ...ts, definitions: nextDefs })
}

export type AutotileSheetPreset = 'blob47-seq' | 'edge16-seq' | 'minimal13-seq' | 'clear'

export function applyAutotileSheetPresetInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  terrainId: Id,
  preset: AutotileSheetPreset,
  startTileIndex = 0,
): ProjectDocument {
  const rawTs = doc.tilesets?.[tilesetId]
  if (!rawTs?.definitions || rawTs.definitions.length === 0) return doc
  const ts = ensureExplicitTerrainsOnTileset(rawTs)
  const terrains = ts.terrains ?? []
  const terrain = terrains.find((t) => t.id === terrainId)
  if (!terrain) return doc

  if (preset === 'clear') {
    const clearedDefs = (ts.definitions ?? []).map((def) => {
      if (def.terrainRule?.terrainId !== terrainId) return def
      const { terrainRule: _r, terrainMask: _m, ...rest } = def
      return rest
    })
    return setDocumentTileset(doc, { ...ts, definitions: clearedDefs })
  }

  const masks =
    preset === 'edge16-seq'
      ? Array.from({ length: 16 }, (_, bits) => edgeBitsToBlobMask(bits))
      : preset === 'minimal13-seq'
        ? MINIMAL_13_BLOB_MASKS
        : BLOB_47_CANONICAL_MASKS
  const mode: AutotileRuleMode = preset === 'edge16-seq' ? 'edge4' : 'blob47'
  const setMode = autotileModeToTerrainSetMode(mode)

  const nextSets = (ts.terrainSets ?? []).map((g) =>
    g.terrains.some((t) => t.id === terrainId) ? { ...g, mode: setMode } : g,
  )
  const targetSetId = nextSets.find((g) => g.terrains.some((t) => t.id === terrainId))?.id
  const start = Math.max(0, Math.round(startTileIndex))
  const nextDefs = [...(ts.definitions ?? [])]
  for (let offset = 0; offset < masks.length; offset += 1) {
    const defIdx = start + offset
    if (defIdx >= nextDefs.length) break
    const def = nextDefs[defIdx]!
    const blobMask = masks[offset]!
    const peering = blobMaskToPeering(blobMask, terrainId, mode)
    const edgeBits = blobMaskToEdgeBits(blobMask)
    nextDefs[defIdx] = {
      ...def,
      terrainRule: {
        ...(targetSetId !== undefined ? { terrainSetId: targetSetId } : {}),
        terrainId,
        peering,
        weight: 1,
        probability: 1,
      },
      terrainMask: formatTerrainMask(edgeBits, terrain.name),
    }
  }
  return setDocumentTileset(doc, {
    ...ts,
    terrainSets: nextSets,
    terrains: syncFlatTerrainsFromSets(nextSets),
    definitions: nextDefs,
  })
}

export function getTerrainCoverageSummary(
  tileset: TilesetAsset | null | undefined,
  terrainId: Id,
): {
  readonly mappedTiles: number
  readonly uniqueMasks: number
  readonly expectedMasks: number
} {
  if (!tileset) return { mappedTiles: 0, uniqueMasks: 0, expectedMasks: 47 }
  const terrains = resolveTilesetTerrains(tileset)
  const terrain = terrains.find((t) => t.id === terrainId)
  if (!terrain) return { mappedTiles: 0, uniqueMasks: 0, expectedMasks: 47 }
  const expectedMasks = terrain.mode === 'blob47' ? 47 : 16
  const uniqueMasks = new Set<number>()
  let mappedTiles = 0

  const recordRule = (rule: TileTerrainRule | null | undefined) => {
    if (!rule || rule.terrainId !== terrainId) return
    mappedTiles += 1
    let mask = peeringToBlobMask(rule.peering, terrainId)
    if (terrain.mode === 'blob47') mask = canonicalizeBlobMask(mask)
    else if (terrain.mode === 'edge4') mask = blobMaskToEdgeBits(mask)
    else if (terrain.mode === 'corner') {
      mask =
        (rule.peering[1] === terrainId ? 1 : 0) |
        (rule.peering[3] === terrainId ? 2 : 0) |
        (rule.peering[5] === terrainId ? 4 : 0) |
        (rule.peering[7] === terrainId ? 8 : 0)
    }
    uniqueMasks.add(mask)
  }

  for (const def of tileset.definitions ?? []) {
    recordRule(resolveDefinitionTerrainRule(def, terrains))
    if (def.alternatives) {
      for (const alt of def.alternatives) {
        recordRule(alt.terrainRule)
      }
    }
  }
  return { mappedTiles, uniqueMasks: uniqueMasks.size, expectedMasks }
}

// ============================================================================
// 9-Slice Templates (Strictly Spatial, Distinct from Neighbor Autotiling)
// ============================================================================

export function createNineSliceInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  options: {
    readonly name: string
    readonly tileIds?: readonly (Id | null)[]
  },
): { readonly document: ProjectDocument; readonly nineSlice: TilesetNineSliceTemplate | null } {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts) return { document: doc, nineSlice: null }
  const normalizedIds: (Id | null)[] = Array.from(
    { length: 9 },
    (_, i) => options.tileIds?.[i] ?? null,
  )
  const nineSlice: TilesetNineSliceTemplate = {
    id: makeNineSliceId('ns'),
    name: options.name.trim() || `9-Slice ${(ts.nineSlices?.length ?? 0) + 1}`,
    tileIds: normalizedIds,
  }
  return {
    document: setDocumentTileset(doc, {
      ...ts,
      nineSlices: [...(ts.nineSlices ?? []), nineSlice],
    }),
    nineSlice,
  }
}

export function updateNineSliceInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  nineSliceId: Id,
  patch: {
    readonly name?: string
    readonly tileIds?: readonly (Id | null)[]
  },
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.nineSlices) return doc
  const next = ts.nineSlices.map((ns) => {
    if (ns.id !== nineSliceId) return ns
    const nextIds =
      patch.tileIds !== undefined
        ? Array.from({ length: 9 }, (_, i) => patch.tileIds![i] ?? null)
        : ns.tileIds
    return {
      ...ns,
      ...(patch.name !== undefined ? { name: patch.name.trim() || ns.name } : {}),
      tileIds: nextIds,
    }
  })
  return setDocumentTileset(doc, { ...ts, nineSlices: next })
}

export function deleteNineSliceInTileset(
  doc: ProjectDocument,
  tilesetId: Id,
  nineSliceId: Id,
): ProjectDocument {
  const ts = doc.tilesets?.[tilesetId]
  if (!ts || !ts.nineSlices) return doc
  return setDocumentTileset(doc, {
    ...ts,
    nineSlices: ts.nineSlices.filter((ns) => ns.id !== nineSliceId),
  })
}

export function computeNineSlicePlacements(
  columns: number,
  rows: number,
  tilesetId: Id,
  nineSlice: TilesetNineSliceTemplate,
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
): TilemapCellPlacement[] {
  if (columns <= 0 || rows <= 0) return []
  const c0 = Math.max(0, Math.min(columns - 1, Math.min(Math.round(aCol), Math.round(bCol))))
  const c1 = Math.max(0, Math.min(columns - 1, Math.max(Math.round(aCol), Math.round(bCol))))
  const r0 = Math.max(0, Math.min(rows - 1, Math.min(Math.round(aRow), Math.round(bRow))))
  const r1 = Math.max(0, Math.min(rows - 1, Math.max(Math.round(aRow), Math.round(bRow))))
  const w = c1 - c0 + 1
  const h = r1 - r0 + 1

  const out: TilemapCellPlacement[] = []
  for (let row = r0; row <= r1; row += 1) {
    const gy = h === 1 ? 1 : row === r0 ? 0 : row === r1 ? 2 : 1
    for (let col = c0; col <= c1; col += 1) {
      const gx = w === 1 ? 1 : col === c0 ? 0 : col === c1 ? 2 : 1
      let tileId = nineSlice.tileIds[gy * 3 + gx] ?? null
      if (!tileId && (w === 1 || h === 1)) {
        tileId = nineSlice.tileIds[4] ?? nineSlice.tileIds.find((id) => id !== null) ?? null
      }
      if (!tileId) continue
      out.push({
        col,
        row,
        cell: {
          tilesetId,
          tileId,
          flipX: false,
          flipY: false,
          rotation: 0,
        },
      })
    }
  }
  return out
}

export function paintNineSliceRectInDocument(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id,
  nineSliceId: Id,
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc
  const tileset = doc.tilesets?.[tilesetId]
  const nineSlice = tileset?.nineSlices?.find((ns) => ns.id === nineSliceId)
  if (!nineSlice) return doc
  const placements = computeNineSlicePlacements(
    tilemap.columns,
    tilemap.rows,
    tilesetId,
    nineSlice,
    aCol,
    aRow,
    bCol,
    bRow,
  )
  if (placements.length === 0) return doc
  return applyTilemapCellEditsInDocument(doc, layerId, placements)
}

// ============================================================================
// Tilemap Autotile Painting, Erasing, Neighbor Sync & Manual Overrides
// ============================================================================

export interface PaintTerrainOptions {
  readonly terrainId?: Id
  readonly connectMapEdges?: boolean
  readonly variationSeed?: number
}

interface PendingTerrainCellState {
  readonly tilesetId: Id
  readonly terrainId: Id
  readonly manualOverride: boolean
}

function getLayerTerrainInfoAt(
  doc: ProjectDocument,
  layer: TilemapLayer,
  tilemap: TilemapProjectData,
  col: number,
  row: number,
  pendingMap?: ReadonlyMap<string, PendingTerrainCellState | null>,
): PendingTerrainCellState | null {
  const key = `${col},${row}`
  if (pendingMap?.has(key)) {
    return pendingMap.get(key) ?? null
  }
  const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
  if (!cell) return null
  const ts = doc.tilesets?.[cell.tilesetId]
  const terrainId = getCellTerrainId(cell, ts)
  if (!terrainId) return null
  return {
    tilesetId: cell.tilesetId,
    terrainId,
    manualOverride: cell.manualOverride === true,
  }
}

function computeTerrainUpdates(
  doc: ProjectDocument,
  layer: TilemapLayer,
  tilemap: TilemapProjectData,
  pendingMap: ReadonlyMap<string, PendingTerrainCellState | null>,
  seedCoords: readonly { readonly col: number; readonly row: number }[],
  options: { readonly connectMapEdges?: boolean; readonly variationSeed?: number } = {},
): TilemapCellPlacement[] {
  const connectEdges = options.connectMapEdges === true
  const variationSeed = options.variationSeed ?? 0

  const affectedMap = new Map<string, { readonly col: number; readonly row: number }>()
  for (const pt of seedCoords) {
    if (pt.col < 0 || pt.row < 0 || pt.col >= tilemap.columns || pt.row >= tilemap.rows) continue
    const key = `${pt.col},${pt.row}`
    affectedMap.set(key, pt)
    for (const [dc, dr] of PEERING_DELTAS) {
      const nc = pt.col + dc
      const nr = pt.row + dr
      if (nc < 0 || nr < 0 || nc >= tilemap.columns || nr >= tilemap.rows) continue
      const nInfo = getLayerTerrainInfoAt(doc, layer, tilemap, nc, nr, pendingMap)
      if (nInfo && !nInfo.manualOverride) {
        affectedMap.set(`${nc},${nr}`, { col: nc, row: nr })
      }
    }
  }

  const placements: TilemapCellPlacement[] = []
  for (const pt of affectedMap.values()) {
    const key = `${pt.col},${pt.row}`
    if (pendingMap.has(key) && pendingMap.get(key) === null) {
      placements.push({ col: pt.col, row: pt.row, cell: null })
      continue
    }
    const info = getLayerTerrainInfoAt(doc, layer, tilemap, pt.col, pt.row, pendingMap)
    if (!info || info.manualOverride) continue

    const ts = doc.tilesets?.[info.tilesetId]
    if (!ts) continue
    const terrains = resolveTilesetTerrains(ts)
    const terrain = terrains.find((t) => t.id === info.terrainId)
    if (!terrain) continue

    const groups = resolveTilesetTerrainGroups(ts)
    const owningSet = groups.find((g) => g.terrains.some((t) => t.id === info.terrainId))
    const allowedInSet = owningSet ? new Set(owningSet.terrains.map((t) => t.id)) : null

    const actualPeering: (Id | null)[] = PEERING_DELTAS.map(([dc, dr]) => {
      const nc = pt.col + dc
      const nr = pt.row + dr
      if (nc < 0 || nr < 0 || nc >= tilemap.columns || nr >= tilemap.rows) {
        return connectEdges ? info.terrainId : null
      }
      const neighborInfo = getLayerTerrainInfoAt(doc, layer, tilemap, nc, nr, pendingMap)
      if (!neighborInfo) return null
      if (neighborInfo.tilesetId !== info.tilesetId) return null
      if (allowedInSet && !allowedInSet.has(neighborInfo.terrainId)) return null
      return neighborInfo.terrainId
    })

    const picked = selectTileForTerrainNeighborhood(
      ts,
      terrain,
      actualPeering,
      pt.col,
      pt.row,
      variationSeed,
    )
    if (!picked) continue

    const persistTerrainId = isLegacyVirtualTerrainId(terrain.id) ? undefined : terrain.id
    placements.push({
      col: pt.col,
      row: pt.row,
      cell: {
        tilesetId: info.tilesetId,
        tileId: picked.definition.id,
        flipX: false,
        flipY: false,
        rotation: 0,
        ...(picked.alternativeId !== undefined ? { alternativeId: picked.alternativeId } : {}),
        ...(persistTerrainId !== undefined ? { terrainId: persistTerrainId } : {}),
      },
    })
  }
  return placements
}

export function paintTerrainCellsInDocument(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id,
  coords: readonly { readonly col: number; readonly row: number }[],
  options: PaintTerrainOptions = {},
): { readonly document: ProjectDocument; readonly paintedCount: number } {
  const tilemap = doc.tilemap
  if (!tilemap || coords.length === 0) return { document: doc, paintedCount: 0 }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, paintedCount: 0 }
  const tileset = doc.tilesets?.[tilesetId]
  if (!tileset) return { document: doc, paintedCount: 0 }

  const terrains = resolveTilesetTerrains(tileset)
  const targetTerrain = options.terrainId
    ? terrains.find((t) => t.id === options.terrainId)
    : terrains[0]
  if (!targetTerrain) return { document: doc, paintedCount: 0 }

  const hasAnyTile = (tileset.definitions ?? []).some((def) => {
    if (resolveDefinitionTerrainRule(def, terrains)?.terrainId === targetTerrain.id) return true
    return Boolean(def.alternatives?.some((alt) => alt.terrainRule?.terrainId === targetTerrain.id))
  })
  if (!hasAnyTile) return { document: doc, paintedCount: 0 }

  const pendingMap = new Map<string, PendingTerrainCellState | null>()
  const validCoords: Array<{ readonly col: number; readonly row: number }> = []
  for (const pt of coords) {
    if (pt.col < 0 || pt.row < 0 || pt.col >= tilemap.columns || pt.row >= tilemap.rows) continue
    const key = `${pt.col},${pt.row}`
    if (pendingMap.has(key)) continue
    pendingMap.set(key, {
      tilesetId,
      terrainId: targetTerrain.id,
      manualOverride: false,
    })
    validCoords.push(pt)
  }
  if (validCoords.length === 0) return { document: doc, paintedCount: 0 }

  const placements = computeTerrainUpdates(doc, layer, tilemap, pendingMap, validCoords, options)
  const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, placements)
  return { document: nextDoc, paintedCount: validCoords.length }
}

export function previewTerrainPlacements(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id,
  coords: readonly { readonly col: number; readonly row: number }[],
  options: PaintTerrainOptions = {},
): TilemapCellPlacement[] {
  const tilemap = doc.tilemap
  if (!tilemap || coords.length === 0) return []
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer) return []
  const tileset = doc.tilesets?.[tilesetId]
  if (!tileset) return []
  const terrains = resolveTilesetTerrains(tileset)
  const targetTerrain = options.terrainId
    ? terrains.find((t) => t.id === options.terrainId)
    : terrains[0]
  if (!targetTerrain) return []

  const pendingMap = new Map<string, PendingTerrainCellState | null>()
  const validCoords: Array<{ readonly col: number; readonly row: number }> = []
  for (const pt of coords) {
    if (pt.col < 0 || pt.row < 0 || pt.col >= tilemap.columns || pt.row >= tilemap.rows) continue
    const key = `${pt.col},${pt.row}`
    if (pendingMap.has(key)) continue
    pendingMap.set(key, {
      tilesetId,
      terrainId: targetTerrain.id,
      manualOverride: false,
    })
    validCoords.push(pt)
  }
  if (validCoords.length === 0) return []
  return computeTerrainUpdates(doc, layer, tilemap, pendingMap, validCoords, options)
}

export function eraseTerrainCellsInDocument(
  doc: ProjectDocument,
  layerId: Id,
  coords: readonly { readonly col: number; readonly row: number }[],
  options: { readonly connectMapEdges?: boolean; readonly variationSeed?: number } = {},
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap || coords.length === 0) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc

  const pendingMap = new Map<string, PendingTerrainCellState | null>()
  const validCoords: Array<{ readonly col: number; readonly row: number }> = []
  for (const pt of coords) {
    if (pt.col < 0 || pt.row < 0 || pt.col >= tilemap.columns || pt.row >= tilemap.rows) continue
    const key = `${pt.col},${pt.row}`
    if (pendingMap.has(key)) continue
    pendingMap.set(key, null)
    validCoords.push(pt)
  }
  if (validCoords.length === 0) return doc

  const placements = computeTerrainUpdates(doc, layer, tilemap, pendingMap, validCoords, options)
  return applyTilemapCellEditsInDocument(doc, layerId, placements)
}

export function refreshTerrainNeighborsInDocument(
  doc: ProjectDocument,
  layerId: Id,
  mutatedCoords: readonly { readonly col: number; readonly row: number }[],
  options: { readonly connectMapEdges?: boolean; readonly variationSeed?: number } = {},
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap || mutatedCoords.length === 0) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc

  const hasAnyTerrains = Object.values(doc.tilesets ?? {}).some(
    (ts) => resolveTilesetTerrains(ts).length > 0,
  )
  if (!hasAnyTerrains) return doc

  const candidateCoords: Array<{ readonly col: number; readonly row: number }> = []
  const seen = new Set<string>()
  for (const pt of mutatedCoords) {
    for (const [dc, dr] of PEERING_DELTAS) {
      const nc = pt.col + dc
      const nr = pt.row + dr
      if (nc < 0 || nr < 0 || nc >= tilemap.columns || nr >= tilemap.rows) continue
      const key = `${nc},${nr}`
      if (seen.has(key)) continue
      seen.add(key)
      const info = getLayerTerrainInfoAt(doc, layer, tilemap, nc, nr)
      if (info && !info.manualOverride) {
        candidateCoords.push({ col: nc, row: nr })
      }
    }
  }
  if (candidateCoords.length === 0) return doc

  const placements = computeTerrainUpdates(
    doc,
    layer,
    tilemap,
    new Map(),
    candidateCoords,
    options,
  )
  return placements.length > 0 ? applyTilemapCellEditsInDocument(doc, layerId, placements) : doc
}

export function rectTerrainInDocument(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id,
  aCol: number,
  aRow: number,
  bCol: number,
  bRow: number,
  options: PaintTerrainOptions = {},
): { readonly document: ProjectDocument; readonly paintedCount: number } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, paintedCount: 0 }
  const c0 = Math.max(0, Math.min(tilemap.columns - 1, Math.min(Math.round(aCol), Math.round(bCol))))
  const c1 = Math.max(0, Math.min(tilemap.columns - 1, Math.max(Math.round(aCol), Math.round(bCol))))
  const r0 = Math.max(0, Math.min(tilemap.rows - 1, Math.min(Math.round(aRow), Math.round(bRow))))
  const r1 = Math.max(0, Math.min(tilemap.rows - 1, Math.max(Math.round(aRow), Math.round(bRow))))
  const coords: Array<{ readonly col: number; readonly row: number }> = []
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1) {
      coords.push({ col, row })
    }
  }
  return paintTerrainCellsInDocument(doc, layerId, tilesetId, coords, options)
}

export function floodFillTerrainInDocument(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id,
  startCol: number,
  startRow: number,
  options: PaintTerrainOptions = {},
): { readonly document: ProjectDocument; readonly paintedCount: number } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, paintedCount: 0 }
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return { document: doc, paintedCount: 0 }
  if (
    startCol < 0 ||
    startRow < 0 ||
    startCol >= tilemap.columns ||
    startRow >= tilemap.rows
  ) {
    return { document: doc, paintedCount: 0 }
  }

  const startCell = getTilemapCellFromLayer(layer, startCol, startRow, tilemap.chunkSize)
  const startTerrainId = getCellTerrainId(
    startCell,
    startCell ? doc.tilesets?.[startCell.tilesetId] : undefined,
  )

  const matchesSeed = (c: number, r: number): boolean => {
    const cell = getTilemapCellFromLayer(layer, c, r, tilemap.chunkSize)
    if (startCell === null) return cell === null
    if (cell === null) return false
    if (startTerrainId !== null) {
      const candTerrain = getCellTerrainId(cell, doc.tilesets?.[cell.tilesetId])
      return candTerrain === startTerrainId && cell.tilesetId === startCell.tilesetId
    }
    return cell.tilesetId === startCell.tilesetId && cell.tileId === startCell.tileId
  }

  const visited = new Uint8Array(tilemap.columns * tilemap.rows)
  const queue: number[] = [startCol, startRow]
  visited[startRow * tilemap.columns + startCol] = 1
  const coords: Array<{ readonly col: number; readonly row: number }> = []

  for (let i = 0; i < queue.length; i += 2) {
    const col = queue[i]!
    const row = queue[i + 1]!
    coords.push({ col, row })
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
      if (!matchesSeed(nc, nr)) continue
      visited[idx] = 1
      queue.push(nc, nr)
    }
  }

  return paintTerrainCellsInDocument(doc, layerId, tilesetId, coords, options)
}

export function reapplyAutotileSelectionInDocument(
  doc: ProjectDocument,
  layerId: Id,
  rect: { readonly col: number; readonly row: number; readonly width: number; readonly height: number },
  options: { readonly connectMapEdges?: boolean; readonly variationSeed?: number } = {},
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc

  const pendingMap = new Map<string, PendingTerrainCellState | null>()
  const seeds: Array<{ readonly col: number; readonly row: number }> = []
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      const col = rect.col + dx
      const row = rect.row + dy
      if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
      const info = getLayerTerrainInfoAt(doc, layer, tilemap, col, row)
      if (!info) continue
      pendingMap.set(`${col},${row}`, { ...info, manualOverride: false })
      seeds.push({ col, row })
    }
  }
  if (seeds.length === 0) return doc
  const placements = computeTerrainUpdates(doc, layer, tilemap, pendingMap, seeds, options)
  return applyTilemapCellEditsInDocument(doc, layerId, placements)
}

export function setSelectionManualOverrideInDocument(
  doc: ProjectDocument,
  layerId: Id,
  rect: { readonly col: number; readonly row: number; readonly width: number; readonly height: number },
  manualOverride: boolean,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const layer = tilemap.layers.find((l) => l.id === layerId)
  if (!layer || layer.locked) return doc

  const placements: TilemapCellPlacement[] = []
  for (let dy = 0; dy < rect.height; dy += 1) {
    for (let dx = 0; dx < rect.width; dx += 1) {
      const col = rect.col + dx
      const row = rect.row + dy
      if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
      const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
      if (!cell) continue
      const { manualOverride: _old, ...rest } = cell
      placements.push({
        col,
        row,
        cell: manualOverride ? { ...rest, manualOverride: true } : rest,
      })
    }
  }
  return placements.length > 0 ? applyTilemapCellEditsInDocument(doc, layerId, placements) : doc
}
