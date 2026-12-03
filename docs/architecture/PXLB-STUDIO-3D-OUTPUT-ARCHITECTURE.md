# PXLB Studio — 2D & 3D Dual Output Architecture

## Overview

The 2D & 3D Dual Output System allows creators to paint pixel art natively in PXLB Studio's 2D pixel editor while simultaneously previewing, configuring, exporting, and publishing genuine 3D geometry derived from the same `ProjectDocument`.

**Core Principle**: *Draw once in 2D. Preview, export, and publish in both 2D and 3D.*

The 2D editor (`<main className="viewport">` + `<canvas data-testid="editor-canvas">`) remains mounted, crisp, and authoritative at all times. It is never replaced by a tilted 2D image plane.

---

## Architectural Layers

### 1. Document Schema & Compatibility (`@pxlb/document`)
- **Single Source of Truth**: `ProjectDocument` (`PROJECT_FORMAT_VERSION = 1`, frames, root/group/raster layers, cels, and pixel buffers) remains completely unaltered for drawing, undo/redo, persistence, and sync.
- **Optional 3D Metadata**: `ProjectDocument.threeD?: Project3DSettings` stores non-destructive 3D preferences:
  - Core workflow & style: `mode` (`'extruded' | 'layered' | 'voxels'`), `generator` (`'extruded' | 'inflate' | 'lathe' | 'voxels' | 'layered'`), `workflow` (`'object' | 'character'`), `surfaceMode` (`'vertex' | 'texture'`).
  - Depth & material: `extrusionDepth`, `layerSpacing`, `finish` (`'matte' | 'satin' | 'gloss' | 'metallic'`), `roughness`, `metalness`, `excludePaperBackground`.
  - Bevel settings: `bevel`, `bevelSettings?: BevelSettings`.
  - Volumetric / lathe / back-face parameters: `inflateCurve`, `inflateBothSides`, `inflateSmoothness`, `latheSegments`, `latheAxisX`, `backFaceMode`.
  - Non-destructive per-layer semantic roles: `layerRoles?: Readonly<Record<Id, Layer3DRoleConfig>>`.
  - Volumetric Character Reconstruction configuration: `character?: CharacterReconstructionConfig` storing style preset (`'toy-rounded' | 'toy-block' | 'voxel-hero'`), `frontBackSplit`, anatomical `CharacterPartSpec` bounds/roles/forms/depth ratios/protrusions/side & back colors/layer overrides, and optional cell reassignment patches. Deleted layers are automatically pruned from `character.parts` in `@pxlb/document`.
- **Backward Compatibility & Hidden-Value Preservation**:
  - `deserializeDocument` normalizes missing or legacy v1 fields via `normalizeProject3DSettings` (`apps/studio-web/src/editor/three/settings.ts`).
  - Switching `workflow` (`object` ↔ `character`) or switching `generator` via `syncSettingsWithGenerator` updates active style/workflow fields without clearing hidden configuration values (`bevelSettings`, `inflateCurve`, `inflateSmoothness`, `inflateBothSides`, `latheSegments`, `latheAxisX`, `backFaceMode`, `surfaceMode`, `roughness`, `metalness`, `layerRoles`, or `character`).

### 2. Pixel-to-Geometry Compiler (`apps/studio-web/src/editor/three/`)
Directly inspects pixel RGBA data (`alpha === 0` produces **zero** geometry; translucent pixels use a separate depth-sorted translucent mesh pass; colors convert from sRGB byte channels to linear-sRGB vertex attributes) off the main thread via Web Worker (`threeWorker.ts` / `threeWorkerClient.ts`):
- **`extruded`**: Runs 2D greedy meshing over maximal flat interior rectangles and outer silhouette walls while boundary-band pixels pass through the Multi-Level Bevel engine (`bevel.ts`: `computePixelLInfField` + `emitBeveledPixelCell`) supporting Single/Double/Triple/Custom levels (`1–6`), Chamfer/Rounded/Concave/Convex/Custom profiles, and Pixel vs Smooth normals.
- **`inflate` (`inflate.ts`)**: Generates contoured volumetric meshes (`sphere`, `pillow`, `dome`) with configurable `inflateSmoothness`, `inflateBothSides`, and `backFaceMode` (`'mirror' | 'solid-edge'`).
- **`lathe` (`lathe.ts`)**: 360° profile revolution around canvas center or custom `latheAxisX` with configurable `latheSegments`.
- **`voxels`**: Emits multi-level beveled voxel cubes (`emitBeveledVoxelCube`) with exposed-face culling.
- **`layered`**: Uses `extractVisibleLayersFor3D` to generate independent solid depth slices separated along the Z-axis by `layerSpacing`.
- **Volumetric Character Reconstruction (`characterAnalysis.ts`, `characterBuilder.ts`)**: Segments single-layer or multi-layer character sprites into anatomical regions (`hat`, `head`, `eyes`, `nose`, `mustache`, `mouth`, `torso`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`, `leftShoe`, `rightShoe`, `accessory`), detects uniform paper backgrounds (`isUniformFullCanvasBaseLayer`), and compiles independent canonical figurine volumes (`Char_*`) with head-scaled depth hierarchy, forward hat brim & shoe toe extensions, forward `+Z` nose/mustache protrusions, strictly front-only surface eyes/mouth, shoulder-seam insets, continuous row trim wrapping, and non-mirrored side/back colors.
- **Character & Multi-Part Layer Overrides (`Layer3DRoleConfig`)**: Resolves `part`, `surface-detail` (`targetLayerId`, `projectionSide`), `exclude`, and `inherit` layer roles non-destructively, supporting per-part `generator`, `zOffset`, `depthScale`, `backSourceLayerId` (including hidden 2D back-view layers), `mirrorX`, `offsetX`, `offsetY`, and `tiltDeg`.
- **Surface Mapping (`surfaceMode`)**: Supports crisp per-pixel linear vertex colors (`vertex`) or nearest-neighbor pixel-art texture atlas generation (`texture`).

### 3. Viewport-First Dual Workspace (`apps/studio-web/src/editor/components/workspace/`)
- **Component Split**:
  - `ThreeCanvasViewport.tsx`: Owns Three.js `WebGLRenderer`, `PerspectiveCamera` / `OrthographicCamera`, `OrbitControls`, `RoomEnvironment` PMREM studio lighting, `ACESFilmicToneMapping`, Web Worker builds, GLB export, quiet unboxed frosted telemetry readout (`three-stats-readout`), camera angle strip (`3/4 | Front | Side | Back | Top`), and top action strip (`Reset View`, `Persp/Ortho`, `Auto-Rotate`, `Grid`, `Export .glb`, `Panel` toggle).
  - `ThreeBottomBar.tsx`: Compact 2-row bottom control dock (`Workflow`, `3D Style` / `Base Style`, `Depth`, single contextual parameter for `Inflate`/`Layered`/`Lathe`, `Finish`, `Bevel` toggle when supported, `Hide Base`, conditional frame playback when `frameCount > 1`, `Parts` button in Object mode, and `Advanced` toggle).
  - `ThreeSidePanel.tsx`: Collapsible right-hand inspector (desktop `282px`) that stacks below the stage in `2D+3D` split mode and below `960px`. Closed by default in `Object` mode and open by default in `Character` mode. Houses `CharacterReconstructionSection.tsx` (Re-analyze, style presets, interactive sprite segmentation map, part chips, and bounds/form/depth/protrusion/side-back color inspector), the multi-layer Parts strip & contextual Layer Inspector (`part` vs `surface-detail` vs `exclude` vs `inherit`), plus the progressive-disclosure **Advanced** drawer (`Surface & Material`, `Bevel Geometry` + `Bevel+` curve/level editor, contextual `Generator Parameters`, and `Part Transform`).
- **Workspace Modes (`App.tsx`, `TopHudBar.tsx`)**:
  - **`2D`**: Classic pixel-art workspace (zero WebGL overhead).
  - **`2D+3D` (`split`)**: Live-synced side-by-side (or stacked `<= 820px`) 2D canvas + 3D viewport.
  - **`3D`**: Full-stage interactive Three.js preview with `.bottom-dock` timeline & layers retained for direct frame/layer control.

### 4. Independent 2D/3D Export & Community Publishing
- **Independent Exports (`export3d.ts`, `ExportModal.tsx`)**: Exports static or multi-frame `STEP`-interpolated animated binary `.glb` (glTF 2.0) files from either `ThreeCanvasViewport` (`three-export-glb`) or Export Modal's `3D Model (.glb)` tab without altering 2D exports.
- **Community Publishing (`publishForm.ts`, `useCommunityBridge.ts`, `CommunityBridge.tsx`)**: Creators can publish **2D Image**, **2D + 3D**, or **3D Model** entries using normalized `Project3DSettings` and `.glb` attachments.
