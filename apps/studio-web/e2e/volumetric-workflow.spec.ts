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

test.describe('Pixel to 3D Volumetric Workflow & Responsive Settings', () => {
  test('desktop: classic 2D isolation, 6-view drawing, cross-view overlay, 3D resize, GLB export & responsive settings', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await create16x16TransparentRgbaProject(page)

    // 1. Classic 2D baseline keeps volumetric UI hidden
    await expect(page.getByTestId('volumetric-face-strip')).toHaveCount(0)
    await expect(page.getByTestId('volumetric-side-controls')).toHaveCount(0)
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toHaveCount(0)

    // Paint classic 2D artwork foreground block in center (x=6..9, y=5..8)
    for (const y of [5, 6, 7, 8]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }
    const paintedPx = await readPixel(page, 6, 5)
    expect(paintedPx[3]).toBeGreaterThan(0)

    // 2. Activate 6-View Volumetric workflow via Split View
    await page.getByTestId('view-mode-split').click()
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await page.getByTestId('three-enable-volumetric-btn').click()

    await expect(page.getByTestId('volumetric-face-strip')).toBeVisible()
    for (const faceId of ['front', 'back', 'right', 'left', 'top', 'bottom'] as const) {
      await expect(page.getByTestId(`vol-face-tab-${faceId}`)).toBeVisible()
    }
    await expect(page.getByTestId('vol-face-tab-front')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('vol-face-tab-front').locator('.vol-face-tab-dot')).toBeVisible()

    // 3. Draw across multiple orthographic views and verify cross-view reference guide overlay
    await page.getByTestId('vol-face-tab-right').click()
    await expect(page.getByTestId('vol-face-tab-right')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
    await expect(
      page.getByTestId('volumetric-cross-view-overlay').locator('.vol-cross-view-band'),
    ).not.toHaveCount(0)

    // Toggle cross-view reference overlay off/on without mutating pixels
    const beforeRefToggle = await readPixel(page, 7, 7)
    await page.getByTestId('vol-face-ref-toggle').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toHaveCount(0)
    await page.getByTestId('vol-face-ref-toggle').click()
    await expect(page.getByTestId('volumetric-cross-view-overlay')).toBeVisible()
    expect(await readPixel(page, 7, 7)).toEqual(beforeRefToggle)

    // Paint Right face + Back asymmetric detail + Top footprint
    for (const y of [5, 6, 7, 8]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }
    await page.getByTestId('vol-face-tab-back').click()
    await expect(page.getByTestId('vol-face-tab-back')).toHaveAttribute('aria-selected', 'true')
    await clickPixel(page, 3, 10)
    for (const y of [5, 6, 7, 8]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }

    await page.getByTestId('vol-face-tab-top').click()
    for (const y of [6, 7, 8, 9]) {
      await dragPixels(page, { x: 6, y }, { x: 9, y })
    }

    await expect(page.getByTestId('three-preview-stats')).toContainText(/16×16×16/)
    const statsText = (await page.getByTestId('three-preview-stats').textContent()) ?? ''
    const voxelMatch = /(\d+)\s+voxels/i.exec(statsText)
    expect(voxelMatch).not.toBeNull()
    expect(Number(voxelMatch![1])).toBeGreaterThan(16)

    // 4. Resize Depth (D = 12) and confirm coupled orthographic face resolutions update
    if (!(await page.getByTestId('volumetric-side-controls').isVisible())) {
      await page.getByTestId('three-controls-toggle').click()
    }
    await expect(page.getByTestId('volumetric-side-controls')).toBeVisible()
    const depthInput = page.getByTestId('vol-dim-depth')
    await depthInput.fill('12')
    await depthInput.press('Enter')

    await expect(page.getByTestId('vol-face-tab-right')).toContainText('12×16')
    await expect(page.getByTestId('vol-face-tab-top')).toContainText('16×12')
    await expect(page.getByTestId('vol-face-tab-front')).toContainText('16×16')
    await expect(page.getByTestId('three-preview-stats')).toContainText(/16×16×12/)

    // 5. Export valid binary GLB from ExportModal 3D tab AND directly from 3D viewport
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

    // Also test viewport quick-export GLB button
    const [viewportDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('three-export-glb').click(),
    ])
    expect(viewportDownload.suggestedFilename()).toMatch(/\.glb$/i)
    const vpPath = await viewportDownload.path()
    expect(vpPath).not.toBeNull()
    const vpBytes = await readFile(vpPath!)
    expect(vpBytes.byteLength).toBeGreaterThan(256)
    expect(vpBytes.subarray(0, 4).toString('ascii')).toBe('glTF')

    // 6. Responsive settings popover audit on desktop
    await page.getByTestId('settings').click()
    await expect(page.getByTestId('settings-tab-appearance')).toBeVisible()
    await assertSettingsSectionsFitWithoutOverflow(page)
    await page.keyboard.press('Escape')

    expect(errors).toEqual([])
  })

  test('mobile 390x844: 6-view volumetric switcher & settings section(2) fit without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await openEditor(page, { colorMode: 'rgba8', backgroundKind: 'transparent' })

    // Open mobile menu -> switch to Split view & enable Volumetric
    await page.getByTestId('mobile-more-btn').click()
    await page.getByTestId('view-mode-split').click()
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await page.getByTestId('three-enable-volumetric-btn').click()

    await expect(page.getByTestId('volumetric-face-strip')).toBeVisible()
    await expect(page.getByTestId('volumetric-face-strip')).toHaveClass(/is-mobile/)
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
