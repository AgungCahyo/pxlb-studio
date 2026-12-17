import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  VOLUMETRIC_FACE_IDS,
  getVolumetricFaceResolution,
  type VolumetricFaceId,
  type VolumetricProjectData,
} from '@pxlb/document'
import { getOppositeFaceId } from '@pxlb/volumetric'
import { usePopoverDismiss } from '../../components/usePopoverDismiss'
import { Icon } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'
import {
  MAX_VOLUMETRIC_ONION_SKIN_OPACITY,
  MIN_VOLUMETRIC_ONION_SKIN_OPACITY,
  clampVolumetricOnionSkinOpacity,
  countVolumetricFacePaintedPixels,
  createDefaultVolumetricOnionSkinSettings,
  getOrderedReferenceFaceIds,
  getVolumetricReferenceColor,
  getVolumetricReferenceRelation,
  type VolumetricOnionSkinSettings,
  type VolumetricReferenceRelation,
} from '../crossViewOverlay'

const FACE_AXIS_LABEL: Record<VolumetricFaceId, string> = {
  front: '+Z',
  back: '-Z',
  right: '+X',
  left: '-X',
  top: '+Y',
  bottom: '-Y',
}

export interface SixFaceSwitcherStripProps {
  readonly volumetric: VolumetricProjectData
  readonly activeFaceId: VolumetricFaceId
  readonly activeView: '2d' | '3d'
  readonly isMobileWorkspace: boolean
  readonly onionSkinSettings?: VolumetricOnionSkinSettings | undefined
  readonly facePaintCounts?: Readonly<Record<VolumetricFaceId, number>> | undefined
  readonly onSelectFace: (faceId: VolumetricFaceId) => void
  readonly onToggleFaceVisible: (faceId: VolumetricFaceId) => void
  readonly onToggleFaceMirror: (faceId: VolumetricFaceId) => void
  readonly onChangeOnionSkinSettings?: ((next: VolumetricOnionSkinSettings) => void) | undefined
  readonly onResetOnionSkinSettings?: (() => void) | undefined
  readonly onToggleViewMode?: ((view: '2d' | '3d') => void) | undefined
  readonly onReconstructNow?: (() => void) | undefined
}

export function SixFaceSwitcherStrip({
  volumetric,
  activeFaceId,
  activeView,
  isMobileWorkspace,
  onionSkinSettings = createDefaultVolumetricOnionSkinSettings(),
  facePaintCounts,
  onSelectFace,
  onToggleFaceVisible,
  onToggleFaceMirror,
  onChangeOnionSkinSettings,
  onResetOnionSkinSettings,
  onToggleViewMode,
  onReconstructNow,
}: SixFaceSwitcherStripProps) {
  const t = useStudioText()
  const activeFace = volumetric.faces[activeFaceId]
  const needsReconstruct =
    volumetric.sync.status === '2d-ahead' || volumetric.sync.status === 'diverged'

  const [onionPopoverOpen, setOnionPopoverOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState<{
    readonly top: number
    readonly left: number
    readonly width: number
  } | null>(null)
  const onionTriggerRef = useRef<HTMLButtonElement | null>(null)
  const onionPopoverRef = useRef<HTMLDivElement | null>(null)

  usePopoverDismiss({
    open: onionPopoverOpen,
    popoverRef: onionPopoverRef,
    triggerSelector: '[data-testid="vol-onion-settings-toggle"]',
    onClose: () => setOnionPopoverOpen(false),
  })

  useEffect(() => {
    if (!onionPopoverOpen) return
    function placePopover(): void {
      const trigger = onionTriggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const width = Math.min(264, window.innerWidth - 16)
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
      const estimatedH = 310
      const belowTop = rect.bottom + 6
      const top =
        belowTop + estimatedH <= window.innerHeight - 8
          ? belowTop
          : Math.max(8, window.innerHeight - estimatedH - 8)
      setPopoverPos({ top, left, width })
    }
    placePopover()
    window.addEventListener('resize', placePopover)
    return () => window.removeEventListener('resize', placePopover)
  }, [onionPopoverOpen])

  const faceLabel = (faceId: VolumetricFaceId): string => {
    switch (faceId) {
      case 'front':
        return t('vol.face.front')
      case 'back':
        return t('vol.face.back')
      case 'right':
        return t('vol.face.right')
      case 'left':
        return t('vol.face.left')
      case 'top':
        return t('vol.face.top')
      case 'bottom':
        return t('vol.face.bottom')
    }
  }

  const relationLabel = (relation: VolumetricReferenceRelation): string => {
    switch (relation) {
      case 'opposite':
        return t('vol.onionRelation.opposite')
      case 'top':
        return t('vol.onionRelation.top')
      case 'bottom':
        return t('vol.onionRelation.bottom')
      case 'left':
        return t('vol.onionRelation.left')
      case 'right':
        return t('vol.onionRelation.right')
    }
  }

  const orderedRefFaces = getOrderedReferenceFaceIds(activeFaceId, volumetric.dimensions)
  const enabledRefCount = orderedRefFaces.filter(
    (id) => onionSkinSettings.visibleFaces[id] !== false,
  ).length
  const opacityPct = Math.round(clampVolumetricOnionSkinOpacity(onionSkinSettings.opacity) * 100)

  return (
    <div
      className={`vol-face-strip bevel-panel ${isMobileWorkspace ? 'is-mobile' : ''}`}
      data-testid="volumetric-face-strip"
      role="region"
      aria-label={t('vol.faceBarAria')}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="vol-face-tabs" role="tablist" aria-label={t('vol.faceBarAria')}>
        {VOLUMETRIC_FACE_IDS.map((faceId) => {
          const face = volumetric.faces[faceId]
          const res = getVolumetricFaceResolution(volumetric.dimensions, faceId)
          const selected = faceId === activeFaceId
          const paintedCount =
            facePaintCounts?.[faceId] ??
            countVolumetricFacePaintedPixels(face.buffer, volumetric.reconstruction.alphaThreshold)
          const hasPaint = paintedCount > 0
          return (
            <button
              key={faceId}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`vol-face-tab-${faceId}`}
              className={`vol-face-tab ${selected ? 'active' : ''} ${hasPaint ? 'has-paint' : ''} ${!face.visible ? 'is-hidden-face' : ''}`}
              onClick={() => onSelectFace(faceId)}
            >
              <span className="vol-face-tab-head">
                <span className="vol-face-tab-name">{faceLabel(faceId)}</span>
                {hasPaint ? (
                  <span
                    className="vol-face-tab-dot"
                    style={{ background: getVolumetricReferenceColor(faceId) }}
                    aria-label={t('vol.paintedCountAria', { count: paintedCount })}
                    title={t('vol.paintedCountAria', { count: paintedCount })}
                  />
                ) : null}
              </span>
              <span className="vol-face-tab-meta tabular">
                {FACE_AXIS_LABEL[faceId]} · {res.width}×{res.height}
              </span>
            </button>
          )
        })}
      </div>

      <div className="vol-face-actions">
        {onChangeOnionSkinSettings ? (
          <div className="vol-onion-control-group">
            <button
              type="button"
              className={`mini-button vol-face-action-btn ${onionSkinSettings.enabled ? 'active' : ''}`}
              data-testid="vol-face-ref-toggle"
              aria-pressed={onionSkinSettings.enabled}
              title={t('vol.crossViewRef')}
              aria-label={t('vol.crossViewRef')}
              onClick={() =>
                onChangeOnionSkinSettings({
                  ...onionSkinSettings,
                  enabled: !onionSkinSettings.enabled,
                })
              }
            >
              <Icon name="onion" />
              <span className="vol-action-label-hide-sm">{t('vol.crossViewRefShort')}</span>
            </button>
            <button
              ref={onionTriggerRef}
              type="button"
              className={`mini-button vol-face-action-btn vol-onion-options-btn ${onionPopoverOpen ? 'active' : ''}`}
              data-testid="vol-onion-settings-toggle"
              aria-expanded={onionPopoverOpen}
              aria-haspopup="dialog"
              title={t('vol.onionSkinConfigure')}
              aria-label={t('vol.onionSkinConfigure')}
              onClick={() => setOnionPopoverOpen((open) => !open)}
            >
              <Icon name="sliders" />
              <span className="vol-onion-count tabular">
                {enabledRefCount}/{orderedRefFaces.length}
              </span>
            </button>
          </div>
        ) : null}

        <button
          type="button"
          className={`mini-button vol-face-action-btn ${activeFace.visible ? 'active' : ''}`}
          data-testid="vol-face-visible-toggle"
          aria-pressed={activeFace.visible}
          title={t('vol.faceVisible')}
          aria-label={t('vol.faceVisible')}
          onClick={() => onToggleFaceVisible(activeFaceId)}
        >
          <Icon name={activeFace.visible ? 'eye' : 'eye-off'} />
        </button>

        <button
          type="button"
          className={`mini-button vol-face-action-btn ${activeFace.mirrorOpposite ? 'active' : ''}`}
          data-testid="vol-face-mirror-toggle"
          aria-pressed={activeFace.mirrorOpposite}
          title={t('vol.faceMirror')}
          aria-label={t('vol.faceMirror')}
          onClick={() => onToggleFaceMirror(activeFaceId)}
        >
          <Icon name="mirror" />
        </button>

        {needsReconstruct && onReconstructNow ? (
          <button
            type="button"
            className="mini-button button-accent vol-face-action-btn"
            data-testid="vol-strip-reconstruct"
            title={t('vol.reconstructNow')}
            onClick={onReconstructNow}
          >
            <Icon name="sync" />
            <span className="vol-action-label-hide-sm">{t('vol.reconstructNow')}</span>
          </button>
        ) : null}

        {isMobileWorkspace && onToggleViewMode ? (
          <button
            type="button"
            className="mini-button button-accent vol-face-action-btn"
            data-testid="vol-mobile-view-switch"
            onClick={() => onToggleViewMode(activeView === '3d' ? '2d' : '3d')}
          >
            <span>{activeView === '3d' ? t('vol.switchTo2dFaces') : t('vol.switchTo3d')}</span>
          </button>
        ) : null}
      </div>

      {onionPopoverOpen && onChangeOnionSkinSettings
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
                      top: popoverPos.top,
                      left: popoverPos.left,
                      width: popoverPos.width,
                    }
                  : undefined
              }
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <div className="vol-onion-popover-head">
                <strong>
                  {t('vol.onionSkinTitle')} · {faceLabel(activeFaceId)}
                </strong>
                <button
                  type="button"
                  className="mini-button vol-onion-reset-btn"
                  data-testid="vol-onion-reset"
                  onClick={() => {
                    if (onResetOnionSkinSettings) {
                      onResetOnionSkinSettings()
                    } else {
                      onChangeOnionSkinSettings(createDefaultVolumetricOnionSkinSettings())
                    }
                  }}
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
                <span className="vol-onion-slider-label">{t('vol.onionSkinOpacity')}</span>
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
                <span className="vol-onion-slider-val tabular" data-testid="vol-onion-opacity-value">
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
                        onChangeOnionSkinSettings({
                          ...onionSkinSettings,
                          visibleFaces: {
                            front: true,
                            back: true,
                            right: true,
                            left: true,
                            top: true,
                            bottom: true,
                          },
                        })
                      }
                    >
                      {t('vol.onionPresetAll')}
                    </button>
                    <button
                      type="button"
                      className="mini-button vol-onion-preset-btn"
                      data-testid="vol-onion-preset-opposite"
                      onClick={() => {
                        const oppId = getOppositeFaceId(activeFaceId)
                        onChangeOnionSkinSettings({
                          ...onionSkinSettings,
                          visibleFaces: {
                            front: oppId === 'front',
                            back: oppId === 'back',
                            right: oppId === 'right',
                            left: oppId === 'left',
                            top: oppId === 'top',
                            bottom: oppId === 'bottom',
                          },
                        })
                      }}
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
                  {orderedRefFaces.map((refFaceId) => {
                    const checked = onionSkinSettings.visibleFaces[refFaceId] !== false
                    const refColor = getVolumetricReferenceColor(refFaceId)
                    const relation = getVolumetricReferenceRelation(
                      activeFaceId,
                      refFaceId,
                      volumetric.dimensions,
                    )
                    const paintCount =
                      facePaintCounts?.[refFaceId] ??
                      countVolumetricFacePaintedPixels(
                        volumetric.faces[refFaceId].buffer,
                        volumetric.reconstruction.alphaThreshold,
                      )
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
                          style={{ background: refColor }}
                          aria-hidden="true"
                        />
                        <span className="vol-onion-ref-name">{faceLabel(refFaceId)}</span>
                        {relation ? (
                          <span className="vol-onion-ref-relation">{relationLabel(relation)}</span>
                        ) : null}
                        {paintCount > 0 ? (
                          <span
                            className="vol-face-tab-dot"
                            style={{ background: refColor }}
                            title={t('vol.paintedCountAria', { count: paintCount })}
                          />
                        ) : null}
                      </label>
                    )
                  })}
                </div>
              </div>
            </div>,
            onionTriggerRef.current?.closest('.studio') ??
              document.querySelector('.studio') ??
              document.body,
          )
        : null}
    </div>
  )
}
