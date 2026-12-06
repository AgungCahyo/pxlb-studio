import {
  VOLUMETRIC_ORIGIN_EMPTY,
  VOXEL_CHUNK_SIZE,
  codeToOrigin,
  createUniformVoxelChunk,
  createVoxelChunkFromArrays,
  formatVoxelChunkKey,
  originToCode,
  type VolumetricDimensions,
  type VolumetricVoxelModel,
  type VolumetricVoxelOrigin,
  type VoxelChunk,
} from '@pxlb/document'
import { assertValidVolumetricDimensions } from '../document/volumetricDocument'

export interface VoxelReadResult {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
  readonly origin: VolumetricVoxelOrigin
}

/**
 * Dense typed-array scratchpad for O(1) voxel reads/writes during reconstruction,
 * morphological passes, flood fill, and meshing. Converts cleanly to/from
 * copy-on-write 16^3 VoxelChunks for persistence and undo/redo history.
 */
export class MutableVoxelVolume {
  readonly width: number
  readonly height: number
  readonly depth: number
  readonly dimensions: VolumetricDimensions
  /** Flat [R, G, B, A] straight-alpha array indexed by (vy * depth * width + vz * width + vx) * 4 */
  readonly rgba: Uint8ClampedArray
  /** Flat origin codes indexed by (vy * depth * width + vz * width + vx) */
  readonly origins: Uint8Array

  constructor(dimensions: VolumetricDimensions) {
    assertValidVolumetricDimensions(dimensions)
    this.width = dimensions.width
    this.height = dimensions.height
    this.depth = dimensions.depth
    this.dimensions = { ...dimensions }
    const count = this.width * this.height * this.depth
    this.rgba = new Uint8ClampedArray(count * 4)
    this.origins = new Uint8Array(count)
  }

  get totalVoxelCapacity(): number {
    return this.width * this.height * this.depth
  }

  inBounds(vx: number, vy: number, vz: number): boolean {
    return (
      vx >= 0 &&
      vx < this.width &&
      vy >= 0 &&
      vy < this.height &&
      vz >= 0 &&
      vz < this.depth
    )
  }

  indexOf(vx: number, vy: number, vz: number): number {
    return vy * this.depth * this.width + vz * this.width + vx
  }

  getOriginCode(vx: number, vy: number, vz: number): number {
    if (!this.inBounds(vx, vy, vz)) return VOLUMETRIC_ORIGIN_EMPTY
    return this.origins[this.indexOf(vx, vy, vz)] ?? VOLUMETRIC_ORIGIN_EMPTY
  }

  getAlpha(vx: number, vy: number, vz: number): number {
    if (!this.inBounds(vx, vy, vz)) return 0
    return this.rgba[this.indexOf(vx, vy, vz) * 4 + 3] ?? 0
  }

  isOccupied(vx: number, vy: number, vz: number): boolean {
    if (!this.inBounds(vx, vy, vz)) return false
    const idx = this.indexOf(vx, vy, vz)
    return (
      (this.origins[idx] ?? VOLUMETRIC_ORIGIN_EMPTY) !== VOLUMETRIC_ORIGIN_EMPTY &&
      (this.rgba[idx * 4 + 3] ?? 0) > 0
    )
  }

  getVoxel(vx: number, vy: number, vz: number): VoxelReadResult | null {
    if (!this.inBounds(vx, vy, vz)) return null
    const idx = this.indexOf(vx, vy, vz)
    const origin = codeToOrigin(this.origins[idx] ?? VOLUMETRIC_ORIGIN_EMPTY)
    if (origin === null) return null
    const off = idx * 4
    const a = this.rgba[off + 3] ?? 0
    if (a === 0) return null
    return {
      r: this.rgba[off] ?? 0,
      g: this.rgba[off + 1] ?? 0,
      b: this.rgba[off + 2] ?? 0,
      a,
      origin,
    }
  }

  setVoxel(
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    a: number,
    origin: VolumetricVoxelOrigin,
  ): void {
    if (!this.inBounds(vx, vy, vz)) return
    const idx = this.indexOf(vx, vy, vz)
    const off = idx * 4
    if (a <= 0) {
      this.rgba[off] = 0
      this.rgba[off + 1] = 0
      this.rgba[off + 2] = 0
      this.rgba[off + 3] = 0
      this.origins[idx] = VOLUMETRIC_ORIGIN_EMPTY
      return
    }
    this.rgba[off] = r
    this.rgba[off + 1] = g
    this.rgba[off + 2] = b
    this.rgba[off + 3] = a
    this.origins[idx] = originToCode(origin)
  }

  clearVoxel(vx: number, vy: number, vz: number): void {
    if (!this.inBounds(vx, vy, vz)) return
    const idx = this.indexOf(vx, vy, vz)
    const off = idx * 4
    this.rgba[off] = 0
    this.rgba[off + 1] = 0
    this.rgba[off + 2] = 0
    this.rgba[off + 3] = 0
    this.origins[idx] = VOLUMETRIC_ORIGIN_EMPTY
  }

  countNonEmpty(): number {
    let count = 0
    const len = this.origins.length
    for (let i = 0; i < len; i += 1) {
      if ((this.origins[i] ?? 0) !== VOLUMETRIC_ORIGIN_EMPTY && (this.rgba[i * 4 + 3] ?? 0) > 0) {
        count += 1
      }
    }
    return count
  }

  toChunks(chunkSize: number = VOXEL_CHUNK_SIZE): {
    readonly chunks: Readonly<Record<string, VoxelChunk>>
    readonly editedVoxelCount: number
    readonly nonEmptyCount: number
  } {
    const cxCount = Math.ceil(this.width / chunkSize)
    const cyCount = Math.ceil(this.height / chunkSize)
    const czCount = Math.ceil(this.depth / chunkSize)
    const cap = chunkSize * chunkSize * chunkSize

    const chunks: Record<string, VoxelChunk> = {}
    let editedVoxelCount = 0
    let totalNonEmpty = 0

    // Reusable scratch arrays per chunk when non-empty
    const cRgba = new Uint8ClampedArray(cap * 4)
    const cOrig = new Uint8Array(cap)

    for (let cy = 0; cy < cyCount; cy += 1) {
      const baseY = cy * chunkSize
      const maxLy = Math.min(chunkSize, this.height - baseY)
      for (let cz = 0; cz < czCount; cz += 1) {
        const baseZ = cz * chunkSize
        const maxLz = Math.min(chunkSize, this.depth - baseZ)
        for (let cx = 0; cx < cxCount; cx += 1) {
          const baseX = cx * chunkSize
          const maxLx = Math.min(chunkSize, this.width - baseX)

          cRgba.fill(0)
          cOrig.fill(0)
          let localNonEmpty = 0

          for (let ly = 0; ly < maxLy; ly += 1) {
            const vy = baseY + ly
            for (let lz = 0; lz < maxLz; lz += 1) {
              const vz = baseZ + lz
              const rowBase = vy * this.depth * this.width + vz * this.width + baseX
              const dstRowBase = ly * chunkSize * chunkSize + lz * chunkSize
              for (let lx = 0; lx < maxLx; lx += 1) {
                const srcIdx = rowBase + lx
                const originCode = this.origins[srcIdx] ?? VOLUMETRIC_ORIGIN_EMPTY
                const a = this.rgba[srcIdx * 4 + 3] ?? 0
                if (a === 0 || originCode === VOLUMETRIC_ORIGIN_EMPTY) continue

                const dstIdx = dstRowBase + lx
                const sOff = srcIdx * 4
                const dOff = dstIdx * 4
                cRgba[dOff] = this.rgba[sOff] ?? 0
                cRgba[dOff + 1] = this.rgba[sOff + 1] ?? 0
                cRgba[dOff + 2] = this.rgba[sOff + 2] ?? 0
                cRgba[dOff + 3] = a
                cOrig[dstIdx] = originCode
                localNonEmpty += 1
                totalNonEmpty += 1
                if (codeToOrigin(originCode) === 'manual') {
                  editedVoxelCount += 1
                }
              }
            }
          }

          if (localNonEmpty > 0) {
            const key = formatVoxelChunkKey(cx, cy, cz)
            chunks[key] = createVoxelChunkFromArrays(cx, cy, cz, cRgba, cOrig, chunkSize)
          }
        }
      }
    }

    return { chunks, editedVoxelCount, nonEmptyCount: totalNonEmpty }
  }

  toVoxelModel(options: {
    readonly modelRevision: number
    readonly voxelScale?: number
    readonly sourceFaceDigestAtReconstruction: string
    readonly reconstructedAt?: string
  }): VolumetricVoxelModel {
    const { chunks, editedVoxelCount } = this.toChunks(VOXEL_CHUNK_SIZE)
    return {
      modelRevision: options.modelRevision,
      voxelScale: options.voxelScale ?? 1,
      chunkSize: VOXEL_CHUNK_SIZE,
      dimensions: { ...this.dimensions },
      chunks,
      sourceFaceDigestAtReconstruction: options.sourceFaceDigestAtReconstruction,
      editedVoxelCount,
      reconstructedAt: options.reconstructedAt ?? new Date().toISOString(),
    }
  }

  static fromVoxelModel(model: VolumetricVoxelModel): MutableVoxelVolume {
    const vol = new MutableVoxelVolume(model.dimensions)
    for (const chunk of Object.values(model.chunks)) {
      const size = chunk.size
      const baseX = chunk.cx * size
      const baseY = chunk.cy * size
      const baseZ = chunk.cz * size

      if (chunk.uniformVoxel !== null) {
        const uv = chunk.uniformVoxel
        if (uv.a === 0) continue
        const maxLy = Math.min(size, vol.height - baseY)
        const maxLz = Math.min(size, vol.depth - baseZ)
        const maxLx = Math.min(size, vol.width - baseX)
        for (let ly = 0; ly < maxLy; ly += 1) {
          for (let lz = 0; lz < maxLz; lz += 1) {
            for (let lx = 0; lx < maxLx; lx += 1) {
              vol.setVoxel(baseX + lx, baseY + ly, baseZ + lz, uv.r, uv.g, uv.b, uv.a, uv.origin)
            }
          }
        }
        continue
      }

      if (!chunk.rgbaBytes || !chunk.originBytes) continue
      const cRgba = chunk.rgbaBytes.toUint8Array()
      const cOrig = chunk.originBytes.toUint8Array()
      const maxLy = Math.min(size, vol.height - baseY)
      const maxLz = Math.min(size, vol.depth - baseZ)
      const maxLx = Math.min(size, vol.width - baseX)

      for (let ly = 0; ly < maxLy; ly += 1) {
        const vy = baseY + ly
        for (let lz = 0; lz < maxLz; lz += 1) {
          const vz = baseZ + lz
          const dstRowBase = vy * vol.depth * vol.width + vz * vol.width + baseX
          const srcRowBase = ly * size * size + lz * size
          for (let lx = 0; lx < maxLx; lx += 1) {
            const srcIdx = srcRowBase + lx
            const originCode = cOrig[srcIdx] ?? VOLUMETRIC_ORIGIN_EMPTY
            const sOff = srcIdx * 4
            const a = cRgba[sOff + 3] ?? 0
            if (a === 0 || originCode === VOLUMETRIC_ORIGIN_EMPTY) continue
            const dstIdx = dstRowBase + lx
            const dOff = dstIdx * 4
            vol.rgba[dOff] = cRgba[sOff] ?? 0
            vol.rgba[dOff + 1] = cRgba[sOff + 1] ?? 0
            vol.rgba[dOff + 2] = cRgba[sOff + 2] ?? 0
            vol.rgba[dOff + 3] = a
            vol.origins[dstIdx] = originCode
          }
        }
      }
    }
    return vol
  }
}

export function readVoxelFromModel(
  model: VolumetricVoxelModel,
  vx: number,
  vy: number,
  vz: number,
): VoxelReadResult | null {
  const { width, height, depth } = model.dimensions
  if (vx < 0 || vx >= width || vy < 0 || vy >= height || vz < 0 || vz >= depth) {
    return null
  }
  const size = model.chunkSize
  const cx = Math.floor(vx / size)
  const cy = Math.floor(vy / size)
  const cz = Math.floor(vz / size)
  const chunk = model.chunks[formatVoxelChunkKey(cx, cy, cz)]
  if (!chunk) return null
  if (chunk.uniformVoxel !== null) {
    if (chunk.uniformVoxel.a === 0) return null
    return { ...chunk.uniformVoxel }
  }
  if (!chunk.rgbaBytes || !chunk.originBytes) return null
  const lx = vx % size
  const ly = vy % size
  const lz = vz % size
  const idx = ly * size * size + lz * size + lx
  const origin = codeToOrigin(chunk.originBytes.byteAt(idx))
  if (origin === null) return null
  const off = idx * 4
  const a = chunk.rgbaBytes.byteAt(off + 3)
  if (a === 0) return null
  return {
    r: chunk.rgbaBytes.byteAt(off),
    g: chunk.rgbaBytes.byteAt(off + 1),
    b: chunk.rgbaBytes.byteAt(off + 2),
    a,
    origin,
  }
}

export function writeVoxelToModel(
  model: VolumetricVoxelModel,
  vx: number,
  vy: number,
  vz: number,
  voxel: VoxelReadResult | null,
): VolumetricVoxelModel {
  const { width, height, depth } = model.dimensions
  if (vx < 0 || vx >= width || vy < 0 || vy >= height || vz < 0 || vz >= depth) {
    return model
  }
  const size = model.chunkSize
  const cx = Math.floor(vx / size)
  const cy = Math.floor(vy / size)
  const cz = Math.floor(vz / size)
  const key = formatVoxelChunkKey(cx, cy, cz)
  const prevChunk = model.chunks[key]

  const cap = size * size * size
  const rgba = new Uint8ClampedArray(cap * 4)
  const origins = new Uint8Array(cap)

  if (prevChunk) {
    if (prevChunk.uniformVoxel !== null) {
      const uv = prevChunk.uniformVoxel
      const oCode = originToCode(uv.origin)
      for (let i = 0; i < cap; i += 1) {
        const off = i * 4
        rgba[off] = uv.r
        rgba[off + 1] = uv.g
        rgba[off + 2] = uv.b
        rgba[off + 3] = uv.a
        origins[i] = oCode
      }
    } else if (prevChunk.rgbaBytes && prevChunk.originBytes) {
      rgba.set(prevChunk.rgbaBytes.toUint8Array())
      origins.set(prevChunk.originBytes.toUint8Array())
    }
  }

  const lx = vx % size
  const ly = vy % size
  const lz = vz % size
  const idx = ly * size * size + lz * size + lx
  const off = idx * 4

  const prevOrigin = codeToOrigin(origins[idx] ?? VOLUMETRIC_ORIGIN_EMPTY)
  const wasManual = prevOrigin === 'manual' && (rgba[off + 3] ?? 0) > 0
  let nextEditedCount = model.editedVoxelCount

  if (voxel === null || voxel.a <= 0) {
    rgba[off] = 0
    rgba[off + 1] = 0
    rgba[off + 2] = 0
    rgba[off + 3] = 0
    origins[idx] = VOLUMETRIC_ORIGIN_EMPTY
    if (wasManual) nextEditedCount = Math.max(0, nextEditedCount - 1)
  } else {
    rgba[off] = voxel.r
    rgba[off + 1] = voxel.g
    rgba[off + 2] = voxel.b
    rgba[off + 3] = voxel.a
    origins[idx] = originToCode(voxel.origin)
    if (!wasManual && voxel.origin === 'manual') nextEditedCount += 1
    else if (wasManual && voxel.origin !== 'manual') {
      nextEditedCount = Math.max(0, nextEditedCount - 1)
    }
  }

  const nextChunk = createVoxelChunkFromArrays(cx, cy, cz, rgba, origins, size)
  const nextChunks: Record<string, VoxelChunk> = { ...model.chunks }
  if (nextChunk.nonEmptyCount === 0) {
    delete nextChunks[key]
  } else if (
    nextChunk.uniformVoxel !== null &&
    nextChunk.uniformVoxel.a > 0
  ) {
    nextChunks[key] = createUniformVoxelChunk(cx, cy, cz, nextChunk.uniformVoxel, size)
  } else {
    nextChunks[key] = nextChunk
  }

  return {
    ...model,
    modelRevision: model.modelRevision + 1,
    chunks: nextChunks,
    editedVoxelCount: nextEditedCount,
  }
}
