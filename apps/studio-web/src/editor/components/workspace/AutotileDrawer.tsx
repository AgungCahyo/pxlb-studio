import { useEffect, useMemo, useState } from 'react'
import {
  autotileModeToTerrainSetMode,
  resolveTilesetTerrainGroups,
  type AutotileRuleMode,
  type Id,
  type ProjectDocument,
  type TerrainSetMode,
  type TilesetAsset,
  type TilesetNineSliceTemplate,
  type TilesetTerrainSet,
  type TilesetTerrainSetGroup,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  DEFAULT_TERRAIN_COLORS,
  addTerrainToSetGroupInTileset,
  applyAutotileSheetPresetInTileset,
  createNineSliceInTileset,
  createTerrainInTileset,
  createTerrainSetGroupInTileset,
  deleteNineSliceInTileset,
  deleteTerrainInTileset,
  getTerrainCoverageSummary,
  resolveDefinitionTerrainRule,
  resolveTilesetTerrains,
  setTileTerrainRuleInTileset,
  updateNineSliceInTileset,
  updateTerrainInTileset,
  updateTerrainSetGroupInTileset,
  type AutotileSheetPreset,
} from '../../tilemap/terrainRules'
import { NumericInput } from '../../input/NumericInput'
import { StudioColorField } from '../StudioColorField'
import { PeeringMatrixEditor, isPeeringSlotAllowed } from './PeeringMatrixEditor'
import { TileThumbCanvas } from './TileThumbCanvas'

// Clockwise mini dot positions (left%, top%) inside tile swatch overlay for indices 0..7
const MINI_DOT_POSITIONS: ReadonlyArray<readonly [string, string]> = [
  ['50%', '10%'], // 0: N
  ['86%', '10%'], // 1: NE
  ['90%', '50%'], // 2: E
  ['86%', '90%'], // 3: SE
  ['50%', '90%'], // 4: S
  ['14%', '90%'], // 5: SW
  ['10%', '50%'], // 6: W
  ['14%', '10%'], // 7: NW
]

const NINE_SLICE_LABELS = ['TL', 'T', 'TR', 'L', 'C', 'R', 'BL', 'B', 'BR'] as const

export interface AutotileDrawerProps {
  readonly open: boolean
  readonly documentModel: ProjectDocument
  readonly resolvedTileset: TilesetAsset | null
  readonly displayDefs: readonly TilesetTileDefinition[]
  readonly selectedTileIds: readonly Id[]
  readonly activeTerrainId: Id | null
  readonly activeNineSliceId: Id | null
  readonly onSelectTerrainId: (id: Id | null) => void
  readonly onSelectNineSliceId: (id: Id | null) => void
  readonly onSelectTileIds: (ids: readonly Id[]) => void
  readonly onPaintWithTerrain: (terrainId: Id) => void
  readonly onPaintWithNineSlice: (nineSliceId: Id) => void
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onNotify: (msg: string) => void
  readonly onClose: () => void
}

export function AutotileDrawer({
  open,
  documentModel,
  resolvedTileset,
  displayDefs,
  selectedTileIds,
  activeTerrainId,
  activeNineSliceId,
  onSelectTerrainId,
  onSelectNineSliceId,
  onSelectTileIds,
  onPaintWithTerrain,
  onPaintWithNineSlice,
  onCommitDocument,
  onNotify,
  onClose,
}: AutotileDrawerProps) {
  const t = useStudioText()
  const [studioTab, setStudioTab] = useState<'terrain' | 'nineslice'>('terrain')
  const [selectedSetId, setSelectedSetId] = useState<Id | null>(null)
  const [newTerrainName, setNewTerrainName] = useState('')
  const [newTerrainMode, setNewTerrainMode] = useState<AutotileRuleMode>('blob47')
  const [renameTerrainDraft, setRenameTerrainDraft] = useState('')
  const [peeringBrushId, setPeeringBrushId] = useState<Id | null>(null)
  const [newNineSliceName, setNewNineSliceName] = useState('')
  const [renameNineSliceDraft, setRenameNineSliceDraft] = useState('')
  const [activeNineSliceSlot, setActiveNineSliceSlot] = useState<number>(0)

  const terrainGroups = useMemo<readonly TilesetTerrainSetGroup[]>(
    () => (resolvedTileset ? resolveTilesetTerrainGroups(resolvedTileset) : []),
    [resolvedTileset],
  )
  const activeTerrainGroup = useMemo<TilesetTerrainSetGroup | null>(() => {
    if (selectedSetId) {
      const hit = terrainGroups.find((g) => g.id === selectedSetId)
      if (hit) return hit
    }
    return terrainGroups[0] ?? null
  }, [terrainGroups, selectedSetId])

  const terrains = useMemo<TilesetTerrainSet[]>(
    () => resolveTilesetTerrains(resolvedTileset),
    [resolvedTileset],
  )
  const terrainColorById = useMemo(() => {
    const map = new Map<Id, string>()
    terrains.forEach((tr) => map.set(tr.id, tr.color))
    return map
  }, [terrains])

  const selectedTerrain = useMemo<TilesetTerrainSet | null>(() => {
    if (activeTerrainId) {
      const hit = terrains.find((tr) => tr.id === activeTerrainId)
      if (hit) return hit
    }
    return terrains[0] ?? null
  }, [terrains, activeTerrainId])

  const nineSlices = useMemo<readonly TilesetNineSliceTemplate[]>(
    () => resolvedTileset?.nineSlices ?? [],
    [resolvedTileset?.nineSlices],
  )

  const selectedNineSlice = useMemo<TilesetNineSliceTemplate | null>(() => {
    if (activeNineSliceId) {
      const hit = nineSlices.find((ns) => ns.id === activeNineSliceId)
      if (hit) return hit
    }
    return nineSlices[0] ?? null
  }, [nineSlices, activeNineSliceId])

  const primaryTileId = selectedTileIds[0] ?? displayDefs[0]?.id ?? null
  const primaryTile = useMemo(
    () => (primaryTileId ? displayDefs.find((d) => d.id === primaryTileId) ?? null : null),
    [displayDefs, primaryTileId],
  )

  const primaryTileRule = useMemo(
    () => (primaryTile ? resolveDefinitionTerrainRule(primaryTile, terrains) : null),
    [primaryTile, terrains],
  )

  useEffect(() => {
    setRenameTerrainDraft(selectedTerrain?.name ?? '')
    if (selectedTerrain) {
      setPeeringBrushId((prev) => {
        if (prev === null || terrains.some((tr) => tr.id === prev)) {
          return prev ?? selectedTerrain.id
        }
        return selectedTerrain.id
      })
    } else {
      setPeeringBrushId(null)
    }
  }, [selectedTerrain?.id, selectedTerrain?.name, terrains])

  useEffect(() => {
    setRenameNineSliceDraft(selectedNineSlice?.name ?? '')
  }, [selectedNineSlice?.id, selectedNineSlice?.name])

  if (!open) return null

  const coverage =
    resolvedTileset && selectedTerrain
      ? getTerrainCoverageSummary(resolvedTileset, selectedTerrain.id)
      : null

  const handleCreateTerrainSetGroup = () => {
    if (!resolvedTileset) return
    const res = createTerrainSetGroupInTileset(documentModel, resolvedTileset.id, {
      name: t('tmw.autotile.defaultTerrainSetName', { n: terrainGroups.length + 1 }),
      mode: autotileModeToTerrainSetMode(newTerrainMode),
    })
    if (!res.terrainSet) return
    onCommitDocument(
      res.document,
      t('tmw.autotile.history.createSet', { name: res.terrainSet.name }),
    )
    setSelectedSetId(res.terrainSet.id)
  }

  const handleCreateTerrain = () => {
    if (!resolvedTileset) return
    const fallbackName = t('tmw.autotile.defaultTerrainName', { n: terrains.length + 1 })
    const cleanName = newTerrainName.trim() || fallbackName
    const color = DEFAULT_TERRAIN_COLORS[terrains.length % DEFAULT_TERRAIN_COLORS.length]
    const targetGroup = resolvedTileset.terrainSets?.find((g) => g.id === activeTerrainGroup?.id)
    if (targetGroup) {
      const res = addTerrainToSetGroupInTileset(documentModel, resolvedTileset.id, targetGroup.id, {
        name: cleanName,
        color,
      })
      if (res.terrain) {
        onCommitDocument(
          res.document,
          t('tmw.autotile.history.createTerrain', { name: res.terrain.name }),
        )
        onSelectTerrainId(res.terrain.id)
        setPeeringBrushId(res.terrain.id)
        setNewTerrainName('')
        return
      }
    }
    const res = createTerrainInTileset(documentModel, resolvedTileset.id, {
      name: cleanName,
      color,
      mode: newTerrainMode,
    })
    if (!res.terrain) return
    onCommitDocument(
      res.document,
      t('tmw.autotile.history.createTerrain', { name: res.terrain.name }),
    )
    onSelectTerrainId(res.terrain.id)
    setPeeringBrushId(res.terrain.id)
    setNewTerrainName('')
  }

  const handleCommitTerrainRename = () => {
    if (!resolvedTileset || !selectedTerrain) return
    const trimmed = renameTerrainDraft.trim()
    if (!trimmed || trimmed === selectedTerrain.name) {
      setRenameTerrainDraft(selectedTerrain.name)
      return
    }
    onCommitDocument(
      updateTerrainInTileset(documentModel, resolvedTileset.id, selectedTerrain.id, {
        name: trimmed,
      }),
      t('tmw.autotile.history.renameTerrain'),
    )
  }

  const handleDeleteTerrain = () => {
    if (!resolvedTileset || !selectedTerrain) return
    const nextDoc = deleteTerrainInTileset(documentModel, resolvedTileset.id, selectedTerrain.id)
    onCommitDocument(
      nextDoc,
      t('tmw.autotile.history.deleteTerrain', { name: selectedTerrain.name }),
    )
    const remaining = resolveTilesetTerrains(nextDoc.tilesets?.[resolvedTileset.id])
    onSelectTerrainId(remaining[0]?.id ?? null)
  }

  const handleApplyPreset = (preset: AutotileSheetPreset) => {
    if (!resolvedTileset || !selectedTerrain) return
    const startIdx = primaryTile ? Math.max(0, displayDefs.findIndex((d) => d.id === primaryTile.id)) : 0
    const nextDoc = applyAutotileSheetPresetInTileset(
      documentModel,
      resolvedTileset.id,
      selectedTerrain.id,
      preset,
      startIdx,
    )
    if (nextDoc !== documentModel) {
      onCommitDocument(nextDoc, t('tmw.autotile.history.applyPreset', { preset }))
      onNotify(`${selectedTerrain.name}: ${preset}`)
    }
  }

  const handleTogglePeeringSlot = (peeringIndex: number) => {
    if (!resolvedTileset || !selectedTerrain || !primaryTile) return
    if (!isPeeringSlotAllowed(peeringIndex, selectedTerrain.mode)) return

    const baseRule =
      primaryTileRule && primaryTileRule.terrainId === selectedTerrain.id
        ? primaryTileRule
        : {
            terrainId: selectedTerrain.id,
            peering: [null, null, null, null, null, null, null, null] as (Id | null)[],
            weight: 1,
          }
    const nextPeering = [...baseRule.peering]
    const brushTarget = peeringBrushId ?? selectedTerrain.id
    if (nextPeering[peeringIndex] === brushTarget) {
      nextPeering[peeringIndex] = null
    } else {
      nextPeering[peeringIndex] = brushTarget
    }

    const nextDoc = setTileTerrainRuleInTileset(
      documentModel,
      resolvedTileset.id,
      primaryTile.id,
      {
        terrainId: selectedTerrain.id,
        peering: nextPeering,
        ...(baseRule.weight !== undefined ? { weight: baseRule.weight } : {}),
      },
    )
    onCommitDocument(nextDoc, t('tmw.autotile.history.updatePeering'))
  }

  const handleAssignCenterTerrain = (tileId: Id) => {
    if (!resolvedTileset || !selectedTerrain) return
    const def = displayDefs.find((d) => d.id === tileId)
    if (!def) return
    const existing = resolveDefinitionTerrainRule(def, terrains)
    if (existing?.terrainId === selectedTerrain.id) return
    const nextDoc = setTileTerrainRuleInTileset(documentModel, resolvedTileset.id, tileId, {
      terrainId: selectedTerrain.id,
      peering: existing?.peering ?? [null, null, null, null, null, null, null, null],
      weight: existing?.weight ?? 1,
    })
    onCommitDocument(nextDoc, t('tmw.autotile.history.assignTile'))
  }

  const handleUpdateWeight = (weight: number) => {
    if (!resolvedTileset || !selectedTerrain || !primaryTile) return
    const baseRule =
      primaryTileRule && primaryTileRule.terrainId === selectedTerrain.id
        ? primaryTileRule
        : {
            terrainId: selectedTerrain.id,
            peering: [null, null, null, null, null, null, null, null] as (Id | null)[],
          }
    onCommitDocument(
      setTileTerrainRuleInTileset(documentModel, resolvedTileset.id, primaryTile.id, {
        ...baseRule,
        weight: Math.max(0.1, Math.min(100, weight)),
      }),
      t('tmw.autotile.history.updateWeight'),
    )
  }

  const handleClearTileRule = () => {
    if (!resolvedTileset || !primaryTile) return
    onCommitDocument(
      setTileTerrainRuleInTileset(documentModel, resolvedTileset.id, primaryTile.id, null),
      t('tmw.autotile.history.clearRule'),
    )
  }

  const handleCreateNineSlice = () => {
    if (!resolvedTileset) return
    const res = createNineSliceInTileset(documentModel, resolvedTileset.id, {
      name:
        newNineSliceName.trim() ||
        t('tmw.autotile.defaultNineSliceName', { n: nineSlices.length + 1 }),
      tileIds: displayDefs.length >= 9 ? displayDefs.slice(0, 9).map((d) => d.id) : undefined,
    })
    if (!res.nineSlice) return
    onCommitDocument(
      res.document,
      t('tmw.autotile.history.createNineSlice', { name: res.nineSlice.name }),
    )
    onSelectNineSliceId(res.nineSlice.id)
    setNewNineSliceName('')
  }

  const handleCommitNineSliceRename = () => {
    if (!resolvedTileset || !selectedNineSlice) return
    const trimmed = renameNineSliceDraft.trim()
    if (!trimmed || trimmed === selectedNineSlice.name) {
      setRenameNineSliceDraft(selectedNineSlice.name)
      return
    }
    onCommitDocument(
      updateNineSliceInTileset(documentModel, resolvedTileset.id, selectedNineSlice.id, {
        name: trimmed,
      }),
      t('tmw.autotile.history.renameNineSlice'),
    )
  }

  const handleAssignNineSliceSlot = (slotIdx: number, tileId: Id | null) => {
    if (!resolvedTileset || !selectedNineSlice) return
    const nextIds = [...selectedNineSlice.tileIds]
    nextIds[slotIdx] = tileId
    onCommitDocument(
      updateNineSliceInTileset(documentModel, resolvedTileset.id, selectedNineSlice.id, {
        tileIds: nextIds,
      }),
      t('tmw.autotile.history.updateNineSliceSlot'),
    )
  }

  return (
    <section
      className="tile-ws-autotile-drawer bevel-panel"
      data-testid="tm-ws-autotile-panel"
      aria-label={t('tmw.autotile.title')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="tile-ws-drawer-head">
        <div className="tile-ws-drawer-title">
          <Icon name="wand" />
          <span>{t('tmw.autotile.title')}</span>
        </div>

        <div className="tile-ws-btn-row compact" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'terrain'}
            className={`mini-button ${studioTab === 'terrain' ? 'active' : ''}`}
            data-testid="tm-ws-autotile-tab-terrain"
            onClick={() => setStudioTab('terrain')}
          >
            {t('tmw.autotile.tabTerrain')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'nineslice'}
            className={`mini-button ${studioTab === 'nineslice' ? 'active' : ''}`}
            data-testid="tm-ws-autotile-tab-nineslice"
            onClick={() => setStudioTab('nineslice')}
          >
            {t('tmw.autotile.tabNineSlice')}
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="tm-ws-autotile-close"
            aria-label={t('tmw.cancelPaste')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div className="tile-ws-autotile-subnote">{t('tmw.autotile.diffHint')}</div>

      {!resolvedTileset ? (
        <div className="tile-ws-empty-state">
          <p className="panel-note">{t('tmw.autotile.noTileset')}</p>
        </div>
      ) : studioTab === 'terrain' ? (
        <div className="tile-ws-autotile-body">
          {/* LEFT: Terrain Sets & Presets */}
          <div className="tile-ws-autotile-col">
            <div className="tile-ws-terrain-set-bar" data-testid="tm-ws-terrain-set-bar">
              {terrainGroups.length > 0 ? (
                <>
                  <select
                    value={activeTerrainGroup?.id ?? ''}
                    aria-label={t('tmw.autotile.terrainSetLabel')}
                    data-testid="tm-ws-terrain-set-select"
                    onChange={(e) => {
                      const nextSetId = e.target.value
                      setSelectedSetId(nextSetId)
                      const grp = terrainGroups.find((g) => g.id === nextSetId)
                      if (grp?.terrains[0]) onSelectTerrainId(grp.terrains[0].id)
                    }}
                  >
                    {terrainGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.terrains.length})
                      </option>
                    ))}
                  </select>
                  {activeTerrainGroup && resolvedTileset.terrainSets?.some((g) => g.id === activeTerrainGroup.id) ? (
                    <select
                      value={activeTerrainGroup.mode}
                      aria-label={t('tmw.autotile.terrainSetModeAria')}
                      data-testid="tm-ws-terrain-set-mode"
                      onChange={(e) =>
                        onCommitDocument(
                          updateTerrainSetGroupInTileset(
                            documentModel,
                            resolvedTileset.id,
                            activeTerrainGroup.id,
                            { mode: e.target.value as TerrainSetMode },
                          ),
                          t('tmw.autotile.history.setGroupMode'),
                        )
                      }
                    >
                      <option value="corners-and-sides">{t('tmw.autotile.modeBlob47')}</option>
                      <option value="sides">{t('tmw.autotile.modeEdge4')}</option>
                      <option value="corners">{t('tmw.autotile.modeCorner')}</option>
                    </select>
                  ) : null}
                </>
              ) : (
                <span className="tile-ws-meta">{t('tmw.autotile.terrainSetLabel')}</span>
              )}
              <button
                type="button"
                className="mini-button"
                data-testid="tm-ws-add-terrain-set-btn"
                onClick={handleCreateTerrainSetGroup}
              >
                <Icon name="plus" />
                <span>{t('tmw.autotile.addSetBtn')}</span>
              </button>
            </div>

            <div className="tile-ws-autotile-create-row">
              <input
                type="text"
                value={newTerrainName}
                placeholder={t('tmw.autotile.terrainNamePlaceholder')}
                data-testid="tm-ws-new-terrain-name"
                onChange={(e) => setNewTerrainName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateTerrain()
                }}
              />
              <select
                value={newTerrainMode}
                aria-label={t('tmw.autotile.modeAria')}
                data-testid="tm-ws-new-terrain-mode"
                onChange={(e) => setNewTerrainMode(e.target.value as AutotileRuleMode)}
              >
                <option value="blob47">{t('tmw.autotile.modeBlob47')}</option>
                <option value="edge4">{t('tmw.autotile.modeEdge4')}</option>
                <option value="corner">{t('tmw.autotile.modeCorner')}</option>
              </select>
              <button
                type="button"
                className="mini-button active"
                data-testid="tm-ws-add-terrain-btn"
                onClick={handleCreateTerrain}
              >
                <Icon name="plus" />
                <span>{t('tmw.autotile.addTerrain')}</span>
              </button>
            </div>

            {terrains.length === 0 ? (
              <p className="panel-note">{t('tmw.autotile.emptyTerrains')}</p>
            ) : (
              <div className="tile-ws-terrain-list" data-testid="tm-ws-terrain-list">
                {terrains.map((tr) => {
                  const active = selectedTerrain?.id === tr.id
                  const sum = getTerrainCoverageSummary(resolvedTileset, tr.id)
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      className={`tile-ws-terrain-item ${active ? 'active' : ''}`}
                      data-testid={`tm-ws-terrain-item-${tr.id}`}
                      onClick={() => onSelectTerrainId(tr.id)}
                    >
                      <span
                        className="tile-ws-terrain-swatch"
                        style={{ backgroundColor: tr.color }}
                      />
                      <span className="tile-ws-terrain-item-name">{tr.name}</span>
                      <span className="tile-ws-meta tabular">
                        {tr.mode} · {sum.uniqueMasks}/{sum.expectedMasks}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {selectedTerrain ? (
              <div className="tile-ws-subblock">
                <div className="tile-ws-terrain-edit-row">
                  <StudioColorField
                    label={selectedTerrain.name}
                    value={selectedTerrain.color}
                    onChange={(color) =>
                      onCommitDocument(
                        updateTerrainInTileset(
                          documentModel,
                          resolvedTileset.id,
                          selectedTerrain.id,
                          { color },
                        ),
                        t('tmw.autotile.history.terrainColor'),
                      )
                    }
                  />
                  <input
                    type="text"
                    value={renameTerrainDraft}
                    data-testid="tm-ws-edit-terrain-name"
                    onChange={(e) => setRenameTerrainDraft(e.target.value)}
                    onBlur={handleCommitTerrainRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                  <select
                    value={selectedTerrain.mode}
                    data-testid="tm-ws-edit-terrain-mode"
                    onChange={(e) =>
                      onCommitDocument(
                        updateTerrainInTileset(
                          documentModel,
                          resolvedTileset.id,
                          selectedTerrain.id,
                          { mode: e.target.value as AutotileRuleMode },
                        ),
                        t('tmw.autotile.history.terrainMode'),
                      )
                    }
                  >
                    <option value="blob47">{t('tmw.autotile.modeBlob47')}</option>
                    <option value="edge4">{t('tmw.autotile.modeEdge4')}</option>
                    <option value="corner">{t('tmw.autotile.modeCorner')}</option>
                  </select>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="tm-ws-del-terrain-btn"
                    aria-label={t('tmw.autotile.deleteTerrainAria')}
                    onClick={handleDeleteTerrain}
                  >
                    <Icon name="trash" />
                  </button>
                </div>

                {coverage ? (
                  <div className="tile-ws-meta tabular">
                    {t('tmw.autotile.coverage', {
                      mapped: coverage.mappedTiles,
                      unique: coverage.uniqueMasks,
                      expected: coverage.expectedMasks,
                    })}
                  </div>
                ) : null}

                <div className="tile-ws-presets-block">
                  <span className="tile-ws-meta">{t('tmw.autotile.presetsLabel')}</span>
                  <div className="tile-ws-btn-row compact">
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="tm-ws-preset-blob47"
                      onClick={() => handleApplyPreset('blob47-seq')}
                    >
                      {t('tmw.autotile.presetBlob47')}
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="tm-ws-preset-edge16"
                      onClick={() => handleApplyPreset('edge16-seq')}
                    >
                      {t('tmw.autotile.presetEdge16')}
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="tm-ws-preset-minimal13"
                      onClick={() => handleApplyPreset('minimal13-seq')}
                    >
                      {t('tmw.autotile.presetMinimal13')}
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="tm-ws-preset-clear"
                      onClick={() => handleApplyPreset('clear')}
                    >
                      {t('tmw.autotile.presetClear')}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="button button-accent"
                  data-testid="tm-ws-autotile-paint-btn"
                  onClick={() => {
                    onPaintWithTerrain(selectedTerrain.id)
                    onClose()
                  }}
                >
                  <Icon name="wand" />
                  <span>{t('tmw.autotile.paintTerrainBtn')}</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* RIGHT: Tile Picker + 3x3 Peering Pad */}
          <div className="tile-ws-autotile-editor-col">
            <div className="tile-ws-autotile-tile-grid" data-testid="tm-ws-autotile-tile-grid">
              {displayDefs.map((def, idx) => {
                const rule = resolveDefinitionTerrainRule(def, terrains)
                const isSelected = primaryTile?.id === def.id
                const centerColor = rule ? terrainColorById.get(rule.terrainId) : undefined
                return (
                  <button
                    key={def.id}
                    type="button"
                    className={`tile-ws-autotile-tile ${isSelected ? 'active' : ''}`}
                    data-testid={`tm-ws-autotile-tile-${idx}`}
                    title={`${def.name} (${def.width}×${def.height})`}
                    onClick={() => {
                      onSelectTileIds([def.id])
                      handleAssignCenterTerrain(def.id)
                    }}
                  >
                    <TileThumbCanvas
                      doc={documentModel}
                      tilesetId={resolvedTileset.id}
                      tileId={def.id}
                      size={40}
                    />
                    {rule ? (
                      <span className="tile-ws-peering-overlay" aria-hidden="true">
                        {centerColor ? (
                          <span
                            className="tile-ws-peering-dot is-center"
                            style={{ backgroundColor: centerColor }}
                          />
                        ) : null}
                        {rule.peering.map((slotTerrainId, pIdx) => {
                          if (!slotTerrainId) return null
                          const col = terrainColorById.get(slotTerrainId)
                          if (!col) return null
                          const [lx, ty] = MINI_DOT_POSITIONS[pIdx]!
                          return (
                            <span
                              key={pIdx}
                              className="tile-ws-peering-dot"
                              style={{ left: lx, top: ty, backgroundColor: col }}
                            />
                          )
                        })}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            {selectedTerrain && primaryTile ? (
              <div className="tile-ws-peering-inspector">
                <div className="tile-ws-peering-pad-wrap">
                  <div className="tile-ws-meta">{t('tmw.autotile.peeringTitle')}</div>
                  <PeeringMatrixEditor
                    peering={
                      primaryTileRule?.terrainId === selectedTerrain.id
                        ? primaryTileRule.peering
                        : [null, null, null, null, null, null, null, null]
                    }
                    mode={selectedTerrain.mode}
                    terrainColorById={terrainColorById}
                    centerActive={primaryTileRule?.terrainId === selectedTerrain.id}
                    centerTitle={primaryTile.name}
                    centerContent={
                      <TileThumbCanvas
                        doc={documentModel}
                        tilesetId={resolvedTileset.id}
                        tileId={primaryTile.id}
                        size={36}
                      />
                    }
                    onCenterClick={() => handleAssignCenterTerrain(primaryTile.id)}
                    onSlotClick={handleTogglePeeringSlot}
                    testIdPrefix="tm-ws-peering-"
                    containerTestId="tm-ws-peering-pad"
                  />
                </div>

                <div className="tile-ws-peering-meta-col">
                  <div className="tile-ws-meta">{t('tmw.autotile.peeringBrushLabel')}</div>
                  <div className="tile-ws-btn-row compact">
                    {terrains.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        className={`mini-button ${peeringBrushId === tr.id ? 'active' : ''}`}
                        data-testid={`tm-ws-peering-brush-${tr.id}`}
                        onClick={() => setPeeringBrushId(tr.id)}
                      >
                        <span
                          className="tile-ws-terrain-swatch"
                          style={{ backgroundColor: tr.color }}
                        />
                        <span>{tr.name}</span>
                      </button>
                    ))}
                  </div>

                  <label className="tile-ws-scale-row">
                    <span>{t('tmw.autotile.weightLabel')}</span>
                    <NumericInput
                      min={0.1}
                      max={100}
                      step={0.5}
                      integer={false}
                      value={
                        primaryTileRule?.terrainId === selectedTerrain.id
                          ? (primaryTileRule.weight ?? 1)
                          : 1
                      }
                      data-testid="tm-ws-tile-weight-input"
                      commitOnValidChange
                      onCommit={handleUpdateWeight}
                    />
                  </label>

                  <button
                    type="button"
                    className="mini-button"
                    data-testid="tm-ws-tile-clear-rule-btn"
                    disabled={!primaryTileRule}
                    onClick={handleClearTileRule}
                  >
                    <Icon name="trash" />
                    <span>{t('tmw.autotile.clearRule')}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        /* 9-SLICE TEMPLATES TAB */
        <div className="tile-ws-autotile-body">
          <div className="tile-ws-autotile-col">
            <div className="tile-ws-autotile-create-row">
              <input
                type="text"
                value={newNineSliceName}
                placeholder={t('tmw.autotile.ninesliceNamePlaceholder')}
                data-testid="tm-ws-new-nineslice-name"
                onChange={(e) => setNewNineSliceName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateNineSlice()
                }}
              />
              <button
                type="button"
                className="mini-button active"
                data-testid="tm-ws-add-nineslice-btn"
                onClick={handleCreateNineSlice}
              >
                <Icon name="plus" />
                <span>{t('tmw.autotile.addTerrain')}</span>
              </button>
            </div>

            {nineSlices.length === 0 ? (
              <p className="panel-note">{t('tmw.autotile.emptyNineSlices')}</p>
            ) : (
              <div className="tile-ws-terrain-list" data-testid="tm-ws-nineslice-list">
                {nineSlices.map((ns) => (
                  <button
                    key={ns.id}
                    type="button"
                    className={`tile-ws-terrain-item ${
                      selectedNineSlice?.id === ns.id ? 'active' : ''
                    }`}
                    data-testid={`tm-ws-nineslice-item-${ns.id}`}
                    onClick={() => onSelectNineSliceId(ns.id)}
                  >
                    <Icon name="rect" />
                    <span className="tile-ws-terrain-item-name">{ns.name}</span>
                    <span className="tile-ws-meta tabular">
                      {ns.tileIds.filter((id) => id !== null).length}/9
                    </span>
                  </button>
                ))}
              </div>
            )}

            {selectedNineSlice ? (
              <div className="tile-ws-subblock">
                <div className="tile-ws-terrain-edit-row">
                  <input
                    type="text"
                    value={renameNineSliceDraft}
                    data-testid="tm-ws-edit-nineslice-name"
                    onChange={(e) => setRenameNineSliceDraft(e.target.value)}
                    onBlur={handleCommitNineSliceRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="tm-ws-del-nineslice-btn"
                    aria-label={t('tmw.autotile.deleteNineSliceAria')}
                    onClick={() => {
                      const nextDoc = deleteNineSliceInTileset(
                        documentModel,
                        resolvedTileset.id,
                        selectedNineSlice.id,
                      )
                      onCommitDocument(
                        nextDoc,
                        t('tmw.autotile.history.deleteNineSlice', { name: selectedNineSlice.name }),
                      )
                      onSelectNineSliceId(
                        nextDoc.tilesets?.[resolvedTileset.id]?.nineSlices?.[0]?.id ?? null,
                      )
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                </div>

                <div className="tile-ws-nineslice-grid" data-testid="tm-ws-nineslice-grid">
                  {NINE_SLICE_LABELS.map((slotLabel, idx) => {
                    const assignedTileId = selectedNineSlice.tileIds[idx] ?? null
                    const isActiveSlot = activeNineSliceSlot === idx
                    return (
                      <div
                        key={slotLabel}
                        className={`tile-ws-ns-slot ${isActiveSlot ? 'active' : ''}`}
                      >
                        <button
                          type="button"
                          className="tile-ws-ns-slot-btn"
                          data-testid={`tm-ws-ns-slot-${idx}`}
                          onClick={() => setActiveNineSliceSlot(idx)}
                        >
                          {assignedTileId ? (
                            <TileThumbCanvas
                              doc={documentModel}
                              tilesetId={resolvedTileset.id}
                              tileId={assignedTileId}
                              size={34}
                            />
                          ) : (
                            <span className="tile-ws-meta">{slotLabel}</span>
                          )}
                        </button>
                        {assignedTileId ? (
                          <button
                            type="button"
                            className="tile-ws-ns-clear"
                            data-testid={`tm-ws-ns-clear-${idx}`}
                            aria-label={t('tmw.autotile.clearSlotAria', { slot: slotLabel })}
                            onClick={() => handleAssignNineSliceSlot(idx, null)}
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>

                <p className="panel-note">{t('tmw.autotile.clickTileToFillSlot')}</p>

                <button
                  type="button"
                  className="button button-accent"
                  data-testid="tm-ws-nineslice-use-btn"
                  onClick={() => {
                    onPaintWithNineSlice(selectedNineSlice.id)
                    onClose()
                  }}
                >
                  <Icon name="rect" />
                  <span>{t('tmw.autotile.useNineSliceBtn')}</span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="tile-ws-autotile-editor-col">
            <div className="tile-ws-autotile-tile-grid" data-testid="tm-ws-nineslice-tile-grid">
              {displayDefs.map((def, idx) => {
                const slotMatches = selectedNineSlice?.tileIds[activeNineSliceSlot] === def.id
                return (
                  <button
                    key={def.id}
                    type="button"
                    className={`tile-ws-autotile-tile ${slotMatches ? 'active' : ''}`}
                    data-testid={`tm-ws-nineslice-tile-${idx}`}
                    title={def.name}
                    onClick={() => {
                      onSelectTileIds([def.id])
                      if (selectedNineSlice) {
                        handleAssignNineSliceSlot(activeNineSliceSlot, def.id)
                        setActiveNineSliceSlot((s) => (s + 1) % 9)
                      }
                    }}
                  >
                    <TileThumbCanvas
                      doc={documentModel}
                      tilesetId={resolvedTileset.id}
                      tileId={def.id}
                      size={40}
                    />
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
