import { expect, test } from '@playwright/test'
import { encodeRgbaPngBytes } from '../src/editor/formats'
import { clickPixel, openEditor } from './helpers'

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
  return page.getByTestId('tm-ws-canvas').evaluate(
    (el, args) => {
      const canvas = el as HTMLCanvasElement
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('2D ctx unavailable')
      // Match fitMapToViewport centering logic inside tm-ws-canvas
      const rect = canvas.getBoundingClientRect()
      const dpr = canvas.width / Math.max(1, rect.width)
      const mapPxW = args.cols * args.tileW
      const mapPxH = args.rows * args.tileH
      const pad = 40
      const zoom = Math.max(
        1,
        Math.min(
          16,
          Math.floor(Math.min((rect.width - pad) / mapPxW, (rect.height - pad) / mapPxH)) || 1,
        ),
      )
      const panX = Math.round((rect.width - mapPxW * zoom) / 2)
      const panY = Math.round((rect.height - mapPxH * zoom) / 2)
      const cxCss = panX + (args.col + 0.5) * args.tileW * zoom
      const cyCss = panY + (args.row + 0.5) * args.tileH * zoom
      const bx = Math.max(0, Math.min(canvas.width - 1, Math.round(cxCss * dpr)))
      const by = Math.max(0, Math.min(canvas.height - 1, Math.round(cyCss * dpr)))
      return Array.from(ctx.getImageData(bx, by, 1, 1).data)
    },
    { col, row, tileW, tileH, cols, rows },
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
  const mapPxW = cols * tileW
  const mapPxH = rows * tileH
  const pad = 40
  const zoom = Math.max(
    1,
    Math.min(16, Math.floor(Math.min((box.width - pad) / mapPxW, (box.height - pad) / mapPxH)) || 1),
  )
  const panX = Math.round((box.width - mapPxW * zoom) / 2)
  const panY = Math.round((box.height - mapPxH * zoom) / 2)
  return {
    x: box.x + panX + (col + 0.5) * tileW * zoom,
    y: box.y + panY + (row + 0.5) * tileH * zoom,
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
    await page.getByTestId('view-mode-tileset').click()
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
    await expect(page.getByTestId('view-mode-tilemap')).toBeVisible()
    await page.getByTestId('view-mode-tilemap').click()
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await expect(page.getByTestId('tm-ws-layer-list').locator('.tile-ws-layer-row')).toHaveCount(2)
    await page.getByTestId('tm-ws-fit').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 9, 3))[1]).toBeGreaterThan(150)

    await page.getByTestId('view-mode-tileset').click()
    await page.getByTestId('ts-ws-set-item-1').click()
    await expect(page.getByTestId('ts-ws-tile-card-0')).toContainText('lava_tile')
    await page.getByTestId('view-mode-tilemap').click()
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
})
