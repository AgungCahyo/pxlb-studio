import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import { matchIconNameFromFileName, normalizeCustomIcons, normalizeIconPackMode } from './iconPacks'
import { ICON_NAMES, ICON_SIZE, Icon, IconPackProvider, iconRects, type IconName } from './icons'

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

  it('matches icon filenames, sanitizes stored custom icons, and normalizes prefs', () => {
    expect(matchIconNameFromFileName('brush.png')).toBe('brush')
    expect(matchIconNameFromFileName('/tmp/flip_h.PNG')).toBe('flip-h')
    expect(matchIconNameFromFileName('settings.webp')).toBe('gear')
    expect(matchIconNameFromFileName('pan.png')).toBe('hand')
    expect(matchIconNameFromFileName('bucket.png')).toBe('fill')
    expect(matchIconNameFromFileName('not-an-icon.png')).toBeNull()

    const validPng = 'data:image/png;base64,iVBORw0KGgo='
    const normalized = normalizeCustomIcons({
      brush: validPng,
      unknownIcon: validPng,
      eraser: 'javascript:alert(1)',
      gear: 'data:image/svg+xml;base64,PHN2Zz4=',
    })
    expect(normalized).toEqual({ brush: validPng })

    expect(normalizeIconPackMode(undefined)).toBeUndefined()
    expect(normalizeIconPackMode('custom')).toBe('custom')
    expect(normalizeIconPackMode('broken')).toBe('default')
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
    expect(normalizeWorkspacePrefs({ ...DEFAULT_PREFS, iconPack: 'broken' as 'default' }).iconPack).toBe(
      'default',
    )
  })

  it('renders custom raster images inside IconPackProvider when mode is custom and falls back to SVG', () => {
    const sampleUrl = 'data:image/png;base64,iVBORw0KGgo='
    const customHtml = renderToStaticMarkup(
      createElement(
        IconPackProvider,
        { mode: 'custom', customIcons: { brush: sampleUrl } },
        createElement(
          'div',
          null,
          createElement(Icon, { name: 'brush' }),
          createElement(Icon, { name: 'eraser' }),
        ),
      ),
    )
    expect(customHtml).toContain('class="icon pixel-icon custom-icon-image"')
    expect(customHtml).toContain('data-icon="brush"')
    expect(customHtml).toContain('data-icon-source="custom"')
    expect(customHtml).toContain(`src="${sampleUrl}"`)
    expect(customHtml).toContain('<svg class="icon pixel-icon" viewBox="0 0 16 16" data-icon="eraser"')

    const defaultHtml = renderToStaticMarkup(
      createElement(
        IconPackProvider,
        { mode: 'default', customIcons: { brush: sampleUrl } },
        createElement(Icon, { name: 'brush' }),
      ),
    )
    expect(defaultHtml).toContain('<svg class="icon pixel-icon" viewBox="0 0 16 16" data-icon="brush"')
    expect(defaultHtml).not.toContain('custom-icon-image')
  })
})
