import { expect, test } from '@playwright/test'
import { expectPixel, openEditor } from './helpers'

const PAPER = [255, 255, 255, 255] as const

test.describe('stroke stabilizer rail control', () => {
  test('adjusts 0, an intermediate step, and 100 without leaving the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)
    await page.getByTestId('brush-stabilizer-toggle').click()
    const popover = page.getByTestId('brush-stabilizer-popover')
    const slider = page.getByTestId('brush-stabilizer')
    await expect(popover).toBeVisible()
    await expect(page.getByTestId('brush-stabilizer-value')).toHaveText('0%')
    await expect(slider).toBeFocused()

    await page.keyboard.press('End')
    await expect(slider).toHaveValue('100')
    await expect(page.getByTestId('brush-stabilizer-value')).toHaveText('100%')
    await page.keyboard.press('Home')
    await expect(slider).toHaveValue('0')
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveValue('5')
    await slider.fill('35')
    await expect(page.getByTestId('brush-stabilizer-value')).toHaveText('35%')
    await expect(page.getByTestId('brush-stabilizer-toggle')).toContainText('35')

    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await page.getByTestId('tool-eraser').click()
    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('brush-stabilizer-toggle')).toContainText('35')

    await page.getByTestId('brush-stabilizer-toggle').click()
    const box = (await popover.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(1280)
    const rail = (await page.getByTestId('contextual-menu').boundingBox())!
    const trigger = (await page.getByTestId('brush-stabilizer-toggle').boundingBox())!
    expect(trigger.x).toBeGreaterThanOrEqual(rail.x - 1)
    expect(trigger.x + trigger.width).toBeLessThanOrEqual(rail.x + rail.width + 1)
  })

  test.describe('touch', () => {
    test.use({ hasTouch: true })

    test('stays inside a narrow phone rail and accepts a touch tap', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      await openEditor(page)
      const before = await page.evaluate(() => document.documentElement.scrollWidth)
      await page.getByTestId('brush-stabilizer-toggle').tap()
      const popover = page.getByTestId('brush-stabilizer-popover')
      await expect(popover).toBeVisible()
      const box = (await popover.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(-1)
      expect(box.x + box.width).toBeLessThanOrEqual(321)
      const after = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(after).toBeLessThanOrEqual(before + 1)

      const sliderBox = (await page.getByTestId('brush-stabilizer').boundingBox())!
      await page.touchscreen.tap(sliderBox.x + sliderBox.width * 0.7, sliderBox.y + sliderBox.height / 2)
      const value = Number(await page.getByTestId('brush-stabilizer').inputValue())
      expect(value).toBeGreaterThan(0)
      expect(value).toBeLessThanOrEqual(100)
      expect(value % 5).toBe(0)
      await expectPixel(page, 4, 4, PAPER)
    })
  })
})
