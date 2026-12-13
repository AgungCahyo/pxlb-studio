import { useEffect, useRef, type RefObject } from 'react'
import type { Point } from '../model'
import { classifyWheelGesture, createWheelGestureTracker } from '../hooks/useViewportZoomPan'

export const CANVAS_ZOOM_MIN = 0.25
export const CANVAS_ZOOM_MAX = 24

/** Crisp steps shared by the tile editors. Wheel zoom may sit between them. */
export const CANVAS_ZOOM_LADDER = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24] as const

export const CANVAS_ZOOM_PRESETS = [0.25, 0.5, 1, 2, 4, 8, 16] as const

export function clampCanvasZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 1
  const clamped = Math.min(CANVAS_ZOOM_MAX, Math.max(CANVAS_ZOOM_MIN, zoom))
  const nearest = Math.round(clamped)
  if (nearest >= 1 && Math.abs(clamped - nearest) < 0.02) return nearest
  return Math.round(clamped * 100) / 100
}

export function nextZoomStep(zoom: number, direction: 1 | -1): number {
  if (direction > 0) {
    const next = CANVAS_ZOOM_LADDER.find((step) => step > zoom + 0.001)
    return next ?? CANVAS_ZOOM_MAX
  }
  const previous = [...CANVAS_ZOOM_LADDER].reverse().find((step) => step < zoom - 0.001)
  return previous ?? CANVAS_ZOOM_MIN
}

export function fitContentZoom(
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  contentHeight: number,
  pad = 40,
): number {
  const availW = Math.max(1, viewportWidth - pad)
  const availH = Math.max(1, viewportHeight - pad)
  const raw = Math.min(availW / Math.max(1, contentWidth), availH / Math.max(1, contentHeight))
  let fitted = CANVAS_ZOOM_MIN
  for (const step of CANVAS_ZOOM_LADDER) {
    if (step <= raw + 0.001) fitted = step
  }
  return fitted
}

export function fitContentView(
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  contentHeight: number,
  pad = 40,
): { readonly zoom: number; readonly panX: number; readonly panY: number } {
  const zoom = fitContentZoom(viewportWidth, viewportHeight, contentWidth, contentHeight, pad)
  return {
    zoom,
    panX: Math.round((viewportWidth - contentWidth * zoom) / 2),
    panY: Math.round((viewportHeight - contentHeight * zoom) / 2),
  }
}

export function zoomContentTowardPointer(args: {
  readonly zoom: number
  readonly pan: Point
  readonly contentWidth: number
  readonly contentHeight: number
  readonly pointerX: number
  readonly pointerY: number
  readonly nextZoom: number
}): { readonly zoom: number; readonly pan: Point } {
  const nextZoom = clampCanvasZoom(args.nextZoom)
  const currentZoom = args.zoom > 0 ? args.zoom : 1
  const contentX = (args.pointerX - args.pan.x) / currentZoom
  const contentY = (args.pointerY - args.pan.y) / currentZoom
  return {
    zoom: nextZoom,
    pan: {
      x: Math.round((args.pointerX - contentX * nextZoom) * 100) / 100,
      y: Math.round((args.pointerY - contentY * nextZoom) * 100) / 100,
    },
  }
}

export function computeTwoFingerPinchPanZoom(args: {
  readonly startDist: number
  readonly startMidX: number
  readonly startMidY: number
  readonly startZoom: number
  readonly startPan: Point
  readonly currentDist: number
  readonly currentMidX: number
  readonly currentMidY: number
}): { readonly zoom: number; readonly pan: Point } {
  const safeStartDist = Math.max(1, args.startDist)
  const safeStartZoom = args.startZoom > 0 ? args.startZoom : 1
  const nextZoom = clampCanvasZoom(safeStartZoom * (Math.max(1, args.currentDist) / safeStartDist))
  const contentMidX = (args.startMidX - args.startPan.x) / safeStartZoom
  const contentMidY = (args.startMidY - args.startPan.y) / safeStartZoom
  return {
    zoom: nextZoom,
    pan: {
      x: Math.round((args.currentMidX - contentMidX * nextZoom) * 100) / 100,
      y: Math.round((args.currentMidY - contentMidY * nextZoom) * 100) / 100,
    },
  }
}

export interface ContentZoomState {
  readonly zoom: number
  readonly pan: Point
  readonly contentWidth: number
  readonly contentHeight: number
}

/**
 * Non-passive wheel zoom/pan and capture-phase two-finger pinch+pan.
 * Using capture phase for touch pointers lets a landing second finger cancel any
 * active single-finger drawing preview before child canvases handle the second pointer.
 */
export function useContentZoomGestures(options: {
  readonly viewportRef: RefObject<HTMLElement | null>
  readonly enabled: boolean
  readonly pinchingRef: { current: boolean }
  readonly getState: () => ContentZoomState
  readonly onChange: (next: { readonly zoom: number; readonly pan: Point }) => void
  readonly onGestureStart?: () => void
}): void {
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    if (!options.enabled) return
    const el = options.viewportRef.current
    if (el === null) return

    const applyAt = (pointerX: number, pointerY: number, nextZoom: number, base?: ContentZoomState) => {
      const state = base ?? optionsRef.current.getState()
      optionsRef.current.onChange(
        zoomContentTowardPointer({
          zoom: state.zoom,
          pan: state.pan,
          contentWidth: state.contentWidth,
          contentHeight: state.contentHeight,
          pointerX,
          pointerY,
          nextZoom,
        }),
      )
    }

    const wheelTracker = createWheelGestureTracker()
    const onWheel = (event: WheelEvent) => {
      const action = classifyWheelGesture(event, wheelTracker, performance.now())
      if (action === null) return
      event.preventDefault()
      const state = optionsRef.current.getState()
      if (action.kind === 'pan') {
        optionsRef.current.onChange({
          zoom: state.zoom,
          pan: {
            x: Math.round((state.pan.x + action.dx) * 100) / 100,
            y: Math.round((state.pan.y + action.dy) * 100) / 100,
          },
        })
        return
      }
      const rect = el.getBoundingClientRect()
      applyAt(event.clientX - rect.left, event.clientY - rect.top, state.zoom * action.factor, state)
    }

    const pointers = new Map<number, { x: number; y: number }>()
    let pinch: {
      dist: number
      midX: number
      midY: number
      zoom: number
      pan: Point
    } | null = null

    const beginPinchBaseline = () => {
      const pts = [...pointers.values()]
      if (pts.length < 2) return
      const [a, b] = pts
      const rect = el.getBoundingClientRect()
      const state = optionsRef.current.getState()
      pinch = {
        dist: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)),
        midX: (a!.x + b!.x) / 2 - rect.left,
        midY: (a!.y + b!.y) / 2 - rect.top,
        zoom: state.zoom,
        pan: state.pan,
      }
      optionsRef.current.pinchingRef.current = true
      optionsRef.current.onGestureStart?.()
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size >= 2) {
        event.preventDefault()
        event.stopPropagation()
        beginPinchBaseline()
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !pointers.has(event.pointerId)) return
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pinch === null || pointers.size < 2) return
      const [a, b] = [...pointers.values()]
      const dist = Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y))
      const rect = el.getBoundingClientRect()
      event.preventDefault()
      event.stopPropagation()
      optionsRef.current.onChange(
        computeTwoFingerPinchPanZoom({
          startDist: pinch.dist,
          startMidX: pinch.midX,
          startMidY: pinch.midY,
          startZoom: pinch.zoom,
          startPan: pinch.pan,
          currentDist: dist,
          currentMidX: (a!.x + b!.x) / 2 - rect.left,
          currentMidY: (a!.y + b!.y) / 2 - rect.top,
        }),
      )
    }

    const endPointer = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return
      const wasGesture = optionsRef.current.pinchingRef.current
      pointers.delete(event.pointerId)
      if (pointers.size < 2) {
        pinch = null
      }
      if (wasGesture && pointers.size > 0) {
        // Keep pinchingRef true while the remaining finger lifts so child canvas does not paint/tap.
        event.stopPropagation()
      }
      if (pointers.size === 0) {
        optionsRef.current.pinchingRef.current = false
      }
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onPointerDown, { capture: true })
    el.addEventListener('pointermove', onPointerMove, { capture: true })
    el.addEventListener('pointerup', endPointer, { capture: true })
    el.addEventListener('pointercancel', endPointer, { capture: true })
    return () => {
      optionsRef.current.pinchingRef.current = false
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onPointerDown, { capture: true })
      el.removeEventListener('pointermove', onPointerMove, { capture: true })
      el.removeEventListener('pointerup', endPointer, { capture: true })
      el.removeEventListener('pointercancel', endPointer, { capture: true })
    }
  }, [options.enabled, options.viewportRef])
}
