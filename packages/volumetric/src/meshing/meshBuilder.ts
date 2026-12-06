import type { VolumetricDimensions } from '@pxlb/document'
import {
  buildPaletteSwatchTexture,
  packRgbaKey,
  srgbBytesToLinearRgb,
  unpackRgbaKey,
} from './colorSpace'
import type {
  DualPassMeshResult,
  PaletteTextureData,
  VolumetricMeshColorMode,
  VolumetricMeshOptions,
  VolumetricMeshSnapshot,
  VolumetricPivotMode,
} from './types'

export type MeshAxisDirection = '+X' | '-X' | '+Y' | '-Y' | '+Z' | '-Z'

export interface VoxelGridAccessor {
  readonly dimensions: VolumetricDimensions
  getRgbaAt(vx: number, vy: number, vz: number): readonly [number, number, number, number]
}

export class MeshPassBuilder {
  readonly positions: number[] = []
  readonly normals: number[] = []
  readonly uvs: number[] = []
  readonly colors: number[] = []
  readonly indices: number[] = []
  vertexCount = 0
  quadCount = 0

  constructor(readonly hasAlpha: boolean) {}

  emitQuad(
    dir: MeshAxisDirection,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    sliceCoord: number,
    originX: number,
    originY: number,
    originZ: number,
    voxelScale: number,
    rgbaKey: number,
    colorMode: VolumetricMeshColorMode,
    paletteTexture: PaletteTextureData | null,
  ): void {
    const baseVertex = this.vertexCount
    const [r, g, b, a] = unpackRgbaKey(rgbaKey)

    let nx = 0
    let ny = 0
    let nz = 0
    let p0x = 0, p0y = 0, p0z = 0
    let p1x = 0, p1y = 0, p1z = 0
    let p2x = 0, p2y = 0, p2z = 0
    let p3x = 0, p3y = 0, p3z = 0

    switch (dir) {
      case '+Z': {
        // tangentU = +X, tangentV = +Y -> (+X) x (+Y) = +Z
        nx = 0; ny = 0; nz = 1
        const x0 = originX + u0 * voxelScale
        const x1 = originX + u1 * voxelScale
        const y0 = originY + v0 * voxelScale
        const y1 = originY + v1 * voxelScale
        const z = originZ + sliceCoord * voxelScale
        p0x = x0; p0y = y0; p0z = z
        p1x = x1; p1y = y0; p1z = z
        p2x = x1; p2y = y1; p2z = z
        p3x = x0; p3y = y1; p3z = z
        break
      }
      case '-Z': {
        // tangentU = -X, tangentV = +Y -> (-X) x (+Y) = -Z
        nx = 0; ny = 0; nz = -1
        const x0 = originX + u0 * voxelScale
        const x1 = originX + u1 * voxelScale
        const y0 = originY + v0 * voxelScale
        const y1 = originY + v1 * voxelScale
        const z = originZ + sliceCoord * voxelScale
        p0x = x1; p0y = y0; p0z = z
        p1x = x0; p1y = y0; p1z = z
        p2x = x0; p2y = y1; p2z = z
        p3x = x1; p3y = y1; p3z = z
        break
      }
      case '+X': {
        // tangentU = -Z, tangentV = +Y -> (-Z) x (+Y) = +X
        nx = 1; ny = 0; nz = 0
        const z0 = originZ + u0 * voxelScale
        const z1 = originZ + u1 * voxelScale
        const y0 = originY + v0 * voxelScale
        const y1 = originY + v1 * voxelScale
        const x = originX + sliceCoord * voxelScale
        p0x = x; p0y = y0; p0z = z1
        p1x = x; p1y = y0; p1z = z0
        p2x = x; p2y = y1; p2z = z0
        p3x = x; p3y = y1; p3z = z1
        break
      }
      case '-X': {
        // tangentU = +Z, tangentV = +Y -> (+Z) x (+Y) = -X
        nx = -1; ny = 0; nz = 0
        const z0 = originZ + u0 * voxelScale
        const z1 = originZ + u1 * voxelScale
        const y0 = originY + v0 * voxelScale
        const y1 = originY + v1 * voxelScale
        const x = originX + sliceCoord * voxelScale
        p0x = x; p0y = y0; p0z = z0
        p1x = x; p1y = y0; p1z = z1
        p2x = x; p2y = y1; p2z = z1
        p3x = x; p3y = y1; p3z = z0
        break
      }
      case '+Y': {
        // tangentU = +X, tangentV = -Z -> (+X) x (-Z) = +Y
        nx = 0; ny = 1; nz = 0
        const x0 = originX + u0 * voxelScale
        const x1 = originX + u1 * voxelScale
        const z0 = originZ + v0 * voxelScale
        const z1 = originZ + v1 * voxelScale
        const y = originY + sliceCoord * voxelScale
        p0x = x0; p0y = y; p0z = z1
        p1x = x1; p1y = y; p1z = z1
        p2x = x1; p2y = y; p2z = z0
        p3x = x0; p3y = y; p3z = z0
        break
      }
      case '-Y': {
        // tangentU = +X, tangentV = +Z -> (+X) x (+Z) = -Y
        nx = 0; ny = -1; nz = 0
        const x0 = originX + u0 * voxelScale
        const x1 = originX + u1 * voxelScale
        const z0 = originZ + v0 * voxelScale
        const z1 = originZ + v1 * voxelScale
        const y = originY + sliceCoord * voxelScale
        p0x = x0; p0y = y; p0z = z0
        p1x = x1; p1y = y; p1z = z0
        p2x = x1; p2y = y; p2z = z1
        p3x = x0; p3y = y; p3z = z1
        break
      }
    }

    this.positions.push(
      p0x, p0y, p0z,
      p1x, p1y, p1z,
      p2x, p2y, p2z,
      p3x, p3y, p3z,
    )
    this.normals.push(
      nx, ny, nz,
      nx, ny, nz,
      nx, ny, nz,
      nx, ny, nz,
    )

    if (colorMode === 'palette-texture' && paletteTexture !== null) {
      const swatch = paletteTexture.swatchByColorKey.get(rgbaKey)
      const su = swatch?.u ?? 0.5
      const sv = swatch?.v ?? 0.5
      this.uvs.push(su, sv, su, sv, su, sv, su, sv)
      if (this.hasAlpha) {
        const alpha = a / 255
        this.colors.push(1, 1, 1, alpha, 1, 1, 1, alpha, 1, 1, 1, alpha, 1, 1, 1, alpha)
      } else {
        this.colors.push(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1)
      }
    } else {
      this.uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
      const [lr, lg, lb] = srgbBytesToLinearRgb(r, g, b)
      if (this.hasAlpha) {
        const alpha = a / 255
        this.colors.push(
          lr, lg, lb, alpha,
          lr, lg, lb, alpha,
          lr, lg, lb, alpha,
          lr, lg, lb, alpha,
        )
      } else {
        this.colors.push(
          lr, lg, lb,
          lr, lg, lb,
          lr, lg, lb,
          lr, lg, lb,
        )
      }
    }

    this.indices.push(
      baseVertex,
      baseVertex + 1,
      baseVertex + 2,
      baseVertex,
      baseVertex + 2,
      baseVertex + 3,
    )
    this.vertexCount += 4
    this.quadCount += 1
  }

  toSnapshot(): VolumetricMeshSnapshot | null {
    if (this.vertexCount === 0 || this.indices.length === 0) return null
    const positions = new Float32Array(this.positions)
    const normals = new Float32Array(this.normals)
    const uvs = new Float32Array(this.uvs)
    const colors = new Float32Array(this.colors)
    const indices =
      this.vertexCount <= 65535
        ? new Uint16Array(this.indices)
        : new Uint32Array(this.indices)
    return {
      positions,
      normals,
      uvs,
      colors,
      indices,
      vertexCount: this.vertexCount,
      quadCount: this.quadCount,
      triangleCount: this.quadCount * 2,
      hasAlpha: this.hasAlpha,
    }
  }
}

export function getOriginOffsets(
  dimensions: VolumetricDimensions,
  voxelScale: number,
  pivotMode: VolumetricPivotMode,
): readonly [number, number, number] {
  const ox = -(dimensions.width * 0.5) * voxelScale
  const oy = pivotMode === 'bottom-center' ? 0 : -(dimensions.height * 0.5) * voxelScale
  const oz = -(dimensions.depth * 0.5) * voxelScale
  return [ox, oy, oz] as const
}

/**
 * Neighbor visibility & anti-Z-fighting culling rule:
 * - Opaque voxel A (a=255) emits a face toward neighbor B iff B is NOT opaque (bA < 255).
 * - Translucent voxel A (1..254) emits a face toward neighbor B iff B is empty (bA === 0)
 *   OR B is a different translucent color (bA < 255 && bKey !== aKey).
 *   Translucent next to opaque B does NOT emit a co-planar translucent back-face inside B.
 */
export function resolveVisibleFaceKey(
  aR: number,
  aG: number,
  aB: number,
  aA: number,
  bR: number,
  bG: number,
  bB: number,
  bA: number,
): { readonly isTranslucent: boolean; readonly key: number } | null {
  if (aA <= 0) return null
  if (aA === 255) {
    if (bA === 255) return null
    return { isTranslucent: false, key: packRgbaKey(aR, aG, aB, 255) }
  }
  if (bA === 255) return null
  const aKey = packRgbaKey(aR, aG, aB, aA)
  if (bA > 0) {
    const bKey = packRgbaKey(bR, bG, bB, bA)
    if (aKey === bKey) return null
  }
  return { isTranslucent: true, key: aKey }
}

export function finalizeDualPassResult(
  opaqueBuilder: MeshPassBuilder,
  translucentBuilder: MeshPassBuilder,
  paletteTexture: PaletteTextureData | null,
  uniqueColorCount: number,
): DualPassMeshResult {
  const opaque = opaqueBuilder.toSnapshot()
  const translucent = translucentBuilder.toSnapshot()
  const opaqueQuadCount = opaque?.quadCount ?? 0
  const opaqueTriangleCount = opaque?.triangleCount ?? 0
  const translucentQuadCount = translucent?.quadCount ?? 0
  const translucentTriangleCount = translucent?.triangleCount ?? 0
  return {
    opaque,
    translucent,
    paletteTexture,
    stats: {
      opaqueQuadCount,
      opaqueTriangleCount,
      translucentQuadCount,
      translucentTriangleCount,
      totalQuadCount: opaqueQuadCount + translucentQuadCount,
      totalTriangleCount: opaqueTriangleCount + translucentTriangleCount,
      uniqueColorCount,
    },
  }
}

export function collectPaletteTextureIfNeeded(
  colorKeys: ReadonlySet<number>,
  options: VolumetricMeshOptions,
): PaletteTextureData | null {
  if (options.colorMode !== 'palette-texture') return null
  if (options.sharedPaletteTexture) return options.sharedPaletteTexture
  return buildPaletteSwatchTexture(colorKeys)
}
