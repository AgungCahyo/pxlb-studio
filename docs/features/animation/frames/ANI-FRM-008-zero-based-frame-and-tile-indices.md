# ANI-FRM-008 — 0-based vs 1-based Frame & Tile Indices Toggle

## A. Overview
- **Feature ID**: `ANI-FRM-008`
- **Feature Name**: 0-based vs 1-based Frame & Tile indices toggle
- **System / Subsystem**: `Animation & Timeline` / `Frame Management & Playback` (`ANI-FRM`) & `Settings → General`
- **Purpose**: Lets developers and sprite-sheet authors toggle timeline frame numbering and tileset tile indices between the human-friendly **1-based** default (`1, 2, ...` and `#1, #2, ...`) and **0-based** indexing (`0, 1, ...` and `#0, #1, ...`) while keeping all internal IDs, test IDs, and persisted data structures strictly zero-indexed.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/settings/general.md` (`### 9. Indices start at 0` — "Frames and tiles are numbered starting from 1. However, a few users prefer them starting at 0 instead. Well, turn this on and 0 is the new 1.")

## B. Functionality
- **Settings → General Toggle (`SettingsModal.tsx`, `workspaceDefaults.ts`)**:
  - Adds `indicesStartAtZero?: boolean` to `WorkspacePreferences` with factory default `false` (`1`-based numbering) and `normalizeIndicesStartAtZero` / `normalizeWorkspacePrefs` validation.
  - Exposes **Indices start at 0 (0-based frames & tiles)** (`data-testid="settings-indices-start-at-zero"`) under **Settings → General**, persisted to `localStorage` via `useStorageAndFileSync` / workspace prefs storage.
  - Provides pure formatting helper `formatDisplayIndex(zeroBasedIndex, indicesStartAtZero)` in `workspaceDefaults.ts`, safely clamping non-finite or negative inputs before adding `0` (when `true`) or `1` (when `false`).
- **Timeline Frame Numbering & Tag Popovers (`TimelinePanel.tsx`, `LayerDialogs.tsx`)**:
  - Threads `indicesStartAtZero` from `App.tsx` into `TimelinePanel`, `FrameContextMenuPopover`, and `FrameTagPopover`.
  - Updates the Timeline header active frame indicator (`data-testid="timeline-frame-counter"`) from `F1/N` to `F0/N`, per-frame column tabs (`{formatDisplayIndex(fIdx, indicesStartAtZero)}`), frame tag pill tooltips (`Frames 0-2` vs `Frames 1-3`), frame context menu multi-frame header & tag shortcut (`Tag (0..0)` vs `Tag (1..1)`), and `FrameTagPopover` `From`/`To` numeric inputs (`min`/`max` offset `0..N-1` vs `1..N`, mapping cleanly back to internal 0-based `start`/`end`).
  - Preserves zero-based DOM test IDs (`frame-tab-${fIdx}`, `cel-cell-${visualIndex}-${fIdx}`) and total frame count denominator (`/{frames.length}`).
- **Tileset Tile Indexing (`TilesetPanel.tsx`, `SecondaryToolsModalStack.tsx`)**:
  - Threads `indicesStartAtZero` from `SecondaryToolsModalStack` into `TilesetPanel`.
  - Formats each tile swatch badge (`#0, #1, ...` vs `#1, #2, ...`) and hover tooltip (`Tile #0 (x, y)` vs `Tile #1 (x, y)`) via `formatDisplayIndex(tIdx, indicesStartAtZero)`, while preserving multi-tile selection sequence numbers (`1, 2, ...`) when multi-pick order mode is active.
- **Supporting Tilemap Fix (`model.ts`, `SecondaryToolsModalStack.tsx`)**:
  - Initializes default `tilemapConfig` (`8×8`, `wrapEdges: true`, `syncMatchingTiles: false`) in `addLayerAboveActive` when creating a new `tilemap` layer, and provides matching fallback config in `computeActiveTilesetTiles`, ensuring freshly created tilemap layers immediately populate tiles when clicking `+ Empty`.

## C. User Workflow
1. Open the editor: **Timeline & Layers** displays `F1/1` and frame tabs starting at `1`; creating a tilemap layer and opening **Tileset Panel** (`Additional Tools → Tileset Panel`) displays tile badges starting at `#1`.
2. Open **Settings → General** and check **Indices start at 0 (0-based frames & tiles)**.
3. **Timeline & Layers** immediately updates to `F0/...`, frame tabs `0, 1, ...`, `Tag (0..0)`, and `Frames 0-...` tooltips, while **Tileset Panel** updates tile badges and tooltips to `#0, #1, ...`.
4. Reloading the studio preserves `0`-based indexing via persisted workspace preferences; unchecking **Indices start at 0** immediately restores `1`-based numbering.

## D. Technical Implementation
- **Preference & Helper (`apps/studio-web/src/editor/config/workspaceDefaults.ts:196-252`)**:
  - Added `normalizeIndicesStartAtZero`, `formatDisplayIndex`, `DEFAULT_PREFS.indicesStartAtZero = false`, and `normalizeWorkspacePrefs` handling.
- **Settings UI (`apps/studio-web/src/editor/components/SettingsModal.tsx:56,337-348`)**:
  - Added `indicesStartAtZero?: boolean` to `WorkspacePreferences` and the **Indices start at 0** checkbox (`settings-indices-start-at-zero`) under **General**.
- **Timeline & Dialogs (`TimelinePanel.tsx:14,48,279,1084-1088,1924,1986,2072,2085`, `LayerDialogs.tsx:17,1134,1157,1197,1282,1433-1580`)**:
  - Threaded `indicesStartAtZero` across `TimelinePanel`, `FrameContextMenuPopover`, and `FrameTagPopover`.
- **Tileset Panel & Modal Stack (`TilesetPanel.tsx:5,16,76,266,280`, `SecondaryToolsModalStack.tsx:133-155,947`)**:
  - Threaded `indicesStartAtZero` from `prefs` into `TilesetPanel` and added fallback `tileCfg` in `computeActiveTilesetTiles`.
- **Workspace & Layer Default (`App.tsx:781`, `model.ts:5644-5653`)**:
  - Passed `Boolean(ws.prefs.indicesStartAtZero)` into `<TimelinePanel>` and initialized default `8×8` `tilemapConfig` when adding a new `'tilemap'` layer in `addLayerAboveActive`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave1.test.ts:331-365`)**:
  - `Workspace 0-based vs 1-based Frame & Tile indices preference (ANI-FRM-008)`: verifies `DEFAULT_PREFS.indicesStartAtZero === false`, `normalizeIndicesStartAtZero`, `normalizeWorkspacePrefs` invalid-type sanitization, and `formatDisplayIndex` for `0`-based, `1`-based, negative, float, and `NaN` inputs.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1763-1826`)**:
  - `ANI-FRM-008: toggles Timeline frame numbers and Tileset indices between 1-based default and 0-based`: verifies default 1-based Timeline (`1`, `2`, `F2/2`) and Tileset (`#1`, `Tile #1`), toggles `settings-indices-start-at-zero` ON in **Settings → General**, verifies immediate switch to `0`/`1`, `F0/2`, `Tag (0..0)`, `Frames 0-0` tag tooltip, `#0`/`#1` tiles, reload persistence (`F0/1`), and clean reversion to `1`-based (`1`, `F1/1`) when unchecked.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 247 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - `npm run build`: **PASSED** (`vite build` in `617ms`, `dist/assets/index-7c-s7HYf.js` `1,227.99 kB`, `index-bsm0Nds4.css` `77.64 kB`).
  - Targeted Playwright E2E (`ANI-FRM-008`): **PASSED** (`5.6s`).
  - Full Playwright E2E suite (`npm run test:e2e`): **PASSED** (`44 passed / 0 failed` in `2.2m`, covering `editor.spec.ts` and `panel-interactions.spec.ts`).

## F. Completion
- **Status**: `VERIFIED`

