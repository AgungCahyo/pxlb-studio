import { useEffect, useRef } from 'react'
import {
  MAX_VOLUMETRIC_SIZE,
  MIN_VOLUMETRIC_SIZE,
  getVolumetricFaceResolution,
  type Palette,
  type VolumetricFaceId,
  type VolumetricProjectData,
} from '@pxlb/document'
import { getVolumetricReferenceColor } from '../crossViewOverlay'
import {
  extractVolumetricFacePreviewRgba,
  type VolumetricFaceProvenance,
} from '../faceCanvasBridge'
import { NumericInput } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'

const PANEL_FACE_ORDER: readonly VolumetricFaceId[] = [
  'front',
  'back',
  'left',
  'right',
  'top',
  'bottom',
]

const FACE_AXIS_LABELS: Readonly<Record<VolumetricFaceId, string>> = {
  front: '+Z',
  back: '-Z',
  right: '+X',
  left: '-X',
  top: '+Y',
  bottom: '-Y',
}

interface FaceThumbnailProps {
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
}

function FaceThumbnailCanvas({ rgba, width, height }: FaceThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const safeW = Math.max(1, width)
    const safeH = Math.max(1, height)
    if (canvas.width !== safeW) canvas.width = safeW
    if (canvas.height !== safeH) canvas.height = safeH
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, safeW, safeH)
    if (rgba.length === safeW * safeH * 4) {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), safeW, safeH), 0, 0)
    }
  }, [rgba, width, height])

  return (
    <canvas
      ref={canvasRef}
      className="px3d-face-thumb-canvas"
      width={Math.max(1, width)}
      height={Math.max(1, height)}
      aria-hidden="true"
    />
  )
}

function provenanceLabelKey(
  provenance: VolumetricFaceProvenance,
): 'vol.provenance.drawn' | 'vol.provenance.autoMirrored' | 'vol.provenance.empty' {
  if (provenance === 'drawn') return 'vol.provenance.drawn'
  if (provenance === 'auto-mirrored') return 'vol.provenance.autoMirrored'
  return 'vol.provenance.empty'
}

export interface PixelTo3dCanvasesPanelProps {
  readonly volumetric: VolumetricProjectData
  readonly palette: Palette
  readonly activeFaceId: VolumetricFaceId
  readonly onSelectFace: (faceId: VolumetricFaceId) => void
  readonly onResizeDimensions: (width: number, height: number, depth: number) => void
}

export function PixelTo3dCanvasesPanel({
  volumetric,
  palette,
  activeFaceId,
  onSelectFace,
  onResizeDimensions,
}: PixelTo3dCanvasesPanelProps) {
  const t = useStudioText()
  const { width, height, depth } = volumetric.dimensions

  const netCells: readonly {
    readonly faceId: VolumetricFaceId
    readonly x: number
    readonly y: number
    readonly shortLabel: string
  }[] = [
    { faceId: 'top', x: 34, y: 4, shortLabel: t('vol.faceShort.top') },
    { faceId: 'left', x: 4, y: 34, shortLabel: t('vol.faceShort.left') },
    { faceId: 'front', x: 34, y: 34, shortLabel: t('vol.faceShort.front') },
    { faceId: 'right', x: 64, y: 34, shortLabel: t('vol.faceShort.right') },
    { faceId: 'back', x: 94, y: 34, shortLabel: t('vol.faceShort.back') },
    { faceId: 'bottom', x: 34, y: 64, shortLabel: t('vol.faceShort.bottom') },
  ]

  return (
    <aside
      className="px3d-canvases-panel bevel-panel"
      data-testid="px3d-canvases-panel"
      aria-label={t('vol.canvasesTitle')}
    >
      <div className="px3d-panel-head">
        <span className="px3d-panel-title">{t('vol.canvasesTitle')}</span>
        <span className="px3d-panel-dims tabular">
          {width}×{height}×{depth}
        </span>
      </div>

      <div className="px3d-face-list" role="listbox" aria-label={t('vol.faceBarAria')}>
        {PANEL_FACE_ORDER.map((faceId) => {
          const face = volumetric.faces[faceId]
          const res = getVolumetricFaceResolution(volumetric.dimensions, faceId)
          const preview = extractVolumetricFacePreviewRgba(volumetric, faceId, palette)
          const isActive = activeFaceId === faceId
          const refColor = getVolumetricReferenceColor(faceId)
          return (
            <button
              key={faceId}
              type="button"
              role="option"
              aria-selected={isActive}
              aria-pressed={isActive}
              className={`px3d-face-card ${isActive ? 'active' : ''} ${!face.visible ? 'is-hidden-face' : ''}`}
              data-testid={`vol-face-tab-${faceId}`}
              onClick={() => onSelectFace(faceId)}
            >
              <span className="px3d-face-thumb-frame">
                <FaceThumbnailCanvas
                  rgba={preview.rgba}
                  width={preview.width}
                  height={preview.height}
                />
              </span>
              <span className="px3d-face-card-body">
                <span className="px3d-face-card-title-row">
                  <span
                    className="px3d-face-color-sq"
                    style={{ backgroundColor: refColor }}
                    aria-hidden="true"
                  />
                  <span className="px3d-face-card-name">{t(`vol.face.${faceId}`)}</span>
                </span>
                <span className="px3d-face-card-meta tabular">
                  {FACE_AXIS_LABELS[faceId]} · {res.width}×{res.height}
                </span>
                <span
                  className={`px3d-face-provenance is-${preview.provenance}`}
                  data-testid={`px3d-face-provenance-${faceId}`}
                >
                  {t(provenanceLabelKey(preview.provenance))}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="px3d-minimap-box" data-testid="px3d-minimap">
        <div className="px3d-section-head">
          <span>{t('vol.minimapTitle')}</span>
          <span className="tabular">{FACE_AXIS_LABELS[activeFaceId]}</span>
        </div>
        <svg
          className="px3d-minimap-svg"
          viewBox="0 0 128 96"
          role="img"
          aria-label={t('vol.minimapTitle')}
        >
          {/* Connection guides */}
          <line x1="48" y1="18" x2="48" y2="78" className="px3d-minimap-guide" />
          <line x1="18" y1="48" x2="108" y2="48" className="px3d-minimap-guide" />
          {netCells.map((cell) => {
            const isSelected = cell.faceId === activeFaceId
            const refColor = getVolumetricReferenceColor(cell.faceId)
            const faceVis = volumetric.faces[cell.faceId].visible
            const prov = extractVolumetricFacePreviewRgba(volumetric, cell.faceId, palette).provenance
            return (
              <g
                key={cell.faceId}
                className={`px3d-minimap-node ${isSelected ? 'active' : ''} ${!faceVis ? 'is-hidden' : ''}`}
                data-testid={`px3d-minimap-face-${cell.faceId}`}
                role="button"
                tabIndex={0}
                aria-label={t(`vol.face.${cell.faceId}`)}
                onClick={() => onSelectFace(cell.faceId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectFace(cell.faceId)
                  }
                }}
              >
                <rect
                  x={cell.x}
                  y={cell.y}
                  width={26}
                  height={26}
                  rx={2}
                  className="px3d-minimap-rect"
                  style={{
                    stroke: isSelected ? 'var(--accent)' : refColor,
                    fillOpacity: prov === 'drawn' ? 0.28 : prov === 'auto-mirrored' ? 0.14 : 0.06,
                  }}
                />
                <text x={cell.x + 13} y={cell.y + 16} textAnchor="middle" className="px3d-minimap-text">
                  {cell.shortLabel}
                </text>
              </g>
            )
          })}
          {/* Axis triad legend */}
          <text x="6" y="14" className="px3d-minimap-axis">+Y</text>
          <text x="116" y="14" textAnchor="end" className="px3d-minimap-axis">+X/+Z</text>
        </svg>
      </div>

      <div className="px3d-dims-box">
        <div className="px3d-section-head">
          <span>{t('vol.dimensionsTitle')}</span>
        </div>
        <div className="vol-dims-grid">
          <label className="vol-dim-field">
            <span>{t('vol.dimWidth')}</span>
            <NumericInput
              data-testid="vol-dim-width"
              aria-label={t('vol.dimWidth')}
              min={MIN_VOLUMETRIC_SIZE}
              max={MAX_VOLUMETRIC_SIZE}
              value={width}
              onCommit={(nextW) => onResizeDimensions(nextW, height, depth)}
            />
          </label>
          <label className="vol-dim-field">
            <span>{t('vol.dimHeight')}</span>
            <NumericInput
              data-testid="vol-dim-height"
              aria-label={t('vol.dimHeight')}
              min={MIN_VOLUMETRIC_SIZE}
              max={MAX_VOLUMETRIC_SIZE}
              value={height}
              onCommit={(nextH) => onResizeDimensions(width, nextH, depth)}
            />
          </label>
          <label className="vol-dim-field">
            <span>{t('vol.dimDepth')}</span>
            <NumericInput
              data-testid="vol-dim-depth"
              aria-label={t('vol.dimDepth')}
              min={MIN_VOLUMETRIC_SIZE}
              max={MAX_VOLUMETRIC_SIZE}
              value={depth}
              onCommit={(nextD) => onResizeDimensions(width, height, nextD)}
            />
          </label>
        </div>
      </div>
    </aside>
  )
}
