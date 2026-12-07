import {
  DEFAULT_ENGINE_VERSION,
  MAX_PALETTE_COLORS,
  MAX_VOLUMETRIC_SIZE,
  MIN_VOLUMETRIC_SIZE,
  PIXEL_VERSION_INDEXED8,
  PIXEL_VERSION_RGBA8,
  PROJECT_FORMAT_VERSION,
  VOLUMETRIC_FACE_IDS,
  addPaletteColor,
  clonePixelBuffer,
  createEmptyPixelBuffer,
  createPixelBufferFromBytes,
  findCel,
  getVolumetricFaceResolution,
  type Cel,
  type Id,
  type LayerNode,
  type Palette,
  type PixelBuffer,
  type ProjectDocument,
  type VolumetricDimensions,
  type VolumetricFaceId,
  type VolumetricProjectData,
} from '@pxlb/document'
import {
  attachVolumetricToDocument,
  createDefaultVolumetricProjectData,
  detachVolumetricFromDocument,
  getOppositeFaceId,
  reconstructDocumentVolumetric,
  updateVolumetricFaceBuffer,
} from '@pxlb/volumetric'
import { compositeDocument, type EditorSnapshot } from '../model'
import { isUniformFullCanvasBaseLayer } from '../three/baseLayerDetection'

export const VOLUMETRIC_BACKDROP_LAYER_ID = '__vol_backdrop' as Id

export type VolumetricFaceProvenance = 'drawn' | 'auto-mirrored' | 'empty'

export function isVolumetricDocument(doc: ProjectDocument): boolean {
  return doc.volumetric !== undefined
}

export function getVolumetricFaceLayerId(faceId: VolumetricFaceId): Id {
  return `__vol_face_${faceId}` as Id
}

export function getVolumetricSurfaceResolution(
  doc: ProjectDocument,
  faceId: VolumetricFaceId,
): { readonly width: number; readonly height: number } {
  if (!doc.volumetric) {
    return { width: doc.canvas.width, height: doc.canvas.height }
  }
  return getVolumetricFaceResolution(doc.volumetric.dimensions, faceId)
}

export function countPaintedPixelsInBuffer(
  buffer: PixelBuffer,
  alphaThreshold = 16,
): number {
  const raw = buffer.data.toUint8Array()
  let count = 0
  if (buffer.kind === 'indexed8') {
    for (let i = 0; i < raw.length; i += 1) {
      if ((raw[i] ?? 0) !== 0) count += 1
    }
    return count
  }
  for (let i = 3; i < raw.length; i += 4) {
    if ((raw[i] ?? 0) >= alphaThreshold) count += 1
  }
  return count
}

export function extractVolumetricFaceRgba(
  buffer: PixelBuffer,
  palette: Palette,
): Uint8ClampedArray {
  const raw = buffer.data.toUint8Array()
  if (buffer.kind === 'rgba8') {
    return new Uint8ClampedArray(raw)
  }
  const count = buffer.width * buffer.height
  const out = new Uint8ClampedArray(count * 4)
  const paletteRgb = palette.colors.map(parseHexRgb)
  for (let i = 0; i < count; i += 1) {
    const idx = raw[i] ?? 0
    if (idx === 0) continue
    const rgb = paletteRgb[idx]
    if (!rgb) continue
    const off = i * 4
    out[off] = rgb[0]
    out[off + 1] = rgb[1]
    out[off + 2] = rgb[2]
    out[off + 3] = 255
  }
  return out
}

function mirrorBufferHorizontally(buffer: PixelBuffer): PixelBuffer {
  const { width, height } = buffer
  const src = buffer.data.toUint8Array()
  if (buffer.kind === 'indexed8') {
    const dst = new Uint8Array(width * height)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        dst[y * width + (width - 1 - x)] = src[y * width + x] ?? 0
      }
    }
    return createPixelBufferFromBytes('indexed8', width, height, buffer.paletteId, dst)
  }
  const dst = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sOff = (y * width + x) * 4
      const dOff = (y * width + (width - 1 - x)) * 4
      dst[dOff] = src[sOff] ?? 0
      dst[dOff + 1] = src[sOff + 1] ?? 0
      dst[dOff + 2] = src[sOff + 2] ?? 0
      dst[dOff + 3] = src[sOff + 3] ?? 0
    }
  }
  return createPixelBufferFromBytes('rgba8', width, height, dst)
}

export function getVolumetricFaceProvenance(
  volumetric: VolumetricProjectData,
  faceId: VolumetricFaceId,
): VolumetricFaceProvenance {
  const threshold = volumetric.reconstruction.alphaThreshold
  if (countPaintedPixelsInBuffer(volumetric.faces[faceId].buffer, threshold) > 0) {
    return 'drawn'
  }
  if (volumetric.reconstruction.mirrorOmittedFaces) {
    const oppositeId = getOppositeFaceId(faceId)
    const oppositeFace = volumetric.faces[oppositeId]
    if (
      oppositeFace.visible &&
      oppositeFace.mirrorOpposite &&
      countPaintedPixelsInBuffer(oppositeFace.buffer, threshold) > 0
    ) {
      return 'auto-mirrored'
    }
  }
  return 'empty'
}

export function extractVolumetricFacePreviewRgba(
  volumetric: VolumetricProjectData,
  faceId: VolumetricFaceId,
  palette: Palette,
): {
  readonly width: number
  readonly height: number
  readonly rgba: Uint8ClampedArray
  readonly provenance: VolumetricFaceProvenance
  readonly paintedCount: number
} {
  const face = volumetric.faces[faceId]
  const threshold = volumetric.reconstruction.alphaThreshold
  const paintedCount = countPaintedPixelsInBuffer(face.buffer, threshold)
  const provenance = getVolumetricFaceProvenance(volumetric, faceId)
  if (provenance === 'drawn') {
    return {
      width: face.buffer.width,
      height: face.buffer.height,
      rgba: extractVolumetricFaceRgba(face.buffer, palette),
      provenance,
      paintedCount,
    }
  }
  if (provenance === 'auto-mirrored') {
    const oppBuffer = mirrorBufferHorizontally(volumetric.faces[getOppositeFaceId(faceId)].buffer)
    return {
      width: oppBuffer.width,
      height: oppBuffer.height,
      rgba: extractVolumetricFaceRgba(oppBuffer, palette),
      provenance,
      paintedCount: 0,
    }
  }
  return {
    width: face.buffer.width,
    height: face.buffer.height,
    rgba: new Uint8ClampedArray(face.buffer.width * face.buffer.height * 4),
    provenance: 'empty',
    paintedCount: 0,
  }
}

export function materializeOppositeMirrorOnFace(
  doc: ProjectDocument,
  faceId: VolumetricFaceId,
  now = new Date().toISOString(),
): ProjectDocument {
  if (!doc.volumetric) return doc
  const oppositeId = getOppositeFaceId(faceId)
  const mirrored = mirrorBufferHorizontally(doc.volumetric.faces[oppositeId].buffer)
  const nextVol = updateVolumetricFaceBuffer(doc.volumetric, faceId, mirrored, now)
  const nextDoc: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: now },
    volumetric: nextVol,
  }
  return !nextVol.sync.hasManual3DEdits
    ? reconstructDocumentVolumetric(nextDoc, { now })
    : nextDoc
}

export function clearVolumetricFaceBuffer(
  doc: ProjectDocument,
  faceId: VolumetricFaceId,
  now = new Date().toISOString(),
): ProjectDocument {
  if (!doc.volumetric) return doc
  const res = getVolumetricFaceResolution(doc.volumetric.dimensions, faceId)
  const emptyBuffer =
    doc.colorMode === 'indexed8'
      ? createEmptyPixelBuffer('indexed8', res.width, res.height, doc.palette.id)
      : createEmptyPixelBuffer('rgba8', res.width, res.height)
  const nextVol = updateVolumetricFaceBuffer(doc.volumetric, faceId, emptyBuffer, now)
  const nextDoc: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: now },
    volumetric: nextVol,
  }
  return !nextVol.sync.hasManual3DEdits
    ? reconstructDocumentVolumetric(nextDoc, { now })
    : nextDoc
}

/**
 * Builds a lightweight synthetic ProjectDocument wrapping a single orthographic
 * volumetric face buffer so all existing 2D canvas tools (brush, eraser, line, shape,
 * fill, eyedropper, liquify, selection, move, flip/rotate, text, outline) operate
 * natively on each face's exact resolution (W×H, D×H, or W×D).
 *
 * Includes a hidden, locked backdrop layer at rootLayerIds[0] so `isBaseLayer()`
 * evaluates to `false` on the editable face layer (keeping palette index 0 strictly
 * transparent rather than opaque paper).
 */
export function buildVolumetricFaceSurfaceDocument(
  doc: ProjectDocument,
  faceId: VolumetricFaceId,
): ProjectDocument {
  if (!doc.volumetric) return doc
  const face = doc.volumetric.faces[faceId]
  const res = getVolumetricFaceResolution(doc.volumetric.dimensions, faceId)
  const backdropLayerId = VOLUMETRIC_BACKDROP_LAYER_ID
  const faceLayerId = getVolumetricFaceLayerId(faceId)
  const frameId = '__vol_frame' as Id
  const backdropCelId = '__vol_backdrop_cel' as Id
  const faceCelId = `__vol_cel_${faceId}` as Id

  const backdropBuffer =
    doc.colorMode === 'indexed8'
      ? createEmptyPixelBuffer('indexed8', res.width, res.height, doc.palette.id)
      : createEmptyPixelBuffer('rgba8', res.width, res.height)

  const backdropLayer: LayerNode = {
    id: backdropLayerId,
    parentId: null,
    kind: 'raster',
    name: 'Backdrop',
    visible: false,
    locked: true,
    opacity: 100,
    blend: 'normal',
    children: [],
    alphaLock: false,
  }

  const faceLayer: LayerNode = {
    id: faceLayerId,
    parentId: null,
    kind: 'raster',
    name: faceId.toUpperCase(),
    visible: face.visible,
    locked: face.locked,
    opacity: face.opacity,
    blend: 'normal',
    children: [],
    alphaLock: false,
  }

  const backdropCel: Cel = {
    id: backdropCelId,
    layerId: backdropLayerId,
    frameId,
    buffer: backdropBuffer,
    opacity: 100,
    zIndexOverride: null,
    linkedFrom: null,
  }

  const faceCel: Cel = {
    id: faceCelId,
    layerId: faceLayerId,
    frameId,
    buffer: clonePixelBuffer(face.buffer),
    opacity: 100,
    zIndexOverride: null,
    linkedFrom: null,
  }

  return {
    id: doc.id,
    projectVersion: PROJECT_FORMAT_VERSION,
    pixelVersion:
      doc.colorMode === 'indexed8' ? PIXEL_VERSION_INDEXED8 : PIXEL_VERSION_RGBA8,
    engineVersion: doc.engineVersion || DEFAULT_ENGINE_VERSION,
    legacySourceVersion: doc.legacySourceVersion,
    meta: doc.meta,
    canvas: {
      width: res.width,
      height: res.height,
      background: 'checker',
    },
    colorMode: doc.colorMode,
    palette: doc.palette,
    rootLayerIds: [backdropLayerId, faceLayerId],
    layers: {
      [backdropLayerId]: backdropLayer,
      [faceLayerId]: faceLayer,
    },
    frames: [
      {
        id: frameId,
        name: 'Frame 1',
        durationMs: 120,
        tags: [],
      },
    ],
    activeFrameId: frameId,
    cels: {
      [backdropCelId]: backdropCel,
      [faceCelId]: faceCel,
    },
    selection: null,
    guides: doc.guides.filter((g) =>
      g.orientation === 'vertical'
        ? g.position >= 0 && g.position <= res.width
        : g.position >= 0 && g.position <= res.height,
    ),
    symmetry: {
      x: doc.symmetry.x,
      y: doc.symmetry.y,
      axes: doc.symmetry.axes,
    },
    textObjects: {},
  }
}

export function buildVolumetricSurfaceSnapshot(
  snapshot: EditorSnapshot,
  faceId: VolumetricFaceId,
): EditorSnapshot {
  if (!snapshot.document.volumetric) return snapshot
  return {
    document: buildVolumetricFaceSurfaceDocument(snapshot.document, faceId),
    activeLayerId: getVolumetricFaceLayerId(faceId),
  }
}

export interface ApplySurfaceEditOptions {
  /** Overrides auto-reconstruction behavior; defaults to `!realDoc.volumetric.sync.hasManual3DEdits`. */
  readonly autoReconstruct?: boolean
  readonly now?: string
}

/**
 * Applies an edit made on a volumetric face's 2D surface document back onto `realDoc.volumetric`.
 * Preserves manual 3D voxel edits (marking `sync.status = 'diverged'`) whenever
 * `hasManual3DEdits` is true; otherwise updates volumetric reconstruction immediately so
 * live 3D viewports stay synchronized with single-step Undo/Redo.
 */
export function applySurfaceEditToVolumetricDocument(
  realDoc: ProjectDocument,
  editedSurfaceDoc: ProjectDocument,
  faceId: VolumetricFaceId,
  options: ApplySurfaceEditOptions = {},
): ProjectDocument {
  if (!realDoc.volumetric) {
    return editedSurfaceDoc
  }
  const now = options.now ?? new Date().toISOString()
  const faceLayerId = getVolumetricFaceLayerId(faceId)
  const cel = findCel(editedSurfaceDoc, faceLayerId, editedSurfaceDoc.activeFrameId)
  const paletteChanged = editedSurfaceDoc.palette !== realDoc.palette

  let nextVol = realDoc.volumetric
  if (cel !== null) {
    nextVol = updateVolumetricFaceBuffer(nextVol, faceId, cel.buffer, now)
  }

  let nextDoc: ProjectDocument = {
    ...realDoc,
    palette: paletteChanged ? editedSurfaceDoc.palette : realDoc.palette,
    meta: {
      ...realDoc.meta,
      updatedAt: now,
    },
    volumetric: nextVol,
  }

  const shouldReconstruct =
    options.autoReconstruct ?? !realDoc.volumetric.sync.hasManual3DEdits
  if (shouldReconstruct) {
    nextDoc = reconstructDocumentVolumetric(nextDoc, { now })
  }

  return nextDoc
}

function rgbToHex(r: number, g: number, b: number): string {
  const hex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ]
}

function findNearestPaletteIndexNonZero(
  palette: Palette,
  r: number,
  g: number,
  b: number,
): number {
  let bestIdx = palette.colors.length > 1 ? 1 : 0
  let bestDist = Infinity
  const start = palette.colors.length > 1 ? 1 : 0
  for (let i = start; i < palette.colors.length; i += 1) {
    const [pr, pg, pb] = parseHexRgb(palette.colors[i]!)
    const dist = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2
    if (dist < bestDist) {
      bestDist = dist
      bestIdx = i
    }
  }
  return bestIdx
}

function rgbaBytesToIndexedBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  initialPalette: Palette,
): { readonly buffer: PixelBuffer; readonly palette: Palette } {
  let palette = initialPalette
  const hexToIdx = new Map<string, number>()
  for (let i = 1; i < palette.colors.length; i += 1) {
    hexToIdx.set(palette.colors[i]!.toLowerCase(), i)
  }

  const indices = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i += 1) {
    const off = i * 4
    const a = rgba[off + 3] ?? 0
    if (a < 16) {
      indices[i] = 0
      continue
    }
    const r = rgba[off] ?? 0
    const g = rgba[off + 1] ?? 0
    const b = rgba[off + 2] ?? 0
    const hex = rgbToHex(r, g, b).toLowerCase()
    let idx = hexToIdx.get(hex)
    if (idx === undefined) {
      if (palette.colors.length < MAX_PALETTE_COLORS) {
        palette = addPaletteColor(palette, hex)
        idx = palette.colors.length - 1
        hexToIdx.set(hex, idx)
      } else {
        idx = findNearestPaletteIndexNonZero(palette, r, g, b)
      }
    }
    indices[i] = idx
  }

  return {
    buffer: createPixelBufferFromBytes('indexed8', width, height, palette.id, indices),
    palette,
  }
}

function isBasePaperUniformWithEmptyOrArtUpper(doc: ProjectDocument): boolean {
  if (doc.rootLayerIds.length <= 1) return false
  if (isUniformFullCanvasBaseLayer(doc, doc.activeFrameId)) return true
  const baseId = doc.rootLayerIds[0]
  if (!baseId) return false
  const baseCel = findCel(doc, baseId, doc.activeFrameId)
  if (!baseCel) return false
  if (baseCel.buffer.kind === 'indexed8') {
    const raw = baseCel.buffer.data.toUint8Array()
    for (let i = 0; i < raw.length; i += 1) {
      if (raw[i] !== 0) return false
    }
    return true
  }
  const raw = baseCel.buffer.data.toUint8Array()
  const r0 = raw[0] ?? 0
  const g0 = raw[1] ?? 0
  const b0 = raw[2] ?? 0
  const a0 = raw[3] ?? 0
  if (a0 < 240) return false
  for (let i = 4; i < raw.length; i += 4) {
    if (
      Math.abs((raw[i] ?? 0) - r0) > 2 ||
      Math.abs((raw[i + 1] ?? 0) - g0) > 2 ||
      Math.abs((raw[i + 2] ?? 0) - b0) > 2 ||
      Math.abs((raw[i + 3] ?? 0) - a0) > 2
    ) {
      return false
    }
  }
  return true
}

export function clampVolumetricDepth(value: number): number {
  if (!Number.isFinite(value)) return 16
  return Math.max(MIN_VOLUMETRIC_SIZE, Math.min(MAX_VOLUMETRIC_SIZE, Math.round(value)))
}

export function defaultDepthForDocument(doc: ProjectDocument): number {
  return clampVolumetricDepth(Math.min(64, Math.max(doc.canvas.width, doc.canvas.height)))
}

/**
 * Enables Six-View Volumetric Mode on a ProjectDocument without modifying its classic
 * 2D layers or frames. Seeds the `front (+Z)` face from the active frame foreground
 * artwork (excluding untouched paper base layers) and runs initial 3D reconstruction.
 */
export function noteClassicCanvasEdit(
  previous: ProjectDocument,
  next: ProjectDocument,
  now = new Date().toISOString(),
): ProjectDocument {
  const volume = next.volumetric
  const previousVolume = previous.volumetric
  if (volume === undefined || previousVolume === undefined) return next
  if (previousVolume.sync.sourceDigest !== volume.sync.sourceDigest) return next
  if (!classicCelBytesChanged(previous, next)) return next
  return {
    ...next,
    volumetric: {
      ...volume,
      sync: {
        ...volume.sync,
        status: volume.sync.hasManual3DEdits ? 'diverged' : '2d-ahead',
        last2DEditAt: now,
      },
    },
  }
}

function classicCelBytesChanged(previous: ProjectDocument, next: ProjectDocument): boolean {
  const previousCels = Object.values(previous.cels)
  const nextCels = Object.values(next.cels)
  if (previousCels.length !== nextCels.length) return true
  const nextById = new Map(nextCels.map((cel) => [cel.id, cel]))
  for (const cel of previousCels) {
    const other = nextById.get(cel.id)
    if (other === undefined) return true
    if (other.buffer.data.toUint8Array().length !== cel.buffer.data.toUint8Array().length) return true
    const left = cel.buffer.data.toUint8Array()
    const right = other.buffer.data.toUint8Array()
    for (let i = 0; i < left.length; i += 1) {
      if (left[i] !== right[i]) return true
    }
  }
  return false
}

export function enableVolumetricModeOnDocument(
  doc: ProjectDocument,
  depth?: number,
  now = new Date().toISOString(),
): ProjectDocument {
  if (doc.volumetric !== undefined) return doc
  const width = clampVolumetricDepth(doc.canvas.width)
  const height = clampVolumetricDepth(doc.canvas.height)
  const resolvedDepth = clampVolumetricDepth(depth ?? defaultDepthForDocument(doc))
  const dimensions: VolumetricDimensions = {
    width,
    height,
    depth: resolvedDepth,
  }

  let sourceDoc = doc
  if (doc.threeD?.excludePaperBackground || isBasePaperUniformWithEmptyOrArtUpper(doc)) {
    const baseId = doc.rootLayerIds[0]
    if (baseId && doc.layers[baseId]) {
      sourceDoc = {
        ...doc,
        layers: {
          ...doc.layers,
          [baseId]: { ...doc.layers[baseId]!, visible: false },
        },
      }
    }
  }

  const frontRgba = compositeDocument(sourceDoc, sourceDoc.activeFrameId)
  let nextPalette = doc.palette
  let frontBuffer: PixelBuffer
  if (doc.colorMode === 'rgba8') {
    frontBuffer = createPixelBufferFromBytes('rgba8', width, height, frontRgba)
  } else {
    const converted = rgbaBytesToIndexedBuffer(frontRgba, width, height, doc.palette)
    frontBuffer = converted.buffer
    nextPalette = converted.palette
  }

  const volumetric = createDefaultVolumetricProjectData({
    dimensions,
    colorMode: doc.colorMode,
    paletteId: nextPalette.id,
    reconstruction: {
      algorithm: 'carve-and-fill',
      interiorFill: 'solid',
    },
    initialBuffers: {
      front: frontBuffer,
    },
    now,
  })

  const attached = attachVolumetricToDocument(
    { ...doc, palette: nextPalette },
    volumetric,
    now,
  )
  return reconstructDocumentVolumetric(attached, { now })
}

export function disableVolumetricModeOnDocument(
  doc: ProjectDocument,
  now = new Date().toISOString(),
): ProjectDocument {
  if (!doc.volumetric) return doc
  return detachVolumetricFromDocument(doc, now)
}

/**
 * Maps a world-space surface normal (e.g. from a Three.js raycast intersection)
 * back to the corresponding canonical orthographic face ID.
 */
export function rayNormalToVolumetricFaceId(normal: {
  readonly x: number
  readonly y: number
  readonly z: number
}): VolumetricFaceId | null {
  const ax = Math.abs(normal.x)
  const ay = Math.abs(normal.y)
  const az = Math.abs(normal.z)
  if (ax === 0 && ay === 0 && az === 0) return null
  if (az >= ax && az >= ay) {
    return normal.z >= 0 ? 'front' : 'back'
  }
  if (ax >= ay && ax >= az) {
    return normal.x >= 0 ? 'right' : 'left'
  }
  return normal.y >= 0 ? 'top' : 'bottom'
}

export function isValidVolumetricFaceId(value: string): value is VolumetricFaceId {
  return (VOLUMETRIC_FACE_IDS as readonly string[]).includes(value)
}
