import { useEffect, useMemo, useState } from 'react'
import {
  getDefaultTileAnchor,
  getTilesetSources,
  resolveTileDefinitionSourceAssetId,
  type Id,
  type ProjectDocument,
  type TileAlternativeDefinition,
  type TileAnchor,
  type TileAnimationFrameRef,
  type TileCollisionSpec,
  type TileRotation,
  type TileTerrainRule,
  type TilesetAsset,
  type TilesetTerrainSet,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  DEFAULT_TERRAIN_COLORS,
  createTerrainInTileset,
  resolveDefinitionTerrainRule,
  resolveTilesetTerrains,
  setTileTerrainRuleInTileset,
} from '../../tilemap/terrainRules'
import {
  addAlternativeToTileInTileset,
  deleteAlternativeInTileInTileset,
  deleteTileDefinitionInDocument,
  duplicateTileDefinitionInDocument,
  reorderTilesetDefinitionsInDocument,
  trimTileDefinitionsInDocument,
  updateAlternativeInTileInTileset,
  updateTileDefinitionInTileset,
} from '../../tilemap/tilemapEngine'
import { NumericInput } from '../../input/NumericInput'
import { PeeringMatrixEditor } from './PeeringMatrixEditor'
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
  readonly onOpenAutotileDrawer?: () => void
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
  onOpenAutotileDrawer,
  onClose,
}: TilePropertiesPopoverProps) {
  const t = useStudioText()
  const [tileNameDraft, setTileNameDraft] = useState('')
  const [boundsXDraft, setBoundsXDraft] = useState(0)
  const [boundsYDraft, setBoundsYDraft] = useState(0)
  const [boundsWDraft, setBoundsWDraft] = useState(16)
  const [boundsHDraft, setBoundsHDraft] = useState(16)
  const [spanColsDraft, setSpanColsDraft] = useState(1)
  const [spanRowsDraft, setSpanRowsDraft] = useState(1)
  const [originXDraft, setOriginXDraft] = useState(0)
  const [originYDraft, setOriginYDraft] = useState(0)
  const [ySortOriginDraft, setYSortOriginDraft] = useState(0)
  const [anchorDraft, setAnchorDraft] = useState<TileAnchor>('bottom-left')
  const [collisionShapeDraft, setCollisionShapeDraft] = useState<'none' | 'full' | 'custom'>('none')
  const [tagsDraft, setTagsDraft] = useState('')
  const [customPropsDraft, setCustomPropsDraft] = useState('')
  const [terrainEnabledDraft, setTerrainEnabledDraft] = useState(false)
  const [terrainIdDraft, setTerrainIdDraft] = useState<Id | '__new__'>('__new__')
  const [terrainNameDraft, setTerrainNameDraft] = useState(() => t('tsw.terrainDefaultName'))
  const [peeringDraft, setPeeringDraft] = useState<(Id | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ])
  const [weightDraft, setWeightDraft] = useState(1)
  const [animFramesDraft, setAnimFramesDraft] = useState<TileAnimationFrameRef[]>([])

  const terrains = useMemo<TilesetTerrainSet[]>(
    () => resolveTilesetTerrains(resolvedTileset),
    [resolvedTileset],
  )
  const terrainColorById = useMemo(() => {
    const map = new Map<Id, string>()
    terrains.forEach((tr) => map.set(tr.id, tr.color))
    return map
  }, [terrains])

  const primarySelectedTile = useMemo(() => {
    if (selectedTileIds.length !== 1) return null
    return displayDefs.find((d) => d.id === selectedTileIds[0]) ?? null
  }, [displayDefs, selectedTileIds])

  const selectedIndex =
    selectedTileIds.length === 1 ? displayDefs.findIndex((d) => d.id === selectedTileIds[0]) : -1

  const defaultAnchor = getDefaultTileAnchor(resolvedTileset?.slicingMode)

  const resolvedSourceLabel = useMemo(() => {
    if (!resolvedTileset || !primarySelectedTile) return null
    const sourceAssetId = resolveTileDefinitionSourceAssetId(resolvedTileset, primarySelectedTile)
    if (!sourceAssetId) return null
    const binding = getTilesetSources(resolvedTileset).find(
      (s) => s.id === primarySelectedTile.sourceId || s.sourceAssetId === sourceAssetId,
    )
    const srcAsset = documentModel.tilesetSources?.[sourceAssetId]
    return binding?.name ?? srcAsset?.name ?? null
  }, [documentModel.tilesetSources, primarySelectedTile, resolvedTileset])

  useEffect(() => {
    if (!primarySelectedTile) {
      setTileNameDraft('')
      setBoundsXDraft(0)
      setBoundsYDraft(0)
      setBoundsWDraft(16)
      setBoundsHDraft(16)
      setSpanColsDraft(1)
      setSpanRowsDraft(1)
      setOriginXDraft(0)
      setOriginYDraft(0)
      setYSortOriginDraft(0)
      setAnchorDraft(defaultAnchor)
      setCollisionShapeDraft('none')
      setTagsDraft('')
      setCustomPropsDraft('')
      setTerrainEnabledDraft(false)
      const fallbackTerrain = terrains[0]
      setTerrainIdDraft(fallbackTerrain?.id ?? '__new__')
      setTerrainNameDraft(fallbackTerrain?.name ?? t('tsw.terrainDefaultName'))
      setPeeringDraft([null, null, null, null, null, null, null, null])
      setWeightDraft(1)
      setAnimFramesDraft([])
      return
    }
    setTileNameDraft(primarySelectedTile.name)
    setBoundsXDraft(primarySelectedTile.x)
    setBoundsYDraft(primarySelectedTile.y)
    setBoundsWDraft(primarySelectedTile.width)
    setBoundsHDraft(primarySelectedTile.height)
    setSpanColsDraft(Math.max(1, primarySelectedTile.cellSpan?.cols ?? 1))
    setSpanRowsDraft(Math.max(1, primarySelectedTile.cellSpan?.rows ?? 1))
    setOriginXDraft(primarySelectedTile.renderingOrigin?.x ?? 0)
    setOriginYDraft(primarySelectedTile.renderingOrigin?.y ?? 0)
    setYSortOriginDraft(primarySelectedTile.ySortOrigin ?? 0)
    setAnchorDraft(primarySelectedTile.anchor ?? defaultAnchor)
    if (primarySelectedTile.collision?.solid) {
      setCollisionShapeDraft(primarySelectedTile.collision.shape === 'custom' ? 'custom' : 'full')
    } else {
      setCollisionShapeDraft('none')
    }
    setTagsDraft((primarySelectedTile.collision?.tags ?? []).join(', '))
    setCustomPropsDraft(serializeCustomDataText(primarySelectedTile.customData))
    const resolvedRule = resolveDefinitionTerrainRule(primarySelectedTile, terrains)
    if (resolvedRule) {
      const matched = terrains.find((tr) => tr.id === resolvedRule.terrainId)
      setTerrainEnabledDraft(true)
      setTerrainIdDraft(matched?.id ?? '__new__')
      setTerrainNameDraft(matched?.name ?? t('tsw.terrainDefaultName'))
      setPeeringDraft([...resolvedRule.peering])
      setWeightDraft(resolvedRule.weight ?? 1)
    } else {
      setTerrainEnabledDraft(false)
      const fallbackTerrain = terrains[0]
      setTerrainIdDraft(fallbackTerrain?.id ?? '__new__')
      setTerrainNameDraft(fallbackTerrain?.name ?? t('tsw.terrainDefaultName'))
      setPeeringDraft([null, null, null, null, null, null, null, null])
      setWeightDraft(1)
    }
    setAnimFramesDraft(
      (primarySelectedTile.animation ?? []).map((f) => ({
        tileId: f.tileId,
        durationMs: f.durationMs,
      })),
    )
  }, [defaultAnchor, primarySelectedTile, terrains])

  if (!open) return null

  const activeTerrainObj =
    terrainIdDraft !== '__new__'
      ? terrains.find((tr) => tr.id === terrainIdDraft) ?? null
      : null

  const handleSaveTileProperties = () => {
    if (!resolvedTileset || selectedTileIds.length === 0) return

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
    let targetTerrainId: Id | null = null

    if (terrainEnabledDraft) {
      const cleanName = terrainNameDraft.trim() || t('tsw.terrainDefaultName')
      const matchedByName = resolveTilesetTerrains(nextDoc.tilesets?.[resolvedTileset.id]).find(
        (tr) => tr.name.toLowerCase() === cleanName.toLowerCase(),
      )
      if (matchedByName) {
        targetTerrainId = matchedByName.id
      } else {
        const created = createTerrainInTileset(nextDoc, resolvedTileset.id, {
          name: cleanName,
          color: DEFAULT_TERRAIN_COLORS[terrains.length % DEFAULT_TERRAIN_COLORS.length],
          mode: 'blob47',
        })
        nextDoc = created.document
        targetTerrainId = created.terrain?.id ?? null
      }
    }

    for (const tileId of selectedTileIds) {
      const spanChanged =
        spanColsDraft > 1 || spanRowsDraft > 1
          ? { cols: Math.max(1, spanColsDraft), rows: Math.max(1, spanRowsDraft) }
          : null
      const originChanged =
        originXDraft !== 0 || originYDraft !== 0 ? { x: originXDraft, y: originYDraft } : null
      nextDoc = updateTileDefinitionInTileset(nextDoc, resolvedTileset.id, tileId, {
        ...(selectedTileIds.length === 1
          ? {
              name: tileNameDraft,
              x: boundsXDraft,
              y: boundsYDraft,
              width: boundsWDraft,
              height: boundsHDraft,
              cellSpan: spanChanged,
              renderingOrigin: originChanged,
              ySortOrigin: ySortOriginDraft !== 0 ? ySortOriginDraft : null,
            }
          : {}),
        anchor: anchorDraft,
        collision,
        ...(selectedTileIds.length === 1 ? { customData: parsedCustom } : {}),
        ...(selectedTileIds.length === 1
          ? { animation: animFramesDraft.length > 0 ? animFramesDraft : undefined }
          : {}),
      })

      if (terrainEnabledDraft && targetTerrainId) {
        const mappedPeering = peeringDraft.map((slotId) =>
          slotId === '__self__' ? targetTerrainId : slotId,
        )
        const rule: TileTerrainRule = {
          terrainId: targetTerrainId,
          peering: mappedPeering,
          weight: Math.max(0.1, Math.min(100, weightDraft)),
        }
        nextDoc = setTileTerrainRuleInTileset(nextDoc, resolvedTileset.id, tileId, rule)
      } else {
        nextDoc = setTileTerrainRuleInTileset(nextDoc, resolvedTileset.id, tileId, null)
      }
    }
    onCommitDocument(nextDoc, t('tsw.history.updateProps'))
    onNotify(t('tsw.toast.propsSaved'))
  }

  const cyclePeeringSlot = (peeringIndex: number) => {
    const activeTargetId = activeTerrainObj?.id ?? '__self__'
    const cycleOrder: Array<Id | null> = [null, activeTargetId]
    for (const tr of terrains) {
      if (tr.id !== activeTargetId) cycleOrder.push(tr.id)
    }
    setPeeringDraft((prev) => {
      const next = [...prev]
      const current = next[peeringIndex] ?? null
      const idx = cycleOrder.indexOf(current)
      next[peeringIndex] = cycleOrder[(idx + 1) % cycleOrder.length] ?? null
      return next
    })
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
                      t('tsw.history.reorderTile'),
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
                      t('tsw.history.reorderTile'),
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
                    onCommitDocument(res.document, t('tsw.history.dupTile'))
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
                      t('tsw.history.delTile'),
                    )
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ) : null}

            {primarySelectedTile ? (
              <>
                <div className="tile-ws-head">
                  <span className="tile-ws-meta tabular" data-testid="ts-ws-tile-coords-meta">
                    ({boundsXDraft}, {boundsYDraft}) · {boundsWDraft}×{boundsHDraft}
                    {primarySelectedTile.atlasCoords
                      ? ` · ${t('tsw.atlasCoordsMeta', {
                          col: primarySelectedTile.atlasCoords.col,
                          row: primarySelectedTile.atlasCoords.row,
                        })}`
                      : ''}
                    {resolvedSourceLabel ? ` · ${resolvedSourceLabel}` : ''}
                  </span>
                  {resolveTileDefinitionSourceAssetId(resolvedTileset, primarySelectedTile) ? (
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="ts-ws-tile-trim-btn"
                      onClick={() =>
                        onCommitDocument(
                          trimTileDefinitionsInDocument(documentModel, resolvedTileset.id, [
                            primarySelectedTile.id,
                          ]),
                          t('tsw.history.trimBounds'),
                        )
                      }
                    >
                      <span>{t('tsw.trimRegion')}</span>
                    </button>
                  ) : null}
                </div>
                <div className="tile-ws-form-grid">
                  <label>
                    <span>X</span>
                    <NumericInput
                      min={0}
                      max={4096}
                      value={boundsXDraft}
                      data-testid="ts-ws-tile-x"
                      commitOnValidChange
                      onCommit={setBoundsXDraft}
                    />
                  </label>
                  <label>
                    <span>Y</span>
                    <NumericInput
                      min={0}
                      max={4096}
                      value={boundsYDraft}
                      data-testid="ts-ws-tile-y"
                      commitOnValidChange
                      onCommit={setBoundsYDraft}
                    />
                  </label>
                  <label>
                    <span>{t('tsw.widthShort')}</span>
                    <NumericInput
                      min={1}
                      max={4096}
                      value={boundsWDraft}
                      data-testid="ts-ws-tile-w"
                      commitOnValidChange
                      onCommit={setBoundsWDraft}
                    />
                  </label>
                  <label>
                    <span>{t('tsw.heightShort')}</span>
                    <NumericInput
                      min={1}
                      max={4096}
                      value={boundsHDraft}
                      data-testid="ts-ws-tile-h"
                      commitOnValidChange
                      onCommit={setBoundsHDraft}
                    />
                  </label>
                </div>

                <div className="tile-ws-subblock">
                  <span className="tile-ws-meta">
                    {t('tsw.cellSpanLabel')} &amp; {t('tsw.renderingOriginLabel')}
                  </span>
                  <div className="tile-ws-form-grid tile-ws-form-grid-3">
                    <label>
                      <span>{t('tsw.cellSpanLabel')} W</span>
                      <NumericInput
                        min={1}
                        max={32}
                        value={spanColsDraft}
                        data-testid="ts-ws-tile-span-cols"
                        commitOnValidChange
                        onCommit={setSpanColsDraft}
                      />
                    </label>
                    <label>
                      <span>{t('tsw.cellSpanLabel')} H</span>
                      <NumericInput
                        min={1}
                        max={32}
                        value={spanRowsDraft}
                        data-testid="ts-ws-tile-span-rows"
                        commitOnValidChange
                        onCommit={setSpanRowsDraft}
                      />
                    </label>
                    <label>
                      <span>{t('tsw.ySortOriginLabel')}</span>
                      <NumericInput
                        min={-1024}
                        max={1024}
                        value={ySortOriginDraft}
                        data-testid="ts-ws-tile-ysort"
                        commitOnValidChange
                        onCommit={setYSortOriginDraft}
                      />
                    </label>
                    <label>
                      <span>{t('fx.param.positionX')}</span>
                      <NumericInput
                        min={-1024}
                        max={1024}
                        value={originXDraft}
                        data-testid="ts-ws-tile-origin-x"
                        commitOnValidChange
                        onCommit={setOriginXDraft}
                      />
                    </label>
                    <label>
                      <span>{t('fx.param.positionY')}</span>
                      <NumericInput
                        min={-1024}
                        max={1024}
                        value={originYDraft}
                        data-testid="ts-ws-tile-origin-y"
                        commitOnValidChange
                        onCommit={setOriginYDraft}
                      />
                    </label>
                  </div>
                </div>

                <label>
                  <span>{t('tsw.anchorLabel')}</span>
                  <select
                    value={anchorDraft}
                    data-testid="ts-ws-tile-anchor-select"
                    onChange={(e) => setAnchorDraft(e.target.value as TileAnchor)}
                  >
                    <option value="bottom-left">{t('tsw.anchorBottomLeft')}</option>
                    <option value="top-left">{t('tsw.anchorTopLeft')}</option>
                    <option value="bottom-center">{t('tsw.anchorBottomCenter')}</option>
                    <option value="center">{t('tsw.anchorCenter')}</option>
                  </select>
                </label>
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
            ) : (
              <label>
                <span>{t('tsw.anchorLabel')}</span>
                <select
                  value={anchorDraft}
                  data-testid="ts-ws-tile-anchor-select"
                  onChange={(e) => setAnchorDraft(e.target.value as TileAnchor)}
                >
                  <option value="bottom-left">{t('tsw.anchorBottomLeft')}</option>
                  <option value="top-left">{t('tsw.anchorTopLeft')}</option>
                  <option value="bottom-center">{t('tsw.anchorBottomCenter')}</option>
                  <option value="center">{t('tsw.anchorCenter')}</option>
                </select>
              </label>
            )}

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
              <div className="tile-ws-head">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={terrainEnabledDraft}
                    data-testid="ts-ws-terrain-enable"
                    onChange={(e) => setTerrainEnabledDraft(e.target.checked)}
                  />
                  <span>{t('tmw.autotile.peeringTitle')}</span>
                </label>
                {onOpenAutotileDrawer ? (
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-open-autotile-btn"
                    onClick={onOpenAutotileDrawer}
                  >
                    <Icon name="wand" />
                    <span>{t('tmw.autotile.openStudio')}</span>
                  </button>
                ) : null}
              </div>

              {terrainEnabledDraft ? (
                <>
                  {terrains.length > 0 ? (
                    <label>
                      <span>{t('tmw.autotile.tabTerrain')}</span>
                      <select
                        value={terrainIdDraft}
                        data-testid="ts-ws-terrain-select"
                        onChange={(e) => {
                          const val = e.target.value
                          if (val === '__new__') {
                            setTerrainIdDraft('__new__')
                            setTerrainNameDraft('')
                          } else {
                            setTerrainIdDraft(val)
                            const found = terrains.find((tr) => tr.id === val)
                            if (found) setTerrainNameDraft(found.name)
                          }
                        }}
                      >
                        {terrains.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.name} ({tr.mode})
                          </option>
                        ))}
                        <option value="__new__">{t('tsw.newTerrainOption')}</option>
                      </select>
                    </label>
                  ) : null}

                  <label>
                    <span>{t('tsw.terrainNameLabel')}</span>
                    <input
                      type="text"
                      value={terrainNameDraft}
                      placeholder={t('tmw.autotile.terrainNamePlaceholder')}
                      data-testid="ts-ws-terrain-name"
                      onChange={(e) => {
                        const val = e.target.value
                        setTerrainNameDraft(val)
                        const match = terrains.find(
                          (tr) => tr.name.toLowerCase() === val.trim().toLowerCase(),
                        )
                        setTerrainIdDraft(match ? match.id : '__new__')
                      }}
                    />
                  </label>

                  <PeeringMatrixEditor
                    peering={peeringDraft}
                    mode={activeTerrainObj?.mode ?? 'blob47'}
                    terrainColorById={terrainColorById}
                    selfColor={
                      activeTerrainObj?.color ??
                      DEFAULT_TERRAIN_COLORS[terrains.length % DEFAULT_TERRAIN_COLORS.length]
                    }
                    fallbackColor={activeTerrainObj?.color ?? DEFAULT_TERRAIN_COLORS[0]}
                    onSlotClick={cyclePeeringSlot}
                    testIdPrefix="ts-ws-terrain-"
                    containerTestId="ts-ws-terrain-peering"
                    compact
                  />

                  <div className="tile-ws-btn-row compact">
                    <label className="tile-ws-weight-inline">
                      <span>{t('tmw.autotile.weightLabel')}</span>
                      <NumericInput
                        min={0.1}
                        max={100}
                        step={0.5}
                        integer={false}
                        value={weightDraft}
                        data-testid="ts-ws-terrain-weight"
                        commitOnValidChange
                        onCommit={setWeightDraft}
                      />
                    </label>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="ts-ws-terrain-clear"
                      onClick={() => {
                        setTerrainEnabledDraft(false)
                        setPeeringDraft([null, null, null, null, null, null, null, null])
                      }}
                    >
                      {t('tmw.autotile.presetClear')}
                    </button>
                  </div>
                </>
              ) : null}
            </div>

            {primarySelectedTile ? (
              <div className="tile-ws-subblock" data-testid="ts-ws-alternatives-section">
                <div className="tile-ws-head">
                  <span>{t('tsw.alternativesTitle')}</span>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ts-ws-alt-add"
                    onClick={() => {
                      const res = addAlternativeToTileInTileset(
                        documentModel,
                        resolvedTileset.id,
                        primarySelectedTile.id,
                      )
                      if (res.alternativeId) {
                        onCommitDocument(res.document, t('tsw.history.addAlt'))
                      }
                    }}
                  >
                    <Icon name="plus" />
                    <span>{t('tsw.addAlternativeBtn')}</span>
                  </button>
                </div>
                {primarySelectedTile.alternatives && primarySelectedTile.alternatives.length > 0 ? (
                  <div className="tile-ws-alt-list" data-testid="ts-ws-alt-list">
                    {primarySelectedTile.alternatives.map((alt: TileAlternativeDefinition, aIdx: number) => (
                      <div
                        key={alt.id}
                        className="tile-ws-alt-row"
                        data-testid={`ts-ws-alt-row-${aIdx}`}
                      >
                        <TileThumbCanvas
                          doc={documentModel}
                          tilesetId={resolvedTileset.id}
                          tileId={primarySelectedTile.id}
                          flipX={Boolean(alt.flipX)}
                          flipY={Boolean(alt.flipY)}
                          rotation={alt.rotation ?? 0}
                          transpose={Boolean(alt.transpose)}
                          alternativeId={alt.id}
                          size={22}
                        />
                        <button
                          type="button"
                          className={`mini-button ${alt.flipX ? 'active' : ''}`}
                          data-testid={`ts-ws-alt-fliph-${aIdx}`}
                          title={t('tmw.flipH')}
                          onClick={() =>
                            onCommitDocument(
                              updateAlternativeInTileInTileset(
                                documentModel,
                                resolvedTileset.id,
                                primarySelectedTile.id,
                                alt.id,
                                { flipX: !alt.flipX },
                              ),
                              t('tsw.history.flipHAlt'),
                            )
                          }
                        >
                          H
                        </button>
                        <button
                          type="button"
                          className={`mini-button ${alt.flipY ? 'active' : ''}`}
                          data-testid={`ts-ws-alt-flipv-${aIdx}`}
                          title={t('tmw.flipV')}
                          onClick={() =>
                            onCommitDocument(
                              updateAlternativeInTileInTileset(
                                documentModel,
                                resolvedTileset.id,
                                primarySelectedTile.id,
                                alt.id,
                                { flipY: !alt.flipY },
                              ),
                              t('tsw.history.flipVAlt'),
                            )
                          }
                        >
                          V
                        </button>
                        <button
                          type="button"
                          className={`mini-button ${alt.transpose ? 'active' : ''}`}
                          data-testid={`ts-ws-alt-transpose-${aIdx}`}
                          title={t('tmw.transpose')}
                          onClick={() =>
                            onCommitDocument(
                              updateAlternativeInTileInTileset(
                                documentModel,
                                resolvedTileset.id,
                                primarySelectedTile.id,
                                alt.id,
                                { transpose: !alt.transpose },
                              ),
                              t('tsw.history.transposeAlt'),
                            )
                          }
                        >
                          T
                        </button>
                        <button
                          type="button"
                          className={`mini-button ${(alt.rotation ?? 0) !== 0 ? 'active' : ''}`}
                          data-testid={`ts-ws-alt-rot-${aIdx}`}
                          title={t('tmw.rotate90')}
                          onClick={() =>
                            onCommitDocument(
                              updateAlternativeInTileInTileset(
                                documentModel,
                                resolvedTileset.id,
                                primarySelectedTile.id,
                                alt.id,
                                { rotation: (((alt.rotation ?? 0) + 90) % 360) as TileRotation },
                              ),
                              t('tsw.history.rotAlt'),
                            )
                          }
                        >
                          {alt.rotation ?? 0}°
                        </button>
                        <NumericInput
                          min={0.1}
                          max={100}
                          step={0.5}
                          integer={false}
                          value={alt.probability ?? 1}
                          data-testid={`ts-ws-alt-prob-${aIdx}`}
                          commitOnValidChange
                          onCommit={(probability) =>
                            onCommitDocument(
                              updateAlternativeInTileInTileset(
                                documentModel,
                                resolvedTileset.id,
                                primarySelectedTile.id,
                                alt.id,
                                { probability },
                              ),
                              t('tsw.history.probAlt'),
                            )
                          }
                        />
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`ts-ws-alt-del-${aIdx}`}
                          aria-label={t('tsw.deleteTileVariantAria')}
                          onClick={() =>
                            onCommitDocument(
                              deleteAlternativeInTileInTileset(
                                documentModel,
                                resolvedTileset.id,
                                primarySelectedTile.id,
                                alt.id,
                              ),
                              t('tsw.history.delAlt'),
                            )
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

            {primarySelectedTile ? (
              <div className="tile-ws-subblock" data-testid="ts-ws-anim-section">
                <div className="tile-ws-head">
                  <span>{t('tsw.tileAnimationTitle')}</span>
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
                          aria-label={t('tsw.removeAnimFrameAria')}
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
