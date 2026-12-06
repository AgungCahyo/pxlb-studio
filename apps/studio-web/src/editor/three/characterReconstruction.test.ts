import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { addLayer, createPixelBufferFromBytes, setCelBuffer } from '@pxlb/document'
import { createEditorDocument, paintSegment, resolveColorIndex } from '../model'
import { deserializeDocument, serializeDocument } from '../persistence'
import {
  analyzeCharacterSprite,
  analyzeDocumentCharacter,
  createBenchmarkCharacterPixels,
  extractCharacterForegroundPixels,
  isUniformFullCanvasBaseLayer,
} from './characterAnalysis'
import { exportDocumentToGlb } from './export3d'
import {
  buildDocument3DModel,
  disposeObject3D,
  projectSettingsToGenerationOptions,
} from './geometryBuilder'
import { DEFAULT_3D_SETTINGS, normalizeProject3DSettings } from './settings'

beforeAll(() => {
  if (typeof globalThis.FileReader === 'undefined') {
    class NodeFileReader {
      result: ArrayBuffer | string | null = null
      onloadend: (() => void) | null = null
      onload: (() => void) | null = null
      onerror: ((err: unknown) => void) | null = null

      readAsArrayBuffer(blob: Blob): void {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf
            this.onload?.()
            this.onloadend?.()
          })
          .catch((err) => {
            this.onerror?.(err)
          })
      }

      readAsDataURL(blob: Blob): void {
        blob
          .arrayBuffer()
          .then((buf) => {
            const b64 = Buffer.from(buf).toString('base64')
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`
            this.onload?.()
            this.onloadend?.()
          })
          .catch((err) => {
            this.onerror?.(err)
          })
      }
    }
    ;(globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader
  }
})

function makeBenchmarkDocument(withUniformWhitePaper = false) {
  const snap = createEditorDocument(
    32,
    32,
    'Explorer Benchmark',
    undefined,
    'rgba8',
    withUniformWhitePaper ? { kind: 'solid', color: '#ffffff' } : { kind: 'transparent' },
  )
  let doc = snap.document
  let spriteLayerId = snap.activeLayerId
  if (withUniformWhitePaper) {
    doc = addLayer(doc, { name: 'Character', kind: 'raster' })
    spriteLayerId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
  }
  const cel = Object.values(doc.cels).find((c) => c.layerId === spriteLayerId)!
  const pixels = createBenchmarkCharacterPixels(32, 32)
  doc = setCelBuffer(doc, cel.id, createPixelBufferFromBytes('rgba8', 32, 32, pixels))
  return { doc, spriteLayerId, baseLayerId: doc.rootLayerIds[0]! }
}

function collectMeshes(root: THREE.Object3D): Map<string, THREE.Mesh> {
  const map = new Map<string, THREE.Mesh>()
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      map.set(obj.name, obj)
    }
  })
  return map
}

function measureMeshBox(mesh: THREE.Mesh): THREE.Box3 {
  mesh.updateWorldMatrix(true, false)
  mesh.geometry.computeBoundingBox()
  return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld)
}

function assertValidGeometry(mesh: THREE.Mesh): void {
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
  const norm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute
  const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute
  expect(pos).toBeDefined()
  expect(norm).toBeDefined()
  expect(col).toBeDefined()
  expect(pos.count).toBeGreaterThan(0)
  for (let i = 0; i < pos.count; i += 1) {
    expect(Number.isFinite(pos.getX(i))).toBe(true)
    expect(Number.isFinite(pos.getY(i))).toBe(true)
    expect(Number.isFinite(pos.getZ(i))).toBe(true)
    expect(Number.isFinite(norm.getX(i))).toBe(true)
    expect(Number.isFinite(norm.getY(i))).toBe(true)
    expect(Number.isFinite(norm.getZ(i))).toBe(true)
  }
}

describe('PXLB 2D-to-3D Volumetric Character Reconstruction', () => {
  it('segments the single-layer 32x32 Explorer benchmark into all anatomically distinct body parts', () => {
    const pixels = createBenchmarkCharacterPixels(32, 32)
    const config = analyzeCharacterSprite(pixels, 32, 32, 'toy-rounded')

    expect(config.enabled).toBe(true)
    expect(config.preset).toBe('toy-rounded')

    const kinds = new Set(config.parts.map((p) => p.kind))
    expect(kinds).toContain('hat')
    expect(kinds).toContain('head')
    expect(kinds).toContain('eyes')
    expect(kinds).toContain('nose')
    expect(kinds).toContain('mustache')
    expect(kinds).toContain('torso')
    expect(kinds).toContain('leftArm')
    expect(kinds).toContain('rightArm')
    expect(kinds).toContain('leftLeg')
    expect(kinds).toContain('rightLeg')
    expect(kinds).toContain('leftShoe')
    expect(kinds).toContain('rightShoe')
    expect(config.parts.length).toBeGreaterThanOrEqual(12)

    const byKind = new Map(config.parts.map((p) => [p.kind, p]))
    const hat = byKind.get('hat')!
    const head = byKind.get('head')!
    const nose = byKind.get('nose')!
    const mustache = byKind.get('mustache')!
    const torso = byKind.get('torso')!
    const leftArm = byKind.get('leftArm')!
    const rightArm = byKind.get('rightArm')!
    const leftLeg = byKind.get('leftLeg')!
    const rightLeg = byKind.get('rightLeg')!
    const leftShoe = byKind.get('leftShoe')!
    const rightShoe = byKind.get('rightShoe')!

    // Vertical & horizontal anatomical ordering + clean Hat trim separation + Hair backColor
    expect(hat.bounds.y).toBeLessThan(head.bounds.y)
    expect(hat.bounds.y + hat.bounds.height).toBe(head.bounds.y)
    expect(hat.bounds.height).toBe(6)
    expect(head.backColor).toBe('#5c3a21')
    expect(head.bounds.y).toBeLessThan(torso.bounds.y)
    expect(nose.bounds.y).toBeGreaterThan(head.bounds.y)
    expect(mustache.bounds.y).toBeGreaterThanOrEqual(nose.bounds.y + nose.bounds.height)
    expect(leftArm.bounds.x + leftArm.bounds.width).toBeLessThanOrEqual(torso.bounds.x)
    expect(rightArm.bounds.x).toBeGreaterThanOrEqual(torso.bounds.x + torso.bounds.width)
    expect(leftLeg.bounds.x + leftLeg.bounds.width).toBeLessThan(rightLeg.bounds.x)
    expect(leftShoe.bounds.y).toBeGreaterThan(leftLeg.bounds.y)
    expect(rightShoe.bounds.y).toBeGreaterThan(rightLeg.bounds.y)
  })

  it('builds genuinely volumetric multi-part 3D character meshes with protrusions, non-mirrored eyes, thinner torso, and separated feet/legs', () => {
    const { doc: rawDoc } = makeBenchmarkDocument(false)
    const character = analyzeDocumentCharacter(rawDoc, rawDoc.activeFrameId, {
      preset: 'toy-rounded',
    })
    const settings = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'character',
      character,
    })
    const doc = { ...rawDoc, threeD: settings }
    const model = buildDocument3DModel(doc, doc.activeFrameId, projectSettingsToGenerationOptions(settings))
    const meshes = collectMeshes(model)

    const expectedNames = [
      'Char_Hat',
      'Char_Head',
      'Char_Eyes',
      'Char_Nose',
      'Char_Mustache',
      'Char_Torso',
      'Char_Left_Arm',
      'Char_Right_Arm',
      'Char_Left_Leg',
      'Char_Right_Leg',
      'Char_Left_Shoe',
      'Char_Right_Shoe',
    ]

    expect(meshes.size).toBeGreaterThanOrEqual(12)
    for (const name of expectedNames) {
      const mesh = meshes.get(name)
      expect(mesh, `Missing reconstructed mesh ${name}`).toBeDefined()
      assertValidGeometry(mesh!)
    }

    const hatBox = measureMeshBox(meshes.get('Char_Hat')!)
    const headBox = measureMeshBox(meshes.get('Char_Head')!)
    const eyesMesh = meshes.get('Char_Eyes')!
    const eyesBox = measureMeshBox(eyesMesh)
    const noseBox = measureMeshBox(meshes.get('Char_Nose')!)
    const mustacheBox = measureMeshBox(meshes.get('Char_Mustache')!)
    const torsoBox = measureMeshBox(meshes.get('Char_Torso')!)
    const leftLegBox = measureMeshBox(meshes.get('Char_Left_Leg')!)
    const rightLegBox = measureMeshBox(meshes.get('Char_Right_Leg')!)
    const leftShoeBox = measureMeshBox(meshes.get('Char_Left_Shoe')!)
    const rightShoeBox = measureMeshBox(meshes.get('Char_Right_Shoe')!)

    // Protrusions: Nose and Mustache protrude past Head front; Nose sits prouder than Mustache
    expect(noseBox.max.z).toBeGreaterThan(headBox.max.z)
    expect(mustacheBox.max.z).toBeGreaterThan(headBox.max.z)
    expect(noseBox.max.z).toBeGreaterThan(mustacheBox.max.z)

    // Hat overhangs forehead via forward brim
    expect(hatBox.max.z).toBeGreaterThan(headBox.max.z)

    // Proportions: Torso is meaningfully thinner in Z than Head
    const headDepthZ = headBox.max.z - headBox.min.z
    const torsoDepthZ = torsoBox.max.z - torsoBox.min.z
    expect(torsoDepthZ).toBeLessThan(headDepthZ * 0.85)

    // Shoes step forward along +Z beyond Legs, and Left/Right Legs are physically separated in X
    expect(leftShoeBox.max.z).toBeGreaterThan(leftLegBox.max.z)
    expect(rightShoeBox.max.z).toBeGreaterThan(rightLegBox.max.z)
    expect(leftLegBox.max.x).toBeLessThan(rightLegBox.min.x)

    // Front-only Eyes: zero Eye geometry behind center or mirrored onto Head -Z back
    const voxelSize = 4.0 / 32
    expect(eyesBox.min.z).toBeGreaterThan(headBox.max.z - voxelSize * 1.1)
    expect(eyesBox.min.z).toBeGreaterThan(0)

    const headPos = meshes.get('Char_Head')!.geometry.getAttribute('position') as THREE.BufferAttribute
    const headNorm = meshes.get('Char_Head')!.geometry.getAttribute('normal') as THREE.BufferAttribute
    const headCol = meshes.get('Char_Head')!.geometry.getAttribute('color') as THREE.BufferAttribute
    let backFaceVerts = 0
    for (let i = 0; i < headPos.count; i += 1) {
      if (headNorm.getZ(i) < -0.5) {
        backFaceVerts += 1
        // Eye dark indigo (#1a2238) must NEVER appear on the -Z back of the head
        const rLinear = headCol.getX(i)
        const gLinear = headCol.getY(i)
        const bLinear = headCol.getZ(i)
        const isDarkBlueEye = rLinear < 0.03 && gLinear < 0.03 && bLinear > 0.025 && bLinear < 0.07
        expect(isDarkBlueEye).toBe(false)
      }
    }
    expect(backFaceVerts).toBeGreaterThan(0)

    disposeObject3D(model)
  })

  it('applies custom backColor cleanly to -Z faces and excludes uniform paper background layers', () => {
    const { doc: rawDoc } = makeBenchmarkDocument(true)
    expect(isUniformFullCanvasBaseLayer(rawDoc, rawDoc.activeFrameId)).toBe(true)

    const analyzed = analyzeDocumentCharacter(rawDoc, rawDoc.activeFrameId, {
      excludePaperBackground: true,
      preset: 'toy-block',
    })
    const customParts = analyzed.parts.map((p) =>
      p.kind === 'torso' ? { ...p, backColor: '#e63946' } : p,
    )
    const settings = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'character',
      excludePaperBackground: true,
      character: { ...analyzed, parts: customParts },
    })
    const doc = { ...rawDoc, threeD: settings }
    const model = buildDocument3DModel(doc, doc.activeFrameId, projectSettingsToGenerationOptions(settings))
    const torsoMesh = collectMeshes(model).get('Char_Torso')!
    expect(torsoMesh).toBeDefined()

    const torsoNorm = torsoMesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    const torsoCol = torsoMesh.geometry.getAttribute('color') as THREE.BufferAttribute
    const expectedColor = new THREE.Color('#e63946')
    let matchedBackRed = 0
    for (let i = 0; i < torsoNorm.count; i += 1) {
      if (torsoNorm.getZ(i) < -0.7) {
        if (
          Math.abs(torsoCol.getX(i) - expectedColor.r) < 0.02 &&
          Math.abs(torsoCol.getY(i) - expectedColor.g) < 0.02 &&
          Math.abs(torsoCol.getZ(i) - expectedColor.b) < 0.02
        ) {
          matchedBackRed += 1
        }
      }
    }
    expect(matchedBackRed).toBeGreaterThan(0)

    disposeObject3D(model)
  })

  it('roundtrips threeD.character through .pxlb serialization and exports a valid multi-mesh binary GLB', async () => {
    const { doc: rawDoc } = makeBenchmarkDocument(false)
    const character = analyzeDocumentCharacter(rawDoc, rawDoc.activeFrameId, {
      preset: 'toy-rounded',
    })
    const settings = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'character',
      character,
    })
    const doc = { ...rawDoc, threeD: settings }

    const json = serializeDocument(doc)
    const reopened = deserializeDocument(json)
    expect(reopened).not.toBeNull()
    expect(reopened!.threeD?.workflow).toBe('character')
    expect(reopened!.threeD?.character?.enabled).toBe(true)
    expect(reopened!.threeD?.character?.parts.length).toBe(character.parts.length)

    const noseBefore = character.parts.find((p) => p.kind === 'nose')!
    const noseAfter = reopened!.threeD!.character!.parts.find((p) => p.kind === 'nose')!
    expect(noseAfter.bounds).toEqual(noseBefore.bounds)
    expect(noseAfter.role).toBe('protrusion')

    const glbBlob = await exportDocumentToGlb(
      reopened!,
      reopened!.activeFrameId,
      projectSettingsToGenerationOptions(reopened!.threeD),
    )
    const glbBuffer = await glbBlob.arrayBuffer()
    const bytes = new Uint8Array(glbBuffer)
    expect(String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)).toBe('glTF')

    const view = new DataView(glbBuffer)
    const jsonLen = view.getUint32(12, true)
    const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as {
      nodes?: Array<{ name?: string }>
      meshes?: Array<{
        name?: string
        primitives?: Array<{ attributes?: Record<string, number> }>
      }>
    }
    const allNames = new Set([
      ...(gltf.nodes ?? []).map((n) => n.name).filter(Boolean),
      ...(gltf.meshes ?? []).map((m) => m.name).filter(Boolean),
    ])
    expect((gltf.meshes ?? []).length).toBeGreaterThanOrEqual(12)
    expect(allNames.has('Char_Head')).toBe(true)
    expect(allNames.has('Char_Nose')).toBe(true)
    expect(allNames.has('Char_Mustache')).toBe(true)
    expect(
      gltf.meshes!.every((m) =>
        (m.primitives ?? []).every((prim) => typeof prim.attributes?.COLOR_0 === 'number'),
      ),
    ).toBe(true)
  })

  it('preserves indexed8 cream shoes, torso details, and hat trim on a matching solid cream Base layer', async () => {
    const CREAM = '#f5e6c8'
    const CREAM_RGB: [number, number, number] = [245, 230, 200]
    const snap = createEditorDocument(32, 32, 'Cream Explorer', undefined, 'indexed8', {
      kind: 'solid',
      color: CREAM,
    })
    let doc = snap.document
    const layer2 = snap.activeLayerId

    const paintRectUpper = (hex: string, x0: number, y0: number, x1: number, y1: number) => {
      const res = resolveColorIndex(doc, hex, 1)!
      expect(res.index).toBeGreaterThanOrEqual(1)
      doc = res.document
      for (let y = y0; y <= y1; y += 1) {
        doc = paintSegment(
          { document: doc, activeLayerId: layer2 },
          { x: x0, y },
          { x: x1, y },
          res.index,
        )
      }
    }

    // Hat with cream band, Face, Navy Torso with cream emblem, Arms, Pants, and Cream Shoes
    paintRectUpper('#2a9d8f', 11, 2, 20, 4)
    paintRectUpper(CREAM, 11, 5, 20, 5)
    paintRectUpper('#1f7a6f', 9, 6, 22, 7)
    paintRectUpper('#f4c29f', 11, 8, 20, 14)
    paintRectUpper('#1a2238', 13, 9, 13, 10)
    paintRectUpper('#1a2238', 18, 9, 18, 10)
    paintRectUpper('#3d2314', 13, 13, 18, 13)
    paintRectUpper('#2b3a55', 11, 15, 20, 22)
    paintRectUpper(CREAM, 14, 17, 17, 18) // enclosed cream torso emblem
    paintRectUpper('#2a9d8f', 8, 15, 10, 21)
    paintRectUpper('#2a9d8f', 21, 15, 23, 21)
    paintRectUpper('#3b6ea5', 11, 23, 14, 26)
    paintRectUpper('#3b6ea5', 17, 23, 20, 26)
    paintRectUpper(CREAM, 10, 27, 14, 29) // left cream shoe
    paintRectUpper(CREAM, 17, 27, 21, 29) // right cream shoe

    expect(isUniformFullCanvasBaseLayer(doc, doc.activeFrameId)).toBe(true)

    const character = analyzeDocumentCharacter(doc, doc.activeFrameId, {
      excludePaperBackground: true,
      preset: 'toy-rounded',
    })
    const leftShoe = character.parts.find((p) => p.kind === 'leftShoe')
    const rightShoe = character.parts.find((p) => p.kind === 'rightShoe')
    expect(leftShoe).toBeDefined()
    expect(rightShoe).toBeDefined()
    expect(leftShoe!.bounds.y).toBeGreaterThanOrEqual(27)
    expect(leftShoe!.sideColor?.toLowerCase()).toBe(CREAM)
    expect(rightShoe!.sideColor?.toLowerCase()).toBe(CREAM)

    const settings = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'character',
      excludePaperBackground: true,
      character,
    })
    const model = buildDocument3DModel(
      { ...doc, threeD: settings },
      doc.activeFrameId,
      projectSettingsToGenerationOptions(settings),
    )
    const meshes = collectMeshes(model)
    expect(meshes.has('Char_Left_Shoe')).toBe(true)
    expect(meshes.has('Char_Right_Shoe')).toBe(true)
    expect(meshes.has('Char_Torso')).toBe(true)

    const countLinearMatches = (mesh: THREE.Mesh, targetRgb: readonly [number, number, number]): number => {
      const [tr, tg, tb] = targetRgb
      const target = new THREE.Color().setRGB(tr / 255, tg / 255, tb / 255, THREE.SRGBColorSpace)
      const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute
      let hits = 0
      for (let i = 0; i < col.count; i += 1) {
        if (
          Math.abs(col.getX(i) - target.r) < 0.03 &&
          Math.abs(col.getY(i) - target.g) < 0.03 &&
          Math.abs(col.getZ(i) - target.b) < 0.03
        ) {
          hits += 1
        }
      }
      return hits
    }

    expect(countLinearMatches(meshes.get('Char_Left_Shoe')!, CREAM_RGB)).toBeGreaterThan(0)
    expect(countLinearMatches(meshes.get('Char_Right_Shoe')!, CREAM_RGB)).toBeGreaterThan(0)
    expect(countLinearMatches(meshes.get('Char_Torso')!, CREAM_RGB)).toBeGreaterThan(0)
    expect(countLinearMatches(meshes.get('Char_Hat')!, CREAM_RGB)).toBeGreaterThan(0)

    const glb = await exportDocumentToGlb(
      { ...doc, threeD: settings },
      doc.activeFrameId,
      projectSettingsToGenerationOptions(settings),
    )
    const glbBuf = await glb.arrayBuffer()
    const jsonLen = new DataView(glbBuf).getUint32(12, true)
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(glbBuf, 20, jsonLen))) as {
      nodes?: Array<{ name?: string }>
      meshes?: Array<{ name?: string }>
    }
    const glbNames = new Set([
      ...(gltf.nodes ?? []).map((n) => n.name).filter(Boolean),
      ...(gltf.meshes ?? []).map((m) => m.name).filter(Boolean),
    ])
    expect(glbNames.has('Char_Left_Shoe')).toBe(true)
    expect(glbNames.has('Char_Right_Shoe')).toBe(true)
    disposeObject3D(model)
  })

  it('handles single-layer opaque cream backgrounds via spatial connectivity while preserving enclosed cream details, disconnected parts, and partial border contacts', () => {
    const W = 32
    const H = 32
    const CREAM: [number, number, number] = [245, 230, 200]
    const OUTLINE: [number, number, number] = [28, 24, 32]
    const SKIN: [number, number, number] = [240, 194, 158]
    const NAVY: [number, number, number] = [43, 58, 85]

    const makeOpaqueCreamCanvas = (): Uint8ClampedArray => {
      const px = new Uint8ClampedArray(W * H * 4)
      for (let i = 0; i < W * H; i += 1) {
        px[i * 4] = CREAM[0]
        px[i * 4 + 1] = CREAM[1]
        px[i * 4 + 2] = CREAM[2]
        px[i * 4 + 3] = 255
      }
      return px
    }

    const fillPx = (
      px: Uint8ClampedArray,
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      rgb: readonly [number, number, number],
    ) => {
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const off = (y * W + x) * 4
          px[off] = rgb[0]
          px[off + 1] = rgb[1]
          px[off + 2] = rgb[2]
          px[off + 3] = 255
        }
      }
    }

    // 1. Opaque cream canvas with:
    // - Disconnected floating outlined cream crown at y=2..5 (separated by cream gap y=6..7)
    // - Head y=8..14, Torso y=15..22 with enclosed cream emblem (14..17, 17..19)
    // - Left/right legs + dark-outlined cream shoes touching the bottom canvas boundary (y=27..31)!
    const px = makeOpaqueCreamCanvas()
    fillPx(px, 12, 2, 19, 5, OUTLINE)
    fillPx(px, 13, 3, 18, 4, CREAM) // disconnected interior cream crown

    fillPx(px, 11, 8, 20, 14, SKIN)
    fillPx(px, 13, 9, 13, 10, OUTLINE)
    fillPx(px, 18, 9, 18, 10, OUTLINE)
    fillPx(px, 11, 15, 20, 22, NAVY)
    fillPx(px, 14, 17, 17, 19, CREAM) // enclosed cream chest emblem

    fillPx(px, 11, 23, 14, 26, NAVY)
    fillPx(px, 17, 23, 20, 26, NAVY)

    // Left outlined cream shoe touching canvas bottom y=31 (no dark bottom edge on y=31!)
    fillPx(px, 9, 27, 15, 31, OUTLINE)
    fillPx(px, 10, 28, 14, 31, CREAM)
    // Right outlined cream shoe touching canvas bottom y=31
    fillPx(px, 16, 27, 22, 31, OUTLINE)
    fillPx(px, 17, 28, 21, 31, CREAM)

    const fg = extractCharacterForegroundPixels(px, W, H, { baseColorHint: '#f5e6c8' })
    // Exterior corners excluded
    expect(fg[3]).toBe(0)
    expect(fg[(W - 1) * 4 + 3]).toBe(0)
    expect(fg[(5 * W + 2) * 4 + 3]).toBe(0)
    // Disconnected floating cream crown interior preserved
    expect(fg[(3 * W + 15) * 4 + 3]).toBe(255)
    // Enclosed cream chest emblem preserved
    expect(fg[(18 * W + 15) * 4 + 3]).toBe(255)
    // Boundary-touching cream shoes at y=31 preserved (not flood-filled from border!)
    expect(fg[(31 * W + 12) * 4 + 3]).toBe(255)
    expect(fg[(31 * W + 19) * 4 + 3]).toBe(255)

    // Verify 3D build from flattened single-layer document produces compact character (not 32x32 brick)
    const singleSnap = createEditorDocument(W, H, 'Single Opaque', undefined, 'rgba8', {
      kind: 'transparent',
    })
    let doc = singleSnap.document
    const baseId = doc.rootLayerIds[0]!
    const baseCel = Object.values(doc.cels).find((c) => c.layerId === baseId)!
    doc = setCelBuffer(doc, baseCel.id, createPixelBufferFromBytes('rgba8', W, H, px))
    const cfg = analyzeDocumentCharacter(doc, doc.activeFrameId, {
      excludePaperBackground: true,
      preset: 'toy-block',
    })
    expect(cfg.parts.length).toBeGreaterThanOrEqual(5)
    const head = cfg.parts.find((p) => p.kind === 'head')
    expect(head).toBeDefined()
    expect(head!.bounds.width).toBeLessThan(W)

    const settings = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'character',
      excludePaperBackground: true,
      character: cfg,
    })
    const model = buildDocument3DModel(
      { ...doc, threeD: settings },
      doc.activeFrameId,
      projectSettingsToGenerationOptions(settings),
    )
    const meshes = collectMeshes(model)
    expect(meshes.has('Char_Torso')).toBe(true)
    const overallBox = new THREE.Box3().setFromObject(model)
    // Full 32-width canvas is 4.0 world units wide; character must stay narrower than canvas width!
    expect(overallBox.max.x - overallBox.min.x).toBeLessThan(3.5)
    disposeObject3D(model)

    // 2. Transparent background must never drop cream pixels even when palette[0] is cream
    const transPx = new Uint8ClampedArray(W * H * 4)
    fillPx(transPx, 10, 27, 14, 29, CREAM)
    fillPx(transPx, 11, 15, 20, 22, CREAM)
    const fgTrans = extractCharacterForegroundPixels(transPx, W, H, {
      baseColorHint: '#f5e6c8',
    })
    expect(fgTrans[(28 * W + 12) * 4 + 3]).toBe(255)
    expect(fgTrans[(18 * W + 15) * 4 + 3]).toBe(255)
  })
})

