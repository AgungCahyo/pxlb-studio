import { Icon, type IconName } from '../icons'
import type { SamplingMode, SelectionCombineMode, SelectionShapeType } from '../model'
import { useStudioText } from '../localeContext'
import type { MessageId } from '../locale'
import { FloatingToolPanel } from './FloatingToolPanel'

export interface WandOptions {
  readonly contiguous: boolean
  readonly tolerance: number
  readonly samplingMode: SamplingMode
  readonly samplingLayerId?: string | null
  readonly diagonal?: boolean
}

export interface SelectionOptionsPanelProps {
  readonly open: boolean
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
  readonly onClose: () => void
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

const SELECTION_TYPE_NOTE_KEYS: Record<SelectionShapeType, MessageId> = {
  box: 'selBar.extra.box',
  ellipse: 'selectionBar.type.ellipse',
  lasso: 'selectionBar.type.lasso',
  polygon: 'selectionBar.type.polygon',
  wand: 'selectionBar.type.wand',
  'color-range': 'selectionBar.type.wand',
}

export function SelectionOptionsPanel({
  open,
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
  onClose,
}: SelectionOptionsPanelProps) {
  const t = useStudioText()

  const contextualTipKey: MessageId =
    selectionMode !== 'replace'
      ? 'selectionPanel.tip.boolean'
      : selectionType === 'ellipse'
        ? 'selectionPanel.tip.ellipse'
        : selectionType === 'lasso'
          ? 'selectionPanel.tip.lasso'
          : 'selectionPanel.tip.box'

  return (
    <FloatingToolPanel
      open={open}
      title={t('selectionPanel.title')}
      note={t(SELECTION_TYPE_NOTE_KEYS[selectionType])}
      anchorSelector="[data-testid='tool-selection']"
      positionKey="selection-options"
      testId="selection-options-panel"
      closeOnEscape={false}
      autoFocus={false}
      nonModalToolInspector
      preferLeftLane
      onClose={onClose}
    >
      <div className="sel-panel-stack" aria-label={t('selBar.extra.barAria')}>
        <section className="sel-panel-section" aria-label={t('selBar.extra.typeGroupAria')}>
          <div className="sel-panel-section-head">{t('selectionPanel.section.shape')}</div>
          <div className="sel-panel-grid-5" role="group" aria-label={t('selBar.extra.typeGroupAria')}>
            {SELECTION_TYPES.map(([id, icon, labelKey, titleKey]) => {
              const title = t(titleKey)
              return (
                <button
                  key={id}
                  type="button"
                  className={`sel-opt-btn sel-opt-type-btn ${selectionType === id ? 'active' : ''}`}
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
        </section>

        <section className="sel-panel-section" aria-label={t('selBar.extra.modeGroupAria')}>
          <div className="sel-panel-section-head">{t('selectionPanel.section.mode')}</div>
          <div className="sel-panel-grid-5" role="group" aria-label={t('selBar.extra.modeGroupAria')}>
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
        </section>

        {selectionType === 'wand' ? (
          <section
            className="sel-panel-section sel-panel-contextual"
            role="group"
            aria-label={t('selBar.extra.wandGroupAria')}
            data-testid="sel-wand-options"
          >
            <div className="sel-panel-section-head">{t('selectionBar.type.wand')}</div>
            <div className="sel-panel-row-2">
              <button
                type="button"
                className={`sel-opt-btn ${wandOptions.contiguous ? 'active' : ''}`}
                data-testid="wand-contiguous"
                aria-pressed={wandOptions.contiguous}
                title={t('selBar.extra.contiguousTitle')}
                onClick={() => onChangeWandOptions({ contiguous: !wandOptions.contiguous })}
              >
                <span>
                  {wandOptions.contiguous ? t('selectionBar.contiguous') : t('selectionBar.global')}
                </span>
              </button>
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
                <span>
                  {wandOptions.samplingMode === 'all-layers'
                    ? t('selectionBar.allLayers')
                    : t('selectionBar.currLayer')}
                </span>
              </button>
            </div>
            <label className="sel-opt-slider sel-panel-slider" title={t('selBar.extra.tolTitle')}>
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
          </section>
        ) : selectionType === 'polygon' ? (
          <section
            className="sel-panel-section sel-panel-contextual"
            role="group"
            aria-label={t('selBar.extra.polyGroupAria')}
            data-testid="sel-polygon-options"
          >
            <div className="sel-panel-section-head">{t('selectionBar.type.polygon')}</div>
            <div className="sel-panel-poly-row">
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
          </section>
        ) : (
          <p className="panel-note sel-panel-tip" data-testid="sel-contextual-tip">
            {t(contextualTipKey)}
          </p>
        )}

        <section className="sel-panel-section" aria-label={t('selBar.extra.actionsGroupAria')}>
          <div className="sel-panel-section-head">{t('selectionPanel.section.actions')}</div>
          <div className="sel-panel-actions-grid" role="group" aria-label={t('selBar.extra.actionsGroupAria')}>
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
        </section>

        <section className="sel-panel-section" aria-label={t('selectionPanel.section.clipboard')}>
          <div className="sel-panel-section-head">{t('selectionPanel.section.clipboard')}</div>
          <div className="sel-panel-clipboard-grid">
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
          </div>
        </section>

        <label className="sel-opt-slider sel-panel-slider" title={t('selBar.extra.antsTitle')}>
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
      </div>
    </FloatingToolPanel>
  )
}

export { SelectionOptionsPanel as SelectionOptionsBar }
