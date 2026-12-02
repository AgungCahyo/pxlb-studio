# PXLB Studio — 2D & 3D Dual Output Architecture

## Overview

The 2D & 3D Dual Output System allows creators to paint pixel art natively in PXLB Studio's 2D pixel editor while simultaneously previewing, configuring, exporting, and publishing genuine 3D geometry derived from the same `ProjectDocument`.

**Core Principle**: *Draw once in 2D. Preview, export, and publish in both 2D and 3D.*

The 2D editor (`<main className="viewport">` + `<canvas data-testid="editor-canvas">`) remains mounted, crisp, and authoritative at all times. It is never replaced by a tilted 2D image plane.

---

## Architectural Layers

### 1. Document Schema (`@pxlb/document`)
- **Single Source of Truth**: `ProjectDocument` (frames, root/group/raster layers, cels, and pixel buffers) remains completely unaltered for drawing, undo/redo, persistence, and sync.
- **Optional 3D Metadata**: `ProjectDocument.threeD?: Project3DSettings` stores non-destructive 3D presentation preferences (`mode`, `extrusionDepth`, `layerSpacing`, `bevel`, `bevelSettings?: BevelSettings`, `finish`, `roughness`, `metalness`, `excludePaperBackground`).
- `deserializeDocument` normalizes missing or legacy fields backward-compatibly via `normalizeProject3DSettings`, so older `.pxlb.json` projects and existing IndexedDB/Drive saves open cleanly.

### 2. Pixel-to-Geometry Compiler (`apps/studio-web/src/editor/three/geometryBuilder.ts` & `bevel.ts`)
Directly inspects pixel RGBA data (`alpha === 0` produces **zero** geometry; translucent pixels use a separate depth-sorted translucent mesh pass; colors convert from sRGB byte channels to linear-sRGB vertex attributes):
- **`extruded` (Extruded Solid)**: Runs 2D greedy meshing over maximal flat interior rectangles and outer silhouette walls while boundary-band pixels pass through the Multi-Level Bevel engine (`computePixelLInfField` + `emitBeveledPixelCell`) supporting Single/Double/Triple/Custom levels (`1–6`), Chamfer/Rounded/Concave/Convex/Custom profiles, and Pixel (flat normals) vs Smooth (crease-angle-aware smooth normals) modes.
- **`layered` (Layer Depth Stack)**: Uses `extractVisibleLayersFor3D` (honoring visibility, layer/cel opacity, and optional paper-base exclusion) to generate independent beveled solid depth slices separated along the Z-axis.
- **`voxels` (Voxel Grid)**: Emits multi-level beveled voxel blocks (`emitBeveledVoxelCube`) with exposed faces and optional multi-step front/back reliefs.
- **LRU Geometry Snapshot Cache & Export Quality**: Caches immutable typed-array geometry snapshots across rapid parameter toggling and promotes segmentation automatically when `exportQuality: true` is active during `.glb` export or Community publishing.

### 3. Dual Workspace Views (`apps/studio-web/src/App.tsx`, `TopHudBar.tsx`, `ThreeCanvasViewport.tsx`)
- **`2D`**: Full classic pixel-art workspace (zero WebGL overhead when unused).
- **`2D+3D` (`split`)**: Side-by-side workspace (stacked top/bottom below `820px`) where every 2D brushstroke, eraser edit, layer toggle, frame selection, or Undo/Redo updates the 3D mesh live.
- **`3D`**: Full-stage interactive Three.js preview with Perspective/Orthographic camera switching, `OrbitControls`, `RoomEnvironment` PMREM studio lighting, `ACESFilmicToneMapping`, material finish presets (`matte`, `satin`, `gloss`, `metallic`) with material-only in-place updates, full Multi-Level Bevel controls + collapsible custom curve/level drawer, frame animation playback, software-WebGL throttling/fallback, and coalesced on-demand rendering.

### 4. Independent 2D/3D Export & Community Dual Publishing
- **Independent Exports**:
  - 2D workflows (PNG, WebP, sprite sheets, GIF/APNG, timelapse `.pxtl`/`.mov`, `.px`, `.aseprite`, `.psd`, `.pxlb.json`) remain untouched.
  - 3D export (`apps/studio-web/src/editor/three/export3d.ts` via `THREE.GLTFExporter`) produces binary `.glb` (glTF 2.0) files from either the `ThreeCanvasViewport` action strip or the dedicated **3D Model (.glb)** tab in `ExportModal`.
- **Community Publishing (`publishForm.ts`, `useCommunityBridge.ts`, `CommunityBridge.tsx`)**:
  - Creators can choose **2D Image**, **2D + 3D**, or **3D Model** output inside the publish modal.
  - Pure 2D publishes remain byte-for-byte compatible with the existing contract; choosing `both` or `3d` attaches binary `model3d` (`.glb`), `outputMode`, and normalized `threeDSettings` alongside the cover PNG without ever exposing internal `ProjectDocument` blobs.
