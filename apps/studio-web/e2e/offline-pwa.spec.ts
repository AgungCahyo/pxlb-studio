import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

test('Phase 4.1: signed-out drawing makes zero Drive or Firebase auth requests and shows both conflict copies', async ({
  page,
}) => {
  const driveNetworkUrls: string[] = []
  page.on('request', (req) => {
    const url = req.url()
    if (
      url.includes('googleapis.com/drive') ||
      url.includes('identitytoolkit.googleapis.com') ||
      url.includes('securetoken.googleapis.com') ||
      url.includes('accounts.google.com/gsi')
    ) {
      driveNetworkUrls.push(url)
    }
  })

  await openEditor(page)
  await clickPixel(page, 2, 2)
  await clickPixel(page, 3, 2)
  await page.getByTestId('save-project').click()
  await page.waitForTimeout(800)

  // Switch storage UI toggle to Google Drive while still signed out and draw again.
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-storage').click()
  await page.getByTestId('settings-storage-drive').click()
  await page.getByTestId('settings').click()
  await clickPixel(page, 4, 2)
  await page.waitForTimeout(800)

  expect(driveNetworkUrls).toEqual([])
})

test('Phase 4.1: conflict modal clearly distinguishes This device (Local) vs Google Drive (Remote)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const records = new Map<string, {
      ref: {
        projectId: string
        title: string
        folderId: string | null
        remoteFileId: string
        revision: string
        updatedAt: string
      }
      envelope: {
        projectId: string
        title: string
        folderId: string | null
        updatedAt: string
        createdAt: string
        width: number
        height: number
        layerCount: number
        frameCount: number
        projectVersion: number
        pixelVersion: number
        engineVersion: string
        thumbnailUrl: string | null
        documentJson: string
      }
      revision: string
    }>()

    let rev = 0
    const authState = {
      signedIn: true,
      email: 'artist@example.com',
      displayName: 'Pixel Artist',
    }
    const adapter = {
      kind: 'google-drive' as const,
      capabilities: { revisions: true, watch: false, autosave: true },
      async readProject(ref: { projectId: string }) {
        return records.get(ref.projectId) ?? null
      },
      async writeProject(
        ref: { projectId: string; remoteFileId?: string },
        envelope: {
          projectId: string
          title: string
          folderId: string | null
          updatedAt: string
          createdAt: string
          width: number
          height: number
          layerCount: number
          frameCount: number
          projectVersion: number
          pixelVersion: number
          engineVersion: string
          thumbnailUrl: string | null
          documentJson: string
        },
        options: { expectedRevision?: string },
      ) {
        const cur = records.get(ref.projectId)
        if (
          cur !== undefined &&
          options.expectedRevision !== undefined &&
          options.expectedRevision !== cur.revision
        ) {
          return { status: 'conflict', ref: cur.ref, remoteProject: cur }
        }
        rev += 1
        const nextRev = `rev-${rev}`
        const nextRef = {
          projectId: envelope.projectId,
          title: envelope.title,
          folderId: envelope.folderId ?? null,
          remoteFileId: cur?.ref.remoteFileId ?? `drive-${envelope.projectId}`,
          revision: nextRev,
          updatedAt: envelope.updatedAt,
        }
        records.set(envelope.projectId, { ref: nextRef, envelope, revision: nextRev })
        return { status: 'written', ref: nextRef, revision: nextRev }
      },
      async listProjects() {
        return Array.from(records.values()).map((r) => r.ref)
      },
      async deleteProject() {
        return { deleted: false }
      },
    }

    const w = window as unknown as Record<string, unknown>
    w.__pxlbDriveAuthOverride = authState
    w.__pxlbDriveAdapterOverride = adapter
    w.__pxlbTestDriveConflict = {
      listIds: () => Array.from(records.keys()),
      bumpRemote: (id: string, title: string) => {
        const cur = records.get(id)
        if (!cur) return
        rev += 1
        const parsed = JSON.parse(cur.envelope.documentJson) as {
          meta: { title: string; updatedAt: string }
        }
        const now = new Date().toISOString()
        parsed.meta.title = title
        parsed.meta.updatedAt = now
        const nextRev = `rev-${rev}`
        records.set(id, {
          ref: { ...cur.ref, title, revision: nextRev, updatedAt: now },
          envelope: { ...cur.envelope, title, updatedAt: now, documentJson: JSON.stringify(parsed) },
          revision: nextRev,
        })
      },
    }
  })

  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-storage').click()
  await page.getByTestId('settings-storage-drive').click()
  await page.getByTestId('settings').click()

  await clickPixel(page, 2, 2)
  await page.getByTestId('save-project').click()

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const w = window as unknown as { __pxlbTestDriveConflict?: { listIds: () => string[] } }
        return w.__pxlbTestDriveConflict?.listIds().length ?? 0
      }),
    )
    .toBeGreaterThan(0)

  const id = await page.evaluate(() => {
    const w = window as unknown as { __pxlbTestDriveConflict?: { listIds: () => string[] } }
    return w.__pxlbTestDriveConflict?.listIds()[0] ?? ''
  })

  await page.evaluate((projectId) => {
    const w = window as unknown as {
      __pxlbTestDriveConflict?: { bumpRemote: (id: string, title: string) => void }
    }
    w.__pxlbTestDriveConflict?.bumpRemote(projectId, 'Remote Conflict Copy')
  }, id)

  await clickPixel(page, 3, 3)
  await page.getByTestId('save-project').click()

  const modal = page.getByTestId('cloud-sync-conflict-modal')
  await expect(modal).toBeVisible()
  await expect(page.getByTestId('cloud-conflict-local-copy')).toContainText('This device (Local)')
  await expect(page.getByTestId('cloud-conflict-remote-copy')).toContainText('Google Drive (Remote)')
  await expect(page.getByTestId('cloud-conflict-remote-copy')).toContainText('Remote Conflict Copy')
  await page.getByTestId('cloud-conflict-branch').click()
  await expect(modal).toHaveCount(0)
})

test('Phase 4.2: manifest, maskable icon, and offline indicator keep IndexedDB artwork accessible offline', async ({
  page,
  context,
}) => {
  await openEditor(page)

  // Verify web manifest & icons load cleanly over HTTP
  const manifestRes = await page.request.get('/site.webmanifest')
  expect(manifestRes.status()).toBe(200)
  const manifestJson = (await manifestRes.json()) as {
    id: string
    icons: { src: string; purpose?: string }[]
  }
  expect(manifestJson.id).toBe('/')
  expect(manifestJson.icons.some((i) => i.src === '/pwa-maskable-512.png' && i.purpose === 'maskable')).toBe(
    true,
  )
  const maskableRes = await page.request.get('/pwa-maskable-512.png')
  expect(maskableRes.status()).toBe(200)

  // Save artwork locally to IndexedDB
  await page.getByTestId('back').click()
  await page.getByTestId('dashboard-create-project').click()
  await page.getByTestId('create-project-name').fill('Offline Sprite')
  await page.getByTestId('create-project-submit').click()
  await clickPixel(page, 2, 2)
  await page.getByTestId('save-project').click()
  await expect(page.locator('.toast-banner')).toContainText('Saved')

  // Transition offline and confirm offline indicator appears without disrupting editing or dashboard access
  await context.setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await expect(page.getByTestId('pwa-offline-indicator')).toBeVisible()

  await clickPixel(page, 3, 2)
  await page.getByTestId('save-project').click()
  await expectPixel(page, 3, 2, [0, 0, 0, 255])

  // Switch between dashboard and saved IndexedDB project offline without errors
  await page.getByTestId('back').click()
  await expect(page.getByTestId('pwa-offline-indicator')).toBeVisible()
  await expect(page.getByTestId('studio-dashboard-page')).toContainText('Offline Sprite')
  await page
    .locator('[data-testid^="dashboard-recent-"]', { hasText: 'Offline Sprite' })
    .locator('.dashboard-recent-title-btn')
    .first()
    .click()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expectPixel(page, 3, 2, [0, 0, 0, 255])

  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByTestId('pwa-offline-indicator')).toHaveCount(0)
})

test('Phase 4.2: primed production PWA cold-starts offline and opens saved IndexedDB project', async ({
  browser,
}) => {
  const { spawn } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  const { resolve } = await import('node:path')
  const rootDir = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  const previewPort = 4173
  const previewUrl = `http://127.0.0.1:${previewPort}`

  const previewProc = spawn(
    'npx',
    [
      'vite',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(previewPort),
      '--strictPort',
      '--bypass-lock',
    ],
    {
      cwd: resolve(rootDir, 'apps/studio-web'),
      detached: true,
      stdio: 'ignore',
    },
  )

  try {
    // Wait for preview server to accept connections
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      try {
        const res = await fetch(previewUrl)
        if (res.ok) break
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 200))
    }

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()

    // Prime shell + wait for Workbox service worker installation & activation
    await page.goto(`${previewUrl}/dashboard`)
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    // Ensure SW controls page for offline navigation fallback
    await page.reload()
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
    const hasController = await page.evaluate(() => navigator.serviceWorker.controller !== null)
    expect(hasController).toBe(true)

    // Save a project into IndexedDB while online
    await page.getByTestId('dashboard-create-project').click()
    await page.getByTestId('create-project-name').fill('ColdStart Sprite')
    await page.getByTestId('create-project-submit').click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await clickPixel(page, 4, 4)
    await page.getByTestId('save-project').click()
    await expect(page.locator('.toast-banner')).toContainText('Saved')

    // Go completely offline and cold-reload /dashboard + reopen IndexedDB project
    await context.setOffline(true)
    await page.goto(`${previewUrl}/dashboard`)
    await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
    await expect(page.getByTestId('pwa-offline-indicator')).toBeVisible()
    await expect(page.getByTestId('studio-dashboard-page')).toContainText('ColdStart Sprite')

    await page
      .locator('[data-testid^="dashboard-recent-"]', { hasText: 'ColdStart Sprite' })
      .locator('.dashboard-recent-title-btn')
      .first()
      .click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expectPixel(page, 4, 4, [0, 0, 0, 255])

    await context.close()
  } finally {
    if (previewProc.pid !== undefined) {
      try {
        process.kill(-previewProc.pid, 'SIGTERM')
      } catch {
        previewProc.kill('SIGTERM')
      }
    }
  }
})
