import { expect, test } from '@playwright/test'
import { expectPixel, openEditor, pixelCenter } from './helpers'

const PAPER = [255, 255, 255, 255] as const

test.describe('studio color picker', () => {
  test('keeps one picker in sync and inside the desktop viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)
    await page.getByTestId('active-color').fill('#336699')
    await page.getByTestId('color-picker-toggle').click()
    const picker = page.getByTestId('color-picker-modal')
    await expect(picker).toBeVisible()
    await expect(page.getByLabel('Hex color')).toHaveValue('#336699')
    const box = (await picker.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(1280)
    expect(box.y + box.height).toBeLessThanOrEqual(720)
    const nativePickers = await page.locator('input[type="color"]').evaluateAll((elements) =>
      elements.filter((element) => getComputedStyle(element).pointerEvents !== 'none').length,
    )
    expect(nativePickers).toBe(0)

    await page.getByLabel('Hex color').fill('#112233')
    await expect(page.getByTestId('active-color')).toHaveValue('#112233')
    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()
    await page.getByTestId('color-picker-toggle').click()
    await expect(page.getByLabel('Hex color')).toHaveValue('#112233')
    await page.keyboard.press('Escape')
    await expectPixel(page, 4, 4, PAPER)

    const target = await pixelCenter(page, 8, 8)
    const viewport = page.getByTestId('viewport')
    const viewportBox = (await viewport.boundingBox())!
    await page.getByTestId('color-picker-toggle').dragTo(viewport, {
      targetPosition: { x: target.x - viewportBox.x, y: target.y - viewportBox.y },
    })
    await expectPixel(page, 8, 8, [17, 34, 51, 255])
  })

  test('uses a bottom sheet on a narrow viewport and follows the theme', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)
    await page.getByTestId('mobile-more-btn').click()
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-appearance').click()
    await page.getByLabel('Studio theme').selectOption('pixquare-classic')
    await page.getByRole('button', { name: 'Close settings' }).click()
    await page.getByTestId('color-picker-toggle').click()
    const picker = page.getByTestId('color-picker-modal')
    await expect(picker).toBeVisible()
    await expect(picker).toHaveClass(/sheet/)
    const box = (await picker.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width).toBeLessThanOrEqual(391)
    expect(box.y + box.height).toBeGreaterThan(700)
    const colors = await picker.evaluate((element) => {
      const studio = document.querySelector('.studio')
      if (!(studio instanceof HTMLElement)) throw new Error('Missing studio')
      return {
        background: getComputedStyle(element).backgroundColor,
        panel: getComputedStyle(studio).getPropertyValue('--panel').trim(),
      }
    })
    expect(colors.background).toBe('rgb(198, 203, 210)')
    expect(colors.panel).toBe('#c6cbd2')
    await page.getByTestId('color-picker-backdrop').click({ position: { x: 8, y: 8 } })
    await expect(picker).toBeHidden()
  })
})
