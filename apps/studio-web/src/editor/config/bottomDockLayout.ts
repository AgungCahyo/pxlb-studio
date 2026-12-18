export type BottomDockPanelId = 'gesture' | 'palette' | 'timeline'

export type WorkspacePanelId = BottomDockPanelId | 'reference' | 'properties'

export type PropertiesDockSide = 'right' | 'left' | 'floating'

export type WorkspaceProfileId = '2d' | '3d'

export type WorkspaceViewMode = '2d' | 'tileset' | 'tilemap' | '3d'

export const WORKSPACE_PROFILES_VERSION = 2

export const WORKSPACE_PANEL_IDS: readonly WorkspacePanelId[] = [
  'gesture',
  'palette',
  'timeline',
  'reference',
  'properties',
]

export interface WorkspacePanelVisibility {
  readonly gesture: boolean
  readonly palette: boolean
  readonly timeline: boolean
  readonly reference: boolean
  readonly properties: boolean
}

export interface WorkspacePanelCollapsed {
  readonly gesture: boolean
  readonly palette: boolean
  readonly timeline: boolean
  readonly properties: boolean
}

export type BottomDockAlignment = 'between-rails' | 'full-width' | 'centered'

export type BottomDockRowPlacement = 'bottom-row' | 'top-row'

export type BottomDockGap = 4 | 6 | 10

export type BottomDockPresetId =
  | 'default'
  | 'timeline-first'
  | 'wide-timeline'
  | 'compact'
  | 'centered'
  | 'custom'

export interface BottomDockLayoutPrefsSlice {
  readonly bottomDockOrder?: readonly BottomDockPanelId[]
  readonly bottomDockAlignment?: BottomDockAlignment
  readonly bottomDockGap?: BottomDockGap
  readonly timelineRowPlacement?: BottomDockRowPlacement
  readonly expandedWidthTimeline?: boolean
  readonly gestureDockWidth?: number
  readonly paletteDockWidth?: number
  readonly timelineDockWidth?: number
  readonly gestureDockHeight?: number | null
  readonly paletteDockHeight?: number | null
  readonly timelineDockHeight?: number
  readonly timelineDockHeightCustomized?: boolean
}

export interface WorkspaceLayoutProfile {
  readonly visiblePanels: WorkspacePanelVisibility
  readonly collapsedPanels: WorkspacePanelCollapsed
  readonly previewOpen: boolean | null
  readonly contextOpen: boolean
  readonly layerPanelPosition: 'bottom' | 'left' | 'right'
  readonly layerOnlyPanel: boolean
  readonly expandedWidthTimeline: boolean
  readonly sideDockWidth: number
  readonly bottomDockOrder: readonly BottomDockPanelId[]
  readonly bottomDockAlignment: BottomDockAlignment
  readonly bottomDockGap: BottomDockGap
  readonly timelineRowPlacement: BottomDockRowPlacement
  readonly gestureDockWidth: number
  readonly paletteDockWidth: number
  readonly timelineDockWidth: number
  readonly gestureDockHeight: number | null
  readonly paletteDockHeight: number | null
  readonly timelineDockHeight: number
  readonly timelineDockHeightCustomized: boolean
  readonly propertiesDockSide: PropertiesDockSide
  readonly propertiesDockWidth: number
}

export const ALL_BOTTOM_DOCK_PANELS: readonly BottomDockPanelId[] = [
  'gesture',
  'palette',
  'timeline',
]

export const DEFAULT_BOTTOM_DOCK_ORDER: readonly BottomDockPanelId[] = [
  'gesture',
  'palette',
  'timeline',
]

export const DEFAULT_BOTTOM_DOCK_ALIGNMENT: BottomDockAlignment = 'between-rails'
export const DEFAULT_BOTTOM_DOCK_GAP: BottomDockGap = 6
export const DEFAULT_TIMELINE_ROW_PLACEMENT: BottomDockRowPlacement = 'bottom-row'

export const GESTURE_WIDTH_MIN = 110
export const GESTURE_WIDTH_MAX = 280
export const DEFAULT_GESTURE_WIDTH = 148

export const PALETTE_WIDTH_MIN = 148
export const PALETTE_WIDTH_MAX = 420
export const DEFAULT_PALETTE_WIDTH = 248

export const TIMELINE_WIDTH_MIN = 260
export const TIMELINE_WIDTH_MAX = 760
export const DEFAULT_TIMELINE_WIDTH = 460

export const SIDE_DOCK_WIDTH_MIN = 200
export const SIDE_DOCK_WIDTH_MAX = 480
export const DEFAULT_SIDE_DOCK_WIDTH = 296

export const SIDE_DOCK_HEIGHT_MIN = 96
export const SIDE_DOCK_HEIGHT_MAX = 360
export const DEFAULT_SIDE_DOCK_HEIGHT = 140

export const TIMELINE_HEIGHT_MIN = 130
export const TIMELINE_HEIGHT_MAX = 440
export const DEFAULT_TIMELINE_HEIGHT = 140

export const PROPERTIES_DOCK_WIDTH_MIN = 220
export const PROPERTIES_DOCK_WIDTH_MAX = 420
export const DEFAULT_PROPERTIES_DOCK_WIDTH = 268

export function clampPropertiesDockWidth(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_PROPERTIES_DOCK_WIDTH
  return Math.max(PROPERTIES_DOCK_WIDTH_MIN, Math.min(PROPERTIES_DOCK_WIDTH_MAX, safe))
}

export function clampBottomDockWidth(panelId: BottomDockPanelId, value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_GESTURE_WIDTH
  if (panelId === 'gesture') {
    return Math.max(GESTURE_WIDTH_MIN, Math.min(GESTURE_WIDTH_MAX, safe))
  }
  if (panelId === 'palette') {
    return Math.max(PALETTE_WIDTH_MIN, Math.min(PALETTE_WIDTH_MAX, safe))
  }
  return Math.max(TIMELINE_WIDTH_MIN, Math.min(TIMELINE_WIDTH_MAX, safe))
}

export function clampSideDockWidth(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_SIDE_DOCK_WIDTH
  return Math.max(SIDE_DOCK_WIDTH_MIN, Math.min(SIDE_DOCK_WIDTH_MAX, safe))
}

export function clampSideDockHeight(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_SIDE_DOCK_HEIGHT
  return Math.max(SIDE_DOCK_HEIGHT_MIN, Math.min(SIDE_DOCK_HEIGHT_MAX, safe))
}

export function clampTimelineDockHeight(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_TIMELINE_HEIGHT
  return Math.max(TIMELINE_HEIGHT_MIN, Math.min(TIMELINE_HEIGHT_MAX, safe))
}

export function resolveWorkspaceProfileId(activeView: WorkspaceViewMode): WorkspaceProfileId {
  return activeView === '3d' ? '3d' : '2d'
}

export function createDefaultWorkspaceProfile(
  profileId: WorkspaceProfileId,
): WorkspaceLayoutProfile {
  const is3d = profileId === '3d'
  return {
    visiblePanels: {
      gesture: !is3d,
      palette: !is3d,
      timeline: !is3d,
      reference: false,
      properties: !is3d,
    },
    collapsedPanels: {
      gesture: false,
      palette: false,
      timeline: false,
      properties: false,
    },
    previewOpen: is3d ? false : null,
    contextOpen: true,
    layerPanelPosition: 'bottom',
    layerOnlyPanel: false,
    expandedWidthTimeline: false,
    sideDockWidth: DEFAULT_SIDE_DOCK_WIDTH,
    bottomDockOrder: [...DEFAULT_BOTTOM_DOCK_ORDER],
    bottomDockAlignment: DEFAULT_BOTTOM_DOCK_ALIGNMENT,
    bottomDockGap: DEFAULT_BOTTOM_DOCK_GAP,
    timelineRowPlacement: DEFAULT_TIMELINE_ROW_PLACEMENT,
    gestureDockWidth: DEFAULT_GESTURE_WIDTH,
    paletteDockWidth: DEFAULT_PALETTE_WIDTH,
    timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
    gestureDockHeight: null,
    paletteDockHeight: null,
    timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
    timelineDockHeightCustomized: false,
    propertiesDockSide: 'right',
    propertiesDockWidth: DEFAULT_PROPERTIES_DOCK_WIDTH,
  }
}

export function normalizeWorkspaceLayoutProfile(
  value: unknown,
  profileId: WorkspaceProfileId,
): WorkspaceLayoutProfile {
  const defaults = createDefaultWorkspaceProfile(profileId)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return defaults
  }
  const raw = value as Record<string, unknown>
  const rawVis =
    typeof raw.visiblePanels === 'object' && raw.visiblePanels !== null && !Array.isArray(raw.visiblePanels)
      ? (raw.visiblePanels as Record<string, unknown>)
      : {}
  const rawCol =
    typeof raw.collapsedPanels === 'object' && raw.collapsedPanels !== null && !Array.isArray(raw.collapsedPanels)
      ? (raw.collapsedPanels as Record<string, unknown>)
      : {}

  const layerPanelPosition =
    raw.layerPanelPosition === 'left' ||
    raw.layerPanelPosition === 'right' ||
    raw.layerPanelPosition === 'bottom'
      ? raw.layerPanelPosition
      : defaults.layerPanelPosition

  const gestureDockHeight =
    raw.gestureDockHeight === null
      ? null
      : typeof raw.gestureDockHeight === 'number'
        ? clampSideDockHeight(raw.gestureDockHeight)
        : defaults.gestureDockHeight

  const paletteDockHeight =
    raw.paletteDockHeight === null
      ? null
      : typeof raw.paletteDockHeight === 'number'
        ? clampSideDockHeight(raw.paletteDockHeight)
        : defaults.paletteDockHeight

  const previewOpen =
    raw.previewOpen === null || typeof raw.previewOpen === 'boolean'
      ? raw.previewOpen
      : defaults.previewOpen

  return {
    visiblePanels: {
      gesture:
        typeof rawVis.gesture === 'boolean' ? rawVis.gesture : defaults.visiblePanels.gesture,
      palette:
        typeof rawVis.palette === 'boolean' ? rawVis.palette : defaults.visiblePanels.palette,
      timeline:
        typeof rawVis.timeline === 'boolean' ? rawVis.timeline : defaults.visiblePanels.timeline,
      reference:
        typeof rawVis.reference === 'boolean' ? rawVis.reference : defaults.visiblePanels.reference,
      properties:
        typeof rawVis.properties === 'boolean' ? rawVis.properties : defaults.visiblePanels.properties,
    },
    collapsedPanels: {
      gesture:
        typeof rawCol.gesture === 'boolean' ? rawCol.gesture : defaults.collapsedPanels.gesture,
      palette:
        typeof rawCol.palette === 'boolean' ? rawCol.palette : defaults.collapsedPanels.palette,
      timeline:
        typeof rawCol.timeline === 'boolean' ? rawCol.timeline : defaults.collapsedPanels.timeline,
      properties:
        typeof rawCol.properties === 'boolean' ? rawCol.properties : defaults.collapsedPanels.properties,
    },
    previewOpen,
    contextOpen: typeof raw.contextOpen === 'boolean' ? raw.contextOpen : defaults.contextOpen,
    layerPanelPosition,
    layerOnlyPanel:
      typeof raw.layerOnlyPanel === 'boolean' ? raw.layerOnlyPanel : defaults.layerOnlyPanel,
    expandedWidthTimeline:
      typeof raw.expandedWidthTimeline === 'boolean'
        ? raw.expandedWidthTimeline
        : defaults.expandedWidthTimeline,
    sideDockWidth:
      typeof raw.sideDockWidth === 'number'
        ? clampSideDockWidth(raw.sideDockWidth)
        : defaults.sideDockWidth,
    bottomDockOrder: normalizeBottomDockOrder(raw.bottomDockOrder),
    bottomDockAlignment: normalizeBottomDockAlignment(raw.bottomDockAlignment),
    bottomDockGap: normalizeBottomDockGap(raw.bottomDockGap),
    timelineRowPlacement: normalizeTimelineRowPlacement(raw.timelineRowPlacement),
    gestureDockWidth:
      typeof raw.gestureDockWidth === 'number'
        ? clampBottomDockWidth('gesture', raw.gestureDockWidth)
        : defaults.gestureDockWidth,
    paletteDockWidth:
      typeof raw.paletteDockWidth === 'number'
        ? clampBottomDockWidth('palette', raw.paletteDockWidth)
        : defaults.paletteDockWidth,
    timelineDockWidth:
      typeof raw.timelineDockWidth === 'number'
        ? clampBottomDockWidth('timeline', raw.timelineDockWidth)
        : defaults.timelineDockWidth,
    gestureDockHeight,
    paletteDockHeight,
    timelineDockHeight:
      typeof raw.timelineDockHeight === 'number'
        ? clampTimelineDockHeight(raw.timelineDockHeight)
        : defaults.timelineDockHeight,
    timelineDockHeightCustomized:
      typeof raw.timelineDockHeightCustomized === 'boolean'
        ? raw.timelineDockHeightCustomized
        : defaults.timelineDockHeightCustomized,
    propertiesDockSide:
      raw.propertiesDockSide === 'left' ||
      raw.propertiesDockSide === 'right' ||
      raw.propertiesDockSide === 'floating'
        ? raw.propertiesDockSide
        : defaults.propertiesDockSide,
    propertiesDockWidth:
      typeof raw.propertiesDockWidth === 'number'
        ? clampPropertiesDockWidth(raw.propertiesDockWidth)
        : defaults.propertiesDockWidth,
  }
}

export function workspaceLayoutProfilesEqual(
  a: WorkspaceLayoutProfile | undefined,
  b: WorkspaceLayoutProfile,
): boolean {
  if (!a) return false
  return (
    a.visiblePanels.gesture === b.visiblePanels.gesture &&
    a.visiblePanels.palette === b.visiblePanels.palette &&
    a.visiblePanels.timeline === b.visiblePanels.timeline &&
    a.visiblePanels.reference === b.visiblePanels.reference &&
    a.visiblePanels.properties === b.visiblePanels.properties &&
    a.collapsedPanels.gesture === b.collapsedPanels.gesture &&
    a.collapsedPanels.palette === b.collapsedPanels.palette &&
    a.collapsedPanels.timeline === b.collapsedPanels.timeline &&
    a.collapsedPanels.properties === b.collapsedPanels.properties &&
    a.previewOpen === b.previewOpen &&
    a.contextOpen === b.contextOpen &&
    a.layerPanelPosition === b.layerPanelPosition &&
    a.layerOnlyPanel === b.layerOnlyPanel &&
    a.expandedWidthTimeline === b.expandedWidthTimeline &&
    a.sideDockWidth === b.sideDockWidth &&
    bottomDockOrdersEqual(a.bottomDockOrder, b.bottomDockOrder) &&
    a.bottomDockAlignment === b.bottomDockAlignment &&
    a.bottomDockGap === b.bottomDockGap &&
    a.timelineRowPlacement === b.timelineRowPlacement &&
    a.gestureDockWidth === b.gestureDockWidth &&
    a.paletteDockWidth === b.paletteDockWidth &&
    a.timelineDockWidth === b.timelineDockWidth &&
    a.gestureDockHeight === b.gestureDockHeight &&
    a.paletteDockHeight === b.paletteDockHeight &&
    a.timelineDockHeight === b.timelineDockHeight &&
    a.timelineDockHeightCustomized === b.timelineDockHeightCustomized &&
    a.propertiesDockSide === b.propertiesDockSide &&
    a.propertiesDockWidth === b.propertiesDockWidth
  )
}

export function normalizeBottomDockOrder(value: unknown): BottomDockPanelId[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_BOTTOM_DOCK_ORDER]
  }
  const seen = new Set<BottomDockPanelId>()
  const next: BottomDockPanelId[] = []
  for (const item of value) {
    if (
      (item === 'gesture' || item === 'palette' || item === 'timeline') &&
      !seen.has(item)
    ) {
      seen.add(item)
      next.push(item)
    }
  }
  for (const fallback of DEFAULT_BOTTOM_DOCK_ORDER) {
    if (!seen.has(fallback)) {
      seen.add(fallback)
      next.push(fallback)
    }
  }
  return next
}

export function resolveBottomDockOrder(value: unknown): BottomDockPanelId[] {
  return normalizeBottomDockOrder(value)
}

export function bottomDockOrdersEqual(
  a: readonly BottomDockPanelId[] | undefined,
  b: readonly BottomDockPanelId[],
): boolean {
  if (!a || a.length !== b.length) return false
  return a.every((item, idx) => item === b[idx])
}

export function normalizeBottomDockAlignment(value: unknown): BottomDockAlignment {
  return value === 'full-width' || value === 'centered' || value === 'between-rails'
    ? value
    : DEFAULT_BOTTOM_DOCK_ALIGNMENT
}

export function normalizeBottomDockGap(value: unknown): BottomDockGap {
  return value === 4 || value === 6 || value === 10 ? value : DEFAULT_BOTTOM_DOCK_GAP
}

export function normalizeTimelineRowPlacement(value: unknown): BottomDockRowPlacement {
  return value === 'top-row' || value === 'bottom-row' ? value : DEFAULT_TIMELINE_ROW_PLACEMENT
}

export function reorderBottomDockPanels(
  order: readonly BottomDockPanelId[],
  dragged: BottomDockPanelId,
  target: BottomDockPanelId,
  edge: 'before' | 'after' = 'before',
): BottomDockPanelId[] {
  const normalized = normalizeBottomDockOrder(order)
  if (dragged === target) return normalized
  const without = normalized.filter((id) => id !== dragged)
  const targetIdx = without.indexOf(target)
  if (targetIdx < 0) return normalized
  const insertAt = edge === 'after' ? targetIdx + 1 : targetIdx
  const next = [...without]
  next.splice(insertAt, 0, dragged)
  return next
}

export function moveBottomDockPanelByStep(
  order: readonly BottomDockPanelId[],
  panelId: BottomDockPanelId,
  delta: -1 | 1,
): BottomDockPanelId[] {
  const normalized = normalizeBottomDockOrder(order)
  const idx = normalized.indexOf(panelId)
  if (idx < 0) return normalized
  const nextIdx = idx + delta
  if (nextIdx < 0 || nextIdx >= normalized.length) return normalized
  const next = [...normalized]
  const [moved] = next.splice(idx, 1)
  if (moved === undefined) return normalized
  next.splice(nextIdx, 0, moved)
  return next
}

export function getVisibleBottomDockPanels(
  order: readonly BottomDockPanelId[],
  visiblePanels: Partial<Record<BottomDockPanelId, boolean>> | undefined,
  layerDockPosition: 'bottom' | 'left' | 'right',
): BottomDockPanelId[] {
  const normalized = normalizeBottomDockOrder(order)
  const isVisible = (id: BottomDockPanelId): boolean =>
    visiblePanels === undefined ? true : visiblePanels[id] !== false
  return normalized.filter((id) =>
    id === 'timeline' ? layerDockPosition === 'bottom' && isVisible('timeline') : isVisible(id),
  )
}

export function resolveBottomDockGridColumns({
  order,
  layerDockPosition,
  expandedWidthTimeline,
  alignment,
  visiblePanels,
}: {
  readonly order: readonly BottomDockPanelId[]
  readonly layerDockPosition: 'bottom' | 'left' | 'right'
  readonly expandedWidthTimeline: boolean
  readonly alignment: BottomDockAlignment
  readonly visiblePanels?: Partial<Record<BottomDockPanelId, boolean>>
}): string {
  const normalized = normalizeBottomDockOrder(order)
  const isVisible = (id: BottomDockPanelId): boolean =>
    visiblePanels === undefined ? true : visiblePanels[id] !== false

  const trackFor = (panelId: BottomDockPanelId): string => {
    if (panelId === 'gesture') return 'minmax(0, var(--gesture-width, 148px))'
    if (panelId === 'palette') return 'minmax(0, var(--palette-width, 248px))'
    return alignment === 'centered'
      ? 'minmax(0, var(--timeline-width, 460px))'
      : 'minmax(0, 1fr)'
  }

  if (layerDockPosition !== 'bottom' || !isVisible('timeline')) {
    const rowPanels = normalized.filter((id) => id !== 'timeline' && isVisible(id))
    return rowPanels.map(trackFor).join(' ')
  }

  if (expandedWidthTimeline) {
    const rowPanels = normalized.filter((id) => id !== 'timeline' && isVisible(id))
    if (rowPanels.length === 0) {
      return 'minmax(0, 1fr)'
    }
    if (alignment === 'centered') {
      return rowPanels.map(trackFor).join(' ')
    }
    return [...rowPanels.map(trackFor), 'minmax(0, 1fr)'].join(' ')
  }

  const visibleRowPanels = normalized.filter((id) => isVisible(id))
  return visibleRowPanels.map(trackFor).join(' ')
}

export function resolveWidthResizeHandleSide(
  order: readonly BottomDockPanelId[],
  panelId: BottomDockPanelId,
  layerDockPosition: 'bottom' | 'left' | 'right',
  leftHanded: boolean,
  expandedWidthTimeline: boolean,
  alignment: BottomDockAlignment = 'between-rails',
  visiblePanels?: Partial<Record<BottomDockPanelId, boolean>>,
): 'left' | 'right' | null {
  const normalized = normalizeBottomDockOrder(order)
  const isVisible = (id: BottomDockPanelId): boolean =>
    visiblePanels === undefined ? true : visiblePanels[id] !== false
  const visibleBottom = normalized.filter((id) =>
    id === 'timeline' ? layerDockPosition === 'bottom' && isVisible('timeline') : isVisible(id),
  )
  const hasVisibleBottomTimeline = visibleBottom.includes('timeline')

  let physicalSide: 'left' | 'right'

  if (panelId === 'timeline') {
    if (!hasVisibleBottomTimeline || expandedWidthTimeline || alignment !== 'centered') {
      return null
    }
    physicalSide = 'right'
  } else if (!hasVisibleBottomTimeline || expandedWidthTimeline) {
    physicalSide = 'right'
  } else {
    const timelineIdx = visibleBottom.indexOf('timeline')
    const panelIdx = visibleBottom.indexOf(panelId)
    physicalSide = panelIdx < timelineIdx ? 'right' : 'left'
  }

  if (!leftHanded) return physicalSide
  return physicalSide === 'right' ? 'left' : 'right'
}

export function resolveMobileDockOrders(
  order: readonly BottomDockPanelId[],
  expandedWidthTimeline: boolean,
  rowPlacement: BottomDockRowPlacement,
  visiblePanels?: Partial<Record<BottomDockPanelId, boolean>>,
): Record<BottomDockPanelId, number> {
  const normalized = normalizeBottomDockOrder(order)
  const isVisible = (id: BottomDockPanelId): boolean =>
    visiblePanels === undefined ? true : visiblePanels[id] !== false
  const nonTimeline = normalized.filter((id) => id !== 'timeline' && isVisible(id))
  const timelineFirst = expandedWidthTimeline
    ? rowPlacement === 'top-row'
    : normalized.find((id) => isVisible(id)) === 'timeline'
  const gestureRank = Math.max(1, nonTimeline.indexOf('gesture') + 1)
  const paletteRank = Math.max(1, nonTimeline.indexOf('palette') + 1)
  return {
    gesture: timelineFirst ? gestureRank + 1 : gestureRank,
    palette: timelineFirst ? paletteRank + 1 : paletteRank,
    timeline: timelineFirst ? 0 : 3,
  }
}

export function applyBottomDockPreset(
  presetId: Exclude<BottomDockPresetId, 'custom'>,
): Partial<BottomDockLayoutPrefsSlice> {
  switch (presetId) {
    case 'default':
      return {
        bottomDockOrder: [...DEFAULT_BOTTOM_DOCK_ORDER],
        bottomDockAlignment: 'between-rails',
        bottomDockGap: 6,
        expandedWidthTimeline: false,
        timelineRowPlacement: 'bottom-row',
        gestureDockWidth: DEFAULT_GESTURE_WIDTH,
        paletteDockWidth: DEFAULT_PALETTE_WIDTH,
        timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
        gestureDockHeight: null,
        paletteDockHeight: null,
        timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
        timelineDockHeightCustomized: false,
      }
    case 'timeline-first':
      return {
        bottomDockOrder: ['timeline', 'palette', 'gesture'],
        bottomDockAlignment: 'between-rails',
        bottomDockGap: 6,
        expandedWidthTimeline: false,
        timelineRowPlacement: 'bottom-row',
        gestureDockWidth: DEFAULT_GESTURE_WIDTH,
        paletteDockWidth: DEFAULT_PALETTE_WIDTH,
        timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
        gestureDockHeight: null,
        paletteDockHeight: null,
        timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
        timelineDockHeightCustomized: false,
      }
    case 'wide-timeline':
      return {
        bottomDockOrder: ['gesture', 'palette', 'timeline'],
        bottomDockAlignment: 'between-rails',
        bottomDockGap: 6,
        expandedWidthTimeline: true,
        timelineRowPlacement: 'bottom-row',
        gestureDockWidth: 164,
        paletteDockWidth: 268,
        timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
        gestureDockHeight: null,
        paletteDockHeight: null,
        timelineDockHeight: 170,
        timelineDockHeightCustomized: false,
      }
    case 'compact':
      return {
        bottomDockOrder: ['gesture', 'palette', 'timeline'],
        bottomDockAlignment: 'between-rails',
        bottomDockGap: 4,
        expandedWidthTimeline: false,
        timelineRowPlacement: 'bottom-row',
        gestureDockWidth: 120,
        paletteDockWidth: 192,
        timelineDockWidth: 380,
        gestureDockHeight: 124,
        paletteDockHeight: 124,
        timelineDockHeight: 136,
        timelineDockHeightCustomized: true,
      }
    case 'centered':
      return {
        bottomDockOrder: ['gesture', 'timeline', 'palette'],
        bottomDockAlignment: 'centered',
        bottomDockGap: 6,
        expandedWidthTimeline: false,
        timelineRowPlacement: 'bottom-row',
        gestureDockWidth: 140,
        paletteDockWidth: 224,
        timelineDockWidth: 480,
        gestureDockHeight: null,
        paletteDockHeight: null,
        timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
        timelineDockHeightCustomized: false,
      }
  }
}

export function detectBottomDockPreset(prefs: BottomDockLayoutPrefsSlice): BottomDockPresetId {
  const order = normalizeBottomDockOrder(prefs.bottomDockOrder)
  const alignment = normalizeBottomDockAlignment(prefs.bottomDockAlignment)
  const gap = normalizeBottomDockGap(prefs.bottomDockGap)
  const expanded = Boolean(prefs.expandedWidthTimeline)
  const rowPlacement = normalizeTimelineRowPlacement(prefs.timelineRowPlacement)
  const gWidth = prefs.gestureDockWidth ?? DEFAULT_GESTURE_WIDTH
  const pWidth = prefs.paletteDockWidth ?? DEFAULT_PALETTE_WIDTH
  const tWidth = prefs.timelineDockWidth ?? DEFAULT_TIMELINE_WIDTH
  const gHeight = prefs.gestureDockHeight ?? null
  const pHeight = prefs.paletteDockHeight ?? null
  const tHeight = prefs.timelineDockHeight ?? DEFAULT_TIMELINE_HEIGHT
  const tCustom = Boolean(prefs.timelineDockHeightCustomized)

  if (
    bottomDockOrdersEqual(order, ['gesture', 'palette', 'timeline']) &&
    alignment === 'between-rails' &&
    gap === 6 &&
    !expanded &&
    gWidth === DEFAULT_GESTURE_WIDTH &&
    pWidth === DEFAULT_PALETTE_WIDTH &&
    gHeight === null &&
    pHeight === null &&
    !tCustom
  ) {
    return 'default'
  }
  if (
    bottomDockOrdersEqual(order, ['timeline', 'palette', 'gesture']) &&
    alignment === 'between-rails' &&
    gap === 6 &&
    !expanded &&
    gWidth === DEFAULT_GESTURE_WIDTH &&
    pWidth === DEFAULT_PALETTE_WIDTH &&
    gHeight === null &&
    pHeight === null &&
    !tCustom
  ) {
    return 'timeline-first'
  }
  if (
    bottomDockOrdersEqual(order, ['gesture', 'palette', 'timeline']) &&
    alignment === 'between-rails' &&
    gap === 6 &&
    expanded &&
    rowPlacement === 'bottom-row' &&
    gWidth === 164 &&
    pWidth === 268 &&
    gHeight === null &&
    pHeight === null &&
    tHeight === 170
  ) {
    return 'wide-timeline'
  }
  if (
    bottomDockOrdersEqual(order, ['gesture', 'palette', 'timeline']) &&
    alignment === 'between-rails' &&
    gap === 4 &&
    !expanded &&
    gWidth === 120 &&
    pWidth === 192 &&
    gHeight === 124 &&
    pHeight === 124 &&
    tHeight === 136 &&
    tCustom
  ) {
    return 'compact'
  }
  if (
    bottomDockOrdersEqual(order, ['gesture', 'timeline', 'palette']) &&
    alignment === 'centered' &&
    gap === 6 &&
    !expanded &&
    gWidth === 140 &&
    pWidth === 224 &&
    tWidth === 480 &&
    gHeight === null &&
    pHeight === null &&
    !tCustom
  ) {
    return 'centered'
  }
  return 'custom'
}
