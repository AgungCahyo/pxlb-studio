import {
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import {
  addFrame,
  addFrameTag,
  duplicateFrame,
  findCel,
  getAllFrameTags,
  removeFrameTag,
  reorderFrame,
  setActiveFrame,
  setCelCustomData,
  setCelOpacity,
  setCelZIndexOverride,
  updateFrameTag,
  type Id,
  type ProjectDocument,
  type TagDirection,
} from '@pxlb/document'
import type { EditorHistory } from '../history'
import { CEL_LIMIT_MESSAGE, celMemoryWithinBudget, countCelBearingLayers } from '../canvasLimits'
import {
  copyCelsToClipboard,
  copyFramesToClipboard,
  deleteCelsAndShiftLeft,
  deleteFramesInDocument,
  linkSelectedCels,
  pasteCelsFromClipboard,
  pasteFramesFromClipboard,
  shiftCelsInDocument,
  unlinkSelectedCels,
  type CelClipboardEntry,
  type CelCoord,
  type EditorSnapshot,
  type FrameClipboardEntry,
} from '../model'

export interface UseTimelineControllerParams {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly documentModel: ProjectDocument
  readonly activeTagId: Id | null
  readonly setActiveTagId: Dispatch<SetStateAction<Id | null>>
  readonly commitDocument: (next: EditorSnapshot | ProjectDocument, label: string) => void
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

function frameAddFits(doc: ProjectDocument, extraFrames: number): boolean {
  return celMemoryWithinBudget(
    doc.canvas.width,
    doc.canvas.height,
    countCelBearingLayers(Object.values(doc.layers)),
    doc.frames.length + extraFrames,
  )
}

export function useTimelineController({
  historyRef,
  documentModel,
  activeTagId,
  setActiveTagId,
  commitDocument,
  notify,
  setStatus,
}: UseTimelineControllerParams) {
  const [frameClipboard, setFrameClipboard] = useState<FrameClipboardEntry[]>([])
  const [celClipboard, setCelClipboard] = useState<CelClipboardEntry[]>([])

  function addEditorFrames(afterFrameIds: readonly Id[]): void {
    const current = historyRef.current.present
    let doc = current.document
    const indices = afterFrameIds
      .map((id) => doc.frames.findIndex((f) => f.id === id))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)
    const adding = indices.length === 0 ? 1 : indices.length
    if (!frameAddFits(doc, adding)) {
      setStatus(CEL_LIMIT_MESSAGE)
      return
    }
    if (indices.length === 0) {
      commitDocument({ ...current, document: addFrame(doc) }, 'Add frame')
      return
    }
    let offset = 0
    for (const idx of indices) {
      const insertAt = idx + 1 + offset
      doc = addFrame(doc, { insertAt, activate: true })
      offset += 1
    }
    commitDocument({ ...current, document: doc }, indices.length > 1 ? 'Add frames' : 'Add frame')
  }

  function duplicateEditorFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    const doc = current.document
    const targets = doc.frames.filter((f) => frameIds.includes(f.id))
    if (!frameAddFits(doc, targets.length === 0 ? 1 : targets.length)) {
      setStatus(CEL_LIMIT_MESSAGE)
      return
    }
    if (targets.length === 0) {
      commitDocument(
        { ...current, document: duplicateFrame(doc, doc.activeFrameId) },
        'Duplicate frame',
      )
      return
    }
    const maxIdx = Math.max(...targets.map((f) => doc.frames.findIndex((df) => df.id === f.id)))
    let next = doc
    let insertAt = maxIdx + 1
    for (const f of targets) {
      next = duplicateFrame(next, f.id, { insertAt })
      insertAt += 1
    }
    commitDocument(
      { ...current, document: next },
      targets.length > 1 ? `Duplicate ${targets.length} frames` : 'Duplicate frame',
    )
  }

  function deleteEditorFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    if (current.document.frames.length <= 1) return
    const next = deleteFramesInDocument(current.document, frameIds)
    if (next === current.document) return
    commitDocument(
      { ...current, document: next },
      frameIds.length > 1 ? 'Delete frames' : 'Delete frame',
    )
  }

  function handleCopyFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyFramesToClipboard(current.document, frameIds)
    if (entries.length === 0) return
    setFrameClipboard(entries)
    notify(`Copied ${entries.length} frame${entries.length > 1 ? 's' : ''}`)
  }

  function handleCutFrames(frameIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyFramesToClipboard(current.document, frameIds)
    if (entries.length === 0) return
    setFrameClipboard(entries)
    if (current.document.frames.length <= entries.length) {
      notify('Copied frame (cannot delete the last remaining frame)')
      return
    }
    const next = deleteFramesInDocument(current.document, frameIds)
    commitDocument(
      { ...current, document: next },
      `Cut ${entries.length} frame${entries.length > 1 ? 's' : ''}`,
    )
  }

  function handlePasteFrames(afterFrameId: Id): void {
    if (frameClipboard.length === 0) return
    const current = historyRef.current.present
    if (!frameAddFits(current.document, frameClipboard.length)) {
      setStatus(CEL_LIMIT_MESSAGE)
      return
    }
    const res = pasteFramesFromClipboard(current.document, frameClipboard, afterFrameId)
    if (res.pastedFrameIds.length === 0) return
    commitDocument(
      { ...current, document: res.document },
      `Pasted ${res.pastedFrameIds.length} frame${res.pastedFrameIds.length > 1 ? 's' : ''}`,
    )
  }

  function selectEditorFrame(frameId: Id): void {
    const current = historyRef.current.present
    if (current.document.activeFrameId === frameId) return
    commitDocument(
      { ...current, document: setActiveFrame(current.document, frameId) },
      'Select frame',
    )
  }

  function stepEditorFrame(delta: -1 | 1 | 'first' | 'last'): void {
    const frames = documentModel.frames
    if (frames.length <= 1) return
    const idx = frames.findIndex((f) => f.id === documentModel.activeFrameId)
    const nextIndex =
      delta === 'first'
        ? 0
        : delta === 'last'
          ? frames.length - 1
          : (idx + delta + frames.length) % frames.length
    const target = frames[nextIndex]
    if (target !== undefined) selectEditorFrame(target.id)
  }

  function changeFramesDuration(frameIds: readonly Id[], durationMs: number): void {
    const current = historyRef.current.present
    const idSet = new Set(frameIds.length > 0 ? frameIds : [current.document.activeFrameId])
    const nextFrames = current.document.frames.map((f) =>
      idSet.has(f.id) ? { ...f, durationMs } : f,
    )
    commitDocument(
      { ...current, document: { ...current.document, frames: nextFrames } },
      `Frame duration ${durationMs}ms`,
    )
  }

  function handleSelectTag(tagId: Id | null): void {
    setActiveTagId(tagId)
    if (tagId === null) return
    const current = historyRef.current.present
    const tag = getAllFrameTags(current.document).find((t) => t.id === tagId)
    if (tag === undefined) return
    const activeIdx = current.document.frames.findIndex(
      (f) => f.id === current.document.activeFrameId,
    )
    if (activeIdx < tag.start || activeIdx > tag.end) {
      const targetFrame = current.document.frames[tag.start]
      if (targetFrame !== undefined) selectEditorFrame(targetFrame.id)
    }
    notify(`Tag "${tag.label}" (${tag.start + 1}-${tag.end + 1})`)
  }

  function handleReorderFrame(frameId: Id, targetIndex: number): void {
    const current = historyRef.current.present
    const nextDoc = reorderFrame(current.document, frameId, targetIndex)
    if (nextDoc === current.document) return
    commitDocument({ ...current, document: nextDoc }, `Move frame to #${targetIndex + 1}`)
  }

  function handleCreateFrameTag(
    label: string,
    color: string,
    start: number,
    end: number,
    direction?: TagDirection,
    loopCount?: number,
  ): void {
    const current = historyRef.current.present
    const nextDoc = addFrameTag(current.document, {
      label,
      color,
      start,
      end,
      ...(direction !== undefined ? { direction } : {}),
      ...(loopCount !== undefined ? { loopCount } : {}),
    })
    const created = getAllFrameTags(nextDoc).slice(-1)[0]
    commitDocument({ ...current, document: nextDoc }, `Tagged frames "${label}"`)
    if (created !== undefined) setActiveTagId(created.id)
  }

  function handleUpdateFrameTag(
    tagId: Id,
    patch: {
      readonly label: string
      readonly color: string
      readonly start: number
      readonly end: number
      readonly direction?: TagDirection
      readonly loopCount?: number
    },
  ): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: updateFrameTag(current.document, tagId, patch) },
      `Updated tag "${patch.label}"`,
    )
  }

  function handleDeleteFrameTag(tagId: Id): void {
    const current = historyRef.current.present
    if (activeTagId === tagId) setActiveTagId(null)
    commitDocument(
      { ...current, document: removeFrameTag(current.document, tagId) },
      'Deleted frame tag',
    )
  }

  function handleChangeCelOpacity(coords: readonly CelCoord[], opacity: number): void {
    const current = historyRef.current.present
    let doc = current.document
    for (const c of coords) {
      const cel = findCel(doc, c.layerId, c.frameId)
      if (cel !== null) doc = setCelOpacity(doc, cel.id, opacity)
    }
    if (doc !== current.document) {
      commitDocument({ ...current, document: doc }, `Cel opacity ${opacity}%`)
    }
  }

  function handleChangeCelZIndex(coords: readonly CelCoord[], zIndex: number | null): void {
    const current = historyRef.current.present
    let doc = current.document
    for (const c of coords) {
      const cel = findCel(doc, c.layerId, c.frameId)
      if (cel !== null) doc = setCelZIndexOverride(doc, cel.id, zIndex)
    }
    if (doc !== current.document) {
      commitDocument(
        { ...current, document: doc },
        zIndex === null ? 'Reset cel Z-index' : `Cel Z-index ${zIndex}`,
      )
    }
  }

  function handleChangeCelCustomData(coords: readonly CelCoord[], customData: string | null): void {
    const current = historyRef.current.present
    let doc = current.document
    for (const c of coords) {
      const cel = findCel(doc, c.layerId, c.frameId)
      if (cel !== null) doc = setCelCustomData(doc, cel.id, customData)
    }
    if (doc !== current.document) {
      commitDocument({ ...current, document: doc }, 'Update cel custom data')
    }
  }

  function handleShiftCels(coords: readonly CelCoord[], delta: -1 | 1, swapping: boolean): void {
    const current = historyRef.current.present
    const nextDoc = shiftCelsInDocument(current.document, coords, delta, swapping)
    if (nextDoc !== current.document) {
      commitDocument(
        { ...current, document: nextDoc },
        `Shift cel(s) ${delta < 0 ? 'left' : 'right'}${swapping ? ' (swap)' : ''}`,
      )
    }
  }

  function handleLinkCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const nextDoc = linkSelectedCels(current.document, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Linked cel(s)')
    }
  }

  function handleUnlinkCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const nextDoc = unlinkSelectedCels(current.document, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Unlinked cel(s)')
    }
  }

  function handleCopyCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const entries = copyCelsToClipboard(current.document, coords)
    if (entries.length === 0) return
    setCelClipboard(entries)
    notify(`Copied ${entries.length} cel${entries.length > 1 ? 's' : ''}`)
  }

  function handleCutCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const entries = copyCelsToClipboard(current.document, coords)
    if (entries.length === 0) return
    setCelClipboard(entries)
    const nextDoc = deleteCelsAndShiftLeft(current.document, coords)
    commitDocument(
      { ...current, document: nextDoc },
      `Cut ${entries.length} cel${entries.length > 1 ? 's' : ''}`,
    )
  }

  function handlePasteCels(coords: readonly CelCoord[]): void {
    if (celClipboard.length === 0) return
    const current = historyRef.current.present
    const nextDoc = pasteCelsFromClipboard(current.document, celClipboard, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Pasted cel(s)')
    }
  }

  function handleDeleteCels(coords: readonly CelCoord[]): void {
    const current = historyRef.current.present
    const nextDoc = deleteCelsAndShiftLeft(current.document, coords)
    if (nextDoc !== current.document) {
      commitDocument({ ...current, document: nextDoc }, 'Delete & shift cel(s) left')
    }
  }

  return {
    canPasteFrames: frameClipboard.length > 0,
    canPasteCels: celClipboard.length > 0,
    addEditorFrames,
    duplicateEditorFrames,
    deleteEditorFrames,
    handleCopyFrames,
    handleCutFrames,
    handlePasteFrames,
    selectEditorFrame,
    stepEditorFrame,
    changeFramesDuration,
    handleSelectTag,
    handleReorderFrame,
    handleCreateFrameTag,
    handleUpdateFrameTag,
    handleDeleteFrameTag,
    handleChangeCelOpacity,
    handleChangeCelZIndex,
    handleChangeCelCustomData,
    handleShiftCels,
    handleLinkCels,
    handleUnlinkCels,
    handleCopyCels,
    handleCutCels,
    handlePasteCels,
    handleDeleteCels,
  }
}
