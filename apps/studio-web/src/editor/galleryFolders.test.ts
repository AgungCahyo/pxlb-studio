import { afterEach, describe, expect, it } from 'vitest'
import { createEditorDocument } from './model'
import {
  buildSavedProjectEntry,
  countGalleryFolderItems,
  createGalleryFolderInList,
  deleteGalleryFolderInList,
  isGalleryFolderDescendant,
  loadGalleryFolders,
  moveGalleryFolderInList,
  moveProjectToFolderInList,
  normalizeRestoredProjectFolderId,
  renameGalleryFolderInList,
  resolveGalleryBreadcrumbs,
  saveGalleryFolders,
  saveProjectToGalleryChecked,
  type GalleryFolder,
  type SavedProjectEntry,
} from './persistence'

const originalWindow = globalThis.window

afterEach(() => {
  if (originalWindow === undefined) {
    // @ts-expect-error restoring undefined window in node vitest environment
    delete globalThis.window
  } else {
    globalThis.window = originalWindow
  }
})

function installMockLocalStorage(): Map<string, string> {
  const store = new Map<string, string>()
  const mockWindow = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    },
  }
  // @ts-expect-error minimal window stub for unit testing localStorage helpers
  globalThis.window = mockWindow
  return store
}

function makeProject(id: string, title: string, folderId: string | null = null): SavedProjectEntry {
  const snap = createEditorDocument(8, 8, title)
  const doc = { ...snap.document, id }
  const composite = new Uint8ClampedArray(8 * 8 * 4)
  return buildSavedProjectEntry(doc, composite, doc.meta.createdAt, folderId)
}

describe('GAL-FIL-003 gallery folders and drag-to-folder helpers', () => {
  it('creates, renames, nests, and resolves breadcrumbs for gallery folders', () => {
    const emptyBlank = createGalleryFolderInList([], '   ')
    expect(emptyBlank.created).toBeNull()
    expect(emptyBlank.folders).toEqual([])

    const rootRes = createGalleryFolderInList([], '  Characters  ', null)
    expect(rootRes.created).not.toBeNull()
    expect(rootRes.created?.name).toBe('Characters')
    expect(rootRes.created?.parentId).toBeNull()

    const childRes = createGalleryFolderInList(rootRes.folders, 'Enemies', rootRes.created!.id)
    expect(childRes.created).not.toBeNull()
    expect(childRes.created?.parentId).toBe(rootRes.created!.id)

    const breadcrumbs = resolveGalleryBreadcrumbs(childRes.folders, childRes.created!.id)
    expect(breadcrumbs.map((b) => b.name)).toEqual(['Characters', 'Enemies'])

    const renamed = renameGalleryFolderInList(childRes.folders, childRes.created!.id, 'Bosses')
    expect(renamed.find((f) => f.id === childRes.created!.id)?.name).toBe('Bosses')
  })

  it('moves projects between folders and root and counts folder items accurately', () => {
    const f1Res = createGalleryFolderInList([], 'Sprites')
    const f2Res = createGalleryFolderInList(f1Res.folders, 'Tilesets')
    const spritesId = f1Res.created!.id
    const tilesetsId = f2Res.created!.id
    const folders: GalleryFolder[] = f2Res.folders

    const p1 = makeProject('proj-1', 'Hero', null)
    const p2 = makeProject('proj-2', 'Ground', null)

    const movedToSprites = moveProjectToFolderInList([p1, p2], folders, 'proj-1', spritesId)
    expect(movedToSprites.moved?.folderId).toBe(spritesId)
    expect(countGalleryFolderItems(folders, movedToSprites.projects, spritesId)).toBe(1)

    const invalidTarget = moveProjectToFolderInList(movedToSprites.projects, folders, 'proj-1', 'missing')
    expect(invalidTarget.moved).toBeNull()

    const movedToTilesets = moveProjectToFolderInList(
      movedToSprites.projects,
      folders,
      'proj-1',
      tilesetsId,
    )
    expect(movedToTilesets.moved?.folderId).toBe(tilesetsId)
    expect(countGalleryFolderItems(folders, movedToTilesets.projects, spritesId)).toBe(0)
    expect(countGalleryFolderItems(folders, movedToTilesets.projects, tilesetsId)).toBe(1)

    const movedBackToRoot = moveProjectToFolderInList(
      movedToTilesets.projects,
      folders,
      'proj-1',
      null,
    )
    expect(movedBackToRoot.moved?.folderId).toBeNull()
  })

  it('guards against folder cycles and reparents contents safely on delete', () => {
    const rootRes = createGalleryFolderInList([], 'RootFolder')
    const rootId = rootRes.created!.id
    const subRes = createGalleryFolderInList(rootRes.folders, 'SubFolder', rootId)
    const subId = subRes.created!.id
    const leafRes = createGalleryFolderInList(subRes.folders, 'LeafFolder', subId)
    const leafId = leafRes.created!.id

    expect(isGalleryFolderDescendant(leafRes.folders, rootId, rootId)).toBe(true)
    expect(isGalleryFolderDescendant(leafRes.folders, leafId, rootId)).toBe(true)
    expect(isGalleryFolderDescendant(leafRes.folders, rootId, leafId)).toBe(false)

    // Moving parent into descendant must be rejected
    const cycleAttempt = moveGalleryFolderInList(leafRes.folders, rootId, leafId)
    expect(cycleAttempt.moved).toBeNull()

    // Moving leaf directly to root succeeds
    const validFolderMove = moveGalleryFolderInList(leafRes.folders, leafId, null)
    expect(validFolderMove.moved?.parentId).toBeNull()

    // Deleting SubFolder moves its projects and child folders up to RootFolder safely
    const pInSub = makeProject('proj-sub', 'SubArt', subId)
    const deleted = deleteGalleryFolderInList(leafRes.folders, [pInSub], subId)
    expect(deleted.fallbackParentId).toBe(rootId)
    expect(deleted.folders.some((f) => f.id === subId)).toBe(false)
    expect(deleted.folders.find((f) => f.id === leafId)?.parentId).toBe(rootId)
    expect(deleted.projects.find((p) => p.id === 'proj-sub')?.folderId).toBe(rootId)

    // Restoring from trash into deleted folder normalizes to root (null)
    expect(normalizeRestoredProjectFolderId(subId, deleted.folders)).toBeNull()
    expect(normalizeRestoredProjectFolderId(rootId, deleted.folders)).toBe(rootId)
  })

  it('persists folders and preserves project folderId across localStorage saves', () => {
    installMockLocalStorage()

    const fRes = createGalleryFolderInList([], 'Monsters')
    const folderId = fRes.created!.id
    const saveRes = saveGalleryFolders(fRes.folders)
    expect(saveRes.ok).toBe(true)
    expect(loadGalleryFolders()).toHaveLength(1)
    expect(loadGalleryFolders()[0]?.id).toBe(folderId)

    const snap = createEditorDocument(8, 8, 'Slime')
    const composite = new Uint8ClampedArray(8 * 8 * 4)
    const initialSave = saveProjectToGalleryChecked(snap.document, composite, folderId)
    expect(initialSave.writeResult.ok).toBe(true)
    expect(initialSave.entries[0]?.folderId).toBe(folderId)

    // Subsequent edit/save on the same artwork without passing fallbackFolderId keeps its folderId
    const editedDoc = {
      ...snap.document,
      meta: { ...snap.document.meta, title: 'King Slime' },
    }
    const resaved = saveProjectToGalleryChecked(editedDoc, composite)
    expect(resaved.entries[0]?.title).toBe('King Slime')
    expect(resaved.entries[0]?.folderId).toBe(folderId)
  })
})
