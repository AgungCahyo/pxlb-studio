import { clampZoom, type Point, type SymmetryGroup } from '../model'

export function fitZoom(size: number): number {
  return clampZoom(Math.floor(384 / Math.max(size, 1)))
}

export function distance(left: Point, right: Point): number {
  return Math.hypot(left.x - right.x, left.y - right.y)
}

export function angleBetween(left: Point, right: Point): number {
  return Math.atan2(right.y - left.y, right.x - left.x)
}

export function midpoint(left: Point, right: Point): Point {
  return { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
}

export interface SymmetrySegment {
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
}

export function computeSymmetrySegments(
  group: SymmetryGroup,
  width: number,
  height: number,
): SymmetrySegment[] {
  const centerX = group.centerX
  const centerY = group.centerY
  const radius = Math.hypot(width, height) * 1.5
  const step = group.mode === 'mirror' ? 180 / group.count : 360 / group.count
  const segments: SymmetrySegment[] = []
  for (let index = 0; index < group.count; index += 1) {
    const radians = ((group.angle + index * step) * Math.PI) / 180
    const dx = Math.cos(radians) * radius
    const dy = Math.sin(radians) * radius
    segments.push({
      x1: group.mode === 'rotate' ? centerX : centerX - dx,
      y1: group.mode === 'rotate' ? centerY : centerY - dy,
      x2: centerX + dx,
      y2: centerY + dy,
    })
  }
  return segments
}
