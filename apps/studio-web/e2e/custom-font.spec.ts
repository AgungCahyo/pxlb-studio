import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

function loadRealTtfBuffer(): Buffer {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
  ]
  for (const path of candidates) {
    if (existsSync(path)) {
      return readFileSync(path)
    }
  }
  throw new Error('No system .ttf fixture found for custom UI font E2E test')
}

test('UIW-THM-006: custom UI .ttf font replaces UI chrome typeface, stays independent from Text tool, persists, and resets cleanly', async ({
  page,
}) => {
  const ttfBytes = loadRealTtfBuffer()

  await openEditor(page)

  const studioRoot = page.getByTestId('studio-root')
  await expect(studioRoot).toHaveAttribute('data-ui-font', 'default')

  const defaultFontFamily = await studioRoot.evaluate((el) => getComputedStyle(el).fontFamily)
  expect(defaultFontFamily).not.toContain('PXLB-Custom-UI-Font')

  // Open Settings -> General
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('settings-ui-font')).toHaveValue('default')

  // Reject invalid .ttf payload without flipping to custom
  await page.getByTestId('ui-font-file-input').setInputFiles({
    name: 'broken.ttf',
    mimeType: 'font/ttf',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  })
  await expect(page.getByTestId('settings-ui-font')).toHaveValue('default')
  await expect(page.getByTestId('ui-font-status')).toContainText(/valid TrueType/i)
  await expect(studioRoot).toHaveAttribute('data-ui-font', 'default')

  // Import a real .ttf font file
  await page.getByTestId('ui-font-file-input').setInputFiles({
    name: 'PixelThemeUI.ttf',
    mimeType: 'font/ttf',
    buffer: ttfBytes,
  })

  await expect(page.getByTestId('settings-ui-font')).toHaveValue('custom')
  await expect(page.getByTestId('ui-font-status')).toContainText('PixelThemeUI (PixelThemeUI.ttf)')
  await expect(studioRoot).toHaveAttribute('data-ui-font', 'PixelThemeUI')
  await expect(studioRoot).toHaveClass(/custom-ui-font/)

  // Verify FontFace loaded in document.fonts and computed fontFamily updated across UI chrome
  await expect
    .poll(async () =>
      page.evaluate(() => {
        for (const face of document.fonts) {
          if (face.family.replace(/^["']|["']$/g, '') === 'PXLB-Custom-UI-Font') {
            return face.status
          }
        }
        return 'missing'
      }),
    )
    .toBe('loaded')

  const customRootFont = await studioRoot.evaluate((el) => getComputedStyle(el).fontFamily)
  const customButtonFont = await page
    .getByTestId('settings-tab-appearance')
    .evaluate((el) => getComputedStyle(el).fontFamily)
  expect(customRootFont).toContain('PXLB-Custom-UI-Font')
  expect(customButtonFont).toContain('PXLB-Custom-UI-Font')

  // Verify Text tool custom fonts remain completely independent
  await page.getByTestId('settings').click()
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  const textToolPanel = page.getByTestId('tool-panel')
  await expect(textToolPanel).toBeVisible()
  const textFontOptions = await textToolPanel.locator('select').first().locator('option').allTextContents()
  expect(textFontOptions).toEqual(['Monospace', 'Sans-Serif', 'Serif'])
  await textToolPanel.getByRole('button', { name: 'Close' }).click()

  // Toggle between Default and Custom preserves the imported font
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await expect(page.getByTestId('settings-ui-font')).toBeVisible()
  await page.getByTestId('settings-ui-font').selectOption('default')
  await expect(studioRoot).toHaveAttribute('data-ui-font', 'default')
  const revertedFont = await studioRoot.evaluate((el) => getComputedStyle(el).fontFamily)
  expect(revertedFont).not.toContain('PXLB-Custom-UI-Font')

  await page.getByTestId('settings-ui-font').selectOption('custom')
  await expect(studioRoot).toHaveAttribute('data-ui-font', 'PixelThemeUI')

  // Persistence across full reload
  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.getByTestId('studio-root')).toHaveAttribute('data-ui-font', 'PixelThemeUI')
  await expect
    .poll(async () =>
      page.evaluate(() => {
        for (const face of document.fonts) {
          if (face.family.replace(/^["']|["']$/g, '') === 'PXLB-Custom-UI-Font') {
            return face.status
          }
        }
        return 'missing'
      }),
    )
    .toBe('loaded')
  const reloadedFont = await page
    .getByTestId('studio-root')
    .evaluate((el) => getComputedStyle(el).fontFamily)
  expect(reloadedFont).toContain('PXLB-Custom-UI-Font')

  // Mobile layout check with UI font controls open
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('mobile-more-btn').click()
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('settings-ui-font')).toHaveValue('custom')
  await expect(page.getByTestId('ui-font-status')).toContainText('PixelThemeUI (PixelThemeUI.ttf)')
  // Regression check: collapsing Custom Icons & Font must still work when UI font mode is custom
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('settings-custom-assets-panel')).toHaveCount(0)
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('settings-ui-font')).toBeVisible()
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(mobileOverflow).toBeLessThanOrEqual(1)

  // Reset restores default typeface and clears localStorage entry
  await page.getByTestId('ui-font-reset').click()
  await expect(page.getByTestId('settings-ui-font')).toHaveValue('default')
  await expect(page.getByTestId('studio-root')).toHaveAttribute('data-ui-font', 'default')
  const resetFont = await page
    .getByTestId('studio-root')
    .evaluate((el) => getComputedStyle(el).fontFamily)
  expect(resetFont).not.toContain('PXLB-Custom-UI-Font')
  const storedFontAfterReset = await page.evaluate(() =>
    window.localStorage.getItem('pxlb.studio.customUiFont.v1'),
  )
  expect(storedFontAfterReset).toBeNull()
})
