import { translate, type MessageId, type StudioLocale } from '../locale'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
  ContextMenuRequest,
} from './contextMenuTypes'

type TranslateFn = (id: MessageId, vars?: Record<string, string | number>) => string

function makeTranslator(locale: StudioLocale): TranslateFn {
  return (id, vars) => translate(locale, id, vars)
}

export interface ClassicCanvasContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly pixelX: number | null
  readonly pixelY: number | null
  readonly sampledHex: string | null
  readonly hasSelection: boolean
  readonly insideSelection: boolean
  readonly canPaste: boolean
  readonly layerLocked: boolean
  readonly hasActiveLayerPixels: boolean
  readonly showPixelGrid: boolean
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly transformSessionActive: boolean
  readonly transformPerspectiveMode?: boolean
  readonly floatingPasteActive: boolean
  readonly floatingPastePerspectiveMode?: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onSampleColor: () => void
    readonly onCutSelection: () => void
    readonly onCopySelection: () => void
    readonly onPasteHere: () => void
    readonly onDuplicateSelection: () => void
    readonly onEnterTransform: () => void
    readonly onFlipH: () => void
    readonly onFlipV: () => void
    readonly onRotate90: () => void
    readonly onSelectAll: () => void
    readonly onInvertSelection: () => void
    readonly onDeselect: () => void
    readonly onClearSelectionOrLayer: () => void
    readonly onTogglePixelGrid: () => void
    readonly onFitView: () => void
    readonly onUndo: () => void
    readonly onRedo: () => void
    readonly onCommitTransform: () => void
    readonly onCancelTransform: () => void
    readonly onToggleTransformPerspective: () => void
    readonly onCommitPaste: () => void
    readonly onCancelPaste: () => void
    readonly onTogglePastePerspective: () => void
  }
}

export function buildClassicCanvasContextMenu(
  input: ClassicCanvasContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const { actions } = input
  const lockedReason = input.layerLocked ? t('ctx.reason.lockedLayer') : undefined

  if (input.transformSessionActive) {
    const items: ContextMenuEntry[] = [
      {
        kind: 'action',
        id: 'apply-transform',
        label: t('ctx.applyTransform'),
        icon: 'check',
        shortcut: 'Enter',
        testId: 'ctx-canvas-apply-transform',
        onSelect: actions.onCommitTransform,
      },
      {
        kind: 'action',
        id: 'cancel-transform',
        label: t('ctx.cancelTransform'),
        icon: 'close',
        shortcut: 'Esc',
        testId: 'ctx-canvas-cancel-transform',
        onSelect: actions.onCancelTransform,
      },
      { kind: 'separator', id: 'sep-transform-1' },
      {
        kind: 'action',
        id: 'flip-h',
        label: t('ctx.flipH'),
        icon: 'flip-h',
        testId: 'ctx-canvas-flip-h',
        onSelect: actions.onFlipH,
      },
      {
        kind: 'action',
        id: 'flip-v',
        label: t('ctx.flipV'),
        icon: 'flip-v',
        testId: 'ctx-canvas-flip-v',
        onSelect: actions.onFlipV,
      },
      {
        kind: 'action',
        id: 'rotate-90',
        label: t('ctx.rotate90'),
        icon: 'rotate-cw',
        testId: 'ctx-canvas-rotate-90',
        onSelect: actions.onRotate90,
      },
      {
        kind: 'action',
        id: 'perspective',
        label: t('ctx.togglePerspective'),
        icon: 'grid',
        checked: Boolean(input.transformPerspectiveMode),
        testId: 'ctx-canvas-perspective',
        onSelect: actions.onToggleTransformPerspective,
      },
    ]
    return {
      anchor: input.anchor,
      title: t('ctx.transform.aria'),
      ariaLabel: t('ctx.transform.aria'),
      items,
      returnFocusTo: input.returnFocusTo,
    }
  }

  if (input.floatingPasteActive) {
    const items: ContextMenuEntry[] = [
      {
        kind: 'action',
        id: 'apply-paste',
        label: t('ctx.applyPaste'),
        icon: 'check',
        shortcut: 'Enter',
        testId: 'ctx-canvas-apply-paste',
        onSelect: actions.onCommitPaste,
      },
      {
        kind: 'action',
        id: 'cancel-paste',
        label: t('ctx.cancelPaste'),
        icon: 'close',
        shortcut: 'Esc',
        testId: 'ctx-canvas-cancel-paste',
        onSelect: actions.onCancelPaste,
      },
      { kind: 'separator', id: 'sep-paste-1' },
      {
        kind: 'action',
        id: 'flip-h',
        label: t('ctx.flipH'),
        icon: 'flip-h',
        testId: 'ctx-canvas-flip-h',
        onSelect: actions.onFlipH,
      },
      {
        kind: 'action',
        id: 'flip-v',
        label: t('ctx.flipV'),
        icon: 'flip-v',
        testId: 'ctx-canvas-flip-v',
        onSelect: actions.onFlipV,
      },
      {
        kind: 'action',
        id: 'rotate-90',
        label: t('ctx.rotate90'),
        icon: 'rotate-cw',
        testId: 'ctx-canvas-rotate-90',
        onSelect: actions.onRotate90,
      },
      {
        kind: 'action',
        id: 'perspective',
        label: t('ctx.togglePerspective'),
        icon: 'grid',
        checked: Boolean(input.floatingPastePerspectiveMode),
        testId: 'ctx-canvas-perspective',
        onSelect: actions.onTogglePastePerspective,
      },
    ]
    return {
      anchor: input.anchor,
      title: t('ctx.paste.aria'),
      ariaLabel: t('ctx.paste.aria'),
      items,
      returnFocusTo: input.returnFocusTo,
    }
  }

  const items: ContextMenuEntry[] = []
  const coordSubtitle =
    input.pixelX !== null && input.pixelY !== null ? `${input.pixelX}, ${input.pixelY}` : undefined

  if (input.insideSelection) {
    items.push(
      {
        kind: 'action',
        id: 'cut',
        label: t('selBar.extra.cut'),
        icon: 'cut',
        shortcut: 'Ctrl+X',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-cut',
        onSelect: actions.onCutSelection,
      },
      {
        kind: 'action',
        id: 'copy',
        label: t('selBar.extra.copy'),
        icon: 'copy',
        shortcut: 'Ctrl+C',
        testId: 'ctx-canvas-copy',
        onSelect: actions.onCopySelection,
      },
      {
        kind: 'action',
        id: 'duplicate',
        label: t('selBar.extra.duplicate'),
        icon: 'duplicate',
        shortcut: 'Ctrl+J',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-duplicate',
        onSelect: actions.onDuplicateSelection,
      },
      {
        kind: 'action',
        id: 'transform',
        label: t('ctx.enterTransform'),
        icon: 'move',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-transform',
        onSelect: actions.onEnterTransform,
      },
      { kind: 'separator', id: 'sep-sel-1' },
      {
        kind: 'action',
        id: 'flip-h',
        label: t('ctx.flipH'),
        icon: 'flip-h',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-flip-h',
        onSelect: actions.onFlipH,
      },
      {
        kind: 'action',
        id: 'flip-v',
        label: t('ctx.flipV'),
        icon: 'flip-v',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-flip-v',
        onSelect: actions.onFlipV,
      },
      {
        kind: 'action',
        id: 'rotate-90',
        label: t('ctx.rotate90'),
        icon: 'rotate-cw',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-rotate-90',
        onSelect: actions.onRotate90,
      },
      { kind: 'separator', id: 'sep-sel-2' },
    )

    if (input.canPaste) {
      items.push({
        kind: 'action',
        id: 'paste',
        label: t('selBar.extra.paste'),
        icon: 'paste',
        shortcut: 'Ctrl+V',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-paste',
        onSelect: actions.onPasteHere,
      })
    }

    items.push(
      {
        kind: 'action',
        id: 'invert-selection',
        label: t('ctx.invertSelection'),
        icon: 'invert',
        shortcut: 'Ctrl+Shift+I',
        testId: 'ctx-canvas-invert',
        onSelect: actions.onInvertSelection,
      },
      {
        kind: 'action',
        id: 'deselect',
        label: t('ctx.deselect'),
        icon: 'close',
        shortcut: 'Ctrl+D',
        testId: 'ctx-canvas-deselect',
        onSelect: actions.onDeselect,
      },
      { kind: 'separator', id: 'sep-sel-3' },
      {
        kind: 'action',
        id: 'clear',
        label: t('selBar.extra.clear'),
        icon: 'trash',
        shortcut: 'Del',
        danger: true,
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-clear',
        onSelect: actions.onClearSelectionOrLayer,
      },
    )

    return {
      anchor: input.anchor,
      title: t('ctx.selection.aria'),
      subtitle: coordSubtitle,
      ariaLabel: t('ctx.selection.aria'),
      items,
      returnFocusTo: input.returnFocusTo,
    }
  }

  if (input.sampledHex !== null) {
    items.push({
      kind: 'action',
      id: 'sample-color',
      label: t('ctx.eyedropperSample'),
      icon: 'eyedropper',
      shortcut: input.sampledHex.toUpperCase(),
      testId: 'ctx-canvas-sample-color',
      onSelect: actions.onSampleColor,
    })
  }

  if (input.canPaste) {
    items.push({
      kind: 'action',
      id: 'paste',
      label: t('selBar.extra.paste'),
      icon: 'paste',
      shortcut: 'Ctrl+V',
      disabled: input.layerLocked,
      disabledReason: lockedReason,
      testId: 'ctx-canvas-paste',
      onSelect: actions.onPasteHere,
    })
  }

  if (items.length > 0) {
    items.push({ kind: 'separator', id: 'sep-canvas-1' })
  }

  items.push({
    kind: 'action',
    id: 'select-all',
    label: t('ctx.selectAll'),
    icon: 'select-all',
    shortcut: 'Ctrl+A',
    testId: 'ctx-canvas-select-all',
    onSelect: actions.onSelectAll,
  })

  if (input.hasSelection) {
    items.push(
      {
        kind: 'action',
        id: 'invert-selection',
        label: t('ctx.invertSelection'),
        icon: 'invert',
        shortcut: 'Ctrl+Shift+I',
        testId: 'ctx-canvas-invert',
        onSelect: actions.onInvertSelection,
      },
      {
        kind: 'action',
        id: 'deselect',
        label: t('ctx.deselect'),
        icon: 'close',
        shortcut: 'Ctrl+D',
        testId: 'ctx-canvas-deselect',
        onSelect: actions.onDeselect,
      },
    )
  }

  if (input.hasActiveLayerPixels) {
    items.push(
      { kind: 'separator', id: 'sep-canvas-2' },
      {
        kind: 'action',
        id: 'flip-h',
        label: t('ctx.flipH'),
        icon: 'flip-h',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-flip-h',
        onSelect: actions.onFlipH,
      },
      {
        kind: 'action',
        id: 'flip-v',
        label: t('ctx.flipV'),
        icon: 'flip-v',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-flip-v',
        onSelect: actions.onFlipV,
      },
      {
        kind: 'action',
        id: 'clear-layer',
        label: t('ctx.clearLayer'),
        icon: 'trash',
        danger: true,
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-canvas-clear',
        onSelect: actions.onClearSelectionOrLayer,
      },
    )
  }

  items.push(
    { kind: 'separator', id: 'sep-canvas-3' },
    {
      kind: 'action',
      id: 'pixel-grid',
      label: t('ctx.togglePixelGrid'),
      icon: 'grid',
      checked: input.showPixelGrid,
      testId: 'ctx-canvas-pixel-grid',
      onSelect: actions.onTogglePixelGrid,
    },
    {
      kind: 'action',
      id: 'fit-view',
      label: t('ctx.fitView'),
      icon: 'fit-view',
      testId: 'ctx-canvas-fit-view',
      onSelect: actions.onFitView,
    },
    { kind: 'separator', id: 'sep-canvas-4' },
    {
      kind: 'action',
      id: 'undo',
      label: t('ctx.undo'),
      icon: 'undo',
      shortcut: 'Ctrl+Z',
      disabled: !input.canUndo,
      disabledReason: !input.canUndo ? t('ctx.reason.nothingToUndo') : undefined,
      testId: 'ctx-canvas-undo',
      onSelect: actions.onUndo,
    },
    {
      kind: 'action',
      id: 'redo',
      label: t('ctx.redo'),
      icon: 'redo',
      shortcut: 'Ctrl+Y',
      disabled: !input.canRedo,
      disabledReason: !input.canRedo ? t('ctx.reason.nothingToRedo') : undefined,
      testId: 'ctx-canvas-redo',
      onSelect: actions.onRedo,
    },
  )

  return {
    anchor: input.anchor,
    title: t('ctx.canvas.aria'),
    subtitle: coordSubtitle,
    ariaLabel: t('ctx.canvas.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface TilesetItemContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly tilesetName: string
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onRename: () => void
    readonly onDuplicate: () => void
    readonly onPaintInTilemap?: () => void
    readonly onExport: () => void
    readonly onDelete: () => void
  }
}

export function buildTilesetItemContextMenu(input: TilesetItemContextInput): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = [
    {
      kind: 'action',
      id: 'rename-tileset',
      label: t('ctx.tileset.rename'),
      icon: 'edit',
      testId: 'ctx-tileset-rename',
      onSelect: input.actions.onRename,
    },
    {
      kind: 'action',
      id: 'duplicate-tileset',
      label: t('ctx.tileset.duplicate'),
      icon: 'duplicate',
      testId: 'ctx-tileset-duplicate',
      onSelect: input.actions.onDuplicate,
    },
  ]
  if (input.actions.onPaintInTilemap) {
    items.push({
      kind: 'action',
      id: 'paint-in-tilemap',
      label: t('ctx.tileset.paintInTilemap'),
      icon: 'brush',
      testId: 'ctx-tileset-paint',
      onSelect: input.actions.onPaintInTilemap,
    })
  }
  items.push(
    {
      kind: 'action',
      id: 'export-tileset',
      label: t('ctx.tileset.export'),
      icon: 'export',
      testId: 'ctx-tileset-export',
      onSelect: input.actions.onExport,
    },
    { kind: 'separator', id: 'sep-ts-1' },
    {
      kind: 'action',
      id: 'delete-tileset',
      label: t('ctx.tileset.delete'),
      icon: 'trash',
      danger: true,
      testId: 'ctx-tileset-delete',
      onSelect: input.actions.onDelete,
    },
  )
  return {
    anchor: input.anchor,
    title: input.tilesetName,
    ariaLabel: t('ctx.tileset.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface TilesetTileContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly tileName: string
  readonly canMoveUp?: boolean
  readonly canMoveDown?: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onEditProps?: () => void
    readonly onDuplicate?: () => void
    readonly onTrimBounds?: () => void
    readonly onMoveUp?: () => void
    readonly onMoveDown?: () => void
    readonly onPaintInTilemap?: () => void
    readonly onDelete?: () => void
  }
}

export function buildTilesetTileContextMenu(input: TilesetTileContextInput): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = []

  if (input.actions.onEditProps) {
    items.push({
      kind: 'action',
      id: 'edit-tile-props',
      label: t('ctx.tile.editProps'),
      icon: 'sliders',
      testId: 'ctx-tile-edit-props',
      onSelect: input.actions.onEditProps,
    })
  }
  if (input.actions.onDuplicate) {
    items.push({
      kind: 'action',
      id: 'duplicate-tile',
      label: t('ctx.tile.duplicate'),
      icon: 'duplicate',
      testId: 'ctx-tile-duplicate',
      onSelect: input.actions.onDuplicate,
    })
  }
  if (input.actions.onTrimBounds) {
    items.push({
      kind: 'action',
      id: 'trim-tile',
      label: t('ctx.tile.trimBounds'),
      icon: 'resize',
      testId: 'ctx-tile-trim',
      onSelect: input.actions.onTrimBounds,
    })
  }
  if (input.actions.onPaintInTilemap) {
    items.push({
      kind: 'action',
      id: 'paint-tile',
      label: t('ctx.tileset.paintInTilemap'),
      icon: 'brush',
      testId: 'ctx-tile-paint',
      onSelect: input.actions.onPaintInTilemap,
    })
  }
  if (input.canMoveUp && input.actions.onMoveUp) {
    items.push({
      kind: 'action',
      id: 'move-tile-up',
      label: t('ctx.tile.moveUp'),
      icon: 'up',
      testId: 'ctx-tile-move-up',
      onSelect: input.actions.onMoveUp,
    })
  }
  if (input.canMoveDown && input.actions.onMoveDown) {
    items.push({
      kind: 'action',
      id: 'move-tile-down',
      label: t('ctx.tile.moveDown'),
      icon: 'down',
      testId: 'ctx-tile-move-down',
      onSelect: input.actions.onMoveDown,
    })
  }
  if (input.actions.onDelete) {
    if (items.length > 0) items.push({ kind: 'separator', id: 'sep-tile-1' })
    items.push({
      kind: 'action',
      id: 'delete-tile',
      label: t('ctx.tile.delete'),
      icon: 'trash',
      danger: true,
      testId: 'ctx-tile-delete',
      onSelect: input.actions.onDelete,
    })
  }

  return {
    anchor: input.anchor,
    title: input.tileName,
    ariaLabel: t('ctx.tile.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface ClassicTilesetSlotContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly slotIndex: number
  readonly tileLabel: string
  readonly isBlankSlot: boolean
  readonly canModifyLayer: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onSelectTile: () => void
    readonly onInsertGapAfter: () => void
    readonly onRemoveBlankSlot: () => void
  }
}

export function buildClassicTilesetSlotContextMenu(
  input: ClassicTilesetSlotContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const lockedReason = !input.canModifyLayer ? t('ctx.reason.lockedLayer') : undefined
  const items: ContextMenuEntry[] = [
    {
      kind: 'action',
      id: 'select-tile',
      label: t('ctx.tile.select'),
      icon: 'tiles',
      testId: 'ctx-classic-tile-select',
      onSelect: input.actions.onSelectTile,
    },
    { kind: 'separator', id: 'sep-classic-tile-1' },
    {
      kind: 'action',
      id: 'insert-gap',
      label: t('ctx.tile.insertGapAfter'),
      icon: 'plus',
      disabled: !input.canModifyLayer,
      disabledReason: lockedReason,
      testId: 'ctx-classic-tile-insert-gap',
      onSelect: input.actions.onInsertGapAfter,
    },
  ]

  if (input.isBlankSlot) {
    items.push({
      kind: 'action',
      id: 'remove-gap',
      label: t('ctx.tile.removeBlankSlot'),
      icon: 'trash',
      danger: true,
      disabled: !input.canModifyLayer,
      disabledReason: lockedReason,
      testId: 'ctx-classic-tile-remove-gap',
      onSelect: input.actions.onRemoveBlankSlot,
    })
  }

  return {
    anchor: input.anchor,
    title: input.tileLabel,
    subtitle: `#${input.slotIndex}`,
    ariaLabel: t('ctx.tile.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface TilesetSheetCanvasContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly slicingMode: 'grid' | 'atlas'
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onResliceOrDetect: () => void
    readonly onZoomIn: () => void
    readonly onZoomOut: () => void
    readonly onFitView: () => void
  }
}

export function buildTilesetSheetCanvasContextMenu(
  input: TilesetSheetCanvasContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  return {
    anchor: input.anchor,
    title: t('ctx.tilesetCanvas.aria'),
    ariaLabel: t('ctx.tilesetCanvas.aria'),
    returnFocusTo: input.returnFocusTo,
    items: [
      {
        kind: 'action',
        id: 'slice-or-detect',
        label:
          input.slicingMode === 'atlas'
            ? t('ctx.tilesetCanvas.autoDetect')
            : t('ctx.tilesetCanvas.reslice'),
        icon: input.slicingMode === 'atlas' ? 'magic' : 'grid',
        testId: 'ctx-tileset-canvas-slice',
        onSelect: input.actions.onResliceOrDetect,
      },
      { kind: 'separator', id: 'sep-tsc-1' },
      {
        kind: 'action',
        id: 'zoom-in',
        label: t('ctx.tilesetCanvas.zoomIn'),
        icon: 'plus',
        testId: 'ctx-tileset-canvas-zoom-in',
        onSelect: input.actions.onZoomIn,
      },
      {
        kind: 'action',
        id: 'zoom-out',
        label: t('ctx.tilesetCanvas.zoomOut'),
        icon: 'minus',
        testId: 'ctx-tileset-canvas-zoom-out',
        onSelect: input.actions.onZoomOut,
      },
      {
        kind: 'action',
        id: 'fit-view',
        label: t('ctx.fitView'),
        icon: 'fit-view',
        testId: 'ctx-tileset-canvas-fit',
        onSelect: input.actions.onFitView,
      },
    ],
  }
}

export interface TilemapCanvasContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly col: number | null
  readonly row: number | null
  readonly hasCellAtPointer: boolean
  readonly hasSelection: boolean
  readonly insideSelection: boolean
  readonly hasClipboard: boolean
  readonly pasteArmed: boolean
  readonly layerLocked: boolean
  readonly showGrid: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onPickTileHere: () => void
    readonly onPasteHere: () => void
    readonly onCancelPaste: () => void
    readonly onEraseCellHere: () => void
    readonly onCopySelection: () => void
    readonly onCutSelection: () => void
    readonly onDeleteSelection: () => void
    readonly onFlipSelectionH: () => void
    readonly onFlipSelectionV: () => void
    readonly onRotateSelectionCw: () => void
    readonly onDeselect: () => void
    readonly onSelectAll: () => void
    readonly onToggleGrid: () => void
    readonly onFitView: () => void
  }
}

export function buildTilemapCanvasContextMenu(
  input: TilemapCanvasContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const { actions } = input
  const lockedReason = input.layerLocked ? t('ctx.reason.lockedLayer') : undefined
  const subtitle =
    input.col !== null && input.row !== null ? `${input.col}, ${input.row}` : undefined
  const items: ContextMenuEntry[] = []

  if (input.insideSelection) {
    items.push(
      {
        kind: 'action',
        id: 'copy-selection',
        label: t('tmw.copySelection'),
        icon: 'copy',
        shortcut: 'Ctrl+C',
        testId: 'ctx-tm-copy',
        onSelect: actions.onCopySelection,
      },
      {
        kind: 'action',
        id: 'cut-selection',
        label: t('tmw.cutSelection'),
        icon: 'cut',
        shortcut: 'Ctrl+X',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-tm-cut',
        onSelect: actions.onCutSelection,
      },
      {
        kind: 'action',
        id: 'flip-sel-h',
        label: t('ctx.tilemap.flipSelectionH'),
        icon: 'flip-h',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-tm-flip-h',
        onSelect: actions.onFlipSelectionH,
      },
      {
        kind: 'action',
        id: 'flip-sel-v',
        label: t('ctx.tilemap.flipSelectionV'),
        icon: 'flip-v',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-tm-flip-v',
        onSelect: actions.onFlipSelectionV,
      },
      {
        kind: 'action',
        id: 'rotate-sel-cw',
        label: t('ctx.tilemap.rotateSelectionCw'),
        icon: 'rotate-cw',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-tm-rotate-cw',
        onSelect: actions.onRotateSelectionCw,
      },
      { kind: 'separator', id: 'sep-tm-sel-1' },
    )
    if (input.hasClipboard) {
      items.push({
        kind: 'action',
        id: 'paste-here',
        label: t('ctx.tilemap.pasteHere'),
        icon: 'paste',
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-tm-paste-here',
        onSelect: actions.onPasteHere,
      })
    }
    items.push(
      {
        kind: 'action',
        id: 'deselect',
        label: t('ctx.deselect'),
        icon: 'close',
        shortcut: 'Esc',
        testId: 'ctx-tm-deselect',
        onSelect: actions.onDeselect,
      },
      {
        kind: 'action',
        id: 'delete-selection',
        label: t('tmw.deleteSelection'),
        icon: 'trash',
        shortcut: 'Del',
        danger: true,
        disabled: input.layerLocked,
        disabledReason: lockedReason,
        testId: 'ctx-tm-delete-selection',
        onSelect: actions.onDeleteSelection,
      },
    )
    return {
      anchor: input.anchor,
      title: t('ctx.selection.aria'),
      subtitle,
      ariaLabel: t('ctx.selection.aria'),
      items,
      returnFocusTo: input.returnFocusTo,
    }
  }

  if (input.hasCellAtPointer) {
    items.push({
      kind: 'action',
      id: 'pick-tile',
      label: t('ctx.tilemap.pickTile'),
      icon: 'eyedropper',
      testId: 'ctx-tm-pick-tile',
      onSelect: actions.onPickTileHere,
    })
  }

  if (input.hasClipboard && input.col !== null && input.row !== null) {
    items.push({
      kind: 'action',
      id: 'paste-here',
      label: t('ctx.tilemap.pasteHere'),
      icon: 'paste',
      disabled: input.layerLocked,
      disabledReason: lockedReason,
      testId: 'ctx-tm-paste-here',
      onSelect: actions.onPasteHere,
    })
  }

  if (input.pasteArmed) {
    items.push({
      kind: 'action',
      id: 'cancel-paste',
      label: t('tmw.cancelPaste'),
      icon: 'close',
      shortcut: 'Esc',
      testId: 'ctx-tm-cancel-paste',
      onSelect: actions.onCancelPaste,
    })
  }

  if (input.hasCellAtPointer) {
    items.push({
      kind: 'action',
      id: 'erase-cell',
      label: t('ctx.tilemap.eraseCell'),
      icon: 'eraser',
      danger: true,
      disabled: input.layerLocked,
      disabledReason: lockedReason,
      testId: 'ctx-tm-erase-cell',
      onSelect: actions.onEraseCellHere,
    })
  }

  if (items.length > 0) items.push({ kind: 'separator', id: 'sep-tm-1' })

  items.push({
    kind: 'action',
    id: 'select-all',
    label: t('tmw.selectAll'),
    icon: 'select-all',
    shortcut: 'Ctrl+A',
    testId: 'ctx-tm-select-all',
    onSelect: actions.onSelectAll,
  })

  if (input.hasSelection) {
    items.push({
      kind: 'action',
      id: 'deselect',
      label: t('ctx.deselect'),
      icon: 'close',
      testId: 'ctx-tm-deselect',
      onSelect: actions.onDeselect,
    })
  }

  items.push(
    { kind: 'separator', id: 'sep-tm-2' },
    {
      kind: 'action',
      id: 'toggle-grid',
      label: t('tmw.toggleGrid'),
      icon: 'grid',
      checked: input.showGrid,
      testId: 'ctx-tm-toggle-grid',
      onSelect: actions.onToggleGrid,
    },
    {
      kind: 'action',
      id: 'fit-view',
      label: t('ctx.fitView'),
      icon: 'fit-view',
      testId: 'ctx-tm-fit-view',
      onSelect: actions.onFitView,
    },
  )

  return {
    anchor: input.anchor,
    title: t('ctx.tilemap.canvasAria'),
    subtitle,
    ariaLabel: t('ctx.tilemap.canvasAria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface TilemapLayerContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly layerName: string
  readonly visible: boolean
  readonly locked: boolean
  readonly canMoveUp: boolean
  readonly canMoveDown: boolean
  readonly canDelete: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onRename: () => void
    readonly onToggleVisible: () => void
    readonly onToggleLocked: () => void
    readonly onDuplicate: () => void
    readonly onMoveUp: () => void
    readonly onMoveDown: () => void
    readonly onAddLayer: () => void
    readonly onDelete: () => void
  }
}

export function buildTilemapLayerContextMenu(
  input: TilemapLayerContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = [
    {
      kind: 'action',
      id: 'rename-layer',
      label: t('ctx.layer.rename'),
      icon: 'edit',
      testId: 'ctx-tm-layer-rename',
      onSelect: input.actions.onRename,
    },
    {
      kind: 'action',
      id: 'duplicate-layer',
      label: t('ctx.tilemap.layerDuplicate'),
      icon: 'duplicate',
      testId: 'ctx-tm-layer-duplicate',
      onSelect: input.actions.onDuplicate,
    },
    {
      kind: 'action',
      id: 'add-layer',
      label: t('ctx.tilemap.layerAdd'),
      icon: 'plus',
      testId: 'ctx-tm-layer-add',
      onSelect: input.actions.onAddLayer,
    },
    { kind: 'separator', id: 'sep-tml-1' },
    {
      kind: 'action',
      id: 'toggle-visible',
      label: input.visible ? t('ctx.tilemap.layerHide') : t('ctx.tilemap.layerShow'),
      icon: input.visible ? 'eye-off' : 'eye',
      testId: 'ctx-tm-layer-visibility',
      onSelect: input.actions.onToggleVisible,
    },
    {
      kind: 'action',
      id: 'toggle-lock',
      label: input.locked ? t('ctx.tilemap.layerUnlock') : t('ctx.tilemap.layerLock'),
      icon: input.locked ? 'unlock' : 'lock',
      testId: 'ctx-tm-layer-lock',
      onSelect: input.actions.onToggleLocked,
    },
  ]

  if (input.canMoveUp) {
    items.push({
      kind: 'action',
      id: 'move-up',
      label: t('tmw.moveLayerUp'),
      icon: 'up',
      testId: 'ctx-tm-layer-up',
      onSelect: input.actions.onMoveUp,
    })
  }
  if (input.canMoveDown) {
    items.push({
      kind: 'action',
      id: 'move-down',
      label: t('tmw.moveLayerDown'),
      icon: 'down',
      testId: 'ctx-tm-layer-down',
      onSelect: input.actions.onMoveDown,
    })
  }

  items.push(
    { kind: 'separator', id: 'sep-tml-2' },
    {
      kind: 'action',
      id: 'delete-layer',
      label: t('ctx.tilemap.layerDelete'),
      icon: 'trash',
      danger: true,
      disabled: !input.canDelete,
      disabledReason: !input.canDelete ? t('ctx.reason.singleLayer') : undefined,
      testId: 'ctx-tm-layer-delete',
      onSelect: input.actions.onDelete,
    },
  )

  return {
    anchor: input.anchor,
    title: input.layerName,
    ariaLabel: t('ctx.tilemap.layerAria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface TilePaletteTileContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly tileName: string
  readonly hasTransformApplied: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onSelectTile: () => void
    readonly onEditProperties?: () => void
    readonly onFlipH: () => void
    readonly onFlipV: () => void
    readonly onRotateCw: () => void
    readonly onResetTransform: () => void
  }
}

export function buildTilePaletteTileContextMenu(
  input: TilePaletteTileContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = [
    {
      kind: 'action',
      id: 'select-tile',
      label: t('ctx.tile.select'),
      icon: 'tiles',
      testId: 'ctx-tm-palette-select',
      onSelect: input.actions.onSelectTile,
    },
  ]
  if (input.actions.onEditProperties) {
    items.push({
      kind: 'action',
      id: 'edit-props',
      label: t('ctx.tile.editProps'),
      icon: 'sliders',
      testId: 'ctx-tm-palette-edit-props',
      onSelect: input.actions.onEditProperties,
    })
  }
  items.push(
    { kind: 'separator', id: 'sep-tmp-1' },
    {
      kind: 'action',
      id: 'flip-h',
      label: t('tmw.flipH'),
      icon: 'flip-h',
      testId: 'ctx-tm-palette-flip-h',
      onSelect: input.actions.onFlipH,
    },
    {
      kind: 'action',
      id: 'flip-v',
      label: t('tmw.flipV'),
      icon: 'flip-v',
      testId: 'ctx-tm-palette-flip-v',
      onSelect: input.actions.onFlipV,
    },
    {
      kind: 'action',
      id: 'rotate-cw',
      label: t('tmw.rotate90'),
      icon: 'rotate-cw',
      testId: 'ctx-tm-palette-rotate',
      onSelect: input.actions.onRotateCw,
    },
  )
  if (input.hasTransformApplied) {
    items.push({
      kind: 'action',
      id: 'reset-transform',
      label: t('tmw.resetTransform'),
      icon: 'restore',
      testId: 'ctx-tm-palette-reset',
      onSelect: input.actions.onResetTransform,
    })
  }
  return {
    anchor: input.anchor,
    title: input.tileName,
    ariaLabel: t('ctx.tile.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface GalleryCardContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly title: string
  readonly inTrash: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onOpen?: () => void
    readonly onDuplicate?: () => void
    readonly onRename?: () => void
    readonly onInfo?: () => void
    readonly onTrashOrDelete: () => void
    readonly onRestore?: () => void
  }
}

export function buildGalleryCardContextMenu(input: GalleryCardContextInput): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = []

  if (input.inTrash) {
    if (input.actions.onRestore) {
      items.push({
        kind: 'action',
        id: 'restore',
        label: t('ctx.gallery.restore'),
        icon: 'restore',
        testId: 'ctx-gallery-restore',
        onSelect: input.actions.onRestore,
      })
    }
    if (input.actions.onInfo) {
      items.push({
        kind: 'action',
        id: 'info',
        label: t('ctx.gallery.info'),
        icon: 'info',
        testId: 'ctx-gallery-info',
        onSelect: input.actions.onInfo,
      })
    }
    items.push(
      { kind: 'separator', id: 'sep-gal-trash' },
      {
        kind: 'action',
        id: 'delete-forever',
        label: t('ctx.gallery.deleteForever'),
        icon: 'trash',
        danger: true,
        testId: 'ctx-gallery-delete-forever',
        onSelect: input.actions.onTrashOrDelete,
      },
    )
  } else {
    if (input.actions.onOpen) {
      items.push({
        kind: 'action',
        id: 'open',
        label: t('ctx.gallery.open'),
        icon: 'doc',
        testId: 'ctx-gallery-open',
        onSelect: input.actions.onOpen,
      })
    }
    if (input.actions.onDuplicate) {
      items.push({
        kind: 'action',
        id: 'duplicate',
        label: t('ctx.gallery.duplicate'),
        icon: 'duplicate',
        testId: 'ctx-gallery-duplicate',
        onSelect: input.actions.onDuplicate,
      })
    }
    if (input.actions.onRename) {
      items.push({
        kind: 'action',
        id: 'rename',
        label: t('ctx.gallery.rename'),
        icon: 'edit',
        testId: 'ctx-gallery-rename',
        onSelect: input.actions.onRename,
      })
    }
    if (input.actions.onInfo) {
      items.push({
        kind: 'action',
        id: 'info',
        label: t('ctx.gallery.info'),
        icon: 'info',
        testId: 'ctx-gallery-info',
        onSelect: input.actions.onInfo,
      })
    }
    items.push(
      { kind: 'separator', id: 'sep-gal-card' },
      {
        kind: 'action',
        id: 'delete',
        label: t('ctx.gallery.delete'),
        icon: 'trash',
        danger: true,
        testId: 'ctx-gallery-delete',
        onSelect: input.actions.onTrashOrDelete,
      },
    )
  }

  return {
    anchor: input.anchor,
    title: input.title,
    ariaLabel: t('ctx.gallery.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface GalleryFolderContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly folderName: string
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onOpen: () => void
    readonly onRename: () => void
    readonly onDelete: () => void
  }
}

export function buildGalleryFolderContextMenu(
  input: GalleryFolderContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  return {
    anchor: input.anchor,
    title: input.folderName,
    ariaLabel: t('ctx.gallery.aria'),
    returnFocusTo: input.returnFocusTo,
    items: [
      {
        kind: 'action',
        id: 'open-folder',
        label: t('ctx.gallery.open'),
        icon: 'folder',
        testId: 'ctx-gallery-folder-open',
        onSelect: input.actions.onOpen,
      },
      {
        kind: 'action',
        id: 'rename-folder',
        label: t('ctx.gallery.rename'),
        icon: 'edit',
        testId: 'ctx-gallery-folder-rename',
        onSelect: input.actions.onRename,
      },
      { kind: 'separator', id: 'sep-gal-folder' },
      {
        kind: 'action',
        id: 'delete-folder',
        label: t('ctx.gallery.deleteForever'),
        icon: 'trash',
        danger: true,
        testId: 'ctx-gallery-folder-delete',
        onSelect: input.actions.onDelete,
      },
    ],
  }
}

export interface GalleryBackgroundContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly canCreateFolder: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onNewArtwork: () => void
    readonly onNewFolder: () => void
  }
}

export function buildGalleryBackgroundContextMenu(
  input: GalleryBackgroundContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = [
    {
      kind: 'action',
      id: 'new-artwork',
      label: t('ctx.gallery.newArtwork'),
      icon: 'new',
      testId: 'ctx-gallery-new-artwork',
      onSelect: input.actions.onNewArtwork,
    },
  ]
  if (input.canCreateFolder) {
    items.push({
      kind: 'action',
      id: 'new-folder',
      label: t('ctx.gallery.newFolder'),
      icon: 'folder-plus',
      testId: 'ctx-gallery-new-folder',
      onSelect: input.actions.onNewFolder,
    })
  }
  return {
    anchor: input.anchor,
    title: t('ctx.gallery.aria'),
    ariaLabel: t('ctx.gallery.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface PaletteSwatchContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly hex: string
  readonly swatchIndex: number
  readonly canRemove: boolean
  readonly canAddActive: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onSelectColor: () => void
    readonly onCopyHex: () => void
    readonly onAddActiveColor?: () => void
    readonly onRemoveSwatch?: () => void
  }
}

export function buildPaletteSwatchContextMenu(
  input: PaletteSwatchContextInput,
): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const hexUpper = input.hex.toUpperCase()
  const items: ContextMenuEntry[] = [
    {
      kind: 'action',
      id: 'select-swatch',
      label: t('ctx.palette.selectColor'),
      icon: 'brush',
      testId: 'ctx-palette-select',
      onSelect: input.actions.onSelectColor,
    },
    {
      kind: 'action',
      id: 'copy-hex',
      label: t('ctx.palette.copyHex', { hex: hexUpper }),
      icon: 'copy',
      testId: 'ctx-palette-copy-hex',
      onSelect: input.actions.onCopyHex,
    },
  ]
  if (input.canAddActive && input.actions.onAddActiveColor) {
    items.push({
      kind: 'action',
      id: 'add-active-color',
      label: t('ctx.palette.addActive'),
      icon: 'plus',
      testId: 'ctx-palette-add-active',
      onSelect: input.actions.onAddActiveColor,
    })
  }
  if (input.canRemove && input.actions.onRemoveSwatch) {
    items.push(
      { kind: 'separator', id: 'sep-pal-1' },
      {
        kind: 'action',
        id: 'remove-swatch',
        label: t('ctx.palette.removeSwatch'),
        icon: 'trash',
        danger: true,
        testId: 'ctx-palette-remove',
        onSelect: input.actions.onRemoveSwatch,
      },
    )
  }
  return {
    anchor: input.anchor,
    title: hexUpper,
    subtitle: `#${input.swatchIndex}`,
    ariaLabel: t('ctx.palette.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}

export interface ReferenceContextInput {
  readonly locale: StudioLocale
  readonly anchor: ContextMenuAnchor
  readonly referenceName: string
  readonly pinned: boolean
  readonly sampling: 'pixelated' | 'smooth'
  readonly canSampleAtPoint: boolean
  readonly returnFocusTo?: HTMLElement | null
  readonly actions: {
    readonly onSampleAtPoint?: () => void
    readonly onTogglePin: () => void
    readonly onToggleSampling: () => void
    readonly onAddReference: () => void
    readonly onRemoveReference: () => void
  }
}

export function buildReferenceContextMenu(input: ReferenceContextInput): ContextMenuRequest {
  const t = makeTranslator(input.locale)
  const items: ContextMenuEntry[] = []
  if (input.canSampleAtPoint && input.actions.onSampleAtPoint) {
    items.push({
      kind: 'action',
      id: 'sample-ref',
      label: t('ctx.reference.sampleColor'),
      icon: 'eyedropper',
      testId: 'ctx-reference-sample',
      onSelect: input.actions.onSampleAtPoint,
    })
  }
  items.push(
    {
      kind: 'action',
      id: 'toggle-pin',
      label: input.pinned ? t('ctx.reference.dock') : t('ctx.reference.float'),
      icon: 'board',
      testId: 'ctx-reference-pin',
      onSelect: input.actions.onTogglePin,
    },
    {
      kind: 'action',
      id: 'toggle-sampling',
      label:
        input.sampling === 'pixelated'
          ? t('ctx.reference.smoothSampling')
          : t('ctx.reference.sharpSampling'),
      icon: 'pixel-perfect',
      testId: 'ctx-reference-sampling',
      onSelect: input.actions.onToggleSampling,
    },
    { kind: 'separator', id: 'sep-ref-1' },
    {
      kind: 'action',
      id: 'add-reference',
      label: t('ctx.reference.add'),
      icon: 'plus',
      testId: 'ctx-reference-add',
      onSelect: input.actions.onAddReference,
    },
    {
      kind: 'action',
      id: 'remove-reference',
      label: t('ctx.reference.remove'),
      icon: 'trash',
      danger: true,
      testId: 'ctx-reference-remove',
      onSelect: input.actions.onRemoveReference,
    },
  )
  return {
    anchor: input.anchor,
    title: input.referenceName,
    ariaLabel: t('ctx.reference.aria'),
    items,
    returnFocusTo: input.returnFocusTo,
  }
}
