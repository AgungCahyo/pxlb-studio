import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import type { PixelColorMode } from '@pxlb/document'
import { canRedo, canUndo, type EditorHistory } from '../../history'
import { currentMaxCanvasEdge } from '../../canvasLimits'
import { Icon } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'
import type { WorkspaceViewMode } from '../../config/bottomDockLayout'
import type {
  CloudSyncConflict,
  DriveConnectionState,
  StorageLocationMode,
  SyncStatusState,
} from '../../storage/storageContracts'
import type { AdditionalToolTab } from '../AdditionalToolsModal'
import { usePopoverDismiss } from '../usePopoverDismiss'
import type { NewDocumentDraft } from '../workspace/TopHudBar'
import type { SyncConflictInfo } from '../workspace/WorkspaceModals'

export type MobileSyncBadgeKind =
  | 'saved'
  | 'unsaved'
  | 'syncing'
  | 'synced'
  | 'conflict'
  | 'reconnect'

export interface MobileTopBarProps {
  readonly title: string
  readonly toast: string | null
  readonly history: EditorHistory
  readonly hasUnsavedChanges: boolean
  readonly storageLocation: StorageLocationMode
  readonly driveConnectionState?: DriveConnectionState | undefined
  readonly driveNeedsAuth: boolean
  readonly driveSyncStatus?: SyncStatusState | undefined
  readonly syncConflict: SyncConflictInfo | null
  readonly cloudSyncConflict?: CloudSyncConflict | null | undefined
  readonly newDocumentOpen: boolean
  readonly settingsOpen: boolean
  readonly exportModalOpen: boolean
  readonly previewOpen: boolean
  readonly referenceOpen: boolean
  readonly symmetryOpen: boolean
  readonly pixelGridVisible: boolean
  readonly tiledMode: boolean
  readonly handyJoystickOpen: boolean
  readonly threeDEnabled: boolean
  readonly activeView: WorkspaceViewMode
  readonly draft: NewDocumentDraft
  readonly onOpenGallery: () => void
  readonly onUndo: () => void
  readonly onRedo: () => void
  readonly onSaveProject: () => void
  readonly onSyncDriveNow: () => void
  readonly onSignInDrive: () => void
  readonly onReconnectDrive: () => void
  readonly onToggleNewDocument: () => void
  readonly onCloseNewDocument: () => void
  readonly onChangeDraft: Dispatch<SetStateAction<NewDocumentDraft>>
  readonly onCreateDocument: () => void
  readonly onOpenExportModal: () => void
  readonly onOpenProjectProperties: () => void
  readonly onOpenResizeDialog: () => void
  readonly onOpenGuidesDialog: () => void
  readonly onOpenPresetsDialog: () => void
  readonly onOpenAdditionalTool: (tab: AdditionalToolTab) => void
  readonly onTogglePreview: () => void
  readonly onToggleReference: () => void
  readonly onToggleSymmetry: () => void
  readonly onTogglePixelGrid: () => void
  readonly onToggleTiledMode: () => void
  readonly onToggleHandyJoystick: () => void
  readonly onToggleSettings: () => void
  readonly onViewChange?: ((view: WorkspaceViewMode) => void) | undefined
  readonly children?: ReactNode
}

export function resolveMobileSyncBadgeKind({
  hasUnsavedChanges,
  storageLocation,
  driveConnectionState,
  driveNeedsAuth,
  driveSyncStatus,
  syncConflict,
  cloudSyncConflict,
}: {
  readonly hasUnsavedChanges: boolean
  readonly storageLocation: StorageLocationMode
  readonly driveConnectionState?: DriveConnectionState | undefined
  readonly driveNeedsAuth: boolean
  readonly driveSyncStatus?: SyncStatusState | undefined
  readonly syncConflict: SyncConflictInfo | null
  readonly cloudSyncConflict?: CloudSyncConflict | null | undefined
}): MobileSyncBadgeKind {
  if (cloudSyncConflict !== null && cloudSyncConflict !== undefined) return 'conflict'
  if (syncConflict !== null) return 'conflict'
  if (storageLocation === 'google-drive') {
    if (
      driveNeedsAuth ||
      driveConnectionState === 'auth-expired' ||
      driveConnectionState === 'permission-required'
    ) {
      return 'reconnect'
    }
    if (
      driveConnectionState === 'syncing' ||
      driveSyncStatus?.state === 'syncing' ||
      driveSyncStatus?.state === 'checking' ||
      driveSyncStatus?.state === 'queued'
    ) {
      return 'syncing'
    }
    if (driveSyncStatus?.state === 'conflict') return 'conflict'
    if (hasUnsavedChanges) return 'unsaved'
    return 'synced'
  }
  return hasUnsavedChanges ? 'unsaved' : 'saved'
}

export function MobileTopBar({
  title,
  toast,
  history,
  hasUnsavedChanges,
  storageLocation,
  driveConnectionState,
  driveNeedsAuth,
  driveSyncStatus,
  syncConflict,
  cloudSyncConflict,
  newDocumentOpen,
  settingsOpen,
  exportModalOpen,
  previewOpen,
  referenceOpen,
  symmetryOpen,
  pixelGridVisible,
  tiledMode,
  handyJoystickOpen,
  threeDEnabled,
  activeView,
  draft,
  onOpenGallery,
  onUndo,
  onRedo,
  onSaveProject,
  onSyncDriveNow,
  onSignInDrive,
  onReconnectDrive,
  onToggleNewDocument,
  onCloseNewDocument,
  onChangeDraft,
  onCreateDocument,
  onOpenExportModal,
  onOpenProjectProperties,
  onOpenResizeDialog,
  onOpenGuidesDialog,
  onOpenPresetsDialog,
  onOpenAdditionalTool,
  onTogglePreview,
  onToggleReference,
  onToggleSymmetry,
  onTogglePixelGrid,
  onToggleTiledMode,
  onToggleHandyJoystick,
  onToggleSettings,
  onViewChange,
  children,
}: MobileTopBarProps) {
  const t = useStudioText()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement | null>(null)
  const newDocPopoverRef = useRef<HTMLDivElement | null>(null)
  const [newDocBaseWidth, setNewDocBaseWidth] = useState(
    () => Number.parseInt(draft.width, 10) || 32,
  )
  const [newDocBaseHeight, setNewDocBaseHeight] = useState(
    () => Number.parseInt(draft.height, 10) || 32,
  )

  useEffect(() => {
    if (newDocumentOpen) {
      setNewDocBaseWidth(Number.parseInt(draft.width, 10) || 32)
      setNewDocBaseHeight(Number.parseInt(draft.height, 10) || 32)
    }
    // Sync committed baseline only when the popover opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newDocumentOpen])

  usePopoverDismiss({
    open: moreOpen,
    popoverRef: moreMenuRef,
    triggerSelector: '[data-testid="mobile-more-btn"]',
    onClose: () => setMoreOpen(false),
    autoFocusContainer: true,
  })

  usePopoverDismiss({
    open: newDocumentOpen,
    popoverRef: newDocPopoverRef,
    triggerSelector: '[data-testid="new-document"]',
    onClose: onCloseNewDocument,
    autoFocusContainer: true,
  })

  const syncBadgeKind = resolveMobileSyncBadgeKind({
    hasUnsavedChanges,
    storageLocation,
    driveConnectionState,
    driveNeedsAuth,
    driveSyncStatus,
    syncConflict,
    cloudSyncConflict,
  })

  const syncBadgeLabel =
    syncBadgeKind === 'syncing'
      ? t('mobile.syncStatusSyncing')
      : syncBadgeKind === 'synced'
        ? t('mobile.syncStatusSynced')
        : syncBadgeKind === 'conflict'
          ? t('mobile.syncStatusConflict')
          : syncBadgeKind === 'reconnect'
            ? t('mobile.syncStatusReconnect')
            : syncBadgeKind === 'unsaved'
              ? t('mobile.syncStatusUnsaved')
              : t('mobile.syncStatusSaved')

  const handleSyncBadgeClick = () => {
    if (syncBadgeKind === 'reconnect') {
      if (
        driveConnectionState === 'auth-expired' ||
        driveConnectionState === 'permission-required'
      ) {
        onReconnectDrive()
      } else {
        onSignInDrive()
      }
      return
    }
    onSaveProject()
    if (storageLocation === 'google-drive' && !driveNeedsAuth) {
      onSyncDriveNow()
    }
  }

  return (
    <header
      className="mobile-topbar"
      data-testid="mobile-topbar"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="mobile-topbar-left">
        <button
          type="button"
          className="icon-button mobile-touch-btn"
          data-testid="back"
          aria-label={t('hud.back')}
          title={t('hud.gallery')}
          onClick={onOpenGallery}
        >
          <Icon name="back" />
        </button>
        <div
          className="mobile-doc-title"
          data-testid="document-title"
          title={title}
        >
          {title}
        </div>
      </div>

      <div className="mobile-topbar-right">
        <button
          type="button"
          className="icon-button mobile-touch-btn"
          data-testid="undo"
          aria-label={t('rail.undo')}
          title={t('rail.undo')}
          disabled={!canUndo(history)}
          onClick={onUndo}
        >
          <Icon name="undo" />
        </button>
        <button
          type="button"
          className="icon-button mobile-touch-btn"
          data-testid="redo"
          aria-label={t('rail.redo')}
          title={t('rail.redo')}
          disabled={!canRedo(history)}
          onClick={onRedo}
        >
          <Icon name="redo" />
        </button>
        <button
          type="button"
          className={`mobile-sync-status-btn status-${syncBadgeKind}`}
          data-testid="mobile-sync-status"
          aria-label={`${t('hud.save')}: ${syncBadgeLabel}`}
          title={syncBadgeLabel}
          onClick={handleSyncBadgeClick}
        >
          <span className="mobile-sync-dot" aria-hidden="true" />
          <span className="mobile-sync-label">{syncBadgeLabel}</span>
        </button>
        <button
          type="button"
          className={`icon-button mobile-touch-btn ${moreOpen ? 'active' : ''}`}
          data-testid="mobile-more-btn"
          aria-label={t('mobile.moreAria')}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          title={t('mobile.moreAria')}
          onClick={() => setMoreOpen((v) => !v)}
        >
          <Icon name="more" />
        </button>
      </div>

      {toast !== null ? (
        <div className="toast-banner mobile-toast-banner" role="status">
          {toast}
        </div>
      ) : null}

      {moreOpen ? (
        <div
          ref={moreMenuRef}
          className="mobile-more-menu bevel-panel"
          data-testid="mobile-more-menu"
          role="dialog"
          aria-label={t('mobile.moreAria')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <header className="dock-head">
            <span>{t('mobile.moreAria')}</span>
            <button
              type="button"
              className="mini-button mobile-touch-btn"
              aria-label={t('common.close')}
              onClick={() => setMoreOpen(false)}
            >
              <Icon name="close" />
            </button>
          </header>

          <div className="mobile-more-sections">
            <div className="mobile-more-section">
              <div className="more-tools-section-title">{t('hud.more.groupProject')}</div>
              <div className="mobile-more-grid">
                <button
                  type="button"
                  data-testid="save-project"
                  onClick={() => {
                    onSaveProject()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="save" />
                  <span>{t('hud.save')}</span>
                </button>
                <button
                  type="button"
                  data-testid="new-document"
                  onClick={() => {
                    setMoreOpen(false)
                    onToggleNewDocument()
                  }}
                >
                  <Icon name="new" />
                  <span>{t('hud.newDocument')}</span>
                </button>
                <button
                  type="button"
                  className={exportModalOpen ? 'active' : undefined}
                  data-testid="export-studio"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenExportModal()
                  }}
                >
                  <Icon name="film" />
                  <span>{t('hud.export')}</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-more-project-props"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenProjectProperties()
                  }}
                >
                  <Icon name="sliders" />
                  <span>{t('hud.more.projectProps')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenResizeDialog()
                  }}
                >
                  <Icon name="resize" />
                  <span>{t('hud.more.resizeCanvas')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenGuidesDialog()
                  }}
                >
                  <Icon name="grid" />
                  <span>{t('hud.more.guidesGrids')}</span>
                </button>
              </div>
            </div>

            <div className="mobile-more-section">
              <div className="more-tools-section-title">{t('panelManager.viewSection')}</div>
              <div className="mobile-more-grid">
                <button
                  type="button"
                  className={previewOpen ? 'active' : undefined}
                  data-testid="mobile-more-preview"
                  aria-pressed={previewOpen}
                  onClick={() => {
                    onTogglePreview()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="preview" />
                  <span>{t('panelManager.previewToggle')}</span>
                </button>
                <button
                  type="button"
                  className={referenceOpen ? 'active' : undefined}
                  aria-pressed={referenceOpen}
                  onClick={() => {
                    onToggleReference()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="image" />
                  <span>{t('settings.features.reference')}</span>
                </button>
                <button
                  type="button"
                  className={symmetryOpen ? 'active' : undefined}
                  aria-pressed={symmetryOpen}
                  onClick={() => {
                    onToggleSymmetry()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="mirror" />
                  <span>{t('app.toggleSymmetryAria')}</span>
                </button>
                <button
                  type="button"
                  className={pixelGridVisible ? 'active' : undefined}
                  aria-pressed={pixelGridVisible}
                  onClick={() => {
                    onTogglePixelGrid()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="grid" />
                  <span>{t('settings.canvas.pixelGrid')}</span>
                </button>
                <button
                  type="button"
                  className={tiledMode ? 'active' : undefined}
                  aria-pressed={tiledMode}
                  onClick={() => {
                    onToggleTiledMode()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="tiles" />
                  <span>{t('settings.canvas.tiledMode')}</span>
                </button>
                <button
                  type="button"
                  className={handyJoystickOpen ? 'active' : undefined}
                  aria-pressed={handyJoystickOpen}
                  onClick={() => {
                    onToggleHandyJoystick()
                    setMoreOpen(false)
                  }}
                >
                  <Icon name="joystick" />
                  <span>{t('hud.more.handyJoystick')}</span>
                </button>
              </div>
            </div>

            <div className="mobile-more-section">
              <div className="more-tools-section-title">{t('hud.additionalTools')}</div>
              <div className="mobile-more-grid">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenPresetsDialog()
                  }}
                >
                  <Icon name="preset" />
                  <span>{t('hud.more.presetsBrush')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenAdditionalTool('text')
                  }}
                >
                  <Icon name="text" />
                  <span>{t('hud.more.textTool')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenAdditionalTool('color-adjustment')
                  }}
                >
                  <Icon name="adjust" />
                  <span>{t('hud.more.colorAdjust')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenAdditionalTool('levels')
                  }}
                >
                  <Icon name="levels" />
                  <span>{t('hud.more.levels')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenAdditionalTool('outline')
                  }}
                >
                  <Icon name="outline" />
                  <span>{t('hud.more.outlineFx')}</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-more-post-fx"
                  onClick={() => {
                    setMoreOpen(false)
                    onOpenAdditionalTool('post-processing')
                  }}
                >
                  <Icon name="fx" />
                  <span>{t('hud.more.postFx')}</span>
                </button>
              </div>
            </div>

            {onViewChange ? (
              threeDEnabled ? (
                <div className="mobile-more-section">
                  <div className="more-tools-section-title">{t('hud.view.switcherAria')}</div>
                  <div className="view-mode-switch mobile-view-switch" role="group" data-testid="toggle-3d-view">
                    {(
                      [
                        ['2d', t('hud.view.mode2d'), 'view-mode-2d'],
                        ['tileset', t('hud.view.modeTileset'), 'view-mode-tileset'],
                        ['tilemap', t('hud.view.modeTilemap'), 'view-mode-tilemap'],
                        ['3d', t('hud.view.mode3d'), 'view-mode-3d'],
                      ] as const
                    ).map(([mode, label, testId]) => (
                      <button
                        key={mode}
                        type="button"
                        className={`mini-button view-mode-btn ${activeView === mode ? 'active' : ''}`}
                        data-testid={testId}
                        aria-pressed={activeView === mode}
                        onClick={() => {
                          onViewChange(mode)
                          setMoreOpen(false)
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mobile-more-section">
                  <div className="more-tools-section-title">{t('hud.view.switcherAria')}</div>
                  <div className="view-mode-switch mobile-view-switch" role="group" data-testid="tile-workspace-switch">
                    {(
                      [
                        ['2d', t('hud.view.mode2d'), 'view-mode-pixel2d'],
                        ['tileset', t('hud.view.modeTileset'), 'view-mode-tileset'],
                        ['tilemap', t('hud.view.modeTilemap'), 'view-mode-tilemap'],
                      ] as const
                    ).map(([mode, label, testId]) => (
                      <button
                        key={mode}
                        type="button"
                        className={`mini-button view-mode-btn ${activeView === mode ? 'active' : ''}`}
                        data-testid={testId}
                        aria-pressed={activeView === mode}
                        onClick={() => {
                          onViewChange(mode)
                          setMoreOpen(false)
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )
            ) : null}

            <div className="mobile-more-footer-actions">
              <button
                type="button"
                className={`button mobile-settings-btn ${settingsOpen ? 'active' : ''}`}
                data-testid="settings"
                aria-pressed={settingsOpen}
                onClick={() => {
                  setMoreOpen(false)
                  onToggleSettings()
                }}
              >
                <Icon name="gear" />
                <span>{t('hud.settings')}</span>
              </button>
            </div>

            {children ? <div className="mobile-more-community">{children}</div> : null}
          </div>
        </div>
      ) : null}

      {newDocumentOpen ? (
        <div
          ref={newDocPopoverRef}
          data-testid="new-document-popover"
          className="new-document mobile-new-document bevel-panel"
          role="dialog"
          aria-label={t('hud.newDocument')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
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
    </header>
  )
}
