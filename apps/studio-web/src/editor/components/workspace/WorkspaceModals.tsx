import type { RefObject } from 'react'
import type { CommunityLaunchContext } from '../../community/contract'
import type { RecoverySnapshotRecord } from '../../storage'
import { useStudioText } from '../../localeContext'
import type {
  CloudSyncConflict,
  CloudSyncResolutionChoice,
  DriveConnectionState,
  PendingDriveMutation,
} from '../../storage/storageContracts'

export interface SyncConflictInfo {
  readonly filename: string
  readonly bytes: Uint8Array
  readonly diskLastModified: number
}

export interface WorkspaceModalsProps {
  readonly referenceInputRef: RefObject<HTMLInputElement | null>
  readonly refLayerInputRef: RefObject<HTMLInputElement | null>
  readonly recoveryCandidate: RecoverySnapshotRecord | null
  readonly syncConflict: SyncConflictInfo | null
  readonly cloudSyncConflict?: CloudSyncConflict | null
  readonly pendingDriveMutation?: PendingDriveMutation | null
  readonly onAddReferenceFiles: (files: FileList | null) => void
  readonly onReferenceLayerFileChange: (files: FileList | null) => void
  readonly onRestoreRecovery: () => void
  readonly onDiscardRecovery: () => void
  readonly onResolveSyncConflict: (choice: 'keep-local' | 'use-disk') => void
  readonly onCancelSyncConflict: () => void
  readonly onResolveCloudSyncConflict?: (choice: CloudSyncResolutionChoice) => void
  readonly onCancelCloudSyncConflict?: () => void
  readonly onConfirmDriveMutation?: () => void
  readonly onCancelDriveMutation?: () => void
  readonly unsavedChangesOpen?: boolean
  readonly unsavedProjectTitle?: string
  readonly onSaveAndLeave?: () => void
  readonly onDiscardAndLeave?: () => void
  readonly onCancelUnsavedLeave?: () => void
  readonly missingProjectId?: string | null
  readonly missingProjectContext?: CommunityLaunchContext | null
  readonly driveConnectionState?: DriveConnectionState | undefined
  readonly driveNeedsAuth?: boolean
  readonly driveSigningIn?: boolean
  readonly driveUserEmail?: string | null
  readonly onRecoverProjectFromDrive?: () => void
  readonly onRecoverProjectCrashSnapshot?: () => void
  readonly onRecoverProjectDashboard?: () => void
  readonly onStartFreshFromMissingProject?: () => void
}

export function WorkspaceModals({
  referenceInputRef,
  refLayerInputRef,
  recoveryCandidate,
  syncConflict,
  cloudSyncConflict = null,
  pendingDriveMutation = null,
  onAddReferenceFiles,
  onReferenceLayerFileChange,
  onRestoreRecovery,
  onDiscardRecovery,
  onResolveSyncConflict,
  onCancelSyncConflict,
  onResolveCloudSyncConflict,
  onCancelCloudSyncConflict,
  onConfirmDriveMutation,
  onCancelDriveMutation,
  unsavedChangesOpen = false,
  unsavedProjectTitle = 'Untitled',
  onSaveAndLeave,
  onDiscardAndLeave,
  onCancelUnsavedLeave,
  missingProjectId = null,
  missingProjectContext = null,
  driveConnectionState,
  driveNeedsAuth = true,
  driveSigningIn = false,
  driveUserEmail = null,
  onRecoverProjectFromDrive,
  onRecoverProjectCrashSnapshot,
  onRecoverProjectDashboard,
  onStartFreshFromMissingProject,
}: WorkspaceModalsProps) {
  const t = useStudioText()
  const hasCrashRecoveryMatch =
    missingProjectId !== null && recoveryCandidate !== null && recoveryCandidate.projectId === missingProjectId
  return (
    <>
      <input
        ref={referenceInputRef}
        className="hidden-input"
        type="file"
        accept="image/*"
        multiple
        aria-label={t('workspace.extra.importRefAria')}
        onChange={(event) => {
          onAddReferenceFiles(event.target.files)
          event.target.value = ''
        }}
      />

      <input
        ref={refLayerInputRef}
        className="hidden-input"
        type="file"
        accept="image/*,.gif"
        aria-label={t('workspace.extra.importRefLayerAria')}
        onChange={(event) => {
          onReferenceLayerFileChange(event.target.files)
          event.target.value = ''
        }}
      />

      {recoveryCandidate !== null ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-label={t('recovery.title')}
          data-testid="recovery-modal"
        >
          <div className="recovery-modal-card bevel-panel">
            <h3>{t('recovery.heading')}</h3>
            <p>
              {t('workspace.extra.recoveryText', {
                title: recoveryCandidate.title,
                time: new Date(recoveryCandidate.updatedAt).toLocaleString(),
              })}
            </p>
            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button button-accent"
                data-testid="recovery-restore"
                onClick={onRestoreRecovery}
              >
                {t('recovery.restore')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="recovery-discard"
                onClick={onDiscardRecovery}
              >
                {t('recovery.discard')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {syncConflict !== null ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-label={t('sync.title')}
          data-testid="sync-conflict-modal"
        >
          <div className="recovery-modal-card bevel-panel">
            <h3>{t('sync.heading')}</h3>
            <p>{t('workspace.extra.syncText', { filename: syncConflict.filename })}</p>
            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button button-accent"
                data-testid="sync-keep-local"
                onClick={() => onResolveSyncConflict('keep-local')}
              >
                {t('sync.keepLocal')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="sync-use-disk"
                onClick={() => onResolveSyncConflict('use-disk')}
              >
                {t('sync.useDisk')}
              </button>
              <button type="button" className="button" onClick={onCancelSyncConflict}>
                {t('sync.cancel')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {cloudSyncConflict !== null && pendingDriveMutation === null ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-label={t('cloudConflict.title')}
          data-testid="cloud-sync-conflict-modal"
        >
          <div className="recovery-modal-card cloud-conflict-card bevel-panel">
            <h3>{t('cloudConflict.heading')}</h3>
            <p>
              {t('cloudConflict.body', {
                title: cloudSyncConflict.title,
                localTime: new Date(cloudSyncConflict.localEnvelope.updatedAt).toLocaleString(),
                remoteTime: new Date(cloudSyncConflict.remoteProject.envelope.updatedAt).toLocaleString(),
              })}
            </p>
            <div className="cloud-conflict-actions">
              <button
                type="button"
                className="button button-accent"
                data-testid="cloud-conflict-keep-local"
                onClick={() => onResolveCloudSyncConflict?.('keepLocal')}
              >
                {t('cloudConflict.keepLocal')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="cloud-conflict-use-remote"
                onClick={() => onResolveCloudSyncConflict?.('useRemote')}
              >
                {t('cloudConflict.useRemote')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="cloud-conflict-branch"
                onClick={() => onResolveCloudSyncConflict?.('branch')}
              >
                {t('cloudConflict.branch')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="cloud-conflict-recover"
                onClick={() => onResolveCloudSyncConflict?.('recover')}
              >
                {t('cloudConflict.recover')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="cloud-conflict-cancel"
                onClick={() => onCancelCloudSyncConflict?.()}
              >
                {t('cloudConflict.cancel')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingDriveMutation !== null ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-label={t('driveConfirm.title')}
          data-testid="drive-confirm-modal"
        >
          <div className="recovery-modal-card bevel-panel">
            <h3>
              {pendingDriveMutation.kind === 'overwrite-remote'
                ? t('driveConfirm.overwriteHeading')
                : pendingDriveMutation.items.length === 1
                  ? t('driveConfirm.deleteSingleHeading')
                  : t('driveConfirm.deleteManyHeading', {
                      count: pendingDriveMutation.items.length,
                    })}
            </h3>
            <p>
              {pendingDriveMutation.kind === 'overwrite-remote'
                ? t('driveConfirm.overwriteBody', {
                    title: pendingDriveMutation.title,
                    revision: pendingDriveMutation.remoteRevision,
                  })
                : pendingDriveMutation.items.length === 1
                  ? t('driveConfirm.deleteSingleBody', {
                      title: pendingDriveMutation.items[0]?.title ?? 'Untitled',
                    })
                  : t('driveConfirm.deleteManyBody', {
                      count: pendingDriveMutation.items.length,
                      names: pendingDriveMutation.items.map((item) => item.title).join(', '),
                    })}
            </p>
            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button danger-btn"
                data-testid="drive-confirm-proceed"
                onClick={() => onConfirmDriveMutation?.()}
              >
                {t('driveConfirm.confirm')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="drive-confirm-cancel"
                onClick={() => onCancelDriveMutation?.()}
              >
                {t('driveConfirm.cancel')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {missingProjectId !== null ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('workspace.missing.aria')}
          data-testid="project-recovery-modal"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="recovery-modal-card bevel-panel">
            <h3>{t('workspace.missing.heading')}</h3>
            <p>{t('workspace.missing.body', { id: missingProjectId })}</p>
            {missingProjectContext &&
            (missingProjectContext.challenge ||
              missingProjectContext.group ||
              missingProjectContext.canvasLabel ||
              missingProjectContext.remixFrom) ? (
              <div className="community-context-box">
                {missingProjectContext.challenge ? (
                  <span className="community-context-chip">
                    {t('community.bridge.challengeChip', { value: missingProjectContext.challenge })}
                  </span>
                ) : null}
                {missingProjectContext.group ? (
                  <span className="community-context-chip">
                    {t('community.bridge.groupChip', { value: missingProjectContext.group })}
                  </span>
                ) : null}
                {missingProjectContext.canvasLabel ? (
                  <span className="community-context-chip">
                    {t('community.bridge.canvasChip', { value: missingProjectContext.canvasLabel })}
                  </span>
                ) : null}
                {missingProjectContext.remixFrom ? (
                  <span className="community-context-chip">
                    {t('community.bridge.remixChip', { value: missingProjectContext.remixFrom })}
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="cloud-conflict-actions">
              {hasCrashRecoveryMatch && onRecoverProjectCrashSnapshot ? (
                <button
                  type="button"
                  className="button button-accent"
                  data-testid="project-recovery-restore-crash"
                  onClick={onRecoverProjectCrashSnapshot}
                >
                  {t('workspace.missing.restoreCrash')}
                </button>
              ) : null}
              {onRecoverProjectFromDrive ? (
                <button
                  type="button"
                  className="button button-accent"
                  data-testid="project-recovery-drive"
                  disabled={driveSigningIn || driveConnectionState === 'restoring'}
                  onClick={onRecoverProjectFromDrive}
                >
                  {driveSigningIn
                    ? t('workspace.missing.connectingDrive')
                    : driveConnectionState === 'restoring'
                      ? t('storage.drive.status.restoring')
                      : driveConnectionState === 'auth-expired' ||
                          driveConnectionState === 'permission-required'
                        ? t('storage.drive.reconnect')
                        : driveNeedsAuth
                          ? t('workspace.missing.connectDrive')
                          : t('workspace.missing.checkDrive', {
                              email: driveUserEmail || t('dashboard.driveConnected'),
                            })}
                </button>
              ) : null}
              {onStartFreshFromMissingProject ? (
                <button
                  type="button"
                  className="button"
                  data-testid="project-recovery-fresh"
                  onClick={onStartFreshFromMissingProject}
                >
                  {t('workspace.missing.startFresh')}
                </button>
              ) : null}
              {onRecoverProjectDashboard ? (
                <button
                  type="button"
                  className="button"
                  data-testid="project-recovery-dashboard"
                  onClick={onRecoverProjectDashboard}
                >
                  {t('workspace.missing.openDashboard')}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {unsavedChangesOpen ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('workspace.unsaved.aria')}
          data-testid="unsaved-changes-modal"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="recovery-modal-card bevel-panel">
            <h3>{t('workspace.unsaved.heading')}</h3>
            <p>{t('workspace.unsaved.body', { title: unsavedProjectTitle })}</p>
            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button button-accent"
                data-testid="unsaved-save-leave"
                onClick={() => onSaveAndLeave?.()}
              >
                {t('workspace.unsaved.saveLeave')}
              </button>
              <button
                type="button"
                className="button danger-btn"
                data-testid="unsaved-discard-leave"
                onClick={() => onDiscardAndLeave?.()}
              >
                {t('workspace.unsaved.discardLeave')}
              </button>
              <button
                type="button"
                className="button"
                data-testid="unsaved-cancel"
                onClick={() => onCancelUnsavedLeave?.()}
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
