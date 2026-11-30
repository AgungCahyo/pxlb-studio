import { describe, expect, it } from 'vitest'
import {
  appendArtworkBackup,
  backupIsDue,
  EMPTY_BACKUP_LIBRARY,
  makeArtworkBackup,
  normalizeBackupDestination,
  normalizeBackupEnabled,
  normalizeBackupIntervalMinutes,
  normalizeBackupLibrary,
  normalizeBackupMaxCount,
  projectEntryFromBackup,
  removeBackupsForProject,
} from './backups'
import { createEditorDocument } from './model'
import { deserializeDocument, type SavedProjectEntry } from './persistence'

describe('Artwork auto-backup versions (GAL-STR-003)', () => {
  it('normalizes settings, skips identical documents, and keeps only the newest versions', () => {
    expect(normalizeBackupEnabled(true)).toBe(true)
    expect(normalizeBackupEnabled('yes')).toBe(false)
    expect(normalizeBackupIntervalMinutes(undefined)).toBe(15)
    expect(normalizeBackupIntervalMinutes(1)).toBe(1)
    expect(normalizeBackupIntervalMinutes(0)).toBe(15)
    expect(normalizeBackupMaxCount(2)).toBe(2)
    expect(normalizeBackupMaxCount(99)).toBe(5)
    expect(normalizeBackupDestination('icloud')).toBe('icloud')
    expect(normalizeBackupDestination('cloud')).toBe('device')
    expect(normalizeBackupLibrary({ backups: [{ id: 1 }], lastBackupAt: { a: 't', b: 4 } })).toEqual({
      backups: [],
      lastBackupAt: { a: 't' },
    })

    const doc = createEditorDocument(8, 8, 'Sprite').document
    const first = makeArtworkBackup(doc, '2026-11-30T00:00:00.000Z')
    const renamed = { ...doc, meta: { ...doc.meta, title: 'Sprite 2' } }
    const second = makeArtworkBackup(renamed, '2026-11-30T00:01:00.000Z')
    const third = makeArtworkBackup(
      { ...renamed, meta: { ...renamed.meta, title: 'Sprite 3' } },
      '2026-11-30T00:02:00.000Z',
    )

    expect(backupIsDue(undefined, Date.parse(first.createdAt), 1)).toBe(true)
    expect(backupIsDue(first.createdAt, Date.parse(first.createdAt) + 30_000, 1)).toBe(false)
    expect(backupIsDue(first.createdAt, Date.parse(first.createdAt) + 60_000, 1)).toBe(true)

    const stored = appendArtworkBackup(EMPTY_BACKUP_LIBRARY, first, 2, first.createdAt)
    expect(stored.stored).toBe(true)
    const duplicate = appendArtworkBackup(stored.library, { ...first, id: 'other' }, 2, second.createdAt)
    expect(duplicate.stored).toBe(false)
    expect(duplicate.library.backups).toHaveLength(1)
    expect(duplicate.library.lastBackupAt[doc.id]).toBe(second.createdAt)

    const two = appendArtworkBackup(duplicate.library, second, 2, second.createdAt)
    const three = appendArtworkBackup(two.library, third, 2, third.createdAt)
    expect(three.library.backups.map((item) => item.title)).toEqual(['Sprite 3', 'Sprite 2'])

    const entry: SavedProjectEntry = {
      id: doc.id,
      title: 'Sprite 3',
      width: 8,
      height: 8,
      layerCount: 1,
      frameCount: 1,
      updatedAt: third.createdAt,
      thumbnailUrl: null,
      documentJson: third.documentJson,
    }
    const restored = projectEntryFromBackup(entry, second, '2026-11-30T00:03:00.000Z')
    expect(restored?.title).toBe('Sprite 2')
    expect(deserializeDocument(restored?.documentJson ?? '')?.meta.title).toBe('Sprite 2')
    expect(projectEntryFromBackup(entry, { ...second, projectId: 'other' }, third.createdAt)).toBeNull()
    expect(removeBackupsForProject(three.library, doc.id).backups).toEqual([])
  })
})
