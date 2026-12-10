import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  DEFAULT_GRID_CONFIG,
  VOLUMETRIC_FACE_IDS,
  type GridConfig,
  type Project3DSettings,
  type ProjectDocument,
  type ThreeDMaterialFinish,
  type VolumetricFaceId,
} from '@pxlb/document'
import { meshVoxelModelGreedy } from '@pxlb/volumetric'
import { downloadBlob, exportFilename } from '../../export'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { THREE_FINISH_PRESETS } from '../../three/settings'
import {
  countPaintedPixelsInBuffer,
  rayNormalToVolumetricFaceId,
} from '../../volumetric/faceCanvasBridge'
import {
  buildThreeGroupFromDualPass,
  disposeVolumetricThreeGroup,
} from '../../volumetric/volumetricMeshAdapter'

export interface VolumetricPreviewStats {
  readonly meshCount: number
  readonly vertexCount: number
  readonly triangleCount: number
  readonly solidPixelCount: number
  readonly distinctColorCount: number
}

export interface ThreeCanvasViewportProps {
  readonly documentModel: ProjectDocument
  readonly title: string
  readonly activeView: '2d' | '3d'
  readonly threeDSettings: Project3DSettings
  readonly onChangeThreeDSettings: (
    next: Project3DSettings,
    options?: { readonly commit?: boolean; readonly label?: string },
  ) => void
  readonly onExportGlb?: () => Promise<void> | void
  readonly activeVolumetricFaceId?: VolumetricFaceId
  readonly onSelectVolumetricFace?: (faceId: VolumetricFaceId) => void
  readonly gridConfig?: GridConfig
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
    const rendererStr = [
      debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '') : '',
      String(gl.getParameter(gl.RENDERER) ?? ''),
    ]
      .filter(Boolean)
      .join(' ')
    const isSoftware = /SwiftShader|llvmpipe|Software Rasterizer/i.test(rendererStr)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { supported: true, isSoftware }
  } catch {
    return { supported: false, isSoftware: true }
  }
}

type CameraPreset = 'hero' | 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom'

const VOLUMETRIC_CAMERA_PRESETS: readonly CameraPreset[] = [
  'hero',
  'front',
  'back',
  'right',
  'left',
  'top',
  'bottom',
]

const FINISH_OPTIONS: readonly ThreeDMaterialFinish[] = ['matte', 'satin', 'gloss', 'metallic']

const CAMERA_PRESET_DIRS: Record<CameraPreset, THREE.Vector3> = {
  hero: new THREE.Vector3(0.58, 0.36, 0.73).normalize(),
  front: new THREE.Vector3(0.0, 0.05, 1.0).normalize(),
  right: new THREE.Vector3(1.0, 0.04, 0.0).normalize(),
  left: new THREE.Vector3(-1.0, 0.04, 0.0).normalize(),
  back: new THREE.Vector3(0.0, 0.08, -1.0).normalize(),
  top: new THREE.Vector3(0.0, 0.96, 0.28).normalize(),
  bottom: new THREE.Vector3(0.0, -0.96, 0.28).normalize(),
}

const KEY_LIGHT_OFFSET = new THREE.Vector3(-3.6, 6.2, 4.2)
const FILL_LIGHT_OFFSET = new THREE.Vector3(5.5, -0.8, 2.0)
const RIM_LIGHT_OFFSET = new THREE.Vector3(2.4, 3.8, -6.5)

const _scratchBox = new THREE.Box3()
const _scratchCenter = new THREE.Vector3()
const _scratchSize = new THREE.Vector3()
const _scratchSphere = new THREE.Sphere()
const _scratchPresetDir = new THREE.Vector3()
const _yAxis = new THREE.Vector3(0, 1, 0)
const _raycaster = new THREE.Raycaster()
const _pointerNdc = new THREE.Vector2()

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
  title,
  activeView,
  threeDSettings,
  onChangeThreeDSettings,
  onExportGlb,
  activeVolumetricFaceId = 'front',
  onSelectVolumetricFace,
  gridConfig,
}: ThreeCanvasViewportProps) {
  const t = useStudioText()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const volumetricData = documentModel.volumetric

  const [wireframe, setWireframe] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showAxes, setShowAxes] = useState(true)
  const [modelVisible, setModelVisible] = useState(true)
  const [modelYawQuarterTurns, setModelYawQuarterTurns] = useState(0)
  const [cameraMode, setCameraMode] = useState<'perspective' | 'orthographic'>('perspective')
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero')
  const [isExporting, setIsExporting] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [webglGeneration, setWebglGeneration] = useState(0)
  const [stats, setStats] = useState<VolumetricPreviewStats>({
    meshCount: 0,
    vertexCount: 0,
    triangleCount: 0,
    solidPixelCount: 0,
    distinctColorCount: 0,
  })

  const latestMaterialRef = useRef({
    roughness: threeDSettings.roughness,
    metalness: threeDSettings.metalness,
    wireframe,
  })
  latestMaterialRef.current = {
    roughness: threeDSettings.roughness,
    metalness: threeDSettings.metalness,
    wireframe,
  }

  const showAxesRef = useRef(showAxes)
  showAxesRef.current = showAxes
  const modelVisibleRef = useRef(modelVisible)
  modelVisibleRef.current = modelVisible
  const modelYawQuarterTurnsRef = useRef(modelYawQuarterTurns)
  modelYawQuarterTurnsRef.current = modelYawQuarterTurns
  const onSelectVolumetricFaceRef = useRef(onSelectVolumetricFace)
  onSelectVolumetricFaceRef.current = onSelectVolumetricFace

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
  const axesHelperRef = useRef<THREE.AxesHelper | null>(null)

  const isSoftwareRef = useRef(false)
  const autoRotateRef = useRef(autoRotate)
  autoRotateRef.current = autoRotate
  const showGridRef = useRef(showGrid)
  showGridRef.current = showGrid
  const rafIdRef = useRef<number | null>(null)
  const lastDrawMsRef = useRef(0)

  const boundsRef = useRef<BoundsSnapshot>({
    center: new THREE.Vector3(0, 0, 0),
    size: new THREE.Vector3(4, 4, 4),
    minY: -2,
    radius: 3.1,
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

      const yawRad = (modelYawQuarterTurnsRef.current * Math.PI) / 2
      const dir = _scratchPresetDir.copy(CAMERA_PRESET_DIRS[preset]).applyAxisAngle(_yAxis, yawRad)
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
    renderer.domElement.setAttribute('data-testid', 'three-webgl-canvas')
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    sceneRef.current = scene

    let pmremGenerator: THREE.PMREMGenerator | null = null
    let envTarget: THREE.WebGLRenderTarget | null = null
    let roomEnv: RoomEnvironment | null = null
    if (!probe.isSoftware) {
      try {
        pmremGenerator = new THREE.PMREMGenerator(renderer)
        roomEnv = new RoomEnvironment()
        envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
        scene.environment = envTarget.texture
        scene.environmentIntensity = 0.26
      } catch {
        // Fallback safely to direct scene lights
      }
    }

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

    const floorGeo = new THREE.PlaneGeometry(18, 18)
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.24 })
    const shadowFloor = new THREE.Mesh(floorGeo, floorMat)
    shadowFloor.rotation.x = -Math.PI / 2
    shadowFloor.position.y = -2.025
    shadowFloor.receiveShadow = !probe.isSoftware
    scene.add(shadowFloor)
    shadowFloorRef.current = shadowFloor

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

    const axesHelper = new THREE.AxesHelper(2.6)
    axesHelper.visible = showAxesRef.current
    scene.add(axesHelper)
    axesHelperRef.current = axesHelper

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

    let pointerDownX = 0
    let pointerDownY = 0
    let pointerDownButton = -1
    const onStagePointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX
      pointerDownY = e.clientY
      pointerDownButton = e.button
    }
    const onStagePointerUp = (e: PointerEvent) => {
      if (pointerDownButton !== 0) return
      pointerDownButton = -1
      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 5) return
      if (
        !onSelectVolumetricFaceRef.current ||
        !modelGroupRef.current ||
        !modelVisibleRef.current ||
        !activeCameraRef.current
      ) {
        return
      }
      const rect = renderer.domElement.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      _pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      _raycaster.setFromCamera(_pointerNdc, activeCameraRef.current)
      const hits = _raycaster.intersectObjects(modelGroupRef.current.children, true)
      const firstHit = hits.find((h) => h.face?.normal)
      if (!firstHit?.face?.normal) return
      const pickedFace = rayNormalToVolumetricFaceId(firstHit.face.normal)
      if (pickedFace) {
        onSelectVolumetricFaceRef.current(pickedFace)
      }
    }
    renderer.domElement.addEventListener('pointerdown', onStagePointerDown)
    renderer.domElement.addEventListener('pointerup', onStagePointerUp)

    const onContextLost = (e: Event) => {
      e.preventDefault()
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
    const onContextRestored = () => {
      setWebglGeneration((generation) => generation + 1)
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
      renderer.domElement.removeEventListener('pointerdown', onStagePointerDown)
      renderer.domElement.removeEventListener('pointerup', onStagePointerUp)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)
      controls.dispose()

      if (modelGroupRef.current) {
        scene.remove(modelGroupRef.current)
        disposeVolumetricThreeGroup(modelGroupRef.current)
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
      axesHelper.geometry.dispose()
      const axesMats = Array.isArray(axesHelper.material)
        ? axesHelper.material
        : [axesHelper.material]
      for (const am of axesMats) {
        am.dispose()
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
      axesHelperRef.current = null
      hasFramedOnceRef.current = false
    }
  }, [requestRender, webglGeneration])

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

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    controls.autoRotate = autoRotate
    requestRender()
  }, [autoRotate, requestRender])

  useEffect(() => {
    const grid = gridHelperRef.current
    if (!grid) return
    grid.visible = showGrid
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material]
    const isCustomTint =
      gridConfig !== undefined &&
      gridConfig.color.toLowerCase() !== DEFAULT_GRID_CONFIG.color.toLowerCase()
    const isCustomOpacity =
      gridConfig !== undefined && gridConfig.opacity !== DEFAULT_GRID_CONFIG.opacity
    for (const gm of mats) {
      if (gm instanceof THREE.LineBasicMaterial) {
        gm.color.set(isCustomTint && gridConfig ? gridConfig.color : '#ffffff')
        gm.opacity =
          isCustomOpacity && gridConfig
            ? Math.max(0.1, Math.min(0.95, gridConfig.opacity / 100))
            : 0.5
        gm.needsUpdate = true
      }
    }
    requestRender()
  }, [showGrid, gridConfig, requestRender])

  useEffect(() => {
    const axes = axesHelperRef.current
    if (!axes) return
    axes.visible = showAxes
    requestRender()
  }, [showAxes, requestRender])

  useEffect(() => {
    const group = modelGroupRef.current
    if (!group) return
    group.visible = modelVisible
    group.rotation.y = (modelYawQuarterTurns * Math.PI) / 2
    requestRender()
  }, [modelVisible, modelYawQuarterTurns, requestRender])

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

  // Rebuild live volumetric mesh strictly from documentModel.volumetric
  useEffect(() => {
    const applyBuiltModelToScene = (
      nextModel: THREE.Group,
      nextStats: VolumetricPreviewStats,
    ) => {
      nextModel.visible = modelVisibleRef.current
      nextModel.rotation.y = (modelYawQuarterTurnsRef.current * Math.PI) / 2
      setStats(nextStats)

      const scene = sceneRef.current
      if (!scene) {
        disposeVolumetricThreeGroup(nextModel)
        return
      }

      if (modelGroupRef.current) {
        scene.remove(modelGroupRef.current)
        disposeVolumetricThreeGroup(modelGroupRef.current)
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

        if (
          !hasFramedOnceRef.current ||
          (!userHasOrbitedRef.current && (centerShift > 0.25 || radiusRatioDiff > 0.2))
        ) {
          hasFramedOnceRef.current = true
          applyCameraPreset(cameraPresetRef.current, true)
        }
      }

      requestRender()
    }

    const latestMat = latestMaterialRef.current
    if (!volumetricData || !volumetricData.voxelModel) {
      const emptyGroup = new THREE.Group()
      emptyGroup.name = 'VolumetricVoxelModel'
      applyBuiltModelToScene(emptyGroup, {
        meshCount: 0,
        vertexCount: 0,
        triangleCount: 0,
        solidPixelCount: 0,
        distinctColorCount: 0,
      })
      return
    }

    const maxDim = Math.max(
      volumetricData.dimensions.width,
      volumetricData.dimensions.height,
      volumetricData.dimensions.depth,
      1,
    )
    const voxelScale = 4 / maxDim
    const meshResult = meshVoxelModelGreedy(volumetricData.voxelModel, {
      voxelScale,
      colorMode: 'vertex',
      pivotMode: 'center',
    })
    const nextModel = buildThreeGroupFromDualPass(meshResult, {
      roughness: latestMat.roughness,
      metalness: latestMat.metalness,
      wireframe: latestMat.wireframe,
    })
    const voxelCount = Object.values(volumetricData.voxelModel.chunks).reduce(
      (sum, chunk) => sum + chunk.nonEmptyCount,
      0,
    )
    const opaqueVerts = meshResult.opaque?.vertexCount ?? 0
    const transVerts = meshResult.translucent?.vertexCount ?? 0
    const nextStats: VolumetricPreviewStats = {
      meshCount: nextModel.children.length,
      vertexCount: opaqueVerts + transVerts,
      triangleCount: meshResult.stats.totalTriangleCount,
      solidPixelCount: voxelCount,
      distinctColorCount: meshResult.stats.uniqueColorCount,
    }
    applyBuiltModelToScene(nextModel, nextStats)
  }, [volumetricData, webglGeneration, applyCameraPreset, requestRender])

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
      } else if (documentModel.volumetric) {
        const { exportVolumetricDocumentToGlb } = await import('../../three/export3d')
        const blob = await exportVolumetricDocumentToGlb(documentModel, {
          roughness: threeDSettings.roughness,
          metalness: threeDSettings.metalness,
        })
        downloadBlob(blob, exportFilename(title, 'glb', '-volumetric'))
      }
    } catch (err) {
      console.error('Failed to export 3D GLB model:', err)
    } finally {
      setIsExporting(false)
    }
  }

  const applyFinishPreset = (finish: ThreeDMaterialFinish) => {
    const preset = THREE_FINISH_PRESETS[finish]
    onChangeThreeDSettings(
      {
        ...threeDSettings,
        finish,
        roughness: preset.roughness,
        metalness: preset.metalness,
      },
      { commit: true, label: `${t('three.finishLabel')}: ${t(`three.finish.${finish}`)}` },
    )
  }

  const hasPaintedVolumetricFace = Boolean(
    volumetricData &&
      VOLUMETRIC_FACE_IDS.some(
        (id) =>
          countPaintedPixelsInBuffer(
            volumetricData.faces[id].buffer,
            volumetricData.reconstruction.alphaThreshold,
          ) > 0,
      ),
  )

  return (
    <section
      className="three-preview-pane"
      data-testid="three-preview-pane"
      aria-label={t('three.previewAria')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="three-action-strip bevel-panel">
        <button
          type="button"
          className="mini-button"
          data-testid="three-reset-view"
          title={t('three.resetView')}
          aria-label={t('three.resetView')}
          onClick={handleResetView}
        >
          <Icon name="fit-view" />
          <span className="three-btn-label-hide-sm">{t('three.resetView')}</span>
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
          title={t('three.autoRotate')}
          aria-label={t('three.autoRotate')}
          onClick={() => setAutoRotate((v) => !v)}
        >
          <Icon name="rotate-cw" />
          <span className="three-btn-label-hide-sm">{t('three.autoRotate')}</span>
        </button>
        <button
          type="button"
          className={`mini-button ${showGrid ? 'active' : ''}`}
          data-testid="three-grid-toggle"
          title={t('three.grid')}
          aria-label={t('three.grid')}
          onClick={() => setShowGrid((v) => !v)}
        >
          <Icon name="grid" />
          <span className="three-btn-label-hide-sm">{t('three.grid')}</span>
        </button>
        <button
          type="button"
          className={`mini-button ${showAxes ? 'active' : ''}`}
          data-testid="three-axes-toggle"
          title={t('vol.axes')}
          aria-label={t('vol.axes')}
          onClick={() => setShowAxes((v) => !v)}
        >
          <Icon name="move" />
          <span className="three-btn-label-hide-sm">{t('vol.axes')}</span>
        </button>
        <button
          type="button"
          className={`mini-button ${modelVisible ? 'active' : ''}`}
          data-testid="three-model-visible-toggle"
          title={t('vol.modelVisible')}
          aria-label={t('vol.modelVisible')}
          onClick={() => setModelVisible((v) => !v)}
        >
          <Icon name={modelVisible ? 'eye' : 'eye-off'} />
          <span className="three-btn-label-hide-sm">{t('vol.modelVisible')}</span>
        </button>
        <button
          type="button"
          className="mini-button"
          data-testid="three-rotate-model-btn"
          title={t('vol.rotateModel90')}
          aria-label={t('vol.rotateModel90')}
          onClick={() => setModelYawQuarterTurns((q) => (q + 1) % 4)}
        >
          <Icon name="rotate-cw" />
          <span className="three-btn-label-hide-sm">{t('vol.rotateModel90')}</span>
        </button>
        <button
          type="button"
          className={`mini-button ${wireframe ? 'active' : ''}`}
          data-testid="three-wireframe-toggle"
          title={t('three.wireframe')}
          aria-label={t('three.wireframe')}
          onClick={() => setWireframe((v) => !v)}
        >
          <Icon name="polygon" />
          <span className="three-btn-label-hide-sm">{t('three.wireframe')}</span>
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
      </div>

      <div className="three-workspace-body">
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
              <p>
                {volumetricData && hasPaintedVolumetricFace
                  ? t('vol.disjointEmptyHint')
                  : t('vol.emptyHint')}
              </p>
            </div>
          ) : null}

          <div className="three-top-overlay">
            <div className="three-top-left-cluster">
              <span className="three-stats-readout tabular" data-testid="three-preview-stats">
                {volumetricData
                  ? t('vol.statsSummary', {
                      w: volumetricData.dimensions.width,
                      h: volumetricData.dimensions.height,
                      d: volumetricData.dimensions.depth,
                      voxels: stats.solidPixelCount,
                      tris: stats.triangleCount,
                    })
                  : t('three.statsSummary', {
                      w: documentModel.canvas.width,
                      h: documentModel.canvas.height,
                      tris: stats.triangleCount,
                    })}
              </span>

              <div className="three-segmented three-angle-bar" aria-label={t('three.angleLabel')}>
                {VOLUMETRIC_CAMERA_PRESETS.map((preset) => (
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
                        : preset === 'right'
                          ? t('vol.angle.right')
                          : preset === 'left'
                            ? t('vol.angle.left')
                            : preset === 'back'
                              ? t('three.angle.back')
                              : preset === 'bottom'
                                ? t('vol.angle.bottom')
                                : t('three.angle.top')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="three-bottom-overlay">
            <span className="three-active-face-readout">
              {t(`vol.face.${activeVolumetricFaceId}`)}
            </span>
            <div className="three-segmented three-finish-bar" role="group" aria-label={t('three.finishLabel')}>
              {FINISH_OPTIONS.map((finish) => (
                <button
                  key={finish}
                  type="button"
                  data-testid={`three-finish-${finish}`}
                  className={`mini-button ${threeDSettings.finish === finish ? 'active' : ''}`}
                  onClick={() => applyFinishPreset(finish)}
                >
                  {t(`three.finish.${finish}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
