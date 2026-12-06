import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test.describe('Line tool - Cubic Bezier Curve mode', () => {
  test('toggles curve mode, displays interactive handles, drags handles, and commits curve', async ({ page }) => {
    await openEditor(page)

    // Wait for the canvas to be ready
    const canvas = page.getByTestId('editor-canvas')
    await expect(canvas).toBeVisible()

    // Select the line tool (key 'L' or click tool-line)
    await page.keyboard.press('l')

    // Find and click the Cubic Bezier Curve mode button in context rail
    const curveBtn = page.locator('button[title*="Kurva"], button[title*="Curve"], button[aria-label*="Kurva"], button[aria-label*="Curve"]').first()
    await expect(curveBtn).toBeVisible()
    await curveBtn.click()
    await expect(curveBtn).toHaveClass(/active/)

    // Draw a line on the canvas from (100, 100) to (200, 150)
    const box = await canvas.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return

    const startX = box.x + 80
    const startY = box.y + 80
    const endX = box.x + 220
    const endY = box.y + 160

    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(endX, endY, { steps: 5 })
    await page.mouse.up()

    // Interactive curve overlay, handles, and toolbar should appear
    const overlay = page.getByTestId('curve-overlay')
    await expect(overlay).toBeVisible()

    const handle1 = page.getByTestId('curve-handle-1')
    const handle2 = page.getByTestId('curve-handle-2')
    await expect(handle1).toBeVisible()
    await expect(handle2).toBeVisible()

    const applyBtn = page.getByTestId('curve-apply')
    const cancelBtn = page.getByTestId('curve-cancel')
    await expect(applyBtn).toBeVisible()
    await expect(cancelBtn).toBeVisible()

    // Drag handle 1 to curve the line
    const h1Box = await handle1.boundingBox()
    expect(h1Box).not.toBeNull()
    if (h1Box) {
      await page.mouse.move(h1Box.x + h1Box.width / 2, h1Box.y + h1Box.height / 2)
      await page.mouse.down()
      await page.mouse.move(h1Box.x + 40, h1Box.y - 40, { steps: 5 })
      await page.mouse.up()
    }

    // Drag handle 2
    const h2Box = await handle2.boundingBox()
    expect(h2Box).not.toBeNull()
    if (h2Box) {
      await page.mouse.move(h2Box.x + h2Box.width / 2, h2Box.y + h2Box.height / 2)
      await page.mouse.down()
      await page.mouse.move(h2Box.x - 30, h2Box.y + 40, { steps: 5 })
      await page.mouse.up()
    }

    // Apply the curve
    await applyBtn.click()

    // Overlay and handles should be dismissed
    await expect(overlay).not.toBeVisible()
    await expect(handle1).not.toBeVisible()
    await expect(handle2).not.toBeVisible()
    await expect(applyBtn).not.toBeVisible()
  })

  test('cancelling curve dismisses handles and reverts working buffer', async ({ page }) => {
    await openEditor(page)

    const canvas = page.getByTestId('editor-canvas')
    await expect(canvas).toBeVisible()

    // Select line tool
    await page.keyboard.press('l')

    // Activate curve mode
    const curveBtn = page.locator('button[title*="Kurva"], button[title*="Curve"], button[aria-label*="Kurva"], button[aria-label*="Curve"]').first()
    await expect(curveBtn).toBeVisible()
    await curveBtn.click()

    const box = await canvas.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return

    // Draw line
    await page.mouse.move(box.x + 100, box.y + 100)
    await page.mouse.down()
    await page.mouse.move(box.x + 200, box.y + 100, { steps: 5 })
    await page.mouse.up()

    const cancelBtn = page.getByTestId('curve-cancel')
    await expect(cancelBtn).toBeVisible()

    // Cancel the curve
    await cancelBtn.click()

    await expect(page.getByTestId('curve-overlay')).not.toBeVisible()
    await expect(page.getByTestId('curve-handle-1')).not.toBeVisible()
  })
})
