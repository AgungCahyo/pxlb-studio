import { useEffect, useRef, useState } from 'react'
import type {
  CharacterPartForm,
  CharacterPartKind,
  CharacterPartSpec,
  CharacterReconstructionConfig,
  CharacterReconstructionPreset,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { defaultCharacterRoleForKind } from '../../three/settings'
import { NumericInput } from '../../input/NumericInput'
import { StudioColorField } from '../StudioColorField'
import {
  DisclosureGroup,
  InspectorSection,
  PropertySliderRow,
  SegmentedControl,
} from '../inspector/InspectorPrimitives'

export interface CharacterLayerOption {
  readonly id: string
  readonly name: string
  readonly visible?: boolean
}

export interface CharacterReconstructionSectionProps {
  readonly compositePixels: Uint8ClampedArray
  readonly docWidth: number
  readonly docHeight: number
  readonly character: CharacterReconstructionConfig | undefined
  readonly hasUniformPaperBase: boolean
  readonly excludePaperBackground: boolean
  readonly allLayerEntries: readonly CharacterLayerOption[]
  readonly selectedPartId: string | null
  readonly onSelectPartId: (id: string | null) => void
  readonly onAnalyzeCharacter: () => void
  readonly onHideUniformPaper?: () => void
  readonly onSelectPreset: (preset: CharacterReconstructionPreset) => void
  readonly onAddPart: () => void
  readonly onUpdatePart: (
    partId: string,
    patch: Partial<CharacterPartSpec>,
    preview?: boolean,
  ) => void
  readonly onRemovePart: (partId: string) => void
  readonly onFlushSliderCommit: (label?: string) => void
}

const CHAR_PRESETS: readonly CharacterReconstructionPreset[] = [
  'toy-rounded',
  'toy-block',
  'voxel-hero',
]

const CHAR_PART_KINDS: readonly CharacterPartKind[] = [
  'hat',
  'head',
  'eyes',
  'nose',
  'mustache',
  'mouth',
  'torso',
  'leftArm',
  'rightArm',
  'leftLeg',
  'rightLeg',
  'leftShoe',
  'rightShoe',
  'accessory',
  'exclude',
]

const PART_BOX_COLORS: Record<CharacterPartKind, string> = {
  hat: '#2dd4bf',
  head: '#fbbf24',
  eyes: '#60a5fa',
  nose: '#f87171',
  mustache: '#c084fc',
  mouth: '#f472b6',
  torso: '#38bdf8',
  leftArm: '#34d399',
  rightArm: '#10b981',
  leftLeg: '#818cf8',
  rightLeg: '#6366f1',
  leftShoe: '#fb923c',
  rightShoe: '#f97316',
  accessory: '#a3e635',
  exclude: '#9ca3af',
}

export function CharacterReconstructionSection({
  compositePixels,
  docWidth,
  docHeight,
  character,
  hasUniformPaperBase,
  excludePaperBackground,
  allLayerEntries,
  selectedPartId,
  onSelectPartId,
  onAnalyzeCharacter,
  onSelectPreset,
  onAddPart,
  onUpdatePart,
  onRemovePart,
  onFlushSliderCommit,
}: CharacterReconstructionSectionProps) {
  const t = useStudioText()
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [boundsOpen, setBoundsOpen] = useState(false)
  const [surfaceOpen, setSurfaceOpen] = useState(false)
  const parts = character?.parts ?? []
  const preset: CharacterReconstructionPreset = character?.preset ?? 'toy-rounded'

  const resolvedPart =
    parts.find((p) => p.id === selectedPartId) ?? parts[0] ?? null

  const kindLabel = (kind: CharacterPartKind): string => {
    switch (kind) {
      case 'hat':
        return t('three.char.kind.hat')
      case 'head':
        return t('three.char.kind.head')
      case 'eyes':
        return t('three.char.kind.eyes')
      case 'nose':
        return t('three.char.kind.nose')
      case 'mustache':
        return t('three.char.kind.mustache')
      case 'mouth':
        return t('three.char.kind.mouth')
      case 'torso':
        return t('three.char.kind.torso')
      case 'leftArm':
        return t('three.char.kind.leftArm')
      case 'rightArm':
        return t('three.char.kind.rightArm')
      case 'leftLeg':
        return t('three.char.kind.leftLeg')
      case 'rightLeg':
        return t('three.char.kind.rightLeg')
      case 'leftShoe':
        return t('three.char.kind.leftShoe')
      case 'rightShoe':
        return t('three.char.kind.rightShoe')
      case 'accessory':
        return t('three.char.kind.accessory')
      case 'exclude':
        return t('three.char.kind.exclude')
    }
  }

  useEffect(() => {
    const canvas = mapCanvasRef.current
    if (!canvas || docWidth <= 0 || docHeight <= 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const cw = canvas.width
    const ch = canvas.height
    ctx.clearRect(0, 0, cw, ch)

    // Subtle checker background
    const cell = 8
    for (let cy = 0; cy < ch; cy += cell) {
      for (let cx = 0; cx < cw; cx += cell) {
        const alt = ((cx / cell + cy / cell) & 1) === 0
        ctx.fillStyle = alt ? '#1b202c' : '#232938'
        ctx.fillRect(cx, cy, cell, cell)
      }
    }

    // Draw sprite onto offscreen tiny canvas then scale pixelated
    if (compositePixels.length >= docWidth * docHeight * 4) {
      const off = document.createElement('canvas')
      off.width = docWidth
      off.height = docHeight
      const offCtx = off.getContext('2d')
      if (offCtx) {
        const clamped = new Uint8ClampedArray(docWidth * docHeight * 4)
        clamped.set(compositePixels.subarray(0, clamped.length))
        offCtx.putImageData(new ImageData(clamped, docWidth, docHeight), 0, 0)
        const scale = Math.min(cw / docWidth, ch / docHeight)
        const dw = docWidth * scale
        const dh = docHeight * scale
        const ox = (cw - dw) * 0.5
        const oy = (ch - dh) * 0.5
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(off, ox, oy, dw, dh)

        // Draw segmented body part boxes
        for (const p of parts) {
          if (p.enabled === false || p.kind === 'exclude') continue
          const col = PART_BOX_COLORS[p.kind] ?? '#5ea1ff'
          const isSel = resolvedPart?.id === p.id
          const rx = ox + p.bounds.x * scale
          const ry = oy + p.bounds.y * scale
          const rw = p.bounds.width * scale
          const rh = p.bounds.height * scale
          ctx.save()
          ctx.strokeStyle = isSel ? '#ffffff' : col
          ctx.lineWidth = isSel ? 2 : 1
          ctx.fillStyle = isSel ? `${col}38` : `${col}16`
          ctx.fillRect(rx + 0.5, ry + 0.5, Math.max(2, rw - 1), Math.max(2, rh - 1))
          ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(2, rw - 1), Math.max(2, rh - 1))
          ctx.restore()
        }
      }
    }
  }, [compositePixels, docWidth, docHeight, parts, resolvedPart?.id])

  const handleMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = mapCanvasRef.current
    if (!canvas || parts.length === 0) return
    const rect = canvas.getBoundingClientRect()
    const scale = Math.min(rect.width / docWidth, rect.height / docHeight)
    const ox = (rect.width - docWidth * scale) * 0.5
    const oy = (rect.height - docHeight * scale) * 0.5
    const gx = Math.floor((e.clientX - rect.left - ox) / scale)
    const gy = Math.floor((e.clientY - rect.top - oy) / scale)
    if (gx < 0 || gx >= docWidth || gy < 0 || gy >= docHeight) return

    // Pick smallest-area matching part so clicking Nose/Eyes inside Head selects the facial feature
    const hits = parts
      .filter(
        (p) =>
          gx >= p.bounds.x &&
          gx < p.bounds.x + p.bounds.width &&
          gy >= p.bounds.y &&
          gy < p.bounds.y + p.bounds.height,
      )
      .sort((a, b) => a.bounds.width * a.bounds.height - b.bounds.width * b.bounds.height)

    if (hits[0]) {
      onSelectPartId(hits[0].id)
    }
  }

  return (
    <div className="three-char-panel" data-testid="three-char-panel">
      <InspectorSection title={t('three.section.shapeParts')}>
        <div className="three-side-actions">
          <button
            type="button"
            className="mini-button button-accent"
            data-testid="three-char-analyze"
            onClick={onAnalyzeCharacter}
          >
            <Icon name="wand" />
            <span>{parts.length > 0 ? t('three.char.reanalyze') : t('three.char.analyze')}</span>
          </button>

          <button
            type="button"
            className="mini-button"
            data-testid="three-char-add-part"
            onClick={onAddPart}
          >
            <span>{t('three.char.addPart')}</span>
          </button>
        </div>

        {hasUniformPaperBase && !excludePaperBackground ? (
          <p className="three-side-note" data-testid="three-char-hide-paper-tip">
            {t('three.char.hidePaperTip')}
          </p>
        ) : null}

        <div className="three-control-group">
          <span className="three-control-label">{t('three.char.presetLabel')}</span>
          <SegmentedControl
            ariaLabel={t('three.char.presetLabel')}
            value={preset}
            options={CHAR_PRESETS.map((pr) => ({
              id: pr,
              testId: `three-char-preset-${pr}`,
              label:
                pr === 'toy-rounded'
                  ? t('three.char.preset.toyRounded')
                  : pr === 'toy-block'
                    ? t('three.char.preset.toyBlock')
                    : t('three.char.preset.voxelHero'),
            }))}
            onChange={(pr) => onSelectPreset(pr)}
          />
        </div>
      </InspectorSection>

      {/* Step 2: Interactive 2D Segmentation Map */}
      <div className="three-char-map-wrap">
        <canvas
          ref={mapCanvasRef}
          width={144}
          height={144}
          className="three-char-map-canvas"
          data-testid="three-char-map"
          onClick={handleMapClick}
        />
        <span className="three-side-note">{t('three.char.mapHint')}</span>
      </div>

      {/* Step 3: Detected Body Parts Chips */}
      {parts.length === 0 ? (
        <p className="three-side-note" data-testid="three-char-empty-note">
          {t('three.char.emptyHint')}
        </p>
      ) : (
        <>
          <div className="three-side-section-title">
            {t('three.char.partsHeading', { count: parts.filter((p) => p.enabled !== false).length })}
          </div>
          <div className="three-parts-strip" data-testid="three-char-parts-list">
            {parts.map((p) => {
              const isSelected = resolvedPart?.id === p.id
              const badgeColor = PART_BOX_COLORS[p.kind] ?? '#5ea1ff'
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`three-char-part-chip-${p.id}`}
                  className={`three-char-chip ${isSelected ? 'active' : ''} ${p.enabled === false ? 'disabled' : ''}`}
                  onClick={() => onSelectPartId(p.id)}
                >
                  <span
                    className="three-char-chip-dot"
                    style={{ background: p.sideColor ?? badgeColor }}
                  />
                  <span className="three-part-chip-name">{kindLabel(p.kind)}</span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* Step 4: Selected Part Inspector */}
      {resolvedPart ? (
        <div className="three-part-inspector" data-testid="three-char-part-inspector">
          <div className="three-part-inspector-head">
            <strong className="three-part-inspector-title">
              {kindLabel(resolvedPart.kind)}
            </strong>
            <button
              type="button"
              className="mini-button"
              data-testid="three-char-part-remove"
              aria-label={t('three.char.partRemove')}
              onClick={() => onRemovePart(resolvedPart.id)}
            >
              <Icon name="close" />
            </button>
          </div>

          <div className="three-inspector-fields">
            <label className="three-bevel-mini-field">
              <span>{t('three.char.partKindLabel')}</span>
              <select
                data-testid="three-char-part-kind"
                value={resolvedPart.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as CharacterPartKind
                  onUpdatePart(resolvedPart.id, {
                    kind: nextKind,
                    label: kindLabel(nextKind),
                    role: defaultCharacterRoleForKind(nextKind),
                  })
                }}
              >
                {CHAR_PART_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
            </label>

            <div className="three-control-group">
              <span className="three-control-label">{t('three.char.partFormLabel')}</span>
              <SegmentedControl<CharacterPartForm>
                ariaLabel={t('three.char.partFormLabel')}
                value={resolvedPart.form ?? (preset === 'toy-rounded' ? 'rounded' : 'block')}
                options={[
                  {
                    id: 'rounded',
                    label: t('three.char.partForm.rounded'),
                    testId: 'three-char-part-form-rounded',
                  },
                  {
                    id: 'block',
                    label: t('three.char.partForm.block'),
                    testId: 'three-char-part-form-block',
                  },
                ]}
                onChange={(fm) => onUpdatePart(resolvedPart.id, { form: fm })}
              />
            </div>

            <PropertySliderRow
              label={t('three.char.partDepthLabel')}
              valueText={`${(resolvedPart.depthRatio ?? 0.8).toFixed(2)}×`}
              testId="three-char-part-depth"
              min={0.15}
              max={2.2}
              step={0.05}
              value={resolvedPart.depthRatio ?? 0.8}
              onChange={(val) => onUpdatePart(resolvedPart.id, { depthRatio: val }, true)}
              onPointerUp={() => onFlushSliderCommit(t('three.char.commitDepth'))}
              onKeyUp={() => onFlushSliderCommit(t('three.char.commitDepth'))}
              onBlur={() => onFlushSliderCommit(t('three.char.commitDepth'))}
            />

            <PropertySliderRow
              label={t('three.char.partProtrudeLabel')}
              valueText={(resolvedPart.protrudeZ ?? 0).toFixed(2)}
              testId="three-char-part-protrude"
              min={-0.6}
              max={0.9}
              step={0.02}
              value={resolvedPart.protrudeZ ?? 0}
              onChange={(val) => onUpdatePart(resolvedPart.id, { protrudeZ: val }, true)}
              onPointerUp={() => onFlushSliderCommit(t('three.char.commitProtrusion'))}
              onKeyUp={() => onFlushSliderCommit(t('three.char.commitProtrusion'))}
              onBlur={() => onFlushSliderCommit(t('three.char.commitProtrusion'))}
            />

            <DisclosureGroup
              label={t('three.char.sectionBounds')}
              expanded={boundsOpen}
              onToggle={() => setBoundsOpen((v) => !v)}
              toggleTestId="three-char-bounds-toggle"
              panelTestId="three-char-bounds-panel"
            >
              <div className="three-char-bounds-row">
                <div className="three-char-bounds-grid">
                  <label>
                    <span>X</span>
                    <NumericInput
                      commitOnValidChange
                      data-testid="three-char-part-x"
                      aria-label={`${t('three.char.partBoundsLabel')} X`}
                      min={0}
                      max={Math.max(0, docWidth - 1)}
                      value={resolvedPart.bounds.x}
                      onCommit={(nextX) =>
                        onUpdatePart(resolvedPart.id, {
                          bounds: { ...resolvedPart.bounds, x: nextX },
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>Y</span>
                    <NumericInput
                      commitOnValidChange
                      data-testid="three-char-part-y"
                      aria-label={`${t('three.char.partBoundsLabel')} Y`}
                      min={0}
                      max={Math.max(0, docHeight - 1)}
                      value={resolvedPart.bounds.y}
                      onCommit={(nextY) =>
                        onUpdatePart(resolvedPart.id, {
                          bounds: { ...resolvedPart.bounds, y: nextY },
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>W</span>
                    <NumericInput
                      commitOnValidChange
                      data-testid="three-char-part-w"
                      aria-label={`${t('three.char.partBoundsLabel')} W`}
                      min={1}
                      max={Math.max(1, docWidth)}
                      value={resolvedPart.bounds.width}
                      onCommit={(nextW) =>
                        onUpdatePart(resolvedPart.id, {
                          bounds: { ...resolvedPart.bounds, width: nextW },
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>H</span>
                    <NumericInput
                      commitOnValidChange
                      data-testid="three-char-part-h"
                      aria-label={`${t('three.char.partBoundsLabel')} H`}
                      min={1}
                      max={Math.max(1, docHeight)}
                      value={resolvedPart.bounds.height}
                      onCommit={(nextH) =>
                        onUpdatePart(resolvedPart.id, {
                          bounds: { ...resolvedPart.bounds, height: nextH },
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </DisclosureGroup>

            <DisclosureGroup
              label={t('three.char.sectionSurface')}
              expanded={surfaceOpen}
              onToggle={() => setSurfaceOpen((v) => !v)}
              toggleTestId="three-char-surface-toggle"
              panelTestId="three-char-surface-panel"
            >
              <div className="three-char-colors-row">
                <div className="three-char-color-field">
                  <span>{t('three.char.partSideColorLabel')}</span>
                  <StudioColorField
                    testId="three-char-part-side-color"
                    label={t('three.char.partSideColorLabel')}
                    value={resolvedPart.sideColor ?? '#9aa4b2'}
                    onChange={(hex) => onUpdatePart(resolvedPart.id, { sideColor: hex })}
                  />
                </div>
                <div className="three-char-color-field">
                  <span>{t('three.char.partBackColorLabel')}</span>
                  <StudioColorField
                    testId="three-char-part-back-color"
                    label={t('three.char.partBackColorLabel')}
                    value={resolvedPart.backColor ?? resolvedPart.sideColor ?? '#9aa4b2'}
                    onChange={(hex) => onUpdatePart(resolvedPart.id, { backColor: hex })}
                  />
                </div>
              </div>

              {allLayerEntries.length > 1 ? (
                <label className="three-bevel-mini-field">
                  <span>{t('three.partBackSourceLabel')}</span>
                  <select
                    data-testid="three-char-part-back-layer"
                    value={resolvedPart.backSourceLayerId ?? ''}
                    onChange={(e) =>
                      onUpdatePart(resolvedPart.id, {
                        backSourceLayerId: e.target.value,
                      })
                    }
                  >
                    <option value="">{t('three.partBackAuto')}</option>
                    {allLayerEntries.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.name}
                        {candidate.visible === false ? ` (${t('three.hidden2D')})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="three-check-label">
                <input
                  type="checkbox"
                  data-testid="three-char-part-enabled"
                  checked={resolvedPart.enabled !== false}
                  onChange={(e) => onUpdatePart(resolvedPart.id, { enabled: e.target.checked })}
                />
                <span>{t('three.char.partEnabledLabel')}</span>
              </label>
            </DisclosureGroup>
          </div>
        </div>
      ) : null}
    </div>
  )
}
