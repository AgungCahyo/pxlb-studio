import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import {
  canvasSize,
  clickPixel,
  dragPixels,
  expectPixel,
  openEditor,
  pixelCenter,
  surfaceTransform,
  zoomPercent,
} from './helpers'

const RED = [229, 72, 77, 255] as const
const PAPER = [255, 255, 255, 255] as const

interface TouchPoint {
  readonly x: number
  readonly y: number
  readonly id: number
}

async function dispatchTouch(
  session: { send(method: string, params?: object): Promise<unknown> },
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  touchPoints: readonly TouchPoint[],
): Promise<void> {
  await session.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: touchPoints.map((point) => ({ x: point.x, y: point.y, id: point.id })),
  })
}

test('boots the dark studio workspace and captures a screenshot', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await openEditor(page)
  await expect(page.getByTestId('document-title')).toHaveText('Untitled')
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect(page.getByTestId('layers-panel')).toBeVisible()
  await expect(page.getByTestId('layer-count')).toHaveText('2')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')
  expect(await canvasSize(page)).toEqual({ width: 32, height: 32 })
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe(
    'rgb(12, 14, 17)',
  )

  const screenshot = testInfo.outputPath('editor-ready.png')
  await page.screenshot({ path: screenshot, animations: 'disabled' })
  console.log(`M2.0 editor screenshot: ${screenshot}`)
  expect(errors).toEqual([])
})

test('brush draws with the active palette color and undo/redo restore it', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')

  await clickPixel(page, 4, 5)
  await expectPixel(page, 4, 5, RED)
  await expect(page.getByTestId('status-message')).toContainText('Brush stroke')

  await page.getByTestId('undo').click()
  await expectPixel(page, 4, 5, PAPER)

  await page.getByTestId('redo').click()
  await expectPixel(page, 4, 5, RED)
})

test('eyedropper samples the composite and eraser reveals Paper on the base layer', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 6, 6)
  await expectPixel(page, 6, 6, RED)

  await page.getByTestId('tool-eyedropper').click()
  await clickPixel(page, 6, 6)
  await expect(page.getByTestId('active-color')).toHaveValue('#e5484d')
  await expect(page.getByTestId('status-message')).toContainText('Sampled #e5484d from composite')

  await page.getByTestId('tool-eraser').click()
  await clickPixel(page, 6, 6)
  await expectPixel(page, 6, 6, PAPER)
})

test('layer visibility, selection, add, reorder, and delete work on real pixels', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 7, 7)
  await expectPixel(page, 7, 7, RED)

  await page.getByTestId('layer-visibility-0').click()
  await expectPixel(page, 7, 7, PAPER)
  await page.getByTestId('layer-visibility-0').click()
  await expectPixel(page, 7, 7, RED)

  await page.getByTestId('add-layer').click()
  await expect(page.getByTestId('layer-count')).toHaveText('3')
  await expect(page.getByTestId('layer-row-0')).toContainText('Layer 3')

  await page.getByTestId('layer-down-0').click()
  await expect(page.getByTestId('layer-row-0')).toContainText('Layer 2')
  await expect(page.getByTestId('layer-row-1')).toContainText('Layer 3')

  await page.getByTestId('layer-up-1').click()
  await expect(page.getByTestId('layer-row-0')).toContainText('Layer 3')
  await expect(page.getByTestId('layer-row-1')).toContainText('Layer 2')

  await page.getByTestId('layer-row-2').click()
  await expect(page.getByTestId('layer-row-2')).toHaveClass(/active/)
  await page.getByTestId('delete-layer').click()
  await expect(page.getByTestId('layer-count')).toHaveText('3')
  await expect(page.getByTestId('status-message')).toContainText('base layer cannot be deleted')
})

test('dragging produces a contiguous stroke', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await dragPixels(page, { x: 2, y: 2 }, { x: 8, y: 2 })
  for (let x = 2; x <= 8; x += 1) {
    await expectPixel(page, x, 2, RED)
  }
})

test('wheel zoom and hand pan change the view without editing pixels', async ({ page }) => {
  await openEditor(page)
  const initialZoom = await zoomPercent(page)
  const center = await pixelCenter(page, 16, 16)

  await page.mouse.move(center.x, center.y)
  await page.mouse.wheel(0, -120)
  await expect.poll(() => zoomPercent(page)).toBeGreaterThan(initialZoom)

  await page.getByTestId('tool-pan').click()
  const beforePan = await surfaceTransform(page)
  await page.mouse.move(center.x, center.y)
  await page.mouse.down()
  await page.mouse.move(center.x + 40, center.y + 24, { steps: 6 })
  await page.mouse.up()
  expect(await surfaceTransform(page)).not.toBe(beforePan)
  await expectPixel(page, 16, 16, PAPER)
})

test('keyboard shortcuts select tools and undo a stroke', async ({ page }) => {
  await openEditor(page)
  await page.keyboard.press('e')
  await expect(page.getByTestId('tool-eraser')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('i')
  await expect(page.getByTestId('tool-eyedropper')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('h')
  await expect(page.getByTestId('tool-pan')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('b')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 9, 9)
  await expectPixel(page, 9, 9, RED)
  await page.keyboard.press('Control+z')
  await expectPixel(page, 9, 9, PAPER)
})

test('PNG export downloads only the 32x32 composite', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 3, 3)

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('untitled.png')

  const downloadPath = await download.path()
  expect(downloadPath).not.toBeNull()
  if (downloadPath === null) return
  const bytes = await readFile(downloadPath)
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(bytes.readUInt32BE(16)).toBe(32)
  expect(bytes.readUInt32BE(20)).toBe(32)
})

test('new document dialog creates and renders a different canvas size', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('new-document').click()
  await page.getByTestId('new-name').fill('Study')
  await page.getByTestId('new-width').fill('16')
  await page.getByTestId('new-height').fill('16')
  await page.getByTestId('new-create').click()

  await expect(page.getByTestId('document-title')).toHaveText('Study')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 16')
  expect(await canvasSize(page)).toEqual({ width: 16, height: 16 })
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 1, 1)
  await expectPixel(page, 1, 1, RED)
})

test.describe('touch basics', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('a single-finger tap draws a pixel', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    const center = await pixelCenter(page, 12, 12)
    await page.touchscreen.tap(center.x, center.y)
    await expectPixel(page, 12, 12, RED)
  })

  test('two-finger drag pans without changing zoom', async ({ page }) => {
    await openEditor(page)
    const beforeZoom = await zoomPercent(page)
    const beforePan = await surfaceTransform(page)
    const box = await page.getByTestId('editor-canvas').boundingBox()
    if (box === null) throw new Error('Canvas has no bounding box')
    const centerX = box.x + box.width / 2
    const centerY = box.y + box.height / 2
    const session = await page.context().newCDPSession(page)

    await dispatchTouch(session, 'touchStart', [
      { x: centerX - 40, y: centerY, id: 1 },
      { x: centerX + 40, y: centerY, id: 2 },
    ])
    for (let step = 1; step <= 4; step += 1) {
      await dispatchTouch(session, 'touchMove', [
        { x: centerX - 40 + step * 12, y: centerY, id: 1 },
        { x: centerX + 40 + step * 12, y: centerY, id: 2 },
      ])
      await page.waitForTimeout(20)
    }
    await dispatchTouch(session, 'touchEnd', [])

    expect(await surfaceTransform(page)).not.toBe(beforePan)
    expect(await zoomPercent(page)).toBe(beforeZoom)
  })

  test('pinch changes zoom', async ({ page }) => {
    await openEditor(page)
    const beforeZoom = await zoomPercent(page)
    const box = await page.getByTestId('editor-canvas').boundingBox()
    if (box === null) throw new Error('Canvas has no bounding box')
    const centerX = box.x + box.width / 2
    const centerY = box.y + box.height / 2
    const session = await page.context().newCDPSession(page)

    await dispatchTouch(session, 'touchStart', [
      { x: centerX - 40, y: centerY, id: 1 },
      { x: centerX + 40, y: centerY, id: 2 },
    ])
    for (const halfDistance of [60, 90, 130]) {
      await dispatchTouch(session, 'touchMove', [
        { x: centerX - halfDistance, y: centerY, id: 1 },
        { x: centerX + halfDistance, y: centerY, id: 2 },
      ])
      await page.waitForTimeout(20)
    }
    await dispatchTouch(session, 'touchEnd', [])

    await expect.poll(() => zoomPercent(page)).toBeGreaterThan(beforeZoom)
  })

  test('during touch drag, live stroke pixel is visible before touchEnd, persists after release, and undo removes it', async ({
    page,
  }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')

    const p1 = await pixelCenter(page, 15, 15)
    const p2 = await pixelCenter(page, 16, 15)
    const session = await page.context().newCDPSession(page)

    // Touch down at (15, 15)
    await dispatchTouch(session, 'touchStart', [{ x: p1.x, y: p1.y, id: 10 }])
    await expectPixel(page, 15, 15, RED)

    // Move touch to (16, 15) without releasing
    await dispatchTouch(session, 'touchMove', [{ x: p2.x, y: p2.y, id: 10 }])
    await expectPixel(page, 16, 15, RED)

    // Verify touch is still active and pixels are visible before touchEnd
    await expectPixel(page, 15, 15, RED)
    await expectPixel(page, 16, 15, RED)

    // Release touch
    await dispatchTouch(session, 'touchEnd', [])

    // Verify stroke persists after touch release
    await expectPixel(page, 15, 15, RED)
    await expectPixel(page, 16, 15, RED)

    // Undo removes the stroke
    await page.getByTestId('undo').click()
    await expectPixel(page, 15, 15, PAPER)
    await expectPixel(page, 16, 15, PAPER)
  })
})

test.describe('live stroke rendering (mouse & touch)', () => {
  test('during mouse drag, pixels are visible before mouse.up(), persist after release, and undo/redo work', async ({
    page,
  }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')

    const p1 = await pixelCenter(page, 5, 5)
    const p2 = await pixelCenter(page, 6, 5)
    const p3 = await pixelCenter(page, 7, 5)

    // Move to starting pixel and press mouse down
    await page.mouse.move(p1.x, p1.y)
    await page.mouse.down()

    // Assert pixel is visible immediately on mouse down before moving or releasing
    await expectPixel(page, 5, 5, RED)

    // Move to next pixels while holding mouse down
    await page.mouse.move(p2.x, p2.y, { steps: 2 })
    await expectPixel(page, 6, 5, RED)

    await page.mouse.move(p3.x, p3.y, { steps: 2 })
    await expectPixel(page, 7, 5, RED)

    // Assert all stroke pixels are rendered before mouse.up()
    await expectPixel(page, 5, 5, RED)
    await expectPixel(page, 6, 5, RED)
    await expectPixel(page, 7, 5, RED)

    // Release mouse
    await page.mouse.up()

    // Verify stroke remains after release
    await expectPixel(page, 5, 5, RED)
    await expectPixel(page, 6, 5, RED)
    await expectPixel(page, 7, 5, RED)
    await expect(page.getByTestId('status-message')).toContainText('Brush stroke')

    // Undo removes the entire completed stroke (single history operation)
    await page.getByTestId('undo').click()
    await expectPixel(page, 5, 5, PAPER)
    await expectPixel(page, 6, 5, PAPER)
    await expectPixel(page, 7, 5, PAPER)

    // Redo restores the completed stroke
    await page.getByTestId('redo').click()
    await expectPixel(page, 5, 5, RED)
    await expectPixel(page, 6, 5, RED)
    await expectPixel(page, 7, 5, RED)
  })

  test('eraser changes are visible during active stroke before mouse.up()', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')

    // First paint red pixels at (10, 10) and (11, 10)
    await clickPixel(page, 10, 10)
    await clickPixel(page, 11, 10)
    await expectPixel(page, 10, 10, RED)
    await expectPixel(page, 11, 10, RED)

    // Select eraser tool
    await page.getByTestId('tool-eraser').click()

    const p1 = await pixelCenter(page, 10, 10)
    const p2 = await pixelCenter(page, 11, 10)

    // Start erasing (10, 10) with mouse down
    await page.mouse.move(p1.x, p1.y)
    await page.mouse.down()

    // Assert (10, 10) is erased to PAPER before mouse.up()
    await expectPixel(page, 10, 10, PAPER)
    await expectPixel(page, 11, 10, RED)

    // Drag to (11, 10) while still holding mouse down
    await page.mouse.move(p2.x, p2.y, { steps: 2 })

    // Assert (11, 10) is also erased before mouse.up()
    await expectPixel(page, 10, 10, PAPER)
    await expectPixel(page, 11, 10, PAPER)

    // Release mouse
    await page.mouse.up()
    await expectPixel(page, 10, 10, PAPER)
    await expectPixel(page, 11, 10, PAPER)

    // Undo restores the red pixels
    await page.getByTestId('undo').click()
    await expectPixel(page, 10, 10, RED)
    await expectPixel(page, 11, 10, RED)
  })

  test('cancelled stroke restores uncommitted pixels', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')

    const p = await pixelCenter(page, 20, 20)

    // Start drawing with mouse down
    await page.mouse.move(p.x, p.y)
    await page.mouse.down()
    await expectPixel(page, 20, 20, RED)

    // Simulate pointercancel event
    await page.getByTestId('editor-canvas').dispatchEvent('pointercancel')

    // Canvas should restore original state
    await expectPixel(page, 20, 20, PAPER)
    await expect(page.getByTestId('status-message')).toContainText('Stroke cancelled')

    // Undo should be disabled because nothing was committed
    await expect(page.getByTestId('undo')).toBeDisabled()
  })
})

test.describe('M2.1 editor enhancements', () => {
  test('flood fill fills an enclosed area and undo restores it', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape') // defocus color input so tool shortcuts work

    // Draw a closed 5x5 rectangle from (4,4) to (8,8) using rect tool
    await page.keyboard.press('r')
    await expect(page.getByTestId('tool-rect')).toHaveAttribute('aria-pressed', 'true')
    await dragPixels(page, { x: 4, y: 4 }, { x: 8, y: 8 })
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 6, PAPER)

    // Switch to flood fill tool with G and fill interior at (6,6)
    await page.keyboard.press('g')
    await expect(page.getByTestId('tool-fill')).toHaveAttribute('aria-pressed', 'true')
    await clickPixel(page, 6, 6)
    await expectPixel(page, 6, 6, RED)
    await expectPixel(page, 5, 5, RED)
    await expectPixel(page, 7, 7, RED)
    await expectPixel(page, 3, 3, PAPER) // Outside remains untouched

    await page.getByTestId('undo').click()
    await expectPixel(page, 6, 6, PAPER)
    await expectPixel(page, 4, 4, RED)
  })

  test('line tool shows live preview during drag and commits on release', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape') // defocus color input so tool shortcuts work
    await page.keyboard.press('l')
    await expect(page.getByTestId('tool-line')).toHaveAttribute('aria-pressed', 'true')

    const start = await pixelCenter(page, 2, 2)
    const mid = await pixelCenter(page, 6, 2)
    const end = await pixelCenter(page, 10, 2)

    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(mid.x, mid.y, { steps: 2 })
    await expectPixel(page, 4, 2, RED)

    // Moving to a different endpoint should clear old preview pixels and draw new line
    await page.mouse.move(end.x, end.y, { steps: 2 })
    await expectPixel(page, 6, 2, RED)
    await expectPixel(page, 10, 2, RED)

    await page.mouse.up()
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 6, 2, RED)
    await expectPixel(page, 10, 2, RED)

    await page.getByTestId('undo').click()
    await expectPixel(page, 6, 2, PAPER)
  })

  test('rect tool draws an outline rectangle with live preview and undo', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.getByTestId('tool-rect').click()

    const start = await pixelCenter(page, 12, 12)
    const end = await pixelCenter(page, 16, 16)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(end.x, end.y, { steps: 2 })

    // Live preview before mouse.up()
    await expectPixel(page, 12, 12, RED)
    await expectPixel(page, 16, 12, RED)
    await expectPixel(page, 16, 16, RED)
    await expectPixel(page, 14, 14, PAPER)

    await page.mouse.up()
    await expectPixel(page, 12, 16, RED)
    await expectPixel(page, 14, 14, PAPER)

    await page.getByTestId('undo').click()
    await expectPixel(page, 12, 12, PAPER)
  })

  test('brush size > 1 paints multiple pixels per point', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape') // defocus color input so bracket shortcuts work

    await page.keyboard.press(']')
    await page.keyboard.press(']')
    await expect(page.getByTestId('brush-size-value')).toHaveText('3px')

    await clickPixel(page, 10, 10)
    await expectPixel(page, 9, 9, RED)
    await expectPixel(page, 10, 10, RED)
    await expectPixel(page, 11, 11, RED)
  })

  test('palette panel displays document swatches and sets active color', async ({ page }) => {
    await openEditor(page)
    await expect(page.getByTestId('palette-panel')).toBeVisible()
    await expect(page.getByTestId('palette-count')).toHaveText('6/256')

    // Swatch 2 in STUDIO_PALETTE is #e5484d
    await page.getByTestId('palette-swatch-2').click()
    await expect(page.getByTestId('active-color')).toHaveValue('#e5484d')
  })

  test('left opacity slider updates active layer opacity dynamically and is undoable', async ({ page }) => {
    await openEditor(page)
    await expect(page.getByTestId('layer-opacity-0')).toHaveCount(0)

    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 5, 5)
    await expectPixel(page, 5, 5, RED)

    // Left rail opacity slider controls active top layer (Layer 2). Set to 0% -> Base Paper shows through
    const slider = page.getByTestId('brush-opacity')
    await slider.fill('0')
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('0%')
    await expectPixel(page, 5, 5, PAPER)

    // Switching active layer to Base updates left slider readout to Base's opacity (100%)
    await page.getByTestId('layer-row-1').click()
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('100%')

    // Undo restores Layer 2 opacity to 100% and RED pixel
    await page.getByTestId('undo').click()
    await page.getByTestId('layer-row-0').click()
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('100%')
    await expectPixel(page, 5, 5, RED)
  })
})

test.describe('expectation interface shell', () => {
  test('places the ten workspace areas on the expected edges', async ({ page }) => {
    await openEditor(page)

    for (const testId of [
      'settings-cluster',
      'toolbox',
      'slider-rail',
      'viewport',
      'contextual-menu',
      'gesture-pad',
      'palette-panel',
      'layers-panel',
      'preview-panel',
    ]) {
      await expect(page.getByTestId(testId)).toBeVisible()
    }

    const settings = (await page.getByTestId('settings-cluster').boundingBox())!
    const toolbox = (await page.getByTestId('toolbox').boundingBox())!
    const rail = (await page.getByTestId('slider-rail').boundingBox())!
    const canvas = (await page.getByTestId('editor-canvas').boundingBox())!
    const context = (await page.getByTestId('contextual-menu').boundingBox())!
    const gesture = (await page.getByTestId('gesture-pad').boundingBox())!
    const palette = (await page.getByTestId('palette-panel').boundingBox())!
    const layers = (await page.getByTestId('layers-panel').boundingBox())!

    expect(settings.x).toBeLessThan(toolbox.x)
    expect(Math.max(settings.y, toolbox.y)).toBeLessThan(100)
    expect(rail.x + rail.width).toBeLessThan(canvas.x)
    expect(context.x).toBeGreaterThan(canvas.x + canvas.width)
    expect(gesture.x).toBeLessThan(palette.x)
    expect(palette.x).toBeLessThan(layers.x)
    expect(Math.min(gesture.y, palette.y, layers.y)).toBeGreaterThan(canvas.y + canvas.height / 2)
  })

  test('collapsible modules and hideable windows respond to their controls', async ({ page }) => {
    await openEditor(page)

    await expect(page.getByTestId('symmetry-panel')).toBeHidden()
    await expect(page.getByTestId('reference-window')).toBeHidden()
    await page.getByTestId('toggle-symmetry').click()
    await expect(page.getByTestId('symmetry-panel')).toBeVisible()
    await page.getByRole('button', { name: 'Hide symmetry' }).click()
    await expect(page.getByTestId('symmetry-panel')).toBeHidden()

    await page.getByTestId('toggle-reference').click()
    await expect(page.getByTestId('reference-window')).toBeVisible()
    await expect(page.getByText('No reference images yet.')).toBeVisible()
    await page.getByTestId('toggle-reference').click()
    await expect(page.getByTestId('reference-window')).toBeHidden()

    await page.getByRole('button', { name: 'Toggle preview' }).click()
    await expect(page.getByTestId('preview-panel')).toBeHidden()
    await page.getByRole('button', { name: 'Toggle preview' }).click()
    await expect(page.getByTestId('preview-panel')).toBeVisible()

    await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
    await expect(page.getByText('Swipe me')).toBeHidden()
    await page.getByRole('button', { name: 'Collapse palette' }).click()
    await expect(page.getByTestId('palette-swatch-2')).toBeHidden()
    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeHidden()

    await page.getByTestId('settings').click()
    await page.getByRole('checkbox', { name: 'Contextual menu' }).uncheck()
    await expect(page.getByTestId('contextual-menu')).toBeHidden()
    await page.getByRole('checkbox', { name: 'Contextual menu' }).check()
    await expect(page.getByTestId('contextual-menu')).toBeVisible()
  })
})
