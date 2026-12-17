import type {
  Id,
  OffCanvasPixel,
  ProjectDocument,
  TilemapContent,
  TilemapLayerConfig,
} from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import type { LayerPanelDockPosition, WorkspacePreferences } from '../components/SettingsModal'
import {
  detectShortcutProfile,
  normalizeKeyboardShortcutsPref,
  type HoldAltOverride,
  type HoldSpaceOverride,
  type MouseMiddleAction,
  type MouseRightAction,
  type MouseWheelAction,
  type ShortcutActionId,
  type ShortcutProfileId,
  type StylusBarrelPrimaryAction,
  type StylusBarrelSecondaryAction,
} from './keyboardShortcuts'
import {
  normalizeFloatingPanelBounds,
  normalizeSavedWorkspaceLayouts,
} from './workspaceLayouts'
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
import { normalizeCustomThemeColors, normalizeStudioTheme } from '../themeColors'
import { sanitizeCommunityThemeId } from '../communityThemes'
import { normalizeUiLanguage, translateActive, type MessageId } from '../locale'
import { normalizeIconPackMode } from '../iconPacks'
import { normalizeUiFontMode } from '../customFont'
import { normalizeTimelapseEnabled } from '../timelapseStorage'
import { normalizeStorageLocation } from '../storage/storageContracts'
import {
  WORKSPACE_PROFILES_VERSION,
  bottomDockOrdersEqual,
  clampBottomDockWidth,
  clampPropertiesDockWidth,
  clampSideDockHeight,
  clampTimelineDockHeight,
  createDefaultWorkspaceProfile,
  normalizeBottomDockAlignment,
  normalizeBottomDockGap,
  normalizeBottomDockOrder,
  normalizeTimelineRowPlacement,
  normalizeWorkspaceLayoutProfile,
  workspaceLayoutProfilesEqual,
  type WorkspaceLayoutProfile,
  type WorkspaceProfileId,
} from './bottomDockLayout'
import type { IconName } from '../icons'
import type {
  BrushMode,
  DitherPattern,
  EditorSelection,
  PixelClipboard,
  Point,
  ShadingMode,
  ShapeMode,
  StrokeCompositor,
  StrokeOpacityBlendContext,
  ToolId,
} from '../model'
import type { PerspectiveCorners, TransformPivot } from '../pixquareTools'

export type { TransformPivot } from '../pixquareTools'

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
  readonly lightTrack?: Float32Array | null
}

export interface LineCurveSession {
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
  readonly brushSize: number
  readonly opacity: number
  readonly actingAsEraser: boolean
  readonly alphaLock: boolean
  readonly strokeAutoAa?: boolean
  readonly isTilemapLayer?: boolean
  readonly tilemapConfig?: TilemapLayerConfig | null
  readonly tilemapContent?: TilemapContent | null
  readonly tileWrap?: { readonly width: number; readonly height: number } | null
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
  pivot: TransformPivot
  perspectiveMode: boolean
  perspectiveCorners: PerspectiveCorners
}

export interface FloatingPasteSession {
  readonly kind: 'paste' | 'duplicate'
  readonly celId: Id
  readonly layerId: Id
  readonly frameId: Id
  readonly clipboard: PixelClipboard
  readonly baseWorking: WorkingPixelBuffer
  readonly baseOffCanvas: readonly OffCanvasPixel[]
  readonly compositor: StrokeCompositor
  readonly previewWorking: WorkingPixelBuffer
  readonly originDestX: number
  readonly originDestY: number
  destX: number
  destY: number
  dx: number
  dy: number
  transformActive: boolean
  scaleX: number
  scaleY: number
  rotationDeg: number
  skewX: number
  skewY: number
  pivot: TransformPivot
  perspectiveMode: boolean
  perspectiveCorners: PerspectiveCorners
  readonly preSessionSelection: EditorSelection | null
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
  'light-brush': 'light-brush',
  'light-beam': 'light-beam',
  'light-streak': 'light-streak',
  'light-trail': 'light-trail',
  'neon-pen': 'neon-pen',
}

export const TOOL_MESSAGE_IDS: Record<ToolId, MessageId> = {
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
  'light-brush': 'tool.lightBrush',
  'light-beam': 'tool.lightBeam',
  'light-streak': 'tool.lightStreak',
  'light-trail': 'tool.lightTrail',
  'neon-pen': 'tool.neonPen',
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
  get 'light-brush'() {
    return translateActive('tool.lightBrush')
  },
  get 'light-beam'() {
    return translateActive('tool.lightBeam')
  },
  get 'light-streak'() {
    return translateActive('tool.lightStreak')
  },
  get 'light-trail'() {
    return translateActive('tool.lightTrail')
  },
  get 'neon-pen'() {
    return translateActive('tool.neonPen')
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
  const normalizedActiveCommunityThemeId =
    prefs.activeCommunityThemeId === undefined
      ? undefined
      : prefs.activeCommunityThemeId === null
        ? null
        : sanitizeCommunityThemeId(prefs.activeCommunityThemeId)
  const themeChanged = normalizedTheme !== prefs.theme
  const colorsChanged = normalizedCustomColors !== prefs.customThemeColors
  const activeCommunityThemeIdChanged =
    normalizedActiveCommunityThemeId !== prefs.activeCommunityThemeId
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
  const rawProfiles = prefs.workspaceProfiles
  const hasProfiles =
    typeof rawProfiles === 'object' &&
    rawProfiles !== null &&
    !Array.isArray(rawProfiles) &&
    prefs.workspaceProfilesVersion === WORKSPACE_PROFILES_VERSION

  let normalized2d: WorkspaceLayoutProfile
  if (hasProfiles && rawProfiles['2d']) {
    normalized2d = normalizeWorkspaceLayoutProfile(rawProfiles['2d'], '2d')
  } else {
    const base2d = createDefaultWorkspaceProfile('2d')
    normalized2d = {
      ...base2d,
      layerPanelPosition: normalizedPos,
      layerOnlyPanel: normalizedLayerOnly,
      expandedWidthTimeline: normalizedExpandedWidth,
      bottomDockOrder: normalizedBottomOrder ?? base2d.bottomDockOrder,
      bottomDockAlignment: normalizedBottomAlignment ?? base2d.bottomDockAlignment,
      bottomDockGap: normalizedBottomGap ?? base2d.bottomDockGap,
      timelineRowPlacement: normalizedTimelineRow ?? base2d.timelineRowPlacement,
      gestureDockWidth: normalizedGestureWidth ?? base2d.gestureDockWidth,
      paletteDockWidth: normalizedPaletteWidth ?? base2d.paletteDockWidth,
      timelineDockWidth: normalizedTimelineWidth ?? base2d.timelineDockWidth,
      gestureDockHeight:
        prefs.gestureDockHeight === null
          ? null
          : (normalizedGestureHeight ?? base2d.gestureDockHeight),
      paletteDockHeight:
        prefs.paletteDockHeight === null
          ? null
          : (normalizedPaletteHeight ?? base2d.paletteDockHeight),
      timelineDockHeight: normalizedTimelineHeight ?? base2d.timelineDockHeight,
      timelineDockHeightCustomized:
        typeof prefs.timelineDockHeightCustomized === 'boolean'
          ? prefs.timelineDockHeightCustomized
          : base2d.timelineDockHeightCustomized,
    }
  }

  const normalized3d =
    hasProfiles && rawProfiles['3d']
      ? normalizeWorkspaceLayoutProfile(rawProfiles['3d'], '3d')
      : createDefaultWorkspaceProfile('3d')

  const sameProfiles =
    hasProfiles &&
    rawProfiles['2d'] !== undefined &&
    workspaceLayoutProfilesEqual(rawProfiles['2d'], normalized2d) &&
    rawProfiles['3d'] !== undefined &&
    workspaceLayoutProfilesEqual(rawProfiles['3d'], normalized3d)

  const normalizedPixelSnap = typeof prefs.pixelSnap === 'boolean' ? prefs.pixelSnap : false
  const samePixelSnap = normalizedPixelSnap === (prefs.pixelSnap ?? false)
  const normalizedFreehandSnap = typeof prefs.freehandSnap === 'boolean' ? prefs.freehandSnap : false
  const sameFreehandSnap = normalizedFreehandSnap === (prefs.freehandSnap ?? false)

  const normalizedHoldSpace: HoldSpaceOverride =
    prefs.holdSpaceOverride === 'pan' ||
    prefs.holdSpaceOverride === 'eyedropper' ||
    prefs.holdSpaceOverride === 'zoom-drag' ||
    prefs.holdSpaceOverride === 'none'
      ? prefs.holdSpaceOverride
      : 'pan'
  const sameHoldSpace = normalizedHoldSpace === (prefs.holdSpaceOverride ?? 'pan')

  const normalizedHoldAlt: HoldAltOverride =
    prefs.holdAltOverride === 'eyedropper' ||
    prefs.holdAltOverride === 'erase' ||
    prefs.holdAltOverride === 'swap-color' ||
    prefs.holdAltOverride === 'none'
      ? prefs.holdAltOverride
      : 'eyedropper'
  const sameHoldAlt = normalizedHoldAlt === (prefs.holdAltOverride ?? 'eyedropper')

  const normalizedMouseMiddle: MouseMiddleAction =
    prefs.mouseMiddleAction === 'pan' ||
    prefs.mouseMiddleAction === 'eyedropper' ||
    prefs.mouseMiddleAction === 'reset-zoom' ||
    prefs.mouseMiddleAction === 'none'
      ? prefs.mouseMiddleAction
      : 'pan'
  const sameMouseMiddle = normalizedMouseMiddle === (prefs.mouseMiddleAction ?? 'pan')

  const normalizedMouseRight: MouseRightAction =
    prefs.mouseRightAction === 'context-menu' ||
    prefs.mouseRightAction === 'eyedropper' ||
    prefs.mouseRightAction === 'erase' ||
    prefs.mouseRightAction === 'swap-color'
      ? prefs.mouseRightAction
      : 'context-menu'
  const sameMouseRight = normalizedMouseRight === (prefs.mouseRightAction ?? 'context-menu')

  const normalizedMouseWheel: MouseWheelAction =
    prefs.mouseWheelAction === 'zoom' ||
    prefs.mouseWheelAction === 'brush-size' ||
    prefs.mouseWheelAction === 'frame-scrub' ||
    prefs.mouseWheelAction === 'layer-cycle'
      ? prefs.mouseWheelAction
      : 'zoom'
  const sameMouseWheel = normalizedMouseWheel === (prefs.mouseWheelAction ?? 'zoom')

  const normalizedBarrelPrimary: StylusBarrelPrimaryAction =
    prefs.stylusBarrelPrimaryAction === 'quick-menu' ||
    prefs.stylusBarrelPrimaryAction === 'eyedropper' ||
    prefs.stylusBarrelPrimaryAction === 'eraser' ||
    prefs.stylusBarrelPrimaryAction === 'pan' ||
    prefs.stylusBarrelPrimaryAction === 'undo' ||
    prefs.stylusBarrelPrimaryAction === 'none'
      ? prefs.stylusBarrelPrimaryAction
      : 'quick-menu'
  const sameBarrelPrimary =
    normalizedBarrelPrimary === (prefs.stylusBarrelPrimaryAction ?? 'quick-menu')

  const normalizedBarrelSecondary: StylusBarrelSecondaryAction =
    prefs.stylusBarrelSecondaryAction === 'double-tap-pref' ||
    prefs.stylusBarrelSecondaryAction === 'eyedropper' ||
    prefs.stylusBarrelSecondaryAction === 'eraser' ||
    prefs.stylusBarrelSecondaryAction === 'pan' ||
    prefs.stylusBarrelSecondaryAction === 'undo' ||
    prefs.stylusBarrelSecondaryAction === 'none'
      ? prefs.stylusBarrelSecondaryAction
      : 'double-tap-pref'
  const sameBarrelSecondary =
    normalizedBarrelSecondary === (prefs.stylusBarrelSecondaryAction ?? 'double-tap-pref')

  const normalizedShortcutProfile: ShortcutProfileId =
    prefs.shortcutProfile === 'pxlb-default' ||
    prefs.shortcutProfile === 'aseprite' ||
    prefs.shortcutProfile === 'photoshop' ||
    prefs.shortcutProfile === 'custom'
      ? prefs.shortcutProfile
      : detectShortcutProfile(normalizedShortcuts)
  const sameShortcutProfile =
    normalizedShortcutProfile === (prefs.shortcutProfile ?? 'pxlb-default')

  const normalizedSavedLayouts = normalizeSavedWorkspaceLayouts(prefs.savedWorkspaceLayouts)
  const sameSavedLayouts =
    prefs.savedWorkspaceLayouts === undefined
      ? normalizedSavedLayouts.length === 0
      : Array.isArray(prefs.savedWorkspaceLayouts) &&
        prefs.savedWorkspaceLayouts.length === normalizedSavedLayouts.length &&
        prefs.savedWorkspaceLayouts.every((item, idx) => item?.id === normalizedSavedLayouts[idx]?.id)

  const normalizedActiveLayoutId =
    typeof prefs.activeWorkspaceLayoutId === 'string' && prefs.activeWorkspaceLayoutId.trim().length > 0
      ? prefs.activeWorkspaceLayoutId
      : null
  const sameActiveLayoutId =
    normalizedActiveLayoutId === (prefs.activeWorkspaceLayoutId ?? null)

  const normalizedFloatingBounds = normalizeFloatingPanelBounds(prefs.floatingPanelBounds)
  const rawBoundsKeys =
    prefs.floatingPanelBounds && typeof prefs.floatingPanelBounds === 'object'
      ? Object.keys(prefs.floatingPanelBounds)
      : []
  const sameFloatingBounds =
    prefs.floatingPanelBounds === undefined
      ? Object.keys(normalizedFloatingBounds).length === 0
      : rawBoundsKeys.length === Object.keys(normalizedFloatingBounds).length

  if (
    sameProfiles &&
    normalizedPos === prefs.layerPanelPosition &&
    normalizedLayerOnly === prefs.layerOnlyPanel &&
    normalizedExpandedWidth === prefs.expandedWidthTimeline &&
    normalizedQuickShapeHoldLine === prefs.quickShapeHoldLine &&
    normalizedIndicesStartAtZero === prefs.indicesStartAtZero &&
    samePixelSnap &&
    sameFreehandSnap &&
    sameShortcuts &&
    sameShortcutProfile &&
    sameHoldSpace &&
    sameHoldAlt &&
    sameMouseMiddle &&
    sameMouseRight &&
    sameMouseWheel &&
    sameBarrelPrimary &&
    sameBarrelSecondary &&
    sameSavedLayouts &&
    sameActiveLayoutId &&
    sameFloatingBounds &&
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
    !activeCommunityThemeIdChanged &&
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
    ...(activeCommunityThemeIdChanged && normalizedActiveCommunityThemeId !== undefined
      ? { activeCommunityThemeId: normalizedActiveCommunityThemeId }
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
    pixelSnap: normalizedPixelSnap,
    freehandSnap: normalizedFreehandSnap,
    timelapseEnabled: normalizedTimelapseEnabled,
    storageLocation: normalizedStorageLocation,
    keyboardShortcuts: normalizedShortcuts,
    shortcutProfile: normalizedShortcutProfile,
    holdSpaceOverride: normalizedHoldSpace,
    holdAltOverride: normalizedHoldAlt,
    mouseMiddleAction: normalizedMouseMiddle,
    mouseRightAction: normalizedMouseRight,
    mouseWheelAction: normalizedMouseWheel,
    stylusBarrelPrimaryAction: normalizedBarrelPrimary,
    stylusBarrelSecondaryAction: normalizedBarrelSecondary,
    savedWorkspaceLayouts: normalizedSavedLayouts,
    activeWorkspaceLayoutId: normalizedActiveLayoutId,
    floatingPanelBounds: normalizedFloatingBounds,
    joystickSlots: normalizedJoystickSlots,
    joystickResetAfter: normalizedJoystickResetAfter,
    joystickPosition: normalizedJoystickPosition,
    backupEnabled: normalizedBackupEnabled,
    backupIntervalMinutes: normalizedBackupInterval,
    backupMaxCount: normalizedBackupCount,
    backupDestination: normalizedBackupDestination,
    workspaceProfilesVersion: WORKSPACE_PROFILES_VERSION,
    workspaceProfiles: {
      '2d': normalized2d,
      '3d': normalized3d,
    },
  }
}

export function resolveWorkspaceProfile(
  prefs: WorkspacePreferences,
  profileId: WorkspaceProfileId,
): WorkspaceLayoutProfile {
  const existing = prefs.workspaceProfiles?.[profileId]
  if (existing) {
    return normalizeWorkspaceLayoutProfile(existing, profileId)
  }
  return createDefaultWorkspaceProfile(profileId)
}

export function updateWorkspaceProfileInPrefs(
  prefs: WorkspacePreferences,
  profileId: WorkspaceProfileId,
  updater: (profile: WorkspaceLayoutProfile) => WorkspaceLayoutProfile,
): WorkspacePreferences {
  const currentProfile = resolveWorkspaceProfile(prefs, profileId)
  const nextProfile = normalizeWorkspaceLayoutProfile(updater(currentProfile), profileId)
  if (
    workspaceLayoutProfilesEqual(currentProfile, nextProfile) &&
    prefs.workspaceProfiles?.[profileId] &&
    prefs.workspaceProfilesVersion === WORKSPACE_PROFILES_VERSION
  ) {
    return prefs
  }
  const profiles = {
    ...prefs.workspaceProfiles,
    [profileId]: nextProfile,
    ...(prefs.workspaceProfiles?.['2d'] === undefined && profileId !== '2d'
      ? { '2d': resolveWorkspaceProfile(prefs, '2d') }
      : {}),
    ...(prefs.workspaceProfiles?.['3d'] === undefined && profileId !== '3d'
      ? { '3d': resolveWorkspaceProfile(prefs, '3d') }
      : {}),
  }
  const is2d = profileId === '2d'
  return {
    ...prefs,
    workspaceProfilesVersion: WORKSPACE_PROFILES_VERSION,
    workspaceProfiles: profiles,
    ...(is2d
      ? {
          layerPanelPosition: nextProfile.layerPanelPosition,
          layerOnlyPanel: nextProfile.layerOnlyPanel,
          expandedWidthTimeline: nextProfile.expandedWidthTimeline,
          bottomDockOrder: nextProfile.bottomDockOrder,
          bottomDockAlignment: nextProfile.bottomDockAlignment,
          bottomDockGap: nextProfile.bottomDockGap,
          timelineRowPlacement: nextProfile.timelineRowPlacement,
          gestureDockWidth: nextProfile.gestureDockWidth,
          paletteDockWidth: nextProfile.paletteDockWidth,
          timelineDockWidth: nextProfile.timelineDockWidth,
          gestureDockHeight: nextProfile.gestureDockHeight,
          paletteDockHeight: nextProfile.paletteDockHeight,
          timelineDockHeight: nextProfile.timelineDockHeight,
          timelineDockHeightCustomized: nextProfile.timelineDockHeightCustomized,
        }
      : {}),
  }
}

export function patchWorkspaceProfileInPrefs(
  prefs: WorkspacePreferences,
  profileId: WorkspaceProfileId,
  patch: Partial<WorkspaceLayoutProfile> & Partial<WorkspacePreferences>,
): WorkspacePreferences {
  const profileKeys: (keyof WorkspaceLayoutProfile)[] = [
    'visiblePanels',
    'collapsedPanels',
    'previewOpen',
    'contextOpen',
    'layerPanelPosition',
    'layerOnlyPanel',
    'expandedWidthTimeline',
    'sideDockWidth',
    'bottomDockOrder',
    'bottomDockAlignment',
    'bottomDockGap',
    'timelineRowPlacement',
    'gestureDockWidth',
    'paletteDockWidth',
    'timelineDockWidth',
    'gestureDockHeight',
    'paletteDockHeight',
    'timelineDockHeight',
    'timelineDockHeightCustomized',
    'propertiesDockSide',
    'propertiesDockWidth',
  ]
  const profilePatch: Partial<WorkspaceLayoutProfile> = {}
  const generalPatch: Partial<WorkspacePreferences> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (profileKeys.includes(k as keyof WorkspaceLayoutProfile)) {
      ;(profilePatch as Record<string, unknown>)[k] = v
    } else {
      ;(generalPatch as Record<string, unknown>)[k] = v
    }
  }
  const updatedPrefs = Object.keys(generalPatch).length > 0 ? { ...prefs, ...generalPatch } : prefs
  if (Object.keys(profilePatch).length === 0) {
    return updatedPrefs
  }
  return updateWorkspaceProfileInPrefs(updatedPrefs, profileId, (current) => ({
    ...current,
    ...profilePatch,
  }))
}

export function resetWorkspaceProfileInPrefs(
  prefs: WorkspacePreferences,
  profileId: WorkspaceProfileId,
): WorkspacePreferences {
  const defaultProfile = createDefaultWorkspaceProfile(profileId)
  const profiles = {
    ...prefs.workspaceProfiles,
    [profileId]: defaultProfile,
    ...(prefs.workspaceProfiles?.['2d'] === undefined && profileId !== '2d'
      ? { '2d': resolveWorkspaceProfile(prefs, '2d') }
      : {}),
    ...(prefs.workspaceProfiles?.['3d'] === undefined && profileId !== '3d'
      ? { '3d': resolveWorkspaceProfile(prefs, '3d') }
      : {}),
  }
  const is2d = profileId === '2d'
  return {
    ...prefs,
    workspaceProfilesVersion: WORKSPACE_PROFILES_VERSION,
    workspaceProfiles: profiles,
    ...(is2d
      ? {
          layerPanelPosition: defaultProfile.layerPanelPosition,
          layerOnlyPanel: defaultProfile.layerOnlyPanel,
          expandedWidthTimeline: defaultProfile.expandedWidthTimeline,
          bottomDockOrder: defaultProfile.bottomDockOrder,
          bottomDockAlignment: defaultProfile.bottomDockAlignment,
          bottomDockGap: defaultProfile.bottomDockGap,
          timelineRowPlacement: defaultProfile.timelineRowPlacement,
          gestureDockWidth: defaultProfile.gestureDockWidth,
          paletteDockWidth: defaultProfile.paletteDockWidth,
          timelineDockWidth: defaultProfile.timelineDockWidth,
          gestureDockHeight: defaultProfile.gestureDockHeight,
          paletteDockHeight: defaultProfile.paletteDockHeight,
          timelineDockHeight: defaultProfile.timelineDockHeight,
          timelineDockHeightCustomized: defaultProfile.timelineDockHeightCustomized,
        }
      : {}),
  }
}

export function projectProfilePrefsSlice(
  prefs: WorkspacePreferences,
  profileId: WorkspaceProfileId,
): WorkspacePreferences {
  const profile = resolveWorkspaceProfile(prefs, profileId)
  return {
    ...prefs,
    layerPanelPosition: profile.layerPanelPosition,
    layerOnlyPanel: profile.layerOnlyPanel,
    expandedWidthTimeline: profile.expandedWidthTimeline,
    bottomDockOrder: profile.bottomDockOrder,
    bottomDockAlignment: profile.bottomDockAlignment,
    bottomDockGap: profile.bottomDockGap,
    timelineRowPlacement: profile.timelineRowPlacement,
    gestureDockWidth: profile.gestureDockWidth,
    paletteDockWidth: profile.paletteDockWidth,
    timelineDockWidth: profile.timelineDockWidth,
    gestureDockHeight: profile.gestureDockHeight,
    paletteDockHeight: profile.paletteDockHeight,
    timelineDockHeight: profile.timelineDockHeight,
    timelineDockHeightCustomized: profile.timelineDockHeightCustomized,
    propertiesDockSide: profile.propertiesDockSide,
    propertiesDockWidth: profile.propertiesDockWidth,
  }
}

/**
 * Explicit Configuration Boundaries (Phase 2 IA Separation):
 * 1. ApplicationPreferences: Studio-wide look, localization, input, shortcuts, and storage/backup settings.
 * 2. WorkspaceEnvironmentPreferences: Studio editing layout, panel arrangements, view aids, and dock profiles.
 * Both remain decoupled from ProjectDocument (.pxlb) artwork data.
 */
export type ApplicationPreferences = Pick<
  WorkspacePreferences,
  | 'theme'
  | 'customThemeColors'
  | 'activeCommunityThemeId'
  | 'iconPack'
  | 'uiFontMode'
  | 'uiLanguage'
  | 'leftHanded'
  | 'autoSave'
  | 'timelapseEnabled'
  | 'storageLocation'
  | 'backupEnabled'
  | 'backupIntervalMinutes'
  | 'backupMaxCount'
  | 'backupDestination'
  | 'showToasts'
  | 'indicesStartAtZero'
  | 'keyboardShortcuts'
  | 'shortcutProfile'
  | 'holdSpaceOverride'
  | 'holdAltOverride'
  | 'mouseMiddleAction'
  | 'mouseRightAction'
  | 'mouseWheelAction'
  | 'stylusBarrelPrimaryAction'
  | 'stylusBarrelSecondaryAction'
  | 'pressureSizeEnabled'
  | 'pressureOpacityEnabled'
  | 'pressureDitherEnabled'
  | 'pressureCurve'
  | 'pressureCurveGamma'
  | 'quickPinchFit'
  | 'canvasRotationEnabled'
  | 'threeFingerSlide'
  | 'swipeNavigateFrames'
  | 'longPressEyedropper'
  | 'pencilSqueezeMode'
  | 'pencilDoubleTapAction'
  | 'returnAfterEyedropper'
  | 'sliderQuickTool'
  | 'quickShapeHoldLine'
  | 'pasteAtOriginalCoord'
  | 'joystickSlots'
  | 'joystickResetAfter'
  | 'joystickPosition'
>

export type WorkspaceEnvironmentPreferences = Pick<
  WorkspacePreferences,
  | 'layerPanelPosition'
  | 'layerOnlyPanel'
  | 'expandedWidthTimeline'
  | 'layerFlashEnabled'
  | 'showOpacity'
  | 'showHistoryButtons'
  | 'showPixelGrid'
  | 'pixelSnap'
  | 'freehandSnap'
  | 'gridThreshold'
  | 'tiledMode'
  | 'pixelPerfect'
  | 'onionSkin'
  | 'sizeBookmarks'
  | 'opacityBookmarks'
  | 'bottomDockOrder'
  | 'bottomDockAlignment'
  | 'bottomDockGap'
  | 'timelineRowPlacement'
  | 'gestureDockWidth'
  | 'paletteDockWidth'
  | 'timelineDockWidth'
  | 'gestureDockHeight'
  | 'paletteDockHeight'
  | 'timelineDockHeight'
  | 'timelineDockHeightCustomized'
  | 'propertiesDockSide'
  | 'propertiesDockWidth'
  | 'savedWorkspaceLayouts'
  | 'activeWorkspaceLayoutId'
  | 'floatingPanelBounds'
  | 'workspaceProfilesVersion'
  | 'workspaceProfiles'
>

export function extractApplicationPreferences(prefs: WorkspacePreferences): ApplicationPreferences {
  return {
    theme: prefs.theme,
    ...(prefs.customThemeColors !== undefined ? { customThemeColors: prefs.customThemeColors } : {}),
    ...(prefs.activeCommunityThemeId !== undefined
      ? { activeCommunityThemeId: prefs.activeCommunityThemeId }
      : {}),
    ...(prefs.iconPack !== undefined ? { iconPack: prefs.iconPack } : {}),
    ...(prefs.uiFontMode !== undefined ? { uiFontMode: prefs.uiFontMode } : {}),
    ...(prefs.uiLanguage !== undefined ? { uiLanguage: prefs.uiLanguage } : {}),
    leftHanded: prefs.leftHanded,
    autoSave: prefs.autoSave,
    ...(prefs.timelapseEnabled !== undefined ? { timelapseEnabled: prefs.timelapseEnabled } : {}),
    ...(prefs.storageLocation !== undefined ? { storageLocation: prefs.storageLocation } : {}),
    ...(prefs.backupEnabled !== undefined ? { backupEnabled: prefs.backupEnabled } : {}),
    ...(prefs.backupIntervalMinutes !== undefined
      ? { backupIntervalMinutes: prefs.backupIntervalMinutes }
      : {}),
    ...(prefs.backupMaxCount !== undefined ? { backupMaxCount: prefs.backupMaxCount } : {}),
    ...(prefs.backupDestination !== undefined ? { backupDestination: prefs.backupDestination } : {}),
    showToasts: prefs.showToasts,
    ...(prefs.indicesStartAtZero !== undefined
      ? { indicesStartAtZero: prefs.indicesStartAtZero }
      : {}),
    ...(prefs.keyboardShortcuts !== undefined ? { keyboardShortcuts: prefs.keyboardShortcuts } : {}),
    ...(prefs.shortcutProfile !== undefined ? { shortcutProfile: prefs.shortcutProfile } : {}),
    ...(prefs.holdSpaceOverride !== undefined ? { holdSpaceOverride: prefs.holdSpaceOverride } : {}),
    ...(prefs.holdAltOverride !== undefined ? { holdAltOverride: prefs.holdAltOverride } : {}),
    ...(prefs.mouseMiddleAction !== undefined ? { mouseMiddleAction: prefs.mouseMiddleAction } : {}),
    ...(prefs.mouseRightAction !== undefined ? { mouseRightAction: prefs.mouseRightAction } : {}),
    ...(prefs.mouseWheelAction !== undefined ? { mouseWheelAction: prefs.mouseWheelAction } : {}),
    ...(prefs.stylusBarrelPrimaryAction !== undefined
      ? { stylusBarrelPrimaryAction: prefs.stylusBarrelPrimaryAction }
      : {}),
    ...(prefs.stylusBarrelSecondaryAction !== undefined
      ? { stylusBarrelSecondaryAction: prefs.stylusBarrelSecondaryAction }
      : {}),
    ...(prefs.pressureSizeEnabled !== undefined
      ? { pressureSizeEnabled: prefs.pressureSizeEnabled }
      : {}),
    ...(prefs.pressureOpacityEnabled !== undefined
      ? { pressureOpacityEnabled: prefs.pressureOpacityEnabled }
      : {}),
    ...(prefs.pressureDitherEnabled !== undefined
      ? { pressureDitherEnabled: prefs.pressureDitherEnabled }
      : {}),
    ...(prefs.pressureCurve !== undefined ? { pressureCurve: prefs.pressureCurve } : {}),
    ...(prefs.pressureCurveGamma !== undefined
      ? { pressureCurveGamma: prefs.pressureCurveGamma }
      : {}),
    quickPinchFit: prefs.quickPinchFit,
    canvasRotationEnabled: prefs.canvasRotationEnabled,
    threeFingerSlide: prefs.threeFingerSlide,
    swipeNavigateFrames: prefs.swipeNavigateFrames,
    longPressEyedropper: prefs.longPressEyedropper,
    pencilSqueezeMode: prefs.pencilSqueezeMode,
    pencilDoubleTapAction: prefs.pencilDoubleTapAction,
    returnAfterEyedropper: prefs.returnAfterEyedropper,
    sliderQuickTool: prefs.sliderQuickTool,
    ...(prefs.quickShapeHoldLine !== undefined
      ? { quickShapeHoldLine: prefs.quickShapeHoldLine }
      : {}),
    ...(prefs.pasteAtOriginalCoord !== undefined
      ? { pasteAtOriginalCoord: prefs.pasteAtOriginalCoord }
      : {}),
    ...(prefs.joystickSlots !== undefined ? { joystickSlots: prefs.joystickSlots } : {}),
    ...(prefs.joystickResetAfter !== undefined
      ? { joystickResetAfter: prefs.joystickResetAfter }
      : {}),
    ...(prefs.joystickPosition !== undefined ? { joystickPosition: prefs.joystickPosition } : {}),
  }
}

export function extractWorkspacePreferences(
  prefs: WorkspacePreferences,
): WorkspaceEnvironmentPreferences {
  return {
    layerPanelPosition: prefs.layerPanelPosition,
    layerOnlyPanel: prefs.layerOnlyPanel,
    expandedWidthTimeline: prefs.expandedWidthTimeline,
    ...(prefs.layerFlashEnabled !== undefined ? { layerFlashEnabled: prefs.layerFlashEnabled } : {}),
    showOpacity: prefs.showOpacity,
    showHistoryButtons: prefs.showHistoryButtons,
    showPixelGrid: prefs.showPixelGrid,
    ...(prefs.pixelSnap !== undefined ? { pixelSnap: prefs.pixelSnap } : {}),
    ...(prefs.freehandSnap !== undefined ? { freehandSnap: prefs.freehandSnap } : {}),
    gridThreshold: prefs.gridThreshold,
    tiledMode: prefs.tiledMode,
    pixelPerfect: prefs.pixelPerfect,
    onionSkin: prefs.onionSkin,
    sizeBookmarks: prefs.sizeBookmarks,
    opacityBookmarks: prefs.opacityBookmarks,
    ...(prefs.bottomDockOrder !== undefined ? { bottomDockOrder: prefs.bottomDockOrder } : {}),
    ...(prefs.bottomDockAlignment !== undefined
      ? { bottomDockAlignment: prefs.bottomDockAlignment }
      : {}),
    ...(prefs.bottomDockGap !== undefined ? { bottomDockGap: prefs.bottomDockGap } : {}),
    ...(prefs.timelineRowPlacement !== undefined
      ? { timelineRowPlacement: prefs.timelineRowPlacement }
      : {}),
    ...(prefs.gestureDockWidth !== undefined ? { gestureDockWidth: prefs.gestureDockWidth } : {}),
    ...(prefs.paletteDockWidth !== undefined ? { paletteDockWidth: prefs.paletteDockWidth } : {}),
    ...(prefs.timelineDockWidth !== undefined ? { timelineDockWidth: prefs.timelineDockWidth } : {}),
    ...(prefs.gestureDockHeight !== undefined ? { gestureDockHeight: prefs.gestureDockHeight } : {}),
    ...(prefs.paletteDockHeight !== undefined ? { paletteDockHeight: prefs.paletteDockHeight } : {}),
    ...(prefs.timelineDockHeight !== undefined
      ? { timelineDockHeight: prefs.timelineDockHeight }
      : {}),
    ...(prefs.timelineDockHeightCustomized !== undefined
      ? { timelineDockHeightCustomized: prefs.timelineDockHeightCustomized }
      : {}),
    ...(prefs.propertiesDockSide !== undefined
      ? { propertiesDockSide: prefs.propertiesDockSide }
      : {}),
    ...(prefs.propertiesDockWidth !== undefined
      ? { propertiesDockWidth: clampPropertiesDockWidth(prefs.propertiesDockWidth) }
      : {}),
    ...(prefs.savedWorkspaceLayouts !== undefined
      ? { savedWorkspaceLayouts: prefs.savedWorkspaceLayouts }
      : {}),
    ...(prefs.activeWorkspaceLayoutId !== undefined
      ? { activeWorkspaceLayoutId: prefs.activeWorkspaceLayoutId }
      : {}),
    ...(prefs.floatingPanelBounds !== undefined
      ? { floatingPanelBounds: prefs.floatingPanelBounds }
      : {}),
    ...(prefs.workspaceProfilesVersion !== undefined
      ? { workspaceProfilesVersion: prefs.workspaceProfilesVersion }
      : {}),
    ...(prefs.workspaceProfiles !== undefined ? { workspaceProfiles: prefs.workspaceProfiles } : {}),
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
  pixelSnap: false,
  freehandSnap: false,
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
  shortcutProfile: 'pxlb-default',
  holdSpaceOverride: 'pan',
  holdAltOverride: 'eyedropper',
  mouseMiddleAction: 'pan',
  mouseRightAction: 'context-menu',
  mouseWheelAction: 'zoom',
  stylusBarrelPrimaryAction: 'quick-menu',
  stylusBarrelSecondaryAction: 'double-tap-pref',
  joystickSlots: DEFAULT_JOYSTICK_SLOTS,
  joystickResetAfter: DEFAULT_JOYSTICK_RESET_AFTER,
  joystickPosition: DEFAULT_JOYSTICK_POSITION,
  pencilSqueezeMode: 'tool-customization',
  pencilDoubleTapAction: 'eraser',
  pressureSizeEnabled: true,
  pressureOpacityEnabled: true,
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
  savedWorkspaceLayouts: [],
  activeWorkspaceLayoutId: null,
  floatingPanelBounds: {},
  workspaceProfilesVersion: WORKSPACE_PROFILES_VERSION,
  workspaceProfiles: {
    '2d': createDefaultWorkspaceProfile('2d'),
    '3d': createDefaultWorkspaceProfile('3d'),
  },
}
