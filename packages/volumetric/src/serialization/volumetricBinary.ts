import {
  VOLUMETRIC_FACE_IDS,
  VOLUMETRIC_FORMAT_VERSION,
  VOLUMETRIC_ORIGIN_EMPTY,
  codeToOrigin,
  createPixelBufferFromBytes,
  createUniformVoxelChunk,
  createVoxelChunkFromArrays,
  formatVoxelChunkKey,
  originToCode,
  type Id,
  type PixelBuffer,
  type PixelColorMode,
  type VolumetricColorConflictRule,
  type VolumetricFaceId,
  type VolumetricFaceMirrorAxis,
  type VolumetricFaceState,
  type VolumetricInteriorFillMode,
  type VolumetricProjectData,
  type VolumetricReconstructionAlgorithm,
  type VolumetricReconstructionConfig,
  type VolumetricSyncState,
  type VolumetricSyncStatus,
  type VolumetricVoxelModel,
  type VoxelChunk,
} from '@pxlb/document'

const BINARY_MAGIC = [0x50, 0x58, 0x56, 0x4c] as const // 'PXVL'
const BINARY_HEADER_VERSION = 1

const ALGORITHM_TO_BYTE: Record<VolumetricReconstructionAlgorithm, number> = {
  'visual-hull': 0,
  'carve-and-fill': 1,
}
const BYTE_TO_ALGORITHM: readonly VolumetricReconstructionAlgorithm[] = [
  'visual-hull',
  'carve-and-fill',
]

const FILL_TO_BYTE: Record<VolumetricInteriorFillMode, number> = {
  hollow: 0,
  solid: 1,
  shell: 2,
}
const BYTE_TO_FILL: readonly VolumetricInteriorFillMode[] = ['hollow', 'solid', 'shell']

const CONFLICT_TO_BYTE: Record<VolumetricColorConflictRule, number> = {
  'nearest-surface': 0,
  'average-visible': 1,
  'priority-axis': 2,
  'front-priority': 3,
}
const BYTE_TO_CONFLICT: readonly VolumetricColorConflictRule[] = [
  'nearest-surface',
  'average-visible',
  'priority-axis',
  'front-priority',
]

const MIRROR_TO_BYTE: Record<VolumetricFaceMirrorAxis, number> = {
  none: 0,
  horizontal: 1,
  vertical: 2,
}
const BYTE_TO_MIRROR: readonly VolumetricFaceMirrorAxis[] = ['none', 'horizontal', 'vertical']

const SYNC_TO_BYTE: Record<VolumetricSyncStatus, number> = {
  'clean-empty': 0,
  'in-sync': 1,
  '2d-ahead': 2,
  '3d-ahead': 3,
  diverged: 4,
}
const BYTE_TO_SYNC: readonly VolumetricSyncStatus[] = [
  'clean-empty',
  'in-sync',
  '2d-ahead',
  '3d-ahead',
  'diverged',
]

const FACE_TO_INDEX: Record<VolumetricFaceId, number> = {
  front: 0,
  back: 1,
  right: 2,
  left: 3,
  top: 4,
  bottom: 5,
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

class GrowableLittleEndianWriter {
  private buf: Uint8Array
  private view: DataView
  private pos = 0

  constructor(initialCapacity = 1024) {
    this.buf = new Uint8Array(initialCapacity)
    this.view = new DataView(this.buf.buffer)
  }

  private ensure(needed: number): void {
    if (this.pos + needed <= this.buf.length) return
    let nextCap = this.buf.length * 2
    while (nextCap < this.pos + needed) nextCap *= 2
    const next = new Uint8Array(nextCap)
    next.set(this.buf.subarray(0, this.pos))
    this.buf = next
    this.view = new DataView(this.buf.buffer)
  }

  writeU8(v: number): void {
    this.ensure(1)
    this.buf[this.pos++] = v & 0xff
  }

  writeU16(v: number): void {
    this.ensure(2)
    this.view.setUint16(this.pos, v & 0xffff, true)
    this.pos += 2
  }

  writeU32(v: number): void {
    this.ensure(4)
    this.view.setUint32(this.pos, v >>> 0, true)
    this.pos += 4
  }

  writeI32(v: number): void {
    this.ensure(4)
    this.view.setInt32(this.pos, v | 0, true)
    this.pos += 4
  }

  writeF32(v: number): void {
    this.ensure(4)
    this.view.setFloat32(this.pos, v, true)
    this.pos += 4
  }

  writeF64(v: number): void {
    this.ensure(8)
    this.view.setFloat64(this.pos, v, true)
    this.pos += 8
  }

  writeBytes(bytes: Uint8Array): void {
    this.ensure(bytes.length)
    this.buf.set(bytes, this.pos)
    this.pos += bytes.length
  }

  writeUtf8(str: string): void {
    const encoded = textEncoder.encode(str)
    this.writeU32(encoded.length)
    this.writeBytes(encoded)
  }

  writeNullableUtf8(str: string | null): void {
    if (str === null) {
      this.writeU8(0)
    } else {
      this.writeU8(1)
      this.writeUtf8(str)
    }
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.pos)
  }
}

class LittleEndianReader {
  private readonly view: DataView
  private pos = 0

  constructor(private readonly buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  }

  get remaining(): number {
    return this.buf.length - this.pos
  }

  private require(n: number): void {
    if (this.remaining < n) {
      throw new Error(`Unexpected end of binary stream (needed ${n}, remaining ${this.remaining})`)
    }
  }

  readU8(): number {
    this.require(1)
    return this.buf[this.pos++]!
  }

  readU16(): number {
    this.require(2)
    const v = this.view.getUint16(this.pos, true)
    this.pos += 2
    return v
  }

  readU32(): number {
    this.require(4)
    const v = this.view.getUint32(this.pos, true)
    this.pos += 4
    return v
  }

  readI32(): number {
    this.require(4)
    const v = this.view.getInt32(this.pos, true)
    this.pos += 4
    return v
  }

  readF32(): number {
    this.require(4)
    const v = this.view.getFloat32(this.pos, true)
    this.pos += 4
    return v
  }

  readF64(): number {
    this.require(8)
    const v = this.view.getFloat64(this.pos, true)
    this.pos += 8
    return v
  }

  readBytes(len: number): Uint8Array {
    this.require(len)
    const slice = this.buf.subarray(this.pos, this.pos + len)
    this.pos += len
    return slice
  }

  readUtf8(): string {
    const len = this.readU32()
    return textDecoder.decode(this.readBytes(len))
  }

  readNullableUtf8(): string | null {
    const present = this.readU8()
    return present === 1 ? this.readUtf8() : null
  }
}

/**
 * Encodes VolumetricProjectData into a self-contained, little-endian binary payload
 * starting with magic 'PXVL' (suitable as the inner payload of a `.px` PXVL chunk).
 */
export function encodeVolumetricBinary(volumetric: VolumetricProjectData): Uint8Array {
  const w = new GrowableLittleEndianWriter(2048)

  // Magic & header
  for (const byte of BINARY_MAGIC) w.writeU8(byte)
  w.writeU16(BINARY_HEADER_VERSION)
  w.writeU16(volumetric.version)

  const sampleMode: PixelColorMode = volumetric.faces.front.buffer.kind
  w.writeU8(sampleMode === 'indexed8' ? 1 : 0)
  w.writeU16(volumetric.dimensions.width)
  w.writeU16(volumetric.dimensions.height)
  w.writeU16(volumetric.dimensions.depth)

  // 6 orthographic faces in canonical order
  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const face = volumetric.faces[faceId]
    const flags =
      (face.visible ? 1 : 0) |
      (face.locked ? 2 : 0) |
      (face.mirrorOpposite ? 4 : 0)
    w.writeU8(flags)
    w.writeU8(MIRROR_TO_BYTE[face.mirrorAxis])
    w.writeF32(face.opacity)
    w.writeU32(face.revision)
    w.writeUtf8(face.contentHash)
    w.writeU16(face.buffer.width)
    w.writeU16(face.buffer.height)
    if (face.buffer.kind === 'indexed8') {
      w.writeUtf8(face.buffer.paletteId)
    } else {
      w.writeUtf8('')
    }
    const raw = face.buffer.data.toUint8Array()
    w.writeU32(raw.length)
    w.writeBytes(raw)
  }

  // Reconstruction config
  const rec = volumetric.reconstruction
  w.writeU8(ALGORITHM_TO_BYTE[rec.algorithm])
  const recFlags =
    (rec.mirrorOmittedFaces ? 1 : 0) |
    (rec.preserveTranslucent ? 2 : 0) |
    (rec.autoReconstructOn2DEdit ? 4 : 0)
  w.writeU8(recFlags)
  w.writeU8(FILL_TO_BYTE[rec.interiorFill])
  w.writeU16(rec.shellThickness)
  w.writeU8(CONFLICT_TO_BYTE[rec.colorConflictRule])
  w.writeU8(rec.alphaThreshold)
  for (let i = 0; i < 6; i += 1) {
    w.writeU8(FACE_TO_INDEX[rec.axisPriority[i]!]!)
  }

  // Sync state
  const sync = volumetric.sync
  w.writeU8(SYNC_TO_BYTE[sync.status])
  w.writeU8(sync.hasManual3DEdits ? 1 : 0)
  w.writeUtf8(sync.sourceDigest)
  w.writeNullableUtf8(sync.reconstructedFromDigest)
  w.writeNullableUtf8(sync.last2DEditAt)
  w.writeNullableUtf8(sync.last3DEditAt)

  // Optional voxelModel
  if (volumetric.voxelModel === null) {
    w.writeU8(0)
  } else {
    const vm = volumetric.voxelModel
    w.writeU8(1)
    w.writeU32(vm.modelRevision)
    w.writeF64(vm.voxelScale)
    w.writeU16(vm.chunkSize)
    w.writeU32(vm.editedVoxelCount)
    w.writeUtf8(vm.sourceFaceDigestAtReconstruction)
    w.writeUtf8(vm.reconstructedAt)

    const chunkEntries = Object.values(vm.chunks)
    w.writeU32(chunkEntries.length)
    for (const chunk of chunkEntries) {
      w.writeI32(chunk.cx)
      w.writeI32(chunk.cy)
      w.writeI32(chunk.cz)
      w.writeU16(chunk.size)

      if (chunk.uniformVoxel !== null) {
        w.writeU8(0) // uniform encoding
        w.writeU8(chunk.uniformVoxel.r)
        w.writeU8(chunk.uniformVoxel.g)
        w.writeU8(chunk.uniformVoxel.b)
        w.writeU8(chunk.uniformVoxel.a)
        w.writeU8(originToCode(chunk.uniformVoxel.origin))
      } else {
        const voxelCount = chunk.size * chunk.size * chunk.size
        const rgba = chunk.rgbaBytes!.toUint8Array()
        const origins = chunk.originBytes!.toUint8Array()
        // Use sparse encoding when non-empty voxel count fits well below raw size
        if (chunk.nonEmptyCount <= Math.floor(voxelCount / 2)) {
          w.writeU8(1) // sparse encoding: count (u16) + entries (idx u16, r,g,b,a,origin)
          w.writeU16(chunk.nonEmptyCount)
          let written = 0
          for (let idx = 0; idx < voxelCount; idx += 1) {
            const originCode = origins[idx] ?? VOLUMETRIC_ORIGIN_EMPTY
            const off = idx * 4
            const a = rgba[off + 3] ?? 0
            if (a > 0 && originCode !== VOLUMETRIC_ORIGIN_EMPTY) {
              w.writeU16(idx)
              w.writeU8(rgba[off] ?? 0)
              w.writeU8(rgba[off + 1] ?? 0)
              w.writeU8(rgba[off + 2] ?? 0)
              w.writeU8(a)
              w.writeU8(originCode)
              written += 1
            }
          }
          if (written !== chunk.nonEmptyCount) {
            throw new Error(`Chunk nonEmptyCount mismatch (${written} !== ${chunk.nonEmptyCount})`)
          }
        } else {
          w.writeU8(2) // dense encoding: raw rgba + raw origins
          w.writeBytes(rgba)
          w.writeBytes(origins)
        }
      }
    }
  }

  return w.toUint8Array()
}

export function decodeVolumetricBinary(
  bytes: Uint8Array,
  options: {
    readonly colorMode?: PixelColorMode
    readonly paletteId?: Id
  } = {},
): VolumetricProjectData | null {
  try {
    const r = new LittleEndianReader(bytes)
    for (const expected of BINARY_MAGIC) {
      if (r.readU8() !== expected) return null
    }
    const headerVersion = r.readU16()
    if (headerVersion !== BINARY_HEADER_VERSION) return null
    const formatVersion = r.readU16()
    if (formatVersion !== VOLUMETRIC_FORMAT_VERSION) return null

    const encodedModeByte = r.readU8()
    const colorMode: PixelColorMode =
      options.colorMode ?? (encodedModeByte === 1 ? 'indexed8' : 'rgba8')
    const width = r.readU16()
    const height = r.readU16()
    const depth = r.readU16()

    const faces = {} as Record<VolumetricFaceId, VolumetricFaceState>
    for (const faceId of VOLUMETRIC_FACE_IDS) {
      const flags = r.readU8()
      const mirrorByte = r.readU8()
      const mirrorAxis = BYTE_TO_MIRROR[mirrorByte]
      if (!mirrorAxis) return null
      const opacity = r.readF32()
      const revision = r.readU32()
      const contentHash = r.readUtf8()
      const fw = r.readU16()
      const fh = r.readU16()
      const storedPaletteId = r.readUtf8()
      const byteLen = r.readU32()
      const pixelBytes = r.readBytes(byteLen)

      let buffer: PixelBuffer
      if (colorMode === 'indexed8') {
        const pid = options.paletteId ?? storedPaletteId
        buffer = createPixelBufferFromBytes('indexed8', fw, fh, pid, pixelBytes)
      } else {
        buffer = createPixelBufferFromBytes('rgba8', fw, fh, pixelBytes)
      }

      faces[faceId] = {
        faceId,
        visible: (flags & 1) !== 0,
        locked: (flags & 2) !== 0,
        mirrorOpposite: (flags & 4) !== 0,
        mirrorAxis,
        opacity,
        revision,
        contentHash,
        buffer,
      }
    }

    const algorithm = BYTE_TO_ALGORITHM[r.readU8()]
    if (!algorithm) return null
    const recFlags = r.readU8()
    const interiorFill = BYTE_TO_FILL[r.readU8()]
    if (!interiorFill) return null
    const shellThickness = r.readU16()
    const colorConflictRule = BYTE_TO_CONFLICT[r.readU8()]
    if (!colorConflictRule) return null
    const alphaThreshold = r.readU8()
    const axisPriority: VolumetricFaceId[] = []
    for (let i = 0; i < 6; i += 1) {
      const faceId = VOLUMETRIC_FACE_IDS[r.readU8()]
      if (!faceId) return null
      axisPriority.push(faceId)
    }
    const reconstruction: VolumetricReconstructionConfig = {
      algorithm,
      mirrorOmittedFaces: (recFlags & 1) !== 0,
      interiorFill,
      shellThickness,
      colorConflictRule,
      axisPriority,
      alphaThreshold,
      preserveTranslucent: (recFlags & 2) !== 0,
      autoReconstructOn2DEdit: (recFlags & 4) !== 0,
    }

    const status = BYTE_TO_SYNC[r.readU8()]
    if (!status) return null
    const hasManual3DEdits = r.readU8() !== 0
    const sourceDigest = r.readUtf8()
    const reconstructedFromDigest = r.readNullableUtf8()
    const last2DEditAt = r.readNullableUtf8()
    const last3DEditAt = r.readNullableUtf8()
    const sync: VolumetricSyncState = {
      status,
      hasManual3DEdits,
      sourceDigest,
      reconstructedFromDigest,
      last2DEditAt,
      last3DEditAt,
    }

    const hasModel = r.readU8() !== 0
    let voxelModel: VolumetricVoxelModel | null = null
    if (hasModel) {
      const modelRevision = r.readU32()
      const voxelScale = r.readF64()
      const chunkSize = r.readU16()
      const editedVoxelCount = r.readU32()
      const sourceFaceDigestAtReconstruction = r.readUtf8()
      const reconstructedAt = r.readUtf8()
      const chunkCount = r.readU32()
      const chunks: Record<string, VoxelChunk> = {}

      for (let c = 0; c < chunkCount; c += 1) {
        const cx = r.readI32()
        const cy = r.readI32()
        const cz = r.readI32()
        const size = r.readU16()
        const mode = r.readU8()
        const key = formatVoxelChunkKey(cx, cy, cz)
        const cap = size * size * size

        if (mode === 0) {
          const rByte = r.readU8()
          const gByte = r.readU8()
          const bByte = r.readU8()
          const aByte = r.readU8()
          const origin = codeToOrigin(r.readU8())
          if (origin === null) return null
          chunks[key] = createUniformVoxelChunk(
            cx,
            cy,
            cz,
            { r: rByte, g: gByte, b: bByte, a: aByte, origin },
            size,
          )
        } else if (mode === 1) {
          const entryCount = r.readU16()
          const rgba = new Uint8ClampedArray(cap * 4)
          const origins = new Uint8Array(cap)
          for (let e = 0; e < entryCount; e += 1) {
            const idx = r.readU16()
            if (idx >= cap) return null
            const off = idx * 4
            rgba[off] = r.readU8()
            rgba[off + 1] = r.readU8()
            rgba[off + 2] = r.readU8()
            rgba[off + 3] = r.readU8()
            origins[idx] = r.readU8()
          }
          chunks[key] = createVoxelChunkFromArrays(cx, cy, cz, rgba, origins, size)
        } else if (mode === 2) {
          const rgba = r.readBytes(cap * 4)
          const origins = r.readBytes(cap)
          chunks[key] = createVoxelChunkFromArrays(cx, cy, cz, rgba, origins, size)
        } else {
          return null
        }
      }

      voxelModel = {
        modelRevision,
        voxelScale,
        chunkSize,
        dimensions: { width, height, depth },
        chunks,
        sourceFaceDigestAtReconstruction,
        editedVoxelCount,
        reconstructedAt,
      }
    }

    return {
      version: formatVersion,
      dimensions: { width, height, depth },
      faces,
      reconstruction,
      voxelModel,
      sync,
    }
  } catch {
    return null
  }
}
