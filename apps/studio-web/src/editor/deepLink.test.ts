import { describe, expect, it, vi } from 'vitest'
import { parseNewFileDeepLink } from './deepLink'
import { createEditorDocument } from './model'
import { fetchLospecPalette } from './pixquareTools'
import {
  bumpRecoveryGeneration,
  clearRecoverySnapshot,
  loadRecoverySnapshot,
  writeRecoverySnapshot,
} from './storage'

describe('FIO-ECO-001 new-file deep link', () => {
  it('reads the pixquare scheme and treats every parameter as optional', () => {
    expect(parseNewFileDeepLink('pixquare://app.pixquare.art/new-file')).toEqual({
      kind: 'ready',
      link: { name: 'Untitled', colorMode: 'indexed8', width: 32, height: 32, lospecSlug: null },
    })
    expect(
      parseNewFileDeepLink(
        'pixquare://app.pixquare.art/new-file?name=My%20Hero&colorDepth=0&width=16&height=24&lospecSlug=PICO-8',
      ),
    ).toEqual({
      kind: 'ready',
      link: { name: 'My Hero', colorMode: 'rgba8', width: 16, height: 24, lospecSlug: 'pico-8' },
    })
    expect(
      parseNewFileDeepLink('https://studio.pxlb.fun/new-file/?colorDepth=1&lospecSlug=https://lospec.com/palette-list/endesga-32.json'),
    ).toEqual({
      kind: 'ready',
      link: { name: 'Untitled', colorMode: 'indexed8', width: 32, height: 32, lospecSlug: 'endesga-32' },
    })
  })

  it('ignores other urls and rejects a bad color depth or size', () => {
    expect(parseNewFileDeepLink('https://studio.pxlb.fun/?name=Nope&width=16')).toEqual({ kind: 'absent' })
    expect(parseNewFileDeepLink('pixquare://example.com/new-file?width=16')).toEqual({ kind: 'absent' })
    expect(parseNewFileDeepLink('not a url')).toEqual({ kind: 'absent' })
    expect(parseNewFileDeepLink('http://127.0.0.1:3000/new-file?colorDepth=2')).toEqual({
      kind: 'invalid',
      message: 'colorDepth must be 0 (RGBA) or 1 (indexed)',
    })
    expect(parseNewFileDeepLink('http://127.0.0.1:3000/new-file?width=3&height=16').kind).toBe('invalid')
    expect(parseNewFileDeepLink('http://127.0.0.1:3000/new-file?width=wide').kind).toBe('invalid')
    expect(parseNewFileDeepLink('http://127.0.0.1:3000/new-file?lospecSlug=***')).toEqual({
      kind: 'invalid',
      message: 'lospecSlug must be a palette slug',
    })
  })

  it('propagates AbortError from fetchLospecPalette instead of returning curated fallback', async () => {
    const controller = new AbortController()
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        const sig = init?.signal
        if (sig?.aborted) {
          reject(new DOMException('Aborted', 'AbortError'))
          return
        }
        sig?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
    })
    try {
      const pending = fetchLospecPalette('pico-8', { signal: controller.signal })
      controller.abort()
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    } finally {
      fetchMock.mockRestore()
    }
  })

  it('prevents stale recovery snapshot writes from resurrecting cleared recovery state', async () => {
    const store = new Map<string, string>()
    const originalWindow = globalThis.window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v)
          },
          removeItem: (k: string) => {
            store.delete(k)
          },
        },
      },
    })
    try {
      const { document: doc } = createEditorDocument(8, 8, 'RecoveryTest', ['#ffffff', '#000000'], 'indexed8')
      const staleGen = bumpRecoveryGeneration()
      const writePromise = writeRecoverySnapshot(doc, true, staleGen)
      const clearPromise = clearRecoverySnapshot()
      await Promise.all([writePromise, clearPromise])
      expect(await loadRecoverySnapshot()).toBeNull()
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      })
    }
  })
})
