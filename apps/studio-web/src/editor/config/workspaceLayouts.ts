import {
  DEFAULT_BOTTOM_DOCK_ORDER,
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  DEFAULT_PROPERTIES_DOCK_WIDTH,
  DEFAULT_SIDE_DOCK_WIDTH,
  DEFAULT_TIMELINE_HEIGHT,
  DEFAULT_TIMELINE_WIDTH,
  createDefaultWorkspaceProfile,
  normalizeWorkspaceLayoutProfile,
  type WorkspaceLayoutProfile,
  type WorkspaceProfileId,
} from './bottomDockLayout'

export interface FloatingPanelBounds {
  readonly x: number
  readonly y: number
  readonly width?: number | undefined
}

export interface SavedWorkspaceLayout {
  readonly id: string
  readonly name: string
  readonly builtIn?: boolean | undefined
  readonly createdAt: number
  readonly profile: Partial<WorkspaceLayoutProfile>
}

export const BUILT_IN_WORKSPACE_LAYOUTS: readonly SavedWorkspaceLayout[] = [
  {
    id: 'layout-studio-default',
    name: 'Studio Default',
    builtIn: true,
    createdAt: 0,
    profile: createDefaultWorkspaceProfile('2d'),
  },
  {
    id: 'layout-inspector-docked',
    name: 'Inspector Docked',
    builtIn: true,
    createdAt: 0,
    profile: {
      visiblePanels: {
        gesture: true,
        palette: true,
        timeline: true,
        reference: false,
        properties: true,
      },
      collapsedPanels: {
        gesture: false,
        palette: false,
        timeline: false,
        properties: false,
      },
      propertiesDockSide: 'right',
      propertiesDockWidth: DEFAULT_PROPERTIES_DOCK_WIDTH,
      contextOpen: true,
      layerPanelPosition: 'bottom',
      layerOnlyPanel: false,
      expandedWidthTimeline: false,
      bottomDockOrder: [...DEFAULT_BOTTOM_DOCK_ORDER],
      gestureDockWidth: DEFAULT_GESTURE_WIDTH,
      paletteDockWidth: DEFAULT_PALETTE_WIDTH,
      timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
    },
  },
  {
    id: 'layout-animation-focus',
    name: 'Animation Focus',
    builtIn: true,
    createdAt: 0,
    profile: {
      visiblePanels: {
        gesture: true,
        palette: true,
        timeline: true,
        reference: false,
        properties: false,
      },
      collapsedPanels: {
        gesture: false,
        palette: false,
        timeline: false,
        properties: false,
      },
      expandedWidthTimeline: true,
      timelineDockHeight: 220,
      timelineDockHeightCustomized: true,
      layerPanelPosition: 'bottom',
      bottomDockOrder: ['gesture', 'palette', 'timeline'],
    },
  },
  {
    id: 'layout-pixel-precision',
    name: 'Pixel Precision',
    builtIn: true,
    createdAt: 0,
    profile: {
      visiblePanels: {
        gesture: false,
        palette: true,
        timeline: true,
        reference: true,
        properties: true,
      },
      collapsedPanels: {
        gesture: false,
        palette: false,
        timeline: false,
        properties: false,
      },
      propertiesDockSide: 'left',
      propertiesDockWidth: 256,
      previewOpen: true,
      contextOpen: true,
      sideDockWidth: DEFAULT_SIDE_DOCK_WIDTH,
      timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
    },
  },
  {
    id: 'layout-minimal-canvas',
    name: 'Minimal Canvas',
    builtIn: true,
    createdAt: 0,
    profile: {
      visiblePanels: {
        gesture: false,
        palette: false,
        timeline: false,
        reference: false,
        properties: false,
      },
      previewOpen: false,
      contextOpen: true,
    },
  },
]

export function getAllWorkspaceLayouts(
  savedLayouts: readonly SavedWorkspaceLayout[] | undefined,
): SavedWorkspaceLayout[] {
  return [...BUILT_IN_WORKSPACE_LAYOUTS, ...(savedLayouts ?? [])]
}

export function normalizeSavedWorkspaceLayout(raw: unknown): SavedWorkspaceLayout | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const rec = raw as Record<string, unknown>
  if (typeof rec.id !== 'string' || typeof rec.name !== 'string') return null
  const name = rec.name.trim().slice(0, 64)
  if (!name) return null
  const normalizedProfile = normalizeWorkspaceLayoutProfile(rec.profile, '2d')
  return {
    id: rec.id,
    name,
    builtIn: false,
    createdAt:
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : Date.now(),
    profile: normalizedProfile,
  }
}

export function normalizeSavedWorkspaceLayouts(raw: unknown): SavedWorkspaceLayout[] {
  if (!Array.isArray(raw)) return []
  const result: SavedWorkspaceLayout[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const normalized = normalizeSavedWorkspaceLayout(item)
    if (!normalized || seen.has(normalized.id)) continue
    seen.add(normalized.id)
    result.push(normalized)
  }
  return result
}

export function normalizeFloatingPanelBounds(
  raw: unknown,
): Record<string, FloatingPanelBounds> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const result: Record<string, FloatingPanelBounds> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val !== 'object' || val === null || Array.isArray(val)) continue
    const rec = val as Record<string, unknown>
    if (
      typeof rec.x === 'number' &&
      Number.isFinite(rec.x) &&
      typeof rec.y === 'number' &&
      Number.isFinite(rec.y)
    ) {
      result[key] = {
        x: Math.round(rec.x),
        y: Math.round(rec.y),
        ...(typeof rec.width === 'number' && Number.isFinite(rec.width)
          ? { width: Math.max(120, Math.min(640, Math.round(rec.width))) }
          : {}),
      }
    }
  }
  return result
}

export function saveCustomWorkspaceLayout(
  layouts: readonly SavedWorkspaceLayout[],
  name: string,
  profile: WorkspaceLayoutProfile,
): { readonly nextLayouts: SavedWorkspaceLayout[]; readonly created: SavedWorkspaceLayout } {
  const cleanName = name.trim().slice(0, 64) || `Layout ${layouts.length + 1}`
  const created: SavedWorkspaceLayout = {
    id: `layout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    builtIn: false,
    createdAt: Date.now(),
    profile: normalizeWorkspaceLayoutProfile(profile, '2d'),
  }
  return {
    nextLayouts: [created, ...layouts],
    created,
  }
}

export function duplicateWorkspaceLayout(
  layouts: readonly SavedWorkspaceLayout[],
  layoutId: string,
  copyWord = 'Copy',
): SavedWorkspaceLayout[] {
  const source =
    layouts.find((l) => l.id === layoutId) ??
    BUILT_IN_WORKSPACE_LAYOUTS.find((l) => l.id === layoutId)
  if (!source) return [...layouts]
  const duplicated: SavedWorkspaceLayout = {
    id: `layout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${source.name} (${copyWord})`,
    builtIn: false,
    createdAt: Date.now(),
    profile: { ...source.profile },
  }
  return [duplicated, ...layouts]
}

export function renameWorkspaceLayout(
  layouts: readonly SavedWorkspaceLayout[],
  layoutId: string,
  nextName: string,
): SavedWorkspaceLayout[] {
  const clean = nextName.trim().slice(0, 64)
  if (!clean) return [...layouts]
  return layouts.map((l) => (l.id === layoutId && !l.builtIn ? { ...l, name: clean } : l))
}

export function deleteWorkspaceLayout(
  layouts: readonly SavedWorkspaceLayout[],
  layoutId: string,
): SavedWorkspaceLayout[] {
  return layouts.filter((l) => l.id !== layoutId)
}

export function applySavedWorkspaceLayoutToProfile(
  layout: SavedWorkspaceLayout,
  currentProfile: WorkspaceLayoutProfile,
  profileId: WorkspaceProfileId,
): WorkspaceLayoutProfile {
  return normalizeWorkspaceLayoutProfile(
    {
      ...currentProfile,
      ...layout.profile,
      visiblePanels: {
        ...currentProfile.visiblePanels,
        ...layout.profile.visiblePanels,
      },
      collapsedPanels: {
        ...currentProfile.collapsedPanels,
        ...layout.profile.collapsedPanels,
      },
    },
    profileId,
  )
}

export function exportWorkspaceLayoutsJson(layouts: readonly SavedWorkspaceLayout[]): string {
  const exportable = layouts.filter((l) => !l.builtIn)
  return JSON.stringify(
    {
      format: 'pxlb-workspace-layouts',
      version: 1,
      layouts: exportable,
    },
    null,
    2,
  )
}

export function importWorkspaceLayoutsJson(
  rawJson: string,
  existing: readonly SavedWorkspaceLayout[],
): { readonly nextLayouts: SavedWorkspaceLayout[]; readonly importedCount: number } {
  try {
    const parsed = JSON.parse(rawJson) as unknown
    const rawList = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { layouts?: unknown }).layouts)
        ? (parsed as { layouts: unknown[] }).layouts
        : null
    if (!rawList) return { nextLayouts: [...existing], importedCount: 0 }
    const existingIds = new Set(existing.map((l) => l.id))
    const imported: SavedWorkspaceLayout[] = []
    for (const item of rawList) {
      const normalized = normalizeSavedWorkspaceLayout(item)
      if (!normalized) continue
      const uniqueId = existingIds.has(normalized.id)
        ? `${normalized.id}-${Date.now().toString(36)}-${imported.length}`
        : normalized.id
      existingIds.add(uniqueId)
      imported.push({ ...normalized, id: uniqueId })
    }
    return {
      nextLayouts: [...imported, ...existing],
      importedCount: imported.length,
    }
  } catch {
    return { nextLayouts: [...existing], importedCount: 0 }
  }
}
