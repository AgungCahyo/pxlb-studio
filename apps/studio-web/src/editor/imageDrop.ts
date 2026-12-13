import {
  addLayer,
  findCel,
  setCelBuffer,
  type Id,
  type ProjectDocument,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  readRgbaPixel,
  writePaletteIndex,
  writeRgbaPixel,
} from '@pxlb/engine'
import { CANVAS_MIN_EDGE, currentMaxCanvasEdge } from './canvasLimits'
import {
  createEditorDocument,
  isBaseLayer,
  nearestPaletteIndexForRgb,
  resolveColorIndex,
  rgbToHex,
  type EditorSnapshot,
} from './model'

export function quantizeRgbaIntoCel(
  doc: ProjectDocument,
  layerId: Id,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  frameId: Id = doc.activeFrameId,
): ProjectDocument {
  const cel = findCel(doc, layerId, frameId)
  if (cel === null) return doc
  const working = createWorkingFromImmutable(cel.buffer)

  if (cel.buffer.kind === 'rgba8') {
    const baseLayer = isBaseLayer(doc, layerId)
    for (let i = 0; i < width * height; i += 1) {
      const off = i * 4
      const a = rgba[off + 3] ?? 0
      if (a === 0) continue
      const r = rgba[off] ?? 0
      const g = rgba[off + 1] ?? 0
      const b = rgba[off + 2] ?? 0
      if (baseLayer && a < 255) {
        const dst = readRgbaPixel(working, i)
        const srcA = a / 255
        const invA = 1 - srcA
        writeRgbaPixel(working, i, {
          r: Math.round(r * srcA + dst.r * invA),
          g: Math.round(g * srcA + dst.g * invA),
          b: Math.round(b * srcA + dst.b * invA),
          a: 255,
        })
      } else {
        writeRgbaPixel(working, i, { r, g, b, a })
      }
    }
    return setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
  }

  if (cel.buffer.kind !== 'indexed8') return doc
  let nextDoc = doc
  const minPaletteIndex = isBaseLayer(doc, layerId) ? 0 : 1

  for (let i = 0; i < width * height; i += 1) {
    const off = i * 4
    const a = rgba[off + 3] ?? 0
    if (a < 128) continue
    const r = rgba[off] ?? 0
    const g = rgba[off + 1] ?? 0
    const b = rgba[off + 2] ?? 0
    const hex = rgbToHex(r, g, b)
    const resolved = resolveColorIndex(nextDoc, hex, minPaletteIndex)
    let idx: number
    if (resolved !== null) {
      nextDoc = resolved.document
      idx = resolved.index
    } else {
      idx = nearestPaletteIndexForRgb(nextDoc.palette, r, g, b)
    }
    writePaletteIndex(working, i, idx, nextDoc.palette)
  }

  return setCelBuffer(nextDoc, cel.id, commitWorkingBuffer(working))
}

async function loadImageElementFromFile(file: File): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Failed to decode dropped image'))
      img.src = url
    })
    return img
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function importImageFileAsLayer(
  doc: ProjectDocument,
  file: File,
): Promise<{ document: ProjectDocument; layerId: Id } | null> {
  const img = await loadImageElementFromFile(file)
  if (img === null || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null

  const { width, height } = doc.canvas
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx === null) return null

  ctx.imageSmoothingEnabled = false
  const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight)
  const drawW = Math.max(1, Math.round(img.naturalWidth * scale))
  const drawH = Math.max(1, Math.round(img.naturalHeight * scale))
  const ox = Math.floor((width - drawW) / 2)
  const oy = Math.floor((height - drawH) / 2)
  ctx.drawImage(img, ox, oy, drawW, drawH)

  const imageData = ctx.getImageData(0, 0, width, height).data
  const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Dropped Image'
  const withLayer = addLayer(doc, { name: `Ref: ${cleanName}`, kind: 'raster' })
  const newLayerId = withLayer.rootLayerIds[withLayer.rootLayerIds.length - 1]
  if (newLayerId === undefined) return null

  const populated = quantizeRgbaIntoCel(withLayer, newLayerId, imageData, width, height)
  return { document: populated, layerId: newLayerId }
}

export async function createDocumentFromImageFile(file: File): Promise<EditorSnapshot | null> {
  const img = await loadImageElementFromFile(file)
  if (img === null || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null

  const maxDim = currentMaxCanvasEdge()
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.max(CANVAS_MIN_EDGE, Math.min(maxDim, Math.round(img.naturalWidth * scale)))
  const height = Math.max(CANVAS_MIN_EDGE, Math.min(maxDim, Math.round(img.naturalHeight * scale)))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx === null) return null
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img, 0, 0, width, height)

  const imageData = ctx.getImageData(0, 0, width, height).data
  const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Imported Artwork'
  const snapshot = createEditorDocument(width, height, cleanName)
  const populated = quantizeRgbaIntoCel(
    snapshot.document,
    snapshot.activeLayerId,
    imageData,
    width,
    height,
  )
  return { document: populated, activeLayerId: snapshot.activeLayerId }
}

export function extractDroppedImageFiles(dataTransfer: DataTransfer | null): File[] {
  if (dataTransfer === null || dataTransfer.files.length === 0) return []
  return [...dataTransfer.files].filter(
    (file) =>
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name),
  )
}
