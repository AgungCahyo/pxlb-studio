import { expect, test } from '@playwright/test'
import { encodeRgbaPngBytes } from '../src/editor/formats'
import {
  clickPixel,
  expectPixel,
  openEditor,
  pixelCenter,
  readPixel,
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

async function openTilemapWorkspace(page: import('@playwright/test').Page) {
  const target = page.getByTestId('view-mode-tilemap')
  if (!(await target.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await target.click()
  await expect(page.getByTestId('tm-ws-root')).toBeVisible()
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
  fillQuadrant(0, 0, 224, 68, 68)
  fillQuadrant(1, 0, 56, 189, 120)
  fillQuadrant(0, 1, 59, 130, 246)
  fillQuadrant(1, 1, 245, 158, 11)
  return Buffer.from(encodeRgbaPngBytes(rgba, w, h))
}

async function readTransformXY(page: import('@playwright/test').Page): Promise<{ x: number; y: number }> {
  const t = await surfaceTransform(page)
  const m = /matrix\(([^)]+)\)/.exec(t)
  if (!m) return { x: 0, y: 0 }
  const parts = m[1]!.split(',').map((s) => Number(s.trim()))
  return { x: parts[4] ?? 0, y: parts[5] ?? 0 }
}

async function dispatchWheelOn(
  page: import('@playwright/test').Page,
  testId: string,
  events: ReadonlyArray<{
    readonly deltaX: number
    readonly deltaY: number
    readonly ctrlKey?: boolean
    readonly shiftKey?: boolean
    readonly clientX?: number
    readonly clientY?: number
  }>,
): Promise<void> {
  await page.getByTestId(testId).evaluate((el, evts) => {
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    for (const ev of evts) {
      el.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: ev.clientX ?? cx,
          clientY: ev.clientY ?? cy,
          deltaX: ev.deltaX,
          deltaY: ev.deltaY,
          deltaMode: 0,
          ctrlKey: Boolean(ev.ctrlKey),
          shiftKey: Boolean(ev.shiftKey),
        }),
      )
    }
  }, events)
}

async function readDataViewport(page: import('@playwright/test').Page, testId: string) {
  return page.getByTestId(testId).evaluate((el) => ({
    zoom: Number(el.getAttribute('data-zoom') ?? '0'),
    panX: Number(el.getAttribute('data-pan-x') ?? '0'),
    panY: Number(el.getAttribute('data-pan-y') ?? '0'),
  }))
}

async function readTilemapPaintedCount(page: import('@playwright/test').Page): Promise<number> {
  return page.getByTestId('tm-ws-canvas').evaluate((el) => {
    const canvas = el as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (!ctx) return 0
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let redHits = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i]! > 200 && data[i + 1]! < 90 && data[i + 2]! < 90) redHits += 1
    }
    return redHits
  })
}

test.describe('navigation gestures — desktop (mouse + touchpad)', () => {
  test('Classic 2D supports touchpad pan, touchpad pinch zoom, mouse wheel zoom focus, Space/middle pan, and blur cleanup without drawing', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')

    const initialZoom = await zoomPercent(page)
    const initialTransform = await readTransformXY(page)

    // 1. Touchpad 2-finger scroll (fractional / horizontal / diagonal wheel deltas) pans without zooming
    await dispatchWheelOn(page, 'viewport', [
      { deltaX: 18.5, deltaY: 22.5 },
      { deltaX: 14.25, deltaY: 19.75 },
    ])
    const afterTouchpadPan = await readTransformXY(page)
    expect(await zoomPercent(page)).toBe(initialZoom)
    expect(Math.hypot(afterTouchpadPan.x - initialTransform.x, afterTouchpadPan.y - initialTransform.y)).toBeGreaterThan(20)

    // 2. Touchpad pinch (ctrlKey: true) zooms in cleanly anchored around pixel (6, 6)
    const anchorBefore = await pixelCenter(page, 6, 6)
    await dispatchWheelOn(page, 'viewport', [
      { deltaX: 0, deltaY: -12, ctrlKey: true, clientX: anchorBefore.x, clientY: anchorBefore.y },
      { deltaX: 0, deltaY: -18, ctrlKey: true, clientX: anchorBefore.x, clientY: anchorBefore.y },
    ])
    await expect.poll(() => zoomPercent(page)).toBeGreaterThan(initialZoom)
    const anchorAfter = await pixelCenter(page, 6, 6)
    expect(Math.hypot(anchorAfter.x - anchorBefore.x, anchorAfter.y - anchorBefore.y)).toBeLessThan(8)

    // 3. Space + drag pans without drawing pixels, and blur releases Space cleanly
    const beforeSpacePan = await readTransformXY(page)
    const center = await pixelCenter(page, 16, 16)
    await page.keyboard.down('Space')
    await page.mouse.move(center.x, center.y)
    await page.mouse.down()
    await page.mouse.move(center.x + 48, center.y - 32, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.up('Space')
    const afterSpacePan = await readTransformXY(page)
    expect(Math.hypot(afterSpacePan.x - beforeSpacePan.x, afterSpacePan.y - beforeSpacePan.y)).toBeGreaterThan(30)
    await expectPixel(page, 16, 16, PAPER)

    // Middle-mouse drag also pans without drawing
    const beforeMidPan = await readTransformXY(page)
    const midPt = await pixelCenter(page, 12, 12)
    await page.mouse.move(midPt.x, midPt.y)
    await page.mouse.down({ button: 'middle' })
    await page.mouse.move(midPt.x - 36, midPt.y + 24, { steps: 4 })
    await page.mouse.up({ button: 'middle' })
    const afterMidPan = await readTransformXY(page)
    expect(Math.hypot(afterMidPan.x - beforeMidPan.x, afterMidPan.y - beforeMidPan.y)).toBeGreaterThan(20)
    await expectPixel(page, 12, 12, PAPER)

    // Simulate Space stuck before window blur -> blur clears space state so next click paints
    await page.keyboard.down('Space')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await clickPixel(page, 4, 4)
    await expectPixel(page, 4, 4, RED)

    expect(errors).toEqual([])
  })

  test('Tilemap & Source Preview support independent touchpad pan, ctrl/mouse wheel zoom, and Space+drag pan without painting tiles', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'nav-sheet.png',
      mimeType: 'image/png',
      buffer: makeFourTile32x32Png(),
    })
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-fit').click()

    const beforeTm = await readDataViewport(page, 'tm-ws-canvas')
    expect(beforeTm.zoom).toBeGreaterThan(0)

    // Touchpad pan (vertical + horizontal fractional deltas) on Tilemap canvas
    await dispatchWheelOn(page, 'tm-ws-canvas', [
      { deltaX: 20.5, deltaY: 30.25 },
      { deltaX: 15.75, deltaY: 24.5 },
    ])
    const afterTmPan = await readDataViewport(page, 'tm-ws-canvas')
    expect(afterTmPan.zoom).toBeCloseTo(beforeTm.zoom, 3)
    expect(Math.hypot(afterTmPan.panX - beforeTm.panX, afterTmPan.panY - beforeTm.panY)).toBeGreaterThan(20)

    // Ctrl+wheel pinch zoom zooms Tilemap canvas anchored around pointer
    const tmBox = (await page.getByTestId('tm-ws-canvas').boundingBox())!
    const ptrX = tmBox.x + tmBox.width * 0.35
    const ptrY = tmBox.y + tmBox.height * 0.4
    const worldBefore = {
      x: (ptrX - tmBox.x - afterTmPan.panX) / afterTmPan.zoom,
      y: (ptrY - tmBox.y - afterTmPan.panY) / afterTmPan.zoom,
    }
    await dispatchWheelOn(page, 'tm-ws-canvas', [
      { deltaX: 0, deltaY: -20, ctrlKey: true, clientX: ptrX, clientY: ptrY },
      { deltaX: 0, deltaY: -20, ctrlKey: true, clientX: ptrX, clientY: ptrY },
    ])
    const afterTmZoom = await readDataViewport(page, 'tm-ws-canvas')
    expect(afterTmZoom.zoom).toBeGreaterThan(afterTmPan.zoom)
    const worldAfter = {
      x: (ptrX - tmBox.x - afterTmZoom.panX) / afterTmZoom.zoom,
      y: (ptrY - tmBox.y - afterTmZoom.panY) / afterTmZoom.zoom,
    }
    expect(Math.hypot(worldAfter.x - worldBefore.x, worldAfter.y - worldBefore.y)).toBeLessThan(2)

    // Space + drag pans without painting any tile onto the map
    await page.keyboard.down('Space')
    await page.mouse.move(tmBox.x + tmBox.width / 2, tmBox.y + tmBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(tmBox.x + tmBox.width / 2 + 40, tmBox.y + tmBox.height / 2 + 30, { steps: 4 })
    await page.mouse.up()
    await page.keyboard.up('Space')
    const afterSpace = await readDataViewport(page, 'tm-ws-canvas')
    expect(Math.hypot(afterSpace.panX - afterTmZoom.panX, afterSpace.panY - afterTmZoom.panY)).toBeGreaterThan(25)
    expect(await readTilemapPaintedCount(page)).toBe(0)

    // Source Preview viewport: touchpad pan + ctrl pinch zoom work independently without deselecting tile 0
    const beforeSrc = await readDataViewport(page, 'tm-ws-source-canvas')
    await dispatchWheelOn(page, 'tm-ws-source-canvas', [
      { deltaX: 16.5, deltaY: -18.5 },
      { deltaX: 0, deltaY: -24, ctrlKey: true },
    ])
    const afterSrc = await readDataViewport(page, 'tm-ws-source-canvas')
    expect(afterSrc.zoom).toBeGreaterThan(beforeSrc.zoom)
    expect(Math.hypot(afterSrc.panX - beforeSrc.panX, afterSrc.panY - beforeSrc.panY)).toBeGreaterThan(5)
    await expect(page.getByTestId('tm-ws-tile-0')).toHaveAttribute('aria-pressed', 'true')

    expect(errors).toEqual([])
  })
})

test.describe('navigation gestures — mobile touch (pinch + pan without accidental drawing)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test('Classic 2D two-finger pinch+pan never triggers accidental Brush stroke or Bucket Flood Fill', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await openEditor(page)
    await page.getByTestId('active-color').fill('#e5484d')

    const box = (await page.getByTestId('editor-canvas').boundingBox())!
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const session = await page.context().newCDPSession(page)

    // 1. With Brush active, 2-finger pinch+pan (slightly staggered finger landing) moves & zooms without leaving any red pixel
    const zoom0 = await zoomPercent(page)
    const tr0 = await readTransformXY(page)
    await dispatchTouch(session, 'touchStart', [{ x: cx - 35, y: cy, id: 1 }])
    await page.waitForTimeout(16)
    await dispatchTouch(session, 'touchStart', [
      { x: cx - 35, y: cy, id: 1 },
      { x: cx + 35, y: cy, id: 2 },
    ])
    await dispatchTouch(session, 'touchMove', [
      { x: cx - 60 + 25, y: cy + 20, id: 1 },
      { x: cx + 60 + 25, y: cy + 20, id: 2 },
    ])
    await page.waitForTimeout(20)
    await dispatchTouch(session, 'touchMove', [
      { x: cx - 80 + 40, y: cy + 32, id: 1 },
      { x: cx + 80 + 40, y: cy + 32, id: 2 },
    ])
    await page.waitForTimeout(20)
    await dispatchTouch(session, 'touchEnd', [])

    expect(await zoomPercent(page)).toBeGreaterThan(zoom0)
    const tr1 = await readTransformXY(page)
    expect(Math.hypot(tr1.x - tr0.x, tr1.y - tr0.y)).toBeGreaterThan(15)
    // Staggered finger 1 landed near center (16, 16) — verify canvas stays Paper clean!
    for (let px = 10; px <= 22; px += 2) {
      expect(await readPixel(page, px, 16)).toEqual([...PAPER])
    }

    // 2. Switch to Bucket Fill tool -> 2-finger drag must NOT flood-fill entire white canvas!
    await page.getByTestId('tool-fill').click()
    await expect(page.getByTestId('tool-fill')).toHaveAttribute('aria-pressed', 'true')
    const box2 = (await page.getByTestId('editor-canvas').boundingBox())!
    const c2x = box2.x + box2.width / 2
    const c2y = box2.y + box2.height / 2

    await dispatchTouch(session, 'touchStart', [{ x: c2x - 30, y: c2y, id: 11 }])
    await page.waitForTimeout(16)
    await dispatchTouch(session, 'touchStart', [
      { x: c2x - 30, y: c2y, id: 11 },
      { x: c2x + 30, y: c2y, id: 12 },
    ])
    await dispatchTouch(session, 'touchMove', [
      { x: c2x - 30 + 35, y: c2y - 25, id: 11 },
      { x: c2x + 30 + 35, y: c2y - 25, id: 12 },
    ])
    await page.waitForTimeout(20)
    await dispatchTouch(session, 'touchEnd', [])

    await expectPixel(page, 2, 2, PAPER)
    await expectPixel(page, 16, 16, PAPER)

    // 3. Clean single-finger tap with Fill DOES flood-fill cleanly!
    const tapPt = await pixelCenter(page, 8, 8)
    await page.touchscreen.tap(tapPt.x, tapPt.y)
    await expectPixel(page, 8, 8, RED)

    expect(errors).toEqual([])
  })

  test('Tilemap mobile two-finger pinch+pan updates zoom and pan smoothly without painting or flood-filling tiles', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await openEditor(page)
    await openTilemapWorkspace(page)
    await page.getByTestId('ts-ws-upload-input').setInputFiles({
      name: 'mobile-sheet.png',
      mimeType: 'image/png',
      buffer: makeFourTile32x32Png(),
    })
    await expect(page.getByTestId('tm-ws-tile-grid').locator('.tile-ws-thumb-card')).toHaveCount(4)
    await page.getByTestId('tm-ws-tile-0').click()
    await page.getByTestId('tm-ws-fit').click()

    const beforeTm = await readDataViewport(page, 'tm-ws-canvas')
    const tmBox = (await page.getByTestId('tm-ws-canvas').boundingBox())!
    const cx = tmBox.x + tmBox.width / 2
    const cy = tmBox.y + tmBox.height / 2
    const session = await page.context().newCDPSession(page)

    // 1. Two-finger pinch + pan with Brush active
    await dispatchTouch(session, 'touchStart', [{ x: cx - 32, y: cy, id: 21 }])
    await page.waitForTimeout(16)
    await dispatchTouch(session, 'touchStart', [
      { x: cx - 32, y: cy, id: 21 },
      { x: cx + 32, y: cy, id: 22 },
    ])
    await dispatchTouch(session, 'touchMove', [
      { x: cx - 64 + 30, y: cy + 20, id: 21 },
      { x: cx + 64 + 30, y: cy + 20, id: 22 },
    ])
    await page.waitForTimeout(20)
    await dispatchTouch(session, 'touchEnd', [])

    const afterTm = await readDataViewport(page, 'tm-ws-canvas')
    expect(afterTm.zoom).toBeGreaterThan(beforeTm.zoom)
    expect(Math.hypot(afterTm.panX - beforeTm.panX, afterTm.panY - beforeTm.panY)).toBeGreaterThan(15)
    expect(await readTilemapPaintedCount(page)).toBe(0)

    // 2. Two-finger drag with Tile Bucket Fill active must NOT fill tiles
    await page.getByTestId('tm-ws-tool-fill').click()
    await dispatchTouch(session, 'touchStart', [{ x: cx - 25, y: cy, id: 31 }])
    await page.waitForTimeout(16)
    await dispatchTouch(session, 'touchStart', [
      { x: cx - 25, y: cy, id: 31 },
      { x: cx + 25, y: cy, id: 32 },
    ])
    await dispatchTouch(session, 'touchMove', [
      { x: cx - 25 - 20, y: cy - 18, id: 31 },
      { x: cx + 25 - 20, y: cy - 18, id: 32 },
    ])
    await page.waitForTimeout(20)
    await dispatchTouch(session, 'touchEnd', [])
    expect(await readTilemapPaintedCount(page)).toBe(0)

    expect(errors).toEqual([])
  })
})
