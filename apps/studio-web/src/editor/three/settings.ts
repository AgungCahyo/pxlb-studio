import type { Project3DSettings, ThreeDMaterialFinish, ThreeDOutputMode } from '@pxlb/document'

export const THREE_FINISH_PRESETS: Record<
  ThreeDMaterialFinish,
  { readonly roughness: number; readonly metalness: number }
> = {
  matte: { roughness: 0.86, metalness: 0.02 },
  satin: { roughness: 0.56, metalness: 0.04 },
  gloss: { roughness: 0.24, metalness: 0.08 },
  metallic: { roughness: 0.30, metalness: 0.72 },
}

export const DEFAULT_3D_SETTINGS: Project3DSettings = {
  mode: 'extruded',
  extrusionDepth: 1.5,
  layerSpacing: 0.7,
  bevel: true,
  finish: 'satin',
  roughness: THREE_FINISH_PRESETS.satin.roughness,
  metalness: THREE_FINISH_PRESETS.satin.metalness,
  excludePaperBackground: false,
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function normalizeMode(value: unknown): ThreeDOutputMode {
  if (value === 'extruded' || value === 'layered' || value === 'voxels') return value
  return DEFAULT_3D_SETTINGS.mode
}

function normalizeFinish(value: unknown): ThreeDMaterialFinish {
  if (value === 'matte' || value === 'satin' || value === 'gloss' || value === 'metallic') {
    return value
  }
  return DEFAULT_3D_SETTINGS.finish
}

export function normalizeProject3DSettings(raw: unknown): Project3DSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_3D_SETTINGS
  const candidate = raw as Partial<Project3DSettings>
  const finish = normalizeFinish(candidate.finish)
  const preset = THREE_FINISH_PRESETS[finish]
  return {
    mode: normalizeMode(candidate.mode),
    extrusionDepth: clampFinite(candidate.extrusionDepth, 0.2, 6.0, DEFAULT_3D_SETTINGS.extrusionDepth),
    layerSpacing: clampFinite(candidate.layerSpacing, 0.1, 3.0, DEFAULT_3D_SETTINGS.layerSpacing),
    bevel: typeof candidate.bevel === 'boolean' ? candidate.bevel : DEFAULT_3D_SETTINGS.bevel,
    finish,
    roughness: clampFinite(candidate.roughness, 0, 1, preset.roughness),
    metalness: clampFinite(candidate.metalness, 0, 1, preset.metalness),
    excludePaperBackground: Boolean(candidate.excludePaperBackground),
  }
}
