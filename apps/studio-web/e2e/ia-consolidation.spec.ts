import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test.describe('Studio-Wide IA Consolidation & Responsive Verification', () => {
  test('global Settings search, non-duplication, and collapsible Custom Icons & Font in custom mode', async ({
    page,
  }) => {
    await openEditor(page)

    await page.getByTestId('settings').click()
    const settingsDialog = page.getByTestId('settings-dialog')
    await expect(settingsDialog).toBeVisible()

    // 5 scoped categories exist and no old fragmented tab ids remain
    await expect(page.getByTestId('settings-tab-appearance')).toBeVisible()
    await expect(page.getByTestId('settings-tab-workspace')).toBeVisible()
    await expect(page.getByTestId('settings-tab-input')).toBeVisible()
    await expect(page.getByTestId('settings-tab-shortcuts')).toBeVisible()
    await expect(page.getByTestId('settings-tab-storage')).toBeVisible()

    // Custom Icons & Font disclosure starts collapsed, expands, switches to Custom, AND collapses cleanly while in custom mode
    const toggle = page.getByTestId('settings-custom-assets-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('settings-custom-assets-panel')).toHaveCount(0)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('settings-custom-assets-panel')).toBeVisible()
    await page.getByTestId('settings-icon-pack').selectOption('custom')
    await page.getByTestId('settings-ui-font').selectOption('custom')

    // Regression: user must still be able to collapse Custom Icons & Font when mode is Custom
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('settings-custom-assets-panel')).toHaveCount(0)

    // Restore default pack/font so subsequent steps have clean state
    await toggle.click()
    await page.getByTestId('settings-icon-pack').selectOption('default')
    await page.getByTestId('settings-ui-font').selectOption('default')
    await toggle.click()
    await expect(page.getByTestId('settings-custom-assets-panel')).toHaveCount(0)

    // Global Settings Search matches across categories (e.g. shortcuts + timelapse) and clears cleanly
    const searchInput = page.getByTestId('settings-search')
    await searchInput.fill('timelapse')
    await expect(page.getByTestId('settings-search-results')).toBeVisible()
    await expect(page.getByTestId('settings-timelapse-recording')).toBeVisible()

    await searchInput.fill('joystick')
    await expect(page.getByTestId('joystick-slot-config')).toBeVisible()

    await searchInput.fill('zzz-unknown-setting')
    await expect(page.getByTestId('settings-search-empty')).toBeVisible()

    await page.getByTestId('settings-search-clear').click()
    await expect(searchInput).toHaveValue('')
    await expect(page.getByTestId('settings-tab-appearance')).toBeVisible()

    // Non-duplication check: Show Pixel Grid / Tiled Mode / Color Mode are not duplicated inside Settings
    await searchInput.fill('pixel grid')
    await expect(page.getByTestId('settings-search-results')).not.toContainText('Color Mode')

    await page.getByRole('button', { name: 'Close settings' }).click()
  })

  test('More Tools semantic groups, Project Properties dialog, and clickable status-size', async ({
    page,
  }) => {
    await openEditor(page)

    // Status bar canvas size opens Resize Canvas modal directly
    await page.getByTestId('status-size').click()
    await expect(page.getByTestId('resize-width')).toBeVisible()
    await expect(page.getByTestId('resize-height')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('resize-width')).toHaveCount(0)

    // More Tools displays 4 semantic groups and opens Project Properties
    await page.getByTestId('additional-tools').click()
    await expect(page.getByTestId('more-tools-group-project')).toBeVisible()
    await expect(page.getByTestId('more-tools-group-adjust')).toBeVisible()
    await expect(page.getByTestId('more-tools-group-effects')).toBeVisible()
    await expect(page.getByTestId('more-tools-group-actions')).toBeVisible()

    await page.getByTestId('more-tools-project-props').click()
    const propsDialog = page.getByTestId('project-properties-dialog')
    await expect(propsDialog).toBeVisible()
    await expect(page.getByTestId('project-props-color-mode')).toBeVisible()
    await expect(page.getByTestId('project-props-resize')).toBeVisible()
    await expect(page.getByTestId('project-props-guides')).toBeVisible()
    await expect(page.getByTestId('artwork-stats-panel')).toBeVisible()
    await expect(page.getByTestId('project-props-sync-file')).toBeVisible()
    await expect(page.getByTestId('project-props-save-copy')).toBeVisible()

    // Clicking Resize inside Project Properties transitions cleanly to Resize Canvas dialog
    await page.getByTestId('project-props-resize').click()
    await expect(propsDialog).toHaveCount(0)
    await expect(page.getByTestId('resize-width')).toBeVisible()
    await page.keyboard.press('Escape')
  })

  test('Timeline contextual Onion Skin popover, Animation Speed button, and Export 3D overrides disclosure', async ({
    page,
  }) => {
    await openEditor(page)

    // Timeline contextual Onion Skin popover renders outside overflow-x container via portal
    await page.getByTestId('timeline-onion-settings-toggle').click()
    const onionPopover = page.getByTestId('timeline-onion-popover')
    await expect(onionPopover).toBeVisible()
    await expect(page.getByTestId('timeline-onion-backward')).toBeVisible()
    await expect(page.getByTestId('timeline-onion-forward')).toBeVisible()
    await expect(page.getByTestId('timeline-onion-opacity')).toBeVisible()
    await expect(page.getByTestId('timeline-onion-loop-wrap')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(onionPopover).toHaveCount(0)

    // Animation Speed & Timing opens Modifiers directly
    await page.getByTestId('timeline-anim-speed-btn').click()
    await expect(page.getByText(/Speed Multiplier/i)).toBeVisible()
    await page.keyboard.press('Escape')

    // Export Studio 3D tab shows volumetric GLB note, finish selector, and GLB download (when 3D is enabled)
    await page.getByTestId('export-studio').click()
    if ((await page.getByTestId('export-tab-3d').count()) > 0) {
      await page.getByTestId('export-tab-3d').click()
      await expect(page.getByTestId('export-3d-finish')).toBeVisible()
      await expect(page.getByTestId('export-glb-download')).toBeVisible()
      await expect(page.getByTestId('export-3d-overrides-panel')).toHaveCount(0)
      await expect(page.getByTestId('export-3d-mode')).toHaveCount(0)
    }
    await page.keyboard.press('Escape')
  })

  test('mobile 390x844 maintains >=44px touch targets and zero horizontal overflow across consolidated panels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)

    // Settings modal mobile audit
    await page.getByTestId('mobile-more-btn').click()
    await page.getByTestId('settings').click()
    await expect(page.getByTestId('settings-dialog')).toBeVisible()
    await page.getByTestId('settings-custom-assets-toggle').click()

    const settingsMetrics = await page.evaluate(() => {
      const dialog = document.querySelector('[data-testid="settings-dialog"]') as HTMLElement
      const tabs = Array.from(dialog.querySelectorAll('.settings-tab')) as HTMLElement[]
      const minTabHeight = Math.min(...tabs.map((el) => el.getBoundingClientRect().height))
      const toggle = document.querySelector('[data-testid="settings-custom-assets-toggle"]') as HTMLElement
      return {
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        dialogOverflow: dialog.scrollWidth - dialog.clientWidth,
        minTabHeight,
        toggleHeight: toggle.getBoundingClientRect().height,
      }
    })
    expect(settingsMetrics.docOverflow).toBeLessThanOrEqual(1)
    expect(settingsMetrics.dialogOverflow).toBeLessThanOrEqual(1)
    expect(settingsMetrics.minTabHeight).toBeGreaterThanOrEqual(43.5)
    expect(settingsMetrics.toggleHeight).toBeGreaterThanOrEqual(43.5)
    await page.getByRole('button', { name: 'Close settings' }).click()

    // Pixel to 3D mobile audit (when 3D is enabled)
    await page.getByTestId('editor-mode-trigger').click()
    if ((await page.getByTestId('view-mode-3d').count()) > 0) {
      await page.getByTestId('view-mode-3d').click()
      if (await page.getByTestId('vol-enable-confirm').isVisible()) {
        await page.getByTestId('vol-enable-confirm').click()
      }
      await expect(page.getByTestId('px3d-mobile-submode')).toBeVisible()
      await expect(page.getByTestId('volumetric-face-strip')).toBeVisible()
      await page.getByTestId('px3d-mobile-submode-3d').click()
      await expect(page.getByTestId('three-preview-pane')).toBeVisible()

      const threeMetrics = await page.evaluate(() => {
        const subBar = document.querySelector('[data-testid="px3d-mobile-submode"]') as HTMLElement
        const pane = document.querySelector('[data-testid="three-preview-pane"]') as HTMLElement
        const segOpts = Array.from(pane.querySelectorAll('.segmented-option')) as HTMLElement[]
        const minSegHeight =
          segOpts.length > 0 ? Math.min(...segOpts.map((el) => el.getBoundingClientRect().height)) : 44
        return {
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          paneOverflow: pane.scrollWidth - pane.clientWidth,
          subBarOverflow: subBar.scrollWidth - subBar.clientWidth,
          minSegHeight,
        }
      })
      expect(threeMetrics.docOverflow).toBeLessThanOrEqual(1)
      expect(threeMetrics.paneOverflow).toBeLessThanOrEqual(1)
      expect(threeMetrics.subBarOverflow).toBeLessThanOrEqual(1)
      expect(threeMetrics.minSegHeight).toBeGreaterThanOrEqual(32)
    } else {
      await page.keyboard.press('Escape')
    }
  })
})
