import type { WorkspaceProfileId, WorkspaceViewMode } from './bottomDockLayout'
import type { CommunityPublishOutputMode } from '../community/publishForm'

export type ThreeDFeatureFlagValue = boolean | string | number | null | undefined

export interface FeatureFlagEnv {
  readonly NEXT_PUBLIC_PXLB_3D_ENABLED?: ThreeDFeatureFlagValue
  readonly PROD?: boolean
  readonly DEV?: boolean
  readonly MODE?: string
  readonly NODE_ENV?: string
}

export const PXLB_3D_FEATURE_FLAG_NAME = 'NEXT_PUBLIC_PXLB_3D_ENABLED' as const

function parseFlagBoolean(raw: ThreeDFeatureFlagValue): boolean | null {
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') {
    if (raw === 1) return true
    if (raw === 0) return false
    return null
  }
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toLowerCase()
  if (normalized === '') return null
  if (
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'yes' ||
    normalized === 'on' ||
    normalized === 'enabled'
  ) {
    return true
  }
  if (
    normalized === 'false' ||
    normalized === '0' ||
    normalized === 'no' ||
    normalized === 'off' ||
    normalized === 'disabled'
  ) {
    return false
  }
  return null
}

function readRuntimeFeatureFlagEnv(): FeatureFlagEnv {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? ((import.meta as { env?: Record<string, unknown> }).env ?? undefined)
      : undefined
  const nodeEnv =
    typeof process !== 'undefined' && process.env ? process.env : undefined

  const rawFlag =
    nodeEnv?.NEXT_PUBLIC_PXLB_3D_ENABLED !== undefined &&
    nodeEnv.NEXT_PUBLIC_PXLB_3D_ENABLED !== ''
      ? nodeEnv.NEXT_PUBLIC_PXLB_3D_ENABLED
      : metaEnv?.NEXT_PUBLIC_PXLB_3D_ENABLED

  const mode =
    typeof metaEnv?.MODE === 'string'
      ? metaEnv.MODE
      : typeof nodeEnv?.NODE_ENV === 'string'
        ? nodeEnv.NODE_ENV
        : undefined

  const prod =
    typeof metaEnv?.PROD === 'boolean'
      ? metaEnv.PROD
      : mode === 'production' || nodeEnv?.NODE_ENV === 'production'

  const dev =
    typeof metaEnv?.DEV === 'boolean'
      ? metaEnv.DEV
      : !prod

  return {
    NEXT_PUBLIC_PXLB_3D_ENABLED: rawFlag as ThreeDFeatureFlagValue,
    PROD: prod,
    DEV: dev,
    ...(mode !== undefined ? { MODE: mode } : {}),
    ...(nodeEnv?.NODE_ENV !== undefined ? { NODE_ENV: nodeEnv.NODE_ENV } : {}),
  }
}

export function isProductionEnvironment(env: FeatureFlagEnv): boolean {
  if (env.PROD === true) return true
  if (env.PROD === false) return false
  if (env.MODE === 'production') return true
  if (env.NODE_ENV === 'production') return true
  if (env.DEV === true) return false
  return false
}

/**
 * Resolves `NEXT_PUBLIC_PXLB_3D_ENABLED` consistently across Vite bundles, dev server, and tests.
 * - Explicit `'true'` / `'false'` (or `'1'` / `'0'`) always takes precedence.
 * - Unset in production defaults to `false` (disabled).
 * - Unset in development / test defaults to `true` (enabled).
 */
export function resolveThreeDEnabled(envOverride?: FeatureFlagEnv): boolean {
  const env = envOverride ?? readRuntimeFeatureFlagEnv()
  const parsed = parseFlagBoolean(env.NEXT_PUBLIC_PXLB_3D_ENABLED)
  if (parsed !== null) {
    return parsed
  }
  return !isProductionEnvironment(env)
}

export function isThreeDEnabled(envOverride?: FeatureFlagEnv): boolean {
  return resolveThreeDEnabled(envOverride)
}

export function resolveAllowedWorkspaceView(
  requestedView: WorkspaceViewMode | string | null | undefined,
  threeDEnabled: boolean = isThreeDEnabled(),
): WorkspaceViewMode {
  if (requestedView === 'tileset' || requestedView === 'tilemap') {
    return requestedView
  }
  if (!threeDEnabled) {
    return '2d'
  }
  if (requestedView === '3d' || requestedView === 'split') {
    return '3d'
  }
  return '2d'
}

export function resolveAllowedWorkspaceProfileId(
  viewOrProfile: WorkspaceViewMode | WorkspaceProfileId | string | null | undefined,
  threeDEnabled: boolean = isThreeDEnabled(),
): WorkspaceProfileId {
  if (!threeDEnabled) {
    return '2d'
  }
  return viewOrProfile === '3d' ? '3d' : '2d'
}

export function resolveAllowedCommunityOutputMode(
  requestedMode: CommunityPublishOutputMode | string | null | undefined,
  threeDEnabled: boolean = isThreeDEnabled(),
): CommunityPublishOutputMode {
  if (!threeDEnabled) {
    return '2d'
  }
  if (requestedMode === '3d' || requestedMode === 'both' || requestedMode === '2d') {
    return requestedMode
  }
  return '2d'
}

export function resolveInitialWorkspaceViewFromEnvironment({
  persistedPrefs,
  search = '',
  hash = '',
  threeDEnabled = isThreeDEnabled(),
}: {
  readonly persistedPrefs?: unknown
  readonly search?: string
  readonly hash?: string
  readonly threeDEnabled?: boolean
}): WorkspaceViewMode {
  if (typeof search === 'string' && search.length > 0) {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    const viewParam = params.get('view')
    if (
      viewParam === '2d' ||
      viewParam === 'tileset' ||
      viewParam === 'tilemap' ||
      viewParam === '3d' ||
      viewParam === 'split'
    ) {
      return resolveAllowedWorkspaceView(viewParam, threeDEnabled)
    }
  }
  if (typeof hash === 'string' && hash.length > 0) {
    const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash
    const hashParams = new URLSearchParams(cleanHash)
    const hashView = hashParams.get('view')
    if (
      hashView === '2d' ||
      hashView === 'tileset' ||
      hashView === 'tilemap' ||
      hashView === '3d' ||
      hashView === 'split'
    ) {
      return resolveAllowedWorkspaceView(hashView, threeDEnabled)
    }
  }
  if (
    typeof persistedPrefs === 'object' &&
    persistedPrefs !== null &&
    !Array.isArray(persistedPrefs)
  ) {
    const candidate = (persistedPrefs as Record<string, unknown>).activeView
    if (
      candidate === '2d' ||
      candidate === 'tileset' ||
      candidate === 'tilemap' ||
      candidate === '3d' ||
      candidate === 'split'
    ) {
      return resolveAllowedWorkspaceView(candidate, threeDEnabled)
    }
  }
  return '2d'
}
