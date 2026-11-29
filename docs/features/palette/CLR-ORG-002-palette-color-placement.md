# CLR-ORG-002 — Palette Color Placement: Packed vs Anywhere Custom Board

## A. Overview
- **Feature ID**: `CLR-ORG-002`
- **Feature Name**: Palette Color Placement: Packed vs Anywhere custom board
- **System / Subsystem**: `Color & Palette System` / `Palette Organization` (`CLR-ORG`)
- **Purpose**: Enables users to switch the active document palette between **Packed** mode (swatches packed consecutively to fill the palette panel width) and **Anywhere** mode (a customizable 2D board with a static column count `2..16`, explicit empty `"×"` spacer boxes, and drag-and-drop swatch reordering/placement), preserving indexed pixel fidelity and persisting across `.px` binary save/load and IndexedDB Gallery storage.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/palette/color-placement.md`
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/binary-specs.md` (`PaletteOrganization`)

## B. Functionality
- **Core Document Model & Validation (`packages/document/src/types.ts`, `palette.ts`, `validation.ts`)**:
  - Added `PaletteArrangement = 'packed' | 'anywhere'` and extended `Palette` with `arrangement?: PaletteArrangement`, `columns?: number`, and `layoutSlots?: readonly (string | null)[]`.
  - Updated `createPalette`, `addPaletteColor`, and `setPaletteColor` to preserve and synchronize `layoutSlots` across palette mutations while keeping `layoutSlots` shallow-cloned.
  - Extended `validateDocument` to validate `palette.arrangement` (`PALETTE_ARRANGEMENT`), integer `palette.columns` in `1..24` (`PALETTE_COLUMNS`), and valid/unique hex colors or `null` gap markers in `palette.layoutSlots` (`PALETTE_LAYOUT_SLOT`).
- **Palette Placement Helpers (`apps/studio-web/src/editor/palettePlacement.ts`)**:
  - Implemented `clampPaletteColumns` (`2..16`, default `8`), `resolvePaletteArrangement`, `syncPaletteLayoutSlots` (preserving intentional `null` spacer slots while appending newly added colors and converting deleted colors to `null`), `togglePalettePlacementBox` (flipping swatch slots to `"×"` gaps, removing `"×"` gaps, or extending trailing open grid cells), `movePalettePlacementSlot` (supporting `reorder` insert, `swap`, drop-into-gap, and trailing-pad expansion), and `buildAnywhereBoardCells`.
- **Document Application & Indexed8 Remapping (`apps/studio-web/src/editor/model.ts`, `usePaletteController.ts`, `pixquareTools.ts`)**:
  - Implemented `applyPalettePlacementToDocument` to switch between `packed` and `anywhere` modes, reorder `palette.colors[1..N]` to match the custom board order while keeping index `0` stable for `indexed8`, and remap all `indexed8` cel buffers and `offCanvasPixels` via `remapDocumentIndexedCelsForPaletteOrder` so painted canvas colors remain 100% invariant.
  - Preserved `Anywhere` placement and synced `layoutSlots` across `replaceDocumentPalette`, `reorderPaletteWithRemap`, and `remapDocumentToPalette`.
  - Wired `handleApplyPalettePlacement` in `usePaletteController.ts` and `App.tsx`.
- **`.px` Binary Persistence (`apps/studio-web/src/editor/pxFormat.ts`)**:
  - Encoded and decoded Pixquare `PaletteOrganization` binary headers (`0 = Packed`, `1 = Anywhere`, static `columns`, `rows`, and slot empty-bit flags) plus an optional trailing `PXPL` JSON chunk preserving exact sparse hex slot assignments and column counts across `.px` export/import roundtrips.
- **Docked Palette & Color Placement Modal UI (`FloatingPanels.tsx`, `styles.css`)**:
  - Added **Packed**, **Anywhere**, **2D Grid**, **Color Placement...**, **Cols**, and **+ Gap** controls inside the Palette `...` submenu (`palette-placement-controls`).
  - Added the `Color Placement` modal (`data-testid="palette-placement-modal"`) featuring **Packed / Anywhere** mode tabs, static column stepper/input (`2..16`), **Drag: Reorder / Swap** mode toggle, **+ Row** expansion button, interactive board slots (`palette-placement-slot-*`) supporting click-to-toggle `"×"` empty boxes and window-tracked pointer drag-and-drop onto any color, `"×"` gap, or trailing pad cell, plus **Cancel** and **Apply**.
  - Updated `.palette-grid-2d` in the docked Palette panel to render static column counts and clickable `"×"` gap cells (`palette-gap-*`).

## C. User Workflow
1. Open the **Palette** panel `...` menu (`Palette tools`) to see **Packed** (default) and **Anywhere** placement controls.
2. Click **Color Placement...** (`palette-placement-modal-btn`), switch to **Anywhere**, and set the static **Column count** (`2..16`).
3. Tap any slot on the placement board to toggle an empty `"×"` space, or drag any swatch onto another swatch, `"×"` space, or trailing open grid cell (using **Reorder** or **Swap** mode).
4. Click **Apply** (`palette-placement-apply`) to apply the custom board to the docked Palette panel; in `indexed8` documents, existing painted pixels retain their exact visual colors.
5. Switch back to **Packed** from either the Palette `...` menu or the Color Placement modal at any time.

## D. Technical Implementation
- **Document Types, Helpers & Validation**: `packages/document/src/types.ts`, `packages/document/src/palette.ts`, `packages/document/src/validation.ts`
- **Placement Logic & Model Integration**: `apps/studio-web/src/editor/palettePlacement.ts`, `apps/studio-web/src/editor/model.ts`, `apps/studio-web/src/editor/pixquareTools.ts`
- **Binary Codec & Controller**: `apps/studio-web/src/editor/pxFormat.ts`, `apps/studio-web/src/editor/controllers/usePaletteController.ts`, `apps/studio-web/src/App.tsx`
- **UI & Styling**: `apps/studio-web/src/editor/components/FloatingPanels.tsx`, `apps/studio-web/src/styles.css`

## E. Testing
- **Core Validation Unit Test (`packages/document/src/validation.test.ts:141-176`)**:
  - `validates palette arrangement, columns, layoutSlots, and keeps addPaletteColor synced`: verifies valid `Anywhere` metadata, `addPaletteColor` slot append behavior, and `PALETTE_ARRANGEMENT`, `PALETTE_COLUMNS`, `PALETTE_LAYOUT_SLOT` validation errors.
- **Palette Placement & `.px` Roundtrip Unit Test (`apps/studio-web/src/editor/pixquareTools.test.ts:1139-1247`)**:
  - `supports Packed vs Anywhere palette color placement, x gap toggling, drag move/reorder, indexed8 cel remapping, and .px roundtrip (CLR-ORG-002)`: verifies `"×"` gap toggling, slot sync on add/delete, drag into `"×"` gaps and trailing pad cells, `buildAnywhereBoardCells`, `indexed8` pixel RGB invariance after swatch reorder, `.px` binary roundtrip, and returning to `Packed`.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:2336-2427`)**:
  - `CLR-ORG-002: switches Packed vs Anywhere palette color placement with static columns, x spacer gaps, drag reorder, and reload persistence`: paints distinct `indexed8` pixels, opens Color Placement modal, switches to `Anywhere` with `3` columns, inserts `"×"` spacer at slot 1, drags slot 3 into slot 1, applies to docked Palette grid, checks 3-column bounding-box geometry and pixel RGB invariance, saves to IndexedDB Gallery, reloads, reopens, verifies `Anywhere` layout persisted, and switches back to `Packed`.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean, Vitest **30 test files / 258 tests passed**).
  - `npm run build` (`compile_applet`) & `lint_applet`: **PASSED**.
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (`51 passed / 0 failed`).

## F. Completion
- **Status**: `VERIFIED`
