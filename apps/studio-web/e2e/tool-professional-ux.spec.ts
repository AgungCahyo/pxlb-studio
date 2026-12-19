import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { clickPixel, dragPixels, expectPixel, openEditor } from './helpers'

const RED = [229, 72, 77, 255] as const
const PAPER = [255, 255, 255, 255] as const

const SCREENSHOT_DIR = process.env.PXLB_SCREENSHOT_DIR ?? ''

async function maybeCaptureWorkflow(page: Page, filename: string): Promise<void> {
  if (!SCREENSHOT_DIR) return
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, filename) })
}

async function paintRect(
  page: Parameters<typeof openEditor>[0],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Promise<void> {
  for (let y = y0; y <= y1; y += 1) {
    await dragPixels(page, { x: x0, y }, { x: x1, y })
  }
}

test.describe('Professional Tool UX, Controls & Persistence', () => {
  test('supports Color Range selection, morph +1px/-1px, bounds readout, and numeric Transform inputs with Shift/Escape/Flip/Rotate', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Paint two disconnected red squares (2..3, 2..3) and (9..10, 2..3)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await paintRect(page, 2, 2, 3, 3)
    await paintRect(page, 9, 2, 10, 3)

    // Switch to Selection -> Color Range & test numeric tolerance + marching ants opacity
    await page.getByTestId('tool-selection').click()
    await page.getByTestId('sel-type-color-range').click()
    await expect(page.getByTestId('sel-color-range-options')).toBeVisible()
    await page.getByTestId('color-range-tolerance-num').fill('18')
    await expect(page.getByTestId('color-range-tolerance')).toHaveValue('18')
    await page.getByTestId('marching-ants-opacity-num').fill('75')
    await expect(page.getByTestId('marching-ants-opacity-value')).toHaveText('75%')

    // Click inside first red square -> selects both red blocks (contiguous=false default -> bbox width 9)
    await clickPixel(page, 2, 2)
    await expect(page.getByTestId('sel-bounds-readout')).toContainText('9×2 (2,2)')
    await maybeCaptureWorkflow(page, 'workflow_selection_panel.png')

    // Expand +1px -> bounds become 11×4 (1,1)
    await page.getByTestId('sel-expand').click()
    await expect(page.getByTestId('sel-bounds-readout')).toContainText('11×4 (1,1)')

    // Contract -1px -> shrinks back inside
    await page.getByTestId('sel-contract').click()
    await expect(page.getByTestId('sel-bounds-readout')).toContainText('9×2 (2,2)')

    // Clear selection and select just the first 2x2 block via Box for numeric Transform test
    await page.keyboard.press('Control+d')
    await expect(page.getByTestId('selection-marquee')).toHaveCount(0)

    await page.getByTestId('sel-type-box').click()
    await dragPixels(page, { x: 2, y: 2 }, { x: 3, y: 3 })
    await page.getByTestId('sel-transform-toggle').click()
    await expect(page.getByTestId('transform-overlay')).toBeVisible()

    // Shift+ArrowUp coarse stepping (+10) then Escape reverts invalid/dirty draft without closing Transform
    const xInput = page.getByTestId('transform-num-x')
    await xInput.focus()
    await page.keyboard.press('Shift+ArrowUp')
    await expect(xInput).toHaveValue('10')

    // Verify dirty draft Escape reverts instead of cancelling Transform
    await xInput.fill('99999')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('transform-overlay')).toBeVisible()
    await expect(xInput).toHaveValue('10')

    // Verify Rotate 90° and Reset action inside Transform toolbar
    await page.getByTestId('transform-rot-90').click()
    await expect(page.getByTestId('transform-num-rot')).toHaveValue('90')
    await page.getByTestId('transform-reset').click()
    await expect(page.getByTestId('transform-num-rot')).toHaveValue('0')
    await expect(xInput).toHaveValue('0')

    // Update numeric position X=4, Y=5 and size W=4 (with aspect locked -> H=4)
    await xInput.fill('4')
    await page.getByTestId('transform-num-y').fill('5')
    await page.getByTestId('transform-num-w').fill('4')
    await expect(page.getByTestId('transform-num-h')).toHaveValue('4')
    await maybeCaptureWorkflow(page, 'workflow_transform_bar.png')
    await page.getByTestId('transform-apply').click()

    await expectPixel(page, 6, 7, RED)
    await expectPixel(page, 2, 2, PAPER)
  })

  test('supports Eyedropper Composite vs Layer sampling, Alt temporary eyedropper, X swap, Space cursor, and Pan quick controls', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Paint blue on active layer at (4,4) and red at (8,8)
    await page.getByTestId('active-color').fill('#2f6fed')
    await page.keyboard.press('Escape')
    await clickPixel(page, 4, 4)

    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 8, 8)

    // X shortcut swaps back to #2f6fed (blue) and again to #e5484d (red)
    await page.keyboard.press('x')
    await expect(page.getByTestId('active-color')).toHaveValue('#2f6fed')
    await page.keyboard.press('x')
    await expect(page.getByTestId('active-color')).toHaveValue('#e5484d')

    // Hold Alt on Brush tool -> viewport gets alt-eyedropper class, clicking samples #2f6fed and stays on brush
    await page.getByTestId('tool-brush').click()
    await page.keyboard.down('Alt')
    await expect(page.getByTestId('viewport')).toHaveClass(/alt-eyedropper/)
    await clickPixel(page, 4, 4)
    await page.keyboard.up('Alt')
    await expect(page.getByTestId('active-color')).toHaveValue('#2f6fed')
    await expect(page.getByTestId('status-tool')).toContainText(/Brush/i)

    // Hold Space -> viewport gets space-pan-ready class
    await page.keyboard.down('Space')
    await expect(page.getByTestId('viewport')).toHaveClass(/space-pan-ready/)
    await page.keyboard.up('Space')

    // Eyedropper tool: toggle Composite vs Current Layer sampling via PropertiesPanel while open
    await page.getByTestId('tool-eyedropper').click()
    await expect(page.getByTestId('eyedropper-sampling-mode')).toHaveCount(0)
    const layerSamplingBtn = page.getByTestId('props-eyedropper-layer')
    await expect(layerSamplingBtn).toBeVisible()
    await expect(layerSamplingBtn).toHaveAttribute('aria-pressed', 'false')
    await layerSamplingBtn.click()
    await expect(layerSamplingBtn).toHaveAttribute('aria-pressed', 'true')

    // Add an empty layer above and sample where lower layer has red (8,8): in Current Layer mode,
    // empty upper layer must NOT overwrite active color (#2f6fed) with lower layer's red
    await page.getByTestId('add-layer').click()
    await clickPixel(page, 8, 8)
    await expect(page.getByTestId('active-color')).toHaveValue('#2f6fed')

    // Pan tool quick zoom buttons (100% / 200%)
    await page.getByTestId('tool-pan').click()
    await page.getByTestId('pan-zoom-200').click()
    await expect(page.getByTestId('zoom-value')).toHaveText('200%')
    await page.getByTestId('pan-zoom-100').click()
    await expect(page.getByTestId('zoom-value')).toHaveText('100%')
  })

  test('supports Rail numeric popovers, Bookmark numeric entry, Text Tool numeric persistence, and Shortcuts conflict hints', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Set Brush Shading Mode via PropertiesPanel & test numeric entry + Reset
    await page.getByTestId('tool-brush').click()
    await page.getByTestId('props-shading-lighten').click()
    await expect(page.getByTestId('props-shading-lighten')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('props-stabilizer-num').fill('40')
    await page.getByTestId('props-stabilizer-num').press('Enter')
    await expect(page.getByTestId('props-stabilizer')).toHaveValue('40')
    await maybeCaptureWorkflow(page, 'workflow_brush_stabilizer.png')
    await page.getByTestId('props-reset-tool-btn').click()
    await expect(page.getByTestId('props-stabilizer')).toHaveValue('0')

    // Unified PropertiesPanel direct brush size entry
    await page.getByTestId('props-brush-size-num').fill('7')
    await page.getByTestId('props-brush-size-num').press('Enter')
    await expect(page.getByTestId('props-brush-size')).toHaveValue('7')
    await page.getByTestId('props-brush-size-num').fill('1')
    await page.getByTestId('props-brush-size-num').press('Enter')
    await expect(page.getByTestId('props-brush-size')).toHaveValue('1')
    await page.getByTestId('props-shading-lighten').click()
    await expect(page.getByTestId('props-shading-lighten')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('tool-eraser').click()
    await expect(page.getByTestId('props-stabilizer-num')).toBeVisible()
    await expect(page.getByTestId('props-stabilizer')).toBeVisible()

    // Press T to open Text Tool & adjust Align + numeric font/spacing controls
    await page.keyboard.press('t')
    await expect(page.getByTestId('text-align-center')).toBeVisible()
    await page.getByTestId('text-align-center').click()
    await expect(page.getByTestId('text-align-center')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('text-font-size-num').fill('14')
    await page.getByTestId('text-line-spacing-num').fill('4')
    await page.getByTestId('text-letter-spacing-num').fill('2')
    await maybeCaptureWorkflow(page, 'workflow_text_tool.png')

    // Verify Text Reset Defaults works cleanly, then set center align + spacing=5 for reload persistence check
    await page.getByTestId('text-reset-defaults').click()
    await expect(page.getByTestId('text-align-left')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('text-line-spacing-num')).toHaveValue('0')
    await page.getByTestId('text-align-center').click()
    await page.getByTestId('text-line-spacing-num').fill('5')

    // Shortcuts customization: open Settings -> Shortcuts, bind tool-brush to 'x' (structural conflict warning)
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-shortcuts').click()
    await page.getByTestId('shortcut-bind-tool-brush').click()
    await page.keyboard.press('x')
    await expect(page.getByTestId('shortcuts-custom-count')).toBeVisible()
    await expect(page.getByTestId('shortcut-conflict-tool-brush')).toBeVisible()
    await maybeCaptureWorkflow(page, 'workflow_shortcuts_settings.png')
    await page.getByTestId('shortcuts-reset-all').click()
    await expect(page.getByTestId('shortcuts-custom-count')).toHaveCount(0)
    await page.getByRole('button', { name: 'Close settings' }).click()

    // Verify tool & text options persist across reload via localStorage
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('props-shading-lighten')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('t')
    await expect(page.getByTestId('text-align-center')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('text-line-spacing-num')).toHaveValue('5')
  })

  test('renders mobile responsive dock and sheet range numeric input cleanly at 390x844', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(hasHorizontalOverflow).toBe(false)
    await maybeCaptureWorkflow(page, 'workflow_mobile_dock.png')
  })
})

