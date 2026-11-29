# TIL-IMP-003 — Import Tileset (.pxts, PNG tilesheet, or Individual PNGs)

## A. Overview
- **Feature ID**: `TIL-IMP-003`
- **Feature Name**: Import Tileset (`.pxts`, PNG tilesheet, or Individual PNGs)
- **System / Subsystem**: `Tilemap & Tileset System` / `Tileset Import, Export & Merging` (`TIL-IMP`)
- **Purpose**: Enables artists to import tiles into a Tilemap layer's tileset from three sources directly within the Tileset Panel: native `.pxts` lossless tileset archives (direct one-step import when dimensions match or empty, restoring tiles, name, `tilesPerRow`, and `Anywhere` gap layouts), PNG/raster tilesheets with an interactive grid slicer modal (`x`, `y`, `Width`, `Height`, `Horizontal padding`, `Vertical padding`, and live visual grid overlay), and individual per-tile PNGs either via multi-file selection or `.zip` archives.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/misc/tilemap-tileset-system.md` (`Tileset importing`, `.pxts`, visual PNG sheet grid slicing, individual PNGs)
  - `pixquare-reference/pixquare-knowledge-base/assets/f3ab0d381ebac1098979.png` (Tileset Importing slicer modal UI)
  - `docs/audit/PIXQUARE-MASTER-FEATURE-INVENTORY.md` (`TIL-IMP-003`)

## B. Functionality
- **Pure-TypeScript PNG Decoder (`apps/studio-web/src/editor/formats.ts`)**:
  - Added `decodePngRgbaBytes(bytes)` supporting 8-bit non-interlaced PNGs across Color Types `0` (Grayscale), `2` (RGB), `3` (Indexed `PLTE`/`tRNS`), `4` (Grayscale+Alpha), and `6` (RGBA), plus all 5 PNG scanline filters (`None`, `Sub`, `Up`, `Average`, `Paeth`).
- **Tileset Import Engine (`apps/studio-web/src/editor/tileset.ts`)**:
  - **Sheet Slicer (`TilesetSheetSliceOptions`, `SlicedTilesetCell`, `sliceTilesetRgbaGrid`, `importTilesetFromRgba`)**:
    - Slices an RGBA bitmap using `offsetX`, `offsetY`, `tileWidth`, `tileHeight`, `horizontalPadding`, and `verticalPadding`.
    - Supports `skipEmpty` (default `true`), `skipDuplicates` (default `true`), `replaceExisting`, and automatic tile-size adoption onto the target tilemap layer/cels when the existing tileset is empty or `replaceExisting` is checked.
  - **Individual PNGs & ZIP (`IndividualTileImageInput`, `importIndividualTileRgbasToDocument`, `importTilesetFromZipBytes`)**:
    - Accepts multi-file PNGs or a `.zip` archive (filtering out macOS metadata `__MACOSX/` & `._*`, sorting filenames in natural numeric order), decodes RGBA frames, and appends/replaces tiles in deterministic order.
  - **Native `.pxts` Import (`importTilesetFromPxtsBytes`)**:
    - Decodes `PXTS` archives via `decodeTilesetPxtsBytes`, preserves authored tileset `name`, `tilesPerRow`, `arrangement`, and remapped `Anywhere` `layoutSlots`, and guards against accidental tile-size mismatch when appending to a non-empty tileset unless `replaceExisting` is confirmed.
- **Import Tileset UI & Dispatch (`apps/studio-web/src/editor/components/TilesetPanel.tsx`, `styles.css`, `SecondaryToolsModalStack.tsx`)**:
  - Upgraded the Tileset Panel footer trigger to **Import...** (`data-testid="tileset-import"`) paired with a multi-file input accepting `.pxts,.zip,.png,image/*` (`data-testid="tileset-import-input"`).
  - **Direct `.pxts` flow**: Imports immediately without extra confirmation when the layer is empty or tile dimensions match; opens a conflict prompt in `tileset-import-modal` if a non-empty layer has different tile dimensions so the user can opt into replacing the existing tileset.
  - **Sheet Slicer Modal (`data-testid="tileset-import-modal"`)**: Displays a crisp nearest-neighbor live canvas preview (`data-testid="tileset-import-preview"`) with interactive orange/neutral cell slice outlines, stepper inputs for `x`, `y`, `Width`, `Height`, `Horizontal pad`, `Vertical pad`, toggles for `Skip duplicate tiles`, `Skip empty tiles`, and `Replace existing tileset`, plus a live cell/tile summary (`data-testid="tileset-import-summary"`).
  - **Batch Individual PNG / ZIP Modal**: Renders thumbnail previews (`data-testid="tileset-import-batch-thumbs"`) and count/size summary before confirming import.
  - Commits undoable history snapshots via `commitDocument`, auto-selects the first imported tile into **Tile Brush** mode, and emits toast feedback.

## C. User Workflow
1. Add or select a **Tilemap** layer and open **Additional Tools → Tileset Panel**.
2. Click **Import...** (`tileset-import`) and select:
   - A **`.pxts`** native tileset file to import tiles, name, columns, and `Anywhere` gaps immediately (or confirm replacement on tile-size conflict).
   - A **PNG / raster tilesheet** to open the **Import Tileset** slicer modal (`tileset-import-modal`), dial in `x`, `y`, `Width`, `Height`, `Horizontal pad`, `Vertical pad` while watching the live slice grid overlay, and click **Import**.
   - Multiple **`.png`** files or a **`.zip`** tiles archive to preview the sorted batch thumbnails and click **Import**.
3. Paint or bucket-fill on the canvas immediately with the newly imported active tile.

## D. Technical Implementation
- **PNG & ZIP Decoding**: `apps/studio-web/src/editor/formats.ts` (`decodePngRgbaBytes`, `decodeZipArchive`)
- **Domain Slicer & Importers**: `apps/studio-web/src/editor/tileset.ts` (`TilesetSheetSliceOptions`, `SlicedTilesetCell`, `sliceTilesetRgbaGrid`, `importTilesetFromRgba`, `IndividualTileImageInput`, `importIndividualTileRgbasToDocument`, `importTilesetFromZipBytes`, `importTilesetFromPxtsBytes`)
- **UI Modal & Preview**: `apps/studio-web/src/editor/components/TilesetPanel.tsx` (`TilesetImportRequest`, `tileset-import-modal`, `tileset-import-preview`, steppers & batch thumbnails), `apps/studio-web/src/styles.css`
- **Workspace Integration**: `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`

## E. Testing
- **Domain Unit Test (`apps/studio-web/src/editor/pixquareTools.test.ts:821-981`)**:
  - `imports tilesets from sliced PNG sheets (offset/padding), .pxts binary, ZIP archive, and individual PNGs (TIL-IMP-003)`: verifies `decodePngRgbaBytes` RGBA roundtrip, `sliceTilesetRgbaGrid` and `importTilesetFromRgba` with `offsetX`/`offsetY`/`horizontalPadding` and automatic tile-size adoption, deduplication on re-import, `.pxts` roundtrip preserving `name`/`tilesPerRow`/`arrangement`/`layoutSlots` plus mismatch rejection & `replaceExisting` recovery, and `importTilesetFromZipBytes` roundtrip from `exportTilesetIndividualPngsZipBlob`.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:2160-2263`)**:
  - `TIL-IMP-003: imports tileset from .pxts binary, sliced PNG tilesheet (offset/padding preview), ZIP archive, and individual PNGs`: verifies UI slicer modal & live preview with offset/padding inputs importing tiles and painting imported tile pixels on canvas, `.zip` batch thumbnail modal & import, and direct zero-modal `.pxts` import restoring tileset name, columns, and `Anywhere` gap layout.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 source files, Vitest **30 test files / 254 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (**49 passed / 0 failed**).

## F. Completion
- **Status**: `VERIFIED`
