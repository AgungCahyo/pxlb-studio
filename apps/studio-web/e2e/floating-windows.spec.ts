import { expect, test, type Page } from '@playwright/test'
import { clickPixel, expectPixel, openEditor, surfaceTransform, toolDialog } from './helpers'

const RED = [229, 72, 77, 255] as const

async function openTool(page: Page, name: string): Promise<void> {
  const mobileMore = page.getByTestId('mobile-more-btn')
  if ((await mobileMore.count()) > 0 && (await mobileMore.isVisible())) {
    await mobileMore.click()
  } else {
    await page.getByTestId('additional-tools').click()
  }
  await page.getByRole('button', { name }).click()
}

async function zIndexOf(page: Page, title: string): Promise<number> {
  return toolDialog(page, title).evaluate((element) => Number(getComputedStyle(element).zIndex))
}

async function dragHeader(page: Page, title: string, dx: number, dy: number): Promise<void> {
  const head = toolDialog(page, title).locator('.draggable-head')
  const box = await head.boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + 36, box!.y + box!.height / 2)
  await page.mouse.down()
  await page.mouse.move(box!.x + 36 + dx, box!.y + box!.height / 2 + dy, { steps: 6 })
  await page.mouse.up()
}

test('several additional tools stay open, keep their state, and stack like windows', async ({ page }) => {
  await openEditor(page)
  await openTool(page, 'Color Adjust')
  await page.getByLabel('Tone Range').selectOption('highlights')
  await openTool(page, 'Outline FX')
  await openTool(page, 'Levels')
  await expect(toolDialog(page, 'Adjustment')).toBeVisible()
  await expect(toolDialog(page, 'Outline')).toBeVisible()
  await expect(toolDialog(page, 'Levels')).toBeVisible()
  await expect(page.getByLabel('Tone Range')).toHaveValue('highlights')
  await expect.poll(async () => (await zIndexOf(page, 'Levels')) - (await zIndexOf(page, 'Outline'))).toBeGreaterThan(0)
  await expect.poll(async () => (await zIndexOf(page, 'Outline')) - (await zIndexOf(page, 'Adjustment'))).toBeGreaterThan(0)

  await dragHeader(page, 'Outline', 80, 40)
  await expect.poll(async () => (await zIndexOf(page, 'Outline')) - (await zIndexOf(page, 'Levels'))).toBeGreaterThan(0)

  await toolDialog(page, 'Adjustment').click({ position: { x: 24, y: 36 } })
  await expect.poll(async () => (await zIndexOf(page, 'Adjustment')) - (await zIndexOf(page, 'Outline'))).toBeGreaterThan(0)
  const outline = await toolDialog(page, 'Outline').boundingBox()
  const viewport = page.viewportSize()
  expect(outline).not.toBeNull()
  expect(viewport).not.toBeNull()
  expect(outline!.x).toBeGreaterThanOrEqual(7)
  expect(outline!.y).toBeGreaterThanOrEqual(7)
  expect(outline!.x + outline!.width).toBeLessThanOrEqual(viewport!.width - 7)
  expect(outline!.y + outline!.height).toBeLessThanOrEqual(viewport!.height - 7)
})

test('the handy joystick header drags without panning the canvas', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 20, 20)
  await expectPixel(page, 20, 20, RED)
  await page.getByTestId('additional-tools').click()
  await page.getByText('Handy Joystick').click()
  const joystick = page.getByTestId('handy-joystick')
  await expect(joystick).toBeVisible()
  const before = await joystick.boundingBox()
  const beforePan = await surfaceTransform(page)
  expect(before).not.toBeNull()
  const handle = page.getByTestId('joystick-drag-handle')
  const handleBox = await handle.boundingBox()
  expect(handleBox).not.toBeNull()
  await page.mouse.move(handleBox!.x + 18, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox!.x + 90, handleBox!.y + 50, { steps: 6 })
  await page.mouse.up()
  const moved = await joystick.boundingBox()
  expect(moved).not.toBeNull()
  expect(Math.abs(moved!.x - before!.x)).toBeGreaterThan(30)
  expect(moved!.x).toBeGreaterThanOrEqual(7)
  expect(moved!.y).toBeGreaterThanOrEqual(7)
  expect(await surfaceTransform(page)).toBe(beforePan)
  await page.getByRole('button', { name: 'Nudge Right' }).click()
  await expectPixel(page, 21, 20, RED)
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a touch drag on the joystick header moves the panel', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('additional-tools').click()
    await page.getByText('Handy Joystick').click()
    const joystick = page.getByTestId('handy-joystick')
    const handle = page.getByTestId('joystick-drag-handle')
    const box = await handle.boundingBox()
    expect(box).not.toBeNull()
    const before = await joystick.boundingBox()
    const from = { x: box!.x + 18, y: box!.y + box!.height / 2 }
    const to = { x: from.x + 72, y: from.y + 36 }
    await page.evaluate(({ from, to }) => {
      const target = document.elementFromPoint(from.x, from.y)
      if (!(target instanceof Element)) throw new Error('joystick handle is missing')
      const fire = (type: string, x: number, y: number, buttons: number): void => {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            pointerId: 1,
            pointerType: 'touch',
            buttons,
          }),
        )
      }
      fire('pointerdown', from.x, from.y, 1)
      fire('pointermove', to.x, to.y, 1)
      fire('pointerup', to.x, to.y, 0)
    }, { from, to })
    const moved = await joystick.boundingBox()
    expect(moved).not.toBeNull()
    expect(Math.abs(moved!.x - (before?.x ?? 0))).toBeGreaterThan(20)
    await page.getByRole('button', { name: 'Nudge Down' }).tap()
  })
})

test('stacked panels stay usable on tablet and mobile', async ({ page }) => {
  await openEditor(page)
  for (const size of [
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ] as const) {
    await page.setViewportSize(size)
    await openTool(page, 'Color Adjust')
    await openTool(page, 'Levels')
    const adjust = toolDialog(page, 'Adjustment')
    const levels = toolDialog(page, 'Levels')
    await expect(adjust).toBeVisible()
    await expect(levels).toBeVisible()
    const front = await levels.boundingBox()
    expect(front).not.toBeNull()
    expect(front!.x).toBeGreaterThanOrEqual(-1)
    expect(front!.y).toBeGreaterThanOrEqual(-1)
    expect(front!.x + front!.width).toBeLessThanOrEqual(size.width + 1)
    expect(front!.y + front!.height).toBeLessThanOrEqual(size.height + 1)
    if (size.width <= 620) {
      await expect(levels).toHaveClass(/sheet/)
      await expect.poll(async () => (await zIndexOf(page, 'Levels')) - (await zIndexOf(page, 'Adjustment'))).toBeGreaterThan(0)
    }
    await page.getByRole('button', { name: 'Close Levels' }).click()
    await page.getByRole('button', { name: 'Close Adjustment' }).click()
  }
})
