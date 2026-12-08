# Phase 0 — Independent Re-Audit Report

**Audit Date:** 2026-12-08  
**Repository Workspace:** `/app/applet` (`@pxlb/studio-next` / `@pxlb/studio-web`)  
**Git Status Check:** Container snapshot omits `.git` metadata (`git status` returns `fatal: not a git repository`), so repository history/branch state is verified directly from files on disk and live execution.

---

## Executive Verdict

Compared to the 7 December 2026 `audit/competitive-landscape/` baseline, **the majority of Phase 1–4 roadmap items are now present in code and passing tests**, shifting PXLB Studio from an early fragmented prototype to a strong release candidate. However, **critical production configuration split-brain, documentation drift, incomplete Game-Ready bundling, partial Aseprite 1.3 tilemap interop (`0x2023`), legacy dead code, and large bundle size** still block unconditional production readiness.

---

## Independent Verification Ledger (Executed Today)

- **Typecheck, Boundaries & Unit Suite (`npm run check`):** **PASS** — `tsc -p tsconfig.json`, `tsc -p apps/studio-web/tsconfig.json`, `node scripts/check-boundaries.mjs`, and **83 Vitest files / 507 tests passed**.
- **Production Build (`npm run build`):** **PASS** — 284 modules built, Workbox SW (`dist/sw.js`, 32 precache entries). Main entry bundle `dist/assets/index-*.js` is **4,956.07 kB raw (~1,374.58 kB gzip)**.
- **E2E Suite (`npm run test:e2e`, 24 critical tests run across 7 specs):** **PASS**
  - `offline-pwa.spec.ts` (4/4)
  - `storage-location.spec.ts` (6/6)
  - `tileset-tilemap.spec.ts` (2/2)
  - `volumetric-workflow.spec.ts` (2/2)
  - `three-d-production-flag.spec.ts` (1/1)
  - `production-workflow.spec.ts` (7/7)
  - `volumetric-onion-visual.spec.ts` (2/2)

---

## Finding Classification Matrix

| Area / Finding | Status | Evidence from Codebase & Execution |
| --- | --- | --- |
| Classic 2D Editor & Onion-Skin-Free Publish | **VERIFIED** | `buildExportComposite` in `App.tsx` (`realComposite`) and `{ forExport: true }` in `useExportImportController.ts` exclude onion skin; verified by `production-workflow.spec.ts` & `phase3Workflow.test.ts`. |
| Full-Document Round-Trip (JSON & `.px`) | **VERIFIED** | `projectRoundTrip.test.ts` proves raster cels, guides, enabled effects, `TilemapProjectData` (flip/rotate), volumetric face buffers, 1024-px edge, and >3000 rejection. |
| Single Tile Model (`TilemapProjectData`) & Legacy Migration | **VERIFIED** | `migrateClassicTilemapLayers` runs automatically on load/open in `App.tsx` and `useStorageAndFileSync.ts`; verified by `phase2Workflow.test.ts` and `tileset-tilemap.spec.ts`. |
| Terrain Rules (4-edge N/E/S/W) & Tile Animation Clock | **VERIFIED** | `terrainRules.ts` + UI in `TilesetWorkspace.tsx` / `TilemapWorkspace.tsx` + Tiled `wangsets` export; verified in `phase3Workflow.test.ts` & `tileset-tilemap.spec.ts`. |
| Export-Safe Effect Stack (`includeInExport` + Bake) | **VERIFIED** | `EffectsPanel.tsx` & `bakeDocumentEffectInDocument` verified in `phase3Workflow.test.ts`. |
| Google Drive Sync & Error Surfacing | **VERIFIED** | Token kept in memory only (`googleDriveSync.ts`), error classifier + inline/toast UI (`driveRuntime.ts`, `SettingsModal.tsx`, `GalleryOverlay.tsx`, `App.tsx`), verified in `storage-location.spec.ts` + live headless Chrome against `pxlbstudio` Firebase config. |
| Offline PWA Shell & Cold Start | **VERIFIED** | `pwaConfig.ts`, `site.webmanifest`, `OfflineIndicator.tsx`, and Workbox precache verified offline in `offline-pwa.spec.ts`. |
| Tiled `.tmj` & Export Manifest | **PARTIALLY IMPLEMENTED** | `buildTiledMapJson` & `buildProjectExportManifest` exist in `projectExport.ts`, but `ExportModal.tsx` has hardcoded English `"Manifest and Tiled map"` and `handleExportProjectPackage` downloads only `.export.json` + `.tmj` separately—missing PNG tilesets, `.tsx`, sprite sheet, `.hex`, and `.glb` in a single `.zip`. |
| Vercel Production Configuration (`/vercel.json` vs `apps/studio-web/vercel.json`) | **BROKEN / SPLIT-BRAIN** | `apps/studio-web/vercel.json` includes updated CSP (`apis.google.com`, `accounts.google.com`, `gstatic.com`, `*.firebaseapp.com`), while root `/vercel.json` omits `Content-Security-Policy` entirely. |
| Environment Flag `NEXT_PUBLIC_PXLB_3D_ENABLED` | **IMPLEMENTED (DEV) / DISABLED (PROD)** | `vite.config.ts` sets `envPrefix: ['VITE_', 'NEXT_PUBLIC_']`. `apps/studio-web/.env.production` is empty (0 bytes), keeping 3D off in production until Phase 4 validation passes. |
| CI/CD Workflow (`.github/workflows/check.yml`) | **PARTIALLY VERIFIED** | Runs `typecheck`, `guard:boundaries`, `vitest`, and focused E2E; uses `npx playwright install chrome` without `--with-deps` and lacks a `npm run build:web` step or robust Chromium Linux dependency install. |
| User Guide Synchronization (`locales/userGuide/`) | **OBSOLETE / INCONSISTENT** | `en.ts` (and mirrored 13 locales) still document legacy System A (`Add/Convert Tilemap · Additional tools → Tileset Panel`) and removed 3D UI (`Three Bottom Bar · 3D Inspector · Object/Character 5 generators`) instead of Tileset/Tilemap Workspace, Terrain Brush, Tile Animation, Six-Face 3D, and Game-Ready Export. |
| Six-Face Volumetric 3D Production Readiness | **IMPLEMENTED** | `volumetric-workflow.spec.ts` and `volumetric-onion-visual.spec.ts` pass, but production stress/memory/large-canvas/PWA tests and production activation checklist are incomplete; legacy `ThreeBottomBar.tsx` and `ThreeSidePanel.tsx` remain unreferenced dead code. |
| Aseprite Tilemap Chunk (`0x2023`) Interop | **PARTIALLY IMPLEMENTED** | `formats.ts` supports groups (`0x2004`) and slices (`0x2022`), while `0x2023` (Tileset chunk) is skipped with a warning and tilemap layer cel indices are not mapped to `TilemapProjectData`. |
| Community Integration (`pxlb.fun` / `AgungCahyo/PXLAB`) | **BLOCKED (EXTERNAL REPO)** | Studio client (`publishForm.ts`, `useCommunityBridge.ts`) verified cleanly via E2E, but external repo `PXLAB` (`COM-002` `creations.status` insert grant mismatch, Supabase buckets/tables, live server testing) lives outside this workspace. |
| Bundle Size & `App.tsx` Monolith | **IMPLEMENTED (DEBT)** | `dist/assets/index-*.js` is **4.95 MB raw / 1.37 MB gzip**; `App.tsx` spans **4,067 lines**. |

---

## Summary Conclusion

The core editing foundations are healthy. The immediate release-hardening priorities are:
1. Unify Vercel headers/CSP and harden CI (`Phase 1`).
2. Synchronize User Guide docs across all 14 locales and localize export UI (`Phase 2`).
3. Ship a unified single-ZIP Game-Ready Export bundle (`Phase 3`).
4. Run deep stress/memory/edge validation on Six-Face 3D before enabling in production and removing legacy 3D dead files (`Phase 4`).
5. Implement safe Aseprite `0x2023` tileset/tilemap chunk interop (`Phase 5`), document external Community blockers (`Phase 6`), and optimize startup bundle size (`Phase 7`).
