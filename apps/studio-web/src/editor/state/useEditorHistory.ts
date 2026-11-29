import { useCallback, useLayoutEffect, useMemo, type MutableRefObject, type RefObject } from 'react'
import type { Id, ProjectDocument } from '@pxlb/document'
import {
  commitHistory,
  createHistory,
  redoHistory,
  undoHistory,
  type EditorHistory,
} from '../history'
import {
  compositeDocument,
  compositeWithOnionSkin,
  createEditorDocument,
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
import { applyPostProcessingPipeline, type PostProcessEffect } from '../pixquareTools'
import type { WorkspacePreferences } from '../components/SettingsModal'
import { buildDrawCanvasOptions } from '../utils/pixelOps'
import { useSyncedState } from './useSyncedState'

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

export interface UseEditorHistoryOptions {
  readonly setStatus: (message: string) => void
  readonly notify: (message: string) => void
}

export function useEditorHistory({ setStatus, notify }: UseEditorHistoryOptions) {
  const [history, setHistory, historyRef] = useSyncedState<EditorHistory>(() =>
    createHistory(createEditorDocument(32, 32, 'Untitled')),
  )

  const snapshot = history.present
  const documentModel = snapshot.document
  const { width, height } = documentModel.canvas
  const activeLayer = documentModel.layers[snapshot.activeLayerId]

  const commitDocument = useCallback(
    (next: EditorSnapshot | ProjectDocument, label: string) => {
      setHistory((current) =>
        commitHistory(current, resolveNextHistorySnapshot(current.present, next), label),
      )
      setStatus(label)
    },
    [setHistory, setStatus],
  )

  const handleUndo = useCallback(() => {
    setHistory((current) => undoHistory(current))
    notify('Undo')
  }, [notify, setHistory])

  const handleRedo = useCallback(() => {
    setHistory((current) => redoHistory(current))
    notify('Redo')
  }, [notify, setHistory])

  return {
    history,
    setHistory,
    historyRef,
    snapshot,
    documentModel,
    width,
    height,
    activeLayer,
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
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly renderedZoom: number
  readonly renderedZoomRef: MutableRefObject<number>
  readonly prefs: WorkspacePreferences
  readonly prefsRef: MutableRefObject<WorkspacePreferences>
  readonly customGrid: CustomGridOptions
  readonly customGridRef: MutableRefObject<CustomGridOptions>
  readonly isometricGrid: IsometricGridOptions
  readonly isometricGridRef: MutableRefObject<IsometricGridOptions>
  readonly perspectiveGuides: PerspectiveGuideOptions
  readonly perspectiveGuidesRef: MutableRefObject<PerspectiveGuideOptions>
  readonly postProcessing: readonly PostProcessEffect[]
  readonly postProcessingRef: MutableRefObject<PostProcessEffect[]>
  readonly previewPlaying: boolean
  readonly previewFrameIdx: number
}

export function useEditorCanvasRenderer({
  documentModel,
  activeLayerId,
  width,
  height,
  canvasRef,
  historyRef,
  renderedZoom,
  renderedZoomRef,
  prefs,
  prefsRef,
  customGrid,
  customGridRef,
  isometricGrid,
  isometricGridRef,
  perspectiveGuides,
  perspectiveGuidesRef,
  postProcessing,
  postProcessingRef,
  previewPlaying,
  previewFrameIdx,
}: UseEditorCanvasRendererOptions) {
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
    return buildDrawCanvasOptions({
      documentModel: doc,
      activeLayerId: historyRef.current.present.activeLayerId,
      prefs: prefsRef.current,
      customGrid: customGridRef.current,
      isometricGrid: isometricGridRef.current,
      perspectiveGuides: perspectiveGuidesRef.current,
    })
  }, [
    historyRef,
    prefsRef,
    customGridRef,
    isometricGridRef,
    perspectiveGuidesRef,
  ])

  const renderCompositeToCanvas = useCallback(
    (pixels: Uint8ClampedArray) => {
      const canvas = canvasRef.current
      if (canvas === null) return
      const processed = postProcessingRef.current.some((e) => e.enabled)
        ? applyPostProcessingPipeline(pixels, width, height, postProcessingRef.current)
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
    [canvasRef, postProcessingRef, width, height, renderedZoomRef, getCanvasRenderOptions],
  )

  // Layout effect: the canvas CSS size must change in the same commit as the surface
  // transform (which drops its scale() once renderedZoom catches up), or one frame is
  // painted with the old size and no compensating scale.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    drawEditorCanvas(
      canvas,
      composite,
      width,
      height,
      renderedZoom,
      buildDrawCanvasOptions({
        documentModel,
        activeLayerId,
        prefs,
        customGrid,
        isometricGrid,
        perspectiveGuides,
      }),
    )
  }, [
    canvasRef,
    composite,
    documentModel,
    activeLayerId,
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

  return {
    composite,
    previewComposite,
    getCanvasRenderOptions,
    renderCompositeToCanvas,
  }
}
