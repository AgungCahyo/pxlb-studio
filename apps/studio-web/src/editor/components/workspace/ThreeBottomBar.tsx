import type {
  BevelSettings,
  Project3DSettings,
  ThreeDGeneratorKind,
  ThreeDInflateCurve,
  ThreeDMaterialFinish,
  ThreeDWorkflowMode,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'

const THREE_WORKFLOWS: readonly ThreeDWorkflowMode[] = ['object', 'character']
const THREE_GENERATORS: readonly ThreeDGeneratorKind[] = [
  'extruded',
  'inflate',
  'lathe',
  'voxels',
  'layered',
]
const INFLATE_CURVES: readonly ThreeDInflateCurve[] = ['sphere', 'pillow', 'dome']
const THREE_FINISHES: readonly ThreeDMaterialFinish[] = ['matte', 'satin', 'gloss', 'metallic']

export interface ThreeBottomBarProps {
  readonly threeDSettings: Project3DSettings
  readonly workflowMode: ThreeDWorkflowMode
  readonly effectiveGenerator: ThreeDGeneratorKind
  readonly activeBevel: BevelSettings
  readonly supportsBevel: boolean
  readonly width: number
  readonly symmetryAxisX: number | null
  readonly hasLayers: boolean
  readonly frameCount: number
  readonly safeFrameIndex: number
  readonly playingFrames: boolean
  readonly sidePanelOpen: boolean
  readonly rolesOpen: boolean
  readonly advancedOpen: boolean
  readonly onCommitChange: (next: Project3DSettings, label?: string) => void
  readonly onPreviewSliderChange: (next: Project3DSettings) => void
  readonly onFlushSliderCommit: (label?: string) => void
  readonly onSelectWorkflow: (wf: ThreeDWorkflowMode) => void
  readonly onSelectGenerator: (g: ThreeDGeneratorKind) => void
  readonly onSelectFinish: (finish: ThreeDMaterialFinish) => void
  readonly onToggleBevel: (enabled: boolean) => void
  readonly onTogglePlayingFrames: () => void
  readonly onToggleParts: () => void
  readonly onToggleAdvanced: () => void
  readonly isVolumetric?: boolean
  readonly onEnableVolumetric?: () => void
}

export function ThreeBottomBar({
  threeDSettings,
  workflowMode,
  effectiveGenerator,
  activeBevel,
  supportsBevel,
  width,
  symmetryAxisX,
  hasLayers,
  frameCount,
  safeFrameIndex,
  playingFrames,
  sidePanelOpen,
  rolesOpen,
  advancedOpen,
  onCommitChange,
  onPreviewSliderChange,
  onFlushSliderCommit,
  onSelectWorkflow,
  onSelectGenerator,
  onSelectFinish,
  onToggleBevel,
  onTogglePlayingFrames,
  onToggleParts,
  onToggleAdvanced,
  isVolumetric = false,
  onEnableVolumetric,
}: ThreeBottomBarProps) {
  const t = useStudioText()

  const partsActive = sidePanelOpen && (workflowMode === 'character' || rolesOpen)
  const advancedActive = sidePanelOpen && advancedOpen

  return (
    <div className="three-bottom-bar bevel-panel" data-testid="three-control-dock">
      {/* Row 1: Workflow + Core 3D Form + Single Contextual Parameter (classic single-image 3D only) */}
      {!isVolumetric ? (
        <div className="three-bottom-row">
        <div className="three-control-group">
          <span className="three-control-label">{t('three.workflowLabel')}</span>
          <div className="three-segmented three-workflow-bar">
            {THREE_WORKFLOWS.map((wf) => (
              <button
                key={wf}
                type="button"
                data-testid={`three-workflow-${wf}`}
                className={`mini-button ${workflowMode === wf ? 'active' : ''}`}
                onClick={() => onSelectWorkflow(wf)}
              >
                {wf === 'object' ? t('three.workflow.object') : t('three.workflow.character')}
              </button>
            ))}
          </div>
        </div>

        <div className="three-control-group">
          <span className="three-control-label">
            {workflowMode === 'character' ? t('three.baseStyleLabel') : t('three.modeLabel')}
          </span>
          <div className="three-segmented">
            {THREE_GENERATORS.map((g) => (
              <button
                key={g}
                type="button"
                data-testid={`three-mode-${g}`}
                className={`mini-button ${effectiveGenerator === g ? 'active' : ''}`}
                onClick={() => onSelectGenerator(g)}
              >
                {g === 'extruded'
                  ? t('three.mode.extruded')
                  : g === 'inflate'
                    ? t('three.mode.inflate')
                    : g === 'lathe'
                      ? t('three.mode.lathe')
                      : g === 'layered'
                        ? t('three.mode.layered')
                        : t('three.mode.voxels')}
              </button>
            ))}
          </div>
        </div>

        <label className="three-slider-group">
          <span className="three-control-label">
            {t('three.depthLabel')}{' '}
            <strong className="tabular">{threeDSettings.extrusionDepth.toFixed(1)}×</strong>
          </span>
          <input
            type="range"
            data-testid="three-depth-slider"
            min={0.2}
            max={6.0}
            step={0.1}
            value={threeDSettings.extrusionDepth}
            onChange={(e) =>
              onPreviewSliderChange({
                ...threeDSettings,
                extrusionDepth: parseFloat(e.target.value),
              })
            }
            onPointerUp={() => onFlushSliderCommit('3D Depth')}
            onKeyUp={() => onFlushSliderCommit('3D Depth')}
            onBlur={() => onFlushSliderCommit('3D Depth')}
          />
        </label>

        {effectiveGenerator === 'layered' ? (
          <label className="three-slider-group">
            <span className="three-control-label">
              {t('three.layerSpacingLabel')}{' '}
              <strong className="tabular">{threeDSettings.layerSpacing.toFixed(1)}×</strong>
            </span>
            <input
              type="range"
              data-testid="three-layer-spacing-slider"
              min={0.1}
              max={3.0}
              step={0.1}
              value={threeDSettings.layerSpacing}
              onChange={(e) =>
                onPreviewSliderChange({
                  ...threeDSettings,
                  layerSpacing: parseFloat(e.target.value),
                })
              }
              onPointerUp={() => onFlushSliderCommit('3D Layer Spacing')}
              onKeyUp={() => onFlushSliderCommit('3D Layer Spacing')}
              onBlur={() => onFlushSliderCommit('3D Layer Spacing')}
            />
          </label>
        ) : null}

        {effectiveGenerator === 'inflate' ? (
          <div className="three-control-group">
            <span className="three-control-label">{t('three.inflateCurveLabel')}</span>
            <div className="three-segmented">
              {INFLATE_CURVES.map((curve) => (
                <button
                  key={curve}
                  type="button"
                  data-testid={`three-inflate-curve-${curve}`}
                  className={`mini-button ${(threeDSettings.inflateCurve ?? 'sphere') === curve ? 'active' : ''}`}
                  onClick={() =>
                    onCommitChange(
                      { ...threeDSettings, inflateCurve: curve },
                      `3D Inflate Curve: ${curve}`,
                    )
                  }
                >
                  {curve === 'sphere'
                    ? t('three.inflateCurve.sphere')
                    : curve === 'pillow'
                      ? t('three.inflateCurve.pillow')
                      : t('three.inflateCurve.dome')}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {effectiveGenerator === 'lathe' ? (
          <div className="three-segmented">
            <button
              type="button"
              className={`mini-button ${threeDSettings.latheAxisX === null || threeDSettings.latheAxisX === undefined ? 'active' : ''}`}
              data-testid="three-lathe-axis-center"
              onClick={() =>
                onCommitChange({ ...threeDSettings, latheAxisX: null }, '3D Lathe Axis')
              }
            >
              {t('three.latheAxisCenter')}
            </button>
            {symmetryAxisX !== null ? (
              <button
                type="button"
                className="mini-button"
                data-testid="three-lathe-axis-mirror"
                onClick={() =>
                  onCommitChange(
                    {
                      ...threeDSettings,
                      latheAxisX: Math.max(0.5, Math.min(width - 0.5, symmetryAxisX)),
                    },
                    '3D Mirror Axis',
                  )
                }
              >
                {t('three.latheAxisMirror')}
              </button>
            ) : null}
          </div>
        ) : null}
        </div>
      ) : null}

      {/* Row 2: Material Finish + Essential Toggles + Animation + Progressive Disclosure Triggers */}
      <div className="three-bottom-row three-bottom-row-secondary">
        <div className="three-control-group">
          <span className="three-control-label">{t('three.finishLabel')}</span>
          <div className="three-segmented">
            {THREE_FINISHES.map((finish) => (
              <button
                key={finish}
                type="button"
                data-testid={`three-finish-${finish}`}
                className={`mini-button ${threeDSettings.finish === finish ? 'active' : ''}`}
                onClick={() => onSelectFinish(finish)}
              >
                {finish === 'matte'
                  ? t('three.finish.matte')
                  : finish === 'satin'
                    ? t('three.finish.satin')
                    : finish === 'gloss'
                      ? t('three.finish.gloss')
                      : t('three.finish.metallic')}
              </button>
            ))}
          </div>
        </div>

        {!isVolumetric ? (
          <div className="three-check-group">
            {supportsBevel ? (
              <label className="three-check-label">
                <input
                  type="checkbox"
                  data-testid="three-bevel-toggle"
                  checked={threeDSettings.bevel && activeBevel.enabled}
                  onChange={(e) => onToggleBevel(e.target.checked)}
                />
                <span>{t('three.bevel')}</span>
              </label>
            ) : null}

            <label className="three-check-label">
              <input
                type="checkbox"
                data-testid="three-exclude-base-toggle"
                checked={Boolean(threeDSettings.excludePaperBackground)}
                onChange={(e) =>
                  onCommitChange(
                    {
                      ...threeDSettings,
                      excludePaperBackground: e.target.checked,
                    },
                    '3D Hide Base',
                  )
                }
              />
              <span>{t('three.excludeBase')}</span>
            </label>
          </div>
        ) : null}

        <div className="three-bottom-actions">
          {!isVolumetric && frameCount > 1 ? (
            <div className="three-playback-inline">
              <button
                type="button"
                className={`mini-button ${playingFrames ? 'active' : ''}`}
                data-testid="three-play-frames"
                onClick={onTogglePlayingFrames}
              >
                <Icon name={playingFrames ? 'pause' : 'play'} />
                <span>{playingFrames ? t('three.pauseFrames') : t('three.playFrames')}</span>
              </button>
              <span className="three-control-label tabular">
                {t('three.frameCounter', {
                  current: safeFrameIndex + 1,
                  total: frameCount,
                })}
              </span>
            </div>
          ) : null}

          {!isVolumetric && workflowMode === 'object' && hasLayers ? (
            <button
              type="button"
              data-testid="three-roles-toggle"
              aria-expanded={partsActive}
              className={`mini-button ${partsActive || Boolean(threeDSettings.layerRoles) ? 'active' : ''}`}
              onClick={onToggleParts}
            >
              <Icon name="tiles" />
              <span>{t('three.rolesToggle')}</span>
            </button>
          ) : null}

          {!isVolumetric && onEnableVolumetric ? (
            <button
              type="button"
              data-testid="three-enable-volumetric-btn"
              className="mini-button"
              onClick={onEnableVolumetric}
            >
              <Icon name="tiles" />
              <span>{t('vol.modeLabel')}</span>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="three-advanced-toggle"
            aria-expanded={advancedActive}
            className={`mini-button ${advancedActive ? 'active' : ''}`}
            onClick={onToggleAdvanced}
          >
            <Icon name="sliders" />
            <span>{t('three.advancedToggle')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
