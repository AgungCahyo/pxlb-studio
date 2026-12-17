import { createDocument } from '@pxlb/document'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadWorkspacePrefs, saveWorkspacePrefs, serializeDocument } from '../persistence'
import {
  WORKSPACE_PROFILES_VERSION,
  createDefaultWorkspaceProfile,
  getVisibleBottomDockPanels,
  normalizeWorkspaceLayoutProfile,
  resolveBottomDockGridColumns,
  resolveMobileDockOrders,
  resolveWidthResizeHandleSide,
  resolveWorkspaceProfileId,
} from './bottomDockLayout'
import {
  DEFAULT_PREFS,
  extractApplicationPreferences,
  extractWorkspacePreferences,
  normalizeWorkspacePrefs,
  patchWorkspaceProfileInPrefs,
  projectProfilePrefsSlice,
  resetWorkspaceProfileInPrefs,
  resolveWorkspaceProfile,
  updateWorkspaceProfileInPrefs,
} from './workspaceDefaults'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key) {
      return store.get(key) ?? null
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key) {
      store.delete(key)
    },
    setItem(key, value) {
      store.set(key, String(value))
    },
  }
}

describe('workspaceProfiles & adaptive panel management', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps visibility and collapsed state independent across profile defaults and normalization', () => {
    const profile2d = createDefaultWorkspaceProfile('2d')
    expect(profile2d.visiblePanels).toEqual({
      gesture: true,
      palette: true,
      timeline: true,
      reference: false,
      properties: false,
    })
    expect(profile2d.collapsedPanels).toEqual({
      gesture: false,
      palette: false,
      timeline: false,
      properties: false,
    })
    expect(profile2d.propertiesDockSide).toBe('right')
    expect(profile2d.propertiesDockWidth).toBe(268)
    expect(profile2d.previewOpen).toBeNull()
    expect(profile2d.contextOpen).toBe(true)

    const profile3d = createDefaultWorkspaceProfile('3d')
    expect(profile3d.visiblePanels).toEqual({
      gesture: false,
      palette: false,
      timeline: false,
      reference: false,
      properties: false,
    })
    expect(profile3d.collapsedPanels).toEqual({
      gesture: false,
      palette: false,
      timeline: false,
      properties: false,
    })
    expect(profile3d.previewOpen).toBe(false)
    expect(profile3d.contextOpen).toBe(true)

    // Hiding a panel preserves its collapsed state independently and vice versa
    const hiddenButExpanded = normalizeWorkspaceLayoutProfile(
      {
        visiblePanels: { gesture: false, palette: true, timeline: false, reference: true, properties: true },
        collapsedPanels: { gesture: false, palette: true, timeline: false, properties: true },
        propertiesDockSide: 'floating',
        propertiesDockWidth: 340,
      },
      '2d',
    )
    expect(hiddenButExpanded.visiblePanels).toEqual({
      gesture: false,
      palette: true,
      timeline: false,
      reference: true,
      properties: true,
    })
    expect(hiddenButExpanded.collapsedPanels).toEqual({
      gesture: false,
      palette: true,
      timeline: false,
      properties: true,
    })
    expect(hiddenButExpanded.propertiesDockSide).toBe('floating')
    expect(hiddenButExpanded.propertiesDockWidth).toBe(340)
  })

  it('resolves visible dock panels, grid columns, resize handle sides, and mobile ordering when panels are hidden', () => {
    expect(
      getVisibleBottomDockPanels(
        ['gesture', 'palette', 'timeline'],
        { gesture: true, palette: false, timeline: true },
        'bottom',
      ),
    ).toEqual(['gesture', 'timeline'])

    expect(
      getVisibleBottomDockPanels(
        ['gesture', 'palette', 'timeline'],
        { gesture: true, palette: true, timeline: true },
        'left',
      ),
    ).toEqual(['gesture', 'palette'])

    expect(
      getVisibleBottomDockPanels(
        ['gesture', 'palette', 'timeline'],
        { gesture: false, palette: false, timeline: false },
        'bottom',
      ),
    ).toEqual([])

    expect(
      resolveBottomDockGridColumns({
        order: ['gesture', 'palette', 'timeline'],
        layerDockPosition: 'bottom',
        expandedWidthTimeline: false,
        alignment: 'between-rails',
        visiblePanels: { gesture: true, palette: false, timeline: true },
      }),
    ).toBe('minmax(0, var(--gesture-width, 148px)) minmax(0, 1fr)')

    expect(
      resolveBottomDockGridColumns({
        order: ['gesture', 'palette', 'timeline'],
        layerDockPosition: 'bottom',
        expandedWidthTimeline: false,
        alignment: 'between-rails',
        visiblePanels: { gesture: false, palette: true, timeline: false },
      }),
    ).toBe('minmax(0, var(--palette-width, 248px))')

    // Centered single timeline expands smoothly to --timeline-width; between-rails fills 1fr
    expect(
      resolveBottomDockGridColumns({
        order: ['gesture', 'palette', 'timeline'],
        layerDockPosition: 'bottom',
        expandedWidthTimeline: false,
        alignment: 'centered',
        visiblePanels: { gesture: false, palette: false, timeline: true },
      }),
    ).toBe('minmax(0, var(--timeline-width, 460px))')

    // All hidden => no columns
    expect(
      resolveBottomDockGridColumns({
        order: ['gesture', 'palette', 'timeline'],
        layerDockPosition: 'bottom',
        expandedWidthTimeline: false,
        alignment: 'between-rails',
        visiblePanels: { gesture: false, palette: false, timeline: false },
      }),
    ).toBe('')

    // Width resize handle adapts to only the visible neighbors
    expect(
      resolveWidthResizeHandleSide(
        ['gesture', 'palette', 'timeline'],
        'gesture',
        'bottom',
        false,
        false,
        'between-rails',
        { gesture: true, palette: false, timeline: true },
      ),
    ).toBe('right')

    expect(
      resolveMobileDockOrders(
        ['gesture', 'palette', 'timeline'],
        false,
        'bottom-row',
        { gesture: false, palette: true, timeline: true },
      ),
    ).toEqual({
      gesture: 1,
      palette: 1,
      timeline: 3,
    })

    expect(
      resolveMobileDockOrders(
        ['gesture', 'timeline', 'palette'],
        false,
        'bottom-row',
        { gesture: false, palette: true, timeline: true },
      ),
    ).toEqual({
      gesture: 2,
      palette: 2,
      timeline: 0,
    })
  })

  it('maps view modes to 2D/3D profiles and isolates updates and resets per profile', () => {
    expect(resolveWorkspaceProfileId('2d')).toBe('2d')
    expect(resolveWorkspaceProfileId('3d')).toBe('3d')

    // Customizing 3D leaves 2D untouched
    let prefs = updateWorkspaceProfileInPrefs(DEFAULT_PREFS, '3d', (p) => ({
      ...p,
      bottomDockOrder: ['timeline', 'palette', 'gesture'],
      visiblePanels: { ...p.visiblePanels, palette: true, reference: true },
      previewOpen: true,
      contextOpen: true,
    }))

    expect(resolveWorkspaceProfile(prefs, '3d').visiblePanels.palette).toBe(true)
    expect(resolveWorkspaceProfile(prefs, '3d').visiblePanels.reference).toBe(true)
    expect(resolveWorkspaceProfile(prefs, '3d').previewOpen).toBe(true)
    expect(resolveWorkspaceProfile(prefs, '2d')).toEqual(DEFAULT_PREFS.workspaceProfiles?.['2d'])

    // Customizing 2D via patchWorkspaceProfileInPrefs updates 2D & flat mirrors without touching 3D
    prefs = patchWorkspaceProfileInPrefs(prefs, '2d', {
      bottomDockOrder: ['palette', 'gesture', 'timeline'],
      gestureDockWidth: 210,
      theme: 'pixquare-classic',
    })
    expect(prefs.theme).toBe('pixquare-classic')
    expect(resolveWorkspaceProfile(prefs, '2d').bottomDockOrder).toEqual([
      'palette',
      'gesture',
      'timeline',
    ])
    expect(resolveWorkspaceProfile(prefs, '2d').gestureDockWidth).toBe(210)
    expect(resolveWorkspaceProfile(prefs, '3d').bottomDockOrder).toEqual([
      'timeline',
      'palette',
      'gesture',
    ])

    // Projecting active profile into flat slice gives SettingsModal accurate active profile values
    const slice3d = projectProfilePrefsSlice(prefs, '3d')
    expect(slice3d.bottomDockOrder).toEqual(['timeline', 'palette', 'gesture'])
    expect(slice3d.gestureDockWidth).toBe(createDefaultWorkspaceProfile('3d').gestureDockWidth)

    // Resetting 3D only resets 3D, keeping 2D intact
    const afterReset3d = resetWorkspaceProfileInPrefs(prefs, '3d')
    expect(resolveWorkspaceProfile(afterReset3d, '3d')).toEqual(
      createDefaultWorkspaceProfile('3d'),
    )
    expect(resolveWorkspaceProfile(afterReset3d, '2d').gestureDockWidth).toBe(210)
    expect(resolveWorkspaceProfile(afterReset3d, '2d').bottomDockOrder).toEqual([
      'palette',
      'gesture',
      'timeline',
    ])
  })

  it('migrates legacy flat workspace preferences into 2D profile while defaulting 3D cleanly', () => {
    const legacy = {
      ...DEFAULT_PREFS,
      layerPanelPosition: 'right' as const,
      bottomDockOrder: ['timeline', 'gesture', 'palette'] as const,
      gestureDockWidth: 196,
      paletteDockWidth: 300,
    } as Record<string, unknown>
    delete legacy.workspaceProfiles
    delete legacy.workspaceProfilesVersion

    const normalized = normalizeWorkspacePrefs(legacy as unknown as typeof DEFAULT_PREFS)
    expect(normalized.workspaceProfilesVersion).toBe(WORKSPACE_PROFILES_VERSION)
    expect(normalized.workspaceProfiles?.['2d']?.layerPanelPosition).toBe('right')
    expect(normalized.workspaceProfiles?.['2d']?.bottomDockOrder).toEqual([
      'timeline',
      'gesture',
      'palette',
    ])
    expect(normalized.workspaceProfiles?.['2d']?.gestureDockWidth).toBe(196)
    expect(normalized.workspaceProfiles?.['2d']?.paletteDockWidth).toBe(300)

    expect(normalized.workspaceProfiles?.['3d']).toEqual(createDefaultWorkspaceProfile('3d'))
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
  })

  it('recovers gracefully from malformed persisted preferences in localStorage', () => {
    const localStorage = createMemoryStorage()
    vi.stubGlobal('window', { localStorage })

    localStorage.setItem('pxlb.studio.prefs.v1', '[]')
    expect(loadWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)

    localStorage.setItem('pxlb.studio.prefs.v1', '{not valid json')
    expect(loadWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)

    const customized = updateWorkspaceProfileInPrefs(DEFAULT_PREFS, '3d', (p) => ({
      ...p,
      visiblePanels: { ...p.visiblePanels, timeline: true },
    }))
    expect(saveWorkspacePrefs(customized).ok).toBe(true)

    const reloaded = normalizeWorkspacePrefs(loadWorkspacePrefs(DEFAULT_PREFS))
    expect(reloaded.workspaceProfiles?.['3d']?.visiblePanels.timeline).toBe(true)
    expect(reloaded.workspaceProfiles?.['2d']).toEqual(DEFAULT_PREFS.workspaceProfiles?.['2d'])
  })

  it('keeps ProjectDocument (.pxlb) serialization free of workspace profile or panel layout state', () => {
    const doc = createDocument({
      id: 'isolation-check',
      title: 'Isolation Check',
      width: 16,
      height: 16,
    })

    const json = serializeDocument(doc)
    const parsed = JSON.parse(json) as Record<string, unknown>

    expect(parsed).not.toHaveProperty('workspaceProfiles')
    expect(parsed).not.toHaveProperty('workspaceProfilesVersion')
    expect(parsed).not.toHaveProperty('visiblePanels')
    expect(parsed).not.toHaveProperty('collapsedPanels')
    expect(parsed).not.toHaveProperty('bottomDockOrder')
    expect(parsed).not.toHaveProperty('layerPanelPosition')
    expect(parsed).not.toHaveProperty('previewOpen')
    expect(parsed).not.toHaveProperty('contextOpen')
  })

  it('partitions ApplicationPreferences and WorkspaceEnvironmentPreferences with zero key overlap', () => {
    const appSlice = extractApplicationPreferences(DEFAULT_PREFS)
    const workspaceSlice = extractWorkspacePreferences(DEFAULT_PREFS)

    const appKeys = new Set(Object.keys(appSlice))
    const workspaceKeys = new Set(Object.keys(workspaceSlice))

    for (const key of appKeys) {
      expect(workspaceKeys.has(key)).toBe(false)
    }
    expect(appSlice.theme).toBe(DEFAULT_PREFS.theme)
    expect(workspaceSlice.layerPanelPosition).toBe(DEFAULT_PREFS.layerPanelPosition)
    expect(workspaceSlice.onionSkin).toEqual(DEFAULT_PREFS.onionSkin)
  })
})
