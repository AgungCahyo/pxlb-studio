import {
  VOLUMETRIC_FACE_IDS,
  VOLUMETRIC_FORMAT_VERSION,
  createPixelBufferFromBytes,
  createUniformVoxelChunk,
  createVoxelChunkFromArrays,
  formatVoxelChunkKey,
  type Id,
  type PixelBuffer,
  type UniformVoxelData,
  type VolumetricDimensions,
  type VolumetricFaceId,
  type VolumetricFaceMirrorAxis,
  type VolumetricFaceState,
  type VolumetricProjectData,
  type VolumetricReconstructionConfig,
  type VolumetricSyncState,
  type VolumetricVoxelModel,
  type VoxelChunk,
} from '@pxlb/document'

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export function bytesToBase64(bytes: Uint8Array): string {
  let out = ''
  const len = bytes.length
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i] ?? 0
    const hasB1 = i + 1 < len
    const hasB2 = i + 2 < len
    const b1 = hasB1 ? bytes[i + 1]! : 0
    const b2 = hasB2 ? bytes[i + 2]! : 0
    const triple = (b0 << 16) | (b1 << 8) | b2
    out += BASE64_ALPHABET[(triple >>> 18) & 0x3f]!
    out += BASE64_ALPHABET[(triple >>> 12) & 0x3f]!
    out += hasB1 ? BASE64_ALPHABET[(triple >>> 6) & 0x3f]! : '='
    out += hasB2 ? BASE64_ALPHABET[triple & 0x3f]! : '='
  }
  return out
}

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(256).fill(-1)
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i
  }
  return table
})()

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '')
  if (clean.length === 0) return new Uint8Array(0)
  if (clean.length % 4 !== 0) {
    throw new Error('Invalid base64 string length')
  }
  let padding = 0
  if (clean.endsWith('==')) padding = 2
  else if (clean.endsWith('=')) padding = 1

  const byteLen = (clean.length / 4) * 3 - padding
  const out = new Uint8Array(byteLen)
  let outIdx = 0
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_LOOKUP[clean.charCodeAt(i)] ?? -1
    const c1 = BASE64_LOOKUP[clean.charCodeAt(i + 1)] ?? -1
    const c2Char = clean.charCodeAt(i + 2)
    const c3Char = clean.charCodeAt(i + 3)
    const c2 = c2Char === 61 ? 0 : (BASE64_LOOKUP[c2Char] ?? -1)
    const c3 = c3Char === 61 ? 0 : (BASE64_LOOKUP[c3Char] ?? -1)
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error('Invalid base64 character')
    }
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3
    if (outIdx < byteLen) out[outIdx++] = (triple >>> 16) & 0xff
    if (outIdx < byteLen) out[outIdx++] = (triple >>> 8) & 0xff
    if (outIdx < byteLen) out[outIdx++] = triple & 0xff
  }
  return out
}

export interface SerializedVolumetricBuffer {
  readonly kind: 'indexed8' | 'rgba8'
  readonly width: number
  readonly height: number
  readonly paletteId?: Id
  readonly dataBase64: string
}

export interface SerializedVolumetricFaceState {
  readonly faceId: VolumetricFaceId
  readonly visible: boolean
  readonly locked: boolean
  readonly mirrorOpposite: boolean
  readonly mirrorAxis: VolumetricFaceMirrorAxis
  readonly opacity: number
  readonly revision: number
  readonly contentHash: string
  readonly buffer: SerializedVolumetricBuffer
}

export interface SerializedVoxelChunk {
  readonly cx: number
  readonly cy: number
  readonly cz: number
  readonly size: number
  readonly uniformVoxel: UniformVoxelData | null
  readonly rgbaBase64: string | null
  readonly originBase64: string | null
  readonly nonEmptyCount: number
}

export interface SerializedVolumetricVoxelModel {
  readonly modelRevision: number
  readonly voxelScale: number
  readonly chunkSize: number
  readonly dimensions: VolumetricDimensions
  readonly chunks: Readonly<Record<string, SerializedVoxelChunk>>
  readonly sourceFaceDigestAtReconstruction: string
  readonly editedVoxelCount: number
  readonly reconstructedAt: string
}

export interface SerializedVolumetricProjectData {
  readonly version: typeof VOLUMETRIC_FORMAT_VERSION
  readonly dimensions: VolumetricDimensions
  readonly faces: Readonly<Record<VolumetricFaceId, SerializedVolumetricFaceState>>
  readonly reconstruction: VolumetricReconstructionConfig
  readonly voxelModel: SerializedVolumetricVoxelModel | null
  readonly sync: VolumetricSyncState
}

function serializeFaceBuffer(buffer: PixelBuffer): SerializedVolumetricBuffer {
  return {
    kind: buffer.kind,
    width: buffer.width,
    height: buffer.height,
    ...(buffer.kind === 'indexed8' ? { paletteId: buffer.paletteId } : {}),
    dataBase64: bytesToBase64(buffer.data.toUint8Array()),
  }
}

export function serializeVolumetricProjectData(
  volumetric: VolumetricProjectData,
): SerializedVolumetricProjectData {
  const faces = {} as Record<VolumetricFaceId, SerializedVolumetricFaceState>
  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const face = volumetric.faces[faceId]
    faces[faceId] = {
      faceId: face.faceId,
      visible: face.visible,
      locked: face.locked,
      mirrorOpposite: face.mirrorOpposite,
      mirrorAxis: face.mirrorAxis,
      opacity: face.opacity,
      revision: face.revision,
      contentHash: face.contentHash,
      buffer: serializeFaceBuffer(face.buffer),
    }
  }

  let serializedModel: SerializedVolumetricVoxelModel | null = null
  if (volumetric.voxelModel !== null) {
    const chunks: Record<string, SerializedVoxelChunk> = {}
    for (const [key, chunk] of Object.entries(volumetric.voxelModel.chunks)) {
      chunks[key] = {
        cx: chunk.cx,
        cy: chunk.cy,
        cz: chunk.cz,
        size: chunk.size,
        uniformVoxel: chunk.uniformVoxel ? { ...chunk.uniformVoxel } : null,
        rgbaBase64: chunk.rgbaBytes ? bytesToBase64(chunk.rgbaBytes.toUint8Array()) : null,
        originBase64: chunk.originBytes ? bytesToBase64(chunk.originBytes.toUint8Array()) : null,
        nonEmptyCount: chunk.nonEmptyCount,
      }
    }
    serializedModel = {
      modelRevision: volumetric.voxelModel.modelRevision,
      voxelScale: volumetric.voxelModel.voxelScale,
      chunkSize: volumetric.voxelModel.chunkSize,
      dimensions: { ...volumetric.voxelModel.dimensions },
      chunks,
      sourceFaceDigestAtReconstruction:
        volumetric.voxelModel.sourceFaceDigestAtReconstruction,
      editedVoxelCount: volumetric.voxelModel.editedVoxelCount,
      reconstructedAt: volumetric.voxelModel.reconstructedAt,
    }
  }

  return {
    version: volumetric.version,
    dimensions: { ...volumetric.dimensions },
    faces,
    reconstruction: {
      ...volumetric.reconstruction,
      axisPriority: [...volumetric.reconstruction.axisPriority],
    },
    voxelModel: serializedModel,
    sync: { ...volumetric.sync },
  }
}

export function deserializeVolumetricProjectData(
  raw: unknown,
  fallbackPaletteId?: Id,
): VolumetricProjectData | null {
  try {
    if (!raw || typeof raw !== 'object') return null
    const parsed = raw as SerializedVolumetricProjectData
    if (parsed.version !== VOLUMETRIC_FORMAT_VERSION) return null
    if (!parsed.dimensions || !parsed.faces || !parsed.reconstruction || !parsed.sync) {
      return null
    }

    const faces = {} as Record<VolumetricFaceId, VolumetricFaceState>
    for (const faceId of VOLUMETRIC_FACE_IDS) {
      const f = parsed.faces[faceId]
      if (!f || !f.buffer || typeof f.buffer.dataBase64 !== 'string') return null
      const bytes = base64ToBytes(f.buffer.dataBase64)
      const buffer: PixelBuffer =
        f.buffer.kind === 'indexed8'
          ? createPixelBufferFromBytes(
              'indexed8',
              f.buffer.width,
              f.buffer.height,
              fallbackPaletteId ?? f.buffer.paletteId ?? '',
              bytes,
            )
          : createPixelBufferFromBytes(
              'rgba8',
              f.buffer.width,
              f.buffer.height,
              bytes,
            )
      faces[faceId] = {
        faceId: f.faceId,
        visible: Boolean(f.visible),
        locked: Boolean(f.locked),
        mirrorOpposite: Boolean(f.mirrorOpposite),
        mirrorAxis: f.mirrorAxis,
        opacity: f.opacity,
        revision: f.revision,
        contentHash: f.contentHash,
        buffer,
      }
    }

    let voxelModel: VolumetricVoxelModel | null = null
    if (parsed.voxelModel !== null && parsed.voxelModel !== undefined) {
      const sm = parsed.voxelModel
      const chunks: Record<string, VoxelChunk> = {}
      for (const [key, sc] of Object.entries(sm.chunks ?? {})) {
        const expectedKey = formatVoxelChunkKey(sc.cx, sc.cy, sc.cz)
        if (key !== expectedKey) return null
        if (sc.uniformVoxel !== null && sc.uniformVoxel !== undefined) {
          chunks[key] = createUniformVoxelChunk(
            sc.cx,
            sc.cy,
            sc.cz,
            sc.uniformVoxel,
            sc.size,
          )
        } else {
          if (typeof sc.rgbaBase64 !== 'string' || typeof sc.originBase64 !== 'string') {
            return null
          }
          chunks[key] = createVoxelChunkFromArrays(
            sc.cx,
            sc.cy,
            sc.cz,
            base64ToBytes(sc.rgbaBase64),
            base64ToBytes(sc.originBase64),
            sc.size,
          )
        }
      }
      voxelModel = {
        modelRevision: sm.modelRevision,
        voxelScale: sm.voxelScale,
        chunkSize: sm.chunkSize,
        dimensions: { ...sm.dimensions },
        chunks,
        sourceFaceDigestAtReconstruction: sm.sourceFaceDigestAtReconstruction,
        editedVoxelCount: sm.editedVoxelCount,
        reconstructedAt: sm.reconstructedAt,
      }
    }

    return {
      version: parsed.version,
      dimensions: { ...parsed.dimensions },
      faces,
      reconstruction: {
        ...parsed.reconstruction,
        axisPriority: [...parsed.reconstruction.axisPriority],
      },
      voxelModel,
      sync: { ...parsed.sync },
    }
  } catch {
    return null
  }
}
