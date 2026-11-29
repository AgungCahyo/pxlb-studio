# TIL-ORG-001 — Tileset Naming, Packed vs Anywhere Layout & Tiles per Row

## A. Overview
- **Feature ID**: `TIL-ORG-001`
- **Feature Name**: Tileset naming, Packed vs Anywhere layout & Tiles per row
- **System / Subsystem**: `Tilemap & Tileset System` / `Tileset Organization, Reorder & Grid Layout` (`TIL-ORG`)
- **Purpose**: Gives each `TilesetAsset` an editable name, a configurable visual column count (**Tiles per row**, `1..16` in the Studio panel / `1..64` in core validation), and a switchable **Packed** vs **Anywhere** grid arrangement supporting explicit gap slots (`null` cells in `layoutSlots`), persisted across `.px` binary save/load and IndexedDB Gallery projects.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/misc/tilemap-tileset-system.md` (`Tileset naming`, `Packed vs Anywhere`, `Tiles per row`)
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/binary-specs.md`

## B. Functionality
- **Core Document Model & Validation (`packages/document/src/types.ts`, `document.ts`, `validation.ts`)**:
  - Added `TilesetArrangement = 'packed' | 'anywhere'` and extended `TilesetAsset` with `arrangement?: TilesetArrangement` and `layoutSlots?: readonly (number | null)[]`.
  - Shallow-cloned `layoutSlots` in `setDocumentTileset` to preserve immutability.
  - Extended `validateDocument` to enforce non-empty `tileset.name` (`TILESET_NAME`), integer `tilesPerRow` in `1..64` (`TILESET_COLUMNS`), valid `arrangement` (`TILESET_ARRANGEMENT`), and valid/unique `layoutSlots` tile IDs or `null` gaps (`TILESET_LAYOUT_SLOT`).
- **Tileset Organization Helpers & Export (`apps/studio-web/src/editor/tileset.ts`)**:
  - Added `DEFAULT_TILESET_COLUMNS = 5`, `MIN_TILESET_COLUMNS = 1`, `MAX_TILESET_COLUMNS = 16`, `clampTilesPerRow`, `sanitizeTilesetName`, `syncTilesetLayoutSlots`, `buildTilesetGridCells`, `resolveTilesetOrganization`, `updateTilesetOrganizationInDocument`, `insertTilesetGapInDocument`, and `removeTilesetGapInDocument`.
  - Updated `exportTilesetPngBlob` to accept resolved `TilesetGridCell[]` and `tilesPerRow`, emitting PNG tilesheets aligned to the configured column width with transparent cells in `Anywhere` gap slots.
  - Preserved `name`, `tilesPerRow`, `arrangement`, and synchronized `layoutSlots` across `ensureTilesetForTilemapLayer`, `dedupeTilesetInDocument`, `cleanEmptyTilesInDocument`, `reorderTileInTileset`, and `importTilesetFromRgba`.
- **`.px` Binary Persistence (`apps/studio-web/src/editor/pxFormat.ts`)**:
  - Extended `encodePxBinary` and `decodePxBinary` Tileset chunks with backward-compatible trailing `arrangement` and index-mapped `layoutSlots` fields so tileset names, column counts, arrangement mode, and gap slots survive `.px` export/import roundtrips.
- **Tileset Panel UI & Workspace Wiring (`TilesetPanel.tsx`, `SecondaryToolsModalStack.tsx`, `styles.css`)**:
  - Added `.tileset-name-bar` displaying the active tileset name (`data-testid="tileset-name"`) with inline edit toggle (`data-testid="tileset-rename-btn"`) and input/confirm controls (`data-testid="tileset-name-input"`, `data-testid="tileset-name-confirm"`).
  - Added `.tileset-org-row` containing **Packed** (`data-testid="tileset-arrangement-packed"`), **Anywhere** (`data-testid="tileset-arrangement-anywhere"`), **+ Gap** (`data-testid="tileset-add-gap"` when in Anywhere mode), and **Cols** numeric input (`data-testid="tileset-tiles-per-row"`).
  - Rendered `buildTilesetGridCells(...)` inside `.tileset-grid` (`data-arrangement`, `data-columns`, dynamic CSS `gridTemplateColumns`) with removable gap buttons (`data-testid="tileset-gap-<slot>"`), and kept `layoutSlots` synced on `+ Empty` and `Duplicate` actions.

## C. User Workflow
1. Add or select a **Tilemap** layer and open **Additional Tools → Tileset Panel**.
2. Click the edit button next to the tileset title (`tileset-rename-btn`), enter a new name (e.g., `"Dungeon Floor"`), and press `Enter` or confirm.
3. Adjust **Cols** (`tileset-tiles-per-row`, `1..16`) to wrap tiles at the desired column count.
4. Switch between **Packed** (`tileset-arrangement-packed`) and **Anywhere** (`tileset-arrangement-anywhere`); in **Anywhere** mode, click **+ Gap** (`tileset-add-gap`) to insert spacing gaps after the active tile, or click a gap slot (`tileset-gap-*`) to remove it.

## D. Technical Implementation
- **Model & Validation**: `packages/document/src/types.ts`, `packages/document/src/document.ts`, `packages/document/src/validation.ts`
- **Editor Domain & `.px` Codec**: `apps/studio-web/src/editor/tileset.ts`, `apps/studio-web/src/editor/pxFormat.ts`
- **UI & Styling**: `apps/studio-web/src/editor/components/TilesetPanel.tsx`, `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`, `apps/studio-web/src/styles.css`

## E. Testing
- **Core Validation Unit Test (`packages/document/src/validation.test.ts:102-140`)**:
  - `validates tileset name, tilesPerRow, arrangement, and layoutSlots`: verifies valid `TilesetAsset` organization metadata and error codes (`TILESET_NAME`, `TILESET_COLUMNS`, `TILESET_LAYOUT_SLOT`) on invalid inputs.
- **Tileset Organization & Codec Unit Test (`apps/studio-web/src/editor/pixquareTools.test.ts:577-648`)**:
  - `supports Tileset naming, Packed vs Anywhere gap layout, Tiles per row, and .px roundtrip (TIL-ORG-001)`: verifies name sanitization/fallback, column clamping, `Anywhere` gap insertion/removal, `buildTilesetGridCells`, `.px` binary roundtrip, and `reorderTileInTileset`/`dedupeTilesetInDocument` metadata preservation.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1911-1994`)**:
  - `TIL-ORG-001: tileset naming, Packed vs Anywhere gap layout, and Tiles per row persist across reload`: verifies inline rename (`Dungeon Floor`), `Cols = 2` visual row wrapping via bounding boxes, `Anywhere` gap insertion + bounding-box wrap check, IndexedDB Gallery save + reload + reopen + persistence verification, gap removal, and switching back to `Packed`.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 251 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (`46 passed / 0 failed`).

## F. Completion
- **Status**: `VERIFIED`
