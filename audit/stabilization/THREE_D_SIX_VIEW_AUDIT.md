# PXLB Studio — 3D Six-View Workflow Technical & Visual Audit

**Scope:** Volumetric data model (`@pxlb/document`), orthographic 6-face coordinate transforms (`packages/volumetric/src/coordinates/faceProjection.ts`), reconstruction engine (`reconstructVolume.ts`), greedy mesher (`greedyMesher.ts`), 2D/3D canvas bridge (`faceCanvasBridge.ts`), Three.js viewport (`ThreeCanvasViewport.tsx`), UI panels (`PixelTo3dCanvasesPanel.tsx`, `PixelTo3dContextualBar.tsx`), and `.glb` export (`export3d.ts`).

---

## 1. Six-View Verification Checklist

| Verification Criterion | Result | Evidence & Observations |
| :--- | :--- | :--- |
| **Shared Volumetric Object** | **PASS (VERIFIED)** | All 6 views (`front +Z`, `back -Z`, `left -X`, `right +X`, `top +Y`, `bottom -Y`) write into `documentModel.volumetric.faces` (`ProjectDocument.volumetric`), sharing `dimensions { width, height, depth }` and reconstructing one `voxelModel`. |
| **Coordinate Transformations** | **PASS (VERIFIED)** | Verified in `faceProjection.ts:207-265` and live 6-face painted cube (`screenshots/volumetric-3d-populated.png`): `voxelToFaceCoord` / `faceCoordToVoxel` round-trip right-handed world `+X right, +Y up, +Z front` cleanly across all 6 faces, including asymmetric non-square dimensions. |
| **Asymmetric Details & Opposite Faces** | **PARTIAL PASS (VERIFIED)** | Opposite-face half-space reconciliation (`carve-and-fill`) preserves asymmetric details on opposing halves (e.g., Front vs Back) and supports explicit `Mirror` vs `Drawn` provenance. However, orthogonal silhouettes (`Top`/`Side`) still carve away unprojected front spikes if painted narrower (`volumetric-3d-populated.png` upper spike behavior — mathematically inherent to visual hull carving, needs clearer UX hint when `0 voxels` occurs `BUG-3D-004`). |
| **Onion / Reference Projections** | **PASS (VERIFIED)** | Adjacent & opposite orthogonal edge/face projections update live (`Adjacent`, `Opposite`, `All`, opacity `5/5`), visible on Top/Bottom/Left/Right borders of `Front` canvas in `screenshots/volumetric-3d-populated.png`. `volumetric-onion-visual.spec.ts` passes 2/2. |
| **Cross-View Synchronization** | **PASS (VERIFIED)** | Painting on any of the 6 faces updates the shared `voxelModel`, left-panel thumbnails, `OBJECT MAP`, `Drawn`/`Auto mirror` provenance labels, and Three.js viewport mesh (`PX3D-001`, `PX3D-002` pass). |
| **Actual 3D Volume Reconstruction** | **PASS (VERIFIED)** | Live verification on `16×16×16` cube (`6×6×6` painted core): **`Solid`: `216 voxels · 36 tris`**, **`Hollow`: `152 voxels · 48 tris`**, **`Shell`: `152 voxels · 48 tris`** (`216 - 4³ = 152` verified interior air carving). |
| **Viewport vs Underlying Model Match** | **PASS WITH BUG (`BUG-3D-003`)** | Greedy-meshed dual-pass Three.js geometry matches face colors & dimensions cleanly (`volumetric-3d-populated.png`). Clicking the rotated mesh accurately resolves local face identity (`firstHit.face.normal` in local mesh space). **Defect (`BUG-3D-003`)**: Camera preset tabs (`Front`/`Back`/`Left`/`Right`) ignore `modelYawQuarterTurns` after clicking `Rotate 90°`, aiming at world `+Z` while labeling the rotated `Left` face as `"Front"` (`screenshots/volumetric-3d-populated-rotated.png`). |
| **GLB Binary Export Parity** | **PASS (VERIFIED)** | Exported `.glb` parsed live: `4,860 bytes`, valid glTF 2.0 binary header (`magic: 0x46546c67`, `version: 2`), `1` mesh, `1` primitive, `72` vertices, exact centered bounds `[-0.75, -0.75, -0.75]` to `[+0.75, +0.75, +0.75]` matching `4/16 * 6 = 1.5` cube extent. |
| **3D Never Auto-Activated** | **PASS WITH BUG (`BUG-3D-001`)** | Fresh 2D projects keep `ThreeCanvasViewport` lazy chunk unloaded (`PX3D-001` & `volumetric-workflow.spec.ts` verify zero Three.js requests in 2D). **Defect (`BUG-3D-001`)**: Creating a new 2D project while *already* in `3d` view leaves `activeView === '3d'` and immediately traps the user in `vol-enable-gate`. |

---

## 2. Detailed 3D Findings Summary

### 2.1 Camera Preset Desynchronization After `Rotate 90°` (`BUG-3D-003` — Medium, VERIFIED)
- **Files:** `ThreeCanvasViewport.tsx:284-328,695`.
- **Detail:** Clicking `Rotate 90°` rotates `modelGroupRef.current.rotation.y` by `(modelYawQuarterTurns * Math.PI) / 2`. However, `applyCameraPreset` always positions the camera along static `CAMERA_PRESET_DIRS[preset]`. In `screenshots/volumetric-3d-populated-rotated.png`, after rotating 90°, the blue `Left` face turns toward world `+Z`, yet selecting the `Front` camera preset views that blue `Left` face while displaying the `"Front"` indicator badge.
- **Note on Raycasting:** Contrary to initial code review suspicion, live verification confirmed `raycaster.intersectObjects(modelGroupRef.current.children)` returns `h.face.normal` in **local geometry space**, so clicking the red `Front` face while rotated 90° still correctly selects `vol-face-tab-front` (`pickedAfter90Deg: "vol-face-tab-front"`). No bug exists in raycast face picking itself.

### 2.2 `vol-enable-gate` New Project Trap (`BUG-3D-001` — High, VERIFIED)
- **Files:** `App.tsx`, `adaptive-workspace-panels.spec.ts:203`.
- **Detail:** Switching from a 3D-active document to a newly created 2D document retains `activeView = '3d'`, causing `vol-enable-gate` modal backdrop to block top HUD view switching (`view-mode-2d`).

### 2.3 Silent 0-Voxel Disjoint Silhouette State (`BUG-3D-004` — Medium, VERIFIED)
- **Files:** `reconstructVolume.ts:419-426`, `screenshots/volumetric-3d-six-views.png`.
- **Detail:** When faces contain non-overlapping pixels across axes (e.g., `(0,0)` on `Left` (`z=0`) vs `(0,0)` on `Right` (`z=31`)), `reconstructVoxelVolume` sets `occupiedVoxelCount = 0` while all 6 face cards read `Drawn` and the bar reports `In sync`, giving no diagnostic feedback and causing `.glb` export to reject the model.

### 2.4 Volumetric Initialization Undo Bypass & Performance (`BUG-3D-002`, `BUG-3D-005`)
- `handleConfirmVolumetricCopy` (`App.tsx:630-639`) calls `setHistory(...)` directly instead of pushing a `'3d'` history entry (`BUG-3D-002`, VERIFIED).
- `volumetric-workflow.spec.ts` desktop test exceeds 30s timeout under software WebGL when chaining face edits, onion skin, resize, Settings check, and GLB export (`BUG-3D-005`, PARTIALLY VERIFIED).
