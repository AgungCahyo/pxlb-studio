import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { GestureAction } from '../components/FloatingPanels'
import type { LineCurveSession, StrokeSession, TransformSession } from '../config/workspaceDefaults'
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

export interface UseKeyboardShortcutsParams {
  readonly selection: EditorSelection | null
  readonly clipboard: PixelClipboard | null
  readonly noUiMode: boolean
  readonly spaceRef: MutableRefObject<boolean>
  readonly shiftKeyRef: MutableRefObject<boolean>
  readonly toolRef: MutableRefObject<ToolId>
  readonly selectionTypeRef: MutableRefObject<SelectionShapeType>
  readonly polygonDraftRef: MutableRefObject<Point[]>
  readonly transformSessionRef: MutableRefObject<TransformSession | null>
  readonly lineCurveSessionRef: MutableRefObject<LineCurveSession | null>
  readonly strokeRef?: MutableRefObject<StrokeSession | null>
  readonly onSetShapeModifier?: (mod: 'none' | 'move' | 'rotate') => void
  readonly handleUndo: () => void
  readonly handleRedo: () => void
  readonly handleSelectAllLayerContent: () => void
  readonly handleCopySelection: () => void
  readonly handleCutSelection: () => void
  readonly handlePasteSelection: () => void
  readonly handleClearSelection: () => void
  readonly pasteOsImageBlob: (blob: Blob) => Promise<void>
  readonly commitTransformSession: () => void
  readonly enterTransformMode: () => void
  readonly cancelTransformSession: () => void
  readonly commitLineCurveSession: () => void
  readonly cancelLineCurveSession: () => void
  readonly commitPolygonSelection: () => void
  readonly cancelPolygonSelection: () => void
  readonly selectTool: (tool: ToolId) => void
  readonly stepEditorFrame: (delta: -1 | 1) => void
  readonly fitView: () => void
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly setNoUiMode: Dispatch<SetStateAction<boolean>>
  readonly setSettingsOpen: Dispatch<SetStateAction<boolean>>
  readonly setColorPickerOpen: Dispatch<SetStateAction<boolean>>
  readonly setMoreToolsOpen: Dispatch<SetStateAction<boolean>>
  readonly setZoomMenuOpen: Dispatch<SetStateAction<boolean>>
  readonly setBookmarkPopover: Dispatch<SetStateAction<'size' | 'opacity' | null>>
  readonly setSizeBoardOpen: Dispatch<SetStateAction<boolean>>
  readonly setSqueezeMenuOpen: Dispatch<SetStateAction<boolean>>
  readonly setBrushSize: Dispatch<SetStateAction<number>>
}

export function useKeyboardShortcuts(params: UseKeyboardShortcutsParams) {
  const osClipboardHandledAtRef = useRef(0)
  const latestRef = useRef(params)
  latestRef.current = params

  useEffect(() => {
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
      if (isTyping(event.target)) return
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
      if (isTyping(event.target)) return
      const current = latestRef.current
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) current.handleRedo()
        else current.handleUndo()
        return
      }
      if (modifier && key === 'y') {
        event.preventDefault()
        current.handleRedo()
        return
      }
      if (modifier && key === 'a') {
        event.preventDefault()
        current.handleSelectAllLayerContent()
        return
      }
      if (modifier && key === 'c' && current.selection !== null) {
        event.preventDefault()
        current.handleCopySelection()
        return
      }
      if (modifier && key === 'x' && current.selection !== null) {
        event.preventDefault()
        current.handleCutSelection()
        return
      }
      if (modifier && key === 'v') {
        if (current.clipboard !== null || loadPersistedClipboard() !== null) {
          event.preventDefault()
          current.handlePasteSelection()
          return
        }
        if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.read === 'function') {
          window.setTimeout(() => {
            if (performance.now() - osClipboardHandledAtRef.current < 150) return
            void navigator.clipboard
              .read()
              .then(async (clipItems) => {
                for (const item of clipItems) {
                  const imgType = item.types.find((t) => t.startsWith('image/'))
                  if (imgType !== undefined) {
                    const blob = await item.getType(imgType)
                    await latestRef.current.pasteOsImageBlob(blob)
                    break
                  }
                }
              })
              .catch(() => {})
          }, 30)
        }
      }
      if (modifier && key === 't') {
        event.preventDefault()
        if (current.transformSessionRef.current !== null) {
          current.commitTransformSession()
        } else {
          current.enterTransformMode()
        }
        return
      }
      if (event.key === 'Shift') {
        current.shiftKeyRef.current = true
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && current.selection !== null) {
        event.preventDefault()
        current.handleClearSelection()
        return
      }
      if (event.key === 'Enter' && current.lineCurveSessionRef.current !== null) {
        event.preventDefault()
        current.commitLineCurveSession()
        return
      }
      if (event.key === 'Enter' && current.transformSessionRef.current !== null) {
        event.preventDefault()
        current.commitTransformSession()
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
      if (event.key === 'Tab') {
        event.preventDefault()
        current.setNoUiMode((v) => !v)
        return
      }
      if (event.key === 'Escape') {
        if (current.lineCurveSessionRef.current !== null) {
          current.cancelLineCurveSession()
          return
        }
        if (current.transformSessionRef.current !== null) {
          current.cancelTransformSession()
          return
        }
        if (current.polygonDraftRef.current.length > 0) {
          current.cancelPolygonSelection()
          return
        }
        if (current.selection !== null) current.setSelection(null)
        current.setSettingsOpen(false)
        current.setColorPickerOpen(false)
        current.setMoreToolsOpen(false)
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
        current.spaceRef.current = true
        return
      }
      if (event.key === 'Alt' && current.strokeRef?.current?.tool === 'rect') {
        event.preventDefault()
        current.onSetShapeModifier?.('rotate')
        return
      }
      if (modifier || event.altKey) return
      if (key === 'b') current.selectTool('brush')
      else if (key === 'e') current.selectTool('eraser')
      else if (key === 'i') current.selectTool('eyedropper')
      else if (key === 'h') current.selectTool('pan')
      else if (key === 'g') current.selectTool('fill')
      else if (key === 'l') current.selectTool('line')
      else if (key === 'r') current.selectTool('rect')
      else if (key === 's') current.selectTool('selection')
      else if (key === 'm' || key === 'v') current.selectTool('move')
      else if (key === 'q') current.setSqueezeMenuOpen((v) => !v)
      else if (event.key === '[') current.setBrushSize((s) => Math.max(1, s - 1))
      else if (event.key === ']') current.setBrushSize((s) => Math.min(32, s + 1))
    }

    const onKeyUp = (event: KeyboardEvent): void => {
      const current = latestRef.current
      if (event.code === 'Space') {
        current.spaceRef.current = false
        current.onSetShapeModifier?.('none')
      }
      if (event.key === 'Alt') {
        current.onSetShapeModifier?.('none')
      }
      if (event.key === 'Shift') current.shiftKeyRef.current = false
    }

    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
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
