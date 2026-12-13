import { expect, test } from '@playwright/test'

// Minimal valid 2x2 RGBA PNG (70 bytes)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

test.describe('PXLB Development Preview Status & Account-Free Feedback Flow', () => {
  test('renders Development Preview status tiers, known limitations, working Studio/Community links, and >=44px mobile layout with 0 overflow', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    for (const vp of [
      { width: 1440, height: 900, mobile: false },
      { width: 390, height: 844, mobile: true },
    ] as const) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/')

      await expect(page.getByTestId('studio-landing-page')).toBeVisible()
      await expect(page.getByTestId('landing-dev-status')).toBeVisible()
      await expect(page.getByTestId('status-tier-stable')).toBeVisible()
      await expect(page.getByTestId('status-tier-experimental')).toBeVisible()
      await expect(page.getByTestId('status-tier-in-progress')).toBeVisible()
      await expect(page.getByTestId('status-tier-planned')).toBeVisible()
      await expect(page.getByTestId('known-limitations-box')).toBeVisible()

      await expect(page.getByTestId('landing-feedback-section')).toBeVisible()
      await expect(page.getByTestId('preview-feedback-form')).toBeVisible()
      await expect(page.getByTestId('feedback-privacy-notice')).toBeVisible()

      // Verify Community link target
      const communityHref = await page
        .getByTestId('landing-explore-community')
        .getAttribute('href')
      expect(communityHref).toMatch(/^https?:\/\//)

      // Verify 0 horizontal overflow
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

      if (vp.mobile) {
        const submitBox = await page.getByTestId('feedback-submit-btn').boundingBox()
        const attachBox = await page.getByTestId('feedback-attach-btn').boundingBox()
        const bugCatBox = await page.getByTestId('feedback-category-bug').boundingBox()
        expect(submitBox?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(attachBox?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(bugCatBox?.height ?? 0).toBeGreaterThanOrEqual(44)
      }
    }

    // Verify Studio navigation from landing CTA still enters onboarding/dashboard cleanly
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('hero-feedback-link').click()
    await expect(page.getByTestId('preview-feedback-form')).toBeVisible()
    await page.getByTestId('landing-start-creating').click()
    await expect(
      page.locator('[data-testid="onboarding-modal"], [data-testid="studio-dashboard-page"]'),
    ).toBeVisible()

    expect(pageErrors).toEqual([])
  })

  test('validates fields, attaches/removes real PNG screenshots, preserves honest failure state on remote permission rejection, and completes submission confirmation when Firestore commits', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    await page.getByTestId('nav-feedback-link').click()
    await expect(page.getByTestId('preview-feedback-form')).toBeVisible()

    // 1. Client validation rejects blank submit cleanly without firing network write
    await page.getByTestId('feedback-submit-btn').click()
    await expect(page.getByTestId('feedback-validation-alert')).toBeVisible()

    // 2. Exercise category selection and screenshot attachment upload + removal + re-attach
    await page.getByTestId('feedback-category-ux-ui').click()
    await expect(page.getByTestId('feedback-category-ux-ui')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await page.getByTestId('feedback-category-bug').click()
    await expect(page.getByTestId('feedback-repro-input')).toBeVisible()

    const fileInput = page.getByTestId('feedback-file-input')
    await fileInput.setInputFiles({
      name: 'repro-capture.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    })
    await expect(page.getByTestId('feedback-attachment-list')).toContainText('repro-capture.png')

    // Reject unsupported file extension safely
    await fileInput.setInputFiles({
      name: 'script.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('MZ'),
    })
    await expect(page.getByTestId('feedback-attachment-error')).toBeVisible()

    // Remove attachment then attach again
    await page.locator('[data-testid^="feedback-remove-attachment-"]').first().click()
    await expect(page.getByTestId('feedback-attachment-list')).toHaveCount(0)

    await fileInput.setInputFiles({
      name: 'pixel-bug.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    })
    await expect(page.getByTestId('feedback-attachment-list')).toContainText('pixel-bug.png')

    // Fill structured feedback fields
    await page.getByTestId('feedback-area-select').selectOption('timeline-animation')
    await page.getByTestId('feedback-title-input').fill('Timeline zoom desyncs on fast scrub')
    await page
      .getByTestId('feedback-description-input')
      .fill('Scrubbing rapidly across 12 frames leaves cel preview one frame behind until pointerup.')
    await page.getByTestId('feedback-repro-input').fill('1. Add 12 frames\n2. Scrub quickly')
    await page.getByTestId('feedback-expected-input').fill('Immediate cel update')
    await page.getByTestId('feedback-actual-input').fill('Preview lags 1 frame')
    await page.getByTestId('feedback-contact-input').fill('@qa_pixel_tester')

    // 3. Test live submission attempt (unmocked): confirms real Firestore endpoint is hit and honest error UI appears if external rules haven't been deployed yet
    let sawLiveOutcome: 'confirmed' | 'error' = 'error'
    await page.getByTestId('feedback-submit-btn').click()

    const outcomeLocator = page.locator(
      '[data-testid="feedback-confirmation"], [data-testid="feedback-error-alert"]',
    )
    await expect(outcomeLocator).toBeVisible({ timeout: 15_000 })

    if ((await page.getByTestId('feedback-confirmation').count()) > 0) {
      sawLiveOutcome = 'confirmed'
      const refId = (await page.getByTestId('feedback-reference-id').textContent())?.trim() ?? ''
      expect(refId).toMatch(/^pxfb_[a-zA-Z0-9_-]+$/)
    } else {
      // Honest permission error preserves draft and exposes retry + JSON export fallback (never fake success)
      await expect(page.getByTestId('feedback-download-fallback')).toBeVisible()
      await expect(page.getByTestId('feedback-title-input')).toHaveValue(
        'Timeline zoom desyncs on fast scrub',
      )

      const downloadPromise = page.waitForEvent('download')
      await page.getByTestId('feedback-download-fallback').click()
      const download = await downloadPromise
      expect(download.suggestedFilename()).toMatch(/^pxlb-feedback-\d+\.json$/)
    }

    // 4. If external pxlbstudio DB denied permission awaiting owner rule deployment, verify full Firestore WebChannel Commit & confirmation UI flow
    if (sawLiveOutcome === 'error') {
      const frameChunk = (obj: unknown) => {
        const serialized = `${JSON.stringify(obj)}\n`
        return `${serialized.length}\n${serialized}`
      }
      const corsHeaders = {
        'access-control-allow-origin': 'http://127.0.0.1:3000',
        'access-control-allow-credentials': 'true',
        'access-control-expose-headers': 'x-http-session-id, x-client-wire-protocol',
        'x-client-wire-protocol': 'webchannel',
        'content-type': 'text/plain; charset=utf-8',
      }

      let capturedWriteBody = ''
      let pendingWriteResults: Array<Record<string, unknown>> | null = null
      let pendingGetRoute: Parameters<Parameters<typeof page.route>[1]>[0] | null = null
      let aidSeq = 1

      await page.route('**/firestore.googleapis.com/**/Write/channel**', async (route) => {
        const req = route.request()
        const url = new URL(req.url())

        if (req.method() === 'POST') {
          const body = req.postData() ?? ''
          if (url.searchParams.get('TYPE') === 'terminate') {
            if (pendingGetRoute) {
              const dangling = pendingGetRoute
              pendingGetRoute = null
              await dangling.fulfill({ status: 200, headers: corsHeaders, body: '' }).catch(() => undefined)
            }
            await route.fulfill({ status: 200, headers: corsHeaders, body: '' })
            return
          }
          if (body.includes('ofs=0')) {
            await route.fulfill({
              status: 200,
              headers: { ...corsHeaders, 'x-http-session-id': 'e2e-gsid-1' },
              body: frameChunk([[0, ['c', 'e2e-sid-1', '', 8, 15, 30000]]]),
            })
            return
          }

          const params = new URLSearchParams(body)
          const payloadJson = params.get('req0___data__') ?? ''
          capturedWriteBody = payloadJson
          const parsed = JSON.parse(payloadJson) as {
            writes?: Array<{ updateTransforms?: Array<unknown> }>
          }
          const ts = '2026-12-13T01:45:00.000Z'
          pendingWriteResults = (parsed.writes ?? []).map((writeOp) => ({
            updateTime: ts,
            transformResults: (writeOp.updateTransforms ?? []).map(() => ({
              timestampValue: ts,
            })),
          }))

          await route.fulfill({ status: 200, headers: corsHeaders, body: frameChunk([0, 1, 7]) })

          if (pendingGetRoute && pendingWriteResults) {
            const getRoute = pendingGetRoute
            const writeResults = pendingWriteResults
            pendingGetRoute = null
            pendingWriteResults = null
            aidSeq += 1
            await getRoute.fulfill({
              status: 200,
              headers: corsHeaders,
              body: frameChunk([[aidSeq, [{ streamToken: `tok-${aidSeq}`, writeResults, commitTime: ts }]]]),
            })
          }
          return
        }

        const aid = Number(url.searchParams.get('AID') ?? '0')
        if (aid === 0) {
          await route.fulfill({
            status: 200,
            headers: corsHeaders,
            body: frameChunk([[1, [{ streamId: '0', streamToken: 'tok-1' }]]]),
          })
          return
        }

        if (pendingWriteResults) {
          const writeResults = pendingWriteResults
          pendingWriteResults = null
          aidSeq += 1
          await route.fulfill({
            status: 200,
            headers: corsHeaders,
            body: frameChunk([
              [aidSeq, [{ streamToken: `tok-${aidSeq}`, writeResults, commitTime: '2026-12-13T01:45:00.000Z' }]],
            ]),
          })
          return
        }

        pendingGetRoute = route
      })

      await page.getByTestId('feedback-retry-btn').click()
      await expect(page.getByTestId('feedback-confirmation')).toBeVisible({ timeout: 10_000 })
      const refId = (await page.getByTestId('feedback-reference-id').textContent())?.trim() ?? ''
      expect(refId).toMatch(/^pxfb_[a-zA-Z0-9_-]+$/)
      expect(capturedWriteBody).toContain('Timeline zoom desyncs on fast scrub')
      expect(capturedWriteBody).toContain('pixel-bug.png')
      expect(capturedWriteBody).toContain('timeline-animation')
      expect(capturedWriteBody).toContain('feedback')
      expect(capturedWriteBody).toContain('attachments')

      // Reset form via Submit Another button
      await page.getByTestId('feedback-submit-another').click()
      await expect(page.getByTestId('preview-feedback-form')).toBeVisible()
      await expect(page.getByTestId('feedback-title-input')).toHaveValue('')

      await page.unrouteAll({ behavior: 'ignoreErrors' })
    }

    expect(pageErrors).toEqual([])
  })
})
