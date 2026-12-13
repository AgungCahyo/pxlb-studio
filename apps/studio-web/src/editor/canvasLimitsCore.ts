export const CANVAS_MIN_EDGE = 8
export const CANVAS_MAX_EDGE_CEILING = 3000

/** Size read from an imported file. Values above the document ceiling throw instead of clipping. */
export function importedCanvasEdge(raw: number): number {
  if (!Number.isFinite(raw) || raw > CANVAS_MAX_EDGE_CEILING) {
    throw new Error(`Canvas is ${raw}px. The limit is ${CANVAS_MAX_EDGE_CEILING}px.`)
  }
  return Math.max(CANVAS_MIN_EDGE, Math.floor(raw))
}
