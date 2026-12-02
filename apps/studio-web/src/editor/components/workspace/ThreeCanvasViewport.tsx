import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type {
  BevelCurvePoint,
  BevelLevelConfig,
  BevelLevelPreset,
  BevelMode,
  BevelPreviewQuality,
  BevelProfile,
  BevelSettings,
  BevelTransitionShape,
  Id,
  Layer3DRoleConfig,
  Project3DSettings,
  ProjectDocument,
  ThreeDBackFaceMode,
  ThreeDGeneratorKind,
  ThreeDInflateCurve,
  ThreeDLayerRole,
  ThreeDMaterialFinish,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { compositeDocument, getAllLayerIdsBottomToTop } from '../../model'
import { exportDocumentToGlb } from '../../three/export3d'
import { downloadBlob, exportFilename } from '../../export'
import {
  buildDocument3DModel,
  disposeObject3D,
  inspectModelGeometryStats,
  projectSettingsToGenerationOptions,
  type ThreeGeometryStats,
} from '../../three/geometryBuilder'
import {
  BEVEL_QUICK_PRESETS,
  buildLevelsForPreset,
  CUSTOM_CURVE_TEMPLATES,
  DEFAULT_BEVEL_SETTINGS,
  THREE_FINISH_PRESETS,
  normalizeLayerRoles,
  resolveEffectiveGenerator,
  syncSettingsWithGenerator,
  type BevelQuickPresetId,
} from '../../three/settings'

export interface ThreeCanvasViewportProps {
  readonly documentModel: ProjectDocument
  readonly composite: Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly title: string
  readonly activeView: '2d' | '3d' | 'split'
  readonly threeDSettings: Project3DSettings
  readonly symmetryAxisX?: number | null
  readonly onChangeThreeDSettings: (next: Project3DSettings) => void
  readonly onExportGlb?: () => Promise<void> | void
}

function detectSoftwareWebGL(): { readonly supported: boolean; readonly isSoftware: boolean } {
  if (typeof document === 'undefined') {
    return { supported: false, isSoftware: true }
  }
  try {
    const probe = document.createElement('canvas')
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (probe.getContext('webgl') as WebGLRenderingContext | null)
    if (!gl) {
      return { supported: false, isSoftware: true }
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '') : ''
    const isSoftware = /SwiftShader|llvmpipe|Software Rasterizer/i.test(rendererStr)
    return { supported: true, isSoftware }
  } catch {
    return { supported: false, isSoftware: true }
  }
}

type CameraPreset = 'hero' | 'front' | 'side' | 'top'

const THREE_GENERATORS: readonly ThreeDGeneratorKind[] = [
  'extruded',
  'inflate',
  'lathe',
  'voxels',
  'layered',
]
const INFLATE_CURVES: readonly ThreeDInflateCurve[] = ['sphere', 'pillow', 'dome']
const THREE_FINISHES: readonly ThreeDMaterialFinish[] = ['matte', 'satin', 'gloss', 'metallic']
const CAMERA_PRESETS: readonly CameraPreset[] = ['hero', 'front', 'side', 'top']
const BEVEL_MODES: readonly BevelMode[] = ['pixel', 'smooth']
const BEVEL_LEVEL_PRESETS: readonly BevelLevelPreset[] = ['single', 'double', 'triple', 'custom']
const BEVEL_PROFILES: readonly BevelProfile[] = ['chamfer', 'rounded', 'concave', 'convex', 'custom']
const BEVEL_QUALITIES: readonly BevelPreviewQuality[] = ['draft', 'balanced', 'high']
const BEVEL_TRANSITIONS: readonly BevelTransitionShape[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step',
]
const BEVEL_QUICK_PRESET_IDS: readonly BevelQuickPresetId[] = [
  'crisp-pixel',
  'stepped-coin',
  'rounded-pill',
  'coved-frame',
  'triple-crown',
]

const CAMERA_PRESET_DIRS: Record<CameraPreset, THREE.Vector3> = {
  hero: new THREE.Vector3(0.58, 0.36, 0.73).normalize(),
  front: new THREE.Vector3(0.0, 0.05, 1.0).normalize(),
  side: new THREE.Vector3(0.95, 0.22, 0.22).normalize(),
  top: new THREE.Vector3(0.0, 0.96, 0.28).normalize(),
}

const KEY_LIGHT_OFFSET = new THREE.Vector3(-3.6, 6.2, 4.2)
const FILL_LIGHT_OFFSET = new THREE.Vector3(5.5, -0.8, 2.0)
const RIM_LIGHT_OFFSET = new THREE.Vector3(2.4, 3.8, -6.5)

const _scratchBox = new THREE.Box3()
const _scratchCenter = new THREE.Vector3()
const _scratchSize = new THREE.Vector3()
const _scratchSphere = new THREE.Sphere()

interface BoundsSnapshot {
  center: THREE.Vector3
  size: THREE.Vector3
  minY: number
  radius: number
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const half = size * 0.5
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half)
    grad.addColorStop(0.0, 'rgba(2, 4, 9, 0.88)')
    grad.addColorStop(0.45, 'rgba(2, 4, 9, 0.48)')
    grad.addColorStop(0.8, 'rgba(2, 4, 9, 0.14)')
    grad.addColorStop(1.0, 'rgba(2, 4, 9, 0.0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function ThreeCanvasViewport({
  documentModel,
  composite,
  width,
  height,
  title,
  activeView,
  threeDSettings,
  symmetryAxisX = null,
  onChangeThreeDSettings,
  onExportGlb,
}: ThreeCanvasViewportProps) {
  const t = useStudioText()
  const stageRef = useRef<HTMLDivElement | null>(null)

  const [wireframe, setWireframe] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [cameraMode, setCameraMode] = useState<'perspective' | 'orthographic'>('perspective')
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero')
  const [controlsOpen, setControlsOpen] = useState(true)
  const [bevelAdvancedOpen, setBevelAdvancedOpen] = useState(false)
  const [rolesOpen, setRolesOpen] = useState(false)
  const [draggingCurveIndex, setDraggingCurveIndex] = useState<number | null>(null)
  const [playingFrames, setPlayingFrames] = useState(false)
  const [animFrameIndex, setAnimFrameIndex] = useState(0)
  const [isExporting, setIsExporting] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [stats, setStats] = useState<ThreeGeometryStats>({
    meshCount: 0,
    vertexCount: 0,
    triangleCount: 0,
    solidPixelCount: 0,
    distinctColorCount: 0,
  })
  const curveSvgRef = useRef<SVGSVGElement | null>(null)

  const sceneRef = useRef<THREE.Scene | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const perspCameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const orthoCameraRef = useRef<THREE.OrthographicCamera | null>(null)
  const activeCameraRef = useRef<THREE.Camera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const modelGroupRef = useRef<THREE.Group | null>(null)
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null)
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null)
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null)
  const shadowFloorRef = useRef<THREE.Mesh | null>(null)
  const contactShadowRef = useRef<THREE.Mesh | null>(null)
  const gridHelperRef = useRef<THREE.GridHelper | null>(null)

  const isSoftwareRef = useRef(false)
  const autoRotateRef = useRef(autoRotate)
  autoRotateRef.current = autoRotate
  const showGridRef = useRef(showGrid)
  showGridRef.current = showGrid
  const rafIdRef = useRef<number | null>(null)
  const lastDrawMsRef = useRef(0)

  const boundsRef = useRef<BoundsSnapshot>({
    center: new THREE.Vector3(0, 0, 0),
    size: new THREE.Vector3(4, 4, 0.5),
    minY: -2,
    radius: 2.85,
  })
  const hasFramedOnceRef = useRef(false)
  const userHasOrbitedRef = useRef(false)
  const cameraPresetRef = useRef<CameraPreset>('hero')
  const transitionRef = useRef<{
    active: boolean
    targetPos: THREE.Vector3
    targetLook: THREE.Vector3
  }>({
    active: false,
    targetPos: new THREE.Vector3(2.35, 1.45, 5.4),
    targetLook: new THREE.Vector3(0, 0, 0),
  })

  const frameCount = documentModel.frames.length
  const safeFrameIndex = frameCount > 0 ? animFrameIndex % frameCount : 0
  const previewFrameId =
    playingFrames && frameCount > 1
      ? (documentModel.frames[safeFrameIndex]?.id ?? documentModel.activeFrameId)
      : documentModel.activeFrameId

  useEffect(() => {
    if (!playingFrames || frameCount <= 1) return
    const currentFrame = documentModel.frames[safeFrameIndex]
    const delayMs = Math.max(40, currentFrame?.durationMs ?? 120)
    const timer = window.setTimeout(() => {
      setAnimFrameIndex((idx) => (idx + 1) % frameCount)
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [playingFrames, frameCount, safeFrameIndex, documentModel.frames])

  useEffect(() => {
    if (frameCount <= 1 && playingFrames) {
      setPlayingFrames(false)
    }
  }, [frameCount, playingFrames])

  const effectiveGenerator = resolveEffectiveGenerator(threeDSettings)
  const activeBevel: BevelSettings = threeDSettings.bevelSettings ?? {
    ...DEFAULT_BEVEL_SETTINGS,
    enabled: threeDSettings.bevel,
  }

  // Geometry settings signature decoupled from pure material parameters (finish/roughness/metalness/wireframe)
  const geometrySettingsKey = useMemo(
    () =>
      JSON.stringify({
        mode: threeDSettings.mode,
        generator: effectiveGenerator,
        extrusionDepth: threeDSettings.extrusionDepth,
        layerSpacing: threeDSettings.layerSpacing,
        bevel: threeDSettings.bevel,
        bevelSettings: activeBevel,
        excludePaperBackground: Boolean(threeDSettings.excludePaperBackground),
        inflateCurve: threeDSettings.inflateCurve ?? 'sphere',
        inflateBothSides: threeDSettings.inflateBothSides !== false,
        inflateSmoothness: threeDSettings.inflateSmoothness ?? 0.35,
        latheSegments: threeDSettings.latheSegments ?? 24,
        latheAxisX: threeDSettings.latheAxisX ?? null,
        backFaceMode: threeDSettings.backFaceMode ?? 'mirror',
        layerRoles: threeDSettings.layerRoles ?? null,
      }),
    [
      threeDSettings.mode,
      effectiveGenerator,
      threeDSettings.extrusionDepth,
      threeDSettings.layerSpacing,
      threeDSettings.bevel,
      activeBevel,
      threeDSettings.excludePaperBackground,
      threeDSettings.inflateCurve,
      threeDSettings.inflateBothSides,
      threeDSettings.inflateSmoothness,
      threeDSettings.latheSegments,
      threeDSettings.latheAxisX,
      threeDSettings.backFaceMode,
      threeDSettings.layerRoles,
    ],
  )

  const [debouncedGeoSettings, setDebouncedGeoSettings] = useState(threeDSettings)
  const prevGeoKeyRef = useRef(geometrySettingsKey)
  useEffect(() => {
    if (prevGeoKeyRef.current === geometrySettingsKey) return
    prevGeoKeyRef.current = geometrySettingsKey
    const timer = window.setTimeout(() => {
      setDebouncedGeoSettings(threeDSettings)
    }, 36)
    return () => window.clearTimeout(timer)
  }, [geometrySettingsKey, threeDSettings])

  const generationOptions = useMemo(
    () =>
      projectSettingsToGenerationOptions(debouncedGeoSettings, {
        wireframe,
      }),
    [debouncedGeoSettings, wireframe],
  )

  const exportGenerationOptions = useMemo(
    () =>
      projectSettingsToGenerationOptions(threeDSettings, {
        exportQuality: true,
        wireframe: false,
      }),
    [threeDSettings],
  )

  const requestRender = useCallback(() => {
    if (rafIdRef.current !== null) return
    rafIdRef.current = window.requestAnimationFrame((now) => {
      rafIdRef.current = null
      const renderer = rendererRef.current
      const scene = sceneRef.current
      const camera = activeCameraRef.current
      const controls = controlsRef.current
      const persp = perspCameraRef.current
      const ortho = orthoCameraRef.current
      if (!renderer || !scene || !camera || !controls) return

      const minIntervalMs = isSoftwareRef.current ? 45 : 0
      if (minIntervalMs > 0 && now - lastDrawMsRef.current < minIntervalMs) {
        requestRender()
        return
      }
      lastDrawMsRef.current = now

      let transitioning = false
      const trans = transitionRef.current
      if (trans.active) {
        if (isSoftwareRef.current) {
          camera.position.copy(trans.targetPos)
          controls.target.copy(trans.targetLook)
          trans.active = false
        } else {
          camera.position.lerp(trans.targetPos, 0.24)
          controls.target.lerp(trans.targetLook, 0.24)
          const posDist = camera.position.distanceTo(trans.targetPos)
          const lookDist = controls.target.distanceTo(trans.targetLook)
          if (posDist < 0.005 && lookDist < 0.005) {
            camera.position.copy(trans.targetPos)
            controls.target.copy(trans.targetLook)
            trans.active = false
          } else {
            transitioning = true
          }
        }
        if (persp && ortho) {
          persp.position.copy(camera.position)
          ortho.position.copy(camera.position)
        }
      }

      const changed = controls.update()
      renderer.render(scene, camera)

      if (autoRotateRef.current || changed || transitioning) {
        requestRender()
      }
    })
  }, [])

  const applyCameraPreset = useCallback(
    (preset: CameraPreset, immediate = false) => {
      const persp = perspCameraRef.current
      const ortho = orthoCameraRef.current
      const controls = controlsRef.current
      const activeCam = activeCameraRef.current
      if (!persp || !ortho || !controls || !activeCam) return

      cameraPresetRef.current = preset
      setCameraPreset(preset)

      const bounds = boundsRef.current
      const halfFovRad = THREE.MathUtils.degToRad(persp.fov * 0.5)
      const aspect = Math.max(0.45, persp.aspect || 1)
      const sinVert = Math.sin(halfFovRad)
      const sinHoriz = Math.sin(Math.atan(Math.tan(halfFovRad) * aspect))
      const limitingSin = Math.max(0.22, Math.min(sinVert, sinHoriz))
      const dist = Math.max(1.85, (bounds.radius / limitingSin) * 1.15)

      const dir = CAMERA_PRESET_DIRS[preset]
      const nextLook = bounds.center
      transitionRef.current.targetLook.copy(nextLook)
      transitionRef.current.targetPos.copy(nextLook).addScaledVector(dir, dist)

      const halfH = Math.max(0.9, dist * Math.tan(halfFovRad))
      ortho.left = -halfH * aspect
      ortho.right = halfH * aspect
      ortho.top = halfH
      ortho.bottom = -halfH
      ortho.zoom = 1
      ortho.updateProjectionMatrix()

      if (immediate || isSoftwareRef.current) {
        transitionRef.current.active = false
        persp.position.copy(transitionRef.current.targetPos)
        ortho.position.copy(transitionRef.current.targetPos)
        controls.target.copy(nextLook)
        controls.update()
      } else {
        transitionRef.current.active = true
      }
      requestRender()
    },
    [requestRender],
  )

  // Mount Three.js WebGL stage once per container lifecycle
  useEffect(() => {
    const container = stageRef.current
    if (!container) return

    const probe = detectSoftwareWebGL()
    if (!probe.supported) {
      setWebglUnavailable(true)
      return
    }
    isSoftwareRef.current = probe.isSoftware

    const initW = Math.max(200, container.clientWidth || 600)
    const initH = Math.max(200, container.clientHeight || 480)
    const aspect = initW / initH

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !probe.isSoftware,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglUnavailable(true)
      return
    }

    setWebglUnavailable(false)
    renderer.setPixelRatio(probe.isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(initW, initH)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.98
    renderer.shadowMap.enabled = !probe.isSoftware
    if (!probe.isSoftware) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
    }
    rendererRef.current = renderer

    while (container.firstChild) {
      container.removeChild(container.firstChild)
    }
    renderer.domElement.className = 'three-webgl-canvas'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    sceneRef.current = scene

    let pmremGenerator: THREE.PMREMGenerator | null = null
    let envTarget: THREE.WebGLRenderTarget | null = null
    let roomEnv: RoomEnvironment | null = null
    try {
      pmremGenerator = new THREE.PMREMGenerator(renderer)
      roomEnv = new RoomEnvironment()
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
      scene.environment = envTarget.texture
      // Keep environment fill restrained so Front (+Z), Top (+Y), and Side (±X) preserve crisp value contrast
      scene.environmentIntensity = 0.26
    } catch {
      // Fallback safely to direct scene lights if PMREM fails
    }

    // 3-plane sculptural lighting rig: asymmetric warm key + cool side shadow fill + crisp rear rim
    const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x161a24, 0.28)
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight(0xfff7ec, 1.55)
    keyLight.position.copy(KEY_LIGHT_OFFSET)
    keyLight.castShadow = !probe.isSoftware
    if (!probe.isSoftware) {
      keyLight.shadow.mapSize.set(1024, 1024)
      keyLight.shadow.camera.near = 1
      keyLight.shadow.camera.far = 28
      keyLight.shadow.camera.left = -4.5
      keyLight.shadow.camera.right = 4.5
      keyLight.shadow.camera.top = 4.5
      keyLight.shadow.camera.bottom = -4.5
      keyLight.shadow.bias = -0.0005
    }
    scene.add(keyLight)
    scene.add(keyLight.target)
    keyLightRef.current = keyLight

    const fillLight = new THREE.DirectionalLight(0x8fb8ff, 0.36)
    fillLight.position.copy(FILL_LIGHT_OFFSET)
    scene.add(fillLight)
    fillLightRef.current = fillLight

    const rimLight = new THREE.DirectionalLight(0xe2ecff, 0.62)
    rimLight.position.copy(RIM_LIGHT_OFFSET)
    scene.add(rimLight)
    rimLightRef.current = rimLight

    // Directional real shadow catcher (active on GPU)
    const floorGeo = new THREE.PlaneGeometry(18, 18)
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.24 })
    const shadowFloor = new THREE.Mesh(floorGeo, floorMat)
    shadowFloor.rotation.x = -Math.PI / 2
    shadowFloor.position.y = -2.025
    shadowFloor.receiveShadow = !probe.isSoftware
    scene.add(shadowFloor)
    shadowFloorRef.current = shadowFloor

    // Procedural radial contact shadow disc (renders cleanly on both GPU and software WebGL)
    const contactShadowTex = createContactShadowTexture()
    const contactGeo = new THREE.PlaneGeometry(1, 1)
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
    const contactShadow = new THREE.Mesh(contactGeo, contactMat)
    contactShadow.rotation.x = -Math.PI / 2
    contactShadow.position.y = -2.028
    contactShadow.scale.set(4.8, 2.4, 1)
    scene.add(contactShadow)
    contactShadowRef.current = contactShadow

    // Subtle studio spatial reference grid under the object
    const gridHelper = new THREE.GridHelper(8, 16, 0x4b5875, 0x2c3447)
    const gridMaterials = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material]
    for (const gm of gridMaterials) {
      gm.transparent = true
      gm.opacity = 0.5
      gm.depthWrite = false
    }
    gridHelper.position.y = -2.036
    gridHelper.visible = showGridRef.current
    scene.add(gridHelper)
    gridHelperRef.current = gridHelper

    const persp = new THREE.PerspectiveCamera(40, aspect, 0.1, 120)
    persp.position.set(2.35, 1.45, 5.4)
    perspCameraRef.current = persp

    const orthoHalfH = 2.8
    const ortho = new THREE.OrthographicCamera(
      -orthoHalfH * aspect,
      orthoHalfH * aspect,
      orthoHalfH,
      -orthoHalfH,
      0.1,
      120,
    )
    ortho.position.copy(persp.position)
    orthoCameraRef.current = ortho

    activeCameraRef.current = persp

    const controls = new OrbitControls(persp, renderer.domElement)
    controls.enableDamping = !probe.isSoftware
    controls.dampingFactor = 0.08
    controls.minDistance = 1.2
    controls.maxDistance = 28
    controls.autoRotate = autoRotateRef.current
    controls.autoRotateSpeed = 2.0
    controlsRef.current = controls

    const onControlsStart = () => {
      transitionRef.current.active = false
      userHasOrbitedRef.current = true
    }
    const onControlsChange = () => {
      requestRender()
    }
    controls.addEventListener('start', onControlsStart)
    controls.addEventListener('change', onControlsChange)

    const onContextLost = (e: Event) => {
      e.preventDefault()
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
    const onContextRestored = () => {
      requestRender()
    }
    renderer.domElement.addEventListener('webglcontextlost', onContextLost)
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored)

    const updateSize = () => {
      const w = Math.max(160, container.clientWidth)
      const h = Math.max(160, container.clientHeight)
      const nextAspect = w / h

      persp.aspect = nextAspect
      persp.updateProjectionMatrix()

      const curHalfH = Math.abs(ortho.top - ortho.bottom) * 0.5 || orthoHalfH
      ortho.left = -curHalfH * nextAspect
      ortho.right = curHalfH * nextAspect
      ortho.top = curHalfH
      ortho.bottom = -curHalfH
      ortho.updateProjectionMatrix()

      renderer.setSize(w, h)
      requestRender()
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null
    resizeObserver?.observe(container)
    window.addEventListener('resize', updateSize)

    requestRender()

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      resizeObserver?.disconnect()
      window.removeEventListener('resize', updateSize)
      controls.removeEventListener('start', onControlsStart)
      controls.removeEventListener('change', onControlsChange)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)
      controls.dispose()

      if (modelGroupRef.current) {
        scene.remove(modelGroupRef.current)
        disposeObject3D(modelGroupRef.current)
        modelGroupRef.current = null
      }
      floorGeo.dispose()
      floorMat.dispose()
      contactShadowTex.dispose()
      contactGeo.dispose()
      contactMat.dispose()
      gridHelper.geometry.dispose()
      for (const gm of gridMaterials) {
        gm.dispose()
      }
      envTarget?.dispose()
      roomEnv?.dispose()
      pmremGenerator?.dispose()
      renderer.dispose()
      while (container.firstChild) {
        container.removeChild(container.firstChild)
      }
      sceneRef.current = null
      rendererRef.current = null
      controlsRef.current = null
      perspCameraRef.current = null
      orthoCameraRef.current = null
      activeCameraRef.current = null
      keyLightRef.current = null
      fillLightRef.current = null
      rimLightRef.current = null
      shadowFloorRef.current = null
      contactShadowRef.current = null
      gridHelperRef.current = null
      hasFramedOnceRef.current = false
    }
  }, [requestRender])

  // Sync camera mode cleanly between Perspective & Orthographic
  useEffect(() => {
    const persp = perspCameraRef.current
    const ortho = orthoCameraRef.current
    const controls = controlsRef.current
    if (!persp || !ortho || !controls) return

    const prevCam = activeCameraRef.current
    const nextCam = cameraMode === 'orthographic' ? ortho : persp
    if (prevCam && prevCam !== nextCam) {
      nextCam.position.copy(prevCam.position)
      nextCam.quaternion.copy(prevCam.quaternion)
      if (cameraMode === 'orthographic') {
        const dist = prevCam.position.distanceTo(controls.target)
        const halfH = Math.max(0.8, dist * Math.tan(THREE.MathUtils.degToRad(persp.fov * 0.5)))
        const aspect = persp.aspect || 1
        ortho.left = -halfH * aspect
        ortho.right = halfH * aspect
        ortho.top = halfH
        ortho.bottom = -halfH
        ortho.zoom = 1
        ortho.updateProjectionMatrix()
      }
    }
    activeCameraRef.current = nextCam
    controls.object = nextCam
    controls.update()
    requestRender()
  }, [cameraMode, requestRender])

  // Sync auto-rotate & start/stop on-demand animation loop
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    controls.autoRotate = autoRotate
    requestRender()
  }, [autoRotate, requestRender])

  // Sync ground grid visibility
  useEffect(() => {
    const grid = gridHelperRef.current
    if (!grid) return
    grid.visible = showGrid
    requestRender()
  }, [showGrid, requestRender])

  // Fast material-only updates (finish, roughness, metalness, wireframe) without rebuilding geometry
  useEffect(() => {
    const group = modelGroupRef.current
    if (!group) return
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.roughness = threeDSettings.roughness
            m.metalness = threeDSettings.metalness
            m.wireframe = wireframe
            m.needsUpdate = true
          }
        }
      }
    })
    requestRender()
  }, [threeDSettings.roughness, threeDSettings.metalness, wireframe, requestRender])

  // Rebuild 3D geometry live whenever artwork pixels, active frame, or geometry settings change
  useEffect(() => {
    const compositeOverride =
      previewFrameId === documentModel.activeFrameId ? composite : undefined
    const buildOpts = {
      ...generationOptions,
      roughness: threeDSettings.roughness,
      metalness: threeDSettings.metalness,
      wireframe,
    }
    const nextModel = buildDocument3DModel(
      documentModel,
      previewFrameId,
      buildOpts,
      compositeOverride,
    )
    const targetPixels =
      compositeOverride ?? compositeDocument(documentModel, previewFrameId)
    const nextStats = inspectModelGeometryStats(nextModel, targetPixels)
    setStats(nextStats)

    const scene = sceneRef.current
    if (!scene) {
      disposeObject3D(nextModel)
      return
    }

    if (modelGroupRef.current) {
      scene.remove(modelGroupRef.current)
      disposeObject3D(modelGroupRef.current)
    }

    scene.add(nextModel)
    modelGroupRef.current = nextModel

    _scratchBox.setFromObject(nextModel)
    const hasGeometry = !_scratchBox.isEmpty() && nextStats.triangleCount > 0

    if (contactShadowRef.current) {
      contactShadowRef.current.visible = hasGeometry
    }
    if (shadowFloorRef.current) {
      shadowFloorRef.current.visible = hasGeometry
    }

    if (hasGeometry) {
      _scratchBox.getCenter(_scratchCenter)
      _scratchBox.getSize(_scratchSize)
      _scratchBox.getBoundingSphere(_scratchSphere)
      const nextRadius = Math.max(0.35, _scratchSphere.radius)
      const prevBounds = boundsRef.current
      const centerShift = prevBounds.center.distanceTo(_scratchCenter)
      const radiusRatioDiff =
        Math.abs(prevBounds.radius - nextRadius) / Math.max(0.35, prevBounds.radius)

      prevBounds.center.copy(_scratchCenter)
      prevBounds.size.copy(_scratchSize)
      prevBounds.minY = _scratchBox.min.y
      prevBounds.radius = nextRadius

      // Keep directional lighting rig and ground elements centered on active artwork bounds
      if (keyLightRef.current) {
        keyLightRef.current.position.copy(_scratchCenter).add(KEY_LIGHT_OFFSET)
        keyLightRef.current.target.position.copy(_scratchCenter)
        keyLightRef.current.target.updateMatrixWorld()
      }
      if (fillLightRef.current) {
        fillLightRef.current.position.copy(_scratchCenter).add(FILL_LIGHT_OFFSET)
      }
      if (rimLightRef.current) {
        rimLightRef.current.position.copy(_scratchCenter).add(RIM_LIGHT_OFFSET)
      }

      const groundY = _scratchBox.min.y - 0.03
      if (shadowFloorRef.current) {
        shadowFloorRef.current.position.set(_scratchCenter.x, groundY + 0.004, _scratchCenter.z)
      }
      if (contactShadowRef.current) {
        contactShadowRef.current.position.set(_scratchCenter.x, groundY, _scratchCenter.z)
        contactShadowRef.current.scale.set(
          Math.max(1.2, _scratchSize.x * 1.48),
          Math.max(1.2, _scratchSize.z * 1.48 + 0.55),
          1,
        )
      }
      if (gridHelperRef.current) {
        gridHelperRef.current.position.set(_scratchCenter.x, groundY - 0.008, _scratchCenter.z)
      }

      if (!hasFramedOnceRef.current || (!userHasOrbitedRef.current && (centerShift > 0.25 || radiusRatioDiff > 0.2))) {
        hasFramedOnceRef.current = true
        applyCameraPreset(cameraPresetRef.current, true)
      }
    }

    requestRender()
    // Note: roughness, metalness, and wireframe are synced separately without geometry rebuild
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentModel, previewFrameId, composite, generationOptions, applyCameraPreset, requestRender])

  // Re-trigger render/resize cleanly when toggling between split & 3d views
  useEffect(() => {
    const container = stageRef.current
    const renderer = rendererRef.current
    const persp = perspCameraRef.current
    const ortho = orthoCameraRef.current
    if (!container || !renderer || !persp || !ortho) return
    const w = Math.max(160, container.clientWidth)
    const h = Math.max(160, container.clientHeight)
    const nextAspect = w / h
    persp.aspect = nextAspect
    persp.updateProjectionMatrix()
    const halfH = Math.abs(ortho.top - ortho.bottom) * 0.5 || 2.8
    ortho.left = -halfH * nextAspect
    ortho.right = halfH * nextAspect
    ortho.updateProjectionMatrix()
    renderer.setSize(w, h)
    if (!userHasOrbitedRef.current && hasFramedOnceRef.current) {
      applyCameraPreset(cameraPresetRef.current, true)
    } else {
      requestRender()
    }
  }, [activeView, applyCameraPreset, requestRender])

  const handleResetView = () => {
    userHasOrbitedRef.current = false
    applyCameraPreset('hero', false)
  }

  const handleSelectCameraPreset = (preset: CameraPreset) => {
    userHasOrbitedRef.current = false
    applyCameraPreset(preset, false)
  }

  const handleExportClick = async () => {
    if (isExporting) return
    try {
      setIsExporting(true)
      if (onExportGlb) {
        await onExportGlb()
      } else {
        const blob = await exportDocumentToGlb(
          documentModel,
          previewFrameId,
          exportGenerationOptions,
          previewFrameId === documentModel.activeFrameId ? composite : undefined,
        )
        downloadBlob(blob, exportFilename(title, 'glb', '-3d'))
      }
    } catch (err) {
      console.error('Failed to export 3D GLB model:', err)
    } finally {
      setIsExporting(false)
    }
  }

  const applyFinishPreset = (finish: ThreeDMaterialFinish) => {
    const preset = THREE_FINISH_PRESETS[finish]
    onChangeThreeDSettings({
      ...threeDSettings,
      finish,
      roughness: preset.roughness,
      metalness: preset.metalness,
    })
  }

  const updateBevelSettings = (patch: Partial<BevelSettings>) => {
    const nextBevel: BevelSettings = {
      ...activeBevel,
      ...patch,
    }
    onChangeThreeDSettings({
      ...threeDSettings,
      bevel: nextBevel.enabled,
      bevelSettings: nextBevel,
    })
  }

  const handleSelectBevelPresetLevel = (preset: BevelLevelPreset) => {
    if (preset === 'custom') {
      setBevelAdvancedOpen(true)
    }
    const levels = buildLevelsForPreset(
      preset,
      activeBevel.profile,
      activeBevel.transition,
      activeBevel.segments,
    )
    const suggestedWidth =
      preset === 'single'
        ? Math.min(activeBevel.width, 0.5)
        : preset === 'double'
          ? Math.max(activeBevel.width, 0.68)
          : Math.max(activeBevel.width, 0.92)
    updateBevelSettings({
      levelPreset: preset,
      levelCount: levels.length,
      width: suggestedWidth,
      levels,
    })
  }

  const handleSelectBevelProfile = (profile: BevelProfile) => {
    if (profile === 'custom') {
      setBevelAdvancedOpen(true)
    }
    const nextLevels = activeBevel.levels.map((lvl) => ({
      ...lvl,
      profile,
    }))
    updateBevelSettings({
      profile,
      levels: nextLevels,
    })
  }

  const handleSelectBevelMode = (mode: BevelMode) => {
    const nextSegments =
      mode === 'smooth' ? Math.max(4, activeBevel.segments) : Math.min(3, Math.max(1, activeBevel.segments))
    const nextLevels = activeBevel.levels.map((lvl) => ({
      ...lvl,
      segments: nextSegments,
    }))
    updateBevelSettings({
      mode,
      segments: nextSegments,
      levels: nextLevels,
    })
  }

  const handleUpdateSingleLevel = (index: number, patch: Partial<BevelLevelConfig>) => {
    const nextLevels = activeBevel.levels.map((lvl, idx) =>
      idx === index ? { ...lvl, ...patch } : lvl,
    )
    updateBevelSettings({
      levelPreset: 'custom',
      levelCount: nextLevels.length,
      levels: nextLevels,
    })
  }

  const handleAddCustomLevel = () => {
    if (activeBevel.levels.length >= 6) return
    const nextLevels: BevelLevelConfig[] = [
      ...activeBevel.levels,
      {
        id: `lvl-${activeBevel.levels.length + 1}`,
        width: 0.35,
        depth: 0.35,
        profile: activeBevel.profile,
        transition: activeBevel.transition,
        segments: activeBevel.segments,
      },
    ]
    updateBevelSettings({
      levelPreset: 'custom',
      levelCount: nextLevels.length,
      levels: nextLevels,
    })
  }

  const handleRemoveCustomLevel = (index: number) => {
    if (activeBevel.levels.length <= 1) return
    const nextLevels = activeBevel.levels.filter((_, idx) => idx !== index)
    updateBevelSettings({
      levelPreset: 'custom',
      levelCount: nextLevels.length,
      levels: nextLevels,
    })
  }

  const curvePoints: readonly BevelCurvePoint[] =
    activeBevel.customCurve && activeBevel.customCurve.length >= 2
      ? activeBevel.customCurve
      : CUSTOM_CURVE_TEMPLATES['double-lip']

  const updateCurvePointDepth = (index: number, nextDepth: number) => {
    if (index <= 0 || index >= curvePoints.length - 1) return
    const clamped = Math.max(0.02, Math.min(0.98, nextDepth))
    const nextCurve = curvePoints.map((pt, idx) =>
      idx === index ? { ...pt, depth: clamped } : pt,
    )
    updateBevelSettings({
      profile: 'custom',
      levels: activeBevel.levels.map((l) => ({ ...l, profile: 'custom' })),
      customCurve: nextCurve,
    })
  }

  const handleCurveSvgPointerMove = (clientY: number) => {
    if (draggingCurveIndex === null || !curveSvgRef.current) return
    const rect = curveSvgRef.current.getBoundingClientRect()
    if (rect.height <= 4) return
    const normY = 1 - (clientY - rect.top - 6) / Math.max(10, rect.height - 12)
    updateCurvePointDepth(draggingCurveIndex, normY)
  }

  const supportsBevel =
    effectiveGenerator === 'extruded' ||
    effectiveGenerator === 'layered' ||
    effectiveGenerator === 'voxels'

  const editableLayerEntries = useMemo(() => {
    const idsTopToBottom = [...getAllLayerIdsBottomToTop(documentModel)].reverse()
    const list: { readonly id: Id; readonly name: string; readonly isGroup: boolean }[] = []
    for (const id of idsTopToBottom) {
      const layer = documentModel.layers[id]
      if (!layer || !layer.visible || layer.opacity <= 0) continue
      if (layer.croppingMask || layer.clippingMask) continue
      list.push({ id, name: layer.name, isGroup: layer.kind === 'group' })
    }
    return list
  }, [documentModel])

  const updateLayerRoleConfig = (layerId: Id, patch: Partial<Layer3DRoleConfig>) => {
    const prevMap = threeDSettings.layerRoles ?? {}
    const current: Layer3DRoleConfig = prevMap[layerId] ?? { role: 'inherit' }
    const nextCfg: Layer3DRoleConfig = { ...current, ...patch }
    const normalized = normalizeLayerRoles({
      ...prevMap,
      [layerId]: nextCfg,
    })
    if (normalized) {
      onChangeThreeDSettings({ ...threeDSettings, layerRoles: normalized })
    } else {
      const { layerRoles: _omitted, ...rest } = threeDSettings
      onChangeThreeDSettings(rest)
    }
  }

  return (
    <section
      className="three-preview-pane"
      data-testid="three-preview-pane"
      aria-label={t('three.previewAria')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="three-stage-wrap">
        <div
          ref={stageRef}
          className="three-stage"
          data-testid="three-webgl-stage"
        />

        {webglUnavailable ? (
          <div className="three-overlay-message bevel-panel" data-testid="three-webgl-fallback">
            <p>{t('three.webglUnavailable')}</p>
          </div>
        ) : stats.triangleCount === 0 ? (
          <div className="three-overlay-message bevel-panel" data-testid="three-empty-hint">
            <p>{t('three.emptyCanvas')}</p>
          </div>
        ) : null}

        <div className="three-top-overlay">
          <div className="three-stats-badge bevel-panel tabular" data-testid="three-preview-stats">
            {t('three.statsSummary', {
              w: width,
              h: height,
              tris: stats.triangleCount,
            })}
          </div>

          <div className="three-action-strip bevel-panel">
            <button
              type="button"
              className="mini-button"
              data-testid="three-reset-view"
              onClick={handleResetView}
            >
              <Icon name="fit-view" />
              <span>{t('three.resetView')}</span>
            </button>
            <button
              type="button"
              className={`mini-button ${cameraMode === 'orthographic' ? 'active' : ''}`}
              data-testid="three-camera-toggle"
              onClick={() =>
                setCameraMode((prev) => (prev === 'perspective' ? 'orthographic' : 'perspective'))
              }
            >
              {cameraMode === 'orthographic' ? t('three.cameraOrtho') : t('three.cameraPersp')}
            </button>
            <button
              type="button"
              className={`mini-button ${autoRotate ? 'active' : ''}`}
              data-testid="three-autorotate-toggle"
              onClick={() => setAutoRotate((v) => !v)}
            >
              <Icon name="rotate-cw" />
              <span>{t('three.autoRotate')}</span>
            </button>
            {frameCount > 1 ? (
              <button
                type="button"
                className={`mini-button ${playingFrames ? 'active' : ''}`}
                data-testid="three-play-frames"
                onClick={() => setPlayingFrames((v) => !v)}
              >
                <Icon name={playingFrames ? 'pause' : 'play'} />
                <span>{playingFrames ? t('three.pauseFrames') : t('three.playFrames')}</span>
              </button>
            ) : null}
            <button
              type="button"
              className={`mini-button ${showGrid ? 'active' : ''}`}
              data-testid="three-grid-toggle"
              onClick={() => setShowGrid((v) => !v)}
            >
              <Icon name="grid" />
              <span>{t('three.grid')}</span>
            </button>
            <button
              type="button"
              className={`mini-button ${wireframe ? 'active' : ''}`}
              data-testid="three-wireframe-toggle"
              onClick={() => setWireframe((v) => !v)}
            >
              <Icon name="polygon" />
              <span>{t('three.wireframe')}</span>
            </button>
            <button
              type="button"
              className="mini-button button-accent"
              data-testid="three-export-glb"
              disabled={isExporting}
              onClick={() => void handleExportClick()}
            >
              <Icon name="export" />
              <span>{isExporting ? t('three.exporting') : t('three.exportGlb')}</span>
            </button>
            <button
              type="button"
              className={`mini-button ${controlsOpen ? 'active' : ''}`}
              data-testid="three-controls-toggle"
              aria-expanded={controlsOpen}
              onClick={() => setControlsOpen((v) => !v)}
            >
              <Icon name="sliders" />
              <span>{t('three.toggleControls')}</span>
            </button>
          </div>
        </div>
      </div>

      {controlsOpen ? (
        <div className="three-control-dock bevel-panel" data-testid="three-control-dock">
          <div className="three-control-row">
            <div className="three-control-group">
              <span className="three-control-label">{t('three.modeLabel')}</span>
              <div className="three-segmented">
                {THREE_GENERATORS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    data-testid={`three-mode-${g}`}
                    className={`mini-button ${effectiveGenerator === g ? 'active' : ''}`}
                    onClick={() => onChangeThreeDSettings(syncSettingsWithGenerator(threeDSettings, g))}
                  >
                    {g === 'extruded'
                      ? t('three.mode.extruded')
                      : g === 'inflate'
                        ? t('three.mode.inflate')
                        : g === 'lathe'
                          ? t('three.mode.lathe')
                          : g === 'layered'
                            ? t('three.mode.layered')
                            : t('three.mode.voxels')}
                  </button>
                ))}
              </div>
            </div>

            <div className="three-control-group">
              <span className="three-control-label">{t('three.angleLabel')}</span>
              <div className="three-segmented">
                {CAMERA_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`three-angle-${preset}`}
                    className={`mini-button ${cameraPreset === preset ? 'active' : ''}`}
                    onClick={() => handleSelectCameraPreset(preset)}
                  >
                    {preset === 'hero'
                      ? t('three.angle.hero')
                      : preset === 'front'
                        ? t('three.angle.front')
                        : preset === 'side'
                          ? t('three.angle.side')
                          : t('three.angle.top')}
                  </button>
                ))}
              </div>
            </div>

            <label className="three-slider-group">
              <span className="three-control-label">
                {t('three.depthLabel')}{' '}
                <strong className="tabular">{threeDSettings.extrusionDepth.toFixed(1)}×</strong>
              </span>
              <input
                type="range"
                data-testid="three-depth-slider"
                min={0.2}
                max={6.0}
                step={0.1}
                value={threeDSettings.extrusionDepth}
                onChange={(e) =>
                  onChangeThreeDSettings({
                    ...threeDSettings,
                    extrusionDepth: parseFloat(e.target.value),
                  })
                }
              />
            </label>

            {effectiveGenerator === 'layered' ? (
              <label className="three-slider-group">
                <span className="three-control-label">
                  {t('three.layerSpacingLabel')}{' '}
                  <strong className="tabular">{threeDSettings.layerSpacing.toFixed(1)}×</strong>
                </span>
                <input
                  type="range"
                  data-testid="three-layer-spacing-slider"
                  min={0.1}
                  max={3.0}
                  step={0.1}
                  value={threeDSettings.layerSpacing}
                  onChange={(e) =>
                    onChangeThreeDSettings({
                      ...threeDSettings,
                      layerSpacing: parseFloat(e.target.value),
                    })
                  }
                />
              </label>
            ) : null}

            {effectiveGenerator === 'inflate' ? (
              <>
                <div className="three-control-group">
                  <span className="three-control-label">{t('three.inflateCurveLabel')}</span>
                  <div className="three-segmented">
                    {INFLATE_CURVES.map((curve) => (
                      <button
                        key={curve}
                        type="button"
                        data-testid={`three-inflate-curve-${curve}`}
                        className={`mini-button ${(threeDSettings.inflateCurve ?? 'sphere') === curve ? 'active' : ''}`}
                        onClick={() =>
                          onChangeThreeDSettings({
                            ...threeDSettings,
                            inflateCurve: curve,
                          })
                        }
                      >
                        {curve === 'sphere'
                          ? t('three.inflateCurve.sphere')
                          : curve === 'pillow'
                            ? t('three.inflateCurve.pillow')
                            : t('three.inflateCurve.dome')}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="three-slider-group">
                  <span className="three-control-label">
                    {t('three.inflateSmoothnessLabel')}{' '}
                    <strong className="tabular">
                      {Math.round((threeDSettings.inflateSmoothness ?? 0.35) * 100)}%
                    </strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-inflate-smoothness"
                    min={0}
                    max={1}
                    step={0.05}
                    value={threeDSettings.inflateSmoothness ?? 0.35}
                    onChange={(e) =>
                      onChangeThreeDSettings({
                        ...threeDSettings,
                        inflateSmoothness: parseFloat(e.target.value),
                      })
                    }
                  />
                </label>

                <label className="three-check-label">
                  <input
                    type="checkbox"
                    data-testid="three-inflate-both-sides"
                    checked={threeDSettings.inflateBothSides !== false}
                    onChange={(e) =>
                      onChangeThreeDSettings({
                        ...threeDSettings,
                        inflateBothSides: e.target.checked,
                      })
                    }
                  />
                  <span>{t('three.inflateBothSides')}</span>
                </label>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.backFaceLabel')}</span>
                  <div className="three-segmented">
                    {(['mirror', 'solid-edge'] as const satisfies readonly ThreeDBackFaceMode[]).map(
                      (bf) => (
                        <button
                          key={bf}
                          type="button"
                          data-testid={`three-backface-${bf}`}
                          className={`mini-button ${(threeDSettings.backFaceMode ?? 'mirror') === bf ? 'active' : ''}`}
                          onClick={() =>
                            onChangeThreeDSettings({
                              ...threeDSettings,
                              backFaceMode: bf,
                            })
                          }
                        >
                          {bf === 'mirror'
                            ? t('three.backFace.mirror')
                            : t('three.backFace.solidEdge')}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </>
            ) : null}

            {effectiveGenerator === 'lathe' ? (
              <>
                <label className="three-slider-group">
                  <span className="three-control-label">
                    {t('three.latheSegmentsLabel')}{' '}
                    <strong className="tabular">{threeDSettings.latheSegments ?? 24}</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-lathe-segments"
                    min={6}
                    max={48}
                    step={2}
                    value={threeDSettings.latheSegments ?? 24}
                    onChange={(e) =>
                      onChangeThreeDSettings({
                        ...threeDSettings,
                        latheSegments: parseInt(e.target.value, 10),
                      })
                    }
                  />
                </label>

                <label className="three-slider-group">
                  <span className="three-control-label">
                    {t('three.latheAxisLabel')}{' '}
                    <strong className="tabular">
                      {(threeDSettings.latheAxisX ?? width * 0.5).toFixed(1)}
                    </strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-lathe-axis-slider"
                    min={0.5}
                    max={Math.max(1, width - 0.5)}
                    step={0.5}
                    value={threeDSettings.latheAxisX ?? width * 0.5}
                    onChange={(e) =>
                      onChangeThreeDSettings({
                        ...threeDSettings,
                        latheAxisX: parseFloat(e.target.value),
                      })
                    }
                  />
                </label>

                <div className="three-segmented">
                  <button
                    type="button"
                    className={`mini-button ${threeDSettings.latheAxisX === null || threeDSettings.latheAxisX === undefined ? 'active' : ''}`}
                    data-testid="three-lathe-axis-center"
                    onClick={() =>
                      onChangeThreeDSettings({
                        ...threeDSettings,
                        latheAxisX: null,
                      })
                    }
                  >
                    {t('three.latheAxisCenter')}
                  </button>
                  {symmetryAxisX !== null && symmetryAxisX !== undefined ? (
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="three-lathe-axis-mirror"
                      onClick={() =>
                        onChangeThreeDSettings({
                          ...threeDSettings,
                          latheAxisX: Math.max(0.5, Math.min(width - 0.5, symmetryAxisX)),
                        })
                      }
                    >
                      {t('three.latheAxisMirror')}
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}

            <div className="three-control-group">
              <span className="three-control-label">{t('three.finishLabel')}</span>
              <div className="three-segmented">
                {THREE_FINISHES.map((finish) => (
                  <button
                    key={finish}
                    type="button"
                    data-testid={`three-finish-${finish}`}
                    className={`mini-button ${threeDSettings.finish === finish ? 'active' : ''}`}
                    onClick={() => applyFinishPreset(finish)}
                  >
                    {finish === 'matte'
                      ? t('three.finish.matte')
                      : finish === 'satin'
                        ? t('three.finish.satin')
                        : finish === 'gloss'
                          ? t('three.finish.gloss')
                          : t('three.finish.metallic')}
                  </button>
                ))}
              </div>
            </div>

            <div className="three-check-group">
              {supportsBevel ? (
                <label className="three-check-label">
                  <input
                    type="checkbox"
                    data-testid="three-bevel-toggle"
                    checked={threeDSettings.bevel && activeBevel.enabled}
                    onChange={(e) =>
                      updateBevelSettings({
                        enabled: e.target.checked,
                      })
                    }
                  />
                  <span>{t('three.bevel')}</span>
                </label>
              ) : null}

              <label className="three-check-label">
                <input
                  type="checkbox"
                  data-testid="three-exclude-base-toggle"
                  checked={Boolean(threeDSettings.excludePaperBackground)}
                  onChange={(e) =>
                    onChangeThreeDSettings({
                      ...threeDSettings,
                      excludePaperBackground: e.target.checked,
                    })
                  }
                />
                <span>{t('three.excludeBase')}</span>
              </label>

              {editableLayerEntries.length > 0 ? (
                <button
                  type="button"
                  data-testid="three-roles-toggle"
                  aria-expanded={rolesOpen}
                  className={`mini-button ${rolesOpen || threeDSettings.layerRoles ? 'active' : ''}`}
                  onClick={() => setRolesOpen((v) => !v)}
                >
                  <Icon name="tiles" />
                  <span>{t('three.rolesToggle')}</span>
                </button>
              ) : null}
            </div>
          </div>

          {rolesOpen && editableLayerEntries.length > 0 ? (
            <div className="three-roles-panel" data-testid="three-roles-panel">
              <div className="three-control-row">
                <span className="three-control-label">{t('three.rolesLabel')}</span>
              </div>
              <div className="three-roles-list">
                {editableLayerEntries.map((entry) => {
                  const cfg: Layer3DRoleConfig = threeDSettings.layerRoles?.[entry.id] ?? {
                    role: 'inherit',
                  }
                  return (
                    <div
                      key={entry.id}
                      className="three-role-row"
                      data-testid={`three-role-row-${entry.id}`}
                    >
                      <span className="three-role-name" title={entry.name}>
                        {entry.isGroup ? `[${entry.name}]` : entry.name}
                      </span>
                      <select
                        aria-label={entry.name}
                        data-testid={`three-role-select-${entry.id}`}
                        value={cfg.role}
                        onChange={(e) =>
                          updateLayerRoleConfig(entry.id, {
                            role: e.target.value as ThreeDLayerRole,
                          })
                        }
                      >
                        <option value="inherit">{t('three.role.inherit')}</option>
                        <option value="surface-detail">{t('three.role.surfaceDetail')}</option>
                        <option value="part">{t('three.role.part')}</option>
                        <option value="exclude">{t('three.role.exclude')}</option>
                      </select>
                      {cfg.role === 'part' ? (
                        <>
                          <label className="three-bevel-mini-field">
                            <span>{t('three.roleOffsetLabel')}</span>
                            <input
                              type="range"
                              data-testid={`three-role-zoffset-${entry.id}`}
                              min={-2.0}
                              max={2.0}
                              step={0.1}
                              value={cfg.zOffset ?? 0}
                              onChange={(e) =>
                                updateLayerRoleConfig(entry.id, {
                                  zOffset: parseFloat(e.target.value),
                                })
                              }
                            />
                          </label>
                          <label className="three-bevel-mini-field">
                            <span>{t('three.roleScaleLabel')}</span>
                            <input
                              type="range"
                              data-testid={`three-role-depthscale-${entry.id}`}
                              min={0.3}
                              max={2.2}
                              step={0.1}
                              value={cfg.depthScale ?? 1}
                              onChange={(e) =>
                                updateLayerRoleConfig(entry.id, {
                                  depthScale: parseFloat(e.target.value),
                                })
                              }
                            />
                          </label>
                        </>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          {supportsBevel && threeDSettings.bevel && activeBevel.enabled ? (
            <div className="three-bevel-controls" data-testid="three-bevel-controls">
              <div className="three-control-row">
                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelModeLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_MODES.map((bm) => (
                      <button
                        key={bm}
                        type="button"
                        data-testid={`three-bevel-mode-${bm}`}
                        className={`mini-button ${activeBevel.mode === bm ? 'active' : ''}`}
                        onClick={() => handleSelectBevelMode(bm)}
                      >
                        {bm === 'pixel' ? t('three.bevelMode.pixel') : t('three.bevelMode.smooth')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelLevelsLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_LEVEL_PRESETS.map((lp) => (
                      <button
                        key={lp}
                        type="button"
                        data-testid={`three-bevel-level-${lp}`}
                        className={`mini-button ${activeBevel.levelPreset === lp ? 'active' : ''}`}
                        onClick={() => handleSelectBevelPresetLevel(lp)}
                      >
                        {lp === 'single'
                          ? t('three.bevelLevel.single')
                          : lp === 'double'
                            ? t('three.bevelLevel.double')
                            : lp === 'triple'
                              ? t('three.bevelLevel.triple')
                              : t('three.bevelLevel.custom')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelProfileLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_PROFILES.map((bp) => (
                      <button
                        key={bp}
                        type="button"
                        data-testid={`three-bevel-profile-${bp}`}
                        className={`mini-button ${activeBevel.profile === bp ? 'active' : ''}`}
                        onClick={() => handleSelectBevelProfile(bp)}
                      >
                        {bp === 'chamfer'
                          ? t('three.bevelProfile.chamfer')
                          : bp === 'rounded'
                            ? t('three.bevelProfile.rounded')
                            : bp === 'concave'
                              ? t('three.bevelProfile.concave')
                              : bp === 'convex'
                                ? t('three.bevelProfile.convex')
                                : t('three.bevelProfile.custom')}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="three-slider-group">
                  <span className="three-control-label">
                    {t('three.bevelWidthLabel')}{' '}
                    <strong className="tabular">{activeBevel.width.toFixed(2)}px</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-bevel-width-slider"
                    min={0.08}
                    max={1.8}
                    step={0.02}
                    value={activeBevel.width}
                    onChange={(e) =>
                      updateBevelSettings({
                        width: parseFloat(e.target.value),
                      })
                    }
                  />
                </label>

                <label className="three-slider-group">
                  <span className="three-control-label">
                    {t('three.bevelDepthLabel')}{' '}
                    <strong className="tabular">{Math.round(activeBevel.depth * 100)}%</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-bevel-depth-slider"
                    min={0.08}
                    max={0.85}
                    step={0.02}
                    value={activeBevel.depth}
                    onChange={(e) =>
                      updateBevelSettings({
                        depth: parseFloat(e.target.value),
                      })
                    }
                  />
                </label>

                <label className="three-slider-group">
                  <span className="three-control-label">
                    {t('three.bevelSegmentsLabel')}{' '}
                    <strong className="tabular">{activeBevel.segments}</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-bevel-segments-slider"
                    min={1}
                    max={12}
                    step={1}
                    value={activeBevel.segments}
                    onChange={(e) => {
                      const segs = parseInt(e.target.value, 10)
                      updateBevelSettings({
                        segments: segs,
                        levels: activeBevel.levels.map((l) => ({ ...l, segments: segs })),
                      })
                    }}
                  />
                </label>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelQualityLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_QUALITIES.map((q) => (
                      <button
                        key={q}
                        type="button"
                        data-testid={`three-bevel-quality-${q}`}
                        className={`mini-button ${activeBevel.previewQuality === q ? 'active' : ''}`}
                        onClick={() => updateBevelSettings({ previewQuality: q })}
                      >
                        {q === 'draft'
                          ? t('three.bevelQuality.draft')
                          : q === 'balanced'
                            ? t('three.bevelQuality.balanced')
                            : t('three.bevelQuality.high')}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="three-bevel-advanced-toggle"
                  className={`mini-button ${bevelAdvancedOpen ? 'active' : ''}`}
                  aria-expanded={bevelAdvancedOpen}
                  onClick={() => setBevelAdvancedOpen((v) => !v)}
                >
                  <Icon name="sliders" />
                  <span>{t('three.bevelCustomize')}</span>
                </button>
              </div>

              {bevelAdvancedOpen ? (
                <div className="three-bevel-advanced" data-testid="three-bevel-advanced-panel">
                  <div className="three-bevel-presets-row">
                    <span className="three-control-label">{t('three.bevelPresetsLabel')}</span>
                    <div className="three-segmented">
                      {BEVEL_QUICK_PRESET_IDS.map((pid) => (
                        <button
                          key={pid}
                          type="button"
                          data-testid={`three-bevel-preset-${pid}`}
                          className="mini-button"
                          onClick={() => updateBevelSettings({ ...BEVEL_QUICK_PRESETS[pid] })}
                        >
                          {pid === 'crisp-pixel'
                            ? t('three.bevelPreset.crispPixel')
                            : pid === 'stepped-coin'
                              ? t('three.bevelPreset.steppedCoin')
                              : pid === 'rounded-pill'
                                ? t('three.bevelPreset.roundedPill')
                                : pid === 'coved-frame'
                                  ? t('three.bevelPreset.covedFrame')
                                  : t('three.bevelPreset.tripleCrown')}
                        </button>
                      ))}
                    </div>

                    {activeBevel.levels.length < 6 ? (
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="three-bevel-add-level"
                        onClick={handleAddCustomLevel}
                      >
                        {t('three.bevelAddLevel')}
                      </button>
                    ) : null}
                  </div>

                  <div className="three-bevel-levels-grid">
                    {activeBevel.levels.map((lvl, idx) => (
                      <div
                        key={lvl.id ?? `lvl-${idx}`}
                        className="three-bevel-level-card"
                        data-testid={`three-bevel-level-row-${idx}`}
                      >
                        <strong className="three-bevel-level-badge tabular">
                          {t('three.bevelLevelItem', { index: idx + 1 })}
                        </strong>

                        <label className="three-bevel-mini-field">
                          <span>{t('three.bevelWidthLabel')}</span>
                          <input
                            type="range"
                            data-testid={`three-bevel-lvl-width-${idx}`}
                            min={0.1}
                            max={1.5}
                            step={0.05}
                            value={lvl.width}
                            onChange={(e) =>
                              handleUpdateSingleLevel(idx, { width: parseFloat(e.target.value) })
                            }
                          />
                        </label>

                        <label className="three-bevel-mini-field">
                          <span>{t('three.bevelDepthLabel')}</span>
                          <input
                            type="range"
                            data-testid={`three-bevel-lvl-depth-${idx}`}
                            min={0.1}
                            max={1.5}
                            step={0.05}
                            value={lvl.depth}
                            onChange={(e) =>
                              handleUpdateSingleLevel(idx, { depth: parseFloat(e.target.value) })
                            }
                          />
                        </label>

                        <select
                          aria-label={t('three.bevelProfileLabel')}
                          data-testid={`three-bevel-lvl-profile-${idx}`}
                          value={lvl.profile}
                          onChange={(e) =>
                            handleUpdateSingleLevel(idx, {
                              profile: e.target.value as BevelProfile,
                            })
                          }
                        >
                          {BEVEL_PROFILES.map((bp) => (
                            <option key={bp} value={bp}>
                              {bp === 'chamfer'
                                ? t('three.bevelProfile.chamfer')
                                : bp === 'rounded'
                                  ? t('three.bevelProfile.rounded')
                                  : bp === 'concave'
                                    ? t('three.bevelProfile.concave')
                                    : bp === 'convex'
                                      ? t('three.bevelProfile.convex')
                                      : t('three.bevelProfile.custom')}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={t('three.bevelTransitionLabel')}
                          data-testid={`three-bevel-lvl-transition-${idx}`}
                          value={lvl.transition}
                          onChange={(e) =>
                            handleUpdateSingleLevel(idx, {
                              transition: e.target.value as BevelTransitionShape,
                            })
                          }
                        >
                          {BEVEL_TRANSITIONS.map((tr) => (
                            <option key={tr} value={tr}>
                              {tr === 'linear'
                                ? t('three.bevelTransition.linear')
                                : tr === 'ease-in'
                                  ? t('three.bevelTransition.easeIn')
                                  : tr === 'ease-out'
                                    ? t('three.bevelTransition.easeOut')
                                    : tr === 'ease-in-out'
                                      ? t('three.bevelTransition.easeInOut')
                                      : t('three.bevelTransition.step')}
                            </option>
                          ))}
                        </select>

                        {activeBevel.levels.length > 1 ? (
                          <button
                            type="button"
                            className="mini-button"
                            data-testid={`three-bevel-lvl-remove-${idx}`}
                            aria-label={t('three.bevelRemoveLevel')}
                            onClick={() => handleRemoveCustomLevel(idx)}
                          >
                            <Icon name="close" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {(activeBevel.profile === 'custom' ||
                    activeBevel.levels.some((l) => l.profile === 'custom')) ? (
                    <div className="three-bevel-curve-editor" data-testid="three-bevel-curve-editor">
                      <div className="three-bevel-curve-head">
                        <span className="three-control-label">{t('three.bevelCustomCurveLabel')}</span>
                        <div className="three-segmented">
                          {(
                            [
                              ['s-curve', t('three.bevelCurveSCurve')],
                              ['double-lip', t('three.bevelCurveDoubleLip')],
                              ['ridge', t('three.bevelCurveRidge')],
                              ['scoop', t('three.bevelCurveScoop')],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              className="mini-button"
                              data-testid={`three-bevel-curve-tpl-${key}`}
                              onClick={() =>
                                updateBevelSettings({
                                  customCurve: CUSTOM_CURVE_TEMPLATES[key].map((p) => ({ ...p })),
                                })
                              }
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="three-bevel-curve-body">
                        <svg
                          ref={curveSvgRef}
                          viewBox="0 0 120 56"
                          className="three-bevel-curve-svg"
                          data-testid="three-bevel-custom-svg"
                          onPointerMove={(e) => handleCurveSvgPointerMove(e.clientY)}
                          onPointerUp={() => setDraggingCurveIndex(null)}
                          onPointerLeave={() => setDraggingCurveIndex(null)}
                        >
                          <rect x={8} y={6} width={104} height={44} fill="none" stroke="currentColor" strokeOpacity={0.2} />
                          <polyline
                            fill="none"
                            stroke="var(--accent, #5ea1ff)"
                            strokeWidth={2}
                            points={curvePoints
                              .map((pt) => `${8 + pt.t * 104},${50 - pt.depth * 44}`)
                              .join(' ')}
                          />
                          {curvePoints.map((pt, idx) => (
                            <circle
                              key={idx}
                              cx={8 + pt.t * 104}
                              cy={50 - pt.depth * 44}
                              r={idx === 0 || idx === curvePoints.length - 1 ? 3 : 4}
                              fill={idx === draggingCurveIndex ? '#ffffff' : 'var(--accent, #5ea1ff)'}
                              style={{ cursor: idx === 0 || idx === curvePoints.length - 1 ? 'default' : 'ns-resize' }}
                              onPointerDown={() => {
                                if (idx > 0 && idx < curvePoints.length - 1) {
                                  setDraggingCurveIndex(idx)
                                }
                              }}
                            />
                          ))}
                        </svg>
                        <div className="three-bevel-curve-sliders">
                          {curvePoints.slice(1, -1).map((pt, relIdx) => {
                            const realIdx = relIdx + 1
                            return (
                              <label key={realIdx} className="three-bevel-mini-field">
                                <span className="tabular">{Math.round(pt.t * 100)}%</span>
                                <input
                                  type="range"
                                  data-testid={`three-bevel-curve-pt-${realIdx}`}
                                  min={0.05}
                                  max={0.95}
                                  step={0.05}
                                  value={pt.depth}
                                  onChange={(e) =>
                                    updateCurvePointDepth(realIdx, parseFloat(e.target.value))
                                  }
                                />
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
