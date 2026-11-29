# GAL-FIL-003 — Gallery Folder Creation & Drag-and-Drop Move to Folder

## A. Overview
- **Feature ID**: `GAL-FIL-003`
- **Feature Name**: Gallery Folder creation & Drag-and-drop Move to Folder
- **System / Subsystem**: `Gallery & Project Storage` / `File Operations` (`GAL-FIL`)
- **Purpose**: Enables users to organize saved artworks in the Pixquare Gallery using hierarchical folders, inline folder creation/renaming/safe deletion, breadcrumb navigation, and pointer drag-and-drop movement of artworks and folders between directories and root, with durable persistence across IndexedDB and `localStorage` fallback.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/gallery/misc.md` (*Create folders*)
  - `pixquare-reference/pixquare-knowledge-base/documentation/gallery/file-operations.md` (*Drag files to move into folder*)

## B. Functionality
- **Gallery Folder Model & Pure Operations (`apps/studio-web/src/editor/persistence.ts`)**:
  - Added `GalleryFolder` (`id`, `name`, `parentId`, `createdAt`, `updatedAt`) and extended `SavedProjectEntry` with `folderId?: string | null | undefined`.
  - Updated `buildSavedProjectEntry` and `saveProjectToGalleryChecked` to preserve existing `folderId` across edits/auto-saves while assigning `fallbackFolderId` (active open folder) for newly created artworks.
  - Added pure folder helpers: `sanitizeGalleryFolderName`, `createGalleryFolderInList`, `renameGalleryFolderInList`, `deleteGalleryFolderInList` (safely reparenting contained artworks and child folders to the deleted folder's parent or root so no artworks are orphaned or lost), `moveProjectToFolderInList`, `moveGalleryFolderInList` (with `isGalleryFolderDescendant` cycle protection), `resolveGalleryBreadcrumbs`, `countGalleryFolderItems`, and `normalizeRestoredProjectFolderId`.
  - Added `localStorage` persistence helpers `loadGalleryFolders` and `saveGalleryFolders` (`pxlb.studio.folders.v1`).
- **IndexedDB & Mirror Storage (`apps/studio-web/src/editor/storage.ts`)**:
  - Persisted folders in IndexedDB `pxlb-studio-db` (`STORE_META` under `gallery-folders`) with automatic `localStorage` migration in `initStudioStorage()`.
  - Added async storage operations `createGalleryFolderStorage`, `renameGalleryFolderStorage`, `deleteGalleryFolderStorage`, `moveProjectToFolderStorage`, and `moveGalleryFolderStorage`, and updated `saveProjectToStudioStorage`, `duplicateProjectInStorage`, `renameProjectInStorage`, and `restoreProjectFromTrashStorage` to preserve/normalize `folderId`.
- **State Hook & Modal Wiring (`useStorageAndFileSync.ts`, `App.tsx`, `SecondaryToolsModalStack.tsx`)**:
  - Managed `galleryFolders` and `activeGalleryFolderId` in `useStorageAndFileSync`, exposing `handleCreateGalleryFolder`, `handleRenameGalleryFolder`, `handleDeleteGalleryFolder`, `handleMoveProjectToFolder`, and `handleMoveGalleryFolder`.
- **Gallery UI & Drag-and-Drop (`GalleryOverlay.tsx`, `styles.css`)**:
  - Added the **Folder** (`data-testid="gallery-new-folder"`) toolbar button and inline folder creation form (`gallery-folder-name-input`, `gallery-folder-create-confirm`).
  - Added interactive breadcrumb navigation (`data-testid="gallery-breadcrumbs"`, `gallery-breadcrumb-root`, `gallery-breadcrumb-<id>`, and `gallery-folder-up` `.. Up`), where ancestor breadcrumbs and `.. Up` also act as drop targets to move items back out to parent/root folders.
  - Added `.gallery-folder-card` tiles (`gallery-folder-<id>`) displaying item counts, open action, inline rename (`gallery-folder-rename-<id>`), and safe delete (`gallery-folder-delete-<id>`), preserving `.gallery-card .gallery-thumb-btn` selectors for artworks.
  - Implemented window-tracked pointer drag-and-drop (8px drag threshold so normal clicks still open artworks/folders, floating `gallery-drag-badge` ghost indicator, and `.drop-target-active` highlight on hovered folder cards and breadcrumbs).

## C. User Workflow
1. Open the Gallery (`Back` in the top-left HUD) and click **+ Folder** (`gallery-new-folder`), enter a folder name, and press **Create Folder** (`gallery-folder-create-confirm`).
2. Drag any artwork card (or folder) onto a folder card and release to move it into that folder; the folder's item count updates immediately and changes persist in IndexedDB.
3. Click a folder card to open it and inspect the **Gallery / `<Folder>`** breadcrumb trail; click or drag items onto ancestor breadcrumbs or **.. Up** to move items back out.
4. Use a folder's inline rename button or delete button at any time; deleting a folder safely promotes its artworks and subfolders to the parent directory without losing files.

## D. Technical Implementation
- **Persistence & Storage**: `apps/studio-web/src/editor/persistence.ts`, `apps/studio-web/src/editor/storage.ts`
- **State Sync & Wiring**: `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`
- **UI & Styling**: `apps/studio-web/src/editor/components/GalleryOverlay.tsx`, `apps/studio-web/src/styles.css`

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/galleryFolders.test.ts:51-147`)**:
  - Tests folder creation/validation, nested breadcrumbs, inline renaming, moving projects between folders and root, `countGalleryFolderItems`, cycle-guarded nested folder moves (`isGalleryFolderDescendant`), safe folder deletion without artwork loss, trash-restore folder normalization, and `localStorage` + `folderId` preservation across project saves.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:2430-2544`)**:
  - `GAL-FIL-003: creates folders, moves artworks via drag-and-drop, persists across reload, renames, and safely deletes folders`: saves a painted artwork to Gallery, creates `"Characters"` folder, drags artwork onto folder card (verifying drag badge + drop highlight + item count update), reloads page and verifies folder + moved artwork persist in IndexedDB, opens folder via breadcrumb, drags artwork back to Gallery Root breadcrumb, renames folder to `"Hero Sprites"`, and deletes the folder while confirming the contained artwork remains intact at root.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean, Vitest **31 test files / 262 tests passed**).
  - `npm run build` (`compile_applet`) & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (`52 passed / 0 failed`).

## F. Completion
- **Status**: `VERIFIED`
