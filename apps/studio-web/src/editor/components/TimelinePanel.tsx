import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import {
  findCel,
  getAllFrameTags,
  type Id,
  type LayerKind,
  type LayerPatternFx,
  type MagicLayerConfig,
  type ProjectDocument,
  type ReferenceLayerConfig,
  type TagDirection,
  type TilemapLayerConfig,
} from '@pxlb/document'
import { formatDisplayIndex } from '../config/workspaceDefaults'
import { Icon } from '../icons'
import {
  flattenVisibleLayerTree,
  hasActiveLayerFx,
  isBaseLayer,
  isLayerEffectivelyLocked,
  LAYER_BLEND_MODES,
  renderLayerThumbnailRgba,
  type CelCoord,
  type LayerBlendMode,
} from '../model'
import {
  CelContextMenuPopover,
  DeleteLayersConfirmModal,
  FrameContextMenuPopover,
  FrameTagPopover,
  LayerContextMenuPopover,
  LayerPropertiesModal,
  NewLayerTypePopover,
} from './LayerDialogs'
import type { LayerPanelDockPosition } from './SettingsModal'

interface TimelinePanelProps {
  readonly open: boolean
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly activeTagId: Id | null
  readonly isPlaying: boolean
  readonly onionEnabled: boolean
  readonly canPasteLayers: boolean
  readonly canPasteFrames: boolean
  readonly canPasteCels: boolean
  readonly dockPosition?: LayerPanelDockPosition
  readonly layerOnly?: boolean
  readonly expandedWidth?: boolean
  readonly indicesStartAtZero?: boolean
  readonly dockHeight?: number
  readonly sideWidth?: number
  readonly onResizeHeight?: (height: number) => void
  readonly onResizeSideWidth?: (width: number) => void
  readonly onToggleOpen: () => void
  readonly onSelectLayer: (layerId: Id) => void
  readonly onToggleLayerVisibility: (layerIds: readonly Id[]) => void
  readonly onToggleLayerLocked: (layerIds: readonly Id[]) => void
  readonly onToggleLayerAlphaLock: (layerId: Id) => void
  readonly onToggleLayerLinkOnDuplicate: (layerId: Id) => void
  readonly onToggleGroupCollapsed: (groupId: Id) => void
  readonly onRenameLayer: (layerId: Id, name: string) => void
  readonly onChangeLayerOpacity: (layerId: Id, opacity: number) => void
  readonly onChangeLayerBlendMode: (layerId: Id, blend: LayerBlendMode) => void
  readonly onChangeLayerColorTag: (layerId: Id, colorTag: string | null) => void
  readonly onUpdateTilemapConfig: (layerId: Id, cfg: TilemapLayerConfig) => void
  readonly onUpdateMagicConfig: (layerId: Id, cfg: MagicLayerConfig) => void
  readonly onImportReference: (layerId: Id) => void
  readonly onToggleClippingMask?: (layerId: Id, value: boolean) => void
  readonly onToggleCroppingMask?: (layerId: Id, value: boolean) => void
  readonly onToggleGroupMask?: (layerId: Id, value: boolean) => void
  readonly onChangeFxOutline?: (layerId: Id, color: string | null) => void
  readonly onChangeFxColorOverlay?: (layerId: Id, color: string | null) => void
  readonly onChangeFxPattern?: (layerId: Id, pattern: LayerPatternFx | null) => void
  readonly onToggleFxAntiAlias?: (layerId: Id, value: boolean) => void
  readonly onRasterizeLayerFx?: (layerId: Id) => void
  readonly onConvertToTilemap?: (layerId: Id) => void
  readonly onUpdateReferenceConfig?: (layerId: Id, cfg: ReferenceLayerConfig) => void
  readonly onMoveLayer: (layerId: Id, direction: 1 | -1) => void
  readonly onReorderLayers: (
    layerIds: readonly Id[],
    targetParentId: Id | null,
    targetIndex: number,
  ) => void
  readonly onReorderFrame?: (frameId: Id, targetIndex: number) => void
  readonly onAddLayer: (kind?: LayerKind) => void
  readonly onDuplicateLayers: (layerIds: readonly Id[]) => void
  readonly onMergeLayerDown: (layerId: Id) => void
  readonly onMergeSelectedLayers: (layerIds: readonly Id[]) => void
  readonly onMergeGroup: (groupId: Id) => void
  readonly onGroupLayers: (layerIds: readonly Id[]) => void
  readonly onUngroupLayer: (groupId: Id) => void
  readonly onRasterizeLayer: (layerId: Id) => void
  readonly onCopyLayers: (layerIds: readonly Id[]) => void
  readonly onCutLayers: (layerIds: readonly Id[]) => void
  readonly onPasteLayers: () => void
  readonly onDeleteBaseAttempt: () => void
  readonly onDeleteLayers: (layerIds: readonly Id[]) => void
  readonly onToggleAllVisibility: () => void
  readonly onToggleAllLocked: () => void
  readonly onSelectFrame: (frameId: Id) => void
  readonly onAddFrames: (afterFrameIds: readonly Id[]) => void
  readonly canAddLayer: boolean
  readonly canAddFrame: boolean
  readonly onDuplicateFrames: (frameIds: readonly Id[]) => void
  readonly onDeleteFrames: (frameIds: readonly Id[]) => void
  readonly onCopyFrames: (frameIds: readonly Id[]) => void
  readonly onCutFrames: (frameIds: readonly Id[]) => void
  readonly onPasteFrames: (afterFrameId: Id) => void
  readonly onToggleLinkActiveCel: () => void
  readonly onChangeFrameDuration: (frameIds: readonly Id[], durationMs: number) => void
  readonly onTogglePlay: () => void
  readonly onStepFrame: (delta: -1 | 1 | 'first' | 'last') => void
  readonly onToggleOnion: () => void
  readonly onSelectTag: (tagId: Id | null) => void
  readonly onCreateFrameTag: (
    label: string,
    color: string,
    start: number,
    end: number,
    direction?: TagDirection,
    loopCount?: number,
  ) => void
  readonly onUpdateFrameTag: (
    tagId: Id,
    patch: {
      readonly label: string
      readonly color: string
      readonly start: number
      readonly end: number
      readonly direction?: TagDirection
      readonly loopCount?: number
    },
  ) => void
  readonly onDeleteFrameTag: (tagId: Id) => void
  readonly onChangeCelOpacity: (coords: readonly CelCoord[], opacity: number) => void
  readonly onChangeCelZIndex: (coords: readonly CelCoord[], zIndex: number | null) => void
  readonly onChangeCelCustomData: (coords: readonly CelCoord[], customData: string | null) => void
  readonly onShiftCels: (coords: readonly CelCoord[], delta: -1 | 1, swapping: boolean) => void
  readonly onLinkCels: (coords: readonly CelCoord[]) => void
  readonly onUnlinkCels: (coords: readonly CelCoord[]) => void
  readonly onCopyCels: (coords: readonly CelCoord[]) => void
  readonly onCutCels: (coords: readonly CelCoord[]) => void
  readonly onPasteCels: (coords: readonly CelCoord[]) => void
  readonly onDeleteCels: (coords: readonly CelCoord[]) => void
}

function celInfo(
  doc: ProjectDocument,
  layerId: Id,
  frameId: Id,
): {
  filled: boolean
  linked: boolean
  opacity: number
  hasZOverride: boolean
  hasCustomData: boolean
} {
  const layer = doc.layers[layerId]
  if (layer?.kind === 'group') {
    return { filled: false, linked: false, opacity: 100, hasZOverride: false, hasCustomData: false }
  }
  if (layer?.kind === 'reference') {
    const hasFrames = (layer.referenceConfig?.frames.length ?? 0) > 0
    return {
      filled: hasFrames,
      linked: true,
      opacity: 100,
      hasZOverride: false,
      hasCustomData: false,
    }
  }
  const cel = findCel(doc, layerId, frameId)
  if (cel === null) {
    return { filled: false, linked: false, opacity: 100, hasZOverride: false, hasCustomData: false }
  }
  const len = cel.buffer.data.length
  let filled = false
  for (let i = 0; i < len; i += 1) {
    if (cel.buffer.data.byteAt(i) !== 0) {
      filled = true
      break
    }
  }
  if (!filled && cel.offCanvasPixels) {
    filled = cel.offCanvasPixels.some((p) => p.value !== 0)
  }
  return {
    filled,
    linked: cel.linkedFrom !== null || layer?.kind === 'magic',
    opacity: cel.opacity,
    hasZOverride: cel.zIndexOverride !== null,
    hasCustomData: Boolean(cel.customData),
  }
}

function coordKey(c: CelCoord): string {
  return `${c.layerId}::${c.frameId}`
}

type DropTarget =
  | { readonly kind: 'copy' }
  | { readonly kind: 'cut' }
  | {
      readonly kind: 'row'
      readonly targetParentId: Id | null
      readonly targetIndex: number
      readonly visualRowId: Id
      readonly position: 'above' | 'below' | 'into'
    }

const FRAME_COL_PX = 32

let thumbSourceCanvas: HTMLCanvasElement | null = null

function LayerThumbnail({
  documentModel,
  layerId,
  visualIndex,
}: {
  readonly documentModel: ProjectDocument
  readonly layerId: Id
  readonly visualIndex: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const docW = Math.max(1, documentModel.canvas.width)
  const docH = Math.max(1, documentModel.canvas.height)
  const maxBox = 36
  const scale = Math.min(maxBox / docW, maxBox / docH)
  const displayW = Math.max(1, Math.round(docW * scale))
  const displayH = Math.max(1, Math.round(docH * scale))

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const rgba = renderLayerThumbnailRgba(documentModel, layerId, documentModel.activeFrameId)
    if (thumbSourceCanvas === null) {
      thumbSourceCanvas = document.createElement('canvas')
    }
    if (thumbSourceCanvas.width !== docW) thumbSourceCanvas.width = docW
    if (thumbSourceCanvas.height !== docH) thumbSourceCanvas.height = docH
    const srcCtx = thumbSourceCanvas.getContext('2d')
    if (srcCtx === null) return
    const imgData =
      rgba.buffer instanceof ArrayBuffer && rgba.length === docW * docH * 4
        ? new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, docW, docH)
        : new ImageData(new Uint8ClampedArray(rgba), docW, docH)
    srcCtx.putImageData(imgData, 0, 0)

    if (canvas.width !== displayW) canvas.width = displayW
    if (canvas.height !== displayH) canvas.height = displayH
    const dstCtx = canvas.getContext('2d')
    if (dstCtx === null) return
    dstCtx.clearRect(0, 0, displayW, displayH)
    dstCtx.imageSmoothingEnabled = false
    dstCtx.drawImage(thumbSourceCanvas, 0, 0, displayW, displayH)
  }, [documentModel, layerId, docW, docH, displayW, displayH])

  return (
    <span className="layer-thumb-wrap" aria-hidden="true">
      <canvas
        ref={canvasRef}
        className="layer-thumb-canvas"
        data-testid={`layer-thumb-${visualIndex}`}
        width={displayW}
        height={displayH}
      />
    </span>
  )
}

export function TimelinePanel({
  open,
  documentModel,
  activeLayerId,
  activeTagId,
  isPlaying,
  onionEnabled,
  canPasteLayers,
  canPasteFrames,
  canPasteCels,
  dockPosition = 'bottom',
  layerOnly = false,
  expandedWidth = false,
  indicesStartAtZero = false,
  dockHeight = 170,
  sideWidth = 296,
  onResizeHeight,
  onResizeSideWidth,
  onToggleOpen,
  onSelectLayer,
  onToggleLayerVisibility,
  onToggleLayerLocked,
  onToggleLayerAlphaLock,
  onToggleLayerLinkOnDuplicate,
  onToggleGroupCollapsed,
  onRenameLayer,
  onChangeLayerOpacity,
  onChangeLayerBlendMode,
  onChangeLayerColorTag,
  onUpdateTilemapConfig,
  onUpdateMagicConfig,
  onImportReference,
  onToggleClippingMask,
  onToggleCroppingMask,
  onToggleGroupMask,
  onChangeFxOutline,
  onChangeFxColorOverlay,
  onChangeFxPattern,
  onToggleFxAntiAlias,
  onRasterizeLayerFx,
  onConvertToTilemap,
  onUpdateReferenceConfig,
  onMoveLayer,
  onReorderLayers,
  onReorderFrame,
  onAddLayer,
  onDuplicateLayers,
  onMergeLayerDown,
  onMergeSelectedLayers,
  onMergeGroup,
  onGroupLayers,
  onUngroupLayer,
  onRasterizeLayer,
  onCopyLayers,
  onCutLayers,
  onPasteLayers,
  onDeleteBaseAttempt,
  onDeleteLayers,
  onToggleAllVisibility,
  onToggleAllLocked,
  onSelectFrame,
  onAddFrames,
  canAddLayer,
  canAddFrame,
  onDuplicateFrames,
  onDeleteFrames,
  onCopyFrames,
  onCutFrames,
  onPasteFrames,
  onToggleLinkActiveCel,
  onChangeFrameDuration,
  onTogglePlay,
  onStepFrame,
  onToggleOnion,
  onSelectTag,
  onCreateFrameTag,
  onUpdateFrameTag,
  onDeleteFrameTag,
  onChangeCelOpacity,
  onChangeCelZIndex,
  onChangeCelCustomData,
  onShiftCels,
  onLinkCels,
  onUnlinkCels,
  onCopyCels,
  onCutCels,
  onPasteCels,
  onDeleteCels,
}: TimelinePanelProps) {
  const [editingLayerId, setEditingLayerId] = useState<Id | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [multiSelect, setMultiSelect] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<Id>>(() => new Set([activeLayerId]))
  const [newTypeMenuOpen, setNewTypeMenuOpen] = useState(false)
  const [contextMenuOpen, setContextMenuOpen] = useState(false)
  const [propertiesLayerId, setPropertiesLayerId] = useState<Id | null>(null)
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<Id[] | null>(null)

  const [frameMultiSelect, setFrameMultiSelect] = useState(false)
  const [selectedFrameIds, setSelectedFrameIds] = useState<Set<Id>>(
    () => new Set([documentModel.activeFrameId]),
  )
  const [frameContextMenuOpen, setFrameContextMenuOpen] = useState(false)
  const [editingTagId, setEditingTagId] = useState<Id | null>(null)

  const [selectedCels, setSelectedCels] = useState<CelCoord[]>([
    { layerId: activeLayerId, frameId: documentModel.activeFrameId },
  ])
  const [celContextMenuOpen, setCelContextMenuOpen] = useState(false)

  const [draggingLayerIds, setDraggingLayerIds] = useState<Id[] | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)

  const [draggingFrameIds, setDraggingFrameIds] = useState<Id[] | null>(null)
  const [frameReorderDropIdx, setFrameReorderDropIdx] = useState<number | null>(null)
  const [draggingCels, setDraggingCels] = useState<CelCoord[] | null>(null)
  const [timelineDropTarget, setTimelineDropTarget] = useState<'copy' | 'cut' | null>(null)

  const lastFrameDragEndedAtRef = useRef(0)
  const heightResizeRef = useRef<{ startY: number; origHeight: number } | null>(null)
  const widthResizeRef = useRef<{ startX: number; origWidth: number } | null>(null)
  const rowDragRef = useRef<{
    pointerId: number
    layerId: Id
    dragIds: Id[]
    startX: number
    startY: number
    active: boolean
  } | null>(null)

  const frameDragRef = useRef<{
    pointerId: number
    frameId: Id
    frameIdx: number
    startX: number
    startY: number
    mode: 'pending' | 'range' | 'reorder' | 'drag-copy'
    dragIds: Id[]
    targetIdx: number
    didDrag: boolean
  } | null>(null)

  const celDragRef = useRef<{
    pointerId: number
    coord: CelCoord
    dragCoords: CelCoord[]
    startX: number
    startY: number
    active: boolean
    didDrag: boolean
  } | null>(null)

  const scrubRef = useRef<{
    pointerId: number
    startX: number
    startIdx: number
  } | null>(null)

  const layerListRef = useRef<HTMLDivElement | null>(null)
  const framesHeaderRef = useRef<HTMLDivElement | null>(null)
  const copyBoxRef = useRef<HTMLDivElement | null>(null)
  const cutBoxRef = useRef<HTMLDivElement | null>(null)
  const timelineCopyBoxRef = useRef<HTMLDivElement | null>(null)
  const timelineCutBoxRef = useRef<HTMLDivElement | null>(null)

  // Keep selected layer IDs synced with valid document layer IDs
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = [...prev].filter((id) => documentModel.layers[id] !== undefined)
      if (!multiSelect) {
        return new Set([activeLayerId])
      }
      if (valid.length === 0) return new Set([activeLayerId])
      return new Set(valid)
    })
  }, [activeLayerId, documentModel.layers, multiSelect])

  // Keep selected frame IDs synced with valid document frames
  useEffect(() => {
    if (documentModel.frames.length <= 1 && frameMultiSelect) {
      setFrameMultiSelect(false)
    }
    setSelectedFrameIds((prev) => {
      const validIds = new Set(documentModel.frames.map((f) => f.id))
      const valid = [...prev].filter((id) => validIds.has(id))
      if (!frameMultiSelect) {
        return new Set([documentModel.activeFrameId])
      }
      if (valid.length === 0) return new Set([documentModel.activeFrameId])
      return new Set(valid)
    })
  }, [documentModel.activeFrameId, documentModel.frames, frameMultiSelect])

  // Sync cel selection when multi-select mode or layer/frame selection changes
  useEffect(() => {
    if (!multiSelect && !frameMultiSelect) {
      setSelectedCels([{ layerId: activeLayerId, frameId: documentModel.activeFrameId }])
      return
    }
    const layerTargets = multiSelect
      ? [...selectedIds].filter((id) => documentModel.layers[id] !== undefined)
      : [activeLayerId]
    const frameTargets = frameMultiSelect
      ? documentModel.frames.filter((f) => selectedFrameIds.has(f.id)).map((f) => f.id)
      : [documentModel.activeFrameId]
    const next: CelCoord[] = []
    for (const layerId of layerTargets) {
      for (const frameId of frameTargets) {
        next.push({ layerId, frameId })
      }
    }
    setSelectedCels(
      next.length > 0 ? next : [{ layerId: activeLayerId, frameId: documentModel.activeFrameId }],
    )
  }, [
    multiSelect,
    frameMultiSelect,
    selectedIds,
    selectedFrameIds,
    activeLayerId,
    documentModel.activeFrameId,
    documentModel.layers,
    documentModel.frames,
  ])

  const flattenedRows = flattenVisibleLayerTree(documentModel)
  const activeFrameIndex = documentModel.frames.findIndex(
    (f) => f.id === documentModel.activeFrameId,
  )
  const activeFrame = documentModel.frames[activeFrameIndex]
  const activeLayer = documentModel.layers[activeLayerId]
  const activeCel = findCel(documentModel, activeLayerId, documentModel.activeFrameId)

  const allFrameTags = useMemo(() => getAllFrameTags(documentModel), [documentModel])
  const editingTag =
    editingTagId !== null ? allFrameTags.find((t) => t.id === editingTagId) : undefined

  const effectiveSelectedIds = multiSelect
    ? [...selectedIds].filter((id) => documentModel.layers[id] !== undefined)
    : [activeLayerId]

  const effectiveSelectedFrames = useMemo(() => {
    if (!frameMultiSelect) {
      return activeFrame !== undefined ? [activeFrame] : []
    }
    const picked = documentModel.frames.filter((f) => selectedFrameIds.has(f.id))
    return picked.length > 0 ? picked : activeFrame !== undefined ? [activeFrame] : []
  }, [frameMultiSelect, documentModel.frames, selectedFrameIds, activeFrame])

  const effectiveSelectedFrameIds = useMemo(
    () => effectiveSelectedFrames.map((f) => f.id),
    [effectiveSelectedFrames],
  )

  const selectedFrameIndices = useMemo(
    () =>
      effectiveSelectedFrames
        .map((f) => documentModel.frames.findIndex((df) => df.id === f.id))
        .filter((i) => i >= 0),
    [effectiveSelectedFrames, documentModel.frames],
  )
  const selectedFrameMinIdx =
    selectedFrameIndices.length > 0 ? Math.min(...selectedFrameIndices) : Math.max(0, activeFrameIndex)
  const selectedFrameMaxIdx =
    selectedFrameIndices.length > 0 ? Math.max(...selectedFrameIndices) : Math.max(0, activeFrameIndex)

  const allRootAndChildIds = Object.keys(documentModel.layers)
  const allSelected =
    allRootAndChildIds.length > 0 &&
    allRootAndChildIds.every((id) => selectedIds.has(id))

  const allFramesSelected =
    documentModel.frames.length > 0 &&
    documentModel.frames.every((f) => selectedFrameIds.has(f.id))

  const activeSiblings =
    activeLayer === undefined
      ? []
      : activeLayer.parentId === null
        ? documentModel.rootLayerIds
        : (documentModel.layers[activeLayer.parentId]?.children ?? [])
  const activeSiblingIdx = activeSiblings.indexOf(activeLayerId)
  const belowSibling =
    activeSiblingIdx > 0 ? documentModel.layers[activeSiblings[activeSiblingIdx - 1]!] : undefined
  const canMergeDown =
    activeLayer?.kind === 'raster' &&
    activeSiblingIdx > 0 &&
    belowSibling?.kind === 'raster' &&
    !isBaseLayer(documentModel, activeLayerId)

  const canMergeGroup =
    effectiveSelectedIds.length <= 1 &&
    activeLayer?.kind === 'group' &&
    activeLayer.children.length > 1

  const mergeableSelectedCount = effectiveSelectedIds.filter((id) => {
    const l = documentModel.layers[id]
    return l !== undefined && (l.kind === 'raster' || l.kind === 'tilemap')
  }).length

  const groupableSelectedIds = effectiveSelectedIds.filter((id) => {
    const l = documentModel.layers[id]
    return l !== undefined && !isBaseLayer(documentModel, id)
  })
  const canGroupSelected = groupableSelectedIds.length > 0

  const canUngroupTarget = activeLayer?.kind === 'group' && effectiveSelectedIds.length <= 1
  const canRasterizeTarget =
    effectiveSelectedIds.length <= 1 &&
    (activeLayer?.kind === 'reference' ||
      activeLayer?.kind === 'tilemap' ||
      activeLayer?.kind === 'magic')
  const canRasterizeFxTarget =
    effectiveSelectedIds.length <= 1 &&
    activeLayer !== undefined &&
    hasActiveLayerFx(activeLayer)

  const hasNonBaseSelection = effectiveSelectedIds.some(
    (id) => !isBaseLayer(documentModel, id),
  )

  const effectiveSelectedCels = useMemo(() => {
    const valid = selectedCels.filter(
      (c) =>
        documentModel.layers[c.layerId] !== undefined &&
        documentModel.frames.some((f) => f.id === c.frameId),
    )
    return valid.length > 0
      ? valid
      : [{ layerId: activeLayerId, frameId: documentModel.activeFrameId }]
  }, [selectedCels, documentModel.layers, documentModel.frames, activeLayerId, documentModel.activeFrameId])

  const selectedCelKeySet = useMemo(
    () => new Set(effectiveSelectedCels.map(coordKey)),
    [effectiveSelectedCels],
  )

  const primaryCelForMenu = useMemo(() => {
    const first = effectiveSelectedCels[0]
    if (first === undefined) return activeCel ?? undefined
    return (
      findCel(documentModel, first.layerId, first.frameId) ??
      activeCel ??
      undefined
    )
  }, [effectiveSelectedCels, documentModel, activeCel])

  const celFrameIndices = effectiveSelectedCels
    .map((c) => documentModel.frames.findIndex((f) => f.id === c.frameId))
    .filter((i) => i >= 0)
  const canShiftCelsLeft =
    documentModel.frames.length > 1 &&
    celFrameIndices.length > 0 &&
    Math.min(...celFrameIndices) > 0
  const canShiftCelsRight =
    documentModel.frames.length > 1 &&
    celFrameIndices.length > 0 &&
    Math.max(...celFrameIndices) < documentModel.frames.length - 1

  const canLinkCels =
    documentModel.frames.length >= 2 &&
    effectiveSelectedCels.some((c) => {
      const layer = documentModel.layers[c.layerId]
      return layer !== undefined && layer.kind !== 'group' && layer.kind !== 'reference'
    })
  const canUnlinkCels = effectiveSelectedCels.some((c) => {
    const cel = findCel(documentModel, c.layerId, c.frameId)
    return cel !== null && cel.linkedFrom !== null
  })

  function requestDeleteIds(ids: readonly Id[]): void {
    const deletable = ids.filter((id) => !isBaseLayer(documentModel, id))
    if (deletable.length === 0) {
      onDeleteBaseAttempt()
      return
    }
    setConfirmDeleteIds(deletable)
  }

  function computeDropTargetAt(clientX: number, clientY: number): DropTarget | null {
    const copyEl = copyBoxRef.current
    if (copyEl !== null) {
      const r = copyEl.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return { kind: 'copy' }
      }
    }
    const cutEl = cutBoxRef.current
    if (cutEl !== null) {
      const r = cutEl.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return { kind: 'cut' }
      }
    }

    const listEl = layerListRef.current
    if (listEl === null) return null
    const rowEls = [...listEl.querySelectorAll<HTMLElement>('[data-layer-id]')]
    for (const rowEl of rowEls) {
      const rect = rowEl.getBoundingClientRect()
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const targetId = rowEl.dataset.layerId ?? ''
        const targetLayer = documentModel.layers[targetId]
        if (targetLayer === undefined) continue
        const relY = (clientY - rect.top) / Math.max(1, rect.height)

        const dragIds = rowDragRef.current?.dragIds ?? []
        const isSelfOrDescendant = (candidateId: Id): boolean => {
          let cur: Id | null = candidateId
          let steps = 0
          while (cur !== null && steps < 64) {
            if (dragIds.includes(cur)) return true
            cur = documentModel.layers[cur]?.parentId ?? null
            steps += 1
          }
          return false
        }
        if (targetLayer.kind === 'group' && !isSelfOrDescendant(targetId) && relY > 0.25 && relY < 0.75) {
          return {
            kind: 'row',
            targetParentId: targetId,
            targetIndex: targetLayer.children.length,
            visualRowId: targetId,
            position: 'into',
          }
        }

        const isTopHalf = relY < 0.5
        if (targetLayer.parentId !== null) {
          const parent = documentModel.layers[targetLayer.parentId]
          const siblings = parent?.children ?? []
          const siblingIdx = siblings.indexOf(targetId)
          return {
            kind: 'row',
            targetParentId: targetLayer.parentId,
            targetIndex: Math.max(0, isTopHalf ? siblingIdx + 1 : siblingIdx),
            visualRowId: targetId,
            position: isTopHalf ? 'above' : 'below',
          }
        }

        const rootIdx = documentModel.rootLayerIds.indexOf(targetId)
        const insertIdx = Math.max(1, isTopHalf ? rootIdx + 1 : rootIdx)
        return {
          kind: 'row',
          targetParentId: null,
          targetIndex: insertIdx,
          visualRowId: targetId,
          position: isTopHalf ? 'above' : 'below',
        }
      }
    }
    return null
  }

  function computeTimelineDropboxAt(clientX: number, clientY: number): 'copy' | 'cut' | null {
    const copyEl = timelineCopyBoxRef.current
    if (copyEl !== null) {
      const r = copyEl.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return 'copy'
      }
    }
    const cutEl = timelineCutBoxRef.current
    if (cutEl !== null) {
      const r = cutEl.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return 'cut'
      }
    }
    return null
  }

  function handleGripPointerDown(event: ReactPointerEvent<HTMLElement>, layerId: Id): void {
    event.stopPropagation()
    if (isBaseLayer(documentModel, layerId)) return
    const dragIds =
      multiSelect && selectedIds.has(layerId)
        ? effectiveSelectedIds.filter((id) => !isBaseLayer(documentModel, id))
        : [layerId]
    if (dragIds.length === 0) return

    event.currentTarget.setPointerCapture(event.pointerId)
    rowDragRef.current = {
      pointerId: event.pointerId,
      layerId,
      dragIds,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    }
  }

  function handleGripPointerMove(event: ReactPointerEvent<HTMLElement>): void {
    const st = rowDragRef.current
    if (st === null || st.pointerId !== event.pointerId) return
    if (!st.active) {
      if (Math.hypot(event.clientX - st.startX, event.clientY - st.startY) < 6) return
      st.active = true
      setDraggingLayerIds(st.dragIds)
      setContextMenuOpen(false)
      setFrameContextMenuOpen(false)
      setCelContextMenuOpen(false)
    }
    setDropTarget(computeDropTargetAt(event.clientX, event.clientY))
  }

  function handleGripPointerUp(event: ReactPointerEvent<HTMLElement>): void {
    const st = rowDragRef.current
    rowDragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (st === null || !st.active) {
      setDraggingLayerIds(null)
      setDropTarget(null)
      return
    }
    const target = computeDropTargetAt(event.clientX, event.clientY) ?? dropTarget
    setDraggingLayerIds(null)
    setDropTarget(null)
    if (target === null) return

    if (target.kind === 'copy') {
      onCopyLayers(st.dragIds)
    } else if (target.kind === 'cut') {
      onCutLayers(st.dragIds)
    } else {
      onReorderLayers(st.dragIds, target.targetParentId, target.targetIndex)
    }
  }

  function handleFrameTabPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    frameId: Id,
    frameIdx: number,
  ): void {
    event.stopPropagation()
    const dragIds =
      frameMultiSelect && selectedFrameIds.has(frameId)
        ? effectiveSelectedFrameIds
        : [frameId]
    event.currentTarget.setPointerCapture(event.pointerId)
    frameDragRef.current = {
      pointerId: event.pointerId,
      frameId,
      frameIdx,
      startX: event.clientX,
      startY: event.clientY,
      mode: 'pending',
      dragIds,
      targetIdx: frameIdx,
      didDrag: false,
    }
  }

  function handleFrameTabPointerMove(event: ReactPointerEvent<HTMLButtonElement>): void {
    const st = frameDragRef.current
    if (st === null || st.pointerId !== event.pointerId) return
    const dx = event.clientX - st.startX
    const dy = event.clientY - st.startY
    if (st.mode === 'pending') {
      if (Math.hypot(dx, dy) < 8) return
      st.didDrag = true
      setFrameContextMenuOpen(false)
      setCelContextMenuOpen(false)
      setContextMenuOpen(false)
      if (frameMultiSelect && Math.abs(dx) >= Math.abs(dy) && Math.abs(dy) < 16) {
        st.mode = 'range'
      } else if (!frameMultiSelect && Math.abs(dx) >= Math.abs(dy) && Math.abs(dy) < 16 && onReorderFrame !== undefined) {
        st.mode = 'reorder'
        setDraggingFrameIds([st.frameId])
      } else {
        st.mode = 'drag-copy'
        setDraggingFrameIds(st.dragIds)
      }
    }

    if (st.mode === 'range') {
      const headerEl = framesHeaderRef.current
      if (headerEl !== null) {
        const rect = headerEl.getBoundingClientRect()
        const relX = event.clientX - rect.left + headerEl.scrollLeft
        const hoverIdx = Math.max(
          0,
          Math.min(documentModel.frames.length - 1, Math.floor(relX / FRAME_COL_PX)),
        )
        const minIdx = Math.min(st.frameIdx, hoverIdx)
        const maxIdx = Math.max(st.frameIdx, hoverIdx)
        const rangeIds = new Set<Id>()
        for (let i = minIdx; i <= maxIdx; i += 1) {
          const f = documentModel.frames[i]
          if (f !== undefined) rangeIds.add(f.id)
        }
        setSelectedFrameIds(rangeIds)
      }
    } else if (st.mode === 'reorder') {
      const headerEl = framesHeaderRef.current
      if (headerEl !== null) {
        const rect = headerEl.getBoundingClientRect()
        const relX = event.clientX - rect.left + headerEl.scrollLeft
        const hoverIdx = Math.max(
          0,
          Math.min(documentModel.frames.length - 1, Math.floor(relX / FRAME_COL_PX)),
        )
        st.targetIdx = hoverIdx
        setFrameReorderDropIdx(hoverIdx)
      }
    } else if (st.mode === 'drag-copy') {
      setTimelineDropTarget(computeTimelineDropboxAt(event.clientX, event.clientY))
    }
  }

  function handleFrameTabPointerUp(event: ReactPointerEvent<HTMLButtonElement>): void {
    const st = frameDragRef.current
    frameDragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (st === null || !st.didDrag) {
      setDraggingFrameIds(null)
      setFrameReorderDropIdx(null)
      setTimelineDropTarget(null)
      return
    }
    lastFrameDragEndedAtRef.current = performance.now()
    if (st.mode === 'range') {
      setFrameReorderDropIdx(null)
      setFrameContextMenuOpen(selectedFrameIds.size > 1)
      return
    }
    if (st.mode === 'reorder') {
      setDraggingFrameIds(null)
      setFrameReorderDropIdx(null)
      setTimelineDropTarget(null)
      if (st.targetIdx !== st.frameIdx) {
        onReorderFrame?.(st.frameId, st.targetIdx)
      }
      return
    }
    const drop = computeTimelineDropboxAt(event.clientX, event.clientY) ?? timelineDropTarget
    setDraggingFrameIds(null)
    setFrameReorderDropIdx(null)
    setTimelineDropTarget(null)
    if (drop === 'copy') {
      onCopyFrames(st.dragIds)
    } else if (drop === 'cut') {
      onCutFrames(st.dragIds)
    }
  }

  function handleCelPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    coord: CelCoord,
  ): void {
    event.stopPropagation()
    const key = coordKey(coord)
    const dragCoords =
      selectedCelKeySet.has(key) && effectiveSelectedCels.length > 1
        ? effectiveSelectedCels
        : [coord]
    event.currentTarget.setPointerCapture(event.pointerId)
    celDragRef.current = {
      pointerId: event.pointerId,
      coord,
      dragCoords,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      didDrag: false,
    }
  }

  function handleCelPointerMove(event: ReactPointerEvent<HTMLButtonElement>): void {
    const st = celDragRef.current
    if (st === null || st.pointerId !== event.pointerId) return
    if (!st.active) {
      if (Math.hypot(event.clientX - st.startX, event.clientY - st.startY) < 8) return
      st.active = true
      st.didDrag = true
      setDraggingCels(st.dragCoords)
      setCelContextMenuOpen(false)
      setFrameContextMenuOpen(false)
      setContextMenuOpen(false)
    }
    setTimelineDropTarget(computeTimelineDropboxAt(event.clientX, event.clientY))
  }

  function handleCelPointerUp(event: ReactPointerEvent<HTMLButtonElement>): void {
    const st = celDragRef.current
    celDragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (st === null || !st.active) {
      setDraggingCels(null)
      setTimelineDropTarget(null)
      return
    }
    const drop = computeTimelineDropboxAt(event.clientX, event.clientY) ?? timelineDropTarget
    setDraggingCels(null)
    setTimelineDropTarget(null)
    if (drop === 'copy') {
      onCopyCels(st.dragCoords)
    } else if (drop === 'cut') {
      onCutCels(st.dragCoords)
    }
  }

  const propertiesLayer =
    propertiesLayerId !== null ? documentModel.layers[propertiesLayerId] : undefined

  const showingTimelineDropboxes = draggingFrameIds !== null || draggingCels !== null

  return (
    <aside
      className={`layers-panel dock-panel ${dockPosition !== 'bottom' ? `dock-side dock-side-${dockPosition}` : ''} ${layerOnly ? 'layer-only' : ''} ${expandedWidth && dockPosition === 'bottom' ? 'expanded-width' : ''} ${open ? 'open' : ''}`}
      data-testid="layers-panel"
      data-dock-position={dockPosition}
      data-layer-only={layerOnly ? 'true' : 'false'}
      data-expanded-width={expandedWidth && dockPosition === 'bottom' ? 'true' : 'false'}
    >
      {dockPosition === 'bottom' && open && onResizeHeight !== undefined ? (
        <div
          className="dock-height-handle"
          data-testid="dock-height-handle"
          title="Drag to resize timeline & dock height (double-click to toggle size)"
          onPointerDown={(e) => {
            e.stopPropagation()
            const panelHeight =
              e.currentTarget.closest('.layers-panel')?.getBoundingClientRect().height ?? 0
            heightResizeRef.current = {
              startY: e.clientY,
              origHeight: panelHeight > 0 ? panelHeight : dockHeight,
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (heightResizeRef.current === null) return
            const delta = heightResizeRef.current.startY - e.clientY
            onResizeHeight(
              Math.max(130, Math.min(440, Math.round(heightResizeRef.current.origHeight + delta))),
            )
          }}
          onPointerUp={(e) => {
            heightResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            heightResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation()
            const currentHeight =
              e.currentTarget.closest('.layers-panel')?.getBoundingClientRect().height ?? dockHeight
            onResizeHeight(currentHeight >= 240 ? 170 : 280)
          }}
        >
          <span className="dock-grip-bar" aria-hidden="true" />
        </div>
      ) : null}

      {dockPosition !== 'bottom' && open && onResizeSideWidth !== undefined ? (
        <div
          className={`dock-width-handle dock-width-handle-${dockPosition}`}
          data-testid="dock-width-handle"
          title="Drag to resize layer panel width (double-click to toggle width)"
          onPointerDown={(e) => {
            e.stopPropagation()
            const panelWidth =
              e.currentTarget.closest('.layers-panel')?.getBoundingClientRect().width ?? 0
            widthResizeRef.current = {
              startX: e.clientX,
              origWidth: panelWidth > 0 ? panelWidth : sideWidth,
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (widthResizeRef.current === null) return
            const rawDelta = e.clientX - widthResizeRef.current.startX
            const delta = dockPosition === 'left' ? rawDelta : -rawDelta
            onResizeSideWidth(
              Math.max(220, Math.min(460, Math.round(widthResizeRef.current.origWidth + delta))),
            )
          }}
          onPointerUp={(e) => {
            widthResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            widthResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation()
            const currentWidth =
              e.currentTarget.closest('.layers-panel')?.getBoundingClientRect().width ?? sideWidth
            onResizeSideWidth(currentWidth >= 340 ? 296 : 380)
          }}
        />
      ) : null}

      <header
        className={`dock-head ${!open ? 'dock-head-collapsed' : ''}`}
        onClick={() => {
          if (!open) onToggleOpen()
        }}
      >
        <span>{layerOnly ? 'Layers' : 'Timeline & Layers'}</span>
        <span className="panel-count" data-testid="layer-count">
          {documentModel.rootLayerIds.length}
        </span>
        {!layerOnly ? (
          <span className="panel-subcount tabular" data-testid="timeline-frame-counter">
            F{formatDisplayIndex(Math.max(0, activeFrameIndex), indicesStartAtZero)}/
            {documentModel.frames.length}
          </span>
        ) : null}
        <button
          type="button"
          className="mini-button"
          data-testid="toggle-layers"
          aria-label="Toggle layers panel"
          aria-expanded={open}
          title={open ? 'Collapse layers panel' : 'Expand layers panel'}
          onClick={(e) => {
            e.stopPropagation()
            onToggleOpen()
          }}
        >
          <Icon name="chevron" />
        </button>
      </header>

      {open ? (
        <div className="timeline-shell" style={{ position: 'relative' }}>
          <div className="timeline-toolbar">
            <div className="timeline-toolbar-group" style={{ position: 'relative' }}>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-layer"
                title={canAddLayer ? 'Add regular layer' : 'Cel memory limit reached'}
                aria-label="Add layer"
                disabled={!canAddLayer}
                onClick={() => onAddLayer('raster')}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${newTypeMenuOpen ? 'active' : ''}`}
                data-testid="add-layer-types"
                title="Add Reference, Tilemap, Magic, or Group layer"
                aria-label="New layer types"
                onClick={() => setNewTypeMenuOpen((v) => !v)}
              >
                <Icon name="down" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-group"
                title={
                  effectiveSelectedIds.length > 1 && groupableSelectedIds.length > 0
                    ? 'Move selected layers into a new group'
                    : 'Add new empty layer group'
                }
                aria-label="New group"
                onClick={() => {
                  if (effectiveSelectedIds.length > 1 && groupableSelectedIds.length > 0) {
                    onGroupLayers(groupableSelectedIds)
                    setMultiSelect(false)
                    setContextMenuOpen(false)
                  } else {
                    onAddLayer('group')
                  }
                }}
              >
                <Icon name="folder-plus" />
              </button>

              <button
                type="button"
                className="mini-tool-btn"
                title="Duplicate selected layer(s)"
                aria-label="Duplicate layer"
                disabled={!canAddLayer}
                onClick={() => onDuplicateLayers(effectiveSelectedIds)}
              >
                <Icon name="duplicate" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="merge-layer-down"
                title={
                  effectiveSelectedIds.length > 1
                    ? 'Merge selected layers'
                    : canMergeGroup
                      ? 'Merge group children into 1 layer'
                      : 'Merge active layer down'
                }
                aria-label="Merge down"
                disabled={
                  effectiveSelectedIds.length > 1
                    ? mergeableSelectedCount < 2
                    : !canMergeDown && !canMergeGroup
                }
                onClick={() => {
                  if (effectiveSelectedIds.length > 1) {
                    onMergeSelectedLayers(effectiveSelectedIds)
                    setContextMenuOpen(false)
                  } else if (canMergeGroup) {
                    onMergeGroup(activeLayerId)
                  } else {
                    onMergeLayerDown(activeLayerId)
                  }
                }}
              >
                <Icon name="merge" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="delete-layer"
                title="Delete selected layer(s)"
                aria-label="Delete"
                onClick={() => requestDeleteIds(effectiveSelectedIds)}
              >
                <Icon name="trash" />
              </button>
              {canPasteLayers ? (
                <button
                  type="button"
                  className="mini-tool-btn accent"
                  data-testid="paste-layers"
                  title="Paste copied/cut layers"
                  aria-label="Paste layers"
                  onClick={onPasteLayers}
                >
                  <Icon name="paste" />
                </button>
              ) : null}

              {activeLayer !== undefined ? (
                <select
                  className="layer-blend-select"
                  data-testid="layer-blend-select"
                  aria-label="Active layer blend mode"
                  title="Blend mode"
                  value={activeLayer.blend}
                  onChange={(e) =>
                    onChangeLayerBlendMode(activeLayerId, e.target.value as LayerBlendMode)
                  }
                >
                  {LAYER_BLEND_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              ) : null}

              <button
                type="button"
                className={`mini-text-btn ${multiSelect ? 'active' : ''}`}
                data-testid="layer-multiselect-toggle"
                onClick={() => {
                  setMultiSelect((m) => {
                    const next = !m
                    setSelectedIds(new Set([activeLayerId]))
                    setContextMenuOpen(false)
                    return next
                  })
                }}
              >
                {multiSelect ? 'Done' : 'Select'}
              </button>

              {multiSelect ? (
                <label className="layer-select-all" title="Select / deselect all layers">
                  <input
                    type="checkbox"
                    data-testid="layer-select-all"
                    checked={allSelected}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const all = new Set(allRootAndChildIds)
                        setSelectedIds(all)
                        if (all.size > 1) setContextMenuOpen(true)
                      } else {
                        setSelectedIds(new Set([activeLayerId]))
                        setContextMenuOpen(false)
                      }
                    }}
                  />
                  <span>All</span>
                </label>
              ) : null}

              <button
                type="button"
                className="mini-tool-btn"
                title="Toggle all layers visibility"
                aria-label="Toggle all visibility"
                onClick={onToggleAllVisibility}
              >
                <Icon name="eye" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                title="Toggle all layers lock"
                aria-label="Toggle all lock"
                onClick={onToggleAllLocked}
              >
                <Icon name="lock" />
              </button>
            </div>

            {!layerOnly ? (
            <div className="timeline-toolbar-group frames-bar">
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="first-frame"
                title="First frame"
                aria-label="First frame"
                onClick={() => onStepFrame('first')}
              >
                <Icon name="first-frame" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="prev-frame"
                title="Previous frame"
                aria-label="Previous frame"
                onClick={() => onStepFrame(-1)}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${isPlaying ? 'active' : ''}`}
                data-testid="play-animation"
                title={isPlaying ? 'Pause animation' : 'Play animation'}
                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                onClick={onTogglePlay}
              >
                <Icon name={isPlaying ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="frame-scrub"
                title="Drag left or right to scrub through frames"
                aria-label="Scrub frames"
                style={{ cursor: 'ew-resize', touchAction: 'none' }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  scrubRef.current = {
                    pointerId: e.pointerId,
                    startX: e.clientX,
                    startIdx: Math.max(0, activeFrameIndex),
                  }
                }}
                onPointerMove={(e) => {
                  const st = scrubRef.current
                  if (st === null || st.pointerId !== e.pointerId || documentModel.frames.length <= 1) return
                  const stepDelta = Math.round((e.clientX - st.startX) / 18)
                  const targetIdx = Math.max(
                    0,
                    Math.min(documentModel.frames.length - 1, st.startIdx + stepDelta),
                  )
                  const targetFrame = documentModel.frames[targetIdx]
                  if (targetFrame !== undefined && targetFrame.id !== documentModel.activeFrameId) {
                    onSelectFrame(targetFrame.id)
                  }
                }}
                onPointerUp={(e) => {
                  scrubRef.current = null
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId)
                  }
                }}
              >
                <Icon name="scrub" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="next-frame"
                title="Next frame"
                aria-label="Next frame"
                onClick={() => onStepFrame(1)}
              >
                <Icon name="right" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="last-frame"
                title="Last frame"
                aria-label="Last frame"
                onClick={() => onStepFrame('last')}
              >
                <Icon name="last-frame" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${onionEnabled ? 'active' : ''}`}
                data-testid="toggle-onion"
                title="Toggle onion skin"
                aria-label="Toggle onion skin"
                onClick={onToggleOnion}
              >
                <Icon name="onion" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-frame"
                title={canAddFrame ? 'Add empty frame after selected frame(s)' : 'Cel memory limit reached'}
                aria-label="Add frame"
                disabled={!canAddFrame}
                onClick={() => onAddFrames(effectiveSelectedFrameIds)}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="duplicate-frame"
                title="Duplicate selected frame(s)"
                aria-label="Duplicate frame"
                disabled={!canAddFrame}
                onClick={() => onDuplicateFrames(effectiveSelectedFrameIds)}
              >
                <Icon name="duplicate" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${activeCel?.linkedFrom ? 'active' : ''}`}
                data-testid="link-cel"
                title={
                  activeCel?.linkedFrom
                    ? 'Unlink active cel from source'
                    : 'Link active cel to previous frame'
                }
                aria-label={activeCel?.linkedFrom ? 'Unlink cel' : 'Link cel'}
                disabled={documentModel.frames.length < 2 || activeCel === null}
                onClick={onToggleLinkActiveCel}
              >
                <Icon name={activeCel?.linkedFrom ? 'unlink' : 'link'} />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="delete-frame"
                title="Delete selected frame(s)"
                aria-label="Delete frame"
                disabled={documentModel.frames.length <= 1}
                onClick={() => onDeleteFrames(effectiveSelectedFrameIds)}
              >
                <Icon name="trash" />
              </button>

              {canPasteFrames ? (
                <button
                  type="button"
                  className="mini-tool-btn accent"
                  data-testid="paste-frames"
                  title="Paste copied/cut frame(s)"
                  aria-label="Paste frames"
                  onClick={() => onPasteFrames(documentModel.activeFrameId)}
                >
                  <Icon name="paste" />
                </button>
              ) : null}

              {canPasteCels ? (
                <button
                  type="button"
                  className="mini-tool-btn accent"
                  data-testid="paste-cels"
                  title="Paste copied/cut cel(s)"
                  aria-label="Paste cels"
                  onClick={() => onPasteCels(effectiveSelectedCels)}
                >
                  <Icon name="paste" />
                </button>
              ) : null}

              {documentModel.frames.length > 1 ? (
                <div className="frame-multiselect-group">
                  <button
                    type="button"
                    className={`mini-text-btn ${frameMultiSelect ? 'active' : ''}`}
                    data-testid="frame-multiselect-toggle"
                    onClick={() => {
                      setFrameMultiSelect((m) => {
                        const next = !m
                        setSelectedFrameIds(new Set([documentModel.activeFrameId]))
                        setFrameContextMenuOpen(false)
                        return next
                      })
                    }}
                  >
                    {frameMultiSelect ? 'Done' : 'Select'}
                  </button>
                  {frameMultiSelect ? (
                    <label className="layer-select-all" title="Select / deselect all frames">
                      <input
                        type="checkbox"
                        data-testid="frame-select-all"
                        checked={allFramesSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const all = new Set(documentModel.frames.map((f) => f.id))
                            setSelectedFrameIds(all)
                            if (all.size > 1) setFrameContextMenuOpen(true)
                          } else {
                            setSelectedFrameIds(new Set([documentModel.activeFrameId]))
                            setFrameContextMenuOpen(false)
                          }
                        }}
                      />
                      <span>All</span>
                    </label>
                  ) : null}
                </div>
              ) : null}

              {activeFrame !== undefined ? (
                <label className="frame-duration-label" title="Frame duration (ms)">
                  <input
                    type="number"
                    min={20}
                    max={5000}
                    step={10}
                    aria-label="Frame duration ms"
                    value={activeFrame.durationMs}
                    onChange={(e) =>
                      onChangeFrameDuration(
                        effectiveSelectedFrameIds,
                        Math.max(20, Math.min(5000, Number(e.target.value) || 100)),
                      )
                    }
                  />
                  <span>ms</span>
                </label>
              ) : null}
            </div>
            ) : null}
          </div>

          <div className="timeline-matrix">
            <div className="layer-column" style={{ position: 'relative' }}>
              <div className="matrix-header-cell">
                <span>Layers</span>
                {draggingLayerIds !== null ? (
                  <div className="layer-drag-dropboxes">
                    <div
                      ref={copyBoxRef}
                      data-testid="layer-drop-copy"
                      className={`layer-dropbox copy ${dropTarget?.kind === 'copy' ? 'over' : ''}`}
                    >
                      <Icon name="duplicate" />
                      <span>Copy</span>
                    </div>
                    <div
                      ref={cutBoxRef}
                      data-testid="layer-drop-cut"
                      className={`layer-dropbox cut ${dropTarget?.kind === 'cut' ? 'over' : ''}`}
                    >
                      <Icon name="cut" />
                      <span>Cut</span>
                    </div>
                  </div>
                ) : null}
              </div>

              <div ref={layerListRef} className="layer-list">
                {flattenedRows.map((row, visualIndex) => {
                  const layerId = row.layerId
                  const layer = documentModel.layers[layerId]
                  if (layer === undefined) return null
                  const siblings =
                    layer.parentId === null
                      ? documentModel.rootLayerIds
                      : (documentModel.layers[layer.parentId]?.children ?? [])
                  const siblingIndex = siblings.indexOf(layerId)
                  const active = layerId === activeLayerId
                  const selected = selectedIds.has(layerId)
                  const base = isBaseLayer(documentModel, layerId)
                  const inheritedLocked = isLayerEffectivelyLocked(documentModel, layerId)
                  const isBeingDragged = draggingLayerIds?.includes(layerId) ?? false
                  const dropClass =
                    dropTarget?.kind === 'row' && dropTarget.visualRowId === layerId
                      ? `drop-${dropTarget.position}`
                      : ''
                  const rowStyle: CSSProperties | undefined =
                    layer.colorTag != null || row.depth > 0
                      ? ({
                          ...(layer.colorTag != null ? { '--row-tag-color': layer.colorTag } : {}),
                          ...(row.depth > 0 ? { paddingLeft: `${8 + row.depth * 14}px` } : {}),
                        } as CSSProperties)
                      : undefined
                  const supportsAutoLink =
                    layer.kind === 'raster' || layer.kind === 'tilemap' || layer.kind === 'magic'
                  const activeFx = hasActiveLayerFx(layer)

                  return (
                    <div
                      key={layerId}
                      data-layer-id={layerId}
                      style={rowStyle}
                      className={`layer-row ${layerOnly ? 'layer-only-row' : ''} ${!layer.visible ? 'layer-hidden' : ''} ${active ? 'active' : ''} ${multiSelect && selected ? 'multi-selected' : ''} ${row.depth > 0 ? 'child-row' : ''} ${layer.colorTag != null ? 'has-color-tag' : ''} ${isBeingDragged ? 'dragging-row' : ''} ${dropClass}`}
                      data-testid={`layer-row-${visualIndex}`}
                      onClick={() => {
                        setFrameContextMenuOpen(false)
                        setCelContextMenuOpen(false)
                        if (multiSelect) {
                          setSelectedIds((prev) => {
                            const next = new Set(prev)
                            if (next.has(layerId)) next.delete(layerId)
                            else next.add(layerId)
                            setContextMenuOpen(next.size > 1)
                            return next
                          })
                          onSelectLayer(layerId)
                          return
                        }
                        if (active) {
                          setContextMenuOpen((o) => !o)
                        } else {
                          setContextMenuOpen(false)
                          onSelectLayer(layerId)
                        }
                      }}
                    >
                      {!base ? (
                        <span
                          className="layer-drag-grip"
                          title="Drag to reorder, or drop onto Copy / Cut"
                          onPointerDown={(e) => handleGripPointerDown(e, layerId)}
                          onPointerMove={handleGripPointerMove}
                          onPointerUp={handleGripPointerUp}
                          onPointerCancel={handleGripPointerUp}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Icon name="grip" />
                        </span>
                      ) : (
                        <span className="layer-drag-grip base-spacer" aria-hidden="true" />
                      )}

                      {multiSelect ? (
                        <input
                          type="checkbox"
                          className="layer-row-check"
                          checked={selected}
                          aria-label={`Select ${layer.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={() => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev)
                              if (next.has(layerId)) next.delete(layerId)
                              else next.add(layerId)
                              setContextMenuOpen(next.size > 1)
                              return next
                            })
                          }}
                        />
                      ) : null}

                      {layer.kind === 'group' ? (
                        <button
                          type="button"
                          className="layer-flag"
                          aria-label={`${layer.collapsed ? 'Expand' : 'Collapse'} ${layer.name}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            onToggleGroupCollapsed(layerId)
                          }}
                        >
                          <Icon name={layer.collapsed ? 'right' : 'down'} />
                        </button>
                      ) : null}

                      {layer.kind !== 'raster' ? (
                        <span className="layer-kind-icon" title={`${layer.kind} layer`}>
                          <Icon
                            name={
                              layer.kind === 'group'
                                ? 'folder'
                                : layer.kind === 'reference'
                                  ? 'image'
                                  : layer.kind === 'tilemap'
                                    ? 'tiles'
                                    : 'magic'
                            }
                          />
                        </span>
                      ) : null}

                      <button
                        type="button"
                        className="layer-visibility"
                        data-testid={`layer-visibility-${visualIndex}`}
                        aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          const targets =
                            selectedIds.has(layerId) && selectedIds.size > 1
                              ? effectiveSelectedIds
                              : [layerId]
                          onToggleLayerVisibility(targets)
                        }}
                      >
                        <Icon name={layer.visible ? 'eye' : 'eye-off'} />
                      </button>

                      <button
                        type="button"
                        className={`layer-flag ${inheritedLocked ? 'active' : ''}`}
                        aria-label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`}
                        title={
                          inheritedLocked && !layer.locked
                            ? 'Locked by parent group'
                            : layer.locked
                              ? 'Unlock layer'
                              : 'Lock layer'
                        }
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          const targets =
                            selectedIds.has(layerId) && selectedIds.size > 1
                              ? effectiveSelectedIds
                              : [layerId]
                          onToggleLayerLocked(targets)
                        }}
                      >
                        <Icon name={inheritedLocked ? 'lock' : 'unlock'} />
                      </button>

                      {supportsAutoLink ? (
                        <button
                          type="button"
                          className={`layer-flag ${!base && layer.alphaLock ? 'active' : ''} ${base ? 'disabled-flag' : ''}`}
                          aria-label={base ? 'Alpha lock unavailable on base layer' : `Alpha lock ${layer.name}`}
                          title={
                            base
                              ? 'Alpha lock is disabled on Paper Base layer'
                              : 'Alpha lock (preserve transparent pixels)'
                          }
                          disabled={base}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            if (!base) onToggleLayerAlphaLock(layerId)
                          }}
                        >
                          <Icon name="alpha-lock" />
                        </button>
                      ) : null}

                      {supportsAutoLink && !layerOnly ? (
                        <button
                          type="button"
                          className={`layer-autolink-btn ${layer.linkOnDuplicate ? 'active' : ''}`}
                          data-testid={`layer-autolink-${visualIndex}`}
                          aria-label={`Link cels on duplicate for ${layer.name}`}
                          aria-pressed={Boolean(layer.linkOnDuplicate)}
                          title={
                            layer.linkOnDuplicate
                              ? 'Auto-link new cels when duplicating frame (ON)'
                              : 'Auto-link new cels when duplicating frame (OFF)'
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            onToggleLayerLinkOnDuplicate(layerId)
                          }}
                        >
                          {layer.linkOnDuplicate ? (
                            <span className="autolink-connected" aria-hidden="true" />
                          ) : (
                            <span className="autolink-dots" aria-hidden="true" />
                          )}
                        </button>
                      ) : null}

                      {layerOnly ? (
                        <LayerThumbnail
                          documentModel={documentModel}
                          layerId={layerId}
                          visualIndex={visualIndex}
                        />
                      ) : null}

                      <div className="layer-info">
                        {editingLayerId === layerId ? (
                          <input
                            type="text"
                            className="layer-rename-input"
                            autoFocus
                            value={nameDraft}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onBlur={() => {
                              if (nameDraft.trim()) onRenameLayer(layerId, nameDraft.trim())
                              setEditingLayerId(null)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (nameDraft.trim()) onRenameLayer(layerId, nameDraft.trim())
                                setEditingLayerId(null)
                              } else if (e.key === 'Escape') {
                                setEditingLayerId(null)
                              }
                            }}
                          />
                        ) : (
                          <span
                            className="layer-name"
                            title="Double-click to rename · Tap active row for menu"
                            onDoubleClick={(e) => {
                              e.stopPropagation()
                              setEditingLayerId(layerId)
                              setNameDraft(layer.name)
                            }}
                          >
                            {layer.name}
                          </span>
                        )}
                        {layer.croppingMask ? (
                          <span
                            className="layer-mask-badge cropping"
                            data-testid={`layer-mask-badge-${visualIndex}`}
                            title="Cropping Mask (alpha-only crop to layer below)"
                          >
                            CROP
                          </span>
                        ) : layer.clippingMask ? (
                          <span
                            className="layer-mask-badge clipping"
                            data-testid={`layer-mask-badge-${visualIndex}`}
                            title="Clipping Mask (clipped to layer below)"
                          >
                            CLIP
                          </span>
                        ) : layer.kind === 'group' && layer.groupMask ? (
                          <span
                            className="layer-mask-badge group-mask"
                            data-testid={`layer-mask-badge-${visualIndex}`}
                            title="Group as Mask"
                          >
                            MASK
                          </span>
                        ) : null}
                        {layerOnly ? (
                          <span className="layer-only-meta" data-testid={`layer-only-meta-${visualIndex}`}>
                            {layer.blend} · {layer.opacity}%
                            {!base && layer.alphaLock ? ' · α' : ''}
                            {activeFx ? ' · FX' : ''}
                          </span>
                        ) : null}
                      </div>

                      <div className="layer-order">
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`layer-up-${visualIndex}`}
                          aria-label={`Move ${layer.name} up`}
                          disabled={base || siblingIndex >= siblings.length - 1}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            onMoveLayer(layerId, 1)
                          }}
                        >
                          <Icon name="up" />
                        </button>
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`layer-down-${visualIndex}`}
                          aria-label={`Move ${layer.name} down`}
                          disabled={
                            base ||
                            (layer.parentId === null ? siblingIndex <= 1 : siblingIndex <= 0)
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            onMoveLayer(layerId, -1)
                          }}
                        >
                          <Icon name="down" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {!layerOnly ? (
            <div className="frames-column">
              {showingTimelineDropboxes ? (
                <div className="frames-drag-dropboxes">
                  <div
                    ref={timelineCopyBoxRef}
                    data-testid={draggingFrameIds !== null ? 'frame-drop-copy' : 'cel-drop-copy'}
                    className={`layer-dropbox copy ${timelineDropTarget === 'copy' ? 'over' : ''}`}
                  >
                    <Icon name="duplicate" />
                    <span>Copy {draggingFrameIds !== null ? 'Frame' : 'Cel'}</span>
                  </div>
                  <div
                    ref={timelineCutBoxRef}
                    data-testid={draggingFrameIds !== null ? 'frame-drop-cut' : 'cel-drop-cut'}
                    className={`layer-dropbox cut ${timelineDropTarget === 'cut' ? 'over' : ''}`}
                  >
                    <Icon name="cut" />
                    <span>Cut {draggingFrameIds !== null ? 'Frame' : 'Cel'}</span>
                  </div>
                </div>
              ) : null}

              {allFrameTags.length > 0 ? (
                <div
                  className="frame-tags-strip"
                  style={{ minWidth: `${documentModel.frames.length * FRAME_COL_PX}px` }}
                >
                  {allFrameTags.map((tag) => {
                    const isActiveTag = activeTagId === tag.id
                    const spanCols = Math.max(1, tag.end - tag.start + 1)
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        data-testid={`frame-tag-${tag.id}`}
                        className={`frame-tag-pill ${isActiveTag ? 'active' : ''}`}
                        style={{
                          left: `${tag.start * FRAME_COL_PX}px`,
                          width: `${spanCols * FRAME_COL_PX - 2}px`,
                          backgroundColor: tag.color,
                        }}
                        title={`${tag.label} (Frames ${formatDisplayIndex(tag.start, indicesStartAtZero)}-${formatDisplayIndex(tag.end, indicesStartAtZero)}) · Tap to loop, tap again to edit`}
                        onClick={() => {
                          if (isActiveTag) {
                            setEditingTagId(tag.id)
                          } else {
                            onSelectTag(tag.id)
                          }
                        }}
                      >
                        {tag.label}
                      </button>
                    )
                  })}
                </div>
              ) : null}

              <div ref={framesHeaderRef} className="frames-header-row">
                {documentModel.frames.map((frame, fIdx) => {
                  const isActiveFrame = frame.id === documentModel.activeFrameId
                  const isMultiSelected = frameMultiSelect && selectedFrameIds.has(frame.id)
                  const isBeingDragged = draggingFrameIds?.includes(frame.id) ?? false
                  const isReorderTarget = frameReorderDropIdx === fIdx
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      data-testid={`frame-tab-${fIdx}`}
                      className={`frame-num-btn ${isActiveFrame ? 'active' : ''} ${isMultiSelected ? 'multi-selected' : ''} ${isBeingDragged ? 'dragging-row' : ''} ${isReorderTarget ? 'drop-reorder' : ''}`}
                      onPointerDown={(e) => handleFrameTabPointerDown(e, frame.id, fIdx)}
                      onPointerMove={handleFrameTabPointerMove}
                      onPointerUp={handleFrameTabPointerUp}
                      onPointerCancel={handleFrameTabPointerUp}
                      onClick={() => {
                        if (
                          frameDragRef.current?.didDrag ||
                          performance.now() - lastFrameDragEndedAtRef.current < 80
                        ) {
                          return
                        }
                        setContextMenuOpen(false)
                        setCelContextMenuOpen(false)
                        if (frameMultiSelect) {
                          setSelectedFrameIds((prev) => {
                            const next = new Set(prev)
                            if (next.has(frame.id)) {
                              if (next.size > 1) next.delete(frame.id)
                            } else {
                              next.add(frame.id)
                            }
                            setFrameContextMenuOpen(next.size > 1)
                            return next
                          })
                          onSelectFrame(frame.id)
                          return
                        }
                        if (isActiveFrame) {
                          setFrameContextMenuOpen((o) => !o)
                        } else {
                          setFrameContextMenuOpen(false)
                          onSelectFrame(frame.id)
                        }
                      }}
                    >
                      {formatDisplayIndex(fIdx, indicesStartAtZero)}
                    </button>
                  )
                })}
              </div>

              <div className="cel-rows">
                {flattenedRows.map((row, visualIndex) => (
                  <div key={row.layerId} className="cel-row">
                    {documentModel.frames.map((frame, fIdx) => {
                      const info = celInfo(documentModel, row.layerId, frame.id)
                      const isCurrent =
                        row.layerId === activeLayerId && frame.id === documentModel.activeFrameId
                      const coord: CelCoord = { layerId: row.layerId, frameId: frame.id }
                      const isMultiCel =
                        (multiSelect || frameMultiSelect) && selectedCelKeySet.has(coordKey(coord))
                      return (
                        <button
                          key={frame.id}
                          type="button"
                          data-testid={`cel-cell-${visualIndex}-${fIdx}`}
                          className={`cel-cell ${isCurrent ? 'active' : ''} ${isMultiCel ? 'multi-selected' : ''} ${info.filled ? 'filled' : ''} ${info.opacity < 100 ? 'cel-opacity-tint' : ''}`}
                          aria-label={`Cel ${documentModel.layers[row.layerId]?.name ?? ''} ${frame.name}`}
                          onPointerDown={(e) => handleCelPointerDown(e, coord)}
                          onPointerMove={handleCelPointerMove}
                          onPointerUp={handleCelPointerUp}
                          onPointerCancel={handleCelPointerUp}
                          onClick={() => {
                            if (celDragRef.current?.didDrag) return
                            setContextMenuOpen(false)
                            setFrameContextMenuOpen(false)
                            if (multiSelect || frameMultiSelect) {
                              setSelectedCels((prev) => {
                                const key = coordKey(coord)
                                const exists = prev.some((c) => coordKey(c) === key)
                                const next = exists
                                  ? prev.length > 1
                                    ? prev.filter((c) => coordKey(c) !== key)
                                    : prev
                                  : [...prev, coord]
                                setCelContextMenuOpen(next.length > 1)
                                return next
                              })
                              onSelectLayer(row.layerId)
                              onSelectFrame(frame.id)
                              return
                            }
                            if (isCurrent) {
                              setCelContextMenuOpen((o) => !o)
                            } else {
                              setCelContextMenuOpen(false)
                              onSelectLayer(row.layerId)
                              onSelectFrame(frame.id)
                            }
                          }}
                        >
                          {info.hasZOverride || info.hasCustomData ? (
                            <span className="cel-badges" aria-hidden="true">
                              {info.hasZOverride ? <span className="cel-z-badge">z</span> : null}
                              {info.hasCustomData ? (
                                <span className="cel-doc-badge">
                                  <Icon name="doc" />
                                </span>
                              ) : null}
                            </span>
                          ) : null}
                          <span className="cel-dot">
                            {info.linked ? '◇' : info.filled ? '●' : '○'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
            ) : null}
          </div>

          {!layerOnly ? (
            <>
              <FrameContextMenuPopover
                open={frameContextMenuOpen}
                selectedFrames={effectiveSelectedFrames}
                selectedMinIndex={selectedFrameMinIdx}
                selectedMaxIndex={selectedFrameMaxIdx}
                totalFrames={documentModel.frames.length}
                indicesStartAtZero={indicesStartAtZero}
                canPasteFrames={canPasteFrames}
                onChangeDuration={onChangeFrameDuration}
                onDuplicate={() => onDuplicateFrames(effectiveSelectedFrameIds)}
                onCopy={() => onCopyFrames(effectiveSelectedFrameIds)}
                onCut={() => onCutFrames(effectiveSelectedFrameIds)}
                onPaste={() => onPasteFrames(documentModel.activeFrameId)}
                onDelete={() => onDeleteFrames(effectiveSelectedFrameIds)}
                onCreateTag={onCreateFrameTag}
                onClose={() => setFrameContextMenuOpen(false)}
              />

              <FrameTagPopover
                tag={editingTag}
                frameCount={documentModel.frames.length}
                indicesStartAtZero={indicesStartAtZero}
                onUpdateTag={onUpdateFrameTag}
                onDeleteTag={(tagId) => {
                  onDeleteFrameTag(tagId)
                  if (activeTagId === tagId) onSelectTag(null)
                }}
                onClose={() => setEditingTagId(null)}
              />

              <CelContextMenuPopover
                open={celContextMenuOpen}
                primaryCel={primaryCelForMenu}
                selectedCount={effectiveSelectedCels.length}
                canShiftLeft={canShiftCelsLeft}
                canShiftRight={canShiftCelsRight}
                canLink={canLinkCels}
                canUnlink={canUnlinkCels}
                canPasteCels={canPasteCels}
                onChangeCelOpacity={(opacity) => onChangeCelOpacity(effectiveSelectedCels, opacity)}
                onChangeCelZIndex={(zIndex) => onChangeCelZIndex(effectiveSelectedCels, zIndex)}
                onChangeCelCustomData={(data) => onChangeCelCustomData(effectiveSelectedCels, data)}
                onShiftCels={(delta, swapping) => onShiftCels(effectiveSelectedCels, delta, swapping)}
                onLinkCels={() => onLinkCels(effectiveSelectedCels)}
                onUnlinkCels={() => onUnlinkCels(effectiveSelectedCels)}
                onCopyCels={() => onCopyCels(effectiveSelectedCels)}
                onCutCels={() => onCutCels(effectiveSelectedCels)}
                onPasteCels={() => onPasteCels(effectiveSelectedCels)}
                onDeleteCels={() => onDeleteCels(effectiveSelectedCels)}
                onClose={() => setCelContextMenuOpen(false)}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {open ? (
        <>
          <NewLayerTypePopover
            open={newTypeMenuOpen}
            celLayerBlocked={!canAddLayer}
            onCreateKind={(kind) => {
              if (kind === 'group' && effectiveSelectedIds.length > 1 && groupableSelectedIds.length > 0) {
                onGroupLayers(groupableSelectedIds)
                setMultiSelect(false)
                setContextMenuOpen(false)
              } else {
                onAddLayer(kind)
              }
            }}
            onClose={() => setNewTypeMenuOpen(false)}
          />
          <LayerContextMenuPopover
            open={contextMenuOpen}
            targetLayer={activeLayer}
            selectedCount={effectiveSelectedIds.length}
            canMergeDown={canMergeDown}
            canMergeSelected={mergeableSelectedCount >= 2}
            canMergeGroup={canMergeGroup}
            canGroup={canGroupSelected}
            canUngroup={canUngroupTarget}
            canRasterize={canRasterizeTarget}
            canRasterizeFx={canRasterizeFxTarget}
            canPaste={canPasteLayers}
            hasNonBaseSelection={hasNonBaseSelection}
            onOpenProperties={() => setPropertiesLayerId(activeLayerId)}
            onDuplicate={() => onDuplicateLayers(effectiveSelectedIds)}
            onMergeDown={() => onMergeLayerDown(activeLayerId)}
            onMergeSelected={() => onMergeSelectedLayers(effectiveSelectedIds)}
            onMergeGroup={() => onMergeGroup(activeLayerId)}
            onGroup={() => {
              onGroupLayers(groupableSelectedIds)
              setMultiSelect(false)
            }}
            onUngroup={() => onUngroupLayer(activeLayerId)}
            onRasterize={() => onRasterizeLayer(activeLayerId)}
            {...(onRasterizeLayerFx !== undefined
              ? { onRasterizeFx: () => onRasterizeLayerFx(activeLayerId) }
              : {})}
            {...(onToggleCroppingMask !== undefined
              ? { onToggleCroppingMask: (value: boolean) => onToggleCroppingMask(activeLayerId, value) }
              : {})}
            onCopy={() => onCopyLayers(effectiveSelectedIds)}
            onCut={() => onCutLayers(effectiveSelectedIds)}
            onPaste={onPasteLayers}
            onRequestDelete={() => requestDeleteIds(effectiveSelectedIds)}
            onClose={() => setContextMenuOpen(false)}
          />
        </>
      ) : null}

      <LayerPropertiesModal
        layer={propertiesLayer}
        isBase={propertiesLayerId !== null && isBaseLayer(documentModel, propertiesLayerId)}
        onRename={onRenameLayer}
        onChangeOpacity={onChangeLayerOpacity}
        onChangeBlendMode={onChangeLayerBlendMode}
        onChangeColorTag={onChangeLayerColorTag}
        onUpdateTilemapConfig={onUpdateTilemapConfig}
        onUpdateMagicConfig={onUpdateMagicConfig}
        onImportReference={onImportReference}
        {...(onToggleClippingMask !== undefined ? { onToggleClippingMask } : {})}
        {...(onToggleCroppingMask !== undefined ? { onToggleCroppingMask } : {})}
        {...(onToggleGroupMask !== undefined ? { onToggleGroupMask } : {})}
        {...(onChangeFxOutline !== undefined ? { onChangeFxOutline } : {})}
        {...(onChangeFxColorOverlay !== undefined ? { onChangeFxColorOverlay } : {})}
        {...(onChangeFxPattern !== undefined ? { onChangeFxPattern } : {})}
        {...(onToggleFxAntiAlias !== undefined ? { onToggleFxAntiAlias } : {})}
        {...(onRasterizeLayerFx !== undefined ? { onRasterizeFx: onRasterizeLayerFx } : {})}
        {...(onConvertToTilemap !== undefined ? { onConvertToTilemap } : {})}
        {...(onUpdateReferenceConfig !== undefined ? { onUpdateReferenceConfig } : {})}
        onRasterize={onRasterizeLayer}
        onClose={() => setPropertiesLayerId(null)}
      />

      <DeleteLayersConfirmModal
        open={confirmDeleteIds !== null}
        count={confirmDeleteIds?.length ?? 0}
        names={(confirmDeleteIds ?? []).map((id) => documentModel.layers[id]?.name ?? 'Layer')}
        onConfirm={() => {
          if (confirmDeleteIds !== null) {
            onDeleteLayers(confirmDeleteIds)
            setConfirmDeleteIds(null)
            setSelectedIds(new Set([activeLayerId]))
            setMultiSelect(false)
          }
        }}
        onCancel={() => setConfirmDeleteIds(null)}
      />
    </aside>
  )
}
