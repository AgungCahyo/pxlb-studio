# TIL-ORG-002 — Drag-and-drop Tile Reorder (Move vs Swap modes)

## A. Overview
- **Feature ID**: `TIL-ORG-002`
- **Feature Name**: Drag-and-drop Tile Reorder (Move vs Swap modes)
- **System / Subsystem**: `Tilemap & Tileset System` / `Tileset Organization, Reorder & Grid Layout` (`TIL-ORG`)
- **Purpose**: Allows artists to reorder tileset swatches directly by dragging and dropping in the Tileset Panel using selectable **Move** (insert dragged tile or selected multi-pick group at target slot while shifting in-between tiles) and **Swap** (trade source and target slots while leaving in-between tiles stationary) modes across both **Packed** and **Anywhere** (gap-slot) layouts, while automatically remapping referencing `TilemapContent.tileIndices` so painted tilemap artwork stays visually unchanged.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/misc/tilemap-tileset-system.md` (`Drag-and-drop Tile Reorder`, `Move mode`, `Swap mode`, `Multiple Tiles at Once`, `Packed vs Anywhere`)
  - `docs/audit/PIXQUARE-MASTER-FEATURE-INVENTORY.md` (`TIL-ORG-002`)

## B. Functionality
- **Domain Reorder Engine (`apps/studio-web/src/editor/tileset.ts`)**:
  - Added `TileReorderMode = 'move' | 'swap'`, `ReorderTilesBySlotsOptions`, and `reorderTilesBySlotsInDocument(doc, layerId, fromSlotIndex, toSlotIndex, options)`:
    - Materializes the tileset (`ensureTilesetForTilemapLayer`) if needed and resolves slot sequences (`syncTilesetLayoutSlots` in `anywhere` mode, or `tileset.tiles.map((t) => t.id)` in `packed` mode).
    - **Swap mode**: trades `slots[fromSlotIndex]` and `slots[toSlotIndex]` directly, supporting both tile↔tile and tile↔`null` gap slot swaps in `Anywhere` mode without shifting in-between positions.
    - **Move mode**: moves either a single dragged tile or all currently selected multi-pick tiles (`selectedTileIds` when it contains the dragged tile) together into `toSlotIndex`, shifting non-moving slots cleanly while preserving `Anywhere` gaps.
    - Reconstructs `tileset.tiles` in the resulting slot order and remaps every referencing `cel.tilemapContent.tileIndices` across all tilemap layers and frames sharing that `tileset.id`.
- **Tileset Panel Drag & Mode UI (`apps/studio-web/src/editor/components/TilesetPanel.tsx`, `styles.css`)**:
  - Added **Reorder** toggle row (`data-testid="tileset-reorder-move"`, `data-testid="tileset-reorder-swap"`).
  - Updated `<` / `>` quick-nudge buttons to dispatch `onReorderTilesBySlots` respecting the active `reorderMode` and slot positions (including `Anywhere` gap slots).
  - Added `data-tileset-slot` attributes to both `.tile-swatch` buttons and `.tile-gap-slot` buttons.
  - Implemented pointer drag-and-drop (`handleTilePointerDown` + window `pointermove`/`pointerup`/`pointercancel` listeners with 6px drag threshold and suppressed post-drag click), disabling native HTML5 `<img>` dragging (`draggable={false}`, `onDragStart` prevention, `pointer-events: none` on `.tile-thumb-img`) and rendering amber Move (`.tile-drop-target`) and sky-blue Swap (`.tile-drop-swap`) visual drop indicators alongside `.tile-dragging` source dimming (including all multi-selected tiles in Move mode).
  - Kept `.tileset-window` vertical spacing compact (`max-height: min(65vh, calc(100vh - 280px))` and `align-content: start; flex-shrink: 0` on `.tileset-grid`) so the extra row never collides with bottom-dock contextual menus or collapses wrapped rows.
- **Workspace Integration (`apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`)**:
  - Wired `onReorderTilesBySlots`: ensures tileset materialization, maps any pre-materialized `tile-gx-gy` multi-selection IDs to canonical `tile-<id>` IDs, runs `reorderTilesBySlotsInDocument`, updates `selectedTileIds` and `activeTile`, and records a single undoable history entry (`'Move tileset tile(s)'` / `'Swap tileset slots'`).

## C. User Workflow
1. Add or select a **Tilemap** layer and open **Additional Tools → Tileset Panel**.
2. Choose **Move** (`tileset-reorder-move`, default) or **Swap** (`tileset-reorder-swap`) in the **Reorder** bar.
3. Drag any tile swatch onto another tile swatch (or an empty `+ Gap` slot in **Anywhere** arrangement); drop highlights preview the target slot and mode before releasing.
4. Optionally enable **Multi** (`tileset-multi-pick`), select multiple tiles, and drag one of the selected swatches in **Move** mode to relocate the entire selected group together.
5. Placed tiles on the canvas retain their exact painted pixels and artwork because `TilemapContent.tileIndices` are remapped in sync.

## D. Technical Implementation
- **Tileset Domain & Index Remapping**: `apps/studio-web/src/editor/tileset.ts` (`TileReorderMode`, `reorderTilesBySlotsInDocument`)
- **UI & Pointer Drag-and-Drop**: `apps/studio-web/src/editor/components/TilesetPanel.tsx`, `apps/studio-web/src/styles.css`
- **History & Selection Sync**: `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx` (`onReorderTilesBySlots`)

## E. Testing
- **Domain Unit Test (`apps/studio-web/src/editor/pixquareTools.test.ts:649-710`)**:
  - `reorders tiles in Move (single & multi-tile) and Swap modes across Packed & Anywhere gap layouts with TilemapContent remap (TIL-ORG-002)`: verifies single-tile Move, Swap, multi-tile Move (`selectedTileIds`), `Anywhere` gap swap, and synchronized `TilemapContent.tileIndices` remapping.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1996-2089`)**:
  - `TIL-ORG-002: drag-and-drop tile reorder supports Move (single & multi-tile) and Swap modes including Anywhere gaps while preserving tilemap visuals`: verifies `data-drop-target` highlight, Move single-tile drag, canvas pixel invariance + stamping remapped tile `#1`, Swap drag, Move multi-tile drag (`Multi (2)`), and `Anywhere` tile↔gap swap.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 252 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (**47 passed / 0 failed**).

## F. Completion
- **Status**: `VERIFIED`
