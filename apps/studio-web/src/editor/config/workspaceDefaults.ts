import type {
  Id,
  OffCanvasPixel,
  ProjectDocument,
  TilemapContent,
  TilemapLayerConfig,
} from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import type { LayerPanelDockPosition, WorkspacePreferences } from '../components/SettingsModal'
import type { ShortcutActionId } from './keyboardShortcuts'
import {
  DEFAULT_BACKUP_INTERVAL_MINUTES,
  DEFAULT_BACKUP_MAX_COUNT,
  normalizeBackupDestination,
  normalizeBackupEnabled,
  normalizeBackupIntervalMinutes,
  normalizeBackupMaxCount,
} from '../backups'
import {
  DEFAULT_JOYSTICK_POSITION,
  DEFAULT_JOYSTICK_RESET_AFTER,
  DEFAULT_JOYSTICK_SLOTS,
  joystickPositionEqual,
  joystickResetAfterEqual,
  joystickSlotsEqual,
  normalizeJoystickPosition,
  normalizeJoystickResetAfter,
  normalizeJoystickSlots,
} from './joystickSlots'
import { normalizeKeyboardShortcutsPref } from './keyboardShortcuts'
import { normalizeCustomThemeColors, normalizeStudioTheme } from '../themeColors'
import { normalizeUiLanguage, translateActive } from '../locale'
import { normalizeIconPackMode } from '../iconPacks'
import { normalizeUiFontMode } from '../customFont'
import { normalizeTimelapseEnabled } from '../timelapseStorage'
import { normalizeStorageLocation } from '../storage/storageContracts'
import {
  bottomDockOrdersEqual,
  clampBottomDockWidth,
  clampSideDockHeight,
  clampTimelineDockHeight,
  normalizeBottomDockAlignment,
  normalizeBottomDockGap,
  normalizeBottomDockOrder,
  normalizeTimelineRowPlacement,
} from './bottomDockLayout'
import type { IconName } from '../icons'
import type {
  BrushMode,
  DitherPattern,
  EditorSelection,
  Point,
  ShadingMode,
  ShapeMode,
  StrokeCompositor,
  StrokeOpacityBlendContext,
  ToolId,
} from '../model'
import type { PerspectiveCorners } from '../pixquareTools'

export interface StrokeSession {
  readonly working: WorkingPixelBuffer
  readonly baseWorking: WorkingPixelBuffer | null
  readonly preservedOffCanvas: readonly OffCanvasPixel[]
  readonly tool: ToolId
  readonly brushMode: BrushMode
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  readonly shapeMode: ShapeMode
  readonly brushSize: number
  readonly celId: Id
  colorDocument: ProjectDocument
  readonly paletteIndex: number
  readonly activeHex: string
  readonly activeAlpha: number
  readonly watercolor: boolean
  readonly sprayMode: 'size' | 'opacity'
  readonly sprayIntensity: number
  readonly rngSeed: number
  readonly tileWrap: { readonly width: number; readonly height: number } | null
  readonly isTilemapLayer: boolean
  readonly tilemapConfig: TilemapLayerConfig | null
  readonly tilemapContent: TilemapContent | null
  readonly opacity: number
  readonly actingAsEraser: boolean
  readonly alphaLock: boolean
  readonly pixelPerfect: boolean
  readonly strokeAutoAa: boolean
  readonly selectionMask: Uint8Array | null
  readonly label: string
  readonly compositor: StrokeCompositor
  readonly blendCtx: StrokeOpacityBlendContext | undefined
  readonly origin: Point
  shapeOrigin: Point
  shapeEnd: Point
  shapeRotationDeg: number
  shapeRotated: boolean
  readonly rawPoints: Point[]
  last: Point
  lastCustomBrushPoint: Point | null
}

export interface LineCurveSession {
  readonly celId: Id
  readonly working: WorkingPixelBuffer
  readonly baseWorking: WorkingPixelBuffer
  readonly preservedOffCanvas: readonly OffCanvasPixel[]
  readonly colorDocument: ProjectDocument
  readonly compositor: StrokeCompositor
  readonly blendCtx: StrokeOpacityBlendContext | undefined
  readonly paletteIndex: number
  readonly activeHex: string
  readonly activeAlpha: number
  readonly watercolor: boolean
  readonly brushSize: number
  readonly opacity: number
  readonly actingAsEraser: boolean
  readonly alphaLock: boolean
  readonly selectionMask: Uint8Array | null
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  readonly p0: Point
  readonly p3: Point
  c1: Point
  c2: Point
}

export interface LinePolylineSession {
  readonly celId: Id
  readonly working: WorkingPixelBuffer
  readonly baseWorking: WorkingPixelBuffer
  readonly preservedOffCanvas: readonly OffCanvasPixel[]
  colorDocument: ProjectDocument
  readonly compositor: StrokeCompositor
  readonly blendCtx: StrokeOpacityBlendContext | undefined
  readonly paletteIndex: number
  readonly activeHex: string
  readonly activeAlpha: number
  readonly watercolor: boolean
  readonly brushMode: BrushMode
  readonly brushSize: number
  readonly opacity: number
  readonly actingAsEraser: boolean
  readonly alphaLock: boolean
  readonly strokeAutoAa: boolean
  readonly isTilemapLayer: boolean
  readonly tilemapConfig: TilemapLayerConfig | null
  readonly tilemapContent: TilemapContent | null
  readonly tileWrap: { readonly width: number; readonly height: number } | null
  readonly selectionMask: Uint8Array | null
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  vertices: Point[]
  hoverEnd: Point | null
}

export interface TransformSession {
  readonly celId: Id
  readonly selection: EditorSelection
  readonly baseWorking: WorkingPixelBuffer
  readonly baseOffCanvas: readonly OffCanvasPixel[]
  readonly compositor: StrokeCompositor
  readonly previewWorking: WorkingPixelBuffer
  dx: number
  dy: number
  scaleX: number
  scaleY: number
  rotationDeg: number
  skewX: number
  skewY: number
  perspectiveMode: boolean
  perspectiveCorners: PerspectiveCorners
}

export interface PanSession {
  readonly pointerId: number
  lastX: number
  lastY: number
}

export interface GestureSession {
  readonly distance: number
  readonly angle: number
  readonly center: Point
  readonly startTime: number
  readonly startDistance: number
}

export const TOOL_ICON_MAP: Record<ToolId, IconName> = {
  move: 'move',
  brush: 'brush',
  eraser: 'eraser',
  line: 'line',
  rect: 'rect',
  selection: 'selection',
  fill: 'fill',
  eyedropper: 'eyedropper',
  pan: 'hand',
  liquify: 'liquify',
}

export const TOOL_LABELS: Record<ToolId, string> = {
  get move() {
    return translateActive('toolDesc.move')
  },
  get brush() {
    return translateActive('toolDesc.brush')
  },
  get eraser() {
    return translateActive('toolDesc.eraser')
  },
  get line() {
    return translateActive('toolDesc.line')
  },
  get rect() {
    return translateActive('toolDesc.rect')
  },
  get selection() {
    return translateActive('toolDesc.selection')
  },
  get fill() {
    return translateActive('toolDesc.fill')
  },
  get eyedropper() {
    return translateActive('toolDesc.eyedropper')
  },
  get pan() {
    return translateActive('toolDesc.pan')
  },
  get liquify() {
    return translateActive('toolDesc.liquify')
  },
}

export function normalizeLayerPanelPosition(value: unknown): LayerPanelDockPosition {
  return value === 'left' || value === 'right' || value === 'bottom' ? value : 'bottom'
}

export function normalizeLayerOnlyPanel(value: unknown): boolean {
  return value === true
}

export function normalizeExpandedWidthTimeline(value: unknown): boolean {
  return value === true
}

export function normalizeQuickShapeHoldLine(value: unknown): boolean {
  return typeof value === 'boolean' ? value : true
}

export function normalizeIndicesStartAtZero(value: unknown): boolean {
  return value === true
}

export function formatDisplayIndex(zeroBasedIndex: number, indicesStartAtZero = false): number {
  const safeIndex = Number.isFinite(zeroBasedIndex) ? Math.max(0, Math.floor(zeroBasedIndex)) : 0
  return indicesStartAtZero ? safeIndex : safeIndex + 1
}

export function resolveEffectiveLayerDockPosition(
  prefs: Pick<WorkspacePreferences, 'layerPanelPosition' | 'layerOnlyPanel' | 'leftHanded'>,
): LayerPanelDockPosition {
  const pos = normalizeLayerPanelPosition(prefs.layerPanelPosition)
  if (!prefs.layerOnlyPanel) return pos
  if (pos === 'left' || pos === 'right') return pos
  return prefs.leftHanded ? 'left' : 'right'
}

export function resolveExpandedWidthTimeline(
  prefs: Pick<
    WorkspacePreferences,
    'expandedWidthTimeline' | 'layerPanelPosition' | 'layerOnlyPanel' | 'leftHanded'
  >,
): boolean {
  return (
    normalizeExpandedWidthTimeline(prefs.expandedWidthTimeline) &&
    resolveEffectiveLayerDockPosition(prefs) === 'bottom'
  )
}

export function normalizeWorkspacePrefs(prefs: WorkspacePreferences): WorkspacePreferences {
  const normalizedPos = normalizeLayerPanelPosition(prefs.layerPanelPosition)
  const normalizedLayerOnly = normalizeLayerOnlyPanel(prefs.layerOnlyPanel)
  const normalizedExpandedWidth = normalizeExpandedWidthTimeline(prefs.expandedWidthTimeline)
  const normalizedQuickShapeHoldLine = normalizeQuickShapeHoldLine(prefs.quickShapeHoldLine)
  const normalizedIndicesStartAtZero = normalizeIndicesStartAtZero(prefs.indicesStartAtZero)
  const normalizedShortcuts = normalizeKeyboardShortcutsPref(prefs.keyboardShortcuts)
  const normalizedJoystickSlots = normalizeJoystickSlots(prefs.joystickSlots)
  const sameJoystickSlots = joystickSlotsEqual(prefs.joystickSlots, normalizedJoystickSlots)
  const normalizedJoystickResetAfter = normalizeJoystickResetAfter(prefs.joystickResetAfter)
  const sameJoystickResetAfter = joystickResetAfterEqual(
    prefs.joystickResetAfter,
    normalizedJoystickResetAfter,
  )
  const normalizedJoystickPosition = normalizeJoystickPosition(prefs.joystickPosition)
  const sameJoystickPosition = joystickPositionEqual(prefs.joystickPosition, normalizedJoystickPosition)
  const normalizedBackupEnabled = normalizeBackupEnabled(prefs.backupEnabled)
  const normalizedBackupInterval = normalizeBackupIntervalMinutes(prefs.backupIntervalMinutes)
  const normalizedBackupCount = normalizeBackupMaxCount(prefs.backupMaxCount)
  const normalizedBackupDestination = normalizeBackupDestination(prefs.backupDestination)
  const sameBackup =
    normalizedBackupEnabled === (prefs.backupEnabled ?? false) &&
    normalizedBackupInterval === (prefs.backupIntervalMinutes ?? DEFAULT_BACKUP_INTERVAL_MINUTES) &&
    normalizedBackupCount === (prefs.backupMaxCount ?? DEFAULT_BACKUP_MAX_COUNT) &&
    normalizedBackupDestination === (prefs.backupDestination ?? 'device')
  const normalizedTheme = normalizeStudioTheme(prefs.theme)
  const normalizedCustomColors = normalizeCustomThemeColors(prefs.customThemeColors)
  const themeChanged = normalizedTheme !== prefs.theme
  const colorsChanged = normalizedCustomColors !== prefs.customThemeColors
  const normalizedUiLanguage = normalizeUiLanguage(prefs.uiLanguage)
  const languageChanged = normalizedUiLanguage !== prefs.uiLanguage
  const normalizedIconPack = normalizeIconPackMode(prefs.iconPack)
  const iconPackChanged = normalizedIconPack !== prefs.iconPack
  const normalizedUiFontMode = normalizeUiFontMode(prefs.uiFontMode)
  const uiFontModeChanged = normalizedUiFontMode !== prefs.uiFontMode
  const normalizedTimelapseEnabled = normalizeTimelapseEnabled(prefs.timelapseEnabled)
  const sameTimelapseEnabled = normalizedTimelapseEnabled === (prefs.timelapseEnabled ?? true)
  const normalizedStorageLocation = normalizeStorageLocation(prefs.storageLocation)
  const sameStorageLocation = normalizedStorageLocation === (prefs.storageLocation ?? 'device')

  const hasBottomOrder = prefs.bottomDockOrder !== undefined
  const normalizedBottomOrder = hasBottomOrder ? normalizeBottomDockOrder(prefs.bottomDockOrder) : undefined
  const sameBottomOrder =
    !hasBottomOrder ||
    (Array.isArray(prefs.bottomDockOrder) &&
      bottomDockOrdersEqual(prefs.bottomDockOrder, normalizedBottomOrder!))

  const hasBottomAlignment = prefs.bottomDockAlignment !== undefined
  const normalizedBottomAlignment = hasBottomAlignment
    ? normalizeBottomDockAlignment(prefs.bottomDockAlignment)
    : undefined
  const sameBottomAlignment = !hasBottomAlignment || normalizedBottomAlignment === prefs.bottomDockAlignment

  const hasBottomGap = prefs.bottomDockGap !== undefined
  const normalizedBottomGap = hasBottomGap ? normalizeBottomDockGap(prefs.bottomDockGap) : undefined
  const sameBottomGap = !hasBottomGap || normalizedBottomGap === prefs.bottomDockGap

  const hasTimelineRow = prefs.timelineRowPlacement !== undefined
  const normalizedTimelineRow = hasTimelineRow
    ? normalizeTimelineRowPlacement(prefs.timelineRowPlacement)
    : undefined
  const sameTimelineRow = !hasTimelineRow || normalizedTimelineRow === prefs.timelineRowPlacement

  const hasGestureWidth = prefs.gestureDockWidth !== undefined
  const normalizedGestureWidth = hasGestureWidth
    ? clampBottomDockWidth('gesture', prefs.gestureDockWidth!)
    : undefined
  const sameGestureWidth = !hasGestureWidth || normalizedGestureWidth === prefs.gestureDockWidth

  const hasPaletteWidth = prefs.paletteDockWidth !== undefined
  const normalizedPaletteWidth = hasPaletteWidth
    ? clampBottomDockWidth('palette', prefs.paletteDockWidth!)
    : undefined
  const samePaletteWidth = !hasPaletteWidth || normalizedPaletteWidth === prefs.paletteDockWidth

  const hasTimelineWidth = prefs.timelineDockWidth !== undefined
  const normalizedTimelineWidth = hasTimelineWidth
    ? clampBottomDockWidth('timeline', prefs.timelineDockWidth!)
    : undefined
  const sameTimelineWidth = !hasTimelineWidth || normalizedTimelineWidth === prefs.timelineDockWidth

  const hasGestureHeight = prefs.gestureDockHeight !== undefined && prefs.gestureDockHeight !== null
  const normalizedGestureHeight =
    prefs.gestureDockHeight === null
      ? null
      : hasGestureHeight
        ? clampSideDockHeight(prefs.gestureDockHeight!)
        : undefined
  const sameGestureHeight =
    prefs.gestureDockHeight === undefined ||
    prefs.gestureDockHeight === null ||
    normalizedGestureHeight === prefs.gestureDockHeight

  const hasPaletteHeight = prefs.paletteDockHeight !== undefined && prefs.paletteDockHeight !== null
  const normalizedPaletteHeight =
    prefs.paletteDockHeight === null
      ? null
      : hasPaletteHeight
        ? clampSideDockHeight(prefs.paletteDockHeight!)
        : undefined
  const samePaletteHeight =
    prefs.paletteDockHeight === undefined ||
    prefs.paletteDockHeight === null ||
    normalizedPaletteHeight === prefs.paletteDockHeight

  const hasTimelineHeight = prefs.timelineDockHeight !== undefined
  const normalizedTimelineHeight = hasTimelineHeight
    ? clampTimelineDockHeight(prefs.timelineDockHeight!)
    : undefined
  const sameTimelineHeight = !hasTimelineHeight || normalizedTimelineHeight === prefs.timelineDockHeight

  const currentShortcuts = prefs.keyboardShortcuts ?? {}
  const sameShortcuts =
    Object.keys(normalizedShortcuts).length === Object.keys(currentShortcuts).length &&
    (Object.keys(normalizedShortcuts) as ShortcutActionId[]).every(
      (k) => normalizedShortcuts[k] === currentShortcuts[k],
    )
  if (
    normalizedPos === prefs.layerPanelPosition &&
    normalizedLayerOnly === prefs.layerOnlyPanel &&
    normalizedExpandedWidth === prefs.expandedWidthTimeline &&
    normalizedQuickShapeHoldLine === prefs.quickShapeHoldLine &&
    normalizedIndicesStartAtZero === prefs.indicesStartAtZero &&
    sameShortcuts &&
    sameJoystickSlots &&
    sameJoystickResetAfter &&
    sameJoystickPosition &&
    sameBackup &&
    sameTimelapseEnabled &&
    sameStorageLocation &&
    sameBottomOrder &&
    sameBottomAlignment &&
    sameBottomGap &&
    sameTimelineRow &&
    sameGestureWidth &&
    samePaletteWidth &&
    sameTimelineWidth &&
    sameGestureHeight &&
    samePaletteHeight &&
    sameTimelineHeight &&
    !themeChanged &&
    !colorsChanged &&
    !languageChanged &&
    !iconPackChanged &&
    !uiFontModeChanged
  ) {
    return prefs
  }
  return {
    ...prefs,
    ...(themeChanged ? { theme: normalizedTheme } : {}),
    ...(colorsChanged && normalizedCustomColors !== undefined
      ? { customThemeColors: normalizedCustomColors }
      : {}),
    ...(languageChanged && normalizedUiLanguage !== undefined
      ? { uiLanguage: normalizedUiLanguage }
      : {}),
    ...(iconPackChanged && normalizedIconPack !== undefined
      ? { iconPack: normalizedIconPack }
      : {}),
    ...(uiFontModeChanged && normalizedUiFontMode !== undefined
      ? { uiFontMode: normalizedUiFontMode }
      : {}),
    ...(normalizedBottomOrder !== undefined ? { bottomDockOrder: normalizedBottomOrder } : {}),
    ...(normalizedBottomAlignment !== undefined
      ? { bottomDockAlignment: normalizedBottomAlignment }
      : {}),
    ...(normalizedBottomGap !== undefined ? { bottomDockGap: normalizedBottomGap } : {}),
    ...(normalizedTimelineRow !== undefined ? { timelineRowPlacement: normalizedTimelineRow } : {}),
    ...(normalizedGestureWidth !== undefined ? { gestureDockWidth: normalizedGestureWidth } : {}),
    ...(normalizedPaletteWidth !== undefined ? { paletteDockWidth: normalizedPaletteWidth } : {}),
    ...(normalizedTimelineWidth !== undefined ? { timelineDockWidth: normalizedTimelineWidth } : {}),
    ...(normalizedGestureHeight !== undefined ? { gestureDockHeight: normalizedGestureHeight } : {}),
    ...(normalizedPaletteHeight !== undefined ? { paletteDockHeight: normalizedPaletteHeight } : {}),
    ...(normalizedTimelineHeight !== undefined ? { timelineDockHeight: normalizedTimelineHeight } : {}),
    layerPanelPosition: normalizedPos,
    layerOnlyPanel: normalizedLayerOnly,
    expandedWidthTimeline: normalizedExpandedWidth,
    quickShapeHoldLine: normalizedQuickShapeHoldLine,
    indicesStartAtZero: normalizedIndicesStartAtZero,
    timelapseEnabled: normalizedTimelapseEnabled,
    storageLocation: normalizedStorageLocation,
    keyboardShortcuts: normalizedShortcuts,
    joystickSlots: normalizedJoystickSlots,
    joystickResetAfter: normalizedJoystickResetAfter,
    joystickPosition: normalizedJoystickPosition,
    backupEnabled: normalizedBackupEnabled,
    backupIntervalMinutes: normalizedBackupInterval,
    backupMaxCount: normalizedBackupCount,
    backupDestination: normalizedBackupDestination,
  }
}

export const DEFAULT_PREFS: WorkspacePreferences = {
  theme: 'retro-dark',
  layerPanelPosition: 'bottom',
  layerOnlyPanel: false,
  expandedWidthTimeline: false,
  leftHanded: false,
  autoSave: true,
  timelapseEnabled: true,
  storageLocation: 'device',
  backupEnabled: false,
  backupIntervalMinutes: DEFAULT_BACKUP_INTERVAL_MINUTES,
  backupMaxCount: DEFAULT_BACKUP_MAX_COUNT,
  backupDestination: 'device',
  indicesStartAtZero: false,
  showToasts: true,
  showOpacity: true,
  showHistoryButtons: true,
  showPixelGrid: true,
  gridThreshold: 8,
  tiledMode: false,
  pixelPerfect: false,
  returnAfterEyedropper: false,
  sliderQuickTool: 'eyedropper',
  sizeBookmarks: [1, 2, 4, 8, 16],
  opacityBookmarks: [0, 25, 50, 75, 100],
  quickPinchFit: true,
  canvasRotationEnabled: true,
  threeFingerSlide: 'size-opacity',
  swipeNavigateFrames: true,
  longPressEyedropper: true,
  quickShapeHoldLine: true,
  keyboardShortcuts: {},
  joystickSlots: DEFAULT_JOYSTICK_SLOTS,
  joystickResetAfter: DEFAULT_JOYSTICK_RESET_AFTER,
  joystickPosition: DEFAULT_JOYSTICK_POSITION,
  pencilSqueezeMode: 'tool-customization',
  pencilDoubleTapAction: 'eraser',
  pressureSizeEnabled: true,
  pressureDitherEnabled: false,
  pressureCurve: 'linear',
  pressureCurveGamma: 1,
  onionSkin: {
    enabled: false,
    backward: 1,
    forward: 1,
    opacity: 35,
    backwardColor: '#3b82f6',
    forwardColor: '#22c55e',
    loopWrap: false,
  },
  layerFlashEnabled: true,
}
