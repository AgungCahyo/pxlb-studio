import { useRef } from 'react'
import { ALL_BOTTOM_DOCK_PANELS, type BottomDockPanelId, type WorkspacePanelCollapsed, type WorkspacePanelId, type WorkspacePanelVisibility, type WorkspaceProfileId } from '../../config/bottomDockLayout'
import { resolveAllowedWorkspaceProfileId } from '../../config/featureFlags'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { usePopoverDismiss } from '../usePopoverDismiss'

export interface WorkspacePanelsPopoverProps {
  readonly open: boolean
  readonly activeProfileId: WorkspaceProfileId
  readonly bottomDockOrder: readonly BottomDockPanelId[]
  readonly layerDockPosition: 'bottom' | 'left' | 'right'
  readonly visiblePanels: WorkspacePanelVisibility
  readonly collapsedPanels: WorkspacePanelCollapsed
  readonly previewOpen: boolean
  readonly symmetryOpen: boolean
  readonly contextOpen: boolean
  readonly onTogglePanelVisible: (panelId: WorkspacePanelId) => void
  readonly onTogglePanelCollapsed: (panelId: BottomDockPanelId) => void
  readonly onMovePanel: (panelId: BottomDockPanelId, delta: -1 | 1) => void
  readonly onTogglePreview: () => void
  readonly onToggleSymmetry: () => void
  readonly onToggleContextRail: () => void
  readonly onResetProfileLayout: () => void
  readonly onOpenLayoutSettings: () => void
  readonly onClose: () => void
}

export function WorkspacePanelsPopover({
  open,
  activeProfileId,
  bottomDockOrder,
  layerDockPosition,
  visiblePanels,
  collapsedPanels,
  previewOpen,
  symmetryOpen,
  contextOpen,
  onTogglePanelVisible,
  onTogglePanelCollapsed,
  onMovePanel,
  onTogglePreview,
  onToggleSymmetry,
  onToggleContextRail,
  onResetProfileLayout,
  onOpenLayoutSettings,
  onClose,
}: WorkspacePanelsPopoverProps) {
  const t = useStudioText()
  const popoverRef = useRef<HTMLDivElement | null>(null)

  usePopoverDismiss({
    open,
    popoverRef,
    triggerSelector: '[data-testid="workspace-panels-btn"]',
    onClose,
    autoFocusContainer: true,
  })

  if (!open) return null

  const effectiveProfileId = resolveAllowedWorkspaceProfileId(activeProfileId)
  const profileLabel =
    effectiveProfileId === '3d' ? t('panelManager.profile3d') : t('panelManager.profile2d')

  const panelTitle = (panelId: WorkspacePanelId): string => {
    if (panelId === 'gesture') return t('gesturePanel.title')
    if (panelId === 'palette') return t('palettePanel.title')
    if (panelId === 'timeline') return t('timeline.titleFull')
    return t('refPanel.title')
  }

  const orderedPanels: readonly WorkspacePanelId[] = [...bottomDockOrder, 'reference']

  return (
    <div
      ref={popoverRef}
      className="workspace-panels-popover bevel-panel"
      data-testid="workspace-panel-manager"
      role="dialog"
      aria-label={t('panelManager.title')}
      tabIndex={-1}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <Icon name="board" />
        <span className="dock-head-title">{t('panelManager.title')}</span>
        <span className="workspace-profile-tag" data-testid="workspace-active-profile-badge">
          {profileLabel}
        </span>
        <button
          type="button"
          className="mini-button"
          data-testid="workspace-panel-manager-close"
          aria-label={t('panelManager.closeAria')}
          title={t('panelManager.closeAria')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="workspace-panels-body">
        <div className="workspace-panels-section-label">{t('panelManager.panelsSection')}</div>
        <div className="workspace-panel-rows">
          {orderedPanels.map((panelId) => {
            const label = panelTitle(panelId)
            const isVisible = visiblePanels[panelId]
            const isDockable = panelId !== 'reference'
            const dockIdx = isDockable ? bottomDockOrder.indexOf(panelId) : -1
            const isCollapsed = isDockable ? collapsedPanels[panelId] : false
            const isSideDocked = panelId === 'timeline' && layerDockPosition !== 'bottom'

            return (
              <div
                key={panelId}
                className={`workspace-panel-row ${isVisible ? '' : 'is-hidden'}`}
                data-testid={`panel-row-${panelId}`}
              >
                <div className="workspace-panel-row-info">
                  <span className="workspace-panel-row-name">{label}</span>
                  {isSideDocked && isVisible ? (
                    <span className="workspace-panel-row-meta">
                      {t('bottomDock.sideDockedTag')}
                    </span>
                  ) : isVisible && isCollapsed ? (
                    <span className="workspace-panel-row-meta">
                      {t('panelManager.collapsedHint')}
                    </span>
                  ) : null}
                </div>
                <div className="workspace-panel-row-actions">
                  {isDockable ? (
                    <>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid={`panel-move-up-${panelId}`}
                        disabled={dockIdx <= 0}
                        title={t('bottomDock.moveLeftAria', { panel: label })}
                        aria-label={t('bottomDock.moveLeftAria', { panel: label })}
                        onClick={() => onMovePanel(panelId, -1)}
                      >
                        <Icon name="up" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid={`panel-move-down-${panelId}`}
                        disabled={dockIdx < 0 || dockIdx >= ALL_BOTTOM_DOCK_PANELS.length - 1}
                        title={t('bottomDock.moveRightAria', { panel: label })}
                        aria-label={t('bottomDock.moveRightAria', { panel: label })}
                        onClick={() => onMovePanel(panelId, 1)}
                      >
                        <Icon name="down" />
                      </button>
                      <button
                        type="button"
                        className={`mini-button ${isVisible && isCollapsed ? 'active' : ''}`}
                        data-testid={`panel-collapse-${panelId}`}
                        disabled={!isVisible}
                        aria-pressed={isCollapsed}
                        title={
                          isCollapsed
                            ? t('panelManager.expandAria', { panel: label })
                            : t('panelManager.collapseAria', { panel: label })
                        }
                        aria-label={
                          isCollapsed
                            ? t('panelManager.expandAria', { panel: label })
                            : t('panelManager.collapseAria', { panel: label })
                        }
                        onClick={() => onTogglePanelCollapsed(panelId)}
                      >
                        <Icon name={isCollapsed ? 'plus' : 'minus'} />
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    className={`mini-button workspace-panel-vis-btn ${isVisible ? 'active' : ''}`}
                    data-testid={`panel-vis-${panelId}`}
                    aria-pressed={isVisible}
                    aria-label={t('panelManager.toggleVisibilityAria', { panel: label })}
                    title={t('panelManager.toggleVisibilityAria', { panel: label })}
                    onClick={() => onTogglePanelVisible(panelId)}
                  >
                    <Icon name={isVisible ? 'eye' : 'eye-off'} />
                    <span>{isVisible ? t('panelManager.shown') : t('panelManager.hidden')}</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <div className="workspace-panels-section-label">{t('panelManager.viewSection')}</div>
        <div className="workspace-view-toggles">
          <button
            type="button"
            className={`mini-button workspace-view-toggle-btn ${previewOpen ? 'active' : ''}`}
            data-testid="view-toggle-preview"
            aria-pressed={previewOpen}
            title={t('app.togglePreviewTitle')}
            onClick={onTogglePreview}
          >
            <Icon name="preview" />
            <span>{t('panelManager.previewToggle')}</span>
          </button>
          <button
            type="button"
            className={`mini-button workspace-view-toggle-btn ${symmetryOpen ? 'active' : ''}`}
            data-testid="view-toggle-symmetry"
            aria-pressed={symmetryOpen}
            title={t('app.toggleSymmetryTitle')}
            onClick={onToggleSymmetry}
          >
            <Icon name="mirror" />
            <span>{t('app.toggleSymmetryAria')}</span>
          </button>
          <button
            type="button"
            className={`mini-button workspace-view-toggle-btn ${contextOpen ? 'active' : ''}`}
            data-testid="view-toggle-context"
            aria-pressed={contextOpen}
            title={t('panelManager.contextToggle')}
            onClick={onToggleContextRail}
          >
            <Icon name="sliders" />
            <span>{t('panelManager.contextToggle')}</span>
          </button>
        </div>

        <div className="workspace-panels-footer">
          <button
            type="button"
            className="button button-subtle workspace-panels-footer-btn"
            data-testid="workspace-reset-profile"
            title={t('panelManager.resetProfile', { profile: profileLabel })}
            onClick={onResetProfileLayout}
          >
            {t('panelManager.resetProfile', { profile: profileLabel })}
          </button>
          <button
            type="button"
            className="button workspace-panels-footer-btn"
            data-testid="workspace-open-layout-settings"
            title={t('panelManager.moreLayoutSettings')}
            onClick={onOpenLayoutSettings}
          >
            {t('panelManager.moreLayoutSettings')}
          </button>
        </div>
      </div>
    </div>
  )
}
