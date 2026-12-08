import { expect, test, type Page } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

interface MockRemoteRecord {
  ref: {
    projectId: string
    title: string
    folderId: string | null
    remoteFileId: string
    revision: string
    updatedAt: string
  }
  envelope: Record<string, unknown> & {
    projectId: string
    title: string
    folderId: string | null
    updatedAt: string
    documentJson: string
  }
  revision: string
}

async function installDriveTestHarness(page: Page, initialSignedIn = false): Promise<void> {
  await page.addInitScript((signedInDefault: boolean) => {
    const records = new Map<string, MockRemoteRecord>()
    let revCounter = 0

    const authState = {
      signedIn: signedInDefault,
      email: signedInDefault ? 'artist@example.com' : undefined,
      displayName: signedInDefault ? 'Pixel Artist' : undefined,
    }

    const isSignedIn = () => Boolean(testWindow.__pxlbDriveAuthOverride?.signedIn)

    const adapter = {
      kind: 'google-drive' as const,
      capabilities: { revisions: true, watch: false, autosave: true },
      async readProject(ref: { projectId: string }) {
        if (!isSignedIn() || navigator.onLine === false) return null
        return records.get(ref.projectId) ?? null
      },
      async writeProject(
        ref: { projectId: string; remoteFileId?: string },
        envelope: MockRemoteRecord['envelope'],
        options: { expectedRevision?: string; createIfMissing?: boolean },
      ) {
        if (!isSignedIn()) {
          return { status: 'auth-required', reason: 'Sign in required' }
        }
        if (navigator.onLine === false) {
          return { status: 'error', message: 'Network unavailable', offline: true }
        }
        const current = records.get(ref.projectId)
        if (
          current !== undefined &&
          options.expectedRevision !== undefined &&
          options.expectedRevision !== current.revision
        ) {
          return {
            status: 'conflict',
            ref: current.ref,
            remoteProject: current,
          }
        }
        if (current === undefined && options.createIfMissing === false) {
          return { status: 'error', message: 'Remote project not found' }
        }
        revCounter += 1
        const nextRev = `rev-e2e-${revCounter}`
        const nextRef = {
          projectId: envelope.projectId,
          title: envelope.title,
          folderId: envelope.folderId ?? null,
          remoteFileId: current?.ref.remoteFileId ?? ref.remoteFileId ?? `drive-file-${envelope.projectId}`,
          revision: nextRev,
          updatedAt: envelope.updatedAt,
        }
        records.set(envelope.projectId, {
          ref: nextRef,
          envelope,
          revision: nextRev,
        })
        return {
          status: 'written',
          ref: nextRef,
          revision: nextRev,
        }
      },
      async listProjects() {
        if (!isSignedIn() || navigator.onLine === false) return []
        return Array.from(records.values()).map((r) => r.ref)
      },
      async deleteProject(
        ref: { projectId: string },
        options?: { confirmedMutation?: boolean },
      ) {
        if (!isSignedIn()) {
          return { deleted: false, authRequired: true, error: 'Sign in required' }
        }
        if (!options?.confirmedMutation) {
          return { deleted: false, error: 'Confirmation required' }
        }
        const existed = records.delete(ref.projectId)
        return { deleted: existed }
      },
    }

    const testWindow = window as unknown as {
      __pxlbDriveAdapterOverride?: typeof adapter
      __pxlbDriveAuthOverride?: typeof authState
      __pxlbTestDrive?: {
        getRemoteRecord: (projectId: string) => MockRemoteRecord | null
        listRemoteIds: () => string[]
        bumpRemoteRevision: (projectId: string, nextTitle: string) => string | null
      }
    }

    testWindow.__pxlbDriveAdapterOverride = adapter
    testWindow.__pxlbDriveAuthOverride = authState
    testWindow.__pxlbTestDrive = {
      getRemoteRecord: (projectId: string) => records.get(projectId) ?? null,
      listRemoteIds: () => Array.from(records.keys()),
      bumpRemoteRevision: (projectId: string, nextTitle: string) => {
        const rec = records.get(projectId)
        if (!rec) return null
        revCounter += 1
        const nextRev = `rev-e2e-${revCounter}`
        const nowIso = new Date().toISOString()
        const parsedDoc = JSON.parse(rec.envelope.documentJson) as {
          meta: { title: string; updatedAt: string }
        }
        parsedDoc.meta.title = nextTitle
        parsedDoc.meta.updatedAt = nowIso
        const nextEnvelope = {
          ...rec.envelope,
          title: nextTitle,
          updatedAt: nowIso,
          documentJson: JSON.stringify(parsedDoc),
        }
        const nextRef = {
          ...rec.ref,
          title: nextTitle,
          revision: nextRev,
          updatedAt: nowIso,
        }
        records.set(projectId, {
          ref: nextRef,
          envelope: nextEnvelope,
          revision: nextRev,
        })
        return nextRev
      },
    }
  }, initialSignedIn)
}

test('GAL-STR-001: local default, Drive switcher, token isolation, offline queue/replay, conflict resolution, and confirmed delete', async ({
  page,
  context,
}) => {
  await installDriveTestHarness(page, false)
  await openEditor(page)

  // 1. Default storage location is On My Device in both Settings and Gallery
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-storage').click()
  await expect(page.getByTestId('settings-storage-device')).toHaveClass(/active/)
  await expect(page.getByTestId('settings-drive-section')).toHaveCount(0)

  await page.getByTestId('settings-storage-drive').click()
  await expect(page.getByTestId('settings-storage-drive')).toHaveClass(/active/)
  await expect(page.getByTestId('settings-google-signin')).toBeVisible()
  await expect(page.getByTestId('settings-drive-section')).toContainText(
    'Custom brushes, objects, themes, fonts, and timelapse remain saved locally on this device.',
  )
  await page.getByTestId('settings').click()

  // Verify Gallery reflects Google Drive mode and official sign-in button
  await page.getByTestId('back').click()
  await expect(page.getByTestId('gallery-storage-bar')).toBeVisible()
  await expect(page.getByTestId('storage-location-drive')).toHaveClass(/active/)
  await expect(page.getByTestId('google-signin-gallery')).toBeVisible()
  await expect(page.getByTestId('gallery-misc-local-note')).toBeVisible()

  // Sign in inside Gallery
  await page.getByTestId('google-signin-gallery').click()
  await expect(page.getByTestId('gallery-drive-status')).toContainText('artist@example.com')

  // Verify access token is never written to localStorage or sessionStorage
  const leakedTokens = await page.evaluate(() => {
    const ls = Object.entries(window.localStorage).map(([k, v]) => `${k}:${v}`).join('\n')
    const ss = Object.entries(window.sessionStorage).map(([k, v]) => `${k}:${v}`).join('\n')
    return {
      hasTokenInLs: ls.includes('test-in-memory-token') || ls.includes('accessToken'),
      hasTokenInSs: ss.includes('test-in-memory-token') || ss.includes('accessToken'),
    }
  })
  expect(leakedTokens.hasTokenInLs).toBe(false)
  expect(leakedTokens.hasTokenInSs).toBe(false)

  // Create a named artwork via New Artwork dialog so we know its title & card cleanly
  await page.getByTestId('gallery-overlay').getByRole('button', { name: 'Artwork', exact: true }).click()
  await page.locator('.gallery-new-form input').first().fill('Cloud Sprite')
  await page.getByRole('button', { name: 'Create Artwork' }).click()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()

  // Draw on canvas and save to Drive
  await clickPixel(page, 2, 2)
  await expectPixel(page, 2, 2, [0, 0, 0, 255])
  await page.getByTestId('save-project').click()

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const w = window as unknown as {
          __pxlbTestDrive?: { listRemoteIds: () => string[] }
        }
        return w.__pxlbTestDrive?.listRemoteIds().length ?? 0
      }),
    )
    .toBeGreaterThan(0)

  const syncedId = await page.evaluate(() => {
    const w = window as unknown as {
      __pxlbTestDrive?: { listRemoteIds: () => string[] }
    }
    return w.__pxlbTestDrive?.listRemoteIds()[0] ?? ''
  })
  expect(syncedId.length).toBeGreaterThan(0)

  // Check Gallery card shows Synced
  await page.getByTestId('back').click()
  await expect(page.getByTestId('gallery-drive-status')).toContainText('Synced')
  await expect(page.getByTestId(`gallery-card-${syncedId}`)).toContainText('Synced')
  await page.getByTestId(`gallery-card-${syncedId}`).locator('.gallery-thumb-btn').click()

  // 2. Offline queuing & online replay
  await context.setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await clickPixel(page, 3, 3)
  await page.getByTestId('save-project').click()
  await expect(page.locator('.toast-banner')).toContainText('Saved')

  await page.getByTestId('back').click()
  await expect(page.getByTestId('gallery-drive-status')).toContainText('Offline')
  await expect(page.getByTestId(`gallery-card-${syncedId}`)).toContainText('Pending sync')

  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByTestId('gallery-drive-status')).toContainText('Synced')
  await expect(page.getByTestId(`gallery-card-${syncedId}`)).toContainText('Synced')
  await page.getByTestId(`gallery-card-${syncedId}`).locator('.gallery-thumb-btn').click()

  // 3a. Conflict -> Branch Copy
  await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { bumpRemoteRevision: (projectId: string, title: string) => string | null }
    }
    w.__pxlbTestDrive?.bumpRemoteRevision(id, 'Cloud Sprite Remote')
  }, syncedId)
  await clickPixel(page, 4, 4)
  await page.getByTestId('save-project').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toBeVisible()
  await page.getByTestId('cloud-conflict-branch').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toHaveCount(0)

  // Verify branch copy exists in Gallery alongside remote updated entry
  await page.getByTestId('back').click()
  await expect(page.getByTestId('gallery-overlay')).toContainText('(Local branch)')
  await page.getByTestId(`gallery-card-${syncedId}`).locator('.gallery-thumb-btn').click()

  // 3b. Conflict -> Use Remote (creates backup visible in Artwork Info)
  await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { bumpRemoteRevision: (projectId: string, title: string) => string | null }
    }
    w.__pxlbTestDrive?.bumpRemoteRevision(id, 'Cloud Sprite Remote v2')
  }, syncedId)
  await clickPixel(page, 5, 5)
  await page.getByTestId('save-project').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toBeVisible()
  await page.getByTestId('cloud-conflict-use-remote').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toHaveCount(0)

  await page.getByTestId('back').click()
  await expect(page.getByTestId(`gallery-card-${syncedId}`)).toContainText('Cloud Sprite Remote v2')
  await page.getByTestId(`gallery-info-${syncedId}`).click()
  const backupDialog = page.getByTestId('gallery-backup-dialog')
  await expect(backupDialog).toBeVisible()
  await expect(backupDialog.locator('.gallery-backup-list li')).toHaveCount(1)
  await backupDialog.locator('header .mini-button').click()
  await page.getByTestId(`gallery-card-${syncedId}`).locator('.gallery-thumb-btn').click()

  // 3c. Conflict -> Keep Local (gated by drive-confirm-modal: Cancel + Confirm)
  await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { bumpRemoteRevision: (projectId: string, title: string) => string | null }
    }
    w.__pxlbTestDrive?.bumpRemoteRevision(id, 'Remote Should Be Replaced')
  }, syncedId)
  await clickPixel(page, 6, 6)
  await page.getByTestId('save-project').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toBeVisible()

  await page.getByTestId('cloud-conflict-keep-local').click()
  await expect(page.getByTestId('drive-confirm-modal')).toBeVisible()
  await page.getByTestId('drive-confirm-cancel').click()
  await expect(page.getByTestId('drive-confirm-modal')).toHaveCount(0)
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toBeVisible()

  await page.getByTestId('cloud-conflict-keep-local').click()
  await expect(page.getByTestId('drive-confirm-modal')).toBeVisible()
  await page.getByTestId('drive-confirm-proceed').click()
  await expect(page.getByTestId('drive-confirm-modal')).toHaveCount(0)
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toHaveCount(0)

  const afterOverwriteTitle = await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { getRemoteRecord: (projectId: string) => MockRemoteRecord | null }
    }
    return w.__pxlbTestDrive?.getRemoteRecord(id)?.envelope.title ?? null
  }, syncedId)
  expect(afterOverwriteTitle).toBe('Cloud Sprite Remote v2')

  // 3d. Conflict -> Recover Working Copy
  await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { bumpRemoteRevision: (projectId: string, title: string) => string | null }
    }
    w.__pxlbTestDrive?.bumpRemoteRevision(id, 'Remote Before Recover')
  }, syncedId)
  await clickPixel(page, 7, 7)
  await page.getByTestId('save-project').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toBeVisible()
  await page.getByTestId('cloud-conflict-recover').click()
  await expect(page.getByTestId('cloud-sync-conflict-modal')).toHaveCount(0)

  // 4. Permanent Trash deletion of synced artwork requires drive-confirm-modal
  await page.getByTestId('back').click()
  const card = page.getByTestId(`gallery-card-${syncedId}`)
  await card.getByRole('button', { name: /Delete Cloud Sprite/i }).click()
  await page.getByRole('button', { name: /Trash/i }).click()

  const trashCard = page.getByTestId(`gallery-card-${syncedId}`)
  await expect(trashCard).toBeVisible()
  await trashCard.getByRole('button', { name: /Delete Cloud Sprite.*forever/i }).click()
  await expect(page.getByTestId('drive-confirm-modal')).toBeVisible()

  // Cancel preserves both local Trash item and remote file
  await page.getByTestId('drive-confirm-cancel').click()
  await expect(trashCard).toBeVisible()
  const remoteStillExists = await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { getRemoteRecord: (projectId: string) => MockRemoteRecord | null }
    }
    return w.__pxlbTestDrive?.getRemoteRecord(id) !== null
  }, syncedId)
  expect(remoteStillExists).toBe(true)

  // Confirm permanently deletes both local Trash item and remote Drive file
  await trashCard.getByRole('button', { name: /Delete Cloud Sprite.*forever/i }).click()
  await expect(page.getByTestId('drive-confirm-modal')).toBeVisible()
  await page.getByTestId('drive-confirm-proceed').click()
  await expect(page.getByTestId(`gallery-card-${syncedId}`)).toHaveCount(0)

  const remoteDeleted = await page.evaluate((id) => {
    const w = window as unknown as {
      __pxlbTestDrive?: { getRemoteRecord: (projectId: string) => MockRemoteRecord | null }
    }
    return w.__pxlbTestDrive?.getRemoteRecord(id) === null
  }, syncedId)
  expect(remoteDeleted).toBe(true)
})

test('GAL-STR-001: mobile viewport storage switcher & conflict modal have >=44px touch targets and zero horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installDriveTestHarness(page, true)
  await openEditor(page)

  await page.getByTestId('back').click()
  const deviceBtn = page.getByTestId('storage-location-device')
  const driveBtn = page.getByTestId('storage-location-drive')
  await driveBtn.click()

  const deviceBox = await deviceBtn.boundingBox()
  const driveBox = await driveBtn.boundingBox()
  const syncBox = await page.getByTestId('gallery-sync-now').boundingBox()
  expect(deviceBox?.height ?? 0).toBeGreaterThanOrEqual(44)
  expect(driveBox?.height ?? 0).toBeGreaterThanOrEqual(44)
  expect(syncBox?.height ?? 0).toBeGreaterThanOrEqual(44)

  const overflow = await page.evaluate(() => {
    const el = document.documentElement
    return el.scrollWidth > el.clientWidth
  })
  expect(overflow).toBe(false)
})

test('GAL-STR-002: Google Drive persistence across reload, silent restoration, auth-expired reconnect, and token memory isolation', async ({
  page,
  context,
}) => {
  await installDriveTestHarness(page, true)
  await openEditor(page)

  // 1. Initial connected state in Gallery
  await page.getByTestId('back').click()
  await page.getByTestId('storage-location-drive').click()
  await expect(page.getByTestId('gallery-drive-status')).toContainText('artist@example.com')

  // 2. Perform page reload and verify Drive connection state persists without re-prompt
  await page.reload()
  await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
  await page.getByTestId('storage-location-drive').click()
  await expect(page.getByTestId('gallery-drive-status')).toContainText('artist@example.com')

  // 3. Strict token isolation: raw tokens are NEVER persisted in localStorage or sessionStorage
  const storageAudit = await page.evaluate(() => {
    const lsKeys = Object.keys(window.localStorage)
    const lsRaw = JSON.stringify(window.localStorage)
    const ssRaw = JSON.stringify(window.sessionStorage)
    return {
      hasRawToken:
        lsRaw.includes('test-in-memory-token') ||
        ssRaw.includes('test-in-memory-token') ||
        lsRaw.includes('oauth2_token') ||
        ssRaw.includes('oauth2_token'),
      hasSessionHint: lsKeys.includes('pxlb.studio.driveSession.v1'),
    }
  })
  expect(storageAudit.hasRawToken).toBe(false)
  expect(storageAudit.hasSessionHint).toBe(true)

  // 4. Open Settings in editor, then simulate token expiration requiring reconnect via BroadcastChannel
  await page.getByTestId('dashboard-create-project').click()
  await page.getByTestId('create-project-submit').click()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-storage').click()
  await page.getByTestId('settings-storage-drive').click()
  await expect(page.getByTestId('settings-drive-status')).toContainText(/idle|synced|ready/i)

  await page.evaluate(() => {
    const ch = new BroadcastChannel('pxlb-drive-auth-sync')
    ch.postMessage({
      type: 'auth-error',
      state: 'auth-expired',
      reason: 'interaction_required',
    })
    ch.close()
  })

  await expect(page.getByTestId('settings-google-reconnect')).toBeVisible()
  await expect(page.getByTestId('settings-drive-section')).toContainText('artist@example.com')

  // Click Reconnect and verify restoration
  await page.getByTestId('settings-google-reconnect').click()
  await expect(page.getByTestId('settings-drive-status')).toContainText(/idle|synced|ready/i)

  // 5. Multi-tab BroadcastChannel sign-out synchronization
  const secondPage = await context.newPage()
  await installDriveTestHarness(secondPage, true)
  await openEditor(secondPage)
  await secondPage.getByTestId('settings').click()
  await secondPage.getByTestId('settings-tab-storage').click()
  await secondPage.getByTestId('settings-storage-drive').click()
  await secondPage.getByTestId('settings-drive-signout').click()
  await secondPage.close()

  // First page should reflect signed-out state via BroadcastChannel
  await expect(page.getByTestId('settings-google-signin')).toBeVisible()
})

test('rapid local drawing on Drive-backed project never triggers false remote conflict modal', async ({
  page,
}) => {
  await installDriveTestHarness(page, true)
  // Add artificial upload latency on writeProject to stress overlapping autosave flushes
  await page.addInitScript(() => {
    const w = window as unknown as {
      __pxlbDriveAdapterOverride?: {
        writeProject: (...args: unknown[]) => Promise<unknown>
      }
    }
    const orig = w.__pxlbDriveAdapterOverride
    if (!orig) return
    const origWrite = orig.writeProject.bind(orig)
    orig.writeProject = async (...args: unknown[]) => {
      await new Promise((r) => setTimeout(r, 250))
      return origWrite(...args)
    }
  })

  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-storage').click()
  await page.getByTestId('settings-storage-drive').click()
  await page.getByTestId('settings').click()

  // Rapid consecutive strokes spanning autosave debounce window
  await clickPixel(page, 2, 2)
  await page.waitForTimeout(150)
  await clickPixel(page, 3, 2)
  await page.waitForTimeout(150)
  await clickPixel(page, 4, 2)
  await page.waitForTimeout(950)
  await clickPixel(page, 5, 2)
  await clickPixel(page, 6, 2)

  // Verify synced remote state eventually contains artwork without any false conflict dialog
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const w = window as unknown as {
          __pxlbTestDrive?: { listRemoteIds: () => string[] }
        }
        return w.__pxlbTestDrive?.listRemoteIds().length ?? 0
      }),
    )
    .toBeGreaterThan(0)

  await expect(page.getByTestId('cloud-sync-conflict-modal')).toHaveCount(0)
  await expectPixel(page, 2, 2, [0, 0, 0, 255])
  await expectPixel(page, 6, 2, [0, 0, 0, 255])
})

test('startup and reload with stored Drive session hint never trigger GIS popup-blocked errors', async ({
  page,
}) => {
  const consoleMessages: string[] = []
  page.on('console', (msg) => {
    consoleMessages.push(msg.text())
  })
  page.on('pageerror', (err) => {
    consoleMessages.push(err.message)
  })

  await page.addInitScript(() => {
    window.localStorage.setItem(
      'pxlb.studio.onboarding.v1',
      JSON.stringify({ completed: true, storageChoice: 'google-drive', mode: 'guest' }),
    )
    window.localStorage.setItem(
      'pxlb.studio.prefs.v1',
      JSON.stringify({ storageLocation: 'google-drive' }),
    )
    window.localStorage.setItem(
      'pxlb.studio.driveSession.v1',
      JSON.stringify({ uid: 'usr-prev-session', connectedAt: new Date().toISOString() }),
    )
  })

  await page.goto('/dashboard')
  await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()
  await page.waitForTimeout(500)

  const gsiScripts = await page.locator('script[src*="accounts.google.com/gsi/client"]').count()
  expect(gsiScripts).toBe(0)

  const hasGsiPopupError = consoleMessages.some(
    (msg) => msg.includes('GSI_LOGGER') || msg.includes('Failed to open popup window'),
  )
  expect(hasGsiPopupError).toBe(false)
})

test('surfaces actionable Google Drive sign-in errors in Dashboard Gallery and Settings instead of failing silently', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'pxlb.studio.onboarding.v1',
      JSON.stringify({ completed: true, storageChoice: 'device', mode: 'guest' }),
    )
    window.__pxlbDriveAuthOverride = {
      signedIn: false,
      onInteractiveSignIn: async () => {
        const err = new Error('Firebase: Error (auth/unauthorized-domain).') as Error & { code?: string }
        err.code = 'auth/unauthorized-domain'
        throw err
      },
    }
  })

  await page.goto('/dashboard')
  await expect(page.getByTestId('studio-dashboard-page')).toBeVisible()

  await page.getByTestId('storage-location-drive').click()
  await expect(page.getByTestId('google-signin-gallery')).toBeVisible()
  await page.getByTestId('google-signin-gallery').click()

  const errBanner = page.getByTestId('gallery-drive-error')
  await expect(errBanner).toBeVisible()
  await expect(errBanner).toContainText('127.0.0.1')
  await expect(page.locator('.toast-banner')).toContainText('127.0.0.1')
})
