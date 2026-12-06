import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type {
  BevelLevelConfig,
  BevelLevelPreset,
  BevelMode,
  BevelProfile,
  BevelSettings,
  CharacterPartSpec,
  CharacterReconstructionPreset,
  Id,
  Layer3DRoleConfig,
  Project3DSettings,
  ProjectDocument,
  ThreeDMaterialFinish,
  ThreeDSurfaceMode,
  ThreeDWorkflowMode,
  VolumetricFaceId,
} from '@pxlb/document'
import { meshVoxelModelGreedy } from '@pxlb/volumetric'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { getAllLayerIdsBottomToTop } from '../../model'
import { downloadBlob, exportFilename } from '../../export'
import {
  analyzeDocumentCharacter,
  isUniformFullCanvasBaseLayer,
} from '../../three/characterAnalysis'
import {
  disposeObject3D,
  inspectModelGeometryStats,
  projectSettingsToGenerationOptions,
  type ThreeGeometryStats,
} from '../../three/geometryBuilder'
import { buildDocument3DModelAsync } from '../../three/threeWorkerClient'
import {
  DEFAULT_BEVEL_SETTINGS,
  THREE_FINISH_PRESETS,
  autoDetectCharacterLayerRoles,
  buildLevelsForPreset,
  normalizeCharacterReconstruction,
  normalizeLayerRoles,
  resolveEffectiveGenerator,
  syncSettingsWithGenerator,
} from '../../three/settings'
import { rayNormalToVolumetricFaceId } from '../../volumetric/faceCanvasBridge'
import {
  buildThreeGroupFromDualPass,
  disposeVolumetricThreeGroup,
} from '../../volumetric/volumetricMeshAdapter'
import { ThreeBottomBar } from './ThreeBottomBar'
import { ThreeSidePanel, type LayerRolePatch } from './ThreeSidePanel'

export interface ThreeCanvasViewportProps {
  readonly documentModel: ProjectDocument
  readonly composite: Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly title: string
  readonly activeView: '2d' | '3d' | 'split'
  readonly threeDSettings: Project3DSettings
  readonly symmetryAxisX?: number | null
  readonly onChangeThreeDSettings: (
    next: Project3DSettings,
    options?: { readonly commit?: boolean; readonly label?: string },
  ) => void
  readonly onExportGlb?: () => Promise<void> | void
  readonly activeVolumetricFaceId?: VolumetricFaceId
  readonly onSelectVolumetricFace?: (faceId: VolumetricFaceId) => void
  readonly onUpdateVolumetricDocument?: (nextDoc: ProjectDocument, label: string) => void
  readonly onEnableVolumetric?: () => void
  readonly onDisableVolumetric?: () => void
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

type CameraPreset = 'hero' | 'front' | 'back' | 'right' | 'left' | 'side' | 'top' | 'bottom'

const CAMERA_PRESETS: readonly CameraPreset[] = ['hero', 'front', 'side', 'back', 'top']
const VOLUMETRIC_CAMERA_PRESETS: readonly CameraPreset[] = [
  'hero',
  'front',
  'back',
  'right',
  'left',
  'top',
  'bottom',
]

const CAMERA_PRESET_DIRS: Record<CameraPreset, THREE.Vector3> = {
  hero: new THREE.Vector3(0.58, 0.36, 0.73).normalize(),
  front: new THREE.Vector3(0.0, 0.05, 1.0).normalize(),
  side: new THREE.Vector3(0.95, 0.22, 0.22).normalize(),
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
const _raycaster = new THREE.Raycaster()
const _pointerNdc = new THREE.Vector2()

function disposeSceneModelGroup(group: THREE.Group): void {
  if (group.name === 'VolumetricVoxelModel' || group.name === 'VolumetricChunkedModel') {
    disposeVolumetricThreeGroup(group)
    return
  }
  disposeObject3D(group)
}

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
  activeVolumetricFaceId = 'front',
  onSelectVolumetricFace,
  onUpdateVolumetricDocument,
  onEnableVolumetric,
  onDisableVolumetric,
}: ThreeCanvasViewportProps) {
  const t = useStudioText()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const volumetricData = documentModel.volumetric
  const isVolumetric = volumetricData !== undefined

  const [wireframe, setWireframe] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showAxes, setShowAxes] = useState(isVolumetric)
  const [modelVisible, setModelVisible] = useState(true)
  const [modelYawQuarterTurns, setModelYawQuarterTurns] = useState(0)
  const [cameraMode, setCameraMode] = useState<'perspective' | 'orthographic'>('perspective')
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero')
  const [sidePanelOpen, setSidePanelOpen] = useState<boolean>(
    () => isVolumetric || (threeDSettings.workflow ?? 'object') === 'character',
  )
  const [advancedTechOpen, setAdvancedTechOpen] = useState(false)
  const [rolesOpen, setRolesOpen] = useState(false)
  const [selectedPartId, setSelectedPartId] = useState<Id | null>(null)
  const [selectedCharPartId, setSelectedCharPartId] = useState<string | null>(null)
  const [playingFrames, setPlayingFrames] = useState(false)
  const [animFrameIndex, setAnimFrameIndex] = useState(0)
  const [isExporting, setIsExporting] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [webglGeneration, setWebglGeneration] = useState(0)
  const [stats, setStats] = useState<ThreeGeometryStats>({
    meshCount: 0,
    vertexCount: 0,
    triangleCount: 0,
    solidPixelCount: 0,
    distinctColorCount: 0,
  })

  const latestSettingsRef = useRef(threeDSettings)
  latestSettingsRef.current = threeDSettings
  const sliderDirtyRef = useRef(false)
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

  const isVolumetricRef = useRef(isVolumetric)
  isVolumetricRef.current = isVolumetric
  const showAxesRef = useRef(showAxes)
  showAxesRef.current = showAxes
  const modelVisibleRef = useRef(modelVisible)
  modelVisibleRef.current = modelVisible
  const modelYawQuarterTurnsRef = useRef(modelYawQuarterTurns)
  modelYawQuarterTurnsRef.current = modelYawQuarterTurns
  const onSelectVolumetricFaceRef = useRef(onSelectVolumetricFace)
  onSelectVolumetricFaceRef.current = onSelectVolumetricFace

  const commitChange = useCallback(
    (next: Project3DSettings, label = '3D Settings') => {
      sliderDirtyRef.current = false
      onChangeThreeDSettings(next, { commit: true, label })
    },
    [onChangeThreeDSettings],
  )

  const previewSliderChange = useCallback(
    (next: Project3DSettings) => {
      sliderDirtyRef.current = true
      latestSettingsRef.current = next
      onChangeThreeDSettings(next, { commit: false })
    },
    [onChangeThreeDSettings],
  )

  const flushSliderCommit = useCallback(
    (label = '3D Settings') => {
      if (!sliderDirtyRef.current) return
      sliderDirtyRef.current = false
      onChangeThreeDSettings(latestSettingsRef.current, { commit: true, label })
    },
    [onChangeThreeDSettings],
  )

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

  const workflowMode: ThreeDWorkflowMode = threeDSettings.workflow ?? 'object'
  const surfaceMode: ThreeDSurfaceMode = threeDSettings.surfaceMode ?? 'vertex'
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
        workflow: workflowMode,
        surfaceMode,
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
        character: threeDSettings.character ?? null,
      }),
    [
      threeDSettings.mode,
      effectiveGenerator,
      workflowMode,
      surfaceMode,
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
      threeDSettings.character,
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
    if (!probe.isSoftware) {
      try {
        pmremGenerator = new THREE.PMREMGenerator(renderer)
        roomEnv = new RoomEnvironment()
        envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
        scene.environment = envTarget.texture
        scene.environmentIntensity = 0.26
      } catch {
        // Fallback safely to direct scene lights if PMREM fails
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
    axesHelper.visible = showAxesRef.current && isVolumetricRef.current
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
        !isVolumetricRef.current ||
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
        disposeSceneModelGroup(modelGroupRef.current)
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

  // Sync 3D axes helper visibility
  useEffect(() => {
    const axes = axesHelperRef.current
    if (!axes) return
    axes.visible = showAxes && isVolumetric
    requestRender()
  }, [showAxes, isVolumetric, requestRender])

  // Sync model visibility & 90-degree yaw rotation
  useEffect(() => {
    const group = modelGroupRef.current
    if (!group) return
    group.visible = modelVisible
    group.rotation.y = (modelYawQuarterTurns * Math.PI) / 2
    requestRender()
  }, [modelVisible, modelYawQuarterTurns, requestRender])

  // Open volumetric controls automatically when toggling into/out of 6-view volumetric mode
  const prevIsVolumetricRef = useRef(isVolumetric)
  useEffect(() => {
    if (prevIsVolumetricRef.current === isVolumetric) return
    prevIsVolumetricRef.current = isVolumetric
    hasFramedOnceRef.current = false
    userHasOrbitedRef.current = false
    if (isVolumetric) {
      setSidePanelOpen(true)
      setShowAxes(true)
      setModelVisible(true)
      setModelYawQuarterTurns(0)
    } else {
      setShowAxes(false)
      setModelVisible(true)
      setModelYawQuarterTurns(0)
      if (!['hero', 'front', 'side', 'back', 'top'].includes(cameraPresetRef.current)) {
        cameraPresetRef.current = 'hero'
        setCameraPreset('hero')
      }
    }
  }, [isVolumetric])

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

  // Rebuild 3D geometry live (greedy volumetric mesh or classic worker single-image 3D)
  useEffect(() => {
    const applyBuiltModelToScene = (
      nextModel: THREE.Group,
      nextStats: ThreeGeometryStats,
    ) => {
      nextModel.visible = modelVisibleRef.current
      nextModel.rotation.y = (modelYawQuarterTurnsRef.current * Math.PI) / 2
      setStats(nextStats)

      const scene = sceneRef.current
      if (!scene) {
        disposeSceneModelGroup(nextModel)
        return
      }

      if (modelGroupRef.current) {
        scene.remove(modelGroupRef.current)
        disposeSceneModelGroup(modelGroupRef.current)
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

    if (documentModel.volumetric) {
      const vol = documentModel.volumetric
      const latestMat = latestMaterialRef.current
      if (!vol.voxelModel) {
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
        vol.dimensions.width,
        vol.dimensions.height,
        vol.dimensions.depth,
        1,
      )
      const voxelScale = 4 / maxDim
      const meshResult = meshVoxelModelGreedy(vol.voxelModel, {
        voxelScale,
        colorMode: 'vertex',
        pivotMode: 'center',
      })
      const nextModel = buildThreeGroupFromDualPass(meshResult, {
        roughness: latestMat.roughness,
        metalness: latestMat.metalness,
        wireframe: latestMat.wireframe,
      })
      const voxelCount = Object.values(vol.voxelModel.chunks).reduce(
        (sum, chunk) => sum + chunk.nonEmptyCount,
        0,
      )
      const opaqueVerts = meshResult.opaque?.vertexCount ?? 0
      const transVerts = meshResult.translucent?.vertexCount ?? 0
      const nextStats: ThreeGeometryStats = {
        meshCount: nextModel.children.length,
        vertexCount: opaqueVerts + transVerts,
        triangleCount: meshResult.stats.totalTriangleCount,
        solidPixelCount: voxelCount,
        distinctColorCount: meshResult.stats.uniqueColorCount,
      }
      applyBuiltModelToScene(nextModel, nextStats)
      return
    }

    const signal = { cancelled: false }
    const compositeOverride =
      previewFrameId === documentModel.activeFrameId ? composite : undefined
    const buildOpts = {
      ...generationOptions,
      roughness: latestMaterialRef.current.roughness,
      metalness: latestMaterialRef.current.metalness,
      wireframe: latestMaterialRef.current.wireframe,
    }

    void buildDocument3DModelAsync(
      documentModel,
      previewFrameId,
      buildOpts,
      compositeOverride,
      signal,
    )
      .then((built) => {
        if (!built) return
        if (signal.cancelled) {
          disposeSceneModelGroup(built.group)
          return
        }
        const nextModel = built.group
        const latestMat = latestMaterialRef.current
        nextModel.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.roughness = latestMat.roughness
                m.metalness = latestMat.metalness
                m.wireframe = latestMat.wireframe
              }
            }
          }
        })

        const nextStats = inspectModelGeometryStats(nextModel, built.compositePixels)
        applyBuiltModelToScene(nextModel, nextStats)
      })
      .catch((err) => {
        if (!signal.cancelled) {
          console.error('Failed to build 3D geometry:', err)
        }
      })

    return () => {
      signal.cancelled = true
    }
  }, [documentModel, previewFrameId, composite, generationOptions, applyCameraPreset, requestRender])

  // Re-trigger render/resize cleanly when toggling between split & 3d views or collapsing the side panel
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
  }, [activeView, sidePanelOpen, applyCameraPreset, requestRender])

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
      const vol = documentModel.volumetric
      const voxelModel = vol?.voxelModel ?? null
      if (onExportGlb) {
        await onExportGlb()
      } else if (vol && voxelModel) {
        const maxDim = Math.max(
          vol.dimensions.width,
          vol.dimensions.height,
          vol.dimensions.depth,
          1,
        )
        const meshResult = meshVoxelModelGreedy(voxelModel, {
          voxelScale: 4 / maxDim,
          colorMode: 'palette-texture',
          pivotMode: 'center',
        })
        const exportGroup = buildThreeGroupFromDualPass(meshResult, {
          roughness: threeDSettings.roughness,
          metalness: threeDSettings.metalness,
          wireframe: false,
        })
        try {
          const { exportGroupToGlb } = await import('../../three/export3d')
          const blob = await exportGroupToGlb(exportGroup)
          downloadBlob(blob, exportFilename(title, 'glb', '-volumetric'))
        } finally {
          disposeVolumetricThreeGroup(exportGroup)
        }
      } else {
        const { exportDocumentToGlb } = await import('../../three/export3d')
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
    commitChange(
      {
        ...threeDSettings,
        finish,
        roughness: preset.roughness,
        metalness: preset.metalness,
      },
      `3D Finish: ${finish}`,
    )
  }

  const updateBevelSettings = (patch: Partial<BevelSettings>, preview = false) => {
    const nextBevel: BevelSettings = {
      ...activeBevel,
      ...patch,
    }
    const nextSettings: Project3DSettings = {
      ...threeDSettings,
      bevel: nextBevel.enabled,
      bevelSettings: nextBevel,
    }
    if (preview) {
      previewSliderChange(nextSettings)
    } else {
      commitChange(nextSettings, '3D Bevel')
    }
  }

  const handleSelectBevelPresetLevel = (preset: BevelLevelPreset) => {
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

  const handleUpdateSingleLevel = (
    index: number,
    patch: Partial<BevelLevelConfig>,
    preview = false,
  ) => {
    const nextLevels = activeBevel.levels.map((lvl, idx) =>
      idx === index ? { ...lvl, ...patch } : lvl,
    )
    updateBevelSettings(
      {
        levelPreset: 'custom',
        levelCount: nextLevels.length,
        levels: nextLevels,
      },
      preview,
    )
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

  // Includes hidden layers so users can pick a dedicated back-view 2D layer hidden during 2D compositing
  const allLayerEntries = useMemo(() => {
    const idsTopToBottom = [...getAllLayerIdsBottomToTop(documentModel)].reverse()
    const list: {
      readonly id: Id
      readonly name: string
      readonly isGroup: boolean
      readonly visible: boolean
    }[] = []
    for (const id of idsTopToBottom) {
      const layer = documentModel.layers[id]
      if (!layer || layer.croppingMask || layer.clippingMask) continue
      list.push({ id, name: layer.name, isGroup: layer.kind === 'group', visible: layer.visible })
    }
    return list
  }, [documentModel])

  const partTargetEntries = useMemo(
    () =>
      editableLayerEntries.filter(
        (entry) => threeDSettings.layerRoles?.[entry.id]?.role === 'part',
      ),
    [editableLayerEntries, threeDSettings.layerRoles],
  )

  // Keep a valid selected layer for the Part Inspector
  const resolvedSelectedPartId: Id | null = useMemo(() => {
    if (editableLayerEntries.length === 0) return null
    if (selectedPartId && editableLayerEntries.some((e) => e.id === selectedPartId)) {
      return selectedPartId
    }
    const firstPart = editableLayerEntries.find(
      (e) => (threeDSettings.layerRoles?.[e.id]?.role ?? 'inherit') !== 'inherit',
    )
    return firstPart?.id ?? editableLayerEntries[0]!.id
  }, [editableLayerEntries, selectedPartId, threeDSettings.layerRoles])

  const selectedEntry = useMemo(
    () => editableLayerEntries.find((e) => e.id === resolvedSelectedPartId) ?? null,
    [editableLayerEntries, resolvedSelectedPartId],
  )
  const selectedCfg: Layer3DRoleConfig =
    selectedEntry && threeDSettings.layerRoles?.[selectedEntry.id]
      ? threeDSettings.layerRoles[selectedEntry.id]!
      : { role: 'inherit' }

  const updateLayerRoleConfig = (
    layerId: Id,
    patch: LayerRolePatch,
    preview = false,
  ) => {
    const prevMap = threeDSettings.layerRoles ?? {}
    const current: Layer3DRoleConfig = prevMap[layerId] ?? { role: 'inherit' }
    const nextCfg: Record<string, unknown> = { ...current, ...patch }
    if ('generator' in patch && patch.generator === undefined) delete nextCfg.generator
    if ('targetLayerId' in patch && patch.targetLayerId === undefined) delete nextCfg.targetLayerId
    if ('backSourceLayerId' in patch && patch.backSourceLayerId === undefined) {
      delete nextCfg.backSourceLayerId
    }
    const normalized = normalizeLayerRoles({
      ...prevMap,
      [layerId]: nextCfg as unknown as Layer3DRoleConfig,
    })
    const nextSettings: Project3DSettings = normalized
      ? { ...threeDSettings, layerRoles: normalized }
      : (() => {
          const { layerRoles: _omitted, ...rest } = threeDSettings
          return rest
        })()
    if (preview) {
      previewSliderChange(nextSettings)
    } else {
      commitChange(nextSettings, '3D Layer Role')
    }
  }

  const handleAutoDetectParts = () => {
    const detected = normalizeLayerRoles(autoDetectCharacterLayerRoles(documentModel))
    if (detected) {
      commitChange({ ...threeDSettings, workflow: 'character', layerRoles: detected }, 'Auto-Detect 3D Parts')
      const firstPart = editableLayerEntries.find((e) => detected[e.id]?.role === 'part')
      if (firstPart) setSelectedPartId(firstPart.id)
    } else {
      const { layerRoles: _omitted, ...rest } = threeDSettings
      commitChange({ ...rest, workflow: 'character' }, 'Auto-Detect 3D Parts')
    }
  }

  const handleResetRoles = () => {
    const { layerRoles: _omitted, ...rest } = threeDSettings
    commitChange(rest, 'Reset 3D Parts')
  }

  const effectivePartOrMainGenerator =
    workflowMode === 'character' && selectedCfg.role === 'part' && selectedCfg.generator
      ? selectedCfg.generator
      : effectiveGenerator

  const supportsBevel =
    effectiveGenerator === 'extruded' ||
    effectiveGenerator === 'layered' ||
    effectiveGenerator === 'voxels'

  const hasUniformPaperBase = useMemo(
    () => isUniformFullCanvasBaseLayer(documentModel, previewFrameId),
    [documentModel, previewFrameId],
  )

  const showPartsPanel =
    editableLayerEntries.length > 0 &&
    ((workflowMode === 'object' && rolesOpen) ||
      (workflowMode === 'character' &&
        (Boolean(threeDSettings.layerRoles) || editableLayerEntries.length > 1)))

  const showInflateAdvanced =
    effectiveGenerator === 'inflate' || effectivePartOrMainGenerator === 'inflate'
  const showLatheAdvanced =
    effectiveGenerator === 'lathe' ||
    effectivePartOrMainGenerator === 'lathe' ||
    (workflowMode === 'character' && selectedCfg.role === 'part' && Boolean(selectedCfg.mirrorX))

  const runCharacterAnalysis = (
    overrideExcludePaper?: boolean,
    overridePreset?: CharacterReconstructionPreset,
  ) => {
    const excludePaper =
      overrideExcludePaper ??
      (Boolean(threeDSettings.excludePaperBackground) ||
        isUniformFullCanvasBaseLayer(documentModel, previewFrameId))
    const analyzed = normalizeCharacterReconstruction(
      analyzeDocumentCharacter(documentModel, previewFrameId, {
        excludePaperBackground: excludePaper,
        preset: overridePreset ?? threeDSettings.character?.preset ?? 'toy-rounded',
      }),
    )
    if (analyzed && analyzed.parts.length > 0) {
      setSelectedCharPartId(analyzed.parts[0]!.id)
    }
    commitChange(
      {
        ...threeDSettings,
        workflow: 'character',
        ...(excludePaper ? { excludePaperBackground: true } : {}),
        ...(analyzed ? { character: analyzed } : {}),
      },
      'Analyze 3D Character',
    )
  }

  const handleHideUniformPaper = () => {
    runCharacterAnalysis(true)
  }

  const handleSelectCharPreset = (preset: CharacterReconstructionPreset) => {
    const current = threeDSettings.character
    const nextForm = preset === 'toy-rounded' ? ('rounded' as const) : ('block' as const)
    const baseCfg =
      current && current.parts.length > 0
        ? current
        : analyzeDocumentCharacter(documentModel, previewFrameId, {
            excludePaperBackground: Boolean(threeDSettings.excludePaperBackground),
            preset,
          })
    const updated = normalizeCharacterReconstruction({
      ...baseCfg,
      enabled: true,
      preset,
      parts: baseCfg.parts.map((p) => ({ ...p, form: nextForm })),
    })
    commitChange(
      {
        ...threeDSettings,
        workflow: 'character',
        ...(updated ? { character: updated } : {}),
      },
      `Character Style: ${preset}`,
    )
  }

  const handleAddCharPart = () => {
    const baseCfg = threeDSettings.character ?? {
      enabled: true,
      preset: 'toy-rounded' as const,
      frontBackSplit: true,
      parts: [],
    }
    const nextIdx = baseCfg.parts.length + 1
    const newId = `accessory-${Date.now().toString(36)}-${nextIdx}`
    const newPart: CharacterPartSpec = {
      id: newId,
      kind: 'accessory',
      label: `Part ${nextIdx}`,
      bounds: {
        x: Math.max(0, Math.floor(width * 0.25)),
        y: Math.max(0, Math.floor(height * 0.25)),
        width: Math.max(2, Math.floor(width * 0.5)),
        height: Math.max(2, Math.floor(height * 0.5)),
      },
      role: 'volume',
      form: (baseCfg.preset ?? 'toy-rounded') === 'toy-rounded' ? 'rounded' : 'block',
      depthRatio: 0.7,
      protrudeZ: 0.12,
      sideColor: '#6b7280',
      backColor: '#6b7280',
      enabled: true,
    }
    const nextCfg = normalizeCharacterReconstruction({
      ...baseCfg,
      enabled: true,
      parts: [...baseCfg.parts, newPart],
    })
    setSelectedCharPartId(newId)
    commitChange(
      {
        ...threeDSettings,
        workflow: 'character',
        ...(nextCfg ? { character: nextCfg } : {}),
      },
      'Add Character Part',
    )
  }

  const handleUpdateCharPart = (
    partId: string,
    patch: Partial<CharacterPartSpec>,
    preview = false,
  ) => {
    const current = threeDSettings.character
    if (!current) return
    const nextCfg = normalizeCharacterReconstruction({
      ...current,
      parts: current.parts.map((p) => (p.id === partId ? { ...p, ...patch } : p)),
    })
    if (!nextCfg) return
    const nextSettings: Project3DSettings = {
      ...threeDSettings,
      character: nextCfg,
    }
    if (preview) {
      previewSliderChange(nextSettings)
    } else {
      commitChange(nextSettings, 'Update Character Part')
    }
  }

  const handleRemoveCharPart = (partId: string) => {
    const current = threeDSettings.character
    if (!current) return
    const nextParts = current.parts.filter((p) => p.id !== partId)
    const nextCfg = normalizeCharacterReconstruction({
      ...current,
      parts: nextParts,
    })
    if (selectedCharPartId === partId) {
      setSelectedCharPartId(nextParts[0]?.id ?? null)
    }
    commitChange(
      {
        ...threeDSettings,
        ...(nextCfg ? { character: nextCfg } : {}),
      },
      'Remove Character Part',
    )
  }

  const handleSelectWorkflow = (wf: ThreeDWorkflowMode) => {
    if (wf === 'character') {
      setSidePanelOpen(true)
      const hasExistingChar =
        threeDSettings.character && threeDSettings.character.parts.length > 0
      const hasLegacyRoles =
        threeDSettings.layerRoles && Object.keys(threeDSettings.layerRoles).length > 0
      if (!hasExistingChar && !hasLegacyRoles) {
        const autoExclude =
          Boolean(threeDSettings.excludePaperBackground) ||
          isUniformFullCanvasBaseLayer(documentModel, previewFrameId)
        const analyzed = normalizeCharacterReconstruction(
          analyzeDocumentCharacter(documentModel, previewFrameId, {
            excludePaperBackground: autoExclude,
          }),
        )
        if (analyzed && analyzed.parts.length > 0) {
          setSelectedCharPartId(analyzed.parts[0]!.id)
        }
        commitChange(
          {
            ...threeDSettings,
            workflow: 'character',
            ...(autoExclude ? { excludePaperBackground: true } : {}),
            ...(analyzed ? { character: analyzed } : {}),
          },
          'Character 3D Workflow',
        )
        return
      }
      commitChange({ ...threeDSettings, workflow: 'character' }, 'Character 3D Workflow')
    } else {
      commitChange({ ...threeDSettings, workflow: 'object' }, 'General 3D Workflow')
      setRolesOpen(false)
      if (!advancedTechOpen) {
        setSidePanelOpen(false)
      }
    }
  }

  const handleToggleParts = () => {
    if (sidePanelOpen && rolesOpen) {
      setRolesOpen(false)
      if (!advancedTechOpen) {
        setSidePanelOpen(false)
      }
    } else {
      setRolesOpen(true)
      setSidePanelOpen(true)
    }
  }

  const handleToggleAdvanced = () => {
    if (sidePanelOpen && advancedTechOpen) {
      setAdvancedTechOpen(false)
      if (workflowMode !== 'character' && !rolesOpen) {
        setSidePanelOpen(false)
      }
    } else {
      setAdvancedTechOpen(true)
      setSidePanelOpen(true)
    }
  }

  return (
    <section
      className={`three-preview-pane ${sidePanelOpen ? 'panel-open' : 'panel-closed'}`}
      data-testid="three-preview-pane"
      aria-label={t('three.previewAria')}
      onPointerDown={(e) => e.stopPropagation()}
    >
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
              <p>{isVolumetric ? t('vol.emptyHint') : t('three.emptyCanvas')}</p>
            </div>
          ) : null}

          <div className="three-top-overlay">
            <div className="three-top-left-cluster">
              <span className="three-stats-readout tabular" data-testid="three-preview-stats">
                {isVolumetric && volumetricData
                  ? t('vol.statsSummary', {
                      w: volumetricData.dimensions.width,
                      h: volumetricData.dimensions.height,
                      d: volumetricData.dimensions.depth,
                      voxels: stats.solidPixelCount,
                      tris: stats.triangleCount,
                    })
                  : t('three.statsSummary', {
                      w: width,
                      h: height,
                      tris: stats.triangleCount,
                    })}
              </span>

              <div className="three-segmented three-angle-bar" aria-label={t('three.angleLabel')}>
                {(isVolumetric ? VOLUMETRIC_CAMERA_PRESETS : CAMERA_PRESETS).map((preset) => (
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
              {isVolumetric ? (
                <>
                  <button
                    type="button"
                    className={`mini-button ${showAxes ? 'active' : ''}`}
                    data-testid="three-axes-toggle"
                    title={t('vol.axes')}
                    aria-label={t('vol.axes')}
                    onClick={() => setShowAxes((v) => !v)}
                  >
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
                </>
              ) : null}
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
                className={`mini-button ${sidePanelOpen ? 'active' : ''}`}
                data-testid="three-controls-toggle"
                aria-expanded={sidePanelOpen}
                title={t('three.togglePanel')}
                aria-label={t('three.togglePanel')}
                onClick={() => setSidePanelOpen((v) => !v)}
              >
                <Icon name="sliders" />
                <span className="three-btn-label-hide-sm">
                  {isVolumetric ? `${t('three.togglePanel')} (${activeVolumetricFaceId})` : t('three.togglePanel')}
                </span>
              </button>
            </div>
          </div>
        </div>

        {sidePanelOpen ? (
          <ThreeSidePanel
            threeDSettings={threeDSettings}
            workflowMode={workflowMode}
            surfaceMode={surfaceMode}
            activeBevel={activeBevel}
            supportsBevel={supportsBevel}
            showPartsPanel={showPartsPanel}
            showAdvanced={advancedTechOpen}
            showInflateAdvanced={showInflateAdvanced}
            showLatheAdvanced={showLatheAdvanced}
            wireframe={wireframe}
            width={width}
            height={height}
            compositePixels={composite}
            hasUniformPaperBase={hasUniformPaperBase}
            selectedCharPartId={selectedCharPartId}
            onSelectCharPartId={setSelectedCharPartId}
            onAnalyzeCharacter={() => runCharacterAnalysis()}
            onHideUniformPaper={handleHideUniformPaper}
            onSelectCharPreset={handleSelectCharPreset}
            onAddCharPart={handleAddCharPart}
            onUpdateCharPart={handleUpdateCharPart}
            onRemoveCharPart={handleRemoveCharPart}
            editableLayerEntries={editableLayerEntries}
            allLayerEntries={allLayerEntries}
            partTargetEntries={partTargetEntries}
            selectedEntry={selectedEntry}
            selectedCfg={selectedCfg}
            resolvedSelectedPartId={resolvedSelectedPartId}
            onSelectPartId={setSelectedPartId}
            onClosePanel={() => setSidePanelOpen(false)}
            onOpenParts={() => {
              setRolesOpen(true)
              setSidePanelOpen(true)
            }}
            onOpenAdvanced={() => {
              setAdvancedTechOpen(true)
              setSidePanelOpen(true)
            }}
            onToggleWireframe={() => setWireframe((v) => !v)}
            onCommitChange={commitChange}
            onPreviewSliderChange={previewSliderChange}
            onFlushSliderCommit={flushSliderCommit}
            onUpdateBevelSettings={updateBevelSettings}
            onSelectBevelPresetLevel={handleSelectBevelPresetLevel}
            onSelectBevelProfile={handleSelectBevelProfile}
            onSelectBevelMode={handleSelectBevelMode}
            onUpdateSingleLevel={handleUpdateSingleLevel}
            onAddCustomLevel={handleAddCustomLevel}
            onRemoveCustomLevel={handleRemoveCustomLevel}
            onUpdateLayerRoleConfig={updateLayerRoleConfig}
            onAutoDetectParts={handleAutoDetectParts}
            onResetRoles={handleResetRoles}
            documentModel={documentModel}
            onUpdateVolumetricDocument={onUpdateVolumetricDocument}
            onEnableVolumetric={onEnableVolumetric}
            onDisableVolumetric={onDisableVolumetric}
          />
        ) : null}
      </div>

      <ThreeBottomBar
        threeDSettings={threeDSettings}
        workflowMode={workflowMode}
        effectiveGenerator={effectiveGenerator}
        activeBevel={activeBevel}
        supportsBevel={supportsBevel}
        width={width}
        symmetryAxisX={symmetryAxisX}
        hasLayers={editableLayerEntries.length > 0}
        frameCount={frameCount}
        safeFrameIndex={safeFrameIndex}
        playingFrames={playingFrames}
        sidePanelOpen={sidePanelOpen}
        rolesOpen={rolesOpen}
        advancedOpen={advancedTechOpen}
        onCommitChange={commitChange}
        onPreviewSliderChange={previewSliderChange}
        onFlushSliderCommit={flushSliderCommit}
        onSelectWorkflow={handleSelectWorkflow}
        onSelectGenerator={(g) =>
          commitChange(syncSettingsWithGenerator(threeDSettings, g), `3D Style: ${g}`)
        }
        onSelectFinish={applyFinishPreset}
        onToggleBevel={(enabled) => updateBevelSettings({ enabled })}
        onTogglePlayingFrames={() => setPlayingFrames((v) => !v)}
        onToggleParts={handleToggleParts}
        onToggleAdvanced={handleToggleAdvanced}
        isVolumetric={isVolumetric}
        onEnableVolumetric={onEnableVolumetric}
      />
    </section>
  )
}
