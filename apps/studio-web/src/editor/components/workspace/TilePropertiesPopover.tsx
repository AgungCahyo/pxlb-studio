import { useEffect, useMemo, useState } from 'react'
import type {
  Id,
  ProjectDocument,
  TileAnimationFrameRef,
  TileCollisionSpec,
  TilesetAsset,
  TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  TERRAIN_BIT_E,
  TERRAIN_BIT_N,
  TERRAIN_BIT_S,
  TERRAIN_BIT_W,
  formatTerrainMask,
  getTilesetTerrainName,
  parseTerrainMask,
  validateSingleTerrainAssignment,
} from '../../tilemap/terrainRules'
import {
  deleteTileDefinitionInDocument,
  duplicateTileDefinitionInDocument,
  reorderTilesetDefinitionsInDocument,
  updateTileDefinitionInTileset,
} from '../../tilemap/tilemapEngine'
import { NumericInput } from '../../input/NumericInput'
import { TileThumbCanvas } from './TileThumbCanvas'

function serializeCustomDataText(
  data: Readonly<Record<string, string | number | boolean>> | undefined,
): string {
  if (!data) return ''
  return Object.entries(data)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join('\n')
}

function parseCustomDataText(raw: string): Record<string, string | number | boolean> | undefined {
  const out: Record<string, string | number | boolean> = {}
  let count = 0
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    const valRaw = line.slice(idx + 1).trim()
    if (!key) continue
    if (valRaw === 'true') out[key] = true
    else if (valRaw === 'false') out[key] = false
    else if (valRaw !== '' && Number.isFinite(Number(valRaw))) out[key] = Number(valRaw)
    else out[key] = valRaw
    count += 1
  }
  return count > 0 ? out : undefined
}

export interface TilePropertiesPopoverProps {
  readonly open: boolean
  readonly documentModel: ProjectDocument
  readonly resolvedTileset: TilesetAsset | null
  readonly displayDefs: readonly TilesetTileDefinition[]
  readonly selectedTileIds: readonly Id[]
  readonly onSelectTileIds: (ids: readonly Id[]) => void
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onNotify: (msg: string) => void
  readonly onClose: () => void
}

export function TilePropertiesPopover({
  open,
  documentModel,
  resolvedTileset,
  displayDefs,
  selectedTileIds,
  onSelectTileIds,
  onCommitDocument,
  onNotify,
  onClose,
}: TilePropertiesPopoverProps) {
  const t = useStudioText()
  const [tileNameDraft, setTileNameDraft] = useState('')
  const [collisionShapeDraft, setCollisionShapeDraft] = useState<'none' | 'full' | 'custom'>('none')
  const [tagsDraft, setTagsDraft] = useState('')
  const [customPropsDraft, setCustomPropsDraft] = useState('')
  const [terrainEnabledDraft, setTerrainEnabledDraft] = useState(false)
  const [terrainNameDraft, setTerrainNameDraft] = useState('Terrain')
  const [terrainBitsDraft, setTerrainBitsDraft] = useState(0)
  const [terrainError, setTerrainError] = useState<string | null>(null)
  const [animFramesDraft, setAnimFramesDraft] = useState<TileAnimationFrameRef[]>([])

  const primarySelectedTile = useMemo(() => {
    if (selectedTileIds.length !== 1) return null
    return displayDefs.find((d) => d.id === selectedTileIds[0]) ?? null
  }, [displayDefs, selectedTileIds])

  const selectedIndex =
    selectedTileIds.length === 1 ? displayDefs.findIndex((d) => d.id === selectedTileIds[0]) : -1

  useEffect(() => {
    setTerrainError(null)
    if (!primarySelectedTile) {
      setTileNameDraft('')
      setCollisionShapeDraft('none')
      setTagsDraft('')
      setCustomPropsDraft('')
      setTerrainEnabledDraft(false)
      setTerrainNameDraft(getTilesetTerrainName(resolvedTileset) ?? 'Terrain')
      setTerrainBitsDraft(0)
      setAnimFramesDraft([])
      return
    }
    setTileNameDraft(primarySelectedTile.name)
    if (primarySelectedTile.collision?.solid) {
      setCollisionShapeDraft(primarySelectedTile.collision.shape === 'custom' ? 'custom' : 'full')
    } else {
      setCollisionShapeDraft('none')
    }
    setTagsDraft((primarySelectedTile.collision?.tags ?? []).join(', '))
    setCustomPropsDraft(serializeCustomDataText(primarySelectedTile.customData))
    const parsedTerrain = parseTerrainMask(primarySelectedTile.terrainMask)
    setTerrainEnabledDraft(parsedTerrain !== null)
    setTerrainNameDraft(parsedTerrain?.terrainName ?? getTilesetTerrainName(resolvedTileset) ?? 'Terrain')
    setTerrainBitsDraft(parsedTerrain?.bits ?? 0)
    setAnimFramesDraft(
      (primarySelectedTile.animation ?? []).map((f) => ({
        tileId: f.tileId,
        durationMs: f.durationMs,
      })),
    )
  }, [primarySelectedTile, resolvedTileset])

  if (!open) return null

  const handleSaveTileProperties = () => {
    if (!resolvedTileset || selectedTileIds.length === 0) return
    setTerrainError(null)
    let resolvedTerrainMask: string | undefined = undefined
    if (terrainEnabledDraft) {
      const check = validateSingleTerrainAssignment(
        resolvedTileset,
        selectedTileIds,
        terrainNameDraft,
      )
      if (!check.ok) {
        setTerrainError(
          `Only one terrain per tileset is supported (existing: "${check.existingTerrainName}").`,
        )
        return
      }
      resolvedTerrainMask = formatTerrainMask(terrainBitsDraft, check.terrainName)
    }

    const parsedTags = tagsDraft
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
    const collision: TileCollisionSpec | undefined =
      collisionShapeDraft === 'none'
        ? undefined
        : {
            solid: true,
            shape: collisionShapeDraft === 'custom' ? 'custom' : 'full',
            ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
          }
    const parsedCustom = parseCustomDataText(customPropsDraft)

    let nextDoc = documentModel
    for (const tileId of selectedTileIds) {
      nextDoc = updateTileDefinitionInTileset(nextDoc, resolvedTileset.id, tileId, {
        ...(selectedTileIds.length === 1 ? { name: tileNameDraft } : {}),
        collision,
        ...(selectedTileIds.length === 1 ? { customData: parsedCustom } : {}),
        terrainMask: resolvedTerrainMask,
        ...(selectedTileIds.length === 1
          ? { animation: animFramesDraft.length > 0 ? animFramesDraft : undefined }
          : {}),
      })
    }
    onCommitDocument(nextDoc, 'Update tile properties')
    onNotify(t('tsw.toast.propsSaved'))
  }

  return (
    <aside
      className="tile-ws-props-popover bevel-panel"
      data-testid="tm-ws-tile-props-panel"
      aria-label={t('tsw.tilePropsTitle')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="tile-ws-drawer-head">
        <div className="tile-ws-drawer-title">
          {primarySelectedTile && resolvedTileset ? (
            <TileThumbCanvas
              doc={documentModel}
              tilesetId={resolvedTileset.id}
              tileId={primarySelectedTile.id}
              size={22}
            />
          ) : null}
          <span>{t('tsw.tilePropsTitle')}</span>
          {selectedTileIds.length > 1 ? (
            <span className="tile-ws-meta tabular">
              {t('tsw.multiSelectedCount', { count: selectedTileIds.length })}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="mini-button"
          data-testid="tm-ws-tile-props-close"
          aria-label={t('tmw.cancelPaste')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="tile-ws-props-scroll">
        {selectedTileIds.length > 0 && resolvedTileset ? (
          <div className="tile-ws-props-form">
            {selectedIndex >= 0 ? (
              <div className="tile-ws-btn-row compact">
                <button
                  type="button"
                  className="mini-button"
                  data-testid="ts-ws-tile-up"
                  aria-label={t('tsw.moveTileUp')}
                  title={t('tsw.moveTileUp')}
                  disabled={selectedIndex <= 0 || !resolvedTileset.definitions}
                  onClick={() =>
                    onCommitDocument(
                      reorderTilesetDefinitionsInDocument(
                        documentModel,
                        resolvedTileset.id,
                        selectedIndex,
                        selectedIndex - 1,
                      ),
                      'Reorder tile',
                    )
                  }
                >
                  <Icon name="up" />
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="ts-ws-tile-down"
                  aria-label={t('tsw.moveTileDown')}
                  title={t('tsw.moveTileDown')}
                  disabled={
                    selectedIndex < 0 ||
                    selectedIndex >= displayDefs.length - 1 ||
                    !resolvedTileset.definitions
                  }
                  onClick={() =>
                    onCommitDocument(
                      reorderTilesetDefinitionsInDocument(
                        documentModel,
                        resolvedTileset.id,
                        selectedIndex,
                        selectedIndex + 1,
                      ),
                      'Reorder tile',
                    )
                  }
                >
                  <Icon name="down" />
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="ts-ws-tile-dup"
                  aria-label={t('tsw.duplicateTile')}
                  title={t('tsw.duplicateTile')}
                  disabled={!resolvedTileset.definitions}
                  onClick={() => {
                    const tileId = selectedTileIds[0]
                    if (!tileId) return
                    const res = duplicateTileDefinitionInDocument(
                      documentModel,
                      resolvedTileset.id,
                      tileId,
                    )
                    onCommitDocument(res.document, 'Duplicate tile definition')
                    if (res.duplicatedTileId) onSelectTileIds([res.duplicatedTileId])
                  }}
                >
                  <Icon name="duplicate" />
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="ts-ws-tile-del"
                  aria-label={t('tsw.deleteTile')}
                  title={t('tsw.deleteTile')}
                  disabled={!resolvedTileset.definitions}
                  onClick={() => {
                    const tileId = selectedTileIds[0]
                    if (!tileId) return
                    onCommitDocument(
                      deleteTileDefinitionInDocument(documentModel, resolvedTileset.id, tileId),
                      'Delete tile definition',
                    )
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ) : null}

            {primarySelectedTile ? (
              <>
                <div className="tile-ws-meta tabular">
                  {t('tsw.tileBoundsLabel')}: ({primarySelectedTile.x}, {primarySelectedTile.y}) ·{' '}
                  {primarySelectedTile.width}×{primarySelectedTile.height}
                </div>
                <label>
                  <span>{t('tsw.tileName')}</span>
                  <input
                    type="text"
                    value={tileNameDraft}
                    placeholder={t('tsw.tileNamePlaceholder')}
                    data-testid="ts-ws-tile-name-input"
                    onChange={(e) => setTileNameDraft(e.target.value)}
                  />
                </label>
              </>
            ) : null}

            <label>
              <span>{t('tsw.collisionShape')}</span>
              <select
                value={collisionShapeDraft}
                data-testid="ts-ws-tile-collision-select"
                onChange={(e) =>
                  setCollisionShapeDraft(e.target.value as 'none' | 'full' | 'custom')
                }
              >
                <option value="none">{t('tsw.collisionNone')}</option>
                <option value="full">{t('tsw.collisionFull')}</option>
                <option value="custom">{t('tsw.collisionCustom')}</option>
              </select>
            </label>

            <label>
              <span>{t('tsw.tagsLabel')}</span>
              <input
                type="text"
                value={tagsDraft}
                data-testid="ts-ws-tile-tags-input"
                onChange={(e) => setTagsDraft(e.target.value)}
              />
            </label>

            {primarySelectedTile ? (
              <label>
                <span>{t('tsw.customPropsLabel')}</span>
                <textarea
                  rows={2}
                  value={customPropsDraft}
                  data-testid="ts-ws-tile-props-textarea"
                  onChange={(e) => setCustomPropsDraft(e.target.value)}
                />
              </label>
            ) : null}

            <div className="tile-ws-subblock" data-testid="ts-ws-terrain-section">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={terrainEnabledDraft}
                  data-testid="ts-ws-terrain-enable"
                  onChange={(e) => {
                    setTerrainEnabledDraft(e.target.checked)
                    setTerrainError(null)
                  }}
                />
                <span>Terrain connections (4-edge)</span>
              </label>
              {terrainEnabledDraft ? (
                <>
                  <label>
                    <span>Terrain name (1 per tileset)</span>
                    <input
                      type="text"
                      value={terrainNameDraft}
                      data-testid="ts-ws-terrain-name"
                      onChange={(e) => {
                        setTerrainNameDraft(e.target.value)
                        setTerrainError(null)
                      }}
                    />
                  </label>
                  <div className="tile-ws-btn-row compact">
                    {(
                      [
                        ['N', TERRAIN_BIT_N, 'ts-ws-terrain-n'],
                        ['E', TERRAIN_BIT_E, 'ts-ws-terrain-e'],
                        ['S', TERRAIN_BIT_S, 'ts-ws-terrain-s'],
                        ['W', TERRAIN_BIT_W, 'ts-ws-terrain-w'],
                      ] as const
                    ).map(([label, bit, testId]) => {
                      const activeBit = (terrainBitsDraft & bit) !== 0
                      return (
                        <button
                          key={label}
                          type="button"
                          className={`mini-button tabular ${activeBit ? 'active' : ''}`}
                          data-testid={testId}
                          aria-pressed={activeBit}
                          onClick={() => setTerrainBitsDraft((b) => b ^ bit)}
                        >
                          {label}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="ts-ws-terrain-clear"
                      onClick={() => {
                        setTerrainEnabledDraft(false)
                        setTerrainBitsDraft(0)
                        setTerrainError(null)
                      }}
                    >
                      Clear
                    </button>
                  </div>
                  {terrainError ? (
                    <p className="panel-note" role="alert" data-testid="ts-ws-terrain-error">
                      {terrainError}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>

            {primarySelectedTile ? (
              <div className="tile-ws-subblock" data-testid="ts-ws-anim-section">
                <div className="tile-ws-head">
                  <span>Tile animation</span>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-anim-add"
                    onClick={() =>
                      setAnimFramesDraft((prev) => [
                        ...prev,
                        { tileId: primarySelectedTile.id, durationMs: 150 },
                      ])
                    }
                  >
                    <Icon name="plus" />
                  </button>
                </div>
                {animFramesDraft.length > 0 ? (
                  <div className="tile-ws-anim-list">
                    {animFramesDraft.map((frame, fIdx) => (
                      <div key={`${fIdx}-${frame.tileId}`} className="tile-ws-anim-row">
                        <select
                          value={frame.tileId}
                          data-testid={`ts-ws-anim-tile-${fIdx}`}
                          onChange={(e) => {
                            const nextId = e.target.value
                            setAnimFramesDraft((prev) =>
                              prev.map((item, idx) =>
                                idx === fIdx ? { ...item, tileId: nextId } : item,
                              ),
                            )
                          }}
                        >
                          {displayDefs.map((def) => (
                            <option key={def.id} value={def.id}>
                              {def.name}
                            </option>
                          ))}
                        </select>
                        <NumericInput
                          min={16}
                          max={5000}
                          value={frame.durationMs}
                          data-testid={`ts-ws-anim-dur-${fIdx}`}
                          commitOnValidChange
                          onCommit={(ms) =>
                            setAnimFramesDraft((prev) =>
                              prev.map((item, idx) =>
                                idx === fIdx ? { ...item, durationMs: ms } : item,
                              ),
                            )
                          }
                        />
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`ts-ws-anim-del-${fIdx}`}
                          aria-label="Remove animation frame"
                          onClick={() =>
                            setAnimFramesDraft((prev) => prev.filter((_, idx) => idx !== fIdx))
                          }
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              className="button button-accent"
              data-testid="ts-ws-save-props-btn"
              onClick={handleSaveTileProperties}
            >
              {t('tsw.applyTileProps')}
            </button>
          </div>
        ) : (
          <p className="panel-note">{t('tsw.noTilesMatch')}</p>
        )}
      </div>
    </aside>
  )
}
