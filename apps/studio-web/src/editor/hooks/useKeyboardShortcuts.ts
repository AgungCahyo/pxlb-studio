import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { GestureAction } from '../components/FloatingPanels'
import type {
  HoldAltOverride,
  HoldSpaceOverride,
  KeyboardShortcutMap,
  ShortcutActionId,
} from '../config/keyboardShortcuts'
import {
  findShortcutAction,
  resolveKeyboardShortcuts,
  shortcutFromKeyboardEvent,
} from '../config/keyboardShortcuts'
import type {
  FloatingPasteSession,
  LineCurveSession,
  LinePolylineSession,
  StrokeSession,
  TransformSession,
} from '../config/workspaceDefaults'
import type { SelectionNudgeSession } from '../controllers/useSelectionNudge'
import type {
  EditorSelection,
  PixelClipboard,
  Point,
  SelectionShapeType,
  ToolId,
} from '../model'
import { loadPersistedClipboard } from '../persistence'

export function isEditableInputTag(
  tagName: string,
  inputType: string | undefined,
  isContentEditable: boolean,
): boolean {
  if (isContentEditable) return true
  const upper = tagName.toUpperCase()
  if (upper === 'TEXTAREA' || upper === 'SELECT') return true
  if (upper === 'INPUT') {
    return !['color', 'range', 'checkbox', 'radio', 'button'].includes(inputType ?? '')
  }
  return false
}

export function isArrowKeyBlockedTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false
  const upper = target.tagName.toUpperCase()
  if (
    upper === 'INPUT' ||
    upper === 'TEXTAREA' ||
    upper === 'SELECT' ||
    target.isContentEditable
  ) {
    return true
  }
  return (
    target.closest(
      '[role="dialog"]:not([data-non-modal-tool-panel="true"]), [aria-modal="true"], [role="tablist"], [role="slider"], [role="listbox"], [role="menu"], [data-cycle-control="true"]',
    ) !== null
  )
}

export interface GestureActionHandlers {
  readonly undo: () => void
  readonly redo: () => void
  readonly selectTool: (tool: ToolId) => void
  readonly stepFrame: (delta: -1 | 1) => void
  readonly fitView: () => void
}

export function dispatchGestureAction(action: GestureAction, handlers: GestureActionHandlers): void {
  if (action === 'undo') handlers.undo()
  else if (action === 'redo') handlers.redo()
  else if (action === 'brush') handlers.selectTool('brush')
  else if (action === 'eraser') handlers.selectTool('eraser')
  else if (action === 'eyedropper') handlers.selectTool('eyedropper')
  else if (action === 'next-frame') handlers.stepFrame(1)
  else if (action === 'prev-frame') handlers.stepFrame(-1)
  else if (action === 'fit-view') handlers.fitView()
}

export function matchCustomShortcutAction(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
  shortcutMap: KeyboardShortcutMap,
): ShortcutActionId | null {
  const combo = shortcutFromKeyboardEvent(event)
  if (combo === null) return null
  const matched = findShortcutAction(shortcutMap, combo)
  if (matched !== null) return matched
  if (combo === 'Mod+=' && shortcutMap['view-zoom-in'] === 'Mod+Plus') return 'view-zoom-in'
  if (combo === 'Mod+_' && shortcutMap['view-zoom-out'] === 'Mod+-') return 'view-zoom-out'
  if (combo === 'V' && shortcutMap['tool-move'] === 'M') return 'tool-move'
  if (combo === 'Mod+Shift+Z' && shortcutMap['edit-redo'] === 'Mod+Y') return 'edit-redo'
  return null
}

export interface UseKeyboardShortcutsParams {
  readonly selection: EditorSelection | null
  readonly clipboard: PixelClipboard | null
  readonly noUiMode: boolean
  readonly modalOpen?: boolean | undefined
  readonly disableClassicShortcuts?: boolean | undefined
  readonly keyboardShortcuts?: Partial<Record<ShortcutActionId, string>> | undefined
  readonly shortcutCaptureActive?: boolean | undefined
  readonly spaceRef: MutableRefObject<boolean>
  readonly shiftKeyRef: MutableRefObject<boolean>
  readonly toolRef: MutableRefObject<ToolId>
  readonly selectionTypeRef: MutableRefObject<SelectionShapeType>
  readonly polygonDraftRef: MutableRefObject<Point[]>
  readonly transformSessionRef: MutableRefObject<TransformSession | null>
  readonly floatingPasteSessionRef?: MutableRefObject<FloatingPasteSession | null>
  readonly selectionNudgeSessionRef?: MutableRefObject<SelectionNudgeSession | null>
  readonly lineCurveSessionRef: MutableRefObject<LineCurveSession | null>
  readonly linePolylineSessionRef: MutableRefObject<LinePolylineSession | null>
  readonly strokeRef?: MutableRefObject<StrokeSession | null>
  readonly onSetShapeModifier?: (mod: 'none' | 'move' | 'rotate') => void
  readonly handleUndo: () => void
  readonly handleRedo: () => void
  readonly handleSelectAllLayerContent: () => void
  readonly handleCopySelection: () => void
  readonly handleCutSelection: () => void
  readonly handlePasteSelection: () => void
  readonly handlePasteClipboardEvent?: (event: ClipboardEvent) => Promise<boolean> | boolean
  readonly handleDuplicateSelection?: () => void
  readonly handleClearSelection: () => void
  readonly handleAddLayer?: () => void
  readonly handleDuplicateActiveLayer?: () => void
  readonly handleMergeActiveLayerDown?: () => void
  readonly handleToggleActiveLayerVisibility?: () => void
  readonly stepEditorLayer?: (delta: -1 | 1) => void
  readonly pasteOsImageBlob: (blob: Blob) => Promise<void>
  readonly commitFloatingPasteSession?: () => boolean
  readonly cancelFloatingPasteSession?: () => boolean
  readonly nudgeFloatingPasteSession?: (dx: number, dy: number) => boolean
  readonly toggleFloatingPasteTransform?: () => void
  readonly nudgeActiveSelection?: (dx: number, dy: number) => boolean
  readonly commitSelectionNudgeSession?: () => boolean
  readonly cancelSelectionNudgeSession?: () => boolean
  readonly updateTransformSession?: (
    updater: (prev: TransformSession) => TransformSession,
  ) => void
  readonly commitTransformSession: () => void
  readonly editingPerspectiveGuidesRef?: MutableRefObject<boolean>
  readonly setEditingPerspectiveGuides?: (val: boolean) => void
  readonly enterTransformMode: () => void
  readonly cancelTransformSession: () => void
  readonly commitLineCurveSession: () => void
  readonly cancelLineCurveSession: () => void
  readonly commitLinePolylineSession: () => void
  readonly cancelLinePolylineSession: () => void
  readonly commitPolygonSelection: () => void
  readonly cancelPolygonSelection: () => void
  readonly undoPolygonVertex?: () => void
  readonly selectTool: (tool: ToolId) => void
  readonly stepEditorFrame: (delta: -1 | 1) => void
  readonly onTogglePlayback?: () => void
  readonly fitView: () => void
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly setNoUiMode: Dispatch<SetStateAction<boolean>>
  readonly setSettingsOpen: Dispatch<SetStateAction<boolean>>
  readonly setShortcutsReferenceOpen?: Dispatch<SetStateAction<boolean>>
  readonly setColorPickerOpen: Dispatch<SetStateAction<boolean>>
  readonly setMoreToolsOpen: Dispatch<SetStateAction<boolean>>
  readonly setPanelsManagerOpen?: Dispatch<SetStateAction<boolean>>
  readonly setZoomMenuOpen: Dispatch<SetStateAction<boolean>>
  readonly setBookmarkPopover: Dispatch<SetStateAction<'size' | 'opacity' | null>>
  readonly setSizeBoardOpen: Dispatch<SetStateAction<boolean>>
  readonly setSqueezeMenuOpen: Dispatch<SetStateAction<boolean>>
  readonly setBrushSize: Dispatch<SetStateAction<number>>
  readonly onSpaceHeldChange?: (held: boolean) => void
  readonly onAltHeldChange?: (held: boolean) => void
  readonly holdSpaceOverride?: HoldSpaceOverride | undefined
  readonly holdAltOverride?: HoldAltOverride | undefined
  readonly onSwapColors?: () => void
  readonly onOpenTextTool?: () => void
  readonly onTogglePropertiesPanel?: () => void
  readonly onZoomIn?: () => void
  readonly onZoomOut?: () => void
  readonly onDeselect?: () => void
  readonly onInvertSelection?: () => void
}

export function useKeyboardShortcuts(params: UseKeyboardShortcutsParams) {
  const osClipboardHandledAtRef = useRef(0)
  const pendingKeyPasteRef = useRef(false)
  const pendingKeyPasteTimerRef = useRef<number | null>(null)
  const latestRef = useRef(params)
  latestRef.current = params

  useEffect(() => {
    const clearPendingKeyPaste = (): void => {
      pendingKeyPasteRef.current = false
      if (pendingKeyPasteTimerRef.current !== null) {
        window.clearTimeout(pendingKeyPasteTimerRef.current)
        pendingKeyPasteTimerRef.current = null
      }
    }

    const isTyping = (target: EventTarget | null): boolean => {
      if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false
      return isEditableInputTag(
        target.tagName,
        typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement
          ? target.type
          : undefined,
        target.isContentEditable,
      )
    }

    const onPaste = (event: ClipboardEvent): void => {
      clearPendingKeyPaste()
      if (
        latestRef.current.disableClassicShortcuts ||
        latestRef.current.shortcutCaptureActive ||
        isTyping(event.target)
      ) {
        return
      }
      if (latestRef.current.handlePasteClipboardEvent) {
        osClipboardHandledAtRef.current = performance.now()
        void latestRef.current.handlePasteClipboardEvent(event)
        return
      }
      const items = Array.from(event.clipboardData?.items ?? [])
      const imgItem = items.find((item) => item.type.startsWith('image/'))
      if (imgItem !== undefined) {
        const blob = imgItem.getAsFile()
        if (blob !== null) {
          event.preventDefault()
          osClipboardHandledAtRef.current = performance.now()
          void latestRef.current.pasteOsImageBlob(blob)
        }
      }
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      const current = latestRef.current
      if (current.shortcutCaptureActive || isTyping(event.target)) return

      if (current.disableClassicShortcuts) {
        const shortcutMap = resolveKeyboardShortcuts(current.keyboardShortcuts)
        const action = matchCustomShortcutAction(event, shortcutMap)
        if (action === 'edit-undo') {
          event.preventDefault()
          current.handleUndo()
        } else if (action === 'edit-redo') {
          event.preventDefault()
          current.handleRedo()
        } else if (event.key === 'Escape') {
          current.setSettingsOpen(false)
          current.setShortcutsReferenceOpen?.(false)
          current.setPanelsManagerOpen?.(false)
          if (current.noUiMode) current.setNoUiMode(false)
        }
        return
      }

      if (event.key === 'Shift') {
        current.shiftKeyRef.current = true
      }
      if (
        event.key === 'Backspace' &&
        current.toolRef.current === 'selection' &&
        current.selectionTypeRef.current === 'polygon' &&
        current.polygonDraftRef.current.length > 0
      ) {
        event.preventDefault()
        current.undoPolygonVertex?.()
        return
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        current.polygonDraftRef.current.length === 0 &&
        (current.selection !== null || current.floatingPasteSessionRef?.current != null)
      ) {
        event.preventDefault()
        current.handleClearSelection()
        return
      }
      if (event.key === 'Enter' && current.lineCurveSessionRef.current !== null) {
        event.preventDefault()
        current.commitLineCurveSession()
        return
      }
      if (event.key === 'Enter' && current.linePolylineSessionRef.current !== null) {
        event.preventDefault()
        current.commitLinePolylineSession()
        return
      }
      if (event.key === 'Enter' && current.floatingPasteSessionRef?.current != null) {
        event.preventDefault()
        current.commitFloatingPasteSession?.()
        return
      }
      if (event.key === 'Enter' && current.transformSessionRef.current !== null) {
        event.preventDefault()
        current.commitTransformSession()
        return
      }
      if (event.key === 'Enter' && current.selectionNudgeSessionRef?.current != null) {
        event.preventDefault()
        current.commitSelectionNudgeSession?.()
        return
      }
      if (
        event.key === 'Enter' &&
        current.toolRef.current === 'selection' &&
        current.selectionTypeRef.current === 'polygon' &&
        current.polygonDraftRef.current.length >= 3
      ) {
        event.preventDefault()
        current.commitPolygonSelection()
        return
      }
      if (
        (event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight' ||
          event.key === 'ArrowUp' ||
          event.key === 'ArrowDown') &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !current.modalOpen &&
        !isArrowKeyBlockedTarget(event.target)
      ) {
        const step = event.shiftKey ? 8 : 1
        const dx =
          event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
        if (current.floatingPasteSessionRef?.current != null) {
          event.preventDefault()
          current.nudgeFloatingPasteSession?.(dx, dy)
          return
        }
        if (current.transformSessionRef.current !== null && current.updateTransformSession) {
          event.preventDefault()
          current.updateTransformSession((s) => ({
            ...s,
            dx: s.dx + dx,
            dy: s.dy + dy,
          }))
          return
        }
        if (
          current.selection !== null &&
          current.lineCurveSessionRef.current === null &&
          current.linePolylineSessionRef.current === null &&
          current.polygonDraftRef.current.length === 0 &&
          current.nudgeActiveSelection
        ) {
          event.preventDefault()
          current.nudgeActiveSelection(dx, dy)
          return
        }
      }
      if (event.key === 'Escape') {
        if (current.editingPerspectiveGuidesRef?.current) {
          current.setEditingPerspectiveGuides?.(false)
          return
        }
        if (current.lineCurveSessionRef.current !== null) {
          current.cancelLineCurveSession()
          return
        }
        if (current.linePolylineSessionRef.current !== null) {
          current.cancelLinePolylineSession()
          return
        }
        if (current.floatingPasteSessionRef?.current != null) {
          current.cancelFloatingPasteSession?.()
          return
        }
        if (current.transformSessionRef.current !== null) {
          current.cancelTransformSession()
          return
        }
        if (current.selectionNudgeSessionRef?.current != null) {
          current.cancelSelectionNudgeSession?.()
          return
        }
        if (current.polygonDraftRef.current.length > 0) {
          current.cancelPolygonSelection()
          return
        }
        if (current.selection !== null) current.setSelection(null)
        current.setSettingsOpen(false)
        current.setShortcutsReferenceOpen?.(false)
        current.setColorPickerOpen(false)
        current.setMoreToolsOpen(false)
        current.setPanelsManagerOpen?.(false)
        current.setZoomMenuOpen(false)
        current.setBookmarkPopover(null)
        current.setSizeBoardOpen(false)
        current.setSqueezeMenuOpen(false)
        if (current.noUiMode) current.setNoUiMode(false)
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        if (current.strokeRef?.current?.tool === 'rect') {
          current.onSetShapeModifier?.('move')
          return
        }
        if ((current.holdSpaceOverride ?? 'pan') !== 'none') {
          current.spaceRef.current = true
          current.onSpaceHeldChange?.(true)
        }
        return
      }
      if (event.key === 'Alt') {
        if (current.strokeRef?.current?.tool === 'rect') {
          event.preventDefault()
          current.onSetShapeModifier?.('rotate')
          return
        }
        if (!event.ctrlKey && !event.metaKey && (current.holdAltOverride ?? 'eyedropper') !== 'none') {
          current.onAltHeldChange?.(true)
        }
        return
      }

      const shortcutMap = resolveKeyboardShortcuts(current.keyboardShortcuts)
      const action = matchCustomShortcutAction(event, shortcutMap)
      if (action === null) return

      switch (action) {
        case 'tool-brush':
          current.selectTool('brush')
          return
        case 'tool-eraser':
          current.selectTool('eraser')
          return
        case 'tool-eyedropper':
          current.selectTool('eyedropper')
          return
        case 'tool-pan':
          current.selectTool('pan')
          return
        case 'tool-fill':
          current.selectTool('fill')
          return
        case 'tool-line':
          current.selectTool('line')
          return
        case 'tool-rect':
          current.selectTool('rect')
          return
        case 'tool-selection':
          current.selectTool('selection')
          return
        case 'tool-move':
          current.selectTool('move')
          return
        case 'tool-liquify':
          current.selectTool('liquify')
          return
        case 'tool-light-brush':
          current.selectTool('light-brush')
          return
        case 'tool-light-beam':
          current.selectTool('light-beam')
          return
        case 'tool-light-streak':
          current.selectTool('light-streak')
          return
        case 'tool-light-trail':
          current.selectTool('light-trail')
          return
        case 'tool-neon-pen':
          current.selectTool('neon-pen')
          return
        case 'tool-swap-colors':
          event.preventDefault()
          current.onSwapColors?.()
          return
        case 'tool-text':
          event.preventDefault()
          current.onOpenTextTool?.()
          return
        case 'edit-undo':
          event.preventDefault()
          if (current.floatingPasteSessionRef?.current != null) {
            current.cancelFloatingPasteSession?.()
            return
          }
          if (current.transformSessionRef.current !== null) {
            current.cancelTransformSession()
            return
          }
          if (current.selectionNudgeSessionRef?.current != null) {
            current.cancelSelectionNudgeSession?.()
            return
          }
          current.handleUndo()
          return
        case 'edit-redo':
          event.preventDefault()
          current.handleRedo()
          return
        case 'edit-select-all':
          event.preventDefault()
          current.handleSelectAllLayerContent()
          return
        case 'edit-deselect':
          event.preventDefault()
          current.onDeselect?.()
          return
        case 'edit-invert-selection':
          event.preventDefault()
          current.onInvertSelection?.()
          return
        case 'edit-copy':
          if (current.selection !== null || current.floatingPasteSessionRef?.current != null) {
            event.preventDefault()
            current.handleCopySelection()
          }
          return
        case 'edit-cut':
          if (current.selection !== null || current.floatingPasteSessionRef?.current != null) {
            event.preventDefault()
            current.handleCutSelection()
          }
          return
        case 'edit-paste': {
          const isNativeModV =
            !event.altKey &&
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === 'v'
          if (isNativeModV) {
            // Allow browser paste event to fire next tick with ClipboardData; fall back if blocked/synthetic
            clearPendingKeyPaste()
            pendingKeyPasteRef.current = true
            pendingKeyPasteTimerRef.current = window.setTimeout(() => {
              if (!pendingKeyPasteRef.current) return
              pendingKeyPasteRef.current = false
              pendingKeyPasteTimerRef.current = null
              latestRef.current.handlePasteSelection()
            }, 25)
            return
          }
          event.preventDefault()
          current.handlePasteSelection()
          return
        }
        case 'edit-duplicate':
          if (current.selection !== null || current.floatingPasteSessionRef?.current != null) {
            event.preventDefault()
            current.handleDuplicateSelection?.()
          }
          return
        case 'edit-transform':
          event.preventDefault()
          if (current.floatingPasteSessionRef?.current != null) {
            current.toggleFloatingPasteTransform?.()
          } else if (current.transformSessionRef.current !== null) {
            current.commitTransformSession()
          } else {
            current.enterTransformMode()
          }
          return
        case 'layer-new':
          event.preventDefault()
          current.handleAddLayer?.()
          return
        case 'layer-duplicate':
          event.preventDefault()
          current.handleDuplicateActiveLayer?.()
          return
        case 'layer-merge-down':
          event.preventDefault()
          current.handleMergeActiveLayerDown?.()
          return
        case 'layer-toggle-visibility':
          event.preventDefault()
          current.handleToggleActiveLayerVisibility?.()
          return
        case 'layer-up':
          event.preventDefault()
          current.stepEditorLayer?.(-1)
          return
        case 'layer-down':
          event.preventDefault()
          current.stepEditorLayer?.(1)
          return
        case 'brush-size-down':
          current.setBrushSize((s) => Math.max(1, s - 1))
          return
        case 'brush-size-up':
          current.setBrushSize((s) => Math.min(32, s + 1))
          return
        case 'view-quick-menu':
          current.setSqueezeMenuOpen((v) => !v)
          return
        case 'view-no-ui':
          event.preventDefault()
          current.setNoUiMode((v) => !v)
          return
        case 'view-fit':
          event.preventDefault()
          current.fitView()
          return
        case 'view-zoom-in':
          event.preventDefault()
          current.onZoomIn?.()
          return
        case 'view-zoom-out':
          event.preventDefault()
          current.onZoomOut?.()
          return
        case 'view-toggle-properties':
          event.preventDefault()
          current.onTogglePropertiesPanel?.()
          return
        case 'view-help-shortcuts':
          event.preventDefault()
          current.setShortcutsReferenceOpen?.((v) => !v)
          return
        case 'frame-prev':
          event.preventDefault()
          current.stepEditorFrame(-1)
          return
        case 'frame-next':
          event.preventDefault()
          current.stepEditorFrame(1)
          return
        case 'playback-toggle':
          event.preventDefault()
          current.onTogglePlayback?.()
          return
      }
    }

    const onKeyUp = (event: KeyboardEvent): void => {
      const current = latestRef.current
      if (event.code === 'Space') {
        current.spaceRef.current = false
        current.onSpaceHeldChange?.(false)
        current.onSetShapeModifier?.('none')
      }
      if (event.key === 'Alt') {
        current.onAltHeldChange?.(false)
        current.onSetShapeModifier?.('none')
      }
      if (event.key === 'Shift') current.shiftKeyRef.current = false
    }

    const onBlur = (): void => {
      const current = latestRef.current
      current.spaceRef.current = false
      current.shiftKeyRef.current = false
      current.onSpaceHeldChange?.(false)
      current.onAltHeldChange?.(false)
      current.onSetShapeModifier?.('none')
    }

    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      clearPendingKeyPaste()
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const runGestureAction = useCallback((action: GestureAction): void => {
    const current = latestRef.current
    dispatchGestureAction(action, {
      undo: current.handleUndo,
      redo: current.handleRedo,
      selectTool: current.selectTool,
      stepFrame: current.stepEditorFrame,
      fitView: current.fitView,
    })
  }, [])

  return { runGestureAction }
}
