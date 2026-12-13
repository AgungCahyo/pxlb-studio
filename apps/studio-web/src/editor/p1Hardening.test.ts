import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDocument, DEFAULT_GRID_CONFIG, setGuides, updateGuide } from '@pxlb/document'
import { handleModalFocusTrapKeyDown } from './components/StudioModal'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import { drawEditorCanvas } from './render'

describe('Fase 2 P1 hardening', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('traps Tab and Shift+Tab across visible modal focusable elements', () => {
    const focusCalls: string[] = []
    const makeBtn = (id: string, disabled = false, hidden = false) => {
      const btn = {
        id,
        parentElement: null as unknown,
        hasAttribute: (attr: string) => attr === 'disabled' && disabled,
        getAttribute: (attr: string) => (attr === 'aria-hidden' && hidden ? 'true' : null),
        closest: () => null,
        focus: () => {
          focusCalls.push(id)
          ;(mockDoc as { activeElement: unknown }).activeElement = btn
        },
      }
      return btn
    }
    const first = makeBtn('first')
    const second = makeBtn('second')
    const container = {
      querySelectorAll: () => [first, second],
      focus: () => focusCalls.push('container'),
    }
    first.parentElement = container
    second.parentElement = container

    class MockHTMLElement {}
    const mockDoc = { activeElement: second }
    vi.stubGlobal('HTMLElement', MockHTMLElement)
    vi.stubGlobal('document', mockDoc)
    Object.setPrototypeOf(first, MockHTMLElement.prototype)
    Object.setPrototypeOf(second, MockHTMLElement.prototype)

    const makeKeyEvent = (shiftKey: boolean) => ({
      key: 'Tab',
      shiftKey,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    })

    // Forward Tab from last element wraps to first
    const forwardEv = makeKeyEvent(false)
    expect(handleModalFocusTrapKeyDown(forwardEv as unknown as KeyboardEvent, container as unknown as HTMLElement)).toBe(true)
    expect(forwardEv.preventDefault).toHaveBeenCalled()
    expect(focusCalls).toEqual(['first'])

    // Backward Shift+Tab from first element wraps to last
    const backwardEv = makeKeyEvent(true)
    expect(handleModalFocusTrapKeyDown(backwardEv as unknown as KeyboardEvent, container as unknown as HTMLElement)).toBe(true)
    expect(backwardEv.preventDefault).toHaveBeenCalled()
    expect(focusCalls).toEqual(['first', 'second'])
  })

  it('renders grid and guide overlays inside tiledMode without early return', () => {
    const strokePaths: number[] = []
    const drawImageCalls: Array<{ w: number; h: number }> = []
    const makeCtx = () => ({
      imageSmoothingEnabled: false,
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      createPattern: () => null,
      putImageData: vi.fn(),
      drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) => {
        drawImageCalls.push({ w, h })
      },
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      setLineDash: vi.fn(),
      stroke: () => {
        strokePaths.push(1)
      },
      save: vi.fn(),
      restore: vi.fn(),
    })

    const createdCanvases: Array<{ width: number; height: number; ctx: ReturnType<typeof makeCtx> }> = []
    vi.stubGlobal('window', { devicePixelRatio: 1 })
    vi.stubGlobal('ImageData', class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number,
      ) {}
    })
    vi.stubGlobal('document', {
      createElement: () => {
        const ctx = makeCtx()
        const c = {
          width: 0,
          height: 0,
          style: { width: '', height: '' },
          getContext: () => ctx,
        }
        createdCanvases.push({ width: 0, height: 0, ctx })
        return c
      },
    })

    const targetCtx = makeCtx()
    const targetCanvas = {
      width: 0,
      height: 0,
      style: { width: '', height: '' },
      getContext: () => targetCtx,
    } as unknown as HTMLCanvasElement

    const pixels = new Uint8ClampedArray(16 * 16 * 4)
    drawEditorCanvas(targetCanvas, pixels, 16, 16, 24, {
      tiledMode: true,
      showPixelGrid: true,
      gridThreshold: 8,
      gridConfig: {
        ...DEFAULT_GRID_CONFIG,
        visible: true,
        opacity: 0.5,
        cellWidth: 4,
        cellHeight: 4,
      },
      guides: [{ orientation: 'vertical', position: 8 }],
      perspectiveGuides: {
        enabled: true,
        lineCount: 8,
        color: '#f59e0b',
        points: [{ id: 'vp-1', x: 8, y: 8 }],
      },
    })

    // 9 tiles drawn onto targetCtx + checker canvas + cached overlay canvas drawImage
    expect(drawImageCalls.length).toBeGreaterThanOrEqual(11)
    // Overlay canvas should have stroked pixel grid, unified grid, perspective rays, and guide lines
    const overlayCtx = createdCanvases.find((c) => c.ctx !== targetCtx && c.ctx.strokeRect.mock.calls.length === 0)
    expect(overlayCtx).toBeDefined()
    const totalOverlayStrokes = createdCanvases.reduce(
      (sum, entry) => sum + entry.ctx.moveTo.mock.calls.length,
      0,
    )
    expect(totalOverlayStrokes).toBeGreaterThan(10)
  })

  it('supports atomic guide presets, clamped guide updates, and optional freehandSnap preference', () => {
    let doc = createDocument({ width: 64, height: 48, colorMode: 'rgba8' })
    doc = setGuides(doc, [
      { orientation: 'vertical', position: 32 },
      { orientation: 'horizontal', position: 24 },
    ])
    expect(doc.guides).toHaveLength(2)
    expect(doc.guides[0]?.position).toBe(32)
    expect(doc.guides[1]?.position).toBe(24)

    const updated = updateGuide(doc, doc.guides[0]!.id, 999)
    expect(updated.guides[0]?.position).toBe(64)

    const cleared = setGuides(updated, [])
    expect(cleared.guides).toHaveLength(0)

    expect(DEFAULT_PREFS.freehandSnap).toBe(false)
    expect(normalizeWorkspacePrefs({ ...DEFAULT_PREFS, freehandSnap: true }).freehandSnap).toBe(true)
  })
})
