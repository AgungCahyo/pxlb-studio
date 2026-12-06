# PXLB Studio — Major Workspace & Pixel to 3D Architecture Migration Plan

**Stage:** Stage 1 Deliverable — Architecture Audit & Migration Plan  
**Status:** `AWAITING USER APPROVAL` (No application source files have been modified)  
**Scope:** Migrate PXLB Studio from three modes (`2D`, `2D+3D` / `split`, `3D`) into two workspaces (**Classic 2D** and **Pixel to 3D**) centered on a shared six-surface-to-voxel authoring model.

---

## 1. Executive Summary & Scope Verification

### 1.1 Audit Report Verification
Prior reports in `audit/volumetric-3d/` were checked on disk before inspection:

| Requested Report Path | Exists | Notes |
| --- | --- | --- |
| `audit/volumetric-3d/PHASE5_COMPLETION_REPORT.md` | Yes | Inspected |
| `audit/volumetric-3d/WORKFLOW_RECONSTRUCTION_REPORT.md` | Yes | Inspected |
| `audit/volumetric-3d/ONION_SKIN_AND_LEGACY_CLEANUP_REPORT.md` | Yes | Inspected |
| `audit/volumetric-3d/ONION_SKIN_VISUAL_CORRECTION_REPORT.md` | Yes | Inspected |
| `audit/volumetric-3d/WORKSPACE_MODE_SEPARATION_REPORT.md` | **No** | Not present in repository |
| `audit/volumetric-3d/UNIFIED_3D_PREVIEW_WORKSPACE_REPORT.md` | **No** | Not present in repository |

Additional verified files present in `audit/volumetric-3d/`: `PHASE1_ARCHITECTURE_AND_FEASIBILITY_AUDIT.md`, `PHASE2_COMPLETION_REPORT.md`, `PHASE3_COMPLETION_REPORT.md`, `PHASE4_COMPLETION_REPORT.md`, and `screenshots/`.

### 1.2 Key Architectural Conclusion
The underlying volumetric engine (`@pxlb/document` volumetric types + `@pxlb/volumetric` coordinates, `carve-and-fill` reconstruction, chunked sparse voxel storage, greedy mesher, binary/JSON codecs, and `exportVolumetricDocumentToGlb`) is **already sound, pure, boundary-compliant, and capable of supporting the intended Pixel to 3D workflow**.

The architectural problem lives primarily in the **UI workspace shell and the coexistence of two competing 3D systems**:
1. Entering `'3d'` or `'split'` currently opens the legacy **single-image procedural 3D** generator suite (`extruded`, `inflate`, `lathe`, `layered`, `voxels`, `character` in `ThreeBottomBar` and `ThreeSidePanel`).
2. The six-surface **volumetric engine** (`doc.volumetric`) is hidden behind a secondary toggle button (`data-testid="three-enable-volumetric-btn"`) inside `ThreeBottomBar`, mounts `SixFaceSwitcherStrip` only outside desktop `'3d'` view (`ws.activeView !== '3d'`), and leaves `'3d'` hiding the 2D drawing canvas completely.
3. Because of that history, Classic 2D, procedural 2D-to-3D, and 6-view volumetric are tangled across `TopHudBar`, `MobileTopBar`, `ThreeCanvasViewport`, `ThreeSidePanel`, `ThreeBottomBar`, `ExportModal`, and `App.tsx`.

Simplifying directly to **Classic 2D** and **Pixel to 3D** aligns the workspace UX with the Chickxel-inspired six-surface + live-3D authoring model while preserving `@pxlb/volumetric`, reusing the 2D drawing engine (`faceCanvasBridge.ts`) and `ThreeCanvasViewport`, and safeguarding Classic 2D and `.pxlb` compatibility.

---

## 2. Current Architecture Audit Findings

### A. Workspace Architecture
- **Mode State (`apps/studio-web/src/editor/config/bottomDockLayout.ts`, `state/useToolAndWorkspaceState.ts`)**:
  - `WorkspaceViewMode = '2d' | '3d' | 'split'` persisted in preferences and URL query/hash (`?view=3d`, `#view=split`), gated by `NEXT_PUBLIC_PXLB_3D_ENABLED` (`featureFlags.ts`: defaults `true` in dev/test, `false` in prod unless set).
  - `WorkspaceProfileId = '2d' | '3d'` (`WORKSPACE_PROFILES_VERSION = 2`) where `resolveWorkspaceProfileId('split')` maps to `'2d'`.
  - Both `TopHudBar.tsx` (`data-testid="toggle-3d-view"`) and `MobileTopBar.tsx` render a 3-button segmented control (`2D` / `2D+3D` / `3D`).
- **Layout & Lazy Loading (`apps/studio-web/src/App.tsx`, `styles.css`)**:
  - `ThreeCanvasViewport` is `React.lazy`-loaded and mounted only when `ws.threeDEnabled && ws.activeView !== '2d'`.
  - `#editor-canvas` (`<main className="viewport">`) stays mounted in all modes and is hidden in `.view-3d` via `visibility: hidden; pointer-events: none`.
  - On desktop, `SixFaceSwitcherStrip` only renders when `isVolumetric && ws.activeView !== '3d'`. Consequently, in desktop `'3d'` mode, the user loses the 6-surface editor entirely and sees only the 3D viewport + `ThreeSidePanel` + `ThreeBottomBar`.
- **Feature Flags & Routing (`featureFlags.ts`, `routing.ts`)**:
  - `sanitizeDisabledThreeDLocation` rewrites disabled 3D URLs back to `'2d'`.
  - Notice `ThreeD` gating via `NEXT_PUBLIC_PXLB_3D_ENABLED` controls `toggle-3d-view`, ExportModal 3D tab, and Community publish 3D mode.

### B. Surface Data Architecture (`@pxlb/document` & `@pxlb/volumetric`)
- **Document Model (`packages/document/src/volumetric.ts`)**:
  - `ProjectDocument.volumetric?: VolumetricProjectData` (optional; keeps `projectVersion: 1` untouched for `.pxlb` JSON and `.px` binary via `pxFormat.ts`).
  - `dimensions: { width, height, depth }` clamped to `[MIN_VOLUMETRIC_SIZE, 256]`.
  - `faces: Record<VolumetricFaceId, VolumetricFaceState>` for `front`, `back`, `right`, `left`, `top`, `bottom` with exact face resolutions (`front/back` = `W×H`, `right/left` = `D×H`, `top/bottom` = `W×D`), per-face `visible`, `locked`, `mirrorOpposite`, `mirrorAxis`, `opacity`, `revision`, and `contentHash`.
- **Coordinate System (`packages/volumetric/src/coordinates/faceProjection.ts`)**:
  - Canonical right-handed Y-up space (`+X` right, `+Y` up, `+Z` front).
  - Exact bijective mappings `voxelToFaceCoord`, `faceCoordToVoxel`, `getFaceAxisBasis`, and `getVolumetricFaceResolution` maintain cross-face edge-seam continuity across all 6 faces.
- **Active Face Editing Bridge (`apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts`)**:
  - `buildVolumetricSurfaceSnapshot` creates a synthetic 2-layer `ProjectDocument` (`__vol_backdrop` + `__vol_face_<id>`) mapped cleanly to the active face resolution without mutating Classic 2D `layers` or `cels`.
  - `applySurfaceEditToVolumetricDocument` commits drawn pixels back to `volumetric.faces[faceId]`, checks manual 3D edit sync state, and runs `reconstructDocumentVolumetric` when `autoReconstructOn2DEdit` is active.
  - **Identified Audit Gaps**:
    1. **Destructive Exit vs Mode Switch**: `handleDisableVolumetric()` strips `doc.volumetric` entirely, whereas switching between **Classic 2D** and **Pixel to 3D** workspaces must be non-destructive (leaving Classic 2D clean UI-wise while preserving `doc.volumetric` in the document when returning to Pixel to 3D, or offering an explicit "Reset/Clear 3D Object" only if explicitly chosen).
    2. **Implicit Auto-Mirror Ambiguity**: `enableVolumetricModeOnDocument` enables `mirrorOpposite: true` on `front`, `right`, and `top`, and `resolveEffectiveFaces` mirrors into empty opposite faces during reconstruction. The Canvases UI does not currently label/preview whether a face is `User-drawn`, `Auto-mirrored`, or `Empty`, and clicking an auto-mirrored opposite face shows an empty buffer unless initialized or clearly indicated.
    3. **Seeding & Active Face Dimensions**: Currently switching into `3D` view does not initialize `doc.volumetric` until a separate "Enable Volumetric" button is clicked; in Pixel to 3D, opening the workspace should directly present the 6-surface volumetric object (seeded from 2D artwork on first entry if `doc.volumetric` does not yet exist, with zero destructive mutation to Classic 2D layers/frames).
    4. **Undo/Redo Surface Context**: Undo/redo (`useEditorHistory.ts`) operates on `ProjectDocument`, which preserves face pixel edits in `doc.volumetric`, while UI `activeVolumetricFaceId` currently resets to `'front'` whenever `!isVolumetric`. Undo of an edit on another face works cleanly at document level, and surface switching must preserve `selection`/pending tool cleanly.

### C. Volumetric Engine Evaluation (`@pxlb/volumetric`)
- **Voxel Occupancy & Sparse Chunks (`voxelVolume.ts`)**:
  - Uses `16×16×16` copy-on-write sparse `VoxelChunk`s (`uniformVoxel` fast path or `rgbaBytes` + `originBytes` tracking `'reconstructed' | 'manual' | 'filled'`).
  - Supports opaque & translucent RGBA, indexed8/rgba8 color modes, and manual 3D sculpting/painting that preserves `'manual'` voxels when faces change (`reconstructVolume.ts` preserves manual voxels unless reset).
- **Reconstruction (`reconstructVolume.ts`)**:
  - `'carve-and-fill'` computes half-space intersection of opaque rays across opposite face pairs (`±Z`, `±X`, `±Y`), flood-fills 6-connected exterior air, keeps valid asymmetric surfaces on opposite faces without cross-erasing, resolves color via `axisPriority` + surface proximity (`nearest-surface`), and fills interior via BFS/shell/solid modes.
- **Meshing & Export (`greedyMesher.ts`, `volumetricMeshAdapter.ts`, `export3d.ts`)**:
  - `meshVoxelModelGreedy` performs greedy quad merging on opaque faces plus separate translucent passes, outputting indexed buffers compatible with `THREE.BufferGeometry`.
  - `exportVolumetricDocumentToGlb` exports directly from `doc.volumetric.voxelModel` (and falls back cleanly).
- **Conclusion**: **Preserve `@pxlb/volumetric` intact**. Do NOT replace the voxel engine. Only add lightweight helper selectors if needed (e.g., surface provenance classification, thumbnail rendering helpers, explicit object dimension update helper, refined adjacent-face reference helper).

### D. Existing 3D Preview (`ThreeCanvasViewport.tsx`) Evaluation
- **Can It Be Reused Directly?** **Yes.** `ThreeCanvasViewport.tsx` (1,935 lines) already contains:
  - Single WebGL `THREE.WebGLRenderer`, OrbitControls / camera damping, preset camera angles (`front`, `back`, `left`, `right`, `top`, `bottom`, `3/4` isometric, reset, grid, wireframe, lighting & material finish), and resize observer.
  - Volumetric raycasting (`rayNormalToVolumetricFaceId`, direct voxel paint/erase/eyedropper, face click selection `onSelectVolumetricFace`).
  - Volumetric mesh consumption (`buildVolumetricThreeGroup`) and GLB export trigger.
- **Current Coupling Issues to Fix**:
  - `ThreeCanvasViewport` currently owns and renders `ThreeSidePanel` (1,303 lines of mostly legacy procedural controls) and `ThreeBottomBar` (procedural generator switcher, bevel/inflate/lathe controls).
  - It unmounts completely whenever `activeView === '2d'`, losing camera angle unless persisted/rehydrated cleanly.
  - In Stage 4–5, `ThreeCanvasViewport` should be refactored to strip the coupled `ThreeBottomBar`/`ThreeSidePanel` chrome so the Pixel to 3D workspace controls layout cleanly across the left Canvases panel, center Drawing Surface, right 3D Preview pane, and bottom Contextual Tools / Properties bar without creating a second Three.js renderer.

### E. Legacy Systems Identified
Inspected all usages across `apps/studio-web/src` and `apps/studio-web/e2e`:
1. **`split` (`2D+3D`) Mode Plumbing**: `WorkspaceViewMode` `'split'` in `bottomDockLayout.ts`, `TopHudBar.tsx`, `MobileTopBar.tsx`, `featureFlags.ts`, `routing.ts`, `workspaceProfiles.test.ts`, `featureFlags.test.ts`, `styles.css`.
2. **Legacy Single-Image Procedural 3D UI & Generators**:
   - UI: `ThreeBottomBar.tsx`, `ThreeSidePanel.tsx`, `CharacterReconstructionSection.tsx`, bevel curve editor UI in `styles.css` (`.three-bevel-*`, etc.).
   - Engines: `editor/three/bevel.ts`, `inflate.ts`, `lathe.ts`, `characterAnalysis.ts`, `characterBuilder.ts`, `baseLayerDetection.ts`, `snapshotBuilder.ts`, `threeWorker.ts`, `threeWorkerClient.ts`, `geometryBuilder.ts` (note: check `export3d.ts` & `useCommunityBridge.ts` usage before pruning — `useCommunityBridge.ts` currently uses `exportDocumentToGlb` for procedural `threeD` rather than `exportVolumetricDocumentToGlb`!).
   - Settings/Roles UI: `showThreeDRoles` in timeline (`App.tsx:1650`) exposing `layerRoles` (`inherit`, `surface-detail`, `part`, `exclude`) which belonged strictly to single-image multi-layer 3D reconstruction.
3. **Indiscriminate 5-Face Onion Skin Defaults**: `DEFAULT_VOLUMETRIC_ONION_SKIN_SETTINGS` in `crossViewOverlay.ts` turns on all 6 faces (`front/back/right/left/top/bottom: true`) plus alignment guides simultaneously, creating visual clutter (as noted in Section 8 of the task brief).
4. **Legacy E2E Tests**:
   - `e2e/editor.spec.ts`: `DUAL-2D3D-001`, `DUAL-2D3D-002`, `HYBRID-2D3D-001`, `CHAR-3D-001` test procedural single-image 3D and `'split'` mode.
   - `e2e/volumetric-workflow.spec.ts` and `e2e/volumetric-onion-visual.spec.ts`: click `three-enable-volumetric-btn` inside the old `'3d'` toolbar.
   - `e2e/three-d-production-flag.spec.ts`: checks `toggle-3d-view` and `'3d'` URL params.

---

## 3. Feature & Module Classification Matrix

| Area / Module | Classification | Rationale & Action |
| --- | --- | --- |
| `@pxlb/document` (`volumetric.ts`, `types.ts`, `validation.ts`) | **REUSE / MODIFY (Minimal)** | Preserve `VolumetricProjectData` schema, `ProjectDocument.volumetric`, and `projectVersion: 1`. Add/retain optional backward-compatible fields only if needed (never break old `.pxlb` loads). Keep `Project3DSettings` type for `.pxlb` deserialization tolerance. |
| `@pxlb/volumetric` (coordinates, voxel chunks, reconstruct, greedy mesher, binary/JSON) | **REUSE / MODIFY (Extend)** | Core voxel & 6-face engine fits the Chickxel-style workflow natively. Add pure helpers for surface provenance (`user-drawn` / `auto-mirrored` / `empty`) and optional face thumbnail / mirror materialization without mutating existing coordinate math. |
| `@pxlb/engine` & PXLB 2D Canvas Engine | **REUSE** | Keep Classic 2D engine completely untouched; Pixel to 3D draws through the exact same canvas & tool pipeline. |
| `apps/studio-web/src/editor/pxFormat.ts` & `persistence.ts` | **REUSE** | Already encodes/decodes `doc.volumetric` in `.px` and `.pxlb.json` cleanly while preserving pure 2D files. |
| `apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts` | **REUSE / MODIFY** | Continue bridging active face ↔ PXLB 2D canvas. Enhance to initialize `doc.volumetric` safely on Pixel to 3D entry, materialize auto-mirrored content cleanly when user starts editing or toggling provenance, and keep Classic 2D layers isolated. |
| `apps/studio-web/src/editor/volumetric/volumetricMeshAdapter.ts` | **REUSE** | Already converts `VolumetricVoxelModel` greedy meshes to `THREE.Group` with vertex colors & translucency. |
| `apps/studio-web/src/editor/three/export3d.ts` | **REUSE / MODIFY** | Reuse `exportVolumetricDocumentToGlb` for GLB export. Update `useCommunityBridge.ts` to prefer `exportVolumetricDocumentToGlb` when `documentModel.volumetric` exists. |
| `ThreeCanvasViewport.tsx` | **MODIFY** | Reuse WebGL renderer, camera, presets, voxel paint/erase/eyedropper, and face click picking directly. Decouple `ThreeSidePanel` & `ThreeBottomBar` so Pixel to 3D places controls in the unified 3-zone layout and keeps the 3D scene alive across face switches. |
| `crossViewOverlay.ts` & `CanvasViewportOverlays.tsx` | **MODIFY / SIMPLIFY** | Stop defaulting all 5 opposite/orthogonal faces to `true`. Rework into clean **Adjacent / Opposite Surface Reference** presets (off by default or active-adjacent edges + optional opposite ghost), keeping overlays non-destructive. |
| `SixFaceSwitcherStrip.tsx` & `VolumetricSideControls.tsx` | **REPLACE / EVOLVE** | Replace the cramped floating strip (`SixFaceSwitcherStrip`) + buried side panel (`VolumetricSideControls`) with the structured Pixel to 3D **Canvases Panel** (6 live thumbnail surface cards + provenance badges + **Mini-map** cube/net diagram + **Dimensions** `W × H × D`) and **Contextual Tools / Properties** bar. |
| `TopHudBar.tsx`, `MobileTopBar.tsx`, `bottomDockLayout.ts`, `featureFlags.ts`, `routing.ts`, `useToolAndWorkspaceState.ts` | **MODIFY** | Replace 3-way (`2D` / `2D+3D` / `3D`) mode switcher with clean 2-workspace switcher (**Classic 2D** / **Pixel to 3D**). Gracefully migrate persisted `'split'` -> `'3d'` (or `'2d'` when 3D flag disabled). Keep `WorkspaceLayoutProfile` isolated so Classic 2D docks/timeline stay untouched. |
| `ExportModal.tsx` (3D tab) | **MODIFY** | When in volumetric/Pixel to 3D (or `doc.volumetric` present), focus the 3D export tab on the shared volumetric model (`W×H×D`, voxel count, material finish, GLB download) and remove legacy procedural generator overrides when superseded. |
| `ThreeBottomBar.tsx`, `ThreeSidePanel.tsx`, `CharacterReconstructionSection.tsx` | **REMOVE** (Stage 6) | Procedural single-image 3D inspector & bottom bar replaced by the Pixel to 3D workspace. |
| `editor/three/{bevel,inflate,lathe,characterAnalysis,characterBuilder,baseLayerDetection,snapshotBuilder,geometryBuilder,threeWorker,threeWorkerClient}.ts` | **REMOVE / DEFER** | Remove procedural generators & `showThreeDRoles` timeline badges in Stage 6 once `useCommunityBridge.ts`, `ExportModal.tsx`, and tests no longer reference them; retain `Project3DSettings` type tolerance in `@pxlb/document` + `normalizeProject3DSettings` only if needed for backward-compatible parsing of older `.pxlb` files (`settings.ts` minimal sanitizer or inline tolerance). |
| Community 3D publish (`useCommunityBridge.ts`) | **MODIFY** | Export `doc.volumetric` via `exportVolumetricDocumentToGlb` when publishing 3D from Pixel to 3D. |

---

## 4. Corrected Document & Surface Architecture

```text
                       ProjectDocument (.pxlb / .px)
                     ┌──────────────┴──────────────┐
       Classic 2D State                     Shared Pixel to 3D Object
   (layers, frames, cels,              (doc.volumetric: VolumetricProjectData)
    effects, timeline,                 ┌──────────────┼──────────────┐
    guides)                            │              │              │
                                  Dimensions      6 Surfaces     Voxel Volume
                                  (W × H × D)    (Front..Bottom) (16³ COW Chunks)
                                                      │              │
                                                      └──────┬───────┘
                                                             ▼
                                                Reconstructed / Edited Mesh
                                                 ├── Live 3D Preview (ThreeCanvasViewport)
                                                 └── Binary GLB Export (exportVolumetricDocumentToGlb)
```

### Key Document & Synchronization Rules
1. **Strict Separation Without Data Loss**:
   - Entering **Pixel to 3D** on a pure 2D project attaches `doc.volumetric` (defaulting to the document's `W × H` and sensible `depth`, seeding `front` from the composited 2D artwork if non-empty, or starting clean) **without modifying or overwriting** Classic 2D `layers`, `frames`, or `cels`.
   - Switching back to **Classic 2D** switches `activeView` to `'2d'` **without deleting `doc.volumetric`**, and hides all volumetric/3D UI. Switching back to **Pixel to 3D** restores the exact 6 surfaces, active surface selection, dimensions, and voxel model.
2. **Surface Coordinate & Volume Mapping**:
   - Preserve `@pxlb/volumetric`'s canonical right-handed Y-up coordinate system and `faceCoordToVoxel` / `voxelToFaceCoord` projections (`front/back`: `W×H`, `left/right`: `D×H`, `top/bottom`: `W×D`).
   - All 6 surfaces share `(width, height, depth)` and resize cohesively via `resizeVolumetricDimensions` (preserving existing pixels & alignment, never arbitrarily cropping drawn faces when switching faces).
3. **Explicit Surface Provenance & Non-Destructive Auto-Generation**:
   - Classify each of the 6 surfaces clearly in UI & metadata selectors:
     - **User-Drawn**: Surface contains user-painted pixels (`hasPaintedPixels` & `revision > 0`). Never overwritten by automatic reconstruction or mirroring.
     - **Auto-Mirrored / Generated**: Surface buffer is currently empty, while its opposite face (`mirrorOpposite === true`) or reconstruction supplies symmetric preview voxels. Explicitly labeled **Auto** in the Canvases panel, and materialized into editable pixels on demand (e.g., if the user starts drawing on that face or clicks "Customize / Copy Mirror") rather than silently clobbering user work.
     - **Empty**: No painted pixels and no active mirror source.
4. **Surface Edits <-> 3D Voxel Synchronization**:
   - 2D surface strokes route through `buildVolumetricSurfaceSnapshot` -> `applySurfaceEditToVolumetricDocument` -> `reconstructDocumentVolumetric` (`carve-and-fill`, `solid`/`shell`/`hollow`) -> live greedy mesh update in `ThreeCanvasViewport`.
   - Direct 3D voxel paint/erase in the 3D Preview updates `voxelModel` (`manual` origin) and optionally projects/updates affected boundary surfaces cleanly without losing manual sculpting (unless the user runs explicit Reconstruct).

---

## 5. Two-Workspace UI Architecture

### 5.1 Workspace Switching
- **Top Bar (`TopHudBar.tsx` / `MobileTopBar.tsx`)**: Replace the 3-way `[2D | 2D+3D | 3D]` control with a clean 2-workspace segmented switcher: **`Classic 2D`** and **`Pixel to 3D`**.
- **Feature Flag Behavior**: If `NEXT_PUBLIC_PXLB_3D_ENABLED` resolves `false`, only Classic 2D is available and no 3D UI/tabs appear. Legacy `'split'` URLs or stored preferences resolve cleanly (`'3d'` when 3D enabled, `'2d'` when disabled).

### 5.2 Classic 2D Workspace (`activeView === '2d'`)
- Preserves the exact existing classic editor layout, tools, layers, timeline, palette, effects, preview window, reference board, and `.pxlb`/`.px` workflows.
- **Strict Isolation**: Zero 6-face selectors, zero volumetric mini-map, zero volumetric onion skin overlays, zero 3D preview, zero 3D reconstruction or geometry controls, and zero `threeDRoles` timeline badges.

### 5.3 Pixel to 3D Workspace (`activeView === '3d'`)

Desktop conceptual 3-column authoring layout using PXLB's existing bevel/theme design tokens (`styles.css` CSS variables):

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  TOP HUD BAR (File · Tools · Title · [ Classic 2D | Pixel to 3D ] · Export)│
├───────────────────┬─────────────────────────────────┬──────────────────────┤
│ LEFT: CANVASES    │ CENTER: DRAWING SURFACE         │ RIGHT: 3D PREVIEW    │
│                   │                                 │                      │
│ • 6 Surface Cards │   Active Surface Canvas         │  Reused WebGL        │
│   Front / Back    │   (#editor-canvas + overlays)   │  ThreeCanvasViewport │
│   Left  / Right   │                                 │                      │
│   Top   / Bottom  │   Zoom / Pan / Pixel Grid /     │  Orbit / View Presets│
│   (thumb + badge) │   Selective Onion Reference     │  Front/Back/L/R/T/B  │
│                   │                                 │  Isometric / Reset   │
│ • Spatial Mini-map│   Existing Drawing Tools Rail   │  Voxel Brush/Eraser  │
│   (3D/Net cube of │   & Shared Palette Dock         │  Finish / Lighting   │
│    6 surfaces)    │                                 │  Quick GLB Export    │
│ • Dimensions      │                                 │                      │
│   W × H × D       │                                 │                      │
├───────────────────┴─────────────────────────────────┴──────────────────────┤
│ BOTTOM: CONTEXTUAL TOOLS / PROPERTIES                                      │
│  Surface Actions (Mirror Opposite, Visible, Lock, Clear/Seed) •            │
│  Onion Skin Reference Mode (Off / Adjacent / Opposite / Opacity) •         │
│  Reconstruction (Algorithm, Interior Fill, Reconstruct Now, Sync Status)   │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Mobile / Narrow Viewport (`< 768px` / `workspace-mobile`)**:
  - Compact top switcher (`Classic 2D | Pixel to 3D`), horizontal scrollable 6-surface strip + mini-map trigger, segmented switch or collapsible drawer between **Draw Surface** and **3D Preview** (or stacked split in portrait/landscape), and shared mobile tool strip/palette.
- **Refined Onion Skin / Cross-View Reference (`crossViewOverlay.ts`)**:
  - Disabled or scoped by default rather than rendering all 5 faces simultaneously.
  - Intentional modes: `Off` | `Adjacent Seams` (highlights only edge-sharing neighboring faces along shared borders) | `Opposite Ghost` (soft silhouette of opposing face for back/side alignment) | `Custom Faces`, plus adjustable opacity & seam guides. Never modifies pixel buffers.

---

## 6. Staged Migration Roadmap (Stages 2–7)

> **Execution Gate**: Stages 2–7 will only begin after explicit user approval of this Stage 1 Migration Plan.

### Stage 2 — Document & Surface Architecture Corrections
- Add pure selectors & helpers in `@pxlb/volumetric` and `faceCanvasBridge.ts` for:
  - Surface provenance (`'user-drawn' | 'auto-mirrored' | 'empty'`) + optional seeding from Classic 2D composited artwork without modifying Classic 2D layers.
  - Non-destructive Classic 2D ↔ Pixel to 3D switching (never deleting `doc.volumetric` when entering Classic 2D).
  - Resizing `W × H × D` cleanly across all 6 surfaces (`resizeVolumetricDimensions`).
  - Surface thumbnail extraction for the Canvases panel & Mini-map.

### Stage 3 — Two-Workspace State, Routing & Feature Flag Migration
- Update `WorkspaceViewMode` to `'2d' | '3d'`, map any persisted/URL `'split'` cleanly.
- Update `TopHudBar`, `MobileTopBar`, `routing.ts`, `featureFlags.ts`, `useToolAndWorkspaceState.ts`, and `WorkspaceLayoutProfile` (`bottomDockLayout.ts`).
- Enforce complete Classic 2D UI isolation (remove `showThreeDRoles` and hide volumetric overlays/strips whenever `activeView === '2d'`).

### Stage 4 — Pixel to 3D Workspace UI (Canvases + Drawing Surface + 3D Preview)
- Build the **Canvases Panel** (6 live thumbnail surface cards with clear active/drawn/auto-mirrored/empty badges, spatially meaningful **Mini-map** showing all 6 faces & orientation, inline `W × H × D` Dimensions control).
- Integrate the **Central Drawing Surface** reusing `#editor-canvas`, existing tools, brush/opacity rail, selection, fill, undo/redo, and shared palette inside the Pixel to 3D center column.
- Decouple `ThreeCanvasViewport` from `ThreeSidePanel`/`ThreeBottomBar` and embed it cleanly in the right **3D Preview** column with camera presets (`3/4`, `Front`, `Back`, `Left`, `Right`, `Top`, `Bottom`, `Reset`), grid toggle, voxel inspect/paint/erase, material finish, and GLB export.
- Implement the bottom **Contextual Tools / Properties** bar for active surface mirror/visibility, reconstruction controls, and refined Onion Skin.

### Stage 5 — Live Sync, Refined Onion Skin & Responsive Polish
- Simplify `crossViewOverlay.ts` presets (`Adjacent Seams`, `Opposite Ghost`, `Custom`) so references are clear and non-cluttered.
- Ensure live debounced/responsive synchronization between surface strokes, voxel reconstruction, surface thumbnails, Mini-map, and 3D Preview without losing camera orbit across face switches.
- Verify desktop (`1440×900`, `1280×800`) and mobile (`390×844`) responsive layout with zero overlap or horizontal overflow.

### Stage 6 — Proven-Unnecessary Legacy Cleanup
- Remove deprecated procedural 3D UI (`ThreeBottomBar.tsx`, `ThreeSidePanel.tsx`, `CharacterReconstructionSection.tsx`) and obsolete `'split'` / `three-enable-volumetric-btn` handlers.
- Update `useCommunityBridge.ts` and `ExportModal.tsx` to use the unified volumetric GLB pipeline when `doc.volumetric` is present, then safely remove unused procedural geometry modules (`bevel.ts`, `inflate.ts`, `lathe.ts`, `characterAnalysis.ts`, `characterBuilder.ts`, `baseLayerDetection.ts`, `snapshotBuilder.ts`, `threeWorker.ts`, `threeWorkerClient.ts`, `geometryBuilder.ts`) once confirmed zero live imports remain.
- Preserve `.pxlb` tolerance for loading older files containing `threeD` metadata and preserve all historical files in `audit/volumetric-3d/`.

### Stage 7 — Full Verification & Migration Report
- Update unit/integration/E2E test suites for the two-workspace & 6-surface Chickxel-style workflow.
- Run full `npm run check` (`tsc`, `guard:boundaries`, `vitest`), `npm run build`, and Playwright desktop + mobile suites.
- Produce `audit/volumetric-3d/MAJOR_WORKSPACE_MIGRATION_REPORT.md` using verified evidence statuses (`IMPLEMENTED`, `TESTED`, `VERIFIED`, `PARTIALLY VERIFIED`, `BLOCKED`).

---

## 7. Data Compatibility, Risks & Testing Strategy

### 7.1 Backward & Format Compatibility
- **`.pxlb` JSON & `.px` Binary**: Keep `projectVersion: 1`. Classic 2D files load and save without adding `volumetric` unless the user opens Pixel to 3D. Existing volumetric `.pxlb`/`.px` files deserialize cleanly via `deserializeVolumetricProjectData` and `decodeVolumetricBinary`. Older files with `threeD` JSON fields remain parseable without crashing.
- **LocalStorage Preferences**: `normalizeWorkspacePrefs` and `resolveInitialWorkspaceViewFromEnvironment` map legacy `activeView: 'split'` safely; `WORKSPACE_PROFILES_VERSION` remains compatible so user Classic 2D dock customizations are not wiped.

### 7.2 Key Risks & Mitigations
| Risk | Impact | Mitigation |
| --- | --- | --- |
| Auto-mirrored face silently overwrites manual opposite edits | High (Data Loss) | Enforce `resolveEffectiveFaces` precedence: user-drawn pixels on opposite face always win; mark state explicitly in UI and require explicit user action to mirror-replace. |
| Large canvas dimensions (`>64³`) slow synchronous reconstruction while dragging strokes | Medium (UI stutter) | Reconstruct/mesh efficiently (`greedyMesher` + chunked updates); commit fast 2D stroke updates immediately and debounce expensive full-volume reconstruction during continuous drag if dimensions exceed `48³`. |
| Dual Three.js WebGL contexts crash mobile/software WebGL | High (Black canvas) | Reuse the single `ThreeCanvasViewport` instance mounted cleanly inside Pixel to 3D and unmounted in Classic 2D (disposing WebGL cleanly on exit). |
| Breaking Classic 2D `.pxlb` documents or timeline/layers | High (Regression) | Route all 6-surface edits solely through `faceCanvasBridge` + `doc.volumetric`; keep Classic 2D `layers`, `frames`, `cels`, and `useEditorHistory` behavior unchanged. |
| Monorepo boundary violation (`three`/DOM entering `@pxlb/volumetric`) | Medium (Build/check fail) | Keep all UI thumbnails/canvas conversion inside `apps/studio-web/src/editor/volumetric/` and run `npm run guard:boundaries` after changes. |

### 7.3 Comprehensive Testing Strategy
- **Static & Architectural Guards**: `npm run typecheck`, `npm run guard:boundaries`, `npm run build`.
- **Unit & Engine Tests (`vitest`)**:
  - Surface coordinates (`faceProjection.test.ts`), reconstruction (`reconstructVolume.test.ts`), greedy meshing (`greedyMesher.test.ts`), serialization (`serialization.test.ts`, `volumetricPersistence.test.ts`), bridge (`faceCanvasBridge.test.ts`), refined onion skin (`crossViewOverlay.test.ts`), `featureFlags.test.ts`, `workspaceProfiles.test.ts`, and `volumetricExport.test.ts`.
  - Add unit tests verifying: Classic 2D ↔ Pixel to 3D preserves both `doc.cels` and `doc.volumetric`, surface provenance classification, and `'split'` -> `'3d'`/`'2d'` legacy view migration.
- **End-to-End & Geometry/Visual Verification (`playwright`)**:
  - Classic 2D isolation check (zero volumetric/3D controls visible, traditional layers/timeline/tools intact).
  - Pixel to 3D 6-surface workflow: switch between all 6 faces (`Front`, `Back`, `Left`, `Right`, `Top`, `Bottom`), draw asymmetric details, verify Mini-map & dimensions (`W × H × D`), verify live 3D Preview updates & camera presets, verify refined Onion Skin toggle/guides, verify resize & GLB download, and verify mobile viewport (`390×844`) layout without overflow.
