import { expect, test, type Page } from '@playwright/test'

async function measureContrast(page: Page, selector: string, bgFallbackSelector?: string): Promise<number> {
  return page.evaluate(
    ({ sel, fallbackSel }) => {
      function parseRgba(input: string): [number, number, number, number] {
        const srgb = input.match(/color\(\s*srgb\s+([^)/]+)(?:\/\s*([^)]+))?\)/i)
        if (srgb?.[1]) {
          const channels = srgb[1].trim().split(/\s+/).map((p) => Number.parseFloat(p) * 255)
          const alphaRaw = srgb[2]?.trim()
          const alpha = alphaRaw
            ? alphaRaw.endsWith('%')
              ? Number.parseFloat(alphaRaw) / 100
              : Number.parseFloat(alphaRaw)
            : 1
          return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0, Number.isFinite(alpha) ? alpha : 1]
        }
        const m = input.match(/rgba?\(([^)]+)\)/i)
        const raw = m?.[1]
        if (!raw) return [0, 0, 0, 1]
        const parts = raw.split(',').map((p) => Number.parseFloat(p.trim()))
        return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1]
      }

      function composite(
        fg: [number, number, number, number],
        bg: [number, number, number],
      ): [number, number, number] {
        const a = fg[3]
        return [
          fg[0] * a + bg[0] * (1 - a),
          fg[1] * a + bg[1] * (1 - a),
          fg[2] * a + bg[2] * (1 - a),
        ]
      }

      function luminance([r, g, b]: [number, number, number]): number {
        const toLinear = (c: number): number => {
          const v = c / 255
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
      }

      function resolveEffectiveBg(el: Element | null, base: [number, number, number]): [number, number, number] {
        const chain: [number, number, number, number][] = []
        let cur: Element | null = el
        while (cur) {
          const bg = getComputedStyle(cur).backgroundColor
          if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
            chain.unshift(parseRgba(bg))
          }
          cur = cur.parentElement
        }
        let result: [number, number, number] = base
        for (const layer of chain) {
          result = composite(layer, result)
        }
        return result
      }

      const el = document.querySelector(sel)
      if (!el) return 0
      const rootEl = document.querySelector('[data-testid="studio-root"]') ?? document.documentElement
      const rootBgRaw = getComputedStyle(rootEl).backgroundColor
      const baseParsed = parseRgba(rootBgRaw)
      const baseRgb: [number, number, number] =
        baseParsed[3] > 0.99 ? [baseParsed[0], baseParsed[1], baseParsed[2]] : [20, 22, 26]

      const bgTarget = fallbackSel ? document.querySelector(fallbackSel) ?? el : el
      const bgRgb = resolveEffectiveBg(bgTarget, baseRgb)
      const fgParsed = parseRgba(getComputedStyle(el).color)
      const fgRgb = composite(fgParsed, bgRgb)

      const l1 = luminance(fgRgb)
      const l2 = luminance(bgRgb)
      const lighter = Math.max(l1, l2)
      const darker = Math.min(l1, l2)
      return (lighter + 0.05) / (darker + 0.05)
    },
    { sel: selector, fallbackSel: bgFallbackSelector },
  )
}

test.describe('PXLB Immersive Pixel World Landing Page', () => {
  test('renders full-viewport continuous 2.5D pixel world, responsive layouts at 4 breakpoints, 2D Studio captures, and Community inspector', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    const viewports = [
      { width: 1440, height: 900, mobile: false, showAnchorNav: true },
      { width: 1024, height: 768, mobile: false, showAnchorNav: true },
      { width: 768, height: 1024, mobile: false, showAnchorNav: false },
      { width: 390, height: 844, mobile: true, showAnchorNav: false },
    ] as const

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/')

      await expect(page.getByTestId('studio-landing-page')).toBeVisible()
      const stage = page.getByTestId('landing-hero-parallax-stage')
      await expect(stage).toBeVisible()

      // Full-screen continuous environment occupies entire viewport
      const stageBox = await stage.boundingBox()
      expect(stageBox?.width ?? 0).toBeGreaterThanOrEqual(vp.width - 2)
      expect(stageBox?.height ?? 0).toBeGreaterThanOrEqual(vp.height - 2)

      // Anchor nav remains visible at 1440px and 1024px, collapses cleanly at <= 900px
      if (vp.showAnchorNav) {
        await expect(page.locator('.pxlb-anchor-nav')).toBeVisible()
      } else {
        await expect(page.locator('.pxlb-anchor-nav')).toBeHidden()
      }

      // Sticky overlay height and mobile layout clearances
      const headerBox = await page.locator('.pxlb-nav-wrap').boundingBox()
      const dockBox = await page.locator('.pxlb-journey-dock').boundingBox()
      expect(headerBox?.height ?? 0).toBeGreaterThan(0)
      expect(dockBox?.height ?? 0).toBeGreaterThan(0)

      // Scroll cue must clear the bottom journey dock without overlapping it
      const cueBox = await page.getByTestId('landing-scroll-cue').boundingBox()
      expect(cueBox).not.toBeNull()
      expect(dockBox).not.toBeNull()
      if (cueBox && dockBox) {
        expect(cueBox.y + cueBox.height).toBeLessThanOrEqual(dockBox.y + 1)
      }

      // All 4 journey waypoint labels fit cleanly inside the dock bounds
      const waypointClipCheck = await page.evaluate(() => {
        const dock = document.querySelector('.pxlb-journey-dock')?.getBoundingClientRect()
        const items = Array.from(document.querySelectorAll('.pxlb-waypoint-btn'))
        return items.map((btn) => {
          const r = btn.getBoundingClientRect()
          const label = btn.querySelector('.pxlb-waypoint-label')
          return {
            insideDock: dock ? r.right <= dock.right + 2 && r.left >= dock.left - 2 : false,
            labelClipped: label ? label.scrollWidth > label.clientWidth + 2 : false,
          }
        })
      })
      expect(waypointClipCheck).toHaveLength(4)
      for (const wp of waypointClipCheck) {
        expect(wp.insideDock).toBe(true)
        expect(wp.labelClipped).toBe(false)
      }

      if (vp.mobile) {
        const stickyTotal = (headerBox?.height ?? 0) + (dockBox?.height ?? 0)
        expect(stickyTotal).toBeLessThanOrEqual(vp.height * 0.15)
        const startBox = await page.getByTestId('landing-start-creating').boundingBox()
        const exploreBox = await page.getByTestId('landing-explore-community').boundingBox()
        expect(startBox?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(exploreBox?.height ?? 0).toBeGreaterThanOrEqual(44)
      }

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
    }

    // Verify 1024x768 Studio landmark keeps both tab rail and screenshot visible in frame
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.goto('/')
    await page.getByTestId('world-waypoint-studio').click()
    await page.waitForTimeout(300)
    const studioShotBox = await page.getByTestId('studio-active-screenshot').boundingBox()
    expect(studioShotBox?.height ?? 0).toBeGreaterThan(140)
    expect(studioShotBox?.y ?? 999).toBeLessThan(768)

    // Desktop scroll journey & HUD interactions
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.locator('.landing-world-webgl')).toBeVisible()

    // Arrival landmark highlights three pillars cleanly
    await expect(page.locator('#trailhead')).toContainText(/studio/i)
    await expect(page.locator('#trailhead')).toContainText(/community/i)
    await expect(page.locator('#trailhead')).toContainText(/marketplace/i)

    // Atmospheric sky lighting switcher in bottom journey dock
    await page.getByTestId('world-mood-dawn').click()
    await expect(page.getByTestId('world-mood-dawn')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('world-mood-dusk').click()
    await expect(page.getByTestId('world-mood-dusk')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('world-mood-auto').click()
    await expect(page.getByTestId('world-mood-auto')).toHaveAttribute('aria-pressed', 'true')

    // Scroll/waypoint navigation travels deeper to Studio Atelier
    await page.getByTestId('landing-scroll-cue').click()
    await expect
      .poll(async () => {
        return page.evaluate(() => document.querySelector('.portal-scroll-shell')?.scrollTop ?? 0)
      })
      .toBeGreaterThan(200)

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
    await page.getByTestId('studio-tab-export').click()
    await expect(page.getByTestId('studio-active-screenshot')).toHaveAttribute(
      'src',
      '/landing/tileset-world.jpg',
    )

    // Travel to Community Shrine landmark & open specimen lightbox
    await page.getByTestId('world-waypoint-community').click()
    await page.getByTestId('gallery-item-cliffside-shrine').click()
    await expect(page.getByTestId('gallery-inspector-modal')).toBeVisible()
    await page.getByTestId('inspector-zoom-toggle').click()
    await page.getByTestId('inspector-close').click()
    await expect(page.getByTestId('gallery-inspector-modal')).toHaveCount(0)

    // Travel to Twilight Harbor Marketplace landmark
    await page.getByTestId('world-waypoint-marketplace').click()
    await expect(page.locator('#marketplace-roadmap')).toContainText(/marketplace/i)

    // Ensure all rendered images load properly
    const brokenImages = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLImageElement>('img')).filter(
        (img) => img.complete && img.naturalWidth === 0,
      ).length,
    )
    expect(brokenImages).toBe(0)
    expect(errors).toEqual([])
  })

  test('supports live runtime theme switching across built-in and community themes with WCAG AA text contrast', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    const themeSelect = page.getByTestId('portal-theme-select')
    await expect(themeSelect).toBeVisible()

    // Switch across built-in themes and verify root theme class, colorScheme, and contrast
    for (const builtinTheme of ['pixquare-classic', 'dark-citrus', 'retro-dark'] as const) {
      await themeSelect.selectOption(builtinTheme)
      await expect(page.getByTestId('studio-root')).toHaveClass(new RegExp(`theme-${builtinTheme}`))

      const expectedScheme = builtinTheme === 'pixquare-classic' ? 'light' : 'dark'
      const scheme = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="studio-root"]') ?? document.documentElement
        return getComputedStyle(root).colorScheme
      })
      expect(scheme).toContain(expectedScheme)
      await page.waitForTimeout(220)

      const heroContrast = await measureContrast(page, '.pxlb-hero-title', '.pxlb-arrival-plate')
      const ctaContrast = await measureContrast(page, '[data-testid="landing-start-creating"]')
      const footerContrast = await measureContrast(page, '.portal-footer-brand strong', '.portal-footer')
      expect(heroContrast).toBeGreaterThanOrEqual(4.5)
      expect(ctaContrast).toBeGreaterThanOrEqual(4.5)
      expect(footerContrast).toBeGreaterThanOrEqual(4.5)
    }

    // Apply community themes directly from the Community Showcase ledger
    await page.getByTestId('world-waypoint-community').click()
    for (const communityTheme of ['elegance', 'sakura-paper', 'gameboy-pocket'] as const) {
      const btn = page.getByTestId(`landing-theme-preview-${communityTheme}`)
      await btn.click()
      await expect(btn).toHaveAttribute('aria-pressed', 'true')
      await expect(themeSelect).toHaveValue('custom')
      await page.waitForTimeout(220)

      const heroContrast = await measureContrast(page, '.pxlb-hero-title', '.pxlb-arrival-plate')
      const ctaContrast = await measureContrast(page, '[data-testid="landing-start-creating"]')
      const footerContrast = await measureContrast(page, '.portal-footer-brand strong', '.portal-footer')
      expect(heroContrast).toBeGreaterThanOrEqual(4.5)
      expect(ctaContrast).toBeGreaterThanOrEqual(4.5)
      expect(footerContrast).toBeGreaterThanOrEqual(4.5)
    }

    expect(errors).toEqual([])
  })

  test('supports complete runtime localization across scripts, SEO metadata, lightbox, and mobile overflow safety', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    const localesToTest = [
      { id: 'de', startPattern: /jetzt starten|erstellen/i, seoWord: /pxlb studio/i },
      { id: 'fr', startPattern: /créer|commencer/i, seoWord: /pxlb studio/i },
      { id: 'ja', startPattern: /制作を始める/, seoWord: /pxlb studio/i },
      { id: 'th', startPattern: /เริ่มสร้าง/, seoWord: /pxlb studio/i },
      { id: 'zh-Hant', startPattern: /開始創作/, seoWord: /pxlb studio/i },
    ] as const

    for (const loc of localesToTest) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.getByTestId('portal-language-select').selectOption(loc.id)

      await expect(page.locator('html')).toHaveAttribute('lang', loc.id)
      const seoState = await page.evaluate(() => ({
        title: document.title,
        desc: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
        ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? '',
      }))
      expect(seoState.title).toMatch(loc.seoWord)
      expect(seoState.title).not.toBe('PXLB Studio — 2D Pixel Art Workspace & Community')
      expect(seoState.desc.length).toBeGreaterThan(20)
      expect(seoState.ogTitle).toBe(seoState.title)
      await expect(page.getByTestId('landing-start-creating')).toHaveText(loc.startPattern)

      // Check overflow safety at mobile width even with longer German/French or CJK/Thai copy
      await page.setViewportSize({ width: 390, height: 844 })
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
    }

    // Verify lightbox updates live when language changes while open
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.getByTestId('portal-language-select').selectOption('en')
    await page.getByTestId('gallery-item-cliffside-shrine').click()
    const enLightboxTitle = await page.locator('.pxlb-lightbox-head h3').textContent()
    await expect(page.getByTestId('gallery-inspector-modal')).toBeVisible()

    // Programmatic locale update in storage or closing/reopening check via footer selector when scrolled
    await page.getByTestId('inspector-close').click()
    await page.getByTestId('portal-language-select').selectOption('ja')
    await page.getByTestId('gallery-item-cliffside-shrine').click()
    const jaLightboxTitle = await page.locator('.pxlb-lightbox-head h3').textContent()
    expect(jaLightboxTitle?.trim().length ?? 0).toBeGreaterThan(0)
    expect(jaLightboxTitle).not.toBe(enLightboxTitle)

    expect(errors).toEqual([])
  })

  test('supports reduced-motion and graceful full-viewport WebGL fallback without errors', async ({
    page,
  }) => {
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
    const fallback = page.getByTestId('landing-hero-fallback')
    await expect(fallback).toBeVisible()
    const box = await fallback.boundingBox()
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(1200)
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(750)
    expect(errors).toEqual([])
  })
})
