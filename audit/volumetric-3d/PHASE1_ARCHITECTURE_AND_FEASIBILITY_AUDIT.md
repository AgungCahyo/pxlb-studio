# PXLB Studio — Phase 1: Six-View Volumetric 3D Pipeline Architecture & Feasibility Audit

**Status:** Phase 1 Audit Complete (Read-Only Analysis — Zero Application Code Modified)  
**Target Pipeline:** `6-Face 2D Drawing → Volumetric 3D Reconstruction → Multi-View Editing → GLB Export`  
**Scope:** Architecture inspection, feasibility analysis, coordinate specification, data model design, synchronization & undo/redo rules, meshing/export strategy, mobile UX, performance/benchmark plan, phased roadmap, risk register, and test plan.

---

## Executive Summary

PXLB Studio already possesses a mature, modular React/TypeScript monorepo (`@pxlb/document`, `@pxlb/engine`, `@pxlb/studio-web`) with an experimental-capable procedural 3D subsystem (`apps/studio-web/src/editor/three/*`), Web Worker mesh generation, `GLTFExporter` binary `.glb` export, an adaptive workspace layout (`'2d' | '3d' | 'split'`), and a feature flag (`NEXT_PUBLIC_PXLB_3D_ENABLED`).

However, the current 3D implementation is **single-canvas procedural extrusion/inflation/lathe/part-decomposition**, not a true volumetric voxel pipeline:
- Its `'voxels'` generator (`apps/studio-web/src/editor/three/snapshotBuilder.ts`) only builds 1-pixel-deep micro-cubes on a 2D image grid without a true `(W × H × D)` 3D occupancy grid or 3D greedy meshing.
- Its character/layer multi-view support (`sideSourceLayerId`, `backSourceLayerId`) is heuristic and bound to 2D layers rather than six orthographic face canvases (`+Z, -Z, +X, -X, +Y, -Y`).
- It has no persistent volumetric model state, no 3D raycast voxel editing, and no divergence tracking between 2D sources and 3D edits.

Integrating the six-view volumetric pipeline is **highly feasible** without disrupting the classic 2D editor, provided that:
1. **Pure volumetric domain logic** (`@pxlb/volumetric`) stays strictly Three.js-free and browser-free to honor the repository's boundary guardrails (`scripts/check-boundaries.mjs`), while Three.js mesh assembly, viewport rendering, and `GLTFExporter` remain lazily loaded in `apps/studio-web`.
2. **`ProjectDocument.volumetric`** is added strictly as an **optional, versioned** field (`projectVersion` remains `1`) with compact immutable/shared chunk storage so existing 2D projects, history snapshots (`MAX_HISTORY_STEPS = 32`), IndexedDB, and the 1.5 MB `localStorage` mirror remain fast and unaffected.

---

## 1. Current 3D Architecture Assessment

### 1.1 Workspace & Package Structure

Inspected from root `package.json`, `scripts/check-boundaries.mjs`, and directory listings:

| Workspace / Directory | Role | Enforced Boundary Constraints (`scripts/check-boundaries.mjs`) |
|---|---|---|
| `packages/document` (`@pxlb/document`) | Immutable `ProjectDocument`, `PixelBuffer`, palette, validation, layer/frame mutations | **Must NOT** import `@pxlb/engine`, `@pxlb/studio-web`, `react`, `react-dom`, `firebase`, `three`, or browser globals (`window`, `localStorage`, `indexedDB`). |
| `packages/engine` (`@pxlb/engine`) | Pure pixel math, `rgba8`/`indexed8` buffers, `transparency.ts`, region ops, color conversion | **Must NOT** import `@pxlb/studio-web`, `react`, `react-dom`, `firebase`, `three`, or browser globals. |
| `apps/studio-web` (`@pxlb/studio-web`) | Studio UI, controllers, persistence (`localStorage`/IndexedDB/`.px`), 2D canvas, 3D subsystem | **Must NOT** import from `pixquare-reference`, `/app/`, or `/public/assets`. |

### 1.2 Existing 3D Subsystem Inventory (`apps/studio-web/src/editor/three/`)

| Module | Current Responsibility | Key Observations & Gaps |
|---|---|---|
| `settings.ts` | Defines `DEFAULT_3D_SETTINGS`, normalization, finish presets (`matte`/`satin`/`gloss`/`metallic`), layer role normalization (`part`/`surface-detail`/`exclude`), `CharacterReconstructionConfig` | Coupled to `Project3DSettings` (`packages/document/src/types.ts`). Supports `mode` (`extruded`/`layered`/`voxels`) and `generator` (`extruded`/`inflate`/`lathe`/`voxels`/`layered`). |
| `snapshotBuilder.ts` | Generates `IndexedBufferSnapshot` typed arrays (positions, normals, colors, UVs, indices) for opaque & translucent passes; contains LRU cache (`snapshotLruCache`) | **Gap:** `'extruded'` does 2D rectangular greedy meshing (`emitGreedyFaces`) on front/back faces + 1D edge spans (`emitVerticalSideSpan`/`emitHorizontalSideSpan`), NOT 3D volume greedy meshing. `'voxels'` emits unculled beveled/individual micro-cubes (`64 * 12 = 768` triangles for 64 pixels in `geometryBuilder.test.ts`). Imports `three` solely for `THREE.Color` & `snapshotToGeometry`. |
| `bevel.ts` | Computes L-infinity distance field (`computePixelLInfField`), compiles multi-level bevel profiles, builds beveled geometry, applies crease-angle smooth normals (`applySmoothCreaseNormals`), defines transferable `IndexedBufferSnapshot` | Clean typed-array geometry interface (`positions`, `normals`, `colors`, `uvs`, `indices`, `transparent`). Imports `three` only for `THREE.Color`. |
| `inflate.ts` | Exact linear-time Felzenszwalb-Huttenlocher L2 Euclidean Distance Transform (`computeEuclideanDistanceField`), height curves (`sphere`/`dome`/`pillow`), 8-connected components | Completely free of DOM dependencies (only imports `srgbToLinear` and `IndexedBufferSnapshot`). Directly applicable to future Phase 8 Profile Inflation. |
| `lathe.ts` | 360-degree profile revolution (`buildLatheGeometrySnapshot`) | Specific to symmetrical lathe objects. |
| `characterAnalysis.ts` & `characterBuilder.ts` | Heuristic sprite anatomy detection + segmented 3D character assembly (`Hat`, `Head`, `Eyes`, `Nose`, `Mustache`, `Torso`, `Arms`, `Legs`, `Shoes`) with optional `sideSourceLayerId`/`backSourceLayerId` | Reconstructs from 1 front sprite (+ optional layer IDs), not a six-view voxel grid. |
| `geometryBuilder.ts` | Orchestrates visible layer extraction, builds `THREE.Group`, `createPixelAtlasTexture` (2px gutter, `NearestFilter`, headless `DataTexture` fallback), `disposeObject3D`, `inspectModelGeometryStats`, `projectSettingsToGenerationOptions` | Handles WebGL resource disposal cleanly via `disposeObject3D`. |
| `threeWorker.ts` & `threeWorkerClient.ts` | Web Worker wrapper running `buildLayerSnapshot` and transferring output `ArrayBuffer`s (`collectTransferableBuffersFromResults`) with main-thread fallback | **Potential Defect:** `threeWorkerClient.ts` posts `worker.postMessage(payload)` without a transfer list on input pixels (copying each request buffer), and has no cancellation/abort protocol beyond discarding stale promises by `requestId`. |
| `export3d.ts` | Wraps `GLTFExporter` into `exportGroupToGlb`, `exportSceneToGlb`, `exportDocumentToGlb`, and `exportAnimatedDocumentToGlb` (with frame mesh/material deduplication & STEP tracks) | Runs `disposeObject3D` in `finally`; embeds PNG textures when `surfaceMode === 'texture'` or uses vertex `COLOR_0` when `'vertex'`. |
| `ThreeCanvasViewport.tsx`, `ThreeSidePanel.tsx`, `ThreeBottomBar.tsx`, `CharacterReconstructionSection.tsx` | Full Three.js viewport: WebGL detection (`detectSoftwareWebGL`), `RoomEnvironment` PMREM, 3-point + hemisphere lights, contact shadow floor, `GridHelper`, `OrbitControls`, Perspective/Ortho camera toggle + sync, presets (`hero`/`front`/`side`/`back`/`top`), material-only fast path, 36ms debounced geometry updates | Lazy-loaded in `App.tsx` via `React.lazy(() => import(...))`. Uses `threeDDragBaselineDocRef` for slider undo coalescing. No raycast editing or 6-face orthographic canvas management. |

### 1.3 Existing Workspace, Storage, & Export Integration

- **Feature Gating (`apps/studio-web/src/editor/config/featureFlags.ts`)**: `NEXT_PUBLIC_PXLB_3D_ENABLED` defaults to `true` in dev/test and `false` in production unless explicitly set. When false, `resolveAllowedWorkspaceView` forces `'2d'`, keeping Three.js completely out of the 2D workflow.
- **Adaptive Workspace (`useWorkspaceMode.ts`, `bottomDockLayout.ts`, `workspaceDefaults.ts`)**: View mode is `'2d' | '3d' | 'split'`. Separate `WorkspaceLayoutProfile` configs exist for `'2d'` and `'3d'` (`WORKSPACE_PROFILES_VERSION = 2`). `TopHudBar.tsx` and `MobileTopBar.tsx` expose the `2D / Split / 3D` toggle only when `isThreeDEnabled()`.
- **Lazy Loading (`App.tsx`, `useExportImportController.ts`)**: `ThreeCanvasViewport` is `React.lazy` loaded; `handleExportGlb` uses dynamic `import('../three/export3d')` and `import('../three/geometryBuilder')`. However, `ExportModal.tsx` statically imports helpers from `../three/settings` (lightweight TS metadata only, no `three` import), and `persistence.ts` imports `normalizeProject3DSettings` from `./three/settings` (which is Three-free).
- **Serialization**:
  - **JSON (`persistence.ts`)**: `serializeDocument` converts each cel's `PixelBuffer` into base64 (`uint8ToBase64`); `deserializeDocument` rebuilds `PixelBuffer` instances, normalizes `threeD`, and validates via `assertValidDocument`.
  - **Storage (`storage.ts`)**: IndexedDB primary store (`pxlb.studio.v1`) with `localStorage` fallback/recovery mirror capped at `LOCAL_MIRROR_CHAR_BUDGET = 1_500_000` characters (`~1.5 MB`).
  - **`.px` Binary (`pxFormat.ts`)**: Premultiplies RGBA on write (`premultiplyRgba`) and unpremultiplies on read (`unpremultiplyRgba`). Appends custom 4-byte magic chunks (`PXPL`, `PXFX`, `PXEX`) after `MagicLayers` (`mlCount === 0`). Currently stops (`else break`) upon encountering any unknown magic tag.

---

## 2. Existing Reusable Components & Architectural Boundaries

### 2.1 Boundary Adaptation for `@pxlb/volumetric`

The prompt proposes `packages/volumetric/` containing `document/`, `coordinates/`, `reconstruction/`, `voxel/`, `meshing/`, `editing/`, `serialization/`, and `export/`.

**Architectural Decision — Keep `@pxlb/volumetric` Three.js-free; keep Three.js adapters in `apps/studio-web`:**
- **Why needed:** `scripts/check-boundaries.mjs` isolates `@pxlb/document` and `@pxlb/engine` from `three`, React, and DOM APIs so core math and document code can run in pure Node/Vitest, workers, or headless pipelines without DOM shims (`NodeFileReader`, `DataTexture` workarounds). Furthermore, `apps/studio-web/vite.config.ts` lazy-loads `three` only when `'3d'`/`'split'` or GLB export is triggered.
- **Affected existing systems:** `packages/volumetric/` becomes a pure workspace package `@pxlb/volumetric` (depending only on `@pxlb/document` and `@pxlb/engine`). Modules in `apps/studio-web/src/editor/volumetric/` (and existing `src/editor/three/`) wrap the Three-free `IndexedBufferSnapshot` / `VolumetricMeshData` into `THREE.BufferGeometry`, `THREE.Texture`, `ThreeCanvasViewport`, and `GLTFExporter`.
- **Alternatives considered:** Installing `three` inside `packages/volumetric` and exporting `GLTFExporter` directly from the package. Rejected because it breaks static bundle tree-shaking boundaries, couples unit tests to Three.js DOM workarounds (`FileReader`), and conflicts with PXLB's monorepo boundary convention.
- **Compatibility risks:** None for existing 2D or 3D paths; pure `@pxlb/volumetric` types can even be imported safely by `packages/document` if needed, or `@pxlb/volumetric` can extend `@pxlb/document` schemas cleanly without circular dependencies.

### 2.2 Reuse vs. Refactor vs. Isolate Matrix

| Existing Component / Module | Disposition | Notes |
|---|---|---|
| `PixelBuffer` (`rgba8` / `indexed8`), `Palette`, `ProjectDocument` cloning (`packages/document`) | **Reuse directly** | Store each orthographic face as a standard `PixelBuffer` so 2D tools, palette links, and endian-safe RGBA byte access work out of the box. |
| `rgba8.ts`, `indexed8.ts`, `transparency.ts`, `conversion.ts` (`packages/engine`) | **Reuse directly** | Reuse `[R, G, B, A]` straight-alpha indexing and `empty-index-0` vs `paper-index-0` policies. |
| `colorMath.ts` (`srgbToLinear`) | **Promote / Reuse** | Move or re-export into `@pxlb/volumetric` / `@pxlb/engine` so mesh color conversion doesn't need `THREE.Color`. |
| `IndexedBufferSnapshot` (`bevel.ts`) & `collectTransferableBuffersFromResults` (`threeWorker.ts`) | **Reuse pattern / generalize** | Ideal zero-copy typed-array bridge between pure worker meshing and `THREE.BufferGeometry` creation. |
| `inflate.ts` & `bevel.ts` distance fields | **Defer reuse to Phase 8** | Reuse `computeEuclideanDistanceField` and profile curves when implementing optional Rounded / Angular geometry profiles. |
| `geometryBuilder.ts` (`createPixelAtlasTexture`, `disposeObject3D`, `inspectModelGeometryStats`) | **Reuse directly** | `createPixelAtlasTexture` already enforces a 2px gutter and `NearestFilter` with `generateMipmaps = false` (and Vitest `DataTexture` fallback). |
| `export3d.ts` (`exportGroupToGlb`) | **Reuse & extend** | Reuse binary `.glb` generation + resource disposal; extend with configurable world-to-meter export scale, optional base-origin grounding, and palette-texture `alphaMode` verification. |
| `ThreeCanvasViewport.tsx`, `useWorkspaceMode.ts`, `bottomDockLayout.ts`, `ExportModal.tsx` | **Extend cleanly** | Integrate volumetric viewport mode and 6-view drawing switcher inside existing workspace profiles without introducing a second docking framework. |
| `snapshotBuilder.ts` (`voxels` mode) & `characterAnalysis.ts` | **Do NOT use for volumetric core** | `snapshotBuilder` is 2D-slab-only; `characterAnalysis` is single-view heuristic character estimation. Keep both untouched for legacy/existing procedural 3D workflows. |

---

## 3. Proposed Data Model (Layer 1 — Six-View & Volumetric Document)

### 3.1 Placement & Document Compatibility Strategy

**Architectural Decision — Optional `volumetric?: VolumetricProjectData` field on `ProjectDocument` (keep `projectVersion: 1`):**
- **Why needed:** The critical product requirement mandates that existing 2D projects continue working with zero schema breakage and zero 3D overhead in default 2D sessions.
- **Affected existing systems:** `packages/document/src/types.ts`, `packages/document/src/validation.ts`, `packages/document/src/document.ts`, `apps/studio-web/src/editor/persistence.ts`, `apps/studio-web/src/editor/pxFormat.ts`.
- **Alternatives considered:**
  1. Bumping `PROJECT_FORMAT_VERSION` to `2` with mandatory migrations on all documents. Rejected because every existing saved gallery project, recovery snapshot, and test fixture would trigger migration code unnecessarily, risking regressions in 2D workflows.
  2. Storing 3D volumetric projects in an isolated file format (`*.pxv`). Rejected because it violates integration into PXLB Studio's document lifecycle, undo/redo stack, gallery, and `.px` backup workflows.
- **Compatibility risks:** Old builds ignoring `doc.volumetric` during JSON parse or `.px` read will simply ignore the optional field; when `doc.volumetric` is `undefined`, PXLB behaves 100% identically to today.

### 3.2 Explicit Pixel Format & Endianness Policy

Verified in `packages/document/src/pixel-buffer.ts` and `packages/engine/src/rgba8.ts`:
- **`rgba8`**: Backed by `Uint8ClampedArray` / `Uint8Array` storing **4 bytes per pixel in explicit `[R, G, B, A]` byte order** at `offset = (y * width + x) * 4`, using **straight (non-premultiplied) alpha** (`0..255`). Because bytes are indexed sequentially (`offset+0..3`) rather than read via 32-bit `Uint32Array` words, storage is **completely CPU-endianness independent**. (Only `.px` binary export premultiplies during file encoding and unpremultiplies during decode.)
- **`indexed8`**: Backed by `Uint8Array` storing **1 byte per pixel (`0..255`)** referencing `doc.palette.colors`. Faces follow `empty-index-0` (`index === 0` is transparent) so faces never inject opaque paper borders into the visual hull unless explicitly drawn.

For the **internal voxel volume** (`VoxelVolume`):
- Rather than packing RGBA into a host-endian `Uint32Array` across serialization boundaries, canonical storage uses:
  - **`VoxelEncoding: 'rgba8-packed' | 'indexed8'`**, where serialized/transferred bytes are always explicit little-endian / byte-ordered `[R, G, B, A]` (`Uint8Array` of length `4 * W * H * D`) or `[index]` (`Uint8Array` of length `W * H * D`), OR chunked `16 × 16 × 16` sparse blocks (`VoxelChunk`) where empty chunks are omitted (`null`) and uniform chunks store a single 4-byte fill value.
  - Inside hot in-memory worker/TS loops, an `Uint8Array` (4 bytes/voxel) or `Int32Array` packed as `(r) | (g << 8) | (b << 16) | (a << 24)` is safe **if never cast directly over raw `ArrayBuffer` across wire formats without explicit byte serialization** (`DataView` or byte-copy). Using `Uint8Array` RGBA quads or palette indices + explicit chunk serialization avoids any endianness assumption.

### 3.3 Versioned Schema Definition

```ts
export const VOLUMETRIC_FORMAT_VERSION = 1 as const

export type VolumetricFaceId = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom'

export type VolumetricMissingFacePolicy =
  | 'mirror-opposite'   // Back <- flipH(Front), Left <- flipH(Right), Bottom <- Top
  | 'extrude-unbounded' // Axis unconstrained along missing pair (pure single/two-view hull)
  | 'empty-carve'       // Treat omitted face as empty (carves away unless disabled)

export type VolumetricColorConflictPolicy =
  | 'nearest-face-priority' // Closest orthographic surface wins; tie-break by priority order
  | 'front-dominant'        // Fixed face priority: front > right/left > top/bottom > back
  | 'average-rgb'           // Blend conflicting orthogonal surface colors (not recommended for indexed palettes)

export type VolumetricInteriorFillPolicy =
  | 'solid-nearest-surface' // Fill interior hull voxels with nearest exterior surface color (supports carving/cutting)
  | 'solid-core-color'      // Fill interior hull voxels with a designated core/palette color
  | 'hollow-shell'          // Retain only 6-connected boundary surface voxels

export type VolumetricGeometryProfile = 'voxel' | 'angular' | 'rounded'

export interface VolumetricDimensions {
  readonly width: number   // W along X (columns of Front/Back/Top/Bottom)
  readonly height: number  // H along Y (rows of Front/Back/Right/Left)
  readonly depth: number   // D along Z (columns of Right/Left, rows of Top/Bottom)
}

export interface VolumetricFaceState {
  readonly id: VolumetricFaceId
  readonly buffer: PixelBuffer         // WxH, DxH, or WxD matching face contract
  readonly visible: boolean            // Participates in reconstruction when true
  readonly mirrorOpposite: boolean     // When true & face has no independent overrides, derives from opposite face
  readonly mirrorAxis: 'horizontal' | 'vertical' | 'none'
  readonly locked: boolean
  readonly revision: number            // Incremented monotonically on any 2D edit to this face
  readonly contentHash: string         // Fast deterministic FNV-1a / CRC32 hash of buffer bytes
}

export interface VolumetricReconstructionConfig {
  readonly algorithm: 'visual-hull'    // Future extensible ('surface-carving', etc.)
  readonly alphaThreshold: number      // 1..255 (default 16; pixels < threshold are empty)
  readonly preserveTranslucent: boolean// Preserve alpha in [alphaThreshold..254]
  readonly missingFacePolicy: VolumetricMissingFacePolicy
  readonly colorConflictPolicy: VolumetricColorConflictPolicy
  readonly interiorFillPolicy: VolumetricInteriorFillPolicy
  readonly interiorColorHex: string | null
  readonly geometryProfile: VolumetricGeometryProfile // 'voxel' in Phases 3-7; 'angular'/'rounded' in Phase 8
  readonly autoRebuildFrom2D: boolean  // Auto-reconstruct only while 3D model has NOT diverged
}

export interface VoxelChunk {
  readonly cx: number
  readonly cy: number
  readonly cz: number
  // CHUNK_SIZE = 16 -> 4096 voxels. Either uniform fill (4 bytes RGBA) or dense Uint8Array(4096 * 4)
  readonly uniformRgba: readonly [number, number, number, number] | null
  readonly data: Uint8Array | null
}

export interface VolumetricVoxelModel {
  readonly dimensions: VolumetricDimensions
  readonly chunkSize: 16
  // Sparse map keyed by `${cx},${cy},${cz}` enabling structural sharing across 32 undo steps
  readonly chunks: Readonly<Record<string, VoxelChunk>>
  readonly revision: number
  readonly nonEmptyVoxelCount: number
}

export type VolumetricSyncStatus =
  | 'uninitialized'  // No reconstruction run yet
  | 'synced'         // modelRevision === reconstructedModelRevision && sourceDigest === reconstructedSourceDigest
  | 'source-ahead'   // 2D faces changed since last reconstruction, 3D model has no independent edits
  | 'model-diverged' // 3D model has independent sculpt/paint edits (2D changes will NOT overwrite silently)

export interface VolumetricSyncState {
  readonly status: VolumetricSyncStatus
  readonly sourceDigest: string              // Combined hash of active faces + reconstruction config
  readonly reconstructedSourceDigest: string | null
  readonly reconstructedModelRevision: number
  readonly modelRevision: number
  readonly lastReconstructedAt: string | null
}

export interface VolumetricProjectData {
  readonly volumetricVersion: typeof VOLUMETRIC_FORMAT_VERSION
  readonly dimensions: VolumetricDimensions
  readonly linkedPrimaryLayerId: Id | null   // Optional binding where Front (+Z) mirrors or initializes from main 2D canvas
  readonly faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>
  readonly reconstruction: VolumetricReconstructionConfig
  readonly generatedVolume: VolumetricVoxelModel | null // Last clean output of 2D -> 3D reconstruction
  readonly editableModel: VolumetricVoxelModel | null   // Source of truth after reconstruction & 3D edits
  readonly sync: VolumetricSyncState
}
```

### 3.4 Dimension Synchronization Rules

Changing `(W, H, D)` updates affected orthographic faces according to exact axis coupling:
- Changing **Width (`W`)** resizes `Front`, `Back`, `Top`, `Bottom` widths (preserving existing pixel anchors cleanly or via centered crop/pad); `Right` and `Left` (`D × H`) are untouched.
- Changing **Height (`H`)** resizes `Front`, `Back`, `Right`, `Left` heights; `Top` and `Bottom` (`W × D`) are untouched.
- Changing **Depth (`D`)** resizes `Right` and `Left` widths AND `Top` and `Bottom` heights; `Front` and `Back` (`W × H`) are untouched.
- Changing any dimension marks `sync` appropriately and resizes/pads/crops `editableModel` (or prompts user before destructive crop).

---

## 4. Six-Face Coordinate Mapping Specification

### 4.1 Canonical Coordinate Conventions

Matching PXLB's existing Three.js world space (`snapshotBuilder.ts`, `characterBuilder.ts`):
- **World Space**: Right-handed Y-up:
  - `+X` = Right
  - `+Y` = Up
  - `+Z` = Front (facing default Front camera at `(0, 0, +dist)` looking toward origin)
- **2D Face Canvas Space `(u, v)`**:
  - `u ∈ [0, faceW - 1]` increases **left-to-right** when viewing that face head-on from outside the bounding box.
  - `v ∈ [0, faceH - 1]` increases **top-to-bottom** (standard HTML Canvas / `PixelBuffer` convention).
- **3D Voxel Grid Space `(vx, vy, vz)`**:
  - Integer voxel indices `vx ∈ [0, W - 1]`, `vy ∈ [0, H - 1]`, `vz ∈ [0, D - 1]`.
  - Convention:
    - `vx = 0` is `-X` (leftmost), `vx = W - 1` is `+X` (rightmost).
    - `vy = 0` is `-Y` (bottommost), `vy = H - 1` is `+Y` (topmost).
    - `vz = 0` is `-Z` (backmost), `vz = D - 1` is `+Z` (frontmost).
- **World-Space Mapping of Voxel `(vx, vy, vz)`** (for unit voxel scale `s`, centered at origin):
  - Voxel bounds:
    - `X ∈ [(vx - W / 2) * s, (vx + 1 - W / 2) * s]`
    - `Y ∈ [(vy - H / 2) * s, (vy + 1 - H / 2) * s]`
    - `Z ∈ [(vz - D / 2) * s, (vz + 1 - D / 2) * s]`
  - Continuous world point `(wx, wy, wz)` → voxel index:
    - `vx = Math.floor(wx / s + W / 2)`
    - `vy = Math.floor(wy / s + H / 2)`
    - `vz = Math.floor(wz / s + D / 2)`

### 4.2 Complete Six-Face Orthographic Projection Table

When standing outside the model looking straight at each face with camera UP aligned consistently (`+Y` up for the 4 side views; `-Z` up for Top; `+Z` up for Bottom so tilting Top/Bottom like an unfolded cube net keeps shared edges aligned):

| Face | View Direction (Camera → Origin) | Camera Up | Resolution `(faceW × faceH)` | Forward Projection `(vx, vy, vz) → (u, v)` | Inward Depth Axis (`d = 0` is outermost surface) | Inverse Projection `(u, v, d) → (vx, vy, vz)` |
|---|---|---|---|---|---|---|
| **Front (`+Z`)** | `(0, 0, -1)` | `+Y` | `W × H` | `u = vx`, `v = H - 1 - vy` | `d = (D - 1) - vz` (`vz = D - 1` down to `0`) | `vx = u`, `vy = H - 1 - v`, `vz = D - 1 - d` |
| **Back (`-Z`)** | `(0, 0, +1)` | `+Y` | `W × H` | `u = W - 1 - vx`, `v = H - 1 - vy` | `d = vz` (`vz = 0` up to `D - 1`) | `vx = W - 1 - u`, `vy = H - 1 - v`, `vz = d` |
| **Right (`+X`)** | `(-1, 0, 0)` | `+Y` | `D × H` | `u = D - 1 - vz`, `v = H - 1 - vy` | `d = (W - 1) - vx` (`vx = W - 1` down to `0`) | `vx = W - 1 - d`, `vy = H - 1 - v`, `vz = D - 1 - u` |
| **Left (`-X`)** | `(+1, 0, 0)` | `+Y` | `D × H` | `u = vz`, `v = H - 1 - vy` | `d = vx` (`vx = 0` up to `W - 1`) | `vx = d`, `vy = H - 1 - v`, `vz = u` |
| **Top (`+Y`)** | `(0, -1, 0)` | `-Z` | `W × D` | `u = vx`, `v = vz` | `d = (H - 1) - vy` (`vy = H - 1` down to `0`) | `vx = u`, `vy = H - 1 - d`, `vz = v` |
| **Bottom (`-Y`)** | `(0, +1, 0)` | `+Z` | `W × D` | `u = vx`, `v = D - 1 - vz` | `d = vy` (`vy = 0` up to `H - 1`) | `vx = u`, `vy = d`, `vz = D - 1 - v` |

### 4.3 Edge-Continuity & Handedness Verification

To guarantee seam consistency across edges when users paint across face boundaries or mirror omitted views:
1. **Front ↔ Right seam (`vx = W - 1, vz = D - 1`)**:
   - On Front: `u = W - 1` (right edge of Front canvas).
   - On Right: `u = D - 1 - (D - 1) = 0` (left edge of Right canvas).
   - Both share identical vertical coordinate `v = H - 1 - vy`. **Result: Front right edge touches Right left edge continuously.**
2. **Right ↔ Back seam (`vx = W - 1, vz = 0`)**:
   - On Right: `u = D - 1 - 0 = D - 1` (right edge of Right canvas).
   - On Back: `u = W - 1 - (W - 1) = 0` (left edge of Back canvas). **Result: Continuous wrap.**
3. **Back ↔ Left seam (`vx = 0, vz = 0`)**:
   - On Back: `u = W - 1` (right edge of Back).
   - On Left: `u = 0` (left edge of Left). **Result: Continuous wrap.**
4. **Left ↔ Front seam (`vx = 0, vz = D - 1`)**:
   - On Left: `u = D - 1` (right edge of Left).
   - On Front: `u = 0` (left edge of Front). **Result: Continuous 360° wrap.**
5. **Top ↔ Front seam (`vy = H - 1, vz = D - 1`)**:
   - On Top: `v = D - 1` (bottom edge of Top canvas), `u = vx`.
   - On Front: `v = 0` (top edge of Front canvas), `u = vx`. **Result: Top bottom edge aligns 1:1 with Front top edge.**
6. **Bottom ↔ Front seam (`vy = 0, vz = D - 1`)**:
   - On Bottom: `v = D - 1 - (D - 1) = 0` (top edge of Bottom canvas), `u = vx`.
   - On Front: `v = H - 1` (bottom edge of Front canvas), `u = vx`. **Result: Bottom top edge aligns 1:1 with Front bottom edge.**
7. **Mirroring Rules**:
   - `Back` mirroring `Front` uses **horizontal flip** (`back(u, v) = front(W - 1 - u, v)`), ensuring a mark on the left side of the character (e.g., `vx = 2`) appears at the same `vx = 2` on the Back face (`u = W - 1 - 2`).
   - `Left` mirroring `Right` uses **horizontal flip** (`left(u, v) = right(D - 1 - u, v)`), keeping `+Z` features aligned at matching `vz`.
   - `Bottom` mirroring `Top` uses **vertical flip** (`bottom(u, v) = top(u, D - 1 - v)`), keeping `+Z` features aligned at matching `vz`.

*(Note: A single pure function module `packages/volumetric/src/coordinates/` will implement both `(vx, vy, vz) <-> (face, u, v, d)` and `(wx, wy, wz)` conversions, tested exhaustively across all 6 faces and boundary corners.)*

---

## 5. Reconstruction Algorithm Comparison (Layer 2)

### 5.1 Candidate Approaches Evaluated

| Criterion | A. Naive 6-Axis Occupancy Intersection | B. Visibility-Weighted Visual Hull + Surface Projection (Recommended Base) | C. Hybrid Visual Hull + Silhouette Distance Carving / Contour Inflation |
|---|---|---|---|
| **Occupancy Rule** | Voxel `(vx,vy,vz)` is occupied iff all 6 projected pixels have `alpha >= threshold` | Occupied iff all **active/participating** views pass silhouette test (with explicit handling of incomplete/mirrored views) | Base visual hull followed by optional boundary distance smoothing / concavity heuristics (Phase 8) |
| **Incomplete Views (1–5 faces)** | Fails (omitted empty views wipe out entire volume) | Configurable per missing axis: opposite-face mirror, unbounded axis, or default 1-voxel / symmetric depth | Same as B |
| **Determinism & Speed** | `O(W·H·D)` bit/boolean check | `O(W·H·D)` deterministic pass + ray surface distance pass | `O(W·H·D)` + `O(W·H·D)` EDT |
| **Surface Coloring** | Undefined | Explicit nearest-visible-surface rule + orthogonal tie-breaking | Surface projection after carving |

**Architectural Decision — Use Algorithm B (Visibility-Weighted Visual Hull with Configurable Mirroring & Surface Projection) as the Phase 3 Reconstruction Engine:**
- **Why needed:** Naive intersection fails on incomplete views, leaves color conflict resolution undefined, and cannot handle semi-transparent materials or hollow/solid interior choices.
- **Affected existing systems:** Isolated in `@pxlb/volumetric/reconstruction` (pure typed arrays). Does not alter `snapshotBuilder.ts` or `characterBuilder.ts`.
- **Alternatives considered:**
  1. Using existing `characterAnalysis.ts` heuristic segmentation as the reconstruction engine. Rejected because it is specialized for front-facing humanoid sprites and cannot faithfully reconstruct arbitrary 6-view objects, vehicles, props, or asymmetric architecture.
  2. Multi-view stereo / neural shape-from-silhouette. Non-deterministic, heavy, inappropriate for crisp pixel-art voxel grids.
- **Compatibility risks:** None; reconstruction runs purely inside `@pxlb/volumetric` (or Web Worker).

### 5.2 Documented Limitations of Six-Axis Visual Hull Intersection

Even with exact coordinate transforms, **orthographic shape-from-silhouettes is mathematically non-injective** and MUST be documented in user/developer specs:
1. **Unobservable Concavities:** Any cavity hidden from all 6 orthographic directions (e.g., the interior of a cup, an undercut between crossed arms, or a recessed eye socket surrounded by a flat frame) remains filled in the visual hull because all 6 rays pass through opaque foreground walls.
2. **Ghost Intersections (False Positives):** If two non-adjacent limbs project overlapping silhouettes across X and Y at different Z depths, orthogonal intersection can create phantom material blocks where unrelated rays cross.
3. **Through-Holes vs. Blind Holes:** A hole piercing completely along an axis (seen as transparent in both Front and Back) carves cleanly; a blind pocket visible on Front only gets filled if Back has opaque pixels along the same `(vx, vy)` line.
4. **Solution in PXLB:** This is precisely why Layer 5 (3D raycast add/carve/paint editing) and independent editable 3D model state exist—the visual hull produces an accurate base blockout rapidly, and 3D carving tools allow users to refine concavities without losing their 2D views.

### 5.3 Reconstruction Policies

1. **Incomplete Views:**
   - Each face has `visible: boolean` and `hasContent` (at least one pixel `alpha >= threshold`).
   - If an opposite face is empty/inactive and `mirrorOpposite === true`, project the mirrored opposite face (Section 4.3).
   - If neither face on an axis pair has content (`Top & Bottom` empty, or `Left & Right` empty), `missingFacePolicy === 'extrude-unbounded'` treats that axis silhouette mask as `true` everywhere within the project bounding box (constrained cleanly: e.g., when only `Front` is drawn, depth defaults to a symmetric silhouette depth or user-configured slab depth rather than full `D` brick, whereas `missingFacePolicy === 'empty-carve'` treats empty active faces as transparent).
2. **Conflicting Surface Color Resolution:**
   - For each occupied voxel `v = (vx, vy, vz)` that lies on the **exterior** (at least one 6-neighbor is empty):
     - Compute the normalized visibility distance `d_face / span_face` along each active face ray pointing at `v`, **and** check whether `v` is the *first* (unoccluded) occupied voxel hit by that face's orthographic ray!
     - **Unoccluded rays take strict priority** over occluded rays (if a voxel is directly visible from `+X` at depth 0, `+Z` cannot overwrite it if `+Z` had another voxel in front of it!).
     - Among unoccluded face rays reaching `v`: nearest face distance (`min d_face`) wins; exact ties resolve by deterministic priority order (`front > right > left > top > bottom > back`, or user-configured `colorConflictPolicy`).
3. **Unknown Interior Voxels:**
   - Voxels with all 6 neighbors occupied (`interior`):
     - `'solid-nearest-surface'` (default): Assign the RGBA color of the nearest exterior voxel (computed via 6-pass chamfer / BFS wave propagation from exterior shell in `O(W·H·D)`), so when the user later carves into the model in 3D, newly exposed voxels already have plausible material colors.
     - `'solid-core-color'`: Assign `interiorColorHex` (e.g., flesh/stone/wood core).
     - `'hollow-shell'`: Mark purely interior voxels empty (reduces memory/fill if sculpting isn't desired).
4. **Transparency & Color Preservation:**
   - Pixels with `alpha < alphaThreshold` (default `16`) are empty (`a = 0`).
   - Pixels with `alphaThreshold <= alpha < 255`:
     - If `preserveTranslucent === true`, voxels inherit the minimum/controlling translucent alpha along active unoccluded rays (e.g. `1..254`) so glass visors/crystals remain semi-transparent while opaque neighbors still cull properly.
     - Voxel occupancy intersection uses `alpha >= alphaThreshold`; translucent voxels do **not** occlude opaque neighbor faces during meshing.

---

## 6. Surface Coloring and Meshing Strategy (Layer 3)

### 6.1 Critique of Reference Meshing vs. True 3D Greedy Meshing

In the existing codebase (`snapshotBuilder.ts`), `emitGreedyFaces` operates **only on two planar rectangles (front Z-face and back Z-face) of a 2D extrusion** plus 1D spans (`emitVerticalSideSpan`, `emitHorizontalSideSpan`), and `voxels` mode skips culling/merging entirely (12 triangles per pixel).
That does **not** scale to a true 3D voxel volume (e.g., a `64 × 64 × 64` character can have ~50,000+ exposed voxel faces if unmerged, exceeding mobile GPU triangle budgets quickly).

### 6.2 Two-Pass 3D Culling + True Axis-Aligned Greedy Meshing

For a `VoxelVolume` (or `16³` dirty chunk), meshing runs purely in TypeScript (`packages/volumetric/src/meshing/`) outputting `IndexedBufferSnapshot`-compatible typed arrays:

1. **Neighbor Visibility & Material Compatibility (`6 directions: +X, -X, +Y, -Y, +Z, -Z`):**
   - Let voxel `A` at `p` have RGBA `(rA, gA, bA, aA)` and neighbor `B` at `p + dir` have `(rB, gB, bB, aB)`.
   - Face `(p, dir)` is **emitted** iff:
     - `A` is occupied (`aA >= alphaThreshold`), AND:
     - If `aA === 255` (opaque): `B` is empty OR `aB < 255` (translucent `B` does not hide opaque `A`).
     - If `aA < 255` (translucent): `B` is empty OR `aB !== aA` or `(rB, gB, bB) !== (rA, gA, bA)` (only suppress internal faces between identical translucent voxels; exposed faces next to opaque `B` are already drawn as opaque `B` faces—wait: do NOT draw a translucent back-face touching an opaque voxel so z-fighting is prevented, i.e., translucent next to opaque `B` should only be skipped if `aB === 255`!).
     - Refined rule:
       - `A opaque (255)` emits face iff `B` is not opaque (`aB < 255`).
       - `A translucent (1..254)` emits face iff `B` is empty (`aB === 0`) or different translucent (`aB < 255 && rgbaB !== rgbaA`). This guarantees **zero Z-fighting** at opaque/translucent boundaries!

2. **2D Slice Greedy Meshing per Axis Direction:**
   - For each of the 6 face normals `dir ∈ {+X, -X, +Y, -Y, +Z, -Z}`:
     - Sweep slice index `s` along the normal axis (`0 .. axisLen - 1`).
     - Build a 2D mask of size `U × V` storing a packed material-color key `key = rgbaKey` for every visible face (`0` = culled/not exposed).
     - Scan `(v = 0..V-1, u = 0..U-1)`:
       - When `mask[v * U + u] !== 0`:
         - Expand width `w` along `+u` while `mask[v * U + u + w] === key`.
         - Expand height `h` along `+v` while the entire row `[u .. u + w - 1]` equals `key`.
         - Emit **1 quad (4 vertices, 2 triangles, 6 indices)** spanning `[u, u+w] × [v, v+h]` at slice depth `s` (or `s+1` for positive face direction).
         - Zero out the consumed `[u..u+w-1, v..v+h-1]` rectangle in `mask`.
   - Separate passes emit `opaque` (`itemSize = 3` linear RGB vertex colors or indexed palette UVs) and `translucent` (`itemSize = 4` linear RGB + alpha `a / 255`) snapshots cleanly.

3. **Palette Texture Generation & UV Mapping vs. Vertex Colors:**
   - **Vertex Color Mode (`'vertex'`)**: Greedy merging merges arbitrary runs of identical RGBA into minimal quads; `COLOR_0` carries exact `srgbToLinear(c / 255)` values (`colorMath.ts`), requiring **zero textures** and **maximum greedy compression**.
   - **Palette Texture Mode (`'palette-texture'`)**: Build a compact palette atlas texture (`N × 1` or `16 × ceil(N/16)` with **2px swatch padding / texel center sampling** reusing `createPixelAtlasTexture`'s `NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace` discipline) for all distinct colors in the voxel model. Every vertex of a greedy-merged `(w × h)` quad of color `c_k` shares the **exact center UV `(u_k, v_k)`** of swatch `k`!
     - **Key Benefit:** Unlike per-face UV-baked grids (which cannot merge neighboring pixels with the same color because their `(u, v)` texture coordinates differ!), **palette-swatch UV mapping preserves 100% of greedy mesh triangle reduction** while still providing an embedded crisp pixel-art `baseColorTexture` for external engines/shaders that expect a texture map!
     - *(Alternative: Per-face baked atlas mode can also be offered specifically if users want mipmap-free non-greedy flat UV atlases for external painting in Blender, though palette-swatch UV is optimal for voxel models.)*

4. **Winding & Normals Verification:**
   - Every emitted quad's vertex order `(p0, p1, p2, p3)` with triangles `(0, 1, 2)` and `(0, 2, 3)` must satisfy `normalize((p1 - p0) × (p2 - p0)) === faceNormal`:
     - `+Z`: normal `(0, 0, +1)` → `tangentU = +X`, `tangentV = +Y` (`+X × +Y = +Z`).
     - `-Z`: normal `(0, 0, -1)` → `tangentU = -X`, `tangentV = +Y` (`-X × +Y = -Z`).
     - `+X`: normal `(+1, 0, 0)` → `tangentU = -Z`, `tangentV = +Y` (`-Z × +Y = +X`).
     - `-X`: normal `(-1, 0, 0)` → `tangentU = +Z`, `tangentV = +Y` (`+Z × +Y = -X`).
     - `+Y`: normal `(0, +1, 0)` → `tangentU = +X`, `tangentV = -Z` (`+X × -Z = +Y`).
     - `-Y`: normal `(0, -1, 0)` → `tangentU = +X`, `tangentV = +Z` (`+X × +Z = -Y`).
   - All triangles share exact unit axis normals per vertex, producing crisp pixel-art shading without diagonal crease artifacts.

5. **Future Optional Geometry Profiles (Phase 8 Architecture Hook):**
   - `VoxelVolume` feeds a pluggable `MesherStrategy` interface:
     - `'voxel'` (Phases 4–7): Greedy culled voxel mesher.
     - `'angular'` (Phase 8): Detects 2D/3D step-stair patterns (`(x,y)` corners / surface height gradients) and emits 45° chamfered edge prisms while constraining outer silhouette bounds to original voxel extents.
     - `'rounded'` (Phase 8): Uses `inflate.ts`'s exact Euclidean Distance Transform / 3D signed distance field or dual contouring / smoothed vertex relaxation clamped within voxel cell hulls.
   - All 3 profiles consume the **exact same `VolumetricProjectData` schema** (`geometryProfile`), requiring zero file format migrations.

---

## 7. 2D / 3D Synchronization Design

### 7.1 Explicit Five-State Architecture

| State | Owner / Location | Mutated By | Persistence |
|---|---|---|---|
| **1. Source 2D Views** (`faces[id].buffer`) | `doc.volumetric.faces` | 2D Pixel Tools on active face (or synced from primary 2D layer if linked) | Saved in `ProjectDocument` |
| **2. Generated Voxel Volume** (`generatedVolume`) | `doc.volumetric.generatedVolume` | Layer 2 Reconstruction Engine only | Saved (or deterministic; optional cache to detect diffs cleanly) |
| **3. Editable 3D Model State** (`editableModel`) | `doc.volumetric.editableModel` | Initialized from #2; mutated by 3D raycast paint/add/remove/color-replace | Saved in `ProjectDocument` |
| **4. Generated Mesh** (`IndexedBufferSnapshot` / `THREE.Group`) | Worker + `ThreeCanvasViewport` state | Derived purely from #3 (`editableModel`) + `geometryProfile` | Ephemeral / GPU-disposed |
| **5. Exported GLB Artifact** (`Blob`) | `export3d.ts` (`GLTFExporter`) | One-shot export of #4 | External `.glb` download |

### 7.2 Divergence Detection & Non-Destructive Rules

Every face edit increments `faces[id].revision` and updates `faces[id].contentHash`, which recomputes `sourceDigest`.
- **Rule 1 (Clean Auto-Sync):** When `sync.modelRevision === sync.reconstructedModelRevision` (user has **not** performed independent 3D edits yet) and `reconstruction.autoRebuildFrom2D === true`, editing a 2D face automatically triggers worker reconstruction, updating `generatedVolume` and `editableModel` together (`sync.status = 'synced'`).
- **Rule 2 (Divergence Protection):** The first 3D raycast edit (paint/add/remove) increments `modelRevision` so `modelRevision > reconstructedModelRevision`. From this point on, `sync.status = 'model-diverged'`.
  - Editing any 2D face **updates only `faces[id]`** and **MUST NOT overwrite `editableModel`**. Both 2D views and the sculpted 3D model are preserved intact.
  - Modifying `reconstruction` settings while diverged updates `sync.status = 'model-diverged'` and displays a non-intrusive badge/action (`2D views changed — Rebuild 3D (overwrites 3D edits)`).
- **Rule 3 (Explicit Synchronization Actions):**
  1. **`Rebuild 3D from 2D Views`** (explicit destructive confirmation when diverged): Re-runs reconstruction from current `faces`, replaces `generatedVolume` and `editableModel`, resets `reconstructedModelRevision = modelRevision`, and pushes a single undoable history snapshot so accidental rebuilds can be undone cleanly via `Ctrl/Cmd+Z`!
  2. **`Re-project Surface Colors Only`** (non-structural sync): Updates exterior voxel colors on `editableModel` from the 6 2D faces without altering `editableModel` occupancy/geometry.
  3. **`Bake 3D Silhouettes to 2D Views`** (explicit 3D → 2D projection, opt-in): Renders the 6 orthographic visible surfaces of `editableModel` back into the 6 face `PixelBuffer`s (useful if a user sculpted extensively in 3D and wants matching orthographic sheets), pushed as an undoable snapshot.

---

## 8. Undo / Redo Implications

### 8.1 Inspection of Current System (`history.ts`, `useEditorHistory.ts`, `App.tsx`)

- `EditorHistory` maintains `{ past: EditorSnapshot[], present: EditorSnapshot, future: EditorSnapshot[] }` with `MAX_HISTORY_STEPS = 32` (`history.ts`).
- Each `EditorSnapshot` holds `{ document: ProjectDocument, activeLayerId: Id }`.
- Continuous drag gestures (slider drags in `ThreeSidePanel.tsx` via `threeDDragBaselineDocRef` in `App.tsx`, or 2D `StrokeSession`) use `previewSliderChange` (replaces `present` without pushing to `past`) and `commitDocument(..., { baselineDocument })` upon pointer release to coalesce an entire stroke into **one** undo step.

### 8.2 Memory & History Isolation Analysis

- **2D History Safety:** Standard 2D documents have `doc.volumetric === undefined`. No volumetric allocations occur; 2D strokes never trigger 3D reconstruction or bloat 2D history.
- **Structural Sharing for `16³` Sparse Chunks:**
  - Consider a `64 × 64 × 64` model = `4 × 4 × 4 = 64` chunks max (typically ~15–25 non-empty surface/shell chunks).
  - If stored as a dense flat `Uint8Array(64³ * 4)`, each snapshot would be `1 MB`; 32 undo steps = `32 MB` RAM and `~42 MB` base64 JSON in `persistence.ts`, breaking the `1,500,000` char `localStorage` mirror!
  - With **chunked copy-on-write (`chunks: Record<string, VoxelChunk>`)**:
    - An edit to 1 voxel or 1 brushstroke modifies only **1–4 chunks** (`16 KB–64 KB` each) and **reuses object references** for the other 60 untouched `VoxelChunk` objects across all 32 `past` snapshots!
    - For uniform solid interior chunks (`uniformRgba !== null`), memory is **~64 bytes** instead of `16,384 bytes` (`256×` savings!).
- **2D vs. 3D Undo Coalescing:**
  - 3D raycast strokes (paint/add/erase drag) must use a `VolumetricStrokeSession` (mirroring 2D `StrokeSession` & `threeDDragBaselineDocRef`): preview chunks mutate ephemeral viewport state / `present` during `pointermove`, and **one** `commitDocument` call runs on `pointerup` with an explicit label (`"3D Paint"`, `"Add Voxel"`, `"Erase Voxel"`, `"Rebuild Volumetric 3D"`).
  - `activeFaceId` (which 2D orthographic view is focused) is **UI navigation state** (like `activeView`), NOT stored inside `ProjectDocument` or `EditorHistory`, so switching camera/face tabs never pollutes undo/redo.
- **Serialization Footprint Guardrail (`persistence.ts` & `pxFormat.ts`):**
  - `serializeDocument` converts only `present` (not `past`/`future`), packing non-empty chunks with lightweight RLE or `CompressionStream('deflate')` / `fflate`/zlib (note `pxFormat.ts` already includes pure-TS `zlibCompress`/`zlibDecompress`!). That keeps even a `128³` project well under IndexedDB & `localStorage` limits.

---

## 9. Mobile UX Considerations

Inspected from `useWorkspaceMode.ts`, `MobileTopBar.tsx`, `MobileContextualDock.tsx`, and `bottomDockLayout.ts`:

1. **Zero Bloat in Default 2D Workspace:**
   - When `doc.volumetric` is absent or the user stays in `activeView === '2d'` without volumetric mode enabled, **zero volumetric controls** appear in `TopHudBar`, `MobileTopBar`, `ContextActionRail`, or `MobileContextualDock`.
2. **Switching Between Six-View Drawing and 3D Preview:**
   - **Desktop (`'2d' | 'split' | '3d'`)**: Inside `'2d'` or `'split'` when a project has volumetric 3D enabled, a compact floating/docked **6-Face Switcher Strip** (`Front | Back | Right | Left | Top | Bottom`) lets the user switch which orthographic face the standard 2D Pixel Canvas is currently editing—preserving all existing PXLB 2D brushes, symmetry, palette, onion/reference overlay, and zoom/pan!
   - **Mobile**: Instead of forcing desktop split-screen (`split` collapses awkwardly on narrow portrait screens), provide a **1-tap `2D Faces ↔ 3D Preview` pill/button** or integrate face selection into a compact scrollable bar under `MobileTopBar` (only when Volumetric mode is active for the document), plus a dedicated `Volumetric` tab or quick toggle in `MobileContextualDock` rather than floating side panels (`ThreeSidePanel` hides behind `sidePanelOpen` toggle).
3. **Touch Gesture Disambiguation in 3D Viewport:**
   - `ThreeCanvasViewport.tsx` uses Three.js `OrbitControls`. On touch devices, single-finger drag defaults to Orbit.
   - If 3D raycast editing is active on mobile, single-finger drag cannot simultaneously orbit AND paint!
   - **Solution:** Explicit compact mode toggle in viewport action strip:
     - **`Orbit` (Default)**: 1-finger orbit, 2-finger pinch-zoom & pan. Tapping a voxel optionally selects/inspects face without mutating geometry.
     - **`Paint / Add / Erase` Tool Active**: 1-finger tap/drag performs raycast voxel edit (`raycastVoxelHit`); **2-finger touch** immediately yields to `OrbitControls` pinch-zoom/pan/rotate (matching standard mobile 3D sculpt UX).
4. **Progressive Disclosure:**
   - Reconstruction algorithm options, conflict resolution, interior fill, and future `Angular`/`Rounded` geometry quality controls live inside a collapsible `"Advanced Volumetric Settings"` `DisclosureGroup` (desktop `ThreeSidePanel` / mobile bottom sheet), hidden by default. Primary mobile UI exposes only: **Face Selector (F/B/R/L/T/B)**, **Orbit vs Paint/Add/Erase**, **Sync / Rebuild**, and **Export GLB**.

---

## 10. Performance Risks & Benchmark Plan

### 10.1 Identified Performance Risks

1. **Main-Thread Blocking at Higher Resolutions (`64³`–`128³`):**
   - Naive `128³ = 2,097,152` voxel iteration inside React `useMemo` or main thread would stall 60fps UI interactions and crash mobile Safari tabs.
   - **Mitigation:** Run both reconstruction (`Layer 2`) and greedy meshing (`Layer 3`) inside a dedicated module Web Worker (extending `threeWorker.ts` / `volumetricWorker.ts`). Fix the existing `threeWorkerClient.ts` pattern so large typed arrays are **transferred via `[buf.buffer]`** in both directions (or chunk-diffed) and superseded jobs cancel cleanly via monotonic `jobId`.
2. **Full Reconstruction on React Re-Render:**
   - **Mitigation:** Memoize against `sync.sourceDigest` (not `documentModel` object identity), debounce continuous 2D strokes/slider drags (`~50ms–100ms` preview or on stroke commit), and separate material/camera updates from geometry rebuilds (just as `ThreeCanvasViewport.tsx` already separates roughness/metalness/wireframe updates).
3. **Full Remesh on Single-Voxel 3D Edit:**
   - **Mitigation:** `16 × 16 × 16` chunked meshing. Editing 1 voxel at `(vx, vy, vz)` dirties only 1 chunk (or up to 4–7 chunks if `(vx, vy, vz)` touches a chunk border where neighbor visibility culling changes). Each `16³` chunk meshes in sub-millisecond time and uploads only its own `THREE.Mesh` buffer inside the group!
4. **WebGL Resource Leaks:**
   - **Mitigation:** Every replaced chunk `BufferGeometry`, `Material`, and `Texture` must be disposed via `disposeObject3D` immediately upon chunk replacement and on viewport unmount. Verify geometry/program/texture counts via `renderer.info.memory` in integration tests.
5. **Bundle Bloat on Initial 2D Landing Page:**
   - **Mitigation:** Preserve `React.lazy` for `ThreeCanvasViewport` and dynamic `import()` for GLB export. Add a Vite manual/codeSplitting group for `'vendor-three'` in `apps/studio-web/vite.config.ts` and ensure `@pxlb/studio-web`'s initial 2D entry imports **zero** `three` modules and **zero** heavy geometry builders.

### 10.2 Benchmark Plan (To Be Executed in Phases 3, 4, & 8)

> **Note:** No runtime benchmarks have been executed in Phase 1. The following benchmark suite (mirroring `packages/engine/src/*.perf.test.ts`) must be implemented and measured on both desktop Node/Chromium and throttled mobile-class profiles (`4× CPU slowdown` / mobile viewport) before claiming performance targets:

| Benchmark Suite | Grid Sizes | Metrics to Measure |
|---|---|---|
| `reconstruction.perf.test.ts` | `16³`, `32³`, `64³`, `128³` | Wall-clock time (ms), peak allocated heap (MB), output non-empty chunk count |
| `meshing.perf.test.ts` | `16³`, `32³`, `64³`, `128³` (checkered worst-case vs character model) | Greedy vs naive culled quad/triangle reduction ratio (`%`), full mesh time (ms), single-chunk dirty update time (ms), typed-array byte footprint |
| `viewport-fps.e2e.ts` | `32³`, `64³` during continuous orbit & raycast stroke | Frame time p50/p95 (`fps`), `renderer.info.memory.geometries` stability (zero leak after 50 edits) |
| `glb-export.perf.test.ts` | `32³`, `64³`, multi-frame animated (if applicable) | `GLTFExporter` serialization time (ms), `.glb` byte size (vertex-color vs palette-texture) |

---

## 11. GLB Export Feasibility (Layer 6)

### 11.1 Integration with Existing `export3d.ts`

`apps/studio-web/src/editor/three/export3d.ts` already uses Three.js `GLTFExporter` (`three/examples/jsm/exporters/GLTFExporter.js`) with binary `{ binary: true }` output and disposes temporary export groups in `finally`. Existing tests in `geometryBuilder.test.ts` already parse the binary glTF header (`0x46546C67`, version `2`) and JSON chunk.

### 11.2 Critical Technical Requirements for Volumetric GLB

1. **Texture Sharpness & Material Modes:**
   - **`'vertex'` mode**: Uses linear `COLOR_0` (`Float32Array` RGB or RGBA) with `MeshStandardMaterial({ vertexColors: true, map: null })`. Maximum compression under greedy meshing, zero texture overhead. Note: Some external DCC viewers (e.g., certain mobile AR viewers) ignore `COLOR_0` unless enabled—therefore **`'palette-texture'` mode should be supported alongside `'vertex'`**.
   - **`'palette-texture'` mode**: Builds a padded swatch texture via `createPixelAtlasTexture` (`THREE.NearestFilter`, `generateMipmaps = false`, `THREE.SRGBColorSpace`), ensuring `UV` attributes point to exact texel centers `(u_k + 0.5) / texW`. `GLTFExporter` serializes PNG image + glTF sampler `{ magFilter: 9728 (NEAREST), minFilter: 9728 (NEAREST) }` automatically when `magFilter`/`minFilter` are `NearestFilter` and `generateMipmaps === false`.
2. **Transparency Handling:**
   - Split opaque (`alpha === 255` -> `alphaMode: 'OPAQUE'`, `transparent: false`) and translucent (`0 < alpha < 255` -> `alphaMode: 'BLEND'`, `transparent: true`) into distinct primitives/meshes, matching PXLB's existing dual-pass convention.
   - Ensure `alphaCutoff` / cutout support is cleanly selectable if game engines (Unity/Godot) prefer `MASK` over `BLEND` for crisp cutout edges.
3. **Orientation, Scale & Pivot Normalization:**
   - **Y-up**: glTF 2.0 specification natively mandates `+Y` up, `+X` right, `+Z` forward—exact match with PXLB's volumetric world space!
   - **Scale**: Existing preview normalizes `4.0 / max(W, H, D)` units (arbitrary 4-meter preview box). For game-ready GLB export, expose an explicit `exportUnitScale` option (e.g. `0.0625` = 16 voxels/meter, `0.1` = 10 cm/voxel, or `1.0` = 1 meter/voxel) with **`0.1m` per voxel or normalized `1.0m` height** documented clearly, plus optional **pivot grounding** (`minY = 0` so characters stand on the floor at `(0, 0, 0)` instead of buried half below Y=0!).
4. **Standalone Validation Gate (Not Download-Only):**
   - Automated tests MUST round-trip every exported `.glb` buffer through:
     - Binary header & JSON chunk parser (`0x46546c67`, version `2`, valid bufferView byte lengths & accessors),
     - Three.js `GLTFLoader` re-import check (verifying `Box3` bounds, non-NaN normals, material `map.magFilter === THREE.NearestFilter`, `alphaMode`), and
     - Schema/validator check (e.g. `gltf-validator` CLI or `@gltf-transform/core` Node validation in dev/CI test check + manual check in an independent viewer like glTF Report / Blender / Godot).

---

## 12. Phased Implementation Roadmap (Phases 1–8)

| Phase | Scope & Deliverables | Target Package / Directory | Mandatory Verification Gate |
|---|---|---|---|
| **Phase 1 (Current)** | Architecture inspection, feasibility analysis, coordinate spec, data model design | `audit/volumetric-3d/` | User review & explicit approval |
| **Phase 2** | `@pxlb/volumetric` scaffold, versioned `VolumetricProjectData`, validation, `.px` `PXVL` / JSON serialization compatibility, 6-face coordinate engine | `packages/volumetric/src/{document,coordinates,serialization}` + `packages/document` optional field | Coordinate & serialization Vitest suites, `npm run check` (`guard:boundaries`) |
| **Phase 3** | Deterministic 6-axis reconstruction engine (visual hull, incomplete/mirrored faces, conflict resolution, interior fill, transparency) + perf benchmarks | `packages/volumetric/src/{voxel,reconstruction}` | Reconstruction unit + benchmark suite (`16³..128³`) |
| **Phase 4** | 6-neighbor face culling, true 2D-slice 3D greedy mesher (`16³` chunked), palette-swatch UV & vertex-color modes, CCW winding/normals checks | `packages/volumetric/src/meshing` + Three geometry adapter | Meshing correctness & geometry-reduction benchmark vs unmerged baseline |
| **Phase 5** | Lazy-loaded Volumetric 3D Viewport integration inside `ThreeCanvasViewport` / `bottomDockLayout`, 6-face orthographic canvas switcher in 2D/split, mobile toggle | `apps/studio-web/src/editor/volumetric/viewport` + existing `workspace` hooks | Responsive desktop & mobile UI + zero 2D regression tests |
| **Phase 6** | 3D raycast paint/add/remove/color-replace, `VolumetricStrokeSession` undo coalescing, 5-stage 2D↔3D sync & divergence UI (`Rebuild` / `Keep` / `Bake`) | `packages/volumetric/src/editing` + `apps/studio-web/src/editor/volumetric` | 6-direction raycast, undo/redo, & sync state-machine tests |
| **Phase 7** | Volumetric `.glb` export (vertex colors & crisp embedded palette texture, transparency, grounded pivot/scale) + `GLTFLoader` & validator round-trip | `apps/studio-web/src/editor/three/export3d.ts` + `ExportModal.tsx` | Automated GLB binary/JSON/`GLTFLoader` + external viewer validation |
| **Phase 8** | Optional `angular` (slope/chamfer) & `rounded` (EDT profile inflation) geometry profiles + Web Worker optimization & mobile FPS profiling | `packages/volumetric/src/meshing` + `apps/studio-web/src/editor/three/threeWorker.ts` | Profile silhouette fidelity & mobile benchmark report |

*(Each phase requires a dedicated completion report and verification run before moving to the next.)*

---

## 13. Risk Register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| **R1** | Boundary violation if `three` leaks into `@pxlb/volumetric` | Medium | High | Enforce strict `guard:boundaries` check on `packages/volumetric` (no `three`/`react`/DOM imports); isolate Three.js adapters in `apps/studio-web`. |
| **R2** | 32-step `EditorHistory` RAM exhaustion / `localStorage` 1.5MB overflow from large voxel volumes | High | High | Use copy-on-write `16³` `VoxelChunk` structural sharing + uniform-chunk RLE + zlib/base64 compression on persistence. |
| **R3** | Silent overwrite of user 3D sculpts by automatic 2D reconstruction | Medium | Critical | Explicit `reconstructedModelRevision !== modelRevision` divergence lock; auto-rebuild strictly disabled once diverged until user confirms. |
| **R4** | Inverted normals / inside-out triangles on one of the 6 face orientations | Medium | High | Explicit mathematical cross-product check (`tangentU × tangentV === normal`) + automated signed-volume / ray-hit unit tests on all 6 axes. |
| **R5** | Blurry textures or wrong colors in exported `.glb` (sRGB vs Linear mismatch, mipmap bleeding) | Medium | High | Apply `srgbToLinear` strictly for `COLOR_0`; `NearestFilter` + `generateMipmaps: false` + 2px gutter on `SRGBColorSpace` textures; verify with `GLTFLoader`. |
| **R6** | Visual hull limitations frustrate users on concave shapes | High | Medium | Document silhouette hull limits in UI help/tooltips + provide fast 3D carve/erase raycast tools in Phase 6 + optional distance carving later. |
| **R7** | WebGL context loss or 3D bundle weight regressing mobile 2D load times | Medium | High | Keep `React.lazy` & dynamic `import()` behind `NEXT_PUBLIC_PXLB_3D_ENABLED` and volumetric view activation; dispose chunk geometries on every swap. |
| **R8** | Unaligned coordinate flips between `-Z`/`-X`/`-Y` 2D canvases and 3D viewport | High | High | Freeze Section 4.2 table as single source of truth; verify 100% of face seams & axis symmetries in Phase 2 unit tests before building UI. |

---

## 14. Test Strategy

All tests will run via `npm test` (Vitest) and `npm run test:e2e` (Playwright), gated by `npm run check`:

1. **Coordinate Mapping Suite (`coordinates.test.ts` — Phase 2)**:
   - Round-trip `(vx, vy, vz) → (face, u, v, d) → (vx, vy, vz)` for all `vx, vy, vz` on non-cubic dimensions `(W=12, H=16, D=8)`.
   - Edge/seam adjacency verification (`Front ↔ Right ↔ Back ↔ Left`, `Top ↔ Front`, `Bottom ↔ Front`).
   - Mirror flip identity tests (`Back` ↔ `Front`, `Left` ↔ `Right`, `Bottom` ↔ `Top`).
   - World-space center/corner boundary checks (`W/2, H/2, D/2`) and dimension-resize preservation.
2. **Reconstruction Suite (`reconstruction.test.ts` — Phase 3)**:
   - Simple cube & asymmetric L-bracket across all 6 views.
   - Incomplete views (1 view only, 2 views F+R, 3 views F+R+T) with mirrored vs unbounded policies.
   - Conflicting surface colors at corners/edges validating unoccluded-ray priority.
   - Translucent regions (`alpha = 128`) vs below-threshold transparent holes (`alpha = 0` & `alpha = 10`).
   - Interior fill policies (`solid-nearest-surface`, `solid-core-color`, `hollow-shell`) & documented cavity limitation test.
3. **Greedy Meshing Suite (`meshing.test.ts` — Phase 4)**:
   - Adjacent-voxel interior face culling (0 interior faces emitted in a solid `4×4×4` uniform cube → exact `6` quads = `12` triangles total!).
   - Checkerboard worst-case vs striped/patchy color greedy merging bounds.
   - Opaque/translucent boundary test (no Z-fighting co-planar translucent faces on opaque core).
   - Winding order & outward normal validation across all 6 directions (`dot(cross(p1-p0, p2-p0), expectedNormal) > 0`).
   - UV accuracy test verifying palette-swatch UV lookup lands strictly inside texel center.
4. **3D Editing, Undo/Redo & Sync Suite (`editing.test.ts`, `sync.test.ts` — Phase 6)**:
   - Raycast world hit `(point, faceNormal) → voxel` for `Paint` (hit voxel `- 0.5*eps*n`) vs `Add` (adjacent voxel `+ 0.5*eps*n`) vs `Remove` across all 6 normals, including chunk boundaries (`x = 15 → 16`).
   - 3D stroke coalescing (multi-voxel drag = 1 undo step, clean redo, untouched 2D chunk reference sharing).
   - Non-destructive divergence tests: 3D edit sets `model-diverged`; subsequent 2D edit updates face buffer without clobbering 3D model; explicit `Rebuild` restores sync cleanly inside 1 undoable step.
5. **Compatibility & Serialization Suite (`serialization.test.ts` — Phase 2/6)**:
   - Existing 2D `ProjectDocument` JSON & `.px` files without `volumetric` round-trip with byte-identical 2D behavior.
   - Projects with `volumetric` round-trip through JSON (`persistence.ts`) and binary `.px` (`PXVL` chunk in `pxFormat.ts`).
6. **GLB Export & Viewer Validation Suite (`exportGlb.test.ts` — Phase 7)**:
   - Binary glTF header & JSON schema checks.
   - `THREE.GLTFLoader` round-trip checking scene bounds, orientation (`+Y` up), embedded PNG texture (`NearestFilter` sampler), linear `COLOR_0` accuracy, and `BLEND` transparency.
   - Manual / CI validation with an independent glTF validator (`gltf-validator` / glTF Report).
7. **Playwright E2E (`volumetric-3d.spec.ts` — Phases 5–7)**:
   - Draw across faces in desktop split view & mobile single-view toggle → verify 3D mesh renders → sculpt/paint voxel → verify 2D preservation on divergence → trigger GLB download without console/WebGL errors.
