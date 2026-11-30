import { deflateSync } from 'node:zlib'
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

test('UIW-THM-005: custom icon pack supports image file upload, slot override, fallback, persistence, and reset', async ({
  page,
}) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-general').click()

  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('default')

  const orangePng = createSolidPng(16, 16, 255, 107, 69)
  const bluePng = createSolidPng(16, 16, 61, 169, 252)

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

  // Reset restores Default SVG icons
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-general').click()
  await page.getByTestId('icon-pack-reset').click()
  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('default')
  await expectCrispIcon(page, 'tool-brush', 'brush')
  await expectCrispIcon(page, 'tool-eraser', 'eraser')
})
