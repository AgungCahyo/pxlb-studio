import type {
  BrushMode,
  BucketOptions,
  ColorRangeSelectionOptions,
  DitherPattern,
  SelectionShapeType,
  ShadingMode,
  ShapeMode,
  ToolId,
} from '../model'
import type { WandOptions } from '../components/SelectionOptionsBar'
import type { LiquifyMode } from '../pixquareTools'
import {
  TOOL_PARAM_BOUNDS,
  type EyedropperSamplingMode,
  type LightingToolOptionsState,
} from './toolSystem'

export type ToolPresetScope = 'global' | 'document'

export interface ToolPreset {
  readonly id: string
  readonly name: string
  readonly tool?: ToolId
  readonly scope?: ToolPresetScope
  readonly documentId?: string
  readonly builtIn?: boolean
  readonly brushSize: number
  readonly opacity: number
  readonly brushMode: BrushMode
  readonly pixelPerfect: boolean
  readonly stabilizer: number
  readonly shapeMode: ShapeMode
  readonly sprayMode?: 'size' | 'opacity'
  readonly sprayIntensity?: number
  readonly ditherPattern?: DitherPattern
  readonly shadingMode?: ShadingMode
  readonly watercolorMode?: boolean
  readonly strokeAutoAa?: boolean
  readonly polygonSides?: number
  readonly polygonCornerRadius?: number
  readonly shapePerfectRatio?: boolean
  readonly shapeCenterOrigin?: boolean
  readonly perfectAngle?: boolean
  readonly lineCurveMode?: boolean
  readonly liquifyMode?: LiquifyMode
  readonly selectionType?: SelectionShapeType
  readonly eyedropperSamplingMode?: EyedropperSamplingMode
  readonly bucketOptions?: BucketOptions
  readonly wandOptions?: WandOptions
  readonly colorRangeOptions?: ColorRangeSelectionOptions
  readonly lightingToolOptions?: LightingToolOptionsState
  readonly customBrushId?: string | null
  readonly rotAngleDeg?: number
}

export const BUILT_IN_TOOL_PRESETS: readonly ToolPreset[] = [
  {
    id: 'builtin-pixel-crisp-1px',
    name: 'Pixel Crisp 1px',
    tool: 'brush',
    scope: 'global',
    builtIn: true,
    brushSize: 1,
    opacity: 100,
    brushMode: 'square',
    pixelPerfect: true,
    stabilizer: 0,
    shapeMode: 'rect-outline',
    strokeAutoAa: false,
    watercolorMode: false,
    shadingMode: 'off',
  },
  {
    id: 'builtin-aa-soft-ink',
    name: 'Soft AA Ink 3px',
    tool: 'brush',
    scope: 'global',
    builtIn: true,
    brushSize: 3,
    opacity: 90,
    brushMode: 'round',
    pixelPerfect: false,
    stabilizer: 35,
    shapeMode: 'rect-outline',
    strokeAutoAa: true,
    watercolorMode: false,
    shadingMode: 'off',
  },
  {
    id: 'builtin-bayer-shader',
    name: 'Bayer 4×4 Shader',
    tool: 'brush',
    scope: 'global',
    builtIn: true,
    brushSize: 4,
    opacity: 80,
    brushMode: 'dither',
    ditherPattern: 'bayer-4x4',
    pixelPerfect: false,
    stabilizer: 15,
    shapeMode: 'rect-outline',
    shadingMode: 'darken',
    watercolorMode: false,
    strokeAutoAa: false,
  },
  {
    id: 'builtin-spray-scatter',
    name: 'Fine Spray Scatter',
    tool: 'brush',
    scope: 'global',
    builtIn: true,
    brushSize: 6,
    opacity: 75,
    brushMode: 'spray',
    sprayMode: 'size',
    sprayIntensity: 45,
    pixelPerfect: false,
    stabilizer: 10,
    shapeMode: 'rect-outline',
    watercolorMode: false,
    strokeAutoAa: false,
  },
  {
    id: 'builtin-line-bezier-aa',
    name: 'Smooth Curve 2px',
    tool: 'line',
    scope: 'global',
    builtIn: true,
    brushSize: 2,
    opacity: 100,
    brushMode: 'round',
    pixelPerfect: false,
    stabilizer: 25,
    shapeMode: 'rect-outline',
    lineCurveMode: true,
    perfectAngle: false,
    strokeAutoAa: true,
  },
  {
    id: 'builtin-shape-rounded-pill',
    name: 'Rounded Box 4px',
    tool: 'rect',
    scope: 'global',
    builtIn: true,
    brushSize: 1,
    opacity: 100,
    brushMode: 'square',
    pixelPerfect: false,
    stabilizer: 0,
    shapeMode: 'rect-filled',
    polygonCornerRadius: 4,
    polygonSides: 6,
    shapePerfectRatio: false,
    shapeCenterOrigin: false,
    strokeAutoAa: true,
  },
  {
    id: 'builtin-fill-global-bayer',
    name: 'Global Bayer Gradient',
    tool: 'fill',
    scope: 'global',
    builtIn: true,
    brushSize: 1,
    opacity: 100,
    brushMode: 'square',
    pixelPerfect: false,
    stabilizer: 0,
    shapeMode: 'rect-outline',
    bucketOptions: {
      contiguous: false,
      tolerance: 12,
      fillMode: 'linear-gradient',
      ditherPattern: 'bayer-4x4',
      samplingMode: 'current-layer',
      diagonal: false,
    },
  },
  {
    id: 'builtin-soft-neon-glow',
    name: 'Soft Neon Rim',
    tool: 'neon-pen',
    scope: 'global',
    builtIn: true,
    brushSize: 2,
    opacity: 100,
    brushMode: 'round',
    pixelPerfect: false,
    stabilizer: 20,
    shapeMode: 'rect-outline',
    lightingToolOptions: {
      lightingMode: 'smooth',
      intensity: 145,
      glowRadius: 8,
      spread: 32,
      falloff: 'exponential',
      glowColor: null,
      blendMode: 'add',
    },
  },
  {
    id: 'builtin-liquify-push-6px',
    name: 'Liquify Nudge 6px',
    tool: 'liquify',
    scope: 'global',
    builtIn: true,
    brushSize: 6,
    opacity: 100,
    brushMode: 'round',
    pixelPerfect: false,
    stabilizer: 0,
    shapeMode: 'rect-outline',
    liquifyMode: 'push',
  },
]

const VALID_TOOLS = new Set<ToolId>([
  'move',
  'brush',
  'eraser',
  'line',
  'rect',
  'selection',
  'fill',
  'eyedropper',
  'pan',
  'liquify',
  'light-brush',
  'light-beam',
  'light-streak',
  'light-trail',
  'neon-pen',
])

export function resolveToolPresetTarget(preset: ToolPreset): ToolId {
  if (preset.tool && VALID_TOOLS.has(preset.tool)) {
    return preset.tool
  }
  return 'brush'
}

export function filterToolPresets(
  userPresets: readonly ToolPreset[],
  options: {
    readonly toolFilter: ToolId | 'all'
    readonly documentId?: string | null | undefined
    readonly includeBuiltIns?: boolean | undefined
  },
): ToolPreset[] {
  const { toolFilter, documentId, includeBuiltIns = true } = options
  const combined: ToolPreset[] = includeBuiltIns
    ? [...userPresets, ...BUILT_IN_TOOL_PRESETS]
    : [...userPresets]
  return combined.filter((preset) => {
    if (preset.scope === 'document' && preset.documentId && documentId && preset.documentId !== documentId) {
      return false
    }
    if (toolFilter === 'all') return true
    return resolveToolPresetTarget(preset) === toolFilter
  })
}

export function duplicateToolPreset(
  presets: readonly ToolPreset[],
  presetId: string,
  copySuffix = 'Copy',
): ToolPreset[] {
  const source =
    presets.find((p) => p.id === presetId) ??
    BUILT_IN_TOOL_PRESETS.find((p) => p.id === presetId)
  if (!source) return [...presets]
  const duplicated: ToolPreset = {
    ...source,
    id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${source.name} (${copySuffix})`,
    builtIn: false,
    scope: source.scope ?? 'global',
  }
  return [duplicated, ...presets]
}

export function renameToolPreset(
  presets: readonly ToolPreset[],
  presetId: string,
  nextName: string,
): ToolPreset[] {
  const clean = nextName.trim().slice(0, 64)
  if (!clean) return [...presets]
  return presets.map((p) => (p.id === presetId && !p.builtIn ? { ...p, name: clean } : p))
}

export function normalizeToolPreset(raw: unknown): ToolPreset | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const rec = raw as Record<string, unknown>
  if (typeof rec.id !== 'string' || typeof rec.name !== 'string') return null
  const name = rec.name.trim().slice(0, 64)
  if (!name) return null
  const brushSize =
    typeof rec.brushSize === 'number' && Number.isFinite(rec.brushSize)
      ? Math.max(
          TOOL_PARAM_BOUNDS.brushSize.min,
          Math.min(TOOL_PARAM_BOUNDS.brushSize.max, Math.round(rec.brushSize)),
        )
      : TOOL_PARAM_BOUNDS.brushSize.defaultValue
  const opacity =
    typeof rec.opacity === 'number' && Number.isFinite(rec.opacity)
      ? Math.max(
          TOOL_PARAM_BOUNDS.brushOpacity.min,
          Math.min(TOOL_PARAM_BOUNDS.brushOpacity.max, Math.round(rec.opacity)),
        )
      : TOOL_PARAM_BOUNDS.brushOpacity.defaultValue
  const stabilizer =
    typeof rec.stabilizer === 'number' && Number.isFinite(rec.stabilizer)
      ? Math.max(
          TOOL_PARAM_BOUNDS.stabilizer.min,
          Math.min(TOOL_PARAM_BOUNDS.stabilizer.max, Math.round(rec.stabilizer)),
        )
      : TOOL_PARAM_BOUNDS.stabilizer.defaultValue
  return {
    ...(rec as unknown as ToolPreset),
    id: rec.id,
    name,
    tool: typeof rec.tool === 'string' && VALID_TOOLS.has(rec.tool as ToolId) ? (rec.tool as ToolId) : 'brush',
    scope: rec.scope === 'document' ? 'document' : 'global',
    builtIn: false,
    brushSize,
    opacity,
    stabilizer,
    pixelPerfect: Boolean(rec.pixelPerfect),
    brushMode: (typeof rec.brushMode === 'string' ? rec.brushMode : 'square') as BrushMode,
    shapeMode: (typeof rec.shapeMode === 'string' ? rec.shapeMode : 'rect-outline') as ShapeMode,
  }
}

export function exportToolPresetsJson(presets: readonly ToolPreset[]): string {
  const exportable = presets.filter((p) => !p.builtIn)
  return JSON.stringify(
    {
      format: 'pxlb-tool-presets',
      version: 1,
      presets: exportable,
    },
    null,
    2,
  )
}

export function importToolPresetsJson(
  rawJson: string,
  existing: readonly ToolPreset[],
): { readonly nextPresets: ToolPreset[]; readonly importedCount: number } {
  try {
    const parsed = JSON.parse(rawJson) as unknown
    const rawList = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { presets?: unknown }).presets)
        ? (parsed as { presets: unknown[] }).presets
        : null
    if (!rawList) return { nextPresets: [...existing], importedCount: 0 }
    const existingIds = new Set(existing.map((p) => p.id))
    const imported: ToolPreset[] = []
    for (const item of rawList) {
      const normalized = normalizeToolPreset(item)
      if (!normalized) continue
      const uniqueId = existingIds.has(normalized.id)
        ? `${normalized.id}-${Date.now().toString(36)}-${imported.length}`
        : normalized.id
      existingIds.add(uniqueId)
      imported.push({ ...normalized, id: uniqueId })
    }
    return {
      nextPresets: [...imported, ...existing],
      importedCount: imported.length,
    }
  } catch {
    return { nextPresets: [...existing], importedCount: 0 }
  }
}

export function describeToolPresetSummary(preset: ToolPreset): string {
  const target = resolveToolPresetTarget(preset)
  if (target === 'fill' && preset.bucketOptions) {
    return `${preset.bucketOptions.fillMode} · T${preset.bucketOptions.tolerance} · ${preset.bucketOptions.contiguous ? 'Contig' : 'Global'}`
  }
  if (target === 'rect') {
    const parts: string[] = [preset.shapeMode]
    if (preset.polygonCornerRadius) parts.push(`R${preset.polygonCornerRadius}`)
    if (preset.strokeAutoAa) parts.push('AA')
    return parts.join(' · ')
  }
  if (
    target === 'light-brush' ||
    target === 'light-beam' ||
    target === 'light-streak' ||
    target === 'light-trail' ||
    target === 'neon-pen'
  ) {
    const lt = preset.lightingToolOptions
    return lt
      ? `${lt.lightingMode === 'smooth' ? 'SM' : 'PX'} · ${lt.glowRadius}px · ${lt.intensity}%`
      : `${preset.brushSize}px · ${preset.opacity}%`
  }
  if (target === 'liquify') {
    return `${preset.liquifyMode ?? 'push'} · ${preset.brushSize}px`
  }
  const parts = [`${preset.brushMode}`, `${preset.brushSize}px`, `${preset.opacity}%`]
  if (preset.stabilizer > 0) parts.push(`St ${preset.stabilizer}%`)
  if (preset.strokeAutoAa) parts.push('AA')
  if (preset.watercolorMode) parts.push('WC')
  if (preset.shadingMode && preset.shadingMode !== 'off') parts.push(preset.shadingMode)
  return parts.join(' · ')
}
