export const TEXT_FONT_MIN = 5

export type TextHandle = 'n' | 'e' | 's' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface TextBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly fontSize: number
}

export interface TextPlacement {
  readonly x: number
  readonly y: number
  readonly fontSize: number
}

export type TextPlacementPhase = 'start' | 'move' | 'end'

export type TextPlacementHandler = (next: TextPlacement, phase: TextPlacementPhase) => void

export function textFontMax(docHeight: number): number {
  return Math.max(16, Math.min(96, Math.round(docHeight)))
}

export function textLineHeight(fontSize: number): number {
  return Math.max(6, Math.round(fontSize * 1.15))
}

export function clampTextOrigin(
  x: number,
  y: number,
  docWidth: number,
  docHeight: number,
): { readonly x: number; readonly y: number } {
  const maxX = Math.max(0, docWidth - 1)
  const maxY = Math.max(0, docHeight - 1)
  return {
    x: Math.min(maxX, Math.max(0, Math.round(x))),
    y: Math.min(maxY, Math.max(0, Math.round(y))),
  }
}

export function moveTextBox(
  startX: number,
  startY: number,
  deltaX: number,
  deltaY: number,
  docWidth: number,
  docHeight: number,
): { readonly x: number; readonly y: number } {
  return clampTextOrigin(startX + deltaX, startY + deltaY, docWidth, docHeight)
}

/**
 * Uniform font-size resize from the pointer-down position.
 * Corners keep one scale. The opposite edge stays fixed.
 * A zero drag returns the starting size, so grabbing a handle does not jump.
 */
export function scaleTextBox(
  start: TextBox,
  handle: TextHandle,
  pointerX: number,
  pointerY: number,
  docWidth: number,
  docHeight: number,
  grabX = pointerX,
  grabY = pointerY,
): TextPlacement {
  const dx = pointerX - grabX
  const dy = pointerY - grabY
  const base = Math.hypot(start.width, start.height)
  const span = (width: number, height: number): number =>
    width <= 0 || height <= 0 ? 0.05 * base : Math.hypot(width, height)
  let scale = 1
  if (handle === 'e') scale = (start.width + dx) / Math.max(1, start.width)
  else if (handle === 'w') scale = (start.width - dx) / Math.max(1, start.width)
  else if (handle === 's') scale = (start.height + dy) / Math.max(1, start.height)
  else if (handle === 'n') scale = (start.height - dy) / Math.max(1, start.height)
  else if (handle === 'se') scale = span(start.width + dx, start.height + dy) / Math.max(1, base)
  else if (handle === 'nw') scale = span(start.width - dx, start.height - dy) / Math.max(1, base)
  else if (handle === 'ne') scale = span(start.width + dx, start.height - dy) / Math.max(1, base)
  else scale = span(start.width - dx, start.height + dy) / Math.max(1, base)
  scale = Math.max(0.05, scale)
  const fontSize = Math.min(textFontMax(docHeight), Math.max(TEXT_FONT_MIN, Math.round(start.fontSize * scale)))
  const factor = fontSize / Math.max(1, start.fontSize)
  const width = start.width * factor
  const height = start.height * factor
  const moveX = handle === 'w' || handle === 'nw' || handle === 'sw'
  const moveY = handle === 'n' || handle === 'nw' || handle === 'ne'
  const x = moveX ? start.x + start.width - width : start.x
  const y = moveY ? start.y + start.height - height : start.y
  const origin = clampTextOrigin(x, y, docWidth, docHeight)
  return { x: origin.x, y: origin.y, fontSize }
}
