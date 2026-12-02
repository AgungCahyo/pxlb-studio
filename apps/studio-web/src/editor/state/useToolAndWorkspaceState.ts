import { useCallback, useEffect, useRef, useState } from 'react'
import { getAllFrameTags, type Id, type PixelColorMode, type ProjectDocument } from '@pxlb/document'
import {
  DEFAULT_PREFS,
  normalizeWorkspacePrefs,
  TOOL_LABELS,
  type LineCurveSession,
  type LinePolylineSession,
  type StrokeSession,
  type TransformSession,
} from '../config/workspaceDefaults'
import {
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  DEFAULT_TIMELINE_HEIGHT,
  DEFAULT_TIMELINE_WIDTH,
} from '../config/bottomDockLayout'
import { translateActive } from '../locale'
import type {
  BrushMode,
  BucketOptions,
  DitherPattern,
  EditorSelection,
  Point,
  ShadingMode,
  SelectionCombineMode,
  SelectionShapeType,
  ShapeMode,
  ToolId,
} from '../model'
import {
  loadCustomIcons,
  saveCustomIcons,
  type CustomIconMap,
} from '../iconPacks'
import {
  loadCustomUiFont,
  saveCustomUiFont,
  syncCustomUiFontFace,
  type CustomUiFont,
} from '../customFont'
import {
  loadCustomBrushes,
  loadCustomObjects,
  loadToolPresets,
  loadWorkspacePrefs,
  saveCustomBrushes,
  saveCustomObjects,
  saveToolPresets,
  saveWorkspacePrefs,
} from '../persistence'
import type { CustomGridOptions, IsometricGridOptions, PerspectiveGuideOptions } from '../render'
import type { WorkspacePreferences } from '../components/SettingsModal'
import type { WandOptions } from '../components/SelectionOptionsBar'
import type { GestureConfig } from '../components/FloatingPanels'
import type { AdditionalToolTab } from '../components/AdditionalToolsModal'
import type { ToolPreset } from '../components/CanvasToolsDialogs'
import type { TileToolMode } from '../components/TilesetPanel'
import type {
  CustomBrushStamp,
  CustomObjectStamp,
  LevelsChannel,
  LiquifyMode,
  PerspectiveCorners,
  PostProcessEffect,
} from '../pixquareTools'
import type { ExtractedTile, TilePlacementMode } from '../tileset'
import { fitZoom } from '../utils/geometry'
import { useImmediateRefState, useSyncedState } from './useSyncedState'

export function computeUpdatedRecentColors(
  prev: readonly string[],
  nextHex: string,
  limit = 12,
): string[] {
  const normalized = nextHex.toLowerCase()
  return [normalized, ...prev.filter((c) => c.toLowerCase() !== normalized)].slice(0, limit)
}

export function useToolAndWorkspaceState() {
  const [tool, setTool, toolRef] = useSyncedState<ToolId>('brush')
  const [previousTool, setPreviousTool] = useState<ToolId>('brush')
  const [shapeMode, setShapeMode, shapeModeRef] = useSyncedState<ShapeMode>('rect-outline')
  const [brushMode, setBrushMode, brushModeRef] = useSyncedState<BrushMode>('square')
  const [ditherPattern, setDitherPattern, ditherPatternRef] =
    useSyncedState<DitherPattern>('bayer-4x4')
  const [shadingMode, setShadingMode, shadingModeRef] = useSyncedState<ShadingMode>('off')
  const [selectionType, setSelectionType, selectionTypeRef] =
    useSyncedState<SelectionShapeType>('box')
  const [selectionMode, setSelectionMode, selectionModeRef] =
    useSyncedState<SelectionCombineMode>('replace')
  const [bucketOptions, setBucketOptions, bucketOptionsRef] = useSyncedState<BucketOptions>({
    contiguous: true,
    tolerance: 0,
    fillMode: 'solid',
    ditherPattern: 'none',
    samplingMode: 'current-layer',
  })
  const [wandOptions, setWandOptions, wandOptionsRef] = useSyncedState<WandOptions>({
    contiguous: true,
    tolerance: 0,
    samplingMode: 'current-layer',
  })
  const [marchingAntsOpacity, setMarchingAntsOpacity] = useState(100)
  const [polygonDraft, setPolygonDraft] = useState<Point[]>([])
  const [polygonHover, setPolygonHover] = useState<Point | null>(null)
  const [brushSize, setBrushSize, brushSizeRef] = useSyncedState(1)
  const [brushOpacity, setBrushOpacity, brushOpacityRef] = useSyncedState(100)
  const [activeColor, setActiveColor, activeColorRef] = useSyncedState('#000000')
  const [activeAlpha, setActiveAlpha, activeAlphaRef] = useSyncedState(255)
  const [watercolorMode, setWatercolorMode, watercolorModeRef] = useSyncedState(false)
  const [sprayMode, setSprayMode, sprayModeRef] = useSyncedState<'size' | 'opacity'>('size')
  const [sprayIntensity, setSprayIntensity, sprayIntensityRef] = useSyncedState(65)
  const [previousColor, setPreviousColor] = useState('#ffffff')
  const [recentColors, setRecentColors] = useState<string[]>([
    '#000000',
    '#e5484d',
    '#3e63dd',
  ])

  const [zoom, setZoom, zoomRef] = useImmediateRefState(() => fitZoom(32))
  const [renderedZoom, setRenderedZoom, renderedZoomRef] = useImmediateRefState(() => zoom)
  const [pan, setPan, panStateRef] = useImmediateRefState<Point>({ x: 0, y: 0 })
  const [canvasRotation, setCanvasRotation, canvasRotationRef] = useImmediateRefState(0)
  const [pointer, setPointer] = useState<Point | null>(null)
  const [status, setStatus] = useState(() => translateActive('msg.ready'))
  const [toast, setToast] = useState<string | null>(null)

  const [prefs, setPrefs, prefsRef] = useSyncedState<WorkspacePreferences>(() =>
    normalizeWorkspacePrefs(loadWorkspacePrefs(DEFAULT_PREFS)),
  )
  const [customIcons, setCustomIcons] = useState<CustomIconMap>(() => loadCustomIcons())
  const [customUiFont, setCustomUiFont] = useState<CustomUiFont | null>(() => loadCustomUiFont())

  const [newDocumentOpen, setNewDocumentOpen] = useState(false)
  const [draft, setDraft] = useState<{
    title: string
    width: string
    height: string
    colorMode: PixelColorMode
  }>({
    title: 'Untitled',
    width: '32',
    height: '32',
    colorMode: 'indexed8',
  })
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [colorPickerOpen, setColorPickerOpen] = useState(false)
  const [moreToolsOpen, setMoreToolsOpen] = useState(false)
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false)
  const [noUiMode, setNoUiMode] = useState(false)
  const [bookmarkPopover, setBookmarkPopover] = useState<'size' | 'opacity' | null>(null)
  const [sizeBoardOpen, setSizeBoardOpen] = useState(false)
  const [squeezeMenuOpen, setSqueezeMenuOpen] = useState(false)
  const [dockHeight, setDockHeight] = useState(
    () => prefs.timelineDockHeight ?? DEFAULT_TIMELINE_HEIGHT,
  )
  const [dockHeightCustomized, setDockHeightCustomized] = useState(
    () => prefs.timelineDockHeightCustomized ?? false,
  )
  const [sideDockWidth, setSideDockWidth] = useState(296)
  const [gestureWidth, setGestureWidth] = useState(
    () => prefs.gestureDockWidth ?? DEFAULT_GESTURE_WIDTH,
  )
  const [paletteWidth, setPaletteWidth] = useState(
    () => prefs.paletteDockWidth ?? DEFAULT_PALETTE_WIDTH,
  )
  const [timelineWidth, setTimelineWidth] = useState(
    () => prefs.timelineDockWidth ?? DEFAULT_TIMELINE_WIDTH,
  )
  const [gestureHeight, setGestureHeight] = useState<number | null>(
    () => prefs.gestureDockHeight ?? null,
  )
  const [paletteHeight, setPaletteHeight] = useState<number | null>(
    () => prefs.paletteDockHeight ?? null,
  )
  const [canvasDropActive, setCanvasDropActive] = useState(false)

  const [layersOpen, setLayersOpen] = useState(true)
  const [gestureOpen, setGestureOpen] = useState(true)
  const [paletteOpen, setPaletteOpen] = useState(true)
  const [previewOpen, setPreviewOpen] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(max-width: 620px)').matches,
  )
  const [symmetryOpen, setSymmetryOpen, symmetryOpenRef] = useSyncedState(false)
  const [referenceOpen, setReferenceOpen] = useState(false)
  const [contextOpen, setContextOpen] = useState(true)
  const [resetTick, setResetTick] = useState(0)

  const [openAdditionalTools, setOpenAdditionalTools] = useState<AdditionalToolTab[]>([])
  const additionalToolsOpen = openAdditionalTools.length > 0
  const additionalToolsTab: AdditionalToolTab =
    openAdditionalTools[openAdditionalTools.length - 1] ?? 'color-adjustment'

  const openAdditionalTool = (tab: AdditionalToolTab): void => {
    setOpenAdditionalTools((current) => {
      const next = current.filter((item) => item !== tab)
      next.push(tab)
      return next
    })
  }

  const closeAdditionalTool = (tab: AdditionalToolTab): void => {
    setOpenAdditionalTools((current) => current.filter((item) => item !== tab))
  }

  const closeAllAdditionalTools = (): void => {
    setOpenAdditionalTools([])
  }
  const [resizeDialogOpen, setResizeDialogOpen] = useState(false)
  const [guidesDialogOpen, setGuidesDialogOpen] = useState(false)
  const [presetsDialogOpen, setPresetsDialogOpen] = useState(false)
  const [tilesetOpen, setTilesetOpen] = useState(false)
  const [handyJoystickOpen, setHandyJoystickOpen] = useState(false)

  const [postProcessing, setPostProcessing, postProcessingRef] =
    useSyncedState<PostProcessEffect[]>([])
  const [animationSpeedMultiplier, setAnimationSpeedMultiplier] = useState(1)
  const [levelsChannel, setLevelsChannel] = useState<LevelsChannel>('rgb')

  const [customGrid, setCustomGrid, customGridRef] = useSyncedState<CustomGridOptions>({
    enabled: false,
    width: 8,
    height: 8,
    offsetX: 0,
    offsetY: 0,
    color: '#38bdf8',
  })
  const [isometricGrid, setIsometricGrid, isometricGridRef] =
    useSyncedState<IsometricGridOptions>({
      enabled: false,
      size: 16,
      color: '#a855f7',
    })
  const [perspectiveGuides, setPerspectiveGuides, perspectiveGuidesRef] =
    useSyncedState<PerspectiveGuideOptions>({
      enabled: false,
      lineCount: 12,
      color: '#f59e0b',
      points: [{ id: 'vp-1', x: 16, y: 16 }],
    })
  const [snapToGuides, setSnapToGuides, snapToGuidesRef] = useSyncedState(true)

  const [stabilizer, setStabilizer, stabilizerRef] = useSyncedState(0)
  const [perfectAngle, setPerfectAngle, perfectAngleRef] = useSyncedState(false)
  const [lineCurveMode, setLineCurveMode, lineCurveModeRef] = useSyncedState(false)
  const [polygonSides, setPolygonSides, polygonSidesRef] = useSyncedState(5)
  const [polygonCornerRadius, setPolygonCornerRadius, polygonCornerRadiusRef] = useSyncedState(0)
  const [shapePerfectRatio, setShapePerfectRatio, shapePerfectRatioRef] = useSyncedState(false)
  const [shapeCenterOrigin, setShapeCenterOrigin, shapeCenterOriginRef] = useSyncedState(false)
  const [shapeDragActive, setShapeDragActive] = useState(false)
  const [shapeModifier, setShapeModifier, shapeModifierRef] = useSyncedState<
    'none' | 'move' | 'rotate'
  >('none')
  const [liquifyMode, setLiquifyMode, liquifyModeRef] = useSyncedState<LiquifyMode>('push')
  const [, , liquifyIntensityRef] = useSyncedState(65)
  const [rotAngleDeg, setRotAngleDeg] = useState(15)

  const [toolPresets, setToolPresets] = useState<ToolPreset[]>(() =>
    loadToolPresets<ToolPreset>(),
  )
  const [customBrushes, setCustomBrushes, customBrushesRef] = useSyncedState<CustomBrushStamp[]>(
    () => loadCustomBrushes<CustomBrushStamp>(),
  )
  const [activeCustomBrushId, setActiveCustomBrushId, activeCustomBrushIdRef] =
    useSyncedState<string | null>(null)
  const [customObjects, setCustomObjects, customObjectsRef] = useSyncedState<CustomObjectStamp[]>(
    () => loadCustomObjects<CustomObjectStamp>(),
  )
  const [activeCustomObjectId, setActiveCustomObjectId, activeCustomObjectIdRef] =
    useSyncedState<string | null>(null)
  const [strokeAutoAa, setStrokeAutoAa, strokeAutoAaRef] = useSyncedState(false)
  const [paletteLocked, setPaletteLocked, paletteLockedRef] = useSyncedState(false)
  const [tileToolMode, setTileToolMode, tileToolModeRef] = useSyncedState<TileToolMode>('pixel')
  const [autoNewTiles, setAutoNewTiles] = useState(true)
  const [activeTile, setActiveTile, activeTileRef] = useSyncedState<ExtractedTile | null>(null)
  const [selectedTileIds, setSelectedTileIds, selectedTileIdsRef] = useSyncedState<string[]>([])
  const [tilePlacementMode, setTilePlacementMode, tilePlacementModeRef] =
    useSyncedState<TilePlacementMode>('single')
  const [lineCurveSession, setLineCurveSession, lineCurveSessionRef] =
    useSyncedState<LineCurveSession | null>(null)
  const [linePolylineSession, setLinePolylineSession, linePolylineSessionRef] =
    useSyncedState<LinePolylineSession | null>(null)
  const [transformSession, setTransformSession, transformSessionRef] =
    useSyncedState<TransformSession | null>(null)

  const [selection, setSelection, selectionRef] = useSyncedState<EditorSelection | null>(null)
  const [activeTagId, setActiveTagId, activeTagIdRef] = useSyncedState<Id | null>(null)
  const [draggedSwatch, setDraggedSwatch] = useState<string | null>(null)
  const [bucketDragLine, setBucketDragLine] = useState<{ start: Point; end: Point } | null>(null)
  const [gestureConfig, setGestureConfig] = useState<GestureConfig>({
    left: 'undo',
    right: 'redo',
    up: 'eyedropper',
    down: 'brush',
  })

  // Shared DOM & cross-module session refs
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const surfaceRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const strokeRef = useRef<StrokeSession | null>(null)
  const polygonDraftRef = useRef<Point[]>([])
  const polygonDraggingVertexRef = useRef(false)
  const tempZoomRestoreRef = useRef<{
    zoom: number
    pan: Point
    timer: number | null
    held: boolean
  } | null>(null)
  const sliderQuickRef = useRef<{
    prevTool: ToolId
    quickTool: ToolId
    timer: number | null
    held: boolean
  } | null>(null)
  const spaceRef = useRef(false)
  const referenceInputRef = useRef<HTMLInputElement | null>(null)
  const refLayerInputRef = useRef<HTMLInputElement | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const shiftKeyRef = useRef(false)
  const curveHandleDragRef = useRef<'c1' | 'c2' | null>(null)
  const transformDragRef = useRef<{
    kind:
      | 'move'
      | 'rotate'
      | 'nw'
      | 'n'
      | 'ne'
      | 'e'
      | 'se'
      | 's'
      | 'sw'
      | 'w'
      | 'tl'
      | 'tr'
      | 'br'
      | 'bl'
    startDoc: Point
    startDx: number
    startDy: number
    startScaleX: number
    startScaleY: number
    startRot: number
    startCorners: PerspectiveCorners
  } | null>(null)

  useEffect(() => {
    saveToolPresets(toolPresets)
  }, [toolPresets])
  useEffect(() => {
    saveCustomBrushes(customBrushes)
  }, [customBrushes])
  useEffect(() => {
    saveCustomObjects(customObjects)
  }, [customObjects])
  useEffect(() => {
    saveWorkspacePrefs(prefs)
  }, [prefs])
  useEffect(() => {
    saveCustomIcons(customIcons)
  }, [customIcons])
  useEffect(() => {
    saveCustomUiFont(customUiFont)
  }, [customUiFont])
  useEffect(() => {
    void syncCustomUiFontFace(customUiFont, prefs.uiFontMode).catch(() => {
      // Ignore font load errors on corrupted stored fonts
    })
  }, [customUiFont, prefs.uiFontMode])
  useEffect(() => {
    setGestureWidth(prefs.gestureDockWidth ?? DEFAULT_GESTURE_WIDTH)
    setPaletteWidth(prefs.paletteDockWidth ?? DEFAULT_PALETTE_WIDTH)
    setTimelineWidth(prefs.timelineDockWidth ?? DEFAULT_TIMELINE_WIDTH)
    setGestureHeight(prefs.gestureDockHeight ?? null)
    setPaletteHeight(prefs.paletteDockHeight ?? null)
    setDockHeight(prefs.timelineDockHeight ?? DEFAULT_TIMELINE_HEIGHT)
    setDockHeightCustomized(prefs.timelineDockHeightCustomized ?? false)
  }, [
    prefs.gestureDockWidth,
    prefs.paletteDockWidth,
    prefs.timelineDockWidth,
    prefs.gestureDockHeight,
    prefs.paletteDockHeight,
    prefs.timelineDockHeight,
    prefs.timelineDockHeightCustomized,
  ])

  const notify = useCallback((message: string) => {
    setStatus(message)
    if (!prefsRef.current.showToasts) return
    setToast(message)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200)
  }, [prefsRef])

  const selectColor = useCallback((nextHex: string) => {
    const normalized = nextHex.toLowerCase()
    setActiveColor((prev) => {
      if (prev.toLowerCase() !== normalized) {
        setPreviousColor(prev)
      }
      return normalized
    })
    setRecentColors((prev) => computeUpdatedRecentColors(prev, normalized))
  }, [setActiveColor])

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
    [notify, setTool],
  )

  const syncActiveTagWithDocument = useCallback(
    (documentModel: ProjectDocument) => {
      if (activeTagId !== null) {
        const exists = getAllFrameTags(documentModel).some((t) => t.id === activeTagId)
        if (!exists) setActiveTagId(null)
      }
    },
    [activeTagId, setActiveTagId],
  )

  return {
    // Tool & brush/fill/selection state
    tool,
    setTool,
    toolRef,
    previousTool,
    shapeMode,
    setShapeMode,
    shapeModeRef,
    brushMode,
    setBrushMode,
    brushModeRef,
    ditherPattern,
    setDitherPattern,
    ditherPatternRef,
    shadingMode,
    setShadingMode,
    shadingModeRef,
    selectionType,
    setSelectionType,
    selectionTypeRef,
    selectionMode,
    setSelectionMode,
    selectionModeRef,
    bucketOptions,
    setBucketOptions,
    bucketOptionsRef,
    wandOptions,
    setWandOptions,
    wandOptionsRef,
    marchingAntsOpacity,
    setMarchingAntsOpacity,
    polygonDraft,
    setPolygonDraft,
    polygonHover,
    setPolygonHover,
    brushSize,
    setBrushSize,
    brushSizeRef,
    brushOpacity,
    setBrushOpacity,
    brushOpacityRef,
    activeColor,
    activeColorRef,
    activeAlpha,
    setActiveAlpha,
    activeAlphaRef,
    watercolorMode,
    setWatercolorMode,
    watercolorModeRef,
    sprayMode,
    setSprayMode,
    sprayModeRef,
    sprayIntensity,
    setSprayIntensity,
    sprayIntensityRef,
    previousColor,
    recentColors,
    // Viewport & HUD state
    zoom,
    setZoom,
    zoomRef,
    renderedZoom,
    setRenderedZoom,
    renderedZoomRef,
    pan,
    setPan,
    panStateRef,
    canvasRotation,
    setCanvasRotation,
    canvasRotationRef,
    pointer,
    setPointer,
    status,
    setStatus,
    toast,
    prefs,
    setPrefs,
    prefsRef,
    customIcons,
    setCustomIcons,
    customUiFont,
    setCustomUiFont,
    // Dialogs & panels
    newDocumentOpen,
    setNewDocumentOpen,
    draft,
    setDraft,
    galleryOpen,
    setGalleryOpen,
    settingsOpen,
    setSettingsOpen,
    exportModalOpen,
    setExportModalOpen,
    colorPickerOpen,
    setColorPickerOpen,
    moreToolsOpen,
    setMoreToolsOpen,
    zoomMenuOpen,
    setZoomMenuOpen,
    noUiMode,
    setNoUiMode,
    bookmarkPopover,
    setBookmarkPopover,
    sizeBoardOpen,
    setSizeBoardOpen,
    squeezeMenuOpen,
    setSqueezeMenuOpen,
    dockHeight,
    setDockHeight,
    dockHeightCustomized,
    setDockHeightCustomized,
    sideDockWidth,
    setSideDockWidth,
    gestureWidth,
    setGestureWidth,
    paletteWidth,
    setPaletteWidth,
    timelineWidth,
    setTimelineWidth,
    gestureHeight,
    setGestureHeight,
    paletteHeight,
    setPaletteHeight,
    canvasDropActive,
    setCanvasDropActive,
    layersOpen,
    setLayersOpen,
    gestureOpen,
    setGestureOpen,
    paletteOpen,
    setPaletteOpen,
    previewOpen,
    setPreviewOpen,
    symmetryOpen,
    setSymmetryOpen,
    symmetryOpenRef,
    referenceOpen,
    setReferenceOpen,
    contextOpen,
    setContextOpen,
    resetTick,
    setResetTick,
    // Secondary tools & grid/guide state
    additionalToolsOpen,
    additionalToolsTab,
    openAdditionalTools,
    openAdditionalTool,
    closeAdditionalTool,
    closeAllAdditionalTools,
    resizeDialogOpen,
    setResizeDialogOpen,
    guidesDialogOpen,
    setGuidesDialogOpen,
    presetsDialogOpen,
    setPresetsDialogOpen,
    tilesetOpen,
    setTilesetOpen,
    handyJoystickOpen,
    setHandyJoystickOpen,
    postProcessing,
    setPostProcessing,
    postProcessingRef,
    animationSpeedMultiplier,
    setAnimationSpeedMultiplier,
    levelsChannel,
    setLevelsChannel,
    customGrid,
    setCustomGrid,
    customGridRef,
    isometricGrid,
    setIsometricGrid,
    isometricGridRef,
    perspectiveGuides,
    setPerspectiveGuides,
    perspectiveGuidesRef,
    snapToGuides,
    setSnapToGuides,
    snapToGuidesRef,
    stabilizer,
    setStabilizer,
    stabilizerRef,
    perfectAngle,
    setPerfectAngle,
    perfectAngleRef,
    lineCurveMode,
    setLineCurveMode,
    lineCurveModeRef,
    polygonSides,
    setPolygonSides,
    polygonSidesRef,
    polygonCornerRadius,
    setPolygonCornerRadius,
    polygonCornerRadiusRef,
    shapePerfectRatio,
    setShapePerfectRatio,
    shapePerfectRatioRef,
    shapeCenterOrigin,
    setShapeCenterOrigin,
    shapeCenterOriginRef,
    shapeDragActive,
    setShapeDragActive,
    shapeModifier,
    setShapeModifier,
    shapeModifierRef,
    liquifyMode,
    setLiquifyMode,
    liquifyModeRef,
    liquifyIntensityRef,
    rotAngleDeg,
    setRotAngleDeg,
    toolPresets,
    setToolPresets,
    customBrushes,
    setCustomBrushes,
    customBrushesRef,
    activeCustomBrushId,
    setActiveCustomBrushId,
    activeCustomBrushIdRef,
    customObjects,
    setCustomObjects,
    customObjectsRef,
    activeCustomObjectId,
    setActiveCustomObjectId,
    activeCustomObjectIdRef,
    strokeAutoAa,
    setStrokeAutoAa,
    strokeAutoAaRef,
    paletteLocked,
    setPaletteLocked,
    paletteLockedRef,
    tileToolMode,
    setTileToolMode,
    tileToolModeRef,
    autoNewTiles,
    setAutoNewTiles,
    activeTile,
    setActiveTile,
    activeTileRef,
    selectedTileIds,
    setSelectedTileIds,
    selectedTileIdsRef,
    tilePlacementMode,
    setTilePlacementMode,
    tilePlacementModeRef,
    lineCurveSession,
    setLineCurveSession,
    lineCurveSessionRef,
    linePolylineSession,
    setLinePolylineSession,
    linePolylineSessionRef,
    transformSession,
    setTransformSession,
    transformSessionRef,
    selection,
    setSelection,
    selectionRef,
    activeTagId,
    setActiveTagId,
    activeTagIdRef,
    draggedSwatch,
    setDraggedSwatch,
    bucketDragLine,
    setBucketDragLine,
    gestureConfig,
    setGestureConfig,
    // Refs
    viewportRef,
    surfaceRef,
    canvasRef,
    strokeRef,
    polygonDraftRef,
    polygonDraggingVertexRef,
    tempZoomRestoreRef,
    sliderQuickRef,
    spaceRef,
    referenceInputRef,
    refLayerInputRef,
    shiftKeyRef,
    curveHandleDragRef,
    transformDragRef,
    // Helpers
    notify,
    selectColor,
    selectTool,
    syncActiveTagWithDocument,
  }
}
