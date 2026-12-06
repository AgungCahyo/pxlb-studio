import { MAX_PALETTE_COLORS, MIN_CANVAS_SIZE } from './constants'
import { createImmutablePixelBytes, type PixelBuffer, type PixelBytes } from './pixel-buffer'
import type { ProjectDocument } from './types'

export const VOLUMETRIC_FORMAT_VERSION = 1 as const
export const MIN_VOLUMETRIC_SIZE = MIN_CANVAS_SIZE
export const MAX_VOLUMETRIC_SIZE = 256
export const VOXEL_CHUNK_SIZE = 16 as const

export const VOLUMETRIC_ORIGIN_EMPTY = 0 as const
export const VOLUMETRIC_ORIGIN_RECONSTRUCTED = 1 as const
export const VOLUMETRIC_ORIGIN_MANUAL = 2 as const
export const VOLUMETRIC_ORIGIN_FILLED = 3 as const

export type VolumetricFaceId = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom'

export const VOLUMETRIC_FACE_IDS: readonly VolumetricFaceId[] = [
  'front',
  'back',
  'right',
  'left',
  'top',
  'bottom',
] as const

export interface VolumetricDimensions {
  readonly width: number
  readonly height: number
  readonly depth: number
}

export interface VolumetricFaceResolution {
  readonly width: number
  readonly height: number
}

export type VolumetricFaceMirrorAxis = 'none' | 'horizontal' | 'vertical'

export interface VolumetricFaceState {
  readonly faceId: VolumetricFaceId
  readonly visible: boolean
  readonly locked: boolean
  readonly mirrorOpposite: boolean
  readonly mirrorAxis: VolumetricFaceMirrorAxis
  readonly opacity: number
  readonly revision: number
  readonly contentHash: string
  readonly buffer: PixelBuffer
}

export type VolumetricReconstructionAlgorithm = 'visual-hull' | 'carve-and-fill'
export type VolumetricInteriorFillMode = 'hollow' | 'solid' | 'shell'
export type VolumetricColorConflictRule =
  | 'nearest-surface'
  | 'average-visible'
  | 'priority-axis'
  | 'front-priority'

export interface VolumetricReconstructionConfig {
  readonly algorithm: VolumetricReconstructionAlgorithm
  readonly mirrorOmittedFaces: boolean
  readonly interiorFill: VolumetricInteriorFillMode
  readonly shellThickness: number
  readonly colorConflictRule: VolumetricColorConflictRule
  readonly axisPriority: readonly VolumetricFaceId[]
  readonly alphaThreshold: number
  readonly preserveTranslucent: boolean
  readonly autoReconstructOn2DEdit: boolean
}

export const DEFAULT_VOLUMETRIC_RECONSTRUCTION_CONFIG: VolumetricReconstructionConfig =
  Object.freeze({
    algorithm: 'visual-hull',
    mirrorOmittedFaces: true,
    interiorFill: 'hollow',
    shellThickness: 1,
    colorConflictRule: 'nearest-surface',
    axisPriority: VOLUMETRIC_FACE_IDS,
    alphaThreshold: 1,
    preserveTranslucent: true,
    autoReconstructOn2DEdit: false,
  })

export type VolumetricVoxelOrigin = 'reconstructed' | 'manual' | 'filled'

export interface UniformVoxelData {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
  readonly origin: VolumetricVoxelOrigin
}

/**
 * 16x16x16 sparse voxel chunk.
 * Non-uniform chunks store explicit [R, G, B, A] straight-alpha bytes (16384 bytes)
 * and per-voxel origin codes (4096 bytes) indexed by (ly * size * size + lz * size + lx).
 */
export interface VoxelChunk {
  readonly cx: number
  readonly cy: number
  readonly cz: number
  readonly size: number
  readonly uniformVoxel: UniformVoxelData | null
  readonly rgbaBytes: PixelBytes | null
  readonly originBytes: PixelBytes | null
  readonly nonEmptyCount: number
}

export interface VolumetricVoxelModel {
  readonly modelRevision: number
  readonly voxelScale: number
  readonly chunkSize: number
  readonly dimensions: VolumetricDimensions
  readonly chunks: Readonly<Record<string, VoxelChunk>>
  readonly sourceFaceDigestAtReconstruction: string
  readonly editedVoxelCount: number
  readonly reconstructedAt: string
}

export type VolumetricSyncStatus =
  | 'clean-empty'
  | 'in-sync'
  | '2d-ahead'
  | '3d-ahead'
  | 'diverged'

export interface VolumetricSyncState {
  readonly status: VolumetricSyncStatus
  readonly sourceDigest: string
  readonly reconstructedFromDigest: string | null
  readonly hasManual3DEdits: boolean
  readonly last2DEditAt: string | null
  readonly last3DEditAt: string | null
}

export interface VolumetricProjectData {
  readonly version: typeof VOLUMETRIC_FORMAT_VERSION
  readonly dimensions: VolumetricDimensions
  readonly faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>
  readonly reconstruction: VolumetricReconstructionConfig
  readonly voxelModel: VolumetricVoxelModel | null
  readonly sync: VolumetricSyncState
}

export interface VolumetricValidationIssue {
  readonly code: string
  readonly path: string
  readonly message: string
}

export function getVolumetricFaceResolution(
  dimensions: VolumetricDimensions,
  faceId: VolumetricFaceId,
): VolumetricFaceResolution {
  switch (faceId) {
    case 'front':
    case 'back':
      return { width: dimensions.width, height: dimensions.height }
    case 'right':
    case 'left':
      return { width: dimensions.depth, height: dimensions.height }
    case 'top':
    case 'bottom':
      return { width: dimensions.width, height: dimensions.depth }
  }
}

export function formatVoxelChunkKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`
}

export function originToCode(origin: VolumetricVoxelOrigin): number {
  switch (origin) {
    case 'reconstructed':
      return VOLUMETRIC_ORIGIN_RECONSTRUCTED
    case 'manual':
      return VOLUMETRIC_ORIGIN_MANUAL
    case 'filled':
      return VOLUMETRIC_ORIGIN_FILLED
  }
}

export function codeToOrigin(code: number): VolumetricVoxelOrigin | null {
  switch (code) {
    case VOLUMETRIC_ORIGIN_RECONSTRUCTED:
      return 'reconstructed'
    case VOLUMETRIC_ORIGIN_MANUAL:
      return 'manual'
    case VOLUMETRIC_ORIGIN_FILLED:
      return 'filled'
    default:
      return null
  }
}

export function createUniformVoxelChunk(
  cx: number,
  cy: number,
  cz: number,
  voxel: UniformVoxelData,
  size: number = VOXEL_CHUNK_SIZE,
): VoxelChunk {
  const count = voxel.a > 0 ? size * size * size : 0
  return {
    cx,
    cy,
    cz,
    size,
    uniformVoxel: {
      r: voxel.r & 0xff,
      g: voxel.g & 0xff,
      b: voxel.b & 0xff,
      a: voxel.a & 0xff,
      origin: voxel.origin,
    },
    rgbaBytes: null,
    originBytes: null,
    nonEmptyCount: count,
  }
}

export function createVoxelChunkFromArrays(
  cx: number,
  cy: number,
  cz: number,
  rgba: Uint8Array | Uint8ClampedArray,
  origins: Uint8Array,
  size: number = VOXEL_CHUNK_SIZE,
): VoxelChunk {
  const voxelCount = size * size * size
  if (rgba.length !== voxelCount * 4) {
    throw new Error(`Expected ${voxelCount * 4} RGBA bytes for chunk, received ${rgba.length}`)
  }
  if (origins.length !== voxelCount) {
    throw new Error(`Expected ${voxelCount} origin bytes for chunk, received ${origins.length}`)
  }
  let nonEmptyCount = 0
  let uniformCandidate: UniformVoxelData | null = null
  let isUniform = true

  for (let i = 0; i < voxelCount; i += 1) {
    const off = i * 4
    const r = rgba[off] ?? 0
    const g = rgba[off + 1] ?? 0
    const b = rgba[off + 2] ?? 0
    const a = rgba[off + 3] ?? 0
    const originCode = origins[i] ?? VOLUMETRIC_ORIGIN_EMPTY
    const hasVoxel = a > 0 && originCode !== VOLUMETRIC_ORIGIN_EMPTY
    if (hasVoxel) {
      nonEmptyCount += 1
    }
    if (i === 0) {
      const origin = codeToOrigin(originCode)
      if (hasVoxel && origin !== null) {
        uniformCandidate = { r, g, b, a, origin }
      } else {
        isUniform = false
      }
    } else if (isUniform && uniformCandidate !== null) {
      if (
        r !== uniformCandidate.r ||
        g !== uniformCandidate.g ||
        b !== uniformCandidate.b ||
        a !== uniformCandidate.a ||
        originCode !== originToCode(uniformCandidate.origin)
      ) {
        isUniform = false
      }
    }
  }

  if (isUniform && uniformCandidate !== null && nonEmptyCount === voxelCount) {
    return createUniformVoxelChunk(cx, cy, cz, uniformCandidate, size)
  }

  return {
    cx,
    cy,
    cz,
    size,
    uniformVoxel: null,
    rgbaBytes: createImmutablePixelBytes(rgba, true),
    originBytes: createImmutablePixelBytes(origins, false),
    nonEmptyCount,
  }
}

export function cloneVoxelChunk(chunk: VoxelChunk): VoxelChunk {
  if (chunk.uniformVoxel !== null) {
    return {
      ...chunk,
      uniformVoxel: { ...chunk.uniformVoxel },
      rgbaBytes: null,
      originBytes: null,
    }
  }
  return {
    ...chunk,
    uniformVoxel: null,
    rgbaBytes: chunk.rgbaBytes
      ? createImmutablePixelBytes(chunk.rgbaBytes.toUint8Array(), true)
      : null,
    originBytes: chunk.originBytes
      ? createImmutablePixelBytes(chunk.originBytes.toUint8Array(), false)
      : null,
  }
}

function vIssue(code: string, path: string, message: string): VolumetricValidationIssue {
  return { code, path, message }
}

function isValidAxisDim(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= MIN_VOLUMETRIC_SIZE &&
    value <= MAX_VOLUMETRIC_SIZE
  )
}

function isValidByte(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 255
}

export function validateVolumetricProjectData(
  doc: ProjectDocument,
): VolumetricValidationIssue[] {
  const vol = doc.volumetric
  if (vol === undefined) return []
  const issues: VolumetricValidationIssue[] = []

  if (vol.version !== VOLUMETRIC_FORMAT_VERSION) {
    issues.push(
      vIssue(
        'VOLUMETRIC_VERSION',
        'volumetric.version',
        `Unsupported volumetric version: ${String(vol.version)}`,
      ),
    )
  }

  const dims = vol.dimensions
  if (
    !dims ||
    !isValidAxisDim(dims.width) ||
    !isValidAxisDim(dims.height) ||
    !isValidAxisDim(dims.depth)
  ) {
    issues.push(
      vIssue(
        'VOLUMETRIC_DIMENSIONS',
        'volumetric.dimensions',
        `Volumetric width/height/depth must be integers in ${MIN_VOLUMETRIC_SIZE}..${MAX_VOLUMETRIC_SIZE}`,
      ),
    )
    return issues
  }

  // Validate all 6 orthographic faces
  if (!vol.faces || typeof vol.faces !== 'object') {
    issues.push(vIssue('VOLUMETRIC_FACES', 'volumetric.faces', 'Volumetric faces map is required'))
  } else {
    for (const faceId of VOLUMETRIC_FACE_IDS) {
      const face = vol.faces[faceId]
      const facePath = `volumetric.faces.${faceId}`
      if (!face) {
        issues.push(vIssue('VOLUMETRIC_FACE_MISSING', facePath, `Missing volumetric face ${faceId}`))
        continue
      }
      if (face.faceId !== faceId) {
        issues.push(
          vIssue('VOLUMETRIC_FACE_ID', `${facePath}.faceId`, 'Face key must match face.faceId'),
        )
      }
      if (typeof face.visible !== 'boolean' || typeof face.locked !== 'boolean') {
        issues.push(vIssue('VOLUMETRIC_FACE_FLAGS', facePath, 'Face visible/locked must be booleans'))
      }
      if (typeof face.mirrorOpposite !== 'boolean') {
        issues.push(
          vIssue(
            'VOLUMETRIC_FACE_MIRROR',
            `${facePath}.mirrorOpposite`,
            'mirrorOpposite must be boolean',
          ),
        )
      }
      if (
        face.mirrorAxis !== 'none' &&
        face.mirrorAxis !== 'horizontal' &&
        face.mirrorAxis !== 'vertical'
      ) {
        issues.push(
          vIssue('VOLUMETRIC_FACE_MIRROR_AXIS', `${facePath}.mirrorAxis`, 'Invalid mirrorAxis'),
        )
      }
      if (!Number.isFinite(face.opacity) || face.opacity < 0 || face.opacity > 100) {
        issues.push(
          vIssue('VOLUMETRIC_FACE_OPACITY', `${facePath}.opacity`, 'Face opacity must be 0..100'),
        )
      }
      if (!Number.isInteger(face.revision) || face.revision < 0) {
        issues.push(
          vIssue(
            'VOLUMETRIC_FACE_REVISION',
            `${facePath}.revision`,
            'Face revision must be a non-negative integer',
          ),
        )
      }
      if (typeof face.contentHash !== 'string' || face.contentHash.length === 0) {
        issues.push(
          vIssue(
            'VOLUMETRIC_FACE_HASH',
            `${facePath}.contentHash`,
            'Face contentHash must not be empty',
          ),
        )
      }

      const expected = getVolumetricFaceResolution(dims, faceId)
      const buf = face.buffer
      if (!buf) {
        issues.push(vIssue('VOLUMETRIC_FACE_BUFFER', `${facePath}.buffer`, 'Face buffer missing'))
        continue
      }
      if (buf.kind !== doc.colorMode) {
        issues.push(
          vIssue(
            'VOLUMETRIC_FACE_BUFFER_KIND',
            `${facePath}.buffer.kind`,
            `Face buffer kind (${buf.kind}) must match document colorMode (${doc.colorMode})`,
          ),
        )
      }
      if (buf.width !== expected.width || buf.height !== expected.height) {
        issues.push(
          vIssue(
            'VOLUMETRIC_FACE_BUFFER_SIZE',
            `${facePath}.buffer`,
            `Face ${faceId} buffer must be ${expected.width}x${expected.height}, got ${buf.width}x${buf.height}`,
          ),
        )
      }
      const expectedBytes =
        buf.kind === 'indexed8' ? expected.width * expected.height : expected.width * expected.height * 4
      if (buf.data.length !== expectedBytes) {
        issues.push(
          vIssue(
            'VOLUMETRIC_FACE_BUFFER_BYTES',
            `${facePath}.buffer.data`,
            `Face ${faceId} byte length must be ${expectedBytes}`,
          ),
        )
      }
      if (buf.kind === 'indexed8') {
        if (buf.paletteId !== doc.palette.id) {
          issues.push(
            vIssue(
              'VOLUMETRIC_FACE_PALETTE',
              `${facePath}.buffer.paletteId`,
              'Indexed8 face buffer paletteId must match document palette.id',
            ),
          )
        }
        if (doc.palette.colors.length <= MAX_PALETTE_COLORS) {
          for (let i = 0; i < buf.data.length; i += 1) {
            if (buf.data.byteAt(i) >= doc.palette.colors.length) {
              issues.push(
                vIssue(
                  'VOLUMETRIC_FACE_PALETTE_INDEX',
                  `${facePath}.buffer.data`,
                  'Indexed8 face buffer contains an out-of-range palette index',
                ),
              )
              break
            }
          }
        }
      }
    }
  }

  // Validate reconstruction config
  const rec = vol.reconstruction
  if (!rec) {
    issues.push(
      vIssue(
        'VOLUMETRIC_RECONSTRUCTION',
        'volumetric.reconstruction',
        'Reconstruction config is required',
      ),
    )
  } else {
    if (rec.algorithm !== 'visual-hull' && rec.algorithm !== 'carve-and-fill') {
      issues.push(
        vIssue(
          'VOLUMETRIC_ALGORITHM',
          'volumetric.reconstruction.algorithm',
          'Unsupported reconstruction algorithm',
        ),
      )
    }
    if (
      rec.interiorFill !== 'hollow' &&
      rec.interiorFill !== 'solid' &&
      rec.interiorFill !== 'shell'
    ) {
      issues.push(
        vIssue(
          'VOLUMETRIC_INTERIOR_FILL',
          'volumetric.reconstruction.interiorFill',
          'Invalid interiorFill mode',
        ),
      )
    }
    if (!Number.isInteger(rec.shellThickness) || rec.shellThickness < 1) {
      issues.push(
        vIssue(
          'VOLUMETRIC_SHELL_THICKNESS',
          'volumetric.reconstruction.shellThickness',
          'shellThickness must be an integer >= 1',
        ),
      )
    }
    if (
      rec.colorConflictRule !== 'nearest-surface' &&
      rec.colorConflictRule !== 'average-visible' &&
      rec.colorConflictRule !== 'priority-axis' &&
      rec.colorConflictRule !== 'front-priority'
    ) {
      issues.push(
        vIssue(
          'VOLUMETRIC_CONFLICT_RULE',
          'volumetric.reconstruction.colorConflictRule',
          'Invalid colorConflictRule',
        ),
      )
    }
    if (!Array.isArray(rec.axisPriority) || rec.axisPriority.length !== VOLUMETRIC_FACE_IDS.length) {
      issues.push(
        vIssue(
          'VOLUMETRIC_AXIS_PRIORITY',
          'volumetric.reconstruction.axisPriority',
          'axisPriority must contain all 6 faces',
        ),
      )
    } else {
      const seen = new Set<VolumetricFaceId>()
      for (const faceId of rec.axisPriority) {
        if (!VOLUMETRIC_FACE_IDS.includes(faceId) || seen.has(faceId)) {
          issues.push(
            vIssue(
              'VOLUMETRIC_AXIS_PRIORITY',
              'volumetric.reconstruction.axisPriority',
              'axisPriority must list each of the 6 faces once',
            ),
          )
          break
        }
        seen.add(faceId)
      }
    }
    if (!Number.isInteger(rec.alphaThreshold) || rec.alphaThreshold < 1 || rec.alphaThreshold > 255) {
      issues.push(
        vIssue(
          'VOLUMETRIC_ALPHA_THRESHOLD',
          'volumetric.reconstruction.alphaThreshold',
          'alphaThreshold must be an integer in 1..255',
        ),
      )
    }
  }

  // Validate optional voxelModel
  if (vol.voxelModel !== null) {
    const vm = vol.voxelModel
    const vmPath = 'volumetric.voxelModel'
    if (!Number.isInteger(vm.modelRevision) || vm.modelRevision < 0) {
      issues.push(vIssue('VOLUMETRIC_MODEL_REV', `${vmPath}.modelRevision`, 'Invalid modelRevision'))
    }
    if (!Number.isFinite(vm.voxelScale) || vm.voxelScale <= 0) {
      issues.push(vIssue('VOLUMETRIC_MODEL_SCALE', `${vmPath}.voxelScale`, 'voxelScale must be > 0'))
    }
    if (vm.chunkSize !== VOXEL_CHUNK_SIZE) {
      issues.push(
        vIssue(
          'VOLUMETRIC_CHUNK_SIZE',
          `${vmPath}.chunkSize`,
          `chunkSize must be ${VOXEL_CHUNK_SIZE}`,
        ),
      )
    }
    if (
      vm.dimensions.width !== dims.width ||
      vm.dimensions.height !== dims.height ||
      vm.dimensions.depth !== dims.depth
    ) {
      issues.push(
        vIssue(
          'VOLUMETRIC_MODEL_DIMS',
          `${vmPath}.dimensions`,
          'voxelModel dimensions must match volumetric dimensions',
        ),
      )
    }
    if (!Number.isInteger(vm.editedVoxelCount) || vm.editedVoxelCount < 0) {
      issues.push(
        vIssue(
          'VOLUMETRIC_EDITED_COUNT',
          `${vmPath}.editedVoxelCount`,
          'editedVoxelCount must be a non-negative integer',
        ),
      )
    }

    const maxCx = Math.ceil(dims.width / vm.chunkSize)
    const maxCy = Math.ceil(dims.height / vm.chunkSize)
    const maxCz = Math.ceil(dims.depth / vm.chunkSize)
    const chunkVoxelCap = vm.chunkSize * vm.chunkSize * vm.chunkSize

    for (const [key, chunk] of Object.entries(vm.chunks)) {
      const cPath = `${vmPath}.chunks[${key}]`
      const expectedKey = formatVoxelChunkKey(chunk.cx, chunk.cy, chunk.cz)
      if (key !== expectedKey) {
        issues.push(vIssue('VOLUMETRIC_CHUNK_KEY', cPath, `Chunk key must equal ${expectedKey}`))
      }
      if (
        !Number.isInteger(chunk.cx) ||
        !Number.isInteger(chunk.cy) ||
        !Number.isInteger(chunk.cz) ||
        chunk.cx < 0 ||
        chunk.cy < 0 ||
        chunk.cz < 0 ||
        chunk.cx >= maxCx ||
        chunk.cy >= maxCy ||
        chunk.cz >= maxCz
      ) {
        issues.push(vIssue('VOLUMETRIC_CHUNK_COORDS', cPath, 'Chunk coordinates are out of bounds'))
      }
      if (chunk.size !== vm.chunkSize) {
        issues.push(vIssue('VOLUMETRIC_CHUNK_DIM', `${cPath}.size`, 'Chunk size mismatch'))
      }
      if (
        !Number.isInteger(chunk.nonEmptyCount) ||
        chunk.nonEmptyCount < 0 ||
        chunk.nonEmptyCount > chunkVoxelCap
      ) {
        issues.push(
          vIssue('VOLUMETRIC_CHUNK_COUNT', `${cPath}.nonEmptyCount`, 'Invalid nonEmptyCount'),
        )
      }
      if (chunk.uniformVoxel !== null) {
        const uv = chunk.uniformVoxel
        if (
          !isValidByte(uv.r) ||
          !isValidByte(uv.g) ||
          !isValidByte(uv.b) ||
          !isValidByte(uv.a) ||
          (uv.origin !== 'reconstructed' && uv.origin !== 'manual' && uv.origin !== 'filled')
        ) {
          issues.push(vIssue('VOLUMETRIC_CHUNK_UNIFORM', cPath, 'Invalid uniformVoxel payload'))
        }
        if (chunk.rgbaBytes !== null || chunk.originBytes !== null) {
          issues.push(
            vIssue(
              'VOLUMETRIC_CHUNK_SHAPE',
              cPath,
              'Uniform chunk must have null rgbaBytes and originBytes',
            ),
          )
        }
      } else {
        if (
          chunk.rgbaBytes === null ||
          chunk.originBytes === null ||
          chunk.rgbaBytes.length !== chunkVoxelCap * 4 ||
          chunk.originBytes.length !== chunkVoxelCap
        ) {
          issues.push(
            vIssue('VOLUMETRIC_CHUNK_BYTES', cPath, 'Non-uniform chunk byte lengths are invalid'),
          )
        } else {
          for (let i = 0; i < chunk.originBytes.length; i += 1) {
            if (chunk.originBytes.byteAt(i) > VOLUMETRIC_ORIGIN_FILLED) {
              issues.push(
                vIssue(
                  'VOLUMETRIC_CHUNK_ORIGIN',
                  `${cPath}.originBytes`,
                  'Chunk contains invalid voxel origin code',
                ),
              )
              break
            }
          }
        }
      }
    }
  }

  // Validate sync state
  const sync = vol.sync
  if (!sync) {
    issues.push(vIssue('VOLUMETRIC_SYNC', 'volumetric.sync', 'Sync state is required'))
  } else {
    if (
      sync.status !== 'clean-empty' &&
      sync.status !== 'in-sync' &&
      sync.status !== '2d-ahead' &&
      sync.status !== '3d-ahead' &&
      sync.status !== 'diverged'
    ) {
      issues.push(vIssue('VOLUMETRIC_SYNC_STATUS', 'volumetric.sync.status', 'Invalid sync status'))
    }
    if (typeof sync.sourceDigest !== 'string' || sync.sourceDigest.length === 0) {
      issues.push(
        vIssue(
          'VOLUMETRIC_SYNC_DIGEST',
          'volumetric.sync.sourceDigest',
          'sourceDigest must not be empty',
        ),
      )
    }
    if (typeof sync.hasManual3DEdits !== 'boolean') {
      issues.push(
        vIssue(
          'VOLUMETRIC_SYNC_MANUAL',
          'volumetric.sync.hasManual3DEdits',
          'hasManual3DEdits must be boolean',
        ),
      )
    }
  }

  return issues
}
