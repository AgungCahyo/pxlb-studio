export type VolumetricMeshColorMode = 'vertex' | 'palette-texture'
export type VolumetricPivotMode = 'center' | 'bottom-center'

export interface VolumetricMeshSnapshot {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly colors: Float32Array
  readonly indices: Uint16Array | Uint32Array
  readonly vertexCount: number
  readonly quadCount: number
  readonly triangleCount: number
  readonly hasAlpha: boolean
}

export interface PaletteSwatchCoord {
  /** Normalized texel-center U in [0, 1] */
  readonly u: number
  /** Normalized texel-center V in [0, 1] (top-down row convention matching DataTexture flipY=false) */
  readonly v: number
  readonly cellX: number
  readonly cellY: number
}

/**
 * Crisp padded sRGB swatch texture data generated from unique voxel colors.
 * Each color occupies a 3x3 pixel cell so center-pixel sampling never bleeds,
 * while greedy-merged quads share constant UVs pointing to the center texel.
 */
export interface PaletteTextureData {
  readonly width: number
  readonly height: number
  /** Straight RGBA [R, G, B, 255] bytes for the sRGB palette texture (flipY = false layout) */
  readonly rgbaBytes: Uint8ClampedArray
  /** Packed RGBA key -> texel center UV */
  readonly swatchByColorKey: ReadonlyMap<number, PaletteSwatchCoord>
  readonly colorCount: number
}

export interface VolumetricMeshOptions {
  readonly voxelScale?: number
  readonly colorMode?: VolumetricMeshColorMode
  readonly pivotMode?: VolumetricPivotMode
  readonly sharedPaletteTexture?: PaletteTextureData
}

export interface DualPassMeshResult {
  readonly opaque: VolumetricMeshSnapshot | null
  readonly translucent: VolumetricMeshSnapshot | null
  readonly paletteTexture: PaletteTextureData | null
  readonly stats: {
    readonly opaqueQuadCount: number
    readonly opaqueTriangleCount: number
    readonly translucentQuadCount: number
    readonly translucentTriangleCount: number
    readonly totalQuadCount: number
    readonly totalTriangleCount: number
    readonly uniqueColorCount: number
  }
}

export interface ChunkedMeshResult {
  readonly chunks: ReadonlyMap<string, DualPassMeshResult>
  readonly paletteTexture: PaletteTextureData | null
  readonly totalQuadCount: number
  readonly totalTriangleCount: number
}
