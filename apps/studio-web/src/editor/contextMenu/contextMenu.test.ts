import { describe, expect, it, vi } from 'vitest'
import { createDocument } from '@pxlb/document'
import {
  computeContextMenuPosition,
  isContextMenuKeyEvent,
  isEditableContextTarget,
  type ContextMenuActionItem,
} from './contextMenuTypes'
import {
  buildClassicCanvasContextMenu,
  buildClassicTilesetSlotContextMenu,
  buildGalleryBackgroundContextMenu,
  buildGalleryCardContextMenu,
  buildGalleryFolderContextMenu,
  buildPaletteSwatchContextMenu,
  buildReferenceContextMenu,
  buildTilemapCanvasContextMenu,
  buildTilemapLayerContextMenu,
  buildTilePaletteTileContextMenu,
  buildTilesetItemContextMenu,
  buildTilesetSheetCanvasContextMenu,
  buildTilesetTileContextMenu,
} from './contextMenuProviders'
import {
  createTilesetFromClassic2D,
  duplicateTilesetInDocument,
} from '../tilemap/tilemapEngine'

const noop = () => {}

function actionItems(
  entries: ReturnType<typeof buildClassicCanvasContextMenu>['items'],
): ContextMenuActionItem[] {
  return entries.filter((entry): entry is ContextMenuActionItem => entry.kind === 'action')
}

describe('contextMenuTypes utilities', () => {
  it('places menu cleanly near pointer and flips when overflowing viewport edges', () => {
    const standard = computeContextMenuPosition(
      { clientX: 120, clientY: 140 },
      { width: 220, height: 240 },
      { width: 1280, height: 800 },
    )
    expect(standard).toEqual({ left: 122, top: 142, maxHeight: 784 })

    const nearBottomRight = computeContextMenuPosition(
      { clientX: 1260, clientY: 790 },
      { width: 220, height: 240 },
      { width: 1280, height: 800 },
    )
    expect(nearBottomRight.left).toBeLessThanOrEqual(1280 - 8 - 220)
    expect(nearBottomRight.top).toBeLessThanOrEqual(800 - 8 - 240)
    expect(nearBottomRight.left).toBeGreaterThanOrEqual(8)
    expect(nearBottomRight.top).toBeGreaterThanOrEqual(8)
  })

  it('clamps menu inside compact mobile viewports without clipping past screen bounds', () => {
    const mobile = computeContextMenuPosition(
      { clientX: 380, clientY: 830 },
      { width: 260, height: 320 },
      { width: 390, height: 844 },
    )
    expect(mobile.left).toBeGreaterThanOrEqual(8)
    expect(mobile.left + 260).toBeLessThanOrEqual(390 - 8)
    expect(mobile.top).toBeGreaterThanOrEqual(8)
    expect(mobile.top + 320).toBeLessThanOrEqual(844 - 8)
  })

  it('recognizes ContextMenu and Shift+F10 keyboard shortcuts without modifier collisions', () => {
    expect(isContextMenuKeyEvent({ key: 'ContextMenu' })).toBe(true)
    expect(isContextMenuKeyEvent({ key: 'F10', shiftKey: true })).toBe(true)
    expect(isContextMenuKeyEvent({ key: 'F10', shiftKey: false })).toBe(false)
    expect(isContextMenuKeyEvent({ key: 'F10', shiftKey: true, ctrlKey: true })).toBe(false)
    expect(isContextMenuKeyEvent({ key: 'ContextMenu', altKey: true })).toBe(false)
  })

  it('distinguishes editable inputs from canvas/workspace elements', () => {
    class MockElement implements EventTarget {
      readonly tagName: string
      readonly type?: string
      readonly isContentEditable: boolean
      readonly nativeAttr: boolean
      constructor(
        tagName: string,
        opts?: { type?: string; isContentEditable?: boolean; nativeAttr?: boolean },
      ) {
        this.tagName = tagName
        this.type = opts?.type
        this.isContentEditable = Boolean(opts?.isContentEditable)
        this.nativeAttr = Boolean(opts?.nativeAttr)
      }
      addEventListener() {}
      removeEventListener() {}
      dispatchEvent() {
        return true
      }
      closest(selector: string): MockElement | null {
        if (selector.includes('data-native-contextmenu') && this.nativeAttr) return this
        if (
          selector.includes('textarea') &&
          (this.tagName === 'TEXTAREA' || this.tagName === 'INPUT' || this.isContentEditable)
        ) {
          return this
        }
        return null
      }
    }

    const origElement = globalThis.Element
    ;(globalThis as unknown as { Element: unknown }).Element = MockElement
    try {
      expect(isEditableContextTarget(new MockElement('INPUT', { type: 'text' }))).toBe(true)
      expect(isEditableContextTarget(new MockElement('INPUT', { type: 'search' }))).toBe(true)
      expect(isEditableContextTarget(new MockElement('TEXTAREA'))).toBe(true)
      expect(isEditableContextTarget(new MockElement('DIV', { isContentEditable: true }))).toBe(
        true,
      )
      expect(isEditableContextTarget(new MockElement('INPUT', { type: 'range' }))).toBe(false)
      expect(isEditableContextTarget(new MockElement('CANVAS'))).toBe(false)
      expect(isEditableContextTarget(new MockElement('BUTTON'))).toBe(false)
      expect(isEditableContextTarget(null)).toBe(false)
    } finally {
      ;(globalThis as unknown as { Element: unknown }).Element = origElement
    }
  })
})

describe('contextMenuProviders', () => {
  it('provides contextual Classic Canvas actions based on pointer selection, pixels, and transform mode', () => {
    const baseActions = {
      onSampleColor: noop,
      onCutSelection: noop,
      onCopySelection: noop,
      onPasteHere: noop,
      onDuplicateSelection: noop,
      onEnterTransform: noop,
      onFlipH: noop,
      onFlipV: noop,
      onRotate90: noop,
      onSelectAll: noop,
      onInvertSelection: noop,
      onDeselect: noop,
      onClearSelectionOrLayer: noop,
      onTogglePixelGrid: noop,
      onFitView: noop,
      onUndo: noop,
      onRedo: noop,
      onCommitTransform: noop,
      onCancelTransform: noop,
      onToggleTransformPerspective: noop,
      onCommitPaste: noop,
      onCancelPaste: noop,
      onTogglePastePerspective: noop,
    }

    const insideSel = buildClassicCanvasContextMenu({
      locale: 'en',
      anchor: { clientX: 50, clientY: 60 },
      pixelX: 4,
      pixelY: 5,
      sampledHex: '#e5484d',
      hasSelection: true,
      insideSelection: true,
      canPaste: true,
      layerLocked: true,
      hasActiveLayerPixels: true,
      showPixelGrid: false,
      canUndo: true,
      canRedo: false,
      transformSessionActive: false,
      floatingPasteActive: false,
      actions: baseActions,
    })
    const selItems = actionItems(insideSel.items)
    expect(selItems.map((i) => i.id)).toContain('cut')
    expect(selItems.map((i) => i.id)).toContain('copy')
    expect(selItems.map((i) => i.id)).toContain('transform')
    expect(selItems.map((i) => i.id)).not.toContain('sample-color')
    const cutItem = selItems.find((i) => i.id === 'cut')
    expect(cutItem?.disabled).toBe(true)
    expect(cutItem?.disabledReason).toBeTruthy()
    expect(selItems.find((i) => i.id === 'copy')?.disabled).toBeFalsy()

    const outsideEmpty = buildClassicCanvasContextMenu({
      locale: 'en',
      anchor: { clientX: 20, clientY: 20 },
      pixelX: null,
      pixelY: null,
      sampledHex: null,
      hasSelection: false,
      insideSelection: false,
      canPaste: false,
      layerLocked: false,
      hasActiveLayerPixels: false,
      showPixelGrid: true,
      canUndo: false,
      canRedo: false,
      transformSessionActive: false,
      floatingPasteActive: false,
      actions: baseActions,
    })
    const outsideIds = actionItems(outsideEmpty.items).map((i) => i.id)
    expect(outsideIds).not.toContain('sample-color')
    expect(outsideIds).not.toContain('paste')
    expect(outsideIds).not.toContain('cut')
    expect(outsideIds).toContain('select-all')
    expect(actionItems(outsideEmpty.items).find((i) => i.id === 'pixel-grid')?.checked).toBe(true)
    expect(actionItems(outsideEmpty.items).find((i) => i.id === 'undo')?.disabledReason).toBeTruthy()

    const transformMenu = buildClassicCanvasContextMenu({
      locale: 'en',
      anchor: { clientX: 30, clientY: 30 },
      pixelX: 2,
      pixelY: 2,
      sampledHex: null,
      hasSelection: true,
      insideSelection: true,
      canPaste: false,
      layerLocked: false,
      hasActiveLayerPixels: true,
      showPixelGrid: false,
      canUndo: true,
      canRedo: false,
      transformSessionActive: true,
      transformPerspectiveMode: true,
      floatingPasteActive: false,
      actions: baseActions,
    })
    const transformIds = actionItems(transformMenu.items).map((i) => i.id)
    expect(transformIds).toEqual([
      'apply-transform',
      'cancel-transform',
      'flip-h',
      'flip-v',
      'rotate-90',
      'perspective',
    ])
  })

  it('builds localized Tileset, Tilemap, Palette, Reference, and Gallery menus with clean gating', () => {
    const tsMenu = buildTilesetItemContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      tilesetName: 'Overworld',
      actions: {
        onRename: noop,
        onDuplicate: noop,
        onExport: noop,
        onDelete: noop,
      },
    })
    expect(actionItems(tsMenu.items).map((i) => i.id)).toEqual([
      'rename-tileset',
      'duplicate-tileset',
      'export-tileset',
      'delete-tileset',
    ])

    const tileMenu = buildTilesetTileContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      tileName: 'Brick',
      canMoveUp: false,
      canMoveDown: true,
      actions: {
        onDuplicate: noop,
        onTrimBounds: noop,
        onMoveUp: noop,
        onMoveDown: noop,
        onDelete: noop,
      },
    })
    const tileIds = actionItems(tileMenu.items).map((i) => i.id)
    expect(tileIds).not.toContain('move-tile-up')
    expect(tileIds).toContain('move-tile-down')

    const sheetMenu = buildTilesetSheetCanvasContextMenu({
      locale: 'en',
      anchor: { clientX: 40, clientY: 40 },
      slicingMode: 'atlas',
      actions: {
        onResliceOrDetect: noop,
        onZoomIn: noop,
        onZoomOut: noop,
        onFitView: noop,
      },
    })
    expect(actionItems(sheetMenu.items).map((i) => i.id)).toEqual([
      'slice-or-detect',
      'zoom-in',
      'zoom-out',
      'fit-view',
    ])

    const classicTile = buildClassicTilesetSlotContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      slotIndex: 2,
      tileLabel: 'Tile 2',
      isBlankSlot: true,
      canModifyLayer: false,
      actions: {
        onSelectTile: noop,
        onInsertGapAfter: noop,
        onRemoveBlankSlot: noop,
      },
    })
    const removeGap = actionItems(classicTile.items).find((i) => i.id === 'remove-gap')
    expect(removeGap?.disabled).toBe(true)
    expect(removeGap?.disabledReason).toBeTruthy()

    const tmMenu = buildTilemapCanvasContextMenu({
      locale: 'en',
      anchor: { clientX: 12, clientY: 12 },
      col: 2,
      row: 3,
      hasCellAtPointer: true,
      hasSelection: true,
      insideSelection: false,
      hasClipboard: false,
      pasteArmed: false,
      layerLocked: false,
      showGrid: true,
      actions: {
        onPickTileHere: noop,
        onPasteHere: noop,
        onCancelPaste: noop,
        onEraseCellHere: noop,
        onCopySelection: noop,
        onCutSelection: noop,
        onDeleteSelection: noop,
        onFlipSelectionH: noop,
        onFlipSelectionV: noop,
        onRotateSelectionCw: noop,
        onDeselect: noop,
        onSelectAll: noop,
        onToggleGrid: noop,
        onFitView: noop,
      },
    })
    expect(actionItems(tmMenu.items).map((i) => i.id)).toContain('pick-tile')
    expect(actionItems(tmMenu.items).map((i) => i.id)).toContain('erase-cell')
    expect(actionItems(tmMenu.items).map((i) => i.id)).not.toContain('paste-here')

    const tmLayerMenu = buildTilemapLayerContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      layerName: 'Ground',
      visible: true,
      locked: false,
      canMoveUp: false,
      canMoveDown: true,
      canDelete: false,
      actions: {
        onRename: noop,
        onToggleVisible: noop,
        onToggleLocked: noop,
        onDuplicate: noop,
        onMoveUp: noop,
        onMoveDown: noop,
        onAddLayer: noop,
        onDelete: noop,
      },
    })
    const tmLayerDelete = actionItems(tmLayerMenu.items).find((i) => i.id === 'delete-layer')
    expect(tmLayerDelete?.disabled).toBe(true)
    expect(tmLayerDelete?.disabledReason).toBeTruthy()

    const tmPaletteMenu = buildTilePaletteTileContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      tileName: 'Tile 1',
      hasTransformApplied: true,
      actions: {
        onSelectTile: noop,
        onFlipH: noop,
        onFlipV: noop,
        onRotateCw: noop,
        onResetTransform: noop,
      },
    })
    expect(actionItems(tmPaletteMenu.items).map((i) => i.id)).toContain('reset-transform')

    const galleryActive = buildGalleryCardContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      title: 'Sprite',
      inTrash: false,
      actions: {
        onOpen: noop,
        onDuplicate: noop,
        onRename: noop,
        onInfo: noop,
        onTrashOrDelete: noop,
      },
    })
    expect(actionItems(galleryActive.items).map((i) => i.id)).toEqual([
      'open',
      'duplicate',
      'rename',
      'info',
      'delete',
    ])

    const galleryTrash = buildGalleryCardContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      title: 'Old Sprite',
      inTrash: true,
      actions: {
        onRestore: noop,
        onInfo: noop,
        onTrashOrDelete: noop,
      },
    })
    expect(actionItems(galleryTrash.items).map((i) => i.id)).toEqual([
      'restore',
      'info',
      'delete-forever',
    ])

    const folderMenu = buildGalleryFolderContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      folderName: 'Tiles',
      actions: { onOpen: noop, onRename: noop, onDelete: noop },
    })
    expect(actionItems(folderMenu.items).map((i) => i.id)).toEqual([
      'open-folder',
      'rename-folder',
      'delete-folder',
    ])

    const bgMenu = buildGalleryBackgroundContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      canCreateFolder: true,
      actions: { onNewArtwork: noop, onNewFolder: noop },
    })
    expect(actionItems(bgMenu.items).map((i) => i.id)).toEqual(['new-artwork', 'new-folder'])

    const onSelect = vi.fn()
    const paletteMenu = buildPaletteSwatchContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      hex: '#ff5500',
      swatchIndex: 3,
      canRemove: true,
      canAddActive: false,
      actions: {
        onSelectColor: onSelect,
        onCopyHex: noop,
        onAddActiveColor: noop,
        onRemoveSwatch: noop,
      },
    })
    expect(paletteMenu.title).toBe('#FF5500')
    expect(actionItems(paletteMenu.items).map((i) => i.id)).toEqual([
      'select-swatch',
      'copy-hex',
      'remove-swatch',
    ])
    actionItems(paletteMenu.items)[0]?.onSelect()
    expect(onSelect).toHaveBeenCalledTimes(1)

    const refMenu = buildReferenceContextMenu({
      locale: 'en',
      anchor: { clientX: 10, clientY: 10 },
      referenceName: 'Sheet.png',
      pinned: true,
      sampling: 'pixelated',
      canSampleAtPoint: false,
      actions: {
        onTogglePin: noop,
        onToggleSampling: noop,
        onAddReference: noop,
        onRemoveReference: noop,
      },
    })
    expect(actionItems(refMenu.items).map((i) => i.id)).toEqual([
      'toggle-pin',
      'toggle-sampling',
      'add-reference',
      'remove-reference',
    ])
  })

  it('duplicates a tileset cleanly as an independent document asset', () => {
    const base = createDocument({ width: 32, height: 32, title: 'TileDoc' })
    const withTs = createTilesetFromClassic2D(base, {
      mode: 'composite',
      name: 'Terrain',
      slicing: { tileWidth: 16, tileHeight: 16 },
    })
    const result = duplicateTilesetInDocument(withTs.document, withTs.tileset.id, 'Copy')
    expect(result.duplicatedTileset).not.toBeNull()
    expect(result.duplicatedTileset?.id).not.toBe(withTs.tileset.id)
    expect(result.duplicatedTileset?.name).toContain('Terrain')
    expect(Object.keys(result.document.tilesets ?? {}).length).toBe(2)
  })
})
