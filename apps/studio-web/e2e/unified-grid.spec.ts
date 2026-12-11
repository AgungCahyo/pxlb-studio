import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor, readPixel } from './helpers'

test.describe('Unified Grid System E2E', () => {
  test('switches grid types contextually, toggles pixel snap & perspective edit handles, and preserves classic drawing on desktop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)

    // Classic 2D drawing works untouched out of the box (Square default, snap off)
    await clickPixel(page, 2, 2)
    await expectPixel(page, 2, 2, [0, 0, 0, 255])

    // Open Guides & Grids -> opens directly to Grid & Guides tab by default
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Guides & Grids' }).click()
    const dialog = page.getByTestId('guides-grids-dialog')
    await expect(dialog).toBeVisible()

    const settings = page.getByTestId('unified-grid-settings')
    await expect(settings).toBeVisible()

    // Pixel Grid card: both toggles exist and Pixel Snap defaults to off
    await expect(page.getByTestId('grid-pixel-card')).toBeVisible()
    await expect(page.getByTestId('grid-pixel-snap-toggle')).not.toBeChecked()
    await page.getByTestId('grid-pixel-toggle').click()
    await page.getByTestId('grid-pixel-snap-toggle').check()
    await expect(page.getByTestId('grid-pixel-snap-toggle')).toBeChecked()
    await page.getByTestId('grid-pixel-snap-toggle').uncheck()

    // Geometric Grid defaults: Square, hidden, snap off, More Options collapsed
    await expect(page.getByTestId('grid-geometric-card')).toBeVisible()
    await expect(page.getByTestId('grid-type-select')).toHaveValue('square')
    await expect(page.getByTestId('grid-visible-toggle')).not.toBeChecked()
    await expect(page.getByTestId('grid-snap-toggle')).not.toBeChecked()
    await expect(page.getByTestId('grid-advanced-details')).not.toHaveAttribute('open', '')

    // Square exposes WxH, hides dotSize; More Options holds spacing & thickness
    await expect(page.getByTestId('grid-cell-width')).toBeVisible()
    await expect(page.getByTestId('grid-cell-height')).toBeVisible()
    await expect(page.getByTestId('grid-dot-size')).toHaveCount(0)

    // Expand More Options for Geometric Grid
    await page.getByTestId('grid-advanced-details').locator('summary').click()
    await expect(page.getByTestId('grid-spacing-x')).toBeVisible()
    await expect(page.getByTestId('grid-thickness-input')).toBeVisible()

    // Isometric hides cellHeight & spacing, shows tileWidth + advanced iso ratio/guides
    await page.getByTestId('grid-type-select').selectOption('isometric')
    await expect(page.getByTestId('grid-cell-width')).toBeVisible()
    await expect(page.getByTestId('grid-cell-height')).toHaveCount(0)
    await expect(page.getByTestId('grid-spacing-x')).toHaveCount(0)
    await expect(page.getByTestId('grid-iso-ratio-2to1')).toBeVisible()
    await expect(page.getByTestId('grid-iso-guides-toggle')).toBeVisible()

    // Hexagonal exposes orientation selector and rotation, hides iso ratio
    await page.getByTestId('grid-type-select').selectOption('hexagonal')
    await expect(page.getByTestId('grid-hex-orientation')).toBeVisible()
    await expect(page.getByTestId('grid-rotation-input')).toBeVisible()
    await expect(page.getByTestId('grid-iso-ratio-2to1')).toHaveCount(0)

    // Dot exposes dotSize & spacing, hides cellWidth & thickness
    await page.getByTestId('grid-type-select').selectOption('dot')
    await expect(page.getByTestId('grid-dot-size')).toBeVisible()
    await expect(page.getByTestId('grid-spacing-x')).toBeVisible()
    await expect(page.getByTestId('grid-cell-width')).toHaveCount(0)
    await expect(page.getByTestId('grid-thickness-input')).toHaveCount(0)

    // Triangular exposes triangle orientation
    await page.getByTestId('grid-type-select').selectOption('triangular')
    await expect(page.getByTestId('grid-tri-orientation')).toBeVisible()
    await expect(page.getByTestId('grid-cell-width')).toBeVisible()
    await expect(page.getByTestId('grid-cell-height')).toBeVisible()

    // Toggle visible & snap on, then reset back to clean defaults
    await page.getByTestId('grid-visible-toggle').check()
    await page.getByTestId('grid-snap-toggle').check()
    await expect(page.getByTestId('grid-snap-strength-slider')).toBeVisible()

    // Confirm floating panel is non-blocking (.tool-panel without .gallery-backdrop) and only 2 tabs exist
    await expect(dialog).toHaveClass(/tool-panel/)
    await expect(page.locator('.gallery-backdrop[data-testid="guides-grids-dialog"]')).toHaveCount(0)
    await expect(dialog.getByRole('tab')).toHaveCount(2)

    // Draw directly on canvas AND undo while Grid & Guides floating panel remains open
    await page.getByTestId('grid-visible-toggle').check()
    await page.getByTestId('grid-snap-toggle').check()
    await clickPixel(page, 10, 10)
    await expectPixel(page, 10, 10, [0, 0, 0, 255])
    await page.keyboard.press('Control+z')
    await expectPixel(page, 10, 10, [255, 255, 255, 255])

    await page.getByTestId('grid-reset-btn').click()
    await expect(page.getByTestId('grid-type-select')).toHaveValue('square')
    await expect(page.getByTestId('grid-visible-toggle')).not.toBeChecked()
    await expect(page.getByTestId('grid-snap-toggle')).not.toBeChecked()

    // Resize canvas to 256x256 and confirm Perspective Guides sync to document center
    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-group-project').getByRole('button', { name: 'Resize Canvas' }).click()
    await page.getByTestId('resize-width').fill('256')
    await page.getByTestId('resize-height').fill('256')
    await page.getByTestId('resize-apply').click()

    // Perspective Guides card -> switch to 2-Point and enter Edit Guides mode
    await expect(page.getByTestId('grid-perspective-card')).toBeVisible()
    await page.getByTestId('perspective-type-select').selectOption('2-point')
    await page.getByTestId('perspective-advanced-details').locator('summary').click()
    await expect(page.getByTestId('perspective-horizon-y')).toHaveValue('128')
    await page.getByTestId('perspective-edit-btn').click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId('perspective-edit-bar')).toBeVisible()
    await expect(page.getByTestId('perspective-vp-handle-0')).toBeVisible()
    await expect(page.getByTestId('perspective-vp-handle-1')).toBeVisible()
    const horizonHandle = page.getByTestId('perspective-horizon-handle')
    await expect(horizonHandle).toBeVisible()

    // Drag horizon handle; verify it moves and canvas does not receive stray brush pixels
    const hBox = await horizonHandle.boundingBox()
    expect(hBox).not.toBeNull()
    await page.mouse.move(hBox!.x + hBox!.width / 2, hBox!.y + hBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(hBox!.x + hBox!.width / 2, hBox!.y + hBox!.height / 2 + 24, { steps: 6 })
    await page.mouse.up()
    const afterHBox = await horizonHandle.boundingBox()
    expect(afterHBox).not.toBeNull()
    expect(afterHBox!.y).toBeGreaterThan(hBox!.y + 5)

    // Allow React canvas redraw effect to flush, then verify clicking on canvas while editing guides does not paint pixels
    await page.waitForTimeout(100)
    const afterDragPixel = await readPixel(page, 5, 5)
    await clickPixel(page, 5, 5)
    await page.waitForTimeout(50)
    const afterClickPixel = await readPixel(page, 5, 5)
    expect(afterClickPixel).toEqual(afterDragPixel)
    expect(afterClickPixel).not.toEqual([0, 0, 0, 255])

    // Preset switching in floating edit bar
    await page.getByTestId('perspective-preset-1-point').click()
    await expect(page.getByTestId('perspective-vp-handle-0')).toBeVisible()
    await expect(page.getByTestId('perspective-vp-handle-1')).toHaveCount(0)

    // Exit Edit Guides mode with Done
    await page.getByTestId('perspective-edit-done').click()
    await expect(page.getByTestId('perspective-edit-bar')).toHaveCount(0)
  })

  test('adapts Grid Settings and Perspective Edit bar cleanly on mobile viewport without overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    await page.getByTestId('mobile-more-btn').click()
    await page.getByRole('button', { name: 'Guides & Grids' }).click()
    const dialog = page.getByTestId('guides-grids-dialog')
    await expect(dialog).toBeVisible()

    const settings = page.getByTestId('unified-grid-settings')
    await expect(settings).toBeVisible()
    await page.getByTestId('grid-advanced-details').locator('summary').click()
    await page.getByTestId('perspective-advanced-details').locator('summary').click()

    const overflow = await page.evaluate(() => {
      const box = document.querySelector<HTMLElement>('[data-testid="unified-grid-settings"]')!
      return {
        scrollWidth: box.scrollWidth,
        clientWidth: box.clientWidth,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1)
    expect(overflow.docOverflow).toBeLessThanOrEqual(1)

    // Verify Edit Guides opens floating bar and Escape exits cleanly on mobile
    await page.getByTestId('perspective-edit-btn').click()
    await expect(page.getByTestId('perspective-edit-bar')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('perspective-edit-bar')).toHaveCount(0)
  })
})
