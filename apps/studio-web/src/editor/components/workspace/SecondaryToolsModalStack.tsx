import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import {
  MAX_VOLUMETRIC_SIZE,
  MIN_VOLUMETRIC_SIZE,
  addGuide,
  findCel,
  removeGuide,
  resizeDocument,
  setDocumentEffects,
  setDocumentTileset,
  setGuides,
  updateGuide,
  type ArtworkStats,
  type DocumentEffect,
  type GridConfig,
  type Id,
  type PixelColorMode,
  type ProjectDocument,
  type TilemapLayerConfig,
  type VolumetricDimensions,
  type VolumetricFaceId,
} from '@pxlb/document'
import { reconstructDocumentVolumetric, resizeVolumetricDimensions } from '@pxlb/volumetric'
import { commitWorkingBuffer, type WorkingPixelBuffer } from '@pxlb/engine'
import { canUndo, canRedo, type EditorHistory, type HistoryEditContext } from '../../history'
import type { CommitDocumentOptions } from '../../state/useEditorHistory'
import {
  applySelectionMoveToMaterializedCel,
  bakeDocumentEffectInDocument,
  flipEditorSelectionMask,
  flipWorkingBuffer,
  isBaseLayer,
  isLayerEffectivelyLocked,
  materializeCelForCanvasEdit,
  moveCelBy,
  remapEditorSelectionOnResize,
  resolveColorIndex,
  shiftEditorSelectionMask,
  syncLinkedCelBuffer,
  type BrushMode,
  type BucketOptions,
  type ColorRangeSelectionOptions,
  type DitherPattern,
  type EditorSelection,
  type EditorSnapshot,
  type Point,
  type SelectionShapeType,
  type ShadingMode,
  type ShapeMode,
  type SymmetryGroup,
  type ToolId,
} from '../../model'
import type {
  EyedropperSamplingMode,
  LightingToolOptionsState,
  PersistedTextToolConfig,
} from '../../tools/toolSystem'
import {
  duplicateToolPreset,
  exportToolPresetsJson,
  importToolPresetsJson,
  renameToolPreset,
  resolveToolPresetTarget,
  type ToolPresetScope,
} from '../../tools/toolPresets'
import { canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../../canvasLimits'
import { downloadBlob, exportFilename, pngFilename } from '../../export'
import { decodePxbrBytes, decodePxpcBytes, encodePxbrBytes, encodePxpcBytes } from '../../formats'
import { translateActive } from '../../locale'
import type {
  CustomGridOptions,
  IsometricGridOptions,
  PerspectiveGuideOptions,
} from '../../render'
import {
  applyAutoAntiAliasing,
  applyColorAdjustmentToWorking,
  applyConfigurableOutline,
  applyLevelsToWorking,
  applyOpAcrossFrames,
  captureCustomBrushFromWorking,
  captureCustomObjectFromWorking,
  computeHistogram,
  rasterizeTextToWorking,
  reduceDocumentPalette,
  remapDocumentToPalette,
  replaceColorWithTolerance,
  type CustomBrushStamp,
  type CustomObjectStamp,
  type LevelsChannel,
  type LiquifyMode,
  type PostProcessEffect,
  type TextToolParams,
} from '../../pixquareTools'
import { TextPreviewOverlay } from '../TextPreviewOverlay'
import type { TextPlacementHandler } from '../textPlacement'
import {
  buildTilesetGridCells,
  cleanEmptyTilesInDocument,
  dedupeTilesetInDocument,
  ensureTilesetForTilemapLayer,
  exportTilesetIndividualPngsZipBlob,
  exportTilesetPngBlob,
  exportTilesetPxtsBlob,
  extractUniqueTilesFromWorking,
  importIndividualTileRgbasToDocument,
  importMultipleTilesetsFromPxtsBytes,
  importTilesetFromPxtsBytes,
  importTilesetFromRgba,
  insertTilesetGapInDocument,
  mergeMultipleTilesetsFromPxtsBytes,
  mergeTilesetFromPxtsBytes,
  mergeTilesetsInDocument,
  removeTilesetGapInDocument,
  reorderTileInTileset,
  reorderTilesBySlotsInDocument,
  resolveTilesetOrganization,
  syncTilesetLayoutSlots,
  tilesetTileToExtractedTile,
  updateTilesetOrganizationInDocument,
  type ExtractedTile,
  type TilePlacementMode,
} from '../../tileset'
import { SymmetryPanel } from '../FloatingPanels'
import { ColorPickerModal } from '../ColorPickerModal'
import { closeActiveColorFields, onAnyColorFieldOpen } from '../StudioColorField'
import { GalleryOverlay } from '../GalleryOverlay'
import type { ExportModal as ExportModalType } from '../ExportModal'
import { isThreeDEnabled } from '../../config/featureFlags'
import { normalizeProject3DSettings } from '../../three/settings'
import type { AdditionalToolTab } from '../AdditionalToolsModal'
import type { WandOptions } from '../SelectionOptionsBar'

const ExportModal = lazy(() =>
  import('../ExportModal').then((mod) => ({ default: mod.ExportModal })),
) as unknown as typeof ExportModalType
const AdditionalToolsModal = lazy(() =>
  import('../AdditionalToolsModal').then((mod) => ({ default: mod.AdditionalToolsModal })),
)
import {
  CanvasResizeDialog,
  GuideLinesGridsDialog,
  ProjectPropertiesDialog,
  ToolPresetsPopover,
  type ToolPreset,
} from '../CanvasToolsDialogs'
import {
  TilesetPanel,
  type TileToolMode,
  type TilesetImportRequest,
  type TilesetMergeRequest,
} from '../TilesetPanel'
import {
  DEFAULT_JOYSTICK_POSITION,
  DEFAULT_JOYSTICK_RESET_AFTER,
  DEFAULT_JOYSTICK_SLOTS,
  isJoystickToolAction,
} from '../../config/joystickSlots'
import { HandyJoystick, type JoystickQuickAction } from '../HandyJoystick'
import type { WorkspacePreferences } from '../SettingsModal'
import type { GalleryFolder, SavedProjectEntry } from '../../persistence'
import type { ArtworkBackupSummary } from '../../backups'
import type { TimelapseStorageStats } from '../../timelapseStorage'
import type { MoveSessionState } from '../../interaction/usePointerAndGestureController'
import type {
  ProjectSyncMetadata,
  StorageLocationMode,
  SyncStatusState,
} from '../../storage/storageContracts'

type ExportModalComponentProps = ComponentProps<typeof ExportModalType>

export function computeHistogramBinsForLayer(
  levelsOpen: boolean,
  documentModel: ProjectDocument,
  activeLayerId: Id,
  width: number,
  height: number,
  levelsChannel: LevelsChannel,
  selectionMask: Uint8Array | null,
): number[] {
  if (!levelsOpen) {
    return new Array<number>(256).fill(0)
  }
  const cel = findCel(documentModel, activeLayerId, documentModel.activeFrameId)
  if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
    return new Array<number>(256).fill(0)
  }
  const { working } = materializeCelForCanvasEdit(documentModel, cel)
  return Array.from(
    computeHistogram(
      working,
      width,
      height,
      documentModel,
      levelsChannel,
      isBaseLayer(documentModel, activeLayerId),
      selectionMask,
    ),
  )
}

export function computeActiveTilesetTiles(
  tilesetOpen: boolean,
  activeLayer: ProjectDocument['layers'][Id] | undefined,
  documentModel: ProjectDocument,
  width: number,
  height: number,
): ExtractedTile[] {
  if (!tilesetOpen || activeLayer?.kind !== 'tilemap') {
    return []
  }
  const tileCfg = activeLayer.tilemapConfig ?? {
    tileWidth: 8,
    tileHeight: 8,
    wrapEdges: true,
    syncMatchingTiles: false,
  }
  const persisted = activeLayer.tilesetId
    ? documentModel.tilesets?.[activeLayer.tilesetId]
    : undefined
  if (persisted !== undefined) {
    return persisted.tiles.map((t, idx) =>
      tilesetTileToExtractedTile(t, idx, documentModel, persisted.tileWidth, persisted.tileHeight),
    )
  }
  const cel = findCel(documentModel, activeLayer.id, documentModel.activeFrameId)
  if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return []
  const { working } = materializeCelForCanvasEdit(documentModel, cel)
  return extractUniqueTilesFromWorking(
    working,
    width,
    height,
    tileCfg.tileWidth,
    tileCfg.tileHeight,
    false,
    documentModel,
  )
}

export interface SecondaryToolsModalStackProps {
  readonly documentModel: ProjectDocument
  readonly artworkStats?: ArtworkStats | undefined
  readonly snapshot: EditorSnapshot
  readonly width: number
  readonly height: number
  readonly activeVolumetricFaceId?: VolumetricFaceId | undefined
  readonly isVolumetric?: boolean | undefined
  readonly surfaceWidth?: number | undefined
  readonly surfaceHeight?: number | undefined
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly historyContext?: HistoryEditContext | undefined
  readonly moveSessionRef: MutableRefObject<MoveSessionState | null>
  readonly symmetryOpen: boolean
  readonly setSymmetryOpen: Dispatch<SetStateAction<boolean>>
  readonly symmetryGroups: readonly SymmetryGroup[]
  readonly selectedGroupId: number
  readonly setSelectedGroupId: Dispatch<SetStateAction<number>>
  readonly updateSymmetryGroup: (id: number, patch: Partial<SymmetryGroup>) => void
  readonly addSymmetryGroup: () => void
  readonly removeSymmetryGroup: (id: number) => void
  readonly colorPickerOpen: boolean
  readonly setColorPickerOpen: Dispatch<SetStateAction<boolean>>
  readonly activeColor: string
  readonly previousColor: string
  readonly recentColors: readonly string[]
  readonly activeAlpha: number
  readonly setActiveAlpha: Dispatch<SetStateAction<number>>
  readonly galleryOpen: boolean
  readonly setGalleryOpen: Dispatch<SetStateAction<boolean>>
  readonly galleryEntries: readonly SavedProjectEntry[]
  readonly trashEntries: readonly SavedProjectEntry[]
  readonly galleryFolders: readonly GalleryFolder[]
  readonly activeGalleryFolderId: string | null
  readonly setActiveGalleryFolderId: Dispatch<SetStateAction<string | null>>
  readonly exportModalOpen: boolean
  readonly setExportModalOpen: Dispatch<SetStateAction<boolean>>
  readonly openAdditionalTools: readonly AdditionalToolTab[]
  readonly openAdditionalTool: (tab: AdditionalToolTab) => void
  readonly closeAdditionalTool: (tab: AdditionalToolTab) => void
  readonly levelsChannel: LevelsChannel
  readonly setLevelsChannel: Dispatch<SetStateAction<LevelsChannel>>
  readonly postProcessing: readonly PostProcessEffect[]
  readonly setPostProcessing: Dispatch<SetStateAction<PostProcessEffect[]>>
  readonly onPreviewEffects?: (next: readonly DocumentEffect[] | null) => void
  readonly animationSpeedMultiplier: number
  readonly setAnimationSpeedMultiplier: Dispatch<SetStateAction<number>>
  readonly textToolConfig?: PersistedTextToolConfig | undefined
  readonly onUpdateTextToolConfig?: ((patch: Partial<PersistedTextToolConfig>) => void) | undefined
  readonly onResetTextToolConfig?: (() => void) | undefined
  readonly resizeDialogOpen: boolean
  readonly setResizeDialogOpen: Dispatch<SetStateAction<boolean>>
  readonly guidesDialogOpen: boolean
  readonly setGuidesDialogOpen: Dispatch<SetStateAction<boolean>>
  readonly snapToGuides: boolean
  readonly setSnapToGuides: Dispatch<SetStateAction<boolean>>
  readonly customGrid: CustomGridOptions
  readonly setCustomGrid: Dispatch<SetStateAction<CustomGridOptions>>
  readonly isometricGrid: IsometricGridOptions
  readonly setIsometricGrid: Dispatch<SetStateAction<IsometricGridOptions>>
  readonly gridConfig?: GridConfig | undefined
  readonly onUpdateGridConfig?: ((next: GridConfig) => void) | undefined
  readonly showPixelGrid?: boolean | undefined
  readonly onTogglePixelGrid?: ((val: boolean) => void) | undefined
  readonly pixelSnap?: boolean | undefined
  readonly onTogglePixelSnap?: ((val: boolean) => void) | undefined
  readonly freehandSnap?: boolean | undefined
  readonly onToggleFreehandSnap?: ((val: boolean) => void) | undefined
  readonly gridThreshold?: number | undefined
  readonly onChangeGridThreshold?: ((val: number) => void) | undefined
  readonly perspectiveGuides: PerspectiveGuideOptions
  readonly setPerspectiveGuides: Dispatch<SetStateAction<PerspectiveGuideOptions>>
  readonly onEditPerspectiveGuides?: (() => void) | undefined
  readonly presetsDialogOpen: boolean
  readonly setPresetsDialogOpen: Dispatch<SetStateAction<boolean>>
  readonly projectPropsOpen: boolean
  readonly setProjectPropsOpen: Dispatch<SetStateAction<boolean>>
  readonly uniqueColorCount: number
  readonly syncedFileName?: string | null | undefined
  readonly onConvertColorMode?: ((mode: PixelColorMode) => void) | undefined
  readonly onSyncProjectFile?: (() => void) | undefined
  readonly onSaveProjectCopy?: (() => void) | undefined
  readonly toolPresets: readonly ToolPreset[]
  readonly setToolPresets: Dispatch<SetStateAction<ToolPreset[]>>
  readonly customBrushes: readonly CustomBrushStamp[]
  readonly setCustomBrushes: Dispatch<SetStateAction<CustomBrushStamp[]>>
  readonly activeCustomBrushId: string | null
  readonly setActiveCustomBrushId: Dispatch<SetStateAction<string | null>>
  readonly customObjects: readonly CustomObjectStamp[]
  readonly setCustomObjects: Dispatch<SetStateAction<CustomObjectStamp[]>>
  readonly activeCustomObjectId: string | null
  readonly setActiveCustomObjectId: Dispatch<SetStateAction<string | null>>
  readonly brushSize: number
  readonly setBrushSize: Dispatch<SetStateAction<number>>
  readonly brushOpacity: number
  readonly setBrushOpacity: Dispatch<SetStateAction<number>>
  readonly brushMode: BrushMode
  readonly setBrushMode: Dispatch<SetStateAction<BrushMode>>
  readonly sprayMode: 'size' | 'opacity'
  readonly setSprayMode: Dispatch<SetStateAction<'size' | 'opacity'>>
  readonly sprayIntensity: number
  readonly setSprayIntensity: Dispatch<SetStateAction<number>>
  readonly prefs: WorkspacePreferences
  readonly setPrefs: Dispatch<SetStateAction<WorkspacePreferences>>
  readonly stabilizer: number
  readonly setStabilizer: Dispatch<SetStateAction<number>>
  readonly shapeMode: ShapeMode
  readonly setShapeMode: Dispatch<SetStateAction<ShapeMode>>
  readonly ditherPattern?: DitherPattern
  readonly setDitherPattern?: Dispatch<SetStateAction<DitherPattern>>
  readonly shadingMode?: ShadingMode
  readonly setShadingMode?: Dispatch<SetStateAction<ShadingMode>>
  readonly watercolorMode?: boolean
  readonly setWatercolorMode?: Dispatch<SetStateAction<boolean>>
  readonly strokeAutoAa?: boolean
  readonly setStrokeAutoAa?: Dispatch<SetStateAction<boolean>>
  readonly polygonSides?: number
  readonly setPolygonSides?: Dispatch<SetStateAction<number>>
  readonly polygonCornerRadius?: number
  readonly setPolygonCornerRadius?: Dispatch<SetStateAction<number>>
  readonly eyedropperSamplingMode?: EyedropperSamplingMode
  readonly setEyedropperSamplingMode?: Dispatch<SetStateAction<EyedropperSamplingMode>>
  readonly shapePerfectRatio?: boolean | undefined
  readonly setShapePerfectRatio?: Dispatch<SetStateAction<boolean>> | undefined
  readonly shapeCenterOrigin?: boolean | undefined
  readonly setShapeCenterOrigin?: Dispatch<SetStateAction<boolean>> | undefined
  readonly perfectAngle?: boolean | undefined
  readonly setPerfectAngle?: Dispatch<SetStateAction<boolean>> | undefined
  readonly lineCurveMode?: boolean | undefined
  readonly setLineCurveMode?: Dispatch<SetStateAction<boolean>> | undefined
  readonly liquifyMode?: LiquifyMode | undefined
  readonly setLiquifyMode?: Dispatch<SetStateAction<LiquifyMode>> | undefined
  readonly selectionType?: SelectionShapeType | undefined
  readonly setSelectionType?: Dispatch<SetStateAction<SelectionShapeType>> | undefined
  readonly bucketOptions?: BucketOptions | undefined
  readonly setBucketOptions?: Dispatch<SetStateAction<BucketOptions>> | undefined
  readonly wandOptions?: WandOptions | undefined
  readonly setWandOptions?: Dispatch<SetStateAction<WandOptions>> | undefined
  readonly colorRangeOptions?: ColorRangeSelectionOptions | undefined
  readonly setColorRangeOptions?: Dispatch<SetStateAction<ColorRangeSelectionOptions>> | undefined
  readonly lightingToolOptions?: LightingToolOptionsState | undefined
  readonly setLightingToolOptions?: Dispatch<SetStateAction<LightingToolOptionsState>> | undefined
  readonly rotAngleDeg?: number | undefined
  readonly setRotAngleDeg?: Dispatch<SetStateAction<number>> | undefined
  readonly onSaveToolPreset?: ((name: string, scope: ToolPresetScope) => void) | undefined
  readonly onApplyToolPreset?: ((preset: ToolPreset) => void) | undefined
  readonly tilesetOpen: boolean
  readonly setTilesetOpen: Dispatch<SetStateAction<boolean>>
  readonly tilesetTiles: readonly ExtractedTile[]
  readonly activeTile: ExtractedTile | null
  readonly setActiveTile: Dispatch<SetStateAction<ExtractedTile | null>>
  readonly selectedTileIds: readonly string[]
  readonly setSelectedTileIds: Dispatch<SetStateAction<string[]>>
  readonly tilePlacementMode: TilePlacementMode
  readonly setTilePlacementMode: Dispatch<SetStateAction<TilePlacementMode>>
  readonly tileToolMode: TileToolMode
  readonly setTileToolMode: Dispatch<SetStateAction<TileToolMode>>
  readonly autoNewTiles: boolean
  readonly setAutoNewTiles: Dispatch<SetStateAction<boolean>>
  readonly handyJoystickOpen: boolean
  readonly setHandyJoystickOpen: Dispatch<SetStateAction<boolean>>
  readonly onOpenJoystickConfigure?: (() => void) | undefined
  readonly tool: ToolId
  readonly zoom: number
  readonly renderedZoom: number
  readonly pan: Point
  readonly canvasRotation: number
  readonly selection: EditorSelection | null
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly notify: (message: string) => void
  readonly selectColor: (hex: string) => void
  readonly selectTool: (tool: ToolId) => void
  readonly commitDocument: (
    next: EditorSnapshot | ProjectDocument,
    label: string,
    options?: CommitDocumentOptions,
  ) => void
  readonly findActiveCel: (snap: EditorSnapshot) => ReturnType<typeof findCel>
  readonly applyCelOperation: (
    label: string,
    op: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: {
      readonly clearOffCanvas?: boolean
      readonly commitOptions?: CommitDocumentOptions
    },
  ) => boolean | void
  readonly handleUndo: () => void
  readonly handleRedo: () => void
  readonly fitView: () => void
  readonly computeFitZoom: (w: number, h: number) => number
  readonly applyImmediateZoomPan: (nextZoom: number, nextPan: Point, nextRotation?: number) => void
  readonly handleOpenSavedProject: (entry: SavedProjectEntry) => void
  readonly handleRestoreArtworkBackup: (projectId: string, backupId: string) => void
  readonly artworkBackupSummaries: readonly ArtworkBackupSummary[]
  readonly handleDeleteGalleryProject: (id: Id) => void
  readonly handleDuplicateGalleryProject: (id: Id) => void
  readonly handleRenameGalleryProject: (id: Id, title: string) => void
  readonly handleRestoreTrashProject: (id: Id) => void
  readonly handlePermanentDeleteTrashProject: (id: Id) => void
  readonly handleEmptyTrashProjects: () => void
  readonly handleCreateGalleryFolder: (name: string, parentId?: string | null) => void
  readonly handleRenameGalleryFolder: (folderId: string, nextName: string) => void
  readonly handleDeleteGalleryFolder: (folderId: string) => void
  readonly handleMoveProjectToFolder: (projectId: string, targetFolderId: string | null) => void
  readonly handleMoveGalleryFolder: (folderId: string, targetParentId: string | null) => void
  readonly createFreshDocument: (
    title: string,
    w: number,
    h: number,
    presetId?: string,
    colorMode?: PixelColorMode,
  ) => void
  readonly handleOpenProjectFile: (file: File) => void
  readonly handleDropImageAsArtwork: (file: File) => void
  readonly handleUpdateTilemapConfig: (layerId: Id, cfg: TilemapLayerConfig) => void
  readonly handleExportScaledPng: ExportModalComponentProps['onExportPng']
  readonly handleExportSpriteSheet: ExportModalComponentProps['onExportSpriteSheet']
  readonly handleExportGif: ExportModalComponentProps['onExportGif']
  readonly handleExportTimelapseVideo?: ExportModalComponentProps['onExportTimelapseVideo']
  readonly handleExportProjectJson: ExportModalComponentProps['onExportProjectJson']
  readonly handleExportProjectPackage?: () => void
  readonly handleExportGameReadyZip?: () => Promise<void> | void
  readonly handleExportPxtl: () => Promise<void> | void
  readonly timelapseStats?: TimelapseStorageStats
  readonly handleClearAllTimelapse?: () => void
  readonly handleClearProjectTimelapse?: (projectId: string) => void
  readonly handleImportPxtlBytes: (bytes: Uint8Array) => void
  readonly handleImportProjectJson: ExportModalComponentProps['onImportProjectJson']
  readonly handleExportPx: NonNullable<ExportModalComponentProps['onExportPx']>
  readonly handleExportAseprite: NonNullable<ExportModalComponentProps['onExportAseprite']>
  readonly handleExportPsd: NonNullable<ExportModalComponentProps['onExportPsd']>
  readonly handleExportGlb?: ExportModalComponentProps['onExportGlb']
  readonly handleExportActiveLayerPng: () => Promise<void> | void
  readonly handleImportPxBytes: NonNullable<ExportModalComponentProps['onImportPxBytes']>
  readonly handleImportSpriteSheet: NonNullable<ExportModalComponentProps['onImportSpriteSheet']>
  readonly driveConnectionState?: import('../../storage/storageContracts').DriveConnectionState
  readonly driveConnectionReason?: string | null
  readonly driveNeedsAuth?: boolean
  readonly driveUserEmail?: string | null
  readonly driveSyncStatus?: SyncStatusState
  readonly driveSigningIn?: boolean
  readonly syncMetaByProject?: Readonly<Record<string, ProjectSyncMetadata>>
  readonly cloudConflictProjectId?: string | null
  readonly onChangeStorageLocation?: (next: StorageLocationMode) => void
  readonly onSignInDrive?: () => void
  readonly onReconnectDrive?: () => void
  readonly onSwitchDriveAccount?: () => void
  readonly onSignOutDrive?: () => void
  readonly onSyncDriveNow?: () => void
}

export function SecondaryToolsModalStack({
  documentModel,
  artworkStats,
  snapshot,
  width,
  height,
  activeVolumetricFaceId = 'front',
  isVolumetric = false,
  surfaceWidth,
  surfaceHeight,
  historyRef,
  historyContext = '2d',
  moveSessionRef,
  symmetryOpen,
  setSymmetryOpen,
  symmetryGroups,
  selectedGroupId,
  setSelectedGroupId,
  updateSymmetryGroup,
  addSymmetryGroup,
  removeSymmetryGroup,
  colorPickerOpen,
  setColorPickerOpen,
  activeColor,
  previousColor,
  recentColors,
  activeAlpha,
  setActiveAlpha,
  galleryOpen,
  setGalleryOpen,
  galleryEntries,
  trashEntries,
  galleryFolders,
  activeGalleryFolderId,
  setActiveGalleryFolderId,
  exportModalOpen,
  setExportModalOpen,
  openAdditionalTools,
  openAdditionalTool,
  closeAdditionalTool,
  levelsChannel,
  setLevelsChannel,
  postProcessing,
  setPostProcessing,
  onPreviewEffects,
  animationSpeedMultiplier,
  setAnimationSpeedMultiplier,
  textToolConfig,
  onUpdateTextToolConfig,
  onResetTextToolConfig,
  resizeDialogOpen,
  setResizeDialogOpen,
  guidesDialogOpen,
  setGuidesDialogOpen,
  snapToGuides,
  setSnapToGuides,
  customGrid,
  setCustomGrid,
  isometricGrid,
  setIsometricGrid,
  gridConfig,
  onUpdateGridConfig,
  showPixelGrid,
  onTogglePixelGrid,
  pixelSnap,
  onTogglePixelSnap,
  freehandSnap,
  onToggleFreehandSnap,
  gridThreshold,
  onChangeGridThreshold,
  perspectiveGuides,
  setPerspectiveGuides,
  onEditPerspectiveGuides,
  presetsDialogOpen,
  setPresetsDialogOpen,
  projectPropsOpen,
  setProjectPropsOpen,
  uniqueColorCount,
  syncedFileName = null,
  onConvertColorMode,
  onSyncProjectFile,
  onSaveProjectCopy,
  toolPresets,
  setToolPresets,
  customBrushes,
  setCustomBrushes,
  activeCustomBrushId,
  setActiveCustomBrushId,
  customObjects,
  setCustomObjects,
  activeCustomObjectId,
  setActiveCustomObjectId,
  brushSize,
  setBrushSize,
  brushOpacity,
  setBrushOpacity,
  brushMode,
  setBrushMode,
  sprayMode,
  setSprayMode,
  sprayIntensity,
  setSprayIntensity,
  prefs,
  setPrefs,
  stabilizer,
  setStabilizer,
  shapeMode,
  setShapeMode,
  ditherPattern,
  setDitherPattern,
  shadingMode,
  setShadingMode,
  watercolorMode,
  setWatercolorMode,
  strokeAutoAa,
  setStrokeAutoAa,
  polygonSides,
  setPolygonSides,
  polygonCornerRadius,
  setPolygonCornerRadius,
  eyedropperSamplingMode,
  setEyedropperSamplingMode,
  shapePerfectRatio,
  setShapePerfectRatio,
  shapeCenterOrigin,
  setShapeCenterOrigin,
  perfectAngle,
  setPerfectAngle,
  lineCurveMode,
  setLineCurveMode,
  liquifyMode,
  setLiquifyMode,
  selectionType,
  setSelectionType,
  bucketOptions,
  setBucketOptions,
  wandOptions,
  setWandOptions,
  colorRangeOptions,
  setColorRangeOptions,
  lightingToolOptions,
  setLightingToolOptions,
  rotAngleDeg,
  setRotAngleDeg,
  onSaveToolPreset,
  onApplyToolPreset,
  tilesetOpen,
  setTilesetOpen,
  tilesetTiles,
  activeTile,
  setActiveTile,
  selectedTileIds,
  setSelectedTileIds,
  tilePlacementMode,
  setTilePlacementMode,
  tileToolMode,
  setTileToolMode,
  autoNewTiles,
  setAutoNewTiles,
  handyJoystickOpen,
  setHandyJoystickOpen,
  onOpenJoystickConfigure,
  tool,
  zoom,
  renderedZoom,
  pan,
  canvasRotation,
  selection,
  setSelection,
  notify,
  selectColor,
  selectTool,
  commitDocument,
  findActiveCel,
  applyCelOperation,
  handleUndo,
  handleRedo,
  fitView,
  computeFitZoom,
  applyImmediateZoomPan,
  handleOpenSavedProject,
  handleRestoreArtworkBackup,
  artworkBackupSummaries,
  handleDeleteGalleryProject,
  handleDuplicateGalleryProject,
  handleRenameGalleryProject,
  handleRestoreTrashProject,
  handlePermanentDeleteTrashProject,
  handleEmptyTrashProjects,
  handleCreateGalleryFolder,
  handleRenameGalleryFolder,
  handleDeleteGalleryFolder,
  handleMoveProjectToFolder,
  handleMoveGalleryFolder,
  createFreshDocument,
  handleOpenProjectFile,
  handleDropImageAsArtwork,
  handleUpdateTilemapConfig,
  handleExportScaledPng,
  handleExportSpriteSheet,
  handleExportGif,
  handleExportTimelapseVideo,
  handleExportProjectJson,
  handleExportProjectPackage,
  handleExportGameReadyZip,
  handleExportPxtl,
  timelapseStats,
  handleClearAllTimelapse,
  handleClearProjectTimelapse,
  handleImportPxtlBytes,
  handleImportProjectJson,
  handleExportPx,
  handleExportAseprite,
  handleExportPsd,
  handleExportGlb,
  handleExportActiveLayerPng,
  handleImportPxBytes,
  handleImportSpriteSheet,
  driveConnectionState,
  driveConnectionReason,
  driveNeedsAuth,
  driveUserEmail,
  driveSyncStatus,
  driveSigningIn,
  syncMetaByProject,
  cloudConflictProjectId,
  onChangeStorageLocation,
  onSignInDrive,
  onReconnectDrive,
  onSwitchDriveAccount,
  onSignOutDrive,
  onSyncDriveNow,
}: SecondaryToolsModalStackProps) {
  const activeLayer = documentModel.layers[snapshot.activeLayerId]
  const joystickRevertRef = useRef<(() => void) | null>(null)
  const [additionalToolsMounted, setAdditionalToolsMounted] = useState(
    () => openAdditionalTools.length > 0,
  )
  useEffect(() => {
    if (openAdditionalTools.length > 0) {
      setAdditionalToolsMounted(true)
    }
  }, [openAdditionalTools.length])
  const [exportModalMounted, setExportModalMounted] = useState(() => exportModalOpen)
  useEffect(() => {
    if (exportModalOpen) {
      setExportModalMounted(true)
    }
  }, [exportModalOpen])
  const tilesetOrg = useMemo(
    () => resolveTilesetOrganization(documentModel, activeLayer?.id),
    [documentModel, activeLayer?.id],
  )
  const volumetricSummary = useMemo(() => {
    const vol = documentModel.volumetric
    if (!vol) return null
    const voxelCount = vol.voxelModel
      ? Object.values(vol.voxelModel.chunks).reduce((sum, c) => sum + c.nonEmptyCount, 0)
      : 0
    return {
      width: vol.dimensions.width,
      height: vol.dimensions.height,
      depth: vol.dimensions.depth,
      voxelCount,
    }
  }, [documentModel.volumetric])

  const histogramBins = useMemo(
    () =>
      computeHistogramBinsForLayer(
        openAdditionalTools.includes('levels'),
        documentModel,
        snapshot.activeLayerId,
        width,
        height,
        levelsChannel,
        selection?.mask ?? null,
      ),
    [
      openAdditionalTools,
      documentModel,
      snapshot.activeLayerId,
      width,
      height,
      levelsChannel,
      selection,
    ],
  )
  const [textPreview, setTextPreview] = useState<TextToolParams | null>(null)
  const textPlacementRef = useRef<TextPlacementHandler | null>(null)

  const engageJoystick = (act: JoystickQuickAction, resetAfter: boolean) => {
    joystickRevertRef.current = null
    const remember = (revert: () => void) => {
      if (resetAfter) joystickRevertRef.current = revert
    }
    if (act === 'undo') {
      if (!canUndo(historyRef.current, historyContext)) return
      handleUndo()
      remember(handleRedo)
      return
    }
    if (act === 'redo') {
      if (!canRedo(historyRef.current, historyContext)) return
      handleRedo()
      remember(handleUndo)
      return
    }
    if (isJoystickToolAction(act)) {
      const previous = tool
      selectTool(act)
      remember(() => selectTool(previous))
      return
    }
    if (act === 'fit-view') {
      const previousZoom = zoom
      const previousPan = pan
      const previousRotation = canvasRotation
      fitView()
      remember(() => applyImmediateZoomPan(previousZoom, previousPan, previousRotation))
      return
    }
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const horizontal = act === 'flip-h'
    const activeSel = selection
    const nextSel =
      activeSel !== null
        ? flipEditorSelectionMask(activeSel, horizontal ? 'horizontal' : 'vertical')
        : null
    const ok = applyCelOperation(
      horizontal ? translateActive('hud.extra.flipCelH') : translateActive('hud.extra.flipCelV'),
      (w, doc) =>
        flipWorkingBuffer(
          w,
          width,
          height,
          horizontal ? 'horizontal' : 'vertical',
          doc.palette,
          activeSel?.rect ?? null,
          activeSel?.mask ?? null,
        ),
      activeSel !== null
        ? { commitOptions: { beforeSelection: activeSel, afterSelection: nextSel } }
        : undefined,
    )
    if (ok !== false && activeSel !== null) {
      setSelection(nextSel)
    }
    remember(handleUndo)
  }

  useEffect(() => {
    if (colorPickerOpen) {
      closeActiveColorFields()
    }
  }, [colorPickerOpen])

  useEffect(() => {
    return onAnyColorFieldOpen(() => {
      setColorPickerOpen(false)
    })
  }, [setColorPickerOpen])

  return (
    <>
      <SymmetryPanel
        open={symmetryOpen}
        groups={[...symmetryGroups]}
        selectedGroupId={selectedGroupId}
        canvasWidth={width}
        canvasHeight={height}
        onSelectGroup={setSelectedGroupId}
        onUpdateGroup={updateSymmetryGroup}
        onAddGroup={addSymmetryGroup}
        onRemoveGroup={removeSymmetryGroup}
        onClose={() => setSymmetryOpen(false)}
      />

      <ColorPickerModal
        open={colorPickerOpen}
        color={activeColor}
        activeAlpha={activeAlpha}
        supportsAlpha={documentModel.colorMode === 'rgba8'}
        colorMode={documentModel.colorMode}
        previousColor={previousColor}
        recentColors={[...recentColors]}
        paletteColors={documentModel.palette.colors}
        onChange={selectColor}
        onAlphaChange={setActiveAlpha}
        onSelectPresetPaletteMatch={selectColor}
        onClose={() => setColorPickerOpen(false)}
      />

      <GalleryOverlay
        open={galleryOpen}
        entries={[...galleryEntries]}
        trashEntries={[...trashEntries]}
        folders={[...galleryFolders]}
        currentFolderId={activeGalleryFolderId}
        activeDocumentId={documentModel.id}
        onClose={() => setGalleryOpen(false)}
        onChangeFolder={setActiveGalleryFolderId}
        onCreateFolder={handleCreateGalleryFolder}
        onRenameFolder={handleRenameGalleryFolder}
        onDeleteFolder={handleDeleteGalleryFolder}
        onMoveProjectToFolder={handleMoveProjectToFolder}
        onMoveFolder={handleMoveGalleryFolder}
        onOpenProject={handleOpenSavedProject}
        artworkBackups={artworkBackupSummaries}
        onRestoreBackup={handleRestoreArtworkBackup}
        {...(timelapseStats !== undefined ? { timelapseStats } : {})}
        {...(handleClearAllTimelapse !== undefined
          ? { onClearTimelapseStorage: handleClearAllTimelapse }
          : {})}
        {...(handleClearProjectTimelapse !== undefined
          ? { onClearProjectTimelapse: handleClearProjectTimelapse }
          : {})}
        onDeleteProject={handleDeleteGalleryProject}
        onDuplicateProject={handleDuplicateGalleryProject}
        onRenameProject={handleRenameGalleryProject}
        onRestoreTrash={handleRestoreTrashProject}
        onPermanentDeleteTrash={handlePermanentDeleteTrashProject}
        onEmptyTrash={handleEmptyTrashProjects}
        onCreateNew={(t, w, h, p, cm) => createFreshDocument(t, w, h, p, cm ?? 'indexed8')}
        onOpenProjectFile={handleOpenProjectFile}
        onDropImageFile={handleDropImageAsArtwork}
        storageLocation={prefs.storageLocation ?? 'device'}
        {...(onChangeStorageLocation !== undefined ? { onChangeStorageLocation } : {})}
        {...(driveConnectionState !== undefined ? { driveConnectionState } : {})}
        {...(driveConnectionReason !== undefined ? { driveConnectionReason } : {})}
        {...(driveNeedsAuth !== undefined ? { driveNeedsAuth } : {})}
        {...(driveUserEmail !== undefined ? { driveUserEmail } : {})}
        {...(driveSyncStatus !== undefined ? { driveSyncStatus } : {})}
        {...(driveSigningIn !== undefined ? { driveSigningIn } : {})}
        {...(syncMetaByProject !== undefined ? { syncMetaByProject } : {})}
        {...(cloudConflictProjectId !== undefined ? { cloudConflictProjectId } : {})}
        {...(onSignInDrive !== undefined ? { onSignInDrive } : {})}
        {...(onReconnectDrive !== undefined ? { onReconnectDrive } : {})}
        {...(onSwitchDriveAccount !== undefined ? { onSwitchDriveAccount } : {})}
        {...(onSignOutDrive !== undefined ? { onSignOutDrive } : {})}
        {...(onSyncDriveNow !== undefined ? { onSyncDriveNow } : {})}
      />

      {exportModalMounted ? (
        <Suspense fallback={null}>
          <ExportModal
            key={documentModel.id}
            open={exportModalOpen}
            docTitle={documentModel.meta.title}
            docWidth={width}
            docHeight={height}
            frameCount={documentModel.frames.length}
            selection={selection}
            onClose={() => setExportModalOpen(false)}
            onExportPng={(opts) => void handleExportScaledPng(opts)}
            onExportSpriteSheet={(opts) => void handleExportSpriteSheet(opts)}
            onExportGif={handleExportGif}
            {...(handleExportTimelapseVideo !== undefined
              ? { onExportTimelapseVideo: handleExportTimelapseVideo }
              : {})}
            onExportProjectJson={handleExportProjectJson}
            {...(handleExportProjectPackage !== undefined
              ? { onExportManifest: handleExportProjectPackage }
              : {})}
            {...(handleExportGameReadyZip !== undefined
              ? { onExportGameReadyZip: handleExportGameReadyZip }
              : {})}
            onExportPxtl={handleExportPxtl}
            timelapseFrameCount={timelapseStats?.byProjectId[documentModel.id]?.frameCount ?? 0}
            timelapseByteLength={timelapseStats?.byProjectId[documentModel.id]?.byteLength ?? 0}
            onImportPxtlBytes={handleImportPxtlBytes}
            onImportProjectJson={handleImportProjectJson}
            onExportPx={handleExportPx}
            onExportAseprite={handleExportAseprite}
            onExportPsd={handleExportPsd}
            {...(isThreeDEnabled()
              ? { threeDSettings: normalizeProject3DSettings(documentModel.threeD) }
              : {})}
            {...(volumetricSummary !== null ? { volumetricSummary } : {})}
            {...(isThreeDEnabled() && handleExportGlb !== undefined
              ? { onExportGlb: handleExportGlb }
              : {})}
            onExportActiveLayerPng={() => void handleExportActiveLayerPng()}
            onImportPxBytes={handleImportPxBytes}
            onImportSpriteSheet={handleImportSpriteSheet}
          />
        </Suspense>
      ) : null}

      {additionalToolsMounted ? (
        <Suspense fallback={null}>
          <AdditionalToolsModal
        activeColor={activeColor}
        secondaryColor={previousColor}
        paletteColors={documentModel.palette.colors}
        recentColors={recentColors}
        docWidth={width}
        docHeight={height}
        documentId={documentModel.id}
        layers={Object.values(documentModel.layers)}
        activeLayerId={snapshot.activeLayerId}
        documentEffects={documentModel.effects ?? []}
        histogramBins={histogramBins}
        levelsChannel={levelsChannel}
        postProcessing={[...postProcessing]}
        animationSpeedMultiplier={animationSpeedMultiplier}
        hasSelection={selection !== null}
        textToolConfig={textToolConfig}
        onUpdateTextToolConfig={onUpdateTextToolConfig}
        onResetTextToolConfig={onResetTextToolConfig}
        openTabs={openAdditionalTools}
        onActivateTab={openAdditionalTool}
        onCloseTab={closeAdditionalTool}
        onChangeLevelsChannel={setLevelsChannel}
        onApplyColorReplace={(opts) => {
          if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const res = applyOpAcrossFrames(
            documentModel,
            snapshot.activeLayerId,
            opts.allFrames,
            (w, d, isBase) =>
              replaceColorWithTolerance(
                w,
                width,
                height,
                opts.fromHex,
                opts.toHex,
                opts.tolerance,
                d,
                isBase,
                selection?.mask ?? null,
              ),
          )
          if (res.changed) commitDocument(res.document, translateActive('addTools.tab.replace'))
          else notify(translateActive('msg.noMatchingPixels'))
        }}
        onApplyColorAdjustment={(params, allFrames) => {
          if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const res = applyOpAcrossFrames(
            documentModel,
            snapshot.activeLayerId,
            allFrames,
            (w, d, isBase) =>
              applyColorAdjustmentToWorking(
                w,
                width,
                height,
                d,
                params,
                isBase,
                selection?.mask ?? null,
              ),
          )
          if (res.changed) commitDocument(res.document, translateActive('msg.colorAdjustCommit'))
          else notify(translateActive('msg.noPixelsAdjusted'))
        }}
        onApplyLevels={(params, allFrames) => {
          if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const res = applyOpAcrossFrames(
            documentModel,
            snapshot.activeLayerId,
            allFrames,
            (w, d, isBase) =>
              applyLevelsToWorking(
                w,
                width,
                height,
                d,
                params,
                isBase,
                selection?.mask ?? null,
              ),
          )
          if (res.changed) commitDocument(res.document, translateActive('msg.levelsAdjustCommit'))
          else notify(translateActive('msg.noPixelsAdjusted'))
        }}
        onApplyOutline={(cfg, allFrames) => {
          if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const res = applyOpAcrossFrames(
            documentModel,
            snapshot.activeLayerId,
            allFrames,
            (w, d, isBase) =>
              applyConfigurableOutline(
                w,
                width,
                height,
                d,
                cfg,
                isBase,
                selection?.mask ?? null,
              ),
          )
          if (res.changed) {
            commitDocument(
              res.document,
              translateActive('msg.outlineCommit', {
                corners: cfg.corners,
                alignment: cfg.alignment,
              }),
            )
          } else {
            notify(translateActive('msg.noPixelsOutlined'))
          }
        }}
        onTextPreview={setTextPreview}
        placementRef={textPlacementRef}
        onApplyText={(params) => {
          const current = historyRef.current.present
          if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const cel = findActiveCel(current)
          if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
            return
          }
          const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
          const res = rasterizeTextToWorking(
            working,
            current.document,
            params,
            isBaseLayer(current.document, current.activeLayerId),
            selection?.mask ?? null,
          )
          if (res.changed) {
            commitDocument(
              syncLinkedCelBuffer(res.document, cel.id, commitWorkingBuffer(working), {
                offsetX: 0,
                offsetY: 0,
                offCanvasPixels: preservedOffCanvas,
              }),
              translateActive('msg.rasterizedTextCommit', {
                text: params.text.slice(0, 16),
              }),
            )
            closeAdditionalTool('text')
          } else {
            notify(translateActive('msg.textNoVisiblePixels'))
          }
        }}
        onApplyAutoAa={(corners, intensity, allFrames) => {
          if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const res = applyOpAcrossFrames(
            documentModel,
            snapshot.activeLayerId,
            allFrames,
            (w, d, isBase) =>
              applyAutoAntiAliasing(
                w,
                width,
                height,
                d,
                { corners, intensity },
                isBase,
                selection?.mask ?? null,
              ),
          )
          if (res.changed) commitDocument(res.document, translateActive('msg.autoAaCommit'))
          else notify(translateActive('msg.noJaggedCorners'))
        }}
        onApplyColorRemap={(colors, targetCount) => {
          const target =
            targetCount > 0 ? reduceDocumentPalette(documentModel, targetCount) : documentModel
          commitDocument(
            remapDocumentToPalette(target, colors),
            translateActive('msg.remappedPaletteCommit'),
          )
        }}
        onSelectColor={selectColor}
        onAppendPaletteColors={(extra, label) => {
          let doc = documentModel
          for (const hex of extra) {
            const res = resolveColorIndex(doc, hex)
            if (res !== null) doc = res.document
          }
          commitDocument(doc, label)
        }}
        onCommitEffects={(next, label) => {
          onPreviewEffects?.(null)
          const latestDoc = historyRef.current.present.document
          commitDocument(setDocumentEffects(latestDoc, next), label)
        }}
        onBakeEffect={(effectId) => {
          onPreviewEffects?.(null)
          const latestDoc = historyRef.current.present.document
          const baked = bakeDocumentEffectInDocument(
            latestDoc,
            effectId,
            snapshot.activeLayerId,
            selection?.mask ?? null,
          )
          if (baked !== null) {
            commitDocument(baked, translateActive('fx.commit.baked'))
          }
        }}
        {...(onPreviewEffects ? { onPreviewEffects } : {})}
        onUpdatePostProcessing={(next) => setPostProcessing([...next])}
        onChangeAnimationSpeed={setAnimationSpeedMultiplier}
        onBakeAnimationSpeed={(mult) => {
          const nextFrames = documentModel.frames.map((f) => ({
            ...f,
            durationMs: Math.max(
              20,
              Math.min(5000, Math.round(f.durationMs / Math.max(0.2, mult))),
            ),
          }))
          commitDocument(
            { ...documentModel, frames: nextFrames },
            translateActive('msg.bakedAnimSpeedCommit', { mult }),
          )
          setAnimationSpeedMultiplier(1)
        }}
      />
        </Suspense>
      ) : null}

      <CanvasResizeDialog
        open={resizeDialogOpen}
        isVolumetric={Boolean(isVolumetric && documentModel.volumetric)}
        currentWidth={isVolumetric && documentModel.volumetric ? (surfaceWidth ?? width) : width}
        currentHeight={isVolumetric && documentModel.volumetric ? (surfaceHeight ?? height) : height}
        onApply={(opts) => {
          if (isVolumetric && documentModel.volumetric) {
            const vol = documentModel.volumetric
            const currDims = vol.dimensions
            let nextDims: VolumetricDimensions
            switch (activeVolumetricFaceId) {
              case 'front':
              case 'back':
                nextDims = { width: opts.width, height: opts.height, depth: currDims.depth }
                break
              case 'right':
              case 'left':
                nextDims = { width: currDims.width, height: opts.height, depth: opts.width }
                break
              case 'top':
              case 'bottom':
                nextDims = { width: opts.width, height: currDims.height, depth: opts.height }
                break
            }
            if (
              nextDims.width < MIN_VOLUMETRIC_SIZE ||
              nextDims.width > MAX_VOLUMETRIC_SIZE ||
              nextDims.height < MIN_VOLUMETRIC_SIZE ||
              nextDims.height > MAX_VOLUMETRIC_SIZE ||
              nextDims.depth < MIN_VOLUMETRIC_SIZE ||
              nextDims.depth > MAX_VOLUMETRIC_SIZE
            ) {
              notify(canvasLimitMessage(MAX_VOLUMETRIC_SIZE))
              return
            }
            const resizedVol = resizeVolumetricDimensions(
              vol,
              nextDims,
              documentModel.palette.id,
              undefined,
              'bottom-center',
            )
            const baseNextDoc: ProjectDocument = {
              ...documentModel,
              meta: { ...documentModel.meta, updatedAt: new Date().toISOString() },
              volumetric: resizedVol,
            }
            const finalDoc = !resizedVol.sync.hasManual3DEdits
              ? reconstructDocumentVolumetric(baseNextDoc)
              : baseNextDoc
            commitDocument(
              finalDoc,
              translateActive('msg.resizedCanvasCommit', { w: opts.width, h: opts.height }),
              { beforeSelection: selection, afterSelection: null },
            )
            setSelection(null)
            applyImmediateZoomPan(computeFitZoom(opts.width, opts.height), { x: 0, y: 0 })
            setResizeDialogOpen(false)
            return
          }
          const maxEdge = currentMaxCanvasEdge()
          if (!canvasSizeWithinLimit(opts.width, opts.height, maxEdge)) {
            notify(canvasLimitMessage(maxEdge))
            return
          }
          const nextDoc = resizeDocument(documentModel, opts)
          const remappedSel =
            selection !== null
              ? remapEditorSelectionOnResize(selection, opts.width, opts.height, opts)
              : null
          commitDocument(
            nextDoc,
            translateActive('msg.resizedCanvasCommit', { w: opts.width, h: opts.height }),
            { beforeSelection: selection, afterSelection: remappedSel },
          )
          setSelection(remappedSel)
          applyImmediateZoomPan(computeFitZoom(opts.width, opts.height), { x: 0, y: 0 })
          setResizeDialogOpen(false)
        }}
        onClose={() => setResizeDialogOpen(false)}
      />

      <GuideLinesGridsDialog
        open={guidesDialogOpen}
        docWidth={width}
        docHeight={height}
        guides={documentModel.guides}
        snapToGuides={snapToGuides}
        customGrid={customGrid}
        isometricGrid={isometricGrid}
        gridConfig={gridConfig}
        showPixelGrid={showPixelGrid}
        pixelSnap={pixelSnap}
        freehandSnap={freehandSnap}
        gridThreshold={gridThreshold}
        perspectiveGuides={perspectiveGuides}
        onToggleSnapToGuides={setSnapToGuides}
        onAddGuide={(orientation, position) => {
          commitDocument(
            addGuide(documentModel, orientation, position),
            translateActive('msg.addedGuideCommit', {
              orientation:
                orientation === 'horizontal'
                  ? translateActive('msg.dirHorizontal')
                  : translateActive('msg.dirVertical'),
              position,
            }),
          )
        }}
        onUpdateGuide={(id, position) => {
          commitDocument(
            updateGuide(documentModel, id, position),
            translateActive('msg.addedGuideCommit', {
              orientation:
                documentModel.guides.find((g) => g.id === id)?.orientation === 'horizontal'
                  ? translateActive('msg.dirHorizontal')
                  : translateActive('msg.dirVertical'),
              position,
            }),
          )
        }}
        onRemoveGuide={(id) => {
          commitDocument(removeGuide(documentModel, id), translateActive('msg.removedGuideCommit'))
        }}
        onReplaceGuides={(nextGuides, label) => {
          commitDocument(setGuides(documentModel, nextGuides), label ?? translateActive('guides.presets'))
        }}
        onUpdateCustomGrid={setCustomGrid}
        onUpdateIsometricGrid={setIsometricGrid}
        onUpdateGridConfig={onUpdateGridConfig}
        onTogglePixelGrid={onTogglePixelGrid}
        onTogglePixelSnap={onTogglePixelSnap}
        onToggleFreehandSnap={onToggleFreehandSnap}
        onChangeGridThreshold={onChangeGridThreshold}
        onUpdatePerspectiveGuides={setPerspectiveGuides}
        onEditPerspectiveGuides={onEditPerspectiveGuides}
        onClose={() => setGuidesDialogOpen(false)}
      />

      <ToolPresetsPopover
        open={presetsDialogOpen}
        activeTool={tool}
        documentId={documentModel.id}
        presets={[...toolPresets]}
        customBrushes={[...customBrushes]}
        activeCustomBrushId={activeCustomBrushId}
        customObjects={[...customObjects]}
        activeCustomObjectId={activeCustomObjectId}
        canCaptureBrush={selection !== null}
        onSaveCurrentPreset={(name, scope = 'global') => {
          if (onSaveToolPreset) {
            onSaveToolPreset(name, scope)
            return
          }
          const preset: ToolPreset = {
            id: `preset-${Date.now()}`,
            name,
            tool,
            scope,
            ...(scope === 'document' ? { documentId: documentModel.id } : {}),
            brushSize,
            opacity: brushOpacity,
            brushMode,
            pixelPerfect: prefs.pixelPerfect,
            stabilizer,
            shapeMode,
            sprayMode: brushMode === 'spray-opacity' ? 'opacity' : sprayMode,
            sprayIntensity,
            ...(ditherPattern !== undefined ? { ditherPattern } : {}),
            ...(shadingMode !== undefined ? { shadingMode } : {}),
            ...(watercolorMode !== undefined ? { watercolorMode } : {}),
            ...(strokeAutoAa !== undefined ? { strokeAutoAa } : {}),
            ...(polygonSides !== undefined ? { polygonSides } : {}),
            ...(polygonCornerRadius !== undefined ? { polygonCornerRadius } : {}),
            ...(shapePerfectRatio !== undefined ? { shapePerfectRatio } : {}),
            ...(shapeCenterOrigin !== undefined ? { shapeCenterOrigin } : {}),
            ...(perfectAngle !== undefined ? { perfectAngle } : {}),
            ...(lineCurveMode !== undefined ? { lineCurveMode } : {}),
            ...(liquifyMode !== undefined ? { liquifyMode } : {}),
            ...(selectionType !== undefined ? { selectionType } : {}),
            ...(eyedropperSamplingMode !== undefined ? { eyedropperSamplingMode } : {}),
            ...(bucketOptions !== undefined ? { bucketOptions } : {}),
            ...(wandOptions !== undefined ? { wandOptions } : {}),
            ...(colorRangeOptions !== undefined ? { colorRangeOptions } : {}),
            ...(lightingToolOptions !== undefined ? { lightingToolOptions } : {}),
            ...(rotAngleDeg !== undefined ? { rotAngleDeg } : {}),
            customBrushId: activeCustomBrushId,
          }
          setToolPresets((prev) => [preset, ...prev])
          notify(translateActive('msg.savedPreset', { name }))
        }}
        onApplyPreset={(p) => {
          if (onApplyToolPreset) {
            onApplyToolPreset(p)
            return
          }
          const targetTool = resolveToolPresetTarget(p)
          if (p.tool) {
            selectTool(targetTool)
          }
          setBrushSize(p.brushSize)
          setBrushOpacity(Math.max(0, Math.min(100, Math.round(p.opacity))))
          setBrushMode(p.brushMode)
          if (p.brushMode === 'spray-opacity') {
            setSprayMode('opacity')
          } else if (p.brushMode === 'spray') {
            setSprayMode(p.sprayMode ?? 'size')
          } else if (p.sprayMode !== undefined) {
            setSprayMode(p.sprayMode)
          }
          if (p.sprayIntensity !== undefined) setSprayIntensity(p.sprayIntensity)
          if (p.ditherPattern !== undefined) setDitherPattern?.(p.ditherPattern)
          if (p.shadingMode !== undefined) setShadingMode?.(p.shadingMode)
          if (p.watercolorMode !== undefined) setWatercolorMode?.(p.watercolorMode)
          if (p.strokeAutoAa !== undefined) setStrokeAutoAa?.(p.strokeAutoAa)
          if (p.polygonSides !== undefined) setPolygonSides?.(p.polygonSides)
          if (p.polygonCornerRadius !== undefined) setPolygonCornerRadius?.(p.polygonCornerRadius)
          if (p.shapePerfectRatio !== undefined) setShapePerfectRatio?.(p.shapePerfectRatio)
          if (p.shapeCenterOrigin !== undefined) setShapeCenterOrigin?.(p.shapeCenterOrigin)
          if (p.perfectAngle !== undefined) setPerfectAngle?.(p.perfectAngle)
          if (p.lineCurveMode !== undefined) setLineCurveMode?.(p.lineCurveMode)
          if (p.liquifyMode !== undefined) setLiquifyMode?.(p.liquifyMode)
          if (p.selectionType !== undefined) setSelectionType?.(p.selectionType)
          if (p.eyedropperSamplingMode !== undefined) setEyedropperSamplingMode?.(p.eyedropperSamplingMode)
          if (p.bucketOptions !== undefined) setBucketOptions?.(p.bucketOptions)
          if (p.wandOptions !== undefined) setWandOptions?.(p.wandOptions)
          if (p.colorRangeOptions !== undefined) setColorRangeOptions?.(p.colorRangeOptions)
          if (p.lightingToolOptions !== undefined) setLightingToolOptions?.(p.lightingToolOptions)
          if (p.rotAngleDeg !== undefined) setRotAngleDeg?.(p.rotAngleDeg)
          setActiveCustomBrushId(p.customBrushId ?? null)
          setActiveCustomObjectId(null)
          setPrefs((curr) => ({ ...curr, pixelPerfect: p.pixelPerfect }))
          setStabilizer(p.stabilizer)
          setShapeMode(p.shapeMode)
          notify(translateActive('msg.loadedPreset', { name: p.name }))
        }}
        onDuplicatePreset={(id) => {
          setToolPresets((prev) => duplicateToolPreset(prev, id, translateActive('pro.presets.copyWord')))
        }}
        onRenamePreset={(id, nextName) => {
          setToolPresets((prev) => renameToolPreset(prev, id, nextName))
        }}
        onDeletePreset={(id) => setToolPresets((prev) => prev.filter((p) => p.id !== id))}
        onExportPresetsJson={() => {
          const json = exportToolPresetsJson(toolPresets)
          downloadBlob(
            new Blob([json], { type: 'application/json' }),
            exportFilename(documentModel.meta.title, 'json', '-tool-presets'),
          )
        }}
        onImportPresetsJson={(rawJson) => {
          setToolPresets((prev) => {
            const { nextPresets, importedCount } = importToolPresetsJson(rawJson, prev)
            if (importedCount > 0) {
              notify(translateActive('pro.presets.importedCount', { count: importedCount }))
            }
            return nextPresets
          })
        }}
        onCaptureCustomBrush={(name, opts) => {
          const current = historyRef.current.present
          const cel = findActiveCel(current)
          if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
            return
          }
          const { working } = materializeCelForCanvasEdit(current.document, cel)
          const rect = selection?.rect ?? { x: 0, y: 0, width, height }
          const captured = captureCustomBrushFromWorking(
            working,
            width,
            documentModel,
            rect,
            name,
            selection?.mask ?? null,
            opts,
          )
          if (captured === null) {
            notify(translateActive('msg.noDrawnPixelsCapture'))
            return
          }
          setCustomBrushes((prev) => [captured, ...prev])
          setActiveCustomBrushId(captured.id)
          setActiveCustomObjectId(null)
          setBrushMode('custom')
          selectTool('brush')
          notify(
            translateActive('msg.capturedBrush', {
              name: captured.name,
              w: captured.width,
              h: captured.height,
            }),
          )
        }}
        onSelectCustomBrush={(id) => {
          setActiveCustomBrushId(id)
          setActiveCustomObjectId(null)
          setBrushMode('custom')
          selectTool('brush')
        }}
        onDeleteCustomBrush={(id) => {
          setCustomBrushes((prev) => prev.filter((b) => b.id !== id))
          if (activeCustomBrushId === id) setActiveCustomBrushId(null)
        }}
        onImportPxbr={(bytes) => {
          try {
            const imported = decodePxbrBytes(bytes).map((b) => ({
              id: b.id,
              name: b.name,
              width: b.width,
              height: b.height,
              pixels: b.pixels,
              ...(b.collection ? { collection: b.collection } : {}),
              ...(b.spacingMode ? { spacingMode: b.spacingMode } : {}),
              ...(b.spacingPx !== undefined ? { spacingPx: b.spacingPx } : {}),
            }))
            if (imported.length === 0) {
              notify(translateActive('msg.noBrushesPxbr'))
              return
            }
            setCustomBrushes((prev) => [...imported, ...prev])
            notify(translateActive('msg.importedBrushes', { count: imported.length }))
          } catch {
            notify(translateActive('msg.invalidPxbr'))
          }
        }}
        onExportPxbr={() => {
          const bytes = encodePxbrBytes([...customBrushes])
          const blob = new Blob(
            [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
            { type: 'application/octet-stream' },
          )
          downloadBlob(blob, exportFilename(`${documentModel.meta.title}-brushes`, 'pxbr'))
          notify(translateActive('msg.exportedBrushes', { count: customBrushes.length }))
        }}
        onCaptureCustomObject={(name, collection) => {
          const current = historyRef.current.present
          const cel = findActiveCel(current)
          if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
            return
          }
          const { working } = materializeCelForCanvasEdit(current.document, cel)
          const rect = selection?.rect ?? { x: 0, y: 0, width, height }
          const captured = captureCustomObjectFromWorking(
            working,
            width,
            documentModel,
            rect,
            name,
            selection?.mask ?? null,
            collection,
          )
          if (captured === null) {
            notify(translateActive('msg.noDrawnPixelsCapture'))
            return
          }
          setCustomObjects((prev) => [captured, ...prev])
          setActiveCustomObjectId(captured.id)
          setActiveCustomBrushId(null)
          selectTool('brush')
          notify(
            translateActive('msg.capturedObject', {
              name: captured.name,
              w: captured.width,
              h: captured.height,
            }),
          )
        }}
        onSelectCustomObject={(id) => {
          setActiveCustomObjectId(id)
          setActiveCustomBrushId(null)
          selectTool('brush')
        }}
        onDeleteCustomObject={(id) => {
          setCustomObjects((prev) => prev.filter((o) => o.id !== id))
          if (activeCustomObjectId === id) setActiveCustomObjectId(null)
        }}
        onImportPxpc={(bytes) => {
          try {
            const imported: CustomObjectStamp[] = decodePxpcBytes(bytes).map((o) => ({
              id: o.id,
              name: o.name,
              collection: o.collection || translateActive('canvasTools.extra.defaultCollection'),
              width: o.width,
              height: o.height,
              pixels: o.pixels,
            }))
            if (imported.length === 0) {
              notify(translateActive('msg.noObjectsPxpc'))
              return
            }
            setCustomObjects((prev) => [...imported, ...prev])
            notify(translateActive('msg.importedObjects', { count: imported.length }))
          } catch {
            notify(translateActive('msg.invalidPxpc'))
          }
        }}
        onExportPxpc={() => {
          const bytes = encodePxpcBytes([...customObjects])
          const blob = new Blob(
            [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
            { type: 'application/octet-stream' },
          )
          downloadBlob(blob, exportFilename(`${documentModel.meta.title}-objects`, 'pxpc'))
          notify(translateActive('msg.exportedObjects', { count: customObjects.length }))
        }}
        onClose={() => setPresetsDialogOpen(false)}
      />

      <ProjectPropertiesDialog
        open={projectPropsOpen}
        artworkTitle={documentModel.meta.title}
        width={width}
        height={height}
        colorMode={documentModel.colorMode}
        uniqueColorCount={uniqueColorCount}
        artworkStats={artworkStats}
        syncedFileName={syncedFileName}
        onConvertColorMode={onConvertColorMode}
        onOpenResizeCanvas={() => setResizeDialogOpen(true)}
        onOpenGuidesGrids={() => setGuidesDialogOpen(true)}
        onSyncProjectFile={onSyncProjectFile}
        onSaveProjectCopy={onSaveProjectCopy}
        onClose={() => setProjectPropsOpen(false)}
      />

      <TilesetPanel
        open={tilesetOpen && activeLayer?.kind === 'tilemap'}
        tiles={[...tilesetTiles]}
        activeTile={activeTile}
        selectedTileIds={[...selectedTileIds]}
        placementMode={tilePlacementMode}
        tilesetName={tilesetOrg.name}
        arrangement={tilesetOrg.arrangement}
        tilesPerRow={tilesetOrg.tilesPerRow}
        {...(tilesetOrg.layoutSlots !== undefined ? { layoutSlots: tilesetOrg.layoutSlots } : {})}
        {...(tilesetOrg.assetTiles !== undefined ? { assetTiles: tilesetOrg.assetTiles } : {})}
        tileToolMode={tileToolMode}
        autoNewTiles={autoNewTiles}
        indicesStartAtZero={Boolean(prefs.indicesStartAtZero)}
        config={
          activeLayer?.tilemapConfig ?? {
            tileWidth: 8,
            tileHeight: 8,
            wrapEdges: true,
            syncMatchingTiles: false,
          }
        }
        document={documentModel}
        {...(activeLayer !== undefined ? { activeLayerId: activeLayer.id } : {})}
        onSelectTileTool={(mode) => {
          setTileToolMode(mode)
          if (mode === 'tile-brush') selectTool('brush')
          else if (mode === 'tile-eraser') selectTool('eraser')
          else if (mode === 'tile-eyedropper') selectTool('eyedropper')
          else if (mode === 'tile-bucket') selectTool('fill')
        }}
        onSelectTile={(tile) => {
          setActiveTile(tile)
          if (tileToolMode !== 'tile-brush' && tileToolMode !== 'tile-bucket') {
            setTileToolMode('tile-brush')
            selectTool('brush')
          }
        }}
        onSelectTiles={(ids) => {
          setSelectedTileIds([...ids])
          if (tileToolMode === 'pixel') {
            setTileToolMode('tile-brush')
            selectTool('brush')
          }
        }}
        onChangePlacementMode={setTilePlacementMode}
        onRenameTileset={(nextName) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const current = historyRef.current.present
          const nextDoc = updateTilesetOrganizationInDocument(current.document, activeLayer.id, {
            name: nextName,
          })
          commitDocument(
            { ...current, document: nextDoc },
            translateActive('msg.renameTilesetCommit', { name: nextName }),
          )
        }}
        onChangeArrangement={(nextArrangement) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const current = historyRef.current.present
          const nextDoc = updateTilesetOrganizationInDocument(current.document, activeLayer.id, {
            arrangement: nextArrangement,
          })
          commitDocument(
            { ...current, document: nextDoc },
            nextArrangement === 'packed'
              ? translateActive('msg.tilesetPacked')
              : translateActive('msg.tilesetAnywhere'),
          )
        }}
        onChangeTilesPerRow={(nextCols) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const current = historyRef.current.present
          const nextDoc = updateTilesetOrganizationInDocument(current.document, activeLayer.id, {
            tilesPerRow: nextCols,
          })
          commitDocument(
            { ...current, document: nextDoc },
            translateActive('msg.tilesetColsCommit', { cols: nextCols }),
          )
        }}
        onInsertGap={(afterSlotIndex) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const current = historyRef.current.present
          const nextDoc = insertTilesetGapInDocument(current.document, activeLayer.id, afterSlotIndex)
          commitDocument({ ...current, document: nextDoc }, translateActive('msg.insertTilesetGap'))
        }}
        onRemoveGap={(slotIndex) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const current = historyRef.current.present
          const nextDoc = removeTilesetGapInDocument(current.document, activeLayer.id, slotIndex)
          commitDocument({ ...current, document: nextDoc }, translateActive('msg.removeTilesetGap'))
        }}
        onReorderTile={(tileId, delta) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const ensured = ensureTilesetForTilemapLayer(documentModel, activeLayer.id)
          const idx = ensured.tileset.tiles.findIndex(
            (t) => `tile-${t.id}` === tileId || String(t.id) === tileId,
          )
          if (idx < 0) return
          const targetIdx = idx + delta
          if (targetIdx < 0 || targetIdx >= ensured.tileset.tiles.length) return
          const reordered = reorderTileInTileset(
            ensured.document,
            ensured.tileset.id,
            idx,
            targetIdx,
          )
          commitDocument(
            { ...historyRef.current.present, document: reordered },
            translateActive('msg.reorderTilesetTile'),
          )
        }}
        onReorderTilesBySlots={(fromSlotIndex, toSlotIndex, mode, selIds) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const current = historyRef.current.present
          const ensured = ensureTilesetForTilemapLayer(current.document, activeLayer.id)
          const canonicalSelIds = selIds
            .map((idStr) => {
              if (ensured.tileset.tiles.some((t) => `tile-${t.id}` === idStr)) {
                return idStr
              }
              const oldTileIdx = tilesetTiles.findIndex((t) => t.id === idStr)
              if (oldTileIdx >= 0 && ensured.tileset.tiles[oldTileIdx] !== undefined) {
                return `tile-${ensured.tileset.tiles[oldTileIdx]!.id}`
              }
              return idStr
            })
            .filter((idStr, idx, arr) => arr.indexOf(idStr) === idx)
          const reordered = reorderTilesBySlotsInDocument(
            ensured.document,
            activeLayer.id,
            fromSlotIndex,
            toSlotIndex,
            { mode, selectedTileIds: canonicalSelIds },
          )
          if (reordered === current.document) return
          if (canonicalSelIds.some((idStr, i) => idStr !== selIds[i])) {
            setSelectedTileIds(canonicalSelIds)
          }
          commitDocument(
            { ...current, document: reordered },
            mode === 'swap'
              ? translateActive('msg.swapTilesetSlots')
              : translateActive('msg.moveTilesetTiles'),
          )
          const updatedLayer = reordered.layers[activeLayer.id]
          const updatedTs = updatedLayer?.tilesetId
            ? reordered.tilesets?.[updatedLayer.tilesetId]
            : undefined
          if (activeTile !== null && updatedTs !== undefined) {
            const targetActiveId = canonicalSelIds.length === 1 && canonicalSelIds[0] ? canonicalSelIds[0] : activeTile.id
            const nextIdx = updatedTs.tiles.findIndex(
              (t) =>
                `tile-${t.id}` === targetActiveId ||
                `tile-${t.id}` === activeTile.id ||
                String(t.id) === activeTile.id ||
                t.signature === activeTile.signature,
            )
            if (nextIdx >= 0) {
              setActiveTile(
                tilesetTileToExtractedTile(
                  updatedTs.tiles[nextIdx]!,
                  nextIdx,
                  reordered,
                  updatedTs.tileWidth,
                  updatedTs.tileHeight,
                ),
              )
            }
          }
        }}
        onToggleAutoNewTiles={setAutoNewTiles}
        onUpdateConfig={(cfg) => {
          if (activeLayer !== undefined) handleUpdateTilemapConfig(activeLayer.id, cfg)
        }}
        onAddEmptyTile={() => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const ensured = ensureTilesetForTilemapLayer(documentModel, activeLayer.id)
          const nextTileId = ensured.tileset.tiles.reduce((m, t) => Math.max(m, t.id), -1) + 1
          const nextTiles = [...ensured.tileset.tiles, { id: nextTileId, pixels: '' }]
          const nextSlots =
            ensured.tileset.arrangement === 'anywhere' || ensured.tileset.layoutSlots !== undefined
              ? syncTilesetLayoutSlots(nextTiles, ensured.tileset.layoutSlots)
              : undefined
          const updatedTileset = {
            ...ensured.tileset,
            tiles: nextTiles,
            ...(nextSlots !== undefined ? { layoutSlots: nextSlots } : {}),
          }
          const nextDoc = setDocumentTileset(ensured.document, updatedTileset)
          commitDocument(
            { ...historyRef.current.present, document: nextDoc },
            translateActive('msg.addEmptyTile'),
          )
          const extracted = tilesetTileToExtractedTile(
            updatedTileset.tiles[updatedTileset.tiles.length - 1]!,
            updatedTileset.tiles.length - 1,
            nextDoc,
            updatedTileset.tileWidth,
            updatedTileset.tileHeight,
          )
          setActiveTile(extracted)
          setSelectedTileIds([extracted.id])
          setTileToolMode('tile-brush')
        }}
        onDuplicateActiveTile={() => {
          if (activeTile === null) return
          if (activeLayer !== undefined && activeLayer.kind === 'tilemap') {
            const ensured = ensureTilesetForTilemapLayer(documentModel, activeLayer.id)
            const srcTile = ensured.tileset.tiles.find(
              (t) =>
                `tile-${t.id}` === activeTile.id ||
                String(t.id) === activeTile.id ||
                t.id === activeTile.tileIndex,
            )
            if (srcTile !== undefined) {
              const nextTileId = ensured.tileset.tiles.reduce((m, t) => Math.max(m, t.id), -1) + 1
              const nextTiles = [...ensured.tileset.tiles, { ...srcTile, id: nextTileId }]
              const nextSlots =
                ensured.tileset.arrangement === 'anywhere' || ensured.tileset.layoutSlots !== undefined
                  ? syncTilesetLayoutSlots(nextTiles, ensured.tileset.layoutSlots)
                  : undefined
              const nextTileset = {
                ...ensured.tileset,
                tiles: nextTiles,
                ...(nextSlots !== undefined ? { layoutSlots: nextSlots } : {}),
              }
              const nextDoc = setDocumentTileset(ensured.document, nextTileset)
              commitDocument(
                { ...historyRef.current.present, document: nextDoc },
                translateActive('msg.dupTilesetTile'),
              )
              const extracted = tilesetTileToExtractedTile(
                nextTileset.tiles[nextTileset.tiles.length - 1]!,
                nextTileset.tiles.length - 1,
                nextDoc,
                nextTileset.tileWidth,
                nextTileset.tileHeight,
              )
              setActiveTile(extracted)
              setSelectedTileIds([extracted.id])
              return
            }
          }
          const dupId = `dup-${Date.now()}`
          setActiveTile({
            ...activeTile,
            id: dupId,
            indices: new Uint8Array(activeTile.indices),
          })
          setSelectedTileIds([dupId])
        }}
        onRemoveEmptyTiles={() => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const res = cleanEmptyTilesInDocument(documentModel, activeLayer.id)
          const remainingIds = new Set(
            (res.document.tilesets?.[activeLayer.tilesetId ?? '']?.tiles ?? []).map(
              (t) => `tile-${t.id}`,
            ),
          )
          setSelectedTileIds((prev) => prev.filter((id) => remainingIds.has(id)))
          commitDocument(
            { ...historyRef.current.present, document: res.document },
            translateActive('msg.cleanedEmptyTiles', { count: res.removedCount }),
          )
        }}
        onRemoveDuplicateTiles={() => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const res = dedupeTilesetInDocument(documentModel, activeLayer.id)
          const remainingIds = new Set(
            (res.document.tilesets?.[activeLayer.tilesetId ?? '']?.tiles ?? []).map(
              (t) => `tile-${t.id}`,
            ),
          )
          setSelectedTileIds((prev) => prev.filter((id) => remainingIds.has(id)))
          commitDocument(
            { ...historyRef.current.present, document: res.document },
            res.removedCount > 0
              ? translateActive('msg.dedupedTiles', {
                  removed: res.removedCount,
                  unique: res.uniqueCount,
                })
              : translateActive('msg.tilesetUniqueCount', { unique: res.uniqueCount }),
          )
        }}
        onNotify={notify}
        onImportTileset={(request: TilesetImportRequest) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const targetLayerId = activeLayer.id
          const current = historyRef.current.present
          try {
            let nextDoc: ProjectDocument | null = null
            let addedCount = 0
            let toastLabel = ''

            if (request.kind === 'pxts') {
              const res = importTilesetFromPxtsBytes(current.document, targetLayerId, request.bytes, {
                replaceExisting: request.replaceExisting,
                skipDuplicates: request.skipDuplicates,
              })
              nextDoc = res.document
              addedCount = res.addedCount
              toastLabel = translateActive('msg.importedTilesetName', {
                name: res.tilesetName,
                count: res.addedCount,
              })
            } else if (request.kind === 'pxts-batch') {
              const res = importMultipleTilesetsFromPxtsBytes(
                current.document,
                targetLayerId,
                request.files,
                {
                  replaceExisting: request.replaceExisting,
                  skipDuplicates: request.skipDuplicates,
                },
              )
              nextDoc = res.document
              addedCount = res.addedCount
              toastLabel = translateActive('msg.importedTilesetName', {
                name: res.tilesetNames.join(', '),
                count: res.addedCount,
              })
            } else if (request.kind === 'sheet') {
              const res = importTilesetFromRgba(
                current.document,
                targetLayerId,
                request.rgba,
                request.imageWidth,
                request.imageHeight,
                request.options,
              )
              nextDoc = res.document
              addedCount = res.addedCount
              toastLabel = translateActive('msg.importedTilesFrom', {
                count: res.addedCount,
                name: request.fileName,
              })
            } else {
              const res = importIndividualTileRgbasToDocument(
                current.document,
                targetLayerId,
                request.entries,
                {
                  replaceExisting: request.replaceExisting,
                  skipDuplicates: request.skipDuplicates,
                  skipEmpty: request.skipEmpty,
                },
              )
              nextDoc = res.document
              addedCount = res.addedCount
              toastLabel = translateActive('msg.importedTilesFrom', {
                count: res.addedCount,
                name: request.fileName,
              })
            }

            const replaceRequested =
              request.kind === 'sheet'
                ? Boolean(request.options.replaceExisting)
                : request.replaceExisting

            if (nextDoc !== null && (addedCount > 0 || replaceRequested)) {
              commitDocument({ ...current, document: nextDoc }, toastLabel)
              const updatedLayer = nextDoc.layers[targetLayerId]
              const updatedTs = updatedLayer?.tilesetId
                ? nextDoc.tilesets?.[updatedLayer.tilesetId]
                : undefined
              if (updatedTs !== undefined && updatedTs.tiles.length > 0) {
                const firstTileIdx = replaceRequested
                  ? 0
                  : Math.max(0, updatedTs.tiles.length - addedCount)
                const selectedAsset = updatedTs.tiles[firstTileIdx] ?? updatedTs.tiles[0]!
                const extracted = tilesetTileToExtractedTile(
                  selectedAsset,
                  firstTileIdx,
                  nextDoc,
                  updatedTs.tileWidth,
                  updatedTs.tileHeight,
                )
                setActiveTile(extracted)
                setSelectedTileIds([extracted.id])
                setTileToolMode('tile-brush')
                selectTool('brush')
              }
              notify(toastLabel)
            } else {
              notify(translateActive('msg.noNewTilesImport'))
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : translateActive('msg.tilesetImportFailed')
            notify(msg)
          }
        }}
        onMergeTileset={(request: TilesetMergeRequest) => {
          if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
          const targetLayerId = activeLayer.id
          const current = historyRef.current.present
          try {
            const res =
              request.kind === 'pxts'
                ? mergeTilesetFromPxtsBytes(current.document, targetLayerId, request.bytes, {
                    skipDuplicates: request.skipDuplicates,
                    skipEmpty: request.skipEmpty,
                  })
                : request.kind === 'pxts-batch'
                  ? (() => {
                      const batch = mergeMultipleTilesetsFromPxtsBytes(
                        current.document,
                        targetLayerId,
                        request.files,
                        {
                          skipDuplicates: request.skipDuplicates,
                          skipEmpty: request.skipEmpty,
                        },
                      )
                      return {
                        document: batch.document,
                        addedCount: batch.addedCount,
                        sourceName: batch.sourceNames.join(', '),
                        targetName: batch.targetName,
                      }
                    })()
                  : mergeTilesetsInDocument(
                      current.document,
                      targetLayerId,
                      {
                        ...(request.layerId !== undefined ? { layerId: request.layerId } : {}),
                        ...(request.tilesetId !== undefined ? { tilesetId: request.tilesetId } : {}),
                      },
                      {
                        skipDuplicates: request.skipDuplicates,
                        skipEmpty: request.skipEmpty,
                      },
                    )

            if (res.addedCount > 0) {
              const label = translateActive('msg.mergedTilesetCount', {
                count: res.addedCount,
                src: res.sourceName,
                dst: res.targetName,
              })
              commitDocument({ ...current, document: res.document }, label)
              const updatedLayer = res.document.layers[targetLayerId]
              const updatedTs = updatedLayer?.tilesetId
                ? res.document.tilesets?.[updatedLayer.tilesetId]
                : undefined
              if (updatedTs !== undefined && updatedTs.tiles.length > 0 && activeTile === null) {
                const firstMergedIdx = Math.max(0, updatedTs.tiles.length - res.addedCount)
                const selectedAsset = updatedTs.tiles[firstMergedIdx] ?? updatedTs.tiles[0]!
                const extracted = tilesetTileToExtractedTile(
                  selectedAsset,
                  firstMergedIdx,
                  res.document,
                  updatedTs.tileWidth,
                  updatedTs.tileHeight,
                )
                setActiveTile(extracted)
                setSelectedTileIds([extracted.id])
              }
              notify(label)
            } else {
              notify(translateActive('msg.noNewTilesMerge'))
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : translateActive('msg.tilesetMergeFailed')
            notify(msg)
          }
        }}
        onExportTileset={(options) => {
          const baseName = tilesetOrg.name.trim() || documentModel.meta.title
          if (options.format === 'pxts') {
            const tileLayer =
              activeLayer?.kind === 'tilemap'
                ? activeLayer
                : Object.values(documentModel.layers).find((l) => l.kind === 'tilemap')
            if (tileLayer === undefined) {
              notify(translateActive('msg.selectTilemapPxts'))
              return
            }
            const blob = exportTilesetPxtsBlob(documentModel, tileLayer.id)
            downloadBlob(blob, exportFilename(baseName, 'pxts'))
            notify(translateActive('msg.exportedPxts', { count: tilesetTiles.length }))
            return
          }

          if (options.individualPngs) {
            const blob = exportTilesetIndividualPngsZipBlob([...tilesetTiles], documentModel, {
              scale: options.scale,
              indicesStartAtZero: Boolean(options.indicesStartAtZero),
            })
            downloadBlob(blob, exportFilename(baseName, 'zip', '-tiles'))
            notify(
              translateActive('msg.exportedTilePngs', {
                count: tilesetTiles.length,
                scale: options.scale,
              }),
            )
            return
          }

          const gridCells =
            tilesetOrg.arrangement === 'anywhere'
              ? buildTilesetGridCells(
                  [...tilesetTiles],
                  tilesetOrg.arrangement,
                  tilesetOrg.layoutSlots,
                  tilesetOrg.assetTiles,
                )
              : undefined
          void exportTilesetPngBlob(
            [...tilesetTiles],
            documentModel,
            tilesetOrg.tilesPerRow,
            gridCells,
            {
              scale: options.scale,
              borderPadding: options.borderPadding,
              innerPadding: options.innerPadding,
            },
          ).then((blob) => {
            downloadBlob(blob, pngFilename(baseName, '-tileset'))
            notify(
              translateActive('msg.exportedTilesetPng', {
                count: tilesetTiles.length,
                scale: options.scale,
              }),
            )
          })
        }}
        onClose={() => setTilesetOpen(false)}
      />

      <HandyJoystick
        open={handyJoystickOpen}
        slots={prefs.joystickSlots ?? DEFAULT_JOYSTICK_SLOTS}
        resetAfter={prefs.joystickResetAfter ?? DEFAULT_JOYSTICK_RESET_AFTER}
        position={prefs.joystickPosition ?? DEFAULT_JOYSTICK_POSITION}
        onPressAction={engageJoystick}
        onReleaseAction={() => {
          const revert = joystickRevertRef.current
          joystickRevertRef.current = null
          revert?.()
        }}
        onPositionCommit={(next) => setPrefs((prev) => ({ ...prev, joystickPosition: next }))}
        onStep={(dx, dy) => {
          const mv = moveSessionRef.current
          if (mv !== null) return
          const current = historyRef.current.present
          if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
            notify(translateActive('msg.layerLocked'))
            return
          }
          const cel = findActiveCel(current)
          if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
            return
          }
          if (selection !== null) {
            const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
            const moved = applySelectionMoveToMaterializedCel(
              working,
              preservedOffCanvas,
              width,
              height,
              selection,
              dx,
              dy,
              current.document.palette,
            )
            setSelection(shiftEditorSelectionMask(selection, dx, dy))
            commitDocument(
              syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(moved.working), {
                offsetX: 0,
                offsetY: 0,
                offCanvasPixels: moved.offCanvasPixels,
              }),
              translateActive('msg.nudgeCommit', { dx, dy }),
            )
          } else {
            commitDocument(
              moveCelBy(current.document, cel.id, dx, dy),
              translateActive('msg.nudgeCommit', { dx, dy }),
            )
          }
        }}
        onOpenConfigure={onOpenJoystickConfigure}
        onClose={() => setHandyJoystickOpen(false)}
      />
      <TextPreviewOverlay
        params={textPreview}
        documentModel={documentModel}
        activeLayerId={snapshot.activeLayerId}
        selectionMask={selection?.mask ?? null}
        width={width}
        height={height}
        zoom={zoom}
        renderedZoom={renderedZoom}
        rotation={canvasRotation}
        onPlacement={(next, phase) => textPlacementRef.current?.(next, phase)}
      />
    </>
  )
}
