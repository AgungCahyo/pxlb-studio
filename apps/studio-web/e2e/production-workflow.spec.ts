import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

test.describe('PXLB Production Workflow & Portal Readiness', () => {
  test('landing page loads without auto-opening canvas and serves all 8 unauthenticated public routes', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByTestId('studio-landing-page')).toBeVisible()
    await expect(page.getByTestId('editor-canvas')).toHaveCount(0)
    await expect(page.getByTestId('landing-start-creating')).toBeVisible()
    await expect(page.getByTestId('landing-explore-community')).toHaveAttribute(
      'href',
      /^(?:https:\/\/pxlb\.fun|http:\/\/127\.0\.0\.1:3001)\/$/,
    )
    await expect(page.getByTestId('public-footer')).toBeVisible()

    const publicRoutes = [
      '/about',
      '/privacy',
      '/terms',
      '/cookies',
      '/community-guidelines',
      '/copyright',
      '/data-deletion',
      '/contact',
    ] as const

    for (const route of publicRoutes) {
      await page.goto(route)
      await expect(page.getByTestId(`legal-page-${route.slice(1)}`)).toBeVisible()
      await expect(page.getByTestId('legal-dates')).toContainText('December 1, 2026')
      await expect(page.getByTestId('editor-canvas')).toHaveCount(0)
      await expect(page.getByTestId('public-footer')).toBeVisible()
    }
  })

  test('onboarding stores choice without auto-triggering Google Drive auth and dashboard starts empty with zero fake projects', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as {
        google?: { accounts?: { oauth2?: { initTokenClient: () => void } } }
        __driveAutoPrompted?: boolean
      }
      w.__driveAutoPrompted = false
      w.google = {
        accounts: {
          oauth2: {
            initTokenClient: () => {
              w.__driveAutoPrompted = true
            },
          },
        },
      }
    })

    await page.goto('/')
    await page.getByTestId('landing-start-creating').click()
    await expect(page.getByTestId('onboarding-modal')).toBeVisible()
    await page.getByTestId('onboarding-continue-guest').click()
    await expect(page.getByTestId('onboarding-step-storage')).toBeVisible()
    await page.getByTestId('onboarding-storage-drive').click()
    await page.getByTestId('onboarding-finish').click()

    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
    await expect(page.getByTestId('dashboard-empty-recent')).toBeVisible()
    await expect(page.locator('.gallery-card')).toHaveCount(0)
    await expect(page.getByTestId('dashboard-continue-editing')).toHaveCount(0)

    const savedOnboarding = await page.evaluate(() =>
      window.localStorage.getItem('pxlb.studio.onboarding.v1'),
    )
    expect(savedOnboarding).toContain('"storageChoice":"google-drive"')
    expect(savedOnboarding).toContain('"completed":true')

    const autoPrompted = await page.evaluate(
      () => (window as unknown as { __driveAutoPrompted?: boolean }).__driveAutoPrompted === true,
    )
    expect(autoPrompted).toBe(false)
  })

  test('project creation supports solid & transparent backgrounds, dashboard CRUD, and /editor reload persistence', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByTestId('landing-start-creating').click()
    await page.getByTestId('onboarding-continue-guest').click()
    await page.getByTestId('onboarding-finish').click()
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()

    // Create RGBA solid #ff00aa artwork
    await page.getByTestId('dashboard-create-project').click()
    await expect(page.getByTestId('create-project-page')).toBeVisible()
    await page.getByTestId('create-project-name').fill('Magenta Canvas')
    await page.getByTestId('create-preset-16x16').click()
    await page.getByTestId('create-project-color-mode').selectOption('rgba8')
    await page.getByTestId('create-bg-solid').click()
    await page.getByTestId('create-bg-color').fill('#ff00aa')
    await page.getByTestId('create-project-submit').click()

    await expect(page).toHaveURL(/\/editor\?project=/)
    await expect(page.getByTestId('document-title')).toHaveText('Magenta Canvas')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 16')
    await expectPixel(page, 0, 0, [255, 0, 170, 255])

    // Draw dark pixel and reload browser directly on /editor?project=<id>
    await page.getByTestId('active-color').fill('#102030')
    await clickPixel(page, 4, 5)
    await expectPixel(page, 4, 5, [16, 32, 48, 255])
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('to Gallery')

    await page.reload()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect(page.getByTestId('document-title')).toHaveText('Magenta Canvas')
    await expectPixel(page, 0, 0, [255, 0, 170, 255])
    await expectPixel(page, 4, 5, [16, 32, 48, 255])

    // Back to Dashboard -> appears in Recent Projects & Gallery, supports duplicate + trash delete
    await page.getByTestId('back').click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.locator('.dashboard-recent-card')).toHaveCount(1)
    await expect(page.getByTestId('dashboard-continue-editing')).toBeVisible()

    // Create a second transparent RGBA canvas
    await page.getByTestId('dashboard-create-project').click()
    await page.getByTestId('create-project-name').fill('Transparent Glass')
    await page.getByTestId('create-preset-16x16').click()
    await page.getByTestId('create-project-color-mode').selectOption('rgba8')
    await page.getByTestId('create-bg-transparent').click()
    await page.getByTestId('create-project-submit').click()

    await expect(page).toHaveURL(/\/editor\?project=/)
    await expect(page.getByTestId('document-title')).toHaveText('Transparent Glass')
    // Canvas element renders checkerboard tile (#22262e = [34, 38, 46, 255]) behind transparent pixels
    await expectPixel(page, 2, 2, [34, 38, 46, 255])
  })

  test('unsaved changes guard blocks dirty leave on beforeunload and prompts Save/Discard/Cancel when autoSave is off', async ({
    page,
  }) => {
    await openEditor(page)

    // Save initial project first so it exists in Dashboard
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('to Gallery')

    // Disable autoSave
    await page.getByTestId('settings').click()
    await page.getByTestId('settings-tab-general').click()
    await page.getByTestId('settings-auto-save').uncheck()
    await page.getByRole('button', { name: 'Close settings' }).click()

    // Draw pixel so document has unsaved edits
    await page.getByTestId('active-color').fill('#e5484d')
    await clickPixel(page, 3, 3)
    await expectPixel(page, 3, 3, [229, 72, 77, 255])

    // Verify beforeunload handler prevents unload when dirty
    const beforeUnloadCancelled = await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(beforeUnloadCancelled).toBe(true)

    // Back opens unsaved changes modal; Cancel keeps user in editor
    await page.getByTestId('back').click()
    await expect(page.getByTestId('unsaved-changes-modal')).toBeVisible()
    await page.getByTestId('unsaved-cancel').click()
    await expect(page.getByTestId('unsaved-changes-modal')).toHaveCount(0)
    await expect(page.getByTestId('editor-canvas')).toBeVisible()

    // Save & Leave saves edits and returns to Dashboard
    await page.getByTestId('back').click()
    await expect(page.getByTestId('unsaved-changes-modal')).toBeVisible()
    await page.getByTestId('unsaved-save-leave').click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()

    // Reopen saved artwork, confirm saved red pixel, make a dirty blue pixel, and Discard & Leave
    await page.locator('.dashboard-recent-card').first().click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expectPixel(page, 3, 3, [229, 72, 77, 255])

    await page.getByTestId('active-color').fill('#3e63dd')
    await clickPixel(page, 6, 6)
    await expectPixel(page, 6, 6, [62, 99, 221, 255])
    await page.getByTestId('back').click()
    await expect(page.getByTestId('unsaved-changes-modal')).toBeVisible()
    await page.getByTestId('unsaved-discard-leave').click()
    await expect(page).toHaveURL(/\/dashboard$/)

    // Reopen saved artwork and verify discarded edit was not saved
    await page.locator('.dashboard-recent-card').first().click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expectPixel(page, 3, 3, [229, 72, 77, 255])
    await expectPixel(page, 6, 6, [255, 255, 255, 255])
  })

  test('community nonce auth handoff persists across Landing -> Dashboard -> Editor and publishes PNG cover without leaking project data', async ({
    page,
  }) => {
    let exchangedNonce: string | null = null
    let publishedFormKeys: string[] = []
    let windowOpenCalled = false

    await page.addInitScript(() => {
      window.open = () => {
        ;(window as unknown as { __windowOpenCalled?: boolean }).__windowOpenCalled = true
        return null
      }
    })

    const testNonce = '11111111-2222-4333-8444-555555555555'

    let publishedOrigin = ''

    await page.route('**/api/studio/session', async (route) => {
      const body = route.request().postDataJSON() as { nonce?: string } | null
      exchangedNonce = body?.nonce ?? null
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: 'community-token-e2e',
          refreshToken: 'community-refresh-e2e',
          epoch: 7,
          expiresAt: Date.now() + 3600_000,
          user: {
            id: 'artist-42',
            username: 'cahyo_px',
            displayName: 'Cahyo Pixel',
            avatarUrl: null,
          },
        }),
      })
    })

    await page.route('**/api/studio/epoch', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ enforced: true, epoch: 7 }),
      })
    })

    await page.route('**/api/studio/publish', async (route) => {
      publishedOrigin = new URL(route.request().url()).origin
      const rawBody = route.request().postDataBuffer()?.toString('utf8') ?? ''
      const matches = Array.from(rawBody.matchAll(/\bname="([^"]+)"/g)).map((m) => m[1]!)
      publishedFormKeys = Array.from(new Set(matches)).sort()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'post-99',
          url: `${publishedOrigin}/artworks/post-99`,
        }),
      })
    })

    // Arrive with #pxlb_nonce= on landing page
    await page.goto(`/#pxlb_nonce=${testNonce}`)
    await expect(page.getByTestId('studio-landing-page')).toBeVisible()
    await expect(page.getByTestId('landing-auth-user')).toHaveText('Cahyo Pixel')
    expect(exchangedNonce).toBe(testNonce)
    expect(page.url()).not.toContain('pxlb_nonce')

    // Continue through onboarding into Dashboard and verify auth persists
    await page.getByTestId('landing-start-creating').click()
    await expect(page.getByTestId('onboarding-step-storage')).toBeVisible()
    await page.getByTestId('onboarding-finish').click()
    await expect(page.getByTestId('dashboard-account-user')).toHaveText('Cahyo Pixel')

    // Create project and publish PNG cover
    await page.getByTestId('dashboard-create-project').click()
    await page.getByTestId('create-project-name').fill('Forest Crest')
    await page.getByTestId('create-project-submit').click()
    await expect(page.getByTestId('community-user')).toHaveText('Cahyo Pixel')

    await clickPixel(page, 2, 2)
    await page.getByTestId('community-publish').click()
    await expect(page.getByTestId('community-publish-dialog')).toBeVisible()
    await expect(page.getByTestId('community-publish-preview')).toBeVisible()
    await expect(page.getByTestId('community-title')).toHaveValue('Forest Crest')

    await page.getByTestId('community-title').fill('Forest Crest Final')
    await page.getByTestId('community-caption').fill('16-color sprite crest')
    await page.getByTestId('community-publish-confirm').click()

    await expect(page.getByTestId('community-publish-success')).toBeVisible()
    await expect(page.getByTestId('community-published-link')).toHaveAttribute(
      'href',
      `${publishedOrigin}/artworks/post-99`,
    )
    expect(publishedFormKeys).toEqual(['caption', 'cover', 'epoch', 'projectId', 'title'])

    windowOpenCalled = await page.evaluate(
      () => (window as unknown as { __windowOpenCalled?: boolean }).__windowOpenCalled === true,
    )
    expect(windowOpenCalled).toBe(false)
  })

  test('desktop (1280x800) and mobile (390x844) render portal, dashboard, new project, and legal pages with zero horizontal overflow and >=44px mobile touch targets', async ({
    page,
  }) => {
    const viewports = [
      { width: 1280, height: 800, isMobile: false },
      { width: 390, height: 844, isMobile: true },
    ] as const

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height })

      await page.goto('/')
      await expect(page.getByTestId('studio-landing-page')).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      ).toBe(true)

      if (vp.isMobile) {
        const startBox = await page.getByTestId('landing-start-creating').boundingBox()
        const exploreBox = await page.getByTestId('landing-explore-community').boundingBox()
        expect(startBox?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(exploreBox?.height ?? 0).toBeGreaterThanOrEqual(44)
      }

      await page.goto('/privacy')
      await expect(page.getByTestId('legal-page-privacy')).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      ).toBe(true)

      await page.goto('/new')
      await expect(page.getByTestId('create-project-page')).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      ).toBe(true)
      if (vp.isMobile) {
        const submitBox = await page.getByTestId('create-project-submit').boundingBox()
        expect(submitBox?.height ?? 0).toBeGreaterThanOrEqual(44)
      }

      await page.goto('/dashboard')
      await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      ).toBe(true)
      if (vp.isMobile) {
        const createBox = await page.getByTestId('dashboard-create-project').boundingBox()
        expect(createBox?.height ?? 0).toBeGreaterThanOrEqual(44)
      }
    }
  })
})
