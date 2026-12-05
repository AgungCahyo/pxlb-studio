import { expect, test, type Page } from '@playwright/test'
import { expectPixel, openEditor, pixelCenter } from './helpers'

const PAPER = [255, 255, 255, 255] as const
const RED = [229, 72, 77, 255] as const

function hexToRgb(hex: string): string {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`
}

async function expectStabilizerTheme(page: Page, theme: string): Promise<void> {
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByLabel('Studio theme').selectOption(theme)
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.getByTestId('brush-stabilizer-toggle').click()
  const read = await page.evaluate(() => {
    const popover = document.querySelector('[data-testid="brush-stabilizer-popover"]')
    const studio = document.querySelector('.studio')
    const slider = document.querySelector('[data-testid="brush-stabilizer"]')
    if (!(popover instanceof HTMLElement) || !(studio instanceof HTMLElement) || !(slider instanceof HTMLElement)) {
      throw new Error('Stabilizer popover is not mounted in the studio')
    }
    const popoverStyle = getComputedStyle(popover)
    const studioStyle = getComputedStyle(studio)
    const sliderStyle = getComputedStyle(slider)
    return {
      insideStudio: popover.closest('.studio') === studio,
      background: popoverStyle.backgroundColor,
      text: popoverStyle.color,
      border: popoverStyle.borderTopColor,
      accent: sliderStyle.accentColor,
      scheme: sliderStyle.colorScheme,
      panel: studioStyle.getPropertyValue('--panel').trim(),
      foreground: studioStyle.getPropertyValue('--text').trim(),
      line: studioStyle.getPropertyValue('--border').trim(),
      accentToken: studioStyle.getPropertyValue('--accent').trim(),
    }
  })
  expect(read.insideStudio).toBe(true)
  expect(read.background).toBe(hexToRgb(read.panel))
  expect(read.text).toBe(hexToRgb(read.foreground))
  expect(read.border).toBe(hexToRgb(read.line))
  expect(read.accent).toBe(hexToRgb(read.accentToken))
  expect(read.scheme).toBe(theme === 'pixquare-classic' ? 'light' : 'dark')
  await page.keyboard.press('Escape')
}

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

    test('stays inside a narrow phone sheet and accepts a touch tap', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      await openEditor(page)
      const before = await page.evaluate(() => document.documentElement.scrollWidth)
      await page.getByTestId('mobile-tab-tools').tap()
      const sheet = page.getByTestId('mobile-bottom-sheet')
      await expect(sheet).toBeVisible()
      const box = (await sheet.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(-1)
      expect(box.x + box.width).toBeLessThanOrEqual(321)
      const after = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(after).toBeLessThanOrEqual(before + 1)

      const slider = page.getByTestId('brush-stabilizer')
      await slider.scrollIntoViewIfNeeded()
      const sliderBox = (await slider.boundingBox())!
      await page.touchscreen.tap(sliderBox.x + sliderBox.width * 0.7, sliderBox.y + sliderBox.height / 2)
      const value = Number(await slider.inputValue())
      expect(value).toBeGreaterThan(0)
      expect(value).toBeLessThanOrEqual(100)
      expect(value % 5).toBe(0)
      await expectPixel(page, 4, 4, PAPER)
    })
  })

  test('uses the active theme tokens in the popover', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)
    await expectStabilizerTheme(page, 'pixquare-classic')
    await expectStabilizerTheme(page, 'dark-citrus')
    await expectStabilizerTheme(page, 'retro-dark')
  })

  test('keeps a high stabilizer stroke moving while the pointer is held still', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await page.getByTestId('brush-stabilizer-toggle').click()
    await page.getByTestId('brush-stabilizer').fill('100')
    await page.keyboard.press('Escape')

    const start = await pixelCenter(page, 4, 12)
    const end = await pixelCenter(page, 20, 12)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(end.x, end.y, { steps: 4 })
    await expectPixel(page, 4, 12, RED)
    await page.waitForTimeout(1200)
    await expectPixel(page, 18, 12, RED)
    await page.mouse.up()
    await expectPixel(page, 18, 12, RED)
  })
})

test.describe('spray density rail control', () => {
  test('keeps the 10–100 density range in a popover', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)
    await page.getByTestId('brush-mode-spray').click()
    const toggle = page.getByTestId('spray-intensity-toggle')
    await expect(toggle).toContainText('65')
    await toggle.click()
    const popover = page.getByTestId('spray-intensity-popover')
    const slider = page.getByTestId('spray-intensity')
    await expect(popover).toBeVisible()
    await expect(page.getByTestId('spray-intensity-value')).toHaveText('65%')
    await expect(slider).toBeFocused()
    const insideStudio = await popover.evaluate((element) => element.closest('.studio') !== null)
    expect(insideStudio).toBe(true)

    await page.keyboard.press('Home')
    await expect(slider).toHaveValue('10')
    await page.keyboard.press('End')
    await expect(slider).toHaveValue('100')
    await page.keyboard.press('ArrowLeft')
    await expect(slider).toHaveValue('99')
    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()

    await page.getByTestId('tool-eraser').click()
    await page.getByRole('button', { name: 'Spray eraser tip' }).click()
    await expect(page.getByTestId('eraser-spray-intensity-toggle')).toContainText('99')
    const rail = (await page.getByTestId('contextual-menu').boundingBox())!
    const trigger = (await page.getByTestId('eraser-spray-intensity-toggle').boundingBox())!
    expect(trigger.x).toBeGreaterThanOrEqual(rail.x - 1)
    expect(trigger.x + trigger.width).toBeLessThanOrEqual(rail.x + rail.width + 1)
  })
})
