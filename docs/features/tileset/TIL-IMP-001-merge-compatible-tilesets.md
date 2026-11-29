# TIL-IMP-001 — Merge Compatible Tilesets (same tile size)

## A. Overview
- **Feature ID**: `TIL-IMP-001`
- **Feature Name**: Merge Compatible Tilesets (same tile size)
- **System / Subsystem**: `Tilemap & Tileset System` / `Tileset Import, Export & Merging` (`TIL-IMP`)
- **Purpose**: Enables artists to merge tiles from another tileset with identical `tileWidth × tileHeight` dimensions into the active Tilemap layer's receiving tileset—preserving all existing receiving tile placements and `Anywhere` gaps while leaving the merged source tileset and its layers completely unchanged, and strictly rejecting/disabling mismatched tile sizes.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/misc/tilemap-tileset-system.md` (`#### Tileset merge`)
  - `docs/audit/PIXQUARE-MASTER-FEATURE-INVENTORY.md` (`TIL-IMP-001`)

## B. Functionality
- **Candidate Discovery & Strict Size Filtering (`listMergeableTilesetCandidates` in `apps/studio-web/src/editor/tileset.ts`)**:
  - Enumerates all other Tilemap layers (using read-only tile extraction when a source layer's `tilesetId` has not yet been materialized) plus any detached `TilesetAsset` entries in `doc.tilesets`, excluding the receiving tileset itself.
  - Marks each candidate `compatible: true` only when `tileWidth === targetTileWidth && tileHeight === targetTileHeight`.
- **Non-Destructive Merge Engine (`mergeTilesetsInDocument`, `mergeTilesetFromPxtsBytes` in `apps/studio-web/src/editor/tileset.ts`)**:
  - Materializes the receiving tileset via `ensureTilesetForTilemapLayer` while reading the source tileset or source layer **read-only** so the merged source tileset, its layout, and its placed cels stay untouched.
  - Strictly throws an error when source dimensions do not match target `tileWidth × tileHeight` or when attempting self-merge.
  - Appends compatible tiles via `applyCandidateTilesToLayer(..., { replaceExisting: false })` with `skipDuplicates` and `skipEmpty` options, preserving existing target tile indices, tilemap cel placements, and `Anywhere` gap slots (`syncTilesetLayoutSlots`).
  - Also supports merging directly from external `.pxts` archives via `mergeTilesetFromPxtsBytes` with strict equal-dimension validation.
  - Fixed `updateTilemapGridDimensions` (`apps/studio-web/src/editor/tileset.ts:1767`) so unmaterialized tilemap layers stay auto-extracting when changing tile grid dimensions prior to drawing.
- **Tileset Merge UI & History (`TilesetPanel.tsx`, `styles.css`, `SecondaryToolsModalStack.tsx`)**:
  - Adds a compact Merge icon button (`data-testid="tileset-merge-btn"`) to `.tileset-name-bar` alongside Rename.
  - Opens the **Merge Tilesets** modal (`data-testid="tileset-merge-modal"`) listing document sources with `data-compatible` state and disabled controls + `Incompatible · W×H` badges for mismatched sizes, checkboxes for `Skip duplicate tiles` and `Skip empty tiles`, a `.pxts` file picker (`Merge from .pxts file...`), and undoable history commits + toast notifications.

## C. User Workflow
1. Select the receiving **Tilemap** layer and open **Additional Tools → Tileset Panel**.
2. Click the Merge button (`tileset-merge-btn`) in the tileset name bar to open **Merge Tilesets**.
3. Pick a compatible same-size tileset from the document list (incompatible sizes are clearly labeled and disabled) or click **Merge from .pxts file...** to pick a matching `.pxts` file.
4. Confirm with **Merge** (`tileset-merge-confirm`). The receiving tileset gains the new tiles while the merged source tileset remains unchanged.

## D. Technical Implementation
- **Merge Domain API**: `apps/studio-web/src/editor/tileset.ts` (`TilesetMergeCandidate`, `MergeTilesetsOptions`, `listMergeableTilesetCandidates`, `mergeTilesetsInDocument`, `mergeTilesetFromPxtsBytes`, `decodePxtsTilesToCandidates`)
- **UI Modal & Controls**: `apps/studio-web/src/editor/components/TilesetPanel.tsx` (`TilesetMergeRequest`, `tileset-merge-btn`, `tileset-merge-modal`, candidate list, `.pxts` picker, summary), `apps/studio-web/src/styles.css`
- **Workspace Integration**: `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`

## E. Testing
- **Domain Unit Test (`apps/studio-web/src/editor/pixquareTools.test.ts:990-1130`)**:
  - `lists compatible/incompatible tilesets and merges matching tilesets non-destructively (TIL-IMP-001)`: verifies candidate size compatibility flags across `8×8` and `16×16` layers, mismatch error throwing, non-destructive merge (deduplicating overlaps, preserving existing placements & `Anywhere` gap slots `[0, null, 1]`, and leaving source tileset & cels untouched), and external `.pxts` merge + mismatch rejection.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:2269-2335`)**:
  - `TIL-IMP-001: merges compatible same-size tilesets non-destructively while blocking incompatible tile sizes`: creates `8×8` Layer A (red), `8×8` Layer B (blue), and `16×16` Layer C (green); verifies Layer C is disabled with `Incompatible · 16×16` in the merge modal; merges Layer B into Layer A; stamps the merged blue tile onto Layer A canvas; and verifies source Layer B retains only its single original tile.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 source files, Vitest **30 test files / 255 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (**50 passed / 0 failed**).

## F. Completion
- **Status**: `VERIFIED`
