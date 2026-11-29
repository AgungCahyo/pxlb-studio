# TIL-IMP-002 — Export Tileset (.pxts native, PNG tilesheet, or Individual PNGs)

## A. Overview
- **Feature ID**: `TIL-IMP-002`
- **Feature Name**: Export Tileset (`.pxts` native, PNG tilesheet, or Individual PNGs)
- **System / Subsystem**: `Tilemap & Tileset System` / `Tileset Import, Export & Merging` (`TIL-IMP`)
- **Purpose**: Enables artists to export a tilemap layer's tileset from the Tileset Panel in three formats: lossless native `.pxts` tileset archive (`PXTS` tagged binary preserving metadata, `Anywhere` gap layout, palette, and indexed/RGBA tile data), customizable combined PNG tilesheet (honoring `tilesPerRow`, `Packed` vs `Anywhere` gap slots, `Size multiplier`, `Border padding`, and `Inner padding`), or individual per-tile scaled PNGs bundled into a downloadable `.zip` archive.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/misc/tilemap-tileset-system.md` (`Export Tileset`, `.pxts`, `PNG tilesheet`, `Individual PNGs`)
  - `pixquare-reference/pixquare-knowledge-base/assets/658e1747539d0d9be109.png` (Tileset Export modal UI)
  - `docs/audit/PIXQUARE-MASTER-FEATURE-INVENTORY.md` (`TIL-IMP-002`)

## B. Functionality
- **Binary & Archive Codecs (`apps/studio-web/src/editor/formats.ts`)**:
  - Exported `crc32`, `encodeTaggedJsonBytes`, and `decodeTaggedJsonBytes`.
  - Added pure-TypeScript `encodeRgbaPngBytes(rgba, width, height)` (Color Type 6, 8-bit RGBA) producing valid PNG files deterministically without requiring DOM Canvas APIs.
  - Added Store-mode ZIP encoder/decoder (`ZipArchiveEntry`, `encodeZipArchive`, `decodeZipArchive`) with CRC-32 validation and UTF-8 filename flags (`0x0800`).
- **Tileset Export Engine (`apps/studio-web/src/editor/tileset.ts`)**:
  - **Native `.pxts` (`encodeTilesetPxtsBytes`, `decodeTilesetPxtsBytes`, `exportTilesetPxtsBlob`)**:
    - Materializes the target tilemap layer via `ensureTilesetForTilemapLayer` so active drawn tiles are always captured.
    - Serializes a `PXTS`-tagged zlib-compressed payload containing tileset `id`, sanitized `name`, `tileWidth`, `tileHeight`, `tilesPerRow`, `arrangement` (`packed` / `anywhere`), `layoutSlots`, `gridColor`, `colorMode`, `paletteColors`, and per-tile `id`, `pixelsBase64`, `rgbaBase64`, and `signature`.
  - **Combined PNG Tilesheet (`computeTilesetSheetDimensions`, `composeTilesetSheetRgba`, `exportTilesetPngBlob`)**:
    - Honors `tilesPerRow` and `Packed` vs `Anywhere` gap slots (`gridCells`), applying `borderPadding` (`0..64`), `innerPadding` (`0..64`), and nearest-neighbor `scale` (`1..16`) cleanly before encoding Color Type 6 PNG bytes.
  - **Individual PNGs ZIP (`buildIndividualTilePngEntries`, `exportTilesetIndividualPngsZipBlob`)**:
    - Exports each tile at nearest-neighbor `scale` (`1..16`), naming entries `tile-001.png`, `tile-002.png`, ... (or `tile-000.png`, ... when `indicesStartAtZero` is enabled), and packages them into `<name>-tiles.zip`.
- **Export Tileset Modal UI (`apps/studio-web/src/editor/components/TilesetPanel.tsx`, `styles.css`, `SecondaryToolsModalStack.tsx`)**:
  - Updated the Tileset Panel footer trigger to **Export...** (`data-testid="tileset-export-btn"`), opening a portal-rendered modal (`data-testid="tileset-export-modal"`) with Escape and backdrop dismissal.
  - Provides **File type** (`PNG (.png)` / `Pixquare Tileset (.pxts)`), **Individual PNGs (.zip)** toggle, **Size multiplier** (`1..16` with `-`/`+` steppers), conditional **Border padding** and **Inner padding** steppers (`0..64`, hidden for `.pxts` and Individual PNGs), and a live output preview summary (`data-testid="tileset-export-summary"`).
  - Wired `onExportTileset` in `SecondaryToolsModalStack.tsx` to trigger `<name>.pxts`, `<name>-tiles.zip`, or `<name>-tileset.png` downloads with toast feedback.

## C. User Workflow
1. Add or select a **Tilemap** layer with one or more tiles and open **Additional Tools → Tileset Panel**.
2. Click **Export...** (`tileset-export-btn`) in the Tileset Panel footer.
3. Choose **File type**:
   - **Pixquare Tileset (.pxts)** to download the native lossless tileset file (`<name>.pxts`).
   - **PNG (.png)** with **Size multiplier** (`1–16`), **Border padding**, and **Inner padding** to download `<name>-tileset.png`.
   - Check **Individual PNGs (.zip)** with **Size multiplier** (`1–16`) to download `<name>-tiles.zip` containing scaled per-tile PNG files.
4. Confirm the live dimensions/tile summary and click **Export** (`tileset-export-confirm`).

## D. Technical Implementation
- **PNG & ZIP Archive Codecs**: `apps/studio-web/src/editor/formats.ts` (`encodeRgbaPngBytes`, `encodeZipArchive`, `decodeZipArchive`, `crc32`, `encodeTaggedJsonBytes`, `decodeTaggedJsonBytes`)
- **Tileset `.pxts`, Sheet & ZIP Exporters**: `apps/studio-web/src/editor/tileset.ts` (`TilesetExportOptions`, `encodeTilesetPxtsBytes`, `decodeTilesetPxtsBytes`, `exportTilesetPxtsBlob`, `computeTilesetSheetDimensions`, `composeTilesetSheetRgba`, `exportTilesetPngBlob`, `buildIndividualTilePngEntries`, `exportTilesetIndividualPngsZipBlob`)
- **UI & Workspace Dispatch**: `apps/studio-web/src/editor/components/TilesetPanel.tsx`, `apps/studio-web/src/styles.css`, `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`

## E. Testing
- **Domain Unit Test (`apps/studio-web/src/editor/pixquareTools.test.ts:710-812`)**:
  - `exports tilesets as .pxts binary, padded/scaled PNG tilesheet, and individual PNGs ZIP (TIL-IMP-002)`: verifies `PXTS` magic header and full `.pxts` roundtrip (name, dimensions, `tilesPerRow`, `Anywhere` gap slots, palette, pixel data), `computeTilesetSheetDimensions` and `composeTilesetSheetRgba` pixel/padding/scale placement across gaps, PNG IHDR dimensions, and `decodeZipArchive` verification of scaled individual tile PNGs (`tile-001.png..` and 0-based `tile-000.png..`).
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:2091-2160`)**:
  - `TIL-IMP-002: exports tileset as .pxts binary, padded/scaled PNG tilesheet, and individual PNGs ZIP archive`: verifies real browser downloads and binary file inspection on disk for `.pxts` (`PXTS` header), padded/scaled `-tileset.png` (IHDR `48×24`), and `-tiles.zip` (`PK\x03\x04` header and `tile-001.png` / `tile-002.png` entries).
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 source files, Vitest **30 test files / 253 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (**48 passed / 0 failed**).

## F. Completion
- **Status**: `VERIFIED`
