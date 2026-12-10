import { Icon, type IconName } from '../icons'
import type { SamplingMode, SelectionCombineMode, SelectionShapeType } from '../model'
import { useStudioText } from '../localeContext'
import type { MessageId } from '../locale'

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
  readonly canPasteSelection?: boolean
  readonly floatingPasteActive?: boolean
  readonly transformActive?: boolean
  readonly onChangeType: (type: SelectionShapeType) => void
  readonly onChangeMode: (mode: SelectionCombineMode) => void
  readonly onChangeWandOptions: (patch: Partial<WandOptions>) => void
  readonly onChangeAntsOpacity: (opacity: number) => void
  readonly onCommitPolygon: () => void
  readonly onCancelPolygon: () => void
  readonly onEnterTransform?: () => void
  readonly onCopySelection?: () => void
  readonly onCutSelection?: () => void
  readonly onPasteSelection?: () => void
  readonly onDuplicateSelection?: () => void
  readonly onClearSelection?: () => void
  readonly onSelectAll: () => void
  readonly onInvert: () => void
  readonly onDeselect: () => void
}

const SELECTION_TYPES: readonly (readonly [SelectionShapeType, IconName, MessageId, MessageId])[] = [
  ['box', 'selection', 'selBar.extra.box', 'selBar.extra.boxTitle'],
  ['ellipse', 'ellipse', 'selectionBar.type.ellipse', 'selBar.extra.ellipseTitle'],
  ['lasso', 'lasso', 'selectionBar.type.lasso', 'selBar.extra.lassoTitle'],
  ['polygon', 'polygon', 'selectionBar.type.polygon', 'selBar.extra.polyTitle'],
  ['wand', 'wand', 'selBar.extra.wand', 'selBar.extra.wandTitle'],
]

const SELECTION_MODES: readonly (readonly [SelectionCombineMode, MessageId, MessageId])[] = [
  ['replace', 'selBar.extra.modeReplace', 'selBar.extra.modeReplaceTitle'],
  ['add', 'selectionBar.mode.add', 'selBar.extra.modeAddTitle'],
  ['subtract', 'selBar.extra.modeSub', 'selectionBar.mode.subtract'],
  ['intersect', 'selBar.extra.modeInt', 'selectionBar.mode.intersect'],
  ['xor', 'selBar.extra.modeXor', 'selBar.extra.modeXorTitle'],
]

export function SelectionOptionsBar({
  selectionType,
  selectionMode,
  wandOptions,
  marchingAntsOpacity,
  polygonPointCount,
  hasSelection,
  canPasteSelection = false,
  floatingPasteActive = false,
  transformActive = false,
  onChangeType,
  onChangeMode,
  onChangeWandOptions,
  onChangeAntsOpacity,
  onCommitPolygon,
  onCancelPolygon,
  onEnterTransform,
  onCopySelection,
  onCutSelection,
  onPasteSelection,
  onDuplicateSelection,
  onClearSelection,
  onSelectAll,
  onInvert,
  onDeselect,
}: SelectionOptionsBarProps) {
  const t = useStudioText()

  return (
    <section
      className="selection-options-bar"
      aria-label={t('selBar.extra.barAria')}
      data-testid="selection-options-panel"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="sel-opt-group" role="group" aria-label={t('selBar.extra.typeGroupAria')}>
        {SELECTION_TYPES.map(([id, icon, labelKey, titleKey]) => {
          const title = t(titleKey)
          return (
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
              <span>{t(labelKey)}</span>
            </button>
          )
        })}
      </div>

      <span className="sel-opt-sep" aria-hidden="true" />

      <div className="sel-opt-group" role="group" aria-label={t('selBar.extra.modeGroupAria')}>
        {SELECTION_MODES.map(([id, labelKey, titleKey]) => {
          const title = t(titleKey)
          return (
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
              <span>{t(labelKey)}</span>
            </button>
          )
        })}
      </div>

      {selectionType === 'wand' ? (
        <>
          <span className="sel-opt-sep" aria-hidden="true" />
          <div className="sel-opt-group" role="group" aria-label={t('selBar.extra.wandGroupAria')}>
            <button
              type="button"
              className={`sel-opt-btn ${wandOptions.contiguous ? 'active' : ''}`}
              data-testid="wand-contiguous"
              aria-pressed={wandOptions.contiguous}
              title={t('selBar.extra.contiguousTitle')}
              onClick={() => onChangeWandOptions({ contiguous: !wandOptions.contiguous })}
            >
              <span>{wandOptions.contiguous ? t('selectionBar.contiguous') : t('selectionBar.global')}</span>
            </button>
            <label className="sel-opt-slider" title={t('selBar.extra.tolTitle')}>
              <span>{t('selectionBar.tol')}</span>
              <input
                type="range"
                min={0}
                max={64}
                value={wandOptions.tolerance}
                data-testid="wand-tolerance"
                aria-label={t('selBar.extra.tolAria')}
                onChange={(e) => onChangeWandOptions({ tolerance: Number(e.target.value) })}
              />
              <span className="tabular sel-opt-val">{wandOptions.tolerance}</span>
            </label>
            <button
              type="button"
              className={`sel-opt-btn ${wandOptions.samplingMode === 'all-layers' ? 'active' : ''}`}
              data-testid="wand-sampling"
              aria-pressed={wandOptions.samplingMode === 'all-layers'}
              title={t('selBar.extra.samplingTitle')}
              onClick={() =>
                onChangeWandOptions({
                  samplingMode:
                    wandOptions.samplingMode === 'current-layer' ? 'all-layers' : 'current-layer',
                })
              }
            >
              <span>{wandOptions.samplingMode === 'all-layers' ? t('selectionBar.allLayers') : t('selectionBar.currLayer')}</span>
            </button>
          </div>
        </>
      ) : null}

      {selectionType === 'polygon' ? (
        <>
          <span className="sel-opt-sep" aria-hidden="true" />
          <div className="sel-opt-group" role="group" aria-label={t('selBar.extra.polyGroupAria')}>
            <span className="sel-opt-hint tabular">
              {polygonPointCount === 0
                ? t('selectionBar.polyHint')
                : polygonPointCount === 1
                  ? t('selBar.extra.polyPtsSingle', { count: polygonPointCount })
                  : t('selBar.extra.polyPtsPlural', { count: polygonPointCount })}
            </span>
            <button
              type="button"
              className="sel-opt-btn active"
              data-testid="polygon-commit"
              disabled={polygonPointCount < 3}
              title={t('selBar.extra.applyPolyTitle')}
              onClick={onCommitPolygon}
            >
              <span>{t('common.apply')}</span>
            </button>
            {polygonPointCount > 0 ? (
              <button
                type="button"
                className="sel-opt-btn"
                data-testid="polygon-cancel"
                title={t('selBar.extra.cancelPolyTitle')}
                onClick={onCancelPolygon}
              >
                <span>{t('common.cancel')}</span>
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      <span className="sel-opt-sep" aria-hidden="true" />

      <div className="sel-opt-group" role="group" aria-label={t('selBar.extra.actionsGroupAria')}>
        <button
          type="button"
          className="sel-opt-btn"
          data-testid="sel-select-all"
          title={t('selBar.extra.selectAllTitle')}
          onClick={onSelectAll}
        >
          <span>{t('selectionBar.selectAll')}</span>
        </button>
        <button
          type="button"
          className="sel-opt-btn"
          data-testid="sel-invert"
          title={t('selBar.extra.invertTitle')}
          onClick={onInvert}
        >
          <span>{t('selectionBar.invert')}</span>
        </button>
        {onEnterTransform ? (
          <button
            type="button"
            className={`sel-opt-btn ${transformActive ? 'active' : ''}`}
            data-testid="sel-transform-toggle"
            disabled={!hasSelection}
            title={t('selBar.extra.transformTitle')}
            onClick={onEnterTransform}
          >
            <span>{t('selectionBar.transform')}</span>
          </button>
        ) : null}
        {onCopySelection ? (
          <button
            type="button"
            className="sel-opt-btn"
            data-testid="sel-copy"
            disabled={!hasSelection}
            title={t('ctxRail.extra.selCopyTitle')}
            aria-label={t('ctxRail.extra.selCopyTitle')}
            onClick={onCopySelection}
          >
            <Icon name="copy" />
            <span>{t('selBar.extra.copy')}</span>
          </button>
        ) : null}
        {onCutSelection ? (
          <button
            type="button"
            className="sel-opt-btn"
            data-testid="sel-cut"
            disabled={!hasSelection}
            title={t('ctxRail.extra.selCutTitle')}
            aria-label={t('ctxRail.extra.selCutTitle')}
            onClick={onCutSelection}
          >
            <Icon name="cut" />
            <span>{t('selBar.extra.cut')}</span>
          </button>
        ) : null}
        {onPasteSelection ? (
          <button
            type="button"
            className="sel-opt-btn"
            data-testid="sel-paste"
            disabled={!canPasteSelection}
            title={t('ctxRail.extra.selPasteTitle')}
            aria-label={t('ctxRail.extra.selPasteTitle')}
            onClick={onPasteSelection}
          >
            <Icon name="paste" />
            <span>{t('selBar.extra.paste')}</span>
          </button>
        ) : null}
        {onDuplicateSelection ? (
          <button
            type="button"
            className="sel-opt-btn"
            data-testid="sel-duplicate"
            disabled={!hasSelection}
            title={t('ctxRail.extra.selDuplicateTitle')}
            aria-label={t('ctxRail.extra.selDuplicateTitle')}
            onClick={onDuplicateSelection}
          >
            <Icon name="duplicate" />
            <span>{t('selBar.extra.duplicate')}</span>
          </button>
        ) : null}
        {onClearSelection ? (
          <button
            type="button"
            className="sel-opt-btn"
            data-testid="sel-clear"
            disabled={!hasSelection && !floatingPasteActive}
            title={t('ctxRail.extra.selClearTitle')}
            aria-label={t('ctxRail.extra.selClearTitle')}
            onClick={onClearSelection}
          >
            <Icon name="trash" />
            <span>{t('selBar.extra.clear')}</span>
          </button>
        ) : null}
        <button
          type="button"
          className="sel-opt-btn"
          data-testid="sel-deselect"
          disabled={!hasSelection}
          title={t('selBar.extra.deselectTitle')}
          onClick={onDeselect}
        >
          <span>{t('selectionBar.deselect')}</span>
        </button>
      </div>

      <span className="sel-opt-sep" aria-hidden="true" />

      <label
        className="sel-opt-slider"
        title={t('selBar.extra.antsTitle')}
      >
        <span>{t('selectionBar.ants')}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={marchingAntsOpacity}
          data-testid="marching-ants-opacity"
          aria-label={t('selBar.extra.antsAria')}
          onChange={(e) => onChangeAntsOpacity(Number(e.target.value))}
        />
        <span className="tabular sel-opt-val" data-testid="marching-ants-opacity-value">
          {marchingAntsOpacity}%
        </span>
      </label>
    </section>
  )
}
