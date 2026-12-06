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
  const cacheKey = shouldCache
    ? buildEffectCacheKey(input, width, height, activeEffects, quality, options.selectionMask)
    : ''
  if (shouldCache) {
    const cached = effectRenderCache.get(cacheKey)
    if (cached !== null) {
      return new Uint8ClampedArray(cached)
    }
  }

  let current = input
  for (const fx of activeEffects) {
    const res = applySingleEffectWithFallback(current, width, height, fx, options)
    current = res.pixels
  }

  if (shouldCache && current !== input) {
    effectRenderCache.set(cacheKey, new Uint8ClampedArray(current))
  }
  return current
}

export function applyLayerScopedEffects(
  layerRgba: Uint8ClampedArray,
  width: number,
  height: number,
  layerId: Id,
  document: ProjectDocument,
  options: EffectApplyOptions = {},
): Uint8ClampedArray {
  const stack = document.effects
  if (!stack || stack.length === 0) return layerRgba
  const layerEffects = stack.filter(
    (fx) => fx.enabled && fx.scope === 'layer' && fx.targetLayerId === layerId,
  )
  if (layerEffects.length === 0) return layerRgba
  return applyEffectListToRgba(layerRgba, width, height, layerEffects, options)
}

export function hasActiveDocumentEffects(
  document: ProjectDocument,
  legacyPostProcessing: readonly PostProcessEffect[] = [],
): boolean {
  const hasDoc = Boolean(document.effects?.some((fx) => fx.enabled))
  if (hasDoc) return true
  return legacyPostProcessing.some((fx) => fx.enabled)
}

export function applyDocumentEffectStack(
  compositeRgba: Uint8ClampedArray,
  width: number,
  height: number,
  document: ProjectDocument,
  legacyPostProcessing: readonly PostProcessEffect[] = [],
  options: EffectApplyOptions & { readonly forceCpu?: boolean; readonly useCache?: boolean } = {},
): Uint8ClampedArray {
  const compositeEffects: DocumentEffect[] = []
  if (document.effects && document.effects.length > 0) {
    for (const fx of document.effects) {
      if (fx.enabled && fx.scope === 'composite') {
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
