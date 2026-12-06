import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { HeroStageId } from './landingCopy'
import {
  buildHeroTransitionSpecimen,
  getHeroSpriteCells,
  getHeroStageMorph,
  updateHeroTransition,
} from './voxelDioramas'

interface WebGLProbe {
  readonly supported: boolean
  readonly isSoftware: boolean
}

function probeWebGL(): WebGLProbe {
  if (typeof document === 'undefined') {
    return { supported: false, isSoftware: true }
  }
  try {
    const canvas = document.createElement('canvas')
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (canvas.getContext('webgl') as WebGLRenderingContext | null)
    if (!gl) {
      return { supported: false, isSoftware: true }
    }
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) ?? '')
      : ''
    const isSoftware = /SwiftShader|llvmpipe|Software Rasterizer/i.test(rendererName)
    return { supported: true, isSoftware }
  } catch {
    return { supported: false, isSoftware: true }
  }
}

const STAGE_VIEW: Record<
  HeroStageId,
  { readonly yaw: number; readonly pitch: number; readonly camPos: readonly [number, number, number] }
> = {
  sprite: { yaw: 0.0, pitch: 0.0, camPos: [0, 0, 10.4] },
  relief: { yaw: -0.34, pitch: 0.14, camPos: [0.35, 0.25, 10.1] },
  volumetric: { yaw: -0.56, pitch: 0.2, camPos: [0.45, 0.35, 9.8] },
}

export interface LandingUniverseCanvasProps {
  readonly activeStage: HeroStageId
  readonly fallbackLabel: string
}

export function LandingUniverseCanvas({
  activeStage,
  fallbackLabel,
}: LandingUniverseCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [webglUnavailable, setWebglUnavailable] = useState(false)

  const stageRef = useRef<HeroStageId>(activeStage)
  stageRef.current = activeStage

  const requestRenderRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    requestRenderRef.current?.()
  }, [activeStage])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const probe = probeWebGL()
    if (!probe.supported) {
      setWebglUnavailable(true)
      return
    }

    const compact = window.innerWidth < 860 || window.matchMedia('(pointer: coarse)').matches
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
    renderer.toneMappingExposure = 1.02
    renderer.shadowMap.enabled = !compact && !probe.isSoftware
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.setPixelRatio(
      probe.isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2),
    )

    const canvas = renderer.domElement
    canvas.className = 'landing-hero-webgl'
    canvas.setAttribute('aria-hidden', 'true')
    container.appendChild(canvas)

    const scene = new THREE.Scene()
    let pmrem: THREE.PMREMGenerator | null = null
    let envTarget: THREE.WebGLRenderTarget | null = null
    if (!probe.isSoftware) {
      pmrem = new THREE.PMREMGenerator(renderer)
      envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04)
      scene.environment = envTarget.texture
      scene.environmentIntensity = 0.62
    } else {
      const hemi = new THREE.HemisphereLight('#fffdf7', '#cfd4df', 1.35)
      const ambient = new THREE.AmbientLight('#ffffff', 0.45)
      scene.add(hemi, ambient)
    }

    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60)
    const initView = STAGE_VIEW[stageRef.current]
    camera.position.set(...initView.camPos)
    camera.lookAt(0, 0, 0)
    renderer.setSize(width, height, false)

    // Balanced daylight studio lighting for warm Paper (#fffdf7) backdrop
    const keyLight = new THREE.DirectionalLight('#fff8eb', 2.0)
    keyLight.position.set(5, 8, 7)
    keyLight.castShadow = !compact && !probe.isSoftware
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 1
    keyLight.shadow.camera.far = 25
    keyLight.shadow.camera.left = -5
    keyLight.shadow.camera.right = 5
    keyLight.shadow.camera.top = 5
    keyLight.shadow.camera.bottom = -5
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight('#dce8ff', 0.9)
    fillLight.position.set(-6, 3, 5)
    scene.add(fillLight)

    const rimLight = new THREE.DirectionalLight('#ff7e47', 0.85)
    rimLight.position.set(-2, 4, -6)
    scene.add(rimLight)

    const unitSize = compact ? 0.23 : 0.26
    const build = buildHeroTransitionSpecimen({ compact })
    scene.add(build.root)

    let morphCurrent = getHeroStageMorph(stageRef.current)
    let lastMorph = morphCurrent
    let currentYaw = initView.yaw
    let currentPitch = initView.pitch
    let pointerX = 0
    let pointerY = 0
    let dragYawOffset = 0
    let dragging = false
    let lastDragX = 0
    let isInViewport = true
    let contextLost = false
    let disposed = false
    let rafId: number | null = null
    let timeoutId: number | null = null
    const desiredCamPos = new THREE.Vector3()
    const startTime = performance.now()

    const scheduleNext = () => {
      if (disposed || contextLost || reducedMotion || !isInViewport) {
        rafId = null
        return
      }
      if (probe.isSoftware && !dragging) {
        if (timeoutId !== null) window.clearTimeout(timeoutId)
        timeoutId = window.setTimeout(() => {
          timeoutId = null
          if (!disposed && !contextLost && !reducedMotion && isInViewport) {
            rafId = window.requestAnimationFrame(renderFrame)
          }
        }, 120)
      } else {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const renderFrame = (now: number) => {
      if (disposed || contextLost) return
      rafId = null

      const elapsed = reducedMotion ? 0 : (now - startTime) * 0.001
      const stageTarget = STAGE_VIEW[stageRef.current]
      const targetMorph = getHeroStageMorph(stageRef.current)
      const alpha = reducedMotion ? 1 : probe.isSoftware ? 0.28 : 0.1

      if (Math.abs(targetMorph - morphCurrent) < 0.002) {
        morphCurrent = targetMorph
      } else {
        morphCurrent += (targetMorph - morphCurrent) * alpha
      }
      if (Math.abs(morphCurrent - lastMorph) > 0.0005) {
        updateHeroTransition(build, morphCurrent, unitSize)
        lastMorph = morphCurrent
      }

      const idleBreath = reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.06
      const desiredYaw = stageTarget.yaw + dragYawOffset + pointerX * 0.24 + idleBreath
      const desiredPitch = stageTarget.pitch + pointerY * 0.14

      currentYaw += (desiredYaw - currentYaw) * alpha
      currentPitch += (desiredPitch - currentPitch) * alpha

      build.specimenGroup.rotation.y = currentYaw
      build.specimenGroup.rotation.x = currentPitch

      desiredCamPos.set(...stageTarget.camPos)
      camera.position.lerp(desiredCamPos, alpha)
      camera.lookAt(0, 0, 0)

      renderer.render(scene, camera)
      scheduleNext()
    }

    const requestRender = () => {
      if (disposed || contextLost) return
      if (reducedMotion) {
        renderFrame(performance.now())
        return
      }
      if (rafId === null && timeoutId === null && isInViewport) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }
    requestRenderRef.current = requestRender

    const onPointerDown = (event: PointerEvent) => {
      dragging = true
      lastDragX = event.clientX
      canvas.setPointerCapture(event.pointerId)
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      if (dragging) {
        const dx = event.clientX - lastDragX
        lastDragX = event.clientX
        dragYawOffset = Math.max(-1.1, Math.min(1.1, dragYawOffset + dx * 0.008))
      } else {
        pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2
        pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2
      }
      requestRender()
    }

    const onPointerUp = (event: PointerEvent) => {
      dragging = false
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId)
      }
    }

    const onPointerLeave = () => {
      pointerX = 0
      pointerY = 0
      requestRender()
    }

    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return
      const w = Math.max(1, container.clientWidth)
      const h = Math.max(1, container.clientHeight)
      camera.aspect = w / h
      camera.fov = w < 460 ? 38 : 34
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      requestRender()
    })
    resizeObserver.observe(container)

    const io = new IntersectionObserver(
      (entries) => {
        isInViewport = entries.some((entry) => entry.isIntersecting)
        if (isInViewport) {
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

    const handleContextLost = (event: Event) => {
      event.preventDefault()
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

    const handleContextRestored = () => {
      contextLost = false
      requestRender()
    }

    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove, { passive: true })
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)
    container.addEventListener('pointerleave', onPointerLeave, { passive: true })

    requestRender()

    return () => {
      disposed = true
      requestRenderRef.current = null
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
      resizeObserver.disconnect()
      io.disconnect()
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      container.removeEventListener('pointerleave', onPointerLeave)

      build.dispose()
      envTarget?.dispose()
      pmrem?.dispose()
      renderer.dispose()
      if (canvas.parentElement === container) {
        container.removeChild(canvas)
      }
    }
  }, [])

  const fallbackCells = getHeroSpriteCells()

  return (
    <div
      ref={containerRef}
      className="landing-hero-stage"
      data-testid="landing-hero-3d-stage"
    >
      {webglUnavailable ? (
        <div className="landing-hero-fallback" data-testid="landing-hero-fallback">
          <svg
            viewBox="-10 -11 20 22"
            className={`landing-hero-fallback-svg stage-${activeStage}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={fallbackLabel}
          >
            {fallbackCells.map((cell, idx) => {
              const offset =
                activeStage === 'volumetric' ? 0.24 : activeStage === 'relief' ? 0.12 : 0
              return (
                <rect
                  key={`${cell.x}-${cell.y}-${idx}`}
                  x={cell.x - 0.5 + offset}
                  y={-cell.y - 0.5 - offset}
                  width={1}
                  height={1}
                  fill={cell.color}
                />
              )
            })}
          </svg>
          <span className="landing-fallback-caption">{fallbackLabel}</span>
        </div>
      ) : null}
    </div>
  )
}
