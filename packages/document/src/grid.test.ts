import { describe, expect, it } from 'vitest'
import { createDocument } from './document'
import {
  DEFAULT_GRID_COLORS,
  DEFAULT_GRID_CONFIG,
  GRID_TYPES,
  getGridTypeCapabilities,
  normalizeGridConfig,
  validateGridConfig,
  type GridConfig,
} from './grid'
import { createDeterministicIdFactory } from './ids'
import { validateDocument } from './validation'

describe('Unified GridConfig schema & backward compatibility (@pxlb/document)', () => {
  it('defaults to hidden, non-snapping square grid', () => {
    expect(DEFAULT_GRID_CONFIG.type).toBe('square')
    expect(DEFAULT_GRID_CONFIG.visible).toBe(false)
    expect(DEFAULT_GRID_CONFIG.snapEnabled).toBe(false)
    expect(DEFAULT_GRID_CONFIG.cellWidth).toBe(16)
    expect(DEFAULT_GRID_CONFIG.cellHeight).toBe(16)
    expect(validateGridConfig(DEFAULT_GRID_CONFIG)).toEqual([])
  })

  it('exposes accurate capability flags for all 7 grid types', () => {
    expect(GRID_TYPES).toEqual([
      'square',
      'isometric',
      'hexagonal',
      'diamond',
      'dot',
      'triangular',
      'custom',
    ])

    const sq = getGridTypeCapabilities('square')
    expect(sq.supportsCellWidth).toBe(true)
    expect(sq.supportsCellHeight).toBe(true)
    expect(sq.supportsSpacing).toBe(true)
    expect(sq.supportsRotation).toBe(false)
    expect(sq.supportsIsoRatio).toBe(false)
    expect(sq.supportsHexOrientation).toBe(false)

    const iso = getGridTypeCapabilities('isometric')
    expect(iso.supportsCellHeight).toBe(false)
    expect(iso.singleSizeLabel).toBe('tileWidth')
    expect(iso.supportsIsoRatio).toBe(true)
    expect(iso.supportsIsoGuides).toBe(true)
    expect(iso.supportsDotSize).toBe(false)

    const hex = getGridTypeCapabilities('hexagonal')
    expect(hex.singleSizeLabel).toBe('hexSize')
    expect(hex.supportsHexOrientation).toBe(true)
    expect(hex.supportsRotation).toBe(true)

    const dot = getGridTypeCapabilities('dot')
    expect(dot.supportsCellWidth).toBe(false)
    expect(dot.supportsSpacing).toBe(true)
    expect(dot.supportsDotSize).toBe(true)
    expect(dot.availableSnapTargets).toEqual(['auto', 'dots'])

    const tri = getGridTypeCapabilities('triangular')
    expect(tri.supportsTriangleOrientation).toBe(true)
    expect(tri.supportsCellHeight).toBe(true)
  })

  it('clamps out-of-range fields and expands shorthand hex colors cleanly', () => {
    const normalized = normalizeGridConfig({
      type: 'hexagonal',
      visible: true,
      snapEnabled: true,
      snapStrength: 250,
      snapTarget: 'edges', // invalid for hexagonal -> coerced to 'auto'
      cellWidth: -10,
      cellHeight: 9999,
      originX: 99999,
      offsetY: -99999,
      rotationDeg: 720,
      color: '#3F8',
      opacity: -20,
      lineThickness: 12,
      isoRatio: 9,
      dotSize: 0,
    })

    expect(normalized.type).toBe('hexagonal')
    expect(normalized.snapStrength).toBe(100)
    expect(normalized.snapTarget).toBe('auto')
    expect(normalized.cellWidth).toBe(1)
    expect(normalized.cellHeight).toBe(512)
    expect(normalized.originX).toBe(4096)
    expect(normalized.offsetY).toBe(-2048)
    expect(normalized.rotationDeg).toBe(180)
    expect(normalized.color).toBe('#33ff88')
    expect(normalized.opacity).toBe(0)
    expect(normalized.lineThickness).toBe(6)
    expect(normalized.isoRatio).toBe(4)
    expect(normalized.dotSize).toBe(1)
    expect(validateGridConfig(normalized)).toEqual([])
  })

  it('strips rotation when normalized for square/isometric grids', () => {
    const sq = normalizeGridConfig({ type: 'square', rotationDeg: 45 })
    expect(sq.rotationDeg).toBe(0)
    const iso = normalizeGridConfig({ type: 'isometric', rotationDeg: 30 })
    expect(iso.rotationDeg).toBe(0)
    const custom = normalizeGridConfig({ type: 'custom', rotationDeg: 30 })
    expect(custom.rotationDeg).toBe(30)
  })

  it('validates legacy documents without doc.grid and accepts/rejects doc.grid cleanly', () => {
    const legacyDoc = createDocument({ idFactory: createDeterministicIdFactory(100) })
    expect(legacyDoc.grid).toBeUndefined()
    expect(validateDocument(legacyDoc)).toEqual([])

    const withValidGrid = {
      ...legacyDoc,
      grid: {
        ...DEFAULT_GRID_CONFIG,
        type: 'isometric' as const,
        visible: true,
        color: DEFAULT_GRID_COLORS.isometric,
      },
    }
    expect(validateDocument(withValidGrid)).toEqual([])

    const badGrid: GridConfig = {
      ...DEFAULT_GRID_CONFIG,
      cellWidth: 0,
      opacity: 140,
      color: 'not-a-hex',
    }
    const issues = validateDocument({ ...legacyDoc, grid: badGrid })
    expect(issues.map((item) => item.code)).toEqual(
      expect.arrayContaining(['GRID_CELL_WIDTH', 'GRID_OPACITY', 'GRID_COLOR']),
    )
  })
})
