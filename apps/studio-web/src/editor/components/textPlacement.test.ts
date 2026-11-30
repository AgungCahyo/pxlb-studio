import { describe, expect, it } from 'vitest'
import { clampTextOrigin, moveTextBox, scaleTextBox, textFontMax, type TextHandle } from './textPlacement'

const box = { x: 16, y: 16, width: 20, height: 20, fontSize: 10 }
const doc = 64

function grab(handle: TextHandle): { readonly x: number; readonly y: number } {
  const right = box.x + box.width
  const bottom = box.y + box.height
  const midX = box.x + box.width / 2
  const midY = box.y + box.height / 2
  if (handle === 'n') return { x: midX, y: box.y }
  if (handle === 's') return { x: midX, y: bottom }
  if (handle === 'e') return { x: right, y: midY }
  if (handle === 'w') return { x: box.x, y: midY }
  if (handle === 'ne') return { x: right, y: box.y }
  if (handle === 'nw') return { x: box.x, y: box.y }
  if (handle === 'se') return { x: right, y: bottom }
  return { x: box.x, y: bottom }
}

function placed(handle: TextHandle, dx: number, dy: number, height = doc) {
  const start = grab(handle)
  return scaleTextBox(box, handle, start.x + dx, start.y + dy, doc, height, start.x, start.y)
}

describe('text placement', () => {
  it('rounds and keeps the origin on the document', () => {
    expect(clampTextOrigin(1.6, -3, 32, 32)).toEqual({ x: 2, y: 0 })
    expect(clampTextOrigin(40, 40, 32, 32)).toEqual({ x: 31, y: 31 })
  })

  it('moves by a document delta and rounds to integers', () => {
    expect(moveTextBox(4, 6, 3.4, -1.2, 32, 32)).toEqual({ x: 7, y: 5 })
  })

  it('does not jump when the pointer has not moved', () => {
    const handles: readonly TextHandle[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']
    for (const handle of handles) {
      const start = grab(handle)
      expect(scaleTextBox(box, handle, start.x, start.y, doc, doc, start.x, start.y)).toEqual({
        x: box.x,
        y: box.y,
        fontSize: box.fontSize,
      })
    }
  })

  it('scales from the grab point, so an offset handle does not change the result', () => {
    const fromEdge = scaleTextBox(box, 'e', 56, 26, doc, doc, 36, 26)
    const fromOffset = scaleTextBox(box, 'e', 60, 30, doc, doc, 40, 30)
    expect(fromEdge).toEqual(fromOffset)
    expect(fromEdge.fontSize).toBe(20)
    expect(fromEdge.x).toBe(box.x)
  })

  it('grows each handle outward and keeps the opposite edge', () => {
    const east = placed('e', 20, 0)
    expect(east).toEqual({ x: 16, y: 16, fontSize: 20 })

    const south = placed('s', 0, 20)
    expect(south).toEqual({ x: 16, y: 16, fontSize: 20 })

    const west = placed('w', -10, 0)
    expect(west.fontSize).toBe(15)
    expect(west.y).toBe(16)
    expect(west.x + box.width * 1.5).toBe(box.x + box.width)

    const north = placed('n', 0, -10)
    expect(north.fontSize).toBe(15)
    expect(north.x).toBe(16)
    expect(north.y + box.height * 1.5).toBe(box.y + box.height)

    const southEast = placed('se', 20, 20)
    expect(southEast).toEqual({ x: 16, y: 16, fontSize: 20 })

    const northWest = placed('nw', -10, -10)
    expect(northWest.fontSize).toBe(15)
    expect(northWest.x + box.width * 1.5).toBe(box.x + box.width)
    expect(northWest.y + box.height * 1.5).toBe(box.y + box.height)

    const northEast = placed('ne', 10, -10)
    expect(northEast.fontSize).toBe(15)
    expect(northEast.x).toBe(16)
    expect(northEast.y + box.height * 1.5).toBe(box.y + box.height)

    const southWest = placed('sw', -10, 10)
    expect(southWest.fontSize).toBe(15)
    expect(southWest.y).toBe(16)
    expect(southWest.x + box.width * 1.5).toBe(box.x + box.width)
  })

  it('keeps one font size for corners, so width and height stay proportional', () => {
    const next = placed('se', 10, 30)
    const factor = next.fontSize / box.fontSize
    expect(box.width * factor).toBe(box.height * factor)
    expect(next.x).toBe(box.x)
    expect(next.y).toBe(box.y)
  })

  it('clamps every handle to the minimum and the document maximum', () => {
    const outward: Record<TextHandle, readonly [number, number]> = {
      n: [0, -400],
      s: [0, 400],
      e: [400, 0],
      w: [-400, 0],
      ne: [400, -400],
      nw: [-400, -400],
      se: [400, 400],
      sw: [-400, 400],
    }
    const handles = Object.keys(outward) as TextHandle[]
    for (const handle of handles) {
      const [dx, dy] = outward[handle]
      expect(placed(handle, dx, dy, 32).fontSize).toBe(textFontMax(32))
      expect(placed(handle, -dx, -dy, 32).fontSize).toBe(5)
    }
  })
})
