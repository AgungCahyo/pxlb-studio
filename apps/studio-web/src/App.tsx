import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { Project3DSettings } from '@pxlb/document'
import { customThemeStyle } from './editor/themeColors'
import { customUiFontStyle } from './editor/customFont'
import { normalizeProject3DSettings } from './editor/three/settings'
import { translate, resolveStudioLocale, type MessageId, type StudioLocale } from './editor/locale'
import { LocaleProvider } from './editor/localeContext'
import {
  countUniqueColorsInDocument,
  flattenVisibleLayerTree,
  flipWorkingBuffer,
  getAllLayerIdsBottomToTop,
  invertEditorSelection,
  pixelInsideDocument,
  resolveCommunityPalettePreset,
  type SelectionCombineMode,
  type SelectionShapeType,
  type ShadingMode,
  type ToolId,
} from './editor/model'
import { Icon, IconPackProvider } from './editor/icons'
import { extractDroppedImageFiles } from './editor/imageDrop'
import { SettingsModal, type SettingsTab } from './editor/components/SettingsModal'
import { KeyboardShortcutsModal } from './editor/components/KeyboardShortcutsModal'
import { TimelinePanel } from './editor/components/TimelinePanel'
import { CommunityBridge } from './editor/components/workspace/CommunityBridge'
import { SelectionOptionsBar } from './editor/components/SelectionOptionsBar'
import { QuickActionMenu } from './editor/components/QuickActionMenu'
import { GesturePadPanel, PalettePanel, PreviewWindow, ReferenceBoard } from './editor/components/FloatingPanels'
import {
  resolveEffectiveLayerDockPosition,
  resolveExpandedWidthTimeline,
} from './editor/config/workspaceDefaults'
import {
  DEFAULT_BOTTOM_DOCK_ORDER,
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  DEFAULT_TIMELINE_HEIGHT,
  DEFAULT_TIMELINE_WIDTH,
  normalizeBottomDockAlignment,
  normalizeBottomDockGap,
  normalizeBottomDockOrder,
  normalizeTimelineRowPlacement,
  reorderBottomDockPanels,
  resolveBottomDockGridColumns,
  resolveMobileDockOrders,
  resolveWidthResizeHandleSide,
  type BottomDockPanelId,
} from './editor/config/bottomDockLayout'
import {
  formatPointerCoordinateLabel,
  resolveActiveLayerName,
  useEditorCanvasRenderer,
  useEditorHistory,
} from './editor/state/useEditorHistory'
import { useToolAndWorkspaceState } from './editor/state/useToolAndWorkspaceState'
import { usePlaybackEngine } from './editor/hooks/usePlaybackEngine'
import { useStorageAndFileSync } from './editor/hooks/useStorageAndFileSync'
import { buildSurfaceTransform, useViewportZoomPan } from './editor/hooks/useViewportZoomPan'
import { useKeyboardShortcuts } from './editor/hooks/useKeyboardShortcuts'
import { useSymmetryController } from './editor/controllers/useSymmetryController'
import { useReferenceBoardController } from './editor/controllers/useReferenceBoardController'
import { useSelectionClipboard } from './editor/controllers/useSelectionClipboard'
import { usePaletteController } from './editor/controllers/usePaletteController'
import { useExportImportController } from './editor/controllers/useExportImportController'
import { useLayerController } from './editor/controllers/useLayerController'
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
import { TopHudBar } from './editor/components/workspace/TopHudBar'
import { LeftSliderRail } from './editor/components/workspace/LeftSliderRail'
import { CanvasViewportOverlays } from './editor/components/workspace/CanvasViewportOverlays'
import { ContextActionRail } from './editor/components/workspace/ContextActionRail'
import { StatusBarAndPopovers } from './editor/components/workspace/StatusBarAndPopovers'
import { WorkspaceModals } from './editor/components/workspace/WorkspaceModals'
import {
  computeActiveTilesetTiles,
  SecondaryToolsModalStack,
} from './editor/components/workspace/SecondaryToolsModalStack'
import { ThreeCanvasViewport } from './editor/components/workspace/ThreeCanvasViewport'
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
} from './editor/routing'
import { LegalPage } from './editor/components/pages/LegalPages'
import { StudioLandingPage } from './editor/components/pages/StudioLandingPage'
import { OnboardingModal } from './editor/components/pages/OnboardingModal'
import { StudioDashboardPage } from './editor/components/pages/StudioDashboardPage'
import { CreateProjectPage } from './editor/components/pages/CreateProjectPage'
import { createEditorDocument, type EditorSnapshot } from './editor/model'

const TOOL_MESSAGE_IDS: Record<ToolId, MessageId> = {
  move: 'tool.move',
  brush: 'tool.brush',
  eraser: 'tool.eraser',
  line: 'tool.line',
  rect: 'tool.shape',
  selection: 'tool.selection',
  fill: 'tool.fill',
  eyedropper: 'tool.eyedropper',
  liquify: 'tool.liquify',
  pan: 'tool.hand',
}

const SELECTION_TYPE_MESSAGE_IDS: Record<SelectionShapeType, MessageId> = {
  box: 'selectionBar.type.rect',
  ellipse: 'selectionBar.type.ellipse',
  lasso: 'selectionBar.type.lasso',
  polygon: 'selectionBar.type.polygon',
  wand: 'selectionBar.type.wand',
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
  const uiLocale = resolveStudioLocale(
    ws.prefs.uiLanguage,
    typeof navigator === 'undefined' ? [] : navigator.languages,
  )
  const community = useCommunityBridge()

  const [locationKey, setLocationKey] = useState(() =>
    typeof window === 'undefined' ? '/' : `${window.location.pathname}${window.location.search}`,
  )
  useEffect(() => {
    const syncRoute = () => {
      setLocationKey(`${window.location.pathname}${window.location.search}`)
    }
    window.addEventListener('popstate', syncRoute)
    window.addEventListener(ROUTE_EVENT, syncRoute)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener(ROUTE_EVENT, syncRoute)
    }
  }, [])

  const route = useMemo(() => {
    const pathname = typeof window === 'undefined' ? '/' : window.location.pathname
    return resolveStudioRoute(pathname)
  }, [locationKey])

  const requestedProjectId = useMemo(() => {
    const search = typeof window === 'undefined' ? '' : window.location.search
    return readEditorProjectId(search)
  }, [locationKey])

  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [unsavedChangesOpen, setUnsavedChangesOpen] = useState(false)
  const [missingProjectId, setMissingProjectId] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<'2d' | '3d' | 'split'>('2d')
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
    handleUndo,
    handleRedo,
  } = useEditorHistory({
    setStatus: ws.setStatus,
    notify: ws.notify,
    trackTimeActive: route === 'editor' && !ws.galleryOpen && !ws.newDocumentOpen,
    ...(initialSnapshot !== undefined ? { initialSnapshot } : {}),
  })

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
          options?.label ?? '3D Settings',
          baselineDoc !== null ? { baselineDocument: baselineDoc } : undefined,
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
  } = useSymmetryController({ width, height })

  const lastSyncedDocIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (lastSyncedDocIdRef.current === documentModel.id) return
    lastSyncedDocIdRef.current = documentModel.id
    const persistedX =
      documentModel.threeD?.latheAxisX ??
      (documentModel.symmetry.x ? (documentModel.symmetry.axes[0] ?? null) : null)
    if (persistedX !== null && Number.isFinite(persistedX)) {
      setSymmetryGroups((groups) =>
        groups.map((g, idx) => (idx === 0 ? { ...g, centerX: persistedX } : g)),
      )
    }
  }, [
    documentModel.id,
    documentModel.threeD?.latheAxisX,
    documentModel.symmetry.x,
    documentModel.symmetry.axes,
    setSymmetryGroups,
  ])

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
  const [settingsRequestedTab, setSettingsRequestedTab] = useState<{
    readonly tab: SettingsTab
    readonly nonce: number
  } | null>(null)

  useEffect(() => {
    ws.syncActiveTagWithDocument(documentModel)
  }, [documentModel, ws.syncActiveTagWithDocument])

  const {
    composite,
    threeDComposite,
    previewComposite,
    getCanvasRenderOptions,
    renderCompositeToCanvas,
  } = useEditorCanvasRenderer({
    documentModel,
    activeLayerId: snapshot.activeLayerId,
    width,
    height,
    canvasRef: ws.canvasRef,
    historyRef,
    renderedZoom: ws.renderedZoom,
    renderedZoomRef: ws.renderedZoomRef,
    prefs: ws.prefs,
    prefsRef: ws.prefsRef,
    customGrid: ws.customGrid,
    customGridRef: ws.customGridRef,
    isometricGrid: ws.isometricGrid,
    isometricGridRef: ws.isometricGridRef,
    perspectiveGuides: ws.perspectiveGuides,
    perspectiveGuidesRef: ws.perspectiveGuidesRef,
    postProcessing: ws.postProcessing,
    postProcessingRef: ws.postProcessingRef,
    previewPlaying,
    previewFrameIdx,
    editorActive: route === 'editor',
  })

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
    width,
    height,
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
  })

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
    composite,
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

  const {
    clipboard,
    hasPersistedClipboard,
    findActiveCel,
    pasteOsImageBlob,
    handleCopySelection,
    handleCutSelection,
    handleClearSelection,
    handlePasteSelection,
    handleSelectAllLayerContent,
    commitPolygonSelection,
    cancelPolygonSelection,
    clearSavedClipboard,
  } = useSelectionClipboard({
    historyRef,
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
    commitDocument,
    notify: ws.notify,
    setStorageQuotaError,
  })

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
    setTilesetOpen: ws.setTilesetOpen,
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
    handleExportPxtl,
    handleExportTimelapseVideo,
    handleImportPxtlBytes,
    handleImportProjectJson,
  } = useExportImportController({
    documentModel,
    composite,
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
    width,
    height,
    composite,
    viewportRef: ws.viewportRef,
    canvasRef: ws.canvasRef,
    zoomRef: ws.zoomRef,
    canvasRotationRef: ws.canvasRotationRef,
    symmetryGroupsRef,
    symmetryOpenRef: ws.symmetryOpenRef,
    historyRef,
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
    commitDocument,
    notify: ws.notify,
    setStatus: ws.setStatus,
  })

  useEffect(() => {
    if (
      (ws.tool !== 'line' || ws.lineCurveMode) &&
      ws.linePolylineSessionRef.current !== null
    ) {
      commitLinePolylineSession()
    }
  }, [ws.tool, ws.lineCurveMode, ws.linePolylineSessionRef, commitLinePolylineSession])

  const handleShapeDragChange = useCallback(
    (active: boolean) => {
      ws.setShapeDragActive(active)
      if (!active) ws.setShapeModifier('none')
    },
    [ws.setShapeDragActive, ws.setShapeModifier],
  )

  const handleCancelShapeDrag = useCallback(() => {
    ws.setShapeDragActive(false)
    ws.setShapeModifier('none')
  }, [ws.setShapeDragActive, ws.setShapeModifier])

  const {
    snapPointWithGuides,
    beginStroke,
    continueStroke,
    continueStrokeSamples,
    finishStroke,
    promoteLineStrokeToPolyline,
    performBucketFillAt,
  } = useStrokeEngine({
    historyRef,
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
    commitDocument,
    notify: ws.notify,
    setStatus: ws.setStatus,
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

  const { runGestureAction } = useKeyboardShortcuts({
    selection: ws.selection,
    clipboard,
    noUiMode: ws.noUiMode,
    keyboardShortcuts: ws.prefs.keyboardShortcuts,
    shortcutCaptureActive,
    spaceRef: ws.spaceRef,
    shiftKeyRef: ws.shiftKeyRef,
    toolRef: ws.toolRef,
    selectionTypeRef: ws.selectionTypeRef,
    polygonDraftRef: ws.polygonDraftRef,
    transformSessionRef: ws.transformSessionRef,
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
    commitTransformSession,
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
    setZoomMenuOpen: ws.setZoomMenuOpen,
    setBookmarkPopover: ws.setBookmarkPopover,
    setSizeBoardOpen: ws.setSizeBoardOpen,
    setSqueezeMenuOpen: ws.setSqueezeMenuOpen,
    setBrushSize: ws.setBrushSize,
  })

  const {
    moveSessionRef,
    symKnobDragRef,
    squeezeHoverActionRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  } = usePointerAndGestureController({
    documentModel,
    snapshot,
    width,
    height,
    composite,
    activeColor: ws.activeColor,
    previousColor: ws.previousColor,
    previousTool: ws.previousTool,
    squeezeMenuOpen: ws.squeezeMenuOpen,
    tilesetTiles,
    viewportRef: ws.viewportRef,
    canvasRef: ws.canvasRef,
    historyRef,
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
    setPointer: ws.setPointer,
    setBucketDragLine: ws.setBucketDragLine,
    setSqueezeMenuOpen: ws.setSqueezeMenuOpen,
    setNoUiMode: ws.setNoUiMode,
    setSymmetryGroups,
    setStatus: ws.setStatus,
    notify: ws.notify,
    selectColor: ws.selectColor,
    selectTool: ws.selectTool,
    handleUndo,
    handleRedo,
    stepEditorFrame,
    fitView,
    applySurfaceTransform,
    scheduleZoomPanSync,
    zoomAt,
    localPoint,
    canvasPoint,
    documentPoint,
    documentPosition,
    getCanvasRenderOptions,
    renderCompositeToCanvas,
    commitDocument,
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
    snapPointWithGuides,
    beginStroke,
    continueStroke,
    continueStrokeSamples,
    finishStroke,
    onCancelShapeDrag: handleCancelShapeDrag,
    performBucketFillAt,
  })

  const pointerLabel = formatPointerCoordinateLabel(
    ws.pointer,
    ws.pointer !== null && pixelInsideDocument(documentModel, ws.pointer),
  )
  const effectiveLayerDockPosition = resolveEffectiveLayerDockPosition(ws.prefs)
  const timelineExpandedWidth = resolveExpandedWidthTimeline(ws.prefs)
  const bottomDockOrder = normalizeBottomDockOrder(ws.prefs.bottomDockOrder)
  const bottomDockAlignment = normalizeBottomDockAlignment(ws.prefs.bottomDockAlignment)
  const bottomDockGap = normalizeBottomDockGap(ws.prefs.bottomDockGap)
  const timelineRowPlacement = normalizeTimelineRowPlacement(ws.prefs.timelineRowPlacement)
  const bottomDockGridColumns = resolveBottomDockGridColumns({
    order: bottomDockOrder,
    layerDockPosition: effectiveLayerDockPosition,
    expandedWidthTimeline: timelineExpandedWidth,
    alignment: bottomDockAlignment,
  })
  const mobileDockOrders = resolveMobileDockOrders(
    bottomDockOrder,
    timelineExpandedWidth,
    timelineRowPlacement,
  )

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
          ws.setPrefs((p) => ({
            ...p,
            timelineRowPlacement: currentRowTarget!,
          }))
          ws.notify(translate(loc, 'bottomDock.reorderedNotify'))
          return
        }

        if (currentTarget !== null && currentTarget !== panelId && currentEdge !== null) {
          const nextOrder = reorderBottomDockPanels(latestOrder, panelId, currentTarget, currentEdge)
          ws.setPrefs((p) => ({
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

  const timelinePanelElement = (
    <TimelinePanel
      key="timeline"
      open={ws.layersOpen}
      documentModel={documentModel}
      activeLayerId={snapshot.activeLayerId}
      activeTagId={ws.activeTagId}
      isPlaying={isPlaying}
      onionEnabled={ws.prefs.onionSkin.enabled}
      canPasteLayers={canPasteLayers}
      canPasteFrames={canPasteFrames}
      canPasteCels={canPasteCels}
      dockPosition={effectiveLayerDockPosition}
      layerOnly={ws.prefs.layerOnlyPanel}
      expandedWidth={timelineExpandedWidth}
      indicesStartAtZero={Boolean(ws.prefs.indicesStartAtZero)}
      {...(threeDSettings.layerRoles !== undefined ? { threeDRoles: threeDSettings.layerRoles } : {})}
      showThreeDRoles={activeView !== '2d'}
      dockHeight={ws.dockHeight}
      sideWidth={ws.sideDockWidth}
      centeredWidth={ws.timelineWidth}
      centeredWidthResizeSide={resolveWidthResizeHandleSide(
        bottomDockOrder,
        'timeline',
        effectiveLayerDockPosition,
        ws.prefs.leftHanded,
        timelineExpandedWidth,
        bottomDockAlignment,
      )}
      isDockDragging={bottomDockDrag?.dragged === 'timeline'}
      dockDropEdge={
        bottomDockDrag?.target === 'timeline' ? bottomDockDrag.edge : null
      }
      onDockHeaderPointerDown={(e) => startBottomDockHeaderDrag('timeline', e)}
      onResizeHeight={(nextHeight) => {
        ws.setDockHeightCustomized(true)
        ws.setDockHeight(nextHeight)
      }}
      onCommitResizeHeight={(nextHeight) => {
        ws.setPrefs((p) => ({
          ...p,
          timelineDockHeight: nextHeight,
          timelineDockHeightCustomized: true,
        }))
      }}
      onResizeCenteredWidth={ws.setTimelineWidth}
      onCommitResizeCenteredWidth={(nextWidth) => {
        ws.setPrefs((p) => ({
          ...p,
          timelineDockWidth: nextWidth,
        }))
      }}
      onResizeSideWidth={ws.setSideDockWidth}
      onToggleOpen={() => ws.setLayersOpen((open) => !open)}
      onSelectLayer={(layerId) => {
        const name =
          documentModel.layers[layerId]?.name ?? translate(uiLocale, 'msg.layerPrefix.layer')
        commitDocument(
          { ...historyRef.current.present, activeLayerId: layerId },
          translate(uiLocale, 'msg.selectLayer', { name }),
        )
        if (ws.prefs.layerFlashEnabled ?? true) {
          ws.notify(translate(uiLocale, 'msg.activeLayer', { name }))
        }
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
      onToggleCroppingMask={handleToggleCroppingMask}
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
      onDeleteBaseAttempt={() => ws.setStatus(translate(uiLocale, 'msg.baseLayerNoDelete'))}
      onDeleteLayers={deleteEditorLayers}
      onToggleAllVisibility={toggleAllVisibility}
      onToggleAllLocked={toggleAllLocked}
      onSelectFrame={selectEditorFrame}
      canAddLayer={canAddCelLayer(
        width,
        height,
        countCelBearingLayers(Object.values(documentModel.layers)),
        documentModel.frames.length,
      )}
      canAddFrame={canAddCelFrame(
        width,
        height,
        countCelBearingLayers(Object.values(documentModel.layers)),
        documentModel.frames.length,
      )}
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
        ws.setPrefs((p) => ({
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
          </div>
        </IconPackProvider>
      </LocaleProvider>
    )
  }

  return (
    <LocaleProvider locale={uiLocale}>
    <IconPackProvider mode={ws.prefs.iconPack ?? 'default'} customIcons={ws.customIcons}>
    <div
      className={`studio theme-${ws.prefs.theme} ${customFontApplied ? 'custom-ui-font' : ''} ${ws.prefs.leftHanded ? 'left-handed' : ''} ${ws.noUiMode ? 'no-ui' : ''}`}
      data-testid="studio-root"
      data-ui-font={customFontApplied ? ws.customUiFont!.name : 'default'}
      style={studioRootStyle}
    >
      <div
        className={`workspace view-${activeView} layers-dock-${effectiveLayerDockPosition} dock-align-${bottomDockAlignment} timeline-row-${timelineRowPlacement} ${ws.prefs.layerOnlyPanel ? 'layer-only-mode' : ''} ${timelineExpandedWidth ? 'timeline-expanded-width' : ''} ${ws.contextOpen ? '' : 'no-context'} ${ws.dockHeightCustomized ? 'dock-resized' : ''} ${ws.gestureHeight !== null ? 'gesture-height-custom' : ''} ${ws.paletteHeight !== null ? 'palette-height-custom' : ''} ${ws.layersOpen ? '' : 'layers-collapsed'} ${!ws.gestureOpen && !ws.paletteOpen ? 'side-docks-collapsed' : ''}`}
        style={
          {
            '--dock-height': `${ws.dockHeight}px`,
            '--layers-side-width': `${ws.sideDockWidth}px`,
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

        <TopHudBar
          title={documentModel.meta.title}
          toast={ws.toast}
          tool={ws.tool}
          shapeMode={ws.shapeMode}
          activeColor={ws.activeColor}
          previousColor={ws.previousColor}
          width={width}
          height={height}
          selection={ws.selection}
          galleryOpen={ws.galleryOpen}
          newDocumentOpen={ws.newDocumentOpen}
          exportModalOpen={ws.exportModalOpen}
          settingsOpen={ws.settingsOpen}
          moreToolsOpen={ws.moreToolsOpen}
          additionalToolsOpen={ws.additionalToolsOpen}
          colorPickerOpen={ws.colorPickerOpen}
          handyJoystickOpen={ws.handyJoystickOpen}
          keyboardShortcuts={ws.prefs.keyboardShortcuts}
          activeView={activeView}
          onViewChange={setActiveView}
          draft={ws.draft}
          onOpenGallery={handleRequestLeaveEditor}
          onToggleNewDocument={() => ws.setNewDocumentOpen((open) => !open)}
          onSaveProject={handleSaveProject}
          onOpenExportModal={() => ws.setExportModalOpen(true)}
          onToggleSettings={() => ws.setSettingsOpen((open) => !open)}
          onSelectTool={ws.selectTool}
          onToggleMoreTools={() => ws.setMoreToolsOpen((v) => !v)}
          onCloseMoreTools={() => ws.setMoreToolsOpen(false)}
          onStartDragSwatch={ws.setDraggedSwatch}
          onCancelSwatchDrag={() => ws.setDraggedSwatch(null)}
          onDropSwatch={(clientX, clientY) => {
            const dropPt = documentPoint({ clientX, clientY })
            if (pixelInsideDocument(documentModel, dropPt)) {
              performBucketFillAt(dropPt, dropPt, ws.activeColor)
              ws.selectColor(ws.activeColor)
            }
          }}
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
          <SettingsModal
            open={ws.settingsOpen}
            prefs={ws.prefs}
            customIcons={ws.customIcons}
            customUiFont={ws.customUiFont}
            colorMode={documentModel.colorMode}
            uniqueColorCount={uniqueColorCount}
            artworkTitle={documentModel.meta.title}
            artworkStats={artworkStats}
            hasPersistedClipboard={hasPersistedClipboard}
            storageBackend={storageBackend}
            syncedFileName={syncedFileName}
            timelapseStats={timelapseStats}
            driveConnectionState={driveConnectionState}
            driveConnectionReason={driveConnectionReason}
            driveNeedsAuth={driveNeedsAuth}
            driveUserEmail={driveUserEmail}
            driveSyncStatus={driveSyncStatus}
            driveSigningIn={driveSigningIn}
            modules={{
              gestureOpen: ws.gestureOpen,
              paletteOpen: ws.paletteOpen,
              layersOpen: ws.layersOpen,
              previewOpen: ws.previewOpen,
              symmetryOpen: ws.symmetryOpen,
              referenceOpen: ws.referenceOpen,
              contextOpen: ws.contextOpen,
              handyJoystickOpen: ws.handyJoystickOpen,
            }}
            onUpdatePrefs={(patch) => ws.setPrefs((curr) => ({ ...curr, ...patch }))}
            onUpdateCustomIcons={ws.setCustomIcons}
            onUpdateCustomUiFont={ws.setCustomUiFont}
            onToggleModule={(key, value) => {
              if (key === 'gestureOpen') ws.setGestureOpen(value)
              else if (key === 'paletteOpen') ws.setPaletteOpen(value)
              else if (key === 'layersOpen') ws.setLayersOpen(value)
              else if (key === 'previewOpen') ws.setPreviewOpen(value)
              else if (key === 'symmetryOpen') ws.setSymmetryOpen(value)
              else if (key === 'referenceOpen') ws.setReferenceOpen(value)
              else if (key === 'contextOpen') ws.setContextOpen(value)
              else if (key === 'handyJoystickOpen') ws.setHandyJoystickOpen(value)
            }}
            onFlipCanvas={(dir) =>
              applyCelOperation(
                translate(uiLocale, dir === 'horizontal' ? 'ctxRail.move.flipH' : 'ctxRail.move.flipV'),
                (w, doc) => flipWorkingBuffer(w, width, height, dir, doc.palette),
              )
            }
            onConvertColorMode={handleConvertColorMode}
            onSyncProjectFile={() => void handleSyncProjectFile()}
            onSaveProjectCopy={handleSaveProjectCopy}
            onSignInDrive={() => void handleSignInDrive()}
            onReconnectDrive={() => void handleReconnectDrive()}
            onSwitchDriveAccount={() => void handleReconnectDrive({ switchAccount: true })}
            onSignOutDrive={() => void handleSignOutDrive()}
            onSyncDriveNow={() => void handleSyncDriveNow()}
            onClearPersistedClipboard={clearSavedClipboard}
            onClearTimelapseStorage={handleClearAllTimelapse}
            onOpenResizeCanvas={() => ws.setResizeDialogOpen(true)}
            onOpenGuidesGrids={() => ws.setGuidesDialogOpen(true)}
            onOpenPostProcessing={() => {
              ws.openAdditionalTool('post-processing')
            }}
            onResetLayout={() => {
              ws.setGestureOpen(true)
              ws.setPaletteOpen(true)
              ws.setLayersOpen(true)
              ws.setPreviewOpen(true)
              ws.setContextOpen(true)
              ws.setDockHeight(DEFAULT_TIMELINE_HEIGHT)
              ws.setDockHeightCustomized(false)
              ws.setSideDockWidth(296)
              ws.setGestureWidth(DEFAULT_GESTURE_WIDTH)
              ws.setPaletteWidth(DEFAULT_PALETTE_WIDTH)
              ws.setTimelineWidth(DEFAULT_TIMELINE_WIDTH)
              ws.setGestureHeight(null)
              ws.setPaletteHeight(null)
              ws.setPrefs((p) => ({
                ...p,
                layerPanelPosition: 'bottom',
                layerOnlyPanel: false,
                expandedWidthTimeline: false,
                bottomDockOrder: [...DEFAULT_BOTTOM_DOCK_ORDER],
                bottomDockAlignment: 'between-rails',
                bottomDockGap: 6,
                timelineRowPlacement: 'bottom-row',
                gestureDockWidth: DEFAULT_GESTURE_WIDTH,
                paletteDockWidth: DEFAULT_PALETTE_WIDTH,
                timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
                gestureDockHeight: null,
                paletteDockHeight: null,
                timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
                timelineDockHeightCustomized: false,
              }))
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
            requestedTab={settingsRequestedTab}
            onClose={() => ws.setSettingsOpen(false)}
          />
          <CommunityBridge
            projectId={documentModel.id}
            title={documentModel.meta.title}
            width={width}
            height={height}
            pixels={composite}
            documentModel={documentModel}
            threeDSettings={threeDSettings}
            bridge={community}
          />
        </TopHudBar>

        <LeftSliderRail
          tool={ws.tool}
          toolRef={ws.toolRef}
          brushSize={ws.brushSize}
          brushOpacity={ws.brushOpacity}
          prefs={ws.prefs}
          history={history}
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
          className={`viewport ${ws.canvasDropActive ? 'drop-target-active' : ''}`}
          data-testid="viewport"
          ref={ws.viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => handlePointerUp(event, false)}
          onPointerCancel={(event) => handlePointerUp(event, true)}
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
            if (ws.draggedSwatch !== null || event.dataTransfer.types.includes('Files')) {
              event.preventDefault()
              if (event.dataTransfer.types.includes('Files')) {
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
            if (ws.draggedSwatch === null) return
            event.preventDefault()
            const dropPt = documentPoint(event)
            if (pixelInsideDocument(documentModel, dropPt)) {
              performBucketFillAt(dropPt, dropPt, ws.draggedSwatch)
              ws.selectColor(ws.draggedSwatch)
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
              className={`editor-canvas tool-${ws.tool}`}
              aria-label={translate(uiLocale, 'app.canvasAria')}
            />

            <CanvasViewportOverlays
              width={width}
              height={height}
              renderedZoom={ws.renderedZoom}
              tool={ws.tool}
              selectionType={ws.selectionType}
              selection={ws.selection}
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
              onStartSymKnobDrag={(id, kind, e) => {
                e.stopPropagation()
                symKnobDragRef.current = { id, kind }
                ws.viewportRef.current?.setPointerCapture(e.pointerId)
              }}
              onStartCurveHandleDrag={(handle, e) => {
                e.stopPropagation()
                ws.curveHandleDragRef.current = handle
                ws.viewportRef.current?.setPointerCapture(e.pointerId)
              }}
              onCommitLineCurveSession={commitLineCurveSession}
              onCancelLineCurveSession={cancelLineCurveSession}
              onUndoLinePolylinePoint={undoLinePolylineVertex}
              onCommitLinePolylineSession={commitLinePolylineSession}
              onCancelLinePolylineSession={cancelLinePolylineSession}
              onStartTransformDrag={(kind, e, tr) => {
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
            />
          </div>

          <PreviewWindow
            open={ws.previewOpen}
            composite={previewComposite}
            docWidth={width}
            docHeight={height}
            pan={ws.pan}
            zoom={ws.zoom}
            viewportWidth={viewportSize.width}
            viewportHeight={viewportSize.height}
            isPlaying={previewPlaying}
            resetTick={ws.resetTick}
            onClose={() => ws.setPreviewOpen(false)}
            onFocusPixel={focusPixel}
            onTogglePlay={() => setPreviewPlaying((p) => !p)}
          />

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
        </main>

        {activeView !== '2d' ? (
          <ThreeCanvasViewport
            documentModel={documentModel}
            composite={threeDComposite}
            width={width}
            height={height}
            title={documentModel.meta.title}
            activeView={activeView}
            threeDSettings={threeDSettings}
            symmetryAxisX={
              symmetryGroups.find(
                (g) => g.enabled && g.mode === 'mirror' && (Math.abs(g.angle % 180) < 15 || Math.abs(Math.abs(g.angle % 180) - 180) < 15),
              )?.centerX ?? null
            }
            onChangeThreeDSettings={handleUpdateThreeDSettings}
            onExportGlb={() => handleExportGlb(threeDSettings)}
          />
        ) : null}

        {ws.contextOpen ? (
          <ContextActionRail
            tool={ws.tool}
            shapeMode={ws.shapeMode}
            brushMode={ws.brushMode}
            ditherPattern={ws.ditherPattern}
            selectionType={ws.selectionType}
            selectionMode={ws.selectionMode}
            selection={ws.selection}
            bucketOptions={ws.bucketOptions}
            documentModel={documentModel}
            activeLayerId={snapshot.activeLayerId}
            width={width}
            height={height}
            prefs={ws.prefs}
            previewOpen={ws.previewOpen}
            polygonSides={ws.polygonSides}
            polygonCornerRadius={ws.polygonCornerRadius}
            shapePerfectRatio={ws.shapePerfectRatio}
            shapeCenterOrigin={ws.shapeCenterOrigin}
            strokeAutoAa={ws.strokeAutoAa}
            perfectAngle={ws.perfectAngle}
            lineCurveMode={ws.lineCurveMode}
            liquifyMode={ws.liquifyMode}
            sprayMode={ws.sprayMode}
            sprayIntensity={ws.sprayIntensity}
            watercolorMode={ws.watercolorMode}
            stabilizer={ws.stabilizer}
            rotAngleDeg={ws.rotAngleDeg}
            notify={ws.notify}
            onSetShapeMode={ws.setShapeMode}
            onSetPolygonSides={ws.setPolygonSides}
            onSetPolygonCornerRadius={ws.setPolygonCornerRadius}
            onToggleShapePerfectRatio={() => ws.setShapePerfectRatio((v) => !v)}
            onToggleShapeCenterOrigin={() => ws.setShapeCenterOrigin((v) => !v)}
            onToggleStrokeAutoAa={() => {
              const next = !ws.strokeAutoAa
              ws.setStrokeAutoAa(next)
              ws.notify(translate(uiLocale, next ? 'msg.liveAaOn' : 'msg.liveAaOff'))
            }}
            onTogglePerfectAngle={() => {
              ws.setPerfectAngle((v) => !v)
              ws.notify(
                translate(uiLocale, !ws.perfectAngle ? 'msg.perfectAngleOn' : 'msg.perfectAngleOff'),
              )
            }}
            onToggleLineCurveMode={() => {
              ws.setLineCurveMode((v) => !v)
              ws.notify(translate(uiLocale, !ws.lineCurveMode ? 'msg.bezierOn' : 'msg.straightLineMode'))
            }}
            onSetLiquifyMode={ws.setLiquifyMode}
            onSelectBrushMode={(modeId) => {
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
            }}
            onSetDitherPattern={ws.setDitherPattern}
            onSetSprayMode={ws.setSprayMode}
            onSetSprayIntensity={ws.setSprayIntensity}
            onToggleWatercolorMode={() => {
              const next = !ws.watercolorMode
              ws.setWatercolorMode(next)
              ws.notify(translate(uiLocale, next ? 'msg.watercolorOn' : 'msg.watercolorOff'))
            }}
            onSetStabilizer={ws.setStabilizer}
            onSetRotAngleDeg={ws.setRotAngleDeg}
            onUpdatePrefs={ws.setPrefs}
            onUpdateBucketOptions={ws.setBucketOptions}
            onSetSelectionType={ws.setSelectionType}
            onSetSelectionMode={ws.setSelectionMode}
            onUpdateSelection={ws.setSelection}
            onApplyCelOperation={applyCelOperation}
            onSelectAllLayerContent={handleSelectAllLayerContent}
            onCopySelection={handleCopySelection}
            onClearSelection={handleClearSelection}
            onFitView={fitView}
            onTogglePreview={() => ws.setPreviewOpen((open) => !open)}
            onExport={() => void handleExport()}
          />
        ) : null}

        {ws.tool === 'selection' ? (
          <SelectionOptionsBar
            selectionType={ws.selectionType}
            selectionMode={ws.selectionMode}
            wandOptions={ws.wandOptions}
            marchingAntsOpacity={ws.marchingAntsOpacity}
            polygonPointCount={ws.polygonDraft.length}
            hasSelection={ws.selection !== null}
            transformActive={ws.transformSession !== null}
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
            onChangeAntsOpacity={ws.setMarchingAntsOpacity}
            onCommitPolygon={() => commitPolygonSelection()}
            onCancelPolygon={cancelPolygonSelection}
            onEnterTransform={enterTransformMode}
            onSelectAll={handleSelectAllLayerContent}
            onInvert={() => {
              ws.setSelection((curr) => invertEditorSelection(curr, width, height))
              ws.notify(translate(uiLocale, 'ctxRail.extra.selInvertedNotify'))
            }}
            onDeselect={() => {
              ws.setSelection(null)
              ws.notify(translate(uiLocale, 'msg.selectionCleared'))
            }}
          />
        ) : null}

        <section
          ref={bottomDockRef}
          className={`bottom-dock ${bottomDockDrag ? 'is-reordering' : ''}`}
          aria-label={translate(uiLocale, 'app.dockAria')}
          data-dock-order={bottomDockOrder.join(',')}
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
          {bottomDockOrder.map((panelId) => {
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
                  )}
                  height={ws.gestureHeight}
                  isDockDragging={bottomDockDrag?.dragged === 'gesture'}
                  dockDropEdge={
                    bottomDockDrag?.target === 'gesture' ? bottomDockDrag.edge : null
                  }
                  onDockHeaderPointerDown={(e) => startBottomDockHeaderDrag('gesture', e)}
                  onResizeWidth={ws.setGestureWidth}
                  onCommitResizeWidth={(nextWidth) =>
                    ws.setPrefs((p) => ({ ...p, gestureDockWidth: nextWidth }))
                  }
                  onResizeHeight={ws.setGestureHeight}
                  onCommitResizeHeight={(nextHeight) =>
                    ws.setPrefs((p) => ({ ...p, gestureDockHeight: nextHeight }))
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
                  colors={documentModel.palette.colors}
                  activeColor={ws.activeColor}
                  shadingMode={ws.shadingMode}
                  paletteLocked={ws.paletteLocked}
                  arrangement={documentModel.palette.arrangement}
                  gridColumns={documentModel.palette.columns}
                  layoutSlots={documentModel.palette.layoutSlots}
                  width={ws.paletteWidth}
                  resizeHandleSide={resolveWidthResizeHandleSide(
                    bottomDockOrder,
                    'palette',
                    effectiveLayerDockPosition,
                    ws.prefs.leftHanded,
                    timelineExpandedWidth,
                    bottomDockAlignment,
                  )}
                  height={ws.paletteHeight}
                  isDockDragging={bottomDockDrag?.dragged === 'palette'}
                  dockDropEdge={
                    bottomDockDrag?.target === 'palette' ? bottomDockDrag.edge : null
                  }
                  onDockHeaderPointerDown={(e) => startBottomDockHeaderDrag('palette', e)}
                  onResizeWidth={ws.setPaletteWidth}
                  onCommitResizeWidth={(nextWidth) =>
                    ws.setPrefs((p) => ({ ...p, paletteDockWidth: nextWidth }))
                  }
                  onResizeHeight={ws.setPaletteHeight}
                  onCommitResizeHeight={(nextHeight) =>
                    ws.setPrefs((p) => ({ ...p, paletteDockHeight: nextHeight }))
                  }
                  onChangeShadingMode={(mode) => {
                    ws.setShadingMode(mode)
                    ws.notify(
                      translate(uiLocale, 'msg.shadingMode', {
                        mode: translate(uiLocale, SHADING_MODE_MESSAGE_IDS[mode]),
                      }),
                    )
                  }}
                  onToggleOpen={() => ws.setPaletteOpen((open) => !open)}
                  onSelectColor={(color) => {
                    ws.selectColor(color)
                    ws.setStatus(
                      translate(uiLocale, 'msg.selectedPaletteColor', { hex: color.toUpperCase() }),
                    )
                  }}
                  onAddActiveColor={handleAddActiveToPalette}
                  onRemoveColor={handleRemovePaletteColor}
                  onLoadPreset={handleLoadPalettePreset}
                  onSortPalette={handleSortPalette}
                  onAppendColors={handleAppendPaletteColors}
                  onExportHex={handleExportHexPalette}
                  onExportPalette={(format) => void handleExportPalette(format)}
                  onImportPaletteFile={handleImportPaletteFile}
                  onBatchRemoveColors={handleBatchRemoveColors}
                  onDragSwatchStart={ws.setDraggedSwatch}
                  onTogglePaletteLock={() => {
                    ws.setPaletteLocked((v) => !v)
                    ws.notify(
                      translate(
                        uiLocale,
                        !ws.paletteLocked ? 'msg.paletteLocked' : 'msg.paletteUnlocked',
                      ),
                    )
                  }}
                  onReduceColors={handleReducePaletteColors}
                  onRemoveUnusedColors={handleRemoveUnusedPaletteColors}
                  onClearPalette={handleClearPalette}
                  onApplyPlacement={handleApplyPalettePlacement}
                />
              )
            }
            return effectiveLayerDockPosition === 'bottom' ? timelinePanelElement : null
          })}
        </section>

        {effectiveLayerDockPosition !== 'bottom' ? timelinePanelElement : null}

        <button
          type="button"
          className={`corner-toggle left bevel-panel ${ws.symmetryOpen ? 'active' : ''}`}
          data-testid="toggle-symmetry"
          aria-label={translate(uiLocale, 'app.toggleSymmetryAria')}
          aria-pressed={ws.symmetryOpen}
          title={translate(uiLocale, 'app.toggleSymmetryTitle')}
          onClick={() => ws.setSymmetryOpen((open) => !open)}
        >
          <Icon name="mirror" />
        </button>

        <button
          type="button"
          className={`corner-toggle right-upper bevel-panel ${ws.previewOpen ? 'active' : ''}`}
          aria-label={translate(uiLocale, 'app.openPreviewAria')}
          title={translate(uiLocale, 'app.togglePreviewTitle')}
          onPointerDown={() => {
            const savedZoom = ws.zoomRef.current
            const savedPan = { ...ws.panStateRef.current }
            const timer = window.setTimeout(() => {
              if (ws.tempZoomRestoreRef.current !== null) {
                ws.tempZoomRestoreRef.current.held = true
                applyImmediateZoomPan(1, { x: 0, y: 0 })
              }
            }, 220)
            ws.tempZoomRestoreRef.current = { zoom: savedZoom, pan: savedPan, timer, held: false }
          }}
          onPointerUp={() => {
            const state = ws.tempZoomRestoreRef.current
            if (state === null) return
            if (state.timer !== null) window.clearTimeout(state.timer)
            if (state.held) {
              applyImmediateZoomPan(state.zoom, state.pan)
            }
          }}
          onPointerCancel={() => {
            const state = ws.tempZoomRestoreRef.current
            if (state === null) return
            if (state.timer !== null) window.clearTimeout(state.timer)
            if (state.held) {
              applyImmediateZoomPan(state.zoom, state.pan)
            }
            ws.tempZoomRestoreRef.current = null
          }}
          onClick={() => {
            const state = ws.tempZoomRestoreRef.current
            ws.tempZoomRestoreRef.current = null
            if (state?.held) return
            ws.setPreviewOpen((open) => !open)
          }}
        >
          <Icon name="preview" />
        </button>

        <button
          type="button"
          className={`corner-toggle right bevel-panel ${ws.referenceOpen ? 'active' : ''}`}
          data-testid="toggle-reference"
          aria-label={translate(uiLocale, 'app.openRefAria')}
          aria-pressed={ws.referenceOpen}
          title={translate(uiLocale, 'app.toggleRefTitle')}
          onClick={() => ws.setReferenceOpen((open) => !open)}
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

        <SecondaryToolsModalStack
          documentModel={documentModel}
          snapshot={snapshot}
          width={width}
          height={height}
          historyRef={historyRef}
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
          animationSpeedMultiplier={ws.animationSpeedMultiplier}
          setAnimationSpeedMultiplier={ws.setAnimationSpeedMultiplier}
          resizeDialogOpen={ws.resizeDialogOpen}
          setResizeDialogOpen={ws.setResizeDialogOpen}
          guidesDialogOpen={ws.guidesDialogOpen}
          setGuidesDialogOpen={ws.setGuidesDialogOpen}
          snapToGuides={ws.snapToGuides}
          setSnapToGuides={ws.setSnapToGuides}
          customGrid={ws.customGrid}
          setCustomGrid={ws.setCustomGrid}
          isometricGrid={ws.isometricGrid}
          setIsometricGrid={ws.setIsometricGrid}
          perspectiveGuides={ws.perspectiveGuides}
          setPerspectiveGuides={ws.setPerspectiveGuides}
          presetsDialogOpen={ws.presetsDialogOpen}
          setPresetsDialogOpen={ws.setPresetsDialogOpen}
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
            setSettingsRequestedTab((prev) => ({ tab: 'features', nonce: (prev?.nonce ?? 0) + 1 }))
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
          handleExportGlb={handleExportGlb}
          handleExportProjectJson={handleExportProjectJson}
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
        width={width}
        height={height}
        pointerLabel={pointerLabel}
        zoom={ws.zoom}
        canvasRotation={ws.canvasRotation}
        tool={ws.tool}
        status={ws.status}
        activeLayerName={resolveActiveLayerName(documentModel, snapshot.activeLayerId)}
        zoomMenuOpen={ws.zoomMenuOpen}
        storageQuotaError={storageQuotaError}
        onToggleZoomMenu={() => ws.setZoomMenuOpen((v) => !v)}
        onCloseZoomMenu={() => ws.setZoomMenuOpen(false)}
        onApplyZoomPreset={(z, p) => applyImmediateZoomPan(z, p)}
        onFitView={fitView}
        onResetRotation={resetCanvasRotation}
        onSaveProjectCopy={handleSaveProjectCopy}
        onDismissQuotaError={() => setStorageQuotaError(null)}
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
      />

      <KeyboardShortcutsModal
        open={shortcutsReferenceOpen}
        keyboardShortcuts={ws.prefs.keyboardShortcuts}
        onResetAll={() => {
          ws.setPrefs((curr) => ({ ...curr, keyboardShortcuts: {} }))
          ws.notify(translate(uiLocale, 'settings.extra.shortcutsResetToast'))
        }}
        onOpenSettingsKeyboard={() => {
          setShortcutsReferenceOpen(false)
          setSettingsRequestedTab((prev) => ({ tab: 'keyboard', nonce: (prev?.nonce ?? 0) + 1 }))
          ws.setSettingsOpen(true)
        }}
        onClose={() => setShortcutsReferenceOpen(false)}
      />
    </div>
    </IconPackProvider>
    </LocaleProvider>
  )
}
