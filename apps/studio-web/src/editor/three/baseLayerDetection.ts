import type { Id, ProjectDocument } from '@pxlb/document'
import { compositeDocument, isLayerEffectivelyVisible } from '../model'

export function buildIsolatedLayerPixels(
  doc: ProjectDocument,
  frameId: Id,
  layerId: Id,
): Uint8ClampedArray | null {
  const layer = doc.layers[layerId]
  if (!layer || !isLayerEffectivelyVisible(doc, layerId) || layer.opacity <= 0) return null
  const keep = new Set<Id>([layerId])
  let cur = layer
  while (cur.parentId !== null) {
    keep.add(cur.parentId)
    const p = doc.layers[cur.parentId]
    if (!p) break
    cur = p
  }
  const nextLayers: Record<Id, (typeof doc.layers)[Id]> = { ...doc.layers }
  for (const [id, node] of Object.entries(doc.layers)) {
    nextLayers[id] = { ...node, visible: keep.has(id) }
  }
  return compositeDocument({ ...doc, layers: nextLayers }, frameId)
}

export function isUniformFullCanvasBaseLayer(
  doc: ProjectDocument,
  frameId: Id,
): boolean {
  if (doc.rootLayerIds.length <= 1) return false
  const baseId = doc.rootLayerIds[0]
  if (!baseId) return false
  const basePx = buildIsolatedLayerPixels(doc, frameId, baseId)
  if (!basePx) return false
  const { width, height } = doc.canvas
  const r0 = basePx[0] ?? 0
  const g0 = basePx[1] ?? 0
  const b0 = basePx[2] ?? 0
  const a0 = basePx[3] ?? 0
  if (a0 < 240) return false
  for (let i = 0; i < width * height * 4; i += 4) {
    if (
      Math.abs((basePx[i] ?? 0) - r0) > 2 ||
      Math.abs((basePx[i + 1] ?? 0) - g0) > 2 ||
      Math.abs((basePx[i + 2] ?? 0) - b0) > 2 ||
      Math.abs((basePx[i + 3] ?? 0) - a0) > 2
    ) {
      return false
    }
  }
  const nextLayers = { ...doc.layers, [baseId]: { ...doc.layers[baseId]!, visible: false } }
  const upperPx = compositeDocument({ ...doc, layers: nextLayers }, frameId)
  for (let i = 3; i < upperPx.length; i += 4) {
    if ((upperPx[i] ?? 0) >= 16) return true
  }
  return false
}
