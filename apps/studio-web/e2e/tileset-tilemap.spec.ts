import { expect, test } from '@playwright/test'
import { fitContentView } from '../src/editor/canvas/canvasZoom'
import { encodeRgbaPngBytes } from '../src/editor/formats'
import { clickPixel, openEditor } from './helpers'

async function openEditorMode(page: import('@playwright/test').Page, testId: string) {
  const target = page.getByTestId(testId)
  if (!(await target.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await target.click()
}

function makeFourTile32x32Png(): Buffer {
  const w = 32
  const h = 32
  const rgba = new Uint8ClampedArray(w * h * 4)
  const fillQuadrant = (qx: number, qy: number, r: number, g: number, b: number) => {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const px = qx * 16 + x
        const py = qy * 16 + y
        const off = (py * w + px) * 4
        rgba[off] = r
        rgba[off + 1] = g
        rgba[off + 2] = b
        rgba[off + 3] = 255
      }
    }
  }
  fillQuadrant(0, 0, 224, 68, 68) // red top-left (tile 0)
  fillQuadrant(1, 0, 56, 189, 120) // green top-right (tile 1)
  fillQuadrant(0, 1, 59, 130, 246) // blue bottom-left (tile 2)
  fillQuadrant(1, 1, 245, 158, 11) // amber bottom-right (tile 3)
  return Buffer.from(encodeRgbaPngBytes(rgba, w, h))
}

async function readCanvasCenterRgb(
  page: import('@playwright/test').Page,
  col: number,
  row: number,
  tileW = 16,
  tileH = 16,
  cols = 32,
  rows = 24,
): Promise<number[]> {
  const box = await page.getByTestId('tm-ws-canvas').boundingBox()
  if (!box) throw new Error('tm-ws-canvas missing bounding box')
  const fitted = fitContentView(box.width, box.height, cols * tileW, rows * tileH, 40)
  return page.getByTestId('tm-ws-canvas').evaluate(
    (el, args) => {
      const canvas = el as HTMLCanvasElement
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('2D ctx unavailable')
      const rect = canvas.getBoundingClientRect()
      const dpr = canvas.width / Math.max(1, rect.width)
      const cxCss = args.panX + (args.col + 0.5) * args.tileW * args.zoom
      const cyCss = args.panY + (args.row + 0.5) * args.tileH * args.zoom
      const bx = Math.max(0, Math.min(canvas.width - 1, Math.round(cxCss * dpr)))
      const by = Math.max(0, Math.min(canvas.height - 1, Math.round(cyCss * dpr)))
      return Array.from(ctx.getImageData(bx, by, 1, 1).data)
    },
    { col, row, tileW, tileH, zoom: fitted.zoom, panX: fitted.panX, panY: fitted.panY },
  )
}

async function cellClientPoint(
  page: import('@playwright/test').Page,
  col: number,
  row: number,
  tileW = 16,
  tileH = 16,
  cols = 32,
  rows = 24,
): Promise<{ x: number; y: number }> {
  const box = await page.getByTestId('tm-ws-canvas').boundingBox()
  if (!box) throw new Error('tm-ws-canvas missing bounding box')
  const fitted = fitContentView(box.width, box.height, cols * tileW, rows * tileH, 40)
  return {
    x: box.x + fitted.panX + (col + 0.5) * tileW * fitted.zoom,
    y: box.y + fitted.panY + (row + 0.5) * tileH * fitted.zoom,
  }
}

test.describe('Tileset & Tilemap dedicated workspaces', () => {
  test('full spritesheet slicing, metadata, multi-layer tilemap painting, transforms, export, and reload persistence', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    // Paint a pixel in 2D first to verify capture-from-2D + isolation
    await clickPixel(page, 4, 4)

    // Switch to Tileset Editor
    await openEditorMode(page, 'view-mode-tileset')
    await expect(page.getByTestId('ts-ws-root')).toBeVisible()
    await expect(page.getByTestId('editor-canvas')).toBeHidden()
    await expect(page.getByTestId('tile-ws-top-actions')).toBeVisible()

    // Capture from 2D canvas
    await page.getByTestId('ts-ws-from-2d-btn').click()
    await expect(page.getByTestId('ts-ws-set-item-0')).toBeVisible()

    // Import 32x32 4-tile spritesheet PNG
    const sheetPng = makeFourTile32x32Png()
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'terrain-sheet.png',
      mimeType: 'image/png',
      buffer: sheetPng,
    })

    // 4 tiles should be sliced at 16x16
    await expect(page.getByTestId('ts-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Switch preset to 32x32 -> 1 tile, then back to 16x16 -> 4 tiles
    await page.getByTestId('ts-ws-preset-32').click()
    await expect(page.getByTestId('ts-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(1)
    await page.getByTestId('ts-ws-preset-16').click()
    await expect(page.getByTestId('ts-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Edit metadata on first tile
    await page.getByTestId('ts-ws-tile-card-0').click()
    await page.getByTestId('ts-ws-tile-name-input').fill('lava_tile')
    await page.getByTestId('ts-ws-tile-collision-select').selectOption('full')
    await page.getByTestId('ts-ws-tile-tags-input').fill('solid, hazard')
    await page.getByTestId('ts-ws-save-props-btn').click()
    await expect(page.getByTestId('ts-ws-tile-card-0')).toContainText('lava_tile')

    // Export Tileset PNG + JSON downloads
    const tsDownloads: string[] = []
    page.on('download', (dl) => tsDownloads.push(dl.suggestedFilename()))
    await page.getByTestId('ts-ws-export-btn').click()
    await expect.poll(() => tsDownloads.length).toBeGreaterThanOrEqual(2)

    // Click Paint in Tilemap CTA
    await page.getByTestId('ts-ws-paint-tilemap-btn').click()
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await expect(page.getByTestId('tm-ws-canvas')).toBeVisible()

    // Fit map so cell coordinates are deterministic
    await page.getByTestId('tm-ws-fit').click()

    // Select red tile (index 0) and paint cells (1,1) -> (3,1)
    await page.getByTestId('tm-ws-tile-0').click()
    const p1 = await cellClientPoint(page, 1, 1)
    const p3 = await cellClientPoint(page, 3, 1)
    await page.mouse.move(p1.x, p1.y)
    await page.mouse.down()
    await page.mouse.move(p3.x, p3.y, { steps: 6 })
    await page.mouse.up()

    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 1))[0]).toBeGreaterThan(200)

    // Erase cell (2,1)
    await page.getByTestId('tm-ws-tool-eraser').click()
    await page.mouse.click(
      (await cellClientPoint(page, 2, 1)).x,
      (await cellClientPoint(page, 2, 1)).y,
    )
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 1))[0]).toBeLessThan(80)

    // Undo restores erased tile, Redo erases it again
    await page.getByTestId('tile-ws-undo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 1))[0]).toBeGreaterThan(200)
    await page.getByTestId('tile-ws-redo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 1))[0]).toBeLessThan(80)

    // Add second layer, paint green tile (index 1) with Rect Fill at (4,2)-(5,3), toggle visibility
    await page.getByTestId('tm-ws-add-layer').click()
    await expect(page.getByTestId('tm-ws-layer-list').locator('.tile-ws-layer-row')).toHaveCount(2)
    await page.getByTestId('tm-ws-tile-1').click()
    await page.getByTestId('tm-ws-flip-h').click()
    await page.getByTestId('tm-ws-rotate-90').click()
    await page.getByTestId('tm-ws-tool-rect').click()
    const rStart = await cellClientPoint(page, 4, 2)
    const rEnd = await cellClientPoint(page, 5, 3)
    await page.mouse.move(rStart.x, rStart.y)
    await page.mouse.down()
    await page.mouse.move(rEnd.x, rEnd.y, { steps: 4 })
    await page.mouse.up()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 3))[1]).toBeGreaterThan(150)

    // Marquee Select -> Copy -> Paste -> Move
    await page.getByTestId('tm-ws-tool-select').click()
    await page.mouse.move(rStart.x, rStart.y)
    await page.mouse.down()
    await page.mouse.move(rEnd.x, rEnd.y, { steps: 4 })
    await page.mouse.up()
    await expect(page.getByTestId('tm-ws-sel-bar')).toBeVisible()
    await page.getByTestId('tm-ws-copy-btn').click()
    await page.getByTestId('tm-ws-paste-btn').click()
    const pasteTarget = await cellClientPoint(page, 8, 2)
    await page.mouse.click(pasteTarget.x, pasteTarget.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 9, 3))[1]).toBeGreaterThan(150)

    // Export Tilemap PNG + JSON
    await page.getByTestId('tm-ws-export-png-btn').click()
    await page.getByTestId('tm-ws-export-json-btn').click()
    await expect
      .poll(() => tsDownloads.some((f) => f.endsWith('.png')) && tsDownloads.some((f) => f.endsWith('-tilemap.json')))
      .toBe(true)

    // Save project to IndexedDB Gallery before reload so autosave/recovery stays clean
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()

    // Reload page and confirm Tileset + Tilemap persisted cleanly
    await page.reload()
    await openEditorMode(page, 'view-mode-tilemap')
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await expect(page.getByTestId('tm-ws-layer-list').locator('.tile-ws-layer-row')).toHaveCount(2)
    await page.getByTestId('tm-ws-fit').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 9, 3))[1]).toBeGreaterThan(150)

    await openEditorMode(page, 'view-mode-tileset')
    await page.getByTestId('ts-ws-set-item-1').click()
    await expect(page.getByTestId('ts-ws-tile-card-0')).toContainText('lava_tile')
    await openEditorMode(page, 'view-mode-tilemap')
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    // Mobile responsive sanity check
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('tm-ws-tab-palette')).toBeVisible()
    await page.getByTestId('tm-ws-tab-palette').click()
    await expect(page.getByTestId('tm-ws-left')).toBeVisible()
    await page.getByTestId('tm-ws-tab-layers').click()
    await expect(page.getByTestId('tm-ws-right')).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)
    expect(overflow).toBe(false)

    expect(errors).toEqual([])
  })

  test('phase 3 terrain 4-edge rules, second-terrain refusal, and animated tile playback clock', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    await openEditorMode(page, 'view-mode-tileset')
    await expect(page.getByTestId('ts-ws-root')).toBeVisible()

    // Import 4-tile sheet: tile 0 = red, tile 1 = green, tile 2 = blue, tile 3 = amber
    const sheetPng = makeFourTile32x32Png()
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'phase3-sheet.png',
      mimeType: 'image/png',
      buffer: sheetPng,
    })
    await expect(page.getByTestId('ts-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Tile 0: isolated red terrain (no connections) named 'Grass'
    await page.getByTestId('ts-ws-tile-card-0').click()
    await page.getByTestId('ts-ws-terrain-enable').check()
    await page.getByTestId('ts-ws-terrain-name').fill('Grass')
    await page.getByTestId('ts-ws-save-props-btn').click()

    // Tile 1: East connection (Green) under 'Grass'
    await page.getByTestId('ts-ws-tile-card-1').click()
    await page.getByTestId('ts-ws-terrain-enable').check()
    // Trying a second terrain name 'Lava' is refused explicitly in UI
    await page.getByTestId('ts-ws-terrain-name').fill('Lava')
    await page.getByTestId('ts-ws-terrain-e').click()
    await page.getByTestId('ts-ws-save-props-btn').click()
    await expect(page.getByTestId('ts-ws-terrain-error')).toBeVisible()

    // Fix back to 'Grass' and save East tile
    await page.getByTestId('ts-ws-terrain-name').fill('Grass')
    await page.getByTestId('ts-ws-save-props-btn').click()
    await expect(page.getByTestId('ts-ws-terrain-error')).toBeHidden()

    // Tile 2: West connection (Blue) under 'Grass', plus 2-frame animation (Blue 50ms -> Amber 200ms)
    await page.getByTestId('ts-ws-tile-card-2').click()
    await page.getByTestId('ts-ws-terrain-enable').check()
    await page.getByTestId('ts-ws-terrain-name').fill('Grass')
    await page.getByTestId('ts-ws-terrain-w').click()
    await page.getByTestId('ts-ws-anim-add').click()
    await page.getByTestId('ts-ws-anim-add').click()
    const tile2Opt = await page.getByTestId('ts-ws-tile-card-2').getAttribute('data-tile-id')
    const tile3Opt = await page.getByTestId('ts-ws-tile-card-3').getAttribute('data-tile-id')
    expect(tile2Opt).toBeTruthy()
    expect(tile3Opt).toBeTruthy()
    await page.getByTestId('ts-ws-anim-tile-0').selectOption(tile2Opt!)
    await page.getByTestId('ts-ws-anim-dur-0').fill('40')
    await page.getByTestId('ts-ws-anim-tile-1').selectOption(tile3Opt!)
    await page.getByTestId('ts-ws-anim-dur-1').fill('400')
    await page.getByTestId('ts-ws-save-props-btn').click()

    // Go to Tilemap workspace and fit viewport
    await page.getByTestId('ts-ws-paint-tilemap-btn').click()
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await page.getByTestId('tm-ws-fit').click()

    // Paint with Terrain Brush at (2,2) -> isolated red (r > 200)
    await page.getByTestId('tm-ws-tool-terrain').click()
    const c22 = await cellClientPoint(page, 2, 2)
    await page.mouse.click(c22.x, c22.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[0]).toBeGreaterThan(200)

    // Paint East neighbor (3,2) -> (2,2) auto-switches to Green East (g > 160), (3,2) becomes Blue West (b > 200)
    const c32 = await cellClientPoint(page, 3, 2)
    await page.mouse.click(c32.x, c32.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[1]).toBeGreaterThan(160)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 3, 2))[2]).toBeGreaterThan(200)

    // Toggle animated tiles clock -> (3,2) advances from Blue (tile 2) to Amber (tile 3, r > 220, g > 140)
    await page.getByTestId('tm-ws-anim-play').click()
    await expect.poll(async () => {
      const rgb = await readCanvasCenterRgb(page, 3, 2)
      return rgb[0]! > 210 && rgb[1]! > 130
    }).toBe(true)

    expect(errors).toEqual([])
  })
})
