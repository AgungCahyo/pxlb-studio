import { expect, test } from '@playwright/test'
import { clickPixel, dragPixels, expectPixel, openEditor, pixelCenter } from './helpers'

const RED = [229, 72, 77, 255] as const

test.describe('Design Milestone: Barless Floating Interface', () => {
  test('desktop removes enclosing bar chrome while preserving floating control states, non-color selection cues, and canvas interaction', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)

    await page.getByTestId('tool-selection').click()
    await expect(page.getByTestId('selection-options-panel')).toBeVisible()

    const barMetrics = await page.evaluate(() => {
      const readBoxChrome = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector)
        if (!el) return null
        const cs = getComputedStyle(el)
        return {
          backgroundColor: cs.backgroundColor,
          borderTopWidth: cs.borderTopWidth,
          borderRightWidth: cs.borderRightWidth,
          borderBottomWidth: cs.borderBottomWidth,
          borderLeftWidth: cs.borderLeftWidth,
          boxShadow: cs.boxShadow,
        }
      }

      const readRect = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
      }

      return {
        bars: {
          settingsCluster: readBoxChrome('.settings-cluster'),
          toolbox: readBoxChrome('.toolbox'),
          contextRail: readBoxChrome('.context-rail'),
          statusbar: readBoxChrome('.statusbar'),
        },
        controls: {
          settingsBtn: readBoxChrome('.settings-cluster .icon-button:not(.active)'),
          toolBtn: readBoxChrome('.toolbox .tool-button:not(.active)'),
          toolActive: readBoxChrome('.toolbox .tool-button.active'),
          swatchBtn: readBoxChrome('.toolbox .swatch-button'),
          contextBtn: readBoxChrome('.context-rail .context-btn:not(.active)'),
          contextActive: readBoxChrome('.context-rail .context-btn.active'),
          quickEyedropper: readBoxChrome('.quick-eyedropper'),
          zoomBtn: readBoxChrome('[data-testid="status-zoom-btn"]'),
          sizeBtn: readBoxChrome('[data-testid="status-size"]'),
          propertiesPanel: readBoxChrome('[data-testid="properties-panel"]'),
          selBtn: readBoxChrome('[data-testid="selection-options-panel"] .sel-opt-btn:not(.active)'),
          selActive: readBoxChrome('[data-testid="selection-options-panel"] .sel-opt-btn.active'),
          layersPanel: readBoxChrome('[data-testid="layers-panel"]'),
          palettePanel: readBoxChrome('[data-testid="palette-panel"]'),
        },
        rects: {
          settings: readRect('.settings-cluster'),
          docTitle: readRect('[data-testid="document-title"]'),
          toolbox: readRect('.toolbox'),
          community: readRect('[data-testid="community-bridge"]'),
          sliderRail: readRect('[data-testid="slider-rail"]'),
          contextRail: readRect('[data-testid="contextual-menu"]'),
          selectionPanel: readRect('[data-testid="selection-options-panel"]'),
          bottomDock: readRect('.bottom-dock'),
          statusbar: readRect('.statusbar'),
        },
        disabledUndoOpacity: getComputedStyle(document.querySelector('[data-testid="undo"]')!).opacity,
      }
    })

    // 1. Enclosing bars have no container background, border, or shadow
    for (const [name, style] of Object.entries(barMetrics.bars)) {
      expect(style, `${name} should exist`).not.toBeNull()
      expect(style!.backgroundColor, `${name} background should be transparent`).toBe('rgba(0, 0, 0, 0)')
      expect(style!.borderTopWidth, `${name} borderTop`).toBe('0px')
      expect(style!.borderRightWidth, `${name} borderRight`).toBe('0px')
      expect(style!.borderBottomWidth, `${name} borderBottom`).toBe('0px')
      expect(style!.borderLeftWidth, `${name} borderLeft`).toBe('0px')
      expect(style!.boxShadow, `${name} boxShadow`).toBe('none')
    }

    // 2. Individual floating buttons and unified inspector panel retain visible surface, border, and non-color active indicator
    for (const [name, style] of Object.entries(barMetrics.controls)) {
      expect(style, `${name} should exist`).not.toBeNull()
      expect(style!.backgroundColor, `${name} should have visible fill`).not.toBe('rgba(0, 0, 0, 0)')
      expect(style!.boxShadow, `${name} should have elevation/inset shadow`).not.toBe('none')
    }
    expect(barMetrics.controls.toolActive!.boxShadow).not.toBe(barMetrics.controls.toolBtn!.boxShadow)
    expect(barMetrics.controls.selActive!.boxShadow).not.toBe(barMetrics.controls.selBtn!.boxShadow)
    expect(Number(barMetrics.disabledUndoOpacity)).toBeLessThan(0.6)

    // 3. No overlapping major workspace chrome regions (Selection lives inside unified PropertiesPanel docked right)
    const { rects } = barMetrics
    expect(rects.settings!.right).toBeLessThanOrEqual(rects.docTitle!.left)
    expect(rects.docTitle!.right).toBeLessThanOrEqual(rects.toolbox!.left)
    expect(rects.toolbox!.right).toBeLessThanOrEqual(rects.community!.left)
    expect(rects.sliderRail!.top).toBeGreaterThanOrEqual(rects.settings!.bottom)
    expect(rects.contextRail!.top).toBeGreaterThanOrEqual(rects.toolbox!.bottom)
    expect(rects.selectionPanel!.left).toBeGreaterThanOrEqual(rects.sliderRail!.right)
    expect(rects.selectionPanel!.top).toBeGreaterThanOrEqual(rects.settings!.bottom)
    expect(rects.bottomDock!.bottom).toBeLessThanOrEqual(rects.statusbar!.top + 1)

    // 4. Keyboard shortcuts (B -> Brush, Tab -> No-UI toggle) & focus-visible outline work on floating controls
    await page.keyboard.press('b')
    await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('tool-brush').focus()
    const focusStyles = await page.getByTestId('tool-brush').evaluate((el) => {
      const cs = getComputedStyle(el)
      return {
        isFocusVisible: el.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
      }
    })
    expect(focusStyles.isFocusVisible).toBe(true)
    expect(focusStyles.outlineStyle).not.toBe('none')

    await page.keyboard.press('Tab')
    await expect(page.getByTestId('studio-root')).toHaveClass(/no-ui/)
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('studio-root')).not.toHaveClass(/no-ui/)

    // 5. Popovers & panels retain independent surfaces and canvas drawing works cleanly
    await page.getByTestId('status-zoom-btn').click()
    await expect(page.getByTestId('zoom-presets-menu')).toBeVisible()
    const popoverBg = await page
      .getByTestId('zoom-presets-menu')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(popoverBg).not.toBe('rgba(0, 0, 0, 0)')
    await page.keyboard.press('Escape')

    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await clickPixel(page, 4, 4)
    await expectPixel(page, 4, 4, RED)
    await dragPixels(page, { x: 8, y: 8 }, { x: 10, y: 8 })
    await expectPixel(page, 10, 8, RED)
    await expect(page.getByTestId('undo')).toBeEnabled()
  })

  test('floating controls stay stable without overflow or icon shifting across locales', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)
    await page.getByTestId('tool-selection').click()

    for (const locale of ['en', 'de', 'id', 'ja', 'th', 'zh-Hant'] as const) {
      await page.getByTestId('settings').click()
      await page.getByTestId('settings-tab-appearance').click()
      await page.getByTestId('settings-language').selectOption(locale)
      await page.keyboard.press('Escape')

      const layout = await page.evaluate(() => {
        const doc = document.documentElement
        const buttons = Array.from(
          document.querySelectorAll<HTMLElement>('[data-testid="selection-options-panel"] .sel-opt-btn'),
        )
        const icons = Array.from(
          document.querySelectorAll<HTMLElement>('[data-testid="selection-options-panel"] .sel-opt-btn .icon'),
        ).map((ic) => {
          const r = ic.getBoundingClientRect()
          return { w: r.width, h: r.height }
        })
        const overlaps: string[] = []
        for (let i = 0; i < buttons.length; i += 1) {
          const a = buttons[i]!.getBoundingClientRect()
          for (let j = i + 1; j < buttons.length; j += 1) {
            const b = buttons[j]!.getBoundingClientRect()
            const hOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
            const vOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            if (hOverlap && vOverlap) overlaps.push(`${i}:${j}`)
          }
        }
        return {
          overflowX: doc.scrollWidth - doc.clientWidth,
          overlaps,
          icons,
        }
      })

      expect(layout.overflowX, `locale ${locale} horizontal overflow`).toBeLessThanOrEqual(1)
      expect(layout.overlaps, `locale ${locale} button overlaps`).toEqual([])
      for (const ic of layout.icons) {
        expect(ic.w, `locale ${locale} icon width`).toBeCloseTo(16, 0)
        expect(ic.h, `locale ${locale} icon height`).toBeCloseTo(16, 0)
      }
    }
  })

  test.describe('mobile barless floating controls', () => {
    test.use({ hasTouch: true })

    test('portrait and landscape remove bar chrome, keep >=44px touch targets, and prevent control overlap', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openEditor(page)
      await page.getByTestId('tool-selection').click()
      await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)
      await page.getByTestId('mobile-tab-tools').tap()
      await expect(page.getByTestId('selection-options-panel')).toBeVisible()

      const portrait = await page.evaluate(() => {
        const barStyle = (selector: string) => {
          const el = document.querySelector<HTMLElement>(selector)!
          const cs = getComputedStyle(el)
          return {
            backgroundColor: cs.backgroundColor,
            borderTopWidth: cs.borderTopWidth,
            borderBottomWidth: cs.borderBottomWidth,
            boxShadow: cs.boxShadow,
          }
        }
        const touchControls = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-testid="mobile-topbar"] button, [data-testid="mobile-toolstrip"] button, [data-testid="mobile-bottom-dock"] button, [data-testid="selection-options-panel"] .sel-opt-btn',
          ),
        ).map((btn) => {
          const r = btn.getBoundingClientRect()
          return {
            id: btn.getAttribute('data-testid') ?? btn.textContent ?? '',
            w: r.width,
            h: r.height,
          }
        })
        return {
          topbar: barStyle('[data-testid="mobile-topbar"]'),
          toolstrip: barStyle('[data-testid="mobile-toolstrip"]'),
          bottomDock: barStyle('[data-testid="mobile-bottom-dock"]'),
          touchControls,
          overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      })

      for (const [name, st] of Object.entries({
        topbar: portrait.topbar,
        toolstrip: portrait.toolstrip,
        bottomDock: portrait.bottomDock,
      })) {
        expect(st.backgroundColor, `${name} mobile bar bg`).toBe('rgba(0, 0, 0, 0)')
        expect(st.borderTopWidth, `${name} mobile bar borderTop`).toBe('0px')
        expect(st.borderBottomWidth, `${name} mobile bar borderBottom`).toBe('0px')
        expect(st.boxShadow, `${name} mobile bar shadow`).toBe('none')
      }

      expect(portrait.overflowX).toBeLessThanOrEqual(1)
      for (const ctrl of portrait.touchControls) {
        expect(ctrl.w, `mobile control width ${ctrl.id}`).toBeGreaterThanOrEqual(44)
        expect(ctrl.h, `mobile control height ${ctrl.id}`).toBeGreaterThanOrEqual(44)
      }

      await page.getByTestId('mobile-sheet-collapse').tap()
      // Draw via touch after UI stays barless
      await page.getByTestId('tool-brush').tap()
      await page.getByTestId('active-color').fill('#e5484d')
      await page.keyboard.press('Escape')
      const pt = await pixelCenter(page, 6, 6)
      await page.touchscreen.tap(pt.x, pt.y)
      await expectPixel(page, 6, 6, RED)

      // Landscape 844x390 retains clear barless stage
      await page.setViewportSize({ width: 844, height: 390 })
      const landscape = await page.evaluate(() => ({
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        toolstripBg: getComputedStyle(document.querySelector('[data-testid="mobile-toolstrip"]')!).backgroundColor,
        bottomDockBg: getComputedStyle(document.querySelector('[data-testid="mobile-bottom-dock"]')!).backgroundColor,
      }))
      expect(landscape.overflowX).toBeLessThanOrEqual(1)
      expect(landscape.toolstripBg).toBe('rgba(0, 0, 0, 0)')
      expect(landscape.bottomDockBg).toBe('rgba(0, 0, 0, 0)')
    })
  })
})
