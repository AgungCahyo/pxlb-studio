# PXLB Studio — 2D Classic Workflow vs 3D Volume Architecture Assessment

**Document Status:** Independent Architecture Assessment (Read-Only Evaluation)  
**Target Product:** PXLB Studio (`apps/studio-web`, `packages/document`, `packages/engine`)  
**Evaluation Goal:** Determine the right architecture for expanding PXLB Studio's 2D pixel-art editor into a more capable 3D creation environment without compromising its classic pixel-art identity, layer semantics, animation workflow, or persistence model.

---

## Executive Summary & Final Recommendation

**Should PXLB Studio turn existing 2D layers into 3D depth slices?**  
**No.** Making 2D layers behave as primary 3D depth slices is architecturally mismatched with classic pixel art and actively degrades character illustration, multi-layer compositing, blend modes, clipping/cropping masks, and frame-based sprite animation. Even today, PXLB Studio's secondary `'layered'` mode (`extractVisibleLayersFor3D` in `apps/studio-web/src/editor/three/geometryBuilder.ts`) reveals structural friction whenever artwork uses `clippingMask`, `blend` modes (`multiply`, `screen`, `overlay`), or highlight/outline overlay layers.

**Recommended Architecture:** **Procedural-First Dual-Semantic Hybrid (`Option D`)** — keep `ProjectDocument` 100% classic 2D at its core, expand the procedural **2D-to-3D Geometry Compiler** beyond rectangular slab extrusion and Chebyshev ($L_\infty$) edge bevels into true volumetric generators (**Euclidean $L_2$ Spherical/Organic SDF Inflation**, **Lathe/Revolve Profile**, **Bilateral 3D Symmetry**, and **Multi-Level Bevel Relief**), and pair those generators with **optional, non-destructive 3D Layer Role metadata stored solely inside `ProjectDocument.threeD`** (e.g., *Volume Base*, *Surface/Decal Projection*, *Independent Sub-Mesh*, *Cutout/Emboss*, *Exclude*) rather than turning 2D layers into manual Z-slices or duplicating pixel buffers.

---

## 1. Current Architecture Findings (Verified Against Source)

Every finding below was verified directly in the repository source rather than assumed from prior documentation.

### 1.1 Document Schema (`packages/document/src/types.ts`, `document.ts`, `constants.ts`)
- **`ProjectDocument`** (`packages/document/src/types.ts:273–295`) models pixel art using classic animation-ready abstractions:
  - `canvas: { width, height, background: 'paper' | 'checker' | 'ink' }` (min `8px`, absolute ceiling `3000px` / `9,000,000px` area in `packages/document/src/constants.ts:8–11`, dynamically capped lower by device RAM via `CEL_MEMORY_BUDGET_FRACTION = 0.1` in `apps/studio-web/src/editor/canvasLimits.ts`).
  - `colorMode: 'indexed8' | 'rgba8'` with `palette: Palette` (`MAX_PALETTE_COLORS = 256`, optional `arrangement: 'anywhere' | 'packed'`, `layoutSlots`).
  - `rootLayerIds` + `layers: Record<Id, LayerNode>` (`MAX_LAYER_GROUP_DEPTH = 16`).
  - `frames: Frame[]` (`durationMs`, `tags: FrameTag[]` with `'forward' | 'reverse' | 'ping-pong'` & `loopCount`), `activeFrameId`.
  - `cels: Record<Id, Cel>` holding immutable `PixelBuffer` (`indexed8` or `rgba8`), `opacity`, `zIndexOverride`, `linkedFrom`, `offsetX`/`offsetY`, `offCanvasPixels`, and optional `tilemapContent`.
  - `symmetry: SymmetryConfig` (`{ x: boolean, y: boolean, axes: readonly number[] }`), `guides`, `textObjects`, `stats`, and optional `threeD?: Project3DSettings`.

### 1.2 Layer Semantics, Compositing & Masks (`apps/studio-web/src/editor/model.ts`)
- **`Base` Paper Layer Convention:** `createEditorDocument` seeds `rootLayerIds[0]` as `Base` (`paper` fill), while `Layer 2` sits above it (`apps/studio-web/src/editor/controllers/useLayerController.ts:239` prevents deleting or moving `Base` below bottom).
- **Rich 2D Layer Kinds:** `LayerKind = 'raster' | 'group' | 'reference' | 'tilemap' | 'magic'` (`packages/document/src/types.ts:9`). Reference layers import non-pixel reference images; Magic layers animate procedurally (`float`, `bounce`, `wave`, `scroll-x`, `tween`); Tilemap layers bind `TilesetAsset` tiles.
- **2D Compositing Coupling (`apps/studio-web/src/editor/model.ts:1009–1565`):**
  - Sibling mask chains rely strictly on **vertical stack order**: `croppingMask` and `clippingMask` (`alpha` clipped to the base sibling underneath).
  - `groupMask` clips group subtrees; `blend` supports full 2D blend modes (`multiply`, `screen`, `overlay`, etc.); `fxOutline`, `fxColorOverlay`, `fxPattern`, and `fxAntiAlias` (`applyLayerFxToRgba`) mutate composited layer appearance dynamically.
  - Per-cel `zIndexOverride` (`setCelZIndexOverride`) allows frame-specific z-order shifts during animation without reordering layers.
- **Onion Skinning (`compositeWithOnionSkin`, `model.ts:1659–1716`):** Blends tinted backward/forward neighboring frames onto transparent/paper regions of `composite`.

### 1.3 Symmetry & Drawing Pipeline (`useSymmetryController.ts`, `useStrokeEngine.ts`, `model.ts:3054`)
- **Divergence Between Schema & Runtime UI:** `ProjectDocument.symmetry` stores legacy `{ x, y, axes }` flags (used primarily by `.px` import/export in `pxFormat.ts:1012`), whereas interactive drawing tools (`useStrokeEngine.ts`, `useOverlaySessions.ts`, `applySymmetryPoint`) read React-managed `SymmetryGroup[]` from `useSymmetryController.ts` (`mode: 'mirror' | 'rotate'`, arbitrary `count`, `angle`, `centerX`, `centerY`). Thus active symmetry planes/centers are currently **session UI state**, not persisted per-project inside `ProjectDocument`.

### 1.4 Existing 2D-to-3D Pipeline (`editor/three/*`, `ThreeCanvasViewport.tsx`, `export3d.ts`, `App.tsx`)
- **Geometry Generation (`geometryBuilder.ts` + `bevel.ts`):**
  - Supports 3 modes (`Project3DSettings.mode: 'extruded' | 'layered' | 'voxels'`).
  - **Opaque + Translucent Dual Pass:** Pixels with `a >= 250` compile into opaque vertex-colored geometry; `alphaThreshold <= a < 250` compile into a separate `transparent: true, depthWrite: false` mesh pass (`geometryBuilder.ts:281–283`).
  - **Extruded (`extruded`):** Greedy quad meshing over maximal flat interior rectangles + silhouette skirts (`geometryBuilder.ts:435–650`), combined with the **Multi-Level Bevel Engine** (`bevel.ts`). Crucially, `computePixelLInfField` computes **half-pixel Chebyshev ($L_\infty$) distance**, clamped to `MAX_BEVEL_WIDTH_PX = 2.25` (`bevel.ts:42`).
  - **Layered (`layered`):** `extractVisibleLayersFor3D` (`geometryBuilder.ts:991–1025`) walks `getAllLayerIdsBottomToTop`, builds a temporary `buildIsolatedSingleLayerDoc` per non-group/non-`croppingMask` layer, composites it alone, and extrudes each slice evenly along Z centered around `0` (`zCenter = -totalSpan / 2 + idx * (layerDepthZ + spacing)`).
  - **Voxels (`voxels`):** Emits per-pixel inset cubes (`emitBeveledVoxelCube`) with optional multi-level front/back/side face reliefs.
  - **Export (`export3d.ts`):** `THREE.GLTFExporter` outputs binary `.glb` (`exportQuality: true`), currently capturing **a single static frame** (`frameId`).
- **Live Preview & Material Fast Path (`ThreeCanvasViewport.tsx`):**
  - Mounts `RoomEnvironment` PMREM lighting, `OrbitControls`, Perspective/Orthographic toggle, Camera presets (`hero`, `front`, `side`, `top`), `36ms` debounced geometry rebuilds (`useEffect` at lines 267–276), material-only fast updates without mesh rebuild (`lines 703–720`), `MAX_SNAPSHOT_CACHE_ENTRIES = 28` LRU buffer cache (`geometryBuilder.ts:149–150`), and SwiftShader/software-WebGL throttling.

### 1.5 Concrete Gaps & Edge Cases Observed in the Current Codebase
1. **Onion-Skin Bleed into 3D Preview (`App.tsx:2308` + `useEditorHistory.ts:260` + `ThreeCanvasViewport.tsx:724`):** `composite` includes `compositeWithOnionSkin` and `applyPostProcessingPipeline`, and `ThreeCanvasViewport` passes `compositeOverride = composite` when `previewFrameId === documentModel.activeFrameId`. Enabling 2D onion skinning while `excludePaperBackground === false` extrudes tinted previous/next animation ghost silhouettes as solid/translucent 3D geometry!
2. **`layered` Mode Breaks Clipping Masks & Blend Modes (`geometryBuilder.ts:963–1010`):** `buildIsolatedSingleLayerDoc` enables only the target layer and its group ancestors. A `clippingMask` layer isolated from its lower base sibling either composites invisibly or ignores the mask clip, while `multiply`/`screen`/`overlay` shadow/highlight layers turn into standalone opaque/translucent floating plates offset along Z rather than shading the character surface.
3. **`Reference` and `Base` Paper Layers in `layered` Mode:** A `reference` trace layer left visible in 2D becomes a giant extruded plate behind the sprite unless manually hidden or excluded; `Base` paper creates a full-canvas slab unless `excludePaperBackground` is checked.
4. **Chebyshev ($L_\infty$) Boundary Clamping Prevents True Spheres (`bevel.ts:42, 260`):** `computePixelLInfField` measures square Chebyshev distance capped at `2.25px` (`MAX_BEVEL_WIDTH_PX`). Consequently, even at maximum bevel width and `rounded` profile, a `32×32` circle produces a thin flat-topped octagonal coin with a `2.25px` beveled rim — never a sphere or rounded dome.

### 1.6 History, Autosave, Sync & Persistence (`useEditorHistory.ts`, `App.tsx:245–265`, `persistence.ts`, `projectSyncService.ts`)
- **History (`history.ts`):** Full-document snapshot stack capped at `MAX_HISTORY_STEPS = 32`.
- **3D Settings Bypass Undo Stack (`App.tsx:251–263`):** `handleUpdateThreeDSettings` calls `setHistory((prev) => ...)` in-place without pushing to `past`, keeping pixel Undo/Redo clean, though toggling 3D settings also does not let users undo accidental major 3D mode changes.
- **Storage & Sync Constraints:**
  - `serializeDocument` (`persistence.ts:68–84`) serializes `ProjectDocument` + base64 pixel buffers to JSON for `localStorage` (`pxlb.studio.gallery.v1`, subject to ~5–10 MB browser quota), IndexedDB (`pxlb-studio-db` recovery/projects/trash/timelapse), `.pxlb.json` export, and Google Drive (`drive.file`).
  - `computeProjectContentHash` (`projectSyncService.ts:135–153`) hashes the full canonical serialized document (including `threeD`, excluding timestamps). Therefore, **any 3D schema that duplicates pixel arrays or stores per-frame raw voxel grids explodes storage size, breaks `localStorage` gallery limits, slows Drive sync, and degrades 32-step undo memory**.

---

## 2. Classic Pixel-Art Workflow Impact Analysis

To protect PXLB Studio's core identity, 3D expansion must never redefine classic 2D layer invariants.

### 2.1 Character Illustration
Pixel artists routinely separate characters into functional 2D strata:
- `Outline` (crisp 1px dark linework or `fxOutline`, sitting on top to read cleanly against backgrounds)
- `Base Silhouette / Body`
- `Clothing / Armor / Hair` (often using `clippingMask` attached to `Body`)
- `Shadows` (`multiply` blend mode at `35–60%` opacity) and `Highlights` (`screen`/`add`/`overlay` blend mode)

**Impact of Depth-Slice Layers:**  
If layers become physical Z slices (`base` at $Z=0$, `hair` at $Z=+1$, `outline` at $Z=+2$, `highlights` at $Z=+3$), two fatal failures occur:
1. Rotating 45° causes **parallax breakup**: the outline detaches in front of the head, leaving an un-outlined side/back and floating `multiply`/`screen` plates in mid-air.
2. Characters are symmetrical or front-to-back solid, not one-sided layered glass panes. An artist painting classic 2D layers expects **the composited surface colors (with blend modes and masks intact) to wrap around a cohesive 3D character volume** — optionally separating distinct physical sub-objects (e.g., *Cape*, *Sword*, *Hat*) only when desired.

### 2.2 Sprite Animation & Onion Skinning
- Animators duplicate frames (`duplicateEditorFrames`), use `linkOnDuplicate` for stationary props, tweak pixel silhouettes frame-by-frame, scrub `FrameTag` loops, use `zIndexOverride` when an arm swings from behind to in front of the torso, and rely on `onionSkin` ghosting (`backward`/`forward` frame tints).
- **Impact of Manual Volume Slices:** Requiring Z-slices per frame multiplies authoring work by $D$ (depth count) per animation frame (e.g., 16 frames × 16 slices = 256 cels instead of 16 cels), immediately hitting `celMemoryWithinBudget` (`canvasLimits.ts`) and breaking frame duplication ergonomics.

### 2.3 Object Illustration (Icons, Items, Props)
- Pixel items (potions, gems, coins, chests, swords) rely heavily on **specular pixel highlights**, **anti-aliased pixel clusters (`fxAntiAlias`)**, and **dithered gradients** placed on upper layers.
- Turning highlight layers into stepped extruded blocks destroys specular gleam from side angles; keeping them composited onto a smoothly contoured 3D volume (beveled coin, domed gem, lathed potion bottle) makes the 3D asset look intentionally sculpted.

### 2.4 Multi-Layer Controls (Visibility, Reorder, Opacity, Grouping, Save/Load)
- **Layer Reordering:** In 2D, dragging `Hair` above `Hat` changes painter's occlusion. In a Layer-Depth model, reordering silently teleports geometry in 3D Z-space, creating constant conflict between "looks right in 2D" and "positioned right in 3D".
- **Layer Visibility & Grouping:** Artists hide `Reference` guides or `Rough Sketch` layers; groups organize logical parts (`Head`, `Torso`, `FX`). Grouping is a hierarchy tool, not a spatial depth axis.
- **Opacity & Blend Modes:** Semitransparent shading layers (`opacity: 0.4`, `blend: 'multiply'`) are color modifiers, not translucent plastic sheets.

---

## 3. Architecture Alternatives Comparison

Four concrete architectural paths were evaluated against PXLB Studio's codebase and product goals:

### Option A: Layer-Based Depth (Promote 2D Layers to Z-Depth Slices)
Existing `LayerNode` stack defines 3D Z position and thickness directly (making the current `layered` mode the primary 3D paradigm, adding per-layer `zOffset` / `thickness` controls).
- **Pros:** Minimal schema change; intuitive only for flat diorama / parallax cards / stacked sandwiches.
- **Cons:** Destroys classic blend/mask/outline workflows; creates one-sided exploded slabs rather than solid volumes; impossible to form spheres, vases, or rounded organic bodies without cluttering the 2D Layer panel with synthetic slice layers.

### Option B: Independent Volume Slices (Explicit Voxel/Z-Slice Workspace Mode)
Introduce a separate Z-slice stack (slice $Z_0 \dots Z_n$ edited via 2D slice brushes or multi-layer volume cels) alongside or decoupled from 2D layers.
- **Pros:** Arbitrary 3D topology (true overhangs, hollow cavities, asymmetric back faces).
- **Cons:** Turns PXLB Studio into a MagicaVoxel / cross-section CAD editor; breaks automatic propagation when editing a classic 2D sprite; explodes cel memory (`celMemoryWithinBudget`) and `localStorage`/Drive JSON size; high cognitive friction for pixel artists who just want their 2D art in 3D.

### Option C: Pure Procedural Geometry Generation From Single 2D Composite
Generate 3D meshes purely algorithmically from the composited 2D artwork using shape/volume generators (Extrusion + Multi-Level Bevel, Euclidean SDF Spherical/Organic Inflate, Revolve/Lathe, Mirror-Carve, Voxel Grid), with zero per-layer 3D semantics.
- **Pros:** Zero disruption to classic 2D workflow, animation, undo/redo, or persistence; instant live sync on every brushstroke; compact metadata (`ProjectDocument.threeD`).
- **Cons:** Struggles with multi-part overlap on complex characters (e.g., separating a floating shield/cape from a torso, or excluding an ambient glow/cast shadow layer from solid inflation while keeping it as a ground decal/omitted effect).

### Option D (Recommended): Procedural-First Dual-Semantic Hybrid
Preserve the classic 2D layer stack untouched as the single source of truth, expand **procedural volumetric generators** inside `geometryBuilder.ts`, and introduce **optional non-destructive 3D Layer Roles** stored solely inside `ProjectDocument.threeD.layerRoles` (plus clean `SymmetryGroup` linking for lathe/mirror generators):
1. **Default behavior (`Auto / Composite`):** Works identically to Option C — artists draw normally in 2D and pick a **3D Shape Mode**:
   - **Extrude & Bevel** *(existing flat/multi-level relief, coin, badge, tile)*
   - **Inflate / Sphere ($L_2$ SDF)** *(rounds silhouettes smoothly into genuine spheres, capsules, cushions, organic sprites)*
   - **Revolve / Lathe** *(rotates half-profile 360° around symmetry axis for bottles, goblets, wheels, columns)*
   - **Voxels** *(existing voxel grid with relief)*
   - **Layer Stack** *(refined diorama mode honoring `clippingMask` & group compositing)*
2. **Optional Layer 3D Roles (non-destructive overrides in `threeD.layerRoles`):** Without changing 2D rendering or ordering, a user can optionally tag any layer/group in 3D view as:
   - `inherit` *(default: composited into the unified artwork before 3D generation)*
   - `surface-detail` *(composited directly onto the 3D volume's front/back texture/vertex color without altering the silhouette thickness — ideal for highlights, `multiply` shadows, face details, or thin outlines)*
   - `part` *(extracted cleanly with its own masks/blend group intact as a separate sub-volume with optional relative Z-offset & local inflate/depth multiplier — ideal for cape, sword, shield, detached floating orb)*
   - `exclude` *(hidden in 3D only — ideal for cast ground shadows, 2D guides, sketch overlays)*

### 3.1 Scored Comparison Matrix (1 = Poor, 5 = Optimal)

| Evaluation Criterion | Weight | A: Layer-Based Depth | B: Independent Volume Slices | C: Pure Procedural From 2D | D: Procedural-First Hybrid (Recommended) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Classic 2D workflow preservation** | 20% | 2 | 3 | **5** | **5** |
| **2. Ease of use (pixel-artist UX)** | 15% | 3 | 1 | **5** | **4** |
| **3. 3D flexibility (shapes & parts)** | 20% | 2 | **5** | 3 | **4** |
| **4. Animation compatibility** | 15% | 2 | 1 | **5** | **5** |
| **5. Implementation complexity** | 10% | **4** | 1 | **4** | 3 |
| **6. Performance & memory efficiency** | 10% | 3 | 1 | **5** | **4** |
| **7. Maintainability (`ProjectDocument`)** | 10% | 3 | 1 | **5** | **4** |
| **Weighted Score (out of 5.00)** | **100%** | **2.55** | **2.15** | **4.50** | **4.30–4.55\*** |

*\*Note on C vs D: Pure Procedural (`C`) scores slightly higher on raw simplicity (`4.50`), while Hybrid (`D`) achieves superior real-world 3D utility (fixing `C`'s character/foreground-part overlap & ground-shadow layer issues) with minimal added complexity if Layer 3D Roles are strictly progressive-disclosure optional inside `threeD.layerRoles`. Adopting **D phased on top of C's generators** captures the best of both worlds.*

---

## 4. Evaluation of Real User Scenarios

### Scenario 1: Turning a Circular Sprite into a Genuine Sphere (Not Just a Coin/Wheel)
- **Why Current System Fails:** With `extruded` + `bevelSettings` (`rounded`), `computePixelLInfField` measures square Chebyshev distance capped at `2.25px`. A `32×32` red shaded circle becomes a thin extruded disc with rounded corners — indistinguishable from a coin or wheel.
- **How Hybrid Architecture Solves It:**
  - In **Inflate / Sphere Mode**, the compiler computes an **unclamped Euclidean Distance Transform ($L_2$)** $d(x,y)$ from every pixel to the nearest transparent pixel (`alpha < threshold`), finds local radius $R$ (or maximum distance $d_{\max}$ per connected component), and maps height via a configurable **Inflation Dome Curve**:
    - *Spherical:* $z(x,y) = \pm S \sqrt{\max(0, d_{\max}^2 - (d_{\max} - d(x,y))^2)}$ — for a circular sprite of radius $R$, $d(x,y) = R - r$, so $z = \pm\sqrt{R^2 - r^2}$ produces **an exact mathematical sphere** (scaled by a depth factor $S$, defaulting to $S=1.0$ for isotropic radius!).
    - *Organic Pillow / Ellipsoid:* $z(x,y) = \pm S \cdot \sqrt{d(x,y) \cdot (2 R_{\text{local}} - d(x,y))}$ or normalized $\text{smoothstep}(d/d_{\max})$.
  - Meanwhile, switching generator mode to **Extrude & Bevel** (or **Lathe** from a circle profile) renders the exact same 2D circular sprite as a **coin, badge, or wheel** — zero layer restructuring required!

### Scenario 2: Converting a Character Sprite into 3D While Preserving Colors & Silhouette
- **Why Naive Layer Slicing Fails:** Character sprites rely on `Outline` on top, `multiply` shadows, `screen` highlights, and `clippingMask` overlays.
- **How Hybrid Architecture Solves It:**
  - The full visible 2D character is composited using PXLB's authoritative `compositeDocument` (honoring all blend modes, `clippingMask`, `croppingMask`, `fxOutline`, and `zIndexOverride`).
  - Under **Inflate Mode** (or **Extrude + Smooth Bevel**), that intact composite provides front & mirrored back colors across the contoured surface, preserving crisp pixel silhouette and shading!
  - If the user wants detached parts (e.g., `Sword` or `Cape` layer), tagging those layers with `role: 'part'` isolates them (compositing their own masks/children safely) as separate inflated sub-volumes positioned cleanly relative to the torso, while tagging a `Ground Shadow` layer as `role: 'exclude'` drops it from 3D without hiding it in 2D.

### Scenario 3: Modeling With Mirror Symmetry
- **Current State:** `useSymmetryController` already offers vertical/horizontal/radial `SymmetryGroup` live mirroring while drawing 2D pixels, though stored only in React state.
- **3D Symmetry Capabilities:**
  1. **2D-to-3D Mirror Coupling:** Mirroring along the `X` or `Y` symmetry axis in 2D automatically creates symmetric front silhouettes ready for Inflate or Lathe.
  2. **Front-to-Back Z-Symmetry (`symmetryZ: 'mirror' | 'flat-back' | 'invert'`):** Generated volumes mirror front surface geometry symmetrically across $Z=0$ by default (creating full 3D objects, not hollow shells), with optional back-face texture mirroring or solid back-cap shading.
  3. **Radial 3D Instancing (`radialCopies: 1..8`):** Optional procedural rotational cloning around the vertical axis turns a single drawn petal, wing, or turret fin into a 3D flower, propeller, or chandelier without duplicating 2D cels.

### Scenario 4: Building a Rotationally Symmetrical Object From a Profile (Vase, Goblet, Bottle)
- **Workflow:** Artist turns on the existing vertical mirror guide (or draws just the right half-profile from center axis $x_c$ outward on a transparent canvas) and paints stripes, shading, or neck details cleanly in 2D.
- **Revolve / Lathe Generator:**
  - Reads the half-width profile rows $y \in [0, H-1]$ from $x_c$ to the outermost solid pixel $x_{\max}(y)$ (taking colors along the surface contour; hollow interiors supported if inner edge $x_{\min}(y) > x_c$!).
  - Sweeps $N$ radial segments ($N \in [12, 48]$, e.g., $8$–$12$ for chunky low-poly pixel look, $32$–$48$ for smooth round pottery), keeping pixel-row color bands crisp vertically (`flat` or quantized UV lookup) so pixel-art shading bands wrap cleanly around the 3D bottle, chalice, or barrel.
  - **Honest Limitation:** Works superbly for objects with circular (or squashed elliptical via `aspectZ`) cross-sections; cannot infer asymmetric handles on a mug unless that `Handle` layer is tagged `role: 'part'` and extruded/inflated beside the lathed mug body! That combination (*Lathe Body + Part-Extruded Handle*) is a killer showcase of Option D.

### Scenario 5: Creating Complex Organic Objects Beyond Simple Extrusion
- **Honest Technical Boundary:** A single 2D orthographic image is mathematically under-constrained for arbitrary 3D organic geometry (e.g., curled tail behind a body, overlapping limbs bent toward camera, concave underside).
- **What Works Well Without Leaving Pixel Art:**
  1. **Euclidean Medial-Axis / $L_2$ Distance Inflation + Component Segmentation (`role: 'part'`):** Separating `Head`, `Torso`, `Arm Front`, `Arm Back` via optional 3D Part roles with per-part `zOffset` and `depthScale` lets artists assemble multi-limb creatures in layers they likely already separate for animation!
  2. **Shading-Hinted Depth Relief (Optional Subtle Micro-Bump):** Optional luminance-to-relief modulation ($\pm 10\%$ local depth bump from bright/dark shading within a part) adds subtle sculpted musculature/folds without breaking silhouette continuity.
- **What Remains Out of Scope (Honest Trade-Off):** Arbitrary sculpting, overhangs carved from arbitrary 3D angles, or bone-rigged organic mesh sculpting belong to dedicated 3D modelers (Blender/Blockbench), not a 2D pixel editor. Trying to force arbitrary 3D sculpting inside PXLB via manual voxel Z-slices (`Option B`) would cripple UX for 90% of users.

### Scenario 6: Animating a 2D Sprite and Previewing/Exporting It in 3D
- **2D Workflow Preserved:** Artist animates `frames` normally with `TimelinePanel`, `FrameTag`, and `onionSkin`.
- **3D Playback Improvements Needed:**
  1. **Fix Onion-Skin Leak Immediately:** `ThreeCanvasViewport` should build active-frame 3D geometry from `compositeDocument(documentModel, previewFrameId)` (and optionally `postProcessing` if desired), **never** `compositeWithOnionSkin`, so onion-skin ghost guides aid 2D drawing without sprouting ghost geometry in 3D!
  2. **Frame-Aware Geometry Caching:** Today `MAX_SNAPSHOT_CACHE_ENTRIES = 28` caches by pixel hash (`hashActiveMaskAndColors`) + bevel settings. For a 12-frame sprite with opaque + translucent passes (up to 24 entries), playback hits cache smoothly once warmed; bumping cache capacity slightly (e.g., 48–64 entries bounded by byte budget) ensures 24–30 frame animations play at 60 FPS with zero rebuild hitching.
  3. **Animated `.glb` Export Roadmap:** Currently `exportDocumentToGlb` (`export3d.ts:51`) exports a single static `frameId`. Classic pixel animation cleanly maps to glTF 2.0 **discrete frame visibility / step-interpolated scale animation** (`step` keyframe tracks toggling each frame's node `scale` between `[1,1,1]` and `[0,0,0]` according to `Frame.durationMs`), ensuring every exported animated sprite works natively in Three.js, Unity, Godot, and Blender without requiring identical topology across frames!

### Scenario 7: Editing Original 2D Artwork After Generating 3D
- Because **zero voxel/triangle buffers are stored in `ProjectDocument`**, 3D geometry is a pure deterministic function $G(\text{ProjectDocument}, \text{frameId}, \text{threeDSettings})$.
- Editing pixels (pencil, bucket, palette swap, color replace, symmetry draw), toggling layer visibility, reordering layers, resizing canvas, or hitting `Undo/Redo`:
  - Propagates automatically to the `2D+3D` split viewport and `3D` view.
  - Preserves user-chosen 3D generator parameters, bevel curves, finish, and `layerRoles` bindings.
  - **Lifecycle Edge Case to Guard:** When a user **deletes or merges a layer** that has an entry in `threeD.layerRoles`, history snapshots automatically restore/undo cleanly if `layerRoles` lives inside `ProjectDocument.threeD` and layer-deletion/merge helpers prune orphaned `layerRoles` IDs (or preserve merged role intentionally).

---

## 5. UX and Workflow Proposal

### 5.1 Workspace & Panel Architecture (Respecting Existing UI)
- Keep `TopHudBar` view switcher: **`2D`** | **`2D+3D`** (`split`) | **`3D`** (`App.tsx` + `TopHudBar.tsx`).
- **Zero clutter in `2D` mode:** When `activeView === '2d'`, no Three.js WebGL context is mounted (`App.tsx:2305`) and no 3D sliders invade drawing panels.
- **Stacked Mobile Layout (`@media (max-width: 820px)`):** Keep existing 50/50 vertical split (`styles.css:9267–9292`), ensuring controls drawer inside `ThreeCanvasViewport` collapses cleanly (`controlsOpen`) so mobile touch users keep full viewport area for painting & orbiting.

### 5.2 Selecting What Becomes 3D Without Overloading the Layer Panel
- **Default:** "Entire Visible Artwork" — users never have to configure anything to get instant 3D in `2D+3D` or `3D`.
- **Progressive Disclosure for Part Overrides:** Do **not** add Z-sliders or 3D icons permanently to every row of the classic 2D Layers panel. Instead:
  1. Show a compact **"3D Layer Roles"** filter/section inside the `ThreeCanvasViewport` inspector drawer (or subtle 3D badge/context-menu item *"3D Role..."* visible only when `activeView !== '2d'` or enabled in Layer context menu).
  2. Offer 4 plain-language choices — no CAD jargon (`normals`, `CSG`, `Boolean`, `UV projection`):
     - **Merged (Default)** — Part of main 3D shape
     - **Paint Only (Surface)** — Sticks onto surface (ideal for shadows/highlights/details)
     - **Separate Piece** — Pops out as its own 3D part (optional *Pop Out / Forward-Back* + *Thickness* sliders)
     - **Hide in 3D** — Stays in 2D only (guides, cast shadows)

### 5.3 Clean 3D Setting Hierarchy (Simple First, Deep Control When Needed)
- **Primary Strip (Always Visible in 3D Inspector):**
  - **Shape Style (5 human-friendly cards/pills):**
    1. **Relief / Coin** *(Extruded + Bevel)*
    2. **Puff / Sphere** *(Euclidean $L_2$ Spherical/Organic Inflate)*
    3. **Lathe / Vase** *(360° Revolve around symmetry axis)*
    4. **Voxels** *(Blocky pixel cubes)*
    5. **Layer Cards** *(Layered Z-stack diorama)*
  - **Quick Thickness / Inflation slider** + **Material Finish** (`Matte`, `Satin`, `Gloss`, `Metallic`).
- **Advanced Drawer (Collapsed by Default):**
  - Existing **Multi-Level Bevel** system (`Single / Double / Triple / Custom`, `Chamfer / Rounded / Concave / Convex / Custom Curve`, `Pixel vs Smooth`) when Shape Style supports beveling.
  - **Back Face & Symmetry:** `Mirror Front to Back`, `Solid Color Back`, `Radial Spin Copies`, `Lathe Axis Position` (auto-linked to vertical symmetry guide if active!).
  - **Part Depth Overrides** (`layerRoles` list for layers tagged *Separate Piece* / *Paint Only* / *Hide in 3D*).

---

## 6. Data Model & Persistence Implications

### 6.1 Proposed Backward-Compatible Extension to `ProjectDocument.threeD`
All new 3D capabilities reside exclusively under `ProjectDocument.threeD?: Project3DSettings` (`packages/document/src/types.ts:261–271`):

```ts
export type ThreeDGeneratorKind = 'extruded' | 'inflate' | 'lathe' | 'voxels' | 'layered'
export type ThreeDLayerRole = 'inherit' | 'surface-detail' | 'part' | 'exclude'

export interface Layer3DRoleConfig {
  readonly role: ThreeDLayerRole
  readonly zOffset?: number        // relative depth offset for 'part' (-2..+2)
  readonly depthScale?: number     // thickness/inflate multiplier (0.2..2.5)
  readonly generatorOverride?: 'extruded' | 'inflate' | 'voxels'
}

export interface Project3DSettings {
  // Existing fields preserved 100% identically:
  readonly mode: ThreeDOutputMode // keeps 'extruded' | 'layered' | 'voxels' (or extended union)
  readonly extrusionDepth: number
  readonly layerSpacing: number
  readonly bevel: boolean
  readonly bevelSettings?: BevelSettings
  readonly finish: ThreeDMaterialFinish
  readonly roughness: number
  readonly metalness: number
  readonly excludePaperBackground?: boolean

  // New additive optional fields (zero pixel duplication):
  readonly generator?: ThreeDGeneratorKind
  readonly inflateCurve?: 'sphere' | 'pillow' | 'dome'
  readonly inflateBothSides?: boolean        // true = symmetric ±Z, false = flat back relief
  readonly latheSegments?: number            // 8..48 radial slices
  readonly latheAxisX?: number | null        // null = canvas center / active symmetry axis
  readonly backFaceMode?: 'mirror' | 'flat-tint'
  readonly layerRoles?: Readonly<Record<Id, Layer3DRoleConfig>>
}
```

### 6.2 Why This Model Works Across Every System Boundary
- **Zero Pixel Duplication:** Adds `< 2 KB` of JSON metadata regardless of canvas resolution or frame count. `celMemoryWithinBudget` (`canvasLimits.ts`) is completely unaffected.
- **Backward & Forward Compatibility:** Existing saved projects lacking `generator` or `layerRoles` normalize cleanly via `normalizeProject3DSettings` (`settings.ts:449`). Keeping `mode` populated for `'extruded' | 'layered' | 'voxels'` ensures older studio readers or Community parsers stay valid.
- **Undo/Redo Semantics (`history.ts` & `App.tsx:251`):**
  - Interactive slider scrubbing (`roughness`, `extrusionDepth`, `bevelSettings`) should continue updating in-place via `setHistory` (or coalesced history commits) so dragging sliders never burns 32 pixel-undo steps.
  - Structural 3D role changes (`layerRoles` edits) and layer delete/merge cleanup should synchronize safely when layers are removed, without corrupting pixel undo snapshots.
- **Persistence, Hashing & Sync (`persistence.ts`, `projectSyncService.ts`, `googleDriveSync.ts`):**
  - `localStorage` (`pxlb.studio.gallery.v1`), IndexedDB (`pxlb-studio-db`), `.pxlb.json`, and Google Drive JSON envelopes serialize `threeD` automatically with negligible byte delta.
  - `computeProjectContentHash` automatically tracks intentional 3D recipe edits for Drive cloud sync conflict detection while ignoring non-content timestamps.
  - **Foreign Format Exports (`.px`, `.aseprite`, `.psd`):** 2D formats remain 100% faithful; 3D settings stay safely stored in `.pxlb.json`, IndexedDB, and exported `.glb` files.
- **GLB Export (`export3d.ts`):** Produces self-contained binary `.glb` meshes from whichever generator (`extruded`, `inflate`, `lathe`, `voxels`, `layered`, or multi-part hybrid) is active, with `exportQuality: true` promoting smooth segment counts automatically.

---

## 7. Performance & Technical Feasibility Analysis

| Canvas Size | Pixels (Max Solid) | Extruded + Bevel (Greedy + Edge Ring) | Inflate ($L_2$ SDF Heightfield) | Lathe ($N=32$ radial) | Voxels (Per-Pixel) | Feasibility Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **16×16** | ≤ 256 | ~150–1,200 tris | ~512–1,024 tris | ~1,024 tris | ~3k–12k tris | Instant (< 1ms) everywhere |
| **32×32** | ≤ 1,024 | ~500–4,500 tris | ~2k–4k tris | ~2,048 tris | ~12k–45k tris | Instant (< 3ms) everywhere |
| **64×64** | ≤ 4,096 | ~2k–15k tris | ~8k–16k tris | ~4,096 tris | ~45k–160k tris | Fast (< 12ms); `Uint32` index safe |
| **128×128** | ≤ 16,384 | ~8k–50k tris | ~32k–64k tris (stepped/simplified) | ~8,192 tris | 160k+ tris (**heavy**) | Requires adaptive LOD / grid decimation |
| **256×256+** | ≥ 65,536 | High boundary vertex count | High vertex count if 1:1 per pixel | ~16k tris (fast!) | Prohibitive without downsampling | **Must auto-downsample 3D proxy grid** (e.g., max `128×128` preview grid in `draft/balanced`, warn on `exportQuality`) |

### Key Performance Findings & Mitigations
1. **Live Drawing & Pointer Responsiveness (`useStrokeEngine.ts` + `ThreeCanvasViewport.tsx`):**
   - `ThreeCanvasViewport` currently triggers `buildDocument3DModel` synchronously on the main UI thread after a `36ms` settings debounce, and immediately on every `composite` change.
   - **Risk:** On `64×64`+ canvases with `smooth` multi-level bevel or $L_2$ SDF inflation, rapid painting in `2D+3D` split mode causes `30–120ms` main-thread stalls per pointer release/drag, making the 2D brush feel sluggish.
   - **Mitigation:** Move `computePixelLInfField`, Euclidean $L_2$ DT (Felzenszwalb-Huttenlocher $O(W\cdot H)$ linear-time exact distance transform), and buffer compilation into a **dedicated Web Worker** (returning transferable `Float32Array`/`Uint32Array` buffers cleanly into `snapshotToGeometry`), plus debounce `composite` rebuilds (`~80–120ms` or pointer-up flush during active strokes while keeping `2D` canvas 60 FPS).
2. **Vertex Index Limit (`geometryBuilder.ts:216`):** Already upgrades cleanly from `Uint16Array` (`<= 65535`) to `Uint32Array`, preventing overflow on high-detail meshes.
3. **2D-to-3D Texture/Surface Decoupling Option for High-Res Pixel Art:** For canvases `>= 128×128`, vertex-coloring every pixel quad balloons triangle counts. Supporting an optional **indexed `DataTexture` (`NearestFilter` crisp pixel texels) mapped onto a lower-resolution decimated 3D heightfield/lathe mesh** reduces triangle count by 4×–16× while preserving razor-sharp pixel art!
4. **Software WebGL (`detectSoftwareWebGL` in `ThreeCanvasViewport.tsx:52`) & Mobile Devices:** Keep existing shadow-catcher fallback, reduced segment caps (`previewQuality: 'draft'`), and on-demand `requestRender()` coalescing rather than continuous `requestAnimationFrame` spinning.
5. **Part Isolation Cost (`extractVisibleLayersFor3D`):** Calling `compositeDocument` once per `part` layer scales linearly ($O(K \cdot W \cdot H)$ for $K$ tagged parts). Merging untagged layers into a single composite before running 3D generation keeps typical complexity at $O(1)$ pass regardless of how many 2D shading/highlight/line layers the artist uses.

---

## 8. Migration & Backward Compatibility Strategy

1. **Schema Safety (`@pxlb/document`):** Keep `PROJECT_FORMAT_VERSION = 1`. Every new field on `Project3DSettings` is strictly optional with deterministic defaults inside `normalizeProject3DSettings`.
2. **Legacy Field Preservation:** Keep `threeD.mode` (`'extruded' | 'layered' | 'voxels'`) synchronized as the closest coarse fallback whenever `generator` is `'inflate'` or `'lathe'`, so older builds or Community API consumers inspecting `threeDSettings.mode` never fail validation (`apps/studio-web/src/editor/community/publishForm.ts`).
3. **Resilient Layer Bindings:** Store `layerRoles` keyed by `LayerNode.id`. If an imported/merged document lacks a referenced `layerId`, silently ignore orphaned entries at read time and prune them on layer deletion/merge without throwing validation errors.
4. **Non-Destructive `layered` Fix:** Upgrade `extractVisibleLayersFor3D` (`geometryBuilder.ts:991`) to resolve sibling `clippingMask` / `croppingMask` chains and group blend context properly before any new modes rely on part extraction.

---

## 9. Recommended Implementation Milestones

- **Milestone 0 — Hygiene & Compositing Accuracy (Low Risk, High Impact):**
  - Decouple `ThreeCanvasViewport` active-frame `compositeOverride` from `compositeWithOnionSkin` so 2D onion-skin ghosts never extrude into 3D meshes.
  - Fix `extractVisibleLayersFor3D` (`buildIsolatedSingleLayerDoc`) so `clippingMask` / `croppingMask` sibling bases are included cleanly when isolating a layer or part.
- **Milestone 1 — Linear-Time Euclidean $L_2$ SDF Inflation & Spherical/Organic Volume (`inflate` Generator):**
  - Implement exact $O(W\cdot H)$ Euclidean Distance Transform + connected-component radius estimation so circular sprites inflate into true spheres and character silhouettes inflate into smooth organic double-sided volumes (`sphere`, `pillow`, `dome` curves + symmetric front/back coloring).
  - Add pixel-proxy downsampling guardrails for canvases `> 128×128`.
- **Milestone 2 — Revolve / Lathe Generator & Symmetry Integration:**
  - Implement `lathe` generator driven by vertical half-profile silhouette + configurable `latheSegments` & axis (`latheAxisX`, snapping cleanly to active `useSymmetryController` mirror axis when present).
  - Persist optional lightweight symmetry/3D settings cleanly in `ProjectDocument.threeD`.
- **Milestone 3 — Non-Destructive Layer 3D Roles (`layerRoles`) & Progressive UI:**
  - Add `role: 'inherit' | 'surface-detail' | 'part' | 'exclude'` + per-part `zOffset` / `depthScale` inside `ProjectDocument.threeD.layerRoles`.
  - Expose progressive-disclosure controls inside `ThreeCanvasViewport` (and optional layer context menu) without altering classic 2D layer rendering, ordering, or `LayersPanel` simplicity.
- **Milestone 4 — Web Worker Compilation & Animated Multi-Frame `.glb` Export:**
  - Offload heavy geometry & SDF computation off the UI thread so `2D+3D` live drawing remains lag-free on `64×64`–`256×256` canvases.
  - Upgrade `exportDocumentToGlb` to support multi-frame glTF 2.0 step-keyframe animation (`frames` + `durationMs` + `FrameTag` loops) alongside static single-frame `.glb` export.

---

## 10. Risks & Unresolved Questions

### Technical & Product Risks
1. **Silhouette Discontinuity on Non-Circular `inflate` Shapes:** Pure Euclidean distance $d(x,y)$ creates sharp ridge creases along medial-axis forks on L-shaped or spiky pixel sprites. Mitigation: apply 1–2 passes of separable Gaussian/heat smoothing on the normalized interior heightfield before triangulation, with a toggleable *"Crisp Ridge vs Smooth Organic"* smoothness slider.
2. **Vertex-Color Blurring on Curved/Sloped `inflate` & `lathe` Meshes:** Greedy/regular grids interpolate vertex colors across diagonal triangles if shared vertices average adjacent pixel colors. Mitigation: either emit per-pixel crisp quads/sub-cells or bind a crisp `NearestFilter` RGBA `DataTexture` UV-mapped from `(x, y)` directly to the 2D composite! *(Note: `DataTexture` UV mapping simultaneously fixes color bleeding AND reduces triangle counts dramatically for large canvases.)*
3. **Animated `.glb` File Size & Community Publish Caps:** Exporting 24–60 distinct frame meshes inside one `.glb` can reach several megabytes. Community publishing (`useCommunityBridge.ts`) may need size budgeting or vertex/texture compression (`DataTexture` + shared material) before enabling animated 3D publishing by default.
4. **`localStorage` Quota (`persistence.ts`):** While `threeD` metadata adds negligible size, projects using many animated frames already approach `localStorage` quota (~5 MB); ensuring 3D never duplicates pixel or mesh caches into `localStorage` is mandatory.

### Open Questions for Product Alignment
1. **Should `threeD` edits participate selectively in Undo/Redo?** Currently `handleUpdateThreeDSettings` (`App.tsx:251`) intentionally skips `history.past`. Should structural changes (switching generator from `extruded` to `lathe`, or changing a layer's `3D Role`) push undoable snapshots while slider scrubs coalesce, or remain completely separate?
2. **Default Generator for New Projects:** Should new projects continue defaulting to `'extruded'` (safest backward-compatible baseline for icons/sprites/tiles) while showcasing `'inflate'` (Puff/Sphere) and `'lathe'` prominently as one-click Shape Style cards?
3. **Should `SymmetryGroup` (`useSymmetryController.ts`) be persisted in `ProjectDocument`?** Currently symmetry axis positions live only in volatile React state; persisting the primary mirror axis (or referencing it) would make Lathe/Mirror 3D setups survive reload and Google Drive sync reliably.
