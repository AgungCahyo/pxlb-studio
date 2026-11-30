import type { RefObject } from 'react'
import type { RecoverySnapshotRecord } from '../../storage'
import { useStudioText } from '../../localeContext'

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
  readonly onAddReferenceFiles: (files: FileList | null) => void
  readonly onReferenceLayerFileChange: (files: FileList | null) => void
  readonly onRestoreRecovery: () => void
  readonly onDiscardRecovery: () => void
  readonly onResolveSyncConflict: (choice: 'keep-local' | 'use-disk') => void
  readonly onCancelSyncConflict: () => void
}

export function WorkspaceModals({
  referenceInputRef,
  refLayerInputRef,
  recoveryCandidate,
  syncConflict,
  onAddReferenceFiles,
  onReferenceLayerFileChange,
  onRestoreRecovery,
  onDiscardRecovery,
  onResolveSyncConflict,
  onCancelSyncConflict,
}: WorkspaceModalsProps) {
  const t = useStudioText()
  return (
    <>
      <input
        ref={referenceInputRef}
        className="hidden-input"
        type="file"
        accept="image/*"
        multiple
        aria-label="Import reference images"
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
        aria-label="Import reference layer image or GIF"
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
              Unsaved changes for <strong>{recoveryCandidate.title}</strong> were found from{' '}
              {new Date(recoveryCandidate.updatedAt).toLocaleString()}.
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
            <p>
              <strong>{syncConflict.filename}</strong> was modified externally since your last sync.
              Choose which version to keep.
            </p>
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
    </>
  )
}
