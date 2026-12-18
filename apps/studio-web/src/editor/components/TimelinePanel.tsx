import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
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
import { clampBottomDockWidth, clampTimelineDockHeight } from '../config/bottomDockLayout'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  isEditableContextTarget,
  type ContextMenuAnchor,
} from '../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../contextMenu/useContextMenuLongPress'
import { Icon } from '../icons'
import type { MessageId } from '../locale'
import { useStudioText } from '../localeContext'
import { NumericInput } from '../input/NumericInput'
import {
  flattenVisibleLayerTree,
  hasActiveLayerFx,
  isBaseLayer,
  isLayerEffectivelyLocked,
  LAYER_BLEND_MODES,
  renderLayerThumbnailRgba,
  type CelCoord,
  type LayerBlendMode,
  type OnionSkinConfig,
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
import { usePopoverDismiss } from './usePopoverDismiss'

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
  readonly centeredWidth?: number
  readonly centeredWidthResizeSide?: 'left' | 'right' | null
  readonly isDockDragging?: boolean
  readonly dockDropEdge?: 'before' | 'after' | null
  readonly onDockHeaderPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
  readonly onResizeHeight?: (height: number) => void
  readonly onCommitResizeHeight?: (height: number) => void
  readonly onResizeCenteredWidth?: (width: number) => void
  readonly onCommitResizeCenteredWidth?: (width: number) => void
  readonly onResizeSideWidth?: (width: number) => void
  readonly onCommitResizeSideWidth?: (width: number) => void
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
  readonly onionSkin?: OnionSkinConfig
  readonly onToggleOnion: () => void
  readonly onUpdateOnionSkin?: (patch: Partial<OnionSkinConfig>) => void
  readonly onOpenAnimationModifiers?: () => void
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
  readonly embedded?: boolean | undefined
  readonly displaySection?: 'both' | 'layers' | 'frames' | undefined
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
  centeredWidth = 460,
  centeredWidthResizeSide = null,
  isDockDragging = false,
  dockDropEdge = null,
  onDockHeaderPointerDown,
  onResizeHeight,
  onCommitResizeHeight,
  onResizeCenteredWidth,
  onCommitResizeCenteredWidth,
  onResizeSideWidth,
  onCommitResizeSideWidth,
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
  onionSkin,
  onToggleOnion,
  onUpdateOnionSkin,
  onOpenAnimationModifiers,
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
  embedded = false,
  displaySection = 'both',
}: TimelinePanelProps) {
  const effectiveOpen = embedded ? true : open
  const showLayersSection = displaySection !== 'frames'
  const showFramesSection = !layerOnly && displaySection !== 'layers'
  const t = useStudioText()
  const [editingLayerId, setEditingLayerId] = useState<Id | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [multiSelect, setMultiSelect] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<Id>>(() => new Set([activeLayerId]))
  const [newTypeMenuOpen, setNewTypeMenuOpen] = useState(false)
  const [contextMenuOpen, setContextMenuOpen] = useState(false)
  const [layerContextAnchor, setLayerContextAnchor] = useState<ContextMenuAnchor | null>(null)
  const [propertiesLayerId, setPropertiesLayerId] = useState<Id | null>(null)
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<Id[] | null>(null)

  const [frameMultiSelect, setFrameMultiSelect] = useState(false)
  const [selectedFrameIds, setSelectedFrameIds] = useState<Set<Id>>(
    () => new Set([documentModel.activeFrameId]),
  )
  const [frameContextMenuOpen, setFrameContextMenuOpen] = useState(false)
  const [frameContextAnchor, setFrameContextAnchor] = useState<ContextMenuAnchor | null>(null)
  const [editingTagId, setEditingTagId] = useState<Id | null>(null)
  const [tagContextAnchor, setTagContextAnchor] = useState<ContextMenuAnchor | null>(null)

  const [selectedCels, setSelectedCels] = useState<CelCoord[]>([
    { layerId: activeLayerId, frameId: documentModel.activeFrameId },
  ])
  const [celContextMenuOpen, setCelContextMenuOpen] = useState(false)
  const [celContextAnchor, setCelContextAnchor] = useState<ContextMenuAnchor | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()

  const [draggingLayerIds, setDraggingLayerIds] = useState<Id[] | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)

  const [draggingFrameIds, setDraggingFrameIds] = useState<Id[] | null>(null)
  const [frameReorderDropIdx, setFrameReorderDropIdx] = useState<number | null>(null)
  const [draggingCels, setDraggingCels] = useState<CelCoord[] | null>(null)
  const [timelineDropTarget, setTimelineDropTarget] = useState<'copy' | 'cut' | null>(null)

  const lastFrameDragEndedAtRef = useRef(0)
  const heightResizeRef = useRef<{ startY: number; origHeight: number; lastHeight: number } | null>(null)
  const centeredWidthResizeRef = useRef<{ startX: number; origWidth: number; lastWidth: number } | null>(null)
  const widthResizeRef = useRef<{ startX: number; origWidth: number; lastWidth: number } | null>(null)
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
  const [onionSettingsOpen, setOnionSettingsOpen] = useState(false)
  const [onionPopoverPos, setOnionPopoverPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const onionTriggerRef = useRef<HTMLButtonElement | null>(null)
  const onionPopoverRef = useRef<HTMLDivElement | null>(null)

  usePopoverDismiss({
    open: onionSettingsOpen,
    popoverRef: onionPopoverRef,
    triggerSelector: '[data-testid="timeline-onion-settings-toggle"]',
    onClose: () => setOnionSettingsOpen(false),
  })

  useEffect(() => {
    if (!onionSettingsOpen) return
    function placeOnionPopover(): void {
      const trigger = onionTriggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const width = Math.min(248, window.innerWidth - 16)
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
      const estimatedH = 176
      const top =
        rect.top - estimatedH - 8 >= 8
          ? rect.top - estimatedH - 8
          : Math.min(window.innerHeight - estimatedH - 8, rect.bottom + 8)
      setOnionPopoverPos({ top, left, width })
    }
    placeOnionPopover()
    window.addEventListener('resize', placeOnionPopover)
    return () => window.removeEventListener('resize', placeOnionPopover)
  }, [onionSettingsOpen])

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
    if (event.pointerType === 'mouse' && event.button !== 0) return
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
    if (event.pointerType === 'mouse' && event.button !== 0) return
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
    if (event.pointerType === 'mouse' && event.button !== 0) return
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

  function openLayerContextAt(layerId: Id, anchor: ContextMenuAnchor): void {
    setFrameContextMenuOpen(false)
    setCelContextMenuOpen(false)
    setEditingTagId(null)
    if (!(multiSelect && selectedIds.has(layerId))) {
      setSelectedIds(new Set([layerId]))
      if (layerId !== activeLayerId) {
        onSelectLayer(layerId)
      }
    }
    setLayerContextAnchor(anchor)
    setContextMenuOpen(true)
  }

  function openFrameContextAt(frameId: Id, anchor: ContextMenuAnchor): void {
    setContextMenuOpen(false)
    setCelContextMenuOpen(false)
    setEditingTagId(null)
    if (!(frameMultiSelect && selectedFrameIds.has(frameId))) {
      setSelectedFrameIds(new Set([frameId]))
      if (frameId !== documentModel.activeFrameId) {
        onSelectFrame(frameId)
      }
    }
    setFrameContextAnchor(anchor)
    setFrameContextMenuOpen(true)
  }

  function openCelContextAt(coord: CelCoord, anchor: ContextMenuAnchor): void {
    setContextMenuOpen(false)
    setFrameContextMenuOpen(false)
    setEditingTagId(null)
    const key = coordKey(coord)
    if (!((multiSelect || frameMultiSelect) && selectedCelKeySet.has(key))) {
      setSelectedCels([coord])
      if (coord.layerId !== activeLayerId) onSelectLayer(coord.layerId)
      if (coord.frameId !== documentModel.activeFrameId) onSelectFrame(coord.frameId)
    }
    setCelContextAnchor(anchor)
    setCelContextMenuOpen(true)
  }

  function openTagContextAt(tagId: Id, anchor: ContextMenuAnchor): void {
    setContextMenuOpen(false)
    setFrameContextMenuOpen(false)
    setCelContextMenuOpen(false)
    if (activeTagId !== tagId) onSelectTag(tagId)
    setTagContextAnchor(anchor)
    setEditingTagId(tagId)
  }

  function handleItemContextMenuKey(
    event: ReactKeyboardEvent<HTMLElement>,
    onOpen: (anchor: ContextMenuAnchor) => void,
  ): void {
    if (isEditableContextTarget(event.target)) return
    if (!isContextMenuKeyEvent(event)) return
    event.preventDefault()
    event.stopPropagation()
    onOpen(getKeyboardContextAnchor(event.currentTarget))
  }

  const propertiesLayer =
    propertiesLayerId !== null ? documentModel.layers[propertiesLayerId] : undefined

  const showingTimelineDropboxes = draggingFrameIds !== null || draggingCels !== null

  return (
    <aside
      className={`layers-panel ${embedded ? `timeline-embedded timeline-section-${displaySection}` : `dock-panel ${dockPosition !== 'bottom' ? `dock-side dock-side-${dockPosition}` : ''} ${expandedWidth && dockPosition === 'bottom' ? 'expanded-width' : ''} ${effectiveOpen ? 'open' : ''} ${isDockDragging && dockPosition === 'bottom' ? 'dock-dragging' : ''} ${dockPosition === 'bottom' && dockDropEdge === 'before' ? 'dock-drop-before' : ''} ${dockPosition === 'bottom' && dockDropEdge === 'after' ? 'dock-drop-after' : ''}`} ${layerOnly && displaySection !== 'frames' ? 'layer-only' : ''}`}
      data-testid="layers-panel"
      data-dock-panel={!embedded && dockPosition === 'bottom' ? 'timeline' : undefined}
      data-dock-position={embedded ? 'sheet' : dockPosition}
      data-layer-only={layerOnly && displaySection !== 'frames' ? 'true' : 'false'}
      data-expanded-width={!embedded && expandedWidth && dockPosition === 'bottom' ? 'true' : 'false'}
    >
      {!embedded && dockPosition === 'bottom' && effectiveOpen && onResizeHeight !== undefined ? (
        <div
          className="dock-height-handle"
          data-testid="dock-height-handle"
          title={t('timeline.extra.dragResizeHeightTitle')}
          onPointerDown={(e) => {
            e.stopPropagation()
            const panelHeight =
              e.currentTarget.closest('.layers-panel')?.getBoundingClientRect().height ?? 0
            const baseHeight = panelHeight > 0 ? Math.round(panelHeight) : dockHeight
            heightResizeRef.current = {
              startY: e.clientY,
              origHeight: baseHeight,
              lastHeight: baseHeight,
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (heightResizeRef.current === null) return
            const delta = heightResizeRef.current.startY - e.clientY
            const nextH = clampTimelineDockHeight(heightResizeRef.current.origHeight + delta)
            heightResizeRef.current.lastHeight = nextH
            onResizeHeight(nextH)
          }}
          onPointerUp={(e) => {
            if (heightResizeRef.current !== null) {
              onCommitResizeHeight?.(heightResizeRef.current.lastHeight)
              heightResizeRef.current = null
            }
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
            const toggled = currentHeight >= 240 ? 170 : 280
            onResizeHeight(toggled)
            onCommitResizeHeight?.(toggled)
          }}
        >
          <span className="dock-grip-bar" aria-hidden="true" />
        </div>
      ) : null}

      {!embedded && dockPosition === 'bottom' && effectiveOpen && onResizeCenteredWidth !== undefined && centeredWidthResizeSide !== null ? (
        <div
          className={`panel-width-handle ${centeredWidthResizeSide === 'left' ? 'panel-width-handle-left' : ''}`}
          data-testid="timeline-centered-width-handle"
          title={t('timeline.extra.dragResizeWidthTitle')}
          onPointerDown={(e) => {
            e.stopPropagation()
            centeredWidthResizeRef.current = {
              startX: e.clientX,
              origWidth: centeredWidth,
              lastWidth: centeredWidth,
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (centeredWidthResizeRef.current === null) return
            const delta =
              centeredWidthResizeSide === 'left'
                ? centeredWidthResizeRef.current.startX - e.clientX
                : e.clientX - centeredWidthResizeRef.current.startX
            const nextW = clampBottomDockWidth(
              'timeline',
              centeredWidthResizeRef.current.origWidth + delta,
            )
            centeredWidthResizeRef.current.lastWidth = nextW
            onResizeCenteredWidth(nextW)
          }}
          onPointerUp={(e) => {
            if (centeredWidthResizeRef.current !== null) {
              onCommitResizeCenteredWidth?.(centeredWidthResizeRef.current.lastWidth)
              centeredWidthResizeRef.current = null
            }
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            centeredWidthResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        />
      ) : null}

      {!embedded && dockPosition !== 'bottom' && effectiveOpen && onResizeSideWidth !== undefined ? (
        <div
          className={`dock-width-handle dock-width-handle-${dockPosition}`}
          data-testid="dock-width-handle"
          title={t('timeline.extra.dragResizeWidthTitle')}
          onPointerDown={(e) => {
            e.stopPropagation()
            const panelWidth =
              e.currentTarget.closest('.layers-panel')?.getBoundingClientRect().width ?? 0
            const baseWidth = panelWidth > 0 ? panelWidth : sideWidth
            widthResizeRef.current = {
              startX: e.clientX,
              origWidth: baseWidth,
              lastWidth: baseWidth,
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (widthResizeRef.current === null) return
            const rawDelta = e.clientX - widthResizeRef.current.startX
            const delta = dockPosition === 'left' ? rawDelta : -rawDelta
            const nextWidth = Math.max(200, Math.min(480, Math.round(widthResizeRef.current.origWidth + delta)))
            widthResizeRef.current.lastWidth = nextWidth
            onResizeSideWidth(nextWidth)
          }}
          onPointerUp={(e) => {
            if (widthResizeRef.current !== null) {
              onCommitResizeSideWidth?.(widthResizeRef.current.lastWidth)
              widthResizeRef.current = null
            }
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
            const nextWidth = currentWidth >= 340 ? 296 : 380
            onResizeSideWidth(nextWidth)
            onCommitResizeSideWidth?.(nextWidth)
          }}
        />
      ) : null}

      {!embedded ? (
        <header
          className={`dock-head ${!effectiveOpen ? 'dock-head-collapsed' : ''} ${dockPosition === 'bottom' && onDockHeaderPointerDown ? 'dock-reorder-head' : ''}`}
          title={dockPosition === 'bottom' && onDockHeaderPointerDown ? t('bottomDock.dragReorderHint') : undefined}
          onPointerDown={dockPosition === 'bottom' ? onDockHeaderPointerDown : undefined}
          onClick={() => {
            if (!effectiveOpen) onToggleOpen()
          }}
        >
          {dockPosition === 'bottom' && onDockHeaderPointerDown ? (
            <span className="dock-drag-grip" aria-hidden="true">
              <Icon name="grip" />
            </span>
          ) : null}
          <span className="dock-head-title">{layerOnly ? t('timeline.titleLayers') : t('timeline.titleFull')}</span>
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
            aria-label={t('timeline.toggleAria')}
            aria-expanded={effectiveOpen}
            title={t('timeline.toggleAria')}
            onClick={(e) => {
              e.stopPropagation()
              onToggleOpen()
            }}
          >
            <Icon name="chevron" />
          </button>
        </header>
      ) : null}

      {effectiveOpen ? (
        <div className="timeline-shell" style={{ position: 'relative' }}>
          <div className="timeline-toolbar">
            {showLayersSection ? (
            <div className="timeline-toolbar-group" style={{ position: 'relative' }}>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-layer"
                title={canAddLayer ? t('timeline.addLayer') : t('timeline.extra.celLimitShort')}
                aria-label={t('timeline.addLayer')}
                disabled={!canAddLayer}
                onClick={() => onAddLayer('raster')}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${newTypeMenuOpen ? 'active' : ''}`}
                data-testid="add-layer-types"
                title={t('timeline.newTypes')}
                aria-label={t('timeline.newTypes')}
                aria-haspopup="menu"
                aria-expanded={newTypeMenuOpen}
                onClick={() => setNewTypeMenuOpen((v) => !v)}
              >
                <Icon name="down" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-group"
                title={t('timeline.newGroup')}
                aria-label={t('timeline.newGroup')}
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
                title={t('timeline.dupLayer')}
                aria-label={t('timeline.dupLayer')}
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
                    ? t('layer.mergeSelected')
                    : canMergeGroup
                      ? t('layer.mergeGroup')
                      : t('layer.mergeDown')
                }
                aria-label={t('timeline.mergeDown')}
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
                title={t('timeline.deleteLayer')}
                aria-label={t('timeline.deleteLayer')}
                onClick={() => requestDeleteIds(effectiveSelectedIds)}
              >
                <Icon name="trash" />
              </button>
              {canPasteLayers ? (
                <button
                  type="button"
                  className="mini-tool-btn accent"
                  data-testid="paste-layers"
                  title={t('timeline.pasteLayers')}
                  aria-label={t('timeline.pasteLayers')}
                  onClick={onPasteLayers}
                >
                  <Icon name="paste" />
                </button>
              ) : null}

              {activeLayer !== undefined ? (
                <select
                  className="layer-blend-select"
                  data-testid="layer-blend-select"
                  aria-label={t('layerProps.blendMode')}
                  title={t('layerProps.blendMode')}
                  value={activeLayer.blend}
                  onChange={(e) =>
                    onChangeLayerBlendMode(activeLayerId, e.target.value as LayerBlendMode)
                  }
                >
                  {LAYER_BLEND_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {t(`layerBlend.${mode}` as MessageId)}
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
                {multiSelect ? t('common.done') : t('common.select')}
              </button>

              {multiSelect ? (
                <label className="layer-select-all" title={t('common.all')}>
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
                  <span>{t('common.all')}</span>
                </label>
              ) : null}

              <button
                type="button"
                className="mini-tool-btn"
                title={t('timeline.toggleAllVis')}
                aria-label={t('timeline.toggleAllVis')}
                onClick={onToggleAllVisibility}
              >
                <Icon name="eye" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                title={t('timeline.toggleAllLock')}
                aria-label={t('timeline.toggleAllLock')}
                onClick={onToggleAllLocked}
              >
                <Icon name="lock" />
              </button>
            </div>
            ) : null}

            {showFramesSection ? (
            <div className="timeline-toolbar-group frames-bar">
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="first-frame"
                title={t('timeline.firstFrame')}
                aria-label={t('timeline.firstFrame')}
                onClick={() => onStepFrame('first')}
              >
                <Icon name="first-frame" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="prev-frame"
                title={t('timeline.prevFrame')}
                aria-label={t('timeline.prevFrame')}
                onClick={() => onStepFrame(-1)}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${isPlaying ? 'active' : ''}`}
                data-testid="play-animation"
                title={isPlaying ? t('timeline.pause') : t('timeline.play')}
                aria-label={isPlaying ? t('timeline.pause') : t('timeline.play')}
                onClick={onTogglePlay}
              >
                <Icon name={isPlaying ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="frame-scrub"
                title={t('timeline.scrub')}
                aria-label={t('timeline.scrub')}
                style={{ cursor: 'ew-resize', touchAction: 'none' }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return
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
                title={t('timeline.nextFrame')}
                aria-label={t('timeline.nextFrame')}
                onClick={() => onStepFrame(1)}
              >
                <Icon name="right" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="last-frame"
                title={t('timeline.lastFrame')}
                aria-label={t('timeline.lastFrame')}
                onClick={() => onStepFrame('last')}
              >
                <Icon name="last-frame" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${onionEnabled ? 'active' : ''}`}
                data-testid="toggle-onion"
                title={t('timeline.onion')}
                aria-label={t('timeline.onion')}
                onClick={onToggleOnion}
              >
                <Icon name="onion" />
              </button>
              {onionSkin && onUpdateOnionSkin ? (
                <button
                  ref={onionTriggerRef}
                  type="button"
                  className={`mini-tool-btn ${onionSettingsOpen ? 'active' : ''}`}
                  data-testid="timeline-onion-settings-toggle"
                  title={t('timeline.onionSettings')}
                  aria-label={t('timeline.onionSettings')}
                  aria-expanded={onionSettingsOpen}
                  onClick={() => setOnionSettingsOpen((o) => !o)}
                >
                  <Icon name="sliders" />
                </button>
              ) : null}
              {onOpenAnimationModifiers ? (
                <button
                  type="button"
                  className="mini-tool-btn"
                  data-testid="timeline-anim-speed-btn"
                  title={t('timeline.animSpeed')}
                  aria-label={t('timeline.animSpeed')}
                  onClick={onOpenAnimationModifiers}
                >
                  <Icon name="film" />
                </button>
              ) : null}
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-frame"
                title={canAddFrame ? t('timeline.extra.addFrameTitle') : t('timeline.extra.celLimitShort')}
                aria-label={t('timeline.addFrame')}
                disabled={!canAddFrame}
                onClick={() => onAddFrames(effectiveSelectedFrameIds)}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="duplicate-frame"
                title={t('timeline.extra.dupFrameTitle')}
                aria-label={t('timeline.dupFrame')}
                disabled={!canAddFrame}
                onClick={() => onDuplicateFrames(effectiveSelectedFrameIds)}
              >
                <Icon name="duplicate" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${activeCel?.linkedFrom ? 'active' : ''}`}
                data-testid="link-cel"
                title={activeCel?.linkedFrom ? t('timeline.unlinkCel') : t('timeline.linkCel')}
                aria-label={activeCel?.linkedFrom ? t('timeline.unlinkCel') : t('timeline.linkCel')}
                disabled={documentModel.frames.length < 2 || activeCel === null}
                onClick={onToggleLinkActiveCel}
              >
                <Icon name={activeCel?.linkedFrom ? 'unlink' : 'link'} />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="delete-frame"
                title={t('timeline.extra.delFrameTitle')}
                aria-label={t('timeline.deleteFrame')}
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
                  title={t('timeline.extra.pasteFramesTitle')}
                  aria-label={t('timeline.pasteFrames')}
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
                  title={t('timeline.extra.pasteCelsTitle')}
                  aria-label={t('timeline.pasteCels')}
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
                    {frameMultiSelect ? t('common.done') : t('common.select')}
                  </button>
                  {frameMultiSelect ? (
                    <label className="layer-select-all" title={t('timeline.extra.selectAllFramesTitle')}>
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
                      <span>{t('common.all')}</span>
                    </label>
                  ) : null}
                </div>
              ) : null}

              {activeFrame !== undefined ? (
                <label className="frame-duration-label" title={t('timeline.extra.frameDurationTitle')}>
                  <NumericInput
                    min={20}
                    max={5000}
                    step={10}
                    aria-label={t('layerDialog.extra.frameDurAria')}
                    value={activeFrame.durationMs}
                    onCommit={(durationMs) =>
                      onChangeFrameDuration(effectiveSelectedFrameIds, durationMs)
                    }
                  />
                  <span>{t('layerDialog.extra.msUnit')}</span>
                </label>
              ) : null}
            </div>
            ) : null}
          </div>

          <div className="timeline-matrix">
            {showLayersSection ? (
            <div className="layer-column" style={{ position: 'relative' }}>
              <div className="matrix-header-cell">
                <span>{t('timeline.layersCol')}</span>
                {draggingLayerIds !== null ? (
                  <div className="layer-drag-dropboxes">
                    <div
                      ref={copyBoxRef}
                      data-testid="layer-drop-copy"
                      className={`layer-dropbox copy ${dropTarget?.kind === 'copy' ? 'over' : ''}`}
                    >
                      <Icon name="duplicate" />
                      <span>{t('common.copy')}</span>
                    </div>
                    <div
                      ref={cutBoxRef}
                      data-testid="layer-drop-cut"
                      className={`layer-dropbox cut ${dropTarget?.kind === 'cut' ? 'over' : ''}`}
                    >
                      <Icon name="cut" />
                      <span>{t('common.cut')}</span>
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

                  const longPressLayer = bindTouchLongPress((x, y) =>
                    openLayerContextAt(layerId, { clientX: x, clientY: y }),
                  )

                  return (
                    <div
                      key={layerId}
                      tabIndex={0}
                      data-layer-id={layerId}
                      style={rowStyle}
                      className={`layer-row ${layerOnly ? 'layer-only-row' : ''} ${!layer.visible ? 'layer-hidden' : ''} ${active ? 'active' : ''} ${multiSelect && selected ? 'multi-selected' : ''} ${row.depth > 0 ? 'child-row' : ''} ${layer.colorTag != null ? 'has-color-tag' : ''} ${isBeingDragged ? 'dragging-row' : ''} ${dropClass}`}
                      data-testid={`layer-row-${visualIndex}`}
                      onPointerDown={longPressLayer.onPointerDown}
                      onPointerMove={longPressLayer.onPointerMove}
                      onPointerUp={longPressLayer.onPointerUp}
                      onPointerCancel={longPressLayer.onPointerCancel}
                      onContextMenu={(e: ReactMouseEvent<HTMLDivElement>) => {
                        if (isEditableContextTarget(e.target)) return
                        e.preventDefault()
                        e.stopPropagation()
                        openLayerContextAt(layerId, { clientX: e.clientX, clientY: e.clientY })
                      }}
                      onKeyDown={(e) =>
                        handleItemContextMenuKey(e, (anchor) => openLayerContextAt(layerId, anchor))
                      }
                      onClick={() => {
                        if (consumeSuppressedClick()) return
                        setFrameContextMenuOpen(false)
                        setCelContextMenuOpen(false)
                        if (multiSelect) {
                          setSelectedIds((prev) => {
                            const next = new Set(prev)
                            if (next.has(layerId)) next.delete(layerId)
                            else next.add(layerId)
                            setLayerContextAnchor(null)
                            setContextMenuOpen(next.size > 1)
                            return next
                          })
                          onSelectLayer(layerId)
                          return
                        }
                        if (active) {
                          setLayerContextAnchor(null)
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
                          title={t('timeline.extra.dragLayerTitle')}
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
                          aria-label={t('timeline.extra.selectLayerAria', { name: layer.name })}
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
                          aria-label={
                            layer.collapsed
                              ? t('timeline.extra.expandLayerAria', { name: layer.name })
                              : t('timeline.extra.collapseLayerAria', { name: layer.name })
                          }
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
                        <span
                          className="layer-kind-icon"
                          title={t('timeline.extra.layerKindTitle', {
                            kind: t(`layerKind.${layer.kind}` as MessageId),
                          })}
                        >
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
                        aria-label={
                          layer.visible
                            ? t('timeline.extra.hideLayerAria', { name: layer.name })
                            : t('timeline.extra.showLayerAria', { name: layer.name })
                        }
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
                        aria-label={
                          layer.locked
                            ? t('timeline.extra.unlockLayerAria', { name: layer.name })
                            : t('timeline.extra.lockLayerAria', { name: layer.name })
                        }
                        title={
                          layer.locked
                            ? t('timeline.extra.unlockLayerAria', { name: layer.name })
                            : t('timeline.extra.lockLayerAria', { name: layer.name })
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
                          aria-label={
                            base
                              ? t('timeline.extra.alphaBaseAria')
                              : t('timeline.extra.alphaLayerAria', { name: layer.name })
                          }
                          title={
                            base
                              ? t('timeline.extra.alphaBaseAria')
                              : t('timeline.extra.alphaLayerAria', { name: layer.name })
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
                            title={t('timeline.extra.rowHintTitle')}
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
                            title={t('timeline.extra.cropBadgeTitle')}
                          >
                            CROP
                          </span>
                        ) : layer.clippingMask ? (
                          <span
                            className="layer-mask-badge clipping"
                            data-testid={`layer-mask-badge-${visualIndex}`}
                            title={t('timeline.extra.clipBadgeTitle')}
                          >
                            CLIP
                          </span>
                        ) : layer.kind === 'group' && layer.groupMask ? (
                          <span
                            className="layer-mask-badge group-mask"
                            data-testid={`layer-mask-badge-${visualIndex}`}
                            title={t('timeline.extra.groupMaskBadgeTitle')}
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

                      {supportsAutoLink && !layerOnly ? (
                        <button
                          type="button"
                          className={`layer-autolink-btn ${layer.linkOnDuplicate ? 'active' : ''}`}
                          data-testid={`layer-autolink-${visualIndex}`}
                          aria-label={t('timeline.extra.linkDupAria', { name: layer.name })}
                          aria-pressed={Boolean(layer.linkOnDuplicate)}
                          title={t('timeline.extra.linkDupAria', { name: layer.name })}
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

                      <div className="layer-order">
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`layer-up-${visualIndex}`}
                          aria-label={t('timeline.extra.moveUpAria', { name: layer.name })}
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
                          aria-label={t('timeline.extra.moveDownAria', { name: layer.name })}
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
            ) : null}

            {!showLayersSection && showFramesSection ? (
              <div className="frames-mini-layer-col" aria-label={t('timeline.layersCol')}>
                <div className="matrix-header-cell">
                  <span>{t('timeline.layersCol')}</span>
                </div>
                <div className="frames-mini-layer-rows">
                  {flattenedRows.map((row, visualIndex) => {
                    const layer = documentModel.layers[row.layerId]
                    if (layer === undefined) return null
                    const isActive = row.layerId === activeLayerId
                    const longPressMini = bindTouchLongPress((x, y) =>
                      openLayerContextAt(row.layerId, { clientX: x, clientY: y }),
                    )
                    return (
                      <button
                        key={row.layerId}
                        type="button"
                        data-testid={`mini-layer-row-${visualIndex}`}
                        className={`frames-mini-layer-row ${isActive ? 'active' : ''} ${!layer.visible ? 'layer-hidden' : ''}`}
                        onPointerDown={longPressMini.onPointerDown}
                        onPointerMove={longPressMini.onPointerMove}
                        onPointerUp={longPressMini.onPointerUp}
                        onPointerCancel={longPressMini.onPointerCancel}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          openLayerContextAt(row.layerId, { clientX: e.clientX, clientY: e.clientY })
                        }}
                        onKeyDown={(e) =>
                          handleItemContextMenuKey(e, (anchor) =>
                            openLayerContextAt(row.layerId, anchor),
                          )
                        }
                        onClick={() => {
                          if (consumeSuppressedClick()) return
                          onSelectLayer(row.layerId)
                        }}
                        title={layer.name}
                      >
                        <span className="frames-mini-layer-name">{layer.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {showFramesSection ? (
            <div className="frames-column">
              {showingTimelineDropboxes ? (
                <div className="frames-drag-dropboxes">
                  <div
                    ref={timelineCopyBoxRef}
                    data-testid={draggingFrameIds !== null ? 'frame-drop-copy' : 'cel-drop-copy'}
                    className={`layer-dropbox copy ${timelineDropTarget === 'copy' ? 'over' : ''}`}
                  >
                    <Icon name="duplicate" />
                    <span>{draggingFrameIds !== null ? t('timeline.copyFrame') : t('timeline.copyCel')}</span>
                  </div>
                  <div
                    ref={timelineCutBoxRef}
                    data-testid={draggingFrameIds !== null ? 'frame-drop-cut' : 'cel-drop-cut'}
                    className={`layer-dropbox cut ${timelineDropTarget === 'cut' ? 'over' : ''}`}
                  >
                    <Icon name="cut" />
                    <span>{draggingFrameIds !== null ? t('timeline.cutFrame') : t('timeline.cutCel')}</span>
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
                    const longPressTag = bindTouchLongPress((x, y) =>
                      openTagContextAt(tag.id, { clientX: x, clientY: y }),
                    )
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
                        title={t('timeline.extra.tagBarTitle', {
                          label: tag.label,
                          from: formatDisplayIndex(tag.start, indicesStartAtZero),
                          to: formatDisplayIndex(tag.end, indicesStartAtZero),
                        })}
                        onPointerDown={longPressTag.onPointerDown}
                        onPointerMove={longPressTag.onPointerMove}
                        onPointerUp={longPressTag.onPointerUp}
                        onPointerCancel={longPressTag.onPointerCancel}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          openTagContextAt(tag.id, { clientX: e.clientX, clientY: e.clientY })
                        }}
                        onKeyDown={(e) =>
                          handleItemContextMenuKey(e, (anchor) => openTagContextAt(tag.id, anchor))
                        }
                        onClick={() => {
                          if (consumeSuppressedClick()) return
                          if (isActiveTag) {
                            setTagContextAnchor(null)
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
                  const longPressFrame = bindTouchLongPress((x, y) =>
                    openFrameContextAt(frame.id, { clientX: x, clientY: y }),
                  )
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      data-testid={`frame-tab-${fIdx}`}
                      className={`frame-num-btn ${isActiveFrame ? 'active' : ''} ${isMultiSelected ? 'multi-selected' : ''} ${isBeingDragged ? 'dragging-row' : ''} ${isReorderTarget ? 'drop-reorder' : ''}`}
                      onPointerDown={(e) => {
                        longPressFrame.onPointerDown(e)
                        handleFrameTabPointerDown(e, frame.id, fIdx)
                      }}
                      onPointerMove={(e) => {
                        longPressFrame.onPointerMove(e)
                        handleFrameTabPointerMove(e)
                      }}
                      onPointerUp={(e) => {
                        longPressFrame.onPointerUp(e)
                        handleFrameTabPointerUp(e)
                      }}
                      onPointerCancel={(e) => {
                        longPressFrame.onPointerCancel(e)
                        handleFrameTabPointerUp(e)
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        openFrameContextAt(frame.id, { clientX: e.clientX, clientY: e.clientY })
                      }}
                      onKeyDown={(e) =>
                        handleItemContextMenuKey(e, (anchor) =>
                          openFrameContextAt(frame.id, anchor),
                        )
                      }
                      onClick={() => {
                        if (consumeSuppressedClick()) return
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
                            setFrameContextAnchor(null)
                            setFrameContextMenuOpen(next.size > 1)
                            return next
                          })
                          onSelectFrame(frame.id)
                          return
                        }
                        if (isActiveFrame) {
                          setFrameContextAnchor(null)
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
                      const longPressCel = bindTouchLongPress((x, y) =>
                        openCelContextAt(coord, { clientX: x, clientY: y }),
                      )
                      return (
                        <button
                          key={frame.id}
                          type="button"
                          data-testid={`cel-cell-${visualIndex}-${fIdx}`}
                          className={`cel-cell ${isCurrent ? 'active' : ''} ${isMultiCel ? 'multi-selected' : ''} ${info.filled ? 'filled' : ''} ${info.opacity < 100 ? 'cel-opacity-tint' : ''}`}
                          aria-label={t('timeline.extra.celAria', {
                            layer: documentModel.layers[row.layerId]?.name ?? '',
                            frame: frame.name,
                          })}
                          onPointerDown={(e) => {
                            longPressCel.onPointerDown(e)
                            handleCelPointerDown(e, coord)
                          }}
                          onPointerMove={(e) => {
                            longPressCel.onPointerMove(e)
                            handleCelPointerMove(e)
                          }}
                          onPointerUp={(e) => {
                            longPressCel.onPointerUp(e)
                            handleCelPointerUp(e)
                          }}
                          onPointerCancel={(e) => {
                            longPressCel.onPointerCancel(e)
                            handleCelPointerUp(e)
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            openCelContextAt(coord, { clientX: e.clientX, clientY: e.clientY })
                          }}
                          onKeyDown={(e) =>
                            handleItemContextMenuKey(e, (anchor) => openCelContextAt(coord, anchor))
                          }
                          onClick={() => {
                            if (consumeSuppressedClick()) return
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
                                setCelContextAnchor(null)
                                setCelContextMenuOpen(next.length > 1)
                                return next
                              })
                              onSelectLayer(row.layerId)
                              onSelectFrame(frame.id)
                              return
                            }
                            if (isCurrent) {
                              setCelContextAnchor(null)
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

          {showFramesSection ? (
            <>
              <FrameContextMenuPopover
                open={frameContextMenuOpen}
                anchor={frameContextAnchor}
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
                onClose={() => {
                  setFrameContextMenuOpen(false)
                  setFrameContextAnchor(null)
                }}
              />

              <FrameTagPopover
                tag={editingTag}
                anchor={tagContextAnchor}
                frameCount={documentModel.frames.length}
                indicesStartAtZero={indicesStartAtZero}
                onUpdateTag={onUpdateFrameTag}
                onDeleteTag={(tagId) => {
                  onDeleteFrameTag(tagId)
                  if (activeTagId === tagId) onSelectTag(null)
                }}
                onClose={() => {
                  setEditingTagId(null)
                  setTagContextAnchor(null)
                }}
              />

              <CelContextMenuPopover
                open={celContextMenuOpen}
                anchor={celContextAnchor}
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
                onClose={() => {
                  setCelContextMenuOpen(false)
                  setCelContextAnchor(null)
                }}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {effectiveOpen ? (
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
            anchor={layerContextAnchor}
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
            onRename={() => {
              if (activeLayer) {
                setEditingLayerId(activeLayer.id)
                setNameDraft(activeLayer.name)
              }
            }}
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
            onClose={() => {
              setContextMenuOpen(false)
              setLayerContextAnchor(null)
            }}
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

      {onionSettingsOpen && onionSkin && onUpdateOnionSkin
        ? createPortal(
            <div
              ref={onionPopoverRef}
              className="timeline-onion-popover bevel-panel"
              data-testid="timeline-onion-popover"
              role="dialog"
              aria-label={t('timeline.onionSettings')}
              style={
                onionPopoverPos
                  ? {
                      top: onionPopoverPos.top,
                      left: onionPopoverPos.left,
                      width: onionPopoverPos.width,
                    }
                  : undefined
              }
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="timeline-onion-popover-head">
                <strong>{t('timeline.onionSettings')}</strong>
              </div>
              <label className="timeline-onion-row">
                <span>{t('settings.onion.backwardCount')}</span>
                <NumericInput
                  commitOnValidChange
                  min={0}
                  max={4}
                  data-testid="timeline-onion-backward"
                  aria-label={t('settings.onion.backwardCount')}
                  value={onionSkin.backward}
                  onCommit={(backward) => onUpdateOnionSkin({ backward })}
                />
              </label>
              <label className="timeline-onion-row">
                <span>{t('settings.onion.forwardCount')}</span>
                <NumericInput
                  commitOnValidChange
                  min={0}
                  max={4}
                  data-testid="timeline-onion-forward"
                  aria-label={t('settings.onion.forwardCount')}
                  value={onionSkin.forward}
                  onCommit={(forward) => onUpdateOnionSkin({ forward })}
                />
              </label>
              <label className="timeline-onion-row">
                <span>{t('settings.anim.opacity')}</span>
                <NumericInput
                  commitOnValidChange
                  min={10}
                  max={80}
                  data-testid="timeline-onion-opacity"
                  aria-label={t('settings.anim.opacity')}
                  value={onionSkin.opacity}
                  onCommit={(opacity) => onUpdateOnionSkin({ opacity })}
                />
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="timeline-onion-loop-wrap"
                  checked={onionSkin.loopWrap ?? false}
                  onChange={(e) => onUpdateOnionSkin({ loopWrap: e.target.checked })}
                />
                <span>{t('settings.anim.loopWrap')}</span>
              </label>
            </div>,
            onionTriggerRef.current?.closest('.studio') ??
              document.querySelector('.studio') ??
              document.body,
          )
        : null}
    </aside>
  )
}
