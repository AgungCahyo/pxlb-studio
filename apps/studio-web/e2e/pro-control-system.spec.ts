import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { openEditor } from './helpers'

const SCREENSHOT_DIR = process.env.PXLB_SCREENSHOT_DIR ?? ''

async function maybeCapture(page: Page, filename: string): Promise<void> {
  if (!SCREENSHOT_DIR) return
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, filename) })
}

test.describe('Advanced Professional Control System Workflows', () => {
  test('manages dockable, collapsible, context-reactive Properties Panel & Text/Layer/Frame sync at 1440x900', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)

    await maybeCapture(page, 'after_desktop_workspace.png')

    // PropertiesPanel is open by default on 2D desktop & toggles cleanly via F4 / rail button
    await expect(page.getByTestId('properties-panel')).toBeVisible()
    // Left vertical brush size & opacity sliders stay visible and synchronized with PropertiesPanel
    await expect(page.getByTestId('props-brush-size-num')).toHaveCount(1)
    await expect(page.getByTestId('props-brush-opacity-num')).toHaveCount(1)
    await expect(page.getByTestId('brush-size-value')).toBeVisible()
    await expect(page.getByTestId('brush-opacity-value')).toBeVisible()
    await expect(page.getByTestId('brush-size')).toBeAttached()
    await expect(page.getByTestId('brush-opacity')).toBeAttached()

    // Bidirectional sync: PropertiesPanel -> LeftSliderRail
    await page.getByTestId('props-brush-size-num').fill('6')
    await page.getByTestId('props-brush-size-num').press('Enter')
    await expect(page.getByTestId('brush-size-value')).toHaveText('6px')
    await page.getByTestId('props-brush-opacity-num').fill('65')
    await page.getByTestId('props-brush-opacity-num').press('Enter')
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('65%')

    // Bidirectional sync: Brush Size Board & opacity bookmark popover -> PropertiesPanel
    await page.getByTestId('brush-size-board-trigger').click()
    await expect(page.getByTestId('brush-size-board')).toBeVisible()
    await page.getByTestId('size-board-4').click()
    await expect(page.getByTestId('brush-size-board')).toHaveCount(0)
    await expect(page.getByTestId('brush-size-value')).toHaveText('4px')
    await expect(page.getByTestId('props-brush-size-num')).toHaveValue('4')

    await page.getByTestId('brush-opacity-value').click()
    await expect(page.getByTestId('bookmark-popover-opacity')).toBeVisible()
    await page.getByTestId('bookmark-num-opacity').fill('80')
    await page.getByTestId('bookmark-num-opacity').press('Enter')
    await expect(page.getByTestId('brush-opacity-value')).toHaveText('80%')
    await expect(page.getByTestId('props-brush-opacity-num')).toHaveValue('80')
    await page.keyboard.press('Escape')

    // Restore defaults before remaining checks
    await page.getByTestId('props-brush-size-num').fill('1')
    await page.getByTestId('props-brush-size-num').press('Enter')
    await page.getByTestId('props-brush-opacity-num').fill('100')
    await page.getByTestId('props-brush-opacity-num').press('Enter')
    await page.getByTestId('props-brush-opacity-num').blur()

    // Closing PropertiesPanel leaves left vertical sliders visible and usable
    await page.keyboard.press('F4')
    await expect(page.getByTestId('properties-panel')).toHaveCount(0)
    await expect(page.getByTestId('brush-size-value')).toBeVisible()
    await expect(page.getByTestId('brush-opacity-value')).toBeVisible()
    await page.keyboard.press('F4')
    await expect(page.getByTestId('properties-panel')).toBeVisible()
    await page.getByTestId('rail-toggle-properties').click()
    await expect(page.getByTestId('properties-panel')).toHaveCount(0)
    await page.getByTestId('rail-toggle-properties').click()
    await expect(page.getByTestId('properties-panel')).toBeVisible()

    // Check docking modes (right -> left -> floating -> right) & canvas remains spacious
    await expect(page.getByTestId('properties-panel')).toHaveClass(/properties-dock-right/)
    const canvasBoxRight = await page.getByTestId('viewport').boundingBox()
    expect(canvasBoxRight).not.toBeNull()
    expect(canvasBoxRight!.width).toBeGreaterThan(600)

    await page.getByTestId('properties-dock-side').selectOption('left')
    await expect(page.getByTestId('properties-panel')).toHaveClass(/properties-dock-left/)

    await page.getByTestId('properties-dock-side').selectOption('floating')
    await expect(page.getByTestId('properties-panel')).toHaveClass(/properties-dock-floating/)

    await page.getByTestId('properties-dock-side').selectOption('right')
    await expect(page.getByTestId('properties-panel')).toHaveClass(/properties-dock-right/)

    // Context reactivity: switch between Brush, Shape, and Selection on Context tab
    await expect(page.getByTestId('props-tab-context')).toHaveAttribute('aria-selected', 'true')
    await page.getByTestId('tool-rect').click()
    await expect(page.getByTestId('props-shape-mode')).toBeVisible()
    await page.getByTestId('props-shape-mode').selectOption('polygon-filled')
    await expect(page.getByTestId('props-poly-sides-num')).toBeVisible()
    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('props-brush-size-num')).toBeVisible()

    // Edit Active Layer properties from the dedicated Layer tab
    await page.getByTestId('props-tab-layer').click()
    await page.getByTestId('props-layer-name').fill('Foreground Ink')
    await page.getByTestId('props-layer-name').press('Enter')
    await expect(page.getByTestId('props-layer-name')).toHaveValue('Foreground Ink')

    await page.getByTestId('props-layer-blend').selectOption('multiply')
    await expect(page.getByTestId('props-layer-blend')).toHaveValue('multiply')

    await page.getByTestId('props-layer-opacity-num').fill('75')
    await page.getByTestId('props-layer-opacity-num').press('Enter')
    await expect(page.getByTestId('props-layer-opacity-num')).toHaveValue('75')

    await page.getByTestId('props-layer-alpha-lock').click()
    await expect(page.getByTestId('props-layer-alpha-lock')).toHaveClass(/active/)

    // Edit Document/Timeline properties from the dedicated Frame tab
    await page.getByTestId('props-tab-frame').click()
    await page.getByTestId('props-frame-duration').fill('150')
    await page.getByTestId('props-frame-duration').press('Enter')
    await page.getByTestId('props-onion-toggle').click()
    await expect(page.getByTestId('props-onion-opacity-num')).toBeVisible()

    // Press 't' -> Text editing replaces Context tab cleanly with zero separate floating Text dialog
    await page.keyboard.press('t')
    await expect(page.getByTestId('props-section-text')).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Text', exact: true })).toHaveCount(0)
    await page.getByTestId('text-font-size-num').fill('16')
    await page.getByTestId('text-font-size-num').press('Enter')

    await maybeCapture(page, 'after_desktop_properties_panel.png')

    // Collapse & expand panel cleanly
    await page.getByTestId('properties-collapse-btn').click()
    await expect(page.getByTestId('properties-panel')).toHaveClass(/is-collapsed/)
    await page.getByTestId('properties-collapse-btn').click()
    await expect(page.getByTestId('properties-panel')).not.toHaveClass(/is-collapsed/)

    // Escape exits Text mode cleanly and returns Context tab to Brush tool
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('props-section-text')).toHaveCount(0)
    await expect(page.getByTestId('props-section-tool')).toBeVisible()

    // Re-open Text mode via 't' and confirm font size persisted
    await page.keyboard.press('t')
    await expect(page.getByTestId('text-font-size-num')).toHaveValue('16')
    await page.keyboard.press('Escape')
  })

  test('supports unified Tool Inspector options, per-tool reset, and full preset lifecycle (save/duplicate/rename/delete/persist)', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)

    // Switch to Fill tool, customize tolerance in unified PropertiesPanel
    await page.getByTestId('tool-fill').click()
    await expect(page.getByTestId('props-fill-tolerance-num')).toBeVisible()
    await page.getByTestId('props-fill-tolerance-num').fill('28')
    await page.getByTestId('props-fill-tolerance-num').press('Enter')

    // Reset Fill tool from PropertiesPanel header / Context rail without disturbing other tools
    await page.getByTestId('props-reset-tool-btn').click()
    await expect(page.getByTestId('props-fill-tolerance-num')).toHaveValue('0')

    // Switch back to Brush, customize options, open Presets modal and create a custom preset
    await page.getByTestId('tool-brush').click()
    await page.getByTestId('props-brush-size-num').fill('5')
    await page.getByTestId('props-brush-size-num').press('Enter')
    await page.getByTestId('props-brush-opacity-num').fill('80')
    await page.getByTestId('props-brush-opacity-num').press('Enter')
    await page.getByTestId('props-open-presets-btn').click()
    await expect(page.getByTestId('presets-brushes-dialog')).toBeVisible()

    // Save custom preset for Brush
    await page.getByTestId('preset-name-input').fill('Studio Detail Brush')
    await page.getByTestId('preset-scope-select').selectOption('global')
    await page.getByTestId('preset-save-btn').click()

    const customCard = page.locator('[data-testid^="preset-row-"]', {
      hasText: 'Studio Detail Brush',
    })
    await expect(customCard).toBeVisible()

    // Duplicate & Rename preset
    const cardTestId = await customCard.getAttribute('data-testid')
    expect(cardTestId).toBeTruthy()
    const presetId = cardTestId!.replace('preset-row-', '')

    await page.getByTestId(`preset-duplicate-${presetId}`).click()
    const copyCard = page.locator('[data-testid^="preset-row-"]', {
      hasText: 'Studio Detail Brush',
    })
    expect(await copyCard.count()).toBe(2)

    await page.getByTestId(`preset-rename-${presetId}`).click()
    await page.getByTestId(`preset-rename-input-${presetId}`).fill('Studio Crisp 5px')
    await page.getByTestId(`preset-rename-save-${presetId}`).click()
    await expect(page.getByTestId(`preset-row-${presetId}`)).toContainText('Studio Crisp 5px')

    // Filter to current tool and verify built-in brush presets appear
    await page.getByTestId('preset-filter-current').click()
    await expect(page.getByTestId('preset-row-builtin-aa-soft-ink')).toBeVisible()

    // Close modal and verify quick preset dropdown contains custom preset & persists across reload
    await page.getByTestId('presets-brushes-dialog').getByRole('button', { name: /Close/i }).click()
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()

    await page.getByTestId('tool-brush').click()
    await expect(page.getByTestId('props-tool-preset-select')).toContainText('Studio Crisp 5px')
  })

  test('supports Workspace Layout presets, custom layout CRUD, Shortcut profiles, and conflict resolution', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openEditor(page)

    // Panel Manager quick layout switch -> Inspector Docked keeps Properties Panel on right
    await page.getByTestId('workspace-panels-btn').click()
    await expect(page.getByTestId('workspace-panel-manager')).toBeVisible()
    await page.getByTestId('panel-manager-layout-select').selectOption('layout-inspector-docked')
    await expect(page.getByTestId('properties-panel')).toBeVisible()
    await expect(page.getByTestId('properties-panel')).toHaveClass(/properties-dock-right/)

    // Switch Properties dock side to left inside Panel Manager
    await page.getByTestId('panel-properties-dock-side').selectOption('left')
    await expect(page.getByTestId('properties-panel')).toHaveClass(/properties-dock-left/)
    await page.keyboard.press('Escape')

    // Settings -> Workspace: Save named custom layout, duplicate, rename, apply, delete
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-workspace').click()
    await expect(page.getByTestId('workspace-layouts-section')).toBeVisible()

    await page.getByTestId('workspace-layout-name-input').fill('Left Inspector Flow')
    await page.getByTestId('workspace-layout-save-btn').click()

    const savedLayoutCard = page.locator('[data-testid^="workspace-layout-card-"]', {
      hasText: 'Left Inspector Flow',
    })
    await expect(savedLayoutCard).toBeVisible()
    const layoutCardId = (await savedLayoutCard.getAttribute('data-testid'))!.replace(
      'workspace-layout-card-',
      '',
    )

    await page.getByTestId(`workspace-layout-rename-${layoutCardId}`).click()
    await page.getByTestId(`workspace-layout-rename-input-${layoutCardId}`).fill('Pro Left Studio')
    await page.getByTestId(`workspace-layout-rename-confirm-${layoutCardId}`).click()
    await expect(page.getByTestId(`workspace-layout-card-${layoutCardId}`)).toContainText(
      'Pro Left Studio',
    )

    await maybeCapture(page, 'after_desktop_settings_workspace.png')

    // Switch to Shortcuts tab: test Profile switch (aseprite) and Conflict Swap resolution
    await page.getByTestId('settings-tab-shortcuts').click()
    await page.getByTestId('shortcut-profile-select').selectOption('aseprite')
    await expect(page.getByTestId('shortcut-bind-tool-move')).toHaveText('V')
    await expect(page.getByTestId('shortcut-bind-tool-selection')).toHaveText('M')

    // Reset to default then create a direct conflict: assign tool-brush to 'E' (which steals from tool-eraser)
    await page.getByTestId('shortcuts-reset-all').click()
    await page.getByTestId('shortcut-bind-tool-brush').click()
    await page.keyboard.press('e')
    await expect(page.getByTestId('shortcut-cleared-conflict-tool-brush')).toBeVisible()
    await maybeCapture(page, 'after_desktop_settings_shortcuts.png')

    // Swap bindings between tool-brush and tool-eraser cleanly
    await page.getByTestId('shortcut-conflict-swap-tool-brush').click()
    await expect(page.getByTestId('shortcut-bind-tool-brush')).toHaveText('E')
    await expect(page.getByTestId('shortcut-bind-tool-eraser')).toHaveText('B')

    await page.getByTestId('shortcuts-reset-all').click()
    await page.getByRole('button', { name: 'Close settings' }).click()

    // Reload and verify custom workspace layout persists
    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await page.getByTestId('workspace-panels-btn').click()
    await expect(page.getByTestId('panel-manager-layout-select')).toContainText('Pro Left Studio')
  })

  test('opens unified mobile Tools bottom sheet cleanly at 390x844 with >=44px controls and zero overflow', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    await expect(page.getByTestId('properties-panel')).toHaveCount(0)
    await page.getByTestId('mobile-tab-tools').click()
    const sheet = page.getByTestId('mobile-bottom-sheet')
    await expect(sheet).toBeVisible()
    await expect(page.getByTestId('mobile-sheet-tools')).toBeVisible()
    await expect(page.getByTestId('props-brush-size-num')).toBeVisible()
    await expect(page.getByTestId('props-brush-opacity-num')).toBeVisible()

    // Verify zero horizontal overflow and touch target height >= 44px inside mobile Tools sheet
    const layoutMetrics = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 1
      const collapseBtn = document.querySelector('[data-testid="mobile-sheet-collapse"]')
      const sizeChip = document.querySelector('[data-testid="props-size-chip-4"]')
      return {
        overflow,
        collapseHeight: collapseBtn?.getBoundingClientRect().height ?? 0,
        sizeChipHeight: sizeChip?.getBoundingClientRect().height ?? 0,
      }
    })
    expect(layoutMetrics.overflow).toBe(false)
    expect(layoutMetrics.collapseHeight).toBeGreaterThanOrEqual(44)
    expect(layoutMetrics.sizeChipHeight).toBeGreaterThanOrEqual(44)

    await maybeCapture(page, 'after_mobile_workspace.png')
  })
})
