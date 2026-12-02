import { useMemo, useRef } from 'react'
import type { PixelColorMode } from '@pxlb/document'
import type { ArtworkBackupSummary } from '../../backups'
import type { CommunitySession } from '../../community/contract'
import type { StudioLocale } from '../../locale'
import type { GalleryFolder, SavedProjectEntry } from '../../persistence'
import { editorPathForProject, navigateTo } from '../../routing'
import type {
  ProjectSyncMetadata,
  StorageLocationMode,
  SyncStatusState,
} from '../../storage/storageContracts'
import type { TimelapseStorageStats } from '../../timelapseStorage'
import { GalleryOverlay } from '../GalleryOverlay'
import { PublicFooter } from './PublicFooter'
import { usePortalLang } from './portalCopy'

export interface StudioDashboardPageProps {
  readonly locale: StudioLocale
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
  readonly onSignOutDrive: () => void
  readonly onSyncDriveNow: () => void
}

export function StudioDashboardPage({
  locale,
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
  onSignOutDrive,
  onSyncDriveNow,
}: StudioDashboardPageProps) {
  const lang = usePortalLang(locale)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const recentProjects = useMemo(
    () =>
      [...entries]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 4),
    [entries],
  )

  const userName =
    communitySession?.user.displayName || communitySession?.user.username || communitySession?.user.id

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

        <nav className="portal-topbar-actions" aria-label="Dashboard account and navigation">
          {communityReturnUrl ? (
            <a
              href={communityReturnUrl}
              className="button"
              data-testid="dashboard-return-community"
              rel="noopener noreferrer"
            >
              ← Back to PXLB
            </a>
          ) : null}
          {communityReauthRequired && communityReauthUrl ? (
            <a
              href={communityReauthUrl}
              className="button button-accent"
              data-testid="dashboard-reauth"
            >
              {lang === 'id' ? 'Masuk Ulang PXLB' : 'Re-authenticate PXLB'}
            </a>
          ) : null}
          <a
            href={communityHomeUrl}
            className="button"
            target="_blank"
            rel="noopener noreferrer"
          >
            {lang === 'id' ? 'Komunitas PXLB' : 'Community'}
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
                {lang === 'id' ? 'Keluar' : 'Sign out'}
              </button>
            </>
          ) : (
            <a
              href={communityLoginUrl}
              className="button"
              data-testid="dashboard-signin"
            >
              {lang === 'id' ? 'Masuk dengan PXLB' : 'Sign in with PXLB'}
            </a>
          )}
        </nav>
      </header>

      <main className="dashboard-main">
        <section className="dashboard-hero bevel-panel">
          <div>
            <h1>{lang === 'id' ? 'Dasbor Proyek Studio' : 'Studio Project Dashboard'}</h1>
            <p className="dashboard-status-line" data-testid="dashboard-storage-summary">
              {storageLocation === 'google-drive'
                ? lang === 'id'
                  ? `Mode penyimpanan: Google Drive (${driveNeedsAuth ? 'Belum terhubung' : driveUserEmail || 'Terhubung'}) · Cadangan perangkat ${storageBackend.toUpperCase()}`
                  : `Storage mode: Google Drive (${driveNeedsAuth ? 'Not connected' : driveUserEmail || 'Connected'}) · Device cache ${storageBackend.toUpperCase()}`
                : lang === 'id'
                  ? `Mode penyimpanan: Di Perangkat Saya (${storageBackend.toUpperCase()})`
                  : `Storage mode: On My Device (${storageBackend.toUpperCase()})`}
            </p>
          </div>
          <div className="dashboard-hero-actions">
            <button
              type="button"
              className="button button-accent"
              data-testid="dashboard-create-project"
              onClick={() => navigateTo('/new')}
            >
              {lang === 'id' ? '+ Buat Proyek Baru' : '+ Create New Project'}
            </button>
            <button
              type="button"
              className="button"
              data-testid="dashboard-import-project"
              onClick={() => importInputRef.current?.click()}
            >
              {lang === 'id' ? 'Impor Proyek' : 'Import Project'}
            </button>
            {hasContinueTarget ? (
              <button
                type="button"
                className="button"
                data-testid="dashboard-continue-editing"
                onClick={onContinueEditing}
              >
                {lang === 'id'
                  ? `Lanjutkan: ${continueProjectTitle}`
                  : `Continue: ${continueProjectTitle}`}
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
            <h2>{lang === 'id' ? 'Proyek Terbaru' : 'Recent Projects'}</h2>
            <span className="tabular">
              {entries.length}{' '}
              {lang === 'id' ? 'total' : entries.length === 1 ? 'project' : 'projects'}
            </span>
          </header>
          {recentProjects.length === 0 ? (
            <div className="dashboard-empty-recent" data-testid="dashboard-empty-recent">
              <p>
                {lang === 'id'
                  ? 'Belum ada proyek tersimpan di perangkat ini. Buat kanvas baru atau impor berkas .px / .pxlb.json.'
                  : 'No saved projects on this device yet. Create a new canvas or import a .px / .pxlb.json file to get started.'}
              </p>
            </div>
          ) : (
            <div className="dashboard-recent-grid">
              {recentProjects.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="dashboard-recent-card bevel-panel"
                  data-testid={`dashboard-recent-${entry.id}`}
                  onClick={() => {
                    onOpenProject(entry)
                    navigateTo(editorPathForProject(entry.id))
                  }}
                >
                  <div className="dashboard-recent-thumb">
                    {entry.thumbnailUrl ? (
                      <img src={entry.thumbnailUrl} alt={entry.title} />
                    ) : (
                      <span>
                        {entry.width}×{entry.height}
                      </span>
                    )}
                  </div>
                  <div className="dashboard-recent-meta">
                    <strong className="truncate">{entry.title}</strong>
                    <span className="tabular">
                      {entry.width}×{entry.height} · {entry.layerCount}L · {entry.frameCount}F
                    </span>
                  </div>
                </button>
              ))}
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
            onOpenProject={(entry) => {
              onOpenProject(entry)
              navigateTo(editorPathForProject(entry.id))
            }}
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
            driveNeedsAuth={driveNeedsAuth}
            driveUserEmail={driveUserEmail}
            driveSyncStatus={driveSyncStatus}
            driveSigningIn={driveSigningIn}
            syncMetaByProject={syncMetaByProject}
            cloudConflictProjectId={cloudConflictProjectId}
            onSignInDrive={onSignInDrive}
            onSignOutDrive={onSignOutDrive}
            onSyncDriveNow={onSyncDriveNow}
          />
        </section>
      </main>

      <PublicFooter locale={locale} communityUrl={communityHomeUrl} />
    </div>
  )
}
