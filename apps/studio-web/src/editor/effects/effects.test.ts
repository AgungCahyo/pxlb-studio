import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ALL_DOCUMENT_EFFECT_TYPES,
  LIGHTING_EFFECT_TYPES,
  SHADOW_EFFECT_TYPES,
  STYLIZATION_EFFECT_TYPES,
  addDocumentEffect,
  addLayer,
  createDocument,
  createDocumentEffect,
  duplicateDocumentEffect,
  findCel,
  normalizeDocumentEffects,
  normalizeEffectParams,
  removeDocumentEffect,
  removeLayer,
  reorderDocumentEffect,
  setCelBuffer,
  setDocumentEffects,
  updateDocumentEffect,
  validateEffectArray,
  type DocumentEffect,
  type DocumentEffectType,
} from '@pxlb/document'
import { commitWorkingBuffer, createWorkingPixelBuffer, writeRgbaPixel } from '@pxlb/engine'
import { commitHistory, createHistory, redoHistory, undoHistory } from '../history'
import { compositeDocument, type EditorSnapshot } from '../model'
import { deserializeDocument, serializeDocument } from '../persistence'
import { buildIsolatedLayerDocument } from '../controllers/useExportImportController'
import {
  applyDocumentEffectStack,
  applyEffectListToRgba,
  legacyPostProcessToDocumentEffect,
} from './applyEffectStack'
import { buildEffectCacheKey, effectRenderCache, evaluateEffectResourceBudget, hashBytesFast } from './effectCache'
import {
  BUILTIN_EFFECT_PRESETS,
  EFFECT_DESCRIPTORS,
  deleteCustomEffectPreset,
  getEffectsByCategory,
  loadCustomEffectPresets,
  saveCustomEffectPreset,
} from './effectRegistry'
import { applySingleEffectWithFallback, isWebGlEffectsSupported } from './webglEffects'

function makeTestSpriteBuffer(width = 32, height = 32): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4)
  // Paint a bright high-contrast 8x8 cross/emblem in the center on transparent background
  for (let y = 12; y < 20; y += 1) {
    for (let x = 12; x < 20; x += 1) {
      const idx = (y * width + x) * 4
      const isHighlight = x >= 14 && x <= 17 && y >= 14 && y <= 17
      buf[idx] = isHighlight ? 255 : 220
      buf[idx + 1] = isHighlight ? 245 : 90
      buf[idx + 2] = isHighlight ? 220 : 180
      buf[idx + 3] = 255
    }
  }
  return buf
}

function bufferSignature(buf: Uint8ClampedArray): string {
  let hash = 2166136261 >>> 0
  let nonZero = 0
  for (let i = 0; i < buf.length; i += 1) {
    const v = buf[i]!
    if (v !== 0) nonZero += 1
    hash = (hash ^ v) >>> 0
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return `${hash.toString(16)}:${nonZero}`
}

describe('Lighting & Visual Effects System', () => {
  beforeEach(() => {
    effectRenderCache.clear()
  })

  afterEach(() => {
    effectRenderCache.clear()
  })

  it('implements all 21 distinct Lighting, Shadow, and Stylization effects without duplicates', () => {
    expect(LIGHTING_EFFECT_TYPES).toHaveLength(11)
    expect(SHADOW_EFFECT_TYPES).toHaveLength(4)
    expect(STYLIZATION_EFFECT_TYPES).toHaveLength(6)

    const sprite = makeTestSpriteBuffer(32, 32)
    const baseSig = bufferSignature(sprite)
    const coreTypes: readonly DocumentEffectType[] = [
      ...LIGHTING_EFFECT_TYPES,
      ...SHADOW_EFFECT_TYPES,
      ...STYLIZATION_EFFECT_TYPES,
    ]
    const seenOutputs = new Map<string, DocumentEffectType>()

    for (const type of coreTypes) {
      const fx = createDocumentEffect(type, { id: `test_${type}` })
      const out = applyEffectListToRgba(sprite, 32, 32, [fx], { forceCpu: true, useCache: false })
      expect(out.length).toBe(sprite.length)
      const sig = bufferSignature(out)
      expect(sig, `Effect "${type}" must alter pixels on transparent sprite`).not.toBe(baseSig)
      const existing = seenOutputs.get(sig)
      expect(
        existing,
        `Effect "${type}" produced identical pixels to "${existing}"`,
      ).toBeUndefined()
      seenOutputs.set(sig, type)
    }

    expect(seenOutputs.size).toBe(21)
  })

  it('exposes contextual effect descriptors without irrelevant controls across all categories', () => {
    for (const type of ALL_DOCUMENT_EFFECT_TYPES) {
      const desc = EFFECT_DESCRIPTORS[type]
      expect(desc).toBeDefined()
      expect(desc.controls.length).toBeGreaterThan(0)
    }
    expect(getEffectsByCategory('lighting')).toHaveLength(11)
    expect(getEffectsByCategory('shadow')).toHaveLength(4)
    expect(getEffectsByCategory('stylization')).toHaveLength(6)
    expect(EFFECT_DESCRIPTORS['drop-shadow'].controls).not.toContain('threshold')
    expect(EFFECT_DESCRIPTORS['drop-shadow'].controls).not.toContain('scanlineOpacity')
    expect(EFFECT_DESCRIPTORS['drop-shadow'].supportsBlendMode).toBe(false)
    expect(EFFECT_DESCRIPTORS['light-beam'].controls).toContain('angle')
    expect(EFFECT_DESCRIPTORS['light-beam'].controls).toContain('position')
    expect(EFFECT_DESCRIPTORS['lens-flare'].controls).toContain('secondColor')
    expect(EFFECT_DESCRIPTORS['pixelated-glow'].controls).toContain('frequency')
    expect(EFFECT_DESCRIPTORS['gradient'].controls).toContain('gradientType')
    expect(EFFECT_DESCRIPTORS['gradient'].controls).toContain('secondColor')
  })

  it('distinguishes Pixelated Lighting from Smooth Lighting without forced AA', () => {
    const sprite = makeTestSpriteBuffer(32, 32)
    const smoothFx = createDocumentEffect('outer-glow', {
      id: 'glow_sm',
      lightingMode: 'smooth',
      params: { radius: 6, intensity: 120, color: '#44ffaa' },
    })
    const pixelFx = createDocumentEffect('outer-glow', {
      id: 'glow_px',
      lightingMode: 'pixelated',
      params: { radius: 6, intensity: 120, color: '#44ffaa' },
    })
    const smoothOut = applyEffectListToRgba(sprite, 32, 32, [smoothFx], { forceCpu: true, useCache: false })
    const pixelOut = applyEffectListToRgba(sprite, 32, 32, [pixelFx], { forceCpu: true, useCache: false })

    expect(bufferSignature(pixelOut)).not.toBe(bufferSignature(smoothOut))
    // Verify pixelated outer halo quantizes alpha into crisp stepped bands instead of continuous smooth ramp
    const outerAlphas = new Set<number>()
    for (let x = 1; x <= 11; x += 1) {
      const a = pixelOut[(16 * 32 + x) * 4 + 3]!
      if (a > 0) outerAlphas.add(a)
    }
    expect(outerAlphas.size).toBeGreaterThanOrEqual(1)
    expect(outerAlphas.size).toBeLessThanOrEqual(4)
  })

  it('responds to contextual parameter edits (color, radius, angle, blendMode) and enforces selectionOnly mask', () => {
    const sprite = makeTestSpriteBuffer(32, 32)
    const base = createDocumentEffect('drop-shadow', {
      id: 'shadow_1',
      params: { color: '#101424', angle: 135, distance: 4, blur: 2, opacity: 80 },
    })
    const rotated = {
      ...base,
      params: { ...base.params, angle: 315 },
    }
    const outA = applyEffectListToRgba(sprite, 32, 32, [base], { forceCpu: true, useCache: false })
    const outB = applyEffectListToRgba(sprite, 32, 32, [rotated], { forceCpu: true, useCache: false })
    expect(bufferSignature(outA)).not.toBe(bufferSignature(outB))

    // Enforce selectionOnly mask bounds strictly
    const mask = new Uint8Array(32 * 32)
    for (let y = 10; y < 22; y += 1) {
      for (let x = 16; x < 30; x += 1) {
        mask[y * 32 + x] = 1
      }
    }
    const maskedGlow = createDocumentEffect('glow', {
      id: 'glow_masked',
      selectionOnly: true,
      params: { radius: 8, intensity: 140, color: '#ffea55' },
    })
    const maskedOut = applyEffectListToRgba(sprite, 32, 32, [maskedGlow], {
      selectionMask: mask,
      forceCpu: true,
      useCache: false,
    })
    // Pixel left of the mask (x=10, y=16) must remain untouched transparent
    const outsideIdx = (16 * 32 + 10) * 4
    expect(maskedOut[outsideIdx + 3]).toBe(0)
    // Pixel right of sprite inside mask (x=21, y=16) receives glow
    const insideIdx = (16 * 32 + 21) * 4
    expect(maskedOut[insideIdx + 3]).toBeGreaterThan(0)
  })

  it('keeps original cel buffers immutable, integrates with Undo/Redo, and round-trips serialization', () => {
    let doc = createDocument({ width: 24, height: 24, colorMode: 'rgba8' })
    const baseLayerId = doc.rootLayerIds[0]!
    const cel = findCel(doc, baseLayerId, doc.activeFrameId)!
    const working = createWorkingPixelBuffer('rgba8', 24, 24)
    for (let y = 8; y < 14; y += 1) {
      for (let x = 8; x < 14; x += 1) {
        writeRgbaPixel(working, y * 24 + x, { r: 255, g: 180, b: 60, a: 255 })
      }
    }
    doc = setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
    const rawBytesBefore = findCel(doc, baseLayerId, doc.activeFrameId)!.buffer.data.toUint8Array()

    const fx1 = createDocumentEffect('glow', { id: 'fx_a' })
    const fx2 = createDocumentEffect('drop-shadow', { id: 'fx_b' })

    const snap0: EditorSnapshot = { document: doc, activeLayerId: baseLayerId }
    let history = createHistory(snap0)

    const doc1 = addDocumentEffect(doc, fx1)
    history = commitHistory(history, { document: doc1, activeLayerId: baseLayerId }, 'Add Glow')
    const doc2 = addDocumentEffect(doc1, fx2)
    history = commitHistory(history, { document: doc2, activeLayerId: baseLayerId }, 'Add Shadow')
    const doc3 = reorderDocumentEffect(doc2, 0, 1)
    history = commitHistory(history, { document: doc3, activeLayerId: baseLayerId }, 'Reorder Effects')
    const doc4 = duplicateDocumentEffect(doc3, fx1.id)
    expect(doc4.effects).toHaveLength(3)
    const doc5 = updateDocumentEffect(doc4, fx1.id, (fx) => ({
      ...fx,
      enabled: false,
      params: { ...fx.params, radius: 12 },
    }))
    expect(doc5.effects?.find((f) => f.id === fx1.id)?.enabled).toBe(false)
    const doc6 = removeDocumentEffect(doc5, fx2.id)
    expect(doc6.effects).toHaveLength(2)

    // Original cel pixel bytes untouched throughout every effect edit
    const rawBytesAfter = findCel(doc6, baseLayerId, doc6.activeFrameId)!.buffer.data.toUint8Array()
    expect(rawBytesAfter).toEqual(rawBytesBefore)
    expect(validateEffectArray(doc6.effects ?? [], doc6.layers)).toEqual([])

    // Undo/Redo walks stack identically via single document history
    history = undoHistory(history)
    expect(history.present.document.effects?.map((f) => f.id)).toEqual([fx1.id, fx2.id])
    history = undoHistory(history)
    expect(history.present.document.effects?.map((f) => f.id)).toEqual([fx1.id])
    history = redoHistory(history)
    expect(history.present.document.effects?.map((f) => f.id)).toEqual([fx1.id, fx2.id])

    // Serialization round-trip + backward compatibility
    const json = serializeDocument(doc5)
    const restored = deserializeDocument(json)
    expect(restored).not.toBeNull()
    expect(restored!.effects).toEqual(doc5.effects)

    // Legacy document without effects deserializes cleanly
    const legacyJson = JSON.stringify({ ...JSON.parse(json), effects: undefined })
    const legacyRestored = deserializeDocument(legacyJson)
    expect(legacyRestored).not.toBeNull()
    expect(legacyRestored!.effects).toBeUndefined()

    // Malformed effects normalize gracefully
    const normalized = normalizeDocumentEffects([
      null,
      { type: 'not-a-real-effect' },
      { type: 'bloom', id: 'dup', lightingMode: 'bogus', params: { radius: 999, color: 'bad' } },
      { type: 'glow', id: 'dup' },
    ])
    expect(normalized).toHaveLength(2)
    expect(normalized[0]!.id).toBe('dup')
    expect(normalized[1]!.id).not.toBe('dup')
    expect(normalized[0]!.params.radius).toBe(64)
    expect(normalized[0]!.lightingMode).toBe('smooth')
  })

  it('applies layer-scoped effects separately from composite-scoped effects and clears deleted layer targets', () => {
    let doc = createDocument({ width: 24, height: 24, colorMode: 'rgba8' })
    const bottomLayerId = doc.rootLayerIds[0]!
    doc = addLayer(doc, { name: 'Top Layer' })
    const topLayerId = doc.rootLayerIds[1]!

    // Paint small square on bottom layer and a different square on top layer
    const bottomCel = findCel(doc, bottomLayerId, doc.activeFrameId)!
    const bWork = createWorkingPixelBuffer('rgba8', 24, 24)
    writeRgbaPixel(bWork, 6 * 24 + 6, { r: 255, g: 255, b: 255, a: 255 })
    doc = setCelBuffer(doc, bottomCel.id, commitWorkingBuffer(bWork))

    const topCel = findCel(doc, topLayerId, doc.activeFrameId)!
    const tWork = createWorkingPixelBuffer('rgba8', 24, 24)
    writeRgbaPixel(tWork, 18 * 24 + 18, { r: 255, g: 255, b: 255, a: 255 })
    doc = setCelBuffer(doc, topCel.id, commitWorkingBuffer(tWork))

    const layerGlow = createDocumentEffect('glow', {
      id: 'fx_layer',
      scope: 'layer',
      targetLayerId: bottomLayerId,
      params: { color: '#ff2266', radius: 4, intensity: 140 },
    })
    doc = setDocumentEffects(doc, [layerGlow])

    const compWithLayerFx = compositeDocument(doc)
    // Neighbor of bottom pixel (6,7) should glow; neighbor of top pixel (18,19) should stay transparent
    expect(compWithLayerFx[(6 * 24 + 7) * 4 + 3]).toBeGreaterThan(0)
    expect(compWithLayerFx[(18 * 24 + 19) * 4 + 3]).toBe(0)

    // Isolated top layer composite skips bottom layer's effect cleanly
    const isolatedTop = buildIsolatedLayerDocument(doc, topLayerId)!
    const topComp = compositeDocument(isolatedTop)
    expect(topComp[(6 * 24 + 6) * 4 + 3]).toBe(0)
    expect(topComp[(18 * 24 + 18) * 4 + 3]).toBe(255)

    // Removing targeted layer migrates orphaned effect cleanly without validation errors
    const afterRemove = removeLayer(doc, bottomLayerId)
    expect(validateEffectArray(afterRemove.effects ?? [], afterRemove.layers)).toEqual([])
    expect(afterRemove.effects?.[0]?.targetLayerId).toBeNull()
    expect(afterRemove.effects?.[0]?.scope).toBe('composite')
  })

  it('supports built-in presets, custom localStorage presets, legacy migration, cache prefix reuse, CPU fallback, and budget warnings', () => {
    expect(BUILTIN_EFFECT_PRESETS.length).toBeGreaterThanOrEqual(4)
    for (const preset of BUILTIN_EFFECT_PRESETS) {
      expect(preset.effects.length).toBeGreaterThan(0)
    }

    // Shim localStorage for deterministic custom preset CRUD tests in Node
    const mem = new Map<string, string>()
    const originalStorage = (globalThis as { localStorage?: Storage }).localStorage
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => mem.set(k, String(v)),
        removeItem: (k: string) => mem.delete(k),
        clear: () => mem.clear(),
      },
    })
    try {
      const customFx = [createDocumentEffect('neon-line', { id: 'custom_1' })]
      const saved = saveCustomEffectPreset('Cyber Sign', customFx)
      expect(saved).toHaveLength(1)
      expect(loadCustomEffectPresets()[0]?.name).toBe('Cyber Sign')
      const afterDel = deleteCustomEffectPreset(saved[0]!.id)
      expect(afterDel).toHaveLength(0)
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalStorage,
      })
    }

    // Legacy conversion works cleanly
    const migrated = legacyPostProcessToDocumentEffect({
      id: 'leg_1',
      type: 'bloom',
      enabled: true,
      threshold: 165,
      radius: 6,
      intensity: 90,
    })
    expect(migrated.type).toBe('bloom')
    expect(migrated.params.threshold).toBe(165)

    // Cache hit & prefix cache population
    const sprite = makeTestSpriteBuffer(32, 32)
    const fxA = createDocumentEffect('glow', { id: 'cache_a' })
    const fxB = createDocumentEffect('drop-shadow', { id: 'cache_b' })
    const out1 = applyEffectListToRgba(sprite, 32, 32, [fxA, fxB], { forceCpu: true })
    // Both prefix [fxA] and full [fxA, fxB] should now be cached
    expect(effectRenderCache.size()).toBeGreaterThanOrEqual(2)
    const out2 = applyEffectListToRgba(sprite, 32, 32, [fxA, fxB], { forceCpu: true })
    expect(out2).toEqual(out1)

    const keyA = buildEffectCacheKey(sprite, 32, 32, [fxA, fxB], 'full')
    const keyB = buildEffectCacheKey(
      sprite,
      32,
      32,
      [fxA, { ...fxB, params: { ...fxB.params, blur: 9 } }],
      'full',
    )
    expect(keyA).not.toBe(keyB)
    const wide = new Uint8ClampedArray(160 * 160 * 4)
    const wideEdited = new Uint8ClampedArray(wide)
    wideEdited[1] = 255
    expect(hashBytesFast(wide)).not.toBe(hashBytesFast(wideEdited))

    // CPU fallback works cleanly even when WebGL2 is absent in Node
    expect(isWebGlEffectsSupported()).toBe(false)
    const pass = applySingleEffectWithFallback(sprite, 32, 32, fxA)
    expect(pass.backend).toBe('cpu')
    expect(pass.pixels).not.toEqual(sprite)

    // Resource budget flags heavy stacks
    const lightBudget = evaluateEffectResourceBudget(64, 64, [fxA])
    expect(lightBudget.heavy).toBe(false)
    const heavyBudget = evaluateEffectResourceBudget(1024, 1024, [fxA, fxB, fxA, fxB, fxA])
    expect(heavyBudget.heavy).toBe(true)
    expect(heavyBudget.exceedsRecommended).toBe(true)

    // Large sparse canvas performance sanity check (ROI skips empty margins)
    const docLarge = createDocument({ width: 512, height: 512, colorMode: 'rgba8' })
    const largeBuf = makeTestSpriteBuffer(512, 512)
    const t0 = performance.now()
    const largeRes = applyDocumentEffectStack(
      largeBuf,
      512,
      512,
      setDocumentEffects(docLarge, [createDocumentEffect('glow', { params: { radius: 8 } })]),
      [],
      { forceCpu: true, useCache: false },
    )
    const elapsedMs = performance.now() - t0
    expect(largeRes.length).toBe(512 * 512 * 4)
    expect(elapsedMs).toBeLessThan(1500)
  })

  it('produces unpremultiplied bright transparent halos without dark fringes and preserves neon-line AA edges', () => {
    // Paint an opaque pure-white 6x6 block at center of 32x32 transparent canvas
    const sprite = new Uint8ClampedArray(32 * 32 * 4)
    for (let y = 13; y < 19; y += 1) {
      for (let x = 13; x < 19; x += 1) {
        const off = (y * 32 + x) * 4
        sprite[off] = 255
        sprite[off + 1] = 255
        sprite[off + 2] = 255
        sprite[off + 3] = 255
      }
    }

    const auraEffects: readonly DocumentEffectType[] = [
      'glow',
      'bloom',
      'emissive',
      'chromatic-glow',
      'light-diffusion',
      'light-trail',
    ]
    for (const type of auraEffects) {
      const fx = createDocumentEffect(type, {
        id: `unpremul_${type}`,
        lightingMode: 'smooth',
        blendMode: 'add',
        params: {
          color: '#44aaff',
          secondColor: '#ff55aa',
          radius: 8,
          intensity: 120,
          opacity: 90,
          threshold: 100,
          length: 12,
          angle: 0,
        },
      })
      const out = applyEffectListToRgba(sprite, 32, 32, [fx], { forceCpu: true, useCache: false })
      let sampledHalo = 0
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          const off = (y * 32 + x) * 4
          if (sprite[off + 3] === 0 && out[off + 3]! > 0 && out[off + 3]! <= 80) {
            sampledHalo += 1
            const peak = Math.max(out[off]!, out[off + 1]!, out[off + 2]!)
            const minExpectedPeak = type === 'chromatic-glow' ? 100 : 180
            expect(peak, `Effect "${type}" produced dark halo fringe`).toBeGreaterThan(minExpectedPeak)
          }
        }
      }
      expect(sampledHalo, `Effect "${type}" must emit transparent halo pixels`).toBeGreaterThan(0)
    }

    // Semi-transparent AA border pixel must remain softer than solid core under neon-line
    const aaSprite = new Uint8ClampedArray(16 * 16 * 4)
    // Solid pixel at (8,8) and faint AA neighbor at (9,8)
    aaSprite[(8 * 16 + 8) * 4] = 255
    aaSprite[(8 * 16 + 8) * 4 + 1] = 255
    aaSprite[(8 * 16 + 8) * 4 + 2] = 255
    aaSprite[(8 * 16 + 8) * 4 + 3] = 255
    aaSprite[(8 * 16 + 9) * 4] = 255
    aaSprite[(8 * 16 + 9) * 4 + 1] = 255
    aaSprite[(8 * 16 + 9) * 4 + 2] = 255
    aaSprite[(8 * 16 + 9) * 4 + 3] = 48
    const neon = createDocumentEffect('neon-line', {
      id: 'aa_neon',
      blendMode: 'normal',
      params: { color: '#00ffff', secondColor: '#ffffff', radius: 4, intensity: 100, opacity: 80 },
    })
    const neonOut = applyEffectListToRgba(aaSprite, 16, 16, [neon], { forceCpu: true, useCache: false })
    expect(neonOut[(8 * 16 + 9) * 4 + 3]!).toBeLessThan(neonOut[(8 * 16 + 8) * 4 + 3]!)
  })

  it('renders gradient effect across linear/radial/reflected, smooth/pixelated bands, preserves alpha, and fixes trail/vignette/threshold regressions', () => {
    const sprite = makeTestSpriteBuffer(32, 32)
    const linFx = createDocumentEffect('gradient', {
      id: 'grad_lin',
      lightingMode: 'smooth',
      blendMode: 'normal',
      params: {
        color: '#ff0000',
        secondColor: '#0000ff',
        gradientType: 'linear',
        angle: 0,
        opacity: 100,
      },
    })
    const radFx = createDocumentEffect('gradient', {
      id: 'grad_rad',
      lightingMode: 'smooth',
      blendMode: 'normal',
      params: {
        color: '#ff0000',
        secondColor: '#0000ff',
        gradientType: 'radial',
        opacity: 100,
      },
    })
    const refFx = createDocumentEffect('gradient', {
      id: 'grad_ref',
      lightingMode: 'smooth',
      blendMode: 'normal',
      params: {
        color: '#ff0000',
        secondColor: '#0000ff',
        gradientType: 'reflected',
        angle: 0,
        opacity: 100,
      },
    })

    const outLin = applyEffectListToRgba(sprite, 32, 32, [linFx], { forceCpu: true, useCache: false })
    const outRad = applyEffectListToRgba(sprite, 32, 32, [radFx], { forceCpu: true, useCache: false })
    const outRef = applyEffectListToRgba(sprite, 32, 32, [refFx], { forceCpu: true, useCache: false })

    // Distinct spatial profiles and clean alpha preservation (transparent corner remains alpha=0)
    expect(bufferSignature(outLin)).not.toBe(bufferSignature(outRad))
    expect(bufferSignature(outLin)).not.toBe(bufferSignature(outRef))
    expect(bufferSignature(outRad)).not.toBe(bufferSignature(outRef))
    expect(outLin[3]).toBe(0)
    expect(outLin[(16 * 32 + 12) * 4]!).toBeGreaterThan(outLin[(16 * 32 + 19) * 4]!)
    expect(outLin[(16 * 32 + 19) * 4 + 2]!).toBeGreaterThan(outLin[(16 * 32 + 12) * 4 + 2]!)

    // Pixelated gradient quantizes colors into <= frequency bands
    const opaqueCanvas = new Uint8ClampedArray(32 * 32 * 4)
    for (let i = 0; i < 32 * 32; i += 1) {
      opaqueCanvas[i * 4] = 128
      opaqueCanvas[i * 4 + 1] = 128
      opaqueCanvas[i * 4 + 2] = 128
      opaqueCanvas[i * 4 + 3] = 255
    }
    const pixGrad = createDocumentEffect('gradient', {
      id: 'grad_pix',
      lightingMode: 'pixelated',
      blendMode: 'normal',
      params: {
        color: '#ff2244',
        secondColor: '#22ccff',
        gradientType: 'linear',
        angle: 0,
        frequency: 4,
        opacity: 100,
      },
    })
    const outPix = applyEffectListToRgba(opaqueCanvas, 32, 32, [pixGrad], { forceCpu: true, useCache: false })
    const uniqueColors = new Set<string>()
    for (let x = 0; x < 32; x += 1) {
      const off = x * 4
      uniqueColors.add(`${outPix[off]},${outPix[off + 1]},${outPix[off + 2]}`)
    }
    expect(uniqueColors.size).toBeGreaterThanOrEqual(2)
    expect(uniqueColors.size).toBeLessThanOrEqual(4)

    // Vignette allows 0..100 radius without clamping to 64
    expect(normalizeEffectParams('vignette', { radius: 88 }).radius).toBe(88)

    // Light-trail respects length and distance separately
    const trailShort = createDocumentEffect('light-trail', {
      id: 'trail_s',
      params: { angle: 0, distance: 0, length: 4 },
    })
    const trailLong = createDocumentEffect('light-trail', {
      id: 'trail_l',
      params: { angle: 0, distance: 0, length: 12 },
    })
    const trailShifted = createDocumentEffect('light-trail', {
      id: 'trail_shift',
      params: { angle: 0, distance: 4, length: 6 },
    })
    const outShort = applyEffectListToRgba(sprite, 32, 32, [trailShort], { forceCpu: true, useCache: false })
    const outLong = applyEffectListToRgba(sprite, 32, 32, [trailLong], { forceCpu: true, useCache: false })
    const outShifted = applyEffectListToRgba(sprite, 32, 32, [trailShifted], { forceCpu: true, useCache: false })
    expect(bufferSignature(outShort)).not.toBe(bufferSignature(outLong))
    expect(bufferSignature(outShort)).not.toBe(bufferSignature(outShifted))
    // At x=29, y=16 (10px past sprite right edge x=19): long (12px) reaches it, short (4px) does not
    expect(outLong[(16 * 32 + 29) * 4 + 3]).toBeGreaterThan(0)
    expect(outShort[(16 * 32 + 29) * 4 + 3]).toBe(0)

    // Opaque blue canvas triggers bloom at default threshold & light-rays visibly illuminates opaque canvas
    const blueOpaque = new Uint8ClampedArray(32 * 32 * 4)
    for (let i = 0; i < 32 * 32; i += 1) {
      blueOpaque[i * 4] = 40
      blueOpaque[i * 4 + 1] = 100
      blueOpaque[i * 4 + 2] = 255
      blueOpaque[i * 4 + 3] = 255
    }
    const raysOut = applyEffectListToRgba(
      blueOpaque,
      32,
      32,
      [createDocumentEffect('light-rays', { id: 'rays_opaque' })],
      { forceCpu: true, useCache: false },
    )
    expect(bufferSignature(raysOut)).not.toBe(bufferSignature(blueOpaque))

    const bloomBlue = applyEffectListToRgba(
      blueOpaque,
      32,
      32,
      [createDocumentEffect('bloom', { id: 'bloom_blue' })],
      { forceCpu: true, useCache: false },
    )
    expect(bufferSignature(bloomBlue)).not.toBe(bufferSignature(blueOpaque))

    // Serialization preserves gradientType
    const doc = setDocumentEffects(createDocument({ width: 16, height: 16, colorMode: 'rgba8' }), [radFx])
    const restored = deserializeDocument(serializeDocument(doc))
    expect(restored?.effects?.[0]?.params.gradientType).toBe('radial')
  })
})

