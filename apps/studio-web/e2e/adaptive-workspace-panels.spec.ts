import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { dragPixels, expectPixel, openEditor, readPixel } from './helpers'

const RED: readonly [number, number, number, number] = [229, 72, 77, 255]
const SHOT_DIR = '/tmp/adaptive-workspace-shots'

async function maybeShot(page: Page, name: string): Promise<void> {
  if (process.env.CAPTURE_WORKSPACE_SHOTS !== '1') return
  mkdirSync(SHOT_DIR, { recursive: true })
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` })
}

test.describe('Adaptive Workspace & Panel Management', () => {
  test('consolidates workspace toggles, separates visibility from collapse, and supports keyboard reordering without dirtying document', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // 1. Clean consolidated chrome: no permanent corner toggles and no duplicate rail Preview toggle
    await expect(page.locator('.corner-toggle')).toHaveCount(0)
    await expect(page.getByTestId('workspace-panels-btn')).toBeVisible()
    await expect(
      page.getByTestId('contextual-menu').getByRole('button', { name: 'Toggle preview' }),
    ).toHaveCount(0)

    // Draw a pixel and save so undo/redo history has a baseline
    await page.getByTestId('active-color').fill('#e5484d')
    await dragPixels(page, { x: 4, y: 4 }, { x: 6, y: 4 })
    await expectPixel(page, 4, 4, RED)
    await page.getByTestId('save-project').click()

    await maybeShot(page, '01-desktop-2d-default')

    // 2. Collapse vs Hide separation
    await page.getByRole('button', { name: 'Collapse gesture pad' }).click()
    await expect(page.getByTestId('gesture-pad')).toHaveCount(1)
    await expect(page.getByTestId('gesture-pad')).not.toHaveClass(/\bopen\b/)
    await expect(page.getByText('Swipe me')).toBeHidden()

    // Open Panel Manager and inspect 2D profile badge + keyboard reorder + visibility controls
    await page.getByTestId('workspace-panels-btn').click()
    const manager = page.getByTestId('workspace-panel-manager')
    await expect(manager).toBeVisible()
    await expect(page.getByTestId('workspace-active-profile-badge')).toHaveText('2D Layout')
    await expect(page.getByTestId('panel-row-gesture')).toContainText('Collapsed')

    // Reorder via keyboard button: Move Palette up before Gesture
    await page.getByTestId('panel-move-up-palette').click()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )

    // Hide Gesture -> DOM node is omitted cleanly (unlike collapse)
    await page.getByTestId('panel-vis-gesture').click()
    await expect(page.getByTestId('gesture-pad')).toHaveCount(0)

    // Hide Palette & Timeline -> entire bottom dock unmounts & viewport reclaims space
    await page.getByTestId('panel-vis-palette').click()
    await page.getByTestId('panel-vis-timeline').click()
    await expect(page.locator('.bottom-dock')).toHaveCount(0)
    await expect(page.locator('.workspace')).toHaveClass(/no-bottom-dock/)
    const dockVar = await page
      .locator('.workspace')
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--dock-effective-height').trim())
    expect(dockVar).toBe('0px')

    await page.getByTestId('workspace-panel-manager-close').click()
    await maybeShot(page, '02-desktop-2d-all-hidden')

    // Restore Gesture -> remembers collapsed state independently from visibility!
    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('panel-vis-gesture').click()
    await expect(page.getByTestId('gesture-pad')).toHaveCount(1)
    await expect(page.getByTestId('gesture-pad')).not.toHaveClass(/\bopen\b/)

    // Expand Gesture via Panel Manager collapse toggle
    await page.getByTestId('panel-collapse-gesture').click()
    await expect(page.getByTestId('gesture-pad')).toHaveClass(/\bopen\b/)
    await expect(page.getByText('Swipe me')).toBeVisible()

    // Restore Palette & Timeline
    await page.getByTestId('panel-vis-palette').click()
    await page.getByTestId('panel-vis-timeline').click()
    await expect(page.locator('.bottom-dock')).toHaveCount(1)
    await page.getByTestId('workspace-panel-manager-close').click()

    // 3. Clicking canvas closes popover cleanly without triggering accidental panel drags
    await page.getByTestId('workspace-panels-btn').click()
    await expect(manager).toBeVisible()
    await page.getByTestId('viewport').dispatchEvent('pointerdown', { bubbles: true })
    await expect(manager).toBeHidden()

    // Verify Undo removes the painted stroke directly (panel edits did NOT enter undo history)
    await page.getByRole('button', { name: 'Undo' }).click()
    const restoredPixel = await readPixel(page, 4, 4)
    expect(restoredPixel).not.toEqual([...RED])
    expect(restoredPixel).toEqual([255, 255, 255, 255])

    // Verify .pxlb serialized gallery entry contains zero UI panel state
    const hasUiInDoc = await page.evaluate(() => {
      const raw = window.localStorage.getItem('pxlb.studio.gallery.v1') ?? '[]'
      return (
        raw.includes('workspaceProfiles') ||
        raw.includes('visiblePanels') ||
        raw.includes('bottomDockOrder')
      )
    })
    expect(hasUiInDoc).toBe(false)
  })

  test('maintains independent 2D and 3D workspace profiles across mode switches, reloads, and project switches', async ({
    page,
  }) => {
    test.slow()
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Customize 2D order first: move Palette left -> palette,gesture,timeline
    await page.getByTestId('workspace-panels-btn').click()
    await page.getByTestId('panel-move-up-palette').click()
    await page.getByTestId('workspace-panel-manager-close').click()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )

    // Switch to Pixel to 3D mode -> uses 3-zone Pixel to 3D defaults (no Classic 2D bottom dock or PreviewWindow, contextual tool rail active)
    if ((await page.getByTestId('view-mode-3d').count()) === 0) {
      test.skip(true, 'NEXT_PUBLIC_PXLB_3D_ENABLED is disabled in current server env')
      return
    }
    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await expect(page.getByTestId('px3d-canvases-panel')).toBeVisible()
    await expect(page.getByTestId('px3d-contextual-bar')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toHaveCount(0)
    await expect(page.getByTestId('preview-panel')).toHaveCount(0)
    await expect(page.getByTestId('contextual-menu')).toBeVisible()

    await maybeShot(page, '03-desktop-3d-clean-default')

    // Enable Reference and Symmetry inside 3D profile -> visible above 3D stage
    await page.getByTestId('workspace-panels-btn').click()
    await expect(page.getByTestId('workspace-active-profile-badge')).toHaveText('3D Layout')
    await page.getByTestId('panel-vis-reference').click()
    await page.getByTestId('view-toggle-symmetry').click()

    await expect(page.getByTestId('reference-window')).toBeVisible()
    await expect(page.getByTestId('symmetry-panel')).toBeVisible()

    // Ensure floating Reference is above three-preview-pane
    const layerOrder = await page.evaluate(() => {
      const threePane = document.querySelector('[data-testid="three-preview-pane"]')!
      const refWin = document.querySelector('[data-testid="reference-window"]')!
      return {
        threeZ: Number(getComputedStyle(threePane).zIndex) || 0,
        refZ: Number(getComputedStyle(refWin).zIndex) || 0,
      }
    })
    expect(layerOrder.refZ).toBeGreaterThan(layerOrder.threeZ)

    await maybeShot(page, '04-desktop-3d-customized-overlays')
    await page.getByTestId('workspace-panel-manager-close').click()

    // Switch back to Classic 2D -> 2D layout stays intact (palette,gesture,timeline, gesture/palette shown, reference still hidden in 2D)
    await page.getByTestId('view-mode-2d').click()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )
    await expect(page.getByTestId('gesture-pad')).toBeVisible()
    await expect(page.getByTestId('reference-window')).toBeHidden()

    // Reload browser -> 2D profile restores cleanly, and switching back to Pixel to 3D restores 3D customizations
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )

    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }
    await expect(page.getByTestId('reference-window')).toBeVisible()

    // Switch to another project via gallery -> opens cleanly in Classic 2D with custom 2D order intact,
    // and entering Pixel to 3D on the new project retains the 3D layout profile
    await page.getByTestId('back').click()
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
    await page.getByTestId('dashboard-create-project').click()
    await page.getByTestId('create-project-submit').click()
    await expect(page.getByTestId('vol-enable-gate')).toBeHidden()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )

    // Switch to Pixel to 3D on the new project -> 3D layout profile persists across project switch
    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }
    await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    await expect(page.getByTestId('reference-window')).toBeVisible()

    // Switch back to Classic 2D -> 2D custom order remains intact
    await page.getByTestId('view-mode-2d').click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )

    // Reset 3D Layout -> resets ONLY 3D, leaving 2D custom order intact
    await page.getByTestId('view-mode-3d').click()
    if (await page.getByTestId('vol-enable-confirm').isVisible()) {
      await page.getByTestId('vol-enable-confirm').click()
    }
    await page.getByTestId('workspace-panels-btn').click()
    await expect(page.getByTestId('workspace-reset-profile')).toContainText('Reset 3D Layout')
    await page.getByTestId('workspace-reset-profile').click()
    await expect(page.locator('.bottom-dock')).toHaveCount(0)
    await expect(page.getByTestId('reference-window')).toBeHidden()
    await page.getByTestId('workspace-panel-manager-close').click()

    await page.getByTestId('view-mode-2d').click()
    await expect(page.locator('.bottom-dock')).toHaveAttribute(
      'data-dock-order',
      'palette,gesture,timeline',
    )
  })

  test('renders cleanly without horizontal overflow or clipped controls across desktop, tablet, and mobile viewports', async ({
    page,
  }) => {
    // 1. Wide Desktop 1440x900
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)
    await expect
      .poll(async () =>
        page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        })),
      )
      .toEqual({ sw: 1440, cw: 1440 })

    // 2. Tablet 768x1024
    await page.setViewportSize({ width: 768, height: 1024 })
    await expect
      .poll(async () =>
        page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        })),
      )
      .toEqual({ sw: 768, cw: 768 })
    await maybeShot(page, '05-tablet-768-2d')

    // 3. Mobile 390x844 switches to canvas-first mobile workspace with >= 44px touch targets and full-width sheet panels
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('studio-root')).toHaveAttribute('data-workspace-mode', 'mobile')
    await page.getByTestId('mobile-more-btn').click()
    const moreMenu = page.getByTestId('mobile-more-menu')
    await expect(moreMenu).toBeVisible()

    const mobileAudit = await page.evaluate(() => {
      const m = document.querySelector('[data-testid="mobile-more-menu"]')!
      const mBox = m.getBoundingClientRect()
      const dockButtons = Array.from(
        document.querySelectorAll('[data-testid="mobile-bottom-dock"] button, [data-testid="mobile-toolstrip"] button'),
      )
      const controls = [...Array.from(m.querySelectorAll('button')), ...dockButtons].map((btn) => {
        const r = btn.getBoundingClientRect()
        return {
          testId: btn.getAttribute('data-testid') ?? btn.textContent?.trim() ?? '',
          w: r.width,
          h: r.height,
          clippedRight: r.right > window.innerWidth + 1,
        }
      })
      return {
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
        boxLeft: mBox.left,
        boxRight: mBox.right,
        controls,
      }
    })

    expect(mobileAudit.sw).toBeLessThanOrEqual(mobileAudit.cw)
    expect(mobileAudit.boxLeft).toBeGreaterThanOrEqual(0)
    expect(mobileAudit.boxRight).toBeLessThanOrEqual(390)
    for (const c of mobileAudit.controls) {
      expect(c.h, `Touch target height for ${c.testId}`).toBeGreaterThanOrEqual(44)
      expect(c.w, `Touch target width for ${c.testId}`).toBeGreaterThanOrEqual(44)
      expect(c.clippedRight, `Horizontal clip for ${c.testId}`).toBe(false)
    }

    await maybeShot(page, '06-mobile-390-more-menu')
    await page.keyboard.press('Escape')

    // Opening Colors tab shows embedded Palette cleanly across full mobile sheet width
    await page.getByTestId('mobile-tab-colors').click()
    const paletteBox = await page.getByTestId('palette-panel').boundingBox()
    expect(paletteBox).not.toBeNull()
    expect(paletteBox!.width).toBeGreaterThan(340)
    await maybeShot(page, '07-mobile-390-single-palette')

    // Opening Layers & Frames tabs verifies every visible sheet control is >= 44x44px with zero horizontal overflow
    for (const tabId of ['mobile-tab-layers', 'mobile-tab-frames'] as const) {
      await page.getByTestId(tabId).click()
      const sheet = page.getByTestId('mobile-bottom-sheet')
      await expect(sheet).toBeVisible()
      const sheetAudit = await page.evaluate(() => {
        const s = document.querySelector('[data-testid="mobile-bottom-sheet"]')!
        const items = Array.from(s.querySelectorAll<HTMLElement>('button, input, select'))
          .filter((el) => {
            const style = getComputedStyle(el)
            if (style.display === 'none' || style.visibility === 'hidden') return false
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0
          })
          .map((el) => {
            const r = el.getBoundingClientRect()
            return {
              id: el.getAttribute('data-testid') ?? el.className ?? el.tagName,
              w: r.width,
              h: r.height,
            }
          })
        return {
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
          items,
        }
      })
      expect(sheetAudit.sw, `Overflow in ${tabId}`).toBeLessThanOrEqual(sheetAudit.cw)
      expect(sheetAudit.items.length, `Controls found in ${tabId}`).toBeGreaterThan(0)
      for (const item of sheetAudit.items) {
        expect(item.w, `Width >= 44px for ${tabId}:${item.id}`).toBeGreaterThanOrEqual(44)
        expect(item.h, `Height >= 44px for ${tabId}:${item.id}`).toBeGreaterThanOrEqual(44)
      }
    }
  })

  test('isolates Escape key to active modal without closing underlying floating tool panels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Guides & Grids' }).click()
    const guidesDialog = page.getByTestId('guides-grids-dialog')
    await expect(guidesDialog).toBeVisible()

    await page.getByTestId('color-picker-toggle').click()
    const picker = page.getByTestId('color-picker-modal')
    await expect(picker).toBeVisible()

    // First Escape closes only the modal; floating Guides & Grids panel stays visible
    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()
    await expect(guidesDialog).toBeVisible()

    // Second Escape (when no modal is active) closes the floating Guides & Grids panel
    await page.keyboard.press('Escape')
    await expect(guidesDialog).toBeHidden()
  })
})
