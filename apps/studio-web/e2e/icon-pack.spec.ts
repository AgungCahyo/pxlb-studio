import { expect, test, type Page } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

const RED = [229, 72, 77, 255] as const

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
