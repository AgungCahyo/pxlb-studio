# Phase 2 — Documentation & User Guide Synchronization Report

**Audit & Verification Date:** 2026-12-08  
**Status:** **VERIFIED** (all 14 locales synchronized, zero stale retired feature claims, unit & E2E suites passed)

---

## 1. Stale Documentation Findings (Before Fix)

Audit of `/apps/studio-web/src/editor/locales/userGuide/*.ts`, `/apps/studio-web/src/editor/locales/delta*.ts`, and `/apps/studio-web/src/editor/locales/volumetricCatalogs.ts` identified the following discrepancies against actual implemented code:

1. **Retired Tileset / Tilemap Claims across all 14 `userGuide/*.ts` files:**
   - References to retired `Tileset Panel`, `.pxts`, `Remove Duplicates`, `Multi-Tile Brushes`, and `New Tilemap Layer` did not match the implemented `Tileset Workspace` and `Tilemap Workspace` architecture (`TilesetWorkspace.tsx`, `TilemapWorkspace.tsx`, `EditorModeSwitch.tsx`).
2. **Legacy Heightmap / Sculpt 3D Claims across all 14 `userGuide/*.ts` files (`workflows3d`) & `delta*.ts`:**
   - User guide `workflows3d` and topic summaries still described legacy heightmap-only / `3D Inspector` / `Toy Rounded` / `Toy Block` / `Voxel Hero` / `Hide Base` / `Multi-Level Bevel` flows rather than the implemented **Six-Face Pixel-to-3D** workflow (`2D`/`3D` Top Bar switch, `2D Faces`/`3D View`, `+Z/-Z/+X/-X/+Y/-Y` faces, `Drawn`/`Auto-mirrored`/`Empty` provenance, `Materialize`/`Visible`/`Mirror`/`Clear`, `Cross-View Onion Skin` & `Alignment Guides`, `Visual Hull`/`Carve & Fill`, `Hollow`/`Solid`/`Shell`, Color Priority, explicit `Reconstruct 3D`, 360° orbit, `.glb` export).
3. **Export Studio Guide Alignment (`userGuide/*.ts` & `delta*.ts`):**
   - `export[2]` and `userGuide.topic.export.summary` were updated to document the Game-Ready Asset Package (`.zip`) bundle (`export.json`, spritesheet PNG + JSON, `.hex`, tileset PNG + `.tsx`, `.tmj`, optional `.glb`) alongside `.pxlb`, `.px`, `.aseprite`, `.psd`, and `.pxtl`.
4. **English Fallback Leakage in `volumetricCatalogs.ts`:**
   - 5 volumetric status/validation keys (`volumetric.canvasTooLarge`, `volumetric.sync.2dAhead`, `volumetric.sync.2dAheadDetail`, `volumetric.mirrorToast`, `volumetric.reconstructToast`) still had English fallback strings in all 13 non-English locales.

---

## 2. Files Updated

- **All 14 User Guide Modules (`/apps/studio-web/src/editor/locales/userGuide/`):**
  - `en.ts`, `id.ts`, `ja.ts`, `de.ts`, `es.ts`, `fr.ts`, `it.ts`, `ko.ts`, `nl.ts`, `pl.ts`, `pt.ts`, `th.ts`, `zhHans.ts`, `zhHant.ts`
  - Synchronized `tools[3].items[3]`, `timeline[3]`, `export[2]`, and `workflows3d` across every language while preserving existing localized anchor strings expected by `e2e/user-guide.spec.ts`.
- **All 14 Delta Catalogs (`/apps/studio-web/src/editor/locales/delta*.ts`):**
  - `deltaKeys.ts`, `deltaDe.ts`, `deltaEs.ts`, `deltaFr.ts`, `deltaId.ts`, `deltaIt.ts`, `deltaJa.ts`, `deltaKo.ts`, `deltaNl.ts`, `deltaPl.ts`, `deltaPt.ts`, `deltaTh.ts`, `deltaZhHans.ts`, `deltaZhHant.ts`
  - Updated `userGuide.topic.export.summary`, `userGuide.topic.workflows3d.summary`, `userGuide.topic.workflows3d.statusEnabled`, and added localized Phase 3 Game-Ready ZIP UI keys (`export.extra.downloadGameReadyZipBtn`, `export.extra.gameReadyZipDesc`, `msg.exportedGameReadyZip`, `msg.gameReadyZipFailed`).
- **Volumetric Locale Catalog (`/apps/studio-web/src/editor/locales/volumetricCatalogs.ts`):**
  - Localized all 5 previously English fallback keys across all 13 non-English locales while preserving `{max}`, `{w}`, `{h}`, `{cw}`, `{ch}` interpolation placeholders.

---

## 3. Verification Results

| Check | Command | Outcome |
|---|---|---|
| Stale-string grep (`userGuide/`) | `grep -rnE "Tileset Panel\|Multi-Tile Brushes\|3D Inspector\|Toy Rounded\|Toy Block\|Voxel Hero\|Hide Base\|..." apps/studio-web/src/editor/locales/userGuide/` | **0 matches** across all 14 guide files |
| TypeScript check | `npm run typecheck` | **Passed** (0 errors) |
| Locale completeness test | `npm test -- apps/studio-web/src/editor/locale.test.ts` | **7/7 passed** (verified all catalog keys across 14 locales) |
| User Guide E2E spec | `npx playwright test --config apps/studio-web/playwright.config.ts apps/studio-web/e2e/user-guide.spec.ts` | **1/1 passed** (11.8s) |

*(Note: Residual unused keys in `extraKeys.ts` / `deltaKeys.ts` associated with legacy `ThreeBottomBar`/`ThreeSidePanel` components are evaluated during Phase 4 cleanup.)*
