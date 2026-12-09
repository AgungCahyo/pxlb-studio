import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isThreeDEnabled,
  PXLB_3D_FEATURE_FLAG_NAME,
  resolveAllowedCommunityOutputMode,
  resolveAllowedWorkspaceProfileId,
  resolveAllowedWorkspaceView,
  resolveInitialWorkspaceViewFromEnvironment,
  resolveThreeDEnabled,
} from './featureFlags'
import {
  DEFAULT_PREFS,
  normalizeWorkspacePrefs,
  resolveWorkspaceProfile,
  updateWorkspaceProfileInPrefs,
} from './workspaceDefaults'
import { commitHistory, createHistory, redoHistory, undoHistory } from '../history'
import { addLayerAboveActive, createEditorDocument, mergeLayerDown } from '../model'
import { deserializeDocument, serializeDocument } from '../persistence'
import { resolveStudioRoute, sanitizeDisabledThreeDLocation } from '../routing'
import { normalizeProject3DSettings } from '../three/settings'

describe('NEXT_PUBLIC_PXLB_3D_ENABLED feature flag', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('defaults to disabled in production and enabled in development', () => {
    expect(PXLB_3D_FEATURE_FLAG_NAME).toBe('NEXT_PUBLIC_PXLB_3D_ENABLED')
    expect(resolveThreeDEnabled({ PROD: true, DEV: false, MODE: 'production' })).toBe(false)
    expect(resolveThreeDEnabled({ NODE_ENV: 'production' })).toBe(false)
    expect(resolveThreeDEnabled({ DEV: true, PROD: false, MODE: 'development' })).toBe(true)
    expect(resolveThreeDEnabled({ NODE_ENV: 'test' })).toBe(true)
  })

  it('respects explicit flag overrides in both production and development', () => {
    expect(
      resolveThreeDEnabled({
        NEXT_PUBLIC_PXLB_3D_ENABLED: 'false',
        DEV: true,
        PROD: false,
      }),
    ).toBe(false)
    expect(
      resolveThreeDEnabled({
        NEXT_PUBLIC_PXLB_3D_ENABLED: '0',
        DEV: true,
        PROD: false,
      }),
    ).toBe(false)
    expect(
      resolveThreeDEnabled({
        NEXT_PUBLIC_PXLB_3D_ENABLED: 'true',
        PROD: true,
        DEV: false,
        MODE: 'production',
      }),
    ).toBe(true)
    expect(
      resolveThreeDEnabled({
        NEXT_PUBLIC_PXLB_3D_ENABLED: '1',
        PROD: true,
        DEV: false,
        MODE: 'production',
      }),
    ).toBe(true)
    expect(
      resolveThreeDEnabled({
        NEXT_PUBLIC_PXLB_3D_ENABLED: '   ',
        PROD: true,
        DEV: false,
        MODE: 'production',
      }),
    ).toBe(false)
  })

  it('reads explicit NEXT_PUBLIC_PXLB_3D_ENABLED from runtime environment in tests', () => {
    vi.stubEnv('NEXT_PUBLIC_PXLB_3D_ENABLED', 'false')
    expect(isThreeDEnabled()).toBe(false)

    vi.stubEnv('NEXT_PUBLIC_PXLB_3D_ENABLED', 'true')
    expect(isThreeDEnabled()).toBe(true)
  })

  it('forces 2d workspace views, profiles, and community output modes when disabled while keeping tileset/tilemap enabled', () => {
    expect(resolveAllowedWorkspaceView('3d', false)).toBe('2d')
    expect(resolveAllowedWorkspaceView('split', false)).toBe('2d')
    expect(resolveAllowedWorkspaceView('2d', false)).toBe('2d')
    expect(resolveAllowedWorkspaceView('tileset', false)).toBe('tilemap')
    expect(resolveAllowedWorkspaceView('tilemap', false)).toBe('tilemap')

    expect(resolveAllowedWorkspaceView('3d', true)).toBe('3d')
    expect(resolveAllowedWorkspaceView('split', true)).toBe('3d')
    expect(resolveAllowedWorkspaceView('tileset', true)).toBe('tilemap')
    expect(resolveAllowedWorkspaceView('tilemap', true)).toBe('tilemap')

    expect(resolveAllowedWorkspaceProfileId('3d', false)).toBe('2d')
    expect(resolveAllowedWorkspaceProfileId('split', false)).toBe('2d')
    expect(resolveAllowedWorkspaceProfileId('tileset', true)).toBe('2d')
    expect(resolveAllowedWorkspaceProfileId('tilemap', true)).toBe('2d')
    expect(resolveAllowedWorkspaceProfileId('3d', true)).toBe('3d')

    expect(resolveAllowedCommunityOutputMode('3d', false)).toBe('2d')
    expect(resolveAllowedCommunityOutputMode('both', false)).toBe('2d')
    expect(resolveAllowedCommunityOutputMode('both', true)).toBe('both')
  })

  it('blocks direct 3D URL params, subroutes, and stale persisted workspace state when disabled', () => {
    expect(resolveStudioRoute('/editor/3d')).toBe('editor')
    expect(resolveStudioRoute('/editor/split')).toBe('editor')

    expect(sanitizeDisabledThreeDLocation('/editor/3d', '?project=abc&view=3d', '#view=split')).toBe(
      '/editor?project=abc',
    )
    expect(sanitizeDisabledThreeDLocation('/editor', '?view=split&foo=1', '#3d')).toBe(
      '/editor?foo=1',
    )
    expect(sanitizeDisabledThreeDLocation('/editor', '?project=abc', '#panel=1')).toBeNull()

    expect(
      resolveInitialWorkspaceViewFromEnvironment({
        persistedPrefs: { activeView: '3d' },
        search: '?view=3d',
        hash: '#view=split',
        threeDEnabled: false,
      }),
    ).toBe('2d')

    expect(
      resolveInitialWorkspaceViewFromEnvironment({
        persistedPrefs: { activeView: 'split' },
        search: '?view=3d',
        threeDEnabled: true,
      }),
    ).toBe('3d')
  })

  it('preserves existing workspaceProfiles["3d"] non-destructively while resolving 2D when disabled', () => {
    vi.stubEnv('NEXT_PUBLIC_PXLB_3D_ENABLED', 'false')
    expect(isThreeDEnabled()).toBe(false)

    const customized = updateWorkspaceProfileInPrefs(DEFAULT_PREFS, '3d', (profile) => ({
      ...profile,
      visiblePanels: { ...profile.visiblePanels, timeline: true },
      contextOpen: true,
    }))
    const normalized = normalizeWorkspacePrefs({
      ...customized,
      activeView: '3d',
    } as typeof DEFAULT_PREFS)

    expect(
      resolveInitialWorkspaceViewFromEnvironment({
        persistedPrefs: normalized,
        threeDEnabled: isThreeDEnabled(),
      }),
    ).toBe('2d')
    expect(resolveAllowedWorkspaceProfileId('3d', isThreeDEnabled())).toBe('2d')
    expect(resolveWorkspaceProfile(normalized, '3d').visiblePanels.timeline).toBe(true)
    expect(resolveWorkspaceProfile(normalized, '3d').contextOpen).toBe(true)
  })

  it('preserves .pxlb threeD metadata across save/load, 2D edits, layer merges, and undo/redo when disabled', () => {
    vi.stubEnv('NEXT_PUBLIC_PXLB_3D_ENABLED', 'false')
    expect(isThreeDEnabled()).toBe(false)

    const baseSnap = createEditorDocument(16, 16, 'Hero Knight')
    const baseLayerId = baseSnap.activeLayerId
    const added = addLayerAboveActive(baseSnap.document, baseLayerId, 'raster')
    const topLayerId = added.newLayerId
    const docWithTop = added.document

    const with3D = {
      ...docWithTop,
      threeD: normalizeProject3DSettings({
        workflow: 'character',
        generator: 'inflate',
        extrusionDepth: 2.8,
        bevel: true,
        layerRoles: {
          [baseLayerId]: { role: 'part', extrusionDepth: 3.1 },
          [topLayerId]: { role: 'surface-detail', targetLayerId: baseLayerId },
        },
        character: {
          enabled: true,
          preset: 'biped',
          parts: [
            {
              id: 'head',
              name: 'Head',
              role: 'head',
              form: 'rounded-box',
              bounds: { x: 4, y: 1, width: 8, height: 6 },
              depth: 3,
              zOffset: 0,
              mirror: true,
              enabled: true,
            },
          ],
        },
      }),
    }

    const roundTripped = deserializeDocument(serializeDocument(with3D))
    expect(roundTripped).not.toBeNull()
    expect(roundTripped!.threeD?.workflow).toBe('character')
    expect(roundTripped!.threeD?.extrusionDepth).toBe(2.8)
    expect(roundTripped!.threeD?.layerRoles?.[baseLayerId]?.role).toBe('part')
    expect(roundTripped!.threeD?.character?.parts).toHaveLength(1)

    let history = createHistory({ document: roundTripped!, activeLayerId: topLayerId })
    const renamedDoc = {
      ...roundTripped!,
      meta: { ...roundTripped!.meta, title: 'Hero Knight v2' },
    }
    history = commitHistory(history, { document: renamedDoc, activeLayerId: topLayerId }, 'Edit 2D metadata')
    const merged = mergeLayerDown(history.present.document, topLayerId)
    expect(merged).not.toBeNull()
    history = commitHistory(
      history,
      { document: merged!.document, activeLayerId: merged!.nextActiveLayerId },
      'Merge layers',
    )

    expect(history.present.document.threeD?.workflow).toBe('character')
    expect(history.present.document.threeD?.layerRoles?.[baseLayerId]?.role).toBe('part')

    const undone = undoHistory(history)
    expect(undone.present.document.threeD?.layerRoles?.[topLayerId]?.role).toBe('surface-detail')
    const redone = redoHistory(undone)
    expect(redone.present.document.threeD?.character?.parts).toHaveLength(1)
  })
})
