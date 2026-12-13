import { useEffect, useMemo, useRef, useState } from 'react'
import {
  cloneDocumentEffect,
  createDocumentEffect,
  createIdFactory,
  defaultBlendModeForEffect,
  type DocumentEffect,
  type DocumentEffectParams,
  type DocumentEffectType,
  type EffectBlendMode,
  type EffectCategory,
  type EffectFalloff,
  type EffectGradientType,
  type EffectPreset,
  type Id,
  type LayerNode,
} from '@pxlb/document'
import { Icon } from '../icons'
import type { MessageId } from '../locale'
import { useStudioText } from '../localeContext'
import { NumericInput } from '../input/NumericInput'
import { StudioColorField } from './StudioColorField'
import type { PostProcessEffect } from '../pixquareTools'
import { evaluateEffectResourceBudget } from '../effects/effectCache'
import { legacyPostProcessToDocumentEffect } from '../effects/applyEffectStack'
import {
  BUILTIN_EFFECT_PRESETS,
  EFFECT_DESCRIPTORS,
  deleteCustomEffectPreset,
  getEffectsByCategory,
  loadCustomEffectPresets,
  patchEffectParams,
  saveCustomEffectPreset,
} from '../effects/effectRegistry'

export interface EffectsPanelProps {
  readonly effects: readonly DocumentEffect[]
  readonly layers: readonly LayerNode[]
  readonly activeLayerId: Id
  readonly activeColor: string
  readonly paletteColors: readonly string[]
  readonly recentColors?: readonly string[]
  readonly docWidth: number
  readonly docHeight: number
  readonly hasSelection: boolean
  readonly legacyPostProcessing: readonly PostProcessEffect[]
  readonly onCommitEffects: (next: readonly DocumentEffect[], label: string) => void
  readonly onBakeEffect?: (effectId: Id) => void
  readonly onPreviewEffects?: (next: readonly DocumentEffect[] | null) => void
  readonly onClearLegacyPostProcessing?: () => void
  readonly defaultCategory?: EffectCategory | undefined
}

const fxIdGen = createIdFactory('fx')

const SILHOUETTE_EFFECT_TYPES = new Set<DocumentEffectType>([
  'inner-glow',
  'outer-glow',
  'drop-shadow',
  'inner-shadow',
  'soft-shadow',
  'hard-shadow',
  'pixelated-glow',
  'color-glow',
  'gradient-glow',
  'chromatic-glow',
  'neon-line',
])

function hexPerceivedLuminance(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const num = Number.parseInt(clean, 16)
  if (Number.isNaN(num)) return 128
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function reorderEffectInList(
  list: readonly DocumentEffect[],
  id: Id,
  targetIdx: number,
): DocumentEffect[] {
  const fromIdx = list.findIndex((fx) => fx.id === id)
  if (fromIdx < 0 || targetIdx < 0 || targetIdx >= list.length || fromIdx === targetIdx) {
    return [...list]
  }
  const next = [...list]
  const [moved] = next.splice(fromIdx, 1)
  if (!moved) return [...list]
  next.splice(targetIdx, 0, moved)
  return next
}

function duplicateEffectInList(
  list: readonly DocumentEffect[],
  id: Id,
): { readonly next: DocumentEffect[]; readonly copyId: Id | null } {
  const idx = list.findIndex((fx) => fx.id === id)
  if (idx < 0) return { next: [...list], copyId: null }
  const copy = cloneDocumentEffect(list[idx]!, fxIdGen())
  const next = [...list]
  next.splice(idx + 1, 0, copy)
  return { next, copyId: copy.id }
}

const CATEGORY_TABS: readonly {
  readonly id: EffectCategory
  readonly labelKey: MessageId
}[] = [
  { id: 'lighting', labelKey: 'fx.tab.lighting' },
  { id: 'shadow', labelKey: 'fx.tab.shadows' },
  { id: 'stylization', labelKey: 'fx.tab.stylization' },
  { id: 'post', labelKey: 'fx.tab.post' },
]

const BLEND_MODES: readonly { readonly id: EffectBlendMode; readonly labelKey: MessageId }[] = [
  { id: 'add', labelKey: 'fx.blend.add' },
  { id: 'screen', labelKey: 'fx.blend.screen' },
  { id: 'normal', labelKey: 'fx.blend.normal' },
  { id: 'multiply', labelKey: 'fx.blend.multiply' },
  { id: 'overlay', labelKey: 'fx.blend.overlay' },
]

const FALLOFF_OPTIONS: readonly { readonly id: EffectFalloff; readonly labelKey: MessageId }[] = [
  { id: 'exponential', labelKey: 'fx.falloff.exponential' },
  { id: 'linear', labelKey: 'fx.falloff.linear' },
  { id: 'inverse-square', labelKey: 'fx.falloff.inverseSquare' },
  { id: 'stepped', labelKey: 'fx.falloff.stepped' },
]

const GRADIENT_TYPE_OPTIONS: readonly {
  readonly id: EffectGradientType
  readonly labelKey: MessageId
}[] = [
  { id: 'linear', labelKey: 'fx.gradientType.linear' },
  { id: 'radial', labelKey: 'fx.gradientType.radial' },
  { id: 'reflected', labelKey: 'fx.gradientType.reflected' },
]

function AngleKnobPreview({
  angle,
  onChange,
  onCommit,
}: {
  readonly angle: number
  readonly onChange: (deg: number) => void
  readonly onCommit: () => void
}) {
  const rad = (angle * Math.PI) / 180
  const x2 = 16 + Math.cos(rad) * 11
  const y2 = 16 + Math.sin(rad) * 11
  const svgRef = useRef<SVGSVGElement | null>(null)
  const draggingRef = useRef(false)

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const dx = clientX - (rect.left + rect.width / 2)
    const dy = clientY - (rect.top + rect.height / 2)
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
    onChange(deg < 0 ? deg + 360 : deg)
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 32 32"
      className="fx-angle-dial"
      aria-hidden="true"
      onPointerDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
        draggingRef.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        updateFromPointer(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return
        updateFromPointer(e.clientX, e.clientY)
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return
        draggingRef.current = false
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
        onCommit()
      }}
    >
      <circle cx="16" cy="16" r="13" className="fx-angle-dial-ring" />
      <line x1="16" y1="16" x2={x2} y2={y2} className="fx-angle-dial-needle" />
      <circle cx="16" cy="16" r="2.2" className="fx-angle-dial-center" />
    </svg>
  )
}

export function EffectsPanel({
  effects,
  layers,
  activeLayerId,
  activeColor,
  paletteColors,
  recentColors = [],
  docWidth,
  docHeight,
  hasSelection,
  legacyPostProcessing,
  onCommitEffects,
  onBakeEffect,
  onPreviewEffects,
  onClearLegacyPostProcessing,
  defaultCategory = 'lighting',
}: EffectsPanelProps) {
  const t = useStudioText()
  const [category, setCategory] = useState<EffectCategory>(defaultCategory)
  const [expandedId, setExpandedId] = useState<string | null>(effects[0]?.id ?? null)
  const [draftEffects, setDraftEffects] = useState<readonly DocumentEffect[] | null>(null)
  const draftEffectsRef = useRef<readonly DocumentEffect[] | null>(null)
  const [presetName, setPresetName] = useState('')
  const [customPresets, setCustomPresets] = useState<readonly EffectPreset[]>(() =>
    loadCustomEffectPresets(),
  )
  const pendingCommitLabelRef = useRef<string | null>(null)

  const displayedEffects = draftEffects ?? effects

  useEffect(() => {
    draftEffectsRef.current = null
    setDraftEffects(null)
    onPreviewEffects?.(null)
  }, [effects, onPreviewEffects])

  useEffect(() => {
    return () => {
      onPreviewEffects?.(null)
    }
  }, [onPreviewEffects])

  const categoryDescriptors = useMemo(() => getEffectsByCategory(category), [category])
  const allPresets = useMemo(
    () => [...BUILTIN_EFFECT_PRESETS, ...customPresets],
    [customPresets],
  )
  const budget = useMemo(
    () => evaluateEffectResourceBudget(docWidth, docHeight, displayedEffects),
    [docWidth, docHeight, displayedEffects],
  )

  const layerNameMap = useMemo(() => {
    const map = new Map<Id, string>()
    for (const layer of layers) {
      map.set(layer.id, layer.name)
    }
    return map
  }, [layers])

  const effectDisplayName = (type: DocumentEffectType): string =>
    t(EFFECT_DESCRIPTORS[type].labelKey as MessageId)

  const previewEffectUpdate = (next: readonly DocumentEffect[], label: string): void => {
    pendingCommitLabelRef.current = label
    draftEffectsRef.current = next
    setDraftEffects(next)
    onPreviewEffects?.(next)
  }

  const flushDraftCommit = (): void => {
    const next = draftEffectsRef.current
    if (next === null) return
    const label = pendingCommitLabelRef.current ?? t('fx.panelTitle')
    pendingCommitLabelRef.current = null
    draftEffectsRef.current = null
    setDraftEffects(null)
    onPreviewEffects?.(null)
    onCommitEffects(next, label)
  }

  const commitImmediate = (next: readonly DocumentEffect[], label: string): void => {
    pendingCommitLabelRef.current = null
    draftEffectsRef.current = null
    setDraftEffects(null)
    onPreviewEffects?.(null)
    onCommitEffects(next, label)
  }

  const handleAddEffect = (type: DocumentEffectType): void => {
    const desc = EFFECT_DESCRIPTORS[type]
    const defaultScope =
      layers.length > 1 && (SILHOUETTE_EFFECT_TYPES.has(type) || type === 'gradient')
        ? 'layer'
        : 'composite'
    const defaultBlend = defaultBlendModeForEffect(type)
    const activeLum = hexPerceivedLuminance(activeColor)
    const shouldInheritColor =
      desc.category !== 'shadow' &&
      type !== 'vignette' &&
      (defaultBlend === 'normal'
        ? activeLum >= 24 && activeColor.toLowerCase() !== '#5ce1ff'
        : activeLum >= 24)

    const created = createDocumentEffect(type, {
      scope: defaultScope,
      targetLayerId: defaultScope === 'layer' ? activeLayerId : null,
      params: shouldInheritColor ? { color: activeColor } : undefined,
    })
    const next = [...effects, cloneDocumentEffect(created)]
    setExpandedId(created.id)
    commitImmediate(next, t('fx.commit.added', { name: effectDisplayName(type) }))
  }

  const updateSingleEffect = (
    id: string,
    updater: (fx: DocumentEffect) => DocumentEffect,
    label: string,
    liveOnly: boolean,
  ): void => {
    const source = draftEffectsRef.current ?? effects
    const next = source.map((item) => (item.id === id ? updater(item) : item))
    if (liveOnly) {
      previewEffectUpdate(next, label)
    } else {
      commitImmediate(next, label)
    }
  }

  const updateParam = (
    fx: DocumentEffect,
    patch: Partial<DocumentEffectParams>,
    liveOnly: boolean,
  ): void => {
    const label = t('fx.commit.updated', { name: effectDisplayName(fx.type) })
    updateSingleEffect(fx.id, (item) => patchEffectParams(item, patch), label, liveOnly)
  }

  const renderRangeSlider = (
    fx: DocumentEffect,
    paramKey: keyof DocumentEffectParams,
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    unit: string,
  ) => {
    const clampedVal = Math.max(min, Math.min(max, value))
    return (
      <div className="fx-param-row" key={String(paramKey)}>
        <span className="fx-param-label">{label}</span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clampedVal}
          data-testid={`fx-${fx.id}-${String(paramKey)}`}
          aria-label={label}
          onChange={(e) =>
            updateParam(fx, { [paramKey]: Number(e.target.value) } as Partial<DocumentEffectParams>, true)
          }
          onPointerUp={flushDraftCommit}
          onTouchEnd={flushDraftCommit}
          onKeyUp={flushDraftCommit}
          onBlur={flushDraftCommit}
        />
        <div className="fx-param-num">
          <NumericInput
            min={min}
            max={max}
            value={Math.round(clampedVal)}
            aria-label={`${label} ${unit}`}
            onCommit={(num: number) =>
              updateParam(fx, { [paramKey]: num } as Partial<DocumentEffectParams>, false)
            }
          />
          {unit ? <span className="fx-param-unit">{unit}</span> : null}
        </div>
      </div>
    )
  }

  return (
    <div className="fx-panel" data-testid="effects-panel">
      <div className="fx-presets-section">
        <div className="fx-section-head">
          <span className="fx-section-title">{t('fx.presets.label')}</span>
          <div className="fx-preset-save-row">
            <input
              type="text"
              className="fx-preset-input"
              value={presetName}
              placeholder={t('fx.presets.savePlaceholder')}
              aria-label={t('fx.presets.savePlaceholder')}
              data-testid="fx-preset-name-input"
              onChange={(e) => setPresetName(e.target.value)}
            />
            <button
              type="button"
              className="mini-button"
              disabled={displayedEffects.length === 0}
              data-testid="fx-save-preset-btn"
              onClick={() => {
                if (displayedEffects.length === 0) return
                const name = presetName.trim() || `Preset ${customPresets.length + 1}`
                const next = saveCustomEffectPreset(name, displayedEffects)
                setCustomPresets(next)
                setPresetName('')
              }}
            >
              {t('fx.presets.save')}
            </button>
          </div>
        </div>
        <div className="fx-preset-chips">
          {allPresets.map((preset) => (
            <div key={preset.id} className="fx-preset-item">
              <button
                type="button"
                className="fx-preset-btn"
                data-testid={`fx-preset-${preset.id}`}
                title={t('fx.presets.apply')}
                onClick={() => {
                  const validLayerIds = new Set(layers.map((l) => l.id))
                  const fallbackLayerId = validLayerIds.has(activeLayerId)
                    ? activeLayerId
                    : (layers[0]?.id ?? null)
                  const cloned = preset.effects.map((fx) => {
                    const shouldTargetLayer =
                      layers.length > 1 &&
                      (fx.scope === 'layer' || SILHOUETTE_EFFECT_TYPES.has(fx.type))
                    const resolvedLayerId =
                      fx.targetLayerId && validLayerIds.has(fx.targetLayerId)
                        ? fx.targetLayerId
                        : fallbackLayerId
                    const resolvedScope =
                      shouldTargetLayer && resolvedLayerId !== null ? 'layer' : fx.scope
                    return {
                      ...fx,
                      id: fxIdGen(),
                      scope: resolvedScope,
                      targetLayerId: resolvedScope === 'layer' ? resolvedLayerId : null,
                      params: { ...fx.params },
                    }
                  })
                  setExpandedId(cloned[0]?.id ?? null)
                  commitImmediate(cloned, t('fx.commit.preset', { name: preset.name }))
                }}
              >
                {preset.name}
              </button>
              {!preset.builtIn ? (
                <button
                  type="button"
                  className="mini-button fx-preset-del"
                  aria-label={t('fx.presets.delete')}
                  title={t('fx.presets.delete')}
                  onClick={() => setCustomPresets(deleteCustomEffectPreset(preset.id))}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="fx-catalog-section">
        <div className="fx-category-tabs" role="tablist" aria-label={t('fx.panelTitle')}>
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              className={`fx-cat-tab ${category === cat.id ? 'active' : ''}`}
              data-testid={`fx-cat-${cat.id}`}
              onClick={() => setCategory(cat.id)}
            >
              {t(cat.labelKey)}
            </button>
          ))}
        </div>
        <div className="fx-add-bar" data-testid={`fx-catalog-${category}`}>
          {categoryDescriptors.map((desc) => (
            <button
              key={desc.type}
              type="button"
              data-testid={`fx-add-${desc.type}`}
              title={t(desc.descKey as MessageId)}
              onClick={() => handleAddEffect(desc.type)}
            >
              + {t(desc.labelKey as MessageId)}
            </button>
          ))}
        </div>
      </div>

      {legacyPostProcessing.some((e) => e.enabled) ? (
        <button
          type="button"
          className="mini-button fx-migrate-btn"
          data-testid="fx-migrate-legacy"
          onClick={() => {
            const migrated = legacyPostProcessing
              .filter((e) => e.enabled)
              .map((e) => legacyPostProcessToDocumentEffect(e))
            if (migrated.length === 0) return
            commitImmediate([...effects, ...migrated], t('fx.stack.migrateLegacy'))
            onClearLegacyPostProcessing?.()
          }}
        >
          {t('fx.stack.migrateLegacy')}
        </button>
      ) : null}

      {budget.exceedsRecommended ? (
        <p className="fx-budget-note fx-budget-warn" data-testid="fx-budget-warning">
          {t('fx.budget.exceeds', {
            w: docWidth,
            h: docHeight,
            mb: budget.estimatedBufferMb,
          })}
        </p>
      ) : budget.heavy ? (
        <p className="fx-budget-note" data-testid="fx-budget-heavy">
          {t('fx.budget.heavy', { mb: budget.estimatedBufferMb })}
        </p>
      ) : null}

      <div className="fx-stack-header">
        <span className="fx-section-title">{t('fx.stack.title')}</span>
        <span className="fx-stack-meta tabular">
          {t('fx.stack.count', { count: budget.enabledCount })}
        </span>
        {displayedEffects.length > 0 ? (
          <button
            type="button"
            className="mini-button"
            data-testid="fx-clear-stack"
            onClick={() => commitImmediate([], t('fx.commit.cleared'))}
          >
            {t('fx.stack.clearAll')}
          </button>
        ) : null}
      </div>

      {displayedEffects.length === 0 ? (
        <p className="panel-note" data-testid="fx-stack-empty">
          {t('fx.stack.empty')}
        </p>
      ) : (
        <div className="fx-stack-list" data-testid="fx-stack-list">
          {displayedEffects.map((fx, idx) => {
            const desc = EFFECT_DESCRIPTORS[fx.type]
            const name = t(desc.labelKey as MessageId)
            const isExpanded = expandedId === fx.id
            const controls = desc.controls
            const resolvedLayerId =
              fx.targetLayerId && layerNameMap.has(fx.targetLayerId)
                ? fx.targetLayerId
                : activeLayerId
            const targetLayerName = layerNameMap.get(resolvedLayerId) ?? null
            const showCompositeSilhouetteHint =
              fx.scope === 'composite' && layers.length > 1 && SILHOUETTE_EFFECT_TYPES.has(fx.type)
            const showDarkAdditiveHint =
              desc.supportsBlendMode &&
              (fx.blendMode === 'add' || fx.blendMode === 'screen') &&
              hexPerceivedLuminance(fx.params.color) < 20 &&
              (!controls.includes('secondColor') ||
                hexPerceivedLuminance(fx.params.secondColor ?? fx.params.color) < 20)

            const lengthUnit =
              fx.type === 'light-beam' || fx.type === 'light-rays' ? '%' : 'px'
            const lengthMin = fx.type === 'light-beam' || fx.type === 'light-rays' ? 5 : 1
            const lengthMax = fx.type === 'light-beam' || fx.type === 'light-rays' ? 150 : 128

            const frequencyLabel =
              fx.type === 'gradient' || fx.type === 'pixelated-glow'
                ? t('fx.param.bands')
                : fx.type === 'hard-shadow'
                  ? t('fx.param.steps')
                  : fx.type === 'light-rays' || fx.type === 'lens-flare'
                    ? t('fx.param.rays')
                    : t('fx.param.frequency')

            const showFrequencyControl =
              controls.includes('frequency') &&
              (fx.type !== 'gradient' || fx.lightingMode === 'pixelated')

            const showAngleControl =
              controls.includes('angle') &&
              (fx.type !== 'gradient' || (fx.params.gradientType ?? 'linear') !== 'radial')

            return (
              <div
                key={fx.id}
                className={`fx-card ${fx.enabled ? '' : 'is-disabled'}`}
                data-testid={`fx-card-${fx.type}`}
              >
                <div className="fx-card-head">
                  <div className="fx-card-toggle">
                    <input
                      type="checkbox"
                      checked={fx.enabled}
                      data-testid={`fx-toggle-${idx}`}
                      aria-label={fx.enabled ? t('fx.stack.disable') : t('fx.stack.enable')}
                      onChange={(e) =>
                        updateSingleEffect(
                          fx.id,
                          (item) => ({ ...item, enabled: e.target.checked }),
                          t('fx.commit.updated', { name }),
                          false,
                        )
                      }
                    />
                    <button
                      type="button"
                      className="fx-card-title-btn"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedId(isExpanded ? null : fx.id)}
                    >
                      <strong>{name}</strong>
                      <span className="fx-card-meta">
                        {fx.scope === 'layer'
                          ? targetLayerName
                            ? `${t('fx.scope.layer')} (${targetLayerName})`
                            : t('fx.scope.layer')
                          : t('fx.scope.composite')}
                        {desc.supportsLightingMode
                          ? ` · ${
                              fx.lightingMode === 'pixelated'
                                ? t('lightingTool.modePixelated')
                                : t('lightingTool.modeSmooth')
                            }`
                          : ''}
                        {fx.includeInExport === false ? ` · ${t('fx.previewOnly')}` : ''}
                      </span>
                    </button>
                  </div>
                  <div className="head-actions">
                    <button
                      type="button"
                      className="mini-button"
                      disabled={idx === 0}
                      aria-label={t('fx.stack.moveUp')}
                      title={t('fx.stack.moveUp')}
                      data-testid={`fx-up-${idx}`}
                      onClick={() =>
                        commitImmediate(
                          reorderEffectInList(displayedEffects, fx.id, idx - 1),
                          t('fx.commit.reordered'),
                        )
                      }
                    >
                      <Icon name="up" />
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      disabled={idx === displayedEffects.length - 1}
                      aria-label={t('fx.stack.moveDown')}
                      title={t('fx.stack.moveDown')}
                      data-testid={`fx-down-${idx}`}
                      onClick={() =>
                        commitImmediate(
                          reorderEffectInList(displayedEffects, fx.id, idx + 1),
                          t('fx.commit.reordered'),
                        )
                      }
                    >
                      <Icon name="down" />
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      aria-label={t('fx.stack.duplicate')}
                      title={t('fx.stack.duplicate')}
                      data-testid={`fx-dup-${idx}`}
                      onClick={() => {
                        const { next, copyId } = duplicateEffectInList(displayedEffects, fx.id)
                        if (copyId) setExpandedId(copyId)
                        commitImmediate(next, t('fx.commit.duplicated', { name }))
                      }}
                    >
                      <Icon name="duplicate" />
                    </button>
                    {onBakeEffect ? (
                      <button
                        type="button"
                        className="mini-button"
                        aria-label={t('fx.bake.aria', { name })}
                        title={t('fx.bake.title')}
                        data-testid={`fx-bake-${idx}`}
                        onClick={() => onBakeEffect(fx.id)}
                      >
                        {t('fx.bake.btn')}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="mini-button"
                      aria-label={t('fx.stack.remove')}
                      title={t('fx.stack.remove')}
                      data-testid={`fx-remove-${idx}`}
                      onClick={() =>
                        commitImmediate(
                          displayedEffects.filter((item) => item.id !== fx.id),
                          t('fx.commit.removed', { name }),
                        )
                      }
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>

                {isExpanded ? (
                  <div className="fx-card-body">
                    <p className="fx-card-desc">{t(desc.descKey as MessageId)}</p>

                    {desc.supportsLightingMode ? (
                      <div className="fx-control-strip">
                        <span className="fx-param-label">{t('fx.mode.label')}</span>
                        <div className="segment-row">
                          <button
                            type="button"
                            className={fx.lightingMode === 'pixelated' ? 'active' : ''}
                            data-testid={`fx-mode-pixelated-${idx}`}
                            onClick={() =>
                              updateSingleEffect(
                                fx.id,
                                (item) => ({ ...item, lightingMode: 'pixelated' }),
                                t('fx.commit.updated', { name }),
                                false,
                              )
                            }
                          >
                            {t('lightingTool.modePixelated')}
                          </button>
                          <button
                            type="button"
                            className={fx.lightingMode === 'smooth' ? 'active' : ''}
                            data-testid={`fx-mode-smooth-${idx}`}
                            onClick={() =>
                              updateSingleEffect(
                                fx.id,
                                (item) => ({ ...item, lightingMode: 'smooth' }),
                                t('fx.commit.updated', { name }),
                                false,
                              )
                            }
                          >
                            {t('lightingTool.modeSmooth')}
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {controls.includes('gradientType') ? (
                      <div className="fx-control-strip">
                        <span className="fx-param-label">{t('fx.gradientType.label')}</span>
                        <div className="segment-row">
                          {GRADIENT_TYPE_OPTIONS.map((gt) => (
                            <button
                              key={gt.id}
                              type="button"
                              className={(fx.params.gradientType ?? 'linear') === gt.id ? 'active' : ''}
                              data-testid={`fx-gradtype-${gt.id}-${idx}`}
                              onClick={() => updateParam(fx, { gradientType: gt.id }, false)}
                            >
                              {t(gt.labelKey)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="fx-control-strip">
                      <span className="fx-param-label">{t('fx.scope.label')}</span>
                      <div className="segment-row">
                        <button
                          type="button"
                          className={fx.scope === 'composite' ? 'active' : ''}
                          data-testid={`fx-scope-composite-${idx}`}
                          onClick={() =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({ ...item, scope: 'composite' }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        >
                          {t('fx.scope.composite')}
                        </button>
                        <button
                          type="button"
                          className={fx.scope === 'layer' ? 'active' : ''}
                          data-testid={`fx-scope-layer-${idx}`}
                          onClick={() =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({
                                ...item,
                                scope: 'layer',
                                targetLayerId:
                                  item.targetLayerId && layerNameMap.has(item.targetLayerId)
                                    ? item.targetLayerId
                                    : activeLayerId,
                              }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        >
                          {t('fx.scope.layer')}
                        </button>
                      </div>
                    </div>

                    {showCompositeSilhouetteHint ? (
                      <div className="fx-hint-banner" data-testid={`fx-hint-scope-${idx}`}>
                        <span>{t('fx.hint.compositeSilhouette')}</span>
                        <button
                          type="button"
                          className="mini-button"
                          onClick={() =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({
                                ...item,
                                scope: 'layer',
                                targetLayerId: activeLayerId,
                              }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        >
                          {t('fx.hint.useActiveLayer')}
                        </button>
                      </div>
                    ) : null}

                    {fx.scope === 'layer' && layers.length > 0 ? (
                      <label className="fx-param-row">
                        <span className="fx-param-label">{t('fx.scope.targetLayer')}</span>
                        <select
                          value={resolvedLayerId}
                          aria-label={t('fx.scope.targetLayer')}
                          onChange={(e) =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({ ...item, targetLayerId: e.target.value }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        >
                          {layers.map((layer) => (
                            <option key={layer.id} value={layer.id}>
                              {layer.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    {hasSelection || fx.selectionOnly ? (
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={Boolean(fx.selectionOnly)}
                          data-testid={`fx-selection-only-${idx}`}
                          onChange={(e) =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({ ...item, selectionOnly: e.target.checked }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        />
                        <span>{t('fx.scope.selectionOnly')}</span>
                      </label>
                    ) : null}

                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={fx.includeInExport !== false}
                        data-testid={`fx-export-toggle-${idx}`}
                        onChange={(e) =>
                          updateSingleEffect(
                            fx.id,
                            (item) => {
                              if (e.target.checked) {
                                const { includeInExport: _omit, ...rest } = item
                                return rest
                              }
                              return { ...item, includeInExport: false }
                            },
                            t('fx.commit.updated', { name }),
                            false,
                          )
                        }
                      />
                      <span>{t('fx.includeInExport')}</span>
                    </label>

                    {controls.includes('blendMode') && desc.supportsBlendMode ? (
                      <label className="fx-param-row">
                        <span className="fx-param-label">{t('fx.blend.label')}</span>
                        <select
                          value={fx.blendMode}
                          aria-label={t('fx.blend.label')}
                          data-testid={`fx-blend-${idx}`}
                          onChange={(e) =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({ ...item, blendMode: e.target.value as EffectBlendMode }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        >
                          {BLEND_MODES.map((bm) => (
                            <option key={bm.id} value={bm.id}>
                              {t(bm.labelKey)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    {controls.includes('color') || controls.includes('secondColor') ? (
                      <div className="fx-color-strip">
                        {controls.includes('color') ? (
                          <div className="fx-color-item">
                            <span>{t('fx.param.color')}</span>
                            <StudioColorField
                              label={t('fx.param.color')}
                              value={fx.params.color}
                              paletteColors={paletteColors}
                              recentColors={recentColors}
                              testId={`fx-color-${idx}`}
                              onChange={(hex) => updateParam(fx, { color: hex }, false)}
                            />
                          </div>
                        ) : null}
                        {controls.includes('secondColor') ? (
                          <div className="fx-color-item">
                            <span>{t('fx.param.secondColor')}</span>
                            <StudioColorField
                              label={t('fx.param.secondColor')}
                              value={fx.params.secondColor ?? '#ffffff'}
                              paletteColors={paletteColors}
                              recentColors={recentColors}
                              testId={`fx-second-color-${idx}`}
                              onChange={(hex) => updateParam(fx, { secondColor: hex }, false)}
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {showDarkAdditiveHint ? (
                      <div className="fx-hint-banner" data-testid={`fx-hint-dark-${idx}`}>
                        <span>{t('fx.hint.darkAdditive')}</span>
                        <button
                          type="button"
                          className="mini-button"
                          onClick={() =>
                            updateSingleEffect(
                              fx.id,
                              (item) => ({ ...item, blendMode: 'normal' }),
                              t('fx.commit.updated', { name }),
                              false,
                            )
                          }
                        >
                          {t('fx.hint.switchNormal')}
                        </button>
                      </div>
                    ) : null}

                    <div className="fx-sliders">
                      {controls.includes('intensity')
                        ? renderRangeSlider(fx, 'intensity', t('fx.param.intensity'), fx.params.intensity, 0, 200, 1, '%')
                        : null}
                      {controls.includes('radius')
                        ? renderRangeSlider(
                            fx,
                            'radius',
                            t('fx.param.radius'),
                            fx.params.radius,
                            0,
                            fx.type === 'vignette' ? 100 : 48,
                            1,
                            fx.type === 'vignette' ? '%' : 'px',
                          )
                        : null}
                      {controls.includes('blur')
                        ? renderRangeSlider(fx, 'blur', t('fx.param.blur'), fx.params.blur ?? fx.params.radius, 0, 48, 1, 'px')
                        : null}
                      {controls.includes('opacity')
                        ? renderRangeSlider(fx, 'opacity', t('fx.param.opacity'), fx.params.opacity, 0, 100, 1, '%')
                        : null}
                      {controls.includes('spread')
                        ? renderRangeSlider(fx, 'spread', t('fx.param.spread'), fx.params.spread ?? 0, 0, 100, 1, '%')
                        : null}
                      {controls.includes('distance')
                        ? renderRangeSlider(
                            fx,
                            'distance',
                            fx.type === 'light-trail' ? t('fx.param.startOffset') : t('fx.param.distance'),
                            fx.params.distance ?? 0,
                            0,
                            64,
                            1,
                            'px',
                          )
                        : null}
                      {controls.includes('length')
                        ? renderRangeSlider(
                            fx,
                            'length',
                            t('fx.param.length'),
                            fx.params.length ?? 20,
                            lengthMin,
                            lengthMax,
                            1,
                            lengthUnit,
                          )
                        : null}
                      {controls.includes('threshold')
                        ? renderRangeSlider(fx, 'threshold', t('fx.param.threshold'), fx.params.threshold ?? 150, 0, 255, 1, '')
                        : null}
                      {showFrequencyControl
                        ? renderRangeSlider(fx, 'frequency', frequencyLabel, fx.params.frequency ?? 4, 1, 24, 1, '')
                        : null}
                      {controls.includes('scale')
                        ? renderRangeSlider(fx, 'scale', t('fx.param.scale'), fx.params.scale ?? 100, 10, 300, 5, '%')
                        : null}
                      {controls.includes('chromatic')
                        ? renderRangeSlider(fx, 'chromatic', t('fx.param.chromatic'), fx.params.chromatic ?? 2, 0, 24, 1, 'px')
                        : null}
                      {controls.includes('scanlineOpacity')
                        ? renderRangeSlider(fx, 'scanlineOpacity', t('fx.param.scanlineOpacity'), fx.params.scanlineOpacity ?? 28, 0, 90, 1, '%')
                        : null}
                      {controls.includes('roundness')
                        ? renderRangeSlider(fx, 'roundness', t('fx.param.roundness'), fx.params.roundness ?? 55, 0, 100, 1, '%')
                        : null}

                      {showAngleControl ? (
                        <div className="fx-angle-control">
                          <div className="fx-param-row">
                            <span className="fx-param-label">{t('fx.param.angle')}</span>
                            <div className="fx-angle-inputs">
                              <AngleKnobPreview
                                angle={fx.params.angle ?? 0}
                                onChange={(deg) => updateParam(fx, { angle: deg }, true)}
                                onCommit={flushDraftCommit}
                              />
                              <input
                                type="range"
                                min={-180}
                                max={360}
                                step={1}
                                value={fx.params.angle ?? 0}
                                aria-label={t('fx.param.angle')}
                                onChange={(e) =>
                                  updateParam(fx, { angle: Number(e.target.value) }, true)
                                }
                                onPointerUp={flushDraftCommit}
                                onTouchEnd={flushDraftCommit}
                                onKeyUp={flushDraftCommit}
                                onBlur={flushDraftCommit}
                              />
                              <div className="fx-param-num">
                                <NumericInput
                                  min={-360}
                                  max={360}
                                  value={Math.round(fx.params.angle ?? 0)}
                                  aria-label={t('fx.param.angle')}
                                  onCommit={(num: number) => updateParam(fx, { angle: num }, false)}
                                />
                                <span className="fx-param-unit">°</span>
                              </div>
                            </div>
                          </div>
                          <div className="preset-chips">
                            {[0, 45, 90, 135, 180].map((deg) => (
                              <button
                                key={deg}
                                type="button"
                                className={(fx.params.angle ?? 0) === deg ? 'active' : ''}
                                onClick={() => updateParam(fx, { angle: deg }, false)}
                              >
                                {deg}°
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {controls.includes('position') ? (
                        <>
                          {renderRangeSlider(fx, 'positionX', t('fx.param.positionX'), fx.params.positionX ?? 50, 0, 100, 1, '%')}
                          {renderRangeSlider(fx, 'positionY', t('fx.param.positionY'), fx.params.positionY ?? 25, 0, 100, 1, '%')}
                        </>
                      ) : null}

                      {controls.includes('falloff') ? (
                        <label className="fx-param-row">
                          <span className="fx-param-label">{t('fx.falloff.label')}</span>
                          <select
                            value={fx.params.falloff ?? 'exponential'}
                            aria-label={t('fx.falloff.label')}
                            onChange={(e) =>
                              updateParam(fx, { falloff: e.target.value as EffectFalloff }, false)
                            }
                          >
                            {FALLOFF_OPTIONS.map((fo) => (
                              <option key={fo.id} value={fo.id}>
                                {t(fo.labelKey)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
