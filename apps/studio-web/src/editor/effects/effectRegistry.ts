import {
  ALL_DOCUMENT_EFFECT_TYPES,
  createDocumentEffect,
  resolveEffectCategory,
  type DocumentEffect,
  type DocumentEffectParams,
  type DocumentEffectType,
  type EffectCategory,
  type EffectPreset,
} from '@pxlb/document'

export type EffectParamControlKey =
  | 'color'
  | 'secondColor'
  | 'gradientType'
  | 'intensity'
  | 'radius'
  | 'opacity'
  | 'spread'
  | 'blur'
  | 'angle'
  | 'distance'
  | 'length'
  | 'falloff'
  | 'threshold'
  | 'frequency'
  | 'position'
  | 'scale'
  | 'scanlineOpacity'
  | 'chromatic'
  | 'roundness'
  | 'blendMode'

export interface EffectDescriptor {
  readonly type: DocumentEffectType
  readonly category: EffectCategory
  readonly labelKey: string
  readonly descKey: string
  readonly controls: readonly EffectParamControlKey[]
  readonly supportsLightingMode: boolean
  readonly supportsBlendMode: boolean
}

export const EFFECT_DESCRIPTORS: Readonly<Record<DocumentEffectType, EffectDescriptor>> = {
  glow: {
    type: 'glow',
    category: 'lighting',
    labelKey: 'fx.type.glow',
    descKey: 'fx.desc.glow',
    controls: ['color', 'intensity', 'radius', 'opacity', 'spread', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  bloom: {
    type: 'bloom',
    category: 'lighting',
    labelKey: 'fx.type.bloom',
    descKey: 'fx.desc.bloom',
    controls: ['color', 'threshold', 'intensity', 'radius', 'opacity', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'inner-glow': {
    type: 'inner-glow',
    category: 'lighting',
    labelKey: 'fx.type.innerGlow',
    descKey: 'fx.desc.innerGlow',
    controls: ['color', 'intensity', 'radius', 'opacity', 'spread', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'outer-glow': {
    type: 'outer-glow',
    category: 'lighting',
    labelKey: 'fx.type.outerGlow',
    descKey: 'fx.desc.outerGlow',
    controls: ['color', 'intensity', 'radius', 'opacity', 'spread', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'light-beam': {
    type: 'light-beam',
    category: 'lighting',
    labelKey: 'fx.type.lightBeam',
    descKey: 'fx.desc.lightBeam',
    controls: ['color', 'intensity', 'opacity', 'angle', 'length', 'radius', 'spread', 'position', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'light-streak': {
    type: 'light-streak',
    category: 'lighting',
    labelKey: 'fx.type.lightStreak',
    descKey: 'fx.desc.lightStreak',
    controls: ['color', 'intensity', 'opacity', 'angle', 'length', 'radius', 'threshold', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'light-trail': {
    type: 'light-trail',
    category: 'lighting',
    labelKey: 'fx.type.lightTrail',
    descKey: 'fx.desc.lightTrail',
    controls: ['color', 'secondColor', 'intensity', 'opacity', 'angle', 'distance', 'length', 'radius', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'neon-line': {
    type: 'neon-line',
    category: 'lighting',
    labelKey: 'fx.type.neonLine',
    descKey: 'fx.desc.neonLine',
    controls: ['color', 'secondColor', 'intensity', 'radius', 'opacity', 'spread', 'threshold', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'light-rays': {
    type: 'light-rays',
    category: 'lighting',
    labelKey: 'fx.type.lightRays',
    descKey: 'fx.desc.lightRays',
    controls: ['color', 'intensity', 'opacity', 'length', 'frequency', 'position', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'lens-flare': {
    type: 'lens-flare',
    category: 'lighting',
    labelKey: 'fx.type.lensFlare',
    descKey: 'fx.desc.lensFlare',
    controls: ['color', 'secondColor', 'intensity', 'opacity', 'radius', 'frequency', 'scale', 'angle', 'position', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  emissive: {
    type: 'emissive',
    category: 'lighting',
    labelKey: 'fx.type.emissive',
    descKey: 'fx.desc.emissive',
    controls: ['color', 'intensity', 'radius', 'opacity', 'threshold', 'scale', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'drop-shadow': {
    type: 'drop-shadow',
    category: 'shadow',
    labelKey: 'fx.type.dropShadow',
    descKey: 'fx.desc.dropShadow',
    controls: ['color', 'opacity', 'angle', 'distance', 'blur', 'spread'],
    supportsLightingMode: true,
    supportsBlendMode: false,
  },
  'inner-shadow': {
    type: 'inner-shadow',
    category: 'shadow',
    labelKey: 'fx.type.innerShadow',
    descKey: 'fx.desc.innerShadow',
    controls: ['color', 'opacity', 'angle', 'distance', 'blur'],
    supportsLightingMode: true,
    supportsBlendMode: false,
  },
  'soft-shadow': {
    type: 'soft-shadow',
    category: 'shadow',
    labelKey: 'fx.type.softShadow',
    descKey: 'fx.desc.softShadow',
    controls: ['color', 'opacity', 'angle', 'distance', 'blur', 'spread'],
    supportsLightingMode: true,
    supportsBlendMode: false,
  },
  'hard-shadow': {
    type: 'hard-shadow',
    category: 'shadow',
    labelKey: 'fx.type.hardShadow',
    descKey: 'fx.desc.hardShadow',
    controls: ['color', 'opacity', 'angle', 'distance', 'frequency'],
    supportsLightingMode: true,
    supportsBlendMode: false,
  },
  'pixelated-glow': {
    type: 'pixelated-glow',
    category: 'stylization',
    labelKey: 'fx.type.pixelatedGlow',
    descKey: 'fx.desc.pixelatedGlow',
    controls: ['color', 'intensity', 'radius', 'opacity', 'frequency', 'spread', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'color-glow': {
    type: 'color-glow',
    category: 'stylization',
    labelKey: 'fx.type.colorGlow',
    descKey: 'fx.desc.colorGlow',
    controls: ['color', 'intensity', 'radius', 'opacity', 'spread', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'gradient-glow': {
    type: 'gradient-glow',
    category: 'stylization',
    labelKey: 'fx.type.gradientGlow',
    descKey: 'fx.desc.gradientGlow',
    controls: ['color', 'secondColor', 'intensity', 'radius', 'opacity', 'spread', 'angle', 'falloff', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  gradient: {
    type: 'gradient',
    category: 'stylization',
    labelKey: 'fx.type.gradient',
    descKey: 'fx.desc.gradient',
    controls: ['color', 'secondColor', 'gradientType', 'angle', 'scale', 'position', 'frequency', 'opacity', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'chromatic-glow': {
    type: 'chromatic-glow',
    category: 'stylization',
    labelKey: 'fx.type.chromaticGlow',
    descKey: 'fx.desc.chromaticGlow',
    controls: ['color', 'secondColor', 'intensity', 'radius', 'opacity', 'chromatic', 'angle', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  'light-diffusion': {
    type: 'light-diffusion',
    category: 'stylization',
    labelKey: 'fx.type.lightDiffusion',
    descKey: 'fx.desc.lightDiffusion',
    controls: ['color', 'intensity', 'opacity', 'blur', 'threshold', 'blendMode'],
    supportsLightingMode: true,
    supportsBlendMode: true,
  },
  crt: {
    type: 'crt',
    category: 'post',
    labelKey: 'addTools.extra.effectCrt',
    descKey: 'fx.desc.crt',
    controls: ['scanlineOpacity', 'chromatic'],
    supportsLightingMode: false,
    supportsBlendMode: false,
  },
  vignette: {
    type: 'vignette',
    category: 'post',
    labelKey: 'addTools.extra.effectVignette',
    descKey: 'fx.desc.vignette',
    controls: ['color', 'intensity', 'radius'],
    supportsLightingMode: false,
    supportsBlendMode: false,
  },
  'round-pixel': {
    type: 'round-pixel',
    category: 'post',
    labelKey: 'addTools.extra.effectRoundPixel',
    descKey: 'fx.desc.roundPixel',
    controls: ['roundness'],
    supportsLightingMode: false,
    supportsBlendMode: false,
  },
}

export function getEffectsByCategory(category: EffectCategory): readonly EffectDescriptor[] {
  return ALL_DOCUMENT_EFFECT_TYPES
    .filter((type) => resolveEffectCategory(type) === category)
    .map((type) => EFFECT_DESCRIPTORS[type])
}

export const BUILTIN_EFFECT_PRESETS: readonly EffectPreset[] = [
  {
    id: 'builtin_arcade_neon',
    name: 'Arcade Neon',
    builtIn: true,
    effects: [
      createDocumentEffect('neon-line', {
        id: 'preset_neon_1',
        lightingMode: 'pixelated',
        params: { color: '#ff36ab', secondColor: '#fff2fc', radius: 5, intensity: 135, threshold: 70 },
      }),
      createDocumentEffect('pixelated-glow', {
        id: 'preset_neon_2',
        lightingMode: 'pixelated',
        params: { color: '#5ce1ff', radius: 6, frequency: 3, intensity: 95, opacity: 80 },
      }),
    ],
  },
  {
    id: 'builtin_sunbeam',
    name: 'Morning Sunbeam',
    builtIn: true,
    effects: [
      createDocumentEffect('soft-shadow', {
        id: 'preset_sun_1',
        lightingMode: 'smooth',
        params: { color: '#1b1d36', angle: 130, distance: 4, blur: 6, opacity: 52 },
      }),
      createDocumentEffect('light-rays', {
        id: 'preset_sun_2',
        lightingMode: 'smooth',
        params: { color: '#ffe596', positionX: 28, positionY: 10, frequency: 7, length: 85, opacity: 70 },
      }),
      createDocumentEffect('bloom', {
        id: 'preset_sun_3',
        lightingMode: 'smooth',
        params: { threshold: 175, radius: 7, intensity: 85, opacity: 78 },
      }),
    ],
  },
  {
    id: 'builtin_cel_sprite',
    name: 'Crisp Sprite Rim',
    builtIn: true,
    effects: [
      createDocumentEffect('hard-shadow', {
        id: 'preset_sprite_1',
        lightingMode: 'pixelated',
        params: { color: '#121528', angle: 135, distance: 2, frequency: 1, opacity: 85 },
      }),
      createDocumentEffect('outer-glow', {
        id: 'preset_sprite_2',
        lightingMode: 'pixelated',
        params: { color: '#6effc8', radius: 4, spread: 30, intensity: 105, opacity: 85 },
      }),
    ],
  },
  {
    id: 'builtin_prism_dream',
    name: 'Prism Diffusion',
    builtIn: true,
    effects: [
      createDocumentEffect('chromatic-glow', {
        id: 'preset_prism_1',
        lightingMode: 'smooth',
        params: { color: '#52f0ff', secondColor: '#ff4eb8', radius: 6, chromatic: 3, intensity: 110 },
      }),
      createDocumentEffect('light-diffusion', {
        id: 'preset_prism_2',
        lightingMode: 'smooth',
        params: { color: '#fff4e8', blur: 8, threshold: 120, intensity: 90, opacity: 65 },
      }),
    ],
  },
  {
    id: 'builtin_ember_ember',
    name: 'Emissive Ember',
    builtIn: true,
    effects: [
      createDocumentEffect('emissive', {
        id: 'preset_ember_1',
        lightingMode: 'pixelated',
        params: { color: '#ff7a1f', threshold: 145, radius: 5, scale: 140, intensity: 125 },
      }),
      createDocumentEffect('gradient-glow', {
        id: 'preset_ember_2',
        lightingMode: 'smooth',
        params: { color: '#ffe066', secondColor: '#ff3b5c', radius: 7, intensity: 95, opacity: 78 },
      }),
    ],
  },
  {
    id: 'builtin_sunset_gradient',
    name: 'Sunset Gradient',
    builtIn: true,
    effects: [
      createDocumentEffect('gradient', {
        id: 'preset_sunset_1',
        lightingMode: 'pixelated',
        blendMode: 'overlay',
        params: {
          color: '#ff5e7e',
          secondColor: '#48b8ff',
          gradientType: 'linear',
          angle: 135,
          opacity: 75,
          frequency: 5,
        },
      }),
      createDocumentEffect('bloom', {
        id: 'preset_sunset_2',
        lightingMode: 'smooth',
        params: { threshold: 150, radius: 6, intensity: 85, opacity: 70 },
      }),
    ],
  },
]

export function patchEffectParams(
  effect: DocumentEffect,
  patch: Partial<DocumentEffectParams>,
): DocumentEffect {
  return {
    ...effect,
    params: {
      ...effect.params,
      ...patch,
    },
  }
}

const CUSTOM_EFFECT_PRESETS_KEY = 'pxlb.customEffectPresets.v1'

export function loadCustomEffectPresets(): readonly EffectPreset[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(CUSTOM_EFFECT_PRESETS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const result: EffectPreset[] = []
    for (const item of parsed) {
      if (
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { id?: unknown }).id === 'string' &&
        typeof (item as { name?: unknown }).name === 'string' &&
        Array.isArray((item as { effects?: unknown }).effects)
      ) {
        const cast = item as { id: string; name: string; effects: DocumentEffect[] }
        result.push({
          id: cast.id,
          name: cast.name.trim() || 'Custom Preset',
          builtIn: false,
          effects: cast.effects,
        })
      }
    }
    return result
  } catch {
    return []
  }
}

export function saveCustomEffectPreset(
  name: string,
  effects: readonly DocumentEffect[],
): readonly EffectPreset[] {
  const existing = loadCustomEffectPresets()
  const cleanName = name.trim() || `Preset ${existing.length + 1}`
  const entry: EffectPreset = {
    id: `custom_fx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    builtIn: false,
    effects: effects.map((fx) => ({
      ...fx,
      params: { ...fx.params },
    })),
  }
  const next = [entry, ...existing].slice(0, 32)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_EFFECT_PRESETS_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota issues gracefully
    }
  }
  return next
}

export function deleteCustomEffectPreset(id: string): readonly EffectPreset[] {
  const next = loadCustomEffectPresets().filter((p) => p.id !== id)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_EFFECT_PRESETS_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota issues gracefully
    }
  }
  return next
}

