import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  buildLabSubjectMesh,
  getLabSpriteCells,
  type LabProjectionMode,
  type LabSubjectId,
} from './voxelDioramas'

function canCreateWebGL(): { supported: boolean; isSoftware: boolean } {
  if (typeof document === 'undefined') return { supported: false, isSoftware: true }
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') ?? c.getContext('webgl')
    if (!gl) return { supported: false, isSoftware: true }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '') : ''
    return {
      supported: true,
      isSoftware: /SwiftShader|llvmpipe|Software Rasterizer/i.test(name),
    }
  } catch {
    return { supported: false, isSoftware: true }
  }
}

export interface Landing2D3DShowcaseProps {
  readonly subject: LabSubjectId
  readonly mode: LabProjectionMode
  readonly dragHint: string
  readonly resetLabel: string
}

export function Landing2D3DShowcase({
  subject,
  mode,
  dragHint,
  resetLabel,
}: Landing2D3DShowcaseProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [nearViewport, setNearViewport] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [orbitVersion, setOrbitVersion] = useState(0)

  const yawRef = useRef(0.52)
  const pitchRef = useRef(0.28)
  const subjectRef = useRef(subject)
  subjectRef.current = subject
  const modeRef = useRef(mode)
  modeRef.current = mode

  const rebuildModelRef = useRef<(() => void) | null>(null)
  const requestRenderRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true)
          observer.disconnect()
        }
      },
      { rootMargin: '260px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    rebuildModelRef.current?.()
    if (mode === 'twoD') {
      yawRef.current = 0
      pitchRef.current = 0
    } else if (Math.abs(yawRef.current) < 0.08) {
      yawRef.current = 0.52
      pitchRef.current = 0.28
    }
    requestRenderRef.current?.()
  }, [subject, mode])

  useEffect(() => {
    if (!nearViewport) return
    const container = stageRef.current
    if (!container) return

    const probe = canCreateWebGL()
    if (!probe.supported) {
      setWebglUnavailable(true)
      return
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const compact = window.innerWidth < 768

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !compact && !probe.isSoftware,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglUnavailable(true)
      return
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    renderer.setPixelRatio(
      probe.isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2),
    )

    const canvas = renderer.domElement
    canvas.className = 'landing-lab-webgl'
    canvas.setAttribute('aria-hidden', 'true')
    container.appendChild(canvas)

    const scene = new THREE.Scene()
    let pmrem: THREE.PMREMGenerator | null = null
    let envTarget: THREE.WebGLRenderTarget | null = null
    if (!probe.isSoftware) {
      pmrem = new THREE.PMREMGenerator(renderer)
      envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04)
      scene.environment = envTarget.texture
      scene.environmentIntensity = 0.72
    } else {
      scene.add(
        new THREE.HemisphereLight('#fff4e2', '#1d2232', 1.2),
        new THREE.AmbientLight('#ffffff', 0.44),
      )
    }

    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 60)
    camera.position.set(0, 0.25, 7.8)
    camera.lookAt(0, 0, 0)
    renderer.setSize(w, h, false)

    const key = new THREE.DirectionalLight('#fff4e0', 2.0)
    key.position.set(4, 7, 6)
    scene.add(key)

    const fill = new THREE.DirectionalLight('#9ec2ff', 0.95)
    fill.position.set(-5, 2, 4)
    scene.add(fill)

    const rim = new THREE.DirectionalLight('#ff4f00', 1.1)
    rim.position.set(0, -4, -6)
    scene.add(rim)

    const grid = new THREE.GridHelper(6.8, 12, '#4f566b', '#333847')
    grid.position.y = -2.25
    scene.add(grid)

    const pivot = new THREE.Group()
    scene.add(pivot)

    let currentBuild: { group: THREE.Group; dispose: () => void } | null = null
    const rebuildModel = () => {
      if (currentBuild) {
        pivot.remove(currentBuild.group)
        currentBuild.dispose()
      }
      currentBuild = buildLabSubjectMesh(subjectRef.current, modeRef.current)
      pivot.add(currentBuild.group)
    }
    rebuildModel()
    rebuildModelRef.current = rebuildModel

    let dragging = false
    let dragX = 0
    let dragY = 0
    let inView = true
    let contextLost = false
    let disposed = false
    let rafId: number | null = null
    let timeoutId: number | null = null

    const scheduleNext = () => {
      if (disposed || contextLost || reducedMotion || !inView) {
        rafId = null
        return
      }
      if (probe.isSoftware && !dragging) {
        if (timeoutId !== null) window.clearTimeout(timeoutId)
        timeoutId = window.setTimeout(() => {
          timeoutId = null
          if (!disposed && !contextLost && !reducedMotion && inView) {
            rafId = window.requestAnimationFrame(draw)
          }
        }, 120)
      } else {
        rafId = window.requestAnimationFrame(draw)
      }
    }

    const draw = () => {
      if (disposed || contextLost) return
      rafId = null

      if (!dragging && !reducedMotion && modeRef.current !== 'twoD') {
        yawRef.current += 0.0055
      }
      const alpha = reducedMotion ? 1 : probe.isSoftware ? 0.25 : 0.16
      pivot.rotation.y += (yawRef.current - pivot.rotation.y) * alpha
      pivot.rotation.x += (pitchRef.current - pivot.rotation.x) * alpha
      renderer.render(scene, camera)

      scheduleNext()
    }

    const requestRender = () => {
      if (disposed || contextLost) return
      if (reducedMotion) {
        draw()
        return
      }
      if (rafId === null && timeoutId === null && inView) {
        rafId = window.requestAnimationFrame(draw)
      }
    }
    requestRenderRef.current = requestRender

    const onPointerDown = (event: PointerEvent) => {
      dragging = true
      dragX = event.clientX
      dragY = event.clientY
      canvas.setPointerCapture(event.pointerId)
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return
      const dx = event.clientX - dragX
      const dy = event.clientY - dragY
      dragX = event.clientX
      dragY = event.clientY
      yawRef.current += dx * 0.012
      pitchRef.current = Math.max(-0.85, Math.min(0.95, pitchRef.current + dy * 0.01))
      requestRender()
    }
    const onPointerUp = (event: PointerEvent) => {
      dragging = false
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId)
      }
    }

    const ro = new ResizeObserver(() => {
      if (disposed) return
      const nw = Math.max(1, container.clientWidth)
      const nh = Math.max(1, container.clientHeight)
      camera.aspect = nw / nh
      camera.updateProjectionMatrix()
      renderer.setSize(nw, nh, false)
      requestRender()
    })
    ro.observe(container)

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting)
        if (inView) {
          requestRender()
        } else {
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId)
            rafId = null
          }
          if (timeoutId !== null) {
            window.clearTimeout(timeoutId)
            timeoutId = null
          }
        }
      },
      { threshold: 0.05 },
    )
    io.observe(container)

    const onLost = (e: Event) => {
      e.preventDefault()
      contextLost = true
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId)
        timeoutId = null
      }
    }
    const onRestored = () => {
      contextLost = false
      requestRender()
    }

    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)

    requestRender()

    return () => {
      disposed = true
      rebuildModelRef.current = null
      requestRenderRef.current = null
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      if (currentBuild) currentBuild.dispose()
      grid.dispose()
      envTarget?.dispose()
      pmrem?.dispose()
      renderer.dispose()
      if (canvas.parentElement === container) container.removeChild(canvas)
    }
  }, [nearViewport])

  const fallbackCells = getLabSpriteCells(subject)
  const resetView = () => {
    yawRef.current = mode === 'twoD' ? 0 : 0.52
    pitchRef.current = mode === 'twoD' ? 0 : 0.28
    setOrbitVersion((v) => v + 1)
    requestRenderRef.current?.()
  }

  return (
    <div className="landing-lab-frame">
      <div
        ref={stageRef}
        className="landing-lab-stage"
        data-testid="landing-2d3d-stage"
        data-orbit-tick={orbitVersion}
      >
        {!nearViewport || webglUnavailable ? (
          <div className="landing-lab-svg-fallback" data-testid="landing-2d3d-fallback">
            <svg
              viewBox="-8 -8 16 16"
              className={`landing-lab-svg mode-${mode}`}
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              {fallbackCells.map((cell, index) => {
                const layerShift =
                  mode === 'layers'
                    ? cell.layer === 'back'
                      ? -0.7
                      : cell.layer === 'front'
                        ? 0.7
                        : 0
                    : mode === 'extrude'
                      ? 0.25
                      : 0
                return (
                  <rect
                    key={`${cell.x}-${cell.y}-${index}`}
                    x={cell.x - 0.5 + layerShift}
                    y={-cell.y - 0.5 - Math.abs(layerShift) * 0.4}
                    width={1}
                    height={1}
                    fill={cell.color}
                  />
                )
              })}
            </svg>
          </div>
        ) : null}
      </div>
      <div className="landing-lab-toolbar">
        <span className="landing-lab-hint">{dragHint}</span>
        <button
          type="button"
          className="landing-lab-reset"
          data-testid="landing-2d3d-reset"
          onClick={resetView}
        >
          {resetLabel}
        </button>
      </div>
    </div>
  )
}
