export type BottomDockPanelId = 'gesture' | 'palette' | 'timeline'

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

export const SIDE_DOCK_HEIGHT_MIN = 96
export const SIDE_DOCK_HEIGHT_MAX = 360
export const DEFAULT_SIDE_DOCK_HEIGHT = 148

export const TIMELINE_HEIGHT_MIN = 130
export const TIMELINE_HEIGHT_MAX = 440
export const DEFAULT_TIMELINE_HEIGHT = 170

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

export function clampSideDockHeight(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_SIDE_DOCK_HEIGHT
  return Math.max(SIDE_DOCK_HEIGHT_MIN, Math.min(SIDE_DOCK_HEIGHT_MAX, safe))
}

export function clampTimelineDockHeight(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : DEFAULT_TIMELINE_HEIGHT
  return Math.max(TIMELINE_HEIGHT_MIN, Math.min(TIMELINE_HEIGHT_MAX, safe))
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

export function resolveBottomDockGridColumns({
  order,
  layerDockPosition,
  expandedWidthTimeline,
  alignment,
}: {
  readonly order: readonly BottomDockPanelId[]
  readonly layerDockPosition: 'bottom' | 'left' | 'right'
  readonly expandedWidthTimeline: boolean
  readonly alignment: BottomDockAlignment
}): string {
  const normalized = normalizeBottomDockOrder(order)
  const trackFor = (panelId: BottomDockPanelId): string => {
    if (panelId === 'gesture') return 'minmax(0, var(--gesture-width, 148px))'
    if (panelId === 'palette') return 'minmax(0, var(--palette-width, 248px))'
    return alignment === 'centered'
      ? 'minmax(0, var(--timeline-width, 460px))'
      : 'minmax(0, 1fr)'
  }

  if (layerDockPosition !== 'bottom') {
    const rowPanels = normalized.filter((id) => id !== 'timeline')
    return rowPanels.map(trackFor).join(' ')
  }

  if (expandedWidthTimeline) {
    const rowPanels = normalized.filter((id) => id !== 'timeline')
    if (alignment === 'centered') {
      return rowPanels.map(trackFor).join(' ')
    }
    return [...rowPanels.map(trackFor), 'minmax(0, 1fr)'].join(' ')
  }

  return normalized.map(trackFor).join(' ')
}

export function resolveWidthResizeHandleSide(
  order: readonly BottomDockPanelId[],
  panelId: BottomDockPanelId,
  layerDockPosition: 'bottom' | 'left' | 'right',
  leftHanded: boolean,
  expandedWidthTimeline: boolean,
  alignment: BottomDockAlignment = 'between-rails',
): 'left' | 'right' | null {
  const normalized = normalizeBottomDockOrder(order)
  let physicalSide: 'left' | 'right'

  if (panelId === 'timeline') {
    if (layerDockPosition !== 'bottom' || expandedWidthTimeline || alignment !== 'centered') {
      return null
    }
    physicalSide = 'right'
  } else if (layerDockPosition !== 'bottom' || expandedWidthTimeline) {
    physicalSide = 'right'
  } else {
    const timelineIdx = normalized.indexOf('timeline')
    const panelIdx = normalized.indexOf(panelId)
    physicalSide = panelIdx < timelineIdx ? 'right' : 'left'
  }

  if (!leftHanded) return physicalSide
  return physicalSide === 'right' ? 'left' : 'right'
}

export function resolveMobileDockOrders(
  order: readonly BottomDockPanelId[],
  expandedWidthTimeline: boolean,
  rowPlacement: BottomDockRowPlacement,
): Record<BottomDockPanelId, number> {
  const normalized = normalizeBottomDockOrder(order)
  const nonTimeline = normalized.filter((id) => id !== 'timeline')
  const timelineFirst = expandedWidthTimeline ? rowPlacement === 'top-row' : normalized[0] === 'timeline'
  const gestureRank = nonTimeline.indexOf('gesture') + 1
  const paletteRank = nonTimeline.indexOf('palette') + 1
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
