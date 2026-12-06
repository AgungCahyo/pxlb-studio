/** Pixquare canvas-size tiers, keyed by approximate device RAM in GB. */
const RAM_TIERS: readonly { readonly belowGb: number; readonly edge: number }[] = [
  { belowGb: 1.5, edge: 800 },
  { belowGb: 2.5, edge: 1200 },
  { belowGb: 3.5, edge: 1500 },
  { belowGb: 4.5, edge: 1800 },
  { belowGb: 6.5, edge: 2000 },
  { belowGb: 8.5, edge: 2500 },
]

export const CANVAS_MIN_EDGE = 8
export const CANVAS_MAX_EDGE_CEILING = 3000

/** Size read from an imported file. Values above the document ceiling throw instead of clipping. */
export function importedCanvasEdge(raw: number): number {
  if (!Number.isFinite(raw) || raw > CANVAS_MAX_EDGE_CEILING) {
    throw new Error(`Canvas is ${raw}px. The limit is ${CANVAS_MAX_EDGE_CEILING}px.`)
  }
  return Math.max(CANVAS_MIN_EDGE, Math.floor(raw))
}
/** Used when the browser does not expose navigator.deviceMemory. */
export const FALLBACK_DEVICE_RAM_GB = 4

export function maxCanvasEdgeForRamGb(ramGb: number): number {
  if (!Number.isFinite(ramGb) || ramGb <= 0) return maxCanvasEdgeForRamGb(FALLBACK_DEVICE_RAM_GB)
  for (const tier of RAM_TIERS) {
    if (ramGb < tier.belowGb) return tier.edge
  }
  return CANVAS_MAX_EDGE_CEILING
}

export function readDeviceRamGb(deviceMemoryGb?: number): number {
  if (typeof deviceMemoryGb === 'number' && Number.isFinite(deviceMemoryGb) && deviceMemoryGb > 0) {
    return deviceMemoryGb
  }
  if (typeof navigator !== 'undefined') {
    const reported = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    if (typeof reported === 'number' && Number.isFinite(reported) && reported > 0) return reported
  }
  return FALLBACK_DEVICE_RAM_GB
}

export function currentMaxCanvasEdge(deviceMemoryGb?: number): number {
  return maxCanvasEdgeForRamGb(readDeviceRamGb(deviceMemoryGb))
}

export function canvasSizeWithinLimit(width: number, height: number, maxEdge: number): boolean {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= CANVAS_MIN_EDGE &&
    height >= CANVAS_MIN_EDGE &&
    width <= maxEdge &&
    height <= maxEdge
  )
}

import { translateActive } from './locale'

export function canvasLimitMessage(maxEdge: number): string {
  return translateActive('limits.canvas', { min: CANVAS_MIN_EDGE, max: maxEdge })
}

/** Pixquare cel budget: width * height * 4 * layers * frames must stay under this share of RAM. */
export const CEL_MEMORY_BUDGET_FRACTION = 0.1
export const CEL_LIMIT_MESSAGE = 'Cel memory limit reached for this device'

export function celLimitMessage(): string {
  return translateActive('limits.cel')
}

export function deviceRamBytes(ramGb?: number): number {
  return readDeviceRamGb(ramGb) * 1024 * 1024 * 1024
}

export function celMemoryBytes(
  width: number,
  height: number,
  layerCount: number,
  frameCount: number,
): number {
  if (![width, height, layerCount, frameCount].every((value) => Number.isFinite(value) && value >= 0)) {
    return Number.POSITIVE_INFINITY
  }
  return width * height * 4 * layerCount * frameCount
}

export function celMemoryWithinBudget(
  width: number,
  height: number,
  layerCount: number,
  frameCount: number,
  ramGb?: number,
): boolean {
  return celMemoryBytes(width, height, layerCount, frameCount) < deviceRamBytes(ramGb) * CEL_MEMORY_BUDGET_FRACTION
}

export function canAddCelLayer(
  width: number,
  height: number,
  layerCount: number,
  frameCount: number,
  ramGb?: number,
): boolean {
  return celMemoryWithinBudget(width, height, layerCount + 1, frameCount, ramGb)
}

export function canAddCelFrame(
  width: number,
  height: number,
  layerCount: number,
  frameCount: number,
  ramGb?: number,
): boolean {
  return celMemoryWithinBudget(width, height, layerCount, frameCount + 1, ramGb)
}

export function countCelBearingLayers(layers: readonly { readonly kind: string }[]): number {
  let count = 0
  for (const layer of layers) {
    if (layer.kind !== 'group') count += 1
  }
  return count
}
