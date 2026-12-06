import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { PixelColorMode } from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import type { ProjectDocument } from '@pxlb/document'
import { Icon } from '../../icons'
import { currentMaxCanvasEdge } from '../../canvasLimits'
import {
  clearSelectionInWorking,
  flipWorkingBuffer,
  rotateWorkingBuffer90,
  type EditorSelection,
  type ShapeMode,
  type ToolId,
} from '../../model'
import type { AdditionalToolTab } from '../AdditionalToolsModal'
import {
  formatShortcutForDisplay,
  resolveKeyboardShortcuts,
  type ShortcutActionId,
} from '../../config/keyboardShortcuts'
import { useStudioText } from '../../localeContext'
import { isThreeDEnabled } from '../../config/featureFlags'
import type { WorkspaceViewMode } from '../../config/bottomDockLayout'
import { usePopoverDismiss } from '../usePopoverDismiss'
import { NumericInput } from '../../input/NumericInput'
import { isLightingTool } from '../../effects/lightingTools'

export interface NewDocumentDraft {
  readonly title: string
  readonly width: string
  readonly height: string
  readonly colorMode: PixelColorMode
}

export interface TopHudBarProps {
  readonly title: string
  readonly toast: string | null
  readonly tool: ToolId
  readonly shapeMode: ShapeMode
  readonly activeColor: string
  readonly previousColor: string
  readonly width: number
  readonly height: number
  readonly selection: EditorSelection | null
  readonly galleryOpen: boolean
  readonly newDocumentOpen: boolean
  readonly exportModalOpen: boolean
  readonly settingsOpen: boolean
  readonly moreToolsOpen: boolean
  readonly additionalToolsOpen: boolean
  readonly colorPickerOpen: boolean
  readonly handyJoystickOpen?: boolean | undefined
  readonly panelsManagerOpen?: boolean | undefined
  readonly activeView?: WorkspaceViewMode | undefined
  readonly onViewChange?: ((view: WorkspaceViewMode) => void) | undefined
  readonly canUndo?: boolean | undefined
  readonly canRedo?: boolean | undefined
  readonly onUndo?: (() => void) | undefined
  readonly onRedo?: (() => void) | undefined
  readonly onTogglePanelsManager?: (() => void) | undefined
  readonly keyboardShortcuts?: Partial<Record<ShortcutActionId, string>> | undefined
  readonly draft: NewDocumentDraft
  readonly onOpenGallery: () => void
  readonly onToggleNewDocument: () => void
  readonly onCloseNewDocument?: (() => void) | undefined
  readonly onSaveProject: () => void
  readonly onOpenExportModal: () => void
  readonly onToggleSettings: () => void
  readonly onSelectTool: (tool: ToolId) => void
  readonly onToggleMoreTools: () => void
  readonly onCloseMoreTools: () => void
  readonly onStartDragSwatch: (hex: string) => void
  readonly onDropSwatch: (clientX: number, clientY: number) => void
  readonly onCancelSwatchDrag: () => void
  readonly onSelectColor: (hex: string) => void
  readonly onToggleColorPicker: () => void
  readonly onChangeDraft: Dispatch<SetStateAction<NewDocumentDraft>>
  readonly onCreateDocument: () => void
  readonly onOpenAdditionalTool: (tab: AdditionalToolTab) => void
  readonly onOpenResizeDialog: () => void
  readonly onOpenGuidesDialog: () => void
  readonly onOpenPresetsDialog: () => void
  readonly onOpenProjectProperties?: (() => void) | undefined
  readonly onToggleTileset: () => void
  readonly onToggleHandyJoystick: () => void
  readonly onApplyOutline: () => void
  readonly onColorReplace: () => void
  readonly onApplyCelOperation: (
    label: string,
    op: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: { readonly clearOffCanvas?: boolean },
  ) => void
  readonly children?: ReactNode
}

export function TopHudBar({
  title,
  toast,
  tool,
  shapeMode,
  activeColor,
  previousColor,
  width,
  height,
  selection,
  galleryOpen,
  newDocumentOpen,
  exportModalOpen,
  settingsOpen,
  moreToolsOpen,
  additionalToolsOpen,
  colorPickerOpen,
  handyJoystickOpen = false,
  panelsManagerOpen = false,
  activeView = '2d',
  onViewChange,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onTogglePanelsManager,
  keyboardShortcuts,
  draft,
  onOpenGallery,
  onToggleNewDocument,
  onCloseNewDocument,
  onSaveProject,
  onOpenExportModal,
  onToggleSettings,
  onSelectTool,
  onToggleMoreTools,
  onCloseMoreTools,
  onStartDragSwatch,
  onDropSwatch,
  onCancelSwatchDrag,
  onSelectColor,
  onToggleColorPicker,
  onChangeDraft,
  onCreateDocument,
  onOpenAdditionalTool,
  onOpenResizeDialog,
  onOpenGuidesDialog,
  onOpenPresetsDialog,
  onOpenProjectProperties,
  onToggleTileset,
  onToggleHandyJoystick,
  onApplyOutline,
  onColorReplace,
  onApplyCelOperation,
  children,
}: TopHudBarProps) {
  const swatchGesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const newDocPopoverRef = useRef<HTMLDivElement | null>(null)
  const moreToolsPopoverRef = useRef<HTMLDivElement | null>(null)
  const lightingMenuRef = useRef<HTMLDivElement | null>(null)
  const lightingTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [lightingMenuOpen, setLightingMenuOpen] = useState(false)
  const [lightingPopoverPos, setLightingPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const [newDocBaseWidth, setNewDocBaseWidth] = useState(() => Number.parseInt(draft.width, 10) || 32)
  const [newDocBaseHeight, setNewDocBaseHeight] = useState(() => Number.parseInt(draft.height, 10) || 32)
  const t = useStudioText()

  useLayoutEffect(() => {
    if (!lightingMenuOpen) {
      setLightingPopoverPos(null)
      return
    }
    const updatePos = (): void => {
      const trigger = lightingTriggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const popWidth = lightingMenuRef.current?.offsetWidth || 236
      const maxLeft = Math.max(8, window.innerWidth - popWidth - 8)
      const left = Math.max(8, Math.min(maxLeft, Math.round(rect.left)))
      const top = Math.max(8, Math.round(rect.bottom + 6))
      setLightingPopoverPos({ top, left })
    }
    updatePos()
    window.addEventListener('resize', updatePos)
    return () => window.removeEventListener('resize', updatePos)
  }, [lightingMenuOpen])

  useEffect(() => {
    if (newDocumentOpen) {
      setNewDocBaseWidth(Number.parseInt(draft.width, 10) || 32)
      setNewDocBaseHeight(Number.parseInt(draft.height, 10) || 32)
    }
    // Sync committed baseline only when the popover opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newDocumentOpen])

  usePopoverDismiss({
    open: newDocumentOpen,
    popoverRef: newDocPopoverRef,
    triggerSelector: '[data-testid="new-document"]',
    onClose: onCloseNewDocument ?? onToggleNewDocument,
    autoFocusContainer: true,
  })

  usePopoverDismiss({
    open: moreToolsOpen,
    popoverRef: moreToolsPopoverRef,
    triggerSelector: '[data-testid="additional-tools"]',
    onClose: onCloseMoreTools,
    autoFocusContainer: true,
  })

  usePopoverDismiss({
    open: lightingMenuOpen,
    popoverRef: lightingMenuRef,
    triggerSelector: '[data-testid="tool-lighting-menu"]',
    onClose: () => setLightingMenuOpen(false),
    autoFocusContainer: true,
  })
  const resolvedShortcuts = resolveKeyboardShortcuts(keyboardShortcuts)
  const formatToolTip = (name: string, actionId: ShortcutActionId, suffix = ''): string => {
    const binding = resolvedShortcuts[actionId]
    if (binding === '') return suffix === '' ? name : `${name} (${suffix})`
    const display = formatShortcutForDisplay(binding)
    return suffix === '' ? `${name} (${display})` : `${name} (${display} / ${suffix})`
  }
  return (
    <header className="top-hud">
      <div className="settings-cluster" data-testid="settings-cluster">
        <button
          type="button"
          className={`icon-button ${galleryOpen ? 'active' : ''}`}
          data-testid="back"
          aria-label={t('hud.back')}
          title={t('hud.gallery')}
          onClick={onOpenGallery}
        >
          <Icon name="back" />
        </button>
        <button
          type="button"
          className={`icon-button ${newDocumentOpen ? 'active' : ''}`}
          data-testid="new-document"
          aria-label={t('hud.newDocument')}
          aria-expanded={newDocumentOpen}
          aria-haspopup="dialog"
          title={t('hud.newDocument')}
          onClick={onToggleNewDocument}
        >
          <Icon name="new" />
        </button>
        <button
          type="button"
          className="icon-button"
          data-testid="save-project"
          aria-label={t('hud.save')}
          title={t('hud.save')}
          onClick={onSaveProject}
        >
          <Icon name="save" />
        </button>
        <button
          type="button"
          className={`icon-button ${exportModalOpen ? 'active' : ''}`}
          data-testid="export-studio"
          aria-label={t('hud.export')}
          title={t('hud.export')}
          onClick={onOpenExportModal}
        >
          <Icon name="film" />
        </button>
        <span className="hud-divider" aria-hidden="true" />
        <button
          type="button"
          className={`icon-button ${settingsOpen ? 'active' : ''}`}
          data-testid="settings"
          aria-label={t('hud.settings')}
          aria-pressed={settingsOpen}
          title={t('hud.settings')}
          onClick={onToggleSettings}
        >
          <Icon name="gear" />
        </button>
        {onTogglePanelsManager ? (
          <button
            type="button"
            className={`icon-button ${panelsManagerOpen ? 'active' : ''}`}
            data-testid="workspace-panels-btn"
            aria-label={t('panelManager.hudAria')}
            aria-expanded={panelsManagerOpen}
            aria-pressed={panelsManagerOpen}
            title={t('panelManager.hudTitle')}
            onClick={onTogglePanelsManager}
          >
            <Icon name="board" />
          </button>
        ) : null}
        {onViewChange ? (
          isThreeDEnabled() ? (
            <div
              className="view-mode-switch"
              role="group"
              aria-label={t('hud.view.switcherAria')}
              data-testid="toggle-3d-view"
            >
              {(
                [
                  ['2d', t('hud.view.mode2d'), t('hud.view.title2d'), 'view-mode-2d'],
                  ['tileset', t('hud.view.modeTileset'), t('hud.view.titleTileset'), 'view-mode-tileset'],
                  ['tilemap', t('hud.view.modeTilemap'), t('hud.view.titleTilemap'), 'view-mode-tilemap'],
                  ['3d', t('hud.view.mode3d'), t('hud.view.title3d'), 'view-mode-3d'],
                ] as const
              ).map(([mode, label, tip, testId]) => (
                <button
                  key={mode}
                  type="button"
                  className={`mini-button view-mode-btn ${activeView === mode ? 'active' : ''}`}
                  data-testid={testId}
                  aria-pressed={activeView === mode}
                  title={tip}
                  onClick={() => onViewChange(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div
              className="view-mode-switch"
              role="group"
              aria-label={t('hud.view.switcherAria')}
              data-testid="tile-workspace-switch"
            >
              {(
                [
                  ['2d', t('hud.view.mode2d'), t('hud.view.title2d'), 'view-mode-pixel2d'],
                  ['tileset', t('hud.view.modeTileset'), t('hud.view.titleTileset'), 'view-mode-tileset'],
                  ['tilemap', t('hud.view.modeTilemap'), t('hud.view.titleTilemap'), 'view-mode-tilemap'],
                ] as const
              ).map(([mode, label, tip, testId]) => (
                <button
                  key={mode}
                  type="button"
                  className={`mini-button view-mode-btn ${activeView === mode ? 'active' : ''}`}
                  data-testid={testId}
                  aria-pressed={activeView === mode}
                  title={tip}
                  onClick={() => onViewChange(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
          )
        ) : null}
      </div>

      <div className="document-title" data-testid="document-title">
        {title}
      </div>

      {toast !== null ? (
        <div className="toast-banner" role="status">
          {toast}
        </div>
      ) : null}

      {activeView === 'tileset' || activeView === 'tilemap' ? (
        <div className="toolbox tile-ws-top-actions" data-testid="tile-ws-top-actions">
          <button
            type="button"
            className="tool-button"
            data-testid="tile-ws-undo"
            aria-label={t('rail.undo')}
            title={t('rail.undo')}
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Icon name="undo" />
          </button>
          <button
            type="button"
            className="tool-button"
            data-testid="tile-ws-redo"
            aria-label={t('rail.redo')}
            title={t('rail.redo')}
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Icon name="redo" />
          </button>
        </div>
      ) : (
      <nav className="toolbox" aria-label={t('hud.tools')} data-testid="toolbox">
        {(
          [
            ['move', 'move', formatToolTip(t('tool.move'), 'tool-move')],
            ['brush', 'brush', formatToolTip(t('tool.brush'), 'tool-brush')],
            ['eraser', 'eraser', formatToolTip(t('tool.eraser'), 'tool-eraser')],
            ['line', 'line', formatToolTip(t('tool.line'), 'tool-line')],
            [
              'rect',
              shapeMode.startsWith('ellipse') ? 'ellipse' : 'rect',
              formatToolTip(t('tool.shape'), 'tool-rect'),
            ],
            ['selection', 'selection', formatToolTip(t('tool.selection'), 'tool-selection')],
            ['fill', 'fill', formatToolTip(t('tool.fill'), 'tool-fill')],
            ['eyedropper', 'eyedropper', formatToolTip(t('tool.eyedropper'), 'tool-eyedropper')],
            ['liquify', 'liquify', t('tool.liquify')],
            ['pan', 'hand', formatToolTip(t('tool.hand'), 'tool-pan', 'Space')],
          ] as const
        ).map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            className={`tool-button ${tool === id ? 'active' : ''}`}
            data-testid={`tool-${id}`}
            aria-label={label}
            aria-pressed={tool === id}
            title={label}
            onClick={() => onSelectTool(id)}
          >
            <Icon name={icon} />
          </button>
        ))}

        <div className="lighting-menu-anchor">
          <button
            ref={lightingTriggerRef}
            type="button"
            className={`tool-button ${isLightingTool(tool) || lightingMenuOpen ? 'active' : ''}`}
            data-testid="tool-lighting-menu"
            aria-label={t('lightingTool.groupLabel')}
            aria-expanded={lightingMenuOpen}
            aria-haspopup="dialog"
            title={t('lightingTool.groupLabel')}
            onClick={() => setLightingMenuOpen((v) => !v)}
          >
            <Icon name={isLightingTool(tool) ? tool : 'light-brush'} />
          </button>
        </div>

        <button
          type="button"
          className="tool-button"
          data-testid="open-effects-panel"
          aria-label={t('fx.panelTitle')}
          title={t('fx.panelTitle')}
          onClick={() => onOpenAdditionalTool('post-processing')}
        >
          <Icon name="fx" />
        </button>

        <span className="hud-divider" aria-hidden="true" />

        <button
          type="button"
          className={`tool-button ${moreToolsOpen || additionalToolsOpen ? 'active' : ''}`}
          data-testid="additional-tools"
          aria-label={t('hud.additionalTools')}
          aria-expanded={moreToolsOpen}
          aria-haspopup="dialog"
          title={t('hud.extra.additionalTitle')}
          onClick={onToggleMoreTools}
        >
          <Icon name="more" />
        </button>

        <div className="color-cluster">
          <div
            className="color-control"
            title={t('hud.extra.colorControlTitle')}
            draggable
            onDragStart={(event) => {
              if (swatchGesture.current !== null) swatchGesture.current.moved = true
              event.dataTransfer.setData('text/plain', activeColor)
              event.dataTransfer.effectAllowed = 'copy'
              onStartDragSwatch(activeColor)
            }}
            onDragEnd={onCancelSwatchDrag}
          >
            <button
              type="button"
              className={`swatch-button ${colorPickerOpen ? 'active' : ''}`}
              data-testid="color-picker-toggle"
              aria-label={t('hud.extra.openPickerAria')}
              aria-pressed={colorPickerOpen}
              onPointerDown={(event) => {
                event.stopPropagation()
                swatchGesture.current = {
                  id: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                  moved: false,
                }
              }}
              onPointerMove={(event) => {
                const gesture = swatchGesture.current
                if (gesture === null || gesture.id !== event.pointerId) return
                if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) {
                  gesture.moved = true
                }
              }}
              onPointerUp={(event) => {
                const gesture = swatchGesture.current
                swatchGesture.current = null
                if (gesture === null) return
                if (gesture.moved && event.pointerType !== 'mouse') {
                  onDropSwatch(event.clientX, event.clientY)
                  return
                }
                if (!gesture.moved) onToggleColorPicker()
              }}
              onPointerCancel={(event) => {
                if (swatchGesture.current?.id === event.pointerId) {
                  swatchGesture.current = null
                  onCancelSwatchDrag()
                }
              }}
              onClick={(event) => event.preventDefault()}
            >
              <span className="swatch" style={{ backgroundColor: activeColor }} />
            </button>
            <input
              data-testid="active-color"
              type="color"
              value={activeColor}
              aria-label={t('hud.extra.activeColorAria')}
              tabIndex={-1}
              onChange={(event) => onSelectColor(event.target.value)}
            />
          </div>
        </div>
      </nav>
      )}

      {lightingMenuOpen ? (
        <div
          ref={lightingMenuRef}
          className="lighting-tools-popover bevel-panel"
          data-testid="lighting-tools-popover"
          role="dialog"
          aria-label={t('lightingTool.groupLabel')}
          tabIndex={-1}
          style={
            lightingPopoverPos
              ? { top: `${lightingPopoverPos.top}px`, left: `${lightingPopoverPos.left}px` }
              : undefined
          }
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="lighting-tools-popover-title">{t('lightingTool.groupLabel')}</div>
          <div className="lighting-tools-popover-grid">
            {(
              [
                ['light-brush', 'tool.lightBrush'],
                ['light-beam', 'tool.lightBeam'],
                ['light-streak', 'tool.lightStreak'],
                ['light-trail', 'tool.lightTrail'],
                ['neon-pen', 'tool.neonPen'],
              ] as const
            ).map(([id, labelKey]) => (
              <button
                key={id}
                type="button"
                className={`lighting-tool-option ${tool === id ? 'active' : ''}`}
                data-testid={`tool-${id}`}
                aria-pressed={tool === id}
                onClick={() => {
                  onSelectTool(id)
                  setLightingMenuOpen(false)
                }}
              >
                <Icon name={id} />
                <span>{t(labelKey)}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="lighting-open-fx-btn"
            data-testid="lighting-open-fx-stack"
            onClick={() => {
              onOpenAdditionalTool('post-processing')
              setLightingMenuOpen(false)
            }}
          >
            <Icon name="fx" />
            <span>{t('fx.stack.openPanel')}</span>
          </button>
        </div>
      ) : null}

      {newDocumentOpen ? (
        <div
          ref={newDocPopoverRef}
          data-testid="new-document-popover"
          className="new-document bevel-panel"
          role="dialog"
          aria-label={t('hud.newDocument')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
              e.preventDefault()
              onCreateDocument()
            }
          }}
        >
          <label>
            {t('hud.newDoc.name')}
            <input
              data-testid="new-name"
              value={draft.title}
              onChange={(event) => onChangeDraft({ ...draft, title: event.target.value })}
            />
          </label>
          <label>
            {t('hud.newDoc.width')}
            <NumericInput
              data-testid="new-width"
              value={newDocBaseWidth}
              min={8}
              max={currentMaxCanvasEdge()}
              onRawChange={(raw) => onChangeDraft((prev) => ({ ...prev, width: raw }))}
              onCommit={(val) => {
                setNewDocBaseWidth(val)
                onChangeDraft((prev) => ({ ...prev, width: String(val) }))
              }}
            />
          </label>
          <label>
            {t('hud.newDoc.height')}
            <NumericInput
              data-testid="new-height"
              value={newDocBaseHeight}
              min={8}
              max={currentMaxCanvasEdge()}
              onRawChange={(raw) => onChangeDraft((prev) => ({ ...prev, height: raw }))}
              onCommit={(val) => {
                setNewDocBaseHeight(val)
                onChangeDraft((prev) => ({ ...prev, height: String(val) }))
              }}
            />
          </label>
          <p className="panel-note" data-testid="canvas-size-limit">
            {t('hud.newDoc.maxDevice', { max: currentMaxCanvasEdge() })}
          </p>
          <label>
            {t('hud.newDoc.color')}
            <select
              data-testid="new-color-mode"
              aria-label={t('hud.newDoc.color')}
              value={draft.colorMode}
              onChange={(event) =>
                onChangeDraft({ ...draft, colorMode: event.target.value as PixelColorMode })
              }
            >
              <option value="indexed8">{t('hud.newDoc.indexed')}</option>
              <option value="rgba8">{t('hud.newDoc.rgba')}</option>
            </select>
          </label>
          <button
            type="button"
            className="button button-accent"
            data-testid="new-create"
            onClick={onCreateDocument}
          >
            {t('hud.newDoc.create')}
          </button>
        </div>
      ) : null}

      {moreToolsOpen ? (
        <div
          ref={moreToolsPopoverRef}
          className="more-tools-popover bevel-panel"
          role="dialog"
          aria-label={t('hud.additionalTools')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <header className="dock-head">
            <span>{t('hud.more.title')}</span>
            <button
              type="button"
              className="mini-button"
              aria-label={t('hud.more.close')}
              title={t('hud.more.close')}
              onClick={onCloseMoreTools}
            >
              <Icon name="close" />
            </button>
          </header>
          <div className="more-tools-sections">
            <div className="more-tools-section" data-testid="more-tools-group-project">
              <div className="more-tools-section-title">{t('hud.more.groupProject')}</div>
              <div className="more-tools-grid">
                {onOpenProjectProperties ? (
                  <button
                    type="button"
                    data-testid="more-tools-project-props"
                    onClick={onOpenProjectProperties}
                  >
                    <Icon name="sliders" />
                    <span>{t('hud.more.projectProps')}</span>
                  </button>
                ) : null}
                <button type="button" onClick={onOpenResizeDialog}>
                  <Icon name="resize" />
                  <span>{t('hud.more.resizeCanvas')}</span>
                </button>
                <button type="button" onClick={onOpenGuidesDialog}>
                  <Icon name="grid" />
                  <span>{t('hud.more.guidesGrids')}</span>
                </button>
              </div>
            </div>

            <div className="more-tools-section" data-testid="more-tools-group-adjust">
              <div className="more-tools-section-title">{t('hud.more.groupAdjust')}</div>
              <div className="more-tools-grid">
                <button type="button" onClick={() => onOpenAdditionalTool('color-adjustment')}>
                  <Icon name="adjust" />
                  <span>{t('hud.more.colorAdjust')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('levels')}>
                  <Icon name="levels" />
                  <span>{t('hud.more.levels')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('color-replace')}>
                  <Icon name="fill" />
                  <span>{t('hud.more.replaceColor')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('color-helper')}>
                  <Icon name="palette-load" />
                  <span>{t('hud.more.colorHelper')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('color-remap')}>
                  <Icon name="remap" />
                  <span>{t('hud.more.colorRemap')}</span>
                </button>
              </div>
            </div>

            <div className="more-tools-section" data-testid="more-tools-group-effects">
              <div className="more-tools-section-title">{t('hud.more.groupEffects')}</div>
              <div className="more-tools-grid">
                <button type="button" onClick={() => onOpenAdditionalTool('outline')}>
                  <Icon name="outline" />
                  <span>{t('hud.more.outlineFx')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('text')}>
                  <Icon name="text" />
                  <span>{t('hud.more.textTool')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('anti-aliasing')}>
                  <Icon name="aa" />
                  <span>{t('hud.more.autoAa')}</span>
                </button>
                <button
                  type="button"
                  data-testid="more-tools-post-fx"
                  onClick={() => onOpenAdditionalTool('post-processing')}
                >
                  <Icon name="fx" />
                  <span>{t('hud.more.postFx')}</span>
                </button>
                <button type="button" onClick={() => onOpenAdditionalTool('modifiers')}>
                  <Icon name="film" />
                  <span>{t('hud.more.modifiers')}</span>
                </button>
              </div>
            </div>

            <div className="more-tools-section" data-testid="more-tools-group-actions">
              <div className="more-tools-section-title">{t('hud.more.groupActions')}</div>
              <div className="more-tools-grid">
                <button type="button" onClick={onOpenPresetsDialog}>
                  <Icon name="preset" />
                  <span>{t('hud.more.presetsBrush')}</span>
                </button>
                <button type="button" onClick={onToggleTileset}>
                  <Icon name="tiles" />
                  <span>{t('hud.more.tilesetPanel')}</span>
                </button>
                <button
                  type="button"
                  className={handyJoystickOpen ? 'active' : undefined}
                  onClick={onToggleHandyJoystick}
                >
                  <Icon name="joystick" />
                  <span>{t('hud.more.handyJoystick')}</span>
                </button>
                <button type="button" onClick={onApplyOutline}>
                  <Icon name="outline" />
                  <span>{t('hud.more.quickOutline')}</span>
                </button>
                <button
                  type="button"
                  title={t('hud.more.quickReplaceTitle', {
                    from: previousColor.toUpperCase(),
                    to: activeColor.toUpperCase(),
                  })}
                  onClick={onColorReplace}
                >
                  <Icon name="fill" />
                  <span>{t('hud.more.quickReplace')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyCelOperation(t('hud.extra.flipCelH'), (w, doc) =>
                      flipWorkingBuffer(
                        w,
                        width,
                        height,
                        'horizontal',
                        doc.palette,
                        selection?.rect ?? null,
                        selection?.mask ?? null,
                      ),
                    )
                  }
                >
                  <Icon name="flip-h" />
                  <span>{t('hud.more.flipH')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyCelOperation(t('hud.extra.flipCelV'), (w, doc) =>
                      flipWorkingBuffer(
                        w,
                        width,
                        height,
                        'vertical',
                        doc.palette,
                        selection?.rect ?? null,
                        selection?.mask ?? null,
                      ),
                    )
                  }
                >
                  <Icon name="flip-v" />
                  <span>{t('hud.more.flipV')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyCelOperation(t('hud.extra.rotCel90'), (w, doc) =>
                      rotateWorkingBuffer90(
                        w,
                        width,
                        height,
                        doc.palette,
                        selection?.rect ?? null,
                        selection?.mask ?? null,
                      ),
                    )
                  }
                >
                  <Icon name="rotate-cw" />
                  <span>{t('hud.more.rotate90')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyCelOperation(
                      t('hud.extra.clearCelOp'),
                      (w, doc) => {
                        clearSelectionInWorking(
                          w,
                          width,
                          { x: 0, y: 0, width, height },
                          doc.palette,
                        )
                      },
                      { clearOffCanvas: true },
                    )
                  }
                >
                  <Icon name="trash" />
                  <span>{t('hud.more.clearCel')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {children}
    </header>
  )
}
