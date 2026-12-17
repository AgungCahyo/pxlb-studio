import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react'
import type { MouseWheelAction } from '../config/keyboardShortcuts'
import { clampZoom, computeAnchoredZoomPan, type Point } from '../model'
import { fitZoom } from '../utils/geometry'
import { invalidateAllCachedRects } from '../utils/layoutRectCache'
import { translateActive } from '../locale'

export function computeWheelZoomFactor(deltaY: number, deltaMode: number): number | null {
  const modeScale = deltaMode === 1 ? 32 : deltaMode === 2 ? 400 : 1
  const dy = deltaY * modeScale
  if (dy === 0) return null
  const clampedDy = Math.max(-240, Math.min(240, dy))
  return Math.exp(-clampedDy * 0.00186)
}

export interface WheelGestureTrackerState {
  lastPanAt: number
}

export type WheelGestureAction =
  | { readonly kind: 'zoom'; readonly factor: number }
  | { readonly kind: 'pan'; readonly dx: number; readonly dy: number }

export function createWheelGestureTracker(): WheelGestureTrackerState {
  return { lastPanAt: -Infinity }
}

const TOUCHPAD_PAN_STREAM_WINDOW_MS = 180

/**
 * Classifies WheelEvent across physical mouse wheels, Shift+Wheel horizontal scroll,
 * touchpad two-finger scroll panning, and touchpad pinch / Ctrl+Wheel zoom.
 */
export function classifyWheelGesture(
  event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
  tracker: WheelGestureTrackerState,
  nowMs: number,
): WheelGestureAction | null {
  if (event.ctrlKey || event.metaKey) {
    const rawDy =
      event.deltaMode === 0 && Math.abs(event.deltaY) > 0 && Math.abs(event.deltaY) < 40
        ? event.deltaY * 2.2
        : event.deltaY
    const factor = computeWheelZoomFactor(rawDy, event.deltaMode)
    return factor === null ? null : { kind: 'zoom', factor }
  }

  const unitScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1

  if (event.shiftKey) {
    const rawDx = Math.abs(event.deltaX) > 0.01 ? event.deltaX : event.deltaY
    const rawDy = Math.abs(event.deltaX) > 0.01 ? event.deltaY : 0
    const dx = -rawDx * unitScale
    const dy = -rawDy * unitScale
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return null
    tracker.lastPanAt = nowMs
    return { kind: 'pan', dx, dy }
  }

  if (event.deltaMode !== 0) {
    const factor = computeWheelZoomFactor(event.deltaY, event.deltaMode)
    return factor === null ? null : { kind: 'zoom', factor }
  }

  const absX = Math.abs(event.deltaX)
  const absY = Math.abs(event.deltaY)
  if (absX < 0.01 && absY < 0.01) return null

  const isDiscreteMouseDetent =
    absX < 0.01 &&
    Number.isInteger(event.deltaY) &&
    absY >= 40 &&
    (absY % 40 === 0 || absY % 50 === 0)

  const inTouchpadPanStream = nowMs - tracker.lastPanAt < TOUCHPAD_PAN_STREAM_WINDOW_MS

  if (isDiscreteMouseDetent && !inTouchpadPanStream) {
    const factor = computeWheelZoomFactor(event.deltaY, 0)
    return factor === null ? null : { kind: 'zoom', factor }
  }

  tracker.lastPanAt = nowMs
  return {
    kind: 'pan',
    dx: -event.deltaX,
    dy: -event.deltaY,
  }
}

export function computeViewportFittedZoom(
  viewportWidth: number,
  viewportHeight: number,
  padX: number,
  padY: number,
  docWidth: number,
  docHeight: number,
): number {
  const fallback = fitZoom(Math.max(docWidth, docHeight))
  if (viewportWidth <= 0 || viewportHeight <= 0) return fallback
  const availW = Math.max(120, viewportWidth - padX - 24)
  const availH = Math.max(120, viewportHeight - padY - 24)
  const maxScale = Math.min(availW / Math.max(1, docWidth), availH / Math.max(1, docHeight))
  const capped = Math.min(fallback, maxScale >= 1 ? Math.floor(maxScale * 2) / 2 : maxScale)
  return clampZoom(capped)
}

export function computeFocusPixelPan(
  pixelX: number,
  pixelY: number,
  docWidth: number,
  docHeight: number,
  zoom: number,
): Point {
  return {
    x: (docWidth / 2 - (pixelX + 0.5)) * zoom,
    y: (docHeight / 2 - (pixelY + 0.5)) * zoom,
  }
}

export interface UseViewportZoomPanParams {
  readonly width: number
  readonly height: number
  readonly viewportRef: RefObject<HTMLDivElement | null>
  readonly surfaceRef: RefObject<HTMLDivElement | null>
  readonly zoomRef: MutableRefObject<number>
  readonly renderedZoomRef: MutableRefObject<number>
  readonly panStateRef: MutableRefObject<Point>
  readonly canvasRotationRef: MutableRefObject<number>
  readonly setZoom: Dispatch<SetStateAction<number>>
  readonly setRenderedZoom: Dispatch<SetStateAction<number>>
  readonly setPan: Dispatch<SetStateAction<Point>>
  readonly setCanvasRotation: Dispatch<SetStateAction<number>>
  readonly notify: (message: string) => void
  readonly editorActive?: boolean
  readonly getWheelAction?: () => MouseWheelAction
  readonly onWheelBrushSize?: (delta: -1 | 1) => void
  readonly onWheelFrameScrub?: (delta: -1 | 1) => void
  readonly onWheelLayerCycle?: (delta: -1 | 1) => void
}

/** Single source of truth for the canvas surface transform (also used by the React render). */
export function buildSurfaceTransform(
  pan: Point,
  zoom: number,
  renderedZoom: number,
  rotationDeg: number,
): string {
  const scaleFactor = renderedZoom > 0 ? zoom / renderedZoom : 1
  const scalePart = Math.abs(scaleFactor - 1) > 1e-4 ? ` scale(${scaleFactor})` : ''
  return `translate(${pan.x}px, ${pan.y}px) rotate(${rotationDeg}deg)${scalePart}`
}

/** React state is synced at most this often while a zoom/pinch gesture is running. */
export const ZOOM_PAN_SYNC_INTERVAL_MS = 100

export function useViewportZoomPan({
  width,
  height,
  viewportRef,
  surfaceRef,
  zoomRef,
  renderedZoomRef,
  panStateRef,
  canvasRotationRef,
  setZoom,
  setRenderedZoom,
  setPan,
  setCanvasRotation,
  notify,
  editorActive = true,
  getWheelAction,
  onWheelBrushSize,
  onWheelFrameScrub,
  onWheelLayerCycle,
}: UseViewportZoomPanParams) {
  const wheelPrefsRef = useRef({
    getWheelAction,
    onWheelBrushSize,
    onWheelFrameScrub,
    onWheelLayerCycle,
  })
  wheelPrefsRef.current = {
    getWheelAction,
    onWheelBrushSize,
    onWheelFrameScrub,
    onWheelLayerCycle,
  }
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  })
  const zoomPanSyncTimerRef = useRef<number | null>(null)
  const zoomSettleTimerRef = useRef<number | null>(null)

  // P0-4: Track live viewport size for PreviewWindow SyncCenter reticle
  useEffect(() => {
    if (!editorActive) return
    const el = viewportRef.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const updateSize = () => {
      invalidateAllCachedRects()
      const rect = el.getBoundingClientRect()
      setViewportSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
    updateSize()
    const obs = new ResizeObserver(updateSize)
    obs.observe(el)
    return () => obs.disconnect()
  }, [viewportRef, editorActive])

  const applySurfaceTransform = useCallback(
    (
      nextPan: Point = panStateRef.current,
      nextZoom: number = zoomRef.current,
      nextRot: number = canvasRotationRef.current,
    ) => {
      const surface = surfaceRef.current
      if (surface === null) return
      surface.style.transform = buildSurfaceTransform(nextPan, nextZoom, renderedZoomRef.current, nextRot)
      invalidateAllCachedRects()
    },
    [canvasRotationRef, panStateRef, renderedZoomRef, surfaceRef, zoomRef],
  )

  const scheduleZoomPanSync = useCallback(() => {
    if (zoomPanSyncTimerRef.current !== null) return
    zoomPanSyncTimerRef.current = window.setTimeout(() => {
      zoomPanSyncTimerRef.current = null
      setZoom(zoomRef.current)
      setPan(panStateRef.current)
    }, ZOOM_PAN_SYNC_INTERVAL_MS)
  }, [panStateRef, setPan, setZoom, zoomRef])

  const applyImmediateZoomPan = useCallback(
    (nextZoom: number, nextPan: Point, nextRotation?: number) => {
      if (zoomPanSyncTimerRef.current !== null) {
        window.clearTimeout(zoomPanSyncTimerRef.current)
        zoomPanSyncTimerRef.current = null
      }
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current)
        zoomSettleTimerRef.current = null
      }
      const clamped = clampZoom(nextZoom)
      zoomRef.current = clamped
      renderedZoomRef.current = clamped
      panStateRef.current = nextPan
      if (nextRotation !== undefined) {
        canvasRotationRef.current = nextRotation
        setCanvasRotation(nextRotation)
      }
      setZoom(clamped)
      setRenderedZoom(clamped)
      setPan(nextPan)
      applySurfaceTransform(nextPan, clamped, nextRotation ?? canvasRotationRef.current)
    },
    [
      applySurfaceTransform,
      canvasRotationRef,
      panStateRef,
      renderedZoomRef,
      setCanvasRotation,
      setPan,
      setRenderedZoom,
      setZoom,
      zoomRef,
    ],
  )

  const computeFitZoom = useCallback(
    (docWidth: number, docHeight: number): number => {
      const viewport = viewportRef.current
      const fallback = fitZoom(Math.max(docWidth, docHeight))
      if (viewport === null) return fallback
      const rect = viewport.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return fallback
      const style = window.getComputedStyle(viewport)
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
      return computeViewportFittedZoom(rect.width, rect.height, padX, padY, docWidth, docHeight)
    },
    [viewportRef],
  )

  useEffect(() => {
    return () => {
      if (zoomPanSyncTimerRef.current !== null) window.clearTimeout(zoomPanSyncTimerRef.current)
      if (zoomSettleTimerRef.current !== null) window.clearTimeout(zoomSettleTimerRef.current)
    }
  }, [])

  const wasEditorActiveRef = useRef(false)
  useLayoutEffect(() => {
    if (!editorActive) {
      wasEditorActiveRef.current = false
      return
    }
    if (wasEditorActiveRef.current) return
    wasEditorActiveRef.current = true
    const fitted = computeFitZoom(width, height)
    if (fitted < zoomRef.current) {
      applyImmediateZoomPan(fitted, { x: 0, y: 0 })
    }
  }, [editorActive, width, height, computeFitZoom, applyImmediateZoomPan, zoomRef])

  const zoomAt = useCallback(
    (localX: number, localY: number, factor: number) => {
      if (!Number.isFinite(factor) || factor <= 0) return
      const currentZoom = zoomRef.current
      const currentPan = panStateRef.current
      const nextZoom = clampZoom(currentZoom * factor)
      if (nextZoom === currentZoom) return
      const viewport = viewportRef.current
      const surface = surfaceRef.current
      let surfaceCenterLocal: Point = { x: localX, y: localY }
      if (viewport !== null && surface !== null) {
        const vRect = viewport.getBoundingClientRect()
        const sRect = surface.getBoundingClientRect()
        surfaceCenterLocal = {
          x: sRect.left + sRect.width / 2 - vRect.left,
          y: sRect.top + sRect.height / 2 - vRect.top,
        }
      }
      const nextPan = computeAnchoredZoomPan(
        { x: localX, y: localY },
        surfaceCenterLocal,
        currentZoom,
        currentPan,
        nextZoom,
      )
      zoomRef.current = nextZoom
      panStateRef.current = nextPan
      applySurfaceTransform(nextPan, nextZoom, canvasRotationRef.current)
      scheduleZoomPanSync()
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current)
      }
      zoomSettleTimerRef.current = window.setTimeout(() => {
        zoomSettleTimerRef.current = null
        renderedZoomRef.current = zoomRef.current
        setRenderedZoom(zoomRef.current)
        setZoom(zoomRef.current)
        setPan(panStateRef.current)
      }, 80)
    },
    [
      applySurfaceTransform,
      canvasRotationRef,
      panStateRef,
      renderedZoomRef,
      scheduleZoomPanSync,
      setPan,
      setRenderedZoom,
      setZoom,
      surfaceRef,
      viewportRef,
      zoomRef,
    ],
  )

  const panBy = useCallback(
    (dx: number, dy: number) => {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
      const nextPan = {
        x: panStateRef.current.x + dx,
        y: panStateRef.current.y + dy,
      }
      panStateRef.current = nextPan
      applySurfaceTransform(nextPan, zoomRef.current, canvasRotationRef.current)
      scheduleZoomPanSync()
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current)
      }
      zoomSettleTimerRef.current = window.setTimeout(() => {
        zoomSettleTimerRef.current = null
        setZoom(zoomRef.current)
        setPan(panStateRef.current)
      }, 80)
    },
    [applySurfaceTransform, canvasRotationRef, panStateRef, scheduleZoomPanSync, setPan, setZoom, zoomRef],
  )

  useEffect(() => {
    if (!editorActive) return
    const viewport = viewportRef.current
    if (viewport === null) return
    const tracker = createWheelGestureTracker()
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey && Math.abs(event.deltaY) >= 0.01) {
        const wheelAction = wheelPrefsRef.current.getWheelAction?.() ?? 'zoom'
        if (wheelAction === 'brush-size') {
          event.preventDefault()
          wheelPrefsRef.current.onWheelBrushSize?.(event.deltaY < 0 ? 1 : -1)
          return
        }
        if (wheelAction === 'frame-scrub') {
          event.preventDefault()
          wheelPrefsRef.current.onWheelFrameScrub?.(event.deltaY > 0 ? 1 : -1)
          return
        }
        if (wheelAction === 'layer-cycle') {
          event.preventDefault()
          wheelPrefsRef.current.onWheelLayerCycle?.(event.deltaY > 0 ? 1 : -1)
          return
        }
      }
      const action = classifyWheelGesture(event, tracker, performance.now())
      if (action === null) return
      event.preventDefault()
      if (action.kind === 'pan') {
        panBy(action.dx, action.dy)
        return
      }
      const bounds = viewport.getBoundingClientRect()
      zoomAt(event.clientX - bounds.left, event.clientY - bounds.top, action.factor)
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [viewportRef, zoomAt, panBy, editorActive])

  const focusPixel = useCallback(
    (pixelX: number, pixelY: number): void => {
      const next = computeFocusPixelPan(pixelX, pixelY, width, height, zoomRef.current)
      panStateRef.current = next
      setPan(next)
      applySurfaceTransform(next, zoomRef.current, canvasRotationRef.current)
      notify(translateActive('msg.previewMoved', { x: pixelX, y: pixelY }))
    },
    [applySurfaceTransform, canvasRotationRef, height, notify, panStateRef, setPan, width, zoomRef],
  )

  const fitView = useCallback(
    (options?: { readonly silent?: boolean }): void => {
      applyImmediateZoomPan(computeFitZoom(width, height), { x: 0, y: 0 }, 0)
      if (!options?.silent) {
        notify(translateActive('msg.viewReset'))
      }
    },
    [applyImmediateZoomPan, computeFitZoom, height, notify, width],
  )

  const resetCanvasRotation = useCallback((): void => {
    canvasRotationRef.current = 0
    setCanvasRotation(0)
    applySurfaceTransform(panStateRef.current, zoomRef.current, 0)
  }, [applySurfaceTransform, canvasRotationRef, panStateRef, setCanvasRotation, zoomRef])

  return {
    viewportSize,
    applySurfaceTransform,
    scheduleZoomPanSync,
    applyImmediateZoomPan,
    computeFitZoom,
    zoomAt,
    panBy,
    focusPixel,
    fitView,
    resetCanvasRotation,
  }
}
