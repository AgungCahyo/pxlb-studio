import { expect, test, type Page } from '@playwright/test'
import { clickPixel, openEditor } from '../../apps/studio-web/e2e/helpers'

const SESSION = {
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'audit',
    displayName: 'Audit',
    avatarUrl: null,
    role: 'member',
  },
  accessToken: 'audit-access-token-0123456789',
  expiresAt: Date.now() + 60 * 60 * 1000,
  epoch: 1,
  sessionMode: 'access_token_only',
  reauthPath: '/api/studio/handoff',
}

async function installSession(page: Page, session: typeof SESSION) {
  await page.addInitScript((value) => {
    localStorage.setItem(
      'pxlb.studio.onboarding.v1',
      JSON.stringify({
        completed: true,
        completedAt: '2026-12-06T00:00:00.000Z',
        storageChoice: 'device',
        authMode: 'guest',
      }),
    )
    sessionStorage.setItem('pxlb.community.session.v1', JSON.stringify(value))
  }, session)
}

function extractPngFromMultipart(body: Buffer): Buffer {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const iendChunk = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82])
  const start = body.indexOf(pngMagic)
  const end = start >= 0 ? body.indexOf(iendChunk, start) : -1
  if (start < 0 || end < 0) throw new Error('Multipart body does not contain a PNG payload')
  return body.subarray(start, end + iendChunk.length)
}

test('STU-003 publish POST ignores onion skin when enabled', async ({ page }) => {
  const pngs: Buffer[] = []
  await page.route('**/api/studio/epoch', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ enforced: true, epoch: 1 }),
    }),
  )
  await page.route('**/api/studio/publish', async (route) => {
    pngs.push(extractPngFromMultipart(route.request().postDataBuffer() ?? Buffer.alloc(0)))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ url: 'https://pxlb.fun/creation/audit' }),
    })
  })
  await installSession(page, SESSION)
  await openEditor(page)
  await expect(page.getByTestId('community-user')).toBeVisible()
  await page.getByTestId('active-color').fill('#ff0000')
  await clickPixel(page, 2, 2)
  await page.getByTestId('add-frame').click()
  await page.getByTestId('active-color').fill('#0000ff')
  await clickPixel(page, 6, 2)

  await page.getByTestId('community-publish').click()
  await page.getByTestId('community-publish-confirm').click()
  await expect.poll(() => pngs.length).toBe(1)

  await page.getByTestId('community-publish-close').click()
  await page.getByTestId('toggle-onion').click()
  await page.getByTestId('community-publish').click()
  await page.getByTestId('community-publish-confirm').click()
  await expect.poll(() => pngs.length).toBe(2)
  expect(pngs[0]!.equals(pngs[1]!)).toBe(true)
})

test('STU-004 IndexedDB failure still offers the sessionStorage recovery snapshot', async ({ page }) => {
  await page.addInitScript(() => {
    const original = indexedDB.open.bind(indexedDB)
    indexedDB.open = ((name: string, version?: number) => {
      if (name === 'pxlb-studio-db') throw new Error('audit blocked indexedDB')
      return original(name, version)
    }) as typeof indexedDB.open
  })
  await openEditor(page)
  await page.getByTestId('active-color').fill('#ff0000')
  await clickPixel(page, 3, 3)
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('pxlb.recovery.active')), { timeout: 5_000 })
    .not.toBeNull()
  await page.reload()
  await expect(page.getByTestId('recovery-modal')).toBeVisible()
  const stillThere = await page.evaluate(() => sessionStorage.getItem('pxlb.recovery.active'))
  expect(stillThere).not.toBeNull()
})

test('STU-006 an epoch HTTP 500 clears the signed-in session', async ({ page }) => {
  await page.route('**/api/studio/epoch', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }),
  )
  await installSession(page, SESSION)
  await openEditor(page)
  await expect(page.getByTestId('community-reauth-banner')).toBeVisible()
  await expect(page.getByTestId('community-user')).toHaveCount(0)
})

test('STU-010 an off-origin publish URL is not linked', async ({ page }) => {
  await page.route('**/api/studio/epoch', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ enforced: true, epoch: 1 }),
    }),
  )
  await page.route('**/api/studio/publish', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ url: 'https://example.invalid/phish' }),
    }),
  )
  await installSession(page, SESSION)
  await openEditor(page)
  await expect(page.getByTestId('community-user')).toBeVisible()
  await page.getByTestId('community-publish').click()
  await page.getByTestId('community-publish-confirm').click()
  await expect(page.getByTestId('community-publish-error')).toBeVisible()
  await expect(page.getByTestId('community-published-link')).toHaveCount(0)
})
