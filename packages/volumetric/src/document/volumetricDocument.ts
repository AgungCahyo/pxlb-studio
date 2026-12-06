import {
  DEFAULT_VOLUMETRIC_RECONSTRUCTION_CONFIG,
  MIN_VOLUMETRIC_SIZE,
  MAX_VOLUMETRIC_SIZE,
  VOLUMETRIC_FACE_IDS,
  VOLUMETRIC_FORMAT_VERSION,
  VOLUMETRIC_ORIGIN_EMPTY,
  VOXEL_CHUNK_SIZE,
  assertValidDocument,
  clonePixelBuffer,
  codeToOrigin,
  createEmptyPixelBuffer,
  createPixelBufferFromBytes,
  createVoxelChunkFromArrays,
  formatVoxelChunkKey,
  getVolumetricFaceResolution,
  originToCode,
  type Id,
  type PixelBuffer,
  type PixelColorMode,
  type ProjectDocument,
  type VolumetricDimensions,
  type VolumetricFaceId,
  type VolumetricFaceMirrorAxis,
  type VolumetricFaceState,
  type VolumetricProjectData,
  type VolumetricReconstructionConfig,
  type VolumetricSyncState,
  type VolumetricSyncStatus,
  type VolumetricVoxelModel,
  type VoxelChunk,
} from '@pxlb/document'
import { getOppositeFaceMirrorAxis } from '../coordinates/faceProjection'

/** Deterministic FNV-1a 64-bit hash (two 32-bit lanes) encoded as 16 lowercase hex chars. */
export function hashBytesDeterministic(bytes: Uint8Array | Uint8ClampedArray): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i] ?? 0
    h1 ^= b
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= (b + (i & 0xff)) & 0xff
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

export function hashUtf8String(text: string): string {
  const bytes = new TextEncoder().encode(text)
  return hashBytesDeterministic(bytes)
}

export function computePixelBufferHash(buffer: PixelBuffer): string {
  const raw = buffer.data.toUint8Array()
  const prefix = `${buffer.kind}:${buffer.width}x${buffer.height}:${buffer.kind === 'indexed8' ? buffer.paletteId : ''}:`
  const prefixBytes = new TextEncoder().encode(prefix)
  const combined = new Uint8Array(prefixBytes.length + raw.length)
  combined.set(prefixBytes, 0)
  combined.set(raw, prefixBytes.length)
  return hashBytesDeterministic(combined)
}

export function isPixelBufferEmpty(buffer: PixelBuffer): boolean {
  const len = buffer.data.length
  if (buffer.kind === 'indexed8') {
    for (let i = 0; i < len; i += 1) {
      if (buffer.data.byteAt(i) !== 0) return false
    }
    return true
  }
  for (let i = 3; i < len; i += 4) {
    if (buffer.data.byteAt(i) !== 0) return false
  }
  return true
}

export function computeVolumetricSourceDigest(
  dimensions: VolumetricDimensions,
  faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>,
  reconstruction: VolumetricReconstructionConfig,
): string {
  const parts: string[] = [
    `dims=${dimensions.width}x${dimensions.height}x${dimensions.depth}`,
    `alg=${reconstruction.algorithm}`,
    `mirror=${reconstruction.mirrorOmittedFaces ? 1 : 0}`,
    `fill=${reconstruction.interiorFill}:${reconstruction.shellThickness}`,
    `color=${reconstruction.colorConflictRule}:${reconstruction.axisPriority.join(',')}`,
    `alpha=${reconstruction.alphaThreshold}:${reconstruction.preserveTranslucent ? 1 : 0}`,
  ]
  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const face = faces[faceId]
    parts.push(
      `${faceId}:v=${face.visible ? 1 : 0}:m=${face.mirrorOpposite ? 1 : 0}:${face.mirrorAxis}:o=${face.opacity}:h=${face.contentHash}`,
    )
  }
  return hashUtf8String(parts.join('|'))
}

export function areAllFacesEmpty(
  faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>,
): boolean {
  return VOLUMETRIC_FACE_IDS.every((faceId) => isPixelBufferEmpty(faces[faceId].buffer))
}

export function computeVolumetricSyncState(
  dimensions: VolumetricDimensions,
  faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>,
  reconstruction: VolumetricReconstructionConfig,
  voxelModel: VolumetricVoxelModel | null,
  prevSync?: VolumetricSyncState | null,
): VolumetricSyncState {
  const sourceDigest = computeVolumetricSourceDigest(dimensions, faces, reconstruction)
  const hasManual3DEdits = voxelModel !== null && voxelModel.editedVoxelCount > 0
  const reconstructedFromDigest =
    voxelModel !== null
      ? voxelModel.sourceFaceDigestAtReconstruction
      : prevSync?.reconstructedFromDigest ?? null

  let status: VolumetricSyncStatus
  if (voxelModel === null) {
    status = areAllFacesEmpty(faces) ? 'clean-empty' : '2d-ahead'
  } else {
    const facesChanged = sourceDigest !== voxelModel.sourceFaceDigestAtReconstruction
    if (facesChanged && hasManual3DEdits) {
      status = 'diverged'
    } else if (facesChanged) {
      status = '2d-ahead'
    } else if (hasManual3DEdits) {
      status = '3d-ahead'
    } else {
      status = 'in-sync'
    }
  }

  return {
    status,
    sourceDigest,
    reconstructedFromDigest,
    hasManual3DEdits,
    last2DEditAt: prevSync?.last2DEditAt ?? null,
    last3DEditAt: prevSync?.last3DEditAt ?? null,
  }
}

export interface CreateVolumetricFaceOptions {
  readonly visible?: boolean
  readonly locked?: boolean
  readonly mirrorOpposite?: boolean
  readonly mirrorAxis?: VolumetricFaceMirrorAxis
  readonly opacity?: number
  readonly revision?: number
}

export function createVolumetricFaceState(
  faceId: VolumetricFaceId,
  buffer: PixelBuffer,
  options: CreateVolumetricFaceOptions = {},
): VolumetricFaceState {
  return {
    faceId,
    visible: options.visible ?? true,
    locked: options.locked ?? false,
    mirrorOpposite: options.mirrorOpposite ?? (faceId === 'front' || faceId === 'right' || faceId === 'top'),
    mirrorAxis: options.mirrorAxis ?? getOppositeFaceMirrorAxis(faceId),
    opacity: options.opacity ?? 100,
    revision: options.revision ?? 0,
    contentHash: computePixelBufferHash(buffer),
    buffer: clonePixelBuffer(buffer),
  }
}

export function assertValidVolumetricDimensions(dims: VolumetricDimensions): void {
  const axes = [dims.width, dims.height, dims.depth]
  for (const dim of axes) {
    if (!Number.isInteger(dim) || dim < MIN_VOLUMETRIC_SIZE || dim > MAX_VOLUMETRIC_SIZE) {
      throw new Error(
        `Volumetric dimension ${dim} must be an integer in ${MIN_VOLUMETRIC_SIZE}..${MAX_VOLUMETRIC_SIZE}`,
      )
    }
  }
}

export interface CreateDefaultVolumetricOptions {
  readonly dimensions: VolumetricDimensions
  readonly colorMode: PixelColorMode
  readonly paletteId?: Id
  readonly reconstruction?: Partial<VolumetricReconstructionConfig>
  readonly initialBuffers?: Partial<Record<VolumetricFaceId, PixelBuffer>>
  readonly now?: string
}

export function createDefaultVolumetricProjectData(
  options: CreateDefaultVolumetricOptions,
): VolumetricProjectData {
  assertValidVolumetricDimensions(options.dimensions)
  const { dimensions, colorMode, paletteId } = options
  if (colorMode === 'indexed8' && (!paletteId || paletteId.length === 0)) {
    throw new Error('paletteId is required when creating indexed8 volumetric data')
  }

  const reconstruction: VolumetricReconstructionConfig = {
    ...DEFAULT_VOLUMETRIC_RECONSTRUCTION_CONFIG,
    ...options.reconstruction,
    axisPriority: options.reconstruction?.axisPriority
      ? [...options.reconstruction.axisPriority]
      : [...DEFAULT_VOLUMETRIC_RECONSTRUCTION_CONFIG.axisPriority],
  }

  const faces = {} as Record<VolumetricFaceId, VolumetricFaceState>
  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const res = getVolumetricFaceResolution(dimensions, faceId)
    const supplied = options.initialBuffers?.[faceId]
    let buffer: PixelBuffer
    if (supplied !== undefined) {
      if (supplied.kind !== colorMode) {
        throw new Error(
          `Initial buffer for ${faceId} has kind ${supplied.kind}, expected ${colorMode}`,
        )
      }
      if (supplied.width !== res.width || supplied.height !== res.height) {
        throw new Error(
          `Initial buffer for ${faceId} has size ${supplied.width}x${supplied.height}, expected ${res.width}x${res.height}`,
        )
      }
      buffer = clonePixelBuffer(supplied)
    } else {
      buffer =
        colorMode === 'indexed8'
          ? createEmptyPixelBuffer('indexed8', res.width, res.height, paletteId!)
          : createEmptyPixelBuffer('rgba8', res.width, res.height)
    }
    faces[faceId] = createVolumetricFaceState(faceId, buffer)
  }

  const hasInitialPaint = !areAllFacesEmpty(faces)
  const sync = computeVolumetricSyncState(dimensions, faces, reconstruction, null, {
    status: hasInitialPaint ? '2d-ahead' : 'clean-empty',
    sourceDigest: '',
    reconstructedFromDigest: null,
    hasManual3DEdits: false,
    last2DEditAt: hasInitialPaint ? options.now ?? new Date().toISOString() : null,
    last3DEditAt: null,
  })

  return {
    version: VOLUMETRIC_FORMAT_VERSION,
    dimensions: { ...dimensions },
    faces,
    reconstruction,
    voxelModel: null,
    sync,
  }
}

export function updateVolumetricFaceBuffer(
  volumetric: VolumetricProjectData,
  faceId: VolumetricFaceId,
  buffer: PixelBuffer,
  now = new Date().toISOString(),
): VolumetricProjectData {
  const prevFace = volumetric.faces[faceId]
  const expected = getVolumetricFaceResolution(volumetric.dimensions, faceId)
  if (buffer.kind !== prevFace.buffer.kind) {
    throw new Error(
      `Cannot update face ${faceId} buffer kind from ${prevFace.buffer.kind} to ${buffer.kind}`,
    )
  }
  if (buffer.width !== expected.width || buffer.height !== expected.height) {
    throw new Error(
      `Face ${faceId} requires ${expected.width}x${expected.height} buffer, got ${buffer.width}x${buffer.height}`,
    )
  }

  const cloned = clonePixelBuffer(buffer)
  const nextFace: VolumetricFaceState = {
    ...prevFace,
    revision: prevFace.revision + 1,
    contentHash: computePixelBufferHash(cloned),
    buffer: cloned,
  }
  const faces: Record<VolumetricFaceId, VolumetricFaceState> = {
    ...volumetric.faces,
    [faceId]: nextFace,
  }
  const sync = computeVolumetricSyncState(
    volumetric.dimensions,
    faces,
    volumetric.reconstruction,
    volumetric.voxelModel,
    {
      ...volumetric.sync,
      last2DEditAt: now,
    },
  )

  return {
    ...volumetric,
    faces,
    sync,
  }
}

export interface UpdateVolumetricFaceMetadataPatch {
  readonly visible?: boolean
  readonly locked?: boolean
  readonly mirrorOpposite?: boolean
  readonly mirrorAxis?: VolumetricFaceMirrorAxis
  readonly opacity?: number
}

export function updateVolumetricFaceMetadata(
  volumetric: VolumetricProjectData,
  faceId: VolumetricFaceId,
  patch: UpdateVolumetricFaceMetadataPatch,
  now = new Date().toISOString(),
): VolumetricProjectData {
  const prevFace = volumetric.faces[faceId]
  const nextOpacity = patch.opacity ?? prevFace.opacity
  if (!Number.isFinite(nextOpacity) || nextOpacity < 0 || nextOpacity > 100) {
    throw new Error(`Face opacity must be 0..100, received ${nextOpacity}`)
  }
  const nextFace: VolumetricFaceState = {
    ...prevFace,
    visible: patch.visible ?? prevFace.visible,
    locked: patch.locked ?? prevFace.locked,
    mirrorOpposite: patch.mirrorOpposite ?? prevFace.mirrorOpposite,
    mirrorAxis: patch.mirrorAxis ?? prevFace.mirrorAxis,
    opacity: nextOpacity,
  }
  const faces: Record<VolumetricFaceId, VolumetricFaceState> = {
    ...volumetric.faces,
    [faceId]: nextFace,
  }
  const sync = computeVolumetricSyncState(
    volumetric.dimensions,
    faces,
    volumetric.reconstruction,
    volumetric.voxelModel,
    {
      ...volumetric.sync,
      last2DEditAt: now,
    },
  )
  return {
    ...volumetric,
    faces,
    sync,
  }
}

export type VolumetricResizeAnchor = 'top-left' | 'bottom-center' | 'center'

function resizePixelBufferWithOffset(
  buffer: PixelBuffer,
  targetWidth: number,
  targetHeight: number,
  offsetX: number,
  offsetY: number,
  fallbackPaletteId?: Id,
): PixelBuffer {
  if (
    buffer.width === targetWidth &&
    buffer.height === targetHeight &&
    offsetX === 0 &&
    offsetY === 0
  ) {
    return buffer
  }
  const src = buffer.data.toUint8Array()
  const srcStartX = Math.max(0, -offsetX)
  const dstStartX = Math.max(0, offsetX)
  const srcStartY = Math.max(0, -offsetY)
  const dstStartY = Math.max(0, offsetY)
  const copyW = Math.max(0, Math.min(buffer.width - srcStartX, targetWidth - dstStartX))
  const copyH = Math.max(0, Math.min(buffer.height - srcStartY, targetHeight - dstStartY))

  if (buffer.kind === 'indexed8') {
    const out = new Uint8Array(targetWidth * targetHeight)
    for (let y = 0; y < copyH; y += 1) {
      const sRow = (srcStartY + y) * buffer.width + srcStartX
      const dRow = (dstStartY + y) * targetWidth + dstStartX
      out.set(src.subarray(sRow, sRow + copyW), dRow)
    }
    return createPixelBufferFromBytes(
      'indexed8',
      targetWidth,
      targetHeight,
      fallbackPaletteId ?? buffer.paletteId,
      out,
    )
  }

  const out = new Uint8ClampedArray(targetWidth * targetHeight * 4)
  for (let y = 0; y < copyH; y += 1) {
    const sRow = ((srcStartY + y) * buffer.width + srcStartX) * 4
    const dRow = ((dstStartY + y) * targetWidth + dstStartX) * 4
    out.set(src.subarray(sRow, sRow + copyW * 4), dRow)
  }
  return createPixelBufferFromBytes('rgba8', targetWidth, targetHeight, out)
}

function shiftAndCropVoxelModelToDimensions(
  model: VolumetricVoxelModel,
  nextDimensions: VolumetricDimensions,
  shiftX = 0,
  shiftY = 0,
  shiftZ = 0,
): VolumetricVoxelModel {
  if (
    model.dimensions.width === nextDimensions.width &&
    model.dimensions.height === nextDimensions.height &&
    model.dimensions.depth === nextDimensions.depth &&
    shiftX === 0 &&
    shiftY === 0 &&
    shiftZ === 0
  ) {
    return model
  }
  const chunkSize = model.chunkSize
  const chunkBuckets = new Map<string, { rgba: Uint8ClampedArray; origins: Uint8Array }>()
  let editedVoxelCount = 0

  const getBucket = (cx: number, cy: number, cz: number) => {
    const key = formatVoxelChunkKey(cx, cy, cz)
    let bucket = chunkBuckets.get(key)
    if (!bucket) {
      const cap = chunkSize * chunkSize * chunkSize
      bucket = {
        rgba: new Uint8ClampedArray(cap * 4),
        origins: new Uint8Array(cap),
      }
      chunkBuckets.set(key, bucket)
    }
    return bucket
  }

  for (const chunk of Object.values(model.chunks)) {
    const baseX = chunk.cx * chunkSize
    const baseY = chunk.cy * chunkSize
    const baseZ = chunk.cz * chunkSize
    const srcRgba = chunk.rgbaBytes?.toUint8Array()
    const srcOrigins = chunk.originBytes?.toUint8Array()

    for (let ly = 0; ly < chunkSize; ly += 1) {
      const sy = baseY + ly
      const vy = sy + shiftY
      if (vy < 0 || vy >= nextDimensions.height) continue
      for (let lz = 0; lz < chunkSize; lz += 1) {
        const sz = baseZ + lz
        const vz = sz + shiftZ
        if (vz < 0 || vz >= nextDimensions.depth) continue
        for (let lx = 0; lx < chunkSize; lx += 1) {
          const sx = baseX + lx
          const vx = sx + shiftX
          if (vx < 0 || vx >= nextDimensions.width) continue
          const srcIdx = ly * chunkSize * chunkSize + lz * chunkSize + lx

          let r = 0
          let g = 0
          let b = 0
          let a = 0
          let originCode: number = VOLUMETRIC_ORIGIN_EMPTY

          if (chunk.uniformVoxel !== null) {
            r = chunk.uniformVoxel.r
            g = chunk.uniformVoxel.g
            b = chunk.uniformVoxel.b
            a = chunk.uniformVoxel.a
            originCode = originToCode(chunk.uniformVoxel.origin)
          } else if (srcRgba && srcOrigins) {
            originCode = srcOrigins[srcIdx] ?? VOLUMETRIC_ORIGIN_EMPTY
            const off = srcIdx * 4
            r = srcRgba[off] ?? 0
            g = srcRgba[off + 1] ?? 0
            b = srcRgba[off + 2] ?? 0
            a = srcRgba[off + 3] ?? 0
          }

          if (a === 0 || originCode === VOLUMETRIC_ORIGIN_EMPTY) continue
          if (codeToOrigin(originCode) === 'manual') {
            editedVoxelCount += 1
          }

          const dCx = Math.floor(vx / chunkSize)
          const dCy = Math.floor(vy / chunkSize)
          const dCz = Math.floor(vz / chunkSize)
          const dLx = vx % chunkSize
          const dLy = vy % chunkSize
          const dLz = vz % chunkSize
          const dIdx = dLy * chunkSize * chunkSize + dLz * chunkSize + dLx
          const bucket = getBucket(dCx, dCy, dCz)
          const dOff = dIdx * 4
          bucket.rgba[dOff] = r
          bucket.rgba[dOff + 1] = g
          bucket.rgba[dOff + 2] = b
          bucket.rgba[dOff + 3] = a
          bucket.origins[dIdx] = originCode
        }
      }
    }
  }

  const nextChunks: Record<string, VoxelChunk> = {}
  for (const [key, bucket] of chunkBuckets.entries()) {
    const [cxStr, cyStr, czStr] = key.split(',')
    const chunk = createVoxelChunkFromArrays(
      Number(cxStr),
      Number(cyStr),
      Number(czStr),
      bucket.rgba,
      bucket.origins,
      chunkSize,
    )
    if (chunk.nonEmptyCount > 0) {
      nextChunks[key] = chunk
    }
  }

  return {
    ...model,
    modelRevision: model.modelRevision + 1,
    chunkSize: VOXEL_CHUNK_SIZE,
    dimensions: { ...nextDimensions },
    chunks: nextChunks,
    editedVoxelCount,
  }
}

function getFaceResizeOffset(
  faceId: VolumetricFaceId,
  prevDims: VolumetricDimensions,
  nextDims: VolumetricDimensions,
  anchor: VolumetricResizeAnchor,
): readonly [number, number] {
  if (anchor === 'top-left') return [0, 0]
  const dw = nextDims.width - prevDims.width
  const dh = nextDims.height - prevDims.height
  const dd = nextDims.depth - prevDims.depth
  const shiftX = Math.floor(dw / 2)
  const shiftY = anchor === 'center' ? Math.floor(dh / 2) : 0
  const shiftZ = Math.floor(dd / 2)

  switch (faceId) {
    case 'front':
      return [shiftX, dh - shiftY]
    case 'back':
      return [dw - shiftX, dh - shiftY]
    case 'right':
      return [dd - shiftZ, dh - shiftY]
    case 'left':
      return [shiftZ, dh - shiftY]
    case 'top':
      return [shiftX, shiftZ]
    case 'bottom':
      return [shiftX, dd - shiftZ]
  }
}

/**
 * Resizes volumetric (W, H, D) dimensions and synchronizes only the faces coupled to changed axes:
 * - width affects front, back, top, bottom
 * - height affects front, back, right, left
 * - depth affects right, left, top, bottom
 *
 * When `anchor` is `'bottom-center'` or `'center'`, every face's `(u, v)` offset is derived from
 * a consistent 3D voxel shift `(shiftX, shiftY, shiftZ)` so opposite and orthogonal views stay aligned.
 */
export function resizeVolumetricDimensions(
  volumetric: VolumetricProjectData,
  nextDimensions: VolumetricDimensions,
  paletteId?: Id,
  now = new Date().toISOString(),
  anchor: VolumetricResizeAnchor = 'top-left',
): VolumetricProjectData {
  assertValidVolumetricDimensions(nextDimensions)
  const faces = {} as Record<VolumetricFaceId, VolumetricFaceState>
  let anyChanged = false

  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const prevFace = volumetric.faces[faceId]
    const target = getVolumetricFaceResolution(nextDimensions, faceId)
    const [offsetX, offsetY] = getFaceResizeOffset(
      faceId,
      volumetric.dimensions,
      nextDimensions,
      anchor,
    )
    if (
      prevFace.buffer.width === target.width &&
      prevFace.buffer.height === target.height &&
      offsetX === 0 &&
      offsetY === 0
    ) {
      faces[faceId] = prevFace
    } else {
      anyChanged = true
      const resized = resizePixelBufferWithOffset(
        prevFace.buffer,
        target.width,
        target.height,
        offsetX,
        offsetY,
        paletteId,
      )
      faces[faceId] = {
        ...prevFace,
        revision: prevFace.revision + 1,
        contentHash: computePixelBufferHash(resized),
        buffer: resized,
      }
    }
  }

  const dw = nextDimensions.width - volumetric.dimensions.width
  const dh = nextDimensions.height - volumetric.dimensions.height
  const dd = nextDimensions.depth - volumetric.dimensions.depth
  const shiftX = anchor === 'top-left' ? 0 : Math.floor(dw / 2)
  const shiftY = anchor === 'center' ? Math.floor(dh / 2) : 0
  const shiftZ = anchor === 'top-left' ? 0 : Math.floor(dd / 2)

  const nextModel =
    volumetric.voxelModel !== null
      ? shiftAndCropVoxelModelToDimensions(
          volumetric.voxelModel,
          nextDimensions,
          shiftX,
          shiftY,
          shiftZ,
        )
      : null

  const sync = computeVolumetricSyncState(
    nextDimensions,
    faces,
    volumetric.reconstruction,
    nextModel,
    {
      ...volumetric.sync,
      last2DEditAt: anyChanged ? now : volumetric.sync.last2DEditAt,
    },
  )

  return {
    ...volumetric,
    dimensions: { ...nextDimensions },
    faces,
    voxelModel: nextModel,
    sync,
  }
}

export function updateVolumetricReconstructionConfig(
  volumetric: VolumetricProjectData,
  patch: Partial<VolumetricReconstructionConfig>,
): VolumetricProjectData {
  const nextConfig: VolumetricReconstructionConfig = {
    ...volumetric.reconstruction,
    ...patch,
    axisPriority: patch.axisPriority
      ? [...patch.axisPriority]
      : [...volumetric.reconstruction.axisPriority],
  }
  const sync = computeVolumetricSyncState(
    volumetric.dimensions,
    volumetric.faces,
    nextConfig,
    volumetric.voxelModel,
    volumetric.sync,
  )
  return {
    ...volumetric,
    reconstruction: nextConfig,
    sync,
  }
}

export function attachVolumetricToDocument(
  doc: ProjectDocument,
  volumetric: VolumetricProjectData,
  now = new Date().toISOString(),
): ProjectDocument {
  const next: ProjectDocument = {
    ...doc,
    meta: {
      ...doc.meta,
      updatedAt: now,
    },
    volumetric,
  }
  assertValidDocument(next)
  return next
}

export function detachVolumetricFromDocument(
  doc: ProjectDocument,
  now = new Date().toISOString(),
): ProjectDocument {
  const { volumetric: _removed, ...rest } = doc
  const next: ProjectDocument = {
    ...rest,
    meta: {
      ...doc.meta,
      updatedAt: now,
    },
  }
  assertValidDocument(next)
  return next
}
