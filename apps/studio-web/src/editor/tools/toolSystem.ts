import type {
  BrushMode,
  BucketOptions,
  ColorRangeSelectionOptions,
  DitherPattern,
  SelectionShapeType,
  ShadingMode,
  ShapeMode,
  ToolId,
} from '../model'
import type { WandOptions } from '../components/SelectionOptionsBar'
import type { LiquifyMode, TextAlignMode } from '../pixquareTools'

export type EyedropperSamplingMode = 'composite' | 'current-layer'

export type ToolCursorKind =
  | 'crosshair'
  | 'brush'
  | 'eraser'
  | 'move'
  | 'eyedropper'
  | 'grab'
  | 'select'
  | 'liquify'
  | 'lighting'

export interface ToolCapabilitySpec {
  readonly supportsSize: boolean
  readonly supportsOpacity: boolean
  readonly supportsAltEyedropper: boolean
  readonly showsBrushCursor: boolean
  readonly cursorKind: ToolCursorKind
}

export const TOOL_CAPABILITIES: Record<ToolId, ToolCapabilitySpec> = {
  move: {
    supportsSize: false,
    supportsOpacity: false,
    supportsAltEyedropper: false,
    showsBrushCursor: false,
    cursorKind: 'move',
  },
  brush: {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: true,
    cursorKind: 'brush',
  },
  eraser: {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: true,
    cursorKind: 'eraser',
  },
  line: {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: true,
    cursorKind: 'brush',
  },
  rect: {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: false,
    showsBrushCursor: false,
    cursorKind: 'crosshair',
  },
  selection: {
    supportsSize: false,
    supportsOpacity: false,
    supportsAltEyedropper: false,
    showsBrushCursor: false,
    cursorKind: 'select',
  },
  fill: {
    supportsSize: false,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: false,
    cursorKind: 'crosshair',
  },
  eyedropper: {
    supportsSize: false,
    supportsOpacity: false,
    supportsAltEyedropper: false,
    showsBrushCursor: false,
    cursorKind: 'eyedropper',
  },
  liquify: {
    supportsSize: true,
    supportsOpacity: false,
    supportsAltEyedropper: true,
    showsBrushCursor: true,
    cursorKind: 'liquify',
  },
  pan: {
    supportsSize: false,
    supportsOpacity: false,
    supportsAltEyedropper: false,
    showsBrushCursor: false,
    cursorKind: 'grab',
  },
  'light-brush': {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: false,
    cursorKind: 'lighting',
  },
  'light-beam': {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: false,
    cursorKind: 'lighting',
  },
  'light-streak': {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: false,
    cursorKind: 'lighting',
  },
  'light-trail': {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: false,
    cursorKind: 'lighting',
  },
  'neon-pen': {
    supportsSize: true,
    supportsOpacity: true,
    supportsAltEyedropper: true,
    showsBrushCursor: false,
    cursorKind: 'lighting',
  },
}

export function toolUsesBrushSize(tool: ToolId): boolean {
  return TOOL_CAPABILITIES[tool].supportsSize
}

export function toolSupportsOpacity(tool: ToolId): boolean {
  return TOOL_CAPABILITIES[tool].supportsOpacity
}

export function toolSupportsAltEyedropper(tool: ToolId): boolean {
  return TOOL_CAPABILITIES[tool].supportsAltEyedropper
}

export function toolShowsBrushCursor(tool: ToolId): boolean {
  return TOOL_CAPABILITIES[tool].showsBrushCursor
}

export type TransformBoxHandleKind = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export type CssResizeCursor = 'ns-resize' | 'nesw-resize' | 'ew-resize' | 'nwse-resize'

const HANDLE_BASE_ANGLES: Record<TransformBoxHandleKind, number> = {
  e: 0,
  se: 45,
  s: 90,
  sw: 135,
  w: 180,
  nw: 225,
  n: 270,
  ne: 315,
}

export function computeRotatedResizeCursor(
  handle: TransformBoxHandleKind,
  rotationDeg: number,
): CssResizeCursor {
  const normalized = (((HANDLE_BASE_ANGLES[handle] + rotationDeg) % 180) + 180) % 180
  if (normalized < 22.5 || normalized >= 157.5) return 'ew-resize'
  if (normalized < 67.5) return 'nwse-resize'
  if (normalized < 112.5) return 'ns-resize'
  return 'nesw-resize'
}

export interface ViewportCursorInput {
  readonly tool: ToolId
  readonly panning: boolean
  readonly spaceHeld: boolean
  readonly altHeld: boolean
  readonly hasOverlaySession: boolean
  readonly shapeDragActive?: boolean
  readonly selectionMoveHover: boolean
  readonly activeLayerLocked: boolean
}

export interface ViewportCursorState {
  readonly panning: boolean
  readonly spacePanReady: boolean
  readonly altEyedropperActive: boolean
  readonly selectionMoveHover: boolean
  readonly layerLocked: boolean
}

export function resolveViewportCursorState(input: ViewportCursorInput): ViewportCursorState {
  const spacePanReady =
    input.spaceHeld && !input.panning && !input.hasOverlaySession && !input.shapeDragActive
  const altEyedropperActive =
    input.altHeld &&
    !input.spaceHeld &&
    !input.panning &&
    !input.hasOverlaySession &&
    !input.shapeDragActive &&
    toolSupportsAltEyedropper(input.tool)
  const layerLocked =
    input.activeLayerLocked &&
    !input.panning &&
    !spacePanReady &&
    !altEyedropperActive &&
    input.tool !== 'pan' &&
    input.tool !== 'eyedropper' &&
    input.tool !== 'selection'
  return {
    panning: input.panning,
    spacePanReady,
    altEyedropperActive,
    selectionMoveHover: input.selectionMoveHover && !spacePanReady && !altEyedropperActive,
    layerLocked,
  }
}

export interface LightingToolOptionsState {
  readonly lightingMode: 'pixelated' | 'smooth'
  readonly intensity: number
  readonly glowRadius: number
  readonly spread: number
  readonly falloff: 'linear' | 'exponential' | 'inverse-square' | 'stepped'
  readonly glowColor: string | null
  readonly blendMode: 'add' | 'screen' | 'normal'
}

export interface PersistedToolOptions {
  readonly brushSize: number
  readonly brushOpacity: number
  readonly brushMode: BrushMode
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  readonly shapeMode: ShapeMode
  readonly selectionType: SelectionShapeType
  readonly bucketOptions: BucketOptions
  readonly wandOptions: WandOptions
  readonly colorRangeOptions: ColorRangeSelectionOptions
  readonly eyedropperSamplingMode: EyedropperSamplingMode
  readonly watercolorMode: boolean
  readonly sprayMode: 'size' | 'opacity'
  readonly sprayIntensity: number
  readonly liquifyMode: LiquifyMode
  readonly stabilizer: number
  readonly strokeAutoAa: boolean
  readonly perfectAngle: boolean
  readonly lineCurveMode: boolean
  readonly polygonSides: number
  readonly polygonCornerRadius: number
  readonly shapePerfectRatio: boolean
  readonly shapeCenterOrigin: boolean
  readonly lightingToolOptions: LightingToolOptionsState
}

export const TOOL_OPTIONS_STORAGE_KEY = 'pxlb.toolOptions.v1'

export const TOOL_PARAM_BOUNDS = {
  brushSize: { min: 1, max: 64, defaultValue: 1 },
  brushOpacity: { min: 1, max: 100, defaultValue: 100 },
  stabilizer: { min: 0, max: 100, step: 5, defaultValue: 0 },
  sprayIntensity: { min: 10, max: 100, step: 1, defaultValue: 65 },
  tolerance: { min: 0, max: 255, defaultValue: 0 },
  colorRangeTolerance: { min: 0, max: 255, defaultValue: 24 },
  colorRangeAlpha: { min: 0, max: 100, defaultValue: 100 },
  polygonSides: { min: 3, max: 24, defaultValue: 5 },
  polygonCornerRadius: { min: 0, max: 16, defaultValue: 0 },
  lightingIntensity: { min: 10, max: 200, step: 5, defaultValue: 115 },
  lightingGlowRadius: { min: 1, max: 32, step: 1, defaultValue: 5 },
  lightingSpread: { min: 5, max: 90, step: 1, defaultValue: 26 },
  rotSpriteAngle: { min: -180, max: 180, defaultValue: 15 },
  onionOpacity: { min: 10, max: 80, step: 5, defaultValue: 40 },
  onionFrameCount: { min: 0, max: 4 },
  frameDurationMs: { min: 20, max: 10000, step: 10, defaultValue: 100 },
} as const

export const TEXT_TOOL_BOUNDS = {
  fontSize: { min: 5, max: 256, defaultValue: 10 },
  lineSpacing: { min: -4, max: 16, defaultValue: 0 },
  letterSpacing: { min: -2, max: 12, defaultValue: 0 },
  threshold: { min: 16, max: 240, defaultValue: 128 },
} as const

export const TEXT_FONT_PRESETS = [
  'monospace',
  'sans-serif',
  'serif',
  'Press Start 2P',
  'VT323',
  'Silkscreen',
] as const

export const ALL_BRUSH_MODES: readonly BrushMode[] = [
  'square',
  'round',
  'dither',
  'spray',
  'spray-opacity',
  'jumble',
  'contour',
  'blur',
  'custom',
]
const VALID_BRUSH_MODES = new Set<BrushMode>(ALL_BRUSH_MODES)
const VALID_DITHER_PATTERNS = new Set<DitherPattern>([
  'bayer-4x4',
  'bayer-2x2',
  'checker-50',
  'diagonal',
  'stripe-h',
  'stripe-v',
  'noise',
])
const VALID_SHADING_MODES = new Set<ShadingMode>(['off', 'lighten', 'darken'])
const VALID_SHAPE_MODES = new Set<ShapeMode>([
  'rect-outline',
  'rect-filled',
  'ellipse-outline',
  'ellipse-filled',
  'polygon-outline',
  'polygon-filled',
])
const VALID_SELECTION_TYPES = new Set<SelectionShapeType>([
  'box',
  'ellipse',
  'lasso',
  'polygon',
  'wand',
  'color-range',
])
const VALID_LIQUIFY_MODES = new Set<LiquifyMode>(['push', 'expand', 'shrink'])

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback
  return Math.max(min, Math.min(max, Math.round(val)))
}

export const DEFAULT_PERSISTED_TOOL_OPTIONS: PersistedToolOptions = {
  brushSize: 1,
  brushOpacity: 100,
  brushMode: 'square',
  ditherPattern: 'bayer-4x4',
  shadingMode: 'off',
  shapeMode: 'rect-outline',
  selectionType: 'box',
  bucketOptions: {
    contiguous: true,
    tolerance: 0,
    fillMode: 'solid',
    ditherPattern: 'none',
    samplingMode: 'current-layer',
  },
  wandOptions: {
    contiguous: true,
    tolerance: 0,
    samplingMode: 'current-layer',
    samplingLayerId: null,
    diagonal: false,
  },
  colorRangeOptions: {
    tolerance: 24,
    alphaSensitivity: 100,
    contiguous: false,
    samplingMode: 'current-layer',
    samplingLayerId: null,
    diagonal: false,
    sampledHex: '#000000',
    sampledAlpha: 255,
  },
  eyedropperSamplingMode: 'composite',
  watercolorMode: false,
  sprayMode: 'size',
  sprayIntensity: 65,
  liquifyMode: 'push',
  stabilizer: 0,
  strokeAutoAa: false,
  perfectAngle: false,
  lineCurveMode: false,
  polygonSides: 5,
  polygonCornerRadius: 0,
  shapePerfectRatio: false,
  shapeCenterOrigin: false,
  lightingToolOptions: {
    lightingMode: 'pixelated',
    intensity: 115,
    glowRadius: 5,
    spread: 26,
    falloff: 'exponential',
    glowColor: null,
    blendMode: 'add',
  },
}

export function normalizePersistedToolOptions(raw: unknown): PersistedToolOptions {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_PERSISTED_TOOL_OPTIONS
  const rec = raw as Record<string, unknown>
  const def = DEFAULT_PERSISTED_TOOL_OPTIONS

  const rawBucket =
    typeof rec.bucketOptions === 'object' && rec.bucketOptions !== null
      ? (rec.bucketOptions as Record<string, unknown>)
      : {}
  const bucketOptions: BucketOptions = {
    contiguous:
      typeof rawBucket.contiguous === 'boolean' ? rawBucket.contiguous : def.bucketOptions.contiguous,
    tolerance: clampInt(
      rawBucket.tolerance,
      TOOL_PARAM_BOUNDS.tolerance.min,
      TOOL_PARAM_BOUNDS.tolerance.max,
      def.bucketOptions.tolerance,
    ),
    fillMode:
      rawBucket.fillMode === 'solid' ||
      rawBucket.fillMode === 'linear-gradient' ||
      rawBucket.fillMode === 'radial-gradient'
        ? rawBucket.fillMode
        : def.bucketOptions.fillMode,
    ditherPattern:
      rawBucket.ditherPattern === 'none' ||
      VALID_DITHER_PATTERNS.has(rawBucket.ditherPattern as DitherPattern)
        ? (rawBucket.ditherPattern as BucketOptions['ditherPattern'])
        : def.bucketOptions.ditherPattern,
    samplingMode:
      rawBucket.samplingMode === 'all-layers' ||
      rawBucket.samplingMode === 'current-layer' ||
      rawBucket.samplingMode === 'specific-layer'
        ? rawBucket.samplingMode
        : def.bucketOptions.samplingMode,
    diagonal: typeof rawBucket.diagonal === 'boolean' ? rawBucket.diagonal : undefined,
  }

  const rawWand =
    typeof rec.wandOptions === 'object' && rec.wandOptions !== null
      ? (rec.wandOptions as Record<string, unknown>)
      : {}
  const wandOptions: WandOptions = {
    contiguous:
      typeof rawWand.contiguous === 'boolean' ? rawWand.contiguous : def.wandOptions.contiguous,
    tolerance: clampInt(
      rawWand.tolerance,
      TOOL_PARAM_BOUNDS.tolerance.min,
      TOOL_PARAM_BOUNDS.tolerance.max,
      def.wandOptions.tolerance,
    ),
    samplingMode:
      rawWand.samplingMode === 'all-layers' ||
      rawWand.samplingMode === 'current-layer' ||
      rawWand.samplingMode === 'specific-layer'
        ? rawWand.samplingMode
        : def.wandOptions.samplingMode,
    samplingLayerId: null,
    diagonal: typeof rawWand.diagonal === 'boolean' ? rawWand.diagonal : def.wandOptions.diagonal,
  }

  const rawColorRange =
    typeof rec.colorRangeOptions === 'object' && rec.colorRangeOptions !== null
      ? (rec.colorRangeOptions as Record<string, unknown>)
      : {}
  const colorRangeOptions: ColorRangeSelectionOptions = {
    tolerance: clampInt(
      rawColorRange.tolerance,
      TOOL_PARAM_BOUNDS.colorRangeTolerance.min,
      TOOL_PARAM_BOUNDS.colorRangeTolerance.max,
      def.colorRangeOptions.tolerance,
    ),
    alphaSensitivity: clampInt(
      rawColorRange.alphaSensitivity,
      TOOL_PARAM_BOUNDS.colorRangeAlpha.min,
      TOOL_PARAM_BOUNDS.colorRangeAlpha.max,
      def.colorRangeOptions.alphaSensitivity ?? 100,
    ),
    contiguous:
      typeof rawColorRange.contiguous === 'boolean'
        ? rawColorRange.contiguous
        : def.colorRangeOptions.contiguous,
    samplingMode:
      rawColorRange.samplingMode === 'all-layers' ||
      rawColorRange.samplingMode === 'current-layer' ||
      rawColorRange.samplingMode === 'specific-layer'
        ? rawColorRange.samplingMode
        : def.colorRangeOptions.samplingMode,
    samplingLayerId: null,
    diagonal:
      typeof rawColorRange.diagonal === 'boolean'
        ? rawColorRange.diagonal
        : def.colorRangeOptions.diagonal,
    sampledHex:
      typeof rawColorRange.sampledHex === 'string' && /^#[0-9a-f]{6}$/i.test(rawColorRange.sampledHex)
        ? rawColorRange.sampledHex.toLowerCase()
        : def.colorRangeOptions.sampledHex,
    sampledAlpha: clampInt(rawColorRange.sampledAlpha, 0, 255, def.colorRangeOptions.sampledAlpha ?? 255),
  }

  const rawLight =
    typeof rec.lightingToolOptions === 'object' && rec.lightingToolOptions !== null
      ? (rec.lightingToolOptions as Record<string, unknown>)
      : {}
  const lightingToolOptions: LightingToolOptionsState = {
    lightingMode:
      rawLight.lightingMode === 'pixelated' || rawLight.lightingMode === 'smooth'
        ? rawLight.lightingMode
        : def.lightingToolOptions.lightingMode,
    intensity: clampInt(
      rawLight.intensity,
      TOOL_PARAM_BOUNDS.lightingIntensity.min,
      TOOL_PARAM_BOUNDS.lightingIntensity.max,
      def.lightingToolOptions.intensity,
    ),
    glowRadius: clampInt(
      rawLight.glowRadius,
      TOOL_PARAM_BOUNDS.lightingGlowRadius.min,
      TOOL_PARAM_BOUNDS.lightingGlowRadius.max,
      def.lightingToolOptions.glowRadius,
    ),
    spread: clampInt(
      rawLight.spread,
      TOOL_PARAM_BOUNDS.lightingSpread.min,
      TOOL_PARAM_BOUNDS.lightingSpread.max,
      def.lightingToolOptions.spread,
    ),
    falloff:
      rawLight.falloff === 'linear' ||
      rawLight.falloff === 'exponential' ||
      rawLight.falloff === 'inverse-square' ||
      rawLight.falloff === 'stepped'
        ? rawLight.falloff
        : def.lightingToolOptions.falloff,
    glowColor:
      rawLight.glowColor === null ||
      (typeof rawLight.glowColor === 'string' && /^#[0-9a-f]{6}$/i.test(rawLight.glowColor))
        ? rawLight.glowColor
        : def.lightingToolOptions.glowColor,
    blendMode:
      rawLight.blendMode === 'add' ||
      rawLight.blendMode === 'screen' ||
      rawLight.blendMode === 'normal'
        ? rawLight.blendMode
        : def.lightingToolOptions.blendMode,
  }

  return {
    brushSize: clampInt(
      rec.brushSize,
      TOOL_PARAM_BOUNDS.brushSize.min,
      TOOL_PARAM_BOUNDS.brushSize.max,
      def.brushSize,
    ),
    brushOpacity: clampInt(
      rec.brushOpacity,
      TOOL_PARAM_BOUNDS.brushOpacity.min,
      TOOL_PARAM_BOUNDS.brushOpacity.max,
      def.brushOpacity,
    ),
    brushMode: VALID_BRUSH_MODES.has(rec.brushMode as BrushMode)
      ? (rec.brushMode as BrushMode)
      : def.brushMode,
    ditherPattern: VALID_DITHER_PATTERNS.has(rec.ditherPattern as DitherPattern)
      ? (rec.ditherPattern as DitherPattern)
      : def.ditherPattern,
    shadingMode: VALID_SHADING_MODES.has(rec.shadingMode as ShadingMode)
      ? (rec.shadingMode as ShadingMode)
      : def.shadingMode,
    shapeMode: VALID_SHAPE_MODES.has(rec.shapeMode as ShapeMode)
      ? (rec.shapeMode as ShapeMode)
      : def.shapeMode,
    selectionType: VALID_SELECTION_TYPES.has(rec.selectionType as SelectionShapeType)
      ? (rec.selectionType as SelectionShapeType)
      : def.selectionType,
    bucketOptions,
    wandOptions,
    colorRangeOptions,
    eyedropperSamplingMode:
      rec.eyedropperSamplingMode === 'composite' || rec.eyedropperSamplingMode === 'current-layer'
        ? rec.eyedropperSamplingMode
        : def.eyedropperSamplingMode,
    watercolorMode:
      typeof rec.watercolorMode === 'boolean' ? rec.watercolorMode : def.watercolorMode,
    sprayMode:
      rec.sprayMode === 'size' || rec.sprayMode === 'opacity' ? rec.sprayMode : def.sprayMode,
    sprayIntensity: clampInt(
      rec.sprayIntensity,
      TOOL_PARAM_BOUNDS.sprayIntensity.min,
      TOOL_PARAM_BOUNDS.sprayIntensity.max,
      def.sprayIntensity,
    ),
    liquifyMode: VALID_LIQUIFY_MODES.has(rec.liquifyMode as LiquifyMode)
      ? (rec.liquifyMode as LiquifyMode)
      : def.liquifyMode,
    stabilizer: clampInt(
      rec.stabilizer,
      TOOL_PARAM_BOUNDS.stabilizer.min,
      TOOL_PARAM_BOUNDS.stabilizer.max,
      def.stabilizer,
    ),
    strokeAutoAa: typeof rec.strokeAutoAa === 'boolean' ? rec.strokeAutoAa : def.strokeAutoAa,
    perfectAngle: typeof rec.perfectAngle === 'boolean' ? rec.perfectAngle : def.perfectAngle,
    lineCurveMode: typeof rec.lineCurveMode === 'boolean' ? rec.lineCurveMode : def.lineCurveMode,
    polygonSides: clampInt(
      rec.polygonSides,
      TOOL_PARAM_BOUNDS.polygonSides.min,
      TOOL_PARAM_BOUNDS.polygonSides.max,
      def.polygonSides,
    ),
    polygonCornerRadius: clampInt(
      rec.polygonCornerRadius,
      TOOL_PARAM_BOUNDS.polygonCornerRadius.min,
      TOOL_PARAM_BOUNDS.polygonCornerRadius.max,
      def.polygonCornerRadius,
    ),
    shapePerfectRatio:
      typeof rec.shapePerfectRatio === 'boolean' ? rec.shapePerfectRatio : def.shapePerfectRatio,
    shapeCenterOrigin:
      typeof rec.shapeCenterOrigin === 'boolean' ? rec.shapeCenterOrigin : def.shapeCenterOrigin,
    lightingToolOptions,
  }
}

export function loadPersistedToolOptions(storage?: Storage): PersistedToolOptions {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined)
  if (!store) return DEFAULT_PERSISTED_TOOL_OPTIONS
  try {
    const raw = store.getItem(TOOL_OPTIONS_STORAGE_KEY)
    if (!raw) return DEFAULT_PERSISTED_TOOL_OPTIONS
    return normalizePersistedToolOptions(JSON.parse(raw))
  } catch {
    return DEFAULT_PERSISTED_TOOL_OPTIONS
  }
}

export function savePersistedToolOptions(options: PersistedToolOptions, storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined)
  if (!store) return
  try {
    store.setItem(TOOL_OPTIONS_STORAGE_KEY, JSON.stringify(options))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export interface PersistedTextToolConfig {
  readonly fontFamily: string
  readonly fontSize: number
  readonly align: TextAlignMode
  readonly lineSpacing: number
  readonly letterSpacing: number
  readonly antiAlias: boolean
  readonly threshold: number
}

export const TEXT_TOOL_CONFIG_STORAGE_KEY = 'pxlb.textToolConfig.v1'

export const DEFAULT_TEXT_TOOL_CONFIG: PersistedTextToolConfig = {
  fontFamily: 'monospace',
  fontSize: 10,
  align: 'left',
  lineSpacing: 0,
  letterSpacing: 0,
  antiAlias: false,
  threshold: 128,
}

export function normalizePersistedTextToolConfig(raw: unknown): PersistedTextToolConfig {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_TEXT_TOOL_CONFIG
  const rec = raw as Record<string, unknown>
  const def = DEFAULT_TEXT_TOOL_CONFIG
  const fontFamily =
    typeof rec.fontFamily === 'string' && rec.fontFamily.trim().length > 0
      ? rec.fontFamily.trim().slice(0, 80)
      : def.fontFamily
  const align: TextAlignMode =
    rec.align === 'left' || rec.align === 'center' || rec.align === 'right'
      ? rec.align
      : def.align
  return {
    fontFamily,
    fontSize: clampInt(
      rec.fontSize,
      TEXT_TOOL_BOUNDS.fontSize.min,
      TEXT_TOOL_BOUNDS.fontSize.max,
      def.fontSize,
    ),
    align,
    lineSpacing: clampInt(
      rec.lineSpacing,
      TEXT_TOOL_BOUNDS.lineSpacing.min,
      TEXT_TOOL_BOUNDS.lineSpacing.max,
      def.lineSpacing,
    ),
    letterSpacing: clampInt(
      rec.letterSpacing,
      TEXT_TOOL_BOUNDS.letterSpacing.min,
      TEXT_TOOL_BOUNDS.letterSpacing.max,
      def.letterSpacing,
    ),
    antiAlias: typeof rec.antiAlias === 'boolean' ? rec.antiAlias : def.antiAlias,
    threshold: clampInt(
      rec.threshold,
      TEXT_TOOL_BOUNDS.threshold.min,
      TEXT_TOOL_BOUNDS.threshold.max,
      def.threshold,
    ),
  }
}

export function loadPersistedTextToolConfig(storage?: Storage): PersistedTextToolConfig {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined)
  if (!store) return DEFAULT_TEXT_TOOL_CONFIG
  try {
    const raw = store.getItem(TEXT_TOOL_CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_TEXT_TOOL_CONFIG
    return normalizePersistedTextToolConfig(JSON.parse(raw))
  } catch {
    return DEFAULT_TEXT_TOOL_CONFIG
  }
}

export function savePersistedTextToolConfig(config: PersistedTextToolConfig, storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined)
  if (!store) return
  try {
    store.setItem(TEXT_TOOL_CONFIG_STORAGE_KEY, JSON.stringify(normalizePersistedTextToolConfig(config)))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function resetToolOptionsToDefault(
  tool: ToolId,
  current: PersistedToolOptions,
): PersistedToolOptions {
  const def = DEFAULT_PERSISTED_TOOL_OPTIONS
  switch (tool) {
    case 'brush':
      return {
        ...current,
        brushSize: def.brushSize,
        brushOpacity: def.brushOpacity,
        brushMode: def.brushMode,
        ditherPattern: def.ditherPattern,
        shadingMode: def.shadingMode,
        watercolorMode: def.watercolorMode,
        sprayMode: def.sprayMode,
        sprayIntensity: def.sprayIntensity,
        stabilizer: def.stabilizer,
        strokeAutoAa: def.strokeAutoAa,
      }
    case 'eraser':
      return {
        ...current,
        brushSize: def.brushSize,
        brushOpacity: def.brushOpacity,
        brushMode: 'square',
        sprayMode: def.sprayMode,
        sprayIntensity: def.sprayIntensity,
        stabilizer: def.stabilizer,
      }
    case 'line':
      return {
        ...current,
        brushSize: def.brushSize,
        brushOpacity: def.brushOpacity,
        perfectAngle: def.perfectAngle,
        lineCurveMode: def.lineCurveMode,
        strokeAutoAa: def.strokeAutoAa,
        stabilizer: def.stabilizer,
      }
    case 'rect':
      return {
        ...current,
        brushSize: def.brushSize,
        brushOpacity: def.brushOpacity,
        shapeMode: def.shapeMode,
        polygonSides: def.polygonSides,
        polygonCornerRadius: def.polygonCornerRadius,
        shapePerfectRatio: def.shapePerfectRatio,
        shapeCenterOrigin: def.shapeCenterOrigin,
        strokeAutoAa: def.strokeAutoAa,
      }
    case 'fill':
      return {
        ...current,
        brushOpacity: def.brushOpacity,
        bucketOptions: { ...def.bucketOptions },
      }
    case 'selection':
      return {
        ...current,
        selectionType: def.selectionType,
        wandOptions: { ...def.wandOptions },
        colorRangeOptions: { ...def.colorRangeOptions },
      }
    case 'eyedropper':
      return {
        ...current,
        eyedropperSamplingMode: def.eyedropperSamplingMode,
      }
    case 'liquify':
      return {
        ...current,
        brushSize: def.brushSize,
        liquifyMode: def.liquifyMode,
      }
    case 'light-brush':
    case 'light-beam':
    case 'light-streak':
    case 'light-trail':
    case 'neon-pen':
      return {
        ...current,
        brushSize: def.brushSize,
        brushOpacity: def.brushOpacity,
        lightingToolOptions: { ...def.lightingToolOptions },
      }
    case 'move':
    case 'pan':
    default:
      return current
  }
}

export function isToolOptionsModified(
  tool: ToolId,
  current: PersistedToolOptions,
): boolean {
  const def = DEFAULT_PERSISTED_TOOL_OPTIONS
  switch (tool) {
    case 'brush':
      return (
        current.brushSize !== def.brushSize ||
        current.brushOpacity !== def.brushOpacity ||
        current.brushMode !== def.brushMode ||
        current.ditherPattern !== def.ditherPattern ||
        current.shadingMode !== def.shadingMode ||
        current.watercolorMode !== def.watercolorMode ||
        current.sprayIntensity !== def.sprayIntensity ||
        current.stabilizer !== def.stabilizer ||
        current.strokeAutoAa !== def.strokeAutoAa
      )
    case 'eraser':
      return (
        current.brushSize !== def.brushSize ||
        current.brushOpacity !== def.brushOpacity ||
        (current.brushMode !== 'square' && current.brushMode !== def.brushMode) ||
        current.stabilizer !== def.stabilizer
      )
    case 'line':
      return (
        current.brushSize !== def.brushSize ||
        current.brushOpacity !== def.brushOpacity ||
        current.perfectAngle !== def.perfectAngle ||
        current.lineCurveMode !== def.lineCurveMode ||
        current.strokeAutoAa !== def.strokeAutoAa ||
        current.stabilizer !== def.stabilizer
      )
    case 'rect':
      return (
        current.brushSize !== def.brushSize ||
        current.brushOpacity !== def.brushOpacity ||
        current.shapeMode !== def.shapeMode ||
        current.polygonSides !== def.polygonSides ||
        current.polygonCornerRadius !== def.polygonCornerRadius ||
        current.shapePerfectRatio !== def.shapePerfectRatio ||
        current.shapeCenterOrigin !== def.shapeCenterOrigin ||
        current.strokeAutoAa !== def.strokeAutoAa
      )
    case 'fill':
      return (
        current.brushOpacity !== def.brushOpacity ||
        current.bucketOptions.contiguous !== def.bucketOptions.contiguous ||
        current.bucketOptions.tolerance !== def.bucketOptions.tolerance ||
        current.bucketOptions.fillMode !== def.bucketOptions.fillMode ||
        current.bucketOptions.ditherPattern !== def.bucketOptions.ditherPattern ||
        current.bucketOptions.samplingMode !== def.bucketOptions.samplingMode ||
        Boolean(current.bucketOptions.diagonal) !== Boolean(def.bucketOptions.diagonal)
      )
    case 'selection':
      return (
        current.selectionType !== def.selectionType ||
        current.wandOptions.contiguous !== def.wandOptions.contiguous ||
        current.wandOptions.tolerance !== def.wandOptions.tolerance ||
        current.wandOptions.samplingMode !== def.wandOptions.samplingMode ||
        Boolean(current.wandOptions.diagonal) !== Boolean(def.wandOptions.diagonal) ||
        current.colorRangeOptions.tolerance !== def.colorRangeOptions.tolerance ||
        current.colorRangeOptions.contiguous !== def.colorRangeOptions.contiguous
      )
    case 'eyedropper':
      return current.eyedropperSamplingMode !== def.eyedropperSamplingMode
    case 'liquify':
      return (
        current.brushSize !== def.brushSize ||
        current.liquifyMode !== def.liquifyMode
      )
    case 'light-brush':
    case 'light-beam':
    case 'light-streak':
    case 'light-trail':
    case 'neon-pen':
      return (
        current.brushSize !== def.brushSize ||
        current.brushOpacity !== def.brushOpacity ||
        current.lightingToolOptions.lightingMode !== def.lightingToolOptions.lightingMode ||
        current.lightingToolOptions.intensity !== def.lightingToolOptions.intensity ||
        current.lightingToolOptions.glowRadius !== def.lightingToolOptions.glowRadius ||
        current.lightingToolOptions.spread !== def.lightingToolOptions.spread ||
        current.lightingToolOptions.falloff !== def.lightingToolOptions.falloff ||
        current.lightingToolOptions.glowColor !== def.lightingToolOptions.glowColor ||
        current.lightingToolOptions.blendMode !== def.lightingToolOptions.blendMode
      )
    case 'move':
    case 'pan':
    default:
      return false
  }
}

