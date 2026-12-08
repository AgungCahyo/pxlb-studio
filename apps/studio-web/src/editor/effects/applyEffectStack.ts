import {
  createDocumentEffect,
  type DocumentEffect,
  type Id,
  type ProjectDocument,
} from '@pxlb/document'
import type { PostProcessEffect } from '../pixquareTools'
import { buildEffectCacheKey, effectRenderCache } from './effectCache'
import type { EffectApplyOptions } from './effectKernels'
import { applySingleEffectWithFallback } from './webglEffects'

export function legacyPostProcessToDocumentEffect(legacy: PostProcessEffect): DocumentEffect {
  switch (legacy.type) {
    case 'crt':
      return createDocumentEffect('crt', {
        id: legacy.id,
        enabled: legacy.enabled,
        params: {
          scanlineOpacity: legacy.scanlineOpacity,
          chromatic: legacy.chromatic,
        },
      })
    case 'vignette':
      return createDocumentEffect('vignette', {
        id: legacy.id,
        enabled: legacy.enabled,
        params: {
          intensity: legacy.intensity,
          radius: legacy.radius,
        },
      })
    case 'bloom':
      return createDocumentEffect('bloom', {
        id: legacy.id,
        enabled: legacy.enabled,
        params: {
          threshold: legacy.threshold,
          intensity: legacy.intensity,
        },
      })
    case 'round-pixel':
      return createDocumentEffect('round-pixel', {
        id: legacy.id,
        enabled: legacy.enabled,
        params: {
          roundness: legacy.roundness,
        },
      })
  }
}

export function applyEffectListToRgba(
  input: Uint8ClampedArray,
  width: number,
  height: number,
  effects: readonly DocumentEffect[],
  options: EffectApplyOptions & { readonly forceCpu?: boolean; readonly useCache?: boolean } = {},
): Uint8ClampedArray {
  const activeEffects = effects.filter((fx) => fx.enabled)
  if (activeEffects.length === 0 || width <= 0 || height <= 0) {
    return input
  }
  const quality = options.quality ?? 'full'
  const shouldCache = options.useCache !== false && quality === 'full'
  const backendKey = options.forceCpu ? 'cpu' : 'auto'
  const fullKey = shouldCache
    ? `${backendKey}:${buildEffectCacheKey(input, width, height, activeEffects, quality, options.selectionMask)}`
    : ''
  if (shouldCache) {
    const cached = effectRenderCache.get(fullKey)
    if (cached !== null) {
      return new Uint8ClampedArray(cached)
    }
  }

  let current = input
  let startIndex = 0
  if (shouldCache && activeEffects.length > 1) {
    // Find longest cached prefix so editing top-of-stack effects skips recomputing earlier passes
    for (let len = activeEffects.length - 1; len >= 1; len -= 1) {
      const prefixKey = `${backendKey}:${buildEffectCacheKey(
        input,
        width,
        height,
        activeEffects.slice(0, len),
        quality,
        options.selectionMask,
      )}`
      const prefixHit = effectRenderCache.get(prefixKey)
      if (prefixHit !== null) {
        current = new Uint8ClampedArray(prefixHit)
        startIndex = len
        break
      }
    }
  }

  for (let i = startIndex; i < activeEffects.length; i += 1) {
    const fx = activeEffects[i]!
    const res = applySingleEffectWithFallback(current, width, height, fx, options)
    current = res.pixels
    if (shouldCache && i < activeEffects.length - 1) {
      const prefixKey = `${backendKey}:${buildEffectCacheKey(
        input,
        width,
        height,
        activeEffects.slice(0, i + 1),
        quality,
        options.selectionMask,
      )}`
      effectRenderCache.set(prefixKey, new Uint8ClampedArray(current))
    }
  }

  if (shouldCache && current !== input) {
    effectRenderCache.set(fullKey, new Uint8ClampedArray(current))
  }
  return current
}

export function applyLayerScopedEffects(
  layerRgba: Uint8ClampedArray,
  width: number,
  height: number,
  layerId: Id,
  document: ProjectDocument,
  options: EffectApplyOptions & { readonly forExport?: boolean } = {},
): Uint8ClampedArray {
  const stack = document.effects
  if (!stack || stack.length === 0) return layerRgba
  const layerEffects = stack.filter(
    (fx) =>
      fx.enabled &&
      (!options.forExport || fx.includeInExport !== false) &&
      fx.scope === 'layer' &&
      fx.targetLayerId === layerId,
  )
  if (layerEffects.length === 0) return layerRgba
  return applyEffectListToRgba(layerRgba, width, height, layerEffects, options)
}

export function hasActiveDocumentEffects(
  document: ProjectDocument,
  legacyPostProcessing: readonly PostProcessEffect[] = [],
  forExport = false,
): boolean {
  const hasDoc = Boolean(
    document.effects?.some((fx) => fx.enabled && (!forExport || fx.includeInExport !== false)),
  )
  if (hasDoc) return true
  return legacyPostProcessing.some((fx) => fx.enabled)
}

export function applyDocumentEffectStack(
  compositeRgba: Uint8ClampedArray,
  width: number,
  height: number,
  document: ProjectDocument,
  legacyPostProcessing: readonly PostProcessEffect[] = [],
  options: EffectApplyOptions & {
    readonly forceCpu?: boolean
    readonly useCache?: boolean
    readonly forExport?: boolean
  } = {},
): Uint8ClampedArray {
  const compositeEffects: DocumentEffect[] = []
  if (document.effects && document.effects.length > 0) {
    for (const fx of document.effects) {
      if (fx.enabled && (!options.forExport || fx.includeInExport !== false) && fx.scope === 'composite') {
        compositeEffects.push(fx)
      }
    }
  }
  if (legacyPostProcessing.length > 0) {
    const docIds = new Set((document.effects ?? []).map((fx) => fx.id))
    for (const legacy of legacyPostProcessing) {
      if (legacy.enabled && !docIds.has(legacy.id)) {
        compositeEffects.push(legacyPostProcessToDocumentEffect(legacy))
      }
    }
  }
  if (compositeEffects.length === 0) return compositeRgba
  return applyEffectListToRgba(compositeRgba, width, height, compositeEffects, options)
}
