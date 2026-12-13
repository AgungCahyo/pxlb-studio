import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { Cel, ProjectDocument } from '@pxlb/document'
import type { GridConfig } from '../grid/gridConfig'
import {
  createStrokePath,
  extendStrokePath,
  type FloatPoint,
  type StrokePathState,
} from '../utils/strokePath'
import { commitWorkingBuffer, createWorkingFromImmutable, type WorkingPixelBuffer } from '@pxlb/engine'
import type { WorkspacePreferences } from '../components/SettingsModal'
import type {
  LineCurveSession,
  LinePolylineSession,
  StrokeSession,
} from '../config/workspaceDefaults'
import type { EditorHistory } from '../history'
import {
  applyAdvancedBucketFill,
  applySymmetryPoint,
  createStrokeCompositor,
  createStrokeOpacityBlendContext,
  hexToRgb,
  isBaseLayer,
  isLayerEffectivelyLocked,
  linePoints,
  materializeCelForCanvasEdit,
  nearestPaletteIndexForRgb,
  paintPixelWithOpacity,
  pixelInsideDocument,
  polygonFillPoints,
  resolveColorIndex,
  resolveStrokeOpacityParams,
  snapPointToActiveGuides,
  syncLinkedCelBuffer,
  syncMatchingTilemapCells,
  type BrushMode,
  type BucketOptions,
  type DitherPattern,
  type EditorSelection,
  type EditorSnapshot,
  type Point,
  type ShadingMode,
  type ShapeMode,
  type SymmetryGroup,
  type ToolId,
} from '../model'
import {
  applyAutoAntiAliasing,
  applyBlurStamp,
  applyLiquifyBrush,
  evaluatePressureCurve,
  rasterizeShapePoints,
  resolveShapeBounds,
  advanceStabilizer,
  snapPointToPixelAngle,
  stampCustomBrush,
  stampCustomObject,
  type CustomBrushStamp,
  type CustomObjectStamp,
  type LiquifyMode,
  type PressureCurvePreset,
} from '../pixquareTools'
import type {
  CustomGridOptions,
  IsometricGridOptions,
  PerspectiveGuideOptions,
} from '../render'
import {
  buildDefaultBezierControlPoints,
  type PaintWithSymmetryStampOptions,
} from './useOverlaySessions'
import { translateActive } from '../locale'
import {
  DEFAULT_LIGHTING_TOOL_OPTIONS,
  isLightingTool,
  paintLightBeamDrag,
  paintLightBrushSegment,
  paintLightStreakDrag,
  paintLightTrailPath,
  paintNeonPenPath,
  type LightingToolId,
  type LightingToolOptions,
} from '../effects/lightingTools'

export function resolveStrokeActionLabel({
  erasing,
  zeroOpacityErase,
  activeObjectName,
  activeTool,
  liquifyMode,
  lineCurveMode,
  shapeMode,
  activeBrushMode,
  isContour,
  activeShading,
}: {
  readonly erasing: boolean
  readonly zeroOpacityErase: boolean
  readonly activeObjectName: string | null
  readonly activeTool: ToolId
  readonly liquifyMode: LiquifyMode
  readonly lineCurveMode: boolean
  readonly shapeMode: ShapeMode
  readonly activeBrushMode: BrushMode
  readonly isContour: boolean
  readonly activeShading: ShadingMode
}): string {
  if (erasing) {
    return zeroOpacityErase ? translateActive('msg.stroke.eraseZero') : translateActive('msg.stroke.erase')
  }
  if (activeObjectName !== null) {
    return translateActive('msg.stroke.stamp', { name: activeObjectName })
  }
  if (activeTool === 'liquify') {
    return translateActive('msg.stroke.liquify', { mode: liquifyMode })
  }
  if (activeTool === 'light-brush') return translateActive('tool.lightBrush')
  if (activeTool === 'light-beam') return translateActive('tool.lightBeam')
  if (activeTool === 'light-streak') return translateActive('tool.lightStreak')
  if (activeTool === 'light-trail') return translateActive('tool.lightTrail')
  if (activeTool === 'neon-pen') return translateActive('tool.neonPen')
  if (activeTool === 'line') {
    return lineCurveMode ? translateActive('msg.bezierCurveCommit') : translateActive('msg.stroke.line')
  }
  if (activeTool === 'rect') {
    return shapeMode.startsWith('polygon')
      ? translateActive('msg.stroke.polygon')
      : translateActive('msg.stroke.shape')
  }
  if (activeBrushMode === 'blur') return translateActive('msg.stroke.blur')
  if (isContour) return translateActive('msg.stroke.contour')
  if (activeShading !== 'off') return translateActive('msg.stroke.shade', { mode: activeShading })
  return translateActive('msg.stroke.brush')
}

export function computeEffectiveBrushSize({
  baseSize,
  pressure,
  curve,
  gamma,
  pressureSizeEnabled,
  activeTool,
}: {
  readonly baseSize: number
  readonly pressure: number
  readonly curve: PressureCurvePreset | undefined
  readonly gamma: number
  readonly pressureSizeEnabled: boolean
  readonly activeTool: ToolId
}): number {
  const clampedPressure = Math.max(0.05, Math.min(1, Number.isFinite(pressure) ? pressure : 1))
  const pressureCurveVal = evaluatePressureCurve(clampedPressure, curve, gamma)
  return pressureSizeEnabled &&
    clampedPressure < 0.99 &&
    activeTool !== 'line' &&
    activeTool !== 'rect'
    ? Math.max(1, Math.round(baseSize * pressureCurveVal))
    : baseSize
}

export interface UseStrokeEngineParams {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly strokeRef: MutableRefObject<StrokeSession | null>
  readonly toolRef: MutableRefObject<ToolId>
  readonly shapeModeRef: MutableRefObject<ShapeMode>
  readonly brushModeRef: MutableRefObject<BrushMode>
  readonly ditherPatternRef: MutableRefObject<DitherPattern>
  readonly shadingModeRef: MutableRefObject<ShadingMode>
  readonly bucketOptionsRef: MutableRefObject<BucketOptions>
  readonly brushSizeRef: MutableRefObject<number>
  readonly brushOpacityRef: MutableRefObject<number>
  readonly prefsRef: MutableRefObject<WorkspacePreferences>
  readonly symmetryGroupsRef: MutableRefObject<SymmetryGroup[]>
  readonly symmetryOpenRef: MutableRefObject<boolean>
  readonly paletteLockedRef: MutableRefObject<boolean>
  readonly snapToGuidesRef: MutableRefObject<boolean>
  readonly gridConfigRef?: MutableRefObject<GridConfig>
  readonly customGridRef: MutableRefObject<CustomGridOptions>
  readonly isometricGridRef: MutableRefObject<IsometricGridOptions>
  readonly perspectiveGuidesRef: MutableRefObject<PerspectiveGuideOptions>
  readonly activeCustomObjectIdRef: MutableRefObject<string | null>
  readonly customObjectsRef: MutableRefObject<CustomObjectStamp[]>
  readonly activeCustomBrushIdRef: MutableRefObject<string | null>
  readonly customBrushesRef: MutableRefObject<CustomBrushStamp[]>
  readonly activeColorRef: MutableRefObject<string>
  readonly activeAlphaRef: MutableRefObject<number>
  readonly watercolorModeRef: MutableRefObject<boolean>
  readonly sprayModeRef: MutableRefObject<'size' | 'opacity'>
  readonly sprayIntensityRef: MutableRefObject<number>
  readonly liquifyModeRef: MutableRefObject<LiquifyMode>
  readonly liquifyIntensityRef: MutableRefObject<number>
  readonly stabilizerRef: MutableRefObject<number>
  readonly lineCurveModeRef: MutableRefObject<boolean>
  readonly perfectAngleRef: MutableRefObject<boolean>
  readonly shapePerfectRatioRef: MutableRefObject<boolean>
  readonly shapeCenterOriginRef: MutableRefObject<boolean>
  readonly polygonSidesRef: MutableRefObject<number>
  readonly polygonCornerRadiusRef: MutableRefObject<number>
  readonly shapeModifierRef?: MutableRefObject<'none' | 'move' | 'rotate'>
  readonly onShapeDragChange?: (active: boolean) => void
  readonly lightingToolOptionsRef?: MutableRefObject<LightingToolOptions>
  readonly onLightingDragPreviewChange?: (
    preview: {
      readonly tool: LightingToolId
      readonly origin: Point
      readonly end: Point
    } | null,
  ) => void
  readonly strokeAutoAaRef: MutableRefObject<boolean>
  readonly selectionRef: MutableRefObject<EditorSelection | null>
  readonly lineCurveSessionRef: MutableRefObject<LineCurveSession | null>
  readonly setLineCurveSession: Dispatch<SetStateAction<LineCurveSession | null>>
  readonly linePolylineSessionRef: MutableRefObject<LinePolylineSession | null>
  readonly setLinePolylineSession: Dispatch<SetStateAction<LinePolylineSession | null>>
  readonly previousColor: string
  readonly findActiveCel: (current: EditorSnapshot) => Cel | null
  readonly paintWithSymmetry: (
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
  ) => boolean
  readonly redrawLineCurveSession: (curve: LineCurveSession) => void
  readonly redrawLinePolylineSession: (poly: LinePolylineSession) => void
  readonly renderCompositeToCanvas: (pixels: Uint8ClampedArray) => void
  readonly commitDocument: (
    next: EditorSnapshot | ProjectDocument,
    label: string,
    options?: { readonly countAsStroke?: boolean },
  ) => void
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

/** One pointer sample: sub-pixel document position plus normalised pressure. */
export interface StrokeSample extends FloatPoint {
  readonly pressure: number
}

interface PixelPerfectTailBackup {
  readonly offsets: number[]
  readonly prevBytes: number[]
  readonly prevTouched: number[]
  readonly hasPreOverlap: boolean
}

interface PixelPerfectIncrementalState {
  filtered: Point[]
  counts: Map<number, number>
  tailBackup: PixelPerfectTailBackup | null
}

const pixelPerfectSessionState = new WeakMap<StrokeSession, PixelPerfectIncrementalState>()

function collectUniqueSymmetryOffsets(
  point: Point,
  docWidth: number,
  docHeight: number,
  symmetryGroups: readonly SymmetryGroup[],
  symmetryOpen: boolean,
): number[] {
  const targets = applySymmetryPoint(point, symmetryGroups, symmetryOpen)
  const offsets: number[] = []
  for (let i = 0; i < targets.length; i += 1) {
    const t = targets[i]!
    if (t.x < 0 || t.y < 0 || t.x >= docWidth || t.y >= docHeight) continue
    const off = t.y * docWidth + t.x
    if (!offsets.includes(off)) {
      offsets.push(off)
    }
  }
  return offsets
}

function capturePixelPerfectTailBackup(
  offsets: readonly number[],
  working: WorkingPixelBuffer,
  blendCtx: StrokeSession['blendCtx'],
  counts: ReadonlyMap<number, number>,
): PixelPerfectTailBackup {
  const prevBytes: number[] = []
  const prevTouched: number[] = []
  const isRgba = working.kind === 'rgba8'
  let hasPreOverlap = false
  for (let i = 0; i < offsets.length; i += 1) {
    const off = offsets[i]!
    if ((counts.get(off) ?? 0) > 0) hasPreOverlap = true
    if (isRgba) {
      const base = off * 4
      prevBytes.push(
        working.readByte(base),
        working.readByte(base + 1),
        working.readByte(base + 2),
        working.readByte(base + 3),
      )
    } else {
      prevBytes.push(working.readByte(off))
    }
    if (blendCtx !== undefined) {
      prevTouched.push(blendCtx.touchedMask[off] ?? 0)
    }
  }
  return { offsets: [...offsets], prevBytes, prevTouched, hasPreOverlap }
}

function restorePixelPerfectTailBackup(
  backup: PixelPerfectTailBackup,
  working: WorkingPixelBuffer,
  blendCtx: StrokeSession['blendCtx'],
): void {
  const isRgba = working.kind === 'rgba8'
  for (let i = 0; i < backup.offsets.length; i += 1) {
    const off = backup.offsets[i]!
    if (isRgba) {
      const base = off * 4
      const bIdx = i * 4
      working.writeByte(base, backup.prevBytes[bIdx]!)
      working.writeByte(base + 1, backup.prevBytes[bIdx + 1]!)
      working.writeByte(base + 2, backup.prevBytes[bIdx + 2]!)
      working.writeByte(base + 3, backup.prevBytes[bIdx + 3]!)
    } else {
      working.writeByte(off, backup.prevBytes[i]!)
    }
    if (blendCtx !== undefined) {
      blendCtx.touchedMask[off] = backup.prevTouched[i] ?? 0
    }
  }
}

export function useStrokeEngine({
  historyRef,
  strokeRef,
  toolRef,
  shapeModeRef,
  brushModeRef,
  ditherPatternRef,
  shadingModeRef,
  bucketOptionsRef,
  brushSizeRef,
  brushOpacityRef,
  prefsRef,
  symmetryGroupsRef,
  symmetryOpenRef,
  paletteLockedRef,
  snapToGuidesRef,
  gridConfigRef,
  customGridRef,
  isometricGridRef,
  perspectiveGuidesRef,
  activeCustomObjectIdRef,
  customObjectsRef,
  activeCustomBrushIdRef,
  customBrushesRef,
  activeColorRef,
  activeAlphaRef,
  watercolorModeRef,
  sprayModeRef,
  sprayIntensityRef,
  liquifyModeRef,
  liquifyIntensityRef,
  stabilizerRef,
  lineCurveModeRef,
  perfectAngleRef,
  shapePerfectRatioRef,
  shapeCenterOriginRef,
  polygonSidesRef,
  polygonCornerRadiusRef,
  shapeModifierRef,
  onShapeDragChange,
  lightingToolOptionsRef,
  onLightingDragPreviewChange,
  strokeAutoAaRef,
  selectionRef,
  lineCurveSessionRef,
  setLineCurveSession,
  linePolylineSessionRef,
  setLinePolylineSession,
  previousColor,
  findActiveCel,
  paintWithSymmetry,
  redrawLineCurveSession,
  redrawLinePolylineSession,
  renderCompositeToCanvas,
  commitDocument,
  notify,
  setStatus,
}: UseStrokeEngineParams) {
  const stabilizerFollowRef = useRef<{
    session: StrokeSession
    x: number
    y: number
    targetX: number
    targetY: number
    pressure: number
  } | null>(null)
  const stabilizerSerialRef = useRef(0)
  const stabilizerPointerAtRef = useRef(0)
  const stabilizerCatchUpInvokeRef = useRef(false)
  const continueStrokeRef = useRef<(point: Point, pressure?: number, render?: boolean) => boolean>(() => false)
  const scheduleStabilizerCatchUpRef = useRef<() => void>(() => {})
  const previewRafRef = useRef<number | null>(null)
  const previewDirtyRef = useRef(false)

  const cancelScheduledPreview = useCallback((): void => {
    previewDirtyRef.current = false
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current)
      previewRafRef.current = null
    }
  }, [])

  const flushStrokePreview = useCallback((): void => {
    previewRafRef.current = null
    if (!previewDirtyRef.current) return
    previewDirtyRef.current = false
    const session = strokeRef.current
    if (session !== null) {
      renderCompositeToCanvas(session.compositor.renderPreview())
    }
  }, [renderCompositeToCanvas, strokeRef])

  const scheduleStrokePreview = useCallback((): void => {
    previewDirtyRef.current = true
    if (previewRafRef.current !== null) return
    previewRafRef.current = requestAnimationFrame(flushStrokePreview)
  }, [flushStrokePreview])

  useEffect(() => {
    return () => {
      if (previewRafRef.current !== null) {
        cancelAnimationFrame(previewRafRef.current)
        previewRafRef.current = null
      }
      previewDirtyRef.current = false
    }
  }, [])

  const snapPointWithGuides = useCallback(
    (pt: Point, doc: ProjectDocument): Point => {
      return snapPointToActiveGuides(pt, {
        snapEnabled: snapToGuidesRef.current,
        guides: doc.guides,
        gridConfig: gridConfigRef?.current ?? null,
        customGrid: customGridRef.current,
        isometricGrid: isometricGridRef.current,
        perspectiveGuides: perspectiveGuidesRef.current,
        canvasHeight: doc.canvas.height,
        threshold: 2,
        pixelSnap: prefsRef.current.pixelSnap,
      })
    },
    [customGridRef, gridConfigRef, isometricGridRef, perspectiveGuidesRef, prefsRef, snapToGuidesRef],
  )

  const isAnySnapActive = useCallback(
    (doc: ProjectDocument): boolean => {
      if (gridConfigRef?.current?.snapEnabled) return true
      if (prefsRef.current.pixelSnap) return true
      if (snapToGuidesRef.current && doc.guides.length > 0) return true
      if (perspectiveGuidesRef.current.enabled && Boolean(perspectiveGuidesRef.current.snapEnabled)) {
        return true
      }
      return false
    },
    [gridConfigRef, perspectiveGuidesRef, prefsRef, snapToGuidesRef],
  )

  const beginStroke = useCallback(
    (rawOriginPoint: Point, pressure = 1): void => {
      const current = historyRef.current.present
      const layer = current.document.layers[current.activeLayerId]
      if (layer?.kind === 'reference' || layer?.kind === 'group') {
        setStatus(
          translateActive('msg.cannotDrawKind', {
            kind: translateActive(`msg.layerKind.${layer.kind}`),
          }),
        )
        return
      }
      const cel = current.activeLayerId ? findActiveCel(current) : null
      if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
        setStatus(translateActive('msg.noEditableCel'))
        return
      }
      if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
        setStatus(translateActive('msg.layerLocked'))
        return
      }

      cancelScheduledPreview()
      const activeTool = toolRef.current
      const isGeometricSnapTool =
        activeTool === 'line' ||
        activeTool === 'rect' ||
        activeTool === 'light-beam' ||
        activeTool === 'light-streak'
      const shouldSnapStroke =
        (isGeometricSnapTool || Boolean(prefsRef.current.freehandSnap)) &&
        isAnySnapActive(current.document)
      const point = shouldSnapStroke
        ? snapPointWithGuides(rawOriginPoint, current.document)
        : rawOriginPoint
      const rawOpacity = brushOpacityRef.current
      const isLightActive = isLightingTool(activeTool)
      if (isLightActive && rawOpacity <= 0) {
        return
      }
      const isBlurMode = activeTool === 'brush' && brushModeRef.current === 'blur'
      const zeroOpacityErase =
        rawOpacity <= 0 &&
        ((activeTool === 'brush' && !isBlurMode) || activeTool === 'line' || activeTool === 'rect')
      const initialErasing = activeTool === 'eraser' || zeroOpacityErase
      const isRgbaDoc = current.document.colorMode === 'rgba8' || cel.buffer.kind === 'rgba8'

      const minPaletteIndex = isBaseLayer(current.document, current.activeLayerId) ? 0 : 1
      let resolution = initialErasing
        ? null
        : isRgbaDoc
          ? { document: current.document, index: 1 }
          : paletteLockedRef.current
            ? null
            : resolveColorIndex(current.document, activeColorRef.current, minPaletteIndex)
      if (!initialErasing && !isRgbaDoc && paletteLockedRef.current) {
        const existingIdx = current.document.palette.colors.findIndex(
          (c, idx) =>
            idx >= minPaletteIndex && c.toLowerCase() === activeColorRef.current.toLowerCase(),
        )
        if (existingIdx >= minPaletteIndex) {
          resolution = { document: current.document, index: existingIdx }
        } else {
          const rgb = hexToRgb(activeColorRef.current)
          const nearest = nearestPaletteIndexForRgb(current.document.palette, rgb.r, rgb.g, rgb.b)
          resolution = { document: current.document, index: nearest }
        }
      }
      const opacityParams = resolveStrokeOpacityParams(
        activeTool,
        isBlurMode && rawOpacity <= 0 ? 0 : rawOpacity,
        resolution?.index ?? 0,
      )
      if (!opacityParams.actingAsEraser && resolution === null) {
        setStatus(translateActive('msg.paletteFullChooseExisting'))
        return
      }
      const erasing = opacityParams.actingAsEraser
      let colorDocument = resolution?.document ?? current.document
      if (!erasing && !isRgbaDoc && !paletteLockedRef.current && isLightActive) {
        const customGlowHex = lightingToolOptionsRef?.current?.glowColor
        if (customGlowHex) {
          const glowRes = resolveColorIndex(colorDocument, customGlowHex, minPaletteIndex)
          if (glowRes !== null) colorDocument = glowRes.document
        }
      }
      const paletteIndex = opacityParams.paletteIndex
      const size = brushSizeRef.current
      const clampedPressure = Math.max(0.05, Math.min(1, Number.isFinite(pressure) ? pressure : 1))
      const effectiveStrokeSize = computeEffectiveBrushSize({
        baseSize: size,
        pressure: clampedPressure,
        curve: prefsRef.current.pressureCurve ?? 'linear',
        gamma: prefsRef.current.pressureCurveGamma ?? 1,
        pressureSizeEnabled: prefsRef.current.pressureSizeEnabled ?? true,
        activeTool,
      })
      const opacity = opacityParams.opacity
      const activeBrushMode = erasing
        ? brushModeRef.current === 'round'
          ? 'round'
          : brushModeRef.current === 'spray'
            ? 'spray'
            : brushModeRef.current === 'spray-opacity'
              ? 'spray-opacity'
              : brushModeRef.current === 'custom'
                ? 'custom'
                : 'square'
        : brushModeRef.current
      const baseDither = ditherPatternRef.current
      const activeDither =
        (prefsRef.current.pressureDitherEnabled ?? false) &&
        clampedPressure < 0.85 &&
        activeTool === 'brush'
          ? 'bayer-4x4'
          : baseDither
      const activeShading = erasing ? 'off' : shadingModeRef.current
      const selectionMask = selectionRef.current?.mask ?? null
      const isBase = isBaseLayer(colorDocument, current.activeLayerId)
      const alphaLock = (layer?.alphaLock ?? false) && !isBase
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(colorDocument, cel)

      const isTilemapLayer = layer?.kind === 'tilemap' && layer.tilemapConfig !== undefined
      const tilemapConfig = isTilemapLayer ? (layer.tilemapConfig ?? null) : null
      const tilemapContent = isTilemapLayer ? (cel.tilemapContent ?? null) : null
      const syncTilemap = isTilemapLayer && Boolean(tilemapConfig?.syncMatchingTiles)
      const tileWrap = prefsRef.current.tiledMode
        ? { width: colorDocument.canvas.width, height: colorDocument.canvas.height }
        : isTilemapLayer && tilemapConfig?.wrapEdges
          ? { width: tilemapConfig.tileWidth, height: tilemapConfig.tileHeight }
          : null
      const stampTileWrap =
        tileWrap !== null ? { tileWidth: tileWrap.width, tileHeight: tileWrap.height } : null

      const isShape = activeTool === 'line' || activeTool === 'rect'
      const isLightTool = isLightingTool(activeTool)
      const isContour = activeTool === 'brush' && activeBrushMode === 'contour'
      const isPixelPerfect =
        prefsRef.current.pixelPerfect &&
        (activeTool === 'brush' || activeTool === 'eraser') &&
        size === 1 &&
        (activeBrushMode === 'square' || activeBrushMode === 'round')
      const needsBase =
        isShape ||
        isPixelPerfect ||
        isContour ||
        syncTilemap ||
        activeTool === 'light-beam' ||
        activeTool === 'light-streak' ||
        activeTool === 'light-trail' ||
        activeTool === 'neon-pen'
      const baseWorking = needsBase
        ? createWorkingFromImmutable(commitWorkingBuffer(working))
        : null
      const lightTrack =
        activeTool === 'light-brush'
          ? new Float32Array(colorDocument.canvas.width * colorDocument.canvas.height)
          : null
      const activeObjectStamp =
        activeTool === 'brush' && !erasing && activeCustomObjectIdRef.current !== null
          ? (customObjectsRef.current.find((o) => o.id === activeCustomObjectIdRef.current) ?? null)
          : null
      const customStamp =
        activeObjectStamp === null && activeBrushMode === 'custom'
          ? (customBrushesRef.current.find((b) => b.id === activeCustomBrushIdRef.current) ??
              customBrushesRef.current[0] ??
              null)
          : null

      const strokeActiveHex = activeColorRef.current
      const strokeActiveAlpha = isRgbaDoc ? activeAlphaRef.current : 255
      const strokeWatercolor = watercolorModeRef.current
      const strokeSprayMode = sprayModeRef.current
      const strokeSprayIntensity = sprayIntensityRef.current
      const rngSeed = (Date.now() ^ (point.x * 73856093) ^ (point.y * 19349663)) >>> 0

      const compositor = createStrokeCompositor(
        colorDocument,
        current.activeLayerId,
        working,
        colorDocument.palette,
        { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
      )
      const isSprayOpacityMode =
        activeBrushMode === 'spray-opacity' ||
        (activeBrushMode === 'spray' && strokeSprayMode === 'opacity')
      const needsBlendCtx =
        !isBlurMode &&
        !isLightTool &&
        activeTool !== 'liquify' &&
        (opacity < 100 ||
          strokeWatercolor ||
          isSprayOpacityMode ||
          (isRgbaDoc && strokeActiveAlpha < 255))
      const blendCtx = needsBlendCtx
        ? createStrokeOpacityBlendContext(
            createWorkingFromImmutable(commitWorkingBuffer(working)),
            compositor.getBackdrop(),
            colorDocument,
            isBase,
            paletteLockedRef.current,
            {
              activeHex: strokeActiveHex,
              activeAlpha: strokeActiveAlpha,
              watercolor: strokeWatercolor,
            },
          )
        : undefined

      let stampedCustomAtOrigin = false
      if (pixelInsideDocument(colorDocument, point)) {
        if (isLightingTool(activeTool)) {
          const lightOpts = lightingToolOptionsRef?.current ?? DEFAULT_LIGHTING_TOOL_OPTIONS
          const effOpacity =
            opacity * (prefsRef.current.pressureOpacityEnabled ? 0.35 + 0.65 * clampedPressure : 1)
          const symTargets = applySymmetryPoint(
            point,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          for (const targetPt of symTargets) {
            if (!pixelInsideDocument(colorDocument, targetPt)) continue
            if (activeTool === 'light-brush') {
              paintLightBrushSegment(
                working,
                colorDocument.canvas.width,
                colorDocument.canvas.height,
                targetPt,
                targetPt,
                effectiveStrokeSize,
                effOpacity,
                strokeActiveHex,
                alphaLock,
                colorDocument.palette,
                lightOpts,
                selectionMask,
                lightTrack ?? undefined,
              )
            } else if (activeTool === 'light-beam') {
              paintLightBeamDrag(
                working,
                colorDocument.canvas.width,
                colorDocument.canvas.height,
                targetPt,
                targetPt,
                effectiveStrokeSize,
                effOpacity,
                strokeActiveHex,
                alphaLock,
                colorDocument.palette,
                lightOpts,
                selectionMask,
              )
            } else if (activeTool === 'light-streak') {
              paintLightStreakDrag(
                working,
                colorDocument.canvas.width,
                colorDocument.canvas.height,
                targetPt,
                targetPt,
                effectiveStrokeSize,
                effOpacity,
                strokeActiveHex,
                alphaLock,
                colorDocument.palette,
                lightOpts,
                selectionMask,
              )
            } else if (activeTool === 'light-trail') {
              paintLightTrailPath(
                working,
                colorDocument.canvas.width,
                colorDocument.canvas.height,
                [targetPt],
                effectiveStrokeSize,
                effOpacity,
                strokeActiveHex,
                alphaLock,
                colorDocument.palette,
                lightOpts,
                selectionMask,
              )
            } else if (activeTool === 'neon-pen') {
              paintNeonPenPath(
                working,
                colorDocument.canvas.width,
                colorDocument.canvas.height,
                [targetPt],
                effectiveStrokeSize,
                effOpacity,
                strokeActiveHex,
                alphaLock,
                colorDocument.palette,
                lightOpts,
                selectionMask,
              )
            }
          }
          if (activeTool === 'light-beam' || activeTool === 'light-streak') {
            onLightingDragPreviewChange?.({ tool: activeTool, origin: point, end: point })
          }
        } else if (activeTool === 'liquify') {
          applyLiquifyBrush(
            working,
            colorDocument.canvas.width,
            colorDocument.canvas.height,
            point,
            point,
            {
              mode: liquifyModeRef.current,
              size: effectiveStrokeSize,
              intensity: liquifyIntensityRef.current,
            },
            colorDocument,
            selectionMask,
          )
        } else if (activeTool === 'rect') {
          const targets = applySymmetryPoint(
            point,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          for (const t of targets) {
            if (!pixelInsideDocument(colorDocument, t)) continue
            const offset = t.y * colorDocument.canvas.width + t.x
            if (selectionMask !== null && selectionMask[offset] === 0) continue
            paintPixelWithOpacity(
              working,
              offset,
              paletteIndex,
              blendCtx?.document.palette ?? colorDocument.palette,
              opacity,
              alphaLock,
              erasing,
              blendCtx,
              strokeActiveHex,
              strokeActiveAlpha,
            )
          }
        } else if (activeObjectStamp !== null) {
          const res = stampCustomObject(
            working,
            point.x,
            point.y,
            activeObjectStamp,
            colorDocument,
            alphaLock,
            selectionMask,
            opacity,
            blendCtx,
          )
          colorDocument = res.document
          stampedCustomAtOrigin = true
        } else if (activeTool === 'brush' && activeBrushMode === 'blur') {
          const res = applyBlurStamp(
            working,
            point.x,
            point.y,
            effectiveStrokeSize,
            colorDocument.canvas.width,
            colorDocument.canvas.height,
            colorDocument,
            isBase,
            selectionMask,
            opacity,
            stampTileWrap,
          )
          colorDocument = res.document
        } else if (activeBrushMode === 'custom' && customStamp !== null) {
          const res = stampCustomBrush(
            working,
            point.x,
            point.y,
            customStamp,
            colorDocument,
            alphaLock,
            erasing,
            selectionMask,
            opacity,
            blendCtx,
          )
          colorDocument = res.document
          stampedCustomAtOrigin = true
        } else {
          paintWithSymmetry(
            working,
            point,
            isContour ? 1 : effectiveStrokeSize,
            paletteIndex,
            colorDocument.canvas.width,
            colorDocument.canvas.height,
            blendCtx?.document.palette ?? colorDocument.palette,
            opacity,
            alphaLock,
            {
              shape: isContour ? 'square' : activeBrushMode,
              ditherPattern: activeDither,
              shading: activeShading,
              selectionMask,
              blendCtx,
              actingAsEraser: erasing,
              tileWrap: stampTileWrap,
              sprayMode: strokeSprayMode,
              sprayIntensity: strokeSprayIntensity,
              rngSeed,
              activeHex: strokeActiveHex,
              activeAlpha: strokeActiveAlpha,
              watercolor: strokeWatercolor,
            },
          )
        }
        if (syncTilemap && baseWorking !== null && tilemapConfig !== null) {
          syncMatchingTilemapCells(
            working,
            baseWorking,
            colorDocument.canvas.width,
            colorDocument.canvas.height,
            blendCtx?.document.palette ?? colorDocument.palette,
            tilemapConfig,
            point,
            tilemapContent,
          )
        }
      }

      if (blendCtx !== undefined && blendCtx.document !== colorDocument) {
        colorDocument = blendCtx.document
      }
      compositor.setPalette(colorDocument.palette)

      const label = resolveStrokeActionLabel({
        erasing,
        zeroOpacityErase,
        activeObjectName: activeObjectStamp?.name ?? null,
        activeTool,
        liquifyMode: liquifyModeRef.current,
        lineCurveMode: lineCurveModeRef.current,
        shapeMode: shapeModeRef.current,
        activeBrushMode,
        isContour,
        activeShading,
      })

      strokeRef.current = {
        working,
        baseWorking,
        preservedOffCanvas,
        tool: activeTool,
        brushMode: activeBrushMode,
        ditherPattern: activeDither,
        shadingMode: activeShading,
        shapeMode: shapeModeRef.current,
        brushSize: size,
        celId: cel.id,
        colorDocument,
        paletteIndex,
        activeHex: strokeActiveHex,
        activeAlpha: strokeActiveAlpha,
        watercolor: strokeWatercolor,
        sprayMode: strokeSprayMode,
        sprayIntensity: strokeSprayIntensity,
        rngSeed,
        tileWrap,
        isTilemapLayer,
        tilemapConfig,
        tilemapContent,
        opacity,
        actingAsEraser: erasing,
        alphaLock,
        pixelPerfect: isPixelPerfect,
        strokeAutoAa: strokeAutoAaRef.current,
        selectionMask,
        label,
        compositor,
        blendCtx,
        origin: point,
        shapeOrigin: point,
        shapeEnd: point,
        shapeRotationDeg: 0,
        shapeRotated: false,
        rawPoints: [point],
        last: point,
        lastCustomBrushPoint: stampedCustomAtOrigin ? point : null,
        lightTrack,
      }

      onShapeDragChange?.(activeTool === 'rect')
      renderCompositeToCanvas(compositor.renderPreview())
    },
    [
      activeAlphaRef,
      activeColorRef,
      activeCustomBrushIdRef,
      activeCustomObjectIdRef,
      brushModeRef,
      brushOpacityRef,
      brushSizeRef,
      cancelScheduledPreview,
      customBrushesRef,
      customObjectsRef,
      ditherPatternRef,
      findActiveCel,
      historyRef,
      isAnySnapActive,
      lightingToolOptionsRef,
      lineCurveModeRef,
      liquifyIntensityRef,
      liquifyModeRef,
      onLightingDragPreviewChange,
      onShapeDragChange,
      paintWithSymmetry,
      paletteLockedRef,
      prefsRef,
      renderCompositeToCanvas,
      selectionRef,
      setStatus,
      shadingModeRef,
      shapeModeRef,
      snapPointWithGuides,
      sprayIntensityRef,
      sprayModeRef,
      strokeAutoAaRef,
      strokeRef,
      symmetryGroupsRef,
      symmetryOpenRef,
      toolRef,
      watercolorModeRef,
    ],
  )

  const continueStroke = useCallback(
    (rawPoint: Point, pressure = 1, render = true): boolean => {
      const session = strokeRef.current
      if (session === null) return false
      const { width: docWidth, height: docHeight } = session.colorDocument.canvas
      const isGeometricSnapTool =
        session.tool === 'line' ||
        session.tool === 'rect' ||
        session.tool === 'light-beam' ||
        session.tool === 'light-streak'
      let point = rawPoint
      if ((session.tool === 'brush' || session.tool === 'eraser') && stabilizerRef.current > 0) {
        if (!stabilizerCatchUpInvokeRef.current) {
          stabilizerPointerAtRef.current = performance.now()
        }
        let follow = stabilizerFollowRef.current
        if (follow === null || follow.session !== session) {
          follow = {
            session,
            x: session.last.x,
            y: session.last.y,
            targetX: rawPoint.x,
            targetY: rawPoint.y,
            pressure,
          }
          stabilizerFollowRef.current = follow
        }
        follow.targetX = rawPoint.x
        follow.targetY = rawPoint.y
        follow.pressure = pressure
        const next = advanceStabilizer(
          follow.x,
          follow.y,
          rawPoint.x,
          rawPoint.y,
          stabilizerRef.current,
        )
        follow.x = next.x
        follow.y = next.y
        const pixelX = Math.round(next.x)
        const pixelY = Math.round(next.y)
        const remainX = rawPoint.x - next.x
        const remainY = rawPoint.y - next.y
        if (remainX * remainX + remainY * remainY >= 0.25) {
          scheduleStabilizerCatchUpRef.current()
        }
        if (pixelX === session.last.x && pixelY === session.last.y) return false
        point = { x: pixelX, y: pixelY }
      }
      if (
        !isGeometricSnapTool &&
        prefsRef.current.freehandSnap &&
        isAnySnapActive(session.colorDocument)
      ) {
        point = snapPointWithGuides(point, session.colorDocument)
        if (point.x === session.last.x && point.y === session.last.y) return false
      }

      const clampedPressure = Math.max(0.05, Math.min(1, Number.isFinite(pressure) ? pressure : 1))
      const activeStrokeBrushSize = computeEffectiveBrushSize({
        baseSize: session.brushSize,
        pressure: clampedPressure,
        curve: prefsRef.current.pressureCurve ?? 'linear',
        gamma: prefsRef.current.pressureCurveGamma ?? 1,
        pressureSizeEnabled: prefsRef.current.pressureSizeEnabled ?? true,
        activeTool: session.tool,
      })
      const stepDither =
        (prefsRef.current.pressureDitherEnabled ?? false) &&
        clampedPressure < 0.85 &&
        session.tool === 'brush'
          ? ('bayer-4x4' as const)
          : session.ditherPattern

      const stampTileWrap =
        session.tileWrap !== null
          ? { tileWidth: session.tileWrap.width, tileHeight: session.tileWrap.height }
          : null
      const stampOpts = {
        shape: session.brushMode === 'contour' ? ('square' as const) : session.brushMode,
        ditherPattern: stepDither,
        shading: session.shadingMode,
        selectionMask: session.selectionMask,
        blendCtx: session.blendCtx,
        actingAsEraser: session.actingAsEraser,
        tileWrap: stampTileWrap,
        sprayMode: session.sprayMode,
        sprayIntensity: session.sprayIntensity,
        rngSeed: (session.rngSeed ^ (point.x * 73856093) ^ (point.y * 19349663)) >>> 0,
        activeHex: session.activeHex,
        activeAlpha: session.activeAlpha,
        watercolor: session.watercolor,
      }
      let painted = false

      const activeObjectStamp =
        session.tool === 'brush' &&
        !session.actingAsEraser &&
        activeCustomObjectIdRef.current !== null
          ? (customObjectsRef.current.find((o) => o.id === activeCustomObjectIdRef.current) ?? null)
          : null

      if (isLightingTool(session.tool)) {
        const lightOpts = lightingToolOptionsRef?.current ?? DEFAULT_LIGHTING_TOOL_OPTIONS
        const effOpacity =
          session.opacity *
          (prefsRef.current.pressureOpacityEnabled ? 0.35 + 0.65 * clampedPressure : 1)
        const snappedEnd =
          (session.tool === 'light-beam' || session.tool === 'light-streak') &&
          isAnySnapActive(session.colorDocument)
            ? snapPointWithGuides(point, session.colorDocument)
            : point
        const targetEnd =
          (session.tool === 'light-beam' || session.tool === 'light-streak') &&
          perfectAngleRef.current
            ? snapPointToPixelAngle(session.origin, snappedEnd)
            : snappedEnd

        if (session.tool === 'light-brush') {
          const fromSym = applySymmetryPoint(
            session.last,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          const toSym = applySymmetryPoint(
            point,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          for (let si = 0; si < toSym.length; si += 1) {
            paintLightBrushSegment(
              session.working,
              docWidth,
              docHeight,
              fromSym[si] ?? session.last,
              toSym[si]!,
              activeStrokeBrushSize,
              effOpacity,
              session.activeHex,
              session.alphaLock,
              session.colorDocument.palette,
              lightOpts,
              session.selectionMask,
              si === 0 ? (session.lightTrack ?? undefined) : undefined,
            )
          }
          painted = true
        } else if (
          (session.tool === 'light-beam' || session.tool === 'light-streak') &&
          session.baseWorking !== null
        ) {
          session.working.copyFrom(session.baseWorking)
          const origSym = applySymmetryPoint(
            session.origin,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          const endSym = applySymmetryPoint(
            targetEnd,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          for (let si = 0; si < origSym.length; si += 1) {
            const fn = session.tool === 'light-beam' ? paintLightBeamDrag : paintLightStreakDrag
            fn(
              session.working,
              docWidth,
              docHeight,
              origSym[si]!,
              endSym[si] ?? targetEnd,
              activeStrokeBrushSize,
              effOpacity,
              session.activeHex,
              session.alphaLock,
              session.colorDocument.palette,
              lightOpts,
              session.selectionMask,
            )
          }
          onLightingDragPreviewChange?.({ tool: session.tool, origin: session.origin, end: targetEnd })
          painted = true
        } else if (
          (session.tool === 'light-trail' || session.tool === 'neon-pen') &&
          session.baseWorking !== null
        ) {
          const lastRaw = session.rawPoints[session.rawPoints.length - 1]
          if (lastRaw === undefined || lastRaw.x !== point.x || lastRaw.y !== point.y) {
            session.rawPoints.push(point)
          }
          session.working.copyFrom(session.baseWorking)
          // Group each symmetry lane cleanly
          const firstSym = applySymmetryPoint(
            session.rawPoints[0]!,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          const lanes: Point[][] = firstSym.map(() => [])
          for (const rp of session.rawPoints) {
            const symPts = applySymmetryPoint(
              rp,
              symmetryGroupsRef.current,
              symmetryOpenRef.current,
            )
            symPts.forEach((sp, idx) => {
              lanes[idx]?.push(sp)
            })
          }
          const fn = session.tool === 'light-trail' ? paintLightTrailPath : paintNeonPenPath
          for (const lanePts of lanes) {
            fn(
              session.working,
              docWidth,
              docHeight,
              lanePts,
              activeStrokeBrushSize,
              effOpacity,
              session.activeHex,
              session.alphaLock,
              session.colorDocument.palette,
              lightOpts,
              session.selectionMask,
            )
          }
          painted = true
        }
      } else if (session.tool === 'liquify') {
        const targets = applySymmetryPoint(
          point,
          symmetryGroupsRef.current,
          symmetryOpenRef.current,
        )
        const prevTargets = applySymmetryPoint(
          session.last,
          symmetryGroupsRef.current,
          symmetryOpenRef.current,
        )
        for (let i = 0; i < targets.length; i += 1) {
          const tp = targets[i]!
          const pp = prevTargets[i] ?? session.last
          if (
            applyLiquifyBrush(
              session.working,
              docWidth,
              docHeight,
              tp,
              pp,
              {
                mode: liquifyModeRef.current,
                size: activeStrokeBrushSize,
                intensity: liquifyIntensityRef.current,
              },
              session.colorDocument,
              session.selectionMask,
            )
          ) {
            painted = true
          }
        }
        painted = true
      } else if (session.tool === 'line' && session.baseWorking !== null) {
        session.working.copyFrom(session.baseWorking)
        session.blendCtx?.touchedMask.fill(0)
        let targetEnd = isAnySnapActive(session.colorDocument)
          ? snapPointWithGuides(point, session.colorDocument)
          : point
        if (perfectAngleRef.current) {
          targetEnd = snapPointToPixelAngle(session.origin, targetEnd)
        }
        const samples = linePoints(session.origin, targetEnd)
        for (const sample of samples) {
          if (
            paintWithSymmetry(
              session.working,
              sample,
              session.brushSize,
              session.paletteIndex,
              docWidth,
              docHeight,
              session.blendCtx?.document.palette ?? session.colorDocument.palette,
              session.opacity,
              session.alphaLock,
              stampOpts,
            )
          ) {
            painted = true
          }
        }
        painted = true
      } else if (session.tool === 'rect' && session.baseWorking !== null) {
        session.working.copyFrom(session.baseWorking)
        session.blendCtx?.touchedMask.fill(0)
        const modifier = shapeModifierRef?.current ?? 'none'
        const dx = point.x - session.last.x
        const dy = point.y - session.last.y
        if (modifier === 'move') {
          session.shapeOrigin = { x: session.shapeOrigin.x + dx, y: session.shapeOrigin.y + dy }
          session.shapeEnd = { x: session.shapeEnd.x + dx, y: session.shapeEnd.y + dy }
        } else if (modifier === 'rotate') {
          const curBounds = resolveShapeBounds(
            session.shapeOrigin,
            session.shapeEnd,
            shapePerfectRatioRef.current,
            shapeCenterOriginRef.current,
          )
          const cx = (curBounds.from.x + curBounds.to.x) / 2
          const cy = (curBounds.from.y + curBounds.to.y) / 2
          let deltaDeg: number
          if (Math.hypot(point.x - cx, point.y - cy) < 1) {
            deltaDeg = dx * 4
          } else {
            const prevA = Math.atan2(session.last.y - cy, session.last.x - cx)
            const nextA = Math.atan2(point.y - cy, point.x - cx)
            deltaDeg = ((nextA - prevA) * 180) / Math.PI
            if (deltaDeg > 180) deltaDeg -= 360
            if (deltaDeg < -180) deltaDeg += 360
          }
          session.shapeRotationDeg = (session.shapeRotationDeg + deltaDeg) % 360
          session.shapeRotated = true
        } else if (session.shapeRotated) {
          session.shapeEnd = { x: session.shapeEnd.x + dx, y: session.shapeEnd.y + dy }
        } else {
          session.shapeEnd = isAnySnapActive(session.colorDocument)
            ? snapPointWithGuides(point, session.colorDocument)
            : point
        }
        const samples = rasterizeShapePoints({
          shapeMode: session.shapeMode,
          origin: session.shapeOrigin,
          end: session.shapeEnd,
          perfectRatio: shapePerfectRatioRef.current,
          centerOrigin: shapeCenterOriginRef.current,
          polygonSides: polygonSidesRef.current,
          cornerRadius: polygonCornerRadiusRef.current,
          rotationDeg: session.shapeRotationDeg,
        })

        for (const sample of samples) {
          const targets = applySymmetryPoint(
            sample,
            symmetryGroupsRef.current,
            symmetryOpenRef.current,
          )
          for (const t of targets) {
            if (!pixelInsideDocument(session.colorDocument, t)) continue
            const offset = t.y * docWidth + t.x
            if (session.selectionMask !== null && session.selectionMask[offset] === 0) continue
            paintPixelWithOpacity(
              session.working,
              offset,
              session.paletteIndex,
              session.blendCtx?.document.palette ?? session.colorDocument.palette,
              session.opacity,
              session.alphaLock,
              session.actingAsEraser,
              session.blendCtx,
              session.activeHex,
              session.activeAlpha,
            )
          }
        }
        painted = true
      } else if (activeObjectStamp !== null) {
        const minSpacing = Math.max(activeObjectStamp.width, activeObjectStamp.height)
        if (
          session.lastCustomBrushPoint === null ||
          Math.hypot(
            point.x - session.lastCustomBrushPoint.x,
            point.y - session.lastCustomBrushPoint.y,
          ) >= minSpacing
        ) {
          const res = stampCustomObject(
            session.working,
            point.x,
            point.y,
            activeObjectStamp,
            session.colorDocument,
            session.alphaLock,
            session.selectionMask,
            session.opacity,
            session.blendCtx,
          )
          session.colorDocument = res.document
          session.lastCustomBrushPoint = point
          if (res.changed) painted = true
        }
      } else if (session.brushMode === 'blur') {
        const isBase = isBaseLayer(session.colorDocument, historyRef.current.present.activeLayerId)
        for (const sample of linePoints(session.last, point)) {
          const res = applyBlurStamp(
            session.working,
            sample.x,
            sample.y,
            activeStrokeBrushSize,
            docWidth,
            docHeight,
            session.colorDocument,
            isBase,
            session.selectionMask,
            session.opacity,
            stampTileWrap,
          )
          session.colorDocument = res.document
          if (res.changed) painted = true
        }
      } else if (session.brushMode === 'custom') {
        const stamp =
          customBrushesRef.current.find((b) => b.id === activeCustomBrushIdRef.current) ??
          customBrushesRef.current[0]
        if (stamp !== undefined) {
          const isAligned = stamp.spacingMode === 'aligned'
          const minSpacing = Math.max(1, stamp.spacingPx ?? Math.max(1, stamp.width))
          const distFromLast =
            session.lastCustomBrushPoint === null
              ? Infinity
              : Math.hypot(
                  point.x - session.lastCustomBrushPoint.x,
                  point.y - session.lastCustomBrushPoint.y,
                )
          if (!isAligned || distFromLast >= minSpacing) {
            const res = stampCustomBrush(
              session.working,
              point.x,
              point.y,
              stamp,
              session.colorDocument,
              session.alphaLock,
              session.actingAsEraser,
              session.selectionMask,
              session.opacity,
              session.blendCtx,
            )
            session.colorDocument = res.document
            session.lastCustomBrushPoint = point
            if (res.changed) painted = true
          }
        }
      } else if (session.pixelPerfect && session.baseWorking !== null) {
        let ppState = pixelPerfectSessionState.get(session)
        const symGroups = symmetryGroupsRef.current
        const symOpen = symmetryOpenRef.current
        if (ppState === undefined) {
          const counts = new Map<number, number>()
          const initial = session.rawPoints[0]
          if (initial !== undefined) {
            const initOffsets = collectUniqueSymmetryOffsets(
              initial,
              docWidth,
              docHeight,
              symGroups,
              symOpen,
            )
            for (const off of initOffsets) {
              counts.set(off, (counts.get(off) ?? 0) + 1)
            }
          }
          ppState = {
            filtered: initial !== undefined ? [initial] : [],
            counts,
            tailBackup: null,
          }
          pixelPerfectSessionState.set(session, ppState)
        }
        const canRestoreO1 =
          stampTileWrap === null &&
          !(session.isTilemapLayer && session.tilemapConfig?.syncMatchingTiles)
        const segment = linePoints(session.last, point)
        for (let si = 0; si < segment.length; si += 1) {
          const nextPt = segment[si]!
          const prevRaw = session.rawPoints[session.rawPoints.length - 1]
          if (prevRaw !== undefined && prevRaw.x === nextPt.x && prevRaw.y === nextPt.y) {
            continue
          }
          session.rawPoints.push(nextPt)

          const fLen = ppState.filtered.length
          const tail = fLen >= 1 ? ppState.filtered[fLen - 1]! : undefined
          const prev = fLen >= 2 ? ppState.filtered[fLen - 2]! : undefined
          const dropTail =
            prev !== undefined &&
            tail !== undefined &&
            (prev.x === tail.x || prev.y === tail.y) &&
            (nextPt.x === tail.x || nextPt.y === tail.y) &&
            Math.abs(prev.x - nextPt.x) === 1 &&
            Math.abs(prev.y - nextPt.y) === 1

          if (dropTail) {
            ppState.filtered.pop()
            const backup = ppState.tailBackup
            if (backup !== null) {
              for (const off of backup.offsets) {
                const nextCount = (ppState.counts.get(off) ?? 0) - 1
                if (nextCount <= 0) ppState.counts.delete(off)
                else ppState.counts.set(off, nextCount)
              }
            }
            if (canRestoreO1 && backup !== null && !backup.hasPreOverlap) {
              restorePixelPerfectTailBackup(backup, session.working, session.blendCtx)
              const nextOffsets = collectUniqueSymmetryOffsets(
                nextPt,
                docWidth,
                docHeight,
                symGroups,
                symOpen,
              )
              ppState.tailBackup = capturePixelPerfectTailBackup(
                nextOffsets,
                session.working,
                session.blendCtx,
                ppState.counts,
              )
              for (const off of nextOffsets) {
                ppState.counts.set(off, (ppState.counts.get(off) ?? 0) + 1)
              }
              ppState.filtered.push(nextPt)
              if (
                paintWithSymmetry(
                  session.working,
                  nextPt,
                  1,
                  session.paletteIndex,
                  docWidth,
                  docHeight,
                  session.blendCtx?.document.palette ?? session.colorDocument.palette,
                  session.opacity,
                  session.alphaLock,
                  stampOpts,
                )
              ) {
                painted = true
              }
              painted = true
            } else {
              // Rare fallback rebuild on self-intersection or tile-wrap
              ppState.filtered.push(nextPt)
              session.working.copyFrom(session.baseWorking)
              session.blendCtx?.touchedMask.fill(0)
              ppState.counts.clear()
              ppState.tailBackup = null
              const palette = session.blendCtx?.document.palette ?? session.colorDocument.palette
              for (let fi = 0; fi < ppState.filtered.length; fi += 1) {
                const sample = ppState.filtered[fi]!
                const offsets = collectUniqueSymmetryOffsets(
                  sample,
                  docWidth,
                  docHeight,
                  symGroups,
                  symOpen,
                )
                if (fi === ppState.filtered.length - 1) {
                  ppState.tailBackup = capturePixelPerfectTailBackup(
                    offsets,
                    session.working,
                    session.blendCtx,
                    ppState.counts,
                  )
                }
                for (const off of offsets) {
                  ppState.counts.set(off, (ppState.counts.get(off) ?? 0) + 1)
                }
                if (
                  paintWithSymmetry(
                    session.working,
                    sample,
                    1,
                    session.paletteIndex,
                    docWidth,
                    docHeight,
                    palette,
                    session.opacity,
                    session.alphaLock,
                    stampOpts,
                  )
                ) {
                  painted = true
                }
              }
              painted = true
            }
          } else {
            const nextOffsets = collectUniqueSymmetryOffsets(
              nextPt,
              docWidth,
              docHeight,
              symGroups,
              symOpen,
            )
            ppState.tailBackup = capturePixelPerfectTailBackup(
              nextOffsets,
              session.working,
              session.blendCtx,
              ppState.counts,
            )
            for (const off of nextOffsets) {
              ppState.counts.set(off, (ppState.counts.get(off) ?? 0) + 1)
            }
            ppState.filtered.push(nextPt)
            if (
              paintWithSymmetry(
                session.working,
                nextPt,
                1,
                session.paletteIndex,
                docWidth,
                docHeight,
                session.blendCtx?.document.palette ?? session.colorDocument.palette,
                session.opacity,
                session.alphaLock,
                stampOpts,
              )
            ) {
              painted = true
            }
          }
        }
      } else {
        const segment = linePoints(session.last, point)
        const palette = session.blendCtx?.document.palette ?? session.colorDocument.palette
        const effSize = session.brushMode === 'contour' ? 1 : activeStrokeBrushSize
        for (let i = 0; i < segment.length; i += 1) {
          const sample = segment[i]!
          if (session.brushMode === 'contour') {
            const prev = session.rawPoints[session.rawPoints.length - 1]
            if (prev === undefined || prev.x !== sample.x || prev.y !== sample.y) {
              session.rawPoints.push(sample)
            }
          }
          stampOpts.rngSeed = (session.rngSeed ^ (sample.x * 73856093) ^ (sample.y * 19349663)) >>> 0
          if (
            paintWithSymmetry(
              session.working,
              sample,
              effSize,
              session.paletteIndex,
              docWidth,
              docHeight,
              palette,
              session.opacity,
              session.alphaLock,
              stampOpts,
            )
          ) {
            painted = true
          }
        }
      }
      session.last = point

      if (
        painted &&
        session.isTilemapLayer &&
        session.tilemapConfig?.syncMatchingTiles &&
        session.baseWorking !== null
      ) {
        syncMatchingTilemapCells(
          session.working,
          session.baseWorking,
          docWidth,
          docHeight,
          session.blendCtx?.document.palette ?? session.colorDocument.palette,
          session.tilemapConfig,
          session.origin,
          session.tilemapContent,
        )
      }

      if (session.blendCtx !== undefined && session.blendCtx.document !== session.colorDocument) {
        session.colorDocument = session.blendCtx.document
      }
      session.compositor.setPalette(session.colorDocument.palette)

      if (painted && render) {
        scheduleStrokePreview()
      }
      return painted
    },
    [
      activeCustomBrushIdRef,
      activeCustomObjectIdRef,
      customBrushesRef,
      customObjectsRef,
      historyRef,
      isAnySnapActive,
      lightingToolOptionsRef,
      liquifyIntensityRef,
      liquifyModeRef,
      onLightingDragPreviewChange,
      paintWithSymmetry,
      perfectAngleRef,
      polygonCornerRadiusRef,
      polygonSidesRef,
      prefsRef,
      scheduleStrokePreview,
      shapeCenterOriginRef,
      shapeModifierRef,
      shapePerfectRatioRef,
      snapPointWithGuides,
      stabilizerRef,
      strokeRef,
      symmetryGroupsRef,
      symmetryOpenRef,
    ],
  )

  continueStrokeRef.current = continueStroke
  scheduleStabilizerCatchUpRef.current = () => {
    const serial = ++stabilizerSerialRef.current
    const tick = (): void => {
      if (stabilizerSerialRef.current !== serial) return
      const follow = stabilizerFollowRef.current
      const session = strokeRef.current
      if (follow === null || session === null || follow.session !== session) return
      const dx = follow.targetX - follow.x
      const dy = follow.targetY - follow.y
      if (dx * dx + dy * dy < 0.25) return
      if (performance.now() - stabilizerPointerAtRef.current < 32) {
        requestAnimationFrame(tick)
        return
      }
      stabilizerCatchUpInvokeRef.current = true
      try {
        continueStrokeRef.current({ x: follow.targetX, y: follow.targetY }, follow.pressure)
      } finally {
        stabilizerCatchUpInvokeRef.current = false
      }
    }
    requestAnimationFrame(tick)
  }

  const strokePathRef = useRef<{ session: StrokeSession; path: StrokePathState } | null>(null)

  /**
   * Feeds one pointer event worth of sub-pixel samples (coalesced events) into the stroke.
   * Plain brush/eraser strokes get tangent-continuous curve interpolation so fast curved
   * strokes are not reduced to Bresenham chords; every other tool/mode keeps the legacy
   * behaviour (last sample only). The preview is rendered once per call.
   */
  const continueStrokeSamples = useCallback(
    (samples: readonly StrokeSample[]): void => {
      const session = strokeRef.current
      if (session === null || samples.length === 0) return
      const isFreehandBrushOrEraser =
        (session.tool === 'brush' || session.tool === 'eraser') && stabilizerRef.current <= 0
      const smoothable =
        isFreehandBrushOrEraser &&
        (session.brushMode === 'square' || session.brushMode === 'round') &&
        (session.tool === 'eraser' ||
          session.actingAsEraser ||
          activeCustomObjectIdRef.current === null)
      if (!smoothable) {
        if (isFreehandBrushOrEraser) {
          let painted = false
          for (let s = 0; s < samples.length; s += 1) {
            const sample = samples[s] as StrokeSample
            const px = Math.floor(sample.x)
            const py = Math.floor(sample.y)
            if (s > 0 && px === session.last.x && py === session.last.y) continue
            if (continueStroke({ x: px, y: py }, sample.pressure, false)) {
              painted = true
            }
          }
          if (painted) scheduleStrokePreview()
          return
        }
        const lastSample = samples[samples.length - 1] as StrokeSample
        continueStroke(
          { x: Math.floor(lastSample.x), y: Math.floor(lastSample.y) },
          lastSample.pressure,
        )
        return
      }
      let state = strokePathRef.current
      if (state === null || state.session !== session) {
        state = {
          session,
          path: createStrokePath({ x: session.last.x + 0.5, y: session.last.y + 0.5 }),
        }
        strokePathRef.current = state
      }
      let painted = false
      for (let s = 0; s < samples.length; s += 1) {
        const sample = samples[s] as StrokeSample
        const targets = extendStrokePath(state.path, sample)
        for (let i = 0; i < targets.length; i += 1) {
          const target = targets[i] as Point
          if (continueStroke(target, sample.pressure, false)) {
            painted = true
          }
        }
      }
      if (painted) scheduleStrokePreview()
    },
    [activeCustomObjectIdRef, continueStroke, scheduleStrokePreview, stabilizerRef, strokeRef],
  )

  const finishStroke = useCallback((): void => {
    cancelScheduledPreview()
    const session = strokeRef.current
    if (session === null) return
    stabilizerSerialRef.current += 1
    strokeRef.current = null
    onShapeDragChange?.(false)
    onLightingDragPreviewChange?.(null)
    if (
      session.tool === 'brush' &&
      session.brushMode === 'contour' &&
      session.rawPoints.length >= 3
    ) {
      const { width: docWidth, height: docHeight } = session.colorDocument.canvas
      for (const filledPt of polygonFillPoints(session.rawPoints)) {
        paintWithSymmetry(
          session.working,
          filledPt,
          1,
          session.paletteIndex,
          docWidth,
          docHeight,
          session.blendCtx?.document.palette ?? session.colorDocument.palette,
          session.opacity,
          session.alphaLock,
          {
            shape: 'square',
            shading: session.shadingMode,
            selectionMask: session.selectionMask,
            blendCtx: session.blendCtx,
            actingAsEraser: session.actingAsEraser,
            activeHex: session.activeHex,
            activeAlpha: session.activeAlpha,
            watercolor: session.watercolor,
          },
        )
      }
      if (session.blendCtx !== undefined && session.blendCtx.document !== session.colorDocument) {
        session.colorDocument = session.blendCtx.document
      }
    }

    // P0-5: Two-stage Bezier curve workflow — drag endpoints, then adjust interactive control handles
    if (session.tool === 'line' && lineCurveModeRef.current && session.baseWorking !== null) {
      let targetEnd = isAnySnapActive(session.colorDocument)
        ? snapPointWithGuides(session.last, session.colorDocument)
        : session.last
      if (perfectAngleRef.current) {
        targetEnd = snapPointToPixelAngle(session.origin, targetEnd)
      }
      const { c1, c2 } = buildDefaultBezierControlPoints(session.origin, targetEnd)
      const nextCurve: LineCurveSession = {
        celId: session.celId,
        working: session.working,
        baseWorking: session.baseWorking,
        preservedOffCanvas: session.preservedOffCanvas,
        colorDocument: session.colorDocument,
        compositor: session.compositor,
        blendCtx: session.blendCtx,
        paletteIndex: session.paletteIndex,
        activeHex: session.activeHex,
        activeAlpha: session.activeAlpha,
        watercolor: session.watercolor,
        brushSize: session.brushSize,
        opacity: session.opacity,
        actingAsEraser: session.actingAsEraser,
        alphaLock: session.alphaLock,
        strokeAutoAa: session.strokeAutoAa,
        isTilemapLayer: session.isTilemapLayer,
        tilemapConfig: session.tilemapConfig,
        tilemapContent: session.tilemapContent,
        tileWrap: session.tileWrap,
        selectionMask: session.selectionMask,
        ditherPattern: session.ditherPattern,
        shadingMode: session.shadingMode,
        p0: session.origin,
        p3: targetEnd,
        c1,
        c2,
      }
      lineCurveSessionRef.current = nextCurve
      setLineCurveSession(nextCurve)
      redrawLineCurveSession(nextCurve)
      notify(translateActive('msg.curveDragHint'))
      return
    }

    if (
      session.strokeAutoAa &&
      !session.actingAsEraser &&
      (session.tool === 'brush' || session.tool === 'line' || session.tool === 'rect')
    ) {
      const aaRes = applyAutoAntiAliasing(
        session.working,
        session.colorDocument.canvas.width,
        session.colorDocument.canvas.height,
        session.colorDocument,
        { corners: ['tl', 'tr', 'bl', 'br'], intensity: 55 },
        isBaseLayer(session.colorDocument, historyRef.current.present.activeLayerId),
        session.selectionMask,
      )
      session.colorDocument = aaRes.document
    }

    if (
      session.isTilemapLayer &&
      session.tilemapConfig?.syncMatchingTiles &&
      session.baseWorking !== null
    ) {
      syncMatchingTilemapCells(
        session.working,
        session.baseWorking,
        session.colorDocument.canvas.width,
        session.colorDocument.canvas.height,
        session.blendCtx?.document.palette ?? session.colorDocument.palette,
        session.tilemapConfig,
        session.origin,
        session.tilemapContent,
      )
    }

    const current = historyRef.current.present
    const baseDocument =
      session.colorDocument === current.document ? current.document : session.colorDocument
    const nextDocument = syncLinkedCelBuffer(
      baseDocument,
      session.celId,
      commitWorkingBuffer(session.working),
      { offsetX: 0, offsetY: 0, offCanvasPixels: session.preservedOffCanvas },
    )
    commitDocument({ ...current, document: nextDocument }, session.label, { countAsStroke: true })
  }, [
    cancelScheduledPreview,
    commitDocument,
    historyRef,
    isAnySnapActive,
    lineCurveModeRef,
    lineCurveSessionRef,
    notify,
    onLightingDragPreviewChange,
    onShapeDragChange,
    paintWithSymmetry,
    perfectAngleRef,
    redrawLineCurveSession,
    setLineCurveSession,
    snapPointWithGuides,
    strokeRef,
  ])

  const promoteLineStrokeToPolyline = useCallback((): boolean => {
    const session = strokeRef.current
    if (
      session === null ||
      session.tool !== 'line' ||
      lineCurveModeRef.current ||
      session.baseWorking === null
    ) {
      return false
    }
    cancelScheduledPreview()
    let targetEnd = isAnySnapActive(session.colorDocument)
      ? snapPointWithGuides(session.last, session.colorDocument)
      : session.last
    if (perfectAngleRef.current) {
      targetEnd = snapPointToPixelAngle(session.origin, targetEnd)
    }
    strokeRef.current = null
    onShapeDragChange?.(false)
    const nextPolyline: LinePolylineSession = {
      celId: session.celId,
      working: session.working,
      baseWorking: session.baseWorking,
      preservedOffCanvas: session.preservedOffCanvas,
      colorDocument: session.colorDocument,
      compositor: session.compositor,
      blendCtx: session.blendCtx,
      paletteIndex: session.paletteIndex,
      activeHex: session.activeHex,
      activeAlpha: session.activeAlpha,
      watercolor: session.watercolor,
      brushMode: session.brushMode,
      brushSize: session.brushSize,
      opacity: session.opacity,
      actingAsEraser: session.actingAsEraser,
      alphaLock: session.alphaLock,
      strokeAutoAa: session.strokeAutoAa,
      isTilemapLayer: session.isTilemapLayer,
      tilemapConfig: session.tilemapConfig,
      tilemapContent: session.tilemapContent,
      tileWrap: session.tileWrap,
      selectionMask: session.selectionMask,
      ditherPattern: session.ditherPattern,
      shadingMode: session.shadingMode,
      vertices: [session.origin, targetEnd],
      hoverEnd: null,
    }
    linePolylineSessionRef.current = nextPolyline
    setLinePolylineSession(nextPolyline)
    redrawLinePolylineSession(nextPolyline)
    notify(translateActive('msg.polylineActiveHint'))
    return true
  }, [
    cancelScheduledPreview,
    isAnySnapActive,
    lineCurveModeRef,
    linePolylineSessionRef,
    notify,
    onShapeDragChange,
    perfectAngleRef,
    redrawLinePolylineSession,
    setLinePolylineSession,
    snapPointWithGuides,
    strokeRef,
  ])

  const performBucketFillAt = useCallback(
    (startPt: Point, endPt: Point, colorHex: string): void => {
      const current = historyRef.current.present
      const layer = current.document.layers[current.activeLayerId]
      if (layer?.kind === 'reference' || layer?.kind === 'group') {
        setStatus(
          translateActive('msg.cannotFillKind', {
            kind: translateActive(`msg.layerKind.${layer.kind}`),
          }),
        )
        return
      }
      const cel = current.activeLayerId ? findActiveCel(current) : null
      if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
        setStatus(translateActive('msg.noEditableCel'))
        return
      }
      if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
        setStatus(translateActive('msg.layerLocked'))
        return
      }
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      const syncTilemap =
        layer?.kind === 'tilemap' && Boolean(layer.tilemapConfig?.syncMatchingTiles)
      const baseWorking = syncTilemap
        ? createWorkingFromImmutable(commitWorkingBuffer(working))
        : null
      const opts = bucketOptionsRef.current
      const fillOpacity = brushOpacityRef.current
      const isBase = isBaseLayer(current.document, current.activeLayerId)
      const backdropRgba =
        fillOpacity < 100
          ? createStrokeCompositor(
              current.document,
              current.activeLayerId,
              working,
              current.document.palette,
              { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
            ).getBackdrop()
          : null
      const tileWrap = prefsRef.current.tiledMode
        ? { tileWidth: current.document.canvas.width, tileHeight: current.document.canvas.height }
        : layer?.kind === 'tilemap' && layer.tilemapConfig?.wrapEdges
          ? {
              tileWidth: layer.tilemapConfig.tileWidth,
              tileHeight: layer.tilemapConfig.tileHeight,
            }
          : null
      const targets = applySymmetryPoint(
        startPt,
        symmetryGroupsRef.current,
        symmetryOpenRef.current,
      )
      let workingDoc = current.document
      let anyChanged = false

      for (const t of targets) {
        const res = applyAdvancedBucketFill(
          working,
          workingDoc,
          t,
          opts.fillMode === 'solid' ? t : endPt,
          colorHex,
          previousColor,
          opts,
          shadingModeRef.current,
          selectionRef.current?.mask ?? null,
          fillOpacity,
          backdropRgba,
          isBase,
          current.document.colorMode === 'rgba8' ? activeAlphaRef.current : 255,
          watercolorModeRef.current,
          tileWrap,
        )
        workingDoc = res.document
        if (res.changed) anyChanged = true
      }

      if (!anyChanged) {
        setStatus(translateActive('msg.nothingToFill'))
        return
      }
      if (syncTilemap && baseWorking !== null && layer.tilemapConfig !== undefined) {
        syncMatchingTilemapCells(
          working,
          baseWorking,
          workingDoc.canvas.width,
          workingDoc.canvas.height,
          workingDoc.palette,
          layer.tilemapConfig,
          startPt,
          cel.tilemapContent ?? null,
        )
      }
      const nextDocument = syncLinkedCelBuffer(
        workingDoc,
        cel.id,
        commitWorkingBuffer(working),
        { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
      )
      commitDocument(
        { ...current, document: nextDocument },
        opts.fillMode === 'solid'
          ? translateActive('msg.colorBucketFill')
          : translateActive('msg.gradientFill', { mode: opts.fillMode }),
        { countAsStroke: true },
      )
    },
    [
      activeAlphaRef,
      brushOpacityRef,
      bucketOptionsRef,
      commitDocument,
      findActiveCel,
      historyRef,
      prefsRef,
      previousColor,
      selectionRef,
      setStatus,
      shadingModeRef,
      symmetryGroupsRef,
      symmetryOpenRef,
      watercolorModeRef,
    ],
  )

  return {
    snapPointWithGuides,
    beginStroke,
    continueStroke,
    continueStrokeSamples,
    finishStroke,
    promoteLineStrokeToPolyline,
    performBucketFillAt,
  }
}
