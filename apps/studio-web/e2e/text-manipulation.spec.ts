import { expect, test, type Page } from '@playwright/test'
import { openEditor, parkToolDialog, surfaceTransform, zoomPercent } from './helpers'

async function openText(page: Page): Promise<void> {
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await expect(page.getByTestId('text-selection')).toBeVisible()
}

test('text can be moved and resized on the canvas and undone', async ({ page }) => {
  await openEditor(page)
  await openText(page)
  await parkToolDialog(page, 'Text')
  const xField = page.getByLabel('Text position X')
  const startX = Number(await xField.inputValue())
  const selection = page.getByTestId('text-selection')
  const before = await selection.boundingBox()
  expect(before).not.toBeNull()
  await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2)
  await page.mouse.down()
  await page.mouse.move(before!.x + before!.width / 2 + 80, before!.y + before!.height / 2 + 48, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => Number(await xField.inputValue())).toBeGreaterThan(startX)

  const movedX = Number(await xField.inputValue())
  const handle = page.getByTestId('text-handle-se')
  const handleBox = await handle.boundingBox()
  expect(handleBox).not.toBeNull()
  const size = page.getByText(/Size \(\d+px\)/)
  const sizeBefore = await size.textContent()
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox!.x + 70, handleBox!.y + 70, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => size.textContent()).not.toBe(sizeBefore)

  await page.keyboard.press('Control+Z')
  await expect.poll(async () => size.textContent()).toBe(sizeBefore)
  await page.keyboard.press('Control+Z')
  await expect.poll(async () => Number(await xField.inputValue())).toBe(startX)
  await page.keyboard.press('Control+Y')
  await expect.poll(async () => Number(await xField.inputValue())).toBe(movedX)

  const zoomStart = await zoomPercent(page)
  const boxBeforeZoom = await selection.boundingBox()
  const center = await selection.boundingBox()
  await page.mouse.move(center!.x + center!.width / 2, center!.y + 4)
  await page.mouse.wheel(0, -240)
  await expect.poll(() => zoomPercent(page)).toBeGreaterThan(zoomStart)
  const boxAfterZoom = await selection.boundingBox()
  expect(boxAfterZoom!.width).toBeGreaterThan(boxBeforeZoom!.width)

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('text-selection')).toHaveCount(0)
  await page.getByTestId('tool-pan').click()
  await expect(page.getByTestId('tool-pan')).toHaveAttribute('aria-pressed', 'true')
  const beforePan = await surfaceTransform(page)
  const canvas = await page.getByTestId('editor-canvas').boundingBox()
  expect(canvas).not.toBeNull()
  await page.mouse.move(canvas!.x + canvas!.width / 2, canvas!.y + canvas!.height / 2)
  await page.mouse.down()
  await page.mouse.move(canvas!.x + canvas!.width / 2 + 50, canvas!.y + canvas!.height / 2 + 30, { steps: 6 })
  await page.mouse.up()
  expect(await surfaceTransform(page)).not.toBe(beforePan)
  await openText(page)
  expect(Number(await xField.inputValue())).toBe(movedX)

  await page.getByTestId('tool-brush').click()
  const countInk = (): Promise<number> =>
    page.getByTestId('editor-canvas').evaluate((element) => {
      const canvas = element as HTMLCanvasElement
      const context = canvas.getContext('2d')
      if (context === null) return 0
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] ?? 255
        const g = data[i + 1] ?? 255
        const b = data[i + 2] ?? 255
        if (r < 250 || g < 250 || b < 250) count += 1
      }
      return count
    })
  const beforeInk = await countInk()
  await page.getByRole('button', { name: 'Stamp Text onto Active Cel' }).click()
  await expect(page.getByTestId('tool-panel')).toHaveCount(0)
  expect(await countInk()).toBeGreaterThan(beforeInk)
  await page.keyboard.press('Control+Z')
  expect(await countInk()).toBe(beforeInk)
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a touch drag moves the text selection', async ({ page }) => {
    await openEditor(page)
    await openText(page)
    await parkToolDialog(page, 'Text')
    const xField = page.getByLabel('Text position X')
    const startX = Number(await xField.inputValue())
    const selection = page.getByTestId('text-selection')
    const box = await selection.boundingBox()
    expect(box).not.toBeNull()
    await selection.dragTo(selection, {
      sourcePosition: { x: box!.width / 2, y: box!.height / 2 },
      targetPosition: { x: box!.width / 2 + 60, y: box!.height / 2 + 30 },
    })
    await expect.poll(async () => Number(await xField.inputValue())).toBeGreaterThan(startX)
  })
})
