import { useRef, useState } from 'react'
import { useStudioText } from '../../localeContext'
import type { WorkspaceViewMode } from '../../config/bottomDockLayout'
import { usePopoverDismiss } from '../usePopoverDismiss'

function editorLabel(
  view: WorkspaceViewMode,
  t: (id: 'hud.view.mode2d' | 'hud.view.mode3d' | 'hud.view.modeTileset' | 'hud.view.modeTilemap') => string,
): string {
  if (view === 'tileset') return t('hud.view.modeTileset')
  if (view === 'tilemap') return t('hud.view.modeTilemap')
  if (view === '3d') return '3D'
  return '2D'
}

export function EditorModeSwitch({
  activeView,
  threeDEnabled,
  layout,
  onViewChange,
}: {
  readonly activeView: WorkspaceViewMode
  readonly threeDEnabled: boolean
  readonly layout: 'inline' | 'compact'
  readonly onViewChange: (view: WorkspaceViewMode) => void
}) {
  const t = useStudioText()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  usePopoverDismiss({
    open,
    popoverRef: menuRef,
    triggerSelector: '[data-testid="editor-mode-trigger"]',
    onClose: () => setOpen(false),
    autoFocusContainer: true,
  })

  const choose = (view: WorkspaceViewMode) => {
    onViewChange(view)
    setOpen(false)
  }

  const familyItems = (
    <>
      <button
        type="button"
        role="menuitem"
        className={`mini-button view-mode-btn ${activeView === '2d' ? 'active' : ''}`}
        data-testid="editor-mode-sprite"
        aria-pressed={activeView === '2d'}
        title={t('hud.view.title2d')}
        onClick={() => choose('2d')}
      >
        {t('hud.view.mode2d')}
      </button>
      <button
        type="button"
        role="menuitem"
        className={`mini-button view-mode-btn ${activeView === 'tileset' ? 'active' : ''}`}
        data-testid="view-mode-tileset"
        aria-pressed={activeView === 'tileset'}
        title={t('hud.view.titleTileset')}
        onClick={() => choose('tileset')}
      >
        {t('hud.view.modeTileset')}
      </button>
      <button
        type="button"
        role="menuitem"
        className={`mini-button view-mode-btn ${activeView === 'tilemap' ? 'active' : ''}`}
        data-testid="view-mode-tilemap"
        aria-pressed={activeView === 'tilemap'}
        title={t('hud.view.titleTilemap')}
        onClick={() => choose('tilemap')}
      >
        {t('hud.view.modeTilemap')}
      </button>
    </>
  )

  const menu = open ? (
    <div
      ref={menuRef}
      className="editor-mode-menu bevel-panel"
      role="menu"
      data-testid="editor-mode-menu"
      aria-label={t('hud.view.switcherAria')}
    >
      {layout === 'compact' && threeDEnabled ? (
        <>
          <button
            type="button"
            role="menuitem"
            className={`mini-button view-mode-btn ${activeView !== '3d' ? 'active' : ''}`}
            data-testid="view-mode-2d"
            aria-pressed={activeView !== '3d'}
            title={t('hud.view.title2d')}
            onClick={() => choose('2d')}
          >
            2D
          </button>
          <button
            type="button"
            role="menuitem"
            className={`mini-button view-mode-btn ${activeView === '3d' ? 'active' : ''}`}
            data-testid="view-mode-3d"
            aria-pressed={activeView === '3d'}
            title={t('hud.view.title3d')}
            onClick={() => choose('3d')}
          >
            3D
          </button>
          <span className="editor-mode-menu-rule" aria-hidden="true" />
        </>
      ) : null}
      {familyItems}
    </div>
  ) : null

  if (layout === 'compact') {
    return (
      <div className="editor-mode-cluster">
        <button
          type="button"
          className="mini-button editor-mode-trigger"
          data-testid="editor-mode-trigger"
          aria-expanded={open}
          aria-haspopup="menu"
          title={t('hud.view.switcherAria')}
          onClick={() => setOpen((value) => !value)}
        >
          {editorLabel(activeView, t)}
        </button>
        {menu}
      </div>
    )
  }

  return (
    <div className="editor-mode-cluster">
      {threeDEnabled ? (
        <div
          className="view-mode-switch"
          role="group"
          aria-label={t('hud.view.switcherAria')}
          data-testid="toggle-3d-view"
        >
          <button
            type="button"
            className={`mini-button view-mode-btn ${activeView !== '3d' ? 'active' : ''}`}
            data-testid="view-mode-2d"
            aria-pressed={activeView !== '3d'}
            title={t('hud.view.title2d')}
            onClick={() => onViewChange('2d')}
          >
            2D
          </button>
          <button
            type="button"
            className={`mini-button view-mode-btn ${activeView === '3d' ? 'active' : ''}`}
            data-testid="view-mode-3d"
            aria-pressed={activeView === '3d'}
            title={t('hud.view.title3d')}
            onClick={() => onViewChange('3d')}
          >
            3D
          </button>
        </div>
      ) : null}
      {activeView !== '3d' ? (
        <>
          <button
            type="button"
            className="mini-button editor-mode-trigger"
            data-testid="editor-mode-trigger"
            aria-expanded={open}
            aria-haspopup="menu"
            title={t('hud.view.switcherAria')}
            onClick={() => setOpen((value) => !value)}
          >
            {editorLabel(activeView, t)}
          </button>
          {menu}
        </>
      ) : null}
    </div>
  )
}
