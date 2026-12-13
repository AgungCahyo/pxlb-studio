import {
  MAX_VOLUMETRIC_SIZE,
  MIN_VOLUMETRIC_SIZE,
  VOLUMETRIC_FACE_IDS,
  type ProjectDocument,
  type VolumetricColorConflictRule,
  type VolumetricDimensions,
  type VolumetricInteriorFillMode,
  type VolumetricProjectData,
  type VolumetricReconstructionAlgorithm,
  type VolumetricReconstructionConfig,
} from '@pxlb/document'
import {
  reconstructDocumentVolumetric,
  resizeVolumetricDimensions,
  updateVolumetricReconstructionConfig,
} from '@pxlb/volumetric'
import { NumericInput } from '../../input/NumericInput'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  InspectorSection,
  PropertySliderRow,
  SegmentedControl,
} from '../../components/inspector/InspectorPrimitives'
import { countPaintedPixelsInBuffer } from '../faceCanvasBridge'

const ALGORITHMS: readonly VolumetricReconstructionAlgorithm[] = [
  'visual-hull',
  'carve-and-fill',
]

const INTERIOR_FILLS: readonly VolumetricInteriorFillMode[] = [
  'hollow',
  'solid',
  'shell',
]

const COLOR_RULES: readonly VolumetricColorConflictRule[] = [
  'nearest-surface',
  'average-visible',
  'priority-axis',
  'front-priority',
]

export interface VolumetricSideControlsProps {
  readonly documentModel: ProjectDocument
  readonly volumetric: VolumetricProjectData
  readonly onUpdateVolumetricDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onDisableVolumetric?: (() => void) | undefined
}

export function VolumetricSideControls({
  documentModel,
  volumetric,
  onUpdateVolumetricDocument,
  onDisableVolumetric,
}: VolumetricSideControlsProps) {
  const t = useStudioText()
  const { dimensions, reconstruction, sync } = volumetric

  const applyDimensionChange = (patch: Partial<VolumetricDimensions>) => {
    const nextDims: VolumetricDimensions = {
      width: patch.width ?? dimensions.width,
      height: patch.height ?? dimensions.height,
      depth: patch.depth ?? dimensions.depth,
    }
    if (
      nextDims.width === dimensions.width &&
      nextDims.height === dimensions.height &&
      nextDims.depth === dimensions.depth
    ) {
      return
    }
    const resizedVol = resizeVolumetricDimensions(
      volumetric,
      nextDims,
      documentModel.palette.id,
    )
    const baseNextDoc: ProjectDocument = {
      ...documentModel,
      meta: {
        ...documentModel.meta,
        updatedAt: new Date().toISOString(),
      },
      volumetric: resizedVol,
    }
    const finalDoc = !resizedVol.sync.hasManual3DEdits
      ? reconstructDocumentVolumetric(baseNextDoc)
      : baseNextDoc
    onUpdateVolumetricDocument(
      finalDoc,
      t('vol.commit.dimensions', {
        w: nextDims.width,
        h: nextDims.height,
        d: nextDims.depth,
      }),
    )
  }

  const applyReconstructionPatch = (
    patch: Partial<VolumetricReconstructionConfig>,
    label: string,
  ) => {
    const nextVol = updateVolumetricReconstructionConfig(volumetric, patch)
    const baseNextDoc: ProjectDocument = {
      ...documentModel,
      meta: {
        ...documentModel.meta,
        updatedAt: new Date().toISOString(),
      },
      volumetric: nextVol,
    }
    const finalDoc = !nextVol.sync.hasManual3DEdits
      ? reconstructDocumentVolumetric(baseNextDoc)
      : baseNextDoc
    onUpdateVolumetricDocument(finalDoc, label)
  }

  const handleReconstructNow = () => {
    const reconstructed = reconstructDocumentVolumetric(documentModel)
    onUpdateVolumetricDocument(reconstructed, t('vol.commit.reconstruct'))
  }

  const hasPaintedFace = VOLUMETRIC_FACE_IDS.some(
    (id) =>
      countPaintedPixelsInBuffer(volumetric.faces[id].buffer, reconstruction.alphaThreshold) > 0,
  )
  const hasReconstructedVoxels = Object.values(volumetric.voxelModel?.chunks ?? {}).some(
    (chunk) => chunk.nonEmptyCount > 0,
  )
  const isDisjointEmpty = sync.status === 'in-sync' && !hasReconstructedVoxels && hasPaintedFace

  const syncLabel = isDisjointEmpty
    ? t('vol.sync.disjointEmpty')
    : sync.status === 'clean-empty'
      ? t('vol.sync.cleanEmpty')
      : sync.status === 'in-sync'
        ? t('vol.sync.inSync')
        : sync.status === '2d-ahead'
          ? t('vol.sync.twoDAhead')
          : sync.status === '3d-ahead'
            ? t('vol.sync.threeDAhead')
            : t('vol.sync.diverged')

  return (
    <div className="vol-side-controls" data-testid="volumetric-side-controls">
      <InspectorSection title={t('vol.dimensionsTitle')}>
        <div className="vol-dims-grid">
          <label className="vol-dim-field">
            <span>{t('vol.dimWidth')}</span>
            <NumericInput
              data-testid="vol-dim-width"
              value={dimensions.width}
              min={MIN_VOLUMETRIC_SIZE}
              max={MAX_VOLUMETRIC_SIZE}
              onCommit={(w) => applyDimensionChange({ width: w })}
            />
          </label>
          <label className="vol-dim-field">
            <span>{t('vol.dimHeight')}</span>
            <NumericInput
              data-testid="vol-dim-height"
              value={dimensions.height}
              min={MIN_VOLUMETRIC_SIZE}
              max={MAX_VOLUMETRIC_SIZE}
              onCommit={(h) => applyDimensionChange({ height: h })}
            />
          </label>
          <label className="vol-dim-field">
            <span>{t('vol.dimDepth')}</span>
            <NumericInput
              data-testid="vol-dim-depth"
              value={dimensions.depth}
              min={MIN_VOLUMETRIC_SIZE}
              max={MAX_VOLUMETRIC_SIZE}
              onCommit={(d) => applyDimensionChange({ depth: d })}
            />
          </label>
        </div>
      </InspectorSection>

      <InspectorSection title={t('vol.reconstructionTitle')}>
        <div className="three-control-group">
          <span className="three-control-label">{t('vol.algorithmLabel')}</span>
          <SegmentedControl<VolumetricReconstructionAlgorithm>
            ariaLabel={t('vol.algorithmLabel')}
            value={reconstruction.algorithm}
            options={ALGORITHMS.map((alg) => ({
              id: alg,
              testId: `vol-alg-${alg}`,
              label:
                alg === 'visual-hull' ? t('vol.alg.visualHull') : t('vol.alg.carveFill'),
            }))}
            onChange={(alg) =>
              applyReconstructionPatch(
                { algorithm: alg },
                t('vol.commit.algorithm', {
                  alg: alg === 'visual-hull' ? t('vol.alg.visualHull') : t('vol.alg.carveFill'),
                }),
              )
            }
          />
        </div>

        <div className="three-control-group">
          <span className="three-control-label">{t('vol.interiorFillLabel')}</span>
          <SegmentedControl<VolumetricInteriorFillMode>
            ariaLabel={t('vol.interiorFillLabel')}
            value={reconstruction.interiorFill}
            options={INTERIOR_FILLS.map((fill) => ({
              id: fill,
              testId: `vol-fill-${fill}`,
              label:
                fill === 'hollow'
                  ? t('vol.fill.hollow')
                  : fill === 'solid'
                    ? t('vol.fill.solid')
                    : t('vol.fill.shell'),
            }))}
            onChange={(fill) =>
              applyReconstructionPatch(
                { interiorFill: fill },
                t('vol.commit.interior', {
                  fill:
                    fill === 'hollow'
                      ? t('vol.fill.hollow')
                      : fill === 'solid'
                        ? t('vol.fill.solid')
                        : t('vol.fill.shell'),
                }),
              )
            }
          />
        </div>

        {reconstruction.interiorFill === 'shell' ? (
          <PropertySliderRow
            label={t('vol.shellThicknessLabel')}
            valueText={`${reconstruction.shellThickness} vx`}
            testId="vol-shell-thickness"
            min={1}
            max={6}
            step={1}
            value={reconstruction.shellThickness}
            onChange={(val) =>
              applyReconstructionPatch(
                { shellThickness: Math.max(1, Math.round(val)) },
                t('vol.commit.shellThickness'),
              )
            }
          />
        ) : null}

        <label className="three-bevel-mini-field">
          <span>{t('vol.colorRuleLabel')}</span>
          <select
            aria-label={t('vol.colorRuleLabel')}
            data-testid="vol-color-rule"
            value={reconstruction.colorConflictRule}
            onChange={(e) =>
              applyReconstructionPatch(
                { colorConflictRule: e.target.value as VolumetricColorConflictRule },
                t('vol.commit.colorRule'),
              )
            }
          >
            {COLOR_RULES.map((rule) => (
              <option key={rule} value={rule}>
                {rule === 'nearest-surface'
                  ? t('vol.colorRule.nearest')
                  : rule === 'average-visible'
                    ? t('vol.colorRule.average')
                    : rule === 'priority-axis'
                      ? t('vol.colorRule.priority')
                      : t('vol.colorRule.front')}
              </option>
            ))}
          </select>
        </label>

        <label className="three-check-label">
          <input
            type="checkbox"
            data-testid="vol-mirror-omitted"
            checked={reconstruction.mirrorOmittedFaces}
            onChange={(e) =>
              applyReconstructionPatch(
                { mirrorOmittedFaces: e.target.checked },
                t('vol.commit.mirrorOmitted'),
              )
            }
          />
          <span>{t('vol.mirrorOmitted')}</span>
        </label>

        <label className="three-check-label">
          <input
            type="checkbox"
            data-testid="vol-preserve-translucent"
            checked={reconstruction.preserveTranslucent}
            onChange={(e) =>
              applyReconstructionPatch(
                { preserveTranslucent: e.target.checked },
                t('vol.commit.translucent'),
              )
            }
          />
          <span>{t('vol.preserveTranslucent')}</span>
        </label>
      </InspectorSection>

      <div className="vol-sync-footer">
        <p className="three-side-note vol-sync-status" data-testid="vol-sync-status">
          {syncLabel}
        </p>
        <div className="three-side-actions">
          <button
            type="button"
            className="mini-button button-accent"
            data-testid="volumetric-reconstruct-btn"
            onClick={handleReconstructNow}
          >
            <Icon name="sync" />
            <span>{t('vol.reconstructNow')}</span>
          </button>

          {onDisableVolumetric ? (
            <button
              type="button"
              className="mini-button"
              data-testid="volumetric-exit-btn"
              onClick={onDisableVolumetric}
            >
              <span>{t('vol.exitAction')}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
