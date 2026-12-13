export const GRID_TYPES = [
  'square',
  'isometric',
  'hexagonal',
  'diamond',
  'dot',
  'triangular',
  'custom',
] as const

export type GridType = (typeof GRID_TYPES)[number]

export type HexOrientation = 'pointy-top' | 'flat-top'
export type TriangleOrientation = 'up' | 'down'
export type GridSnapTarget = 'auto' | 'intersections' | 'centers' | 'edges' | 'dots'

export interface GridConfig {
  readonly type: GridType
  readonly visible: boolean
  readonly snapEnabled: boolean
  readonly snapStrength: number // 0..100 (%)
  readonly snapTarget: GridSnapTarget
  readonly cellWidth: number // px (>= 1)
  readonly cellHeight: number // px (>= 1)
  readonly spacingX: number // px (>= 0)
  readonly spacingY: number // px (>= 0)
  readonly originX: number // px
  readonly originY: number // px
  readonly offsetX: number // px
  readonly offsetY: number // px
  readonly rotationDeg: number // -180..180 deg
  readonly color: string // CSS hex e.g. '#93c5fd'
  readonly opacity: number // 0..100 (%)
  readonly lineThickness: number // 0.5..6 px
  readonly isoRatio: number // 1..4 (2 = classic 2:1 isometric)
  readonly isoShowGuides: boolean
  readonly hexOrientation: HexOrientation
  readonly triangleOrientation: TriangleOrientation
  readonly dotSize: number // 1..12 px
}

export interface GridTypeCapabilities {
  readonly supportsCellWidth: boolean
  readonly supportsCellHeight: boolean
  readonly singleSizeLabel: 'none' | 'tileWidth' | 'hexSize'
  readonly supportsSpacing: boolean
  readonly supportsOrigin: boolean
  readonly supportsOffset: boolean
  readonly supportsRotation: boolean
  readonly supportsIsoRatio: boolean
  readonly supportsIsoGuides: boolean
  readonly supportsHexOrientation: boolean
  readonly supportsTriangleOrientation: boolean
  readonly supportsDotSize: boolean
  readonly availableSnapTargets: readonly GridSnapTarget[]
}

export const DEFAULT_GRID_COLORS: Readonly<Record<GridType, string>> = {
  square: '#93c5fd',
  isometric: '#a855f7',
  hexagonal: '#34d399',
  diamond: '#f472b6',
  dot: '#94a3b8',
  triangular: '#fbbf24',
  custom: '#38bdf8',
}

export const DEFAULT_GRID_CONFIG: GridConfig = {
  type: 'square',
  visible: false,
  snapEnabled: false,
  snapStrength: 100,
  snapTarget: 'auto',
  cellWidth: 16,
  cellHeight: 16,
  spacingX: 0,
  spacingY: 0,
  originX: 0,
  originY: 0,
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
  color: DEFAULT_GRID_COLORS.square,
  opacity: 45,
  lineThickness: 1,
  isoRatio: 2,
  isoShowGuides: true,
  hexOrientation: 'pointy-top',
  triangleOrientation: 'up',
  dotSize: 2,
}

export function isValidGridType(value: unknown): value is GridType {
  return typeof value === 'string' && (GRID_TYPES as readonly string[]).includes(value)
}

export function getGridTypeCapabilities(type: GridType): GridTypeCapabilities {
  switch (type) {
    case 'square':
      return {
        supportsCellWidth: true,
        supportsCellHeight: true,
        singleSizeLabel: 'none',
        supportsSpacing: true,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: false,
        supportsIsoRatio: false,
        supportsIsoGuides: false,
        supportsHexOrientation: false,
        supportsTriangleOrientation: false,
        supportsDotSize: false,
        availableSnapTargets: ['auto', 'intersections', 'centers', 'edges'],
      }
    case 'isometric':
      return {
        supportsCellWidth: true,
        supportsCellHeight: false,
        singleSizeLabel: 'tileWidth',
        supportsSpacing: false,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: false,
        supportsIsoRatio: true,
        supportsIsoGuides: true,
        supportsHexOrientation: false,
        supportsTriangleOrientation: false,
        supportsDotSize: false,
        availableSnapTargets: ['auto', 'intersections', 'centers', 'edges'],
      }
    case 'hexagonal':
      return {
        supportsCellWidth: true,
        supportsCellHeight: false,
        singleSizeLabel: 'hexSize',
        supportsSpacing: false,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: true,
        supportsIsoRatio: false,
        supportsIsoGuides: false,
        supportsHexOrientation: true,
        supportsTriangleOrientation: false,
        supportsDotSize: false,
        availableSnapTargets: ['auto', 'centers', 'intersections'],
      }
    case 'diamond':
      return {
        supportsCellWidth: true,
        supportsCellHeight: true,
        singleSizeLabel: 'none',
        supportsSpacing: false,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: true,
        supportsIsoRatio: false,
        supportsIsoGuides: false,
        supportsHexOrientation: false,
        supportsTriangleOrientation: false,
        supportsDotSize: false,
        availableSnapTargets: ['auto', 'intersections', 'centers', 'edges'],
      }
    case 'dot':
      return {
        supportsCellWidth: false,
        supportsCellHeight: false,
        singleSizeLabel: 'none',
        supportsSpacing: true,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: true,
        supportsIsoRatio: false,
        supportsIsoGuides: false,
        supportsHexOrientation: false,
        supportsTriangleOrientation: false,
        supportsDotSize: true,
        availableSnapTargets: ['auto', 'dots'],
      }
    case 'triangular':
      return {
        supportsCellWidth: true,
        supportsCellHeight: true,
        singleSizeLabel: 'none',
        supportsSpacing: false,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: true,
        supportsIsoRatio: false,
        supportsIsoGuides: false,
        supportsHexOrientation: false,
        supportsTriangleOrientation: true,
        supportsDotSize: false,
        availableSnapTargets: ['auto', 'intersections', 'centers', 'edges'],
      }
    case 'custom':
      return {
        supportsCellWidth: true,
        supportsCellHeight: true,
        singleSizeLabel: 'none',
        supportsSpacing: true,
        supportsOrigin: true,
        supportsOffset: true,
        supportsRotation: true,
        supportsIsoRatio: false,
        supportsIsoGuides: false,
        supportsHexOrientation: false,
        supportsTriangleOrientation: false,
        supportsDotSize: false,
        availableSnapTargets: ['auto', 'intersections', 'centers', 'edges'],
      }
  }
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, value))
}

function normalizeGridColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1]!
    const g = trimmed[2]!
    const b = trimmed[3]!
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return fallback
}

export function normalizeGridConfig(
  raw: Partial<GridConfig> | null | undefined,
  fallback: GridConfig = DEFAULT_GRID_CONFIG,
): GridConfig {
  if (!raw || typeof raw !== 'object') return fallback
  const type: GridType = isValidGridType(raw.type) ? raw.type : fallback.type
  const caps = getGridTypeCapabilities(type)
  const rawSnapTarget = raw.snapTarget
  const snapTarget: GridSnapTarget =
    typeof rawSnapTarget === 'string' &&
    (caps.availableSnapTargets as readonly string[]).includes(rawSnapTarget)
      ? (rawSnapTarget as GridSnapTarget)
      : 'auto'

  return {
    type,
    visible: typeof raw.visible === 'boolean' ? raw.visible : fallback.visible,
    snapEnabled: typeof raw.snapEnabled === 'boolean' ? raw.snapEnabled : fallback.snapEnabled,
    snapStrength: Math.round(clampFinite(raw.snapStrength, 0, 100, fallback.snapStrength)),
    snapTarget,
    cellWidth: clampFinite(raw.cellWidth, 1, 512, fallback.cellWidth),
    cellHeight: clampFinite(raw.cellHeight, 1, 512, fallback.cellHeight),
    spacingX: clampFinite(
      raw.spacingX,
      type === 'dot' ? 2 : 0,
      256,
      type === 'dot' ? Math.max(2, fallback.spacingX || fallback.cellWidth) : fallback.spacingX,
    ),
    spacingY: clampFinite(
      raw.spacingY,
      type === 'dot' ? 2 : 0,
      256,
      type === 'dot' ? Math.max(2, fallback.spacingY || fallback.cellHeight) : fallback.spacingY,
    ),
    originX: clampFinite(raw.originX, -4096, 4096, fallback.originX),
    originY: clampFinite(raw.originY, -4096, 4096, fallback.originY),
    offsetX: clampFinite(raw.offsetX, -2048, 2048, fallback.offsetX),
    offsetY: clampFinite(raw.offsetY, -2048, 2048, fallback.offsetY),
    rotationDeg: caps.supportsRotation
      ? clampFinite(raw.rotationDeg, -180, 180, fallback.rotationDeg)
      : 0,
    color: normalizeGridColor(raw.color, fallback.color || DEFAULT_GRID_COLORS[type]),
    opacity: Math.round(clampFinite(raw.opacity, 0, 100, fallback.opacity)),
    lineThickness: clampFinite(raw.lineThickness, 0.5, 6, fallback.lineThickness),
    isoRatio: clampFinite(raw.isoRatio, 0.5, 4, fallback.isoRatio),
    isoShowGuides:
      typeof raw.isoShowGuides === 'boolean' ? raw.isoShowGuides : fallback.isoShowGuides,
    hexOrientation:
      raw.hexOrientation === 'flat-top' || raw.hexOrientation === 'pointy-top'
        ? raw.hexOrientation
        : fallback.hexOrientation,
    triangleOrientation:
      raw.triangleOrientation === 'down' || raw.triangleOrientation === 'up'
        ? raw.triangleOrientation
        : fallback.triangleOrientation,
    dotSize: clampFinite(raw.dotSize, 1, 12, fallback.dotSize),
  }
}

export interface GridValidationIssueLike {
  readonly code: string
  readonly path: string
  readonly message: string
}

export function validateGridConfig(grid: GridConfig): GridValidationIssueLike[] {
  const issues: GridValidationIssueLike[] = []
  if (!isValidGridType(grid.type)) {
    issues.push({ code: 'GRID_TYPE', path: 'grid.type', message: 'Invalid grid type' })
  }
  if (!Number.isFinite(grid.cellWidth) || grid.cellWidth < 1 || grid.cellWidth > 512) {
    issues.push({
      code: 'GRID_CELL_WIDTH',
      path: 'grid.cellWidth',
      message: 'grid.cellWidth must be 1..512',
    })
  }
  if (!Number.isFinite(grid.cellHeight) || grid.cellHeight < 1 || grid.cellHeight > 512) {
    issues.push({
      code: 'GRID_CELL_HEIGHT',
      path: 'grid.cellHeight',
      message: 'grid.cellHeight must be 1..512',
    })
  }
  if (!Number.isFinite(grid.spacingX) || grid.spacingX < 0 || grid.spacingX > 256) {
    issues.push({
      code: 'GRID_SPACING_X',
      path: 'grid.spacingX',
      message: 'grid.spacingX must be 0..256',
    })
  }
  if (!Number.isFinite(grid.spacingY) || grid.spacingY < 0 || grid.spacingY > 256) {
    issues.push({
      code: 'GRID_SPACING_Y',
      path: 'grid.spacingY',
      message: 'grid.spacingY must be 0..256',
    })
  }
  if (!Number.isFinite(grid.originX) || !Number.isFinite(grid.originY)) {
    issues.push({
      code: 'GRID_ORIGIN',
      path: 'grid.originX',
      message: 'grid origin must be finite numbers',
    })
  }
  if (!Number.isFinite(grid.offsetX) || !Number.isFinite(grid.offsetY)) {
    issues.push({
      code: 'GRID_OFFSET',
      path: 'grid.offsetX',
      message: 'grid offset must be finite numbers',
    })
  }
  if (!Number.isFinite(grid.rotationDeg) || grid.rotationDeg < -180 || grid.rotationDeg > 180) {
    issues.push({
      code: 'GRID_ROTATION',
      path: 'grid.rotationDeg',
      message: 'grid.rotationDeg must be -180..180',
    })
  }
  if (!Number.isFinite(grid.opacity) || grid.opacity < 0 || grid.opacity > 100) {
    issues.push({
      code: 'GRID_OPACITY',
      path: 'grid.opacity',
      message: 'grid.opacity must be 0..100',
    })
  }
  if (!Number.isFinite(grid.lineThickness) || grid.lineThickness <= 0 || grid.lineThickness > 6) {
    issues.push({
      code: 'GRID_THICKNESS',
      path: 'grid.lineThickness',
      message: 'grid.lineThickness must be > 0 and <= 6',
    })
  }
  if (!Number.isFinite(grid.snapStrength) || grid.snapStrength < 0 || grid.snapStrength > 100) {
    issues.push({
      code: 'GRID_SNAP_STRENGTH',
      path: 'grid.snapStrength',
      message: 'grid.snapStrength must be 0..100',
    })
  }
  if (!Number.isFinite(grid.isoRatio) || grid.isoRatio < 0.5 || grid.isoRatio > 4) {
    issues.push({
      code: 'GRID_ISO_RATIO',
      path: 'grid.isoRatio',
      message: 'grid.isoRatio must be 0.5..4',
    })
  }
  if (!Number.isFinite(grid.dotSize) || grid.dotSize < 1 || grid.dotSize > 12) {
    issues.push({
      code: 'GRID_DOT_SIZE',
      path: 'grid.dotSize',
      message: 'grid.dotSize must be 1..12',
    })
  }
  if (typeof grid.color !== 'string' || !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(grid.color)) {
    issues.push({
      code: 'GRID_COLOR',
      path: 'grid.color',
      message: 'grid.color must be a valid hex color',
    })
  }
  return issues
}

export const PERSPECTIVE_GUIDE_MODES = ['1-point', '2-point', '3-point', 'custom'] as const
export type PerspectiveGuideMode = (typeof PERSPECTIVE_GUIDE_MODES)[number]

export interface PerspectiveGuidePoint {
  readonly id: string
  readonly x: number
  readonly y: number
}

export interface PerspectiveGuideConfig {
  readonly enabled: boolean
  readonly mode?: PerspectiveGuideMode
  readonly lineCount: number
  readonly color: string
  readonly horizonY?: number
  readonly showHorizon?: boolean
  readonly snapEnabled?: boolean
  readonly points: readonly PerspectiveGuidePoint[]
}

export function normalizePerspectiveGuideConfig(
  raw: Partial<PerspectiveGuideConfig> | null | undefined,
  docWidth = 32,
  docHeight = 32,
): PerspectiveGuideConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const w = Math.max(1, docWidth)
  const h = Math.max(1, docHeight)
  const mode: PerspectiveGuideMode =
    typeof raw.mode === 'string' && (PERSPECTIVE_GUIDE_MODES as readonly string[]).includes(raw.mode)
      ? (raw.mode as PerspectiveGuideMode)
      : '2-point'
  const rawPoints = Array.isArray(raw.points) ? raw.points : []
  const points: PerspectiveGuidePoint[] = rawPoints
    .filter(
      (pt): pt is PerspectiveGuidePoint =>
        Boolean(pt) &&
        typeof pt.id === 'string' &&
        pt.id.length > 0 &&
        typeof pt.x === 'number' &&
        Number.isFinite(pt.x) &&
        typeof pt.y === 'number' &&
        Number.isFinite(pt.y),
    )
    .slice(0, 12)
    .map((pt, idx) => ({
      id: pt.id || `vp-${idx + 1}`,
      x: Math.max(-w * 4, Math.min(w * 5, Math.round(pt.x * 2) / 2)),
      y: Math.max(-h * 4, Math.min(h * 5, Math.round(pt.y * 2) / 2)),
    }))
  const horizonY =
    typeof raw.horizonY === 'number' && Number.isFinite(raw.horizonY)
      ? Math.max(-h * 2, Math.min(h * 3, Math.round(raw.horizonY * 2) / 2))
      : Math.round(h / 2)
  return {
    enabled: Boolean(raw.enabled),
    mode,
    lineCount: Math.max(4, Math.min(36, Math.round(typeof raw.lineCount === 'number' && Number.isFinite(raw.lineCount) ? raw.lineCount : 12))),
    color: normalizeGridColor(raw.color, '#f59e0b'),
    horizonY,
    showHorizon: raw.showHorizon ?? mode !== 'custom',
    snapEnabled: Boolean(raw.snapEnabled),
    points,
  }
}

export function validatePerspectiveGuideConfig(
  persp: PerspectiveGuideConfig,
): GridValidationIssueLike[] {
  const issues: GridValidationIssueLike[] = []
  if (
    persp.mode !== undefined &&
    !(PERSPECTIVE_GUIDE_MODES as readonly string[]).includes(persp.mode)
  ) {
    issues.push({
      code: 'PERSPECTIVE_MODE',
      path: 'perspectiveGuides.mode',
      message: 'Invalid perspective guide mode',
    })
  }
  if (!Number.isFinite(persp.lineCount) || persp.lineCount < 4 || persp.lineCount > 36) {
    issues.push({
      code: 'PERSPECTIVE_LINE_COUNT',
      path: 'perspectiveGuides.lineCount',
      message: 'perspectiveGuides.lineCount must be 4..36',
    })
  }
  if (typeof persp.color !== 'string' || !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(persp.color)) {
    issues.push({
      code: 'PERSPECTIVE_COLOR',
      path: 'perspectiveGuides.color',
      message: 'perspectiveGuides.color must be a valid hex color',
    })
  }
  if (persp.horizonY !== undefined && !Number.isFinite(persp.horizonY)) {
    issues.push({
      code: 'PERSPECTIVE_HORIZON_Y',
      path: 'perspectiveGuides.horizonY',
      message: 'perspectiveGuides.horizonY must be a finite number',
    })
  }
  if (!Array.isArray(persp.points)) {
    issues.push({
      code: 'PERSPECTIVE_POINTS',
      path: 'perspectiveGuides.points',
      message: 'perspectiveGuides.points must be an array',
    })
  } else {
    persp.points.forEach((pt, idx) => {
      if (!pt || typeof pt.id !== 'string' || pt.id.length === 0) {
        issues.push({
          code: 'PERSPECTIVE_POINT_ID',
          path: `perspectiveGuides.points[${idx}].id`,
          message: 'Perspective vanishing point id must not be empty',
        })
      }
      if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) {
        issues.push({
          code: 'PERSPECTIVE_POINT_COORDS',
          path: `perspectiveGuides.points[${idx}]`,
          message: 'Perspective vanishing point coordinates must be finite numbers',
        })
      }
    })
  }
  return issues
}

