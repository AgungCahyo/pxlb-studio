export interface PanelRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface PanelPlacementOptions {
  readonly avoidRightHalfAnchor?: boolean
  readonly preferLeftLane?: boolean
  readonly leftLaneStart?: number
}

export function placeFloatingPanel(
  anchor: PanelRect | null,
  panel: { readonly width: number; readonly height: number },
  viewport: { readonly width: number; readonly height: number },
  margin = 8,
  gap = 8,
  cascade = 0,
  options?: PanelPlacementOptions,
): { readonly left: number; readonly top: number } {
  const width = Math.max(1, panel.width)
  const height = Math.max(1, panel.height)
  const maxLeft = Math.max(margin, viewport.width - margin - width)
  const maxTop = Math.max(margin, viewport.height - margin - height)
  const offset = Math.max(0, cascade) * 28
  const dockLeftLane =
    (Boolean(options?.preferLeftLane) && viewport.width >= 621) ||
    (Boolean(options?.avoidRightHalfAnchor) &&
      anchor !== null &&
      viewport.width >= 900 &&
      anchor.left > viewport.width * 0.55)
  let left = dockLeftLane
    ? (options?.leftLaneStart ?? 60) + offset
    : (anchor ? anchor.left : margin) + offset
  if (!dockLeftLane && anchor && left + width > viewport.width - margin) left = anchor.right - width
  left = Math.min(Math.max(margin, left), maxLeft)
  let top = (anchor ? anchor.bottom + gap : margin) + offset
  if (anchor && top + height > viewport.height - margin) {
    const above = anchor.top - gap - height
    top = above >= margin ? above : maxTop
  }
  top = Math.min(Math.max(margin, top), maxTop)
  return { left, top }
}

/** Same 8px viewport clamp the color picker, preview, and tileset headers use while dragging. */
export function clampPanelOffset(
  x: number,
  y: number,
  panelWidth: number,
  panelHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 8,
): { readonly x: number; readonly y: number } {
  const maxX = Math.max(margin, viewportWidth - panelWidth - margin)
  const maxY = Math.max(margin, viewportHeight - panelHeight - margin)
  return {
    x: Math.max(margin, Math.min(maxX, x)),
    y: Math.max(margin, Math.min(maxY, y)),
  }
}

const rememberedPositions = new Map<string, { readonly x: number; readonly y: number }>()

export function rememberPanelPosition(id: string, x: number, y: number): void {
  rememberedPositions.set(id, { x, y })
}

export function recallPanelPosition(id: string): { readonly x: number; readonly y: number } | null {
  return rememberedPositions.get(id) ?? null
}

export function clearRememberedPanelPositions(): void {
  rememberedPositions.clear()
}

/** A dragged position wins. Otherwise the panel opens beside its trigger (or clear side lane on wide screens). */
export function resolvePanelPosition(
  id: string,
  anchor: PanelRect | null,
  panel: { readonly width: number; readonly height: number },
  viewport: { readonly width: number; readonly height: number },
  cascade = 0,
  options?: PanelPlacementOptions,
): { readonly left: number; readonly top: number } {
  const saved = recallPanelPosition(id)
  if (saved !== null) {
    const clamped = clampPanelOffset(saved.x, saved.y, panel.width, panel.height, viewport.width, viewport.height)
    return { left: clamped.x, top: clamped.y }
  }
  const placed = placeFloatingPanel(anchor, panel, viewport, 8, 8, cascade, options)
  rememberPanelPosition(id, placed.left, placed.top)
  return placed
}
