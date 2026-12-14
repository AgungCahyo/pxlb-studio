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
import type { CommitDocumentOptions } from '../state/useEditorHistory'
import {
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

export function countLayerClipboardCelEntries(entries: readonly LayerClipboardEntry[]): number {
  let count = 0
  for (const entry of entries) {
    if (entry.layer.kind !== 'group') {
      count += 1
    }
    if (entry.children.length > 0) {
      count += countLayerClipboardCelEntries(entry.children)
    }
  }
  return count
}

export function replaceIndexedHexColorInWorking(
  doc: ProjectDocument,
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  minPaletteIndex: number,
  fromHex: string,
  toHex: string,
): { readonly document: ProjectDocument; readonly changed: boolean; readonly sameColor: boolean } {
  const fromLower = fromHex.trim().toLowerCase()
  const toLower = toHex.trim().toLowerCase()
  if (fromLower === toLower) {
    return { document: doc, changed: false, sameColor: true }
  }
  const matchingIndices: number[] = []
  for (let i = minPaletteIndex; i < doc.palette.colors.length; i += 1) {
    if (doc.palette.colors[i]?.toLowerCase() === fromLower) {
      matchingIndices.push(i)
    }
  }
  if (matchingIndices.length === 0) {
    return { document: doc, changed: false, sameColor: false }
  }
  const matchSet = new Set(matchingIndices)
  let hasMatch = false
  for (let i = 0; i < width * height; i += 1) {
    if (matchSet.has(working.readByte(i))) {
      hasMatch = true
      break
    }
  }
  if (!hasMatch) {
    return { document: doc, changed: false, sameColor: false }
  }
  const res = resolveColorIndex(doc, toHex, minPaletteIndex)
  if (res === null) {
    return { document: doc, changed: false, sameColor: false }
  }
  let changed = false
  for (const fromIdx of matchingIndices) {
    if (fromIdx === res.index) continue
    if (replaceColorInWorking(working, width, height, fromIdx, res.index, res.document.palette)) {
      changed = true
    }
  }
  return { document: changed ? res.document : doc, changed, sameColor: false }
}

export interface UseLayerControllerParams {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly width: number
  readonly height: number
  readonly activeColor: string
  readonly previousColor: string
  readonly activeAlpha: number
  readonly refLayerInputRef: RefObject<HTMLInputElement | null>
  readonly findActiveCel: (current: EditorSnapshot) => Cel | null
  readonly commitDocument: (
    next: EditorSnapshot | ProjectDocument,
    label: string,
    options?: CommitDocumentOptions,
  ) => void
  readonly surfaceHistoryRef?: MutableRefObject<EditorHistory>
  readonly surfaceWidth?: number
  readonly surfaceHeight?: number
  readonly commitSurfaceDocument?: (
    next: EditorSnapshot | ProjectDocument,
    label: string,
    options?: CommitDocumentOptions,
  ) => void
  readonly setTilesetOpen: Dispatch<SetStateAction<boolean>>
  readonly afterConvertToTilemap?: (info: {
    readonly newLayerId: Id
    readonly tilesetId: Id | undefined
  }) => void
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

export interface PendingLinkCelConfirm {
  readonly celId: Id
  readonly sourceCelId: Id
  readonly layerName: string
  readonly frameName: string
  readonly sourceFrameName: string
}

export function celHasNonEmptyPixels(cel: Cel): boolean {
  if (cel.offCanvasPixels !== undefined && cel.offCanvasPixels.length > 0) {
    return true
  }
  const data = cel.buffer.data
  if (cel.buffer.kind === 'rgba8') {
    for (let i = 3; i < data.length; i += 4) {
      if (data.byteAt(i) !== 0) return true
    }
    return false
  }
  for (let i = 0; i < data.length; i += 1) {
    if (data.byteAt(i) !== 0) return true
  }
  return false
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
  surfaceHistoryRef,
  surfaceWidth,
  surfaceHeight,
  commitSurfaceDocument,
  setTilesetOpen,
  afterConvertToTilemap,
  notify,
  setStatus,
}: UseLayerControllerParams) {
  const [layerClipboard, setLayerClipboard] = useState<LayerClipboardEntry[]>([])
  const [pendingLinkCelConfirm, setPendingLinkCelConfirm] = useState<PendingLinkCelConfirm | null>(
    null,
  )
  const pendingRefImportLayerIdRef = useRef<Id | null>(null)

  function addEditorLayer(kind: LayerKind = 'raster'): void {
    const current = historyRef.current.present
    if (kind !== 'group' && !canAddCelLayer(width, height, celLayerCount(current.document), current.document.frames.length)) {
      setStatus(celLimitMessage())
      return
    }
    const labelPrefix =
      kind === 'group'
        ? translateActive('msg.layerPrefix.group')
        : kind === 'reference'
          ? translateActive('msg.layerPrefix.reference')
          : kind === 'tilemap'
            ? translateActive('msg.layerPrefix.tilemap')
            : kind === 'magic'
              ? translateActive('msg.layerPrefix.magic')
              : translateActive('msg.layerPrefix.layer')
    const res = addLayerAboveActive(current.document, current.activeLayerId, kind, {
      name: `${labelPrefix} ${Object.keys(current.document.layers).length + 1}`,
    })
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      translateActive('msg.addLayerCommit', { kind: labelPrefix.toLowerCase() }),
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
          translateActive('msg.importedRefCommit', { name: file.name }),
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
      targetIds.length > 1
        ? translateActive('msg.duplicateLayersCommit')
        : translateActive('msg.duplicateLayerCommit'),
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
      res.deletedCount > 1
        ? translateActive('msg.deleteLayersCommit', { count: res.deletedCount })
        : translateActive('msg.deleteLayerCommit'),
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
    commitDocument({ ...current, document: nextDocument }, translateActive('msg.moveLayerCommit'))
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
    commitDocument({ ...current, document: nextDocument }, translateActive('msg.reorderLayersCommit'))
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
    commitDocument({ ...current, document: doc }, translateActive('msg.toggleLayerVisCommit'))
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
    commitDocument(
      { ...current, document: doc },
      nextLocked ? translateActive('msg.lockLayerCommit') : translateActive('msg.unlockLayerCommit'),
    )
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
      layer.alphaLock ? translateActive('msg.alphaLockOff') : translateActive('msg.alphaLockOn'),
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
      layer.collapsed ? translateActive('msg.expandGroup') : translateActive('msg.collapseGroup'),
    )
  }

  function renameEditorLayer(layerId: Id, name: string): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: renameLayer(current.document, layerId, name) },
      translateActive('msg.renamedLayerCommit', { name }),
    )
  }

  function changeLayerOpacity(layerId: Id, opacity: number): void {
    const clamped = Math.min(100, Math.max(0, Math.round(opacity)))
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined || layer.opacity === clamped) return
    commitDocument(
      { ...current, document: setLayerOpacity(current.document, layerId, clamped) },
      translateActive('msg.layerOpacityCommit', { opacity: clamped }),
    )
  }

  function handleChangeLayerBlendMode(layerId: Id, blend: LayerBlendMode): void {
    const current = historyRef.current.present
    const nextDoc = setLayerBlendMode(current.document, layerId, blend)
    if (nextDoc === current.document) return
    commitDocument(
      { ...current, document: nextDoc },
      translateActive('msg.blendModeCommit', { blend }),
    )
  }

  function handleChangeLayerColorTag(layerId: Id, colorTag: string | null): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined) return
    commitDocument(
      { ...current, document: setLayerColorTag(current.document, layerId, colorTag) },
      translateActive('msg.updateLayerColorTag'),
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
    commitDocument({ ...current, document: nextDoc }, translateActive('msg.tilemapSettingsCommit'))
  }

  function handleUpdateMagicConfig(layerId: Id, cfg: MagicLayerConfig): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined) return
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { magicConfig: cfg }) },
      translateActive('msg.updateMagicSettings'),
    )
  }

  function handleToggleClippingMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined || isBaseLayer(current.document, layerId)) return
    commitDocument(
      { ...current, document: setLayerClippingMask(current.document, layerId, value) },
      value ? translateActive('msg.clippingMaskOn') : translateActive('msg.clippingMaskOff'),
    )
  }

  function handleToggleCroppingMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    if (current.document.layers[layerId] === undefined || isBaseLayer(current.document, layerId)) return
    commitDocument(
      { ...current, document: setLayerCroppingMask(current.document, layerId, value) },
      value ? translateActive('msg.croppingMaskOn') : translateActive('msg.croppingMaskOff'),
    )
  }

  function handleChangeFxOutline(layerId: Id, color: string | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerFxOutline(current.document, layerId, color) },
      color === null
        ? translateActive('msg.layerFxOutlineOff')
        : translateActive('msg.layerFxOutlineColor', { color: color.toUpperCase() }),
    )
  }

  function handleToggleGroupMask(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { groupMask: value }) },
      value ? translateActive('msg.groupMaskOn') : translateActive('msg.groupMaskOff'),
    )
  }

  function handleChangeFxColorOverlay(layerId: Id, color: string | null): void {
    const current = historyRef.current.present
    commitDocument(
      {
        ...current,
        document: setLayerMetadata(current.document, layerId, { fxColorOverlay: color }),
      },
      color === null
        ? translateActive('msg.colorOverlayOff')
        : translateActive('msg.colorOverlayColor', { color: color.toUpperCase() }),
    )
  }

  function handleChangeFxPattern(layerId: Id, pattern: LayerPatternFx | null): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxPattern: pattern }) },
      pattern === null
        ? translateActive('msg.patternFxOff')
        : translateActive('msg.patternFxMode', { pattern }),
    )
  }

  function handleToggleFxAntiAlias(layerId: Id, value: boolean): void {
    const current = historyRef.current.present
    commitDocument(
      { ...current, document: setLayerMetadata(current.document, layerId, { fxAntiAlias: value }) },
      value ? translateActive('msg.layerAaOn') : translateActive('msg.layerAaOff'),
    )
  }

  function handleRasterizeLayerFx(layerId: Id): void {
    const current = historyRef.current.present
    const res = rasterizeLayerFxInDocument(current.document, layerId)
    if (res === null) {
      notify(translateActive('msg.noActiveFx'))
      return
    }
    commitDocument({ ...current, document: res }, translateActive('msg.rasterizedFxCommit'))
  }

  function handleConvertToTilemap(layerId: Id): void {
    const current = historyRef.current.present
    const res = convertRasterLayerToTilemap(current.document, layerId)
    if (res === null) {
      notify(translateActive('msg.baseLayerNoTilemap'))
      return
    }
    const tilesetId = res.document.layers[res.newLayerId]?.tilesetId
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      translateActive('msg.convertedToTilemap'),
    )
    // Classic tilemap layers paint on Sprite 2D with the Tile Brush Palette — not the
    // secondary Tileset/Tilemap editors. Keep the user in that classic flow.
    setTilesetOpen(true)
    afterConvertToTilemap?.({ newLayerId: res.newLayerId, tilesetId })
  }

  function handleUpdateReferenceConfig(layerId: Id, cfg: ReferenceLayerConfig): void {
    const current = historyRef.current.present
    commitDocument(
      {
        ...current,
        document: setLayerMetadata(current.document, layerId, { referenceConfig: cfg }),
      },
      translateActive('msg.updateRefTransform'),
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
      translateActive('msg.mergedLayerDown'),
    )
  }

  function handleMergeSelectedLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const merged = mergeSelectedLayers(current.document, layerIds)
    if (merged === null) return
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      translateActive('msg.mergedSelectedLayers'),
    )
  }

  function handleMergeGroup(groupId: Id): void {
    const current = historyRef.current.present
    const merged = mergeGroupInDocument(current.document, groupId)
    if (merged === null) return
    commitDocument(
      { document: merged.document, activeLayerId: merged.nextActiveLayerId },
      translateActive('msg.mergedGroup'),
    )
  }

  function handleGroupLayers(layerIds: readonly Id[]): void {
    const current = historyRef.current.present
    const groupName = `${translateActive('msg.layerPrefix.group')} ${Object.keys(current.document.layers).length + 1}`
    const res = groupLayersInDocument(current.document, layerIds, groupName)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.groupId },
      translateActive('msg.groupedLayersCommit'),
    )
  }

  function handleUngroupLayer(groupId: Id): void {
    const current = historyRef.current.present
    const res = ungroupLayerInDocument(current.document, groupId)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.nextActiveLayerId },
      translateActive('msg.ungroupedLayers'),
    )
  }

  function handleRasterizeLayer(layerId: Id): void {
    const current = historyRef.current.present
    const res = rasterizeLayerInDocument(current.document, layerId)
    if (res === null) return
    commitDocument(
      { document: res.document, activeLayerId: res.newLayerId },
      translateActive('msg.rasterizedLayerCommit'),
    )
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
        translateActive('msg.cutLayersCommit', { count: res.deletedCount }),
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
        celLayerCount(doc) + countLayerClipboardCelEntries(layerClipboard),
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
      translateActive('msg.pastedLayersCommit', { count: res.pastedLayerIds.length }),
    )
  }

  function handleToggleLinkActiveCel(): void {
    const current = historyRef.current.present
    const doc = current.document
    if (doc.frames.length < 2) return
    const cel = findActiveCel(current)
    if (cel === null) return
    if (cel.linkedFrom !== null) {
      commitDocument(
        { ...current, document: unlinkCel(doc, cel.id) },
        translateActive('msg.unlinkedCelCommit'),
      )
      return
    }
    const idx = doc.frames.findIndex((f) => f.id === doc.activeFrameId)
    const neighborFrame = doc.frames[idx > 0 ? idx - 1 : 1]
    if (neighborFrame === undefined) return
    const sourceCel = findCel(doc, current.activeLayerId, neighborFrame.id)
    if (sourceCel === null || sourceCel.id === cel.id) return
    if (celHasNonEmptyPixels(cel)) {
      const currentFrame = doc.frames[idx]
      const layerName =
        doc.layers[current.activeLayerId]?.name ?? translateActive('msg.layerPrefix.layer')
      setPendingLinkCelConfirm({
        celId: cel.id,
        sourceCelId: sourceCel.id,
        layerName,
        frameName: currentFrame?.name ?? '',
        sourceFrameName: neighborFrame.name,
      })
      return
    }
    commitDocument(
      {
        ...current,
        document: linkCel(doc, cel.id, { sourceCelId: sourceCel.id, confirmReplace: true }),
      },
      translateActive('msg.linkedCelToFrame', { frame: neighborFrame.name }),
    )
  }

  function confirmLinkActiveCel(): void {
    const pending = pendingLinkCelConfirm
    setPendingLinkCelConfirm(null)
    if (pending === null) return
    const current = historyRef.current.present
    const doc = current.document
    const cel = doc.cels[pending.celId]
    const sourceCel = doc.cels[pending.sourceCelId]
    if (cel === undefined || sourceCel === undefined || cel.id === sourceCel.id) return
    commitDocument(
      {
        ...current,
        document: linkCel(doc, cel.id, { sourceCelId: sourceCel.id, confirmReplace: true }),
      },
      translateActive('msg.linkedCelToFrame', { frame: pending.sourceFrameName }),
    )
  }

  function cancelLinkActiveCel(): void {
    setPendingLinkCelConfirm(null)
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
      anyHidden ? translateActive('msg.showAllLayers') : translateActive('msg.hideAllLayers'),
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
      anyUnlocked ? translateActive('msg.lockAllLayers') : translateActive('msg.unlockAllLayers'),
    )
  }

  function toggleLayerLinkOnDuplicate(layerId: Id): void {
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const nextVal = !(layer.linkOnDuplicate ?? false)
    commitDocument(
      { ...current, document: setLayerLinkOnDuplicate(current.document, layerId, nextVal) },
      nextVal ? translateActive('msg.linkCelsDupOn') : translateActive('msg.linkCelsDupOff'),
    )
  }

  const activeSurfaceHistoryRef = surfaceHistoryRef ?? historyRef
  const activeSurfaceWidth = surfaceWidth ?? width
  const activeSurfaceHeight = surfaceHeight ?? height
  const activeSurfaceCommit = commitSurfaceDocument ?? commitDocument

  function applyCelOperation(
    label: string,
    fn: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: {
      readonly clearOffCanvas?: boolean
      readonly commitOptions?: CommitDocumentOptions
    },
  ): boolean {
    const current = activeSurfaceHistoryRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      setStatus(translateActive('msg.layerLocked'))
      return false
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return false
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    fn(working, current.document)
    activeSurfaceCommit(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: options?.clearOffCanvas ? [] : preservedOffCanvas,
      }),
      label,
      options?.commitOptions,
    )
    return true
  }

  function handleApplyOutline(): void {
    const current = activeSurfaceHistoryRef.current.present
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
        activeSurfaceWidth,
        activeSurfaceHeight,
        hexToRgb(activeColor),
        activeAlpha,
      )
      if (!changed) {
        notify(translateActive('msg.noPixelsToOutline'))
        return
      }
      activeSurfaceCommit(
        syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: preservedOffCanvas,
        }),
        translateActive('msg.applied1pxOutline'),
      )
      return
    }
    const minPaletteIndex = isBaseLayer(current.document, current.activeLayerId) ? 0 : 1
    const res = resolveColorIndex(current.document, activeColor, minPaletteIndex)
    if (res === null) {
      notify(translateActive('msg.paletteFull'))
      return
    }
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(res.document, cel)
    const changed = applyOutlineToWorking(
      working,
      activeSurfaceWidth,
      activeSurfaceHeight,
      res.index,
      res.document.palette,
    )
    if (!changed) {
      notify(translateActive('msg.noPixelsToOutline'))
      return
    }
    activeSurfaceCommit(
      syncLinkedCelBuffer(res.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      translateActive('msg.applied1pxOutline'),
    )
  }

  function handleColorReplace(): void {
    const current = activeSurfaceHistoryRef.current.present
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
        activeSurfaceWidth,
        activeSurfaceHeight,
        fromRgb,
        toRgb,
        activeAlpha,
      )
      if (!changed) {
        notify(translateActive('msg.noHexPixels', { hex: previousColor.toUpperCase() }))
        return
      }
      activeSurfaceCommit(
        syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
          offsetX: 0,
          offsetY: 0,
          offCanvasPixels: preservedOffCanvas,
        }),
        translateActive('msg.replacedColorCommit', {
          from: previousColor.toUpperCase(),
          to: activeColor.toUpperCase(),
        }),
      )
      return
    }
    const minPaletteIndex = isBaseLayer(current.document, current.activeLayerId) ? 0 : 1
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const replaced = replaceIndexedHexColorInWorking(
      current.document,
      working,
      activeSurfaceWidth,
      activeSurfaceHeight,
      minPaletteIndex,
      previousColor,
      activeColor,
    )
    if (replaced.sameColor) return
    if (!replaced.changed) {
      notify(translateActive('msg.noHexPixels', { hex: previousColor.toUpperCase() }))
      return
    }
    activeSurfaceCommit(
      syncLinkedCelBuffer(replaced.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      translateActive('msg.replacedColorCommit', {
        from: previousColor.toUpperCase(),
        to: activeColor.toUpperCase(),
      }),
    )
  }

  function handleConvertColorMode(targetMode: PixelColorMode): void {
    const current = historyRef.current.present
    if (current.document.colorMode === targetMode) return
    const converted = convertDocumentColorMode(current.document, targetMode)
    commitDocument(
      { ...current, document: converted },
      translateActive('msg.convertedColorMode', {
        mode:
          targetMode === 'rgba8'
            ? translateActive('hud.newDoc.rgba')
            : translateActive('hud.newDoc.indexed'),
      }),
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
    pendingLinkCelConfirm,
    confirmLinkActiveCel,
    cancelLinkActiveCel,
    toggleAllVisibility,
    toggleAllLocked,
    toggleLayerLinkOnDuplicate,
    applyCelOperation,
    handleApplyOutline,
    handleColorReplace,
    handleConvertColorMode,
  }
}
