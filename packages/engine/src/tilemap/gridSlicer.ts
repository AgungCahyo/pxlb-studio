import {
  createIdFactory,
  type Id,
  type TilesetSlicingRule,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { parseHexRgbColor } from './masks'

const defaultTileIdGen = createIdFactory('tileset')

export function clampSlicingRule(
  rule: Partial<TilesetSlicingRule> | undefined,
  fallbackW = 16,
  fallbackH = 16,
): TilesetSlicingRule {
  const tileWidth = Math.max(1, Math.min(256, Math.round(rule?.tileWidth ?? fallbackW)))
  const tileHeight = Math.max(1, Math.min(256, Math.round(rule?.tileHeight ?? fallbackH)))
  const offsetX = Math.max(0, Math.round(rule?.offsetX ?? 0))
  const offsetY = Math.max(0, Math.round(rule?.offsetY ?? 0))
  const spacingX = Math.max(0, Math.round(rule?.spacingX ?? 0))
  const spacingY = Math.max(0, Math.round(rule?.spacingY ?? 0))
  const marginTop = Math.max(0, Math.round(rule?.marginTop ?? 0))
  const marginBottom = Math.max(0, Math.round(rule?.marginBottom ?? 0))
  const marginLeft = Math.max(0, Math.round(rule?.marginLeft ?? 0))
  const marginRight = Math.max(0, Math.round(rule?.marginRight ?? 0))
  return {
    tileWidth,
    tileHeight,
    offsetX,
    offsetY,
    spacingX,
    spacingY,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    skipEmpty: rule?.skipEmpty ?? true,
  }
}

export function isRectEmptyInSource(
  pixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  transparentColor?: string | null,
): boolean {
  const target = parseHexRgbColor(transparentColor)
  for (let dy = 0; dy < h; dy += 1) {
    const py = y + dy
    if (py < 0 || py >= srcH) continue
    for (let dx = 0; dx < w; dx += 1) {
      const px = x + dx
      if (px < 0 || px >= srcW) continue
      const off = (py * srcW + px) * 4
      const a = pixels[off + 3] ?? 0
      if (a === 0) continue
      if (
        target &&
        pixels[off] === target.r &&
        pixels[off + 1] === target.g &&
        pixels[off + 2] === target.b
      ) {
        continue
      }
      return false
    }
  }
  return true
}

export function sliceSourceIntoTileDefinitions(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  rule: TilesetSlicingRule,
  transparentColor?: string | null,
  existingDefs: readonly TilesetTileDefinition[] = [],
  options?: {
    readonly idGenerator?: () => Id
    readonly sourceId?: Id
  },
): TilesetTileDefinition[] {
  const nextId = options?.idGenerator ?? (() => defaultTileIdGen('tile'))
  const existingByRect = new Map<string, TilesetTileDefinition>()
  for (const def of existingDefs) {
    const srcPart = def.sourceId ?? ''
    existingByRect.set(`${srcPart}|${def.x},${def.y},${def.width},${def.height}`, def)
  }

  const out: TilesetTileDefinition[] = []
  const stepX = rule.tileWidth + rule.spacingX
  const stepY = rule.tileHeight + rule.spacingY
  const marginTop = Math.max(0, rule.marginTop ?? 0)
  const marginBottom = Math.max(0, rule.marginBottom ?? 0)
  const marginLeft = Math.max(0, rule.marginLeft ?? 0)
  const marginRight = Math.max(0, rule.marginRight ?? 0)
  const startX = marginLeft + Math.max(0, rule.offsetX)
  const startY = marginTop + Math.max(0, rule.offsetY)
  const limitX = srcWidth - marginRight
  const limitY = srcHeight - marginBottom
  const srcPrefix = options?.sourceId ?? ''
  let seq = 0

  for (let y = startY, gridRow = 0; y + rule.tileHeight <= limitY; y += stepY, gridRow += 1) {
    for (let x = startX, gridCol = 0; x + rule.tileWidth <= limitX; x += stepX, gridCol += 1) {
      if (
        rule.skipEmpty &&
        isRectEmptyInSource(
          pixels,
          srcWidth,
          srcHeight,
          x,
          y,
          rule.tileWidth,
          rule.tileHeight,
          transparentColor,
        )
      ) {
        continue
      }
      const rectKey = `${srcPrefix}|${x},${y},${rule.tileWidth},${rule.tileHeight}`
      const fallbackKey = `|${x},${y},${rule.tileWidth},${rule.tileHeight}`
      const preserved = existingByRect.get(rectKey) ?? existingByRect.get(fallbackKey)
      const atlasCoords = { col: gridCol, row: gridRow }
      if (preserved) {
        const { maskBase64: _droppedMask, ...clean } = preserved
        out.push({
          ...clean,
          atlasCoords,
          ...(options?.sourceId !== undefined ? { sourceId: options.sourceId } : {}),
        })
      } else {
        out.push({
          id: nextId(),
          name: `Tile ${seq}`,
          ...(options?.sourceId !== undefined ? { sourceId: options.sourceId } : {}),
          atlasCoords,
          x,
          y,
          width: rule.tileWidth,
          height: rule.tileHeight,
        })
      }
      seq += 1
    }
  }
  return out
}
