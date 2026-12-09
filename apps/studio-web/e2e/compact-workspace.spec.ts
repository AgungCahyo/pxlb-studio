import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

const RED = [229, 72, 77, 255] as const

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 568, height: 320 },
  { width: 375, height: 667 },
  { width: 667, height: 375 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 430, height: 932 },
  { width: 932, height: 430 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
] as const

test.describe('compact responsive workspace', () => {
  test('keeps the canvas clear of the dock across phone, tablet, and desktop viewports', async ({
    page,
  }) => {
    test.slow()
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await openEditor(page)

      const isMobile = vp.width <= 640 || (vp.height <= 480 && vp.width <= 960)
      if (isMobile) {
        await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'mobile')
        const mobileMetrics = await page.evaluate(() => {
          const docEl = document.documentElement
          const canvas = document.querySelector<HTMLElement>('[data-testid="editor-canvas"]')!.getBoundingClientRect()
          const topbar = document.querySelector<HTMLElement>('[data-testid="mobile-topbar"]')!.getBoundingClientRect()
          const strip = document.querySelector<HTMLElement>('[data-testid="mobile-toolstrip"]')!.getBoundingClientRect()
          const dock = document.querySelector<HTMLElement>('[data-testid="mobile-bottom-dock"]')!.getBoundingClientRect()
          const hit = document.elementFromPoint(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
          return {
            scrollWidth: docEl.scrollWidth,
            clientWidth: docEl.clientWidth,
            canvas,
            topbar,
            strip,
            dock,
            hit: hit?.getAttribute('data-testid') ?? hit?.className ?? '',
          }
        })

        expect(mobileMetrics.scrollWidth, `${vp.width}x${vp.height} horizontal overflow`).toBeLessThanOrEqual(
          mobileMetrics.clientWidth + 1,
        )
        expect(mobileMetrics.topbar.bottom, `${vp.width}x${vp.height} topbar above canvas`).toBeLessThanOrEqual(
          mobileMetrics.canvas.top + 1,
        )
        expect(mobileMetrics.canvas.bottom, `${vp.width}x${vp.height} canvas above mobile dock`).toBeLessThanOrEqual(
          mobileMetrics.dock.top + 1,
        )
        if (vp.width > vp.height) {
          expect(mobileMetrics.strip.right, `${vp.width}x${vp.height} landscape rail left of canvas`).toBeLessThanOrEqual(
            mobileMetrics.canvas.left + 1,
          )
        } else {
          expect(mobileMetrics.strip.bottom, `${vp.width}x${vp.height} portrait strip above canvas`).toBeLessThanOrEqual(
            mobileMetrics.canvas.top + 1,
          )
        }
        expect(mobileMetrics.canvas.width, `${vp.width}x${vp.height} canvas width`).toBeGreaterThan(80)
        expect(mobileMetrics.canvas.height, `${vp.width}x${vp.height} canvas height`).toBeGreaterThan(80)
        expect(mobileMetrics.hit, `${vp.width}x${vp.height} canvas center covered by ${mobileMetrics.hit}`).toContain(
          'editor-canvas',
        )
        continue
      }

      const metrics = await page.evaluate(() => {
        const fit = (innerSel: string, outerSel: string) => {
          const inner = document.querySelector<HTMLElement>(innerSel)!.getBoundingClientRect()
          const outer = document.querySelector<HTMLElement>(outerSel)!.getBoundingClientRect()
          return {
            left: inner.left - outer.left,
            right: inner.right - outer.right,
          }
        }
        const docEl = document.documentElement
        const canvas = document.querySelector<HTMLElement>('[data-testid="editor-canvas"]')!.getBoundingClientRect()
        const dock = document.querySelector<HTMLElement>('.bottom-dock')!.getBoundingClientRect()
        const hud = document.querySelector<HTMLElement>('.top-hud')!.getBoundingClientRect()
        const rail = document.querySelector<HTMLElement>('[data-testid="slider-rail"]')!.getBoundingClientRect()
        const hit = document.elementFromPoint(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
        return {
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
          clientHeight: docEl.clientHeight,
          canvasTop: canvas.top,
          canvasBottom: canvas.bottom,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          dockTop: dock.top,
          dockBottom: dock.bottom,
          dockLeft: dock.left,
          dockRight: dock.right,
          dockHeight: dock.height,
          hudBottom: hud.bottom,
          hudHeight: hud.height,
          railBottom: rail.bottom,
          hit: hit?.getAttribute('data-testid') ?? hit?.className ?? '',
          palette: fit('[data-testid="palette-panel"] .dock-head', '[data-testid="palette-panel"]'),
          paletteActions: fit('[data-testid="palette-panel"] .head-actions', '[data-testid="palette-panel"] .dock-head'),
          timelineTools: fit('.timeline-toolbar', '.layers-panel'),
        }
      })

      expect(metrics.scrollWidth, `${vp.width}x${vp.height} horizontal overflow`).toBeLessThanOrEqual(
        metrics.clientWidth + 1,
      )
      expect(metrics.dockLeft, `${vp.width}x${vp.height} dock left`).toBeGreaterThanOrEqual(-1)
      expect(metrics.dockRight, `${vp.width}x${vp.height} dock right`).toBeLessThanOrEqual(vp.width + 1)
      expect(metrics.dockBottom, `${vp.width}x${vp.height} dock bottom`).toBeLessThanOrEqual(vp.height + 1)
      expect(metrics.hudBottom, `${vp.width}x${vp.height} hud below canvas`).toBeLessThanOrEqual(
        metrics.canvasTop + 1,
      )
      expect(metrics.canvasBottom, `${vp.width}x${vp.height} canvas under dock`).toBeLessThanOrEqual(
        metrics.dockTop + 1,
      )
      expect(metrics.railBottom, `${vp.width}x${vp.height} rail under dock`).toBeLessThanOrEqual(
        metrics.dockTop + 4,
      )
      expect(metrics.canvasWidth, `${vp.width}x${vp.height} canvas width`).toBeGreaterThan(80)
      expect(metrics.canvasHeight, `${vp.width}x${vp.height} canvas height`).toBeGreaterThan(80)
      expect(metrics.hit, `${vp.width}x${vp.height} canvas center covered by ${metrics.hit}`).toContain(
        'editor-canvas',
      )
      if (vp.width <= 820) {
        expect(metrics.hudHeight, `${vp.width}x${vp.height} wrapped toolbar`).toBeLessThanOrEqual(48)
      }
      expect(metrics.palette.left, `${vp.width}x${vp.height} palette header`).toBeGreaterThanOrEqual(-1)
      expect(metrics.palette.right, `${vp.width}x${vp.height} palette header`).toBeLessThanOrEqual(1)
      expect(metrics.paletteActions.right, `${vp.width}x${vp.height} palette actions`).toBeLessThanOrEqual(1)
      expect(metrics.timelineTools.left, `${vp.width}x${vp.height} timeline toolbar`).toBeGreaterThanOrEqual(-1)
      expect(metrics.timelineTools.right, `${vp.width}x${vp.height} timeline toolbar`).toBeLessThanOrEqual(1)
    }
  })

  test('palette header and timeline buttons stay inside the panel when those panels are narrowed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openEditor(page)

    const paletteBox = (await page.getByTestId('palette-panel').boundingBox())!
    const handle = (await page.locator('[data-testid="palette-panel"] .panel-width-handle').boundingBox())!
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 40)
    await page.mouse.down()
    await page.mouse.move(handle.x - 68, handle.y + 40, { steps: 8 })
    await page.mouse.up()

    const narrowed = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>('[data-testid="palette-panel"]')!.getBoundingClientRect()
      const head = document.querySelector<HTMLElement>('[data-testid="palette-panel"] .dock-head')!.getBoundingClientRect()
      const actions = document.querySelector<HTMLElement>('[data-testid="palette-panel"] .head-actions')!.getBoundingClientRect()
      const layers = document.querySelector<HTMLElement>('.layers-panel')!.getBoundingClientRect()
      const toolbar = document.querySelector<HTMLElement>('.timeline-toolbar')!.getBoundingClientRect()
      return {
        paletteWidth: panel.width,
        headOverflow: head.right - panel.right,
        actionsOverflow: actions.right - head.right,
        toolbarOverflow: toolbar.right - layers.right,
      }
    })
    expect(narrowed.paletteWidth).toBeLessThan(paletteBox.width - 20)
    expect(narrowed.headOverflow).toBeLessThanOrEqual(1)
    expect(narrowed.actionsOverflow).toBeLessThanOrEqual(1)
    expect(narrowed.toolbarOverflow).toBeLessThanOrEqual(1)
  })

  test('phone workspace still paints, switches tools, and reaches layers, timeline, and modals', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    await expect(page.getByTestId('preview-panel')).toBeHidden()
    await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tool-eraser').click()
    await expect(page.getByTestId('tool-eraser')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tool-brush').click()

    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 4, 4)
    await expectPixel(page, 4, 4, RED)

    await page.getByTestId('mobile-tab-layers').click()
    await expect(page.getByTestId('mobile-bottom-sheet')).toBeVisible()
    await page.getByTestId('add-layer').click()
    await expect(page.getByTestId('layer-row-2')).toBeVisible()
    await page.getByTestId('mobile-sheet-collapse').click()
    await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)

    await page.getByTestId('mobile-tab-frames').click()
    await page.getByTestId('add-frame').click()
    await expect(page.getByTestId('frame-tab-1')).toBeVisible()

    await page.getByTestId('mobile-tab-colors').click()
    await expect(page.getByTestId('palette-swatch-2')).toBeVisible()
    await page.getByTestId('palette-swatch-2').click()
    await expect(page.getByTestId('active-color')).toHaveValue('#e5484d')
    await page.getByTestId('mobile-sheet-collapse').click()

    await page.getByTestId('mobile-more-btn').click()
    await page.getByTestId('settings').click()
    const settings = page.getByRole('dialog', { name: 'Workspace settings' })
    await expect(settings).toBeVisible()
    const settingsBox = (await settings.boundingBox())!
    expect(settingsBox.x).toBeGreaterThanOrEqual(0)
    expect(settingsBox.y).toBeGreaterThanOrEqual(0)
    expect(settingsBox.x + settingsBox.width).toBeLessThanOrEqual(390 + 1)
    expect(settingsBox.y + settingsBox.height).toBeLessThanOrEqual(844 + 1)
    await page.getByRole('button', { name: 'Close settings' }).click()

    await page.getByTestId('color-picker-toggle').click()
    const picker = page.getByTestId('color-picker-modal')
    await expect(picker).toBeVisible()
    const pickerBox = (await picker.boundingBox())!
    expect(pickerBox.x).toBeGreaterThanOrEqual(0)
    expect(pickerBox.y).toBeGreaterThanOrEqual(0)
    expect(pickerBox.x + pickerBox.width).toBeLessThanOrEqual(390 + 1)
    expect(pickerBox.y + pickerBox.height).toBeLessThanOrEqual(844 + 1)
    await page.getByLabel('Close color picker').click()

    await page.getByTestId('mobile-preview-btn').click()
    const preview = page.getByTestId('preview-panel')
    await expect(preview).toBeVisible()
    const previewBox = (await preview.boundingBox())!
    expect(previewBox.x).toBeGreaterThanOrEqual(0)
    expect(previewBox.x + previewBox.width).toBeLessThanOrEqual(390 + 1)
    expect(previewBox.y + previewBox.height).toBeLessThanOrEqual(844 + 1)
  })
})
