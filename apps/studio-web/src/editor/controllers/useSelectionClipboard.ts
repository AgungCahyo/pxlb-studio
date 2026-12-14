import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import { findCel, type OffCanvasPixel, type ProjectDocument } from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable } from '@pxlb/engine'
import type { WorkspacePreferences } from '../components/SettingsModal'
import type { FloatingPasteSession } from '../config/workspaceDefaults'
import { encodePng } from '../export'
import type { EditorHistory } from '../history'
import type { CommitDocumentOptions } from '../state/useEditorHistory'
import { translateActive } from '../locale'
import {
  clearSelectionInWorking,
  combineEditorSelections,
  copySelectionFromWorking,
  createLayerContentSelectionMask,
  createSelectionMaskFromShape,
  createStrokeCompositor,
  isLayerEffectivelyLocked,
  materializeCelForCanvasEdit,
  syncLinkedCelBuffer,
  buildEditorSelectionFromMask,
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
import {
  applyClipboardTransformToMaterializedCel,
  type PerspectiveCorners,
  type SelectionTransformParams,
} from '../pixquareTools'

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
  canvasSize?: { readonly width: number; readonly height: number },
): Point {
  if (selectionRect !== null) {
    return {
      x: selectionRect.x,
      y: selectionRect.y,
    }
  }
  if (pasteAtOriginalCoord && clipboard.originX !== undefined && clipboard.originY !== undefined) {
    return {
      x: clipboard.originX,
      y: clipboard.originY,
    }
  }
  if (canvasSize !== undefined && clipboard.originX === undefined) {
    return {
      x: Math.floor((canvasSize.width - clipboard.width) / 2),
      y: Math.floor((canvasSize.height - clipboard.height) / 2),
    }
  }
  return { x: 0, y: 0 }
}

export function computeRgbaFingerprint(
  width: number,
  height: number,
  rgba?: Uint8ClampedArray | Uint8Array | null,
): string | null {
  if (rgba === undefined || rgba === null || width <= 0 || height <= 0) return null
  let h1 = 0x811c9dc5 >>> 0
  let h2 = 0x9e3779b9 >>> 0
  for (let i = 0; i < rgba.length; i += 1) {
    const b = rgba[i] ?? 0
    h1 ^= b
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 = (Math.imul(h2 ^ (b + (i & 0xff)), 0x85ebca6b) >>> 0)
  }
  return `${width}x${height}:${h1.toString(16).padStart(8, '0')}:${h2.toString(16).padStart(8, '0')}`
}

export function arbitratePasteCandidate(
  osClip: PixelClipboard | null,
  internalClip: PixelClipboard | null,
  lastInternalFingerprint?: string | null,
): PixelClipboard | null {
  if (osClip !== null) {
    const osFp = computeRgbaFingerprint(osClip.width, osClip.height, osClip.rgbaData)
    const internalFp =
      internalClip !== null
        ? computeRgbaFingerprint(internalClip.width, internalClip.height, internalClip.rgbaData)
        : null
    if (
      internalClip !== null &&
      osFp !== null &&
      (osFp === internalFp || (lastInternalFingerprint != null && osFp === lastInternalFingerprint))
    ) {
      return internalClip
    }
    return osClip
  }
  return internalClip
}

export function verifyCutCopyCompleteness(
  clipboard: PixelClipboard,
  selection: EditorSelection,
  preservedOffCanvas: readonly OffCanvasPixel[],
): boolean {
  if (
    clipboard.width <= 0 ||
    clipboard.height <= 0 ||
    clipboard.width !== selection.rect.width ||
    clipboard.height !== selection.rect.height
  ) {
    return false
  }
  if (selection.offCanvasCoords !== undefined && selection.offCanvasCoords.length > 0) {
    const nonZeroOff = new Set<string>()
    for (const px of preservedOffCanvas) {
      if (px.value !== 0) nonZeroOff.add(`${px.x},${px.y}`)
    }
    const copiedOff = new Set<string>()
    for (const op of clipboard.offCanvasPixels ?? []) {
      copiedOff.add(`${selection.rect.x + op.dx},${selection.rect.y + op.dy}`)
    }
    for (const pt of selection.offCanvasCoords) {
      const key = `${pt.x},${pt.y}`
      if (nonZeroOff.has(key) && !copiedOff.has(key)) {
        return false
      }
    }
  }
  return true
}

function buildFloatingPerspectiveCorners(
  destX: number,
  destY: number,
  width: number,
  height: number,
): PerspectiveCorners {
  return {
    tl: { x: destX, y: destY },
    tr: { x: destX + width, y: destY },
    br: { x: destX + width, y: destY + height },
    bl: { x: destX, y: destY + height },
  }
}

export type FloatingTransformDragRef = MutableRefObject<{
  kind:
    | 'move'
    | 'rotate'
    | 'nw'
    | 'n'
    | 'ne'
    | 'e'
    | 'se'
    | 's'
    | 'sw'
    | 'w'
    | 'tl'
    | 'tr'
    | 'br'
    | 'bl'
  startDoc: Point
  startDestX: number
  startDestY: number
  startDx: number
  startDy: number
  startScaleX: number
  startScaleY: number
  startRot: number
  startCorners: PerspectiveCorners
} | null>

export interface UseSelectionClipboardParams {
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly composite?: Uint8ClampedArray
  readonly renderCompositeToCanvas?: (pixels: Uint8ClampedArray) => void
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
  readonly floatingPasteSessionRef?: MutableRefObject<FloatingPasteSession | null>
  readonly setFloatingPasteSession?: Dispatch<SetStateAction<FloatingPasteSession | null>>
  readonly floatingPasteDragRef?: FloatingTransformDragRef
  readonly commitSelectionNudgeSession?: () => boolean
  readonly commitDocument: (
    next: EditorSnapshot | ProjectDocument,
    label: string,
    options?: CommitDocumentOptions,
  ) => void
  readonly notify: (message: string) => void
  readonly setStorageQuotaError: Dispatch<SetStateAction<string | null>>
}

export function useSelectionClipboard({
  historyRef,
  composite,
  renderCompositeToCanvas,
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
  floatingPasteSessionRef: externalFpRef,
  setFloatingPasteSession: externalSetFp,
  floatingPasteDragRef: externalFpDragRef,
  commitSelectionNudgeSession,
  commitDocument,
  notify,
  setStorageQuotaError,
}: UseSelectionClipboardParams) {
  const [clipboard, setClipboard] = useState<PixelClipboard | null>(null)
  const [hasPersistedClipboard, setHasPersistedClipboard] = useState<boolean>(
    () => loadPersistedClipboard() !== null,
  )
  const clipboardRef = useRef<PixelClipboard | null>(clipboard)
  clipboardRef.current = clipboard
  const lastInternalFingerprintRef = useRef<string | null>(null)
  const latestCompositeRef = useRef<Uint8ClampedArray | undefined>(composite)
  latestCompositeRef.current = composite

  const fallbackFpRef = useRef<FloatingPasteSession | null>(null)
  const [, setFallbackFp] = useState<FloatingPasteSession | null>(null)
  const fallbackFpDragRef = useRef<NonNullable<FloatingTransformDragRef['current']> | null>(null)

  const floatingPasteSessionRef = externalFpRef ?? fallbackFpRef
  const setFloatingPasteSession = externalSetFp ?? setFallbackFp
  const floatingPasteDragRef = externalFpDragRef ?? fallbackFpDragRef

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

  const persistClipboardSafely = useCallback(
    (clip: PixelClipboard): boolean => {
      const res = savePersistedClipboard(clip)
      if (res.ok) {
        setHasPersistedClipboard(true)
        return true
      }
      if (res.quotaExceeded) {
        setStorageQuotaError(res.error ?? translateActive('msg.quotaClipboardFailed'))
        notify(translateActive('msg.clipboardQuotaFallback'))
      } else if (res.error) {
        notify(res.error)
      }
      return false
    },
    [notify, setStorageQuotaError],
  )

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

  const decodeImageBlobToClipboard = useCallback(async (blob: Blob): Promise<PixelClipboard | null> => {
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
    if (rawPixels === null || imgW <= 0 || imgH <= 0) return null
    return {
      width: imgW,
      height: imgH,
      colorMode: 'rgba8',
      indices: new Uint8Array(imgW * imgH),
      rgbaData: rawPixels,
    }
  }, [])

  const applyFloatingSessionTransform = useCallback(
    (fp: FloatingPasteSession, doc: ProjectDocument) => {
      const params: SelectionTransformParams = {
        dx: fp.dx,
        dy: fp.dy,
        scaleX: fp.scaleX,
        scaleY: fp.scaleY,
        rotationDeg: fp.rotationDeg,
        skewX: fp.skewX,
        skewY: fp.skewY,
        perspectiveCorners: fp.perspectiveMode ? fp.perspectiveCorners : null,
      }
      return applyClipboardTransformToMaterializedCel(
        fp.baseWorking,
        fp.baseOffCanvas,
        doc.canvas.width,
        doc.canvas.height,
        fp.clipboard,
        fp.destX,
        fp.destY,
        params,
        doc.palette,
      )
    },
    [],
  )

  const redrawFloatingPasteSession = useCallback(
    (fp: FloatingPasteSession): void => {
      const current = historyRef.current.present
      const res = applyFloatingSessionTransform(fp, current.document)
      fp.previewWorking.copyFrom(res.working)
      fp.compositor.setWorkingTransform(0, 0, res.offCanvasPixels)
      renderCompositeToCanvas?.(fp.compositor.renderPreview())
      setSelection(res.transformedSelection)
    },
    [applyFloatingSessionTransform, historyRef, renderCompositeToCanvas, setSelection],
  )

  const commitFloatingPasteSession = useCallback((): boolean => {
    const fp = floatingPasteSessionRef.current
    if (fp === null) return false
    floatingPasteSessionRef.current = null
    setFloatingPasteSession(null)
    floatingPasteDragRef.current = null
    const current = historyRef.current.present
    const res = applyFloatingSessionTransform(fp, current.document)
    setSelection(res.transformedSelection)
    commitDocument(
      syncLinkedCelBuffer(current.document, fp.celId, commitWorkingBuffer(res.working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: res.offCanvasPixels,
      }),
      fp.kind === 'duplicate'
        ? translateActive('msg.duplicateSelectionCommit')
        : translateActive('msg.pastePixelsCommit'),
      {
        beforeSelection: fp.preSessionSelection,
        afterSelection: res.transformedSelection,
      },
    )
    return true
  }, [
    applyFloatingSessionTransform,
    commitDocument,
    floatingPasteDragRef,
    floatingPasteSessionRef,
    historyRef,
    setFloatingPasteSession,
    setSelection,
  ])

  const cancelFloatingPasteSession = useCallback((): boolean => {
    const fp = floatingPasteSessionRef.current
    if (fp === null) return false
    floatingPasteSessionRef.current = null
    setFloatingPasteSession(null)
    floatingPasteDragRef.current = null
    setSelection(fp.preSessionSelection)
    if (latestCompositeRef.current !== undefined) {
      renderCompositeToCanvas?.(latestCompositeRef.current)
    }
    notify(
      fp.kind === 'duplicate'
        ? translateActive('msg.floatingDuplicateCancelled')
        : translateActive('msg.floatingPasteCancelled'),
    )
    return true
  }, [
    floatingPasteDragRef,
    floatingPasteSessionRef,
    notify,
    renderCompositeToCanvas,
    setFloatingPasteSession,
    setSelection,
  ])

  const startFloatingPasteSession = useCallback(
    (
      sourceClip: PixelClipboard,
      kind: 'paste' | 'duplicate',
      overrideDest?: Point,
    ): boolean => {
      commitSelectionNudgeSession?.()
      if (floatingPasteSessionRef.current !== null) {
        commitFloatingPasteSession()
      }
      const current = historyRef.current.present
      if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
        notify(translateActive('msg.layerLocked'))
        return false
      }
      const cel = findActiveCel(current)
      if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
        return false
      }
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      const docW = current.document.canvas.width
      const docH = current.document.canvas.height
      const pasteOrig = prefsRef.current.pasteAtOriginalCoord ?? true
      const resolvedDest =
        overrideDest ??
        resolveClipboardPasteOrigin(
          sourceClip,
          selectionRef.current?.rect ?? null,
          pasteOrig,
          { width: docW, height: docH },
        )
      const destX = Math.round(resolvedDest.x)
      const destY = Math.round(resolvedDest.y)
      const previewWorking = createWorkingFromImmutable(commitWorkingBuffer(working))
      const compositor = createStrokeCompositor(
        current.document,
        current.activeLayerId,
        previewWorking,
        current.document.palette,
        { offsetX: 0, offsetY: 0, offCanvasPixels: preservedOffCanvas },
      )
      const session: FloatingPasteSession = {
        kind,
        celId: cel.id,
        layerId: current.activeLayerId,
        frameId: current.document.activeFrameId,
        clipboard: sourceClip,
        baseWorking: working,
        baseOffCanvas: preservedOffCanvas,
        compositor,
        previewWorking,
        originDestX: destX,
        originDestY: destY,
        destX,
        destY,
        dx: 0,
        dy: 0,
        transformActive: false,
        scaleX: 1,
        scaleY: 1,
        rotationDeg: 0,
        skewX: 0,
        skewY: 0,
        pivot: 'auto',
        perspectiveMode: false,
        perspectiveCorners: buildFloatingPerspectiveCorners(
          destX,
          destY,
          Math.max(1, sourceClip.width),
          Math.max(1, sourceClip.height),
        ),
        preSessionSelection: selectionRef.current,
      }
      floatingPasteSessionRef.current = session
      setFloatingPasteSession(session)
      redrawFloatingPasteSession(session)
      notify(
        kind === 'duplicate'
          ? translateActive('msg.floatingDuplicateHint')
          : translateActive('msg.floatingPasteHint'),
      )
      return true
    },
    [
      commitFloatingPasteSession,
      commitSelectionNudgeSession,
      findActiveCel,
      floatingPasteSessionRef,
      historyRef,
      notify,
      prefsRef,
      redrawFloatingPasteSession,
      selectionRef,
      setFloatingPasteSession,
    ],
  )

  const moveFloatingPasteSession = useCallback(
    (nextDestX: number, nextDestY: number): void => {
      const fp = floatingPasteSessionRef.current
      if (fp === null) return
      const rx = Math.round(nextDestX)
      const ry = Math.round(nextDestY)
      if (rx === fp.destX && ry === fp.destY) return
      const shiftX = rx - fp.destX
      const shiftY = ry - fp.destY
      const nextSession: FloatingPasteSession = {
        ...fp,
        destX: rx,
        destY: ry,
        perspectiveCorners: {
          tl: { x: fp.perspectiveCorners.tl.x + shiftX, y: fp.perspectiveCorners.tl.y + shiftY },
          tr: { x: fp.perspectiveCorners.tr.x + shiftX, y: fp.perspectiveCorners.tr.y + shiftY },
          br: { x: fp.perspectiveCorners.br.x + shiftX, y: fp.perspectiveCorners.br.y + shiftY },
          bl: { x: fp.perspectiveCorners.bl.x + shiftX, y: fp.perspectiveCorners.bl.y + shiftY },
        },
      }
      floatingPasteSessionRef.current = nextSession
      setFloatingPasteSession(nextSession)
      redrawFloatingPasteSession(nextSession)
    },
    [floatingPasteSessionRef, redrawFloatingPasteSession, setFloatingPasteSession],
  )

  const nudgeFloatingPasteSession = useCallback(
    (dx: number, dy: number): boolean => {
      const fp = floatingPasteSessionRef.current
      if (fp === null) return false
      moveFloatingPasteSession(fp.destX + dx, fp.destY + dy)
      return true
    },
    [floatingPasteSessionRef, moveFloatingPasteSession],
  )

  const updateFloatingPasteSession = useCallback(
    (updater: (prev: FloatingPasteSession) => FloatingPasteSession): void => {
      const fp = floatingPasteSessionRef.current
      if (fp === null) return
      const next = updater(fp)
      floatingPasteSessionRef.current = next
      setFloatingPasteSession(next)
      redrawFloatingPasteSession(next)
    },
    [floatingPasteSessionRef, redrawFloatingPasteSession, setFloatingPasteSession],
  )

  const resolveInternalClipboard = useCallback((): PixelClipboard | null => {
    const mem = clipboardRef.current
    if (mem !== null) return mem
    const persisted = loadPersistedClipboard()
    if (persisted !== null) {
      setHasPersistedClipboard(true)
      return persisted
    }
    return null
  }, [])

  const arbitrateAndStartPaste = useCallback(
    (osClip: PixelClipboard | null): boolean => {
      const internalClip = resolveInternalClipboard()
      const chosen = arbitratePasteCandidate(
        osClip,
        internalClip,
        lastInternalFingerprintRef.current,
      )
      if (chosen === null) {
        notify(translateActive('msg.pasteNothingToPaste'))
        return false
      }
      if (chosen === osClip) {
        clipboardRef.current = chosen
        setClipboard(chosen)
        lastInternalFingerprintRef.current = computeRgbaFingerprint(
          chosen.width,
          chosen.height,
          chosen.rgbaData,
        )
        persistClipboardSafely(chosen)
      }
      return startFloatingPasteSession(chosen, 'paste')
    },
    [notify, persistClipboardSafely, resolveInternalClipboard, startFloatingPasteSession],
  )

  const pasteOsImageBlob = useCallback(
    async (blob: Blob) => {
      try {
        const osClip = await decodeImageBlobToClipboard(blob)
        if (osClip === null) return
        arbitrateAndStartPaste(osClip)
      } catch {
        notify(translateActive('msg.couldNotReadClipboard'))
      }
    },
    [arbitrateAndStartPaste, decodeImageBlobToClipboard, notify],
  )

  const handleCopySelection = useCallback(() => {
    commitSelectionNudgeSession?.()
    const activeSel = selectionRef.current ?? selection
    if (activeSel === null) return
    const current = historyRef.current.present
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return
    const fp = floatingPasteSessionRef.current
    let clip: PixelClipboard
    if (fp !== null && fp.celId === cel.id) {
      const res = applyFloatingSessionTransform(fp, current.document)
      clip = copySelectionFromWorking(
        res.working,
        current.document.canvas.width,
        activeSel.rect,
        activeSel.mask,
        current.document.palette,
        res.offCanvasPixels,
        activeSel.offCanvasCoords,
      )
    } else {
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
      clip = copySelectionFromWorking(
        working,
        current.document.canvas.width,
        activeSel.rect,
        activeSel.mask,
        current.document.palette,
        preservedOffCanvas,
        activeSel.offCanvasCoords,
      )
    }
    clipboardRef.current = clip
    setClipboard(clip)
    const rgbaForClip = clip.rgbaData ?? new Uint8ClampedArray(clip.width * clip.height * 4)
    lastInternalFingerprintRef.current = computeRgbaFingerprint(clip.width, clip.height, rgbaForClip)
    persistClipboardSafely(clip)
    void writeRgbaToOsClipboard(rgbaForClip, clip.width, clip.height)
    notify(
      translateActive('msg.copiedSelection', {
        w: activeSel.rect.width,
        h: activeSel.rect.height,
      }),
    )
  }, [
    applyFloatingSessionTransform,
    commitSelectionNudgeSession,
    findActiveCel,
    floatingPasteSessionRef,
    historyRef,
    notify,
    persistClipboardSafely,
    selection,
    selectionRef,
    writeRgbaToOsClipboard,
  ])

  const handleCutSelection = useCallback(() => {
    commitSelectionNudgeSession?.()
    const activeSel = selectionRef.current ?? selection
    if (activeSel === null) return
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify(translateActive('msg.layerLocked'))
      return
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) return

    if (floatingPasteSessionRef.current !== null) {
      commitFloatingPasteSession()
    }
    const latest = historyRef.current.present
    const latestCel = findActiveCel(latest)
    if (latestCel === null || (latestCel.buffer.kind !== 'indexed8' && latestCel.buffer.kind !== 'rgba8')) {
      return
    }

    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(latest.document, latestCel)
    const clip = copySelectionFromWorking(
      working,
      latest.document.canvas.width,
      activeSel.rect,
      activeSel.mask,
      latest.document.palette,
      preservedOffCanvas,
      activeSel.offCanvasCoords,
    )

    if (!verifyCutCopyCompleteness(clip, activeSel, preservedOffCanvas)) {
      notify(translateActive('msg.couldNotReadClipboard'))
      return
    }

    clipboardRef.current = clip
    setClipboard(clip)
    const rgbaForClip = clip.rgbaData ?? new Uint8ClampedArray(clip.width * clip.height * 4)
    lastInternalFingerprintRef.current = computeRgbaFingerprint(clip.width, clip.height, rgbaForClip)
    persistClipboardSafely(clip)
    void writeRgbaToOsClipboard(rgbaForClip, clip.width, clip.height)

    clearSelectionInWorking(
      working,
      latest.document.canvas.width,
      activeSel.rect,
      latest.document.palette,
      activeSel.mask,
    )
    const nextOffCanvas = filterOutSelectedOffCanvasPixels(
      preservedOffCanvas,
      activeSel.offCanvasCoords,
    )
    commitDocument(
      syncLinkedCelBuffer(latest.document, latestCel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: nextOffCanvas,
      }),
      translateActive('msg.cutSelectionCommit'),
      { beforeSelection: activeSel, afterSelection: activeSel },
    )
  }, [
    commitDocument,
    commitFloatingPasteSession,
    commitSelectionNudgeSession,
    findActiveCel,
    floatingPasteSessionRef,
    historyRef,
    notify,
    persistClipboardSafely,
    selection,
    selectionRef,
    writeRgbaToOsClipboard,
  ])

  const handleClearSelection = useCallback(() => {
    if (floatingPasteSessionRef.current !== null) {
      cancelFloatingPasteSession()
      return
    }
    commitSelectionNudgeSession?.()
    const activeSel = selectionRef.current ?? selection
    if (activeSel === null) return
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
      activeSel.rect,
      current.document.palette,
      activeSel.mask,
    )
    const nextOffCanvas = filterOutSelectedOffCanvasPixels(
      preservedOffCanvas,
      activeSel.offCanvasCoords,
    )
    commitDocument(
      syncLinkedCelBuffer(current.document, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: nextOffCanvas,
      }),
      translateActive('msg.clearSelectionCommit'),
      { beforeSelection: activeSel, afterSelection: activeSel },
    )
  }, [
    cancelFloatingPasteSession,
    commitDocument,
    commitSelectionNudgeSession,
    findActiveCel,
    floatingPasteSessionRef,
    historyRef,
    notify,
    selection,
    selectionRef,
  ])

  const handlePasteSelection = useCallback(async () => {
    let osClip: PixelClipboard | null = null
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.read === 'function') {
      try {
        const clipItems = await navigator.clipboard.read()
        for (const item of clipItems) {
          const imgType = item.types.find((t) => t.startsWith('image/'))
          if (imgType !== undefined) {
            const blob = await item.getType(imgType)
            osClip = await decodeImageBlobToClipboard(blob)
            if (osClip !== null) break
          }
        }
      } catch {
        // Permission denied or unavailable; fall through cleanly to internal clipboard
      }
    }
    arbitrateAndStartPaste(osClip)
  }, [arbitrateAndStartPaste, decodeImageBlobToClipboard])

  const handlePasteClipboardEvent = useCallback(
    async (event: ClipboardEvent): Promise<boolean> => {
      const items = Array.from(event.clipboardData?.items ?? [])
      const imgItem = items.find((item) => item.type.startsWith('image/'))
      if (imgItem !== undefined) {
        const blob = imgItem.getAsFile()
        if (blob !== null) {
          event.preventDefault()
          await pasteOsImageBlob(blob)
          return true
        }
      }
      const started = arbitrateAndStartPaste(null)
      if (started) event.preventDefault()
      return started
    },
    [arbitrateAndStartPaste, pasteOsImageBlob],
  )

  const handleDuplicateSelection = useCallback((): boolean => {
    commitSelectionNudgeSession?.()
    if (floatingPasteSessionRef.current !== null) {
      commitFloatingPasteSession()
    }
    const activeSel = selectionRef.current ?? selection
    if (activeSel === null) return false
    const current = historyRef.current.present
    if (isLayerEffectivelyLocked(current.document, current.activeLayerId)) {
      notify(translateActive('msg.layerLocked'))
      return false
    }
    const cel = findActiveCel(current)
    if (cel === null || (cel.buffer.kind !== 'indexed8' && cel.buffer.kind !== 'rgba8')) {
      return false
    }
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(current.document, cel)
    const dupClip = copySelectionFromWorking(
      working,
      current.document.canvas.width,
      activeSel.rect,
      activeSel.mask,
      current.document.palette,
      preservedOffCanvas,
      activeSel.offCanvasCoords,
    )
    return startFloatingPasteSession(dupClip, 'duplicate', {
      x: activeSel.rect.x,
      y: activeSel.rect.y,
    })
  }, [
    commitFloatingPasteSession,
    commitSelectionNudgeSession,
    findActiveCel,
    floatingPasteSessionRef,
    historyRef,
    notify,
    selection,
    selectionRef,
    startFloatingPasteSession,
  ])

  const handleSelectAllLayerContent = useCallback(() => {
    commitSelectionNudgeSession?.()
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
  }, [commitSelectionNudgeSession, historyRef, findActiveCel, setSelection, notify])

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

  const undoPolygonVertex = useCallback(() => {
    const prev = polygonDraftRef.current
    if (prev.length === 0) return
    const next = prev.slice(0, -1)
    polygonDraftRef.current = next
    polygonDraggingVertexRef.current = false
    setPolygonDraft(next)
    if (next.length === 0) {
      setPolygonHover(null)
      notify(translateActive('msg.polyCancelled'))
      return
    }
    notify(
      next.length >= 3
        ? translateActive('msg.polygonReadyHint', { count: next.length })
        : translateActive('msg.polygonTapCorners', { count: next.length }),
    )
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
    handlePasteClipboardEvent,
    handleCopySelection,
    handleCutSelection,
    handleClearSelection,
    handlePasteSelection,
    handleDuplicateSelection,
    startFloatingPasteSession,
    moveFloatingPasteSession,
    nudgeFloatingPasteSession,
    updateFloatingPasteSession,
    commitFloatingPasteSession,
    cancelFloatingPasteSession,
    handleSelectAllLayerContent,
    commitPolygonSelection,
    cancelPolygonSelection,
    undoPolygonVertex,
    clearSavedClipboard,
  }
}
