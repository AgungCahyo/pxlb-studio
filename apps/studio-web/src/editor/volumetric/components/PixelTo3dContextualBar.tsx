import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  VOLUMETRIC_FACE_IDS,
  getVolumetricFaceResolution,
  type VolumetricColorConflictRule,
  type VolumetricFaceId,
  type VolumetricInteriorFillMode,
  type VolumetricProjectData,
  type VolumetricReconstructionAlgorithm,
} from '@pxlb/document'
import { getOppositeFaceId } from '@pxlb/volumetric'
import { usePopoverDismiss } from '../../components/usePopoverDismiss'
import { NumericInput } from '../../input/NumericInput'
import type { VolumetricMessageId } from '../../locale'
import { useStudioText } from '../../localeContext'
import {
  applyOnionSkinPreset,
  clampVolumetricOnionSkinOpacity,
  getOrderedReferenceFaceIds,
  getVolumetricReferenceColor,
  getVolumetricReferenceRelation,
  MAX_VOLUMETRIC_ONION_SKIN_OPACITY,
  MIN_VOLUMETRIC_ONION_SKIN_OPACITY,
  resolveOnionSkinPreset,
  type VolumetricOnionSkinSettings,
  type VolumetricReferenceRelation,
} from '../crossViewOverlay'
import {
  countPaintedPixelsInBuffer,
  type VolumetricFaceProvenance,
} from '../faceCanvasBridge'

export interface PixelTo3dContextualBarProps {
  readonly volumetric: VolumetricProjectData
  readonly activeFaceId: VolumetricFaceId
  readonly activeFaceProvenance: VolumetricFaceProvenance
  readonly activeFacePaintedCount: number
  readonly onionSkinSettings: VolumetricOnionSkinSettings
  readonly facePaintCounts?: Readonly<Record<VolumetricFaceId, number>> | undefined
  readonly onToggleFaceVisible: (faceId: VolumetricFaceId) => void
  readonly onToggleFaceMirror: (faceId: VolumetricFaceId) => void
  readonly onMaterializeFace: (faceId: VolumetricFaceId) => void
  readonly onClearFace: (faceId: VolumetricFaceId) => void
  readonly onChangeOnionSkinSettings: (next: VolumetricOnionSkinSettings) => void
  readonly onResetOnionSkinSettings: () => void
  readonly onUpdateReconstructionConfig: (patch: {
    readonly algorithm?: VolumetricReconstructionAlgorithm
    readonly interiorFill?: VolumetricInteriorFillMode
    readonly shellThickness?: number
    readonly mirrorOmittedFaces?: boolean
    readonly colorConflictRule?: VolumetricColorConflictRule
    readonly preserveTranslucent?: boolean
  }) => void
  readonly onReconstructNow: () => void
}

function relationLabelKey(relation: VolumetricReferenceRelation): VolumetricMessageId {
  switch (relation) {
    case 'opposite':
      return 'vol.onionRelation.opposite'
    case 'left':
      return 'vol.onionRelation.left'
    case 'right':
      return 'vol.onionRelation.right'
    case 'top':
      return 'vol.onionRelation.top'
    case 'bottom':
      return 'vol.onionRelation.bottom'
  }
}

export function PixelTo3dContextualBar({
  volumetric,
  activeFaceId,
  activeFaceProvenance,
  activeFacePaintedCount,
  onionSkinSettings,
  facePaintCounts,
  onToggleFaceVisible,
  onToggleFaceMirror,
  onMaterializeFace,
  onClearFace,
  onChangeOnionSkinSettings,
  onResetOnionSkinSettings,
  onUpdateReconstructionConfig,
  onReconstructNow,
}: PixelTo3dContextualBarProps) {
  const t = useStudioText()
  const [onionPopoverOpen, setOnionPopoverOpen] = useState(false)
  const onionBtnRef = useRef<HTMLButtonElement | null>(null)
  const onionPopoverRef = useRef<HTMLDivElement | null>(null)
  const [popoverPos, setPopoverPos] = useState<{
    readonly left: number
    readonly top: number
    readonly width: number
  } | null>(null)

  usePopoverDismiss({
    open: onionPopoverOpen,
    popoverRef: onionPopoverRef,
    triggerSelector: '[data-testid="vol-onion-settings-toggle"]',
    onClose: () => setOnionPopoverOpen(false),
  })

  useLayoutEffect(() => {
    if (!onionPopoverOpen) return
    const updatePosition = () => {
      const btn = onionBtnRef.current
      if (!btn || typeof window === 'undefined') return
      const rect = btn.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const popWidth = Math.min(284, Math.max(220, vw - 16))
      const left = Math.max(8, Math.min(rect.left, vw - popWidth - 8))
      const estHeight = 320
      const top = Math.max(8, Math.min(rect.top - estHeight - 6, vh - estHeight - 8))
      setPopoverPos({ left, top, width: popWidth })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [onionPopoverOpen])

  const activeFace = volumetric.faces[activeFaceId]
  const activeRes = getVolumetricFaceResolution(volumetric.dimensions, activeFaceId)
  const cfg = volumetric.reconstruction
  const syncStatus = volumetric.sync.status
  const oppositeFaceId = getOppositeFaceId(activeFaceId)
  const orderedRefs = getOrderedReferenceFaceIds(activeFaceId, volumetric.dimensions)
  const enabledRefCount = orderedRefs.filter(
    (id) => onionSkinSettings.visibleFaces[id] !== false,
  ).length
  const activePreset = resolveOnionSkinPreset(onionSkinSettings, activeFaceId)
  const opacityPct = Math.round(clampVolumetricOnionSkinOpacity(onionSkinSettings.opacity) * 100)

  const anyFacePainted = facePaintCounts
    ? VOLUMETRIC_FACE_IDS.some((id) => facePaintCounts[id] > 0)
    : activeFacePaintedCount > 0 ||
      VOLUMETRIC_FACE_IDS.some(
        (id) =>
          countPaintedPixelsInBuffer(volumetric.faces[id].buffer, cfg.alphaThreshold) > 0,
      )
  const hasReconstructedVoxels = Object.values(volumetric.voxelModel?.chunks ?? {}).some(
    (chunk) => chunk.nonEmptyCount > 0,
  )
  const isDisjointEmpty = syncStatus === 'in-sync' && !hasReconstructedVoxels && anyFacePainted

  const syncLabel = isDisjointEmpty
    ? t('vol.sync.disjointEmpty')
    : syncStatus === 'in-sync'
      ? t('vol.sync.inSync')
      : syncStatus === 'diverged'
        ? t('vol.sync.diverged')
        : syncStatus === '3d-ahead'
          ? t('vol.sync.threeDAhead')
          : syncStatus === '2d-ahead'
            ? t('vol.sync.twoDAhead')
            : t('vol.sync.cleanEmpty')

  const syncShortLabel = isDisjointEmpty
    ? t('vol.sync.disjointEmptyShort')
    : syncStatus === 'in-sync'
      ? t('vol.sync.inSyncShort')
      : syncStatus === 'diverged'
        ? t('vol.sync.divergedShort')
        : syncStatus === '3d-ahead'
          ? t('vol.sync.threeDAheadShort')
          : syncStatus === '2d-ahead'
            ? t('vol.sync.twoDAheadShort')
            : t('vol.sync.cleanEmptyShort')

  return (
    <div
      className="px3d-contextual-bar bevel-panel"
      data-testid="px3d-contextual-bar"
      role="region"
      aria-label={t('vol.reconstructionTitle')}
    >
      {/* Active face controls */}
      <div className="px3d-ctx-group">
        <span className="px3d-ctx-face-label tabular">
          {t(`vol.face.${activeFaceId}`)} ({activeRes.width}×{activeRes.height})
        </span>
        <button
          type="button"
          className={`mini-button ${activeFace.visible ? 'active' : ''}`}
          data-testid="vol-face-visible-toggle"
          title={t('vol.faceVisible')}
          aria-pressed={activeFace.visible}
          onClick={() => onToggleFaceVisible(activeFaceId)}
        >
          {t('vol.faceVisibleShort')}
        </button>
        <button
          type="button"
          className={`mini-button ${activeFace.mirrorOpposite ? 'active' : ''}`}
          data-testid="vol-face-mirror-toggle"
          title={t('vol.faceMirror')}
          aria-pressed={activeFace.mirrorOpposite}
          onClick={() => onToggleFaceMirror(activeFaceId)}
        >
          {t('vol.faceMirrorShort')}
        </button>
        <button
          type="button"
          className="mini-button"
          data-testid="px3d-face-materialize"
          disabled={activeFaceProvenance !== 'auto-mirrored'}
          onClick={() => onMaterializeFace(activeFaceId)}
        >
          {t('vol.materializeMirror')}
        </button>
        <button
          type="button"
          className="mini-button"
          data-testid="px3d-face-clear"
          disabled={activeFacePaintedCount === 0}
          onClick={() => onClearFace(activeFaceId)}
        >
          {t('vol.clearFace')}
        </button>
      </div>

      {/* Onion skin controls */}
      <div className="px3d-ctx-group">
        <button
          type="button"
          className={`mini-button ${onionSkinSettings.enabled ? 'active' : ''}`}
          data-testid="vol-face-ref-toggle"
          title={t('vol.crossViewRef')}
          aria-pressed={onionSkinSettings.enabled}
          onClick={() =>
            onChangeOnionSkinSettings({
              ...onionSkinSettings,
              enabled: !onionSkinSettings.enabled,
            })
          }
        >
          {t('vol.crossViewRefShort')}
        </button>
        <button
          type="button"
          className={`mini-button ${activePreset === 'off' ? 'active' : ''}`}
          data-testid="px3d-onion-preset-off"
          onClick={() =>
            onChangeOnionSkinSettings(applyOnionSkinPreset('off', activeFaceId, onionSkinSettings))
          }
        >
          {t('vol.onionPresetOff')}
        </button>
        <button
          type="button"
          className={`mini-button ${activePreset === 'adjacent' ? 'active' : ''}`}
          data-testid="px3d-onion-preset-adjacent"
          onClick={() =>
            onChangeOnionSkinSettings(
              applyOnionSkinPreset('adjacent', activeFaceId, onionSkinSettings),
            )
          }
        >
          {t('vol.onionPresetAdjacent')}
        </button>
        <button
          type="button"
          className={`mini-button ${activePreset === 'opposite' ? 'active' : ''}`}
          data-testid="px3d-onion-preset-opposite"
          onClick={() =>
            onChangeOnionSkinSettings(
              applyOnionSkinPreset('opposite', activeFaceId, onionSkinSettings),
            )
          }
        >
          {t('vol.onionPresetOpposite')}
        </button>
        <button
          type="button"
          className={`mini-button ${activePreset === 'all' ? 'active' : ''}`}
          data-testid="px3d-onion-preset-all"
          onClick={() =>
            onChangeOnionSkinSettings(applyOnionSkinPreset('all', activeFaceId, onionSkinSettings))
          }
        >
          {t('vol.onionPresetAll')}
        </button>
        <button
          ref={onionBtnRef}
          type="button"
          className={`mini-button ${onionPopoverOpen ? 'active' : ''}`}
          data-testid="vol-onion-settings-toggle"
          aria-expanded={onionPopoverOpen}
          aria-label={t('vol.onionSkinConfigure')}
          onClick={() => setOnionPopoverOpen((prev) => !prev)}
        >
          <span className="tabular">{enabledRefCount}/{orderedRefs.length}</span> ▾
        </button>
      </div>

      {/* Reconstruction controls */}
      <div className="px3d-ctx-group px3d-ctx-recon-group">
        <button
          type="button"
          className={`mini-button ${cfg.algorithm === 'visual-hull' ? 'active' : ''}`}
          data-testid="vol-alg-visual-hull"
          onClick={() => onUpdateReconstructionConfig({ algorithm: 'visual-hull' })}
        >
          {t('vol.alg.visualHull')}
        </button>
        <button
          type="button"
          className={`mini-button ${cfg.algorithm === 'carve-and-fill' ? 'active' : ''}`}
          data-testid="vol-alg-carve-and-fill"
          onClick={() => onUpdateReconstructionConfig({ algorithm: 'carve-and-fill' })}
        >
          {t('vol.alg.carveFill')}
        </button>

        <button
          type="button"
          className={`mini-button ${cfg.interiorFill === 'hollow' ? 'active' : ''}`}
          data-testid="vol-fill-hollow"
          onClick={() => onUpdateReconstructionConfig({ interiorFill: 'hollow' })}
        >
          {t('vol.fill.hollow')}
        </button>
        <button
          type="button"
          className={`mini-button ${cfg.interiorFill === 'solid' ? 'active' : ''}`}
          data-testid="vol-fill-solid"
          onClick={() => onUpdateReconstructionConfig({ interiorFill: 'solid' })}
        >
          {t('vol.fill.solid')}
        </button>
        <button
          type="button"
          className={`mini-button ${cfg.interiorFill === 'shell' ? 'active' : ''}`}
          data-testid="vol-fill-shell"
          onClick={() => onUpdateReconstructionConfig({ interiorFill: 'shell' })}
        >
          {t('vol.fill.shell')}
        </button>

        {cfg.interiorFill === 'shell' ? (
          <label className="px3d-inline-num">
            <span>{t('vol.shellThicknessLabel')}</span>
            <NumericInput
              data-testid="vol-shell-thickness"
              aria-label={t('vol.shellThicknessLabel')}
              min={1}
              max={16}
              value={cfg.shellThickness}
              onCommit={(val) => onUpdateReconstructionConfig({ shellThickness: val })}
            />
          </label>
        ) : null}

        <select
          className="px3d-compact-select"
          data-testid="vol-color-rule"
          aria-label={t('vol.colorRuleLabel')}
          value={cfg.colorConflictRule}
          onChange={(e) =>
            onUpdateReconstructionConfig({
              colorConflictRule: e.target.value as VolumetricColorConflictRule,
            })
          }
        >
          <option value="nearest-surface">{t('vol.colorRule.nearest')}</option>
          <option value="average-visible">{t('vol.colorRule.average')}</option>
          <option value="priority-axis">{t('vol.colorRule.priority')}</option>
          <option value="front-priority">{t('vol.colorRule.front')}</option>
        </select>

        <label className="px3d-inline-check" title={t('vol.mirrorOmitted')}>
          <input
            type="checkbox"
            data-testid="vol-mirror-omitted"
            aria-label={t('vol.mirrorOmitted')}
            checked={cfg.mirrorOmittedFaces}
            onChange={(e) =>
              onUpdateReconstructionConfig({ mirrorOmittedFaces: e.target.checked })
            }
          />
          <span>{t('vol.mirrorOmittedShort')}</span>
        </label>

        <label className="px3d-inline-check" title={t('vol.preserveTranslucent')}>
          <input
            type="checkbox"
            data-testid="vol-preserve-translucent"
            aria-label={t('vol.preserveTranslucent')}
            checked={cfg.preserveTranslucent}
            onChange={(e) =>
              onUpdateReconstructionConfig({ preserveTranslucent: e.target.checked })
            }
          />
          <span>{t('vol.preserveTranslucentShort')}</span>
        </label>

        <span
          className="px3d-sync-text tabular"
          data-testid="vol-sync-status"
          title={syncLabel}
          aria-label={syncLabel}
        >
          {syncShortLabel}
        </span>

        <button
          type="button"
          className="button button-accent px3d-reconstruct-btn"
          data-testid="volumetric-reconstruct-btn"
          title={t('vol.reconstructNow')}
          aria-label={t('vol.reconstructNow')}
          onClick={onReconstructNow}
        >
          {t('vol.reconstructShort')}
        </button>
      </div>

      {onionPopoverOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={onionPopoverRef}
              className="vol-onion-popover bevel-panel"
              data-testid="vol-onion-popover"
              role="dialog"
              aria-label={t('vol.onionSkinTitle')}
              style={
                popoverPos
                  ? {
                      left: `${popoverPos.left}px`,
                      top: `${popoverPos.top}px`,
                      width: `${popoverPos.width}px`,
                    }
                  : undefined
              }
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="vol-onion-popover-head">
                <strong>{t('vol.onionSkinTitle')}</strong>
                <button
                  type="button"
                  className="mini-button vol-onion-reset-btn"
                  data-testid="vol-onion-reset"
                  onClick={onResetOnionSkinSettings}
                >
                  {t('vol.onionSkinReset')}
                </button>
              </div>

              <label className="vol-onion-check-row">
                <input
                  type="checkbox"
                  data-testid="vol-onion-enabled"
                  checked={onionSkinSettings.enabled}
                  onChange={(e) =>
                    onChangeOnionSkinSettings({
                      ...onionSkinSettings,
                      enabled: e.target.checked,
                    })
                  }
                />
                <span>{t('vol.onionSkinEnable')}</span>
              </label>

              <div className="vol-onion-slider-row">
                <span>{t('vol.onionSkinOpacity')}</span>
                <input
                  type="range"
                  data-testid="vol-onion-opacity"
                  aria-label={t('vol.onionSkinOpacity')}
                  min={Math.round(MIN_VOLUMETRIC_ONION_SKIN_OPACITY * 100)}
                  max={Math.round(MAX_VOLUMETRIC_ONION_SKIN_OPACITY * 100)}
                  step={5}
                  value={opacityPct}
                  onChange={(e) =>
                    onChangeOnionSkinSettings({
                      ...onionSkinSettings,
                      opacity: clampVolumetricOnionSkinOpacity(Number(e.target.value) / 100),
                    })
                  }
                />
                <NumericInput
                  min={Math.round(MIN_VOLUMETRIC_ONION_SKIN_OPACITY * 100)}
                  max={Math.round(MAX_VOLUMETRIC_ONION_SKIN_OPACITY * 100)}
                  step={5}
                  unit="%"
                  data-testid="vol-onion-opacity-num"
                  aria-label={t('vol.onionSkinOpacity')}
                  value={opacityPct}
                  onCommit={(val) =>
                    onChangeOnionSkinSettings({
                      ...onionSkinSettings,
                      opacity: clampVolumetricOnionSkinOpacity(val / 100),
                    })
                  }
                />
                <span className="tabular vol-onion-slider-val" data-testid="vol-onion-opacity-value">
                  {opacityPct}%
                </span>
              </div>

              <label className="vol-onion-check-row">
                <input
                  type="checkbox"
                  data-testid="vol-onion-guides"
                  checked={onionSkinSettings.showAlignmentGuides}
                  onChange={(e) =>
                    onChangeOnionSkinSettings({
                      ...onionSkinSettings,
                      showAlignmentGuides: e.target.checked,
                    })
                  }
                />
                <span>{t('vol.onionSkinGuides')}</span>
              </label>

              <div className="vol-onion-refs-section">
                <div className="vol-onion-refs-head">
                  <span className="vol-onion-refs-heading">{t('vol.onionSkinRefsHeading')}</span>
                  <div className="vol-onion-preset-row">
                    <button
                      type="button"
                      className="mini-button vol-onion-preset-btn"
                      data-testid="vol-onion-preset-all"
                      onClick={() =>
                        onChangeOnionSkinSettings(
                          applyOnionSkinPreset('all', activeFaceId, onionSkinSettings),
                        )
                      }
                    >
                      {t('vol.onionPresetAll')}
                    </button>
                    <button
                      type="button"
                      className="mini-button vol-onion-preset-btn"
                      data-testid="vol-onion-preset-opposite"
                      onClick={() =>
                        onChangeOnionSkinSettings(
                          applyOnionSkinPreset('opposite', activeFaceId, onionSkinSettings),
                        )
                      }
                    >
                      {t('vol.onionPresetOpposite')}
                    </button>
                    <button
                      type="button"
                      className="mini-button vol-onion-preset-btn"
                      data-testid="vol-onion-preset-none"
                      onClick={() =>
                        onChangeOnionSkinSettings({
                          ...onionSkinSettings,
                          visibleFaces: {
                            front: false,
                            back: false,
                            right: false,
                            left: false,
                            top: false,
                            bottom: false,
                          },
                        })
                      }
                    >
                      {t('vol.onionPresetNone')}
                    </button>
                  </div>
                </div>
                <div className="vol-onion-refs-list">
                  {orderedRefs.map((refFaceId) => {
                    const relation = getVolumetricReferenceRelation(
                      activeFaceId,
                      refFaceId,
                      volumetric.dimensions,
                    )
                    const checked = onionSkinSettings.visibleFaces[refFaceId] !== false
                    const refColor = getVolumetricReferenceColor(refFaceId)
                    const count = facePaintCounts?.[refFaceId] ?? 0
                    return (
                      <label key={refFaceId} className="vol-onion-ref-item">
                        <input
                          type="checkbox"
                          data-testid={`vol-onion-face-${refFaceId}`}
                          checked={checked}
                          onChange={(e) =>
                            onChangeOnionSkinSettings({
                              ...onionSkinSettings,
                              visibleFaces: {
                                ...onionSkinSettings.visibleFaces,
                                [refFaceId]: e.target.checked,
                              },
                            })
                          }
                        />
                        <span
                          className="vol-onion-ref-swatch"
                          style={{ backgroundColor: refColor }}
                          aria-hidden="true"
                        />
                        <span className="vol-onion-ref-name">{t(`vol.face.${refFaceId}`)}</span>
                        {relation !== null ? (
                          <span className="vol-onion-ref-relation">
                            {t(relationLabelKey(relation))}
                            {refFaceId === oppositeFaceId ? ' ★' : ''}
                            {count > 0 ? ` · ${count}` : ''}
                          </span>
                        ) : null}
                      </label>
                    )
                  })}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
