import { expect, test } from '@playwright/test'
import { openEditor, pixelCenter } from './helpers'

const EXPECT_3D_DISABLED = process.env.PLAYWRIGHT_3D_EXPECT_DISABLED === '1'

test.describe('NEXT_PUBLIC_PXLB_3D_ENABLED production/dev visibility', () => {
  test('enforces expected 3D visibility, fallback protection, and 2D/.pxlb compatibility', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    if (EXPECT_3D_DISABLED) {
      await openEditor(page)

      // 1. All 3D UI entry points in the editor are hidden
      await expect(page.getByTestId('toggle-3d-view')).toHaveCount(0)
      await expect(page.getByTestId('view-mode-2d')).toHaveCount(0)
      await expect(page.getByTestId('view-mode-split')).toHaveCount(0)
      await expect(page.getByTestId('view-mode-3d')).toHaveCount(0)
      await expect(page.locator('.three-preview-pane')).toHaveCount(0)
      await expect(page.locator('.workspace')).toHaveClass(/view-2d/)

      // 2. Export modal hides 3D GLB tab while preserving 2D export tabs
      await page.getByTestId('export-studio').click()
      await expect(page.getByTestId('export-modal')).toBeVisible()
      await expect(page.getByTestId('export-tab-3d')).toHaveCount(0)
      await expect(page.getByTestId('export-glb-download')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('export-modal')).toHaveCount(0)

      // 3. Community publish modal hides 3D / 2D+3D output mode switcher
      await page.evaluate(() => {
        sessionStorage.setItem(
          'pxlb.community.session.v1',
          JSON.stringify({
            accessToken: 'test-token',
            epoch: 1,
            expiresAt: Date.now() + 600_000,
            reauthPath: '/api/studio/handoff',
            user: { id: 'u1', username: 'pixel', displayName: 'Pixel Artist' },
          }),
        )
      })
      await page.reload()
      await expect(page.getByTestId('editor-canvas')).toBeVisible()
      const publishBtn = page.getByTestId('community-publish-open')
      if ((await publishBtn.count()) > 0) {
        await publishBtn.click()
        await expect(page.getByTestId('community-output-mode')).toHaveCount(0)
        await expect(page.getByTestId('community-output-3d')).toHaveCount(0)
        await expect(page.getByTestId('community-output-both')).toHaveCount(0)
        await page.keyboard.press('Escape')
      }

      // 4. Stale persisted workspace preferences never restore 3D mode and keep workspaceProfiles['3d'] intact
      await page.evaluate(() => {
        const raw = localStorage.getItem('pxlb.studio.prefs.v1')
        const prefs = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
        localStorage.setItem(
          'pxlb.studio.prefs.v1',
          JSON.stringify({
            ...prefs,
            activeView: '3d',
            workspaceProfilesVersion: 2,
            workspaceProfiles: {
              ...((prefs.workspaceProfiles as Record<string, unknown>) ?? {}),
              '3d': {
                visiblePanels: { gesture: false, palette: false, timeline: true, reference: false },
                collapsedPanels: { gesture: false, palette: false, timeline: false },
                previewOpen: false,
                contextOpen: false,
                layerPanelPosition: 'bottom',
                layerOnlyPanel: false,
                expandedWidthTimeline: false,
                sideDockWidth: 296,
                bottomDockOrder: ['gesture', 'palette', 'timeline'],
                bottomDockAlignment: 'between-rails',
                bottomDockGap: 6,
                timelineRowPlacement: 'bottom-row',
                gestureDockWidth: 148,
                paletteDockWidth: 248,
                timelineDockWidth: 460,
                gestureDockHeight: null,
                paletteDockHeight: null,
                timelineDockHeight: 170,
                timelineDockHeightCustomized: false,
              },
            },
          }),
        )
      })
      await page.reload()
      await expect(page.getByTestId('editor-canvas')).toBeVisible()
      await expect(page.locator('.workspace')).toHaveClass(/view-2d/)
      await expect(page.locator('.three-preview-pane')).toHaveCount(0)

      await page.getByTestId('workspace-panels-btn').click()
      await expect(page.getByTestId('workspace-active-profile-badge')).toHaveText(/2D/i)
      await page.keyboard.press('Escape')

      const preserved3dProfile = await page.evaluate(() => {
        const raw = localStorage.getItem('pxlb.studio.prefs.v1')
        if (!raw) return false
        const parsed = JSON.parse(raw) as {
          workspaceProfiles?: { '3d'?: { visiblePanels?: { timeline?: boolean } } }
        }
        return parsed.workspaceProfiles?.['3d']?.visiblePanels?.timeline === true
      })
      expect(preserved3dProfile).toBe(true)

      // 5. Direct routes & deep links with 3D params fall back gracefully to 2D workspace
      for (const directUrl of ['/editor/3d', '/editor/split', '/editor?view=3d', '/editor?view=split', '/editor#view=3d']) {
        await page.goto(directUrl)
        await expect(page.getByTestId('editor-canvas')).toBeVisible()
        await expect(page.locator('.workspace')).toHaveClass(/view-2d/)
        await expect(page.getByTestId('toggle-3d-view')).toHaveCount(0)
        await expect(page.locator('.three-preview-pane')).toHaveCount(0)
        expect(page.url()).not.toContain('view=3d')
        expect(page.url()).not.toContain('view=split')
      }

      // 6. Existing 2D workflow + .pxlb 3D metadata preservation
      await openEditor(page)
      const pt = await pixelCenter(page, 4, 4)
      await page.mouse.click(pt.x, pt.y)

      // Inject 3D metadata into exported .pxlb backup JSON, re-import, draw 2D stroke, save, and verify preserved 3D fields
      const pxlbWith3D = await page.evaluate(() => {
        const raw = localStorage.getItem('pxlb.studio.gallery.v1')
        const draftRaw = sessionStorage.getItem('pxlb.studio.activeDraft.v1')
        const draft = draftRaw ? (JSON.parse(draftRaw) as { documentJson?: string }) : null
        const docJson = draft?.documentJson
          ? (JSON.parse(draft.documentJson) as Record<string, unknown>)
          : raw
            ? (JSON.parse((JSON.parse(raw) as Array<{ documentJson: string }>)[0]!.documentJson) as Record<string, unknown>)
            : null
        if (!docJson) return null
        docJson.threeD = {
          workflow: 'character',
          generator: 'inflate',
          extrusionDepth: 3.4,
          bevel: true,
          character: {
            enabled: true,
            preset: 'biped',
            parts: [],
          },
        }
        return JSON.stringify(docJson)
      })
      expect(pxlbWith3D).not.toBeNull()

      await page.getByTestId('export-studio').click()
      await page.getByRole('tab', { name: /project/i }).click()
      await page.getByTestId('import-project-input').setInputFiles({
        name: 'with-3d.pxlb.json',
        mimeType: 'application/json',
        buffer: Buffer.from(pxlbWith3D!, 'utf8'),
      })
      await page.keyboard.press('Escape')

      await page.getByTestId('save-project').click()
      const savedHas3D = await page.evaluate(() => {
        const raw = localStorage.getItem('pxlb.studio.gallery.v1')
        if (!raw) return false
        const entries = JSON.parse(raw) as Array<{ documentJson: string }>
        return entries.some((entry) => {
          const doc = JSON.parse(entry.documentJson) as {
            threeD?: { workflow?: string; extrusionDepth?: number }
          }
          return doc.threeD?.workflow === 'character' && doc.threeD?.extrusionDepth === 3.4
        })
      })
      expect(savedHas3D).toBe(true)
    } else {
      // Development default: 3D UI remains enabled and uses two-workspace Classic 2D / Pixel to 3D switcher
      await openEditor(page)
      await expect(page.getByTestId('toggle-3d-view')).toBeVisible()
      await expect(page.getByTestId('view-mode-2d')).toBeVisible()
      await expect(page.getByTestId('view-mode-3d')).toBeVisible()
      await expect(page.getByTestId('view-mode-split')).toHaveCount(0)

      await page.getByTestId('view-mode-3d').click()
      if (await page.getByTestId('vol-enable-confirm').isVisible()) {
        await page.getByTestId('vol-enable-confirm').click()
      }
      await expect(page.locator('.three-preview-pane')).toBeVisible()
      await expect(page.getByTestId('px3d-canvases-panel')).toBeVisible()
      await page.getByTestId('view-mode-2d').click()
      await expect(page.locator('.workspace')).toHaveClass(/view-2d/)
      await expect(page.locator('.three-preview-pane')).toHaveCount(0)

      await page.getByTestId('export-studio').click()
      await expect(page.getByTestId('export-tab-3d')).toBeVisible()
      await page.keyboard.press('Escape')

      // Legacy ?view=split URL normalizes cleanly to Pixel to 3D workspace
      await page.goto('/editor?view=split')
      await expect(page.getByTestId('editor-canvas')).toBeVisible()
      await expect(page.locator('.workspace')).toHaveClass(/view-3d/)
      await expect(page.getByTestId('three-preview-pane')).toBeVisible()
    }

    expect(errors).toEqual([])
  })
})
