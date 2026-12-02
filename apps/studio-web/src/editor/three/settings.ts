import type {
  BevelCurvePoint,
  BevelLevelConfig,
  BevelLevelPreset,
  BevelMode,
  BevelPreviewQuality,
  BevelProfile,
  BevelSettings,
  BevelTransitionShape,
  Layer3DRoleConfig,
  Project3DSettings,
  ThreeDBackFaceMode,
  ThreeDGeneratorKind,
  ThreeDInflateCurve,
  ThreeDLayerRole,
  ThreeDMaterialFinish,
  ThreeDOutputMode,
} from '@pxlb/document'

export const THREE_FINISH_PRESETS: Record<
  ThreeDMaterialFinish,
  { readonly roughness: number; readonly metalness: number }
> = {
  matte: { roughness: 0.86, metalness: 0.02 },
  satin: { roughness: 0.56, metalness: 0.04 },
  gloss: { roughness: 0.24, metalness: 0.08 },
  metallic: { roughness: 0.30, metalness: 0.72 },
}

export const DEFAULT_CUSTOM_BEVEL_CURVE: readonly BevelCurvePoint[] = [
  { t: 0.0, depth: 0.0 },
  { t: 0.28, depth: 0.42 },
  { t: 0.55, depth: 0.48 },
  { t: 0.82, depth: 0.88 },
  { t: 1.0, depth: 1.0 },
]

export const CUSTOM_CURVE_TEMPLATES: Record<
  's-curve' | 'double-lip' | 'ridge' | 'scoop',
  readonly BevelCurvePoint[]
> = {
  's-curve': [
    { t: 0.0, depth: 0.0 },
    { t: 0.25, depth: 0.14 },
    { t: 0.5, depth: 0.5 },
    { t: 0.75, depth: 0.86 },
    { t: 1.0, depth: 1.0 },
  ],
  'double-lip': DEFAULT_CUSTOM_BEVEL_CURVE,
  ridge: [
    { t: 0.0, depth: 0.0 },
    { t: 0.35, depth: 0.72 },
    { t: 0.62, depth: 0.72 },
    { t: 1.0, depth: 1.0 },
  ],
  scoop: [
    { t: 0.0, depth: 0.0 },
    { t: 0.4, depth: 0.16 },
    { t: 0.75, depth: 0.52 },
    { t: 1.0, depth: 1.0 },
  ],
}

export function buildLevelsForPreset(
  preset: BevelLevelPreset,
  baseProfile: BevelProfile = 'chamfer',
  baseTransition: BevelTransitionShape = 'linear',
  segments = 4,
): BevelLevelConfig[] {
  if (preset === 'single') {
    return [
      {
        id: 'lvl-1',
        width: 1.0,
        depth: 1.0,
        profile: baseProfile,
        transition: baseTransition,
        segments,
      },
    ]
  }
  if (preset === 'double') {
    return [
      {
        id: 'lvl-1',
        width: 0.52,
        depth: 0.56,
        profile: baseProfile,
        transition: baseTransition,
        segments,
      },
      {
        id: 'lvl-2',
        width: 0.48,
        depth: 0.44,
        profile: baseProfile === 'concave' ? 'chamfer' : baseProfile,
        transition: baseTransition === 'step' ? 'step' : 'ease-out',
        segments,
      },
    ]
  }
  if (preset === 'triple') {
    return [
      {
        id: 'lvl-1',
        width: 0.34,
        depth: 0.42,
        profile: baseProfile,
        transition: baseTransition,
        segments,
      },
      {
        id: 'lvl-2',
        width: 0.34,
        depth: 0.32,
        profile: 'chamfer',
        transition: baseTransition === 'step' ? 'step' : 'linear',
        segments,
      },
      {
        id: 'lvl-3',
        width: 0.32,
        depth: 0.26,
        profile: baseProfile,
        transition: baseTransition === 'step' ? 'step' : 'ease-out',
        segments,
      },
    ]
  }
  // Custom default: 3 distinct tunable tiers
  return [
    {
      id: 'lvl-1',
      width: 0.38,
      depth: 0.45,
      profile: baseProfile,
      transition: baseTransition,
      segments,
    },
    {
      id: 'lvl-2',
      width: 0.32,
      depth: 0.28,
      profile: 'chamfer',
      transition: 'step',
      segments: Math.max(1, Math.min(4, segments)),
    },
    {
      id: 'lvl-3',
      width: 0.3,
      depth: 0.27,
      profile: 'rounded',
      transition: 'ease-out',
      segments,
    },
  ]
}

export const DEFAULT_BEVEL_SETTINGS: BevelSettings = {
  enabled: true,
  mode: 'pixel',
  levelPreset: 'single',
  levelCount: 1,
  width: 0.36,
  depth: 0.38,
  segments: 2,
  profile: 'chamfer',
  transition: 'linear',
  levels: buildLevelsForPreset('single', 'chamfer', 'linear', 2),
  customCurve: DEFAULT_CUSTOM_BEVEL_CURVE,
  previewQuality: 'balanced',
}

export type BevelQuickPresetId =
  | 'crisp-pixel'
  | 'stepped-coin'
  | 'rounded-pill'
  | 'coved-frame'
  | 'triple-crown'

export const BEVEL_QUICK_PRESETS: Record<BevelQuickPresetId, BevelSettings> = {
  'crisp-pixel': {
    ...DEFAULT_BEVEL_SETTINGS,
  },
  'stepped-coin': {
    enabled: true,
    mode: 'pixel',
    levelPreset: 'double',
    levelCount: 2,
    width: 0.65,
    depth: 0.48,
    segments: 2,
    profile: 'chamfer',
    transition: 'step',
    levels: [
      { id: 'lvl-1', width: 0.5, depth: 0.55, profile: 'chamfer', transition: 'step', segments: 2 },
      { id: 'lvl-2', width: 0.5, depth: 0.45, profile: 'chamfer', transition: 'step', segments: 2 },
    ],
    customCurve: DEFAULT_CUSTOM_BEVEL_CURVE,
    previewQuality: 'balanced',
  },
  'rounded-pill': {
    enabled: true,
    mode: 'smooth',
    levelPreset: 'single',
    levelCount: 1,
    width: 0.58,
    depth: 0.52,
    segments: 6,
    profile: 'rounded',
    transition: 'ease-out',
    levels: [
      { id: 'lvl-1', width: 1.0, depth: 1.0, profile: 'rounded', transition: 'ease-out', segments: 6 },
    ],
    customCurve: DEFAULT_CUSTOM_BEVEL_CURVE,
    previewQuality: 'balanced',
  },
  'coved-frame': {
    enabled: true,
    mode: 'smooth',
    levelPreset: 'double',
    levelCount: 2,
    width: 0.78,
    depth: 0.56,
    segments: 6,
    profile: 'concave',
    transition: 'linear',
    levels: [
      { id: 'lvl-1', width: 0.58, depth: 0.62, profile: 'concave', transition: 'linear', segments: 6 },
      { id: 'lvl-2', width: 0.42, depth: 0.38, profile: 'convex', transition: 'ease-out', segments: 5 },
    ],
    customCurve: DEFAULT_CUSTOM_BEVEL_CURVE,
    previewQuality: 'balanced',
  },
  'triple-crown': {
    enabled: true,
    mode: 'smooth',
    levelPreset: 'triple',
    levelCount: 3,
    width: 0.96,
    depth: 0.62,
    segments: 5,
    profile: 'convex',
    transition: 'linear',
    levels: buildLevelsForPreset('triple', 'convex', 'linear', 5),
    customCurve: DEFAULT_CUSTOM_BEVEL_CURVE,
    previewQuality: 'balanced',
  },
}

export const DEFAULT_3D_SETTINGS: Project3DSettings = {
  mode: 'extruded',
  generator: 'extruded',
  extrusionDepth: 1.5,
  layerSpacing: 0.7,
  bevel: true,
  bevelSettings: DEFAULT_BEVEL_SETTINGS,
  finish: 'satin',
  roughness: THREE_FINISH_PRESETS.satin.roughness,
  metalness: THREE_FINISH_PRESETS.satin.metalness,
  excludePaperBackground: false,
  inflateCurve: 'sphere',
  inflateBothSides: true,
  inflateSmoothness: 0.35,
  latheSegments: 24,
  latheAxisX: null,
  backFaceMode: 'mirror',
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function normalizeMode(value: unknown): ThreeDOutputMode {
  if (value === 'extruded' || value === 'layered' || value === 'voxels') return value
  return DEFAULT_3D_SETTINGS.mode
}

export function generatorToCoarseMode(generator: ThreeDGeneratorKind): ThreeDOutputMode {
  if (generator === 'layered') return 'layered'
  if (generator === 'voxels') return 'voxels'
  return 'extruded'
}

export function normalizeGeneratorKind(
  rawGenerator: unknown,
  fallbackMode: ThreeDOutputMode,
): ThreeDGeneratorKind {
  if (
    rawGenerator === 'extruded' ||
    rawGenerator === 'inflate' ||
    rawGenerator === 'lathe' ||
    rawGenerator === 'voxels' ||
    rawGenerator === 'layered'
  ) {
    return rawGenerator
  }
  return fallbackMode
}

export function resolveEffectiveGenerator(settings: Project3DSettings | undefined): ThreeDGeneratorKind {
  if (!settings) return 'extruded'
  return normalizeGeneratorKind(settings.generator, normalizeMode(settings.mode))
}

export function syncSettingsWithGenerator(
  settings: Project3DSettings,
  generator: ThreeDGeneratorKind,
): Project3DSettings {
  return {
    ...settings,
    generator,
    mode: generatorToCoarseMode(generator),
  }
}

function normalizeInflateCurve(value: unknown): ThreeDInflateCurve {
  if (value === 'sphere' || value === 'pillow' || value === 'dome') return value
  return 'sphere'
}

function normalizeBackFaceMode(value: unknown): ThreeDBackFaceMode {
  if (value === 'mirror' || value === 'solid-edge') return value
  return 'mirror'
}

function normalizeLayerRole(value: unknown): ThreeDLayerRole {
  if (
    value === 'inherit' ||
    value === 'surface-detail' ||
    value === 'part' ||
    value === 'exclude'
  ) {
    return value
  }
  return 'inherit'
}

export function normalizeLayerRoles(
  raw: unknown,
): Record<string, Layer3DRoleConfig> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const result: Record<string, Layer3DRoleConfig> = {}
  let count = 0
  for (const [layerId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!layerId || !entry || typeof entry !== 'object') continue
    const cfg = entry as Partial<Layer3DRoleConfig>
    const role = normalizeLayerRole(cfg.role)
    const zOffset = clampFinite(cfg.zOffset, -2.5, 2.5, 0)
    const depthScale = clampFinite(cfg.depthScale, 0.2, 2.5, 1)
    if (role === 'inherit' && Math.abs(zOffset) < 1e-4 && Math.abs(depthScale - 1) < 1e-4) {
      continue
    }
    result[layerId] = {
      role,
      ...(Math.abs(zOffset) >= 1e-4 ? { zOffset } : {}),
      ...(Math.abs(depthScale - 1) >= 1e-4 ? { depthScale } : {}),
    }
    count += 1
  }
  return count > 0 ? result : undefined
}

function normalizeFinish(value: unknown): ThreeDMaterialFinish {
  if (value === 'matte' || value === 'satin' || value === 'gloss' || value === 'metallic') {
    return value
  }
  return DEFAULT_3D_SETTINGS.finish
}

export function normalizeBevelMode(value: unknown): BevelMode {
  return value === 'smooth' ? 'smooth' : 'pixel'
}

export function normalizeBevelProfile(value: unknown): BevelProfile {
  if (
    value === 'chamfer' ||
    value === 'rounded' ||
    value === 'concave' ||
    value === 'convex' ||
    value === 'custom'
  ) {
    return value
  }
  return 'chamfer'
}

export function normalizeBevelTransition(value: unknown): BevelTransitionShape {
  if (
    value === 'linear' ||
    value === 'ease-in' ||
    value === 'ease-out' ||
    value === 'ease-in-out' ||
    value === 'step'
  ) {
    return value
  }
  return 'linear'
}

export function normalizeBevelPreset(value: unknown): BevelLevelPreset {
  if (value === 'single' || value === 'double' || value === 'triple' || value === 'custom') {
    return value
  }
  return 'single'
}

export function normalizeBevelPreviewQuality(value: unknown): BevelPreviewQuality {
  if (value === 'draft' || value === 'balanced' || value === 'high') return value
  return 'balanced'
}

export function normalizeCustomCurve(raw: unknown): BevelCurvePoint[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    return DEFAULT_CUSTOM_BEVEL_CURVE.map((p) => ({ ...p }))
  }
  const cleaned: BevelCurvePoint[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const pt = item as Partial<BevelCurvePoint>
    if (typeof pt.t !== 'number' || typeof pt.depth !== 'number') continue
    if (!Number.isFinite(pt.t) || !Number.isFinite(pt.depth)) continue
    cleaned.push({
      t: Math.min(1, Math.max(0, pt.t)),
      depth: Math.min(1, Math.max(0, pt.depth)),
    })
  }
  if (cleaned.length < 2) {
    return DEFAULT_CUSTOM_BEVEL_CURVE.map((p) => ({ ...p }))
  }
  cleaned.sort((a, b) => a.t - b.t)
  cleaned[0] = { t: 0, depth: 0 }
  cleaned[cleaned.length - 1] = { t: 1, depth: 1 }
  return cleaned.slice(0, 12)
}

export function normalizeBevelLevelConfig(
  raw: unknown,
  fallbackProfile: BevelProfile,
  fallbackTransition: BevelTransitionShape,
  fallbackSegments: number,
  index: number,
): BevelLevelConfig {
  const candidate = (raw && typeof raw === 'object' ? raw : {}) as Partial<BevelLevelConfig>
  return {
    id: typeof candidate.id === 'string' && candidate.id.trim().length > 0 ? candidate.id : `lvl-${index + 1}`,
    width: clampFinite(candidate.width, 0.08, 2.0, 0.5),
    depth: clampFinite(candidate.depth, 0.05, 2.0, 0.5),
    profile: candidate.profile !== undefined ? normalizeBevelProfile(candidate.profile) : fallbackProfile,
    transition:
      candidate.transition !== undefined
        ? normalizeBevelTransition(candidate.transition)
        : fallbackTransition,
    segments: clampInt(candidate.segments, 1, 12, fallbackSegments),
  }
}

export function normalizeBevelSettings(
  raw: unknown,
  legacyEnabled?: boolean,
): BevelSettings {
  if (!raw || typeof raw !== 'object') {
    const enabled = typeof legacyEnabled === 'boolean' ? legacyEnabled : DEFAULT_BEVEL_SETTINGS.enabled
    return {
      ...DEFAULT_BEVEL_SETTINGS,
      enabled,
      levels: buildLevelsForPreset(
        DEFAULT_BEVEL_SETTINGS.levelPreset,
        DEFAULT_BEVEL_SETTINGS.profile,
        DEFAULT_BEVEL_SETTINGS.transition,
        DEFAULT_BEVEL_SETTINGS.segments,
      ),
      customCurve: DEFAULT_CUSTOM_BEVEL_CURVE.map((p) => ({ ...p })),
    }
  }
  const c = raw as Partial<BevelSettings>
  const enabled =
    typeof c.enabled === 'boolean'
      ? c.enabled
      : typeof legacyEnabled === 'boolean'
        ? legacyEnabled
        : DEFAULT_BEVEL_SETTINGS.enabled
  const mode = normalizeBevelMode(c.mode)
  const levelPreset = normalizeBevelPreset(c.levelPreset)
  const profile = normalizeBevelProfile(c.profile)
  const transition = normalizeBevelTransition(c.transition)
  const defaultSegs = mode === 'smooth' ? 5 : 2
  const segments = clampInt(c.segments, 1, 12, defaultSegs)
  const width = clampFinite(c.width, 0.06, 2.0, DEFAULT_BEVEL_SETTINGS.width)
  const depth = clampFinite(c.depth, 0.05, 0.9, DEFAULT_BEVEL_SETTINGS.depth)
  const previewQuality = normalizeBevelPreviewQuality(c.previewQuality)

  const expectedCount =
    levelPreset === 'single'
      ? 1
      : levelPreset === 'double'
        ? 2
        : levelPreset === 'triple'
          ? 3
          : clampInt(c.levelCount, 1, 6, Array.isArray(c.levels) && c.levels.length > 0 ? c.levels.length : 3)

  let levels: BevelLevelConfig[]
  if (Array.isArray(c.levels) && c.levels.length > 0) {
    levels = c.levels
      .slice(0, 6)
      .map((item, idx) => normalizeBevelLevelConfig(item, profile, transition, segments, idx))
    while (levels.length < expectedCount) {
      levels.push({
        id: `lvl-${levels.length + 1}`,
        width: 0.4,
        depth: 0.4,
        profile,
        transition,
        segments,
      })
    }
    if (levelPreset !== 'custom' && levels.length > expectedCount) {
      levels = levels.slice(0, expectedCount)
    }
  } else {
    levels = buildLevelsForPreset(levelPreset, profile, transition, segments)
  }

  return {
    enabled,
    mode,
    levelPreset,
    levelCount: levels.length,
    width,
    depth,
    segments,
    profile,
    transition,
    levels,
    customCurve: normalizeCustomCurve(c.customCurve),
    previewQuality,
  }
}

export function normalizeProject3DSettings(raw: unknown): Project3DSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_3D_SETTINGS
  const candidate = raw as Partial<Project3DSettings>
  const finish = normalizeFinish(candidate.finish)
  const preset = THREE_FINISH_PRESETS[finish]
  const legacyBevel =
    typeof candidate.bevel === 'boolean' ? candidate.bevel : DEFAULT_3D_SETTINGS.bevel
  const bevelSettings = normalizeBevelSettings(candidate.bevelSettings, legacyBevel)
  const effectiveBevel =
    candidate.bevelSettings !== undefined ? bevelSettings.enabled : legacyBevel
  const rawMode = normalizeMode(candidate.mode)
  const generator = normalizeGeneratorKind(candidate.generator, rawMode)
  const mode = generatorToCoarseMode(generator)
  const layerRoles = normalizeLayerRoles(candidate.layerRoles)
  const rawAxis =
    typeof candidate.latheAxisX === 'number' && Number.isFinite(candidate.latheAxisX)
      ? Math.max(0, Math.min(4096, candidate.latheAxisX))
      : null

  return {
    mode,
    generator,
    extrusionDepth: clampFinite(candidate.extrusionDepth, 0.2, 6.0, DEFAULT_3D_SETTINGS.extrusionDepth),
    layerSpacing: clampFinite(candidate.layerSpacing, 0.1, 3.0, DEFAULT_3D_SETTINGS.layerSpacing),
    bevel: effectiveBevel,
    bevelSettings: { ...bevelSettings, enabled: effectiveBevel },
    finish,
    roughness: clampFinite(candidate.roughness, 0, 1, preset.roughness),
    metalness: clampFinite(candidate.metalness, 0, 1, preset.metalness),
    excludePaperBackground: Boolean(candidate.excludePaperBackground),
    inflateCurve: normalizeInflateCurve(candidate.inflateCurve),
    inflateBothSides: candidate.inflateBothSides !== false,
    inflateSmoothness: clampFinite(candidate.inflateSmoothness, 0, 1, 0.35),
    latheSegments: clampInt(candidate.latheSegments, 6, 48, 24),
    latheAxisX: rawAxis,
    backFaceMode: normalizeBackFaceMode(candidate.backFaceMode),
    ...(layerRoles !== undefined ? { layerRoles } : {}),
  }
}
