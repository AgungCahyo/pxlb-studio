import { isValidPaletteColor } from './palette'
import {
  MAX_CANVAS_AREA,
  MAX_CANVAS_SIZE,
  MAX_LAYER_GROUP_DEPTH,
  MAX_PALETTE_COLORS,
  MIN_CANVAS_SIZE,
  PIXEL_VERSION_INDEXED8,
  PIXEL_VERSION_RGBA8,
  PROJECT_FORMAT_VERSION,
} from './constants'
import { validateEffectArray } from './effects'
import type { Id } from './ids'
import type { PixelBuffer } from './pixel-buffer'
import { UNASSIGNED_TILE_INDEX, type Cel, type ProjectDocument } from './types'
import { validateVolumetricProjectData } from './volumetric'
import {
  validateTilemapProjectData,
  validateTilesetExtensions,
  validateTilesetSources,
} from './tilemap'
import { validateGridConfig, validatePerspectiveGuideConfig } from './grid'

const maxIndexedByteCache = new WeakMap<PixelBuffer, number>()

function getMaxIndexedByte(buffer: PixelBuffer): number {
  const cached = maxIndexedByteCache.get(buffer)
  if (cached !== undefined) return cached
  let maxByte = 0
  for (let index = 0; index < buffer.data.length; index += 1) {
    const value = buffer.data.byteAt(index)
    if (value > maxByte) maxByte = value
  }
  maxIndexedByteCache.set(buffer, maxByte)
  return maxByte
}

export interface ValidationIssue {
  readonly code: string
  readonly path: string
  readonly message: string
}

export class DocumentValidationError extends Error {
  readonly issues: readonly ValidationIssue[]

  constructor(issues: readonly ValidationIssue[]) {
    super(`Invalid document: ${issues.map((issue) => issue.message).join('; ')}`)
    this.name = 'DocumentValidationError'
    this.issues = issues
  }
}

function issue(code: string, path: string, message: string): ValidationIssue {
  return { code, path, message }
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value)
}

function isOpacity(value: number): boolean {
  return isFiniteNumber(value) && value >= 0 && value <= 100
}

function sameBufferShape(left: Cel['buffer'], right: Cel['buffer']): boolean {
  return (
    left.kind === right.kind &&
    left.width === right.width &&
    left.height === right.height
  )
}

export function validateDocument(doc: ProjectDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = []

  if (!doc.id) issues.push(issue('DOC_ID_EMPTY', 'id', 'Document id must not be empty'))
  if (doc.projectVersion !== PROJECT_FORMAT_VERSION) {
    issues.push(issue('PROJECT_VERSION', 'projectVersion', 'Unsupported project version'))
  }
  const expectedPixelVersion =
    doc.colorMode === 'indexed8' ? PIXEL_VERSION_INDEXED8 : PIXEL_VERSION_RGBA8
  if (doc.pixelVersion !== expectedPixelVersion) {
    issues.push(
      issue('PIXEL_VERSION_MISMATCH', 'pixelVersion', 'pixelVersion does not match colorMode'),
    )
  }
  if (!doc.engineVersion) {
    issues.push(issue('ENGINE_VERSION_EMPTY', 'engineVersion', 'engineVersion must not be empty'))
  }

  const { width, height } = doc.canvas
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < MIN_CANVAS_SIZE ||
    height < MIN_CANVAS_SIZE ||
    width > MAX_CANVAS_SIZE ||
    height > MAX_CANVAS_SIZE
  ) {
    issues.push(
      issue(
        'CANVAS_DIMENSIONS',
        'canvas',
        `Canvas dimensions must be ${MIN_CANVAS_SIZE}..${MAX_CANVAS_SIZE} integers`,
      ),
    )
  } else if (width * height > MAX_CANVAS_AREA) {
    issues.push(issue('CANVAS_AREA', 'canvas', `Canvas area exceeds ${MAX_CANVAS_AREA}`))
  }

  if (!doc.meta.title) {
    issues.push(issue('TITLE_EMPTY', 'meta.title', 'Title must not be empty'))
  }

  const palette = doc.palette
  if (!palette.id) {
    issues.push(issue('PALETTE_ID_EMPTY', 'palette.id', 'Palette id must not be empty'))
  }
  if (palette.maxColors !== MAX_PALETTE_COLORS) {
    issues.push(
      issue('PALETTE_MAX', 'palette.maxColors', `Palette maxColors must be ${MAX_PALETTE_COLORS}`),
    )
  }
  if (palette.colors.length === 0 || palette.colors.length > MAX_PALETTE_COLORS) {
    issues.push(issue('PALETTE_LENGTH', 'palette.colors', 'Palette color count is invalid'))
  }
  if (palette.indexed !== (doc.colorMode === 'indexed8')) {
    issues.push(
      issue('PALETTE_MODE', 'palette.indexed', 'Palette indexed flag does not match colorMode'),
    )
  }
  palette.colors.forEach((color, index) => {
    if (!isValidPaletteColor(color)) {
      issues.push(issue('PALETTE_COLOR', `palette.colors[${index}]`, `Invalid color: ${color}`))
    }
  })
  if (
    palette.arrangement !== undefined &&
    palette.arrangement !== 'packed' &&
    palette.arrangement !== 'anywhere'
  ) {
    issues.push(
      issue('PALETTE_ARRANGEMENT', 'palette.arrangement', 'arrangement must be packed or anywhere'),
    )
  }
  if (
    palette.columns !== undefined &&
    (!Number.isInteger(palette.columns) || palette.columns < 1 || palette.columns > 24)
  ) {
    issues.push(
      issue('PALETTE_COLUMNS', 'palette.columns', 'columns must be an integer between 1 and 24'),
    )
  }
  if (palette.layoutSlots !== undefined) {
    const paletteColorSet = new Set(palette.colors.map((c) => c.toLowerCase()))
    const seenLayoutColors = new Set<string>()
    for (let idx = 0; idx < palette.layoutSlots.length; idx += 1) {
      const slot = palette.layoutSlots[idx]
      if (slot === null) continue
      if (typeof slot !== 'string' || !isValidPaletteColor(slot)) {
        issues.push(
          issue(
            'PALETTE_LAYOUT_SLOT',
            `palette.layoutSlots[${idx}]`,
            'layoutSlots entry must be null or a valid hex color',
          ),
        )
        break
      }
      const lower = slot.toLowerCase()
      if (!paletteColorSet.has(lower) || seenLayoutColors.has(lower)) {
        issues.push(
          issue(
            'PALETTE_LAYOUT_SLOT',
            `palette.layoutSlots[${idx}]`,
            'layoutSlots entry must reference a unique color in palette.colors',
          ),
        )
        break
      }
      seenLayoutColors.add(lower)
    }
  }

  if (doc.tilesets !== undefined) {
    for (const [key, tileset] of Object.entries(doc.tilesets)) {
      const path = `tilesets[${key}]`
      if (key !== tileset.id) {
        issues.push(issue('TILESET_KEY', path, 'Tileset key must equal tileset.id'))
      }
      if (typeof tileset.name !== 'string' || tileset.name.trim().length === 0) {
        issues.push(issue('TILESET_NAME', `${path}.name`, 'Tileset name must not be empty'))
      }
      if (!Number.isInteger(tileset.tileWidth) || tileset.tileWidth <= 0) {
        issues.push(issue('TILESET_WIDTH', `${path}.tileWidth`, 'tileWidth must be a positive integer'))
      }
      if (!Number.isInteger(tileset.tileHeight) || tileset.tileHeight <= 0) {
        issues.push(issue('TILESET_HEIGHT', `${path}.tileHeight`, 'tileHeight must be a positive integer'))
      }
      if (
        tileset.tilesPerRow !== undefined &&
        (!Number.isInteger(tileset.tilesPerRow) || tileset.tilesPerRow < 1 || tileset.tilesPerRow > 64)
      ) {
        issues.push(issue('TILESET_COLUMNS', `${path}.tilesPerRow`, 'tilesPerRow must be an integer between 1 and 64'))
      }
      if (
        tileset.arrangement !== undefined &&
        tileset.arrangement !== 'packed' &&
        tileset.arrangement !== 'anywhere'
      ) {
        issues.push(
          issue('TILESET_ARRANGEMENT', `${path}.arrangement`, 'arrangement must be packed or anywhere'),
        )
      }
      const seenTileIds = new Set<number>()
      tileset.tiles.forEach((tile, idx) => {
        if (!Number.isInteger(tile.id) || tile.id < 0 || tile.id >= UNASSIGNED_TILE_INDEX) {
          issues.push(issue('TILESET_TILE_ID', `${path}.tiles[${idx}]`, 'Tile id must be 0..65534'))
        }
        if (seenTileIds.has(tile.id)) {
          issues.push(issue('TILESET_TILE_DUP', `${path}.tiles[${idx}]`, 'Duplicate tile id in tileset'))
        }
        seenTileIds.add(tile.id)
      })
      if (tileset.layoutSlots !== undefined) {
        const seenSlotIds = new Set<number>()
        for (let idx = 0; idx < tileset.layoutSlots.length; idx += 1) {
          const slot = tileset.layoutSlots[idx]
          if (slot === null) continue
          if (
            typeof slot !== 'number' ||
            !Number.isInteger(slot) ||
            !seenTileIds.has(slot) ||
            seenSlotIds.has(slot)
          ) {
            issues.push(
              issue(
                'TILESET_LAYOUT_SLOT',
                `${path}.layoutSlots[${idx}]`,
                'layoutSlots entry must be null or a unique tile id in tileset.tiles',
              ),
            )
            break
          }
          seenSlotIds.add(slot)
        }
      }
      issues.push(...validateTilesetExtensions(path, tileset))
    }
  }

  if (doc.tilesetSources !== undefined) {
    issues.push(...validateTilesetSources(doc))
  }

  // Layer tree, parent links, and group depth.
  const layerEntries = Object.entries(doc.layers)
  const layerIds = new Set<Id>()
  for (const [key, layer] of layerEntries) {
    if (key !== layer.id) {
      issues.push(issue('LAYER_KEY', `layers[${key}]`, 'Layer key must equal layer.id'))
    }
    if (layerIds.has(layer.id)) {
      issues.push(issue('LAYER_DUPLICATE', `layers[${layer.id}]`, 'Duplicate layer id'))
    }
    layerIds.add(layer.id)
  }

  const rootIds = new Set<Id>()
  doc.rootLayerIds.forEach((layerId, index) => {
    if (rootIds.has(layerId)) {
      issues.push(issue('ROOT_DUPLICATE', `rootLayerIds[${index}]`, 'Duplicate root layer id'))
    }
    rootIds.add(layerId)
    const layer = doc.layers[layerId]
    if (!layer) {
      issues.push(issue('ROOT_MISSING', `rootLayerIds[${index}]`, 'Root layer does not exist'))
    } else if (layer.parentId !== null) {
      issues.push(
        issue('ROOT_PARENT', `rootLayerIds[${index}]`, 'Root layer must not have a parent'),
      )
    }
  })

  const globalChildIds = new Set<Id>()
  for (const [layerId, layer] of layerEntries) {
    if (layer.kind === 'group') {
      const localChildren = new Set<Id>()
      layer.children.forEach((childId, index) => {
        if (localChildren.has(childId)) {
          issues.push(issue('CHILD_DUPLICATE', `layers[${layerId}].children`, 'Duplicate child id'))
        }
        localChildren.add(childId)
        if (globalChildIds.has(childId)) {
          issues.push(issue('CHILD_MULTIPLE_PARENTS', `layers[${layerId}].children`, 'Child has multiple parents'))
        }
        globalChildIds.add(childId)
        const child = doc.layers[childId]
        if (!child) {
          issues.push(issue('CHILD_MISSING', `layers[${layerId}].children[${index}]`, 'Child layer does not exist'))
        } else if (child.parentId !== layer.id) {
          issues.push(
            issue('CHILD_PARENT', `layers[${layerId}].children[${index}]`, 'Child parentId does not match'),
          )
        }
      })
    } else if (layer.children.length > 0) {
      issues.push(issue('NON_GROUP_CHILDREN', `layers[${layerId}].children`, 'Non-group layer cannot have children'))
    }

    if (layer.parentId !== null) {
      const parent = doc.layers[layer.parentId]
      if (!parent) {
        issues.push(issue('PARENT_MISSING', `layers[${layerId}].parentId`, 'Parent layer does not exist'))
      } else if (parent.kind !== 'group') {
        issues.push(issue('PARENT_NOT_GROUP', `layers[${layerId}].parentId`, 'Parent must be a group'))
      }
      if (rootIds.has(layer.id)) {
        issues.push(issue('ROOT_WITH_PARENT', `layers[${layerId}]`, 'Layer cannot be root and have a parent'))
      }
    }

    if (!isOpacity(layer.opacity)) {
      issues.push(issue('LAYER_OPACITY', `layers[${layerId}].opacity`, 'Layer opacity must be 0..100'))
    }
    if (!layer.name) {
      issues.push(issue('LAYER_NAME_EMPTY', `layers[${layerId}].name`, 'Layer name must not be empty'))
    }
    if (layer.colorTag !== undefined && layer.colorTag !== null && !isValidPaletteColor(layer.colorTag)) {
      issues.push(issue('LAYER_COLOR_TAG', `layers[${layerId}].colorTag`, 'Layer colorTag must be a valid hex color'))
    }
    if (layer.fxOutline !== undefined && layer.fxOutline !== null && !isValidPaletteColor(layer.fxOutline)) {
      issues.push(issue('LAYER_FX_OUTLINE', `layers[${layerId}].fxOutline`, 'Layer fxOutline must be a valid hex color'))
    }
    if (
      layer.fxColorOverlay !== undefined &&
      layer.fxColorOverlay !== null &&
      !isValidPaletteColor(layer.fxColorOverlay)
    ) {
      issues.push(
        issue(
          'LAYER_FX_COLOR',
          `layers[${layerId}].fxColorOverlay`,
          'Layer fxColorOverlay must be a valid hex color',
        ),
      )
    }
    if (
      layer.fxPattern !== undefined &&
      layer.fxPattern !== null &&
      layer.fxPattern !== 'checker' &&
      layer.fxPattern !== 'stripes' &&
      layer.fxPattern !== 'dots'
    ) {
      issues.push(
        issue('LAYER_FX_PATTERN', `layers[${layerId}].fxPattern`, 'Layer fxPattern is invalid'),
      )
    }
    if (layer.tilesetId !== undefined && (!doc.tilesets || !doc.tilesets[layer.tilesetId])) {
      issues.push(issue('LAYER_TILESET', `layers[${layerId}].tilesetId`, 'Referenced tileset does not exist'))
    }
  }

  for (const [layerId, layer] of layerEntries) {
    if (!rootIds.has(layer.id) && !globalChildIds.has(layer.id)) {
      issues.push(issue('LAYER_NOT_ROOT', `layers[${layerId}]`, 'Layer is not registered as root or child'))
    }
    const visiting = new Set<Id>()
    const depthOf = (currentId: Id): number | null => {
      if (visiting.has(currentId)) return null
      const current = doc.layers[currentId]
      if (!current) return null
      if (current.parentId === null) return 0
      visiting.add(currentId)
      const parentDepth = depthOf(current.parentId)
      visiting.delete(currentId)
      return parentDepth === null ? null : parentDepth + 1
    }
    const depth = depthOf(layer.id)
    if (depth === null) {
      issues.push(issue('LAYER_CYCLE', `layers[${layerId}]`, 'Layer parent chain contains a cycle'))
    } else if (depth > MAX_LAYER_GROUP_DEPTH) {
      issues.push(
        issue('LAYER_DEPTH', `layers[${layerId}]`, `Layer depth exceeds ${MAX_LAYER_GROUP_DEPTH}`),
      )
    }
  }

  // Frames, tags, and active frame.
  const frameIds = new Set<Id>()
  if (doc.frames.length === 0) {
    issues.push(issue('FRAME_EMPTY', 'frames', 'Document requires at least one frame'))
  }
  doc.frames.forEach((frame, frameIndex) => {
    if (frameIds.has(frame.id)) {
      issues.push(issue('FRAME_DUPLICATE', `frames[${frameIndex}]`, 'Duplicate frame id'))
    }
    frameIds.add(frame.id)
    if (!isFiniteNumber(frame.durationMs) || frame.durationMs < 0) {
      issues.push(issue('FRAME_DURATION', `frames[${frameIndex}].durationMs`, 'durationMs must be >= 0'))
    }
    const localTagIds = new Set<Id>()
    frame.tags.forEach((tag, tagIndex) => {
      if (localTagIds.has(tag.id)) {
        issues.push(issue('TAG_DUPLICATE', `frames[${frameIndex}].tags`, 'Duplicate tag id'))
      }
      localTagIds.add(tag.id)
      const tagPath = `frames[${frameIndex}].tags[${tagIndex}]`
      if (!Number.isInteger(tag.start) || !Number.isInteger(tag.end)) {
        issues.push(issue('TAG_RANGE_TYPE', tagPath, 'Tag start/end must be integers'))
      } else if (tag.start < 0 || tag.end < tag.start || tag.end >= doc.frames.length) {
        issues.push(issue('TAG_RANGE', tagPath, 'Tag range is out of bounds'))
      }
      if (!tag.label) issues.push(issue('TAG_LABEL', tagPath, 'Tag label must not be empty'))
      if (!isValidPaletteColor(tag.color)) {
        issues.push(issue('TAG_COLOR', tagPath, 'Tag color must be a hex color'))
      }
      if (
        tag.direction !== undefined &&
        tag.direction !== 'forward' &&
        tag.direction !== 'reverse' &&
        tag.direction !== 'ping-pong'
      ) {
        issues.push(issue('TAG_DIRECTION', tagPath, 'Tag direction is invalid'))
      }
      if (
        tag.loopCount !== undefined &&
        (!Number.isInteger(tag.loopCount) || tag.loopCount < 0)
      ) {
        issues.push(issue('TAG_LOOP_COUNT', tagPath, 'Tag loopCount must be a non-negative integer'))
      }
    })
  })
  if (!frameIds.has(doc.activeFrameId)) {
    issues.push(issue('ACTIVE_FRAME', 'activeFrameId', 'activeFrameId does not exist'))
  }

  // Cels, uniqueness, buffer bounds, and link graph.
  const celIds = new Set<Id>()
  const layerFramePairs = new Set<string>()
  const celEntries = Object.entries(doc.cels)
  for (const [key, cel] of celEntries) {
    const path = `cels[${key}]`
    if (key !== cel.id) issues.push(issue('CEL_KEY', path, 'Cel key must equal cel.id'))
    if (celIds.has(cel.id)) issues.push(issue('CEL_DUPLICATE', path, 'Duplicate cel id'))
    celIds.add(cel.id)

    const layer = doc.layers[cel.layerId]
    if (!layer) {
      issues.push(issue('CEL_LAYER', path, 'Cel layer does not exist'))
    } else if (layer.kind === 'group' || layer.kind === 'reference') {
      issues.push(issue('CEL_LAYER_KIND', path, `${layer.kind} layer cannot own a cel`))
    }
    if (!frameIds.has(cel.frameId)) {
      issues.push(issue('CEL_FRAME', path, 'Cel frame does not exist'))
    }
    const pair = `${cel.layerId}|${cel.frameId}`
    if (layerFramePairs.has(pair)) {
      issues.push(issue('CEL_PAIR', path, 'Duplicate cel for layer/frame pair'))
    }
    layerFramePairs.add(pair)

    if (!isOpacity(cel.opacity)) {
      issues.push(issue('CEL_OPACITY', path, 'Cel opacity must be 0..100'))
    }
    if (cel.zIndexOverride !== null && !isFiniteNumber(cel.zIndexOverride)) {
      issues.push(issue('CEL_Z', path, 'zIndexOverride must be finite'))
    }
    if (cel.buffer.kind !== doc.colorMode) {
      issues.push(issue('CEL_BUFFER_KIND', path, 'Cel buffer kind does not match colorMode'))
    }
    if (cel.buffer.width !== width || cel.buffer.height !== height) {
      issues.push(issue('CEL_BUFFER_SIZE', path, 'Cel buffer size does not match canvas'))
    }
    if (cel.buffer.kind === 'indexed8') {
      if (getMaxIndexedByte(cel.buffer) >= palette.colors.length) {
        issues.push(issue('PALETTE_INDEX', path, 'Cel references an out-of-range palette index'))
      }
    }
    if (cel.offsetX !== undefined && !Number.isInteger(cel.offsetX)) {
      issues.push(issue('CEL_OFFSET', `${path}.offsetX`, 'Cel offsetX must be an integer'))
    }
    if (cel.offsetY !== undefined && !Number.isInteger(cel.offsetY)) {
      issues.push(issue('CEL_OFFSET', `${path}.offsetY`, 'Cel offsetY must be an integer'))
    }
    if (cel.offCanvasPixels !== undefined) {
      for (let index = 0; index < cel.offCanvasPixels.length; index += 1) {
        const pixel = cel.offCanvasPixels[index]!
        if (
          !Number.isInteger(pixel.x) ||
          !Number.isInteger(pixel.y) ||
          !Number.isInteger(pixel.value) ||
          pixel.value < 0 ||
          pixel.value > 0xffffffff
        ) {
          issues.push(
            issue(
              'CEL_OFFCANVAS_PIXEL',
              `${path}.offCanvasPixels[${index}]`,
              'Off-canvas pixel coordinates and value must be valid integers',
            ),
          )
          break
        }
        if (cel.buffer.kind === 'indexed8' && pixel.value >= palette.colors.length) {
          issues.push(
            issue(
              'PALETTE_INDEX',
              `${path}.offCanvasPixels[${index}]`,
              'Cel off-canvas pixel references an out-of-range palette index',
            ),
          )
          break
        }
      }
    }
    if (cel.tilemapContent !== undefined) {
      const tm = cel.tilemapContent
      if (
        !Number.isInteger(tm.tileWidth) ||
        tm.tileWidth <= 0 ||
        !Number.isInteger(tm.tileHeight) ||
        tm.tileHeight <= 0 ||
        !Number.isInteger(tm.columns) ||
        tm.columns <= 0 ||
        !Number.isInteger(tm.rows) ||
        tm.rows <= 0 ||
        tm.tileIndices.length !== tm.columns * tm.rows
      ) {
        issues.push(issue('CEL_TILEMAP_SHAPE', `${path}.tilemapContent`, 'Invalid tilemapContent dimensions'))
      } else {
        for (let i = 0; i < tm.tileIndices.length; i += 1) {
          const val = tm.tileIndices[i]!
          if (!Number.isInteger(val) || val < 0 || val > UNASSIGNED_TILE_INDEX) {
            issues.push(issue('CEL_TILEMAP_INDEX', `${path}.tilemapContent`, 'Tile index must be 0..65535'))
            break
          }
        }
      }
    }
  }

  for (const cel of Object.values(doc.cels)) {
    if (cel.linkedFrom === null) continue
    const source = doc.cels[cel.linkedFrom]
    if (!source) {
      issues.push(issue('LINK_SOURCE', `cels[${cel.id}].linkedFrom`, 'Linked source cel does not exist'))
      continue
    }
    if (source.layerId !== cel.layerId) {
      issues.push(issue('LINK_LAYER', `cels[${cel.id}].linkedFrom`, 'Linked cels must share a layer'))
    }
    if (source.frameId === cel.frameId) {
      issues.push(issue('LINK_SAME_FRAME', `cels[${cel.id}].linkedFrom`, 'Cel cannot link to itself'))
    }
    if (!sameBufferShape(source.buffer, cel.buffer)) {
      issues.push(issue('LINK_SHAPE', `cels[${cel.id}].linkedFrom`, 'Linked buffers must have the same shape'))
    }
    const seen = new Set<Id>([cel.id])
    let current = source
    while (current.linkedFrom !== null) {
      if (seen.has(current.id)) {
        issues.push(issue('LINK_CYCLE', `cels[${cel.id}].linkedFrom`, 'Link chain contains a cycle'))
        break
      }
      seen.add(current.id)
      const next = doc.cels[current.linkedFrom]
      if (!next) {
        issues.push(issue('LINK_CHAIN', `cels[${cel.id}].linkedFrom`, 'Link chain references a missing cel'))
        break
      }
      current = next
    }
  }

  for (const layer of Object.values(doc.layers)) {
    if (layer.kind !== 'raster' && layer.kind !== 'tilemap' && layer.kind !== 'magic') continue
    for (const frame of doc.frames) {
      if (!layerFramePairs.has(`${layer.id}|${frame.id}`)) {
        issues.push(
          issue('CEL_MISSING', `cels`, `Missing cel for layer ${layer.id} and frame ${frame.id}`),
        )
      }
    }
  }

  // Selection, guides, symmetry, and text objects.
  if (doc.selection) {
    const rect = doc.selection.rect
    if (
      !Number.isInteger(rect.x) ||
      !Number.isInteger(rect.y) ||
      !Number.isInteger(rect.width) ||
      !Number.isInteger(rect.height) ||
      rect.x < 0 ||
      rect.y < 0 ||
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.x + rect.width > width ||
      rect.y + rect.height > height
    ) {
      issues.push(issue('SELECTION_RECT', 'selection.rect', 'Selection rect is invalid'))
    }
  }

  const guideIds = new Set<Id>()
  doc.guides.forEach((guide, guideIndex) => {
    if (guideIds.has(guide.id)) {
      issues.push(issue('GUIDE_DUPLICATE', `guides[${guideIndex}]`, 'Duplicate guide id'))
    }
    guideIds.add(guide.id)
    if (!isFiniteNumber(guide.position) || guide.position < 0) {
      issues.push(issue('GUIDE_POSITION', `guides[${guideIndex}]`, 'Guide position is invalid'))
    }
  })

  const sliceIds = new Set<Id>()
  doc.slices?.forEach((slice, sliceIndex) => {
    if (sliceIds.has(slice.id)) {
      issues.push(issue('SLICE_DUPLICATE', `slices[${sliceIndex}]`, 'Duplicate slice id'))
    }
    sliceIds.add(slice.id)
    if (
      !isFiniteNumber(slice.x) ||
      !isFiniteNumber(slice.y) ||
      !isFiniteNumber(slice.width) ||
      !isFiniteNumber(slice.height) ||
      slice.width < 1 ||
      slice.height < 1
    ) {
      issues.push(issue('SLICE_BOUNDS', `slices[${sliceIndex}]`, 'Slice bounds are invalid'))
    }
  })

  doc.symmetry.axes.forEach((axis, axisIndex) => {
    if (!isFiniteNumber(axis) || axis < 0) {
      issues.push(issue('SYMMETRY_AXIS', `symmetry.axes[${axisIndex}]`, 'Symmetry axis is invalid'))
    }
  })

  for (const [key, text] of Object.entries(doc.textObjects)) {
    if (key !== text.id) {
      issues.push(issue('TEXT_KEY', `textObjects[${key}]`, 'Text object key must equal id'))
    }
    if (!doc.layers[text.layerId]) {
      issues.push(issue('TEXT_LAYER', `textObjects[${key}]`, 'Text object layer does not exist'))
    }
    if (!frameIds.has(text.frameId)) {
      issues.push(issue('TEXT_FRAME', `textObjects[${key}]`, 'Text object frame does not exist'))
    }
  }

  if (doc.stats !== undefined) {
    const statFields = ['timeSpentSeconds', 'strokeCount', 'undoCount', 'redoCount'] as const
    for (const field of statFields) {
      const value = doc.stats[field]
      if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
        issues.push(
          issue(
            'STATS_VALUE',
            `stats.${field}`,
            `stats.${field} must be a non-negative 32-bit integer`,
          ),
        )
      }
    }
  }

  if (doc.effects !== undefined) {
    if (!Array.isArray(doc.effects)) {
      issues.push(issue('EFFECTS_ARRAY', 'effects', 'Document effects must be an array'))
    } else {
      issues.push(...validateEffectArray(doc.effects, doc.layers))
    }
  }

  if (doc.volumetric !== undefined) {
    issues.push(...validateVolumetricProjectData(doc))
  }

  if (doc.tilemap !== undefined) {
    issues.push(...validateTilemapProjectData(doc))
  }

  if (doc.grid !== undefined) {
    for (const gi of validateGridConfig(doc.grid)) {
      issues.push(issue(gi.code, gi.path, gi.message))
    }
  }
  if (doc.perspectiveGuides !== undefined) {
    for (const pi of validatePerspectiveGuideConfig(doc.perspectiveGuides)) {
      issues.push(issue(pi.code, pi.path, pi.message))
    }
  }

  return issues
}

export function assertValidDocument(doc: ProjectDocument): void {
  const issues = validateDocument(doc)
  if (issues.length > 0) throw new DocumentValidationError(issues)
}
