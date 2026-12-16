import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import type {
  FloatingPasteSession,
  LineCurveSession,
  LinePolylineSession,
  TransformPivot,
  TransformSession,
} from '../../config/workspaceDefaults'
import type { PerspectiveGuideMode, PerspectiveGuideOptions } from '../../render'
import { Icon } from '../../icons'
import { NumericInput, NumericScrubLabel } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'
import {
  selectionMaskToSvgPath,
  type BrushMode,
  type EditorSelection,
  type Point,
  type SelectionCombineMode,
  type SelectionShapeType,
  type SymmetryGroup,
  type ToolId,
} from '../../model'
import { computePivotWorldPoint, resolveTransformPivotNorm } from '../../pixquareTools'
import { computeRotatedResizeCursor, toolShowsBrushCursor } from '../../tools/toolSystem'
import type { SymmetrySegment } from '../../utils/geometry'
import {
  isLightingTool,
  type LightingToolId,
  type LightingToolOptions,
} from '../../effects/lightingTools'
import {
  clampVolumetricOnionSkinOpacity,
  DEFAULT_VOLUMETRIC_ONION_SKIN_OPACITY,
  type VolumetricCrossViewOverlay,
} from '../../volumetric/crossViewOverlay'

export type TransformDragKind =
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

const PIVOT_GRID_KEYS: readonly Exclude<TransformPivot, 'auto'>[] = [
  'nw',
  'n',
  'ne',
  'w',
  'c',
  'e',
  'sw',
  's',
  'se',
]

function TransformPivotControl({
  pivot,
  testIdPrefix,
  onChange,
}: {
  readonly pivot: TransformPivot
  readonly testIdPrefix: 'transform' | 'floating-paste'
  readonly onChange: (nextPivot: TransformPivot) => void
}) {
  return (
    <div className="transform-pivot-wrap">
      <button
        type="button"
        className={`mini-toggle ${pivot === 'auto' ? 'active' : ''}`}
        data-testid={`${testIdPrefix}-pivot-auto`}
        aria-pressed={pivot === 'auto'}
        title="Automatic transform pivot (center)"
        onClick={() => onChange('auto')}
      >
        Auto
      </button>
      <div
        className="transform-pivot-grid"
        role="group"
        data-testid={`${testIdPrefix}-pivot-grid`}
        aria-label="Transform pivot grid (9 points)"
      >
        {PIVOT_GRID_KEYS.map((pos) => (
          <button
            key={pos}
            type="button"
            className={`transform-pivot-dot ${pivot === pos ? 'active' : ''}`}
            data-testid={`${testIdPrefix}-pivot-${pos}`}
            aria-pressed={pivot === pos}
            aria-label={`Pivot ${pos.toUpperCase()}`}
            title={pos.toUpperCase()}
            onClick={() => onChange(pivot === pos ? 'auto' : pos)}
          />
        ))}
      </div>
    </div>
  )
}

const SelectionOutlineOverlay = memo(function SelectionOutlineOverlay({
  selection,
  renderedZoom,
  width,
  height,
  showMoveHandle,
  onStartSelectionMoveDrag,
}: {
  readonly selection: EditorSelection
  readonly renderedZoom: number
  readonly width: number
  readonly height: number
  readonly showMoveHandle: boolean
  readonly onStartSelectionMoveDrag?: (event: ReactPointerEvent<HTMLElement>) => void
}) {
  const t = useStudioText()
  const outlinePath = useMemo(() => selectionMaskToSvgPath(selection), [selection])

  return (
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
        <path className="selection-ants-bg" d={outlinePath} />
        <path className="selection-ants-fg" d={outlinePath} />
      </svg>
      {showMoveHandle && onStartSelectionMoveDrag !== undefined ? (
        <ClampedSelectionMoveHandle
          anchorX={(selection.rect.x + selection.rect.width / 2) * renderedZoom}
          anchorY={(selection.rect.y + selection.rect.height) * renderedZoom + 8}
          topEdgeY={selection.rect.y * renderedZoom}
          ariaLabel={t('viewport.selectionMoveHandleAria')}
          label={t('viewport.selectionMoveHandle')}
          onPointerDown={onStartSelectionMoveDrag}
        />
      ) : null}
    </>
  )
})

function ClampedTransformToolbar({
  anchorX,
  anchorY,
  topEdgeY,
  testId,
  children,
}: {
  readonly anchorX: number
  readonly anchorY: number
  readonly topEdgeY: number
  readonly testId?: string
  readonly children: ReactNode
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shift, setShift] = useState<{ readonly dx: number; readonly dy: number }>({ dx: 0, dy: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (el === null) return
    const surf = el.offsetParent as HTMLElement | null
    if (surf === null) return
    const surfRect = surf.getBoundingClientRect()
    const vp = el.closest('.viewport, .canvas-viewport') as HTMLElement | null
    const vpRect = vp?.getBoundingClientRect() ?? {
      left: 0,
      right: window.innerWidth,
      top: 0,
      bottom: window.innerHeight,
    }
    const elW = el.offsetWidth
    const elH = el.offsetHeight
    const margin = 8
    const minLeft = Math.max(margin, vpRect.left + margin)
    const maxLeft = Math.max(minLeft, Math.min(window.innerWidth - margin, vpRect.right - margin) - elW)
    const rawLeft = surfRect.left + anchorX - elW / 2
    const clampedLeft = Math.min(maxLeft, Math.max(minLeft, rawLeft))
    const nextDx = Math.round(clampedLeft - rawLeft)

    const maxBottom = Math.min(window.innerHeight - margin, vpRect.bottom - margin)
    const rawBottom = surfRect.top + anchorY + elH
    let nextDy = 0
    if (rawBottom > maxBottom) {
      const flippedTopOffset = Math.round(topEdgeY - elH - 12 - anchorY)
      if (surfRect.top + anchorY + flippedTopOffset >= Math.max(margin, vpRect.top + margin)) {
        nextDy = flippedTopOffset
      }
    }

    if (nextDx !== shift.dx || nextDy !== shift.dy) {
      setShift({ dx: nextDx, dy: nextDy })
    }
  }, [anchorX, anchorY, topEdgeY, shift.dx, shift.dy, children])

  return (
    <div
      ref={ref}
      className="transform-toolbar bevel-panel"
      data-testid={testId}
      style={{
        left: `${anchorX + shift.dx}px`,
        top: `${anchorY + shift.dy}px`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  )
}

function ClampedSelectionMoveHandle({
  anchorX,
  anchorY,
  topEdgeY,
  ariaLabel,
  label,
  onPointerDown,
}: {
  readonly anchorX: number
  readonly anchorY: number
  readonly topEdgeY: number
  readonly ariaLabel: string
  readonly label: string
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
}) {
  const ref = useRef<HTMLButtonElement | null>(null)
  const [shift, setShift] = useState<{ readonly dx: number; readonly dy: number }>({ dx: 0, dy: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (el === null) return
    const surf = el.offsetParent as HTMLElement | null
    if (surf === null) return
    const surfRect = surf.getBoundingClientRect()
    const vp = el.closest('.viewport, .canvas-viewport') as HTMLElement | null
    const vpRect = vp?.getBoundingClientRect() ?? {
      left: 0,
      right: window.innerWidth,
      top: 0,
      bottom: window.innerHeight,
    }
    const elW = el.offsetWidth
    const elH = el.offsetHeight
    const margin = 8
    const minLeft = Math.max(margin, vpRect.left + margin)
    const maxLeft = Math.max(minLeft, Math.min(window.innerWidth - margin, vpRect.right - margin) - elW)
    const rawLeft = surfRect.left + anchorX - elW / 2
    const clampedLeft = Math.min(maxLeft, Math.max(minLeft, rawLeft))
    const nextDx = Math.round(clampedLeft - rawLeft)

    const minTop = Math.max(margin, vpRect.top + margin)
    const maxBottom = Math.min(window.innerHeight - margin, vpRect.bottom - margin)
    const rawTop = surfRect.top + anchorY
    let targetTop = rawTop
    if (rawTop + elH > maxBottom) {
      const flippedTop = surfRect.top + topEdgeY - elH - 8
      if (flippedTop >= minTop) {
        targetTop = flippedTop
      } else {
        targetTop = Math.max(minTop, maxBottom - elH)
      }
    }
    const nextDy = Math.round(targetTop - rawTop)

    if (nextDx !== shift.dx || nextDy !== shift.dy) {
      setShift({ dx: nextDx, dy: nextDy })
    }
  }, [anchorX, anchorY, topEdgeY, label, shift.dx, shift.dy])

  return (
    <button
      ref={ref}
      type="button"
      className="selection-move-handle bevel-panel"
      data-testid="selection-move-handle"
      aria-label={ariaLabel}
      title={ariaLabel}
      style={{
        left: `${anchorX + shift.dx}px`,
        top: `${anchorY + shift.dy}px`,
      }}
      onPointerDown={onPointerDown}
    >
      <Icon name="move" />
      <span>{label}</span>
    </button>
  )
}

const LightingCursorOverlay = memo(function LightingCursorOverlay({
  width,
  height,
  renderedZoom,
  brushSize,
  haloColor,
  glowRadius,
  pixelated,
  fallbackPointer,
  getInitialPointer,
  subscribePointer,
}: {
  readonly width: number
  readonly height: number
  readonly renderedZoom: number
  readonly brushSize: number
  readonly haloColor: string
  readonly glowRadius: number
  readonly pixelated: boolean
  readonly fallbackPointer: Point | null
  readonly getInitialPointer?: (() => Point | null) | undefined
  readonly subscribePointer?: ((listener: (point: Point | null) => void) => () => void) | undefined
}) {
  const [pointer, setPointer] = useState<Point | null>(
    () => (getInitialPointer ? getInitialPointer() : fallbackPointer),
  )

  useEffect(() => {
    if (!subscribePointer) return
    return subscribePointer(setPointer)
  }, [subscribePointer])

  const activePointer = subscribePointer ? pointer : fallbackPointer
  if (activePointer === null) return null

  return (
    <svg
      className="lighting-cursor-overlay"
      viewBox={`0 0 ${width} ${height}`}
      data-testid="lighting-cursor-preview"
      aria-hidden="true"
    >
      <circle
        className="lighting-cursor-halo"
        cx={activePointer.x + 0.5}
        cy={activePointer.y + 0.5}
        r={Math.max(0.75, brushSize * 0.5 + glowRadius)}
        fill="none"
        stroke={haloColor}
        strokeWidth={Math.max(0.15, 0.75 / Math.max(1, renderedZoom))}
        strokeDasharray={pixelated ? '0.6 0.6' : undefined}
      />
      <circle
        className="lighting-cursor-core"
        cx={activePointer.x + 0.5}
        cy={activePointer.y + 0.5}
        r={Math.max(0.45, brushSize * 0.5)}
        fill="none"
        stroke={haloColor}
        strokeWidth={Math.max(0.15, 1 / Math.max(1, renderedZoom))}
      />
    </svg>
  )
})

const BrushCursorOverlay = memo(function BrushCursorOverlay({
  width,
  height,
  tool,
  brushSize,
  brushMode,
  layerLocked,
  fallbackPointer,
  getInitialPointer,
  subscribePointer,
}: {
  readonly width: number
  readonly height: number
  readonly tool: ToolId
  readonly brushSize: number
  readonly brushMode: BrushMode
  readonly layerLocked: boolean
  readonly fallbackPointer: Point | null
  readonly getInitialPointer?: (() => Point | null) | undefined
  readonly subscribePointer?: ((listener: (point: Point | null) => void) => () => void) | undefined
}) {
  const [pointer, setPointer] = useState<Point | null>(
    () => (getInitialPointer ? getInitialPointer() : fallbackPointer),
  )

  useEffect(() => {
    if (!subscribePointer) return
    return subscribePointer(setPointer)
  }, [subscribePointer])

  const activePointer = subscribePointer ? pointer : fallbackPointer
  if (activePointer === null) return null

  const size = Math.max(1, Math.round(brushSize))
  const half = Math.floor(size / 2)
  const x0 = Math.round(activePointer.x) - half
  const y0 = Math.round(activePointer.y) - half
  const isRound =
    tool === 'liquify' ||
    (tool !== 'line' &&
      (brushMode === 'round' ||
        brushMode === 'blur' ||
        brushMode === 'spray' ||
        brushMode === 'spray-opacity'))

  return (
    <svg
      className={`brush-cursor-overlay${layerLocked ? ' locked' : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      data-testid="brush-cursor-preview"
      aria-hidden="true"
    >
      {isRound ? (
        <>
          <circle
            className="brush-cursor-shape-outer"
            cx={x0 + size / 2}
            cy={y0 + size / 2}
            r={size / 2}
          />
          <circle
            className="brush-cursor-shape-inner"
            cx={x0 + size / 2}
            cy={y0 + size / 2}
            r={size / 2}
          />
        </>
      ) : (
        <>
          <rect
            className="brush-cursor-shape-outer"
            x={x0}
            y={y0}
            width={size}
            height={size}
          />
          <rect
            className="brush-cursor-shape-inner"
            x={x0}
            y={y0}
            width={size}
            height={size}
          />
        </>
      )}
      {layerLocked ? (
        <>
          <line
            className="brush-cursor-lock-x"
            x1={x0 + 0.15}
            y1={y0 + 0.15}
            x2={x0 + size - 0.15}
            y2={y0 + size - 0.15}
          />
          <line
            className="brush-cursor-lock-x"
            x1={x0 + size - 0.15}
            y1={y0 + 0.15}
            x2={x0 + 0.15}
            y2={y0 + size - 0.15}
          />
        </>
      ) : null}
    </svg>
  )
})

const LINK_ASPECT_STORAGE_KEY = 'pxlb.transformLinkAspect.v1'

function loadStoredLinkAspect(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(LINK_ASPECT_STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

function normalizeClockwise90(deg: number): number {
  const next = ((Math.round(deg) + 90) % 360 + 360) % 360
  return next > 180 ? next - 360 : next
}

function TransformNumericControls({
  testIdPrefix,
  baseWidth,
  baseHeight,
  dx,
  dy,
  scaleX,
  scaleY,
  rotationDeg,
  isDirty,
  onChangeDx,
  onChangeDy,
  onChangeSize,
  onChangeRotation,
  onFlipH,
  onFlipV,
  onRotate90,
  onReset,
  onCommit,
  onCancel,
}: {
  readonly testIdPrefix: 'transform' | 'floating-paste'
  readonly baseWidth: number
  readonly baseHeight: number
  readonly dx: number
  readonly dy: number
  readonly scaleX: number
  readonly scaleY: number
  readonly rotationDeg: number
  readonly isDirty: boolean
  readonly onChangeDx: (nextDx: number) => void
  readonly onChangeDy: (nextDy: number) => void
  readonly onChangeSize: (nextScaleX: number, nextScaleY: number) => void
  readonly onChangeRotation: (nextRot: number) => void
  readonly onFlipH: () => void
  readonly onFlipV: () => void
  readonly onRotate90: () => void
  readonly onReset: () => void
  readonly onCommit: () => void
  readonly onCancel: () => void
}) {
  const t = useStudioText()
  const [linkAspect, setLinkAspect] = useState(loadStoredLinkAspect)
  const safeBaseW = Math.max(1, baseWidth)
  const safeBaseH = Math.max(1, baseHeight)
  const currentW = Math.max(1, Math.round(safeBaseW * Math.abs(scaleX)))
  const currentH = Math.max(1, Math.round(safeBaseH * Math.abs(scaleY)))

  const toggleLinkAspect = () => {
    setLinkAspect((prev) => {
      const next = !prev
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LINK_ASPECT_STORAGE_KEY, String(next))
        } catch {
          // Ignore storage errors
        }
      }
      return next
    })
  }

  const commitWidth = (nextW: number) => {
    const signX = scaleX < 0 ? -1 : 1
    const signY = scaleY < 0 ? -1 : 1
    const nextScaleX = (nextW / safeBaseW) * signX
    if (linkAspect) {
      const ratio = Math.abs(scaleY) / Math.max(0.0001, Math.abs(scaleX))
      const nextScaleY = (nextW / safeBaseW) * ratio * signY
      onChangeSize(nextScaleX, nextScaleY)
    } else {
      onChangeSize(nextScaleX, scaleY)
    }
  }

  const commitHeight = (nextH: number) => {
    const signX = scaleX < 0 ? -1 : 1
    const signY = scaleY < 0 ? -1 : 1
    const nextScaleY = (nextH / safeBaseH) * signY
    if (linkAspect) {
      const ratio = Math.abs(scaleX) / Math.max(0.0001, Math.abs(scaleY))
      const nextScaleX = (nextH / safeBaseH) * ratio * signX
      onChangeSize(nextScaleX, nextScaleY)
    } else {
      onChangeSize(scaleX, nextScaleY)
    }
  }

  return (
    <div className="transform-num-group" onPointerDown={(e) => e.stopPropagation()}>
      <label className="transform-num-field">
        <NumericScrubLabel
          label={t('transform.num.x')}
          value={Math.round(dx)}
          min={-4096}
          max={4096}
          defaultValue={0}
          title={t('num.resetToDefault', { val: '0px' })}
          onChange={onChangeDx}
        />
        <NumericInput
          className="transform-num-input"
          data-testid={`${testIdPrefix}-num-x`}
          aria-label={t('transform.num.x')}
          min={-4096}
          max={4096}
          value={Math.round(dx)}
          defaultValue={0}
          commitOnValidChange
          wheelOnHover
          onCommit={onChangeDx}
          onEnterClean={onCommit}
          onEscapeClean={onCancel}
        />
      </label>
      <label className="transform-num-field">
        <NumericScrubLabel
          label={t('transform.num.y')}
          value={Math.round(dy)}
          min={-4096}
          max={4096}
          defaultValue={0}
          title={t('num.resetToDefault', { val: '0px' })}
          onChange={onChangeDy}
        />
        <NumericInput
          className="transform-num-input"
          data-testid={`${testIdPrefix}-num-y`}
          aria-label={t('transform.num.y')}
          min={-4096}
          max={4096}
          value={Math.round(dy)}
          defaultValue={0}
          commitOnValidChange
          wheelOnHover
          onCommit={onChangeDy}
          onEnterClean={onCommit}
          onEscapeClean={onCancel}
        />
      </label>
      <label className="transform-num-field">
        <NumericScrubLabel
          label={t('transform.num.w')}
          value={currentW}
          min={1}
          defaultValue={safeBaseW}
          title={t('num.resetToDefault', { val: `${safeBaseW}px` })}
          onChange={commitWidth}
        />
        <NumericInput
          min={1}
          unit="px"
          className="transform-num-input"
          data-testid={`${testIdPrefix}-num-w`}
          aria-label={t('transform.num.w')}
          value={currentW}
          defaultValue={safeBaseW}
          commitOnValidChange
          wheelOnHover
          onCommit={commitWidth}
          onEnterClean={onCommit}
          onEscapeClean={onCancel}
        />
      </label>
      <button
        type="button"
        className={`mini-toggle ${linkAspect ? 'active' : ''}`}
        data-testid={`${testIdPrefix}-lock-aspect`}
        aria-pressed={linkAspect}
        title={t('transform.num.lockAspect')}
        aria-label={t('transform.num.lockAspect')}
        onClick={toggleLinkAspect}
      >
        <Icon name="link" />
      </button>
      <label className="transform-num-field">
        <NumericScrubLabel
          label={t('transform.num.h')}
          value={currentH}
          min={1}
          defaultValue={safeBaseH}
          title={t('num.resetToDefault', { val: `${safeBaseH}px` })}
          onChange={commitHeight}
        />
        <NumericInput
          min={1}
          unit="px"
          className="transform-num-input"
          data-testid={`${testIdPrefix}-num-h`}
          aria-label={t('transform.num.h')}
          value={currentH}
          defaultValue={safeBaseH}
          commitOnValidChange
          wheelOnHover
          onCommit={commitHeight}
          onEnterClean={onCommit}
          onEscapeClean={onCancel}
        />
      </label>
      <label className="transform-num-field">
        <NumericScrubLabel
          label={t('transform.num.rot')}
          value={Math.round(rotationDeg)}
          min={-360}
          max={360}
          defaultValue={0}
          title={t('num.resetToDefault', { val: '0°' })}
          onChange={onChangeRotation}
        />
        <NumericInput
          min={-360}
          max={360}
          className="transform-num-input"
          data-testid={`${testIdPrefix}-num-rot`}
          aria-label={t('transform.num.rot')}
          value={Math.round(rotationDeg)}
          defaultValue={0}
          commitOnValidChange
          wheelOnHover
          onCommit={onChangeRotation}
          onEnterClean={onCommit}
          onEscapeClean={onCancel}
        />
      </label>
      <div className="transform-quick-actions" role="group" aria-label={t('selectionBar.transform')}>
        <button
          type="button"
          className={`mini-toggle ${scaleX < 0 ? 'active' : ''}`}
          data-testid={`${testIdPrefix}-flip-h`}
          aria-pressed={scaleX < 0}
          title={t('transform.action.flipH')}
          aria-label={t('transform.action.flipH')}
          onClick={onFlipH}
        >
          <Icon name="flip-h" />
        </button>
        <button
          type="button"
          className={`mini-toggle ${scaleY < 0 ? 'active' : ''}`}
          data-testid={`${testIdPrefix}-flip-v`}
          aria-pressed={scaleY < 0}
          title={t('transform.action.flipV')}
          aria-label={t('transform.action.flipV')}
          onClick={onFlipV}
        >
          <Icon name="flip-v" />
        </button>
        <button
          type="button"
          className="mini-toggle"
          data-testid={`${testIdPrefix}-rot-90`}
          title={t('transform.action.rotate90')}
          aria-label={t('transform.action.rotate90')}
          onClick={onRotate90}
        >
          <Icon name="rotate-cw" />
        </button>
        <button
          type="button"
          className="mini-toggle"
          data-testid={`${testIdPrefix}-reset`}
          disabled={!isDirty}
          title={t('transform.action.reset')}
          aria-label={t('transform.action.reset')}
          onClick={onReset}
        >
          <Icon name="undo" />
        </button>
      </div>
    </div>
  )
}

export interface CanvasViewportOverlaysProps {
  readonly width: number
  readonly height: number
  readonly renderedZoom: number
  readonly tool: ToolId
  readonly selectionType: SelectionShapeType
  readonly selectionMode?: SelectionCombineMode | undefined
  readonly selection: EditorSelection | null
  readonly onStartSelectionMoveDrag?: ((event: ReactPointerEvent<HTMLElement>) => void) | undefined
  readonly polygonDraft: readonly Point[]
  readonly polygonHover: Point | null
  readonly bucketDragLine: { readonly start: Point; readonly end: Point } | null
  readonly symmetryOpen: boolean
  readonly symmetryGroups: readonly SymmetryGroup[]
  readonly selectedSymGroup: SymmetryGroup | undefined
  readonly symmetrySegments: (group: SymmetryGroup) => SymmetrySegment[]
  readonly lineCurveSession: LineCurveSession | null
  readonly linePolylineSession: LinePolylineSession | null
  readonly transformSession: TransformSession | null
  readonly onStartSymKnobDrag: (
    id: number,
    kind: 'center' | 'rotate',
    event: ReactPointerEvent<HTMLElement>,
  ) => void
  readonly onStartCurveHandleDrag: (
    handle: 'c1' | 'c2',
    event: ReactPointerEvent<HTMLElement>,
  ) => void
  readonly onCommitLineCurveSession: () => void
  readonly onCancelLineCurveSession: () => void
  readonly onUndoLinePolylinePoint: () => void
  readonly onCommitLinePolylineSession: () => void
  readonly onCancelLinePolylineSession: () => void
  readonly pointer?: Point | null | undefined
  readonly getInitialPointer?: (() => Point | null) | undefined
  readonly subscribePointer?: ((listener: (point: Point | null) => void) => () => void) | undefined
  readonly brushSize?: number | undefined
  readonly brushMode?: BrushMode | undefined
  readonly canvasRotation?: number | undefined
  readonly hideBrushCursor?: boolean | undefined
  readonly layerLocked?: boolean | undefined
  readonly activeColor?: string | undefined
  readonly lightingToolOptions?: LightingToolOptions | undefined
  readonly lightingDragPreview?: {
    readonly tool: LightingToolId
    readonly origin: Point
    readonly end: Point
  } | null | undefined
  readonly volumetricOverlay?: VolumetricCrossViewOverlay | null | undefined
  readonly showVolumetricReference?: boolean | undefined
  readonly volumetricOnionSkinOpacity?: number | undefined
  readonly showVolumetricAlignmentGuides?: boolean | undefined
  readonly onStartTransformDrag: (
    kind: TransformDragKind,
    event: ReactPointerEvent<HTMLElement>,
    session: TransformSession,
  ) => void
  readonly onUpdateTransformSession: (updater: (session: TransformSession) => TransformSession) => void
  readonly onCommitTransformSession: () => void
  readonly onCancelTransformSession: () => void
  readonly floatingPasteSession?: FloatingPasteSession | null | undefined
  readonly onStartFloatingPasteDrag?: ((
    kind: TransformDragKind,
    event: ReactPointerEvent<HTMLElement>,
    session: FloatingPasteSession,
  ) => void) | undefined
  readonly onUpdateFloatingPasteSession?: ((
    updater: (session: FloatingPasteSession) => FloatingPasteSession,
  ) => void) | undefined
  readonly onCommitFloatingPasteSession?: (() => void) | undefined
  readonly onCancelFloatingPasteSession?: (() => void) | undefined
  readonly editingPerspectiveGuides?: boolean | undefined
  readonly perspectiveGuides?: PerspectiveGuideOptions | null | undefined
  readonly onStartPerspectiveVpDrag?: ((pointId: string, event: ReactPointerEvent<HTMLElement>) => void) | undefined
  readonly onStartPerspectiveHorizonDrag?: ((event: ReactPointerEvent<HTMLElement>) => void) | undefined
  readonly onSelectPerspectivePreset?: ((mode: PerspectiveGuideMode) => void) | undefined
  readonly onFinishPerspectiveEdit?: (() => void) | undefined
}

export function CanvasViewportOverlays({
  width,
  height,
  renderedZoom,
  tool,
  selectionType,
  selectionMode = 'replace',
  selection,
  onStartSelectionMoveDrag,
  polygonDraft,
  polygonHover,
  bucketDragLine,
  symmetryOpen,
  symmetryGroups,
  selectedSymGroup,
  symmetrySegments,
  lineCurveSession,
  linePolylineSession,
  transformSession,
  pointer = null,
  getInitialPointer,
  subscribePointer,
  brushSize = 1,
  brushMode = 'square',
  canvasRotation = 0,
  hideBrushCursor = false,
  layerLocked = false,
  activeColor = '#ffffff',
  lightingToolOptions,
  lightingDragPreview = null,
  volumetricOverlay = null,
  showVolumetricReference = false,
  volumetricOnionSkinOpacity = DEFAULT_VOLUMETRIC_ONION_SKIN_OPACITY,
  showVolumetricAlignmentGuides = true,
  editingPerspectiveGuides = false,
  perspectiveGuides = null,
  onStartSymKnobDrag,
  onStartCurveHandleDrag,
  onCommitLineCurveSession,
  onCancelLineCurveSession,
  onUndoLinePolylinePoint,
  onCommitLinePolylineSession,
  onCancelLinePolylineSession,
  onStartTransformDrag,
  onUpdateTransformSession,
  onCommitTransformSession,
  onCancelTransformSession,
  floatingPasteSession = null,
  onStartFloatingPasteDrag,
  onUpdateFloatingPasteSession,
  onCommitFloatingPasteSession,
  onCancelFloatingPasteSession,
  onStartPerspectiveVpDrag,
  onStartPerspectiveHorizonDrag,
  onSelectPerspectivePreset,
  onFinishPerspectiveEdit,
}: CanvasViewportOverlaysProps) {
  const t = useStudioText()
  const activeLightHaloColor = lightingToolOptions?.glowColor ?? activeColor
  const activeGlowRadius = lightingToolOptions?.glowRadius ?? 5
  const activeBeamSpreadDeg = lightingToolOptions?.spread ?? 26
  const volRefCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const effectiveOnionOpacity = clampVolumetricOnionSkinOpacity(volumetricOnionSkinOpacity)

  useEffect(() => {
    const canvas = volRefCanvasRef.current
    if (!canvas || !showVolumetricReference || !volumetricOverlay?.hasProjectedPixels) return
    canvas.width = volumetricOverlay.width
    canvas.height = volumetricOverlay.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, volumetricOverlay.width, volumetricOverlay.height)
    const composed = new Uint8ClampedArray(volumetricOverlay.projectedRgba)
    const activeMask = volumetricOverlay.activeOpaqueMask
    for (let i = 0; i < activeMask.length; i += 1) {
      if (activeMask[i] === 1) {
        const aOff = i * 4 + 3
        composed[aOff] = Math.round((composed[aOff] ?? 0) * 0.08)
      }
    }
    const imgData = new ImageData(composed, volumetricOverlay.width, volumetricOverlay.height)
    ctx.putImageData(imgData, 0, 0)
  }, [showVolumetricReference, volumetricOverlay])

  const contourStrokeW = Math.max(0.06, 1.6 / Math.max(1, renderedZoom))
  const guideStrokeW = Math.max(0.04, 1 / Math.max(1, renderedZoom))
  const contourDash = `${Math.max(0.14, 3.6 / Math.max(1, renderedZoom))} ${Math.max(0.1, 2.2 / Math.max(1, renderedZoom))}`
  const guideDash = `${Math.max(0.1, 2 / Math.max(1, renderedZoom))} ${Math.max(0.1, 2.5 / Math.max(1, renderedZoom))}`
  const contourOpacity = Math.min(0.95, Math.max(0.42, effectiveOnionOpacity * 1.65))

  const activeFaceProjections =
    showVolumetricReference && volumetricOverlay !== null
      ? volumetricOverlay.referenceOrder
          .map((faceId) => volumetricOverlay.perFaceProjections[faceId])
          .filter(
            (proj): proj is NonNullable<typeof proj> =>
              proj !== undefined && proj.hasProjectedPixels,
          )
      : []

  const hasAnyGuides =
    showVolumetricAlignmentGuides &&
    volumetricOverlay !== null &&
    (volumetricOverlay.rowGuideLines.length > 0 || volumetricOverlay.colGuideLines.length > 0)

  return (
    <>
      {showVolumetricReference && volumetricOverlay !== null ? (
        <div
          className="vol-cross-view-overlay"
          data-testid="volumetric-cross-view-overlay"
          aria-hidden="true"
        >
          {volumetricOverlay.hasProjectedPixels ? (
            <canvas
              ref={volRefCanvasRef}
              className="vol-cross-view-canvas"
              data-testid="volumetric-cross-view-canvas"
              style={{ opacity: effectiveOnionOpacity }}
            />
          ) : null}
          {activeFaceProjections.length > 0 || hasAnyGuides ? (
            <svg
              className="vol-cross-view-svg"
              data-testid={hasAnyGuides ? 'volumetric-cross-view-guides' : 'volumetric-cross-view-contours'}
              viewBox={`0 0 ${width} ${height}`}
              aria-hidden="true"
            >
              {activeFaceProjections.map((proj) =>
                proj.outlinePath ? (
                  <path
                    key={`outline-${proj.faceId}`}
                    d={proj.outlinePath}
                    className="vol-cross-view-contour"
                    data-testid={`vol-cross-contour-${proj.faceId}`}
                    fill="none"
                    stroke={proj.colorHex}
                    strokeWidth={contourStrokeW}
                    strokeOpacity={contourOpacity}
                    strokeDasharray={proj.relation === 'opposite' ? undefined : contourDash}
                    strokeLinejoin="miter"
                  />
                ) : null,
              )}
              {hasAnyGuides
                ? activeFaceProjections.flatMap((proj) => {
                    if (proj.relation === 'opposite' || proj.guideCoords.length === 0) return []
                    const minC = proj.guideCoords[0]!
                    const maxC = proj.guideCoords[proj.guideCoords.length - 1]! + 1
                    if (proj.relation === 'left' || proj.relation === 'right') {
                      const tickX = proj.relation === 'left' ? 0 : width - Math.min(0.45, width * 0.04)
                      const tickW = Math.min(0.45, width * 0.04)
                      return [
                        <line
                          key={`g-${proj.faceId}-rmin`}
                          x1={0}
                          y1={minC}
                          x2={width}
                          y2={minC}
                          className="vol-cross-view-band"
                          stroke={proj.colorHex}
                          strokeWidth={guideStrokeW}
                          strokeDasharray={guideDash}
                        />,
                        <line
                          key={`g-${proj.faceId}-rmax`}
                          x1={0}
                          y1={maxC}
                          x2={width}
                          y2={maxC}
                          className="vol-cross-view-band"
                          stroke={proj.colorHex}
                          strokeWidth={guideStrokeW}
                          strokeDasharray={guideDash}
                        />,
                        ...proj.guideCoords.map((v) => (
                          <rect
                            key={`t-${proj.faceId}-${v}`}
                            x={tickX}
                            y={v + 0.15}
                            width={tickW}
                            height={0.7}
                            fill={proj.colorHex}
                            fillOpacity={0.55}
                          />
                        )),
                      ]
                    }
                    const tickY = proj.relation === 'top' ? 0 : height - Math.min(0.45, height * 0.04)
                    const tickH = Math.min(0.45, height * 0.04)
                    return [
                      <line
                        key={`g-${proj.faceId}-cmin`}
                        x1={minC}
                        y1={0}
                        x2={minC}
                        y2={height}
                        className="vol-cross-view-band"
                        stroke={proj.colorHex}
                        strokeWidth={guideStrokeW}
                        strokeDasharray={guideDash}
                      />,
                      <line
                        key={`g-${proj.faceId}-cmax`}
                        x1={maxC}
                        y1={0}
                        x2={maxC}
                        y2={height}
                        className="vol-cross-view-band"
                        stroke={proj.colorHex}
                        strokeWidth={guideStrokeW}
                        strokeDasharray={guideDash}
                      />,
                      ...proj.guideCoords.map((u) => (
                        <rect
                          key={`t-${proj.faceId}-${u}`}
                          x={u + 0.15}
                          y={tickY}
                          width={0.7}
                          height={tickH}
                          fill={proj.colorHex}
                          fillOpacity={0.55}
                        />
                      )),
                    ]
                  })
                : null}
            </svg>
          ) : null}
        </div>
      ) : null}

      {selection !== null ? (
        <SelectionOutlineOverlay
          selection={selection}
          renderedZoom={renderedZoom}
          width={width}
          height={height}
          showMoveHandle={
            tool === 'selection' &&
            selectionMode === 'replace' &&
            polygonDraft.length === 0 &&
            transformSession === null &&
            floatingPasteSession === null &&
            lineCurveSession === null &&
            linePolylineSession === null &&
            onStartSelectionMoveDrag !== undefined
          }
          onStartSelectionMoveDrag={onStartSelectionMoveDrag}
        />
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

      {isLightingTool(tool) ? (
        <LightingCursorOverlay
          width={width}
          height={height}
          renderedZoom={renderedZoom}
          brushSize={brushSize}
          haloColor={activeLightHaloColor}
          glowRadius={activeGlowRadius}
          pixelated={lightingToolOptions?.lightingMode === 'pixelated'}
          fallbackPointer={pointer}
          getInitialPointer={getInitialPointer}
          subscribePointer={subscribePointer}
        />
      ) : null}

      {!hideBrushCursor && toolShowsBrushCursor(tool) ? (
        <BrushCursorOverlay
          width={width}
          height={height}
          tool={tool}
          brushSize={brushSize}
          brushMode={brushMode}
          layerLocked={layerLocked}
          fallbackPointer={pointer}
          getInitialPointer={getInitialPointer}
          subscribePointer={subscribePointer}
        />
      ) : null}

      {lightingDragPreview !== null ? (() => {
        const ox = lightingDragPreview.origin.x + 0.5
        const oy = lightingDragPreview.origin.y + 0.5
        const ex = lightingDragPreview.end.x + 0.5
        const ey = lightingDragPreview.end.y + 0.5
        const dx = ex - ox
        const dy = ey - oy
        const dist = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx)
        const halfCone = ((activeBeamSpreadDeg * Math.PI) / 180) * 0.5
        const coneLen = Math.max(2, dist)
        const c1x = ox + Math.cos(angle - halfCone) * coneLen
        const c1y = oy + Math.sin(angle - halfCone) * coneLen
        const c2x = ox + Math.cos(angle + halfCone) * coneLen
        const c2y = oy + Math.sin(angle + halfCone) * coneLen
        const sw = Math.max(0.2, 1.1 / Math.max(1, renderedZoom))
        return (
          <svg
            className="lighting-cursor-overlay"
            viewBox={`0 0 ${width} ${height}`}
            data-testid="lighting-drag-preview"
            aria-hidden="true"
          >
            {lightingDragPreview.tool === 'light-beam' && dist > 0.5 ? (
              <polygon
                className="lighting-beam-cone"
                points={`${ox},${oy} ${c1x},${c1y} ${c2x},${c2y}`}
                stroke={activeLightHaloColor}
                fill={activeLightHaloColor}
                fillOpacity={0.18}
                strokeWidth={sw}
              />
            ) : null}
            <line
              className="lighting-guide-axis"
              x1={ox}
              y1={oy}
              x2={ex}
              y2={ey}
              stroke={activeLightHaloColor}
              strokeWidth={sw}
            />
            <circle cx={ox} cy={oy} r={Math.max(0.4, 2 / Math.max(1, renderedZoom))} fill={activeLightHaloColor} />
            <circle cx={ex} cy={ey} r={Math.max(0.4, 2 / Math.max(1, renderedZoom))} fill={activeLightHaloColor} />
          </svg>
        )
      })() : null}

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
                aria-label={t('viewport.extra.dragSymCenterAria')}
                title={t('viewport.symmetryCenter')}
                style={{
                  left: `${selectedSymGroup.centerX * renderedZoom}px`,
                  top: `${selectedSymGroup.centerY * renderedZoom}px`,
                  borderColor: selectedSymGroup.color,
                }}
                onPointerDown={(e) => onStartSymKnobDrag(selectedSymGroup.id, 'center', e)}
              />
              <button
                type="button"
                className="symmetry-knob rotate"
                aria-label={t('viewport.extra.dragSymRotAria')}
                title={t('viewport.symmetryRot')}
                style={{
                  left: `${(selectedSymGroup.centerX + Math.cos((selectedSymGroup.angle * Math.PI) / 180) * 6) * renderedZoom}px`,
                  top: `${(selectedSymGroup.centerY + Math.sin((selectedSymGroup.angle * Math.PI) / 180) * 6) * renderedZoom}px`,
                  backgroundColor: selectedSymGroup.color,
                }}
                onPointerDown={(e) => onStartSymKnobDrag(selectedSymGroup.id, 'rotate', e)}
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
            <circle
              className="curve-endpoint"
              cx={lineCurveSession.p0.x + 0.5}
              cy={lineCurveSession.p0.y + 0.5}
              r={2.5 / Math.max(1, renderedZoom)}
            />
            <circle
              className="curve-endpoint"
              cx={lineCurveSession.p3.x + 0.5}
              cy={lineCurveSession.p3.y + 0.5}
              r={2.5 / Math.max(1, renderedZoom)}
            />
          </svg>
          <button
            type="button"
            className="curve-handle curve-handle-1"
            data-testid="curve-handle-1"
            aria-label={t('viewport.curveCtrl1')}
            style={{
              left: `${(lineCurveSession.c1.x + 0.5) * renderedZoom}px`,
              top: `${(lineCurveSession.c1.y + 0.5) * renderedZoom}px`,
            }}
            onPointerDown={(e) => onStartCurveHandleDrag('c1', e)}
          />
          <button
            type="button"
            className="curve-handle curve-handle-2"
            data-testid="curve-handle-2"
            aria-label={t('viewport.curveCtrl2')}
            style={{
              left: `${(lineCurveSession.c2.x + 0.5) * renderedZoom}px`,
              top: `${(lineCurveSession.c2.y + 0.5) * renderedZoom}px`,
            }}
            onPointerDown={(e) => onStartCurveHandleDrag('c2', e)}
          />
          <div
            className="curve-toolbar bevel-panel"
            aria-label={t('viewport.extra.curveToolbarAria')}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="button button-accent"
              data-testid="curve-apply"
              onClick={onCommitLineCurveSession}
            >
              {t('viewport.applyCurve')}
            </button>
            <button
              type="button"
              className="button"
              data-testid="curve-cancel"
              onClick={onCancelLineCurveSession}
            >
              {t('common.cancel')}
            </button>
          </div>
        </>
      ) : null}

      {linePolylineSession !== null ? (
        <>
          <svg
            className="polygon-preview-svg polyline-overlay-svg"
            viewBox={`0 0 ${width} ${height}`}
            data-testid="polyline-overlay"
            aria-hidden="true"
          >
            <polyline
              points={linePolylineSession.vertices.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(' ')}
            />
            {linePolylineSession.hoverEnd !== null ? (
              <line
                className="polygon-rubber"
                x1={linePolylineSession.vertices[linePolylineSession.vertices.length - 1]!.x + 0.5}
                y1={linePolylineSession.vertices[linePolylineSession.vertices.length - 1]!.y + 0.5}
                x2={linePolylineSession.hoverEnd.x + 0.5}
                y2={linePolylineSession.hoverEnd.y + 0.5}
              />
            ) : null}
            {linePolylineSession.vertices.map((pt, idx) => (
              <circle
                key={`${idx}-${pt.x}-${pt.y}`}
                className={
                  idx === linePolylineSession.vertices.length - 1 ? 'polygon-first-ready' : undefined
                }
                data-testid={`polyline-vertex-${idx}`}
                cx={pt.x + 0.5}
                cy={pt.y + 0.5}
                r={
                  idx === linePolylineSession.vertices.length - 1
                    ? 3.5 / Math.max(1, renderedZoom)
                    : 2.5 / Math.max(1, renderedZoom)
                }
              />
            ))}
          </svg>
          <div
            className="polyline-toolbar bevel-panel"
            data-testid="polyline-toolbar"
            aria-label={t('viewport.extra.polylineToolbarAria')}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="tabular" data-testid="polyline-point-count">
              {t('viewport.extra.polylinePtsBadge', { count: linePolylineSession.vertices.length })}
            </span>
            <button
              type="button"
              className="button"
              data-testid="polyline-undo-point"
              disabled={linePolylineSession.vertices.length <= 2}
              onClick={onUndoLinePolylinePoint}
            >
              {t('viewport.undoPt')}
            </button>
            <button
              type="button"
              className="button button-accent"
              data-testid="polyline-apply"
              onClick={onCommitLinePolylineSession}
            >
              {t('viewport.finish')}
            </button>
            <button
              type="button"
              className="button"
              data-testid="polyline-cancel"
              onClick={onCancelLinePolylineSession}
            >
              {t('common.cancel')}
            </button>
          </div>
        </>
      ) : null}

      {transformSession !== null
        ? (() => {
            const tr = transformSession
            const { rect } = tr.selection
            const cx = rect.x + rect.width / 2 + tr.dx
            const cy = rect.y + rect.height / 2 + tr.dy
            const hw = (rect.width * Math.abs(tr.scaleX)) / 2
            const hh = (rect.height * Math.abs(tr.scaleY)) / 2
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
            const pivotNorm = resolveTransformPivotNorm(tr.pivot)
            const pivotMarkerPt = computePivotWorldPoint({
              centerX: cx,
              centerY: cy,
              width: rect.width,
              height: rect.height,
              scaleX: tr.scaleX,
              scaleY: tr.scaleY,
              rotationDeg: tr.rotationDeg,
              pivotNormX: pivotNorm.px,
              pivotNormY: pivotNorm.py,
            })
            const pivotArm = Math.max(0.6, 5 / Math.max(1, renderedZoom))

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
                    <>
                      <line
                        className="transform-rotate-stem"
                        x1={topMid.x}
                        y1={topMid.y}
                        x2={rotHandlePt.x}
                        y2={rotHandlePt.y}
                      />
                      <g className="transform-pivot-marker" data-testid="transform-pivot-marker">
                        <line
                          x1={pivotMarkerPt.x - pivotArm}
                          y1={pivotMarkerPt.y}
                          x2={pivotMarkerPt.x + pivotArm}
                          y2={pivotMarkerPt.y}
                        />
                        <line
                          x1={pivotMarkerPt.x}
                          y1={pivotMarkerPt.y - pivotArm}
                          x2={pivotMarkerPt.x}
                          y2={pivotMarkerPt.y + pivotArm}
                        />
                        <circle
                          cx={pivotMarkerPt.x}
                          cy={pivotMarkerPt.y}
                          r={Math.max(0.35, 2.2 / Math.max(1, renderedZoom))}
                        />
                      </g>
                    </>
                  ) : null}
                </svg>
                <button
                  type="button"
                  className="transform-body-hit"
                  data-testid="transform-move-area"
                  aria-label={t('viewport.transformBoxAria')}
                  style={{
                    left: `${Math.min(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x) * renderedZoom}px`,
                    top: `${Math.min(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y) * renderedZoom}px`,
                    width: `${Math.max(16, (Math.max(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x) - Math.min(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x)) * renderedZoom)}px`,
                    height: `${Math.max(16, (Math.max(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y) - Math.min(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y)) * renderedZoom)}px`,
                  }}
                  onPointerDown={(e) => onStartTransformDrag('move', e, tr)}
                />
                {tr.perspectiveMode ? (
                  (['tl', 'tr', 'br', 'bl'] as const).map((cornerKey) => (
                    <button
                      key={cornerKey}
                      type="button"
                      className="transform-handle perspective"
                      data-testid={`transform-handle-${cornerKey}`}
                      aria-label={t('viewport.extra.perspCornerAria', { corner: cornerKey })}
                      style={{
                        left: `${corners[cornerKey].x * renderedZoom}px`,
                        top: `${corners[cornerKey].y * renderedZoom}px`,
                      }}
                      onPointerDown={(e) => onStartTransformDrag(cornerKey, e, tr)}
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
                        aria-label={t('viewport.extra.scaleHandleAria', { handle: hKind })}
                        style={{
                          left: `${pt.x * renderedZoom}px`,
                          top: `${pt.y * renderedZoom}px`,
                          cursor: computeRotatedResizeCursor(hKind, tr.rotationDeg + canvasRotation),
                        }}
                        onPointerDown={(e) => onStartTransformDrag(hKind, e, tr)}
                      />
                    ))}
                    <button
                      type="button"
                      className="transform-handle rotate"
                      data-testid="transform-rotate"
                      aria-label={t('viewport.extra.rotHandleAria')}
                      style={{
                        left: `${rotHandlePt.x * renderedZoom}px`,
                        top: `${rotHandlePt.y * renderedZoom}px`,
                      }}
                      onPointerDown={(e) => onStartTransformDrag('rotate', e, tr)}
                    />
                  </>
                )}
                <ClampedTransformToolbar
                  anchorX={
                    ((Math.min(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x) +
                      Math.max(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x)) /
                      2) *
                    renderedZoom
                  }
                  anchorY={
                    Math.max(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y) * renderedZoom +
                    14
                  }
                  topEdgeY={
                    Math.min(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y) * renderedZoom
                  }
                >
                  <button
                    type="button"
                    className={`mini-toggle ${tr.perspectiveMode ? 'active' : ''}`}
                    data-testid="transform-perspective-toggle"
                    onClick={() =>
                      onUpdateTransformSession((s) => ({
                        ...s,
                        perspectiveMode: !s.perspectiveMode,
                      }))
                    }
                  >
                    {t('viewport.perspectiveBadge')}
                  </button>
                  {!tr.perspectiveMode ? (
                    <>
                      <TransformPivotControl
                        pivot={tr.pivot}
                        testIdPrefix="transform"
                        onChange={(nextPivot) =>
                          onUpdateTransformSession((s) => ({
                            ...s,
                            pivot: nextPivot,
                          }))
                        }
                      />
                      <TransformNumericControls
                        testIdPrefix="transform"
                        baseWidth={rect.width}
                        baseHeight={rect.height}
                        dx={tr.dx}
                        dy={tr.dy}
                        scaleX={tr.scaleX}
                        scaleY={tr.scaleY}
                        rotationDeg={tr.rotationDeg}
                        isDirty={
                          tr.dx !== 0 ||
                          tr.dy !== 0 ||
                          Math.abs(tr.scaleX - 1) > 0.0001 ||
                          Math.abs(tr.scaleY - 1) > 0.0001 ||
                          Math.abs(tr.rotationDeg) > 0.0001 ||
                          tr.skewX !== 0 ||
                          tr.skewY !== 0
                        }
                        onChangeDx={(nextDx) =>
                          onUpdateTransformSession((s) => ({ ...s, dx: nextDx }))
                        }
                        onChangeDy={(nextDy) =>
                          onUpdateTransformSession((s) => ({ ...s, dy: nextDy }))
                        }
                        onChangeSize={(nextScaleX, nextScaleY) =>
                          onUpdateTransformSession((s) => ({
                            ...s,
                            scaleX: nextScaleX,
                            scaleY: nextScaleY,
                          }))
                        }
                        onChangeRotation={(nextRot) =>
                          onUpdateTransformSession((s) => ({ ...s, rotationDeg: nextRot }))
                        }
                        onFlipH={() =>
                          onUpdateTransformSession((s) => ({ ...s, scaleX: -s.scaleX }))
                        }
                        onFlipV={() =>
                          onUpdateTransformSession((s) => ({ ...s, scaleY: -s.scaleY }))
                        }
                        onRotate90={() =>
                          onUpdateTransformSession((s) => ({
                            ...s,
                            rotationDeg: normalizeClockwise90(s.rotationDeg),
                          }))
                        }
                        onReset={() =>
                          onUpdateTransformSession((s) => ({
                            ...s,
                            dx: 0,
                            dy: 0,
                            scaleX: 1,
                            scaleY: 1,
                            rotationDeg: 0,
                            skewX: 0,
                            skewY: 0,
                            perspectiveCorners: {
                              tl: { x: rect.x, y: rect.y },
                              tr: { x: rect.x + rect.width, y: rect.y },
                              br: { x: rect.x + rect.width, y: rect.y + rect.height },
                              bl: { x: rect.x, y: rect.y + rect.height },
                            },
                          }))
                        }
                        onCommit={onCommitTransformSession}
                        onCancel={onCancelTransformSession}
                      />
                    </>
                  ) : (
                    <span className="tabular">{t('viewport.rotLabel', { deg: tr.rotationDeg })}</span>
                  )}
                  <button
                    type="button"
                    className="button button-accent"
                    data-testid="transform-apply"
                    onClick={onCommitTransformSession}
                  >
                    {t('common.apply')}
                  </button>
                  <button
                    type="button"
                    className="button"
                    data-testid="transform-cancel"
                    onClick={onCancelTransformSession}
                  >
                    {t('common.cancel')}
                  </button>
                </ClampedTransformToolbar>
              </>
            )
          })()
        : null}

      {floatingPasteSession !== null
        ? (() => {
            const fp = floatingPasteSession
            const rw = Math.max(1, fp.clipboard.width)
            const rh = Math.max(1, fp.clipboard.height)
            const cx = fp.destX + fp.dx + rw / 2
            const cy = fp.destY + fp.dy + rh / 2
            const hw = (rw * Math.abs(fp.scaleX)) / 2
            const hh = (rh * Math.abs(fp.scaleY)) / 2
            const rad = (fp.rotationDeg * Math.PI) / 180
            const cos = Math.cos(rad)
            const sin = Math.sin(rad)
            const rotPt = (lx: number, ly: number): Point => ({
              x: cx + lx * cos - ly * sin,
              y: cy + lx * sin + ly * cos,
            })
            const corners = fp.perspectiveMode
              ? fp.perspectiveCorners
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
            const pivotNorm = resolveTransformPivotNorm(fp.pivot)
            const pivotMarkerPt = computePivotWorldPoint({
              centerX: cx,
              centerY: cy,
              width: rw,
              height: rh,
              scaleX: fp.scaleX,
              scaleY: fp.scaleY,
              rotationDeg: fp.rotationDeg,
              pivotNormX: pivotNorm.px,
              pivotNormY: pivotNorm.py,
            })
            const pivotArm = Math.max(0.6, 5 / Math.max(1, renderedZoom))
            const minX = Math.min(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x)
            const maxX = Math.max(corners.tl.x, corners.tr.x, corners.br.x, corners.bl.x)
            const minY = Math.min(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y)
            const maxY = Math.max(corners.tl.y, corners.tr.y, corners.br.y, corners.bl.y)

            return (
              <>
                <svg
                  className="transform-box-svg"
                  viewBox={`0 0 ${width} ${height}`}
                  data-testid="floating-paste-overlay"
                  aria-hidden="true"
                >
                  <polygon
                    className="transform-box-poly"
                    points={`${corners.tl.x},${corners.tl.y} ${corners.tr.x},${corners.tr.y} ${corners.br.x},${corners.br.y} ${corners.bl.x},${corners.bl.y}`}
                  />
                  {fp.transformActive && !fp.perspectiveMode ? (
                    <>
                      <line
                        className="transform-rotate-stem"
                        x1={topMid.x}
                        y1={topMid.y}
                        x2={rotHandlePt.x}
                        y2={rotHandlePt.y}
                      />
                      <g className="transform-pivot-marker" data-testid="floating-paste-pivot-marker">
                        <line
                          x1={pivotMarkerPt.x - pivotArm}
                          y1={pivotMarkerPt.y}
                          x2={pivotMarkerPt.x + pivotArm}
                          y2={pivotMarkerPt.y}
                        />
                        <line
                          x1={pivotMarkerPt.x}
                          y1={pivotMarkerPt.y - pivotArm}
                          x2={pivotMarkerPt.x}
                          y2={pivotMarkerPt.y + pivotArm}
                        />
                        <circle
                          cx={pivotMarkerPt.x}
                          cy={pivotMarkerPt.y}
                          r={Math.max(0.35, 2.2 / Math.max(1, renderedZoom))}
                        />
                      </g>
                    </>
                  ) : null}
                </svg>
                <button
                  type="button"
                  className="transform-body-hit"
                  data-testid="floating-paste-move-area"
                  aria-label={t('viewport.pasteOverlayAria')}
                  style={{
                    left: `${minX * renderedZoom}px`,
                    top: `${minY * renderedZoom}px`,
                    width: `${Math.max(16, (maxX - minX) * renderedZoom)}px`,
                    height: `${Math.max(16, (maxY - minY) * renderedZoom)}px`,
                  }}
                  onPointerDown={(e) => onStartFloatingPasteDrag?.('move', e, fp)}
                />
                {fp.transformActive ? (
                  fp.perspectiveMode ? (
                    (['tl', 'tr', 'br', 'bl'] as const).map((cornerKey) => (
                      <button
                        key={cornerKey}
                        type="button"
                        className="transform-handle perspective"
                        data-testid={`floating-paste-handle-${cornerKey}`}
                        aria-label={t('viewport.extra.perspCornerAria', { corner: cornerKey })}
                        style={{
                          left: `${corners[cornerKey].x * renderedZoom}px`,
                          top: `${corners[cornerKey].y * renderedZoom}px`,
                        }}
                        onPointerDown={(e) => onStartFloatingPasteDrag?.(cornerKey, e, fp)}
                      />
                    ))
                  ) : (
                    <>
                      {affineHandles.map(([hKind, pt]) => (
                        <button
                          key={hKind}
                          type="button"
                          className="transform-handle"
                          data-testid={`floating-paste-handle-${hKind}`}
                          aria-label={t('viewport.extra.scaleHandleAria', { handle: hKind })}
                          style={{
                            left: `${pt.x * renderedZoom}px`,
                            top: `${pt.y * renderedZoom}px`,
                            cursor: computeRotatedResizeCursor(hKind, fp.rotationDeg + canvasRotation),
                          }}
                          onPointerDown={(e) => onStartFloatingPasteDrag?.(hKind, e, fp)}
                        />
                      ))}
                      <button
                        type="button"
                        className="transform-handle rotate"
                        data-testid="floating-paste-rotate"
                        aria-label={t('viewport.extra.rotHandleAria')}
                        style={{
                          left: `${rotHandlePt.x * renderedZoom}px`,
                          top: `${rotHandlePt.y * renderedZoom}px`,
                        }}
                        onPointerDown={(e) => onStartFloatingPasteDrag?.('rotate', e, fp)}
                      />
                    </>
                  )
                ) : null}
                <ClampedTransformToolbar
                  testId="floating-paste-toolbar"
                  anchorX={((minX + maxX) / 2) * renderedZoom}
                  anchorY={maxY * renderedZoom + 14}
                  topEdgeY={minY * renderedZoom}
                >
                  <button
                    type="button"
                    className={`mini-toggle ${fp.transformActive ? 'active' : ''}`}
                    data-testid="floating-paste-transform"
                    aria-pressed={fp.transformActive}
                    onClick={() =>
                      onUpdateFloatingPasteSession?.((s) => ({
                        ...s,
                        transformActive: !s.transformActive,
                      }))
                    }
                  >
                    {t('viewport.pasteTransform')}
                  </button>
                  {fp.transformActive ? (
                    <>
                      <button
                        type="button"
                        className={`mini-toggle ${fp.perspectiveMode ? 'active' : ''}`}
                        data-testid="floating-paste-perspective-toggle"
                        aria-pressed={fp.perspectiveMode}
                        onClick={() =>
                          onUpdateFloatingPasteSession?.((s) => ({
                            ...s,
                            perspectiveMode: !s.perspectiveMode,
                          }))
                        }
                      >
                        {t('viewport.perspectiveBadge')}
                      </button>
                      {!fp.perspectiveMode ? (
                        <>
                          <TransformPivotControl
                            pivot={fp.pivot}
                            testIdPrefix="floating-paste"
                            onChange={(nextPivot) =>
                              onUpdateFloatingPasteSession?.((s) => ({
                                ...s,
                                pivot: nextPivot,
                              }))
                            }
                          />
                          <TransformNumericControls
                            testIdPrefix="floating-paste"
                            baseWidth={rw}
                            baseHeight={rh}
                            dx={fp.dx}
                            dy={fp.dy}
                            scaleX={fp.scaleX}
                            scaleY={fp.scaleY}
                            rotationDeg={fp.rotationDeg}
                            isDirty={
                              fp.dx !== 0 ||
                              fp.dy !== 0 ||
                              fp.destX !== fp.originDestX ||
                              fp.destY !== fp.originDestY ||
                              Math.abs(fp.scaleX - 1) > 0.0001 ||
                              Math.abs(fp.scaleY - 1) > 0.0001 ||
                              Math.abs(fp.rotationDeg) > 0.0001 ||
                              fp.skewX !== 0 ||
                              fp.skewY !== 0
                            }
                            onChangeDx={(nextDx) =>
                              onUpdateFloatingPasteSession?.((s) => ({ ...s, dx: nextDx }))
                            }
                            onChangeDy={(nextDy) =>
                              onUpdateFloatingPasteSession?.((s) => ({ ...s, dy: nextDy }))
                            }
                            onChangeSize={(nextScaleX, nextScaleY) =>
                              onUpdateFloatingPasteSession?.((s) => ({
                                ...s,
                                scaleX: nextScaleX,
                                scaleY: nextScaleY,
                              }))
                            }
                            onChangeRotation={(nextRot) =>
                              onUpdateFloatingPasteSession?.((s) => ({ ...s, rotationDeg: nextRot }))
                            }
                            onFlipH={() =>
                              onUpdateFloatingPasteSession?.((s) => ({ ...s, scaleX: -s.scaleX }))
                            }
                            onFlipV={() =>
                              onUpdateFloatingPasteSession?.((s) => ({ ...s, scaleY: -s.scaleY }))
                            }
                            onRotate90={() =>
                              onUpdateFloatingPasteSession?.((s) => ({
                                ...s,
                                rotationDeg: normalizeClockwise90(s.rotationDeg),
                              }))
                            }
                            onReset={() =>
                              onUpdateFloatingPasteSession?.((s) => ({
                                ...s,
                                destX: s.originDestX,
                                destY: s.originDestY,
                                dx: 0,
                                dy: 0,
                                scaleX: 1,
                                scaleY: 1,
                                rotationDeg: 0,
                                skewX: 0,
                                skewY: 0,
                                perspectiveCorners: {
                                  tl: { x: s.originDestX, y: s.originDestY },
                                  tr: { x: s.originDestX + rw, y: s.originDestY },
                                  br: { x: s.originDestX + rw, y: s.originDestY + rh },
                                  bl: { x: s.originDestX, y: s.originDestY + rh },
                                },
                              }))
                            }
                            onCommit={() => onCommitFloatingPasteSession?.()}
                            onCancel={() => onCancelFloatingPasteSession?.()}
                          />
                        </>
                      ) : (
                        <span className="tabular">{t('viewport.rotLabel', { deg: fp.rotationDeg })}</span>
                      )}
                    </>
                  ) : null}
                  <button
                    type="button"
                    className="button button-accent"
                    data-testid="floating-paste-apply"
                    onClick={() => onCommitFloatingPasteSession?.()}
                  >
                    {t('common.apply')}
                  </button>
                  <button
                    type="button"
                    className="button"
                    data-testid="floating-paste-cancel"
                    onClick={() => onCancelFloatingPasteSession?.()}
                  >
                    {t('common.cancel')}
                  </button>
                </ClampedTransformToolbar>
              </>
            )
          })()
        : null}

      {editingPerspectiveGuides && perspectiveGuides !== null && perspectiveGuides !== undefined ? (
        <>
          <div
            className="perspective-edit-bar transform-toolbar bevel-panel"
            data-testid="perspective-edit-bar"
            style={{
              position: 'absolute',
              top: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 'calc(var(--z-canvas) + 10)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 8px',
              whiteSpace: 'nowrap',
              fontSize: '11px',
              touchAction: 'none',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {(['1-point', '2-point', '3-point', 'custom'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`mini-toggle ${perspectiveGuides.mode === mode ? 'active' : ''}`}
                data-testid={`perspective-preset-${mode}`}
                onClick={() => onSelectPerspectivePreset?.(mode)}
              >
                {mode === '1-point'
                  ? t('grid.perspective.1point')
                  : mode === '2-point'
                    ? t('grid.perspective.2point')
                    : mode === '3-point'
                      ? t('grid.perspective.3point')
                      : t('grid.perspective.custom')}
              </button>
            ))}
            <button
              type="button"
              className="button button-accent"
              data-testid="perspective-edit-done"
              onClick={onFinishPerspectiveEdit}
            >
              {t('grid.perspective.done')}
            </button>
          </div>

          {perspectiveGuides.showHorizon !== false ? (
            <button
              type="button"
              className="perspective-horizon-handle transform-handle"
              data-testid="perspective-horizon-handle"
              aria-label={t('viewport.extra.horizonHandle')}
              title={t('viewport.extra.horizonHandle')}
              style={{
                position: 'absolute',
                left: `${(width / 2) * renderedZoom}px`,
                top: `${(perspectiveGuides.horizonY ?? Math.round(height / 2)) * renderedZoom}px`,
                width: 32,
                height: 12,
                transform: 'translate(-50%, -50%)',
                borderRadius: 4,
                border: '2px solid #ffffff',
                background: perspectiveGuides.color || '#f59e0b',
                boxShadow: '0 1px 4px rgb(0 0 0 / 70%)',
                cursor: 'ns-resize',
                touchAction: 'none',
                zIndex: 'calc(var(--z-canvas) + 6)',
              }}
              onPointerDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onStartPerspectiveHorizonDrag?.(e)
              }}
            />
          ) : null}

          {perspectiveGuides.points.map((pt, idx) => (
            <button
              key={pt.id || `vp-${idx}`}
              type="button"
              className="perspective-vp-handle transform-handle perspective"
              data-testid={`perspective-vp-handle-${idx}`}
              aria-label={t('viewport.extra.vanishingPoint', { index: idx + 1 })}
              title={t('viewport.extra.vanishingPoint', { index: idx + 1 })}
              style={{
                position: 'absolute',
                left: `${pt.x * renderedZoom}px`,
                top: `${pt.y * renderedZoom}px`,
                width: 14,
                height: 14,
                transform: 'translate(-50%, -50%)',
                borderRadius: '999px',
                border: '2px solid #ffffff',
                background: perspectiveGuides.color || '#f59e0b',
                boxShadow: '0 1px 4px rgb(0 0 0 / 70%)',
                cursor: 'grab',
                touchAction: 'none',
                zIndex: 'calc(var(--z-canvas) + 7)',
              }}
              onPointerDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onStartPerspectiveVpDrag?.(pt.id, e)
              }}
            />
          ))}
        </>
      ) : null}
    </>
  )
}
