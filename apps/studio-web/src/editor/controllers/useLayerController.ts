import {
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react'
import {
  findCel,
  linkCel,
  moveLayer,
  renameLayer,
  setLayerAlphaLock,
  setLayerClippingMask,
  setLayerCollapsed,
  setLayerColorTag,
  setLayerCroppingMask,
  setLayerFxOutline,
  setLayerLinkOnDuplicate,
  setLayerLocked,
  setLayerMetadata,
  setLayerOpacity,
  setLayerVisibility,
  unlinkCel,
  type Cel,
  type Id,
  type LayerKind,
  type LayerPatternFx,
  type MagicLayerConfig,
  type PixelColorMode,
  type ProjectDocument,
  type ReferenceLayerConfig,
  type TilemapLayerConfig,
} from '@pxlb/document'
import { commitWorkingBuffer, type WorkingPixelBuffer } from '@pxlb/engine'
import type { EditorHistory } from '../history'
import {
  CEL_LIMIT_MESSAGE,
  canAddCelLayer,
  celLimitMessage,
  celMemoryWithinBudget,
  countCelBearingLayers,
} from '../canvasLimits'
import { translateActive } from '../locale'
import {
  addLayerAboveActive,
  applyOutlineToWorking,
  convertDocumentColorMode,
  copyLayersToClipboard,
  deleteLayersInDocument,
  duplicateLayerInDocument,
  groupLayersInDocument,
  hexToRgb,
  isBaseLayer,
  isLayerEffectivelyLocked,
  materializeCelForCanvasEdit,
  mergeGroupInDocument,
  mergeLayerDown,
  mergeSelectedLayers,
  pasteLayersFromClipboard,
  rasterizeLayerFxInDocument,
  rasterizeLayerInDocument,
  reorderLayersInDocument,
  replaceColorInWorking,
  resolveColorIndex,
  setLayerBlendMode,
  syncLinkedCelBuffer,
  ungroupLayerInDocument,
  type EditorSnapshot,
  type LayerBlendMode,
  type LayerClipboardEntry,
} from '../model'
import { updateTilemapGridDimensions, convertRasterLayerToTilemap } from '../tileset'
import { decodeImageFileToReferenceFrames } from '../referenceImport'
import { applyRgbaOutlineToWorking, replaceRgbaColorInWorking } from '../utils/pixelOps'

export interface UseLayerControllerParams {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly width: number
  readonly height: number
  readonly activeColor: string
  readonly previousColor: string
  readonly activeAlpha: number
  readonly refLayerInputRef: RefObject<HTMLInputElement | null>
  readonly findActiveCel: (current: EditorSnapshot) => Cel | null
  readonly commitDocument: (next: EditorSnapshot | ProjectDocument, label: string) => void
  readonly setTilesetOpen: Dispatch<SetStateAction<boolean>>
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

function celLayerCount(doc: ProjectDocument): number {
  return countCelBearingLayers(Object.values(doc.layers))
}

function celLayersUnder(doc: ProjectDocument, layerId: Id): number {
  const layer = doc.layers[layerId]
  if (layer === undefined) return 0
  const self = layer.kind === 'group' ? 0 : 1
  return self + layer.children.reduce((sum, childId) => sum + celLayersUnder(doc, childId), 0)
}

export function useLayerController({
  historyRef,
  width,
  height,
  activeColor,
  previousColor,
  activeAlpha,
  refLayerInputRef,
  findActiveCel,
  commitDocument,
  setTilesetOpen,
  notify,
  setStatus,
}: UseLayerControllerParams) {
  const [layerClipboard, setLayerClipboard] = useState<LayerClipboardEntry[]>([])
  const pendingRefImportLayerIdRef = useRef<Id | null>(null)

  function addEditorLayer(kind: LayerKind = 'raster'): void {
    const current = historyRef.current.present
    if (kind !== 'group' && !canAddCelLayer(width, height, celLayerCount(current.document), current.document.frames.length)) {
      setStatus(celLimitMessage())
      return
    }
    const labelPrefix =
      kind === 'group'
        ? 'Group'
        : kind === 'reference'
          ? 'Reference'
          : kind === 'tilemap'
            ? 'Tilemap'
            : kind === 'magic'
              ? 'Magic'
              : 'Layer'
    const res = addLayerAboveActive(current.document, current.activeLayerId, kind, {
      name: `${labelPrefix} ${Object.keys(current.document.layers).length + 1}`,
    })
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      `Add ${labelPrefix.toLowerCase()}`,
    )
    if (kind === 'reference') {
      pendingRefImportLayerIdRef.current = res.newLayerId
      refLayerInputRef.current?.click()
    }
  }

  function handleImportReferenceLayer(layerId: Id): void {
    pendingRefImportLayerIdRef.current = layerId
    refLayerInputRef.current?.click()
  }

  function handleReferenceLayerFileChange(files: FileList | null): void {
    const file = files?.[0]
    const targetLayerId =
      pendingRefImportLayerIdRef.current ?? historyRef.current.present.activeLayerId
    pendingRefImportLayerIdRef.current = null
    if (file === undefined) return
    const doc = historyRef.current.present.document
    void decodeImageFileToReferenceFrames(file, doc.canvas.width, doc.canvas.height).then(
      (frames) => {
        if (frames.length === 0) {
          notify(translateActive('msg.decodeRefFailed', { name: file.name }))
          return
        }
        const current = historyRef.current.present
        const targetLayer = current.document.layers[targetLayerId]
        if (targetLayer?.kind !== 'reference') return
        const existingRef = targetLayer.referenceConfig
        commitDocument(
          {
            ...current,
            document: setLayerMetadata(current.document, targetLayerId, {
              referenceConfig: {
                frames,
                offsetX: existingRef?.offsetX ?? 0,
                offsetY: existingRef?.offsetY ?? 0,
                scale: existingRef?.scale ?? 1,
                ...(existingRef?.rotation !== undefined ? { rotation: existingRef.rotation } : {}),
                ...(existingRef?.flipX !== undefined ? { flipX: existingRef.flipX } : {}),
                ...(existingRef?.flipY !== undefined ? { flipY: existingRef.flipY } : {}),
              },
            }),
          },
          `Imported reference "${file.name}"`,
        )
      },
    )
  }

  function duplicateEditorLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const targetIds = layerIds.length > 0 ? layerIds : [current.activeLayerId]
    let doc = current.document
    let lastCreatedId = current.activeLayerId
    let blocked = false
    for (const id of targetIds) {
      const extra = celLayersUnder(doc, id)
      const layers = celLayerCount(doc)
      if (!celMemoryWithinBudget(doc.canvas.width, doc.canvas.height, layers + extra, doc.frames.length)) {
        blocked = true
        break
      }
      const res = duplicateLayerInDocument(doc, id)
      if (res !== null) {
        doc = res.document
        lastCreatedId = res.newLayerId
      }
    }
    if (blocked) setStatus(celLimitMessage())
    if (doc === current.document) return
    commitDocument(
      { document: doc, activeLayerId: lastCreatedId },
      targetIds.length > 1 ? 'Duplicate layers' : 'Duplicate layer',
    )
  }

  function deleteEditorLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const targetIds = layerIds.length > 0 ? layerIds : [current.activeLayerId]
    const res = deleteLayersInDocument(current.document, targetIds)
    if (res.deletedCount === 0) {
      if (res.skippedBase) setStatus(translateActive('msg.baseLayerNoDelete'))
      return
    }
    commitDocument(
      { document: res.document, activeLayerId: res.nextActiveLayerId },
      res.deletedCount > 1 ? `Delete ${res.deletedCount} layers` : 'Delete layer',
    )
  }

  function moveEditorLayer(layerId: Id, direction: 1 | -1): void {
    const current = historyRef.current.present
    if (isBaseLayer(current.document, layerId)) {
      setStatus(translateActive('msg.baseLayerBottom'))
      return
    }
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const parentId = layer.parentId
    const order =
      parentId === null
        ? current.document.rootLayerIds
        : (current.document.layers[parentId]?.children ?? [])
    const index = order.indexOf(layerId)
    const minIdx = parentId === null ? 1 : 0
    const target = index + direction
    if (index < minIdx || target < minIdx || target >= order.length) return
    const targetId = order[target]
    if (targetId === undefined) return
    const siblings = order.filter((id) => id !== layerId)
    const targetIndex = siblings.indexOf(targetId)
    const insertAt = direction === 1 ? targetIndex + 1 : targetIndex
    const nextDocument = moveLayer(current.document, layerId, {
      parentId,
      index: insertAt,
    })
    commitDocument({ ...current, document: nextDocument }, 'Move layer')
  }

  function reorderEditorLayers(
    layerIds: readonly Id[],
    targetParentId: Id | null,
    targetIndex: number,
  ): void {
    const current = historyRef.current.present
    const nextDocument = reorderLayersInDocument(
      current.document,
      layerIds,
      targetParentId,
      targetIndex,
    )
    if (nextDocument === current.document) return
    commitDocument({ ...current, document: nextDocument }, 'Reorder layers')
  }

  function toggleLayerVisibility(layerIds: readonly Id[]): void {
    if (layerIds.length === 0) return
    const current = historyRef.current.present
    const first = current.document.layers[layerIds[0]!]
    if (first === undefined) return
    const nextVisible = !first.visible
    let doc = current.document
    for (const id of layerIds) {
      if (doc.layers[id] !== undefined) {
        doc = setLayerVisibility(doc, id, nextVisible)
      }
    }
    commitDocument({ ...current, document: doc }, 'Toggle layer visibility')
  }

  function toggleLayerLocked(layerIds: readonly Id[]): void {
    if (layerIds.length === 0) return
    const current = historyRef.current.present
    const first = current.document.layers[layerIds[0]!]
    if (first === undefined) return
    const nextLocked = !first.locked
    let doc = current.document
    for (const id of layerIds) {
      if (doc.layers[id] !== undefined) {
        doc = setLayerLocked(doc, id, nextLocked)
      }
    }
    commitDocument({ ...current, document: doc }, nextLocked ? 'Lock layer' : 'Unlock layer')
  }

  function toggleLayerAlphaLock(layerId: Id): void {
    const current = historyRef.current.present
    if (isBaseLayer(current.document, layerId)) {
      notify(translateActive('msg.baseLayerNoAlphaLock'))
      return
    }
    const layer = current.document.layers[layerId]
    if (
      layer === undefined ||
      (layer.kind !== 'raster' && layer.kind !== 'tilemap' && layer.kind !== 'magic')
    ) {
      return
    }
    commitDocument(
      { ...current, document: setLayerAlphaLock(current.document, layerId, !layer.alphaLock) },
      layer.alphaLock ? 'Alpha lock off' : 'Alpha lock on',
    )
  }

  function toggleGroupCollapsed(groupId: Id): void {
    const current = historyRef.current.present
    const layer = current.document.layers[groupId]
    if (layer === undefined || layer.kind !== 'group') return
    commitDocument(
      {
        ...current,
        document: setLayerCollapsed(current.document, groupId, !(layer.collapsed ?? false)),
      },
      layer.collapsed ? 'Expand group' : 'Collapse group',
    )
  }

  function renameEditorLayer(layerId: Id, name: string): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: renameLayer(current.document, layerId, name) },
      `Renamed layer to ${name}`,
    )
  }

  function changeLayerOpacity(layerId: Id, opacity: number): void {
    const clamped = Math.min(100, Math.max(0, Math.round(opacity)))
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined || layer.opacity === clamped) return
    commitDocument(
      { ...current, document: setLayerOpacity(current.document, layerId, clamped) },
      `Layer opacity ${clamped}%`,
    )
  }

  function handleChangeLayerBlendMode(layerId: Id, blend: LayerBlendMode): void {
    const current = historyRef.current.present
    const nextDoc = setLayerBlendMode(current.document, layerId, blend)
    if (nextDoc === current.document) return
    commitDocument({ ...current, document: nextDoc }, `Blend mode: ${blend}`)
  }

  function handleChangeLayerColorTag(layerId: Id, colorTag: string | null): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined) return
    commitDocument(
      { ...current, document: setLayerColorTag(current.document, layerId, colorTag) },
      'Update layer color tag',
    )
  }

  function handleUpdateTilemapConfig(layerId: Id, cfg: TilemapLayerConfig): void {
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const prevCfg = layer.tilemapConfig
    let nextDoc = setLayerMetadata(current.document, layerId, { tilemapConfig: cfg })
    if (
      layer.kind === 'tilemap' &&
      (prevCfg?.tileWidth !== cfg.tileWidth || prevCfg?.tileHeight !== cfg.tileHeight)
    ) {
      nextDoc = updateTilemapGridDimensions(nextDoc, layerId, cfg.tileWidth, cfg.tileHeight)
    }
    commitDocument({ ...current, document: nextDoc }, 'Update tilemap settings')
  }

  function handleUpdateMagicConfig(layerId: Id, cfg: MagicLayerConfig): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined) return
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { magicConfig: cfg }) },
      'Update magic layer settings',
    )
  }

  function handleToggleClippingMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined || isBaseLayer(current.document, layerId)) return
    commitDocument(
      { ...current, document: setLayerClippingMask(current.document, layerId, value) },
      value ? 'Clipping mask ON' : 'Clipping mask OFF',
    )
  }

  function handleToggleCroppingMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined || isBaseLayer(current.document, layerId)) return
    commitDocument(
      { ...current, document: setLayerCroppingMask(current.document, layerId, value) },
      value ? 'Cropping mask ON' : 'Cropping mask OFF',
    )
  }

  function handleChangeFxOutline(layerId: Id, color: string | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerFxOutline(current.document, layerId, color) },
      color === null ? 'Layer FX outline OFF' : `Layer FX outline ${color.toUpperCase()}`,
    )
  }

  function handleToggleGroupMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { groupMask: value }) },
      value ? 'Group mask ON' : 'Group mask OFF',
    )
  }

  function handleChangeFxColorOverlay(layerId: Id, color: string | null): void {
    const current = historyRef.current.present
    commitDocument(
      {
        ...current,
        document: setLayerMetadata(current.document, layerId, { fxColorOverlay: color }),
      },
      color === null ? 'Color overlay OFF' : `Color overlay ${color.toUpperCase()}`,
    )
  }

  function handleChangeFxPattern(layerId: Id, pattern: LayerPatternFx | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxPattern: pattern }) },
      pattern === null ? 'Pattern FX OFF' : `Pattern FX (${pattern})`,
    )
  }

  function handleToggleFxAntiAlias(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxAntiAlias: value }) },
      value ? 'Layer Anti-Alias ON' : 'Layer Anti-Alias OFF',
    )
  }

  function handleRasterizeLayerFx(layerId: Id): void {
    const current = historyRef.current.present
    const res = rasterizeLayerFxInDocument(current.document, layerId)
    if (res === null) {
      notify(translateActive('msg.noActiveFx'))
      return
    }
    commitDocument({ ...current, document: res }, 'Rasterized Layer FX')
  }

  function handleConvertToTilemap(layerId: Id): void {
    const current = historyRef.current.present
    const res = convertRasterLayerToTilemap(current.document, layerId)
    if (res === null) {
      notify(translateActive('msg.baseLayerNoTilemap'))
      return
    }
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      'Converted layer to Tilemap',
    )
    setTilesetOpen(true)
  }

  function handleUpdateReferenceConfig(layerId: Id, cfg: ReferenceLayerConfig): void {
    const current = historyRef.current.present
    commitDocument(
      {
        ...current,
        document: setLayerMetadata(current.document, layerId, { referenceConfig: cfg }),
      },
      'Update reference transform',
    )
  }

  function handleMergeLayerDown(layerId: Id): void {
    const current = historyRef.current.present
    const merged = mergeLayerDown(current.document, layerId)
    if (merged === null) {
      notify(translateActive('msg.baseLayerNoMergeDown'))
      return
    }
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      'Merged layer down',
    )
  }

  function handleMergeSelectedLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const merged = mergeSelectedLayers(current.document, layerIds)
    if (merged === null) return
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      'Merged selected layers',
    )
  }

  function handleMergeGroup(groupId: Id): void {
    const current = historyRef.current.present
    const merged = mergeGroupInDocument(current.document, groupId)
    if (merged === null) return
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      'Merged group',
    )
  }

  function handleGroupLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const groupName = `Group ${Object.keys(current.document.layers).length + 1}`
    const res = groupLayersInDocument(current.document, layerIds, groupName)
    if (res === null) return
    commitDocument({ document: res.document, activeLayerId: res.groupId }, 'Grouped layers')
  }

  function handleUngroupLayer(groupId: Id): void {
    const current = historyRef.current.present
    const res = ungroupLayerInDocument(current.document, groupId)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.nextActiveLayerId },
      'Ungrouped layers',
    )
  }

  function handleRasterizeLayer(layerId: Id): void {
    const current = historyRef.current.present
    const res = rasterizeLayerInDocument(current.document, layerId)
    if (res === null) return
    commitDocument({ document: res.document, activeLayerId: res.newLayerId }, 'Rasterized layer')
  }

  function handleCopyLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyLayersToClipboard(current.document, layerIds)
    if (entries.length === 0) return
    setLayerClipboard(entries)
    notify(translateActive('msg.copiedLayers', { count: entries.length }))
  }

  function handleCutLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const entries = copyLayersToClipboard(current.document, layerIds)
    if (entries.length === 0) return
    setLayerClipboard(entries)
    const res = deleteLayersInDocument(current.document, layerIds)
    if (res.deletedCount > 0) {
      commitDocument(
        { document: res.document, activeLayerId: res.nextActiveLayerId },
        `Cut ${res.deletedCount} layer${res.deletedCount > 1 ? 's' : ''}`,
      )
    } else if (res.skippedBase) {
      notify(translateActive('msg.copiedBaseLayer'))
    }
  }

  function handlePasteLayers(): void {
    if (layerClipboard.length === 0) return
    const current = historyRef.current.present
    const doc = current.document
    if (
      !celMemoryWithinBudget(
        doc.canvas.width,
        doc.canvas.height,
        celLayerCount(doc) + layerClipboard.length,
        doc.frames.length,
      )
    ) {
      setStatus(celLimitMessage())
      return
    }
    const res = pasteLayersFromClipboard(current.document, layerClipboard, current.activeLayerId)
    const lastId = res.pastedLayerIds[res.pastedLayerIds.length - 1]
    if (lastId === undefined) return
    commitDocument(
      { document: res.document, activeLayerId: lastId },
      `Pasted ${res.pastedLayerIds.length} layer${res.pastedLayerIds.length > 1 ? 's' : ''}`,
    )
  }

  function handleToggleLinkActiveCel(): void {
    const current = historyRef.current.present
    const doc = current.document
    if (doc.frames.length < 2) return
    const cel = findActiveCel(current)
    if (cel === null) return
    if (cel.linkedFrom !== null) {
      commitDocument({ ...current, document: unlinkCel(doc, cel.id) }, 'Unlinked cel')
      return
    }
    const idx = doc.frames.findIndex((f) => f.id === doc.activeFrameId)
    const neighborFrame = doc.frames[idx > 0 ? idx - 1 : 1]
    if (neighborFrame === undefined) return
    const sourceCel = findCel(doc, current.activeLayerId, neighborFrame.id)
    if (sourceCel === null || sourceCel.id === cel.id) return
    commitDocument(
      {
        ...current,
        document: linkCel(doc, cel.id, { sourceCelId: sourceCel.id, confirmReplace: true }),
      },
      `Linked cel to ${neighborFrame.name}`,
    )
  }

  function toggleAllVisibility(): void {
    const current = historyRef.current.present
    const anyHidden = current.document.rootLayerIds.some(
      (id) => !current.document.layers[id]?.visible,
    )
    let doc = current.document
    for (const id of doc.rootLayerIds) {
      doc = setLayerVisibility(doc, id, anyHidden)
    }
    commitDocument(
      { ...current, document: doc },
      anyHidden ? 'Show all layers' : 'Hide all layers',
    )
  }

  function toggleAllLocked(): void {
    const current = historyRef.current.present
    const anyUnlocked = current.document.rootLayerIds.some(
      (id) => !current.document.layers[id]?.locked,
    )
    let doc = current.document
    for (const id of doc.rootLayerIds) {
      doc = setLayerLocked(doc, id, anyUnlocked)
    }
    commitDocument(
      { ...current, document: doc },
      anyUnlocked ? 'Lock all layers' : 'Unlock all layers',
    )
  }

  function toggleLayerLinkOnDuplicate(layerId: Id): void {
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const nextVal = !(layer.linkOnDuplicate ?? false)
    commitDocument(
      { ...current, document: setLayerLinkOnDuplicate(current.document, layerId, nextVal) },
      nextVal ? 'Link cels on duplicate ON' : 'Link cels on duplicate OFF',
    )
  }

  function applyCelOperation(
    label: string,
    fn: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: { readonly clearOffCanvas?: boolean },
  ): void {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    fn(working, current.document)
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: options?.clearOffCanvas ? [] : preservedOffCanvas,
      }),
      label,
    )
  }

  function handleApplyOutline(): void {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    if (current.document.colorMode === 'rgba8' || cel.buffer.kind === 'rgba8') {
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      const changed = applyRgbaOutlineToWorking(
        working,
        width,
        height,
        hexToRgb(activeColor),
        activeAlpha,
      )
      if (!changed) {
        notify(translateActive('msg.noPixelsToOutline'))
        return
      }
      commitDocument(
        syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: preservedOffCanvas,
        }),
        'Applied 1px pixel outline',
      )
      return
    }
    const res = resolveColorIndex(current.document, activeColor)
    if (res === null) {
      notify(translateActive('msg.paletteFull'))
      return
    }
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(res.document, cel)
    const changed = applyOutlineToWorking(
      working,
      width,
      height,
      res.index,
      res.document.palette,
    )
    if (!changed) {
      notify(translateActive('msg.noPixelsToOutline'))
      return
    }
    commitDocument(
      syncLinkedCelBuffer(res.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      'Applied 1px pixel outline',
    )
  }

  function handleColorReplace(): void {
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    if (current.document.colorMode === 'rgba8' || cel.buffer.kind === 'rgba8') {
      const fromRgb = hexToRgb(previousColor)
      const toRgb = hexToRgb(activeColor)
      if (fromRgb.r === toRgb.r && fromRgb.g === toRgb.g && fromRgb.b === toRgb.b) return
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      const changed = replaceRgbaColorInWorking(
        working,
        width,
        height,
        fromRgb,
        toRgb,
        activeAlpha,
      )
      if (!changed) {
        notify(translateActive('msg.noHexPixels', { hex: previousColor.toUpperCase() }))
        return
      }
      commitDocument(
        syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: preservedOffCanvas,
        }),
        `Replaced ${previousColor.toUpperCase()} with ${activeColor.toUpperCase()}`,
      )
      return
    }
    const res = resolveColorIndex(current.document, activeColor)
    const prevRes = resolveColorIndex(res?.document ?? current.document, previousColor)
    if (res === null || prevRes === null) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(prevRes.document, cel)
    const changed = replaceColorInWorking(
      working,
      width,
      height,
      prevRes.index,
      res.index,
      prevRes.document.palette,
    )
    if (!changed) {
      notify(translateActive('msg.noHexPixels', { hex: previousColor.toUpperCase() }))
      return
    }
    commitDocument(
      syncLinkedCelBuffer(prevRes.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      `Replaced ${previousColor.toUpperCase()} with ${activeColor.toUpperCase()}`,
    )
  }

  function handleConvertColorMode(targetMode: PixelColorMode): void {
    const current = historyRef.current.present
    if (current.document.colorMode === targetMode) return
    const converted = convertDocumentColorMode(current.document, targetMode)
    commitDocument(
      { ...current, document: converted },
      `Converted color mode to ${targetMode === 'rgba8' ? 'RGBA True Color' : 'Indexed (256)'}`,
    )
  }

  return {
    canPasteLayers: layerClipboard.length > 0,
    addEditorLayer,
    handleImportReferenceLayer,
    handleReferenceLayerFileChange,
    duplicateEditorLayers,
    deleteEditorLayers,
    moveEditorLayer,
    reorderEditorLayers,
    toggleLayerVisibility,
    toggleLayerLocked,
    toggleLayerAlphaLock,
    toggleGroupCollapsed,
    renameEditorLayer,
    changeLayerOpacity,
    handleChangeLayerBlendMode,
    handleChangeLayerColorTag,
    handleUpdateTilemapConfig,
    handleUpdateMagicConfig,
    handleToggleClippingMask,
    handleToggleCroppingMask,
    handleChangeFxOutline,
    handleToggleGroupMask,
    handleChangeFxColorOverlay,
    handleChangeFxPattern,
    handleToggleFxAntiAlias,
    handleRasterizeLayerFx,
    handleConvertToTilemap,
    handleUpdateReferenceConfig,
    handleMergeLayerDown,
    handleMergeSelectedLayers,
    handleMergeGroup,
    handleGroupLayers,
    handleUngroupLayer,
    handleRasterizeLayer,
    handleCopyLayers,
    handleCutLayers,
    handlePasteLayers,
    handleToggleLinkActiveCel,
    toggleAllVisibility,
    toggleAllLocked,
    toggleLayerLinkOnDuplicate,
    applyCelOperation,
    handleApplyOutline,
    handleColorReplace,
    handleConvertColorMode,
  }
}
