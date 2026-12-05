import { mkdir, readFile } from 'node:fs/promises'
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
const BLUE = [62, 99, 221, 255] as const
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

test('zooming anchors at the cursor and keeps drawing pixel-accurate across zoom levels', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('active-color').fill('#e5484d')

  // Switch to 100% preset and verify wheel zoom smoothly leaves 100%
  await page.getByTestId('zoom-value').click()
  await page.getByRole('menuitem', { name: '100%' }).click()
  await expect.poll(() => zoomPercent(page)).toBe(100)

  const targetBefore = await pixelCenter(page, 4, 4)
  await page.mouse.move(targetBefore.x, targetBefore.y)
  await page.mouse.wheel(0, -120)
  await expect.poll(() => zoomPercent(page)).toBeGreaterThan(100)

  // Zoom in further on pixel (4, 4)
  await page.mouse.wheel(0, -120)
  await page.mouse.wheel(0, -120)
  await page.waitForTimeout(120)
  const targetAfter = await pixelCenter(page, 4, 4)
  expect(Math.hypot(targetAfter.x - targetBefore.x, targetAfter.y - targetBefore.y)).toBeLessThan(8)

  // Clicking at the zoomed cursor position paints pixel (4, 4)
  await page.mouse.click(targetAfter.x, targetAfter.y)
  await expectPixel(page, 4, 4, RED)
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

  test('left brush opacity slider affects new strokes independently of layer opacity', async ({ page }) => {
    await openEditor(page)

    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 5, 5)
    await expectPixel(page, 5, 5, RED)

    // Changing brush opacity must NOT alter existing pixels or active layer opacity
    const slider = page.getByTestId('brush-opacity')
    await slider.fill('50')
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('50%')
    await expectPixel(page, 5, 5, RED)

    // New stroke at 50% brush opacity blends red with paper white instead of solid RED
    await clickPixel(page, 6, 5)
    const blendedPx = await page.evaluate(
      async ({ px, py }) => {
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="editor-canvas"]')!
        const rect = canvas.getBoundingClientRect()
        const ctx = canvas.getContext('2d')!
        const sx = Math.floor(((px + 0.5) / 32) * rect.width)
        const sy = Math.floor(((py + 0.5) / 32) * rect.height)
        const d = ctx.getImageData(sx, sy, 1, 1).data
        return [d[0], d[1], d[2], d[3]]
      },
      { px: 6, py: 5 },
    )
    expect(blendedPx[0]).toBeGreaterThan(235)
    expect(blendedPx[1]).toBeGreaterThan(140)
    expect(blendedPx[1]).toBeLessThan(200)

    // Open Layer Properties from active layer row context menu -> layer opacity is still 100%
    await page.getByTestId('layer-row-0').click()
    await page.getByTestId('ctx-layer-properties').click()
    const layerOpacitySlider = page.getByTestId('layer-props-opacity')
    await expect(layerOpacitySlider).toHaveValue('100')

    // Changing layer opacity to 0% hides Layer 2 pixels without changing brush opacity
    await layerOpacitySlider.fill('0')
    await page.getByRole('button', { name: 'Close properties' }).click()
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('50%')
    await expectPixel(page, 5, 5, PAPER)
    await expectPixel(page, 6, 5, PAPER)

    // Undo restores Layer 2 opacity to 100% and brings back RED pixel at (5,5)
    await page.getByTestId('undo').click()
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

    await expect(page.locator('.corner-toggle')).toHaveCount(0)
    await expect(page.getByTestId('symmetry-panel')).toBeHidden()
    await expect(page.getByTestId('reference-window')).toBeHidden()
    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('view-toggle-symmetry').click()
    await expect(page.getByTestId('symmetry-panel')).toBeVisible()
    await page.getByRole('button', { name: 'Hide symmetry' }).click()
    await expect(page.getByTestId('symmetry-panel')).toBeHidden()

    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('panel-vis-reference').click()
    await expect(page.getByTestId('reference-window')).toBeVisible()
    await expect(page.getByText('No reference images yet.')).toBeVisible()
    await page.getByTestId('panel-vis-reference').click()
    await expect(page.getByTestId('reference-window')).toBeHidden()

    await page.getByTestId('view-toggle-preview').click()
    await expect(page.getByTestId('preview-panel')).toBeHidden()
    await page.getByTestId('view-toggle-preview').click()
    await expect(page.getByTestId('preview-panel')).toBeVisible()
    await page.getByTestId('workspace-panel-manager-close').click()

    await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
    await expect(page.getByText('Swipe me')).toBeHidden()
    await page.getByRole('button', { name: 'Collapse palette' }).click()
    await expect(page.getByTestId('palette-swatch-2')).toBeHidden()
    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeHidden()

    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('view-toggle-context').click()
    await expect(page.getByTestId('contextual-menu')).toBeHidden()
    await page.getByTestId('workspace-panel-manager-close').click()

    // Expanding layers panel while contextual menu is hidden must not be blocked by corner toggles
    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeVisible()

    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('view-toggle-context').click()
    await expect(page.getByTestId('contextual-menu')).toBeVisible()
    await page.getByTestId('workspace-panel-manager-close').click()
  })

  test('layer panel expands vertically via resize handle on short and tablet viewports', async ({ page }) => {
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(vp)
      await openEditor(page)

      const panel = page.getByTestId('layers-panel')
      const beforeBox = (await panel.boundingBox())!
      const handleBox = (await page.getByTestId('dock-height-handle').boundingBox())!

      await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
      await page.mouse.down()
      await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y - 120, { steps: 6 })
      await page.mouse.up()

      const afterBox = (await panel.boundingBox())!
      expect(afterBox.height).toBeGreaterThan(beforeBox.height + 60)
    }
  })

  test('adapts across short laptop, tablet portrait, and mobile viewports without overflow', async ({ page }) => {
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 768, height: 1024 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(vp)
      await openEditor(page)

      if (vp.width <= 640) {
        const mobileMetrics = await page.evaluate(() => {
          const docEl = document.documentElement
          const topbar = document.querySelector<HTMLElement>('[data-testid="mobile-topbar"]')!.getBoundingClientRect()
          const strip = document.querySelector<HTMLElement>('[data-testid="mobile-toolstrip"]')!.getBoundingClientRect()
          const dock = document.querySelector<HTMLElement>('[data-testid="mobile-bottom-dock"]')!.getBoundingClientRect()
          const canvas = document.querySelector<HTMLElement>('[data-testid="editor-canvas"]')!.getBoundingClientRect()
          return {
            scrollWidth: docEl.scrollWidth,
            clientWidth: docEl.clientWidth,
            topbarBottom: topbar.bottom,
            stripBottom: strip.bottom,
            dockTop: dock.top,
            dockLeft: dock.left,
            dockRight: dock.right,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            canvasTop: canvas.top,
            canvasBottom: canvas.bottom,
          }
        })
        expect(mobileMetrics.scrollWidth).toBeLessThanOrEqual(mobileMetrics.clientWidth + 1)
        expect(mobileMetrics.dockLeft).toBeGreaterThanOrEqual(0)
        expect(mobileMetrics.dockRight).toBeLessThanOrEqual(vp.width + 1)
        expect(mobileMetrics.stripBottom).toBeLessThanOrEqual(mobileMetrics.canvasTop + 1)
        expect(mobileMetrics.canvasBottom).toBeLessThanOrEqual(mobileMetrics.dockTop + 1)
        expect(mobileMetrics.canvasWidth).toBeGreaterThan(20)
        expect(mobileMetrics.canvasHeight).toBeGreaterThan(20)
        continue
      }

      const metrics = await page.evaluate(() => {
        const docEl = document.documentElement
        const dock = document.querySelector<HTMLElement>('.bottom-dock')!.getBoundingClientRect()
        const hud = document.querySelector<HTMLElement>('.top-hud')!.getBoundingClientRect()
        const rail = document.querySelector<HTMLElement>('[data-testid="slider-rail"]')!.getBoundingClientRect()
        const canvas = document.querySelector<HTMLElement>('[data-testid="editor-canvas"]')!.getBoundingClientRect()
        return {
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
          dockLeft: dock.left,
          dockRight: dock.right,
          dockTop: dock.top,
          dockBottom: dock.bottom,
          hudBottom: hud.bottom,
          railBottom: rail.bottom,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
        }
      })

      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
      expect(metrics.dockLeft).toBeGreaterThanOrEqual(0)
      expect(metrics.dockRight).toBeLessThanOrEqual(vp.width + 1)
      expect(metrics.dockTop).toBeGreaterThan(metrics.hudBottom)
      expect(metrics.railBottom).toBeLessThanOrEqual(metrics.dockTop + 4)
      expect(metrics.canvasWidth).toBeGreaterThan(20)
      expect(metrics.canvasHeight).toBeGreaterThan(20)
    }
  })

  test('move tool preserves pixels dragged partially or completely outside canvas and restores on drag back', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')

    // Paint a 3x1 red bar at (1, 5)..(3, 5)
    await dragPixels(page, { x: 1, y: 5 }, { x: 3, y: 5 })
    await expectPixel(page, 1, 5, RED)
    await expectPixel(page, 3, 5, RED)

    // Switch to Move tool
    await page.getByTestId('tool-move').click()

    const canvasBox = (await page.getByTestId('editor-canvas').boundingBox())!
    const pxW = canvasBox.width / 32
    const pxH = canvasBox.height / 32
    const at = (gx: number, gy: number) => ({
      x: canvasBox.x + (gx + 0.5) * pxW,
      y: canvasBox.y + (gy + 0.5) * pxH,
    })

    // Drag partially off the left edge (-2, 0): (1,5)->(-1,5), (2,5)->(0,5), (3,5)->(1,5)
    const pStart1 = at(3, 5)
    const pEnd1 = at(1, 5)
    await page.mouse.move(pStart1.x, pStart1.y)
    await page.mouse.down()
    await page.mouse.move(pEnd1.x, pEnd1.y, { steps: 3 })
    await page.mouse.up()
    await expectPixel(page, 0, 5, RED)
    await expectPixel(page, 1, 5, RED)
    await expectPixel(page, 2, 5, PAPER)

    // Drag completely off the left edge (-5, 0) beyond canvas boundary and release
    const pStart2 = at(1, 5)
    const pEnd2 = at(-4, 5)
    await page.mouse.move(pStart2.x, pStart2.y)
    await page.mouse.down()
    await page.mouse.move(pEnd2.x, pEnd2.y, { steps: 3 })
    await page.mouse.up()
    await expectPixel(page, 0, 5, PAPER)
    await expectPixel(page, 1, 5, PAPER)

    // Drag back inside (+7, 0) starting from outside canvas boundaries
    const pStart3 = at(-2, 5)
    const pEnd3 = at(5, 5)
    await page.mouse.move(pStart3.x, pStart3.y)
    await page.mouse.down()
    await page.mouse.move(pEnd3.x, pEnd3.y, { steps: 3 })
    await page.mouse.up()
    await expectPixel(page, 1, 5, RED)
    await expectPixel(page, 2, 5, RED)
    await expectPixel(page, 3, 5, RED)

    // Undo brings back completely off-canvas state; Redo restores pixels
    await page.getByTestId('undo').click()
    await expectPixel(page, 1, 5, PAPER)
    await page.getByTestId('redo').click()
    await expectPixel(page, 1, 5, RED)
    await expectPixel(page, 3, 5, RED)
  })

  test('group operations support New Empty Group, multi-select New Group, Merge Group, and Ungroup', async ({ page }) => {
    await openEditor(page)

    // Paint red on Layer 2
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 2, y: 2 }, { x: 3, y: 2 })

    // Add Layer 3 and paint blue
    await page.getByTestId('add-layer').click()
    await expect(page.getByTestId('layer-count')).toHaveText('3')
    await page.getByTestId('active-color').fill('#3e63dd')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 4, y: 2 }, { x: 5, y: 2 })

    // 1. Clicking New Group with single selection adds an empty group
    await page.getByTestId('add-group').click()
    await expect(page.getByTestId('layer-count')).toHaveText('4')
    await expect(page.getByTestId('layer-row-0')).toContainText('Group')
    // Delete empty group to test multi-select New Group
    await page.getByTestId('delete-layer').click()
    await page.getByTestId('confirm-delete-layers').click()
    await expect(page.getByTestId('layer-count')).toHaveText('3')

    // 2. Multi-select Layer 3 (already active/selected) + Layer 2, then click New Group -> both move under new group
    await page.getByTestId('layer-multiselect-toggle').click()
    await page.getByTestId('layer-row-1').click()
    await page.getByTestId('add-group').click()
    // Root layers now: Group (with 2 children) + Base = 2 root layers
    await expect(page.getByTestId('layer-count')).toHaveText('2')
    await expect(page.getByTestId('layer-row-0')).toContainText('Group')
    await expect(page.getByTestId('layer-row-1')).toContainText('Layer 3')
    await expect(page.getByTestId('layer-row-2')).toContainText('Layer 2')

    // 3. Activate contextual menu on Group and click Merge Group -> group remains, children merged into 1 layer
    await page.getByTestId('layer-row-0').click()
    await expect(page.getByTestId('ctx-layer-merge-group')).toBeVisible()
    await page.getByTestId('ctx-layer-merge-group').click()
    await expect(page.getByTestId('layer-count')).toHaveText('2')
    await expect(page.getByTestId('layer-row-0')).toContainText('Group')
    await expect(page.getByTestId('layer-row-3')).toHaveCount(0)
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 4, 2, BLUE)

    // 4. Re-open Group contextual menu: Merge Group is no longer shown (only 1 child), Ungroup dissolves group
    await page.getByTestId('layer-row-0').click()
    await expect(page.getByTestId('ctx-layer-merge-group')).toBeHidden()
    await page.getByTestId('ctx-layer-ungroup').click()
    await expect(page.getByTestId('layer-count')).toHaveText('2')
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 4, 2, BLUE)
  })

  test('LYR-MSK-003: cropping mask clips base alpha without painting mask RGB and shows CROP badge', async ({ page }) => {
    await openEditor(page)

    // Draw a horizontal red line on active Layer 2 from (1,2) to (5,2)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 1, y: 2 }, { x: 5, y: 2 })
    await expectPixel(page, 1, 2, RED)
    await expectPixel(page, 5, 2, RED)

    // Add a new layer above Layer 2 and draw a blue stroke covering ONLY (1,2)..(2,2) + stray (0,0)
    await page.getByTestId('add-layer').click()
    await expect(page.getByTestId('layer-count')).toHaveText('3')
    await page.getByTestId('active-color').fill('#3e63dd')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 1, y: 2 }, { x: 2, y: 2 })
    await clickPixel(page, 0, 0)

    // Open active layer Properties and enable Cropping Mask
    await page.getByTestId('layer-row-0').click()
    await page.getByTestId('ctx-layer-properties').click()
    const cropCheckbox = page.getByTestId('layer-props-cropping-mask')
    await expect(cropCheckbox).toBeVisible()
    await cropCheckbox.check()
    await page.getByRole('dialog', { name: 'Layer Properties' }).getByRole('button', { name: /close/i }).click()

    // Timeline row shows CROP badge
    await expect(page.getByTestId('layer-mask-badge-0')).toHaveText('CROP')

    // (1,2) & (2,2) retain RED from Layer 2; (5,2) is cropped to PAPER; (0,0) stays PAPER (blue RGB discarded)
    await expectPixel(page, 1, 2, RED)
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 5, 2, PAPER)
    await expectPixel(page, 0, 0, PAPER)

    // Disabling Cropping Mask via context menu restores (5,2) RED
    await page.getByTestId('layer-row-0').click()
    await expect(page.getByTestId('ctx-layer-cropping-mask')).toBeVisible()
    await page.getByTestId('ctx-layer-cropping-mask').click()
    await expect(page.getByTestId('layer-mask-badge-0')).toHaveCount(0)
    await expectPixel(page, 5, 2, RED)
  })

  test('DRW-BRS-003: spray with opacity mode renders scattered spots with randomized opacity', async ({ page }) => {
    await openEditor(page)

    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')

    // Select Spray with Opacity brush mode and increase brush size + spray intensity
    await page.getByTestId('brush-mode-spray-opacity').click()
    await expect(page.getByTestId('brush-mode-spray-opacity')).toHaveClass(/active/)
    await expect(page.getByTestId('spray-mode')).toHaveText('SprAlpha')
    await page.getByTestId('spray-intensity-toggle').click()
    await page.getByTestId('spray-intensity').fill('75')
    await page.keyboard.press('Escape')
    await page.getByTestId('brush-size').fill('9')

    // Toggle SprAlpha <-> SprSize stays synchronized with brush mode buttons
    await page.getByTestId('spray-mode').click()
    await expect(page.getByTestId('spray-mode')).toHaveText('SprSize')
    await expect(page.getByTestId('brush-mode-spray')).toHaveClass(/active/)
    await page.getByTestId('spray-mode').click()
    await expect(page.getByTestId('spray-mode')).toHaveText('SprAlpha')
    await expect(page.getByTestId('brush-mode-spray-opacity')).toHaveClass(/active/)

    // Stamp spray with opacity at center (16, 16)
    await clickPixel(page, 16, 16)

    // Verify 9x9 region around (16,16): scattered spots (some Paper preserved) AND varied opacity blends
    const stats = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="editor-canvas"]')!
      const rect = canvas.getBoundingClientRect()
      const ctx = canvas.getContext('2d')!
      let paperCount = 0
      let paintedCount = 0
      const distinctColors = new Set<string>()
      for (let py = 12; py <= 20; py += 1) {
        for (let px = 12; px <= 20; px += 1) {
          const sx = Math.floor(((px + 0.5) / 32) * rect.width)
          const sy = Math.floor(((py + 0.5) / 32) * rect.height)
          const d = ctx.getImageData(sx, sy, 1, 1).data
          const key = `${d[0]},${d[1]},${d[2]}`
          if (d[0] === 255 && d[1] === 255 && d[2] === 255) {
            paperCount += 1
          } else {
            paintedCount += 1
            distinctColors.add(key)
          }
        }
      }
      return { paperCount, paintedCount, distinctCount: distinctColors.size }
    })

    expect(stats.paintedCount).toBeGreaterThan(3)
    expect(stats.paperCount).toBeGreaterThan(10)
    expect(stats.distinctCount).toBeGreaterThanOrEqual(2)
  })

  test('DRW-BRS-003: sequential multi-color spray with opacity strokes preserve each selected color without hue drift', async ({ page }) => {
    await openEditor(page)

    await page.getByTestId('brush-mode-spray-opacity').click()
    await expect(page.getByTestId('brush-mode-spray-opacity')).toHaveClass(/active/)
    await page.getByTestId('spray-intensity-toggle').click()
    await page.getByTestId('spray-intensity').fill('85')
    await page.keyboard.press('Escape')
    await page.getByTestId('brush-size').fill('7')

    const strokes = [
      { hex: '#e5484d', from: { x: 4, y: 6 }, to: { x: 10, y: 6 } },
      { hex: '#3e63dd', from: { x: 20, y: 6 }, to: { x: 26, y: 6 } },
      { hex: '#30a46c', from: { x: 4, y: 18 }, to: { x: 10, y: 18 } },
      { hex: '#f5a524', from: { x: 20, y: 18 }, to: { x: 26, y: 18 } },
    ] as const

    for (const s of strokes) {
      await page.getByTestId('active-color').fill(s.hex)
      await page.keyboard.press('Escape')
      await dragPixels(page, s.from, s.to)
    }

    // Palette must not blow up near 256 entries after 4 dragged spray-opacity strokes
    const swatchCount = await page.locator('[data-testid^="palette-swatch-"]').count()
    expect(swatchCount).toBeLessThan(80)

    const regionResults = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="editor-canvas"]')!
      const rect = canvas.getBoundingClientRect()
      const ctx = canvas.getContext('2d')!
      const bands = [
        { name: 'red', x0: 3, x1: 11, y0: 4, y1: 8 },
        { name: 'blue', x0: 19, x1: 27, y0: 4, y1: 8 },
        { name: 'green', x0: 3, x1: 11, y0: 16, y1: 20 },
        { name: 'orange', x0: 19, x1: 27, y0: 16, y1: 20 },
      ]
      return bands.map((b) => {
        let totalPainted = 0
        let hueMatched = 0
        for (let py = b.y0; py <= b.y1; py += 1) {
          for (let px = b.x0; px <= b.x1; px += 1) {
            const sx = Math.floor(((px + 0.5) / 32) * rect.width)
            const sy = Math.floor(((py + 0.5) / 32) * rect.height)
            const [r, g, bl] = ctx.getImageData(sx, sy, 1, 1).data
            if (r === 255 && g === 255 && bl === 255) continue
            totalPainted += 1
            if (b.name === 'red' && r! > g! + 20 && r! > bl! + 20) hueMatched += 1
            if (b.name === 'blue' && bl! > r! + 20 && bl! > g! + 10) hueMatched += 1
            if (b.name === 'green' && g! > r! + 12) hueMatched += 1
            if (b.name === 'orange' && r! >= g! && g! > bl! + 20) hueMatched += 1
          }
        }
        return { name: b.name, totalPainted, hueMatched }
      })
    })

    for (const r of regionResults) {
      expect(r.totalPainted).toBeGreaterThan(5)
      expect(r.hueMatched).toBe(r.totalPainted)
    }
  })

  test('DRW-SHP-003: shape tool rounds polygon/rect corners and hides corner radius on ellipse', async ({ page }) => {
    await openEditor(page)

    await page.getByTestId('tool-rect').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')

    // Rectangle mode shows Corner Radius slider; Ellipse mode hides it; Polygon mode shows it
    await expect(page.getByTestId('shape-corner-radius')).toBeVisible()
    await page.getByTestId('shape-mode-ellipse-outline').click()
    await expect(page.getByTestId('shape-corner-radius')).toHaveCount(0)
    await page.getByTestId('shape-mode-polygon-outline').click()
    await expect(page.getByTestId('shape-corner-radius')).toBeVisible()

    // Switch back to Rect outline with Corner Radius = 3 and draw from (4,4) to (13,13)
    await page.getByTestId('shape-mode-rect-outline').click()
    await page.getByTestId('shape-corner-radius').fill('3')
    await dragPixels(page, { x: 4, y: 4 }, { x: 13, y: 13 })

    // Sharp bounding-box corners stay Paper white while straight edge midpoints are RED
    await expectPixel(page, 4, 4, PAPER)
    await expectPixel(page, 13, 4, PAPER)
    await expectPixel(page, 4, 13, PAPER)
    await expectPixel(page, 13, 13, PAPER)
    await expectPixel(page, 8, 4, RED)
    await expectPixel(page, 4, 8, RED)
  })

  test('DRW-SHP-007: live Move and Rotate modifiers pop up while dragging shape and transform live preview', async ({ page }) => {
    await openEditor(page)

    await page.getByTestId('tool-rect').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')

    // Pop-up modifier buttons must be hidden while idle
    await expect(page.getByTestId('shape-live-modifiers')).toHaveCount(0)

    const p0 = await pixelCenter(page, 4, 4)
    const p1 = await pixelCenter(page, 12, 12)
    await page.mouse.move(p0.x, p0.y)
    await page.mouse.down()
    await page.mouse.move(p1.x, p1.y, { steps: 3 })

    // Live Move & Rotate buttons pop up next to the slider rail during drag
    await expect(page.getByTestId('shape-live-modifiers')).toBeVisible()
    await expect(page.getByTestId('shape-live-move')).toBeVisible()
    await expect(page.getByTestId('shape-live-rotate')).toBeVisible()
    await expectPixel(page, 4, 4, RED)

    // Hold live Move button while dragging by (+6, +6) translates the shape cleanly
    await page.getByTestId('shape-live-move').dispatchEvent('pointerdown', { pointerId: 2 })
    await expect(page.getByTestId('shape-live-move')).toHaveClass(/active/)
    const p2 = await pixelCenter(page, 18, 18)
    await page.mouse.move(p2.x, p2.y, { steps: 3 })
    await page.getByTestId('shape-live-move').dispatchEvent('pointerup', { pointerId: 2 })

    // Translated box now spans (10,10)..(18,18); old (4,4) corner is back to PAPER
    await expectPixel(page, 4, 4, PAPER)
    await expectPixel(page, 10, 10, RED)
    await expectPixel(page, 18, 18, RED)

    // Hold Alt (or Rotate button) and sweep around center (14,14) to rotate ~45deg
    await page.keyboard.down('Alt')
    await expect(page.getByTestId('shape-live-rotate')).toHaveClass(/active/)
    const p3 = await pixelCenter(page, 14, 19)
    await page.mouse.move(p3.x, p3.y, { steps: 4 })
    await page.keyboard.up('Alt')

    // Unrotated corner (10,10) is no longer on the rotated square
    await expectPixel(page, 10, 10, PAPER)

    // Releasing mouse commits shape and hides live modifier buttons
    await page.mouse.up()
    await expect(page.getByTestId('shape-live-modifiers')).toHaveCount(0)

    await page.getByTestId('undo').click()
    await expectPixel(page, 14, 9, PAPER)
  })

  test('UIW-LAY-009: layer panel dock position switches between Bottom, Left, and Right without overlap and persists', async ({ page }) => {
    await openEditor(page)

    const layers = page.getByTestId('layers-panel')
    await expect(layers).toHaveAttribute('data-dock-position', 'bottom')

    // Switch to Left dock via Settings -> Workspace -> Layer panel position
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await expect(page.getByTestId('settings-layer-panel-position')).toHaveValue('bottom')
    await page.getByTestId('settings-layer-panel-position').selectOption('left')
    await page.getByRole('button', { name: 'Close settings' }).click()

    await expect(layers).toHaveAttribute('data-dock-position', 'left')
    await expect(page.getByTestId('dock-width-handle')).toBeVisible()

    const leftBoxes = await page.evaluate(() => {
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const rail = document.querySelector('[data-testid="slider-rail"]')!.getBoundingClientRect()
      const canvas = document.querySelector('[data-testid="editor-canvas"]')!.getBoundingClientRect()
      const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      const hud = document.querySelector('.top-hud')!.getBoundingClientRect()
      return { l, rail, canvas, dock, hud, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }
    })

    expect(leftBoxes.sw).toBeLessThanOrEqual(leftBoxes.cw + 1)
    expect(leftBoxes.l.top).toBeGreaterThanOrEqual(leftBoxes.hud.bottom - 1)
    expect(leftBoxes.l.left).toBeLessThan(leftBoxes.rail.left)
    expect(leftBoxes.l.right).toBeLessThanOrEqual(leftBoxes.rail.left)
    expect(leftBoxes.rail.right).toBeLessThan(leftBoxes.canvas.left)
    expect(leftBoxes.l.right).toBeLessThanOrEqual(leftBoxes.dock.left)

    // Resize width via double-click on dock-width-handle, then collapse/expand cleanly
    await page.getByTestId('dock-width-handle').dblclick()
    const widenedWidth = (await layers.boundingBox())!.width
    expect(widenedWidth).toBeGreaterThan(leftBoxes.l.width + 40)

    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeHidden()
    const collapsedBoxes = await page.evaluate(() => ({
      l: document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect(),
      rail: document.querySelector('[data-testid="slider-rail"]')!.getBoundingClientRect(),
    }))
    expect(collapsedBoxes.l.bottom).toBeLessThanOrEqual(collapsedBoxes.rail.top)

    await page.getByTestId('toggle-layers').click()
    await expect(page.getByTestId('layer-row-0')).toBeVisible()

    // Reload and verify Left dock position persists
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.getByTestId('layers-panel')).toHaveAttribute('data-dock-position', 'left')

    // Draw on canvas while docked Left
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 4, y: 4 }, { x: 6, y: 4 })
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 4, RED)

    // Switch to Right dock via Settings -> Workspace
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByTestId('settings-layer-panel-position').selectOption('right')
    await page.getByRole('button', { name: 'Close settings' }).click()

    await expect(page.getByTestId('layers-panel')).toHaveAttribute('data-dock-position', 'right')
    const rightBoxes = await page.evaluate(() => {
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const ctx = document.querySelector('[data-testid="contextual-menu"]')!.getBoundingClientRect()
      const canvas = document.querySelector('[data-testid="editor-canvas"]')!.getBoundingClientRect()
      const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      return { l, ctx, canvas, dock, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }
    })

    expect(rightBoxes.sw).toBeLessThanOrEqual(rightBoxes.cw + 1)
    expect(rightBoxes.l.left).toBeGreaterThanOrEqual(rightBoxes.ctx.right)
    expect(rightBoxes.ctx.left).toBeGreaterThan(rightBoxes.canvas.right)
    expect(rightBoxes.dock.right).toBeLessThanOrEqual(rightBoxes.l.left)

    // Verify responsive tablet (768x1024) side-dock geometry and mobile (375x667) canvas-first layout without overflow
    await page.setViewportSize({ width: 768, height: 1024 })
    for (const pos of ['left', 'right'] as const) {
      await page.getByTestId('settings').click()
      await page.getByTestId('settings-tab-workspace').click()
      await page.getByTestId('settings-layer-panel-position').selectOption(pos)
      await page.getByRole('button', { name: 'Close settings' }).click()
      await expect(page.getByTestId('layers-panel')).toHaveAttribute('data-dock-position', pos)

      const metrics = await page.evaluate(() => {
        const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
        const rail = document.querySelector('[data-testid="slider-rail"]')!.getBoundingClientRect()
        const ctx = document.querySelector('[data-testid="contextual-menu"]')!.getBoundingClientRect()
        const canvas = document.querySelector('[data-testid="editor-canvas"]')!.getBoundingClientRect()
        const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
        return {
          l,
          rail,
          ctx,
          canvas,
          dock,
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }
      })

      expect(metrics.sw).toBeLessThanOrEqual(metrics.cw + 1)
      expect(metrics.canvas.width).toBeGreaterThan(20)
      expect(metrics.canvas.height).toBeGreaterThan(20)
      if (pos === 'left') {
        expect(metrics.l.right).toBeLessThanOrEqual(metrics.rail.left)
        expect(metrics.l.right).toBeLessThanOrEqual(metrics.dock.left)
      } else {
        expect(metrics.ctx.right).toBeLessThanOrEqual(metrics.l.left)
        expect(metrics.dock.right).toBeLessThanOrEqual(metrics.l.left)
      }
    }

    await page.setViewportSize({ width: 375, height: 667 })
    await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'mobile')
    const mobileSideDockOverflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      canvas: document.querySelector('[data-testid="editor-canvas"]')!.getBoundingClientRect(),
    }))
    expect(mobileSideDockOverflow.sw).toBeLessThanOrEqual(mobileSideDockOverflow.cw + 1)
    expect(mobileSideDockOverflow.canvas.width).toBeGreaterThan(20)
    expect(mobileSideDockOverflow.canvas.height).toBeGreaterThan(20)

    // Reset workspace layout restores Bottom dock position
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByRole('button', { name: 'Reset workspace layout' }).click()
    await expect(page.getByTestId('layers-panel')).toHaveAttribute('data-dock-position', 'bottom')
  })

  test('UIW-LAY-010: layer-only panel mode hides frames, renders large live layer thumbnails on side dock, and persists', async ({ page }) => {
    await openEditor(page)

    // Add a second layer and paint red pixels on it so each layer thumbnail is distinct
    await page.getByTestId('add-layer').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 4, y: 4 }, { x: 14, y: 14 })

    const layers = page.getByTestId('layers-panel')
    await expect(layers).toHaveAttribute('data-layer-only', 'false')
    await expect(page.getByTestId('frame-tab-0')).toBeVisible()
    await expect(page.getByTestId('cel-cell-0-0')).toBeVisible()
    await expect(page.getByTestId('layer-thumb-0')).toHaveCount(0)

    // Enable Layer-only panel in Settings -> Workspace (while Layer panel position is Bottom)
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByTestId('settings-layer-only-panel').check()
    await page.getByRole('button', { name: 'Close settings' }).click()

    // Panel switches to Layer-only mode and automatically docks to the side (Right)
    await expect(layers).toHaveAttribute('data-layer-only', 'true')
    await expect(layers).toHaveAttribute('data-dock-position', 'right')
    await expect(layers).toContainText('Layers')
    await expect(page.getByTestId('frame-tab-0')).toHaveCount(0)
    await expect(page.getByTestId('cel-cell-0-0')).toHaveCount(0)
    await expect(page.getByTestId('play-animation')).toHaveCount(0)

    // Procreate-style larger thumbnails & blend/opacity metadata render per layer
    // Default document opens with Base + Layer 2; adding a layer creates 3 rows top-to-bottom:
    // row 0 = painted Layer 3, row 1 = empty Layer 2, row 2 = Base paper layer.
    const thumb0 = page.getByTestId('layer-thumb-0')
    const thumb1 = page.getByTestId('layer-thumb-1')
    const thumb2 = page.getByTestId('layer-thumb-2')
    await expect(thumb0).toBeVisible()
    await expect(thumb1).toBeVisible()
    await expect(thumb2).toBeVisible()
    await expect(page.getByTestId('layer-only-meta-0')).toContainText('normal · 100%')

    const thumbBox = await thumb0.boundingBox()
    expect(thumbBox).not.toBeNull()
    expect(thumbBox!.width).toBeGreaterThanOrEqual(32)
    expect(thumbBox!.height).toBeGreaterThanOrEqual(32)

    // Upper painted layer thumbnail (row 0) contains red pixels; middle empty layer (row 1) is transparent; base paper (row 2) is white
    const thumbPixels = await page.evaluate(() => {
      const c0 = document.querySelector('[data-testid="layer-thumb-0"]') as HTMLCanvasElement
      const c1 = document.querySelector('[data-testid="layer-thumb-1"]') as HTMLCanvasElement
      const c2 = document.querySelector('[data-testid="layer-thumb-2"]') as HTMLCanvasElement
      const ctx0 = c0.getContext('2d')!
      const ctx1 = c1.getContext('2d')!
      const ctx2 = c2.getContext('2d')!
      const d0 = ctx0.getImageData(0, 0, c0.width, c0.height).data
      const d1 = ctx1.getImageData(0, 0, c1.width, c1.height).data
      const d2 = ctx2.getImageData(0, 0, c2.width, c2.height).data
      let hasRed0 = false
      for (let i = 0; i < d0.length; i += 4) {
        if (d0[i + 3]! > 200 && d0[i]! > 180 && d0[i + 1]! < 100) {
          hasRed0 = true
          break
        }
      }
      return {
        hasRed0,
        p1: [d1[0], d1[1], d1[2], d1[3]],
        p2: [d2[0], d2[1], d2[2], d2[3]],
      }
    })
    expect(thumbPixels.hasRed0).toBe(true)
    expect(thumbPixels.p1).toEqual([0, 0, 0, 0])
    expect(thumbPixels.p2).toEqual([255, 255, 255, 255])

    // Explicit Left position is respected while Layer-only mode stays active
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByTestId('settings-layer-panel-position').selectOption('left')
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(layers).toHaveAttribute('data-dock-position', 'left')
    await expect(layers).toHaveAttribute('data-layer-only', 'true')

    // Wait for auto-save cycle (900ms) to clear recovery snapshot, then verify persistence across reload
    await page.waitForTimeout(1200)
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(layers).toHaveAttribute('data-layer-only', 'true')
    await expect(layers).toHaveAttribute('data-dock-position', 'left')
    await expect(page.getByTestId('layer-thumb-0')).toBeVisible()
    await expect(page.getByTestId('frame-tab-0')).toHaveCount(0)

    // Verify tablet (768x1024) non-overflow & non-overlap in Layer-only mode, plus mobile (375x667) layers sheet
    await page.setViewportSize({ width: 768, height: 1024 })
    const tabletLayerMetrics = await page.evaluate(() => {
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const rail = document.querySelector('[data-testid="slider-rail"]')!.getBoundingClientRect()
      const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      const thumb = document.querySelector('[data-testid="layer-thumb-0"]')!.getBoundingClientRect()
      return {
        l,
        rail,
        dock,
        thumb,
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }
    })
    expect(tabletLayerMetrics.sw).toBeLessThanOrEqual(tabletLayerMetrics.cw + 1)
    expect(tabletLayerMetrics.l.right).toBeLessThanOrEqual(tabletLayerMetrics.rail.left)
    expect(tabletLayerMetrics.l.right).toBeLessThanOrEqual(tabletLayerMetrics.dock.left)
    expect(tabletLayerMetrics.thumb.width).toBeGreaterThanOrEqual(24)

    await page.setViewportSize({ width: 375, height: 667 })
    await page.getByTestId('mobile-tab-layers').click()
    await expect(page.getByTestId('layer-thumb-0')).toBeVisible()
    const mobileLayerOverflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      thumb: document.querySelector('[data-testid="layer-thumb-0"]')!.getBoundingClientRect(),
    }))
    expect(mobileLayerOverflow.sw).toBeLessThanOrEqual(mobileLayerOverflow.cw + 1)
    expect(mobileLayerOverflow.thumb.width).toBeGreaterThanOrEqual(24)
    await page.getByTestId('mobile-sheet-collapse').click()

    // Reset workspace layout disables Layer-only mode and restores Bottom timeline
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByRole('button', { name: 'Reset workspace layout' }).click()
    await expect(layers).toHaveAttribute('data-layer-only', 'false')
    await expect(layers).toHaveAttribute('data-dock-position', 'bottom')
    await expect(page.getByTestId('frame-tab-0')).toBeVisible()
    await expect(page.getByTestId('layer-thumb-0')).toHaveCount(0)
  })

  test('DRW-LIN-003: Hold Quick Shape on Straight Line activates Poly-line chaining, Undo Pt, same-coord commit, single undo step, and settings toggle', async ({
    page,
  }) => {
    await openEditor(page)

    // Switch to Line tool and choose red color
    await page.getByTestId('tool-line').click()
    await page.getByTestId('active-color').fill('#e5484d')

    // Verify Hold Quick Shape toggle is enabled by default in Settings -> Input & Tools
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-input').click()
    await expect(page.getByTestId('settings-quick-shape-line')).toBeChecked()
    await page.getByRole('button', { name: 'Close settings' }).click()

    // Draw initial line from (4, 4) to (14, 4) and hold in place to trigger Quick Shape -> Poly-line
    const p0 = await pixelCenter(page, 4, 4)
    const p1 = await pixelCenter(page, 14, 4)
    await page.mouse.move(p0.x, p0.y)
    await page.mouse.down()
    await page.mouse.move(p1.x, p1.y, { steps: 10 })
    await expect(page.getByTestId('polyline-overlay')).toHaveCount(0)

    await page.waitForTimeout(550)
    await expect(page.getByTestId('polyline-overlay')).toBeVisible()
    await expect(page.getByTestId('polyline-toolbar')).toBeVisible()
    await expect(page.getByTestId('polyline-point-count')).toHaveText('2 pts')
    await expect(page.getByTestId('polyline-undo-point')).toBeDisabled()

    // Release pointer: Poly-line remains active awaiting additional vertices
    await page.mouse.up()
    await expect(page.getByTestId('polyline-overlay')).toBeVisible()

    // Hover to preview next segment, then click to append vertex 3 at (14, 16)
    const p2 = await pixelCenter(page, 14, 16)
    await page.mouse.move(p2.x, p2.y)
    await clickPixel(page, 14, 16)
    await expect(page.getByTestId('polyline-point-count')).toHaveText('3 pts')
    await expect(page.getByTestId('polyline-undo-point')).toBeEnabled()

    // Append vertex 4 at (6, 16), then undo that vertex via Undo Pt
    await clickPixel(page, 6, 16)
    await expect(page.getByTestId('polyline-point-count')).toHaveText('4 pts')
    await expectPixel(page, 10, 16, [229, 72, 77, 255])

    await page.getByTestId('polyline-undo-point').click()
    await expect(page.getByTestId('polyline-point-count')).toHaveText('3 pts')
    await clickPixel(page, 6, 16)
    await expect(page.getByTestId('polyline-point-count')).toHaveText('4 pts')

    // Tap the exact same coordinate as the last vertex to complete Poly-line cleanly
    await clickPixel(page, 6, 16)
    await expect(page.getByTestId('polyline-overlay')).toHaveCount(0)

    // Verify all 3 chained segments painted and unrelated interior pixel stays paper white
    await expectPixel(page, 9, 4, [229, 72, 77, 255])
    await expectPixel(page, 14, 10, [229, 72, 77, 255])
    await expectPixel(page, 10, 16, [229, 72, 77, 255])
    await expectPixel(page, 9, 10, [255, 255, 255, 255])

    // Entire poly-line commits as a single atomic Undo / Redo step
    await page.keyboard.press('Control+z')
    await expectPixel(page, 9, 4, [255, 255, 255, 255])
    await expectPixel(page, 14, 10, [255, 255, 255, 255])
    await expectPixel(page, 10, 16, [255, 255, 255, 255])

    await page.keyboard.press('Control+y')
    await expectPixel(page, 9, 4, [229, 72, 77, 255])
    await expectPixel(page, 14, 10, [229, 72, 77, 255])
    await expectPixel(page, 10, 16, [229, 72, 77, 255])

    // Disabling Hold Quick Shape on Line tool in Settings -> Input & Tools prevents Poly-line promotion
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-input').click()
    await page.getByTestId('settings-quick-shape-line').uncheck()
    await page.getByRole('button', { name: 'Close settings' }).click()

    const q0 = await pixelCenter(page, 20, 4)
    const q1 = await pixelCenter(page, 28, 4)
    await page.mouse.move(q0.x, q0.y)
    await page.mouse.down()
    await page.mouse.move(q1.x, q1.y, { steps: 10 })
    await page.waitForTimeout(550)
    await expect(page.getByTestId('polyline-overlay')).toHaveCount(0)
    await page.mouse.up()
    await expectPixel(page, 24, 4, [229, 72, 77, 255])
  })

  test('INP-QAK-013: custom hardware keyboard shortcuts rebind, resolve conflicts, persist across reload, clear, and reset to defaults', async ({
    page,
  }) => {
    await openEditor(page)

    // Switch initially to Eyedropper so we can prove key capture does NOT fire global shortcuts
    await page.getByTestId('tool-eyedropper').click()
    await expect(page.getByTestId('tool-eyedropper')).toHaveAttribute('aria-pressed', 'true')

    // Open Settings -> Keyboard tab and verify default bindings + search filter
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-shortcuts').click()
    await expect(page.getByTestId('settings-keyboard-panel')).toBeVisible()
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('B')
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('E')
    await expect(page.getByTestId('shortcut-bind-edit-undo')).toHaveText('Ctrl/⌘ + Z')

    await page.getByTestId('shortcuts-search').fill('eraser')
    await expect(page.getByTestId('shortcut-row-tool-eraser')).toBeVisible()
    await expect(page.getByTestId('shortcut-row-tool-brush')).toHaveCount(0)
    await page.getByTestId('shortcuts-search').fill('')

    // Rebind Brush to 'e' (conflicts with Eraser -> clears Eraser automatically)
    await page.getByTestId('shortcut-bind-tool-brush').click()
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('Press key...')
    await page.keyboard.press('e')
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('E')
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('Unassigned')
    await expect(page.getByTestId('tool-eyedropper')).toHaveAttribute('aria-pressed', 'true')

    // Escape cancels shortcut capture cleanly without closing Settings modal
    await page.getByTestId('shortcut-bind-tool-eraser').click()
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('Press key...')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('settings-dialog')).toBeVisible()
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('Unassigned')

    // Clear Line shortcut and rebind Undo to Alt+z
    await page.getByTestId('shortcut-clear-tool-line').click()
    await expect(page.getByTestId('shortcut-bind-tool-line')).toHaveText('Unassigned')

    await page.getByTestId('shortcut-bind-edit-undo').click()
    await page.keyboard.press('Alt+z')
    await expect(page.getByTestId('shortcut-bind-edit-undo')).toHaveText('Alt + Z')

    await page.getByRole('button', { name: 'Close settings' }).click()

    // Old 'l' and 'b' should no longer switch away from Eyedropper; 'e' now switches to Brush
    await page.keyboard.press('l')
    await page.keyboard.press('b')
    await expect(page.getByTestId('tool-eyedropper')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('e')
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')

    // Paint a pixel, confirm Control+z no longer undoes, and Alt+z executes custom Undo
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 6, 6)
    await expectPixel(page, 6, 6, [229, 72, 77, 255])

    await page.keyboard.press('Control+z')
    await expectPixel(page, 6, 6, [229, 72, 77, 255])
    await page.keyboard.press('Alt+z')
    await expectPixel(page, 6, 6, [255, 255, 255, 255])

    // Reload and confirm custom shortcuts persist
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await page.keyboard.press('e')
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-shortcuts').click()
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('E')
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('Unassigned')
    await expect(page.getByTestId('shortcut-bind-tool-line')).toHaveText('Unassigned')
    await expect(page.getByTestId('shortcut-bind-edit-undo')).toHaveText('Alt + Z')

    // Reset restores factory defaults
    await page.getByTestId('shortcuts-reset-all').click()
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('B')
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('E')
    await expect(page.getByTestId('shortcut-bind-tool-line')).toHaveText('L')
    await expect(page.getByTestId('shortcut-bind-edit-undo')).toHaveText('Ctrl/⌘ + Z')

    await page.getByRole('button', { name: 'Close settings' }).click()
    await page.keyboard.press('e')
    await expect(page.getByTestId('tool-eraser')).toHaveAttribute('aria-pressed', 'true')
  })

  test('UIW-LAY-011: expanded width timeline mode spans full bottom width, enforces Bottom-only availability, avoids overlap, and persists', async ({
    page,
  }) => {
    await openEditor(page)

    const layers = page.getByTestId('layers-panel')
    await expect(layers).toHaveAttribute('data-dock-position', 'bottom')
    await expect(layers).toHaveAttribute('data-expanded-width', 'false')

    // Add several frames so the wider timeline reveals more animation frame columns
    for (let i = 0; i < 6; i += 1) {
      await page.getByTestId('add-frame').click()
    }
    await expect(page.getByTestId('frame-tab-6')).toBeVisible()

    const baselineBoxes = await page.evaluate(() => ({
      layers: document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect(),
      framesCol: document.querySelector('.frames-column')!.getBoundingClientRect(),
    }))

    // Enable Expanded width timeline in Settings -> Workspace
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    const expandedCheckbox = page.getByTestId('settings-expanded-width-timeline')
    await expect(expandedCheckbox).toBeEnabled()
    await expect(expandedCheckbox).not.toBeChecked()
    await expandedCheckbox.check()
    await page.getByRole('button', { name: 'Close settings' }).click()

    await expect(layers).toHaveAttribute('data-expanded-width', 'true')
    await expect(layers).toHaveAttribute('data-dock-position', 'bottom')

    // Verify full-width span, wider frames column, zero overlap, and unobscured viewport hit-testing
    const expandedMetrics = await page.evaluate(() => {
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const f = document.querySelector('.frames-column')!.getBoundingClientRect()
      const g = document.querySelector('[data-testid="gesture-pad"]')!.getBoundingClientRect()
      const p = document.querySelector('[data-testid="palette-panel"]')!.getBoundingClientRect()
      const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      const rail = document.querySelector('[data-testid="slider-rail"]')!.getBoundingClientRect()
      const ctx = document.querySelector('[data-testid="contextual-menu"]')!.getBoundingClientRect()
      const openAboveRight = document.elementFromPoint(l.right - 40, p.top + p.height / 2)
      return {
        l,
        f,
        g,
        p,
        dock,
        rail,
        ctx,
        cornerToggleCount: document.querySelectorAll('.corner-toggle').length,
        statusTop: document.querySelector('.statusbar')!.getBoundingClientRect().top,
        openAboveRightClass: openAboveRight?.className ?? '',
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }
    })

    expect(expandedMetrics.cornerToggleCount).toBe(0)
    expect(expandedMetrics.sw).toBeLessThanOrEqual(expandedMetrics.cw + 1)
    expect(expandedMetrics.l.left).toBeLessThanOrEqual(10)
    expect(expandedMetrics.l.right).toBeGreaterThanOrEqual(expandedMetrics.cw - 10)
    expect(expandedMetrics.l.width).toBeGreaterThan(baselineBoxes.layers.width + 350)
    expect(expandedMetrics.f.width).toBeGreaterThan(baselineBoxes.framesCol.width + 350)
    expect(expandedMetrics.l.top).toBeGreaterThanOrEqual(expandedMetrics.g.bottom)
    expect(expandedMetrics.l.top).toBeGreaterThanOrEqual(expandedMetrics.p.bottom)
    expect(expandedMetrics.rail.bottom).toBeLessThanOrEqual(expandedMetrics.dock.top)
    expect(expandedMetrics.ctx.bottom).toBeLessThanOrEqual(expandedMetrics.dock.top)
    expect(expandedMetrics.l.bottom).toBeLessThanOrEqual(expandedMetrics.statusTop + 1)
    expect(expandedMetrics.openAboveRightClass).toContain('viewport')

    // Painting on canvas works cleanly while expanded-width timeline is active
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 3, y: 3 }, { x: 5, y: 3 })
    await expectPixel(page, 3, 3, RED)
    await expectPixel(page, 5, 3, RED)

    // Bottom-only enforcement: disabled when switched to Left dock, re-enabled on Bottom
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByTestId('settings-layer-panel-position').selectOption('left')
    await expect(expandedCheckbox).toBeDisabled()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(layers).toHaveAttribute('data-dock-position', 'left')
    await expect(layers).toHaveAttribute('data-expanded-width', 'false')

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByTestId('settings-layer-panel-position').selectOption('bottom')
    await expect(expandedCheckbox).toBeEnabled()
    await expect(expandedCheckbox).toBeChecked()

    // Layer-only mode auto-docks to side, so Expanded width disables cleanly until Layer-only is turned off
    await page.getByTestId('settings-layer-only-panel').check()
    await expect(expandedCheckbox).toBeDisabled()
    await page.getByTestId('settings-layer-only-panel').uncheck()
    await expect(expandedCheckbox).toBeEnabled()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(layers).toHaveAttribute('data-expanded-width', 'true')

    // Persist across reload
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(layers).toHaveAttribute('data-expanded-width', 'true')
    await expect(layers).toHaveAttribute('data-dock-position', 'bottom')

    // Responsive verification at tablet (768x1024) and mobile (375x667)
    await page.setViewportSize({ width: 768, height: 1024 })
    const tabletExpandedMetrics = await page.evaluate(() => {
      const l = document.querySelector('[data-testid="layers-panel"]')!.getBoundingClientRect()
      const p = document.querySelector('[data-testid="palette-panel"]')!.getBoundingClientRect()
      const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect()
      const rail = document.querySelector('[data-testid="slider-rail"]')!.getBoundingClientRect()
      const canvas = document.querySelector('[data-testid="editor-canvas"]')!.getBoundingClientRect()
      return {
        l,
        p,
        dock,
        rail,
        canvas,
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }
    })
    expect(tabletExpandedMetrics.sw).toBeLessThanOrEqual(tabletExpandedMetrics.cw + 1)
    expect(tabletExpandedMetrics.l.width).toBeGreaterThanOrEqual(768 - 20)
    expect(tabletExpandedMetrics.l.top).toBeGreaterThanOrEqual(tabletExpandedMetrics.p.bottom)
    expect(tabletExpandedMetrics.rail.bottom).toBeLessThanOrEqual(tabletExpandedMetrics.dock.top)
    expect(tabletExpandedMetrics.canvas.width).toBeGreaterThan(20)

    await page.setViewportSize({ width: 375, height: 667 })
    await page.getByTestId('mobile-tab-frames').click()
    await expect(page.getByTestId('frame-tab-0')).toBeVisible()
    const mobileExpandedOverflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      canvas: document.querySelector('[data-testid="editor-canvas"]')!.getBoundingClientRect(),
    }))
    expect(mobileExpandedOverflow.sw).toBeLessThanOrEqual(mobileExpandedOverflow.cw + 1)
    expect(mobileExpandedOverflow.canvas.width).toBeGreaterThan(20)
    await page.getByTestId('mobile-sheet-collapse').click()

    // Reset workspace layout disables Expanded width timeline mode
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await page.getByRole('button', { name: 'Reset workspace layout' }).click()
    await expect(layers).toHaveAttribute('data-expanded-width', 'false')
    const resetLayersBox = await layers.boundingBox()
    expect(resetLayersBox!.width).toBeLessThan(expandedMetrics.l.width - 300)
  })

  test('INP-QAK-014: default keyboard shortcut reference list, out-of-the-box layer shortcuts, and default-restore hints work end-to-end', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Open Default Keyboard Shortcuts reference via '?'
    await page.keyboard.press('Shift+?')
    const refModal = page.getByTestId('shortcuts-reference-modal')
    await expect(refModal).toBeVisible()
    for (const cat of ['tools', 'edit', 'layers', 'view', 'timeline']) {
      await expect(page.getByTestId(`shortcuts-ref-cat-${cat}`)).toBeVisible()
    }
    await expect(page.getByTestId('shortcuts-ref-structural')).toBeVisible()
    await expect(page.getByTestId('shortcut-ref-default-layer-new')).toHaveText('Shift + N')
    await expect(page.getByTestId('shortcut-ref-default-layer-up')).toHaveText('Alt + ↑')

    // Search inside reference modal and close with Escape
    await page.getByTestId('shortcuts-ref-search').fill('layer')
    await expect(page.getByTestId('shortcut-ref-row-layer-duplicate')).toBeVisible()
    await expect(page.getByTestId('shortcut-ref-row-tool-brush')).toHaveCount(0)
    await page.getByTestId('shortcuts-ref-search').fill('')
    await page.keyboard.press('Escape')
    await expect(refModal).toHaveCount(0)

    // 2. Execute out-of-the-box layer shortcuts on canvas
    const initialLayerCount = await page.locator('.layer-row').count()
    const initialActiveText = (await page.locator('.status-quiet').textContent()) ?? ''
    const expectedNewLayerName = `Layer ${initialLayerCount + 1}`

    await page.keyboard.press('Shift+N')
    await expect(page.locator('.layer-row')).toHaveCount(initialLayerCount + 1)
    await expect(page.locator('.status-quiet')).toContainText(`Active: ${expectedNewLayerName}`)

    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 10, 10)
    await expectPixel(page, 10, 10, [229, 72, 77, 255])

    // Toggle active layer visibility off then back on
    await page.keyboard.press('Shift+V')
    await expectPixel(page, 10, 10, [255, 255, 255, 255])
    await page.keyboard.press('Shift+V')
    await expectPixel(page, 10, 10, [229, 72, 77, 255])

    // Step layer selection down to previous layer and back up to newly created layer
    await page.keyboard.press('Alt+ArrowDown')
    await expect(page.locator('.status-quiet')).toHaveText(initialActiveText)
    await page.keyboard.press('Alt+ArrowUp')
    await expect(page.locator('.status-quiet')).toContainText(`Active: ${expectedNewLayerName}`)

    // Duplicate new layer and Merge Down
    await page.keyboard.press('Shift+D')
    await expect(page.locator('.layer-row')).toHaveCount(initialLayerCount + 2)
    await page.keyboard.press('Shift+M')
    await expect(page.locator('.layer-row')).toHaveCount(initialLayerCount + 1)
    await expectPixel(page, 10, 10, [229, 72, 77, 255])

    // 3. Rebind Brush to 'k', verify dynamic tooltip + Default badge + per-row restore
    await page.keyboard.press('Shift+?')
    await expect(refModal).toBeVisible()
    await page.getByTestId('shortcuts-ref-customize').click()
    await expect(page.getByTestId('settings-keyboard-panel')).toBeVisible()
    await expect(page.getByTestId('shortcut-bind-layer-new')).toHaveText('Shift + N')

    await page.getByTestId('shortcut-bind-tool-brush').click()
    await page.keyboard.press('k')
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('K')
    await expect(page.getByTestId('shortcut-default-tool-brush')).toHaveText('Default: B')
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('title', 'Brush (K)')

    // Reference modal reflects active 'K' alongside factory default 'B'
    await page.getByTestId('open-shortcuts-reference').click()
    await expect(page.getByTestId('shortcuts-reference-modal')).toBeVisible()
    await expect(page.getByTestId('shortcut-ref-active-tool-brush')).toHaveText('K')
    await expect(page.getByTestId('shortcut-ref-default-tool-brush')).toHaveText('B')

    // Return to Settings -> Keyboard and restore single shortcut default via ↺
    await page.getByTestId('shortcuts-ref-customize').click()
    await page.getByTestId('shortcut-restore-tool-brush').click()
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('B')
    await expect(page.getByTestId('shortcut-default-tool-brush')).toHaveCount(0)
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('title', 'Brush (B)')
  })

  test('ANI-FRM-008: toggles Timeline frame numbers and Tileset indices between 1-based default and 0-based', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Default 1-based indexing in Timeline
    await expect(page.getByTestId('frame-tab-0')).toHaveText('1')
    await expect(page.getByTestId('timeline-frame-counter')).toHaveText('F1/1')
    await page.getByTestId('add-frame').click()
    await expect(page.getByTestId('frame-tab-0')).toHaveText('1')
    await expect(page.getByTestId('frame-tab-1')).toHaveText('2')
    await expect(page.getByTestId('timeline-frame-counter')).toHaveText('F2/2')

    // 2. Default 1-based indexing in Tileset Panel
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await page.getByTestId('tileset-add-empty').click()
    await expect(page.getByTestId('tileset-tile-0')).toContainText('#1')
    await expect(page.getByTestId('tileset-tile-0')).toHaveAttribute('title', /^Tile #1\b/)

    // 3. Toggle Indices start at 0 in Settings -> Appearance
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-appearance').click()
    const zeroIndexToggle = page.getByTestId('settings-indices-start-at-zero')
    await expect(zeroIndexToggle).not.toBeChecked()
    await zeroIndexToggle.check()
    await page.getByRole('button', { name: 'Close settings' }).click()

    // 4. Verify immediate switch to 0-based in Timeline & Tileset
    await expect(page.getByTestId('frame-tab-0')).toHaveText('0')
    await expect(page.getByTestId('frame-tab-1')).toHaveText('1')
    await expect(page.getByTestId('timeline-frame-counter')).toHaveText('F1/2')
    await page.getByTestId('frame-tab-0').click()
    await expect(page.getByTestId('timeline-frame-counter')).toHaveText('F0/2')

    // Frame contextual menu tag label also reflects 0-based range & creates tag with 0-based tooltip
    await page.getByTestId('frame-tab-0').click()
    await expect(page.getByTestId('ctx-frame-tag-toggle')).toContainText('Tag (0..0)')
    await page.getByTestId('ctx-frame-tag-toggle').click()
    await page.getByTestId('ctx-frame-tag-create').click()
    const tagPill = page.locator('.frame-tag-pill').first()
    await expect(tagPill).toHaveAttribute('title', /Frames 0-0/)

    // Tileset badges switch to #0, #1
    await expect(page.getByTestId('tileset-tile-0')).toContainText('#0')
    await expect(page.getByTestId('tileset-tile-0')).toHaveAttribute('title', /^Tile #0\b/)
    await page.getByTestId('tileset-add-empty').click()
    await expect(page.getByTestId('tileset-tile-1')).toContainText('#1')

    // 5. Wait for auto-save cycle (900ms) to persist the 2-frame project, then verify persistence across reload
    await page.waitForTimeout(1200)
    await page.reload()
    await page.getByTestId('frame-tab-0').waitFor({ state: 'visible' })
    await expect(page.getByTestId('frame-tab-0')).toHaveText('0')
    await expect(page.getByTestId('frame-tab-1')).toHaveText('1')
    await expect(page.getByTestId('timeline-frame-counter')).toHaveText('F0/2')

    // 6. Toggle back off -> reverts cleanly to 1-based indexing
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-appearance').click()
    await expect(page.getByTestId('settings-indices-start-at-zero')).toBeChecked()
    await page.getByTestId('settings-indices-start-at-zero').uncheck()
    await page.getByRole('button', { name: 'Close settings' }).click()

    await expect(page.getByTestId('frame-tab-0')).toHaveText('1')
    await expect(page.getByTestId('frame-tab-1')).toHaveText('2')
    await expect(page.getByTestId('timeline-frame-counter')).toHaveText('F1/2')
  })

  test('TIL-TLS-003: multi-tile selection stamps sequentially in Order mode and varies in Random mode across Tile Brush and Tile Bucket', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Add a tilemap layer (default 32x32 canvas with 8x8 tile grid = 4x4 cells)
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()

    // Paint 3 distinct 8x8 tiles in row 0: (0,0) RED, (1,0) BLUE, (2,0) GREEN
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 12, 4)
    await page.getByTestId('active-color').fill('#30a46c')
    await clickPixel(page, 20, 4)

    // 2. Open Tileset Panel and verify all 3 unique tiles appear
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-2')).toBeVisible()

    // 3. Enable Multi-select and pick tiles in custom sequence: tile-1 (BLUE), tile-0 (RED), tile-2 (GREEN)
    await page.getByTestId('tileset-multi-pick').click()
    await page.getByTestId('tileset-tile-1').click()
    await page.getByTestId('tileset-tile-0').click()
    await page.getByTestId('tileset-tile-2').click()

    await expect(page.getByTestId('tileset-multi-pick')).toHaveText('Multi (3)')
    await expect(page.getByTestId('tileset-tile-1')).toContainText('1')
    await expect(page.getByTestId('tileset-tile-0')).toContainText('2')
    await expect(page.getByTestId('tileset-tile-2')).toContainText('3')
    await expect(page.getByTestId('tile-place-order')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('tileset-tool-tile-brush')).toHaveClass(/active/)

    // 4. Drag Tile Brush across row 1 cells (0,1)->(3,1) and verify exact In-order cycle: BLUE, RED, GREEN, BLUE
    const GREEN = [48, 164, 108, 255] as const
    await dragPixels(page, { x: 4, y: 12 }, { x: 28, y: 12 })
    await expectPixel(page, 4, 12, BLUE)
    await expectPixel(page, 12, 12, RED)
    await expectPixel(page, 20, 12, GREEN)
    await expectPixel(page, 28, 12, BLUE)

    // 5. Switch to Random placement + Tile Bucket and fill isolated empty rows 2-3 from (4, 20)
    await page.getByTestId('tile-place-random').click()
    await expect(page.getByTestId('tile-place-random')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tileset-tool-tile-bucket').click()
    await clickPixel(page, 4, 20)

    const filledRowColors = new Set<string>()
    for (const cy of [20, 28]) {
      for (const cx of [4, 12, 20, 28]) {
        const px = await page.getByTestId('editor-canvas').evaluate(
          (el, args) => {
            const c = el as HTMLCanvasElement
            const ctx = c.getContext('2d')!
            const bx = Math.floor(((args.x + 0.5) * c.width) / 32)
            const by = Math.floor(((args.y + 0.5) * c.height) / 32)
            return Array.from(ctx.getImageData(bx, by, 1, 1).data).join(',')
          },
          { x: cx, y: cy },
        )
        filledRowColors.add(px)
      }
    }
    expect(filledRowColors.size).toBeGreaterThanOrEqual(2)
    expect(filledRowColors.has('255,255,255,255')).toBe(false)

    // 6. Switch back to Single placement + Tile Brush and stamp over (0,3) and (1,3) -> both become primary tile (BLUE)
    await page.getByTestId('tile-place-single').click()
    await page.getByTestId('tileset-tool-tile-brush').click()
    await clickPixel(page, 4, 28)
    await clickPixel(page, 12, 28)
    await expectPixel(page, 4, 28, BLUE)
    await expectPixel(page, 12, 28, BLUE)
  })

  test('TIL-ORG-001: tileset naming, Packed vs Anywhere gap layout, and Tiles per row persist across reload', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Add a tilemap layer and paint 3 distinct 8x8 tiles
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 12, 4)
    await page.getByTestId('active-color').fill('#30a46c')
    await clickPixel(page, 20, 4)

    // 2. Open Tileset Panel and rename the tileset
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await expect(page.getByTestId('tileset-name')).toBeVisible()
    await page.getByTestId('tileset-rename-btn').click()
    const nameInput = page.getByTestId('tileset-name-input')
    await nameInput.fill('Dungeon Floor')
    await nameInput.press('Enter')
    await expect(page.getByTestId('tileset-name')).toHaveText('Dungeon Floor')

    // 3. Configure Tiles per row = 2 and verify visual 2-column wrap (tile 0 & 1 share row 0, tile 2 wraps to row 1)
    const colsInput = page.getByTestId('tileset-tiles-per-row')
    await colsInput.fill('2')
    await colsInput.press('Enter')
    await expect(page.getByTestId('tileset-grid')).toHaveAttribute('data-columns', '2')
    const box0Packed = await page.getByTestId('tileset-tile-0').boundingBox()
    const box1Packed = await page.getByTestId('tileset-tile-1').boundingBox()
    const box2Packed = await page.getByTestId('tileset-tile-2').boundingBox()
    expect(box0Packed).not.toBeNull()
    expect(box1Packed).not.toBeNull()
    expect(box2Packed).not.toBeNull()
    expect(Math.abs(box0Packed!.y - box1Packed!.y)).toBeLessThan(2)
    expect(box2Packed!.y).toBeGreaterThan(box0Packed!.y + 10)

    // 4. Switch to Anywhere arrangement and insert an alignment gap after Tile #1
    await page.getByTestId('tileset-arrangement-anywhere').click()
    await expect(page.getByTestId('tileset-arrangement-anywhere')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tileset-tile-0').click()
    await page.getByTestId('tileset-add-gap').click()
    const gapSlot = page.getByTestId('tileset-gap-1')
    await expect(gapSlot).toBeVisible()

    // With gap at slot 1 and 2 cols, tile 1 moves down onto row 1 alongside tile 2
    const box0Gap = await page.getByTestId('tileset-tile-0').boundingBox()
    const box1Gap = await page.getByTestId('tileset-tile-1').boundingBox()
    const boxGap = await gapSlot.boundingBox()
    expect(Math.abs(box0Gap!.y - boxGap!.y)).toBeLessThan(2)
    expect(box1Gap!.y).toBeGreaterThan(box0Gap!.y + 10)

    // 5. Save to IndexedDB Gallery, reload, reopen saved artwork from Gallery, activate tilemap layer if needed, and verify state persisted
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('to Gallery')
    await page.reload()
    await page.getByTestId('editor-canvas').waitFor({ state: 'visible' })
    await page.getByTestId('back').click()
    await expect(page.getByTestId('gallery-overlay')).toBeVisible()
    await page.locator('.gallery-card .gallery-thumb-btn').first().click()
    await expect(page.getByTestId('gallery-overlay')).toHaveCount(0)

    const tilemapRow = page.locator('.layer-row', { hasText: 'Tilemap' }).first()
    await tilemapRow.waitFor({ state: 'visible' })
    if (!(await tilemapRow.evaluate((el) => el.classList.contains('active')))) {
      await tilemapRow.click()
    }

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()

    await expect(page.getByTestId('tileset-name')).toHaveText('Dungeon Floor')
    await expect(page.getByTestId('tileset-tiles-per-row')).toHaveValue('2')
    await expect(page.getByTestId('tileset-arrangement-anywhere')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('tileset-gap-1')).toBeVisible()

    // 6. Remove gap slot directly and switch back to Packed mode
    await page.getByTestId('tileset-gap-1').click()
    await expect(page.getByTestId('tileset-gap-1')).toHaveCount(0)
    await page.getByTestId('tileset-arrangement-packed').click()
    await expect(page.getByTestId('tileset-arrangement-packed')).toHaveAttribute('aria-pressed', 'true')
  })

  test('TIL-ORG-002: drag-and-drop tile reorder supports Move (single & multi-tile) and Swap modes including Anywhere gaps while preserving tilemap visuals', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Add a tilemap layer and paint 3 distinct tiles in row 0: RED (tile-0), BLUE (tile-1), GREEN (tile-2)
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    const RED = [229, 72, 77, 255] as const
    const BLUE = [62, 99, 221, 255] as const
    const GREEN = [48, 164, 108, 255] as const
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 12, 4)
    await page.getByTestId('active-color').fill('#30a46c')
    await clickPixel(page, 20, 4)

    // 2. Open Tileset Panel and verify initial order and Move default
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await expect(page.getByTestId('tileset-reorder-move')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('tileset-reorder-swap')).toHaveAttribute('aria-pressed', 'false')
    const redSrc = await page.getByTestId('tileset-tile-0').locator('img').getAttribute('src')
    const blueSrc = await page.getByTestId('tileset-tile-1').locator('img').getAttribute('src')
    const greenSrc = await page.getByTestId('tileset-tile-2').locator('img').getAttribute('src')
    expect(redSrc).toBeTruthy()
    expect(blueSrc).toBeTruthy()
    expect(greenSrc).toBeTruthy()
    expect(new Set([redSrc, blueSrc, greenSrc]).size).toBe(3)

    async function dragTilesetSlot(fromTestId: string, toTestId: string) {
      const fromEl = page.getByTestId(fromTestId)
      const toEl = page.getByTestId(toTestId)
      const srcBox = await fromEl.boundingBox()
      const dstBox = await toEl.boundingBox()
      expect(srcBox).not.toBeNull()
      expect(dstBox).not.toBeNull()
      await page.mouse.move(srcBox!.x + srcBox!.width / 2, srcBox!.y + srcBox!.height / 2)
      await page.mouse.down()
      await page.mouse.move(dstBox!.x + dstBox!.width / 2, dstBox!.y + dstBox!.height / 2, {
        steps: 10,
      })
      await expect(toEl).toHaveAttribute('data-drop-target', 'true')
      await page.mouse.up()
    }

    // 3. Move mode (single tile): drag slot 0 (RED) onto slot 2 (GREEN) -> [BLUE, GREEN, RED]
    await dragTilesetSlot('tileset-tile-0', 'tileset-tile-2')
    await expect(page.getByTestId('tileset-tile-0').locator('img')).toHaveAttribute('src', blueSrc!)
    await expect(page.getByTestId('tileset-tile-1').locator('img')).toHaveAttribute('src', greenSrc!)
    await expect(page.getByTestId('tileset-tile-2').locator('img')).toHaveAttribute('src', redSrc!)

    // Canvas visuals remain accurate after tileset reorder, and stamping #1 (BLUE) stamps BLUE
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 12, 4, BLUE)
    await expectPixel(page, 20, 4, GREEN)
    await page.getByTestId('tileset-tile-0').click()
    await clickPixel(page, 4, 12)
    await expectPixel(page, 4, 12, BLUE)

    // 4. Swap mode: switch to Swap and drag slot 0 (BLUE) onto slot 2 (RED) -> [RED, GREEN, BLUE]
    await page.getByTestId('tileset-reorder-swap').click()
    await expect(page.getByTestId('tileset-reorder-swap')).toHaveAttribute('aria-pressed', 'true')
    await dragTilesetSlot('tileset-tile-0', 'tileset-tile-2')
    await expect(page.getByTestId('tileset-tile-0').locator('img')).toHaveAttribute('src', redSrc!)
    await expect(page.getByTestId('tileset-tile-1').locator('img')).toHaveAttribute('src', greenSrc!)
    await expect(page.getByTestId('tileset-tile-2').locator('img')).toHaveAttribute('src', blueSrc!)

    // 5. Move mode with multi-selection: select tile 0 (RED) & tile 2 (BLUE), drag tile 0 onto tile 1 (GREEN) -> [GREEN, RED, BLUE]
    await page.getByTestId('tileset-reorder-move').click()
    await page.getByTestId('tileset-tile-0').click()
    await page.getByTestId('tileset-multi-pick').click()
    await page.getByTestId('tileset-tile-2').click()
    await expect(page.getByTestId('tileset-multi-pick')).toHaveText('Multi (2)')
    await dragTilesetSlot('tileset-tile-0', 'tileset-tile-1')
    await expect(page.getByTestId('tileset-tile-0').locator('img')).toHaveAttribute('src', greenSrc!)
    await expect(page.getByTestId('tileset-tile-1').locator('img')).toHaveAttribute('src', redSrc!)
    await expect(page.getByTestId('tileset-tile-2').locator('img')).toHaveAttribute('src', blueSrc!)

    // 6. Anywhere gap swap: add trailing gap at slot 3, switch to Swap, drag tile-0-pos (GREEN) onto gap-3 -> gap moves to slot 0
    await page.getByTestId('tileset-multi-pick').click()
    await page.getByTestId('tileset-tile-2').click()
    await page.getByTestId('tileset-arrangement-anywhere').click()
    await page.getByTestId('tileset-add-gap').click()
    await expect(page.getByTestId('tileset-gap-3')).toBeVisible()

    await page.getByTestId('tileset-reorder-swap').click()
    await dragTilesetSlot('tileset-tile-0', 'tileset-gap-3')
    await expect(page.getByTestId('tileset-gap-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-0').locator('img')).toHaveAttribute('src', redSrc!)
    await expect(page.getByTestId('tileset-tile-1').locator('img')).toHaveAttribute('src', blueSrc!)
    await expect(page.getByTestId('tileset-tile-2').locator('img')).toHaveAttribute('src', greenSrc!)
  })

  test('TIL-IMP-002: exports tileset as .pxts binary, padded/scaled PNG tilesheet, and individual PNGs ZIP archive', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Add tilemap layer and paint 2 distinct tiles
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 12, 4)

    // 2. Open Tileset Panel and open Export modal
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await page.getByTestId('tileset-export-btn').click()
    await expect(page.getByTestId('tileset-export-modal')).toBeVisible()

    // 3. Export native .pxts binary
    await page.getByTestId('tileset-export-format').selectOption('pxts')
    await expect(page.getByTestId('tileset-export-summary')).toContainText('.pxts')
    const pxtsDownloadPromise = page.waitForEvent('download')
    await page.getByTestId('tileset-export-confirm').click()
    const pxtsDownload = await pxtsDownloadPromise
    expect(pxtsDownload.suggestedFilename()).toMatch(/\.pxts$/)
    const pxtsPath = await pxtsDownload.path()
    expect(pxtsPath).toBeTruthy()
    const pxtsBytes = await readFile(pxtsPath!)
    expect(pxtsBytes.subarray(0, 4).toString('ascii')).toBe('PXTS')
    await expect(page.getByTestId('tileset-export-modal')).toHaveCount(0)

    // 4. Export PNG tilesheet with scale=2, borderPadding=2, innerPadding=4 -> (2*2 + 2*8 + 4)*2 = 48 wide x (2*2 + 8)*2 = 24 tall
    await page.getByTestId('tileset-export-btn').click()
    await expect(page.getByTestId('tileset-export-modal')).toBeVisible()
    await page.getByTestId('tileset-export-format').selectOption('png')
    await page.getByTestId('tileset-export-scale').fill('2')
    await page.getByTestId('tileset-export-border-padding').fill('2')
    await page.getByTestId('tileset-export-inner-padding').fill('4')
    await expect(page.getByTestId('tileset-export-summary')).toContainText('48 × 24 px')
    const sheetDownloadPromise = page.waitForEvent('download')
    await page.getByTestId('tileset-export-confirm').click()
    const sheetDownload = await sheetDownloadPromise
    expect(sheetDownload.suggestedFilename()).toMatch(/-tileset\.png$/)
    const sheetPath = await sheetDownload.path()
    expect(sheetPath).toBeTruthy()
    const sheetBytes = await readFile(sheetPath!)
    expect(Array.from(sheetBytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(sheetBytes.readUInt32BE(16)).toBe(48)
    expect(sheetBytes.readUInt32BE(20)).toBe(24)

    // 5. Export Individual PNGs (.zip) with scale=3 -> 24x24 px each
    await page.getByTestId('tileset-export-btn').click()
    await page.getByTestId('tileset-export-individual').check()
    await page.getByTestId('tileset-export-scale').fill('3')
    await expect(page.getByTestId('tileset-export-border-padding')).toHaveCount(0)
    await expect(page.getByTestId('tileset-export-summary')).toContainText('2 individual PNG(s) in ZIP · 24 × 24 px each (3×)')
    const zipDownloadPromise = page.waitForEvent('download')
    await page.getByTestId('tileset-export-confirm').click()
    const zipDownload = await zipDownloadPromise
    expect(zipDownload.suggestedFilename()).toMatch(/-tiles\.zip$/)
    const zipPath = await zipDownload.path()
    expect(zipPath).toBeTruthy()
    const zipBytes = await readFile(zipPath!)
    expect(zipBytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    expect(zipBytes.includes(Buffer.from('tile-001.png'))).toBe(true)
    expect(zipBytes.includes(Buffer.from('tile-002.png'))).toBe(true)
  })

  test('TIL-IMP-003: imports tileset from .pxts binary, sliced PNG tilesheet (offset/padding preview), ZIP archive, and individual PNGs', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Source tilemap layer: paint 2 distinct tiles and configure name + cols + Anywhere gap
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 12, 4)

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await page.getByTestId('tileset-rename-btn').click()
    await page.getByTestId('tileset-name-input').fill('Biome')
    await page.getByTestId('tileset-name-confirm').click()
    await page.getByTestId('tileset-tiles-per-row').fill('3')
    await page.getByTestId('tileset-arrangement-anywhere').click()
    await page.getByTestId('tileset-add-gap').click()
    await expect(page.getByTestId('tileset-gap-2')).toBeVisible()

    // Export .pxts, padded PNG tilesheet (border=2, inner=4), and individual PNGs ZIP
    await page.getByTestId('tileset-export-btn').click()
    await page.getByTestId('tileset-export-format').selectOption('pxts')
    const pxtsDlPromise = page.waitForEvent('download')
    await page.getByTestId('tileset-export-confirm').click()
    const pxtsBytes = await readFile((await (await pxtsDlPromise).path())!)

    await page.getByTestId('tileset-export-btn').click()
    await page.getByTestId('tileset-export-format').selectOption('png')
    await page.getByTestId('tileset-export-scale').fill('1')
    await page.getByTestId('tileset-export-border-padding').fill('2')
    await page.getByTestId('tileset-export-inner-padding').fill('4')
    const sheetDlPromise = page.waitForEvent('download')
    await page.getByTestId('tileset-export-confirm').click()
    const sheetBytes = await readFile((await (await sheetDlPromise).path())!)

    await page.getByTestId('tileset-export-btn').click()
    await page.getByTestId('tileset-export-individual').check()
    await page.getByTestId('tileset-export-scale').fill('1')
    const zipDlPromise = page.waitForEvent('download')
    await page.getByTestId('tileset-export-confirm').click()
    const zipBytes = await readFile((await (await zipDlPromise).path())!)

    // 2. Import padded PNG tilesheet onto a new clean tilemap layer with slice offset/padding
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await expect(page.getByTestId('tileset-tile-0')).toHaveCount(0)

    await page.getByTestId('tileset-import-input').setInputFiles({
      name: 'biome-sheet.png',
      mimeType: 'image/png',
      buffer: sheetBytes,
    })
    await expect(page.getByTestId('tileset-import-modal')).toBeVisible()
    await expect(page.getByTestId('tileset-import-preview')).toBeVisible()
    await page.getByTestId('tileset-import-offset-x').fill('2')
    await page.getByTestId('tileset-import-offset-y').fill('2')
    await page.getByTestId('tileset-import-pad-x').fill('4')
    await page.getByTestId('tileset-import-pad-y').fill('4')
    await expect(page.getByTestId('tileset-import-summary')).toContainText('2 non-empty tile(s)')
    await page.getByTestId('tileset-import-confirm').click()
    await expect(page.getByTestId('tileset-import-modal')).toHaveCount(0)
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toBeVisible()

    // Stamp imported tile onto clean canvas and confirm it paints the imported red tile center pixel
    await clickPixel(page, 20, 20)
    await expectPixel(page, 20, 20, RED)

    // 3. Import ZIP of individual PNGs onto another fresh tilemap layer
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await expect(page.getByTestId('tileset-tile-0')).toHaveCount(0)

    await page.getByTestId('tileset-import-input').setInputFiles({
      name: 'biome-tiles.zip',
      mimeType: 'application/zip',
      buffer: zipBytes,
    })
    await expect(page.getByTestId('tileset-import-modal')).toBeVisible()
    await expect(page.getByTestId('tileset-import-batch-thumbs')).toBeVisible()
    await expect(page.getByTestId('tileset-import-summary')).toContainText('2 tile image(s) · 8×8 px · 2 non-empty')
    await page.getByTestId('tileset-import-confirm').click()
    await expect(page.getByTestId('tileset-import-modal')).toHaveCount(0)
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toBeVisible()

    // 4. Direct .pxts import onto a fresh tilemap layer (no modal needed; preserves name, cols, Anywhere + gap)
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await expect(page.getByTestId('tileset-tile-0')).toHaveCount(0)

    await page.getByTestId('tileset-import-input').setInputFiles({
      name: 'Biome.pxts',
      mimeType: 'application/octet-stream',
      buffer: pxtsBytes,
    })
    await expect(page.getByTestId('tileset-import-modal')).toHaveCount(0)
    await expect(page.getByTestId('tileset-name')).toHaveText('Biome')
    await expect(page.getByTestId('tileset-tiles-per-row')).toHaveValue('3')
    await expect(page.getByTestId('tileset-arrangement-anywhere')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('tileset-gap-2')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toBeVisible()
  })

  test('TIL-IMP-001: merges compatible same-size tilesets non-destructively while blocking incompatible tile sizes', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Tilemap Layer A (8x8): paint 1 red tile at (4,4)
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)

    // Open Tileset Panel and verify 1 tile
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Tileset Panel' }).click()
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()

    // 2. Tilemap Layer B (8x8): paint 1 blue tile at (4,4)
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 4, 4)
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toHaveCount(0)

    // 3. Tilemap Layer C (16x16): change grid size to 16x16 and paint 1 green tile at (4,4)
    await page.getByTestId('add-layer-types').click()
    await page.getByTestId('add-layer-tilemap').click()
    await page.locator('.tileset-size-presets button', { hasText: '16' }).click()
    await page.getByTestId('active-color').fill('#2f9e44')
    await clickPixel(page, 4, 4)
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()

    // 4. Switch back to Tilemap Layer A (layer-row-2) and open Merge modal
    await page.getByTestId('layer-row-2').click()
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toHaveCount(0)

    await page.getByTestId('tileset-merge-btn').click()
    await expect(page.getByTestId('tileset-merge-modal')).toBeVisible()

    // Incompatible 16x16 option must be disabled; compatible 8x8 option must be enabled
    const incompatibleOption = page.locator('[data-testid^="tileset-merge-option-"][data-compatible="false"]')
    await expect(incompatibleOption).toHaveCount(1)
    await expect(incompatibleOption).toBeDisabled()
    await expect(incompatibleOption).toContainText('Incompatible · 16×16')

    const compatibleOption = page.locator('[data-testid^="tileset-merge-option-"][data-compatible="true"]')
    await expect(compatibleOption).toHaveCount(1)
    await expect(compatibleOption).toBeEnabled()
    await compatibleOption.click()

    await page.getByTestId('tileset-merge-confirm').click()
    await expect(page.getByTestId('tileset-merge-modal')).toHaveCount(0)

    // 5. Layer A now has both red (0) and merged blue (1) tiles, and stamping tile 1 draws blue onto Layer A
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toBeVisible()
    await page.getByTestId('tileset-tile-1').click()
    await clickPixel(page, 20, 20)
    await expectPixel(page, 20, 20, BLUE)

    // 6. Switch to source Tilemap Layer B (layer-row-1) and verify its tileset remained unchanged (only 1 tile)
    await page.getByTestId('layer-row-1').click()
    await expect(page.getByTestId('tileset-tile-0')).toBeVisible()
    await expect(page.getByTestId('tileset-tile-1')).toHaveCount(0)
  })

  test('CLR-ORG-002: switches Packed vs Anywhere palette color placement with static columns, x spacer gaps, drag reorder, and reload persistence', async ({
    page,
  }) => {
    await openEditor(page)

    // Paint distinct indexed pixels before re-organizing swatches to ensure canvas colors remain invariant
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 10, 4)
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 10, 4, BLUE)

    const paletteGrid = page.getByTestId('palette-grid')
    await expect(paletteGrid).toHaveAttribute('data-arrangement', 'packed')

    // 1. Open Palette '...' tools menu -> open Color Placement modal -> switch to Anywhere
    await page.getByLabel('Palette tools').click()
    await expect(page.getByTestId('palette-placement-packed')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('palette-placement-modal-btn').click()

    const modal = page.getByTestId('palette-placement-modal')
    await expect(modal).toBeVisible()
    await page.getByTestId('palette-modal-anywhere').click()
    await expect(page.getByTestId('palette-modal-anywhere')).toHaveAttribute('aria-pressed', 'true')

    // 2. Configure static Column count = 3
    const colsInput = page.getByTestId('palette-placement-cols-input')
    await colsInput.fill('3')
    await expect(page.getByTestId('palette-placement-board')).toHaveAttribute('data-columns', '3')

    // 3. Tap swatch slot 1 to flip/insert an empty 'x' spacer box at slot 1
    await page.getByTestId('palette-placement-slot-1').click()
    await expect(page.getByTestId('palette-placement-slot-1')).toHaveAttribute('data-empty', 'true')
    await expect(page.getByTestId('palette-placement-slot-1')).toHaveText('×')

    // 4. Drag swatch slot 3 onto the empty 'x' box at slot 1 (places that color in slot 1, leaves 'x' at slot 3)
    const slot3Box = await page.getByTestId('palette-placement-slot-3').boundingBox()
    const slot1Box = await page.getByTestId('palette-placement-slot-1').boundingBox()
    expect(slot3Box).not.toBeNull()
    expect(slot1Box).not.toBeNull()
    const draggedHex = await page.getByTestId('palette-placement-slot-3').getAttribute('data-color')
    expect(draggedHex).toBeTruthy()

    await page.mouse.move(slot3Box!.x + slot3Box!.width / 2, slot3Box!.y + slot3Box!.height / 2)
    await page.mouse.down()
    await page.mouse.move(slot1Box!.x + slot1Box!.width / 2, slot1Box!.y + slot1Box!.height / 2, {
      steps: 8,
    })
    await page.mouse.up()

    await expect(page.getByTestId('palette-placement-slot-1')).toHaveAttribute('data-color', draggedHex!)
    await expect(page.getByTestId('palette-placement-slot-3')).toHaveAttribute('data-empty', 'true')

    // 5. Apply placement and verify docked Palette panel updates to Anywhere 3-column grid with empty gap slot
    await page.getByTestId('palette-placement-apply').click()
    await expect(modal).toHaveCount(0)
    await expect(paletteGrid).toHaveAttribute('data-arrangement', 'anywhere')
    await expect(paletteGrid).toHaveAttribute('data-columns', '3')
    await expect(page.getByTestId('palette-gap-3')).toBeVisible()

    // Check actual 3-column layout geometry: slot 0 & slot 3 share row 0 vs row 1
    const dockedSlot0 = await page.getByTestId('palette-swatch-0').boundingBox()
    const dockedGap3 = await page.getByTestId('palette-gap-3').boundingBox()
    expect(dockedSlot0).not.toBeNull()
    expect(dockedGap3).not.toBeNull()
    expect(dockedGap3!.y).toBeGreaterThan(dockedSlot0!.y + 10)

    // Verify previously painted pixels remained exact red & blue after palette reorder
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 10, 4, BLUE)

    // 6. Save to IndexedDB Gallery, reload, reopen saved artwork, and verify Anywhere layout persisted
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('to Gallery')
    await page.reload()
    await page.getByTestId('editor-canvas').waitFor({ state: 'visible' })
    await page.getByTestId('back').click()
    await expect(page.getByTestId('gallery-overlay')).toBeVisible()
    await page.locator('.gallery-card .gallery-thumb-btn').first().click()
    await expect(page.getByTestId('gallery-overlay')).toHaveCount(0)

    await expect(paletteGrid).toHaveAttribute('data-arrangement', 'anywhere')
    await expect(paletteGrid).toHaveAttribute('data-columns', '3')
    await expect(page.getByTestId('palette-gap-3')).toBeVisible()

    // 7. Switch back to Packed mode from Palette '...' menu and verify gap disappears
    await page.getByLabel('Palette tools').click()
    await page.getByTestId('palette-placement-packed').click()
    await expect(paletteGrid).toHaveAttribute('data-arrangement', 'packed')
    await expect(page.getByTestId('palette-gap-3')).toHaveCount(0)
  })

  test('GAL-FIL-003: creates folders, moves artworks via drag-and-drop, persists across reload, renames, and safely deletes folders', async ({
    page,
  }) => {
    await openEditor(page)

    // Paint a pixel and save the current artwork so it appears in the Gallery
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)
    await expectPixel(page, 4, 4, RED)
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('to Gallery')

    // Open Gallery
    await page.getByTestId('back').click()
    await expect(page.getByTestId('gallery-overlay')).toBeVisible()
    await expect(page.locator('.gallery-card')).toHaveCount(1)

    // 1. Create a folder at Gallery Root
    await page.getByTestId('gallery-new-folder').click()
    await page.getByTestId('gallery-folder-name-input').fill('Characters')
    await page.getByTestId('gallery-folder-create-confirm').click()

    const folderCard = page.locator('.gallery-folder-card').first()
    await expect(folderCard).toBeVisible()
    await expect(folderCard).toContainText('Characters')
    await expect(folderCard).toContainText('0 items')
    const folderId = await folderCard.getAttribute('data-folder-id')
    expect(folderId).toBeTruthy()

    // 2. Drag the saved artwork card onto the Characters folder card
    const artThumb = page.locator('.gallery-card .gallery-thumb-btn').first()
    const artBox = await artThumb.boundingBox()
    const folderBox = await folderCard.boundingBox()
    expect(artBox).not.toBeNull()
    expect(folderBox).not.toBeNull()

    await page.mouse.move(artBox!.x + artBox!.width / 2, artBox!.y + artBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(folderBox!.x + folderBox!.width / 2, folderBox!.y + folderBox!.height / 2, {
      steps: 10,
    })
    await expect(page.getByTestId('gallery-drag-badge')).toBeVisible()
    await expect(folderCard).toHaveClass(/drop-target-active/)
    await page.mouse.up()

    // Artwork moved out of root into Characters folder
    await expect(page.locator('.gallery-card')).toHaveCount(0)
    await expect(folderCard).toContainText('1 item')

    // 3. Reload page on /dashboard and verify folder + artwork assignment persist in IndexedDB
    await page.reload()
    await expect(page.getByTestId('gallery-overlay')).toBeVisible()

    const reloadedFolder = page.getByTestId(`gallery-folder-${folderId!}`)
    await expect(reloadedFolder).toBeVisible()
    await expect(reloadedFolder).toContainText('Characters')
    await expect(reloadedFolder).toContainText('1 item')
    await expect(page.locator('.gallery-card')).toHaveCount(0)

    // 4. Open Characters folder, verify breadcrumb & contained artwork
    await page.getByTestId(`gallery-folder-open-${folderId!}`).click()
    await expect(page.getByTestId('gallery-breadcrumbs')).toContainText('Characters')
    await expect(page.getByTestId('gallery-folder-up')).toBeVisible()
    await expect(page.locator('.gallery-card')).toHaveCount(1)

    // 5. Drag artwork out of Characters onto the Gallery Root breadcrumb
    const innerThumbBox = await page.locator('.gallery-card .gallery-thumb-btn').first().boundingBox()
    const rootCrumb = page.getByTestId('gallery-breadcrumb-root')
    const rootCrumbBox = await rootCrumb.boundingBox()
    expect(innerThumbBox).not.toBeNull()
    expect(rootCrumbBox).not.toBeNull()

    await page.mouse.move(
      innerThumbBox!.x + innerThumbBox!.width / 2,
      innerThumbBox!.y + innerThumbBox!.height / 2,
    )
    await page.mouse.down()
    await page.mouse.move(
      rootCrumbBox!.x + rootCrumbBox!.width / 2,
      rootCrumbBox!.y + rootCrumbBox!.height / 2,
      { steps: 10 },
    )
    await expect(rootCrumb).toHaveClass(/drop-target-active/)
    await page.mouse.up()

    await expect(page.locator('.gallery-card')).toHaveCount(0)
    await rootCrumb.click()
    await expect(page.locator('.gallery-card')).toHaveCount(1)
    await expect(reloadedFolder).toContainText('0 items')

    // 6. Drag artwork back into Characters, rename folder, then delete folder and confirm artwork stays safe at root
    const rootArtBox = await page.locator('.gallery-card .gallery-thumb-btn').first().boundingBox()
    const targetFolderBox = await reloadedFolder.boundingBox()
    await page.mouse.move(rootArtBox!.x + rootArtBox!.width / 2, rootArtBox!.y + rootArtBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(
      targetFolderBox!.x + targetFolderBox!.width / 2,
      targetFolderBox!.y + targetFolderBox!.height / 2,
      { steps: 10 },
    )
    await page.mouse.up()
    await expect(reloadedFolder).toContainText('1 item')

    await page.getByTestId(`gallery-folder-rename-${folderId!}`).click()
    const renameInput = page.getByTestId(`gallery-folder-rename-input-${folderId!}`)
    await renameInput.fill('Hero Sprites')
    await renameInput.press('Enter')
    await expect(reloadedFolder).toContainText('Hero Sprites')

    await page.getByTestId(`gallery-folder-delete-${folderId!}`).click()
    await expect(page.getByTestId(`gallery-folder-${folderId!}`)).toHaveCount(0)
    await expect(page.locator('.gallery-card')).toHaveCount(1)
  })

  test('GAL-TLM-002: tracks time spent, strokes, undos, redos in Settings -> General -> Stats and persists in Gallery and .px export', async ({
    page,
  }) => {
    await openEditor(page)

    // 1. Perform 2 brush strokes on the canvas
    await page.getByTestId('active-color').fill('#e5484d')
    await dragPixels(page, { x: 2, y: 2 }, { x: 8, y: 2 })
    await dragPixels(page, { x: 2, y: 6 }, { x: 8, y: 6 })
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 2, 6, RED)

    // 2. Open More Tools -> Project Properties and verify stroke count + live time spent increment
    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-project-props').click()

    const statsPanel = page.getByTestId('artwork-stats-panel')
    await expect(statsPanel).toBeVisible()
    await expect(page.getByTestId('stats-stroke-count')).toHaveText('2')
    await expect(page.getByTestId('stats-undo-count')).toHaveText('0')
    await expect(page.getByTestId('stats-redo-count')).toHaveText('0')

    // Wait briefly so at least 1 second of active editor time is recorded
    await expect
      .poll(
        async () => {
          const title = await page.getByTestId('stats-time-spent').getAttribute('title')
          const seconds = Number((title ?? '0').split(' ')[0])
          return Number.isFinite(seconds) ? seconds : 0
        },
        { timeout: 5000 },
      )
      .toBeGreaterThanOrEqual(1)

    await page.getByRole('button', { name: 'Close project properties' }).click()
    await expect(statsPanel).toHaveCount(0)

    // 3. Undo once and Redo once — strokeCount must remain cumulative (2) while undo/redo increment
    await page.getByTestId('undo').click()
    await expectPixel(page, 2, 6, PAPER)
    await page.getByTestId('redo').click()
    await expectPixel(page, 2, 6, RED)

    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-project-props').click()
    await expect(page.getByTestId('stats-stroke-count')).toHaveText('2')
    await expect(page.getByTestId('stats-undo-count')).toHaveText('1')
    await expect(page.getByTestId('stats-redo-count')).toHaveText('1')
    await page.getByRole('button', { name: 'Close project properties' }).click()

    // 4. Export native .px binary and verify stats roundtrip upon re-import into a fresh canvas
    await page.getByTestId('export-studio').click()
    const exportModal = page.getByTestId('export-modal')
    await expect(exportModal).toBeVisible()
    await exportModal.getByRole('tab', { name: 'Project .pxlb' }).click()
    const [pxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-px-btn').click(),
    ])
    const pxPath = await pxDownload.path()
    expect(pxPath).toBeTruthy()
    const pxBytes = await readFile(pxPath!)

    // Save to Gallery, wait for auto-save debounce (900ms), reload, and re-open from Gallery
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('to Gallery')
    await page.waitForTimeout(1000)
    await page.reload()
    await page.getByTestId('editor-canvas').waitFor({ state: 'visible' })
    await page.getByTestId('back').click()
    await expect(page.getByTestId('gallery-overlay')).toBeVisible()
    await page.locator('.gallery-card .gallery-thumb-btn').first().click()
    await expect(page.getByTestId('gallery-overlay')).toHaveCount(0)

    // Verify Gallery persistence preserved stats
    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-project-props').click()
    await expect(page.getByTestId('stats-stroke-count')).toHaveText('2')
    await expect(page.getByTestId('stats-undo-count')).toHaveText('1')
    await expect(page.getByTestId('stats-redo-count')).toHaveText('1')
    const persistedSeconds = Number(
      ((await page.getByTestId('stats-time-spent').getAttribute('title')) ?? '0').split(' ')[0],
    )
    expect(persistedSeconds).toBeGreaterThanOrEqual(1)
    await page.getByRole('button', { name: 'Close project properties' }).click()

    // 5. Create a fresh blank document (confirming stats reset to 0), then re-import the downloaded .px binary via Export Studio
    await page.getByTestId('new-document').click()
    await page.getByTestId('new-create').click()
    await expectPixel(page, 2, 2, PAPER)

    await page.getByTestId('export-studio').click()
    await page.getByTestId('export-modal').getByRole('tab', { name: 'Project .pxlb' }).click()
    await page.getByTestId('import-project-input').setInputFiles({
      name: 'roundtrip-stats.px',
      mimeType: 'application/octet-stream',
      buffer: pxBytes,
    })
    await expect(page.getByTestId('export-modal')).toHaveCount(0)
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 2, 6, RED)

    await page.getByTestId('additional-tools').click()
    await page.getByTestId('more-tools-project-props').click()
    await expect(page.getByTestId('stats-stroke-count')).toHaveText('2')
    await expect(page.getByTestId('stats-undo-count')).toHaveText('1')
    await expect(page.getByTestId('stats-redo-count')).toHaveText('1')
    const pxSeconds = Number(
      ((await page.getByTestId('stats-time-spent').getAttribute('title')) ?? '0').split(' ')[0],
    )
    expect(pxSeconds).toBeGreaterThanOrEqual(1)
  })

  test('INP-ACC-002: handy joystick slots accept up to six actions, update the wheel, and persist', async ({
    page,
  }) => {
    await openEditor(page)

    await page.getByTestId('additional-tools').click()
    await page.getByText('Handy Joystick').click()
    const joystick = page.getByTestId('handy-joystick')
    await expect(joystick).toBeVisible()
    await expect(page.getByTestId('joystick-action-0')).toHaveAttribute('aria-label', 'Undo')
    await expect(page.getByTestId('joystick-action-1')).toHaveAttribute('aria-label', 'Redo')
    await expect(page.getByTestId('joystick-action-5')).toHaveAttribute('aria-label', 'Fit View')
    await expect(page.locator('[data-testid^="joystick-action-"]')).toHaveCount(6)

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-input').click()
    await expect(page.getByTestId('joystick-slot-config')).toBeVisible()
    await expect(page.getByTestId('joystick-slot-0')).toHaveValue('undo')
    await page.getByTestId('joystick-slot-0').selectOption('brush')
    await page.getByTestId('joystick-slot-5').selectOption('')
    await page.getByRole('button', { name: 'Close settings' }).click()

    await expect(page.getByTestId('joystick-action-0')).toHaveAttribute('aria-label', 'Brush')
    await expect(page.getByTestId('joystick-action-4')).toHaveAttribute('aria-label', 'Flip H')
    await expect(page.locator('[data-testid^="joystick-action-"]')).toHaveCount(5)
    await page.getByTestId('joystick-action-0').click()
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')

    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await page.getByTestId('additional-tools').click()
    await page.getByText('Handy Joystick').click()
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-input').click()
    await expect(page.getByTestId('joystick-slot-0')).toHaveValue('brush')
    await expect(page.getByTestId('joystick-slot-5')).toHaveValue('')
    await page.getByTestId('joystick-slots-reset').click()
    await expect(page.getByTestId('joystick-slot-0')).toHaveValue('undo')
    await expect(page.getByTestId('joystick-slot-5')).toHaveValue('fit-view')
    await page.getByRole('button', { name: 'Close settings' }).click()

    await expect(joystick).toBeVisible()
    await expect(page.getByTestId('joystick-action-0')).toHaveAttribute('aria-label', 'Undo')
    await expect(page.getByTestId('joystick-action-5')).toHaveAttribute('aria-label', 'Fit View')
    await expect(page.locator('[data-testid^="joystick-action-"]')).toHaveCount(6)
  })

  test('INP-ACC-003: reset-after reverts a held joystick action, and a header drag repositions it', async ({
    page,
  }) => {
    await openEditor(page)
    await page.getByTestId('additional-tools').click()
    await page.getByText('Handy Joystick').click()
    await page.getByTestId('additional-tools').click()
    const joystick = page.getByTestId('handy-joystick')
    await expect(joystick).toBeVisible()
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-input').click()
    await page.getByTestId('joystick-slot-0').selectOption('eraser')
    await page.getByTestId('joystick-reset-after-0').check()
    await expect(page.getByTestId('joystick-reset-after-0')).toBeChecked()
    await page.getByRole('button', { name: 'Close settings' }).click()

    const action = page.getByTestId('joystick-action-0')
    await expect(action).toHaveAttribute('aria-label', 'Eraser')
    await expect(action).toHaveAttribute('data-reset-after', 'true')
    const actionBox = await action.boundingBox()
    if (actionBox === null) throw new Error('Joystick action has no box')
    const ax = actionBox.x + actionBox.width / 2
    const ay = actionBox.y + actionBox.height / 2
    await page.mouse.move(ax, ay)
    await page.mouse.down()
    await expect(page.getByTestId('tool-eraser')).toHaveAttribute('aria-pressed', 'true')
    await page.mouse.up()
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-input').click()
    await page.getByTestId('joystick-reset-after-0').uncheck()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await page.mouse.move(ax, ay)
    await page.mouse.down()
    await page.mouse.up()
    await expect(page.getByTestId('tool-eraser')).toHaveAttribute('aria-pressed', 'true')

    const handle = page.getByTestId('joystick-drag-handle')
    const handleBox = await handle.boundingBox()
    if (handleBox === null) throw new Error('Joystick handle has no box')
    const hx = handleBox.x + 18
    const hy = handleBox.y + handleBox.height / 2
    const beforeLeft = await joystick.evaluate((el) => (el as HTMLElement).style.left)
    await page.mouse.move(hx, hy)
    await page.mouse.down()
    await page.mouse.move(hx + 50, hy + 40, { steps: 4 })
    await page.mouse.up()
    await expect.poll(async () => joystick.evaluate((el) => (el as HTMLElement).style.left)).not.toBe(beforeLeft)
    const movedLeft = await joystick.evaluate((el) => (el as HTMLElement).style.left)

    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await page.getByTestId('additional-tools').click()
    await page.getByText('Handy Joystick').click()
    await expect(page.getByTestId('handy-joystick')).toBeVisible()
    await expect.poll(async () =>
      page.getByTestId('handy-joystick').evaluate((el) => (el as HTMLElement).style.left),
    ).toBe(movedLeft)
  })

  test('GAL-STR-003: auto-backup keeps a capped version list and restores it from artwork info', async ({
    page,
  }) => {
    await page.clock.install()
    await openEditor(page)

    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-storage').click()
    await page.getByTestId('settings-auto-backup').check()
    await page.getByTestId('settings-backup-interval').selectOption('1')
    await page.getByTestId('settings-backup-count').selectOption('2')
    await page.getByTestId('settings-backup-destination').selectOption('icloud')
    await expect(page.getByTestId('settings-backup-icloud-note')).toBeVisible()
    await page.getByTestId('settings-backup-destination').selectOption('device')
    await page.getByRole('button', { name: 'Close settings' }).click()

    const paint = async (hex: string, x: number, y: number) => {
      await page.getByTestId('active-color').fill(hex)
      await page.keyboard.press('Escape')
      await clickPixel(page, x, y)
    }

    await paint('#e5484d', 2, 2)
    await page.clock.fastForward(61_000)
    await page.getByTestId('back').click()
    await page.locator('[data-testid^="gallery-info-"]').click()
    await expect(page.getByTestId('gallery-backup-dialog')).toBeVisible()
    await expect(page.locator('[data-testid^="gallery-backup-restore-"]')).toHaveCount(1)
    await page.getByLabel('Close artwork info').click()
    await page.getByRole('button', { name: 'Canvas' }).click()
    await expect(page.getByTestId('gallery-overlay')).toHaveCount(0)

    await paint('#3e63dd', 4, 4)
    await page.clock.fastForward(61_000)
    await paint('#2ea050', 6, 6)
    await page.clock.fastForward(61_000)

    await page.getByTestId('back').click()
    await page.locator('[data-testid^="gallery-info-"]').click()
    const restores = page.locator('[data-testid^="gallery-backup-restore-"]')
    await expect(restores).toHaveCount(2)
    await restores.nth(1).click()
    await expect(page.getByTestId('gallery-overlay')).toHaveCount(0)
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 4, 4, BLUE)
    await expectPixel(page, 6, 6, PAPER)
  })

  test('FIO-FMT-003: canvas size stays inside the device RAM tier', async ({ page }) => {
    await openEditor(page)
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')

    await page.getByTestId('new-document').click()
    const limit = page.getByTestId('canvas-size-limit')
    await expect(limit).toBeVisible()
    const limitText = (await limit.textContent()) ?? ''
    const maxEdge = Number(/(\d+)/.exec(limitText)?.[1])
    expect(maxEdge).toBeGreaterThanOrEqual(800)
    expect(maxEdge).toBeLessThanOrEqual(3000)

    await page.getByTestId('new-width').fill(String(maxEdge + 1))
    await page.getByTestId('new-height').fill(String(maxEdge + 1))
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText(String(maxEdge))
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')
    await expect(page.getByTestId('new-create')).toBeVisible()

    await page.getByTestId('new-width').fill('600')
    await page.getByTestId('new-height').fill('600')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 600 × 600')

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Resize Canvas', exact: true }).click()
    await expect(page.getByTestId('canvas-resize-dialog')).toBeVisible()
    await page.getByTestId('resize-width').fill(String(maxEdge + 40))
    await expect(page.getByTestId('resize-limit-error')).toBeVisible()
    await page.getByTestId('resize-apply').click()
    await expect(page.getByTestId('canvas-resize-dialog')).toBeVisible()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 600 × 600')

    await page.getByTestId('resize-width').fill('64')
    await page.getByTestId('resize-height').fill('64')
    await page.getByTestId('resize-apply').click()
    await expect(page.getByTestId('canvas-resize-dialog')).toHaveCount(0)
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 64 × 64')
  })

  test('FIO-FMT-004: add layer and add frame grey out at the cel memory budget', async ({ page }) => {
    await openEditor(page)
    const addLayer = page.getByTestId('add-layer')
    const addFrame = page.getByTestId('add-frame')
    await expect(addLayer).toBeEnabled()
    await expect(addFrame).toBeEnabled()
    await addLayer.click()
    await expect(page.getByTestId('layer-count')).toHaveText('3')

    await page.addInitScript(() => {
      const tinyRam = { configurable: true, get: () => 0.0001 }
      try {
        Object.defineProperty(Navigator.prototype, 'deviceMemory', tinyRam)
      } catch {
        Object.defineProperty(navigator, 'deviceMemory', tinyRam)
      }
    })
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.getByTestId('add-layer')).toBeDisabled()
    await expect(page.getByTestId('add-frame')).toBeDisabled()
    const layerCount = (await page.getByTestId('layer-count').textContent()) ?? ''
    await page.keyboard.press('Shift+N')
    await expect(page.getByTestId('layer-count')).toHaveText(layerCount)
    await expect(page.getByTestId('status-message')).toContainText('Cel memory limit reached')
  })

  test('FIO-FMT-005: .pxtl snapshot exports and reads back as a timelapse stream', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 3, 3)

    await page.getByTestId('export-studio').click()
    const exportModal = page.getByTestId('export-modal')
    await exportModal.getByRole('tab', { name: 'Project .pxlb' }).click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-pxtl-btn').click(),
    ])
    expect(download.suggestedFilename()).toBe('untitled.pxtl')
    const filePath = await download.path()
    expect(filePath).not.toBeNull()
    if (filePath === null) return
    const bytes = await readFile(filePath)
    expect(bytes.readUInt32LE(0)).toBe(0xffffffff)
    expect(bytes.readUInt32LE(4)).toBe(32)
    expect(bytes.readUInt32LE(8)).toBe(32)

    await page.getByTestId('export-studio').click()
    await page.getByTestId('import-pxtl').setInputFiles(filePath)
    await expect(page.getByTestId('status-message')).toContainText('Timelapse file: 1 frame, 32×32')
    await expectPixel(page, 3, 3, RED)
  })

  test('community bridge offers PXLB sign-in without changing the canvas', async ({ page }) => {
    await openEditor(page)
    await expect(page.getByTestId('community-home')).toHaveAttribute(
      'href',
      /https?:\/\/(?:127\.0\.0\.1:3001|pxlb\.fun)/,
    )
    await expect(page.getByTestId('community-login')).toBeVisible()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')
  })

  test('DUAL-2D3D-001: preserves 2D drawing workflow, syncs live greedy-meshed 3D geometry in split/3D view, and exports binary .glb independently', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await openEditor(page)
    await expect(page.getByTestId('toggle-3d-view')).toBeVisible()
    await expect(page.getByTestId('view-mode-2d')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('three-preview-pane')).toHaveCount(0)

    // Switch to 2D+3D split view: 2D canvas stays visible & drawable alongside 3D preview
    await page.getByTestId('view-mode-split').click()
    await expect(page.getByTestId('view-mode-split')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()

    const readTriCount = async (): Promise<number> => {
      const text = (await page.getByTestId('three-preview-stats').textContent()) ?? ''
      const match = /([\d,]+)\s+tris/i.exec(text)
      if (!match) throw new Error(`Expected triangle count in 3D stats, got: "${text}"`)
      return Number(match[1]!.replace(/,/g, ''))
    }

    // Default 32x32 opaque paper base with bevel on generates >12 tris; disabling bevel greedy-meshes to 12 tris
    await expect.poll(readTriCount).toBeGreaterThan(12)
    await page.getByTestId('three-bevel-toggle').uncheck()
    await expect.poll(readTriCount).toBe(12)
    await page.getByTestId('three-bevel-toggle').check()

    // Draw on the 2D canvas while Split View is active -> 3D mesh updates live
    const beforePaintTris = await readTriCount()
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 6, 6)
    await expectPixel(page, 6, 6, RED)
    await expect.poll(readTriCount).toBeGreaterThan(beforePaintTris)

    // Exclude base paper: with bevel enabled even a 1px pixel gets clamped multi-level bevel (>12 tris);
    // with bevel unchecked, transparent-backed pixels greedy-mesh to exact 12 and 24 tris.
    await page.getByTestId('three-exclude-base-toggle').check()
    await expect.poll(readTriCount).toBeGreaterThan(12)
    await page.getByTestId('three-bevel-toggle').uncheck()
    await expect.poll(readTriCount).toBe(12)

    // Paint a contiguous 4-pixel blue line -> extruded greedy-meshes it into 1 prism (+12 = 24 tris)
    await page.getByTestId('active-color').fill('#3e63dd')
    await dragPixels(page, { x: 20, y: 20 }, { x: 23, y: 20 })
    await expectPixel(page, 20, 20, BLUE)
    await expect.poll(readTriCount).toBe(24)

    // Re-enable multi-level bevel and switch 3D generation modes/finishes cleanly
    await page.getByTestId('three-bevel-toggle').check()
    await expect.poll(readTriCount).toBeGreaterThan(24)
    await page.getByTestId('three-mode-voxels').click()
    await expect.poll(readTriCount).toBeGreaterThan(24)
    await page.getByTestId('three-mode-layered').click()
    await expect.poll(readTriCount).toBeGreaterThanOrEqual(24)
    await page.getByTestId('three-mode-extruded').click()
    await page.getByTestId('three-finish-gloss').click()
    await expect(page.getByTestId('three-finish-gloss')).toHaveClass(/active/)

    // Switch to full 3D view: 2D canvas stays mounted in DOM (never replaced by a 3D plane)
    await page.getByTestId('view-mode-3d').click()
    await expect(page.getByTestId('view-mode-3d')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await expect(page.getByTestId('editor-canvas')).toHaveCount(1)

    // Independent 3D export (.glb binary glTF 2.0) via Export modal 3D tab
    await page.getByTestId('export-studio').click()
    await page.getByTestId('export-tab-3d').click()
    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-glb-download').click(),
    ])
    expect(glbDownload.suggestedFilename()).toBe('untitled-3d.glb')
    const glbPath = await glbDownload.path()
    expect(glbPath).not.toBeNull()
    if (glbPath !== null) {
      const glbBytes = await readFile(glbPath)
      expect(glbBytes.subarray(0, 4).toString('ascii')).toBe('glTF')
      expect(glbBytes.readUInt32LE(4)).toBe(2)
    }

    // Return to 2D view: 3D preview unmounts cleanly and 2D drawing continues intact
    await page.getByTestId('view-mode-2d').click()
    await expect(page.getByTestId('three-preview-pane')).toHaveCount(0)
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expectPixel(page, 6, 6, RED)
    await expectPixel(page, 20, 20, BLUE)
    expect(pageErrors).toEqual([])
  })

  test('DUAL-2D3D-002: renders clear 3D dimensionality across 6 artwork archetypes, supports angle presets/grid, and exports multi-layer .glb', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const captureShots = process.env.CAPTURE_3D_SHOTS === '1'
    const shotDir = 'test-results/3d-verify'
    if (captureShots) {
      await mkdir(shotDir, { recursive: true })
    }

    const snap3D = async (name: string) => {
      if (!captureShots) return
      await page.waitForTimeout(180)
      await page.getByTestId('three-preview-pane').screenshot({ path: `${shotDir}/${name}.png` })
    }

    await openEditor(page)
    await page.getByTestId('view-mode-3d').click()
    await page.getByTestId('three-exclude-base-toggle').check()
    await page.getByTestId('view-mode-2d').click()

    // 1. Flat icon: outlined & shaded shield emblem (x: 10..21, y: 8..21)
    await page.getByTestId('active-color').fill('#1e2238')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 10, y: 8 }, { x: 21, y: 21 })
    await page.getByTestId('active-color').fill('#e5484d')
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 14)
    await page.getByTestId('active-color').fill('#ffd166')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 12, y: 10 }, { x: 14, y: 13 })

    await page.getByTestId('view-mode-3d').click()
    await expect(page.getByTestId('three-angle-hero')).toHaveClass(/active/)
    await expect(page.getByTestId('three-grid-toggle')).toHaveClass(/active/)
    await snap3D('01-flat-icon-hero')

    await page.getByTestId('three-angle-side').click()
    await expect(page.getByTestId('three-angle-side')).toHaveClass(/active/)
    await snap3D('01b-flat-icon-side')
    await page.getByTestId('three-angle-hero').click()

    // 2. Character sprite on fresh layer (head, visor, armor, boots)
    await page.getByTestId('view-mode-2d').click()
    await page.getByTestId('add-layer').click()
    await page.getByTestId('layer-visibility-1').click() // hide flat icon layer
    await page.getByTestId('active-color').fill('#3e63dd')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 11, y: 6 }, { x: 20, y: 13 }) // helmet
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 9)
    await page.getByTestId('active-color').fill('#4cc9f0')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 13, y: 9 }, { x: 18, y: 10 }) // visor
    await page.getByTestId('active-color').fill('#2b3a67')
    await dragPixels(page, { x: 10, y: 14 }, { x: 21, y: 22 }) // torso
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 18)
    await page.getByTestId('active-color').fill('#f4a261')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 11, y: 23 }, { x: 13, y: 26 }) // left boot
    await dragPixels(page, { x: 18, y: 23 }, { x: 20, y: 26 }) // right boot

    await page.getByTestId('view-mode-3d').click()
    await snap3D('02-character-sprite-hero')

    // 3. Irregular silhouette (stepped bottle / trophy silhouette)
    await page.getByTestId('view-mode-2d').click()
    await page.getByTestId('add-layer').click()
    await page.getByTestId('layer-visibility-1').click() // hide character layer
    await page.getByTestId('active-color').fill('#2ec4b6')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 14, y: 6 }, { x: 17, y: 12 }) // neck
    await dragPixels(page, { x: 9, y: 13 }, { x: 22, y: 22 }) // wide bulb
    await dragPixels(page, { x: 12, y: 23 }, { x: 19, y: 25 }) // pedestal
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 16)
    await page.getByTestId('active-color').fill('#ff9f1c')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 11, y: 16 }, { x: 20, y: 20 }) // elixir fill
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 18)

    await page.getByTestId('view-mode-3d').click()
    await snap3D('03-irregular-silhouette-hero')

    // 4. Multi-color object (multi-hue crystal prism)
    await page.getByTestId('view-mode-2d').click()
    await page.getByTestId('add-layer').click()
    await page.getByTestId('layer-visibility-1').click() // hide bottle
    await page.getByTestId('active-color').fill('#ff006e')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 9, y: 8 }, { x: 22, y: 21 })
    await page.getByTestId('active-color').fill('#8338ec')
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 14)
    await page.getByTestId('active-color').fill('#3a86ff')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 11, y: 10 }, { x: 20, y: 13 })
    await page.getByTestId('active-color').fill('#ffbe0b')
    await dragPixels(page, { x: 13, y: 14 }, { x: 18, y: 17 })
    await page.getByTestId('active-color').fill('#06d6a0')
    await dragPixels(page, { x: 11, y: 18 }, { x: 20, y: 19 })

    await page.getByTestId('view-mode-split').click()
    await snap3D('04-multicolor-object-split')
    await page.getByTestId('view-mode-3d').click()
    await snap3D('04b-multicolor-object-hero')

    // 5. Multi-layer composition (restore Timeline panel in 3D profile to toggle artwork layers)
    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('panel-vis-timeline').click()
    await page.getByTestId('workspace-panel-manager-close').click()
    await page.getByTestId('layer-visibility-1').click() // flask back on
    await page.getByTestId('layer-visibility-2').click() // character back on
    await page.getByTestId('three-mode-layered').click()
    await expect(page.getByTestId('three-mode-layered')).toHaveClass(/active/)
    await expect(page.getByTestId('three-layer-spacing-slider')).toBeVisible()
    await snap3D('05-multilayer-layered-hero')

    // 6. Voxel-generated object (distinct spaced voxel cubes)
    await page.getByTestId('three-mode-voxels').click()
    await expect(page.getByTestId('three-mode-voxels')).toHaveClass(/active/)
    await snap3D('06-voxel-object-hero')

    // Verify grid toggle, ortho camera toggle, and reset view cleanly
    await page.getByTestId('three-camera-toggle').click()
    await expect(page.getByTestId('three-camera-toggle')).toHaveText(/Ortho/i)
    await page.getByTestId('three-camera-toggle').click()
    await page.getByTestId('three-grid-toggle').click()
    await expect(page.getByTestId('three-grid-toggle')).not.toHaveClass(/active/)
    await page.getByTestId('three-grid-toggle').click()
    await page.getByTestId('three-reset-view').click()

    // Export .glb from Layered mode and validate glTF JSON meshes, COLOR_0, and real Z thickness
    await page.getByTestId('three-mode-layered').click()
    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('three-export-glb').click(),
    ])
    const glbPath = await glbDownload.path()
    expect(glbPath).not.toBeNull()
    if (glbPath !== null) {
      const glbBytes = await readFile(glbPath)
      expect(glbBytes.subarray(0, 4).toString('ascii')).toBe('glTF')
      const jsonLen = glbBytes.readUInt32LE(12)
      const gltf = JSON.parse(glbBytes.subarray(20, 20 + jsonLen).toString('utf8')) as {
        meshes?: Array<unknown>
        accessors?: Array<{ type?: string; min?: number[]; max?: number[] }>
      }
      expect((gltf.meshes ?? []).length).toBeGreaterThanOrEqual(3)
      const posAccessors = (gltf.accessors ?? []).filter(
        (a) => a.type === 'VEC3' && Array.isArray(a.min) && Array.isArray(a.max),
      )
      const zMin = Math.min(...posAccessors.map((a) => a.min![2]!))
      const zMax = Math.max(...posAccessors.map((a) => a.max![2]!))
      expect(zMax - zMin).toBeGreaterThan(0.8)
    }

    expect(pageErrors).toEqual([])
  })

  test('BEVEL-ML-001: supports multi-level bevel levels, profiles, pixel/smooth modes, custom curve editor, voxels bevel, and GLB export', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const captureShots = process.env.CAPTURE_BEVEL_SHOTS === '1'
    const shotDir = 'test-results/bevel-verify'
    if (captureShots) {
      await mkdir(shotDir, { recursive: true })
    }

    const snap3D = async (name: string) => {
      if (!captureShots) return
      await page.waitForTimeout(220)
      await page.getByTestId('three-preview-pane').screenshot({ path: `${shotDir}/${name}.png` })
    }

    const readTriCount = async (): Promise<number> => {
      const text = (await page.getByTestId('three-preview-stats').textContent()) ?? ''
      const match = /([\d,]+)\s+tris/i.exec(text)
      if (!match) throw new Error(`Expected triangle count in 3D stats, got: "${text}"`)
      return Number(match[1]!.replace(/,/g, ''))
    }

    await openEditor(page)

    // Paint a richly detailed shield crest (x: 8..23, y: 6..24) + 2x2 gem + 1px sparkles
    await page.getByTestId('active-color').fill('#1e293b')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 8, y: 6 }, { x: 23, y: 23 })
    await page.getByTestId('active-color').fill('#e5484d')
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 14)
    await page.getByTestId('active-color').fill('#ffd166')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 11, y: 9 }, { x: 20, y: 20 })
    await page.getByTestId('active-color').fill('#38bdf8')
    await dragPixels(page, { x: 14, y: 12 }, { x: 17, y: 15 })
    await page.getByTestId('tool-brush').click()
    await clickPixel(page, 5, 8) // isolated 1x1 pixel
    await clickPixel(page, 26, 8) // 2x2 gem
    await clickPixel(page, 27, 8)
    await clickPixel(page, 26, 9)
    await clickPixel(page, 27, 9)

    await page.getByTestId('view-mode-3d').click()
    await page.getByTestId('three-exclude-base-toggle').check()
    await expect(page.getByTestId('three-side-panel')).toHaveCount(0)
    await expect(page.getByTestId('three-advanced-panel')).toHaveCount(0)
    await expect(page.getByTestId('three-bevel-controls')).toHaveCount(0)

    await page.getByTestId('three-advanced-toggle').click()
    await expect(page.getByTestId('three-side-panel')).toBeVisible()
    await expect(page.getByTestId('three-advanced-panel')).toBeVisible()
    await expect(page.getByTestId('three-bevel-controls')).toBeVisible()

    // 1. Multi-level progression: Single < Double < Triple
    await page.getByTestId('three-bevel-mode-pixel').click()
    await page.getByTestId('three-bevel-profile-chamfer').click()
    await page.getByTestId('three-bevel-level-single').click()
    await expect.poll(readTriCount).toBeGreaterThan(200)
    const singleTris = await readTriCount()
    await snap3D('01-pixel-single-chamfer')

    await page.getByTestId('three-bevel-level-double').click()
    await expect.poll(readTriCount).toBeGreaterThan(singleTris)
    const doubleTris = await readTriCount()

    await page.getByTestId('three-bevel-level-triple').click()
    await expect.poll(readTriCount).toBeGreaterThan(doubleTris)
    const tripleTris = await readTriCount()
    await snap3D('02-pixel-triple-chamfer')

    // 2. Smooth Bevel & Bevel Profiles (Rounded, Concave, Convex, Custom Curve)
    await page.getByTestId('three-bevel-mode-smooth').click()
    await page.getByTestId('three-bevel-quality-high').click()
    await page.getByTestId('three-bevel-profile-rounded').click()
    await expect.poll(readTriCount).toBeGreaterThan(tripleTris)
    const roundedCanvasPng = await page.getByTestId('three-webgl-stage').screenshot()
    await snap3D('03-smooth-triple-rounded')

    await page.getByTestId('three-bevel-profile-concave').click()
    let concaveCanvasPng = roundedCanvasPng
    await expect
      .poll(async () => {
        concaveCanvasPng = await page.getByTestId('three-webgl-stage').screenshot()
        return Buffer.compare(roundedCanvasPng, concaveCanvasPng)
      })
      .not.toBe(0)
    await snap3D('04-smooth-triple-concave')

    await page.getByTestId('three-bevel-profile-convex').click()
    let convexCanvasPng = concaveCanvasPng
    await expect
      .poll(async () => {
        convexCanvasPng = await page.getByTestId('three-webgl-stage').screenshot()
        return Buffer.compare(concaveCanvasPng, convexCanvasPng)
      })
      .not.toBe(0)
    await snap3D('05-smooth-triple-convex')

    // 3. Customize drawer + Custom level + Interactive Curve editor
    await page.getByTestId('three-bevel-advanced-toggle').click()
    await expect(page.getByTestId('three-bevel-advanced-panel')).toBeVisible()
    await page.getByTestId('three-bevel-add-level').click()
    await expect(page.getByTestId('three-bevel-level-custom')).toHaveClass(/active/)
    await expect(page.getByTestId('three-bevel-level-row-3')).toBeVisible()

    await page.getByTestId('three-bevel-profile-custom').click()
    await expect(page.getByTestId('three-bevel-curve-editor')).toBeVisible()
    await page.getByTestId('three-bevel-curve-tpl-double-lip').click()
    await page.waitForTimeout(140)
    await snap3D('06-custom-curve-advanced')

    // Adjust slider point inside curve editor cleanly without breaking canvas
    await page.getByTestId('three-bevel-curve-pt-1').fill('0.85')
    await page.getByTestId('three-bevel-preset-stepped-coin').click()
    await expect(page.getByTestId('three-bevel-mode-pixel')).toHaveClass(/active/)
    await page.getByTestId('three-bevel-advanced-toggle').click()

    // 4. Voxels mode multi-level bevel + Wireframe preview
    await page.getByTestId('three-mode-voxels').click()
    await page.getByTestId('three-bevel-mode-smooth').click()
    await page.getByTestId('three-bevel-profile-rounded').click()
    await expect.poll(readTriCount).toBeGreaterThan(2000)
    await snap3D('07-voxels-smooth-rounded')

    // 5. Return to Extruded Smooth Rounded & Export GLB
    await page.getByTestId('three-mode-extruded').click()
    await page.getByTestId('three-bevel-level-triple').click()
    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('three-export-glb').click(),
    ])
    const glbPath = await glbDownload.path()
    expect(glbPath).not.toBeNull()
    if (glbPath !== null) {
      const glbBytes = await readFile(glbPath)
      expect(glbBytes.subarray(0, 4).toString('ascii')).toBe('glTF')
      expect(glbBytes.byteLength).toBeGreaterThan(4096)
    }

    // 6. Verify 2D editor remains crisp and unaffected
    await page.getByTestId('view-mode-2d').click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('HYBRID-2D3D-001: supports Inflate/Lathe volumetric generators, Parts semantic layer roles, and animated multi-frame GLB export', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    const readTriCount = async (): Promise<number> => {
      const text = (await page.getByTestId('three-preview-stats').textContent()) ?? ''
      const match = /([\d,]+)\s+tris/i.exec(text)
      if (!match) throw new Error(`Expected triangle count in 3D stats, got: "${text}"`)
      return Number(match[1]!.replace(/,/g, ''))
    }

    await openEditor(page)

    // Draw a 2D body shape on Layer 1 and a separate badge/detail layer
    await page.getByTestId('active-color').fill('#3e63dd')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 10, y: 8 }, { x: 21, y: 23 })
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 15)

    await page.getByTestId('add-layer').click()
    await page.getByTestId('active-color').fill('#ffd166')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 24, y: 12 }, { x: 27, y: 17 })

    // Add a second frame with distinct artwork so multi-frame animated export option becomes available
    await page.getByTestId('add-frame').click()
    await expect(page.getByTestId('frame-tab-1')).toBeVisible()
    await page.getByTestId('active-color').fill('#2ec4b6')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 10, y: 8 }, { x: 21, y: 23 })
    await page.getByTestId('tool-fill').click()
    await clickPixel(page, 15, 15)
    await page.getByTestId('frame-tab-0').click()

    // Switch to 3D view & exclude base paper
    await page.getByTestId('view-mode-3d').click()
    await page.getByTestId('three-exclude-base-toggle').check()

    // 1. Inflate volumetric generator
    await page.getByTestId('three-mode-inflate').click()
    await expect(page.getByTestId('three-mode-inflate')).toHaveClass(/active/)
    await expect(page.getByTestId('three-bevel-controls')).toHaveCount(0)
    await expect.poll(readTriCount).toBeGreaterThan(200)
    const inflateTris = await readTriCount()

    // Switch curve to dome
    await page.getByTestId('three-inflate-curve-dome').click()
    await expect(page.getByTestId('three-inflate-curve-dome')).toHaveClass(/active/)

    // 2. Lathe 360° revolve generator
    await page.getByTestId('three-mode-lathe').click()
    await expect(page.getByTestId('three-mode-lathe')).toHaveClass(/active/)
    await expect.poll(readTriCount).not.toBe(inflateTris)
    await expect.poll(readTriCount).toBeGreaterThan(200)
    const latheTris = await readTriCount()

    // 3. Progressive-disclosure Parts drawer for non-destructive semantic layer roles
    await page.getByTestId('three-mode-inflate').click()
    await expect(page.getByTestId('three-mode-inflate')).toHaveClass(/active/)
    await expect.poll(readTriCount).not.toBe(latheTris)
    await expect.poll(readTriCount).toBeGreaterThan(200)
    const domeTris = await readTriCount()
    await page.getByTestId('three-roles-toggle').click()
    await expect(page.getByTestId('three-roles-panel')).toBeVisible()
    const roleSelects = page.locator('[data-testid^="three-role-select-"]')
    await expect(roleSelects).toHaveCount(3)
    await roleSelects.first().selectOption('exclude')
    await expect.poll(readTriCount).toBeLessThan(domeTris)
    await roleSelects.first().selectOption('part')
    await expect.poll(readTriCount).toBeGreaterThanOrEqual(domeTris)

    // 4. Export animated multi-frame GLB via ExportModal
    await page.getByTestId('export-studio').click()
    await page.getByTestId('export-tab-3d').click()
    await expect(page.getByTestId('export-3d-animated')).toBeVisible()
    await page.getByTestId('export-3d-animated').check()

    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-glb-download').click(),
    ])
    const glbPath = await glbDownload.path()
    expect(glbPath).not.toBeNull()
    if (glbPath !== null) {
      const glbBytes = await readFile(glbPath)
      expect(glbBytes.subarray(0, 4).toString('ascii')).toBe('glTF')
      const jsonLen = glbBytes.readUInt32LE(12)
      const gltf = JSON.parse(glbBytes.subarray(20, 20 + jsonLen).toString('utf8')) as {
        animations?: Array<{ samplers?: Array<{ interpolation?: string }> }>
      }
      expect((gltf.animations ?? []).length).toBeGreaterThanOrEqual(1)
      expect(gltf.animations![0]!.samplers!.some((s) => s.interpolation === 'STEP')).toBe(true)
    }

    expect(pageErrors).toEqual([])
  })

  test('THREE-UX-001: provides viewport-first Object defaults, contextual Character inspector, and preserves hidden values across switches', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await openEditor(page)
    await page.getByTestId('active-color').fill('#3e63dd')
    await page.getByTestId('tool-rect').click()
    await dragPixels(page, { x: 10, y: 8 }, { x: 21, y: 22 })

    await page.getByTestId('add-layer').click()
    await page.getByTestId('active-color').fill('#ffd166')
    await dragPixels(page, { x: 13, y: 11 }, { x: 18, y: 14 })

    // 1. General Object mode starts viewport-first with collapsible side panel & Advanced hidden
    await page.getByTestId('view-mode-3d').click()
    await expect(page.getByTestId('three-control-dock')).toBeVisible()
    await expect(page.getByTestId('three-side-panel')).toHaveCount(0)
    await expect(page.getByTestId('three-advanced-panel')).toHaveCount(0)

    // Stage occupies the majority of viewport pane height
    const paneBox = await page.getByTestId('three-preview-pane').boundingBox()
    const stageBox = await page.getByTestId('three-webgl-stage').boundingBox()
    expect(paneBox).not.toBeNull()
    expect(stageBox).not.toBeNull()
    expect(stageBox!.height / paneBox!.height).toBeGreaterThan(0.65)

    // 2. Open Advanced drawer and customize Bevel Double + Roughness
    await page.getByTestId('three-advanced-toggle').click()
    await expect(page.getByTestId('three-advanced-panel')).toBeVisible()
    await expect(page.getByTestId('three-roughness-slider')).toBeVisible()
    await expect(page.getByTestId('three-metalness-slider')).toBeVisible()
    await expect(page.getByTestId('three-surface-mode-texture')).toBeVisible()
    await page.getByTestId('three-bevel-level-double').click()
    await expect(page.getByTestId('three-bevel-level-double')).toHaveClass(/active/)

    // Switch Extruded -> Inflate (hides Bevel section) -> Extruded preserves Double bevel preset
    await page.getByTestId('three-mode-inflate').click()
    await expect(page.getByTestId('three-bevel-controls')).toHaveCount(0)
    await page.getByTestId('three-mode-extruded').click()
    await expect(page.getByTestId('three-bevel-level-double')).toHaveClass(/active/)

    // 3. Switch to Character mode: side panel auto-opens with contextual Part Inspector and collapsible Layer Overrides
    await page.getByTestId('three-workflow-character').click()
    await expect(page.getByTestId('three-side-panel')).toBeVisible()
    await page.getByTestId('three-char-layer-overrides-toggle').click()
    await expect(page.getByTestId('three-roles-panel')).toBeVisible()

    const firstRoleSelect = page.locator('[data-testid^="three-role-select-"]').first()
    await firstRoleSelect.selectOption('part')
    await expect(page.locator('[data-testid^="three-part-generator-"]')).toHaveCount(1)
    await expect(page.locator('[data-testid^="three-part-backsource-"]')).toHaveCount(1)
    await expect(page.locator('[data-testid^="three-part-offsetx-"]')).toHaveCount(1)
    await expect(page.locator('[data-testid^="three-detail-target-"]')).toHaveCount(0)

    await firstRoleSelect.selectOption('surface-detail')
    await expect(page.locator('[data-testid^="three-detail-target-"]')).toHaveCount(1)
    await expect(page.locator('[data-testid^="three-part-generator-"]')).toHaveCount(0)

    // Return to Object closes the inspector when Advanced is off, and keeps stage clear
    await page.getByTestId('three-advanced-toggle').click()
    await page.getByTestId('three-workflow-object').click()
    await expect(page.getByTestId('three-side-panel')).toHaveCount(0)

    // Re-entering Character preserves the customized layer role
    await page.getByTestId('three-workflow-character').click()
    await page.getByTestId('three-char-layer-overrides-toggle').click()
    await expect(page.locator('[data-testid^="three-role-select-"]').first()).toHaveValue(
      'surface-detail',
    )

    expect(pageErrors).toEqual([])
  })

  test('CHAR-3D-001: reconstructs a 2D pixel-art character into volumetric 3D parts with 360 views, part editing, and GLB export', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const captureShots = process.env.CAPTURE_CHAR_SHOTS === '1'
    const shotDir = 'apps/studio-web/test-results/char-verify'
    if (captureShots) {
      await mkdir(shotDir, { recursive: true })
    }

    const snapChar = async (name: string) => {
      if (!captureShots) return
      await page.waitForTimeout(260)
      await page.getByTestId('three-preview-pane').screenshot({ path: `${shotDir}/${name}.png` })
    }

    const readTriCount = async (): Promise<number> => {
      const text = (await page.getByTestId('three-preview-stats').textContent()) ?? ''
      const match = /([\d,]+)\s+tris/i.exec(text)
      if (!match) throw new Error(`Expected triangle count in 3D stats, got: "${text}"`)
      return Number(match[1]!.replace(/,/g, ''))
    }

    const fillBox = async (color: string, x0: number, y0: number, x1: number, y1: number) => {
      await page.getByTestId('active-color').fill(color)
      await page.getByTestId('tool-rect').click()
      await dragPixels(page, { x: x0, y: y0 }, { x: x1, y: y1 })
      if (x1 - x0 >= 2 && y1 - y0 >= 2) {
        await page.getByTestId('tool-fill').click()
        await clickPixel(page, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2))
      }
    }

    const strokeLine = async (color: string, x0: number, y0: number, x1: number, y1: number) => {
      await page.getByTestId('active-color').fill(color)
      await page.getByTestId('tool-brush').click()
      if (x0 === x1 && y0 === y1) {
        await clickPixel(page, x0, y0)
      } else {
        await dragPixels(page, { x: x0, y: y0 }, { x: x1, y: y1 })
      }
    }

    await openEditor(page)

    // Paint the 32x32 stylized Explorer/Craftsman character on Layer 2:
    // Hat (crown + gold band + wide brim)
    await fillBox('#2a9d8f', 11, 2, 20, 5)
    await strokeLine('#e9c46a', 11, 5, 20, 5)
    await fillBox('#1f7a6f', 9, 6, 22, 7)

    // Head + cheek shading + sideburn hair
    await fillBox('#f4c29f', 11, 8, 20, 14)
    await strokeLine('#5c3a21', 11, 8, 11, 11)
    await strokeLine('#5c3a21', 20, 8, 20, 11)

    // Eyes (front-only details)
    await strokeLine('#1a2238', 13, 9, 13, 10)
    await strokeLine('#1a2238', 18, 9, 18, 10)

    // Nose & Mustache
    await fillBox('#e0916d', 15, 11, 16, 12)
    await strokeLine('#3d2314', 13, 13, 18, 13)
    await strokeLine('#3d2314', 12, 14, 14, 14)
    await strokeLine('#3d2314', 17, 14, 19, 14)

    // Torso + brass belt
    await fillBox('#3b6ea5', 11, 15, 20, 22)
    await strokeLine('#e9c46a', 11, 20, 20, 20)

    // Arms & hands (touching shoulders)
    await fillBox('#2a9d8f', 8, 15, 10, 19)
    await fillBox('#f4c29f', 8, 20, 10, 22)
    await fillBox('#2a9d8f', 21, 15, 23, 19)
    await fillBox('#f4c29f', 21, 20, 23, 22)

    // Left & Right Legs + Shoes + Soles
    await fillBox('#2b3a55', 11, 23, 14, 26)
    await fillBox('#2b3a55', 17, 23, 20, 26)
    await fillBox('#6b4226', 10, 27, 14, 28)
    await strokeLine('#2c1b10', 10, 29, 14, 29)
    await fillBox('#6b4226', 17, 27, 21, 28)
    await strokeLine('#2c1b10', 17, 29, 21, 29)

    // Enter 3D workspace & activate Character Reconstruction workflow
    await page.getByTestId('view-mode-3d').click()
    await page.getByTestId('three-workflow-character').click()

    await expect(page.getByTestId('three-char-panel')).toBeVisible()
    await expect(page.getByTestId('three-char-map')).toBeVisible()
    await expect(page.getByTestId('three-char-parts-list')).toBeVisible()
    await expect.poll(readTriCount).toBeGreaterThan(600)

    const partChips = page.locator('[data-testid^="three-char-part-chip-"]')
    const detectedCount = await partChips.count()
    expect(detectedCount).toBeGreaterThanOrEqual(10)

    // Switch style preset Rounded Toy -> Blocky Toy -> Rounded Toy & inspect a part
    await page.getByTestId('three-char-preset-toy-block').click()
    await expect(page.getByTestId('three-char-preset-toy-block')).toHaveClass(/active/)
    await expect.poll(readTriCount).toBeGreaterThan(500)
    await page.getByTestId('three-char-preset-toy-rounded').click()
    await expect(page.getByTestId('three-char-preset-toy-rounded')).toHaveClass(/active/)

    // Edit depth/protrusion on selected part via guided inspector
    await expect(page.getByTestId('three-char-part-inspector')).toBeVisible()
    await page.getByTestId('three-char-part-depth').fill('1.15')
    await page.getByTestId('three-char-part-depth').dispatchEvent('pointerup')
    await expect.poll(readTriCount).toBeGreaterThan(600)

    // 360-degree camera inspection: Hero (3/4), Front, Side, Back
    await page.getByTestId('three-angle-hero').click()
    await expect(page.getByTestId('three-angle-hero')).toHaveClass(/active/)
    await snapChar('01-hero')

    await page.getByTestId('three-angle-front').click()
    await expect(page.getByTestId('three-angle-front')).toHaveClass(/active/)
    await snapChar('02-front')

    await page.getByTestId('three-angle-side').click()
    await expect(page.getByTestId('three-angle-side')).toHaveClass(/active/)
    await snapChar('03-side')

    await page.getByTestId('three-angle-back').click()
    await expect(page.getByTestId('three-angle-back')).toHaveClass(/active/)
    await snapChar('04-back')

    // Return to 3/4 Hero and export reconstructed multi-mesh binary GLB
    await page.getByTestId('three-angle-hero').click()
    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('three-export-glb').click(),
    ])
    const glbPath = await glbDownload.path()
    expect(glbPath).not.toBeNull()
    if (glbPath !== null) {
      const glbBytes = await readFile(glbPath)
      expect(glbBytes.subarray(0, 4).toString('ascii')).toBe('glTF')
      const jsonLen = glbBytes.readUInt32LE(12)
      const gltf = JSON.parse(glbBytes.subarray(20, 20 + jsonLen).toString('utf8')) as {
        nodes?: Array<{ name?: string }>
        meshes?: Array<{ name?: string }>
      }
      const names = new Set([
        ...(gltf.nodes ?? []).map((n) => n.name).filter(Boolean),
        ...(gltf.meshes ?? []).map((m) => m.name).filter(Boolean),
      ])
      expect((gltf.meshes ?? []).length).toBeGreaterThanOrEqual(10)
      expect(names.has('Char_Head')).toBe(true)
      expect(names.has('Char_Nose')).toBe(true)
      expect(names.has('Char_Mustache')).toBe(true)
    }

    // 2D editor artwork stays untouched and crisp
    await page.getByTestId('view-mode-2d').click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('CHAR-3D-002: preserves character shoes and details matching the solid cream base/background color', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const captureStage = process.env.CAPTURE_CHAR_BUG_STAGE
    const shotDir = captureStage
      ? `apps/studio-web/test-results/char-bug-verify/${captureStage}`
      : null
    if (shotDir) {
      await mkdir(shotDir, { recursive: true })
    }

    const snapChar = async (name: string) => {
      if (!shotDir) return
      await page.waitForTimeout(260)
      await page.getByTestId('three-preview-pane').screenshot({ path: `${shotDir}/${name}.png` })
    }

    const fillBox = async (color: string, x0: number, y0: number, x1: number, y1: number) => {
      await page.getByTestId('active-color').fill(color)
      await page.getByTestId('tool-rect').click()
      await dragPixels(page, { x: x0, y: y0 }, { x: x1, y: y1 })
      if (x1 - x0 >= 2 && y1 - y0 >= 2) {
        await page.getByTestId('tool-fill').click()
        await clickPixel(page, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2))
      }
    }

    const strokeLine = async (color: string, x0: number, y0: number, x1: number, y1: number) => {
      await page.getByTestId('active-color').fill(color)
      await page.getByTestId('tool-brush').click()
      if (x0 === x1 && y0 === y1) {
        await clickPixel(page, x0, y0)
      } else {
        await dragPixels(page, { x: x0, y: y0 }, { x: x1, y: y1 })
      }
    }

    const CREAM = '#f5e6c8'
    await openEditor(page, { backgroundKind: 'solid', backgroundColor: CREAM })

    // Paint character on Layer 2 with Hat trim, Torso crest, and Shoes in exact Cream (#f5e6c8) matching Base
    await fillBox('#2a9d8f', 11, 2, 20, 5)
    await strokeLine(CREAM, 11, 5, 20, 5)
    await fillBox('#1f7a6f', 9, 6, 22, 7)

    await fillBox('#f4c29f', 11, 8, 20, 14)
    await strokeLine('#5c3a21', 11, 8, 11, 11)
    await strokeLine('#5c3a21', 20, 8, 20, 11)
    await strokeLine('#1a2238', 13, 9, 13, 10)
    await strokeLine('#1a2238', 18, 9, 18, 10)
    await fillBox('#e0916d', 15, 11, 16, 12)
    await strokeLine('#3d2314', 13, 13, 18, 13)

    // Navy torso with Cream (#f5e6c8) shirt emblem & belt
    await fillBox('#2b3a55', 11, 15, 20, 22)
    await strokeLine(CREAM, 14, 17, 17, 17)
    await strokeLine(CREAM, 11, 20, 20, 20)

    // Arms
    await fillBox('#2a9d8f', 8, 15, 10, 19)
    await fillBox('#f4c29f', 8, 20, 10, 22)
    await fillBox('#2a9d8f', 21, 15, 23, 19)
    await fillBox('#f4c29f', 21, 20, 23, 22)

    // Pants + Cream (#f5e6c8) shoes (exact same color as background Base!)
    await fillBox('#3b6ea5', 11, 23, 14, 26)
    await fillBox('#3b6ea5', 17, 23, 20, 26)
    await fillBox(CREAM, 10, 27, 14, 29)
    await fillBox(CREAM, 17, 27, 21, 29)

    await page.getByTestId('view-mode-3d').click()
    await page.getByTestId('three-workflow-character').click()

    await expect(page.getByTestId('three-char-panel')).toBeVisible()
    await expect(page.getByTestId('three-char-parts-list')).toBeVisible()

    // Capture Front, Side, and 3/4 Hero views for visual inspection when requested
    await page.getByTestId('three-angle-front').click()
    await expect(page.getByTestId('three-angle-front')).toHaveClass(/active/)
    await snapChar('01-front')

    await page.getByTestId('three-angle-side').click()
    await expect(page.getByTestId('three-angle-side')).toHaveClass(/active/)
    await snapChar('02-side')

    await page.getByTestId('three-angle-hero').click()
    await expect(page.getByTestId('three-angle-hero')).toHaveClass(/active/)
    await snapChar('03-hero')

    // Assert cream shoes and character parts survived reconstruction with actual cream colors & bounds
    const leftShoeChip = page.getByTestId('three-char-part-chip-leftShoe')
    const rightShoeChip = page.getByTestId('three-char-part-chip-rightShoe')
    await expect(leftShoeChip).toBeVisible()
    await expect(rightShoeChip).toBeVisible()
    await expect(page.getByTestId('three-char-part-chip-torso')).toBeVisible()
    await expect(leftShoeChip.locator('.three-char-chip-dot')).toHaveCSS(
      'background-color',
      'rgb(245, 230, 200)',
    )
    await expect(rightShoeChip.locator('.three-char-chip-dot')).toHaveCSS(
      'background-color',
      'rgb(245, 230, 200)',
    )

    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('three-export-glb').click(),
    ])
    const glbPath = await glbDownload.path()
    expect(glbPath).not.toBeNull()
    const glbBytes = await readFile(glbPath!)
    const jsonLen = glbBytes.readUInt32LE(12)
    const gltf = JSON.parse(glbBytes.subarray(20, 20 + jsonLen).toString('utf8')) as {
      nodes?: Array<{ name?: string; mesh?: number }>
      meshes?: Array<{
        name?: string
        primitives?: Array<{ attributes?: Record<string, number> }>
      }>
      accessors?: Array<{ bufferView?: number; count: number; type: string; componentType: number }>
      bufferViews?: Array<{ byteOffset?: number; byteLength: number }>
    }
    const binHeaderOffset = 20 + jsonLen
    const binStart = binHeaderOffset + 8
    const meshHasColor = (
      meshName: string,
      targetLinearRgb: readonly [number, number, number],
    ): boolean => {
      const node = (gltf.nodes ?? []).find((n) => n.name === meshName && n.mesh !== undefined)
      const mesh =
        node?.mesh !== undefined
          ? gltf.meshes?.[node.mesh]
          : (gltf.meshes ?? []).find((m) => m.name === meshName)
      const colorAccIdx = mesh?.primitives?.[0]?.attributes?.COLOR_0
      if (colorAccIdx === undefined) return false
      const acc = gltf.accessors?.[colorAccIdx]
      if (!acc || acc.bufferView === undefined) return false
      const bv = gltf.bufferViews?.[acc.bufferView]
      if (!bv) return false
      const byteOff = binStart + (bv.byteOffset ?? 0)
      const stride = acc.type === 'VEC4' ? 4 : 3
      const view = new DataView(glbBytes.buffer, glbBytes.byteOffset + byteOff, bv.byteLength)
      const readChannel = (elemIdx: number, compIdx: number): number => {
        const idx = elemIdx * stride + compIdx
        if (acc.componentType === 5126) return view.getFloat32(idx * 4, true)
        if (acc.componentType === 5123) return view.getUint16(idx * 2, true) / 65535
        if (acc.componentType === 5121) return view.getUint8(idx) / 255
        return 0
      }
      for (let i = 0; i < acc.count; i += 1) {
        const r = readChannel(i, 0)
        const g = readChannel(i, 1)
        const b = readChannel(i, 2)
        if (
          Math.abs(r - targetLinearRgb[0]) < 0.04 &&
          Math.abs(g - targetLinearRgb[1]) < 0.04 &&
          Math.abs(b - targetLinearRgb[2]) < 0.04
        ) {
          return true
        }
      }
      return false
    }

    // sRGB #f5e6c8 -> linear approx (0.913, 0.791, 0.578)
    const creamLinear: [number, number, number] = [0.913, 0.791, 0.578]
    const names = new Set([
      ...(gltf.nodes ?? []).map((n) => n.name).filter(Boolean),
      ...(gltf.meshes ?? []).map((m) => m.name).filter(Boolean),
    ])
    expect(names.has('Char_Left_Shoe')).toBe(true)
    expect(names.has('Char_Right_Shoe')).toBe(true)
    expect(names.has('Char_Torso')).toBe(true)
    expect(meshHasColor('Char_Left_Shoe', creamLinear)).toBe(true)
    expect(meshHasColor('Char_Right_Shoe', creamLinear)).toBe(true)
    expect(meshHasColor('Char_Torso', creamLinear)).toBe(true)
    expect(meshHasColor('Char_Hat', creamLinear)).toBe(true)

    expect(pageErrors).toEqual([])
  })
})


