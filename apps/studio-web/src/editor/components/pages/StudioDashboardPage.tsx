import { useMemo, useRef, useState } from 'react'
import type { PixelColorMode } from '@pxlb/document'
import type { ArtworkBackupSummary } from '../../backups'
import type { CommunitySession } from '../../community/contract'
import { Icon } from '../../icons'
import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import type { GalleryFolder, SavedProjectEntry } from '../../persistence'
import { editorPathForProject, navigateTo } from '../../routing'
import type {
  DriveConnectionState,
  ProjectSyncMetadata,
  StorageLocationMode,
  SyncStatusState,
} from '../../storage/storageContracts'
import type { TimelapseStorageStats } from '../../timelapseStorage'
import { GalleryOverlay } from '../GalleryOverlay'
import { PublicFooter } from './PublicFooter'
import { formatProjectTimestamp } from './portalCopy'
import { PWAInstallButton } from '../../pwa/PWAInstallButton'

export interface StudioDashboardPageProps {
  readonly locale: StudioLocale
  readonly uiLanguage?: StudioLocale | 'system' | undefined
  readonly onChangeLanguage?: ((next: StudioLocale | 'system') => void) | undefined
  readonly communitySession: CommunitySession | null
  readonly communityHomeUrl: string
  readonly communityLoginUrl: string
  readonly communityReturnUrl?: string | null
  readonly communityReauthRequired?: 'revoked' | 'expired' | null
  readonly communityReauthUrl?: string
  readonly onLogoutCommunity: () => void
  readonly entries: readonly SavedProjectEntry[]
  readonly trashEntries: readonly SavedProjectEntry[]
  readonly folders: readonly GalleryFolder[]
  readonly activeFolderId: string | null
  readonly activeDocumentId: string
  readonly hasContinueTarget: boolean
  readonly continueProjectTitle: string
  readonly continueProjectId: string
  readonly storageBackend: 'indexeddb' | 'localstorage'
  readonly storageLocation: StorageLocationMode
  readonly driveConnectionState?: DriveConnectionState | undefined
  readonly driveConnectionReason?: string | null | undefined
  readonly driveNeedsAuth: boolean
  readonly driveUserEmail: string | null
  readonly driveSyncStatus: SyncStatusState
  readonly driveSigningIn: boolean
  readonly syncMetaByProject: Readonly<Record<string, ProjectSyncMetadata>>
  readonly cloudConflictProjectId: string | null
  readonly artworkBackups: readonly ArtworkBackupSummary[]
  readonly timelapseStats: TimelapseStorageStats
  readonly onChangeFolder: (folderId: string | null) => void
  readonly onCreateFolder: (name: string, parentId?: string | null) => void
  readonly onRenameFolder: (folderId: string, nextName: string) => void
  readonly onDeleteFolder: (folderId: string) => void
  readonly onMoveProjectToFolder: (projectId: string, targetFolderId: string | null) => void
  readonly onMoveFolder: (folderId: string, targetParentId: string | null) => void
  readonly onOpenProject: (entry: SavedProjectEntry) => void
  readonly onContinueEditing: () => void
  readonly onDeleteProject: (id: string) => void
  readonly onDuplicateProject: (id: string) => void
  readonly onRenameProject: (id: string, title: string) => void
  readonly onRestoreTrash: (id: string) => void
  readonly onPermanentDeleteTrash: (id: string) => void
  readonly onEmptyTrash: () => void
  readonly onQuickCreateNew: (
    title: string,
    width: number,
    height: number,
    paletteKey: string,
    colorMode?: PixelColorMode,
  ) => void
  readonly onOpenProjectFile: (file: File) => void
  readonly onDropImageFile: (file: File) => void
  readonly onRestoreBackup: (projectId: string, backupId: string) => void
  readonly onClearTimelapseStorage: () => void
  readonly onClearProjectTimelapse: (projectId: string) => void
  readonly onChangeStorageLocation: (next: StorageLocationMode) => void
  readonly onSignInDrive: () => void
  readonly onReconnectDrive?: (() => void) | undefined
  readonly onSwitchDriveAccount?: (() => void) | undefined
  readonly onSignOutDrive: () => void
  readonly onSyncDriveNow: () => void
}

export function StudioDashboardPage({
  locale,
  uiLanguage = 'system',
  onChangeLanguage,
  communitySession,
  communityHomeUrl,
  communityLoginUrl,
  communityReturnUrl = null,
  communityReauthRequired = null,
  communityReauthUrl,
  onLogoutCommunity,
  entries,
  trashEntries,
  folders,
  activeFolderId,
  activeDocumentId,
  hasContinueTarget,
  continueProjectTitle,
  storageBackend,
  storageLocation,
  driveConnectionState,
  driveConnectionReason = null,
  driveNeedsAuth,
  driveUserEmail,
  driveSyncStatus,
  driveSigningIn,
  syncMetaByProject,
  cloudConflictProjectId,
  artworkBackups,
  timelapseStats,
  onChangeFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveProjectToFolder,
  onMoveFolder,
  onOpenProject,
  onContinueEditing,
  onDeleteProject,
  onDuplicateProject,
  onRenameProject,
  onRestoreTrash,
  onPermanentDeleteTrash,
  onEmptyTrash,
  onQuickCreateNew,
  onOpenProjectFile,
  onDropImageFile,
  onRestoreBackup,
  onClearTimelapseStorage,
  onClearProjectTimelapse,
  onChangeStorageLocation,
  onSignInDrive,
  onReconnectDrive,
  onSwitchDriveAccount,
  onSignOutDrive,
  onSyncDriveNow,
}: StudioDashboardPageProps) {
  const t = useStudioText()
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  const recentProjects = useMemo(
    () =>
      [...entries]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
    [entries],
  )

  const userName =
    communitySession?.user.displayName || communitySession?.user.username || communitySession?.user.id

  const openEntry = (entry: SavedProjectEntry) => {
    onOpenProject(entry)
    navigateTo(editorPathForProject(entry.id))
  }

  return (
    <div className="portal-scroll-shell" data-testid="studio-dashboard-page">
      <header className="portal-topbar">
        <a
          href="/"
          className="portal-brand"
          onClick={(event) => {
            event.preventDefault()
            navigateTo('/')
          }}
        >
          <span className="portal-brand-mark" aria-hidden="true">
            PX
          </span>
          <span>PXLB Studio</span>
        </a>

        <nav className="portal-topbar-actions" aria-label={t('portal.nav.dashboardAria')}>
          {communityReturnUrl ? (
            <a
              href={communityReturnUrl}
              className="button"
              data-testid="dashboard-return-community"
              rel="noopener noreferrer"
            >
              {t('portal.nav.backToPxlb')}
            </a>
          ) : null}
          {communityReauthRequired && communityReauthUrl ? (
            <a
              href={communityReauthUrl}
              className="button button-accent"
              data-testid="dashboard-reauth"
            >
              {t('portal.nav.reauthPxlb')}
            </a>
          ) : null}
          <a
            href={communityHomeUrl}
            className="button"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('portal.nav.community')}
          </a>
          {communitySession ? (
            <>
              <span className="portal-user-badge" data-testid="dashboard-account-user">
                {userName}
              </span>
              <button
                type="button"
                className="button"
                data-testid="dashboard-logout"
                onClick={onLogoutCommunity}
              >
                {t('portal.nav.signOut')}
              </button>
            </>
          ) : (
            <a
              href={communityLoginUrl}
              className="button"
              data-testid="dashboard-signin"
            >
              {t('portal.nav.signInWithPxlb')}
            </a>
          )}
          <PWAInstallButton testId="dashboard-pwa-install" />
        </nav>
      </header>

      <main className="dashboard-main">
        <section className="dashboard-hero bevel-panel">
          <div className="dashboard-hero-text">
            <h1>{t('dashboard.title')}</h1>
            <p className="dashboard-status-line tabular" data-testid="dashboard-storage-summary">
              {storageLocation === 'google-drive'
                ? t('dashboard.summaryDrive', {
                    projects: entries.length,
                    trash: trashEntries.length,
                    account:
                      driveConnectionState === 'restoring'
                        ? driveUserEmail || t('dashboard.driveRestoring')
                        : driveConnectionState === 'auth-expired'
                          ? t('dashboard.driveNeedsReconnect', {
                              account: driveUserEmail || t('dashboard.driveNotConnected'),
                            })
                          : driveConnectionState === 'permission-required' ||
                              driveConnectionState === 'access-denied'
                            ? t('dashboard.drivePermissionRequired', {
                                account: driveUserEmail || t('dashboard.driveNotConnected'),
                              })
                            : driveConnectionState === 'temporarily-unavailable'
                              ? t('dashboard.driveUnavailable', {
                                  account: driveUserEmail || t('dashboard.driveConnected'),
                                })
                              : driveNeedsAuth
                                ? t('dashboard.driveNotConnected')
                                : driveUserEmail || t('dashboard.driveConnected'),
                    backend: storageBackend.toUpperCase(),
                  })
                : t('dashboard.summaryLocal', {
                    projects: entries.length,
                    trash: trashEntries.length,
                    backend: storageBackend.toUpperCase(),
                  })}
            </p>
          </div>
          <div className="dashboard-hero-actions">
            <button
              type="button"
              className="button button-accent"
              data-testid="dashboard-create-project"
              onClick={() => navigateTo('/new')}
            >
              {t('dashboard.createNew')}
            </button>
            <button
              type="button"
              className="button"
              data-testid="dashboard-import-project"
              onClick={() => importInputRef.current?.click()}
            >
              {t('dashboard.importProject')}
            </button>
            {hasContinueTarget ? (
              <button
                type="button"
                className="button"
                data-testid="dashboard-continue-editing"
                onClick={onContinueEditing}
              >
                {t('dashboard.continueEditing', { title: continueProjectTitle })}
              </button>
            ) : null}
            {storageLocation === 'google-drive' &&
            (driveConnectionState === 'auth-expired' ||
              driveConnectionState === 'permission-required' ||
              driveConnectionState === 'access-denied') ? (
              <button
                type="button"
                className="button"
                data-testid="dashboard-drive-reconnect"
                disabled={driveSigningIn}
                onClick={onReconnectDrive ?? onSignInDrive}
              >
                {driveSigningIn ? t('storage.drive.reconnecting') : t('storage.drive.reconnect')}
              </button>
            ) : null}
            {storageLocation === 'google-drive' &&
            driveConnectionState === 'temporarily-unavailable' ? (
              <button
                type="button"
                className="button"
                data-testid="dashboard-drive-retry"
                onClick={onSyncDriveNow}
              >
                {t('storage.drive.retrySync')}
              </button>
            ) : null}
            <input
              ref={importInputRef}
              className="hidden-input"
              type="file"
              accept=".px,.pxlb,.json,.pxlb.json,.ase,.aseprite,.psd"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onOpenProjectFile(file)
                event.target.value = ''
              }}
            />
          </div>
        </section>

        <section className="dashboard-recent bevel-panel" data-testid="dashboard-recent-section">
          <header className="dashboard-section-head">
            <h2>{t('dashboard.recentTitle')}</h2>
            <span className="tabular dashboard-section-count">
              {entries.length > recentProjects.length
                ? t('dashboard.recentShowing', {
                    shown: recentProjects.length,
                    total: entries.length,
                  })
                : entries.length === 1
                  ? t('dashboard.recentCountOne')
                  : t('dashboard.recentCountMany', { count: entries.length })}
            </span>
          </header>
          {recentProjects.length === 0 ? (
            <div className="dashboard-empty-recent" data-testid="dashboard-empty-recent">
              <p>{t('dashboard.emptyRecent')}</p>
            </div>
          ) : (
            <div className="dashboard-recent-grid">
              {recentProjects.map((entry) => {
                const syncStatusText =
                  storageLocation === 'google-drive'
                    ? cloudConflictProjectId === entry.id
                      ? t('storage.drive.cardConflict')
                      : syncMetaByProject[entry.id]?.pendingSync
                        ? t('storage.drive.cardPending')
                        : syncMetaByProject[entry.id]?.lastSyncedAt !== undefined
                          ? t('storage.drive.cardSynced')
                          : null
                    : null
                return (
                  <article
                    key={entry.id}
                    className={`dashboard-recent-card bevel-panel ${entry.id === activeDocumentId ? 'active' : ''}`}
                    data-testid={`dashboard-recent-${entry.id}`}
                    onClick={() => {
                      if (renamingId === entry.id) return
                      openEntry(entry)
                    }}
                  >
                    <div className="dashboard-recent-thumb">
                      {entry.thumbnailUrl ? (
                        <img src={entry.thumbnailUrl} alt={entry.title} draggable={false} />
                      ) : (
                        <span className="tabular">
                          {entry.width}×{entry.height}
                        </span>
                      )}
                    </div>
                    <div className="dashboard-recent-meta">
                      {renamingId === entry.id ? (
                        <input
                          type="text"
                          className="dashboard-recent-rename-input"
                          value={renameDraft}
                          autoFocus
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              if (renameDraft.trim()) onRenameProject(entry.id, renameDraft.trim())
                              setRenamingId(null)
                            } else if (event.key === 'Escape') {
                              setRenamingId(null)
                            }
                          }}
                          onBlur={() => {
                            if (renameDraft.trim()) onRenameProject(entry.id, renameDraft.trim())
                            setRenamingId(null)
                          }}
                        />
                      ) : (
                        <div className="dashboard-recent-title-row">
                          <button
                            type="button"
                            className="dashboard-recent-title-btn truncate"
                            title={t('dashboard.openRecentTitle', { title: entry.title })}
                            onClick={(event) => {
                              event.stopPropagation()
                              openEntry(entry)
                            }}
                          >
                            {entry.title}
                          </button>
                        </div>
                      )}
                      <span className="dashboard-recent-sub tabular truncate">
                        {entry.width}×{entry.height} · {entry.layerCount}L · {entry.frameCount}F ·{' '}
                        {formatProjectTimestamp(entry.updatedAt, locale, t)}
                        {syncStatusText ? ` · ${syncStatusText}` : ''}
                      </span>
                    </div>
                    <div className="dashboard-recent-actions">
                      <button
                        type="button"
                        className="mini-button"
                        title={t('gallery.extra.renameArtworkTitle')}
                        aria-label={t('gallery.extra.renameArtworkAria', { title: entry.title })}
                        onClick={(event) => {
                          event.stopPropagation()
                          setRenamingId(entry.id)
                          setRenameDraft(entry.title)
                        }}
                      >
                        <Icon name="edit" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        title={t('gallery.extra.dupArtworkTitle')}
                        aria-label={t('gallery.extra.dupArtworkAria', { title: entry.title })}
                        onClick={(event) => {
                          event.stopPropagation()
                          onDuplicateProject(entry.id)
                        }}
                      >
                        <Icon name="duplicate" />
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        title={t('gallery.extra.deleteArtworkAria', { title: entry.title })}
                        aria-label={t('gallery.extra.deleteArtworkAria', { title: entry.title })}
                        onClick={(event) => {
                          event.stopPropagation()
                          onDeleteProject(entry.id)
                        }}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <section className="dashboard-gallery-shell">
          <GalleryOverlay
            open={true}
            embedded={true}
            hasActiveCanvas={hasContinueTarget}
            entries={[...entries]}
            trashEntries={[...trashEntries]}
            folders={[...folders]}
            currentFolderId={activeFolderId}
            activeDocumentId={activeDocumentId}
            onClose={onContinueEditing}
            onChangeFolder={onChangeFolder}
            onCreateFolder={onCreateFolder}
            onRenameFolder={onRenameFolder}
            onDeleteFolder={onDeleteFolder}
            onMoveProjectToFolder={onMoveProjectToFolder}
            onMoveFolder={onMoveFolder}
            onOpenProject={openEntry}
            artworkBackups={artworkBackups}
            onRestoreBackup={onRestoreBackup}
            timelapseStats={timelapseStats}
            onClearTimelapseStorage={onClearTimelapseStorage}
            onClearProjectTimelapse={onClearProjectTimelapse}
            onDeleteProject={onDeleteProject}
            onDuplicateProject={onDuplicateProject}
            onRenameProject={onRenameProject}
            onRestoreTrash={onRestoreTrash}
            onPermanentDeleteTrash={onPermanentDeleteTrash}
            onEmptyTrash={onEmptyTrash}
            onCreateNew={onQuickCreateNew}
            onOpenProjectFile={onOpenProjectFile}
            onDropImageFile={onDropImageFile}
            storageLocation={storageLocation}
            onChangeStorageLocation={onChangeStorageLocation}
            {...(driveConnectionState !== undefined ? { driveConnectionState } : {})}
            {...(driveConnectionReason !== undefined ? { driveConnectionReason } : {})}
            driveNeedsAuth={driveNeedsAuth}
            driveUserEmail={driveUserEmail}
            driveSyncStatus={driveSyncStatus}
            driveSigningIn={driveSigningIn}
            syncMetaByProject={syncMetaByProject}
            cloudConflictProjectId={cloudConflictProjectId}
            onSignInDrive={onSignInDrive}
            {...(onReconnectDrive !== undefined ? { onReconnectDrive } : {})}
            {...(onSwitchDriveAccount !== undefined ? { onSwitchDriveAccount } : {})}
            onSignOutDrive={onSignOutDrive}
            onSyncDriveNow={onSyncDriveNow}
          />
        </section>
      </main>

      <PublicFooter
        locale={locale}
        communityUrl={communityHomeUrl}
        uiLanguage={uiLanguage}
        onChangeLanguage={onChangeLanguage}
      />
    </div>
  )
}
