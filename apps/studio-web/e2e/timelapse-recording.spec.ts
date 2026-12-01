import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

const RED: readonly [number, number, number, number] = [229, 72, 77, 255]

test('GAL-TLM-003: automatic .pxtl recording across strokes, persistence on reload, and Clear Timelapse Storage', async ({ page }) => {
  await openEditor(page)

  // Paint 3 separate strokes with distinct pixels so 3 automatic timelapse frames are recorded
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 2, 2)
  await clickPixel(page, 4, 4)
  await clickPixel(page, 6, 6)

  // Export Studio should display the 3-frame recorded stream and download all 3 frames
  await page.getByTestId('export-studio').click()
  const exportModal = page.getByTestId('export-modal')
  await exportModal.getByRole('button', { name: 'Project .pxlb' }).click()
  await expect(page.getByTestId('export-pxtl-meta')).toContainText('Recorded stream: 3 frames')

  const [multiDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-pxtl-btn').click(),
  ])
  const multiPath = await multiDownload.path()
  expect(multiPath).not.toBeNull()
  if (multiPath === null) return
  const multiBytes = await readFile(multiPath)
  expect(multiBytes.readUInt32LE(0)).toBe(0xffffffff)

  await page.getByTestId('export-studio').click()
  await page.getByTestId('import-pxtl').setInputFiles(multiPath)
  await expect(page.getByTestId('status-message')).toContainText('Timelapse file: 3 frames, 32×32')

  // Save artwork and toggle automatic timelapse off temporarily so extra stroke is skipped, then re-enable
  await page.getByTestId('settings').click()
  const settingsDialog = page.getByTestId('settings-dialog')
  await settingsDialog.getByRole('tab', { name: 'General' }).click()
  await expect(page.getByTestId('settings-timelapse-usage')).toContainText('3F')
  await page.getByTestId('settings-timelapse-recording').uncheck()
  await settingsDialog.getByRole('button', { name: 'Close settings' }).click()

  await clickPixel(page, 8, 8)
  await page.getByTestId('settings').click()
  await settingsDialog.getByRole('tab', { name: 'General' }).click()
  await expect(page.getByTestId('settings-timelapse-usage')).toContainText('3F')
  await page.getByTestId('settings-timelapse-recording').check()
  await settingsDialog.getByRole('button', { name: 'Close settings' }).click()

  await clickPixel(page, 10, 10)
  await page.getByTestId('settings').click()
  await settingsDialog.getByRole('tab', { name: 'General' }).click()
  await expect(page.getByTestId('settings-timelapse-usage')).toContainText('4F')
  await settingsDialog.getByRole('button', { name: 'Close settings' }).click()

  await page.getByTestId('save-project').click()
  await expect(page.locator('.toast-banner')).toContainText('to Gallery')
  await page.getByTestId('back').click()
  await expect(page.getByTestId('gallery-overlay')).toBeVisible()
  await expect(page.getByTestId('gallery-timelapse-usage')).toContainText('4 frames')

  // Reload and confirm timelapse storage survived in IndexedDB
  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()

  await page.getByTestId('back').click()
  const gallery = page.getByTestId('gallery-overlay')
  await expect(gallery).toBeVisible()
  await expect(page.getByTestId('gallery-timelapse-usage')).toContainText('4 frames')
  const clearBtn = page.getByTestId('gallery-clear-timelapse')
  await expect(clearBtn).toBeEnabled()
  await clearBtn.click()

  await expect(page.getByTestId('gallery-timelapse-usage')).toContainText('0 frames · 0 B')
  await expect(clearBtn).toBeDisabled()

  // Reopen saved artwork and verify canvas pixels remained intact while .pxtl falls back to 1-frame snapshot
  await gallery.locator('.gallery-card .gallery-thumb-btn').first().click()
  await expect(gallery).toHaveCount(0)
  await expectPixel(page, 2, 2, RED)
  await expectPixel(page, 10, 10, RED)

  await page.getByTestId('export-studio').click()
  await page.getByTestId('export-modal').getByRole('button', { name: 'Project .pxlb' }).click()
  await expect(page.getByTestId('export-pxtl-meta')).toContainText('No automatic frames stored yet')

  const [fallbackDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-pxtl-btn').click(),
  ])
  const fallbackPath = await fallbackDownload.path()
  expect(fallbackPath).not.toBeNull()
  if (fallbackPath === null) return

  await page.getByTestId('export-studio').click()
  await page.getByTestId('import-pxtl').setInputFiles(fallbackPath)
  await expect(page.getByTestId('status-message')).toContainText('Timelapse file: 1 frame, 32×32')
})
