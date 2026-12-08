import { createIdFactory, type Id, type IdFactory } from './ids'

export const LIGHTING_EFFECT_TYPES = [
  'glow',
  'bloom',
  'inner-glow',
  'outer-glow',
  'light-beam',
  'light-streak',
  'light-trail',
  'neon-line',
  'light-rays',
  'lens-flare',
  'emissive',
] as const

export const SHADOW_EFFECT_TYPES = [
  'drop-shadow',
  'inner-shadow',
  'soft-shadow',
  'hard-shadow',
] as const

export const STYLIZATION_EFFECT_TYPES = [
  'pixelated-glow',
  'color-glow',
  'gradient-glow',
  'gradient',
  'chromatic-glow',
  'light-diffusion',
] as const

export const LEGACY_POST_EFFECT_TYPES = ['crt', 'vignette', 'round-pixel'] as const

export const ALL_DOCUMENT_EFFECT_TYPES = [
  ...LIGHTING_EFFECT_TYPES,
  ...SHADOW_EFFECT_TYPES,
  ...STYLIZATION_EFFECT_TYPES,
  ...LEGACY_POST_EFFECT_TYPES,
] as const

export type LightingEffectType = (typeof LIGHTING_EFFECT_TYPES)[number]
export type ShadowEffectType = (typeof SHADOW_EFFECT_TYPES)[number]
export type StylizationEffectType = (typeof STYLIZATION_EFFECT_TYPES)[number]
export type LegacyPostEffectType = (typeof LEGACY_POST_EFFECT_TYPES)[number]
export type DocumentEffectType = (typeof ALL_DOCUMENT_EFFECT_TYPES)[number]

export type EffectCategory = 'lighting' | 'shadow' | 'stylization' | 'post'
export type LightingRenderMode = 'pixelated' | 'smooth'
export type EffectScope = 'composite' | 'layer'
export type EffectBlendMode = 'normal' | 'add' | 'screen' | 'multiply' | 'overlay'
export type EffectFalloff = 'linear' | 'exponential' | 'inverse-square' | 'stepped'
export type EffectGradientType = 'linear' | 'radial' | 'reflected'

export interface DocumentEffectParams {
  readonly color: string
  readonly secondColor?: string
  readonly gradientType?: EffectGradientType
  readonly intensity: number
  readonly radius: number
  readonly opacity: number
  readonly spread?: number
  readonly blur?: number
  readonly angle?: number
  readonly distance?: number
  readonly length?: number
  readonly falloff?: EffectFalloff
  readonly threshold?: number
  readonly frequency?: number
  readonly positionX?: number
  readonly positionY?: number
  readonly scale?: number
  readonly scanlineOpacity?: number
  readonly chromatic?: number
  readonly roundness?: number
}

export interface DocumentEffect {
  readonly id: Id
  readonly type: DocumentEffectType
  readonly category: EffectCategory
  readonly name?: string
  readonly enabled: boolean
  readonly includeInExport?: boolean
  readonly lightingMode: LightingRenderMode
  readonly scope: EffectScope
  readonly targetLayerId: Id | null
  readonly selectionOnly?: boolean
  readonly blendMode: EffectBlendMode
  readonly params: DocumentEffectParams
}

export interface EffectPreset {
  readonly id: Id
  readonly name: string
  readonly builtIn?: boolean
  readonly createdAt?: string
  readonly effects: readonly DocumentEffect[]
}

const VALID_TYPE_SET = new Set<string>(ALL_DOCUMENT_EFFECT_TYPES)
const VALID_LIGHTING_MODE_SET = new Set<string>(['pixelated', 'smooth'])
const VALID_SCOPE_SET = new Set<string>(['composite', 'layer'])
const VALID_BLEND_SET = new Set<string>(['normal', 'add', 'screen', 'multiply', 'overlay'])
const VALID_FALLOFF_SET = new Set<string>(['linear', 'exponential', 'inverse-square', 'stepped'])
const VALID_GRADIENT_TYPE_SET = new Set<string>(['linear', 'radial', 'reflected'])
const HEX_RE = /^#[0-9a-fA-F]{6}$/

export function resolveEffectCategory(type: DocumentEffectType): EffectCategory {
  if ((LIGHTING_EFFECT_TYPES as readonly string[]).includes(type)) return 'lighting'
  if ((SHADOW_EFFECT_TYPES as readonly string[]).includes(type)) return 'shadow'
  if ((STYLIZATION_EFFECT_TYPES as readonly string[]).includes(type)) return 'stylization'
  return 'post'
}

export function isDocumentEffectType(value: unknown): value is DocumentEffectType {
  return typeof value === 'string' && VALID_TYPE_SET.has(value)
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, value))
}

function normalizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') return fallback
  const trimmed = hex.trim()
  if (HEX_RE.test(trimmed)) return trimmed.toLowerCase()
  return fallback
}

function numOr(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return clamp(value, min, max)
}

export function createDefaultEffectParams(type: DocumentEffectType): DocumentEffectParams {
  switch (type) {
    case 'glow':
      return {
        color: '#ffe066',
        intensity: 110,
        radius: 6,
        opacity: 85,
        spread: 15,
        falloff: 'exponential',
      }
    case 'bloom':
      return {
        color: '#ffffff',
        intensity: 85,
        radius: 8,
        opacity: 80,
        threshold: 150,
        falloff: 'exponential',
      }
    case 'inner-glow':
      return {
        color: '#66f2ff',
        intensity: 100,
        radius: 5,
        opacity: 80,
        spread: 10,
        falloff: 'linear',
      }
    case 'outer-glow':
      return {
        color: '#7cffb2',
        intensity: 115,
        radius: 7,
        opacity: 90,
        spread: 25,
        falloff: 'exponential',
      }
    case 'light-beam':
      return {
        color: '#fff1a8',
        intensity: 95,
        radius: 18,
        opacity: 75,
        spread: 32,
        angle: 55,
        length: 85,
        positionX: 25,
        positionY: 12,
        falloff: 'linear',
      }
    case 'light-streak':
      return {
        color: '#a8f9ff',
        intensity: 120,
        radius: 4,
        opacity: 90,
        angle: 0,
        length: 20,
        threshold: 145,
        falloff: 'exponential',
      }
    case 'light-trail':
      return {
        color: '#ff6bd6',
        secondColor: '#5ce1ff',
        intensity: 105,
        radius: 4,
        opacity: 85,
        angle: 200,
        distance: 0,
        length: 18,
        falloff: 'exponential',
      }
    case 'neon-line':
      return {
        color: '#ff36ab',
        secondColor: '#fff0fb',
        intensity: 130,
        radius: 6,
        opacity: 95,
        spread: 25,
        threshold: 90,
        falloff: 'inverse-square',
      }
    case 'light-rays':
      return {
        color: '#ffe599',
        intensity: 90,
        radius: 10,
        opacity: 72,
        length: 75,
        frequency: 8,
        positionX: 50,
        positionY: 15,
        falloff: 'linear',
      }
    case 'lens-flare':
      return {
        color: '#fff6d6',
        secondColor: '#74d7ff',
        intensity: 100,
        radius: 10,
        opacity: 85,
        frequency: 5,
        scale: 100,
        positionX: 30,
        positionY: 25,
        angle: 35,
      }
    case 'emissive':
      return {
        color: '#ff9233',
        intensity: 125,
        radius: 5,
        opacity: 92,
        threshold: 135,
        scale: 135,
        falloff: 'inverse-square',
      }
    case 'drop-shadow':
      return {
        color: '#101424',
        intensity: 85,
        radius: 4,
        opacity: 68,
        angle: 135,
        distance: 4,
        blur: 3,
        spread: 0,
      }
    case 'inner-shadow':
      return {
        color: '#0e1120',
        intensity: 85,
        radius: 4,
        opacity: 65,
        angle: 135,
        distance: 3,
        blur: 2,
      }
    case 'soft-shadow':
      return {
        color: '#181c30',
        intensity: 75,
        radius: 8,
        opacity: 55,
        angle: 125,
        distance: 5,
        blur: 8,
        spread: 15,
      }
    case 'hard-shadow':
      return {
        color: '#121526',
        intensity: 100,
        radius: 1,
        opacity: 82,
        angle: 135,
        distance: 3,
        frequency: 1,
      }
    case 'pixelated-glow':
      return {
        color: '#73ffcf',
        intensity: 110,
        radius: 6,
        opacity: 88,
        frequency: 3,
        spread: 20,
        falloff: 'stepped',
      }
    case 'color-glow':
      return {
        color: '#ff6b9d',
        intensity: 105,
        radius: 7,
        opacity: 82,
        spread: 20,
        falloff: 'exponential',
      }
    case 'gradient-glow':
      return {
        color: '#ffea61',
        secondColor: '#ff4d94',
        intensity: 115,
        radius: 8,
        opacity: 88,
        spread: 15,
        angle: 45,
        falloff: 'linear',
      }
    case 'gradient':
      return {
        color: '#ff5e7e',
        secondColor: '#5ce1ff',
        gradientType: 'linear',
        intensity: 100,
        radius: 0,
        opacity: 85,
        angle: 135,
        scale: 100,
        positionX: 50,
        positionY: 50,
        frequency: 5,
      }
    case 'chromatic-glow':
      return {
        color: '#5cf4ff',
        secondColor: '#ff52b8',
        intensity: 110,
        radius: 6,
        opacity: 85,
        chromatic: 3,
        angle: 0,
      }
    case 'light-diffusion':
      return {
        color: '#fff6eb',
        intensity: 85,
        radius: 10,
        opacity: 65,
        blur: 8,
        threshold: 115,
      }
    case 'crt':
      return {
        color: '#ffffff',
        intensity: 70,
        radius: 2,
        opacity: 100,
        scanlineOpacity: 28,
        chromatic: 1,
      }
    case 'vignette':
      return {
        color: '#000000',
        intensity: 45,
        radius: 68,
        opacity: 100,
      }
    case 'round-pixel':
      return {
        color: '#ffffff',
        intensity: 100,
        radius: 1,
        opacity: 100,
        roundness: 55,
      }
  }
}

export function defaultBlendModeForEffect(type: DocumentEffectType): EffectBlendMode {
  switch (type) {
    case 'drop-shadow':
    case 'inner-shadow':
    case 'soft-shadow':
    case 'hard-shadow':
    case 'vignette':
    case 'gradient':
      return 'normal'
    case 'bloom':
    case 'light-beam':
    case 'light-rays':
    case 'lens-flare':
    case 'light-diffusion':
      return 'screen'
    case 'glow':
    case 'inner-glow':
    case 'outer-glow':
    case 'light-streak':
    case 'light-trail':
    case 'neon-line':
    case 'emissive':
    case 'pixelated-glow':
    case 'color-glow':
    case 'gradient-glow':
    case 'chromatic-glow':
      return 'add'
    case 'crt':
    case 'round-pixel':
      return 'normal'
  }
}

export function defaultLightingModeForEffect(type: DocumentEffectType): LightingRenderMode {
  if (type === 'pixelated-glow' || type === 'hard-shadow' || type === 'round-pixel') {
    return 'pixelated'
  }
  return 'smooth'
}

export interface CreateDocumentEffectOptions {
  readonly id?: Id
  readonly idFactory?: IdFactory
  readonly name?: string
  readonly enabled?: boolean
  readonly includeInExport?: boolean
  readonly lightingMode?: LightingRenderMode
  readonly scope?: EffectScope
  readonly targetLayerId?: Id | null
  readonly selectionOnly?: boolean
  readonly blendMode?: EffectBlendMode
  readonly params?: Partial<DocumentEffectParams>
}

export function isEffectIncludedInExport(effect: Pick<DocumentEffect, 'enabled' | 'includeInExport'>): boolean {
  return effect.enabled && effect.includeInExport !== false
}

export function normalizeEffectParams(
  type: DocumentEffectType,
  raw?: Partial<DocumentEffectParams> | null,
): DocumentEffectParams {
  const d = createDefaultEffectParams(type)
  if (!raw) return d
  return {
    color: normalizeHex(raw.color, d.color),
    ...(d.secondColor !== undefined || raw.secondColor !== undefined
      ? { secondColor: normalizeHex(raw.secondColor, d.secondColor ?? d.color) }
      : {}),
    ...(d.gradientType !== undefined || raw.gradientType !== undefined
      ? {
          gradientType:
            typeof raw.gradientType === 'string' && VALID_GRADIENT_TYPE_SET.has(raw.gradientType)
              ? (raw.gradientType as EffectGradientType)
              : (d.gradientType ?? 'linear'),
        }
      : {}),
    intensity: numOr(raw.intensity, d.intensity, 0, 200),
    radius: numOr(raw.radius, d.radius, 0, type === 'vignette' ? 100 : 64),
    opacity: numOr(raw.opacity, d.opacity, 0, 100),
    ...(d.spread !== undefined || raw.spread !== undefined
      ? { spread: numOr(raw.spread, d.spread ?? 0, 0, 100) }
      : {}),
    ...(d.blur !== undefined || raw.blur !== undefined
      ? { blur: numOr(raw.blur, d.blur ?? 0, 0, 48) }
      : {}),
    ...(d.angle !== undefined || raw.angle !== undefined
      ? { angle: numOr(raw.angle, d.angle ?? 0, -360, 360) }
      : {}),
    ...(d.distance !== undefined || raw.distance !== undefined
      ? { distance: numOr(raw.distance, d.distance ?? 0, 0, 64) }
      : {}),
    ...(d.length !== undefined || raw.length !== undefined
      ? { length: numOr(raw.length, d.length ?? 24, 1, 256) }
      : {}),
    ...(d.falloff !== undefined || raw.falloff !== undefined
      ? {
          falloff:
            typeof raw.falloff === 'string' && VALID_FALLOFF_SET.has(raw.falloff)
              ? raw.falloff
              : (d.falloff ?? 'linear'),
        }
      : {}),
    ...(d.threshold !== undefined || raw.threshold !== undefined
      ? { threshold: numOr(raw.threshold, d.threshold ?? 128, 0, 255) }
      : {}),
    ...(d.frequency !== undefined || raw.frequency !== undefined
      ? { frequency: Math.round(numOr(raw.frequency, d.frequency ?? 4, 1, 32)) }
      : {}),
    ...(d.positionX !== undefined || raw.positionX !== undefined
      ? { positionX: numOr(raw.positionX, d.positionX ?? 50, -50, 150) }
      : {}),
    ...(d.positionY !== undefined || raw.positionY !== undefined
      ? { positionY: numOr(raw.positionY, d.positionY ?? 50, -50, 150) }
      : {}),
    ...(d.scale !== undefined || raw.scale !== undefined
      ? { scale: numOr(raw.scale, d.scale ?? 100, 10, 300) }
      : {}),
    ...(d.scanlineOpacity !== undefined || raw.scanlineOpacity !== undefined
      ? { scanlineOpacity: numOr(raw.scanlineOpacity, d.scanlineOpacity ?? 28, 0, 90) }
      : {}),
    ...(d.chromatic !== undefined || raw.chromatic !== undefined
      ? { chromatic: numOr(raw.chromatic, d.chromatic ?? 1, 0, 24) }
      : {}),
    ...(d.roundness !== undefined || raw.roundness !== undefined
      ? { roundness: numOr(raw.roundness, d.roundness ?? 55, 0, 100) }
      : {}),
  }
}

export function createDocumentEffect(
  type: DocumentEffectType,
  options: CreateDocumentEffectOptions = {},
): DocumentEffect {
  const idFactory = options.idFactory ?? createIdFactory('fx')
  const id = options.id ?? idFactory()
  const category = resolveEffectCategory(type)
  return {
    id,
    type,
    category,
    ...(options.name ? { name: options.name } : {}),
    enabled: options.enabled ?? true,
    ...(options.includeInExport === false ? { includeInExport: false } : {}),
    lightingMode: options.lightingMode ?? defaultLightingModeForEffect(type),
    scope: options.scope ?? 'composite',
    targetLayerId: options.targetLayerId ?? null,
    ...(options.selectionOnly ? { selectionOnly: true } : {}),
    blendMode: options.blendMode ?? defaultBlendModeForEffect(type),
    params: normalizeEffectParams(type, options.params),
  }
}

export function cloneDocumentEffect(
  effect: DocumentEffect,
  newId?: Id,
): DocumentEffect {
  return {
    ...effect,
    id: newId ?? effect.id,
    params: { ...effect.params },
  }
}

export function normalizeDocumentEffects(raw: unknown): DocumentEffect[] {
  if (!Array.isArray(raw)) return []
  const seenIds = new Set<string>()
  const out: DocumentEffect[] = []
  const fallbackId = createIdFactory('fx')
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const rawType = rec.type
    if (!isDocumentEffectType(rawType)) continue
    let id = typeof rec.id === 'string' && rec.id.length > 0 ? rec.id : fallbackId()
    while (seenIds.has(id)) id = fallbackId()
    seenIds.add(id)
    const lightingMode: LightingRenderMode =
      typeof rec.lightingMode === 'string' && VALID_LIGHTING_MODE_SET.has(rec.lightingMode)
        ? (rec.lightingMode as LightingRenderMode)
        : defaultLightingModeForEffect(rawType)
    const scope: EffectScope =
      typeof rec.scope === 'string' && VALID_SCOPE_SET.has(rec.scope)
        ? (rec.scope as EffectScope)
        : 'composite'
    const blendMode: EffectBlendMode =
      typeof rec.blendMode === 'string' && VALID_BLEND_SET.has(rec.blendMode)
        ? (rec.blendMode as EffectBlendMode)
        : defaultBlendModeForEffect(rawType)
    const params = normalizeEffectParams(
      rawType,
      rec.params && typeof rec.params === 'object'
        ? (rec.params as Partial<DocumentEffectParams>)
        : null,
    )
    out.push({
      id,
      type: rawType,
      category: resolveEffectCategory(rawType),
      ...(typeof rec.name === 'string' && rec.name.trim().length > 0
        ? { name: rec.name.trim() }
        : {}),
      enabled: rec.enabled !== false,
      ...(rec.includeInExport === false ? { includeInExport: false } : {}),
      lightingMode,
      scope,
      targetLayerId: typeof rec.targetLayerId === 'string' ? rec.targetLayerId : null,
      ...(rec.selectionOnly === true ? { selectionOnly: true } : {}),
      blendMode,
      params,
    })
  }
  return out
}

export function validateEffectArray(
  effects: readonly DocumentEffect[],
  layerIds: Readonly<Record<string, unknown>>,
): { readonly code: string; readonly path: string; readonly message: string }[] {
  const issues: { readonly code: string; readonly path: string; readonly message: string }[] = []
  const seen = new Set<string>()
  effects.forEach((fx, idx) => {
    const path = `effects[${idx}]`
    if (!fx.id || seen.has(fx.id)) {
      issues.push({ code: 'EFFECT_ID', path: `${path}.id`, message: 'Effect id must be unique' })
    }
    seen.add(fx.id)
    if (!isDocumentEffectType(fx.type)) {
      issues.push({ code: 'EFFECT_TYPE', path: `${path}.type`, message: 'Unknown effect type' })
    }
    if (!VALID_LIGHTING_MODE_SET.has(fx.lightingMode)) {
      issues.push({
        code: 'EFFECT_LIGHTING_MODE',
        path: `${path}.lightingMode`,
        message: 'Invalid lighting mode',
      })
    }
    if (!VALID_SCOPE_SET.has(fx.scope)) {
      issues.push({ code: 'EFFECT_SCOPE', path: `${path}.scope`, message: 'Invalid effect scope' })
    }
    if (fx.targetLayerId !== null && layerIds[fx.targetLayerId] === undefined) {
      issues.push({
        code: 'EFFECT_TARGET_LAYER',
        path: `${path}.targetLayerId`,
        message: 'Effect target layer does not exist',
      })
    }
    if (!VALID_BLEND_SET.has(fx.blendMode)) {
      issues.push({ code: 'EFFECT_BLEND', path: `${path}.blendMode`, message: 'Invalid effect blend mode' })
    }
    if (!HEX_RE.test(fx.params.color)) {
      issues.push({ code: 'EFFECT_COLOR', path: `${path}.params.color`, message: 'Invalid hex color' })
    }
    if (fx.params.secondColor !== undefined && !HEX_RE.test(fx.params.secondColor)) {
      issues.push({
        code: 'EFFECT_SECOND_COLOR',
        path: `${path}.params.secondColor`,
        message: 'Invalid secondary hex color',
      })
    }
    if (fx.includeInExport !== undefined && typeof fx.includeInExport !== 'boolean') {
      issues.push({
        code: 'EFFECT_EXPORT_FLAG',
        path: `${path}.includeInExport`,
        message: 'includeInExport must be a boolean',
      })
    }
    if (
      !Number.isFinite(fx.params.intensity) ||
      !Number.isFinite(fx.params.radius) ||
      !Number.isFinite(fx.params.opacity)
    ) {
      issues.push({ code: 'EFFECT_PARAM', path: `${path}.params`, message: 'Invalid numeric effect parameter' })
    }
  })
  return issues
}
