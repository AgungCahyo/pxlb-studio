import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { clickPixel, openEditor } from './helpers'

function readMovAtomUint32(bytes: Buffer, tag: string, payloadOffset: number): number {
  const idx = bytes.indexOf(Buffer.from(tag, 'ascii'))
  if (idx < 4) throw new Error(`Missing MOV atom ${tag}`)
  return bytes.readUInt32BE(idx + 4 + payloadOffset)
}

test('FIO-EXP-008: exports recorded .pxtl timelapse at constant 24fps with configurable Speed multiplier', async ({ page }) => {
  await openEditor(page)

  // Record 4 distinct canvas commits into the automatic .pxtl stream
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 2, 2)
  await clickPixel(page, 4, 4)
  await clickPixel(page, 6, 6)
  await clickPixel(page, 8, 8)

  // Open Export Studio -> Timelapse tab (1x speed, 4x scale, MOV default)
  await page.getByTestId('export-studio').click()
  const modal = page.getByTestId('export-modal')
  await page.getByTestId('export-tab-timelapse').click()
  await expect(page.getByTestId('export-timelapse-meta')).toContainText('Recorded stream: 4 frames')
  await expect(page.getByTestId('export-timelapse-preview')).toContainText(
    '4 frames · 24 fps constant · 0.17s · 128 × 128 px MOV',
  )

  const [mov1xDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-timelapse-download').click(),
  ])
  await expect(modal).toHaveCount(0)
  expect(mov1xDownload.suggestedFilename()).toBe('untitled-timelapse.mov')
  const mov1xPath = await mov1xDownload.path()
  expect(mov1xPath).not.toBeNull()
  if (mov1xPath === null) return
  const mov1xBytes = await readFile(mov1xPath)
  expect(mov1xBytes.subarray(4, 12).toString('ascii')).toBe('ftypqt  ')
  expect(readMovAtomUint32(mov1xBytes, 'mdhd', 12)).toBe(24)
  expect(readMovAtomUint32(mov1xBytes, 'mdhd', 16)).toBe(4)
  expect(readMovAtomUint32(mov1xBytes, 'stts', 8)).toBe(4)
  expect(readMovAtomUint32(mov1xBytes, 'stts', 12)).toBe(1)
  expect(readMovAtomUint32(mov1xBytes, 'stsz', 8)).toBe(4)
  await expect(page.getByTestId('status-message')).toContainText(
    'Exported timelapse MOV (4 frames @ 24fps, 1×, 4×)',
  )

  // Export at 2x speed: skips frames while keeping constant 24fps
  await page.getByTestId('export-studio').click()
  await page.getByTestId('export-tab-timelapse').click()
  await page.getByTestId('export-timelapse-speed').selectOption('2')
  await expect(page.getByTestId('export-timelapse-preview')).toContainText(
    '2 frames · 24 fps constant · 0.08s · 128 × 128 px MOV',
  )
  const [mov2xDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-timelapse-download').click(),
  ])
  const mov2xPath = await mov2xDownload.path()
  expect(mov2xPath).not.toBeNull()
  if (mov2xPath === null) return
  const mov2xBytes = await readFile(mov2xPath)
  expect(readMovAtomUint32(mov2xBytes, 'mdhd', 12)).toBe(24)
  expect(readMovAtomUint32(mov2xBytes, 'mdhd', 16)).toBe(2)
  expect(readMovAtomUint32(mov2xBytes, 'stsz', 8)).toBe(2)
  await expect(page.getByTestId('status-message')).toContainText(
    'Exported timelapse MOV (2 frames @ 24fps, 2×, 4×)',
  )

  // Export at 0.5x speed as APNG with 2x scale + watermark footer
  await page.getByTestId('export-studio').click()
  await page.getByTestId('export-tab-timelapse').click()
  await page.getByTestId('export-timelapse-format').selectOption('apng')
  await page.getByTestId('export-timelapse-speed').selectOption('0.5')
  await page.getByTestId('export-timelapse-scale').selectOption('2')
  await page.getByTestId('export-timelapse-watermark').check()
  await expect(page.getByTestId('export-timelapse-preview')).toContainText(
    '8 frames · 24 fps constant · 0.33s · 64 × 78 px APNG',
  )
  const [apngDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-timelapse-download').click(),
  ])
  expect(apngDownload.suggestedFilename()).toBe('untitled-timelapse.png')
  const apngPath = await apngDownload.path()
  expect(apngPath).not.toBeNull()
  if (apngPath === null) return
  const apngBytes = await readFile(apngPath)
  expect(apngBytes.readUInt32BE(16)).toBe(64)
  expect(apngBytes.readUInt32BE(20)).toBe(78)
  const actl = apngBytes.indexOf(Buffer.from('acTL', 'ascii'))
  expect(actl).toBeGreaterThan(0)
  expect(apngBytes.readUInt32BE(actl + 4)).toBe(8)
  const fctl = apngBytes.indexOf(Buffer.from('fcTL', 'ascii'))
  expect(fctl).toBeGreaterThan(0)
  expect(apngBytes.readUInt16BE(fctl + 4 + 20)).toBe(1)
  expect(apngBytes.readUInt16BE(fctl + 4 + 22)).toBe(24)
  await expect(page.getByTestId('status-message')).toContainText(
    'Exported timelapse APNG (8 frames @ 24fps, 0.5×, 2×)',
  )
})
