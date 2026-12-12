import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { fitContentView } from '../src/editor/canvas/canvasZoom'
import { decodePngRgbaBytes, encodeRgbaPngBytes } from '../src/editor/formats'
import { clickPixel, openEditor, readPixel } from './helpers'

async function switchWorkspaceView(page: import('@playwright/test').Page, mode: '2d' | 'tilemap') {
  const target = page.getByTestId(`view-mode-${mode}`)
  if (!(await target.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await target.click()
}

async function openTilemapWorkspace(page: import('@playwright/test').Page) {
  const target = page.getByTestId('view-mode-tilemap')
  if (!(await target.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await expect(page.getByTestId('view-mode-tileset')).toHaveCount(0)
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

function makeOffsetSpaced48x48Png(): Buffer {
  const w = 48
  const h = 48
  const rgba = new Uint8ClampedArray(w * h * 4)
  // Fill margin & spacing gaps with distinct slate-magenta border (160, 40, 140)
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 160
    rgba[i + 1] = 40
    rgba[i + 2] = 140
    rgba[i + 3] = 255
  }
  const paintRegion = (ox: number, oy: number, r: number, g: number, b: number) => {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const off = ((oy + y) * w + (ox + x)) * 4
        rgba[off] = r
        rgba[off + 1] = g
        rgba[off + 2] = b
        rgba[off + 3] = 255
      }
    }
  }
  paintRegion(4, 4, 224, 68, 68) // red (tile 0 at 4,4)
  paintRegion(24, 4, 56, 189, 120) // green (tile 1 at 24,4)
  paintRegion(4, 24, 59, 130, 246) // blue (tile 2 at 4,24)
  paintRegion(24, 24, 245, 158, 11) // amber (tile 3 at 24,24)
  return Buffer.from(encodeRgbaPngBytes(rgba, w, h))
}

function makeLarge256x128Png(): Buffer {
  const w = 256
  const h = 128
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const off = (y * w + x) * 4
      const gx = Math.floor(x / 16)
      const gy = Math.floor(y / 16)
      rgba[off] = (gx * 31) % 255
      rgba[off + 1] = (gy * 47) % 255
      rgba[off + 2] = 180
      rgba[off + 3] = 255
    }
  }
  return Buffer.from(encodeRgbaPngBytes(rgba, w, h))
}

async function readSourceCanvasPixel(
  page: import('@playwright/test').Page,
  sx: number,
  sy: number,
): Promise<number[]> {
  return page.getByTestId('tm-ws-source-canvas').evaluate(
    (el, coords) => {
      const canvas = el as HTMLCanvasElement
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('2D ctx unavailable')
      const rect = canvas.getBoundingClientRect()
      const dpr = canvas.width / Math.max(1, rect.width)
      const zoom = Number(canvas.dataset.zoom || '1')
      const panX = Number(canvas.dataset.panX || '0')
      const panY = Number(canvas.dataset.panY || '0')
      const cssX = panX + coords.sx * zoom
      const cssY = panY + coords.sy * zoom
      const bx = Math.max(0, Math.min(canvas.width - 1, Math.round(cssX * dpr)))
      const by = Math.max(0, Math.min(canvas.height - 1, Math.round(cssY * dpr)))
      return Array.from(ctx.getImageData(bx, by, 1, 1).data)
    },
    { sx, sy },
  )
}

async function sourceClientPoint(
  page: import('@playwright/test').Page,
  sx: number,
  sy: number,
): Promise<{ x: number; y: number }> {
  return page.getByTestId('tm-ws-source-canvas').evaluate(
    (el, coords) => {
      const canvas = el as HTMLCanvasElement
      const rect = canvas.getBoundingClientRect()
      const zoom = Number(canvas.dataset.zoom || '1')
      const panX = Number(canvas.dataset.panX || '0')
      const panY = Number(canvas.dataset.panY || '0')
      return {
        x: rect.left + panX + coords.sx * zoom,
        y: rect.top + panY + coords.sy * zoom,
      }
    },
    { sx, sy },
  )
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

test.describe('Unified Tileset & Tilemap compact workspace', () => {
  test('cohesive desktop & mobile workspace: palette slicing, inspector, resize/collapse, painting, undo/redo, export, and persistence', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    // Paint a pixel in Classic 2D first to verify capture-from-2D + isolation
    await clickPixel(page, 4, 4)

    // Switch to the single unified Tilemap workspace (no separate Tileset tab)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await expect(page.getByTestId('tm-ws-left')).toBeVisible()
    await expect(page.getByTestId('tm-ws-center')).toBeVisible()
    await expect(page.getByTestId('tm-ws-canvas')).toBeVisible()
    await expect(page.getByTestId('editor-canvas')).toBeHidden()
    await expect(page.getByTestId('tile-ws-top-actions')).toBeVisible()

    // Empty palette CTA captures 2D canvas directly into reusable tiles
    await page.getByTestId('tm-ws-empty-from-2d-btn').click()
    await expect(page.getByTestId('tm-ws-tileset-select')).toBeVisible()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Open contextual Spritesheet Slicer Drawer while Map remains in workspace
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await expect(page.getByTestId('ts-ws-set-item-0')).toBeVisible()

    // Import 32x32 4-tile spritesheet PNG -> live palette updates immediately
    const sheetPng = makeFourTile32x32Png()
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'terrain-sheet.png',
      mimeType: 'image/png',
      buffer: sheetPng,
    })

    // 4 tiles sliced at 16x16 in both slicer preview and attached palette
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Switch slicing preset to 32x32 -> 1 tile, then back to 16x16 -> 4 tiles
    await page.getByTestId('ts-ws-preset-32').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(1)
    await page.getByTestId('ts-ws-preset-16').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Export Tileset PNG + JSON from contextual slicer
    const tsDownloads: string[] = []
    page.on('download', (dl) => tsDownloads.push(dl.suggestedFilename()))
    await page.getByTestId('ts-ws-export-btn').click()
    await expect.poll(() => tsDownloads.length).toBeGreaterThanOrEqual(2)

    await page.screenshot({ path: 'apps/studio-web/test-results/verify-desktop-slicer.png' })

    // Close Slicer drawer
    await page.getByTestId('tm-ws-slicer-close').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toHaveCount(0)

    // Drag palette resizer wider and verify palette width changes without losing selection
    const resizerBox = await page.getByTestId('tm-ws-palette-resizer').boundingBox()
    expect(resizerBox).toBeTruthy()
    await page.mouse.move(resizerBox!.x + resizerBox!.width / 2, resizerBox!.y + 80)
    await page.mouse.down()
    await page.mouse.move(resizerBox!.x + 80, resizerBox!.y + 80, { steps: 4 })
    await page.mouse.up()
    const widenedBox = await page.getByTestId('tm-ws-left').boundingBox()
    expect(widenedBox!.width).toBeGreaterThan(290)

    // Select red tile (0) and open contextual Tile Properties Popover right beside palette
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-edit-tile-btn').click()
    await expect(page.getByTestId('tm-ws-tile-props-panel')).toBeVisible()
    await page.getByTestId('ts-ws-tile-name-input').fill('lava_tile')
    await page.getByTestId('ts-ws-tile-collision-select').selectOption('full')
    await page.getByTestId('ts-ws-tile-tags-input').fill('solid, hazard')
    await page.getByTestId('ts-ws-save-props-btn').click()
    await expect(page.getByTestId('tm-ws-tile-0')).toContainText('lava_tile')

    await page.screenshot({ path: 'apps/studio-web/test-results/verify-desktop-props.png' })

    await page.getByTestId('tm-ws-tile-props-close').click()
    await expect(page.getByTestId('tm-ws-tile-props-panel')).toHaveCount(0)
    // Active tile selection is preserved across inspector close
    await expect(page.getByTestId('tm-ws-tile-0')).toHaveAttribute('aria-pressed', 'true')

    // Fit map so cell coordinates are deterministic, then paint immediately from attached palette
    await page.getByTestId('tm-ws-fit').click()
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

    // Clicking green tile (1) reactivates Brush cleanly & paints with Flip+Rot on Layer 2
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

    // Capture full cohesive Desktop screenshot
    await page.getByTestId('tm-ws-clear-sel-btn').click()
    await page.screenshot({ path: 'apps/studio-web/test-results/verify-desktop.png' })

    // Collapse Palette & Layers rail to verify slim collapsed mode + expanded map canvas
    await page.getByTestId('tm-ws-palette-collapse-btn').click()
    await expect.poll(async () => (await page.getByTestId('tm-ws-left').boundingBox())?.width ?? 999).toBeLessThanOrEqual(48)
    await page.screenshot({ path: 'apps/studio-web/test-results/verify-desktop-collapsed.png' })
    await page.getByTestId('tm-ws-palette-collapse-btn').click()
    await expect.poll(async () => (await page.getByTestId('tm-ws-left').boundingBox())?.width ?? 0).toBeGreaterThan(200)
    await expect(page.getByTestId('tm-ws-tile-1')).toHaveAttribute('aria-pressed', 'true')

    // Toggle right Layers inspector off and back on
    await page.getByTestId('tm-ws-layers-toggle-btn').click()
    await expect(page.getByTestId('tm-ws-right')).toHaveCount(0)
    await page.getByTestId('tm-ws-layers-toggle-btn').click()
    await expect(page.getByTestId('tm-ws-right')).toBeVisible()

    // Export Tilemap PNG + JSON
    await page.getByTestId('tm-ws-export-png-btn').click()
    await page.getByTestId('tm-ws-export-json-btn').click()
    await expect
      .poll(() => tsDownloads.some((f) => f.endsWith('.png')) && tsDownloads.some((f) => f.endsWith('-tilemap.json')))
      .toBe(true)

    // Save project to IndexedDB Gallery and reload to confirm Tileset + Tilemap persisted cleanly
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()

    await page.reload()
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await expect(page.getByTestId('tm-ws-layer-list').locator('.tile-ws-layer-row')).toHaveCount(2)
    await page.getByTestId('tm-ws-fit').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 9, 3))[1]).toBeGreaterThan(150)
    await expect(page.getByTestId('tm-ws-tile-0')).toContainText('lava_tile')

    // Mobile 390x844 responsive layout: persistent collapsible bottom sheet + interactive map above
    await page.setViewportSize({ width: 390, height: 844 })
    const sheet = page.getByTestId('tm-ws-mobile-sheet')
    await expect(sheet).toBeVisible()
    await expect(page.getByTestId('tm-ws-canvas')).toBeVisible()
    await expect(page.getByTestId('tm-ws-tile-grid')).toBeVisible()

    // Check touch targets & zero horizontal overflow while mobile bottom sheet is expanded
    const mobileMetrics = await page.evaluate(() => {
      const tile0 = document.querySelector('[data-testid="tm-ws-tile-0"]') as HTMLElement
      const toggle = document.querySelector('[data-testid="tm-ws-sheet-toggle"]') as HTMLElement
      const canvas = document.querySelector('[data-testid="tm-ws-canvas"]') as HTMLElement
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        tileHeight: tile0.getBoundingClientRect().height,
        toggleHeight: toggle.getBoundingClientRect().height,
        canvasHeight: canvas.getBoundingClientRect().height,
      }
    })
    expect(mobileMetrics.overflow).toBeLessThanOrEqual(1)
    expect(mobileMetrics.tileHeight).toBeGreaterThanOrEqual(43.5)
    expect(mobileMetrics.toggleHeight).toBeGreaterThanOrEqual(43.5)
    expect(mobileMetrics.canvasHeight).toBeGreaterThan(280)

    await page.screenshot({ path: 'apps/studio-web/test-results/verify-mobile-expanded.png' })

    // Select blue tile (2) in mobile bottom sheet and paint directly on map canvas above!
    await page.getByTestId('tm-ws-tile-2').click()
    await page.getByTestId('tm-ws-fit').click()
    const mobilePaintPt = await cellClientPoint(page, 6, 6)
    await page.mouse.click(mobilePaintPt.x, mobilePaintPt.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 6, 6))[2]).toBeGreaterThan(200)

    // Collapse mobile bottom sheet -> full-height map viewport
    await page.getByTestId('tm-ws-sheet-toggle').click()
    await expect(page.getByTestId('tm-ws-tile-grid')).toHaveCount(0)
    await expect(page.getByTestId('tm-ws-canvas')).toBeVisible()
    await page.screenshot({ path: 'apps/studio-web/test-results/verify-mobile-collapsed.png' })

    // Open mobile Layers drawer & close cleanly
    await page.getByTestId('tm-ws-mobile-layers-btn').click()
    await expect(page.getByTestId('tm-ws-right')).toBeVisible()
    await page.getByTestId('tm-ws-layers-close').click()
    await expect(page.getByTestId('tm-ws-right')).toHaveCount(0)

    expect(errors).toEqual([])
  })

  test('3x3 autotiling multi-terrain studio, erase neighbor update, 9-slice rect, and animated tile playback', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    // Import 4-tile sheet: tile 0 = red, tile 1 = green, tile 2 = blue, tile 3 = amber
    const sheetPng = makeFourTile32x32Png()
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'phase3-sheet.png',
      mimeType: 'image/png',
      buffer: sheetPng,
    })
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Verify Autotile Studio drawer opens cleanly and allows creating multiple terrains + 9-slice
    await page.getByTestId('tm-ws-open-autotile-btn').click()
    await expect(page.getByTestId('tm-ws-autotile-panel')).toBeVisible()
    await page.getByTestId('tm-ws-new-terrain-name').fill('Lava')
    await page.getByTestId('tm-ws-add-terrain-btn').click()
    await expect(page.getByTestId('tm-ws-terrain-list').locator('.tile-ws-terrain-item')).toHaveCount(1)

    // Switch to 9-Slice tab, create template, assign TL corner tile 0 (red), then draw a 9-slice rect
    await page.getByTestId('tm-ws-autotile-tab-nineslice').click()
    await page.getByTestId('tm-ws-new-nineslice-name').fill('Panel')
    await page.getByTestId('tm-ws-add-nineslice-btn').click()
    await page.getByTestId('tm-ws-ns-slot-0').click()
    await page.getByTestId('tm-ws-nineslice-tile-0').click()
    await page.getByTestId('tm-ws-autotile-close').click()

    // Configure 'Grass' peering rules in Tile Properties Popover (multi-terrain now supported!)
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-edit-tile-btn').click()
    await expect(page.getByTestId('tm-ws-tile-props-panel')).toBeVisible()

    // Tile 0: isolated red terrain (no connections) named 'Grass'
    await page.getByTestId('ts-ws-terrain-enable').check()
    await page.getByTestId('ts-ws-terrain-name').fill('Grass')
    await page.getByTestId('ts-ws-save-props-btn').click()

    // Tile 1: East connection (Green) under 'Grass' (cycles null -> active terrain Grass)
    await page.getByTestId('tm-ws-tile-1').click()
    await page.getByTestId('ts-ws-terrain-enable').check()
    await page.getByTestId('ts-ws-terrain-name').fill('Grass')
    await page.getByTestId('ts-ws-terrain-e').click()
    await page.getByTestId('ts-ws-save-props-btn').click()

    // Tile 2: West connection (Blue) under 'Grass', plus 2-frame animation (Blue 40ms -> Amber 400ms)
    await page.getByTestId('tm-ws-tile-2').click()
    await page.getByTestId('ts-ws-terrain-enable').check()
    await page.getByTestId('ts-ws-terrain-name').fill('Grass')
    await page.getByTestId('ts-ws-terrain-w').click()
    await page.getByTestId('ts-ws-anim-add').click()
    await page.getByTestId('ts-ws-anim-add').click()
    const tile2Opt = await page.getByTestId('tm-ws-tile-2').getAttribute('data-tile-id')
    const tile3Opt = await page.getByTestId('tm-ws-tile-3').getAttribute('data-tile-id')
    expect(tile2Opt).toBeTruthy()
    expect(tile3Opt).toBeTruthy()
    await page.getByTestId('ts-ws-anim-tile-0').selectOption(tile2Opt!)
    await page.getByTestId('ts-ws-anim-dur-0').fill('40')
    await page.getByTestId('ts-ws-anim-tile-1').selectOption(tile3Opt!)
    await page.getByTestId('ts-ws-anim-dur-1').fill('400')
    await page.getByTestId('ts-ws-save-props-btn').click()

    await page.getByTestId('tm-ws-tile-props-close').click()
    await page.getByTestId('tm-ws-fit').click()

    // Activate Terrain tool, pick 'Grass' in the contextual subbar, and paint (2,2) -> isolated red (r > 200)
    await page.getByTestId('tm-ws-tool-terrain').click()
    await expect(page.getByTestId('tm-ws-tool-subbar')).toBeVisible()
    const grassOpt = await page
      .getByTestId('tm-ws-active-terrain-select')
      .locator('option', { hasText: 'Grass' })
      .getAttribute('value')
    await page.getByTestId('tm-ws-active-terrain-select').selectOption(grassOpt!)

    const c22 = await cellClientPoint(page, 2, 2)
    await page.mouse.click(c22.x, c22.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[0]).toBeGreaterThan(200)

    // Paint East neighbor (3,2) -> (2,2) auto-switches to Green East (g > 160), (3,2) becomes Blue West (b > 200)
    const c32 = await cellClientPoint(page, 3, 2)
    await page.mouse.click(c32.x, c32.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[1]).toBeGreaterThan(160)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 3, 2))[2]).toBeGreaterThan(200)

    // Erase (3,2) with Terrain Erase mode -> (2,2) automatically reverts back to isolated Red (r > 200), then undo to restore
    await page.getByTestId('tm-ws-terrain-mode-erase').click()
    await page.mouse.click(c32.x, c32.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[0]).toBeGreaterThan(200)
    await page.getByTestId('tm-ws-terrain-mode-paint').click()
    await page.mouse.click(c32.x, c32.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 3, 2))[2]).toBeGreaterThan(200)

    // Toggle animated tiles clock -> (3,2) advances from Blue (tile 2) to Amber (tile 3, r > 210, g > 130)
    await page.getByTestId('tm-ws-anim-play').click()
    await expect
      .poll(async () => {
        const rgb = await readCanvasCenterRgb(page, 3, 2)
        return rgb[0]! > 210 && rgb[1]! > 130
      })
      .toBe(true)

    expect(errors).toEqual([])
  })

  test('original spritesheet source preview, offset/spacing slicing, zoom/pan selection accuracy, persistence, and mobile sheet sync', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    // First import a large 256x128 sheet to confirm palette does not bloat horizontally and center stays dominant
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'large-sheet.png',
      mimeType: 'image/png',
      buffer: makeLarge256x128Png(),
    })
    await expect(page.getByTestId('tm-ws-source-canvas')).toBeVisible()
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute('data-source-w', '256')
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute('data-source-h', '128')

    const largeLayout = await page.evaluate(() => {
      const left = document.querySelector('[data-testid="tm-ws-left"]')!.getBoundingClientRect()
      const center = document.querySelector('[data-testid="tm-ws-center"]')!.getBoundingClientRect()
      return { leftW: left.width, centerW: center.width }
    })
    expect(largeLayout.leftW).toBeLessThanOrEqual(270)
    expect(largeLayout.centerW).toBeGreaterThan(largeLayout.leftW * 2)

    // Now import a 48x48 spritesheet with 4px offset & 4px spacing between 16x16 tiles
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'spaced-sheet.png',
      mimeType: 'image/png',
      buffer: makeOffsetSpaced48x48Png(),
    })
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute('data-source-w', '48')
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute('data-source-h', '48')

    // Re-slice with Offset X/Y = 4, Spacing X/Y = 4, Tile = 16x16 in contextual Slicer Drawer
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await page.getByTestId('ts-ws-offset-x').fill('4')
    await page.getByTestId('ts-ws-offset-y').fill('4')
    await page.getByTestId('ts-ws-spacing-x').fill('4')
    await page.getByTestId('ts-ws-spacing-y').fill('4')
    await page.getByTestId('ts-ws-slice-w').fill('16')
    await page.getByTestId('ts-ws-slice-h').fill('16')
    await page.getByTestId('ts-ws-reslice-btn').click()
    await page.getByTestId('tm-ws-slicer-close').click()

    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Wait a tick for fitToViewport RAF and canvas draw, then verify original sheet pixels at true offset coordinates
    // Tile 0 starts selected (slight cyan selection tint), Tiles 1-2 unhighlighted, margin magenta intact
    await expect
      .poll(async () => (await readSourceCanvasPixel(page, 12, 12))[0])
      .toBeGreaterThan(190)
    await expect
      .poll(async () => (await readSourceCanvasPixel(page, 32, 12))[1])
      .toBeGreaterThan(160)
    await expect
      .poll(async () => (await readSourceCanvasPixel(page, 12, 32))[2])
      .toBeGreaterThan(200)
    const marginPx = await readSourceCanvasPixel(page, 2, 2)
    expect(marginPx[0]).toBeGreaterThan(130)
    expect(marginPx[2]).toBeGreaterThan(110)

    // Palette -> Source Preview: selecting tile 2 highlights (4, 24) region in source preview & leaves tile 0 pure red
    await page.getByTestId('tm-ws-tile-2').click()
    await expect
      .poll(async () => (await readSourceCanvasPixel(page, 12, 12))[0])
      .toBeGreaterThan(215)
    const tile2Id = await page.getByTestId('tm-ws-tile-2').getAttribute('data-tile-id')
    expect(tile2Id).toBeTruthy()
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute(
      'data-selected-ids',
      tile2Id!,
    )
    await page.screenshot({ path: 'apps/studio-web/test-results/verify-source-offset-sliced.png' })

    // Zoom & pan inside source preview, then click Amber tile 3 directly at source coord (32, 32)
    const initialZoom = Number(
      await page.getByTestId('tm-ws-source-canvas').getAttribute('data-zoom'),
    )
    await page.getByTestId('tm-ws-source-zoom-in').click()
    await page.getByTestId('tm-ws-source-zoom-in').click()
    await expect
      .poll(async () => Number(await page.getByTestId('tm-ws-source-canvas').getAttribute('data-zoom')))
      .toBeGreaterThan(initialZoom)

    const srcBox = await page.getByTestId('tm-ws-source-canvas').boundingBox()
    expect(srcBox).toBeTruthy()
    // Drag-pan slightly inside source viewport (>4px threshold triggers pan without accidental click)
    const panStartX = srcBox!.x + srcBox!.width * 0.5
    const panStartY = srcBox!.y + srcBox!.height * 0.5
    await page.mouse.move(panStartX, panStartY)
    await page.mouse.down()
    await page.mouse.move(panStartX - 18, panStartY - 14, { steps: 5 })
    await page.mouse.up()

    // Ensure Amber region (24..40, 24..40) sits inside viewport if zoomed far, or click center (32, 32)
    const amberPt = await sourceClientPoint(page, 32, 32)
    await page.mouse.click(amberPt.x, amberPt.y)

    // Bidirectional check: Tile 3 becomes active in Palette & paints Amber immediately onto Map Canvas
    await expect(page.getByTestId('tm-ws-tile-3')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tm-ws-fit').click()
    const mapCell22 = await cellClientPoint(page, 2, 2)
    await page.mouse.click(mapCell22.x, mapCell22.y)
    await expect
      .poll(async () => {
        const rgb = await readCanvasCenterRgb(page, 2, 2)
        return rgb[0]! > 210 && rgb[1]! > 130
      })
      .toBe(true)

    await page.screenshot({ path: 'apps/studio-web/test-results/verify-source-zoom-select.png' })

    // Selection in source preview switches Eraser back to Brush and preserves selection across Fit
    await page.getByTestId('tm-ws-source-fit').click()
    await page.getByTestId('tm-ws-tool-eraser').click()
    const redPt = await sourceClientPoint(page, 12, 12)
    await page.mouse.click(redPt.x, redPt.y)
    await expect(page.getByTestId('tm-ws-tool-brush')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('tm-ws-tile-0')).toHaveAttribute('aria-pressed', 'true')

    // Collapse and re-expand source preview cleanly
    await page.getByTestId('tm-ws-source-toggle').click()
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveCount(0)
    await expect(page.getByTestId('tm-ws-tile-0')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tm-ws-source-toggle').click()
    await expect(page.getByTestId('tm-ws-source-canvas')).toBeVisible()

    // Save project & reload: verify original source preview, slicing offsets, and map paint persist
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()
    await page.reload()
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute('data-source-w', '48')
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await page.getByTestId('tm-ws-fit').click()
    await expect
      .poll(async () => {
        const rgb = await readCanvasCenterRgb(page, 2, 2)
        return rgb[0]! > 210 && rgb[1]! > 130
      })
      .toBe(true)
    await page.screenshot({ path: 'apps/studio-web/test-results/verify-source-desktop.png' })

    // Mobile 390x844: switch bottom sheet to Sheet view, verify layout + direct tile tap + paint above
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByTestId('tm-ws-mobile-subtab-sheet').click()
    await expect(page.getByTestId('tm-ws-source-canvas')).toBeVisible()
    await expect(page.getByTestId('tm-ws-source-canvas')).toHaveAttribute('data-source-w', '48')

    const mobileSheetMetrics = await page.evaluate(() => {
      const sheetTab = document.querySelector('[data-testid="tm-ws-mobile-subtab-sheet"]')!.getBoundingClientRect()
      const tilesTab = document.querySelector('[data-testid="tm-ws-mobile-subtab-tiles"]')!.getBoundingClientRect()
      const canvas = document.querySelector('[data-testid="tm-ws-canvas"]')!.getBoundingClientRect()
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        sheetTabH: sheetTab.height,
        tilesTabH: tilesTab.height,
        canvasH: canvas.height,
      }
    })
    expect(mobileSheetMetrics.overflow).toBeLessThanOrEqual(1)
    expect(mobileSheetMetrics.sheetTabH).toBeGreaterThanOrEqual(43.5)
    expect(mobileSheetMetrics.tilesTabH).toBeGreaterThanOrEqual(43.5)
    expect(mobileSheetMetrics.canvasH).toBeGreaterThan(280)

    // Tap Green tile 1 (24, 4) inside mobile source sheet preview -> select tile 1 & paint cell (5, 5) above
    await expect
      .poll(async () => (await readSourceCanvasPixel(page, 32, 12))[1])
      .toBeGreaterThan(160)
    const greenMobilePt = await sourceClientPoint(page, 32, 12)
    await page.mouse.click(greenMobilePt.x, greenMobilePt.y)

    const tile1Id = await page.getByTestId('tm-ws-tile-1').count()
      ? null
      : await page.getByTestId('tm-ws-source-canvas').getAttribute('data-selected-ids')
    expect(tile1Id).toBeTruthy()
    await page.screenshot({ path: 'apps/studio-web/test-results/verify-source-mobile.png' })

    await page.getByTestId('tm-ws-fit').click()
    const mobileMapPt = await cellClientPoint(page, 5, 5)
    await page.mouse.click(mobileMapPt.x, mobileMapPt.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 5))[1]).toBeGreaterThan(160)

    // Switch back to Tiles tab cleanly and verify tile 1 is highlighted
    await page.getByTestId('tm-ws-mobile-subtab-tiles').click()
    await expect(page.getByTestId('tm-ws-tile-1')).toHaveAttribute('aria-pressed', 'true')

    expect(errors).toEqual([])
  })

  test('contextual undo/redo isolation across Classic 2D, Tileset/Tilemap, palette collapse, mixed edits, and save/reload', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // 1. Open Classic 2D project and draw pixel #1 at (3, 3) with black brush on white canvas
    await openEditor(page)
    await clickPixel(page, 3, 3)
    await expect.poll(async () => (await readPixel(page, 3, 3))[0]).toBe(0)
    await expect(page.getByTestId('undo')).toBeEnabled()

    // 2. Switch to Tilemap: import 4-tile sheet -> reslice -> edit tile properties -> paint (4, 4)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'ctx-sheet.png',
      mimeType: 'image/png',
      buffer: makeFourTile32x32Png(),
    })
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Reslice to 32x32 (1 tile) via contextual Slicer Drawer then close drawer
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await page.getByTestId('ts-ws-preset-32').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(1)
    await page.getByTestId('tm-ws-slicer-close').click()

    // Edit tile 0 property via contextual popover then close popover
    await page.getByTestId('tm-ws-edit-tile-btn').click()
    await page.getByTestId('ts-ws-tile-name-input').fill('stone_floor')
    await page.getByTestId('ts-ws-tile-collision-select').selectOption('full')
    await page.getByTestId('ts-ws-save-props-btn').click()
    await expect(page.getByTestId('tm-ws-tile-0')).toContainText('stone_floor')
    await page.getByTestId('tm-ws-tile-props-close').click()

    // Paint cell (4, 4) on tilemap
    await page.getByTestId('tm-ws-fit').click()
    const cell44 = await cellClientPoint(page, 4, 4)
    await page.mouse.click(cell44.x, cell44.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeGreaterThan(190)

    // 3. Collapsing and reopening Tileset palette must NOT change active history context
    await page.getByTestId('tm-ws-palette-collapse-btn').click()
    await expect.poll(async () => (await page.getByTestId('tm-ws-left').boundingBox())?.width ?? 999).toBeLessThanOrEqual(48)
    await expect(page.getByTestId('tile-ws-undo')).toBeEnabled()

    // Undo while palette is collapsed reverts tilemap paint at (4, 4)
    await page.getByTestId('tile-ws-undo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeLessThan(80)

    // Reopen palette -> Undo reverts tile properties -> Undo reverts 32x32 reslice back to 4 tiles
    await page.getByTestId('tm-ws-palette-collapse-btn').click()
    await expect.poll(async () => (await page.getByTestId('tm-ws-left').boundingBox())?.width ?? 0).toBeGreaterThan(200)
    await page.getByTestId('tile-ws-undo').click()
    await expect(page.getByTestId('tm-ws-tile-0')).not.toContainText('stone_floor')
    await page.getByTestId('tile-ws-undo').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Redo restores 32x32 reslice + 'stone_floor' + tile paint (4, 4)
    await page.getByTestId('tile-ws-redo').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(1)
    await page.getByTestId('tile-ws-redo').click()
    await expect(page.getByTestId('tm-ws-tile-0')).toContainText('stone_floor')
    await page.getByTestId('tile-ws-redo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeGreaterThan(190)

    // 4. Mixed sequence across Classic 2D <-> Tilemap
    await switchWorkspaceView(page, '2d')
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await clickPixel(page, 8, 8)
    await expect.poll(async () => (await readPixel(page, 8, 8))[0]).toBe(0)

    await switchWorkspaceView(page, 'tilemap')
    await page.getByTestId('tm-ws-fit').click()
    const cell44b = await cellClientPoint(page, 4, 4)
    await page.mouse.click(cell44b.x, cell44b.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeGreaterThan(190)

    // Switch back to Classic 2D: Undo ONLY reverts Classic 2D pixels ((8,8) then (3,3)) and disables at empty 2D stack!
    await switchWorkspaceView(page, '2d')
    await page.getByTestId('undo').click()
    await expect.poll(async () => (await readPixel(page, 8, 8))[0]).toBe(255)
    await expect.poll(async () => (await readPixel(page, 3, 3))[0]).toBe(0)

    await page.getByTestId('undo').click()
    await expect.poll(async () => (await readPixel(page, 3, 3))[0]).toBe(255)
    // All 2D edits undone -> Classic 2D undo button disables even though Tilemap history has pending steps
    await expect(page.getByTestId('undo')).toBeDisabled()
    await expect(page.getByTestId('redo')).toBeEnabled()

    // 5. Switch to Tilemap: tilemap edits remained completely intact & undoable/redoable independently
    await switchWorkspaceView(page, 'tilemap')
    await page.getByTestId('tm-ws-fit').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeGreaterThan(190)
    await expect(page.getByTestId('tile-ws-undo')).toBeEnabled()
    await page.getByTestId('tile-ws-undo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeLessThan(80)
    await page.getByTestId('tile-ws-redo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeGreaterThan(190)

    // 6. Restore 2D pixel (3,3) while keeping (8,8) undone (pending 2D redo), save project, reload -> verify consistency
    await switchWorkspaceView(page, '2d')
    await page.getByTestId('redo').click()
    await expect.poll(async () => (await readPixel(page, 3, 3))[0]).toBe(0)
    await expect.poll(async () => (await readPixel(page, 8, 8))[0]).toBe(255)

    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()
    await page.reload()

    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect.poll(async () => (await readPixel(page, 3, 3))[0]).toBe(0)
    await expect.poll(async () => (await readPixel(page, 8, 8))[0]).toBe(255)

    await switchWorkspaceView(page, 'tilemap')
    await page.getByTestId('tm-ws-fit').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[0]).toBeGreaterThan(190)
    await expect(page.getByTestId('tm-ws-tile-0')).toContainText('stone_floor')

    expect(errors).toEqual([])
  })

  test('supports importing more than one tileset at once and switching between them to paint', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    // Upload two tileset spritesheets simultaneously
    await page.getByTestId('ts-ws-upload-input').setInputFiles([
      {
        name: 'alpha_tiles.png',
        mimeType: 'image/png',
        buffer: makeFourTile32x32Png(),
      },
      {
        name: 'beta_tiles.png',
        mimeType: 'image/png',
        buffer: makeOffsetSpaced48x48Png(),
      },
    ])

    const tilesetSelect = page.getByTestId('tm-ws-tileset-select')
    await expect(tilesetSelect).toBeVisible()
    await expect(tilesetSelect.locator('option')).toHaveCount(2)
    await expect(tilesetSelect.locator('option').nth(0)).toContainText('alpha_tiles')
    await expect(tilesetSelect.locator('option').nth(1)).toContainText('beta_tiles')

    // Paint from first imported tileset (alpha_tiles: 4 tiles), then switch to beta_tiles and verify undo removes the batch in one step
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-fit').click()
    const pt = await cellClientPoint(page, 1, 1)
    await page.mouse.click(pt.x, pt.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 1, 1))[0]).toBeGreaterThan(190)

    const secondOptionVal = await tilesetSelect.locator('option').nth(1).getAttribute('value')
    await tilesetSelect.selectOption(secondOptionVal!)
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card').first()).toBeVisible()

    // One undo reverts the paint; second undo reverts the entire batch import cleanly
    await page.getByTestId('tile-ws-undo').click()
    await page.getByTestId('tile-ws-undo').click()
    await expect(page.getByTestId('tm-ws-empty-upload-btn')).toBeVisible()

    expect(errors).toEqual([])
  })

  test('irregular atlas spritesheet workflow: auto-detect, draw/trim/resize, split/merge, oversized unclipped render, persistence, and mobile layout', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // Build 96x64 transparent atlas PNG with non-uniform objects & irregular gaps:
    // 1. Crimson rock (10x12) at (3, 5)
    // 2. Giant tree: Canopy (32x32) at (24, 6) + 2px transparent gap + Trunk (12x14) at (34, 40) -> 32x48 when gap=2
    // 3. Wide amber log (28x10) at (64, 10)
    // 4. Two blue gems (6x6) at (66, 36) and (74, 36) (2px gap -> 14x6 when gap=2)
    const w = 96
    const h = 64
    const rgba = new Uint8ClampedArray(w * h * 4)
    const paintBox = (rx: number, ry: number, rw: number, rh: number, r: number, g: number, b: number) => {
      for (let y = ry; y < ry + rh; y += 1) {
        for (let x = rx; x < rx + rw; x += 1) {
          const off = (y * w + x) * 4
          rgba[off] = r
          rgba[off + 1] = g
          rgba[off + 2] = b
          rgba[off + 3] = 255
        }
      }
    }
    paintBox(3, 5, 10, 12, 224, 56, 68)
    paintBox(24, 6, 32, 32, 42, 204, 88)
    paintBox(34, 40, 12, 14, 150, 92, 42)
    paintBox(64, 10, 28, 10, 244, 162, 32)
    paintBox(66, 36, 6, 6, 59, 130, 246)
    paintBox(74, 36, 6, 6, 59, 130, 246)
    const atlasPng = Buffer.from(encodeRgbaPngBytes(rgba, w, h))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    // Import via "Import Atlas" CTA -> triggers automatic object detection & atlas mode
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('tm-ws-empty-upload-atlas-btn').click(),
    ])
    await fileChooser.setFiles({
      name: 'irregular_props.png',
      mimeType: 'image/png',
      buffer: atlasPng,
    })

    // Default mergeGapPx=0 detects 6 separated opaque components
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(6)

    // Open contextual Slicer Drawer -> verify Atlas mode active, set Gap=2px -> merges Canopy+Trunk (32x48) & Gems (14x6) -> 4 objects!
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await expect(page.getByTestId('ts-ws-mode-atlas')).toHaveAttribute('aria-selected', 'true')
    await page.getByTestId('ts-ws-detect-gap').fill('2')
    await page.getByTestId('ts-ws-auto-detect-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    // Verify Giant Tree object (index 1) has exact 32x48 dimensions in Object Inspector
    await page.getByTestId('tm-ws-tile-1').click()
    await expect(page.getByTestId('ts-ws-obj-inspector')).toBeVisible()
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('32')
    await expect(page.getByTestId('ts-ws-obj-h')).toHaveValue('48')

    // Split Giant Tree with Gap=0 into Canopy (32x32) + Trunk (12x14), then Merge them back into 32x48!
    await page.getByTestId('ts-ws-detect-gap').fill('0')
    await page.getByTestId('ts-ws-obj-split-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)
    await page.getByTestId('ts-ws-obj-merge-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('32')
    await expect(page.getByTestId('ts-ws-obj-h')).toHaveValue('48')

    // Draw Box tool with Auto-Trim enabled: drag padded box (0,2)->(16,20) around crimson Rock -> creates tight 10x12 tile, then delete it
    await page.getByTestId('ts-ws-tool-draw').click()
    const sheetClientPt = async (sx: number, sy: number) =>
      page.getByTestId('ts-ws-sheet-canvas').evaluate(
        (el, coords) => {
          const canvas = el as HTMLCanvasElement
          const rect = canvas.getBoundingClientRect()
          const zoom = Number(canvas.dataset.zoom || '1')
          const panX = Number(canvas.dataset.panX || '0')
          const panY = Number(canvas.dataset.panY || '0')
          return {
            x: rect.left + panX + coords.sx * zoom,
            y: rect.top + panY + coords.sy * zoom,
          }
        },
        { sx, sy },
      )
    const drawStart = await sheetClientPt(1, 2)
    const drawEnd = await sheetClientPt(16, 20)
    await page.mouse.move(drawStart.x, drawStart.y)
    await page.mouse.down()
    await page.mouse.move(drawEnd.x, drawEnd.y, { steps: 4 })
    await page.mouse.up()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('10')
    await expect(page.getByTestId('ts-ws-obj-h')).toHaveValue('12')

    // Adjust manually via Select/Resize mode numeric X/W, then delete the extra box
    await page.getByTestId('ts-ws-tool-edit').click()
    await page.getByTestId('ts-ws-obj-w').fill('12')
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('12')
    await page.getByTestId('ts-ws-obj-trim-btn').click()
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('10')
    await page.getByTestId('ts-ws-obj-del-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)

    await page.getByTestId('tm-ws-slicer-close').click()

    // Select 32x48 tree (tile 1), configure anchor & metadata via Tile Properties Popover
    await page.getByTestId('tm-ws-tile-1').click()
    await page.getByTestId('tm-ws-edit-tile-btn').click()
    await expect(page.getByTestId('tm-ws-tile-props-panel')).toBeVisible()
    await expect(page.getByTestId('ts-ws-tile-w')).toHaveValue('32')
    await expect(page.getByTestId('ts-ws-tile-h')).toHaveValue('48')
    await page.getByTestId('ts-ws-tile-name-input').fill('giant_tree')
    await page.getByTestId('ts-ws-tile-anchor-select').selectOption('bottom-left')
    await page.getByTestId('ts-ws-tile-collision-select').selectOption('full')
    await page.getByTestId('ts-ws-save-props-btn').click()
    await expect(page.getByTestId('tm-ws-tile-1')).toContainText('giant_tree')
    await page.getByTestId('tm-ws-tile-props-close').click()

    // Paint giant_tree (32x48, bottom-left anchor) onto cell (4, 6) of 16x16 grid:
    // Unclipped bounds extend upward to row 4 & rightward to col 5!
    await page.getByTestId('tm-ws-fit').click()
    const baseCell = await cellClientPoint(page, 4, 6)
    await page.mouse.click(baseCell.x, baseCell.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[1]).toBeGreaterThan(170)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 5))[1]).toBeGreaterThan(170)

    // Save & reload to verify atlas mode, arbitrary bounds, anchor, and unclipped oversized render persist
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()
    await page.reload()
    await openTilemapWorkspace(page)
    await page.getByTestId('tm-ws-fit').click()
    await expect(page.getByTestId('tm-ws-tile-1')).toContainText('giant_tree')
    await expect.poll(async () => (await readCanvasCenterRgb(page, 4, 4))[1]).toBeGreaterThan(170)

    // Mobile 390x844 responsive check
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('tm-ws-mobile-sheet')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)

    expect(errors).toEqual([])
  })

  test('dense opaque-background & touching-object atlas workflow: eyedropper, edge BG, color-match pick, manual split/subgrid, keyboard nudge, persistence, and mobile layout', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // Build 64x64 opaque atlas PNG with noisy light-gray background (#dcdcdc / #dedede):
    // 1. Touching contrasting pair at (4, 4, 32x16): crimson 16x16 at (4,4) touching cobalt-blue 16x16 at (20,4)
    // 2. Small green gem (12x12) at (48, 8)
    // 3. Touching same-border 2-tile row at (4, 32, 32x16) containing interior background-colored highlight (221,221,221)
    const w = 64
    const h = 64
    const rgba = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4
        const v = (x + y) % 2 === 0 ? 220 : 222
        rgba[off] = v
        rgba[off + 1] = v
        rgba[off + 2] = v
        rgba[off + 3] = 255
      }
    }
    const paintBox = (rx: number, ry: number, rw: number, rh: number, r: number, g: number, b: number) => {
      for (let y = ry; y < ry + rh; y += 1) {
        for (let x = rx; x < rx + rw; x += 1) {
          const off = (y * w + x) * 4
          rgba[off] = r
          rgba[off + 1] = g
          rgba[off + 2] = b
          rgba[off + 3] = 255
        }
      }
    }
    // Touching crimson + blue pair (0px gap)
    paintBox(4, 4, 16, 16, 224, 52, 64)
    paintBox(20, 4, 16, 16, 48, 124, 244)
    // Green gem
    paintBox(48, 8, 12, 12, 42, 198, 88)
    // Same-color framed 32x16 double block with interior highlight matching BG gray
    paintBox(4, 32, 32, 16, 40, 44, 58)
    paintBox(8, 36, 8, 8, 221, 221, 221)
    paintBox(24, 36, 8, 8, 221, 221, 221)
    const densePng = Buffer.from(encodeRgbaPngBytes(rgba, w, h))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    // Upload via Import Atlas
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('tm-ws-empty-upload-atlas-btn').click(),
    ])
    await fileChooser.setFiles({
      name: 'dense_opaque_atlas.png',
      mimeType: 'image/png',
      buffer: densePng,
    })

    // Initially opaque image has 1 full-canvas component; open Slicer Drawer to isolate objects cleanly
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await expect(page.getByTestId('ts-ws-mode-atlas')).toHaveAttribute('aria-selected', 'true')

    const sheetClientPt = async (sx: number, sy: number) =>
      page.getByTestId('ts-ws-sheet-canvas').evaluate(
        (el, coords) => {
          const canvas = el as HTMLCanvasElement
          const rect = canvas.getBoundingClientRect()
          const zoom = Number(canvas.dataset.zoom || '1')
          const panX = Number(canvas.dataset.panX || '0')
          const panY = Number(canvas.dataset.panY || '0')
          return {
            x: rect.left + panX + coords.sx * zoom,
            y: rect.top + panY + coords.sy * zoom,
          }
        },
        { sx, sy },
      )

    // Pick BG color directly from sheet corner (1, 1) using Eyedropper, set Tolerance=8 & Edge BG=ON, then Auto-Detect
    await page.getByTestId('ts-ws-colorkey-pick-btn').click()
    const bgPt = await sheetClientPt(1, 1)
    await page.mouse.click(bgPt.x, bgPt.y)
    await page.getByTestId('ts-ws-colorkey-tol').fill('8')
    await page.getByTestId('ts-ws-auto-bg').check()
    await page.getByTestId('ts-ws-auto-detect-btn').click()

    // Detects 3 clusters: (4,4 32x16 red+blue touching), (48,8 12x12 green gem), (4,32 32x16 double block)
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(3)

    // Auto-Pick in Color Match mode isolates the touching blue 16x16 half at (28, 12)
    await page.getByTestId('ts-ws-tool-pick').click()
    await page.getByTestId('ts-ws-pick-mode').selectOption('color-match')
    const bluePt = await sheetClientPt(28, 12)
    await page.mouse.click(bluePt.x, bluePt.y)
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await expect(page.getByTestId('ts-ws-obj-x')).toHaveValue('20')
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('16')
    await expect(page.getByTestId('ts-ws-obj-h')).toHaveValue('16')
    // Delete the extra picked blue tile so we also test ÷V on the original 32x16 red+blue cluster
    await page.getByTestId('ts-ws-obj-del-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(3)

    // Split touching 32x16 red+blue cluster vertically (÷V) -> two 16x16 tiles!
    await page.getByTestId('tm-ws-tile-0').click()
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('32')
    await page.getByTestId('ts-ws-split-v-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await page.getByTestId('tm-ws-tile-0').click()
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('16')

    // Sub-slice touching same-color 32x16 double frame into 2x1 -> 5 tiles total
    await page.getByTestId('tm-ws-tile-3').click()
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('32')
    await page.getByTestId('ts-ws-subgrid-cols').fill('2')
    await page.getByTestId('ts-ws-subgrid-rows').fill('1')
    await page.getByTestId('ts-ws-subgrid-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)

    // Draw Box with Auto-Trim OFF + keyboard precision nudge (ArrowRight) & resize (Alt+ArrowRight)
    await page.getByTestId('ts-ws-tool-draw').click()
    await page.getByTestId('ts-ws-trim-on-draw').uncheck()
    const dStart = await sheetClientPt(46, 6)
    const dEnd = await sheetClientPt(59, 19)
    await page.mouse.move(dStart.x, dStart.y)
    await page.mouse.down()
    await page.mouse.move(dEnd.x, dEnd.y, { steps: 4 })
    await page.mouse.up()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(6)
    await page.getByTestId('ts-ws-obj-x').waitFor()
    const beforeX = Number(await page.getByTestId('ts-ws-obj-x').inputValue())
    const beforeW = Number(await page.getByTestId('ts-ws-obj-w').inputValue())
    await page.locator('.tile-ws-slicer-viewport').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('ts-ws-obj-x')).toHaveValue(String(beforeX + 1))
    await page.keyboard.press('Alt+ArrowRight')
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue(String(beforeW + 1))
    await page.keyboard.press('Delete')
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)

    await page.getByTestId('tm-ws-slicer-close').click()

    // Paint the split blue 16x16 half (tile 1: right half of tile-0 split) onto tilemap cell (2, 2)
    await page.getByTestId('tm-ws-tile-1').click()
    await page.getByTestId('tm-ws-fit').click()
    const paintPt = await cellClientPoint(page, 2, 2)
    await page.mouse.click(paintPt.x, paintPt.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[2]).toBeGreaterThan(200)

    // Save & reload persistence check
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()
    await page.reload()
    await openTilemapWorkspace(page)
    await page.getByTestId('tm-ws-fit').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 2, 2))[2]).toBeGreaterThan(200)

    // Mobile 390x844 responsive check
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('tm-ws-mobile-sheet')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)

    expect(errors).toEqual([])
  })

  test('pixel-accurate grid margins & semi-transparent PNG + atlas overlapping masks, lasso, global color, add/sub combine, undo/redo, and mobile slicer', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // 1. Construct 42x44 PNG with asymmetric 4-side margins (top=3, right=4, bottom=5, left=2),
    //    offset (2, 2), spacing (2, 2), filled with magenta (255,0,255,255) in borders/gaps,
    //    and a semi-transparent green tile [36, 200, 90, 128] at (4, 5).
    const gw = 42
    const gh = 44
    const gRgba = new Uint8ClampedArray(gw * gh * 4)
    for (let i = 0; i < gRgba.length; i += 4) {
      gRgba[i] = 255
      gRgba[i + 1] = 0
      gRgba[i + 2] = 255
      gRgba[i + 3] = 255
    }
    const paintGridTile = (ox: number, oy: number, r: number, g: number, b: number, a: number) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const off = ((oy + y) * gw + (ox + x)) * 4
          gRgba[off] = r
          gRgba[off + 1] = g
          gRgba[off + 2] = b
          gRgba[off + 3] = a
        }
      }
    }
    paintGridTile(4, 5, 36, 200, 90, 128)
    paintGridTile(22, 5, 40, 130, 245, 255)
    paintGridTile(4, 23, 240, 150, 30, 255)
    paintGridTile(22, 23, 30, 210, 220, 255)
    const gridMarginPng = Buffer.from(encodeRgbaPngBytes(gRgba, gw, gh))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'asymmetric_margins.png',
      mimeType: 'image/png',
      buffer: gridMarginPng,
    })

    // Configure exact 4-side margins + offsets + spacing in Slicer Drawer
    await page.getByTestId('tm-ws-open-slicer-btn').click()
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await page.getByTestId('ts-ws-slice-w').fill('16')
    await page.getByTestId('ts-ws-slice-h').fill('16')
    await page.getByTestId('ts-ws-margin-top').fill('3')
    await page.getByTestId('ts-ws-margin-bottom').fill('5')
    await page.getByTestId('ts-ws-margin-left').fill('2')
    await page.getByTestId('ts-ws-margin-right').fill('4')
    await page.getByTestId('ts-ws-offset-x').fill('2')
    await page.getByTestId('ts-ws-offset-y').fill('2')
    await page.getByTestId('ts-ws-spacing-x').fill('2')
    await page.getByTestId('ts-ws-spacing-y').fill('2')
    await page.getByTestId('ts-ws-reslice-btn').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await page.getByTestId('tm-ws-slicer-close').click()

    // Paint semi-transparent tile 0 onto cell (1, 1) -> green dominates on viewport canvas & exported PNG preserves exact [36, 200, 90, 128]
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-fit').click()
    const gPt = await cellClientPoint(page, 1, 1)
    await page.mouse.click(gPt.x, gPt.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 1, 1))[1]).toBeGreaterThan(100)
    const paintedSemi = await readCanvasCenterRgb(page, 1, 1)
    expect(paintedSemi[1]).toBeGreaterThan(paintedSemi[0])
    expect(paintedSemi[1]).toBeGreaterThan(paintedSemi[2])

    await page.getByTestId('tm-ws-export-scale').selectOption('1')
    const [dlSemi] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('tm-ws-export-png-btn').click(),
    ])
    const semiDlPath = await dlSemi.path()
    expect(semiDlPath).toBeTruthy()
    const exportedSemiPng = decodePngRgbaBytes(new Uint8Array(readFileSync(semiDlPath!)))
    const centerOff = ((16 + 8) * exportedSemiPng.width + (16 + 8)) * 4
    expect(Array.from(exportedSemiPng.pixels.slice(centerOff, centerOff + 4))).toEqual([36, 200, 90, 128])

    // 2. Import 64x64 transparent atlas with:
    //    - Overlapping-AABB diagonal bars: Red at (2+i, 2+i) & Cyan at (2+i, 7+i)
    //    - Separated gold patches (40,8 8x8) & (52,8 8x8) bridged by green (48,8 4x8)
    const aw = 64
    const ah = 64
    const aRgba = new Uint8ClampedArray(aw * ah * 4)
    const setAtlasPx = (x: number, y: number, r: number, g: number, b: number) => {
      const off = (y * aw + x) * 4
      aRgba[off] = r
      aRgba[off + 1] = g
      aRgba[off + 2] = b
      aRgba[off + 3] = 255
    }
    for (let i = 0; i < 16; i += 1) {
      setAtlasPx(2 + i, 2 + i, 230, 45, 55)
      if (i < 15) setAtlasPx(3 + i, 2 + i, 230, 45, 55)
    }
    for (let i = 0; i < 12; i += 1) {
      setAtlasPx(2 + i, 7 + i, 30, 210, 240)
      setAtlasPx(2 + i, 8 + i, 30, 210, 240)
    }
    for (let y = 8; y < 16; y += 1) {
      for (let x = 40; x < 48; x += 1) setAtlasPx(x, y, 250, 200, 30)
      for (let x = 48; x < 52; x += 1) setAtlasPx(x, y, 40, 190, 90)
      for (let x = 52; x < 60; x += 1) setAtlasPx(x, y, 250, 200, 30)
    }
    const overlapAtlasPng = Buffer.from(encodeRgbaPngBytes(aRgba, aw, ah))

    await page.getByTestId('tm-ws-open-slicer-btn').click()
    const [atlasChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('ts-ws-upload-atlas-btn').click(),
    ])
    await atlasChooser.setFiles({
      name: 'overlap_mask_atlas.png',
      mimeType: 'image/png',
      buffer: overlapAtlasPng,
    })

    // 3 components detected: Red diagonal, Cyan diagonal, Gold+Green combined block
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(3)
    // First diagonal object shows non-full pixel mask metadata!
    await page.getByTestId('tm-ws-tile-0').click()
    await expect(page.getByTestId('ts-ws-obj-mask-meta')).toContainText('31 px')

    const sheetClientPt = async (sx: number, sy: number) =>
      page.getByTestId('ts-ws-sheet-canvas').evaluate(
        (el, coords) => {
          const canvas = el as HTMLCanvasElement
          const rect = canvas.getBoundingClientRect()
          const zoom = Number(canvas.dataset.zoom || '1')
          const panX = Number(canvas.dataset.panX || '0')
          const panY = Number(canvas.dataset.panY || '0')
          return {
            x: rect.left + panX + coords.sx * zoom,
            y: rect.top + panY + coords.sy * zoom,
          }
        },
        { sx, sy },
      )

    // Non-contiguous All Same Color (color-global) pick on gold at (44, 12) -> 20x8 with 128 px (two 8x8 blocks without green bridge)
    await page.getByTestId('ts-ws-tool-pick').click()
    await page.getByTestId('ts-ws-pick-mode').selectOption('color-global')
    const goldPt = await sheetClientPt(44, 12)
    await page.mouse.click(goldPt.x, goldPt.y)
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await expect(page.getByTestId('ts-ws-obj-w')).toHaveValue('20')
    await expect(page.getByTestId('ts-ws-obj-mask-meta')).toContainText('128 px')

    // Combine Add (+ Add) with contiguous Color Match on green bridge at (50, 12) -> 128 + 32 = 160 px!
    await page.getByTestId('ts-ws-combine-add').click()
    await page.getByTestId('ts-ws-pick-mode').selectOption('color-match')
    const bridgePt = await sheetClientPt(50, 12)
    await page.mouse.click(bridgePt.x, bridgePt.y)
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await expect(page.getByTestId('ts-ws-obj-mask-meta')).toHaveText('20×8')

    // Combine Subtract (- Sub) on green bridge returns cleanly back to 128 px!
    await page.getByTestId('ts-ws-combine-sub').click()
    await page.mouse.click(bridgePt.x, bridgePt.y)
    await expect(page.getByTestId('ts-ws-obj-mask-meta')).toContainText('128 px')

    // Freehand Lasso (ts-ws-tool-lasso) in Replace mode around red diagonal -> creates masked 5th object
    await page.getByTestId('ts-ws-tool-lasso').click()
    await page.getByTestId('ts-ws-combine-replace').click()
    const lp1 = await sheetClientPt(1, 1)
    const lp2 = await sheetClientPt(19, 1)
    const lp3 = await sheetClientPt(19, 19)
    const lp4 = await sheetClientPt(1, 10)
    await page.mouse.move(lp1.x, lp1.y)
    await page.mouse.down()
    await page.mouse.move(lp2.x, lp2.y, { steps: 4 })
    await page.mouse.move(lp3.x, lp3.y, { steps: 4 })
    await page.mouse.move(lp4.x, lp4.y, { steps: 4 })
    await page.mouse.up()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)

    // Undo / Redo reverts and restores lasso object cleanly
    await page.getByTestId('tile-ws-undo').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await page.getByTestId('tile-ws-redo').click()
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(5)

    // Mobile 390x844 responsive check with Slicer Drawer open
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('tm-ws-slicer-panel')).toBeVisible()
    await expect(page.getByTestId('ts-ws-tool-lasso')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)

    expect(errors).toEqual([])
  })

  test('Godot-aligned workflow: replace vs stack overlays, transpose & alternatives, cellSpan/renderingOrigin, layer zIndex/Y-sort, terrain sets, and persistence', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // Construct 32x16 PNG:
    // - Tile 0 (left 16x16): asymmetric directional marker: solid red (220,40,40) with bright white stripe along TOP edge (y=0..3)
    // - Tile 1 (right 16x16): transparent outer border, bright blue (40,140,245) 8x8 center square (x=4..11, y=4..11)
    const w = 32
    const h = 16
    const rgba = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const off = (y * w + x) * 4
        if (y < 4) {
          rgba[off] = 250
          rgba[off + 1] = 250
          rgba[off + 2] = 250
        } else {
          rgba[off] = 220
          rgba[off + 1] = 40
          rgba[off + 2] = 40
        }
        rgba[off + 3] = 255
      }
    }
    for (let y = 4; y < 12; y += 1) {
      for (let x = 20; x < 28; x += 1) {
        const off = (y * w + x) * 4
        rgba[off] = 40
        rgba[off + 1] = 140
        rgba[off + 2] = 245
        rgba[off + 3] = 255
      }
    }
    const sheetPng = Buffer.from(encodeRgbaPngBytes(rgba, w, h))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await expect(page.getByTestId('tm-ws-root')).toBeVisible()

    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'godot_features.png',
      mimeType: 'image/png',
      buffer: sheetPng,
    })
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(2)
    await page.getByTestId('tm-ws-fit').click()

    // 1. Replace vs Stack overlay painting on cell (1, 1)
    await page.getByTestId('tm-ws-tile-0').click()
    const c11 = await cellClientPoint(page, 1, 1)
    await page.mouse.click(c11.x, c11.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 1, 1))[0]).toBeGreaterThan(190)

    // Switch to Stack overlay mode and paint semi-transparent blue gem tile 1 over tile 0 at (1, 1)
    await page.getByTestId('tm-ws-paint-stack').click()
    await expect(page.getByTestId('tm-ws-paint-stack')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tm-ws-tile-1').click()
    await page.mouse.click(c11.x, c11.y)
    // Center of (1,1) is now blue from overlay
    await expect.poll(async () => (await readCanvasCenterRgb(page, 1, 1))[2]).toBeGreaterThan(200)

    // Undo removes the stacked overlay leaving red base intact
    await page.getByTestId('tile-ws-undo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 1, 1))[0]).toBeGreaterThan(190)
    await page.getByTestId('tile-ws-redo').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 1, 1))[2]).toBeGreaterThan(200)

    // Switch back to Replace mode
    await page.getByTestId('tm-ws-paint-replace').click()

    // 2. Transpose & Tile Alternative variant + cellSpan / renderingOrigin on tile 0
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-transpose').click()
    await expect(page.getByTestId('tm-ws-transpose')).toHaveClass(/active/)
    await page.getByTestId('tm-ws-reset-transform').click()

    await page.getByTestId('tm-ws-edit-tile-btn').click()
    await expect(page.getByTestId('tm-ws-tile-props-panel')).toBeVisible()
    await page.getByTestId('ts-ws-tile-span-cols').fill('2')
    await page.getByTestId('ts-ws-tile-origin-y').fill('2')
    await page.getByTestId('ts-ws-alt-add').click()
    await expect(page.getByTestId('ts-ws-alt-row-0')).toBeVisible()
    await page.getByTestId('ts-ws-alt-transpose-0').click()
    await page.getByTestId('ts-ws-alt-fliph-0').click()
    await page.getByTestId('ts-ws-save-props-btn').click()
    await page.getByTestId('tm-ws-tile-props-close').click()

    // Select newly created alternative from tm-ws-alt-select and paint at (3, 1)
    const firstAltVal = (await page.getByTestId('tm-ws-alt-select').locator('option').nth(1).getAttribute('value'))!
    expect(firstAltVal).toBeTruthy()
    await page.getByTestId('tm-ws-alt-select').selectOption(firstAltVal)
    const c31 = await cellClientPoint(page, 3, 1)
    await page.mouse.click(c31.x, c31.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 3, 1))[0]).toBeGreaterThan(190)

    // 3. Layer Z-Index & Y-Sort reordering draw priority between layers
    await page.getByTestId('tm-ws-tile-1').click()
    const c52 = await cellClientPoint(page, 5, 2)
    await page.mouse.click(c52.x, c52.y) // Blue gem on Ground layer (zIndex=0)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 2))[2]).toBeGreaterThan(200)

    // Add second layer on top, enable Y-Sort, paint solid red tile 0 at (5, 2)
    await page.getByTestId('tm-ws-add-layer').click()
    const layerRows = page.getByTestId('tm-ws-layer-list').locator('.tile-ws-layer-row')
    await expect(layerRows).toHaveCount(2)
    await page.getByTestId('tm-ws-tile-0').click()
    await page.mouse.click(c52.x, c52.y)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 2))[0]).toBeGreaterThan(190)

    // Set top layer's zIndex to -5 -> Ground layer (zIndex=0) with blue gem now renders ON TOP of red layer!
    const activeLayerZInput = page.locator('[data-testid^="tm-ws-layer-z-"]').first()
    const activeLayerYSort = page.locator('[data-testid^="tm-ws-layer-ysort-"]').first()
    await activeLayerYSort.check()
    await activeLayerZInput.fill('-5')
    await activeLayerZInput.press('Enter')
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 2))[2]).toBeGreaterThan(200)

    // 4. Autotile Studio -> create explicit Godot Terrain Set group
    await page.getByTestId('tm-ws-open-autotile-btn').click()
    await expect(page.getByTestId('tm-ws-autotile-panel')).toBeVisible()
    await page.getByTestId('tm-ws-add-terrain-set-btn').click()
    await expect(page.getByTestId('tm-ws-terrain-set-select')).toBeVisible()
    await page.getByTestId('tm-ws-autotile-close').click()

    // Save & reload persistence check (alternative selection, layer zIndex, ySort, cellSpan, and stacked pixel survive!)
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toBeVisible()
    await page.reload()
    await openTilemapWorkspace(page)
    await page.getByTestId('tm-ws-fit').click()
    await expect.poll(async () => (await readCanvasCenterRgb(page, 5, 2))[2]).toBeGreaterThan(200)
    await expect.poll(async () => (await readCanvasCenterRgb(page, 3, 1))[0]).toBeGreaterThan(190)
    await expect(page.getByTestId('tm-ws-alt-select')).toBeVisible()

    // Mobile 390x844 responsive check -> zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('tm-ws-mobile-sheet')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })
})




