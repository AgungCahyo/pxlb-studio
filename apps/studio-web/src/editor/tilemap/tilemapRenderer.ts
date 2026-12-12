import {
  DEFAULT_GRID_CONFIG,
  getDefaultTileAnchor,
  getTilemapCellFromLayer,
  getTilemapCellStack,
  normalizeGridConfig,
  resolveTileEffectiveData,
  resolveTilePlacementOffset,
  type GridConfig,
  type ProjectDocument,
  type TilemapCell,
  type TilemapCellOverlay,
  type TilemapCellPlacement,
  type TilemapProjectData,
} from '@pxlb/document'
import { computeBackingStoreSize } from '../render'
import { drawUnifiedGridOverlay } from '../grid/gridRenderer'
import { findTileDefinitionInTileset, resolveTileCanvas } from './tileBitmapCache'
import { resolveAnimatedTileId, type TilemapClipboard, type TilemapSelectionRect } from './tilemapEngine'

export interface TilemapViewportDrawOptions {
  readonly doc: ProjectDocument
  readonly tilemap: TilemapProjectData
  readonly panX: number
  readonly panY: number
  readonly zoom: number
  readonly showGrid: boolean
  readonly checkerLight: boolean
  readonly hoverCell: { readonly col: number; readonly row: number } | null
  readonly previewStamp: TilemapCell | null
  readonly previewPlacements?: readonly TilemapCellPlacement[] | null
  readonly highlightManualOverrides?: boolean
  readonly rectPreview: TilemapSelectionRect | null
  readonly selection: TilemapSelectionRect | null
  readonly moveGhost: {
    readonly col: number
    readonly row: number
    readonly widthCols: number
    readonly heightRows: number
    readonly cells: readonly (TilemapCell | null)[]
  } | null
  readonly pasteGhost: {
    readonly col: number
    readonly row: number
    readonly clipboard: TilemapClipboard
  } | null
  readonly animationTimeMs?: number
  readonly gridConfig?: GridConfig | null
}

let cachedCheckerKey = ''
let cachedCheckerCanvas: HTMLCanvasElement | null = null

function getMapCheckerPattern(
  ctx: CanvasRenderingContext2D,
  squarePx: number,
  light: boolean,
): CanvasPattern | null {
  const even = light ? '#eaeaea' : '#262933'
  const odd = light ? '#d7d7d7' : '#1e212b'
  const size = Math.max(4, Math.min(24, Math.round(squarePx)))
  const key = `${size}:${even}:${odd}`
  if (cachedCheckerKey !== key || cachedCheckerCanvas === null) {
    const c = document.createElement('canvas')
    c.width = size * 2
    c.height = size * 2
    const cCtx = c.getContext('2d')
    if (!cCtx) return null
    cCtx.fillStyle = even
    cCtx.fillRect(0, 0, size, size)
    cCtx.fillRect(size, size, size, size)
    cCtx.fillStyle = odd
    cCtx.fillRect(size, 0, size, size)
    cCtx.fillRect(0, size, size, size)
    cachedCheckerKey = key
    cachedCheckerCanvas = c
  }
  return ctx.createPattern(cachedCheckerCanvas, 'repeat')
}

interface ViewportDrawItem {
  readonly col: number
  readonly row: number
  readonly stackOrder: number
  readonly zIndex: number
  readonly ySortKey: number
  readonly canvas: HTMLCanvasElement
  readonly dx: number
  readonly dy: number
  readonly drawW: number
  readonly drawH: number
  readonly isManualBase: boolean
}

export function drawTilemapViewport(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  options: TilemapViewportDrawOptions,
): { readonly minCol: number; readonly maxCol: number; readonly minRow: number; readonly maxRow: number } {
  const safeW = Math.max(1, Math.round(cssWidth))
  const safeH = Math.max(1, Math.round(cssHeight))
  const backing = computeBackingStoreSize(safeW, safeH, dpr)
  if (canvas.width !== backing.width) canvas.width = backing.width
  if (canvas.height !== backing.height) canvas.height = backing.height

  const ctx = canvas.getContext('2d')
  if (!ctx) return { minCol: 0, maxCol: -1, minRow: 0, maxRow: -1 }

  ctx.save()
  ctx.setTransform(backing.scaleX, 0, 0, backing.scaleY, 0, 0)
  ctx.clearRect(0, 0, safeW, safeH)
  ctx.imageSmoothingEnabled = false

  const { tilemap, doc, panX, panY, zoom } = options
  const cellW = tilemap.tileWidth * zoom
  const cellH = tilemap.tileHeight * zoom
  const mapW = tilemap.columns * cellW
  const mapH = tilemap.rows * cellH
  const snapPx = Number.isInteger(zoom)

  const checkerSize = Math.max(6, Math.min(16, Math.round(Math.min(cellW, cellH) / 2)))
  const pattern = getMapCheckerPattern(ctx, checkerSize, options.checkerLight)
  if (pattern) {
    ctx.save()
    ctx.translate(panX, panY)
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, mapW, mapH)
    ctx.restore()
  } else {
    ctx.fillStyle = options.checkerLight ? '#e5e7eb' : '#1f232e'
    ctx.fillRect(panX, panY, mapW, mapH)
  }

  const minCol = Math.max(0, Math.floor(-panX / cellW) - 1)
  const maxCol = Math.min(tilemap.columns - 1, Math.ceil((safeW - panX) / cellW) + 1)
  const minRow = Math.max(0, Math.floor(-panY / cellH) - 1)
  const maxRow = Math.min(tilemap.rows - 1, Math.ceil((safeH - panY) / cellH) + 1)

  let maxTileW = tilemap.tileWidth
  let maxTileH = tilemap.tileHeight
  if (doc.tilesets) {
    for (const ts of Object.values(doc.tilesets)) {
      if (ts.tileWidth > maxTileW) maxTileW = ts.tileWidth
      if (ts.tileHeight > maxTileH) maxTileH = ts.tileHeight
      if (ts.definitions) {
        for (const def of ts.definitions) {
          if (def.width > maxTileW) maxTileW = def.width
          if (def.height > maxTileH) maxTileH = def.height
        }
      }
    }
  }
  const overhangCols = Math.min(32, Math.max(0, Math.ceil(maxTileW / Math.max(1, tilemap.tileWidth)) - 1))
  const overhangRows = Math.min(32, Math.max(0, Math.ceil(maxTileH / Math.max(1, tilemap.tileHeight)) - 1))
  const renderMinCol = Math.max(0, minCol - overhangCols)
  const renderMaxCol = Math.min(tilemap.columns - 1, maxCol + overhangCols)
  const renderMinRow = Math.max(0, minRow - overhangRows)
  const renderMaxRow = Math.min(tilemap.rows - 1, maxRow + overhangRows)

  const resolveDrawGeometry = (
    stampCanvas: HTMLCanvasElement,
    cell: TilemapCellOverlay,
    effectiveTileId: string,
    col: number,
    row: number,
  ) => {
    const tileset = doc.tilesets?.[cell.tilesetId]
    const def = tileset ? findTileDefinitionInTileset(tileset, effectiveTileId) : null
    const effData = def ? resolveTileEffectiveData(def, cell.alternativeId) : null
    const { offsetX, offsetY } = resolveTilePlacementOffset(
      stampCanvas.width,
      stampCanvas.height,
      tilemap.tileWidth,
      tilemap.tileHeight,
      def?.anchor ?? getDefaultTileAnchor(tileset?.slicingMode),
    )
    const origin = effData?.renderingOrigin ?? { x: 0, y: 0 }
    const drawW = stampCanvas.width * zoom
    const drawH = stampCanvas.height * zoom
    const rawX = panX + col * cellW + (offsetX + origin.x) * zoom
    const rawY = panY + row * cellH + (offsetY + origin.y) * zoom
    const dx = snapPx ? Math.round(rawX) : rawX
    const dy = snapPx ? Math.round(rawY) : rawY
    return {
      dx,
      dy,
      drawW,
      drawH,
      zIndex: (cell.zIndex ?? 0) + (effData?.zIndex ?? 0),
      ySortKey: row * tilemap.tileHeight + (effData?.ySortOrigin ?? 0),
    }
  }

  const orderedLayers = tilemap.layers
    .map((layer, index) => ({ layer, index }))
    .filter(({ layer }) => layer.visible && layer.opacity > 0)
    .sort((a, b) => (a.layer.zIndex ?? 0) - (b.layer.zIndex ?? 0) || a.index - b.index)

  if (renderMaxCol >= renderMinCol && renderMaxRow >= renderMinRow) {
    for (const { layer } of orderedLayers) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100))
      ctx.imageSmoothingEnabled = false

      const items: ViewportDrawItem[] = []
      let needsSort = layer.ySortEnabled === true

      for (let row = renderMinRow; row <= renderMaxRow; row += 1) {
        for (let col = renderMinCol; col <= renderMaxCol; col += 1) {
          const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
          if (!cell) continue
          const stack = getTilemapCellStack(cell)
          for (let stackOrder = 0; stackOrder < stack.length; stackOrder += 1) {
            const overlay = stack[stackOrder]!
            const effectiveTileId =
              options.animationTimeMs !== undefined
                ? resolveAnimatedTileId(doc.tilesets?.[overlay.tilesetId], overlay.tileId, options.animationTimeMs)
                : overlay.tileId
            const stamp = resolveTileCanvas(
              doc,
              overlay.tilesetId,
              effectiveTileId,
              overlay.flipX,
              overlay.flipY,
              overlay.rotation,
              Boolean(overlay.transpose),
              overlay.alternativeId,
            )
            if (!stamp) continue
            const geom = resolveDrawGeometry(stamp.canvas, overlay, effectiveTileId, col, row)
            if (geom.zIndex !== 0) needsSort = true
            items.push({
              col,
              row,
              stackOrder,
              zIndex: geom.zIndex,
              ySortKey: geom.ySortKey,
              canvas: stamp.canvas,
              dx: geom.dx,
              dy: geom.dy,
              drawW: geom.drawW,
              drawH: geom.drawH,
              isManualBase: stackOrder === 0 && Boolean(cell.manualOverride),
            })
          }
        }
      }

      if (needsSort) {
        items.sort((a, b) => {
          if (a.zIndex !== b.zIndex) return a.zIndex - b.zIndex
          if (layer.ySortEnabled && a.ySortKey !== b.ySortKey) return a.ySortKey - b.ySortKey
          if (a.row !== b.row) return a.row - b.row
          if (a.col !== b.col) return a.col - b.col
          return a.stackOrder - b.stackOrder
        })
      }

      const showManualBadges =
        Boolean(options.highlightManualOverrides) && layer.id === tilemap.activeLayerId
      for (const item of items) {
        ctx.drawImage(item.canvas, item.dx, item.dy, item.drawW, item.drawH)
        if (showManualBadges && item.isManualBase) {
          const cellX = panX + item.col * cellW
          const cellY = panY + item.row * cellH
          ctx.fillStyle = '#f59e0b'
          ctx.fillRect(cellX + cellW - 5, cellY + 1, 4, 4)
        }
      }
      ctx.restore()
    }
  }

  // Live autotile / 9-slice / neighbor update placements preview
  if (options.previewPlacements && options.previewPlacements.length > 0) {
    ctx.save()
    ctx.imageSmoothingEnabled = false
    for (const p of options.previewPlacements) {
      if (p.col < 0 || p.row < 0 || p.col >= tilemap.columns || p.row >= tilemap.rows) continue
      const px = panX + p.col * cellW
      const py = panY + p.row * cellH
      if (p.cell === null) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)'
        ctx.fillRect(px, py, cellW, cellH)
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)'
        ctx.lineWidth = 1.5
        ctx.strokeRect(px + 0.5, py + 0.5, Math.max(1, cellW - 1), Math.max(1, cellH - 1))
        continue
      }
      const stack = getTilemapCellStack(p.cell)
      for (const overlay of stack) {
        const stamp = resolveTileCanvas(
          doc,
          overlay.tilesetId,
          overlay.tileId,
          overlay.flipX,
          overlay.flipY,
          overlay.rotation,
          Boolean(overlay.transpose),
          overlay.alternativeId,
        )
        if (!stamp) continue
        const geom = resolveDrawGeometry(stamp.canvas, overlay, overlay.tileId, p.col, p.row)
        ctx.globalAlpha = 0.72
        ctx.drawImage(stamp.canvas, geom.dx, geom.dy, geom.drawW, geom.drawH)
      }
      ctx.globalAlpha = 1
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)'
      ctx.lineWidth = 1
      ctx.strokeRect(px + 0.5, py + 0.5, Math.max(1, cellW - 1), Math.max(1, cellH - 1))
    }
    ctx.restore()
  }

  // Move / Paste ghost preview
  if (options.moveGhost) {
    const ghost = options.moveGhost
    ctx.save()
    ctx.globalAlpha = 0.78
    ctx.imageSmoothingEnabled = false
    for (let dy = 0; dy < ghost.heightRows; dy += 1) {
      for (let dx = 0; dx < ghost.widthCols; dx += 1) {
        const cell = ghost.cells[dy * ghost.widthCols + dx]
        if (!cell) continue
        const col = ghost.col + dx
        const row = ghost.row + dy
        if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
        for (const overlay of getTilemapCellStack(cell)) {
          const stamp = resolveTileCanvas(
            doc,
            overlay.tilesetId,
            overlay.tileId,
            overlay.flipX,
            overlay.flipY,
            overlay.rotation,
            Boolean(overlay.transpose),
            overlay.alternativeId,
          )
          if (!stamp) continue
          const geom = resolveDrawGeometry(stamp.canvas, overlay, overlay.tileId, col, row)
          ctx.drawImage(stamp.canvas, geom.dx, geom.dy, geom.drawW, geom.drawH)
        }
      }
    }
    ctx.restore()
  }

  if (options.pasteGhost) {
    const pg = options.pasteGhost
    ctx.save()
    ctx.globalAlpha = 0.72
    ctx.imageSmoothingEnabled = false
    for (let dy = 0; dy < pg.clipboard.heightRows; dy += 1) {
      for (let dx = 0; dx < pg.clipboard.widthCols; dx += 1) {
        const cell = pg.clipboard.cells[dy * pg.clipboard.widthCols + dx]
        if (!cell) continue
        const col = pg.col + dx
        const row = pg.row + dy
        if (col < 0 || row < 0 || col >= tilemap.columns || row >= tilemap.rows) continue
        for (const overlay of getTilemapCellStack(cell)) {
          const stamp = resolveTileCanvas(
            doc,
            overlay.tilesetId,
            overlay.tileId,
            overlay.flipX,
            overlay.flipY,
            overlay.rotation,
            Boolean(overlay.transpose),
            overlay.alternativeId,
          )
          if (!stamp) continue
          const geom = resolveDrawGeometry(stamp.canvas, overlay, overlay.tileId, col, row)
          ctx.drawImage(stamp.canvas, geom.dx, geom.dy, geom.drawW, geom.drawH)
        }
      }
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(
      panX + pg.col * cellW,
      panY + pg.row * cellH,
      pg.clipboard.widthCols * cellW,
      pg.clipboard.heightRows * cellH,
    )
    ctx.restore()
  }

  // Hover stamp preview
  if (
    options.hoverCell &&
    options.hoverCell.col >= 0 &&
    options.hoverCell.row >= 0 &&
    options.hoverCell.col < tilemap.columns &&
    options.hoverCell.row < tilemap.rows
  ) {
    const hx = panX + options.hoverCell.col * cellW
    const hy = panY + options.hoverCell.row * cellH
    let stampGeom: { dx: number; dy: number; drawW: number; drawH: number } | null = null
    const previewTs = options.previewStamp ? doc.tilesets?.[options.previewStamp.tilesetId] : undefined
    const previewDef =
      previewTs && options.previewStamp
        ? findTileDefinitionInTileset(previewTs, options.previewStamp.tileId)
        : null
    if (options.previewStamp) {
      const stamp = resolveTileCanvas(
        doc,
        options.previewStamp.tilesetId,
        options.previewStamp.tileId,
        options.previewStamp.flipX,
        options.previewStamp.flipY,
        options.previewStamp.rotation,
        Boolean(options.previewStamp.transpose),
        options.previewStamp.alternativeId,
      )
      if (stamp) {
        stampGeom = resolveDrawGeometry(
          stamp.canvas,
          options.previewStamp,
          options.previewStamp.tileId,
          options.hoverCell.col,
          options.hoverCell.row,
        )
        ctx.save()
        ctx.globalAlpha = 0.6
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(stamp.canvas, stampGeom.dx, stampGeom.dy, stampGeom.drawW, stampGeom.drawH)
        ctx.restore()
      }
    }
    ctx.save()
    if (
      stampGeom &&
      (Math.abs(stampGeom.drawW - cellW) > 0.5 || Math.abs(stampGeom.drawH - cellH) > 0.5)
    ) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.strokeRect(
        stampGeom.dx + 0.5,
        stampGeom.dy + 0.5,
        Math.max(1, stampGeom.drawW - 1),
        Math.max(1, stampGeom.drawH - 1),
      )
      ctx.setLineDash([])
    }
    const spanCols = Math.max(1, previewDef?.cellSpan?.cols ?? 1)
    const spanRows = Math.max(1, previewDef?.cellSpan?.rows ?? 1)
    if (spanCols > 1 || spanRows > 1) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)'
      ctx.lineWidth = 1.25
      ctx.setLineDash([3, 3])
      ctx.strokeRect(
        hx + 0.5,
        hy + 0.5,
        Math.max(1, spanCols * cellW - 1),
        Math.max(1, spanRows * cellH - 1),
      )
      ctx.setLineDash([])
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(hx + 0.5, hy + 0.5, Math.max(1, cellW - 1), Math.max(1, cellH - 1))
    ctx.restore()
  }

  // Crisp tile grid overlay (culled to visible range)
  if (options.showGrid) {
    const customCfg = options.gridConfig ? normalizeGridConfig(options.gridConfig) : null
    const useUnified =
      customCfg !== null &&
      (customCfg.type !== 'square' ||
        customCfg.spacingX > 0 ||
        customCfg.spacingY > 0 ||
        customCfg.offsetX !== 0 ||
        customCfg.offsetY !== 0 ||
        customCfg.originX !== 0 ||
        customCfg.originY !== 0 ||
        customCfg.rotationDeg !== 0 ||
        Math.abs(customCfg.lineThickness - 1) > 0.05 ||
        customCfg.color.toLowerCase() !== DEFAULT_GRID_CONFIG.color.toLowerCase() ||
        customCfg.opacity !== DEFAULT_GRID_CONFIG.opacity)

    if (useUnified && customCfg) {
      const mapDocW = tilemap.columns * tilemap.tileWidth
      const mapDocH = tilemap.rows * tilemap.tileHeight
      const effectiveCfg: GridConfig = normalizeGridConfig({
        ...customCfg,
        visible: true,
        cellWidth:
          customCfg.type === 'square' || customCfg.type === 'isometric' || customCfg.type === 'diamond'
            ? tilemap.tileWidth
            : customCfg.cellWidth,
        cellHeight:
          customCfg.type === 'square' || customCfg.type === 'diamond'
            ? tilemap.tileHeight
            : customCfg.cellHeight,
      })
      drawUnifiedGridOverlay(ctx, effectiveCfg, {
        docWidth: mapDocW,
        docHeight: mapDocH,
        zoom,
        originScreenX: panX,
        originScreenY: panY,
        visibleBounds: {
          minX: Math.max(0, -panX / zoom),
          minY: Math.max(0, -panY / zoom),
          maxX: Math.min(mapDocW, (safeW - panX) / zoom),
          maxY: Math.min(mapDocH, (safeH - panY) / zoom),
        },
        clipToDocument: true,
      })
    } else if (cellW >= 6 && cellH >= 6 && maxCol >= minCol && maxRow >= minRow) {
      ctx.save()
      ctx.strokeStyle = options.checkerLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)'
      ctx.lineWidth = 1
      ctx.beginPath()
      const yStart = panY + minRow * cellH
      const yEnd = panY + (maxRow + 1) * cellH
      for (let col = minCol; col <= maxCol + 1; col += 1) {
        const x = Math.round(panX + col * cellW) + 0.5
        ctx.moveTo(x, yStart)
        ctx.lineTo(x, yEnd)
      }
      const xStart = panX + minCol * cellW
      const xEnd = panX + (maxCol + 1) * cellW
      for (let row = minRow; row <= maxRow + 1; row += 1) {
        const y = Math.round(panY + row * cellH) + 0.5
        ctx.moveTo(xStart, y)
        ctx.lineTo(xEnd, y)
      }
      ctx.stroke()
      ctx.restore()
    }
  }

  // Map outer border
  ctx.save()
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(Math.round(panX) + 0.5, Math.round(panY) + 0.5, mapW, mapH)
  ctx.restore()

  // Rect fill preview marquee
  if (options.rectPreview) {
    const r = options.rectPreview
    ctx.save()
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)'
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)'
    ctx.lineWidth = 1.5
    ctx.fillRect(panX + r.col * cellW, panY + r.row * cellH, r.width * cellW, r.height * cellH)
    ctx.strokeRect(panX + r.col * cellW, panY + r.row * cellH, r.width * cellW, r.height * cellH)
    ctx.restore()
  }

  // Active Tilemap selection marquee
  if (options.selection) {
    const sel = options.selection
    ctx.save()
    ctx.fillStyle = 'rgba(99, 102, 241, 0.14)'
    ctx.fillRect(panX + sel.col * cellW, panY + sel.row * cellH, sel.width * cellW, sel.height * cellH)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.5
    ctx.setLineDash([4, 3])
    ctx.strokeRect(
      panX + sel.col * cellW + 0.5,
      panY + sel.row * cellH + 0.5,
      sel.width * cellW - 1,
      sel.height * cellH - 1,
    )
    ctx.strokeStyle = '#0f172a'
    ctx.lineDashOffset = 3.5
    ctx.strokeRect(
      panX + sel.col * cellW + 0.5,
      panY + sel.row * cellH + 0.5,
      sel.width * cellW - 1,
      sel.height * cellH - 1,
    )
    ctx.restore()
  }

  ctx.restore()
  return { minCol, maxCol, minRow, maxRow }
}
