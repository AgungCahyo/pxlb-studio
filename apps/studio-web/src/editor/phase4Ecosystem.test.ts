import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveDriveFirebaseConfig, type FirebaseDriveConfig } from './integrations/driveRuntime'
import { STUDIO_PWA_OPTIONS } from './pwa/pwaConfig'
import {
  IndexedDbWorkingStorageAdapter,
  MemoryProjectStorageAdapter,
  ProjectSyncManager,
  buildProjectEnvelope,
} from './storage/projectSyncService'
import { compositeDocument, createEditorDocument } from './model'
import { buildSavedProjectEntry } from './persistence'
import { saveProjectToStudioStorage } from './storage'
import { buildPublishForm } from './community/publishForm'
import { encodeRgbaPngBytes } from './formats'
import { translateActive } from './locale'

const STUDIO_WEB_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))

const FALLBACK_FIREBASE: FirebaseDriveConfig = {
  apiKey: 'fallback-api-key',
  authDomain: 'fallback-project.firebaseapp.com',
  projectId: 'fallback-project',
  storageBucket: 'fallback-project.firebasestorage.app',
  messagingSenderId: '123456',
  appId: '1:123456:web:fallback',
}

function makeEnvelope(title: string, id = 'proj-phase4') {
  const { document } = createEditorDocument(16, 16, title)
  const doc = { ...document, id }
  const composite = compositeDocument(doc, doc.activeFrameId)
  return buildProjectEnvelope(doc, composite, doc.meta.createdAt, null)
}

describe('Phase 4.1: production Drive configuration, conflict safety, and quota preservation', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('uses external VITE_FIREBASE_* config atomically and avoids partial cross-project mixing', () => {
    const injected = resolveDriveFirebaseConfig(
      {
        VITE_FIREBASE_API_KEY: 'prod-api-key',
        VITE_FIREBASE_AUTH_DOMAIN: 'prod-project.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'prod-project',
        VITE_FIREBASE_APP_ID: '1:999:web:prod',
      },
      FALLBACK_FIREBASE,
    )
    expect(injected.source).toBe('env')
    expect(injected.projectId).toBe('prod-project')
    expect(injected.storageBucket).toBe('prod-project.firebasestorage.app')

    const partial = resolveDriveFirebaseConfig(
      {
        VITE_FIREBASE_API_KEY: 'only-one-key',
      },
      FALLBACK_FIREBASE,
    )
    expect(partial.source).toBe('fallback')
    expect(partial.apiKey).toBe(FALLBACK_FIREBASE.apiKey)
    expect(partial.projectId).toBe(FALLBACK_FIREBASE.projectId)
  })

  it('archives displaced remote copy in conflict journal before keeping local', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new IndexedDbWorkingStorageAdapter()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    const remoteEnv = makeEnvelope('Remote Edition', 'proj-conflict')
    adapter.seedRemote(remoteEnv, 'rev-remote-2')
    const localEnv = makeEnvelope('Local Edition', 'proj-conflict')

    const conflict = {
      projectId: 'proj-conflict',
      title: localEnv.title,
      localEnvelope: localEnv,
      remoteProject: {
        ref: {
          projectId: 'proj-conflict',
          title: remoteEnv.title,
          folderId: null,
          revision: 'rev-remote-2',
          updatedAt: remoteEnv.updatedAt,
        },
        envelope: remoteEnv,
        revision: 'rev-remote-2',
      },
    }

    const res = await mgr.resolveConflict(conflict, 'keepLocal', {
      saveLocalBackup: async () => {},
      applyEnvelopeLocally: async () => {},
      createBranchEnvelope: async (env) => env,
      confirmedRemoteOverwrite: true,
    })

    expect('outcome' in res && res.outcome).toBe('synced')
    const journal = await working.readJournal('proj-conflict')
    const archivedRemote = journal.find(
      (evt) => evt.kind === 'sync-conflict' && evt.envelope?.title === 'Remote Edition',
    )
    expect(archivedRemote).toBeDefined()
  })

  it('preserves existing local gallery entries when storage write fails with QuotaExceededError', async () => {
    const { document: existingDoc } = createEditorDocument(8, 8, 'Existing Safe Sprite')
    const existingComposite = compositeDocument(existingDoc, existingDoc.activeFrameId)
    const existingEntry = buildSavedProjectEntry(existingDoc, existingComposite)

    const { document: newDoc } = createEditorDocument(8, 8, 'Oversized Sprite')
    const newComposite = compositeDocument(newDoc, newDoc.activeFrameId)

    const prevWindow = globalThis.window
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError')
    const mockStorage: Storage = {
      length: 0,
      clear: () => {},
      getItem: () => null,
      key: () => null,
      removeItem: () => {},
      setItem: () => {
        throw quotaError
      },
    }
    globalThis.window = {
      ...(prevWindow ?? {}),
      localStorage: mockStorage,
    } as unknown as Window & typeof globalThis

    try {
      const res = await saveProjectToStudioStorage(newDoc, newComposite, [existingEntry])
      expect(res.writeResult.ok).toBe(false)
      expect(res.writeResult.quotaExceeded).toBe(true)
      expect(res.entries).toHaveLength(1)
      expect(res.entries[0]?.id).toBe(existingEntry.id)
      expect(res.entries[0]?.title).toBe('Existing Safe Sprite')
    } finally {
      globalThis.window = prevWindow
    }
  })
})

describe('Phase 4.2: offline PWA shell configuration and manifest compliance', () => {
  it('configures Workbox for autoUpdate shell caching without caching Drive or PXLB API traffic', () => {
    expect(STUDIO_PWA_OPTIONS.registerType).toBe('autoUpdate')
    expect(STUDIO_PWA_OPTIONS.injectRegister).toBe(false)
    expect(STUDIO_PWA_OPTIONS.manifest).toBe(false)
    expect(STUDIO_PWA_OPTIONS.workbox?.cleanupOutdatedCaches).toBe(true)
    expect(STUDIO_PWA_OPTIONS.workbox?.skipWaiting).toBe(true)
    expect(STUDIO_PWA_OPTIONS.workbox?.clientsClaim).toBe(true)
    expect(STUDIO_PWA_OPTIONS.workbox?.navigateFallback).toBe('/index.html')
    expect(STUDIO_PWA_OPTIONS.workbox?.navigateFallbackDenylist).toEqual([
      /^\/api\//,
      /^\/__/,
      /^\/_aistudio/,
    ])

    const runtimePatterns = (STUDIO_PWA_OPTIONS.workbox?.runtimeCaching ?? []).map((entry) =>
      String(entry.urlPattern),
    )
    expect(runtimePatterns.some((p) => p.includes('googleapis.com') && !p.includes('fonts'))).toBe(
      false,
    )
    expect(runtimePatterns.some((p) => p.includes('pxlb.fun'))).toBe(false)
  })

  it('ships valid site.webmanifest with separate maskable asset and required header revalidation', () => {
    const publicDir = resolve(STUDIO_WEB_ROOT, 'public')
    const manifestPath = resolve(publicDir, 'site.webmanifest')
    const vercelPath = resolve(STUDIO_WEB_ROOT, 'vercel.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      id: string
      short_name: string
      start_url: string
      scope: string
      display: string
      icons: { src: string; sizes: string; purpose?: string }[]
    }

    expect(manifest.id).toBe('/')
    expect(manifest.short_name.length).toBeLessThanOrEqual(12)
    expect(manifest.start_url).toBe('/')
    expect(manifest.scope).toBe('/')
    expect(manifest.display).toBe('standalone')

    const purposes = manifest.icons.map((i) => i.purpose)
    expect(purposes).not.toContain('any maskable')
    expect(manifest.icons.some((i) => i.purpose === 'any' && i.sizes === '192x192')).toBe(true)
    expect(manifest.icons.some((i) => i.purpose === 'any' && i.sizes === '512x512')).toBe(true)
    expect(
      manifest.icons.some(
        (i) => i.purpose === 'maskable' && i.sizes === '512x512' && i.src === '/pwa-maskable-512.png',
      ),
    ).toBe(true)
    expect(existsSync(resolve(publicDir, 'pwa-maskable-512.png'))).toBe(true)
    expect(existsSync(resolve(publicDir, 'apple-touch-icon.png'))).toBe(true)

    const vercelConfig = JSON.parse(readFileSync(vercelPath, 'utf8')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[]
    }
    const swHeader = vercelConfig.headers.find((h) => h.source === '/sw.js')
    expect(swHeader?.headers.some((h) => h.key.toLowerCase() === 'cache-control')).toBe(true)
  })
})

describe('Phase 4.3: community publish sends clean cover composite only', () => {
  it('omits editable document JSON, layers, frames, and cels from FormData', () => {
    const pixels = new Uint8ClampedArray(4 * 4 * 4)
    pixels[0] = 255
    pixels[3] = 255
    const pngBytes = encodeRgbaPngBytes(pixels, 4, 4)
    const png = new Blob([Uint8Array.from(pngBytes)], { type: 'image/png' })
    const form = buildPublishForm({
      title: 'Cover Only Test',
      caption: 'Rendered from realComposite',
      projectId: 'proj-cover-only',
      epoch: 1,
      png,
      allowPngDownload: false,
    })

    const keys = Array.from(form.keys())
    expect(keys).toContain('cover')
    expect(keys).not.toContain('documentJson')
    expect(keys).not.toContain('layers')
    expect(keys).not.toContain('frames')
    expect(keys).not.toContain('cels')
    expect(form.get('cover')).toBeInstanceOf(File)
  })

  it('provides clear offline message for failed community publishes', () => {
    const offlineMessage = translateActive('community.extra.publishFailedOffline')
    expect(offlineMessage.toLowerCase()).toContain('offline')
    expect(offlineMessage.toLowerCase()).toContain('saved')
  })
})
