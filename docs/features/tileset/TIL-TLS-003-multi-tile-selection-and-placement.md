# TIL-TLS-003 — Multi-tile Selection & Placement Strategy (Random vs In-order)

## A. Overview
- **Feature ID**: `TIL-TLS-003`
- **Feature Name**: Multi-tile selection & Placement strategy (Random vs In-order)
- **System / Subsystem**: `Tilemap & Tileset System` / `Tileset Window & Tilemap Drawing Tools` (`TIL-TLS`)
- **Purpose**: Lets artists select multiple tiles in the Tileset window in an explicit click order (via the **Multi** toggle or `Shift`/`Ctrl`/`Meta`-click) and stamp them onto a tilemap layer using **Tile Brush** or **Tile Bucket** under **Single**, **Random**, or **In-order** placement strategies.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/misc/tilemap-tileset-system.md` (`Multi-tile placement: Random / In-order`, `Manual placement`)

## B. Functionality
- **Multi-Tile Selection (`TilesetPanel.tsx`, `useToolAndWorkspaceState.ts`, `SecondaryToolsModalStack.tsx`)**:
  - Toggleable **Multi** button (`data-testid="tileset-multi-pick"`) and modifier-click (`Shift`, `Meta`, `Ctrl`) multi-selection in `TilesetPanel`, displaying `Multi (N)` when multiple tiles are selected.
  - Preserves exact user selection order (`selectedTileIds`) and renders numbered order badges (`1`, `2`, `3`, ...) on selected swatches alongside `data-selected="true"` and descriptive `title` tooltips (`Tile #... · Selected #k`).
  - Automatically switches `tileToolMode` from `'pixel'` to `'tile-brush'` when selecting multiple tiles, and automatically switches `placementMode` from `'single'` to `'order'` when expanding a selection from 1 tile to multiple tiles (while letting users explicitly switch among `Single`, `Random`, and `Order` anytime).
  - Keeps `selectedTileIds` synchronized when adding empty tiles (`+ Empty`), duplicating tiles, deduplicating tiles, or cleaning empty tiles.
- **Placement Strategies & Tool Integration (`tileset.ts`, `usePointerAndGestureController.ts`)**:
  - **Single (`single`)**: Always stamps the primary selected tile.
  - **In-order (`order`)**: Cycles sequentially (`0 → 1 → ... → N-1 → 0`) through `resolveSelectedTilesForPlacement(...)` across consecutive **Tile Brush** grid cells (including gap-free Bresenham traversal via `stepTileGridCells` during fast pointer drags) and across flooded **Tile Bucket** cells (`floodFillTileGridWithPlacement`).
  - **Random (`random`)**: Uses a deterministic spatial/step hash in `selectTileForPlacement` to distribute varied tiles from the selected set across **Tile Brush** strokes and **Tile Bucket** flood fills.
  - Resets the placement step counter cleanly whenever the selected tile set or placement mode changes, falls back to persisted `TilesetAsset` tiles when the floating Tileset window is closed (`resolveLayerTilesForPlacement`), and keeps `cel.tilemapContent.tileIndices` synchronized via `applyTilemapCellAssignments`.

## C. User Workflow
1. Add or select a **Tilemap** layer and create or paint tiles on it, then open **Additional Tools → Tileset Panel**.
2. Click **Multi** (`tileset-multi-pick`) — or hold `Shift`/`Ctrl`/`Meta` — and click two or more tiles in the desired sequence; each selected tile displays its order badge (`1`, `2`, ...).
3. Choose **Order**, **Random**, or **Single** (`tile-place-order`, `tile-place-random`, `tile-place-single`).
4. Paint across cells with **Tile Brush** (`tileset-tool-tile-brush`) or flood-fill a contiguous region with **Tile Bucket** (`tileset-tool-tile-bucket`).

## D. Technical Implementation
- **Core Tileset Placement & Grid Sync (`apps/studio-web/src/editor/tileset.ts`)**:
  - `resolveSelectedTilesForPlacement` resolves `selectedTileIds` in user-click sequence with deduplication and `activeTile` fallback.
  - `selectTileForPlacement` implements `'single'`, `'order'`, and deterministic `'random'` selection.
  - `floodFillTileGridWithPlacement` performs BFS region flood-fill using the active placement mode and returns `{ changed, stepsUsed, placedCells }`.
  - `stepTileGridCells` traverses integer grid cells between pointer-move samples; `applyTilemapCellAssignments` synchronizes `cel.tilemapContent.tileIndices`.
- **Tileset Panel & Modal Wiring (`TilesetPanel.tsx`, `SecondaryToolsModalStack.tsx`, `useToolAndWorkspaceState.ts`)**:
  - Added selection count indicator (`Multi (N)`), `data-selected` attribute, selection-order tooltip suffix, auto `'single' → 'order'` promotion on multi-select, `'pixel' → 'tile-brush'` tool activation on `onSelectTiles`, and stale-ID pruning across `+ Empty` / `Duplicate` / `Dedupe` / `Clean Empty`.
- **Pointer Controller (`apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts`)**:
  - Integrated `syncPlacementStepCounter`, `resolveLayerTilesForPlacement` (closed-panel fallback), `stepTileGridCells` drag interpolation, and `applyTilemapCellAssignments` for `tile-brush`, `tile-eraser`, and `tile-bucket`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/pixquareTools.test.ts:445-556`)**:
  - `supports multi-tile selection sequence and Single / In-order / Random placement strategies (TIL-TLS-003)`: verifies selection order preservation/deduplication, `selectTileForPlacement` (`single`, `order`, `random`), `floodFillTileGridWithPlacement` (`order` & `random`), `stepTileGridCells`, and `applyTilemapCellAssignments`.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1832-1910`)**:
  - `TIL-TLS-003: multi-tile selection stamps sequentially in Order mode and varies in Random mode across Tile Brush and Tile Bucket`: verifies multi-pick sequence badges, auto `Order` + `Tile Brush` activation, sequential `Tile Brush` drag stamping (`BLUE → RED → GREEN → BLUE`), `Random` + `Tile Bucket` multi-variant fill, and `Single` override.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 248 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (`45 passed / 0 failed`).

## F. Completion
- **Status**: `VERIFIED`
