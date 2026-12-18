import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { clickPixel, expectPixel, openEditor, surfaceTransform, zoomPercent } from './helpers'

const PAPER: readonly [number, number, number, number] = [255, 255, 255, 255]

async function openText(page: Page): Promise<void> {
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await expect(page.getByTestId('text-selection')).toBeVisible()
  await expect(page.getByTestId('text-preview-status')).toHaveText('Preview — not stamped')
}

async function placeText(page: Page, x: number, y: number): Promise<void> {
  const xField = page.getByLabel('Text position X')
  const yField = page.getByLabel('Text position Y')
  await xField.fill(String(x))
  await xField.press('Enter')
  await yField.fill(String(y))
  await yField.press('Enter')
  await page.getByText('Preview only. These pixels are not part of the artwork until you stamp.').click()
}

async function previewInk(page: Page): Promise<number> {
  return page.getByTestId('text-preview').evaluate((element) => {
    const canvas = element as HTMLCanvasElement
    const context = canvas.getContext('2d')
    if (context === null) return 0
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i + 3] ?? 0) > 0) count += 1
    }
    return count
  })
}

async function artworkInk(page: Page): Promise<number> {
  return page.getByTestId('editor-canvas').evaluate((element) => {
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
}

test('each resize handle changes size from its own direction', async ({ page }) => {
  await openEditor(page)
  await openText(page)
  await placeText(page, 4, 10)
  const xField = page.getByLabel('Text position X')
  const yField = page.getByLabel('Text position Y')
  const size = page.getByText(/Size \(\d+px\)/)
  const handles = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'] as const
  const drag: Record<(typeof handles)[number], readonly [number, number]> = {
    n: [0, -70],
    s: [0, 70],
    e: [70, 0],
    w: [-70, 0],
    nw: [-56, -56],
    ne: [56, -56],
    sw: [-56, 56],
    se: [56, 56],
  }

  for (const handle of handles) {
    const [dx, dy] = drag[handle]
    const sizeBefore = await size.textContent()
    const xBefore = Number(await xField.inputValue())
    const yBefore = Number(await yField.inputValue())
    const box = await page.getByTestId(`text-handle-${handle}`).boundingBox()
    expect(box, handle).not.toBeNull()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.down()
    await page.mouse.move(box!.x + box!.width / 2 + dx, box!.y + box!.height / 2 + dy, { steps: 6 })
    await page.mouse.up()
    await expect.poll(async () => size.textContent(), { message: handle }).not.toBe(sizeBefore)
    const xAfter = Number(await xField.inputValue())
    const yAfter = Number(await yField.inputValue())
    const keepsX = handle === 'e' || handle === 's' || handle === 'se' || handle === 'n' || handle === 'ne'
    const keepsY = handle === 'e' || handle === 's' || handle === 'se' || handle === 'w' || handle === 'sw'
    if (keepsX) expect(xAfter, handle).toBe(xBefore)
    if (keepsY) expect(yAfter, handle).toBe(yBefore)
    if (!keepsX) expect(xAfter, handle).not.toBe(xBefore)
    if (!keepsY) expect(yAfter, handle).not.toBe(yBefore)
    expect(Number((await size.textContent())?.replace(/\D/g, ''))).toBeGreaterThanOrEqual(5)
    await page.keyboard.press('Control+Z')
    await expect.poll(async () => size.textContent(), { message: handle }).toBe(sizeBefore)
    await expect.poll(async () => Number(await xField.inputValue()), { message: handle }).toBe(xBefore)
    await expect.poll(async () => Number(await yField.inputValue()), { message: handle }).toBe(yBefore)
  }
})

test('document movement stays on the same pixel at two zoom levels', async ({ page }) => {
  await openEditor(page)
  await openText(page)
  await placeText(page, 6, 10)
  const xField = page.getByLabel('Text position X')

  for (const preset of ['800%', '400%']) {
    await page.getByTestId('zoom-value').click()
    await page.getByRole('menuitem', { name: preset, exact: true }).click()
    await expect.poll(() => zoomPercent(page)).toBe(Number(preset.replace('%', '')))
    const start = Number(await xField.inputValue())
    const yStart = Number(await page.getByLabel('Text position Y').inputValue())
    const selection = page.getByTestId('text-selection')
    const box = await selection.boundingBox()
    expect(box).not.toBeNull()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.down()
    await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2, { steps: 6 })
    await page.mouse.up()
    await expect.poll(async () => Number(await xField.inputValue())).toBeGreaterThan(start)
    const moved = Number(await xField.inputValue()) - start
    const zoom = (await zoomPercent(page)) / 100
    expect(Math.abs(moved - 40 / zoom)).toBeLessThan(2)
    expect(Number(await page.getByLabel('Text position Y').inputValue())).toBe(yStart)
    await page.keyboard.press('Control+Z')
    await expect.poll(async () => Number(await xField.inputValue())).toBe(start)
  }
})

test('the preview leaves with the panel, the tool, and the project', async ({ page }) => {
  await openEditor(page)
  await openText(page)
  const text = page.getByPlaceholder('Enter pixel text...')
  await expect(text).toHaveValue('PIXEL')
  const before = await previewInk(page)

  await text.fill('Z')
  await expect.poll(() => previewInk(page)).not.toBe(before)
  await page.getByLabel('Font').selectOption('serif')
  await expect(page.getByLabel('Font')).toHaveValue('serif')
  await expect(page.getByTestId('text-preview')).toBeVisible()

  const size = page.getByText(/Size \(\d+px\)/)
  const sizeBefore = await size.textContent()
  const slider = page.locator('[data-testid="props-section-text"] input[type="range"]').first()
  const sliderBox = await slider.boundingBox()
  expect(sliderBox).not.toBeNull()
  await page.mouse.move(sliderBox!.x + sliderBox!.width - 8, sliderBox!.y + sliderBox!.height / 2)
  await page.mouse.down()
  await page.mouse.up()
  await expect.poll(async () => size.textContent()).not.toBe(sizeBefore)

  await page.getByRole('button', { name: 'Text color' }).click()
  await page.getByTestId('active-color').fill('#e5484d')
  await expect.poll(() =>
    page.getByTestId('text-preview').evaluate((element) => {
      const canvas = element as HTMLCanvasElement
      const context = canvas.getContext('2d')
      if (context === null) return false
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] ?? 0
        const g = data[i + 1] ?? 0
        const b = data[i + 2] ?? 0
        const a = data[i + 3] ?? 0
        if (a > 200 && r > 200 && g < 120 && b < 120) return true
      }
      return false
    }),
  ).toBe(true)
  await page.getByRole('button', { name: 'Text color' }).click()

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('text-selection')).toHaveCount(0)
  await expect(page.getByTestId('text-preview')).toHaveCount(0)
  await page.getByTestId('tool-pan').click()
  const beforePan = await surfaceTransform(page)
  const canvas = await page.getByTestId('editor-canvas').boundingBox()
  expect(canvas).not.toBeNull()
  await page.mouse.move(canvas!.x + 20, canvas!.y + 20)
  await page.mouse.down()
  await page.mouse.move(canvas!.x + 70, canvas!.y + 50, { steps: 4 })
  await page.mouse.up()
  expect(await surfaceTransform(page)).not.toBe(beforePan)

  await openText(page)
  await expect(text).toHaveValue('Z')
  await page.getByTestId('additional-tools').click({ force: true })
  await page.getByRole('button', { name: 'Outline FX' }).click()
  await expect(page.getByRole('dialog', { name: 'Outline' })).toBeVisible()
  await expect(page.getByTestId('text-preview-status')).toBeVisible()
  await page.getByTestId('text-mode-done').click()
  await expect(page.getByTestId('text-selection')).toHaveCount(0)
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await expect(page.getByTestId('text-preview-status')).toBeVisible()
  await expect(text).toHaveValue('Z')

  const propsPanel = page.getByTestId('properties-panel')
  await expect(page.getByTestId('props-section-text')).toBeVisible()
  await page.getByTestId('properties-dock-side').selectOption('floating')
  const panelBox = await propsPanel.boundingBox()
  expect(panelBox).not.toBeNull()
  await page.mouse.move(panelBox!.x + 120, panelBox!.y + 12)
  await page.mouse.down()
  await page.mouse.move(760, 160, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await propsPanel.boundingBox())?.x ?? 0).toBeGreaterThan(400)
  await page.getByTestId('properties-dock-side').selectOption('right')
  await page.getByTestId('new-document').click()
  await page.getByTestId('new-name').fill('Other study')
  await page.getByTestId('new-create').click()
  await expect(page.getByTestId('document-title')).toHaveText('Other study')
  await expect(page.getByTestId('text-selection')).toHaveCount(0)
  await expect(page.getByTestId('text-preview')).toHaveCount(0)
  await page.keyboard.press('Control+Z')
  await expect(page.getByTestId('text-preview')).toHaveCount(0)
})

test('stamped text is pixels, and export keeps them without restoring the preview', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#111111')
  await openText(page)
  await clickPixel(page, 24, 24)
  await expectPixel(page, 24, 24, PAPER)
  const before = await artworkInk(page)
  await page.getByRole('button', { name: 'Stamp Text onto Active Cel' }).click()
  await expect(page.getByTestId('text-preview-status')).toHaveCount(0)
  await expect(page.getByTestId('props-section-text')).toHaveCount(0)
  expect(await artworkInk(page)).toBeGreaterThan(before)

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export').click()
  const download = await downloadPromise
  const downloadPath = await download.path()
  expect(downloadPath).not.toBeNull()
  const bytes = await readFile(downloadPath!)
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  const exportedInk = await page.evaluate(async (encoded) => {
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    if (context === null) return 0
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 255
      const g = data[i + 1] ?? 255
      const b = data[i + 2] ?? 255
      if (r < 250 || g < 250 || b < 250) count += 1
    }
    return count
  }, bytes.toString('base64'))
  expect(exportedInk).toBeGreaterThan(0)

  await page.keyboard.press('Control+Z')
  expect(await artworkInk(page)).toBe(before)
  await expect(page.getByTestId('text-preview')).toHaveCount(0)
  await page.keyboard.press('Control+Y')
  expect(await artworkInk(page)).toBeGreaterThan(before)
  await expect(page.getByTestId('text-preview-status')).toHaveCount(0)
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a touch drag moves the text selection', async ({ page }) => {
    await openEditor(page)
    await openText(page)
    const xField = page.getByLabel('Text position X')
    const startX = Number(await xField.inputValue())
    const selection = page.getByTestId('text-selection')
    const box = await selection.boundingBox()
    expect(box).not.toBeNull()
    await selection.dragTo(selection, {
      sourcePosition: { x: box!.width / 2, y: box!.height / 2 },
      targetPosition: { x: box!.width / 2 + 60, y: box!.height / 2 + 24 },
    })
    await expect.poll(async () => Number(await xField.inputValue())).toBeGreaterThan(startX)
  })
})
