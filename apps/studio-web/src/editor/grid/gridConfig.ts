import {
  DEFAULT_GRID_COLORS,
  DEFAULT_GRID_CONFIG,
  GRID_TYPES,
  getGridTypeCapabilities,
  normalizeGridConfig,
  type GridConfig,
  type GridSnapTarget,
  type GridType,
  type GridTypeCapabilities,
  type HexOrientation,
  type TriangleOrientation,
} from '@pxlb/document'

export {
  DEFAULT_GRID_COLORS,
  DEFAULT_GRID_CONFIG,
  GRID_TYPES,
  getGridTypeCapabilities,
  normalizeGridConfig,
  type GridConfig,
  type GridSnapTarget,
  type GridType,
  type GridTypeCapabilities,
  type HexOrientation,
  type TriangleOrientation,
}

export interface LegacyCustomGridLike {
  readonly enabled: boolean
  readonly width: number
  readonly height: number
  readonly offsetX: number
  readonly offsetY: number
  readonly color?: string
}

export interface LegacyIsometricGridLike {
  readonly enabled: boolean
  readonly size: number
  readonly color?: string
}

export function parseGridColorToRgba(hexColor: string, opacityPercent: number): string {
  const alpha = Math.max(0, Math.min(1, opacityPercent / 100))
  const hex = hexColor.trim()
  const match6 = /^#([0-9a-fA-F]{6})$/.exec(hex)
  if (match6) {
    const val = parseInt(match6[1]!, 16)
    const r = (val >> 16) & 0xff
    const g = (val >> 8) & 0xff
    const b = val & 0xff
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
  }
  const match3 = /^#([0-9a-fA-F]{3})$/.exec(hex)
  if (match3) {
    const digits = match3[1]!
    const r = parseInt(digits[0]! + digits[0]!, 16)
    const g = parseInt(digits[1]! + digits[1]!, 16)
    const b = parseInt(digits[2]! + digits[2]!, 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
  }
  return `rgba(147, 197, 253, ${alpha.toFixed(3)})`
}

export function switchGridType(
  current: GridConfig,
  nextType: GridType,
  options?: { readonly autoShow?: boolean },
): GridConfig {
  const wasDefaultColor =
    current.color.toLowerCase() === DEFAULT_GRID_COLORS[current.type].toLowerCase()
  const nextColor = wasDefaultColor ? DEFAULT_GRID_COLORS[nextType] : current.color
  const nextVisible = options?.autoShow ? true : current.visible
  return normalizeGridConfig({
    ...current,
    type: nextType,
    visible: nextVisible,
    color: nextColor,
    ...(nextType === 'dot'
      ? {
          spacingX: current.spacingX >= 4 ? current.spacingX : Math.max(4, current.cellWidth),
          spacingY: current.spacingY >= 4 ? current.spacingY : Math.max(4, current.cellHeight),
        }
      : {}),
  })
}

export function gridConfigFromLegacy(
  customGrid: LegacyCustomGridLike | null | undefined,
  isometricGrid: LegacyIsometricGridLike | null | undefined,
  base: GridConfig = DEFAULT_GRID_CONFIG,
): GridConfig {
  if (isometricGrid?.enabled) {
    return normalizeGridConfig({
      ...base,
      type: 'isometric',
      visible: true,
      cellWidth: Math.max(4, Math.round(isometricGrid.size)),
      color: isometricGrid.color ?? DEFAULT_GRID_COLORS.isometric,
    })
  }
  if (customGrid?.enabled) {
    return normalizeGridConfig({
      ...base,
      type: 'square',
      visible: true,
      cellWidth: Math.max(1, Math.round(customGrid.width)),
      cellHeight: Math.max(1, Math.round(customGrid.height)),
      offsetX: customGrid.offsetX,
      offsetY: customGrid.offsetY,
      color: customGrid.color ?? DEFAULT_GRID_COLORS.square,
    })
  }
  return normalizeGridConfig({ ...base, visible: false })
}

export function toLegacyGridSnapshot(config: GridConfig): {
  readonly customGrid: {
    readonly enabled: boolean
    readonly width: number
    readonly height: number
    readonly offsetX: number
    readonly offsetY: number
    readonly color: string
  }
  readonly isometricGrid: {
    readonly enabled: boolean
    readonly size: number
    readonly color: string
  }
} {
  return {
    customGrid: {
      enabled:
        config.visible &&
        (config.type === 'square' || config.type === 'custom' || config.type === 'diamond'),
      width: Math.max(1, Math.round(config.cellWidth)),
      height: Math.max(1, Math.round(config.cellHeight)),
      offsetX: Math.round(config.offsetX),
      offsetY: Math.round(config.offsetY),
      color: config.color,
    },
    isometricGrid: {
      enabled: config.visible && config.type === 'isometric',
      size: Math.max(4, Math.round(config.cellWidth)),
      color: config.color,
    },
  }
}
