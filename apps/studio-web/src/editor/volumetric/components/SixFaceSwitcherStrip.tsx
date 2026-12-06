import {
  VOLUMETRIC_FACE_IDS,
  getVolumetricFaceResolution,
  type VolumetricFaceId,
  type VolumetricProjectData,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { countVolumetricFacePaintedPixels } from '../crossViewOverlay'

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
  readonly activeView: '2d' | '3d' | 'split'
  readonly isMobileWorkspace: boolean
  readonly showCrossViewRef?: boolean | undefined
  readonly facePaintCounts?: Readonly<Record<VolumetricFaceId, number>> | undefined
  readonly onSelectFace: (faceId: VolumetricFaceId) => void
  readonly onToggleFaceVisible: (faceId: VolumetricFaceId) => void
  readonly onToggleFaceMirror: (faceId: VolumetricFaceId) => void
  readonly onToggleCrossViewRef?: (() => void) | undefined
  readonly onToggleViewMode?: ((view: '2d' | '3d' | 'split') => void) | undefined
  readonly onReconstructNow?: (() => void) | undefined
}

export function SixFaceSwitcherStrip({
  volumetric,
  activeFaceId,
  activeView,
  isMobileWorkspace,
  showCrossViewRef = false,
  facePaintCounts,
  onSelectFace,
  onToggleFaceVisible,
  onToggleFaceMirror,
  onToggleCrossViewRef,
  onToggleViewMode,
  onReconstructNow,
}: SixFaceSwitcherStripProps) {
  const t = useStudioText()
  const activeFace = volumetric.faces[activeFaceId]
  const needsReconstruct =
    volumetric.sync.status === '2d-ahead' || volumetric.sync.status === 'diverged'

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
        {onToggleCrossViewRef ? (
          <button
            type="button"
            className={`mini-button vol-face-action-btn ${showCrossViewRef ? 'active' : ''}`}
            data-testid="vol-face-ref-toggle"
            aria-pressed={showCrossViewRef}
            title={t('vol.crossViewRef')}
            aria-label={t('vol.crossViewRef')}
            onClick={onToggleCrossViewRef}
          >
            <Icon name="onion" />
            <span className="vol-action-label-hide-sm">{t('vol.crossViewRefShort')}</span>
          </button>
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
    </div>
  )
}
