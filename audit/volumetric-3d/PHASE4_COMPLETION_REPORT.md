# PXLB Studio — Phase 4 Completion Report: 3D Surface Coloring, Face Culling & Greedy Meshing

**Status:** Phase 4 Complete & Verified  
**Pipeline Stage:** Layer 3 (`@pxlb/volumetric/meshing` + `@pxlb/studio-web/editor/volumetric/volumetricMeshAdapter`)  
**Next Stage:** Phase 5 — Three.js Viewport Integration & 6-Face Orthographic Switcher (awaiting review/approval)

---

## 1. Summary of Deliverables

Phase 4 delivers the pure Three.js-free volumetric meshing subsystem in `@pxlb/volumetric` (ordinary 6-neighbor culled baseline + true 2D-slice 3D greedy mesher, dual opaque/translucent passes, sRGB-to-linear vertex coloring, and crisp padded palette-swatch UV generation) alongside a lazily consumable Three.js adapter in `@pxlb/studio-web`.

### A. Meshing Contracts & Color Utilities (`packages/volumetric/src/meshing/types.ts`, `colorSpace.ts`)

- Defined `VolumetricMeshSnapshot` typed arrays (`positions`, `normals`, `uvs`, `colors`, auto-selected `Uint16Array | Uint32Array` `indices`), `PaletteTextureData`, `DualPassMeshResult`, and `ChunkedMeshResult`.
- Implemented exact Three.js-matching `srgbChannelToLinear` / `srgbBytesToLinearRgb` transforms and packed RGBA key helpers (`packRgbaKey`, `unpackRgbaKey`).
- Implemented `buildPaletteSwatchTexture`: packs unique visible RGB colors into a top-down `3 × 3` padded texel grid (`flipY = false`) with UVs pointing strictly to each swatch's center texel so greedy-merged quads never bleed across neighboring colors and preserve 100% of quad merging.

### B. Shared Quad Emitter, Winding & Anti-Z-Fighting Culling (`packages/volumetric/src/meshing/meshBuilder.ts`)

- Implemented `MeshPassBuilder` emitting strictly verified counter-clockwise (CCW) quads with outward unit normals along all 6 cardinal directions (`+X`, `-X`, `+Y`, `-Y`, `+Z`, `-Z`), supporting both `'vertex'` (linear RGB/RGBA `COLOR_0`) and `'palette-texture'` (white vertex factor + swatch UV) modes, and `'center'` or grounded `'bottom-center'` pivots.
- Implemented `resolveVisibleFaceKey`:
  - Opaque voxels (`a = 255`) emit faces toward any non-opaque neighbor (`bA < 255`).
  - Translucent voxels (`1 ≤ a ≤ 254`) emit faces only toward empty space (`bA === 0`) or a different translucent color (`bKey !== aKey`), suppressing co-planar translucent back-faces adjacent to opaque neighbors to prevent Z-fighting.

### C. Baseline Culled Mesher & True 3D Greedy Mesher (`culledMesher.ts`, `greedyMesher.ts`)

- **`meshVoxelVolumeCulled`** (`culledMesher.ts`): Ordinary 6-neighbor face-culled mesher (1 quad per visible voxel face) used as the verified correctness and triangle-reduction baseline.
- **`meshVoxelVolumeGreedy` / `meshVoxelModelGreedy`** (`greedyMesher.ts`): Sweeps 2D visibility slices along all 6 face orientations, merges maximal rectangular runs of identical color/opacity keys in opaque and translucent passes independently, and supports chunk-level greedy meshing (`meshVoxelModelChunkGreedy`, `meshVoxelModelChunksGreedy`) with 1-voxel cross-chunk seam culling and shared palette textures.

### D. Three.js Mesh Adapter (`apps/studio-web/src/editor/volumetric/volumetricMeshAdapter.ts`)

- Bridges `VolumetricMeshSnapshot`, `DualPassMeshResult`, and `ChunkedMeshResult` into `THREE.BufferGeometry`, `THREE.DataTexture` (`NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace`, `flipY = false`), dual-pass `THREE.MeshStandardMaterial` (`transparent: true`, `depthWrite: false`, `renderOrder = 1` for translucent), and `disposeVolumetricThreeGroup` for clean GPU resource cleanup without violating `@pxlb/volumetric` boundary isolation.

---

## 2. Verification & Benchmark Results

All checks ran cleanly after the final Phase 4 implementation:

- **Targeted Phase 4 Unit & Adapter Tests** (`vitest run`, **3 files, 6/6 tests passed**):
  - `packages/volumetric/src/meshing/meshing.test.ts` (**4/4 passed**):
    - Verified a solid `4×4×4` uniform cube compresses from `96` culled quads (`192` triangles) to exact `6` greedy quads (`12` triangles) with verified CCW winding and outward unit normals.
    - Verified opaque-adjacent translucent voxels suppress co-planar back-faces (zero Z-fighting).
    - Verified `'palette-texture'` mode preserves identical quad counts as `'vertex'` mode while sampling exact swatch center RGB colors.
    - Verified `16³` chunked greedy meshing culls cross-chunk seam faces cleanly and `'bottom-center'` pivot grounds `minY >= 0`.
  - `apps/studio-web/src/editor/volumetric/volumetricMeshAdapter.test.ts` (**1/1 passed**):
    - Verified `DataTexture` crisp settings (`NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace`, `flipY = false`), dual-pass opaque/translucent mesh groups, chunked group construction, and GPU disposal.
  - `packages/volumetric/src/meshing/meshing.perf.test.ts` (**1/1 passed**):
    - Confirmed worst-case `16³` 3D checkerboard matches culled triangle count cleanly (`greedy == culled`) and measured blocky character proxy compression across `16³ .. 128³`:

| Volume Size | Culled Triangles | Greedy Triangles | Triangle Reduction | Culled Time | Greedy Time |
|---|---:|---:|---:|---:|---:|
| `16³` | 1,728 | 36 | **97.92%** | 17.38 ms | 32.61 ms |
| `32³` | 6,912 | 36 | **99.48%** | 42.67 ms | 104.22 ms |
| `64³` | 27,648 | 36 | **99.87%** | 74.63 ms | 211.49 ms |
| `128³` | 110,592 | 36 | **99.97%** | 408.50 ms | 1,300.61 ms |

- **`npm run check`** (exit code `0`):
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`: **0 errors**
  - `node scripts/check-boundaries.mjs`: **Boundary check passed** (zero `three`, `react`, or browser globals in `@pxlb/volumetric` or `@pxlb/document`)
  - `vitest run`: **75 passed (75 test files), 487 passed (487 tests)**
- **`npm run build:web`** (exit code `0`):
  - Production Vite bundle built cleanly in **1.57s** (`267 modules transformed`).

---

## 3. Readiness for Phase 5

Phase 4 is verified and ready for **Phase 5 — Three.js Viewport Integration & Six-Face 2D Switcher**:
- Mount the volumetric Three.js mesh group inside `ThreeCanvasViewport` when `doc.volumetric` is active (while leaving classic 2D projects unchanged).
- Integrate orbit/pan/zoom, orthographic/perspective camera toggle, grid/axis helpers, model rotation/visibility, and face selection.
- Add a clean 6-face orthographic canvas switcher (`+Z, -Z, +X, -X, +Y, -Y`) in 2D/split/mobile workspace modes without cluttering default 2D editing.
