import type { StorageLocationMode } from './storage/storageContracts'

export const ONBOARDING_STORAGE_KEY = 'pxlb.studio.onboarding.v1'
export const ACTIVE_DRAFT_SESSION_KEY = 'pxlb.studio.activeDraft.v1'

export interface StudioOnboardingState {
  readonly completed: boolean
  readonly completedAt: string
  readonly storageChoice: StorageLocationMode
  readonly authMode: 'community' | 'guest'
}

export interface ActiveDraftSessionRecord {
  readonly projectId: string
  readonly documentJson: string
  readonly updatedAt: string
  readonly dirty: boolean
}

export function loadOnboardingState(): StudioOnboardingState | null {
  try {
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StudioOnboardingState>
    if (parsed.completed !== true) return null
    return {
      completed: true,
      completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : new Date().toISOString(),
      storageChoice: parsed.storageChoice === 'google-drive' ? 'google-drive' : 'device',
      authMode: parsed.authMode === 'community' ? 'community' : 'guest',
    }
  } catch {
    return null
  }
}

export function saveOnboardingState(state: StudioOnboardingState): void {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage write restriction errors cleanly
  }
}

export function loadActiveDraftSession(): ActiveDraftSessionRecord | null {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_DRAFT_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ActiveDraftSessionRecord>
    if (typeof parsed.projectId !== 'string' || typeof parsed.documentJson !== 'string') {
      return null
    }
    return {
      projectId: parsed.projectId,
      documentJson: parsed.documentJson,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      dirty: parsed.dirty === true,
    }
  } catch {
    return null
  }
}

export function saveActiveDraftSession(record: ActiveDraftSessionRecord | null): void {
  try {
    if (record === null) {
      window.sessionStorage.removeItem(ACTIVE_DRAFT_SESSION_KEY)
      return
    }
    window.sessionStorage.setItem(ACTIVE_DRAFT_SESSION_KEY, JSON.stringify(record))
  } catch {
    // Ignore quota/security storage failures
  }
}
