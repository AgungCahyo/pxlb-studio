import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test.describe('Bottom dock drag reorder and layout customization', () => {
  test('drags bottom dock headers to reorder while staying in the bottom dock and persists across reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    const dock = page.locator('.bottom-dock')
    await expect(dock).toHaveAttribute('data-dock-order', 'gesture,palette,timeline')

    const gestureHead = page.locator('[data-testid="gesture-pad"] .dock-head')
    const timelineHead = page.locator('[data-testid="layers-panel"] .dock-head')

    const gestureBox = (await gestureHead.boundingBox())!
    const timelineBox = (await timelineHead.boundingBox())!

    // Drag Timeline header left onto Gesture header's left half -> moves Timeline first
    await page.mouse.move(timelineBox.x + timelineBox.width / 2, timelineBox.y + timelineBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(gestureBox.x + 12, gestureBox.y + gestureBox.height / 2, { steps: 10 })
    await page.mouse.up()

    await expect(dock).toHaveAttribute('data-dock-order', 'timeline,gesture,palette')

    const positions = await page.evaluate(() => {
      const dockRect = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      const t = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const g = document.querySelector('[data-testid="gesture-pad"]')!.getBoundingClientRect()
      const p = document.querySelector('[data-testid="palette-panel"]')!.getBoundingClientRect()
      return { dockRect, t, g, p }
    })

    // All three panels stay inside .bottom-dock in left-to-right Timeline -> Gesture -> Palette order
    expect(positions.t.right).toBeLessThanOrEqual(positions.g.left + 2)
    expect(positions.g.right).toBeLessThanOrEqual(positions.p.left + 2)
    expect(positions.t.bottom).toBeLessThanOrEqual(positions.dockRect.bottom + 2)
    expect(positions.p.bottom).toBeLessThanOrEqual(positions.dockRect.bottom + 2)

    // When Palette is to the right of Timeline, its width handle flips to the left edge
    await expect(page.locator('[data-testid="palette-panel"] .panel-width-handle')).toHaveClass(
      /panel-width-handle-left/,
    )

    // Reload and confirm reordered layout persisted
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'timeline,gesture,palette',
    )
  })

  test('resizes Gesture and Palette heights independently at the bottom and resets on double click', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    const gesture = page.getByTestId('gesture-pad')
    const palette = page.getByTestId('palette-panel')
    const layers = page.getByTestId('layers-panel')

    const initialG = (await gesture.boundingBox())!
    const initialP = (await palette.boundingBox())!
    const initialL = (await layers.boundingBox())!

    const gHandle = (await page.getByTestId('gesture-height-handle').boundingBox())!
    await page.mouse.move(gHandle.x + gHandle.width / 2, gHandle.y + gHandle.height / 2)
    await page.mouse.down()
    await page.mouse.move(gHandle.x + gHandle.width / 2, gHandle.y - 60, { steps: 8 })
    await page.mouse.up()

    const resizedG = (await gesture.boundingBox())!
    const afterP = (await palette.boundingBox())!
    const afterL = (await layers.boundingBox())!

    expect(resizedG.height).toBeGreaterThan(initialG.height + 40)
    expect(Math.round(afterP.height)).toBe(Math.round(initialP.height))
    expect(Math.round(afterL.height)).toBe(Math.round(initialL.height))

    // Double-click resets Gesture height to default
    await page.getByTestId('gesture-height-handle').dblclick()
    const resetG = (await gesture.boundingBox())!
    expect(Math.round(resetG.height)).toBe(Math.round(initialG.height))
  })

  test('customizes order, presets, full-width alignment, and 2-row timeline placement in Settings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-general').click()

    const customizer = page.getByTestId('bottom-dock-customizer')
    await expect(customizer).toBeVisible()

    // Move Palette left twice -> Palette, Gesture, Timeline
    await page.getByTestId('dock-move-left-palette').click()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )

    // Switch alignment to Full width -> dock rises above corner toggles without overlap
    await page.getByTestId('settings-bottom-dock-alignment').selectOption('full-width')
    await expect(page.locator('.bottom-dock')).toHaveAttribute('data-dock-alignment', 'full-width')

    const clearance = await page.evaluate(() => {
      const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      const symmetry = document.querySelector('[data-testid="toggle-symmetry"]')!.getBoundingClientRect()
      const refBtn = document.querySelector('[data-testid="toggle-reference"]')!.getBoundingClientRect()
      return {
        dockBottom: dock.bottom,
        symTop: symmetry.top,
        refTop: refBtn.top,
      }
    })
    expect(clearance.dockBottom).toBeLessThanOrEqual(clearance.symTop + 1)
    expect(clearance.dockBottom).toBeLessThanOrEqual(clearance.refTop + 1)

    // Enable 2-row Wide preset & flip timeline to top row
    await page.getByTestId('bottom-dock-preset-wide-timeline').click()
    await page.getByTestId('settings-timeline-row-placement').selectOption('top-row')

    const twoRowTop = await page.evaluate(() => {
      const t = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const p = document.querySelector('[data-testid="palette-panel"]')!.getBoundingClientRect()
      return { timelineTop: t.top, paletteTop: p.top }
    })
    expect(twoRowTop.timelineTop).toBeLessThan(twoRowTop.paletteTop)

    // Reset bottom dock back to default
    await page.getByTestId('bottom-dock-reset').click()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'gesture,palette,timeline',
    )
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-alignment',
      'between-rails',
    )
  })
})
