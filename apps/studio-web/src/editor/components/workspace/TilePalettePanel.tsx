import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type {
  Id,
  ProjectDocument,
  TileRotation,
  TilemapCell,
  TilesetAsset,
  TilesetNineSliceTemplate,
  TilesetSlicingMode,
  TilesetTerrainSet,
  TilesetTileDefinition,
} from '@pxlb/document'
import { Icon } from '../../icons'
import { useStudioLocale, useStudioText } from '../../localeContext'
import { nextZoomStep } from '../../canvas/canvasZoom'
import type { DecodedSourceRgba } from '../../tilemap/tileBitmapCache'
import { CanvasZoomBar } from './CanvasZoomBar'
import { TileThumbCanvas } from './TileThumbCanvas'
import { TilesetSourcePreviewCanvas, type SourcePreviewViewportState } from './TilesetSourcePreviewCanvas'
import { StudioContextMenu } from '../../contextMenu/StudioContextMenu'
import { buildTilePaletteTileContextMenu } from '../../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../../contextMenu/useContextMenuLongPress'

export interface TilePalettePanelProps {
  readonly isMobileWorkspace: boolean
  readonly displayDoc: ProjectDocument
  readonly tilesets: readonly TilesetAsset[]
  readonly resolvedTileset: TilesetAsset | null
  readonly paletteDefs: readonly TilesetTileDefinition[]
  readonly filteredPaletteDefs: readonly TilesetTileDefinition[]
  readonly selectedTileIds: readonly Id[]
  readonly activeTileDef: TilesetTileDefinition | null
  readonly activeBrushCell: TilemapCell | null
  readonly searchQuery: string
  readonly paletteWidth: number
  readonly paletteCollapsed: boolean
  readonly sourcePreviewOpen: boolean
  readonly sourcePreviewActive: boolean
  readonly decodedSource: DecodedSourceRgba | null
  readonly paletteSourceViewport: SourcePreviewViewportState
  readonly checkerLight: boolean
  readonly mobileSheetOpen: boolean
  readonly mobilePaletteView: 'tiles' | 'sheet'
  readonly autotileOpen: boolean
  readonly slicerOpen: boolean
  readonly tilePropsOpen: boolean
  readonly activeTool: string
  readonly rectMode: 'fill' | 'nineSlice'
  readonly terrains: readonly TilesetTerrainSet[]
  readonly resolvedTerrainId: Id | null
  readonly nineSlices: readonly TilesetNineSliceTemplate[]
  readonly resolvedNineSliceId: Id | null
  readonly brushFlipX: boolean
  readonly brushFlipY: boolean
  readonly brushRotation: TileRotation
  readonly brushTranspose: boolean
  readonly brushAlternativeId: Id | undefined
  readonly paintLayerMode: 'replace' | 'stack'
  readonly onSearchQueryChange: (q: string) => void
  readonly onSelectTilesetId: (id: Id | null) => void
  readonly onSelectTileFromPalette: (tileId: Id, shiftKey: boolean, source?: 'palette' | 'sheet') => void
  readonly onDoubleClickTile: (tileId: Id) => void
  readonly onSetPaletteCollapsed: (collapsed: boolean) => void
  readonly onSetSourcePreviewOpen: (open: boolean) => void
  readonly onSetMobileSheetOpen: (open: boolean) => void
  readonly onSetMobilePaletteView: (view: 'tiles' | 'sheet') => void
  readonly onToggleAutotileDrawer: () => void
  readonly onToggleSlicerDrawer: () => void
  readonly onToggleTilePropsPopover: () => void
  readonly onApplyBrushTransformOp: (op: 'flip-h' | 'flip-v' | 'rotate-cw' | 'transpose' | 'reset') => void
  readonly onSelectAlternativeId: (altId: Id | undefined) => void
  readonly onSetPaintLayerMode: (mode: 'replace' | 'stack') => void
  readonly onSelectQuickTerrain: (terrainId: Id) => void
  readonly onSelectQuickNineSlice: (nineSliceId: Id) => void
  readonly onTriggerUpload: (mode: TilesetSlicingMode) => void
  readonly onCreateFrom2D: () => void
  readonly onCreateEmptyTileset: () => void
  readonly onResizerPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
}

export function TilePalettePanel({
  isMobileWorkspace,
  displayDoc,
  tilesets,
  resolvedTileset,
  paletteDefs,
  filteredPaletteDefs,
  selectedTileIds,
  activeTileDef,
  activeBrushCell,
  searchQuery,
  paletteWidth,
  paletteCollapsed,
  sourcePreviewOpen,
  sourcePreviewActive,
  decodedSource,
  paletteSourceViewport,
  checkerLight,
  mobileSheetOpen,
  mobilePaletteView,
  autotileOpen,
  slicerOpen,
  tilePropsOpen,
  activeTool,
  rectMode,
  terrains,
  resolvedTerrainId,
  nineSlices,
  resolvedNineSliceId,
  brushFlipX,
  brushFlipY,
  brushRotation,
  brushTranspose,
  brushAlternativeId,
  paintLayerMode,
  onSearchQueryChange,
  onSelectTilesetId,
  onSelectTileFromPalette,
  onDoubleClickTile,
  onSetPaletteCollapsed,
  onSetSourcePreviewOpen,
  onSetMobileSheetOpen,
  onSetMobilePaletteView,
  onToggleAutotileDrawer,
  onToggleSlicerDrawer,
  onToggleTilePropsPopover,
  onApplyBrushTransformOp,
  onSelectAlternativeId,
  onSetPaintLayerMode,
  onSelectQuickTerrain,
  onSelectQuickNineSlice,
  onTriggerUpload,
  onCreateFrom2D,
  onCreateEmptyTileset,
  onResizerPointerDown,
}: TilePalettePanelProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const activeAlternatives = activeTileDef?.alternatives ?? []
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()
  const hasTransformApplied =
    brushFlipX || brushFlipY || brushRotation !== 0 || brushTranspose

  useEffect(() => {
    if (!resolvedTileset) setContextMenu(null)
  }, [resolvedTileset])

  const openTileContextMenu = (
    def: TilesetTileDefinition,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
    source: 'palette' | 'sheet' = 'palette',
  ) => {
    setContextMenu(
      buildTilePaletteTileContextMenu({
        locale,
        anchor,
        tileName: def.name,
        hasTransformApplied,
        returnFocusTo,
        actions: {
          onSelectTile: () => onSelectTileFromPalette(def.id, false, source),
          onEditProperties: () => {
            onSelectTileFromPalette(def.id, false, source)
            if (!tilePropsOpen) onToggleTilePropsPopover()
          },
          onFlipH: () => {
            onSelectTileFromPalette(def.id, false, source)
            onApplyBrushTransformOp('flip-h')
          },
          onFlipV: () => {
            onSelectTileFromPalette(def.id, false, source)
            onApplyBrushTransformOp('flip-v')
          },
          onRotateCw: () => {
            onSelectTileFromPalette(def.id, false, source)
            onApplyBrushTransformOp('rotate-cw')
          },
          onResetTransform: () => {
            onSelectTileFromPalette(def.id, false, source)
            onApplyBrushTransformOp('reset')
          },
        },
      }),
    )
  }

  const renderEmptyPaletteCta = () => (
    <div className="tile-ws-empty-cta">
      <p className="panel-note">{t('tsw.emptyTilesets')}</p>
      <div className="tile-ws-btn-row">
        <button
          type="button"
          className="button button-accent"
          data-testid="tm-ws-empty-upload-btn"
          onClick={() => onTriggerUpload('grid')}
        >
          <Icon name="image" />
          <span>{t('tsw.uploadSheet')}</span>
        </button>
        <button
          type="button"
          className="button"
          data-testid="tm-ws-empty-upload-atlas-btn"
          onClick={() => onTriggerUpload('atlas')}
        >
          <Icon name="selection" />
          <span>{t('tsw.importAtlasBtn')}</span>
        </button>
        <button
          type="button"
          className="button"
          data-testid="tm-ws-empty-from-2d-btn"
          onClick={onCreateFrom2D}
        >
          <Icon name="tiles" />
          <span>{t('tsw.fromCanvas')}</span>
        </button>
        <button
          type="button"
          className="button"
          data-testid="tm-ws-empty-new-btn"
          onClick={onCreateEmptyTileset}
        >
          <Icon name="plus" />
          <span>{t('tsw.newEmptyTileset')}</span>
        </button>
      </div>
    </div>
  )

  const renderTransformButtons = () => (
    <div className="tile-ws-btn-row compact">
      <button
        type="button"
        className={`mini-button ${brushFlipX ? 'active' : ''}`}
        data-testid="tm-ws-flip-h"
        aria-label={`${t('tmw.flipH')} (H)`}
        title={`${t('tmw.flipH')} (H)`}
        onClick={() => onApplyBrushTransformOp('flip-h')}
      >
        <Icon name="flip-h" />
      </button>
      <button
        type="button"
        className={`mini-button ${brushFlipY ? 'active' : ''}`}
        data-testid="tm-ws-flip-v"
        aria-label={`${t('tmw.flipV')} (F)`}
        title={`${t('tmw.flipV')} (F)`}
        onClick={() => onApplyBrushTransformOp('flip-v')}
      >
        <Icon name="flip-v" />
      </button>
      <button
        type="button"
        className={`mini-button ${brushRotation !== 0 ? 'active' : ''}`}
        data-testid="tm-ws-rotate-90"
        aria-label={`${t('tmw.rotate90')} (R)`}
        title={`${t('tmw.rotate90')} (R)`}
        onClick={() => onApplyBrushTransformOp('rotate-cw')}
      >
        <Icon name="rotate-cw" />
      </button>
      <button
        type="button"
        className={`mini-button ${brushTranspose ? 'active' : ''}`}
        data-testid="tm-ws-transpose"
        aria-label={t('tmw.transpose')}
        title={t('tmw.transpose')}
        onClick={() => onApplyBrushTransformOp('transpose')}
      >
        <span>T</span>
      </button>
      <button
        type="button"
        className="mini-button"
        data-testid="tm-ws-reset-transform"
        aria-label={`${t('tmw.resetTransform')} (0)`}
        title={`${t('tmw.resetTransform')} (0)`}
        onClick={() => onApplyBrushTransformOp('reset')}
      >
        <Icon name="restore" />
      </button>
    </div>
  )

  const renderTileGrid = () => {
    if (!resolvedTileset) return null
    if (filteredPaletteDefs.length === 0) {
      return <p className="panel-note">{t('tsw.noTilesMatch')}</p>
    }
    return (
      <div className="tile-ws-library-grid" data-testid="tm-ws-tile-grid">
        {filteredPaletteDefs.map((def, idx) => {
          const active = selectedTileIds.includes(def.id)
          const hasTerrain = Boolean(def.terrainMask || def.terrainRule)
          const hasAnim = Boolean(def.animation && def.animation.length > 0)
          const spanLabel =
            def.cellSpan && (def.cellSpan.cols > 1 || def.cellSpan.rows > 1)
              ? ` · ${def.cellSpan.cols}×${def.cellSpan.rows}`
              : ''
          const longPressTile = bindTouchLongPress((x, y, target) =>
            openTileContextMenu(def, { clientX: x, clientY: y }, target, 'palette'),
          )
          return (
            <button
              key={def.id}
              type="button"
              className={`tile-ws-thumb-card ${active ? 'active' : ''}`}
              data-testid={`tm-ws-tile-${idx}`}
              data-tile-id={def.id}
              title={`${def.name} (${def.width}×${def.height}${spanLabel})`}
              aria-label={def.name}
              aria-pressed={active}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                openTileContextMenu(def, { clientX: e.clientX, clientY: e.clientY }, e.currentTarget, 'palette')
              }}
              onKeyDown={(e) => {
                if (!isContextMenuKeyEvent(e)) return
                e.preventDefault()
                e.stopPropagation()
                openTileContextMenu(def, getKeyboardContextAnchor(e.currentTarget), e.currentTarget, 'palette')
              }}
              onPointerDown={longPressTile.onPointerDown}
              onPointerMove={longPressTile.onPointerMove}
              onPointerUp={longPressTile.onPointerUp}
              onPointerCancel={longPressTile.onPointerCancel}
              onClick={(e) => {
                if (consumeSuppressedClick()) return
                onSelectTileFromPalette(def.id, e.shiftKey, 'palette')
              }}
              onDoubleClick={() => onDoubleClickTile(def.id)}
            >
              <TileThumbCanvas
                doc={displayDoc}
                tilesetId={resolvedTileset.id}
                tileId={def.id}
                size={48}
              />
              {hasTerrain || hasAnim ? (
                <span className="tile-ws-thumb-badges" aria-hidden="true">
                  {hasTerrain ? <i className="is-terrain" /> : null}
                  {hasAnim ? <i className="is-anim" /> : null}
                </span>
              ) : null}
              <span className="tile-ws-thumb-name">{def.name}</span>
            </button>
          )
        })}
      </div>
    )
  }

  if (isMobileWorkspace) {
    return (
      <section
        className={`tile-ws-mobile-sheet bevel-panel ${mobileSheetOpen ? 'is-open' : 'is-collapsed'}`}
        data-testid="tm-ws-mobile-sheet"
        aria-label={t('tmw.paletteTitle')}
      >
        <div className="tile-ws-mobile-sheet-bar">
          <button
            type="button"
            className="mini-button tile-ws-sheet-toggle"
            data-testid="tm-ws-sheet-toggle"
            aria-expanded={mobileSheetOpen}
            onClick={() => onSetMobileSheetOpen(!mobileSheetOpen)}
          >
            {activeBrushCell ? (
              <TileThumbCanvas
                doc={displayDoc}
                tilesetId={activeBrushCell.tilesetId}
                tileId={activeBrushCell.tileId}
                flipX={activeBrushCell.flipX}
                flipY={activeBrushCell.flipY}
                rotation={activeBrushCell.rotation}
                transpose={Boolean(activeBrushCell.transpose)}
                alternativeId={activeBrushCell.alternativeId}
                size={24}
              />
            ) : (
              <Icon name="tiles" />
            )}
            <span className="tile-ws-mobile-sheet-title">
              {t('tmw.tab.palette')} ({paletteDefs.length})
            </span>
            <Icon name={mobileSheetOpen ? 'down' : 'up'} />
          </button>

          <div className="tile-ws-btn-row compact">
            {resolvedTileset ? (
              <>
                <button
                  type="button"
                  className={`mini-button ${paintLayerMode === 'stack' ? 'active' : ''}`}
                  data-testid="tm-ws-paint-stack"
                  aria-pressed={paintLayerMode === 'stack'}
                  title={t('tmw.paintModeStack')}
                  onClick={() =>
                    onSetPaintLayerMode(paintLayerMode === 'stack' ? 'replace' : 'stack')
                  }
                >
                  <Icon name="plus" />
                </button>
                <button
                  type="button"
                  className={`mini-button ${brushRotation !== 0 ? 'active' : ''}`}
                  data-testid="tm-ws-mobile-rotate"
                  aria-label={t('tmw.rotate90')}
                  onClick={() => onApplyBrushTransformOp('rotate-cw')}
                >
                  <Icon name="rotate-cw" />
                </button>
                <button
                  type="button"
                  className={`mini-button ${tilePropsOpen ? 'active' : ''}`}
                  data-testid="tm-ws-edit-tile-btn"
                  aria-pressed={tilePropsOpen}
                  aria-label={t('tmw.editTileBtn')}
                  disabled={selectedTileIds.length === 0}
                  onClick={onToggleTilePropsPopover}
                >
                  <Icon name="edit" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              className={`mini-button ${autotileOpen ? 'active' : ''}`}
              data-testid="tm-ws-open-autotile-btn"
              aria-pressed={autotileOpen}
              aria-label={t('tmw.autotileBtn')}
              onClick={onToggleAutotileDrawer}
            >
              <Icon name="wand" />
            </button>
            <button
              type="button"
              className={`mini-button ${slicerOpen ? 'active' : ''}`}
              data-testid="tm-ws-open-slicer-btn"
              aria-pressed={slicerOpen}
              aria-label={t('tmw.sliceAndManage')}
              onClick={onToggleSlicerDrawer}
            >
              <Icon name="sliders" />
            </button>
          </div>
        </div>

        {mobileSheetOpen ? (
          <div className="tile-ws-mobile-sheet-body">
            {tilesets.length === 0 ? (
              renderEmptyPaletteCta()
            ) : (
              <>
                <div className="tile-ws-mobile-sheet-controls">
                  <div
                    className="tile-ws-mobile-subtabs"
                    role="tablist"
                    aria-label={t('tmw.paletteTitle')}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mobilePaletteView === 'tiles'}
                      className={`mini-button ${mobilePaletteView === 'tiles' ? 'active' : ''}`}
                      data-testid="tm-ws-mobile-subtab-tiles"
                      onClick={() => onSetMobilePaletteView('tiles')}
                    >
                      <Icon name="tiles" />
                      <span>
                        {t('tmw.mobilePaletteTilesTab')} ({paletteDefs.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mobilePaletteView === 'sheet'}
                      className={`mini-button ${mobilePaletteView === 'sheet' ? 'active' : ''}`}
                      data-testid="tm-ws-mobile-subtab-sheet"
                      onClick={() => onSetMobilePaletteView('sheet')}
                    >
                      <Icon name="image" />
                      <span>{t('tmw.mobilePaletteSheetTab')}</span>
                    </button>
                  </div>
                  <select
                    value={resolvedTileset?.id ?? ''}
                    aria-label={t('tmw.tilesetSelectAria')}
                    data-testid="tm-ws-tileset-select"
                    onChange={(e) => onSelectTilesetId(e.target.value)}
                  >
                    {tilesets.map((ts) => (
                      <option key={ts.id} value={ts.id}>
                        {ts.name} ({ts.tileWidth}×{ts.tileHeight})
                      </option>
                    ))}
                  </select>
                </div>

                {mobilePaletteView === 'tiles' ? (
                  <>
                    <div className="tile-ws-mobile-filter-row">
                      <input
                        type="search"
                        value={searchQuery}
                        placeholder={t('tsw.searchTilesPlaceholder')}
                        data-testid="tm-ws-tile-search"
                        onChange={(e) => onSearchQueryChange(e.target.value)}
                      />
                      {renderTransformButtons()}
                    </div>
                    {renderTileGrid()}
                  </>
                ) : (
                  <div className="tile-ws-mobile-source-wrap">
                    <div className="tile-ws-mobile-source-bar">
                      {decodedSource ? (
                        <span className="tile-ws-meta tabular">
                          {decodedSource.width}×{decodedSource.height}px
                        </span>
                      ) : (
                        <span className="tile-ws-meta">{t('tmw.sourcePreviewTitle')}</span>
                      )}
                      {decodedSource ? (
                        <CanvasZoomBar
                          zoom={paletteSourceViewport.zoom}
                          testIdPrefix="tm-ws-source"
                          onStep={(direction) =>
                            paletteSourceViewport.applyZoomAt(
                              nextZoomStep(paletteSourceViewport.zoom, direction),
                            )
                          }
                          onSetZoom={(next) => paletteSourceViewport.applyZoomAt(next)}
                          onFit={paletteSourceViewport.fitToViewport}
                        />
                      ) : null}
                    </div>
                    <TilesetSourcePreviewCanvas
                      viewport={paletteSourceViewport}
                      decodedSource={decodedSource}
                      tileset={resolvedTileset}
                      displayDefs={paletteDefs}
                      selectedTileIds={selectedTileIds}
                      checkerLight={checkerLight}
                      active={sourcePreviewActive}
                      canvasTestId="tm-ws-source-canvas"
                      viewportClassName="tile-ws-mobile-source-viewport"
                      emptyMessage={t('tsw.noSourcePreview')}
                      onSelectTileId={(tileId, shiftKey) =>
                        onSelectTileFromPalette(tileId, shiftKey, 'sheet')
                      }
                      onCanvasContextMenu={(e, hitTile) => {
                        if (!hitTile) return
                        openTileContextMenu(
                          hitTile,
                          { clientX: e.clientX, clientY: e.clientY },
                          e.currentTarget,
                          'sheet',
                        )
                      }}
                      onCanvasContextKey={(e, hitTile) => {
                        if (!hitTile) return
                        openTileContextMenu(
                          hitTile,
                          getKeyboardContextAnchor(e.currentTarget),
                          e.currentTarget,
                          'sheet',
                        )
                      }}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}
        <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
      </section>
    )
  }

  return (
    <>
      <aside
        className={`tile-ws-pane tile-ws-left bevel-panel ${paletteCollapsed ? 'is-collapsed' : ''}`}
        data-testid="tm-ws-left"
        style={{ width: `${paletteCollapsed ? 42 : paletteWidth}px` }}
      >
        {paletteCollapsed ? (
          <div className="tile-ws-collapsed-rail">
            <button
              type="button"
              className="mini-button"
              data-testid="tm-ws-palette-collapse-btn"
              aria-expanded="false"
              aria-label={t('tmw.expandPalette')}
              title={t('tmw.expandPalette')}
              onClick={() => onSetPaletteCollapsed(false)}
            >
              <Icon name="right" />
            </button>
            {activeBrushCell ? (
              <button
                type="button"
                className="tile-ws-collapsed-swatch"
                title={activeTileDef?.name ?? t('tmw.paletteTitle')}
                aria-label={t('tmw.expandPalette')}
                onClick={() => onSetPaletteCollapsed(false)}
              >
                <TileThumbCanvas
                  doc={displayDoc}
                  tilesetId={activeBrushCell.tilesetId}
                  tileId={activeBrushCell.tileId}
                  flipX={activeBrushCell.flipX}
                  flipY={activeBrushCell.flipY}
                  rotation={activeBrushCell.rotation}
                  transpose={Boolean(activeBrushCell.transpose)}
                  alternativeId={activeBrushCell.alternativeId}
                  size={28}
                />
              </button>
            ) : null}
            {resolvedTileset ? (
              <button
                type="button"
                className={`mini-button ${tilePropsOpen ? 'active' : ''}`}
                data-testid="tm-ws-edit-tile-btn"
                aria-pressed={tilePropsOpen}
                aria-label={t('tmw.editTileBtn')}
                title={t('tmw.editTileBtn')}
                disabled={selectedTileIds.length === 0}
                onClick={onToggleTilePropsPopover}
              >
                <Icon name="edit" />
              </button>
            ) : null}
            <button
              type="button"
              className={`mini-button ${autotileOpen ? 'active' : ''}`}
              data-testid="tm-ws-open-autotile-btn"
              aria-pressed={autotileOpen}
              aria-label={t('tmw.autotileBtn')}
              title={t('tmw.autotileBtn')}
              onClick={onToggleAutotileDrawer}
            >
              <Icon name="wand" />
            </button>
            <button
              type="button"
              className={`mini-button ${slicerOpen ? 'active' : ''}`}
              data-testid="tm-ws-open-slicer-btn"
              aria-pressed={slicerOpen}
              aria-label={t('tmw.sliceAndManage')}
              title={t('tmw.sliceAndManage')}
              onClick={onToggleSlicerDrawer}
            >
              <Icon name="sliders" />
            </button>
          </div>
        ) : (
          <>
            <div className="tile-ws-section">
              <div className="tile-ws-head">
                <span className="inspector-section-title tile-ws-head-title">
                  {t('tmw.tab.palette')}
                  {paletteDefs.length > 0 ? (
                    <span className="tile-ws-meta tabular"> ({paletteDefs.length})</span>
                  ) : null}
                </span>
                <div className="tile-ws-btn-row compact tile-ws-head-actions">
                  <button
                    type="button"
                    className={`mini-button ${autotileOpen ? 'active' : ''}`}
                    data-testid="tm-ws-open-autotile-btn"
                    aria-pressed={autotileOpen}
                    title={t('tmw.autotileBtn')}
                    onClick={onToggleAutotileDrawer}
                  >
                    <Icon name="wand" />
                    <span>{t('tmw.autotileBtn')}</span>
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${slicerOpen ? 'active' : ''}`}
                    data-testid="tm-ws-open-slicer-btn"
                    aria-pressed={slicerOpen}
                    title={t('tmw.sliceAndManage')}
                    onClick={onToggleSlicerDrawer}
                  >
                    <Icon name="sliders" />
                    <span>{t('tmw.sliceAndManage')}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="tm-ws-palette-collapse-btn"
                    aria-expanded="true"
                    aria-label={t('tmw.collapsePalette')}
                    title={t('tmw.collapsePalette')}
                    onClick={() => onSetPaletteCollapsed(true)}
                  >
                    <Icon name="left" />
                  </button>
                </div>
              </div>

              {tilesets.length === 0 ? (
                renderEmptyPaletteCta()
              ) : (
                <>
                  <select
                    value={resolvedTileset?.id ?? ''}
                    aria-label={t('tmw.tilesetSelectAria')}
                    data-testid="tm-ws-tileset-select"
                    onChange={(e) => onSelectTilesetId(e.target.value)}
                  >
                    {tilesets.map((ts) => (
                      <option key={ts.id} value={ts.id}>
                        {ts.name} ({ts.tileWidth}×{ts.tileHeight})
                      </option>
                    ))}
                  </select>

                  <input
                    type="search"
                    value={searchQuery}
                    placeholder={t('tsw.searchTilesPlaceholder')}
                    data-testid="tm-ws-tile-search"
                    onChange={(e) => onSearchQueryChange(e.target.value)}
                  />
                </>
              )}
            </div>

            {resolvedTileset ? (
              <>
                <div className="tile-ws-section">
                  <div className="tile-ws-transform-bar">
                    <div className="tile-ws-transform-preview">
                      {activeBrushCell ? (
                        <TileThumbCanvas
                          doc={displayDoc}
                          tilesetId={activeBrushCell.tilesetId}
                          tileId={activeBrushCell.tileId}
                          flipX={activeBrushCell.flipX}
                          flipY={activeBrushCell.flipY}
                          rotation={activeBrushCell.rotation}
                          transpose={Boolean(activeBrushCell.transpose)}
                          alternativeId={activeBrushCell.alternativeId}
                          size={32}
                        />
                      ) : null}
                    </div>
                    <div className="tile-ws-active-meta">
                      <span className="tile-ws-active-name">
                        {activeTileDef?.name ?? t('tmw.paletteTitle')}
                      </span>
                      <span className="tile-ws-meta tabular">
                        {brushRotation}°{brushFlipX ? ' H' : ''}
                        {brushFlipY ? ' V' : ''}
                        {brushTranspose ? ' T' : ''}
                        {activeTileDef ? ` · ${activeTileDef.width}×${activeTileDef.height}` : ''}
                        {activeTileDef?.atlasCoords
                          ? ` · (${activeTileDef.atlasCoords.col},${activeTileDef.atlasCoords.row})`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`mini-button ${tilePropsOpen ? 'active' : ''}`}
                      data-testid="tm-ws-edit-tile-btn"
                      aria-pressed={tilePropsOpen}
                      disabled={selectedTileIds.length === 0}
                      onClick={onToggleTilePropsPopover}
                    >
                      <Icon name="edit" />
                      <span>{t('tmw.editTileBtn')}</span>
                    </button>
                  </div>

                  <div className="tile-ws-brush-controls-row">
                    {renderTransformButtons()}
                    <div
                      className="tile-ws-paint-mode-switch"
                      role="group"
                      aria-label={t('tmw.cellPlacementModeAria')}
                    >
                      <button
                        type="button"
                        className={`mini-button ${paintLayerMode === 'replace' ? 'active' : ''}`}
                        data-testid="tm-ws-paint-replace"
                        aria-pressed={paintLayerMode === 'replace'}
                        onClick={() => onSetPaintLayerMode('replace')}
                      >
                        {t('tmw.paintModeReplace')}
                      </button>
                      <button
                        type="button"
                        className={`mini-button ${paintLayerMode === 'stack' ? 'active' : ''}`}
                        data-testid="tm-ws-paint-stack"
                        aria-pressed={paintLayerMode === 'stack'}
                        onClick={() => onSetPaintLayerMode('stack')}
                      >
                        {t('tmw.paintModeStack')}
                      </button>
                    </div>
                  </div>

                  {activeAlternatives.length > 0 ? (
                    <select
                      value={brushAlternativeId ?? ''}
                      aria-label={t('tsw.alternativesTitle')}
                      data-testid="tm-ws-alt-select"
                      onChange={(e) => onSelectAlternativeId(e.target.value || undefined)}
                    >
                      <option value="">
                        {t('tmw.baseVariantOption', {
                          name: activeTileDef?.name ?? t('tmw.baseVariantLabel'),
                        })}
                      </option>
                      {activeAlternatives.map((alt) => (
                        <option key={alt.id} value={alt.id}>
                          {alt.name ?? alt.id}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  {terrains.length > 0 || nineSlices.length > 0 ? (
                    <div className="tile-ws-quick-strip" data-testid="tm-ws-terrain-strip">
                      {terrains.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          className={`mini-button ${
                            activeTool === 'terrain' && resolvedTerrainId === tr.id ? 'active' : ''
                          }`}
                          data-testid={`tm-ws-quick-terrain-${tr.id}`}
                          title={`${tr.name} (${tr.mode})`}
                          onClick={() => onSelectQuickTerrain(tr.id)}
                        >
                          <span
                            className="tile-ws-terrain-swatch"
                            style={{ backgroundColor: tr.color }}
                          />
                          <span>{tr.name}</span>
                        </button>
                      ))}
                      {nineSlices.map((ns) => (
                        <button
                          key={ns.id}
                          type="button"
                          className={`mini-button ${
                            activeTool === 'rect' &&
                            rectMode === 'nineSlice' &&
                            resolvedNineSliceId === ns.id
                              ? 'active'
                              : ''
                          }`}
                          data-testid={`tm-ws-quick-ns-${ns.id}`}
                          title={ns.name}
                          onClick={() => onSelectQuickNineSlice(ns.id)}
                        >
                          <Icon name="rect" />
                          <span>{ns.name}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div
                  className={`tile-ws-section tile-ws-source-section ${
                    sourcePreviewOpen ? 'is-open' : 'is-collapsed'
                  }`}
                  data-testid="tm-ws-source-section"
                >
                  <div className="tile-ws-head">
                    <button
                      type="button"
                      className="mini-button tile-ws-source-toggle"
                      data-testid="tm-ws-source-toggle"
                      aria-expanded={sourcePreviewOpen}
                      aria-label={
                        sourcePreviewOpen
                          ? t('tmw.sourceCollapseAria')
                          : t('tmw.sourceExpandAria')
                      }
                      onClick={() => onSetSourcePreviewOpen(!sourcePreviewOpen)}
                    >
                      <Icon name={sourcePreviewOpen ? 'down' : 'right'} />
                      <span className="inspector-section-title tile-ws-head-title">
                        {t('tmw.sourcePreviewTitle')}
                      </span>
                      {decodedSource ? (
                        <span className="tile-ws-meta tabular">
                          {decodedSource.width}×{decodedSource.height}
                        </span>
                      ) : null}
                    </button>
                    {sourcePreviewOpen && decodedSource ? (
                      <CanvasZoomBar
                        zoom={paletteSourceViewport.zoom}
                        testIdPrefix="tm-ws-source"
                        onStep={(direction) =>
                          paletteSourceViewport.applyZoomAt(
                            nextZoomStep(paletteSourceViewport.zoom, direction),
                          )
                        }
                        onSetZoom={(next) => paletteSourceViewport.applyZoomAt(next)}
                        onFit={paletteSourceViewport.fitToViewport}
                      />
                    ) : null}
                  </div>

                  {sourcePreviewOpen ? (
                    <TilesetSourcePreviewCanvas
                      viewport={paletteSourceViewport}
                      decodedSource={decodedSource}
                      tileset={resolvedTileset}
                      displayDefs={paletteDefs}
                      selectedTileIds={selectedTileIds}
                      checkerLight={checkerLight}
                      active={sourcePreviewActive}
                      canvasTestId="tm-ws-source-canvas"
                      viewportClassName="tile-ws-palette-source-viewport"
                      emptyMessage={t('tsw.noSourcePreview')}
                      onSelectTileId={(tileId, shiftKey) =>
                        onSelectTileFromPalette(tileId, shiftKey, 'sheet')
                      }
                      onCanvasContextMenu={(e, hitTile) => {
                        if (!hitTile) return
                        openTileContextMenu(
                          hitTile,
                          { clientX: e.clientX, clientY: e.clientY },
                          e.currentTarget,
                          'sheet',
                        )
                      }}
                      onCanvasContextKey={(e, hitTile) => {
                        if (!hitTile) return
                        openTileContextMenu(
                          hitTile,
                          getKeyboardContextAnchor(e.currentTarget),
                          e.currentTarget,
                          'sheet',
                        )
                      }}
                    />
                  ) : null}
                </div>

                <div className="tile-ws-section tile-ws-library-section">
                  {renderTileGrid()}
                </div>
              </>
            ) : null}
          </>
        )}
      </aside>

      {!paletteCollapsed ? (
        <div
          className="tile-ws-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('tmw.resizePaletteAria')}
          data-testid="tm-ws-palette-resizer"
          onPointerDown={onResizerPointerDown}
        />
      ) : null}
      <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
    </>
  )
}
