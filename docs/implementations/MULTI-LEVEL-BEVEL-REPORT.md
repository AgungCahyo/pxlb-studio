# PXLB Studio — Multi-Level Bevel System Implementation Report

**Document:** `docs/implementations/MULTI-LEVEL-BEVEL-REPORT.md`  
**Date:** 2026-12-02  
**Status:** VERIFIED  

---

## 1. Existing Implementation Audit (Before Enhancement)

Inspection of `apps/studio-web/src/editor/three/geometryBuilder.ts`, `settings.ts`, `ThreeCanvasViewport.tsx`, and `packages/document/src/types.ts` identified the following pre-upgrade limitations:

1. **Single Stepped Relief Only**: When `bevel: true`, 4-connected boundary pixels simply stepped down to a flat `0.31 * depthZ` tier (`tiers[idx] = 0`) while 8-connected interior pixels stayed at `0.5 * depthZ`. There were no multi-level bands, no slanted or curved bevel transitions, no width/depth controls, and no profile options.
2. **Voxel Mode Lacked Real Bevel Geometry**: In `voxels` mode, `bevel: true` only shrank each cube horizontally (`inset = voxelSize * 0.068`) with `12` flat box triangles per voxel.
3. **No Pixel vs. Smooth Shading Modes**: All faces shared only orthogonal axis-aligned normals with no crease-angle smoothing support or curve segmentation.
4. **Tight Material-Geometry Coupling**: Changing material finish (`matte` / `satin` / `gloss` / `metallic`) triggered full mesh reconstruction (`buildDocument3DModel`) instead of updating `MeshStandardMaterial` properties in place.

---

## 2. Implemented Architecture & Deliverables

### 2.1 Document Schema & Backward-Compatible Normalization
- **`packages/document/src/types.ts`**: Added pure TypeScript configuration types (`BevelMode`, `BevelProfile`, `BevelLevelPreset`, `BevelPreviewQuality`, `BevelTransitionShape`, `BevelCurvePoint`, `BevelLevelConfig`, `BevelSettings`) and optional `bevelSettings?: BevelSettings` on `Project3DSettings`, keeping `@pxlb/document` free of DOM/Three.js dependencies (`guard:boundaries` compliant).
- **`apps/studio-web/src/editor/three/settings.ts`**: Added `DEFAULT_BEVEL_SETTINGS`, `BEVEL_QUICK_PRESETS` (`crisp-pixel`, `stepped-coin`, `rounded-pill`, `coved-frame`, `triple-crown`), `CUSTOM_CURVE_TEMPLATES`, `buildLevelsForPreset`, and `normalizeBevelSettings`. Legacy documents carrying only `{ bevel: true }` without `bevelSettings` normalize cleanly during deserialization.

### 2.2 Multi-Level Bevel Geometry Engine
- **`apps/studio-web/src/editor/three/bevel.ts`**:
  - `compileBevelProfileSteps`: Compiles 1–6 bevel levels (`single`, `double`, `triple`, `custom`), applies transition easing (`linear`, `ease-in`, `ease-out`, `ease-in-out`, `step`) and profiles (`chamfer`, `rounded`, `concave`, `convex`, `custom`), clamps width safely on small/thin islands (`1×1`, `2×2`, `1px` lines), enforces non-inverting Z floor (`baseZFraction >= 0.10`), and caps subdivisions by preview quality unless `exportQuality` is set.
  - `computePixelLInfField`: $O(W \times H)$ 8-connected integer distance transform plus exact continuous half-grid ($2W+1 \times 2H+1$) Chebyshev ($L_\infty$) evaluation so neighboring pixel cells read identical shared boundary distances.
  - `emitBeveledPixelCell`: Partitions boundary-band pixel cells into 8 affine Union-Jack sub-triangles and slices exact geometric bevel steps (`[rLo, rHi]`) and vertical `step` risers with verified outward CCW winding (`pushTriangle`).
  - `emitBeveledVoxelCube`: Generates scale-invariant multi-level beveled voxel blocks in `voxels` mode when `bevelSettings` is enabled.
  - `applySmoothCreaseNormals`: Smooths bevel ring normals within a `~42°` crease threshold while isolating `90°` vertical silhouette skirts (`|nz| < 0.05`) and keeping per-pixel sRGB vertex colors strictly unblended.
- **`apps/studio-web/src/editor/three/geometryBuilder.ts`**:
  - Integrates the multi-level engine with flat-interior & outer-skirt greedy merging, separate translucent pass (`alpha < 250`), bounded immutable typed-array LRU cache (`MAX_SNAPSHOT_CACHE_ENTRIES = 28`), and `exportQuality: true` support.
  - Wired `exportQuality: true` in `export3d.ts`, `useExportImportController.ts`, and `useCommunityBridge.ts`.

### 2.3 Viewport UI, Localization, & Performance
- **`apps/studio-web/src/editor/components/workspace/ThreeCanvasViewport.tsx`** & **`styles.css`**:
  - Added fast in-place material updates (`roughness`, `metalness`, `wireframe`) decoupled from debounced (`36ms`) geometry rebuilds.
  - Added Multi-Level Bevel controls (`Pixel`/`Smooth`, `Single`/`Double`/`Triple`/`Custom`, `Chamfer`/`Rounded`/`Concave`/`Convex`/`Custom`, `Width`, `Depth`, `Segments`, `Quality`) plus collapsible **Bevel+** drawer with 5 quick presets, 1–6 level editors, and an interactive SVG Custom Profile curve editor.
- **All 14 Locales (`apps/studio-web/src/editor/locales/extra*.ts`)**: Translated 42 new `three.bevel*` keys and verified exact variable interpolation via `locale.test.ts`.

---

## 3. Verification Results

- **Static & Unit Checks (`npm run check`)**:
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`: Passed.
  - `npm run guard:boundaries`: Passed.
  - `vitest run` across all workspaces (including 14 tests in `geometryBuilder.test.ts` and 7 tests in `locale.test.ts`): Passed.
- **Playwright E2E & WebGL Render Verification (`editor.spec.ts`)**:
  - `DUAL-2D3D-001` (2D drawing sync, greedy-mesh bevel off/on checks, GLB export): Passed.
  - `DUAL-2D3D-002` (6 artwork archetypes, layered/voxel modes, camera/grid/ortho, GLB verification): Passed.
  - `BEVEL-ML-001` (Single/Double/Triple/Custom progression, Chamfer/Rounded/Concave/Convex/Custom curve editor, Pixel vs Smooth modes, Voxels bevel, GLB export, 2D preservation): Passed, with captured WebGL screenshots visually inspected across modes, profiles, custom drawers, and voxel bevels.
