import {
  DEFAULT_ENGINE_VERSION,
  MAX_CANVAS_AREA,
  MAX_CANVAS_SIZE,
  MAX_LAYER_GROUP_DEPTH,
  MIN_CANVAS_SIZE,
  PIXEL_VERSION_INDEXED8,
  PIXEL_VERSION_RGBA8,
  PROJECT_FORMAT_VERSION,
} from './constants'
import { createIdFactory, type Id, type IdFactory } from './ids'
import {
  addPaletteColor,
  createPalette,
  setPaletteColor,
} from './palette'
import {
  assertBufferMatchesCanvas,
  clonePixelBuffer,
  createEmptyPixelBuffer,
  createPixelBufferFromBytes,
  type PixelBuffer,
} from './pixel-buffer'
import type {
  ArtworkStats,
  Cel,
  Frame,
  FrameTag,
  Guide,
  Layer3DRoleConfig,
  LayerKind,
  LayerNode,
  MagicLayerConfig,
  OffCanvasPixel,
  Palette,
  PixelColorMode,
  ProjectDocument,
  ReferenceLayerConfig,
  TextObject,
  TilemapContent,
  TilemapLayerConfig,
  TilesetAsset,
} from './types'
import {
  cloneDocumentEffect,
  normalizeDocumentEffects,
  type DocumentEffect,
} from './effects'
import { UNASSIGNED_TILE_INDEX } from './types'
import {
  cloneTilemapProjectData,
  cloneTilesetAsset,
  cloneTilesetSources,
} from './tilemap'
import { normalizePerspectiveGuideConfig } from './grid'
import { assertValidDocument } from './validation'

export interface OperationOptions {
  readonly idFactory?: IdFactory
}

export interface CreateDocumentOptions extends OperationOptions {
  readonly id?: Id
  readonly title?: string
  readonly width?: number
  readonly height?: number
  readonly colorMode?: PixelColorMode
  readonly paletteColors?: readonly string[]
  readonly paletteId?: Id
  readonly engineVersion?: string
  readonly now?: string
  readonly stats?: Partial<ArtworkStats>
}

export const DEFAULT_ARTWORK_STATS: ArtworkStats = {
  timeSpentSeconds: 0,
  strokeCount: 0,
  undoCount: 0,
  redoCount: 0,
}

function clampStatUint32(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0
  return Math.min(0xffffffff, Math.floor(value))
}

export function normalizeArtworkStats(stats?: Partial<ArtworkStats> | null): ArtworkStats {
  if (stats === undefined || stats === null) {
    return { ...DEFAULT_ARTWORK_STATS }
  }
  return {
    timeSpentSeconds: clampStatUint32(stats.timeSpentSeconds),
    strokeCount: clampStatUint32(stats.strokeCount),
    undoCount: clampStatUint32(stats.undoCount),
    redoCount: clampStatUint32(stats.redoCount),
  }
}

export interface AddFrameOptions extends OperationOptions {
  readonly id?: Id
  readonly name?: string
  readonly durationMs?: number
  readonly activate?: boolean
  readonly insertAt?: number
}

export interface DuplicateFrameOptions extends OperationOptions {
  readonly id?: Id
  readonly name?: string
  readonly link?: boolean
  readonly insertAt?: number
}

export interface AddLayerOptions extends OperationOptions {
  readonly id?: Id
  readonly name?: string
  readonly kind?: LayerKind
  readonly parentId?: Id | null
  readonly opacity?: number
  readonly blend?: string
  readonly visible?: boolean
  readonly locked?: boolean
  readonly alphaLock?: boolean
  readonly colorTag?: string | null
  readonly collapsed?: boolean
  readonly linkOnDuplicate?: boolean
  readonly clippingMask?: boolean
  readonly croppingMask?: boolean
  readonly groupMask?: boolean
  readonly fxOutline?: string | null
  readonly fxColorOverlay?: string | null
  readonly fxPattern?: 'checker' | 'stripes' | 'dots' | null
  readonly fxAntiAlias?: boolean
  readonly tilesetId?: Id
  readonly tilemapConfig?: TilemapLayerConfig
  readonly magicConfig?: MagicLayerConfig
  readonly referenceConfig?: ReferenceLayerConfig
}

export interface MoveLayerOptions extends OperationOptions {
  readonly parentId: Id | null
  readonly index?: number
}

export interface LinkCelOptions {
  readonly sourceCelId: Id
  readonly confirmReplace: true
}

const DEFAULT_PALETTE = ['#ffffff', '#000000'] as const

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

type MutableProjectDocument = Omit<
  Mutable<ProjectDocument>,
  'rootLayerIds' | 'frames' | 'guides' | 'layers' | 'cels' | 'textObjects' | 'tilesets'
> & {
  rootLayerIds: Id[]
  frames: Frame[]
  guides: Guide[]
  layers: Record<Id, LayerNode>
  cels: Record<Id, Cel>
  tilesets?: Record<Id, TilesetAsset>
  textObjects: Record<Id, TextObject>
}

function cloneShell(doc: ProjectDocument): MutableProjectDocument {
  const layers: Record<Id, LayerNode> = {}
  for (const [id, layer] of Object.entries(doc.layers)) {
    layers[id] = { ...layer, children: [...layer.children] }
  }

  const cels: Record<Id, Cel> = {}
  for (const [id, cel] of Object.entries(doc.cels)) {
    cels[id] = {
      ...cel,
      ...(cel.offCanvasPixels !== undefined
        ? { offCanvasPixels: cel.offCanvasPixels.map((pixel) => ({ ...pixel })) }
        : {}),
      ...(cel.tilemapContent !== undefined
        ? {
            tilemapContent: {
              ...cel.tilemapContent,
              tileIndices: [...cel.tilemapContent.tileIndices],
            },
          }
        : {}),
    }
  }

  let tilesets: Record<Id, TilesetAsset> | undefined
  if (doc.tilesets !== undefined) {
    tilesets = {}
    for (const [id, ts] of Object.entries(doc.tilesets)) {
      tilesets[id] = cloneTilesetAsset(ts)
    }
  }

  const textObjects: Record<Id, TextObject> = {}
  for (const [id, text] of Object.entries(doc.textObjects)) {
    textObjects[id] = { ...text }
  }

  return {
    ...doc,
    meta: { ...doc.meta, tags: [...doc.meta.tags] },
    canvas: { ...doc.canvas },
    palette: {
      ...doc.palette,
      colors: [...doc.palette.colors],
      ...(doc.palette.layoutSlots !== undefined
        ? { layoutSlots: [...doc.palette.layoutSlots] }
        : {}),
    },
    rootLayerIds: [...doc.rootLayerIds],
    layers,
    frames: doc.frames.map((frame) => ({
      ...frame,
      tags: frame.tags.map((tag) => ({ ...tag })),
    })),
    cels,
    ...(tilesets !== undefined ? { tilesets } : {}),
    ...(doc.tilesetSources !== undefined
      ? { tilesetSources: cloneTilesetSources(doc.tilesetSources) }
      : {}),
    guides: [...doc.guides],
    symmetry: { ...doc.symmetry, axes: [...doc.symmetry.axes] },
    textObjects,
    ...(doc.stats !== undefined ? { stats: { ...doc.stats } } : {}),
    ...(doc.effects !== undefined
      ? { effects: doc.effects.map((fx) => cloneDocumentEffect(fx)) }
      : {}),
    ...(doc.tilemap !== undefined
      ? { tilemap: cloneTilemapProjectData(doc.tilemap) }
      : {}),
  }
}

function touch(doc: ProjectDocument): ProjectDocument {
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
  }
}

function finalize(doc: MutableProjectDocument): ProjectDocument {
  const next = touch(doc)
  assertValidDocument(next)
  return next
}

function requireLayer(doc: ProjectDocument, layerId: Id): LayerNode {
  const layer = doc.layers[layerId]
  if (!layer) throw new Error(`Layer not found: ${layerId}`)
  return layer
}

function requireFrame(doc: ProjectDocument, frameId: Id): Frame {
  const frame = doc.frames.find((candidate) => candidate.id === frameId)
  if (!frame) throw new Error(`Frame not found: ${frameId}`)
  return frame
}

function requireCel(doc: ProjectDocument, celId: Id): Cel {
  const cel = doc.cels[celId]
  if (!cel) throw new Error(`Cel not found: ${celId}`)
  return cel
}

function depthOfLayer(doc: ProjectDocument, layerId: Id): number {
  const seen = new Set<Id>()
  let current: LayerNode = requireLayer(doc, layerId)
  let depth = 0
  while (current.parentId !== null) {
    if (seen.has(current.id)) throw new Error(`Layer cycle detected: ${layerId}`)
    seen.add(current.id)
    current = requireLayer(doc, current.parentId)
    depth += 1
  }
  return depth
}

function descendantsOf(doc: ProjectDocument, layerId: Id): Set<Id> {
  const result = new Set<Id>()
  const queue: Id[] = [layerId]
  while (queue.length > 0) {
    const currentId = queue.shift()
    if (!currentId) continue
    const layer = doc.layers[currentId]
    if (!layer) continue
    for (const childId of layer.children) {
      if (result.has(childId)) continue
      result.add(childId)
      queue.push(childId)
    }
  }
  return result
}

function maxSubtreeDepth(doc: ProjectDocument, layerId: Id, visited = new Set<Id>()): number {
  if (visited.has(layerId)) return 0
  visited.add(layerId)
  const layer = doc.layers[layerId]
  if (!layer || layer.children.length === 0) return 0
  let max = 0
  for (const childId of layer.children) {
    max = Math.max(max, 1 + maxSubtreeDepth(doc, childId, visited))
  }
  return max
}

function assertCanParent(
  doc: ProjectDocument,
  layerId: Id | null,
  _kind: LayerKind,
  parentId: Id,
): void {
  const parent = requireLayer(doc, parentId)
  if (parent.kind !== 'group') throw new Error(`Parent is not a group: ${parentId}`)
  if (layerId !== null && (parent.id === layerId || descendantsOf(doc, layerId).has(parentId))) {
    throw new Error('Cannot move a layer into its own descendant')
  }
  const subDepth = layerId !== null ? maxSubtreeDepth(doc, layerId) : 0
  if (depthOfLayer(doc, parentId) + 1 + subDepth > MAX_LAYER_GROUP_DEPTH) {
    throw new Error(`Layer group depth cannot exceed ${MAX_LAYER_GROUP_DEPTH}`)
  }
}

function blankCelBuffer(doc: ProjectDocument): PixelBuffer {
  return doc.colorMode === 'indexed8'
    ? createEmptyPixelBuffer('indexed8', doc.canvas.width, doc.canvas.height, doc.palette.id)
    : createEmptyPixelBuffer('rgba8', doc.canvas.width, doc.canvas.height)
}

function linkWouldCycle(doc: ProjectDocument, targetCelId: Id, sourceCelId: Id): boolean {
  const seen = new Set<Id>()
  let currentId: Id | null = sourceCelId
  while (currentId !== null) {
    if (currentId === targetCelId) return true
    if (seen.has(currentId)) return true
    seen.add(currentId)
    const current: Cel | undefined = doc.cels[currentId]
    if (!current) return false
    currentId = current.linkedFrom
  }
  return false
}

export function createDocument(options: CreateDocumentOptions = {}): ProjectDocument {
  const idFactory = options.idFactory ?? createIdFactory()
  const width = options.width ?? 32
  const height = options.height ?? 32
  const colorMode = options.colorMode ?? 'indexed8'
  const paletteId = options.paletteId ?? idFactory('palette')
  const palette = createPalette(
    paletteId,
    options.paletteColors ?? DEFAULT_PALETTE,
    colorMode === 'indexed8',
  )
  const layerId = idFactory('layer')
  const frameId = idFactory('frame')
  const celId = idFactory('cel')
  const now = options.now ?? new Date().toISOString()

  const layer: LayerNode = {
    id: layerId,
    parentId: null,
    kind: 'raster',
    name: 'Layer 1',
    visible: true,
    locked: false,
    opacity: 100,
    blend: 'normal',
    children: [],
    alphaLock: false,
  }
  const frame: Frame = {
    id: frameId,
    name: 'Frame 1',
    durationMs: 100,
    tags: [],
  }
  const buffer =
    colorMode === 'indexed8'
      ? createEmptyPixelBuffer('indexed8', width, height, paletteId)
      : createEmptyPixelBuffer('rgba8', width, height)
  const cel: Cel = {
    id: celId,
    layerId,
    frameId,
    buffer,
    opacity: 100,
    zIndexOverride: null,
    linkedFrom: null,
  }

  const doc: ProjectDocument = {
    id: options.id ?? idFactory('doc'),
    projectVersion: PROJECT_FORMAT_VERSION,
    pixelVersion: colorMode === 'indexed8' ? PIXEL_VERSION_INDEXED8 : PIXEL_VERSION_RGBA8,
    engineVersion: options.engineVersion ?? DEFAULT_ENGINE_VERSION,
    legacySourceVersion: null,
    meta: {
      title: options.title ?? 'Untitled',
      createdAt: now,
      updatedAt: now,
      authorHint: null,
      tags: [],
      sourceAttribution: null,
    },
    canvas: { width, height, background: 'paper' },
    colorMode,
    palette,
    rootLayerIds: [layerId],
    layers: { [layerId]: layer },
    frames: [frame],
    activeFrameId: frameId,
    cels: { [celId]: cel },
    selection: null,
    guides: [],
    symmetry: { x: false, y: false, axes: [] },
    textObjects: {},
    stats: normalizeArtworkStats(options.stats),
  }
  assertValidDocument(doc)
  return doc
}

export function findCel(
  doc: ProjectDocument,
  layerId: Id,
  frameId: Id,
): Cel | null {
  for (const cel of Object.values(doc.cels)) {
    if (cel.layerId === layerId && cel.frameId === frameId) return cel
  }
  return null
}

function shiftTagsForInsert(frames: Frame[], insertIdx: number): void {
  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i]!
    if (f.tags.length === 0) continue
    frames[i] = {
      ...f,
      tags: f.tags.map((tag) => ({
        ...tag,
        start: tag.start >= insertIdx ? tag.start + 1 : tag.start,
        end: tag.end >= insertIdx ? tag.end + 1 : tag.end,
      })),
    }
  }
}

export function addFrame(doc: ProjectDocument, options: AddFrameOptions = {}): ProjectDocument {
  const idFactory = options.idFactory ?? createIdFactory()
  const next = cloneShell(doc)
  const insertAt =
    options.insertAt !== undefined
      ? Math.max(0, Math.min(next.frames.length, options.insertAt))
      : next.frames.length
  shiftTagsForInsert(next.frames, insertAt)
  const frame: Frame = {
    id: options.id ?? idFactory('frame'),
    name: options.name ?? `Frame ${doc.frames.length + 1}`,
    durationMs: options.durationMs ?? 100,
    tags: [],
  }
  const updatedFrames = [...next.frames]
  updatedFrames.splice(insertAt, 0, frame)
  next.frames = updatedFrames

  for (const layer of Object.values(next.layers)) {
    if (layer.kind !== 'raster' && layer.kind !== 'tilemap' && layer.kind !== 'magic') continue
    const cel: Cel = {
      id: idFactory('cel'),
      layerId: layer.id,
      frameId: frame.id,
      buffer: blankCelBuffer(next),
      opacity: 100,
      zIndexOverride: null,
      linkedFrom: null,
    }
    next.cels[cel.id] = cel
  }

  if (options.activate !== false) next.activeFrameId = frame.id
  return finalize(next)
}

export function duplicateFrame(
  doc: ProjectDocument,
  sourceFrameId: Id,
  options: DuplicateFrameOptions = {},
): ProjectDocument {
  const sourceFrame = requireFrame(doc, sourceFrameId)
  const idFactory = options.idFactory ?? createIdFactory()
  const next = cloneShell(doc)
  const insertAt =
    options.insertAt !== undefined
      ? Math.max(0, Math.min(next.frames.length, options.insertAt))
      : next.frames.length
  shiftTagsForInsert(next.frames, insertAt)
  const frame: Frame = {
    ...sourceFrame,
    id: options.id ?? idFactory('frame'),
    name: options.name ?? `${sourceFrame.name} copy`,
    tags: [],
  }
  const updatedFrames = [...next.frames]
  updatedFrames.splice(insertAt, 0, frame)
  next.frames = updatedFrames

  for (const layer of Object.values(next.layers)) {
    if (layer.kind !== 'raster' && layer.kind !== 'tilemap' && layer.kind !== 'magic') continue
    const sourceCel = findCel(doc, layer.id, sourceFrameId)
    if (!sourceCel) continue
    const shouldLink = options.link === true || layer.linkOnDuplicate === true
    const cel: Cel = {
      ...sourceCel,
      id: idFactory('cel'),
      frameId: frame.id,
      buffer: shouldLink ? sourceCel.buffer : clonePixelBuffer(sourceCel.buffer),
      linkedFrom: shouldLink ? sourceCel.id : null,
      ...(sourceCel.offCanvasPixels !== undefined
        ? { offCanvasPixels: sourceCel.offCanvasPixels.map((pixel) => ({ ...pixel })) }
        : {}),
      ...(sourceCel.tilemapContent !== undefined
        ? {
            tilemapContent: {
              ...sourceCel.tilemapContent,
              tileIndices: [...sourceCel.tilemapContent.tileIndices],
            },
          }
        : {}),
    }
    next.cels[cel.id] = cel
  }

  next.activeFrameId = frame.id
  return finalize(next)
}

export function removeFrame(doc: ProjectDocument, frameId: Id): ProjectDocument {
  requireFrame(doc, frameId)
  if (doc.frames.length <= 1) throw new Error('Cannot remove the last frame')

  const next = cloneShell(doc)
  const removedIdx = next.frames.findIndex((f) => f.id === frameId)
  const removedTags = next.frames[removedIdx]?.tags ?? []
  next.frames = next.frames.filter((frame) => frame.id !== frameId)

  const adjustTag = (tag: FrameTag): FrameTag | null => {
    let start = tag.start
    let end = tag.end
    if (removedIdx >= 0) {
      if (start > removedIdx) start -= 1
      if (end >= removedIdx) end -= 1
    }
    if (end < start || start < 0 || start >= next.frames.length) return null
    return { ...tag, start, end: Math.min(next.frames.length - 1, end) }
  }

  next.frames = next.frames.map((frame, idx) => {
    const baseTags = idx === 0 && removedIdx === 0 ? [...frame.tags, ...removedTags] : frame.tags
    return {
      ...frame,
      tags: baseTags.map(adjustTag).filter((t): t is FrameTag => t !== null),
    }
  })

  const removedCelIds = new Set<Id>()
  for (const cel of Object.values(next.cels)) {
    if (cel.frameId === frameId) removedCelIds.add(cel.id)
  }
  for (const celId of removedCelIds) delete next.cels[celId]
  for (const [celId, cel] of Object.entries(next.cels)) {
    if (cel.linkedFrom !== null && removedCelIds.has(cel.linkedFrom)) {
      next.cels[celId] = { ...cel, linkedFrom: null }
    }
  }
  for (const [textId, text] of Object.entries(next.textObjects)) {
    if (text.frameId === frameId) delete next.textObjects[textId]
  }
  if (!next.frames.some((frame) => frame.id === next.activeFrameId)) {
    const first = next.frames[0]
    if (first) next.activeFrameId = first.id
  }
  return finalize(next)
}

export function setActiveFrame(doc: ProjectDocument, frameId: Id): ProjectDocument {
  requireFrame(doc, frameId)
  if (doc.activeFrameId === frameId) return doc
  const next = cloneShell(doc)
  next.activeFrameId = frameId
  return finalize(next)
}

export function addLayer(
  doc: ProjectDocument,
  options: AddLayerOptions = {},
): ProjectDocument {
  const idFactory = options.idFactory ?? createIdFactory()
  const kind = options.kind ?? 'raster'
  const parentId = options.parentId ?? null
  if (parentId !== null) assertCanParent(doc, null, kind, parentId)

  const next = cloneShell(doc)
  const layerId = options.id ?? idFactory('layer')
  const layer: LayerNode = {
    id: layerId,
    parentId,
    kind,
    name:
      options.name ??
      (kind === 'group'
        ? 'Group'
        : kind === 'reference'
          ? 'Reference'
          : kind === 'tilemap'
            ? 'Tilemap'
            : kind === 'magic'
              ? 'Magic'
              : 'Layer'),
    visible: options.visible ?? true,
    locked: options.locked ?? false,
    opacity: options.opacity ?? 100,
    blend: options.blend ?? 'normal',
    children: [],
    alphaLock: options.alphaLock ?? false,
    ...(options.colorTag !== undefined ? { colorTag: options.colorTag } : {}),
    ...(options.collapsed !== undefined ? { collapsed: options.collapsed } : {}),
    ...(options.linkOnDuplicate !== undefined ? { linkOnDuplicate: options.linkOnDuplicate } : {}),
    ...(options.clippingMask !== undefined ? { clippingMask: options.clippingMask } : {}),
    ...(options.croppingMask !== undefined ? { croppingMask: options.croppingMask } : {}),
    ...(options.groupMask !== undefined ? { groupMask: options.groupMask } : {}),
    ...(options.fxOutline !== undefined ? { fxOutline: options.fxOutline } : {}),
    ...(options.fxColorOverlay !== undefined ? { fxColorOverlay: options.fxColorOverlay } : {}),
    ...(options.fxPattern !== undefined ? { fxPattern: options.fxPattern } : {}),
    ...(options.fxAntiAlias !== undefined ? { fxAntiAlias: options.fxAntiAlias } : {}),
    ...(options.tilesetId !== undefined ? { tilesetId: options.tilesetId } : {}),
    ...(options.tilemapConfig !== undefined ? { tilemapConfig: options.tilemapConfig } : {}),
    ...(options.magicConfig !== undefined ? { magicConfig: options.magicConfig } : {}),
    ...(options.referenceConfig !== undefined ? { referenceConfig: options.referenceConfig } : {}),
  }
  next.layers[layerId] = layer

  if (parentId === null) {
    next.rootLayerIds = [...next.rootLayerIds, layerId]
  } else {
    const parent = requireLayer(next, parentId)
    next.layers[parentId] = { ...parent, children: [...parent.children, layerId] }
  }

  if (layer.kind === 'raster' || layer.kind === 'tilemap' || layer.kind === 'magic') {
    for (const frame of next.frames) {
      const cel: Cel = {
        id: idFactory('cel'),
        layerId,
        frameId: frame.id,
        buffer: blankCelBuffer(next),
        opacity: 100,
        zIndexOverride: null,
        linkedFrom: null,
      }
      next.cels[cel.id] = cel
    }
  }

  return finalize(next)
}

export function addLayerGroup(
  doc: ProjectDocument,
  options: Omit<AddLayerOptions, 'kind'> = {},
): ProjectDocument {
  return addLayer(doc, { ...options, kind: 'group', parentId: options.parentId ?? null })
}

export function removeLayer(doc: ProjectDocument, layerId: Id): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  const removedLayerIds = descendantsOf(next, layerId)
  removedLayerIds.add(layerId)

  const layer = requireLayer(next, layerId)
  if (layer.parentId === null) {
    next.rootLayerIds = next.rootLayerIds.filter((id) => id !== layerId)
  } else {
    const parent = next.layers[layer.parentId]
    if (parent) {
      next.layers[parent.id] = {
        ...parent,
        children: parent.children.filter((id) => id !== layerId),
      }
    }
  }

  for (const id of removedLayerIds) delete next.layers[id]

  const removedCelIds = new Set<Id>()
  for (const [celId, cel] of Object.entries(next.cels)) {
    if (removedLayerIds.has(cel.layerId)) {
      removedCelIds.add(celId)
      delete next.cels[celId]
    }
  }
  for (const [celId, cel] of Object.entries(next.cels)) {
    if (cel.linkedFrom !== null && removedCelIds.has(cel.linkedFrom)) {
      next.cels[celId] = { ...cel, linkedFrom: null }
    }
  }
  for (const [textId, text] of Object.entries(next.textObjects)) {
    if (removedLayerIds.has(text.layerId)) delete next.textObjects[textId]
  }
  if (next.threeD?.layerRoles !== undefined) {
    let changed = false
    const filteredRoles: Record<Id, Layer3DRoleConfig> = {}
    for (const [id, cfg] of Object.entries(next.threeD.layerRoles)) {
      if (removedLayerIds.has(id)) {
        changed = true
      } else {
        let nextCfg = cfg
        if (cfg.targetLayerId && removedLayerIds.has(cfg.targetLayerId)) {
          const { targetLayerId: _t, ...restCfg } = nextCfg
          nextCfg = restCfg
          changed = true
        }
        if (nextCfg.backSourceLayerId && removedLayerIds.has(nextCfg.backSourceLayerId)) {
          const { backSourceLayerId: _b, ...restCfg } = nextCfg
          nextCfg = restCfg
          changed = true
        }
        filteredRoles[id] = nextCfg
      }
    }
    if (changed) {
      const remainingCount = Object.keys(filteredRoles).length
      if (remainingCount > 0) {
        next.threeD = { ...next.threeD, layerRoles: filteredRoles }
      } else {
        const { layerRoles: _omitted, ...restThreeD } = next.threeD
        next.threeD = restThreeD
      }
    }
  }
  if (next.threeD?.character?.parts?.length) {
    let charChanged = false
    const cleanedParts = next.threeD.character.parts.map((part) => {
      let nextPart = part
      if (part.sourceLayerId && removedLayerIds.has(part.sourceLayerId)) {
        const { sourceLayerId: _s, ...restPart } = nextPart
        nextPart = restPart
        charChanged = true
      }
      if (nextPart.sideSourceLayerId && removedLayerIds.has(nextPart.sideSourceLayerId)) {
        const { sideSourceLayerId: _ss, ...restPart } = nextPart
        nextPart = restPart
        charChanged = true
      }
      if (nextPart.backSourceLayerId && removedLayerIds.has(nextPart.backSourceLayerId)) {
        const { backSourceLayerId: _bs, ...restPart } = nextPart
        nextPart = restPart
        charChanged = true
      }
      return nextPart
    })
    if (charChanged) {
      next.threeD = {
        ...next.threeD,
        character: { ...next.threeD.character, parts: cleanedParts },
      }
    }
  }
  if (next.effects && next.effects.length > 0) {
    let fxChanged = false
    const cleanedEffects = next.effects.map((fx) => {
      if (fx.targetLayerId && removedLayerIds.has(fx.targetLayerId)) {
        fxChanged = true
        return { ...fx, targetLayerId: null, scope: 'composite' as const }
      }
      return fx
    })
    if (fxChanged) {
      next.effects = cleanedEffects
    }
  }
  return finalize(next)
}

export function moveLayer(
  doc: ProjectDocument,
  layerId: Id,
  options: MoveLayerOptions,
): ProjectDocument {
  const layer = requireLayer(doc, layerId)
  const parentId = options.parentId
  if (parentId !== null) assertCanParent(doc, layer.id, layer.kind, parentId)

  const next = cloneShell(doc)
  next.rootLayerIds = next.rootLayerIds.filter((id) => id !== layerId)
  for (const [id, candidate] of Object.entries(next.layers)) {
    if (candidate.children.includes(layerId)) {
      next.layers[id] = {
        ...candidate,
        children: candidate.children.filter((childId) => childId !== layerId),
      }
    }
  }

  const siblings =
    parentId === null
      ? next.rootLayerIds
      : requireLayer(next, parentId).children
  const index = options.index ?? siblings.length
  if (!Number.isInteger(index) || index < 0 || index > siblings.length) {
    throw new Error(`Move index out of range: ${index}`)
  }
  const updatedSiblings = [...siblings]
  updatedSiblings.splice(index, 0, layerId)
  if (parentId === null) {
    next.rootLayerIds = updatedSiblings
  } else {
    const parent = requireLayer(next, parentId)
    next.layers[parentId] = { ...parent, children: updatedSiblings }
  }
  next.layers[layerId] = { ...requireLayer(next, layerId), parentId }
  return finalize(next)
}

export function renameLayer(doc: ProjectDocument, layerId: Id, name: string): ProjectDocument {
  requireLayer(doc, layerId)
  if (!name) throw new Error('Layer name must not be empty')
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), name }
  return finalize(next)
}

export function setLayerVisibility(
  doc: ProjectDocument,
  layerId: Id,
  visible: boolean,
): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), visible }
  return finalize(next)
}

export function setLayerLocked(
  doc: ProjectDocument,
  layerId: Id,
  locked: boolean,
): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), locked }
  return finalize(next)
}

export function setLayerOpacity(
  doc: ProjectDocument,
  layerId: Id,
  opacity: number,
): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), opacity }
  return finalize(next)
}

export function setLayerAlphaLock(
  doc: ProjectDocument,
  layerId: Id,
  alphaLock: boolean,
): ProjectDocument {
  const layer = requireLayer(doc, layerId)
  if (layer.kind !== 'raster' && layer.kind !== 'tilemap' && layer.kind !== 'magic') {
    throw new Error('alphaLock applies only to pixel layers')
  }
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), alphaLock }
  return finalize(next)
}

export function setLayerColorTag(
  doc: ProjectDocument,
  layerId: Id,
  colorTag: string | null,
): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), colorTag }
  return finalize(next)
}

export function setLayerCollapsed(
  doc: ProjectDocument,
  layerId: Id,
  collapsed: boolean,
): ProjectDocument {
  const layer = requireLayer(doc, layerId)
  if (layer.kind !== 'group') return doc
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), collapsed }
  return finalize(next)
}

export function setLayerMetadata(
  doc: ProjectDocument,
  layerId: Id,
  patch: {
    readonly clippingMask?: boolean
    readonly croppingMask?: boolean
    readonly groupMask?: boolean
    readonly fxOutline?: string | null
    readonly fxColorOverlay?: string | null
    readonly fxPattern?: 'checker' | 'stripes' | 'dots' | null
    readonly fxAntiAlias?: boolean
    readonly tilemapConfig?: TilemapLayerConfig
    readonly magicConfig?: MagicLayerConfig
    readonly referenceConfig?: ReferenceLayerConfig
  },
): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), ...patch }
  return finalize(next)
}

export function setLayerClippingMask(
  doc: ProjectDocument,
  layerId: Id,
  clippingMask: boolean,
): ProjectDocument {
  return setLayerMetadata(doc, layerId, {
    clippingMask,
    ...(clippingMask ? { croppingMask: false } : {}),
  })
}

export function setLayerCroppingMask(
  doc: ProjectDocument,
  layerId: Id,
  croppingMask: boolean,
): ProjectDocument {
  return setLayerMetadata(doc, layerId, {
    croppingMask,
    ...(croppingMask ? { clippingMask: false } : {}),
  })
}

export function setLayerFxOutline(
  doc: ProjectDocument,
  layerId: Id,
  fxOutline: string | null,
): ProjectDocument {
  return setLayerMetadata(doc, layerId, { fxOutline })
}

function buildCelWithSpatialState(
  cel: Cel,
  buffer: PixelBuffer,
  linkedFrom: Id | null,
  offsetX?: number,
  offsetY?: number,
  offCanvasPixels?: readonly OffCanvasPixel[],
  tilemapContent?: TilemapContent,
): Cel {
  const { offsetX: _ox, offsetY: _oy, offCanvasPixels: _oc, tilemapContent: _tm, ...rest } = cel
  const ox = offsetX !== undefined ? Math.round(offsetX) : 0
  const oy = offsetY !== undefined ? Math.round(offsetY) : 0
  const nextOffCanvas =
    offCanvasPixels && offCanvasPixels.length > 0
      ? offCanvasPixels.map((pixel) => ({ x: pixel.x, y: pixel.y, value: pixel.value }))
      : undefined
  const resolvedTilemapContent = tilemapContent !== undefined ? tilemapContent : cel.tilemapContent
  return {
    ...rest,
    buffer,
    linkedFrom,
    ...(ox !== 0 ? { offsetX: ox } : {}),
    ...(oy !== 0 ? { offsetY: oy } : {}),
    ...(nextOffCanvas !== undefined ? { offCanvasPixels: nextOffCanvas } : {}),
    ...(resolvedTilemapContent !== undefined
      ? {
          tilemapContent: {
            ...resolvedTilemapContent,
            tileIndices: [...resolvedTilemapContent.tileIndices],
          },
        }
      : {}),
  }
}

export interface CelBufferStateOptions {
  readonly offsetX?: number | undefined
  readonly offsetY?: number | undefined
  readonly offCanvasPixels?: readonly OffCanvasPixel[] | undefined
  readonly tilemapContent?: TilemapContent | undefined
}

export function linkCel(
  doc: ProjectDocument,
  celId: Id,
  options: LinkCelOptions,
): ProjectDocument {
  if (options.confirmReplace !== true) {
    throw new Error('Linking replaces the cel buffer; explicit confirmation is required')
  }
  const target = requireCel(doc, celId)
  const source = requireCel(doc, options.sourceCelId)
  if (target.id === source.id) throw new Error('Cel cannot link to itself')
  if (target.layerId !== source.layerId) throw new Error('Linked cels must share a layer')
  if (target.frameId === source.frameId) throw new Error('Linked cels must be on different frames')
  if (
    target.buffer.kind !== source.buffer.kind ||
    target.buffer.width !== source.buffer.width ||
    target.buffer.height !== source.buffer.height
  ) {
    throw new Error('Linked cels must have the same buffer shape')
  }
  if (linkWouldCycle(doc, target.id, source.id)) throw new Error('Link would create a cycle')

  const next = cloneShell(doc)
  next.cels[target.id] = buildCelWithSpatialState(
    target,
    source.buffer,
    source.id,
    source.offsetX,
    source.offsetY,
    source.offCanvasPixels,
  )
  return finalize(next)
}

export function setCelBuffer(
  doc: ProjectDocument,
  celId: Id,
  buffer: PixelBuffer,
  options?: CelBufferStateOptions,
): ProjectDocument {
  const cel = requireCel(doc, celId)
  assertBufferMatchesCanvas(buffer, doc.canvas.width, doc.canvas.height, doc.colorMode)
  const next = cloneShell(doc)
  next.cels[celId] = buildCelWithSpatialState(
    cel,
    clonePixelBuffer(buffer),
    null,
    options?.offsetX,
    options?.offsetY,
    options?.offCanvasPixels,
    options?.tilemapContent,
  )
  for (const [id, candidate] of Object.entries(next.cels)) {
    if (candidate.linkedFrom === celId) {
      next.cels[id] = {
        ...candidate,
        linkedFrom: null,
      }
    }
  }
  return finalize(next)
}

export function setDocumentTileset(
  doc: ProjectDocument,
  tileset: TilesetAsset,
): ProjectDocument {
  const next = cloneShell(doc)
  next.tilesets = {
    ...(next.tilesets ?? {}),
    [tileset.id]: cloneTilesetAsset(tileset),
  }
  return finalize(next)
}

export function setLayerTilesetId(
  doc: ProjectDocument,
  layerId: Id,
  tilesetId: Id | undefined,
): ProjectDocument {
  const layer = requireLayer(doc, layerId)
  const next = cloneShell(doc)
  if (tilesetId === undefined) {
    const { tilesetId: _removed, ...rest } = layer
    next.layers[layerId] = rest
  } else {
    next.layers[layerId] = { ...layer, tilesetId }
  }
  return finalize(next)
}

export function retireClassicTilemapLayer(doc: ProjectDocument, layerId: Id): ProjectDocument {
  const layer = requireLayer(doc, layerId)
  if (layer.kind !== 'tilemap') return doc
  const next = cloneShell(doc)
  const { tilemapConfig: _config, tilesetId: _tilesetId, ...rest } = layer
  next.layers[layerId] = { ...rest, kind: 'raster' }
  for (const cel of Object.values(next.cels)) {
    if (cel.layerId !== layerId || cel.tilemapContent === undefined) continue
    const { tilemapContent: _content, ...celRest } = cel
    next.cels[cel.id] = celRest
  }
  return finalize(next)
}

export function setCelTilemapContent(
  doc: ProjectDocument,
  celId: Id,
  tilemapContent: TilemapContent,
  buffer?: PixelBuffer,
): ProjectDocument {
  const cel = requireCel(doc, celId)
  const nextBuf = buffer ? clonePixelBuffer(buffer) : cel.buffer
  if (buffer) {
    assertBufferMatchesCanvas(nextBuf, doc.canvas.width, doc.canvas.height, doc.colorMode)
  }
  const next = cloneShell(doc)
  next.cels[celId] = buildCelWithSpatialState(
    cel,
    nextBuf,
    null,
    cel.offsetX,
    cel.offsetY,
    cel.offCanvasPixels,
    tilemapContent,
  )
  for (const [id, candidate] of Object.entries(next.cels)) {
    if (candidate.linkedFrom === celId) {
      next.cels[id] = { ...candidate, linkedFrom: null }
    }
  }
  return finalize(next)
}

export function applyDocumentColorMode(
  doc: ProjectDocument,
  options: {
    readonly colorMode: PixelColorMode
    readonly palette: Palette
    readonly cels: Readonly<Record<Id, PixelBuffer>>
    readonly offCanvasPixels?: Readonly<Record<Id, readonly OffCanvasPixel[]>>
  },
): ProjectDocument {
  const next = cloneShell(doc)
  next.colorMode = options.colorMode
  next.pixelVersion =
    options.colorMode === 'indexed8' ? PIXEL_VERSION_INDEXED8 : PIXEL_VERSION_RGBA8
  next.palette = {
    ...options.palette,
    colors: [...options.palette.colors],
    indexed: options.colorMode === 'indexed8',
  }
  for (const [celId, cel] of Object.entries(next.cels)) {
    const converted = options.cels[celId]
    if (!converted) {
      throw new Error(`Missing converted buffer for cel ${celId}`)
    }
    const oc = options.offCanvasPixels?.[celId]
    next.cels[celId] = buildCelWithSpatialState(
      cel,
      clonePixelBuffer(converted),
      cel.linkedFrom,
      cel.offsetX,
      cel.offsetY,
      oc !== undefined ? oc : undefined,
      cel.tilemapContent,
    )
  }
  return finalize(next)
}

export function setCelOffset(
  doc: ProjectDocument,
  celId: Id,
  offsetX: number,
  offsetY: number,
): ProjectDocument {
  const cel = requireCel(doc, celId)
  const next = cloneShell(doc)
  next.cels[celId] = buildCelWithSpatialState(
    cel,
    cel.buffer,
    cel.linkedFrom,
    offsetX,
    offsetY,
    cel.offCanvasPixels,
  )
  return finalize(next)
}

export function unlinkCel(doc: ProjectDocument, celId: Id): ProjectDocument {
  const cel = requireCel(doc, celId)
  if (cel.linkedFrom === null) return doc
  const next = cloneShell(doc)
  next.cels[celId] = buildCelWithSpatialState(
    cel,
    clonePixelBuffer(cel.buffer),
    null,
    cel.offsetX,
    cel.offsetY,
    cel.offCanvasPixels,
  )
  return finalize(next)
}

export function addPaletteColorToDocument(
  doc: ProjectDocument,
  color: string,
): ProjectDocument {
  const next = cloneShell(doc)
  next.palette = addPaletteColor(next.palette, color)
  return finalize(next)
}

export function setPaletteColorInDocument(
  doc: ProjectDocument,
  index: number,
  color: string,
): ProjectDocument {
  const next = cloneShell(doc)
  next.palette = setPaletteColor(next.palette, index, color)
  return finalize(next)
}

export function setLayerLinkOnDuplicate(
  doc: ProjectDocument,
  layerId: Id,
  linkOnDuplicate: boolean,
): ProjectDocument {
  requireLayer(doc, layerId)
  const next = cloneShell(doc)
  next.layers[layerId] = { ...requireLayer(next, layerId), linkOnDuplicate }
  return finalize(next)
}

export function setCelOpacity(
  doc: ProjectDocument,
  celId: Id,
  opacity: number,
): ProjectDocument {
  const cel = requireCel(doc, celId)
  const clamped = Math.max(0, Math.min(100, Math.round(opacity)))
  const next = cloneShell(doc)
  next.cels[celId] = { ...cel, opacity: clamped }
  return finalize(next)
}

export function setCelZIndexOverride(
  doc: ProjectDocument,
  celId: Id,
  zIndexOverride: number | null,
): ProjectDocument {
  const cel = requireCel(doc, celId)
  const next = cloneShell(doc)
  next.cels[celId] = {
    ...cel,
    zIndexOverride: zIndexOverride === null ? null : Math.round(zIndexOverride),
  }
  return finalize(next)
}

export function setCelCustomData(
  doc: ProjectDocument,
  celId: Id,
  customData: string | null,
): ProjectDocument {
  const cel = requireCel(doc, celId)
  const next = cloneShell(doc)
  next.cels[celId] = {
    ...cel,
    customData: customData !== null && customData.length > 0 ? customData : null,
  }
  return finalize(next)
}

export function getAllFrameTags(doc: ProjectDocument): FrameTag[] {
  return doc.frames.flatMap((f) => f.tags)
}

export function reorderFrame(
  doc: ProjectDocument,
  frameId: Id,
  targetIndex: number,
): ProjectDocument {
  const fromIdx = doc.frames.findIndex((f) => f.id === frameId)
  if (fromIdx < 0) return doc
  const clampedTarget = Math.max(0, Math.min(doc.frames.length - 1, Math.round(targetIndex)))
  if (fromIdx === clampedTarget) return doc
  const next = cloneShell(doc)
  const frames = [...next.frames]
  const [moved] = frames.splice(fromIdx, 1)
  if (!moved) return doc
  frames.splice(clampedTarget, 0, moved)

  // Remap tag start/end bounds to follow moved frame positions cleanly
  const indexMap = new Map<Id, number>()
  frames.forEach((f, idx) => indexMap.set(f.id, idx))
  const oldIndexToNew = (oldIdx: number): number => {
    const f = doc.frames[oldIdx]
    return f ? (indexMap.get(f.id) ?? oldIdx) : oldIdx
  }
  const allTags = frames.flatMap((f) => f.tags)
  const remappedTags: FrameTag[] = allTags.map((tag) => {
    const newStart = oldIndexToNew(tag.start)
    const newEnd = oldIndexToNew(tag.end)
    return {
      ...tag,
      start: Math.min(newStart, newEnd),
      end: Math.max(newStart, newEnd),
    }
  })
  next.frames = frames.map((f, idx) => ({
    ...f,
    tags: idx === 0 ? remappedTags : [],
  }))
  return finalize(next)
}

export function addFrameTag(
  doc: ProjectDocument,
  options: {
    readonly label: string
    readonly color: string
    readonly start: number
    readonly end: number
    readonly direction?: 'forward' | 'reverse' | 'ping-pong'
    readonly loopCount?: number
    readonly idFactory?: IdFactory
  },
): ProjectDocument {
  if (doc.frames.length === 0) return doc
  const idFactory = options.idFactory ?? createIdFactory()
  const start = Math.max(0, Math.min(doc.frames.length - 1, Math.round(Math.min(options.start, options.end))))
  const end = Math.max(start, Math.min(doc.frames.length - 1, Math.round(Math.max(options.start, options.end))))
  const tag: FrameTag = {
    id: idFactory('tag'),
    label: options.label.trim() || 'Tag',
    color: options.color,
    start,
    end,
    ...(options.direction !== undefined ? { direction: options.direction } : {}),
    ...(options.loopCount !== undefined ? { loopCount: Math.max(0, Math.round(options.loopCount)) } : {}),
  }
  const next = cloneShell(doc)
  const first = next.frames[0]
  if (first !== undefined) {
    next.frames[0] = { ...first, tags: [...first.tags, tag] }
  }
  return finalize(next)
}

export function updateFrameTag(
  doc: ProjectDocument,
  tagId: Id,
  patch: {
    readonly label?: string
    readonly color?: string
    readonly start?: number
    readonly end?: number
    readonly direction?: 'forward' | 'reverse' | 'ping-pong'
    readonly loopCount?: number
  },
): ProjectDocument {
  const next = cloneShell(doc)
  next.frames = next.frames.map((frame) => ({
    ...frame,
    tags: frame.tags.map((tag) => {
      if (tag.id !== tagId) return tag
      const rawStart = patch.start ?? tag.start
      const rawEnd = patch.end ?? tag.end
      const start = Math.max(0, Math.min(next.frames.length - 1, Math.round(Math.min(rawStart, rawEnd))))
      const end = Math.max(start, Math.min(next.frames.length - 1, Math.round(Math.max(rawStart, rawEnd))))
      const direction = patch.direction ?? tag.direction
      const loopCount =
        patch.loopCount !== undefined ? Math.max(0, Math.round(patch.loopCount)) : tag.loopCount
      return {
        ...tag,
        label: patch.label !== undefined ? patch.label.trim() || tag.label : tag.label,
        color: patch.color ?? tag.color,
        start,
        end,
        ...(direction !== undefined ? { direction } : {}),
        ...(loopCount !== undefined ? { loopCount } : {}),
      }
    }),
  }))
  return finalize(next)
}

export function removeFrameTag(doc: ProjectDocument, tagId: Id): ProjectDocument {
  const next = cloneShell(doc)
  next.frames = next.frames.map((frame) => ({
    ...frame,
    tags: frame.tags.filter((tag) => tag.id !== tagId),
  }))
  return finalize(next)
}

export interface ResizeDocumentOptions {
  readonly width: number
  readonly height: number
  readonly offsetX?: number
  readonly offsetY?: number
  readonly rescale?: boolean
}

function resizeSingleBuffer(
  src: PixelBuffer,
  newWidth: number,
  newHeight: number,
  offsetX: number,
  offsetY: number,
  rescale: boolean,
): PixelBuffer {
  const bpp = src.kind === 'indexed8' ? 1 : 4
  const oldW = src.width
  const oldH = src.height
  const out = new Uint8Array(newWidth * newHeight * bpp)

  if (rescale) {
    for (let y = 0; y < newHeight; y += 1) {
      const sy = Math.min(oldH - 1, Math.floor((y * oldH) / newHeight))
      for (let x = 0; x < newWidth; x += 1) {
        const sx = Math.min(oldW - 1, Math.floor((x * oldW) / newWidth))
        const srcOff = (sy * oldW + sx) * bpp
        const dstOff = (y * newWidth + x) * bpp
        for (let c = 0; c < bpp; c += 1) {
          out[dstOff + c] = src.data.byteAt(srcOff + c)
        }
      }
    }
  } else {
    for (let y = 0; y < oldH; y += 1) {
      const dy = y + offsetY
      if (dy < 0 || dy >= newHeight) continue
      for (let x = 0; x < oldW; x += 1) {
        const dx = x + offsetX
        if (dx < 0 || dx >= newWidth) continue
        const srcOff = (y * oldW + x) * bpp
        const dstOff = (dy * newWidth + dx) * bpp
        for (let c = 0; c < bpp; c += 1) {
          out[dstOff + c] = src.data.byteAt(srcOff + c)
        }
      }
    }
  }

  return src.kind === 'indexed8'
    ? createPixelBufferFromBytes('indexed8', newWidth, newHeight, src.paletteId, out)
    : createPixelBufferFromBytes('rgba8', newWidth, newHeight, out)
}

function resizeTilemapContent(
  content: TilemapContent | undefined,
  newWidth: number,
  newHeight: number,
  shiftX: number,
  shiftY: number,
  rescale: boolean,
): TilemapContent | undefined {
  if (content === undefined || rescale) return undefined
  const cols = Math.max(1, Math.ceil(newWidth / content.tileWidth))
  const rows = Math.max(1, Math.ceil(newHeight / content.tileHeight))
  const tileShiftX = Math.round(shiftX / content.tileWidth)
  const tileShiftY = Math.round(shiftY / content.tileHeight)
  const nextIndices = new Array<number>(cols * rows).fill(UNASSIGNED_TILE_INDEX)
  for (let y = 0; y < content.rows; y += 1) {
    const dy = y + tileShiftY
    if (dy < 0 || dy >= rows) continue
    for (let x = 0; x < content.columns; x += 1) {
      const dx = x + tileShiftX
      if (dx < 0 || dx >= cols) continue
      nextIndices[dy * cols + dx] =
        content.tileIndices[y * content.columns + x] ?? UNASSIGNED_TILE_INDEX
    }
  }
  return {
    ...content,
    columns: cols,
    rows,
    tileIndices: nextIndices,
  }
}

export function resizeDocument(
  doc: ProjectDocument,
  options: ResizeDocumentOptions,
): ProjectDocument {
  const width = Math.max(MIN_CANVAS_SIZE, Math.min(MAX_CANVAS_SIZE, Math.round(options.width)))
  const height = Math.max(MIN_CANVAS_SIZE, Math.min(MAX_CANVAS_SIZE, Math.round(options.height)))
  if (width * height > MAX_CANVAS_AREA) {
    throw new Error(`Canvas area ${width}x${height} exceeds maximum ${MAX_CANVAS_AREA}`)
  }
  const offsetX = Math.round(options.offsetX ?? 0)
  const offsetY = Math.round(options.offsetY ?? 0)
  const rescale = options.rescale === true
  if (width === doc.canvas.width && height === doc.canvas.height && offsetX === 0 && offsetY === 0) {
    return doc
  }

  const oldWidth = doc.canvas.width
  const oldHeight = doc.canvas.height
  const next = cloneShell(doc)
  next.canvas = { ...next.canvas, width, height }
  next.selection = null

  const resizedCache = new Map<PixelBuffer, PixelBuffer>()
  for (const [celId, cel] of Object.entries(next.cels)) {
    const celOx = cel.offsetX ?? 0
    const celOy = cel.offsetY ?? 0
    const hasSpatialOverflow =
      celOx !== 0 || celOy !== 0 || (cel.offCanvasPixels !== undefined && cel.offCanvasPixels.length > 0)

    if (!hasSpatialOverflow) {
      let resized = resizedCache.get(cel.buffer)
      if (!resized) {
        resized = resizeSingleBuffer(cel.buffer, width, height, offsetX, offsetY, rescale)
        resizedCache.set(cel.buffer, resized)
      }
      const nextTilemapContent = resizeTilemapContent(
        cel.tilemapContent,
        width,
        height,
        offsetX,
        offsetY,
        rescale,
      )
      next.cels[celId] = buildCelWithSpatialState(
        cel,
        resized,
        cel.linkedFrom,
        cel.offsetX,
        cel.offsetY,
        cel.offCanvasPixels,
        nextTilemapContent,
      )
      continue
    }

    if (rescale) {
      let resized = resizedCache.get(cel.buffer)
      if (!resized) {
        resized = resizeSingleBuffer(cel.buffer, width, height, offsetX, offsetY, true)
        resizedCache.set(cel.buffer, resized)
      }
      next.cels[celId] = buildCelWithSpatialState(cel, resized, cel.linkedFrom, 0, 0, undefined)
      continue
    }

    // Re-anchor spatial pixels relative to the resized canvas while preserving any off-canvas overflow.
    const bpp = cel.buffer.kind === 'indexed8' ? 1 : 4
    const oldW = cel.buffer.width
    const oldH = cel.buffer.height
    const out = new Uint8Array(width * height * bpp)
    const nextOffCanvas: OffCanvasPixel[] = []
    const shiftX = celOx + offsetX
    const shiftY = celOy + offsetY

    const placePixel = (dx: number, dy: number, value: number): void => {
      if (value === 0) return
      if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
        const dstOff = (dy * width + dx) * bpp
        if (bpp === 1) {
          out[dstOff] = value & 0xff
        } else {
          out[dstOff] = (value >>> 24) & 0xff
          out[dstOff + 1] = (value >>> 16) & 0xff
          out[dstOff + 2] = (value >>> 8) & 0xff
          out[dstOff + 3] = value & 0xff
        }
      } else {
        nextOffCanvas.push({ x: dx, y: dy, value })
      }
    }

    for (let y = 0; y < oldH; y += 1) {
      for (let x = 0; x < oldW; x += 1) {
        const srcOff = (y * oldW + x) * bpp
        const value =
          bpp === 1
            ? cel.buffer.data.byteAt(srcOff)
            : (((cel.buffer.data.byteAt(srcOff) << 24) |
                (cel.buffer.data.byteAt(srcOff + 1) << 16) |
                (cel.buffer.data.byteAt(srcOff + 2) << 8) |
                cel.buffer.data.byteAt(srcOff + 3)) >>>
                0)
        placePixel(x + shiftX, y + shiftY, value)
      }
    }
    if (cel.offCanvasPixels) {
      for (const pixel of cel.offCanvasPixels) {
        placePixel(pixel.x + shiftX, pixel.y + shiftY, pixel.value)
      }
    }

    const resized =
      cel.buffer.kind === 'indexed8'
        ? createPixelBufferFromBytes('indexed8', width, height, cel.buffer.paletteId, out)
        : createPixelBufferFromBytes('rgba8', width, height, out)
    const nextTilemapContent = resizeTilemapContent(
      cel.tilemapContent,
      width,
      height,
      shiftX,
      shiftY,
      false,
    )
    next.cels[celId] = buildCelWithSpatialState(
      cel,
      resized,
      cel.linkedFrom,
      0,
      0,
      nextOffCanvas,
      nextTilemapContent,
    )
  }

  next.guides = next.guides.map((guide) => {
    const limit = guide.orientation === 'vertical' ? width : height
    const shifted = rescale
      ? Math.round((guide.position * limit) / (guide.orientation === 'vertical' ? oldWidth : oldHeight))
      : guide.position + (guide.orientation === 'vertical' ? offsetX : offsetY)
    return {
      ...guide,
      position: Math.max(0, Math.min(limit, shifted)),
    }
  })

  if (next.slices !== undefined) {
    const scaleX = width / Math.max(1, oldWidth)
    const scaleY = height / Math.max(1, oldHeight)
    next.slices = next.slices.map((slice) =>
      rescale
        ? {
            ...slice,
            x: Math.round(slice.x * scaleX),
            y: Math.round(slice.y * scaleY),
            width: Math.max(1, Math.round(slice.width * scaleX)),
            height: Math.max(1, Math.round(slice.height * scaleY)),
          }
        : {
            ...slice,
            x: slice.x + offsetX,
            y: slice.y + offsetY,
          },
    )
  }

  if (next.symmetry.axes.length > 0) {
    next.symmetry = {
      ...next.symmetry,
      axes: next.symmetry.axes.map((axis) => {
        const shifted = rescale
          ? Math.round((axis * width) / Math.max(1, oldWidth))
          : axis + offsetX
        return Math.max(0, Math.min(width, shifted))
      }),
    }
  }

  if (next.perspectiveGuides !== undefined) {
    const scaleX = width / Math.max(1, oldWidth)
    const scaleY = height / Math.max(1, oldHeight)
    const normalizedPersp = normalizePerspectiveGuideConfig(
      {
        ...next.perspectiveGuides,
        ...(next.perspectiveGuides.horizonY !== undefined
          ? {
              horizonY: rescale
                ? next.perspectiveGuides.horizonY * scaleY
                : next.perspectiveGuides.horizonY + offsetY,
            }
          : {}),
        points: next.perspectiveGuides.points.map((pt) => ({
          ...pt,
          x: rescale ? pt.x * scaleX : pt.x + offsetX,
          y: rescale ? pt.y * scaleY : pt.y + offsetY,
        })),
      },
      width,
      height,
    )
    if (normalizedPersp !== undefined) {
      next.perspectiveGuides = normalizedPersp
    }
  }

  return finalize(next)
}

export function addGuide(
  doc: ProjectDocument,
  orientation: 'horizontal' | 'vertical',
  position: number,
  idFactory: IdFactory = createIdFactory(),
): ProjectDocument {
  const limit = orientation === 'vertical' ? doc.canvas.width : doc.canvas.height
  const clamped = Math.max(0, Math.min(limit, Math.round(position)))
  const next = cloneShell(doc)
  next.guides.push({
    id: idFactory('guide'),
    orientation,
    position: clamped,
  })
  return finalize(next)
}

export function updateGuide(
  doc: ProjectDocument,
  guideId: Id,
  position: number,
): ProjectDocument {
  const next = cloneShell(doc)
  next.guides = next.guides.map((g) => {
    if (g.id !== guideId) return g
    const limit = g.orientation === 'vertical' ? next.canvas.width : next.canvas.height
    return { ...g, position: Math.max(0, Math.min(limit, Math.round(position))) }
  })
  return finalize(next)
}

export function removeGuide(doc: ProjectDocument, guideId: Id): ProjectDocument {
  const next = cloneShell(doc)
  next.guides = next.guides.filter((g) => g.id !== guideId)
  return finalize(next)
}

export function setGuides(
  doc: ProjectDocument,
  guides: readonly { readonly orientation: 'horizontal' | 'vertical'; readonly position: number }[],
  idFactory: IdFactory = createIdFactory(),
): ProjectDocument {
  const next = cloneShell(doc)
  next.guides = guides.map((g) => {
    const limit = g.orientation === 'vertical' ? next.canvas.width : next.canvas.height
    return {
      id: idFactory('guide'),
      orientation: g.orientation,
      position: Math.max(0, Math.min(limit, Math.round(g.position))),
    }
  })
  return finalize(next)
}

export function setDocumentEffects(
  doc: ProjectDocument,
  effects: readonly DocumentEffect[],
): ProjectDocument {
  const next = cloneShell(doc)
  const normalized = normalizeDocumentEffects(effects)
  if (normalized.length === 0) {
    delete next.effects
  } else {
    next.effects = normalized
  }
  return finalize(next)
}

export function addDocumentEffect(
  doc: ProjectDocument,
  effect: DocumentEffect,
): ProjectDocument {
  const existing = doc.effects ?? []
  return setDocumentEffects(doc, [...existing, cloneDocumentEffect(effect)])
}

export function updateDocumentEffect(
  doc: ProjectDocument,
  effectId: Id,
  updater: (effect: DocumentEffect) => DocumentEffect,
): ProjectDocument {
  const existing = doc.effects ?? []
  const updated = existing.map((fx) => (fx.id === effectId ? updater(fx) : fx))
  return setDocumentEffects(doc, updated)
}

export function removeDocumentEffect(doc: ProjectDocument, effectId: Id): ProjectDocument {
  const existing = doc.effects ?? []
  return setDocumentEffects(
    doc,
    existing.filter((fx) => fx.id !== effectId),
  )
}

export function reorderDocumentEffect(
  doc: ProjectDocument,
  fromIndex: number,
  toIndex: number,
): ProjectDocument {
  const existing = [...(doc.effects ?? [])]
  if (
    fromIndex < 0 ||
    fromIndex >= existing.length ||
    toIndex < 0 ||
    toIndex >= existing.length ||
    fromIndex === toIndex
  ) {
    return doc
  }
  const [moved] = existing.splice(fromIndex, 1)
  if (moved === undefined) return doc
  existing.splice(toIndex, 0, moved)
  return setDocumentEffects(doc, existing)
}

export function duplicateDocumentEffect(
  doc: ProjectDocument,
  effectId: Id,
  idFactory: IdFactory = createIdFactory('fx'),
): ProjectDocument {
  const existing = doc.effects ?? []
  const idx = existing.findIndex((fx) => fx.id === effectId)
  if (idx < 0) return doc
  const source = existing[idx]!
  const copy = cloneDocumentEffect(source, idFactory())
  const next = [...existing]
  next.splice(idx + 1, 0, copy)
  return setDocumentEffects(doc, next)
}
