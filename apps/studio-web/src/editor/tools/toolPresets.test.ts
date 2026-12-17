import { describe, expect, it } from 'vitest'
import {
  BUILT_IN_TOOL_PRESETS,
  describeToolPresetSummary,
  duplicateToolPreset,
  exportToolPresetsJson,
  filterToolPresets,
  importToolPresetsJson,
  normalizeToolPreset,
  renameToolPreset,
  resolveToolPresetTarget,
  type ToolPreset,
} from './toolPresets'
import { DEFAULT_PERSISTED_TOOL_OPTIONS } from './toolSystem'

const makeCustomPreset = (overrides: Partial<ToolPreset> = {}): ToolPreset => ({
  id: 'custom-1',
  name: 'Custom Ink',
  tool: 'brush',
  scope: 'global',
  builtIn: false,
  brushSize: 4,
  opacity: 85,
  brushMode: 'round',
  pixelPerfect: false,
  stabilizer: 30,
  shapeMode: 'rect-outline',
  strokeAutoAa: true,
  ...overrides,
})

describe('toolPresets system', () => {
  it('provides built-in presets across multiple tool families with valid targets', () => {
    expect(BUILT_IN_TOOL_PRESETS.length).toBeGreaterThanOrEqual(8)
    const tools = new Set(BUILT_IN_TOOL_PRESETS.map((p) => resolveToolPresetTarget(p)))
    expect(tools.has('brush')).toBe(true)
    expect(tools.has('line')).toBe(true)
    expect(tools.has('rect')).toBe(true)
    expect(tools.has('fill')).toBe(true)
    expect(tools.has('neon-pen')).toBe(true)
    expect(tools.has('liquify')).toBe(true)
    expect(BUILT_IN_TOOL_PRESETS.every((p) => p.builtIn === true)).toBe(true)
  })

  it('defaults legacy presets without tool field to brush', () => {
    const legacy = makeCustomPreset({ tool: undefined })
    expect(resolveToolPresetTarget(legacy)).toBe('brush')
  })

  it('filters presets by tool and document scope cleanly', () => {
    const userPresets: ToolPreset[] = [
      makeCustomPreset({ id: 'g-brush', tool: 'brush', scope: 'global' }),
      makeCustomPreset({
        id: 'doc-a-rect',
        name: 'Doc A Rect',
        tool: 'rect',
        scope: 'document',
        documentId: 'doc-a',
      }),
      makeCustomPreset({
        id: 'doc-b-brush',
        name: 'Doc B Brush',
        tool: 'brush',
        scope: 'document',
        documentId: 'doc-b',
      }),
    ]

    const allDocA = filterToolPresets(userPresets, {
      toolFilter: 'all',
      documentId: 'doc-a',
      includeBuiltIns: false,
    })
    expect(allDocA.map((p) => p.id)).toEqual(['g-brush', 'doc-a-rect'])

    const brushDocB = filterToolPresets(userPresets, {
      toolFilter: 'brush',
      documentId: 'doc-b',
      includeBuiltIns: false,
    })
    expect(brushDocB.map((p) => p.id)).toEqual(['g-brush', 'doc-b-brush'])

    const rectWithBuiltIns = filterToolPresets(userPresets, {
      toolFilter: 'rect',
      documentId: 'doc-a',
      includeBuiltIns: true,
    })
    expect(rectWithBuiltIns.some((p) => p.id === 'doc-a-rect')).toBe(true)
    expect(rectWithBuiltIns.some((p) => p.id === 'builtin-shape-rounded-pill')).toBe(true)
    expect(rectWithBuiltIns.every((p) => resolveToolPresetTarget(p) === 'rect')).toBe(true)
  })

  it('duplicates user and built-in presets as editable custom presets and renames user presets only', () => {
    const initial: ToolPreset[] = [makeCustomPreset()]
    const duplicatedBuiltIn = duplicateToolPreset(initial, 'builtin-bayer-shader', 'Copy')
    expect(duplicatedBuiltIn).toHaveLength(2)
    expect(duplicatedBuiltIn[0]?.name).toBe('Bayer 4×4 Shader (Copy)')
    expect(duplicatedBuiltIn[0]?.builtIn).toBe(false)
    expect(duplicatedBuiltIn[0]?.brushMode).toBe('dither')
    expect(duplicatedBuiltIn[0]?.ditherPattern).toBe('bayer-4x4')

    const renamed = renameToolPreset(duplicatedBuiltIn, 'custom-1', '  Crisp Ink 4px  ')
    expect(renamed.find((p) => p.id === 'custom-1')?.name).toBe('Crisp Ink 4px')

    // Empty / whitespace rename is a no-op
    const ignored = renameToolPreset(renamed, 'custom-1', '   ')
    expect(ignored.find((p) => p.id === 'custom-1')?.name).toBe('Crisp Ink 4px')

    // Built-in presets passed in user array cannot be renamed directly
    const protectedList = renameToolPreset([BUILT_IN_TOOL_PRESETS[0]!], BUILT_IN_TOOL_PRESETS[0]!.id, 'Hacked')
    expect(protectedList[0]?.name).toBe(BUILT_IN_TOOL_PRESETS[0]!.name)
  })

  it('normalizes imported presets safely and prevents duplicate ID collisions on JSON import/export', () => {
    expect(normalizeToolPreset(null)).toBeNull()
    expect(normalizeToolPreset({ id: 'x', name: '   ' })).toBeNull()

    const clamped = normalizeToolPreset({
      id: 'p-clamp',
      name: 'Clamped Brush',
      tool: 'unknown-tool',
      scope: 'document',
      builtIn: true,
      brushSize: 999,
      opacity: -10,
      stabilizer: 500,
    })
    expect(clamped).not.toBeNull()
    expect(clamped?.tool).toBe('brush')
    expect(clamped?.scope).toBe('document')
    expect(clamped?.builtIn).toBe(false)
    expect(clamped?.brushSize).toBe(64)
    expect(clamped?.opacity).toBe(1)
    expect(clamped?.stabilizer).toBe(100)

    const existing: ToolPreset[] = [
      makeCustomPreset({
        id: 'full-fill',
        name: 'Warm Gradient',
        tool: 'fill',
        bucketOptions: {
          ...DEFAULT_PERSISTED_TOOL_OPTIONS.bucketOptions,
          fillMode: 'radial-gradient',
          tolerance: 24,
          ditherPattern: 'bayer-2x2',
          contiguous: false,
        },
      }),
    ]

    const exported = exportToolPresetsJson([...existing, BUILT_IN_TOOL_PRESETS[0]!])
    const parsedExport = JSON.parse(exported) as { format: string; presets: ToolPreset[] }
    expect(parsedExport.format).toBe('pxlb-tool-presets')
    // Built-ins excluded from export
    expect(parsedExport.presets).toHaveLength(1)

    const { nextPresets, importedCount } = importToolPresetsJson(exported, existing)
    expect(importedCount).toBe(1)
    expect(nextPresets).toHaveLength(2)
    expect(nextPresets[0]?.id).not.toBe(nextPresets[1]?.id)
    expect(nextPresets[0]?.bucketOptions?.fillMode).toBe('radial-gradient')
    expect(nextPresets[0]?.bucketOptions?.tolerance).toBe(24)

    const badImport = importToolPresetsJson('{invalid-json', existing)
    expect(badImport.importedCount).toBe(0)
    expect(badImport.nextPresets).toEqual(existing)
  })

  it('produces readable parameter summaries across tool families', () => {
    expect(describeToolPresetSummary(BUILT_IN_TOOL_PRESETS.find((p) => p.id === 'builtin-fill-global-bayer')!)).toContain('T12')
    expect(describeToolPresetSummary(BUILT_IN_TOOL_PRESETS.find((p) => p.id === 'builtin-shape-rounded-pill')!)).toContain('R4')
    expect(describeToolPresetSummary(BUILT_IN_TOOL_PRESETS.find((p) => p.id === 'builtin-soft-neon-glow')!)).toContain('145%')
    expect(describeToolPresetSummary(BUILT_IN_TOOL_PRESETS.find((p) => p.id === 'builtin-liquify-push-6px')!)).toContain('push')
  })
})
