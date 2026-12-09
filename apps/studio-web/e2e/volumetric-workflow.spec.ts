import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { clickPixel, dragPixels, openEditor, readPixel } from './helpers'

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

async function assertSettingsSectionsFitWithoutOverflow(page: Page): Promise<void> {
  for (const tabId of ['appearance', 'workspace'] as const) {
    await page.getByTestId(`settings-tab-${tabId}`).click()
    const metrics = await page.evaluate(() => {
      const body = document.querySelector('.settings-body') as HTMLElement | null
      const sec2 = document.querySelector(
        '.settings-group > section.studio-section:nth-of-type(2)',
      ) as HTMLElement | null
      if (!body || !sec2) {
        return { found: false }
      }
      const bodyRect = body.getBoundingClientRect()
      const sec2Rect = sec2.getBoundingClientRect()
      return {
        found: true,
        bodyScrollWidth: body.scrollWidth,
        bodyClientWidth: body.clientWidth,
        sec2ScrollWidth: sec2.scrollWidth,
        sec2ClientWidth: sec2.clientWidth,
        sec2Right: sec2Rect.right,
        bodyRight: bodyRect.right,
        viewportWidth: window.innerWidth,
      }
    })
    expect(metrics.found).toBe(true)
    expect(metrics.bodyScrollWidth!).toBeLessThanOrEqual(metrics.bodyClientWidth! + 1)
    expect(metrics.sec2ScrollWidth!).toBeLessThanOrEqual(metrics.sec2ClientWidth! + 1)
    expect(metrics.sec2Right!).toBeLessThanOrEqual(metrics.viewportWidth! + 1)
  }
}

test.describe('Pixel to 3D Two-Workspace Architecture & Multi-View Onion Skin', () => {
  test('desktop: two-workspace toggle, Classic 2D isolation, Chickxel 3-zone layout, 6-surface provenance, Onion Skin, resize & GLB export', async ({
    page,
  }) => {
    test.slow()
    const errors: string[] = []
    const requestedUrls: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('request', (req) => requestedUrls.push(req.url()))

    await create16x16TransparentRgbaProject(page)

    // 1. Only Two Workspaces exist (Classic 2D & Pixel to 3D); Split button is removed
    await expect(page.getByTestId('view-mode-2d')).toBeVisible()
    await expect(page.getByTestId('view-mode-3d')).toBeVisible()
    await expect(page.getByTestId('view-mode-split')).toHaveCount(0)

    // Classic 2D keeps Pixel to 3D UI & ThreeCanvasViewport lazy chunk completely isolated
    await expect(page.getByTestId('px3d-canvases-panel')).toHaveCount(0)
    await expect(page.getByTestId('px3d-minimap')).toHaveCount(0)
    await expect(page.getByTestId('px3d-contextual-bar')).toHaveCount(0)
    await expect(page.getByTestId('px3d-palette-bar')).toHaveCount(0)
    await expect(page.getByTestId('three-preview-pane')).toHaveCount(0)
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toHaveCount(0)
    await expect(page.getByTestId('vol-onion-popover')).toHaveCount(0)
    expect(requestedUrls.some((url) => /ThreeCanvasViewport/i.test(url))).toBe(false)

    // Paint Classic 2D artwork foreground block in center (x=6..9, y=5..8)
    for (const y of [5, 6, 7, 8]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }
    const classicPx = await readPixel(page, 6, 5)
    expect(classicPx[3]).toBeGreaterThan(0)

    // 2. Enter Pixel to 3D workspace: verify Chickxel-inspired 3-zone layout + non-overlapping bounds
    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }
    await expect(page.locator('.workspace')).toHaveClass(/view-3d/)
    await expect(page.getByTestId('px3d-canvases-panel')).toBeVisible()
    await expect(page.getByTestId('px3d-minimap')).toBeVisible()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.getByTestId('px3d-palette-bar')).toBeVisible()
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await expect(page.getByTestId('px3d-contextual-bar')).toBeVisible()
    await expect(page.getByTestId('volumetric-face-strip')).toHaveCount(0)

    // Verify all 6 faces, mini-map nodes & initial provenance (Front = Drawn, Back = Auto mirror, Left = Empty)
    for (const faceId of ['front', 'back', 'right', 'left', 'top', 'bottom'] as const) {
      await expect(page.getByTestId(`vol-face-tab-${faceId}`)).toBeVisible()
      await expect(page.getByTestId(`px3d-minimap-face-${faceId}`)).toBeVisible()
    }
    await expect(page.getByTestId('vol-face-tab-front')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('px3d-face-provenance-front')).toHaveText('Drawn')
    await expect(page.getByTestId('px3d-face-provenance-back')).toHaveText('Auto mirror')
    await expect(page.getByTestId('px3d-face-provenance-left')).toHaveText('Empty')

    // Layout geometry check: 3 horizontal zones do not overlap and stay within viewport
    const layoutMetrics = await page.evaluate(() => {
      const canvases = document.querySelector('[data-testid="px3d-canvases-panel"]')?.getBoundingClientRect()
      const viewport = document.querySelector('.workspace-desktop.view-3d .viewport')?.getBoundingClientRect()
      const preview = document.querySelector('[data-testid="three-preview-pane"]')?.getBoundingClientRect()
      const ctxBar = document.querySelector('[data-testid="px3d-contextual-bar"]')?.getBoundingClientRect()
      if (!canvases || !viewport || !preview || !ctxBar) return null
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        canvases: { left: canvases.left, right: canvases.right, bottom: canvases.bottom },
        viewport: { left: viewport.left, right: viewport.right, bottom: viewport.bottom },
        preview: { left: preview.left, right: preview.right, bottom: preview.bottom },
        ctxBar: { top: ctxBar.top, bottom: ctxBar.bottom, right: ctxBar.right },
      }
    })
    expect(layoutMetrics).not.toBeNull()
    expect(layoutMetrics!.canvases.right).toBeLessThanOrEqual(layoutMetrics!.viewport.left + 2)
    expect(layoutMetrics!.viewport.right).toBeLessThanOrEqual(layoutMetrics!.preview.left + 2)
    expect(layoutMetrics!.preview.right).toBeLessThanOrEqual(layoutMetrics!.vw + 1)
    expect(layoutMetrics!.ctxBar.bottom).toBeLessThanOrEqual(layoutMetrics!.vh + 1)

    // Materialize Back auto-mirrored face -> becomes Drawn, then Clear -> reverts to Auto mirror
    await page.getByTestId('px3d-minimap-face-back').click()
    await expect(page.getByTestId('vol-face-tab-back')).toHaveAttribute('aria-selected', 'true')
    await page.getByTestId('px3d-face-materialize').click()
    await expect(page.getByTestId('px3d-face-provenance-back')).toHaveText('Drawn')
    await page.getByTestId('px3d-face-clear').click()
    await expect(page.getByTestId('px3d-face-provenance-back')).toHaveText('Auto mirror')

    // 3. Multi-View Onion Skin & Presets across Right, Back, Left, Top, Bottom
    await page.getByTestId('vol-face-tab-right').click()
    await expect(page.getByTestId('vol-face-tab-right')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
    await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()
    await expect(
      page.getByTestId('volumetric-cross-view-overlay').locator('.vol-cross-view-band'),
    ).not.toHaveCount(0)

    // Onion preset bar buttons (Off / Adjacent / Opposite / All)
    await page.getByTestId('px3d-onion-preset-off').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toHaveCount(0)
    await page.getByTestId('px3d-onion-preset-all').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()

    // Open Multi-View Onion Skin popover and verify all 5 non-active faces
    await page.getByTestId('vol-onion-settings-toggle').click()
    await expect(page.getByTestId('vol-onion-popover')).toBeVisible()
    for (const refId of ['front', 'back', 'left', 'top', 'bottom'] as const) {
      await expect(page.getByTestId(`vol-onion-face-${refId}`)).toBeVisible()
      await expect(page.getByTestId(`vol-onion-face-${refId}`)).toBeChecked()
    }
    await expect(page.getByTestId('vol-onion-face-right')).toHaveCount(0)

    await page.getByTestId('vol-onion-opacity').fill('60')
    await page.getByTestId('vol-onion-opacity').dispatchEvent('change')
    await expect(page.getByTestId('vol-onion-opacity-value')).toHaveText('60%')
    const opacityVal = await page
      .getByTestId('volumetric-cross-view-canvas')
      .evaluate((el) => getComputedStyle(el).opacity)
    expect(Number(opacityVal)).toBeCloseTo(0.6, 1)

    await page.getByTestId('vol-onion-guides').uncheck()
    await expect(page.getByTestId('volumetric-cross-view-guides')).toHaveCount(0)
    await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()
    await page.getByTestId('vol-onion-guides').check()
    await expect(page.getByTestId('volumetric-cross-view-guides')).toBeVisible()

    await page.getByTestId('vol-onion-face-front').uncheck()
    await expect(page.getByTestId('vol-onion-settings-toggle')).toContainText('4/5')
    await expect(page.getByTestId('volumetric-cross-view-guides')).toHaveCount(0)

    await page.getByTestId('vol-onion-reset').click()
    await expect(page.getByTestId('vol-onion-settings-toggle')).toContainText('5/5')
    await expect(page.getByTestId('vol-onion-opacity-value')).toHaveText('35%')
    await expect(page.getByTestId('volumetric-cross-view-guides')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('vol-onion-popover')).toHaveCount(0)

    // Toggle Onion Skin off/on without mutating pixels
    const beforeRefToggle = await readPixel(page, 7, 7)
    await page.getByTestId('vol-face-ref-toggle').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toHaveCount(0)
    await page.getByTestId('vol-face-ref-toggle').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
    expect(await readPixel(page, 7, 7)).toEqual(beforeRefToggle)

    // Paint Right face + Back asymmetric detail + Left + Top + Bottom footprints
    for (const y of [5, 6, 7, 8]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }
    await page.getByTestId('vol-face-tab-back').click()
    await expect(page.getByTestId('vol-face-tab-back')).toHaveAttribute('aria-selected', 'true')
    await clickPixel(page, 3, 10)
    for (const y of [5, 6, 7, 8]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }

    await page.getByTestId('vol-face-tab-left').click()
    await clickPixel(page, 7, 6)

    await page.getByTestId('vol-face-tab-top').click()
    for (const y of [6, 7, 8, 9]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }

    await page.getByTestId('vol-face-tab-bottom').click()
    await clickPixel(page, 7, 7)
    await expect(page.getByTestId('volumetric-cross-view-canvas')).toBeVisible()

    // Verify 3D preview stats and wireframe/finish controls
    await expect(page.getByTestId('three-preview-stats')).toContainText(/16×16×16/)
    const statsText = (await page.getByTestId('three-preview-stats').textContent()) ?? ''
    const voxelMatch = /(\d+)\s+voxels/i.exec(statsText)
    expect(voxelMatch).not.toBeNull()
    expect(Number(voxelMatch![1])).toBeGreaterThan(16)

    await page.getByTestId('three-wireframe-toggle').click()
    await expect(page.getByTestId('three-wireframe-toggle')).toHaveClass(/active/)
    await page.getByTestId('three-wireframe-toggle').click()
    await page.getByTestId('three-finish-gloss').click()
    await expect(page.getByTestId('three-finish-gloss')).toHaveClass(/active/)

    // 4. Resize Depth (D = 12) from left Canvases panel and confirm coupled resolutions update
    const depthInput = page.getByTestId('vol-dim-depth')
    await depthInput.fill('12')
    await depthInput.press('Enter')

    await expect(page.getByTestId('vol-face-tab-right')).toContainText('12×16')
    await expect(page.getByTestId('vol-face-tab-top')).toContainText('16×12')
    await expect(page.getByTestId('vol-face-tab-front')).toContainText('16×16')
    await expect(page.getByTestId('three-preview-stats')).toContainText(/16×16×12/)

    // Reconstruction controls in bottom bar
    await page.getByTestId('vol-fill-shell').click()
    await expect(page.getByTestId('vol-shell-thickness')).toBeVisible()
    await page.getByTestId('vol-fill-solid').click()
    await page.getByTestId('volumetric-reconstruct-btn').click()

    // 5. Export valid binary GLB from ExportModal 3D tab AND verify Onion Skin toggle leaves GLB identical
    await page.getByTestId('export-studio').click()
    await expect(page.getByTestId('export-modal')).toBeVisible()
    await page.getByTestId('export-tab-3d').click()
    await expect(page.getByTestId('export-3d-volumetric-summary')).toContainText('16×16×12')

    const [modalDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-glb-download').click(),
    ])
    expect(modalDownload.suggestedFilename()).toMatch(/\.glb$/i)
    const modalPath = await modalDownload.path()
    expect(modalPath).not.toBeNull()
    const modalBytes = await readFile(modalPath!)
    expect(modalBytes.byteLength).toBeGreaterThan(256)
    expect(modalBytes.subarray(0, 4).toString('ascii')).toBe('glTF')

    await page.getByTestId('vol-face-ref-toggle').click()
    const [viewportDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('three-export-glb').click(),
    ])
    expect(viewportDownload.suggestedFilename()).toMatch(/\.glb$/i)
    const vpPath = await viewportDownload.path()
    expect(vpPath).not.toBeNull()
    const vpBytes = await readFile(vpPath!)
    expect(vpBytes.byteLength).toBe(modalBytes.byteLength)
    expect(vpBytes.subarray(0, 4).toString('ascii')).toBe('glTF')

    // 6. Switch back to Classic 2D: original 2D pixel intact, zero 3D UI leaked, re-entering Pixel to 3D preserves Right/Back/Depth=12
    await page.getByTestId('view-mode-2d').click()
    await expect(page.getByTestId('px3d-canvases-panel')).toHaveCount(0)
    await expect(page.getByTestId('three-preview-pane')).toHaveCount(0)
    await expect(page.getByTestId('px3d-contextual-bar')).toHaveCount(0)
    expect(await readPixel(page, 6, 5)).toEqual(classicPx)

    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }
    await expect(page.getByTestId('three-preview-stats')).toContainText(/16×16×12/)
    await expect(page.getByTestId('px3d-face-provenance-back')).toHaveText('Drawn')

    // 7. Responsive settings popover audit on desktop
    await page.getByTestId('settings').click()
    await expect(page.getByTestId('settings-tab-appearance')).toBeVisible()
    await assertSettingsSectionsFitWithoutOverflow(page)
    await page.keyboard.press('Escape')

    expect(errors).toEqual([])
  })

  test('mobile 390x844: Pixel to 3D submode toggle (Draw Surface vs 3D Preview), 6-view switcher, Onion Skin popover & settings fit without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page, { colorMode: 'rgba8', backgroundKind: 'transparent' })

    // Paint a pixel in Classic 2D on Front first
    await clickPixel(page, 6, 6)

    // Switch to Pixel to 3D from the compact workspace menu
    await page.getByTestId('editor-mode-trigger').click()
    await expect(page.getByTestId('view-mode-split')).toHaveCount(0)
    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }

    await expect(page.getByTestId('px3d-mobile-submode')).toBeVisible()
    await expect(page.getByTestId('volumetric-face-strip')).toBeVisible()
    await expect(page.getByTestId('volumetric-face-strip')).toHaveClass(/is-mobile/)

    // Switch to Right face and open Multi-View Onion Skin popover on mobile
    await page.getByTestId('vol-face-tab-right').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
    await page.getByTestId('vol-onion-settings-toggle').click()
    const popover = page.getByTestId('vol-onion-popover')
    await expect(popover).toBeVisible()

    const popoverFits = await popover.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1
    })
    expect(popoverFits).toBe(true)

    await page.getByTestId('vol-onion-face-front').uncheck()
    await expect(page.getByTestId('vol-onion-settings-toggle')).toContainText('4/5')
    await page.getByTestId('vol-onion-reset').click()
    await expect(page.getByTestId('vol-onion-settings-toggle')).toContainText('5/5')
    await page.keyboard.press('Escape')

    // Toggle mobile submode to 3D Preview and back to Draw Surface
    await page.getByTestId('px3d-mobile-submode-3d').click()
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await page.getByTestId('px3d-mobile-submode-draw').click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()

    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    )
    expect(pageOverflow).toBe(true)

    // Open mobile Settings -> audit Appearance & Workspace section:nth-of-type(2) fit
    await page.getByTestId('mobile-more-btn').click()
    await page.getByTestId('settings').click()
    await expect(page.getByTestId('settings-tab-appearance')).toBeVisible()
    await assertSettingsSectionsFitWithoutOverflow(page)

    expect(errors).toEqual([])
  })
})
