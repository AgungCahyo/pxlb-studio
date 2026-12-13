import { expect, test } from '@playwright/test'
import {
  canvasSize,
  clickPixel,
  dragPixels,
  expectPixel,
  openEditor,
  readPixel,
} from './helpers'

test.describe('canvas resize reliability', () => {
  test('grows, shrinks, preserves anchored pixels, prevents active-session crash, supports lock-aspect Enter, undo/redo, and save/reopen persistence', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await openEditor(page, { backgroundKind: 'transparent' })
    expect(await canvasSize(page)).toEqual({ width: 32, height: 32 })

    // Paint a non-transparent pixel at (2, 2)
    await clickPixel(page, 2, 2)
    const painted = await readPixel(page, 2, 2)
    expect(painted[3]).toBeGreaterThan(200)

    // Start an active marquee selection + nudge session (previously crashed resize with IndexSizeError!)
    await page.getByTestId('tool-selection').click()
    await dragPixels(page, { x: 1, y: 1 }, { x: 5, y: 5 })
    await page.keyboard.press('ArrowRight')
    await expectPixel(page, 3, 2, painted as [number, number, number, number])

    // Open Resize Canvas with active nudge session and apply Lock aspect + Enter -> 64x64
    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-group-project').getByRole('button', { name: 'Resize Canvas' }).click()
    await expect(page.getByTestId('canvas-resize-dialog')).toBeVisible()

    await page.getByLabel('Lock aspect ratio').check()
    await page.getByTestId('resize-width').fill('64')
    await page.getByTestId('resize-width').press('Enter')

    await expect(page.getByTestId('canvas-resize-dialog')).toBeHidden()
    expect(await canvasSize(page)).toEqual({ width: 64, height: 64 })
    await expect(page.getByTestId('studio-error-boundary')).toHaveCount(0)

    // Centered anchor (+16, +16) moved nudged pixel (3, 2) -> (19, 18)
    await expectPixel(page, 19, 18, painted as [number, number, number, number])

    // Make a marquee selection on 64x64, then Undo across resize back to 32x32 -> no crash & clean selection clear
    await page.getByTestId('tool-selection').click()
    await dragPixels(page, { x: 10, y: 10 }, { x: 20, y: 20 })
    await page.keyboard.press('Control+z')
    expect(await canvasSize(page)).toEqual({ width: 32, height: 32 })
    await expect(page.getByTestId('studio-error-boundary')).toHaveCount(0)
    await expectPixel(page, 3, 2, painted as [number, number, number, number])

    // Redo back to 64x64 -> dimensions and pixels return
    await page.keyboard.press('Control+y')
    expect(await canvasSize(page)).toEqual({ width: 64, height: 64 })
    await expectPixel(page, 19, 18, painted as [number, number, number, number])

    // Shrink back to 48x32 anchored top-left (0, 0) preserves (19, 18) cleanly and crops edge
    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-group-project').getByRole('button', { name: 'Resize Canvas' }).click()
    await page.getByLabel('Lock aspect ratio').uncheck()
    await page.getByTestId('resize-width').fill('48')
    await page.getByTestId('resize-height').fill('32')
    await page.getByLabel('Anchor 0,0').click()
    await page.getByTestId('resize-apply').click()

    expect(await canvasSize(page)).toEqual({ width: 48, height: 32 })
    await expectPixel(page, 19, 18, painted as [number, number, number, number])

    // Save project, reload page -> resized dims and pixel intact
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    expect(await canvasSize(page)).toEqual({ width: 48, height: 32 })
    await expectPixel(page, 19, 18, painted as [number, number, number, number])

    // Mobile viewport check: open Resize Canvas via mobile overflow / dialog & resize to 36x24
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await page.getByTestId('mobile-more-btn').click()
    await page.getByRole('button', { name: 'Resize Canvas', exact: true }).click()
    await expect(page.getByTestId('canvas-resize-dialog')).toBeVisible()
    await page.getByTestId('resize-width').fill('36')
    await page.getByTestId('resize-height').fill('24')
    await page.getByTestId('resize-apply').click()
    await expect(page.getByTestId('canvas-resize-dialog')).toBeHidden()
    expect(await canvasSize(page)).toEqual({ width: 36, height: 24 })
    await expect(page.getByTestId('studio-error-boundary')).toHaveCount(0)

    expect(errors).toEqual([])
  })
})
