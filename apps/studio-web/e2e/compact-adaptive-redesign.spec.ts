import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

const SHOT_DIR = process.env.PXLB_SCREENSHOT_DIR ?? ''
const PHASE = process.env.PXLB_CAPTURE_PHASE ?? 'verify'
const METRICS_FILE = process.env.PXLB_METRICS_FILE ?? ''
const RED: readonly [number, number, number, number] = [229, 72, 77, 255]

interface ViewportMetrics {
  readonly label: string
  readonly width: number
  readonly height: number
  readonly mode: string
  readonly orientation: string
  readonly headerHeight: number
  readonly mobileTopbarHeight: number | null
  readonly mobileToolstripHeight: number | null
  readonly mobileBottomDockHeight: number | null
  readonly desktopBottomDockHeight: number | null
  readonly statusbarHeight: number | null
  readonly usableStageWidth: number
  readonly usableStageHeight: number
  readonly usableStageAreaPct: number
  readonly canvasRect: { x: number; y: number; width: number; height: number }
  readonly minMobileTouchW: number | null
  readonly minMobileTouchH: number | null
  readonly overflowX: number
  readonly docTitleWidth: number
  readonly docTitleText: string
  readonly toolstripWrapped: boolean
  readonly clippedPrimaryTools: number
  readonly contextRailOverflowY: number
}

async function measureViewport(page: Page, label: string, width: number, height: number): Promise<ViewportMetrics> {
  return page.evaluate(
    ({ label: lbl, width: vpW, height: vpH }) => {
      const root = document.querySelector<HTMLElement>('[data-testid="studio-root"]')
      const mode = root?.getAttribute('data-workspace-mode') ?? 'unknown'
      const orientation = root?.getAttribute('data-workspace-orientation') ?? 'unknown'
      const canvasEl = document.querySelector<HTMLElement>('[data-testid="editor-canvas"]')
      const canvasBox = canvasEl?.getBoundingClientRect()

      const mobileRegion = document.querySelector<HTMLElement>('.mobile-top-region')
      const mobileTopbar = document.querySelector<HTMLElement>('[data-testid="mobile-topbar"]')
      const mobileToolstrip = document.querySelector<HTMLElement>('[data-testid="mobile-toolstrip"]')
      const mobileBottomDock = document.querySelector<HTMLElement>('[data-testid="mobile-bottom-dock"]')

      const topHud = document.querySelector<HTMLElement>('.top-hud')
      const desktopDock = document.querySelector<HTMLElement>('.bottom-dock')
      const statusbar = document.querySelector<HTMLElement>('.statusbar')
      const sliderRail = document.querySelector<HTMLElement>('[data-testid="slider-rail"]')
      const contextRail = document.querySelector<HTMLElement>('[data-testid="contextual-menu"]')
      const docTitleEl = document.querySelector<HTMLElement>('[data-testid="document-title"]')

      let headerHeight = 0
      let usableStageWidth = vpW
      let usableStageHeight = vpH

      if (mode === 'mobile') {
        const topRect = mobileRegion?.getBoundingClientRect()
        const stripRect = mobileToolstrip?.getBoundingClientRect()
        const dockRect = mobileBottomDock?.getBoundingClientRect()
        if (orientation === 'landscape') {
          headerHeight = Math.round(mobileTopbar?.getBoundingClientRect().height ?? 0)
          const topEdge = mobileTopbar?.getBoundingClientRect().bottom ?? 0
          const leftEdge = stripRect ? stripRect.right : 0
          const bottomEdge = dockRect ? dockRect.top : vpH
          usableStageWidth = Math.max(0, Math.round(vpW - leftEdge))
          usableStageHeight = Math.max(0, Math.round(bottomEdge - topEdge))
        } else {
          headerHeight = Math.round(topRect?.height ?? 0)
          const topEdge = topRect ? topRect.bottom : 0
          const bottomEdge = dockRect ? dockRect.top : vpH
          usableStageWidth = vpW
          usableStageHeight = Math.max(0, Math.round(bottomEdge - topEdge))
        }
      } else {
        const hudRect = topHud?.getBoundingClientRect()
        const dockRect = desktopDock?.getBoundingClientRect()
        const statusRect = statusbar?.getBoundingClientRect()
        const railRect = sliderRail?.getBoundingClientRect()
        const ctxRect = contextRail?.getBoundingClientRect()
        headerHeight = Math.round(hudRect ? hudRect.bottom : 0)
        const topEdge = hudRect ? hudRect.bottom : 0
        const bottomEdge = dockRect ? dockRect.top : statusRect ? statusRect.top : vpH
        const leftEdge = railRect ? railRect.right : 0
        const rightEdge = ctxRect ? ctxRect.left : vpW
        usableStageWidth = Math.max(0, Math.round(rightEdge - leftEdge))
        usableStageHeight = Math.max(0, Math.round(bottomEdge - topEdge))
      }

      const touchBtns =
        mode === 'mobile'
          ? Array.from(
              document.querySelectorAll<HTMLElement>(
                '[data-testid="mobile-topbar"] button, [data-testid="mobile-toolstrip"] button, [data-testid="mobile-bottom-dock"] button',
              ),
            )
              .map((el) => el.getBoundingClientRect())
              .filter((r) => r.width > 0 && r.height > 0)
          : []

      const primaryContainer = document.querySelector<HTMLElement>('.mobile-toolstrip-primary')
      const primaryContainerRect = primaryContainer?.getBoundingClientRect()
      const primaryBtns = Array.from(
        document.querySelectorAll<HTMLElement>('.mobile-toolstrip-primary button'),
      ).map((b) => b.getBoundingClientRect())

      const toolstripWrapped =
        primaryBtns.length > 1 &&
        (orientation === 'landscape'
          ? Math.max(...primaryBtns.map((r) => Math.round(r.left))) -
              Math.min(...primaryBtns.map((r) => Math.round(r.left))) >
            6
          : Math.max(...primaryBtns.map((r) => Math.round(r.top))) -
              Math.min(...primaryBtns.map((r) => Math.round(r.top))) >
            6)

      const clippedPrimaryTools =
        primaryContainerRect === undefined
          ? 0
          : primaryBtns.filter(
              (r) =>
                r.right > primaryContainerRect.right + 1 ||
                r.left < primaryContainerRect.left - 1,
            ).length

      const contextRailOverflowY = contextRail
        ? Math.max(0, Math.round(contextRail.scrollHeight - contextRail.clientHeight))
        : 0

      return {
        label: lbl,
        width: vpW,
        height: vpH,
        mode,
        orientation,
        headerHeight,
        mobileTopbarHeight: mobileTopbar ? Math.round(mobileTopbar.getBoundingClientRect().height) : null,
        mobileToolstripHeight: mobileToolstrip ? Math.round(mobileToolstrip.getBoundingClientRect().height) : null,
        mobileBottomDockHeight: mobileBottomDock ? Math.round(mobileBottomDock.getBoundingClientRect().height) : null,
        desktopBottomDockHeight: desktopDock ? Math.round(desktopDock.getBoundingClientRect().height) : null,
        statusbarHeight: statusbar ? Math.round(statusbar.getBoundingClientRect().height) : null,
        usableStageWidth,
        usableStageHeight,
        usableStageAreaPct: Number((((usableStageWidth * usableStageHeight) / (vpW * vpH)) * 100).toFixed(1)),
        canvasRect: {
          x: Math.round(canvasBox?.x ?? 0),
          y: Math.round(canvasBox?.y ?? 0),
          width: Math.round(canvasBox?.width ?? 0),
          height: Math.round(canvasBox?.height ?? 0),
        },
        minMobileTouchW:
          touchBtns.length > 0 ? Math.round(Math.min(...touchBtns.map((r) => r.width)) * 10) / 10 : null,
        minMobileTouchH:
          touchBtns.length > 0 ? Math.round(Math.min(...touchBtns.map((r) => r.height)) * 10) / 10 : null,
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        docTitleWidth: docTitleEl ? Math.round(docTitleEl.getBoundingClientRect().width) : 0,
        docTitleText: docTitleEl?.textContent?.trim() ?? '',
        toolstripWrapped,
        clippedPrimaryTools,
        contextRailOverflowY,
      }
    },
    { label, width, height },
  )
}

async function maybeShot(page: Page, filename: string): Promise<void> {
  if (!SHOT_DIR) return
  mkdirSync(SHOT_DIR, { recursive: true })
  await page.screenshot({ path: path.join(SHOT_DIR, filename) })
}

const TARGET_VIEWPORTS = [
  { label: 'small_mobile_360x640', width: 360, height: 640 },
  { label: 'large_mobile_430x932', width: 430, height: 932 },
  { label: 'mobile_390x844', width: 390, height: 844 },
  { label: 'mobile_landscape_844x390', width: 844, height: 390 },
  { label: 'tablet_768x1024', width: 768, height: 1024 },
  { label: 'desktop_1280x800', width: 1280, height: 800 },
  { label: 'desktop_1440x900', width: 1440, height: 900 },
  { label: 'wide_desktop_1920x1080', width: 1920, height: 1080 },
] as const

test.describe('compact adaptive workspace redesign', () => {
  test('measures layout metrics across mobile, tablet, standard desktop, and wide desktop', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const collected: ViewportMetrics[] = []

    for (const vp of TARGET_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await openEditor(page)
      const metrics = await measureViewport(page, vp.label, vp.width, vp.height)
      collected.push(metrics)

      await maybeShot(page, `${PHASE}_${vp.label}.png`)

      if (PHASE !== 'before') {
        expect(metrics.overflowX, `${vp.label} horizontal overflow`).toBeLessThanOrEqual(1)
        expect(metrics.docTitleWidth, `${vp.label} keeps project title visible`).toBeGreaterThan(24)
        if (metrics.mode === 'mobile' && metrics.orientation === 'portrait') {
          expect(metrics.headerHeight, `${vp.label} mobile combined header <= 104px`).toBeLessThanOrEqual(104)
          expect(metrics.toolstripWrapped, `${vp.label} mobile toolstrip stays single-row`).toBe(false)
          expect(metrics.clippedPrimaryTools, `${vp.label} primary tools unclipped`).toBe(0)
          expect(metrics.minMobileTouchW!, `${vp.label} touch width >= 44px`).toBeGreaterThanOrEqual(44)
          expect(metrics.minMobileTouchH!, `${vp.label} touch height >= 44px`).toBeGreaterThanOrEqual(44)
        } else if (metrics.mode === 'mobile' && metrics.orientation === 'landscape') {
          expect(metrics.headerHeight, `${vp.label} mobile landscape topbar <= 52px`).toBeLessThanOrEqual(52)
          expect(metrics.toolstripWrapped, `${vp.label} landscape toolstrip single-col`).toBe(false)
          expect(metrics.minMobileTouchW!, `${vp.label} touch width >= 44px`).toBeGreaterThanOrEqual(44)
          expect(metrics.minMobileTouchH!, `${vp.label} touch height >= 44px`).toBeGreaterThanOrEqual(44)
        } else {
          expect(metrics.headerHeight, `${vp.label} desktop/tablet top hud <= 48px`).toBeLessThanOrEqual(48)
          expect(metrics.contextRailOverflowY, `${vp.label} context rail fits without vertical overflow`).toBeLessThanOrEqual(1)
        }
      }
    }

    if (METRICS_FILE) {
      mkdirSync(path.dirname(METRICS_FILE), { recursive: true })
      writeFileSync(METRICS_FILE, JSON.stringify(collected, null, 2), 'utf8')
    }
    console.log(`[METRICS:${PHASE}]`, JSON.stringify(collected))
  })

  test('verifies contextual toolbar filtering, secondary brush tip popover, and painting on desktop', async ({
    page,
  }) => {
    if (PHASE === 'before') return
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // With PropertiesPanel open, duplicated tool-variant controls hide from ContextActionRail
    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('props-brush-mode')).toBeVisible()
    await expect(page.getByTestId('brush-mode-square')).toHaveCount(0)
    await expect(page.getByTestId('brush-mode-more-btn')).toHaveCount(0)

    // Closing PropertiesPanel restores rail tool variants and secondary brush tip popover
    await page.getByTestId('rail-toggle-properties').click()
    await expect(page.getByTestId('properties-panel')).toHaveCount(0)
    await expect(page.getByTestId('brush-mode-square')).toBeVisible()
    await expect(page.getByTestId('brush-mode-more-btn')).toBeVisible()
    await expect(page.getByTestId('shape-mode-rect-outline')).toHaveCount(0)

    // Secondary brush tips open cleanly in floating popover
    await page.getByTestId('brush-mode-more-btn').click()
    await expect(page.getByTestId('brush-tips-popover')).toBeVisible()
    await page.getByTestId('brush-mode-blur').click()
    await expect(page.getByTestId('brush-tips-popover')).toHaveCount(0)
    await expect(page.getByTestId('brush-mode-more-btn')).toHaveClass(/active/)
    await page.getByTestId('brush-mode-square').click()

    await page.getByTestId('tool-rect').click()
    await expect(page.getByTestId('shape-mode-rect-outline')).toBeVisible()
    await expect(page.getByTestId('brush-mode-square')).toHaveCount(0)

    // Reopen PropertiesPanel and confirm tool switch continues working
    await page.getByTestId('rail-toggle-properties').click()
    await expect(page.getByTestId('properties-panel')).toBeVisible()
    await expect(page.getByTestId('shape-mode-rect-outline')).toHaveCount(0)
    await page.getByTestId('tool-brush').click()
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('save-project')).toHaveAttribute('data-unsaved', 'false')
    await clickPixel(page, 4, 4)
    await expectPixel(page, 4, 4, RED)
    await expect(page.getByTestId('save-project')).toHaveAttribute('data-unsaved', 'true')
  })

  test('verifies context-aware mobile quick control and bottom sheet filtering at 390x844', async ({
    page,
  }) => {
    if (PHASE === 'before') return
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    // Brush shows size quick control + size/opacity sliders in sheet
    await expect(page.getByTestId('mobile-quick-size-btn')).toBeVisible()
    await page.getByTestId('mobile-tab-tools').click()
    await expect(page.getByTestId('mobile-bottom-sheet')).toBeVisible()
    await expect(page.getByTestId('props-brush-size')).toBeVisible()
    await expect(page.getByTestId('props-brush-opacity')).toBeVisible()

    // Fill replaces Brush Size button with Tolerance quick control and hides Brush Size in sheet
    await page.getByTestId('tool-fill').click()
    await expect(page.getByTestId('mobile-quick-size-btn')).toHaveCount(0)
    await expect(page.getByTestId('mobile-quick-context-btn')).toBeVisible()
    await expect(page.getByTestId('props-brush-size')).toHaveCount(0)
    await expect(page.getByTestId('props-fill-tolerance')).toBeVisible()

    // Eyedropper hides both brush size & opacity sliders in sheet and shows Lyr/Cmp quick control
    await page.getByTestId('tool-eyedropper').click()
    await expect(page.getByTestId('mobile-quick-context-btn')).toBeVisible()
    await expect(page.getByTestId('props-brush-size')).toHaveCount(0)
    await expect(page.getByTestId('props-brush-opacity')).toHaveCount(0)

    // Collapse restores open canvas
    await page.getByTestId('mobile-sheet-collapse').click()
    await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)

    // Selection surfaces Selection Options toggle in the toolstrip without overlapping sheets
    await page.getByTestId('tool-selection').click()
    await expect(page.getByTestId('mobile-quick-context-btn')).toBeVisible()
    await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)
    await page.getByTestId('mobile-quick-context-btn').click()
    await expect(page.getByTestId('mobile-bottom-sheet')).toBeVisible()
    await expect(page.getByTestId('selection-options-panel')).toBeVisible()
  })
})
