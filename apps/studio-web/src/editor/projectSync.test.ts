import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import { compositeDocument, createEditorDocument, paintSegment, resolveColorIndex } from './model'
import {
  IndexedDbWorkingStorageAdapter,
  MemoryProjectStorageAdapter,
  ProjectSyncManager,
  buildProjectEnvelope,
  computeProjectContentHash,
  isProjectEnvelope,
  normalizeCloudSyncMetaMap,
} from './storage/projectSyncService'
import {
  normalizeStorageLocation,
  type ProjectEnvelope,
  type RecoveryEvent,
  type WorkingCopy,
  type WorkingStorageAdapter,
} from './storage/storageContracts'

class MemoryWorkingStorage implements WorkingStorageAdapter {
  private readonly copies = new Map<string, WorkingCopy>()
  private readonly journals = new Map<string, RecoveryEvent[]>()

  async readWorking(projectId: string): Promise<WorkingCopy | null> {
    return this.copies.get(projectId) ?? null
  }

  async writeWorking(projectId: string, copy: WorkingCopy): Promise<void> {
    this.copies.set(projectId, copy)
  }

  async appendJournal(event: RecoveryEvent): Promise<void> {
    const prev = this.journals.get(event.projectId) ?? []
    this.journals.set(event.projectId, [...prev, event])
  }

  async readJournal(projectId: string): Promise<RecoveryEvent[]> {
    return [...(this.journals.get(projectId) ?? [])]
  }

  async clearWorking(projectId: string): Promise<void> {
    this.copies.delete(projectId)
  }
}

function makeEnvelope(title: string, id = 'proj-1', width = 16, height = 16): ProjectEnvelope {
  const { document } = createEditorDocument(width, height, title)
  const fixedDoc = { ...document, id }
  const composite = compositeDocument(fixedDoc, fixedDoc.activeFrameId)
  return buildProjectEnvelope(fixedDoc, composite, fixedDoc.meta.createdAt, null)
}

describe('GAL-STR-001 project storage & sync engine', () => {
  it('defaults workspace storageLocation to device and normalizes valid modes', () => {
    expect(DEFAULT_PREFS.storageLocation).toBe('device')
    expect(normalizeStorageLocation(undefined)).toBe('device')
    expect(normalizeStorageLocation('invalid')).toBe('device')
    expect(normalizeStorageLocation('google-drive')).toBe('google-drive')

    expect(normalizeWorkspacePrefs({ ...DEFAULT_PREFS, storageLocation: 'google-drive' }).storageLocation).toBe(
      'google-drive',
    )
    expect(
      normalizeWorkspacePrefs({
        ...DEFAULT_PREFS,
        storageLocation: 'bogus' as 'device',
      }).storageLocation,
    ).toBe('device')
  })

  it('builds and validates versioned ProjectEnvelope objects without tokens', () => {
    const env = makeEnvelope('Hero Sprite', 'proj-env', 24, 32)
    expect(isProjectEnvelope(env)).toBe(true)
    expect(env.projectVersion).toBeGreaterThanOrEqual(1)
    expect(env.pixelVersion).toBeGreaterThanOrEqual(1)
    expect(typeof env.engineVersion).toBe('string')
    expect(env.width).toBe(24)
    expect(env.height).toBe(32)
    expect(env.layerCount).toBe(2)
    expect(env.frameCount).toBe(1)
    expect(env.projectId).toBe('proj-env')
    expect(isProjectEnvelope({ projectId: 'bad' })).toBe(false)
    expect(isProjectEnvelope(null)).toBe(false)
  })

  it('queues edits while offline and replays queued projects once online', async () => {
    let online = false
    const adapter = new MemoryProjectStorageAdapter()
    adapter.setOffline(true)
    const working = new MemoryWorkingStorage()
    const mgr = new ProjectSyncManager({
      adapter,
      workingStorage: working,
      isOnline: () => online,
    })

    const env = makeEnvelope('Offline Art', 'proj-offline')
    mgr.markDirty(env.projectId)
    expect(mgr.status().state).toBe('offline')
    expect(mgr.status().pendingCount).toBe(1)

    const queuedRes = await mgr.flush(env.projectId, () => env)
    expect(queuedRes.outcome).toBe('queued')
    if (queuedRes.outcome === 'queued') {
      expect(queuedRes.offline).toBe(true)
    }

    // Reconnect and replay pending queue
    online = true
    adapter.setOffline(false)
    const replay = await mgr.flushPendingQueue((id) => (id === env.projectId ? env : null))
    expect(replay.syncedIds).toEqual([env.projectId])
    expect(replay.queuedIds).toEqual([])
    expect(replay.conflict).toBeNull()
    expect(mgr.status().state).toBe('synced')
    expect(mgr.status().pendingCount).toBe(0)

    const remote = await adapter.readProject({
      projectId: env.projectId,
      title: env.title,
      updatedAt: env.updatedAt,
    })
    expect(remote?.envelope.title).toBe('Offline Art')
  })

  it('pulls remote-only updates and detects conflicts on revision mismatch', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MemoryWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    const localV1 = makeEnvelope('Cloud Piece', 'proj-sync')
    const firstFlush = await mgr.flush(localV1.projectId, () => localV1)
    expect(firstFlush.outcome).toBe('synced')

    // Simulate another device pushing a remote revision while client edits locally
    const remoteV2 = { ...makeEnvelope('Cloud Piece Remote', 'proj-sync'), updatedAt: '2026-12-01T12:00:00.000Z' }
    adapter.seedRemote(remoteV2, 'rev-other-device')

    const localEdited = { ...makeEnvelope('Cloud Piece Local', 'proj-sync'), updatedAt: '2026-12-01T12:05:00.000Z' }
    const flushRes = await mgr.flush(localEdited.projectId, () => localEdited)
    expect(flushRes.outcome).toBe('conflict')
    expect(mgr.status().state).toBe('conflict')
    expect(mgr.getConflict()?.remoteProject.revision).toBe('rev-other-device')

    // Conflict should have recorded a recovery journal event
    const journal = await working.readJournal('proj-sync')
    expect(journal.some((evt) => evt.kind === 'sync-conflict')).toBe(true)

    // Remote-only project is downloaded via pullRemoteUpdates
    const pullAdapter = new MemoryProjectStorageAdapter()
    const pullMgr = new ProjectSyncManager({
      adapter: pullAdapter,
      workingStorage: new MemoryWorkingStorage(),
      isOnline: () => true,
    })
    const remoteOnly = makeEnvelope('Remote Only', 'proj-remote-only')
    pullAdapter.seedRemote(remoteOnly, 'rev-remote-only-1')
    const pull = await pullMgr.pullRemoteUpdates({})
    expect(pull.conflict).toBeNull()
    expect(pull.updatedEnvelopes.map((e) => e.projectId)).toContain('proj-remote-only')
  })

  it('supports all four conflict resolution strategies with explicit overwrite confirmation', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MemoryWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    const baseEnv = makeEnvelope('Shared Art', 'proj-c')
    await mgr.flush(baseEnv.projectId, () => baseEnv)

    const remoteEnv = { ...makeEnvelope('Shared Remote', 'proj-c'), updatedAt: '2026-12-01T13:00:00.000Z' }
    adapter.seedRemote(remoteEnv, 'rev-conflict-2')
    const localEnv = { ...makeEnvelope('Shared Local', 'proj-c'), updatedAt: '2026-12-01T13:05:00.000Z' }
    const conflictRes = await mgr.flush(localEnv.projectId, () => localEnv)
    expect(conflictRes.outcome).toBe('conflict')
    const conflict = mgr.getConflict()!

    const saveLocalBackup = vi.fn(async (_env: ProjectEnvelope) => {})
    const applyEnvelopeLocally = vi.fn(async (_env: ProjectEnvelope, _active: boolean) => {})
    const createBranchEnvelope = vi.fn(async (env: ProjectEnvelope): Promise<ProjectEnvelope> => ({
      ...env,
      projectId: `${env.projectId}-branch-1`,
      title: `${env.title} (Local branch)`,
    }))

    // 1. keepLocal requires explicit confirmation
    const unconfirmed = await mgr.resolveConflict(conflict, 'keepLocal', {
      saveLocalBackup,
      applyEnvelopeLocally,
      createBranchEnvelope,
    })
    expect(unconfirmed.outcome).toBe('needs-confirmation')

    // Confirmed keepLocal overwrites remote safely
    const confirmed = await mgr.resolveConflict(conflict, 'keepLocal', {
      saveLocalBackup,
      applyEnvelopeLocally,
      createBranchEnvelope,
      confirmedRemoteOverwrite: true,
    })
    expect(confirmed.outcome).toBe('synced')
    expect((await adapter.readProject({ projectId: 'proj-c', title: 'x', updatedAt: '' }))?.envelope.title).toBe(
      'Shared Local',
    )

    // 2. useRemote creates local backup before applying remote
    adapter.seedRemote(remoteEnv, 'rev-conflict-3')
    await mgr.flush('proj-c', () => localEnv)
    const conflict2 = mgr.getConflict()!
    const useRemoteRes = await mgr.resolveConflict(conflict2, 'useRemote', {
      saveLocalBackup,
      applyEnvelopeLocally,
      createBranchEnvelope,
    })
    expect(useRemoteRes.outcome).toBe('synced')
    expect(saveLocalBackup).toHaveBeenCalledWith(localEnv)
    expect(applyEnvelopeLocally).toHaveBeenCalledWith(remoteEnv, true)

    // 3. branch preserves remote AND creates forked copy uploaded to remote
    const remoteEnvV4 = { ...makeEnvelope('Shared Remote v4', 'proj-c'), updatedAt: '2026-12-01T13:10:00.000Z' }
    adapter.seedRemote(remoteEnvV4, 'rev-conflict-4')
    await mgr.flush('proj-c', () => localEnv)
    const conflict3 = mgr.getConflict()!
    const branchRes = await mgr.resolveConflict(conflict3, 'branch', {
      saveLocalBackup,
      applyEnvelopeLocally,
      createBranchEnvelope,
    })
    expect(branchRes.outcome).toBe('synced')
    expect(createBranchEnvelope).toHaveBeenCalledWith(localEnv)
    expect(applyEnvelopeLocally).toHaveBeenCalledWith(remoteEnvV4, false)
    const branchedRemote = await adapter.readProject({
      projectId: 'proj-c-branch-1',
      title: '',
      updatedAt: '',
    })
    expect(branchedRemote?.envelope.title).toBe('Shared Local (Local branch)')

    // 4. recover restores from WorkingStorageAdapter
    const workingSnapshot = { ...makeEnvelope('Working Recovery Copy', 'proj-c'), updatedAt: '2026-12-01T14:00:00.000Z' }
    await working.writeWorking('proj-c', {
      projectId: 'proj-c',
      envelope: workingSnapshot,
      dirty: true,
      updatedAt: workingSnapshot.updatedAt,
    })
    const remoteEnvV5 = { ...makeEnvelope('Shared Remote v5', 'proj-c'), updatedAt: '2026-12-01T13:20:00.000Z' }
    adapter.seedRemote(remoteEnvV5, 'rev-conflict-5')
    await mgr.flush('proj-c', () => localEnv)
    const conflict4 = mgr.getConflict()!
    const recoverRes = await mgr.resolveConflict(conflict4, 'recover', {
      saveLocalBackup,
      applyEnvelopeLocally,
      createBranchEnvelope,
    })
    expect(recoverRes.outcome).toBe('recovered')
    if (recoverRes.outcome === 'recovered') {
      expect(recoverRes.envelope?.title).toBe('Working Recovery Copy')
    }
    expect(applyEnvelopeLocally).toHaveBeenCalledWith(workingSnapshot, true)
  })

  it('requires confirmedMutation for remote deletion and clears IndexedDB journal fallback cleanly', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const env = makeEnvelope('Trash Art', 'proj-del')
    adapter.seedRemote(env, 'rev-del-1')

    const denied = await adapter.deleteProject({
      projectId: 'proj-del',
      title: 'Trash Art',
      updatedAt: env.updatedAt,
    })
    expect(denied.deleted).toBe(false)

    const confirmed = await adapter.deleteProject(
      { projectId: 'proj-del', title: 'Trash Art', updatedAt: env.updatedAt },
      { confirmedMutation: true },
    )
    expect(confirmed.deleted).toBe(true)
    expect(await adapter.readProject({ projectId: 'proj-del', title: 'Trash Art', updatedAt: '' })).toBeNull()

    // IndexedDbWorkingStorageAdapter journal fallback works even without recovery snapshot
    const idbWorking = new IndexedDbWorkingStorageAdapter()
    await idbWorking.appendJournal({
      id: 'j1',
      projectId: 'proj-j',
      kind: 'snapshot',
      timestamp: '2026-12-01T10:00:00.000Z',
      envelope: makeEnvelope('Journal Copy', 'proj-j'),
    })
    const copy = await idbWorking.readWorking('proj-j')
    expect(copy?.envelope.title).toBe('Journal Copy')
  })

  it('sanitizes persisted cloud sync metadata maps', () => {
    const cleaned = normalizeCloudSyncMetaMap({
      valid: {
        projectId: 'valid',
        remoteFileId: 'drive-123',
        lastSyncedRevision: 'rev-1',
        lastSyncedAt: '2026-12-01T00:00:00.000Z',
        pendingSync: true,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      invalid: { foo: 'bar' },
      nullEntry: null,
    })
    expect(Object.keys(cleaned)).toEqual(['valid'])
    expect(cleaned.valid?.remoteFileId).toBe('drive-123')
    expect(cleaned.valid?.pendingSync).toBe(true)
    expect(normalizeCloudSyncMetaMap(null)).toEqual({})
  })

  it('computes deterministic content hashes ignoring volatile edit timestamps', () => {
    const envA = makeEnvelope('Pixel Hash', 'proj-hash')
    const envB: ProjectEnvelope = {
      ...envA,
      updatedAt: '2026-12-02T01:02:03.000Z',
    }
    expect(computeProjectContentHash(envA)).toBe(computeProjectContentHash(envB))

    const envC = makeEnvelope('Pixel Hash Renamed', 'proj-hash')
    expect(computeProjectContentHash(envC)).not.toBe(computeProjectContentHash(envA))
  })

  it('serializes overlapping flushes under async latency without false conflicts and retains in-flight dirty edits', async () => {
    const base = new MemoryProjectStorageAdapter()
    const working = new MemoryWorkingStorage()

    let releaseFirstWrite: (() => void) | null = null
    let writeCalls = 0
    const slowAdapter: typeof base = Object.assign(Object.create(Object.getPrototypeOf(base)), base, {
      readProject: base.readProject.bind(base),
      listProjects: base.listProjects.bind(base),
      deleteProject: base.deleteProject.bind(base),
      async writeProject(
        ref: Parameters<typeof base.writeProject>[0],
        envelope: Parameters<typeof base.writeProject>[1],
        options: Parameters<typeof base.writeProject>[2],
      ) {
        writeCalls += 1
        if (writeCalls === 1) {
          await new Promise<void>((resolve) => {
            releaseFirstWrite = resolve
          })
        }
        return base.writeProject(ref, envelope, options)
      },
    })

    const mgr = new ProjectSyncManager({ adapter: slowAdapter, workingStorage: working, isOnline: () => true })
    const v1 = makeEnvelope('Stroke 1', 'proj-serial')
    const v2 = makeEnvelope('Stroke 2', 'proj-serial')
    let activeEnvelope = v1

    mgr.markDirty('proj-serial')
    const flush1Promise = mgr.flush('proj-serial', () => activeEnvelope)

    // Simulate a second rapid drawing stroke arriving while upload 1 is in-flight
    await new Promise((r) => setTimeout(r, 5))
    activeEnvelope = v2
    mgr.markDirty('proj-serial')
    const flush2Promise = mgr.flush('proj-serial', () => activeEnvelope)

    expect(releaseFirstWrite).not.toBeNull()
    releaseFirstWrite!()

    const [res1, res2] = await Promise.all([flush1Promise, flush2Promise])
    expect(res1.outcome).toBe('synced')
    expect(res2.outcome).toBe('synced')
    expect(mgr.getConflict()).toBeNull()
    expect(mgr.status().pendingCount).toBe(0)

    const remote = await base.readProject({ projectId: 'proj-serial', title: '', updatedAt: '' })
    expect(remote?.envelope.title).toBe('Stroke 2')
  })

  it('does not flag false conflict when remote revision bumps metadata-only with identical content hash', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MemoryWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    const baseEnv = makeEnvelope('Same Art', 'proj-meta-bump')
    await mgr.flush(baseEnv.projectId, () => baseEnv)

    // Simulate Drive bumping revisionId/modifiedTime without changing project content
    adapter.seedRemote({ ...baseEnv, updatedAt: '2026-12-02T05:00:00.000Z' }, 'rev-meta-only-2')

    // Local user paints a pixel and saves
    const snap = createEditorDocument(16, 16, 'Same Art')
    const colored = resolveColorIndex({ ...snap.document, id: 'proj-meta-bump' }, '#ff0000')!
    const painted = paintSegment(
      { ...snap, document: colored.document },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      colored.index,
    )
    const editedEnv = buildProjectEnvelope(
      painted,
      compositeDocument(painted, painted.activeFrameId),
      painted.meta.createdAt,
      null,
    )

    mgr.markDirty('proj-meta-bump')
    const res = await mgr.flush('proj-meta-bump', () => editedEnv)
    expect(res.outcome).toBe('synced')
    expect(mgr.getConflict()).toBeNull()
  })

  it('suppresses repeat conflict modal after Later until a newer revision or explicit sync', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MemoryWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    const base = makeEnvelope('Base', 'proj-suppress')
    await mgr.flush(base.projectId, () => base)

    const remoteV2 = makeEnvelope('Remote Edit', 'proj-suppress')
    adapter.seedRemote(remoteV2, 'rev-remote-2')
    const localV2 = makeEnvelope('Local Edit', 'proj-suppress')
    mgr.markDirty('proj-suppress')

    const first = await mgr.flush('proj-suppress', () => localV2)
    expect(first.outcome).toBe('conflict')

    // User clicks Later -> dismisses conflict for rev-remote-2
    mgr.clearConflict({ suppressRevision: true })
    expect(mgr.getConflict()).toBeNull()

    // Background autosave on subsequent edits should not re-pop modal for same rev-remote-2
    const bgRes = await mgr.flush('proj-suppress', () => localV2, { suppressIfDismissedRevision: true })
    expect(bgRes.outcome).toBe('queued')
    expect(mgr.getConflict()).toBeNull()

    // Explicit pull with includeDismissed: true surfaces it again
    const explicitPull = await mgr.pullRemoteUpdates({ 'proj-suppress': localV2 }, { includeDismissed: true })
    expect(explicitPull.conflict?.remoteProject.revision).toBe('rev-remote-2')
  })
})
