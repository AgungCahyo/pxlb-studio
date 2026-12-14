import { expect, test, type Page } from '@playwright/test'
import {
  canvasSize,
  clickPixel,
  dragPixels,
  expectPixel,
  openEditor,
  pixelCenter,
  readPixel,
  surfaceTransform,
} from './helpers'

const RED = [229, 72, 77, 255] as const
const PAPER = [255, 255, 255, 255] as const

async function rightClickLocator(
  locator: import('@playwright/test').Locator,
  offset?: { readonly x: number; readonly y: number },
) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Target locator has no bounding box')
  const x = offset ? box.x + offset.x : box.x + box.width / 2
  const y = offset ? box.y + offset.y : box.y + box.height / 2
  await locator.page().mouse.click(x, y, { button: 'right' })
}

async function openTilemapWorkspace(page: Page) {
  const target = page.getByTestId('view-mode-tilemap')
  if (!(await target.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await target.click()
  await expect(page.getByTestId('tm-ws-root')).toBeVisible()
}

test.describe('Contextual Right-Click Menus & Accessibility', () => {
  test('Classic 2D canvas & Pan tool do not paint/pan on right-click and execute real contextual, selection, and transform actions', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 6, 6)
    await expectPixel(page, 6, 6, RED)

    // Switch active color away so right-clicking painted pixel (6,6) shows sample option clearly
    await page.getByTestId('active-color').fill('#3e63dd')

    // Right-click on canvas pixel (8, 8) with Brush active: must NOT paint BLUE!
    const emptyCenter = await pixelCenter(page, 8, 8)
    await page.mouse.click(emptyCenter.x, emptyCenter.y, { button: 'right' })
    const canvasMenu = page.getByTestId('studio-context-menu')
    await expect(canvasMenu).toBeVisible()
    await expectPixel(page, 8, 8, PAPER)
    await expect(page.getByTestId('ctx-canvas-select-all')).toBeVisible()

    // Dismiss with Escape
    await page.keyboard.press('Escape')
    await expect(canvasMenu).toHaveCount(0)

    // Switch to Pan tool: right-click dragging / clicking on canvas must NOT pan view and still open menu
    await page.getByTestId('tool-pan').click()
    const transformBefore = await surfaceTransform(page)
    const paintedCenter = await pixelCenter(page, 6, 6)
    await page.mouse.move(paintedCenter.x, paintedCenter.y)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(paintedCenter.x + 36, paintedCenter.y + 24, { steps: 4 })
    await page.mouse.up({ button: 'right' })
    expect(await surfaceTransform(page)).toBe(transformBefore)

    // Right-click painted pixel (6,6) -> Sample Color updates active color to RED (#e5484d)
    await page.mouse.click(paintedCenter.x, paintedCenter.y, { button: 'right' })
    await expect(canvasMenu).toBeVisible()
    await page.getByTestId('ctx-canvas-sample-color').click()
    await expect(canvasMenu).toHaveCount(0)
    await expect(page.getByTestId('active-color')).toHaveValue('#e5484d')

    // Create a marquee selection covering (5,5)..(8,8), right-click inside it -> Copy, then Transform + Flip H
    await page.getByTestId('tool-selection').click()
    await dragPixels(page, { x: 5, y: 5 }, { x: 8, y: 8 })
    await expect(page.getByTestId('selection-marquee')).toBeVisible()

    const insideSelCenter = await pixelCenter(page, 6, 6)
    await page.mouse.click(insideSelCenter.x, insideSelCenter.y, { button: 'right' })
    await expect(canvasMenu).toBeVisible()
    await expect(page.getByTestId('ctx-canvas-copy')).toBeVisible()
    await expect(page.getByTestId('ctx-canvas-cut')).toBeVisible()
    await expect(page.getByTestId('ctx-canvas-transform')).toBeVisible()

    await page.getByTestId('ctx-canvas-transform').click()
    await expect(page.getByTestId('transform-move-area')).toBeVisible()

    // Right-click inside Transform session -> flip horizontal and apply
    await page.mouse.click(insideSelCenter.x, insideSelCenter.y, { button: 'right' })
    await expect(page.getByTestId('ctx-canvas-apply-transform')).toBeVisible()
    await page.getByTestId('ctx-canvas-flip-h').click()
    await expect(canvasMenu).toHaveCount(0)

    await page.mouse.click(insideSelCenter.x, insideSelCenter.y, { button: 'right' })
    await page.getByTestId('ctx-canvas-apply-transform').click()
    await expect(page.getByTestId('transform-move-area')).toHaveCount(0)
    // Original pixel (6,6) flipped horizontally inside [5..8] (4px span -> index 6 mirrors to 7)
    expect(await readPixel(page, 7, 6)).toEqual([...RED])
    expect(await readPixel(page, 6, 6)).toEqual([...PAPER])

    expect(errors).toEqual([])
  })

  test('Layers panel, Timeline frames, and Cels expose working pointer-anchored contextual menus', async ({
    page,
  }) => {
    await openEditor(page)

    // Right-click Layer 2 row -> rename inline
    const layerRow0 = page.getByTestId('layer-row-0')
    await rightClickLocator(layerRow0)
    const layerMenu = page.getByTestId('layer-context-menu')
    await expect(layerMenu).toBeVisible()
    await page.getByTestId('ctx-layer-rename').click()
    await expect(layerMenu).toHaveCount(0)

    const layerInput = layerRow0.locator('input')
    await expect(layerInput).toBeVisible()
    // Verify native browser context menu is preserved inside inline editable input
    const inputPrevented = await layerInput.evaluate((el) => {
      const ev = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        button: 2,
      })
      el.dispatchEvent(ev)
      return ev.defaultPrevented
    })
    expect(inputPrevented).toBe(false)
    await expect(page.getByTestId('studio-context-menu')).toHaveCount(0)

    await layerInput.fill('Foreground')
    await layerInput.press('Enter')
    await expect(layerRow0).toContainText('Foreground')

    // Right-click Frame 0 tab -> duplicate frame
    const frameTab0 = page.getByTestId('frame-tab-0')
    await rightClickLocator(frameTab0)
    const frameMenu = page.getByTestId('frame-context-menu')
    await expect(frameMenu).toBeVisible()
    await page.getByTestId('ctx-frame-duplicate').click()
    await expect(page.getByTestId('frame-tab-1')).toBeVisible()

    // Right-click Cel cell (0,0) -> cel context menu appears & dismisses on outside click
    const celCell = page.getByTestId('cel-cell-0-0')
    await rightClickLocator(celCell)
    const celMenu = page.getByTestId('cel-context-menu')
    await expect(celMenu).toBeVisible()
    await page.mouse.click(20, 20)
    await expect(celMenu).toHaveCount(0)
  })

  test('Tilemap workspace, Tile Palette, Tilemap Layers, and Tileset Slicer provide contextual actions without accidental painting or panning', async ({
    page,
  }) => {
    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 4, 4)

    await openTilemapWorkspace(page)
    await page.getByTestId('tm-ws-empty-from-2d-btn').click()
    await expect(page.getByTestId('tm-ws-tile-0')).toBeVisible()

    // Tile Palette swatch right-click -> Flip H
    await rightClickLocator(page.getByTestId('tm-ws-tile-0'))
    const ctxMenu = page.getByTestId('studio-context-menu')
    await expect(ctxMenu).toBeVisible()
    await page.getByTestId('ctx-tm-palette-flip-h').click()
    await expect(ctxMenu).toHaveCount(0)

    // Tilemap layer right-click -> Rename
    const tmLayer0 = page.locator('.tile-ws-layer-row').first()
    await rightClickLocator(tmLayer0)
    await expect(ctxMenu).toBeVisible()
    await page.getByTestId('ctx-tm-layer-rename').click()
    const tmRenameInput = tmLayer0.locator('[data-testid^="tm-ws-layer-name-"]')
    await tmRenameInput.fill('TerrainBase')
    await tmRenameInput.press('Enter')
    await expect(tmLayer0).toContainText('TerrainBase')

    // Tilemap canvas right-click: select tile 0 and left-click cell (2,2), then verify right-click does NOT paint or pan
    await page.getByTestId('tm-ws-fit').click()
    const tmCanvas = page.getByTestId('tm-ws-canvas')
    const box = await tmCanvas.boundingBox()
    expect(box).not.toBeNull()
    const panBefore = await tmCanvas.getAttribute('data-pan-x')

    // Right-click canvas center with Pan tool active -> pan must not change & context menu opens
    await page.getByTestId('tm-ws-tool-pan').click()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2 + 20, {
      steps: 4,
    })
    await page.mouse.up({ button: 'right' })
    expect(await tmCanvas.getAttribute('data-pan-x')).toBe(panBefore)

    await rightClickLocator(tmCanvas)
    await expect(ctxMenu).toBeVisible()
    await expect(page.getByTestId('ctx-tm-toggle-grid')).toBeVisible()
    await page.getByTestId('ctx-tm-toggle-grid').click()
    await expect(ctxMenu).toHaveCount(0)

    // Open Tileset Slicer Drawer -> right-click tileset item -> Duplicate
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await rightClickLocator(page.getByTestId('ts-ws-set-item-0'))
    await expect(ctxMenu).toBeVisible()
    await page.getByTestId('ctx-tileset-duplicate').click()
    await expect(page.getByTestId('ts-ws-set-item-1')).toBeVisible()

    // Right-click sliced tile on slicer spritesheet canvas -> tile context menu opens
    const srcCanvas = page.getByTestId('ts-ws-sheet-canvas')
    await rightClickLocator(srcCanvas)
    await expect(ctxMenu).toBeVisible()
    await expect(page.getByTestId('ctx-tile-duplicate')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(ctxMenu).toHaveCount(0)

    // Right-click empty margin corner on slicer spritesheet canvas -> sheet context menu opens
    await rightClickLocator(srcCanvas, { x: 4, y: 4 })
    await expect(ctxMenu).toBeVisible()
    await expect(page.getByTestId('ctx-tileset-canvas-fit')).toBeVisible()
    await page.getByTestId('ctx-tileset-canvas-fit').click()
    await expect(ctxMenu).toHaveCount(0)
  })

  test('Palette swatches & Gallery cards support mouse, keyboard Shift+F10, and viewport edge clamping', async ({
    page,
  }) => {
    await openEditor(page)

    // Ensure palette swatch exists & keyboard Shift+F10 works with ArrowDown + Escape
    const swatch1 = page.getByTestId('palette-swatch-1')
    await expect(swatch1).toBeVisible()
    await swatch1.focus()
    await page.keyboard.press('Shift+F10')

    const ctxMenu = page.getByTestId('studio-context-menu')
    await expect(ctxMenu).toBeVisible()
    const firstItem = ctxMenu.getByRole('menuitem').first()
    await expect(firstItem).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(ctxMenu.getByRole('menuitem').nth(1)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(ctxMenu).toHaveCount(0)

    // Select swatch via right-click
    await rightClickLocator(swatch1)
    await expect(ctxMenu).toBeVisible()
    await page.getByTestId('ctx-palette-select').click()
    await expect(ctxMenu).toHaveCount(0)

    // Edge clamping check near bottom-right corner of viewport
    const size = await canvasSize(page)
    expect(size.width).toBeGreaterThan(0)
    await page.evaluate(() => {
      const vp = document.querySelector('[data-testid="viewport"]')!
      const rect = vp.getBoundingClientRect()
      vp.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: Math.round(rect.right - 4),
          clientY: Math.round(rect.bottom - 4),
        }),
      )
    })
    await expect(ctxMenu).toBeVisible()
    const menuBox = await ctxMenu.boundingBox()
    const vpSize = page.viewportSize()!
    expect(menuBox).not.toBeNull()
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(vpSize.width - 4)
    expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(vpSize.height - 4)
    await page.keyboard.press('Escape')

    // Save project first so Gallery contains a card, then test Gallery card & background menus
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('Gallery')
    await page.getByTestId('back').click()
    await expect(page.getByTestId('gallery-overlay')).toBeVisible()
    const initialCards = await page.locator('.gallery-card').count()
    expect(initialCards).toBeGreaterThanOrEqual(1)

    // Verify native context menu is preserved on Gallery search input
    const gallerySearch = page.locator('.gallery-controls input[type="search"]')
    const searchPrevented = await gallerySearch.evaluate((el) => {
      const ev = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        button: 2,
      })
      el.dispatchEvent(ev)
      return ev.defaultPrevented
    })
    expect(searchPrevented).toBe(false)
    await expect(ctxMenu).toHaveCount(0)

    await rightClickLocator(page.locator('.gallery-card').first())
    await expect(ctxMenu).toBeVisible()
    await page.getByTestId('ctx-gallery-duplicate').click()
    await expect(page.locator('.gallery-card')).toHaveCount(initialCards + 1)

    // Empty gallery background right-click offers New Artwork & New Folder
    const headerOrEmpty = page.locator('.gallery-items')
    const itemsBox = await headerOrEmpty.boundingBox()
    await page.mouse.click(itemsBox!.x + itemsBox!.width - 12, itemsBox!.y + itemsBox!.height - 12, {
      button: 'right',
    })
    await expect(ctxMenu).toBeVisible()
    await expect(page.getByTestId('ctx-gallery-new-artwork')).toBeVisible()
    await page.keyboard.press('Escape')
  })
})

test.describe('Mobile Touch Long-Press Context Menus', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('long-press opens clamped touch-friendly contextual menu without accidental click', async ({
    page,
  }) => {
    await openEditor(page)
    await page.getByTestId('mobile-tab-colors').click()

    const swatch1 = page.getByTestId('palette-swatch-1')
    await expect(swatch1).toBeVisible()
    const box = await swatch1.boundingBox()
    expect(box).not.toBeNull()
    const cx = box!.x + box!.width / 2
    const cy = box!.y + box!.height / 2

    await swatch1.evaluate(
      (el, pt) => {
        el.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            clientX: pt.x,
            clientY: pt.y,
          }),
        )
      },
      { x: cx, y: cy },
    )

    // Hold > 480ms without movement to trigger long press
    await page.waitForTimeout(560)
    await swatch1.evaluate(
      (el, pt) => {
        el.dispatchEvent(
          new PointerEvent('pointerup', {
            bubbles: true,
            cancelable: true,
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            clientX: pt.x,
            clientY: pt.y,
          }),
        )
      },
      { x: cx, y: cy },
    )

    const menu = page.getByTestId('studio-context-menu')
    await expect(menu).toBeVisible()
    const menuBox = await menu.boundingBox()
    expect(menuBox).not.toBeNull()
    expect(menuBox!.x).toBeGreaterThanOrEqual(4)
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(390 - 4)
    expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(844 - 4)

    const itemBox = await menu.getByRole('menuitem').first().boundingBox()
    expect(itemBox).not.toBeNull()
    expect(itemBox!.height).toBeGreaterThanOrEqual(36)

    await page.getByTestId('ctx-palette-select').click()
    await expect(menu).toHaveCount(0)
  })
})
