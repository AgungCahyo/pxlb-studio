import {
  TILEMAP_CHUNK_SIZE,
  decodeTilePixelMask,
  ensureDocHasTilemap,
  getDefaultTileAnchor,
  getTilemapCellStack,
  normalizeTileRotation,
  resolveTileDefinitionSourceAssetId,
  resolveTileEffectiveData,
  resolveTilePlacementOffset,
  type Id,
  type ProjectDocument,
  type TileRotation,
  type TilemapCellOverlay,
  type TilesetAsset,
  type TilesetSourceAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { parseHexRgbColor } from './masks'

export interface DecodedTileSourceRgba {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
}

export interface ResolvedTilePixels {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
  readonly missing: boolean
}

export type TileSourceRgbaLookup = (source: TilesetSourceAsset) => DecodedTileSourceRgba | null
export type LegacyTileRgbaLookup = (
  doc: ProjectDocument,
  tileset: TilesetAsset,
  tileId: Id,
) => ResolvedTilePixels | null

export function extractTileRgbaFromSource(
  sourceRgba: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  transparentColor?: string | null,
  pixelMask?: Uint8Array | null,
): Uint8ClampedArray {
  const tw = Math.max(1, Math.round(rect.width))
  const th = Math.max(1, Math.round(rect.height))
  const out = new Uint8ClampedArray(tw * th * 4)
  const target = parseHexRgbColor(transparentColor)

  for (let y = 0; y < th; y += 1) {
    const sy = rect.y + y
    if (sy < 0 || sy >= sourceHeight) continue
    for (let x = 0; x < tw; x += 1) {
      if (pixelMask && (pixelMask[y * tw + x] ?? 0) === 0) continue
      const sx = rect.x + x
      if (sx < 0 || sx >= sourceWidth) continue
      const srcOff = (sy * sourceWidth + sx) * 4
      const a = sourceRgba[srcOff + 3] ?? 0
      if (a === 0) continue
      const r = sourceRgba[srcOff] ?? 0
      const g = sourceRgba[srcOff + 1] ?? 0
      const b = sourceRgba[srcOff + 2] ?? 0
      if (target && r === target.r && g === target.g && b === target.b) continue
      const dstOff = (y * tw + x) * 4
      out[dstOff] = r
      out[dstOff + 1] = g
      out[dstOff + 2] = b
      out[dstOff + 3] = a
    }
  }
  return out
}

/**
 * Exact D4 pixel transform in screen space:
 * local (x, y) -> optional transpose (swap x/y) -> flipX/flipY -> clockwise rotation `rotation`.
 */
export function applyTileTransformRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  flipX: boolean,
  flipY: boolean,
  rotation: TileRotation,
  transpose = false,
): { readonly width: number; readonly height: number; readonly pixels: Uint8ClampedArray } {
  const rot = normalizeTileRotation(rotation)
  if (!transpose && !flipX && !flipY && rot === 0) {
    return { width, height, pixels: src }
  }
  const baseW = transpose ? height : width
  const baseH = transpose ? width : height
  const outWidth = rot === 90 || rot === 270 ? baseH : baseW
  const outHeight = rot === 90 || rot === 270 ? baseW : baseH
  const out = new Uint8ClampedArray(outWidth * outHeight * 4)

  for (let sy = 0; sy < height; sy += 1) {
    for (let sx = 0; sx < width; sx += 1) {
      const tx = transpose ? sy : sx
      const ty = transpose ? sx : sy
      const fxX = flipX ? baseW - 1 - tx : tx
      const fxY = flipY ? baseH - 1 - ty : ty
      let dx: number
      let dy: number
      if (rot === 0) {
        dx = fxX
        dy = fxY
      } else if (rot === 90) {
        dx = baseH - 1 - fxY
        dy = fxX
      } else if (rot === 180) {
        dx = baseW - 1 - fxX
        dy = baseH - 1 - fxY
      } else {
        dx = fxY
        dy = baseW - 1 - fxX
      }
      const srcOff = (sy * width + sx) * 4
      const dstOff = (dy * outWidth + dx) * 4
      out[dstOff] = src[srcOff] ?? 0
      out[dstOff + 1] = src[srcOff + 1] ?? 0
      out[dstOff + 2] = src[srcOff + 2] ?? 0
      out[dstOff + 3] = src[srcOff + 3] ?? 0
    }
  }

  return { width: outWidth, height: outHeight, pixels: out }
}

export function applyTileModulateRgba(
  pixels: Uint8ClampedArray,
  modulateHex: string | undefined,
): Uint8ClampedArray {
  if (!modulateHex) return pixels
  const mod = parseHexRgbColor(modulateHex)
  if (!mod) return pixels
  if (mod.r === 255 && mod.g === 255 && mod.b === 255 && mod.a === 255) return pixels
  const out = new Uint8ClampedArray(pixels.length)
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3] ?? 0
    if (a === 0) continue
    out[i] = Math.round(((pixels[i] ?? 0) * mod.r) / 255)
    out[i + 1] = Math.round(((pixels[i + 1] ?? 0) * mod.g) / 255)
    out[i + 2] = Math.round(((pixels[i + 2] ?? 0) * mod.b) / 255)
    out[i + 3] = Math.round((a * mod.a) / 255)
  }
  return out
}

export function createMissingTileRgba(width: number, height: number): Uint8ClampedArray {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const out = new Uint8ClampedArray(w * h * 4)
  const cell = Math.max(2, Math.floor(Math.min(w, h) / 4))
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const off = (y * w + x) * 4
      const border = x === 0 || y === 0 || x === w - 1 || y === h - 1
      if (border) {
        out[off] = 229
        out[off + 1] = 72
        out[off + 2] = 77
        out[off + 3] = 230
        continue
      }
      const checker = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0
      if (checker) {
        out[off] = 180
        out[off + 1] = 56
        out[off + 2] = 94
        out[off + 3] = 175
      } else {
        out[off] = 44
        out[off + 1] = 28
        out[off + 2] = 48
        out[off + 3] = 175
      }
    }
  }
  return out
}

export function resolveAnimatedTileId(
  tileset: TilesetAsset | null | undefined,
  tileId: Id,
  elapsedMs: number,
): Id {
  const def = tileset?.definitions?.find((d) => d.id === tileId)
  const frames = def?.animation
  if (!frames || frames.length === 0) return tileId
  let totalDuration = 0
  for (const frame of frames) {
    totalDuration += Math.max(1, Math.round(Number.isFinite(frame.durationMs) ? frame.durationMs : 1))
  }
  if (totalDuration <= 0) return frames[0]!.tileId
  const mod = ((Math.floor(Math.max(0, elapsedMs)) % totalDuration) + totalDuration) % totalDuration
  let acc = 0
  for (const frame of frames) {
    const dur = Math.max(1, Math.round(Number.isFinite(frame.durationMs) ? frame.durationMs : 1))
    acc += dur
    if (mod < acc) return frame.tileId
  }
  return frames[frames.length - 1]!.tileId
}

export function resolveEffectiveTilePixels(
  doc: ProjectDocument,
  cell: Pick<
    TilemapCellOverlay,
    'tilesetId' | 'tileId' | 'flipX' | 'flipY' | 'rotation' | 'transpose' | 'alternativeId'
  >,
  sourceLookup: TileSourceRgbaLookup,
  legacyLookup?: LegacyTileRgbaLookup,
): ResolvedTilePixels {
  const tileset = doc.tilesets?.[cell.tilesetId]
  const fallbackW = Math.max(1, tileset?.tileWidth ?? doc.tilemap?.tileWidth ?? 16)
  const fallbackH = Math.max(1, tileset?.tileHeight ?? doc.tilemap?.tileHeight ?? 16)

  if (!tileset) {
    return {
      width: fallbackW,
      height: fallbackH,
      pixels: createMissingTileRgba(fallbackW, fallbackH),
      missing: true,
    }
  }

  const def: TilesetTileDefinition | undefined = tileset.definitions?.find(
    (d) => d.id === cell.tileId,
  )
  const sourceAssetId = resolveTileDefinitionSourceAssetId(tileset, def)
  const source = sourceAssetId ? doc.tilesetSources?.[sourceAssetId] : undefined

  let base: ResolvedTilePixels | null = null
  if (def && source) {
    const decoded = sourceLookup(source)
    if (decoded) {
      const pixelMask = def.maskBase64
        ? decodeTilePixelMask(def.maskBase64, def.width, def.height)
        : null
      const cropped = extractTileRgbaFromSource(
        decoded.pixels,
        decoded.width,
        decoded.height,
        def,
        tileset.transparentColor,
        pixelMask,
      )
      base = { width: def.width, height: def.height, pixels: cropped, missing: false }
    }
  }

  if (base === null && legacyLookup) {
    const legacy = legacyLookup(doc, tileset, cell.tileId)
    if (legacy) {
      base = legacy
    } else if (def?.legacyTileIndex !== undefined) {
      base = legacyLookup(doc, tileset, `legacy-${def.legacyTileIndex}`)
    }
  }

  if (base === null) {
    const missingW = def?.width ?? fallbackW
    const missingH = def?.height ?? fallbackH
    return {
      width: missingW,
      height: missingH,
      pixels: createMissingTileRgba(missingW, missingH),
      missing: true,
    }
  }

  const effData = def ? resolveTileEffectiveData(def, cell.alternativeId) : null
  const altTransformed =
    effData &&
    (effData.flipX || effData.flipY || effData.transpose || effData.rotation !== 0)
      ? applyTileTransformRgba(
          base.pixels,
          base.width,
          base.height,
          effData.flipX,
          effData.flipY,
          effData.rotation,
          effData.transpose,
        )
      : { width: base.width, height: base.height, pixels: base.pixels }

  const modulatedPixels =
    effData?.modulate !== undefined
      ? applyTileModulateRgba(altTransformed.pixels, effData.modulate)
      : altTransformed.pixels

  const cellTransformed = applyTileTransformRgba(
    modulatedPixels,
    altTransformed.width,
    altTransformed.height,
    cell.flipX,
    cell.flipY,
    cell.rotation,
    Boolean(cell.transpose),
  )

  return {
    width: cellTransformed.width,
    height: cellTransformed.height,
    pixels: cellTransformed.pixels,
    missing: false,
  }
}

interface CompositeDrawItem {
  readonly col: number
  readonly row: number
  readonly stackOrder: number
  readonly zIndex: number
  readonly ySortKey: number
  readonly destX: number
  readonly destY: number
  readonly tile: ResolvedTilePixels
}

export function renderTilemapCompositeRgba(
  doc: ProjectDocument,
  options: {
    readonly sourceLookup: TileSourceRgbaLookup
    readonly legacyLookup?: LegacyTileRgbaLookup
    readonly animationTimeMs?: number
  },
): {
  readonly pixels: Uint8ClampedArray
  readonly width: number
  readonly height: number
} {
  const tilemap = ensureDocHasTilemap(doc)
  const width = Math.max(1, tilemap.columns * tilemap.tileWidth)
  const height = Math.max(1, tilemap.rows * tilemap.tileHeight)
  const out = new Uint8ClampedArray(width * height * 4)
  const chunkSize = tilemap.chunkSize ?? TILEMAP_CHUNK_SIZE

  const orderedLayers = tilemap.layers
    .map((layer, index) => ({ layer, index }))
    .filter(({ layer }) => layer.visible && layer.opacity > 0)
    .sort((a, b) => (a.layer.zIndex ?? 0) - (b.layer.zIndex ?? 0) || a.index - b.index)

  for (const { layer } of orderedLayers) {
    const layerAlpha = Math.max(0, Math.min(1, layer.opacity / 100))
    const drawItems: CompositeDrawItem[] = []
    let needsSort = layer.ySortEnabled === true

    for (const chunk of Object.values(layer.chunks)) {
      const baseCol = chunk.cx * chunkSize
      const baseRow = chunk.cy * chunkSize
      for (let ly = 0; ly < chunkSize; ly += 1) {
        const row = baseRow + ly
        if (row < 0 || row >= tilemap.rows) continue
        for (let lx = 0; lx < chunkSize; lx += 1) {
          const col = baseCol + lx
          if (col < 0 || col >= tilemap.columns) continue
          const slot = chunk.indices[ly * chunkSize + lx] ?? 0
          if (slot <= 0) continue
          const cell = chunk.palette[slot - 1]
          if (!cell) continue

          const stack = getTilemapCellStack(cell)
          for (let stackOrder = 0; stackOrder < stack.length; stackOrder += 1) {
            const overlay = stack[stackOrder]!
            const tileset = doc.tilesets?.[overlay.tilesetId]
            const effectiveTileId =
              options.animationTimeMs !== undefined
                ? resolveAnimatedTileId(tileset, overlay.tileId, options.animationTimeMs)
                : overlay.tileId
            const def = tileset?.definitions?.find((d) => d.id === effectiveTileId) ?? null
            const effData = def ? resolveTileEffectiveData(def, overlay.alternativeId) : null
            const tile = resolveEffectiveTilePixels(
              doc,
              {
                tilesetId: overlay.tilesetId,
                tileId: effectiveTileId,
                flipX: overlay.flipX,
                flipY: overlay.flipY,
                rotation: overlay.rotation,
                ...(overlay.transpose ? { transpose: overlay.transpose } : {}),
                ...(overlay.alternativeId !== undefined
                  ? { alternativeId: overlay.alternativeId }
                  : {}),
              },
              options.sourceLookup,
              options.legacyLookup,
            )
            const { offsetX, offsetY } = resolveTilePlacementOffset(
              tile.width,
              tile.height,
              tilemap.tileWidth,
              tilemap.tileHeight,
              def?.anchor ?? getDefaultTileAnchor(tileset?.slicingMode),
            )
            const origin = effData?.renderingOrigin ?? { x: 0, y: 0 }
            const destX = Math.round(col * tilemap.tileWidth + offsetX + origin.x)
            const destY = Math.round(row * tilemap.tileHeight + offsetY + origin.y)
            const itemZIndex = (overlay.zIndex ?? 0) + (effData?.zIndex ?? 0)
            if (itemZIndex !== 0) needsSort = true
            const ySortKey = row * tilemap.tileHeight + (effData?.ySortOrigin ?? 0)

            drawItems.push({
              col,
              row,
              stackOrder,
              zIndex: itemZIndex,
              ySortKey,
              destX,
              destY,
              tile,
            })
          }
        }
      }
    }

    if (needsSort) {
      drawItems.sort((a, b) => {
        if (a.zIndex !== b.zIndex) return a.zIndex - b.zIndex
        if (layer.ySortEnabled && a.ySortKey !== b.ySortKey) return a.ySortKey - b.ySortKey
        if (a.row !== b.row) return a.row - b.row
        if (a.col !== b.col) return a.col - b.col
        return a.stackOrder - b.stackOrder
      })
    } else {
      drawItems.sort((a, b) => {
        if (a.row !== b.row) return a.row - b.row
        if (a.col !== b.col) return a.col - b.col
        return a.stackOrder - b.stackOrder
      })
    }

    for (const item of drawItems) {
      const { destX, destY, tile } = item
      for (let py = 0; py < tile.height; py += 1) {
        const gy = destY + py
        if (gy < 0 || gy >= height) continue
        for (let px = 0; px < tile.width; px += 1) {
          const gx = destX + px
          if (gx < 0 || gx >= width) continue
          const srcOff = (py * tile.width + px) * 4
          const srcA = ((tile.pixels[srcOff + 3] ?? 0) / 255) * layerAlpha
          if (srcA <= 0) continue
          const dstOff = (gy * width + gx) * 4
          const dstA = (out[dstOff + 3] ?? 0) / 255
          const outA = srcA + dstA * (1 - srcA)
          if (outA <= 0) continue
          const sr = tile.pixels[srcOff] ?? 0
          const sg = tile.pixels[srcOff + 1] ?? 0
          const sb = tile.pixels[srcOff + 2] ?? 0
          const dr = out[dstOff] ?? 0
          const dg = out[dstOff + 1] ?? 0
          const db = out[dstOff + 2] ?? 0
          out[dstOff] = Math.round((sr * srcA + dr * dstA * (1 - srcA)) / outA)
          out[dstOff + 1] = Math.round((sg * srcA + dg * dstA * (1 - srcA)) / outA)
          out[dstOff + 2] = Math.round((sb * srcA + db * dstA * (1 - srcA)) / outA)
          out[dstOff + 3] = Math.round(outA * 255)
        }
      }
    }
  }

  return { pixels: out, width, height }
}
