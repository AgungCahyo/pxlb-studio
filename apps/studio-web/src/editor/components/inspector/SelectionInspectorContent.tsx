import {
  formatShortcutForDisplay,
  resolveKeyboardShortcuts,
  type KeyboardShortcutMap,
} from '../../config/keyboardShortcuts'
import type { FloatingPasteSession, TransformSession } from '../../config/workspaceDefaults'
import { Icon, type IconName } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import type { MessageId } from '../../locale'
import { useStudioText } from '../../localeContext'
import type {
  ColorRangeSelectionOptions,
  EditorSelection,
  SelectionCombineMode,
  SelectionShapeType,
  WandOptions,
} from '../../model'
import { TOOL_PARAM_BOUNDS } from '../../tools/toolSystem'
import { InspectorSection } from './InspectorPrimitives'

const SELECTION_TYPES: readonly (readonly [SelectionShapeType, IconName, MessageId, MessageId])[] = [
  ['box', 'selection', 'selBar.extra.box', 'selBar.extra.boxTitle'],
  ['ellipse', 'ellipse', 'selectionBar.type.ellipse', 'selBar.extra.ellipseTitle'],
  ['lasso', 'lasso', 'selectionBar.type.lasso', 'selBar.extra.lassoTitle'],
  ['polygon', 'polygon', 'selectionBar.type.polygon', 'selBar.extra.polyTitle'],
  ['wand', 'wand', 'selBar.extra.wand', 'selBar.extra.wandTitle'],
  ['color-range', 'palette-load', 'selBar.type.colorRange', 'selBar.type.colorRangeTitle'],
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
  'color-range': 'selBar.type.colorRange',
}

export interface SelectionInspectorContentProps {
  readonly selection: EditorSelection | null
  readonly selectionType: SelectionShapeType
  readonly selectionMode: SelectionCombineMode
  readonly wandOptions: WandOptions
  readonly colorRangeOptions: ColorRangeSelectionOptions
  readonly marchingAntsOpacity: number
  readonly polygonPointCount: number
  readonly canPasteSelection: boolean
  readonly transformSession: TransformSession | null
  readonly floatingPasteSession: FloatingPasteSession | null
  readonly keyboardShortcuts?: Partial<Record<string, string>> | undefined
  readonly onChangeType: (type: SelectionShapeType) => void
  readonly onChangeMode: (mode: SelectionCombineMode) => void
  readonly onChangeWandOptions: (patch: Partial<WandOptions>) => void
  readonly onChangeColorRangeOptions: (patch: Partial<ColorRangeSelectionOptions>) => void
  readonly onMorphSelection: (delta: 1 | -1) => void
  readonly onChangeAntsOpacity: (opacity: number) => void
  readonly onCommitPolygon: () => void
  readonly onCancelPolygon: () => void
  readonly onEnterTransform: () => void
  readonly onUpdateTransformSession: (updater: (curr: TransformSession) => TransformSession) => void
  readonly onCommitTransformSession: () => void
  readonly onCancelTransformSession: () => void
  readonly onUpdateFloatingPasteSession: (
    updater: (curr: FloatingPasteSession) => FloatingPasteSession,
  ) => void
  readonly onCommitFloatingPasteSession: () => void
  readonly onCancelFloatingPasteSession: () => void
  readonly onCopySelection: () => void
  readonly onCutSelection: () => void
  readonly onPasteSelection: () => void
  readonly onDuplicateSelection: () => void
  readonly onClearSelection: () => void
  readonly onSelectAll: () => void
  readonly onInvert: () => void
  readonly onDeselect: () => void
  readonly onFlipH: () => void
  readonly onFlipV: () => void
  readonly onRotate90: () => void
}

export function SelectionInspectorContent({
  selection,
  selectionType,
  selectionMode,
  wandOptions,
  colorRangeOptions,
  marchingAntsOpacity,
  polygonPointCount,
  canPasteSelection,
  transformSession,
  floatingPasteSession,
  keyboardShortcuts,
  onChangeType,
  onChangeMode,
  onChangeWandOptions,
  onChangeColorRangeOptions,
  onMorphSelection,
  onChangeAntsOpacity,
  onCommitPolygon,
  onCancelPolygon,
  onEnterTransform,
  onUpdateTransformSession,
  onCommitTransformSession,
  onCancelTransformSession,
  onUpdateFloatingPasteSession,
  onCommitFloatingPasteSession,
  onCancelFloatingPasteSession,
  onCopySelection,
  onCutSelection,
  onPasteSelection,
  onDuplicateSelection,
  onClearSelection,
  onSelectAll,
  onInvert,
  onDeselect,
  onFlipH,
  onFlipV,
  onRotate90,
}: SelectionInspectorContentProps) {
  const t = useStudioText()
  const resolvedShortcuts = resolveKeyboardShortcuts(keyboardShortcuts)
  const hintKey = (id: keyof KeyboardShortcutMap): string => {
    const b = resolvedShortcuts[id]
    return b ? ` (${formatShortcutForDisplay(b)})` : ''
  }

  const hasSelection = selection !== null
  const floatingPasteActive = floatingPasteSession !== null
  const activeTransform =
    transformSession !== null
      ? transformSession
      : floatingPasteSession?.transformActive
        ? floatingPasteSession
        : null
  const transformActive = activeTransform !== null

  const contextualTipKey: MessageId =
    selectionMode !== 'replace'
      ? 'selectionPanel.tip.boolean'
      : selectionType === 'ellipse'
        ? 'selectionPanel.tip.ellipse'
        : selectionType === 'lasso'
          ? 'selectionPanel.tip.lasso'
          : 'selectionPanel.tip.box'

  return (
    <InspectorSection
      title={t('pro.props.selectionSection')}
      badge={
        selection
          ? `${selection.rect.width}×${selection.rect.height}`
          : activeTransform
            ? t('pro.props.transformBtn')
            : t(SELECTION_TYPE_NOTE_KEYS[selectionType])
      }
      testId="props-section-selection"
    >
      <div
        className="sel-panel-stack"
        data-testid="selection-options-panel"
        aria-label={t('selBar.extra.barAria')}
      >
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
                min={TOOL_PARAM_BOUNDS.tolerance.min}
                max={TOOL_PARAM_BOUNDS.tolerance.max}
                value={wandOptions.tolerance}
                data-testid="wand-tolerance"
                aria-label={t('selBar.extra.tolAria')}
                onChange={(e) => onChangeWandOptions({ tolerance: Number(e.target.value) })}
              />
              <NumericInput
                min={TOOL_PARAM_BOUNDS.tolerance.min}
                max={TOOL_PARAM_BOUNDS.tolerance.max}
                defaultValue={TOOL_PARAM_BOUNDS.tolerance.defaultValue}
                commitOnValidChange
                wheelOnHover
                className="sel-opt-num"
                data-testid="wand-tolerance-num"
                aria-label={t('selBar.extra.tolAria')}
                value={wandOptions.tolerance}
                onCommit={(tolerance) => onChangeWandOptions({ tolerance })}
              />
            </label>
            <button
              type="button"
              className={`sel-opt-btn ${wandOptions.diagonal ? 'active' : ''}`}
              data-testid="wand-diagonal"
              aria-pressed={Boolean(wandOptions.diagonal)}
              title={t('selBar.wand.diagonalTitle')}
              onClick={() => onChangeWandOptions({ diagonal: !wandOptions.diagonal })}
            >
              <span>{wandOptions.diagonal ? t('ctxRail.fill.8way') : t('ctxRail.fill.4way')}</span>
            </button>
          </section>
        ) : selectionType === 'color-range' ? (
          <section
            className="sel-panel-section sel-panel-contextual"
            role="group"
            aria-label={t('selBar.type.colorRangeTitle')}
            data-testid="sel-color-range-options"
          >
            <div className="sel-panel-section-head">{t('selBar.type.colorRangeTitle')}</div>
            {colorRangeOptions.sampledHex ? (
              <div
                className="sel-color-range-swatch"
                title={t('selBar.colorRange.sampleSwatchTitle')}
              >
                <span
                  className="sel-color-range-chip"
                  style={{ backgroundColor: colorRangeOptions.sampledHex }}
                />
                <span className="tabular">{colorRangeOptions.sampledHex.toUpperCase()}</span>
              </div>
            ) : null}
            <div className="sel-panel-row-2">
              <button
                type="button"
                className={`sel-opt-btn ${colorRangeOptions.contiguous ? 'active' : ''}`}
                data-testid="color-range-contiguous"
                aria-pressed={colorRangeOptions.contiguous}
                title={t('selBar.extra.contiguousTitle')}
                onClick={() =>
                  onChangeColorRangeOptions({ contiguous: !colorRangeOptions.contiguous })
                }
              >
                <span>
                  {colorRangeOptions.contiguous
                    ? t('selectionBar.contiguous')
                    : t('selectionBar.global')}
                </span>
              </button>
              <button
                type="button"
                className={`sel-opt-btn ${colorRangeOptions.samplingMode === 'all-layers' ? 'active' : ''}`}
                data-testid="color-range-sampling"
                aria-pressed={colorRangeOptions.samplingMode === 'all-layers'}
                title={t('selBar.extra.samplingTitle')}
                onClick={() =>
                  onChangeColorRangeOptions({
                    samplingMode:
                      colorRangeOptions.samplingMode === 'current-layer'
                        ? 'all-layers'
                        : 'current-layer',
                  })
                }
              >
                <span>
                  {colorRangeOptions.samplingMode === 'all-layers'
                    ? t('selectionBar.allLayers')
                    : t('selectionBar.currLayer')}
                </span>
              </button>
            </div>
            <label className="sel-opt-slider sel-panel-slider" title={t('selBar.extra.tolTitle')}>
              <span>{t('selectionBar.tol')}</span>
              <input
                type="range"
                min={TOOL_PARAM_BOUNDS.colorRangeTolerance.min}
                max={TOOL_PARAM_BOUNDS.colorRangeTolerance.max}
                value={colorRangeOptions.tolerance}
                data-testid="color-range-tolerance"
                aria-label={t('selBar.extra.tolAria')}
                onChange={(e) => onChangeColorRangeOptions({ tolerance: Number(e.target.value) })}
              />
              <NumericInput
                min={TOOL_PARAM_BOUNDS.colorRangeTolerance.min}
                max={TOOL_PARAM_BOUNDS.colorRangeTolerance.max}
                defaultValue={TOOL_PARAM_BOUNDS.colorRangeTolerance.defaultValue}
                commitOnValidChange
                wheelOnHover
                className="sel-opt-num"
                data-testid="color-range-tolerance-num"
                aria-label={t('selBar.extra.tolAria')}
                value={colorRangeOptions.tolerance}
                onCommit={(tolerance) => onChangeColorRangeOptions({ tolerance })}
              />
            </label>
            <label
              className="sel-opt-slider sel-panel-slider"
              title={t('selBar.colorRange.alphaSensTitle')}
            >
              <span>{t('selBar.colorRange.alphaSens')}</span>
              <input
                type="range"
                min={TOOL_PARAM_BOUNDS.colorRangeAlpha.min}
                max={TOOL_PARAM_BOUNDS.colorRangeAlpha.max}
                value={colorRangeOptions.alphaSensitivity}
                data-testid="color-range-alpha-sens"
                aria-label={t('selBar.colorRange.alphaSens')}
                onChange={(e) =>
                  onChangeColorRangeOptions({ alphaSensitivity: Number(e.target.value) })
                }
              />
              <NumericInput
                min={TOOL_PARAM_BOUNDS.colorRangeAlpha.min}
                max={TOOL_PARAM_BOUNDS.colorRangeAlpha.max}
                unit="%"
                defaultValue={TOOL_PARAM_BOUNDS.colorRangeAlpha.defaultValue}
                commitOnValidChange
                wheelOnHover
                className="sel-opt-num"
                data-testid="color-range-alpha-sens-num"
                aria-label={t('selBar.colorRange.alphaSens')}
                value={colorRangeOptions.alphaSensitivity}
                onCommit={(alphaSensitivity) => onChangeColorRangeOptions({ alphaSensitivity })}
              />
            </label>
            {colorRangeOptions.contiguous ? (
              <button
                type="button"
                className={`sel-opt-btn ${colorRangeOptions.diagonal ? 'active' : ''}`}
                data-testid="color-range-diagonal"
                aria-pressed={Boolean(colorRangeOptions.diagonal)}
                title={t('selBar.wand.diagonalTitle')}
                onClick={() =>
                  onChangeColorRangeOptions({ diagonal: !colorRangeOptions.diagonal })
                }
              >
                <span>
                  {colorRangeOptions.diagonal ? t('ctxRail.fill.8way') : t('ctxRail.fill.4way')}
                </span>
              </button>
            ) : null}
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
              title={`${t('selBar.extra.selectAllTitle')}${hintKey('edit-select-all')}`}
              onClick={onSelectAll}
            >
              <span>{t('selectionBar.selectAll')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-invert"
              title={`${t('selBar.extra.invertTitle')} (Shift + I)`}
              onClick={onInvert}
            >
              <span>{t('selectionBar.invert')}</span>
            </button>
            <button
              type="button"
              className={`sel-opt-btn ${transformActive ? 'active' : ''}`}
              data-testid="sel-transform-toggle"
              disabled={!hasSelection && !floatingPasteActive}
              title={`${t('selBar.extra.transformTitle')}${hintKey('edit-transform')}`}
              onClick={onEnterTransform}
            >
              <span>{t('selectionBar.transform')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-deselect"
              disabled={!hasSelection}
              title={`${t('selBar.extra.deselectTitle')} (Ctrl/⌘ + D)`}
              onClick={onDeselect}
            >
              <span>{t('selectionBar.deselect')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-expand"
              disabled={!hasSelection}
              title={t('selBar.morph.expandTitle')}
              onClick={() => onMorphSelection(1)}
            >
              <span>{t('selBar.morph.expand')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-contract"
              disabled={!hasSelection}
              title={t('selBar.morph.contractTitle')}
              onClick={() => onMorphSelection(-1)}
            >
              <span>{t('selBar.morph.contract')}</span>
            </button>
          </div>
          {selection !== null ? (
            <div className="sel-opt-hint tabular" data-testid="sel-bounds-readout">
              {t('selBar.boundsLabel', {
                w: selection.rect.width,
                h: selection.rect.height,
                x: selection.rect.x,
                y: selection.rect.y,
              })}
            </div>
          ) : null}
        </section>

        {activeTransform !== null || hasSelection || floatingPasteActive ? (
          <section className="sel-panel-section" aria-label={t('selectionBar.transform')}>
            {activeTransform !== null ? (
              <div className="properties-transform-grid">
                <label className="properties-num-cell">
                  <span>dX</span>
                  <NumericInput
                    min={-1024}
                    max={1024}
                    unit="px"
                    defaultValue={0}
                    commitOnValidChange
                    value={Math.round(activeTransform.dx)}
                    onCommit={(dx) => {
                      if (transformSession !== null) {
                        onUpdateTransformSession((c) => ({ ...c, dx }))
                      } else if (floatingPasteSession !== null) {
                        onUpdateFloatingPasteSession((c) => ({ ...c, dx }))
                      }
                    }}
                  />
                </label>
                <label className="properties-num-cell">
                  <span>dY</span>
                  <NumericInput
                    min={-1024}
                    max={1024}
                    unit="px"
                    defaultValue={0}
                    commitOnValidChange
                    value={Math.round(activeTransform.dy)}
                    onCommit={(dy) => {
                      if (transformSession !== null) {
                        onUpdateTransformSession((c) => ({ ...c, dy }))
                      } else if (floatingPasteSession !== null) {
                        onUpdateFloatingPasteSession((c) => ({ ...c, dy }))
                      }
                    }}
                  />
                </label>
                <label className="properties-num-cell">
                  <span>Scale X</span>
                  <NumericInput
                    min={5}
                    max={800}
                    unit="%"
                    defaultValue={100}
                    commitOnValidChange
                    value={Math.round(activeTransform.scaleX * 100)}
                    onCommit={(pct) => {
                      const scaleX = pct / 100
                      if (transformSession !== null) {
                        onUpdateTransformSession((c) => ({ ...c, scaleX }))
                      } else if (floatingPasteSession !== null) {
                        onUpdateFloatingPasteSession((c) => ({ ...c, scaleX }))
                      }
                    }}
                  />
                </label>
                <label className="properties-num-cell">
                  <span>Scale Y</span>
                  <NumericInput
                    min={5}
                    max={800}
                    unit="%"
                    defaultValue={100}
                    commitOnValidChange
                    value={Math.round(activeTransform.scaleY * 100)}
                    onCommit={(pct) => {
                      const scaleY = pct / 100
                      if (transformSession !== null) {
                        onUpdateTransformSession((c) => ({ ...c, scaleY }))
                      } else if (floatingPasteSession !== null) {
                        onUpdateFloatingPasteSession((c) => ({ ...c, scaleY }))
                      }
                    }}
                  />
                </label>
                <label className="properties-num-cell">
                  <span>Rot</span>
                  <NumericInput
                    min={-360}
                    max={360}
                    unit="°"
                    defaultValue={0}
                    commitOnValidChange
                    value={Math.round(activeTransform.rotationDeg)}
                    onCommit={(rotationDeg) => {
                      if (transformSession !== null) {
                        onUpdateTransformSession((c) => ({ ...c, rotationDeg }))
                      } else if (floatingPasteSession !== null) {
                        onUpdateFloatingPasteSession((c) => ({ ...c, rotationDeg }))
                      }
                    }}
                  />
                </label>
              </div>
            ) : null}

            <div className="properties-toggle-grid">
              <button type="button" className="mini-button" onClick={onFlipH}>
                Flip H
              </button>
              <button type="button" className="mini-button" onClick={onFlipV}>
                Flip V
              </button>
              <button type="button" className="mini-button" onClick={onRotate90}>
                90°
              </button>
              {activeTransform !== null ? (
                <>
                  <button
                    type="button"
                    className="mini-button active"
                    data-testid="props-transform-apply"
                    onClick={() =>
                      transformSession !== null
                        ? onCommitTransformSession()
                        : onCommitFloatingPasteSession()
                    }
                  >
                    {t('common.apply')}
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="props-transform-cancel"
                    onClick={() =>
                      transformSession !== null
                        ? onCancelTransformSession()
                        : onCancelFloatingPasteSession()
                    }
                  >
                    {t('common.cancel')}
                  </button>
                </>
              ) : null}
            </div>
          </section>
        ) : null}

        <section className="sel-panel-section" aria-label={t('selectionPanel.section.clipboard')}>
          <div className="sel-panel-section-head">{t('selectionPanel.section.clipboard')}</div>
          <div className="sel-panel-clipboard-grid">
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-copy"
              disabled={!hasSelection}
              title={`${t('ctxRail.extra.selCopyTitle')}${hintKey('edit-copy')}`}
              aria-label={t('ctxRail.extra.selCopyTitle')}
              onClick={onCopySelection}
            >
              <Icon name="copy" />
              <span>{t('selBar.extra.copy')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-cut"
              disabled={!hasSelection}
              title={`${t('ctxRail.extra.selCutTitle')}${hintKey('edit-cut')}`}
              aria-label={t('ctxRail.extra.selCutTitle')}
              onClick={onCutSelection}
            >
              <Icon name="cut" />
              <span>{t('selBar.extra.cut')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-paste"
              disabled={!canPasteSelection}
              title={`${t('ctxRail.extra.selPasteTitle')}${hintKey('edit-paste')}`}
              aria-label={t('ctxRail.extra.selPasteTitle')}
              onClick={onPasteSelection}
            >
              <Icon name="paste" />
              <span>{t('selBar.extra.paste')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-duplicate"
              disabled={!hasSelection}
              title={`${t('ctxRail.extra.selDuplicateTitle')}${hintKey('edit-duplicate')}`}
              aria-label={t('ctxRail.extra.selDuplicateTitle')}
              onClick={onDuplicateSelection}
            >
              <Icon name="duplicate" />
              <span>{t('selBar.extra.duplicate')}</span>
            </button>
            <button
              type="button"
              className="sel-opt-btn"
              data-testid="sel-clear"
              disabled={!hasSelection && !floatingPasteActive}
              title={`${t('ctxRail.extra.selClearTitle')} (Del)`}
              aria-label={t('ctxRail.extra.selClearTitle')}
              onClick={onClearSelection}
            >
              <Icon name="trash" />
              <span>{t('selBar.extra.clear')}</span>
            </button>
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
          <NumericInput
            min={0}
            max={100}
            unit="%"
            defaultValue={85}
            commitOnValidChange
            wheelOnHover
            className="sel-opt-num"
            data-testid="marching-ants-opacity-num"
            aria-label={t('selBar.extra.antsAria')}
            value={marchingAntsOpacity}
            onCommit={onChangeAntsOpacity}
          />
          <span className="tabular sel-opt-val sr-only" data-testid="marching-ants-opacity-value">
            {marchingAntsOpacity}%
          </span>
        </label>
      </div>
    </InspectorSection>
  )
}
