import { expect, test } from '@playwright/test'
import { openEditor, zoomPercent } from './helpers'

test('text preview sits on the canvas and scales with zoom', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await page.getByTestId('text-preview-toggle').check()

  const preview = page.getByTestId('text-preview')
  await expect(preview).toBeVisible()
  const before = await preview.boundingBox()
  expect(before).not.toBeNull()
  const ink = await preview.evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (ctx === null) return 0
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 0) count += 1
    }
    return count
  })
  expect(ink).toBeGreaterThan(0)

  const start = await zoomPercent(page)
  const point = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="editor-canvas"]')
    if (!(canvas instanceof HTMLElement)) return null
    const rect = canvas.getBoundingClientRect()
    for (let y = rect.top + 2; y < rect.bottom; y += 16) {
      for (let x = rect.left + 2; x < rect.right; x += 16) {
        const el = document.elementFromPoint(x, y)
        if (el === canvas || el?.classList.contains('text-preview-overlay')) return { x, y }
      }
    }
    return null
  })
  expect(point).not.toBeNull()
  await page.mouse.move(point!.x, point!.y)
  await page.mouse.wheel(0, -120)
  await expect.poll(() => zoomPercent(page)).toBeGreaterThan(start)
  const after = await preview.boundingBox()
  const editor = await page.getByTestId('editor-canvas').boundingBox()
  expect(after).not.toBeNull()
  expect(editor).not.toBeNull()
  expect(after!.width).toBeGreaterThan(before!.width)
  expect(Math.abs(after!.width - editor!.width)).toBeLessThan(2)

  await page.getByPlaceholder('Enter pixel text...').fill('')
  const emptyInk = await preview.evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (ctx === null) return -1
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 0) count += 1
    }
    return count
  })
  expect(emptyInk).toBe(0)

  await page.getByPlaceholder('Enter pixel text...').fill('A\nB')
  await expect.poll(() =>
    preview.evaluate((node) => {
      const canvas = node as HTMLCanvasElement
      const ctx = canvas.getContext('2d')
      if (ctx === null) return 0
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      for (let i = 3; i < data.length; i += 4) {
        if ((data[i] ?? 0) > 0) count += 1
      }
      return count
    }),
  ).toBeGreaterThan(0)

  await page.getByTestId('text-preview-toggle').uncheck()
  await expect(preview).toHaveCount(0)
})
