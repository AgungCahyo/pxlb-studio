import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

test.describe('Unified Grid System E2E', () => {
  test('switches grid types contextually, enforces defaults, and preserves classic drawing on desktop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)

    // Classic 2D drawing works untouched out of the box (Square default, snap off)
    await clickPixel(page, 2, 2)
    await expectPixel(page, 2, 2, [0, 0, 0, 255])

    // Open Guides & Grids -> Grids tab
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Guides & Grids' }).click()
    const dialog = page.getByTestId('guides-grids-dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('tab', { name: 'Grids' }).click()

    const settings = page.getByTestId('unified-grid-settings')
    await expect(settings).toBeVisible()

    // Defaults: Square, hidden, snap off, advanced collapsed
    await expect(page.getByTestId('grid-type-select')).toHaveValue('square')
    await expect(page.getByTestId('grid-visible-toggle')).not.toBeChecked()
    await expect(page.getByTestId('grid-snap-toggle')).not.toBeChecked()
    await expect(page.getByTestId('grid-advanced-details')).not.toHaveAttribute('open', '')

    // Square exposes WxH + spacing + origin + offset + thickness, but hides dotSize
    await expect(page.getByTestId('grid-cell-width')).toBeVisible()
    await expect(page.getByTestId('grid-cell-height')).toBeVisible()
    await expect(page.getByTestId('grid-spacing-x')).toBeVisible()
    await expect(page.getByTestId('grid-dot-size')).toHaveCount(0)
    await expect(page.getByTestId('grid-thickness-input')).toBeVisible()

    // Isometric hides cellHeight & spacing, shows tileWidth + advanced iso ratio/guides
    await page.getByTestId('grid-type-select').selectOption('isometric')
    await expect(page.getByTestId('grid-cell-width')).toBeVisible()
    await expect(page.getByTestId('grid-cell-height')).toHaveCount(0)
    await expect(page.getByTestId('grid-spacing-x')).toHaveCount(0)
    await page.getByTestId('grid-advanced-details').locator('summary').click()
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

    await page.getByTestId('grid-reset-btn').click()
    await expect(page.getByTestId('grid-type-select')).toHaveValue('square')
    await expect(page.getByTestId('grid-visible-toggle')).not.toBeChecked()
    await expect(page.getByTestId('grid-snap-toggle')).not.toBeChecked()
  })

  test('adapts Grid Settings cleanly on mobile viewport without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    await page.getByTestId('mobile-more-btn').click()
    await page.getByRole('button', { name: 'Guides & Grids' }).click()
    const dialog = page.getByTestId('guides-grids-dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('tab', { name: 'Grids' }).click()

    const settings = page.getByTestId('unified-grid-settings')
    await expect(settings).toBeVisible()
    await page.getByTestId('grid-advanced-details').locator('summary').click()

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
  })
})
