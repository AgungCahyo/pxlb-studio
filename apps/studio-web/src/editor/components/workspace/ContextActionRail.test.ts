import { describe, expect, it } from 'vitest'
import {
  CONTEXT_BRUSH_OVERFLOW_VARIANTS,
  CONTEXT_BRUSH_PRIMARY_VARIANTS,
  CONTEXT_ERASER_VARIANTS,
  CONTEXT_FILL_VARIANTS,
  CONTEXT_LIQUIFY_VARIANTS,
  CONTEXT_SHAPE_VARIANTS,
  resolveContextRailSections,
} from './ContextActionRail'

describe('ContextActionRail variant & responsibility resolution', () => {
  it('exposes complete non-overlapping tool variant groups', () => {
    expect(CONTEXT_SHAPE_VARIANTS.map((v) => v.mode)).toEqual([
      'rect-outline',
      'rect-filled',
      'ellipse-outline',
      'ellipse-filled',
      'polygon-outline',
      'polygon-filled',
    ])
    expect(CONTEXT_BRUSH_PRIMARY_VARIANTS.map((v) => v.mode)).toEqual([
      'square',
      'round',
      'dither',
      'spray',
      'spray-opacity',
    ])
    expect(CONTEXT_BRUSH_OVERFLOW_VARIANTS.map((v) => v.mode)).toEqual([
      'jumble',
      'contour',
      'blur',
      'custom',
    ])
    expect(CONTEXT_ERASER_VARIANTS.map((v) => v.mode)).toEqual([
      'square',
      'round',
      'spray',
      'spray-opacity',
    ])
    expect(CONTEXT_FILL_VARIANTS.map((v) => v.mode)).toEqual([
      'solid',
      'linear-gradient',
      'radial-gradient',
    ])
    expect(CONTEXT_LIQUIFY_VARIANTS).toEqual(['push', 'expand', 'shrink'])
  })

  it('activates only matching tool variants and selection quick actions in normal editing', () => {
    expect(
      resolveContextRailSections({
        tool: 'fill',
        textEditingOpen: false,
        hasSelection: false,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
      }),
    ).toEqual({
      showShapeVariants: false,
      showLineVariants: false,
      showLiquifyVariants: false,
      showBrushVariants: false,
      showEraserVariants: false,
      showFillVariants: true,
      showEyedropperActions: false,
      showPanActions: false,
      showMoveActions: false,
      showSelectionTools: false,
      showSelectionActions: false,
      showLightingActions: false,
      showCanvasUtilityGroup: true,
    })

    expect(
      resolveContextRailSections({
        tool: 'light-beam',
        textEditingOpen: false,
        hasSelection: true,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
      }),
    ).toMatchObject({
      showBrushVariants: false,
      showSelectionTools: false,
      showSelectionActions: true,
      showLightingActions: true,
      showCanvasUtilityGroup: true,
    })
  })

  it('hides all drawing tool variants and selection groups during Text editing mode', () => {
    expect(
      resolveContextRailSections({
        tool: 'brush',
        textEditingOpen: true,
        hasSelection: true,
        canPasteSelection: true,
        hasPanControls: true,
        hasEffectsPanel: true,
      }),
    ).toEqual({
      showShapeVariants: false,
      showLineVariants: false,
      showLiquifyVariants: false,
      showBrushVariants: false,
      showEraserVariants: false,
      showFillVariants: false,
      showEyedropperActions: false,
      showPanActions: false,
      showMoveActions: false,
      showSelectionTools: false,
      showSelectionActions: false,
      showLightingActions: false,
      showCanvasUtilityGroup: true,
    })
  })

  it('hides only duplicated tool variants when PropertiesPanel is open and expanded', () => {
    const duplicatedTools = ['brush', 'eraser', 'rect', 'fill', 'liquify', 'eyedropper', 'line'] as const
    for (const tool of duplicatedTools) {
      expect(
        resolveContextRailSections({
          tool,
          textEditingOpen: false,
          hasSelection: true,
          canPasteSelection: true,
          hasPanControls: true,
          hasEffectsPanel: true,
          propertiesOpen: true,
          propertiesCollapsed: false,
        }),
      ).toEqual({
        showShapeVariants: false,
        showLineVariants: false,
        showLiquifyVariants: false,
        showBrushVariants: false,
        showEraserVariants: false,
        showFillVariants: false,
        showEyedropperActions: false,
        showPanActions: false,
        showMoveActions: false,
        showSelectionTools: false,
        showSelectionActions: true,
        showLightingActions: false,
        showCanvasUtilityGroup: true,
      })
    }

    // Unique contextual actions stay visible when PropertiesPanel is open
    expect(
      resolveContextRailSections({
        tool: 'move',
        textEditingOpen: false,
        hasSelection: false,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
        propertiesOpen: true,
        propertiesCollapsed: false,
      }),
    ).toMatchObject({
      showMoveActions: true,
      showCanvasUtilityGroup: true,
    })

    expect(
      resolveContextRailSections({
        tool: 'pan',
        textEditingOpen: false,
        hasSelection: false,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
        propertiesOpen: true,
        propertiesCollapsed: false,
      }),
    ).toMatchObject({
      showPanActions: true,
      showCanvasUtilityGroup: true,
    })

    expect(
      resolveContextRailSections({
        tool: 'selection',
        textEditingOpen: false,
        hasSelection: true,
        canPasteSelection: true,
        hasPanControls: true,
        hasEffectsPanel: true,
        propertiesOpen: true,
        propertiesCollapsed: false,
      }),
    ).toMatchObject({
      showSelectionTools: true,
      showSelectionActions: true,
      showCanvasUtilityGroup: true,
    })

    expect(
      resolveContextRailSections({
        tool: 'light-brush',
        textEditingOpen: false,
        hasSelection: false,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
        propertiesOpen: true,
        propertiesCollapsed: false,
      }),
    ).toMatchObject({
      showLightingActions: true,
      showCanvasUtilityGroup: true,
    })
  })

  it('restores tool variants when PropertiesPanel is closed or collapsed', () => {
    expect(
      resolveContextRailSections({
        tool: 'brush',
        textEditingOpen: false,
        hasSelection: false,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
        propertiesOpen: false,
        propertiesCollapsed: false,
      }).showBrushVariants,
    ).toBe(true)

    expect(
      resolveContextRailSections({
        tool: 'rect',
        textEditingOpen: false,
        hasSelection: false,
        canPasteSelection: false,
        hasPanControls: true,
        hasEffectsPanel: true,
        propertiesOpen: true,
        propertiesCollapsed: true,
      }).showShapeVariants,
    ).toBe(true)
  })
})
