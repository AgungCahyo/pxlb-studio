import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type SetStateAction } from 'react'
import {
  DEFAULT_GRID_CONFIG,
  MAX_VOLUMETRIC_SIZE,
  MIN_VOLUMETRIC_SIZE,
  findCel,
  normalizeGridConfig,
  type DocumentEffect,
  type GridConfig,
  type Id,
  type Project3DSettings,
  type ProjectDocument,
  type VolumetricFaceId,
} from '@pxlb/document'
import { gridConfigFromLegacy } from './editor/grid/gridConfig'
import {
  reconstructDocumentVolumetric,
  resizeVolumetricDimensions,
  updateVolumetricFaceMetadata,
  updateVolumetricReconstructionConfig,
} from '@pxlb/volumetric'
import { setColorDragData } from './editor/colorDrag'
import { customThemeStyle, selectStudioTheme, type StudioTheme } from './editor/themeColors'
import { customUiFontStyle } from './editor/customFont'
import {
  buildApplyCommunityThemeResult,
  downloadCommunityThemePack,
  fetchCommunityThemeCatalog,
  upsertDownloadedTheme,
} from './editor/communityThemes'
import { normalizeProject3DSettings } from './editor/three/settings'
import { setActiveStudioLocale, translate, translateActive, resolveStudioLocale, type MessageId, type StudioLocale } from './editor/locale'
import { LocaleProvider } from './editor/localeContext'
import {
  buildExportComposite,
  clampZoom,
  clearSelectionInWorking,
  colorToHex,
  countUniqueColorsInDocument,
  flattenVisibleLayerTree,
  flipWorkingBuffer,
  getAllLayerIdsBottomToTop,
  invertEditorSelection,
  isLayerEffectivelyLocked,
  isPointInEditorSelection,
  morphEditorSelection,
  pixelInsideDocument,
  resolveCommunityPalettePreset,
  rotateWorkingBuffer90,
  sampleComposite,
  type SelectionCombineMode,
  type SelectionShapeType,
  type ShadingMode,
  type ToolId,
} from './editor/model'
import { resolveViewportCursorState, isToolOptionsModified, resetToolOptionsToDefault } from './editor/tools/toolSystem'
import { resolveToolPresetTarget, type ToolPreset } from './editor/tools/toolPresets'
import { PropertiesPanel } from './editor/components/inspector/PropertiesPanel'
import {
  applySavedWorkspaceLayoutToProfile,
  saveCustomWorkspaceLayout,
  type FloatingPanelBounds,
  type SavedWorkspaceLayout,
} from './editor/config/workspaceLayouts'
import { StudioContextMenu } from './editor/contextMenu/StudioContextMenu'
import { buildClassicCanvasContextMenu } from './editor/contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  isEditableContextTarget,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from './editor/contextMenu/contextMenuTypes'
import { Icon, IconPackProvider } from './editor/icons'
import { extractDroppedImageFiles } from './editor/imageDrop'
import type { SettingsTab } from './editor/components/SettingsModal'
import { DEFAULT_USER_GUIDE_TOPIC, type UserGuideTopicId } from './editor/config/userGuideTopicsMeta'
const SettingsModal = lazy(() =>
  import('./editor/components/SettingsModal').then((mod) => ({ default: mod.SettingsModal })),
)
const KeyboardShortcutsModal = lazy(() =>
  import('./editor/components/KeyboardShortcutsModal').then((mod) => ({
    default: mod.KeyboardShortcutsModal,
  })),
)
const UserGuideModal = lazy(() =>
  import('./editor/components/UserGuideModal').then((mod) => ({ default: mod.UserGuideModal })),
)
import { TimelinePanel } from './editor/components/TimelinePanel'
import { CommunityBridge } from './editor/components/workspace/CommunityBridge'
import { OfflineIndicator } from './editor/pwa/OfflineIndicator'
import { SelectionOptionsBar } from './editor/components/SelectionOptionsBar'
import { QuickActionMenu } from './editor/components/QuickActionMenu'
import { GesturePadPanel, PalettePanel, PreviewWindow, ReferenceBoard } from './editor/components/FloatingPanels'
import {
  TOOL_MESSAGE_IDS,
  patchWorkspaceProfileInPrefs,
  projectProfilePrefsSlice,
  resolveEffectiveLayerDockPosition,
  resolveExpandedWidthTimeline,
} from './editor/config/workspaceDefaults'
import {
  getVisibleBottomDockPanels,
  normalizeBottomDockAlignment,
  normalizeBottomDockGap,
  normalizeBottomDockOrder,
  normalizeTimelineRowPlacement,
  reorderBottomDockPanels,
  resolveBottomDockGridColumns,
  resolveMobileDockOrders,
  resolveWidthResizeHandleSide,
  type BottomDockPanelId,
  type WorkspaceViewMode,
} from './editor/config/bottomDockLayout'
import {
  resolveActiveLayerName,
  useEditorCanvasRenderer,
  useEditorHistory,
  type CommitDocumentOptions,
} from './editor/state/useEditorHistory'
import { useSyncedState } from './editor/state/useSyncedState'
import { useToolAndWorkspaceState } from './editor/state/useToolAndWorkspaceState'
import { usePlaybackEngine } from './editor/hooks/usePlaybackEngine'
import { useWorkspaceMode } from './editor/hooks/useWorkspaceMode'
import { useStorageAndFileSync } from './editor/hooks/useStorageAndFileSync'
import { buildSurfaceTransform, useViewportZoomPan } from './editor/hooks/useViewportZoomPan'
import { useKeyboardShortcuts } from './editor/hooks/useKeyboardShortcuts'
import { useSymmetryController } from './editor/controllers/useSymmetryController'
import { useReferenceBoardController } from './editor/controllers/useReferenceBoardController'
import { useSelectionClipboard } from './editor/controllers/useSelectionClipboard'
import { useSelectionNudge } from './editor/controllers/useSelectionNudge'
import { usePaletteController } from './editor/controllers/usePaletteController'
import { useExportImportController } from './editor/controllers/useExportImportController'
import { celHasNonEmptyPixels, useLayerController } from './editor/controllers/useLayerController'
import { useTimelineController } from './editor/controllers/useTimelineController'
import {
  canvasSizeWithinLimit,
  canAddCelFrame,
  canAddCelLayer,
  countCelBearingLayers,
  currentMaxCanvasEdge,
} from './editor/canvasLimits'
import { useOverlaySessions } from './editor/interaction/useOverlaySessions'
import { useStrokeEngine } from './editor/interaction/useStrokeEngine'
import { usePointerAndGestureController } from './editor/interaction/usePointerAndGestureController'
import {
  createPerspectivePreset,
  normalizePerspectiveGuides,
} from './editor/grid/perspectiveGuides'
import type { PerspectiveGuideOptions } from './editor/render'
import { canRedo, canUndo, resolveHistoryContext, updateHistoryDocumentSilently } from './editor/history'
import { TopHudBar } from './editor/components/workspace/TopHudBar'
import { WorkspacePanelsPopover } from './editor/components/workspace/WorkspacePanelsPopover'
const TilemapWorkspace = lazy(() =>
  import('./editor/components/workspace/TilemapWorkspace').then((mod) => ({
    default: mod.TilemapWorkspace,
  })),
)
import { LeftSliderRail } from './editor/components/workspace/LeftSliderRail'
import { CanvasViewportOverlays } from './editor/components/workspace/CanvasViewportOverlays'
import { ContextActionRail } from './editor/components/workspace/ContextActionRail'
import { StatusBarAndPopovers } from './editor/components/workspace/StatusBarAndPopovers'
import { WorkspaceModals } from './editor/components/workspace/WorkspaceModals'
import { MobileTopBar } from './editor/components/mobile/MobileTopBar'
import { MobileToolStrip } from './editor/components/mobile/MobileToolStrip'
import {
  MobileContextualDock,
  type MobileSheetTab,
} from './editor/components/mobile/MobileContextualDock'
import {
  computeActiveTilesetTiles,
  SecondaryToolsModalStack,
} from './editor/components/workspace/SecondaryToolsModalStack'
const ThreeCanvasViewport = lazy(() =>
  import('./editor/components/workspace/ThreeCanvasViewport').then((mod) => ({
    default: mod.ThreeCanvasViewport,
  })),
)
import { hasCommunityCreationContext } from './editor/community/contract'
import { useCommunityBridge } from './editor/community/useCommunityBridge'
import { parseNewFileDeepLink } from './editor/deepLink'
import { fetchLospecPalette } from './editor/pixquareTools'
import { loadActiveDraftSession, loadOnboardingState, saveActiveDraftSession } from './editor/onboarding'
import { deserializeDocument, loadGalleryEntries, serializeDocument } from './editor/persistence'
import {
  ROUTE_EVENT,
  editorPathForProject,
  isPublicLegalRoute,
  navigateTo,
  readEditorProjectId,
  resolveStudioRoute,
  sanitizeDisabledThreeDLocation,
} from './editor/routing'
import { LegalPage } from './editor/components/pages/LegalPages'
import { StudioLandingPage } from './editor/components/pages/StudioLandingPage'
import {
  BUILTIN_THEME_PREVIEWS,
  type CommunityThemePreview,
} from './editor/components/pages/landing/landingCopy'
import { OnboardingModal } from './editor/components/pages/OnboardingModal'
import { StudioDashboardPage } from './editor/components/pages/StudioDashboardPage'
import { CreateProjectPage } from './editor/components/pages/CreateProjectPage'
import { createEditorDocument, type EditorSnapshot } from './editor/model'
import { migrateClassicTilemapLayers } from './editor/tilemap/tilemapEngine'
import {
  applySurfaceEditToVolumetricDocument,
  buildVolumetricSurfaceSnapshot,
  clearVolumetricFaceBuffer,
  countPaintedPixelsInBuffer,
  enableVolumetricModeOnDocument,
  getVolumetricFaceProvenance,
  materializeOppositeMirrorOnFace,
} from './editor/volumetric/faceCanvasBridge'
import {
  computeVolumetricCrossViewOverlay,
  createDefaultVolumetricOnionSkinSettings,
  type VolumetricOnionSkinSettings,
} from './editor/volumetric/crossViewOverlay'
import { PixelTo3dCanvasesPanel } from './editor/volumetric/components/PixelTo3dCanvasesPanel'
import { PixelTo3dContextualBar } from './editor/volumetric/components/PixelTo3dContextualBar'
import { SixFaceSwitcherStrip } from './editor/volumetric/components/SixFaceSwitcherStrip'

const SELECTION_TYPE_MESSAGE_IDS: Record<SelectionShapeType, MessageId> = {
  box: 'selectionBar.type.rect',
  ellipse: 'selectionBar.type.ellipse',
  lasso: 'selectionBar.type.lasso',
  polygon: 'selectionBar.type.polygon',
  wand: 'selectionBar.type.wand',
  'color-range': 'selBar.type.colorRange',
}

const SELECTION_MODE_MESSAGE_IDS: Record<SelectionCombineMode, MessageId> = {
  replace: 'selBar.extra.modeReplace',
  add: 'selectionBar.mode.add',
  subtract: 'selectionBar.mode.subtract',
  intersect: 'selectionBar.mode.intersect',
  xor: 'selBar.extra.modeXor',
}

const SHADING_MODE_MESSAGE_IDS: Record<ShadingMode, MessageId> = {
  off: 'common.off',
  lighten: 'floating.extra.shadePlus',
  darken: 'floating.extra.shadeMinus',
}

export default function App() {
  const ws = useToolAndWorkspaceState()
  const workspaceMode = useWorkspaceMode()
  const isLandscapeMobile =
    workspaceMode.isMobileWorkspace && workspaceMode.orientation === 'landscape'
  const uiLocale = resolveStudioLocale(
    ws.prefs.uiLanguage,
    typeof navigator === 'undefined' ? [] : navigator.languages,
  )
  setActiveStudioLocale(uiLocale)
  const prevUiLocaleRef = useRef<StudioLocale>(uiLocale)
  useEffect(() => {
    const prevLocale = prevUiLocaleRef.current
    if (prevLocale === uiLocale) return
    prevUiLocaleRef.current = uiLocale
    ws.setStatus((current) => {
      if (current === translate(prevLocale, 'msg.ready')) {
        return translate(uiLocale, 'msg.ready')
      }
      if (current === translate(prevLocale, 'msg.viewReset')) {
        return translate(uiLocale, 'msg.viewReset')
      }
      return current
    })
  }, [uiLocale, ws.setStatus])
  const community = useCommunityBridge()

  const [mobileActiveTab, setMobileActiveTab] = useState<MobileSheetTab | null>(null)
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false)
  const [mobilePx3dSubmode, setMobilePx3dSubmode] = useState<'draw' | '3d'>('draw')
  const mobileTopRegionRef = useRef<HTMLDivElement | null>(null)
  const mobileBottomRegionRef = useRef<HTMLDivElement | null>(null)
  const [mobileInsets, setMobileInsets] = useState<{ readonly top: number; readonly bottom: number }>({
    top: 100,
    bottom: 58,
  })
  const handleChangeMobileActiveTab = useCallback(
    (nextTab: MobileSheetTab | null) => {
      setMobileActiveTab(nextTab)
      if (nextTab !== null) {
        ws.setSelectionPanelOpen(false)
        ws.setPropertiesOpen(false)
      }
    },
    [ws.setPropertiesOpen, ws.setSelectionPanelOpen],
  )
  useEffect(() => {
    if (workspaceMode.isMobileWorkspace && ws.tool === 'selection' && ws.selectionPanelOpen) {
      setMobileActiveTab(null)
    }
  }, [workspaceMode.isMobileWorkspace, ws.tool, ws.selectionPanelOpen])
  useEffect(() => {
    if (workspaceMode.isMobileWorkspace && ws.propertiesOpen) {
      setMobileActiveTab(null)
    }
  }, [workspaceMode.isMobileWorkspace, ws.propertiesOpen])

  const [locationKey, setLocationKey] = useState(() =>
    typeof window === 'undefined' ? '/' : `${window.location.pathname}${window.location.search}`,
  )
  useEffect(() => {
    const syncRoute = () => {
      if (!ws.threeDEnabled && typeof window !== 'undefined') {
        const sanitized = sanitizeDisabledThreeDLocation(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        )
        if (sanitized !== null) {
          window.history.replaceState(null, '', sanitized)
        }
      }
      setLocationKey(`${window.location.pathname}${window.location.search}`)
    }
    syncRoute()
    window.addEventListener('popstate', syncRoute)
    window.addEventListener(ROUTE_EVENT, syncRoute)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener(ROUTE_EVENT, syncRoute)
    }
  }, [ws.threeDEnabled])

  const route = useMemo(() => {
    const pathname = typeof window === 'undefined' ? '/' : window.location.pathname
    return resolveStudioRoute(pathname)
  }, [locationKey])

  const requestedProjectId = useMemo(() => {
    const search = typeof window === 'undefined' ? '' : window.location.search
    return readEditorProjectId(search)
  }, [locationKey])

  useEffect(() => {
    if (route !== 'editor') return
    const timer = window.setTimeout(() => {
      void import('./editor/components/ExportModal')
      void import('./editor/components/SettingsModal')
      void import('./editor/components/AdditionalToolsModal')
    }, 350)
    return () => window.clearTimeout(timer)
  }, [route])

  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [unsavedChangesOpen, setUnsavedChangesOpen] = useState(false)
  const [missingProjectId, setMissingProjectId] = useState<string | null>(null)
  const [settingsCustomAssetsOpen, setSettingsCustomAssetsOpen] = useState(false)

  const handledCommunityLaunchSigRef = useRef<string | null>(
    (() => {
      try {
        return sessionStorage.getItem('pxlb.community.autoLaunchedSig.v1')
      } catch {
        return null
      }
    })(),
  )
  const communityLospecAbortRef = useRef<AbortController | null>(null)

  const initialSnapshot = useMemo<EditorSnapshot | undefined>(() => {
    if (typeof window === 'undefined') return undefined
    if (resolveStudioRoute(window.location.pathname) !== 'editor') return undefined
    if (parseNewFileDeepLink(window.location.href).kind !== 'absent') return undefined
    const requestedId = readEditorProjectId(window.location.search)
    const draft = loadActiveDraftSession()
    if (draft !== null && (requestedId === null || draft.projectId === requestedId)) {
      const parsed = deserializeDocument(draft.documentJson)
      if (parsed !== null) {
        const layerId = parsed.rootLayerIds[parsed.rootLayerIds.length - 1] ?? parsed.rootLayerIds[0]
        if (layerId !== undefined) {
          return { document: parsed, activeLayerId: layerId }
        }
      }
    }
    if (requestedId !== null) {
      const saved = loadGalleryEntries().find((item) => item.id === requestedId)
      if (saved !== undefined) {
        const parsed = deserializeDocument(saved.documentJson)
        if (parsed !== null) {
          const layerId = parsed.rootLayerIds[parsed.rootLayerIds.length - 1] ?? parsed.rootLayerIds[0]
          if (layerId !== undefined) {
            return { document: parsed, activeLayerId: layerId }
          }
        }
      }
    }
    return createEditorDocument(32, 32, 'Untitled')
  }, [])

  const activeHistoryContext = resolveHistoryContext(ws.activeView, ws.threeDEnabled)

  const {
    history,
    setHistory,
    historyRef,
    snapshot,
    documentModel,
    width,
    height,
    activeLayer,
    artworkStats,
    artworkStatsRef,
    commitRevision,
    commitDocument,
    handleUndo: historyHandleUndo,
    handleRedo,
  } = useEditorHistory({
    setStatus: ws.setStatus,
    notify: ws.notify,
    activeContext: activeHistoryContext,
    trackTimeActive: route === 'editor' && !ws.galleryOpen && !ws.newDocumentOpen,
    ...(initialSnapshot !== undefined ? { initialSnapshot } : {}),
  })

  const hasVolumetricData = documentModel.volumetric !== undefined
  const isPixelTo3DActive = ws.threeDEnabled && ws.activeView === '3d'
  const isVolumetric = isPixelTo3DActive && hasVolumetricData
  const isTilesetOrTilemapView = ws.activeView === 'tileset' || ws.activeView === 'tilemap'
  const [seenTilemapEditor, setSeenTilemapEditor] = useState(() => isTilesetOrTilemapView)
  useEffect(() => {
    if (isTilesetOrTilemapView) {
      setSeenTilemapEditor(true)
    }
  }, [isTilesetOrTilemapView])
  const compactTilePanes = workspaceMode.isMobileWorkspace || workspaceMode.isTabletWorkspace
  const commitTileWorkspaceDocument = useCallback(
    (nextDoc: ProjectDocument, label: string) => {
      commitDocument({ ...historyRef.current.present, document: nextDoc }, label, {
        context: 'tilemap',
      })
    },
    [commitDocument, historyRef],
  )

  useEffect(() => {
    if (!workspaceMode.isMobileWorkspace || route !== 'editor') return
    const measure = () => {
      const topEl = mobileTopRegionRef.current
      const bottomEl = mobileBottomRegionRef.current
      const topH = topEl ? Math.ceil(topEl.getBoundingClientRect().height) + 8 : 56
      const bottomH = bottomEl ? Math.ceil(bottomEl.getBoundingClientRect().height) + 8 : 58
      setMobileInsets((prev) =>
        prev.top === topH && prev.bottom === bottomH ? prev : { top: topH, bottom: bottomH },
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measure())
    if (mobileTopRegionRef.current) observer.observe(mobileTopRegionRef.current)
    if (mobileBottomRegionRef.current) observer.observe(mobileBottomRegionRef.current)
    return () => observer.disconnect()
  }, [
    workspaceMode.isMobileWorkspace,
    isLandscapeMobile,
    route,
    mobileActiveTab,
    ws.toast,
    isVolumetric,
    ws.activeView,
    mobilePx3dSubmode,
  ])
  const [activeVolumetricFaceId, setActiveVolumetricFaceId] =
    useState<VolumetricFaceId>('front')
  const [volumetricOnionSkin, setVolumetricOnionSkin] = useState<VolumetricOnionSkinSettings>(
    () => createDefaultVolumetricOnionSkinSettings(),
  )
  const activeVolumetricFaceIdRef = useRef(activeVolumetricFaceId)
  activeVolumetricFaceIdRef.current = activeVolumetricFaceId

  useEffect(() => {
    if (route !== 'editor') return
    if (ws.activeView !== 'tileset' && ws.activeView !== 'tilemap') return
    const current = historyRef.current.present.document
    const migrated = migrateClassicTilemapLayers(current)
    if (migrated === current) return
    setHistory((prev) => ({
      ...prev,
      present: { ...prev.present, document: migrated },
    }))
  }, [route, ws.activeView, documentModel, historyRef, setHistory])

  useEffect(() => {
    if (!isPixelTo3DActive) {
      setMobilePx3dSubmode('draw')
    }
  }, [isPixelTo3DActive])

  useEffect(() => {
    if (!isVolumetric) {
      setActiveVolumetricFaceId('front')
    }
  }, [documentModel.id, isVolumetric])

  const volumetricCrossViewOverlay = useMemo(
    () =>
      isVolumetric && documentModel.volumetric
        ? computeVolumetricCrossViewOverlay(documentModel, activeVolumetricFaceId, {
            visibleFaces: volumetricOnionSkin.visibleFaces,
          })
        : null,
    [isVolumetric, documentModel, activeVolumetricFaceId, volumetricOnionSkin.visibleFaces],
  )

  const surfaceSnapshot = useMemo(
    () =>
      isVolumetric && documentModel.volumetric
        ? buildVolumetricSurfaceSnapshot(snapshot, activeVolumetricFaceId)
        : snapshot,
    [isVolumetric, documentModel.volumetric, snapshot, activeVolumetricFaceId],
  )
  const surfaceDocument = surfaceSnapshot.document
  const surfaceWidth = surfaceDocument.canvas.width
  const surfaceHeight = surfaceDocument.canvas.height

  const surfaceHistoryRef = useRef(historyRef.current)
  surfaceHistoryRef.current = isVolumetric
    ? {
        ...historyRef.current,
        present: surfaceSnapshot,
      }
    : historyRef.current

  const commitSurfaceDocument = useCallback(
    (
      next: EditorSnapshot | typeof documentModel,
      label: string,
      options?: CommitDocumentOptions,
    ) => {
      const currentReal = historyRef.current.present
      if (!isPixelTo3DActive || !currentReal.document.volumetric) {
        commitDocument(next, label, options)
        return
      }
      const editedSurfaceDoc = 'document' in next ? next.document : next
      const nextRealDoc = applySurfaceEditToVolumetricDocument(
        currentReal.document,
        editedSurfaceDoc,
        activeVolumetricFaceIdRef.current,
      )
      const mappedBaseline =
        options?.baselineDocument !== undefined
          ? options.baselineDocument.volumetric !== undefined
            ? options.baselineDocument
            : applySurfaceEditToVolumetricDocument(
                currentReal.document,
                options.baselineDocument,
                activeVolumetricFaceIdRef.current,
              )
          : undefined
      const nextSurfaceSnapshot = buildVolumetricSurfaceSnapshot(
        { ...currentReal, document: nextRealDoc },
        activeVolumetricFaceIdRef.current,
      )
      surfaceHistoryRef.current = {
        ...historyRef.current,
        present: nextSurfaceSnapshot,
      }
      commitDocument({ ...currentReal, document: nextRealDoc }, label, {
        ...options,
        ...(mappedBaseline !== undefined ? { baselineDocument: mappedBaseline } : {}),
        context: '3d',
      })
    },
    [commitDocument, historyRef, isPixelTo3DActive],
  )

  const handleResizeVolumetricDimensions = useCallback(
    (nextW: number, nextH: number, nextD: number) => {
      const currentDoc = historyRef.current.present.document
      if (!currentDoc.volumetric) return
      const clampDim = (v: number) =>
        Math.max(MIN_VOLUMETRIC_SIZE, Math.min(MAX_VOLUMETRIC_SIZE, Math.round(v)))
      const w = clampDim(nextW)
      const h = clampDim(nextH)
      const d = clampDim(nextD)
      const curDims = currentDoc.volumetric.dimensions
      if (w === curDims.width && h === curDims.height && d === curDims.depth) return
      const now = new Date().toISOString()
      const nextVol = resizeVolumetricDimensions(
        currentDoc.volumetric,
        { width: w, height: h, depth: d },
        currentDoc.palette.id,
        now,
        'bottom-center',
      )
      const baseDoc = {
        ...currentDoc,
        meta: { ...currentDoc.meta, updatedAt: now },
        volumetric: nextVol,
      }
      const finalDoc = !nextVol.sync.hasManual3DEdits
        ? reconstructDocumentVolumetric(baseDoc, { now })
        : baseDoc
      commitDocument(
        { ...historyRef.current.present, document: finalDoc },
        translate(uiLocale, 'vol.dimensionsTitle'),
        { context: '3d' },
      )
    },
    [commitDocument, historyRef, uiLocale],
  )

  const handleUpdateVolumetricReconstructionConfig = useCallback(
    (patch: Parameters<typeof updateVolumetricReconstructionConfig>[1]) => {
      const currentDoc = historyRef.current.present.document
      if (!currentDoc.volumetric) return
      const now = new Date().toISOString()
      const nextVol = updateVolumetricReconstructionConfig(currentDoc.volumetric, patch)
      const baseDoc = {
        ...currentDoc,
        meta: { ...currentDoc.meta, updatedAt: now },
        volumetric: nextVol,
      }
      const finalDoc = !nextVol.sync.hasManual3DEdits
        ? reconstructDocumentVolumetric(baseDoc, { now })
        : baseDoc
      commitDocument(
        { ...historyRef.current.present, document: finalDoc },
        translate(uiLocale, 'vol.reconstructionTitle'),
        { context: '3d' },
      )
    },
    [commitDocument, historyRef, uiLocale],
  )

  const handleMaterializeVolumetricFace = useCallback(
    (faceId: VolumetricFaceId) => {
      const currentDoc = historyRef.current.present.document
      if (!currentDoc.volumetric) return
      const finalDoc = materializeOppositeMirrorOnFace(currentDoc, faceId)
      commitDocument(
        { ...historyRef.current.present, document: finalDoc },
        translate(uiLocale, 'vol.materializeMirror'),
        { context: '3d' },
      )
    },
    [commitDocument, historyRef, uiLocale],
  )

  const handleClearVolumetricFace = useCallback(
    (faceId: VolumetricFaceId) => {
      const currentDoc = historyRef.current.present.document
      if (!currentDoc.volumetric) return
      const finalDoc = clearVolumetricFaceBuffer(currentDoc, faceId)
      commitDocument(
        { ...historyRef.current.present, document: finalDoc },
        translate(uiLocale, 'vol.clearFace'),
        { context: '3d' },
      )
    },
    [commitDocument, historyRef, uiLocale],
  )

  const handleToggleVolumetricFaceVisible = useCallback(
    (faceId: VolumetricFaceId) => {
      const currentDoc = historyRef.current.present.document
      if (!currentDoc.volumetric) return
      const nextVisible = !currentDoc.volumetric.faces[faceId].visible
      const nextVol = updateVolumetricFaceMetadata(currentDoc.volumetric, faceId, {
        visible: nextVisible,
      })
      const baseDoc = {
        ...currentDoc,
        meta: { ...currentDoc.meta, updatedAt: new Date().toISOString() },
        volumetric: nextVol,
      }
      const finalDoc = !nextVol.sync.hasManual3DEdits
        ? reconstructDocumentVolumetric(baseDoc)
        : baseDoc
      commitDocument(
        { ...historyRef.current.present, document: finalDoc },
        translateActive('vol.commit.faceVisibility', {
          face: translateActive(`vol.face.${faceId}` as MessageId),
        }),
        { context: '3d' },
      )
    },
    [commitDocument, historyRef],
  )

  const handleToggleVolumetricFaceMirror = useCallback(
    (faceId: VolumetricFaceId) => {
      const currentDoc = historyRef.current.present.document
      if (!currentDoc.volumetric) return
      const nextMirror = !currentDoc.volumetric.faces[faceId].mirrorOpposite
      const nextVol = updateVolumetricFaceMetadata(currentDoc.volumetric, faceId, {
        mirrorOpposite: nextMirror,
      })
      const baseDoc = {
        ...currentDoc,
        meta: { ...currentDoc.meta, updatedAt: new Date().toISOString() },
        volumetric: nextVol,
      }
      const finalDoc = !nextVol.sync.hasManual3DEdits
        ? reconstructDocumentVolumetric(baseDoc)
        : baseDoc
      commitDocument(
        { ...historyRef.current.present, document: finalDoc },
        translateActive('vol.commit.faceMirror', {
          face: translateActive(`vol.face.${faceId}` as MessageId),
        }),
        { context: '3d' },
      )
    },
    [commitDocument, historyRef],
  )

  const handleConfirmVolumetricCopy = useCallback(() => {
    const current = historyRef.current.present
    if (current.document.volumetric !== undefined) return
    const nextDoc = enableVolumetricModeOnDocument(current.document)
    commitDocument(
      { ...current, document: nextDoc },
      translate(uiLocale, 'vol.enableTitle'),
      { context: '3d' },
    )
    setActiveVolumetricFaceId('front')
  }, [commitDocument, historyRef, uiLocale])

  const handleViewChange = useCallback(
    (view: WorkspaceViewMode) => {
      if (view !== '3d' && ws.activeView === '3d' && documentModel.volumetric !== undefined) {
        ws.notify(translate(uiLocale, 'vol.volumeKept'))
      }
      ws.setActiveView(view)
    },
    [documentModel.volumetric, uiLocale, ws],
  )
  const handleReconstructVolumetricNow = useCallback(() => {
    const currentDoc = historyRef.current.present.document
    if (!currentDoc.volumetric) return
    const nextDoc = reconstructDocumentVolumetric(currentDoc)
    commitDocument(
      { ...historyRef.current.present, document: nextDoc },
      translate(uiLocale, 'vol.reconstructNow'),
      { context: '3d' },
    )
    const voxelCount = nextDoc.volumetric?.voxelModel
      ? Object.values(nextDoc.volumetric.voxelModel.chunks).reduce(
          (sum, c) => sum + c.nonEmptyCount,
          0,
        )
      : 0
    ws.notify(translate(uiLocale, 'vol.notifyReconstructed', { voxels: voxelCount }))
  }, [commitDocument, historyRef, uiLocale, ws])

  const threeDSettings = useMemo(
    () => normalizeProject3DSettings(documentModel.threeD),
    [documentModel.threeD],
  )
  const threeDDragBaselineDocRef = useRef<typeof documentModel | null>(null)
  const handleUpdateThreeDSettings = useCallback(
    (
      next: Project3DSettings,
      options?: { readonly commit?: boolean; readonly label?: string },
    ) => {
      const normalized = normalizeProject3DSettings(next)
      if (options?.commit !== false) {
        const baselineDoc = threeDDragBaselineDocRef.current
        threeDDragBaselineDocRef.current = null
        commitDocument(
          {
            ...historyRef.current.present,
            document: {
              ...historyRef.current.present.document,
              threeD: normalized,
            },
          },
          options?.label ?? translate(uiLocale, 'vol.sidePanelTitle'),
          {
            ...(baselineDoc !== null ? { baselineDocument: baselineDoc } : {}),
            context: '3d',
          },
        )
        return
      }
      if (threeDDragBaselineDocRef.current === null) {
        threeDDragBaselineDocRef.current = historyRef.current.present.document
      }
      setHistory((current) => ({
        ...current,
        present: {
          ...current.present,
          document: {
            ...current.present.document,
            threeD: normalized,
          },
        },
      }))
    },
    [commitDocument, historyRef, setHistory],
  )

  const {
    symmetryGroups,
    setSymmetryGroups,
    symmetryGroupsRef,
    selectedGroupId,
    setSelectedGroupId,
    selectedSymGroup,
    updateSymmetryGroup,
    addSymmetryGroup,
    removeSymmetryGroup,
    resetSymmetryCenter,
    symmetrySegments,
  } = useSymmetryController({ width: surfaceWidth, height: surfaceHeight })

  const lastSyncedDocIdRef = useRef<string | null>(null)
  const lastSyncedPerspDimsRef = useRef<{ docId: string; width: number; height: number } | null>(null)
  useEffect(() => {
    const docChanged = lastSyncedDocIdRef.current !== documentModel.id
    if (docChanged) {
      lastSyncedDocIdRef.current = documentModel.id
      ws.setGridConfig(
        documentModel.grid ? normalizeGridConfig(documentModel.grid) : DEFAULT_GRID_CONFIG,
      )
      const persistedX = documentModel.symmetry.x ? (documentModel.symmetry.axes[0] ?? null) : null
      if (persistedX !== null && Number.isFinite(persistedX)) {
        setSymmetryGroups((groups) =>
          groups.map((g, idx) => (idx === 0 ? { ...g, centerX: persistedX } : g)),
        )
      }
    }
    const prevPersp = lastSyncedPerspDimsRef.current
    if (prevPersp === null || prevPersp.docId !== documentModel.id) {
      lastSyncedPerspDimsRef.current = {
        docId: documentModel.id,
        width: surfaceWidth,
        height: surfaceHeight,
      }
      if (documentModel.perspectiveGuides !== undefined) {
        ws.setPerspectiveGuides(
          normalizePerspectiveGuides(documentModel.perspectiveGuides, surfaceWidth, surfaceHeight),
        )
      } else {
        ws.setPerspectiveGuides((prev) =>
          createPerspectivePreset(prev.mode ?? '2-point', surfaceWidth, surfaceHeight, {
            ...prev,
            horizonY: Math.round(surfaceHeight / 2),
          }),
        )
      }
    } else if (prevPersp.width !== surfaceWidth || prevPersp.height !== surfaceHeight) {
      const scaleX = surfaceWidth / Math.max(1, prevPersp.width)
      const scaleY = surfaceHeight / Math.max(1, prevPersp.height)
      lastSyncedPerspDimsRef.current = {
        docId: documentModel.id,
        width: surfaceWidth,
        height: surfaceHeight,
      }
      ws.setPerspectiveGuides((prev) =>
        normalizePerspectiveGuides(
          {
            ...prev,
            horizonY:
              prev.horizonY !== undefined
                ? prev.horizonY * scaleY
                : Math.round(surfaceHeight / 2),
            points: prev.points.map((pt) => ({
              ...pt,
              x: pt.x * scaleX,
              y: pt.y * scaleY,
            })),
          },
          surfaceWidth,
          surfaceHeight,
        ),
      )
    }
  }, [
    documentModel.id,
    documentModel.grid,
    documentModel.perspectiveGuides,
    documentModel.symmetry.x,
    documentModel.symmetry.axes,
    surfaceWidth,
    surfaceHeight,
    setSymmetryGroups,
    ws.setGridConfig,
    ws.setPerspectiveGuides,
  ])

  const handleUpdatePerspectiveGuides = useCallback(
    (action: SetStateAction<PerspectiveGuideOptions>) => {
      const prev = ws.perspectiveGuidesRef.current
      const rawNext = typeof action === 'function' ? action(prev) : action
      const normalized = normalizePerspectiveGuides(rawNext, surfaceWidth, surfaceHeight)
      ws.setPerspectiveGuides(normalized)
      setHistory((curr) =>
        updateHistoryDocumentSilently(curr, (doc) => ({
          ...doc,
          perspectiveGuides: normalized,
        })),
      )
    },
    [setHistory, surfaceHeight, surfaceWidth, ws.perspectiveGuidesRef, ws.setPerspectiveGuides],
  )

  const handleUpdateGridConfig = useCallback(
    (next: GridConfig) => {
      const normalized = normalizeGridConfig(next)
      ws.setGridConfig(normalized)
      setHistory((curr) =>
        updateHistoryDocumentSilently(curr, (doc) => ({ ...doc, grid: normalized })),
      )
    },
    [setHistory, ws.setGridConfig],
  )

  const handleUpdateCustomGrid = useCallback(
    (next: Parameters<typeof ws.setCustomGrid>[0]) => {
      const resolved = typeof next === 'function' ? next(ws.customGridRef.current) : next
      ws.setCustomGrid(resolved)
      const synced = gridConfigFromLegacy(
        resolved,
        ws.isometricGridRef.current,
        ws.gridConfigRef.current,
      )
      setHistory((curr) =>
        updateHistoryDocumentSilently(curr, (doc) => ({ ...doc, grid: synced })),
      )
    },
    [setHistory, ws.customGridRef, ws.gridConfigRef, ws.isometricGridRef, ws.setCustomGrid],
  )

  const handleUpdateIsometricGrid = useCallback(
    (next: Parameters<typeof ws.setIsometricGrid>[0]) => {
      const resolved = typeof next === 'function' ? next(ws.isometricGridRef.current) : next
      ws.setIsometricGrid(resolved)
      const synced = gridConfigFromLegacy(
        ws.customGridRef.current,
        resolved,
        ws.gridConfigRef.current,
      )
      setHistory((curr) =>
        updateHistoryDocumentSilently(curr, (doc) => ({ ...doc, grid: synced })),
      )
    },
    [setHistory, ws.customGridRef, ws.gridConfigRef, ws.isometricGridRef, ws.setIsometricGrid],
  )

  const {
    isPlaying,
    setIsPlaying,
    previewPlaying,
    setPreviewPlaying,
    previewFrameIdx,
  } = usePlaybackEngine({
    documentModel,
    activeTagId: ws.activeTagId,
    activeTagIdRef: ws.activeTagIdRef,
    animationSpeedMultiplier: ws.animationSpeedMultiplier,
    historyRef,
    setHistory,
  })
  const [shortcutCaptureActive, setShortcutCaptureActive] = useState(false)
  const [shortcutsReferenceOpen, setShortcutsReferenceOpen] = useState(false)
  const [userGuideOpen, setUserGuideOpen] = useState(false)
  const [userGuideTopic, setUserGuideTopic] = useState<UserGuideTopicId>(DEFAULT_USER_GUIDE_TOPIC)
  const [settingsRequestedTab, setSettingsRequestedTab] = useState<{
    readonly tab: SettingsTab
    readonly nonce: number
  } | null>(null)

  useEffect(() => {
    ws.syncActiveTagWithDocument(documentModel)
  }, [documentModel, ws.syncActiveTagWithDocument])

  const [liveEffectsOverride, setLiveEffectsOverride, liveEffectsOverrideRef] =
    useSyncedState<readonly DocumentEffect[] | null>(null)
  const selectionMaskRef = useRef<Uint8Array | null>(null)
  selectionMaskRef.current = ws.selection?.mask ?? null

  const livePreviewPixelsRef = useRef<(() => Uint8ClampedArray | null) | null>(null)
  livePreviewPixelsRef.current = () => {
    const sn = ws.selectionNudgeSessionRef.current
    if (sn !== null) return sn.compositor.renderPreview()
    const mv = ws.moveSessionRef.current
    if (mv !== null && mv.compositor !== null) return mv.compositor.renderPreview()
    const fp = ws.floatingPasteSessionRef.current
    if (fp !== null) return fp.compositor.renderPreview()
    const tr = ws.transformSessionRef.current
    if (tr !== null) return tr.compositor.renderPreview()
    return null
  }

  const {
    composite,
    previewComposite,
    getCanvasRenderOptions,
    renderCompositeToCanvas,
  } = useEditorCanvasRenderer({
    documentModel: surfaceDocument,
    activeLayerId: surfaceSnapshot.activeLayerId,
    width: surfaceWidth,
    height: surfaceHeight,
    canvasRef: ws.canvasRef,
    historyRef: surfaceHistoryRef,
    renderedZoom: ws.renderedZoom,
    renderedZoomRef: ws.renderedZoomRef,
    viewportRef: ws.viewportRef,
    pan: ws.pan,
    canvasRotation: ws.canvasRotation,
    canvasRotationRef: ws.canvasRotationRef,
    prefs: ws.prefs,
    prefsRef: ws.prefsRef,
    gridConfig: ws.gridConfig,
    gridConfigRef: ws.gridConfigRef,
    customGrid: ws.customGrid,
    customGridRef: ws.customGridRef,
    isometricGrid: ws.isometricGrid,
    isometricGridRef: ws.isometricGridRef,
    perspectiveGuides: ws.perspectiveGuides,
    perspectiveGuidesRef: ws.perspectiveGuidesRef,
    postProcessing: ws.postProcessing,
    postProcessingRef: ws.postProcessingRef,
    selectionMask: ws.selection?.mask ?? null,
    selectionMaskRef,
    liveEffectsOverride,
    liveEffectsOverrideRef,
    livePreviewPixelsRef,
    previewPlaying,
    previewFrameIdx,
    editorActive: route === 'editor',
  })

  const realComposite = useMemo(
    () => buildExportComposite(documentModel, ws.postProcessing, ws.selection?.mask ?? null),
    [documentModel, ws.postProcessing, ws.selection],
  )

  const {
    viewportSize,
    applySurfaceTransform,
    scheduleZoomPanSync,
    applyImmediateZoomPan,
    computeFitZoom,
    zoomAt,
    focusPixel,
    fitView,
    resetCanvasRotation,
  } = useViewportZoomPan({
    width: surfaceWidth,
    height: surfaceHeight,
    viewportRef: ws.viewportRef,
    surfaceRef: ws.surfaceRef,
    zoomRef: ws.zoomRef,
    renderedZoomRef: ws.renderedZoomRef,
    panStateRef: ws.panStateRef,
    canvasRotationRef: ws.canvasRotationRef,
    setZoom: ws.setZoom,
    setRenderedZoom: ws.setRenderedZoom,
    setPan: ws.setPan,
    setCanvasRotation: ws.setCanvasRotation,
    notify: ws.notify,
    editorActive: route === 'editor',
    getWheelAction: () => ws.prefsRef.current.mouseWheelAction ?? 'zoom',
    onWheelBrushSize: (delta) =>
      ws.setBrushSize((s) => Math.max(1, Math.min(64, s + delta))),
  })

  const applyAnchoredZoomPreset = useCallback((nextZoom: number) => {
    const current = ws.zoomRef.current
    const viewport = ws.viewportRef.current
    if (viewport === null || !(current > 0) || !Number.isFinite(nextZoom)) {
      applyImmediateZoomPan(nextZoom, { x: 0, y: 0 })
      return
    }
    const factor = nextZoom / current
    if (!Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) < 0.0005) return
    const rect = viewport.getBoundingClientRect()
    zoomAt(rect.width / 2, rect.height / 2, factor)
  }, [applyImmediateZoomPan, zoomAt, ws.viewportRef, ws.zoomRef])

  const prevSurfaceGeomRef = useRef({ isVolumetric, w: surfaceWidth, h: surfaceHeight })
  useEffect(() => {
    const prev = prevSurfaceGeomRef.current
    if (
      prev.isVolumetric !== isVolumetric ||
      prev.w !== surfaceWidth ||
      prev.h !== surfaceHeight
    ) {
      prevSurfaceGeomRef.current = { isVolumetric, w: surfaceWidth, h: surfaceHeight }
      const raf = window.requestAnimationFrame(() => fitView({ silent: true }))
      return () => window.cancelAnimationFrame(raf)
    }
  }, [isVolumetric, surfaceWidth, surfaceHeight, fitView])

  const {
    galleryEntries,
    setGalleryEntries,
    trashEntries,
    galleryFolders,
    activeGalleryFolderId,
    setActiveGalleryFolderId,
    storageBackend,
    storageInitialized,
    deepLinkActive,
    lastSavedSignature,
    storageQuotaError,
    setStorageQuotaError,
    recoveryCandidate,
    syncedFileName,
    syncConflict,
    setSyncConflict,
    driveConnectionState,
    driveConnectionReason,
    driveNeedsAuth,
    driveSigningIn,
    driveUserEmail,
    driveSyncStatus,
    syncMetaByProject,
    cloudSyncConflict,
    pendingDriveMutation,
    timelapseStats,
    handleClearAllTimelapse,
    handleClearProjectTimelapse,
    refreshStudioStorage,
    createFreshDocument,
    handleCreateDocument,
    flushAutoSaveProject,
    handleSaveProject,
    handleOpenSavedProject,
    handleRestoreArtworkBackup,
    artworkBackupSummaries,
    handleRestoreRecovery,
    handleDiscardRecovery,
    handleExportPx,
    handleImportPxBytes,
    handleExportAseprite,
    handleExportPsd,
    handleOpenProjectFile,
    handleSaveProjectCopy,
    handleSyncProjectFile,
    handleResolveSyncConflict,
    handleSignInDrive,
    handleReconnectDrive,
    handleSignOutDrive,
    handleSyncDriveNow,
    handleResolveCloudSyncConflict,
    handleCancelCloudSyncConflict,
    handleConfirmDriveMutation,
    handleCancelDriveMutation,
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
  } = useStorageAndFileSync({
    documentModel,
    composite: realComposite,
    artworkStatsRef,
    autoSave: ws.prefs.autoSave,
    storageLocation: ws.prefs.storageLocation ?? 'device',
    timelapseEnabled: ws.prefs.timelapseEnabled !== false,
    backupEnabled: ws.prefs.backupEnabled === true,
    backupIntervalMinutes: ws.prefs.backupIntervalMinutes ?? 15,
    backupMaxCount: ws.prefs.backupMaxCount ?? 5,
    historyPastLength: history.past.length,
    commitRevision,
    setHistory,
    applyImmediateZoomPan,
    computeFitZoom,
    setPointer: ws.setPointer,
    setSelection: ws.setSelection,
    setLineCurveSession: ws.setLineCurveSession,
    lineCurveSessionRef: ws.lineCurveSessionRef,
    setLinePolylineSession: ws.setLinePolylineSession,
    linePolylineSessionRef: ws.linePolylineSessionRef,
    setTransformSession: ws.setTransformSession,
    transformSessionRef: ws.transformSessionRef,
    resetSymmetryCenter,
    setNewDocumentOpen: ws.setNewDocumentOpen,
    setGalleryOpen: ws.setGalleryOpen,
    onResetViewTo2D: useCallback(() => ws.setActiveView('2d'), [ws.setActiveView]),
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  const {
    references,
    activeReferenceId,
    setActiveReferenceId,
    addDroppedReferenceFiles,
    addReferenceFiles,
    handleDropImageAsLayer,
    handleDropImageAsArtwork,
    removeReference,
    toggleReferencePin,
    movePinnedReference,
    resizePinnedReference,
    setReferenceSampling,
  } = useReferenceBoardController({
    documentModel,
    commitDocument,
    notify: ws.notify,
    setReferenceOpen: ws.setReferenceOpen,
    setHistory,
    setGalleryEntries,
    applyImmediateZoomPan,
    computeFitZoom,
    setSelection: ws.setSelection,
    setGalleryOpen: ws.setGalleryOpen,
  })

  const findActiveSurfaceCel = useCallback(
    (snap: EditorSnapshot) =>
      findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId),
    [],
  )

  const {
    nudgeActiveSelection,
    commitSelectionNudgeSession,
    cancelSelectionNudgeSession,
  } = useSelectionNudge({
    historyRef: surfaceHistoryRef,
    composite,
    renderCompositeToCanvas,
    selection: ws.selection,
    selectionRef: ws.selectionRef,
    setSelection: ws.setSelection,
    selectionNudgeSessionRef: ws.selectionNudgeSessionRef,
    findActiveCel: findActiveSurfaceCel,
    commitDocument: commitSurfaceDocument,
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  const {
    clipboard,
    hasPersistedClipboard,
    findActiveCel,
    pasteOsImageBlob,
    handlePasteClipboardEvent,
    handleCopySelection,
    handleCutSelection,
    handleClearSelection,
    handlePasteSelection,
    handleDuplicateSelection,
    moveFloatingPasteSession,
    nudgeFloatingPasteSession,
    updateFloatingPasteSession,
    commitFloatingPasteSession,
    cancelFloatingPasteSession,
    handleSelectAllLayerContent,
    commitPolygonSelection,
    cancelPolygonSelection,
    clearSavedClipboard,
  } = useSelectionClipboard({
    historyRef: surfaceHistoryRef,
    composite,
    renderCompositeToCanvas,
    selection: ws.selection,
    setSelection: ws.setSelection,
    selectionRef: ws.selectionRef,
    selectionModeRef: ws.selectionModeRef,
    tool: ws.tool,
    selectionType: ws.selectionType,
    polygonDraftRef: ws.polygonDraftRef,
    polygonDraggingVertexRef: ws.polygonDraggingVertexRef,
    setPolygonDraft: ws.setPolygonDraft,
    setPolygonHover: ws.setPolygonHover,
    prefsRef: ws.prefsRef,
    floatingPasteSessionRef: ws.floatingPasteSessionRef,
    setFloatingPasteSession: ws.setFloatingPasteSession,
    floatingPasteDragRef: ws.floatingPasteDragRef,
    commitSelectionNudgeSession,
    commitDocument: commitSurfaceDocument,
    notify: ws.notify,
    setStorageQuotaError,
  })

  const toggleFloatingPasteTransform = useCallback(() => {
    updateFloatingPasteSession((s) => ({
      ...s,
      transformActive: !s.transformActive,
    }))
  }, [updateFloatingPasteSession])

  const {
    canPasteLayers,
    addEditorLayer,
    handleImportReferenceLayer,
    handleReferenceLayerFileChange,
    duplicateEditorLayers,
    deleteEditorLayers,
    moveEditorLayer,
    reorderEditorLayers,
    toggleLayerVisibility,
    toggleLayerLocked,
    toggleLayerAlphaLock,
    toggleGroupCollapsed,
    renameEditorLayer,
    changeLayerOpacity,
    handleChangeLayerBlendMode,
    handleChangeLayerColorTag,
    handleUpdateTilemapConfig,
    handleUpdateMagicConfig,
    handleToggleClippingMask,
    handleToggleCroppingMask,
    handleChangeFxOutline,
    handleToggleGroupMask,
    handleChangeFxColorOverlay,
    handleChangeFxPattern,
    handleToggleFxAntiAlias,
    handleRasterizeLayerFx,
    handleConvertToTilemap,
    handleUpdateReferenceConfig,
    handleMergeLayerDown,
    handleMergeSelectedLayers,
    handleMergeGroup,
    handleGroupLayers,
    handleUngroupLayer,
    handleRasterizeLayer,
    handleCopyLayers,
    handleCutLayers,
    handlePasteLayers,
    handleToggleLinkActiveCel,
    pendingLinkCelConfirm,
    confirmLinkActiveCel,
    cancelLinkActiveCel,
    toggleAllVisibility,
    toggleAllLocked,
    toggleLayerLinkOnDuplicate,
    applyCelOperation,
    handleApplyOutline,
    handleColorReplace,
    handleConvertColorMode,
  } = useLayerController({
    historyRef,
    width,
    height,
    activeColor: ws.activeColor,
    previousColor: ws.previousColor,
    activeAlpha: ws.activeAlpha,
    refLayerInputRef: ws.refLayerInputRef,
    findActiveCel,
    commitDocument,
    surfaceHistoryRef,
    surfaceWidth,
    surfaceHeight,
    commitSurfaceDocument,
    setTilesetOpen: ws.setTilesetOpen,
    afterConvertToTilemap: () => {
      // Keep classic convert on Sprite 2D + Tile Brush Palette (not Tileset/Tilemap editors).
      ws.setActiveView('2d')
      ws.setTileToolMode('tile-brush')
      ws.selectTool('brush')
      ws.setMoreToolsOpen(false)
    },
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  const {
    canPasteFrames,
    canPasteCels,
    addEditorFrames,
    duplicateEditorFrames,
    deleteEditorFrames,
    handleCopyFrames,
    handleCutFrames,
    handlePasteFrames,
    selectEditorFrame,
    stepEditorFrame,
    changeFramesDuration,
    handleSelectTag,
    handleReorderFrame,
    handleCreateFrameTag,
    handleUpdateFrameTag,
    handleDeleteFrameTag,
    handleChangeCelOpacity,
    handleChangeCelZIndex,
    handleChangeCelCustomData,
    handleShiftCels,
    handleLinkCels,
    handleUnlinkCels,
    handleCopyCels,
    handleCutCels,
    handlePasteCels,
    handleDeleteCels,
  } = useTimelineController({
    historyRef,
    documentModel,
    activeTagId: ws.activeTagId,
    setActiveTagId: ws.setActiveTagId,
    commitDocument,
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  const {
    handleExport,
    handleExportScaledPng,
    handleExportActiveLayerPng,
    handleExportSpriteSheet,
    handleExportGif,
    handleExportGlb,
    handleImportSpriteSheet,
    handleExportProjectJson,
    handleExportProjectPackage,
    handleExportGameReadyZip,
    handleExportPxtl,
    handleExportTimelapseVideo,
    handleImportPxtlBytes,
    handleImportProjectJson,
  } = useExportImportController({
    documentModel,
    composite: realComposite,
    artworkStatsRef,
    snapshot,
    selection: ws.selection,
    postProcessing: ws.postProcessing,
    animationSpeedMultiplier: ws.animationSpeedMultiplier,
    width,
    height,
    setHistory,
    applyImmediateZoomPan,
    computeFitZoom,
    setSelection: ws.setSelection,
    setExportModalOpen: ws.setExportModalOpen,
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  const {
    handleAddActiveToPalette,
    handleRemovePaletteColor,
    handleSortPalette,
    handleBatchRemoveColors,
    handleExportHexPalette,
    handleExportPalette,
    handleImportPaletteFile,
    handleLoadPalettePreset,
    handleAppendPaletteColors,
    handleReducePaletteColors,
    handleRemoveUnusedPaletteColors,
    handleClearPalette,
    handleApplyPalettePlacement,
  } = usePaletteController({
    documentModel,
    activeColor: ws.activeColor,
    commitDocument,
    notify: ws.notify,
  })

  // O(pixels x cels): only needed while the settings modal is open, never on every render.
  const uniqueColorCount = useMemo(
    () => (ws.settingsOpen ? countUniqueColorsInDocument(documentModel) : 0),
    [ws.settingsOpen, documentModel],
  )
  const tilesetTiles = useMemo(
    () =>
      computeActiveTilesetTiles(
        ws.tilesetOpen,
        activeLayer,
        documentModel,
        width,
        height,
      ),
    [ws.tilesetOpen, activeLayer, documentModel, width, height],
  )

  const {
    localPoint,
    canvasPoint,
    documentPoint,
    documentPosition,
    paintWithSymmetry,
    redrawLineCurveSession,
    commitLineCurveSession,
    cancelLineCurveSession,
    redrawLinePolylineSession,
    appendLinePolylineVertex,
    undoLinePolylineVertex,
    commitLinePolylineSession,
    cancelLinePolylineSession,
    updateTransformSession,
    enterTransformMode,
    commitTransformSession,
    cancelTransformSession,
  } = useOverlaySessions({
    width: surfaceWidth,
    height: surfaceHeight,
    composite,
    viewportRef: ws.viewportRef,
    canvasRef: ws.canvasRef,
    zoomRef: ws.zoomRef,
    canvasRotationRef: ws.canvasRotationRef,
    symmetryGroupsRef,
    symmetryOpenRef: ws.symmetryOpenRef,
    historyRef: surfaceHistoryRef,
    selectionRef: ws.selectionRef,
    lineCurveSessionRef: ws.lineCurveSessionRef,
    setLineCurveSession: ws.setLineCurveSession,
    curveHandleDragRef: ws.curveHandleDragRef,
    linePolylineSessionRef: ws.linePolylineSessionRef,
    setLinePolylineSession: ws.setLinePolylineSession,
    transformSessionRef: ws.transformSessionRef,
    setTransformSession: ws.setTransformSession,
    transformDragRef: ws.transformDragRef,
    findActiveCel,
    setSelection: ws.setSelection,
    renderCompositeToCanvas,
    commitSelectionNudgeSession,
    commitDocument: commitSurfaceDocument,
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  const handleSelectVolumetricFace = useCallback(
    (faceId: VolumetricFaceId, announce = false) => {
      if (ws.lineCurveSessionRef.current !== null) cancelLineCurveSession()
      if (ws.linePolylineSessionRef.current !== null) cancelLinePolylineSession()
      if (ws.floatingPasteSessionRef.current !== null) cancelFloatingPasteSession()
      if (ws.transformSessionRef.current !== null) cancelTransformSession()
      if (ws.selectionNudgeSessionRef.current !== null) cancelSelectionNudgeSession()
      ws.setSelection(null)
      setActiveVolumetricFaceId(faceId)
      if (announce) {
        ws.notify(
          translate(uiLocale, 'vol.notifyFaceSelected', {
            face: translate(uiLocale, `vol.face.${faceId}`),
          }),
        )
      }
    },
    [
      cancelFloatingPasteSession,
      cancelLineCurveSession,
      cancelLinePolylineSession,
      cancelSelectionNudgeSession,
      cancelTransformSession,
      uiLocale,
      ws,
    ],
  )

  const handleUndo = useCallback(() => {
    if (activeHistoryContext === '2d' && ws.floatingPasteSessionRef.current !== null) {
      cancelFloatingPasteSession()
      return
    }
    if (activeHistoryContext === '2d' && ws.transformSessionRef.current !== null) {
      cancelTransformSession()
      return
    }
    if (activeHistoryContext === '2d' && ws.selectionNudgeSessionRef.current !== null) {
      cancelSelectionNudgeSession()
      return
    }
    if (activeHistoryContext === '2d' && ws.lineCurveSessionRef.current !== null) {
      cancelLineCurveSession()
      return
    }
    if (activeHistoryContext === '2d' && ws.linePolylineSessionRef.current !== null) {
      cancelLinePolylineSession()
      return
    }
    historyHandleUndo()
  }, [
    activeHistoryContext,
    cancelFloatingPasteSession,
    cancelLineCurveSession,
    cancelLinePolylineSession,
    cancelSelectionNudgeSession,
    cancelTransformSession,
    historyHandleUndo,
    ws.floatingPasteSessionRef,
    ws.lineCurveSessionRef,
    ws.linePolylineSessionRef,
    ws.selectionNudgeSessionRef,
    ws.transformSessionRef,
  ])

  useEffect(() => {
    if (
      (ws.tool !== 'line' || ws.lineCurveMode) &&
      ws.linePolylineSessionRef.current !== null
    ) {
      commitLinePolylineSession()
    }
  }, [ws.tool, ws.lineCurveMode, ws.linePolylineSessionRef, commitLinePolylineSession])

  useEffect(() => {
    if (
      (ws.tool !== 'line' || !ws.lineCurveMode) &&
      ws.lineCurveSessionRef.current !== null
    ) {
      commitLineCurveSession()
    }
  }, [ws.tool, ws.lineCurveMode, ws.lineCurveSessionRef, commitLineCurveSession])

  useEffect(() => {
    if (ws.lineCurveSessionRef.current !== null) {
      commitLineCurveSession()
    }
    if (ws.linePolylineSessionRef.current !== null) {
      commitLinePolylineSession()
    }
  }, [
    history.present.activeLayerId,
    documentModel.activeFrameId,
    ws.lineCurveSessionRef,
    ws.linePolylineSessionRef,
    commitLineCurveSession,
    commitLinePolylineSession,
  ])

  const activeSurfaceCelId = findActiveCel(surfaceSnapshot)?.id ?? null
  useEffect(() => {
    const fp = ws.floatingPasteSessionRef.current
    if (fp === null) return
    if (
      isTilesetOrTilemapView ||
      fp.layerId !== surfaceSnapshot.activeLayerId ||
      fp.frameId !== surfaceDocument.activeFrameId ||
      (activeSurfaceCelId !== null && fp.celId !== activeSurfaceCelId)
    ) {
      cancelFloatingPasteSession()
    }
  }, [
    documentModel.id,
    surfaceSnapshot.activeLayerId,
    surfaceDocument.activeFrameId,
    activeSurfaceCelId,
    isTilesetOrTilemapView,
    ws.floatingPasteSessionRef,
    cancelFloatingPasteSession,
  ])

  const commitSelectionNudgeSessionRef = useRef(commitSelectionNudgeSession)
  commitSelectionNudgeSessionRef.current = commitSelectionNudgeSession

  useEffect(() => {
    const sn = ws.selectionNudgeSessionRef.current
    if (sn !== null && sn.docId !== surfaceDocument.id) {
      ws.selectionNudgeSessionRef.current = null
    }
  }, [surfaceDocument.id, ws.selectionNudgeSessionRef])

  useEffect(() => {
    if (ws.selectionNudgeSessionRef.current !== null) {
      commitSelectionNudgeSessionRef.current()
    }
  }, [ws.tool, ws.selectionNudgeSessionRef])

  useEffect(() => {
    const sn = ws.selectionNudgeSessionRef.current
    if (sn === null) return
    if (
      isTilesetOrTilemapView ||
      sn.layerId !== surfaceSnapshot.activeLayerId ||
      sn.frameId !== surfaceDocument.activeFrameId ||
      (activeSurfaceCelId !== null && sn.celId !== activeSurfaceCelId)
    ) {
      commitSelectionNudgeSessionRef.current()
    }
  }, [
    surfaceSnapshot.activeLayerId,
    surfaceDocument.activeFrameId,
    activeSurfaceCelId,
    isTilesetOrTilemapView,
    ws.selectionNudgeSessionRef,
  ])

  useEffect(() => {
    const tr = ws.transformSessionRef.current
    if (tr === null) return
    if (
      isTilesetOrTilemapView ||
      (activeSurfaceCelId !== null && tr.celId !== activeSurfaceCelId)
    ) {
      cancelTransformSession()
    }
  }, [
    documentModel.id,
    surfaceSnapshot.activeLayerId,
    surfaceDocument.activeFrameId,
    activeSurfaceCelId,
    isTilesetOrTilemapView,
    ws.transformSessionRef,
    cancelTransformSession,
  ])

  const commitFloatingPasteSessionRef = useRef(commitFloatingPasteSession)
  commitFloatingPasteSessionRef.current = commitFloatingPasteSession
  const commitTransformSessionRef = useRef(commitTransformSession)
  commitTransformSessionRef.current = commitTransformSession
  const commitLineCurveSessionRef = useRef(commitLineCurveSession)
  commitLineCurveSessionRef.current = commitLineCurveSession
  const commitLinePolylineSessionRef = useRef(commitLinePolylineSession)
  commitLinePolylineSessionRef.current = commitLinePolylineSession
  const cancelPolygonSelectionRef = useRef(cancelPolygonSelection)
  cancelPolygonSelectionRef.current = cancelPolygonSelection

  useEffect(() => {
    if (!ws.resizeDialogOpen) return
    commitSelectionNudgeSessionRef.current()
    commitFloatingPasteSessionRef.current()
    commitTransformSessionRef.current()
    commitLineCurveSessionRef.current()
    commitLinePolylineSessionRef.current()
    cancelPolygonSelectionRef.current()
    moveSessionRef.current = null
  }, [ws.resizeDialogOpen])

  const prevSessionDimsRef = useRef({ width: surfaceWidth, height: surfaceHeight })
  useLayoutEffect(() => {
    const prev = prevSessionDimsRef.current
    if (prev.width === surfaceWidth && prev.height === surfaceHeight) return
    prevSessionDimsRef.current = { width: surfaceWidth, height: surfaceHeight }
    ws.selectionNudgeSessionRef.current = null
    moveSessionRef.current = null
    if (ws.floatingPasteSessionRef.current !== null) {
      ws.floatingPasteSessionRef.current = null
      ws.setFloatingPasteSession(null)
    }
    if (ws.transformSessionRef.current !== null) {
      ws.transformSessionRef.current = null
      ws.setTransformSession(null)
    }
    if (ws.lineCurveSessionRef.current !== null) {
      ws.lineCurveSessionRef.current = null
      ws.setLineCurveSession(null)
    }
    if (ws.linePolylineSessionRef.current !== null) {
      ws.linePolylineSessionRef.current = null
      ws.setLinePolylineSession(null)
    }
    if (ws.polygonDraftRef.current.length > 0) {
      ws.polygonDraftRef.current = []
      ws.setPolygonDraft([])
      ws.setPolygonHover(null)
    }
    ws.setSelection(null)
  }, [surfaceWidth, surfaceHeight, ws])

  const handleShapeDragChange = useCallback(
    (active: boolean) => {
      ws.setShapeDragActive(active)
      if (!active) ws.setShapeModifier('none')
    },
    [ws.setShapeDragActive, ws.setShapeModifier],
  )

  useEffect(() => {
    ws.setLightingDragPreview(null)
  }, [ws.tool, ws.setLightingDragPreview])

  const handleCancelShapeDrag = useCallback(() => {
    ws.setShapeDragActive(false)
    ws.setShapeModifier('none')
    ws.setLightingDragPreview(null)
  }, [ws.setShapeDragActive, ws.setShapeModifier, ws.setLightingDragPreview])

  const {
    snapPointWithGuides,
    beginStroke,
    continueStroke,
    continueStrokeSamples,
    finishStroke,
    promoteLineStrokeToPolyline,
    performBucketFillAt,
  } = useStrokeEngine({
    historyRef: surfaceHistoryRef,
    strokeRef: ws.strokeRef,
    toolRef: ws.toolRef,
    shapeModeRef: ws.shapeModeRef,
    brushModeRef: ws.brushModeRef,
    ditherPatternRef: ws.ditherPatternRef,
    shadingModeRef: ws.shadingModeRef,
    bucketOptionsRef: ws.bucketOptionsRef,
    brushSizeRef: ws.brushSizeRef,
    brushOpacityRef: ws.brushOpacityRef,
    prefsRef: ws.prefsRef,
    symmetryGroupsRef,
    symmetryOpenRef: ws.symmetryOpenRef,
    paletteLockedRef: ws.paletteLockedRef,
    snapToGuidesRef: ws.snapToGuidesRef,
    gridConfigRef: ws.gridConfigRef,
    customGridRef: ws.customGridRef,
    isometricGridRef: ws.isometricGridRef,
    perspectiveGuidesRef: ws.perspectiveGuidesRef,
    activeCustomObjectIdRef: ws.activeCustomObjectIdRef,
    customObjectsRef: ws.customObjectsRef,
    activeCustomBrushIdRef: ws.activeCustomBrushIdRef,
    customBrushesRef: ws.customBrushesRef,
    activeColorRef: ws.activeColorRef,
    activeAlphaRef: ws.activeAlphaRef,
    watercolorModeRef: ws.watercolorModeRef,
    sprayModeRef: ws.sprayModeRef,
    sprayIntensityRef: ws.sprayIntensityRef,
    liquifyModeRef: ws.liquifyModeRef,
    liquifyIntensityRef: ws.liquifyIntensityRef,
    stabilizerRef: ws.stabilizerRef,
    lineCurveModeRef: ws.lineCurveModeRef,
    perfectAngleRef: ws.perfectAngleRef,
    shapePerfectRatioRef: ws.shapePerfectRatioRef,
    shapeCenterOriginRef: ws.shapeCenterOriginRef,
    polygonSidesRef: ws.polygonSidesRef,
    polygonCornerRadiusRef: ws.polygonCornerRadiusRef,
    shapeModifierRef: ws.shapeModifierRef,
    onShapeDragChange: handleShapeDragChange,
    strokeAutoAaRef: ws.strokeAutoAaRef,
    selectionRef: ws.selectionRef,
    lineCurveSessionRef: ws.lineCurveSessionRef,
    setLineCurveSession: ws.setLineCurveSession,
    linePolylineSessionRef: ws.linePolylineSessionRef,
    setLinePolylineSession: ws.setLinePolylineSession,
    previousColor: ws.previousColor,
    findActiveCel,
    paintWithSymmetry,
    redrawLineCurveSession,
    redrawLinePolylineSession,
    renderCompositeToCanvas,
    commitDocument: commitSurfaceDocument,
    notify: ws.notify,
    setStatus: ws.setStatus,
    lightingToolOptionsRef: ws.lightingToolOptionsRef,
    onLightingDragPreviewChange: ws.setLightingDragPreview,
  })

  const stepEditorLayer = useCallback(
    (delta: -1 | 1): void => {
      const current = historyRef.current.present
      const visibleIds = flattenVisibleLayerTree(current.document).map((r) => r.layerId)
      const order = visibleIds.includes(current.activeLayerId)
        ? visibleIds
        : [...getAllLayerIdsBottomToTop(current.document)].reverse()
      if (order.length <= 1) return
      const idx = order.indexOf(current.activeLayerId)
      const nextIdx = idx < 0 ? 0 : Math.min(order.length - 1, Math.max(0, idx + delta))
      const nextId = order[nextIdx]
      if (nextId === undefined || nextId === current.activeLayerId) return
      const name =
        current.document.layers[nextId]?.name ?? translate(uiLocale, 'msg.layerPrefix.layer')
      commitDocument(
        { ...current, activeLayerId: nextId },
        translate(uiLocale, 'msg.selectLayer', { name }),
      )
      if (ws.prefsRef.current.layerFlashEnabled ?? true) {
        ws.notify(translate(uiLocale, 'msg.activeLayer', { name }))
      }
    },
    [historyRef, commitDocument, ws.prefsRef, ws.notify, uiLocale],
  )

  const handleSwapColors = useCallback(() => {
    ws.selectColor(ws.previousColor)
    ws.notify(translate(uiLocale, 'msg.swappedColors'))
  }, [ws.selectColor, ws.previousColor, ws.notify, uiLocale])

  const currentToolOptionsSlice = useMemo(
    () => ({
      brushSize: ws.brushSize,
      brushOpacity: ws.brushOpacity,
      brushMode: ws.brushMode,
      ditherPattern: ws.ditherPattern,
      shadingMode: ws.shadingMode,
      shapeMode: ws.shapeMode,
      selectionType: ws.selectionType,
      bucketOptions: ws.bucketOptions,
      wandOptions: ws.wandOptions,
      colorRangeOptions: ws.colorRangeOptions,
      eyedropperSamplingMode: ws.eyedropperSamplingMode,
      watercolorMode: ws.watercolorMode,
      sprayMode: ws.sprayMode,
      sprayIntensity: ws.sprayIntensity,
      liquifyMode: ws.liquifyMode,
      stabilizer: ws.stabilizer,
      strokeAutoAa: ws.strokeAutoAa,
      perfectAngle: ws.perfectAngle,
      lineCurveMode: ws.lineCurveMode,
      polygonSides: ws.polygonSides,
      polygonCornerRadius: ws.polygonCornerRadius,
      shapePerfectRatio: ws.shapePerfectRatio,
      shapeCenterOrigin: ws.shapeCenterOrigin,
      lightingToolOptions: ws.lightingToolOptions,
    }),
    [
      ws.brushSize,
      ws.brushOpacity,
      ws.brushMode,
      ws.ditherPattern,
      ws.shadingMode,
      ws.shapeMode,
      ws.selectionType,
      ws.bucketOptions,
      ws.wandOptions,
      ws.colorRangeOptions,
      ws.eyedropperSamplingMode,
      ws.watercolorMode,
      ws.sprayMode,
      ws.sprayIntensity,
      ws.liquifyMode,
      ws.stabilizer,
      ws.strokeAutoAa,
      ws.perfectAngle,
      ws.lineCurveMode,
      ws.polygonSides,
      ws.polygonCornerRadius,
      ws.shapePerfectRatio,
      ws.shapeCenterOrigin,
      ws.lightingToolOptions,
    ],
  )

  const isActiveToolModified = useMemo(
    () => isToolOptionsModified(ws.tool, currentToolOptionsSlice),
    [ws.tool, currentToolOptionsSlice],
  )

  const handleResetActiveTool = useCallback(() => {
    const next = resetToolOptionsToDefault(ws.tool, currentToolOptionsSlice)
    ws.setBrushSize(next.brushSize)
    ws.setBrushOpacity(next.brushOpacity)
    ws.setBrushMode(next.brushMode)
    ws.setDitherPattern(next.ditherPattern)
    ws.setShadingMode(next.shadingMode)
    ws.setShapeMode(next.shapeMode)
    ws.setSelectionType(next.selectionType)
    ws.setBucketOptions(next.bucketOptions)
    ws.setWandOptions(next.wandOptions)
    ws.setColorRangeOptions(next.colorRangeOptions)
    ws.setEyedropperSamplingMode(next.eyedropperSamplingMode)
    ws.setWatercolorMode(next.watercolorMode)
    ws.setSprayMode(next.sprayMode)
    ws.setSprayIntensity(next.sprayIntensity)
    ws.setLiquifyMode(next.liquifyMode)
    ws.setStabilizer(next.stabilizer)
    ws.setStrokeAutoAa(next.strokeAutoAa)
    ws.setPerfectAngle(next.perfectAngle)
    ws.setLineCurveMode(next.lineCurveMode)
    ws.setPolygonSides(next.polygonSides)
    ws.setPolygonCornerRadius(next.polygonCornerRadius)
    ws.setShapePerfectRatio(next.shapePerfectRatio)
    ws.setShapeCenterOrigin(next.shapeCenterOrigin)
    ws.setLightingToolOptions(next.lightingToolOptions)
    ws.notify(translate(uiLocale, 'pro.rail.resetTool'))
  }, [ws, currentToolOptionsSlice, uiLocale])

  const handleApplyToolPreset = useCallback(
    (p: ToolPreset) => {
      const targetTool = resolveToolPresetTarget(p)
      if (p.tool) {
        ws.selectTool(targetTool)
      }
      ws.setBrushSize(p.brushSize)
      ws.setBrushOpacity(Math.max(0, Math.min(100, Math.round(p.opacity))))
      ws.setBrushMode(p.brushMode)
      if (p.brushMode === 'spray-opacity') {
        ws.setSprayMode('opacity')
      } else if (p.brushMode === 'spray') {
        ws.setSprayMode(p.sprayMode ?? 'size')
      } else if (p.sprayMode !== undefined) {
        ws.setSprayMode(p.sprayMode)
      }
      if (p.sprayIntensity !== undefined) ws.setSprayIntensity(p.sprayIntensity)
      if (p.ditherPattern !== undefined) ws.setDitherPattern(p.ditherPattern)
      if (p.shadingMode !== undefined) ws.setShadingMode(p.shadingMode)
      if (p.watercolorMode !== undefined) ws.setWatercolorMode(p.watercolorMode)
      if (p.strokeAutoAa !== undefined) ws.setStrokeAutoAa(p.strokeAutoAa)
      if (p.polygonSides !== undefined) ws.setPolygonSides(p.polygonSides)
      if (p.polygonCornerRadius !== undefined) ws.setPolygonCornerRadius(p.polygonCornerRadius)
      if (p.shapePerfectRatio !== undefined) ws.setShapePerfectRatio(p.shapePerfectRatio)
      if (p.shapeCenterOrigin !== undefined) ws.setShapeCenterOrigin(p.shapeCenterOrigin)
      if (p.perfectAngle !== undefined) ws.setPerfectAngle(p.perfectAngle)
      if (p.lineCurveMode !== undefined) ws.setLineCurveMode(p.lineCurveMode)
      if (p.liquifyMode !== undefined) ws.setLiquifyMode(p.liquifyMode)
      if (p.selectionType !== undefined) ws.setSelectionType(p.selectionType)
      if (p.eyedropperSamplingMode !== undefined) {
        ws.setEyedropperSamplingMode(p.eyedropperSamplingMode)
      }
      if (p.bucketOptions !== undefined) ws.setBucketOptions(p.bucketOptions)
      if (p.wandOptions !== undefined) ws.setWandOptions(p.wandOptions)
      if (p.colorRangeOptions !== undefined) ws.setColorRangeOptions(p.colorRangeOptions)
      if (p.lightingToolOptions !== undefined) ws.setLightingToolOptions(p.lightingToolOptions)
      if (p.rotAngleDeg !== undefined) ws.setRotAngleDeg(p.rotAngleDeg)
      ws.setActiveCustomBrushId(p.customBrushId ?? null)
      ws.setActiveCustomObjectId(null)
      ws.setPrefs((curr) => ({ ...curr, pixelPerfect: p.pixelPerfect }))
      ws.setStabilizer(p.stabilizer)
      ws.setShapeMode(p.shapeMode)
      ws.notify(translate(uiLocale, 'msg.loadedPreset', { name: p.name }))
    },
    [ws, uiLocale],
  )

  const handleApplyWorkspaceLayout = useCallback(
    (layout: SavedWorkspaceLayout) => {
      const applied = applySavedWorkspaceLayoutToProfile(
        layout,
        ws.activeProfile,
        ws.activeProfileId,
      )
      ws.setPrefs((curr) =>
        patchWorkspaceProfileInPrefs(
          { ...curr, activeWorkspaceLayoutId: layout.id },
          ws.activeProfileId,
          applied,
        ),
      )
      ws.notify(translate(uiLocale, 'pro.workspace.appliedLayout', { name: layout.name }))
    },
    [ws, uiLocale],
  )

  const handleSaveCurrentWorkspaceLayout = useCallback(() => {
    const customLayouts = ws.prefs.savedWorkspaceLayouts ?? []
    const count = customLayouts.length + 1
    const res = saveCustomWorkspaceLayout(
      customLayouts,
      `${translate(uiLocale, 'pro.workspace.quickLayout')} ${count}`,
      ws.activeProfile,
    )
    ws.setPrefs((curr) => ({
      ...curr,
      savedWorkspaceLayouts: res.nextLayouts,
      activeWorkspaceLayoutId: res.created.id,
    }))
    ws.notify(translate(uiLocale, 'pro.workspace.appliedLayout', { name: res.created.name }))
  }, [ws, uiLocale])

  const updateFloatingBounds = useCallback(
    (panelKey: 'preview' | 'properties', bounds: FloatingPanelBounds | null) => {
      ws.setPrefs((curr) => {
        const next = { ...(curr.floatingPanelBounds ?? {}) }
        if (bounds === null) {
          delete next[panelKey]
        } else {
          next[panelKey] = bounds
        }
        return { ...curr, floatingPanelBounds: next }
      })
    },
    [ws.setPrefs],
  )

  const anyModalOpen =
    route !== 'editor' ||
    ws.settingsOpen ||
    ws.galleryOpen ||
    ws.newDocumentOpen ||
    ws.exportModalOpen ||
    ws.additionalToolsOpen ||
    ws.resizeDialogOpen ||
    ws.presetsDialogOpen ||
    ws.projectPropsOpen ||
    ws.colorPickerOpen ||
    shortcutsReferenceOpen ||
    userGuideOpen ||
    unsavedChangesOpen ||
    missingProjectId !== null ||
    recoveryCandidate !== null ||
    syncConflict !== null ||
    cloudSyncConflict !== null ||
    pendingDriveMutation !== null ||
    pendingLinkCelConfirm !== null ||
    (isPixelTo3DActive && !hasVolumetricData)

  const { runGestureAction } = useKeyboardShortcuts({
    selection: ws.selection,
    clipboard,
    noUiMode: ws.noUiMode,
    modalOpen: anyModalOpen,
    disableClassicShortcuts: isTilesetOrTilemapView,
    keyboardShortcuts: ws.prefs.keyboardShortcuts,
    shortcutCaptureActive,
    spaceRef: ws.spaceRef,
    shiftKeyRef: ws.shiftKeyRef,
    toolRef: ws.toolRef,
    selectionTypeRef: ws.selectionTypeRef,
    polygonDraftRef: ws.polygonDraftRef,
    transformSessionRef: ws.transformSessionRef,
    floatingPasteSessionRef: ws.floatingPasteSessionRef,
    selectionNudgeSessionRef: ws.selectionNudgeSessionRef,
    lineCurveSessionRef: ws.lineCurveSessionRef,
    linePolylineSessionRef: ws.linePolylineSessionRef,
    strokeRef: ws.strokeRef,
    onSetShapeModifier: ws.setShapeModifier,
    handleUndo,
    handleRedo,
    handleSelectAllLayerContent,
    handleCopySelection,
    handleCutSelection,
    handlePasteSelection,
    handlePasteClipboardEvent,
    handleDuplicateSelection,
    handleClearSelection,
    handleAddLayer: () => addEditorLayer('raster'),
    handleDuplicateActiveLayer: () =>
      duplicateEditorLayers([historyRef.current.present.activeLayerId]),
    handleMergeActiveLayerDown: () =>
      handleMergeLayerDown(historyRef.current.present.activeLayerId),
    handleToggleActiveLayerVisibility: () =>
      toggleLayerVisibility([historyRef.current.present.activeLayerId]),
    stepEditorLayer,
    pasteOsImageBlob,
    commitFloatingPasteSession,
    cancelFloatingPasteSession,
    nudgeFloatingPasteSession,
    toggleFloatingPasteTransform,
    nudgeActiveSelection,
    commitSelectionNudgeSession,
    cancelSelectionNudgeSession,
    updateTransformSession,
    commitTransformSession,
    editingPerspectiveGuidesRef: ws.editingPerspectiveGuidesRef,
    setEditingPerspectiveGuides: ws.setEditingPerspectiveGuides,
    enterTransformMode,
    cancelTransformSession,
    commitLineCurveSession,
    cancelLineCurveSession,
    commitLinePolylineSession,
    cancelLinePolylineSession,
    commitPolygonSelection,
    cancelPolygonSelection,
    selectTool: ws.selectTool,
    stepEditorFrame,
    onTogglePlayback: () => setIsPlaying((p) => !p),
    fitView,
    setSelection: ws.setSelection,
    setNoUiMode: ws.setNoUiMode,
    setSettingsOpen: ws.setSettingsOpen,
    setShortcutsReferenceOpen,
    setColorPickerOpen: ws.setColorPickerOpen,
    setMoreToolsOpen: ws.setMoreToolsOpen,
    setPanelsManagerOpen: ws.setPanelsManagerOpen,
    setZoomMenuOpen: ws.setZoomMenuOpen,
    setBookmarkPopover: ws.setBookmarkPopover,
    setSizeBoardOpen: ws.setSizeBoardOpen,
    setSqueezeMenuOpen: ws.setSqueezeMenuOpen,
    setBrushSize: ws.setBrushSize,
    onSpaceHeldChange: ws.setSpaceHeld,
    onAltHeldChange: ws.setAltHeld,
    holdSpaceOverride: ws.prefs.holdSpaceOverride,
    holdAltOverride: ws.prefs.holdAltOverride,
    onSwapColors: handleSwapColors,
    onOpenTextTool: () => ws.openAdditionalTool('text'),
    onTogglePropertiesPanel: () => ws.setPropertiesOpen((v) => !v),
    onZoomIn: () => {
      const next = clampZoom(ws.zoomRef.current * 1.25)
      applyAnchoredZoomPreset(next)
      ws.notify(translate(uiLocale, 'msg.zoomIn', { pct: Math.round(next * 100) }))
    },
    onZoomOut: () => {
      const next = clampZoom(ws.zoomRef.current / 1.25)
      applyAnchoredZoomPreset(next)
      ws.notify(translate(uiLocale, 'msg.zoomOut', { pct: Math.round(next * 100) }))
    },
    onDeselect: () => {
      if (ws.selectionRef.current === null) return
      commitSelectionNudgeSession()
      ws.setSelection(null)
      ws.notify(translate(uiLocale, 'msg.selectionCleared'))
    },
    onInvertSelection: () => {
      commitSelectionNudgeSession()
      ws.setSelection((curr) => invertEditorSelection(curr, surfaceWidth, surfaceHeight))
      ws.notify(translate(uiLocale, 'ctxRail.extra.selInvertedNotify'))
    },
  })

  const {
    moveSessionRef,
    selectionStartRef,
    symKnobDragRef,
    squeezeHoverActionRef,
    onStartPerspectiveVpDrag,
    onStartPerspectiveHorizonDrag,
    onStartSelectionMoveHandleDrag,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  } = usePointerAndGestureController({
    documentModel: surfaceDocument,
    snapshot: surfaceSnapshot,
    width: surfaceWidth,
    height: surfaceHeight,
    composite,
    activeColor: ws.activeColor,
    previousColor: ws.previousColor,
    previousTool: ws.previousTool,
    squeezeMenuOpen: ws.squeezeMenuOpen,
    tilesetTiles,
    viewportRef: ws.viewportRef,
    canvasRef: ws.canvasRef,
    historyRef: surfaceHistoryRef,
    strokeRef: ws.strokeRef,
    spaceRef: ws.spaceRef,
    shiftKeyRef: ws.shiftKeyRef,
    toolRef: ws.toolRef,
    setTool: ws.setTool,
    selectionTypeRef: ws.selectionTypeRef,
    selectionModeRef: ws.selectionModeRef,
    selectionRef: ws.selectionRef,
    setSelection: ws.setSelection,
    bucketOptionsRef: ws.bucketOptionsRef,
    wandOptionsRef: ws.wandOptionsRef,
    colorRangeOptionsRef: ws.colorRangeOptionsRef,
    setColorRangeOptions: ws.setColorRangeOptions,
    eyedropperSamplingModeRef: ws.eyedropperSamplingModeRef,
    shadingModeRef: ws.shadingModeRef,
    brushSizeRef: ws.brushSizeRef,
    setBrushSize: ws.setBrushSize,
    brushOpacityRef: ws.brushOpacityRef,
    setBrushOpacity: ws.setBrushOpacity,
    activeAlphaRef: ws.activeAlphaRef,
    setActiveAlpha: ws.setActiveAlpha,
    watercolorModeRef: ws.watercolorModeRef,
    prefsRef: ws.prefsRef,
    setPrefs: ws.setPrefs,
    snapToGuidesRef: ws.snapToGuidesRef,
    gridConfigRef: ws.gridConfigRef,
    polygonDraftRef: ws.polygonDraftRef,
    polygonDraggingVertexRef: ws.polygonDraggingVertexRef,
    setPolygonDraft: ws.setPolygonDraft,
    setPolygonHover: ws.setPolygonHover,
    zoomRef: ws.zoomRef,
    renderedZoomRef: ws.renderedZoomRef,
    panStateRef: ws.panStateRef,
    setPan: ws.setPan,
    canvasRotationRef: ws.canvasRotationRef,
    setCanvasRotation: ws.setCanvasRotation,
    tileToolModeRef: ws.tileToolModeRef,
    setTileToolMode: ws.setTileToolMode,
    activeTileRef: ws.activeTileRef,
    setActiveTile: ws.setActiveTile,
    selectedTileIdsRef: ws.selectedTileIdsRef,
    setSelectedTileIds: ws.setSelectedTileIds,
    tilePlacementModeRef: ws.tilePlacementModeRef,
    lineCurveModeRef: ws.lineCurveModeRef,
    perfectAngleRef: ws.perfectAngleRef,
    lineCurveSessionRef: ws.lineCurveSessionRef,
    setLineCurveSession: ws.setLineCurveSession,
    curveHandleDragRef: ws.curveHandleDragRef,
    linePolylineSessionRef: ws.linePolylineSessionRef,
    setLinePolylineSession: ws.setLinePolylineSession,
    transformSessionRef: ws.transformSessionRef,
    transformDragRef: ws.transformDragRef,
    floatingPasteSessionRef: ws.floatingPasteSessionRef,
    floatingPasteDragRef: ws.floatingPasteDragRef,
    setPointer: ws.setPointer,
    setBucketDragLine: ws.setBucketDragLine,
    setSqueezeMenuOpen: ws.setSqueezeMenuOpen,
    setNoUiMode: ws.setNoUiMode,
    setSymmetryGroups,
    setStatus: ws.setStatus,
    notify: ws.notify,
    selectColor: ws.selectColor,
    selectTool: ws.selectTool,
    onSwapColors: handleSwapColors,
    handleUndo,
    handleRedo,
    stepEditorFrame,
    fitView,
    applySurfaceTransform,
    applyImmediateZoomPan,
    scheduleZoomPanSync,
    zoomAt,
    localPoint,
    canvasPoint,
    documentPoint,
    documentPosition,
    getCanvasRenderOptions,
    renderCompositeToCanvas,
    commitDocument: commitSurfaceDocument,
    findActiveCel,
    commitPolygonSelection,
    redrawLineCurveSession,
    commitLineCurveSession,
    redrawLinePolylineSession,
    appendLinePolylineVertex,
    commitLinePolylineSession,
    cancelLinePolylineSession,
    promoteLineStrokeToPolyline,
    updateTransformSession,
    commitTransformSession,
    moveFloatingPasteSession,
    updateFloatingPasteSession,
    commitFloatingPasteSession,
    snapPointWithGuides,
    beginStroke,
    continueStroke,
    continueStrokeSamples,
    finishStroke,
    onCancelShapeDrag: handleCancelShapeDrag,
    performBucketFillAt,
    editingPerspectiveGuidesRef: ws.editingPerspectiveGuidesRef,
    setEditingPerspectiveGuides: ws.setEditingPerspectiveGuides,
    perspectiveGuidesRef: ws.perspectiveGuidesRef,
    setPerspectiveGuides: handleUpdatePerspectiveGuides,
    moveSessionRef: ws.moveSessionRef,
    commitSelectionNudgeSession,
  })

  const pointerInputTypeRef = useRef<string>('mouse')
  const [selectionMoveHover, setSelectionMoveHover] = useState(false)

  const updateSelectionMoveHover = useCallback(
    (
      clientPt: { readonly clientX: number; readonly clientY: number } | null,
      pointerType?: string,
      ctrlOrMeta?: boolean,
    ) => {
      if (pointerType !== undefined && pointerType !== '') {
        pointerInputTypeRef.current = pointerType
      }
      if (
        clientPt === null ||
        pointerInputTypeRef.current === 'touch' ||
        ctrlOrMeta ||
        ws.spaceRef.current ||
        ws.toolRef.current !== 'selection' ||
        ws.selectionModeRef.current !== 'replace' ||
        ws.selectionRef.current === null ||
        ws.polygonDraftRef.current.length > 0 ||
        ws.transformSessionRef.current !== null ||
        ws.floatingPasteSessionRef.current !== null ||
        ws.lineCurveSessionRef.current !== null ||
        ws.linePolylineSessionRef.current !== null ||
        selectionStartRef.current !== null ||
        ws.squeezeMenuOpen ||
        ws.editingPerspectiveGuidesRef.current
      ) {
        setSelectionMoveHover((prev) => (prev ? false : prev))
        return
      }
      const inside = isPointInEditorSelection(ws.selectionRef.current, documentPoint(clientPt))
      setSelectionMoveHover((prev) => (prev === inside ? prev : inside))
    },
    [
      documentPoint,
      selectionStartRef,
      ws.editingPerspectiveGuidesRef,
      ws.floatingPasteSessionRef,
      ws.lineCurveSessionRef,
      ws.linePolylineSessionRef,
      ws.polygonDraftRef,
      ws.selectionModeRef,
      ws.selectionRef,
      ws.spaceRef,
      ws.squeezeMenuOpen,
      ws.toolRef,
      ws.transformSessionRef,
    ],
  )

  useEffect(() => {
    if (
      ws.tool !== 'selection' ||
      ws.selectionMode !== 'replace' ||
      ws.selection === null ||
      ws.polygonDraft.length > 0 ||
      ws.transformSession !== null ||
      ws.floatingPasteSession !== null ||
      ws.lineCurveSession !== null ||
      ws.linePolylineSession !== null
    ) {
      setSelectionMoveHover(false)
    }
  }, [
    ws.tool,
    ws.selectionMode,
    ws.selection,
    ws.polygonDraft.length,
    ws.transformSession,
    ws.floatingPasteSession,
    ws.lineCurveSession,
    ws.linePolylineSession,
  ])

  const profilePrefs = useMemo(
    () => projectProfilePrefsSlice(ws.prefs, ws.activeProfileId),
    [ws.prefs, ws.activeProfileId],
  )
  const effectiveLayerDockPosition = resolveEffectiveLayerDockPosition(profilePrefs)
  const timelineExpandedWidth = resolveExpandedWidthTimeline(profilePrefs)
  const bottomDockOrder = normalizeBottomDockOrder(ws.activeProfile.bottomDockOrder)
  const bottomDockAlignment = normalizeBottomDockAlignment(ws.activeProfile.bottomDockAlignment)
  const bottomDockGap = normalizeBottomDockGap(ws.activeProfile.bottomDockGap)
  const timelineRowPlacement = normalizeTimelineRowPlacement(ws.activeProfile.timelineRowPlacement)
  const visibleBottomPanels = getVisibleBottomDockPanels(
    bottomDockOrder,
    ws.visiblePanels,
    effectiveLayerDockPosition,
  )
  const bottomDockGridColumns = resolveBottomDockGridColumns({
    order: bottomDockOrder,
    layerDockPosition: effectiveLayerDockPosition,
    expandedWidthTimeline: timelineExpandedWidth,
    alignment: bottomDockAlignment,
    visiblePanels: ws.visiblePanels,
  })
  const mobileDockOrders = resolveMobileDockOrders(
    bottomDockOrder,
    timelineExpandedWidth,
    timelineRowPlacement,
    ws.visiblePanels,
  )

  const colorDraggedRef = useRef(false)
  const bottomDockRef = useRef<HTMLElement | null>(null)
  const suppressBottomDockClickRef = useRef(false)
  const bottomDockCleanupRef = useRef<(() => void) | null>(null)
  const [bottomDockDrag, setBottomDockDrag] = useState<{
    readonly dragged: BottomDockPanelId
    readonly target: BottomDockPanelId | null
    readonly edge: 'before' | 'after' | null
    readonly rowTarget: 'top-row' | 'bottom-row' | null
  } | null>(null)
  const latestBottomDockStateRef = useRef({
    bottomDockOrder,
    timelineExpandedWidth,
    leftHanded: ws.prefs.leftHanded,
    uiLocale,
  })
  latestBottomDockStateRef.current = {
    bottomDockOrder,
    timelineExpandedWidth,
    leftHanded: ws.prefs.leftHanded,
    uiLocale,
  }

  useEffect(() => {
    return () => {
      bottomDockCleanupRef.current?.()
    }
  }, [])

  const startBottomDockHeaderDrag = useCallback(
    (panelId: BottomDockPanelId, event: ReactPointerEvent<HTMLElement>) => {
      if (effectiveLayerDockPosition !== 'bottom' && panelId === 'timeline') return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      const targetEl = event.target as HTMLElement | null
      if (targetEl?.closest('button, input, select, textarea, a, label') !== null) return

      bottomDockCleanupRef.current?.()
      const startX = event.clientX
      const startY = event.clientY
      const pointerId = event.pointerId
      let active = false
      let currentTarget: BottomDockPanelId | null = null
      let currentEdge: 'before' | 'after' | null = null
      let currentRowTarget: 'top-row' | 'bottom-row' | null = null

      const computeHit = (clientX: number, clientY: number) => {
        const dockEl = bottomDockRef.current
        if (dockEl === null) return
        const {
          timelineExpandedWidth: isTwoRow,
          leftHanded: isRtl,
        } = latestBottomDockStateRef.current

        if (isTwoRow && panelId === 'timeline') {
          const siblingEls = Array.from(
            dockEl.querySelectorAll<HTMLElement>('[data-dock-panel="gesture"], [data-dock-panel="palette"]'),
          )
          const timelineEl = dockEl.querySelector<HTMLElement>('[data-dock-panel="timeline"]')
          if (siblingEls.length > 0 && timelineEl !== null) {
            const sibRects = siblingEls.map((el) => el.getBoundingClientRect())
            const rowMidY =
              (Math.min(...sibRects.map((r) => r.top)) + Math.max(...sibRects.map((r) => r.bottom))) / 2
            const tlRect = timelineEl.getBoundingClientRect()
            const tlMidY = (tlRect.top + tlRect.bottom) / 2
            const splitY = (rowMidY + tlMidY) / 2
            currentRowTarget = clientY < splitY ? 'top-row' : 'bottom-row'
            currentTarget = null
            currentEdge = null
            return
          }
        }

        const panelEls = Array.from(dockEl.querySelectorAll<HTMLElement>('[data-dock-panel]'))
        const candidates = panelEls
          .map((el) => ({
            id: el.dataset.dockPanel as BottomDockPanelId,
            rect: el.getBoundingClientRect(),
          }))
          .filter((item) => {
            if (!item.id) return false
            if (isTwoRow && item.id === 'timeline') return false
            return true
          })

        if (candidates.length === 0) return

        let matched = candidates.find(
          (c) => clientX >= c.rect.left && clientX <= c.rect.right,
        )
        if (!matched) {
          matched = candidates.reduce((best, cand) => {
            const candDist = Math.abs(clientX - (cand.rect.left + cand.rect.width / 2))
            const bestDist = Math.abs(clientX - (best.rect.left + best.rect.width / 2))
            return candDist < bestDist ? cand : best
          })
        }

        if (matched.id === panelId) {
          currentTarget = panelId
          currentEdge = null
          currentRowTarget = null
          return
        }

        const rightHalf = clientX >= matched.rect.left + matched.rect.width / 2
        currentTarget = matched.id
        currentEdge = rightHalf
          ? isRtl
            ? 'before'
            : 'after'
          : isRtl
            ? 'after'
            : 'before'
        currentRowTarget = null
      }

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        bottomDockCleanupRef.current = null
      }

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return
        if (!active) {
          if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 6) {
            return
          }
          active = true
        }
        computeHit(moveEvent.clientX, moveEvent.clientY)
        setBottomDockDrag({
          dragged: panelId,
          target: currentTarget,
          edge: currentEdge,
          rowTarget: currentRowTarget,
        })
      }

      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return
        cleanup()
        setBottomDockDrag(null)
        if (!active) return
        suppressBottomDockClickRef.current = true
        window.setTimeout(() => {
          suppressBottomDockClickRef.current = false
        }, 120)

        const {
          bottomDockOrder: latestOrder,
          uiLocale: loc,
        } = latestBottomDockStateRef.current

        if (currentRowTarget !== null) {
          ws.updateActiveProfile((p) => ({
            ...p,
            timelineRowPlacement: currentRowTarget!,
          }))
          ws.notify(translate(loc, 'bottomDock.reorderedNotify'))
          return
        }

        if (currentTarget !== null && currentTarget !== panelId && currentEdge !== null) {
          const nextOrder = reorderBottomDockPanels(latestOrder, panelId, currentTarget, currentEdge)
          ws.updateActiveProfile((p) => ({
            ...p,
            bottomDockOrder: nextOrder,
          }))
          ws.notify(translate(loc, 'bottomDock.reorderedNotify'))
        }
      }

      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        cleanup()
        setBottomDockDrag(null)
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancel)
      bottomDockCleanupRef.current = cleanup
    },
    [effectiveLayerDockPosition, ws],
  )

  const sharedTimelineProps = {
    documentModel,
    activeLayerId: snapshot.activeLayerId,
    activeTagId: ws.activeTagId,
    isPlaying,
    onionEnabled: ws.prefs.onionSkin.enabled,
    canPasteLayers,
    canPasteFrames,
    canPasteCels,
    dockPosition: effectiveLayerDockPosition,
    layerOnly: ws.activeProfile.layerOnlyPanel,
    expandedWidth: timelineExpandedWidth,
    indicesStartAtZero: Boolean(ws.prefs.indicesStartAtZero),
    dockHeight: ws.dockHeight,
    sideWidth: ws.sideDockWidth,
    centeredWidth: ws.timelineWidth,
    centeredWidthResizeSide: resolveWidthResizeHandleSide(
      bottomDockOrder,
      'timeline',
      effectiveLayerDockPosition,
      ws.prefs.leftHanded,
      timelineExpandedWidth,
      bottomDockAlignment,
      ws.visiblePanels,
    ),
    isDockDragging: bottomDockDrag?.dragged === 'timeline',
    dockDropEdge:
      bottomDockDrag?.target === 'timeline' ? bottomDockDrag.edge : null,
    onDockHeaderPointerDown: (e: ReactPointerEvent<HTMLElement>) =>
      startBottomDockHeaderDrag('timeline', e),
    onResizeHeight: (nextHeight: number) => {
      ws.setDockHeightCustomized(true)
      ws.setDockHeight(nextHeight)
    },
    onCommitResizeHeight: (nextHeight: number) => {
      ws.commitActiveProfileResize({
        timelineDockHeight: nextHeight,
        timelineDockHeightCustomized: true,
      })
    },
    onResizeCenteredWidth: ws.setTimelineWidth,
    onCommitResizeCenteredWidth: (nextWidth: number) => {
      ws.commitActiveProfileResize({
        timelineDockWidth: nextWidth,
      })
    },
    onResizeSideWidth: ws.setSideDockWidth,
    onCommitResizeSideWidth: (nextWidth: number) => {
      ws.commitActiveProfileResize({
        sideDockWidth: nextWidth,
      })
    },
    onToggleOpen: () => ws.setLayersOpen((open) => !open),
    onSelectLayer: (layerId: string) => {
      const name =
        documentModel.layers[layerId]?.name ?? translate(uiLocale, 'msg.layerPrefix.layer')
      commitDocument(
        { ...historyRef.current.present, activeLayerId: layerId },
        translate(uiLocale, 'msg.selectLayer', { name }),
      )
      if (ws.prefs.layerFlashEnabled ?? true) {
        ws.notify(translate(uiLocale, 'msg.activeLayer', { name }))
      }
    },
    onToggleLayerVisibility: toggleLayerVisibility,
    onToggleLayerLocked: toggleLayerLocked,
    onToggleLayerAlphaLock: toggleLayerAlphaLock,
    onToggleLayerLinkOnDuplicate: toggleLayerLinkOnDuplicate,
    onToggleGroupCollapsed: toggleGroupCollapsed,
    onRenameLayer: renameEditorLayer,
    onChangeLayerOpacity: changeLayerOpacity,
    onChangeLayerBlendMode: handleChangeLayerBlendMode,
    onChangeLayerColorTag: handleChangeLayerColorTag,
    onUpdateTilemapConfig: handleUpdateTilemapConfig,
    onUpdateMagicConfig: handleUpdateMagicConfig,
    onImportReference: handleImportReferenceLayer,
    onToggleClippingMask: handleToggleClippingMask,
    onToggleCroppingMask: handleToggleCroppingMask,
    onToggleGroupMask: handleToggleGroupMask,
    onChangeFxOutline: handleChangeFxOutline,
    onChangeFxColorOverlay: handleChangeFxColorOverlay,
    onChangeFxPattern: handleChangeFxPattern,
    onToggleFxAntiAlias: handleToggleFxAntiAlias,
    onRasterizeLayerFx: handleRasterizeLayerFx,
    onConvertToTilemap: handleConvertToTilemap,
    onUpdateReferenceConfig: handleUpdateReferenceConfig,
    onMoveLayer: moveEditorLayer,
    onReorderLayers: reorderEditorLayers,
    onReorderFrame: handleReorderFrame,
    onAddLayer: addEditorLayer,
    onDuplicateLayers: duplicateEditorLayers,
    onMergeLayerDown: handleMergeLayerDown,
    onMergeSelectedLayers: handleMergeSelectedLayers,
    onMergeGroup: handleMergeGroup,
    onGroupLayers: handleGroupLayers,
    onUngroupLayer: handleUngroupLayer,
    onRasterizeLayer: handleRasterizeLayer,
    onCopyLayers: handleCopyLayers,
    onCutLayers: handleCutLayers,
    onPasteLayers: handlePasteLayers,
    onDeleteBaseAttempt: () => ws.setStatus(translate(uiLocale, 'msg.baseLayerNoDelete')),
    onDeleteLayers: deleteEditorLayers,
    onToggleAllVisibility: toggleAllVisibility,
    onToggleAllLocked: toggleAllLocked,
    onSelectFrame: selectEditorFrame,
    canAddLayer: canAddCelLayer(
      width,
      height,
      countCelBearingLayers(Object.values(documentModel.layers)),
      documentModel.frames.length,
    ),
    canAddFrame: canAddCelFrame(
      width,
      height,
      countCelBearingLayers(Object.values(documentModel.layers)),
      documentModel.frames.length,
    ),
    onAddFrames: addEditorFrames,
    onDuplicateFrames: duplicateEditorFrames,
    onDeleteFrames: deleteEditorFrames,
    onCopyFrames: handleCopyFrames,
    onCutFrames: handleCutFrames,
    onPasteFrames: handlePasteFrames,
    onToggleLinkActiveCel: handleToggleLinkActiveCel,
    onChangeFrameDuration: changeFramesDuration,
    onTogglePlay: () => setIsPlaying((p) => !p),
    onStepFrame: stepEditorFrame,
    onionSkin: ws.prefs.onionSkin,
    onToggleOnion: () =>
      ws.setPrefs((p) => ({
        ...p,
        onionSkin: { ...p.onionSkin, enabled: !p.onionSkin.enabled },
      })),
    onUpdateOnionSkin: (patch: Partial<typeof ws.prefs.onionSkin>) =>
      ws.setPrefs((p) => ({
        ...p,
        onionSkin: { ...p.onionSkin, ...patch },
      })),
    onOpenAnimationModifiers: () => ws.openAdditionalTool('modifiers'),
    onSelectTag: handleSelectTag,
    onCreateFrameTag: handleCreateFrameTag,
    onUpdateFrameTag: handleUpdateFrameTag,
    onDeleteFrameTag: handleDeleteFrameTag,
    onChangeCelOpacity: handleChangeCelOpacity,
    onChangeCelZIndex: handleChangeCelZIndex,
    onChangeCelCustomData: handleChangeCelCustomData,
    onShiftCels: handleShiftCels,
    onLinkCels: handleLinkCels,
    onUnlinkCels: handleUnlinkCels,
    onCopyCels: handleCopyCels,
    onCutCels: handleCutCels,
    onPasteCels: handlePasteCels,
    onDeleteCels: handleDeleteCels,
  }

  const timelinePanelElement = (
    <TimelinePanel
      key="timeline"
      open={ws.layersOpen}
      {...sharedTimelineProps}
    />
  )

  const currentDocSignature = `${documentModel.id}:${history.past.length}:${commitRevision}`
  const hasUnsavedChanges =
    route === 'editor' && history.past.length > 0 && currentDocSignature !== lastSavedSignature

  useEffect(() => {
    if (route !== 'editor') return
    if (parseNewFileDeepLink(window.location.href).kind !== 'absent') return
    saveActiveDraftSession({
      projectId: documentModel.id,
      documentJson: serializeDocument(documentModel),
      updatedAt: documentModel.meta.updatedAt,
      dirty: hasUnsavedChanges,
    })
  }, [route, documentModel, hasUnsavedChanges])

  useEffect(() => {
    if (route !== 'editor' || !hasUnsavedChanges) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [route, hasUnsavedChanges])

  useEffect(() => {
    if (route !== 'editor' || !storageInitialized) return
    if (deepLinkActive || parseNewFileDeepLink(window.location.href).kind !== 'absent') return
    if (requestedProjectId !== null) {
      if (documentModel.id === requestedProjectId) {
        if (missingProjectId !== null) setMissingProjectId(null)
        return
      }
      const matchingEntry = galleryEntries.find((entry) => entry.id === requestedProjectId)
      if (matchingEntry !== undefined) {
        setMissingProjectId(null)
        handleOpenSavedProject(matchingEntry)
        return
      }
      setMissingProjectId(requestedProjectId)
      return
    }
    setMissingProjectId(null)
    const activeDraft = loadActiveDraftSession()
    if (activeDraft !== null && activeDraft.projectId === documentModel.id) {
      navigateTo(editorPathForProject(documentModel.id), { replace: true })
      return
    }
    navigateTo('/dashboard', { replace: true })
  }, [
    route,
    storageInitialized,
    deepLinkActive,
    requestedProjectId,
    documentModel.id,
    galleryEntries,
    missingProjectId,
  ])

  useEffect(() => {
    if (!storageInitialized) return
    if (deepLinkActive || parseNewFileDeepLink(window.location.href).kind !== 'absent') return
    const ctx = community.launchContext
    if (!ctx || !hasCommunityCreationContext(ctx)) return
    const launchSig = JSON.stringify({
      challenge: ctx.challenge ?? null,
      group: ctx.group ?? null,
      canvasWidth: ctx.canvasWidth ?? null,
      canvasHeight: ctx.canvasHeight ?? null,
      palette: ctx.palette ?? null,
      paletteColors: ctx.paletteColors ?? null,
      theme: ctx.theme ?? null,
      projectId: ctx.projectId ?? null,
      remixFrom: ctx.remixFrom ?? null,
    })
    if (handledCommunityLaunchSigRef.current === launchSig) return

    if (ctx.projectId) {
      if (route === 'editor' && requestedProjectId === ctx.projectId) {
        handledCommunityLaunchSigRef.current = launchSig
        try {
          sessionStorage.setItem('pxlb.community.autoLaunchedSig.v1', launchSig)
        } catch {
          // Ignore storage unavailability
        }
        return
      }
      if (route === 'landing' || route === 'dashboard') {
        handledCommunityLaunchSigRef.current = launchSig
        try {
          sessionStorage.setItem('pxlb.community.autoLaunchedSig.v1', launchSig)
        } catch {
          // Ignore storage unavailability
        }
        const currentHash = typeof window !== 'undefined' ? window.location.hash : ''
        if (documentModel.id === ctx.projectId) {
          navigateTo(editorPathForProject(ctx.projectId, currentHash))
          return
        }
        const match = galleryEntries.find((entry) => entry.id === ctx.projectId)
        if (match !== undefined) {
          handleOpenSavedProject(match)
          return
        }
        setMissingProjectId(ctx.projectId)
        navigateTo(editorPathForProject(ctx.projectId, currentHash))
      }
      return
    }

    if (route !== 'landing') return
    handledCommunityLaunchSigRef.current = launchSig
    try {
      sessionStorage.setItem('pxlb.community.autoLaunchedSig.v1', launchSig)
    } catch {
      // Ignore storage unavailability
    }

    const maxEdge = currentMaxCanvasEdge()
    const rawW = ctx.canvasWidth ?? 32
    const rawH = ctx.canvasHeight ?? 32
    const safeW = canvasSizeWithinLimit(rawW, rawH, maxEdge) ? rawW : 32
    const safeH = canvasSizeWithinLimit(rawW, rawH, maxEdge) ? rawH : 32
    const title = ctx.theme?.trim() || (ctx.remixFrom ? 'Remix' : 'Untitled')
    const matchedPreset = resolveCommunityPalettePreset(ctx.palette)

    if (ctx.paletteColors && ctx.paletteColors.length >= 2) {
      createFreshDocument(title, safeW, safeH, 'Studio Default', 'indexed8', ctx.paletteColors, {
        navigateToEditor: true,
      })
      return
    }
    if (matchedPreset) {
      createFreshDocument(title, safeW, safeH, matchedPreset.presetKey, 'indexed8', undefined, {
        navigateToEditor: true,
      })
      return
    }

    const paletteHint = ctx.palette?.trim()
    if (paletteHint && /^[a-z0-9-]+$/i.test(paletteHint)) {
      communityLospecAbortRef.current?.abort()
      const controller = new AbortController()
      communityLospecAbortRef.current = controller
      void fetchLospecPalette(paletteHint, { signal: controller.signal }).then(
        (entry) => {
          if (controller.signal.aborted) return
          createFreshDocument(title, safeW, safeH, 'Studio Default', 'indexed8', entry.colors, {
            navigateToEditor: true,
          })
        },
        () => {
          if (controller.signal.aborted) return
          createFreshDocument(title, safeW, safeH, 'Studio Default', 'indexed8', undefined, {
            navigateToEditor: true,
          })
        },
      )
      return
    }

    createFreshDocument(title, safeW, safeH, 'Studio Default', 'indexed8', undefined, {
      navigateToEditor: true,
    })
  }, [
    storageInitialized,
    deepLinkActive,
    route,
    requestedProjectId,
    community.launchContext,
    documentModel.id,
    galleryEntries,
  ])

  const handleRecoverProjectFromDrive = useCallback(() => {
    if ((ws.prefs.storageLocation ?? 'device') !== 'google-drive') {
      ws.setPrefs((curr) => ({ ...curr, storageLocation: 'google-drive' }))
    }
    if (driveNeedsAuth) {
      if (driveUserEmail !== null) {
        void handleReconnectDrive()
      } else {
        void handleSignInDrive()
      }
    } else {
      void handleSyncDriveNow()
    }
  }, [
    ws.prefs.storageLocation,
    ws.setPrefs,
    driveNeedsAuth,
    driveUserEmail,
    handleReconnectDrive,
    handleSignInDrive,
    handleSyncDriveNow,
  ])

  const handleRecoverProjectCrashSnapshot = useCallback(() => {
    setMissingProjectId(null)
    handleRestoreRecovery()
  }, [handleRestoreRecovery])

  const handleStartFreshFromMissingProject = useCallback(() => {
    if (!missingProjectId) return
    const ctx = community.launchContext
    const preset = resolveCommunityPalettePreset(ctx?.palette)
    const maxEdge = currentMaxCanvasEdge()
    const rawW = ctx?.canvasWidth ?? 32
    const rawH = ctx?.canvasHeight ?? 32
    const safeW = canvasSizeWithinLimit(rawW, rawH, maxEdge) ? rawW : 32
    const safeH = canvasSizeWithinLimit(rawW, rawH, maxEdge) ? rawH : 32
    const created = createFreshDocument(
      ctx?.theme?.trim() || 'Untitled',
      safeW,
      safeH,
      preset?.presetKey ?? 'Studio Default',
      'indexed8',
      ctx?.paletteColors ?? undefined,
      { id: missingProjectId, navigateToEditor: true },
    )
    if (created) {
      setMissingProjectId(null)
    }
  }, [missingProjectId, community.launchContext, createFreshDocument])

  const handleRecoverProjectDashboard = useCallback(() => {
    setMissingProjectId(null)
    navigateTo('/dashboard')
  }, [])

  const customFontApplied =
    ws.prefs.uiFontMode === 'custom' && ws.customUiFont !== null
  const studioRootStyle: CSSProperties | undefined = (() => {
    const themeVars =
      ws.prefs.theme === 'custom' ? customThemeStyle(ws.prefs.customThemeColors) : undefined
    const fontVars = customUiFontStyle(ws.prefs.uiFontMode, ws.customUiFont)
    if (!themeVars && !fontVars) return undefined
    return { ...(themeVars ?? {}), ...(fontVars ?? {}) }
  })()

  const activeDraftSession = loadActiveDraftSession()
  const mostRecentEntry =
    galleryEntries.length > 0
      ? [...galleryEntries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
      : undefined
  const hasActiveDraft =
    activeDraftSession !== null && activeDraftSession.projectId === documentModel.id
  const hasContinueTarget = hasActiveDraft || mostRecentEntry !== undefined
  const continueProjectTitle = hasActiveDraft
    ? documentModel.meta.title
    : (mostRecentEntry?.title ?? documentModel.meta.title)
  const continueProjectId = hasActiveDraft
    ? documentModel.id
    : (mostRecentEntry?.id ?? documentModel.id)

  const handleContinueEditingFromDashboard = () => {
    if (hasActiveDraft) {
      navigateTo(editorPathForProject(documentModel.id))
      return
    }
    if (mostRecentEntry !== undefined) {
      handleOpenSavedProject(mostRecentEntry)
    }
  }

  const handleRequestLeaveEditor = () => {
    if (!ws.prefs.autoSave && hasUnsavedChanges) {
      setUnsavedChangesOpen(true)
      return
    }
    if (ws.prefs.autoSave && history.past.length > 0) {
      flushAutoSaveProject()
    }
    refreshStudioStorage()
    navigateTo('/dashboard')
  }

  const startCreatingFromLanding = () => {
    const onboarding = loadOnboardingState()
    if (onboarding?.completed) {
      navigateTo('/dashboard')
      return
    }
    setOnboardingOpen(true)
  }

  const portalUiLanguage = ws.prefs.uiLanguage ?? 'system'
  const handleChangePortalLanguage = (next: StudioLocale | 'system') => {
    ws.setPrefs((curr) => ({ ...curr, uiLanguage: next === 'system' ? null : next }))
  }
  const activeCommunityThemeName = ws.prefs.activeCommunityThemeId
    ? (ws.downloadedThemes.find((entry) => entry.id === ws.prefs.activeCommunityThemeId)?.name ??
        BUILTIN_THEME_PREVIEWS.find((entry) => entry.id === ws.prefs.activeCommunityThemeId)?.name)
    : undefined

  const handleChangePortalTheme = (next: Exclude<StudioTheme, 'custom'>) => {
    ws.setPrefs((curr) => ({
      ...curr,
      ...selectStudioTheme(next, curr.theme, curr.customThemeColors),
      activeCommunityThemeId: null,
    }))
  }

  const handleApplyLandingCommunityTheme = async (preview: CommunityThemePreview) => {
    try {
      const existing = ws.downloadedThemes.find((entry) => entry.id === preview.id)
      let pack = existing
      if (!pack) {
        const catalog = await fetchCommunityThemeCatalog()
        const entry = catalog.find((item) => item.id === preview.id)
        if (entry) {
          pack = await downloadCommunityThemePack(entry)
        }
      }
      if (!pack) {
        const [bg = '#161a20', panel = '#1e232b', accent = '#ff6b45', text = '#e6e9ee'] =
          preview.swatches
        pack = {
          id: preview.id,
          name: preview.name,
          author: 'PXLB Community',
          description: preview.note,
          version: '1.0.0',
          colorScheme: preview.scheme,
          colors: {
            bg,
            viewport: bg,
            panel,
            panelRaised: panel,
            bevelHi: preview.scheme === 'light' ? '#ffffff' : '#3a404d',
            bevelLo: '#090a0d',
            border: preview.scheme === 'light' ? '#5c6270' : '#2d3340',
            text,
            muted: preview.scheme === 'light' ? '#4a505c' : '#9aa3b2',
            accent,
            accentInk: preview.scheme === 'light' ? '#ffffff' : '#111111',
            focus: accent,
          },
          downloadedAt: new Date().toISOString(),
          source: 'catalog',
        }
      }
      ws.setDownloadedThemes((prev) => upsertDownloadedTheme(prev, pack!))
      const applied = buildApplyCommunityThemeResult(pack, 'full')
      if (applied.nextCustomIcons !== undefined) {
        ws.setCustomIcons(applied.nextCustomIcons)
      }
      if (applied.nextCustomUiFont !== undefined) {
        ws.setCustomUiFont(applied.nextCustomUiFont)
      }
      ws.setPrefs((curr) => ({ ...curr, ...applied.prefsPatch }))
    } catch {
      // Fallback safely without breaking landing page interaction
    }
  }

  const [canvasContextMenu, setCanvasContextMenu] = useState<ContextMenuRequest | null>(null)

  useEffect(() => {
    if (route !== 'editor' || isTilesetOrTilemapView) {
      setCanvasContextMenu(null)
    }
  }, [route, isTilesetOrTilemapView])

  if (isPublicLegalRoute(route)) {
    return (
      <LocaleProvider locale={uiLocale}>
        <IconPackProvider mode={ws.prefs.iconPack ?? 'default'} customIcons={ws.customIcons}>
          <div
            className={`studio theme-${ws.prefs.theme} ${customFontApplied ? 'custom-ui-font' : ''}`}
            data-testid="studio-root"
            style={studioRootStyle}
          >
            <LegalPage
              route={route}
              locale={uiLocale}
              uiLanguage={portalUiLanguage}
              onChangeLanguage={handleChangePortalLanguage}
              communityUrl={community.homeUrl}
            />
          </div>
        </IconPackProvider>
      </LocaleProvider>
    )
  }

  if (route === 'landing') {
    return (
      <LocaleProvider locale={uiLocale}>
        <IconPackProvider mode={ws.prefs.iconPack ?? 'default'} customIcons={ws.customIcons}>
          <div
            className={`studio theme-${ws.prefs.theme} ${customFontApplied ? 'custom-ui-font' : ''}`}
            data-testid="studio-root"
            style={studioRootStyle}
          >
            <StudioLandingPage
              locale={uiLocale}
              uiLanguage={portalUiLanguage}
              onChangeLanguage={handleChangePortalLanguage}
              theme={ws.prefs.theme}
              activeCommunityThemeId={ws.prefs.activeCommunityThemeId ?? null}
              activeCommunityThemeName={activeCommunityThemeName}
              onChangeTheme={handleChangePortalTheme}
              onApplyCommunityTheme={(preview) => {
                void handleApplyLandingCommunityTheme(preview)
              }}
              communitySession={community.session}
              communityHomeUrl={community.homeUrl}
              communityLoginUrl={community.loginUrl}
              communityReturnUrl={community.returnUrl}
              communityReauthRequired={community.reauthRequired}
              communityReauthUrl={community.reauthUrl}
              onLogoutCommunity={community.logout}
              onStartCreating={startCreatingFromLanding}
              savedProjectCount={galleryEntries.length}
            />
            <OnboardingModal
              open={onboardingOpen}
              locale={uiLocale}
              communitySession={community.session}
              communityLoginUrl={community.loginUrl}
              initialStorageLocation={ws.prefs.storageLocation ?? 'device'}
              onSelectStorageLocation={(next) =>
                ws.setPrefs((curr) => ({ ...curr, storageLocation: next }))
              }
              onComplete={() => {
                setOnboardingOpen(false)
                navigateTo('/dashboard')
              }}
              onClose={() => setOnboardingOpen(false)}
            />
            <OfflineIndicator />
          </div>
        </IconPackProvider>
      </LocaleProvider>
    )
  }

  if (route === 'new-project') {
    return (
      <LocaleProvider locale={uiLocale}>
        <IconPackProvider mode={ws.prefs.iconPack ?? 'default'} customIcons={ws.customIcons}>
          <div
            className={`studio theme-${ws.prefs.theme} ${customFontApplied ? 'custom-ui-font' : ''}`}
            data-testid="studio-root"
            style={studioRootStyle}
          >
            <CreateProjectPage
              locale={uiLocale}
              uiLanguage={portalUiLanguage}
              onChangeLanguage={handleChangePortalLanguage}
              communityUrl={community.homeUrl}
              launchContext={community.launchContext}
              onCreateProject={(config) => {
                createFreshDocument(
                  config.title,
                  config.width,
                  config.height,
                  config.paletteKey,
                  config.colorMode,
                  config.paletteColors,
                  {
                    background: config.background,
                    navigateToEditor: true,
                  },
                )
              }}
            />
            <OfflineIndicator />
          </div>
        </IconPackProvider>
      </LocaleProvider>
    )
  }

  if (route === 'dashboard') {
    return (
      <LocaleProvider locale={uiLocale}>
        <IconPackProvider mode={ws.prefs.iconPack ?? 'default'} customIcons={ws.customIcons}>
          <div
            className={`studio theme-${ws.prefs.theme} ${customFontApplied ? 'custom-ui-font' : ''}`}
            data-testid="studio-root"
            style={studioRootStyle}
          >
            <StudioDashboardPage
              locale={uiLocale}
              uiLanguage={portalUiLanguage}
              onChangeLanguage={handleChangePortalLanguage}
              communitySession={community.session}
              communityHomeUrl={community.homeUrl}
              communityLoginUrl={community.loginUrl}
              communityReturnUrl={community.returnUrl}
              communityReauthRequired={community.reauthRequired}
              communityReauthUrl={community.reauthUrl}
              onLogoutCommunity={community.logout}
              entries={galleryEntries}
              trashEntries={trashEntries}
              folders={galleryFolders}
              activeFolderId={activeGalleryFolderId}
              activeDocumentId={documentModel.id}
              hasContinueTarget={hasContinueTarget}
              continueProjectTitle={continueProjectTitle}
              continueProjectId={continueProjectId}
              storageBackend={storageBackend}
              storageLocation={ws.prefs.storageLocation ?? 'device'}
              driveConnectionState={driveConnectionState}
              driveConnectionReason={driveConnectionReason}
              driveNeedsAuth={driveNeedsAuth}
              driveUserEmail={driveUserEmail}
              driveSyncStatus={driveSyncStatus}
              driveSigningIn={driveSigningIn}
              syncMetaByProject={syncMetaByProject}
              cloudConflictProjectId={cloudSyncConflict?.projectId ?? null}
              artworkBackups={artworkBackupSummaries}
              timelapseStats={timelapseStats}
              onChangeFolder={setActiveGalleryFolderId}
              onCreateFolder={handleCreateGalleryFolder}
              onRenameFolder={handleRenameGalleryFolder}
              onDeleteFolder={handleDeleteGalleryFolder}
              onMoveProjectToFolder={handleMoveProjectToFolder}
              onMoveFolder={handleMoveGalleryFolder}
              onOpenProject={handleOpenSavedProject}
              onContinueEditing={handleContinueEditingFromDashboard}
              onDeleteProject={handleDeleteGalleryProject}
              onDuplicateProject={handleDuplicateGalleryProject}
              onRenameProject={handleRenameGalleryProject}
              onRestoreTrash={handleRestoreTrashProject}
              onPermanentDeleteTrash={handlePermanentDeleteTrashProject}
              onEmptyTrash={handleEmptyTrashProjects}
              onQuickCreateNew={(t, w, h, p, cm) => {
                createFreshDocument(t, w, h, p, cm ?? 'indexed8', undefined, {
                  navigateToEditor: true,
                })
              }}
              onOpenProjectFile={handleOpenProjectFile}
              onDropImageFile={handleDropImageAsArtwork}
              onRestoreBackup={handleRestoreArtworkBackup}
              onClearTimelapseStorage={handleClearAllTimelapse}
              onClearProjectTimelapse={handleClearProjectTimelapse}
              onChangeStorageLocation={(next) =>
                ws.setPrefs((curr) => ({ ...curr, storageLocation: next }))
              }
              onSignInDrive={() => void handleSignInDrive()}
              onReconnectDrive={() => void handleReconnectDrive()}
              onSwitchDriveAccount={() => void handleReconnectDrive({ switchAccount: true })}
              onSignOutDrive={() => void handleSignOutDrive()}
              onSyncDriveNow={() => void handleSyncDriveNow()}
            />
            <WorkspaceModals
              referenceInputRef={ws.referenceInputRef}
              refLayerInputRef={ws.refLayerInputRef}
              recoveryCandidate={null}
              syncConflict={syncConflict}
              cloudSyncConflict={cloudSyncConflict}
              pendingDriveMutation={pendingDriveMutation}
              onAddReferenceFiles={addReferenceFiles}
              onReferenceLayerFileChange={handleReferenceLayerFileChange}
              onRestoreRecovery={handleRestoreRecovery}
              onDiscardRecovery={handleDiscardRecovery}
              onResolveSyncConflict={(choice) => void handleResolveSyncConflict(choice)}
              onCancelSyncConflict={() => setSyncConflict(null)}
              onResolveCloudSyncConflict={(choice) => void handleResolveCloudSyncConflict(choice)}
              onCancelCloudSyncConflict={handleCancelCloudSyncConflict}
              onConfirmDriveMutation={() => void handleConfirmDriveMutation()}
              onCancelDriveMutation={handleCancelDriveMutation}
            />
            <OfflineIndicator />
            {ws.toast ? (
              <div className="toast-banner" role="status" aria-live="polite">
                {ws.toast}
              </div>
            ) : null}
          </div>
        </IconPackProvider>
      </LocaleProvider>
    )
  }

  const effectiveWorkspaceSideDockClass = ws.visiblePanels.timeline
    ? effectiveLayerDockPosition
    : 'bottom'
  const sideDocksVisible = ws.visiblePanels.gesture || ws.visiblePanels.palette
  const sideDocksAllCollapsed =
    (!ws.visiblePanels.gesture || !ws.gestureOpen) &&
    (!ws.visiblePanels.palette || !ws.paletteOpen)
  const visibleNonTimelineCount =
    (ws.visiblePanels.gesture ? 1 : 0) + (ws.visiblePanels.palette ? 1 : 0)
  const hasBottomTimeline = ws.visiblePanels.timeline && effectiveLayerDockPosition === 'bottom'
  const hasBottomDock = visibleBottomPanels.length > 0

  const isMobileWorkspace = workspaceMode.isMobileWorkspace
  const activeLayerLocked = isLayerEffectivelyLocked(
    surfaceDocument,
    surfaceSnapshot.activeLayerId,
  )
  const viewportCursorState = resolveViewportCursorState({
    tool: ws.tool,
    panning: false,
    spaceHeld: ws.spaceHeld,
    altHeld: ws.altHeld,
    hasOverlaySession:
      ws.transformSession !== null ||
      ws.floatingPasteSession !== null ||
      ws.lineCurveSession !== null ||
      ws.linePolylineSession !== null ||
      ws.editingPerspectiveGuides,
    shapeDragActive: ws.shapeDragActive,
    selectionMoveHover,
    activeLayerLocked,
  })

  const sharedContextRailProps = {
    tool: ws.tool,
    shapeMode: ws.shapeMode,
    brushMode: ws.brushMode,
    ditherPattern: ws.ditherPattern,
    selection: ws.selection,
    bucketOptions: ws.bucketOptions,
    documentModel: surfaceDocument,
    activeLayerId: surfaceSnapshot.activeLayerId,
    width: surfaceWidth,
    height: surfaceHeight,
    prefs: ws.prefs,
    polygonSides: ws.polygonSides,
    polygonCornerRadius: ws.polygonCornerRadius,
    shapePerfectRatio: ws.shapePerfectRatio,
    shapeCenterOrigin: ws.shapeCenterOrigin,
    strokeAutoAa: ws.strokeAutoAa,
    perfectAngle: ws.perfectAngle,
    lineCurveMode: ws.lineCurveMode,
    liquifyMode: ws.liquifyMode,
    sprayMode: ws.sprayMode,
    sprayIntensity: ws.sprayIntensity,
    watercolorMode: ws.watercolorMode,
    stabilizer: ws.stabilizer,
    rotAngleDeg: ws.rotAngleDeg,
    notify: ws.notify,
    onSetShapeMode: ws.setShapeMode,
    onSetPolygonSides: ws.setPolygonSides,
    onSetPolygonCornerRadius: ws.setPolygonCornerRadius,
    onToggleShapePerfectRatio: () => ws.setShapePerfectRatio((v) => !v),
    onToggleShapeCenterOrigin: () => ws.setShapeCenterOrigin((v) => !v),
    onToggleStrokeAutoAa: () => {
      const next = !ws.strokeAutoAa
      ws.setStrokeAutoAa(next)
      ws.notify(translate(uiLocale, next ? 'msg.liveAaOn' : 'msg.liveAaOff'))
    },
    onTogglePerfectAngle: () => {
      ws.setPerfectAngle((v) => !v)
      ws.notify(
        translate(uiLocale, !ws.perfectAngle ? 'msg.perfectAngleOn' : 'msg.perfectAngleOff'),
      )
    },
    onToggleLineCurveMode: () => {
      if (ws.lineCurveSessionRef.current !== null) {
        commitLineCurveSession()
      }
      ws.setLineCurveMode((v) => !v)
      ws.notify(translate(uiLocale, !ws.lineCurveMode ? 'msg.bezierOn' : 'msg.straightLineMode'))
    },
    onSetLiquifyMode: ws.setLiquifyMode,
    onSelectBrushMode: (modeId: Parameters<typeof ws.setBrushMode>[0]) => {
      ws.setBrushMode(modeId)
      if (modeId === 'spray-opacity') {
        ws.setSprayMode('opacity')
      } else if (modeId === 'spray') {
        ws.setSprayMode('size')
      }
      if (ws.tool === 'brush') {
        ws.setActiveCustomObjectId(null)
        ws.notify(
          translate(
            uiLocale,
            modeId === 'square'
              ? 'ctxRail.brush.square'
              : modeId === 'round'
                ? 'ctxRail.brush.round'
                : modeId === 'dither'
                  ? 'ctxRail.brush.dither'
                  : modeId === 'spray'
                    ? 'ctxRail.brush.spray'
                    : modeId === 'spray-opacity'
                      ? 'ctxRail.brush.sprayOpacity'
                      : modeId === 'jumble'
                        ? 'ctxRail.brush.jumble'
                        : modeId === 'contour'
                          ? 'ctxRail.brush.contour'
                          : modeId === 'blur'
                            ? 'ctxRail.brush.blur'
                            : 'ctxRail.brush.custom',
          ),
        )
        if (modeId === 'custom' && ws.customBrushes.length === 0) {
          ws.setPresetsDialogOpen(true)
        }
      }
    },
    onSetDitherPattern: ws.setDitherPattern,
    onSetSprayMode: ws.setSprayMode,
    onSetSprayIntensity: ws.setSprayIntensity,
    onToggleWatercolorMode: () => {
      const next = !ws.watercolorMode
      ws.setWatercolorMode(next)
      ws.notify(translate(uiLocale, next ? 'msg.watercolorOn' : 'msg.watercolorOff'))
    },
    onSetStabilizer: ws.setStabilizer,
    onSetRotAngleDeg: ws.setRotAngleDeg,
    onUpdatePrefs: ws.setPrefs,
    onUpdateBucketOptions: ws.setBucketOptions,
    onUpdateSelection: (
      next: Parameters<typeof ws.setSelection>[0],
    ) => {
      commitSelectionNudgeSession()
      ws.setSelection(next)
    },
    onApplyCelOperation: applyCelOperation,
    canPasteSelection: clipboard !== null || hasPersistedClipboard,
    onSelectAllLayerContent: handleSelectAllLayerContent,
    onCopySelection: handleCopySelection,
    onCutSelection: handleCutSelection,
    onPasteSelection: () => void handlePasteSelection(),
    onDuplicateSelection: () => void handleDuplicateSelection(),
    onClearSelection: handleClearSelection,
    onFitView: fitView,
    onExport: () => void handleExport(),
    activeColor: ws.activeColor,
    recentColors: ws.recentColors,
    lightingToolOptions: ws.lightingToolOptions,
    onUpdateLightingToolOptions: ws.setLightingToolOptions,
    onOpenEffectsPanel: () => ws.openAdditionalTool('post-processing'),
    shadingMode: ws.shadingMode,
    onCycleShadingMode: () => {
      const order: readonly ShadingMode[] = ['off', 'lighten', 'darken']
      const next = order[(order.indexOf(ws.shadingMode) + 1) % order.length]!
      ws.setShadingMode(next)
      ws.notify(
        translate(uiLocale, 'msg.shadingMode', {
          mode: translate(uiLocale, SHADING_MODE_MESSAGE_IDS[next]),
        }),
      )
    },
    eyedropperSamplingMode: ws.eyedropperSamplingMode,
    onToggleEyedropperSamplingMode: () => {
      const next = ws.eyedropperSamplingMode === 'composite' ? 'current-layer' : 'composite'
      ws.setEyedropperSamplingMode(next)
      ws.notify(
        translate(
          uiLocale,
          next === 'composite' ? 'ctxRail.eyedropper.composite' : 'ctxRail.eyedropper.currentLayer',
        ),
      )
    },
    canvasRotation: ws.canvasRotation,
    onZoomToPercent: (pct: number) => applyAnchoredZoomPreset(clampZoom(pct / 100)),
    onResetCanvasRotation: resetCanvasRotation,
    selectionPanelOpen: ws.selectionPanelOpen,
    onToggleSelectionPanel: () => {
      const nextOpen = !ws.selectionPanelOpen
      ws.setSelectionPanelOpen(nextOpen)
      if (nextOpen) {
        setMobileActiveTab(null)
      }
    },
    brushSize: ws.brushSize,
    onSetBrushSize: ws.setBrushSize,
    brushOpacity: ws.brushOpacity,
    onSetBrushOpacity: ws.setBrushOpacity,
    wandOptions: ws.wandOptions,
    onUpdateWandOptions: ws.setWandOptions,
    colorRangeOptions: ws.colorRangeOptions,
    onUpdateColorRangeOptions: ws.setColorRangeOptions,
    selectionType: ws.selectionType,
    toolPresets: ws.toolPresets,
    onApplyToolPreset: handleApplyToolPreset,
    onOpenPresetsDialog: () => ws.setPresetsDialogOpen(true),
    onResetActiveTool: handleResetActiveTool,
    isToolModified: isActiveToolModified,
    propertiesOpen: ws.propertiesOpen,
    onTogglePropertiesPanel: () => {
      if (workspaceMode.isMobileWorkspace && !ws.propertiesOpen) {
        setMobileActiveTab(null)
      }
      ws.setPropertiesOpen((v) => !v)
    },
  }

  const sharedPaletteProps = {
    colors: documentModel.palette.colors,
    activeColor: ws.activeColor,
    shadingMode: ws.shadingMode,
    paletteLocked: ws.paletteLocked,
    arrangement: documentModel.palette.arrangement,
    gridColumns: documentModel.palette.columns,
    layoutSlots: documentModel.palette.layoutSlots,
    width: ws.paletteWidth,
    resizeHandleSide: resolveWidthResizeHandleSide(
      bottomDockOrder,
      'palette',
      effectiveLayerDockPosition,
      ws.prefs.leftHanded,
      timelineExpandedWidth,
      bottomDockAlignment,
      ws.visiblePanels,
    ),
    height: ws.paletteHeight,
    isDockDragging: bottomDockDrag?.dragged === 'palette',
    dockDropEdge:
      bottomDockDrag?.target === 'palette' ? bottomDockDrag.edge : null,
    onDockHeaderPointerDown: (e: ReactPointerEvent<HTMLElement>) =>
      startBottomDockHeaderDrag('palette', e),
    onResizeWidth: ws.setPaletteWidth,
    onCommitResizeWidth: (nextWidth: number) =>
      ws.commitActiveProfileResize({ paletteDockWidth: nextWidth }),
    onResizeHeight: ws.setPaletteHeight,
    onCommitResizeHeight: (nextHeight: number | null) =>
      ws.commitActiveProfileResize({ paletteDockHeight: nextHeight }),
    onChangeShadingMode: (mode: ShadingMode) => {
      ws.setShadingMode(mode)
      ws.notify(
        translate(uiLocale, 'msg.shadingMode', {
          mode: translate(uiLocale, SHADING_MODE_MESSAGE_IDS[mode]),
        }),
      )
    },
    onToggleOpen: () => ws.setPaletteOpen((open) => !open),
    onSelectColor: (color: string) => {
      ws.selectColor(color)
      ws.setStatus(
        translate(uiLocale, 'msg.selectedPaletteColor', { hex: color.toUpperCase() }),
      )
    },
    onAddActiveColor: handleAddActiveToPalette,
    onRemoveColor: handleRemovePaletteColor,
    onLoadPreset: handleLoadPalettePreset,
    onSortPalette: handleSortPalette,
    onAppendColors: handleAppendPaletteColors,
    onExportHex: handleExportHexPalette,
    onExportPalette: (format: Parameters<typeof handleExportPalette>[0]) =>
      void handleExportPalette(format),
    onImportPaletteFile: handleImportPaletteFile,
    onBatchRemoveColors: handleBatchRemoveColors,
    onDragSwatchStart: ws.setDraggedSwatch,
    onTogglePaletteLock: () => {
      ws.setPaletteLocked((v) => !v)
      ws.notify(
        translate(
          uiLocale,
          !ws.paletteLocked ? 'msg.paletteLocked' : 'msg.paletteUnlocked',
        ),
      )
    },
    onReduceColors: handleReducePaletteColors,
    onRemoveUnusedColors: handleRemoveUnusedPaletteColors,
    onClearPalette: handleClearPalette,
    onApplyPlacement: handleApplyPalettePlacement,
  }

  const communityBridgeElement = (
    <CommunityBridge
      projectId={documentModel.id}
      title={documentModel.meta.title}
      width={width}
      height={height}
      pixels={realComposite}
      documentModel={documentModel}
      {...(ws.threeDEnabled ? { threeDSettings } : {})}
      bridge={community}
    />
  )

  const handleDropSwatchAtClientPoint = (clientX: number, clientY: number) => {
    const dropPt = documentPoint({ clientX, clientY })
    if (pixelInsideDocument(surfaceDocument, dropPt)) {
      performBucketFillAt(dropPt, dropPt, ws.activeColor)
      ws.selectColor(ws.activeColor)
    }
  }

  const openCanvasContextMenu = (
    anchor: ContextMenuAnchor,
    docPt: { readonly x: number; readonly y: number } | null,
    returnFocusTo?: HTMLElement | null,
    options?: { readonly forceInsideSelection?: boolean },
  ) => {
      const transformSession = ws.transformSession
      const floatingPaste = ws.floatingPasteSession
      const activeSel = ws.selection
      const insideDoc = docPt !== null && pixelInsideDocument(surfaceDocument, docPt)
      const px = insideDoc ? Math.floor(docPt.x) : null
      const py = insideDoc ? Math.floor(docPt.y) : null
      const sampledRgba =
        px !== null && py !== null ? sampleComposite(surfaceDocument, px, py) : null
      const sampledHex =
        sampledRgba !== null && sampledRgba.a > 0 ? colorToHex(sampledRgba) : null
      const insideSelection =
        Boolean(options?.forceInsideSelection && activeSel !== null) ||
        (activeSel !== null && docPt !== null && isPointInEditorSelection(activeSel, docPt))
      const layerLocked = isLayerEffectivelyLocked(surfaceDocument, surfaceSnapshot.activeLayerId)
      const activeCel = findActiveCel(surfaceSnapshot)
      const hasActiveLayerPixels = activeCel !== null && celHasNonEmptyPixels(activeCel)

      setCanvasContextMenu(
        buildClassicCanvasContextMenu({
          locale: uiLocale,
          anchor,
          pixelX: px,
          pixelY: py,
          sampledHex,
          hasSelection: activeSel !== null,
          insideSelection,
          canPaste: clipboard !== null || hasPersistedClipboard,
          layerLocked,
          hasActiveLayerPixels,
          showPixelGrid: profilePrefs.showPixelGrid,
          canUndo: canUndo(history, activeHistoryContext),
          canRedo: canRedo(history, activeHistoryContext),
          transformSessionActive: transformSession !== null,
          transformPerspectiveMode: transformSession?.perspectiveMode ?? false,
          floatingPasteActive: floatingPaste !== null,
          floatingPastePerspectiveMode: floatingPaste?.perspectiveMode ?? false,
          returnFocusTo: returnFocusTo ?? ws.viewportRef.current,
          actions: {
            onSampleColor: () => {
              if (sampledHex === null || sampledRgba === null) return
              ws.selectColor(sampledHex)
              if (surfaceDocument.colorMode === 'rgba8') {
                ws.setActiveAlpha(sampledRgba.a)
              }
              ws.setStatus(translate(uiLocale, 'msg.sampledFromComposite', { hex: sampledHex }))
            },
            onCutSelection: handleCutSelection,
            onCopySelection: handleCopySelection,
            onPasteHere: () => void handlePasteSelection(),
            onDuplicateSelection: () => void handleDuplicateSelection(),
            onEnterTransform: enterTransformMode,
            onFlipH: () => {
              if (transformSession !== null) {
                updateTransformSession((s) => ({ ...s, scaleX: -s.scaleX }))
                return
              }
              if (floatingPaste !== null) {
                updateFloatingPasteSession((s) => ({ ...s, scaleX: -s.scaleX }))
                return
              }
              applyCelOperation(translate(uiLocale, 'ctxRail.extra.flipHCelLabel'), (w, doc) =>
                flipWorkingBuffer(
                  w,
                  surfaceWidth,
                  surfaceHeight,
                  'horizontal',
                  doc.palette,
                  activeSel?.rect ?? null,
                  activeSel?.mask ?? null,
                ),
              )
            },
            onFlipV: () => {
              if (transformSession !== null) {
                updateTransformSession((s) => ({ ...s, scaleY: -s.scaleY }))
                return
              }
              if (floatingPaste !== null) {
                updateFloatingPasteSession((s) => ({ ...s, scaleY: -s.scaleY }))
                return
              }
              applyCelOperation(translate(uiLocale, 'ctxRail.extra.flipVCelLabel'), (w, doc) =>
                flipWorkingBuffer(
                  w,
                  surfaceWidth,
                  surfaceHeight,
                  'vertical',
                  doc.palette,
                  activeSel?.rect ?? null,
                  activeSel?.mask ?? null,
                ),
              )
            },
            onRotate90: () => {
              if (transformSession !== null) {
                updateTransformSession((s) => ({ ...s, rotationDeg: s.rotationDeg + 90 }))
                return
              }
              if (floatingPaste !== null) {
                updateFloatingPasteSession((s) => ({ ...s, rotationDeg: s.rotationDeg + 90 }))
                return
              }
              applyCelOperation(translate(uiLocale, 'ctxRail.extra.rot90CelLabel'), (w, doc) =>
                rotateWorkingBuffer90(
                  w,
                  surfaceWidth,
                  surfaceHeight,
                  doc.palette,
                  activeSel?.rect ?? null,
                  activeSel?.mask ?? null,
                ),
              )
            },
            onSelectAll: handleSelectAllLayerContent,
            onInvertSelection: () => {
              commitSelectionNudgeSession()
              ws.setSelection((curr) => invertEditorSelection(curr, surfaceWidth, surfaceHeight))
              ws.notify(translate(uiLocale, 'ctxRail.extra.selInvertedNotify'))
            },
            onDeselect: () => {
              commitSelectionNudgeSession()
              ws.setSelection(null)
              ws.notify(translate(uiLocale, 'msg.selectionCleared'))
            },
            onClearSelectionOrLayer: () => {
              if (activeSel !== null) {
                handleClearSelection()
              } else {
                applyCelOperation(
                  translate(uiLocale, 'ctxRail.extra.clearCelLabel'),
                  (w, doc) => {
                    clearSelectionInWorking(
                      w,
                      surfaceWidth,
                      { x: 0, y: 0, width: surfaceWidth, height: surfaceHeight },
                      doc.palette,
                    )
                  },
                  { clearOffCanvas: true },
                )
              }
            },
            onTogglePixelGrid: () => {
              const next = !profilePrefs.showPixelGrid
              ws.setPrefs((curr) =>
                patchWorkspaceProfileInPrefs(curr, ws.activeProfileId, { showPixelGrid: next }),
              )
              ws.notify(translate(uiLocale, next ? 'msg.pixelGridOn' : 'msg.pixelGridOff'))
            },
            onFitView: fitView,
            onUndo: handleUndo,
            onRedo: handleRedo,
            onCommitTransform: commitTransformSession,
            onCancelTransform: cancelTransformSession,
            onToggleTransformPerspective: () =>
              updateTransformSession((s) => ({ ...s, perspectiveMode: !s.perspectiveMode })),
            onCommitPaste: () => void commitFloatingPasteSession(),
            onCancelPaste: () => void cancelFloatingPasteSession(),
            onTogglePastePerspective: () =>
              updateFloatingPasteSession((s) => ({ ...s, perspectiveMode: !s.perspectiveMode })),
          },
        }),
      )
  }

  return (
    <LocaleProvider locale={uiLocale}>
    <IconPackProvider mode={ws.prefs.iconPack ?? 'default'} customIcons={ws.customIcons}>
    <div
      className={`studio theme-${ws.prefs.theme} ${customFontApplied ? 'custom-ui-font' : ''} ${ws.prefs.leftHanded ? 'left-handed' : ''} ${ws.noUiMode ? 'no-ui' : ''} ${isMobileWorkspace ? 'studio-mobile' : 'studio-desktop'}`}
      data-testid="studio-root"
      data-workspace-mode={workspaceMode.category}
      data-workspace-orientation={workspaceMode.orientation}
      data-ui-font={customFontApplied ? ws.customUiFont!.name : 'default'}
      style={studioRootStyle}
    >
      {isPixelTo3DActive && !hasVolumetricData ? (
        <div className="modal-backdrop" data-testid="vol-enable-gate">
          <div className="bevel-panel" role="dialog" aria-labelledby="vol-enable-title">
            <h2 id="vol-enable-title">{translate(uiLocale, 'vol.enableTitle')}</h2>
            <p>
              {translate(uiLocale, 'vol.enableLimit', {
                max: MAX_VOLUMETRIC_SIZE,
                w: width,
                h: height,
                cw: Math.min(MAX_VOLUMETRIC_SIZE, width),
                ch: Math.min(MAX_VOLUMETRIC_SIZE, height),
              })}
            </p>
            <button
              type="button"
              className="button button-accent"
              data-testid="vol-enable-confirm"
              onClick={handleConfirmVolumetricCopy}
            >
              {translate(uiLocale, 'vol.enableConfirm')}
            </button>
            <button
              type="button"
              className="button"
              data-testid="vol-enable-cancel"
              onClick={() => handleViewChange('2d')}
            >
              {translate(uiLocale, 'vol.enableCancel')}
            </button>
          </div>
        </div>
      ) : null}
      <div
        className={`workspace ${isMobileWorkspace ? 'workspace-mobile' : 'workspace-desktop'} ${isLandscapeMobile ? 'workspace-mobile-landscape' : ''} view-${ws.activeView} ${isMobileWorkspace && isVolumetric ? `px3d-mobile-submode-${mobilePx3dSubmode}` : ''} layers-dock-${effectiveWorkspaceSideDockClass} dock-align-${bottomDockAlignment} timeline-row-${timelineRowPlacement} ${ws.activeProfile.layerOnlyPanel ? 'layer-only-mode' : ''} ${timelineExpandedWidth && hasBottomTimeline ? 'timeline-expanded-width' : ''} ${ws.contextOpen ? '' : 'no-context'} ${ws.dockHeightCustomized ? 'dock-resized' : ''} ${ws.gestureHeight !== null ? 'gesture-height-custom' : ''} ${ws.paletteHeight !== null ? 'palette-height-custom' : ''} ${!ws.visiblePanels.timeline ? 'timeline-hidden' : ''} ${!sideDocksVisible ? 'side-docks-hidden' : ''} ${!hasBottomDock ? 'no-bottom-dock' : ''} ${visibleNonTimelineCount === 1 ? 'bottom-dock-single-side' : ''} ${hasBottomTimeline && !sideDocksVisible ? 'bottom-dock-only-timeline' : ''} ${!hasBottomTimeline && sideDocksVisible ? 'bottom-dock-only-sides' : ''} ${!ws.layersOpen || !ws.visiblePanels.timeline ? 'layers-collapsed' : ''} ${sideDocksAllCollapsed ? 'side-docks-collapsed' : ''} ${ws.propertiesOpen && !isMobileWorkspace && !isTilesetOrTilemapView ? `props-dock-${ws.propertiesDockSide} ${ws.propertiesCollapsed ? 'props-collapsed' : ''}` : ''}`}
        style={
          {
            '--dock-height': `${ws.dockHeight}px`,
            '--layers-side-width': `${ws.sideDockWidth}px`,
            '--props-dock-width': `${ws.propertiesDockWidth}px`,
            '--mobile-top-inset': `${mobileInsets.top}px`,
            '--mobile-bottom-inset': `${mobileInsets.bottom}px`,
            ...(ws.gestureHeight !== null
              ? { '--gesture-effective-height': `${ws.gestureHeight}px` }
              : {}),
            ...(ws.paletteHeight !== null
              ? { '--palette-effective-height': `${ws.paletteHeight}px` }
              : {}),
          } as CSSProperties
        }
      >
        {ws.noUiMode ? (
          <button
            type="button"
            className="no-ui-restore-btn bevel-panel"
            data-testid="restore-ui"
            title={translate(uiLocale, 'msg.restoreUiHint')}
            onClick={() => ws.setNoUiMode(false)}
          >
            {translate(uiLocale, 'hud.showUi')}
          </button>
        ) : null}

        {!isMobileWorkspace ? (
          <>
            <TopHudBar
              title={documentModel.meta.title}
              toast={ws.toast}
              tool={ws.tool}
              shapeMode={ws.shapeMode}
              activeColor={ws.activeColor}
              previousColor={ws.previousColor}
              width={surfaceWidth}
              height={surfaceHeight}
            selection={ws.selection}
            galleryOpen={ws.galleryOpen}
            newDocumentOpen={ws.newDocumentOpen}
            exportModalOpen={ws.exportModalOpen}
            settingsOpen={ws.settingsOpen}
            moreToolsOpen={ws.moreToolsOpen}
            additionalToolsOpen={ws.additionalToolsOpen}
            colorPickerOpen={ws.colorPickerOpen}
            handyJoystickOpen={ws.handyJoystickOpen}
            panelsManagerOpen={ws.panelsManagerOpen}
            keyboardShortcuts={ws.prefs.keyboardShortcuts}
            activeView={ws.activeView}
            onViewChange={handleViewChange}
            canUndo={canUndo(history, activeHistoryContext)}
            canRedo={canRedo(history, activeHistoryContext)}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onTogglePanelsManager={() => {
              ws.setPanelsManagerOpen((open) => {
                const next = !open
                if (next) {
                  ws.setSettingsOpen(false)
                  ws.setMoreToolsOpen(false)
                  ws.setNewDocumentOpen(false)
                  ws.setColorPickerOpen(false)
                }
                return next
              })
            }}
            draft={ws.draft}
            onOpenGallery={handleRequestLeaveEditor}
            onToggleNewDocument={() => {
              ws.setPanelsManagerOpen(false)
              ws.setNewDocumentOpen((open) => !open)
            }}
            onCloseNewDocument={() => ws.setNewDocumentOpen(false)}
            onSaveProject={handleSaveProject}
            onOpenExportModal={() => {
              ws.setPanelsManagerOpen(false)
              ws.setExportModalOpen(true)
            }}
            onToggleSettings={() => {
              ws.setPanelsManagerOpen(false)
              ws.setSettingsOpen((open) => !open)
            }}
            onSelectTool={ws.selectTool}
            onToggleMoreTools={() => {
              ws.setPanelsManagerOpen(false)
              ws.setMoreToolsOpen((v) => !v)
            }}
            onCloseMoreTools={() => ws.setMoreToolsOpen(false)}
            onStartDragSwatch={ws.setDraggedSwatch}
            onCancelSwatchDrag={() => ws.setDraggedSwatch(null)}
            onDropSwatch={handleDropSwatchAtClientPoint}
            onSelectColor={ws.selectColor}
            onToggleColorPicker={() => ws.setColorPickerOpen((v) => !v)}
            onChangeDraft={ws.setDraft}
            onCreateDocument={() => handleCreateDocument(ws.draft)}
            onOpenAdditionalTool={(tab) => {
              ws.openAdditionalTool(tab)
              ws.setMoreToolsOpen(false)
            }}
            onOpenResizeDialog={() => {
              ws.setResizeDialogOpen(true)
              ws.setMoreToolsOpen(false)
            }}
            onOpenGuidesDialog={() => {
              ws.setGuidesDialogOpen(true)
              ws.setMoreToolsOpen(false)
            }}
            onOpenPresetsDialog={() => {
              ws.setPresetsDialogOpen(true)
              ws.setMoreToolsOpen(false)
            }}
            onOpenProjectProperties={() => {
              ws.setProjectPropsOpen(true)
              ws.setMoreToolsOpen(false)
            }}
            showTilePalette={
              ws.activeView === '2d' &&
              documentModel.layers[snapshot.activeLayerId]?.kind === 'tilemap'
            }
            onToggleTileset={() => {
              ws.setTilesetOpen((v) => !v)
              ws.setMoreToolsOpen(false)
            }}
            onToggleHandyJoystick={() => {
              ws.setHandyJoystickOpen((v) => !v)
              ws.setMoreToolsOpen(false)
            }}
            onApplyOutline={handleApplyOutline}
            onColorReplace={handleColorReplace}
            onApplyCelOperation={applyCelOperation}
          >
            <WorkspacePanelsPopover
              open={ws.panelsManagerOpen}
              activeProfileId={ws.activeProfileId}
              bottomDockOrder={bottomDockOrder}
              layerDockPosition={effectiveLayerDockPosition}
              visiblePanels={ws.visiblePanels}
              collapsedPanels={ws.collapsedPanels}
              propertiesDockSide={ws.propertiesDockSide}
              previewOpen={ws.previewOpen}
              symmetryOpen={ws.symmetryOpen}
              contextOpen={ws.contextOpen}
              savedLayouts={ws.prefs.savedWorkspaceLayouts}
              activeLayoutId={ws.prefs.activeWorkspaceLayoutId}
              onTogglePanelVisible={(panelId) => ws.setPanelVisible(panelId, (v) => !v)}
              onTogglePanelCollapsed={(panelId) => ws.setPanelCollapsed(panelId, (c) => !c)}
              onMovePanel={ws.moveBottomDockPanel}
              onChangePropertiesDockSide={ws.setPropertiesDockSide}
              onApplyLayout={handleApplyWorkspaceLayout}
              onSaveCurrentLayout={handleSaveCurrentWorkspaceLayout}
              onTogglePreview={() => ws.setPreviewOpen((open) => !open)}
              onToggleSymmetry={() => ws.setSymmetryOpen((open) => !open)}
              onToggleContextRail={() => ws.setContextOpen((open) => !open)}
              onResetProfileLayout={() => {
                ws.resetActiveProfileLayout()
                ws.setNoUiMode(false)
                ws.setResetTick((t) => t + 1)
                fitView()
                ws.notify(translate(uiLocale, 'msg.workspaceReset'))
              }}
              onOpenLayoutSettings={() => {
                ws.setPanelsManagerOpen(false)
                setSettingsRequestedTab((prev) => ({
                  tab: 'workspace',
                  nonce: (prev?.nonce ?? 0) + 1,
                }))
                ws.setSettingsOpen(true)
              }}
              onClose={() => ws.setPanelsManagerOpen(false)}
            />
            {communityBridgeElement}
          </TopHudBar>
          {isVolumetric && documentModel.volumetric ? (
            <PixelTo3dCanvasesPanel
              volumetric={documentModel.volumetric}
              palette={documentModel.palette}
              activeFaceId={activeVolumetricFaceId}
              onSelectFace={(faceId) => handleSelectVolumetricFace(faceId, true)}
              onResizeDimensions={handleResizeVolumetricDimensions}
            />
          ) : null}
          </>
        ) : (
          <div ref={mobileTopRegionRef} className="mobile-top-region">
            <MobileTopBar
              title={documentModel.meta.title}
              toast={ws.toast}
              history={history}
              historyContext={activeHistoryContext}
              hasUnsavedChanges={hasUnsavedChanges}
              storageLocation={ws.prefs.storageLocation ?? 'device'}
              driveConnectionState={driveConnectionState}
              driveNeedsAuth={driveNeedsAuth}
              driveSyncStatus={driveSyncStatus}
              syncConflict={syncConflict}
              cloudSyncConflict={cloudSyncConflict}
              newDocumentOpen={ws.newDocumentOpen}
              settingsOpen={ws.settingsOpen}
              exportModalOpen={ws.exportModalOpen}
              previewOpen={mobilePreviewOpen}
              referenceOpen={ws.referenceOpen}
              symmetryOpen={ws.symmetryOpen}
              pixelGridVisible={ws.prefs.showPixelGrid}
              tiledMode={ws.prefs.tiledMode}
              handyJoystickOpen={ws.handyJoystickOpen}
              threeDEnabled={ws.threeDEnabled}
              activeView={ws.activeView}
              draft={ws.draft}
              onOpenGallery={handleRequestLeaveEditor}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onSaveProject={handleSaveProject}
              onSyncDriveNow={() => void handleSyncDriveNow()}
              onSignInDrive={() => void handleSignInDrive()}
              onReconnectDrive={() => void handleReconnectDrive()}
              onToggleNewDocument={() => ws.setNewDocumentOpen((open) => !open)}
              onCloseNewDocument={() => ws.setNewDocumentOpen(false)}
              onChangeDraft={ws.setDraft}
              onCreateDocument={() => handleCreateDocument(ws.draft)}
              onOpenExportModal={() => ws.setExportModalOpen(true)}
              onOpenProjectProperties={() => ws.setProjectPropsOpen(true)}
              onOpenResizeDialog={() => ws.setResizeDialogOpen(true)}
              onOpenGuidesDialog={() => ws.setGuidesDialogOpen(true)}
              onOpenPresetsDialog={() => ws.setPresetsDialogOpen(true)}
              onOpenAdditionalTool={(tab) => ws.openAdditionalTool(tab)}
              onTogglePreview={() => setMobilePreviewOpen((v) => !v)}
              onToggleReference={() => ws.setReferenceOpen((v) => !v)}
              onToggleSymmetry={() => ws.setSymmetryOpen((v) => !v)}
              onTogglePixelGrid={() =>
                ws.setPrefs((p) => ({ ...p, showPixelGrid: !p.showPixelGrid }))
              }
              onToggleTiledMode={() => ws.setPrefs((p) => ({ ...p, tiledMode: !p.tiledMode }))}
              onToggleHandyJoystick={() => ws.setHandyJoystickOpen((v) => !v)}
              onToggleSettings={() => ws.setSettingsOpen((open) => !open)}
              onViewChange={handleViewChange}
            >
              {communityBridgeElement}
            </MobileTopBar>

            {isVolumetric && documentModel.volumetric ? (
              <div
                className="px3d-mobile-submode-bar bevel-panel"
                data-testid="px3d-mobile-submode"
                role="tablist"
                aria-label={translate(uiLocale, 'vol.modeLabel')}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobilePx3dSubmode === 'draw'}
                  className={`mini-button ${mobilePx3dSubmode === 'draw' ? 'active' : ''}`}
                  data-testid="px3d-mobile-submode-draw"
                  onClick={() => setMobilePx3dSubmode('draw')}
                >
                  {translate(uiLocale, 'vol.mobileSubDraw')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobilePx3dSubmode === '3d'}
                  className={`mini-button ${mobilePx3dSubmode === '3d' ? 'active' : ''}`}
                  data-testid="px3d-mobile-submode-3d"
                  onClick={() => setMobilePx3dSubmode('3d')}
                >
                  {translate(uiLocale, 'vol.mobileSubPreview')}
                </button>
              </div>
            ) : null}

            {isVolumetric && documentModel.volumetric && mobilePx3dSubmode === 'draw' ? (
              <SixFaceSwitcherStrip
                volumetric={documentModel.volumetric}
                activeFaceId={activeVolumetricFaceId}
                activeView={ws.activeView === '3d' ? '3d' : '2d'}
                isMobileWorkspace
                onionSkinSettings={volumetricOnionSkin}
                facePaintCounts={volumetricCrossViewOverlay?.facePaintCounts}
                onSelectFace={(faceId) => handleSelectVolumetricFace(faceId, true)}
                onToggleFaceVisible={handleToggleVolumetricFaceVisible}
                onToggleFaceMirror={handleToggleVolumetricFaceMirror}
                onChangeOnionSkinSettings={setVolumetricOnionSkin}
                onResetOnionSkinSettings={() =>
                  setVolumetricOnionSkin(createDefaultVolumetricOnionSkinSettings())
                }
                onToggleViewMode={ws.threeDEnabled ? ws.setActiveView : undefined}
                onReconstructNow={handleReconstructVolumetricNow}
              />
            ) : null}

            {!isLandscapeMobile && !isTilesetOrTilemapView && !(isVolumetric && mobilePx3dSubmode === '3d') ? (
              <MobileToolStrip
                tool={ws.tool}
                shapeMode={ws.shapeMode}
                brushSize={ws.brushSize}
                brushOpacity={ws.brushOpacity}
                showOpacity={ws.prefs.showOpacity}
                sizeBookmarks={ws.prefs.sizeBookmarks}
                activeColor={ws.activeColor}
                colorPickerOpen={ws.colorPickerOpen}
                width={surfaceWidth}
                height={surfaceHeight}
                selection={ws.selection}
                onSelectTool={ws.selectTool}
                onChangeBrushSize={ws.setBrushSize}
                onChangeBrushOpacity={ws.setBrushOpacity}
                onToggleColorPicker={() => ws.setColorPickerOpen((v) => !v)}
                onSelectColor={ws.selectColor}
                onStartDragSwatch={ws.setDraggedSwatch}
                onCancelSwatchDrag={() => ws.setDraggedSwatch(null)}
                onDropSwatch={handleDropSwatchAtClientPoint}
                onOpenAdditionalTool={(tab) => ws.openAdditionalTool(tab)}
                onApplyCelOperation={applyCelOperation}
              />
            ) : null}
          </div>
        )}

        {!isMobileWorkspace ? (
          !isTilesetOrTilemapView ? (
          <LeftSliderRail
            tool={ws.tool}
            toolRef={ws.toolRef}
            brushSize={ws.brushSize}
            brushOpacity={ws.brushOpacity}
            prefs={ws.prefs}
            history={history}
            historyContext={activeHistoryContext}
            bookmarkPopover={ws.bookmarkPopover}
            sizeBoardOpen={ws.sizeBoardOpen}
            sliderQuickRef={ws.sliderQuickRef}
            shapeDragActive={ws.shapeDragActive}
            shapeModifier={ws.shapeModifier}
            onSetShapeModifier={ws.setShapeModifier}
            onChangeBrushSize={ws.setBrushSize}
            onChangeBrushOpacity={ws.setBrushOpacity}
            onToggleBookmarkPopover={(which) =>
              ws.setBookmarkPopover((curr) => (curr === which ? null : which))
            }
            onCloseBookmarkPopover={() => ws.setBookmarkPopover(null)}
            onToggleSizeBoard={() => ws.setSizeBoardOpen((v) => !v)}
            onOpenSizeBoard={() => ws.setSizeBoardOpen(true)}
            onCloseSizeBoard={() => ws.setSizeBoardOpen(false)}
            onSelectTool={ws.selectTool}
            onRestoreQuickTool={(prevTool, silent) => {
              ws.setTool(prevTool)
              if (!silent) {
                ws.notify(
                  translate(uiLocale, 'msg.restoredTool', {
                    tool: translate(uiLocale, TOOL_MESSAGE_IDS[prevTool]),
                  }),
                )
              }
            }}
            onUpdatePrefs={ws.setPrefs}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
          ) : null
        ) : isLandscapeMobile && !isTilesetOrTilemapView && !(isVolumetric && mobilePx3dSubmode === '3d') ? (
          <MobileToolStrip
            tool={ws.tool}
            shapeMode={ws.shapeMode}
            brushSize={ws.brushSize}
            brushOpacity={ws.brushOpacity}
            showOpacity={ws.prefs.showOpacity}
            sizeBookmarks={ws.prefs.sizeBookmarks}
            activeColor={ws.activeColor}
            colorPickerOpen={ws.colorPickerOpen}
            width={surfaceWidth}
            height={surfaceHeight}
            selection={ws.selection}
            onSelectTool={ws.selectTool}
            onChangeBrushSize={ws.setBrushSize}
            onChangeBrushOpacity={ws.setBrushOpacity}
            onToggleColorPicker={() => ws.setColorPickerOpen((v) => !v)}
            onSelectColor={ws.selectColor}
            onStartDragSwatch={ws.setDraggedSwatch}
            onCancelSwatchDrag={() => ws.setDraggedSwatch(null)}
            onDropSwatch={handleDropSwatchAtClientPoint}
            onOpenAdditionalTool={(tab) => ws.openAdditionalTool(tab)}
            onApplyCelOperation={applyCelOperation}
          />
        ) : null}

        {isMobileWorkspace && ws.shapeDragActive ? (
          <div
            className="shape-live-modifiers mobile-shape-live-modifiers"
            data-testid="shape-live-modifiers"
            aria-label={`${translate(uiLocale, 'rail.moveShape')} / ${translate(uiLocale, 'rail.rotateShape')}`}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`shape-live-mod-btn ${ws.shapeModifier === 'move' ? 'active' : ''}`}
              data-testid="shape-live-move"
              aria-label={translate(uiLocale, 'rail.extra.moveShapeHint')}
              onPointerDown={(e) => {
                e.stopPropagation()
                ws.setShapeModifier('move')
              }}
              onPointerUp={() => ws.setShapeModifier('none')}
              onPointerCancel={() => ws.setShapeModifier('none')}
              onLostPointerCapture={() => ws.setShapeModifier('none')}
            >
              <Icon name="move" />
              <span>{translate(uiLocale, 'rail.moveShape')}</span>
            </button>
            <button
              type="button"
              className={`shape-live-mod-btn ${ws.shapeModifier === 'rotate' ? 'active' : ''}`}
              data-testid="shape-live-rotate"
              aria-label={translate(uiLocale, 'rail.extra.rotShapeHint')}
              onPointerDown={(e) => {
                e.stopPropagation()
                ws.setShapeModifier('rotate')
              }}
              onPointerUp={() => ws.setShapeModifier('none')}
              onPointerCancel={() => ws.setShapeModifier('none')}
              onLostPointerCapture={() => ws.setShapeModifier('none')}
            >
              <Icon name="rotate-free" />
              <span>{translate(uiLocale, 'rail.rotateShape')}</span>
            </button>
          </div>
        ) : null}

        <QuickActionMenu
          open={ws.squeezeMenuOpen}
          mode={ws.prefs.pencilSqueezeMode}
          activeTool={ws.tool}
          activeColor={ws.activeColor}
          paletteColors={documentModel.palette.colors}
          recentColors={ws.recentColors}
          shadingMode={ws.shadingMode}
          onSelectTool={ws.selectTool}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSelectColor={ws.selectColor}
          onChangeShadingMode={ws.setShadingMode}
          onToggleMode={(mode) =>
            ws.setPrefs((p) => ({ ...p, pencilSqueezeMode: mode }))
          }
          onHoverActionChange={(act) => {
            squeezeHoverActionRef.current = act
          }}
          onClose={() => ws.setSqueezeMenuOpen(false)}
        />

        <main
          key="editor-viewport"
          className={`viewport ${ws.canvasDropActive ? 'drop-target-active' : ''} ${selectionMoveHover ? 'selection-move-hover' : ''} ${viewportCursorState.spacePanReady ? 'space-pan-ready' : ''} ${viewportCursorState.altEyedropperActive ? 'alt-eyedropper' : ''} ${viewportCursorState.layerLocked ? 'layer-locked-tool' : ''}`}
          data-testid="viewport"
          ref={ws.viewportRef}
          tabIndex={0}
          onContextMenu={(event) => {
            if (isEditableContextTarget(event.target)) return
            if (
              event.target instanceof Element &&
              event.target.closest(
                '.transform-toolbar, .polyline-toolbar, .curve-toolbar, .perspective-edit-bar',
              ) !== null
            ) {
              return
            }
            const docPt = documentPoint(event)
            if (!event.shiftKey) {
              const rightAction = ws.prefsRef.current.mouseRightAction ?? 'context-menu'
              if (rightAction === 'eyedropper') {
                event.preventDefault()
                event.stopPropagation()
                if (pixelInsideDocument(surfaceDocument, docPt)) {
                  const sampled = sampleComposite(
                    surfaceDocument,
                    Math.floor(docPt.x),
                    Math.floor(docPt.y),
                  )
                  if (sampled !== null && sampled.a > 0) {
                    const hex = colorToHex(sampled)
                    ws.selectColor(hex)
                    if (surfaceDocument.colorMode === 'rgba8') {
                      ws.setActiveAlpha(sampled.a)
                    }
                    ws.setStatus(translate(uiLocale, 'msg.sampledFromComposite', { hex }))
                  }
                }
                return
              }
              if (rightAction === 'swap-color') {
                event.preventDefault()
                event.stopPropagation()
                handleSwapColors()
                return
              }
              if (rightAction === 'erase') {
                event.preventDefault()
                event.stopPropagation()
                return
              }
            }
            event.preventDefault()
            event.stopPropagation()
            openCanvasContextMenu(
              { clientX: event.clientX, clientY: event.clientY },
              docPt,
              event.currentTarget,
            )
          }}
          onKeyDown={(event) => {
            if (!isContextMenuKeyEvent(event) || isEditableContextTarget(event.target)) return
            event.preventDefault()
            event.stopPropagation()
            const anchorTarget =
              (ws.transformSession !== null
                ? event.currentTarget.querySelector<HTMLElement>('[data-testid="transform-move-area"]')
                : ws.floatingPasteSession !== null
                  ? event.currentTarget.querySelector<HTMLElement>('[data-testid="floating-paste-move-area"]')
                  : ws.selection !== null
                    ? event.currentTarget.querySelector<HTMLElement>('[data-testid="selection-marquee"]')
                    : null) ??
              (event.target instanceof HTMLElement ? event.target : event.currentTarget)
            openCanvasContextMenu(
              getKeyboardContextAnchor(anchorTarget),
              null,
              event.target instanceof HTMLElement ? event.target : event.currentTarget,
              { forceInsideSelection: ws.selection !== null },
            )
          }}
          onPointerDown={(event) => {
            pointerInputTypeRef.current = event.pointerType || 'mouse'
            handlePointerDown(event)
            updateSelectionMoveHover(event, event.pointerType, event.ctrlKey || event.metaKey)
          }}
          onPointerMove={(event) => {
            handlePointerMove(event)
            updateSelectionMoveHover(event, event.pointerType, event.ctrlKey || event.metaKey)
          }}
          onPointerUp={(event) => {
            handlePointerUp(event, false)
            updateSelectionMoveHover(event, event.pointerType, event.ctrlKey || event.metaKey)
          }}
          onPointerCancel={(event) => {
            handlePointerUp(event, true)
            setSelectionMoveHover(false)
          }}
          onPointerLeave={() => {
            setSelectionMoveHover(false)
            ws.setPointer(null)
          }}
          onDoubleClick={() => {
            if (ws.linePolylineSessionRef.current !== null) {
              commitLinePolylineSession()
              return
            }
            if (
              ws.toolRef.current === 'selection' &&
              ws.selectionTypeRef.current === 'polygon' &&
              ws.polygonDraftRef.current.length >= 3
            ) {
              commitPolygonSelection()
            }
          }}
          onDragOver={(event) => {
            const types = event.dataTransfer.types
            const colorDrag = ws.draggedSwatch !== null || types.includes('text/plain')
            if (colorDrag || types.includes('Files')) {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
              if (types.includes('Files')) {
                ws.setCanvasDropActive(true)
              }
            }
          }}
          onDragLeave={() => ws.setCanvasDropActive(false)}
          onDrop={(event) => {
            ws.setCanvasDropActive(false)
            const droppedFiles = extractDroppedImageFiles(event.dataTransfer)
            if (droppedFiles.length > 0) {
              event.preventDefault()
              for (const file of droppedFiles) {
                handleDropImageAsLayer(file)
              }
              return
            }
            const raw = event.dataTransfer.getData('text/plain').trim()
            const fromTransfer = /^#?[0-9a-fA-F]{6}$/.test(raw)
              ? raw.startsWith('#')
                ? raw
                : `#${raw}`
              : null
            const hex = fromTransfer ?? ws.draggedSwatch
            if (hex === null) return
            event.preventDefault()
            const dropPt = documentPoint(event)
            if (pixelInsideDocument(surfaceDocument, dropPt)) {
              performBucketFillAt(dropPt, dropPt, hex)
              ws.selectColor(hex)
            }
            ws.setDraggedSwatch(null)
          }}
        >
          <div
            ref={ws.surfaceRef}
            className="canvas-surface"
            style={
              {
                transform: buildSurfaceTransform(
                  ws.panStateRef.current,
                  ws.zoomRef.current,
                  ws.renderedZoomRef.current,
                  ws.canvasRotationRef.current,
                ),
                '--selection-ants-opacity': ws.marchingAntsOpacity / 100,
              } as CSSProperties
            }
          >
            <canvas
              ref={ws.canvasRef}
              data-testid="editor-canvas"
              data-doc-width={surfaceWidth}
              data-doc-height={surfaceHeight}
              className={`editor-canvas tool-${ws.tool} ${selectionMoveHover ? 'selection-move-hover' : ''}`}
              aria-label={translate(uiLocale, 'app.canvasAria')}
            />

            <CanvasViewportOverlays
              width={surfaceWidth}
              height={surfaceHeight}
              renderedZoom={ws.renderedZoom}
              tool={ws.tool}
              selectionType={ws.selectionType}
              selectionMode={ws.selectionMode}
              selection={ws.selection}
              onStartSelectionMoveDrag={onStartSelectionMoveHandleDrag}
              polygonDraft={ws.polygonDraft}
              polygonHover={ws.polygonHover}
              bucketDragLine={ws.bucketDragLine}
              symmetryOpen={ws.symmetryOpen}
              symmetryGroups={symmetryGroups}
              selectedSymGroup={selectedSymGroup}
              symmetrySegments={symmetrySegments}
              lineCurveSession={ws.lineCurveSession}
              linePolylineSession={ws.linePolylineSession}
              transformSession={ws.transformSession}
              getInitialPointer={() => ws.pointerRef.current}
              subscribePointer={ws.subscribePointer}
              brushSize={ws.brushSize}
              brushMode={ws.brushMode}
              canvasRotation={ws.canvasRotation}
              layerLocked={activeLayerLocked}
              hideBrushCursor={
                viewportCursorState.spacePanReady ||
                viewportCursorState.altEyedropperActive ||
                viewportCursorState.selectionMoveHover ||
                ws.transformSession !== null ||
                ws.floatingPasteSession !== null ||
                ws.shapeDragActive
              }
              activeColor={ws.activeColor}
              lightingToolOptions={ws.lightingToolOptions}
              lightingDragPreview={ws.lightingDragPreview}
              volumetricOverlay={volumetricCrossViewOverlay}
              showVolumetricReference={isVolumetric && volumetricOnionSkin.enabled}
              volumetricOnionSkinOpacity={volumetricOnionSkin.opacity}
              showVolumetricAlignmentGuides={volumetricOnionSkin.showAlignmentGuides}
              onStartSymKnobDrag={(id, kind, e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                e.stopPropagation()
                symKnobDragRef.current = { id, kind }
                ws.viewportRef.current?.setPointerCapture(e.pointerId)
              }}
              onStartCurveHandleDrag={(handle, e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                e.preventDefault()
                e.stopPropagation()
                ws.curveHandleDragRef.current = handle
                try {
                  ws.viewportRef.current?.setPointerCapture(e.pointerId)
                } catch {
                  // Ignore if pointer capture fails in non-supporting environment
                }
              }}
              onCommitLineCurveSession={commitLineCurveSession}
              onCancelLineCurveSession={cancelLineCurveSession}
              onUndoLinePolylinePoint={undoLinePolylineVertex}
              onCommitLinePolylineSession={commitLinePolylineSession}
              onCancelLinePolylineSession={cancelLinePolylineSession}
              onStartTransformDrag={(kind, e, tr) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                e.stopPropagation()
                const docPt = documentPoint(e)
                ws.transformDragRef.current = {
                  kind,
                  startDoc: docPt,
                  startDx: tr.dx,
                  startDy: tr.dy,
                  startScaleX: tr.scaleX,
                  startScaleY: tr.scaleY,
                  startRot: tr.rotationDeg,
                  startCorners: tr.perspectiveCorners,
                }
                ws.viewportRef.current?.setPointerCapture(e.pointerId)
              }}
              onUpdateTransformSession={updateTransformSession}
              onCommitTransformSession={commitTransformSession}
              onCancelTransformSession={cancelTransformSession}
              floatingPasteSession={ws.floatingPasteSession}
              onStartFloatingPasteDrag={(kind, e, fp) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                e.stopPropagation()
                const docPt = documentPoint(e)
                ws.floatingPasteDragRef.current = {
                  kind,
                  startDoc: docPt,
                  startDestX: fp.destX,
                  startDestY: fp.destY,
                  startDx: fp.dx,
                  startDy: fp.dy,
                  startScaleX: fp.scaleX,
                  startScaleY: fp.scaleY,
                  startRot: fp.rotationDeg,
                  startCorners: fp.perspectiveCorners,
                }
                try {
                  ws.viewportRef.current?.setPointerCapture(e.pointerId)
                } catch {
                  // pointer capture fallback
                }
              }}
              onUpdateFloatingPasteSession={updateFloatingPasteSession}
              onCommitFloatingPasteSession={() => void commitFloatingPasteSession()}
              onCancelFloatingPasteSession={() => void cancelFloatingPasteSession()}
              editingPerspectiveGuides={ws.editingPerspectiveGuides}
              perspectiveGuides={ws.perspectiveGuides}
              onStartPerspectiveVpDrag={onStartPerspectiveVpDrag}
              onStartPerspectiveHorizonDrag={onStartPerspectiveHorizonDrag}
              onSelectPerspectivePreset={(mode) =>
                handleUpdatePerspectiveGuides((prev) =>
                  createPerspectivePreset(mode, surfaceWidth, surfaceHeight, prev),
                )
              }
              onFinishPerspectiveEdit={() => ws.setEditingPerspectiveGuides(false)}
            />
          </div>
        </main>

        {isPixelTo3DActive && (!isMobileWorkspace || mobilePx3dSubmode === '3d') ? (
          <Suspense fallback={null}>
            <ThreeCanvasViewport
              documentModel={documentModel}
              title={documentModel.meta.title}
              activeView={ws.activeView === '3d' ? '3d' : '2d'}
              threeDSettings={threeDSettings}
              onChangeThreeDSettings={handleUpdateThreeDSettings}
              activeVolumetricFaceId={activeVolumetricFaceId}
              onSelectVolumetricFace={(faceId) => handleSelectVolumetricFace(faceId, true)}
              onExportGlb={() => handleExportGlb(threeDSettings)}
              gridConfig={ws.gridConfig}
            />
          </Suspense>
        ) : null}

        {seenTilemapEditor ? (
          <div className={isTilesetOrTilemapView ? 'tile-editor-slot' : 'tile-editor-slot is-dormant'}>
            <Suspense fallback={null}>
              <TilemapWorkspace
                documentModel={documentModel}
                activeLayerId={snapshot.activeLayerId}
                checkerLight={ws.prefs.theme === 'pixquare-classic'}
                isMobileWorkspace={compactTilePanes}
                suspended={!isTilesetOrTilemapView}
                gridConfig={ws.gridConfig}
                onUpdateGridConfig={handleUpdateGridConfig}
                onCommitDocument={commitTileWorkspaceDocument}
                onNotify={ws.notify}
              />
            </Suspense>
          </div>
        ) : null}

        {!isVolumetric && !isTilesetOrTilemapView ? (
          <PreviewWindow
            open={isMobileWorkspace ? mobilePreviewOpen : ws.previewOpen}
            className={isMobileWorkspace ? 'mobile-on-demand' : undefined}
            composite={previewComposite}
            docWidth={surfaceWidth}
            docHeight={surfaceHeight}
            pan={ws.pan}
            zoom={ws.zoom}
            viewportWidth={viewportSize.width}
            viewportHeight={viewportSize.height}
            isPlaying={previewPlaying}
            resetTick={ws.resetTick}
            persistedBounds={ws.prefs.floatingPanelBounds?.preview}
            onChangeBounds={(bounds) => updateFloatingBounds('preview', bounds)}
            onClose={() =>
              isMobileWorkspace ? setMobilePreviewOpen(false) : ws.setPreviewOpen(false)
            }
            onFocusPixel={focusPixel}
            onTogglePlay={() => setPreviewPlaying((p) => !p)}
          />
        ) : null}

        <ReferenceBoard
          open={ws.referenceOpen}
          references={references}
          activeReferenceId={activeReferenceId}
          onSelectActive={setActiveReferenceId}
          onTogglePin={toggleReferencePin}
          onMovePinned={movePinnedReference}
          onResizePinned={resizePinnedReference}
          onSetSampling={setReferenceSampling}
          onRemove={removeReference}
          onTriggerAdd={() => ws.referenceInputRef.current?.click()}
          onDropFiles={(files) => addDroppedReferenceFiles(files)}
          onSampleColor={(hex) => {
            ws.selectColor(hex)
            ws.notify(translate(uiLocale, 'msg.sampledFromRef', { hex: hex.toUpperCase() }))
          }}
          onClose={() => ws.setReferenceOpen(false)}
        />

        {!isMobileWorkspace && !isTilesetOrTilemapView && ws.contextOpen ? (
          <ContextActionRail {...sharedContextRailProps} />
        ) : null}

        {ws.propertiesOpen && !isTilesetOrTilemapView ? (
          <PropertiesPanel
            open={ws.propertiesOpen}
            collapsed={ws.propertiesCollapsed}
            dockSide={ws.propertiesDockSide}
            dockWidth={ws.propertiesDockWidth}
            isMobile={isMobileWorkspace}
            persistedBounds={ws.prefs.floatingPanelBounds?.properties}
            onChangeBounds={(bounds) => updateFloatingBounds('properties', bounds)}
            onClose={() => ws.setPropertiesOpen(false)}
            onToggleCollapsed={() => ws.setPropertiesCollapsed((c) => !c)}
            onChangeDockSide={ws.setPropertiesDockSide}
            onResizeWidth={ws.setPropertiesDockWidth}
            onCommitWidth={(nextWidth) =>
              ws.commitActiveProfileResize({ propertiesDockWidth: nextWidth })
            }
            tool={ws.tool}
            brushSize={ws.brushSize}
            brushOpacity={ws.brushOpacity}
            brushMode={ws.brushMode}
            ditherPattern={ws.ditherPattern}
            shadingMode={ws.shadingMode}
            watercolorMode={ws.watercolorMode}
            sprayMode={ws.sprayMode}
            sprayIntensity={ws.sprayIntensity}
            stabilizer={ws.stabilizer}
            strokeAutoAa={ws.strokeAutoAa}
            shapeMode={ws.shapeMode}
            polygonSides={ws.polygonSides}
            polygonCornerRadius={ws.polygonCornerRadius}
            shapePerfectRatio={ws.shapePerfectRatio}
            shapeCenterOrigin={ws.shapeCenterOrigin}
            perfectAngle={ws.perfectAngle}
            lineCurveMode={ws.lineCurveMode}
            liquifyMode={ws.liquifyMode}
            eyedropperSamplingMode={ws.eyedropperSamplingMode}
            bucketOptions={ws.bucketOptions}
            selectionType={ws.selectionType}
            selectionMode={ws.selectionMode}
            wandOptions={ws.wandOptions}
            colorRangeOptions={ws.colorRangeOptions}
            lightingToolOptions={ws.lightingToolOptions}
            activeCustomBrushName={
              ws.customBrushes.find((b) => b.id === ws.activeCustomBrushId)?.name ?? null
            }
            activeCustomObjectName={
              ws.customObjects.find((o) => o.id === ws.activeCustomObjectId)?.name ?? null
            }
            toolPresets={ws.toolPresets}
            documentId={documentModel.id}
            isToolModified={isActiveToolModified}
            activeColor={ws.activeColor}
            recentColors={ws.recentColors}
            onChangeBrushSize={ws.setBrushSize}
            onChangeBrushOpacity={ws.setBrushOpacity}
            onChangeBrushMode={sharedContextRailProps.onSelectBrushMode}
            onChangeDitherPattern={ws.setDitherPattern}
            onChangeShadingMode={ws.setShadingMode}
            onToggleWatercolor={sharedContextRailProps.onToggleWatercolorMode}
            onChangeSprayMode={ws.setSprayMode}
            onChangeSprayIntensity={ws.setSprayIntensity}
            onChangeStabilizer={ws.setStabilizer}
            onToggleStrokeAutoAa={sharedContextRailProps.onToggleStrokeAutoAa}
            onChangeShapeMode={ws.setShapeMode}
            onChangePolygonSides={ws.setPolygonSides}
            onChangePolygonCornerRadius={ws.setPolygonCornerRadius}
            onToggleShapePerfectRatio={sharedContextRailProps.onToggleShapePerfectRatio}
            onToggleShapeCenterOrigin={sharedContextRailProps.onToggleShapeCenterOrigin}
            onTogglePerfectAngle={sharedContextRailProps.onTogglePerfectAngle}
            onToggleLineCurveMode={sharedContextRailProps.onToggleLineCurveMode}
            onChangeLiquifyMode={ws.setLiquifyMode}
            onChangeEyedropperSamplingMode={ws.setEyedropperSamplingMode}
            onUpdateBucketOptions={ws.setBucketOptions}
            onChangeSelectionType={ws.setSelectionType}
            onChangeSelectionMode={ws.setSelectionMode}
            onChangeWandOptions={(patch) =>
              ws.setWandOptions((curr) => ({ ...curr, ...patch }))
            }
            onChangeColorRangeOptions={(patch) =>
              ws.setColorRangeOptions((curr) => ({ ...curr, ...patch }))
            }
            onUpdateLightingToolOptions={ws.setLightingToolOptions}
            onApplyToolPreset={handleApplyToolPreset}
            onResetActiveTool={handleResetActiveTool}
            onOpenPresetsDialog={() => ws.setPresetsDialogOpen(true)}
            selection={ws.selection}
            transformSession={ws.transformSession}
            floatingPasteSession={ws.floatingPasteSession}
            onUpdateTransformSession={updateTransformSession}
            onCommitTransformSession={commitTransformSession}
            onCancelTransformSession={cancelTransformSession}
            onUpdateFloatingPasteSession={updateFloatingPasteSession}
            onCommitFloatingPasteSession={() => void commitFloatingPasteSession()}
            onCancelFloatingPasteSession={() => void cancelFloatingPasteSession()}
            onEnterTransform={
              ws.floatingPasteSession !== null ? toggleFloatingPasteTransform : enterTransformMode
            }
            onMorphSelection={(delta) => {
              commitSelectionNudgeSession()
              ws.setSelection((curr) => morphEditorSelection(curr, delta))
            }}
            onInvertSelection={() => {
              commitSelectionNudgeSession()
              ws.setSelection((curr) => invertEditorSelection(curr, surfaceWidth, surfaceHeight))
              ws.notify(translate(uiLocale, 'ctxRail.extra.selInvertedNotify'))
            }}
            onClearSelection={handleClearSelection}
            onFlipH={() => {
              if (ws.transformSession !== null) {
                updateTransformSession((s) => ({ ...s, scaleX: -s.scaleX }))
                return
              }
              if (ws.floatingPasteSession !== null) {
                updateFloatingPasteSession((s) => ({ ...s, scaleX: -s.scaleX }))
                return
              }
              applyCelOperation(translate(uiLocale, 'ctxRail.extra.flipHCelLabel'), (w, doc) =>
                flipWorkingBuffer(
                  w,
                  surfaceWidth,
                  surfaceHeight,
                  'horizontal',
                  doc.palette,
                  ws.selection?.rect ?? null,
                  ws.selection?.mask ?? null,
                ),
              )
            }}
            onFlipV={() => {
              if (ws.transformSession !== null) {
                updateTransformSession((s) => ({ ...s, scaleY: -s.scaleY }))
                return
              }
              if (ws.floatingPasteSession !== null) {
                updateFloatingPasteSession((s) => ({ ...s, scaleY: -s.scaleY }))
                return
              }
              applyCelOperation(translate(uiLocale, 'ctxRail.extra.flipVCelLabel'), (w, doc) =>
                flipWorkingBuffer(
                  w,
                  surfaceWidth,
                  surfaceHeight,
                  'vertical',
                  doc.palette,
                  ws.selection?.rect ?? null,
                  ws.selection?.mask ?? null,
                ),
              )
            }}
            onRotate90={() => {
              if (ws.transformSession !== null) {
                updateTransformSession((s) => ({ ...s, rotationDeg: s.rotationDeg + 90 }))
                return
              }
              if (ws.floatingPasteSession !== null) {
                updateFloatingPasteSession((s) => ({ ...s, rotationDeg: s.rotationDeg + 90 }))
                return
              }
              applyCelOperation(translate(uiLocale, 'ctxRail.extra.rot90CelLabel'), (w, doc) =>
                rotateWorkingBuffer90(
                  w,
                  surfaceWidth,
                  surfaceHeight,
                  doc.palette,
                  ws.selection?.rect ?? null,
                  ws.selection?.mask ?? null,
                ),
              )
            }}
            activeLayer={documentModel.layers[snapshot.activeLayerId]}
            onRenameLayer={renameEditorLayer}
            onChangeLayerOpacity={changeLayerOpacity}
            onChangeLayerBlendMode={handleChangeLayerBlendMode}
            onToggleLayerVisibility={(layerId) => toggleLayerVisibility([layerId])}
            onToggleLayerLocked={(layerId) => toggleLayerLocked([layerId])}
            onToggleLayerAlphaLock={toggleLayerAlphaLock}
            onOpenEffectsPanel={() => ws.openAdditionalTool('post-processing')}
            onOpenTextTool={() => ws.openAdditionalTool('text')}
            docWidth={width}
            docHeight={height}
            colorMode={documentModel.colorMode}
            activeFrame={documentModel.frames.find((f) => f.id === documentModel.activeFrameId)}
            onionSkin={ws.prefs.onionSkin}
            animationSpeedMultiplier={ws.animationSpeedMultiplier}
            onOpenResizeDialog={() => ws.setResizeDialogOpen(true)}
            onChangeFrameDuration={changeFramesDuration}
            onToggleOnion={() =>
              ws.setPrefs((p) => ({
                ...p,
                onionSkin: { ...p.onionSkin, enabled: !p.onionSkin.enabled },
              }))
            }
            onUpdateOnionSkin={(patch) =>
              ws.setPrefs((p) => ({
                ...p,
                onionSkin: { ...p.onionSkin, ...patch },
              }))
            }
            isVolumetric={isVolumetric}
            activeVolumetricFaceLabel={
              isVolumetric ? translate(uiLocale, `vol.face.${activeVolumetricFaceId}`) : null
            }
            onSwitch3dView={ws.threeDEnabled ? () => handleViewChange('3d') : undefined}
            onOpen3dExport={ws.threeDEnabled ? () => handleExportGlb(threeDSettings) : undefined}
          />
        ) : null}

        {!isTilesetOrTilemapView ? (
          <SelectionOptionsBar
            open={ws.tool === 'selection' && ws.selectionPanelOpen}
            selectionType={ws.selectionType}
            selectionMode={ws.selectionMode}
            wandOptions={ws.wandOptions}
            colorRangeOptions={ws.colorRangeOptions}
            selectionBounds={ws.selection?.rect ?? null}
            marchingAntsOpacity={ws.marchingAntsOpacity}
            polygonPointCount={ws.polygonDraft.length}
            hasSelection={ws.selection !== null}
            canPasteSelection={clipboard !== null || hasPersistedClipboard}
            floatingPasteActive={ws.floatingPasteSession !== null}
            transformActive={
              ws.floatingPasteSession !== null
                ? ws.floatingPasteSession.transformActive
                : ws.transformSession !== null
            }
            keyboardShortcuts={ws.prefs.keyboardShortcuts}
            onChangeType={(nextType) => {
              ws.setSelectionType(nextType)
              ws.notify(
                translate(uiLocale, 'ctxRail.extra.selTypeNotify', {
                  type: translate(uiLocale, SELECTION_TYPE_MESSAGE_IDS[nextType]),
                }),
              )
            }}
            onChangeMode={(nextMode) => {
              ws.setSelectionMode(nextMode)
              ws.notify(
                translate(uiLocale, 'ctxRail.extra.selModeNotify', {
                  mode: translate(uiLocale, SELECTION_MODE_MESSAGE_IDS[nextMode]),
                }),
              )
            }}
            onChangeWandOptions={(patch) =>
              ws.setWandOptions((curr) => ({ ...curr, ...patch }))
            }
            onChangeColorRangeOptions={(patch) =>
              ws.setColorRangeOptions((curr) => ({ ...curr, ...patch }))
            }
            onMorphSelection={(delta) => {
              commitSelectionNudgeSession()
              ws.setSelection((curr) => morphEditorSelection(curr, delta))
            }}
            onChangeAntsOpacity={ws.setMarchingAntsOpacity}
            onCommitPolygon={() => commitPolygonSelection()}
            onCancelPolygon={cancelPolygonSelection}
            onEnterTransform={
              ws.floatingPasteSession !== null ? toggleFloatingPasteTransform : enterTransformMode
            }
            onCopySelection={handleCopySelection}
            onCutSelection={handleCutSelection}
            onPasteSelection={() => void handlePasteSelection()}
            onDuplicateSelection={() => void handleDuplicateSelection()}
            onClearSelection={handleClearSelection}
            onSelectAll={handleSelectAllLayerContent}
            onInvert={() => {
              commitSelectionNudgeSession()
              ws.setSelection((curr) => invertEditorSelection(curr, surfaceWidth, surfaceHeight))
              ws.notify(translate(uiLocale, 'ctxRail.extra.selInvertedNotify'))
            }}
            onDeselect={() => {
              commitSelectionNudgeSession()
              ws.setSelection(null)
              ws.notify(translate(uiLocale, 'msg.selectionCleared'))
            }}
            onClose={() => ws.setSelectionPanelOpen(false)}
          />
        ) : null}

        {!isTilesetOrTilemapView ? (!isMobileWorkspace ? (
          isVolumetric && documentModel.volumetric ? (
            <>
              <div
                className="px3d-palette-bar bevel-panel"
                data-testid="px3d-palette-bar"
                role="region"
                aria-label={translate(uiLocale, 'vol.paletteTitle')}
              >
                <button
                  type="button"
                  draggable
                  className="px3d-palette-active color-drag-source"
                  style={{ backgroundColor: ws.activeColor }}
                  title={ws.activeColor.toUpperCase()}
                  aria-label={translate(uiLocale, 'vol.paletteTitle')}
                  onDragStart={(event) => {
                    colorDraggedRef.current = true
                    setColorDragData(event, ws.activeColor)
                  }}
                  onClick={() => {
                    if (colorDraggedRef.current) {
                      colorDraggedRef.current = false
                      return
                    }
                    ws.setColorPickerOpen((v) => !v)
                  }}
                />
                <div className="px3d-palette-swatches">
                  {documentModel.palette.colors.slice(1).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      draggable
                      className={`px3d-palette-swatch color-drag-source ${hex.toLowerCase() === ws.activeColor.toLowerCase() ? 'active' : ''}`}
                      style={{ backgroundColor: hex }}
                      title={hex.toUpperCase()}
                      onDragStart={(event) => {
                        colorDraggedRef.current = true
                        setColorDragData(event, hex)
                      }}
                      onClick={() => {
                        if (colorDraggedRef.current) {
                          colorDraggedRef.current = false
                          return
                        }
                        ws.selectColor(hex)
                      }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="mini-button px3d-palette-add"
                  data-testid="px3d-palette-add"
                  onClick={handleAddActiveToPalette}
                >
                  +
                </button>
              </div>
              <PixelTo3dContextualBar
                volumetric={documentModel.volumetric}
                activeFaceId={activeVolumetricFaceId}
                activeFaceProvenance={getVolumetricFaceProvenance(
                  documentModel.volumetric,
                  activeVolumetricFaceId,
                )}
                activeFacePaintedCount={countPaintedPixelsInBuffer(
                  documentModel.volumetric.faces[activeVolumetricFaceId].buffer,
                  documentModel.volumetric.reconstruction.alphaThreshold,
                )}
                onionSkinSettings={volumetricOnionSkin}
                facePaintCounts={volumetricCrossViewOverlay?.facePaintCounts}
                onToggleFaceVisible={handleToggleVolumetricFaceVisible}
                onToggleFaceMirror={handleToggleVolumetricFaceMirror}
                onMaterializeFace={handleMaterializeVolumetricFace}
                onClearFace={handleClearVolumetricFace}
                onChangeOnionSkinSettings={setVolumetricOnionSkin}
                onResetOnionSkinSettings={() =>
                  setVolumetricOnionSkin(createDefaultVolumetricOnionSkinSettings())
                }
                onUpdateReconstructionConfig={handleUpdateVolumetricReconstructionConfig}
                onReconstructNow={handleReconstructVolumetricNow}
              />
            </>
          ) : (
            <>
              {visibleBottomPanels.length > 0 ? (
                <section
                  ref={bottomDockRef}
                  className={`bottom-dock ${bottomDockDrag ? 'is-reordering' : ''}`}
                  aria-label={translate(uiLocale, 'app.dockAria')}
                  data-dock-order={visibleBottomPanels.join(',')}
                  data-dock-alignment={bottomDockAlignment}
                  onClickCapture={(e) => {
                    if (suppressBottomDockClickRef.current) {
                      e.stopPropagation()
                      e.preventDefault()
                    }
                  }}
                  style={
                    {
                      '--dock-height': `${ws.dockHeight}px`,
                      '--dock-columns': bottomDockGridColumns,
                      '--dock-gap': `${bottomDockGap}px`,
                      '--gesture-width': `${ws.gestureWidth}px`,
                      '--palette-width': `${ws.paletteWidth}px`,
                      '--timeline-width': `${ws.timelineWidth}px`,
                      '--gesture-mobile-order': String(mobileDockOrders.gesture),
                      '--palette-mobile-order': String(mobileDockOrders.palette),
                      '--timeline-mobile-order': String(mobileDockOrders.timeline),
                    } as CSSProperties
                  }
                >
                  {visibleBottomPanels.map((panelId) => {
                    if (panelId === 'gesture') {
                      return (
                        <GesturePadPanel
                          key="gesture"
                          open={ws.gestureOpen}
                          config={ws.gestureConfig}
                          width={ws.gestureWidth}
                          resizeHandleSide={resolveWidthResizeHandleSide(
                            bottomDockOrder,
                            'gesture',
                            effectiveLayerDockPosition,
                            ws.prefs.leftHanded,
                            timelineExpandedWidth,
                            bottomDockAlignment,
                            ws.visiblePanels,
                          )}
                          height={ws.gestureHeight}
                          isDockDragging={bottomDockDrag?.dragged === 'gesture'}
                          dockDropEdge={
                            bottomDockDrag?.target === 'gesture' ? bottomDockDrag.edge : null
                          }
                          onDockHeaderPointerDown={(e) => startBottomDockHeaderDrag('gesture', e)}
                          onResizeWidth={ws.setGestureWidth}
                          onCommitResizeWidth={(nextWidth) =>
                            ws.commitActiveProfileResize({ gestureDockWidth: nextWidth })
                          }
                          onResizeHeight={ws.setGestureHeight}
                          onCommitResizeHeight={(nextHeight) =>
                            ws.commitActiveProfileResize({ gestureDockHeight: nextHeight })
                          }
                          onUpdateConfig={ws.setGestureConfig}
                          onToggleOpen={() => ws.setGestureOpen((open) => !open)}
                          onTriggerAction={runGestureAction}
                        />
                      )
                    }
                    if (panelId === 'palette') {
                      return (
                        <PalettePanel
                          key="palette"
                          open={ws.paletteOpen}
                          {...sharedPaletteProps}
                        />
                      )
                    }
                    return timelinePanelElement
                  })}
                </section>
              ) : null}

              {effectiveLayerDockPosition !== 'bottom' && ws.visiblePanels.timeline
                ? timelinePanelElement
                : null}
            </>
          )
        ) : !(isVolumetric && mobilePx3dSubmode === '3d') ? (
          <MobileContextualDock
            containerRef={mobileBottomRegionRef}
            activeTab={mobileActiveTab}
            onChangeTab={handleChangeMobileActiveTab}
            zoom={ws.zoom}
            canvasRotation={ws.canvasRotation}
            previewOpen={mobilePreviewOpen}
            brushSize={ws.brushSize}
            brushOpacity={ws.brushOpacity}
            showOpacity={ws.prefs.showOpacity}
            sizeBookmarks={ws.prefs.sizeBookmarks}
            activeColor={ws.activeColor}
            previousColor={ws.previousColor}
            onChangeBrushSize={ws.setBrushSize}
            onChangeBrushOpacity={ws.setBrushOpacity}
            onOpenColorPicker={() => ws.setColorPickerOpen(true)}
            onApplyZoomPreset={(z) => applyAnchoredZoomPreset(z)}
            onFitView={fitView}
            onResetRotation={resetCanvasRotation}
            onTogglePreview={() => setMobilePreviewOpen((v) => !v)}
            contextRailProps={sharedContextRailProps}
            paletteProps={sharedPaletteProps}
            timelineProps={sharedTimelineProps}
          />
        ) : null) : null}

        <SecondaryToolsModalStack
          documentModel={documentModel}
          artworkStats={artworkStats}
          snapshot={snapshot}
          width={width}
          height={height}
          activeVolumetricFaceId={activeVolumetricFaceId}
          isVolumetric={isVolumetric}
          surfaceWidth={surfaceWidth}
          surfaceHeight={surfaceHeight}
          historyRef={historyRef}
          historyContext={activeHistoryContext}
          moveSessionRef={moveSessionRef}
          symmetryOpen={ws.symmetryOpen}
          setSymmetryOpen={ws.setSymmetryOpen}
          symmetryGroups={symmetryGroups}
          selectedGroupId={selectedGroupId}
          setSelectedGroupId={setSelectedGroupId}
          updateSymmetryGroup={updateSymmetryGroup}
          addSymmetryGroup={addSymmetryGroup}
          removeSymmetryGroup={removeSymmetryGroup}
          colorPickerOpen={ws.colorPickerOpen}
          setColorPickerOpen={ws.setColorPickerOpen}
          activeColor={ws.activeColor}
          previousColor={ws.previousColor}
          recentColors={ws.recentColors}
          activeAlpha={ws.activeAlpha}
          setActiveAlpha={ws.setActiveAlpha}
          galleryOpen={ws.galleryOpen}
          setGalleryOpen={ws.setGalleryOpen}
          galleryEntries={galleryEntries}
          trashEntries={trashEntries}
          galleryFolders={galleryFolders}
          activeGalleryFolderId={activeGalleryFolderId}
          setActiveGalleryFolderId={setActiveGalleryFolderId}
          exportModalOpen={ws.exportModalOpen}
          setExportModalOpen={ws.setExportModalOpen}
          openAdditionalTools={ws.openAdditionalTools}
          openAdditionalTool={ws.openAdditionalTool}
          closeAdditionalTool={ws.closeAdditionalTool}
          levelsChannel={ws.levelsChannel}
          setLevelsChannel={ws.setLevelsChannel}
          postProcessing={ws.postProcessing}
          setPostProcessing={ws.setPostProcessing}
          onPreviewEffects={setLiveEffectsOverride}
          animationSpeedMultiplier={ws.animationSpeedMultiplier}
          setAnimationSpeedMultiplier={ws.setAnimationSpeedMultiplier}
          resizeDialogOpen={ws.resizeDialogOpen}
          setResizeDialogOpen={ws.setResizeDialogOpen}
          guidesDialogOpen={ws.guidesDialogOpen}
          setGuidesDialogOpen={ws.setGuidesDialogOpen}
          snapToGuides={ws.snapToGuides}
          setSnapToGuides={ws.setSnapToGuides}
          customGrid={ws.customGrid}
          setCustomGrid={handleUpdateCustomGrid}
          isometricGrid={ws.isometricGrid}
          setIsometricGrid={handleUpdateIsometricGrid}
          gridConfig={ws.gridConfig}
          onUpdateGridConfig={handleUpdateGridConfig}
          showPixelGrid={ws.prefs.showPixelGrid}
          onTogglePixelGrid={(showPixelGrid) =>
            ws.setPrefs((curr) => patchWorkspaceProfileInPrefs(curr, ws.activeProfileId, { showPixelGrid }))
          }
          pixelSnap={ws.prefs.pixelSnap}
          onTogglePixelSnap={(pixelSnap) =>
            ws.setPrefs((curr) => patchWorkspaceProfileInPrefs(curr, ws.activeProfileId, { pixelSnap }))
          }
          freehandSnap={ws.prefs.freehandSnap ?? false}
          onToggleFreehandSnap={(freehandSnap) =>
            ws.setPrefs((curr) => patchWorkspaceProfileInPrefs(curr, ws.activeProfileId, { freehandSnap }))
          }
          gridThreshold={ws.prefs.gridThreshold}
          onChangeGridThreshold={(gridThreshold) =>
            ws.setPrefs((curr) => patchWorkspaceProfileInPrefs(curr, ws.activeProfileId, { gridThreshold }))
          }
          perspectiveGuides={ws.perspectiveGuides}
          setPerspectiveGuides={handleUpdatePerspectiveGuides}
          onEditPerspectiveGuides={() => {
            ws.setGuidesDialogOpen(false)
            handleUpdatePerspectiveGuides((prev) => ({ ...prev, enabled: true }))
            ws.setEditingPerspectiveGuides(true)
          }}
          presetsDialogOpen={ws.presetsDialogOpen}
          setPresetsDialogOpen={ws.setPresetsDialogOpen}
          projectPropsOpen={ws.projectPropsOpen}
          setProjectPropsOpen={ws.setProjectPropsOpen}
          uniqueColorCount={uniqueColorCount}
          syncedFileName={syncedFileName}
          onConvertColorMode={handleConvertColorMode}
          onSyncProjectFile={() => void handleSyncProjectFile()}
          onSaveProjectCopy={handleSaveProjectCopy}
          toolPresets={ws.toolPresets}
          setToolPresets={ws.setToolPresets}
          customBrushes={ws.customBrushes}
          setCustomBrushes={ws.setCustomBrushes}
          activeCustomBrushId={ws.activeCustomBrushId}
          setActiveCustomBrushId={ws.setActiveCustomBrushId}
          customObjects={ws.customObjects}
          setCustomObjects={ws.setCustomObjects}
          activeCustomObjectId={ws.activeCustomObjectId}
          setActiveCustomObjectId={ws.setActiveCustomObjectId}
          brushSize={ws.brushSize}
          setBrushSize={ws.setBrushSize}
          brushOpacity={ws.brushOpacity}
          setBrushOpacity={ws.setBrushOpacity}
          brushMode={ws.brushMode}
          setBrushMode={ws.setBrushMode}
          sprayMode={ws.sprayMode}
          setSprayMode={ws.setSprayMode}
          sprayIntensity={ws.sprayIntensity}
          setSprayIntensity={ws.setSprayIntensity}
          prefs={ws.prefs}
          setPrefs={ws.setPrefs}
          stabilizer={ws.stabilizer}
          setStabilizer={ws.setStabilizer}
          shapeMode={ws.shapeMode}
          setShapeMode={ws.setShapeMode}
          ditherPattern={ws.ditherPattern}
          setDitherPattern={ws.setDitherPattern}
          shadingMode={ws.shadingMode}
          setShadingMode={ws.setShadingMode}
          watercolorMode={ws.watercolorMode}
          setWatercolorMode={ws.setWatercolorMode}
          strokeAutoAa={ws.strokeAutoAa}
          setStrokeAutoAa={ws.setStrokeAutoAa}
          polygonSides={ws.polygonSides}
          setPolygonSides={ws.setPolygonSides}
          polygonCornerRadius={ws.polygonCornerRadius}
          setPolygonCornerRadius={ws.setPolygonCornerRadius}
          eyedropperSamplingMode={ws.eyedropperSamplingMode}
          setEyedropperSamplingMode={ws.setEyedropperSamplingMode}
          shapePerfectRatio={ws.shapePerfectRatio}
          setShapePerfectRatio={ws.setShapePerfectRatio}
          shapeCenterOrigin={ws.shapeCenterOrigin}
          setShapeCenterOrigin={ws.setShapeCenterOrigin}
          perfectAngle={ws.perfectAngle}
          setPerfectAngle={ws.setPerfectAngle}
          lineCurveMode={ws.lineCurveMode}
          setLineCurveMode={ws.setLineCurveMode}
          liquifyMode={ws.liquifyMode}
          setLiquifyMode={ws.setLiquifyMode}
          selectionType={ws.selectionType}
          setSelectionType={ws.setSelectionType}
          bucketOptions={ws.bucketOptions}
          setBucketOptions={ws.setBucketOptions}
          wandOptions={ws.wandOptions}
          setWandOptions={ws.setWandOptions}
          colorRangeOptions={ws.colorRangeOptions}
          setColorRangeOptions={ws.setColorRangeOptions}
          lightingToolOptions={ws.lightingToolOptions}
          setLightingToolOptions={ws.setLightingToolOptions}
          rotAngleDeg={ws.rotAngleDeg}
          setRotAngleDeg={ws.setRotAngleDeg}
          onApplyToolPreset={handleApplyToolPreset}
          tilesetOpen={ws.tilesetOpen}
          setTilesetOpen={ws.setTilesetOpen}
          tilesetTiles={tilesetTiles}
          activeTile={ws.activeTile}
          setActiveTile={ws.setActiveTile}
          selectedTileIds={ws.selectedTileIds}
          setSelectedTileIds={ws.setSelectedTileIds}
          tilePlacementMode={ws.tilePlacementMode}
          setTilePlacementMode={ws.setTilePlacementMode}
          tileToolMode={ws.tileToolMode}
          setTileToolMode={ws.setTileToolMode}
          autoNewTiles={ws.autoNewTiles}
          setAutoNewTiles={ws.setAutoNewTiles}
          handyJoystickOpen={ws.handyJoystickOpen}
          setHandyJoystickOpen={ws.setHandyJoystickOpen}
          onOpenJoystickConfigure={() => {
            setSettingsRequestedTab((prev) => ({ tab: 'input', nonce: (prev?.nonce ?? 0) + 1 }))
            ws.setSettingsOpen(true)
          }}
          tool={ws.tool}
          zoom={ws.zoom}
          renderedZoom={ws.renderedZoom}
          pan={ws.pan}
          canvasRotation={ws.canvasRotation}
          selection={ws.selection}
          setSelection={ws.setSelection}
          notify={ws.notify}
          selectColor={ws.selectColor}
          selectTool={ws.selectTool}
          commitDocument={commitDocument}
          findActiveCel={findActiveCel}
          applyCelOperation={applyCelOperation}
          handleUndo={handleUndo}
          handleRedo={handleRedo}
          fitView={fitView}
          computeFitZoom={computeFitZoom}
          applyImmediateZoomPan={applyImmediateZoomPan}
          handleOpenSavedProject={handleOpenSavedProject}
          handleRestoreArtworkBackup={handleRestoreArtworkBackup}
          artworkBackupSummaries={artworkBackupSummaries}
          handleDeleteGalleryProject={handleDeleteGalleryProject}
          handleDuplicateGalleryProject={handleDuplicateGalleryProject}
          handleRenameGalleryProject={handleRenameGalleryProject}
          handleRestoreTrashProject={handleRestoreTrashProject}
          handlePermanentDeleteTrashProject={handlePermanentDeleteTrashProject}
          handleEmptyTrashProjects={handleEmptyTrashProjects}
          handleCreateGalleryFolder={handleCreateGalleryFolder}
          handleRenameGalleryFolder={handleRenameGalleryFolder}
          handleDeleteGalleryFolder={handleDeleteGalleryFolder}
          handleMoveProjectToFolder={handleMoveProjectToFolder}
          handleMoveGalleryFolder={handleMoveGalleryFolder}
          createFreshDocument={createFreshDocument}
          handleOpenProjectFile={handleOpenProjectFile}
          handleDropImageAsArtwork={handleDropImageAsArtwork}
          handleUpdateTilemapConfig={handleUpdateTilemapConfig}
          handleExportScaledPng={handleExportScaledPng}
          handleExportSpriteSheet={handleExportSpriteSheet}
          handleExportGif={handleExportGif}
          {...(ws.threeDEnabled ? { handleExportGlb } : {})}
          handleExportProjectJson={handleExportProjectJson}
          handleExportProjectPackage={handleExportProjectPackage}
          handleExportGameReadyZip={handleExportGameReadyZip}
          handleExportPxtl={handleExportPxtl}
          handleExportTimelapseVideo={handleExportTimelapseVideo}
          timelapseStats={timelapseStats}
          handleClearAllTimelapse={handleClearAllTimelapse}
          handleClearProjectTimelapse={handleClearProjectTimelapse}
          handleImportPxtlBytes={handleImportPxtlBytes}
          handleImportProjectJson={handleImportProjectJson}
          handleExportPx={handleExportPx}
          handleExportAseprite={handleExportAseprite}
          handleExportPsd={handleExportPsd}
          handleExportActiveLayerPng={handleExportActiveLayerPng}
          handleImportPxBytes={handleImportPxBytes}
          handleImportSpriteSheet={handleImportSpriteSheet}
          driveConnectionState={driveConnectionState}
          driveConnectionReason={driveConnectionReason}
          driveNeedsAuth={driveNeedsAuth}
          driveUserEmail={driveUserEmail}
          driveSyncStatus={driveSyncStatus}
          driveSigningIn={driveSigningIn}
          syncMetaByProject={syncMetaByProject}
          cloudConflictProjectId={cloudSyncConflict?.projectId ?? null}
          onChangeStorageLocation={(next) =>
            ws.setPrefs((curr) => ({ ...curr, storageLocation: next }))
          }
          onSignInDrive={() => void handleSignInDrive()}
          onReconnectDrive={() => void handleReconnectDrive()}
          onSwitchDriveAccount={() => void handleReconnectDrive({ switchAccount: true })}
          onSignOutDrive={() => void handleSignOutDrive()}
          onSyncDriveNow={() => void handleSyncDriveNow()}
        />
      </div>

      <StatusBarAndPopovers
        width={surfaceWidth}
        height={surfaceHeight}
        initialPointer={ws.pointerRef.current}
        subscribePointer={ws.subscribePointer}
        zoom={ws.zoom}
        canvasRotation={ws.canvasRotation}
        tool={ws.tool}
        status={ws.status}
        activeLayerName={
          isVolumetric
            ? translate(uiLocale, `vol.face.${activeVolumetricFaceId}`)
            : resolveActiveLayerName(documentModel, snapshot.activeLayerId)
        }
        zoomMenuOpen={ws.zoomMenuOpen}
        storageQuotaError={storageQuotaError}
        hideFooter={isMobileWorkspace || isTilesetOrTilemapView}
        onToggleZoomMenu={() => ws.setZoomMenuOpen((v) => !v)}
        onCloseZoomMenu={() => ws.setZoomMenuOpen(false)}
        onApplyZoomPreset={(z) => applyAnchoredZoomPreset(z)}
        onFitView={fitView}
        onResetRotation={resetCanvasRotation}
        onSaveProjectCopy={handleSaveProjectCopy}
        onDismissQuotaError={() => setStorageQuotaError(null)}
        onOpenResizeCanvas={() => ws.setResizeDialogOpen(true)}
      />

      <WorkspaceModals
        referenceInputRef={ws.referenceInputRef}
        refLayerInputRef={ws.refLayerInputRef}
        recoveryCandidate={recoveryCandidate}
        syncConflict={syncConflict}
        cloudSyncConflict={cloudSyncConflict}
        pendingDriveMutation={pendingDriveMutation}
        unsavedChangesOpen={unsavedChangesOpen}
        unsavedProjectTitle={documentModel.meta.title}
        missingProjectId={missingProjectId}
        missingProjectContext={community.launchContext}
        driveConnectionState={driveConnectionState}
        driveNeedsAuth={driveNeedsAuth}
        driveSigningIn={driveSigningIn}
        driveUserEmail={driveUserEmail}
        onAddReferenceFiles={addReferenceFiles}
        onReferenceLayerFileChange={handleReferenceLayerFileChange}
        onRestoreRecovery={handleRestoreRecovery}
        onDiscardRecovery={handleDiscardRecovery}
        onResolveSyncConflict={(choice) => void handleResolveSyncConflict(choice)}
        onCancelSyncConflict={() => setSyncConflict(null)}
        onResolveCloudSyncConflict={(choice) => void handleResolveCloudSyncConflict(choice)}
        onCancelCloudSyncConflict={handleCancelCloudSyncConflict}
        onConfirmDriveMutation={() => void handleConfirmDriveMutation()}
        onCancelDriveMutation={handleCancelDriveMutation}
        onRecoverProjectFromDrive={handleRecoverProjectFromDrive}
        onRecoverProjectCrashSnapshot={handleRecoverProjectCrashSnapshot}
        onStartFreshFromMissingProject={handleStartFreshFromMissingProject}
        onRecoverProjectDashboard={handleRecoverProjectDashboard}
        onSaveAndLeave={() => {
          setUnsavedChangesOpen(false)
          flushAutoSaveProject()
          refreshStudioStorage()
          navigateTo('/dashboard')
        }}
        onDiscardAndLeave={() => {
          setUnsavedChangesOpen(false)
          saveActiveDraftSession(null)
          navigateTo('/dashboard')
        }}
        onCancelUnsavedLeave={() => setUnsavedChangesOpen(false)}
        pendingLinkCelConfirm={pendingLinkCelConfirm}
        onConfirmLinkCel={confirmLinkActiveCel}
        onCancelLinkCel={cancelLinkActiveCel}
      />

      {shortcutsReferenceOpen ? (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal
            open={shortcutsReferenceOpen}
            keyboardShortcuts={ws.prefs.keyboardShortcuts}
            onResetAll={() => {
              ws.setPrefs((curr) => ({ ...curr, keyboardShortcuts: {} }))
              ws.notify(translate(uiLocale, 'settings.extra.shortcutsResetToast'))
            }}
            onOpenSettingsKeyboard={() => {
              setShortcutsReferenceOpen(false)
              setSettingsRequestedTab((prev) => ({ tab: 'shortcuts', nonce: (prev?.nonce ?? 0) + 1 }))
              ws.setSettingsOpen(true)
            }}
            onOpenUserGuide={() => {
              setShortcutsReferenceOpen(false)
              setUserGuideTopic('shortcuts')
              setUserGuideOpen(true)
            }}
            onClose={() => setShortcutsReferenceOpen(false)}
          />
        </Suspense>
      ) : null}

      {userGuideOpen ? (
        <Suspense fallback={null}>
          <UserGuideModal
            open={userGuideOpen}
            initialTopic={userGuideTopic}
            threeDEnabled={ws.threeDEnabled}
            onOpenShortcutsReference={() => {
              setUserGuideOpen(false)
              setShortcutsReferenceOpen(true)
            }}
            onClose={() => setUserGuideOpen(false)}
          />
        </Suspense>
      ) : null}

      {ws.settingsOpen ? (
        <Suspense fallback={null}>
          <SettingsModal
            open={ws.settingsOpen}
            prefs={profilePrefs}
            activeProfileId={ws.activeProfileId}
            customIcons={ws.customIcons}
            customUiFont={ws.customUiFont}
            downloadedThemes={ws.downloadedThemes}
            hasPersistedClipboard={hasPersistedClipboard}
            storageBackend={storageBackend}
            timelapseStats={timelapseStats}
            driveConnectionState={driveConnectionState}
            driveConnectionReason={driveConnectionReason}
            driveNeedsAuth={driveNeedsAuth}
            driveUserEmail={driveUserEmail}
            driveSyncStatus={driveSyncStatus}
            driveSigningIn={driveSigningIn}
            modules={{
              gestureOpen: ws.visiblePanels.gesture,
              paletteOpen: ws.visiblePanels.palette,
              layersOpen: ws.visiblePanels.timeline,
            }}
            onUpdatePrefs={(patch) =>
              ws.setPrefs((curr) => patchWorkspaceProfileInPrefs(curr, ws.activeProfileId, patch))
            }
            onUpdateCustomIcons={ws.setCustomIcons}
            onUpdateCustomUiFont={ws.setCustomUiFont}
            onUpdateDownloadedThemes={ws.setDownloadedThemes}
            onToggleModule={(key, value) => {
              if (key === 'gestureOpen') ws.setPanelVisible('gesture', value)
              else if (key === 'paletteOpen') ws.setPanelVisible('palette', value)
              else if (key === 'layersOpen') ws.setPanelVisible('timeline', value)
            }}
            onSignInDrive={() => void handleSignInDrive()}
            onReconnectDrive={() => void handleReconnectDrive()}
            onSwitchDriveAccount={() => void handleReconnectDrive({ switchAccount: true })}
            onSignOutDrive={() => void handleSignOutDrive()}
            onSyncDriveNow={() => void handleSyncDriveNow()}
            onClearPersistedClipboard={clearSavedClipboard}
            onClearTimelapseStorage={handleClearAllTimelapse}
            onResetLayout={() => {
              ws.resetActiveProfileLayout()
              ws.setNoUiMode(false)
              ws.setResetTick((t) => t + 1)
              fitView()
              ws.notify(translate(uiLocale, 'msg.workspaceReset'))
            }}
            onCaptureStateChange={setShortcutCaptureActive}
            onNotify={ws.notify}
            onOpenShortcutsReference={() => {
              ws.setSettingsOpen(false)
              setShortcutsReferenceOpen(true)
            }}
            onOpenUserGuide={(topic) => {
              ws.setSettingsOpen(false)
              setUserGuideTopic(topic ?? DEFAULT_USER_GUIDE_TOPIC)
              setUserGuideOpen(true)
            }}
            requestedTab={settingsRequestedTab}
            customAssetsOpen={settingsCustomAssetsOpen}
            onToggleCustomAssets={() => setSettingsCustomAssetsOpen((prev) => !prev)}
            onClose={() => ws.setSettingsOpen(false)}
          />
        </Suspense>
      ) : null}
      <StudioContextMenu
        request={canvasContextMenu}
        onClose={() => setCanvasContextMenu(null)}
      />
      <OfflineIndicator />
    </div>
    </IconPackProvider>
    </LocaleProvider>
  )
}
