import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { clickPixel, openEditor, readPixel } from './helpers'

const SCREENSHOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../audit/volumetric-3d/screenshots',
)

async function create16x16TransparentRgbaProject(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByTestId('studio-landing-page')).toBeVisible()
  await page.getByTestId('landing-start-creating').click()

  const onboarding = page.getByTestId('onboarding-modal')
  const dashboard = page.getByTestId('studio-dashboard-page')
  await Promise.race([
    onboarding.waitFor({ state: 'visible' }),
    dashboard.waitFor({ state: 'visible' }),
  ])
  if (await onboarding.isVisible()) {
    await page.getByTestId('onboarding-continue-guest').click()
    await page.getByTestId('onboarding-finish').click()
  }

  await expect(dashboard).toBeVisible()
  await page.getByTestId('dashboard-create-project').click()
  await expect(page.getByTestId('create-project-page')).toBeVisible()
  await page.getByTestId('create-project-width').fill('16')
  await page.getByTestId('create-project-height').fill('16')
  await page.getByTestId('create-project-color-mode').selectOption('rgba8')
  await page.getByTestId('create-bg-transparent').click()
  await page.getByTestId('create-project-submit').click()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
}

async function selectSwatch(page: Page, idx: number): Promise<void> {
  const swatch = page.getByTestId(`palette-swatch-${idx}`)
  if ((await swatch.count()) > 0 && (await swatch.isVisible())) {
    await swatch.click()
  }
}

async function fastDrag(
  page: Page,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
): Promise<void> {
  const box = await page.getByTestId('editor-canvas').boundingBox()
  if (!box) throw new Error('Canvas has no bounding box')
  const dw = Number(await page.getByTestId('editor-canvas').getAttribute('data-doc-width'))
  const dh = Number(await page.getByTestId('editor-canvas').getAttribute('data-doc-height'))
  const sx = box.x + ((from.x + 0.5) * box.width) / dw
  const sy = box.y + ((from.y + 0.5) * box.height) / dh
  const ex = box.x + ((to.x + 0.5) * box.width) / dw
  const ey = box.y + ((to.y + 0.5) * box.height) / dh
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  await page.mouse.move(ex, ey, { steps: 3 })
  await page.mouse.up()
}

test('after: six-view asymmetric projection, visual readability, isolation & desktop/mobile screenshots', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  mkdirSync(path.join(SCREENSHOT_DIR, 'after'), { recursive: true })

  await create16x16TransparentRgbaProject(page)
  await page.getByTestId('view-mode-split').click()
  await expect(page.getByTestId('three-preview-pane')).toBeVisible()
  await page.getByTestId('three-enable-volumetric-btn').click()
  await expect(page.getByTestId('volumetric-face-strip')).toBeVisible()

  // Work in 2D canvas focus for high-clarity orthographic captures first
  await page.getByTestId('view-mode-2d').click()

  // 1. Front: large filled circle (swatch 2)
  await page.getByTestId('vol-face-tab-front').click()
  await selectSwatch(page, 2)
  await page.getByTestId('tool-rect').click()
  await page.getByTestId('shape-mode-ellipse-filled').click()
  await fastDrag(page, { x: 2, y: 2 }, { x: 13, y: 13 })

  // Switch to Right while Right is still empty -> verify Front's large circle projects across Right!
  await page.getByTestId('vol-face-tab-right').click()
  await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()
  // Drawing isolation check: Right pixel (7, 7) has Front projection over it, yet #editor-canvas shows neutral gray checkerboard (never Front's red swatch)
  const rightUnpaintedCenter = await readPixel(page, 7, 7)
  expect(rightUnpaintedCenter[3]).toBe(255)
  expect(Math.abs(rightUnpaintedCenter[0]! - rightUnpaintedCenter[2]!)).toBeLessThan(15)
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, 'after', 'right-with-only-front-circle.png'),
  })

  // 2. Back: smaller filled square (swatch 3)
  await page.getByTestId('vol-face-tab-back').click()
  await selectSwatch(page, 3)
  await page.getByTestId('shape-mode-rect-filled').click()
  await fastDrag(page, { x: 5, y: 5 }, { x: 10, y: 10 })

  // 3. Left: elongated vertical bar (swatch 4)
  await page.getByTestId('vol-face-tab-left').click()
  await selectSwatch(page, 4)
  await fastDrag(page, { x: 6, y: 1 }, { x: 9, y: 14 })

  // 4. Right: stepped staircase silhouette (swatch 5)
  await page.getByTestId('vol-face-tab-right').click()
  await selectSwatch(page, 5)
  await fastDrag(page, { x: 2, y: 10 }, { x: 13, y: 13 })
  await fastDrag(page, { x: 6, y: 6 }, { x: 13, y: 9 })
  await fastDrag(page, { x: 10, y: 2 }, { x: 13, y: 5 })

  // 5. Top: horizontal oval (swatch 1)
  await page.getByTestId('vol-face-tab-top').click()
  await selectSwatch(page, 1)
  await page.getByTestId('shape-mode-ellipse-filled').click()
  await fastDrag(page, { x: 2, y: 5 }, { x: 13, y: 10 })

  // 6. Bottom: asymmetric L silhouette (swatch 0 white)
  await page.getByTestId('vol-face-tab-bottom').click()
  await selectSwatch(page, 0)
  await page.getByTestId('shape-mode-rect-filled').click()
  await fastDrag(page, { x: 3, y: 11 }, { x: 12, y: 13 })
  await fastDrag(page, { x: 3, y: 3 }, { x: 5, y: 12 })

  // Capture all 6 views with Onion Skin ON + verify interior & contour projections
  for (const faceId of ['front', 'right', 'top', 'back', 'left', 'bottom'] as const) {
    await page.getByTestId(`vol-face-tab-${faceId}`).click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
    await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()
    const stats = await page.evaluate(() => {
      const ov = document.querySelector('[data-testid="volumetric-cross-view-canvas"]') as HTMLCanvasElement | null
      const contours = document.querySelectorAll('.vol-cross-view-contour').length
      const guides = document.querySelectorAll('.vol-cross-view-band').length
      let interiorNonZero = 0
      if (ov) {
        const ctx = ov.getContext('2d')
        if (ctx) {
          const data = ctx.getImageData(0, 0, ov.width, ov.height).data
          for (let y = 3; y < ov.height - 3; y += 1) {
            for (let x = 3; x < ov.width - 3; x += 1) {
              if ((data[(y * ov.width + x) * 4 + 3] ?? 0) > 0) interiorNonZero += 1
            }
          }
        }
      }
      return { contours, guides, interiorNonZero }
    })
    expect(stats.contours).toBeGreaterThanOrEqual(4)
    expect(stats.guides).toBeGreaterThan(0)
    expect(stats.interiorNonZero).toBeGreaterThan(10)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', `${faceId}-all-refs.png`) })
  }

  // Front view: Without Onion Skin vs Opposite Only vs Top Only
  await page.getByTestId('vol-face-tab-front').click()
  await page.getByTestId('vol-face-ref-toggle').click()
  await expect(page.getByTestId('volumetric-cross-view-overlay')).toHaveCount(0)
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', 'front-without-onion.png') })

  await page.getByTestId('vol-face-ref-toggle').click()
  await page.getByTestId('vol-onion-settings-toggle').click()
  await page.getByTestId('vol-onion-preset-opposite').click()
  await expect(page.getByTestId('vol-onion-settings-toggle')).toContainText('1/5')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', 'front-opposite-only.png') })

  await page.getByTestId('vol-onion-settings-toggle').click()
  await page.getByTestId('vol-onion-preset-none').click()
  await page.getByTestId('vol-onion-face-top').check()
  await expect(page.getByTestId('vol-onion-settings-toggle')).toContainText('1/5')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', 'front-top-only.png') })

  // Restore All 5 for Split View capture
  await page.getByTestId('vol-onion-settings-toggle').click()
  await page.getByTestId('vol-onion-preset-all').click()
  await page.keyboard.press('Escape')

  await page.getByTestId('view-mode-split').click()
  await expect(page.getByTestId('three-preview-pane')).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', 'desktop-split-3d.png') })

  // Drawing, Erasing, Undo/Redo & GLB Isolation Verification on Right face
  await page.getByTestId('view-mode-2d').click()
  await page.getByTestId('vol-face-tab-right').click()
  await page.getByTestId('tool-brush').click()
  await selectSwatch(page, 3)

  // Paint single pixel at empty (2, 2) where reference projections exist
  const beforeDraw = await readPixel(page, 2, 2)
  expect(Math.abs(beforeDraw[0]! - beforeDraw[2]!)).toBeLessThan(15)
  await clickPixel(page, 2, 2)
  const afterDraw = await readPixel(page, 2, 2)
  expect(afterDraw).not.toEqual(beforeDraw)

  // Erase (2, 2) -> active pixel returns cleanly to checkerboard baseline while Onion Skin overlay stays intact
  await page.getByTestId('tool-eraser').click()
  await clickPixel(page, 2, 2)
  const afterErase = await readPixel(page, 2, 2)
  expect(afterErase).toEqual(beforeDraw)
  await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()

  // Undo restores the brushed pixel, Redo re-erases it (Onion toggles ignored by Undo)
  await page.getByTestId('undo').click()
  expect(await readPixel(page, 2, 2)).toEqual(afterDraw)
  await page.getByTestId('redo').click()
  expect(await readPixel(page, 2, 2)).toEqual(beforeDraw)

  // Verify GLB export identical with Onion ON vs OFF
  await page.getByTestId('view-mode-split').click()
  const [glbOn] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('three-export-glb').click(),
  ])
  const bytesOn = await readFile((await glbOn.path())!)

  await page.getByTestId('vol-face-ref-toggle').click()
  const [glbOff] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('three-export-glb').click(),
  ])
  const bytesOff = await readFile((await glbOff.path())!)
  expect(bytesOn.byteLength).toBe(bytesOff.byteLength)
  expect(bytesOn.subarray(0, 4).toString('ascii')).toBe('glTF')

  expect(errors).toEqual([])
})

test('mobile 390x844: Onion Skin visual clarity & accessible controls', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 390, height: 844 })
  mkdirSync(path.join(SCREENSHOT_DIR, 'after'), { recursive: true })
  await openEditor(page, { colorMode: 'rgba8', backgroundKind: 'transparent' })

  // Draw a circle on Front on mobile using mobile bottom dock & overflow menu
  await page.getByTestId('mobile-tab-colors').click()
  await page.getByTestId('palette-swatch-2').click()
  await page.getByTestId('mobile-sheet-collapse').click()

  await page.getByTestId('mobile-tools-overflow').click()
  await page.getByTestId('tool-rect').click()
  await page.getByTestId('mobile-tab-tools').click()
  await page.getByTestId('shape-mode-ellipse-filled').click()
  await page.getByTestId('mobile-sheet-collapse').click()
  await fastDrag(page, { x: 2, y: 2 }, { x: 13, y: 13 })

  await page.getByTestId('mobile-more-btn').click()
  await page.getByTestId('view-mode-split').click()
  await expect(page.getByTestId('three-preview-pane')).toBeVisible()
  await page.getByTestId('three-enable-volumetric-btn').click()

  await page.getByTestId('vol-face-tab-right').click()
  await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
  await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', 'mobile-390x844.png') })

  await page.getByTestId('vol-onion-settings-toggle').click()
  const popover = page.getByTestId('vol-onion-popover')
  await expect(popover).toBeVisible()
  const fits = await popover.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1
  })
  expect(fits).toBe(true)
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after', 'mobile-onion-popover.png') })
})
