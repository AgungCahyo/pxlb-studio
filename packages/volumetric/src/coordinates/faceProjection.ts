import {
  createPixelBufferFromBytes,
  getVolumetricFaceResolution,
  type PixelBuffer,
  type VolumetricDimensions,
  type VolumetricFaceId,
  type VolumetricFaceMirrorAxis,
  type VolumetricFaceResolution,
} from '@pxlb/document'

export interface Vec3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface VoxelCoord {
  readonly vx: number
  readonly vy: number
  readonly vz: number
}

export interface FaceCoord {
  readonly faceId: VolumetricFaceId
  /** Horizontal pixel coordinate left -> right in [0..faceWidth-1]. */
  readonly u: number
  /** Vertical pixel coordinate top -> bottom in [0..faceHeight-1]. */
  readonly v: number
  /** Depth step inward from this face in [0..axisDepth-1], where 0 is the nearest exterior layer. */
  readonly d: number
}

export interface WorldVoxelBounds {
  readonly min: Vec3
  readonly max: Vec3
  readonly center: Vec3
}

export interface WorldToVoxelResult extends VoxelCoord {
  readonly inBounds: boolean
}

export interface FaceAxisBasis {
  readonly faceId: VolumetricFaceId
  /** Unit normal pointing outward from the volume toward the orthographic camera. */
  readonly outwardNormal: Vec3
  /** Unit vector pointing along +u (left -> right on the face canvas). */
  readonly tangentU: Vec3
  /** Unit vector pointing along +v (top -> bottom on the face canvas). */
  readonly tangentV: Vec3
  /** Unit vector pointing inward along +d (frontmost face layer -> opposite face). */
  readonly inwardRay: Vec3
  /** Total ray depth (number of voxels along d). */
  readonly depthExtent: number
}

export function getFaceDimensions(
  dimensions: VolumetricDimensions,
  faceId: VolumetricFaceId,
): VolumetricFaceResolution {
  return getVolumetricFaceResolution(dimensions, faceId)
}

export function getFaceDepthExtent(
  dimensions: VolumetricDimensions,
  faceId: VolumetricFaceId,
): number {
  switch (faceId) {
    case 'front':
    case 'back':
      return dimensions.depth
    case 'right':
    case 'left':
      return dimensions.width
    case 'top':
    case 'bottom':
      return dimensions.height
  }
}

export function isVoxelInBounds(
  vx: number,
  vy: number,
  vz: number,
  dimensions: VolumetricDimensions,
): boolean {
  return (
    Number.isInteger(vx) &&
    Number.isInteger(vy) &&
    Number.isInteger(vz) &&
    vx >= 0 &&
    vx < dimensions.width &&
    vy >= 0 &&
    vy < dimensions.height &&
    vz >= 0 &&
    vz < dimensions.depth
  )
}

export function assertVoxelInBounds(
  vx: number,
  vy: number,
  vz: number,
  dimensions: VolumetricDimensions,
): void {
  if (!isVoxelInBounds(vx, vy, vz, dimensions)) {
    throw new Error(
      `Voxel (${vx}, ${vy}, ${vz}) out of bounds for ${dimensions.width}x${dimensions.height}x${dimensions.depth}`,
    )
  }
}

export function assertFaceCoordInBounds(
  faceId: VolumetricFaceId,
  u: number,
  v: number,
  d: number,
  dimensions: VolumetricDimensions,
): void {
  const { width, height } = getFaceDimensions(dimensions, faceId)
  const depthExtent = getFaceDepthExtent(dimensions, faceId)
  if (
    !Number.isInteger(u) ||
    !Number.isInteger(v) ||
    !Number.isInteger(d) ||
    u < 0 ||
    u >= width ||
    v < 0 ||
    v >= height ||
    d < 0 ||
    d >= depthExtent
  ) {
    throw new Error(
      `Face coord (${u}, ${v}, d=${d}) out of bounds for ${faceId} (${width}x${height}x${depthExtent})`,
    )
  }
}

export function getFaceAxisBasis(
  faceId: VolumetricFaceId,
  dimensions: VolumetricDimensions,
): FaceAxisBasis {
  switch (faceId) {
    case 'front':
      return {
        faceId,
        outwardNormal: { x: 0, y: 0, z: 1 },
        tangentU: { x: 1, y: 0, z: 0 },
        tangentV: { x: 0, y: -1, z: 0 },
        inwardRay: { x: 0, y: 0, z: -1 },
        depthExtent: dimensions.depth,
      }
    case 'back':
      return {
        faceId,
        outwardNormal: { x: 0, y: 0, z: -1 },
        tangentU: { x: -1, y: 0, z: 0 },
        tangentV: { x: 0, y: -1, z: 0 },
        inwardRay: { x: 0, y: 0, z: 1 },
        depthExtent: dimensions.depth,
      }
    case 'right':
      return {
        faceId,
        outwardNormal: { x: 1, y: 0, z: 0 },
        tangentU: { x: 0, y: 0, z: -1 },
        tangentV: { x: 0, y: -1, z: 0 },
        inwardRay: { x: -1, y: 0, z: 0 },
        depthExtent: dimensions.width,
      }
    case 'left':
      return {
        faceId,
        outwardNormal: { x: -1, y: 0, z: 0 },
        tangentU: { x: 0, y: 0, z: 1 },
        tangentV: { x: 0, y: -1, z: 0 },
        inwardRay: { x: 1, y: 0, z: 0 },
        depthExtent: dimensions.width,
      }
    case 'top':
      return {
        faceId,
        outwardNormal: { x: 0, y: 1, z: 0 },
        tangentU: { x: 1, y: 0, z: 0 },
        tangentV: { x: 0, y: 0, z: 1 },
        inwardRay: { x: 0, y: -1, z: 0 },
        depthExtent: dimensions.height,
      }
    case 'bottom':
      return {
        faceId,
        outwardNormal: { x: 0, y: -1, z: 0 },
        tangentU: { x: 1, y: 0, z: 0 },
        tangentV: { x: 0, y: 0, z: -1 },
        inwardRay: { x: 0, y: 1, z: 0 },
        depthExtent: dimensions.height,
      }
  }
}

/**
 * Projects a voxel coordinate (vx, vy, vz) onto an orthographic face (u, v, d).
 * - Right-handed world: +X right, +Y up, +Z front.
 * - Canvas coordinates: u increases left -> right, v increases top -> bottom.
 * - Depth d = 0 is the exterior voxel layer closest to the face camera.
 */
export function voxelToFaceCoord(
  vx: number,
  vy: number,
  vz: number,
  faceId: VolumetricFaceId,
  dimensions: VolumetricDimensions,
): FaceCoord {
  assertVoxelInBounds(vx, vy, vz, dimensions)
  const { width: W, height: H, depth: D } = dimensions
  switch (faceId) {
    case 'front':
      return { faceId, u: vx, v: H - 1 - vy, d: D - 1 - vz }
    case 'back':
      return { faceId, u: W - 1 - vx, v: H - 1 - vy, d: vz }
    case 'right':
      return { faceId, u: D - 1 - vz, v: H - 1 - vy, d: W - 1 - vx }
    case 'left':
      return { faceId, u: vz, v: H - 1 - vy, d: vx }
    case 'top':
      return { faceId, u: vx, v: vz, d: H - 1 - vy }
    case 'bottom':
      return { faceId, u: vx, v: D - 1 - vz, d: vy }
  }
}

/**
 * Unprojects an orthographic face coordinate (u, v) at depth d back into voxel space (vx, vy, vz).
 */
export function faceCoordToVoxel(
  faceId: VolumetricFaceId,
  u: number,
  v: number,
  d: number,
  dimensions: VolumetricDimensions,
): VoxelCoord {
  assertFaceCoordInBounds(faceId, u, v, d, dimensions)
  const { width: W, height: H, depth: D } = dimensions
  switch (faceId) {
    case 'front':
      return { vx: u, vy: H - 1 - v, vz: D - 1 - d }
    case 'back':
      return { vx: W - 1 - u, vy: H - 1 - v, vz: d }
    case 'right':
      return { vx: W - 1 - d, vy: H - 1 - v, vz: D - 1 - u }
    case 'left':
      return { vx: d, vy: H - 1 - v, vz: u }
    case 'top':
      return { vx: u, vy: H - 1 - d, vz: v }
    case 'bottom':
      return { vx: u, vy: d, vz: D - 1 - v }
  }
}

export function voxelToWorldBounds(
  vx: number,
  vy: number,
  vz: number,
  dimensions: VolumetricDimensions,
  voxelScale = 1,
): WorldVoxelBounds {
  if (!Number.isFinite(voxelScale) || voxelScale <= 0) {
    throw new Error(`voxelScale must be positive, received ${voxelScale}`)
  }
  const halfW = dimensions.width / 2
  const halfH = dimensions.height / 2
  const halfD = dimensions.depth / 2
  const minX = (vx - halfW) * voxelScale
  const minY = (vy - halfH) * voxelScale
  const minZ = (vz - halfD) * voxelScale
  const maxX = (vx + 1 - halfW) * voxelScale
  const maxY = (vy + 1 - halfH) * voxelScale
  const maxZ = (vz + 1 - halfD) * voxelScale
  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    center: {
      x: (minX + maxX) * 0.5,
      y: (minY + maxY) * 0.5,
      z: (minZ + maxZ) * 0.5,
    },
  }
}

export function voxelToWorldCenter(
  vx: number,
  vy: number,
  vz: number,
  dimensions: VolumetricDimensions,
  voxelScale = 1,
): Vec3 {
  return voxelToWorldBounds(vx, vy, vz, dimensions, voxelScale).center
}

export function worldToVoxelCoord(
  x: number,
  y: number,
  z: number,
  dimensions: VolumetricDimensions,
  voxelScale = 1,
): WorldToVoxelResult {
  if (!Number.isFinite(voxelScale) || voxelScale <= 0) {
    throw new Error(`voxelScale must be positive, received ${voxelScale}`)
  }
  const vx = Math.floor(x / voxelScale + dimensions.width / 2)
  const vy = Math.floor(y / voxelScale + dimensions.height / 2)
  const vz = Math.floor(z / voxelScale + dimensions.depth / 2)
  return {
    vx,
    vy,
    vz,
    inBounds: isVoxelInBounds(vx, vy, vz, dimensions),
  }
}

export function getOppositeFaceId(faceId: VolumetricFaceId): VolumetricFaceId {
  switch (faceId) {
    case 'front':
      return 'back'
    case 'back':
      return 'front'
    case 'right':
      return 'left'
    case 'left':
      return 'right'
    case 'top':
      return 'bottom'
    case 'bottom':
      return 'top'
  }
}

/**
 * Axis along which an opposite face must be mirrored so its pixels line up in 3D space
 * with the source face when no custom drawing was supplied for that opposite face.
 * - Front/Back & Right/Left share +Y vertical orientation, so horizontal flip aligns world X/Z.
 * - Top/Bottom share +X horizontal orientation, so vertical flip aligns world Z.
 */
export function getOppositeFaceMirrorAxis(faceId: VolumetricFaceId): VolumetricFaceMirrorAxis {
  switch (faceId) {
    case 'front':
    case 'back':
    case 'right':
    case 'left':
      return 'horizontal'
    case 'top':
    case 'bottom':
      return 'vertical'
  }
}

export function mirrorFacePixelCoord(
  u: number,
  v: number,
  width: number,
  height: number,
  axis: VolumetricFaceMirrorAxis,
): { readonly u: number; readonly v: number } {
  switch (axis) {
    case 'none':
      return { u, v }
    case 'horizontal':
      return { u: width - 1 - u, v }
    case 'vertical':
      return { u, v: height - 1 - v }
  }
}

export function mirrorPixelBuffer(
  buffer: PixelBuffer,
  axis: VolumetricFaceMirrorAxis,
): PixelBuffer {
  const { width, height } = buffer
  const src = buffer.data.toUint8Array()
  if (axis === 'none') {
    return buffer.kind === 'indexed8'
      ? createPixelBufferFromBytes('indexed8', width, height, buffer.paletteId, src)
      : createPixelBufferFromBytes('rgba8', width, height, src)
  }

  if (buffer.kind === 'indexed8') {
    const out = new Uint8Array(src.length)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const mapped = mirrorFacePixelCoord(x, y, width, height, axis)
        out[mapped.v * width + mapped.u] = src[y * width + x] ?? 0
      }
    }
    return createPixelBufferFromBytes('indexed8', width, height, buffer.paletteId, out)
  }

  const out = new Uint8ClampedArray(src.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const mapped = mirrorFacePixelCoord(x, y, width, height, axis)
      const sOff = (y * width + x) * 4
      const dOff = (mapped.v * width + mapped.u) * 4
      out[dOff] = src[sOff] ?? 0
      out[dOff + 1] = src[sOff + 1] ?? 0
      out[dOff + 2] = src[sOff + 2] ?? 0
      out[dOff + 3] = src[sOff + 3] ?? 0
    }
  }
  return createPixelBufferFromBytes('rgba8', width, height, out)
}
