import { expect, test } from '@playwright/test'
import { clickPixel, openEditor } from './helpers'

test.describe('Adaptive ContextActionRail Visibility', () => {
  test('hides duplicated tool variants when PropertiesPanel is open, restores them when closed or collapsed, and keeps unique actions visible', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)

    const rail = page.getByTestId('contextual-menu')
    const expectUtilitiesVisible = async () => {
      await expect(rail).toBeVisible()
      await expect(rail.getByRole('button', { name: /grid/i })).toBeVisible()
      await expect(rail.getByRole('button', { name: /tiled/i })).toBeVisible()
      await expect(rail.getByRole('button', { name: /fit/i })).toBeVisible()
      await expect(page.getByTestId('export')).toBeVisible()
      await expect(page.getByTestId('rail-toggle-properties')).toBeVisible()
    }

    const expectNoEmptyGroups = async () => {
      const emptyCount = await rail.evaluate((el) => {
        return Array.from(el.querySelectorAll('.context-group')).filter(
          (group) => group.querySelectorAll('button').length === 0,
        ).length
      })
      expect(emptyCount).toBe(0)
      const clipped = await rail.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
      expect(clipped).toBe(false)
    }

    // PropertiesPanel is open by default on 2D desktop
    await expect(page.getByTestId('properties-panel')).toBeVisible()

    // 1. Duplicated tool-variant controls hidden when PropertiesPanel is open
    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('brush-mode-square')).toHaveCount(0)
    await expect(page.getByTestId('brush-mode-more-btn')).toHaveCount(0)
    await expect(page.getByTestId('ctx-pixel-perfect')).toHaveCount(0)
    await expectUtilitiesVisible()
    await expectNoEmptyGroups()

    await page.getByTestId('tool-eraser').click()
    await expect(page.getByTestId('eraser-mode-square')).toHaveCount(0)
    await expect(page.getByTestId('ctx-pixel-perfect')).toHaveCount(0)
    await expectUtilitiesVisible()
    await expectNoEmptyGroups()

    await page.getByTestId('tool-line').click()
    await expect(page.getByTestId('line-curve-mode')).toHaveCount(0)
    await expectUtilitiesVisible()

    await page.getByTestId('tool-rect').click()
    await expect(page.getByTestId('shape-mode-rect-outline')).toHaveCount(0)
    await expectUtilitiesVisible()

    await page.getByTestId('tool-fill').click()
    await expect(page.getByTestId('fill-mode-solid')).toHaveCount(0)
    await expectUtilitiesVisible()

    await page.getByTestId('tool-liquify').click()
    await expect(page.getByTestId('liquify-mode-push')).toHaveCount(0)
    await expectUtilitiesVisible()

    await page.getByTestId('tool-eyedropper').click()
    await expect(page.getByTestId('eyedropper-sampling-mode')).toHaveCount(0)
    await expectUtilitiesVisible()

    // 2. Unique contextual actions remain visible while PropertiesPanel is open
    await page.getByTestId('tool-move').click()
    await expect(page.getByTestId('move-flip-h')).toBeVisible()
    await expect(page.getByTestId('move-flip-v')).toBeVisible()
    await expect(page.getByTestId('move-rot-90')).toBeVisible()
    await expect(page.getByTestId('move-rotsprite')).toBeVisible()
    await expect(page.getByTestId('move-clear')).toBeVisible()
    await expectNoEmptyGroups()

    await page.getByTestId('tool-pan').click()
    await expect(page.getByTestId('pan-zoom-100')).toBeVisible()
    await expect(page.getByTestId('pan-zoom-200')).toBeVisible()
    await expect(page.getByTestId('pan-reset-rotation')).toBeVisible()
    await expectNoEmptyGroups()

    // Lighting tool keeps FX trigger visible
    await page.getByTestId('tool-lighting-menu').click()
    await page.getByTestId('tool-light-brush').click()
    await expect(page.getByTestId('lighting-rail-open-fx')).toBeVisible()
    await expectNoEmptyGroups()

    // Selection clipboard actions stay visible even when switching back to Brush
    await page.getByTestId('tool-brush').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 6, 6)
    await page.getByTestId('tool-selection').click()
    await expect(page.getByTestId('ctx-sel-all')).toBeVisible()
    await expect(page.getByTestId('ctx-sel-invert')).toBeVisible()
    await page.getByTestId('ctx-sel-all').click()
    await expect(page.getByTestId('ctx-selection-actions')).toBeVisible()
    await expect(page.getByTestId('ctx-sel-copy')).toBeVisible()
    await expect(page.getByTestId('ctx-sel-cut')).toBeVisible()
    await expect(page.getByTestId('ctx-sel-duplicate')).toBeVisible()
    await expect(page.getByTestId('ctx-sel-clear')).toBeVisible()
    await expectNoEmptyGroups()

    // 3. Closing PropertiesPanel restores all tool-variant controls & preserves state on reopen
    await page.getByTestId('rail-toggle-properties').click()
    await expect(page.getByTestId('properties-panel')).toHaveCount(0)

    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('brush-mode-square')).toBeVisible()
    await expect(page.getByTestId('ctx-pixel-perfect')).toBeVisible()
    await page.getByTestId('brush-mode-dither').click()
    await page.getByTestId('ctx-pixel-perfect').click()
    await expect(page.getByTestId('ctx-pixel-perfect')).toHaveAttribute('aria-pressed', 'true')

    // Reopen while brush-tips popover is open -> popover closes automatically and variant persists
    await page.getByTestId('brush-mode-more-btn').click()
    await expect(page.getByTestId('brush-tips-popover')).toBeVisible()
    await page.keyboard.press('F4')
    await expect(page.getByTestId('properties-panel')).toBeVisible()
    await expect(page.getByTestId('brush-tips-popover')).toHaveCount(0)
    await expect(page.getByTestId('brush-mode-square')).toHaveCount(0)
    await expect(page.getByTestId('props-brush-mode')).toHaveValue('dither')
    await expect(page.getByTestId('props-pixel-perfect')).toHaveAttribute('aria-pressed', 'true')

    // 4. Test variant persistence across close -> change -> open for Shape, Fill, Liquify, Eyedropper, Line
    await page.getByTestId('properties-close-btn').click()
    await expect(page.getByTestId('properties-panel')).toHaveCount(0)

    await page.getByTestId('tool-rect').click()
    await page.getByTestId('shape-mode-ellipse-filled').click()
    await page.getByTestId('tool-fill').click()
    await page.getByTestId('fill-mode-radial-gradient').click()
    await page.getByTestId('tool-liquify').click()
    await page.getByTestId('liquify-mode-expand').click()
    await page.getByTestId('tool-eyedropper').click()
    await page.getByTestId('eyedropper-sampling-mode').click()
    await page.getByTestId('tool-line').click()
    await page.getByTestId('line-curve-mode').click()

    await page.getByTestId('rail-toggle-properties').click()
    await expect(page.getByTestId('props-bezier-curve')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tool-rect').click()
    await expect(page.getByTestId('props-shape-mode')).toHaveValue('ellipse-filled')
    await page.getByTestId('tool-fill').click()
    await expect(page.getByTestId('props-fill-mode')).toHaveValue('radial-gradient')
    await page.getByTestId('tool-liquify').click()
    await expect(page.getByTestId('props-liquify-mode')).toHaveValue('expand')
    await page.getByTestId('tool-eyedropper').click()
    await expect(page.getByTestId('props-eyedropper-layer')).toHaveAttribute('aria-pressed', 'true')

    // 5. Collapsing PropertiesPanel also restores rail tool variants so controls stay reachable
    await page.getByTestId('properties-collapse-btn').click()
    await expect(page.getByTestId('properties-panel')).toHaveClass(/is-collapsed/)
    await expect(page.getByTestId('eyedropper-sampling-mode')).toBeVisible()
    await expect(page.getByTestId('eyedropper-sampling-mode')).toHaveAttribute('aria-pressed', 'true')
  })

  test('adapts cleanly on tablet viewport without clipping or losing access', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await openEditor(page)

    const rail = page.getByTestId('contextual-menu')
    await expect(rail).toBeVisible()
    const propsVisible = (await page.getByTestId('properties-panel').count()) > 0
    if (propsVisible) {
      await expect(page.getByTestId('brush-mode-square')).toHaveCount(0)
      await page.getByTestId('rail-toggle-properties').click()
    }
    await expect(page.getByTestId('brush-mode-square')).toBeVisible()
    await page.getByTestId('tool-fill').click()
    await expect(page.getByTestId('fill-mode-solid')).toBeVisible()
  })

  test.describe('mobile workspace unaffected', () => {
    test.use({ hasTouch: true })

    test('keeps mobile tool controls accessible inside MobileContextualDock', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openEditor(page)
      await expect(page.getByTestId('properties-panel')).toHaveCount(0)
      await page.getByTestId('mobile-tab-tools').tap()
      await expect(page.getByTestId('props-brush-mode')).toBeVisible()
      await expect(page.getByTestId('props-pixel-perfect')).toBeVisible()
    })
  })
})
