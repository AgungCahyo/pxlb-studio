import {
  useCallback,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { Id, OffCanvasPixel } from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import type { EditorHistory } from '../history'
import type { CommitDocumentOptions } from '../state/useEditorHistory'
import {
  applySelectionMoveToMaterializedCel,
  createStrokeCompositor,
  isLayerEffectivelyLocked,
  materializeCelForCanvasEdit,
  shiftEditorSelectionMask,
  syncLinkedCelBuffer,
  type EditorSelection,
  type EditorSnapshot,
  type StrokeCompositor,
} from '../model'
import { translateActive } from '../locale'

export interface SelectionNudgeSession {
  readonly docId: string
  readonly layerId: Id
  readonly frameId: Id
  readonly celId: Id
  readonly baseWorking: WorkingPixelBuffer
  readonly baseOffCanvas: readonly OffCanvasPixel[]
  readonly previewWorking: WorkingPixelBuffer
  readonly compositor: StrokeCompositor
  readonly originSelection: EditorSelection
  dx: number
  dy: number
}

export interface UseSelectionNudgeOptions {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly composite: Uint8ClampedArray
  readonly renderCompositeToCanvas: (pixels: Uint8ClampedArray) => void
  readonly selection: EditorSelection | null
  readonly selectionRef: MutableRefObject<EditorSelection | null>
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly selectionNudgeSessionRef: MutableRefObject<SelectionNudgeSession | null>
  readonly findActiveCel: (
    snapshot: EditorSnapshot,
  ) => ReturnType<typeof import('@pxlb/document').findCel>
  readonly commitDocument: (
    next: EditorSnapshot,
    label: string,
    options?: CommitDocumentOptions,
  ) => void
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

export function useSelectionNudge({
  historyRef,
  composite,
  renderCompositeToCanvas,
  selection,
  selectionRef,
  setSelection,
  selectionNudgeSessionRef,
  findActiveCel,
  commitDocument,
  notify,
  setStatus,
}: UseSelectionNudgeOptions) {
  const compositeRef = useRef(composite)
  compositeRef.current = composite
  const renderCompositeRef = useRef(renderCompositeToCanvas)
  renderCompositeRef.current = renderCompositeToCanvas

  const commitSelectionNudgeSession = useCallback((): boolean => {
    const sess = selectionNudgeSessionRef.current
    if (sess === null) return false
    selectionNudgeSessionRef.current = null
    const current = historyRef.current.present
    if (current.document.id !== sess.docId) {
      renderCompositeRef.current(compositeRef.current)
      return false
    }
    if (sess.dx === 0 && sess.dy === 0) {
      setSelection(sess.originSelection)
      renderCompositeRef.current(compositeRef.current)
      return false
    }
    const { width: docW, height: docH } = current.document.canvas
    const moved = applySelectionMoveToMaterializedCel(
      sess.baseWorking,
      sess.baseOffCanvas,
      docW,
      docH,
      sess.originSelection,
      sess.dx,
      sess.dy,
      current.document.palette,
    )
    const nextSelection = shiftEditorSelectionMask(sess.originSelection, sess.dx, sess.dy)
    setSelection(nextSelection)
    const nextDoc = syncLinkedCelBuffer(
      current.document,
      sess.celId,
      commitWorkingBuffer(moved.working),
      {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: moved.offCanvasPixels,
      },
    )
    const nextSnapshot: EditorSnapshot = { ...current, document: nextDoc }
    commitDocument(
      nextSnapshot,
      translateActive('msg.moveSelection', { dx: sess.dx, dy: sess.dy }),
      {
        beforeSelection: sess.originSelection,
        afterSelection: nextSelection,
      },
    )
    return true
  }, [
    commitDocument,
    historyRef,
    selectionNudgeSessionRef,
    setSelection,
  ])

  const cancelSelectionNudgeSession = useCallback((): boolean => {
    const sess = selectionNudgeSessionRef.current
    if (sess === null) return false
    selectionNudgeSessionRef.current = null
    setSelection(sess.originSelection)
    renderCompositeRef.current(compositeRef.current)
    setStatus(translateActive('msg.moveCancelled'))
    return true
  }, [
    selectionNudgeSessionRef,
    setSelection,
    setStatus,
  ])

  const nudgeActiveSelection = useCallback(
    (deltaX: number, deltaY: number): boolean => {
      const current = historyRef.current.present
      if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
        notify(translateActive('msg.layerLocked'))
        return false
      }
      const cel = findActiveCel(current)
      if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
        return false
      }

      let sess = selectionNudgeSessionRef.current
      if (
        sess !== null &&
        (sess.docId !== current.document.id ||
          sess.layerId !== current.activeLayerId ||
          sess.frameId !== current.document.activeFrameId ||
          sess.celId !== cel.id)
      ) {
        if (sess.docId === current.document.id) {
          commitSelectionNudgeSession()
        } else {
          selectionNudgeSessionRef.current = null
        }
        sess = null
      }

      if (sess === null) {
        const activeSel = selectionRef.current ?? selection
        if (activeSel === null) return false
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
        const previewWorking = createWorkingFromImmutable(commitWorkingBuffer(working))
        const compositor = createStrokeCompositor(
          current.document,
          current.activeLayerId,
          previewWorking,
          current.document.palette,
          { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
        )
        sess = {
          docId: current.document.id,
          layerId: current.activeLayerId,
          frameId: current.document.activeFrameId,
          celId: cel.id,
          baseWorking: working,
          baseOffCanvas: preservedOffCanvas,
          previewWorking,
          compositor,
          originSelection: activeSel,
          dx: 0,
          dy: 0,
        }
        selectionNudgeSessionRef.current = sess
      }

      const nextDx = sess.dx + deltaX
      const nextDy = sess.dy + deltaY
      sess.dx = nextDx
      sess.dy = nextDy

      const { width: docW, height: docH } = current.document.canvas
      const moved = applySelectionMoveToMaterializedCel(
        sess.baseWorking,
        sess.baseOffCanvas,
        docW,
        docH,
        sess.originSelection,
        nextDx,
        nextDy,
        current.document.palette,
      )
      sess.previewWorking.copyFrom(moved.working)
      sess.compositor.setWorkingTransform(0, 0, moved.offCanvasPixels)
      renderCompositeToCanvas(sess.compositor.renderPreview())
      setSelection(shiftEditorSelectionMask(sess.originSelection, nextDx, nextDy))
      setStatus(translateActive('msg.moveSelection', { dx: nextDx, dy: nextDy }))
      return true
    },
    [
      commitSelectionNudgeSession,
      findActiveCel,
      historyRef,
      notify,
      renderCompositeToCanvas,
      selection,
      selectionNudgeSessionRef,
      selectionRef,
      setSelection,
      setStatus,
    ],
  )

  return {
    nudgeActiveSelection,
    commitSelectionNudgeSession,
    cancelSelectionNudgeSession,
  }
}
