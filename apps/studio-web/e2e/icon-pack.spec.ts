import { deflateRawSync, deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

const RED = [229, 72, 77, 255] as const

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function createSolidPng(width: number, height: number, r: number, g: number, b: number): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const rowStride = 1 + width * 4
  const raw = Buffer.alloc(rowStride * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowStride
    raw[rowStart] = 0
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 4
      raw[px] = r
      raw[px + 1] = g
      raw[px + 2] = b
      raw[px + 3] = 255
    }
  }
  const idat = deflateSync(raw)
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function createDeflateZip(entries: readonly { readonly name: string; readonly data: Buffer }[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const compressed = deflateRawSync(entry.data)
    const crc = crc32(entry.data)

    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8) // raw deflate
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(entry.data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    nameBuf.copy(local, 30)
    locals.push(local, compressed)

    const cd = Buffer.alloc(46 + nameBuf.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(8, 10)
    cd.writeUInt32LE(crc, 16)
    cd.writeUInt32LE(compressed.length, 20)
    cd.writeUInt32LE(entry.data.length, 24)
    cd.writeUInt16LE(nameBuf.length, 28)
    cd.writeUInt32LE(offset, 42)
    nameBuf.copy(cd, 46)
    centrals.push(cd)

    offset += local.length + compressed.length
  }

  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)

  return Buffer.concat([...locals, centralBuf, eocd])
}

async function expectCrispIcon(page: Page, testId: string, icon: string): Promise<void> {
  const svg = page.getByTestId(testId).locator('svg.pixel-icon')
  await expect(svg).toHaveAttribute('viewBox', '0 0 16 16')
  await expect(svg).toHaveAttribute('data-icon', icon)
  await expect(svg).toHaveAttribute('aria-hidden', 'true')
  const button = await page.getByTestId(testId).boundingBox()
  const glyph = await svg.boundingBox()
  expect(button).not.toBeNull()
  expect(glyph).not.toBeNull()
  expect(glyph!.width).toBeLessThanOrEqual((button!.width ?? 0) + 1)
  expect(glyph!.height).toBeLessThanOrEqual((button!.height ?? 0) + 1)
}

test('UIW-THM-005: pixel icons stay labeled, distinct, and usable', async ({ page }) => {
  await openEditor(page)

  await expectCrispIcon(page, 'tool-brush', 'brush')
  await expectCrispIcon(page, 'tool-eraser', 'eraser')
  await expectCrispIcon(page, 'tool-pan', 'hand')
  await expectCrispIcon(page, 'tool-selection', 'selection')
  await expectCrispIcon(page, 'settings', 'gear')
  await expectCrispIcon(page, 'export-studio', 'film')
  await expectCrispIcon(page, 'save-project', 'save')
  await expectCrispIcon(page, 'undo', 'undo')
  await expectCrispIcon(page, 'redo', 'redo')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-label', /Brush/)
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Settings')

  await page.getByTestId('active-color').fill('#e5484d')
  await page.getByTestId('tool-brush').click()
  await clickPixel(page, 4, 5)
  await expectPixel(page, 4, 5, RED)

  await page.getByTestId('additional-tools').click()
  const more = page.getByRole('dialog', { name: 'Additional tools' })
  await expect(more.locator('svg[data-icon="adjust"]')).toBeVisible()
  await more.getByRole('button', { name: 'Close additional tools' }).click()
  await expect(more).toHaveCount(0)

  await page.getByTestId('play-animation').locator('svg[data-icon="play"]').waitFor()
  await expect(page.getByTestId('toggle-onion').locator('svg[data-icon="onion"]')).toBeVisible()

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1100, height: 800 },
    { width: 820, height: 1100 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(page.getByTestId('tool-brush')).toBeVisible()
    const overflow = await page.evaluate(() => {
      const root = document.documentElement
      return root.scrollWidth - root.clientWidth
    })
    expect(overflow).toBeLessThanOrEqual(1)
  }
})

test('UIW-THM-005: custom icon pack supports image file upload, ZIP/folder import & export, Tileset icons, persistence, and reset', async ({
  page,
}) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-custom-assets-toggle').click()

  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('default')

  const orangePng = createSolidPng(16, 16, 255, 107, 69)
  const bluePng = createSolidPng(16, 16, 61, 169, 252)
  const greenPng = createSolidPng(16, 16, 46, 204, 113)

  // Batch upload named image files (matching brush + settings alias -> gear)
  await page.getByTestId('icon-pack-file-input').setInputFiles([
    { name: 'brush.png', mimeType: 'image/png', buffer: orangePng },
    { name: 'settings.png', mimeType: 'image/png', buffer: bluePng },
  ])

  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('custom')
  await expect(page.getByTestId('icon-pack-status')).toContainText('2 imported')

  // Replaced icons render custom <img>; unreplaced icons fall back to crisp SVG
  const brushImg = page.getByTestId('tool-brush').locator('img.custom-icon-image')
  await expect(brushImg).toHaveAttribute('data-icon', 'brush')
  await expect(brushImg).toHaveAttribute('data-icon-source', 'custom')
  await expect(brushImg).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(page.getByTestId('settings').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'gear',
  )
  await expectCrispIcon(page, 'tool-eraser', 'eraser')

  // Import ZIP archive with nested images/ folder + raw deflate + ignored metadata/unsafe entry
  const zipArchive = createDeflateZip([
    { name: 'Custom/images/edit.png', data: greenPng },
    { name: 'Custom/images/merge.png', data: bluePng },
    { name: '../evil.png', data: orangePng },
    { name: 'Custom/images/.DS_Store', data: Buffer.from('junk') },
  ])
  await page.getByTestId('icon-pack-zip-input').setInputFiles({
    name: 'custom-icons.zip',
    mimeType: 'application/zip',
    buffer: zipArchive,
  })
  await expect(page.getByTestId('icon-pack-status')).toContainText('2 imported')

  // Individual per-slot replacement via search + slot file input
  await page.getByTestId('icon-pack-search').fill('eraser')
  await page.getByTestId('icon-slot-input-eraser').setInputFiles({
    name: 'custom-eraser.png',
    mimeType: 'image/png',
    buffer: bluePng,
  })
  await expect(page.getByTestId('tool-eraser').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'eraser',
  )

  // Export custom icon pack as ZIP download
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('icon-pack-export-zip').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('pxlb-custom-icons.zip')

  // Switch back to Default pack without losing stored icons, then back to Custom
  await page.getByTestId('settings-icon-pack').selectOption('default')
  await expectCrispIcon(page, 'tool-brush', 'brush')
  await expectCrispIcon(page, 'tool-eraser', 'eraser')
  await page.getByTestId('settings-icon-pack').selectOption('custom')
  await expect(page.getByTestId('tool-brush').locator('img.custom-icon-image')).toBeVisible()

  // Persistence across reload
  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.getByTestId('tool-brush').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'brush',
  )
  await expect(page.getByTestId('tool-eraser').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'eraser',
  )

  // Tileset panel rename/merge buttons use the unified Icon component and pick up edit/merge custom images
  await page.getByTestId('add-layer-types').click()
  await page.getByTestId('add-layer-tilemap').click()
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Tile Brush Palette' }).click()
  await expect(page.getByTestId('tileset-rename-btn').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'edit',
  )
  await expect(page.getByTestId('tileset-merge-btn').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'merge',
  )
  await page.getByRole('button', { name: 'Hide tileset' }).click()

  // Mobile layout check with Settings icon pack toolbar
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('mobile-more-btn').click()
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('icon-pack-import-zip')).toBeVisible()
  // Regression check: collapsing Custom Icons & Font must still work when mode is custom
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('settings-custom-assets-panel')).toHaveCount(0)
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('icon-pack-import-zip')).toBeVisible()
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(mobileOverflow).toBeLessThanOrEqual(1)

  // Reset restores Default SVG icons
  await page.getByTestId('icon-pack-reset').click()
  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('default')
  await expectCrispIcon(page, 'tool-brush', 'brush')
  await expectCrispIcon(page, 'tool-eraser', 'eraser')
})
