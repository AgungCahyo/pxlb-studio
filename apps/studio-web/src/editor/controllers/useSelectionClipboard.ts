import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import { findCel, type OffCanvasPixel, type ProjectDocument } from '@pxlb/document'
import { commitWorkingBuffer } from '@pxlb/engine'
import type { WorkspacePreferences } from '../components/SettingsModal'
import { encodePng } from '../export'
import type { EditorHistory } from '../history'
import {
  buildEditorSelectionFromMask,
  clearSelectionInWorking,
  combineEditorSelections,
  copySelectionFromWorking,
  createLayerContentSelectionMask,
  createSelectionMaskFromShape,
  isLayerEffectivelyLocked,
  materializeCelForCanvasEdit,
  pasteClipboardIntoWorking,
  syncLinkedCelBuffer,
  type EditorSelection,
  type EditorSnapshot,
  type PixelClipboard,
  type Point,
  type SelectionCombineMode,
  type SelectionRect,
  type SelectionShapeType,
  type ToolId,
} from '../model'
import {
  clearPersistedClipboard,
  loadPersistedClipboard,
  savePersistedClipboard,
} from '../persistence'
import { translateActive } from '../locale'

export function dedupePolygonPoints(rawPts: readonly Point[]): Point[] {
  const uniquePts: Point[] = []
  for (const p of rawPts) {
    const prev = uniquePts[uniquePts.length - 1]
    if (prev === undefined || prev.x !== p.x || prev.y !== p.y) {
      uniquePts.push(p)
    }
  }
  return uniquePts
}

export function filterOutSelectedOffCanvasPixels(
  pixels: readonly OffCanvasPixel[],
  offCanvasCoords?: readonly Point[],
): readonly OffCanvasPixel[] {
  if (offCanvasCoords === undefined || offCanvasCoords.length === 0 || pixels.length === 0) {
    return pixels
  }
  const selectedOff = new Set(offCanvasCoords.map((p) => `${p.x},${p.y}`))
  return pixels.filter((p) => !selectedOff.has(`${p.x},${p.y}`))
}

export function resolveClipboardPasteOrigin(
  clipboard: PixelClipboard,
  selectionRect: SelectionRect | null,
  pasteAtOriginalCoord: boolean,
): Point {
  if (pasteAtOriginalCoord) {
    return {
      x: clipboard.originX ?? selectionRect?.x ?? 0,
      y: clipboard.originY ?? selectionRect?.y ?? 0,
    }
  }
  return {
    x: selectionRect?.x ?? 0,
    y: selectionRect?.y ?? 0,
  }
}

export interface UseSelectionClipboardParams {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly selection: EditorSelection | null
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly selectionRef: MutableRefObject<EditorSelection | null>
  readonly selectionModeRef: MutableRefObject<SelectionCombineMode>
  readonly tool: ToolId
  readonly selectionType: SelectionShapeType
  readonly polygonDraftRef: MutableRefObject<Point[]>
  readonly polygonDraggingVertexRef: MutableRefObject<boolean>
  readonly setPolygonDraft: Dispatch<SetStateAction<Point[]>>
  readonly setPolygonHover: Dispatch<SetStateAction<Point | null>>
  readonly prefsRef: MutableRefObject<WorkspacePreferences>
  readonly commitDocument: (next: EditorSnapshot | ProjectDocument, label: string) => void
  readonly notify: (message: string) => void
  readonly setStorageQuotaError: Dispatch<SetStateAction<string | null>>
}

export function useSelectionClipboard({
  historyRef,
  selection,
  setSelection,
  selectionRef,
  selectionModeRef,
  tool,
  selectionType,
  polygonDraftRef,
  polygonDraggingVertexRef,
  setPolygonDraft,
  setPolygonHover,
  prefsRef,
  commitDocument,
  notify,
  setStorageQuotaError,
}: UseSelectionClipboardParams) {
  const [clipboard, setClipboard] = useState<PixelClipboard | null>(null)
  const [hasPersistedClipboard, setHasPersistedClipboard] = useState<boolean>(
    () => loadPersistedClipboard() !== null,
  )

  useEffect(() => {
    if (tool !== 'selection' || selectionType !== 'polygon') {
      polygonDraftRef.current = []
      polygonDraggingVertexRef.current = false
      setPolygonDraft([])
      setPolygonHover(null)
    }
  }, [tool, selectionType, polygonDraftRef, polygonDraggingVertexRef, setPolygonDraft, setPolygonHover])

  const findActiveCel = useCallback((current: EditorSnapshot) => {
    return findCel(current.document, current.activeLayerId, current.document.activeFrameId)
  }, [])

  const writeRgbaToOsClipboard = useCallback(async (rgba: Uint8ClampedArray, w: number, h: number) => {
    try {
      if (
        typeof navigator === 'undefined' ||
        typeof navigator.clipboard?.write !== 'function' ||
        typeof ClipboardItem === 'undefined'
      ) {
        return
      }
      const pngBlob = await encodePng(rgba, w, h)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
    } catch {
      // Ignore permission / headless browser restrictions and keep internal clipboard intact
    }
  }, [])

  const pasteOsImageBlob = useCallback(
    async (blob: Blob) => {
      try {
        let imgW = 0
        let imgH = 0
        let rawPixels: Uint8ClampedArray | null = null
        if (typeof createImageBitmap === 'function') {
          const bmp = await createImageBitmap(blob)
          imgW = bmp.width
          imgH = bmp.height
          const canvas = document.createElement('canvas')
          canvas.width = imgW
          canvas.height = imgH
          const ctx = canvas.getContext('2d')
          if (ctx !== null) {
            ctx.drawImage(bmp, 0, 0)
            rawPixels = new Uint8ClampedArray(ctx.getImageData(0, 0, imgW, imgH).data)
          }
          bmp.close?.()
        } else {
          const url = URL.createObjectURL(blob)
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image()
              el.onload = () => resolve(el)
              el.onerror = () => reject(new Error('Failed to decode clipboard image'))
              el.src = url
            })
            imgW = img.naturalWidth
            imgH = img.naturalHeight
            const canvas = document.createElement('canvas')
            canvas.width = imgW
            canvas.height = imgH
            const ctx = canvas.getContext('2d')
            if (ctx !== null) {
              ctx.drawImage(img, 0, 0)
              rawPixels = new Uint8ClampedArray(ctx.getImageData(0, 0, imgW, imgH).data)
            }
          } finally {
            URL.revokeObjectURL(url)
          }
        }
        if (rawPixels === null || imgW <= 0 || imgH <= 0) return

        const osClip: PixelClipboard = {
          width: imgW,
          height: imgH,
          indices: new Uint8Array(imgW * imgH),
          rgbaData: rawPixels,
        }
        setClipboard(osClip)
        const current = historyRef.current.present
        if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
          notify(translateActive('msg.layerLocked'))
          return
        }
        const cel = findActiveCel(current)
        if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
        const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
        const destX = selectionRef.current?.rect.x ?? 0
        const destY = selectionRef.current?.rect.y ?? 0
        savePersistedClipboard(imgW, imgH, destX, destY, rawPixels)
        setHasPersistedClipboard(true)
        pasteClipboardIntoWorking(
          working,
          current.document.canvas.width,
          current.document.canvas.height,
          osClip,
          destX,
          destY,
          current.document.palette,
        )
        commitDocument(
          syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
            offsetX: 0,
            offsetY: 0,
            offCanvasPixels: preservedOffCanvas,
          }),
          translateActive('msg.pasteOsImageCommit', { w: imgW, h: imgH }),
        )
      } catch {
        notify(translateActive('msg.couldNotReadClipboard'))
      }
    },
    [commitDocument, findActiveCel, historyRef, notify, selectionRef],
  )

  const handleCopySelection = useCallback(() => {
    if (selection === null) return
    const current = historyRef.current.present
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working } = materializeCelForCanvasEdit(current.document, cel)
    const clip = copySelectionFromWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      selection.mask,
      current.document.palette,
    )
    setClipboard(clip)
    const rgbaForClip = clip.rgbaData ?? new Uint8ClampedArray(clip.width * clip.height * 4)
    const res = savePersistedClipboard(
      clip.width,
      clip.height,
      selection.rect.x,
      selection.rect.y,
      rgbaForClip,
    )
    setHasPersistedClipboard(res.ok || hasPersistedClipboard)
    if (!res.ok && res.quotaExceeded) {
      setStorageQuotaError(res.error ?? translateActive('msg.quotaClipboardFailed'))
    }
    void writeRgbaToOsClipboard(rgbaForClip, clip.width, clip.height)
    notify(
      translateActive('msg.copiedSelection', {
        w: selection.rect.width,
        h: selection.rect.height,
      }),
    )
  }, [
    selection,
    historyRef,
    findActiveCel,
    hasPersistedClipboard,
    setStorageQuotaError,
    writeRgbaToOsClipboard,
    notify,
  ])

  const handleCutSelection = useCallback(() => {
    if (selection === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const clip = copySelectionFromWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      selection.mask,
      current.document.palette,
    )
    setClipboard(clip)
    const rgbaForClip = clip.rgbaData ?? new Uint8ClampedArray(clip.width * clip.height * 4)
    const res = savePersistedClipboard(
      clip.width,
      clip.height,
      selection.rect.x,
      selection.rect.y,
      rgbaForClip,
    )
    setHasPersistedClipboard(res.ok || hasPersistedClipboard)
    void writeRgbaToOsClipboard(rgbaForClip, clip.width, clip.height)
    clearSelectionInWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      current.document.palette,
      selection.mask,
    )
    const nextOffCanvas = filterOutSelectedOffCanvasPixels(
      preservedOffCanvas,
      selection.offCanvasCoords,
    )
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: nextOffCanvas,
      }),
      translateActive('msg.cutSelectionCommit'),
    )
  }, [
    selection,
    historyRef,
    findActiveCel,
    commitDocument,
    notify,
    hasPersistedClipboard,
    writeRgbaToOsClipboard,
  ])

  const handleClearSelection = useCallback(() => {
    if (selection === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    clearSelectionInWorking(
      working,
      current.document.canvas.width,
      selection.rect,
      current.document.palette,
      selection.mask,
    )
    const nextOffCanvas = filterOutSelectedOffCanvasPixels(
      preservedOffCanvas,
      selection.offCanvasCoords,
    )
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: nextOffCanvas,
      }),
      translateActive('msg.clearSelectionCommit'),
    )
  }, [selection, historyRef, findActiveCel, commitDocument, notify])

  const handlePasteSelection = useCallback(() => {
    const persisted = clipboard === null ? loadPersistedClipboard() : null
    const sourceClip: PixelClipboard | null =
      clipboard ??
      (persisted !== null
        ? {
            width: persisted.width,
            height: persisted.height,
            originX: persisted.originX,
            originY: persisted.originY,
            indices: new Uint8Array(persisted.width * persisted.height),
            rgbaData: persisted.rgba,
          }
        : null)
    if (sourceClip === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const pasteOrig = prefsRef.current.pasteAtOriginalCoord ?? true
    const { x: destX, y: destY } = resolveClipboardPasteOrigin(
      sourceClip,
      selection?.rect ?? null,
      pasteOrig,
    )
    pasteClipboardIntoWorking(
      working,
      current.document.canvas.width,
      current.document.canvas.height,
      sourceClip,
      destX,
      destY,
      current.document.palette,
    )
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      }),
      translateActive('msg.pastePixelsCommit'),
    )
  }, [clipboard, selection, historyRef, findActiveCel, prefsRef, commitDocument, notify])

  const handleSelectAllLayerContent = useCallback(() => {
    const current = historyRef.current.present
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const { working } = materializeCelForCanvasEdit(current.document, cel)
    const { width: docW, height: docH } = current.document.canvas
    const mask = createLayerContentSelectionMask(working, docW, docH)
    if (mask === null) {
      notify(translateActive('msg.noLayerContentSelect'))
      return
    }
    const nextSel = buildEditorSelectionFromMask(mask, docW, docH)
    setSelection(nextSel)
    if (nextSel !== null) {
      notify(
        translateActive('msg.selectedLayerContent', {
          w: nextSel.rect.width,
          h: nextSel.rect.height,
        }),
      )
    }
  }, [historyRef, findActiveCel, setSelection, notify])

  const commitPolygonSelection = useCallback(
    (pointsOverride?: readonly Point[]) => {
      const uniquePts = dedupePolygonPoints(pointsOverride ?? polygonDraftRef.current)
      polygonDraftRef.current = []
      polygonDraggingVertexRef.current = false
      setPolygonDraft([])
      setPolygonHover(null)
      if (uniquePts.length < 3) {
        notify(translateActive('msg.polyNeedCorners'))
        return
      }
      const { width: docW, height: docH } = historyRef.current.present.document.canvas
      const polyMask = createSelectionMaskFromShape('polygon', uniquePts, docW, docH)
      const nextSel = combineEditorSelections(
        selectionRef.current,
        polyMask,
        selectionModeRef.current,
        docW,
        docH,
      )
      setSelection(nextSel)
      notify(
        nextSel !== null
          ? translateActive('msg.polygonSelected', {
              w: nextSel.rect.width,
              h: nextSel.rect.height,
            })
          : translateActive('msg.selectionCleared'),
      )
    },
    [
      historyRef,
      notify,
      polygonDraftRef,
      polygonDraggingVertexRef,
      selectionModeRef,
      selectionRef,
      setPolygonDraft,
      setPolygonHover,
      setSelection,
    ],
  )

  const cancelPolygonSelection = useCallback(() => {
    polygonDraftRef.current = []
    polygonDraggingVertexRef.current = false
    setPolygonDraft([])
    setPolygonHover(null)
    notify(translateActive('msg.polyCancelled'))
  }, [notify, polygonDraftRef, polygonDraggingVertexRef, setPolygonDraft, setPolygonHover])

  const clearSavedClipboard = useCallback(() => {
    clearPersistedClipboard()
    setHasPersistedClipboard(false)
    notify(translateActive('msg.clearedSavedClipboard'))
  }, [notify])

  return {
    clipboard,
    hasPersistedClipboard,
    findActiveCel,
    pasteOsImageBlob,
    handleCopySelection,
    handleCutSelection,
    handleClearSelection,
    handlePasteSelection,
    handleSelectAllLayerContent,
    commitPolygonSelection,
    cancelPolygonSelection,
    clearSavedClipboard,
  }
}
