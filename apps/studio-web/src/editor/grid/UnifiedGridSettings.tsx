import {
  DEFAULT_GRID_CONFIG,
  GRID_TYPES,
  getGridTypeCapabilities,
  normalizeGridConfig,
  type GridConfig,
  type GridSnapTarget,
  type GridType,
  type HexOrientation,
  type TriangleOrientation,
} from '@pxlb/document'
import { StudioColorField } from '../components/StudioColorField'
import { Icon } from '../icons'
import { NumericInput } from '../input/NumericInput'
import { useStudioText } from '../localeContext'
import type { PerspectiveGuideMode, PerspectiveGuideOptions } from '../render'
import { switchGridType } from './gridConfig'
import {
  createPerspectivePreset,
  movePerspectiveHorizon,
  movePerspectiveVanishingPoint,
  normalizePerspectiveGuides,
  resolvePerspectiveMode,
} from './perspectiveGuides'

export interface UnifiedGridSettingsProps {
  readonly config: GridConfig
  readonly onChange: (next: GridConfig) => void
  readonly docWidth?: number | undefined
  readonly docHeight?: number | undefined
  readonly showPixelGrid?: boolean | undefined
  readonly onTogglePixelGrid?: ((val: boolean) => void) | undefined
  readonly pixelSnap?: boolean | undefined
  readonly onTogglePixelSnap?: ((val: boolean) => void) | undefined
  readonly freehandSnap?: boolean | undefined
  readonly onToggleFreehandSnap?: ((val: boolean) => void) | undefined
  readonly gridThreshold?: number | undefined
  readonly onChangeGridThreshold?: ((val: number) => void) | undefined
  readonly perspectiveGuides?: PerspectiveGuideOptions | undefined
  readonly onUpdatePerspectiveGuides?: ((next: PerspectiveGuideOptions) => void) | undefined
  readonly onEditPerspectiveGuides?: (() => void) | undefined
  readonly onReset?: (() => void) | undefined
}

const GRID_TYPE_LABEL_KEYS: Readonly<Record<GridType,
  | 'grid.type.square'
  | 'grid.type.isometric'
  | 'grid.type.hexagonal'
  | 'grid.type.diamond'
  | 'grid.type.dot'
  | 'grid.type.triangular'
  | 'grid.type.custom'>> = {
  square: 'grid.type.square',
  isometric: 'grid.type.isometric',
  hexagonal: 'grid.type.hexagonal',
  diamond: 'grid.type.diamond',
  dot: 'grid.type.dot',
  triangular: 'grid.type.triangular',
  custom: 'grid.type.custom',
}

const SNAP_TARGET_LABEL_KEYS: Readonly<Record<GridSnapTarget,
  | 'grid.snapTarget.auto'
  | 'grid.snapTarget.intersections'
  | 'grid.snapTarget.centers'
  | 'grid.snapTarget.edges'
  | 'grid.snapTarget.dots'>> = {
  auto: 'grid.snapTarget.auto',
  intersections: 'grid.snapTarget.intersections',
  centers: 'grid.snapTarget.centers',
  edges: 'grid.snapTarget.edges',
  dots: 'grid.snapTarget.dots',
}

export function UnifiedGridSettings({
  config,
  onChange,
  docWidth = 64,
  docHeight = 64,
  showPixelGrid,
  onTogglePixelGrid,
  pixelSnap,
  onTogglePixelSnap,
  freehandSnap,
  onToggleFreehandSnap,
  gridThreshold,
  onChangeGridThreshold,
  perspectiveGuides,
  onUpdatePerspectiveGuides,
  onEditPerspectiveGuides,
  onReset,
}: UnifiedGridSettingsProps) {
  const t = useStudioText()
  const caps = getGridTypeCapabilities(config.type)

  const update = (patch: Partial<GridConfig>) => {
    onChange(normalizeGridConfig({ ...config, ...patch }, config))
  }

  const sizeLabel =
    caps.singleSizeLabel === 'tileWidth'
      ? t('grid.tileWidth')
      : caps.singleSizeLabel === 'hexSize'
        ? t('grid.hexSize')
        : t('grid.cellSize')

  const showPixelGridCard =
    (showPixelGrid !== undefined && onTogglePixelGrid !== undefined) ||
    (pixelSnap !== undefined && onTogglePixelSnap !== undefined)

  const currentPerspectiveMode: PerspectiveGuideMode = perspectiveGuides
    ? resolvePerspectiveMode(perspectiveGuides)
    : '1-point'

  const updatePerspective = (next: PerspectiveGuideOptions) => {
    onUpdatePerspectiveGuides?.(normalizePerspectiveGuides(next, docWidth, docHeight))
  }

  return (
    <div className="settings-group grid-settings-compact" data-testid="unified-grid-settings">
      {/* Pixel Grid */}
      {showPixelGridCard ? (
        <section className="studio-section grid-section" data-testid="grid-pixel-card">
          <header className="studio-section-head">
            <span className="studio-section-title">{t('grid.section.pixelGrid')}</span>
          </header>
          <div className="grid-toggle-row">
            {showPixelGrid !== undefined && onTogglePixelGrid ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="grid-pixel-toggle"
                  checked={showPixelGrid}
                  onChange={(e) => onTogglePixelGrid(e.target.checked)}
                />
                <span>{t('grid.pixelGrid')}</span>
              </label>
            ) : null}
            {pixelSnap !== undefined && onTogglePixelSnap ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="grid-pixel-snap-toggle"
                  checked={pixelSnap}
                  onChange={(e) => onTogglePixelSnap(e.target.checked)}
                />
                <span>{t('grid.pixelSnap')}</span>
              </label>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Geometric Grid */}
      <section className="studio-section grid-section" data-testid="grid-geometric-card">
        <header className="studio-section-head">
          <span className="studio-section-title">{t('grid.section.geometricGrid')}</span>
        </header>

        <div className="grid-toggle-row">
          <label className="check-row">
            <input
              type="checkbox"
              data-testid="grid-visible-toggle"
              checked={config.visible}
              onChange={(e) => update({ visible: e.target.checked })}
            />
            <span>{t('grid.visible')}</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              data-testid="grid-snap-toggle"
              checked={config.snapEnabled}
              onChange={(e) => update({ snapEnabled: e.target.checked })}
            />
            <span>{t('grid.snapToGrid')}</span>
          </label>
        </div>

        {freehandSnap !== undefined && onToggleFreehandSnap !== undefined ? (
          <label className="check-row">
            <input
              type="checkbox"
              data-testid="grid-freehand-snap-toggle"
              checked={freehandSnap}
              onChange={(e) => onToggleFreehandSnap(e.target.checked)}
            />
            <span>{t('grid.freehandSnap')}</span>
          </label>
        ) : null}

        <label className="select-row">
          <span>{t('grid.type')}</span>
          <select
            aria-label={t('grid.type')}
            data-testid="grid-type-select"
            value={config.type}
            onChange={(e) => onChange(switchGridType(config, e.target.value as GridType))}
          >
            {GRID_TYPES.map((gridType) => (
              <option key={gridType} value={gridType}>
                {t(GRID_TYPE_LABEL_KEYS[gridType])}
              </option>
            ))}
          </select>
        </label>

        {caps.supportsCellWidth ? (
          caps.supportsCellHeight ? (
            <div className="select-row">
              <span>{t('grid.cellSize')}</span>
              <div className="layer-props-pair grid-pair-row">
                <NumericInput
                  min={1}
                  max={512}
                  value={config.cellWidth}
                  aria-label={`${t('grid.cellSize')} W`}
                  data-testid="grid-cell-width"
                  onCommit={(cellWidth) => update({ cellWidth })}
                />
                <NumericInput
                  min={1}
                  max={512}
                  value={config.cellHeight}
                  aria-label={`${t('grid.cellSize')} H`}
                  data-testid="grid-cell-height"
                  onCommit={(cellHeight) => update({ cellHeight })}
                />
              </div>
            </div>
          ) : (
            <div className="select-row">
              <span>{sizeLabel}</span>
              <NumericInput
                min={config.type === 'isometric' ? 4 : 2}
                max={512}
                value={config.cellWidth}
                aria-label={sizeLabel}
                data-testid="grid-cell-width"
                onCommit={(cellWidth) => update({ cellWidth })}
              />
            </div>
          )
        ) : caps.supportsSpacing ? (
          <div className="select-row">
            <span>{t('grid.spacing')}</span>
            <div className="layer-props-pair grid-pair-row">
              <NumericInput
                min={config.type === 'dot' ? 2 : 0}
                max={256}
                value={config.spacingX}
                aria-label={`${t('grid.spacing')} X`}
                data-testid="grid-spacing-x"
                onCommit={(spacingX) => update({ spacingX })}
              />
              <NumericInput
                min={config.type === 'dot' ? 2 : 0}
                max={256}
                value={config.spacingY}
                aria-label={`${t('grid.spacing')} Y`}
                data-testid="grid-spacing-y"
                onCommit={(spacingY) => update({ spacingY })}
              />
            </div>
          </div>
        ) : null}

        {caps.supportsDotSize ? (
          <div className="select-row">
            <span>{t('grid.dotSize')}</span>
            <NumericInput
              min={1}
              max={12}
              integer={false}
              step={0.5}
              value={config.dotSize}
              aria-label={t('grid.dotSize')}
              data-testid="grid-dot-size"
              onCommit={(dotSize) => update({ dotSize })}
            />
          </div>
        ) : null}

        <details className="studio-section grid-advanced-disclosure" data-testid="grid-advanced-details">
          <summary className="grid-advanced-summary">{t('grid.moreOptions')}</summary>
          <div className="grid-advanced-body">
            {caps.supportsCellWidth && caps.supportsSpacing ? (
              <div className="select-row">
                <span>{t('grid.spacing')}</span>
                <div className="layer-props-pair grid-pair-row">
                  <NumericInput
                    min={0}
                    max={256}
                    value={config.spacingX}
                    aria-label={`${t('grid.spacing')} X`}
                    data-testid="grid-spacing-x"
                    onCommit={(spacingX) => update({ spacingX })}
                  />
                  <NumericInput
                    min={0}
                    max={256}
                    value={config.spacingY}
                    aria-label={`${t('grid.spacing')} Y`}
                    data-testid="grid-spacing-y"
                    onCommit={(spacingY) => update({ spacingY })}
                  />
                </div>
              </div>
            ) : null}

            {caps.supportsOrigin ? (
              <div className="select-row">
                <span>{t('grid.origin')}</span>
                <div className="layer-props-pair grid-pair-row">
                  <NumericInput
                    min={-4096}
                    max={4096}
                    value={config.originX}
                    aria-label={`${t('grid.origin')} X`}
                    data-testid="grid-origin-x"
                    onCommit={(originX) => update({ originX })}
                  />
                  <NumericInput
                    min={-4096}
                    max={4096}
                    value={config.originY}
                    aria-label={`${t('grid.origin')} Y`}
                    data-testid="grid-origin-y"
                    onCommit={(originY) => update({ originY })}
                  />
                </div>
              </div>
            ) : null}

            {caps.supportsOffset ? (
              <div className="select-row">
                <span>{t('grid.offset')}</span>
                <div className="layer-props-pair grid-pair-row">
                  <NumericInput
                    min={-2048}
                    max={2048}
                    value={config.offsetX}
                    aria-label={`${t('grid.offset')} X`}
                    data-testid="grid-offset-x"
                    onCommit={(offsetX) => update({ offsetX })}
                  />
                  <NumericInput
                    min={-2048}
                    max={2048}
                    value={config.offsetY}
                    aria-label={`${t('grid.offset')} Y`}
                    data-testid="grid-offset-y"
                    onCommit={(offsetY) => update({ offsetY })}
                  />
                </div>
              </div>
            ) : null}

            <div className="select-row">
              <span>{t('grid.color')}</span>
              <StudioColorField
                label={t('grid.color')}
                value={config.color}
                testId="grid-color-field"
                onChange={(color) => update({ color })}
              />
            </div>

            <label className="select-row">
              <span>{t('grid.opacity')}</span>
              <div className="grid-range-row slider-num-pair">
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={config.opacity}
                  aria-label={t('grid.opacity')}
                  data-testid="grid-opacity-slider"
                  onChange={(e) => update({ opacity: Number(e.target.value) })}
                />
                <NumericInput
                  min={5}
                  max={100}
                  unit="%"
                  defaultValue={50}
                  value={config.opacity}
                  aria-label={t('grid.opacity')}
                  data-testid="grid-opacity-num"
                  onCommit={(opacity) => update({ opacity })}
                />
              </div>
            </label>

            {config.type !== 'dot' ? (
              <div className="select-row">
                <span>{t('grid.thickness')}</span>
                <NumericInput
                  min={0.5}
                  max={6}
                  integer={false}
                  step={0.5}
                  value={config.lineThickness}
                  aria-label={t('grid.thickness')}
                  data-testid="grid-thickness-input"
                  onCommit={(lineThickness) => update({ lineThickness })}
                />
              </div>
            ) : null}

            {caps.supportsHexOrientation ? (
              <label className="select-row">
                <span>{t('grid.orientation')}</span>
                <select
                  aria-label={t('grid.orientation')}
                  data-testid="grid-hex-orientation"
                  value={config.hexOrientation}
                  onChange={(e) => update({ hexOrientation: e.target.value as HexOrientation })}
                >
                  <option value="pointy-top">{t('grid.hex.pointyTop')}</option>
                  <option value="flat-top">{t('grid.hex.flatTop')}</option>
                </select>
              </label>
            ) : null}

            {caps.supportsTriangleOrientation ? (
              <label className="select-row">
                <span>{t('grid.orientation')}</span>
                <select
                  aria-label={t('grid.orientation')}
                  data-testid="grid-tri-orientation"
                  value={config.triangleOrientation}
                  onChange={(e) =>
                    update({ triangleOrientation: e.target.value as TriangleOrientation })
                  }
                >
                  <option value="up">{t('grid.tri.up')}</option>
                  <option value="down">{t('grid.tri.down')}</option>
                </select>
              </label>
            ) : null}

            {caps.supportsIsoRatio ? (
              <div className="select-row">
                <span>{t('grid.isoRatio')}</span>
                <div className="grid-iso-ratio-controls">
                  <button
                    type="button"
                    className={`mini-button ${Math.abs(config.isoRatio - 2) < 0.01 ? 'active' : ''}`}
                    data-testid="grid-iso-ratio-2to1"
                    onClick={() => update({ isoRatio: 2 })}
                  >
                    2:1
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${Math.abs(config.isoRatio - 1) < 0.01 ? 'active' : ''}`}
                    data-testid="grid-iso-ratio-1to1"
                    onClick={() => update({ isoRatio: 1 })}
                  >
                    1:1
                  </button>
                  <NumericInput
                    min={0.5}
                    max={4}
                    integer={false}
                    step={0.25}
                    value={config.isoRatio}
                    aria-label={t('grid.isoRatio')}
                    data-testid="grid-iso-ratio-input"
                    onCommit={(isoRatio) => update({ isoRatio })}
                  />
                </div>
              </div>
            ) : null}

            {caps.supportsIsoGuides ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="grid-iso-guides-toggle"
                  checked={config.isoShowGuides}
                  onChange={(e) => update({ isoShowGuides: e.target.checked })}
                />
                <span>{t('grid.isoGuides')}</span>
              </label>
            ) : null}

            {caps.supportsRotation ? (
              <div className="select-row">
                <span>{t('grid.rotation')}</span>
                <NumericInput
                  min={-180}
                  max={180}
                  integer={false}
                  step={5}
                  value={config.rotationDeg}
                  aria-label={t('grid.rotation')}
                  data-testid="grid-rotation-input"
                  onCommit={(rotationDeg) => update({ rotationDeg })}
                />
              </div>
            ) : null}

            {caps.availableSnapTargets.length > 1 ? (
              <label className="select-row">
                <span>{t('grid.snapTarget')}</span>
                <select
                  aria-label={t('grid.snapTarget')}
                  data-testid="grid-snap-target-select"
                  value={config.snapTarget}
                  onChange={(e) => update({ snapTarget: e.target.value as GridSnapTarget })}
                >
                  {caps.availableSnapTargets.map((target) => (
                    <option key={target} value={target}>
                      {t(SNAP_TARGET_LABEL_KEYS[target])}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {config.snapEnabled ? (
              <label className="select-row">
                <span>{t('grid.snapStrength')}</span>
                <div className="grid-range-row slider-num-pair">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.snapStrength}
                    aria-label={t('grid.snapStrength')}
                    data-testid="grid-snap-strength-slider"
                    onChange={(e) => update({ snapStrength: Number(e.target.value) })}
                  />
                  <NumericInput
                    min={0}
                    max={100}
                    unit="%"
                    defaultValue={100}
                    value={config.snapStrength}
                    aria-label={t('grid.snapStrength')}
                    data-testid="grid-snap-strength-num"
                    onCommit={(snapStrength) => update({ snapStrength })}
                  />
                </div>
              </label>
            ) : null}

            {gridThreshold !== undefined && onChangeGridThreshold ? (
              <div className="select-row">
                <span>{t('grid.pixelGridThreshold')}</span>
                <NumericInput
                  min={2}
                  max={24}
                  value={gridThreshold}
                  aria-label={t('grid.pixelGridThreshold')}
                  data-testid="grid-pixel-threshold-input"
                  onCommit={onChangeGridThreshold}
                />
              </div>
            ) : null}

            <div className="grid-reset-row">
              <button
                type="button"
                className="button"
                data-testid="grid-reset-btn"
                onClick={() => (onReset ? onReset() : onChange(DEFAULT_GRID_CONFIG))}
              >
                {t('grid.reset')}
              </button>
            </div>
          </div>
        </details>
      </section>

      {/* Perspective Guides */}
      {perspectiveGuides && onUpdatePerspectiveGuides ? (
        <section className="studio-section grid-section" data-testid="grid-perspective-card">
          <header className="studio-section-head">
            <span className="studio-section-title">{t('grid.section.perspectiveGuides')}</span>
          </header>

          <div className="grid-toggle-row">
            <label className="check-row">
              <input
                type="checkbox"
                data-testid="perspective-enabled-toggle"
                checked={perspectiveGuides.enabled}
                onChange={(e) => updatePerspective({ ...perspectiveGuides, enabled: e.target.checked })}
              />
              <span>{t('grid.perspective.enabled')}</span>
            </label>
          </div>

          <label className="select-row">
            <span>{t('grid.perspective.type')}</span>
            <select
              aria-label={t('grid.perspective.type')}
              data-testid="perspective-type-select"
              value={currentPerspectiveMode}
              onChange={(e) => {
                const nextMode = e.target.value as PerspectiveGuideMode
                onUpdatePerspectiveGuides(
                  createPerspectivePreset(nextMode, docWidth, docHeight, perspectiveGuides),
                )
              }}
            >
              <option value="1-point">{t('grid.perspective.1point')}</option>
              <option value="2-point">{t('grid.perspective.2point')}</option>
              <option value="3-point">{t('grid.perspective.3point')}</option>
              <option value="custom">{t('grid.perspective.custom')}</option>
            </select>
          </label>

          {onEditPerspectiveGuides ? (
            <div className="grid-reset-row">
              <button
                type="button"
                className="button full-width-btn"
                data-testid="perspective-edit-btn"
                onClick={onEditPerspectiveGuides}
              >
                {t('grid.perspective.editGuides')}
              </button>
            </div>
          ) : null}

          <details
            className="studio-section grid-advanced-disclosure"
            data-testid="perspective-advanced-details"
          >
            <summary className="grid-advanced-summary">{t('grid.moreOptions')}</summary>
            <div className="grid-advanced-body">
              <div className="grid-toggle-row">
                <label className="check-row">
                  <input
                    type="checkbox"
                    data-testid="perspective-snap-toggle"
                    checked={Boolean(perspectiveGuides.snapEnabled)}
                    onChange={(e) =>
                      updatePerspective({ ...perspectiveGuides, snapEnabled: e.target.checked })
                    }
                  />
                  <span>{t('grid.perspective.snap')}</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    data-testid="perspective-horizon-toggle"
                    checked={perspectiveGuides.showHorizon !== false}
                    onChange={(e) =>
                      updatePerspective({ ...perspectiveGuides, showHorizon: e.target.checked })
                    }
                  />
                  <span>{t('grid.perspective.showHorizon')}</span>
                </label>
              </div>

              <div className="select-row">
                <span>{t('grid.perspective.horizonY')}</span>
                <NumericInput
                  min={-docHeight * 2}
                  max={docHeight * 3}
                  integer={false}
                  step={1}
                  value={perspectiveGuides.horizonY ?? Math.round(docHeight / 2)}
                  aria-label={t('grid.perspective.horizonY')}
                  data-testid="perspective-horizon-y"
                  onCommit={(horizonY) =>
                    onUpdatePerspectiveGuides(
                      movePerspectiveHorizon(perspectiveGuides, horizonY, docHeight),
                    )
                  }
                />
              </div>

              <label className="select-row">
                <span>{t('canvasTools.extra.rayCountVal', { count: perspectiveGuides.lineCount })}</span>
                <div className="grid-range-row slider-num-pair">
                  <input
                    type="range"
                    min={4}
                    max={36}
                    value={perspectiveGuides.lineCount}
                    aria-label={t('canvasTools.extra.rayCountVal', {
                      count: perspectiveGuides.lineCount,
                    })}
                    data-testid="perspective-ray-count"
                    onChange={(e) =>
                      updatePerspective({ ...perspectiveGuides, lineCount: Number(e.target.value) })
                    }
                  />
                  <NumericInput
                    min={4}
                    max={36}
                    defaultValue={12}
                    value={perspectiveGuides.lineCount}
                    aria-label={t('canvasTools.extra.rayCountVal', {
                      count: perspectiveGuides.lineCount,
                    })}
                    data-testid="perspective-ray-count-num"
                    onCommit={(lineCount) => updatePerspective({ ...perspectiveGuides, lineCount })}
                  />
                </div>
              </label>

              <div className="select-row">
                <span>{t('grid.color')}</span>
                <StudioColorField
                  label={t('grid.color')}
                  value={perspectiveGuides.color}
                  testId="perspective-color-field"
                  onChange={(color) => updatePerspective({ ...perspectiveGuides, color })}
                />
              </div>

              <div className="guides-list">
                {perspectiveGuides.points.map((pt, idx) => (
                  <div key={pt.id} className="guide-row">
                    <span>{t('guides.pointLabel', { n: idx + 1 })}</span>
                    <div className="layer-props-pair grid-pair-row">
                      <NumericInput
                        integer={false}
                        aria-label={t('canvasTools.extra.perspPtXAria', { n: idx + 1 })}
                        value={pt.x}
                        onCommit={(x) =>
                          onUpdatePerspectiveGuides(
                            movePerspectiveVanishingPoint(
                              perspectiveGuides,
                              pt.id,
                              x,
                              pt.y,
                              docWidth,
                              docHeight,
                            ),
                          )
                        }
                      />
                      <NumericInput
                        integer={false}
                        aria-label={t('canvasTools.extra.perspPtYAria', { n: idx + 1 })}
                        value={pt.y}
                        onCommit={(y) =>
                          onUpdatePerspectiveGuides(
                            movePerspectiveVanishingPoint(
                              perspectiveGuides,
                              pt.id,
                              pt.x,
                              y,
                              docWidth,
                              docHeight,
                            ),
                          )
                        }
                      />
                    </div>
                    {perspectiveGuides.points.length > 1 ? (
                      <button
                        type="button"
                        className="mini-button"
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                        onClick={() =>
                          updatePerspective({
                            ...perspectiveGuides,
                            mode: 'custom',
                            points: perspectiveGuides.points.filter((p) => p.id !== pt.id),
                          })
                        }
                      >
                        <Icon name="trash" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              {perspectiveGuides.points.length < 3 ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  onClick={() =>
                    updatePerspective({
                      ...perspectiveGuides,
                      enabled: true,
                      mode: 'custom',
                      points: [
                        ...perspectiveGuides.points,
                        {
                          id: `vp-${Date.now()}`,
                          x: Math.round(docWidth / 2),
                          y: perspectiveGuides.horizonY ?? Math.round(docHeight / 2),
                        },
                      ],
                    })
                  }
                >
                  {t('guides.addPoint')}
                </button>
              ) : null}
            </div>
          </details>
        </section>
      ) : null}
    </div>
  )
}
