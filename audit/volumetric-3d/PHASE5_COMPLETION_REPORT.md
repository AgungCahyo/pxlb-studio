# PXLB Studio — Phase 5 Completion Report: Three.js Viewport Integration, Six-Face 2D Switcher & Responsive UX

**Status:** Phase 5 Complete & Verified  
**Pipeline Stage:** Layer 4 + Adaptive Workspace Integration (`apps/studio-web/src/editor/volumetric/*`, `ThreeCanvasViewport.tsx`, `App.tsx`, `styles.css`)  
**Next Stage:** Phase 6 — Direct 3D Voxel Editing & Raycast Sculpting Tools (awaiting review/approval)

---

## 1. Summary of Deliverables

Phase 5 integrates the six-view volumetric pipeline cleanly into PXLB Studio's existing desktop and mobile adaptive workspace while strictly preserving classic 2D project editing whenever `doc.volumetric` is absent.

### A. Classic 2D Isolation & Explicit State Bridge (`apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts`)

- **Zero Impact on Classic 2D**: When `doc.volumetric === undefined`, all existing canvas sizing, layers, timelines, tools, and UI panels render identically to before. Opt-in is available exclusively from inside the optional 3D workspace (`ThreeSidePanel` / `ThreeBottomBar`).
- **Surface Proxy Document**: `buildVolumetricFaceSurfaceDocument` and `buildVolumetricSurfaceSnapshot` map the active face (`front (+Z)`, `back (-Z)` at `W × H`; `right (+X)`, `left (-X)` at `D × H`; `top (+Y)`, `bottom (-Y)` at `W × D`) into a synthetic 2-layer document (`__vol_backdrop` hidden/locked at `rootLayerIds[0]` + editable `__vol_face_<id>` layer) so palette index `0` remains transparent and every classic 2D tool (pencil, eraser, bucket fill, line/curve, shapes, selection, eyedropper, liquify, flip/rotate, outline, color replace) edits the active orthographic face natively.
- **Divergence-Safe 2D ↔ 3D Synchronization**:
  - `enableVolumetricModeOnDocument` seeds `front` from the active foreground artwork (automatically excluding untouched uniform paper base layers) without mutating classic 2D layers or frames, and runs initial volumetric reconstruction.
  - `applySurfaceEditToVolumetricDocument` commits surface edits back to `doc.volumetric.faces[faceId]`. When `hasManual3DEdits` is `false`, 3D reconstruction updates live; when `hasManual3DEdits` is `true`, manual 3D voxel edits are strictly preserved and `sync.status` transitions to `'diverged'` until the user triggers an explicit **Reconstruct 3D** action.
  - `disableVolumetricModeOnDocument` detaches `volumetric` cleanly while retaining classic 2D layers and frames.

### B. Six-Face Orthographic Switcher & Volumetric Side Controls

- **`SixFaceSwitcherStrip.tsx`**: Renders the six orthographic face tabs (`Front +Z · W×H`, `Back -Z · W×H`, `Right +X · D×H`, `Left -X · D×H`, `Top +Y · W×D`, `Bottom -Y · W×D`) alongside per-face **Visible** and **Mirror Opposite** toggles, an explicit **Reconstruct 3D** action when `sync.status` is `'2d-ahead'` or `'diverged'`, and a mobile `3D View ↔ 2D Faces` toggle.
- **`VolumetricSideControls.tsx`**: Provides `W × H × D` `NumericInput` dimension controls (synchronizing coupled face resolutions), algorithm selector (`visual-hull` / `carve-and-fill`), interior fill mode (`hollow` / `solid` / `shell` + shell thickness slider), color priority selector, `mirrorOmittedFaces` & `preserveTranslucent` toggles, synchronization readout, explicit **Reconstruct 3D**, and **Exit Volumetric Mode** controls.
- **`locale.ts`**: Added complete `vol.*` message keys across all 14 Studio localization catalogs (`VOLUMETRIC_EN` merged into `ALL_EN` and `CATALOGS`).

### C. Three.js Volumetric Viewport Integration (`ThreeCanvasViewport.tsx`, `ThreeSidePanel.tsx`, `ThreeBottomBar.tsx`)

- **Greedy Mesh Stage Rendering**: Branches geometry assembly when `doc.volumetric` is present to call `meshVoxelModelGreedy` + `buildThreeGroupFromDualPass` and dispose GPU resources cleanly via `disposeVolumetricThreeGroup`.
- **Interactive Viewport Controls**: Added 6-direction camera presets (`hero`, `front`, `back`, `right`, `left`, `top`, `bottom`), perspective/orthographic camera toggle, grid + toggleable `THREE.AxesHelper(2.6)` (`three-axes-toggle`), model visibility toggle (`three-model-visible-toggle`), 90° Y-axis model rotation (`three-rotate-model-btn`), pointer raycast face selection (`rayNormalToVolumetricFaceId`), and volumetric `.glb` export fallback (`-volumetric.glb`).

### D. Main Workspace & Responsive Desktop/Mobile Wiring (`App.tsx`, `useLayerController.ts`, `styles.css`)

- Wired `surfaceSnapshot` / `surfaceDocument` / `commitSurfaceDocument` for canvas interaction, previews, overlays, cel flip/rotate/outline/color-replace, and undo/redo history while keeping project storage, gallery, and community publishing bound to `documentModel`.
- Positioned desktop `.vol-face-strip` cleanly above `.viewport` / `.three-preview-pane` (supporting left-handed mode, collapsed context rails, and No-UI mode) and mounted `.vol-face-strip.is-mobile` inside `.mobile-top-region` with horizontal-scrollable tabs, dynamic `ResizeObserver` inset updates, and `>= 44px` mobile touch targets.

---

## 2. Verification Results

All checks passed cleanly after the final Phase 5 edits:

- **Targeted Phase 5 Unit Tests** (`npx vitest run apps/studio-web/src/editor/volumetric/faceCanvasBridge.test.ts`):
  - **1 test file passed, 4/4 tests passed** (`47 ms` test execution, `1.04s` total):
    1. Classic 2D isolation, untouched paper-base exclusion on `front` seed, and clean detach back to 2D.
    2. Exact `W×H` (`10×12`), `D×H` (`9×12`), and `W×D` (`10×9`) synthetic surface resolution mapping and non-base transparent editable face layers.
    3. Auto-reconstruction when clean vs. strict manual 3D voxel preservation + `'diverged'` sync tracking after subsequent 2D face edits.
    4. World-space raycast normal-to-face mapping across all 6 orthographic axes and face ID validation.
- **`npm run check`** (exit code `0`):
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`: **0 errors**.
  - `node scripts/check-boundaries.mjs`: **Boundary check passed**.
  - `vitest run`: **76 test files passed, 491/491 tests passed** (`18.33s`).
- **`npm run build:web`** (exit code `0`):
  - **271 modules transformed**, built cleanly in **1.60s**.
- **Applet Build & Lint**: Both `compile_applet` and `lint_applet` succeeded with zero warnings/errors.

---

## 3. Readiness for Phase 6

Phase 5 is verified and ready for **Phase 6 — Direct 3D Voxel Editing & Raycast Sculpting Tools**:
- Implement raycast 3D voxel picking (hit voxel vs. adjacent empty air voxel via surface normal).
- Add 3D editing tools (Voxel Add, Voxel Erase, Voxel Paint, Voxel Eyedropper) inside `ThreeCanvasViewport` / `@pxlb/volumetric` editing transactions with full undo/redo snapshots.
- Mark manually sculpted voxels with `'manual'` provenance so `hasManual3DEdits` and `'3d-ahead'` / `'diverged'` states drive live sculpting and explicit re-sync workflows.
