import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ICON_NAMES, ICON_SIZE, Icon, iconRects, type IconName } from './icons'

const TOOL_ICONS: readonly IconName[] = [
  'move',
  'brush',
  'eraser',
  'hand',
  'line',
  'rect',
  'ellipse',
  'selection',
  'fill',
  'eyedropper',
  'liquify',
]

function signature(name: IconName): string {
  return iconRects(name)
    .map((cell) => `${cell.x},${cell.y},${cell.width},${cell.height}`)
    .join('|')
}

describe('UIW-THM-005 icon pack', () => {
  it('draws every icon on the shared 16 pixel grid', () => {
    expect(ICON_NAMES.length).toBeGreaterThan(40)
    for (const name of ICON_NAMES) {
      const cells = iconRects(name)
      expect(cells.length, name).toBeGreaterThan(0)
      for (const cell of cells) {
        expect(cell.x, name).toBeGreaterThanOrEqual(0)
        expect(cell.y, name).toBeGreaterThanOrEqual(0)
        expect(cell.width, name).toBeGreaterThan(0)
        expect(cell.height, name).toBeGreaterThan(0)
        expect(cell.x + cell.width, name).toBeLessThanOrEqual(ICON_SIZE)
        expect(cell.y + cell.height, name).toBeLessThanOrEqual(ICON_SIZE)
      }
    }
  })

  it('keeps tool symbols distinct and renders one crisp svg', () => {
    const marks = TOOL_ICONS.map(signature)
    expect(new Set(marks).size).toBe(TOOL_ICONS.length)
    expect(signature('export')).not.toBe(signature('merge'))
    expect(signature('chevron')).not.toBe(signature('down'))
    expect(signature('undo')).not.toBe(signature('redo'))
    const html = renderToStaticMarkup(createElement(Icon, { name: 'brush' }))
    expect(html).toContain('class="icon pixel-icon"')
    expect(html).toContain('viewBox="0 0 16 16"')
    expect(html).toContain('data-icon="brush"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('stroke-width')
    expect(html).not.toContain('viewBox="0 0 24 24"')
  })
})
