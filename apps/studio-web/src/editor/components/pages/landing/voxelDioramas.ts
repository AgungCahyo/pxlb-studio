import * as THREE from 'three'
import type { HeroStageId } from './landingCopy'

export interface VoxelPoint {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly color: string
}

export type LabSubjectId = 'hero' | 'gem' | 'isle'
export type LabProjectionMode = 'twoD' | 'extrude' | 'voxel' | 'layers'

interface HeroMorphUnit {
  readonly x: number
  readonly y: number
  readonly zFlat: number
  readonly zRelief: number
  readonly zVolume: number
  readonly scaleZFlat: number
  readonly scaleZVolume: number
  readonly color: string
}

const HERO_SPRITE_GRID: readonly string[] = [
  '......oooooo......',
  '.....oooooooo.....',
  '....ooorrrrooo....',
  '....oossssssoo....',
  '....sskkkkkkss....',
  '....ssppppppss....',
  '...rrrooooooorr...',
  '..rrrroowwwwoorr..',
  '..rrrbbbbbbbbcc...',
  '..rrbbbbwwbbbbcc..',
  '..rrbbbbbbbbbbccc.',
  '...rbbbbwwbbbb.cc.',
  '...rbbb....bbb....',
  '....kkk....kkk....',
  '...kkkk....kkkk...',
  '..................',
  '..gggg............',
  '.gggggg...........',
  '.ggwwgg...........',
  '..gggg............',
]

const HERO_PALETTE: Record<
  string,
  { color: string; reliefZ: number; depthSlices: readonly number[] }
> = {
  o: { color: '#ff4f00', reliefZ: 0.45, depthSlices: [-0.5, 0, 0.5] },
  r: { color: '#d43f00', reliefZ: 0.15, depthSlices: [-0.85, -0.35] },
  s: { color: '#5c6478', reliefZ: 0.65, depthSlices: [-0.5, 0, 0.5, 0.95] },
  k: { color: '#282b35', reliefZ: 0.55, depthSlices: [-0.45, 0, 0.55] },
  p: { color: '#fccb9c', reliefZ: 0.6, depthSlices: [0, 0.5, 0.95] },
  w: { color: '#fffdf7', reliefZ: 0.72, depthSlices: [0, 0.55, 1.05] },
  b: { color: '#3b6df6', reliefZ: 0.48, depthSlices: [-0.45, 0, 0.55] },
  c: { color: '#38bdf8', reliefZ: 0.85, depthSlices: [0.35, 0.9, 1.35] },
  g: { color: '#14c97e', reliefZ: 0.42, depthSlices: [-0.35, 0.15, 0.65] },
}

const _dummy = new THREE.Object3D()
const _color = new THREE.Color()

function buildHeroMorphUnits(): HeroMorphUnit[] {
  const rows = HERO_SPRITE_GRID.length
  const cols = HERO_SPRITE_GRID[0]?.length ?? 18
  const units: HeroMorphUnit[] = []

  for (let row = 0; row < rows; row += 1) {
    const line = HERO_SPRITE_GRID[row] ?? ''
    for (let col = 0; col < cols; col += 1) {
      const ch = line[col]
      if (!ch || ch === '.') continue
      const spec = HERO_PALETTE[ch]
      if (!spec) continue
      const gx = col - cols / 2 + 0.5
      const gy = rows / 2 - row - 0.5
      for (const sliceZ of spec.depthSlices) {
        units.push({
          x: gx,
          y: gy,
          zFlat: 0,
          zRelief: spec.reliefZ * 0.45 + sliceZ * 0.18,
          zVolume: sliceZ,
          scaleZFlat: 0.14,
          scaleZVolume: 0.94,
          color: spec.color,
        })
      }
    }
  }
  return units
}

export interface HeroSpecimenBuild {
  readonly root: THREE.Group
  readonly specimenGroup: THREE.Group
  readonly shadowPlane: THREE.Mesh
  readonly plateWireframe: THREE.LineSegments
  readonly pixelMesh: THREE.InstancedMesh
  readonly morphUnits: readonly HeroMorphUnit[]
  readonly dispose: () => void
}

export function buildHeroTransitionSpecimen(options: {
  readonly compact: boolean
}): HeroSpecimenBuild {
  const root = new THREE.Group()
  const specimenGroup = new THREE.Group()
  specimenGroup.name = 'pxlb-hero-specimen'
  root.add(specimenGroup)

  const units = buildHeroMorphUnits()
  const unitSize = options.compact ? 0.23 : 0.26

  const boxGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95)
  boxGeo.computeVertexNormals()

  const material = new THREE.MeshStandardMaterial({
    roughness: 0.44,
    metalness: 0.06,
  })

  const pixelMesh = new THREE.InstancedMesh(boxGeo, material, units.length)
  pixelMesh.castShadow = !options.compact
  pixelMesh.receiveShadow = !options.compact

  for (let i = 0; i < units.length; i += 1) {
    _color.set(units[i]!.color)
    pixelMesh.setColorAt(i, _color)
  }
  if (pixelMesh.instanceColor) pixelMesh.instanceColor.needsUpdate = true
  specimenGroup.add(pixelMesh)

  // Architectural 18x20 canvas grid outline around specimen backing
  const frameWidth = 18 * unitSize + 0.24
  const frameHeight = 20 * unitSize + 0.24
  const plateGeo = new THREE.BoxGeometry(frameWidth, frameHeight, 0.04)
  const edgesGeo = new THREE.EdgesGeometry(plateGeo)
  plateGeo.dispose()
  const lineMat = new THREE.LineBasicMaterial({
    color: '#282b35',
    transparent: true,
    opacity: 0.24,
  })
  const plateWireframe = new THREE.LineSegments(edgesGeo, lineMat)
  plateWireframe.position.z = -0.22
  specimenGroup.add(plateWireframe)

  // Subtle internal drafting grid backdrop behind sprite
  const gridHelper = new THREE.GridHelper(frameWidth, 18, '#c8c2b6', '#e4dfd3')
  gridHelper.rotation.x = Math.PI / 2
  gridHelper.position.z = -0.24
  specimenGroup.add(gridHelper)

  // Grounding contact shadow plane beneath the artwork
  const shadowGeo = new THREE.PlaneGeometry(14, 10)
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.14 })
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = -(20 * unitSize) / 2 - 0.52
  shadowPlane.receiveShadow = !options.compact
  root.add(shadowPlane)

  const build: HeroSpecimenBuild = {
    root,
    specimenGroup,
    shadowPlane,
    plateWireframe,
    pixelMesh,
    morphUnits: units,
    dispose: () => {
      boxGeo.dispose()
      material.dispose()
      edgesGeo.dispose()
      lineMat.dispose()
      gridHelper.dispose()
      shadowGeo.dispose()
      shadowMat.dispose()
    },
  }

  updateHeroTransition(build, 1, unitSize)
  return build
}

export function updateHeroTransition(
  build: HeroSpecimenBuild,
  morph: number,
  unitSize: number,
): void {
  const clamped = Math.max(0, Math.min(1, morph))
  const units = build.morphUnits
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i]!
    const z =
      clamped < 0.5
        ? THREE.MathUtils.lerp(u.zFlat, u.zRelief, clamped * 2)
        : THREE.MathUtils.lerp(u.zRelief, u.zVolume, (clamped - 0.5) * 2)
    const sz = THREE.MathUtils.lerp(u.scaleZFlat, u.scaleZVolume, clamped)
    _dummy.position.set(u.x * unitSize, u.y * unitSize, z * unitSize)
    _dummy.scale.set(unitSize, unitSize, unitSize * sz)
    _dummy.updateMatrix()
    build.pixelMesh.setMatrixAt(i, _dummy.matrix)
  }
  build.pixelMesh.instanceMatrix.needsUpdate = true

  const lineMat = build.plateWireframe.material as THREE.LineBasicMaterial
  lineMat.opacity = THREE.MathUtils.lerp(0.36, 0.18, clamped)
}

export function getHeroStageMorph(stage: HeroStageId): number {
  if (stage === 'sprite') return 0
  if (stage === 'relief') return 0.5
  return 1
}

function createInstancedVoxelMesh(
  voxels: readonly VoxelPoint[],
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  unitSize = 1,
  zScale = 1,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, voxels.length))
  for (let i = 0; i < voxels.length; i += 1) {
    const v = voxels[i]!
    _dummy.position.set(v.x * unitSize, v.y * unitSize, v.z * unitSize * zScale)
    _dummy.scale.set(unitSize, unitSize, unitSize * zScale)
    _dummy.updateMatrix()
    mesh.setMatrixAt(i, _dummy.matrix)
    _color.set(v.color)
    mesh.setColorAt(i, _color)
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return mesh
}

export interface SpriteCell {
  readonly x: number
  readonly y: number
  readonly color: string
  readonly depth: number
  readonly layer: 'back' | 'mid' | 'front'
}

const KNIGHT_GRID: readonly string[] = [
  '....oooo....',
  '...oooooo...',
  '...ssssss...',
  '..sskkkkss..',
  '..sspppppp..',
  '.rrooooooss.',
  '.rroooowwss.',
  '.rrbbbbwwcc.',
  '..rbbbbbbcc.',
  '..rbb..bb...',
  '...kk..kk...',
  '...kk..kk...',
]

const GEM_GRID: readonly string[] = [
  '.....cc.....',
  '....cccc....',
  '...ccwwcc...',
  '..ccwwwwcc..',
  '.ccoowwoocc.',
  '.ccoooooocc.',
  '.cboooooobc.',
  '..cboooobc..',
  '...cbbbbc...',
  '....cbbc....',
  '.....cc.....',
  '............',
]

const ISLE_GRID: readonly string[] = [
  '....oooo....',
  '...oooooo...',
  '..oowwwwoo..',
  '..oowsswoo..',
  '.gggggggggg.',
  '.gggggggggg.',
  '..tttttttt..',
  '..tbbbbbbt..',
  '...tttttt...',
  '....tttt....',
  '.....tt.....',
  '............',
]

const SUBJECT_PALETTES: Record<
  LabSubjectId,
  Record<string, { color: string; depth: number; layer: 'back' | 'mid' | 'front' }>
> = {
  hero: {
    o: { color: '#ff4f00', depth: 2.2, layer: 'front' },
    r: { color: '#d43f00', depth: 1.2, layer: 'back' },
    s: { color: '#64748b', depth: 2.4, layer: 'mid' },
    k: { color: '#1e212b', depth: 2.0, layer: 'mid' },
    p: { color: '#fccb9c', depth: 2.2, layer: 'front' },
    w: { color: '#fffdf7', depth: 2.4, layer: 'front' },
    b: { color: '#3b6df6', depth: 2.0, layer: 'mid' },
    c: { color: '#38bdf8', depth: 1.6, layer: 'front' },
  },
  gem: {
    c: { color: '#2563eb', depth: 1.8, layer: 'back' },
    b: { color: '#38bdf8', depth: 2.4, layer: 'mid' },
    w: { color: '#fffdf7', depth: 3.0, layer: 'front' },
    o: { color: '#ff4f00', depth: 3.2, layer: 'front' },
  },
  isle: {
    o: { color: '#ff4f00', depth: 2.6, layer: 'front' },
    w: { color: '#fffdf7', depth: 2.4, layer: 'front' },
    s: { color: '#fbbf24', depth: 2.6, layer: 'front' },
    g: { color: '#22c55e', depth: 2.4, layer: 'mid' },
    t: { color: '#8c5338', depth: 1.8, layer: 'back' },
    b: { color: '#3b82f6', depth: 2.0, layer: 'mid' },
  },
}

export function getHeroSpriteCells(): SpriteCell[] {
  const rows = HERO_SPRITE_GRID.length
  const cols = HERO_SPRITE_GRID[0]?.length ?? 18
  const cells: SpriteCell[] = []
  for (let row = 0; row < rows; row += 1) {
    const line = HERO_SPRITE_GRID[row] ?? ''
    for (let col = 0; col < cols; col += 1) {
      const ch = line[col]
      if (!ch || ch === '.') continue
      const spec = HERO_PALETTE[ch]
      if (!spec) continue
      cells.push({
        x: col - cols / 2 + 0.5,
        y: rows / 2 - row - 0.5,
        color: spec.color,
        depth: spec.depthSlices.length,
        layer: spec.reliefZ > 0.6 ? 'front' : spec.reliefZ > 0.35 ? 'mid' : 'back',
      })
    }
  }
  return cells
}

export function getLabSpriteCells(subject: LabSubjectId): SpriteCell[] {
  const grid = subject === 'hero' ? KNIGHT_GRID : subject === 'gem' ? GEM_GRID : ISLE_GRID
  const palette = SUBJECT_PALETTES[subject]
  const rows = grid.length
  const cols = grid[0]?.length ?? 12
  const cells: SpriteCell[] = []

  for (let row = 0; row < rows; row += 1) {
    const line = grid[row] ?? ''
    for (let col = 0; col < cols; col += 1) {
      const ch = line[col]
      if (!ch || ch === '.') continue
      const spec = palette[ch]
      if (!spec) continue
      cells.push({
        x: col - cols / 2 + 0.5,
        y: rows / 2 - row - 0.5,
        color: spec.color,
        depth: spec.depth,
        layer: spec.layer,
      })
    }
  }
  return cells
}

export function buildLabSubjectMesh(
  subject: LabSubjectId,
  mode: LabProjectionMode,
): { group: THREE.Group; dispose: () => void } {
  const cells = getLabSpriteCells(subject)
  const group = new THREE.Group()
  const boxGeo = new THREE.BoxGeometry(0.94, 0.94, 0.94)
  const material = new THREE.MeshStandardMaterial({
    roughness: mode === 'twoD' ? 0.72 : 0.36,
    metalness: 0.08,
  })

  const voxels: VoxelPoint[] = []
  for (const cell of cells) {
    if (mode === 'twoD') {
      voxels.push({ x: cell.x, y: cell.y, z: 0, color: cell.color })
    } else if (mode === 'extrude') {
      for (let slice = -1; slice <= 1; slice += 1) {
        voxels.push({ x: cell.x, y: cell.y, z: slice * 0.45, color: cell.color })
      }
    } else if (mode === 'voxel') {
      const halfSlices = cell.depth > 2.5 ? 2 : 1
      for (let slice = -halfSlices; slice <= halfSlices; slice += 1) {
        voxels.push({ x: cell.x, y: cell.y, z: slice * 0.55, color: cell.color })
      }
    } else {
      const zOffset = cell.layer === 'back' ? -2.2 : cell.layer === 'mid' ? 0 : 2.2
      voxels.push({ x: cell.x, y: cell.y, z: zOffset, color: cell.color })
    }
  }

  const instanced = createInstancedVoxelMesh(
    voxels,
    boxGeo,
    material,
    0.34,
    mode === 'twoD' ? 0.22 : 1,
  )
  group.add(instanced)

  return {
    group,
    dispose: () => {
      boxGeo.dispose()
      material.dispose()
    },
  }
}
