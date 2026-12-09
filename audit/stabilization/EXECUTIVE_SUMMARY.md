# PXLB Studio — Comprehensive Stabilization Audit: Executive Summary

**Audit Date:** 2026-12-09  
**Scope:** Static source inspection, Vitest unit/contract suite, TypeScript typecheck, 41 Playwright E2E specs, and live headless Chromium multi-viewport/theme/3D visual verification.  
**Application Source Changes Made:** None (Audit & Stabilization Roadmap phase only).

---

## 1. Overall Stabilization Health

PXLB Studio's core pixel editing algorithms, document model (`@pxlb/document`), tilemap/tileset engine, and volumetric 3D voxel reconstruction (`@pxlb/volumetric`) have strong underlying domain logic and unit-level correctness. However, recent multi-workspace consolidation, adaptive desktop/mobile layout updates, and 3D workspace additions have introduced **significant cross-cutting regressions** in CSS cascade inheritance, theme contrast, modal/stroke state propagation, mobile/tablet responsiveness, and E2E test alignment.

| Verification Layer | Status / Result | Evidence Summary |
| :--- | :--- | :--- |
| TypeScript (`npm run typecheck`) | **VERIFIED — PASS** | Zero compilation errors across all workspace packages. |
| Unit Tests (`npm test` / Vitest) | **VERIFIED — PASS** | 85 test files, 517 tests passed. |
| Playwright E2E (41 spec files) | **VERIFIED — PARTIAL FAIL** | 32 spec files passed completely; **9 spec files + 3 tests inside `editor.spec.ts` failed** (12 discrete failing E2E areas). |
| Live Browser Visual & DOM Audit | **VERIFIED — ISSUES FOUND** | 15 diagnostic screenshots captured in `audit/stabilization/screenshots/`; verified contrast failures, CSS active-state overrides, clipping, overlaps, and state-propagation drops. |

---

## 2. Critical & High-Priority Highlights

1. **All 2D/3D Drawing Stroke Counts Silently Dropped (`BUG-ST-001` — High, VERIFIED):**  
   `commitSurfaceDocument` in `apps/studio-web/src/App.tsx:468-492` wraps `commitDocument` for stroke, overlay, and pointer controllers but omits the third `options?: CommitDocumentOptions` argument (`{ countAsStroke: true, baselineDocument }`). Consequently, `artworkStats.strokeCount` remains permanently stuck at `0` across all drawing tools (`GAL-TLM-002` failure + live repro).
2. **Shared CSS Active-State Cascade Override (`BUG-UI-001` — High, VERIFIED):**  
   `.mini-button:has(> .icon:only-child)` at `apps/studio-web/src/styles.css:3477-3493` shares the same `(0, 2, 0)` specificity as `.mini-button.active` (`styles.css:671`) and appears ~2,800 lines later with `border-color: transparent; background: transparent; color: var(--muted)`. Every icon-only `.mini-button.active` across the Tilemap tool rail, grid toggle, timeline/layer toggles, and Tileset toolbars loses its active accent border and fill (`screenshots/workspace-tilemap.png`).
3. **Light Theme (`pixquare-classic`) Input Contrast Failure (`BUG-UI-002` — High, VERIFIED):**  
   Global `input[type='text']`, `input[type='number']`, `input[type='search']`, and `.numeric-input` (`styles.css:160-171`) set `background: var(--bevel-lo); color: var(--text);`. Under `.theme-pixquare-classic`, `--bevel-lo` (`#24262a`) and `--text` (`#16181c`) are both near-black (`nameContrast: 1.99:1`, `widthContrast: 4.36:1` < WCAG AA `4.5:1`), making New Document, Timeline ms, and dialog inputs nearly unreadable (`screenshots/theme-pixquare-classic-inputs.png`).
4. **ExportModal Unmounts on Close & Loses Active Tab (`BUG-ST-002` — High, VERIFIED):**  
   `SecondaryToolsModalStack.tsx:793` unmounts `ExportModal` whenever `exportModalOpen` becomes `false`. Exporting `.pxtl` calls `onClose()`, resetting the modal back to the `'png'` tab and breaking consecutive `.pxtl` export/import workflows (`FIO-FMT-005` & `GAL-TLM-003` failures).
5. **3D Gate Modal Traps Project Switching & Loses Initial Undo (`BUG-3D-001` / `BUG-3D-002` — High, VERIFIED):**  
   Creating a new 2D project while `activeView === '3d'` leaves `activeView` at `'3d'` and immediately locks the UI behind `vol-enable-gate` (`modal-backdrop`), blocking header view-switch buttons (`adaptive-workspace-panels.spec.ts` failure). Furthermore, `handleConfirmVolumetricCopy` (`App.tsx:630-639`) calls `setHistory(...)` directly instead of `commitDocument`, leaving no undo entry for enabling 3D.
6. **Tablet (`768px`) & Mobile (`320px–390px` / Landscape) Clipping & Overlap (`BUG-RS-001`..`005` — High, VERIFIED):**  
   - At `768×1024`, `.toolbox` clips Lighting tools, FX, More (`...`), and the Active Color swatch off-screen with no scrollbar; the Timeline dock clips the blend dropdown and frame controls (`screenshots/tablet-768-workspace.png`).
   - On mobile (`390px`, `375px`, `320px`, `844×390` landscape), `editor-mode-trigger` measures `34×36px` (< 44×44px target minimum), `.mobile-tools-overflow` overlaps `.mobile-quick-size-btn` (`2px` at 390px up to `72px` at 320px), and `SelectionOptionsBar` clips `Wand` and all action buttons off-screen (`screenshots/mobile-390-selection-bar.png`).
7. **Tool Shortcuts & Surface Gaps (`BUG-TL-001` / `BUG-TL-002` — Medium, VERIFIED):**  
   Only 9 of 15 `ToolId` tools have bindings in `keyboardShortcuts.ts` (`liquify` and all 5 lighting tools lack default shortcuts). `EffectsPanel.tsx:216` defaults `category` to `'lighting'`, hiding Post-FX presets like `+ CRT` when opened directly (`compact-controls.spec.ts` failure).
8. **Desktop Timeline `Select` Button & Panel Title Truncation (`BUG-UI-003` — Medium, VERIFIED):**  
   At `1280×800`, `.timeline-toolbar` clips `layer-multiselect-toggle` (`Select` renders as `Selec`), `PALETTE` truncates to `PALE...` (`screenshots/desktop-1280-baseline.png`), `Settings` tab `"Storage & Backup"` clips at `"Storage & B"` (`screenshots/theme-dark-citrus.png`), and `TilemapWorkspace` left buttons truncate to `Import Ima...` / `From 2D (b...` (`screenshots/workspace-tilemap.png`).

---

## 3. Deliverable Index

1. `EXECUTIVE_SUMMARY.md` — High-level verification outcomes and audit overview.
2. `BUG_INVENTORY.md` — Consolidated catalog of all 26 findings (`BUG-*`) with full 10-field schema and verification tags.
3. `UI_CONSISTENCY_AUDIT.md` — CSS architecture, theme tokens, cascade collisions, z-index layering, and component audit.
4. `TOOL_AUDIT.md` — Complete matrix of all 15 `ToolId` tools, modal tools, shortcuts, undo/redo, and tool rails.
5. `THREE_D_SIX_VIEW_AUDIT.md` — Technical audit of 6-face coordinates, reconstruction, viewport sync, raycasting, and `.glb` export.
6. `RESPONSIVE_AUDIT.md` — Multi-viewport (`1280`, `768`, `390`, `375`, `320`, `844×390`), touch target, and accessibility findings.
7. `STABILIZATION_ROADMAP.md` — Phased P0→P3 remediation sequence respecting all 10 technical constraints.
