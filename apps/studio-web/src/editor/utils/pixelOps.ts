import type { GridConfig, Id, ProjectDocument } from '@pxlb/document'
import { readRgbaPixel, writeRgbaPixel, type WorkingPixelBuffer } from '@pxlb/engine'
import type { GridBounds } from '../grid/gridGeometry'
import type {
  CustomGridOptions,
  DrawCanvasOptions,
  IsometricGridOptions,
  PerspectiveGuideOptions,
} from '../render'
import type { WorkspacePreferences } from '../components/SettingsModal'
import { themeUsesLightChecker } from '../themeColors'

export interface RgbColor {
  readonly r: number
  readonly g: number
  readonly b: number
}

export function applyRgbaOutlineToWorking(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  rgb: RgbColor,
  alpha: number,
): boolean {
  const outlineAlpha = Math.max(1, alpha)
  const alphaCopy = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i += 1) {
    alphaCopy[i] = readRgbaPixel(working, i).a
  }
  let changed = false
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((alphaCopy[y * width + x] ?? 0) !== 0) continue
      const touchesSolid = dirs.some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return (
          nx >= 0 &&
          ny >= 0 &&
          nx < width &&
          ny < height &&
          (alphaCopy[ny * width + nx] ?? 0) > 0
        )
      })
      if (touchesSolid) {
        writeRgbaPixel(working, y * width + x, {
          r: rgb.r,
          g: rgb.g,
          b: rgb.b,
          a: outlineAlpha,
        })
        changed = true
      }
    }
  }
  return changed
}

export function replaceRgbaColorInWorking(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  fromRgb: RgbColor,
  toRgb: RgbColor,
  alpha: number,
): boolean {
  let changed = false
  for (let i = 0; i < width * height; i += 1) {
    const px = readRgbaPixel(working, i)
    if (px.a > 0 && px.r === fromRgb.r && px.g === fromRgb.g && px.b === fromRgb.b) {
      writeRgbaPixel(working, i, { r: toRgb.r, g: toRgb.g, b: toRgb.b, a: alpha })
      changed = true
    }
  }
  return changed
}

export interface BuildDrawCanvasOptionsParams {
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly prefs: Pick<
    WorkspacePreferences,
    'showPixelGrid' | 'gridThreshold' | 'tiledMode' | 'theme' | 'customThemeColors'
  >
  readonly gridConfig?: GridConfig | null
  readonly visibleBounds?: GridBounds | null
  readonly customGrid: CustomGridOptions
  readonly isometricGrid: IsometricGridOptions
  readonly perspectiveGuides: PerspectiveGuideOptions
}

export function buildDrawCanvasOptions({
  documentModel,
  activeLayerId,
  prefs,
  gridConfig = null,
  visibleBounds = null,
  customGrid,
  isometricGrid,
  perspectiveGuides,
}: BuildDrawCanvasOptionsParams): DrawCanvasOptions {
  const layer = documentModel.layers[activeLayerId]
  const tileGrid =
    layer?.kind === 'tilemap' && layer.tilemapConfig !== undefined
      ? {
          tileWidth: layer.tilemapConfig.tileWidth,
          tileHeight: layer.tilemapConfig.tileHeight,
        }
      : null
  return {
    showPixelGrid: prefs.showPixelGrid,
    gridThreshold: prefs.gridThreshold,
    tiledMode: prefs.tiledMode,
    checkerLight: themeUsesLightChecker(prefs.theme, prefs.customThemeColors),
    tileGrid,
    gridConfig,
    visibleBounds,
    customGrid,
    isometricGrid,
    perspectiveGuides,
    guides: documentModel.guides,
  }
}
