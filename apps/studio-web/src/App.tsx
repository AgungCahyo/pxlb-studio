import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  addFrame,
  addFrameTag,
  addGuide,
  duplicateFrame,
  findCel,
  getAllFrameTags,
  linkCel,
  moveLayer,
  removeFrameTag,
  removeGuide,
  renameLayer,
  reorderFrame,
  resizeDocument,
  setActiveFrame,
  setCelBuffer,
  setCelCustomData,
  setCelOpacity,
  setCelZIndexOverride,
  setDocumentTileset,
  setLayerAlphaLock,
  setLayerClippingMask,
  setLayerCollapsed,
  setLayerColorTag,
  setLayerFxOutline,
  setLayerLinkOnDuplicate,
  setLayerLocked,
  setLayerMetadata,
  setLayerOpacity,
  setLayerVisibility,
  unlinkCel,
  updateFrameTag,
  type Id,
  type LayerKind,
  type LayerPatternFx,
  type MagicLayerConfig,
  type OffCanvasPixel,
  type PixelColorMode,
  type ProjectDocument,
  type ReferenceLayerConfig,
  type TagDirection,
  type TilemapContent,
  type TilemapLayerConfig,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  readRgbaPixel,
  writePaletteIndex,
  writeRgbaPixel,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import {
  canRedo,
  canUndo,
  commitHistory,
  createHistory,
  redoHistory,
  undoHistory,
  type EditorHistory,
} from './editor/history'
import {
  PALETTE_PRESETS,
  addLayerAboveActive,
  applyAdvancedBucketFill,
  applyOutlineToWorking,
  applySymmetryPoint,
  buildEditorSelectionFromMask,
  clampZoom,
  clearSelectionInWorking,
  clientToDocumentPixel,
  colorToHex,
  combineEditorSelections,
  compositeDocument,
  compositeWithOnionSkin,
  computeAnchoredZoomPan,
  computeLayerContentBounds,
  convertDocumentColorMode,
  copyCelsToClipboard,
  copyFramesToClipboard,
  copyLayersToClipboard,
  copySelectionFromWorking,
  countUniqueColorsInDocument,
  createEditorDocument,
  applySelectionMoveToMaterializedCel,
  createLayerContentSelectionMask,
  createMagicWandSelectionMask,
  createSelectionMaskFromShape,
  createStrokeCompositor,
  createStrokeOpacityBlendContext,
  deleteCelsAndShiftLeft,
  deleteFramesInDocument,
  deleteLayersInDocument,
  duplicateLayerInDocument,
  ellipsePoints,
  filterPixelPerfect,
  findCrossLayerSnapDelta,
  flipWorkingBuffer,
  groupLayersInDocument,
  hexToRgb,
  invertEditorSelection,
  isBaseLayer,
  isLayerEffectivelyLocked,
  linePoints,
  linkSelectedCels,
  materializeCelForCanvasEdit,
  mergeGroupInDocument,
  mergeLayerDown,
  mergeSelectedLayers,
  moveCelBy,
  moveDocumentCelsBy,
  nearestPaletteIndexForRgb,
  paintPixelWithOpacity,
  pasteCelsFromClipboard,
  pasteClipboardIntoWorking,
  pasteFramesFromClipboard,
  pasteLayersFromClipboard,
  pixelInsideDocument,
  polygonFillPoints,
  rasterizeLayerFxInDocument,
  rasterizeLayerInDocument,
  rectFilledPoints,
  rectOutlinePoints,
  reorderLayersInDocument,
  reorderPaletteWithRemap,
  replaceColorInWorking,
  replaceDocumentPalette,
  resolveColorIndex,
  resolveStrokeOpacityParams,
  rgbToHex,
  rotateWorkingBuffer90,
  sampleComposite,
  selectionMaskToSvgPath,
  setLayerBlendMode,
  shiftCelsInDocument,
  shiftEditorSelectionMask,
  snapPointToActiveGuides,
  sortPaletteColors,
  stampBrush,
  syncLinkedCelBuffer,
  syncMatchingTilemapCells,
  ungroupLayerInDocument,
  unlinkSelectedCels,
  type BrushMode,
  type BucketOptions,
  type CelClipboardEntry,
  type CelCoord,
  type DitherPattern,
  type EditorSelection,
  type EditorSnapshot,
  type FrameClipboardEntry,
  type LayerBlendMode,
  type LayerClipboardEntry,
  type PixelClipboard,
  type Point,
  type SamplingMode,
  type SelectionCombineMode,
  type SelectionRect,
  type SelectionShapeType,
  type ShadingMode,
  type ShapeMode,
  type StrokeCompositor,
  type StrokeOpacityBlendContext,
  type SymmetryGroup,
  type ToolId,
} from './editor/model'
import {
  applyWatermarkRgba,
  buildSpriteSheetMetadataFormatted,
  composeSpriteSheetRgba,
  computeTrimBounds,
  cropRgba,
  downloadBlob,
  encodeAnimatedGifBlob,
  encodeImageByFormat,
  encodeIndexedPngBlob,
  encodePalettePngBlob,
  encodePng,
  exportFilename,
  orderFramesByDirection,
  pngFilename,
  scaleRgbaNearest,
} from './editor/export'
import {
  drawEditorCanvas,
  type CustomGridOptions,
  type DrawCanvasOptions,
  type IsometricGridOptions,
  type PerspectiveGuideOptions,
} from './editor/render'
import { Icon, type IconName } from './editor/icons'
import {
  clearPersistedClipboard,
  deserializeDocument,
  loadCustomBrushes,
  loadCustomObjects,
  loadGalleryEntries,
  loadPersistedClipboard,
  loadToolPresets,
  loadTrashEntries,
  loadWorkspacePrefs,
  saveCustomBrushes,
  saveCustomObjects,
  savePersistedClipboard,
  saveProjectToGallery,
  saveToolPresets,
  saveWorkspacePrefs,
  serializeDocument,
  type SavedProjectEntry,
} from './editor/persistence'
import {
  clearRecoverySnapshot,
  duplicateProjectInStorage,
  emptyTrashStorage,
  getFileSyncMeta,
  hasFileSyncConflict,
  initStudioStorage,
  moveProjectToTrashStorage,
  permanentlyDeleteFromTrashStorage,
  renameProjectInStorage,
  restoreProjectFromTrashStorage,
  saveProjectToStudioStorage,
  setFileSyncMeta,
  writeRecoverySnapshot,
  type RecoverySnapshotRecord,
} from './editor/storage'
import { decodePxBinary, encodePxBinary } from './editor/pxFormat'
import {
  decodeAsepriteDocument,
  decodeAsepritePalette,
  decodePsdDocument,
  decodePxbrBytes,
  decodePxpcBytes,
  encodeAsepriteBytes,
  encodePsdBytes,
  encodePxbrBytes,
  encodePxpcBytes,
  exportGplPalette,
  exportPalPalette,
  extractPaletteFromRgba,
} from './editor/formats'
import { ColorPickerModal } from './editor/components/ColorPickerModal'
import {
  ExportModal,
  type GifExportOptions,
  type PngExportOptions,
  type SpriteSheetExportOptions,
} from './editor/components/ExportModal'
import { SettingsModal, type WorkspacePreferences } from './editor/components/SettingsModal'
import { GalleryOverlay } from './editor/components/GalleryOverlay'
import { TimelinePanel } from './editor/components/TimelinePanel'
import { SelectionOptionsBar, type WandOptions } from './editor/components/SelectionOptionsBar'
import {
  BrushSizeBoardPopover,
  SliderBookmarkPopover,
  VerticalPixelSlider,
} from './editor/components/SliderPopovers'
import { QuickActionMenu } from './editor/components/QuickActionMenu'
import {
  createDocumentFromImageFile,
  extractDroppedImageFiles,
  importImageFileAsLayer,
} from './editor/imageDrop'
import { decodeImageFileToReferenceFrames } from './editor/referenceImport'
import {
  GesturePadPanel,
  PalettePanel,
  PreviewWindow,
  ReferenceBoard,
  SymmetryPanel,
  type GestureAction,
  type GestureConfig,
  type ReferenceImage,
} from './editor/components/FloatingPanels'
import {
  AdditionalToolsModal,
  type AdditionalToolTab,
} from './editor/components/AdditionalToolsModal'
import {
  CanvasResizeDialog,
  GuideLinesGridsDialog,
  ToolPresetsPopover,
  type ToolPreset,
} from './editor/components/CanvasToolsDialogs'
import { TilesetPanel, type TileToolMode } from './editor/components/TilesetPanel'
import { HandyJoystick, type JoystickQuickAction } from './editor/components/HandyJoystick'
import {
  applyAutoAntiAliasing,
  applyBlurStamp,
  applyColorAdjustmentToWorking,
  applyConfigurableOutline,
  applyLevelsToWorking,
  applyLiquifyBrush,
  applyOpAcrossFrames,
  applyPostProcessingPipeline,
  applySelectionTransformToMaterializedCel,
  captureCustomBrushFromWorking,
  captureCustomObjectFromWorking,
  computeHistogram,
  cubicBezierPoints,
  evaluatePressureCurve,
  parsePaletteFileText,
  rasterizeTextToWorking,
  reduceDocumentPalette,
  regularPolygonPoints,
  remapDocumentToPalette,
  removeUnusedPaletteColors,
  replaceColorWithTolerance,
  resolveShapeBounds,
  rotateWorkingBufferAngle,
  snapPointToPixelAngle,
  stabilizePoint,
  stampCustomBrush,
  stampCustomObject,
  type CustomBrushStamp,
  type CustomObjectStamp,
  type LevelsChannel,
  type LiquifyMode,
  type PerspectiveCorners,
  type PostProcessEffect,
  type SelectionTransformParams,
} from './editor/pixquareTools'
import {
  cleanEmptyTilesInDocument,
  convertRasterLayerToTilemap,
  dedupeTilesetInDocument,
  ensureTilesetForTilemapLayer,
  eraseTileInWorking,
  exportTilesetPngBlob,
  extractExtractedTileAtGrid,
  extractUniqueTilesFromWorking,
  floodFillTileGrid,
  reorderTileInTileset,
  selectTileForPlacement,
  stampTileIntoWorking,
  tilesetTileToExtractedTile,
  updateTilemapGridDimensions,
  type ExtractedTile,
  type TilePlacementMode,
} from './editor/tileset'

interface StrokeSession {
  readonly working: WorkingPixelBuffer
  readonly baseWorking: WorkingPixelBuffer | null
  readonly preservedOffCanvas: readonly OffCanvasPixel[]
  readonly tool: ToolId
  readonly brushMode: BrushMode
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  readonly shapeMode: ShapeMode
  readonly brushSize: number
  readonly celId: Id
  colorDocument: ProjectDocument
  readonly paletteIndex: number
  readonly activeHex: string
  readonly activeAlpha: number
  readonly watercolor: boolean
  readonly sprayMode: 'size' | 'opacity'
  readonly sprayIntensity: number
  readonly rngSeed: number
  readonly tileWrap: { readonly width: number; readonly height: number } | null
  readonly isTilemapLayer: boolean
  readonly tilemapConfig: TilemapLayerConfig | null
  readonly tilemapContent: TilemapContent | null
  readonly opacity: number
  readonly actingAsEraser: boolean
  readonly alphaLock: boolean
  readonly pixelPerfect: boolean
  readonly strokeAutoAa: boolean
  readonly selectionMask: Uint8Array | null
  readonly label: string
  readonly compositor: StrokeCompositor
  readonly blendCtx: StrokeOpacityBlendContext | undefined
  readonly origin: Point
  readonly rawPoints: Point[]
  last: Point
  lastCustomBrushPoint: Point | null
}

interface LineCurveSession {
  readonly celId: Id
  readonly working: WorkingPixelBuffer
  readonly baseWorking: WorkingPixelBuffer
  readonly preservedOffCanvas: readonly OffCanvasPixel[]
  readonly colorDocument: ProjectDocument
  readonly compositor: StrokeCompositor
  readonly blendCtx: StrokeOpacityBlendContext | undefined
  readonly paletteIndex: number
  readonly activeHex: string
  readonly activeAlpha: number
  readonly watercolor: boolean
  readonly brushSize: number
  readonly opacity: number
  readonly actingAsEraser: boolean
  readonly alphaLock: boolean
  readonly selectionMask: Uint8Array | null
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  readonly p0: Point
  readonly p3: Point
  c1: Point
  c2: Point
}

interface TransformSession {
  readonly celId: Id
  readonly selection: EditorSelection
  readonly baseWorking: WorkingPixelBuffer
  readonly baseOffCanvas: readonly OffCanvasPixel[]
  readonly compositor: StrokeCompositor
  readonly previewWorking: WorkingPixelBuffer
  dx: number
  dy: number
  scaleX: number
  scaleY: number
  rotationDeg: number
  skewX: number
  skewY: number
  perspectiveMode: boolean
  perspectiveCorners: PerspectiveCorners
}

interface PanSession {
  readonly pointerId: number
  lastX: number
  lastY: number
}

interface GestureSession {
  readonly distance: number
  readonly angle: number
  readonly center: Point
  readonly startTime: number
  readonly startDistance: number
}

function fitZoom(size: number): number {
  return clampZoom(Math.floor(384 / Math.max(size, 1)))
}

function distance(left: Point, right: Point): number {
  return Math.hypot(left.x - right.x, left.y - right.y)
}

function angleBetween(left: Point, right: Point): number {
  return Math.atan2(right.y - left.y, right.x - left.x)
}

function midpoint(left: Point, right: Point): Point {
  return { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
}

const TOOL_ICON_MAP: Record<ToolId, IconName> = {
  move: 'move',
  brush: 'brush',
  eraser: 'eraser',
  line: 'line',
  rect: 'rect',
  selection: 'selection',
  fill: 'fill',
  eyedropper: 'eyedropper',
  pan: 'hand',
  liquify: 'liquify',
}

const TOOL_LABELS: Record<ToolId, string> = {
  move: 'Move — drag layer or selection pixels',
  brush: 'Brush — draw with the active color',
  eraser: 'Eraser — Paper on Base, transparent on upper layers',
  line: 'Line — drag to draw a straight line',
  rect: 'Shape — draw rectangle, ellipse, or polygon',
  selection: 'Selection — drag marquee to select pixels',
  fill: 'Fill — flood fill contiguous area',
  eyedropper: 'Eyedropper — sample the visible composite',
  pan: 'Hand — drag to pan',
  liquify: 'Liquify — push, expand, or shrink pixels',
}

const DEFAULT_PREFS: WorkspacePreferences = {
  theme: 'retro-dark',
  leftHanded: false,
  autoSave: true,
  showToasts: true,
  showOpacity: true,
  showHistoryButtons: true,
  showPixelGrid: true,
  gridThreshold: 8,
  tiledMode: false,
  pixelPerfect: false,
  returnAfterEyedropper: false,
  sliderQuickTool: 'eyedropper',
  sizeBookmarks: [1, 2, 4, 8, 16],
  opacityBookmarks: [0, 25, 50, 75, 100],
  quickPinchFit: true,
  canvasRotationEnabled: true,
  threeFingerSlide: 'size-opacity',
  swipeNavigateFrames: true,
  longPressEyedropper: true,
  pencilSqueezeMode: 'tool-customization',
  pencilDoubleTapAction: 'eraser',
  pressureSizeEnabled: true,
  pressureDitherEnabled: false,
  pressureCurve: 'linear',
  pressureCurveGamma: 1,
  onionSkin: {
    enabled: false,
    backward: 1,
    forward: 1,
    opacity: 35,
    backwardColor: '#3b82f6',
    forwardColor: '#22c55e',
    loopWrap: false,
  },
  layerFlashEnabled: true,
}

export default function App() {
  const [history, setHistory] = useState<EditorHistory>(() =>
    createHistory(createEditorDocument(32, 32, 'Untitled')),
  )
  const [tool, setTool] = useState<ToolId>('brush')
  const [previousTool, setPreviousTool] = useState<ToolId>('brush')
  const [shapeMode, setShapeMode] = useState<ShapeMode>('rect-outline')
  const [brushMode, setBrushMode] = useState<BrushMode>('square')
  const [ditherPattern, setDitherPattern] = useState<DitherPattern>('bayer-4x4')
  const [shadingMode, setShadingMode] = useState<ShadingMode>('off')
  const [selectionType, setSelectionType] = useState<SelectionShapeType>('box')
  const [selectionMode, setSelectionMode] = useState<SelectionCombineMode>('replace')
  const [bucketOptions, setBucketOptions] = useState<BucketOptions>({
    contiguous: true,
    tolerance: 0,
    fillMode: 'solid',
    ditherPattern: 'none',
    samplingMode: 'current-layer',
  })
  const [wandOptions, setWandOptions] = useState<WandOptions>({
    contiguous: true,
    tolerance: 0,
    samplingMode: 'current-layer',
  })
  const [marchingAntsOpacity, setMarchingAntsOpacity] = useState(100)
  const [polygonDraft, setPolygonDraft] = useState<Point[]>([])
  const [polygonHover, setPolygonHover] = useState<Point | null>(null)
  const [brushSize, setBrushSize] = useState(1)
  const [brushOpacity, setBrushOpacity] = useState(100)
  const [activeColor, setActiveColor] = useState('#000000')
  const [activeAlpha, setActiveAlpha] = useState(255)
  const [watercolorMode, setWatercolorMode] = useState(false)
  const [sprayMode, setSprayMode] = useState<'size' | 'opacity'>('size')
  const [sprayIntensity, setSprayIntensity] = useState(65)
  const [previousColor, setPreviousColor] = useState('#ffffff')
  const [recentColors, setRecentColors] = useState<string[]>(['#000000', '#e5484d', '#3e63dd'])

  const [zoom, setZoom] = useState(() => fitZoom(32))
  const [renderedZoom, setRenderedZoom] = useState(() => zoom)
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 })
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 })
  const [canvasRotation, setCanvasRotation] = useState(0)
  const [pointer, setPointer] = useState<Point | null>(null)
  const [status, setStatus] = useState('Ready')
  const [toast, setToast] = useState<string | null>(null)

  const [prefs, setPrefs] = useState<WorkspacePreferences>(() =>
    loadWorkspacePrefs(DEFAULT_PREFS),
  )

  const [newDocumentOpen, setNewDocumentOpen] = useState(false)
  const [draft, setDraft] = useState<{ title: string; width: string; height: string; colorMode: PixelColorMode }>({
    title: 'Untitled',
    width: '32',
    height: '32',
    colorMode: 'indexed8',
  })
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [galleryEntries, setGalleryEntries] = useState<SavedProjectEntry[]>(() =>
    loadGalleryEntries(),
  )
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('indexeddb')
  const [storageQuotaError, setStorageQuotaError] = useState<string | null>(null)
  const [recoveryCandidate, setRecoveryCandidate] = useState<RecoverySnapshotRecord | null>(null)
  const [syncedFileName, setSyncedFileName] = useState<string | null>(null)
  const [syncConflict, setSyncConflict] = useState<{
    readonly filename: string
    readonly bytes: Uint8Array
    readonly diskLastModified: number
  } | null>(null)
  const [hasPersistedClipboard, setHasPersistedClipboard] = useState<boolean>(() => loadPersistedClipboard() !== null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [colorPickerOpen, setColorPickerOpen] = useState(false)
  const [moreToolsOpen, setMoreToolsOpen] = useState(false)
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false)
  const [noUiMode, setNoUiMode] = useState(false)
  const [bookmarkPopover, setBookmarkPopover] = useState<'size' | 'opacity' | null>(null)
  const [sizeBoardOpen, setSizeBoardOpen] = useState(false)
  const [squeezeMenuOpen, setSqueezeMenuOpen] = useState(false)
  const [dockHeight, setDockHeight] = useState(170)
  const [dockHeightCustomized, setDockHeightCustomized] = useState(false)
  const [gestureWidth, setGestureWidth] = useState(148)
  const [paletteWidth, setPaletteWidth] = useState(248)
  const [canvasDropActive, setCanvasDropActive] = useState(false)

  const [layersOpen, setLayersOpen] = useState(true)
  const [gestureOpen, setGestureOpen] = useState(true)
  const [paletteOpen, setPaletteOpen] = useState(true)
  const [previewOpen, setPreviewOpen] = useState(true)
  const [symmetryOpen, setSymmetryOpen] = useState(false)
  const [referenceOpen, setReferenceOpen] = useState(false)
  const [contextOpen, setContextOpen] = useState(true)
  const [resetTick, setResetTick] = useState(0)

  // New Pixquare dialogs, panels & tool options
  const [additionalToolsOpen, setAdditionalToolsOpen] = useState(false)
  const [additionalToolsTab, setAdditionalToolsTab] = useState<AdditionalToolTab>('color-adjustment')
  const [resizeDialogOpen, setResizeDialogOpen] = useState(false)
  const [guidesDialogOpen, setGuidesDialogOpen] = useState(false)
  const [presetsDialogOpen, setPresetsDialogOpen] = useState(false)
  const [tilesetOpen, setTilesetOpen] = useState(false)
  const [handyJoystickOpen, setHandyJoystickOpen] = useState(false)

  const [postProcessing, setPostProcessing] = useState<PostProcessEffect[]>([])
  const [animationSpeedMultiplier, setAnimationSpeedMultiplier] = useState(1)
  const [levelsChannel, setLevelsChannel] = useState<LevelsChannel>('rgb')

  const [customGrid, setCustomGrid] = useState<CustomGridOptions>({
    enabled: false,
    width: 8,
    height: 8,
    offsetX: 0,
    offsetY: 0,
    color: '#38bdf8',
  })
  const [isometricGrid, setIsometricGrid] = useState<IsometricGridOptions>({
    enabled: false,
    size: 16,
    color: '#a855f7',
  })
  const [perspectiveGuides, setPerspectiveGuides] = useState<PerspectiveGuideOptions>({
    enabled: false,
    lineCount: 12,
    color: '#f59e0b',
    points: [{ id: 'vp-1', x: 16, y: 16 }],
  })
  const [snapToGuides, setSnapToGuides] = useState(true)

  const [stabilizer, setStabilizer] = useState(0)
  const [perfectAngle, setPerfectAngle] = useState(false)
  const [lineCurveMode, setLineCurveMode] = useState(false)
  const [polygonSides, setPolygonSides] = useState(5)
  const [shapePerfectRatio, setShapePerfectRatio] = useState(false)
  const [shapeCenterOrigin, setShapeCenterOrigin] = useState(false)
  const [liquifyMode, setLiquifyMode] = useState<LiquifyMode>('push')
  const [liquifyIntensity] = useState(65)
  const [rotAngleDeg, setRotAngleDeg] = useState(15)

  const [toolPresets, setToolPresets] = useState<ToolPreset[]>(() => loadToolPresets<ToolPreset>())
  const [customBrushes, setCustomBrushes] = useState<CustomBrushStamp[]>(() =>
    loadCustomBrushes<CustomBrushStamp>(),
  )
  const [activeCustomBrushId, setActiveCustomBrushId] = useState<string | null>(null)
  const [customObjects, setCustomObjects] = useState<CustomObjectStamp[]>(() =>
    loadCustomObjects<CustomObjectStamp>(),
  )
  const [activeCustomObjectId, setActiveCustomObjectId] = useState<string | null>(null)
  const [strokeAutoAa, setStrokeAutoAa] = useState(false)
  const [paletteLocked, setPaletteLocked] = useState(false)
  const [trashEntries, setTrashEntries] = useState<SavedProjectEntry[]>(() => loadTrashEntries())
  const [tileToolMode, setTileToolMode] = useState<TileToolMode>('pixel')
  const [autoNewTiles, setAutoNewTiles] = useState(true)
  const [activeTile, setActiveTile] = useState<ExtractedTile | null>(null)
  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([])
  const [tilePlacementMode, setTilePlacementMode] = useState<TilePlacementMode>('single')
  const [lineCurveSession, setLineCurveSession] = useState<LineCurveSession | null>(null)
  const [transformSession, setTransformSession] = useState<TransformSession | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [previewPlaying, setPreviewPlaying] = useState(false)
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0)

  const [symmetryGroups, setSymmetryGroups] = useState<SymmetryGroup[]>([
    { id: 1, enabled: true, count: 2, mode: 'mirror', angle: 0, centerX: 16, centerY: 16, color: '#3b82f6' },
  ])
  const [selectedGroupId, setSelectedGroupId] = useState(1)

  const [references, setReferences] = useState<ReferenceImage[]>([])
  const [activeReferenceId, setActiveReferenceId] = useState<string | null>(null)

  const [selection, setSelection] = useState<EditorSelection | null>(null)
  const [clipboard, setClipboard] = useState<PixelClipboard | null>(null)
  const [layerClipboard, setLayerClipboard] = useState<LayerClipboardEntry[]>([])
  const [frameClipboard, setFrameClipboard] = useState<FrameClipboardEntry[]>([])
  const [celClipboard, setCelClipboard] = useState<CelClipboardEntry[]>([])
  const [activeTagId, setActiveTagId] = useState<Id | null>(null)
  const [draggedSwatch, setDraggedSwatch] = useState<string | null>(null)
  const [bucketDragLine, setBucketDragLine] = useState<{ start: Point; end: Point } | null>(null)
  const [gestureConfig, setGestureConfig] = useState<GestureConfig>({
    left: 'undo',
    right: 'redo',
    up: 'eyedropper',
    down: 'brush',
  })

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const surfaceRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const strokeRef = useRef<StrokeSession | null>(null)
  const panRef = useRef<PanSession | null>(null)
  const touchesRef = useRef<Map<number, Point>>(new Map())
  const gestureRef = useRef<GestureSession | null>(null)
  const selectionStartRef = useRef<Point | null>(null)
  const lassoPointsRef = useRef<Point[]>([])
  const baseSelectionRef = useRef<EditorSelection | null>(null)
  const hadSelectionBeforeDownRef = useRef(false)
  const selectionMovedRef = useRef(false)
  const polygonDraftRef = useRef<Point[]>([])
  const polygonDraggingVertexRef = useRef(false)
  const bucketDragRef = useRef<{
    origin: Point
    last: Point
    celId: Id
    baseWorking: WorkingPixelBuffer
    preservedOffCanvas: readonly OffCanvasPixel[]
  } | null>(null)
  const moveSessionRef = useRef<{
    origin: Point
    baseWorking: WorkingPixelBuffer | null
    baseOffsetX: number
    baseOffsetY: number
    baseOffCanvas: readonly OffCanvasPixel[]
    previewWorking: WorkingPixelBuffer | null
    compositor: StrokeCompositor | null
    celId: Id | null
    groupLayerIds: readonly Id[] | null
    movingBounds: SelectionRect | null
    excludeLayerIds: ReadonlySet<Id>
    lastDx: number
    lastDy: number
    selectionSnapshot: EditorSelection | null
  } | null>(null)
  const symKnobDragRef = useRef<{ id: number; kind: 'center' | 'rotate' } | null>(null)
  const tempZoomRestoreRef = useRef<{
    zoom: number
    pan: Point
    timer: number | null
    held: boolean
  } | null>(null)
  const squeezeHoverActionRef = useRef<(() => void) | null>(null)
  const sliderQuickRef = useRef<{
    prevTool: ToolId
    quickTool: ToolId
    timer: number | null
    held: boolean
  } | null>(null)
  const touchTapStateRef = useRef<{
    maxCount: number
    startTime: number
    moved: boolean
    startPoints: Map<number, Point>
    holdTimer: number | null
    repeatTimer: number | null
    holdTriggered: boolean
  } | null>(null)
  const threeFingerSlideRef = useRef<{
    originCenter: Point
    startSize: number
    startOpacity: number
    frameSwitched: boolean
  } | null>(null)
  const longPressPickerRef = useRef<{
    pointerId: number
    startClient: Point
    timer: number | null
    active: boolean
  } | null>(null)
  const lastSingleTapRef = useRef<{ time: number; point: Point } | null>(null)

  const spaceRef = useRef(false)
  const zoomRef = useRef(zoom)
  const renderedZoomRef = useRef(renderedZoom)
  const panStateRef = useRef(pan)
  const canvasRotationRef = useRef(canvasRotation)
  const zoomPanRafRef = useRef<number | null>(null)
  const zoomSettleTimerRef = useRef<number | null>(null)
  const lastPointerRef = useRef<Point | null>(null)
  const toolRef = useRef(tool)
  const shapeModeRef = useRef(shapeMode)
  const brushModeRef = useRef(brushMode)
  const ditherPatternRef = useRef(ditherPattern)
  const shadingModeRef = useRef(shadingMode)
  const selectionTypeRef = useRef(selectionType)
  const selectionModeRef = useRef(selectionMode)
  const selectionRef = useRef(selection)
  const bucketOptionsRef = useRef(bucketOptions)
  const wandOptionsRef = useRef(wandOptions)
  const brushSizeRef = useRef(brushSize)
  const brushOpacityRef = useRef(brushOpacity)
  const historyRef = useRef(history)
  const symmetryOpenRef = useRef(symmetryOpen)
  const symmetryGroupsRef = useRef(symmetryGroups)
  const prefsRef = useRef(prefs)
  const referenceInputRef = useRef<HTMLInputElement | null>(null)
  const refLayerInputRef = useRef<HTMLInputElement | null>(null)
  const pendingRefImportLayerIdRef = useRef<Id | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const activeTagIdRef = useRef(activeTagId)
  const stabilizerRef = useRef(stabilizer)
  const perfectAngleRef = useRef(perfectAngle)
  const lineCurveModeRef = useRef(lineCurveMode)
  const polygonSidesRef = useRef(polygonSides)
  const shapePerfectRatioRef = useRef(shapePerfectRatio)
  const shapeCenterOriginRef = useRef(shapeCenterOrigin)
  const liquifyModeRef = useRef(liquifyMode)
  const liquifyIntensityRef = useRef(liquifyIntensity)
  const paletteLockedRef = useRef(paletteLocked)
  const snapToGuidesRef = useRef(snapToGuides)
  const customBrushesRef = useRef(customBrushes)
  const activeCustomBrushIdRef = useRef(activeCustomBrushId)
  const customObjectsRef = useRef(customObjects)
  const activeCustomObjectIdRef = useRef(activeCustomObjectId)
  const strokeAutoAaRef = useRef(strokeAutoAa)
  const playDirectionRef = useRef<1 | -1>(1)
  const playLoopCountRef = useRef(0)
  const osClipboardHandledAtRef = useRef(0)
  const tileToolModeRef = useRef(tileToolMode)
  const activeTileRef = useRef(activeTile)
  const customGridRef = useRef(customGrid)
  const isometricGridRef = useRef(isometricGrid)
  const perspectiveGuidesRef = useRef(perspectiveGuides)
  const postProcessingRef = useRef(postProcessing)
  const activeColorRef = useRef(activeColor)
  const activeAlphaRef = useRef(activeAlpha)
  const watercolorModeRef = useRef(watercolorMode)
  const sprayModeRef = useRef(sprayMode)
  const sprayIntensityRef = useRef(sprayIntensity)
  const tilePlacementModeRef = useRef(tilePlacementMode)
  const selectedTileIdsRef = useRef(selectedTileIds)
  const tileStepCounterRef = useRef(0)
  const tileDragLastCellRef = useRef<string | null>(null)
  const tileStrokeSessionRef = useRef<{
    celId: Id
    working: WorkingPixelBuffer
    preservedOffCanvas: readonly OffCanvasPixel[]
    changed: boolean
    mode: TileToolMode
  } | null>(null)
  const lineCurveSessionRef = useRef(lineCurveSession)
  const curveHandleDragRef = useRef<'c1' | 'c2' | null>(null)
  const transformSessionRef = useRef(transformSession)
  const transformDragRef = useRef<{
    kind: 'move' | 'rotate' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'tl' | 'tr' | 'br' | 'bl'
    startDoc: Point
    startDx: number
    startDy: number
    startScaleX: number
    startScaleY: number
    startRot: number
    startCorners: PerspectiveCorners
  } | null>(null)
  const syncedFileHandleRef = useRef<FileSystemFileHandle | null>(null)
  const shiftKeyRef = useRef(false)
  const galleryEntriesRef = useRef(galleryEntries)
  const trashEntriesRef = useRef(trashEntries)

  useEffect(() => { zoomRef.current = zoom }, [zoom])
  useEffect(() => { renderedZoomRef.current = renderedZoom }, [renderedZoom])
  useEffect(() => { panStateRef.current = pan }, [pan])
  useEffect(() => { canvasRotationRef.current = canvasRotation }, [canvasRotation])
  useEffect(() => { toolRef.current = tool }, [tool])
  useEffect(() => { shapeModeRef.current = shapeMode }, [shapeMode])
  useEffect(() => { brushModeRef.current = brushMode }, [brushMode])
  useEffect(() => { ditherPatternRef.current = ditherPattern }, [ditherPattern])
  useEffect(() => { shadingModeRef.current = shadingMode }, [shadingMode])
  useEffect(() => { selectionTypeRef.current = selectionType }, [selectionType])
  useEffect(() => { selectionModeRef.current = selectionMode }, [selectionMode])
  useEffect(() => { selectionRef.current = selection }, [selection])
  useEffect(() => { bucketOptionsRef.current = bucketOptions }, [bucketOptions])
  useEffect(() => { wandOptionsRef.current = wandOptions }, [wandOptions])
  useEffect(() => { brushSizeRef.current = brushSize }, [brushSize])
  useEffect(() => { brushOpacityRef.current = brushOpacity }, [brushOpacity])
  useEffect(() => { historyRef.current = history }, [history])
  useEffect(() => { symmetryOpenRef.current = symmetryOpen }, [symmetryOpen])
  useEffect(() => { activeTagIdRef.current = activeTagId }, [activeTagId])
  useEffect(() => { stabilizerRef.current = stabilizer }, [stabilizer])
  useEffect(() => { perfectAngleRef.current = perfectAngle }, [perfectAngle])
  useEffect(() => { lineCurveModeRef.current = lineCurveMode }, [lineCurveMode])
  useEffect(() => { polygonSidesRef.current = polygonSides }, [polygonSides])
  useEffect(() => { shapePerfectRatioRef.current = shapePerfectRatio }, [shapePerfectRatio])
  useEffect(() => { shapeCenterOriginRef.current = shapeCenterOrigin }, [shapeCenterOrigin])
  useEffect(() => { liquifyModeRef.current = liquifyMode }, [liquifyMode])
  useEffect(() => { liquifyIntensityRef.current = liquifyIntensity }, [liquifyIntensity])
  useEffect(() => { paletteLockedRef.current = paletteLocked }, [paletteLocked])
  useEffect(() => { snapToGuidesRef.current = snapToGuides }, [snapToGuides])
  useEffect(() => { customBrushesRef.current = customBrushes }, [customBrushes])
  useEffect(() => { activeCustomBrushIdRef.current = activeCustomBrushId }, [activeCustomBrushId])
  useEffect(() => { customObjectsRef.current = customObjects }, [customObjects])
  useEffect(() => { activeCustomObjectIdRef.current = activeCustomObjectId }, [activeCustomObjectId])
  useEffect(() => { strokeAutoAaRef.current = strokeAutoAa }, [strokeAutoAa])
  useEffect(() => { tileToolModeRef.current = tileToolMode }, [tileToolMode])
  useEffect(() => { activeTileRef.current = activeTile }, [activeTile])
  useEffect(() => { customGridRef.current = customGrid }, [customGrid])
  useEffect(() => { isometricGridRef.current = isometricGrid }, [isometricGrid])
  useEffect(() => { perspectiveGuidesRef.current = perspectiveGuides }, [perspectiveGuides])
  useEffect(() => { postProcessingRef.current = postProcessing }, [postProcessing])
  useEffect(() => { activeColorRef.current = activeColor }, [activeColor])
  useEffect(() => { activeAlphaRef.current = activeAlpha }, [activeAlpha])
  useEffect(() => { watercolorModeRef.current = watercolorMode }, [watercolorMode])
  useEffect(() => { sprayModeRef.current = sprayMode }, [sprayMode])
  useEffect(() => { sprayIntensityRef.current = sprayIntensity }, [sprayIntensity])
  useEffect(() => { tilePlacementModeRef.current = tilePlacementMode }, [tilePlacementMode])
  useEffect(() => { selectedTileIdsRef.current = selectedTileIds }, [selectedTileIds])
  useEffect(() => { lineCurveSessionRef.current = lineCurveSession }, [lineCurveSession])
  useEffect(() => { transformSessionRef.current = transformSession }, [transformSession])
  useEffect(() => { galleryEntriesRef.current = galleryEntries }, [galleryEntries])
  useEffect(() => { trashEntriesRef.current = trashEntries }, [trashEntries])
  useEffect(() => { saveToolPresets(toolPresets) }, [toolPresets])
  useEffect(() => { saveCustomBrushes(customBrushes) }, [customBrushes])
  useEffect(() => { saveCustomObjects(customObjects) }, [customObjects])
  useEffect(() => {
    if (tool !== 'selection' || selectionType !== 'polygon') {
      polygonDraftRef.current = []
      polygonDraggingVertexRef.current = false
      setPolygonDraft([])
      setPolygonHover(null)
    }
  }, [tool, selectionType])
  useEffect(() => { symmetryGroupsRef.current = symmetryGroups }, [symmetryGroups])
  useEffect(() => {
    prefsRef.current = prefs
    saveWorkspacePrefs(prefs)
  }, [prefs])

  // P1-1: Initialize IndexedDB storage & crash recovery check on mount
  useEffect(() => {
    let active = true
    void initStudioStorage().then((res) => {
      if (!active) return
      setStorageBackend(res.backend)
      if (res.gallery.length > 0) setGalleryEntries(res.gallery)
      if (res.trash.length > 0) setTrashEntries(res.trash)
      if (res.recovery !== null && res.recovery.dirty) {
        setRecoveryCandidate(res.recovery)
      }
    })
    return () => {
      active = false
    }
  }, [])

  // P0-4: Track live viewport size for PreviewWindow SyncCenter reticle
  useEffect(() => {
    const el = viewportRef.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      setViewportSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
    updateSize()
    const obs = new ResizeObserver(updateSize)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const snapshot = history.present
  const documentModel = snapshot.document
  const { width, height } = documentModel.canvas

  useEffect(() => {
    if (activeTagId !== null) {
      const exists = getAllFrameTags(documentModel).some((t) => t.id === activeTagId)
      if (!exists) setActiveTagId(null)
    }
  }, [documentModel, activeTagId])

  const notify = useCallback((message: string) => {
    setStatus(message)
    if (!prefsRef.current.showToasts) return
    setToast(message)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200)
  }, [])

  const selectColor = useCallback(
    (nextHex: string) => {
      const normalized = nextHex.toLowerCase()
      setActiveColor((prev) => {
        if (prev.toLowerCase() !== normalized) {
          setPreviousColor(prev)
        }
        return normalized
      })
      setRecentColors((prev) => [
        normalized,
        ...prev.filter((c) => c.toLowerCase() !== normalized),
      ].slice(0, 12))
    },
    [],
  )

  const selectTool = useCallback(
    (nextTool: ToolId) => {
      setTool((current) => {
        if (current !== 'eyedropper' && nextTool === 'eyedropper') {
          setPreviousTool(current)
        }
        return nextTool
      })
      notify(TOOL_LABELS[nextTool])
    },
    [notify],
  )

  const composite = useMemo(() => {
    const base = compositeWithOnionSkin(documentModel, prefs.onionSkin)
    return postProcessing.some((e) => e.enabled)
      ? applyPostProcessingPipeline(base, width, height, postProcessing)
      : base
  }, [documentModel, prefs.onionSkin, postProcessing, width, height])

  const previewComposite = useMemo(() => {
    if (!previewPlaying || documentModel.frames.length <= 1) return composite
    const frame = documentModel.frames[previewFrameIdx % documentModel.frames.length]
    const raw = frame !== undefined ? compositeDocument(documentModel, frame.id) : composite
    return postProcessing.some((e) => e.enabled)
      ? applyPostProcessingPipeline(raw, width, height, postProcessing)
      : raw
  }, [composite, documentModel, previewPlaying, previewFrameIdx, postProcessing, width, height])

  const getCanvasRenderOptions = useCallback((): DrawCanvasOptions => {
    const doc = historyRef.current.present.document
    const layer = doc.layers[historyRef.current.present.activeLayerId]
    const tileGrid =
      layer?.kind === 'tilemap' && layer.tilemapConfig !== undefined
        ? { tileWidth: layer.tilemapConfig.tileWidth, tileHeight: layer.tilemapConfig.tileHeight }
        : null
    return {
      showPixelGrid: prefsRef.current.showPixelGrid,
      gridThreshold: prefsRef.current.gridThreshold,
      tiledMode: prefsRef.current.tiledMode,
      checkerLight: prefsRef.current.theme === 'pixquare-classic',
      tileGrid,
      customGrid: customGridRef.current,
      isometricGrid: isometricGridRef.current,
      perspectiveGuides: perspectiveGuidesRef.current,
      guides: doc.guides,
    }
  }, [])

  const renderCompositeToCanvas = useCallback(
    (pixels: Uint8ClampedArray) => {
      const canvas = canvasRef.current
      if (canvas === null) return
      const processed = postProcessingRef.current.some((e) => e.enabled)
        ? applyPostProcessingPipeline(pixels, width, height, postProcessingRef.current)
        : pixels
      drawEditorCanvas(canvas, processed, width, height, renderedZoomRef.current, getCanvasRenderOptions())
    },
    [width, height, getCanvasRenderOptions],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const layer = documentModel.layers[snapshot.activeLayerId]
    const tileGrid =
      layer?.kind === 'tilemap' && layer.tilemapConfig !== undefined
        ? { tileWidth: layer.tilemapConfig.tileWidth, tileHeight: layer.tilemapConfig.tileHeight }
        : null
    drawEditorCanvas(canvas, composite, width, height, renderedZoom, {
      showPixelGrid: prefs.showPixelGrid,
      gridThreshold: prefs.gridThreshold,
      tiledMode: prefs.tiledMode,
      checkerLight: prefs.theme === 'pixquare-classic',
      tileGrid,
      customGrid,
      isometricGrid,
      perspectiveGuides,
      guides: documentModel.guides,
    })
  }, [
    composite,
    documentModel,
    snapshot.activeLayerId,
    width,
    height,
    renderedZoom,
    prefs.showPixelGrid,
    prefs.gridThreshold,
    prefs.tiledMode,
    prefs.theme,
    customGrid,
    isometricGrid,
    perspectiveGuides,
  ])

  useEffect(() => {
    if (isPlaying) {
      playDirectionRef.current = 1
      playLoopCountRef.current = 0
    }
  }, [isPlaying, activeTagId])

  // Main animation playback timer (respects active frame tag loop range, direction, loopCount, and speed multiplier)
  useEffect(() => {
    if (!isPlaying || documentModel.frames.length <= 1) return
    const currentFrame = documentModel.frames.find((f) => f.id === documentModel.activeFrameId)
    const rawDelay = currentFrame?.durationMs ?? 120
    const delay = Math.max(16, Math.round(rawDelay / Math.max(0.2, animationSpeedMultiplier)))
    const timer = window.setTimeout(() => {
      const doc = historyRef.current.present.document
      const frames = doc.frames
      if (frames.length <= 1) return
      const tag =
        activeTagIdRef.current !== null
          ? getAllFrameTags(doc).find((t) => t.id === activeTagIdRef.current)
          : undefined
      const loopStart = tag !== undefined ? Math.max(0, Math.min(frames.length - 1, tag.start)) : 0
      const loopEnd = tag !== undefined ? Math.max(loopStart, Math.min(frames.length - 1, tag.end)) : frames.length - 1
      const direction: TagDirection = tag?.direction ?? 'forward'
      const maxLoops = tag?.loopCount ?? 0
      const idx = frames.findIndex((f) => f.id === doc.activeFrameId)

      let nextIdx = loopStart
      if (loopStart === loopEnd) {
        playLoopCountRef.current += 1
        if (maxLoops > 0 && playLoopCountRef.current >= maxLoops) {
          setIsPlaying(false)
          return
        }
        nextIdx = loopStart
      } else if (direction === 'forward') {
        if (idx < loopStart || idx > loopEnd) {
          nextIdx = loopStart
        } else if (idx >= loopEnd) {
          playLoopCountRef.current += 1
          if (maxLoops > 0 && playLoopCountRef.current >= maxLoops) {
            setIsPlaying(false)
            return
          }
          nextIdx = loopStart
        } else {
          nextIdx = idx + 1
        }
      } else if (direction === 'reverse') {
        if (idx < loopStart || idx > loopEnd) {
          nextIdx = loopEnd
        } else if (idx <= loopStart) {
          playLoopCountRef.current += 1
          if (maxLoops > 0 && playLoopCountRef.current >= maxLoops) {
            setIsPlaying(false)
            return
          }
          nextIdx = loopEnd
        } else {
          nextIdx = idx - 1
        }
      } else {
        // ping-pong
        if (idx < loopStart || idx > loopEnd) {
          playDirectionRef.current = 1
          nextIdx = loopStart
        } else if (playDirectionRef.current === 1) {
          if (idx >= loopEnd) {
            playDirectionRef.current = -1
            nextIdx = Math.max(loopStart, loopEnd - 1)
          } else {
            nextIdx = idx + 1
          }
        } else {
          if (idx <= loopStart) {
            playLoopCountRef.current += 1
            if (maxLoops > 0 && playLoopCountRef.current >= maxLoops) {
              setIsPlaying(false)
              return
            }
            playDirectionRef.current = 1
            nextIdx = Math.min(loopEnd, loopStart + 1)
          } else {
            nextIdx = idx - 1
          }
        }
      }

      const nextFrame = frames[nextIdx]
      if (nextFrame === undefined) return
      setHistory((current) => ({
        ...current,
        present: {
          ...current.present,
          document: setActiveFrame(current.present.document, nextFrame.id),
        },
      }))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [isPlaying, documentModel.activeFrameId, documentModel.frames, animationSpeedMultiplier])

  // Independent Preview animation timer
  useEffect(() => {
    if (!previewPlaying || documentModel.frames.length <= 1) return
    const frame = documentModel.frames[previewFrameIdx % documentModel.frames.length]
    const rawDelay = frame?.durationMs ?? 120
    const delay = Math.max(16, Math.round(rawDelay / Math.max(0.2, animationSpeedMultiplier)))
    const timer = window.setTimeout(() => {
      setPreviewFrameIdx((idx) => (idx + 1) % documentModel.frames.length)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [previewPlaying, previewFrameIdx, documentModel.frames, animationSpeedMultiplier])

  const commitDocument = useCallback(
    (next: EditorSnapshot | ProjectDocument, label: string) => {
      setHistory((current) => {
        const nextSnapshot: EditorSnapshot =
          'document' in next
            ? next
            : { document: next, activeLayerId: current.present.activeLayerId }
        return commitHistory(current, nextSnapshot, label)
      })
      setStatus(label)
    },
    [],
  )

  // Auto-save debounced into IndexedDB + Gallery when enabled + crash recovery journal
  useEffect(() => {
    if (history.past.length === 0) return
    const recoveryTimer = window.setTimeout(() => {
      void writeRecoverySnapshot(documentModel, true).then((res) => {
        if (!res.ok && res.quotaExceeded) {
          setStorageQuotaError(res.error ?? 'Storage quota exceeded')
        }
      })
    }, 350)
    if (!prefs.autoSave) return () => window.clearTimeout(recoveryTimer)
    const timer = window.setTimeout(() => {
      void saveProjectToStudioStorage(documentModel, composite, galleryEntriesRef.current).then((res) => {
        setGalleryEntries(res.entries)
        if (!res.writeResult.ok && res.writeResult.quotaExceeded) {
          setStorageQuotaError(res.writeResult.error ?? 'Storage quota exceeded')
        } else {
          setStorageQuotaError(null)
        }
      })
    }, 900)
    return () => {
      window.clearTimeout(recoveryTimer)
      window.clearTimeout(timer)
    }
  }, [documentModel, composite, prefs.autoSave, history.past.length])

  const handleUndo = useCallback(() => {
    setHistory((current) => undoHistory(current))
    notify('Undo')
  }, [notify])

  const handleRedo = useCallback(() => {
    setHistory((current) => redoHistory(current))
    notify('Redo')
  }, [notify])

  const applySurfaceTransform = useCallback(
    (
      nextPan: Point = panStateRef.current,
      nextZoom: number = zoomRef.current,
      nextRot: number = canvasRotationRef.current,
    ) => {
      const surface = surfaceRef.current
      if (surface === null) return
      const rZoom = renderedZoomRef.current
      const scaleFactor = rZoom > 0 ? nextZoom / rZoom : 1
      const scalePart = Math.abs(scaleFactor - 1) > 1e-4 ? ` scale(${scaleFactor})` : ''
      surface.style.transform = `translate(${nextPan.x}px, ${nextPan.y}px) rotate(${nextRot}deg)${scalePart}`
    },
    [],
  )

  const scheduleZoomPanSync = useCallback(() => {
    if (zoomPanRafRef.current !== null) return
    zoomPanRafRef.current = window.requestAnimationFrame(() => {
      zoomPanRafRef.current = null
      setZoom(zoomRef.current)
      setPan(panStateRef.current)
    })
  }, [])

  const applyImmediateZoomPan = useCallback(
    (nextZoom: number, nextPan: Point, nextRotation?: number) => {
      if (zoomPanRafRef.current !== null) {
        window.cancelAnimationFrame(zoomPanRafRef.current)
        zoomPanRafRef.current = null
      }
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current)
        zoomSettleTimerRef.current = null
      }
      const clamped = clampZoom(nextZoom)
      zoomRef.current = clamped
      renderedZoomRef.current = clamped
      panStateRef.current = nextPan
      if (nextRotation !== undefined) {
        canvasRotationRef.current = nextRotation
        setCanvasRotation(nextRotation)
      }
      setZoom(clamped)
      setRenderedZoom(clamped)
      setPan(nextPan)
      applySurfaceTransform(nextPan, clamped, nextRotation ?? canvasRotationRef.current)
    },
    [applySurfaceTransform],
  )

  const computeFitZoom = useCallback((docWidth: number, docHeight: number): number => {
    const viewport = viewportRef.current
    const fallback = fitZoom(Math.max(docWidth, docHeight))
    if (viewport === null) return fallback
    const rect = viewport.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return fallback
    const style = window.getComputedStyle(viewport)
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
    const availW = Math.max(120, rect.width - padX - 24)
    const availH = Math.max(120, rect.height - padY - 24)
    const maxScale = Math.min(availW / Math.max(1, docWidth), availH / Math.max(1, docHeight))
    const capped = Math.min(fallback, maxScale >= 1 ? Math.floor(maxScale * 2) / 2 : maxScale)
    return clampZoom(capped)
  }, [])

  useEffect(() => {
    return () => {
      if (zoomPanRafRef.current !== null) window.cancelAnimationFrame(zoomPanRafRef.current)
      if (zoomSettleTimerRef.current !== null) window.clearTimeout(zoomSettleTimerRef.current)
    }
  }, [])

  useEffect(() => {
    const fitted = computeFitZoom(width, height)
    if (fitted < zoomRef.current) {
      applyImmediateZoomPan(fitted, { x: 0, y: 0 })
    }
    // Only adjust on initial mount if viewport is narrower/shorter than initial default fitZoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const zoomAt = useCallback(
    (localX: number, localY: number, factor: number) => {
      if (!Number.isFinite(factor) || factor <= 0) return
      const currentZoom = zoomRef.current
      const currentPan = panStateRef.current
      const nextZoom = clampZoom(currentZoom * factor)
      if (nextZoom === currentZoom) return
      const viewport = viewportRef.current
      const surface = surfaceRef.current
      let surfaceCenterLocal: Point = { x: localX, y: localY }
      if (viewport !== null && surface !== null) {
        const vRect = viewport.getBoundingClientRect()
        const sRect = surface.getBoundingClientRect()
        surfaceCenterLocal = {
          x: sRect.left + sRect.width / 2 - vRect.left,
          y: sRect.top + sRect.height / 2 - vRect.top,
        }
      }
      const nextPan = computeAnchoredZoomPan(
        { x: localX, y: localY },
        surfaceCenterLocal,
        currentZoom,
        currentPan,
        nextZoom,
      )
      zoomRef.current = nextZoom
      panStateRef.current = nextPan
      applySurfaceTransform(nextPan, nextZoom, canvasRotationRef.current)
      scheduleZoomPanSync()
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current)
      }
      zoomSettleTimerRef.current = window.setTimeout(() => {
        zoomSettleTimerRef.current = null
        renderedZoomRef.current = zoomRef.current
        setRenderedZoom(zoomRef.current)
        setZoom(zoomRef.current)
        setPan(panStateRef.current)
      }, 80)
    },
    [applySurfaceTransform, scheduleZoomPanSync],
  )

  useEffect(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const modeScale = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1
      const dy = event.deltaY * modeScale
      if (dy === 0) return
      const clampedDy = Math.max(-240, Math.min(240, dy))
      const factor = Math.exp(-clampedDy * 0.00186)
      const bounds = viewport.getBoundingClientRect()
      zoomAt(event.clientX - bounds.left, event.clientY - bounds.top, factor)
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const findActiveCel = useCallback((current: EditorSnapshot) => {
    return findCel(current.document, current.activeLayerId, current.document.activeFrameId)
  }, [])

  const writeRgbaToOsClipboard = useCallback(async (rgba: Uint8ClampedArray, w: number, h: number) => {
    try {
      if (
        typeof navigator === 'undefined' ||
        typeof navigator.clipboard?.write !== 'function' ||
        typeof ClipboardItem === 'undefined'
      ) {
        return
      }
      const pngBlob = await encodePng(rgba, w, h)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
    } catch {
      // Ignore permission / headless browser restrictions and keep internal clipboard intact
    }
  }, [])

  const pasteOsImageBlob = useCallback(
    async (blob: Blob) => {
      try {
        let imgW = 0
        let imgH = 0
        let rawPixels: Uint8ClampedArray | null = null
        if (typeof createImageBitmap === 'function') {
          const bmp = await createImageBitmap(blob)
          imgW = bmp.width
          imgH = bmp.height
          const canvas = document.createElement('canvas')
          canvas.width = imgW
          canvas.height = imgH
          const ctx = canvas.getContext('2d')
          if (ctx !== null) {
            ctx.drawImage(bmp, 0, 0)
            rawPixels = new Uint8ClampedArray(ctx.getImageData(0, 0, imgW, imgH).data)
          }
          bmp.close?.()
        } else {
          const url = URL.createObjectURL(blob)
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image()
              el.onload = () => resolve(el)
              el.onerror = () => reject(new Error('Failed to decode clipboard image'))
              el.src = url
            })
            imgW = img.naturalWidth
            imgH = img.naturalHeight
            const canvas = document.createElement('canvas')
            canvas.width = imgW
            canvas.height = imgH
            const ctx = canvas.getContext('2d')
            if (ctx !== null) {
              ctx.drawImage(img, 0, 0)
              rawPixels = new Uint8ClampedArray(ctx.getImageData(0, 0, imgW, imgH).data)
            }
          } finally {
            URL.revokeObjectURL(url)
          }
        }
        if (rawPixels === null || imgW <= 0 || imgH <= 0) return

        const osClip: PixelClipboard = {
          width: imgW,
          height: imgH,
          indices: new Uint8Array(imgW * imgH),
          rgbaData: rawPixels,
        }
        setClipboard(osClip)
        const current = historyRef.current.present
        if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
          notify('Layer is locked')
          return
        }
        const cel = findActiveCel(current)
        if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
        const destX = selectionRef.current?.rect.x ?? 0
        const destY = selectionRef.current?.rect.y ?? 0
        savePersistedClipboard(imgW, imgH, destX, destY, rawPixels)
        setHasPersistedClipboard(true)
        pasteClipboardIntoWorking(
          working,
          current.document.canvas.width,
          current.document.canvas.height,
          osClip,
          destX,
          destY,
          current.document.palette,
        )
        commitDocument(
          syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
            offsetX: 0,
            offsetY: 0,
            offCanvasPixels: preservedOffCanvas,
          }),
          `Paste ${imgW}×${imgH} OS image`,
        )
      } catch {
        notify('Could not read image from OS clipboard')
      }
    },
    [commitDocument, findActiveCel, notify],
  )

  const handleCopySelection = useCallback(() => {
    if (selection === null) return
    const current = historyRef.current.present
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working } = materializeCelForCanvasEdit(current.document, cel)
    const clip = copySelectionFromWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      selection.mask,
      current.document.palette,
    )
    setClipboard(clip)
    const rgbaForClip = clip.rgbaData ?? new Uint8ClampedArray(clip.width * clip.height * 4)
    const res = savePersistedClipboard(
      clip.width,
      clip.height,
      selection.rect.x,
      selection.rect.y,
      rgbaForClip,
    )
    setHasPersistedClipboard(res.ok || hasPersistedClipboard)
    if (!res.ok && res.quotaExceeded) {
      setStorageQuotaError(res.error ?? 'Storage quota exceeded while saving clipboard')
    }
    void writeRgbaToOsClipboard(rgbaForClip, clip.width, clip.height)
    notify(`Copied ${selection.rect.width}×${selection.rect.height} selection`)
  }, [selection, findActiveCel, notify, hasPersistedClipboard, writeRgbaToOsClipboard])

  const handleCutSelection = useCallback(() => {
    if (selection === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const clip = copySelectionFromWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      selection.mask,
      current.document.palette,
    )
    setClipboard(clip)
    const rgbaForClip = clip.rgbaData ?? new Uint8ClampedArray(clip.width * clip.height * 4)
    const res = savePersistedClipboard(
      clip.width,
      clip.height,
      selection.rect.x,
      selection.rect.y,
      rgbaForClip,
    )
    setHasPersistedClipboard(res.ok || hasPersistedClipboard)
    void writeRgbaToOsClipboard(rgbaForClip, clip.width, clip.height)
    clearSelectionInWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      current.document.palette,
      selection.mask,
    )
    let nextOffCanvas = preservedOffCanvas
    if (selection.offCanvasCoords && selection.offCanvasCoords.length > 0 && nextOffCanvas.length > 0) {
      const selectedOff = new Set(selection.offCanvasCoords.map((p) => `${p.x},${p.y}`))
      nextOffCanvas = nextOffCanvas.filter((p) => !selectedOff.has(`${p.x},${p.y}`))
    }
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: nextOffCanvas,
      }),
      'Cut selection',
    )
  }, [selection, findActiveCel, commitDocument, notify, hasPersistedClipboard, writeRgbaToOsClipboard])

  const handleClearSelection = useCallback(() => {
    if (selection === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    clearSelectionInWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      current.document.palette,
      selection.mask,
    )
    let nextOffCanvas = preservedOffCanvas
    if (selection.offCanvasCoords && selection.offCanvasCoords.length > 0 && nextOffCanvas.length > 0) {
      const selectedOff = new Set(selection.offCanvasCoords.map((p) => `${p.x},${p.y}`))
      nextOffCanvas = nextOffCanvas.filter((p) => !selectedOff.has(`${p.x},${p.y}`))
    }
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: nextOffCanvas,
      }),
      'Clear selection',
    )
  }, [selection, findActiveCel, commitDocument, notify])

  const handlePasteSelection = useCallback(() => {
    const persisted = clipboard === null ? loadPersistedClipboard() : null
    const sourceClip: PixelClipboard | null =
      clipboard ??
      (persisted !== null
        ? {
            width: persisted.width,
            height: persisted.height,
            indices: new Uint8Array(persisted.width * persisted.height),
            rgbaData: persisted.rgba,
          }
        : null)
    if (sourceClip === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const pasteOrig = prefsRef.current.pasteAtOriginalCoord ?? true
    const destX = pasteOrig ? (persisted?.originX ?? selection?.rect.x ?? 0) : (selection?.rect.x ?? 0)
    const destY = pasteOrig ? (persisted?.originY ?? selection?.rect.y ?? 0) : (selection?.rect.y ?? 0)
    pasteClipboardIntoWorking(
      working,
      current.document.canvas.width,
      current.document.canvas.height,
      sourceClip,
      destX,
      destY,
      current.document.palette,
    )
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      'Paste pixels',
    )
  }, [clipboard, selection, findActiveCel, commitDocument, notify])

  const handleSelectAllLayerContent = useCallback(() => {
    const current = historyRef.current.present
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working } = materializeCelForCanvasEdit(current.document, cel)
    const { width: docW, height: docH } = current.document.canvas
    const mask = createLayerContentSelectionMask(working, docW, docH)
    if (mask === null) {
      notify('Current layer has no drawn content to select')
      return
    }
    const nextSel = buildEditorSelectionFromMask(mask, docW, docH)
    setSelection(nextSel)
    if (nextSel !== null) {
      notify(`Selected layer content (${nextSel.rect.width}×${nextSel.rect.height})`)
    }
  }, [findActiveCel, notify])

  const commitPolygonSelection = useCallback(
    (pointsOverride?: readonly Point[]) => {
      const rawPts = pointsOverride ?? polygonDraftRef.current
      const uniquePts: Point[] = []
      for (const p of rawPts) {
        const prev = uniquePts[uniquePts.length - 1]
        if (prev === undefined || prev.x !== p.x || prev.y !== p.y) {
          uniquePts.push(p)
        }
      }
      polygonDraftRef.current = []
      polygonDraggingVertexRef.current = false
      setPolygonDraft([])
      setPolygonHover(null)
      if (uniquePts.length < 3) {
        notify('Polygon needs at least 3 corners')
        return
      }
      const { width: docW, height: docH } = historyRef.current.present.document.canvas
      const polyMask = createSelectionMaskFromShape('polygon', uniquePts, docW, docH)
      const nextSel = combineEditorSelections(
        selectionRef.current,
        polyMask,
        selectionModeRef.current,
        docW,
        docH,
      )
      setSelection(nextSel)
      notify(
        nextSel !== null
          ? `Polygon selected ${nextSel.rect.width}×${nextSel.rect.height}`
          : 'Selection cleared',
      )
    },
    [notify],
  )

  const cancelPolygonSelection = useCallback(() => {
    polygonDraftRef.current = []
    polygonDraggingVertexRef.current = false
    setPolygonDraft([])
    setPolygonHover(null)
    notify('Polygon selection cancelled')
  }, [notify])

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
      if (target instanceof HTMLInputElement) {
        return !['color', 'range', 'checkbox', 'radio', 'button'].includes(target.type)
      }
      return false
    }
    const onPaste = (event: ClipboardEvent): void => {
      if (isTyping(event.target)) return
      const items = Array.from(event.clipboardData?.items ?? [])
      const imgItem = items.find((item) => item.type.startsWith('image/'))
      if (imgItem !== undefined) {
        const blob = imgItem.getAsFile()
        if (blob !== null) {
          event.preventDefault()
          osClipboardHandledAtRef.current = performance.now()
          void pasteOsImageBlob(blob)
        }
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isTyping(event.target)) return
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if (modifier && key === 'y') {
        event.preventDefault()
        handleRedo()
        return
      }
      if (modifier && key === 'a') {
        event.preventDefault()
        handleSelectAllLayerContent()
        return
      }
      if (modifier && key === 'c' && selection !== null) {
        event.preventDefault()
        handleCopySelection()
        return
      }
      if (modifier && key === 'x' && selection !== null) {
        event.preventDefault()
        handleCutSelection()
        return
      }
      if (modifier && key === 'v') {
        if (clipboard !== null || loadPersistedClipboard() !== null) {
          event.preventDefault()
          handlePasteSelection()
          return
        }
        if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.read === 'function') {
          window.setTimeout(() => {
            if (performance.now() - osClipboardHandledAtRef.current < 150) return
            void navigator.clipboard
              .read()
              .then(async (clipItems) => {
                for (const item of clipItems) {
                  const imgType = item.types.find((t) => t.startsWith('image/'))
                  if (imgType !== undefined) {
                    const blob = await item.getType(imgType)
                    await pasteOsImageBlob(blob)
                    break
                  }
                }
              })
              .catch(() => {})
          }, 30)
        }
      }
      if (modifier && key === 't') {
        event.preventDefault()
        if (transformSessionRef.current !== null) {
          commitTransformSession()
        } else {
          enterTransformMode()
        }
        return
      }
      if (event.key === 'Shift') {
        shiftKeyRef.current = true
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selection !== null) {
        event.preventDefault()
        handleClearSelection()
        return
      }
      if (event.key === 'Enter' && lineCurveSessionRef.current !== null) {
        event.preventDefault()
        commitLineCurveSession()
        return
      }
      if (event.key === 'Enter' && transformSessionRef.current !== null) {
        event.preventDefault()
        commitTransformSession()
        return
      }
      if (
        event.key === 'Enter' &&
        toolRef.current === 'selection' &&
        selectionTypeRef.current === 'polygon' &&
        polygonDraftRef.current.length >= 3
      ) {
        event.preventDefault()
        commitPolygonSelection()
        return
      }
      if (event.key === 'Tab') {
        event.preventDefault()
        setNoUiMode((v) => !v)
        return
      }
      if (event.key === 'Escape') {
        if (lineCurveSessionRef.current !== null) {
          cancelLineCurveSession()
          return
        }
        if (transformSessionRef.current !== null) {
          cancelTransformSession()
          return
        }
        if (polygonDraftRef.current.length > 0) {
          cancelPolygonSelection()
          return
        }
        if (selection !== null) setSelection(null)
        setSettingsOpen(false)
        setColorPickerOpen(false)
        setMoreToolsOpen(false)
        setZoomMenuOpen(false)
        setBookmarkPopover(null)
        setSizeBoardOpen(false)
        setSqueezeMenuOpen(false)
        if (noUiMode) setNoUiMode(false)
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        spaceRef.current = true
        return
      }
      if (modifier || event.altKey) return
      if (key === 'b') selectTool('brush')
      else if (key === 'e') selectTool('eraser')
      else if (key === 'i') selectTool('eyedropper')
      else if (key === 'h') selectTool('pan')
      else if (key === 'g') selectTool('fill')
      else if (key === 'l') selectTool('line')
      else if (key === 'r') selectTool('rect')
      else if (key === 's') selectTool('selection')
      else if (key === 'm' || key === 'v') selectTool('move')
      else if (key === 'q') setSqueezeMenuOpen((v) => !v)
      else if (event.key === '[') setBrushSize((s) => Math.max(1, s - 1))
      else if (event.key === ']') setBrushSize((s) => Math.min(32, s + 1))
    }
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.code === 'Space') spaceRef.current = false
      if (event.key === 'Shift') shiftKeyRef.current = false
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [
    handleRedo,
    handleUndo,
    selection,
    clipboard,
    handleCopySelection,
    handleCutSelection,
    handleClearSelection,
    handlePasteSelection,
    pasteOsImageBlob,
    handleSelectAllLayerContent,
    commitPolygonSelection,
    cancelPolygonSelection,
    selectTool,
    noUiMode,
  ])

  function localPoint(event: { clientX: number; clientY: number }): Point {
    const bounds = viewportRef.current?.getBoundingClientRect()
    if (bounds === undefined) return { x: 0, y: 0 }
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function canvasPoint(event: { clientX: number; clientY: number }): Point {
    const bounds = canvasRef.current?.getBoundingClientRect()
    if (bounds === undefined || bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0 }
    const currentZoom = zoomRef.current
    if (canvasRotationRef.current === 0) {
      return {
        x: ((event.clientX - bounds.left) / bounds.width) * (width * currentZoom),
        y: ((event.clientY - bounds.top) / bounds.height) * (height * currentZoom),
      }
    }
    const cx = bounds.left + bounds.width / 2
    const cy = bounds.top + bounds.height / 2
    const dx = event.clientX - cx
    const dy = event.clientY - cy
    const rad = (-canvasRotationRef.current * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    return {
      x: dx * cos - dy * sin + (width * currentZoom) / 2,
      y: dx * sin + dy * cos + (height * currentZoom) / 2,
    }
  }

  function documentPoint(event: { clientX: number; clientY: number }): Point {
    const bounds = canvasRef.current?.getBoundingClientRect()
    if (bounds === undefined) return { x: 0, y: 0 }
    return clientToDocumentPixel(
      event.clientX,
      event.clientY,
      bounds,
      width,
      height,
      zoomRef.current,
      canvasRotationRef.current,
    )
  }

  function paintWithSymmetry(
    working: WorkingPixelBuffer,
    point: Point,
    size: number,
    paletteIndex: number,
    docWidth: number,
    docHeight: number,
    palette: ProjectDocument['palette'],
    opacity: number,
    alphaLock: boolean,
    stampOptions?: {
      readonly shape?: BrushMode
      readonly ditherPattern?: DitherPattern
      readonly shading?: ShadingMode
      readonly selectionMask?: Uint8Array | null
      readonly blendCtx?: StrokeOpacityBlendContext | undefined
      readonly actingAsEraser?: boolean
      readonly tileWrap?: { readonly tileWidth: number; readonly tileHeight: number } | null
      readonly sprayMode?: 'size' | 'opacity'
      readonly sprayIntensity?: number
      readonly rngSeed?: number
      readonly activeHex?: string
      readonly activeAlpha?: number
      readonly watercolor?: boolean
    },
  ): boolean {
    const targets = applySymmetryPoint(
      point,
      symmetryGroupsRef.current,
      symmetryOpenRef.current,
    )
    let painted = false
    for (const target of targets) {
      if (
        stampBrush(
          working,
          target.x,
          target.y,
          size,
          paletteIndex,
          docWidth,
          docHeight,
          palette,
          opacity,
          alphaLock,
          stampOptions,
        )
      ) {
        painted = true
      }
    }
    return painted
  }

  function redrawLineCurveSession(curve: LineCurveSession): void {
    curve.working.copyFrom(curve.baseWorking)
    curve.blendCtx?.touchedMask.fill(0)
    const { width: docWidth, height: docHeight } = curve.colorDocument.canvas
    const samples = cubicBezierPoints(curve.p0, curve.c1, curve.c2, curve.p3)
    const stampOpts = {
      shape: 'square' as const,
      ditherPattern: curve.ditherPattern,
      shading: curve.shadingMode,
      selectionMask: curve.selectionMask,
      blendCtx: curve.blendCtx,
      actingAsEraser: curve.actingAsEraser,
      activeHex: curve.activeHex,
      activeAlpha: curve.activeAlpha,
      watercolor: curve.watercolor,
    }
    for (const sample of samples) {
      paintWithSymmetry(
        curve.working,
        sample,
        curve.brushSize,
        curve.paletteIndex,
        docWidth,
        docHeight,
        curve.blendCtx?.document.palette ?? curve.colorDocument.palette,
        curve.opacity,
        curve.alphaLock,
        stampOpts,
      )
    }
    const palette = curve.blendCtx?.document.palette ?? curve.colorDocument.palette
    curve.compositor.setPalette(palette)
    renderCompositeToCanvas(curve.compositor.renderPreview())
  }

  function commitLineCurveSession(): void {
    const curve = lineCurveSessionRef.current
    if (curve === null) return
    redrawLineCurveSession(curve)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    curveHandleDragRef.current = null
    const finalDoc = curve.blendCtx?.document ?? curve.colorDocument
    const nextDocument = syncLinkedCelBuffer(
      finalDoc,
      curve.celId,
      commitWorkingBuffer(curve.working),
      { offsetX: 0, offsetY: 0, offCanvasPixels: curve.preservedOffCanvas },
    )
    commitDocument(
      { ...historyRef.current.present, document: nextDocument },
      'Bezier Curve',
    )
  }

  function cancelLineCurveSession(): void {
    const curve = lineCurveSessionRef.current
    if (curve === null) return
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    curveHandleDragRef.current = null
    renderCompositeToCanvas(composite)
    setStatus('Curve cancelled')
  }

  function redrawTransformSession(tr: TransformSession): void {
    const current = historyRef.current.present
    const params: SelectionTransformParams = {
      dx: tr.dx,
      dy: tr.dy,
      scaleX: tr.scaleX,
      scaleY: tr.scaleY,
      rotationDeg: tr.rotationDeg,
      skewX: tr.skewX,
      skewY: tr.skewY,
      perspectiveCorners: tr.perspectiveMode ? tr.perspectiveCorners : null,
    }
    const res = applySelectionTransformToMaterializedCel(
      tr.baseWorking,
      tr.baseOffCanvas,
      width,
      height,
      tr.selection,
      params,
      current.document.palette,
    )
    tr.previewWorking.copyFrom(res.working)
    tr.compositor.setWorkingTransform(0, 0, res.offCanvasPixels)
    renderCompositeToCanvas(tr.compositor.renderPreview())
  }

  function updateTransformSession(
    updater: (prev: TransformSession) => TransformSession,
  ): void {
    const curr = transformSessionRef.current
    if (curr === null) return
    const next = updater(curr)
    transformSessionRef.current = next
    setTransformSession(next)
    redrawTransformSession(next)
  }

  function enterTransformMode(): void {
    if (transformSessionRef.current !== null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    let activeSel = selectionRef.current
    if (activeSel === null) {
      const mask = createLayerContentSelectionMask(working, width, height)
      if (mask === null) {
        notify('Select pixels or draw on active layer to transform')
        return
      }
      activeSel = buildEditorSelectionFromMask(mask, width, height)
      if (activeSel === null) return
      setSelection(activeSel)
    }
    const previewWorking = createWorkingFromImmutable(commitWorkingBuffer(working))
    const compositor = createStrokeCompositor(
      current.document,
      current.activeLayerId,
      previewWorking,
      current.document.palette,
      { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
    )
    const { rect } = activeSel
    const session: TransformSession = {
      celId: cel.id,
      selection: activeSel,
      baseWorking: working,
      baseOffCanvas: preservedOffCanvas,
      compositor,
      previewWorking,
      dx: 0,
      dy: 0,
      scaleX: 1,
      scaleY: 1,
      rotationDeg: 0,
      skewX: 0,
      skewY: 0,
      perspectiveMode: false,
      perspectiveCorners: {
        tl: { x: rect.x, y: rect.y },
        tr: { x: rect.x + rect.width, y: rect.y },
        br: { x: rect.x + rect.width, y: rect.y + rect.height },
        bl: { x: rect.x, y: rect.y + rect.height },
      },
    }
    transformSessionRef.current = session
    setTransformSession(session)
    notify('Free Transform active — drag handles, Enter to apply, Esc to cancel')
  }

  function commitTransformSession(): void {
    const tr = transformSessionRef.current
    if (tr === null) return
    transformSessionRef.current = null
    setTransformSession(null)
    transformDragRef.current = null
    const current = historyRef.current.present
    const params: SelectionTransformParams = {
      dx: tr.dx,
      dy: tr.dy,
      scaleX: tr.scaleX,
      scaleY: tr.scaleY,
      rotationDeg: tr.rotationDeg,
      skewX: tr.skewX,
      skewY: tr.skewY,
      perspectiveCorners: tr.perspectiveMode ? tr.perspectiveCorners : null,
    }
    const res = applySelectionTransformToMaterializedCel(
      tr.baseWorking,
      tr.baseOffCanvas,
      width,
      height,
      tr.selection,
      params,
      current.document.palette,
    )
    setSelection(res.transformedSelection)
    commitDocument(
      syncLinkedCelBuffer(current.document, tr.celId, commitWorkingBuffer(res.working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: res.offCanvasPixels,
      }),
      tr.perspectiveMode ? 'Perspective transform' : 'Free transform',
    )
  }

  function cancelTransformSession(): void {
    if (transformSessionRef.current === null) return
    transformSessionRef.current = null
    setTransformSession(null)
    transformDragRef.current = null
    renderCompositeToCanvas(composite)
    setStatus('Transform cancelled')
  }

  function beginStroke(point: Point, pressure = 1): void {
    const current = historyRef.current.present
    const layer = current.document.layers[current.activeLayerId]
    if (layer?.kind === 'reference' || layer?.kind === 'group') {
      setStatus(`Cannot draw on a ${layer.kind} layer`)
      return
    }
    const cel = current.activeLayerId ? findActiveCel(current) : null
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
      setStatus('Active layer has no editable cel')
      return
    }
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus('Layer is locked')
      return
    }

    const activeTool = toolRef.current
    const rawOpacity = brushOpacityRef.current
    const isBlurMode = activeTool === 'brush' && brushModeRef.current === 'blur'
    const zeroOpacityErase =
      rawOpacity <= 0 &&
      ((activeTool === 'brush' && !isBlurMode) || activeTool === 'line' || activeTool === 'rect')
    const initialErasing = activeTool === 'eraser' || zeroOpacityErase
    const isRgbaDoc = current.document.colorMode === 'rgba8' || cel.buffer.kind === 'rgba8'

    let resolution = initialErasing
      ? null
      : isRgbaDoc
        ? { document: current.document, index: 1 }
        : resolveColorIndex(current.document, activeColorRef.current)
    if (!initialErasing && !isRgbaDoc && paletteLockedRef.current) {
      const existingIdx = current.document.palette.colors.findIndex(
        (c) => c.toLowerCase() === activeColorRef.current.toLowerCase(),
      )
      if (existingIdx >= 0) {
        resolution = { document: current.document, index: existingIdx }
      } else {
        const rgb = hexToRgb(activeColorRef.current)
        const nearest = nearestPaletteIndexForRgb(current.document.palette, rgb.r, rgb.g, rgb.b)
        resolution = { document: current.document, index: nearest }
      }
    }
    const opacityParams = resolveStrokeOpacityParams(
      activeTool,
      isBlurMode && rawOpacity <= 0 ? 0 : rawOpacity,
      resolution?.index ?? 0,
    )
    if (!opacityParams.actingAsEraser && resolution === null) {
      setStatus('Palette is full — choose an existing color')
      return
    }
    const erasing = opacityParams.actingAsEraser
    let colorDocument = resolution?.document ?? current.document
    const paletteIndex = opacityParams.paletteIndex
    const size = brushSizeRef.current
    const clampedPressure = Math.max(0.05, Math.min(1, Number.isFinite(pressure) ? pressure : 1))
    const pressureCurveVal = evaluatePressureCurve(
      clampedPressure,
      prefsRef.current.pressureCurve ?? 'linear',
      prefsRef.current.pressureCurveGamma ?? 1,
    )
    const effectiveStrokeSize =
      (prefsRef.current.pressureSizeEnabled ?? true) &&
      clampedPressure < 0.99 &&
      activeTool !== 'line' &&
      activeTool !== 'rect'
        ? Math.max(1, Math.round(size * pressureCurveVal))
        : size
    const opacity = opacityParams.opacity
    const activeBrushMode = erasing
      ? brushModeRef.current === 'round'
        ? 'round'
        : brushModeRef.current === 'custom'
          ? 'custom'
          : 'square'
      : brushModeRef.current
    const baseDither = ditherPatternRef.current
    const activeDither =
      (prefsRef.current.pressureDitherEnabled ?? false) &&
      clampedPressure < 0.85 &&
      activeTool === 'brush'
        ? 'bayer-4x4'
        : baseDither
    const activeShading = erasing ? 'off' : shadingModeRef.current
    const selectionMask = selectionRef.current?.mask ?? null
    const isBase = isBaseLayer(colorDocument, current.activeLayerId)
    const alphaLock = (layer?.alphaLock ?? false) && !isBase
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(colorDocument, cel)

    const isTilemapLayer = layer?.kind === 'tilemap' && layer.tilemapConfig !== undefined
    const tilemapConfig = isTilemapLayer ? (layer.tilemapConfig ?? null) : null
    const tilemapContent = isTilemapLayer ? (cel.tilemapContent ?? null) : null
    const syncTilemap = isTilemapLayer && Boolean(tilemapConfig?.syncMatchingTiles)
    const tileWrap = prefsRef.current.tiledMode
      ? { width: colorDocument.canvas.width, height: colorDocument.canvas.height }
      : isTilemapLayer && tilemapConfig?.wrapEdges
        ? { width: tilemapConfig.tileWidth, height: tilemapConfig.tileHeight }
        : null
    const stampTileWrap = tileWrap !== null ? { tileWidth: tileWrap.width, tileHeight: tileWrap.height } : null

    const isShape = activeTool === 'line' || activeTool === 'rect'
    const isContour = activeTool === 'brush' && activeBrushMode === 'contour'
    const isPixelPerfect =
      prefsRef.current.pixelPerfect &&
      (activeTool === 'brush' || activeTool === 'eraser') &&
      size === 1 &&
      (activeBrushMode === 'square' || activeBrushMode === 'round')
    const needsBase = isShape || isPixelPerfect || isContour || syncTilemap
    const baseWorking = needsBase
      ? createWorkingFromImmutable(commitWorkingBuffer(working))
      : null
    const activeObjectStamp =
      activeTool === 'brush' && !erasing && activeCustomObjectIdRef.current !== null
        ? (customObjectsRef.current.find((o) => o.id === activeCustomObjectIdRef.current) ?? null)
        : null
    const customStamp =
      activeObjectStamp === null && activeBrushMode === 'custom'
        ? (customBrushesRef.current.find((b) => b.id === activeCustomBrushIdRef.current) ??
            customBrushesRef.current[0] ??
            null)
        : null

    const strokeActiveHex = activeColorRef.current
    const strokeActiveAlpha = isRgbaDoc ? activeAlphaRef.current : 255
    const strokeWatercolor = watercolorModeRef.current
    const strokeSprayMode = sprayModeRef.current
    const strokeSprayIntensity = sprayIntensityRef.current
    const rngSeed = (Date.now() ^ (point.x * 73856093) ^ (point.y * 19349663)) >>> 0

    const compositor = createStrokeCompositor(
      colorDocument,
      current.activeLayerId,
      working,
      colorDocument.palette,
      { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
    )
    const needsBlendCtx =
      !isBlurMode &&
      activeTool !== 'liquify' &&
      (opacity < 100 || strokeWatercolor || (isRgbaDoc && strokeActiveAlpha < 255))
    const blendCtx = needsBlendCtx
      ? createStrokeOpacityBlendContext(
          createWorkingFromImmutable(commitWorkingBuffer(working)),
          compositor.getBackdrop(),
          colorDocument,
          isBase,
          paletteLockedRef.current,
          {
            activeHex: strokeActiveHex,
            activeAlpha: strokeActiveAlpha,
            watercolor: strokeWatercolor,
          },
        )
      : undefined

    let stampedCustomAtOrigin = false
    if (pixelInsideDocument(colorDocument, point)) {
      if (activeTool === 'liquify') {
        applyLiquifyBrush(
          working,
          colorDocument.canvas.width,
          colorDocument.canvas.height,
          point,
          point,
          { mode: liquifyModeRef.current, size: effectiveStrokeSize, intensity: liquifyIntensityRef.current },
          colorDocument,
          selectionMask,
        )
      } else if (activeTool === 'rect') {
        const targets = applySymmetryPoint(
          point,
          symmetryGroupsRef.current,
          symmetryOpenRef.current,
        )
        for (const t of targets) {
          if (!pixelInsideDocument(colorDocument, t)) continue
          const offset = t.y * colorDocument.canvas.width + t.x
          if (selectionMask !== null && selectionMask[offset] === 0) continue
          paintPixelWithOpacity(
            working,
            offset,
            paletteIndex,
            blendCtx?.document.palette ?? colorDocument.palette,
            opacity,
            alphaLock,
            erasing,
            blendCtx,
            strokeActiveHex,
            strokeActiveAlpha,
          )
        }
      } else if (activeObjectStamp !== null) {
        const res = stampCustomObject(
          working,
          point.x,
          point.y,
          activeObjectStamp,
          colorDocument,
          alphaLock,
          selectionMask,
          opacity,
          blendCtx,
        )
        colorDocument = res.document
        stampedCustomAtOrigin = true
      } else if (activeTool === 'brush' && activeBrushMode === 'blur') {
        const res = applyBlurStamp(
          working,
          point.x,
          point.y,
          effectiveStrokeSize,
          colorDocument.canvas.width,
          colorDocument.canvas.height,
          colorDocument,
          isBase,
          selectionMask,
          opacity,
          stampTileWrap,
        )
        colorDocument = res.document
      } else if (activeBrushMode === 'custom' && customStamp !== null) {
        const res = stampCustomBrush(
          working,
          point.x,
          point.y,
          customStamp,
          colorDocument,
          alphaLock,
          erasing,
          selectionMask,
          opacity,
          blendCtx,
        )
        colorDocument = res.document
        stampedCustomAtOrigin = true
      } else {
        paintWithSymmetry(
          working,
          point,
          isContour ? 1 : effectiveStrokeSize,
          paletteIndex,
          colorDocument.canvas.width,
          colorDocument.canvas.height,
          blendCtx?.document.palette ?? colorDocument.palette,
          opacity,
          alphaLock,
          {
            shape: isContour ? 'square' : activeBrushMode,
            ditherPattern: activeDither,
            shading: activeShading,
            selectionMask,
            blendCtx,
            actingAsEraser: erasing,
            tileWrap: stampTileWrap,
            sprayMode: strokeSprayMode,
            sprayIntensity: strokeSprayIntensity,
            rngSeed,
            activeHex: strokeActiveHex,
            activeAlpha: strokeActiveAlpha,
            watercolor: strokeWatercolor,
          },
        )
      }
      if (syncTilemap && baseWorking !== null && tilemapConfig !== null) {
        syncMatchingTilemapCells(
          working,
          baseWorking,
          colorDocument.canvas.width,
          colorDocument.canvas.height,
          blendCtx?.document.palette ?? colorDocument.palette,
          tilemapConfig,
          point,
          tilemapContent,
        )
      }
    }

    if (blendCtx !== undefined && blendCtx.document !== colorDocument) {
      colorDocument = blendCtx.document
    }
    compositor.setPalette(colorDocument.palette)

    const label = erasing
      ? zeroOpacityErase
        ? 'Erase (0% opacity)'
        : 'Erase'
      : activeObjectStamp !== null
        ? `Stamp ${activeObjectStamp.name}`
        : activeTool === 'liquify'
          ? `Liquify (${liquifyModeRef.current})`
          : activeTool === 'line'
            ? lineCurveModeRef.current
              ? 'Bezier Curve'
              : 'Line'
            : activeTool === 'rect'
              ? shapeModeRef.current.startsWith('polygon')
                ? 'Polygon'
                : 'Shape'
              : activeBrushMode === 'blur'
                ? 'Blur stroke'
                : isContour
                  ? 'Contour fill'
                  : activeShading !== 'off'
                    ? `Shade (${activeShading})`
                    : 'Brush stroke'

    strokeRef.current = {
      working,
      baseWorking,
      preservedOffCanvas,
      tool: activeTool,
      brushMode: activeBrushMode,
      ditherPattern: activeDither,
      shadingMode: activeShading,
      shapeMode: shapeModeRef.current,
      brushSize: size,
      celId: cel.id,
      colorDocument,
      paletteIndex,
      activeHex: strokeActiveHex,
      activeAlpha: strokeActiveAlpha,
      watercolor: strokeWatercolor,
      sprayMode: strokeSprayMode,
      sprayIntensity: strokeSprayIntensity,
      rngSeed,
      tileWrap,
      isTilemapLayer,
      tilemapConfig,
      tilemapContent,
      opacity,
      actingAsEraser: erasing,
      alphaLock,
      pixelPerfect: isPixelPerfect,
      strokeAutoAa: strokeAutoAaRef.current,
      selectionMask,
      label,
      compositor,
      blendCtx,
      origin: point,
      rawPoints: [point],
      last: point,
      lastCustomBrushPoint: stampedCustomAtOrigin ? point : null,
    }

    renderCompositeToCanvas(compositor.renderPreview())
  }

  function snapPointWithGuides(pt: Point, doc: ProjectDocument): Point {
    return snapPointToActiveGuides(pt, {
      snapEnabled: snapToGuidesRef.current,
      guides: doc.guides,
      customGrid: customGridRef.current,
      isometricGrid: isometricGridRef.current,
      perspectiveGuides: perspectiveGuidesRef.current,
      canvasHeight: doc.canvas.height,
      threshold: 2,
    })
  }

  function continueStroke(rawPoint: Point, pressure = 1): void {
    const session = strokeRef.current
    if (session === null) return
    const { width: docWidth, height: docHeight } = session.colorDocument.canvas
    const point =
      (session.tool === 'brush' || session.tool === 'eraser') && stabilizerRef.current > 0
        ? stabilizePoint(session.last, rawPoint, stabilizerRef.current)
        : rawPoint

    const clampedPressure = Math.max(0.05, Math.min(1, Number.isFinite(pressure) ? pressure : 1))
    const pressureCurveVal = evaluatePressureCurve(
      clampedPressure,
      prefsRef.current.pressureCurve ?? 'linear',
      prefsRef.current.pressureCurveGamma ?? 1,
    )
    const activeStrokeBrushSize =
      (prefsRef.current.pressureSizeEnabled ?? true) &&
      clampedPressure < 0.99 &&
      session.tool !== 'line' &&
      session.tool !== 'rect'
        ? Math.max(1, Math.round(session.brushSize * pressureCurveVal))
        : session.brushSize
    const stepDither =
      (prefsRef.current.pressureDitherEnabled ?? false) &&
      clampedPressure < 0.85 &&
      session.tool === 'brush'
        ? ('bayer-4x4' as const)
        : session.ditherPattern

    const stampTileWrap =
      session.tileWrap !== null
        ? { tileWidth: session.tileWrap.width, tileHeight: session.tileWrap.height }
        : null
    const stampOpts = {
      shape: session.brushMode === 'contour' ? ('square' as const) : session.brushMode,
      ditherPattern: stepDither,
      shading: session.shadingMode,
      selectionMask: session.selectionMask,
      blendCtx: session.blendCtx,
      actingAsEraser: session.actingAsEraser,
      tileWrap: stampTileWrap,
      sprayMode: session.sprayMode,
      sprayIntensity: session.sprayIntensity,
      rngSeed: (session.rngSeed ^ (point.x * 73856093) ^ (point.y * 19349663)) >>> 0,
      activeHex: session.activeHex,
      activeAlpha: session.activeAlpha,
      watercolor: session.watercolor,
    }
    let painted = false

    const activeObjectStamp =
      session.tool === 'brush' && !session.actingAsEraser && activeCustomObjectIdRef.current !== null
        ? (customObjectsRef.current.find((o) => o.id === activeCustomObjectIdRef.current) ?? null)
        : null

    if (session.tool === 'liquify') {
      const targets = applySymmetryPoint(
        point,
        symmetryGroupsRef.current,
        symmetryOpenRef.current,
      )
      const prevTargets = applySymmetryPoint(
        session.last,
        symmetryGroupsRef.current,
        symmetryOpenRef.current,
      )
      for (let i = 0; i < targets.length; i += 1) {
        const tp = targets[i]!
        const pp = prevTargets[i] ?? session.last
        if (
          applyLiquifyBrush(
            session.working,
            docWidth,
            docHeight,
            tp,
            pp,
            {
              mode: liquifyModeRef.current,
              size: activeStrokeBrushSize,
              intensity: liquifyIntensityRef.current,
            },
            session.colorDocument,
            session.selectionMask,
          )
        ) {
          painted = true
        }
      }
      painted = true
    } else if (session.tool === 'line' && session.baseWorking !== null) {
      session.working.copyFrom(session.baseWorking)
      session.blendCtx?.touchedMask.fill(0)
      let targetEnd = snapPointWithGuides(point, session.colorDocument)
      if (perfectAngleRef.current) {
        targetEnd = snapPointToPixelAngle(session.origin, targetEnd)
      }
      const samples = linePoints(session.origin, targetEnd)
      for (const sample of samples) {
        if (
          paintWithSymmetry(
            session.working,
            sample,
            session.brushSize,
            session.paletteIndex,
            docWidth,
            docHeight,
            session.blendCtx?.document.palette ?? session.colorDocument.palette,
            session.opacity,
            session.alphaLock,
            stampOpts,
          )
        ) {
          painted = true
        }
      }
      painted = true
    } else if (session.tool === 'rect' && session.baseWorking !== null) {
      session.working.copyFrom(session.baseWorking)
      session.blendCtx?.touchedMask.fill(0)
      const snappedTo = snapPointWithGuides(point, session.colorDocument)
      const bounds = resolveShapeBounds(
        session.origin,
        snappedTo,
        shapePerfectRatioRef.current,
        shapeCenterOriginRef.current,
      )
      const samples =
        session.shapeMode === 'rect-outline'
          ? rectOutlinePoints(bounds.from, bounds.to)
          : session.shapeMode === 'rect-filled'
            ? rectFilledPoints(bounds.from, bounds.to)
            : session.shapeMode === 'ellipse-outline'
              ? ellipsePoints(bounds.from, bounds.to, false)
              : session.shapeMode === 'ellipse-filled'
                ? ellipsePoints(bounds.from, bounds.to, true)
                : session.shapeMode === 'polygon-outline'
                  ? regularPolygonPoints(bounds.from, bounds.to, polygonSidesRef.current, false)
                  : regularPolygonPoints(bounds.from, bounds.to, polygonSidesRef.current, true)

      for (const sample of samples) {
        const targets = applySymmetryPoint(
          sample,
          symmetryGroupsRef.current,
          symmetryOpenRef.current,
        )
        for (const t of targets) {
          if (!pixelInsideDocument(session.colorDocument, t)) continue
          const offset = t.y * docWidth + t.x
          if (session.selectionMask !== null && session.selectionMask[offset] === 0) continue
          paintPixelWithOpacity(
            session.working,
            offset,
            session.paletteIndex,
            session.blendCtx?.document.palette ?? session.colorDocument.palette,
            session.opacity,
            session.alphaLock,
            session.actingAsEraser,
            session.blendCtx,
            session.activeHex,
            session.activeAlpha,
          )
        }
      }
      painted = true
    } else if (activeObjectStamp !== null) {
      const minSpacing = Math.max(activeObjectStamp.width, activeObjectStamp.height)
      if (
        session.lastCustomBrushPoint === null ||
        Math.hypot(point.x - session.lastCustomBrushPoint.x, point.y - session.lastCustomBrushPoint.y) >= minSpacing
      ) {
        const res = stampCustomObject(
          session.working,
          point.x,
          point.y,
          activeObjectStamp,
          session.colorDocument,
          session.alphaLock,
          session.selectionMask,
          session.opacity,
          session.blendCtx,
        )
        session.colorDocument = res.document
        session.lastCustomBrushPoint = point
        if (res.changed) painted = true
      }
    } else if (session.brushMode === 'blur') {
      const isBase = isBaseLayer(session.colorDocument, historyRef.current.present.activeLayerId)
      for (const sample of linePoints(session.last, point)) {
        const res = applyBlurStamp(
          session.working,
          sample.x,
          sample.y,
          activeStrokeBrushSize,
          docWidth,
          docHeight,
          session.colorDocument,
          isBase,
          session.selectionMask,
          session.opacity,
          stampTileWrap,
        )
        session.colorDocument = res.document
        if (res.changed) painted = true
      }
    } else if (session.brushMode === 'custom') {
      const stamp =
        customBrushesRef.current.find((b) => b.id === activeCustomBrushIdRef.current) ??
        customBrushesRef.current[0]
      if (stamp !== undefined) {
        const isAligned = stamp.spacingMode === 'aligned'
        const minSpacing = Math.max(1, stamp.spacingPx ?? Math.max(1, stamp.width))
        const distFromLast =
          session.lastCustomBrushPoint === null
            ? Infinity
            : Math.hypot(point.x - session.lastCustomBrushPoint.x, point.y - session.lastCustomBrushPoint.y)
        if (!isAligned || distFromLast >= minSpacing) {
          const res = stampCustomBrush(
            session.working,
            point.x,
            point.y,
            stamp,
            session.colorDocument,
            session.alphaLock,
            session.actingAsEraser,
            session.selectionMask,
            session.opacity,
            session.blendCtx,
          )
          session.colorDocument = res.document
          session.lastCustomBrushPoint = point
          if (res.changed) painted = true
        }
      }
    } else if (session.pixelPerfect && session.baseWorking !== null) {
      for (const pt of linePoints(session.last, point)) {
        const prev = session.rawPoints[session.rawPoints.length - 1]
        if (prev === undefined || prev.x !== pt.x || prev.y !== pt.y) {
          session.rawPoints.push(pt)
        }
      }
      session.working.copyFrom(session.baseWorking)
      session.blendCtx?.touchedMask.fill(0)
      const filtered = filterPixelPerfect(session.rawPoints)
      for (const sample of filtered) {
        if (
          paintWithSymmetry(
            session.working,
            sample,
            1,
            session.paletteIndex,
            docWidth,
            docHeight,
            session.blendCtx?.document.palette ?? session.colorDocument.palette,
            session.opacity,
            session.alphaLock,
            stampOpts,
          )
        ) {
          painted = true
        }
      }
    } else {
      for (const sample of linePoints(session.last, point)) {
        if (session.brushMode === 'contour') {
          const prev = session.rawPoints[session.rawPoints.length - 1]
          if (prev === undefined || prev.x !== sample.x || prev.y !== sample.y) {
            session.rawPoints.push(sample)
          }
        }
        if (
          paintWithSymmetry(
            session.working,
            sample,
            session.brushMode === 'contour' ? 1 : activeStrokeBrushSize,
            session.paletteIndex,
            docWidth,
            docHeight,
            session.blendCtx?.document.palette ?? session.colorDocument.palette,
            session.opacity,
            session.alphaLock,
            {
              ...stampOpts,
              rngSeed: (session.rngSeed ^ (sample.x * 73856093) ^ (sample.y * 19349663)) >>> 0,
            },
          )
        ) {
          painted = true
        }
      }
    }
    session.last = point

    if (
      painted &&
      session.isTilemapLayer &&
      session.tilemapConfig?.syncMatchingTiles &&
      session.baseWorking !== null
    ) {
      syncMatchingTilemapCells(
        session.working,
        session.baseWorking,
        docWidth,
        docHeight,
        session.blendCtx?.document.palette ?? session.colorDocument.palette,
        session.tilemapConfig,
        session.origin,
        session.tilemapContent,
      )
    }

    if (session.blendCtx !== undefined && session.blendCtx.document !== session.colorDocument) {
      session.colorDocument = session.blendCtx.document
    }
    session.compositor.setPalette(session.colorDocument.palette)

    if (painted) {
      renderCompositeToCanvas(session.compositor.renderPreview())
    }
  }

  function finishStroke(): void {
    const session = strokeRef.current
    if (session === null) return
    strokeRef.current = null
    if (
      session.tool === 'brush' &&
      session.brushMode === 'contour' &&
      session.rawPoints.length >= 3
    ) {
      const { width: docWidth, height: docHeight } = session.colorDocument.canvas
      for (const filledPt of polygonFillPoints(session.rawPoints)) {
        paintWithSymmetry(
          session.working,
          filledPt,
          1,
          session.paletteIndex,
          docWidth,
          docHeight,
          session.blendCtx?.document.palette ?? session.colorDocument.palette,
          session.opacity,
          session.alphaLock,
          {
            shape: 'square',
            shading: session.shadingMode,
            selectionMask: session.selectionMask,
            blendCtx: session.blendCtx,
            actingAsEraser: session.actingAsEraser,
            activeHex: session.activeHex,
            activeAlpha: session.activeAlpha,
            watercolor: session.watercolor,
          },
        )
      }
      if (session.blendCtx !== undefined && session.blendCtx.document !== session.colorDocument) {
        session.colorDocument = session.blendCtx.document
      }
    }

    // P0-5: Two-stage Bezier curve workflow — drag endpoints, then adjust interactive control handles
    if (session.tool === 'line' && lineCurveModeRef.current && session.baseWorking !== null) {
      let targetEnd = snapPointWithGuides(session.last, session.colorDocument)
      if (perfectAngleRef.current) {
        targetEnd = snapPointToPixelAngle(session.origin, targetEnd)
      }
      const dx = targetEnd.x - session.origin.x
      const dy = targetEnd.y - session.origin.y
      const c1 = {
        x: Math.round(session.origin.x + dx * 0.33 - dy * 0.25),
        y: Math.round(session.origin.y + dy * 0.33 + dx * 0.25),
      }
      const c2 = {
        x: Math.round(session.origin.x + dx * 0.66 - dy * 0.25),
        y: Math.round(session.origin.y + dy * 0.66 + dx * 0.25),
      }
      const nextCurve: LineCurveSession = {
        celId: session.celId,
        working: session.working,
        baseWorking: session.baseWorking,
        preservedOffCanvas: session.preservedOffCanvas,
        colorDocument: session.colorDocument,
        compositor: session.compositor,
        blendCtx: session.blendCtx,
        paletteIndex: session.paletteIndex,
        activeHex: session.activeHex,
        activeAlpha: session.activeAlpha,
        watercolor: session.watercolor,
        brushSize: session.brushSize,
        opacity: session.opacity,
        actingAsEraser: session.actingAsEraser,
        alphaLock: session.alphaLock,
        selectionMask: session.selectionMask,
        ditherPattern: session.ditherPattern,
        shadingMode: session.shadingMode,
        p0: session.origin,
        p3: targetEnd,
        c1,
        c2,
      }
      lineCurveSessionRef.current = nextCurve
      setLineCurveSession(nextCurve)
      redrawLineCurveSession(nextCurve)
      notify('Drag curve handles, press Enter or Apply to commit')
      return
    }

    if (
      session.strokeAutoAa &&
      !session.actingAsEraser &&
      (session.tool === 'brush' || session.tool === 'line' || session.tool === 'rect')
    ) {
      const aaRes = applyAutoAntiAliasing(
        session.working,
        session.colorDocument.canvas.width,
        session.colorDocument.canvas.height,
        session.colorDocument,
        { corners: ['tl', 'tr', 'bl', 'br'], intensity: 55 },
        isBaseLayer(session.colorDocument, historyRef.current.present.activeLayerId),
        session.selectionMask,
      )
      session.colorDocument = aaRes.document
    }

    if (
      session.isTilemapLayer &&
      session.tilemapConfig?.syncMatchingTiles &&
      session.baseWorking !== null
    ) {
      syncMatchingTilemapCells(
        session.working,
        session.baseWorking,
        session.colorDocument.canvas.width,
        session.colorDocument.canvas.height,
        session.blendCtx?.document.palette ?? session.colorDocument.palette,
        session.tilemapConfig,
        session.origin,
        session.tilemapContent,
      )
    }

    const current = historyRef.current.present
    const baseDocument =
      session.colorDocument === current.document ? current.document : session.colorDocument
    const nextDocument = syncLinkedCelBuffer(
      baseDocument,
      session.celId,
      commitWorkingBuffer(session.working),
      { offsetX: 0, offsetY: 0, offCanvasPixels: session.preservedOffCanvas },
    )
    commitDocument({ ...current, document: nextDocument }, session.label)
  }

  function performBucketFillAt(startPt: Point, endPt: Point, colorHex: string): void {
    const current = historyRef.current.present
    const layer = current.document.layers[current.activeLayerId]
    if (layer?.kind === 'reference' || layer?.kind === 'group') {
      setStatus(`Cannot fill a ${layer.kind} layer`)
      return
    }
    const cel = current.activeLayerId ? findActiveCel(current) : null
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
      setStatus('Active layer has no editable cel')
      return
    }
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus('Layer is locked')
      return
    }
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const syncTilemap = layer?.kind === 'tilemap' && Boolean(layer.tilemapConfig?.syncMatchingTiles)
    const baseWorking = syncTilemap ? createWorkingFromImmutable(commitWorkingBuffer(working)) : null
    const opts = bucketOptionsRef.current
    const fillOpacity = brushOpacityRef.current
    const isBase = isBaseLayer(current.document, current.activeLayerId)
    const backdropRgba =
      fillOpacity < 100
        ? createStrokeCompositor(
            current.document,
            current.activeLayerId,
            working,
            current.document.palette,
            { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
          ).getBackdrop()
        : null
    const tileWrap = prefsRef.current.tiledMode
      ? { tileWidth: current.document.canvas.width, tileHeight: current.document.canvas.height }
      : layer?.kind === 'tilemap' && layer.tilemapConfig?.wrapEdges
        ? { tileWidth: layer.tilemapConfig.tileWidth, tileHeight: layer.tilemapConfig.tileHeight }
        : null
    const targets = applySymmetryPoint(
      startPt,
      symmetryGroupsRef.current,
      symmetryOpenRef.current,
    )
    let workingDoc = current.document
    let anyChanged = false

    for (const t of targets) {
      const res = applyAdvancedBucketFill(
        working,
        workingDoc,
        t,
        opts.fillMode === 'solid' ? t : endPt,
        colorHex,
        previousColor,
        opts,
        shadingModeRef.current,
        selectionRef.current?.mask ?? null,
        fillOpacity,
        backdropRgba,
        isBase,
        current.document.colorMode === 'rgba8' ? activeAlphaRef.current : 255,
        watercolorModeRef.current,
        tileWrap,
      )
      workingDoc = res.document
      if (res.changed) anyChanged = true
    }

    if (!anyChanged) {
      setStatus('Nothing to fill')
      return
    }
    if (syncTilemap && baseWorking !== null && layer.tilemapConfig !== undefined) {
      syncMatchingTilemapCells(
        working,
        baseWorking,
        workingDoc.canvas.width,
        workingDoc.canvas.height,
        workingDoc.palette,
        layer.tilemapConfig,
        startPt,
        cel.tilemapContent ?? null,
      )
    }
    const nextDocument = syncLinkedCelBuffer(
      workingDoc,
      cel.id,
      commitWorkingBuffer(working),
      { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
    )
    commitDocument(
      { ...current, document: nextDocument },
      opts.fillMode === 'solid' ? 'Color bucket fill' : `Gradient fill (${opts.fillMode})`,
    )
  }

  function clearTouchTimers(): void {
    const state = touchTapStateRef.current
    if (state === null) return
    if (state.holdTimer !== null) {
      window.clearTimeout(state.holdTimer)
      state.holdTimer = null
    }
    if (state.repeatTimer !== null) {
      window.clearInterval(state.repeatTimer)
      state.repeatTimer = null
    }
  }

  function clearLongPressTimer(): void {
    const lp = longPressPickerRef.current
    if (lp !== null && lp.timer !== null) {
      window.clearTimeout(lp.timer)
      lp.timer = null
    }
  }

  function sampleQuickEyedropperAt(clientX: number, clientY: number): void {
    const pt = documentPoint({ clientX, clientY })
    if (!pixelInsideDocument(documentModel, pt)) return
    const sampled = sampleComposite(documentModel, pt.x, pt.y)
    if (sampled !== null && sampled.a > 0) {
      const color = colorToHex(sampled)
      selectColor(color)
      setStatus(`Quick picker sampled ${color}`)
    }
  }

  function beginGesture(): void {
    if (strokeRef.current !== null) {
      strokeRef.current = null
      const canvas = canvasRef.current
      if (canvas !== null) {
        drawEditorCanvas(canvas, composite, width, height, renderedZoomRef.current, {
          showPixelGrid: prefsRef.current.showPixelGrid,
          gridThreshold: prefsRef.current.gridThreshold,
          tiledMode: prefsRef.current.tiledMode,
          checkerLight: prefsRef.current.theme === 'pixquare-classic',
        })
      }
    }
    panRef.current = null
    const points = [...touchesRef.current.values()]
    if (points.length < 2) return
    const [first, second] = points
    if (first === undefined || second === undefined) return
    const initialDist = distance(first, second)
    gestureRef.current = {
      distance: initialDist,
      angle: angleBetween(first, second),
      center: midpoint(first, second),
      startTime: performance.now(),
      startDistance: initialDist,
    }
  }

  function moveGesture(): void {
    const gesture = gestureRef.current
    const points = [...touchesRef.current.values()]
    if (gesture === null || points.length < 2) return
    const [first, second] = points
    if (first === undefined || second === undefined) return
    if (gesture.distance <= 0) return

    const currentDist = distance(first, second)
    if (
      prefsRef.current.quickPinchFit &&
      gesture.startDistance > 36 &&
      currentDist / gesture.startDistance <= 0.62 &&
      performance.now() - gesture.startTime <= 260
    ) {
      gestureRef.current = null
      fitView()
      notify('Quick pinch: fit canvas')
      return
    }

    const currentCenter = midpoint(first, second)
    const nextPan = {
      x: panStateRef.current.x + currentCenter.x - gesture.center.x,
      y: panStateRef.current.y + currentCenter.y - gesture.center.y,
    }
    panStateRef.current = nextPan

    const currentAngle = angleBetween(first, second)
    if (prefsRef.current.canvasRotationEnabled) {
      let deltaRad = currentAngle - gesture.angle
      if (deltaRad > Math.PI) deltaRad -= Math.PI * 2
      if (deltaRad < -Math.PI) deltaRad += Math.PI * 2
      const deltaDeg = (deltaRad * 180) / Math.PI
      if (Math.abs(deltaDeg) > 0.2) {
        const nextRot = (canvasRotationRef.current + deltaDeg) % 360
        canvasRotationRef.current = nextRot
        setCanvasRotation(nextRot)
      }
    }

    applySurfaceTransform(nextPan, zoomRef.current, canvasRotationRef.current)
    const local = localPoint({ clientX: currentCenter.x, clientY: currentCenter.y })
    const zoomBefore = zoomRef.current
    zoomAt(local.x, local.y, currentDist / gesture.distance)
    if (zoomRef.current === zoomBefore) {
      scheduleZoomPanSync()
    }
    gestureRef.current = {
      distance: currentDist,
      angle: currentAngle,
      center: currentCenter,
      startTime: gesture.startTime,
      startDistance: gesture.startDistance,
    }
  }

  function runPencilDoubleTap(): void {
    const action = prefsRef.current.pencilDoubleTapAction
    if (action === 'eraser') {
      selectTool(toolRef.current === 'eraser' ? 'brush' : 'eraser')
    } else if (action === 'eyedropper') {
      selectTool(toolRef.current === 'eyedropper' ? previousTool : 'eyedropper')
    } else if (action === 'grid') {
      setPrefs((p) => {
        const next = !p.showPixelGrid
        notify(next ? 'Pixel grid ON' : 'Pixel grid OFF')
        return { ...p, showPixelGrid: next }
      })
    } else if (action === 'undo') {
      handleUndo()
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.pointerType === 'pen') {
      // Apple Pencil Pro squeeze button (button 5 / buttons bit 32)
      if (event.button === 5 || (event.buttons & 32) !== 0) {
        event.preventDefault()
        setSqueezeMenuOpen(true)
        event.currentTarget.setPointerCapture(event.pointerId)
        return
      }
      // Apple Pencil double-tap secondary button
      if (event.button === 2) {
        event.preventDefault()
        runPencilDoubleTap()
        return
      }
    }

    if (event.pointerType === 'touch') {
      touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      event.currentTarget.setPointerCapture(event.pointerId)
      const count = touchesRef.current.size

      if (count === 1) {
        const starts = new Map<number, Point>([[event.pointerId, { x: event.clientX, y: event.clientY }]])
        touchTapStateRef.current = {
          maxCount: 1,
          startTime: performance.now(),
          moved: false,
          startPoints: starts,
          holdTimer: null,
          repeatTimer: null,
          holdTriggered: false,
        }
        if (prefsRef.current.longPressEyedropper) {
          clearLongPressTimer()
          const lpClient = { x: event.clientX, y: event.clientY }
          const lpTimer = window.setTimeout(() => {
            const lp = longPressPickerRef.current
            if (lp === null || lp.pointerId !== event.pointerId || touchesRef.current.size !== 1) return
            lp.active = true
            strokeRef.current = null
            selectionStartRef.current = null
            if (canvasRef.current !== null) {
              drawEditorCanvas(canvasRef.current, composite, width, height, renderedZoomRef.current, {
                showPixelGrid: prefsRef.current.showPixelGrid,
                gridThreshold: prefsRef.current.gridThreshold,
                tiledMode: prefsRef.current.tiledMode,
                checkerLight: prefsRef.current.theme === 'pixquare-classic',
              })
            }
            sampleQuickEyedropperAt(lp.startClient.x, lp.startClient.y)
          }, 480)
          longPressPickerRef.current = {
            pointerId: event.pointerId,
            startClient: lpClient,
            timer: lpTimer,
            active: false,
          }
        }
      } else {
        clearLongPressTimer()
        longPressPickerRef.current = null
        clearTouchTimers()
        if (touchTapStateRef.current !== null) {
          touchTapStateRef.current.maxCount = Math.max(touchTapStateRef.current.maxCount, count)
          touchTapStateRef.current.startPoints.set(event.pointerId, { x: event.clientX, y: event.clientY })
          if (count === 2 || count === 3) {
            const modeCount = count
            touchTapStateRef.current.holdTimer = window.setTimeout(() => {
              const st = touchTapStateRef.current
              if (st === null || st.moved || touchesRef.current.size !== modeCount) return
              st.holdTriggered = true
              gestureRef.current = null
              if (modeCount === 2) handleUndo()
              else handleRedo()
              st.repeatTimer = window.setInterval(() => {
                if (modeCount === 2) handleUndo()
                else handleRedo()
              }, 150)
            }, 420)
          }
        }
        if (count === 2) {
          threeFingerSlideRef.current = null
          beginGesture()
          return
        }
        if (count === 3) {
          gestureRef.current = null
          const pts = [...touchesRef.current.values()]
          const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length
          const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length
          threeFingerSlideRef.current = {
            originCenter: { x: cx, y: cy },
            startSize: brushSizeRef.current,
            startOpacity: brushOpacityRef.current,
            frameSwitched: false,
          }
          return
        }
        return
      }
    } else if (event.pointerType === 'pen' && prefsRef.current.longPressEyedropper) {
      clearLongPressTimer()
      const lpClient = { x: event.clientX, y: event.clientY }
      const lpTimer = window.setTimeout(() => {
        const lp = longPressPickerRef.current
        if (lp === null || lp.pointerId !== event.pointerId) return
        lp.active = true
        strokeRef.current = null
        if (canvasRef.current !== null) {
          drawEditorCanvas(canvasRef.current, composite, width, height, renderedZoomRef.current, {
            showPixelGrid: prefsRef.current.showPixelGrid,
            gridThreshold: prefsRef.current.gridThreshold,
            tiledMode: prefsRef.current.tiledMode,
            checkerLight: prefsRef.current.theme === 'pixquare-classic',
          })
        }
        sampleQuickEyedropperAt(lp.startClient.x, lp.startClient.y)
      }, 480)
      longPressPickerRef.current = {
        pointerId: event.pointerId,
        startClient: lpClient,
        timer: lpTimer,
        active: false,
      }
    }

    if (spaceRef.current || toolRef.current === 'pan' || event.button === 1) {
      panRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
      viewportRef.current?.classList.add('panning')
      event.currentTarget.setPointerCapture(event.pointerId)
      setStatus('Panning')
      return
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return

    const point = documentPoint(event)
    lastPointerRef.current = point
    setPointer(point)
    if (lineCurveSessionRef.current !== null && !curveHandleDragRef.current) {
      commitLineCurveSession()
      return
    }
    if (transformSessionRef.current !== null && !transformDragRef.current) {
      const tr = transformSessionRef.current
      const { rect } = tr.selection
      const cx = rect.x + rect.width / 2 + tr.dx
      const cy = rect.y + rect.height / 2 + tr.dy
      const hw = (rect.width * Math.abs(tr.scaleX)) / 2 + 2
      const hh = (rect.height * Math.abs(tr.scaleY)) / 2 + 2
      if (Math.abs(point.x - cx) <= hw && Math.abs(point.y - cy) <= hh) {
        transformDragRef.current = {
          kind: 'move',
          startDoc: point,
          startDx: tr.dx,
          startDy: tr.dy,
          startScaleX: tr.scaleX,
          startScaleY: tr.scaleY,
          startRot: tr.rotationDeg,
          startCorners: tr.perspectiveCorners,
        }
        event.currentTarget.setPointerCapture(event.pointerId)
        return
      }
      commitTransformSession()
      return
    }
    if (!pixelInsideDocument(documentModel, point) && toolRef.current !== 'move') {
      if (toolRef.current === 'selection' && selectionModeRef.current === 'replace') {
        setSelection(null)
      }
      setStatus('Pointer outside canvas')
      return
    }

    const activeTileLayer = documentModel.layers[snapshot.activeLayerId]
    if (
      activeTileLayer?.kind === 'tilemap' &&
      activeTileLayer.tilemapConfig !== undefined &&
      tileToolModeRef.current !== 'pixel' &&
      (toolRef.current === 'brush' || toolRef.current === 'eraser' || toolRef.current === 'fill' || toolRef.current === 'eyedropper')
    ) {
      const cel = findActiveCel(historyRef.current.present)
      if (cel !== null && (cel.buffer.kind === 'indexed8' || cel.buffer.kind === 'rgba8')) {
        const cfg = activeTileLayer.tilemapConfig
        const gx = Math.floor(point.x / cfg.tileWidth)
        const gy = Math.floor(point.y / cfg.tileHeight)
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(documentModel, cel)
        const mode = tileToolModeRef.current
        if (mode === 'tile-eyedropper') {
          const picked = extractExtractedTileAtGrid(working, width, height, gx, gy, cfg.tileWidth, cfg.tileHeight, documentModel)
          setActiveTile(picked)
          setSelectedTileIds([picked.id])
          setTileToolMode('tile-brush')
          notify(`Picked tile (${gx}, ${gy})`)
          return
        }
        if (mode === 'tile-eraser') {
          const changed = eraseTileInWorking(working, documentModel, gx, gy, cfg.tileWidth, cfg.tileHeight)
          tileDragLastCellRef.current = `${gx},${gy}`
          tileStrokeSessionRef.current = {
            celId: cel.id,
            working,
            preservedOffCanvas,
            changed,
            mode,
          }
          if (changed) {
            const comp = createStrokeCompositor(documentModel, snapshot.activeLayerId, working, documentModel.palette, {
              offsetX: 0,
              offsetY: 0,
              offCanvasPixels: preservedOffCanvas,
            })
            renderCompositeToCanvas(comp.renderPreview())
          }
          event.currentTarget.setPointerCapture(event.pointerId)
          return
        }
        if (mode === 'tile-brush' && (activeTileRef.current !== null || tilesetTiles.length > 0)) {
          const candidateTiles =
            selectedTileIdsRef.current.length > 0
              ? tilesetTiles.filter((t) => selectedTileIdsRef.current.includes(t.id))
              : activeTileRef.current !== null
                ? [activeTileRef.current]
                : []
          const tileIndices = candidateTiles.map((_, idx) => idx)
          const pickedIdx = selectTileForPlacement(tileIndices, tilePlacementModeRef.current, tileStepCounterRef.current, gx, gy)
          tileStepCounterRef.current += 1
          const chosenTile = (pickedIdx !== null ? candidateTiles[pickedIdx] : activeTileRef.current) ?? activeTileRef.current
          const changed =
            chosenTile !== null
              ? stampTileIntoWorking(
                  working,
                  documentModel,
                  gx,
                  gy,
                  cfg.tileWidth,
                  cfg.tileHeight,
                  chosenTile.indices,
                  chosenTile.rgbaData,
                )
              : false
          tileDragLastCellRef.current = `${gx},${gy}`
          tileStrokeSessionRef.current = {
            celId: cel.id,
            working,
            preservedOffCanvas,
            changed,
            mode,
          }
          if (changed) {
            const comp = createStrokeCompositor(documentModel, snapshot.activeLayerId, working, documentModel.palette, {
              offsetX: 0,
              offsetY: 0,
              offCanvasPixels: preservedOffCanvas,
            })
            renderCompositeToCanvas(comp.renderPreview())
          }
          event.currentTarget.setPointerCapture(event.pointerId)
          return
        }
        if (mode === 'tile-bucket' && activeTileRef.current !== null) {
          if (
            floodFillTileGrid(
              working,
              documentModel,
              gx,
              gy,
              cfg.tileWidth,
              cfg.tileHeight,
              activeTileRef.current.indices,
              activeTileRef.current.rgbaData,
            )
          ) {
            commitDocument(
              syncLinkedCelBuffer(documentModel, cel.id, commitWorkingBuffer(working), {
                offsetX: 0,
                offsetY: 0,
                offCanvasPixels: preservedOffCanvas,
              }),
              `Tile flood fill (${gx}, ${gy})`,
            )
          }
          return
        }
      }
    }

    if (toolRef.current === 'eyedropper') {
      const sampled = sampleComposite(documentModel, point.x, point.y)
      if (sampled === null || sampled.a === 0) {
        setStatus('No opaque pixel to sample')
        return
      }
      const color = colorToHex(sampled)
      selectColor(color)
      if (documentModel.colorMode === 'rgba8') setActiveAlpha(sampled.a)
      setStatus(`Sampled ${color} from composite`)
      if (prefsRef.current.returnAfterEyedropper) {
        setTool(previousTool)
      }
      return
    }

    if (toolRef.current === 'fill') {
      if (bucketOptionsRef.current.fillMode === 'solid') {
        performBucketFillAt(point, point, activeColor)
      } else {
        const current = historyRef.current.present
        const cel = findActiveCel(current)
        if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
        if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
          setStatus('Layer is locked')
          return
        }
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
        bucketDragRef.current = {
          origin: point,
          last: point,
          celId: cel.id,
          baseWorking: working,
          preservedOffCanvas,
        }
        setBucketDragLine({ start: point, end: point })
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId)
        }
      }
      return
    }

    if (toolRef.current === 'selection') {
      const sType = selectionTypeRef.current
      const sMode = selectionModeRef.current
      if (sType === 'wand') {
        const current = historyRef.current.present
        const cel = findActiveCel(current)
        if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
        const working = createWorkingFromImmutable(cel.buffer)
        const wOpts = wandOptionsRef.current
        const compRgba =
          wOpts.samplingMode === 'all-layers'
            ? compositeDocument(current.document, current.document.activeFrameId)
            : null
        const wandMask = createMagicWandSelectionMask(
          working,
          point.x,
          point.y,
          width,
          height,
          current.document.palette,
          wOpts.tolerance,
          wOpts.contiguous,
          compRgba,
        )
        const nextSel = combineEditorSelections(selectionRef.current, wandMask, sMode, width, height)
        setSelection(nextSel)
        setStatus(
          nextSel !== null
            ? `Magic Wand selected ${nextSel.rect.width}×${nextSel.rect.height}`
            : 'Selection cleared',
        )
        return
      }

      if (sType === 'polygon') {
        const currentPts = polygonDraftRef.current
        if (
          currentPts.length >= 3 &&
          Math.hypot(point.x - currentPts[0]!.x, point.y - currentPts[0]!.y) <= 1.5
        ) {
          commitPolygonSelection(currentPts)
          return
        }
        const nextPts = [...currentPts, point]
        polygonDraftRef.current = nextPts
        polygonDraggingVertexRef.current = true
        setPolygonDraft(nextPts)
        setPolygonHover(point)
        setStatus(
          nextPts.length >= 3
            ? `Polygon: ${nextPts.length} pts (click 1st point, double-click, or Apply)`
            : `Polygon: ${nextPts.length} pt${nextPts.length === 1 ? '' : 's'} — tap corners`,
        )
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        return
      }

      hadSelectionBeforeDownRef.current = selectionRef.current !== null
      selectionMovedRef.current = false
      selectionStartRef.current = point
      lassoPointsRef.current = [point]
      baseSelectionRef.current = selectionRef.current
      if (!hadSelectionBeforeDownRef.current) {
        const initialMask = createSelectionMaskFromShape(sType, [point], width, height)
        setSelection(combineEditorSelections(baseSelectionRef.current, initialMask, sMode, width, height))
      }
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      return
    }

    if (toolRef.current === 'move') {
      const current = historyRef.current.present
      if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
        setStatus('Layer is locked')
        return
      }
      const activeLayerNode = current.document.layers[current.activeLayerId]
      const selectionSnapshot = selectionRef.current
      if (activeLayerNode?.kind === 'group' && selectionSnapshot === null) {
        const collectLeaves = (rootId: Id): Id[] => {
          const node = current.document.layers[rootId]
          if (!node) return []
          if (node.kind !== 'group') return [rootId]
          const res: Id[] = []
          for (const cid of node.children) res.push(...collectLeaves(cid))
          return res
        }
        const groupLeaves = collectLeaves(current.activeLayerId)
        if (groupLeaves.length === 0) {
          setStatus('Group has no layers to move')
          return
        }
        moveSessionRef.current = {
          origin: point,
          baseWorking: null,
          baseOffsetX: 0,
          baseOffsetY: 0,
          baseOffCanvas: [],
          previewWorking: null,
          compositor: null,
          celId: null,
          groupLayerIds: groupLeaves,
          movingBounds: computeLayerContentBounds(
            current.document,
            current.activeLayerId,
            current.document.activeFrameId,
          ),
          excludeLayerIds: new Set(groupLeaves),
          lastDx: 0,
          lastDy: 0,
          selectionSnapshot: null,
        }
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        return
      }

      const cel = findActiveCel(current)
      if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
      if (selectionSnapshot !== null) {
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
        const previewWorking = createWorkingFromImmutable(commitWorkingBuffer(working))
        const compositor = createStrokeCompositor(
          current.document,
          current.activeLayerId,
          previewWorking,
          current.document.palette,
          { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
        )
        moveSessionRef.current = {
          origin: point,
          baseWorking: working,
          baseOffsetX: 0,
          baseOffsetY: 0,
          baseOffCanvas: preservedOffCanvas,
          previewWorking,
          compositor,
          celId: cel.id,
          groupLayerIds: null,
          movingBounds: selectionSnapshot.rect,
          excludeLayerIds: new Set([current.activeLayerId]),
          lastDx: 0,
          lastDy: 0,
          selectionSnapshot,
        }
      } else {
        const baseWorking = createWorkingFromImmutable(cel.buffer)
        const baseOffsetX = cel.offsetX ?? 0
        const baseOffsetY = cel.offsetY ?? 0
        const baseOffCanvas = cel.offCanvasPixels ?? []
        const compositor = createStrokeCompositor(
          current.document,
          current.activeLayerId,
          baseWorking,
          current.document.palette,
          { offsetX: baseOffsetX, offsetY: baseOffsetY, offCanvasPixels: baseOffCanvas },
        )
        moveSessionRef.current = {
          origin: point,
          baseWorking,
          baseOffsetX,
          baseOffsetY,
          baseOffCanvas,
          previewWorking: baseWorking,
          compositor,
          celId: cel.id,
          groupLayerIds: null,
          movingBounds: computeLayerContentBounds(
            current.document,
            current.activeLayerId,
            current.document.activeFrameId,
          ),
          excludeLayerIds: new Set([current.activeLayerId]),
          lastDx: 0,
          lastDy: 0,
          selectionSnapshot: null,
        }
      }
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      return
    }

    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const downPressure =
      event.pointerType === 'pen'
        ? event.pressure > 0
          ? event.pressure
          : 0.5
        : event.pointerType === 'touch' && event.pressure > 0 && event.pressure !== 0.5
          ? event.pressure
          : 1
    beginStroke(point, downPressure)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.pointerType === 'touch' && touchesRef.current.has(event.pointerId)) {
      touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const tapSt = touchTapStateRef.current
      if (tapSt !== null && !tapSt.moved) {
        const orig = tapSt.startPoints.get(event.pointerId)
        if (orig !== undefined && Math.hypot(event.clientX - orig.x, event.clientY - orig.y) > 12) {
          tapSt.moved = true
          clearTouchTimers()
        }
      }
    }

    const lp = longPressPickerRef.current
    if (lp !== null && lp.pointerId === event.pointerId) {
      if (lp.active) {
        sampleQuickEyedropperAt(event.clientX, event.clientY)
        return
      }
      if (Math.hypot(event.clientX - lp.startClient.x, event.clientY - lp.startClient.y) > 6) {
        clearLongPressTimer()
        longPressPickerRef.current = null
      }
    }

    if (symKnobDragRef.current !== null) {
      const knob = symKnobDragRef.current
      const local = canvasPoint(event)
      const currentZoom = zoomRef.current
      const cx = local.x / currentZoom
      const cy = local.y / currentZoom
      setSymmetryGroups((groups) =>
        groups.map((g) => {
          if (g.id !== knob.id) return g
          if (knob.kind === 'center') {
            return {
              ...g,
              centerX: Math.round(Math.max(0, Math.min(width, cx)) * 2) / 2,
              centerY: Math.round(Math.max(0, Math.min(height, cy)) * 2) / 2,
            }
          }
          const deg = Math.round((Math.atan2(cy - g.centerY, cx - g.centerX) * 180) / Math.PI)
          return { ...g, angle: deg }
        }),
      )
      return
    }

    if (touchesRef.current.size === 3 && threeFingerSlideRef.current !== null) {
      const pts = [...touchesRef.current.values()]
      const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length
      const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length
      const slide = threeFingerSlideRef.current
      const dx = cx - slide.originCenter.x
      const dy = cy - slide.originCenter.y
      if (Math.hypot(dx, dy) > 12) {
        if (
          !slide.frameSwitched &&
          ((prefsRef.current.swipeNavigateFrames &&
            Math.abs(dx) > 48 &&
            Math.abs(dx) > Math.abs(dy) * 1.4) ||
            (prefsRef.current.threeFingerSlide === 'frames' && Math.abs(dx) > 40))
        ) {
          stepEditorFrame(dx < 0 ? 1 : -1)
          slide.frameSwitched = true
          notify(dx < 0 ? 'Next frame' : 'Previous frame')
        } else if (prefsRef.current.threeFingerSlide === 'size-opacity') {
          setBrushSize(Math.max(1, Math.min(32, Math.round(slide.startSize + dx / 14))))
          const nextOpacity = Math.max(0, Math.min(100, Math.round(slide.startOpacity - dy / 2)))
          setBrushOpacity(nextOpacity)
        }
      }
      return
    }

    if (gestureRef.current !== null && touchesRef.current.size >= 2) {
      moveGesture()
      return
    }

    const panning = panRef.current
    if (panning !== null && panning.pointerId === event.pointerId) {
      const deltaX = event.clientX - panning.lastX
      const deltaY = event.clientY - panning.lastY
      panning.lastX = event.clientX
      panning.lastY = event.clientY
      const nextPan = {
        x: panStateRef.current.x + deltaX,
        y: panStateRef.current.y + deltaY,
      }
      panStateRef.current = nextPan
      applySurfaceTransform(nextPan, zoomRef.current, canvasRotationRef.current)
      return
    }

    const point = documentPoint(event)
    if (
      lastPointerRef.current === null ||
      lastPointerRef.current.x !== point.x ||
      lastPointerRef.current.y !== point.y
    ) {
      lastPointerRef.current = point
      setPointer(point)
    }

    if (curveHandleDragRef.current !== null && lineCurveSessionRef.current !== null) {
      const which = curveHandleDragRef.current
      const clampedPt = {
        x: Math.max(-width, Math.min(width * 2, point.x)),
        y: Math.max(-height, Math.min(height * 2, point.y)),
      }
      const nextCurve: LineCurveSession = {
        ...lineCurveSessionRef.current,
        [which]: clampedPt,
      }
      lineCurveSessionRef.current = nextCurve
      setLineCurveSession(nextCurve)
      redrawLineCurveSession(nextCurve)
      return
    }

    if (transformDragRef.current !== null && transformSessionRef.current !== null) {
      const td = transformDragRef.current
      const dxDoc = point.x - td.startDoc.x
      const dyDoc = point.y - td.startDoc.y
      const tr = transformSessionRef.current
      const { rect } = tr.selection
      const rw = Math.max(1, rect.width)
      const rh = Math.max(1, rect.height)
      if (td.kind === 'move') {
        updateTransformSession((s) => ({
          ...s,
          dx: td.startDx + dxDoc,
          dy: td.startDy + dyDoc,
        }))
      } else if (td.kind === 'rotate') {
        const cx = rect.x + rw / 2 + tr.dx
        const cy = rect.y + rh / 2 + tr.dy
        const startAng = Math.atan2(td.startDoc.y - cy, td.startDoc.x - cx)
        const curAng = Math.atan2(point.y - cy, point.x - cx)
        let deg = td.startRot + ((curAng - startAng) * 180) / Math.PI
        if (event.shiftKey || shiftKeyRef.current) deg = Math.round(deg / 15) * 15
        updateTransformSession((s) => ({ ...s, rotationDeg: Math.round(deg) }))
      } else if (td.kind === 'tl' || td.kind === 'tr' || td.kind === 'br' || td.kind === 'bl') {
        const cornerKey = td.kind
        const orig = td.startCorners[cornerKey]
        updateTransformSession((s) => ({
          ...s,
          perspectiveCorners: {
            ...s.perspectiveCorners,
            [cornerKey]: { x: orig.x + dxDoc, y: orig.y + dyDoc },
          },
        }))
      } else {
        const sxDelta = td.kind.includes('e') ? dxDoc / (rw / 2) : td.kind.includes('w') ? -dxDoc / (rw / 2) : 0
        const syDelta = td.kind.includes('s') ? dyDoc / (rh / 2) : td.kind.includes('n') ? -dyDoc / (rh / 2) : 0
        let nextSx = Number(Math.max(0.1, td.startScaleX + sxDelta).toFixed(2))
        let nextSy = Number(Math.max(0.1, td.startScaleY + syDelta).toFixed(2))
        if (event.shiftKey || shiftKeyRef.current) {
          const uniform = td.kind === 'n' || td.kind === 's' ? nextSy : nextSx
          nextSx = uniform
          nextSy = uniform
        }
        updateTransformSession((s) => ({
          ...s,
          scaleX: td.kind === 'n' || td.kind === 's' ? (event.shiftKey ? nextSx : s.scaleX) : nextSx,
          scaleY: td.kind === 'e' || td.kind === 'w' ? (event.shiftKey ? nextSy : s.scaleY) : nextSy,
        }))
      }
      return
    }

    if (tileStrokeSessionRef.current !== null) {
      const ts = tileStrokeSessionRef.current
      const tileLayer = documentModel.layers[snapshot.activeLayerId]
      const cfg = tileLayer?.tilemapConfig
      if (cfg !== undefined && pixelInsideDocument(documentModel, point)) {
        const gx = Math.floor(point.x / cfg.tileWidth)
        const gy = Math.floor(point.y / cfg.tileHeight)
        const cellKey = `${gx},${gy}`
        if (tileDragLastCellRef.current !== cellKey) {
          tileDragLastCellRef.current = cellKey
          let stepChanged = false
          if (ts.mode === 'tile-eraser') {
            stepChanged = eraseTileInWorking(ts.working, documentModel, gx, gy, cfg.tileWidth, cfg.tileHeight)
          } else if (ts.mode === 'tile-brush') {
            const candidateTiles =
              selectedTileIdsRef.current.length > 0
                ? tilesetTiles.filter((t) => selectedTileIdsRef.current.includes(t.id))
                : activeTileRef.current !== null
                  ? [activeTileRef.current]
                  : []
            const tileIndices = candidateTiles.map((_, idx) => idx)
            const pickedIdx = selectTileForPlacement(tileIndices, tilePlacementModeRef.current, tileStepCounterRef.current, gx, gy)
            tileStepCounterRef.current += 1
            const chosenTile = (pickedIdx !== null ? candidateTiles[pickedIdx] : activeTileRef.current) ?? activeTileRef.current
            if (chosenTile !== null) {
              stepChanged = stampTileIntoWorking(
                ts.working,
                documentModel,
                gx,
                gy,
                cfg.tileWidth,
                cfg.tileHeight,
                chosenTile.indices,
                chosenTile.rgbaData,
              )
            }
          }
          if (stepChanged) {
            ts.changed = true
            const comp = createStrokeCompositor(documentModel, snapshot.activeLayerId, ts.working, documentModel.palette, {
              offsetX: 0,
              offsetY: 0,
              offCanvasPixels: ts.preservedOffCanvas,
            })
            renderCompositeToCanvas(comp.renderPreview())
          }
        }
      }
      return
    }

    if (bucketDragRef.current !== null) {
      const drag = bucketDragRef.current
      let gradEnd = point
      if (event.shiftKey || shiftKeyRef.current) {
        const dx = point.x - drag.origin.x
        const dy = point.y - drag.origin.y
        const dist = Math.hypot(dx, dy)
        if (dist > 0) {
          const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
          gradEnd = {
            x: Math.round(drag.origin.x + Math.cos(snappedAngle) * dist),
            y: Math.round(drag.origin.y + Math.sin(snappedAngle) * dist),
          }
        }
      }
      drag.last = gradEnd
      setBucketDragLine({ start: drag.origin, end: gradEnd })
      const current = historyRef.current.present
      const working = createWorkingFromImmutable(commitWorkingBuffer(drag.baseWorking))
      const fillOpacity = brushOpacityRef.current
      const isBase = isBaseLayer(current.document, current.activeLayerId)
      const backdropRgba =
        fillOpacity < 100
          ? createStrokeCompositor(
              current.document,
              current.activeLayerId,
              working,
              current.document.palette,
              { offsetX: 0, offsetY: 0, offCanvasPixels: drag.preservedOffCanvas },
            ).getBackdrop()
          : null
      const res = applyAdvancedBucketFill(
        working,
        current.document,
        drag.origin,
        gradEnd,
        activeColor,
        previousColor,
        bucketOptionsRef.current,
        shadingModeRef.current,
        selectionRef.current?.mask ?? null,
        fillOpacity,
        backdropRgba,
        isBase,
        current.document.colorMode === 'rgba8' ? activeAlphaRef.current : 255,
        watercolorModeRef.current,
      )
      const comp = createStrokeCompositor(
        res.document,
        current.activeLayerId,
        working,
        res.document.palette,
        { offsetX: 0, offsetY: 0, offCanvasPixels: drag.preservedOffCanvas },
      )
      renderCompositeToCanvas(comp.renderPreview())
      return
    }

    if (toolRef.current === 'selection' && selectionTypeRef.current === 'polygon') {
      const inside = pixelInsideDocument(documentModel, point)
      setPolygonHover(inside ? point : null)
      if (polygonDraggingVertexRef.current && polygonDraftRef.current.length > 0 && inside) {
        const updated = [...polygonDraftRef.current.slice(0, -1), point]
        polygonDraftRef.current = updated
        setPolygonDraft(updated)
      }
      return
    }

    if (selectionStartRef.current !== null) {
      const sType = selectionTypeRef.current
      const sMode = selectionModeRef.current
      if (point.x !== selectionStartRef.current.x || point.y !== selectionStartRef.current.y) {
        selectionMovedRef.current = true
      }
      if (sType === 'lasso') {
        const last = lassoPointsRef.current[lassoPointsRef.current.length - 1] ?? selectionStartRef.current
        for (const p of linePoints(last, point)) {
          const prev = lassoPointsRef.current[lassoPointsRef.current.length - 1]
          if (prev === undefined || prev.x !== p.x || prev.y !== p.y) {
            lassoPointsRef.current.push(p)
          }
        }
        const mask = createSelectionMaskFromShape('lasso', lassoPointsRef.current, width, height)
        setSelection(combineEditorSelections(baseSelectionRef.current, mask, sMode, width, height))
      } else if (sType === 'box' || sType === 'ellipse') {
        const mask = createSelectionMaskFromShape(
          sType,
          [selectionStartRef.current, point],
          width,
          height,
        )
        setSelection(combineEditorSelections(baseSelectionRef.current, mask, sMode, width, height))
      }
      return
    }

    if (moveSessionRef.current !== null) {
      const mv = moveSessionRef.current
      const doc = historyRef.current.present.document
      const snappedPt = snapPointWithGuides(point, doc)
      let dx = snappedPt.x - mv.origin.x
      let dy = snappedPt.y - mv.origin.y
      if (snapToGuidesRef.current && mv.movingBounds !== null) {
        const crossSnap = findCrossLayerSnapDelta(
          doc,
          mv.excludeLayerIds,
          {
            ...mv.movingBounds,
            x: mv.movingBounds.x + dx,
            y: mv.movingBounds.y + dy,
          },
          2,
        )
        dx += crossSnap.x
        dy += crossSnap.y
      }
      if (dx === mv.lastDx && dy === mv.lastDy) return
      mv.lastDx = dx
      mv.lastDy = dy
      if (mv.groupLayerIds !== null) {
        const movedDoc = moveDocumentCelsBy(doc, mv.groupLayerIds, [doc.activeFrameId], dx, dy)
        renderCompositeToCanvas(compositeDocument(movedDoc, doc.activeFrameId))
        return
      }
      if (mv.selectionSnapshot !== null && mv.baseWorking !== null && mv.previewWorking !== null && mv.compositor !== null) {
        const moved = applySelectionMoveToMaterializedCel(
          mv.baseWorking,
          mv.baseOffCanvas,
          width,
          height,
          mv.selectionSnapshot,
          dx,
          dy,
          doc.palette,
        )
        mv.previewWorking.copyFrom(moved.working)
        mv.compositor.setWorkingTransform(0, 0, moved.offCanvasPixels)
      } else if (mv.compositor !== null) {
        mv.compositor.setWorkingTransform(mv.baseOffsetX + dx, mv.baseOffsetY + dy, mv.baseOffCanvas)
      }
      if (mv.compositor !== null) {
        renderCompositeToCanvas(mv.compositor.renderPreview())
      }
      return
    }

    if (strokeRef.current !== null) {
      const movePressure =
        event.pointerType === 'pen'
          ? event.pressure > 0
            ? event.pressure
            : 0.5
          : event.pointerType === 'touch' && event.pressure > 0 && event.pressure !== 0.5
            ? event.pressure
            : 1
      continueStroke(point, movePressure)
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>, cancelled: boolean): void {
    if (curveHandleDragRef.current !== null) {
      curveHandleDragRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    if (transformDragRef.current !== null) {
      transformDragRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    if (tileStrokeSessionRef.current !== null) {
      const ts = tileStrokeSessionRef.current
      tileStrokeSessionRef.current = null
      tileDragLastCellRef.current = null
      if (!cancelled && ts.changed) {
        commitDocument(
          syncLinkedCelBuffer(documentModel, ts.celId, commitWorkingBuffer(ts.working), {
            offsetX: 0,
            offsetY: 0,
            offCanvasPixels: ts.preservedOffCanvas,
          }),
          ts.mode === 'tile-eraser' ? 'Erase tiles' : 'Paint tiles',
        )
      } else if (cancelled) {
        renderCompositeToCanvas(composite)
      }
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    if (symKnobDragRef.current !== null) {
      symKnobDragRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    if (event.pointerType === 'pen' && squeezeMenuOpen && squeezeHoverActionRef.current !== null) {
      const act = squeezeHoverActionRef.current
      squeezeHoverActionRef.current = null
      act()
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    const lp = longPressPickerRef.current
    if (lp !== null && lp.pointerId === event.pointerId) {
      clearLongPressTimer()
      longPressPickerRef.current = null
      if (lp.active) {
        if (event.pointerType === 'touch') {
          touchesRef.current.delete(event.pointerId)
          clearTouchTimers()
          touchTapStateRef.current = null
        }
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
        return
      }
    }

    if (event.pointerType === 'touch') {
      touchesRef.current.delete(event.pointerId)
      if (touchesRef.current.size < 2) gestureRef.current = null
      if (touchesRef.current.size < 3) {
        if (threeFingerSlideRef.current !== null) {
          threeFingerSlideRef.current = null
        }
      }

      if (touchesRef.current.size === 0 && touchTapStateRef.current !== null) {
        const st = touchTapStateRef.current
        clearTouchTimers()
        touchTapStateRef.current = null
        const elapsed = performance.now() - st.startTime
        if (!cancelled && !st.moved && !st.holdTriggered && elapsed < 360) {
          if (st.maxCount === 2) {
            handleUndo()
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            return
          }
          if (st.maxCount === 3) {
            handleRedo()
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            return
          }
          if (st.maxCount === 4) {
            setNoUiMode((v) => !v)
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            return
          }
          if (st.maxCount === 1) {
            const now = performance.now()
            const prev = lastSingleTapRef.current
            if (
              prev !== null &&
              now - prev.time < 300 &&
              Math.hypot(event.clientX - prev.point.x, event.clientY - prev.point.y) < 24
            ) {
              lastSingleTapRef.current = null
              if (
                toolRef.current === 'selection' &&
                selectionTypeRef.current === 'polygon' &&
                polygonDraftRef.current.length >= 3
              ) {
                commitPolygonSelection()
              }
            } else {
              lastSingleTapRef.current = { time: now, point: { x: event.clientX, y: event.clientY } }
            }
          }
        }
      }
    }

    const panning = panRef.current
    if (panning !== null && panning.pointerId === event.pointerId) {
      panRef.current = null
      viewportRef.current?.classList.remove('panning')
      setPan(panStateRef.current)
      setStatus(cancelled ? 'Pan cancelled' : 'Ready')
    }

    if (bucketDragRef.current !== null) {
      const drag = bucketDragRef.current
      bucketDragRef.current = null
      setBucketDragLine(null)
      if (!cancelled) {
        performBucketFillAt(drag.origin, drag.last, activeColor)
      } else if (canvasRef.current !== null) {
        drawEditorCanvas(canvasRef.current, composite, width, height, renderedZoomRef.current)
      }
    }

    if (polygonDraggingVertexRef.current) {
      polygonDraggingVertexRef.current = false
    }

    if (selectionStartRef.current !== null) {
      const origin = selectionStartRef.current
      const wasTapWithActiveSelection =
        !cancelled && !selectionMovedRef.current && hadSelectionBeforeDownRef.current
      const wasTapWithoutSelection =
        !cancelled && !selectionMovedRef.current && !hadSelectionBeforeDownRef.current
      selectionStartRef.current = null
      lassoPointsRef.current = []
      baseSelectionRef.current = null
      hadSelectionBeforeDownRef.current = false
      selectionMovedRef.current = false

      if (wasTapWithActiveSelection && selectionModeRef.current === 'replace') {
        setSelection(null)
        setStatus('Selection cleared')
      } else {
        if (wasTapWithoutSelection && (selectionTypeRef.current === 'box' || selectionTypeRef.current === 'ellipse')) {
          const dotMask = createSelectionMaskFromShape(selectionTypeRef.current, [origin], width, height)
          const nextSel = combineEditorSelections(null, dotMask, selectionModeRef.current, width, height)
          setSelection(nextSel)
        }
        const sel = selectionRef.current
        if (sel !== null) {
          setStatus(`Selected ${sel.rect.width}×${sel.rect.height} at (${sel.rect.x}, ${sel.rect.y})`)
        } else {
          setStatus('Selection cleared')
        }
      }
    }

    if (moveSessionRef.current !== null) {
      const mv = moveSessionRef.current
      moveSessionRef.current = null
      if (cancelled) {
        renderCompositeToCanvas(composite)
        setStatus('Move cancelled')
      } else if (mv.lastDx !== 0 || mv.lastDy !== 0) {
        const current = historyRef.current.present
        if (mv.groupLayerIds !== null) {
          commitDocument(
            moveDocumentCelsBy(
              current.document,
              mv.groupLayerIds,
              [current.document.activeFrameId],
              mv.lastDx,
              mv.lastDy,
            ),
            `Move group (${mv.lastDx}, ${mv.lastDy})`,
          )
        } else if (mv.selectionSnapshot !== null && mv.baseWorking !== null && mv.celId !== null) {
          const moved = applySelectionMoveToMaterializedCel(
            mv.baseWorking,
            mv.baseOffCanvas,
            width,
            height,
            mv.selectionSnapshot,
            mv.lastDx,
            mv.lastDy,
            current.document.palette,
          )
          setSelection(shiftEditorSelectionMask(mv.selectionSnapshot, mv.lastDx, mv.lastDy))
          commitDocument(
            syncLinkedCelBuffer(current.document, mv.celId, commitWorkingBuffer(moved.working), {
              offsetX: 0,
              offsetY: 0,
              offCanvasPixels: moved.offCanvasPixels,
            }),
            `Move selection (${mv.lastDx}, ${mv.lastDy})`,
          )
        } else if (mv.celId !== null) {
          commitDocument(
            moveCelBy(current.document, mv.celId, mv.lastDx, mv.lastDy),
            `Move layer (${mv.lastDx}, ${mv.lastDy})`,
          )
        }
      }
    }

    if (strokeRef.current !== null) {
      if (cancelled) {
        strokeRef.current = null
        const canvas = canvasRef.current
        if (canvas !== null) {
          drawEditorCanvas(canvas, composite, width, height, renderedZoomRef.current)
        }
        setStatus('Stroke cancelled')
      } else {
        finishStroke()
      }
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function createFreshDocument(
    title: string,
    nextWidth: number,
    nextHeight: number,
    paletteKey = 'Studio Default',
    colorMode: PixelColorMode = 'indexed8',
  ): void {
    const palette = PALETTE_PRESETS[paletteKey] ?? PALETTE_PRESETS['Studio Default']
    const created = createEditorDocument(nextWidth, nextHeight, title, palette, colorMode)
    setHistory(createHistory(created))
    applyImmediateZoomPan(computeFitZoom(nextWidth, nextHeight), { x: 0, y: 0 })
    setPointer(null)
    setSelection(null)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    setTransformSession(null)
    transformSessionRef.current = null
    setSymmetryGroups((groups) =>
      groups.map((g) => ({ ...g, centerX: nextWidth / 2, centerY: nextHeight / 2 })),
    )
    setNewDocumentOpen(false)
    setGalleryOpen(false)
    notify(`New ${nextWidth}×${nextHeight} ${colorMode === 'rgba8' ? 'RGBA' : 'Indexed'} document`)
  }

  function handleCreateDocument(): void {
    const nextWidth = Number(draft.width)
    const nextHeight = Number(draft.height)
    if (
      !Number.isInteger(nextWidth) ||
      !Number.isInteger(nextHeight) ||
      nextWidth < 8 ||
      nextHeight < 8 ||
      nextWidth > 512 ||
      nextHeight > 512
    ) {
      setStatus('Canvas size must be two integers from 8 to 512')
      return
    }
    createFreshDocument(draft.title.trim() || 'Untitled', nextWidth, nextHeight, 'Studio Default', draft.colorMode)
  }

  function handleSaveProject(): void {
    void saveProjectToStudioStorage(documentModel, composite, galleryEntries).then((res) => {
      setGalleryEntries(res.entries)
      if (!res.writeResult.ok && res.writeResult.quotaExceeded) {
        setStorageQuotaError(res.writeResult.error ?? 'Storage quota exceeded')
        notify('Storage quota full — save a local copy or remove old projects')
        return
      }
      setStorageQuotaError(null)
      void clearRecoverySnapshot()
      notify(`Saved "${documentModel.meta.title}" to Gallery`)
    })
  }

  function handleOpenSavedProject(entry: SavedProjectEntry): void {
    const doc = deserializeDocument(entry.documentJson)
    if (doc === null) {
      notify('Could not load project')
      return
    }
    const fallbackLayer = doc.rootLayerIds[doc.rootLayerIds.length - 1] ?? doc.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    setHistory(createHistory({ document: doc, activeLayerId: fallbackLayer }))
    applyImmediateZoomPan(computeFitZoom(doc.canvas.width, doc.canvas.height), { x: 0, y: 0 })
    setSelection(null)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    setTransformSession(null)
    transformSessionRef.current = null
    setGalleryOpen(false)
    void clearRecoverySnapshot()
    notify(`Opened "${doc.meta.title}"`)
  }

  function handleOpenLoadedDocument(imported: ProjectDocument, sourceLabel: string): void {
    const fallbackLayer = imported.rootLayerIds[imported.rootLayerIds.length - 1] ?? imported.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    setHistory(createHistory({ document: imported, activeLayerId: fallbackLayer }))
    applyImmediateZoomPan(computeFitZoom(imported.canvas.width, imported.canvas.height), { x: 0, y: 0 })
    setSelection(null)
    setGalleryOpen(false)
    void clearRecoverySnapshot()
    notify(`Loaded "${imported.meta.title}" (${sourceLabel})`)
  }

  function handleRestoreRecovery(): void {
    if (recoveryCandidate === null) return
    const doc = deserializeDocument(recoveryCandidate.documentJson)
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    if (doc === null) {
      notify('Could not parse crash recovery snapshot')
      return
    }
    handleOpenLoadedDocument(doc, 'Recovered unsaved work')
  }

  function handleDiscardRecovery(): void {
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    notify('Discarded recovery snapshot')
  }

  function handleExportPx(): void {
    try {
      const bytes = encodePxBinary(documentModel)
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: 'application/octet-stream',
      })
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'px'))
      notify('Exported native .px project')
    } catch (error) {
      notify(error instanceof Error ? error.message : '.px export failed')
    }
  }

  function handleImportPxBytes(bytes: Uint8Array, fileName: string): void {
    try {
      const lower = fileName.toLowerCase()
      const titleHint = fileName.replace(/\.[^.]+$/, '') || 'Imported'
      const doc =
        lower.endsWith('.ase') || lower.endsWith('.aseprite')
          ? decodeAsepriteDocument(bytes, titleHint)
          : lower.endsWith('.psd')
            ? decodePsdDocument(bytes, titleHint)
            : decodePxBinary(bytes, fileName)
      handleOpenLoadedDocument(doc, fileName)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Invalid project file')
    }
  }

  function handleExportAseprite(): void {
    try {
      const bytes = encodeAsepriteBytes(documentModel)
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: 'application/octet-stream',
      })
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'aseprite'))
      notify('Exported .aseprite project')
    } catch (error) {
      notify(error instanceof Error ? error.message : '.aseprite export failed')
    }
  }

  function handleExportPsd(): void {
    try {
      const bytes = encodePsdBytes(documentModel)
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: 'application/octet-stream',
      })
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'psd'))
      notify('Exported Photoshop .psd')
    } catch (error) {
      notify(error instanceof Error ? error.message : '.psd export failed')
    }
  }

  function handleOpenProjectFile(file: File): void {
    const lower = file.name.toLowerCase()
    if (
      lower.endsWith('.px') ||
      lower.endsWith('.pxsq') ||
      lower.endsWith('.ase') ||
      lower.endsWith('.aseprite') ||
      lower.endsWith('.psd')
    ) {
      void file.arrayBuffer().then((buf) => {
        handleImportPxBytes(new Uint8Array(buf), file.name)
      })
      return
    }
    void file.text().then((text) => {
      const doc = deserializeDocument(text)
      if (doc === null) {
        notify(`Unsupported or corrupt project file "${file.name}"`)
        return
      }
      handleOpenLoadedDocument(doc, file.name)
    })
  }

  function handleSaveProjectCopy(): void {
    const json = serializeDocument(documentModel)
    const blob = new Blob([json], { type: 'application/json' })
    downloadBlob(blob, exportFilename(documentModel.meta.title, 'pxlb.json'))
    notify('Saved local copy (.pxlb.json)')
  }

  async function handleSyncProjectFile(): Promise<void> {
    const pickerWin = window as unknown as {
      showSaveFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle>
      showOpenFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle[]>
    }
    if (typeof pickerWin.showSaveFilePicker === 'function') {
      try {
        let handle = syncedFileHandleRef.current
        if (handle === null) {
          handle = await pickerWin.showSaveFilePicker({
            suggestedName: exportFilename(documentModel.meta.title, 'px'),
            types: [
              { description: 'Pixquare Native (.px)', accept: { 'application/octet-stream': ['.px'] } },
              { description: 'PXLB Project (.pxlb.json)', accept: { 'application/json': ['.pxlb.json', '.json'] } },
            ],
          })
          syncedFileHandleRef.current = handle
          setSyncedFileName(handle.name)
        } else {
          const existingFile = await handle.getFile()
          const prevMeta = getFileSyncMeta(documentModel.id)
          if (
            prevMeta !== null &&
            hasFileSyncConflict(documentModel.id, existingFile.lastModified, documentModel.meta.updatedAt)
          ) {
            const diskBytes = new Uint8Array(await existingFile.arrayBuffer())
            setSyncConflict({
              filename: handle.name,
              bytes: diskBytes,
              diskLastModified: existingFile.lastModified,
            })
            return
          }
        }
        const writable = await handle.createWritable()
        const isJson = handle.name.toLowerCase().endsWith('.json')
        if (isJson) {
          await writable.write(serializeDocument(documentModel))
        } else {
          const bytes = encodePxBinary(documentModel)
          await writable.write(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
        }
        await writable.close()
        const savedFile = await handle.getFile()
        const prevRev = getFileSyncMeta(documentModel.id)?.revision ?? 0
        setFileSyncMeta(documentModel.id, {
          filename: handle.name,
          lastModified: savedFile.lastModified,
          syncedAt: new Date().toISOString(),
          revision: prevRev + 1,
        })
        notify(`Synced to "${handle.name}"`)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        notify(err instanceof Error ? err.message : 'Local file sync failed')
      }
      return
    }
    handleExportPx()
  }

  async function handleResolveSyncConflict(choice: 'keep-local' | 'use-disk'): Promise<void> {
    const conflict = syncConflict
    if (conflict === null) return
    setSyncConflict(null)
    if (choice === 'use-disk') {
      const lower = conflict.filename.toLowerCase()
      if (lower.endsWith('.json')) {
        const text = new TextDecoder().decode(conflict.bytes)
        const doc = deserializeDocument(text)
        if (doc !== null) handleOpenLoadedDocument(doc, `${conflict.filename} (disk)`)
      } else {
        handleImportPxBytes(conflict.bytes, conflict.filename)
      }
      return
    }
    const handle = syncedFileHandleRef.current
    if (handle === null) return
    const writable = await handle.createWritable()
    if (handle.name.toLowerCase().endsWith('.json')) {
      await writable.write(serializeDocument(documentModel))
    } else {
      const bytes = encodePxBinary(documentModel)
      await writable.write(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    }
    await writable.close()
    const savedFile = await handle.getFile()
    const prevRev = getFileSyncMeta(documentModel.id)?.revision ?? 0
    setFileSyncMeta(documentModel.id, {
      filename: handle.name,
      lastModified: savedFile.lastModified,
      syncedAt: new Date().toISOString(),
      revision: prevRev + 1,
    })
    notify(`Overwrote "${handle.name}" with local changes`)
  }

  // Layer actions
  function addEditorLayer(kind: LayerKind = 'raster'): void {
    const current = historyRef.current.present
    const labelPrefix =
      kind === 'group'
        ? 'Group'
        : kind === 'reference'
          ? 'Reference'
          : kind === 'tilemap'
            ? 'Tilemap'
            : kind === 'magic'
              ? 'Magic'
              : 'Layer'
    const res = addLayerAboveActive(current.document, current.activeLayerId, kind, {
      name: `${labelPrefix} ${Object.keys(current.document.layers).length + 1}`,
    })
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      `Add ${labelPrefix.toLowerCase()}`,
    )
    if (kind === 'reference') {
      pendingRefImportLayerIdRef.current = res.newLayerId
      refLayerInputRef.current?.click()
    }
  }

  function handleImportReferenceLayer(layerId: Id): void {
    pendingRefImportLayerIdRef.current = layerId
    refLayerInputRef.current?.click()
  }

  function handleReferenceLayerFileChange(files: FileList | null): void {
    const file = files?.[0]
    const targetLayerId = pendingRefImportLayerIdRef.current ?? historyRef.current.present.activeLayerId
    pendingRefImportLayerIdRef.current = null
    if (file === undefined) return
    const doc = historyRef.current.present.document
    void decodeImageFileToReferenceFrames(file, doc.canvas.width, doc.canvas.height).then((frames) => {
      if (frames.length === 0) {
        notify(`Could not decode reference "${file.name}"`)
        return
      }
      const current = historyRef.current.present
      const targetLayer = current.document.layers[targetLayerId]
      if (targetLayer?.kind !== 'reference') return
      const existingRef = targetLayer.referenceConfig
      commitDocument(
        {
          ...current,
          document: setLayerMetadata(current.document, targetLayerId, {
            referenceConfig: {
              frames,
              offsetX: existingRef?.offsetX ?? 0,
              offsetY: existingRef?.offsetY ?? 0,
              scale: existingRef?.scale ?? 1,
              ...(existingRef?.rotation !== undefined ? { rotation: existingRef.rotation } : {}),
              ...(existingRef?.flipX !== undefined ? { flipX: existingRef.flipX } : {}),
              ...(existingRef?.flipY !== undefined ? { flipY: existingRef.flipY } : {}),
            },
          }),
        },
        `Imported reference "${file.name}"`,
      )
    })
  }

  function duplicateEditorLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const targetIds = layerIds.length > 0 ? layerIds : [current.activeLayerId]
    let doc = current.document
    let lastCreatedId = current.activeLayerId
    for (const id of targetIds) {
      const res = duplicateLayerInDocument(doc, id)
      if (res !== null) {
        doc = res.document
        lastCreatedId = res.newLayerId
      }
    }
    if (doc === current.document) return
    commitDocument(
      { document: doc, activeLayerId: lastCreatedId },
      targetIds.length > 1 ? 'Duplicate layers' : 'Duplicate layer',
    )
  }

  function deleteEditorLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const targetIds = layerIds.length > 0 ? layerIds : [current.activeLayerId]
    const res = deleteLayersInDocument(current.document, targetIds)
    if (res.deletedCount === 0) {
      if (res.skippedBase) setStatus('The base layer cannot be deleted')
      return
    }
    commitDocument(
      { document: res.document, activeLayerId: res.nextActiveLayerId },
      res.deletedCount > 1 ? `Delete ${res.deletedCount} layers` : 'Delete layer',
    )
  }

  function moveEditorLayer(layerId: Id, direction: 1 | -1): void {
    const current = historyRef.current.present
    if (isBaseLayer(current.document, layerId)) {
      setStatus('The base layer stays at the bottom')
      return
    }
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const parentId = layer.parentId
    const order =
      parentId === null
        ? current.document.rootLayerIds
        : (current.document.layers[parentId]?.children ?? [])
    const index = order.indexOf(layerId)
    const minIdx = parentId === null ? 1 : 0
    const target = index + direction
    if (index < minIdx || target < minIdx || target >= order.length) return
    const targetId = order[target]
    if (targetId === undefined) return
    const siblings = order.filter((id) => id !== layerId)
    const targetIndex = siblings.indexOf(targetId)
    const insertAt = direction === 1 ? targetIndex + 1 : targetIndex
    const nextDocument = moveLayer(current.document, layerId, {
      parentId,
      index: insertAt,
    })
    commitDocument({ ...current, document: nextDocument }, 'Move layer')
  }

  function reorderEditorLayers(
    layerIds: readonly Id[],
    targetParentId: Id | null,
    targetIndex: number,
  ): void {
    const current = historyRef.current.present
    const nextDocument = reorderLayersInDocument(
      current.document,
      layerIds,
      targetParentId,
      targetIndex,
    )
    if (nextDocument === current.document) return
    commitDocument({ ...current, document: nextDocument }, 'Reorder layers')
  }

  function toggleLayerVisibility(layerIds: readonly Id[]): void {
    if (layerIds.length === 0) return
    const current = historyRef.current.present
    const first = current.document.layers[layerIds[0]!]
    if (first === undefined) return
    const nextVisible = !first.visible
    let doc = current.document
    for (const id of layerIds) {
      if (doc.layers[id] !== undefined) {
        doc = setLayerVisibility(doc, id, nextVisible)
      }
    }
    commitDocument(
      { ...current, document: doc },
      'Toggle layer visibility',
    )
  }

  function toggleLayerLocked(layerIds: readonly Id[]): void {
    if (layerIds.length === 0) return
    const current = historyRef.current.present
    const first = current.document.layers[layerIds[0]!]
    if (first === undefined) return
    const nextLocked = !first.locked
    let doc = current.document
    for (const id of layerIds) {
      if (doc.layers[id] !== undefined) {
        doc = setLayerLocked(doc, id, nextLocked)
      }
    }
    commitDocument(
      { ...current, document: doc },
      nextLocked ? 'Lock layer' : 'Unlock layer',
    )
  }

  function toggleLayerAlphaLock(layerId: Id): void {
    const current = historyRef.current.present
    if (isBaseLayer(current.document, layerId)) {
      notify('Alpha lock unavailable on base layer')
      return
    }
    const layer = current.document.layers[layerId]
    if (layer === undefined || (layer.kind !== 'raster' && layer.kind !== 'tilemap' && layer.kind !== 'magic')) return
    commitDocument(
      { ...current, document: setLayerAlphaLock(current.document, layerId, !layer.alphaLock) },
      layer.alphaLock ? 'Alpha lock off' : 'Alpha lock on',
    )
  }

  function toggleGroupCollapsed(groupId: Id): void {
    const current = historyRef.current.present
    const layer = current.document.layers[groupId]
    if (layer === undefined || layer.kind !== 'group') return
    commitDocument(
      {
        ...current,
        document: setLayerCollapsed(current.document, groupId, !(layer.collapsed ?? false)),
      },
      layer.collapsed ? 'Expand group' : 'Collapse group',
    )
  }

  function renameEditorLayer(layerId: Id, name: string): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: renameLayer(current.document, layerId, name) },
      `Renamed layer to ${name}`,
    )
  }

  function changeLayerOpacity(layerId: Id, opacity: number): void {
    const clamped = Math.min(100, Math.max(0, Math.round(opacity)))
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined || layer.opacity === clamped) return
    commitDocument(
      { ...current, document: setLayerOpacity(current.document, layerId, clamped) },
      `Layer opacity ${clamped}%`,
    )
  }

  function handleChangeLayerBlendMode(layerId: Id, blend: LayerBlendMode): void {
    const current = historyRef.current.present
    const nextDoc = setLayerBlendMode(current.document, layerId, blend)
    if (nextDoc === current.document) return
    commitDocument({ ...current, document: nextDoc }, `Blend mode: ${blend}`)
  }

  function handleChangeLayerColorTag(layerId: Id, colorTag: string | null): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined) return
    commitDocument(
      { ...current, document: setLayerColorTag(current.document, layerId, colorTag) },
      'Update layer color tag',
    )
  }

  function handleUpdateTilemapConfig(layerId: Id, cfg: TilemapLayerConfig): void {
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const prevCfg = layer.tilemapConfig
    let nextDoc = setLayerMetadata(current.document, layerId, { tilemapConfig: cfg })
    if (
      layer.kind === 'tilemap' &&
      (prevCfg?.tileWidth !== cfg.tileWidth || prevCfg?.tileHeight !== cfg.tileHeight)
    ) {
      nextDoc = updateTilemapGridDimensions(nextDoc, layerId, cfg.tileWidth, cfg.tileHeight)
    }
    commitDocument(
      { ...current, document: nextDoc },
      'Update tilemap settings',
    )
  }

  function handleUpdateMagicConfig(layerId: Id, cfg: MagicLayerConfig): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined) return
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { magicConfig: cfg }) },
      'Update magic layer settings',
    )
  }

  function handleToggleClippingMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerClippingMask(current.document, layerId, value) },
      value ? 'Clipping mask ON' : 'Clipping mask OFF',
    )
  }

  function handleChangeFxOutline(layerId: Id, color: string | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerFxOutline(current.document, layerId, color) },
      color === null ? 'Layer FX outline OFF' : `Layer FX outline ${color.toUpperCase()}`,
    )
  }

  function handleToggleGroupMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { groupMask: value }) },
      value ? 'Group mask ON' : 'Group mask OFF',
    )
  }

  function handleChangeFxColorOverlay(layerId: Id, color: string | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxColorOverlay: color }) },
      color === null ? 'Color overlay OFF' : `Color overlay ${color.toUpperCase()}`,
    )
  }

  function handleChangeFxPattern(layerId: Id, pattern: LayerPatternFx | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxPattern: pattern }) },
      pattern === null ? 'Pattern FX OFF' : `Pattern FX (${pattern})`,
    )
  }

  function handleToggleFxAntiAlias(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxAntiAlias: value }) },
      value ? 'Layer Anti-Alias ON' : 'Layer Anti-Alias OFF',
    )
  }

  function handleRasterizeLayerFx(layerId: Id): void {
    const current = historyRef.current.present
    const res = rasterizeLayerFxInDocument(current.document, layerId)
    if (res === null) {
      notify('No active FX to rasterize')
      return
    }
    commitDocument({ ...current, document: res }, 'Rasterized Layer FX')
  }

  function handleConvertToTilemap(layerId: Id): void {
    const current = historyRef.current.present
    const res = convertRasterLayerToTilemap(current.document, layerId)
    if (res === null) {
      notify('Cannot convert base layer to tilemap')
      return
    }
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      'Converted layer to Tilemap',
    )
    setTilesetOpen(true)
  }

  function handleUpdateReferenceConfig(layerId: Id, cfg: ReferenceLayerConfig): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { referenceConfig: cfg }) },
      'Update reference transform',
    )
  }

  function handleMergeLayerDown(layerId: Id): void {
    const current = historyRef.current.present
    const merged = mergeLayerDown(current.document, layerId)
    if (merged === null) {
      notify('Cannot merge base layer down')
      return
    }
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      'Merged layer down',
    )
  }

  function handleMergeSelectedLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const merged = mergeSelectedLayers(current.document, layerIds)
    if (merged === null) return
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      'Merged selected layers',
    )
  }

  function handleMergeGroup(groupId: Id): void {
    const current = historyRef.current.present
    const merged = mergeGroupInDocument(current.document, groupId)
    if (merged === null) return
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      'Merged group',
    )
  }

  function handleGroupLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const groupName = `Group ${Object.keys(current.document.layers).length + 1}`
    const res = groupLayersInDocument(current.document, layerIds, groupName)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.groupId },
      'Grouped layers',
    )
  }

  function handleUngroupLayer(groupId: Id): void {
    const current = historyRef.current.present
    const res = ungroupLayerInDocument(current.document, groupId)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.nextActiveLayerId },
      'Ungrouped layers',
    )
  }

  function handleRasterizeLayer(layerId: Id): void {
    const current = historyRef.current.present
    const res = rasterizeLayerInDocument(current.document, layerId)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      'Rasterized layer',
    )
  }

  function handleCopyLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyLayersToClipboard(current.document, layerIds)
    if (entries.length === 0) return
    setLayerClipboard(entries)
    notify(`Copied ${entries.length} layer${entries.length > 1 ? 's' : ''}`)
  }

  function handleCutLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyLayersToClipboard(current.document, layerIds)
    if (entries.length === 0) return
    setLayerClipboard(entries)
    const res = deleteLayersInDocument(current.document, layerIds)
    if (res.deletedCount > 0) {
      commitDocument(
        { document: res.document, activeLayerId: res.nextActiveLayerId },
        `Cut ${res.deletedCount} layer${res.deletedCount > 1 ? 's' : ''}`,
      )
    } else if (res.skippedBase) {
      notify('Copied base layer (base layer cannot be deleted)')
    }
  }

  function handlePasteLayers(): void {
    if (layerClipboard.length === 0) return
    const current = historyRef.current.present
    const res = pasteLayersFromClipboard(current.document, layerClipboard, current.activeLayerId)
    const lastId = res.pastedLayerIds[res.pastedLayerIds.length - 1]
    if (lastId === undefined) return
    commitDocument(
      { document: res.document, activeLayerId: lastId },
      `Pasted ${res.pastedLayerIds.length} layer${res.pastedLayerIds.length > 1 ? 's' : ''}`,
    )
  }

  function handleToggleLinkActiveCel(): void {
    const current = historyRef.current.present
    const doc = current.document
    if (doc.frames.length < 2) return
    const cel = findActiveCel(current)
    if (cel === null) return
    if (cel.linkedFrom !== null) {
      commitDocument({ ...current, document: unlinkCel(doc, cel.id) }, 'Unlinked cel')
      return
    }
    const idx = doc.frames.findIndex((f) => f.id === doc.activeFrameId)
    const neighborFrame = doc.frames[idx > 0 ? idx - 1 : 1]
    if (neighborFrame === undefined) return
    const sourceCel = findCel(doc, current.activeLayerId, neighborFrame.id)
    if (sourceCel === null || sourceCel.id === cel.id) return
    commitDocument(
      { ...current, document: linkCel(doc, cel.id, { sourceCelId: sourceCel.id, confirmReplace: true }) },
      `Linked cel to ${neighborFrame.name}`,
    )
  }

  function toggleAllVisibility(): void {
    const current = historyRef.current.present
    const anyHidden = current.document.rootLayerIds.some(
      (id) => !current.document.layers[id]?.visible,
    )
    let doc = current.document
    for (const id of doc.rootLayerIds) {
      doc = setLayerVisibility(doc, id, anyHidden)
    }
    commitDocument({ ...current, document: doc }, anyHidden ? 'Show all layers' : 'Hide all layers')
  }

  function toggleAllLocked(): void {
    const current = historyRef.current.present
    const anyUnlocked = current.document.rootLayerIds.some(
      (id) => !current.document.layers[id]?.locked,
    )
    let doc = current.document
    for (const id of doc.rootLayerIds) {
      doc = setLayerLocked(doc, id, anyUnlocked)
    }
    commitDocument({ ...current, document: doc }, anyUnlocked ? 'Lock all layers' : 'Unlock all layers')
  }

  function toggleLayerLinkOnDuplicate(layerId: Id): void {
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const nextVal = !(layer.linkOnDuplicate ?? false)
    commitDocument(
      { ...current, document: setLayerLinkOnDuplicate(current.document, layerId, nextVal) },
      nextVal ? 'Link cels on duplicate ON' : 'Link cels on duplicate OFF',
    )
  }

  // Frame, Tag & Cel actions
  function addEditorFrames(afterFrameIds: readonly Id[]): void {
    const current = historyRef.current.present
    let doc = current.document
    const indices = afterFrameIds
      .map((id) => doc.frames.findIndex((f) => f.id === id))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)
    if (indices.length === 0) {
      commitDocument({ ...current, document: addFrame(doc) }, 'Add frame')
      return
    }
    let offset = 0
    for (const idx of indices) {
      const insertAt = idx + 1 + offset
      doc = addFrame(doc, { insertAt, activate: true })
      offset += 1
    }
    commitDocument({ ...current, document: doc }, indices.length > 1 ? 'Add frames' : 'Add frame')
  }

  function duplicateEditorFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    const doc = current.document
    const targets = doc.frames.filter((f) => frameIds.includes(f.id))
    if (targets.length === 0) {
      commitDocument(
        { ...current, document: duplicateFrame(doc, doc.activeFrameId) },
        'Duplicate frame',
      )
      return
    }
    const maxIdx = Math.max(...targets.map((f) => doc.frames.findIndex((df) => df.id === f.id)))
    let next = doc
    let insertAt = maxIdx + 1
    for (const f of targets) {
      next = duplicateFrame(next, f.id, { insertAt })
      insertAt += 1
    }
    commitDocument(
      { ...current, document: next },
      targets.length > 1 ? `Duplicate ${targets.length} frames` : 'Duplicate frame',
    )
  }

  function deleteEditorFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    if (current.document.frames.length <= 1) return
    const next = deleteFramesInDocument(current.document, frameIds)
    if (next === current.document) return
    commitDocument(
      { ...current, document: next },
      frameIds.length > 1 ? 'Delete frames' : 'Delete frame',
    )
  }

  function handleCopyFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyFramesToClipboard(current.document, frameIds)
    if (entries.length === 0) return
    setFrameClipboard(entries)
    notify(`Copied ${entries.length} frame${entries.length > 1 ? 's' : ''}`)
  }

  function handleCutFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyFramesToClipboard(current.document, frameIds)
    if (entries.length === 0) return
    setFrameClipboard(entries)
    if (current.document.frames.length <= entries.length) {
      notify('Copied frame (cannot delete the last remaining frame)')
      return
    }
    const next = deleteFramesInDocument(current.document, frameIds)
    commitDocument(
      { ...current, document: next },
      `Cut ${entries.length} frame${entries.length > 1 ? 's' : ''}`,
    )
  }

  function handlePasteFrames(afterFrameId: Id): void {
    if (frameClipboard.length === 0) return
    const current = historyRef.current.present
    const res = pasteFramesFromClipboard(current.document, frameClipboard, afterFrameId)
    if (res.pastedFrameIds.length === 0) return
    commitDocument(
      { ...current, document: res.document },
      `Pasted ${res.pastedFrameIds.length} frame${res.pastedFrameIds.length > 1 ? 's' : ''}`,
    )
  }

  function selectEditorFrame(frameId: Id): void {
    const current = historyRef.current.present
    if (current.document.activeFrameId === frameId) return
    commitDocument(
      { ...current, document: setActiveFrame(current.document, frameId) },
      'Select frame',
    )
  }

  function stepEditorFrame(delta: -1 | 1 | 'first' | 'last'): void {
    const frames = documentModel.frames
    if (frames.length <= 1) return
    const idx = frames.findIndex((f) => f.id === documentModel.activeFrameId)
    const nextIndex =
      delta === 'first'
        ? 0
        : delta === 'last'
          ? frames.length - 1
          : (idx + delta + frames.length) % frames.length
    const target = frames[nextIndex]
    if (target !== undefined) selectEditorFrame(target.id)
  }

  function changeFramesDuration(frameIds: readonly Id[], durationMs: number): void {
    const current = historyRef.current.present
    const idSet = new Set(frameIds.length > 0 ? frameIds : [current.document.activeFrameId])
    const nextFrames = current.document.frames.map((f) =>
      idSet.has(f.id) ? { ...f, durationMs } : f,
    )
    commitDocument(
      { ...current, document: { ...current.document, frames: nextFrames } },
      `Frame duration ${durationMs}ms`,
    )
  }

  function handleSelectTag(tagId: Id | null): void {
    setActiveTagId(tagId)
    if (tagId === null) return
    const current = historyRef.current.present
    const tag = getAllFrameTags(current.document).find((t) => t.id === tagId)
    if (tag === undefined) return
    const activeIdx = current.document.frames.findIndex(
      (f) => f.id === current.document.activeFrameId,
    )
    if (activeIdx < tag.start || activeIdx > tag.end) {
      const targetFrame = current.document.frames[tag.start]
      if (targetFrame !== undefined) selectEditorFrame(targetFrame.id)
    }
    notify(`Tag "${tag.label}" (${tag.start + 1}-${tag.end + 1})`)
  }

  function handleReorderFrame(frameId: Id, targetIndex: number): void {
    const current = historyRef.current.present
    const nextDoc = reorderFrame(current.document, frameId, targetIndex)
    if (nextDoc === current.document) return
    commitDocument({ ...current, document: nextDoc }, `Move frame to #${targetIndex + 1}`)
  }

  function handleCreateFrameTag(
    label: string,
    color: string,
    start: number,
    end: number,
    direction?: TagDirection,
    loopCount?: number,
  ): void {
    const current = historyRef.current.present
    const nextDoc = addFrameTag(current.document, {
      label,
      color,
      start,
      end,
      ...(direction !== undefined ? { direction } : {}),
      ...(loopCount !== undefined ? { loopCount } : {}),
    })
    const created = getAllFrameTags(nextDoc).slice(-1)[0]
    commitDocument({ ...current, document: nextDoc }, `Tagged frames "${label}"`)
    if (created !== undefined) setActiveTagId(created.id)
  }

  function handleUpdateFrameTag(
    tagId: Id,
    patch: {
      readonly label: string
      readonly color: string
      readonly start: number
      readonly end: number
      readonly direction?: TagDirection
      readonly loopCount?: number
    },
  ): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: updateFrameTag(current.document, tagId, patch) },
      `Updated tag "${patch.label}"`,
    )
  }

  function handleDeleteFrameTag(tagId: Id): void {
    const current = historyRef.current.present
    if (activeTagId === tagId) setActiveTagId(null)
    commitDocument(
      { ...current, document: removeFrameTag(current.document, tagId) },
      'Deleted frame tag',
    )
  }

  function handleChangeCelOpacity(coords: readonly CelCoord[], opacity: number): void {
    const current = historyRef.current.present
    let doc = current.document
    for (const c of coords) {
      const cel = findCel(doc, c.layerId, c.frameId)
      if (cel !== null) doc = setCelOpacity(doc, cel.id, opacity)
    }
    if (doc !== current.document) {
      commitDocument({ ...current, document: doc }, `Cel opacity ${opacity}%`)
    }
  }

  function handleChangeCelZIndex(coords: readonly CelCoord[], zIndex: number | null): void {
    const current = historyRef.current.present
    let doc = current.document
    for (const c of coords) {
      const cel = findCel(doc, c.layerId, c.frameId)
      if (cel !== null) doc = setCelZIndexOverride(doc, cel.id, zIndex)
    }
    if (doc !== current.document) {
      commitDocument(
        { ...current, document: doc },
        zIndex === null ? 'Reset cel Z-index' : `Cel Z-index ${zIndex}`,
      )
    }
  }

  function handleChangeCelCustomData(coords: readonly CelCoord[], customData: string | null): void {
    const current = historyRef.current.present
    let doc = current.document
    for (const c of coords) {
      const cel = findCel(doc, c.layerId, c.frameId)
      if (cel !== null) doc = setCelCustomData(doc, cel.id, customData)
    }
    if (doc !== current.document) {
      commitDocument({ ...current, document: doc }, 'Update cel custom data')
    }
  }

  function handleShiftCels(coords: readonly CelCoord[], delta: -1 | 1, swapping: boolean): void {
    const current = historyRef.current.present
    const nextDoc = shiftCelsInDocument(current.document, coords, delta, swapping)
    if (nextDoc !== current.document) {
      commitDocument(
        { ...current, document: nextDoc },
        `Shift cel(s) ${delta < 0 ? 'left' : 'right'}${swapping ? ' (swap)' : ''}`,
      )
    }
  }

  function handleLinkCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const nextDoc = linkSelectedCels(current.document, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Linked cel(s)')
    }
  }

  function handleUnlinkCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const nextDoc = unlinkSelectedCels(current.document, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Unlinked cel(s)')
    }
  }

  function handleCopyCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const entries = copyCelsToClipboard(current.document, coords)
    if (entries.length === 0) return
    setCelClipboard(entries)
    notify(`Copied ${entries.length} cel${entries.length > 1 ? 's' : ''}`)
  }

  function handleCutCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const entries = copyCelsToClipboard(current.document, coords)
    if (entries.length === 0) return
    setCelClipboard(entries)
    const nextDoc = deleteCelsAndShiftLeft(current.document, coords)
    commitDocument(
      { ...current, document: nextDoc },
      `Cut ${entries.length} cel${entries.length > 1 ? 's' : ''}`,
    )
  }

  function handlePasteCels(coords: readonly CelCoord[]): void {
    if (celClipboard.length === 0) return
    const current = historyRef.current.present
    const nextDoc = pasteCelsFromClipboard(current.document, celClipboard, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Pasted cel(s)')
    }
  }

  function handleDeleteCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const nextDoc = deleteCelsAndShiftLeft(current.document, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Delete & shift cel(s) left')
    }
  }

  // Additional pixel-art tools
  function applyCelOperation(
    label: string,
    fn: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: { readonly clearOffCanvas?: boolean },
  ): void {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    fn(working, current.document)
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: options?.clearOffCanvas ? [] : preservedOffCanvas,
      }),
      label,
    )
  }

  function handleApplyOutline(): void {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    if (current.document.colorMode === 'rgba8' || cel.buffer.kind === 'rgba8') {
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      const rgb = hexToRgb(activeColor)
      const outlineAlpha = Math.max(1, activeAlpha)
      const alphaCopy = new Uint8Array(width * height)
      for (let i = 0; i < width * height; i += 1) {
        alphaCopy[i] = readRgbaPixel(working, i).a
      }
      let changed = false
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if ((alphaCopy[y * width + x] ?? 0) !== 0) continue
          const touchesSolid = dirs.some(([dx, dy]) => {
            const nx = x + dx
            const ny = y + dy
            return nx >= 0 && ny >= 0 && nx < width && ny < height && (alphaCopy[ny * width + nx] ?? 0) > 0
          })
          if (touchesSolid) {
            writeRgbaPixel(working, y * width + x, { r: rgb.r, g: rgb.g, b: rgb.b, a: outlineAlpha })
            changed = true
          }
        }
      }
      if (!changed) {
        notify('No pixels to outline')
        return
      }
      commitDocument(
        syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: preservedOffCanvas,
        }),
        'Applied 1px pixel outline',
      )
      return
    }
    const res = resolveColorIndex(current.document, activeColor)
    if (res === null) {
      notify('Palette is full')
      return
    }
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(res.document, cel)
    const changed = applyOutlineToWorking(
      working,
      width,
      height,
      res.index,
      res.document.palette,
    )
    if (!changed) {
      notify('No pixels to outline')
      return
    }
    commitDocument(
      syncLinkedCelBuffer(res.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      'Applied 1px pixel outline',
    )
  }

  function handleColorReplace(): void {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus('Layer is locked')
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    if (current.document.colorMode === 'rgba8' || cel.buffer.kind === 'rgba8') {
      const fromRgb = hexToRgb(previousColor)
      const toRgb = hexToRgb(activeColor)
      if (fromRgb.r === toRgb.r && fromRgb.g === toRgb.g && fromRgb.b === toRgb.b) return
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      let changed = false
      for (let i = 0; i < width * height; i += 1) {
        const px = readRgbaPixel(working, i)
        if (px.a > 0 && px.r === fromRgb.r && px.g === fromRgb.g && px.b === fromRgb.b) {
          writeRgbaPixel(working, i, { r: toRgb.r, g: toRgb.g, b: toRgb.b, a: activeAlpha })
          changed = true
        }
      }
      if (!changed) {
        notify(`No ${previousColor.toUpperCase()} pixels found on active cel`)
        return
      }
      commitDocument(
        syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: preservedOffCanvas,
        }),
        `Replaced ${previousColor.toUpperCase()} with ${activeColor.toUpperCase()}`,
      )
      return
    }
    const res = resolveColorIndex(current.document, activeColor)
    const prevRes = resolveColorIndex(res?.document ?? current.document, previousColor)
    if (res === null || prevRes === null) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(prevRes.document, cel)
    const changed = replaceColorInWorking(
      working,
      width,
      height,
      prevRes.index,
      res.index,
      prevRes.document.palette,
    )
    if (!changed) {
      notify(`No ${previousColor.toUpperCase()} pixels found on active cel`)
      return
    }
    commitDocument(
      syncLinkedCelBuffer(prevRes.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      `Replaced ${previousColor.toUpperCase()} with ${activeColor.toUpperCase()}`,
    )
  }

  function handleConvertColorMode(targetMode: PixelColorMode): void {
    const current = historyRef.current.present
    if (current.document.colorMode === targetMode) return
    const converted = convertDocumentColorMode(current.document, targetMode)
    commitDocument(
      { ...current, document: converted },
      `Converted color mode to ${targetMode === 'rgba8' ? 'RGBA True Color' : 'Indexed (256)'}`,
    )
  }

  async function handleExport(): Promise<void> {
    try {
      const blob = await encodePng(composite, width, height)
      downloadBlob(blob, pngFilename(documentModel.meta.title))
      notify(`Exported ${width}×${height} PNG`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Export failed')
    }
  }

  async function handleExportScaledPng(opts: PngExportOptions): Promise<void> {
    try {
      let raw = compositeDocument(documentModel, documentModel.activeFrameId)
      if (postProcessing.some((e) => e.enabled)) {
        raw = applyPostProcessingPipeline(raw, width, height, postProcessing)
      }
      let outW = width
      let outH = height
      if (opts.selectionOnly && selection !== null) {
        raw = cropRgba(raw, outW, selection.rect)
        outW = selection.rect.width
        outH = selection.rect.height
      }
      if (opts.trim) {
        const bounds = computeTrimBounds(raw, outW, outH)
        if (bounds !== null) {
          raw = cropRgba(raw, outW, bounds)
          outW = bounds.width
          outH = bounds.height
        }
      }
      let scaled = scaleRgbaNearest(raw, outW, outH, opts.scale)
      if (opts.watermark) {
        scaled = applyWatermarkRgba(scaled.pixels, scaled.width, scaled.height)
      }
      const blob =
        opts.indexed && opts.format === 'png'
          ? encodeIndexedPngBlob(scaled.pixels, scaled.width, scaled.height, documentModel.palette.colors)
          : await encodeImageByFormat(scaled.pixels, scaled.width, scaled.height, opts.format)
      const ext = opts.format === 'jpeg' ? 'jpg' : opts.format
      const suffix = opts.scale > 1 ? `-${opts.scale}x` : ''
      downloadBlob(blob, exportFilename(`${documentModel.meta.title}${suffix}`, ext))
      notify(
        `Exported ${scaled.width}×${scaled.height} ${opts.indexed && opts.format === 'png' ? 'Indexed PNG' : opts.format.toUpperCase()}`,
      )
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Image export failed')
    }
  }

  async function handleExportActiveLayerPng(): Promise<void> {
    try {
      const targetId = snapshot.activeLayerId
      const targetLayer = documentModel.layers[targetId]
      if (targetLayer === undefined) return
      const keepVisible = new Set<Id>([targetId])
      let cursor = targetLayer
      while (cursor.parentId !== null) {
        keepVisible.add(cursor.parentId)
        const parent = documentModel.layers[cursor.parentId]
        if (parent === undefined) break
        cursor = parent
      }
      const addDescendants = (layerId: Id): void => {
        const node = documentModel.layers[layerId]
        if (node?.kind !== 'group') return
        for (const childId of node.children) {
          keepVisible.add(childId)
          addDescendants(childId)
        }
      }
      addDescendants(targetId)
      const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = { ...documentModel.layers }
      for (const [id, layer] of Object.entries(documentModel.layers)) {
        nextLayers[id] = { ...layer, visible: keepVisible.has(id) }
      }
      const isolatedDoc: ProjectDocument = { ...documentModel, layers: nextLayers }
      let raw = compositeDocument(isolatedDoc, documentModel.activeFrameId)
      if (postProcessing.some((e) => e.enabled)) {
        raw = applyPostProcessingPipeline(raw, width, height, postProcessing)
      }
      const blob = await encodePng(raw, width, height)
      const safeLayer = targetLayer.name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'layer'
      downloadBlob(blob, exportFilename(`${documentModel.meta.title}-${safeLayer}`, 'png'))
      notify(`Exported active layer "${targetLayer.name}" PNG`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Active layer export failed')
    }
  }

  async function handleExportSpriteSheet(opts: SpriteSheetExportOptions): Promise<void> {
    try {
      const ordered = orderFramesByDirection(documentModel.frames, opts.direction)
      const framesData = ordered.map((frame) => {
        const raw = compositeDocument(documentModel, frame.id)
        return postProcessing.some((e) => e.enabled)
          ? applyPostProcessingPipeline(raw, width, height, postProcessing)
          : raw
      })
      const sheet = composeSpriteSheetRgba(
        framesData,
        width,
        height,
        opts.layout,
        opts.columns,
        opts.outerPadding,
        opts.innerPadding,
        ordered.map((f) => f.durationMs),
      )
      const scaled = scaleRgbaNearest(sheet.pixels, sheet.width, sheet.height, opts.scale)
      const blob = await encodePng(scaled.pixels, scaled.width, scaled.height)
      downloadBlob(blob, pngFilename(documentModel.meta.title, '-sheet'))
      if (opts.includeJson) {
        const json = buildSpriteSheetMetadataFormatted(
          opts.metadataFormat ?? 'pxlb',
          documentModel.meta.title,
          sheet.width,
          sheet.height,
          sheet.entries,
          opts.scale,
        )
        downloadBlob(new Blob([json], { type: 'application/json' }), exportFilename(`${documentModel.meta.title}-sheet`, 'json'))
      }
      notify(`Exported ${framesData.length}-frame sprite sheet`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Sprite sheet export failed')
    }
  }

  function handleExportGif(opts: GifExportOptions): void {
    try {
      const startIdx = Math.max(0, opts.fromFrame - 1)
      const endIdx = Math.max(startIdx, Math.min(documentModel.frames.length - 1, opts.toFrame - 1))
      const slice = documentModel.frames.slice(startIdx, endIdx + 1)
      const ordered = orderFramesByDirection(slice, opts.direction)
      let gifW = width
      let gifH = height
      const gifFrames = ordered.map((frame) => {
        let pixels = compositeDocument(documentModel, frame.id)
        if (postProcessing.some((e) => e.enabled)) {
          pixels = applyPostProcessingPipeline(pixels, width, height, postProcessing)
        }
        if (opts.watermark) {
          const wm = applyWatermarkRgba(pixels, width, height)
          gifW = wm.width
          gifH = wm.height
          pixels = wm.pixels
        }
        return {
          pixels,
          delayMs: Math.max(20, Math.round(frame.durationMs / Math.max(0.2, animationSpeedMultiplier))),
        }
      })
      const blob = encodeAnimatedGifBlob(gifFrames, gifW, gifH, opts.scale)
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'gif'))
      notify(`Exported Animated GIF (${ordered.length} frames, ${opts.scale}×)`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'GIF export failed')
    }
  }

  function handleImportSpriteSheet(file: File, sliceW: number, sliceH: number): void {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const cols = Math.max(1, Math.floor(img.naturalWidth / Math.max(1, sliceW)))
      const rows = Math.max(1, Math.floor(img.naturalHeight / Math.max(1, sliceH)))
      const c = document.createElement('canvas')
      c.width = sliceW
      c.height = sliceH
      const ctx = c.getContext('2d')
      if (!ctx) return
      let doc = createEditorDocument(
        Math.max(8, Math.min(512, sliceW)),
        Math.max(8, Math.min(512, sliceH)),
        file.name.replace(/\.[^.]+$/, ''),
      ).document
      const baseLayerId = doc.rootLayerIds[0]!
      const totalFrames = Math.min(64, cols * rows)
      for (let f = 1; f < totalFrames; f += 1) {
        doc = addFrame(doc)
      }
      for (let f = 0; f < totalFrames; f += 1) {
        const gx = f % cols
        const gy = Math.floor(f / cols)
        ctx.clearRect(0, 0, sliceW, sliceH)
        ctx.drawImage(img, gx * sliceW, gy * sliceH, sliceW, sliceH, 0, 0, sliceW, sliceH)
        const rgba = ctx.getImageData(0, 0, doc.canvas.width, doc.canvas.height).data
        const frame = doc.frames[f]!
        const cel = findCel(doc, baseLayerId, frame.id)
        if (!cel || cel.buffer.kind !== 'indexed8') continue
        const working = createWorkingFromImmutable(cel.buffer)
        for (let i = 0; i < doc.canvas.width * doc.canvas.height; i += 1) {
          const off = i * 4
          if ((rgba[off + 3] ?? 0) < 128) continue
          const hex = rgbToHex(rgba[off] ?? 0, rgba[off + 1] ?? 0, rgba[off + 2] ?? 0)
          const res = resolveColorIndex(doc, hex)
          let idx: number
          if (res !== null) {
            doc = res.document
            idx = res.index
          } else {
            idx = nearestPaletteIndexForRgb(doc.palette, rgba[off] ?? 0, rgba[off + 1] ?? 0, rgba[off + 2] ?? 0)
          }
          writePaletteIndex(working, i, idx, doc.palette)
        }
        doc = setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
      }
      setHistory(createHistory({ document: doc, activeLayerId: baseLayerId }))
      applyImmediateZoomPan(computeFitZoom(doc.canvas.width, doc.canvas.height), { x: 0, y: 0 })
      setExportModalOpen(false)
      notify(`Imported ${totalFrames}-frame sprite sheet`)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      notify('Could not decode sprite sheet image')
    }
    img.src = url
  }

  function handleExportProjectJson(): void {
    const json = serializeDocument(documentModel)
    const blob = new Blob([json], { type: 'application/json' })
    downloadBlob(blob, exportFilename(documentModel.meta.title, 'pxlb.json'))
    notify('Exported .pxlb.json project backup')
  }

  function handleImportProjectJson(jsonText: string): void {
    const imported = deserializeDocument(jsonText)
    if (imported === null) {
      notify('Invalid .pxlb.json project file')
      return
    }
    const fallbackLayer = imported.rootLayerIds[imported.rootLayerIds.length - 1] ?? imported.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    setHistory(createHistory({ document: imported, activeLayerId: fallbackLayer }))
    applyImmediateZoomPan(computeFitZoom(imported.canvas.width, imported.canvas.height), { x: 0, y: 0 })
    setSelection(null)
    notify(`Imported "${imported.meta.title}"`)
  }

  function focusPixel(pixelX: number, pixelY: number): void {
    const next = {
      x: (width / 2 - (pixelX + 0.5)) * zoomRef.current,
      y: (height / 2 - (pixelY + 0.5)) * zoomRef.current,
    }
    panStateRef.current = next
    setPan(next)
    applySurfaceTransform(next, zoomRef.current, canvasRotationRef.current)
    notify(`Preview moved view to ${pixelX}, ${pixelY}`)
  }

  function fitView(): void {
    applyImmediateZoomPan(computeFitZoom(width, height), { x: 0, y: 0 }, 0)
    notify('View reset')
  }

  // Symmetry helpers
  function updateSymmetryGroup(id: number, patch: Partial<SymmetryGroup>): void {
    setSymmetryGroups((groups) =>
      groups.map((group) => (group.id === id ? { ...group, ...patch } : group)),
    )
  }

  function addSymmetryGroup(): void {
    const nextId = symmetryGroups.reduce((max, group) => Math.max(max, group.id), 0) + 1
    setSymmetryGroups([
      ...symmetryGroups,
      {
        id: nextId,
        enabled: true,
        count: 2,
        mode: 'mirror',
        angle: 0,
        centerX: width / 2,
        centerY: height / 2,
        color: '#ef4444',
      },
    ])
    setSelectedGroupId(nextId)
  }

  function removeSymmetryGroup(id: number): void {
    const next = symmetryGroups.filter((group) => group.id !== id)
    if (next.length === 0) return
    if (selectedGroupId === id) {
      const fallback = next[0]
      if (fallback !== undefined) setSelectedGroupId(fallback.id)
    }
    setSymmetryGroups(next)
  }

  function symmetrySegments(group: SymmetryGroup): Array<{ x1: number; y1: number; x2: number; y2: number }> {
    const centerX = group.centerX
    const centerY = group.centerY
    const radius = Math.hypot(width, height) * 1.5
    const step = group.mode === 'mirror' ? 180 / group.count : 360 / group.count
    const segments: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
    for (let index = 0; index < group.count; index += 1) {
      const radians = ((group.angle + index * step) * Math.PI) / 180
      const dx = Math.cos(radians) * radius
      const dy = Math.sin(radians) * radius
      segments.push({
        x1: group.mode === 'rotate' ? centerX : centerX - dx,
        y1: group.mode === 'rotate' ? centerY : centerY - dy,
        x2: centerX + dx,
        y2: centerY + dy,
      })
    }
    return segments
  }

  // Reference image helpers
  function addDroppedReferenceFiles(files: readonly File[]): void {
    if (files.length === 0) return
    const added: ReferenceImage[] = files.map((file, idx) => ({
      id: crypto.randomUUID(),
      name: file.name,
      url: URL.createObjectURL(file),
      pinned: false,
      x: 90 + idx * 24,
      y: 90 + idx * 24,
      width: 180,
    }))
    setReferences((current) => [...current, ...added])
    const first = added[0]
    if (first !== undefined) setActiveReferenceId(first.id)
    setReferenceOpen(true)
    notify(`Imported ${added.length} reference image${added.length === 1 ? '' : 's'}`)
  }

  function addReferenceFiles(files: FileList | null): void {
    if (files === null || files.length === 0) return
    addDroppedReferenceFiles([...files])
  }

  function handleDropImageAsLayer(file: File): void {
    void importImageFileAsLayer(documentModel, file).then((res) => {
      if (res === null) {
        notify(`Could not decode image "${file.name}"`)
        return
      }
      commitDocument(
        { document: res.document, activeLayerId: res.layerId },
        `Imported "${file.name}" as layer`,
      )
    })
  }

  function handleDropImageAsArtwork(file: File): void {
    void createDocumentFromImageFile(file).then((snap) => {
      if (snap === null) {
        notify(`Could not decode image "${file.name}"`)
        return
      }
      setHistory(createHistory(snap))
      const comp = compositeDocument(snap.document)
      setGalleryEntries(saveProjectToGallery(snap.document, comp))
      applyImmediateZoomPan(
        computeFitZoom(snap.document.canvas.width, snap.document.canvas.height),
        { x: 0, y: 0 },
        0,
      )
      setSelection(null)
      setGalleryOpen(false)
      notify(`Imported "${snap.document.meta.title}"`)
    })
  }

  function removeReference(id: string): void {
    const target = references.find((image) => image.id === id)
    if (target !== undefined) URL.revokeObjectURL(target.url)
    const next = references.filter((image) => image.id !== id)
    if (activeReferenceId === id) setActiveReferenceId(next[0]?.id ?? null)
    setReferences(next)
  }

  // Gesture pad execution
  function runGestureAction(action: GestureAction): void {
    if (action === 'undo') handleUndo()
    else if (action === 'redo') handleRedo()
    else if (action === 'brush') selectTool('brush')
    else if (action === 'eraser') selectTool('eraser')
    else if (action === 'eyedropper') selectTool('eyedropper')
    else if (action === 'next-frame') stepEditorFrame(1)
    else if (action === 'prev-frame') stepEditorFrame(-1)
    else if (action === 'fit-view') fitView()
  }

  // Palette operations
  function handleAddActiveToPalette(): void {
    const res = resolveColorIndex(documentModel, activeColor)
    if (res === null) {
      notify('Palette is full (256 max)')
      return
    }
    if (res.document !== documentModel) {
      commitDocument(res.document, `Added ${activeColor.toUpperCase()} to palette`)
    } else {
      notify(`${activeColor.toUpperCase()} is already in palette`)
    }
  }

  function handleRemovePaletteColor(index: number): void {
    if (index <= 0 || documentModel.palette.colors.length <= 2) return
    const colors = documentModel.palette.colors.filter((_, i) => i !== index)
    commitDocument(replaceDocumentPalette(documentModel, colors), 'Removed palette color')
  }

  function handleSortPalette(mode: 'hue' | 'luminance' | 'chroma'): void {
    const sorted = sortPaletteColors(documentModel.palette.colors, mode)
    let doc = documentModel
    for (let targetIdx = 1; targetIdx < sorted.length; targetIdx += 1) {
      const desiredColor = sorted[targetIdx]!
      const currentIdx = doc.palette.colors.indexOf(desiredColor)
      if (currentIdx > 0 && currentIdx !== targetIdx) {
        doc = reorderPaletteWithRemap(doc, currentIdx, targetIdx)
      }
    }
    commitDocument(doc, `Sorted palette by ${mode}`)
  }

  function handleBatchRemoveColors(indices: readonly number[]): void {
    const dropSet = new Set(indices.filter((i) => i > 0))
    if (dropSet.size === 0) return
    const nextColors = documentModel.palette.colors.filter((_, i) => !dropSet.has(i))
    if (nextColors.length === 0) return
    const ensured = nextColors.length === 1 ? [nextColors[0]!, activeColor] : nextColors
    commitDocument(
      replaceDocumentPalette(documentModel, ensured),
      `Removed ${dropSet.size} palette swatch${dropSet.size > 1 ? 'es' : ''}`,
    )
  }

  function handleExportHexPalette(): void {
    const content = documentModel.palette.colors.map((c) => c.replace('#', '')).join('\n')
    const blob = new Blob([content], { type: 'text/plain' })
    downloadBlob(blob, exportFilename(documentModel.meta.title, 'hex'))
    notify('Exported .hex palette')
  }

  async function handleExportPalette(format: 'hex' | 'gpl' | 'pal' | 'png'): Promise<void> {
    if (format === 'hex') {
      handleExportHexPalette()
      return
    }
    if (format === 'gpl') {
      const text = exportGplPalette(documentModel.palette.colors, documentModel.meta.title)
      downloadBlob(new Blob([text], { type: 'text/plain' }), exportFilename(documentModel.meta.title, 'gpl'))
      notify('Exported .gpl palette')
      return
    }
    if (format === 'pal') {
      const text = exportPalPalette(documentModel.palette.colors)
      downloadBlob(new Blob([text], { type: 'text/plain' }), exportFilename(documentModel.meta.title, 'pal'))
      notify('Exported .pal palette')
      return
    }
    const blob = await encodePalettePngBlob(documentModel.palette.colors)
    downloadBlob(blob, exportFilename(`${documentModel.meta.title}-palette`, 'png'))
    notify('Exported palette PNG')
  }

  function handleImportPaletteFile(file: File): void {
    const lower = file.name.toLowerCase()
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported'
    if (lower.endsWith('.ase') || lower.endsWith('.aseprite')) {
      void file.arrayBuffer().then((buf) => {
        const cols = decodeAsepritePalette(new Uint8Array(buf))
        if (cols.length === 0) {
          notify(`No palette found in "${file.name}"`)
          return
        }
        commitDocument(replaceDocumentPalette(documentModel, cols), `Imported ${baseName} palette`)
      })
      return
    }
    if (lower.endsWith('.px') || lower.endsWith('.pxsq')) {
      void file.arrayBuffer().then((buf) => {
        try {
          const decoded = decodePxBinary(new Uint8Array(buf), file.name)
          commitDocument(
            replaceDocumentPalette(documentModel, decoded.palette.colors),
            `Imported ${baseName} palette`,
          )
        } catch {
          notify(`Could not read palette from "${file.name}"`)
        }
      })
      return
    }
    if (
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp')
    ) {
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        URL.revokeObjectURL(url)
        const c = document.createElement('canvas')
        c.width = Math.max(1, img.naturalWidth)
        c.height = Math.max(1, img.naturalHeight)
        const ctx = c.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0)
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data
        const extracted = extractPaletteFromRgba(rgba, c.width, c.height, 256)
        if (extracted.length === 0) {
          notify(`No opaque colors found in "${file.name}"`)
          return
        }
        commitDocument(replaceDocumentPalette(documentModel, extracted), `Extracted ${extracted.length} colors`)
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        notify(`Could not decode image "${file.name}"`)
      }
      img.src = url
      return
    }
    void file.text().then((txt) => {
      const parsed = parsePaletteFileText(txt, file.name)
      if (parsed.length === 0) {
        notify(`No colors found in "${file.name}"`)
        return
      }
      commitDocument(replaceDocumentPalette(documentModel, parsed), `Loaded ${baseName} palette`)
    })
  }

  const activeLayer = documentModel.layers[snapshot.activeLayerId]
  const selectedSymGroup =
    symmetryGroups.find((group) => group.id === selectedGroupId) ?? symmetryGroups[0]
  const pointerLabel =
    pointer !== null && pixelInsideDocument(documentModel, pointer)
      ? `${pointer.x}, ${pointer.y}`
      : '—, —'

  const histogramBins = useMemo(() => {
    if (!additionalToolsOpen || additionalToolsTab !== 'levels') {
      return new Array<number>(256).fill(0)
    }
    const cel = findCel(documentModel, snapshot.activeLayerId, documentModel.activeFrameId)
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
        isBaseLayer(documentModel, snapshot.activeLayerId),
        selection?.mask ?? null,
      ),
    )
  }, [additionalToolsOpen, additionalToolsTab, documentModel, snapshot.activeLayerId, width, height, levelsChannel, selection])

  const tilesetTiles = useMemo(() => {
    if (!tilesetOpen || activeLayer?.kind !== 'tilemap' || activeLayer.tilemapConfig === undefined) {
      return []
    }
    const persisted = activeLayer.tilesetId ? documentModel.tilesets?.[activeLayer.tilesetId] : undefined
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
      activeLayer.tilemapConfig.tileWidth,
      activeLayer.tilemapConfig.tileHeight,
      false,
      documentModel,
    )
  }, [tilesetOpen, activeLayer, documentModel, width, height])

  return (
    <div
      className={`studio theme-${prefs.theme} ${prefs.leftHanded ? 'left-handed' : ''} ${noUiMode ? 'no-ui' : ''}`}
      data-testid="studio-root"
    >
      <div
        className={`workspace ${contextOpen ? '' : 'no-context'} ${dockHeightCustomized ? 'dock-resized' : ''}`}
        style={{ '--dock-height': `${dockHeight}px` } as CSSProperties}
      >
        {noUiMode ? (
          <button
            type="button"
            className="no-ui-restore-btn bevel-panel"
            data-testid="restore-ui"
            title="Restore UI (Tab / 4-finger tap)"
            onClick={() => setNoUiMode(false)}
          >
            Show UI
          </button>
        ) : null}
        {/* TOP HUD: B2 Settings Cluster + Document Title + B1 Toolbox */}
        <header className="top-hud">
          <div className="settings-cluster bevel-panel" data-testid="settings-cluster">
            <button
              type="button"
              className={`icon-button ${galleryOpen ? 'active' : ''}`}
              data-testid="back"
              aria-label="Back"
              title="Open Project Gallery"
              onClick={() => {
                setGalleryOpen(true)
                void initStudioStorage().then((res) => {
                  setStorageBackend(res.backend)
                  if (res.gallery.length > 0) setGalleryEntries(res.gallery)
                  if (res.trash.length > 0) setTrashEntries(res.trash)
                })
              }}
            >
              <Icon name="back" />
            </button>
            <button
              type="button"
              className={`icon-button ${newDocumentOpen ? 'active' : ''}`}
              data-testid="new-document"
              aria-label="New document"
              title="New artwork"
              onClick={() => setNewDocumentOpen((open) => !open)}
            >
              <Icon name="new" />
            </button>
            <button
              type="button"
              className="icon-button"
              data-testid="save-project"
              aria-label="Save project"
              title="Save artwork to Gallery"
              onClick={handleSaveProject}
            >
              <Icon name="save" />
            </button>
            <button
              type="button"
              className={`icon-button ${exportModalOpen ? 'active' : ''}`}
              data-testid="export-studio"
              aria-label="Export studio"
              title="Export Studio (PNG Scale, Sprite Sheet, Animated GIF, .pxlb)"
              onClick={() => setExportModalOpen(true)}
            >
              <Icon name="film" />
            </button>
            <button
              type="button"
              className={`icon-button ${settingsOpen ? 'active' : ''}`}
              data-testid="settings"
              aria-label="Settings"
              aria-pressed={settingsOpen}
              title="Settings"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <Icon name="gear" />
            </button>
          </div>

          <div className="document-title" data-testid="document-title">
            {documentModel.meta.title}
          </div>

          {toast !== null ? (
            <div className="toast-banner" role="status">
              {toast}
            </div>
          ) : null}

          <nav className="toolbox bevel-panel" aria-label="Tools" data-testid="toolbox">
            {(
              [
                ['move', 'move', 'Move (M)'],
                ['brush', 'brush', 'Brush (B)'],
                ['eraser', 'eraser', 'Eraser (E)'],
                ['line', 'line', 'Line (L)'],
                ['rect', shapeMode.startsWith('ellipse') ? 'ellipse' : 'rect', 'Shape (R)'],
                ['selection', 'selection', 'Selection (S)'],
                ['fill', 'fill', 'Fill (G)'],
                ['eyedropper', 'eyedropper', 'Eyedropper (I)'],
                ['liquify', 'liquify', 'Liquify (Push/Expand/Shrink)'],
                ['pan', 'hand', 'Hand (H / Space)'],
              ] as const
            ).map(([id, icon, label]) => (
              <button
                key={id}
                type="button"
                className={`tool-button ${tool === id ? 'active' : ''}`}
                data-testid={`tool-${id}`}
                aria-label={label}
                aria-pressed={tool === id}
                title={label}
                onClick={() => selectTool(id)}
              >
                <Icon name={icon} />
              </button>
            ))}

            <button
              type="button"
              className={`tool-button ${moreToolsOpen || additionalToolsOpen ? 'active' : ''}`}
              data-testid="additional-tools"
              aria-label="Additional tools"
              title="Additional pixel tools (Adjustments, Levels, Outline, Text, AA, FX, Grids, Presets)"
              onClick={() => setMoreToolsOpen((v) => !v)}
            >
              <Icon name="more" />
            </button>

            <div className="color-cluster">
              <label
                className="color-control"
                title="Active color (drag swatch onto canvas to bucket fill)"
                draggable
                onDragStart={() => setDraggedSwatch(activeColor)}
              >
                <span className="swatch" style={{ backgroundColor: activeColor }} />
                <input
                  data-testid="active-color"
                  type="color"
                  value={activeColor}
                  aria-label="Active color"
                  onChange={(event) => selectColor(event.target.value)}
                />
              </label>
              <button
                type="button"
                className={`mini-button picker-trigger ${colorPickerOpen ? 'active' : ''}`}
                aria-label="Open Pixquare color picker"
                title="Open HSV/HSL/RGB Color Picker"
                onClick={() => setColorPickerOpen((v) => !v)}
              >
                <Icon name="chevron" />
              </button>
            </div>
          </nav>

          {newDocumentOpen ? (
            <div
              className="new-document bevel-panel"
              role="dialog"
              aria-label="New document"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <label>
                Name
                <input
                  data-testid="new-name"
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </label>
              <label>
                Width
                <input
                  data-testid="new-width"
                  inputMode="numeric"
                  value={draft.width}
                  onChange={(event) => setDraft({ ...draft, width: event.target.value })}
                />
              </label>
              <label>
                Height
                <input
                  data-testid="new-height"
                  inputMode="numeric"
                  value={draft.height}
                  onChange={(event) => setDraft({ ...draft, height: event.target.value })}
                />
              </label>
              <label>
                Color
                <select
                  data-testid="new-color-mode"
                  aria-label="Color mode"
                  value={draft.colorMode}
                  onChange={(event) =>
                    setDraft({ ...draft, colorMode: event.target.value as PixelColorMode })
                  }
                >
                  <option value="indexed8">Indexed (256)</option>
                  <option value="rgba8">RGBA True Color</option>
                </select>
              </label>
              <button
                type="button"
                className="button button-accent"
                data-testid="new-create"
                onClick={handleCreateDocument}
              >
                Create
              </button>
            </div>
          ) : null}

          {moreToolsOpen ? (
            <div
              className="more-tools-popover bevel-panel"
              role="dialog"
              aria-label="Additional tools"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <header className="dock-head">
                <span>Pixquare Tools</span>
                <button
                  type="button"
                  className="mini-button"
                  aria-label="Close additional tools"
                  onClick={() => setMoreToolsOpen(false)}
                >
                  <Icon name="chevron" />
                </button>
              </header>
              <div className="more-tools-grid">
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('color-adjustment')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="adjust" />
                  <span>Color Adjust</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('levels')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="levels" />
                  <span>Levels</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('outline')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="outline" />
                  <span>Outline FX</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('color-replace')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="fill" />
                  <span>Replace Color</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('text')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="text" />
                  <span>Text Tool</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('anti-aliasing')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="aa" />
                  <span>Auto AA</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('color-helper')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="palette-load" />
                  <span>Color Helper</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('color-remap')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="remap" />
                  <span>Color Remap</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('post-processing')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="fx" />
                  <span>Post-FX</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdditionalToolsTab('modifiers')
                    setAdditionalToolsOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="film" />
                  <span>Modifiers</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResizeDialogOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="resize" />
                  <span>Resize Canvas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGuidesDialogOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="grid" />
                  <span>Guides &amp; Grids</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPresetsDialogOpen(true)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="preset" />
                  <span>Presets / Brush</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTilesetOpen((v) => !v)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="tiles" />
                  <span>Tileset Panel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHandyJoystickOpen((v) => !v)
                    setMoreToolsOpen(false)
                  }}
                >
                  <Icon name="joystick" />
                  <span>Handy Joystick</span>
                </button>
                <button type="button" onClick={handleApplyOutline}>
                  <Icon name="outline" />
                  <span>Quick 1px Out</span>
                </button>
                <button
                  type="button"
                  title={`Replace ${previousColor.toUpperCase()} with ${activeColor.toUpperCase()}`}
                  onClick={handleColorReplace}
                >
                  <Icon name="fill" />
                  <span>Quick Replace</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCelOperation('Flip cel horizontally', (w, doc) =>
                      flipWorkingBuffer(w, width, height, 'horizontal', doc.palette, selection?.rect ?? null),
                    )
                  }
                >
                  <Icon name="flip-h" />
                  <span>Flip H</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCelOperation('Flip cel vertically', (w, doc) =>
                      flipWorkingBuffer(w, width, height, 'vertical', doc.palette, selection?.rect ?? null),
                    )
                  }
                >
                  <Icon name="flip-v" />
                  <span>Flip V</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCelOperation('Rotate cel 90° CW', (w, doc) =>
                      rotateWorkingBuffer90(w, width, height, doc.palette),
                    )
                  }
                >
                  <Icon name="rotate-cw" />
                  <span>Rotate 90°</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCelOperation(
                      'Clear active cel',
                      (w, doc) => {
                        clearSelectionInWorking(
                          w,
                          width,
                          { x: 0, y: 0, width, height },
                          doc.palette,
                        )
                      },
                      { clearOffCanvas: true },
                    )
                  }
                >
                  <Icon name="trash" />
                  <span>Clear Cel</span>
                </button>
              </div>
            </div>
          ) : null}

          <SettingsModal
            open={settingsOpen}
            prefs={prefs}
            colorMode={documentModel.colorMode}
            uniqueColorCount={countUniqueColorsInDocument(documentModel)}
            hasPersistedClipboard={hasPersistedClipboard}
            storageBackend={storageBackend}
            syncedFileName={syncedFileName}
            modules={{
              gestureOpen,
              paletteOpen,
              layersOpen,
              previewOpen,
              symmetryOpen,
              referenceOpen,
              contextOpen,
              handyJoystickOpen,
            }}
            onUpdatePrefs={(patch) => setPrefs((curr) => ({ ...curr, ...patch }))}
            onToggleModule={(key, value) => {
              if (key === 'gestureOpen') setGestureOpen(value)
              else if (key === 'paletteOpen') setPaletteOpen(value)
              else if (key === 'layersOpen') setLayersOpen(value)
              else if (key === 'previewOpen') setPreviewOpen(value)
              else if (key === 'symmetryOpen') setSymmetryOpen(value)
              else if (key === 'referenceOpen') setReferenceOpen(value)
              else if (key === 'contextOpen') setContextOpen(value)
              else if (key === 'handyJoystickOpen') setHandyJoystickOpen(value)
            }}
            onFlipCanvas={(dir) =>
              applyCelOperation(`Flip ${dir}`, (w, doc) =>
                flipWorkingBuffer(w, width, height, dir, doc.palette),
              )
            }
            onConvertColorMode={handleConvertColorMode}
            onSyncProjectFile={() => void handleSyncProjectFile()}
            onSaveProjectCopy={handleSaveProjectCopy}
            onClearPersistedClipboard={() => {
              clearPersistedClipboard()
              setHasPersistedClipboard(false)
              notify('Cleared saved clipboard')
            }}
            onOpenResizeCanvas={() => setResizeDialogOpen(true)}
            onOpenGuidesGrids={() => setGuidesDialogOpen(true)}
            onOpenPostProcessing={() => {
              setAdditionalToolsTab('post-processing')
              setAdditionalToolsOpen(true)
            }}
            onResetLayout={() => {
              setGestureOpen(true)
              setPaletteOpen(true)
              setLayersOpen(true)
              setPreviewOpen(true)
              setContextOpen(true)
              setDockHeight(170)
              setDockHeightCustomized(false)
              setGestureWidth(148)
              setPaletteWidth(248)
              setNoUiMode(false)
              setResetTick((t) => t + 1)
              fitView()
              notify('Workspace layout reset')
            }}
            onClose={() => setSettingsOpen(false)}
          />
        </header>

        {/* B3: LEFT BRUSH SIZE & OPACITY SLIDER RAIL */}
        <aside
          className="slider-rail"
          aria-label="Size and opacity controls"
          data-testid="slider-rail"
        >
          <div
            className={`vslider ${
              tool === 'brush' || tool === 'eraser' || tool === 'line' || tool === 'rect' || tool === 'fill'
                ? ''
                : 'inactive-stroke'
            }`}
            title="Stroke size ([ / ]) · Tap readout for bookmarks · Swipe slider sideways for Size Board"
          >
            <div className="slider-head-row">
              <button
                type="button"
                className={`slider-val-btn tabular ${bookmarkPopover === 'size' ? 'active' : ''}`}
                data-testid="brush-size-value"
                aria-label="Brush size bookmarks"
                onClick={() =>
                  setBookmarkPopover((curr) => (curr === 'size' ? null : 'size'))
                }
              >
                {brushSize}px
              </button>
              <button
                type="button"
                className={`slider-board-trigger ${sizeBoardOpen ? 'active' : ''}`}
                data-testid="brush-size-board-trigger"
                title="Open 1–32px Brush Size Board"
                aria-label="Open brush size board"
                onClick={() => setSizeBoardOpen((v) => !v)}
              >
                <Icon name="board" />
              </button>
            </div>
            <VerticalPixelSlider
              testId="brush-size"
              ariaLabel="Brush size"
              min={1}
              max={32}
              value={brushSize}
              bookmarks={prefs.sizeBookmarks}
              onChange={setBrushSize}
              onHorizontalSwipe={() => setSizeBoardOpen(true)}
            />
          </div>

          <button
            type="button"
            className={`quick-eyedropper ${tool === prefs.sliderQuickTool ? 'active' : ''}`}
            data-testid="quick-eyedropper"
            aria-label={`Quick tool (${prefs.sliderQuickTool})`}
            title={`Tap or hold for quick ${prefs.sliderQuickTool} (configurable in Settings > Drawing)`}
            onPointerDown={() => {
              const prevTool = toolRef.current
              const quickTool = prefs.sliderQuickTool
              const timer = window.setTimeout(() => {
                if (sliderQuickRef.current !== null) {
                  sliderQuickRef.current.held = true
                }
              }, 180)
              sliderQuickRef.current = { prevTool, quickTool, timer, held: false }
              selectTool(quickTool)
            }}
            onPointerUp={() => {
              const st = sliderQuickRef.current
              if (st === null) return
              if (st.timer !== null) window.clearTimeout(st.timer)
              if (st.held) {
                setTool(st.prevTool)
                notify(`Restored ${st.prevTool}`)
              }
              sliderQuickRef.current = null
            }}
            onPointerCancel={() => {
              const st = sliderQuickRef.current
              if (st === null) return
              if (st.timer !== null) window.clearTimeout(st.timer)
              if (st.held) setTool(st.prevTool)
              sliderQuickRef.current = null
            }}
          >
            <Icon name={TOOL_ICON_MAP[prefs.sliderQuickTool]} />
          </button>

          {prefs.showOpacity ? (
            <div
              className={`vslider ${
                tool === 'brush' || tool === 'eraser' || tool === 'line' || tool === 'rect' || tool === 'fill'
                  ? ''
                  : 'inactive-stroke'
              }`}
              title="Brush opacity · Tap readout for bookmarks"
            >
              <button
                type="button"
                className={`slider-val-btn tabular ${bookmarkPopover === 'opacity' ? 'active' : ''}`}
                data-testid="brush-opacity-value"
                aria-label="Brush opacity bookmarks"
                onClick={() =>
                  setBookmarkPopover((curr) => (curr === 'opacity' ? null : 'opacity'))
                }
              >
                {brushOpacity}%
              </button>
              <VerticalPixelSlider
                testId="brush-opacity"
                ariaLabel="Brush opacity"
                min={0}
                max={100}
                value={brushOpacity}
                bookmarks={prefs.opacityBookmarks}
                onChange={setBrushOpacity}
              />
            </div>
          ) : null}

          {prefs.showHistoryButtons ? (
            <div className="history-pair">
              <button
                type="button"
                className="icon-button"
                data-testid="undo"
                aria-label="Undo"
                title="Undo (2-finger tap)"
                disabled={!canUndo(history)}
                onClick={handleUndo}
              >
                <Icon name="undo" />
              </button>
              <button
                type="button"
                className="icon-button"
                data-testid="redo"
                aria-label="Redo"
                title="Redo (3-finger tap)"
                disabled={!canRedo(history)}
                onClick={handleRedo}
              >
                <Icon name="redo" />
              </button>
            </div>
          ) : null}
        </aside>

        <SliderBookmarkPopover
          open={bookmarkPopover === 'size'}
          label="Size"
          unit="px"
          currentValue={brushSize}
          bookmarks={prefs.sizeBookmarks}
          topOffsetPx={72}
          onSelectValue={(val) => setBrushSize(val)}
          onAddBookmark={(val) =>
            setPrefs((p) => ({
              ...p,
              sizeBookmarks: [...new Set([...p.sizeBookmarks, val])].sort((a, b) => a - b),
            }))
          }
          onRemoveBookmark={(val) =>
            setPrefs((p) => ({
              ...p,
              sizeBookmarks: p.sizeBookmarks.filter((b) => b !== val),
            }))
          }
          onClose={() => setBookmarkPopover(null)}
        />

        <SliderBookmarkPopover
          open={bookmarkPopover === 'opacity'}
          label="Opacity"
          unit="%"
          currentValue={brushOpacity}
          bookmarks={prefs.opacityBookmarks}
          topOffsetPx={220}
          onSelectValue={(val) => setBrushOpacity(val)}
          onAddBookmark={(val) =>
            setPrefs((p) => ({
              ...p,
              opacityBookmarks: [...new Set([...p.opacityBookmarks, val])].sort((a, b) => a - b),
            }))
          }
          onRemoveBookmark={(val) =>
            setPrefs((p) => ({
              ...p,
              opacityBookmarks: p.opacityBookmarks.filter((b) => b !== val),
            }))
          }
          onClose={() => setBookmarkPopover(null)}
        />

        <BrushSizeBoardPopover
          open={sizeBoardOpen}
          brushSize={brushSize}
          bookmarks={prefs.sizeBookmarks}
          onSelectSize={(val) => setBrushSize(val)}
          onToggleBookmark={(val) =>
            setPrefs((p) => ({
              ...p,
              sizeBookmarks: p.sizeBookmarks.includes(val)
                ? p.sizeBookmarks.filter((b) => b !== val)
                : [...p.sizeBookmarks, val].sort((a, b) => a - b),
            }))
          }
          onClose={() => setSizeBoardOpen(false)}
        />

        <QuickActionMenu
          open={squeezeMenuOpen}
          mode={prefs.pencilSqueezeMode}
          activeTool={tool}
          activeColor={activeColor}
          paletteColors={documentModel.palette.colors}
          recentColors={recentColors}
          shadingMode={shadingMode}
          onSelectTool={selectTool}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSelectColor={selectColor}
          onChangeShadingMode={setShadingMode}
          onToggleMode={(mode) => setPrefs((p) => ({ ...p, pencilSqueezeMode: mode }))}
          onHoverActionChange={(act) => {
            squeezeHoverActionRef.current = act
          }}
          onClose={() => setSqueezeMenuOpen(false)}
        />

        {/* CENTER WORKSPACE VIEWPORT */}
        <main
          className={`viewport ${canvasDropActive ? 'drop-target-active' : ''}`}
          data-testid="viewport"
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => handlePointerUp(event, false)}
          onPointerCancel={(event) => handlePointerUp(event, true)}
          onDoubleClick={() => {
            if (
              toolRef.current === 'selection' &&
              selectionTypeRef.current === 'polygon' &&
              polygonDraftRef.current.length >= 3
            ) {
              commitPolygonSelection()
            }
          }}
          onDragOver={(event) => {
            if (draggedSwatch !== null || event.dataTransfer.types.includes('Files')) {
              event.preventDefault()
              if (event.dataTransfer.types.includes('Files')) {
                setCanvasDropActive(true)
              }
            }
          }}
          onDragLeave={() => setCanvasDropActive(false)}
          onDrop={(event) => {
            setCanvasDropActive(false)
            const droppedFiles = extractDroppedImageFiles(event.dataTransfer)
            if (droppedFiles.length > 0) {
              event.preventDefault()
              for (const file of droppedFiles) {
                handleDropImageAsLayer(file)
              }
              return
            }
            if (draggedSwatch === null) return
            event.preventDefault()
            const dropPt = documentPoint(event)
            if (pixelInsideDocument(documentModel, dropPt)) {
              performBucketFillAt(dropPt, dropPt, draggedSwatch)
              selectColor(draggedSwatch)
            }
            setDraggedSwatch(null)
          }}
        >
          <div
            ref={surfaceRef}
            className="canvas-surface"
            style={
              {
                transform: (() => {
                  const s = renderedZoom > 0 ? zoom / renderedZoom : 1
                  const scalePart = Math.abs(s - 1) > 1e-4 ? ` scale(${s})` : ''
                  return `translate(${pan.x}px, ${pan.y}px) rotate(${canvasRotation}deg)${scalePart}`
                })(),
                '--selection-ants-opacity': marchingAntsOpacity / 100,
              } as CSSProperties
            }
          >
            <canvas
              ref={canvasRef}
              data-testid="editor-canvas"
              className={`editor-canvas tool-${tool}`}
              aria-label="Pixel art canvas"
            />

            {selection !== null ? (
              <>
                <div
                  className="selection-marquee"
                  data-testid="selection-marquee"
                  style={{
                    left: `${selection.rect.x * renderedZoom}px`,
                    top: `${selection.rect.y * renderedZoom}px`,
                    width: `${selection.rect.width * renderedZoom}px`,
                    height: `${selection.rect.height * renderedZoom}px`,
                  }}
                />
                <svg
                  className="selection-svg-outline"
                  viewBox={`0 0 ${width} ${height}`}
                  aria-hidden="true"
                >
                  {(() => {
                    const outlinePath = selectionMaskToSvgPath(selection)
                    return (
                      <>
                        <path className="selection-ants-bg" d={outlinePath} />
                        <path className="selection-ants-fg" d={outlinePath} />
                      </>
                    )
                  })()}
                </svg>
              </>
            ) : null}

            {tool === 'selection' && selectionType === 'polygon' && polygonDraft.length > 0 ? (
              <svg
                className="polygon-preview-svg"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
                data-testid="polygon-preview"
              >
                <polyline
                  points={polygonDraft.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(' ')}
                />
                {polygonHover !== null ? (
                  <line
                    className="polygon-rubber"
                    x1={polygonDraft[polygonDraft.length - 1]!.x + 0.5}
                    y1={polygonDraft[polygonDraft.length - 1]!.y + 0.5}
                    x2={polygonHover.x + 0.5}
                    y2={polygonHover.y + 0.5}
                  />
                ) : null}
                {polygonDraft.length >= 3 ? (
                  <line
                    className="polygon-rubber"
                    x1={(polygonHover ?? polygonDraft[polygonDraft.length - 1]!).x + 0.5}
                    y1={(polygonHover ?? polygonDraft[polygonDraft.length - 1]!).y + 0.5}
                    x2={polygonDraft[0]!.x + 0.5}
                    y2={polygonDraft[0]!.y + 0.5}
                  />
                ) : null}
                {polygonDraft.map((pt, idx) => (
                  <circle
                    key={`${idx}-${pt.x}-${pt.y}`}
                    className={idx === 0 && polygonDraft.length >= 3 ? 'polygon-first-ready' : undefined}
                    cx={pt.x + 0.5}
                    cy={pt.y + 0.5}
                    r={
                      idx === 0 && polygonDraft.length >= 3
                        ? 4 / Math.max(1, renderedZoom)
                        : 2.5 / Math.max(1, renderedZoom)
                    }
                  />
                ))}
              </svg>
            ) : null}

            {bucketDragLine !== null ? (
              <svg
                className="symmetry-overlay"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                <line
                  x1={bucketDragLine.start.x + 0.5}
                  y1={bucketDragLine.start.y + 0.5}
                  x2={bucketDragLine.end.x + 0.5}
                  y2={bucketDragLine.end.y + 0.5}
                  stroke="#ff6b45"
                  strokeDasharray="2 2"
                />
              </svg>
            ) : null}

            {symmetryOpen ? (
              <>
                <svg
                  className="symmetry-overlay"
                  viewBox={`0 0 ${width} ${height}`}
                  aria-hidden="true"
                >
                  {symmetryGroups
                    .filter((group) => group.enabled)
                    .flatMap((group) =>
                      symmetrySegments(group).map((segment, index) => (
                        <line
                          key={`${group.id}-${index}`}
                          x1={segment.x1}
                          y1={segment.y1}
                          x2={segment.x2}
                          y2={segment.y2}
                          stroke={group.color}
                        />
                      )),
                    )}
                </svg>

                {selectedSymGroup !== undefined && selectedSymGroup.enabled ? (
                  <>
                    <button
                      type="button"
                      className="symmetry-knob center"
                      aria-label="Drag symmetry center"
                      title="Drag to move symmetry center"
                      style={{
                        left: `${selectedSymGroup.centerX * renderedZoom}px`,
                        top: `${selectedSymGroup.centerY * renderedZoom}px`,
                        borderColor: selectedSymGroup.color,
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        symKnobDragRef.current = { id: selectedSymGroup.id, kind: 'center' }
                        viewportRef.current?.setPointerCapture(e.pointerId)
                      }}
                    />
                    <button
                      type="button"
                      className="symmetry-knob rotate"
                      aria-label="Drag symmetry rotation"
                      title="Drag to rotate symmetry axes"
                      style={{
                        left: `${(selectedSymGroup.centerX + Math.cos((selectedSymGroup.angle * Math.PI) / 180) * 6) * renderedZoom}px`,
                        top: `${(selectedSymGroup.centerY + Math.sin((selectedSymGroup.angle * Math.PI) / 180) * 6) * renderedZoom}px`,
                        backgroundColor: selectedSymGroup.color,
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        symKnobDragRef.current = { id: selectedSymGroup.id, kind: 'rotate' }
                        viewportRef.current?.setPointerCapture(e.pointerId)
                      }}
                    />
                  </>
                ) : null}
              </>
            ) : null}
            {lineCurveSession !== null ? (
              <>
                <svg
                  className="curve-overlay-svg"
                  viewBox={`0 0 ${width} ${height}`}
                  data-testid="curve-overlay"
                  aria-hidden="true"
                >
                  <line
                    className="curve-guide-line"
                    x1={lineCurveSession.p0.x + 0.5}
                    y1={lineCurveSession.p0.y + 0.5}
                    x2={lineCurveSession.c1.x + 0.5}
                    y2={lineCurveSession.c1.y + 0.5}
                  />
                  <line
                    className="curve-guide-line"
                    x1={lineCurveSession.p3.x + 0.5}
                    y1={lineCurveSession.p3.y + 0.5}
                    x2={lineCurveSession.c2.x + 0.5}
                    y2={lineCurveSession.c2.y + 0.5}
                  />
                  <path
                    className="curve-guide-path"
                    d={`M ${lineCurveSession.p0.x + 0.5} ${lineCurveSession.p0.y + 0.5} C ${lineCurveSession.c1.x + 0.5} ${lineCurveSession.c1.y + 0.5}, ${lineCurveSession.c2.x + 0.5} ${lineCurveSession.c2.y + 0.5}, ${lineCurveSession.p3.x + 0.5} ${lineCurveSession.p3.y + 0.5}`}
                  />
                </svg>
                <button
                  type="button"
                  className="curve-handle"
                  data-testid="curve-handle-1"
                  aria-label="Bezier control point 1"
                  style={{
                    left: `${(lineCurveSession.c1.x + 0.5) * renderedZoom}px`,
                    top: `${(lineCurveSession.c1.y + 0.5) * renderedZoom}px`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    curveHandleDragRef.current = 'c1'
                    viewportRef.current?.setPointerCapture(e.pointerId)
                  }}
                />
                <button
                  type="button"
                  className="curve-handle"
                  data-testid="curve-handle-2"
                  aria-label="Bezier control point 2"
                  style={{
                    left: `${(lineCurveSession.c2.x + 0.5) * renderedZoom}px`,
                    top: `${(lineCurveSession.c2.y + 0.5) * renderedZoom}px`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    curveHandleDragRef.current = 'c2'
                    viewportRef.current?.setPointerCapture(e.pointerId)
                  }}
                />
                <div
                  className="curve-toolbar bevel-panel"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="button button-accent"
                    data-testid="curve-apply"
                    onClick={commitLineCurveSession}
                  >
                    Apply Curve
                  </button>
                  <button
                    type="button"
                    className="button"
                    data-testid="curve-cancel"
                    onClick={cancelLineCurveSession}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : null}

            {transformSession !== null ? (() => {
              const tr = transformSession
              const { rect } = tr.selection
              const cx = rect.x + rect.width / 2 + tr.dx
              const cy = rect.y + rect.height / 2 + tr.dy
              const hw = (rect.width * tr.scaleX) / 2
              const hh = (rect.height * tr.scaleY) / 2
              const rad = (tr.rotationDeg * Math.PI) / 180
              const cos = Math.cos(rad)
              const sin = Math.sin(rad)
              const rotPt = (lx: number, ly: number): Point => ({
                x: cx + lx * cos - ly * sin,
                y: cy + lx * sin + ly * cos,
              })
              const corners = tr.perspectiveMode
                ? tr.perspectiveCorners
                : {
                    tl: rotPt(-hw, -hh),
                    tr: rotPt(hw, -hh),
                    br: rotPt(hw, hh),
                    bl: rotPt(-hw, hh),
                  }
              const affineHandles: readonly [
                'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w',
                Point,
              ][] = [
                ['nw', rotPt(-hw, -hh)],
                ['n', rotPt(0, -hh)],
                ['ne', rotPt(hw, -hh)],
                ['e', rotPt(hw, 0)],
                ['se', rotPt(hw, hh)],
                ['s', rotPt(0, hh)],
                ['sw', rotPt(-hw, hh)],
                ['w', rotPt(-hw, 0)],
              ]
              const rotHandlePt = rotPt(0, -hh - Math.max(2, 18 / Math.max(1, renderedZoom)))
              const topMid = rotPt(0, -hh)
              const startDrag = (
                kind: 'move' | 'rotate' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'tl' | 'tr' | 'br' | 'bl',
                e: ReactPointerEvent<HTMLElement>,
              ) => {
                e.stopPropagation()
                const docPt = documentPoint(e)
                transformDragRef.current = {
                  kind,
                  startDoc: docPt,
                  startDx: tr.dx,
                  startDy: tr.dy,
                  startScaleX: tr.scaleX,
                  startScaleY: tr.scaleY,
                  startRot: tr.rotationDeg,
                  startCorners: tr.perspectiveCorners,
                }
                viewportRef.current?.setPointerCapture(e.pointerId)
              }

              return (
                <>
                  <svg
                    className="transform-box-svg"
                    viewBox={`0 0 ${width} ${height}`}
                    data-testid="transform-overlay"
                    aria-hidden="true"
                  >
                    <polygon
                      className="transform-box-poly"
                      points={`${corners.tl.x},${corners.tl.y} ${corners.tr.x},${corners.tr.y} ${corners.br.x},${corners.br.y} ${corners.bl.x},${corners.bl.y}`}
                    />
                    {!tr.perspectiveMode ? (
                      <line
                        className="transform-rotate-stem"
                        x1={topMid.x}
                        y1={topMid.y}
                        x2={rotHandlePt.x}
                        y2={rotHandlePt.y}
                      />
                    ) : null}
                  </svg>
                  <button
                    type="button"
                    className="transform-body-hit"
                    data-testid="transform-move-area"
                    aria-label="Drag to move transform selection"
                    style={{
                      left: `${Math.min(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x) * renderedZoom}px`,
                      top: `${Math.min(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y) * renderedZoom}px`,
                      width: `${Math.max(16, (Math.max(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x) - Math.min(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x)) * renderedZoom)}px`,
                      height: `${Math.max(16, (Math.max(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y) - Math.min(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y)) * renderedZoom)}px`,
                    }}
                    onPointerDown={(e) => startDrag('move', e)}
                  />
                  {tr.perspectiveMode ? (
                    (['tl', 'tr', 'br', 'bl'] as const).map((cornerKey) => (
                      <button
                        key={cornerKey}
                        type="button"
                        className="transform-handle perspective"
                        data-testid={`transform-handle-${cornerKey}`}
                        aria-label={`Perspective corner ${cornerKey}`}
                        style={{
                          left: `${corners[cornerKey].x * renderedZoom}px`,
                          top: `${corners[cornerKey].y * renderedZoom}px`,
                        }}
                        onPointerDown={(e) => startDrag(cornerKey, e)}
                      />
                    ))
                  ) : (
                    <>
                      {affineHandles.map(([hKind, pt]) => (
                        <button
                          key={hKind}
                          type="button"
                          className="transform-handle"
                          data-testid={`transform-handle-${hKind}`}
                          aria-label={`Scale handle ${hKind}`}
                          style={{
                            left: `${pt.x * renderedZoom}px`,
                            top: `${pt.y * renderedZoom}px`,
                          }}
                          onPointerDown={(e) => startDrag(hKind, e)}
                        />
                      ))}
                      <button
                        type="button"
                        className="transform-handle rotate"
                        data-testid="transform-rotate"
                        aria-label="Rotate selection"
                        style={{
                          left: `${rotHandlePt.x * renderedZoom}px`,
                          top: `${rotHandlePt.y * renderedZoom}px`,
                        }}
                        onPointerDown={(e) => startDrag('rotate', e)}
                      />
                    </>
                  )}
                  <div
                    className="transform-toolbar bevel-panel"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className={`mini-toggle ${tr.perspectiveMode ? 'active' : ''}`}
                      data-testid="transform-perspective-toggle"
                      onClick={() =>
                        updateTransformSession((s) => ({
                          ...s,
                          perspectiveMode: !s.perspectiveMode,
                        }))
                      }
                    >
                      Perspective
                    </button>
                    <span className="tabular">Rot {tr.rotationDeg}°</span>
                    <button
                      type="button"
                      className="button button-accent"
                      data-testid="transform-apply"
                      onClick={commitTransformSession}
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      className="button"
                      data-testid="transform-cancel"
                      onClick={cancelTransformSession}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )
            })() : null}
          </div>

          <PreviewWindow
            open={previewOpen}
            composite={previewComposite}
            docWidth={width}
            docHeight={height}
            pan={pan}
            zoom={zoom}
            viewportWidth={viewportSize.width}
            viewportHeight={viewportSize.height}
            isPlaying={previewPlaying}
            resetTick={resetTick}
            onClose={() => setPreviewOpen(false)}
            onFocusPixel={focusPixel}
            onTogglePlay={() => setPreviewPlaying((p) => !p)}
          />

          <ReferenceBoard
            open={referenceOpen}
            references={references}
            activeReferenceId={activeReferenceId}
            onSelectActive={setActiveReferenceId}
            onTogglePin={(id) =>
              setReferences((prev) =>
                prev.map((img) => (img.id === id ? { ...img, pinned: !img.pinned } : img)),
              )
            }
            onMovePinned={(id, x, y) =>
              setReferences((prev) =>
                prev.map((img) => (img.id === id ? { ...img, x, y } : img)),
              )
            }
            onResizePinned={(id, w) =>
              setReferences((prev) =>
                prev.map((img) => (img.id === id ? { ...img, width: w } : img)),
              )
            }
            onRemove={removeReference}
            onTriggerAdd={() => referenceInputRef.current?.click()}
            onDropFiles={(files) => addDroppedReferenceFiles(files)}
            onSampleColor={(hex) => {
              selectColor(hex)
              notify(`Sampled ${hex.toUpperCase()} from reference`)
            }}
            onClose={() => setReferenceOpen(false)}
          />
        </main>

        {/* B10: CONTEXTUAL ACTION RAIL */}
        {contextOpen ? (
          <aside className="context-rail bevel-panel" aria-label="Contextual actions" data-testid="contextual-menu">
            {tool === 'rect' ? (
              <div className="context-group">
                {(
                  [
                    ['rect-outline', 'rect', 'Rectangle outline'],
                    ['rect-filled', 'rect-filled', 'Filled rectangle'],
                    ['ellipse-outline', 'ellipse', 'Ellipse outline'],
                    ['ellipse-filled', 'ellipse-filled', 'Filled ellipse'],
                    ['polygon-outline', 'polygon', 'Polygon outline'],
                    ['polygon-filled', 'polygon', 'Filled polygon'],
                  ] as const
                ).map(([modeId, icon, label]) => (
                  <button
                    key={modeId}
                    type="button"
                    className={`context-btn ${shapeMode === modeId ? 'active' : ''}`}
                    title={label}
                    aria-label={label}
                    onClick={() => {
                      setShapeMode(modeId)
                      notify(label)
                    }}
                  >
                    <Icon name={icon} />
                  </button>
                ))}
                {(shapeMode === 'polygon-outline' || shapeMode === 'polygon-filled') ? (
                  <button
                    type="button"
                    className="context-pill-btn tabular"
                    title="Cycle polygon sides (3..10)"
                    onClick={() => setPolygonSides((s) => (s >= 10 ? 3 : s + 1))}
                  >
                    {polygonSides}pts
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`context-pill-btn ${shapePerfectRatio ? 'active' : ''}`}
                  title="Lock 1:1 Square / Circle aspect ratio"
                  onClick={() => setShapePerfectRatio((v) => !v)}
                >
                  1:1
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${shapeCenterOrigin ? 'active' : ''}`}
                  title="Draw shape from center"
                  onClick={() => setShapeCenterOrigin((v) => !v)}
                >
                  Ctr
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
                  data-testid="ctx-auto-aa"
                  title="Live Auto Anti-Aliasing on shape commit"
                  onClick={() => {
                    const next = !strokeAutoAa
                    setStrokeAutoAa(next)
                    notify(next ? 'Live Auto-AA ON' : 'Live Auto-AA OFF')
                  }}
                >
                  AA
                </button>
              </div>
            ) : null}

            {tool === 'line' ? (
              <div className="context-group">
                <button
                  type="button"
                  className={`context-pill-btn ${perfectAngle ? 'active' : ''}`}
                  title="Perfect pixel-art angles (0°, 26.6°, 45°, 63.4°, 90°)"
                  onClick={() => {
                    setPerfectAngle((v) => !v)
                    notify(!perfectAngle ? 'Perfect angle snap ON' : 'Perfect angle snap OFF')
                  }}
                >
                  Ang
                </button>
                <button
                  type="button"
                  className={`context-btn ${lineCurveMode ? 'active' : ''}`}
                  title="Toggle Cubic Bezier Curve mode"
                  aria-label="Toggle curve mode"
                  onClick={() => {
                    setLineCurveMode((v) => !v)
                    notify(!lineCurveMode ? 'Bezier Curve mode ON' : 'Straight Line mode')
                  }}
                >
                  <Icon name="curve" />
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
                  data-testid="ctx-auto-aa"
                  title="Live Auto Anti-Aliasing on line commit"
                  onClick={() => {
                    const next = !strokeAutoAa
                    setStrokeAutoAa(next)
                    notify(next ? 'Live Auto-AA ON' : 'Live Auto-AA OFF')
                  }}
                >
                  AA
                </button>
              </div>
            ) : null}

            {tool === 'liquify' ? (
              <div className="context-group">
                {(['push', 'expand', 'shrink'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`context-pill-btn ${liquifyMode === m ? 'active' : ''}`}
                    title={`Liquify mode: ${m}`}
                    onClick={() => {
                      setLiquifyMode(m)
                      notify(`Liquify: ${m}`)
                    }}
                  >
                    {m === 'push' ? 'Push' : m === 'expand' ? 'Exp' : 'Shrk'}
                  </button>
                ))}
              </div>
            ) : null}

            {tool === 'brush' ? (
              <div className="context-group">
                {(
                  [
                    ['square', 'rect', 'Square brush'],
                    ['round', 'ellipse', 'Round brush'],
                    ['dither', 'dither', 'Dither brush'],
                    ['spray', 'spray', 'Spray brush'],
                    ['jumble', 'tiles', 'Jumble / scatter brush'],
                    ['contour', 'lasso', 'Contour polygon fill brush'],
                    ['blur', 'blur', 'Blur smoothing brush'],
                    ['custom', 'preset', 'Custom captured stamp brush'],
                  ] as const
                ).map(([modeId, icon, label]) => (
                  <button
                    key={modeId}
                    type="button"
                    className={`context-btn ${brushMode === modeId ? 'active' : ''}`}
                    title={label}
                    aria-label={label}
                    onClick={() => {
                      setBrushMode(modeId)
                      setActiveCustomObjectId(null)
                      notify(label)
                      if (modeId === 'custom' && customBrushes.length === 0) {
                        setPresetsDialogOpen(true)
                      }
                    }}
                  >
                    <Icon name={icon} />
                  </button>
                ))}
                {brushMode === 'dither' ? (
                  <button
                    type="button"
                    className="context-pill-btn tabular"
                    data-testid="brush-dither-pattern"
                    title="Cycle dither pattern"
                    aria-label="Cycle dither pattern"
                    onClick={() => {
                      const patterns: readonly DitherPattern[] = [
                        'bayer-4x4',
                        'bayer-2x2',
                        'checker-50',
                        'diagonal',
                        'stripe-h',
                        'stripe-v',
                        'noise',
                      ]
                      const next =
                        patterns[(patterns.indexOf(ditherPattern) + 1) % patterns.length] ??
                        'bayer-4x4'
                      setDitherPattern(next)
                      notify(`Dither: ${next}`)
                    }}
                  >
                    {ditherPattern === 'bayer-4x4'
                      ? '4×4'
                      : ditherPattern === 'bayer-2x2'
                        ? '2×2'
                        : ditherPattern === 'checker-50'
                          ? '50%'
                          : ditherPattern === 'diagonal'
                            ? 'Dia'
                            : ditherPattern === 'stripe-h'
                              ? 'H-Lin'
                              : ditherPattern === 'stripe-v'
                                ? 'V-Lin'
                                : 'Noise'}
                  </button>
                ) : null}
                {brushMode === 'spray' ? (
                  <>
                    <button
                      type="button"
                      className={`context-pill-btn ${sprayMode === 'opacity' ? 'active' : ''}`}
                      data-testid="spray-mode"
                      title="Toggle Spray Mode: Size vs Opacity"
                      onClick={() => {
                        const next = sprayMode === 'size' ? 'opacity' : 'size'
                        setSprayMode(next)
                        notify(`Spray mode: ${next}`)
                      }}
                    >
                      {sprayMode === 'size' ? 'SprSize' : 'SprAlpha'}
                    </button>
                    <label className="context-range-wrap" title={`Spray density ${sprayIntensity}%`}>
                      <span>Sp</span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={sprayIntensity}
                        data-testid="spray-intensity"
                        aria-label="Spray intensity"
                        onChange={(e) => setSprayIntensity(Number(e.target.value))}
                      />
                    </label>
                  </>
                ) : null}
                <button
                  type="button"
                  className={`context-pill-btn ${watercolorMode ? 'active' : ''}`}
                  data-testid="brush-watercolor"
                  title="Watercolor accumulation mode (build up opacity across stroke)"
                  aria-label="Toggle watercolor brush mode"
                  onClick={() => {
                    const next = !watercolorMode
                    setWatercolorMode(next)
                    notify(next ? 'Watercolor mode ON' : 'Watercolor mode OFF')
                  }}
                >
                  WC
                </button>
                <button
                  type="button"
                  className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
                  title="Pixel-perfect 1px brush"
                  aria-label="Pixel perfect brush"
                  onClick={() =>
                    setPrefs((p) => {
                      const next = !p.pixelPerfect
                      notify(next ? 'Pixel-perfect ON' : 'Pixel-perfect OFF')
                      return { ...p, pixelPerfect: next }
                    })
                  }
                >
                  <Icon name="pixel-perfect" />
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
                  data-testid="ctx-auto-aa"
                  title="Live Auto Anti-Aliasing on stroke release"
                  onClick={() => {
                    const next = !strokeAutoAa
                    setStrokeAutoAa(next)
                    notify(next ? 'Live Auto-AA ON' : 'Live Auto-AA OFF')
                  }}
                >
                  AA
                </button>
                <label className="context-range-wrap" title={`Stroke stabilizer: ${stabilizer}%`}>
                  <span className="tabular">St{stabilizer}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={stabilizer}
                    data-testid="brush-stabilizer"
                    aria-label="Brush stabilizer"
                    onChange={(e) => setStabilizer(Number(e.target.value))}
                  />
                </label>
              </div>
            ) : null}

            {tool === 'eraser' ? (
              <div className="context-group">
                <button
                  type="button"
                  className={`context-btn ${brushMode !== 'round' ? 'active' : ''}`}
                  title="Square eraser tip"
                  aria-label="Square eraser tip"
                  onClick={() => {
                    setBrushMode('square')
                    notify('Square eraser')
                  }}
                >
                  <Icon name="rect" />
                </button>
                <button
                  type="button"
                  className={`context-btn ${brushMode === 'round' ? 'active' : ''}`}
                  title="Round eraser tip"
                  aria-label="Round eraser tip"
                  onClick={() => {
                    setBrushMode('round')
                    notify('Round eraser')
                  }}
                >
                  <Icon name="ellipse" />
                </button>
                <button
                  type="button"
                  className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
                  title="Pixel-perfect 1px eraser"
                  aria-label="Pixel perfect eraser"
                  onClick={() =>
                    setPrefs((p) => {
                      const next = !p.pixelPerfect
                      notify(next ? 'Pixel-perfect ON' : 'Pixel-perfect OFF')
                      return { ...p, pixelPerfect: next }
                    })
                  }
                >
                  <Icon name="pixel-perfect" />
                </button>
              </div>
            ) : null}

            {tool === 'move' ? (
              <div className="context-group">
                <button
                  type="button"
                  className="context-btn"
                  title="Flip horizontally"
                  aria-label="Flip horizontally"
                  onClick={() =>
                    applyCelOperation('Flip cel horizontally', (w, doc) =>
                      flipWorkingBuffer(w, width, height, 'horizontal', doc.palette, selection?.rect ?? null),
                    )
                  }
                >
                  <Icon name="flip-h" />
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title="Flip vertically"
                  aria-label="Flip vertically"
                  onClick={() =>
                    applyCelOperation('Flip cel vertically', (w, doc) =>
                      flipWorkingBuffer(w, width, height, 'vertical', doc.palette, selection?.rect ?? null),
                    )
                  }
                >
                  <Icon name="flip-v" />
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title="Rotate 90° clockwise"
                  aria-label="Rotate 90 degrees"
                  onClick={() =>
                    applyCelOperation('Rotate cel 90° CW', (w, doc) =>
                      rotateWorkingBuffer90(w, width, height, doc.palette),
                    )
                  }
                >
                  <Icon name="rotate-cw" />
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title={`RotSprite Crisp Rotate +${rotAngleDeg}°`}
                  aria-label="RotSprite rotate"
                  onClick={() =>
                    applyCelOperation(`RotSprite rotate +${rotAngleDeg}°`, (w, doc) =>
                      rotateWorkingBufferAngle(w, width, height, rotAngleDeg, doc, selection?.rect ?? null),
                    )
                  }
                >
                  <Icon name="rotate-free" />
                </button>
                <button
                  type="button"
                  className="context-pill-btn tabular"
                  title="Cycle RotSprite step angle (15° / 30° / 45° / -15°)"
                  onClick={() => {
                    const angles = [15, 30, 45, -15]
                    const next = angles[(angles.indexOf(rotAngleDeg) + 1) % angles.length] ?? 15
                    setRotAngleDeg(next)
                  }}
                >
                  {rotAngleDeg}°
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title="Clear active cel"
                  aria-label="Clear active cel"
                  onClick={() => {
                    if (selection !== null) {
                      handleClearSelection()
                    } else {
                      applyCelOperation(
                        'Clear active cel',
                        (w, doc) => {
                          clearSelectionInWorking(
                            w,
                            width,
                            { x: 0, y: 0, width, height },
                            doc.palette,
                          )
                        },
                        { clearOffCanvas: true },
                      )
                    }
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ) : null}

            {tool === 'fill' ? (
              <div className="context-group">
                <button
                  type="button"
                  className={`context-pill-btn ${bucketOptions.contiguous ? 'active' : ''}`}
                  title="Contiguous vs Global color fill"
                  aria-label="Toggle contiguous bucket"
                  onClick={() =>
                    setBucketOptions((o) => {
                      const next = !o.contiguous
                      notify(next ? 'Bucket: Contiguous' : 'Bucket: Global')
                      return { ...o, contiguous: next }
                    })
                  }
                >
                  {bucketOptions.contiguous ? 'Cont' : 'Glob'}
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${bucketOptions.fillMode !== 'solid' ? 'active' : ''}`}
                  title="Cycle Fill Mode: Solid / Linear Gradient / Radial Gradient"
                  aria-label="Cycle bucket fill mode"
                  onClick={() =>
                    setBucketOptions((o) => {
                      const next =
                        o.fillMode === 'solid'
                          ? 'linear-gradient'
                          : o.fillMode === 'linear-gradient'
                            ? 'radial-gradient'
                            : 'solid'
                      notify(`Bucket mode: ${next}`)
                      return { ...o, fillMode: next }
                    })
                  }
                >
                  {bucketOptions.fillMode === 'solid'
                    ? 'Solid'
                    : bucketOptions.fillMode === 'linear-gradient'
                      ? 'Lin'
                      : 'Rad'}
                </button>
                <button
                  type="button"
                  className={`context-pill-btn tabular ${bucketOptions.tolerance > 0 ? 'active' : ''}`}
                  title="Cycle color tolerance (0 / 16 / 32 / 48)"
                  aria-label="Cycle bucket tolerance"
                  onClick={() =>
                    setBucketOptions((o) => {
                      const steps = [0, 16, 32, 48]
                      const next = steps[(steps.indexOf(o.tolerance) + 1) % steps.length] ?? 0
                      notify(`Bucket tolerance: ${next}`)
                      return { ...o, tolerance: next }
                    })
                  }
                >
                  T{bucketOptions.tolerance}
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${bucketOptions.diagonal ? 'active' : ''}`}
                  data-testid="bucket-diagonal"
                  title="Diagonal 8-way flood connectivity"
                  aria-label="Toggle diagonal bucket connectivity"
                  onClick={() =>
                    setBucketOptions((o) => {
                      const next = !o.diagonal
                      notify(next ? 'Bucket: 8-way Diagonal' : 'Bucket: 4-way')
                      return { ...o, diagonal: next }
                    })
                  }
                >
                  {bucketOptions.diagonal ? '8-Way' : '4-Way'}
                </button>
                <button
                  type="button"
                  className={`context-pill-btn ${bucketOptions.samplingMode && bucketOptions.samplingMode !== 'current-layer' ? 'active' : ''}`}
                  data-testid="bucket-sampling-mode"
                  title="Sampling mode: Current Layer / All Layers / Specific Layer"
                  aria-label="Cycle bucket sampling mode"
                  onClick={() =>
                    setBucketOptions((o) => {
                      const order: readonly SamplingMode[] = ['current-layer', 'all-layers', 'specific-layer']
                      const curr = o.samplingMode ?? 'current-layer'
                      const next = order[(order.indexOf(curr) + 1) % order.length] ?? 'current-layer'
                      const fallbackLayerId =
                        next === 'specific-layer'
                          ? (o.samplingLayerId ?? documentModel.rootLayerIds[0] ?? snapshot.activeLayerId)
                          : o.samplingLayerId
                      notify(
                        next === 'all-layers'
                          ? 'Bucket: All Layers'
                          : next === 'specific-layer'
                            ? 'Bucket: Specific Layer'
                            : 'Bucket: Current Layer',
                      )
                      return {
                        ...o,
                        samplingMode: next,
                        ...(fallbackLayerId !== undefined ? { samplingLayerId: fallbackLayerId } : {}),
                      }
                    })
                  }
                >
                  {bucketOptions.samplingMode === 'all-layers'
                    ? 'All'
                    : bucketOptions.samplingMode === 'specific-layer'
                      ? 'Spec'
                      : 'Layer'}
                </button>
                {bucketOptions.samplingMode === 'specific-layer' ? (
                  <select
                    className="context-layer-select"
                    data-testid="bucket-sampling-layer"
                    aria-label="Specific reference layer for bucket sampling"
                    value={bucketOptions.samplingLayerId ?? snapshot.activeLayerId}
                    onChange={(e) =>
                      setBucketOptions((o) => ({ ...o, samplingLayerId: e.target.value }))
                    }
                  >
                    {Object.values(documentModel.layers).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                {bucketOptions.fillMode !== 'solid' ? (
                  <button
                    type="button"
                    className={`context-pill-btn ${bucketOptions.ditherPattern !== 'none' ? 'active' : ''}`}
                    data-testid="bucket-gradient-dither"
                    title="Cycle gradient dither: None / Bayer 4×4 / Noise / Stripe-H"
                    aria-label="Cycle gradient dither"
                    onClick={() =>
                      setBucketOptions((o) => {
                        const list: readonly ('none' | DitherPattern)[] = ['none', 'bayer-4x4', 'noise', 'stripe-h']
                        const next = list[(list.indexOf(o.ditherPattern) + 1) % list.length] ?? 'none'
                        return { ...o, ditherPattern: next }
                      })
                    }
                  >
                    {bucketOptions.ditherPattern === 'none'
                      ? 'NoDth'
                      : bucketOptions.ditherPattern === 'bayer-4x4'
                        ? 'Dth4x4'
                        : bucketOptions.ditherPattern === 'noise'
                          ? 'DthNoi'
                          : 'DthLin'}
                  </button>
                ) : null}
              </div>
            ) : null}

            {tool === 'selection' ? (
              <div className="context-group">
                {(
                  [
                    ['box', 'selection', 'Box marquee selection'],
                    ['ellipse', 'ellipse', 'Ellipse selection'],
                    ['lasso', 'lasso', 'Freehand lasso selection'],
                    ['polygon', 'polygon', 'Polygon selection'],
                    ['wand', 'wand', 'Magic wand selection'],
                  ] as const
                ).map(([typeId, icon, label]) => (
                  <button
                    key={typeId}
                    type="button"
                    className={`context-btn ${selectionType === typeId ? 'active' : ''}`}
                    title={label}
                    aria-label={label}
                    onClick={() => {
                      setSelectionType(typeId)
                      notify(label)
                    }}
                  >
                    <Icon name={icon} />
                  </button>
                ))}
                <button
                  type="button"
                  className={`context-pill-btn ${selectionMode !== 'replace' ? 'active' : ''}`}
                  title={`Selection mode: ${selectionMode} (click to cycle Replace / Add / Subtract / Intersect / Exclusive)`}
                  aria-label="Cycle selection combine mode"
                  onClick={() => {
                    const modes: readonly SelectionCombineMode[] = [
                      'replace',
                      'add',
                      'subtract',
                      'intersect',
                      'xor',
                    ]
                    const next = modes[(modes.indexOf(selectionMode) + 1) % modes.length] ?? 'replace'
                    setSelectionMode(next)
                    notify(`Selection mode: ${next}`)
                  }}
                >
                  {selectionMode === 'replace'
                    ? 'New'
                    : selectionMode === 'add'
                      ? 'Add'
                      : selectionMode === 'subtract'
                        ? 'Sub'
                        : selectionMode === 'intersect'
                          ? 'Int'
                          : 'Xor'}
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title="Select all drawn content on current layer (Ctrl+A)"
                  aria-label="Select all layer content"
                  onClick={handleSelectAllLayerContent}
                >
                  <Icon name="select-all" />
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title="Invert selection mask"
                  aria-label="Invert selection"
                  onClick={() => {
                    setSelection((curr) => invertEditorSelection(curr, width, height))
                    notify('Inverted selection')
                  }}
                >
                  <Icon name="invert" />
                </button>
              </div>
            ) : null}

            {selection !== null ? (
              <div className="context-group">
                <button
                  type="button"
                  className="context-btn"
                  title="Copy selection (Ctrl+C)"
                  aria-label="Copy selection"
                  onClick={handleCopySelection}
                >
                  <Icon name="duplicate" />
                </button>
                <button
                  type="button"
                  className="context-btn"
                  title="Clear selection (Del)"
                  aria-label="Clear selection"
                  onClick={handleClearSelection}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ) : null}

            <div className="context-group context-group-canvas">
              <button
                type="button"
                className={`context-btn ${prefs.showPixelGrid ? 'active' : ''}`}
                title="Toggle pixel grid"
                aria-label="Toggle pixel grid"
                onClick={() => setPrefs((p) => ({ ...p, showPixelGrid: !p.showPixelGrid }))}
              >
                <Icon name="grid" />
              </button>
              <button
                type="button"
                className={`context-btn ${prefs.tiledMode ? 'active' : ''}`}
                title="Toggle 3×3 tiled mode"
                aria-label="Toggle tiled mode"
                onClick={() => setPrefs((p) => ({ ...p, tiledMode: !p.tiledMode }))}
              >
                <Icon name="tiles" />
              </button>
              <button
                type="button"
                className="context-btn"
                aria-label="Fit view"
                title="Fit view"
                onClick={fitView}
              >
                <Icon name="fit-view" />
              </button>
              <button
                type="button"
                className={`context-btn ${previewOpen ? 'active' : ''}`}
                aria-label="Toggle preview"
                title="Toggle preview"
                onClick={() => setPreviewOpen((open) => !open)}
              >
                <Icon name="eye" />
              </button>
              <button
                type="button"
                className="context-btn"
                data-testid="export"
                aria-label="Export PNG"
                title="Export PNG"
                onClick={() => void handleExport()}
              >
                <Icon name="export" />
              </button>
            </div>
          </aside>
        ) : null}

        {tool === 'selection' ? (
          <SelectionOptionsBar
            selectionType={selectionType}
            selectionMode={selectionMode}
            wandOptions={wandOptions}
            marchingAntsOpacity={marchingAntsOpacity}
            polygonPointCount={polygonDraft.length}
            hasSelection={selection !== null}
            transformActive={transformSession !== null}
            onChangeType={(nextType) => {
              setSelectionType(nextType)
              notify(`Selection: ${nextType}`)
            }}
            onChangeMode={(nextMode) => {
              setSelectionMode(nextMode)
              notify(`Selection mode: ${nextMode}`)
            }}
            onChangeWandOptions={(patch) =>
              setWandOptions((curr) => ({ ...curr, ...patch }))
            }
            onChangeAntsOpacity={setMarchingAntsOpacity}
            onCommitPolygon={() => commitPolygonSelection()}
            onCancelPolygon={cancelPolygonSelection}
            onEnterTransform={enterTransformMode}
            onSelectAll={handleSelectAllLayerContent}
            onInvert={() => {
              setSelection((curr) => invertEditorSelection(curr, width, height))
              notify('Inverted selection')
            }}
            onDeselect={() => {
              setSelection(null)
              notify('Selection cleared')
            }}
          />
        ) : null}

        {/* B6 / B7 / B8: BOTTOM DOCK (Gesture Pad + Palette + Combined Timeline/Layers) */}
        <section
          className="bottom-dock"
          aria-label="Dock"
          style={
            {
              '--dock-height': `${dockHeight}px`,
              '--gesture-width': `${gestureWidth}px`,
              '--palette-width': `${paletteWidth}px`,
            } as CSSProperties
          }
        >
          <GesturePadPanel
            open={gestureOpen}
            config={gestureConfig}
            width={gestureWidth}
            onResizeWidth={setGestureWidth}
            onUpdateConfig={setGestureConfig}
            onToggleOpen={() => setGestureOpen((open) => !open)}
            onTriggerAction={runGestureAction}
          />

          <PalettePanel
            open={paletteOpen}
            colors={documentModel.palette.colors}
            activeColor={activeColor}
            shadingMode={shadingMode}
            paletteLocked={paletteLocked}
            width={paletteWidth}
            onResizeWidth={setPaletteWidth}
            onChangeShadingMode={(mode) => {
              setShadingMode(mode)
              notify(`Shading mode: ${mode}`)
            }}
            onToggleOpen={() => setPaletteOpen((open) => !open)}
            onSelectColor={(color) => {
              selectColor(color)
              setStatus(`Selected palette color ${color.toUpperCase()}`)
            }}
            onAddActiveColor={handleAddActiveToPalette}
            onRemoveColor={handleRemovePaletteColor}
            onLoadPreset={(presetColors, name) =>
              commitDocument(
                replaceDocumentPalette(documentModel, presetColors),
                `Loaded ${name} palette`,
              )
            }
            onSortPalette={handleSortPalette}
            onAppendColors={(extra, label) => {
              let doc = documentModel
              for (const hex of extra) {
                const res = resolveColorIndex(doc, hex)
                if (res !== null) doc = res.document
              }
              commitDocument(doc, label)
            }}
            onExportHex={handleExportHexPalette}
            onExportPalette={(format) => void handleExportPalette(format)}
            onImportPaletteFile={handleImportPaletteFile}
            onBatchRemoveColors={handleBatchRemoveColors}
            onDragSwatchStart={setDraggedSwatch}
            onTogglePaletteLock={() => {
              setPaletteLocked((v) => !v)
              notify(!paletteLocked ? 'Palette locked' : 'Palette unlocked')
            }}
            onReduceColors={(target) => {
              commitDocument(
                reduceDocumentPalette(documentModel, target),
                `Reduced palette to ${target} colors`,
              )
            }}
            onRemoveUnusedColors={() => {
              commitDocument(
                removeUnusedPaletteColors(documentModel),
                'Removed unused palette colors',
              )
            }}
            onClearPalette={() => {
              commitDocument(
                replaceDocumentPalette(documentModel, ['#ffffff', activeColor]),
                'Cleared palette swatches',
              )
            }}
          />

          <TimelinePanel
            open={layersOpen}
            documentModel={documentModel}
            activeLayerId={snapshot.activeLayerId}
            activeTagId={activeTagId}
            isPlaying={isPlaying}
            onionEnabled={prefs.onionSkin.enabled}
            canPasteLayers={layerClipboard.length > 0}
            canPasteFrames={frameClipboard.length > 0}
            canPasteCels={celClipboard.length > 0}
            dockHeight={dockHeight}
            onResizeHeight={(nextHeight) => {
              setDockHeightCustomized(true)
              setDockHeight(nextHeight)
            }}
            onToggleOpen={() => setLayersOpen((open) => !open)}
            onSelectLayer={(layerId) => {
              const name = documentModel.layers[layerId]?.name ?? 'Layer'
              commitDocument({ ...historyRef.current.present, activeLayerId: layerId }, `Select ${name}`)
              if (prefs.layerFlashEnabled ?? true) notify(`Active layer: ${name}`)
            }}
            onToggleLayerVisibility={toggleLayerVisibility}
            onToggleLayerLocked={toggleLayerLocked}
            onToggleLayerAlphaLock={toggleLayerAlphaLock}
            onToggleLayerLinkOnDuplicate={toggleLayerLinkOnDuplicate}
            onToggleGroupCollapsed={toggleGroupCollapsed}
            onRenameLayer={renameEditorLayer}
            onChangeLayerOpacity={changeLayerOpacity}
            onChangeLayerBlendMode={handleChangeLayerBlendMode}
            onChangeLayerColorTag={handleChangeLayerColorTag}
            onUpdateTilemapConfig={handleUpdateTilemapConfig}
            onUpdateMagicConfig={handleUpdateMagicConfig}
            onImportReference={handleImportReferenceLayer}
            onToggleClippingMask={handleToggleClippingMask}
            onToggleGroupMask={handleToggleGroupMask}
            onChangeFxOutline={handleChangeFxOutline}
            onChangeFxColorOverlay={handleChangeFxColorOverlay}
            onChangeFxPattern={handleChangeFxPattern}
            onToggleFxAntiAlias={handleToggleFxAntiAlias}
            onRasterizeLayerFx={handleRasterizeLayerFx}
            onConvertToTilemap={handleConvertToTilemap}
            onUpdateReferenceConfig={handleUpdateReferenceConfig}
            onMoveLayer={moveEditorLayer}
            onReorderLayers={reorderEditorLayers}
            onReorderFrame={handleReorderFrame}
            onAddLayer={addEditorLayer}
            onDuplicateLayers={duplicateEditorLayers}
            onMergeLayerDown={handleMergeLayerDown}
            onMergeSelectedLayers={handleMergeSelectedLayers}
            onMergeGroup={handleMergeGroup}
            onGroupLayers={handleGroupLayers}
            onUngroupLayer={handleUngroupLayer}
            onRasterizeLayer={handleRasterizeLayer}
            onCopyLayers={handleCopyLayers}
            onCutLayers={handleCutLayers}
            onPasteLayers={handlePasteLayers}
            onDeleteBaseAttempt={() => setStatus('The base layer cannot be deleted')}
            onDeleteLayers={deleteEditorLayers}
            onToggleAllVisibility={toggleAllVisibility}
            onToggleAllLocked={toggleAllLocked}
            onSelectFrame={selectEditorFrame}
            onAddFrames={addEditorFrames}
            onDuplicateFrames={duplicateEditorFrames}
            onDeleteFrames={deleteEditorFrames}
            onCopyFrames={handleCopyFrames}
            onCutFrames={handleCutFrames}
            onPasteFrames={handlePasteFrames}
            onToggleLinkActiveCel={handleToggleLinkActiveCel}
            onChangeFrameDuration={changeFramesDuration}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onStepFrame={stepEditorFrame}
            onToggleOnion={() =>
              setPrefs((p) => ({
                ...p,
                onionSkin: { ...p.onionSkin, enabled: !p.onionSkin.enabled },
              }))
            }
            onSelectTag={handleSelectTag}
            onCreateFrameTag={handleCreateFrameTag}
            onUpdateFrameTag={handleUpdateFrameTag}
            onDeleteFrameTag={handleDeleteFrameTag}
            onChangeCelOpacity={handleChangeCelOpacity}
            onChangeCelZIndex={handleChangeCelZIndex}
            onChangeCelCustomData={handleChangeCelCustomData}
            onShiftCels={handleShiftCels}
            onLinkCels={handleLinkCels}
            onUnlinkCels={handleUnlinkCels}
            onCopyCels={handleCopyCels}
            onCutCels={handleCutCels}
            onPasteCels={handlePasteCels}
            onDeleteCels={handleDeleteCels}
          />
        </section>

        {/* B4 / B5 / C3 CORNER TOGGLES */}
        <button
          type="button"
          className={`corner-toggle left bevel-panel ${symmetryOpen ? 'active' : ''}`}
          data-testid="toggle-symmetry"
          aria-label="Symmetry"
          aria-pressed={symmetryOpen}
          title="Symmetry tool"
          onClick={() => setSymmetryOpen((open) => !open)}
        >
          <Icon name="mirror" />
        </button>

        <button
          type="button"
          className={`corner-toggle right-upper bevel-panel ${previewOpen ? 'active' : ''}`}
          aria-label="Preview quick toggle"
          title="Tap: toggle preview · Hold: temporary 100% zoom centered"
          onPointerDown={() => {
            const savedZoom = zoomRef.current
            const savedPan = { ...panStateRef.current }
            const timer = window.setTimeout(() => {
              if (tempZoomRestoreRef.current !== null) {
                tempZoomRestoreRef.current.held = true
                applyImmediateZoomPan(1, { x: 0, y: 0 })
              }
            }, 220)
            tempZoomRestoreRef.current = { zoom: savedZoom, pan: savedPan, timer, held: false }
          }}
          onPointerUp={() => {
            const state = tempZoomRestoreRef.current
            if (state === null) return
            if (state.timer !== null) window.clearTimeout(state.timer)
            if (state.held) {
              applyImmediateZoomPan(state.zoom, state.pan)
            }
          }}
          onPointerCancel={() => {
            const state = tempZoomRestoreRef.current
            if (state === null) return
            if (state.timer !== null) window.clearTimeout(state.timer)
            if (state.held) {
              applyImmediateZoomPan(state.zoom, state.pan)
            }
            tempZoomRestoreRef.current = null
          }}
          onClick={() => {
            const state = tempZoomRestoreRef.current
            tempZoomRestoreRef.current = null
            if (state?.held) return
            setPreviewOpen((open) => !open)
          }}
        >
          <Icon name="preview" />
        </button>

        <button
          type="button"
          className={`corner-toggle right bevel-panel ${referenceOpen ? 'active' : ''}`}
          data-testid="toggle-reference"
          aria-label="Reference images"
          aria-pressed={referenceOpen}
          title="Reference images (also accepts dropped image files)"
          onClick={() => setReferenceOpen((open) => !open)}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) e.preventDefault()
          }}
          onDrop={(e) => {
            const files = extractDroppedImageFiles(e.dataTransfer)
            if (files.length > 0) {
              e.preventDefault()
              e.stopPropagation()
              addDroppedReferenceFiles(files)
            }
          }}
        >
          <Icon name="image" />
        </button>

        <input
          ref={referenceInputRef}
          className="hidden-input"
          type="file"
          accept="image/*"
          multiple
          aria-label="Import reference images"
          onChange={(event) => {
            addReferenceFiles(event.target.files)
            event.target.value = ''
          }}
        />

        <input
          ref={refLayerInputRef}
          className="hidden-input"
          type="file"
          accept="image/*,.gif"
          aria-label="Import reference layer image or GIF"
          onChange={(event) => {
            handleReferenceLayerFileChange(event.target.files)
            event.target.value = ''
          }}
        />

        <SymmetryPanel
          open={symmetryOpen}
          groups={symmetryGroups}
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
          previousColor={previousColor}
          recentColors={recentColors}
          paletteColors={documentModel.palette.colors}
          onChange={selectColor}
          onAlphaChange={setActiveAlpha}
          onSelectPresetPaletteMatch={selectColor}
          onClose={() => setColorPickerOpen(false)}
        />

        <GalleryOverlay
          open={galleryOpen}
          entries={galleryEntries}
          trashEntries={trashEntries}
          activeDocumentId={documentModel.id}
          onClose={() => setGalleryOpen(false)}
          onOpenProject={handleOpenSavedProject}
          onDeleteProject={(id) => {
            void moveProjectToTrashStorage(id, galleryEntries, trashEntries).then((res) => {
              setGalleryEntries(res.gallery)
              setTrashEntries(res.trash)
              notify('Moved artwork to Trash')
            })
          }}
          onDuplicateProject={(id) => {
            void duplicateProjectInStorage(id, galleryEntries).then((next) => {
              setGalleryEntries(next)
              notify('Duplicated artwork in Gallery')
            })
          }}
          onRenameProject={(id, nextTitle) => {
            void renameProjectInStorage(id, nextTitle, galleryEntries).then((next) => {
              setGalleryEntries(next)
              notify(`Renamed artwork to "${nextTitle}"`)
            })
          }}
          onRestoreTrash={(id) => {
            void restoreProjectFromTrashStorage(id, galleryEntries, trashEntries).then((res) => {
              setGalleryEntries(res.gallery)
              setTrashEntries(res.trash)
              notify('Restored artwork from Trash')
            })
          }}
          onPermanentDeleteTrash={(id) => {
            void permanentlyDeleteFromTrashStorage(id, trashEntries).then((next) => {
              setTrashEntries(next)
              notify('Permanently deleted artwork')
            })
          }}
          onEmptyTrash={() => {
            void emptyTrashStorage().then((next) => {
              setTrashEntries(next)
              notify('Emptied Trash')
            })
          }}
          onCreateNew={(t, w, h, p, cm) => createFreshDocument(t, w, h, p, cm ?? 'indexed8')}
          onOpenProjectFile={handleOpenProjectFile}
          onDropImageFile={handleDropImageAsArtwork}
        />

        <ExportModal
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
          onExportProjectJson={handleExportProjectJson}
          onImportProjectJson={handleImportProjectJson}
          onExportPx={handleExportPx}
          onExportAseprite={handleExportAseprite}
          onExportPsd={handleExportPsd}
          onExportActiveLayerPng={() => void handleExportActiveLayerPng()}
          onImportPxBytes={handleImportPxBytes}
          onImportSpriteSheet={handleImportSpriteSheet}
        />

        <AdditionalToolsModal
          open={additionalToolsOpen}
          activeTab={additionalToolsTab}
          activeColor={activeColor}
          secondaryColor={previousColor}
          paletteColors={documentModel.palette.colors}
          docWidth={width}
          docHeight={height}
          histogramBins={histogramBins}
          levelsChannel={levelsChannel}
          postProcessing={postProcessing}
          animationSpeedMultiplier={animationSpeedMultiplier}
          hasSelection={selection !== null}
          onSelectTab={setAdditionalToolsTab}
          onChangeLevelsChannel={setLevelsChannel}
          onApplyColorReplace={(opts) => {
            if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
              notify('Layer is locked')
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
            if (res.changed) commitDocument(res.document, 'Color Replace')
            else notify('No matching pixels found')
          }}
          onApplyColorAdjustment={(params, allFrames) => {
            if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
              notify('Layer is locked')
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
            if (res.changed) commitDocument(res.document, 'Color Adjustment')
            else notify('No pixels adjusted')
          }}
          onApplyLevels={(params, allFrames) => {
            if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
              notify('Layer is locked')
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
            if (res.changed) commitDocument(res.document, 'Levels Adjustment')
            else notify('No pixels adjusted')
          }}
          onApplyOutline={(cfg, allFrames) => {
            if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
              notify('Layer is locked')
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
            if (res.changed) commitDocument(res.document, `Outline (${cfg.corners}, ${cfg.alignment})`)
            else notify('No pixels outlined')
          }}
          onApplyText={(params) => {
            const current = historyRef.current.present
            if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
              notify('Layer is locked')
              return
            }
            const cel = findActiveCel(current)
            if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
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
                `Rasterized text "${params.text.slice(0, 16)}"`,
              )
              setAdditionalToolsOpen(false)
            } else {
              notify('Text produced no visible pixels')
            }
          }}
          onApplyAutoAa={(corners, intensity, allFrames) => {
            if (isLayerEffectivelyLocked(documentModel, snapshot.activeLayerId)) {
              notify('Layer is locked')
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
            if (res.changed) commitDocument(res.document, 'Auto Anti-Aliasing')
            else notify('No jagged corners detected')
          }}
          onApplyColorRemap={(colors, targetCount) => {
            const target = targetCount > 0 ? reduceDocumentPalette(documentModel, targetCount) : documentModel
            commitDocument(remapDocumentToPalette(target, colors), 'Remapped artwork palette')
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
          onUpdatePostProcessing={(next) => setPostProcessing([...next])}
          onChangeAnimationSpeed={setAnimationSpeedMultiplier}
          onBakeAnimationSpeed={(mult) => {
            const nextFrames = documentModel.frames.map((f) => ({
              ...f,
              durationMs: Math.max(20, Math.min(5000, Math.round(f.durationMs / Math.max(0.2, mult)))),
            }))
            commitDocument(
              { ...documentModel, frames: nextFrames },
              `Baked ${mult}× animation speed`,
            )
            setAnimationSpeedMultiplier(1)
          }}
          onClose={() => setAdditionalToolsOpen(false)}
        />

        <CanvasResizeDialog
          open={resizeDialogOpen}
          currentWidth={width}
          currentHeight={height}
          onApply={(opts) => {
            const nextDoc = resizeDocument(documentModel, opts)
            commitDocument(nextDoc, `Resized canvas to ${opts.width}×${opts.height}`)
            setSelection(null)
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
          perspectiveGuides={perspectiveGuides}
          onToggleSnapToGuides={setSnapToGuides}
          onAddGuide={(orientation, position) => {
            commitDocument(addGuide(documentModel, orientation, position), `Added ${orientation} guide at ${position}`)
          }}
          onRemoveGuide={(id) => {
            commitDocument(removeGuide(documentModel, id), 'Removed guide line')
          }}
          onUpdateCustomGrid={setCustomGrid}
          onUpdateIsometricGrid={setIsometricGrid}
          onUpdatePerspectiveGuides={setPerspectiveGuides}
          onClose={() => setGuidesDialogOpen(false)}
        />

        <ToolPresetsPopover
          open={presetsDialogOpen}
          presets={toolPresets}
          customBrushes={customBrushes}
          activeCustomBrushId={activeCustomBrushId}
          customObjects={customObjects}
          activeCustomObjectId={activeCustomObjectId}
          canCaptureBrush={selection !== null}
          onSaveCurrentPreset={(name) => {
            const preset: ToolPreset = {
              id: `preset-${Date.now()}`,
              name,
              brushSize,
              opacity: brushOpacity,
              brushMode,
              pixelPerfect: prefs.pixelPerfect,
              stabilizer,
              shapeMode,
            }
            setToolPresets((prev) => [preset, ...prev])
            notify(`Saved preset "${name}"`)
          }}
          onApplyPreset={(p) => {
            setBrushSize(p.brushSize)
            setBrushOpacity(Math.max(0, Math.min(100, Math.round(p.opacity))))
            setBrushMode(p.brushMode)
            setActiveCustomObjectId(null)
            setPrefs((curr) => ({ ...curr, pixelPerfect: p.pixelPerfect }))
            setStabilizer(p.stabilizer)
            setShapeMode(p.shapeMode)
            notify(`Loaded preset "${p.name}"`)
          }}
          onDeletePreset={(id) => setToolPresets((prev) => prev.filter((p) => p.id !== id))}
          onCaptureCustomBrush={(name, opts) => {
            const current = historyRef.current.present
            const cel = findActiveCel(current)
            if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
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
              notify('No drawn pixels to capture')
              return
            }
            setCustomBrushes((prev) => [captured, ...prev])
            setActiveCustomBrushId(captured.id)
            setActiveCustomObjectId(null)
            setBrushMode('custom')
            selectTool('brush')
            notify(`Captured "${captured.name}" (${captured.width}×${captured.height})`)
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
                notify('No custom brushes found in .pxbr file')
                return
              }
              setCustomBrushes((prev) => [...imported, ...prev])
              notify(`Imported ${imported.length} custom brush${imported.length > 1 ? 'es' : ''}`)
            } catch {
              notify('Invalid .pxbr custom brush file')
            }
          }}
          onExportPxbr={() => {
            const bytes = encodePxbrBytes(customBrushes)
            const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
              type: 'application/octet-stream',
            })
            downloadBlob(blob, exportFilename(`${documentModel.meta.title}-brushes`, 'pxbr'))
            notify(`Exported ${customBrushes.length} brushes (.pxbr)`)
          }}
          onCaptureCustomObject={(name, collection) => {
            const current = historyRef.current.present
            const cel = findActiveCel(current)
            if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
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
              notify('No drawn pixels to capture')
              return
            }
            setCustomObjects((prev) => [captured, ...prev])
            setActiveCustomObjectId(captured.id)
            setActiveCustomBrushId(null)
            selectTool('brush')
            notify(`Captured object "${captured.name}" (${captured.width}×${captured.height})`)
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
                collection: o.collection || 'Default',
                width: o.width,
                height: o.height,
                pixels: o.pixels,
              }))
              if (imported.length === 0) {
                notify('No custom objects found in .pxpc file')
                return
              }
              setCustomObjects((prev) => [...imported, ...prev])
              notify(`Imported ${imported.length} custom object${imported.length > 1 ? 's' : ''}`)
            } catch {
              notify('Invalid .pxpc custom object file')
            }
          }}
          onExportPxpc={() => {
            const bytes = encodePxpcBytes(customObjects)
            const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
              type: 'application/octet-stream',
            })
            downloadBlob(blob, exportFilename(`${documentModel.meta.title}-objects`, 'pxpc'))
            notify(`Exported ${customObjects.length} objects (.pxpc)`)
          }}
          onClose={() => setPresetsDialogOpen(false)}
        />

        <TilesetPanel
          open={tilesetOpen && activeLayer?.kind === 'tilemap'}
          tiles={tilesetTiles}
          activeTile={activeTile}
          selectedTileIds={selectedTileIds}
          placementMode={tilePlacementMode}
          tileToolMode={tileToolMode}
          autoNewTiles={autoNewTiles}
          config={
            activeLayer?.tilemapConfig ?? {
              tileWidth: 8,
              tileHeight: 8,
              wrapEdges: true,
              syncMatchingTiles: false,
            }
          }
          document={documentModel}
          onSelectTileTool={setTileToolMode}
          onSelectTile={(tile) => {
            setActiveTile(tile)
            setTileToolMode('tile-brush')
          }}
          onSelectTiles={(ids) => setSelectedTileIds([...ids])}
          onChangePlacementMode={setTilePlacementMode}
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
            commitDocument({ ...historyRef.current.present, document: reordered }, 'Reorder tileset tile')
          }}
          onToggleAutoNewTiles={setAutoNewTiles}
          onUpdateConfig={(cfg) => {
            if (activeLayer !== undefined) handleUpdateTilemapConfig(activeLayer.id, cfg)
          }}
          onAddEmptyTile={() => {
            if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
            const ensured = ensureTilesetForTilemapLayer(documentModel, activeLayer.id)
            const nextTileId = ensured.tileset.tiles.reduce((m, t) => Math.max(m, t.id), -1) + 1
            const updatedTileset = {
              ...ensured.tileset,
              tiles: [...ensured.tileset.tiles, { id: nextTileId, pixels: '' }],
            }
            const nextDoc = setDocumentTileset(ensured.document, updatedTileset)
            commitDocument({ ...historyRef.current.present, document: nextDoc }, 'Add empty tileset tile')
            const extracted = tilesetTileToExtractedTile(
              updatedTileset.tiles[updatedTileset.tiles.length - 1]!,
              updatedTileset.tiles.length - 1,
              nextDoc,
              updatedTileset.tileWidth,
              updatedTileset.tileHeight,
            )
            setActiveTile(extracted)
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
                const nextTileset = {
                  ...ensured.tileset,
                  tiles: [...ensured.tileset.tiles, { ...srcTile, id: nextTileId }],
                }
                const nextDoc = setDocumentTileset(ensured.document, nextTileset)
                commitDocument({ ...historyRef.current.present, document: nextDoc }, 'Duplicate tileset tile')
                setActiveTile(
                  tilesetTileToExtractedTile(
                    nextTileset.tiles[nextTileset.tiles.length - 1]!,
                    nextTileset.tiles.length - 1,
                    nextDoc,
                    nextTileset.tileWidth,
                    nextTileset.tileHeight,
                  ),
                )
                return
              }
            }
            setActiveTile({
              ...activeTile,
              id: `dup-${Date.now()}`,
              indices: new Uint8Array(activeTile.indices),
            })
          }}
          onRemoveEmptyTiles={() => {
            if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
            const res = cleanEmptyTilesInDocument(documentModel, activeLayer.id)
            commitDocument({ ...historyRef.current.present, document: res.document }, `Cleaned ${res.removedCount} empty tile(s)`)
          }}
          onRemoveDuplicateTiles={() => {
            if (activeLayer === undefined || activeLayer.kind !== 'tilemap') return
            const res = dedupeTilesetInDocument(documentModel, activeLayer.id)
            commitDocument(
              { ...historyRef.current.present, document: res.document },
              res.removedCount > 0
                ? `Deduplicated ${res.removedCount} tile(s) (${res.uniqueCount} unique)`
                : `Tileset has ${res.uniqueCount} unique tile(s)`,
            )
          }}
          onExportTileset={() => {
            void exportTilesetPngBlob(tilesetTiles, documentModel).then((blob) => {
              downloadBlob(blob, pngFilename(documentModel.meta.title, '-tileset'))
              notify(`Exported ${tilesetTiles.length}-tile tileset PNG`)
            })
          }}
          onClose={() => setTilesetOpen(false)}
        />

        <HandyJoystick
          open={handyJoystickOpen}
          onStep={(dx, dy) => {
            const mv = moveSessionRef.current
            if (mv !== null) return
            const current = historyRef.current.present
            if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
              notify('Layer is locked')
              return
            }
            const cel = findActiveCel(current)
            if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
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
                `Nudge (${dx}, ${dy})`,
              )
            } else {
              commitDocument(
                moveCelBy(current.document, cel.id, dx, dy),
                `Nudge (${dx}, ${dy})`,
              )
            }
          }}
          onTriggerAction={(act: JoystickQuickAction) => {
            if (act === 'undo') handleUndo()
            else if (act === 'redo') handleRedo()
            else if (act === 'eyedropper') selectTool('eyedropper')
            else if (act === 'eraser') selectTool('eraser')
            else if (act === 'fit-view') fitView()
            else if (act === 'flip-h') {
              applyCelOperation('Flip cel horizontally', (w, doc) =>
                flipWorkingBuffer(w, width, height, 'horizontal', doc.palette, selection?.rect ?? null),
              )
            }
          }}
          onClose={() => setHandyJoystickOpen(false)}
        />
      </div>

      {/* BOTTOM STATUS & QUICK ZOOM BAR */}
      <footer className="statusbar">
        <span data-testid="status-size" className="tabular">
          CANVAS {width} × {height}
        </span>
        <span data-testid="status-pointer" className="tabular">
          POINTER {pointerLabel}
        </span>
        <button
          type="button"
          className="zoom-pill-btn tabular"
          onClick={() => setZoomMenuOpen((v) => !v)}
          title="Quick zoom presets"
        >
          <span data-testid="zoom-value">{Math.round(zoom * 100)}%</span>
        </button>
        <span data-testid="status-zoom" className="tabular">
          ZOOM {Math.round(zoom * 100)}%
        </span>
        {canvasRotation !== 0 ? (
          <button
            type="button"
            className="zoom-pill-btn tabular"
            data-testid="reset-rotation"
            title="Reset canvas rotation"
            onClick={() => {
              canvasRotationRef.current = 0
              setCanvasRotation(0)
              applySurfaceTransform(panStateRef.current, zoomRef.current, 0)
            }}
          >
            {Math.round(canvasRotation)}° ×
          </button>
        ) : null}
        <span data-testid="status-tool">TOOL {tool.toUpperCase()}</span>
        <span className="status-message" data-testid="status-message">
          {status}
        </span>
        <span className="status-quiet">Active: {activeLayer?.name ?? 'none'}</span>
      </footer>

      {zoomMenuOpen ? (
        <div className="zoom-popover bevel-panel" onPointerDown={(e) => e.stopPropagation()}>
          {[0.5, 1, 2, 4, 8, 12, 16].map((z) => (
            <button
              key={z}
              type="button"
              className={Math.abs(zoom - z) < 0.005 ? 'active' : ''}
              onClick={() => {
                applyImmediateZoomPan(z, { x: 0, y: 0 })
                setZoomMenuOpen(false)
              }}
            >
              {z * 100}%
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              fitView()
              setZoomMenuOpen(false)
            }}
          >
            Fit
          </button>
        </div>
      ) : null}
      {storageQuotaError !== null ? (
        <div
          className="storage-quota-banner bevel-panel"
          role="alert"
          data-testid="storage-quota-banner"
        >
          <span>{storageQuotaError}</span>
          <div className="head-actions">
            <button
              type="button"
              className="button button-accent"
              onClick={handleSaveProjectCopy}
            >
              Save Local Copy
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setStorageQuotaError(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {recoveryCandidate !== null ? (
        <div className="modal-backdrop" role="dialog" aria-label="Crash Recovery" data-testid="recovery-modal">
          <div className="recovery-modal-card bevel-panel">
            <h3>Recover Unsaved Artwork?</h3>
            <p>
              Unsaved changes for <strong>{recoveryCandidate.title}</strong> were found from{' '}
              {new Date(recoveryCandidate.updatedAt).toLocaleString()}.
            </p>
            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button button-accent"
                data-testid="recovery-restore"
                onClick={handleRestoreRecovery}
              >
                Restore Work
              </button>
              <button
                type="button"
                className="button"
                data-testid="recovery-discard"
                onClick={handleDiscardRecovery}
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {syncConflict !== null ? (
        <div className="modal-backdrop" role="dialog" aria-label="Local File Sync Conflict" data-testid="sync-conflict-modal">
          <div className="recovery-modal-card bevel-panel">
            <h3>File Changed on Disk</h3>
            <p>
              <strong>{syncConflict.filename}</strong> was modified externally since your last sync.
              Choose which version to keep.
            </p>
            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button button-accent"
                data-testid="sync-keep-local"
                onClick={() => void handleResolveSyncConflict('keep-local')}
              >
                Overwrite Disk (Keep Local)
              </button>
              <button
                type="button"
                className="button"
                data-testid="sync-use-disk"
                onClick={() => void handleResolveSyncConflict('use-disk')}
              >
                Load Disk Version
              </button>
              <button
                type="button"
                className="button"
                onClick={() => setSyncConflict(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
