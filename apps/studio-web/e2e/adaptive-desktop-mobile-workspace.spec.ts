import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor, pixelCenter } from './helpers'

const RED = [229, 72, 77, 255] as const
const WHITE = [255, 255, 255, 255] as const

test.describe('adaptive desktop and mobile workspace', () => {
  test('desktop (1440x900) and tablet (768x1024) preserve the multi-panel pro workspace with improved toolbar hierarchy', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)

    await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'desktop')
    await expect(page.locator('.top-hud')).toBeVisible()
    expect(await page.locator('.top-hud .hud-divider').count()).toBeGreaterThanOrEqual(2)
    await expect(page.getByTestId('slider-rail')).toBeVisible()
    await expect(page.getByTestId('contextual-menu')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toBeVisible()
    await expect(page.getByTestId('palette-panel')).toBeVisible()
    await expect(page.getByTestId('layers-panel')).toBeVisible()
    await expect(page.getByTestId('preview-panel')).toBeVisible()
    await expect(page.getByTestId('workspace-panels-btn')).toBeVisible()
    await expect(page.getByTestId('mobile-topbar')).toHaveCount(0)

    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 5, 5)
    await expectPixel(page, 5, 5, RED)

    await page.setViewportSize({ width: 768, height: 1024 })
    await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'tablet')
    await expect(page.locator('.top-hud')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toBeVisible()
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(tabletOverflow).toBeLessThanOrEqual(1)
  })

  test.describe('mobile touch canvas-first workspace', () => {
    test.use({ hasTouch: true })

    test('portrait (390x844) gives canvas majority of viewport, >=44px touch targets, and no stray canvas strokes when tapping UI', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openEditor(page)

      await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'mobile')
      await expect(page.getByTestId('mobile-topbar')).toBeVisible()
      await expect(page.getByTestId('mobile-toolstrip')).toBeVisible()
      await expect(page.getByTestId('mobile-bottom-dock')).toBeVisible()
      await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)
      await expect(page.getByTestId('preview-panel')).toBeHidden()
      await expect(page.locator('.bottom-dock')).toHaveCount(0)

      const geometry = await page.evaluate(() => {
        const doc = document.documentElement
        const topbar = document.querySelector<HTMLElement>('[data-testid="mobile-topbar"]')!.getBoundingClientRect()
        const strip = document.querySelector<HTMLElement>('[data-testid="mobile-toolstrip"]')!.getBoundingClientRect()
        const dock = document.querySelector<HTMLElement>('[data-testid="mobile-bottom-dock"]')!.getBoundingClientRect()
        const viewport = document.querySelector<HTMLElement>('[data-testid="viewport"]')!.getBoundingClientRect()
        const buttons = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-testid="mobile-topbar"] button:not([disabled]), [data-testid="mobile-toolstrip"] button, [data-testid="mobile-bottom-dock"] button',
          ),
        ).map((btn) => {
          const r = btn.getBoundingClientRect()
          return { id: btn.getAttribute('data-testid') ?? '', w: r.width, h: r.height }
        })
        return {
          sw: doc.scrollWidth,
          cw: doc.clientWidth,
          sh: doc.scrollHeight,
          ch: doc.clientHeight,
          availableHeight: dock.top - strip.bottom,
          topbarHeight: topbar.height,
          viewportHeight: viewport.height,
          buttons,
        }
      })

      expect(geometry.sw).toBeLessThanOrEqual(geometry.cw + 1)
      expect(geometry.sh).toBeLessThanOrEqual(geometry.ch + 1)
      // Open drawing stage between top toolstrip and bottom dock takes >= 65% of phone height
      expect(geometry.availableHeight / 844).toBeGreaterThanOrEqual(0.65)
      for (const btn of geometry.buttons) {
        expect(btn.h, `height for ${btn.id}`).toBeGreaterThanOrEqual(44)
        expect(btn.w, `width for ${btn.id}`).toBeGreaterThanOrEqual(44)
      }

      // Draw via touch on canvas
      await page.getByTestId('active-color').fill('#e5484d')
      await page.keyboard.press('Escape')
      const drawPt = await pixelCenter(page, 6, 6)
      await page.touchscreen.tap(drawPt.x, drawPt.y)
      await expectPixel(page, 6, 6, RED)

      // Quick brush size opens unified Tools bottom sheet (no duplicate quick-size popover)
      await page.getByTestId('mobile-quick-size-btn').tap()
      await expect(page.getByTestId('mobile-bottom-sheet')).toBeVisible()
      await page.getByTestId('props-size-chip-4').tap()
      await expect(page.getByTestId('mobile-quick-size-btn')).toContainText('4px')
      await page.getByTestId('mobile-sheet-collapse').tap()
      await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)

      // Secondary overflow tools & contextual tabs must NOT paint onto untouched pixel (2,2)
      await page.getByTestId('mobile-tools-overflow').tap()
      await expect(page.getByTestId('mobile-tools-overflow-menu')).toBeVisible()
      await page.getByTestId('mobile-tools-overflow-menu').getByTestId('tool-line').tap()
      await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'false')
      await page.getByTestId('tool-brush').tap()

      for (const tabId of ['mobile-tab-tools', 'mobile-tab-colors', 'mobile-tab-layers', 'mobile-tab-frames'] as const) {
        await page.getByTestId(tabId).tap()
        await expect(page.getByTestId('mobile-bottom-sheet')).toBeVisible()
      }
      await page.getByTestId('mobile-sheet-collapse').tap()
      await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)

      // Zoom popover & on-demand Preview
      await page.getByTestId('mobile-zoom-btn').tap()
      await expect(page.getByTestId('mobile-zoom-popover')).toBeVisible()
      await page.getByTestId('mobile-zoom-in').tap()
      await page.getByTestId('mobile-zoom-fit').tap()
      await expect(page.getByTestId('mobile-zoom-popover')).toHaveCount(0)

      await page.getByTestId('mobile-preview-btn').tap()
      await expect(page.getByTestId('preview-panel')).toBeVisible()
      await page.getByTestId('mobile-preview-btn').tap()
      await expect(page.getByTestId('preview-panel')).toBeHidden()

      // More menu and sync badge are available
      await expect(page.getByTestId('mobile-sync-status')).toBeVisible()
      await page.getByTestId('mobile-more-btn').tap()
      await expect(page.getByTestId('mobile-more-menu')).toBeVisible()
      await expect(page.getByTestId('export-studio')).toBeVisible()
      await expect(page.getByTestId('settings')).toBeVisible()
      await page.keyboard.press('Escape')

      // Verify untouched canvas cell stayed clean across all UI interactions
      await expectPixel(page, 2, 2, WHITE)
    })

    test('landscape mobile (844x390) places toolstrip as a left rail and preserves canvas access', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 844, height: 390 })
      await openEditor(page)

      await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'mobile')
      await expect(page.getByTestId('studio-root')).toHaveAttribute(
        'data-workspace-orientation',
        'landscape',
      )

      const landscape = await page.evaluate(() => {
        const doc = document.documentElement
        const strip = document.querySelector<HTMLElement>('[data-testid="mobile-toolstrip"]')!.getBoundingClientRect()
        const canvas = document.querySelector<HTMLElement>('[data-testid="editor-canvas"]')!.getBoundingClientRect()
        const topbar = document.querySelector<HTMLElement>('[data-testid="mobile-topbar"]')!.getBoundingClientRect()
        const dock = document.querySelector<HTMLElement>('[data-testid="mobile-bottom-dock"]')!.getBoundingClientRect()
        return {
          sw: doc.scrollWidth,
          cw: doc.clientWidth,
          sh: doc.scrollHeight,
          ch: doc.clientHeight,
          strip,
          canvas,
          topbar,
          dock,
        }
      })

      expect(landscape.sw).toBeLessThanOrEqual(landscape.cw + 1)
      expect(landscape.sh).toBeLessThanOrEqual(landscape.ch + 1)
      expect(landscape.strip.right).toBeLessThanOrEqual(landscape.canvas.left + 1)
      expect(landscape.topbar.bottom).toBeLessThanOrEqual(landscape.canvas.top + 1)
      expect(landscape.canvas.bottom).toBeLessThanOrEqual(landscape.dock.top + 1)

      await page.getByTestId('active-color').fill('#e5484d')
      await page.keyboard.press('Escape')
      const pt = await pixelCenter(page, 8, 8)
      await page.touchscreen.tap(pt.x, pt.y)
      await expectPixel(page, 8, 8, RED)
    })
  })

  test('live resize between desktop, mobile portrait, mobile landscape, and back preserves canvas state and mounted tools', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Modify desktop state: draw pixel (6,6), change brush size to 4, add layer 3
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 6, 6)
    await expectPixel(page, 6, 6, RED)

    await page.getByTestId('add-layer').click()
    await expect(page.getByTestId('layer-count')).toHaveText('3')

    // Switch live to Mobile Portrait 390x844
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'mobile')
    await expectPixel(page, 6, 6, RED)
    await expect(page.getByTestId('active-color')).toHaveValue('#e5484d')

    // Paint another pixel on mobile
    await clickPixel(page, 10, 10)
    await expectPixel(page, 10, 10, RED)

    // Switch live to Mobile Landscape 844x390
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.getByTestId('studio-root')).toHaveAttribute(
      'data-workspace-orientation',
      'landscape',
    )
    await expectPixel(page, 6, 6, RED)
    await expectPixel(page, 10, 10, RED)

    // Switch back live to Desktop 1280x800
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'desktop')
    await expect(page.getByTestId('layer-count')).toHaveText('3')
    await expectPixel(page, 6, 6, RED)
    await expectPixel(page, 10, 10, RED)
  })
})
