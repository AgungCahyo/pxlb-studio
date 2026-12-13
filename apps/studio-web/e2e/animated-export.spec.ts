import { readFile } from 'node:fs/promises'
import { expect, test, type Download, type Page } from '@playwright/test'
import { openEditor } from './helpers'

async function downloadAnimation(
  page: Page,
  format: 'gif' | 'apng' | 'mov' | 'webm',
  scale = '1',
  watermark = false,
): Promise<Download> {
  await page.getByTestId('export-studio').click()
  const modal = page.getByTestId('export-modal')
  await modal.getByRole('tab', { name: 'Animation' }).click()
  await page.getByTestId('export-animation-format').selectOption(format)
  await page.getByTestId('export-animation-scale').selectOption(scale)
  const badge = modal.getByLabel('Include “Made with PXLB” badge')
  if (watermark) await badge.check()
  else await badge.uncheck()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-animation-download').click(),
  ])
  await expect(modal).toHaveCount(0)
  return download
}

test('FIO-EXP-009: GIF, APNG, MOV, and WebM export the timeline', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await page.getByTestId('add-frame').click()
  await expect(page.getByTestId('timeline-frame-counter')).toContainText('/2')

  const gif = await downloadAnimation(page, 'gif')
  expect(gif.suggestedFilename()).toBe('untitled.gif')
  const gifPath = await gif.path()
  expect(gifPath).not.toBeNull()
  if (gifPath === null) return
  const gifBytes = await readFile(gifPath)
  expect(gifBytes.subarray(0, 6).toString('ascii')).toBe('GIF89a')
  expect(gifBytes[gifBytes.length - 1]).toBe(0x3b)
  await expect(page.getByTestId('status-message')).toContainText('Exported GIF (2 frames, 1×)')

  const apng = await downloadAnimation(page, 'apng')
  expect(apng.suggestedFilename()).toBe('untitled.png')
  const apngPath = await apng.path()
  expect(apngPath).not.toBeNull()
  if (apngPath === null) return
  const apngBytes = await readFile(apngPath)
  expect(apngBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(apngBytes.readUInt32BE(16)).toBe(32)
  expect(apngBytes.readUInt32BE(20)).toBe(32)
  const actl = apngBytes.indexOf(Buffer.from('acTL'))
  expect(actl).toBeGreaterThan(0)
  expect(apngBytes.readUInt32BE(actl + 4)).toBe(2)
  expect(apngBytes.readUInt32BE(actl + 8)).toBe(0)
  await expect(page.getByTestId('status-message')).toContainText('Exported APNG (2 frames, 1×)')

  const mov = await downloadAnimation(page, 'mov')
  expect(mov.suggestedFilename()).toBe('untitled.mov')
  const movPath = await mov.path()
  expect(movPath).not.toBeNull()
  if (movPath === null) return
  const movBytes = await readFile(movPath)
  expect(movBytes.subarray(4, 12).toString('ascii')).toBe('ftypqt  ')
  expect(movBytes.includes(Buffer.from('moov'))).toBe(true)
  expect(movBytes.includes(Buffer.from('raw '))).toBe(true)
  await expect(page.getByTestId('status-message')).toContainText('Exported MOV (2 frames, 1×)')

  const webm = await downloadAnimation(page, 'webm')
  expect(webm.suggestedFilename()).toBe('untitled.webm')
  const webmPath = await webm.path()
  expect(webmPath).not.toBeNull()
  if (webmPath === null) return
  const webmBytes = await readFile(webmPath)
  expect(webmBytes.subarray(0, 4).toString('hex')).toBe('1a45dfa3')
  await expect(page.getByTestId('status-message')).toContainText('Exported WEBM (2 frames, 1×)')

  // Verify MP4 container option is exposed in the format selector.
  await page.getByTestId('export-studio').click()
  const modal = page.getByTestId('export-modal')
  await modal.getByRole('tab', { name: 'Animation' }).click()
  await expect(page.getByTestId('export-animation-format').locator('option[value="mp4"]')).toHaveCount(1)
  await modal.getByRole('button', { name: 'Close export studio' }).click()
  await expect(modal).toHaveCount(0)

  // Watermark stamps at final scaled resolution (32*2 x 32*2+14 = 64x78), not scaled 14*2
  const watermarkedApng = await downloadAnimation(page, 'apng', '2', true)
  const wmPath = await watermarkedApng.path()
  expect(wmPath).not.toBeNull()
  if (wmPath === null) return
  const wmBytes = await readFile(wmPath)
  expect(wmBytes.readUInt32BE(16)).toBe(64)
  expect(wmBytes.readUInt32BE(20)).toBe(78)
})
