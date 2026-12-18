import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor, toolDialog } from './helpers'

const RED = [229, 72, 77, 255] as const

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
] as const

async function openAdditionalTool(page: import('@playwright/test').Page, name: string): Promise<void> {
  const viewport = page.viewportSize()
  if (viewport && viewport.width <= 640) {
    await page.getByTestId('mobile-more-btn').click()
  } else {
    await page.getByTestId('additional-tools').click()
  }
  await page.getByRole('button', { name }).click()
}

test('additional tools open floating panels and keep their own settings', async ({ page }) => {
  await openEditor(page)
  await openAdditionalTool(page, 'Color Adjust')
  const adjust = toolDialog(page, 'Adjustment')
  await expect(adjust).toBeVisible()
  await expect(page.locator('.gallery-backdrop')).toHaveCount(0)
  await expect(page.getByLabel('Tone Range')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Apply Outline' })).toHaveCount(0)

  await page.getByLabel('Tone Range').selectOption('highlights')
  await page.getByRole('button', { name: 'Close Adjustment' }).click()
  await expect(adjust).toHaveCount(0)

  await openAdditionalTool(page, 'Outline FX')
  await expect(toolDialog(page, 'Outline')).toBeVisible()
  await expect(page.getByLabel('Tone Range')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Apply Outline' })).toBeVisible()

  await openAdditionalTool(page, 'Color Adjust')
  await expect(page.getByLabel('Tone Range')).toHaveValue('highlights')
  await expect(toolDialog(page, 'Outline')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(adjust).toHaveCount(0)
  await expect(toolDialog(page, 'Outline')).toBeVisible()
  await openAdditionalTool(page, 'Color Adjust')
  await expect(page.getByLabel('Tone Range')).toHaveValue('highlights')
})

test('the tool panel header drags inside the viewport and leaves controls alone', async ({ page }) => {
  await openEditor(page)
  await openAdditionalTool(page, 'Color Adjust')
  const panel = toolDialog(page, 'Adjustment')
  const before = await panel.boundingBox()
  const viewport = page.viewportSize()
  expect(before).not.toBeNull()
  expect(viewport).not.toBeNull()
  const head = panel.locator('.draggable-head')
  const headBox = await head.boundingBox()
  expect(headBox).not.toBeNull()
  const startX = headBox!.x + 28
  const startY = headBox!.y + headBox!.height / 2
  const dragX = before!.x + before!.width / 2 > viewport!.width / 2 ? -180 : 180
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + dragX, startY + 70, { steps: 8 })
  await page.mouse.up()
  const moved = await panel.boundingBox()
  expect(moved).not.toBeNull()
  expect(Math.abs(moved!.x - before!.x)).toBeGreaterThan(40)
  expect(moved!.y).toBeGreaterThan(before!.y + 40)

  await page.mouse.move(moved!.x + 28, moved!.y + 16)
  await page.mouse.down()
  await page.mouse.move(4, 4, { steps: 6 })
  await page.mouse.up()
  const clamped = await panel.boundingBox()
  expect(clamped).not.toBeNull()
  expect(clamped!.x).toBeGreaterThanOrEqual(7)
  expect(clamped!.y).toBeGreaterThanOrEqual(7)
  expect(clamped!.x + clamped!.width).toBeLessThanOrEqual(viewport!.width - 7)
  expect(clamped!.y + clamped!.height).toBeLessThanOrEqual(viewport!.height - 7)

  const parked = await panel.boundingBox()
  const hue = page.getByText(/Hue \(-?\d+°\)/)
  const beforeHue = await hue.textContent()
  const slider = panel.locator('input[type="range"]').first()
  const sliderBox = await slider.boundingBox()
  expect(sliderBox).not.toBeNull()
  await page.mouse.move(sliderBox!.x + 8, sliderBox!.y + sliderBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(sliderBox!.x + sliderBox!.width - 8, sliderBox!.y + sliderBox!.height / 2, { steps: 4 })
  await page.mouse.up()
  const afterSlider = await panel.boundingBox()
  expect(Math.abs(afterSlider!.x - parked!.x)).toBeLessThan(2)
  expect(Math.abs(afterSlider!.y - parked!.y)).toBeLessThan(2)
  expect(await hue.textContent()).not.toBe(beforeHue)

  await page.getByLabel('Tone Range').selectOption('shadows')
  await openAdditionalTool(page, 'Outline FX')
  const outline = toolDialog(page, 'Outline')
  await expect(outline).toBeVisible()
  const switched = await outline.boundingBox()
  expect(switched).not.toBeNull()
  expect(Math.abs(switched!.x - parked!.x)).toBeGreaterThan(40)
  await expect(page.getByLabel('Tone Range')).toHaveValue('shadows')
  await openAdditionalTool(page, 'Color Adjust')
  const restored = await panel.boundingBox()
  expect(Math.abs(restored!.x - parked!.x)).toBeLessThan(4)
  expect(Math.abs(restored!.y - parked!.y)).toBeLessThan(4)
})

test('a brush stroke still lands while the text inspector is open', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await openAdditionalTool(page, 'Text Tool')
  await expect(page.getByTestId('text-selection')).toBeVisible()
  await clickPixel(page, 4, 24)
  await expectPixel(page, 4, 24, [255, 255, 255, 255])
  await clickPixel(page, 4, 24)
  await expectPixel(page, 4, 24, RED)
  await expect(page.getByTestId('props-section-text')).toBeVisible()
})

test('tool panels stay inside the viewport and use a bottom sheet on narrow screens', async ({
  page,
}) => {
  await openEditor(page)
  for (const size of VIEWPORTS) {
    await page.setViewportSize(size)
    await openAdditionalTool(page, 'Color Adjust')
    const panel = toolDialog(page, 'Adjustment')
    await expect(panel).toBeVisible()
    if (size.width <= 620) await expect(panel).toHaveClass(/sheet/)
    else await expect(panel).not.toHaveClass(/sheet/)
    const box = await panel.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(-1)
    expect(box!.y).toBeGreaterThanOrEqual(-1)
    expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1)
    expect(box!.y + box!.height).toBeLessThanOrEqual(size.height + 1)
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  }
})

test('the tool panel uses the active theme surface', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByLabel('Studio theme').selectOption('pixquare-classic')
  await page.getByRole('button', { name: 'Close settings' }).click()
  await openAdditionalTool(page, 'Color Adjust')
  const colors = await toolDialog(page, 'Adjustment').evaluate((node) => {
    const style = getComputedStyle(node)
    return {
      background: style.backgroundColor,
      panel: style.getPropertyValue('--panel').trim(),
    }
  })
  expect(colors.background).toBe('rgb(198, 203, 210)')
  expect(colors.panel).toBe('#c6cbd2')
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('the sheet close control accepts a tap', async ({ page }) => {
    await openEditor(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await openAdditionalTool(page, 'Color Adjust')
    const panel = toolDialog(page, 'Adjustment')
    await expect(panel).toHaveClass(/sheet/)
    const before = await panel.boundingBox()
    const head = panel.locator('.draggable-head')
    const headBox = await head.boundingBox()
    expect(before).not.toBeNull()
    expect(headBox).not.toBeNull()
    await page.mouse.move(headBox!.x + 28, headBox!.y + 12)
    await page.mouse.down()
    await page.mouse.move(headBox!.x + 28, headBox!.y - 80, { steps: 4 })
    await page.mouse.up()
    await expect(panel).toHaveClass(/sheet/)
    const after = await panel.boundingBox()
    expect(after).not.toBeNull()
    expect(Math.abs(after!.y + after!.height - (before!.y + before!.height))).toBeLessThan(4)
    await page.getByRole('button', { name: 'Close Adjustment' }).tap()
    await expect(page.getByTestId('tool-panel')).toHaveCount(0)
  })
})
