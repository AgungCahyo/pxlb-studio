import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  addLayer,
  findCel,
  moveLayer,
  removeLayer,
  setCelBuffer,
  setLayerOpacity,
  setLayerVisibility,
  type Id,
  type ProjectDocument,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  writePaletteIndex,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import {
  canRedo,
  canUndo,
  commitHistory,
  createHistory,
  redoHistory,
  undoHistory,
  type EditorHistory,
} from './editor/history'
import {
  clampZoom,
  colorToHex,
  compositeDocument,
  createEditorDocument,
  createStrokeCompositor,
  floodFill,
  isBaseLayer,
  linePoints,
  coversStrokeOpacity,
  pixelInsideDocument,
  rectOutlinePoints,
  resolveColorIndex,
  sampleComposite,
  screenToPixel,
  stampBrush,
  type EditorSnapshot,
  type Point,
  type StrokeCompositor,
  type ToolId,
} from './editor/model'
import { downloadBlob, encodePng, pngFilename } from './editor/export'
import { drawEditorCanvas } from './editor/render'

interface StrokeSession {
  readonly working: WorkingPixelBuffer
  readonly baseWorking: WorkingPixelBuffer | null
  readonly tool: ToolId
  readonly brushSize: number
  readonly celId: Id
  readonly colorDocument: ProjectDocument
  readonly paletteIndex: number
  readonly opacity: number
  readonly label: string
  readonly compositor: StrokeCompositor
  readonly origin: Point
  last: Point
}

interface PanSession {
  readonly pointerId: number
  lastX: number
  lastY: number
}

interface GestureSession {
  readonly distance: number
  readonly center: Point
}

interface SymmetryGroup {
  readonly id: number
  enabled: boolean
  count: number
  mode: 'mirror' | 'rotate'
  angle: number
  color: string
}

interface ReferenceImage {
  readonly id: string
  readonly name: string
  readonly url: string
}

type IconName =
  | 'brush'
  | 'eraser'
  | 'eyedropper'
  | 'hand'
  | 'undo'
  | 'redo'
  | 'export'
  | 'plus'
  | 'trash'
  | 'eye'
  | 'eye-off'
  | 'up'
  | 'down'
  | 'new'
  | 'fill'
  | 'line'
  | 'rect'
  | 'back'
  | 'gear'
  | 'image'
  | 'mirror'
  | 'chevron'

const ICON_PATHS: Record<IconName, string[]> = {
  brush: ['M14 4l6 6-9 9H5v-6z', 'M11 7l6 6'],
  eraser: ['M4 15l8-8 8 8-6 6h-5z', 'M9 8l7 7'],
  eyedropper: ['M18 3l3 3-10 10-4 1 1-4z', 'M6 15l3 3'],
  hand: [
    'M7 13V7a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v5-2a1.5 1.5 0 013 0v6a5 5 0 01-5 5h-2a5 5 0 01-5-5v-5a1.5 1.5 0 013 0z',
  ],
  undo: ['M9 7H4V2', 'M4 7a9 9 0 111 10'],
  redo: ['M15 7h5V2', 'M20 7A9 9 0 1019 17'],
  export: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 20h16'],
  plus: ['M12 5v14', 'M5 12h14'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M7 7l1 13h8l1-13'],
  eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z', 'M12 9a3 3 0 100 6 3 3 0 000-6z'],
  'eye-off': ['M3 3l18 18', 'M10 5.3A11 11 0 0112 5c6 0 10 7 10 7a16 16 0 01-3 3.7', 'M6.3 6.4A16 16 0 002 12s4 7 10 7a10 10 0 004.2-.9'],
  up: ['M6 14l6-6 6 6'],
  down: ['M6 10l6 6 6-6'],
  new: ['M5 4h14v16H5z', 'M8 8h8', 'M8 12h8', 'M8 16h5'],
  fill: ['M5 20l4-1 10-10a2.8 2.8 0 00-4-4L5 15z', 'M14 7l3 3', 'M16 16a3 3 0 005 3c1-2 0-5-2-6l-3 3'],
  line: ['M5 19L19 5'],
  rect: ['M4 5h16v14H4z'],
  back: ['M14 6l-6 6 6 6', 'M8 12h12'],
  gear: [
    'M12 15a3 3 0 100-6 3 3 0 000 6z',
    'M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  ],
  image: ['M4 5h16v14H4z', 'M4 15l4-4 3 3 3-4 6 5', 'M9 9h.01'],
  mirror: ['M12 3v18', 'M7 7l-3 5 3 5', 'M17 7l3 5-3 5'],
  chevron: ['M6 14l6-6 6 6'],
}

function Icon({ name }: { readonly name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {ICON_PATHS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
}

function fitZoom(size: number): number {
  return clampZoom(Math.floor(384 / Math.max(size, 1)))
}

function distance(left: Point, right: Point): number {
  return Math.hypot(left.x - right.x, left.y - right.y)
}

function midpoint(left: Point, right: Point): Point {
  return { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
}

const TOOL_LABELS: Record<ToolId, string> = {
  brush: 'Brush — draw with the active color',
  eraser: 'Eraser — Paper on Base, transparent on upper layers',
  eyedropper: 'Eyedropper — sample the visible composite',
  pan: 'Hand — drag to pan',
  fill: 'Fill — flood fill contiguous area',
  line: 'Line — drag to draw a straight line',
  rect: 'Rect — drag to draw a rectangle outline',
}

export default function App() {
  const [history, setHistory] = useState<EditorHistory>(() =>
    createHistory(createEditorDocument(32, 32, 'Untitled')),
  )
  const [tool, setTool] = useState<ToolId>('brush')
  const [brushSize, setBrushSize] = useState(1)
  const [activeColor, setActiveColor] = useState('#000000')
  const [zoom, setZoom] = useState(() => fitZoom(32))
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 })
  const [pointer, setPointer] = useState<Point | null>(null)
  const [status, setStatus] = useState('Ready')
  const [newDocumentOpen, setNewDocumentOpen] = useState(false)
  const [draft, setDraft] = useState({ title: 'Untitled', width: '32', height: '32' })
  const [brushOpacity, setBrushOpacity] = useState(100)
  const [layersOpen, setLayersOpen] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showOpacity, setShowOpacity] = useState(true)
  const [showHistoryButtons, setShowHistoryButtons] = useState(true)
  const [gestureOpen, setGestureOpen] = useState(true)
  const [paletteOpen, setPaletteOpen] = useState(true)
  const [previewOpen, setPreviewOpen] = useState(true)
  const [symmetryOpen, setSymmetryOpen] = useState(false)
  const [referenceOpen, setReferenceOpen] = useState(false)
  const [contextOpen, setContextOpen] = useState(true)
  const [symmetryGroups, setSymmetryGroups] = useState<SymmetryGroup[]>([
    { id: 1, enabled: true, count: 2, mode: 'mirror', angle: 0, color: '#3b82f6' },
  ])
  const [selectedGroupId, setSelectedGroupId] = useState(1)
  const [references, setReferences] = useState<ReferenceImage[]>([])
  const [activeReferenceId, setActiveReferenceId] = useState<string | null>(null)
  const [referenceEditing, setReferenceEditing] = useState(false)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const strokeRef = useRef<StrokeSession | null>(null)
  const panRef = useRef<PanSession | null>(null)
  const touchesRef = useRef<Map<number, Point>>(new Map())
  const gestureRef = useRef<GestureSession | null>(null)
  const spaceRef = useRef(false)
  const zoomRef = useRef(zoom)
  const panStateRef = useRef(pan)
  const toolRef = useRef(tool)
  const brushSizeRef = useRef(brushSize)
  const brushOpacityRef = useRef(brushOpacity)
  const historyRef = useRef(history)
  const previewRef = useRef<HTMLCanvasElement | null>(null)
  const referenceInputRef = useRef<HTMLInputElement | null>(null)
  const gestureSwipeRef = useRef<Point | null>(null)

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])
  useEffect(() => {
    panStateRef.current = pan
  }, [pan])
  useEffect(() => {
    toolRef.current = tool
  }, [tool])
  useEffect(() => {
    brushSizeRef.current = brushSize
  }, [brushSize])
  useEffect(() => {
    brushOpacityRef.current = brushOpacity
  }, [brushOpacity])
  useEffect(() => {
    historyRef.current = history
  }, [history])

  const snapshot = history.present
  const documentModel = snapshot.document
  const { width, height } = documentModel.canvas
  const composite = useMemo(
    () => compositeDocument(documentModel),
    [documentModel],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    drawEditorCanvas(canvas, composite, width, height, zoom)
  }, [composite, width, height, zoom])

  useEffect(() => {
    const canvas = previewRef.current
    if (canvas === null || !previewOpen) return
    const previewZoom = Math.max(1, Math.min(4, Math.floor(140 / Math.max(width, height))))
    drawEditorCanvas(canvas, composite, width, height, previewZoom)
  }, [composite, width, height, previewOpen])

  const commitDocument = useCallback(
    (next: EditorSnapshot | ProjectDocument, label: string) => {
      setHistory((current) => {
        const nextSnapshot: EditorSnapshot =
          'document' in next
            ? next
            : { document: next, activeLayerId: current.present.activeLayerId }
        return commitHistory(current, nextSnapshot, label)
      })
      setStatus(label)
    },
    [],
  )

  const handleUndo = useCallback(() => {
    setHistory((current) => undoHistory(current))
    setStatus('Undo')
  }, [])

  const handleRedo = useCallback(() => {
    setHistory((current) => redoHistory(current))
    setStatus('Redo')
  }, [])

  const zoomAt = useCallback((localX: number, localY: number, factor: number) => {
    const currentZoom = zoomRef.current
    const currentPan = panStateRef.current
    const nextZoom = clampZoom(currentZoom * factor)
    if (nextZoom === currentZoom) return
    const documentX = (localX - currentPan.x) / currentZoom
    const documentY = (localY - currentPan.y) / currentZoom
    zoomRef.current = nextZoom
    panStateRef.current = {
      x: localX - documentX * nextZoom,
      y: localY - documentY * nextZoom,
    }
    setZoom(nextZoom)
    setPan(panStateRef.current)
  }, [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const bounds = viewport.getBoundingClientRect()
      zoomAt(event.clientX - bounds.left, event.clientY - bounds.top, event.deltaY < 0 ? 1.25 : 0.8)
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
      if (target instanceof HTMLInputElement) {
        // Color and range controls have no text caret; tool shortcuts stay live while they are focused.
        return !['color', 'range', 'checkbox', 'radio', 'button'].includes(target.type)
      }
      return false
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isTyping(event.target)) return
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if (modifier && key === 'y') {
        event.preventDefault()
        handleRedo()
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        spaceRef.current = true
        return
      }
      if (modifier || event.altKey) return
      if (key === 'b') setTool('brush')
      else if (key === 'e') setTool('eraser')
      else if (key === 'i') setTool('eyedropper')
      else if (key === 'h') setTool('pan')
      else if (key === 'g') setTool('fill')
      else if (key === 'l') setTool('line')
      else if (key === 'r') setTool('rect')
      else if (event.key === '[') setBrushSize((s) => Math.max(1, s - 1))
      else if (event.key === ']') setBrushSize((s) => Math.min(32, s + 1))
    }
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.code === 'Space') spaceRef.current = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [handleRedo, handleUndo])

  function localPoint(event: { clientX: number; clientY: number }): Point {
    const bounds = viewportRef.current?.getBoundingClientRect()
    if (bounds === undefined) return { x: 0, y: 0 }
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function canvasPoint(event: { clientX: number; clientY: number }): Point {
    const bounds = canvasRef.current?.getBoundingClientRect()
    if (bounds === undefined) return { x: 0, y: 0 }
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function documentPoint(event: { clientX: number; clientY: number }): Point {
    const local = canvasPoint(event)
    // The canvas rectangle already includes the pan transform.
    return screenToPixel(local.x, local.y, zoom, { x: 0, y: 0 })
  }

  function beginStroke(point: Point): void {
    const current = historyRef.current.present
    const cel = current.activeLayerId
      ? findActiveCel(current)
      : null
    if (cel === null) {
      setStatus('Active layer has no editable cel')
      return
    }
    const layer = current.document.layers[current.activeLayerId]
    if (layer?.locked || layer?.alphaLock) {
      setStatus('Layer is locked or alpha-locked')
      return
    }

    const activeTool = toolRef.current
    const erasing = activeTool === 'eraser'
    const resolution = erasing ? null : resolveColorIndex(current.document, activeColor)
    const paletteIndex = resolution?.index ?? (erasing ? 0 : undefined)
    if (paletteIndex === undefined) {
      setStatus('Palette is full — choose an existing color')
      return
    }
    const colorDocument = resolution?.document ?? current.document
    const size = brushSizeRef.current
    const opacity = brushOpacityRef.current
    const working = createWorkingFromImmutable(cel.buffer)
    const isShape = activeTool === 'line' || activeTool === 'rect'
    const baseWorking = isShape ? createWorkingFromImmutable(cel.buffer) : null

    if (pixelInsideDocument(colorDocument, point)) {
      if (activeTool === 'rect') {
        if (coversStrokeOpacity(point.x, point.y, opacity)) {
          writePaletteIndex(
            working,
            point.y * colorDocument.canvas.width + point.x,
            paletteIndex,
            colorDocument.palette,
          )
        }
      } else {
        stampBrush(
          working,
          point.x,
          point.y,
          size,
          paletteIndex,
          colorDocument.canvas.width,
          colorDocument.canvas.height,
          colorDocument.palette,
          opacity,
        )
      }
    }

    const compositor = createStrokeCompositor(
      colorDocument,
      current.activeLayerId,
      working,
      colorDocument.palette,
    )

    const label =
      erasing
        ? 'Erase'
        : activeTool === 'line'
          ? 'Line'
          : activeTool === 'rect'
            ? 'Rectangle'
            : 'Brush stroke'

    strokeRef.current = {
      working,
      baseWorking,
      tool: activeTool,
      brushSize: size,
      opacity,
      celId: cel.id,
      colorDocument,
      paletteIndex,
      label,
      compositor,
      origin: point,
      last: point,
    }

    const canvas = canvasRef.current
    if (canvas !== null) {
      const preview = compositor.renderPreview()
      drawEditorCanvas(canvas, preview, width, height, zoom)
    }
  }

  function findActiveCel(current: EditorSnapshot) {
    return findCel(current.document, current.activeLayerId, current.document.activeFrameId)
  }

  function continueStroke(point: Point): void {
    const session = strokeRef.current
    if (session === null) return
    const { width: docWidth, height: docHeight } = session.colorDocument.canvas
    let painted = false

    if (session.tool === 'line' && session.baseWorking !== null) {
      session.working.copyFrom(session.baseWorking)
      for (const sample of linePoints(session.origin, point)) {
        if (
          stampBrush(
            session.working,
            sample.x,
            sample.y,
            session.brushSize,
            session.paletteIndex,
            docWidth,
            docHeight,
            session.colorDocument.palette,
            session.opacity,
          )
        ) {
          painted = true
        }
      }
      painted = true
    } else if (session.tool === 'rect' && session.baseWorking !== null) {
      session.working.copyFrom(session.baseWorking)
      for (const sample of rectOutlinePoints(session.origin, point)) {
        if (!pixelInsideDocument(session.colorDocument, sample)) continue
        if (!coversStrokeOpacity(sample.x, sample.y, session.opacity)) continue
        writePaletteIndex(
          session.working,
          sample.y * docWidth + sample.x,
          session.paletteIndex,
          session.colorDocument.palette,
        )
      }
      painted = true
    } else {
      for (const sample of linePoints(session.last, point)) {
        if (
          stampBrush(
            session.working,
            sample.x,
            sample.y,
            session.brushSize,
            session.paletteIndex,
            docWidth,
            docHeight,
            session.colorDocument.palette,
            session.opacity,
          )
        ) {
          painted = true
        }
      }
    }
    session.last = point

    if (painted) {
      const canvas = canvasRef.current
      if (canvas !== null) {
        const preview = session.compositor.renderPreview()
        drawEditorCanvas(canvas, preview, width, height, zoom)
      }
    }
  }

  function finishStroke(): void {
    const session = strokeRef.current
    if (session === null) return
    strokeRef.current = null
    const current = historyRef.current.present
    const baseDocument =
      session.colorDocument === current.document ? current.document : session.colorDocument
    const nextDocument = setCelBuffer(
      baseDocument,
      session.celId,
      commitWorkingBuffer(session.working),
    )
    commitDocument({ ...current, document: nextDocument }, session.label)
  }

  function beginGesture(): void {
    if (strokeRef.current !== null) {
      strokeRef.current = null
      const canvas = canvasRef.current
      if (canvas !== null) {
        drawEditorCanvas(canvas, composite, width, height, zoom)
      }
    }
    panRef.current = null
    const points = [...touchesRef.current.values()]
    if (points.length < 2) return
    const [first, second] = points
    if (first === undefined || second === undefined) return
    gestureRef.current = {
      distance: distance(first, second),
      center: midpoint(first, second),
    }
  }

  function moveGesture(): void {
    const gesture = gestureRef.current
    const points = [...touchesRef.current.values()]
    if (gesture === null || points.length < 2) return
    const [first, second] = points
    if (first === undefined || second === undefined) return
    if (gesture.distance <= 0) return

    const currentCenter = midpoint(first, second)
    const nextPan = {
      x: panStateRef.current.x + currentCenter.x - gesture.center.x,
      y: panStateRef.current.y + currentCenter.y - gesture.center.y,
    }
    panStateRef.current = nextPan
    setPan(nextPan)

    const local = localPoint({ clientX: currentCenter.x, clientY: currentCenter.y })
    zoomAt(local.x, local.y, distance(first, second) / gesture.distance)
    gestureRef.current = {
      distance: distance(first, second),
      center: currentCenter,
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.pointerType === 'touch') {
      touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      event.currentTarget.setPointerCapture(event.pointerId)
      if (touchesRef.current.size === 2) {
        beginGesture()
        return
      }
      if (touchesRef.current.size > 2) return
    }

    if (spaceRef.current || toolRef.current === 'pan' || event.button === 1) {
      panRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
      event.currentTarget.setPointerCapture(event.pointerId)
      setStatus('Panning')
      return
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return

    const point = documentPoint(event)
    setPointer(point)
    if (!pixelInsideDocument(documentModel, point)) {
      setStatus('Pointer outside canvas')
      return
    }

    if (toolRef.current === 'eyedropper') {
      const sampled = sampleComposite(documentModel, point.x, point.y)
      if (sampled === null || sampled.a === 0) {
        setStatus('No opaque pixel to sample')
        return
      }
      const color = colorToHex(sampled)
      setActiveColor(color)
      setStatus(`Sampled ${color} from composite`)
      return
    }

    if (toolRef.current === 'fill') {
      const current = historyRef.current.present
      const cel = current.activeLayerId ? findActiveCel(current) : null
      if (cel === null) {
        setStatus('Active layer has no editable cel')
        return
      }
      const layer = current.document.layers[current.activeLayerId]
      if (layer?.locked || layer?.alphaLock) {
        setStatus('Layer is locked or alpha-locked')
        return
      }
      const resolution = resolveColorIndex(current.document, activeColor)
      if (resolution === null) {
        setStatus('Palette is full — choose an existing color')
        return
      }
      const working = createWorkingFromImmutable(cel.buffer)
      const changed = floodFill(
        working,
        point.x,
        point.y,
        resolution.index,
        resolution.document.canvas.width,
        resolution.document.canvas.height,
        resolution.document.palette,
      )
      if (!changed) {
        setStatus('Nothing to fill')
        return
      }
      const nextDocument = setCelBuffer(
        resolution.document,
        cel.id,
        commitWorkingBuffer(working),
      )
      commitDocument({ ...current, document: nextDocument }, 'Flood fill')
      return
    }

    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    beginStroke(point)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.pointerType === 'touch' && touchesRef.current.has(event.pointerId)) {
      touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const point = documentPoint(event)
    setPointer(point)

    if (gestureRef.current !== null && touchesRef.current.size >= 2) {
      moveGesture()
      return
    }

    const panning = panRef.current
    if (panning !== null && panning.pointerId === event.pointerId) {
      const deltaX = event.clientX - panning.lastX
      const deltaY = event.clientY - panning.lastY
      panning.lastX = event.clientX
      panning.lastY = event.clientY
      setPan((current) => ({ x: current.x + deltaX, y: current.y + deltaY }))
      return
    }

    if (strokeRef.current !== null) continueStroke(point)
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>, cancelled: boolean): void {
    if (event.pointerType === 'touch') {
      touchesRef.current.delete(event.pointerId)
      if (touchesRef.current.size < 2) gestureRef.current = null
    }
    const panning = panRef.current
    if (panning !== null && panning.pointerId === event.pointerId) {
      panRef.current = null
      setStatus(cancelled ? 'Pan cancelled' : 'Ready')
    }
    if (strokeRef.current !== null) {
      if (cancelled) {
        strokeRef.current = null
        const canvas = canvasRef.current
        if (canvas !== null) {
          drawEditorCanvas(canvas, composite, width, height, zoom)
        }
        setStatus('Stroke cancelled')
      } else {
        finishStroke()
      }
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handleCreateDocument(): void {
    const nextWidth = Number(draft.width)
    const nextHeight = Number(draft.height)
    if (
      !Number.isInteger(nextWidth) ||
      !Number.isInteger(nextHeight) ||
      nextWidth < 8 ||
      nextHeight < 8 ||
      nextWidth > 512 ||
      nextHeight > 512
    ) {
      setStatus('Canvas size must be two integers from 8 to 512')
      return
    }
    const created = createEditorDocument(
      nextWidth,
      nextHeight,
      draft.title.trim() || 'Untitled',
    )
    setHistory(createHistory(created))
    setZoom(fitZoom(Math.max(nextWidth, nextHeight)))
    setPan({ x: 0, y: 0 })
    setPointer(null)
    setNewDocumentOpen(false)
    setStatus(`New ${nextWidth}x${nextHeight} document`)
  }

  function addEditorLayer(): void {
    const current = historyRef.current.present
    const nextDocument = addLayer(current.document, {
      name: `Layer ${current.document.rootLayerIds.length + 1}`,
      kind: 'raster',
    })
    const newLayerId = nextDocument.rootLayerIds[nextDocument.rootLayerIds.length - 1]
    if (newLayerId === undefined) return
    commitDocument({ document: nextDocument, activeLayerId: newLayerId }, 'Add layer')
  }

  function deleteEditorLayer(): void {
    const current = historyRef.current.present
    if (isBaseLayer(current.document, current.activeLayerId)) {
      setStatus('The base layer cannot be deleted')
      return
    }
    const remaining = current.document.rootLayerIds.filter(
      (id) => id !== current.activeLayerId,
    )
    const nextLayerId = remaining[remaining.length - 1]
    if (nextLayerId === undefined) return
    const nextDocument = removeLayer(current.document, current.activeLayerId)
    commitDocument({ document: nextDocument, activeLayerId: nextLayerId }, 'Delete layer')
  }

  function moveEditorLayer(layerId: Id, direction: 1 | -1): void {
    const current = historyRef.current.present
    if (isBaseLayer(current.document, layerId)) {
      setStatus('The base layer stays at the bottom')
      return
    }
    const order = current.document.rootLayerIds
    const index = order.indexOf(layerId)
    const target = index + direction
    if (index < 1 || target < 1 || target >= order.length) return
    const targetId = order[target]
    if (targetId === undefined) return
    const siblings = order.filter((id) => id !== layerId)
    const targetIndex = siblings.indexOf(targetId)
    const insertAt = direction === 1 ? targetIndex + 1 : targetIndex
    const nextDocument = moveLayer(current.document, layerId, {
      parentId: null,
      index: insertAt,
    })
    commitDocument({ ...current, document: nextDocument }, 'Move layer')
  }

  function toggleLayerVisibility(layerId: Id): void {
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined) return
    const nextDocument = setLayerVisibility(current.document, layerId, !layer.visible)
    commitDocument({ ...current, document: nextDocument }, 'Toggle layer visibility')
  }

  function changeLayerOpacity(layerId: Id, opacity: number): void {
    const clamped = Math.min(100, Math.max(0, Math.round(opacity)))
    const current = historyRef.current.present
    const layer = current.document.layers[layerId]
    if (layer === undefined || layer.opacity === clamped) return
    const nextDocument = setLayerOpacity(current.document, layerId, clamped)
    commitDocument({ ...current, document: nextDocument }, `Layer opacity ${clamped}%`)
  }

  async function handleExport(): Promise<void> {
    try {
      const blob = await encodePng(composite, width, height)
      downloadBlob(blob, pngFilename(documentModel.meta.title))
      setStatus(`Exported ${width}x${height} PNG`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Export failed')
    }
  }

  function focusPixel(pixelX: number, pixelY: number): void {
    const next = {
      x: (width / 2 - (pixelX + 0.5)) * zoomRef.current,
      y: (height / 2 - (pixelY + 0.5)) * zoomRef.current,
    }
    panStateRef.current = next
    setPan(next)
  }

  function fitView(): void {
    setZoom(fitZoom(Math.max(width, height)))
    setPan({ x: 0, y: 0 })
    panStateRef.current = { x: 0, y: 0 }
    setStatus('View reset')
  }

  function updateSymmetryGroup(id: number, patch: Partial<SymmetryGroup>): void {
    setSymmetryGroups((groups) =>
      groups.map((group) => (group.id === id ? { ...group, ...patch } : group)),
    )
  }

  function addSymmetryGroup(): void {
    const nextId = symmetryGroups.reduce((max, group) => Math.max(max, group.id), 0) + 1
    setSymmetryGroups([
      ...symmetryGroups,
      { id: nextId, enabled: true, count: 2, mode: 'mirror', angle: 0, color: '#ef4444' },
    ])
    setSelectedGroupId(nextId)
  }

  function removeSymmetryGroup(id: number): void {
    const next = symmetryGroups.filter((group) => group.id !== id)
    if (next.length === 0) return
    if (selectedGroupId === id) {
      const fallback = next[0]
      if (fallback !== undefined) setSelectedGroupId(fallback.id)
    }
    setSymmetryGroups(next)
  }

  function symmetrySegments(group: SymmetryGroup): Array<{ x1: number; y1: number; x2: number; y2: number }> {
    const centerX = width / 2
    const centerY = height / 2
    const radius = Math.hypot(width, height)
    const step = group.mode === 'mirror' ? 180 / group.count : 360 / group.count
    const segments: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
    for (let index = 0; index < group.count; index += 1) {
      const radians = ((group.angle + index * step) * Math.PI) / 180
      const dx = Math.cos(radians) * radius
      const dy = Math.sin(radians) * radius
      segments.push({
        x1: centerX - dx,
        y1: centerY - dy,
        x2: centerX + dx,
        y2: centerY + dy,
      })
    }
    return segments
  }

  function addReferenceFiles(files: FileList | null): void {
    if (files === null || files.length === 0) return
    const added: ReferenceImage[] = [...files].map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      url: URL.createObjectURL(file),
    }))
    setReferences((current) => [...current, ...added])
    const first = added[0]
    if (first !== undefined) setActiveReferenceId(first.id)
    setReferenceOpen(true)
    setStatus(`Imported ${added.length} reference image${added.length === 1 ? '' : 's'}`)
  }

  function removeReference(id: string): void {
    const target = references.find((image) => image.id === id)
    if (target !== undefined) URL.revokeObjectURL(target.url)
    const next = references.filter((image) => image.id !== id)
    if (activeReferenceId === id) setActiveReferenceId(next[0]?.id ?? null)
    setReferences(next)
  }

  function onGesturePadUp(event: ReactPointerEvent<HTMLElement>): void {
    const origin = gestureSwipeRef.current
    gestureSwipeRef.current = null
    if (origin === null) return
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    if (Math.hypot(dx, dy) < 36) return
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx < 0) handleUndo()
      else handleRedo()
      return
    }
    if (dy < 0) {
      setTool('eyedropper')
      setStatus(TOOL_LABELS.eyedropper)
    } else {
      setTool('brush')
      setStatus(TOOL_LABELS.brush)
    }
  }

  const selectedGroup = symmetryGroups.find((group) => group.id === selectedGroupId) ?? symmetryGroups[0]
  const activeReference = references.find((image) => image.id === activeReferenceId) ?? references[0]
  const activeLayer = documentModel.layers[snapshot.activeLayerId]
  const visibleLayers = [...documentModel.rootLayerIds].reverse()
  const pointerLabel = pointer !== null && pixelInsideDocument(documentModel, pointer)
    ? `${pointer.x}, ${pointer.y}`
    : '—, —'

  return (
    <div className="studio">
      <div className={`workspace ${contextOpen ? '' : 'no-context'}`}>
        <header className="top-hud">
          <div className="settings-cluster" data-testid="settings-cluster">
            <button
              className="icon-button"
              data-testid="back"
              aria-label="Back"
              title="Gallery is not in this editor yet"
              onClick={() => setStatus('Gallery is not in this editor yet')}
            >
              <Icon name="back" />
            </button>
            <button
              className="icon-button"
              data-testid="new-document"
              aria-label="New document"
              title="New document"
              onClick={() => setNewDocumentOpen((open) => !open)}
            >
              <Icon name="new" />
            </button>
            <button
              className="icon-button"
              data-testid="save-project"
              aria-label="Save project"
              title="Project save is not in this editor yet. Export PNG from the side menu."
              onClick={() =>
                setStatus('Project save is not in this editor yet. Use Export PNG.')
              }
            >
              <Icon name="export" />
            </button>
            <button
              className={`icon-button ${settingsOpen ? 'active' : ''}`}
              data-testid="settings"
              aria-label="Settings"
              aria-pressed={settingsOpen}
              title="Settings"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <Icon name="gear" />
            </button>
          </div>
          <div className="document-title" data-testid="document-title">
            {documentModel.meta.title}
          </div>
          <nav className="toolbox" aria-label="Tools" data-testid="toolbox">
            {(
              [
                ['brush', 'brush', 'Brush (B)'],
                ['eraser', 'eraser', 'Eraser (E)'],
                ['fill', 'fill', 'Fill (G)'],
                ['line', 'line', 'Line (L)'],
                ['rect', 'rect', 'Rectangle (R)'],
                ['eyedropper', 'eyedropper', 'Eyedropper (I)'],
                ['pan', 'hand', 'Hand (H / Space)'],
              ] as const
            ).map(([id, icon, label]) => (
              <button
                key={id}
                className={`tool-button ${tool === id ? 'active' : ''}`}
                data-testid={`tool-${id}`}
                aria-label={label}
                aria-pressed={tool === id}
                title={label}
                onClick={() => {
                  setTool(id)
                  setStatus(TOOL_LABELS[id])
                }}
              >
                <Icon name={icon} />
              </button>
            ))}
            <label className="color-control" title="Active color">
              <span className="swatch" style={{ backgroundColor: activeColor }} />
              <input
                data-testid="active-color"
                type="color"
                value={activeColor}
                aria-label="Active color"
                onChange={(event) => setActiveColor(event.target.value)}
              />
            </label>
          </nav>

          {newDocumentOpen ? (
            <div className="new-document" role="dialog" aria-label="New document">
              <label>
                Name
                <input
                  data-testid="new-name"
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </label>
              <label>
                Width
                <input
                  data-testid="new-width"
                  inputMode="numeric"
                  value={draft.width}
                  onChange={(event) => setDraft({ ...draft, width: event.target.value })}
                />
              </label>
              <label>
                Height
                <input
                  data-testid="new-height"
                  inputMode="numeric"
                  value={draft.height}
                  onChange={(event) => setDraft({ ...draft, height: event.target.value })}
                />
              </label>
              <button
                className="button button-accent"
                data-testid="new-create"
                onClick={handleCreateDocument}
              >
                Create
              </button>
            </div>
          ) : null}

          {settingsOpen ? (
            <div className="settings-popover" role="dialog" aria-label="Workspace settings">
              <p className="panel-note">Show or hide workspace modules. Drawing tools stay available.</p>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={showOpacity}
                  onChange={(event) => setShowOpacity(event.target.checked)}
                />
                Stroke opacity slider
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={showHistoryButtons}
                  onChange={(event) => setShowHistoryButtons(event.target.checked)}
                />
                Undo and redo buttons
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={gestureOpen}
                  onChange={(event) => setGestureOpen(event.target.checked)}
                />
                Gesture pad
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={paletteOpen}
                  onChange={(event) => setPaletteOpen(event.target.checked)}
                />
                Palette
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={layersOpen}
                  onChange={(event) => setLayersOpen(event.target.checked)}
                />
                Timeline and layers
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={previewOpen}
                  onChange={(event) => setPreviewOpen(event.target.checked)}
                />
                Preview
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={symmetryOpen}
                  onChange={(event) => setSymmetryOpen(event.target.checked)}
                />
                Symmetry guides
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={referenceOpen}
                  onChange={(event) => setReferenceOpen(event.target.checked)}
                />
                Reference images
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={contextOpen}
                  onChange={(event) => setContextOpen(event.target.checked)}
                />
                Contextual menu
              </label>
            </div>
          ) : null}
        </header>

        <aside className="slider-rail" aria-label="Stroke controls" data-testid="slider-rail">
          <label className="vslider" title="Brush size ([ / ])">
            <span className="size-value" data-testid="brush-size-value">{brushSize}px</span>
            <input
              data-testid="brush-size"
              className="vrange"
              type="range"
              min={1}
              max={32}
              value={brushSize}
              aria-label="Brush size"
              onChange={(event) => setBrushSize(Number(event.target.value))}
            />
          </label>
          <button
            className={`icon-button quick-eyedropper ${tool === 'eyedropper' ? 'active' : ''}`}
            data-testid="quick-eyedropper"
            aria-label="Quick eyedropper"
            title="Quick eyedropper"
            onClick={() => {
              setTool('eyedropper')
              setStatus(TOOL_LABELS.eyedropper)
            }}
          >
            <Icon name="eyedropper" />
          </button>
          {showOpacity ? (
            <label className="vslider" title="Stroke opacity. Indexed color dithers below 100%.">
              <span className="size-value" data-testid="brush-opacity-value">{brushOpacity}%</span>
              <input
                data-testid="brush-opacity"
                className="vrange"
                type="range"
                min={0}
                max={100}
                value={brushOpacity}
                aria-label="Stroke opacity"
                onChange={(event) => setBrushOpacity(Number(event.target.value))}
              />
            </label>
          ) : null}
          {showHistoryButtons ? (
            <div className="history-pair">
              <button
                className="icon-button"
                data-testid="undo"
                aria-label="Undo"
                disabled={!canUndo(history)}
                onClick={handleUndo}
              >
                <Icon name="undo" />
              </button>
              <button
                className="icon-button"
                data-testid="redo"
                aria-label="Redo"
                disabled={!canRedo(history)}
                onClick={handleRedo}
              >
                <Icon name="redo" />
              </button>
            </div>
          ) : null}
        </aside>

        <main
          className="viewport"
          data-testid="viewport"
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => handlePointerUp(event, false)}
          onPointerCancel={(event) => handlePointerUp(event, true)}
        >
          <div
            className="canvas-surface"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
          >
            <canvas
              ref={canvasRef}
              data-testid="editor-canvas"
              className={`editor-canvas tool-${tool}`}
              aria-label="Pixel art canvas"
            />
            {symmetryOpen ? (
              <svg
                className="symmetry-overlay"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                {symmetryGroups.filter((group) => group.enabled).flatMap((group) =>
                  symmetrySegments(group).map((segment, index) => (
                    <line
                      key={`${group.id}-${index}`}
                      x1={segment.x1}
                      y1={segment.y1}
                      x2={segment.x2}
                      y2={segment.y2}
                      stroke={group.color}
                    />
                  )),
                )}
              </svg>
            ) : null}
          </div>
          {previewOpen ? (
            <section
              className="preview-window"
              data-testid="preview-panel"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <header className="dock-head">
                <span>Preview</span>
                <button
                  className="mini-button"
                  aria-label="Collapse preview"
                  onClick={() => setPreviewOpen(false)}
                >
                  <Icon name="chevron" />
                </button>
              </header>
              <canvas
                ref={previewRef}
                className="preview-canvas"
                aria-label="Artwork preview"
                onClick={(event) => {
                  const bounds = event.currentTarget.getBoundingClientRect()
                  const pixelX = Math.min(
                    width - 1,
                    Math.max(0, Math.floor(((event.clientX - bounds.left) / bounds.width) * width)),
                  )
                  const pixelY = Math.min(
                    height - 1,
                    Math.max(0, Math.floor(((event.clientY - bounds.top) / bounds.height) * height)),
                  )
                  focusPixel(pixelX, pixelY)
                  setStatus(`Preview moved the view to ${pixelX}, ${pixelY}`)
                }}
              />
            </section>
          ) : null}
          {referenceOpen ? (
            <section
              className="reference-window"
              data-testid="reference-window"
              onPointerDown={(event) => event.stopPropagation()}
            >
              {activeReference !== undefined ? (
                <>
                  <img src={activeReference.url} alt={activeReference.name} />
                  <div className="reference-film">
                    {references.map((image) => (
                      <button
                        key={image.id}
                        className={`reference-thumb ${image.id === activeReference.id ? 'active' : ''}`}
                        aria-label={`Show reference ${image.name}`}
                        onClick={() => setActiveReferenceId(image.id)}
                      >
                        <img src={image.url} alt="" />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="reference-empty">No reference images yet.</p>
              )}
              <div className="reference-actions">
                <button
                  type="button"
                  disabled={activeReference === undefined}
                  onClick={() => setReferenceEditing((value) => !value)}
                >
                  Edit
                </button>
                <button type="button" onClick={() => referenceInputRef.current?.click()}>
                  Add
                </button>
              </div>
              {referenceEditing && activeReference !== undefined ? (
                <div className="reference-edit">
                  {references.map((image) => (
                    <button
                      key={image.id}
                      type="button"
                      onClick={() => removeReference(image.id)}
                    >
                      Remove {image.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}
        </main>

        {contextOpen ? (
          <aside className="context-rail" aria-label="Contextual actions" data-testid="contextual-menu">
            <button
              className="icon-button"
              data-testid="export"
              aria-label="Export PNG"
              title="Export PNG"
              onClick={() => void handleExport()}
            >
              <Icon name="export" />
            </button>
            <button
              className="icon-button"
              aria-label="Fit view"
              title="Fit view"
              onClick={fitView}
            >
              <Icon name="rect" />
            </button>
            <button
              className={`icon-button ${previewOpen ? 'active' : ''}`}
              aria-label="Toggle preview"
              title="Preview"
              onClick={() => setPreviewOpen((open) => !open)}
            >
              <Icon name="eye" />
            </button>
            <span className="context-tool" data-testid="context-tool">{tool}</span>
          </aside>
        ) : null}

        <section className="bottom-dock" aria-label="Dock">
          <div className={`dock-panel ${gestureOpen ? 'open' : ''}`} data-testid="gesture-pad">
            <header className="dock-head">
              <span>Gesture</span>
              <button
                className="mini-button"
                aria-label="Collapse gesture pad"
                onClick={() => setGestureOpen((open) => !open)}
              >
                <Icon name="chevron" />
              </button>
            </header>
            {gestureOpen ? (
              <div
                className="gesture-surface"
                onPointerDown={(event) => {
                  gestureSwipeRef.current = { x: event.clientX, y: event.clientY }
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerUp={onGesturePadUp}
              >
                Swipe me
              </div>
            ) : null}
          </div>

          <div className="palette-section dock-panel" data-testid="palette-panel">
            <header className="dock-head">
              <span>Palette</span>
              <span className="panel-count" data-testid="palette-count">
                {documentModel.palette.colors.length}/256
              </span>
              <button
                className="mini-button"
                aria-label="Collapse palette"
                onClick={() => setPaletteOpen((open) => !open)}
              >
                <Icon name="chevron" />
              </button>
            </header>
            {paletteOpen ? (
              <div className="palette-grid">
                {documentModel.palette.colors.map((color, index) => (
                  <button
                    key={`${index}-${color}`}
                    type="button"
                    className={`palette-swatch ${activeColor.toLowerCase() === color.toLowerCase() ? 'active' : ''}`}
                    data-testid={`palette-swatch-${index}`}
                    style={{ backgroundColor: color }}
                    aria-label={`Select palette color ${color}`}
                    title={color.toUpperCase()}
                    onClick={() => {
                      setActiveColor(color)
                      setStatus(`Selected palette color ${color.toUpperCase()}`)
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>

          <aside className={`layers-panel dock-panel ${layersOpen ? 'open' : ''}`} data-testid="layers-panel">
            <header className="dock-head">
              <span>Layers</span>
              <span className="panel-count" data-testid="layer-count">
                {documentModel.rootLayerIds.length}
              </span>
              <button
                className="mini-button"
                data-testid="toggle-layers"
                aria-label="Toggle layers panel"
                onClick={() => setLayersOpen((open) => !open)}
              >
                <Icon name="chevron" />
              </button>
            </header>
            {layersOpen ? (
              <>
                <div className="layer-list">
                  {visibleLayers.map((layerId, visualIndex) => {
                    const layer = documentModel.layers[layerId]
                    if (layer === undefined) return null
                    const rootIndex = documentModel.rootLayerIds.indexOf(layerId)
                    const active = layerId === snapshot.activeLayerId
                    return (
                      <div
                        key={layerId}
                        className={`layer-row ${active ? 'active' : ''}`}
                        data-testid={`layer-row-${visualIndex}`}
                        onClick={() => {
                          commitDocument(
                            { ...historyRef.current.present, activeLayerId: layerId },
                            'Select layer',
                          )
                        }}
                      >
                        <button
                          className="layer-visibility"
                          data-testid={`layer-visibility-${visualIndex}`}
                          aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                          onClick={(event) => {
                            event.stopPropagation()
                            toggleLayerVisibility(layerId)
                          }}
                        >
                          <Icon name={layer.visible ? 'eye' : 'eye-off'} />
                        </button>
                        <div className="layer-info">
                          <span className="layer-name">{layer.name}</span>
                          <span className="layer-meta">
                            {isBaseLayer(documentModel, layerId)
                              ? 'BASE · PAPER INDEX 0'
                              : 'UPPER · EMPTY INDEX 0'}
                          </span>
                          <label
                            className="layer-opacity-control"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <span className="layer-opacity-label">Opacity</span>
                            <input
                              data-testid={`layer-opacity-${visualIndex}`}
                              type="range"
                              min={0}
                              max={100}
                              value={layer.opacity}
                              aria-label={`${layer.name} opacity`}
                              onChange={(event) =>
                                changeLayerOpacity(layerId, Number(event.target.value))
                              }
                            />
                            <span
                              className="layer-opacity-value"
                              data-testid={`layer-opacity-value-${visualIndex}`}
                            >
                              {layer.opacity}%
                            </span>
                          </label>
                        </div>
                        <div className="layer-order">
                          <button
                            className="mini-button"
                            data-testid={`layer-up-${visualIndex}`}
                            aria-label={`Move ${layer.name} up`}
                            disabled={rootIndex >= documentModel.rootLayerIds.length - 1}
                            onClick={(event) => {
                              event.stopPropagation()
                              moveEditorLayer(layerId, 1)
                            }}
                          >
                            <Icon name="up" />
                          </button>
                          <button
                            className="mini-button"
                            data-testid={`layer-down-${visualIndex}`}
                            aria-label={`Move ${layer.name} down`}
                            disabled={rootIndex <= 1}
                            onClick={(event) => {
                              event.stopPropagation()
                              moveEditorLayer(layerId, -1)
                            }}
                          >
                            <Icon name="down" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="layer-actions">
                  <button data-testid="add-layer" onClick={addEditorLayer}>
                    <Icon name="plus" />
                    <span>Add layer</span>
                  </button>
                  <button data-testid="delete-layer" onClick={deleteEditorLayer}>
                    <Icon name="trash" />
                    <span>Delete</span>
                  </button>
                </div>
              </>
            ) : null}
          </aside>
        </section>

        <button
          className={`corner-toggle left ${symmetryOpen ? 'active' : ''}`}
          data-testid="toggle-symmetry"
          aria-label="Symmetry"
          aria-pressed={symmetryOpen}
          title="Symmetry guides"
          onClick={() => setSymmetryOpen((open) => !open)}
        >
          <Icon name="mirror" />
        </button>
        <button
          className={`corner-toggle right ${referenceOpen ? 'active' : ''}`}
          data-testid="toggle-reference"
          aria-label="Reference images"
          aria-pressed={referenceOpen}
          title="Reference images"
          onClick={() => setReferenceOpen((open) => !open)}
        >
          <Icon name="image" />
        </button>
        <input
          ref={referenceInputRef}
          className="hidden-input"
          type="file"
          accept="image/*"
          multiple
          aria-label="Import reference images"
          onChange={(event) => {
            addReferenceFiles(event.target.files)
            event.target.value = ''
          }}
        />

        {symmetryOpen && selectedGroup !== undefined ? (
          <section className="symmetry-panel" data-testid="symmetry-panel">
            <header className="dock-head">
              <span>Symmetry</span>
              <button
                className="mini-button"
                aria-label="Hide symmetry"
                onClick={() => setSymmetryOpen(false)}
              >
                <Icon name="chevron" />
              </button>
            </header>
            <p className="panel-note">Guides only. Strokes are not mirrored yet.</p>
            <ul className="symmetry-list">
              {symmetryGroups.map((group) => (
                <li key={group.id}>
                  <button
                    type="button"
                    className={`symmetry-row ${group.id === selectedGroup.id ? 'active' : ''}`}
                    onClick={() => setSelectedGroupId(group.id)}
                  >
                    <input
                      type="checkbox"
                      checked={group.enabled}
                      aria-label={`Enable symmetry group ${group.id}`}
                      onChange={(event) => {
                        event.stopPropagation()
                        updateSymmetryGroup(group.id, { enabled: event.target.checked })
                      }}
                      onClick={(event) => event.stopPropagation()}
                    />
                    <span>{group.mode}</span>
                    <span>{group.count}</span>
                    <span className="symmetry-chip" style={{ background: group.color }} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="symmetry-fields">
              <label>
                Lines
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={selectedGroup.count}
                  aria-label="Symmetry line count"
                  onChange={(event) =>
                    updateSymmetryGroup(selectedGroup.id, {
                      count: Math.min(16, Math.max(1, Number(event.target.value) || 1)),
                    })
                  }
                />
              </label>
              <label>
                Angle
                <input
                  type="number"
                  value={selectedGroup.angle}
                  aria-label="Symmetry angle"
                  onChange={(event) =>
                    updateSymmetryGroup(selectedGroup.id, { angle: Number(event.target.value) || 0 })
                  }
                />
              </label>
              <label>
                Mode
                <select
                  aria-label="Symmetry mode"
                  value={selectedGroup.mode}
                  onChange={(event) =>
                    updateSymmetryGroup(selectedGroup.id, {
                      mode: event.target.value === 'rotate' ? 'rotate' : 'mirror',
                    })
                  }
                >
                  <option value="mirror">Mirror</option>
                  <option value="rotate">Rotate</option>
                </select>
              </label>
              <label>
                Color
                <input
                  type="color"
                  aria-label="Symmetry line color"
                  value={selectedGroup.color}
                  onChange={(event) =>
                    updateSymmetryGroup(selectedGroup.id, { color: event.target.value })
                  }
                />
              </label>
            </div>
            <div className="layer-actions">
              <button
                type="button"
                onClick={() => updateSymmetryGroup(selectedGroup.id, { angle: 0 })}
              >
                Reset
              </button>
              <button type="button" onClick={() => removeSymmetryGroup(selectedGroup.id)}>
                Remove
              </button>
              <button type="button" onClick={addSymmetryGroup}>
                Add
              </button>
            </div>
          </section>
        ) : null}
      </div>

      <footer className="statusbar">
        <span data-testid="status-size">CANVAS {width} × {height}</span>
        <span data-testid="status-pointer">POINTER {pointerLabel}</span>
        <span data-testid="zoom-value">{zoom * 100}%</span>
        <span data-testid="status-zoom">ZOOM {zoom * 100}%</span>
        <span data-testid="status-tool">TOOL {tool.toUpperCase()}</span>
        <span className="status-message" data-testid="status-message">{status}</span>
        <span className="status-quiet">
          Active: {activeLayer?.name ?? 'none'}
        </span>
      </footer>
    </div>
  )
}
