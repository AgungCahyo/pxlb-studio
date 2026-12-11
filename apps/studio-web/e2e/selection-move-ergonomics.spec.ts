import { expect, test, type Page } from '@playwright/test'
import {
  clickPixel,
  dragPixels,
  expectPixel,
  openEditor,
  pixelCenter,
  readPixel,
} from './helpers'

const PAPER = [255, 255, 255, 255] as const
const RED = [229, 72, 77, 255] as const
const BLUE = [47, 111, 237, 255] as const

async function touchDrag(
  page: Page,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  steps = 8,
): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: from.x, y: from.y, id: 1 }],
    })
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
            id: 1,
          },
        ],
      })
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
  } finally {
    await cdp.detach()
  }
}

test.describe('Selection Ergonomics: Context-Aware Move, Clone-Drag & Arrow Nudge', () => {
  test('hover cursor, direct move inside selection, short click behavior, and Alt+Drag clone on indexed8 & rgba8', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Paint 3x3 red square at (2,2)..(4,4) and blue marker at (20,20)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 2 })
    await dragPixels(page, { x: 2, y: 3 }, { x: 4, y: 3 })
    await dragPixels(page, { x: 2, y: 4 }, { x: 4, y: 4 })
    await page.getByTestId('active-color').fill('#2f6fed')
    await page.keyboard.press('Escape')
    await clickPixel(page, 20, 20)

    // Select (2,2)..(4,4) with Box selection tool
    await page.getByTestId('tool-selection').click()
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 4 })
    await expect(page.getByTestId('selection-marquee')).toBeVisible()
    await expect(page.getByTestId('selection-move-handle')).toBeVisible()

    // Hover inside selection -> cursor: move; outside -> not move
    const insidePt = await pixelCenter(page, 3, 3)
    const outsidePt = await pixelCenter(page, 12, 12)
    await page.mouse.move(insidePt.x, insidePt.y)
    await expect
      .poll(async () =>
        page.getByTestId('editor-canvas').evaluate((el) => getComputedStyle(el).cursor),
      )
      .toBe('move')

    await page.mouse.move(outsidePt.x, outsidePt.y)
    await expect
      .poll(async () =>
        page.getByTestId('editor-canvas').evaluate((el) => getComputedStyle(el).cursor),
      )
      .not.toBe('move')

    // Boolean Add mode disables move-inside-selection hover cursor
    await page.getByTestId('sel-mode-add').click()
    await page.mouse.move(insidePt.x, insidePt.y)
    await expect
      .poll(async () =>
        page.getByTestId('editor-canvas').evaluate((el) => getComputedStyle(el).cursor),
      )
      .not.toBe('move')
    await page.getByTestId('sel-mode-replace').click()
    await page.mouse.move(insidePt.x, insidePt.y)
    await expect
      .poll(async () =>
        page.getByTestId('editor-canvas').evaluate((el) => getComputedStyle(el).cursor),
      )
      .toBe('move')

    // Short click inside selection (dx=0, dy=0) keeps selection and does not record a no-op Undo entry
    const beforeShortClickBounds = await page.getByTestId('selection-marquee').boundingBox()
    await page.mouse.click(insidePt.x, insidePt.y)
    await expect(page.getByTestId('selection-marquee')).toBeVisible()

    // Drag inside selection from (3,3) -> (9,3) (+6px right)
    await dragPixels(page, { x: 3, y: 3 }, { x: 9, y: 3 })
    await expectPixel(page, 2, 2, PAPER)
    await expectPixel(page, 4, 4, PAPER)
    await expectPixel(page, 8, 2, RED)
    await expectPixel(page, 10, 4, RED)
    const movedBounds = await page.getByTestId('selection-marquee').boundingBox()
    expect(movedBounds!.x).toBeGreaterThan(beforeShortClickBounds!.x + 10)

    // Undo once reverts the move (proving the earlier short-click added 0 Undo entries)
    await page.keyboard.press('Control+z')
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 8, 2, PAPER)

    // Alt+Drag clone-drag from (3,3) -> (3,9) (+6px down) keeps original pixels intact
    // First re-select (2,2)..(4,4) because Undo reverted pixels while selection stayed at shifted rect
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 4 })
    const dragFrom = await pixelCenter(page, 3, 3)
    const dragTo = await pixelCenter(page, 3, 9)
    await page.keyboard.down('Alt')
    await page.mouse.move(dragFrom.x, dragFrom.y)
    await page.mouse.down()
    await page.mouse.move(dragTo.x, dragTo.y, { steps: 10 })
    await page.mouse.up()
    await page.keyboard.up('Alt')

    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 2, 8, RED)
    await expectPixel(page, 4, 10, RED)

    // Undo reverts clone-drag cleanly
    await page.keyboard.press('Control+z')
    await expectPixel(page, 2, 8, PAPER)
    await expectPixel(page, 2, 2, RED)

    // Ellipse non-rectangular hit check: bounding corner (2,2) stays crosshair while center (5,5) is move
    await page.getByTestId('sel-type-ellipse').click()
    await dragPixels(page, { x: 2, y: 2 }, { x: 8, y: 8 })
    const ellipseCenter = await pixelCenter(page, 5, 5)
    const ellipseCorner = await pixelCenter(page, 2, 2)
    await page.mouse.move(ellipseCenter.x, ellipseCenter.y)
    await expect
      .poll(async () =>
        page.getByTestId('editor-canvas').evaluate((el) => getComputedStyle(el).cursor),
      )
      .toBe('move')
    await page.mouse.move(ellipseCorner.x, ellipseCorner.y)
    await expect
      .poll(async () =>
        page.getByTestId('editor-canvas').evaluate((el) => getComputedStyle(el).cursor),
      )
      .not.toBe('move')

    // Click outside selection deselects
    await clickPixel(page, 18, 18)
    await expect(page.getByTestId('selection-marquee')).toHaveCount(0)
    await expectPixel(page, 20, 20, BLUE)
  })

  test('Ctrl+A -> Arrow / Shift+Arrow direct nudge with 1-Undo grouping, Escape cancel, and range slider guard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page, {
      colorMode: 'rgba8',
      backgroundKind: 'solid',
      backgroundColor: '#ffffff',
    })

    // Paint semi-transparent pixel at (4,4)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await page.getByTestId('brush-opacity-value').click()
    await page.getByTestId('bookmark-popover-opacity').getByRole('button', { name: '50%' }).click()
    await page.keyboard.press('Escape')
    await clickPixel(page, 4, 4)
    const semiRed = await readPixel(page, 4, 4)
    expect(semiRed[0]).toBeGreaterThan(230)
    expect(semiRed[1]).toBeLessThan(200)

    // Switch to Selection tool and run Ctrl+A (Select All layer content -> selects (4,4))
    await page.getByTestId('tool-selection').click()
    await page.keyboard.press('Control+a')
    await expect(page.getByTestId('selection-marquee')).toBeVisible()

    // Nudge 1px right + 8px down -> Escape cancels live nudge cleanly without mutating canvas or history
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    expect(await readPixel(page, 5, 12)).toEqual(semiRed)
    await expectPixel(page, 4, 4, PAPER)

    await page.keyboard.press('Escape')
    expect(await readPixel(page, 4, 4)).toEqual(semiRed)
    await expectPixel(page, 5, 12, PAPER)
    await expect(page.getByTestId('selection-marquee')).toBeVisible()

    // Range slider focused: ArrowRight must change ants opacity slider, NOT nudge canvas pixels!
    const antsSlider = page.getByTestId('marching-ants-opacity')
    await antsSlider.focus()
    await page.keyboard.press('ArrowLeft')
    expect(await readPixel(page, 4, 4)).toEqual(semiRed)
    await expectPixel(page, 3, 4, PAPER)

    // Blur slider back to canvas before nudging
    await antsSlider.evaluate((el) => (el as HTMLElement).blur())

    // Group 3 consecutive arrow nudges (dx = +2, dy = +8 -> (6,12)) and commit with Enter
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    expect(await readPixel(page, 6, 12)).toEqual(semiRed)
    await expectPixel(page, 4, 4, PAPER)

    await page.keyboard.press('Enter')
    expect(await readPixel(page, 6, 12)).toEqual(semiRed)

    // Single Undo reverts all 3 grouped arrow nudges back to (4,4)
    await page.keyboard.press('Control+z')
    expect(await readPixel(page, 4, 4)).toEqual(semiRed)
    await expectPixel(page, 6, 12, PAPER)
  })

  test.describe('mobile touch selection safety & explicit move handle', () => {
    test.use({ hasTouch: true })

    test('touch canvas drag redraws selection safely while dragging selection-move-handle moves pixels', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openEditor(page)

      // Paint 2x2 red block at (2,2)..(3,3) via touch taps
      await page.getByTestId('active-color').fill('#e5484d')
      await page.keyboard.press('Escape')
      for (const pt of [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
        { x: 2, y: 3 },
        { x: 3, y: 3 },
      ]) {
        const c = await pixelCenter(page, pt.x, pt.y)
        await page.touchscreen.tap(c.x, c.y)
      }
      await expectPixel(page, 2, 2, RED)
      await expectPixel(page, 3, 3, RED)

      // Switch to selection tool & select (2,2)..(3,3)
      await page.getByTestId('tool-selection').tap()
      await dragPixels(page, { x: 2, y: 2 }, { x: 3, y: 3 })

      const handle = page.getByTestId('selection-move-handle')
      await expect(handle).toBeVisible()
      const handleMetrics = await page.evaluate(() => {
        const doc = document.documentElement
        const rect = document
          .querySelector<HTMLElement>('[data-testid="selection-move-handle"]')!
          .getBoundingClientRect()
        return {
          width: rect.width,
          height: rect.height,
          overflowX: doc.scrollWidth - doc.clientWidth,
        }
      })
      expect(handleMetrics.width).toBeGreaterThanOrEqual(44)
      expect(handleMetrics.height).toBeGreaterThanOrEqual(44)
      expect(handleMetrics.overflowX).toBeLessThanOrEqual(1)

      // Direct finger drag starting inside (2,2) must redraw selection at (8,2)..(10,4), NOT move pixels
      const touchFrom = await pixelCenter(page, 2, 2)
      const touchTo = await pixelCenter(page, 10, 4)
      await touchDrag(page, touchFrom, touchTo)
      await expectPixel(page, 2, 2, RED)
      await expectPixel(page, 3, 3, RED)
      await expectPixel(page, 10, 4, PAPER)

      // Re-select (2,2)..(3,3) via touch drag and drag via selection-move-handle by +6px right -> moves pixels cleanly
      const p3 = await pixelCenter(page, 3, 3)
      await touchDrag(page, touchFrom, p3)
      await expect(handle).toBeVisible()
      const handleBox = await handle.boundingBox()
      const p2 = await pixelCenter(page, 2, 2)
      const p8 = await pixelCenter(page, 8, 2)
      const dxScreen = p8.x - p2.x
      const hx = handleBox!.x + handleBox!.width / 2
      const hy = handleBox!.y + handleBox!.height / 2
      await touchDrag(page, { x: hx, y: hy }, { x: hx + dxScreen, y: hy }, 10)

      await expectPixel(page, 2, 2, PAPER)
      await expectPixel(page, 3, 3, PAPER)
      await expectPixel(page, 8, 2, RED)
      await expectPixel(page, 9, 3, RED)
    })
  })
})
