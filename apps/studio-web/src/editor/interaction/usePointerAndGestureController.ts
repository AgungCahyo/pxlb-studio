import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react'
import type { StrokeSample } from './useStrokeEngine'
import { type Id, type OffCanvasPixel, type ProjectDocument } from '@pxlb/document'
import type { GridConfig } from '../grid/gridConfig'
import {
  movePerspectiveHorizon,
  movePerspectiveVanishingPoint,
} from '../grid/perspectiveGuides'
import type { PerspectiveGuideOptions } from '../render'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import type { EditorHistory } from '../history'
import type { CommitDocumentOptions } from '../state/useEditorHistory'
import {
  applyAdvancedBucketFill,
  applySelectionMoveToMaterializedCel,
  colorToHex,
  combineEditorSelections,
  compositeDocument,
  computeLayerContentBounds,
  createColorRangeMaskFromRgba,
  createMagicWandSelectionMask,
  createSelectionMaskFromShape,
  createStrokeCompositor,
  findCrossLayerSnapDelta,
  isBaseLayer,
  isLayerEffectivelyLocked,
  isPointInEditorSelection,
  linePoints,
  materializeCelForCanvasEdit,
  moveCelBy,
  moveDocumentCelsBy,
  pixelInsideDocument,
  resolveConstrainedMarqueeBounds,
  resolveSamplingRgbaBuffer,
  rgbToHex,
  sampleComposite,
  shiftEditorSelectionMask,
  syncLinkedCelBuffer,
  type BrushMode,
  type BucketOptions,
  type ColorRangeSelectionOptions,
  type EditorSelection,
  type EditorSnapshot,
  type Point,
  type SelectionCombineMode,
  type SelectionRect,
  type SelectionShapeType,
  type ShadingMode,
  type StrokeCompositor,
  type ToolId,
} from '../model'
import { drawEditorCanvas, type DrawCanvasOptions } from '../render'
import { invalidateElementRect } from '../utils/layoutRectCache'
import {
  applyTilemapCellAssignments,
  eraseTileInWorking,
  extractExtractedTileAtGrid,
  floodFillTileGridWithPlacement,
  resolveSelectedTilesForPlacement,
  selectTileForPlacement,
  stampTileIntoWorking,
  stepTileGridCells,
  tilesetTileToExtractedTile,
  UNASSIGNED_TILE_INDEX,
  type ExtractedTile,
  type TilePlacementMode,
} from '../tileset'
import {
  computePivotRotationOffset,
  computePivotWorldPoint,
  pointHitsTransformedSelection,
  resolveTransformPivotNorm,
  scaleFromTransformHandle,
  snapPointToPixelAngle,
  type PerspectiveCorners,
} from '../pixquareTools'
import type { WorkspacePreferences } from '../components/SettingsModal'
import type { WandOptions } from '../components/SelectionOptionsBar'
import type { SymmetryGroup } from '../model'
import type { TileToolMode } from '../components/TilesetPanel'
import { toolSupportsAltEyedropper, type EyedropperSamplingMode } from '../tools/toolSystem'
import type {
  FloatingPasteSession,
  GestureSession,
  LineCurveSession,
  LinePolylineSession,
  PanSession,
  StrokeSession,
  TransformSession,
} from '../config/workspaceDefaults'
import type { FloatingTransformDragRef } from '../controllers/useSelectionClipboard'
import { angleBetween, distance, midpoint } from '../utils/geometry'
import { translateActive } from '../locale'

const QUICK_SHAPE_HOLD_MS = 450
const QUICK_SHAPE_MOVE_TOLERANCE_PX = 5

export interface TransformDragState {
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
}

export interface MoveSessionState {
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
  clone?: boolean
  startedFromSelectionTool?: boolean
}

export function computeNormalizedPointerPressure(
  pointerType: string,
  pressure: number,
): number {
  if (pointerType === 'pen') {
    return pressure > 0 ? pressure : 0.5
  }
  if (pointerType === 'touch' && pressure > 0 && pressure !== 0.5) {
    return pressure
  }
  return 1
}

export function computeRotationDeltaDeg(
  prevAngleRad: number,
  nextAngleRad: number,
): number {
  let deltaRad = nextAngleRad - prevAngleRad
  if (deltaRad > Math.PI) deltaRad -= Math.PI * 2
  if (deltaRad < -Math.PI) deltaRad += Math.PI * 2
  return (deltaRad * 180) / Math.PI
}

export function collectGroupLeafLayerIds(
  layers: ProjectDocument['layers'],
  rootId: Id,
): Id[] {
  const node = layers[rootId]
  if (!node) return []
  if (node.kind !== 'group') return [rootId]
  const res: Id[] = []
  for (const cid of node.children) {
    res.push(...collectGroupLeafLayerIds(layers, cid))
  }
  return res
}

export function snapBucketGradientEndpoint(origin: Point, point: Point): Point {
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  const dist = Math.hypot(dx, dy)
  if (dist <= 0) return point
  const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
  return {
    x: Math.round(origin.x + Math.cos(snappedAngle) * dist),
    y: Math.round(origin.y + Math.sin(snappedAngle) * dist),
  }
}

export interface UsePointerAndGestureControllerOptions {
  readonly documentModel: ProjectDocument
  readonly snapshot: EditorSnapshot
  readonly width: number
  readonly height: number
  readonly composite: Uint8ClampedArray
  readonly activeColor: string
  readonly previousColor: string
  readonly previousTool: ToolId
  readonly squeezeMenuOpen: boolean
  readonly tilesetTiles: readonly ExtractedTile[]
  readonly viewportRef: RefObject<HTMLDivElement | null>
  readonly canvasRef: RefObject<HTMLCanvasElement | null>
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly strokeRef: MutableRefObject<StrokeSession | null>
  readonly spaceRef: MutableRefObject<boolean>
  readonly shiftKeyRef: MutableRefObject<boolean>
  readonly toolRef: MutableRefObject<ToolId>
  readonly setTool: Dispatch<SetStateAction<ToolId>>
  readonly selectionTypeRef: MutableRefObject<SelectionShapeType>
  readonly selectionModeRef: MutableRefObject<SelectionCombineMode>
  readonly selectionRef: MutableRefObject<EditorSelection | null>
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly bucketOptionsRef: MutableRefObject<BucketOptions>
  readonly wandOptionsRef: MutableRefObject<WandOptions>
  readonly colorRangeOptionsRef?: MutableRefObject<ColorRangeSelectionOptions>
  readonly setColorRangeOptions?: Dispatch<SetStateAction<ColorRangeSelectionOptions>>
  readonly eyedropperSamplingModeRef?: MutableRefObject<EyedropperSamplingMode>
  readonly shadingModeRef: MutableRefObject<ShadingMode>
  readonly brushSizeRef: MutableRefObject<number>
  readonly setBrushSize: Dispatch<SetStateAction<number>>
  readonly brushOpacityRef: MutableRefObject<number>
  readonly setBrushOpacity: Dispatch<SetStateAction<number>>
  readonly activeAlphaRef: MutableRefObject<number>
  readonly setActiveAlpha: Dispatch<SetStateAction<number>>
  readonly watercolorModeRef: MutableRefObject<boolean>
  readonly prefsRef: MutableRefObject<WorkspacePreferences>
  readonly setPrefs: Dispatch<SetStateAction<WorkspacePreferences>>
  readonly snapToGuidesRef: MutableRefObject<boolean>
  readonly gridConfigRef?: MutableRefObject<GridConfig>
  readonly polygonDraftRef: MutableRefObject<Point[]>
  readonly polygonDraggingVertexRef: MutableRefObject<boolean>
  readonly setPolygonDraft: Dispatch<SetStateAction<Point[]>>
  readonly setPolygonHover: Dispatch<SetStateAction<Point | null>>
  readonly zoomRef: MutableRefObject<number>
  readonly renderedZoomRef: MutableRefObject<number>
  readonly panStateRef: MutableRefObject<Point>
  readonly setPan: Dispatch<SetStateAction<Point>>
  readonly canvasRotationRef: MutableRefObject<number>
  readonly setCanvasRotation: Dispatch<SetStateAction<number>>
  readonly tileToolModeRef: MutableRefObject<TileToolMode>
  readonly setTileToolMode: Dispatch<SetStateAction<TileToolMode>>
  readonly activeTileRef: MutableRefObject<ExtractedTile | null>
  readonly setActiveTile: Dispatch<SetStateAction<ExtractedTile | null>>
  readonly selectedTileIdsRef: MutableRefObject<string[]>
  readonly setSelectedTileIds: Dispatch<SetStateAction<string[]>>
  readonly tilePlacementModeRef: MutableRefObject<TilePlacementMode>
  readonly lineCurveModeRef: MutableRefObject<boolean>
  readonly perfectAngleRef: MutableRefObject<boolean>
  readonly lineCurveSessionRef: MutableRefObject<LineCurveSession | null>
  readonly setLineCurveSession: Dispatch<SetStateAction<LineCurveSession | null>>
  readonly curveHandleDragRef: MutableRefObject<'c1' | 'c2' | null>
  readonly linePolylineSessionRef: MutableRefObject<LinePolylineSession | null>
  readonly setLinePolylineSession: Dispatch<SetStateAction<LinePolylineSession | null>>
  readonly transformSessionRef: MutableRefObject<TransformSession | null>
  readonly transformDragRef: MutableRefObject<TransformDragState | null>
  readonly floatingPasteSessionRef?: MutableRefObject<FloatingPasteSession | null>
  readonly floatingPasteDragRef?: FloatingTransformDragRef
  readonly setPointer: Dispatch<SetStateAction<Point | null>>
  readonly setBucketDragLine: Dispatch<SetStateAction<{ start: Point; end: Point } | null>>
  readonly setSqueezeMenuOpen: Dispatch<SetStateAction<boolean>>
  readonly setNoUiMode: Dispatch<SetStateAction<boolean>>
  readonly setSymmetryGroups: Dispatch<SetStateAction<SymmetryGroup[]>>
  readonly setStatus: Dispatch<SetStateAction<string>>
  readonly notify: (message: string) => void
  readonly selectColor: (hex: string) => void
  readonly selectTool: (tool: ToolId) => void
  readonly onSwapColors?: () => void
  readonly handleUndo: () => void
  readonly handleRedo: () => void
  readonly stepEditorFrame: (delta: -1 | 1) => void
  readonly fitView: () => void
  readonly applySurfaceTransform: (pan: Point, zoom: number, rotationDeg: number) => void
  readonly applyImmediateZoomPan?: (zoom: number, pan: Point) => void
  readonly scheduleZoomPanSync: () => void
  readonly zoomAt: (x: number, y: number, factor: number) => void
  readonly localPoint: (coords: { clientX: number; clientY: number }) => Point
  readonly canvasPoint: (coords: { clientX: number; clientY: number }) => Point
  readonly documentPoint: (coords: { clientX: number; clientY: number }) => Point
  readonly documentPosition: (coords: { clientX: number; clientY: number }) => { x: number; y: number }
  readonly getCanvasRenderOptions: () => DrawCanvasOptions
  readonly renderCompositeToCanvas: (pixels: Uint8ClampedArray) => void
  readonly commitDocument: (
    next: EditorSnapshot | ProjectDocument,
    label: string,
    options?: CommitDocumentOptions,
  ) => void
  readonly findActiveCel: (snap: EditorSnapshot) => ReturnType<typeof import('@pxlb/document').findCel>
  readonly commitPolygonSelection: (pts?: readonly Point[]) => void
  readonly redrawLineCurveSession: (session: LineCurveSession) => void
  readonly commitLineCurveSession: () => void
  readonly redrawLinePolylineSession: (session: LinePolylineSession) => void
  readonly appendLinePolylineVertex: (vertex: Point) => void
  readonly commitLinePolylineSession: () => void
  readonly cancelLinePolylineSession: () => void
  readonly promoteLineStrokeToPolyline: () => boolean
  readonly updateTransformSession: (updater: (curr: TransformSession) => TransformSession) => void
  readonly commitTransformSession: () => void
  readonly moveFloatingPasteSession?: (nextDestX: number, nextDestY: number) => void
  readonly updateFloatingPasteSession?: (
    updater: (prev: FloatingPasteSession) => FloatingPasteSession,
  ) => void
  readonly commitFloatingPasteSession?: () => boolean
  readonly snapPointWithGuides: (pt: Point, doc: ProjectDocument) => Point
  readonly beginStroke: (point: Point, pressure: number) => void
  readonly continueStroke: (point: Point, pressure: number) => void
  readonly continueStrokeSamples: (samples: readonly StrokeSample[]) => void
  readonly finishStroke: () => void
  readonly onCancelShapeDrag?: () => void
  readonly performBucketFillAt: (origin: Point, end: Point, color: string) => void
  readonly editingPerspectiveGuidesRef?: MutableRefObject<boolean>
  readonly setEditingPerspectiveGuides?: Dispatch<SetStateAction<boolean>>
  readonly perspectiveGuidesRef?: MutableRefObject<PerspectiveGuideOptions>
  readonly setPerspectiveGuides?: Dispatch<SetStateAction<PerspectiveGuideOptions>>
  readonly moveSessionRef?: MutableRefObject<MoveSessionState | null>
  readonly commitSelectionNudgeSession?: () => boolean
}

export function usePointerAndGestureController({
  documentModel,
  snapshot,
  width,
  height,
  composite,
  activeColor,
  previousColor,
  previousTool,
  squeezeMenuOpen,
  tilesetTiles,
  viewportRef,
  canvasRef,
  historyRef,
  strokeRef,
  spaceRef,
  shiftKeyRef,
  toolRef,
  setTool,
  selectionTypeRef,
  selectionModeRef,
  selectionRef,
  setSelection,
  bucketOptionsRef,
  wandOptionsRef,
  colorRangeOptionsRef,
  setColorRangeOptions,
  eyedropperSamplingModeRef,
  shadingModeRef,
  brushSizeRef,
  setBrushSize,
  brushOpacityRef,
  setBrushOpacity,
  activeAlphaRef,
  setActiveAlpha,
  watercolorModeRef,
  prefsRef,
  setPrefs,
  snapToGuidesRef,
  gridConfigRef,
  polygonDraftRef,
  polygonDraggingVertexRef,
  setPolygonDraft,
  setPolygonHover,
  zoomRef,
  renderedZoomRef,
  panStateRef,
  setPan,
  canvasRotationRef,
  setCanvasRotation,
  tileToolModeRef,
  setTileToolMode,
  activeTileRef,
  setActiveTile,
  selectedTileIdsRef,
  setSelectedTileIds,
  tilePlacementModeRef,
  lineCurveModeRef,
  perfectAngleRef,
  lineCurveSessionRef,
  setLineCurveSession,
  curveHandleDragRef,
  linePolylineSessionRef,
  setLinePolylineSession,
  transformSessionRef,
  transformDragRef,
  floatingPasteSessionRef,
  floatingPasteDragRef,
  setPointer,
  setBucketDragLine,
  setSqueezeMenuOpen,
  setNoUiMode,
  setSymmetryGroups,
  setStatus,
  notify,
  selectColor,
  selectTool,
  onSwapColors,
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
  moveFloatingPasteSession,
  updateFloatingPasteSession,
  commitFloatingPasteSession,
  snapPointWithGuides,
  beginStroke,
  continueStrokeSamples,
  finishStroke,
  onCancelShapeDrag,
  performBucketFillAt,
  editingPerspectiveGuidesRef,
  setEditingPerspectiveGuides,
  perspectiveGuidesRef,
  setPerspectiveGuides,
  moveSessionRef: externalMoveSessionRef,
  commitSelectionNudgeSession,
}: UsePointerAndGestureControllerOptions) {
  const panRef = useRef<PanSession | null>(null)
  const zoomDragRef = useRef<{
    readonly pointerId: number
    lastY: number
    readonly anchorX: number
    readonly anchorY: number
  } | null>(null)
  const touchesRef = useRef<Map<number, Point>>(new Map())
  const gestureRef = useRef<GestureSession | null>(null)
  const selectionStartRef = useRef<Point | null>(null)
  const lassoPointsRef = useRef<Point[]>([])
  const baseSelectionRef = useRef<EditorSelection | null>(null)
  const hadSelectionBeforeDownRef = useRef(false)
  const selectionMovedRef = useRef(false)
  const bucketDragRef = useRef<{
    origin: Point
    last: Point
    celId: Id
    baseWorking: WorkingPixelBuffer
    preservedOffCanvas: readonly OffCanvasPixel[]
  } | null>(null)
  const internalMoveSessionRef = useRef<MoveSessionState | null>(null)
  const moveSessionRef = externalMoveSessionRef ?? internalMoveSessionRef
  const symKnobDragRef = useRef<{ id: number; kind: 'center' | 'rotate' } | null>(null)
  const perspectiveDragRef = useRef<{ kind: 'vp'; id: string } | { kind: 'horizon' } | null>(null)
  const pendingPerspectiveDragRef = useRef<{
    drag: { kind: 'vp'; id: string } | { kind: 'horizon' }
    x: number
    y: number
  } | null>(null)
  const perspectiveDragRafRef = useRef<number | null>(null)
  const perspectiveDimsRef = useRef({ width, height })
  perspectiveDimsRef.current = { width, height }
  const setPerspectiveGuidesRef = useRef(setPerspectiveGuides)
  setPerspectiveGuidesRef.current = setPerspectiveGuides

  const selectionDragRafRef = useRef<number | null>(null)
  const pendingSelectionDragRef = useRef<{
    readonly selectionType: SelectionShapeType
    readonly selectionMode: SelectionCombineMode
    readonly shapePt: Point
    readonly squareRatio: boolean
    readonly centerOrigin: boolean
    readonly width: number
    readonly height: number
  } | null>(null)

  const moveDragRafRef = useRef<number | null>(null)
  const pendingMoveDragRef = useRef<{
    readonly dx: number
    readonly dy: number
    readonly width: number
    readonly height: number
  } | null>(null)

  function cancelSelectionDragRaf(): void {
    if (selectionDragRafRef.current !== null) {
      cancelAnimationFrame(selectionDragRafRef.current)
      selectionDragRafRef.current = null
    }
    pendingSelectionDragRef.current = null
  }

  function flushSelectionDragUpdate(): void {
    if (selectionDragRafRef.current !== null) {
      cancelAnimationFrame(selectionDragRafRef.current)
      selectionDragRafRef.current = null
    }
    const pending = pendingSelectionDragRef.current
    pendingSelectionDragRef.current = null
    if (pending === null || selectionStartRef.current === null) return
    if (pending.selectionType === 'lasso') {
      const mask = createSelectionMaskFromShape(
        'lasso',
        lassoPointsRef.current,
        pending.width,
        pending.height,
      )
      setSelection(
        combineEditorSelections(
          baseSelectionRef.current,
          mask,
          pending.selectionMode,
          pending.width,
          pending.height,
        ),
      )
    } else if (pending.selectionType === 'box' || pending.selectionType === 'ellipse') {
      const bounds = resolveConstrainedMarqueeBounds(
        selectionStartRef.current,
        pending.shapePt,
        pending.squareRatio,
        pending.centerOrigin,
      )
      const mask = createSelectionMaskFromShape(
        pending.selectionType,
        [bounds.start, bounds.end],
        pending.width,
        pending.height,
      )
      setSelection(
        combineEditorSelections(
          baseSelectionRef.current,
          mask,
          pending.selectionMode,
          pending.width,
          pending.height,
        ),
      )
    }
  }

  function cancelMoveDragRaf(): void {
    if (moveDragRafRef.current !== null) {
      cancelAnimationFrame(moveDragRafRef.current)
      moveDragRafRef.current = null
    }
    pendingMoveDragRef.current = null
  }

  function flushMoveDragUpdate(): void {
    if (moveDragRafRef.current !== null) {
      cancelAnimationFrame(moveDragRafRef.current)
      moveDragRafRef.current = null
    }
    const pending = pendingMoveDragRef.current
    pendingMoveDragRef.current = null
    const mv = moveSessionRef.current
    if (pending === null || mv === null) return
    if (pending.dx === mv.lastDx && pending.dy === mv.lastDy) return
    mv.lastDx = pending.dx
    mv.lastDy = pending.dy
    const doc = historyRef.current.present.document
    if (mv.groupLayerIds !== null) {
      const movedDoc = moveDocumentCelsBy(doc, mv.groupLayerIds, [doc.activeFrameId], pending.dx, pending.dy)
      renderCompositeToCanvas(compositeDocument(movedDoc, doc.activeFrameId))
      return
    }
    if (
      mv.selectionSnapshot !== null &&
      mv.baseWorking !== null &&
      mv.previewWorking !== null &&
      mv.compositor !== null
    ) {
      const moved = applySelectionMoveToMaterializedCel(
        mv.baseWorking,
        mv.baseOffCanvas,
        pending.width,
        pending.height,
        mv.selectionSnapshot,
        pending.dx,
        pending.dy,
        doc.palette,
        { clone: mv.clone },
      )
      mv.previewWorking.copyFrom(moved.working)
      mv.compositor.setWorkingTransform(0, 0, moved.offCanvasPixels)
      setSelection(shiftEditorSelectionMask(mv.selectionSnapshot, pending.dx, pending.dy))
    } else if (mv.compositor !== null) {
      mv.compositor.setWorkingTransform(mv.baseOffsetX + pending.dx, mv.baseOffsetY + pending.dy, mv.baseOffCanvas)
    }
    if (mv.compositor !== null) {
      renderCompositeToCanvas(mv.compositor.renderPreview())
    }
  }

  function flushPerspectiveDragUpdate(): void {
    if (perspectiveDragRafRef.current !== null) {
      cancelAnimationFrame(perspectiveDragRafRef.current)
      perspectiveDragRafRef.current = null
    }
    const pending = pendingPerspectiveDragRef.current
    pendingPerspectiveDragRef.current = null
    const updatePerspective = setPerspectiveGuidesRef.current
    if (pending === null || !updatePerspective) return
    const { width: docW, height: docH } = perspectiveDimsRef.current
    if (pending.drag.kind === 'horizon') {
      updatePerspective((prev) => movePerspectiveHorizon(prev, pending.y, docH))
    } else {
      const vpId = pending.drag.id
      updatePerspective((prev) =>
        movePerspectiveVanishingPoint(prev, vpId, pending.x, pending.y, docW, docH),
      )
    }
  }

  const squeezeHoverActionRef = useRef<(() => void) | null>(null)

  function onStartPerspectiveVpDrag(id: string, event: ReactPointerEvent<HTMLElement>): void {
    event.preventDefault()
    event.stopPropagation()
    perspectiveDragRef.current = { kind: 'vp', id }
    try {
      viewportRef.current?.setPointerCapture(event.pointerId)
    } catch {
      // ignore
    }
  }

  function onStartPerspectiveHorizonDrag(event: ReactPointerEvent<HTMLElement>): void {
    event.preventDefault()
    event.stopPropagation()
    perspectiveDragRef.current = { kind: 'horizon' }
    try {
      viewportRef.current?.setPointerCapture(event.pointerId)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && editingPerspectiveGuidesRef?.current) {
        setEditingPerspectiveGuides?.(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (perspectiveDragRafRef.current !== null) {
        cancelAnimationFrame(perspectiveDragRafRef.current)
        perspectiveDragRafRef.current = null
      }
      pendingPerspectiveDragRef.current = null
      cancelSelectionDragRaf()
      cancelMoveDragRaf()
    }
  }, [editingPerspectiveGuidesRef, setEditingPerspectiveGuides])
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
  const pendingTouchTapRef = useRef<{
    readonly kind:
      | 'eyedropper'
      | 'fill'
      | 'wand'
      | 'color-range'
      | 'tile-eyedropper'
      | 'tile-bucket'
      | 'polygon-close'
    readonly point: Point
  } | null>(null)

  function runMagicWandAt(tapPt: Point): void {
    const current = historyRef.current.present
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
      return
    }
    const { working } = materializeCelForCanvasEdit(current.document, cel)
    const wOpts = wandOptionsRef.current
    const sampledRgba =
      wOpts.samplingMode === 'all-layers' || wOpts.samplingMode === 'specific-layer'
        ? resolveSamplingRgbaBuffer(
            current.document,
            current.activeLayerId,
            wOpts.samplingMode,
            wOpts.samplingLayerId,
          )
        : null
    const wandMask = createMagicWandSelectionMask(
      working,
      tapPt.x,
      tapPt.y,
      width,
      height,
      current.document.palette,
      wOpts.tolerance,
      wOpts.contiguous,
      sampledRgba,
      wOpts.diagonal ?? false,
    )
    const nextSel = combineEditorSelections(
      selectionRef.current,
      wandMask,
      selectionModeRef.current,
      width,
      height,
    )
    setSelection(nextSel)
    setStatus(
      nextSel !== null
        ? translateActive('msg.magicWandSelected', {
            w: nextSel.rect.width,
            h: nextSel.rect.height,
          })
        : translateActive('msg.selectionCleared'),
    )
  }

  function runColorRangeAt(tapPt: Point): void {
    const current = historyRef.current.present
    const docW = current.document.canvas.width
    const docH = current.document.canvas.height
    if (tapPt.x < 0 || tapPt.y < 0 || tapPt.x >= docW || tapPt.y >= docH) return
    const crOpts = colorRangeOptionsRef?.current ?? {
      tolerance: 24,
      alphaSensitivity: 100,
      contiguous: false,
      samplingMode: 'current-layer' as const,
      samplingLayerId: null,
      diagonal: false,
    }
    const rgba = resolveSamplingRgbaBuffer(
      current.document,
      current.activeLayerId,
      crOpts.samplingMode,
      crOpts.samplingLayerId,
    )
    if (rgba === null) return
    const off = (tapPt.y * docW + tapPt.x) * 4
    const targetRgba = {
      r: rgba[off] ?? 0,
      g: rgba[off + 1] ?? 0,
      b: rgba[off + 2] ?? 0,
      a: rgba[off + 3] ?? 0,
    }
    const sampledHex = rgbToHex(targetRgba.r, targetRgba.g, targetRgba.b)
    setColorRangeOptions?.((curr) => ({
      ...curr,
      sampledHex,
      sampledAlpha: targetRgba.a,
    }))
    const rangeMask = createColorRangeMaskFromRgba({
      rgba,
      width: docW,
      height: docH,
      targetRgba,
      tolerance: crOpts.tolerance,
      alphaSensitivity: crOpts.alphaSensitivity,
      contiguous: crOpts.contiguous,
      startPoint: tapPt,
      diagonal: crOpts.diagonal ?? false,
    })
    const nextSel = combineEditorSelections(
      selectionRef.current,
      rangeMask,
      selectionModeRef.current,
      docW,
      docH,
    )
    setSelection(nextSel)
    setStatus(
      nextSel !== null
        ? translateActive('msg.magicWandSelected', {
            w: nextSel.rect.width,
            h: nextSel.rect.height,
          })
        : translateActive('msg.selectionCleared'),
    )
  }
  const touchPolygonPreCountRef = useRef<number | null>(null)
  const lastPointerRef = useRef<Point | null>(null)
  const polylineActiveDragRef = useRef(false)
  const quickShapeHoldRef = useRef<{
    pointerId: number
    anchorClient: Point
    timer: number | null
  } | null>(null)
  const tileStepCounterRef = useRef(0)
  const tilePlacementKeyRef = useRef('')
  const tileDragLastCellRef = useRef<string | null>(null)
  const tileDragLastCoordsRef = useRef<{ gx: number; gy: number } | null>(null)
  const tileStrokeSessionRef = useRef<{
    layerId: Id
    celId: Id
    working: WorkingPixelBuffer
    preservedOffCanvas: readonly OffCanvasPixel[]
    changed: boolean
    mode: TileToolMode
    assignments: Array<{ gx: number; gy: number; tileIndex: number }>
  } | null>(null)

  function syncPlacementStepCounter(): void {
    const key = `${tilePlacementModeRef.current}:${selectedTileIdsRef.current.join(',')}`
    if (tilePlacementKeyRef.current !== key) {
      tilePlacementKeyRef.current = key
      tileStepCounterRef.current = 0
    }
  }

  function resolveLayerTilesForPlacement(layerId: Id): readonly ExtractedTile[] {
    if (tilesetTiles.length > 0) return tilesetTiles
    const layer = documentModel.layers[layerId]
    const persisted = layer?.tilesetId ? documentModel.tilesets?.[layer.tilesetId] : undefined
    if (persisted === undefined) return []
    return persisted.tiles.map((t, idx) =>
      tilesetTileToExtractedTile(t, idx, documentModel, persisted.tileWidth, persisted.tileHeight),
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

  function clearQuickShapeHoldTimer(): void {
    const qs = quickShapeHoldRef.current
    if (qs === null) return
    if (qs.timer !== null) {
      window.clearTimeout(qs.timer)
      qs.timer = null
    }
    quickShapeHoldRef.current = null
  }

  function snapPolylineTarget(prevVertex: Point, rawPt: Point, doc: ProjectDocument): Point {
    let nextPt = snapPointWithGuides(rawPt, doc)
    if (perfectAngleRef.current) {
      nextPt = snapPointToPixelAngle(prevVertex, nextPt)
    }
    return nextPt
  }

  function isAnySnapActive(doc: ProjectDocument): boolean {
    if (gridConfigRef?.current?.snapEnabled) return true
    if (prefsRef.current.pixelSnap) return true
    if (snapToGuidesRef.current && doc.guides.length > 0) return true
    if (perspectiveGuidesRef?.current.enabled && Boolean(perspectiveGuidesRef.current.snapEnabled)) {
      return true
    }
    return false
  }

  function snapSelectionPointIfGridEnabled(rawPt: Point): Point {
    const doc = historyRef.current.present.document
    if (!isAnySnapActive(doc)) return rawPt
    return snapPointWithGuides(rawPt, doc)
  }

  function scheduleQuickShapeHold(pointerId: number, clientX: number, clientY: number): void {
    clearQuickShapeHoldTimer()
    const activeStroke = strokeRef.current
    if (
      activeStroke === null ||
      activeStroke.tool !== 'line' ||
      lineCurveModeRef.current ||
      !(prefsRef.current.quickShapeHoldLine ?? true) ||
      linePolylineSessionRef.current !== null ||
      (activeStroke.last.x === activeStroke.origin.x &&
        activeStroke.last.y === activeStroke.origin.y)
    ) {
      return
    }


    const timer = window.setTimeout(() => {
      quickShapeHoldRef.current = null
      const cur = strokeRef.current
      if (
        touchesRef.current.size > 1 ||
        cur === null ||
        cur.tool !== 'line' ||
        lineCurveModeRef.current ||
        !(prefsRef.current.quickShapeHoldLine ?? true) ||
        linePolylineSessionRef.current !== null ||
        (cur.last.x === cur.origin.x && cur.last.y === cur.origin.y)
      ) {
        return
      }
      if (promoteLineStrokeToPolyline()) {
        polylineActiveDragRef.current = true
        clearLongPressTimer()
        longPressPickerRef.current = null
      }
    }, QUICK_SHAPE_HOLD_MS)
    quickShapeHoldRef.current = {
      pointerId,
      anchorClient: { x: clientX, y: clientY },
      timer,
    }
  }

  useEffect(() => {
    return () => {
      clearQuickShapeHoldTimer()
    }
  }, [])

  function sampleColorAtPoint(
    doc: ProjectDocument,
    layerId: Id,
    pt: Point,
    mode: EyedropperSamplingMode,
  ): { readonly r: number; readonly g: number; readonly b: number; readonly a: number } | null {
    if (mode === 'current-layer') {
      const rgba = resolveSamplingRgbaBuffer(doc, layerId, 'current-layer', null)
      if (rgba === null) return null
      if (pt.x < 0 || pt.y < 0 || pt.x >= doc.canvas.width || pt.y >= doc.canvas.height) return null
      const off = (pt.y * doc.canvas.width + pt.x) * 4
      return {
        r: rgba[off] ?? 0,
        g: rgba[off + 1] ?? 0,
        b: rgba[off + 2] ?? 0,
        a: rgba[off + 3] ?? 0,
      }
    }
    return sampleComposite(doc, pt.x, pt.y)
  }

  function sampleQuickEyedropperAt(clientX: number, clientY: number): void {
    const pt = documentPoint({ clientX, clientY })
    if (!pixelInsideDocument(documentModel, pt)) return
    const mode = eyedropperSamplingModeRef?.current ?? 'composite'
    const sampled = sampleColorAtPoint(documentModel, snapshot.activeLayerId, pt, mode)
    if (sampled !== null && sampled.a > 0) {
      const color = colorToHex(sampled)
      selectColor(color)
      setStatus(translateActive('msg.quickPickerSampled', { hex: color }))
    }
  }

  function beginGesture(): void {
    clearQuickShapeHoldTimer()
    let needsRedraw = false
    if (strokeRef.current !== null) {
      strokeRef.current = null
      onCancelShapeDrag?.()
      needsRedraw = true
    }
    if (moveSessionRef.current !== null) {
      const mv = moveSessionRef.current
      moveSessionRef.current = null
      if (mv.selectionSnapshot !== null) {
        setSelection(mv.selectionSnapshot)
      }
      needsRedraw = true
    }
    if (bucketDragRef.current !== null) {
      bucketDragRef.current = null
      setBucketDragLine(null)
      needsRedraw = true
    }
    if (selectionStartRef.current !== null) {
      const prevBase = baseSelectionRef.current
      const didMove = selectionMovedRef.current
      selectionStartRef.current = null
      lassoPointsRef.current = []
      baseSelectionRef.current = null
      hadSelectionBeforeDownRef.current = false
      selectionMovedRef.current = false
      if (didMove) {
        setSelection(prevBase)
      }
      needsRedraw = true
    }
    if (tileStrokeSessionRef.current !== null) {
      tileStrokeSessionRef.current = null
      tileDragLastCellRef.current = null
      tileDragLastCoordsRef.current = null
      needsRedraw = true
    }
    pendingTouchTapRef.current = null
    if (touchPolygonPreCountRef.current !== null) {
      const reverted = polygonDraftRef.current.slice(0, touchPolygonPreCountRef.current)
      touchPolygonPreCountRef.current = null
      polygonDraftRef.current = reverted
      polygonDraggingVertexRef.current = false
      setPolygonDraft(reverted)
      setPolygonHover(null)
      needsRedraw = true
    }
    curveHandleDragRef.current = null
    transformDragRef.current = null
    if (floatingPasteDragRef) floatingPasteDragRef.current = null
    symKnobDragRef.current = null
    polygonDraggingVertexRef.current = false
    polylineActiveDragRef.current = false
    if (needsRedraw) {
      const canvas = canvasRef.current
      if (canvas !== null) {
        drawEditorCanvas(
          canvas,
          composite,
          width,
          height,
          renderedZoomRef.current,
          getCanvasRenderOptions(),
        )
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
      notify(translateActive('msg.quickPinchFit'))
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
      const deltaDeg = computeRotationDeltaDeg(gesture.angle, currentAngle)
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
        notify(next ? translateActive('msg.pixelGridOn') : translateActive('msg.pixelGridOff'))
        return { ...p, showPixelGrid: next }
      })
    } else if (action === 'undo') {
      handleUndo()
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>): void {
    invalidateElementRect(viewportRef.current)
    invalidateElementRect(canvasRef.current)
    if (editingPerspectiveGuidesRef?.current) {
      return
    }
    const runBarrelAction = (
      action:
        | 'quick-menu'
        | 'double-tap-pref'
        | 'eyedropper'
        | 'eraser'
        | 'pan'
        | 'undo'
        | 'none',
    ): void => {
      if (action === 'none') return
      if (action === 'quick-menu') {
        setSqueezeMenuOpen(true)
        event.currentTarget.setPointerCapture(event.pointerId)
      } else if (action === 'double-tap-pref') {
        runPencilDoubleTap()
      } else if (action === 'eyedropper') {
        sampleQuickEyedropperAt(event.clientX, event.clientY)
      } else if (action === 'eraser') {
        selectTool(toolRef.current === 'eraser' ? 'brush' : 'eraser')
      } else if (action === 'pan') {
        panRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
        viewportRef.current?.classList.add('panning')
        event.currentTarget.setPointerCapture(event.pointerId)
      } else if (action === 'undo') {
        handleUndo()
      }
    }

    if (event.pointerType === 'pen') {
      if (event.button === 5 || (event.buttons & 32) !== 0) {
        event.preventDefault()
        runBarrelAction(prefsRef.current.stylusBarrelPrimaryAction ?? 'quick-menu')
        return
      }
      if (event.button === 2) {
        event.preventDefault()
        runBarrelAction(prefsRef.current.stylusBarrelSecondaryAction ?? 'double-tap-pref')
        return
      }
    }

    if (event.pointerType === 'touch') {
      touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      event.currentTarget.setPointerCapture(event.pointerId)
      const count = touchesRef.current.size

      if (count === 1) {
        pendingTouchTapRef.current = null
        touchPolygonPreCountRef.current = null
        const starts = new Map<number, Point>([
          [event.pointerId, { x: event.clientX, y: event.clientY }],
        ])
        touchTapStateRef.current = {
          maxCount: 1,
          startTime: performance.now(),
          moved: false,
          startPoints: starts,
          holdTimer: null,
          repeatTimer: null,
          holdTriggered: false,
        }
        if (
          prefsRef.current.longPressEyedropper &&
          toolRef.current !== 'pan' &&
          !spaceRef.current &&
          linePolylineSessionRef.current === null &&
          lineCurveSessionRef.current === null
        ) {
          clearLongPressTimer()
          const lpClient = { x: event.clientX, y: event.clientY }
          const lpTimer = window.setTimeout(() => {
            const lp = longPressPickerRef.current
            if (
              lp === null ||
              lp.pointerId !== event.pointerId ||
              touchesRef.current.size !== 1
            ) {
              return
            }
            lp.active = true
            strokeRef.current = null
            onCancelShapeDrag?.()
            selectionStartRef.current = null
            if (canvasRef.current !== null) {
              drawEditorCanvas(
                canvasRef.current,
                composite,
                width,
                height,
                renderedZoomRef.current,
                getCanvasRenderOptions(),
              )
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
          touchTapStateRef.current.startPoints.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          })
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
    } else if (
      event.pointerType === 'pen' &&
      prefsRef.current.longPressEyedropper &&
      toolRef.current !== 'pan' &&
      !spaceRef.current &&
      linePolylineSessionRef.current === null &&
      lineCurveSessionRef.current === null
    ) {
      clearLongPressTimer()
      const lpClient = { x: event.clientX, y: event.clientY }
      const lpTimer = window.setTimeout(() => {
        const lp = longPressPickerRef.current
        if (lp === null || lp.pointerId !== event.pointerId) return
        lp.active = true
        strokeRef.current = null
        onCancelShapeDrag?.()
        if (canvasRef.current !== null) {
          drawEditorCanvas(
            canvasRef.current,
            composite,
            width,
            height,
            renderedZoomRef.current,
            getCanvasRenderOptions(),
          )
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

    if (event.pointerType === 'mouse' && event.button === 1) {
      const middleAct = prefsRef.current.mouseMiddleAction ?? 'pan'
      event.preventDefault()
      if (middleAct === 'none') return
      if (middleAct === 'eyedropper') {
        sampleQuickEyedropperAt(event.clientX, event.clientY)
        return
      }
      if (middleAct === 'reset-zoom') {
        fitView()
        return
      }
      panRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
      viewportRef.current?.classList.add('panning')
      event.currentTarget.setPointerCapture(event.pointerId)
      setStatus(translateActive('msg.panning'))
      return
    }

    if (spaceRef.current) {
      const spaceAct = prefsRef.current.holdSpaceOverride ?? 'pan'
      if (spaceAct === 'eyedropper') {
        sampleQuickEyedropperAt(event.clientX, event.clientY)
        return
      }
      if (spaceAct === 'zoom-drag') {
        const bounds = viewportRef.current?.getBoundingClientRect()
        zoomDragRef.current = {
          pointerId: event.pointerId,
          lastY: event.clientY,
          anchorX: bounds ? event.clientX - bounds.left : event.clientX,
          anchorY: bounds ? event.clientY - bounds.top : event.clientY,
        }
        event.currentTarget.setPointerCapture(event.pointerId)
        return
      }
      if (spaceAct === 'pan') {
        panRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
        viewportRef.current?.classList.add('panning')
        event.currentTarget.setPointerCapture(event.pointerId)
        setStatus(translateActive('msg.panning'))
        return
      }
    }

    const isMouseRightErase =
      event.pointerType === 'mouse' &&
      event.button === 2 &&
      !event.shiftKey &&
      prefsRef.current.mouseRightAction === 'erase'

    if (event.pointerType === 'mouse' && event.button !== 0 && !isMouseRightErase) return

    if (toolRef.current === 'pan' && !isMouseRightErase) {
      panRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
      viewportRef.current?.classList.add('panning')
      event.currentTarget.setPointerCapture(event.pointerId)
      setStatus(translateActive('msg.panning'))
      return
    }

    const point = documentPoint(event)
    lastPointerRef.current = point
    setPointer(point)
    commitSelectionNudgeSession?.()
    if (lineCurveSessionRef.current !== null && !curveHandleDragRef.current) {
      commitLineCurveSession()
      return
    }
    if (transformSessionRef.current !== null && !transformDragRef.current) {
      const tr = transformSessionRef.current
      if (
        pointHitsTransformedSelection(
          point,
          tr.selection.rect,
          tr.dx,
          tr.dy,
          tr.scaleX,
          tr.scaleY,
          tr.rotationDeg,
        )
      ) {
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
    if (floatingPasteSessionRef?.current != null && !floatingPasteDragRef?.current) {
      const fp = floatingPasteSessionRef.current
      const fpRect: SelectionRect = {
        x: fp.destX,
        y: fp.destY,
        width: Math.max(1, fp.clipboard.width),
        height: Math.max(1, fp.clipboard.height),
      }
      if (
        toolRef.current === 'move' ||
        pointHitsTransformedSelection(
          point,
          fpRect,
          fp.dx,
          fp.dy,
          fp.scaleX,
          fp.scaleY,
          fp.rotationDeg,
        )
      ) {
        if (floatingPasteDragRef) {
          floatingPasteDragRef.current = {
            kind: 'move',
            startDoc: point,
            startDestX: fp.destX,
            startDestY: fp.destY,
            startDx: fp.dx,
            startDy: fp.dy,
            startScaleX: fp.scaleX,
            startScaleY: fp.scaleY,
            startRot: fp.rotationDeg,
            startCorners: fp.perspectiveCorners,
          }
        }
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // pointer capture fallback
        }
        return
      }
      commitFloatingPasteSession?.()
      return
    }
    const canDragInsideSelection =
      toolRef.current === 'selection' &&
      selectionModeRef.current === 'replace' &&
      selectionRef.current !== null &&
      polygonDraftRef.current.length === 0 &&
      event.pointerType !== 'touch' &&
      !event.ctrlKey &&
      !event.metaKey &&
      isPointInEditorSelection(selectionRef.current, point)

    const isOutOfCanvasMarqueeStart =
      toolRef.current === 'selection' &&
      (selectionTypeRef.current === 'box' ||
        selectionTypeRef.current === 'ellipse' ||
        selectionTypeRef.current === 'lasso')

    if (
      !pixelInsideDocument(documentModel, point) &&
      toolRef.current !== 'move' &&
      !canDragInsideSelection &&
      !isOutOfCanvasMarqueeStart
    ) {
      if (toolRef.current === 'selection' && selectionModeRef.current === 'replace') {
        setSelection(null)
      }
      setStatus(translateActive('msg.pointerOutside'))
      return
    }

    if (linePolylineSessionRef.current !== null) {
      const poly = linePolylineSessionRef.current
      const lastVertex = poly.vertices[poly.vertices.length - 1]!
      const snappedPt = snapPolylineTarget(lastVertex, point, poly.colorDocument)
      if (event.detail >= 2) {
        commitLinePolylineSession()
        return
      }
      if (snappedPt.x === lastVertex.x && snappedPt.y === lastVertex.y) {
        if (poly.vertices.length >= 3) {
          commitLinePolylineSession()
        } else {
          polylineActiveDragRef.current = true
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.setPointerCapture(event.pointerId)
          }
        }
        return
      }
      appendLinePolylineVertex(snappedPt)
      polylineActiveDragRef.current = true
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      return
    }

    const activeTileLayer = documentModel.layers[snapshot.activeLayerId]
    if (
      activeTileLayer?.kind === 'tilemap' &&
      activeTileLayer.tilemapConfig !== undefined &&
      tileToolModeRef.current !== 'pixel' &&
      (toolRef.current === 'brush' ||
        toolRef.current === 'eraser' ||
        toolRef.current === 'fill' ||
        toolRef.current === 'eyedropper')
    ) {
      const cel = findActiveCel(historyRef.current.present)
      if (cel !== null && (cel.buffer.kind === 'indexed8' || cel.buffer.kind === 'rgba8')) {
        const cfg = activeTileLayer.tilemapConfig
        const gx = Math.floor(point.x / cfg.tileWidth)
        const gy = Math.floor(point.y / cfg.tileHeight)
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(documentModel, cel)
        const mode = tileToolModeRef.current
        if (mode === 'tile-eyedropper') {
          if (event.pointerType === 'touch') {
            pendingTouchTapRef.current = { kind: 'tile-eyedropper', point }
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.setPointerCapture(event.pointerId)
            }
            return
          }
          const picked = extractExtractedTileAtGrid(
            working,
            width,
            height,
            gx,
            gy,
            cfg.tileWidth,
            cfg.tileHeight,
            documentModel,
          )
          setActiveTile(picked)
          setSelectedTileIds([picked.id])
          setTileToolMode('tile-brush')
          notify(translateActive('msg.pickedTile', { x: gx, y: gy }))
          return
        }
        if (mode === 'tile-eraser') {
          const changed = eraseTileInWorking(
            working,
            documentModel,
            gx,
            gy,
            cfg.tileWidth,
            cfg.tileHeight,
          )
          tileDragLastCellRef.current = `${gx},${gy}`
          tileDragLastCoordsRef.current = { gx, gy }
          tileStrokeSessionRef.current = {
            layerId: snapshot.activeLayerId,
            celId: cel.id,
            working,
            preservedOffCanvas,
            changed,
            mode,
            assignments: [{ gx, gy, tileIndex: UNASSIGNED_TILE_INDEX }],
          }
          if (changed) {
            const comp = createStrokeCompositor(
              documentModel,
              snapshot.activeLayerId,
              working,
              documentModel.palette,
              { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
            )
            renderCompositeToCanvas(comp.renderPreview())
          }
          event.currentTarget.setPointerCapture(event.pointerId)
          return
        }
        const effectiveTiles = resolveLayerTilesForPlacement(snapshot.activeLayerId)
        if (mode === 'tile-brush' && (activeTileRef.current !== null || effectiveTiles.length > 0)) {
          syncPlacementStepCounter()
          const candidateTiles = resolveSelectedTilesForPlacement(
            effectiveTiles,
            selectedTileIdsRef.current,
            activeTileRef.current ?? effectiveTiles[0] ?? null,
          )
          if (candidateTiles.length === 0) return
          const tileIndices = candidateTiles.map((_, idx) => idx)
          const pickedIdx = selectTileForPlacement(
            tileIndices,
            tilePlacementModeRef.current,
            tileStepCounterRef.current,
            gx,
            gy,
          )
          tileStepCounterRef.current += 1
          const chosenTile =
            (pickedIdx !== null ? candidateTiles[pickedIdx] : activeTileRef.current) ??
            activeTileRef.current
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
          tileDragLastCoordsRef.current = { gx, gy }
          tileStrokeSessionRef.current = {
            layerId: snapshot.activeLayerId,
            celId: cel.id,
            working,
            preservedOffCanvas,
            changed,
            mode,
            assignments:
              chosenTile?.tileIndex !== undefined
                ? [{ gx, gy, tileIndex: chosenTile.tileIndex }]
                : [],
          }
          if (changed) {
            const comp = createStrokeCompositor(
              documentModel,
              snapshot.activeLayerId,
              working,
              documentModel.palette,
              { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
            )
            renderCompositeToCanvas(comp.renderPreview())
          }
          event.currentTarget.setPointerCapture(event.pointerId)
          return
        }
        if (mode === 'tile-bucket' && (activeTileRef.current !== null || effectiveTiles.length > 0)) {
          if (event.pointerType === 'touch') {
            pendingTouchTapRef.current = { kind: 'tile-bucket', point }
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.setPointerCapture(event.pointerId)
            }
            return
          }
          syncPlacementStepCounter()
          const candidateTiles = resolveSelectedTilesForPlacement(
            effectiveTiles,
            selectedTileIdsRef.current,
            activeTileRef.current ?? effectiveTiles[0] ?? null,
          )
          if (candidateTiles.length === 0) return
          const fillRes = floodFillTileGridWithPlacement(
            working,
            documentModel,
            gx,
            gy,
            cfg.tileWidth,
            cfg.tileHeight,
            candidateTiles,
            tilePlacementModeRef.current,
            tileStepCounterRef.current,
          )
          tileStepCounterRef.current += fillRes.stepsUsed
          if (fillRes.changed) {
            let nextDoc = syncLinkedCelBuffer(documentModel, cel.id, commitWorkingBuffer(working), {
              offsetX: 0,
              offsetY: 0,
              offCanvasPixels: preservedOffCanvas,
            })
            const tileAssignments = fillRes.placedCells
              .filter((c): c is { gx: number; gy: number; tileIndex: number } => c.tileIndex !== undefined)
            nextDoc = applyTilemapCellAssignments(nextDoc, snapshot.activeLayerId, cel.id, tileAssignments)
            commitDocument(nextDoc, translateActive('msg.tileFloodFill', { x: gx, y: gy }), { countAsStroke: true })
          }
          return
        }
      }
    }

    const altOverride = prefsRef.current.holdAltOverride ?? 'eyedropper'
    const isMouseAltModifier =
      event.pointerType === 'mouse' &&
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey

    const isTempAltEyedropper =
      isMouseAltModifier &&
      altOverride === 'eyedropper' &&
      toolSupportsAltEyedropper(toolRef.current)

    if (toolRef.current === 'eyedropper' || isTempAltEyedropper) {
      if (event.pointerType === 'touch' && !isTempAltEyedropper) {
        pendingTouchTapRef.current = { kind: 'eyedropper', point }
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        return
      }
      const samplingMode = eyedropperSamplingModeRef?.current ?? 'composite'
      const sampled = sampleColorAtPoint(documentModel, snapshot.activeLayerId, point, samplingMode)
      if (sampled === null || sampled.a === 0) {
        setStatus(translateActive('msg.noOpaquePixelSample'))
        return
      }
      const color = colorToHex(sampled)
      selectColor(color)
      if (documentModel.colorMode === 'rgba8') setActiveAlpha(sampled.a)
      setStatus(
        translateActive(
          samplingMode === 'current-layer' ? 'msg.sampledFromLayer' : 'msg.sampledFromComposite',
          { hex: color },
        ),
      )
      if (!isTempAltEyedropper && prefsRef.current.returnAfterEyedropper) {
        setTool(previousTool)
      }
      return
    }

    if (toolRef.current === 'fill') {
      if (bucketOptionsRef.current.fillMode === 'solid') {
        if (event.pointerType === 'touch') {
          pendingTouchTapRef.current = { kind: 'fill', point }
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          return
        }
        performBucketFillAt(point, point, activeColor)
      } else {
        const current = historyRef.current.present
        const cel = findActiveCel(current)
        if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
          return
        }
        if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
          setStatus(translateActive('msg.layerLocked'))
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
      if (canDragInsideSelection) {
        startSelectionMoveAt(point, {
          clone: event.altKey,
          startedFromSelectionTool: true,
          captureElement: event.currentTarget,
          pointerId: event.pointerId,
        })
        return
      }
      const sType = selectionTypeRef.current
      const sMode = selectionModeRef.current
      if (sType === 'wand') {
        if (event.pointerType === 'touch') {
          pendingTouchTapRef.current = { kind: 'wand', point }
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          return
        }
        runMagicWandAt(point)
        return
      }

      if (sType === 'color-range') {
        if (event.pointerType === 'touch') {
          pendingTouchTapRef.current = { kind: 'color-range', point }
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          return
        }
        runColorRangeAt(point)
        return
      }

      if (sType === 'polygon') {
        const polyPt = snapSelectionPointIfGridEnabled(point)
        const currentPts = polygonDraftRef.current
        const closeThreshold = Math.max(1.25, Math.min(8, 10 / Math.max(1, zoomRef.current)))
        if (
          currentPts.length >= 3 &&
          Math.hypot(polyPt.x - currentPts[0]!.x, polyPt.y - currentPts[0]!.y) <= closeThreshold
        ) {
          if (event.pointerType === 'touch') {
            pendingTouchTapRef.current = { kind: 'polygon-close', point: polyPt }
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.setPointerCapture(event.pointerId)
            }
            return
          }
          commitPolygonSelection(currentPts)
          return
        }
        if (event.pointerType === 'touch') {
          touchPolygonPreCountRef.current = currentPts.length
        }
        const nextPts = [...currentPts, polyPt]
        polygonDraftRef.current = nextPts
        polygonDraggingVertexRef.current = true
        setPolygonDraft(nextPts)
        setPolygonHover(polyPt)
        setStatus(
          nextPts.length >= 3
            ? translateActive('msg.polygonReadyHint', { count: nextPts.length })
            : translateActive('msg.polygonTapCorners', { count: nextPts.length }),
        )
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        return
      }

      const selStartPt =
        sType === 'box' || sType === 'ellipse' ? snapSelectionPointIfGridEnabled(point) : point
      hadSelectionBeforeDownRef.current = selectionRef.current !== null
      selectionMovedRef.current = false
      selectionStartRef.current = selStartPt
      lassoPointsRef.current = [selStartPt]
      baseSelectionRef.current = selectionRef.current
      if (!hadSelectionBeforeDownRef.current) {
        const initialMask = createSelectionMaskFromShape(sType, [selStartPt], width, height)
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
        setStatus(translateActive('msg.layerLocked'))
        return
      }
      const activeLayerNode = current.document.layers[current.activeLayerId]
      const selectionSnapshot = selectionRef.current
      if (activeLayerNode?.kind === 'group' && selectionSnapshot === null) {
        const groupLeaves = collectGroupLeafLayerIds(
          current.document.layers,
          current.activeLayerId,
        )
        if (groupLeaves.length === 0) {
          setStatus(translateActive('msg.groupEmptyMove'))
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
      if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
        return
      }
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
    const downPressure = computeNormalizedPointerPressure(event.pointerType, event.pressure)
    const isAltErase = isMouseAltModifier && altOverride === 'erase'
    const isAltSwapColor = isMouseAltModifier && altOverride === 'swap-color'
    if (isAltSwapColor) {
      onSwapColors?.()
    }
    if (isMouseRightErase || isAltErase) {
      const savedTool = toolRef.current
      toolRef.current = 'eraser'
      beginStroke(point, downPressure)
      toolRef.current = savedTool
      return
    }
    beginStroke(point, downPressure)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>): void {
    if (perspectiveDragRef.current !== null && setPerspectiveGuides) {
      const drag = perspectiveDragRef.current
      const pos = documentPosition(event)
      pendingPerspectiveDragRef.current = { drag, x: pos.x, y: pos.y }
      if (perspectiveDragRafRef.current === null) {
        perspectiveDragRafRef.current = requestAnimationFrame(flushPerspectiveDragUpdate)
      }
      return
    }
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
          notify(dx < 0 ? translateActive('msg.nextFrame') : translateActive('msg.prevFrame'))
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

    const zoomDrag = zoomDragRef.current
    if (zoomDrag !== null && zoomDrag.pointerId === event.pointerId) {
      const dy = event.clientY - zoomDrag.lastY
      zoomDrag.lastY = event.clientY
      if (Math.abs(dy) >= 1) {
        const factor = Math.exp(-dy * 0.01)
        zoomAt(zoomDrag.anchorX, zoomDrag.anchorY, factor)
      }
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
      const handleRawPt = isAnySnapActive(lineCurveSessionRef.current.colorDocument)
        ? snapPointWithGuides(point, lineCurveSessionRef.current.colorDocument)
        : point
      const clampedPt = {
        x: Math.max(-width, Math.min(width * 2, handleRawPt.x)),
        y: Math.max(-height, Math.min(height * 2, handleRawPt.y)),
      }
      if (
        clampedPt.x !== lineCurveSessionRef.current[which].x ||
        clampedPt.y !== lineCurveSessionRef.current[which].y
      ) {
        const nextCurve: LineCurveSession = {
          ...lineCurveSessionRef.current,
          [which]: clampedPt,
        }
        lineCurveSessionRef.current = nextCurve
        setLineCurveSession(nextCurve)
        redrawLineCurveSession(nextCurve)
      }
      return
    }

    if (linePolylineSessionRef.current !== null) {
      const poly = linePolylineSessionRef.current
      const inside = pixelInsideDocument(poly.colorDocument, point)
      if (polylineActiveDragRef.current && poly.vertices.length >= 2) {
        const anchor = poly.vertices[poly.vertices.length - 2]!
        const snappedPt = snapPolylineTarget(anchor, point, poly.colorDocument)
        const prevTip = poly.vertices[poly.vertices.length - 1]!
        if (snappedPt.x !== prevTip.x || snappedPt.y !== prevTip.y) {
          const nextPoly: LinePolylineSession = {
            ...poly,
            vertices: [...poly.vertices.slice(0, -1), snappedPt],
            hoverEnd: null,
          }
          linePolylineSessionRef.current = nextPoly
          setLinePolylineSession(nextPoly)
          redrawLinePolylineSession(nextPoly)
        }
        return
      }
      const anchor = poly.vertices[poly.vertices.length - 1]!
      const nextHover = inside ? snapPolylineTarget(anchor, point, poly.colorDocument) : null
      if (
        (nextHover === null && poly.hoverEnd !== null) ||
        (nextHover !== null &&
          (poly.hoverEnd === null ||
            poly.hoverEnd.x !== nextHover.x ||
            poly.hoverEnd.y !== nextHover.y))
      ) {
        const nextPoly: LinePolylineSession = {
          ...poly,
          hoverEnd: nextHover,
        }
        linePolylineSessionRef.current = nextPoly
        setLinePolylineSession(nextPoly)
        redrawLinePolylineSession(nextPoly)
      }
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
        let nextDx = td.startDx + dxDoc
        let nextDy = td.startDy + dyDoc
        if (isAnySnapActive(documentModel)) {
          const snappedCorner = snapPointWithGuides(
            { x: rect.x + nextDx, y: rect.y + nextDy },
            documentModel,
          )
          nextDx = snappedCorner.x - rect.x
          nextDy = snappedCorner.y - rect.y
        }
        updateTransformSession((s) => ({
          ...s,
          dx: nextDx,
          dy: nextDy,
        }))
      } else if (td.kind === 'rotate') {
        const pivotNorm = event.altKey
          ? { px: 0, py: 0 }
          : resolveTransformPivotNorm(tr.pivot, 'rotate')
        const startCx = rect.x + rw / 2 + td.startDx
        const startCy = rect.y + rh / 2 + td.startDy
        const pivotPt = computePivotWorldPoint({
          centerX: startCx,
          centerY: startCy,
          width: rw,
          height: rh,
          scaleX: td.startScaleX,
          scaleY: td.startScaleY,
          rotationDeg: td.startRot,
          pivotNormX: pivotNorm.px,
          pivotNormY: pivotNorm.py,
        })
        const startAng = Math.atan2(td.startDoc.y - pivotPt.y, td.startDoc.x - pivotPt.x)
        const curAng = Math.atan2(point.y - pivotPt.y, point.x - pivotPt.x)
        let deg = td.startRot + ((curAng - startAng) * 180) / Math.PI
        if (event.shiftKey || shiftKeyRef.current) deg = Math.round(deg / 15) * 15
        const nextRotDeg = Math.round(deg)
        const rotShift = computePivotRotationOffset({
          width: rw,
          height: rh,
          scaleX: td.startScaleX,
          scaleY: td.startScaleY,
          startRotDeg: td.startRot,
          nextRotDeg,
          pivotNormX: pivotNorm.px,
          pivotNormY: pivotNorm.py,
        })
        updateTransformSession((s) => ({
          ...s,
          rotationDeg: nextRotDeg,
          dx: td.startDx + rotShift.shiftDocX,
          dy: td.startDy + rotShift.shiftDocY,
        }))
      } else if (td.kind === 'tl' || td.kind === 'tr' || td.kind === 'br' || td.kind === 'bl') {
        const cornerKey = td.kind
        const orig = td.startCorners[cornerKey]
        const rawCorner = { x: orig.x + dxDoc, y: orig.y + dyDoc }
        const targetCorner = isAnySnapActive(documentModel)
          ? snapPointWithGuides(rawCorner, documentModel)
          : rawCorner
        updateTransformSession((s) => ({
          ...s,
          perspectiveCorners: {
            ...s.perspectiveCorners,
            [cornerKey]: targetCorner,
          },
        }))
      } else {
        const shiftLock = event.shiftKey || shiftKeyRef.current
        const pivotNorm = event.altKey
          ? { px: 0, py: 0 }
          : resolveTransformPivotNorm(tr.pivot, td.kind)
        const scaled = scaleFromTransformHandle({
          kind: td.kind,
          dxDoc,
          dyDoc,
          rotationDeg: tr.rotationDeg,
          width: rw,
          height: rh,
          startScaleX: td.startScaleX,
          startScaleY: td.startScaleY,
          shiftLock,
          pivotNormX: pivotNorm.px,
          pivotNormY: pivotNorm.py,
        })
        updateTransformSession((s) => ({
          ...s,
          scaleX: scaled.scaleX,
          scaleY: scaled.scaleY,
          dx: td.startDx + scaled.shiftDocX,
          dy: td.startDy + scaled.shiftDocY,
        }))
      }
      return
    }

    if (floatingPasteDragRef?.current != null && floatingPasteSessionRef?.current != null) {
      const fd = floatingPasteDragRef.current
      const fp = floatingPasteSessionRef.current
      const dxDoc = point.x - fd.startDoc.x
      const dyDoc = point.y - fd.startDoc.y
      const rw = Math.max(1, fp.clipboard.width)
      const rh = Math.max(1, fp.clipboard.height)
      if (fd.kind === 'move') {
        let nextX = Math.round(fd.startDestX + dxDoc)
        let nextY = Math.round(fd.startDestY + dyDoc)
        if (isAnySnapActive(documentModel)) {
          const snappedCorner = snapPointWithGuides({ x: nextX, y: nextY }, documentModel)
          nextX = Math.round(snappedCorner.x)
          nextY = Math.round(snappedCorner.y)
        }
        moveFloatingPasteSession?.(nextX, nextY)
      } else if (fd.kind === 'rotate') {
        const pivotNorm = event.altKey
          ? { px: 0, py: 0 }
          : resolveTransformPivotNorm(fp.pivot, 'rotate')
        const startCx = fp.destX + rw / 2 + fd.startDx
        const startCy = fp.destY + rh / 2 + fd.startDy
        const pivotPt = computePivotWorldPoint({
          centerX: startCx,
          centerY: startCy,
          width: rw,
          height: rh,
          scaleX: fd.startScaleX,
          scaleY: fd.startScaleY,
          rotationDeg: fd.startRot,
          pivotNormX: pivotNorm.px,
          pivotNormY: pivotNorm.py,
        })
        const startAng = Math.atan2(fd.startDoc.y - pivotPt.y, fd.startDoc.x - pivotPt.x)
        const curAng = Math.atan2(point.y - pivotPt.y, point.x - pivotPt.x)
        let deg = fd.startRot + ((curAng - startAng) * 180) / Math.PI
        if (event.shiftKey || shiftKeyRef.current) deg = Math.round(deg / 15) * 15
        const nextRotDeg = Math.round(deg)
        const rotShift = computePivotRotationOffset({
          width: rw,
          height: rh,
          scaleX: fd.startScaleX,
          scaleY: fd.startScaleY,
          startRotDeg: fd.startRot,
          nextRotDeg,
          pivotNormX: pivotNorm.px,
          pivotNormY: pivotNorm.py,
        })
        updateFloatingPasteSession?.((s) => ({
          ...s,
          rotationDeg: nextRotDeg,
          dx: fd.startDx + rotShift.shiftDocX,
          dy: fd.startDy + rotShift.shiftDocY,
        }))
      } else if (fd.kind === 'tl' || fd.kind === 'tr' || fd.kind === 'br' || fd.kind === 'bl') {
        const cornerKey = fd.kind
        const orig = fd.startCorners[cornerKey]
        const rawCorner = { x: orig.x + dxDoc, y: orig.y + dyDoc }
        const targetCorner = isAnySnapActive(documentModel)
          ? snapPointWithGuides(rawCorner, documentModel)
          : rawCorner
        updateFloatingPasteSession?.((s) => ({
          ...s,
          perspectiveCorners: {
            ...s.perspectiveCorners,
            [cornerKey]: targetCorner,
          },
        }))
      } else {
        const shiftLock = event.shiftKey || shiftKeyRef.current
        const pivotNorm = event.altKey
          ? { px: 0, py: 0 }
          : resolveTransformPivotNorm(fp.pivot, fd.kind)
        const scaled = scaleFromTransformHandle({
          kind: fd.kind,
          dxDoc,
          dyDoc,
          rotationDeg: fp.rotationDeg,
          width: rw,
          height: rh,
          startScaleX: fd.startScaleX,
          startScaleY: fd.startScaleY,
          shiftLock,
          pivotNormX: pivotNorm.px,
          pivotNormY: pivotNorm.py,
        })
        updateFloatingPasteSession?.((s) => ({
          ...s,
          scaleX: scaled.scaleX,
          scaleY: scaled.scaleY,
          dx: fd.startDx + scaled.shiftDocX,
          dy: fd.startDy + scaled.shiftDocY,
        }))
      }
      return
    }

    if (tileStrokeSessionRef.current !== null) {
      const ts = tileStrokeSessionRef.current
      const tileLayer = documentModel.layers[ts.layerId]
      const cfg = tileLayer?.tilemapConfig
      if (cfg !== undefined && pixelInsideDocument(documentModel, point)) {
        const gx = Math.floor(point.x / cfg.tileWidth)
        const gy = Math.floor(point.y / cfg.tileHeight)
        const cellKey = `${gx},${gy}`
        if (tileDragLastCellRef.current !== cellKey) {
          const prevCoords = tileDragLastCoordsRef.current
          const cellsToVisit =
            prevCoords !== null ? stepTileGridCells(prevCoords.gx, prevCoords.gy, gx, gy) : [{ gx, gy }]
          tileDragLastCellRef.current = cellKey
          tileDragLastCoordsRef.current = { gx, gy }
          let stepChanged = false
          const effectiveTiles = resolveLayerTilesForPlacement(ts.layerId)
          for (const cell of cellsToVisit) {
            if (ts.mode === 'tile-eraser') {
              if (
                eraseTileInWorking(
                  ts.working,
                  documentModel,
                  cell.gx,
                  cell.gy,
                  cfg.tileWidth,
                  cfg.tileHeight,
                )
              ) {
                stepChanged = true
              }
              ts.assignments.push({ gx: cell.gx, gy: cell.gy, tileIndex: UNASSIGNED_TILE_INDEX })
            } else if (ts.mode === 'tile-brush') {
              const candidateTiles = resolveSelectedTilesForPlacement(
                effectiveTiles,
                selectedTileIdsRef.current,
                activeTileRef.current ?? effectiveTiles[0] ?? null,
              )
              if (candidateTiles.length === 0) continue
              const tileIndices = candidateTiles.map((_, idx) => idx)
              const pickedIdx = selectTileForPlacement(
                tileIndices,
                tilePlacementModeRef.current,
                tileStepCounterRef.current,
                cell.gx,
                cell.gy,
              )
              tileStepCounterRef.current += 1
              const chosenTile =
                (pickedIdx !== null ? candidateTiles[pickedIdx] : activeTileRef.current) ??
                activeTileRef.current
              if (chosenTile !== null) {
                if (
                  stampTileIntoWorking(
                    ts.working,
                    documentModel,
                    cell.gx,
                    cell.gy,
                    cfg.tileWidth,
                    cfg.tileHeight,
                    chosenTile.indices,
                    chosenTile.rgbaData,
                  )
                ) {
                  stepChanged = true
                }
                if (chosenTile.tileIndex !== undefined) {
                  ts.assignments.push({ gx: cell.gx, gy: cell.gy, tileIndex: chosenTile.tileIndex })
                }
              }
            }
          }
          if (stepChanged) {
            ts.changed = true
            const comp = createStrokeCompositor(
              documentModel,
              ts.layerId,
              ts.working,
              documentModel.palette,
              { offsetX: 0, offsetY: 0, offCanvasPixels: ts.preservedOffCanvas },
            )
            renderCompositeToCanvas(comp.renderPreview())
          }
        }
      }
      return
    }

    if (bucketDragRef.current !== null) {
      const drag = bucketDragRef.current
      const gradEnd =
        event.shiftKey || shiftKeyRef.current
          ? snapBucketGradientEndpoint(drag.origin, point)
          : point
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
      const polyPt = snapSelectionPointIfGridEnabled(point)
      const clampedPolyPt = {
        x: Math.max(0, Math.min(width - 1, polyPt.x)),
        y: Math.max(0, Math.min(height - 1, polyPt.y)),
      }
      const inside = pixelInsideDocument(documentModel, polyPt)
      setPolygonHover(inside || polygonDraggingVertexRef.current ? clampedPolyPt : null)
      if (polygonDraggingVertexRef.current && polygonDraftRef.current.length > 0) {
        const updated = [...polygonDraftRef.current.slice(0, -1), clampedPolyPt]
        polygonDraftRef.current = updated
        setPolygonDraft(updated)
      }
      return
    }

    if (selectionStartRef.current !== null) {
      const sType = selectionTypeRef.current
      const sMode = selectionModeRef.current
      const shapePt =
        sType === 'box' || sType === 'ellipse' ? snapSelectionPointIfGridEnabled(point) : point
      if (shapePt.x !== selectionStartRef.current.x || shapePt.y !== selectionStartRef.current.y) {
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
      }
      if (sType === 'lasso' || sType === 'box' || sType === 'ellipse') {
        pendingSelectionDragRef.current = {
          selectionType: sType,
          selectionMode: sMode,
          shapePt,
          squareRatio: event.shiftKey || shiftKeyRef.current,
          centerOrigin: event.altKey,
          width,
          height,
        }
        if (selectionDragRafRef.current === null) {
          selectionDragRafRef.current = requestAnimationFrame(flushSelectionDragUpdate)
        }
      }
      return
    }

    if (moveSessionRef.current !== null) {
      const mv = moveSessionRef.current
      const doc = historyRef.current.present.document
      const snappedPt = isAnySnapActive(doc) ? snapPointWithGuides(point, doc) : point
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
      const pending = pendingMoveDragRef.current
      const latestDx = pending ? pending.dx : mv.lastDx
      const latestDy = pending ? pending.dy : mv.lastDy
      if (dx === latestDx && dy === latestDy) return
      pendingMoveDragRef.current = { dx, dy, width, height }
      if (moveDragRafRef.current === null) {
        moveDragRafRef.current = requestAnimationFrame(flushMoveDragUpdate)
      }
      return
    }

    if (strokeRef.current !== null) {
      // Coalesced events keep the samples the browser merged into this pointermove, so fast
      // curved strokes are not reduced to one sample per frame.
      const native = event.nativeEvent
      const coalesced =
        typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : []
      const sources: ReadonlyArray<{ clientX: number; clientY: number; pressure: number }> =
        coalesced.length > 0 ? coalesced : [event]
      const strokeSamples: StrokeSample[] = sources.map((source) => {
        const position = documentPosition(source)
        return {
          x: position.x,
          y: position.y,
          pressure: computeNormalizedPointerPressure(event.pointerType, source.pressure),
        }
      })
      continueStrokeSamples(strokeSamples)

      const activeStroke = strokeRef.current
      if (
        activeStroke !== null &&
        activeStroke.tool === 'line' &&
        !lineCurveModeRef.current &&
        (prefsRef.current.quickShapeHoldLine ?? true) &&
        linePolylineSessionRef.current === null
      ) {
        if (
          activeStroke.last.x === activeStroke.origin.x &&
          activeStroke.last.y === activeStroke.origin.y
        ) {
          clearQuickShapeHoldTimer()
        } else if (
          quickShapeHoldRef.current === null ||
          quickShapeHoldRef.current.pointerId !== event.pointerId ||
          Math.hypot(
            event.clientX - quickShapeHoldRef.current.anchorClient.x,
            event.clientY - quickShapeHoldRef.current.anchorClient.y,
          ) > QUICK_SHAPE_MOVE_TOLERANCE_PX
        ) {
          scheduleQuickShapeHold(event.pointerId, event.clientX, event.clientY)
        }
      } else {
        clearQuickShapeHoldTimer()
      }
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>, cancelled: boolean): void {
    clearQuickShapeHoldTimer()
    if (curveHandleDragRef.current !== null) {
      curveHandleDragRef.current = null
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
      } catch {
        // pointer capture fallback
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

    if (floatingPasteDragRef?.current != null) {
      floatingPasteDragRef.current = null
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
      } catch {
        // pointer capture fallback
      }
      return
    }

    if (tileStrokeSessionRef.current !== null) {
      const ts = tileStrokeSessionRef.current
      tileStrokeSessionRef.current = null
      tileDragLastCellRef.current = null
      tileDragLastCoordsRef.current = null
      if (!cancelled && ts.changed) {
        let nextDoc = syncLinkedCelBuffer(documentModel, ts.celId, commitWorkingBuffer(ts.working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: ts.preservedOffCanvas,
        })
        nextDoc = applyTilemapCellAssignments(nextDoc, ts.layerId, ts.celId, ts.assignments)
        commitDocument(
          nextDoc,
          ts.mode === 'tile-eraser'
            ? translateActive('msg.eraseTiles')
            : translateActive('msg.paintTiles'),
          {
            countAsStroke: true,
          },
        )
      } else if (cancelled) {
        renderCompositeToCanvas(composite)
      }
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    if (perspectiveDragRef.current !== null) {
      if (!cancelled) {
        flushPerspectiveDragUpdate()
      } else {
        if (perspectiveDragRafRef.current !== null) {
          cancelAnimationFrame(perspectiveDragRafRef.current)
          perspectiveDragRafRef.current = null
        }
        pendingPerspectiveDragRef.current = null
      }
      perspectiveDragRef.current = null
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
      if (touchesRef.current.size < 2 && gestureRef.current !== null) {
        gestureRef.current = null
        if (applyImmediateZoomPan) {
          applyImmediateZoomPan(zoomRef.current, panStateRef.current)
        } else {
          setPan(panStateRef.current)
        }
      }
      if (touchesRef.current.size < 3 && threeFingerSlideRef.current !== null) {
        threeFingerSlideRef.current = null
      }

      let completedSingleTouchTap = false
      if (touchesRef.current.size === 0 && touchTapStateRef.current !== null) {
        touchPolygonPreCountRef.current = null
        const st = touchTapStateRef.current
        clearTouchTimers()
        touchTapStateRef.current = null
        const elapsed = performance.now() - st.startTime
        completedSingleTouchTap = !cancelled && !st.moved && !st.holdTriggered && st.maxCount === 1
        if (!cancelled && !st.moved && !st.holdTriggered && elapsed < 360) {
          if (st.maxCount === 2) {
            pendingTouchTapRef.current = null
            handleUndo()
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            return
          }
          if (st.maxCount === 3) {
            pendingTouchTapRef.current = null
            handleRedo()
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            return
          }
          if (st.maxCount === 4) {
            pendingTouchTapRef.current = null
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
              if (linePolylineSessionRef.current !== null) {
                commitLinePolylineSession()
              } else if (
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

      if (pendingTouchTapRef.current !== null) {
        const pendingTap = pendingTouchTapRef.current
        pendingTouchTapRef.current = null
        if (completedSingleTouchTap && touchesRef.current.size === 0) {
          const tapPt = pendingTap.point
          if (pendingTap.kind === 'eyedropper') {
            const samplingMode = eyedropperSamplingModeRef?.current ?? 'composite'
            const sampled = sampleColorAtPoint(
              documentModel,
              snapshot.activeLayerId,
              tapPt,
              samplingMode,
            )
            if (sampled === null || sampled.a === 0) {
              setStatus(translateActive('msg.noOpaquePixelSample'))
            } else {
              const color = colorToHex(sampled)
              selectColor(color)
              if (documentModel.colorMode === 'rgba8') setActiveAlpha(sampled.a)
              setStatus(
                translateActive(
                  samplingMode === 'current-layer'
                    ? 'msg.sampledFromLayer'
                    : 'msg.sampledFromComposite',
                  { hex: color },
                ),
              )
              if (prefsRef.current.returnAfterEyedropper) {
                setTool(previousTool)
              }
            }
          } else if (pendingTap.kind === 'fill') {
            performBucketFillAt(tapPt, tapPt, activeColor)
          } else if (pendingTap.kind === 'wand') {
            runMagicWandAt(tapPt)
          } else if (pendingTap.kind === 'color-range') {
            runColorRangeAt(tapPt)
          } else if (pendingTap.kind === 'polygon-close') {
            commitPolygonSelection(polygonDraftRef.current)
          } else if (pendingTap.kind === 'tile-eyedropper' || pendingTap.kind === 'tile-bucket') {
            const tileLayer = documentModel.layers[snapshot.activeLayerId]
            const cfg = tileLayer?.tilemapConfig
            const cel = findActiveCel(historyRef.current.present)
            if (
              cfg !== undefined &&
              cel !== null &&
              (cel.buffer.kind === 'indexed8' || cel.buffer.kind === 'rgba8')
            ) {
              const gx = Math.floor(tapPt.x / cfg.tileWidth)
              const gy = Math.floor(tapPt.y / cfg.tileHeight)
              const { working, preservedOffCanvas } = materializeCelForCanvasEdit(documentModel, cel)
              if (pendingTap.kind === 'tile-eyedropper') {
                const picked = extractExtractedTileAtGrid(
                  working,
                  width,
                  height,
                  gx,
                  gy,
                  cfg.tileWidth,
                  cfg.tileHeight,
                  documentModel,
                )
                setActiveTile(picked)
                setSelectedTileIds([picked.id])
                setTileToolMode('tile-brush')
                notify(translateActive('msg.pickedTile', { x: gx, y: gy }))
              } else {
                const effectiveTiles = resolveLayerTilesForPlacement(snapshot.activeLayerId)
                syncPlacementStepCounter()
                const candidateTiles = resolveSelectedTilesForPlacement(
                  effectiveTiles,
                  selectedTileIdsRef.current,
                  activeTileRef.current ?? effectiveTiles[0] ?? null,
                )
                if (candidateTiles.length > 0) {
                  const fillRes = floodFillTileGridWithPlacement(
                    working,
                    documentModel,
                    gx,
                    gy,
                    cfg.tileWidth,
                    cfg.tileHeight,
                    candidateTiles,
                    tilePlacementModeRef.current,
                    tileStepCounterRef.current,
                  )
                  tileStepCounterRef.current += fillRes.stepsUsed
                  if (fillRes.changed) {
                    let nextDoc = syncLinkedCelBuffer(
                      documentModel,
                      cel.id,
                      commitWorkingBuffer(working),
                      {
                        offsetX: 0,
                        offsetY: 0,
                        offCanvasPixels: preservedOffCanvas,
                      },
                    )
                    const tileAssignments = fillRes.placedCells.filter(
                      (c): c is { gx: number; gy: number; tileIndex: number } =>
                        c.tileIndex !== undefined,
                    )
                    nextDoc = applyTilemapCellAssignments(
                      nextDoc,
                      snapshot.activeLayerId,
                      cel.id,
                      tileAssignments,
                    )
                    commitDocument(nextDoc, translateActive('msg.tileFloodFill', { x: gx, y: gy }), {
                      countAsStroke: true,
                    })
                  }
                }
              }
            }
          }
        }
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
        return
      }
    }

    const zoomDrag = zoomDragRef.current
    if (zoomDrag !== null && zoomDrag.pointerId === event.pointerId) {
      zoomDragRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      return
    }

    const panning = panRef.current
    if (panning !== null && panning.pointerId === event.pointerId) {
      panRef.current = null
      viewportRef.current?.classList.remove('panning')
      setPan(panStateRef.current)
      setStatus(cancelled ? translateActive('msg.panCancelled') : translateActive('msg.ready'))
    }

    if (bucketDragRef.current !== null) {
      const drag = bucketDragRef.current
      bucketDragRef.current = null
      setBucketDragLine(null)
      if (!cancelled) {
        performBucketFillAt(drag.origin, drag.last, activeColor)
      } else if (canvasRef.current !== null) {
        drawEditorCanvas(
          canvasRef.current,
          composite,
          width,
          height,
          renderedZoomRef.current,
          getCanvasRenderOptions(),
        )
      }
    }

    if (polygonDraggingVertexRef.current) {
      polygonDraggingVertexRef.current = false
    }

    if (polylineActiveDragRef.current) {
      polylineActiveDragRef.current = false
      if (cancelled && linePolylineSessionRef.current !== null) {
        cancelLinePolylineSession()
      }
    }

    if (selectionStartRef.current !== null) {
      if (!cancelled) {
        const sType = selectionTypeRef.current
        const upPtRaw = documentPoint(event)
        const upPt =
          sType === 'box' || sType === 'ellipse' ? snapSelectionPointIfGridEnabled(upPtRaw) : upPtRaw
        if (
          upPt.x !== selectionStartRef.current.x ||
          upPt.y !== selectionStartRef.current.y
        ) {
          selectionMovedRef.current = true
        }
        if (sType === 'lasso' && selectionMovedRef.current) {
          const last = lassoPointsRef.current[lassoPointsRef.current.length - 1] ?? selectionStartRef.current
          for (const p of linePoints(last, upPt)) {
            const prev = lassoPointsRef.current[lassoPointsRef.current.length - 1]
            if (prev === undefined || prev.x !== p.x || prev.y !== p.y) {
              lassoPointsRef.current.push(p)
            }
          }
          pendingSelectionDragRef.current = {
            selectionType: sType,
            selectionMode: selectionModeRef.current,
            shapePt: upPt,
            squareRatio: false,
            centerOrigin: false,
            width,
            height,
          }
        } else if ((sType === 'box' || sType === 'ellipse') && selectionMovedRef.current) {
          pendingSelectionDragRef.current = {
            selectionType: sType,
            selectionMode: selectionModeRef.current,
            shapePt: upPt,
            squareRatio: event.shiftKey || shiftKeyRef.current,
            centerOrigin: event.altKey,
            width,
            height,
          }
        }
        flushSelectionDragUpdate()
      } else {
        cancelSelectionDragRaf()
      }
      const origin = selectionStartRef.current
      const prevBase = baseSelectionRef.current
      const didMove = selectionMovedRef.current
      const wasTapWithActiveSelection =
        !cancelled && !selectionMovedRef.current && hadSelectionBeforeDownRef.current
      const wasTapWithoutSelection =
        !cancelled && !selectionMovedRef.current && !hadSelectionBeforeDownRef.current
      selectionStartRef.current = null
      lassoPointsRef.current = []
      baseSelectionRef.current = null
      hadSelectionBeforeDownRef.current = false
      selectionMovedRef.current = false

      if (cancelled) {
        if (didMove) {
          setSelection(prevBase)
        }
        setStatus(translateActive('msg.ready'))
      } else if (wasTapWithActiveSelection && selectionModeRef.current === 'replace') {
        setSelection(null)
        setStatus(translateActive('msg.selectionCleared'))
      } else {
        if (
          wasTapWithoutSelection &&
          (selectionTypeRef.current === 'box' || selectionTypeRef.current === 'ellipse')
        ) {
          const dotMask = createSelectionMaskFromShape(selectionTypeRef.current, [origin], width, height)
          const nextSel = combineEditorSelections(null, dotMask, selectionModeRef.current, width, height)
          setSelection(nextSel)
        }
        const sel = selectionRef.current
        if (sel !== null) {
          setStatus(
            translateActive('msg.selectedRect', {
              w: sel.rect.width,
              h: sel.rect.height,
              x: sel.rect.x,
              y: sel.rect.y,
            }),
          )
        } else {
          setStatus(translateActive('msg.selectionCleared'))
        }
      }
    }

    if (moveSessionRef.current !== null) {
      if (!cancelled) {
        flushMoveDragUpdate()
      } else {
        cancelMoveDragRaf()
      }
      const mv = moveSessionRef.current
      moveSessionRef.current = null
      if (cancelled) {
        if (mv.selectionSnapshot !== null) {
          setSelection(mv.selectionSnapshot)
        }
        renderCompositeToCanvas(composite)
        setStatus(translateActive('msg.moveCancelled'))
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
            translateActive('msg.moveGroup', { dx: mv.lastDx, dy: mv.lastDy }),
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
            { clone: mv.clone },
          )
          const nextSelection = shiftEditorSelectionMask(mv.selectionSnapshot, mv.lastDx, mv.lastDy)
          setSelection(nextSelection)
          commitDocument(
            syncLinkedCelBuffer(current.document, mv.celId, commitWorkingBuffer(moved.working), {
              offsetX: 0,
              offsetY: 0,
              offCanvasPixels: moved.offCanvasPixels,
            }),
            translateActive(mv.clone ? 'msg.cloneMoveSelection' : 'msg.moveSelection', {
              dx: mv.lastDx,
              dy: mv.lastDy,
            }),
            {
              beforeSelection: mv.selectionSnapshot,
              afterSelection: nextSelection,
            },
          )
        } else if (mv.celId !== null) {
          commitDocument(
            moveCelBy(current.document, mv.celId, mv.lastDx, mv.lastDy),
            translateActive('msg.moveLayer', { dx: mv.lastDx, dy: mv.lastDy }),
          )
        }
      }
    }

    if (strokeRef.current !== null) {
      if (cancelled) {
        strokeRef.current = null
        onCancelShapeDrag?.()
        const canvas = canvasRef.current
        if (canvas !== null) {
          drawEditorCanvas(
            canvas,
            composite,
            width,
            height,
            renderedZoomRef.current,
            getCanvasRenderOptions(),
          )
        }
        setStatus(translateActive('msg.strokeCancelled'))
      } else {
        finishStroke()
      }
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function startSelectionMoveAt(
    point: Point,
    options: {
      readonly clone: boolean
      readonly startedFromSelectionTool: boolean
      readonly captureElement: HTMLElement
      readonly pointerId: number
    },
  ): boolean {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus(translateActive('msg.layerLocked'))
      return false
    }
    const selectionSnapshot = selectionRef.current
    if (selectionSnapshot === null) return false
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
      return false
    }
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
      clone: options.clone,
      startedFromSelectionTool: options.startedFromSelectionTool,
    }
    try {
      if (!options.captureElement.hasPointerCapture(options.pointerId)) {
        options.captureElement.setPointerCapture(options.pointerId)
      }
    } catch {
      // pointer capture fallback
    }
    return true
  }

  function onStartSelectionMoveHandleDrag(event: ReactPointerEvent<HTMLElement>): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const vp = viewportRef.current
    if (vp === null) return
    commitSelectionNudgeSession?.()
    const point = documentPoint(event)
    lastPointerRef.current = point
    setPointer(point)
    startSelectionMoveAt(point, {
      clone: event.altKey,
      startedFromSelectionTool: true,
      captureElement: vp,
      pointerId: event.pointerId,
    })
  }

  return {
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
  }
}

export type { BrushMode }
