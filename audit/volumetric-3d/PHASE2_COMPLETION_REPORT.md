# PXLB Studio — Phase 2 Completion Report: Six-View Document & Coordinate Foundation

**Status:** Phase 2 Complete & Verified  
**Pipeline Stage:** Document Format (`@pxlb/document` + `@pxlb/volumetric`), Coordinate Math, JSON/Binary `.px` Serialization, and Backward Compatibility  
**Next Stage:** Phase 3 — Volumetric Reconstruction Engine (awaiting review/approval)

---

## 1. Summary of Deliverables

Phase 2 establishes the pure TypeScript data model, coordinate system, document lifecycle, and serialization codecs for the six-view volumetric pipeline (`6-Face 2D Drawing -> Volumetric 3D Reconstruction -> Multi-View Editing -> GLB Export`), without altering any classic 2D canvas behavior or importing Three.js/DOM APIs inside domain packages.

### A. Canonical Volumetric Schema & Validation (`@pxlb/document`)

- Added `packages/document/src/volumetric.ts` and exported it via `packages/document/src/index.ts`.
- Added optional `readonly volumetric?: VolumetricProjectData` to `ProjectDocument` in `packages/document/src/types.ts` (preserving `projectVersion = 1` and full compatibility for 2D projects where `volumetric === undefined`).
- Exported `createImmutablePixelBytes` in `packages/document/src/pixel-buffer.ts` for defensive-copied immutable chunk buffers (`PixelBytes`).
- Integrated `validateVolumetricProjectData(doc)` into `packages/document/src/validation.ts`, enforcing:
  - Integer dimensions `(W, H, D)` within `MIN_VOLUMETRIC_SIZE (8) .. MAX_VOLUMETRIC_SIZE (256)` (`MIN_VOLUMETRIC_SIZE = MIN_CANVAS_SIZE`).
  - All 6 orthographic faces (`front`, `back`, `right`, `left`, `top`, `bottom`) present with exact coupled face resolutions (`W×H`, `D×H`, `W×D`), matching `doc.colorMode` (`rgba8` or `indexed8`), matching `paletteId`, and valid palette indices (`< doc.palette.colors.length`).
  - Explicit straight-alpha `[R, G, B, A]` chunk storage (`16 × 16 × 16` sparse/uniform `VoxelChunk` with per-voxel origin codes `0=empty`, `1=reconstructed`, `2=manual`, `3=filled`).
  - Explicit synchronization state (`clean-empty | in-sync | 2d-ahead | 3d-ahead | diverged`) and reconstruction settings.

### B. `@pxlb/volumetric` Package & Six-View Coordinate Engine

Created workspace package `packages/volumetric/` (`@pxlb/volumetric`) with Three.js-free, browser-free TypeScript:

1. **Coordinate Math (`packages/volumetric/src/coordinates/faceProjection.ts`)**:
   - Exact bijective orthographic projections `voxelToFaceCoord` and `faceCoordToVoxel` for `+Y` up, `+X` right, `+Z` front camera, with canvas `u` left-to-right and `v` top-to-bottom:
     - `front (+Z, W×H)`: `u = vx`, `v = H - 1 - vy`, `d = D - 1 - vz`
     - `back (-Z, W×H)`: `u = W - 1 - vx`, `v = H - 1 - vy`, `d = vz`
     - `right (+X, D×H)`: `u = D - 1 - vz`, `v = H - 1 - vy`, `d = W - 1 - vx`
     - `left (-X, D×H)`: `u = vz`, `v = H - 1 - vy`, `d = vx`
     - `top (+Y, W×D)`: `u = vx`, `v = vz`, `d = H - 1 - vy`
     - `bottom (-Y, W×D)`: `u = vx`, `v = D - 1 - vz`, `d = vy`
   - World-space bounds/center/picking (`voxelToWorldBounds`, `voxelToWorldCenter`, `worldToVoxelCoord`) supporting arbitrary positive `voxelScale`.
   - Orthonormal `getFaceAxisBasis`, opposite-face alignment (`getOppositeFaceId`, `getOppositeFaceMirrorAxis`), and `mirrorFacePixelCoord` / `mirrorPixelBuffer`.

2. **Six-View Document Lifecycle (`packages/volumetric/src/document/volumetricDocument.ts`)**:
   - Deterministic 64-bit buffer/source hashing (`computePixelBufferHash`, `computeVolumetricSourceDigest`).
   - Constructors & updaters (`createDefaultVolumetricProjectData`, `updateVolumetricFaceBuffer`, `updateVolumetricFaceMetadata`, `updateVolumetricReconstructionConfig`, `attachVolumetricToDocument`, `detachVolumetricFromDocument`).
   - Dimension-coupled resizing (`resizeVolumetricDimensions`): resizing `width` updates only `front/back/top/bottom`, `height` updates only `front/back/right/left`, `depth` updates only `right/left/top/bottom`, while cropping out-of-bounds chunks cleanly.
   - Explicit 2D/3D sync & divergence tracking (`computeVolumetricSyncState`) ensuring 2D face edits transition `in-sync -> 2d-ahead` or `3d-ahead -> diverged` without overwriting manual 3D voxels.

3. **JSON & Binary `.px` Serialization (`packages/volumetric/src/serialization/`)**:
   - `volumetricJson.ts`: pure RFC 4648 base64 codec + `serializeVolumetricProjectData` / `deserializeVolumetricProjectData` for JSON project files and gallery storage.
   - `volumetricBinary.ts`: compact little-endian `DataView` binary codec (`encodeVolumetricBinary` / `decodeVolumetricBinary`) with `PXVL` magic header and adaptive chunk encoding (`mode=0` uniform 5-byte payload, `mode=1` sparse indexed payload `[u16 idx, r, g, b, a, origin]`, `mode=2` dense raw payload).

### C. Studio Persistence, `.px` Binary Integration & Guardrails

- Updated `apps/studio-web/src/editor/persistence.ts` (`serializeDocument` / `deserializeDocument`) to serialize/deserialize `doc.volumetric` when present and omit it for pure 2D projects.
- Updated `apps/studio-web/src/editor/pxFormat.ts` (`encodePxBinary` / `decodePxBinary`) to write/read an optional RFC 1950 zlib-compressed `PXVL` extension chunk when `doc.volumetric` is defined, rebinding `indexed8` face `paletteId` on decode.
- Updated `vitest.config.ts`, `apps/studio-web/package.json`, `bun.lock` (`bun install`), and `scripts/check-boundaries.mjs` (enforcing zero `three`/`react`/browser global imports in `@pxlb/volumetric`).

---

## 2. Verification Results

All checks ran cleanly after the final edit:

- **`npm run check`** (exit code `0`):
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`: **0 errors**
  - `node scripts/check-boundaries.mjs`: **Boundary check passed**
  - `vitest run`: **69 passed (69 test files), 473 passed (473 tests)**
- **Targeted Phase 2 Suite** (`npx vitest run ...`, exit code `0`):
  - `packages/volumetric/src/coordinates/coordinates.test.ts`: **8 passed** (exhaustive `(12×20×8)` bijection, corner seam continuity, opposite-face mirroring, `rgba8`/`indexed8` mirror identity, world transforms, orthonormal basis, bounds errors)
  - `packages/volumetric/src/document/volumetricDocument.test.ts`: **5 passed** (2D backward compatibility, `rgba8`/`indexed8` validation, validation error codes, coupled axis resizing, divergence tracking)
  - `packages/volumetric/src/serialization/serialization.test.ts`: **3 passed** (JSON round-trip, `PXVL` binary round-trip across sparse/dense/uniform chunks + `indexed8`, malformed input resilience)
  - `apps/studio-web/src/editor/volumetricPersistence.test.ts`: **2 passed** (classic 2D JSON/`.px` invariance, full `ProjectDocument` JSON and `.px` round-trips for `rgba8` & `indexed8`)
- **`npm run build:web`** (exit code `0`):
  - Production Vite build succeeded in **1.58s** (`260 modules transformed`).

---

## 3. Readiness for Phase 3

With the six-view document format, coordinate bijection, and persistence/binary round-trips verified, **Phase 3 (Volumetric Reconstruction Engine)** can build directly on `@pxlb/volumetric`:
- Visual hull intersection (`visual-hull`) and ray-carve/interior-fill (`carve-and-fill`) generators
- Configurable omitted-face mirroring (`mirrorOpposite` / `mirrorOmittedFaces`)
- Deterministic surface color conflict resolution (`nearest-surface`, `average-visible`, `priority-axis`, `front-priority`) and interior fill modes (`hollow`, `shell`, `solid`)
- Algorithmic limitation documentation & reconstruction unit/benchmark tests.
