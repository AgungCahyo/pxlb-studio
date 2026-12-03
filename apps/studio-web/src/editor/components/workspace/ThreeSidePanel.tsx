import { useEffect, useRef, useState } from 'react'
import type {
  BevelCurvePoint,
  BevelLevelConfig,
  BevelLevelPreset,
  BevelMode,
  BevelPreviewQuality,
  BevelProfile,
  BevelSettings,
  BevelTransitionShape,
  CharacterPartSpec,
  CharacterReconstructionPreset,
  Id,
  Layer3DRoleConfig,
  Project3DSettings,
  ThreeDBackFaceMode,
  ThreeDGeneratorKind,
  ThreeDLayerRole,
  ThreeDProjectionSide,
  ThreeDSurfaceMode,
  ThreeDWorkflowMode,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  BEVEL_QUICK_PRESETS,
  CUSTOM_CURVE_TEMPLATES,
  type BevelQuickPresetId,
} from '../../three/settings'
import { CharacterReconstructionSection } from './CharacterReconstructionSection'

export interface LayerEntrySummary {
  readonly id: Id
  readonly name: string
  readonly isGroup: boolean
  readonly visible?: boolean
}

export interface LayerRolePatch {
  readonly role?: ThreeDLayerRole
  readonly zOffset?: number
  readonly depthScale?: number
  readonly generator?: ThreeDGeneratorKind | undefined
  readonly targetLayerId?: Id | undefined
  readonly projectionSide?: ThreeDProjectionSide
  readonly backSourceLayerId?: Id | undefined
  readonly mirrorX?: boolean
  readonly offsetX?: number
  readonly offsetY?: number
  readonly tiltDeg?: number
}

const PART_GENERATORS: readonly ThreeDGeneratorKind[] = ['extruded', 'inflate', 'lathe', 'voxels']
const THREE_SURFACE_MODES: readonly ThreeDSurfaceMode[] = ['vertex', 'texture']
const THREE_PROJECTION_SIDES: readonly ThreeDProjectionSide[] = ['front-only', 'both', 'back-only']
const BEVEL_MODES: readonly BevelMode[] = ['pixel', 'smooth']
const BEVEL_LEVEL_PRESETS: readonly BevelLevelPreset[] = ['single', 'double', 'triple', 'custom']
const BEVEL_PROFILES: readonly BevelProfile[] = ['chamfer', 'rounded', 'concave', 'convex', 'custom']
const BEVEL_QUALITIES: readonly BevelPreviewQuality[] = ['draft', 'balanced', 'high']
const BEVEL_TRANSITIONS: readonly BevelTransitionShape[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step',
]
const BEVEL_QUICK_PRESET_IDS: readonly BevelQuickPresetId[] = [
  'crisp-pixel',
  'stepped-coin',
  'rounded-pill',
  'coved-frame',
  'triple-crown',
]

export interface ThreeSidePanelProps {
  readonly threeDSettings: Project3DSettings
  readonly workflowMode: ThreeDWorkflowMode
  readonly surfaceMode: ThreeDSurfaceMode
  readonly activeBevel: BevelSettings
  readonly supportsBevel: boolean
  readonly showPartsPanel: boolean
  readonly showAdvanced: boolean
  readonly showInflateAdvanced: boolean
  readonly showLatheAdvanced: boolean
  readonly wireframe: boolean
  readonly width: number
  readonly height: number
  readonly compositePixels: Uint8ClampedArray
  readonly hasUniformPaperBase: boolean
  readonly selectedCharPartId: string | null
  readonly onSelectCharPartId: (id: string | null) => void
  readonly onAnalyzeCharacter: () => void
  readonly onHideUniformPaper: () => void
  readonly onSelectCharPreset: (preset: CharacterReconstructionPreset) => void
  readonly onAddCharPart: () => void
  readonly onUpdateCharPart: (
    partId: string,
    patch: Partial<CharacterPartSpec>,
    preview?: boolean,
  ) => void
  readonly onRemoveCharPart: (partId: string) => void
  readonly editableLayerEntries: readonly LayerEntrySummary[]
  readonly allLayerEntries: readonly LayerEntrySummary[]
  readonly partTargetEntries: readonly LayerEntrySummary[]
  readonly selectedEntry: LayerEntrySummary | null
  readonly selectedCfg: Layer3DRoleConfig
  readonly resolvedSelectedPartId: Id | null
  readonly onSelectPartId: (id: Id) => void
  readonly onClosePanel: () => void
  readonly onOpenParts: () => void
  readonly onOpenAdvanced: () => void
  readonly onToggleWireframe: () => void
  readonly onCommitChange: (next: Project3DSettings, label?: string) => void
  readonly onPreviewSliderChange: (next: Project3DSettings) => void
  readonly onFlushSliderCommit: (label?: string) => void
  readonly onUpdateBevelSettings: (patch: Partial<BevelSettings>, preview?: boolean) => void
  readonly onSelectBevelPresetLevel: (preset: BevelLevelPreset) => void
  readonly onSelectBevelProfile: (profile: BevelProfile) => void
  readonly onSelectBevelMode: (mode: BevelMode) => void
  readonly onUpdateSingleLevel: (
    index: number,
    patch: Partial<BevelLevelConfig>,
    preview?: boolean,
  ) => void
  readonly onAddCustomLevel: () => void
  readonly onRemoveCustomLevel: (index: number) => void
  readonly onUpdateLayerRoleConfig: (layerId: Id, patch: LayerRolePatch, preview?: boolean) => void
  readonly onAutoDetectParts: () => void
  readonly onResetRoles: () => void
}

export function ThreeSidePanel({
  threeDSettings,
  workflowMode,
  surfaceMode,
  activeBevel,
  supportsBevel,
  showPartsPanel,
  showAdvanced,
  showInflateAdvanced,
  showLatheAdvanced,
  wireframe,
  width,
  height,
  compositePixels,
  hasUniformPaperBase,
  selectedCharPartId,
  onSelectCharPartId,
  onAnalyzeCharacter,
  onHideUniformPaper,
  onSelectCharPreset,
  onAddCharPart,
  onUpdateCharPart,
  onRemoveCharPart,
  editableLayerEntries,
  allLayerEntries,
  partTargetEntries,
  selectedEntry,
  selectedCfg,
  resolvedSelectedPartId,
  onSelectPartId,
  onClosePanel,
  onOpenParts,
  onOpenAdvanced,
  onToggleWireframe,
  onCommitChange,
  onPreviewSliderChange,
  onFlushSliderCommit,
  onUpdateBevelSettings,
  onSelectBevelPresetLevel,
  onSelectBevelProfile,
  onSelectBevelMode,
  onUpdateSingleLevel,
  onAddCustomLevel,
  onRemoveCustomLevel,
  onUpdateLayerRoleConfig,
  onAutoDetectParts,
  onResetRoles,
}: ThreeSidePanelProps) {
  const t = useStudioText()
  const [bevelAdvancedOpen, setBevelAdvancedOpen] = useState(false)
  const [draggingCurveIndex, setDraggingCurveIndex] = useState<number | null>(null)
  const curveSvgRef = useRef<SVGSVGElement | null>(null)
  const advancedSectionRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (showAdvanced && advancedSectionRef.current) {
      advancedSectionRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [showAdvanced])

  const roleBadgeLabel = (role: ThreeDLayerRole) =>
    role === 'part'
      ? t('three.badge.part')
      : role === 'surface-detail'
        ? t('three.badge.detail')
        : role === 'exclude'
          ? t('three.badge.exclude')
          : t('three.role.inherit')

  const curvePoints: readonly BevelCurvePoint[] =
    activeBevel.customCurve && activeBevel.customCurve.length >= 2
      ? activeBevel.customCurve
      : CUSTOM_CURVE_TEMPLATES['double-lip']

  const updateCurvePointDepth = (index: number, nextDepth: number, preview = false) => {
    if (index <= 0 || index >= curvePoints.length - 1) return
    const clamped = Math.max(0.02, Math.min(0.98, nextDepth))
    const nextCurve = curvePoints.map((pt, idx) =>
      idx === index ? { ...pt, depth: clamped } : pt,
    )
    onUpdateBevelSettings(
      {
        profile: 'custom',
        levels: activeBevel.levels.map((l) => ({ ...l, profile: 'custom' })),
        customCurve: nextCurve,
      },
      preview,
    )
  }

  const handleCurveSvgPointerMove = (clientY: number) => {
    if (draggingCurveIndex === null || !curveSvgRef.current) return
    const rect = curveSvgRef.current.getBoundingClientRect()
    if (rect.height <= 4) return
    const normY = 1 - (clientY - rect.top - 6) / Math.max(10, rect.height - 12)
    updateCurvePointDepth(draggingCurveIndex, normY, true)
  }

  const handleSelectProfile = (profile: BevelProfile) => {
    if (profile === 'custom') {
      setBevelAdvancedOpen(true)
    }
    onSelectBevelProfile(profile)
  }

  const handleSelectLevel = (preset: BevelLevelPreset) => {
    if (preset === 'custom') {
      setBevelAdvancedOpen(true)
    }
    onSelectBevelPresetLevel(preset)
  }

  return (
    <aside
      className="three-side-panel bevel-panel"
      data-testid="three-side-panel"
      aria-label={t('three.sidePanelAria')}
    >
      <div className="three-side-panel-header">
        <strong className="three-side-panel-title">
          {workflowMode === 'character'
            ? t('three.sidePanelTitleCharacter')
            : t('three.sidePanelTitleObject')}
        </strong>
        <button
          type="button"
          className="mini-button three-side-panel-close"
          data-testid="three-side-panel-close"
          title={t('three.closePanel')}
          aria-label={t('three.closePanel')}
          onClick={onClosePanel}
        >
          <Icon name="close" />
        </button>
      </div>

      <div className="three-side-panel-scroll">
        {workflowMode === 'character' ? (
          <CharacterReconstructionSection
            compositePixels={compositePixels}
            docWidth={width}
            docHeight={height}
            character={threeDSettings.character}
            hasUniformPaperBase={hasUniformPaperBase}
            excludePaperBackground={Boolean(threeDSettings.excludePaperBackground)}
            allLayerEntries={allLayerEntries}
            selectedPartId={selectedCharPartId}
            onSelectPartId={onSelectCharPartId}
            onAnalyzeCharacter={onAnalyzeCharacter}
            onHideUniformPaper={onHideUniformPaper}
            onSelectPreset={onSelectCharPreset}
            onAddPart={onAddCharPart}
            onUpdatePart={onUpdateCharPart}
            onRemovePart={onRemoveCharPart}
            onFlushSliderCommit={onFlushSliderCommit}
          />
        ) : null}

        {/* Character Parts Strip & Contextual Part Inspector */}
        {showPartsPanel ? (
          <div className="three-roles-panel" data-testid="three-roles-panel">
            {workflowMode === 'character' || threeDSettings.layerRoles ? (
              <div className="three-side-actions">
                {workflowMode === 'character' ? (
                  <button
                    type="button"
                    className="mini-button button-accent"
                    data-testid="three-auto-detect-parts"
                    onClick={onAutoDetectParts}
                  >
                    <Icon name="wand" />
                    <span>{t('three.autoDetectParts')}</span>
                  </button>
                ) : null}
                {threeDSettings.layerRoles ? (
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="three-reset-parts"
                    onClick={onResetRoles}
                  >
                    <span>{t('three.resetParts')}</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="three-parts-strip" role="list" aria-label={t('three.rolesLabel')}>
              {editableLayerEntries.map((entry) => {
                const cfg: Layer3DRoleConfig = threeDSettings.layerRoles?.[entry.id] ?? {
                  role: 'inherit',
                }
                const isSelected = resolvedSelectedPartId === entry.id
                return (
                  <div
                    key={entry.id}
                    role="listitem"
                    className={`three-part-chip ${isSelected ? 'active' : ''}`}
                    data-testid={`three-role-row-${entry.id}`}
                    onClick={() => onSelectPartId(entry.id)}
                  >
                    <button
                      type="button"
                      className="three-part-chip-btn"
                      data-testid={`three-part-chip-${entry.id}`}
                      onClick={() => onSelectPartId(entry.id)}
                    >
                      <span className="three-part-chip-name" title={entry.name}>
                        {entry.isGroup ? `[${entry.name}]` : entry.name}
                      </span>
                      <span className={`three-role-badge role-${cfg.role}`}>
                        {roleBadgeLabel(cfg.role)}
                      </span>
                    </button>
                    <select
                      aria-label={entry.name}
                      data-testid={`three-role-select-${entry.id}`}
                      value={cfg.role}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectPartId(entry.id)
                      }}
                      onChange={(e) => {
                        onSelectPartId(entry.id)
                        onUpdateLayerRoleConfig(entry.id, {
                          role: e.target.value as ThreeDLayerRole,
                        })
                      }}
                    >
                      <option value="inherit">{t('three.role.inherit')}</option>
                      <option value="part">{t('three.role.part')}</option>
                      <option value="surface-detail">{t('three.role.surfaceDetail')}</option>
                      <option value="exclude">{t('three.role.exclude')}</option>
                    </select>
                  </div>
                )
              })}
            </div>

            {selectedEntry ? (
              <div className="three-part-inspector" data-testid="three-part-inspector">
                <div className="three-part-inspector-head">
                  <strong className="three-part-inspector-title">
                    {selectedEntry.isGroup ? `[${selectedEntry.name}]` : selectedEntry.name}
                  </strong>
                  <span className={`three-role-badge role-${selectedCfg.role}`}>
                    {roleBadgeLabel(selectedCfg.role)}
                  </span>
                </div>

                {selectedCfg.role === 'part' ? (
                  <div className="three-inspector-fields">
                    <label className="three-bevel-mini-field">
                      <span>{t('three.partGeneratorLabel')}</span>
                      <select
                        aria-label={t('three.partGeneratorLabel')}
                        data-testid={`three-part-generator-${selectedEntry.id}`}
                        value={selectedCfg.generator ?? ''}
                        onChange={(e) => {
                          const val = e.target.value
                          if (val === '') {
                            onUpdateLayerRoleConfig(selectedEntry.id, { generator: undefined })
                          } else {
                            onUpdateLayerRoleConfig(selectedEntry.id, {
                              generator: val as ThreeDGeneratorKind,
                            })
                          }
                        }}
                      >
                        <option value="">{t('three.partGeneratorDefault')}</option>
                        {PART_GENERATORS.map((pg) => (
                          <option key={pg} value={pg}>
                            {pg === 'extruded'
                              ? t('three.mode.extruded')
                              : pg === 'inflate'
                                ? t('three.mode.inflate')
                                : pg === 'lathe'
                                  ? t('three.mode.lathe')
                                  : t('three.mode.voxels')}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="three-slider-field">
                      <span className="three-control-label">
                        {t('three.roleOffsetLabel')}{' '}
                        <strong className="tabular">{(selectedCfg.zOffset ?? 0).toFixed(1)}</strong>
                      </span>
                      <input
                        type="range"
                        data-testid={`three-role-zoffset-${selectedEntry.id}`}
                        min={-2.0}
                        max={2.0}
                        step={0.1}
                        value={selectedCfg.zOffset ?? 0}
                        onChange={(e) =>
                          onUpdateLayerRoleConfig(
                            selectedEntry.id,
                            { zOffset: parseFloat(e.target.value) },
                            true,
                          )
                        }
                        onPointerUp={() => onFlushSliderCommit('3D Part Z Offset')}
                        onKeyUp={() => onFlushSliderCommit('3D Part Z Offset')}
                        onBlur={() => onFlushSliderCommit('3D Part Z Offset')}
                      />
                    </label>

                    <label className="three-slider-field">
                      <span className="three-control-label">
                        {t('three.roleScaleLabel')}{' '}
                        <strong className="tabular">
                          {(selectedCfg.depthScale ?? 1).toFixed(1)}×
                        </strong>
                      </span>
                      <input
                        type="range"
                        data-testid={`three-role-depthscale-${selectedEntry.id}`}
                        min={0.3}
                        max={2.2}
                        step={0.1}
                        value={selectedCfg.depthScale ?? 1}
                        onChange={(e) =>
                          onUpdateLayerRoleConfig(
                            selectedEntry.id,
                            { depthScale: parseFloat(e.target.value) },
                            true,
                          )
                        }
                        onPointerUp={() => onFlushSliderCommit('3D Part Thickness')}
                        onKeyUp={() => onFlushSliderCommit('3D Part Thickness')}
                        onBlur={() => onFlushSliderCommit('3D Part Thickness')}
                      />
                    </label>

                    <label className="three-bevel-mini-field">
                      <span>{t('three.partBackSourceLabel')}</span>
                      <select
                        aria-label={t('three.partBackSourceLabel')}
                        data-testid={`three-part-backsource-${selectedEntry.id}`}
                        value={selectedCfg.backSourceLayerId ?? ''}
                        onChange={(e) =>
                          onUpdateLayerRoleConfig(selectedEntry.id, {
                            backSourceLayerId: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">{t('three.partBackAuto')}</option>
                        {allLayerEntries
                          .filter((candidate) => candidate.id !== selectedEntry.id)
                          .map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.name}
                              {candidate.visible === false ? ` (${t('three.hidden2D')})` : ''}
                            </option>
                          ))}
                      </select>
                    </label>

                    <label className="three-check-label">
                      <input
                        type="checkbox"
                        data-testid={`three-part-mirrorx-${selectedEntry.id}`}
                        checked={Boolean(selectedCfg.mirrorX)}
                        onChange={(e) =>
                          onUpdateLayerRoleConfig(selectedEntry.id, {
                            mirrorX: e.target.checked,
                          })
                        }
                      />
                      <span>{t('three.partMirrorX')}</span>
                    </label>
                  </div>
                ) : selectedCfg.role === 'surface-detail' ? (
                  <div className="three-inspector-fields">
                    <label className="three-bevel-mini-field">
                      <span>{t('three.detailAttachToLabel')}</span>
                      <select
                        aria-label={t('three.detailAttachToLabel')}
                        data-testid={`three-detail-target-${selectedEntry.id}`}
                        value={selectedCfg.targetLayerId ?? ''}
                        onChange={(e) =>
                          onUpdateLayerRoleConfig(selectedEntry.id, {
                            targetLayerId: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">{t('three.detailAttachAuto')}</option>
                        <option value="__main__">{t('three.role.inherit')}</option>
                        {partTargetEntries
                          .filter((p) => p.id !== selectedEntry.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>

                    <div className="three-control-group">
                      <span className="three-control-label">{t('three.detailSideLabel')}</span>
                      <div className="three-segmented">
                        {THREE_PROJECTION_SIDES.map((side) => {
                          const activeSide = selectedCfg.projectionSide ?? 'front-only'
                          return (
                            <button
                              key={side}
                              type="button"
                              data-testid={`three-detail-side-${side}`}
                              className={`mini-button ${activeSide === side ? 'active' : ''}`}
                              onClick={() =>
                                onUpdateLayerRoleConfig(selectedEntry.id, {
                                  projectionSide: side,
                                })
                              }
                            >
                              {side === 'front-only'
                                ? t('three.detailSide.frontOnly')
                                : side === 'both'
                                  ? t('three.detailSide.both')
                                  : t('three.detailSide.backOnly')}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ) : selectedCfg.role === 'exclude' ? (
                  <p className="three-side-note">{t('three.partExcludedNote')}</p>
                ) : (
                  <div className="three-inspector-inherit">
                    <span className="three-control-label">{t('three.partInheritNote')}</span>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid={`three-promote-part-${selectedEntry.id}`}
                      onClick={() =>
                        onUpdateLayerRoleConfig(selectedEntry.id, { role: 'part' })
                      }
                    >
                      {t('three.promoteToPart')}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Clean fallback when user opens Panel manually in Object mode without Parts/Advanced */}
        {!showPartsPanel && !showAdvanced ? (
          <div className="three-side-empty">
            <p className="three-side-note">{t('three.objectPanelHint')}</p>
            <div className="three-side-actions">
              {editableLayerEntries.length > 0 ? (
                <button type="button" className="mini-button" onClick={onOpenParts}>
                  <Icon name="tiles" />
                  <span>{t('three.rolesToggle')}</span>
                </button>
              ) : null}
              <button type="button" className="mini-button" onClick={onOpenAdvanced}>
                <Icon name="sliders" />
                <span>{t('three.advancedToggle')}</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Progressive-Disclosure Advanced Drawer (Hidden by Default) */}
        {showAdvanced ? (
          <div
            ref={advancedSectionRef}
            id="three-advanced-section"
            className="three-advanced-drawer"
            data-testid="three-advanced-panel"
          >
            {/* Surface & Material Section */}
            <div className="three-side-section">
              <div className="three-side-section-title">{t('three.advancedMaterialHeading')}</div>

              <div className="three-control-group">
                <span className="three-control-label">{t('three.surfaceModeLabel')}</span>
                <div className="three-segmented">
                  {THREE_SURFACE_MODES.map((sm) => (
                    <button
                      key={sm}
                      type="button"
                      data-testid={`three-surface-mode-${sm}`}
                      className={`mini-button ${surfaceMode === sm ? 'active' : ''}`}
                      onClick={() =>
                        onCommitChange({ ...threeDSettings, surfaceMode: sm }, `3D Surface: ${sm}`)
                      }
                    >
                      {sm === 'vertex'
                        ? t('three.surfaceMode.vertex')
                        : t('three.surfaceMode.texture')}
                    </button>
                  ))}
                </div>
              </div>

              <label className="three-slider-field">
                <span className="three-control-label">
                  {t('three.roughnessLabel')}{' '}
                  <strong className="tabular">
                    {Math.round(threeDSettings.roughness * 100)}%
                  </strong>
                </span>
                <input
                  type="range"
                  data-testid="three-roughness-slider"
                  min={0}
                  max={1}
                  step={0.02}
                  value={threeDSettings.roughness}
                  onChange={(e) =>
                    onPreviewSliderChange({
                      ...threeDSettings,
                      roughness: parseFloat(e.target.value),
                    })
                  }
                  onPointerUp={() => onFlushSliderCommit('3D Roughness')}
                  onKeyUp={() => onFlushSliderCommit('3D Roughness')}
                  onBlur={() => onFlushSliderCommit('3D Roughness')}
                />
              </label>

              <label className="three-slider-field">
                <span className="three-control-label">
                  {t('three.metalnessLabel')}{' '}
                  <strong className="tabular">
                    {Math.round(threeDSettings.metalness * 100)}%
                  </strong>
                </span>
                <input
                  type="range"
                  data-testid="three-metalness-slider"
                  min={0}
                  max={1}
                  step={0.02}
                  value={threeDSettings.metalness}
                  onChange={(e) =>
                    onPreviewSliderChange({
                      ...threeDSettings,
                      metalness: parseFloat(e.target.value),
                    })
                  }
                  onPointerUp={() => onFlushSliderCommit('3D Metalness')}
                  onKeyUp={() => onFlushSliderCommit('3D Metalness')}
                  onBlur={() => onFlushSliderCommit('3D Metalness')}
                />
              </label>

              <div className="three-side-actions">
                <button
                  type="button"
                  className={`mini-button ${wireframe ? 'active' : ''}`}
                  data-testid="three-wireframe-toggle"
                  onClick={onToggleWireframe}
                >
                  <Icon name="polygon" />
                  <span>{t('three.wireframe')}</span>
                </button>
              </div>
            </div>

            {/* Technical Bevel Geometry Controls (Moved from bottom bar) */}
            {supportsBevel && threeDSettings.bevel && activeBevel.enabled ? (
              <div className="three-side-section three-bevel-controls" data-testid="three-bevel-controls">
                <div className="three-side-section-title">{t('three.advancedBevelHeading')}</div>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelModeLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_MODES.map((bm) => (
                      <button
                        key={bm}
                        type="button"
                        data-testid={`three-bevel-mode-${bm}`}
                        className={`mini-button ${activeBevel.mode === bm ? 'active' : ''}`}
                        onClick={() => onSelectBevelMode(bm)}
                      >
                        {bm === 'pixel' ? t('three.bevelMode.pixel') : t('three.bevelMode.smooth')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelLevelsLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_LEVEL_PRESETS.map((lp) => (
                      <button
                        key={lp}
                        type="button"
                        data-testid={`three-bevel-level-${lp}`}
                        className={`mini-button ${activeBevel.levelPreset === lp ? 'active' : ''}`}
                        onClick={() => handleSelectLevel(lp)}
                      >
                        {lp === 'single'
                          ? t('three.bevelLevel.single')
                          : lp === 'double'
                            ? t('three.bevelLevel.double')
                            : lp === 'triple'
                              ? t('three.bevelLevel.triple')
                              : t('three.bevelLevel.custom')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelProfileLabel')}</span>
                  <div className="three-segmented three-segmented-wrap">
                    {BEVEL_PROFILES.map((bp) => (
                      <button
                        key={bp}
                        type="button"
                        data-testid={`three-bevel-profile-${bp}`}
                        className={`mini-button ${activeBevel.profile === bp ? 'active' : ''}`}
                        onClick={() => handleSelectProfile(bp)}
                      >
                        {bp === 'chamfer'
                          ? t('three.bevelProfile.chamfer')
                          : bp === 'rounded'
                            ? t('three.bevelProfile.rounded')
                            : bp === 'concave'
                              ? t('three.bevelProfile.concave')
                              : bp === 'convex'
                                ? t('three.bevelProfile.convex')
                                : t('three.bevelProfile.custom')}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="three-slider-field">
                  <span className="three-control-label">
                    {t('three.bevelWidthLabel')}{' '}
                    <strong className="tabular">{activeBevel.width.toFixed(2)}px</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-bevel-width-slider"
                    min={0.08}
                    max={1.8}
                    step={0.02}
                    value={activeBevel.width}
                    onChange={(e) =>
                      onUpdateBevelSettings({ width: parseFloat(e.target.value) }, true)
                    }
                    onPointerUp={() => onFlushSliderCommit('3D Bevel Width')}
                    onKeyUp={() => onFlushSliderCommit('3D Bevel Width')}
                    onBlur={() => onFlushSliderCommit('3D Bevel Width')}
                  />
                </label>

                <label className="three-slider-field">
                  <span className="three-control-label">
                    {t('three.bevelDepthLabel')}{' '}
                    <strong className="tabular">{Math.round(activeBevel.depth * 100)}%</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-bevel-depth-slider"
                    min={0.08}
                    max={0.85}
                    step={0.02}
                    value={activeBevel.depth}
                    onChange={(e) =>
                      onUpdateBevelSettings({ depth: parseFloat(e.target.value) }, true)
                    }
                    onPointerUp={() => onFlushSliderCommit('3D Bevel Depth')}
                    onKeyUp={() => onFlushSliderCommit('3D Bevel Depth')}
                    onBlur={() => onFlushSliderCommit('3D Bevel Depth')}
                  />
                </label>

                <label className="three-slider-field">
                  <span className="three-control-label">
                    {t('three.bevelSegmentsLabel')}{' '}
                    <strong className="tabular">{activeBevel.segments}</strong>
                  </span>
                  <input
                    type="range"
                    data-testid="three-bevel-segments-slider"
                    min={1}
                    max={12}
                    step={1}
                    value={activeBevel.segments}
                    onChange={(e) => {
                      const segs = parseInt(e.target.value, 10)
                      onUpdateBevelSettings(
                        {
                          segments: segs,
                          levels: activeBevel.levels.map((l) => ({ ...l, segments: segs })),
                        },
                        true,
                      )
                    }}
                    onPointerUp={() => onFlushSliderCommit('3D Bevel Segments')}
                    onKeyUp={() => onFlushSliderCommit('3D Bevel Segments')}
                    onBlur={() => onFlushSliderCommit('3D Bevel Segments')}
                  />
                </label>

                <div className="three-control-group">
                  <span className="three-control-label">{t('three.bevelQualityLabel')}</span>
                  <div className="three-segmented">
                    {BEVEL_QUALITIES.map((q) => (
                      <button
                        key={q}
                        type="button"
                        data-testid={`three-bevel-quality-${q}`}
                        className={`mini-button ${activeBevel.previewQuality === q ? 'active' : ''}`}
                        onClick={() => onUpdateBevelSettings({ previewQuality: q })}
                      >
                        {q === 'draft'
                          ? t('three.bevelQuality.draft')
                          : q === 'balanced'
                            ? t('three.bevelQuality.balanced')
                            : t('three.bevelQuality.high')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="three-side-actions">
                  <button
                    type="button"
                    data-testid="three-bevel-advanced-toggle"
                    className={`mini-button ${bevelAdvancedOpen ? 'active' : ''}`}
                    aria-expanded={bevelAdvancedOpen}
                    onClick={() => setBevelAdvancedOpen((v) => !v)}
                  >
                    <Icon name="sliders" />
                    <span>{t('three.bevelCustomize')}</span>
                  </button>
                </div>

                {bevelAdvancedOpen ? (
                  <div className="three-bevel-advanced" data-testid="three-bevel-advanced-panel">
                    <div className="three-bevel-presets-row">
                      <span className="three-control-label">{t('three.bevelPresetsLabel')}</span>
                      <div className="three-segmented three-segmented-wrap">
                        {BEVEL_QUICK_PRESET_IDS.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            data-testid={`three-bevel-preset-${pid}`}
                            className="mini-button"
                            onClick={() => onUpdateBevelSettings({ ...BEVEL_QUICK_PRESETS[pid] })}
                          >
                            {pid === 'crisp-pixel'
                              ? t('three.bevelPreset.crispPixel')
                              : pid === 'stepped-coin'
                                ? t('three.bevelPreset.steppedCoin')
                                : pid === 'rounded-pill'
                                  ? t('three.bevelPreset.roundedPill')
                                  : pid === 'coved-frame'
                                    ? t('three.bevelPreset.covedFrame')
                                    : t('three.bevelPreset.tripleCrown')}
                          </button>
                        ))}
                      </div>

                      {activeBevel.levels.length < 6 ? (
                        <button
                          type="button"
                          className="mini-button"
                          data-testid="three-bevel-add-level"
                          onClick={onAddCustomLevel}
                        >
                          {t('three.bevelAddLevel')}
                        </button>
                      ) : null}
                    </div>

                    <div className="three-bevel-levels-grid">
                      {activeBevel.levels.map((lvl, idx) => (
                        <div
                          key={lvl.id ?? `lvl-${idx}`}
                          className="three-bevel-level-card"
                          data-testid={`three-bevel-level-row-${idx}`}
                        >
                          <strong className="three-bevel-level-badge tabular">
                            {t('three.bevelLevelItem', { index: idx + 1 })}
                          </strong>

                          <label className="three-bevel-mini-field">
                            <span>{t('three.bevelWidthLabel')}</span>
                            <input
                              type="range"
                              data-testid={`three-bevel-lvl-width-${idx}`}
                              min={0.1}
                              max={1.5}
                              step={0.05}
                              value={lvl.width}
                              onChange={(e) =>
                                onUpdateSingleLevel(
                                  idx,
                                  { width: parseFloat(e.target.value) },
                                  true,
                                )
                              }
                              onPointerUp={() => onFlushSliderCommit('3D Bevel Level Width')}
                              onKeyUp={() => onFlushSliderCommit('3D Bevel Level Width')}
                              onBlur={() => onFlushSliderCommit('3D Bevel Level Width')}
                            />
                          </label>

                          <label className="three-bevel-mini-field">
                            <span>{t('three.bevelDepthLabel')}</span>
                            <input
                              type="range"
                              data-testid={`three-bevel-lvl-depth-${idx}`}
                              min={0.1}
                              max={1.5}
                              step={0.05}
                              value={lvl.depth}
                              onChange={(e) =>
                                onUpdateSingleLevel(
                                  idx,
                                  { depth: parseFloat(e.target.value) },
                                  true,
                                )
                              }
                              onPointerUp={() => onFlushSliderCommit('3D Bevel Level Depth')}
                              onKeyUp={() => onFlushSliderCommit('3D Bevel Level Depth')}
                              onBlur={() => onFlushSliderCommit('3D Bevel Level Depth')}
                            />
                          </label>

                          <select
                            aria-label={t('three.bevelProfileLabel')}
                            data-testid={`three-bevel-lvl-profile-${idx}`}
                            value={lvl.profile}
                            onChange={(e) =>
                              onUpdateSingleLevel(idx, {
                                profile: e.target.value as BevelProfile,
                              })
                            }
                          >
                            {BEVEL_PROFILES.map((bp) => (
                              <option key={bp} value={bp}>
                                {bp === 'chamfer'
                                  ? t('three.bevelProfile.chamfer')
                                  : bp === 'rounded'
                                    ? t('three.bevelProfile.rounded')
                                    : bp === 'concave'
                                      ? t('three.bevelProfile.concave')
                                      : bp === 'convex'
                                        ? t('three.bevelProfile.convex')
                                        : t('three.bevelProfile.custom')}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={t('three.bevelTransitionLabel')}
                            data-testid={`three-bevel-lvl-transition-${idx}`}
                            value={lvl.transition}
                            onChange={(e) =>
                              onUpdateSingleLevel(idx, {
                                transition: e.target.value as BevelTransitionShape,
                              })
                            }
                          >
                            {BEVEL_TRANSITIONS.map((tr) => (
                              <option key={tr} value={tr}>
                                {tr === 'linear'
                                  ? t('three.bevelTransition.linear')
                                  : tr === 'ease-in'
                                    ? t('three.bevelTransition.easeIn')
                                    : tr === 'ease-out'
                                      ? t('three.bevelTransition.easeOut')
                                      : tr === 'ease-in-out'
                                        ? t('three.bevelTransition.easeInOut')
                                        : t('three.bevelTransition.step')}
                              </option>
                            ))}
                          </select>

                          {activeBevel.levels.length > 1 ? (
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`three-bevel-lvl-remove-${idx}`}
                              title={t('three.bevelRemoveLevel')}
                              aria-label={t('three.bevelRemoveLevel')}
                              onClick={() => onRemoveCustomLevel(idx)}
                            >
                              <Icon name="close" />
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    {activeBevel.profile === 'custom' ||
                    activeBevel.levels.some((l) => l.profile === 'custom') ? (
                      <div className="three-bevel-curve-editor" data-testid="three-bevel-curve-editor">
                        <div className="three-bevel-curve-head">
                          <span className="three-control-label">{t('three.bevelCustomCurveLabel')}</span>
                          <div className="three-segmented three-segmented-wrap">
                            {(
                              [
                                ['s-curve', t('three.bevelCurveSCurve')],
                                ['double-lip', t('three.bevelCurveDoubleLip')],
                                ['ridge', t('three.bevelCurveRidge')],
                                ['scoop', t('three.bevelCurveScoop')],
                              ] as const
                            ).map(([key, label]) => (
                              <button
                                key={key}
                                type="button"
                                className="mini-button"
                                data-testid={`three-bevel-curve-tpl-${key}`}
                                onClick={() =>
                                  onUpdateBevelSettings({
                                    customCurve: CUSTOM_CURVE_TEMPLATES[key].map((p) => ({ ...p })),
                                  })
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="three-bevel-curve-body">
                          <svg
                            ref={curveSvgRef}
                            viewBox="0 0 120 56"
                            className="three-bevel-curve-svg"
                            data-testid="three-bevel-custom-svg"
                            onPointerMove={(e) => handleCurveSvgPointerMove(e.clientY)}
                            onPointerUp={() => {
                              setDraggingCurveIndex(null)
                              onFlushSliderCommit('3D Bevel Curve')
                            }}
                            onPointerLeave={() => {
                              if (draggingCurveIndex !== null) {
                                setDraggingCurveIndex(null)
                                onFlushSliderCommit('3D Bevel Curve')
                              }
                            }}
                          >
                            <rect
                              x={8}
                              y={6}
                              width={104}
                              height={44}
                              fill="none"
                              stroke="currentColor"
                              strokeOpacity={0.2}
                            />
                            <polyline
                              fill="none"
                              stroke="var(--accent, #5ea1ff)"
                              strokeWidth={2}
                              points={curvePoints
                                .map((pt) => `${8 + pt.t * 104},${50 - pt.depth * 44}`)
                                .join(' ')}
                            />
                            {curvePoints.map((pt, idx) => (
                              <circle
                                key={idx}
                                cx={8 + pt.t * 104}
                                cy={50 - pt.depth * 44}
                                r={idx === 0 || idx === curvePoints.length - 1 ? 3 : 4}
                                fill={idx === draggingCurveIndex ? '#ffffff' : 'var(--accent, #5ea1ff)'}
                                style={{
                                  cursor:
                                    idx === 0 || idx === curvePoints.length - 1
                                      ? 'default'
                                      : 'ns-resize',
                                }}
                                onPointerDown={() => {
                                  if (idx > 0 && idx < curvePoints.length - 1) {
                                    setDraggingCurveIndex(idx)
                                  }
                                }}
                              />
                            ))}
                          </svg>
                          <div className="three-bevel-curve-sliders">
                            {curvePoints.slice(1, -1).map((pt, relIdx) => {
                              const realIdx = relIdx + 1
                              return (
                                <label key={realIdx} className="three-bevel-mini-field">
                                  <span className="tabular">{Math.round(pt.t * 100)}%</span>
                                  <input
                                    type="range"
                                    data-testid={`three-bevel-curve-pt-${realIdx}`}
                                    min={0.05}
                                    max={0.95}
                                    step={0.05}
                                    value={pt.depth}
                                    onChange={(e) =>
                                      updateCurvePointDepth(
                                        realIdx,
                                        parseFloat(e.target.value),
                                        true,
                                      )
                                    }
                                    onPointerUp={() => onFlushSliderCommit('3D Bevel Curve')}
                                    onKeyUp={() => onFlushSliderCommit('3D Bevel Curve')}
                                    onBlur={() => onFlushSliderCommit('3D Bevel Curve')}
                                  />
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Generator-Specific Technical Parameters */}
            {showInflateAdvanced || showLatheAdvanced ? (
              <div className="three-side-section">
                <div className="three-side-section-title">{t('three.advancedGeneratorHeading')}</div>

                {showInflateAdvanced ? (
                  <>
                    <label className="three-slider-field">
                      <span className="three-control-label">
                        {t('three.inflateSmoothnessLabel')}{' '}
                        <strong className="tabular">
                          {Math.round((threeDSettings.inflateSmoothness ?? 0.35) * 100)}%
                        </strong>
                      </span>
                      <input
                        type="range"
                        data-testid="three-inflate-smoothness"
                        min={0}
                        max={1}
                        step={0.05}
                        value={threeDSettings.inflateSmoothness ?? 0.35}
                        onChange={(e) =>
                          onPreviewSliderChange({
                            ...threeDSettings,
                            inflateSmoothness: parseFloat(e.target.value),
                          })
                        }
                        onPointerUp={() => onFlushSliderCommit('3D Inflate Smoothness')}
                        onKeyUp={() => onFlushSliderCommit('3D Inflate Smoothness')}
                        onBlur={() => onFlushSliderCommit('3D Inflate Smoothness')}
                      />
                    </label>

                    <label className="three-check-label">
                      <input
                        type="checkbox"
                        data-testid="three-inflate-both-sides"
                        checked={threeDSettings.inflateBothSides !== false}
                        onChange={(e) =>
                          onCommitChange(
                            { ...threeDSettings, inflateBothSides: e.target.checked },
                            '3D Both Sides',
                          )
                        }
                      />
                      <span>{t('three.inflateBothSides')}</span>
                    </label>

                    <div className="three-control-group">
                      <span className="three-control-label">{t('three.backFaceLabel')}</span>
                      <div className="three-segmented">
                        {(
                          ['mirror', 'solid-edge'] as const satisfies readonly ThreeDBackFaceMode[]
                        ).map((bf) => (
                          <button
                            key={bf}
                            type="button"
                            data-testid={`three-backface-${bf}`}
                            className={`mini-button ${(threeDSettings.backFaceMode ?? 'mirror') === bf ? 'active' : ''}`}
                            onClick={() =>
                              onCommitChange(
                                { ...threeDSettings, backFaceMode: bf },
                                `3D Back Face: ${bf}`,
                              )
                            }
                          >
                            {bf === 'mirror'
                              ? t('three.backFace.mirror')
                              : t('three.backFace.solidEdge')}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}

                {showLatheAdvanced ? (
                  <>
                    <label className="three-slider-field">
                      <span className="three-control-label">
                        {t('three.latheSegmentsLabel')}{' '}
                        <strong className="tabular">{threeDSettings.latheSegments ?? 24}</strong>
                      </span>
                      <input
                        type="range"
                        data-testid="three-lathe-segments"
                        min={6}
                        max={48}
                        step={2}
                        value={threeDSettings.latheSegments ?? 24}
                        onChange={(e) =>
                          onPreviewSliderChange({
                            ...threeDSettings,
                            latheSegments: parseInt(e.target.value, 10),
                          })
                        }
                        onPointerUp={() => onFlushSliderCommit('3D Lathe Segments')}
                        onKeyUp={() => onFlushSliderCommit('3D Lathe Segments')}
                        onBlur={() => onFlushSliderCommit('3D Lathe Segments')}
                      />
                    </label>

                    <label className="three-slider-field">
                      <span className="three-control-label">
                        {t('three.latheAxisLabel')}{' '}
                        <strong className="tabular">
                          {(threeDSettings.latheAxisX ?? width * 0.5).toFixed(1)}
                        </strong>
                      </span>
                      <input
                        type="range"
                        data-testid="three-lathe-axis-slider"
                        min={0.5}
                        max={Math.max(1, width - 0.5)}
                        step={0.5}
                        value={threeDSettings.latheAxisX ?? width * 0.5}
                        onChange={(e) =>
                          onPreviewSliderChange({
                            ...threeDSettings,
                            latheAxisX: parseFloat(e.target.value),
                          })
                        }
                        onPointerUp={() => onFlushSliderCommit('3D Axis X')}
                        onKeyUp={() => onFlushSliderCommit('3D Axis X')}
                        onBlur={() => onFlushSliderCommit('3D Axis X')}
                      />
                    </label>
                  </>
                ) : null}
              </div>
            ) : null}

            {/* Character Part Pivot Offsets & Tilt */}
            {workflowMode === 'character' && selectedEntry && selectedCfg.role === 'part' ? (
              <div className="three-side-section">
                <div className="three-side-section-title">
                  {t('three.advancedPartTransformHeading')}
                </div>

                <label className="three-slider-field">
                  <span className="three-control-label">
                    {t('three.partOffsetXLabel')}{' '}
                    <strong className="tabular">{(selectedCfg.offsetX ?? 0).toFixed(1)}</strong>
                  </span>
                  <input
                    type="range"
                    data-testid={`three-part-offsetx-${selectedEntry.id}`}
                    min={-4}
                    max={4}
                    step={0.25}
                    value={selectedCfg.offsetX ?? 0}
                    onChange={(e) =>
                      onUpdateLayerRoleConfig(
                        selectedEntry.id,
                        { offsetX: parseFloat(e.target.value) },
                        true,
                      )
                    }
                    onPointerUp={() => onFlushSliderCommit('3D Part Offset X')}
                    onKeyUp={() => onFlushSliderCommit('3D Part Offset X')}
                    onBlur={() => onFlushSliderCommit('3D Part Offset X')}
                  />
                </label>

                <label className="three-slider-field">
                  <span className="three-control-label">
                    {t('three.partOffsetYLabel')}{' '}
                    <strong className="tabular">{(selectedCfg.offsetY ?? 0).toFixed(1)}</strong>
                  </span>
                  <input
                    type="range"
                    data-testid={`three-part-offsety-${selectedEntry.id}`}
                    min={-4}
                    max={4}
                    step={0.25}
                    value={selectedCfg.offsetY ?? 0}
                    onChange={(e) =>
                      onUpdateLayerRoleConfig(
                        selectedEntry.id,
                        { offsetY: parseFloat(e.target.value) },
                        true,
                      )
                    }
                    onPointerUp={() => onFlushSliderCommit('3D Part Offset Y')}
                    onKeyUp={() => onFlushSliderCommit('3D Part Offset Y')}
                    onBlur={() => onFlushSliderCommit('3D Part Offset Y')}
                  />
                </label>

                <label className="three-slider-field">
                  <span className="three-control-label">
                    {t('three.partTiltLabel')}{' '}
                    <strong className="tabular">{Math.round(selectedCfg.tiltDeg ?? 0)}°</strong>
                  </span>
                  <input
                    type="range"
                    data-testid={`three-part-tilt-${selectedEntry.id}`}
                    min={-45}
                    max={45}
                    step={1}
                    value={selectedCfg.tiltDeg ?? 0}
                    onChange={(e) =>
                      onUpdateLayerRoleConfig(
                        selectedEntry.id,
                        { tiltDeg: parseInt(e.target.value, 10) },
                        true,
                      )
                    }
                    onPointerUp={() => onFlushSliderCommit('3D Part Tilt')}
                    onKeyUp={() => onFlushSliderCommit('3D Part Tilt')}
                    onBlur={() => onFlushSliderCommit('3D Part Tilt')}
                  />
                </label>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  )
}
