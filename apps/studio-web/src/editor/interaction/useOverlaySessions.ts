import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react'
import type { Cel, ProjectDocument } from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import type { LineCurveSession, TransformSession } from '../config/workspaceDefaults'
import type { EditorHistory } from '../history'
import {
  applySymmetryPoint,
  buildEditorSelectionFromMask,
  clientToDocumentPixel,
  clientToDocumentPosition,
  createLayerContentSelectionMask,
  createStrokeCompositor,
  isLayerEffectivelyLocked,
  materializeCelForCanvasEdit,
  stampBrush,
  syncLinkedCelBuffer,
  type BrushMode,
  type DitherPattern,
  type EditorSelection,
  type EditorSnapshot,
  type Point,
  type SelectionRect,
  type ShadingMode,
  type StrokeOpacityBlendContext,
  type SymmetryGroup,
} from '../model'
import {
  applySelectionTransformToMaterializedCel,
  cubicBezierPoints,
  type PerspectiveCorners,
  type SelectionTransformParams,
} from '../pixquareTools'

export function computeRotatedCanvasPoint(
  clientX: number,
  clientY: number,
  bounds: { readonly left: number; readonly top: number; readonly width: number; readonly height: number },
  docWidth: number,
  docHeight: number,
  zoom: number,
  rotationDeg: number,
): Point {
  if (bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0 }
  if (rotationDeg === 0) {
    return {
      x: ((clientX - bounds.left) / bounds.width) * (docWidth * zoom),
      y: ((clientY - bounds.top) / bounds.height) * (docHeight * zoom),
    }
  }
  const cx = bounds.left + bounds.width / 2
  const cy = bounds.top + bounds.height / 2
  const dx = clientX - cx
  const dy = clientY - cy
  const rad = (-rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: dx * cos - dy * sin + (docWidth * zoom) / 2,
    y: dx * sin + dy * cos + (docHeight * zoom) / 2,
  }
}

export function buildInitialTransformCorners(rect: SelectionRect): PerspectiveCorners {
  return {
    tl: { x: rect.x, y: rect.y },
    tr: { x: rect.x + rect.width, y: rect.y },
    br: { x: rect.x + rect.width, y: rect.y + rect.height },
    bl: { x: rect.x, y: rect.y + rect.height },
  }
}

export function buildDefaultBezierControlPoints(p0: Point, p3: Point): { c1: Point; c2: Point } {
  const dx = p3.x - p0.x
  const dy = p3.y - p0.y
  return {
    c1: {
      x: Math.round(p0.x + dx * 0.33 - dy * 0.25),
      y: Math.round(p0.y + dy * 0.33 + dx * 0.25),
    },
    c2: {
      x: Math.round(p0.x + dx * 0.66 - dy * 0.25),
      y: Math.round(p0.y + dy * 0.66 + dx * 0.25),
    },
  }
}

export type PaintWithSymmetryStampOptions = {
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
}

export interface UseOverlaySessionsParams {
  readonly width: number
  readonly height: number
  readonly composite: Uint8ClampedArray
  readonly viewportRef: RefObject<HTMLDivElement | null>
  readonly canvasRef: RefObject<HTMLCanvasElement | null>
  readonly zoomRef: MutableRefObject<number>
  readonly canvasRotationRef: MutableRefObject<number>
  readonly symmetryGroupsRef: MutableRefObject<SymmetryGroup[]>
  readonly symmetryOpenRef: MutableRefObject<boolean>
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly selectionRef: MutableRefObject<EditorSelection | null>
  readonly lineCurveSessionRef: MutableRefObject<LineCurveSession | null>
  readonly setLineCurveSession: Dispatch<SetStateAction<LineCurveSession | null>>
  readonly curveHandleDragRef: MutableRefObject<'c1' | 'c2' | null>
  readonly transformSessionRef: MutableRefObject<TransformSession | null>
  readonly setTransformSession: Dispatch<SetStateAction<TransformSession | null>>
  readonly transformDragRef: MutableRefObject<{
    kind: 'move' | 'rotate' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'tl' | 'tr' | 'br' | 'bl'
    startDoc: Point
    startDx: number
    startDy: number
    startScaleX: number
    startScaleY: number
    startRot: number
    startCorners: PerspectiveCorners
  } | null>
  readonly findActiveCel: (current: EditorSnapshot) => Cel | null
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly renderCompositeToCanvas: (pixels: Uint8ClampedArray) => void
  readonly commitDocument: (next: EditorSnapshot | ProjectDocument, label: string) => void
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

export function useOverlaySessions({
  width,
  height,
  composite,
  viewportRef,
  canvasRef,
  zoomRef,
  canvasRotationRef,
  symmetryGroupsRef,
  symmetryOpenRef,
  historyRef,
  selectionRef,
  lineCurveSessionRef,
  setLineCurveSession,
  curveHandleDragRef,
  transformSessionRef,
  setTransformSession,
  transformDragRef,
  findActiveCel,
  setSelection,
  renderCompositeToCanvas,
  commitDocument,
  notify,
  setStatus,
}: UseOverlaySessionsParams) {
  const localPoint = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
      const bounds = viewportRef.current?.getBoundingClientRect()
      if (bounds === undefined) return { x: 0, y: 0 }
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    },
    [viewportRef],
  )

  const canvasPoint = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
      const bounds = canvasRef.current?.getBoundingClientRect()
      if (bounds === undefined) return { x: 0, y: 0 }
      return computeRotatedCanvasPoint(
        event.clientX,
        event.clientY,
        bounds,
        width,
        height,
        zoomRef.current,
        canvasRotationRef.current,
      )
    },
    [canvasRef, canvasRotationRef, height, width, zoomRef],
  )

  const documentPoint = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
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
    },
    [canvasRef, canvasRotationRef, height, width, zoomRef],
  )

  /** Sub-pixel (unfloored) document position; floor() of it equals documentPoint(). */
  const documentPosition = useCallback(
    (event: { clientX: number; clientY: number }): { x: number; y: number } => {
      const bounds = canvasRef.current?.getBoundingClientRect()
      if (bounds === undefined) return { x: 0, y: 0 }
      return clientToDocumentPosition(
        event.clientX,
        event.clientY,
        bounds,
        width,
        height,
        zoomRef.current,
        canvasRotationRef.current,
      )
    },
    [canvasRef, canvasRotationRef, height, width, zoomRef],
  )

  const paintWithSymmetry = useCallback(
    (
      working: WorkingPixelBuffer,
      point: Point,
      size: number,
      paletteIndex: number,
      docWidth: number,
      docHeight: number,
      palette: ProjectDocument['palette'],
      opacity: number,
      alphaLock: boolean,
      stampOptions?: PaintWithSymmetryStampOptions,
    ): boolean => {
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
    },
    [symmetryGroupsRef, symmetryOpenRef],
  )

  const redrawLineCurveSession = useCallback(
    (curve: LineCurveSession): void => {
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
    },
    [paintWithSymmetry, renderCompositeToCanvas],
  )

  const commitLineCurveSession = useCallback((): void => {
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
  }, [
    commitDocument,
    curveHandleDragRef,
    historyRef,
    lineCurveSessionRef,
    redrawLineCurveSession,
    setLineCurveSession,
  ])

  const cancelLineCurveSession = useCallback((): void => {
    const curve = lineCurveSessionRef.current
    if (curve === null) return
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    curveHandleDragRef.current = null
    renderCompositeToCanvas(composite)
    setStatus('Curve cancelled')
  }, [
    composite,
    curveHandleDragRef,
    lineCurveSessionRef,
    renderCompositeToCanvas,
    setLineCurveSession,
    setStatus,
  ])

  const redrawTransformSession = useCallback(
    (tr: TransformSession): void => {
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
    },
    [height, historyRef, renderCompositeToCanvas, width],
  )

  const updateTransformSession = useCallback(
    (updater: (prev: TransformSession) => TransformSession): void => {
      const curr = transformSessionRef.current
      if (curr === null) return
      const next = updater(curr)
      transformSessionRef.current = next
      setTransformSession(next)
      redrawTransformSession(next)
    },
    [redrawTransformSession, setTransformSession, transformSessionRef],
  )

  const enterTransformMode = useCallback((): void => {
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
      perspectiveCorners: buildInitialTransformCorners(rect),
    }
    transformSessionRef.current = session
    setTransformSession(session)
    notify('Free Transform active — drag handles, Enter to apply, Esc to cancel')
  }, [
    findActiveCel,
    height,
    historyRef,
    notify,
    selectionRef,
    setSelection,
    setTransformSession,
    transformSessionRef,
    width,
  ])

  const commitTransformSession = useCallback((): void => {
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
  }, [
    commitDocument,
    height,
    historyRef,
    setSelection,
    setTransformSession,
    transformDragRef,
    transformSessionRef,
    width,
  ])

  const cancelTransformSession = useCallback((): void => {
    if (transformSessionRef.current === null) return
    transformSessionRef.current = null
    setTransformSession(null)
    transformDragRef.current = null
    renderCompositeToCanvas(composite)
    setStatus('Transform cancelled')
  }, [
    composite,
    renderCompositeToCanvas,
    setStatus,
    setTransformSession,
    transformDragRef,
    transformSessionRef,
  ])

  return {
    localPoint,
    canvasPoint,
    documentPoint,
    documentPosition,
    paintWithSymmetry,
    redrawLineCurveSession,
    commitLineCurveSession,
    cancelLineCurveSession,
    redrawTransformSession,
    updateTransformSession,
    enterTransformMode,
    commitTransformSession,
    cancelTransformSession,
  }
}
