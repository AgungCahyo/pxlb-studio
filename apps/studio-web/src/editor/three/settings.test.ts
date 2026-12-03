import { describe, expect, it } from 'vitest'
import { addLayer, PROJECT_FORMAT_VERSION } from '@pxlb/document'
import { createEditorDocument } from '../model'
import { deserializeDocument, serializeDocument } from '../persistence'
import {
  DEFAULT_3D_SETTINGS,
  normalizeBevelSettings,
  normalizeProject3DSettings,
  resolveEffectiveGenerator,
  syncSettingsWithGenerator,
} from './settings'

describe('PXLB 3D Settings Normalization & Hidden-Value Preservation', () => {
  it('preserves hidden generator, bevel, material, and layer role values when switching generators and workflows', () => {
    const customBevel = normalizeBevelSettings({
      enabled: true,
      mode: 'smooth',
      levelPreset: 'triple',
      profile: 'convex',
      width: 1.15,
      depth: 0.62,
      segments: 7,
      previewQuality: 'high',
    })

    const initial = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'character',
      generator: 'extruded',
      surfaceMode: 'texture',
      roughness: 0.18,
      metalness: 0.64,
      bevel: true,
      bevelSettings: customBevel,
      inflateCurve: 'pillow',
      inflateSmoothness: 0.75,
      inflateBothSides: false,
      latheSegments: 36,
      latheAxisX: 12.5,
      backFaceMode: 'solid-edge',
      layerRoles: {
        head: {
          role: 'part',
          generator: 'inflate',
          zOffset: 0.4,
          depthScale: 1.3,
          backSourceLayerId: 'head_back',
          mirrorX: false,
          offsetX: -0.5,
          offsetY: 0.25,
          tiltDeg: 8,
        },
        eyes: {
          role: 'surface-detail',
          targetLayerId: 'head',
          projectionSide: 'front-only',
        },
      },
    })

    // Cycle through every generator (hiding bevel in inflate/lathe, hiding inflate/lathe options in voxels/layered)
    const afterInflate = syncSettingsWithGenerator(initial, 'inflate')
    const afterLathe = syncSettingsWithGenerator(afterInflate, 'lathe')
    const afterVoxels = syncSettingsWithGenerator(afterLathe, 'voxels')
    const afterLayered = syncSettingsWithGenerator(afterVoxels, 'layered')
    const backToExtruded = syncSettingsWithGenerator(afterLayered, 'extruded')

    expect(backToExtruded.bevelSettings?.levelPreset).toBe('triple')
    expect(backToExtruded.bevelSettings?.mode).toBe('smooth')
    expect(backToExtruded.bevelSettings?.profile).toBe('convex')
    expect(backToExtruded.bevelSettings?.width).toBeCloseTo(1.15, 2)
    expect(backToExtruded.inflateCurve).toBe('pillow')
    expect(backToExtruded.inflateSmoothness).toBeCloseTo(0.75, 2)
    expect(backToExtruded.inflateBothSides).toBe(false)
    expect(backToExtruded.latheSegments).toBe(36)
    expect(backToExtruded.latheAxisX).toBe(12.5)
    expect(backToExtruded.backFaceMode).toBe('solid-edge')
    expect(backToExtruded.surfaceMode).toBe('texture')
    expect(backToExtruded.roughness).toBeCloseTo(0.18, 2)
    expect(backToExtruded.metalness).toBeCloseTo(0.64, 2)

    // Switch workflow character -> object -> character without erasing layerRoles
    const asObject = normalizeProject3DSettings({ ...backToExtruded, workflow: 'object' })
    const backToCharacter = normalizeProject3DSettings({ ...asObject, workflow: 'character' })
    expect(backToCharacter.layerRoles?.head?.generator).toBe('inflate')
    expect(backToCharacter.layerRoles?.head?.backSourceLayerId).toBe('head_back')
    expect(backToCharacter.layerRoles?.head?.tiltDeg).toBe(8)
    expect(backToCharacter.layerRoles?.eyes?.targetLayerId).toBe('head')
    expect(backToCharacter.layerRoles?.eyes?.projectionSide).toBe('front-only')
  })

  it('roundtrips full Project3DSettings & Layer3DRoleConfig across serializeDocument/deserializeDocument without bumping PROJECT_FORMAT_VERSION', () => {
    const snap = createEditorDocument(16, 16, 'Roundtrip3D', undefined, 'rgba8', {
      kind: 'transparent',
    })
    let doc = addLayer(snap.document, { name: 'Detail', kind: 'raster' })
    const baseLayerId = snap.activeLayerId
    const detailLayerId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!

    const rich3D = normalizeProject3DSettings({
      ...DEFAULT_3D_SETTINGS,
      workflow: 'object',
      generator: 'inflate',
      surfaceMode: 'texture',
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'smooth',
        levelPreset: 'double',
        profile: 'concave',
        width: 0.9,
        depth: 0.55,
      }),
      roughness: 0.14,
      metalness: 0.82,
      layerRoles: {
        [baseLayerId]: { role: 'part', generator: 'extruded', zOffset: 0.2, depthScale: 1.4, mirrorX: true },
        [detailLayerId]: { role: 'surface-detail', targetLayerId: baseLayerId, projectionSide: 'both' },
      },
    })

    doc = { ...doc, threeD: rich3D }
    expect(doc.projectVersion).toBe(PROJECT_FORMAT_VERSION)

    const json = serializeDocument(doc)
    const reopened = deserializeDocument(json)
    expect(reopened).not.toBeNull()
    expect(reopened!.projectVersion).toBe(PROJECT_FORMAT_VERSION)
    expect(reopened!.threeD?.workflow).toBe('object')
    expect(reopened!.threeD?.generator).toBe('inflate')
    expect(reopened!.threeD?.bevelSettings?.levelPreset).toBe('double')
    expect(reopened!.threeD?.bevelSettings?.profile).toBe('concave')
    expect(reopened!.threeD?.surfaceMode).toBe('texture')
    expect(reopened!.threeD?.roughness).toBeCloseTo(0.14, 2)
    expect(reopened!.threeD?.metalness).toBeCloseTo(0.82, 2)
    expect(reopened!.threeD?.layerRoles?.[baseLayerId]?.mirrorX).toBe(true)
    expect(reopened!.threeD?.layerRoles?.[detailLayerId]?.projectionSide).toBe('both')
  })

  it('normalizes legacy v1 project threeD payloads missing modern fields safely', () => {
    const legacy = normalizeProject3DSettings({
      mode: 'voxels',
      extrusionDepth: 2.2,
      layerSpacing: 0.9,
      bevel: false,
      finish: 'gloss',
    })

    expect(resolveEffectiveGenerator(legacy)).toBe('voxels')
    expect(legacy.workflow).toBe('object')
    expect(legacy.surfaceMode).toBe('vertex')
    expect(legacy.bevel).toBe(false)
    expect(legacy.bevelSettings?.enabled).toBe(false)
    expect(legacy.finish).toBe('gloss')
    expect(legacy.roughness).toBeCloseTo(0.24, 2)
    expect(legacy.metalness).toBeCloseTo(0.08, 2)
  })
})
