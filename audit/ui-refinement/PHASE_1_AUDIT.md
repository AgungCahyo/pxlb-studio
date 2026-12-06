# PXLB Studio — Phase 1 UI/UX & Architecture Audit

> **Status**: Read-Only Audit Complete (No source code modified). Awaiting approval before Phase 2.

---

## 1. Executive Summary

Six structural defects cause crowding, responsive breakage, and interaction inconsistency:
1. **Flat 4-Tab Primary Navigation (`TopHudBar.tsx`, `MobileTopBar.tsx`)**: `Classic 2D | Tileset | Tilemap | Pixel to 3D` share one primary bar, overflowing `1024×768` and clipping 5+ tools at `768×1024`.
2. **Dual Competing Tileset Systems**: Legacy layer-bound `TilesetPanel.tsx` + `.pxts` (`tileset.ts`, `tilemap` layer kind) overlaps top-level `TilesetWorkspace` + `TilemapWorkspace` (`doc.tilesetSources` + `doc.tilemap`).
3. **Tablet Breakpoint Mismatch (`641px–960px`)**: `useWorkspaceMode.ts` switches to mobile only at `≤640px`, while CSS `.tile-ws-grid` stacks `1fr` at `≤960px`. At `768×1024`, Classic 2D clips 10+ controls and Tileset canvas collapses to `153px`.
4. **Fragmented Zoom Mechanics**: Classic 2D uses smooth cursor-anchored float zoom (`0.5×–24×`) + presets popover; Tileset/Tilemap use integer-only top-left-anchored zoom (`1×–16×`), breaking zooming out `<100%` on large sheets/maps and ignoring cursor anchor, pinch, and keyboard shortcuts.
5. **Raw HTML Controls Over Custom Primitives**: `TilesetWorkspace`, `TilemapWorkspace`, `LayerDialogs`, `ExportModal`, `SettingsModal`, `TilesetPanel`, and `ThreeBottomBar` still use raw `<input type="number|range|color">` and native `<select>` instead of `NumericInput`, `StudioColorField`, `PropertySliderRow`, `SegmentedControl`, `InspectorSection`, and `DisclosureGroup`.
6. **Narrow-Desktop / Landscape Dock Tightness**: At `1024×768`, Classic 2D bottom timeline (`delete-frame`, `numeric-input`) and 3D `volumetric-reconstruct-btn` clip; at `390×844` & `360×800`, volumetric face strip overflows past right edge (`vol-face-tab-top/bottom`).

---

## 2. Navigation Hierarchy Consolidation Plan

### Current Problem
- `TopHudBar.tsx:294-350` & `MobileTopBar.tsx:578-634` render a 4-button `.view-mode-switch` (`244px`) inside `.settings-cluster` (`452px` total). Combined with `.document-title` + `.toolbox`, `.top-hud` exceeds `768px` and `1024px`.
- When `NEXT_PUBLIC_PXLB_3D_ENABLED=0`, `tile-workspace-switch` still puts 3 mode buttons inline.

### Target Architecture (Compact 2-Tier Hierarchy)
| Tier | Desktop (`TopHudBar`) | Mobile (`MobileTopBar`) | Behavior |
|---|---|---|---|
| **Primary** | **`2D \| 3D`** (`SegmentedControl` / compact 2-pill toggle, hidden if `!isThreeDEnabled()`) | Top/More drawer primary switch **`2D \| 3D`** | Fundamental environment switch. Keeps `data-testid="toggle-3d-view"`, `view-mode-2d`, `view-mode-3d`, and `three-d-production-flag.spec.ts` intact. |
| **Secondary (2D Context)** | Compact **2D Editor Mode Pill/Dropdown** (`Sprite \| Tileset \| Tilemap`) inside HUD left/workspace strip (or compact icon+label trigger with menu at `≤1024px`) | Compact segmented row inside `2D` section / sub-bar (`Sprite \| Tileset \| Tilemap`) | Active state clearly badged (`Sprite` / `Tileset` / `Tilemap`). One-click return to `Sprite` (Classic 2D). Document state is shared in `ProjectDocument` — switching preserves all unsaved edits without modal interruption. |

- **HUD Width Budget Win**: Shrinking `.settings-cluster` by ~120px frees `.top-hud` for `1024×768` and lets `≤900px` collapse `.toolbox` overflow / title gracefully without clipping primary tools.
- **Compatibility**: Preserve `view-mode-tileset` / `view-mode-tilemap` test IDs inside the 2D sub-switcher (and fallback normalization for `?view=split` → `3d` when enabled, `2d` when disabled).

---

## 3. Legacy Tileset Inventory & Migration Plan

### Architectural Comparison
- **Legacy (`tileset.ts` + `TilesetPanel.tsx`)**: Attached per `LayerNode` (`kind === 'tilemap'`), stores `TilesetAsset.tiles` (base64 pixel buffers) + `cel.tilemapContent` (`tileIndices`). Tightly integrated into Classic 2D stroke engine (`useStrokeEngine.ts`, `model.ts`), `.pxlb`/`.pxts` binary format, and `editor.spec.ts` tests (`TIL-TLS-003`, `TIL-ORG-001/002`, `TIL-IMP-001..003`).
- **Modern (`TilesetWorkspace` + `TilemapWorkspace` + `@pxlb/document/tilemap.ts`)**: Document-level `doc.tilesetSources` + `doc.tilesets[].definitions` + chunked `doc.tilemap` layers (`TilemapLayer` / `TilemapChunk` supporting flipX/flipY/rotate90/collision/animation/export). Already reads legacy `ts.tiles` via `tileBitmapCache.ts:getTilesetDisplayDefinitions()`.

### Component Classification
| File / Symbol | Classification | Evidence & Rationale |
|---|---|---|
| `packages/document/src/types.ts` (`TilesetAsset`, `TilesetTile`, `TilemapContent`) | **STILL REQUIRED** | Persisted `.pxlb` layer schema & `.pxts` interchange. |
| `editor/tileset.ts` — Core tilemap-layer helpers (`decodeTilesetTileBuffer`, `ensureTilesetForTilemapLayer`, `applyTilemapCellAssignments`, `stampTileIntoWorking`, `floodFillTileGridWithPlacement`, `convertRasterLayerToTilemap`) | **STILL REQUIRED** | Used by Classic 2D `tilemap` layer brush/eraser/bucket/stroke sync (`useStrokeEngine.ts`, `tileBitmapCache.ts`, `model.ts`). |
| `editor/tileset.ts` — PNG/sheet slicer & export helpers (`sliceTilesetRgbaGrid`, `composeTilesetSheetRgba`, `pxts` encode/decode) | **REUSABLE** | Same slicing/sheet math can back unified PNG/ZIP/PXTS import/export utilities instead of duplicating in `TilesetWorkspace`. |
| `editor/components/TilesetPanel.tsx` (`TilesetPanel` 2284 LOC floating modal/drawer) | **DUPLICATED** (keep compatibility, slim entry point) | Duplicates tileset creation, PNG sheet slicing, tile reordering, merge, and export UI already provided cleanly in `TilesetWorkspace`. |
| `TopHudBar.tsx` `"More Tools -> Tileset Panel"` (`hud.more.tilesetPanel`) | **DUPLICATED / CONFUSING** | Causes user confusion vs `Tileset Editor`. Should clarify as *"Layer Tilemap Palette"* (only contextual when editing a Classic 2D `tilemap` layer) or offer quick-jump **"Open in Tileset Editor"**, keeping floating palette optional for inline 2D tilemap-layer painting. |
| `LayerDialogs.tsx` `kind === 'tilemap'` + `TilemapLayerConfig` | **STILL REQUIRED** (clarify naming) | Needed for Classic 2D synced-tile pixel workflow (`TIL-*` tests). |
| `tilemap/tileBitmapCache.ts` + `tilemapEngine.ts` + `tilemapRenderer.ts` + `TilesetWorkspace` + `TilemapWorkspace` | **STILL REQUIRED (Single Source of Truth)** | Canonical authoring engine for Tileset library & multi-layer Tilemap worlds. |
| Duplicate slicing/export helpers between `TilesetWorkspace` and `tileset.ts` | **DUPLICATED → UNIFY** | Consolidate shared PNG/RGBA decode/slice utilities in Phase 3 without breaking `.pxts` or `TIL-*`. |

### Consolidation Strategy (Phase 3)
1. **Single Authoring Source of Truth**: `TilesetWorkspace` + `TilemapWorkspace` (`doc.tilesets` / `doc.tilesetSources` / `doc.tilemap`) is the primary Tileset & Tilemap pipeline.
2. **Legacy Compatibility Bridge**: Keep `tileset.ts` engine + `.pxts` + Classic 2D `tilemap` layer support intact for saved `.pxlb` projects and `TIL-*` E2E coverage; remove UI confusion by:
   - Demoting legacy floating `TilesetPanel` from generic `"Tileset Panel"` in `More Tools` to contextual inline **Tile Brush Palette** (auto-linked when an active Classic 2D layer has `kind === 'tilemap'`, with a compact **"Edit in Tileset Editor"** action that syncs/opens `TilesetWorkspace`).
   - Adding a clean one-click **"Import to Tilemap Workspace / Promote Legacy Tileset"** bridge so legacy `TilesetAsset.tiles` can be promoted cleanly to full editable `TilesetSourceAsset` + `definitions[]` inside `TilesetWorkspace`.

---

## 4. Responsive Audit Matrix (Live Chromium Measurements)

Measured live via headless Chromium at `http://127.0.0.1:3000/editor`:

| Screen / Mode | 1920×1080 | 1440×900 | 1366×768 | 1024×768 | 768×1024 (Tablet) | 390×844 (Mobile) | 360×800 (Small) |
|---|---|---|---|---|---|---|---|
| **Classic 2D** | OK (`384×384` canvas) | OK | OK | **FAIL**: `.toolbox` overflow + `delete-frame`, `numeric-input` clipped | **FAIL**: `.toolbox` overflow, **10+ clipped** (`tool-pan`, `tool-lighting`, `open-effects-panel`, `additional-tools`, `color-picker-toggle`, `layer-blend-select`, `prev-frame`) | OK (`352×352` canvas, 0 clipped) | OK (`320×320` canvas, 0 clipped) |
| **Tileset Editor** | OK (`1316×1022` center) | OK (`840×842` center) | OK (`796×710` center) | Tight (`512×710` center, fixed `232/512/256` cols) | **FAIL**: `mobTabs=false` yet CSS stacks `1fr`; **center crushed to `153px` tall** (`756×153` vs right `585px`) | OK (`mobTabs=true`, `378×734` pane) | OK (`mobTabs=true`, `348×690` pane) |
| **Tilemap Editor** | OK (`1312×983` canvas) | OK (`836×803` canvas) | OK (`792×671` canvas) | Tight (`508×671` canvas) | **FAIL**: `mobTabs=false` stacked `1fr`; canvas shrunk to `362px` tall; left/right panes steal 58% height | OK (`mobTabs=true`, `374×667` canvas) | OK (`mobTabs=true`, `344×623` canvas) |
| **3D Workspace** | OK | OK | OK | **FAIL**: `.toolbox` overflow + `volumetric-reconstruct-btn` clipped | **FAIL**: `.toolbox` overflow + `tool-pan..color-picker` + `vol-fill-*` clipped | **WARN**: `vol-face-tab-top/bottom` extend past `390px` edge | **WARN**: `vol-face-tab-top/bottom` extend past `360px` edge |
| **Settings Modal** | OK | OK | OK | OK (`364×680`, `scrollW=360`) | OK (`364×936`) | OK (`374×780`, 0 overflow) | OK (`344×736`, 0 overflow) |
| **Export Modal** | OK | OK | OK | OK (`420×351`) | OK (`420×361`) | OK (`374×369`, 0 overflow) | OK (`344×369`, 0 overflow) |
| **Popovers** (`more-tools`, `workspace-panels`, `color-picker`) | OK | OK | OK | OK (all inside viewport) | OK (all inside `768×1024`) | OK (`color-picker` sheet fits) | OK (`color-picker` sheet fits) |

### Root Causes & Fixes (Phase 4)
1. **Tablet Breakpoint (`768×1024` & `641–960px`)**:
   - In `TopHudBar.tsx` / `styles.css`: compact icon spacing, drop redundant text/dividers under `1100px`, move secondary tools (`Effects`, `More Tools` overflow, `Workspace Panels`) or make `.toolbox` gracefully compact/scrollable without clipping off-screen at `768–1024px`.
   - Fix Classic 2D timeline/dock wrapping & max-widths (`max-width: 100%`, compact `.timeline-dock` controls) so `delete-frame` & `numeric-input` never clip at `1024×768` or `768×1024`.
   - Align `TilesetWorkspace` & `TilemapWorkspace` responsive tabs/drawers with `isMobileWorkspace || isTabletWorkspace` (`≤960px`) OR collapsible side panels on tablet so canvas always gets `>=60%` viewport height.
   - Fix Volumetric contextual bar (`PixelTo3dContextualBar.tsx`) wrapping/compact layout at `≤1080px` and fix `SixFaceSwitcherStrip.tsx` horizontal scroll containment (`overflow-x: auto; max-width: 100%`) on mobile.

---

## 5. Zoom System Audit & Unification Plan

| Surface | Current Zoom Range & Anchor | Controls | Deficiencies |
|---|---|---|---|
| **Classic 2D** (`useViewportZoomPan.ts`, `StatusBarAndPopovers.tsx`) | Float `0.5×–24×` (`50%–2400%`), cursor-anchored (`computeAnchoredZoomPan`), pinch + trackpad wheel | Footer percentage pill (`50%..1600%` + `Fit`), `Ctrl/Cmd +/-/0` | Preset click resets pan to `{x:0, y:0}` unconditionally; no quick `-` / `+` buttons or `<50%` (`25%`) for giant canvases. |
| **Tileset Editor** (`TilesetWorkspace.tsx:624-632, 933-965`) | Integer `1–16` (`1×..16×`), **top-left origin** | `-`, `N×`, `+`, `Fit` | Cannot zoom `<100%` (`0.25×` / `0.5×`) on large sheets (`512px+`); wheel zoom shifts away from cursor; no `100%`/preset menu, no pinch, no `+`/`-`/`0` keyboard zoom. |
| **Tilemap Editor** (`TilemapWorkspace.tsx:937-945, 1269-1303`) | Integer `1–16` (`1×..16×`), **top-left origin** | `-`, `N×`, `+`, `Fit` | Cannot zoom `<100%` (`25%` / `50%`) on large tilemaps (`64×64`+ maps); wheel zoom shifts away from cursor; duplicates zoom toolbar code; no pinch or keyboard zoom. |
| **3D Workspace** (`ThreeCanvasViewport.tsx`) | `OrbitControls` dolly camera | Camera reset / angle buttons | **Separate 3D camera domain** — keep independent, only ensure compact camera controls match HUD style. |

### Unified 2D/Tileset/Tilemap Zoom Plan (Phase 5)
- **Shared Pure Utility** (`computeAnchoredZoom` + crisp step curve: `[0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24]`): supports fractional `<100%` zoom (`0.25×`–`24×`) and smooth wheel scaling anchored at cursor `(clientX, clientY)` inside container.
- **Shared Compact UI Component (`CanvasZoomBar`)**: Reused across Tileset, Tilemap, and Classic 2D status/rail: `-` | `%` (clickable dropdown with `Fit`, `25%`, `50%`, `100%`, `200%`, `400%`, `800%`, `1600%`) | `+` | `Fit`.
- **Keyboard & Pinch Parity**: Support `+/-`, `0` (Fit), `1` (100%), and pointer pinch in Tileset & Tilemap alongside Classic 2D.

---

## 6. Component Standardization Audit

| Raw / Inconsistent Pattern Found | Files & Lines | Standard PXLB Replacement |
|---|---|---|
| Raw `<input type="number">` | `TilesetWorkspace.tsx:1035-1097`, `TilemapWorkspace.tsx:1684-1724` | `<NumericInput />` (supports scrubbing, expressions, commit-on-blur/Enter) |
| Raw `<input type="color">` | `TilesetWorkspace.tsx:1113`, `CreateProjectPage.tsx:266`, `MobileToolStrip.tsx:242` | `<StudioColorField />` (modal palette + hex sync) |
| Raw `<input type="range">` | `TilemapWorkspace.tsx:1632`, `LayerDialogs.tsx:1783`, `SettingsModal.tsx:2419`, `CanvasToolsDialogs.tsx:458`, `SelectionOptionsBar.tsx:136,254`, `ThreeBottomBar.tsx:134,160`, `SixFaceSwitcherStrip.tsx:339`, `PixelTo3dContextualBar.tsx:456`, `AdditionalToolsModal.tsx` | `<PropertySliderRow />` (consistent label, tabular value, accessible track) |
| Native `<select>` | `TilesetWorkspace.tsx:1175`, `TilemapWorkspace.tsx:1092,1744`, `ExportModal.tsx:313..798`, `SettingsModal.tsx:519..3065`, `LayerDialogs.tsx:1371,1613`, `EffectsPanel.tsx:833,876,1079`, `AdditionalToolsModal.tsx:444..1015`, `TilesetPanel.tsx:1425`, `PixelTo3dContextualBar.tsx:343` | Unified compact styled `<StudioSelect />` wrapper (accessible, keyboard navigable, consistent dark/light theme bevel styling & `min-height >= 44px` on touch) + `<SegmentedControl />` for 2–4 short options |
| Inline `<h3>` inspector panes | `TilesetWorkspace.tsx`, `TilemapWorkspace.tsx` | `<InspectorSection />` & `<DisclosureGroup />` |
| Duplicated zoom bars | `TilesetWorkspace.tsx`, `TilemapWorkspace.tsx`, `StatusBarAndPopovers.tsx` | Shared `<CanvasZoomBar />` |

---

## 7. Phased Execution Roadmap & Risk Register

- **Phase 2 (Navigation)**: Collapse top switcher to `2D | 3D` + compact 2D sub-mode (`Sprite | Tileset | Tilemap`), preserving `NEXT_PUBLIC_PXLB_3D_ENABLED` and `three-d-production-flag.spec.ts`.
- **Phase 3 (Legacy Tileset)**: Clarify `TilesetPanel` vs `TilesetWorkspace`, deduplicate RGBA/sheet slicing utilities, add promote-legacy bridge, preserve all `TIL-*` Classic 2D `.pxlb`/`.pxts` tests.
- **Phase 4 (Responsive)**: Fix `1024×768` & `768×1024` HUD/timeline/3D clipping, align Tileset/Tilemap tablet breakpoint (`≤960px` tabbed/collapsible panes), fix mobile volumetric face strip overflow.
- **Phase 5 (Zoom)**: Cursor-anchored float zoom (`0.25×–24×`), pinch + keyboard shortcuts, unified `<CanvasZoomBar />`.
- **Phase 6 (Standardization)**: Create lightweight `<StudioSelect />` & `<CanvasZoomBar />`, migrate raw inputs/sliders/headings across Tileset, Tilemap, Export, LayerDialogs, 3D, and Settings.
- **Phase 7 (Verification)**: Run `vitest`, `tsc`, `lint`, and E2E + multi-viewport headless checks; publish `audit/ui-refinement/FINAL_REPORT.md`.

### Top Risks
1. **E2E Selector Regression**: `tileset-tilemap.spec.ts`, `ia-consolidation.spec.ts`, `three-d-production-flag.spec.ts`, and `editor.spec.ts` query specific `data-testid`s (`view-mode-tileset`, `view-mode-tilemap`, `view-mode-2d`, `view-mode-3d`, `ts-ws-*`, `tm-ws-*`). **Mitigation**: Keep semantic `data-testid`s stable when re-homing controls into the 2D contextual sub-switcher.
2. **Legacy `.pxlb` Tilemap Data Loss**: Removing `tileset.ts` prematurely would corrupt `kind === 'tilemap'` layers. **Mitigation**: Classify strictly first (done above); keep data structures and stroke engine hooks intact while unifying UI entry points.
