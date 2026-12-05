import { expect, test } from '@playwright/test'
import { clickPixel, openEditor, pixelCenter, readPixel } from './helpers'

test.describe('UI polish & interaction consistency', () => {
  test('dropdowns and popovers close on Escape and restore focus to trigger', async ({ page }) => {
    await openEditor(page)

    // 1. Layer types menu
    const addLayerTypes = page.getByTestId('add-layer-types')
    await addLayerTypes.click()
    const layerTypePopover = page.getByTestId('layer-type-popover')
    await expect(layerTypePopover).toBeVisible()
    await expect(addLayerTypes).toHaveAttribute('aria-expanded', 'true')

    await page.keyboard.press('Escape')
    await expect(layerTypePopover).toBeHidden()
    await expect(addLayerTypes).toBeFocused()

    // 2. Zoom status popover
    const zoomBtn = page.getByTestId('status-zoom-btn')
    await zoomBtn.click()
    const zoomMenu = page.getByTestId('zoom-presets-menu')
    await expect(zoomMenu).toBeVisible()
    await expect(zoomBtn).toHaveAttribute('aria-expanded', 'true')

    await page.keyboard.press('Escape')
    await expect(zoomMenu).toBeHidden()
    await expect(zoomBtn).toBeFocused()

    // 3. New Document popover
    const newDocBtn = page.getByTestId('new-document')
    await newDocBtn.click()
    const newDocPopover = page.getByTestId('new-document-popover')
    await expect(newDocPopover).toBeVisible()
    await expect(newDocBtn).toHaveAttribute('aria-expanded', 'true')

    await page.keyboard.press('Escape')
    await expect(newDocPopover).toBeHidden()
    await expect(newDocBtn).toBeFocused()
  })

  test('tablists support WAI-ARIA ArrowLeft, ArrowRight, Home, and End roving focus', async ({ page }) => {
    await openEditor(page)

    // Open Settings dialog
    await page.getByTestId('settings').click()
    const settingsDialog = page.getByTestId('settings-dialog')
    await expect(settingsDialog).toBeVisible()

    const appearanceTab = page.getByTestId('settings-tab-appearance')
    const workspaceTab = page.getByTestId('settings-tab-workspace')
    const inputTab = page.getByTestId('settings-tab-input')
    const storageTab = page.getByTestId('settings-tab-storage')

    await appearanceTab.focus()
    await expect(appearanceTab).toBeFocused()
    await expect(appearanceTab).toHaveAttribute('aria-selected', 'true')

    // ArrowRight moves to next tab (workspace)
    await page.keyboard.press('ArrowRight')
    await expect(workspaceTab).toBeFocused()
    await expect(workspaceTab).toHaveAttribute('aria-selected', 'true')

    // ArrowRight again to input tab
    await page.keyboard.press('ArrowRight')
    await expect(inputTab).toBeFocused()
    await expect(inputTab).toHaveAttribute('aria-selected', 'true')

    // Verify input tab is structured into unified studio-section cards
    await expect(page.getByTestId('settings-section-drawing-tools')).toBeVisible()
    await expect(page.getByTestId('settings-section-drawing-gestures')).toBeVisible()
    await expect(page.getByTestId('settings-section-drawing-input')).toBeVisible()

    // End key moves to last tab (storage)
    await page.keyboard.press('End')
    await expect(storageTab).toBeFocused()
    await expect(storageTab).toHaveAttribute('aria-selected', 'true')

    // Home key moves back to first tab (appearance)
    await page.keyboard.press('Home')
    await expect(appearanceTab).toBeFocused()
    await expect(appearanceTab).toHaveAttribute('aria-selected', 'true')

    // Test zero-match search empty state in keyboard shortcuts
    const shortcutsTab = page.getByTestId('settings-tab-shortcuts')
    await shortcutsTab.click()
    await expect(shortcutsTab).toHaveAttribute('aria-selected', 'true')

    const shortcutSearch = page.getByTestId('shortcuts-search')
    await shortcutSearch.fill('xyz987nonexistent')
    const shortcutsEmpty = page.getByTestId('shortcuts-empty-state')
    await expect(shortcutsEmpty).toBeVisible()
    await expect(shortcutsEmpty).toContainText('xyz987nonexistent')

    // Test zero-match search empty state in icon pack inside Custom Icons & Font disclosure
    await appearanceTab.click()
    await page.getByTestId('settings-custom-assets-toggle').click()
    const iconSearch = page.getByTestId('icon-pack-search')
    await iconSearch.fill('xyz987nonexistent')
    const iconEmpty = page.getByTestId('icon-pack-empty-state')
    await expect(iconEmpty).toBeVisible()
    await expect(iconEmpty).toContainText('xyz987nonexistent')

    // Escape closes settings modal
    await page.keyboard.press('Escape')
    await expect(settingsDialog).toBeHidden()
  })

  test('numeric inputs revert uncommitted draft or error on Escape key', async ({ page }) => {
    await openEditor(page)

    // Open New Document popover
    await page.getByTestId('new-document').click()
    const widthInput = page.getByTestId('new-width')
    await expect(widthInput).toHaveValue('32')

    // Enter dirty draft
    await widthInput.click()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('999')
    await expect(widthInput).toHaveValue('999')

    // Pressing Escape should revert dirty input back to 32 and keep popover open
    await page.keyboard.press('Escape')
    await expect(widthInput).toHaveValue('32')
    await expect(page.getByTestId('new-document-popover')).toBeVisible()

    // Pressing Escape again closes the popover
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('new-document-popover')).toBeHidden()
  })

  test('palette panel submenus close on Escape and handle double-click resize resets', async ({ page }) => {
    await openEditor(page)

    const palettePanel = page.getByTestId('palette-panel')
    await expect(palettePanel).toBeVisible()

    // Open presets submenu
    const loadPresetBtn = palettePanel.getByRole('button', { name: 'Load palette' })
    await loadPresetBtn.click()
    const submenu = palettePanel.locator('.palette-submenu')
    await expect(submenu).toBeVisible()
    await expect(loadPresetBtn).toHaveAttribute('aria-expanded', 'true')

    // Press Escape to dismiss submenu
    await page.keyboard.press('Escape')
    await expect(submenu).toBeHidden()

    // Test resize handle double-click reset
    const widthHandle = palettePanel.locator('[data-testid="palette-width-handle"], .panel-width-handle')
    if (await widthHandle.isVisible()) {
      await widthHandle.dblclick()
      // Should reset width to 248px
      const box = await palettePanel.boundingBox()
      expect(box).not.toBeNull()
      expect(Math.round(box!.width)).toBe(248)
    }
  })

  test('pointercancel and multi-touch gesture cancel active tool states cleanly and allow resumed drawing', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Quick-eyedropper pointercancel immediately restores brush without getting stuck in eyedropper
    const brushBtn = page.getByTestId('tool-brush')
    const quickEyedropper = page.getByTestId('quick-eyedropper')
    await expect(brushBtn).toHaveAttribute('aria-pressed', 'true')

    await quickEyedropper.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      el.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          pointerId: 41,
          pointerType: 'touch',
          clientX: cx,
          clientY: cy,
        }),
      )
      el.dispatchEvent(
        new PointerEvent('pointercancel', {
          bubbles: true,
          cancelable: true,
          pointerId: 41,
          pointerType: 'touch',
          clientX: cx,
          clientY: cy,
        }),
      )
    })
    await expect(brushBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(quickEyedropper).toHaveAttribute('aria-pressed', 'false')

    // 2. Start a touch marquee selection drag, interrupt with 2nd finger gesture + pointercancel, then draw normally
    await page.getByTestId('tool-selection').click()
    const p1 = await pixelCenter(page, 4, 4)
    const p2 = await pixelCenter(page, 12, 12)
    const p3 = await pixelCenter(page, 20, 20)
    await page.getByTestId('viewport').evaluate(
      (vp, pts) => {
        vp.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerId: 101,
            pointerType: 'touch',
            clientX: pts.p1.x,
            clientY: pts.p1.y,
          }),
        )
        vp.dispatchEvent(
          new PointerEvent('pointermove', {
            bubbles: true,
            cancelable: true,
            pointerId: 101,
            pointerType: 'touch',
            clientX: pts.p2.x,
            clientY: pts.p2.y,
          }),
        )
        // Second finger lands -> beginGesture aborts in-progress selection drag
        vp.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerId: 102,
            pointerType: 'touch',
            clientX: pts.p3.x,
            clientY: pts.p3.y,
          }),
        )
        vp.dispatchEvent(
          new PointerEvent('pointercancel', {
            bubbles: true,
            cancelable: true,
            pointerId: 101,
            pointerType: 'touch',
            clientX: pts.p2.x,
            clientY: pts.p2.y,
          }),
        )
        vp.dispatchEvent(
          new PointerEvent('pointercancel', {
            bubbles: true,
            cancelable: true,
            pointerId: 102,
            pointerType: 'touch',
            clientX: pts.p3.x,
            clientY: pts.p3.y,
          }),
        )
      },
      { p1, p2, p3 },
    )

    // Switch back to brush and paint a pixel at (6, 6); selection did not trap or block the stroke
    await brushBtn.click()
    const before = await readPixel(page, 6, 6)
    await clickPixel(page, 6, 6)
    const after = await readPixel(page, 6, 6)
    expect(after).not.toEqual(before)
  })
})
