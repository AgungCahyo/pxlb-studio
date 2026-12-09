import { expect, test } from '@playwright/test'
import { dragPixels, expectPixel, openEditor } from './helpers'

const RED: readonly [number, number, number, number] = [229, 72, 77, 255]

test.describe('Panel interaction regression suite', () => {
  test('Panel visibility: closing floating draggable panels and dock panels only closes the target panel', async ({
    page,
  }) => {
    await openEditor(page)

    // Bug 1: Draggable floating headers must allow close and action buttons to fire
    await page.getByLabel('Play preview').click()
    await expect(page.getByLabel('Play preview')).toHaveClass(/active/)
    await page.getByLabel('Collapse preview').click()
    await expect(page.getByTestId('preview-panel')).toBeHidden()

    await page.getByTestId('color-picker-toggle').click()
    await expect(page.getByTestId('color-picker-modal')).toBeVisible()
    await page.getByLabel('Toggle compact color picker').click()
    await expect(page.getByTestId('color-picker-modal')).toHaveClass(/compact/)
    await page.getByLabel('Close color picker').click()
    await expect(page.getByTestId('color-picker-modal')).toBeHidden()

    await page.getByTestId('additional-tools').click()
    await page.getByText('Handy Joystick').click()
    await expect(page.getByTestId('handy-joystick')).toBeVisible()
    await page.getByLabel('Toggle joystick radial').click()
    await expect(page.locator('.joystick-actions')).toHaveCount(0)
    await page.getByLabel('Close joystick').click()
    await expect(page.getByTestId('handy-joystick')).toBeHidden()

    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('panel-vis-reference').click()
    await page.getByTestId('workspace-panel-manager-close').click()
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('reference-window').getByRole('button', { name: '+ Add' }).click(),
    ])
    await fileChooser.setFiles({
      name: 'ref.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    })
    await page.getByRole('button', { name: 'Float', exact: true }).click()
    await expect(page.locator('.reference-floating-board')).toHaveCount(1)
    await page.getByLabel('Unpin ref.png').click()
    await expect(page.locator('.reference-floating-board')).toHaveCount(0)
    await page.getByLabel('Hide reference manager').click()
    await expect(page.getByTestId('reference-window')).toBeHidden()

    // Dock panel independent close checks
    // 1. Close Layer -> Palette and Gesture remain open
    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeHidden()
    await expect(page.getByTestId('layers-panel')).not.toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('palette-panel')).toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('palette-swatch-2')).toBeVisible()
    await expect(page.getByTestId('gesture-pad')).toHaveClass(/\bopen\b/)
    await expect(page.getByText('Swipe me')).toBeVisible()
    await page.getByTestId('toggle-layers').click()

    // 2. Close Palette -> Layer and Gesture remain open
    await page.getByRole('button', { name: 'Collapse palette' }).click()
    await expect(page.getByTestId('palette-swatch-2')).toBeHidden()
    await expect(page.getByTestId('palette-panel')).not.toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('layers-panel')).toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('layer-row-0')).toBeVisible()
    await expect(page.getByTestId('gesture-pad')).toHaveClass(/\bopen\b/)
    await expect(page.getByText('Swipe me')).toBeVisible()
    await page.getByRole('button', { name: 'Collapse palette' }).click()

    // 3. Close Gesture -> Layer and Palette remain open
    await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
    await expect(page.getByText('Swipe me')).toBeHidden()
    await expect(page.getByTestId('gesture-pad')).not.toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('layers-panel')).toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('layer-row-0')).toBeVisible()
    await expect(page.getByTestId('palette-panel')).toHaveClass(/\bopen\b/)
    await expect(page.getByTestId('palette-swatch-2')).toBeVisible()
  })

  test('Panel expansion: Layer, Palette, and Gesture expand/collapse and resize independently', async ({
    page,
  }) => {
    await openEditor(page)

    const gesture = page.getByTestId('gesture-pad')
    const palette = page.getByTestId('palette-panel')
    const layers = page.getByTestId('layers-panel')

    const initialG = (await gesture.boundingBox())!
    const initialP = (await palette.boundingBox())!
    const initialL = (await layers.boundingBox())!

    // Expand Layer vertically via resize handle without stretching Palette or Gesture
    await page.getByTestId('dock-height-handle').dblclick()
    const expandedL = (await layers.boundingBox())!
    const afterLG = (await gesture.boundingBox())!
    const afterLP = (await palette.boundingBox())!
    expect(expandedL.height).toBeGreaterThan(initialL.height + 60)
    expect(Math.round(afterLG.height)).toBe(Math.round(initialG.height))
    expect(Math.round(afterLP.height)).toBe(Math.round(initialP.height))

    // Collapse all three, then verify independent expand for each
    await page.getByTestId('toggle-layers').click()
    await page.getByRole('button', { name: 'Collapse palette' }).click()
    await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
    await expect(layers).not.toHaveClass(/\bopen\b/)
    await expect(palette).not.toHaveClass(/\bopen\b/)
    await expect(gesture).not.toHaveClass(/\bopen\b/)

    // Expand Layer only
    await page.getByTestId('toggle-layers').click()
    await expect(layers).toHaveClass(/\bopen\b/)
    await expect(palette).not.toHaveClass(/\bopen\b/)
    await expect(gesture).not.toHaveClass(/\bopen\b/)

    // Collapse Layer, expand Palette only (and open submenu)
    await page.getByTestId('toggle-layers').click()
    await page.getByRole('button', { name: 'Collapse palette' }).click()
    await page.getByRole('button', { name: 'Palette tools' }).click()
    await expect(palette).toHaveClass(/\bopen\b/)
    await expect(layers).not.toHaveClass(/\bopen\b/)
    await expect(gesture).not.toHaveClass(/\bopen\b/)
    expect(Math.round((await palette.boundingBox())!.height)).toBe(Math.round(initialP.height))
    await page.getByRole('button', { name: 'Palette tools' }).click()

    // Collapse Palette, expand Gesture only (and open config)
    await page.getByRole('button', { name: 'Collapse palette' }).click()
    await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
    await page.getByRole('button', { name: 'Configure gesture pad' }).click()
    await expect(gesture).toHaveClass(/\bopen\b/)
    await expect(palette).not.toHaveClass(/\bopen\b/)
    await expect(layers).not.toHaveClass(/\bopen\b/)
    expect(Math.round((await gesture.boundingBox())!.height)).toBe(Math.round(initialG.height))

    // Mixed state: Gesture open + Palette collapsed + Layers open (expanded height)
    await page.getByTestId('toggle-layers').click()
    await expect(gesture).toHaveClass(/\bopen\b/)
    await expect(palette).not.toHaveClass(/\bopen\b/)
    await expect(layers).toHaveClass(/\bopen\b/)
    expect((await layers.boundingBox())!.height).toBeGreaterThan(initialL.height + 60)
    expect(Math.round((await gesture.boundingBox())!.height)).toBe(Math.round(initialG.height))
    expect((await palette.boundingBox())!.height).toBeLessThan(50)
  })

  test('Panel interaction: expanded panel never blocks canvas/sibling pointer events, close works after expand, and repeated toggles keep valid state', async ({
    page,
  }) => {
    await openEditor(page)

    // Desktop expanded Layer hit-testing and canvas interaction
    await page.getByTestId('dock-height-handle').dblclick()
    const hitCheck = await page.evaluate(() => {
      const g = document.querySelector('[data-testid="gesture-pad"]')!.getBoundingClientRect()
      const p = document.querySelector('[data-testid="palette-panel"]')!.getBoundingClientRect()
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const aboveGesture = document.elementFromPoint(g.x + g.width / 2, l.y + 10)
      const abovePalette = document.elementFromPoint(p.x + p.width / 2, l.y + 10)
      const aboveLayers = document.elementFromPoint(l.x + l.width / 2, l.y - 12)
      return {
        aboveGestureClass: aboveGesture?.className ?? '',
        abovePaletteClass: abovePalette?.className ?? '',
        aboveLayersClass: aboveLayers?.className ?? '',
      }
    })
    expect(hitCheck.aboveGestureClass).toContain('viewport')
    expect(hitCheck.abovePaletteClass).toContain('viewport')
    expect(hitCheck.aboveLayersClass).toContain('viewport')

    // Sibling controls & canvas drawing continue working while Layer is expanded
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 2 })
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 4, 2, RED)

    // Close still works after expanding
    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeHidden()

    // Repeated expand/collapse cycles do not corrupt state
    for (let i = 0; i < 4; i += 1) {
      await page.getByTestId('toggle-layers').click()
      await expect(page.getByTestId('layer-row-0')).toBeVisible()
      await page.getByRole('button', { name: 'Collapse palette' }).click()
      await expect(page.getByTestId('palette-swatch-2')).toBeHidden()
      await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
      await expect(page.getByText('Swipe me')).toBeHidden()

      await page.getByTestId('toggle-layers').click()
      await expect(page.getByTestId('layer-row-0')).toBeHidden()
      await page.getByRole('button', { name: 'Collapse palette' }).click()
      await expect(page.getByTestId('palette-swatch-2')).toBeVisible()
      await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
      await expect(page.getByText('Swipe me')).toBeVisible()
    }

    // Tablet viewport (768x1024): dock-height-handle must not block above panel or toggle-layers button
    await page.setViewportSize({ width: 768, height: 1024 })
    await openEditor(page)
    if (await page.getByTestId('layer-row-0').isHidden()) {
      await page.getByTestId('toggle-layers').click()
    }
    await page.getByTestId('dock-height-handle').dblclick()
    const tabletHit = await page.evaluate(() => {
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const g = document.querySelector('[data-testid="gesture-pad"]')!.getBoundingClientRect()
      const aboveLayers = document.elementFromPoint(l.x + 80, l.y - 12)
      const aboveRow1 = document.elementFromPoint(g.x + 80, g.y - 12)
      return {
        aboveLayersClass: aboveLayers?.className ?? '',
        aboveLayersIsGesture: aboveLayers?.closest('[data-testid="gesture-pad"]') !== null,
        aboveRow1Class: aboveRow1?.className ?? '',
      }
    })
    expect(tabletHit.aboveLayersClass).not.toContain('dock-height-handle')
    expect(tabletHit.aboveLayersIsGesture || tabletHit.aboveLayersClass.includes('viewport')).toBe(true)
    expect(tabletHit.aboveRow1Class).toContain('viewport')

    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeHidden()
  })
})
