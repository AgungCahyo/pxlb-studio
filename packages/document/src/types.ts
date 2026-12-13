import type { DocumentEffect } from './effects'
import type { Id } from './ids'
import type { PixelBuffer } from './pixel-buffer'
import type { VolumetricProjectData } from './volumetric'
import type { GridConfig, PerspectiveGuideConfig } from './grid'
import type {
  TilemapProjectData,
  TilesetNineSliceTemplate,
  TilesetSlicingMode,
  TilesetSlicingRule,
  TilesetSourceAsset,
  TilesetSourceBinding,
  TilesetTerrainSet,
  TilesetTerrainSetGroup,
  TilesetTileDefinition,
} from './tilemap'

export type ProjectFormatVersion = 1
export type PixelRepresentationVersion = 1 | 2
export type EngineVersion = string
export type LegacySourceVersion = 1 | 2 | 3 | 4
export type PixelColorMode = 'indexed8' | 'rgba8'
export type LayerKind = 'raster' | 'group' | 'reference' | 'tilemap' | 'magic'
export type CompositeMode = 'replace' | 'union' | 'subtract' | 'intersect' | 'xor'
export type BlendMode = string

export type MagicLayerEffect =
  | 'static'
  | 'float'
  | 'bounce'
  | 'scroll-x'
  | 'scroll-y'
  | 'shake'
  | 'wave'
  | 'skew'
  | 'tween'

export type MagicEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out'

export interface MagicLayerConfig {
  readonly effect: MagicLayerEffect
  readonly speed: number
  readonly amplitude: number
  readonly easing?: MagicEasing
  readonly tweenY?: number
  readonly tweenOpacity?: number
}

export interface TilemapLayerConfig {
  readonly tileWidth: number
  readonly tileHeight: number
  readonly wrapEdges: boolean
  readonly syncMatchingTiles: boolean
}

export interface ReferenceFrameData {
  readonly width: number
  readonly height: number
  readonly dataUrl: string
  readonly rgbaBase64?: string
}

export interface ReferenceLayerConfig {
  readonly frames: readonly ReferenceFrameData[]
  readonly offsetX: number
  readonly offsetY: number
  readonly scale: number
  readonly rotation?: number
  readonly flipX?: boolean
  readonly flipY?: boolean
}

export interface SpriteSlice {
  readonly id: Id
  readonly name: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface ProjectMeta {
  readonly title: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly authorHint: string | null
  readonly tags: readonly string[]
  readonly sourceAttribution: string | null
}

export interface CanvasSpec {
  readonly width: number
  readonly height: number
  readonly background: 'paper' | 'checker' | 'ink'
}

export type PaletteArrangement = 'packed' | 'anywhere'

export interface Palette {
  readonly id: Id
  readonly colors: readonly string[]
  readonly maxColors: number
  readonly indexed: boolean
  readonly arrangement?: PaletteArrangement
  readonly columns?: number
  readonly layoutSlots?: readonly (string | null)[]
}

export type TagDirection = 'forward' | 'reverse' | 'ping-pong'

export interface FrameTag {
  readonly id: Id
  readonly label: string
  readonly color: string
  readonly start: number
  readonly end: number
  readonly direction?: TagDirection
  readonly loopCount?: number
}

export interface Frame {
  readonly id: Id
  readonly name: string
  readonly durationMs: number
  readonly tags: readonly FrameTag[]
}

export const UNASSIGNED_TILE_INDEX = 0xffff

export interface TilesetTile {
  readonly id: number
  readonly pixels: string
  readonly signature?: string
}

export type TilesetArrangement = 'packed' | 'anywhere'

export interface TilesetAsset {
  readonly id: Id
  readonly name: string
  readonly tileWidth: number
  readonly tileHeight: number
  readonly tiles: readonly TilesetTile[]
  readonly tilesPerRow?: number
  readonly arrangement?: TilesetArrangement
  readonly layoutSlots?: readonly (number | null)[]
  readonly gridColor?: string
  readonly sourceAssetId?: Id
  readonly sources?: readonly TilesetSourceBinding[]
  readonly slicingMode?: TilesetSlicingMode
  readonly slicing?: TilesetSlicingRule
  readonly definitions?: readonly TilesetTileDefinition[]
  readonly terrainSets?: readonly TilesetTerrainSetGroup[]
  readonly terrains?: readonly TilesetTerrainSet[]
  readonly nineSlices?: readonly TilesetNineSliceTemplate[]
  readonly transparentColor?: string | null
}

export interface TilemapContent {
  readonly tileWidth: number
  readonly tileHeight: number
  readonly columns: number
  readonly rows: number
  readonly tileIndices: readonly number[]
}

export type LayerPatternFx = 'checker' | 'stripes' | 'dots'

export interface LayerNode {
  readonly id: Id
  readonly parentId: Id | null
  readonly kind: LayerKind
  readonly name: string
  readonly visible: boolean
  readonly locked: boolean
  readonly opacity: number
  readonly blend: BlendMode
  readonly children: readonly Id[]
  readonly alphaLock: boolean
  readonly colorTag?: string | null
  readonly collapsed?: boolean
  readonly linkOnDuplicate?: boolean
  readonly clippingMask?: boolean
  readonly croppingMask?: boolean
  readonly groupMask?: boolean
  readonly fxOutline?: string | null
  readonly fxColorOverlay?: string | null
  readonly fxPattern?: LayerPatternFx | null
  readonly fxAntiAlias?: boolean
  readonly tilesetId?: Id
  readonly tilemapConfig?: TilemapLayerConfig
  readonly magicConfig?: MagicLayerConfig
  readonly referenceConfig?: ReferenceLayerConfig
}

export interface OffCanvasPixel {
  readonly x: number
  readonly y: number
  readonly value: number
}

export interface Cel {
  readonly id: Id
  readonly layerId: Id
  readonly frameId: Id
  readonly buffer: PixelBuffer
  readonly opacity: number
  readonly zIndexOverride: number | null
  readonly linkedFrom: Id | null
  readonly customData?: string | null
  readonly offsetX?: number
  readonly offsetY?: number
  readonly offCanvasPixels?: readonly OffCanvasPixel[]
  readonly tilemapContent?: TilemapContent
}

export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface SelectionState {
  readonly rect: Rect
  readonly combineMode: CompositeMode
}

export interface Guide {
  readonly id: Id
  readonly orientation: 'horizontal' | 'vertical'
  readonly position: number
}

export interface SymmetryConfig {
  readonly x: boolean
  readonly y: boolean
  readonly axes: readonly number[]
}

export interface TextObject {
  readonly id: Id
  readonly layerId: Id
  readonly frameId: Id
  readonly text: string
}

export interface ArtworkStats {
  readonly timeSpentSeconds: number
  readonly strokeCount: number
  readonly undoCount: number
  readonly redoCount: number
}

export type ThreeDOutputMode = 'extruded' | 'layered' | 'voxels'
export type ThreeDGeneratorKind = 'extruded' | 'inflate' | 'lathe' | 'voxels' | 'layered'
export type ThreeDWorkflowMode = 'object' | 'character'
export type ThreeDProjectionSide = 'front-only' | 'both' | 'back-only'
export type ThreeDSurfaceMode = 'vertex' | 'texture'
export type ThreeDInflateCurve = 'sphere' | 'pillow' | 'dome'
export type ThreeDBackFaceMode = 'mirror' | 'solid-edge'
export type ThreeDLayerRole = 'inherit' | 'surface-detail' | 'part' | 'exclude'
export type ThreeDMaterialFinish = 'matte' | 'satin' | 'gloss' | 'metallic'

export interface Layer3DRoleConfig {
  readonly role: ThreeDLayerRole
  readonly zOffset?: number
  readonly depthScale?: number
  readonly generator?: ThreeDGeneratorKind
  readonly targetLayerId?: Id
  readonly projectionSide?: ThreeDProjectionSide
  readonly backSourceLayerId?: Id
  readonly mirrorX?: boolean
  readonly offsetX?: number
  readonly offsetY?: number
  readonly tiltDeg?: number
}

export type BevelMode = 'pixel' | 'smooth'
export type BevelProfile = 'chamfer' | 'rounded' | 'concave' | 'convex' | 'custom'
export type BevelLevelPreset = 'single' | 'double' | 'triple' | 'custom'
export type BevelPreviewQuality = 'draft' | 'balanced' | 'high'
export type BevelTransitionShape = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'step'

export interface BevelCurvePoint {
  readonly t: number
  readonly depth: number
}

export interface BevelLevelConfig {
  readonly id?: string
  readonly width: number
  readonly depth: number
  readonly profile: BevelProfile
  readonly transition: BevelTransitionShape
  readonly segments?: number
}

export interface BevelSettings {
  readonly enabled: boolean
  readonly mode: BevelMode
  readonly levelPreset: BevelLevelPreset
  readonly levelCount: number
  readonly width: number
  readonly depth: number
  readonly segments: number
  readonly profile: BevelProfile
  readonly transition: BevelTransitionShape
  readonly levels: readonly BevelLevelConfig[]
  readonly customCurve?: readonly BevelCurvePoint[]
  readonly previewQuality: BevelPreviewQuality
}

export type CharacterPartKind =
  | 'hat'
  | 'head'
  | 'eyes'
  | 'nose'
  | 'mustache'
  | 'mouth'
  | 'torso'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'leftShoe'
  | 'rightShoe'
  | 'accessory'
  | 'exclude'

export type CharacterPartRole = 'volume' | 'protrusion' | 'surface'
export type CharacterPartForm = 'block' | 'rounded'
export type CharacterReconstructionPreset = 'toy-block' | 'toy-rounded' | 'voxel-hero'

export interface CharacterPartSpec {
  readonly id: string
  readonly kind: CharacterPartKind
  readonly label: string
  readonly bounds: Rect
  readonly role: CharacterPartRole
  readonly form?: CharacterPartForm
  readonly depthRatio?: number
  readonly protrudeZ?: number
  readonly sideColor?: string
  readonly backColor?: string
  readonly sourceLayerId?: Id
  readonly sideSourceLayerId?: Id
  readonly backSourceLayerId?: Id
  readonly enabled?: boolean
}

export interface CharacterMaskCellPatch {
  readonly rect: Rect
  readonly partId: string
}

export interface CharacterReconstructionConfig {
  readonly enabled: boolean
  readonly preset?: CharacterReconstructionPreset
  readonly frontBackSplit?: boolean
  readonly parts: readonly CharacterPartSpec[]
  readonly patches?: readonly CharacterMaskCellPatch[]
}

export interface Project3DSettings {
  readonly mode: ThreeDOutputMode
  readonly generator?: ThreeDGeneratorKind
  readonly workflow?: ThreeDWorkflowMode
  readonly surfaceMode?: ThreeDSurfaceMode
  readonly extrusionDepth: number
  readonly layerSpacing: number
  readonly bevel: boolean
  readonly bevelSettings?: BevelSettings
  readonly finish: ThreeDMaterialFinish
  readonly roughness: number
  readonly metalness: number
  readonly excludePaperBackground?: boolean
  readonly inflateCurve?: ThreeDInflateCurve
  readonly inflateBothSides?: boolean
  readonly inflateSmoothness?: number
  readonly latheSegments?: number
  readonly latheAxisX?: number | null
  readonly backFaceMode?: ThreeDBackFaceMode
  readonly layerRoles?: Readonly<Record<Id, Layer3DRoleConfig>>
  readonly character?: CharacterReconstructionConfig
}

export interface ProjectDocument {
  readonly id: Id
  readonly projectVersion: ProjectFormatVersion
  readonly pixelVersion: PixelRepresentationVersion
  readonly engineVersion: EngineVersion
  readonly legacySourceVersion: LegacySourceVersion | null
  readonly meta: ProjectMeta
  readonly canvas: CanvasSpec
  readonly colorMode: PixelColorMode
  readonly palette: Palette
  readonly rootLayerIds: readonly Id[]
  readonly layers: Readonly<Record<Id, LayerNode>>
  readonly frames: readonly Frame[]
  readonly activeFrameId: Id
  readonly cels: Readonly<Record<Id, Cel>>
  readonly tilesets?: Readonly<Record<Id, TilesetAsset>>
  readonly tilesetSources?: Readonly<Record<Id, TilesetSourceAsset>>
  readonly selection: SelectionState | null
  readonly guides: readonly Guide[]
  readonly symmetry: SymmetryConfig
  readonly textObjects: Readonly<Record<Id, TextObject>>
  readonly stats?: ArtworkStats
  readonly threeD?: Project3DSettings
  readonly effects?: readonly DocumentEffect[]
  readonly volumetric?: VolumetricProjectData
  readonly tilemap?: TilemapProjectData
  readonly slices?: readonly SpriteSlice[]
  readonly grid?: GridConfig
  readonly perspectiveGuides?: PerspectiveGuideConfig
}
