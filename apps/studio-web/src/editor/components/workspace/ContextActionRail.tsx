import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'
import type { Id, ProjectDocument } from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import { Icon } from '../../icons'
import {
  clearSelectionInWorking,
  flipWorkingBuffer,
  invertEditorSelection,
  rotateWorkingBuffer90,
  type BrushMode,
  type BucketOptions,
  type DitherPattern,
  type EditorSelection,
  type SamplingMode,
  type SelectionCombineMode,
  type SelectionShapeType,
  type ShapeMode,
  type ToolId,
} from '../../model'
import { rotateWorkingBufferAngle, type LiquifyMode } from '../../pixquareTools'
import type { WorkspacePreferences } from '../SettingsModal'

function RailRangeControl({
  value,
  min,
  max,
  step,
  glyph,
  title,
  dialogLabel,
  testId,
  popoverId,
  active,
  onChange,
}: {
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step: number
  readonly glyph: string
  readonly title: string
  readonly dialogLabel: string
  readonly testId: string
  readonly popoverId: string
  readonly active: boolean
  readonly onChange: (value: number) => void
}) {
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const sliderRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    function placePopover(): void {
      const trigger = triggerRef.current
      if (trigger === null) return
      const rect = trigger.getBoundingClientRect()
      const width = Math.min(176, window.innerWidth - 16)
      const leftHanded = trigger.closest('.left-handed') !== null
      const preferred = leftHanded ? rect.right + 8 : rect.left - width - 8
      const left = Math.max(8, Math.min(preferred, window.innerWidth - width - 8))
      const top = Math.max(8, Math.min(rect.top, window.innerHeight - 78))
      setPlace({ top, left, width })
    }
    placePopover()
    sliderRef.current?.focus()
    function onPointerDown(event: PointerEvent): void {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      setOpen(false)
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', placePopover)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', placePopover)
    }
  }, [open])

  return (
    <div className="stabilizer-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={`stabilizer-trigger ${active ? 'active' : ''} ${open ? 'open' : ''}`}
        data-testid={`${testId}-toggle`}
        aria-expanded={open}
        aria-controls={popoverId}
        title={title}
        aria-label={`${dialogLabel} ${value}%`}
        onClick={() => setOpen((current) => !current)}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <span>{glyph}</span>
        <span className="tabular">{value}</span>
      </button>
      {open
        ? createPortal(
            <div
              ref={popoverRef}
              id={popoverId}
              className="stabilizer-popover bevel-panel"
              role="dialog"
              aria-label={dialogLabel}
              data-testid={`${testId}-popover`}
              style={
                place === null
                  ? undefined
                  : { top: place.top, left: place.left, width: place.width }
              }
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="stabilizer-popover-head">
                <span>{dialogLabel}</span>
                <span className="tabular" data-testid={`${testId}-value`}>
                  {value}%
                </span>
              </div>
              <input
                ref={sliderRef}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                data-testid={testId}
                aria-label={dialogLabel}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={value}
                aria-valuetext={`${value}%`}
                onChange={(event) => onChange(Number(event.target.value))}
              />
            </div>,
            triggerRef.current?.closest('.studio') ?? document.querySelector('.studio') ?? document.body,
          )
        : null}
    </div>
  )
}

export interface ContextActionRailProps {
  readonly tool: ToolId
  readonly shapeMode: ShapeMode
  readonly brushMode: BrushMode
  readonly ditherPattern: DitherPattern
  readonly selectionType: SelectionShapeType
  readonly selectionMode: SelectionCombineMode
  readonly selection: EditorSelection | null
  readonly bucketOptions: BucketOptions
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly width: number
  readonly height: number
  readonly prefs: WorkspacePreferences
  readonly previewOpen: boolean
  readonly polygonSides: number
  readonly polygonCornerRadius: number
  readonly shapePerfectRatio: boolean
  readonly shapeCenterOrigin: boolean
  readonly strokeAutoAa: boolean
  readonly perfectAngle: boolean
  readonly lineCurveMode: boolean
  readonly liquifyMode: LiquifyMode
  readonly sprayMode: 'size' | 'opacity'
  readonly sprayIntensity: number
  readonly watercolorMode: boolean
  readonly stabilizer: number
  readonly rotAngleDeg: number
  readonly notify: (message: string) => void
  readonly onSetShapeMode: (mode: ShapeMode) => void
  readonly onSetPolygonSides: Dispatch<SetStateAction<number>>
  readonly onSetPolygonCornerRadius: Dispatch<SetStateAction<number>>
  readonly onToggleShapePerfectRatio: () => void
  readonly onToggleShapeCenterOrigin: () => void
  readonly onToggleStrokeAutoAa: () => void
  readonly onTogglePerfectAngle: () => void
  readonly onToggleLineCurveMode: () => void
  readonly onSetLiquifyMode: (mode: LiquifyMode) => void
  readonly onSelectBrushMode: (mode: BrushMode) => void
  readonly onSetDitherPattern: (pattern: DitherPattern) => void
  readonly onSetSprayMode: (mode: 'size' | 'opacity') => void
  readonly onSetSprayIntensity: (value: number) => void
  readonly onToggleWatercolorMode: () => void
  readonly onSetStabilizer: (value: number) => void
  readonly onSetRotAngleDeg: (angle: number) => void
  readonly onUpdatePrefs: Dispatch<SetStateAction<WorkspacePreferences>>
  readonly onUpdateBucketOptions: Dispatch<SetStateAction<BucketOptions>>
  readonly onSetSelectionType: (type: SelectionShapeType) => void
  readonly onSetSelectionMode: (mode: SelectionCombineMode) => void
  readonly onUpdateSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly onApplyCelOperation: (
    label: string,
    op: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: { readonly clearOffCanvas?: boolean },
  ) => void
  readonly onSelectAllLayerContent: () => void
  readonly onCopySelection: () => void
  readonly onClearSelection: () => void
  readonly onFitView: () => void
  readonly onTogglePreview: () => void
  readonly onExport: () => void
}

export function ContextActionRail({
  tool,
  shapeMode,
  brushMode,
  ditherPattern,
  selectionType,
  selectionMode,
  selection,
  bucketOptions,
  documentModel,
  activeLayerId,
  width,
  height,
  prefs,
  previewOpen,
  polygonSides,
  polygonCornerRadius,
  shapePerfectRatio,
  shapeCenterOrigin,
  strokeAutoAa,
  perfectAngle,
  lineCurveMode,
  liquifyMode,
  sprayMode,
  sprayIntensity,
  watercolorMode,
  stabilizer,
  rotAngleDeg,
  notify,
  onSetShapeMode,
  onSetPolygonSides,
  onSetPolygonCornerRadius,
  onToggleShapePerfectRatio,
  onToggleShapeCenterOrigin,
  onToggleStrokeAutoAa,
  onTogglePerfectAngle,
  onToggleLineCurveMode,
  onSetLiquifyMode,
  onSelectBrushMode,
  onSetDitherPattern,
  onSetSprayMode,
  onSetSprayIntensity,
  onToggleWatercolorMode,
  onSetStabilizer,
  onSetRotAngleDeg,
  onUpdatePrefs,
  onUpdateBucketOptions,
  onSetSelectionType,
  onSetSelectionMode,
  onUpdateSelection,
  onApplyCelOperation,
  onSelectAllLayerContent,
  onCopySelection,
  onClearSelection,
  onFitView,
  onTogglePreview,
  onExport,
}: ContextActionRailProps) {
  return (
    <aside
      className="context-rail bevel-panel"
      aria-label="Contextual actions"
      data-testid="contextual-menu"
    >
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
              data-testid={`shape-mode-${modeId}`}
              title={label}
              aria-label={label}
              onClick={() => {
                onSetShapeMode(modeId)
                notify(label)
              }}
            >
              <Icon name={icon} />
            </button>
          ))}
          {shapeMode === 'polygon-outline' || shapeMode === 'polygon-filled' ? (
            <button
              type="button"
              className="context-pill-btn tabular"
              data-testid="shape-polygon-sides"
              title="Cycle polygon sides (3..10)"
              onClick={() => onSetPolygonSides((s) => (s >= 10 ? 3 : s + 1))}
            >
              {polygonSides}pts
            </button>
          ) : null}
          {!shapeMode.startsWith('ellipse') ? (
            <label
              className="context-range-wrap"
              title={`Polygon corner radius: ${polygonCornerRadius}px`}
            >
              <span className="tabular">R{polygonCornerRadius}</span>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={polygonCornerRadius}
                data-testid="shape-corner-radius"
                aria-label="Polygon corner radius"
                onChange={(e) => onSetPolygonCornerRadius(Number(e.target.value))}
              />
            </label>
          ) : null}
          <button
            type="button"
            className={`context-pill-btn ${shapePerfectRatio ? 'active' : ''}`}
            title="Lock 1:1 Square / Circle aspect ratio"
            onClick={onToggleShapePerfectRatio}
          >
            1:1
          </button>
          <button
            type="button"
            className={`context-pill-btn ${shapeCenterOrigin ? 'active' : ''}`}
            title="Draw shape from center"
            onClick={onToggleShapeCenterOrigin}
          >
            Ctr
          </button>
          <button
            type="button"
            className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
            data-testid="ctx-auto-aa"
            title="Live Auto Anti-Aliasing on shape commit"
            onClick={onToggleStrokeAutoAa}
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
            onClick={onTogglePerfectAngle}
          >
            Ang
          </button>
          <button
            type="button"
            className={`context-btn ${lineCurveMode ? 'active' : ''}`}
            title="Toggle Cubic Bezier Curve mode"
            aria-label="Toggle curve mode"
            onClick={onToggleLineCurveMode}
          >
            <Icon name="curve" />
          </button>
          <button
            type="button"
            className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
            data-testid="ctx-auto-aa"
            title="Live Auto Anti-Aliasing on line commit"
            onClick={onToggleStrokeAutoAa}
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
                onSetLiquifyMode(m)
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
              ['spray-opacity', 'spray-opacity', 'Spray with opacity brush'],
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
              data-testid={`brush-mode-${modeId}`}
              title={label}
              aria-label={label}
              onClick={() => onSelectBrushMode(modeId)}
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
                  patterns[(patterns.indexOf(ditherPattern) + 1) % patterns.length] ?? 'bayer-4x4'
                onSetDitherPattern(next)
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
          {brushMode === 'spray' || brushMode === 'spray-opacity' ? (
            <>
              <button
                type="button"
                className={`context-pill-btn ${brushMode === 'spray-opacity' || sprayMode === 'opacity' ? 'active' : ''}`}
                data-testid="spray-mode"
                title="Toggle Spray Mode: Size vs Opacity"
                onClick={() => {
                  const isOpacityActive = brushMode === 'spray-opacity' || sprayMode === 'opacity'
                  const next = isOpacityActive ? 'size' : 'opacity'
                  onSetSprayMode(next)
                  onSelectBrushMode(next === 'opacity' ? 'spray-opacity' : 'spray')
                }}
              >
                {brushMode === 'spray-opacity' || sprayMode === 'opacity' ? 'SprAlpha' : 'SprSize'}
              </button>
              <RailRangeControl
                value={sprayIntensity}
                min={10}
                max={100}
                step={1}
                glyph="Sp"
                title="Spray density. Higher values place more droplets."
                dialogLabel="Spray density"
                testId="spray-intensity"
                popoverId="spray-density-popover"
                active={false}
                onChange={onSetSprayIntensity}
              />
            </>
          ) : null}
          <button
            type="button"
            className={`context-pill-btn ${watercolorMode ? 'active' : ''}`}
            data-testid="brush-watercolor"
            title="Watercolor accumulation mode (build up opacity across stroke)"
            aria-label="Toggle watercolor brush mode"
            onClick={onToggleWatercolorMode}
          >
            WC
          </button>
          <button
            type="button"
            className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
            title="Pixel-perfect 1px brush"
            aria-label="Pixel perfect brush"
            onClick={() =>
              onUpdatePrefs((p) => {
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
            onClick={onToggleStrokeAutoAa}
          >
            AA
          </button>
          <RailRangeControl
            value={stabilizer}
            min={0}
            max={100}
            step={5}
            glyph="St"
            title="Stroke stabilizer. Smooths the pointer path. 0% is off."
            dialogLabel="Stroke stabilizer"
            testId="brush-stabilizer"
            popoverId="stroke-stabilizer-popover"
            active={stabilizer > 0}
            onChange={onSetStabilizer}
          />
        </div>
      ) : null}

      {tool === 'eraser' ? (
        <div className="context-group">
          <button
            type="button"
            className={`context-btn ${brushMode !== 'round' && brushMode !== 'spray' && brushMode !== 'spray-opacity' ? 'active' : ''}`}
            title="Square eraser tip"
            aria-label="Square eraser tip"
            onClick={() => {
              onSelectBrushMode('square')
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
              onSelectBrushMode('round')
              notify('Round eraser')
            }}
          >
            <Icon name="ellipse" />
          </button>
          <button
            type="button"
            className={`context-btn ${brushMode === 'spray' ? 'active' : ''}`}
            title="Spray eraser tip"
            aria-label="Spray eraser tip"
            onClick={() => {
              onSelectBrushMode('spray')
              notify('Spray eraser')
            }}
          >
            <Icon name="spray" />
          </button>
          <button
            type="button"
            className={`context-btn ${brushMode === 'spray-opacity' ? 'active' : ''}`}
            title="Spray with opacity eraser tip"
            aria-label="Spray with opacity eraser tip"
            onClick={() => {
              onSelectBrushMode('spray-opacity')
              notify('Spray with opacity eraser')
            }}
          >
            <Icon name="spray-opacity" />
          </button>
          {brushMode === 'spray' || brushMode === 'spray-opacity' ? (
            <RailRangeControl
              value={sprayIntensity}
              min={10}
              max={100}
              step={1}
              glyph="Sp"
              title="Spray density. Higher values place more droplets."
              dialogLabel="Spray density"
              testId="eraser-spray-intensity"
              popoverId="eraser-spray-density-popover"
              active={false}
              onChange={onSetSprayIntensity}
            />
          ) : null}
          <button
            type="button"
            className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
            title="Pixel-perfect 1px eraser"
            aria-label="Pixel perfect eraser"
            onClick={() =>
              onUpdatePrefs((p) => {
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
              onApplyCelOperation('Flip cel horizontally', (w, doc) =>
                flipWorkingBuffer(
                  w,
                  width,
                  height,
                  'horizontal',
                  doc.palette,
                  selection?.rect ?? null,
                ),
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
              onApplyCelOperation('Flip cel vertically', (w, doc) =>
                flipWorkingBuffer(
                  w,
                  width,
                  height,
                  'vertical',
                  doc.palette,
                  selection?.rect ?? null,
                ),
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
              onApplyCelOperation('Rotate cel 90° CW', (w, doc) =>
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
              onApplyCelOperation(`RotSprite rotate +${rotAngleDeg}°`, (w, doc) =>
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
              onSetRotAngleDeg(next)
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
                onClearSelection()
              } else {
                onApplyCelOperation(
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
              onUpdateBucketOptions((o) => {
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
              onUpdateBucketOptions((o) => {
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
              onUpdateBucketOptions((o) => {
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
              onUpdateBucketOptions((o) => {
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
              onUpdateBucketOptions((o) => {
                const order: readonly SamplingMode[] = [
                  'current-layer',
                  'all-layers',
                  'specific-layer',
                ]
                const curr = o.samplingMode ?? 'current-layer'
                const next = order[(order.indexOf(curr) + 1) % order.length] ?? 'current-layer'
                const fallbackLayerId =
                  next === 'specific-layer'
                    ? (o.samplingLayerId ?? documentModel.rootLayerIds[0] ?? activeLayerId)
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
              value={bucketOptions.samplingLayerId ?? activeLayerId}
              onChange={(e) =>
                onUpdateBucketOptions((o) => ({ ...o, samplingLayerId: e.target.value }))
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
                onUpdateBucketOptions((o) => {
                  const list: readonly ('none' | DitherPattern)[] = [
                    'none',
                    'bayer-4x4',
                    'noise',
                    'stripe-h',
                  ]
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
                onSetSelectionType(typeId)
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
              onSetSelectionMode(next)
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
            onClick={onSelectAllLayerContent}
          >
            <Icon name="select-all" />
          </button>
          <button
            type="button"
            className="context-btn"
            title="Invert selection mask"
            aria-label="Invert selection"
            onClick={() => {
              onUpdateSelection((curr) => invertEditorSelection(curr, width, height))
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
            onClick={onCopySelection}
          >
            <Icon name="duplicate" />
          </button>
          <button
            type="button"
            className="context-btn"
            title="Clear selection (Del)"
            aria-label="Clear selection"
            onClick={onClearSelection}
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
          onClick={() => onUpdatePrefs((p) => ({ ...p, showPixelGrid: !p.showPixelGrid }))}
        >
          <Icon name="grid" />
        </button>
        <button
          type="button"
          className={`context-btn ${prefs.tiledMode ? 'active' : ''}`}
          title="Toggle 3×3 tiled mode"
          aria-label="Toggle tiled mode"
          onClick={() => onUpdatePrefs((p) => ({ ...p, tiledMode: !p.tiledMode }))}
        >
          <Icon name="tiles" />
        </button>
        <button
          type="button"
          className="context-btn"
          aria-label="Fit view"
          title="Fit view"
          onClick={onFitView}
        >
          <Icon name="fit-view" />
        </button>
        <button
          type="button"
          className={`context-btn ${previewOpen ? 'active' : ''}`}
          aria-label="Toggle preview"
          title="Toggle preview"
          onClick={onTogglePreview}
        >
          <Icon name="eye" />
        </button>
        <button
          type="button"
          className="context-btn"
          data-testid="export"
          aria-label="Export PNG"
          title="Export PNG"
          onClick={onExport}
        >
          <Icon name="export" />
        </button>
      </div>
    </aside>
  )
}
