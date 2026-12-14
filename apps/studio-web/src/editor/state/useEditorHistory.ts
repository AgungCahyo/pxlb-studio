import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react'
import type { ArtworkStats, DocumentEffect, GridConfig, Id, ProjectDocument } from '@pxlb/document'
import { computeVisibleDocumentBounds, type GridBounds } from '../grid/gridGeometry'
import {
  canRedo,
  canUndo,
  commitHistory,
  createHistory,
  peekRedoStep,
  peekUndoStep,
  redoHistory,
  undoHistory,
  type EditorHistory,
  type HistoryEditContext,
} from '../history'
import {
  compositeDocument,
  compositeWithOnionSkin,
  createEditorDocument,
  type EditorSelection,
  type EditorSnapshot,
  type Point,
} from '../model'
import {
  drawEditorCanvas,
  type CustomGridOptions,
  type DrawCanvasOptions,
  type IsometricGridOptions,
  type PerspectiveGuideOptions,
} from '../render'
import type { PostProcessEffect } from '../pixquareTools'
import { applyDocumentEffectStack, hasActiveDocumentEffects } from '../effects/applyEffectStack'
import { noteClassicCanvasEdit } from '../volumetric/faceCanvasBridge'
import type { WorkspacePreferences } from '../components/SettingsModal'
import {
  addElapsedStatsSeconds,
  incrementRedoStats,
  incrementStrokeStats,
  incrementUndoStats,
  normalizeArtworkStats,
  withDocumentStats,
} from '../stats'
import { buildDrawCanvasOptions } from '../utils/pixelOps'
import { getCachedBoundingClientRect, invalidateElementRect } from '../utils/layoutRectCache'
import { translateActive } from '../locale'
import { useImmediateRefState, useSyncedState } from './useSyncedState'

export function resolveNextHistorySnapshot(
  current: EditorSnapshot,
  next: EditorSnapshot | ProjectDocument,
): EditorSnapshot {
  return 'document' in next
    ? next
    : { document: next, activeLayerId: current.activeLayerId }
}

export function formatPointerCoordinateLabel(
  pointer: Point | null,
  insideDocument: boolean,
): string {
  return pointer !== null && insideDocument ? `${pointer.x}, ${pointer.y}` : '—, —'
}

export function resolveActiveLayerName(doc: ProjectDocument, layerId: Id): string {
  return doc.layers[layerId]?.name ?? 'none'
}

export interface CommitDocumentOptions {
  readonly countAsStroke?: boolean
  readonly baselineDocument?: ProjectDocument
  readonly context?: HistoryEditContext
  readonly beforeSelection?: EditorSelection | null
  readonly afterSelection?: EditorSelection | null
}

export interface UseEditorHistoryOptions {
  readonly setStatus: (message: string) => void
  readonly notify: (message: string) => void
  readonly activeContext?: HistoryEditContext
  readonly trackTimeActive?: boolean
  readonly initialSnapshot?: EditorSnapshot
  readonly onRestoreSelection?: (selection: EditorSelection | null) => void
}

export function useEditorHistory({
  setStatus,
  notify,
  activeContext = '2d',
  trackTimeActive = true,
  initialSnapshot,
  onRestoreSelection,
}: UseEditorHistoryOptions) {
  const activeContextRef = useRef<HistoryEditContext>(activeContext)
  activeContextRef.current = activeContext
  const onRestoreSelectionRef = useRef(onRestoreSelection)
  onRestoreSelectionRef.current = onRestoreSelection
  const [history, setRawHistory, historyRef] = useSyncedState<EditorHistory>(() =>
    createHistory(initialSnapshot ?? createEditorDocument(32, 32, 'Untitled')),
  )
  const [artworkStats, setArtworkStats, artworkStatsRef] = useImmediateRefState<ArtworkStats>(
    () => normalizeArtworkStats(historyRef.current.present.document.stats),
  )
  const [commitRevision, setCommitRevision] = useState(0)

  const setHistory = useCallback<Dispatch<SetStateAction<EditorHistory>>>(
    (action) => {
      if (
        typeof action !== 'function' &&
        action.past.length === 0 &&
        action.future.length === 0 &&
        action.lastLabel === 'Document opened'
      ) {
        setArtworkStats(normalizeArtworkStats(action.present.document.stats))
      }
      setRawHistory(action)
    },
    [setArtworkStats, setRawHistory],
  )

  useEffect(() => {
    if (!trackTimeActive) return
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      setArtworkStats((curr) => addElapsedStatsSeconds(curr, 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [trackTimeActive, setArtworkStats])

  const snapshot = history.present
  const documentModel = snapshot.document
  const { width, height } = documentModel.canvas
  const activeLayer = documentModel.layers[snapshot.activeLayerId]

  const commitDocument = useCallback(
    (
      next: EditorSnapshot | ProjectDocument,
      label: string,
      options?: CommitDocumentOptions,
    ) => {
      if (options?.countAsStroke === true) {
        setArtworkStats((curr) => incrementStrokeStats(curr))
      }
      const targetContext = options?.context ?? activeContextRef.current
      const latestStats = artworkStatsRef.current
      setRawHistory((current) => {
        const resolved = resolveNextHistorySnapshot(current.present, next)
        const noted =
          targetContext === '2d'
            ? {
                ...resolved,
                document: noteClassicCanvasEdit(current.present.document, resolved.document),
              }
            : resolved
        const docWithStats = withDocumentStats(noted.document, latestStats)
        const selectionSync =
          options?.beforeSelection !== undefined || options?.afterSelection !== undefined
            ? {
                ...(options.beforeSelection !== undefined
                  ? { beforeSelection: options.beforeSelection }
                  : {}),
                ...(options.afterSelection !== undefined
                  ? { afterSelection: options.afterSelection }
                  : {}),
              }
            : undefined
        if (options?.baselineDocument !== undefined) {
          const base = options.baselineDocument
          if (base.threeD === noted.document.threeD && base === current.present.document) {
            return current
          }
          const baseHistory = {
            ...current,
            present: {
              ...current.present,
              document: withDocumentStats(base, latestStats),
            },
          }
          return commitHistory(
            baseHistory,
            { ...noted, document: docWithStats },
            label,
            targetContext,
            selectionSync,
          )
        }
        return commitHistory(
          current,
          { ...noted, document: docWithStats },
          label,
          targetContext,
          selectionSync,
        )
      })
      setCommitRevision((r) => r + 1)
      setStatus(label)
    },
    [artworkStatsRef, setArtworkStats, setRawHistory, setStatus],
  )

  const handleUndo = useCallback(() => {
    const context = activeContextRef.current
    if (!canUndo(historyRef.current, context)) {
      notify(translateActive('msg.undo'))
      return
    }
    const step = peekUndoStep(historyRef.current, context)
    setArtworkStats((curr) => incrementUndoStats(curr))
    const latestStats = artworkStatsRef.current
    setRawHistory((current) => {
      const undone = undoHistory(current, context)
      if (undone === current) return current
      return {
        ...undone,
        present: {
          ...undone.present,
          document: withDocumentStats(undone.present.document, latestStats),
        },
      }
    })
    if (
      step !== null &&
      (step.beforeSelection !== undefined || step.afterSelection !== undefined)
    ) {
      onRestoreSelectionRef.current?.(step.beforeSelection ?? null)
    }
    notify(translateActive('msg.undo'))
  }, [artworkStatsRef, historyRef, notify, setArtworkStats, setRawHistory])

  const handleRedo = useCallback(() => {
    const context = activeContextRef.current
    if (!canRedo(historyRef.current, context)) {
      notify(translateActive('msg.redo'))
      return
    }
    const step = peekRedoStep(historyRef.current, context)
    setArtworkStats((curr) => incrementRedoStats(curr))
    const latestStats = artworkStatsRef.current
    setRawHistory((current) => {
      const redone = redoHistory(current, context)
      if (redone === current) return current
      return {
        ...redone,
        present: {
          ...redone.present,
          document: withDocumentStats(redone.present.document, latestStats),
        },
      }
    })
    if (
      step !== null &&
      (step.beforeSelection !== undefined || step.afterSelection !== undefined)
    ) {
      onRestoreSelectionRef.current?.(step.afterSelection ?? null)
    }
    notify(translateActive('msg.redo'))
  }, [artworkStatsRef, historyRef, notify, setArtworkStats, setRawHistory])

  const getDocumentWithStats = useCallback(
    (): ProjectDocument =>
      withDocumentStats(historyRef.current.present.document, artworkStatsRef.current),
    [artworkStatsRef, historyRef],
  )

  return {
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
    getDocumentWithStats,
    commitDocument,
    handleUndo,
    handleRedo,
  }
}

export interface UseEditorCanvasRendererOptions {
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly width: number
  readonly height: number
  readonly canvasRef: RefObject<HTMLCanvasElement | null>
  readonly viewportRef?: RefObject<HTMLDivElement | null>
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly renderedZoom: number
  readonly renderedZoomRef: MutableRefObject<number>
  readonly pan?: Point
  readonly canvasRotation?: number
  readonly canvasRotationRef?: MutableRefObject<number>
  readonly prefs: WorkspacePreferences
  readonly prefsRef: MutableRefObject<WorkspacePreferences>
  readonly gridConfig?: GridConfig
  readonly gridConfigRef?: MutableRefObject<GridConfig>
  readonly customGrid: CustomGridOptions
  readonly customGridRef: MutableRefObject<CustomGridOptions>
  readonly isometricGrid: IsometricGridOptions
  readonly isometricGridRef: MutableRefObject<IsometricGridOptions>
  readonly perspectiveGuides: PerspectiveGuideOptions
  readonly perspectiveGuidesRef: MutableRefObject<PerspectiveGuideOptions>
  readonly postProcessing: readonly PostProcessEffect[]
  readonly postProcessingRef: MutableRefObject<PostProcessEffect[]>
  readonly selectionMask?: Uint8Array | null
  readonly selectionMaskRef?: MutableRefObject<Uint8Array | null>
  readonly liveEffectsOverride?: readonly DocumentEffect[] | null
  readonly liveEffectsOverrideRef?: MutableRefObject<readonly DocumentEffect[] | null>
  readonly livePreviewPixelsRef?: MutableRefObject<(() => Uint8ClampedArray | null) | null>
  readonly previewPlaying: boolean
  readonly previewFrameIdx: number
  readonly editorActive?: boolean
}

export function useEditorCanvasRenderer({
  documentModel,
  activeLayerId,
  width,
  height,
  canvasRef,
  viewportRef,
  historyRef,
  renderedZoom,
  renderedZoomRef,
  pan,
  canvasRotation = 0,
  canvasRotationRef,
  prefs,
  prefsRef,
  gridConfig,
  gridConfigRef,
  customGrid,
  customGridRef,
  isometricGrid,
  isometricGridRef,
  perspectiveGuides,
  perspectiveGuidesRef,
  postProcessing,
  postProcessingRef,
  selectionMask = null,
  selectionMaskRef,
  liveEffectsOverride = null,
  liveEffectsOverrideRef,
  livePreviewPixelsRef,
  previewPlaying,
  previewFrameIdx,
  editorActive = true,
}: UseEditorCanvasRendererOptions) {
  const effectiveDocument = useMemo(
    () =>
      liveEffectsOverride !== null
        ? { ...documentModel, effects: liveEffectsOverride }
        : documentModel,
    [documentModel, liveEffectsOverride],
  )
  const renderQuality: 'draft' | 'full' = liveEffectsOverride !== null ? 'draft' : 'full'

  const composite = useMemo(() => {
    const base = compositeWithOnionSkin(effectiveDocument, prefs.onionSkin)
    return hasActiveDocumentEffects(effectiveDocument, postProcessing)
      ? applyDocumentEffectStack(base, width, height, effectiveDocument, postProcessing, {
          selectionMask,
          quality: renderQuality,
        })
      : base
  }, [effectiveDocument, prefs.onionSkin, postProcessing, width, height, selectionMask, renderQuality])

  const threeDComposite = useMemo(() => {
    if (!prefs.onionSkin.enabled) return composite
    const clean = compositeDocument(effectiveDocument, effectiveDocument.activeFrameId)
    return hasActiveDocumentEffects(effectiveDocument, postProcessing)
      ? applyDocumentEffectStack(clean, width, height, effectiveDocument, postProcessing, {
          selectionMask,
          quality: renderQuality,
        })
      : clean
  }, [
    composite,
    effectiveDocument,
    prefs.onionSkin.enabled,
    postProcessing,
    width,
    height,
    selectionMask,
    renderQuality,
  ])

  const previewComposite = useMemo(() => {
    if (!previewPlaying || effectiveDocument.frames.length <= 1) return composite
    const frame = effectiveDocument.frames[previewFrameIdx % effectiveDocument.frames.length]
    const raw = frame !== undefined ? compositeDocument(effectiveDocument, frame.id) : composite
    return hasActiveDocumentEffects(effectiveDocument, postProcessing)
      ? applyDocumentEffectStack(raw, width, height, effectiveDocument, postProcessing, {
          selectionMask,
          quality: renderQuality,
        })
      : raw
  }, [
    composite,
    effectiveDocument,
    previewPlaying,
    previewFrameIdx,
    postProcessing,
    width,
    height,
    selectionMask,
    renderQuality,
  ])

  const computeCurrentVisibleBounds = useCallback(
    (zoomForBounds: number, rotDeg: number): GridBounds | null => {
      const vRect = getCachedBoundingClientRect(viewportRef?.current)
      const cRect = getCachedBoundingClientRect(canvasRef.current)
      if (!vRect || !cRect) return null
      return computeVisibleDocumentBounds({
        viewportWidth: vRect.width,
        viewportHeight: vRect.height,
        viewportLeft: vRect.left,
        viewportTop: vRect.top,
        canvasLeft: cRect.left,
        canvasTop: cRect.top,
        canvasWidth: cRect.width,
        canvasHeight: cRect.height,
        docWidth: width,
        docHeight: height,
        zoom: zoomForBounds,
        rotationDeg: rotDeg,
      })
    },
    [canvasRef, height, viewportRef, width],
  )

  const getCanvasRenderOptions = useCallback((): DrawCanvasOptions => {
    const doc = historyRef.current.present.document
    const resolvedGrid = gridConfigRef?.current ?? null
    const visibleBounds = computeCurrentVisibleBounds(
      renderedZoomRef.current,
      canvasRotationRef?.current ?? 0,
    )
    return buildDrawCanvasOptions({
      documentModel: doc,
      activeLayerId: historyRef.current.present.activeLayerId,
      prefs: prefsRef.current,
      gridConfig: resolvedGrid,
      visibleBounds,
      customGrid: customGridRef.current,
      isometricGrid: isometricGridRef.current,
      perspectiveGuides: perspectiveGuidesRef.current,
    })
  }, [
    canvasRotationRef,
    computeCurrentVisibleBounds,
    customGridRef,
    gridConfigRef,
    historyRef,
    isometricGridRef,
    perspectiveGuidesRef,
    prefsRef,
    renderedZoomRef,
  ])

  const renderCompositeToCanvas = useCallback(
    (pixels: Uint8ClampedArray) => {
      const canvas = canvasRef.current
      if (canvas === null) return
      const expectedBytes = width * height * 4
      if (pixels.length !== expectedBytes) return
      const doc = historyRef.current.present.document
      const liveOverride = liveEffectsOverrideRef?.current ?? null
      const effectiveDoc = liveOverride !== null ? { ...doc, effects: liveOverride } : doc
      const rawMask = selectionMaskRef?.current ?? null
      const safeMask = rawMask !== null && rawMask.length === width * height ? rawMask : null
      const processed = hasActiveDocumentEffects(effectiveDoc, postProcessingRef.current)
        ? applyDocumentEffectStack(
            pixels,
            width,
            height,
            effectiveDoc,
            postProcessingRef.current,
            {
              selectionMask: safeMask,
              quality: 'draft',
            },
          )
        : pixels
      drawEditorCanvas(
        canvas,
        processed,
        width,
        height,
        renderedZoomRef.current,
        getCanvasRenderOptions(),
      )
    },
    [
      canvasRef,
      historyRef,
      liveEffectsOverrideRef,
      postProcessingRef,
      selectionMaskRef,
      width,
      height,
      renderedZoomRef,
      getCanvasRenderOptions,
    ],
  )

  const prevLayoutRectKeyRef = useRef<string | null>(null)
  const effectStackDepsToken = useMemo(
    () => ({}),
    [composite, documentModel, effectiveDocument, postProcessing, selectionMask, width, height],
  )
  const cachedDisplayPixelsRef = useRef<{
    readonly token: object
    readonly pixels: Uint8ClampedArray
  } | null>(null)

  // Layout effect: the canvas CSS size must change in the same commit as the surface
  // transform (which drops its scale() once renderedZoom catches up), or one frame is
  // painted with the old size and no compensating scale.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const layoutKey = `${width}:${height}:${renderedZoom}:${pan?.x ?? 0}:${pan?.y ?? 0}:${canvasRotation}:${editorActive}`
    if (prevLayoutRectKeyRef.current !== layoutKey) {
      prevLayoutRectKeyRef.current = layoutKey
      invalidateElementRect(canvas)
      invalidateElementRect(viewportRef?.current)
    }
    const visibleBounds = computeCurrentVisibleBounds(renderedZoom, canvasRotation)
    const expectedBytes = width * height * 4
    const safeSelectionMask =
      selectionMask !== null && selectionMask.length === width * height ? selectionMask : null
    let displayPixels: Uint8ClampedArray
    const cached = cachedDisplayPixelsRef.current
    if (
      cached !== null &&
      cached.token === effectStackDepsToken &&
      cached.pixels.length === expectedBytes
    ) {
      displayPixels = cached.pixels
    } else {
      const rawOverride = livePreviewPixelsRef?.current?.() ?? null
      const liveOverridePixels =
        rawOverride !== null && rawOverride.length === expectedBytes ? rawOverride : null
      const basePixels = liveOverridePixels ?? composite
      if (basePixels.length !== expectedBytes) return
      displayPixels =
        liveOverridePixels !== null && hasActiveDocumentEffects(effectiveDocument, postProcessing)
          ? applyDocumentEffectStack(basePixels, width, height, effectiveDocument, postProcessing, {
              selectionMask: safeSelectionMask,
              quality: 'draft',
            })
          : basePixels
      cachedDisplayPixelsRef.current = {
        token: effectStackDepsToken,
        pixels: displayPixels,
      }
    }
    if (displayPixels.length !== expectedBytes) return
    drawEditorCanvas(
      canvas,
      displayPixels,
      width,
      height,
      renderedZoom,
      buildDrawCanvasOptions({
        documentModel,
        activeLayerId,
        prefs,
        gridConfig: gridConfig ?? null,
        visibleBounds,
        customGrid,
        isometricGrid,
        perspectiveGuides,
      }),
    )
  }, [
    canvasRef,
    effectStackDepsToken,
    composite,
    documentModel,
    activeLayerId,
    width,
    height,
    renderedZoom,
    pan?.x,
    pan?.y,
    canvasRotation,
    computeCurrentVisibleBounds,
    prefs.showPixelGrid,
    prefs.gridThreshold,
    prefs.tiledMode,
    prefs.theme,
    prefs.customThemeColors,
    gridConfig,
    customGrid,
    isometricGrid,
    perspectiveGuides,
    editorActive,
  ])

  return {
    composite,
    threeDComposite,
    previewComposite,
    getCanvasRenderOptions,
    renderCompositeToCanvas,
  }
}
