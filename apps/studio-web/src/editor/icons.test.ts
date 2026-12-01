import { deflateRawSync } from 'node:zlib'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import { crc32, decodeZipArchive } from './formats'
import {
  exportCustomIconsZip,
  importCustomIconsFromFiles,
  importCustomIconsFromZip,
  isSafeIconPackEntryPath,
  matchIconNameFromFileName,
  normalizeCustomIcons,
  normalizeIconPackMode,
} from './iconPacks'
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

function makeDeflateZipEntry(name: string, data: Uint8Array): Uint8Array {
  const nameBytes = new TextEncoder().encode(name)
  const compressed = new Uint8Array(deflateRawSync(data))
  const crc = crc32(data)
  const local = new Uint8Array(30 + nameBytes.length + compressed.length)
  const lv = new DataView(local.buffer)
  lv.setUint32(0, 0x04034b50, true)
  lv.setUint16(4, 20, true)
  lv.setUint16(8, 8, true) // deflate method 8
  lv.setUint32(14, crc, true)
  lv.setUint32(18, compressed.length, true)
  lv.setUint32(22, data.length, true)
  lv.setUint16(26, nameBytes.length, true)
  local.set(nameBytes, 30)
  local.set(compressed, 30 + nameBytes.length)

  const cd = new Uint8Array(46 + nameBytes.length)
  const cv = new DataView(cd.buffer)
  cv.setUint32(0, 0x02014b50, true)
  cv.setUint16(4, 20, true)
  cv.setUint16(6, 20, true)
  cv.setUint16(10, 8, true)
  cv.setUint32(16, crc, true)
  cv.setUint32(20, compressed.length, true)
  cv.setUint32(24, data.length, true)
  cv.setUint16(28, nameBytes.length, true)
  cd.set(nameBytes, 46)

  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, 1, true)
  ev.setUint16(10, 1, true)
  ev.setUint32(12, cd.length, true)
  ev.setUint32(16, local.length, true)

  const out = new Uint8Array(local.length + cd.length + eocd.length)
  out.set(local, 0)
  out.set(cd, local.length)
  out.set(eocd, local.length + cd.length)
  return out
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

  it('validates icon pack entry paths against traversal, OS metadata, and non-raster payloads', () => {
    expect(isSafeIconPackEntryPath('Pixquare/themes/Custom/images/brush.png')).toEqual({
      safe: true,
      fileName: 'brush.png',
    })
    expect(isSafeIconPackEntryPath('../evil.png')).toEqual({
      safe: false,
      skipReason: 'unsafe',
      fileName: '',
    })
    expect(isSafeIconPackEntryPath('/etc/passwd')).toEqual({
      safe: false,
      skipReason: 'unsafe',
      fileName: '',
    })
    expect(isSafeIconPackEntryPath('images\\..\\evil.png')).toEqual({
      safe: false,
      skipReason: 'unsafe',
      fileName: '',
    })
    expect(isSafeIconPackEntryPath('brush.svg')).toEqual({
      safe: false,
      skipReason: 'non-raster',
      fileName: 'brush.svg',
    })
    expect(isSafeIconPackEntryPath('__MACOSX/images/._brush.png')).toEqual({
      safe: false,
      skipReason: 'metadata',
      fileName: '',
    })
    expect(isSafeIconPackEntryPath('images/.DS_Store')).toEqual({
      safe: false,
      skipReason: 'metadata',
      fileName: '.DS_Store',
    })
  })

  it('imports Files-folder icons via webkitRelativePath and skips OS metadata cleanly', async () => {
    const brushFile = Object.assign(new File([new Uint8Array([137, 80, 78, 71])], 'brush.png', { type: 'image/png' }), {
      webkitRelativePath: 'Pixquare/themes/Custom/images/brush.png',
    })
    const dsStoreFile = Object.assign(new File([new Uint8Array([0])], '.DS_Store'), {
      webkitRelativePath: 'Pixquare/themes/Custom/images/.DS_Store',
    })
    const svgFile = Object.assign(new File([new TextEncoder().encode('<svg/>')], 'eraser.svg', { type: 'image/svg+xml' }), {
      webkitRelativePath: 'Pixquare/themes/Custom/images/eraser.svg',
    })
    const result = await importCustomIconsFromFiles(
      [brushFile, dsStoreFile, svgFile],
      {},
      async (file) => `data:image/png;base64,${Buffer.from(file.name).toString('base64')}`,
    )
    expect(result.matched).toBe(1)
    expect(result.skipped).toBe(2)
    expect(result.rejected).toBe(0)
    expect(result.icons.brush).toMatch(/^data:image\/png;base64,/)
    expect(result.icons.eraser).toBeUndefined()
  })

  it('exports and re-imports ZIP icon packs, including raw-deflate entries and malformed rejections', async () => {
    const validPngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])
    const pngUrl = `data:image/png;base64,${Buffer.from(validPngBytes).toString('base64')}`

    const exportedZip = exportCustomIconsZip({ brush: pngUrl, edit: pngUrl })
    const decodedEntries = decodeZipArchive(exportedZip)
    expect(decodedEntries.map((entry) => entry.name).sort()).toEqual([
      'images/brush.png',
      'images/edit.png',
    ])

    const reimported = await importCustomIconsFromZip(exportedZip, {})
    expect(reimported.matched).toBe(2)
    expect(reimported.icons.brush).toBe(pngUrl)
    expect(reimported.icons.edit).toBe(pngUrl)

    // Raw RFC-1951 deflate ZIP entry (standard OS-created compressed ZIP archive)
    const deflatedZip = makeDeflateZipEntry('Custom/images/merge.png', validPngBytes)
    const reimportedDeflated = await importCustomIconsFromZip(deflatedZip, {})
    expect(reimportedDeflated.matched).toBe(1)
    expect(reimportedDeflated.icons.merge).toBe(pngUrl)

    // Corrupt/fake-extension PNG header should be rejected cleanly
    const fakePngZip = makeDeflateZipEntry('images/brush.png', new TextEncoder().encode('<svg/>'))
    const fakeResult = await importCustomIconsFromZip(fakePngZip, {})
    expect(fakeResult.matched).toBe(0)
    expect(fakeResult.rejected).toBe(1)

    // Entry cap enforcement in decodeZipArchive
    expect(() =>
      decodeZipArchive(exportedZip, { maxEntries: 1 }),
    ).toThrow(/maximum entry limit/i)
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
