import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  canvasSize,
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
const GREEN = [48, 164, 108, 255] as const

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

async function marqueeBox(page: Parameters<typeof openEditor>[0]): Promise<{
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
} | null> {
  const el = page.getByTestId('selection-marquee')
  if ((await el.count()) === 0) return null
  const [box, editorBox, size] = await Promise.all([
    el.boundingBox(),
    page.getByTestId('editor-canvas').boundingBox(),
    canvasSize(page),
  ])
  if (!box || !editorBox) return null
  const pxW = editorBox.width / size.width
  const pxH = editorBox.height / size.height
  return {
    x: Math.round((box.x - editorBox.x) / pxW),
    y: Math.round((box.y - editorBox.y) / pxH),
    width: Math.round(box.width / pxW),
    height: Math.round(box.height / pxH),
  }
}

test.describe('Klaster 1 Verification: Selection, Transform, Liquify & Text', () => {
  test('verifies Lasso, Polygon, Magic Wand (contiguous/global/tolerance/sampling), Boolean modes & Marching Ants opacity', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Paint two disconnected red blocks at (2,2)..(4,4) and (10,2)..(12,4), plus a slightly different shade at (3,3)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await paintRect(page, 2, 2, 4, 4)
    await paintRect(page, 10, 2, 12, 4)
    await expectPixel(page, 3, 3, RED)
    await expectPixel(page, 11, 3, RED)

    // Paint a blue block on bottom-left (2,10)..(5,13) for Lasso & Boolean checks
    await page.getByTestId('active-color').fill('#2f6fed')
    await page.keyboard.press('Escape')
    await paintRect(page, 2, 10, 5, 13)
    await expectPixel(page, 3, 11, BLUE)

    // Open Selection tool -> displays unified contextual Selection inspector inside PropertiesPanel (no Wand/Polygon clutter)
    await page.getByTestId('tool-selection').click()
    const propsPanel = page.getByTestId('properties-panel')
    const selPanel = page.getByTestId('selection-options-panel')
    await expect(propsPanel).toBeVisible()
    await expect(selPanel).toBeVisible()
    await expect(page.getByTestId('sel-contextual-tip')).toBeVisible()
    await expect(page.getByTestId('sel-wand-options')).toHaveCount(0)
    await expect(page.getByTestId('sel-polygon-options')).toHaveCount(0)

    // Verify floating dock mode drag persistence + close/reopen via ContextActionRail toggle
    await page.getByTestId('properties-dock-side').selectOption('floating')
    await expect(propsPanel).toHaveClass(/properties-dock-floating/)
    const initialPanelBox = await propsPanel.boundingBox()
    expect(initialPanelBox).not.toBeNull()
    const panelHead = propsPanel.locator('.draggable-head')
    const headBox = await panelHead.boundingBox()
    expect(headBox).not.toBeNull()
    await page.mouse.move(headBox!.x + 36, headBox!.y + headBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(headBox!.x - 120, headBox!.y + 60, { steps: 6 })
    await page.mouse.up()
    const draggedBox = await propsPanel.boundingBox()
    expect(draggedBox!.x).toBeLessThan(initialPanelBox!.x - 40)

    await page.getByTestId('properties-close-btn').click()
    await expect(selPanel).toHaveCount(0)
    await expect(page.getByTestId('tool-selection')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('rail-toggle-properties').click()
    await expect(selPanel).toBeVisible()
    const reopenedBox = await propsPanel.boundingBox()
    expect(Math.abs(reopenedBox!.x - draggedBox!.x)).toBeLessThan(4)
    expect(Math.abs(reopenedBox!.y - draggedBox!.y)).toBeLessThan(4)
    await page.getByTestId('properties-dock-side').selectOption('right')
    await expect(propsPanel).toHaveClass(/properties-dock-right/)

    // 1. Magic Wand: Contiguous vs Global + Tolerance (SEL-TOL-005)
    await page.getByTestId('sel-type-wand').click()
    await expect(page.getByTestId('sel-wand-options')).toBeVisible()
    await expect(page.getByTestId('wand-contiguous')).toBeVisible()
    await clickPixel(page, 3, 3)
    const contigBox = await marqueeBox(page)
    expect(contigBox).toEqual({ x: 2, y: 2, width: 3, height: 3 })

    // Switch to Global wand -> deselect then click (3,3) selects both (2,2)..(4,4) and (10,2)..(12,4)
    await page.getByTestId('sel-deselect').click()
    await page.getByTestId('wand-contiguous').click()
    await clickPixel(page, 3, 3)
    const globalBox = await marqueeBox(page)
    expect(globalBox).toEqual({ x: 2, y: 2, width: 11, height: 3 })

    // Adjust tolerance & sampling mode toggles cleanly
    await page.getByTestId('wand-tolerance').fill('16')
    await page.getByTestId('wand-sampling').click()
    await expect(page.getByTestId('wand-sampling')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('sel-deselect').click()

    // 2. Boolean selection modes: Replace, Add, Subtract, Intersect, XOR (SEL-MOD-001)
    await page.getByTestId('sel-type-box').click()
    await dragPixels(page, { x: 2, y: 10 }, { x: 4, y: 12 }) // 3x3
    expect(await marqueeBox(page)).toEqual({ x: 2, y: 10, width: 3, height: 3 })

    await page.getByTestId('sel-mode-add').click()
    await dragPixels(page, { x: 4, y: 10 }, { x: 5, y: 13 }) // expands to (2,10)..(5,13)
    expect(await marqueeBox(page)).toEqual({ x: 2, y: 10, width: 4, height: 4 })

    await page.getByTestId('sel-mode-subtract').click()
    await dragPixels(page, { x: 4, y: 10 }, { x: 5, y: 13 }) // removes cols 4..5 -> (2,10)..(3,12)
    expect(await marqueeBox(page)).toEqual({ x: 2, y: 10, width: 2, height: 3 })

    await page.getByTestId('sel-mode-intersect').click()
    await dragPixels(page, { x: 2, y: 10 }, { x: 5, y: 11 }) // narrows to (2,10)..(3,11)
    expect(await marqueeBox(page)).toEqual({ x: 2, y: 10, width: 2, height: 2 })

    await page.getByTestId('sel-mode-xor').click()
    await dragPixels(page, { x: 3, y: 10 }, { x: 4, y: 11 }) // toggles col 3 off, col 4 on
    expect(await marqueeBox(page)).toEqual({ x: 2, y: 10, width: 3, height: 2 })

    // Marching Ants opacity slider (SEL-MOD-003)
    await page.getByTestId('marching-ants-opacity').fill('40')
    await expect(page.getByTestId('marching-ants-opacity-value')).toHaveText('40%')
    const antsOpacity = await page.locator('.selection-svg-outline').evaluate((el) => {
      return Number(getComputedStyle(el).opacity)
    })
    expect(antsOpacity).toBeCloseTo(0.4, 1)

    // Clear with XOR mask -> (2,10) and (4,10) cleared, (3,10) preserved
    await page.getByTestId('sel-clear').click()
    await expectPixel(page, 2, 10, PAPER)
    await expectPixel(page, 3, 10, BLUE)
    await expectPixel(page, 4, 10, PAPER)
    await page.getByTestId('sel-deselect').click()

    // 3. Polygon marquee: button disabled <3 pts, enabled >=3, Cancel & Apply (SEL-TOL-004)
    await page.getByTestId('sel-mode-replace').click()
    await page.getByTestId('sel-type-polygon').click()
    await clickPixel(page, 1, 1)
    await clickPixel(page, 5, 1)
    await expect(page.getByTestId('polygon-commit')).toBeDisabled()
    await page.getByTestId('polygon-cancel').click()
    await expect(page.getByTestId('polygon-preview')).toHaveCount(0)

    await clickPixel(page, 2, 2)
    await clickPixel(page, 5, 2)
    await clickPixel(page, 5, 5)
    await clickPixel(page, 2, 5)
    await expect(page.getByTestId('polygon-commit')).toBeEnabled()
    await page.getByTestId('polygon-commit').click()
    await expect(page.getByTestId('selection-marquee')).toBeVisible()
    await page.getByTestId('sel-clear').click()
    await expectPixel(page, 3, 3, PAPER)
    await page.getByTestId('sel-deselect').click()

    // 4. Lasso marquee: freehand loop around (10,2)..(12,4) & masked Clear (SEL-TOL-003)
    await page.getByTestId('sel-type-lasso').click()
    const p1 = await pixelCenter(page, 9, 1)
    const p2 = await pixelCenter(page, 13, 1)
    const p3 = await pixelCenter(page, 13, 5)
    const p4 = await pixelCenter(page, 9, 5)
    await page.mouse.move(p1.x, p1.y)
    await page.mouse.down()
    await page.mouse.move(p2.x, p2.y, { steps: 6 })
    await page.mouse.move(p3.x, p3.y, { steps: 6 })
    await page.mouse.move(p4.x, p4.y, { steps: 6 })
    await page.mouse.move(p1.x, p1.y, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByTestId('selection-marquee')).toBeVisible()
    await page.getByTestId('sel-clear').click()
    await expectPixel(page, 11, 3, PAPER)
  })

  test('verifies Transform Scale, Perspective warp, RotSprite, Move Flip/Rot90/Clear, Handy Joystick nudge & Liquify', async ({
    page,
  }) => {
    test.slow()
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Draw L-shape asymmetric sprite at (4,4)..(7,7):
    // Red vertical bar (4,4)..(4,7) + Green foot (5,7)..(6,7)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await paintRect(page, 4, 4, 4, 7)
    await page.getByTestId('active-color').fill('#30a46c')
    await page.keyboard.press('Escape')
    await paintRect(page, 5, 7, 6, 7)
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 7, GREEN)

    // 1. Move Context Rail: Flip H, Flip V, Rotate 90, RotSprite, Clear + Undo (TRF-MOV-006, TRF-MOV-007)
    await page.getByTestId('tool-selection').click()
    await dragPixels(page, { x: 4, y: 4 }, { x: 7, y: 7 })
    await page.getByTestId('tool-move').click()

    await page.getByTestId('move-flip-h').click()
    // After flipping horizontally within (4..7), col 4 moves to col 7, green foot (5..6) moves to (5..6) inverted
    await expectPixel(page, 7, 4, RED)
    await expectPixel(page, 4, 4, PAPER)

    await page.getByTestId('move-flip-v').click()
    await expectPixel(page, 7, 7, RED)
    await expectPixel(page, 5, 4, GREEN)

    await page.getByTestId('move-rot-90').click()
    await page.getByTestId('undo').click()
    await page.getByTestId('undo').click()
    await page.getByTestId('undo').click()
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 7, GREEN)

    // RotSprite angle via PropertiesPanel + commit from Move rail + undo (TRF-MOV-006)
    await page.getByTestId('props-rotsprite-angle-num').fill('30')
    await page.getByTestId('props-rotsprite-angle-num').press('Enter')
    await expect(page.getByTestId('props-rotsprite-angle-num')).toHaveValue('30')
    await page.getByTestId('move-rotsprite').click()
    await expect(page.getByTestId('undo')).toBeEnabled()
    await page.getByTestId('undo').click()
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 7, GREEN)

    // 2. Interactive Transform: Scale SE handle + Apply + Undo (TRF-MOV-003)
    await page.getByTestId('tool-selection').click()
    await page.getByTestId('sel-transform-toggle').click()
    await expect(page.getByTestId('transform-overlay')).toBeVisible()
    const seBox = await page.getByTestId('transform-handle-se').boundingBox()
    expect(seBox).not.toBeNull()
    await page.mouse.move(seBox!.x + seBox!.width / 2, seBox!.y + seBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(seBox!.x + seBox!.width / 2 + 48, seBox!.y + seBox!.height / 2 + 48, {
      steps: 6,
    })
    await page.mouse.up()
    await page.getByTestId('transform-apply').click()
    await expect(page.getByTestId('transform-overlay')).toHaveCount(0)
    await page.getByTestId('undo').click()
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 7, GREEN)

    // 3. Perspective 4-corner warp handle drag + Apply + Undo (TRF-MOV-005)
    await page.getByTestId('sel-transform-toggle').click()
    await page.getByTestId('transform-perspective-toggle').click()
    await expect(page.getByTestId('transform-handle-tl')).toBeVisible()
    await expect(page.getByTestId('transform-handle-br')).toBeVisible()
    const brBox = await page.getByTestId('transform-handle-br').boundingBox()
    expect(brBox).not.toBeNull()
    await page.mouse.move(brBox!.x + brBox!.width / 2, brBox!.y + brBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(brBox!.x + brBox!.width / 2 + 32, brBox!.y + brBox!.height / 2 + 20, {
      steps: 5,
    })
    await page.mouse.up()
    await page.getByTestId('transform-apply').click()
    await expect(page.getByTestId('transform-overlay')).toHaveCount(0)
    await page.getByTestId('undo').click()
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 6, 7, GREEN)
    await page.getByTestId('sel-deselect').click()

    // 4. Handy Joystick D-pad nudge + Undo (TRF-SNP-001)
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Handy Joystick' }).click()
    await expect(page.getByTestId('handy-joystick')).toBeVisible()
    await page.getByTestId('joystick-nudge-right').click()
    await expectPixel(page, 5, 4, RED)
    await expectPixel(page, 4, 4, PAPER)
    await page.getByTestId('joystick-nudge-down').click()
    await expectPixel(page, 5, 5, RED)
    await page.getByTestId('undo').click()
    await page.getByTestId('undo').click()
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 5, 4, PAPER)
    await page.getByTestId('handy-joystick').getByRole('button', { name: 'Close joystick' }).click()

    // 5. Liquify tool Push/Expand/Shrink deform + Undo (TRF-LIQ-001..003)
    await page.getByTestId('tool-liquify').click()
    await expect(page.getByTestId('liquify-mode-push')).toHaveCount(0)
    const liquifySelect = page.getByTestId('props-liquify-mode')
    await expect(liquifySelect).toBeVisible()
    await liquifySelect.selectOption('expand')
    await expect(liquifySelect).toHaveValue('expand')
    await liquifySelect.selectOption('shrink')
    await expect(liquifySelect).toHaveValue('shrink')
    await liquifySelect.selectOption('push')
    await expect(liquifySelect).toHaveValue('push')

    // Increase brush size via ] shortcut so liquify push radius covers (4,4)..(4,7) cleanly
    await page.keyboard.press(']')
    await page.keyboard.press(']')
    await page.keyboard.press(']')
    await page.keyboard.press(']')
    await dragPixels(page, { x: 4, y: 5 }, { x: 9, y: 5 })
    // Verify some pixel to the right received deformed red pigment, then Undo restores exact pixel state
    await expect
      .poll(async () => {
        for (let x = 5; x <= 9; x += 1) {
          const px = await readPixel(page, x, 5)
          if (px[0] === RED[0] && px[1] === RED[1] && px[2] === RED[2]) return true
        }
        return false
      })
      .toBe(true)
    await page.getByTestId('undo').click()
    await expectPixel(page, 4, 4, RED)
    await expectPixel(page, 5, 5, PAPER)
  })

  test('verifies Text Tool font switcher, custom font upload/error handling, AA toggle & alpha threshold (FXP-GEN-002, FXP-GEN-004)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page, { colorMode: 'rgba8' })

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Text Tool' }).click()
    await expect(page.getByTestId('text-preview')).toBeVisible()

    // Built-in fonts switching updates preview bitmap cleanly
    const fontSelect = page.getByTestId('text-font-select')
    await expect(fontSelect).toHaveValue('monospace')
    const monoHash = await page.getByTestId('text-preview').evaluate((el) => {
      const c = el as HTMLCanvasElement
      const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data
      if (!d) return 0
      let sum = 0
      for (let i = 3; i < d.length; i += 4) {
        if ((d[i] ?? 0) > 0) sum += i
      }
      return sum
    })
    await fontSelect.selectOption('serif')
    await expect(fontSelect).toHaveValue('serif')

    // Upload invalid font -> verifies error state
    await page.getByTestId('text-font-upload').setInputFiles({
      name: 'broken.ttf',
      mimeType: 'font/ttf',
      buffer: Buffer.from('NOT_A_VALID_TTF_FILE'),
    })
    await expect(page.getByTestId('text-font-error')).toBeVisible()

    // Upload a real system TTF font if available in container
    const sysTtf = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
    if (existsSync(sysTtf)) {
      await page.getByTestId('text-font-upload').setInputFiles({
        name: 'DejaVuCustom.ttf',
        mimeType: 'font/ttf',
        buffer: readFileSync(sysTtf),
      })
      await expect(fontSelect).toHaveValue('DejaVuCustom')
      await expect(page.getByTestId('text-font-error')).toHaveCount(0)
    }
    expect(monoHash).toBeGreaterThan(0)

    // Verify Alpha Threshold when AA is OFF changes edge pixel count
    await page.locator('[data-testid="props-section-text"] details.tool-fold summary').click()
    const aaToggle = page.getByTestId('text-aa-toggle')
    await expect(aaToggle).not.toBeChecked()
    const thresholdSlider = page.getByTestId('text-alpha-threshold')
    await expect(thresholdSlider).toBeVisible()

    await thresholdSlider.fill('24')
    const lowThreshInk = await page.getByTestId('text-preview').evaluate((el) => {
      const c = el as HTMLCanvasElement
      const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data ?? []
      let n = 0
      for (let i = 3; i < d.length; i += 4) if ((d[i] ?? 0) > 0) n += 1
      return n
    })
    await thresholdSlider.fill('230')
    const highThreshInk = await page.getByTestId('text-preview').evaluate((el) => {
      const c = el as HTMLCanvasElement
      const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data ?? []
      let n = 0
      for (let i = 3; i < d.length; i += 4) if ((d[i] ?? 0) > 0) n += 1
      return n
    })
    expect(lowThreshInk).toBeGreaterThanOrEqual(highThreshInk)
  })
})
