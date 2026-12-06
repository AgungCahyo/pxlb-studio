# PXLB Studio — Phase 3 Completion Report: Deterministic Volumetric Reconstruction Engine

**Status:** Phase 3 Complete & Verified  
**Pipeline Stage:** Layer 2 (`@pxlb/volumetric/voxel` + `@pxlb/volumetric/reconstruction`)  
**Next Stage:** Phase 4 — 3D Surface Coloring, Face Culling & Greedy Meshing (awaiting review/approval)

---

## 1. Summary of Deliverables

Phase 3 delivers the Three.js-free, browser-free volumetric voxel grid abstraction (`MutableVoxelVolume` + `16³` chunk adapters) and the deterministic six-axis orthographic reconstruction engine (`reconstructVoxelVolume`, `reconstructVolumetricProject`, `reconstructDocumentVolumetric`).

### A. Voxel Volume & Copy-on-Write Chunk Adapters (`packages/volumetric/src/voxel/voxelVolume.ts`)

- Implemented `MutableVoxelVolume` backed by flat typed arrays (`Uint8ClampedArray` straight-alpha RGBA + `Uint8Array` origin codes) for `O(1)` voxel queries during reconstruction, carving, BFS flood fill, and upcoming greedy meshing.
- Implemented bidirectional `16 × 16 × 16` chunk conversion (`toChunks` / `toVoxelModel` / `fromVoxelModel`), plus single-voxel copy-on-write helpers (`readVoxelFromModel`, `writeVoxelToModel`) preserving structural sharing across unmodified chunks for PXLB's 32-step undo/redo history.
- Uniform solid chunks automatically collapse to `uniformVoxel` metadata (zero byte arrays), and empty chunks are pruned.

### B. Deterministic Six-Axis Reconstruction (`packages/volumetric/src/reconstruction/reconstructVolume.ts`)

1. **Face Resolution & Incomplete / Mirrored Views (`resolveEffectiveFaces`)**:
   - Resolves both `'rgba8'` (straight `[R, G, B, A]`) and `'indexed8'` (`palette` color lookup with index `0` treated as transparent).
   - Respects per-face `visible` toggles and `alphaThreshold` (`1..255`).
   - Synthesizes omitted opposite faces when `config.mirrorOmittedFaces` and `oppositeFace.mirrorOpposite` are enabled, using directional mirror alignment (`front ↔ back` & `right ↔ left` horizontally, `top ↔ bottom` vertically) via `mirrorPixelBuffer`.
   - Allows incomplete view sets (1–5 painted faces): axes with no active painted face remain unconstrained along that axis rather than collapsing the model to zero voxels.

2. **Two Reconstruction Modes (`'visual-hull'` & `'carve-and-fill'`)**:
   - `'visual-hull'`: Deterministic `O(W·H·D)` orthographic intersection across all active faces.
   - `'carve-and-fill'`: Visual hull followed by 6-connected exterior air flood-fill from bounding-box borders so enclosed voids and shell carving evaluate against true exterior air.

3. **Unoccluded Surface Color & Transparency Resolution**:
   - Computes per-face `firstHitDepth[u, v]` (the nearest voxel struck by each camera ray) so **unoccluded rays take strict priority over occluded rays**.
   - Supports all 4 conflict rules: `'nearest-surface'`, `'front-priority'`, `'priority-axis'`, and `'average-visible'`.
   - Preserves straight alpha (`alphaThreshold .. 254`) when `preserveTranslucent === true`, or forces opaque `255` when `preserveTranslucent === false`.

4. **Unknown Interior Voxel Handling**:
   - Supports `'hollow'` (outer 1-voxel shell only), `'shell'` (`shellThickness` layers from exterior air), and `'solid'` (6-neighbor BFS propagation assigning nearest exterior voxel RGB inward as `'filled'` voxels so later 3D carving reveals coherent interior colors).

5. **Document Integration (`reconstructVolumetricProject`, `reconstructDocumentVolumetric`)**:
   - Updates `voxelModel` and transitions `sync.status` to `'in-sync'`, validating via `assertValidDocument` without mutating or overwriting the 6 source 2D face buffers.

---

## 2. Documented Mathematical Limitations

As required in the architecture brief, simple six-axis visual hull intersection is **not** treated as a universally injective 3D reconstruction algorithm:

1. **Unobservable Interior Concavities:** Blind pockets/cavities blocked by opaque foreground geometry along all 6 orthographic rays remain filled in the visual hull (verified in unit tests; only through-holes visible from opposite rays carve cleanly).
2. **Ghost Intersections:** Disjoint features whose 2D silhouettes overlap along orthogonal axes can generate phantom intersection blocks.
3. **Under-Constrained Extrusions:** Omitting both faces of an axis pair produces an unbounded extrusion along that axis's bounding extent.

These limitations are intentionally addressed by Phase 6 (independent `voxelModel` state + 3D raycast carving/painting tools that preserve source 2D views).

---

## 3. Verification & Benchmark Results

All checks ran cleanly after the final edit:

- **`npm run check`** (exit code `0`):
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`: **0 errors**
  - `node scripts/check-boundaries.mjs`: **Boundary check passed** (zero `three`, `react`, or browser globals in `@pxlb/volumetric` or `@pxlb/document`)
  - `vitest run`: **72 passed (72 test files), 481 passed (481 tests)**
- **Targeted Phase 3 Tests** (`voxelVolume.test.ts`: 2 tests, `reconstruction.test.ts`: 5 tests, `reconstruction.perf.test.ts`: 1 test — **8/8 passed**):
  - Covers L-bracket 6-face accuracy, incomplete/mirrored views, unoccluded ray color conflict rules, translucency & alpha thresholding, `'hollow'` / `'shell'` / `'solid'` interior fills, documented cavity limits, `indexed8` end-to-end reconstruction, and `16³` chunk copy-on-write structural sharing.
- **Measured Single-Thread Reconstruction Benchmark (`reconstruction.perf.test.ts`)**:
  - `16³` (`4,096` voxels): **39.04 ms** (`1` chunk)
  - `32³` (`32,768` voxels): **140.75 ms** (`8` chunks)
  - `64³` (`262,144` voxels): **237.17 ms** (`56` chunks)
  - `128³` (`2,097,152` voxels): **618.92 ms** (`296` chunks)
- **`npm run build:web`** (exit code `0`):
  - Production Vite bundle built cleanly in **1.63s** (`262 modules transformed`).

---

## 4. Readiness for Phase 4

Phase 3 is verified and ready for **Phase 4 — Surface Coloring, Face Culling & True 3D Greedy Meshing**:
- 6-neighbor exterior face culling (respecting opaque vs translucent boundaries to prevent Z-fighting)
- True 2D-slice per-axis 3D greedy meshing (`packages/volumetric/src/meshing/`) outputting `IndexedBufferSnapshot` typed arrays
- Vertex-color (`COLOR_0` linear) and crisp nearest-filter palette-swatch UV mapping
- CCW triangle winding & normal validation + greedy-vs-naive triangle-reduction benchmarks.
