import type { ProjectDocument } from '@pxlb/document'
import type { EditorSelection, EditorSnapshot } from './model'
import { noteClassicCanvasEdit } from './volumetric/faceCanvasBridge'

export type HistoryEditContext = '2d' | 'tilemap' | '3d'

export interface HistoryStep {
  readonly context: HistoryEditContext
  readonly label: string
  readonly before: EditorSnapshot
  readonly after: EditorSnapshot
  readonly beforeSelection?: EditorSelection | null
  readonly afterSelection?: EditorSelection | null
}

export interface EditorHistory {
  readonly past: readonly HistoryStep[]
  readonly present: EditorSnapshot
  readonly future: readonly HistoryStep[]
  readonly lastLabel: string
}

export const MAX_HISTORY_STEPS = 32

export function resolveHistoryContext(
  activeView: string,
  threeDEnabled: boolean,
): HistoryEditContext {
  if (activeView === 'tilemap' || activeView === 'tileset') return 'tilemap'
  if (activeView === '3d' && threeDEnabled) return '3d'
  return '2d'
}

export function createHistory(snapshot: EditorSnapshot): EditorHistory {
  return { past: [], present: snapshot, future: [], lastLabel: 'Document opened' }
}

function prunePastForContext(
  past: readonly HistoryStep[],
  context: HistoryEditContext,
  limit: number,
): readonly HistoryStep[] {
  let count = 0
  for (const step of past) {
    if (step.context === context) count += 1
  }
  if (count <= limit) return past
  let toDrop = count - limit
  return past.filter((step) => {
    if (step.context === context && toDrop > 0) {
      toDrop -= 1
      return false
    }
    return true
  })
}

function otherDomainsEqual(
  present: EditorSnapshot,
  source: EditorSnapshot,
  step: HistoryStep,
): boolean {
  const p = present.document
  const s = source.document
  if (step.context === 'tilemap') {
    return (
      present.activeLayerId === source.activeLayerId &&
      p.id === s.id &&
      p.projectVersion === s.projectVersion &&
      p.pixelVersion === s.pixelVersion &&
      p.engineVersion === s.engineVersion &&
      p.legacySourceVersion === s.legacySourceVersion &&
      p.canvas === s.canvas &&
      p.colorMode === s.colorMode &&
      p.palette === s.palette &&
      p.rootLayerIds === s.rootLayerIds &&
      p.layers === s.layers &&
      p.frames === s.frames &&
      p.activeFrameId === s.activeFrameId &&
      p.cels === s.cels &&
      p.selection === s.selection &&
      p.guides === s.guides &&
      p.symmetry === s.symmetry &&
      p.textObjects === s.textObjects &&
      p.stats === s.stats &&
      p.effects === s.effects &&
      p.slices === s.slices &&
      p.threeD === s.threeD &&
      p.volumetric === s.volumetric &&
      p.meta.title === s.meta.title
    )
  }
  if (step.context === '3d') {
    const paletteMatches =
      step.before.document.palette !== step.after.document.palette || p.palette === s.palette
    return (
      present.activeLayerId === source.activeLayerId &&
      p.id === s.id &&
      p.projectVersion === s.projectVersion &&
      p.pixelVersion === s.pixelVersion &&
      p.engineVersion === s.engineVersion &&
      p.legacySourceVersion === s.legacySourceVersion &&
      p.canvas === s.canvas &&
      p.colorMode === s.colorMode &&
      paletteMatches &&
      p.rootLayerIds === s.rootLayerIds &&
      p.layers === s.layers &&
      p.frames === s.frames &&
      p.activeFrameId === s.activeFrameId &&
      p.cels === s.cels &&
      p.tilesets === s.tilesets &&
      p.tilesetSources === s.tilesetSources &&
      p.tilemap === s.tilemap &&
      p.selection === s.selection &&
      p.guides === s.guides &&
      p.symmetry === s.symmetry &&
      p.textObjects === s.textObjects &&
      p.stats === s.stats &&
      p.effects === s.effects &&
      p.slices === s.slices &&
      p.meta.title === s.meta.title
    )
  }
  const tilesetsChangedIn2d = step.before.document.tilesets !== step.after.document.tilesets
  const tilesetSourcesChangedIn2d =
    step.before.document.tilesetSources !== step.after.document.tilesetSources
  const tilemapChangedIn2d = step.before.document.tilemap !== step.after.document.tilemap
  const threeDChangedIn2d = step.before.document.threeD !== step.after.document.threeD
  const volumetricChangedIn2d = step.before.document.volumetric !== step.after.document.volumetric
  return (
    (tilesetsChangedIn2d || p.tilesets === s.tilesets) &&
    (tilesetSourcesChangedIn2d || p.tilesetSources === s.tilesetSources) &&
    (tilemapChangedIn2d || p.tilemap === s.tilemap) &&
    (threeDChangedIn2d || p.threeD === s.threeD) &&
    (volumetricChangedIn2d || p.volumetric === s.volumetric)
  )
}

function applyContextSlice(
  present: EditorSnapshot,
  step: HistoryStep,
  direction: 'undo' | 'redo',
): EditorSnapshot {
  const source = direction === 'undo' ? step.before : step.after
  if (otherDomainsEqual(present, source, step)) {
    return source
  }

  if (step.context === 'tilemap') {
    const { tilesets: _ts, tilesetSources: _tss, tilemap: _tm, ...base } = present.document
    const nextDoc: ProjectDocument = {
      ...base,
      meta: { ...present.document.meta, updatedAt: source.document.meta.updatedAt },
      ...(source.document.tilesets !== undefined ? { tilesets: source.document.tilesets } : {}),
      ...(source.document.tilesetSources !== undefined
        ? { tilesetSources: source.document.tilesetSources }
        : {}),
      ...(source.document.tilemap !== undefined ? { tilemap: source.document.tilemap } : {}),
    }
    return {
      document: nextDoc,
      activeLayerId: present.activeLayerId,
    }
  }

  if (step.context === '3d') {
    const { threeD: _td, volumetric: _vol, ...base } = present.document
    const paletteChanged = step.before.document.palette !== step.after.document.palette
    const nextDoc: ProjectDocument = {
      ...base,
      meta: { ...present.document.meta, updatedAt: source.document.meta.updatedAt },
      ...(paletteChanged ? { palette: source.document.palette } : {}),
      ...(source.document.threeD !== undefined ? { threeD: source.document.threeD } : {}),
      ...(source.document.volumetric !== undefined ? { volumetric: source.document.volumetric } : {}),
    }
    return {
      document: nextDoc,
      activeLayerId: present.activeLayerId,
    }
  }

  const tilesetsChangedIn2d = step.before.document.tilesets !== step.after.document.tilesets
  const tilesetSourcesChangedIn2d =
    step.before.document.tilesetSources !== step.after.document.tilesetSources
  const tilemapChangedIn2d = step.before.document.tilemap !== step.after.document.tilemap
  const threeDChangedIn2d = step.before.document.threeD !== step.after.document.threeD
  const volumetricChangedIn2d = step.before.document.volumetric !== step.after.document.volumetric
  const {
    tilesets: _ts,
    tilesetSources: _tss,
    tilemap: _tm,
    threeD: _td,
    volumetric: _vol,
    ...sourceBase
  } = source.document
  const preservedTilesets = tilesetsChangedIn2d
    ? source.document.tilesets
    : present.document.tilesets
  const preservedTilesetSources = tilesetSourcesChangedIn2d
    ? source.document.tilesetSources
    : present.document.tilesetSources
  const preservedTilemap = tilemapChangedIn2d
    ? source.document.tilemap
    : present.document.tilemap
  const preservedThreeD = threeDChangedIn2d ? source.document.threeD : present.document.threeD
  const preservedVolumetric = volumetricChangedIn2d
    ? source.document.volumetric
    : present.document.volumetric
  const merged: ProjectDocument = {
    ...sourceBase,
    ...(preservedTilesets !== undefined ? { tilesets: preservedTilesets } : {}),
    ...(preservedTilesetSources !== undefined
      ? { tilesetSources: preservedTilesetSources }
      : {}),
    ...(preservedTilemap !== undefined ? { tilemap: preservedTilemap } : {}),
    ...(preservedThreeD !== undefined ? { threeD: preservedThreeD } : {}),
    ...(preservedVolumetric !== undefined ? { volumetric: preservedVolumetric } : {}),
  }
  const syncedDoc =
    present.document.volumetric !== undefined && !volumetricChangedIn2d
      ? noteClassicCanvasEdit(present.document, merged)
      : merged
  return {
    document: syncedDoc,
    activeLayerId: source.activeLayerId,
  }
}

export function commitHistory(
  history: EditorHistory,
  next: EditorSnapshot,
  label: string,
  context: HistoryEditContext = '2d',
  selectionSync?: {
    readonly beforeSelection?: EditorSelection | null
    readonly afterSelection?: EditorSelection | null
  },
): EditorHistory {
  if (
    next.document === history.present.document &&
    next.activeLayerId === history.present.activeLayerId
  ) {
    return history
  }
  const step: HistoryStep = {
    context,
    label,
    before: history.present,
    after: next,
    ...(selectionSync?.beforeSelection !== undefined
      ? { beforeSelection: selectionSync.beforeSelection }
      : {}),
    ...(selectionSync?.afterSelection !== undefined
      ? { afterSelection: selectionSync.afterSelection }
      : {}),
  }
  const past = prunePastForContext([...history.past, step], context, MAX_HISTORY_STEPS)
  return {
    past,
    present: next,
    future: history.future.filter((entry) => entry.context !== context),
    lastLabel: label,
  }
}

/**
 * Update metadata on the active document snapshot without creating an undo/redo step
 * or clearing the redo stack (used for non-destructive workspace settings like GridConfig).
 */
export function updateHistoryDocumentSilently(
  history: EditorHistory,
  updater: (doc: ProjectDocument) => ProjectDocument,
): EditorHistory {
  const nextDoc = updater(history.present.document)
  if (nextDoc === history.present.document) return history
  return {
    ...history,
    present: {
      ...history.present,
      document: nextDoc,
    },
  }
}

function findLastContextIndex(
  past: readonly HistoryStep[],
  context?: HistoryEditContext,
): number {
  if (context === undefined) return past.length - 1
  for (let i = past.length - 1; i >= 0; i -= 1) {
    if (past[i]?.context === context) return i
  }
  return -1
}

function findFirstContextIndex(
  future: readonly HistoryStep[],
  context?: HistoryEditContext,
): number {
  if (context === undefined) return future.length > 0 ? 0 : -1
  for (let i = 0; i < future.length; i += 1) {
    if (future[i]?.context === context) return i
  }
  return -1
}

export function undoHistory(
  history: EditorHistory,
  context?: HistoryEditContext,
): EditorHistory {
  const index = findLastContextIndex(history.past, context)
  if (index < 0) return history
  const step = history.past[index]!
  const nextPresent = applyContextSlice(history.present, step, 'undo')
  return {
    past: [...history.past.slice(0, index), ...history.past.slice(index + 1)],
    present: nextPresent,
    future: [step, ...history.future],
    lastLabel: 'Undo',
  }
}

export function redoHistory(
  history: EditorHistory,
  context?: HistoryEditContext,
): EditorHistory {
  const index = findFirstContextIndex(history.future, context)
  if (index < 0) return history
  const step = history.future[index]!
  const nextPresent = applyContextSlice(history.present, step, 'redo')
  return {
    past: [...history.past, step],
    present: nextPresent,
    future: [...history.future.slice(0, index), ...history.future.slice(index + 1)],
    lastLabel: 'Redo',
  }
}

export function peekUndoStep(
  history: EditorHistory,
  context?: HistoryEditContext,
): HistoryStep | null {
  const index = findLastContextIndex(history.past, context)
  return index >= 0 ? (history.past[index] ?? null) : null
}

export function peekRedoStep(
  history: EditorHistory,
  context?: HistoryEditContext,
): HistoryStep | null {
  const index = findFirstContextIndex(history.future, context)
  return index >= 0 ? (history.future[index] ?? null) : null
}

export function canUndo(history: EditorHistory, context?: HistoryEditContext): boolean {
  if (context === undefined) return history.past.length > 0
  return history.past.some((step) => step.context === context)
}

export function canRedo(history: EditorHistory, context?: HistoryEditContext): boolean {
  if (context === undefined) return history.future.length > 0
  return history.future.some((step) => step.context === context)
}

