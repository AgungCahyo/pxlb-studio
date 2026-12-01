import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  loadActiveDraftSession,
  loadOnboardingState,
  saveActiveDraftSession,
  saveOnboardingState,
} from './onboarding'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
  }
}

describe('studio onboarding & active draft session helpers', () => {
  const originalWindow = globalThis.window

  beforeEach(() => {
    ;(globalThis as unknown as { window: { localStorage: Storage; sessionStorage: Storage } }).window = {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
    }
  })

  afterEach(() => {
    ;(globalThis as unknown as { window: typeof originalWindow }).window = originalWindow
  })

  it('persists and loads onboarding completion without defaulting to cloud sync auth', () => {
    expect(loadOnboardingState()).toBeNull()
    saveOnboardingState({
      completed: true,
      completedAt: '2026-12-01T00:00:00.000Z',
      storageChoice: 'google-drive',
      authMode: 'community',
    })
    expect(loadOnboardingState()).toEqual({
      completed: true,
      completedAt: '2026-12-01T00:00:00.000Z',
      storageChoice: 'google-drive',
      authMode: 'community',
    })
  })

  it('persists, reads, and clears active editor session drafts', () => {
    expect(loadActiveDraftSession()).toBeNull()
    saveActiveDraftSession({
      projectId: 'proj-1',
      documentJson: '{"id":"proj-1"}',
      updatedAt: '2026-12-01T00:00:00.000Z',
      dirty: true,
    })
    expect(loadActiveDraftSession()).toEqual({
      projectId: 'proj-1',
      documentJson: '{"id":"proj-1"}',
      updatedAt: '2026-12-01T00:00:00.000Z',
      dirty: true,
    })
    saveActiveDraftSession(null)
    expect(loadActiveDraftSession()).toBeNull()
  })
})
