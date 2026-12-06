# PXLB Studio — Multi-View Onion Skin & Legacy 3D Cleanup Report

**Deliverable:** `/audit/volumetric-3d/ONION_SKIN_AND_LEGACY_CLEANUP_REPORT.md`  
**Milestone:** Multi-View Onion Skin Enhancement & Legacy 3D Cleanup (Pre-Phase 6)  
**Overall Status:** `VERIFIED`

---

## 1. Executive Summary

- **Status:** `VERIFIED`
- Extended PXLB Studio's Pixel-to-3D Onion Skin reference system from opposite-face-only projection to **all 5 other orthographic views** (`front`, `back`, `left`, `right`, `top`, `bottom` relative to any active face), with unified 3D coordinate projection, configurable opacity, independent alignment guides, individual per-view toggles, and reset-to-defaults inside a compact contextual popover.
- Completed a full codebase, dependency, build-config, and bundle-import audit of the 3D pipeline (`apps/studio-web/src/editor/three/*`, `@pxlb/volumetric`, `vite.config.ts`, `package.json`, `featureFlags.ts`):
  - **Retained** Classic 2D->3D workflows (Extrude, Inflate, Lathe, Bevel, Character Reconstruction) used when `doc.volumetric === undefined`, preserving all existing features, tests, and `NEXT_PUBLIC_PXLB_3D_ENABLED` production-flag compliance.
  - **Cleaned up redundant worker/entry bundle dependencies**: eliminated `THREE.Color` + `snapshotToGeometry` + `characterAnalysis -> model -> locale` chains from `snapshotBuilder.ts`, `lathe.ts`, `characterBuilder.ts`, and `faceCanvasBridge.ts`, shrinking `threeWorker` from **2,266.89 kB (`2.2 MB`) down to `41.49 kB` (-98.2%)** and reducing total `dist/assets/` footprint from **7.7 MB to 6.0 MB**.
- **Scope Boundary Respected:** Phase 6 direct 3D raycast voxel sculpting tools were not added; Classic 2D editor remains untouched and completely isolated from 3D/volumetric runtime code.

---

## 2. Multi-View Onion Skin Architecture

- **Status:** `VERIFIED`
- **Module:** `/apps/studio-web/src/editor/volumetric/crossViewOverlay.ts`
- **State Isolation:** Onion Skin state (`VolumetricOnionSkinSettings`) is held solely in ephemeral UI React state in `App.tsx` (`volumetricOnionSkin`), completely outside `ProjectDocument`, `EditorHistory` undo/redo snapshots, `.pxlb` serialization, volumetric voxel reconstruction, and GLB export.
- **Settings Model (`VolumetricOnionSkinSettings`):**
  - `enabled: boolean` (default `true`)
  - `opacity: number` (clamped `0.10..0.75`, default `0.35`)
  - `showAlignmentGuides: boolean` (default `true`, independent from projected reference pixels)
  - `visibleFaces: Record<VolumetricFaceId, boolean>` (all `true` by default; UI filters dynamically to the 5 non-active faces)
- **Visual Dominance:** `CanvasViewportOverlays.tsx` draws `projectedRgba` onto `.vol-cross-view-canvas` at user-configured `opacity`, applies subtle saturation/contrast separation, and attenuates reference alpha (`0.22x`) over coordinates present in `activeOpaqueMask` so active drawing strokes on `#editor-canvas` always remain dominant.

---

## 3. Coordinate Projection & Alignment Model

- **Status:** `VERIFIED`
- Uses canonical `@pxlb/volumetric` coordinate primitives (`getFaceAxisBasis`, `faceCoordToVoxel`, `voxelToFaceCoord`) across all 30 ordered `(activeFaceId, refFaceId)` pairs:
  1. **Spatial Relation Classification (`getVolumetricReferenceRelation`):**
     - `dot(N_active, N_ref) === -1` -> `'opposite'`
     - `dot(N_ref, tangentU_active) > 0.5` -> `'right'` (`u = width - 1` edge)
     - `dot(N_ref, tangentU_active) < -0.5` -> `'left'` (`u = 0` edge)
     - `dot(N_ref, tangentV_active) > 0.5` -> `'bottom'` (`v = height - 1` edge)
     - `dot(N_ref, tangentV_active) < -0.5` -> `'top'` (`v = 0` edge)
  2. **Opposite View Projection (`projectOppositeFaceToActiveGrid`):**
     - Maps every `(u, v)` on the active face via `faceCoordToVoxel(activeFaceId, u, v, 0, dims)` -> `voxelToFaceCoord(..., refFaceId, dims)`, handling horizontal mirroring on `front↔back` / `right↔left` and vertical mirroring on `top↔bottom`.
  3. **Orthogonal View Projection (`projectOrthogonalFaceToActiveGrid`):**
     - Scans `d = 0..depthExtent(activeFaceId) - 1` along each shared row (`left`/`right`) or column (`top`/`bottom`) from the active camera inward to extract the nearest visible pixel color from `refFaceId` and renders a tapered edge-silhouette fringe (`1–3 px` inward from the touching edge) plus exact world-aligned `rowGuideLines` / `colGuideLines`.
     - Dynamically reads `doc.volumetric.dimensions` (`W × H × D`) so non-cubic dimension resizes (e.g. `16×16×12`, `12×14×8`) stay aligned without drift.

---

## 4. Onion Skin UI/UX & Responsive Behavior

- **Status:** `VERIFIED`
- **Components:** `SixFaceSwitcherStrip.tsx`, `CanvasViewportOverlays.tsx`, `styles.css`, `locale.ts`, `App.tsx`
- **Desktop (`1280×800`) & Mobile (`390×844`):**
  - Preserved compact `.vol-face-strip` height without shrinking the 2D drawing canvas.
  - Added quick Onion toggle (`vol-face-ref-toggle`) + compact popover trigger (`vol-onion-settings-toggle`, showing active reference ratio e.g. `5/5`).
  - Popover (`data-testid="vol-onion-popover"`) portals into `.studio`, clamps within viewport bounds (`min(264px, window.innerWidth - 16)`), closes cleanly on outside click / `Escape` via `usePopoverDismiss`, and provides:
    - Master Enable Onion Skin checkbox (`vol-onion-enabled`)
    - Opacity slider (`10%–75%`, `vol-onion-opacity`) with live percentage readout
    - Independent Alignment Guides toggle (`vol-onion-guides`)
    - Individual checkboxes for the 5 reference faces (`vol-onion-face-{faceId}`) showing spatial relation (`Opposite`, `Top edge`, `Bottom edge`, `Left edge`, `Right edge`) and painted indicator dot
    - Reset button (`vol-onion-reset`) restoring defaults

---

## 5. Legacy 3D Audit Inventory

- **Status:** `VERIFIED`
- Audited build configuration (`vite.config.ts`, `tsconfig.json`, `apps/studio-web/tsconfig.json`, `package.json`, `apps/studio-web/package.json`, `.env.example`, `scripts/check-boundaries.mjs`), `apps/studio-web/src/editor/three/*`, `apps/studio-web/src/editor/volumetric/*`, `ThreeSidePanel.tsx`, `ThreeBottomBar.tsx`, `CharacterReconstructionSection.tsx`, `ThreeCanvasViewport.tsx`, `featureFlags.ts`, `PixelParallaxWorld.tsx`, and `pixelWorldArt.ts`:
  - **Classification:**
    - **Retained (Active Workflows):** Classic 3D extrusion/bevel/inflate/lathe/character workflows (`doc.volumetric === undefined`), `ThreeSidePanel`, `ThreeBottomBar`, `CharacterReconstructionSection`, `ThreeCanvasViewport`, `export3d.ts`, `settings.ts`, `featureFlags.ts` (`NEXT_PUBLIC_PXLB_3D_ENABLED`), `PixelParallaxWorld.tsx` + `pixelWorldArt.ts` (landing hero).
    - **Cleaned / Decoupled (Redundant Dependencies Removed):**
      - `snapshotBuilder.ts`: Imported `* as THREE from 'three'` solely for `new THREE.Color()` and `snapshotToGeometry()`, pulling full `three` into the Web Worker (`threeWorker`).
      - `lathe.ts`: Imported `* as THREE from 'three'` solely for `new THREE.Color()`, also bundled into `threeWorker`.
      - `characterBuilder.ts`: Imported `hexToRgb` from `characterAnalysis.ts`, transitively pulling `model.ts` + all 14 `locale` translation dictionaries (~1.9 MB) into `threeWorker`!
      - `faceCanvasBridge.ts`: Imported `isUniformFullCanvasBaseLayer` from `characterAnalysis.ts`, statically linking the 50 kB character reconstruction analyzer into the main entry bundle.

---

## 6. Files Modified, Consolidated, or Removed

- **Status:** `VERIFIED`
- **Modified:**
  - `/apps/studio-web/src/editor/volumetric/crossViewOverlay.ts` — Multi-view 5-face spatial projection engine, `VolumetricOnionSkinSettings`, clamping, relation mapping, per-face filtering, active-stroke mask.
  - `/apps/studio-web/src/editor/volumetric/components/SixFaceSwitcherStrip.tsx` — Added compact Onion Skin options popover (`vol-onion-popover`) with master enable, 5 reference face toggles, opacity slider, alignment guides toggle, and reset.
  - `/apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx` — Multi-view `projectedRgba` rendering, active-stroke dominance attenuation (`0.22x` over painted active pixels), configurable opacity, independent alignment guide visibility.
  - `/apps/studio-web/src/App.tsx` — Replaced opposite-only `showVolumetricRef` boolean with ephemeral `volumetricOnionSkin` state wired cleanly to switcher strips and viewport overlays.
  - `/apps/studio-web/src/editor/locale.ts` — Added `VOLUMETRIC_EN` strings for Onion Skin popover and edge relations.
  - `/apps/studio-web/src/styles.css` — Added compact `.vol-onion-popover`, `.vol-onion-control-group`, slider, and mobile touch-target styles.
  - `/apps/studio-web/src/editor/three/colorMath.ts` — Added `hexToRgb` alongside `srgbBytesToLinearRgb`.
  - `/apps/studio-web/src/editor/three/snapshotBuilder.ts` — Removed `import * as THREE from 'three'`; moved `snapshotToGeometry` out to `geometryBuilder.ts`; switched color conversion to `colorMath.srgbBytesToLinearRgb`.
  - `/apps/studio-web/src/editor/three/geometryBuilder.ts` — Hosted `snapshotToGeometry` on the main thread (preserving public export).
  - `/apps/studio-web/src/editor/three/lathe.ts` — Removed `import * as THREE from 'three'`; switched `THREE.Color` to `colorMath.srgbBytesToLinearRgb`.
  - `/apps/studio-web/src/editor/three/characterBuilder.ts` — Switched `hexToRgb` import from `./characterAnalysis` to `./colorMath`.
  - `/apps/studio-web/src/editor/three/characterAnalysis.ts` — Re-exported `isUniformFullCanvasBaseLayer` from `./baseLayerDetection` and `hexToRgb` from `./colorMath`.
  - `/apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts` — Switched `isUniformFullCanvasBaseLayer` import to `./baseLayerDetection`.
  - `/apps/studio-web/src/editor/volumetric/crossViewOverlay.test.ts` — Expanded to 6 tests covering all 6 active views, 5-view projections, asymmetric geometry, per-face toggles, resize alignment, opacity clamping, and non-destruction.
  - `/apps/studio-web/e2e/volumetric-workflow.spec.ts` — Expanded desktop & `390×844` mobile E2E tests covering Onion Skin controls, Classic 2D lazy-loading isolation, resize alignment, and identical GLB output.
- **Added:**
  - `/apps/studio-web/src/editor/three/baseLayerDetection.ts` — Lightweight base-layer check decoupled from full character analyzer.
  - `/audit/volumetric-3d/ONION_SKIN_AND_LEGACY_CLEANUP_REPORT.md` — This report.
- **Removed:** No files deleted (all remaining 3D modules are actively used and tested by Classic 2D->3D extrusion/inflate/lathe/character workflows or landing scene).

---

## 7. Build, Dependencies & Bundle Impact

- **Status:** `VERIFIED`
- **Before Cleanup (`apps/studio-web/dist/assets/`, recorded pre-edit baseline):**
  - `threeWorker-CbcBpoTk.js`: **2,266.89 kB** (`2.2 MB` on disk)
  - `index-Dyz-Col5.js`: `4,535.29 kB` (`1,267.25 kB` gzip)
  - Total `dist/assets/`: **7.7 MB**
- **After Multi-View Onion Skin + Cleanup (`npm run build`):**
  - `threeWorker-Cz9_cuV9.js`: **41.49 kB** (**-2,225.40 kB / -98.2%**)
  - `index-CI4jLxzg.js`: `4,531.06 kB` (`1,264.93 kB` gzip)
  - `ThreeCanvasViewport-DBXLEBXS.js`: `119.02 kB` (`27.34 kB` gzip)
  - `three.module-BMM9znc4.js`: `352.38 kB` (`84.33 kB` gzip)
  - `three.core-Cka2MaWy.js`: `199.65 kB` (`52.88 kB` gzip)
  - `geometryBuilder-CrvqHabY.js`: `74.87 kB` (`26.68 kB` gzip)
  - `export3d-CBXN-d0D.js`: `39.78 kB` (`11.95 kB` gzip)
  - `volumetricMeshAdapter-BxsEvoMB.js`: `1.80 kB` (`0.84 kB` gzip)
  - Total `dist/assets/`: **6.0 MB** (**-1.7 MB net reduction**)
- **Production Chunk Isolation Verified (`vite preview` at `http://127.0.0.1:4173/editor`):**
  - Initial Classic 2D `/editor` load fetched ONLY `["index-CI4jLxzg.js","rolldown-runtime-DRW34idl.js","vendor-react-DBUkx5Be.js","settings-Cenwaqtm.js","index-DoH_DSFm.css"]` (**zero** `ThreeCanvasViewport`, `three.module`, `three.core`, `geometryBuilder`, `volumetricMeshAdapter`, `export3d`, or `threeWorker` requests).
  - Switching to Split View dynamically loaded `ThreeCanvasViewport`, `three.module`, `three.core`, `geometryBuilder`, `volumetricMeshAdapter`, and `threeWorker`.

---

## 8. Regression Testing

- **Status:** `VERIFIED`
- `npm run check` (`tsc -p tsconfig.json`, `tsc -p apps/studio-web/tsconfig.json`, `node scripts/check-boundaries.mjs`, `vitest run`):
  - **78 test files passed, 501 tests passed** (`0` failures), including expanded `crossViewOverlay.test.ts` (6 tests), `faceCanvasBridge.test.ts`, `volumetricMeshAdapter.test.ts`, `volumetricExport.test.ts`, `volumetricPersistence.test.ts`, `geometryBuilder.test.ts`, `characterReconstruction.test.ts`, `settings.test.ts`, `featureFlags.test.ts`.
- Playwright E2E (`npx playwright test --config apps/studio-web/playwright.config.ts apps/studio-web/e2e/volumetric-workflow.spec.ts apps/studio-web/e2e/three-d-production-flag.spec.ts`):
  - **3/3 passed**:
    1. `three-d-production-flag.spec.ts`: 3D visibility, `.pxlb` metadata compatibility, export modal 3D tab.
    2. `volumetric-workflow.spec.ts` (Desktop `1280×800`): Classic 2D isolation & lazy chunk guard, 6-view drawing, Multi-View Onion Skin 5-face popover, opacity slider (`60%`), independent alignment guides toggle, individual face toggle (`4/5`), reset (`5/5`, `35%`), non-mutation across Onion toggles, `16×16×12` resize alignment, identical binary `'glTF'` `.glb` export regardless of Onion Skin state, and Settings responsiveness.
    3. `volumetric-workflow.spec.ts` (Mobile `390×844`): Mobile 6-face strip, `vol-onion-popover` viewport containment & zero horizontal overflow, responsive Settings section fit.

---

## 9. Manual & Browser Verification Summary

- **Status:** `VERIFIED`
- Verified against running Vite dev server (`http://127.0.0.1:3000`) via Playwright Chromium and against production `vite preview` (`http://127.0.0.1:4173`) for network chunk isolation, zero uncaught `pageerror` exceptions, valid binary GLB file downloads, and responsive layout bounds on both desktop (`1280×800`) and mobile (`390×844`).

---

## 10. Non-Destruction & Compatibility Checks

- **Status:** `VERIFIED`
- Toggling Onion Skin enabled/disabled, switching individual reference faces, adjusting opacity, toggling alignment guides, or clicking Reset leaves:
  - Pixel buffers on all 6 orthographic faces unmodified (unit-tested and Playwright-verified).
  - Classic 2D document layers, timeline frames, and Undo/Redo history stack unaffected (`volumetricOnionSkin` is never committed to `useEditorHistory`).
  - Reconstructed `voxelModel` and exported `.glb` binary size identical (`modalBytes.byteLength === vpBytes.byteLength`, `'glTF'` header verified).
  - Existing `.pxlb` JSON/binary serialization and Classic 3D mode (`three-d-production-flag.spec.ts`) fully compatible.

---

## 11. Known Limitations & Remaining Risks

- **Status:** `PARTIALLY VERIFIED` (for unrelated pre-existing multi-viewport landing test)
- Orthogonal reference views project their nearest-to-active-viewer surface silhouette along the touching edge band (`1–3 px`) plus full-span alignment guide bands across the shared axis; deep interior voxels behind the first hit are represented by the alignment guide rather than multi-layer overlapping ghost pixels to avoid muddying active artwork.
- Pre-existing unrelated test `e2e/compact-workspace.spec.ts` was not re-run in this turn (prior baseline noted software WebGL timeout on the landing multi-viewport loop).

---

## 12. Next Safe Steps Before Phase 6

- **Status:** `VERIFIED`
- Baseline is verified and ready for Phase 6 (direct 3D raycast voxel add/erase/paint tools):
  1. Reuse `rayNormalToVolumetricFaceId` and `worldToVoxelCoord` in `ThreeCanvasViewport.tsx` to project raycast hits back into `VoxelVolume` edits and mark `sync.status = '3d-ahead'` / `'diverged'`.
  2. Keep Multi-View Onion Skin strictly read-only over 2D face buffers and preserve `threeWorker` free of `three` and `locale` imports (`check-boundaries` + bundle check).
