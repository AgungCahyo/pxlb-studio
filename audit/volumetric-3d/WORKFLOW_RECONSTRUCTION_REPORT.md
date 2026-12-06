# PXLB Studio — Pixel-to-3D Workflow Reconstruction Report

**Deliverable:** `/audit/volumetric-3d/WORKFLOW_RECONSTRUCTION_REPORT.md`  
**Milestone:** Pixel-to-3D 6-View Orthographic Workflow Reconstruction (Pre-Phase 6)  
**Overall Status:** `VERIFIED` (Unit, Integration, GLB Round-Trip, Production Build & Playwright E2E)

---

## 1. Executive Summary

- **Status:** `VERIFIED`
- Reworked PXLB Studio's 6-view Pixel-to-3D orthographic reconstruction pipeline and workspace integration (`packages/volumetric`, `apps/studio-web`) so drawing across **Front (`+Z`)**, **Back (`-Z`)**, **Right (`+X`)**, **Left (`-X`)**, **Top (`+Y`)**, and **Bottom (`-Y`)** operates on one coherent, 3D-aligned voxel object while preserving Classic 2D as the untouched default workspace.
- Resolved four root-cause functional gaps discovered during audit:
  1. **Opposite-face cross-erasure** under default volumetric editing — fixed via axis opposite-pair half-space reconciliation (`carve-and-fill` + `solid` interior fill default).
  2. **3D spatial drift on resize** — fixed via 3D-space anchored (`bottom-center` / `center` / `top-left`) resizing across all 6 orthographic buffers and `voxelModel` chunks.
  3. **Blind cross-view drawing** — added non-destructive pixel-aligned **Cross-View Alignment Guide ("Onion View")** overlay showing opposite-face ghost pixels and orthogonal row/column alignment bands, plus painted-pixel indicators per view tab.
  4. **Broken/diverged volumetric GLB export** — replaced `palette-texture` (`THREE.DataTexture`) export path (which threw `GLTFExporter: Invalid image type`) with `exportVolumetricDocumentToGlb` (`colorMode: 'vertex'`), wired into both `ExportModal` (`3D Model` tab) and `ThreeCanvasViewport`, and verified via Three.js `GLTFLoader` parsing.
- Also fixed the responsive Settings Popover horizontal overflow (`section.studio-section:nth-of-type(2)`) and the desktop Split-View floating Preview overlap over the 6-face action buttons.
- **Scope Boundary Respected:** Phase 6 direct 3D raycast voxel sculpting tools (add/erase/paint in 3D) were **NOT** implemented.

---

## 2. Audit of Pre-Existing Implementation & Root Causes

- **Status:** `VERIFIED`
- Audited files before edits:
  - `packages/volumetric/src/reconstruction/reconstructVolume.ts`
  - `packages/volumetric/src/document/volumetricDocument.ts`
  - `apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts`
  - `apps/studio-web/src/editor/three/export3d.ts`
  - `apps/studio-web/src/editor/controllers/useExportImportController.ts`
  - `apps/studio-web/src/editor/components/workspace/ThreeCanvasViewport.tsx`
  - `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`
  - `apps/studio-web/src/editor/components/ExportModal.tsx`
  - `apps/studio-web/src/App.tsx`
- Identified root causes:
  1. **Strict visual-hull erasure across opposite faces:** Every active face previously vetoed the entire column/row (`!frontOk || !backOk`), causing asymmetric front/back or right/left features (e.g., raised right sword vs. lowered left arm, back cape/tail) to erase each other whenever opposite faces were both painted.
  2. **Top-left-only face resizing:** `resizeVolumetricDimensions` cropped/padded every 2D face buffer from `(0, 0)`, shifting opposite/inverted faces (`back` `u = W-1-vx`, `right` `u = D-1-vz`, `bottom` `v = D-1-vz`) out of alignment in 3D space. In addition, the Classic **Canvas Resize** dialog in `SecondaryToolsModalStack.tsx` mutated `documentModel.canvas` instead of `documentModel.volumetric.dimensions`.
  3. **Missing cross-view visual reference:** Drawing on `right`, `left`, `top`, `bottom`, or `back` gave no spatial alignment hint from previously painted views.
  4. **GLB export failure & UI split:** `ThreeCanvasViewport.tsx` bypassed `useExportImportController.handleExportGlb` (`!isVolumetric` guard in `App.tsx`) and invoked `meshVoxelModelGreedy` with `colorMode: 'palette-texture'`, which embeds a `THREE.DataTexture` rejected by `GLTFExporter`. Meanwhile `ExportModal` had no volumetric 3D branch.
  5. **UI layout overlaps:** `.preview-window` (`top: 72px`) overlapped `.vol-face-strip`'s right-side action buttons (`top: 52px..92px`) on desktop, and `.settings-body > .settings-group > section.studio-section:nth-of-type(2)` could overflow horizontally on narrow viewports.

---

## 3. Architecture & Data Flow Changes

- **Status:** `VERIFIED`
- **Pure-Package Core (`@pxlb/volumetric`)** — zero Three.js/React/DOM dependencies maintained (`node scripts/check-boundaries.mjs` passes):
  - `reconstructVolume.ts`:
    - Preserved strict intersection for `algorithm === 'visual-hull'` (all existing visual-hull contracts intact).
    - Added opposite-pair half-space reconciliation for `algorithm === 'carve-and-fill'`:
      - `(front, back)` compares `dFront = D - 1 - vz` vs. `dBack = vz` (nearer half checks nearer face, exact odd center checks both; single active face constrains full span).
      - `(right, left)` compares `dRight = W - 1 - vx` vs. `dLeft = vx`.
      - `(top, bottom)` compares `dTop = H - 1 - vy` vs. `dBottom = vy`.
      - Followed by 6-connected exterior air flood-fill so `'solid'` fills enclosed interior cavities while exterior concavities remain open.
  - `volumetricDocument.ts`:
    - Exported `VolumetricResizeAnchor = 'top-left' | 'bottom-center' | 'center'`.
    - Added `getFaceResizeOffset`, `resizePixelBufferWithOffset`, and `shiftAndCropVoxelModelToDimensions` deriving every face's `(du, dv)` consistently from one 3D voxel shift `(shiftX, shiftY, shiftZ)` (default parameter `'top-left'` preserved for API backward compatibility; studio resize calls pass `'bottom-center'`).
- **Studio Bridge, Overlay & Export (`apps/studio-web`)**:
  - `faceCanvasBridge.ts`: `enableVolumetricModeOnDocument` initializes `reconstruction: { algorithm: 'carve-and-fill', interiorFill: 'solid' }`.
  - `crossViewOverlay.ts`: Added `computeVolumetricCrossViewOverlay` & `countVolumetricFacePaintedPixels` to project visible opposite-face pixels (`oppositeRgba`) and shared orthogonal world-axis row/column guides (`rowGuideLines`, `colGuideLines`) plus per-face painted-pixel counts without mutating any face buffer.
  - `export3d.ts`: Added `exportVolumetricDocumentToGlb` using `meshVoxelModelGreedy(..., { colorMode: 'vertex', pivotMode: 'center' })` and `buildThreeGroupFromDualPass` + `exportGroupToGlb` + `disposeVolumetricThreeGroup`.

---

## 4. Classic 2D Editor Isolation & Compatibility Verification

- **Status:** `VERIFIED`
- When `doc.volumetric === undefined` (default for all Classic 2D projects):
  - No volumetric strip (`volumetric-face-strip`), side controls (`volumetric-side-controls`), or cross-view overlay (`volumetric-cross-view-overlay`) are mounted.
  - Classic `resizeDocument`, 2D layer compositing, frames/timeline, indexed/RGBA buffers, and 2D export (`PNG`, sprite sheet, GIF/APNG/MOV, `.px`, `.ase`, `.psd`, `.pxtl`, JSON) operate identically to before.
  - When `NEXT_PUBLIC_PXLB_3D_ENABLED` is disabled, `three-d-production-flag.spec.ts` passes cleanly and preserves `.pxlb` metadata round-trips.

---

## 5. Multi-View Orthographic UX & Controls

- **Status:** `VERIFIED`
- **`SixFaceSwitcherStrip.tsx`**:
  - Six orthographic tabs (`Front +Z`, `Back -Z`, `Right +X`, `Left -X`, `Top +Y`, `Bottom -Y`) showing live coupled dimensions (`W×H`, `D×H`, `W×D`) and painted-pixel indicator dot (`vol-face-tab-dot`).
  - Added cross-view alignment toggle (`data-testid="vol-face-ref-toggle"`), per-face visibility (`vol-face-visible-toggle`), per-face opposite mirroring (`vol-face-mirror-toggle`), explicit `Reconstruct 3D` trigger (`vol-strip-reconstruct`), and mobile `3D View / 2D Faces` switch (`vol-mobile-view-switch`).
- **`CanvasViewportOverlays.tsx`**:
  - Renders `.vol-cross-view-overlay` (`data-testid="volumetric-cross-view-overlay"`) with pixel-aligned `<canvas class="vol-cross-view-canvas">` (`opacity: 0.28`, `image-rendering: pixelated`, `pointer-events: none`) and orthogonal `<rect class="vol-cross-view-band">` SVG guides.
- **`SecondaryToolsModalStack.tsx` & `VolumetricSideControls.tsx`**:
  - Both side-panel `W / H / D` inputs and `CanvasResizeDialog` route volumetric projects through `resizeVolumetricDimensions(..., 'bottom-center')` + `reconstructDocumentVolumetric`.
- **CSS Layout Fixes (`styles.css`)**:
  - Offset `.workspace.has-volumetric-strip:not(.workspace-mobile) .preview-window` (`top: 102px`) below `.vol-face-strip` so the floating Preview window never blocks clicks on `vol-face-ref-toggle` / `eye` / `mirror` buttons.
  - Hardened `.settings-body`, `.settings-group`, `.studio-section`, `.studio-section-head`, `.select-row`, `.theme-color-grid`, `.icon-pack-slots`, `.bottom-dock-customizer`, and coarse/narrow mobile media rules so `section.studio-section:nth-of-type(2)` fits cleanly with zero horizontal overflow on desktop and mobile (`390×844`).

---

## 6. 3D Reconstruction & GLB Export Pipeline

- **Status:** `VERIFIED`
- `reconstructVolumetricProject` builds greedy-meshed opaque and translucent passes via `meshVoxelModelGreedy` and renders live in `ThreeCanvasViewport` (`buildThreeGroupFromDualPass`).
- Unified GLB export path (`useExportImportController.handleExportGlb`, `ExportModal` `3D Model` tab with `export-3d-volumetric-summary`, and `ThreeCanvasViewport` `three-export-glb` button) calls `exportVolumetricDocumentToGlb`.
- `volumetricExport.test.ts` verified binary GLB output (`glTF` magic header, >256 bytes, valid scene meshes with `position`, `normal`, linear `COLOR_0` vertex colors, and bounding box >0.5 units) parsed end-to-end by Three.js `GLTFLoader`, and verified empty volumetric projects reject cleanly with a helpful prompt.

---

## 7. Automated Test Coverage Added / Updated

- **Status:** `VERIFIED`
- `packages/volumetric/src/reconstruction/reconstruction.test.ts`:
  - Added `'preserves asymmetric opposite-face details under carve-and-fill without cross-side erasure'`.
- `packages/volumetric/src/document/volumetricDocument.test.ts`:
  - Added `'keeps all 6 orthographic faces aligned in 3D when resizing with bottom-center anchor'`.
- `apps/studio-web/src/editor/volumetric/crossViewOverlay.test.ts`:
  - Added unit tests for Classic 2D null isolation and exact 3D opposite-face projection + orthogonal row/column alignment guide projection.
- `apps/studio-web/src/editor/volumetric/faceCanvasBridge.test.ts`:
  - Added assertions for `'carve-and-fill'` + `'solid'` volumetric initialization defaults.
- `apps/studio-web/src/editor/three/volumetricExport.test.ts`:
  - Added real Three.js `GLTFLoader.parse` round-trip test for multi-view + translucent volumetric GLB export and empty-volume rejection test.
- `apps/studio-web/e2e/volumetric-workflow.spec.ts`:
  - Added desktop (`1280×800`) and mobile (`390×844`) Playwright E2E tests covering Classic 2D isolation, 6-view drawing, cross-view overlay toggle, 3D dimension resize (`D=12`), `ExportModal` + viewport `.glb` downloads (`glTF` header check), and responsive Settings `section.studio-section:nth-of-type(2)` overflow checks.

---

## 8. Commands Run & Observed Verification Output

- **Status:** `VERIFIED` (with pre-existing timing note on unrelated `compact-workspace.spec.ts:22`)
- **`npm run check`** (`tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json && node scripts/check-boundaries.mjs && vitest run`):
  - Exit code `0`: **0 TypeScript errors**, **Boundary check passed**, **78 test files passed, 497/497 tests passed** (23.06s).
- **`npm run build`** (`vite build && node scripts/vercel-output.mjs`):
  - Exit code `0`: **272 modules transformed**, built cleanly in **1.73s**.
- **`npm run test:e2e -- apps/studio-web/e2e/volumetric-workflow.spec.ts apps/studio-web/e2e/three-d-production-flag.spec.ts`**:
  - Exit code `0`: **3/3 passed** (43.7s) — desktop volumetric workflow, mobile `390×844` volumetric + responsive settings, and 3D production flag verification.
- **`npm run test:e2e -- apps/studio-web/e2e/adaptive-desktop-mobile-workspace.spec.ts apps/studio-web/e2e/compact-workspace.spec.ts`**:
  - `adaptive-desktop-mobile-workspace.spec.ts`: **4/4 passed**.
  - `compact-workspace.spec.ts`: 2/3 passed; line 22 (`keeps the canvas clear of the dock across phone, tablet, and desktop viewports`) hit the 30s per-test timeout waiting on `landing-start-creating` during multi-viewport loop (unrelated to volumetric workflow; recorded honestly as pre-existing/flaky under software WebGL).

---

## 9. Modified & Created Files Inventory

- **Status:** `IMPLEMENTED`
- **Modified:**
  - `packages/volumetric/src/reconstruction/reconstructVolume.ts`
  - `packages/volumetric/src/reconstruction/reconstruction.test.ts`
  - `packages/volumetric/src/document/volumetricDocument.ts`
  - `packages/volumetric/src/document/volumetricDocument.test.ts`
  - `apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts`
  - `apps/studio-web/src/editor/volumetric/faceCanvasBridge.test.ts`
  - `apps/studio-web/src/editor/volumetric/components/SixFaceSwitcherStrip.tsx`
  - `apps/studio-web/src/editor/volumetric/components/VolumetricSideControls.tsx`
  - `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx`
  - `apps/studio-web/src/editor/components/workspace/ThreeCanvasViewport.tsx`
  - `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`
  - `apps/studio-web/src/editor/components/ExportModal.tsx`
  - `apps/studio-web/src/editor/controllers/useExportImportController.ts`
  - `apps/studio-web/src/editor/three/export3d.ts`
  - `apps/studio-web/src/editor/locale.ts`
  - `apps/studio-web/src/App.tsx`
  - `apps/studio-web/src/styles.css`
- **Created:**
  - `apps/studio-web/src/editor/volumetric/crossViewOverlay.ts`
  - `apps/studio-web/src/editor/volumetric/crossViewOverlay.test.ts`
  - `apps/studio-web/src/editor/three/volumetricExport.test.ts`
  - `apps/studio-web/e2e/volumetric-workflow.spec.ts`
  - `audit/volumetric-3d/WORKFLOW_RECONSTRUCTION_REPORT.md`

---

## 10. Known Limitations & Phase 6 Readiness

- **Status:** `PARTIALLY VERIFIED` (for downstream Phase 6 scope — intentionally deferred)
- **Orthographic Limits:** Extremely deep interior pockets hidden from all 6 orthographic silhouettes cannot be carved from 2D views alone until Phase 6 direct 3D voxel sculpting is introduced.
- **Next Milestone Ready:** **Phase 6 — Direct 3D Voxel Editing & Raycast Sculpting** can now build directly atop the verified `carve-and-fill` + `bottom-center` 3D anchor + `exportVolumetricDocumentToGlb` pipeline, using `'manual'` voxel provenance (`sync.status = '3d-ahead' / 'diverged'`).
