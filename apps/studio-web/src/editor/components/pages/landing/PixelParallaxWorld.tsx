import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  WORLD_MOOD_PALETTES,
  paintAnimatedArtistSpriteSheet,
  paintCelestialTexture,
  paintCloudsTexture,
  paintDistantHillsTexture,
  paintForegroundGrassTexture,
  paintForegroundPropTexture,
  paintForegroundTreeTexture,
  paintMidgroundSegmentTexture,
  paintMotesTexture,
  paintMountainsTexture,
  paintSkyTexture,
  paintSmokePuffTexture,
  type WorldMoodId,
} from './pixelWorldArt'

export type WorldMoodSetting = 'auto' | WorldMoodId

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
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software Rasterizer/i.test(rendererName)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { supported: true, isSoftware }
  } catch {
    return { supported: false, isSoftware: true }
  }
}

interface MoodTextureBundle {
  readonly sky: THREE.CanvasTexture
  readonly celestial: THREE.CanvasTexture
  readonly clouds: THREE.CanvasTexture
  readonly mountains: THREE.CanvasTexture
  readonly hills: THREE.CanvasTexture
  readonly segments: readonly [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ]
  readonly artistSheet: THREE.CanvasTexture
  readonly fgGrass: THREE.CanvasTexture
  readonly fgTreeLeft: THREE.CanvasTexture
  readonly fgTreeRight: THREE.CanvasTexture
  readonly fgLantern: THREE.CanvasTexture
  readonly fgBlossom: THREE.CanvasTexture
  readonly fgHarborPiling: THREE.CanvasTexture
  readonly motes: THREE.CanvasTexture
}

function repeatX(tex: THREE.CanvasTexture, count: number): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping
  tex.repeat.set(count, 1)
  return tex
}

function buildMoodTextures(mood: WorldMoodId): MoodTextureBundle {
  return {
    sky: paintSkyTexture(mood),
    celestial: paintCelestialTexture(mood),
    clouds: repeatX(paintCloudsTexture(mood), 4),
    mountains: repeatX(paintMountainsTexture(mood), 4),
    hills: repeatX(paintDistantHillsTexture(mood), 4),
    segments: [
      paintMidgroundSegmentTexture(0, mood),
      paintMidgroundSegmentTexture(1, mood),
      paintMidgroundSegmentTexture(2, mood),
      paintMidgroundSegmentTexture(3, mood),
    ],
    artistSheet: paintAnimatedArtistSpriteSheet(mood),
    fgGrass: repeatX(paintForegroundGrassTexture(mood), 7),
    fgTreeLeft: paintForegroundTreeTexture('left', mood),
    fgTreeRight: paintForegroundTreeTexture('right', mood),
    fgLantern: paintForegroundPropTexture('lantern-pillar', mood),
    fgBlossom: paintForegroundPropTexture('blossom-bough', mood),
    fgHarborPiling: paintForegroundPropTexture('harbor-piling', mood),
    motes: repeatX(paintMotesTexture(mood), 4),
  }
}

function disposeMoodTextures(bundle: MoodTextureBundle): void {
  bundle.sky.dispose()
  bundle.celestial.dispose()
  bundle.clouds.dispose()
  bundle.mountains.dispose()
  bundle.hills.dispose()
  for (const seg of bundle.segments) seg.dispose()
  bundle.artistSheet.dispose()
  bundle.fgGrass.dispose()
  bundle.fgTreeLeft.dispose()
  bundle.fgTreeRight.dispose()
  bundle.fgLantern.dispose()
  bundle.fgBlossom.dispose()
  bundle.fgHarborPiling.dispose()
  bundle.motes.dispose()
}

export interface PixelParallaxWorldProps {
  readonly moodSetting: WorldMoodSetting
  readonly scrollProgress: number
  readonly fallbackLabel: string
  readonly testId?: string
  readonly fallbackTestId?: string
}

const TINT_DAWN = new THREE.Color('#ffdcc4')
const TINT_DAY = new THREE.Color('#ffffff')
const TINT_DUSK = new THREE.Color('#aab5db')
const BG_TINT_DAWN = new THREE.Color('#f2d0cb')
const BG_TINT_DAY = new THREE.Color('#ffffff')
const BG_TINT_DUSK = new THREE.Color('#97a4cf')
const _workTint = new THREE.Color()
const _workBgTint = new THREE.Color()

export function PixelParallaxWorld({
  moodSetting,
  scrollProgress,
  fallbackLabel,
  testId = 'landing-hero-parallax-stage',
  fallbackTestId = 'landing-hero-fallback',
}: PixelParallaxWorldProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [webglUnavailable, setWebglUnavailable] = useState(false)

  const moodRef = useRef<WorldMoodSetting>(moodSetting)
  moodRef.current = moodSetting
  const scrollTargetRef = useRef<number>(scrollProgress)
  scrollTargetRef.current = scrollProgress

  const applyMoodRef = useRef<((next: WorldMoodSetting) => void) | null>(null)
  const requestRenderRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    applyMoodRef.current?.(moodSetting)
    requestRenderRef.current?.()
  }, [moodSetting])

  useEffect(() => {
    requestRenderRef.current?.()
  }, [scrollProgress])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const probe = probeWebGL()
    if (!probe.supported) {
      setWebglUnavailable(true)
      return
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglUnavailable(true)
      return
    }

    const initW = Math.max(1, container.clientWidth)
    const initH = Math.max(1, container.clientHeight)
    const capDpr = (w: number) =>
      probe.isSoftware ? 1 : w <= 768 ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2)

    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setPixelRatio(capDpr(initW))
    renderer.setSize(initW, initH, false)

    const canvas = renderer.domElement
    canvas.className = 'landing-world-webgl'
    canvas.style.imageRendering = 'pixelated'
    canvas.setAttribute('aria-hidden', 'true')
    container.appendChild(canvas)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(WORLD_MOOD_PALETTES.dawn.skyBands[0])

    // Orthographic camera keeps pixel grid crisp across all depth planes
    const worldHeight = 10
    const halfH = worldHeight / 2
    let currentHalfW = halfH * (initW / initH)
    const camera = new THREE.OrthographicCamera(-currentHalfW, currentHalfW, halfH, -halfH, 0.1, 120)
    camera.position.set(0, 0, 30)
    camera.lookAt(0, 0, 0)

    const bundles: Record<WorldMoodId, MoodTextureBundle> = {
      dawn: buildMoodTextures('dawn'),
      daylight: buildMoodTextures('daylight'),
      dusk: buildMoodTextures('dusk'),
    }
    const smokeTex = paintSmokePuffTexture()

    // Base geometry uses daylight world terrain so all 4 segments stitch seamlessly;
    // locked moods switch directly to their authored palette bundle.
    const resolveTextureBundle = (setting: WorldMoodSetting): MoodTextureBundle =>
      setting === 'auto' ? bundles.daylight : bundles[setting]

    // Three continuous visual depth layers
    const bgGroup = new THREE.Group()
    bgGroup.position.z = -16
    const midGroup = new THREE.Group()
    midGroup.position.z = -3
    const fgGroup = new THREE.Group()
    fgGroup.position.z = 5
    scene.add(bgGroup, midGroup, fgGroup)

    // --- 1. BACKGROUND LAYER (Crossfaded Sky + Celestial + Clouds + Mountains + Distant Hills) ---
    const skyGeo = new THREE.PlaneGeometry(46, 12)
    const dawnSkyMat = new THREE.MeshBasicMaterial({
      map: bundles.dawn.sky,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    })
    const daySkyMat = new THREE.MeshBasicMaterial({
      map: bundles.daylight.sky,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const duskSkyMat = new THREE.MeshBasicMaterial({
      map: bundles.dusk.sky,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const dawnSkyMesh = new THREE.Mesh(skyGeo, dawnSkyMat)
    dawnSkyMesh.position.set(0, 0, -8)
    const daySkyMesh = new THREE.Mesh(skyGeo, daySkyMat)
    daySkyMesh.position.set(0, 0, -7.8)
    const duskSkyMesh = new THREE.Mesh(skyGeo, duskSkyMat)
    duskSkyMesh.position.set(0, 0, -7.6)
    bgGroup.add(dawnSkyMesh, daySkyMesh, duskSkyMesh)

    const celestialGeo = new THREE.PlaneGeometry(3.4, 3.4)
    const sunMat = new THREE.MeshBasicMaterial({
      map: bundles.daylight.celestial,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
    })
    const moonMat = new THREE.MeshBasicMaterial({
      map: bundles.dusk.celestial,
      transparent: true,
      alphaTest: 0.04,
      opacity: 0,
      depthWrite: false,
    })
    const sunMesh = new THREE.Mesh(celestialGeo, sunMat)
    const moonMesh = new THREE.Mesh(celestialGeo, moonMat)
    sunMesh.position.set(-4, 2.2, -6)
    moonMesh.position.set(4.5, 2.4, -5.8)
    bgGroup.add(sunMesh, moonMesh)

    const wideBgW = 148
    const cloudsGeo = new THREE.PlaneGeometry(wideBgW, 5.4)
    const cloudsMat = new THREE.MeshBasicMaterial({
      map: resolveTextureBundle(moodRef.current).clouds,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
    })
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat)
    cloudsMesh.position.set(42, 2.2, -4)
    bgGroup.add(cloudsMesh)

    const mountainsGeo = new THREE.PlaneGeometry(wideBgW, 8.6)
    const mountainsMat = new THREE.MeshBasicMaterial({
      map: resolveTextureBundle(moodRef.current).mountains,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const mountainsMesh = new THREE.Mesh(mountainsGeo, mountainsMat)
    mountainsMesh.position.set(42, -0.45, -2)
    bgGroup.add(mountainsMesh)

    const hillsGeo = new THREE.PlaneGeometry(wideBgW, 6.2)
    const hillsMat = new THREE.MeshBasicMaterial({
      map: resolveTextureBundle(moodRef.current).hills,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const hillsMesh = new THREE.Mesh(hillsGeo, hillsMat)
    hillsMesh.position.set(42, -1.95, 0)
    bgGroup.add(hillsMesh)

    // --- 2. MIDGROUND LAYER (4 Seamless Landmark Segments spanning 104 units) ---
    const segWidth = 26
    const segHeight = 9.5
    const segGeo = new THREE.PlaneGeometry(segWidth + 0.06, segHeight)
    const segMats: THREE.MeshBasicMaterial[] = []
    const activeTex = resolveTextureBundle(moodRef.current)
    for (let i = 0; i < 4; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        map: activeTex.segments[i as 0 | 1 | 2 | 3],
        transparent: true,
        alphaTest: 0.1,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(segGeo, mat)
      mesh.position.set(i * segWidth, -0.42, 0)
      midGroup.add(mesh)
      segMats.push(mat)
    }

    // Animated 4-frame pixel artist + slime companion stationed outside Segment 1 Atelier cottage
    const artistGeo = new THREE.PlaneGeometry(2.4, 1.6)
    const artistMat = new THREE.MeshBasicMaterial({
      map: activeTex.artistSheet,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const artistMesh = new THREE.Mesh(artistGeo, artistMat)
    artistMesh.position.set(25.1, -1.06, 0.7)
    midGroup.add(artistMesh)

    // Chimney smoke puffs above Segment 1 right atelier chimney (seg x=26 -> local +3.6)
    const smokeGeo = new THREE.PlaneGeometry(0.85, 0.85)
    const smokePuffs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = []
    for (let i = 0; i < 3; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        map: smokeTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(smokeGeo, mat)
      mesh.position.set(29.8, 1.38, 0.4)
      midGroup.add(mesh)
      smokePuffs.push({ mesh, mat, phase: i / 3 })
    }

    // --- 3. FOREGROUND LAYER (Swaying Grass + Large Silhouettes Passing Camera + Motes) ---
    const fgGrassGeo = new THREE.PlaneGeometry(200, 3.0)
    const fgGrassMat = new THREE.MeshBasicMaterial({
      map: activeTex.fgGrass,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const fgGrassMesh = new THREE.Mesh(fgGrassGeo, fgGrassMat)
    fgGrassMesh.position.set(60, -3.76, 0.3)
    fgGroup.add(fgGrassMesh)

    const fgTreeGeo = new THREE.PlaneGeometry(6.4, 10.6)
    const fgPropGeo = new THREE.PlaneGeometry(5.2, 9.6)

    const fgLeftTreeMat = new THREE.MeshBasicMaterial({
      map: activeTex.fgTreeLeft,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const fgRightTreeMat = new THREE.MeshBasicMaterial({
      map: activeTex.fgTreeRight,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const fgLanternMat = new THREE.MeshBasicMaterial({
      map: activeTex.fgLantern,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const fgBlossomMat = new THREE.MeshBasicMaterial({
      map: activeTex.fgBlossom,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })
    const fgHarborPilingMat = new THREE.MeshBasicMaterial({
      map: activeTex.fgHarborPiling,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    })

    // Foreground silhouettes distributed across the 1.65x foreground path so scrolling makes them glide past
    const fgLeftEntryTree = new THREE.Mesh(fgTreeGeo, fgLeftTreeMat)
    fgLeftEntryTree.position.set(-Math.max(5.2, currentHalfW + 0.1), 0.1, 0.6)

    const fgRightEntryTree = new THREE.Mesh(fgTreeGeo, fgRightTreeMat)
    fgRightEntryTree.position.set(Math.max(5.4, currentHalfW + 0.4), 0.1, 0.6)

    const fgLanternMid = new THREE.Mesh(fgPropGeo, fgLanternMat)
    fgLanternMid.position.set(26, -0.5, 0.7)

    const fgOakPass = new THREE.Mesh(fgTreeGeo, fgLeftTreeMat)
    fgOakPass.position.set(52, 0.15, 0.6)

    const fgBlossomPass = new THREE.Mesh(fgPropGeo, fgBlossomMat)
    fgBlossomPass.position.set(76, 0.2, 0.8)

    const fgHarborPass = new THREE.Mesh(fgPropGeo, fgHarborPilingMat)
    fgHarborPass.position.set(106, -0.6, 0.8)

    const fgFarRightTree = new THREE.Mesh(fgTreeGeo, fgRightTreeMat)
    fgFarRightTree.position.set(134, 0.1, 0.6)

    fgGroup.add(
      fgLeftEntryTree,
      fgRightEntryTree,
      fgLanternMid,
      fgOakPass,
      fgBlossomPass,
      fgHarborPass,
      fgFarRightTree,
    )

    const motesGeo = new THREE.PlaneGeometry(168, 9.2)
    const motesMat = new THREE.MeshBasicMaterial({
      map: activeTex.motes,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
    const motesMesh = new THREE.Mesh(motesGeo, motesMat)
    motesMesh.position.set(54, 0.2, 1.3)
    fgGroup.add(motesMesh)

    const applyMoodSetting = (nextSetting: WorldMoodSetting) => {
      const b = resolveTextureBundle(nextSetting)
      cloudsMat.map = b.clouds
      cloudsMat.needsUpdate = true
      mountainsMat.map = b.mountains
      mountainsMat.needsUpdate = true
      hillsMat.map = b.hills
      hillsMat.needsUpdate = true
      for (let i = 0; i < 4; i += 1) {
        segMats[i]!.map = b.segments[i as 0 | 1 | 2 | 3]
        segMats[i]!.needsUpdate = true
      }
      artistMat.map = b.artistSheet
      artistMat.needsUpdate = true
      fgGrassMat.map = b.fgGrass
      fgGrassMat.needsUpdate = true
      fgLeftTreeMat.map = b.fgTreeLeft
      fgLeftTreeMat.needsUpdate = true
      fgRightTreeMat.map = b.fgTreeRight
      fgRightTreeMat.needsUpdate = true
      fgLanternMat.map = b.fgLantern
      fgLanternMat.needsUpdate = true
      fgBlossomMat.map = b.fgBlossom
      fgBlossomMat.needsUpdate = true
      fgHarborPilingMat.map = b.fgHarborPiling
      fgHarborPilingMat.needsUpdate = true
      motesMat.map = b.motes
      motesMat.needsUpdate = true
    }
    applyMoodRef.current = applyMoodSetting

    let pointerX = 0
    let pointerY = 0
    let smoothScroll = scrollTargetRef.current
    let smoothPtrX = 0
    let smoothPtrY = 0
    let lastAppliedZoom = 1
    let spriteFrame = 0
    let spriteTimer = 0

    let isVisibleTab = !document.hidden
    let contextLost = false
    let disposed = false
    let rafId: number | null = null
    let timeoutId: number | null = null
    let lastTime = performance.now()
    const startTime = lastTime

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      if (!sync) {
        timeoutId = window.setTimeout(cb, 80)
        return
      }
      const poll = () => {
        if (disposed || contextLost) {
          gl.deleteSync(sync)
          return
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS)
        if (status === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5)
        } else {
          gl.deleteSync(sync)
          timeoutId = window.setTimeout(cb, 80)
        }
      }
      timeoutId = window.setTimeout(poll, 5)
    }

    const scheduleNext = () => {
      if (disposed || contextLost || reducedMotion || !isVisibleTab) {
        rafId = null
        return
      }
      if (probe.isSoftware) {
        afterDraw(() => {
          timeoutId = null
          if (!disposed && !contextLost && !reducedMotion && isVisibleTab) {
            rafId = window.requestAnimationFrame(renderFrame)
          }
        })
      } else {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const renderFrame = (now: number) => {
      if (disposed || contextLost) return
      rafId = null

      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) * 0.001))
      lastTime = now
      const elapsed = reducedMotion ? 0 : (now - startTime) * 0.001

      const dampScroll = reducedMotion ? 90 : 7.5
      const dampPtr = reducedMotion ? 90 : 6.0
      smoothScroll = THREE.MathUtils.damp(smoothScroll, scrollTargetRef.current, dampScroll, dt)
      smoothPtrX = THREE.MathUtils.damp(smoothPtrX, pointerX, dampPtr, dt)
      smoothPtrY = THREE.MathUtils.damp(smoothPtrY, pointerY, dampPtr, dt)

      // Map scroll journey (0..1) across all 4 seamless landmarks (0 -> 78 units)
      const travelX = smoothScroll * (segWidth * 3)
      // Subtle elevation changes as the trail descends into the valley & rises to the cliff shrine
      const elevationY = Math.sin(smoothScroll * Math.PI * 1.5) * 0.22 - smoothScroll * 0.14

      // Subtle forward camera depth zoom into the world as visitor explores
      const nextZoom = 1 + Math.sin(smoothScroll * Math.PI) * 0.055 + smoothScroll * 0.025
      if (Math.abs(nextZoom - lastAppliedZoom) > 0.0002) {
        lastAppliedZoom = nextZoom
        camera.zoom = nextZoom
        camera.updateProjectionMatrix()
      }

      // Three-layer parallax speeds:
      // Background: slow (0.14x–0.28x), Midground: medium (1.0x reference), Foreground: fast (1.65x)
      bgGroup.position.x = -(travelX * 0.22 + smoothPtrX * 0.35)
      bgGroup.position.y = -(elevationY * 0.3 + smoothPtrY * 0.16)
      cloudsMesh.position.x = 42 + travelX * 0.11
      mountainsMesh.position.x = 42 + travelX * 0.06
      hillsMesh.position.x = 42 - travelX * 0.04

      midGroup.position.x = -(travelX + smoothPtrX * 1.05)
      midGroup.position.y = -(elevationY + smoothPtrY * 0.32)

      fgGroup.position.x = -(travelX * 1.65 + smoothPtrX * 2.15)
      fgGroup.position.y = -(elevationY * 1.2 + smoothPtrY * 0.52)

      // Atmospheric progression across the scroll journey (or locked lighting mood)
      const setting = moodRef.current
      let dawnW = 0
      let dayW = 0
      let duskW = 0
      if (setting === 'auto') {
        if (smoothScroll < 0.34) {
          const t = THREE.MathUtils.smoothstep(smoothScroll, 0.04, 0.34)
          dawnW = 1 - t
          dayW = t
        } else if (smoothScroll < 0.66) {
          dayW = 1
        } else {
          const t = THREE.MathUtils.smoothstep(smoothScroll, 0.66, 0.96)
          dayW = 1 - t
          duskW = t
        }
      } else {
        dawnW = setting === 'dawn' ? 1 : 0
        dayW = setting === 'daylight' ? 1 : 0
        duskW = setting === 'dusk' ? 1 : 0
      }

      // Keep sky anchored behind camera while crossfading atmospheres smoothly
      const skyCenterX = -bgGroup.position.x
      dawnSkyMesh.position.x = skyCenterX
      daySkyMesh.position.x = skyCenterX
      duskSkyMesh.position.x = skyCenterX
      dawnSkyMat.opacity = dawnW
      daySkyMat.opacity = dayW
      duskSkyMat.opacity = duskW

      // Celestial sun / crescent moon arc slowly across sky
      sunMesh.position.set(
        skyCenterX - 4.2 + smoothScroll * 5.6,
        1.5 + Math.sin(smoothScroll * Math.PI * 0.85) * 1.4,
        -6,
      )
      sunMat.opacity = Math.max(0, dawnW + dayW)
      moonMesh.position.set(skyCenterX + 4.4 - smoothScroll * 1.2, 1.4 + duskW * 1.15, -5.8)
      moonMat.opacity = duskW

      if (setting === 'auto') {
        _workTint.setRGB(
          TINT_DAWN.r * dawnW + TINT_DAY.r * dayW + TINT_DUSK.r * duskW,
          TINT_DAWN.g * dawnW + TINT_DAY.g * dayW + TINT_DUSK.g * duskW,
          TINT_DAWN.b * dawnW + TINT_DAY.b * dayW + TINT_DUSK.b * duskW,
        )
        _workBgTint.setRGB(
          BG_TINT_DAWN.r * dawnW + BG_TINT_DAY.r * dayW + BG_TINT_DUSK.r * duskW,
          BG_TINT_DAWN.g * dawnW + BG_TINT_DAY.g * dayW + BG_TINT_DUSK.g * duskW,
          BG_TINT_DAWN.b * dawnW + BG_TINT_DAY.b * dayW + BG_TINT_DUSK.b * duskW,
        )
      } else {
        _workTint.set('#ffffff')
        _workBgTint.set('#ffffff')
      }

      cloudsMat.color.copy(_workBgTint)
      mountainsMat.color.copy(_workBgTint)
      hillsMat.color.copy(_workBgTint)
      for (const sm of segMats) sm.color.copy(_workTint)
      artistMat.color.copy(_workTint)
      fgGrassMat.color.copy(_workTint)
      fgLeftTreeMat.color.copy(_workTint)
      fgRightTreeMat.color.copy(_workTint)
      fgLanternMat.color.copy(_workTint)
      fgBlossomMat.color.copy(_workTint)
      fgHarborPilingMat.color.copy(_workTint)

      if (!reducedMotion) {
        const b = resolveTextureBundle(setting)
        b.clouds.offset.x = (elapsed * 0.012) % 1
        b.motes.offset.x = (elapsed * 0.024) % 1
        b.motes.offset.y = Math.sin(elapsed * 0.7) * 0.025

        // Gentle foreground grass breathing
        fgGrassMesh.position.y = -3.76 + Math.sin(elapsed * 1.4) * 0.045

        // Chimney smoke stepped rise above Segment 1 Atelier
        for (const puff of smokePuffs) {
          const cycle = (elapsed * 0.24 + puff.phase) % 1
          puff.mesh.position.y = 1.38 + cycle * 1.5
          puff.mesh.position.x = 29.8 + Math.sin(cycle * Math.PI * 2) * 0.14 + cycle * 0.25
          const s = 0.65 + cycle * 0.6
          puff.mesh.scale.set(s, s, 1)
          puff.mat.opacity = (1 - cycle) * 0.7
        }

        // 4-frame sprite sheet animation for the pixel artist + emerald slime companion
        spriteTimer += dt
        if (spriteTimer >= 0.28) {
          spriteTimer = 0
          spriteFrame = (spriteFrame + 1) % 4
          b.artistSheet.offset.x = spriteFrame / 4
        }
      }

      renderer.render(scene, camera)
      scheduleNext()
    }

    const requestRender = () => {
      if (disposed || contextLost) return
      if (reducedMotion) {
        renderFrame(performance.now())
        return
      }
      if (rafId === null && timeoutId === null && isVisibleTab) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }
    requestRenderRef.current = requestRender

    const onWindowPointerMove = (event: PointerEvent) => {
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      pointerX = (event.clientX / w - 0.5) * 1.6
      pointerY = (event.clientY / h - 0.5) * 1.2
      requestRender()
    }

    const onVisibilityChange = () => {
      isVisibleTab = !document.hidden
      if (isVisibleTab) {
        lastTime = performance.now()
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
    }

    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return
      const w = Math.max(1, container.clientWidth)
      const h = Math.max(1, container.clientHeight)
      currentHalfW = halfH * (w / h)
      camera.left = -currentHalfW
      camera.right = currentHalfW
      camera.top = halfH
      camera.bottom = -halfH
      camera.updateProjectionMatrix()
      fgLeftEntryTree.position.x = -Math.max(5.2, currentHalfW + 0.1)
      fgRightEntryTree.position.x = Math.max(5.4, currentHalfW + 0.4)
      renderer.setPixelRatio(capDpr(w))
      renderer.setSize(w, h, false)
      requestRender()
    })
    resizeObserver.observe(container)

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
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)

    requestRender()

    return () => {
      disposed = true
      applyMoodRef.current = null
      requestRenderRef.current = null
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
      window.removeEventListener('pointermove', onWindowPointerMove)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      resizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)

      skyGeo.dispose()
      dawnSkyMat.dispose()
      daySkyMat.dispose()
      duskSkyMat.dispose()
      celestialGeo.dispose()
      sunMat.dispose()
      moonMat.dispose()
      cloudsGeo.dispose()
      cloudsMat.dispose()
      mountainsGeo.dispose()
      mountainsMat.dispose()
      hillsGeo.dispose()
      hillsMat.dispose()
      segGeo.dispose()
      for (const sm of segMats) sm.dispose()
      artistGeo.dispose()
      artistMat.dispose()
      smokeGeo.dispose()
      for (const puff of smokePuffs) puff.mat.dispose()
      fgGrassGeo.dispose()
      fgGrassMat.dispose()
      fgTreeGeo.dispose()
      fgPropGeo.dispose()
      fgLeftTreeMat.dispose()
      fgRightTreeMat.dispose()
      fgLanternMat.dispose()
      fgBlossomMat.dispose()
      fgHarborPilingMat.dispose()
      motesGeo.dispose()
      motesMat.dispose()
      smokeTex.dispose()
      disposeMoodTextures(bundles.dawn)
      disposeMoodTextures(bundles.daylight)
      disposeMoodTextures(bundles.dusk)
      renderer.dispose()
      if (canvas.parentElement === container) {
        container.removeChild(canvas)
      }
    }
  }, [])

  const fallbackMood: WorldMoodId =
    moodSetting !== 'auto'
      ? moodSetting
      : scrollProgress < 0.34
        ? 'dawn'
        : scrollProgress < 0.72
          ? 'daylight'
          : 'dusk'
  const pal = WORLD_MOOD_PALETTES[fallbackMood]
  const fallbackPan = Math.round(scrollProgress * 60)

  return (
    <div ref={containerRef} className="landing-world-stage" data-testid={testId}>
      {webglUnavailable ? (
        <div className="landing-world-fallback" data-testid={fallbackTestId}>
          <svg
            viewBox={`${fallbackPan} 0 160 90`}
            preserveAspectRatio="xMidYMid slice"
            className="landing-parallax-fallback-svg"
            shapeRendering="crispEdges"
            role="img"
            aria-label={fallbackLabel}
          >
            <rect x="0" y="0" width="240" height="22" fill={pal.skyBands[0]} />
            <rect x="0" y="22" width="240" height="20" fill={pal.skyBands[2]} />
            <rect x="0" y="42" width="240" height="24" fill={pal.skyBands[4]} />
            <rect x={24 + fallbackPan * 0.7} y="12" width="10" height="10" fill={pal.sunColor} />
            <rect x={26 + fallbackPan * 0.7} y="14" width="6" height="6" fill={pal.sunCore} />
            <polygon points="10,64 42,28 74,64" fill={pal.farPeakLight} />
            <polygon points="42,28 74,64 56,64" fill={pal.farPeakShadow} />
            <polygon points="62,64 108,22 152,64" fill={pal.farPeakLight} />
            <polygon points="108,22 152,64 124,64" fill={pal.farPeakShadow} />
            <polygon points="140,64 186,26 228,64" fill={pal.farPeakLight} />
            <polygon points="186,26 228,64 202,64" fill={pal.farPeakShadow} />
            <rect x="0" y="62" width="240" height="28" fill={pal.grassMid} />
            <rect x="0" y="68" width="240" height="22" fill={pal.dirtMid} />
            <rect x="64" y="46" width="32" height="18" fill={pal.wallLight} />
            <polygon points="58,46 80,32 102,46" fill={pal.roofLight} />
            <rect x="74" y="51" width="8" height="7" fill={pal.windowGlow} />
            <rect x="148" y="44" width="20" height="20" fill={pal.stoneMid} />
            <rect x="153" y="48" width="10" height="8" fill={pal.windowGlow} />
            <rect x="34" y="44" width="12" height="14" fill={pal.treeFoliageMid} />
            <rect x="38" y="58" width="4" height="6" fill={pal.timber} />
            <rect x="0" y="80" width="240" height="10" fill={pal.fgGrassDark} />
            <rect x="28" y="77" width="3" height="3" fill="#ff4f00" />
            <rect x="116" y="78" width="3" height="3" fill="#ffd08e" />
          </svg>
          <span className="landing-fallback-caption">{fallbackLabel}</span>
        </div>
      ) : null}
    </div>
  )
}
