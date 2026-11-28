import { Icon, type IconName } from '../icons'
import type { SamplingMode, SelectionCombineMode, SelectionShapeType } from '../model'

export interface WandOptions {
  readonly contiguous: boolean
  readonly tolerance: number
  readonly samplingMode: SamplingMode
}

interface SelectionOptionsBarProps {
  readonly selectionType: SelectionShapeType
  readonly selectionMode: SelectionCombineMode
  readonly wandOptions: WandOptions
  readonly marchingAntsOpacity: number
  readonly polygonPointCount: number
  readonly hasSelection: boolean
  readonly transformActive?: boolean
  readonly onChangeType: (type: SelectionShapeType) => void
  readonly onChangeMode: (mode: SelectionCombineMode) => void
  readonly onChangeWandOptions: (patch: Partial<WandOptions>) => void
  readonly onChangeAntsOpacity: (opacity: number) => void
  readonly onCommitPolygon: () => void
  readonly onCancelPolygon: () => void
  readonly onEnterTransform?: () => void
  readonly onSelectAll: () => void
  readonly onInvert: () => void
  readonly onDeselect: () => void
}

const SELECTION_TYPES: readonly (readonly [SelectionShapeType, IconName, string, string])[] = [
  ['box', 'selection', 'Box', 'Box — drag to select rectangle'],
  ['ellipse', 'ellipse', 'Ellipse', 'Ellipse — drag to select ellipse'],
  ['lasso', 'lasso', 'Lasso', 'Lasso — freehand contour selection'],
  ['polygon', 'polygon', 'Polygon', 'Polygon — tap/drag corners, click 1st corner or Apply to close'],
  ['wand', 'wand', 'Wand', 'Magic Wand — tap to select matching color'],
]

const SELECTION_MODES: readonly (readonly [SelectionCombineMode, string, string])[] = [
  ['replace', 'Replace', 'Replace (Individual)'],
  ['add', 'Add', 'Add (Union)'],
  ['subtract', 'Sub', 'Subtract'],
  ['intersect', 'Int', 'Intersect'],
  ['xor', 'Xor', 'Exclusive'],
]

export function SelectionOptionsBar({
  selectionType,
  selectionMode,
  wandOptions,
  marchingAntsOpacity,
  polygonPointCount,
  hasSelection,
  transformActive = false,
  onChangeType,
  onChangeMode,
  onChangeWandOptions,
  onChangeAntsOpacity,
  onCommitPolygon,
  onCancelPolygon,
  onEnterTransform,
  onSelectAll,
  onInvert,
  onDeselect,
}: SelectionOptionsBarProps) {
  return (
    <section
      className="selection-options-bar bevel-panel"
      aria-label="Selection tool options"
      data-testid="selection-options-panel"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="sel-opt-group" role="group" aria-label="Selection type">
        {SELECTION_TYPES.map(([id, icon, label, title]) => (
          <button
            key={id}
            type="button"
            className={`sel-opt-btn ${selectionType === id ? 'active' : ''}`}
            data-testid={`sel-type-${id}`}
            aria-label={title}
            aria-pressed={selectionType === id}
            title={title}
            onClick={() => onChangeType(id)}
          >
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <span className="sel-opt-sep" aria-hidden="true" />

      <div className="sel-opt-group" role="group" aria-label="Selection mode">
        {SELECTION_MODES.map(([id, label, title]) => (
          <button
            key={id}
            type="button"
            className={`sel-opt-btn ${selectionMode === id ? 'active' : ''}`}
            data-testid={`sel-mode-${id}`}
            aria-label={title}
            aria-pressed={selectionMode === id}
            title={title}
            onClick={() => onChangeMode(id)}
          >
            <span>{label}</span>
          </button>
        ))}
      </div>

      {selectionType === 'wand' ? (
        <>
          <span className="sel-opt-sep" aria-hidden="true" />
          <div className="sel-opt-group" role="group" aria-label="Magic wand options">
            <button
              type="button"
              className={`sel-opt-btn ${wandOptions.contiguous ? 'active' : ''}`}
              data-testid="wand-contiguous"
              aria-pressed={wandOptions.contiguous}
              title="Contiguous (connected pixels) vs Global (all matching pixels)"
              onClick={() => onChangeWandOptions({ contiguous: !wandOptions.contiguous })}
            >
              <span>{wandOptions.contiguous ? 'Contiguous' : 'Global'}</span>
            </button>
            <label className="sel-opt-slider" title="Color similarity tolerance (0–64)">
              <span>Tol</span>
              <input
                type="range"
                min={0}
                max={64}
                value={wandOptions.tolerance}
                data-testid="wand-tolerance"
                aria-label="Magic wand tolerance"
                onChange={(e) => onChangeWandOptions({ tolerance: Number(e.target.value) })}
              />
              <span className="tabular sel-opt-val">{wandOptions.tolerance}</span>
            </label>
            <button
              type="button"
              className={`sel-opt-btn ${wandOptions.samplingMode === 'all-layers' ? 'active' : ''}`}
              data-testid="wand-sampling"
              aria-pressed={wandOptions.samplingMode === 'all-layers'}
              title="Sample active layer only vs composite of all visible layers"
              onClick={() =>
                onChangeWandOptions({
                  samplingMode:
                    wandOptions.samplingMode === 'current-layer' ? 'all-layers' : 'current-layer',
                })
              }
            >
              <span>{wandOptions.samplingMode === 'all-layers' ? 'All Layers' : 'Curr Layer'}</span>
            </button>
          </div>
        </>
      ) : null}

      {selectionType === 'polygon' ? (
        <>
          <span className="sel-opt-sep" aria-hidden="true" />
          <div className="sel-opt-group" role="group" aria-label="Polygon selection actions">
            <span className="sel-opt-hint tabular">
              {polygonPointCount === 0
                ? 'Tap corners'
                : `${polygonPointCount} pt${polygonPointCount === 1 ? '' : 's'}`}
            </span>
            <button
              type="button"
              className="sel-opt-btn active"
              data-testid="polygon-commit"
              disabled={polygonPointCount < 3}
              title="Close and apply polygon selection (Enter)"
              onClick={onCommitPolygon}
            >
              <span>Apply</span>
            </button>
            {polygonPointCount > 0 ? (
              <button
                type="button"
                className="sel-opt-btn"
                data-testid="polygon-cancel"
                title="Cancel polygon vertices (Esc)"
                onClick={onCancelPolygon}
              >
                <span>Cancel</span>
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      <span className="sel-opt-sep" aria-hidden="true" />

      <div className="sel-opt-group" role="group" aria-label="Selection actions">
        <button
          type="button"
          className="sel-opt-btn"
          data-testid="sel-select-all"
          title="Select all drawn content on the current layer (Ctrl+A)"
          onClick={onSelectAll}
        >
          <span>Select All</span>
        </button>
        <button
          type="button"
          className="sel-opt-btn"
          data-testid="sel-invert"
          title="Invert selection"
          onClick={onInvert}
        >
          <span>Invert</span>
        </button>
        {onEnterTransform ? (
          <button
            type="button"
            className={`sel-opt-btn ${transformActive ? 'active' : ''}`}
            data-testid="sel-transform-toggle"
            disabled={!hasSelection}
            title="Free Transform / Scale / Rotate / Perspective (Ctrl+T)"
            onClick={onEnterTransform}
          >
            <span>Transform</span>
          </button>
        ) : null}
        <button
          type="button"
          className="sel-opt-btn"
          data-testid="sel-deselect"
          disabled={!hasSelection}
          title="Deselect (tap canvas or Esc)"
          onClick={onDeselect}
        >
          <span>Deselect</span>
        </button>
      </div>

      <span className="sel-opt-sep" aria-hidden="true" />

      <label
        className="sel-opt-slider"
        title="Adjust marching ants animated border opacity"
      >
        <span>Ants</span>
        <input
          type="range"
          min={0}
          max={100}
          value={marchingAntsOpacity}
          data-testid="marching-ants-opacity"
          aria-label="Marching ants opacity"
          onChange={(e) => onChangeAntsOpacity(Number(e.target.value))}
        />
        <span className="tabular sel-opt-val" data-testid="marching-ants-opacity-value">
          {marchingAntsOpacity}%
        </span>
      </label>
    </section>
  )
}
