import { describe, expect, it } from 'vitest'
import { createDefaultWorkspaceProfile } from './bottomDockLayout'
import {
  BUILT_IN_WORKSPACE_LAYOUTS,
  applySavedWorkspaceLayoutToProfile,
  deleteWorkspaceLayout,
  duplicateWorkspaceLayout,
  exportWorkspaceLayoutsJson,
  getAllWorkspaceLayouts,
  importWorkspaceLayoutsJson,
  normalizeFloatingPanelBounds,
  normalizeSavedWorkspaceLayout,
  normalizeSavedWorkspaceLayouts,
  renameWorkspaceLayout,
  saveCustomWorkspaceLayout,
} from './workspaceLayouts'

describe('workspaceLayouts manager', () => {
  it('provides built-in layouts including Inspector Docked and Pixel Precision', () => {
    const all = getAllWorkspaceLayouts([])
    expect(all.length).toBeGreaterThanOrEqual(5)
    expect(BUILT_IN_WORKSPACE_LAYOUTS.every((l) => l.builtIn === true)).toBe(true)

    const inspector = BUILT_IN_WORKSPACE_LAYOUTS.find((l) => l.id === 'layout-inspector-docked')
    expect(inspector?.profile.visiblePanels?.properties).toBe(true)
    expect(inspector?.profile.propertiesDockSide).toBe('right')

    const precision = BUILT_IN_WORKSPACE_LAYOUTS.find((l) => l.id === 'layout-pixel-precision')
    expect(precision?.profile.visiblePanels?.properties).toBe(true)
    expect(precision?.profile.propertiesDockSide).toBe('left')
    expect(precision?.profile.visiblePanels?.reference).toBe(true)
  })

  it('saves, duplicates, renames, deletes, and merges workspace layouts onto profiles cleanly', () => {
    const baseProfile = createDefaultWorkspaceProfile('2d')
    const customProfile = {
      ...baseProfile,
      visiblePanels: { ...baseProfile.visiblePanels, properties: true },
      propertiesDockSide: 'left' as const,
      propertiesDockWidth: 320,
    }

    const { nextLayouts, created } = saveCustomWorkspaceLayout([], 'Sculpt & Shade', customProfile)
    expect(nextLayouts).toHaveLength(1)
    expect(created.name).toBe('Sculpt & Shade')
    expect(created.builtIn).toBe(false)

    // Duplicate a built-in layout into user layouts
    const withCopy = duplicateWorkspaceLayout(nextLayouts, 'layout-inspector-docked', 'Copy')
    expect(withCopy).toHaveLength(2)
    expect(withCopy[0]?.name).toBe('Inspector Docked (Copy)')
    expect(withCopy[0]?.builtIn).toBe(false)

    const copyId = withCopy[0]!.id
    const renamed = renameWorkspaceLayout(withCopy, copyId, '  Left Inspector Setup  ')
    expect(renamed[0]?.name).toBe('Left Inspector Setup')

    // Apply layout back onto a 2D workspace profile
    const applied = applySavedWorkspaceLayoutToProfile(created, baseProfile, '2d')
    expect(applied.visiblePanels.properties).toBe(true)
    expect(applied.propertiesDockSide).toBe('left')
    expect(applied.propertiesDockWidth).toBe(320)

    const afterDelete = deleteWorkspaceLayout(renamed, copyId)
    expect(afterDelete.map((l) => l.id)).toEqual([created.id])
  })

  it('normalizes layouts & floating bounds and round-trips JSON export/import safely', () => {
    expect(normalizeSavedWorkspaceLayout(null)).toBeNull()
    expect(normalizeSavedWorkspaceLayout({ id: 'bad', name: '   ' })).toBeNull()

    const deduped = normalizeSavedWorkspaceLayouts([
      { id: 'dup', name: 'One', profile: {} },
      { id: 'dup', name: 'Two', profile: {} },
    ])
    expect(deduped).toHaveLength(1)
    expect(deduped[0]?.name).toBe('One')

    const bounds = normalizeFloatingPanelBounds({
      properties: { x: 42.6, y: 88.2, width: 900 },
      invalid: { x: 'nan', y: 10 },
      preview: { x: 10, y: 20 },
    })
    expect(bounds).toEqual({
      properties: { x: 43, y: 88, width: 640 },
      preview: { x: 10, y: 20 },
    })

    const baseProfile = createDefaultWorkspaceProfile('2d')
    const { nextLayouts } = saveCustomWorkspaceLayout([], 'My Layout', baseProfile)
    const exported = exportWorkspaceLayoutsJson([...BUILT_IN_WORKSPACE_LAYOUTS, ...nextLayouts])
    const parsed = JSON.parse(exported) as { format: string; layouts: unknown[] }
    expect(parsed.format).toBe('pxlb-workspace-layouts')
    // Built-in layouts are omitted from export
    expect(parsed.layouts).toHaveLength(1)

    const { nextLayouts: importedList, importedCount } = importWorkspaceLayoutsJson(
      exported,
      nextLayouts,
    )
    expect(importedCount).toBe(1)
    expect(importedList).toHaveLength(2)
    expect(importedList[0]?.id).not.toBe(importedList[1]?.id)

    const invalid = importWorkspaceLayoutsJson('not-json', nextLayouts)
    expect(invalid.importedCount).toBe(0)
    expect(invalid.nextLayouts).toEqual(nextLayouts)
  })
})
