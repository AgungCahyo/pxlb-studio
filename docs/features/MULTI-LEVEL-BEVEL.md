# PXLB Studio — Multi-Level Bevel System

## Overview

The Multi-Level Bevel System upgrades PXLB Studio's 3D generation pipeline from a single uniform perimeter step into a configurable, geometrically true multi-step bevel engine across **Extruded**, **Layered**, and **Voxels** 3D output modes. Every bevel level creates real 3D geometric transitions, vertex normals, and clean shading—preserving the pixel-art silhouette, exact per-pixel sRGB vertex colors (without textures), and non-destructive `ProjectDocument` 2D workflow.

---

## Bevel Controls (`ThreeBottomBar` & `ThreeSidePanel` Advanced Drawer)

When **Bevel** is toggled on in the 3D bottom bar (`ThreeBottomBar`), opening **Advanced** (`ThreeSidePanel`) provides control over:

- **Bevel Mode**
  - **Pixel (`pixel`)**: Crisp hard pixel-art edges, faceted stepped transitions, minimal coplanar chamfer subdivisions, and strict per-triangle flat normals with zero unwanted smoothing.
  - **Smooth (`smooth`)**: Higher geometric curve segmentation paired with a crease-angle-aware smooth vertex normal pass (`~42°` threshold) that smoothly blends adjacent bevel rings while isolating `90°` vertical silhouette side skirts and never bleeding vertex colors across pixel boundaries.
- **Levels (`single`, `double`, `triple`, `custom`)**
  - **1× (Single)**: One crisp bevel stage from rim to flat plateau.
  - **2× (Double)**: Classic two-stage stepped medallion/coin transition.
  - **3× (Triple)**: Three-tier sculpted crown relief.
  - **Custom**: Up to **6 independent levels**, each configurable with its own relative **Width**, **Depth**, **Profile**, and **Transition** shape (`linear`, `ease-in`, `ease-out`, `ease-in-out`, `step`).
- **Profile**
  - **Chamfer**: Straight angled bevel transition.
  - **Rounded**: True quarter-circle arc tangent-aligned toward the flat plateau.
  - **Concave**: Inward coved scoop curving below the chamfer slope.
  - **Convex**: Outward ovolo crown swelling above the chamfer slope.
  - **Custom**: Editable piecewise `(t, depth)` curve with built-in curve templates (**S-Curve**, **Double Lip**, **Ridge**, **Scoop**) plus interactive SVG control points and sliders.
- **Width / Depth / Segments**
  - **Width (`0.08px–1.80px`)**: Total inset width measured in pixel-grid units toward interior solid plateaus, automatically clamped on tiny shapes (`1×1`, `2×2`, `1px` strokes) so opposing edges never cross or self-intersect.
  - **Depth (`8%–85%`)**: Fraction of Z-axis slab thickness sculpted by the bevel slope (`baseZFraction >= 0.10` guarantees sturdy silhouette walls).
  - **Segments (`1–12`)**: Subdivision count per curved bevel level (automatically scaled by Preview Quality).
- **Quality (`draft`, `balanced`, `high`)**
  - Caps viewport preview subdivision count for responsive interactive painting/scrubbing (`2`, `6`, `12` max segments per level).
  - **Binary GLB export (`.glb`) and Community 3D publishing always compile with full high quality (`exportQuality: true`)** regardless of viewport preview quality.
- **Presets (`Customize` Drawer)**
  - Quick one-click starting points: **Crisp Pixel**, **Stepped Coin**, **Rounded Pill**, **Coved Frame**, **Triple Crown**.

---

## Architecture & Geometry Guarantees

- **Exact Half-Grid $L_\infty$ Distance Field (`apps/studio-web/src/editor/three/bevel.ts`)**: Uses an $O(W \times H)$ 8-connected integer distance transform followed by exact continuous Chebyshev ($L_\infty$) evaluation on a $(2W+1) \times (2H+1)$ half-pixel lattice. Neighboring pixel cells read bit-exact shared edge and corner distances.
- **Exact Sub-Triangle Slicing**: Each pixel cell inside the bevel band (`ring - 1 < totalWidthPx`) is partitioned into 8 Union-Jack sub-triangles on which $L_\infty$ is strictly affine, then sliced cleanly against every bevel step `[rLo, rHi]` (plus vertical orthogonal risers for `step` transitions).
- **Greedy Merging Preserved**: Interior flat plateaus (`ring - 1 >= totalWidthPx`) and outer vertical silhouette walls continue to greedy-merge horizontally and vertically across identical RGBA pixels, keeping vertex and triangle counts compact.
- **Compatibility**:
  - Works seamlessly across **Extruded**, **Layered**, and **Voxels** modes (multi-level beveled voxel blocks when `bevelSettings` is enabled).
  - Transparent pixels (`alpha === 0`) generate zero geometry; semi-transparent pixels (`alphaThreshold <= alpha < 250`) run in a separate depth-sorted translucent mesh pass.
  - Legacy documents containing only `{ bevel: true }` without `bevelSettings` deserialize backward-compatibly via `normalizeProject3DSettings`.

---

## Known Boundaries & Technical Limitations

- **Thin Feature Clamping**: On isolated `1×1` pixels, `2×2` blocks, or `1px` lines, effective total bevel width automatically clamps safely below the local half-pixel radius (`<= 0.42px` on `1×1`, `<= 0.84px` on `2×2`), ensuring valid non-overlapping bevels without mesh inversion even if the Width slider is dragged higher.
- **Non-Self-Intersecting Monotonic Height Profile**: Custom bevel curves clamp `depth` strictly within `[0, 1]` and enforce `baseZFraction >= 0.10` so extreme curve edits cannot fold inside out or pinch Z thickness to zero.
- **Interactive Material Decoupling**: Adjusting surface `Finish` presets (`matte`, `satin`, `gloss`, `metallic`) or `Wireframe` updates active Three.js materials in place without rebuilding bevel geometry or recomputing the distance field.
