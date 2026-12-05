import { expect, test } from '@playwright/test'

test.describe('PXLB Landing Page V2 — Digital Craftsmanship', () => {
  test('renders paper-and-ink hero specimen, real studio captures, 2D-to-3D darkroom, asymmetric masonry inspector, and responsive layouts', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    const viewports = [
      { width: 1440, height: 900, mobile: false },
      { width: 768, height: 1024, mobile: false },
      { width: 390, height: 844, mobile: true },
    ] as const

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/')

      await expect(page.getByTestId('studio-landing-page')).toBeVisible()
      await expect(page.getByTestId('landing-hero-3d-stage')).toBeVisible()

      const headerBox = await page.locator('.pxlb-nav-wrap').boundingBox()
      expect(headerBox?.height ?? 0).toBeGreaterThan(0)
      expect(headerBox?.height ?? 0).toBeLessThanOrEqual(vp.height * 0.15)

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

      if (vp.mobile) {
        const startBox = await page.getByTestId('landing-start-creating').boundingBox()
        const exploreBox = await page.getByTestId('landing-explore-community').boundingBox()
        expect(startBox?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(exploreBox?.height ?? 0).toBeGreaterThanOrEqual(44)
      }
    }

    // Desktop interactions
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.locator('.landing-hero-webgl')).toBeVisible()

    await page.getByTestId('hero-stage-sprite').click()
    await expect(page.getByTestId('hero-stage-code')).toContainText('Z = 0')
    await page.getByTestId('hero-stage-relief').click()
    await expect(page.getByTestId('hero-stage-code')).toContainText('LAYERED')
    await page.getByTestId('hero-stage-volumetric').click()
    await expect(page.getByTestId('hero-stage-code')).toContainText('3D VOXEL')

    // Studio showcase switches genuine Studio screenshots cleanly
    await expect(page.getByTestId('studio-active-screenshot')).toHaveAttribute(
      'src',
      '/landing/studio-screen-canvas.png',
    )
    await page.getByTestId('studio-tab-animation').click()
    await expect(page.getByTestId('studio-active-screenshot')).toHaveAttribute(
      'src',
      '/landing/studio-screen-timeline.png',
    )
    await page.getByTestId('studio-tab-palettes').click()
    await expect(page.getByTestId('studio-active-screenshot')).toHaveAttribute(
      'src',
      '/landing/studio-screen-palette.png',
    )
    await page.getByTestId('studio-tab-threeD').click()
    await expect(page.getByTestId('studio-active-screenshot')).toHaveAttribute(
      'src',
      '/landing/studio-screen-3d.png',
    )

    // 2D-to-3D Darkroom bench
    const labStage = page.getByTestId('landing-2d3d-stage')
    await labStage.scrollIntoViewIfNeeded()
    await expect(page.locator('.landing-lab-webgl')).toBeVisible()
    await page.getByTestId('lab-mode-layers').click()
    await expect(page.getByTestId('lab-mode-layers')).toHaveAttribute('aria-selected', 'true')
    await page.getByTestId('lab-subject-gem').click()
    await expect(page.getByTestId('lab-subject-gem')).toHaveAttribute('aria-selected', 'true')
    await page.getByTestId('landing-2d3d-reset').click()

    // Asymmetric masonry interactive specimen inspector modal
    await page.getByTestId('gallery-item-cliffside-shrine').click()
    await expect(page.getByTestId('gallery-inspector-modal')).toBeVisible()
    await page.getByTestId('inspector-zoom-toggle').click()
    await page.getByTestId('inspector-close').click()
    await expect(page.getByTestId('gallery-inspector-modal')).toHaveCount(0)

    // Ensure all rendered images load properly
    const brokenImages = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLImageElement>('img')).filter(
        (img) => img.complete && img.naturalWidth === 0,
      ).length,
    )
    expect(brokenImages).toBe(0)
    expect(errors).toEqual([])
  })

  test('supports reduced-motion and graceful WebGL fallback without errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === 'webgl' || type === 'webgl2') return null
        return (orig as (this: HTMLCanvasElement, contextId: string, ...rest: unknown[]) => unknown).apply(
          this,
          [type, ...args],
        )
      } as typeof orig
    })

    await page.goto('/')
    await expect(page.getByTestId('studio-landing-page')).toBeVisible()
    await expect(page.getByTestId('landing-hero-fallback')).toBeVisible()
    await page.getByTestId('landing-2d3d-stage').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('landing-2d3d-fallback')).toBeVisible()
    expect(errors).toEqual([])
  })
})
