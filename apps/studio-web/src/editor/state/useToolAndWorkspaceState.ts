import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react'
import { getAllFrameTags, type Id, type PixelColorMode, type ProjectDocument } from '@pxlb/document'
import {
  DEFAULT_GRID_CONFIG,
  gridConfigFromLegacy,
  normalizeGridConfig,
  toLegacyGridSnapshot,
  type GridConfig,
} from '../grid/gridConfig'
import {
  DEFAULT_PREFS,
  normalizeWorkspacePrefs,
  resetWorkspaceProfileInPrefs,
  resolveWorkspaceProfile,
  TOOL_LABELS,
  updateWorkspaceProfileInPrefs,
  type FloatingPasteSession,
  type LineCurveSession,
  type LinePolylineSession,
  type StrokeSession,
  type TransformSession,
} from '../config/workspaceDefaults'
import type { SelectionNudgeSession } from '../controllers/useSelectionNudge'
import type { MoveSessionState } from '../interaction/usePointerAndGestureController'
import {
  clampPropertiesDockWidth,
  moveBottomDockPanelByStep,
  type BottomDockPanelId,
  type PropertiesDockSide,
  type WorkspaceLayoutProfile,
  type WorkspacePanelId,
  type WorkspaceProfileId,
  type WorkspaceViewMode,
} from '../config/bottomDockLayout'
import {
  isThreeDEnabled,
  resolveAllowedWorkspaceProfileId,
  resolveAllowedWorkspaceView,
  resolveInitialWorkspaceViewFromEnvironment,
} from '../config/featureFlags'
import { resolveStudioLocale, setActiveStudioLocale, translateActive } from '../locale'
import type {
  BrushMode,
  BucketOptions,
  ColorRangeSelectionOptions,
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
  CUSTOM_ICONS_STORAGE_KEY,
  loadCustomIcons,
  saveCustomIcons,
  type CustomIconMap,
} from '../iconPacks'
import {
  CUSTOM_UI_FONT_STORAGE_KEY,
  loadCustomUiFont,
  saveCustomUiFont,
  syncCustomUiFontFace,
  type CustomUiFont,
} from '../customFont'
import {
  DOWNLOADED_THEMES_STORAGE_KEY,
  loadDownloadedThemes,
  saveDownloadedThemes,
  type DownloadedCommunityTheme,
} from '../communityThemes'
import {
  WORKSPACE_PREFS_STORAGE_KEY,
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
import { normalizeToolPreset, type ToolPreset } from '../tools/toolPresets'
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
import {
  DEFAULT_TEXT_TOOL_CONFIG,
  TEXT_TOOL_CONFIG_STORAGE_KEY,
  loadPersistedTextToolConfig,
  loadPersistedToolOptions,
  normalizePersistedTextToolConfig,
  savePersistedTextToolConfig,
  savePersistedToolOptions,
  type EyedropperSamplingMode,
  type PersistedTextToolConfig,
} from '../tools/toolSystem'

export function computeUpdatedRecentColors(
  prev: readonly string[],
  nextHex: string,
  limit = 12,
): string[] {
  const normalized = nextHex.toLowerCase()
  return [normalized, ...prev.filter((c) => c.toLowerCase() !== normalized)].slice(0, limit)
}

export function useToolAndWorkspaceState() {
  const initialToolOptions = useMemo(() => loadPersistedToolOptions(), [])
  const [tool, setTool, toolRef] = useSyncedState<ToolId>('brush')
  const [previousTool, setPreviousTool] = useState<ToolId>('brush')
  const [shapeMode, setShapeMode, shapeModeRef] = useSyncedState<ShapeMode>(
    initialToolOptions.shapeMode,
  )
  const [brushMode, setBrushMode, brushModeRef] = useSyncedState<BrushMode>(
    initialToolOptions.brushMode,
  )
  const [ditherPattern, setDitherPattern, ditherPatternRef] =
    useSyncedState<DitherPattern>(initialToolOptions.ditherPattern)
  const [shadingMode, setShadingMode, shadingModeRef] = useSyncedState<ShadingMode>(
    initialToolOptions.shadingMode,
  )
  const [selectionType, setSelectionType, selectionTypeRef] =
    useSyncedState<SelectionShapeType>(initialToolOptions.selectionType)
  const [selectionMode, setSelectionMode, selectionModeRef] =
    useSyncedState<SelectionCombineMode>('replace')
  const [bucketOptions, setBucketOptions, bucketOptionsRef] = useSyncedState<BucketOptions>(
    initialToolOptions.bucketOptions,
  )
  const [wandOptions, setWandOptions, wandOptionsRef] = useSyncedState<WandOptions>(
    initialToolOptions.wandOptions,
  )
  const [colorRangeOptions, setColorRangeOptions, colorRangeOptionsRef] =
    useSyncedState<ColorRangeSelectionOptions>(initialToolOptions.colorRangeOptions)
  const [eyedropperSamplingMode, setEyedropperSamplingMode, eyedropperSamplingModeRef] =
    useSyncedState<EyedropperSamplingMode>(initialToolOptions.eyedropperSamplingMode)
  const [marchingAntsOpacity, setMarchingAntsOpacity] = useState(100)
  const [polygonDraft, setPolygonDraft] = useState<Point[]>([])
  const [polygonHover, setPolygonHover] = useState<Point | null>(null)
  const [brushSize, setBrushSize, brushSizeRef] = useSyncedState(initialToolOptions.brushSize)
  const [brushOpacity, setBrushOpacity, brushOpacityRef] = useSyncedState(
    initialToolOptions.brushOpacity,
  )
  const [activeColor, setActiveColor, activeColorRef] = useSyncedState('#000000')
  const [activeAlpha, setActiveAlpha, activeAlphaRef] = useSyncedState(255)
  const [watercolorMode, setWatercolorMode, watercolorModeRef] = useSyncedState(
    initialToolOptions.watercolorMode,
  )
  const [sprayMode, setSprayMode, sprayModeRef] = useSyncedState<'size' | 'opacity'>(
    initialToolOptions.sprayMode,
  )
  const [sprayIntensity, setSprayIntensity, sprayIntensityRef] = useSyncedState(
    initialToolOptions.sprayIntensity,
  )
  const [textToolConfig, setTextToolConfig] = useState<PersistedTextToolConfig>(() =>
    loadPersistedTextToolConfig(),
  )
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [altHeld, setAltHeld] = useState(false)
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
  const [prefs, setPrefs, prefsRef] = useSyncedState<WorkspacePreferences>(() => {
    const loaded = normalizeWorkspacePrefs(loadWorkspacePrefs(DEFAULT_PREFS))
    const initialLocale = resolveStudioLocale(
      loaded.uiLanguage,
      typeof navigator === 'undefined' ? [] : navigator.languages,
    )
    setActiveStudioLocale(initialLocale)
    return loaded
  })
  const pointerRef = useRef<Point | null>(null)
  const pointerListenersRef = useRef<Set<(point: Point | null) => void>>(new Set())
  const setPointer = useCallback((action: SetStateAction<Point | null>) => {
    const prev = pointerRef.current
    const next = typeof action === 'function' ? action(prev) : action
    if (
      (prev === null && next === null) ||
      (prev !== null && next !== null && prev.x === next.x && prev.y === next.y)
    ) {
      return
    }
    pointerRef.current = next
    for (const listener of pointerListenersRef.current) {
      listener(next)
    }
  }, [])
  const subscribePointer = useCallback((listener: (point: Point | null) => void) => {
    pointerListenersRef.current.add(listener)
    return () => {
      pointerListenersRef.current.delete(listener)
    }
  }, [])
  const [status, setStatus] = useState(() => translateActive('msg.ready'))
  const [toast, setToast] = useState<string | null>(null)
  const [customIcons, setCustomIcons] = useState<CustomIconMap>(() => loadCustomIcons())
  const [customUiFont, setCustomUiFont] = useState<CustomUiFont | null>(() => loadCustomUiFont())
  const [downloadedThemes, setDownloadedThemes] = useState<readonly DownloadedCommunityTheme[]>(() =>
    loadDownloadedThemes(),
  )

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
  const [panelsManagerOpen, setPanelsManagerOpen] = useState(false)
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false)
  const [noUiMode, setNoUiMode] = useState(false)
  const [bookmarkPopover, setBookmarkPopover] = useState<'size' | 'opacity' | null>(null)
  const [sizeBoardOpen, setSizeBoardOpen] = useState(false)
  const [squeezeMenuOpen, setSqueezeMenuOpen] = useState(false)
  const threeDEnabled = isThreeDEnabled()
  const [rawActiveView, setRawActiveView] = useState<WorkspaceViewMode>(() =>
    resolveInitialWorkspaceViewFromEnvironment({
      persistedPrefs: prefs,
      search: typeof window !== 'undefined' ? window.location.search : '',
      hash: typeof window !== 'undefined' ? window.location.hash : '',
      threeDEnabled,
    }),
  )
  const activeView = resolveAllowedWorkspaceView(rawActiveView, threeDEnabled)
  const setActiveView = useCallback(
    (next: SetStateAction<WorkspaceViewMode>) => {
      setRawActiveView((prev) => {
        const resolved = typeof next === 'function' ? next(resolveAllowedWorkspaceView(prev, threeDEnabled)) : next
        return resolveAllowedWorkspaceView(resolved, threeDEnabled)
      })
    },
    [threeDEnabled],
  )
  const [isCompactViewport] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 620px)').matches,
  )
  const activeProfileId: WorkspaceProfileId = resolveAllowedWorkspaceProfileId(
    activeView,
    threeDEnabled,
  )
  const activeProfile = useMemo(
    () => resolveWorkspaceProfile(prefs, activeProfileId),
    [prefs, activeProfileId],
  )
  const [liveResize, setLiveResize] = useState<{
    readonly profileId: WorkspaceProfileId
    readonly timelineDockHeight?: number
    readonly timelineDockHeightCustomized?: boolean
    readonly sideDockWidth?: number
    readonly gestureDockWidth?: number
    readonly paletteDockWidth?: number
    readonly timelineDockWidth?: number
    readonly gestureDockHeight?: number | null
    readonly paletteDockHeight?: number | null
    readonly propertiesDockWidth?: number
  } | null>(null)
  const activeLiveResize = liveResize?.profileId === activeProfileId ? liveResize : null

  const dockHeight = activeLiveResize?.timelineDockHeight ?? activeProfile.timelineDockHeight
  const dockHeightCustomized =
    activeLiveResize?.timelineDockHeightCustomized ?? activeProfile.timelineDockHeightCustomized
  const sideDockWidth = activeLiveResize?.sideDockWidth ?? activeProfile.sideDockWidth
  const gestureWidth = activeLiveResize?.gestureDockWidth ?? activeProfile.gestureDockWidth
  const paletteWidth = activeLiveResize?.paletteDockWidth ?? activeProfile.paletteDockWidth
  const timelineWidth = activeLiveResize?.timelineDockWidth ?? activeProfile.timelineDockWidth
  const gestureHeight =
    activeLiveResize !== null && 'gestureDockHeight' in activeLiveResize
      ? activeLiveResize.gestureDockHeight!
      : activeProfile.gestureDockHeight
  const paletteHeight =
    activeLiveResize !== null && 'paletteDockHeight' in activeLiveResize
      ? activeLiveResize.paletteDockHeight!
      : activeProfile.paletteDockHeight
  const propertiesDockWidth =
    activeLiveResize?.propertiesDockWidth ?? activeProfile.propertiesDockWidth

  const setDockHeight = useCallback(
    (next: SetStateAction<number>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.timelineDockHeight ?? activeProfile.timelineDockHeight
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, timelineDockHeight: val }
      })
    },
    [activeProfileId, activeProfile.timelineDockHeight],
  )
  const setDockHeightCustomized = useCallback(
    (next: SetStateAction<boolean>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.timelineDockHeightCustomized ?? activeProfile.timelineDockHeightCustomized
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, timelineDockHeightCustomized: val }
      })
    },
    [activeProfileId, activeProfile.timelineDockHeightCustomized],
  )
  const setSideDockWidth = useCallback(
    (next: SetStateAction<number>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.sideDockWidth ?? activeProfile.sideDockWidth
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, sideDockWidth: val }
      })
    },
    [activeProfileId, activeProfile.sideDockWidth],
  )
  const setGestureWidth = useCallback(
    (next: SetStateAction<number>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.gestureDockWidth ?? activeProfile.gestureDockWidth
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, gestureDockWidth: val }
      })
    },
    [activeProfileId, activeProfile.gestureDockWidth],
  )
  const setPaletteWidth = useCallback(
    (next: SetStateAction<number>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.paletteDockWidth ?? activeProfile.paletteDockWidth
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, paletteDockWidth: val }
      })
    },
    [activeProfileId, activeProfile.paletteDockWidth],
  )
  const setTimelineWidth = useCallback(
    (next: SetStateAction<number>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.timelineDockWidth ?? activeProfile.timelineDockWidth
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, timelineDockWidth: val }
      })
    },
    [activeProfileId, activeProfile.timelineDockWidth],
  )
  const setGestureHeight = useCallback(
    (next: SetStateAction<number | null>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr =
          prev?.profileId === activeProfileId && 'gestureDockHeight' in prev
            ? prev.gestureDockHeight!
            : activeProfile.gestureDockHeight
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, gestureDockHeight: val }
      })
    },
    [activeProfileId, activeProfile.gestureDockHeight],
  )
  const setPaletteHeight = useCallback(
    (next: SetStateAction<number | null>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr =
          prev?.profileId === activeProfileId && 'paletteDockHeight' in prev
            ? prev.paletteDockHeight!
            : activeProfile.paletteDockHeight
        const val = typeof next === 'function' ? next(curr) : next
        return { ...base, paletteDockHeight: val }
      })
    },
    [activeProfileId, activeProfile.paletteDockHeight],
  )

  const [canvasDropActive, setCanvasDropActive] = useState(false)

  const updateActiveProfile = useCallback(
    (updater: (profile: WorkspaceLayoutProfile) => WorkspaceLayoutProfile) => {
      setPrefs((curr) => updateWorkspaceProfileInPrefs(curr, activeProfileId, updater))
    },
    [activeProfileId, setPrefs],
  )

  const clearLiveResizeForActiveProfile = useCallback(() => {
    setLiveResize((prev) => (prev?.profileId === activeProfileId ? null : prev))
  }, [activeProfileId])

  const commitActiveProfileResize = useCallback(
    (patch: Partial<WorkspaceLayoutProfile>) => {
      setLiveResize((prev) => {
        if (prev?.profileId !== activeProfileId) return prev
        const next = { ...prev }
        for (const k of Object.keys(patch) as (keyof typeof patch)[]) {
          delete (next as Record<string, unknown>)[k as string]
        }
        return next
      })
      updateActiveProfile((curr) => ({ ...curr, ...patch }))
    },
    [activeProfileId, updateActiveProfile],
  )

  const visiblePanels = activeProfile.visiblePanels
  const collapsedPanels = activeProfile.collapsedPanels

  const setPanelVisible = useCallback(
    (panelId: WorkspacePanelId, next: SetStateAction<boolean>) => {
      updateActiveProfile((p) => {
        const curr = p.visiblePanels[panelId]
        const val = typeof next === 'function' ? next(curr) : next
        return {
          ...p,
          visiblePanels: {
            ...p.visiblePanels,
            [panelId]: val,
          },
        }
      })
    },
    [updateActiveProfile],
  )

  const setPropertiesDockWidth = useCallback(
    (next: SetStateAction<number>) => {
      setLiveResize((prev) => {
        const base = prev?.profileId === activeProfileId ? prev : { profileId: activeProfileId }
        const curr = base.propertiesDockWidth ?? activeProfile.propertiesDockWidth
        const val = clampPropertiesDockWidth(typeof next === 'function' ? next(curr) : next)
        return { ...base, propertiesDockWidth: val }
      })
    },
    [activeProfileId, activeProfile.propertiesDockWidth],
  )

  const setPanelCollapsed = useCallback(
    (panelId: WorkspacePanelId, next: SetStateAction<boolean>) => {
      if (panelId === 'reference') return
      updateActiveProfile((p) => {
        const curr = p.collapsedPanels[panelId]
        const val = typeof next === 'function' ? next(curr) : next
        return {
          ...p,
          collapsedPanels: {
            ...p.collapsedPanels,
            [panelId]: val,
          },
        }
      })
    },
    [updateActiveProfile],
  )

  const moveBottomDockPanel = useCallback(
    (panelId: BottomDockPanelId, delta: -1 | 1) => {
      updateActiveProfile((p) => ({
        ...p,
        bottomDockOrder: moveBottomDockPanelByStep(p.bottomDockOrder, panelId, delta),
      }))
    },
    [updateActiveProfile],
  )

  const resetActiveProfileLayout = useCallback(() => {
    clearLiveResizeForActiveProfile()
    setPrefs((curr) => resetWorkspaceProfileInPrefs(curr, activeProfileId))
  }, [activeProfileId, clearLiveResizeForActiveProfile, setPrefs])

  const layersOpen = !collapsedPanels.timeline
  const setLayersOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      setPanelCollapsed('timeline', (collapsed) => {
        const wasOpen = !collapsed
        const nextOpen = typeof next === 'function' ? next(wasOpen) : next
        return !nextOpen
      })
    },
    [setPanelCollapsed],
  )

  const gestureOpen = !collapsedPanels.gesture
  const setGestureOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      setPanelCollapsed('gesture', (collapsed) => {
        const wasOpen = !collapsed
        const nextOpen = typeof next === 'function' ? next(wasOpen) : next
        return !nextOpen
      })
    },
    [setPanelCollapsed],
  )

  const paletteOpen = !collapsedPanels.palette
  const setPaletteOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      setPanelCollapsed('palette', (collapsed) => {
        const wasOpen = !collapsed
        const nextOpen = typeof next === 'function' ? next(wasOpen) : next
        return !nextOpen
      })
    },
    [setPanelCollapsed],
  )

  const previewOpen =
    activeProfile.previewOpen === null
      ? activeProfileId === '2d' && !isCompactViewport
      : activeProfile.previewOpen
  const setPreviewOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      updateActiveProfile((p) => {
        const resolvedCurr =
          p.previewOpen === null ? activeProfileId === '2d' && !isCompactViewport : p.previewOpen
        const nextVal = typeof next === 'function' ? next(resolvedCurr) : next
        return { ...p, previewOpen: nextVal }
      })
    },
    [activeProfileId, isCompactViewport, updateActiveProfile],
  )

  const [symmetryOpen, setSymmetryOpen, symmetryOpenRef] = useSyncedState(false)
  const referenceOpen = visiblePanels.reference
  const setReferenceOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      setPanelVisible('reference', next)
    },
    [setPanelVisible],
  )
  const contextOpen = activeProfile.contextOpen
  const setContextOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      updateActiveProfile((p) => ({
        ...p,
        contextOpen: typeof next === 'function' ? next(p.contextOpen) : next,
      }))
    },
    [updateActiveProfile],
  )
  const propertiesOpen = visiblePanels.properties
  const setPropertiesOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      setPanelVisible('properties', next)
    },
    [setPanelVisible],
  )
  const propertiesCollapsed = collapsedPanels.properties
  const setPropertiesCollapsed = useCallback(
    (next: SetStateAction<boolean>) => {
      setPanelCollapsed('properties', next)
    },
    [setPanelCollapsed],
  )
  const propertiesDockSide: PropertiesDockSide = activeProfile.propertiesDockSide
  const setPropertiesDockSide = useCallback(
    (next: PropertiesDockSide) => {
      updateActiveProfile((p) => ({
        ...p,
        propertiesDockSide: next,
      }))
    },
    [updateActiveProfile],
  )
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
  const [projectPropsOpen, setProjectPropsOpen] = useState(false)
  const [tilesetOpen, setTilesetOpen] = useState(false)
  const [handyJoystickOpen, setHandyJoystickOpen] = useState(false)
  const [selectionPanelOpen, setSelectionPanelOpen] = useState(false)

  const [postProcessing, setPostProcessing, postProcessingRef] =
    useSyncedState<PostProcessEffect[]>([])
  const [lightingToolOptions, setLightingToolOptions, lightingToolOptionsRef] =
    useSyncedState<{
      readonly lightingMode: 'pixelated' | 'smooth'
      readonly intensity: number
      readonly glowRadius: number
      readonly spread: number
      readonly falloff: 'linear' | 'exponential' | 'inverse-square' | 'stepped'
      readonly glowColor: string | null
      readonly blendMode: 'add' | 'screen' | 'normal'
    }>(initialToolOptions.lightingToolOptions)
  const [lightingDragPreview, setLightingDragPreview] = useState<{
    readonly tool: 'light-brush' | 'light-beam' | 'light-streak' | 'light-trail' | 'neon-pen'
    readonly origin: { readonly x: number; readonly y: number }
    readonly end: { readonly x: number; readonly y: number }
  } | null>(null)
  const [animationSpeedMultiplier, setAnimationSpeedMultiplier] = useState(1)
  const [levelsChannel, setLevelsChannel] = useState<LevelsChannel>('rgb')

  const [gridConfig, setGridConfigRaw, gridConfigRef] =
    useSyncedState<GridConfig>(DEFAULT_GRID_CONFIG)
  const [customGrid, setCustomGridRaw, customGridRef] = useSyncedState<CustomGridOptions>({
    enabled: false,
    width: 8,
    height: 8,
    offsetX: 0,
    offsetY: 0,
    color: '#38bdf8',
  })
  const [isometricGrid, setIsometricGridRaw, isometricGridRef] =
    useSyncedState<IsometricGridOptions>({
      enabled: false,
      size: 16,
      color: '#a855f7',
    })

  const setGridConfig = useCallback(
    (action: SetStateAction<GridConfig>) => {
      setGridConfigRaw((prev) => {
        const next = normalizeGridConfig(
          typeof action === 'function' ? action(prev) : action,
          prev,
        )
        const legacy = toLegacyGridSnapshot(next)
        setCustomGridRaw(legacy.customGrid)
        setIsometricGridRaw(legacy.isometricGrid)
        return next
      })
    },
    [setCustomGridRaw, setGridConfigRaw, setIsometricGridRaw],
  )

  const setCustomGrid = useCallback(
    (action: SetStateAction<CustomGridOptions>) => {
      setCustomGridRaw((prev) => {
        const next = typeof action === 'function' ? action(prev) : action
        setGridConfigRaw((currGrid) =>
          gridConfigFromLegacy(next, isometricGridRef.current, currGrid),
        )
        return next
      })
    },
    [isometricGridRef, setCustomGridRaw, setGridConfigRaw],
  )

  const setIsometricGrid = useCallback(
    (action: SetStateAction<IsometricGridOptions>) => {
      setIsometricGridRaw((prev) => {
        const next = typeof action === 'function' ? action(prev) : action
        setGridConfigRaw((currGrid) =>
          gridConfigFromLegacy(customGridRef.current, next, currGrid),
        )
        return next
      })
    },
    [customGridRef, setGridConfigRaw, setIsometricGridRaw],
  )
  const [perspectiveGuides, setPerspectiveGuides, perspectiveGuidesRef] =
    useSyncedState<PerspectiveGuideOptions>({
      enabled: false,
      mode: '2-point',
      lineCount: 12,
      color: '#f59e0b',
      horizonY: 16,
      showHorizon: true,
      snapEnabled: false,
      points: [
        { id: 'vp-1', x: 0, y: 16 },
        { id: 'vp-2', x: 32, y: 16 },
      ],
    })
  const [editingPerspectiveGuides, setEditingPerspectiveGuides, editingPerspectiveGuidesRef] =
    useSyncedState(false)
  const [snapToGuides, setSnapToGuides, snapToGuidesRef] = useSyncedState(true)

  const [stabilizer, setStabilizer, stabilizerRef] = useSyncedState(initialToolOptions.stabilizer)
  const [perfectAngle, setPerfectAngle, perfectAngleRef] = useSyncedState(
    initialToolOptions.perfectAngle,
  )
  const [lineCurveMode, setLineCurveMode, lineCurveModeRef] = useSyncedState(
    initialToolOptions.lineCurveMode,
  )
  const [polygonSides, setPolygonSides, polygonSidesRef] = useSyncedState(
    initialToolOptions.polygonSides,
  )
  const [polygonCornerRadius, setPolygonCornerRadius, polygonCornerRadiusRef] = useSyncedState(
    initialToolOptions.polygonCornerRadius,
  )
  const [shapePerfectRatio, setShapePerfectRatio, shapePerfectRatioRef] = useSyncedState(
    initialToolOptions.shapePerfectRatio,
  )
  const [shapeCenterOrigin, setShapeCenterOrigin, shapeCenterOriginRef] = useSyncedState(
    initialToolOptions.shapeCenterOrigin,
  )
  const [shapeDragActive, setShapeDragActive] = useState(false)
  const [shapeModifier, setShapeModifier, shapeModifierRef] = useSyncedState<
    'none' | 'move' | 'rotate'
  >('none')
  const [liquifyMode, setLiquifyMode, liquifyModeRef] = useSyncedState<LiquifyMode>(
    initialToolOptions.liquifyMode,
  )
  const [, , liquifyIntensityRef] = useSyncedState(65)
  const [rotAngleDeg, setRotAngleDeg] = useState(15)

  const [toolPresets, setToolPresets] = useState<ToolPreset[]>(() =>
    loadToolPresets<unknown>()
      .map((raw) => normalizeToolPreset(raw))
      .filter((item): item is ToolPreset => item !== null),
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
  const [strokeAutoAa, setStrokeAutoAa, strokeAutoAaRef] = useSyncedState(
    initialToolOptions.strokeAutoAa,
  )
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
  const [floatingPasteSession, setFloatingPasteSession, floatingPasteSessionRef] =
    useSyncedState<FloatingPasteSession | null>(null)

  const [selection, setSelection, selectionRef] = useImmediateRefState<EditorSelection | null>(null)
  const selectionNudgeSessionRef = useRef<SelectionNudgeSession | null>(null)
  const moveSessionRef = useRef<MoveSessionState | null>(null)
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
  const floatingPasteDragRef = useRef<{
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
    startDestX: number
    startDestY: number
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
    saveDownloadedThemes(downloadedThemes)
  }, [downloadedThemes])
  useEffect(() => {
    savePersistedToolOptions({
      brushSize,
      brushOpacity,
      brushMode,
      ditherPattern,
      shadingMode,
      shapeMode,
      selectionType,
      bucketOptions,
      wandOptions,
      colorRangeOptions,
      eyedropperSamplingMode,
      watercolorMode,
      sprayMode,
      sprayIntensity,
      liquifyMode,
      stabilizer,
      strokeAutoAa,
      perfectAngle,
      lineCurveMode,
      polygonSides,
      polygonCornerRadius,
      shapePerfectRatio,
      shapeCenterOrigin,
      lightingToolOptions,
    })
  }, [
    brushSize,
    brushOpacity,
    brushMode,
    ditherPattern,
    shadingMode,
    shapeMode,
    selectionType,
    bucketOptions,
    wandOptions,
    colorRangeOptions,
    eyedropperSamplingMode,
    watercolorMode,
    sprayMode,
    sprayIntensity,
    liquifyMode,
    stabilizer,
    strokeAutoAa,
    perfectAngle,
    lineCurveMode,
    polygonSides,
    polygonCornerRadius,
    shapePerfectRatio,
    shapeCenterOrigin,
    lightingToolOptions,
  ])
  useEffect(() => {
    savePersistedTextToolConfig(textToolConfig)
  }, [textToolConfig])

  const updateTextToolConfig = useCallback((patch: Partial<PersistedTextToolConfig>) => {
    setTextToolConfig((curr) => normalizePersistedTextToolConfig({ ...curr, ...patch }))
  }, [])

  const resetTextToolConfig = useCallback(() => {
    setTextToolConfig(DEFAULT_TEXT_TOOL_CONFIG)
  }, [])

  useEffect(() => {
    void syncCustomUiFontFace(customUiFont, prefs.uiFontMode).catch(() => {
      // Ignore font load errors on corrupted stored fonts
    })
  }, [customUiFont, prefs.uiFontMode])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === WORKSPACE_PREFS_STORAGE_KEY) {
        setPrefs(normalizeWorkspacePrefs(loadWorkspacePrefs(DEFAULT_PREFS)))
      }
      if (event.key === null || event.key === CUSTOM_ICONS_STORAGE_KEY) {
        setCustomIcons(loadCustomIcons())
      }
      if (event.key === null || event.key === CUSTOM_UI_FONT_STORAGE_KEY) {
        setCustomUiFont(loadCustomUiFont())
      }
      if (event.key === null || event.key === DOWNLOADED_THEMES_STORAGE_KEY) {
        setDownloadedThemes(loadDownloadedThemes())
      }
      if (event.key === null || event.key === TEXT_TOOL_CONFIG_STORAGE_KEY) {
        setTextToolConfig(loadPersistedTextToolConfig())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [setPrefs])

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
      if (nextTool === 'selection') {
        setSelectionPanelOpen(true)
      }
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
    colorRangeOptions,
    setColorRangeOptions,
    colorRangeOptionsRef,
    eyedropperSamplingMode,
    setEyedropperSamplingMode,
    eyedropperSamplingModeRef,
    spaceHeld,
    setSpaceHeld,
    altHeld,
    setAltHeld,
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
    textToolConfig,
    setTextToolConfig,
    updateTextToolConfig,
    resetTextToolConfig,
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
    pointerRef,
    subscribePointer,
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
    downloadedThemes,
    setDownloadedThemes,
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
    panelsManagerOpen,
    setPanelsManagerOpen,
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
    threeDEnabled,
    activeView,
    setActiveView,
    activeProfileId,
    activeProfile,
    visiblePanels,
    collapsedPanels,
    updateActiveProfile,
    commitActiveProfileResize,
    setPanelVisible,
    setPanelCollapsed,
    moveBottomDockPanel,
    resetActiveProfileLayout,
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
    propertiesDockWidth,
    setPropertiesDockWidth,
    propertiesDockSide,
    setPropertiesDockSide,
    canvasDropActive,
    setCanvasDropActive,
    layersOpen,
    setLayersOpen,
    gestureOpen,
    setGestureOpen,
    paletteOpen,
    setPaletteOpen,
    propertiesOpen,
    setPropertiesOpen,
    propertiesCollapsed,
    setPropertiesCollapsed,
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
    projectPropsOpen,
    setProjectPropsOpen,
    tilesetOpen,
    setTilesetOpen,
    handyJoystickOpen,
    setHandyJoystickOpen,
    selectionPanelOpen,
    setSelectionPanelOpen,
    postProcessing,
    setPostProcessing,
    postProcessingRef,
    lightingToolOptions,
    setLightingToolOptions,
    lightingToolOptionsRef,
    lightingDragPreview,
    setLightingDragPreview,
    animationSpeedMultiplier,
    setAnimationSpeedMultiplier,
    levelsChannel,
    setLevelsChannel,
    gridConfig,
    setGridConfig,
    gridConfigRef,
    customGrid,
    setCustomGrid,
    customGridRef,
    isometricGrid,
    setIsometricGrid,
    isometricGridRef,
    perspectiveGuides,
    setPerspectiveGuides,
    perspectiveGuidesRef,
    editingPerspectiveGuides,
    setEditingPerspectiveGuides,
    editingPerspectiveGuidesRef,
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
    floatingPasteSession,
    setFloatingPasteSession,
    floatingPasteSessionRef,
    selection,
    setSelection,
    selectionRef,
    selectionNudgeSessionRef,
    moveSessionRef,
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
    floatingPasteDragRef,
    // Helpers
    notify,
    selectColor,
    selectTool,
    syncActiveTagWithDocument,
  }
}
