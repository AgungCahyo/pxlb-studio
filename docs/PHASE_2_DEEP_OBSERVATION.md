# PXLB Studio Next — Phase 2 Deep Interaction Observation

**Version:** 0.2  
**Date:** 27 November 2026  
**Method:** Reference-driven  
**Scope:** Tools, layer/cel workflow, animation, gestures, color, responsive translation

## 1. Evidence and confidence

This phase is based on Pixquare's official documentation and its official beginner tutorial. The tutorial provides a useful end-to-end chapter map, while the documentation provides detailed behavior for selected tools and workflows.

Evidence labels:
- **DOCUMENTED:** behavior explicitly described in official Pixquare docs.
- **VIDEO CHAPTER:** topic demonstrated in the official Pixquare tutorial, but not independently inspected frame-by-frame here.
- **PXLB DESIGN ADAPTATION:** recommendation for PXLB Studio Next, not a claim about Pixquare.
- **OPEN:** requires direct screenshot or hands-on validation.

Primary video reference:
- Pixquare Tutorial for Beginners, official channel: https://www.youtube.com/watch?v=xPD_FRNjTKQ
  - 03:21 Brush, Color Picker, Eraser
  - 08:29 Lines, Bucket, Shapes
  - 12:06 Selection, Move and Transform
  - 14:57 Adjustment Tools, Handy Joystick, Grids
  - 17:56 Layers
  - 22:31 Tilemap Editor
  - 25:22 Animation
  - 28:45 Exporting Files

## 2. Workspace and interaction model

### 2.1 Interface composition

Pixquare documents ten principal interface areas:
1. Toolbox.
2. Settings entry and save action.
3. Size and opacity sliders, undo/redo, quick eyedropper.
4. Symmetry controls.
5. Floating reference images.
6. Gesture pad.
7. Palette panel.
8. Combined timeline/layer panel.
9. Preview.
10. Contextual menu.

The documented design principle is to keep only essential UI permanently visible; other areas can collapse or hide. Many UI elements can be resized or repositioned.

**PXLB adaptation**
- Desktop: persistent tool rail, central canvas, docked inspector/timeline, optional preview.
- Tablet: canvas-first with collapsible panels and touch-sized controls.
- Mobile: focus canvas, tool drawer, contextual bottom sheet, full-screen layer/timeline sheet.
- Do not shrink a desktop layout proportionally onto mobile.
- Never make a critical action hover-only.

### 2.2 Contextual actions

Pixquare's contextual menu changes based on the current canvas state and appears at the screen edge. It can expose actions relevant to the selected object/tool without permanently occupying workspace.

**PXLB adaptation**
Use a shared contextual-action registry. The same command should be accessible through:
- Contextual toolbar or menu.
- Keyboard shortcut where applicable.
- Accessible command/menu entry.
- Touch-friendly bottom sheet on mobile.

Do not encode business logic separately in each UI presentation.

### 2.3 Gesture and quick-action catalog

| Gesture / quick action | Pixquare documented behavior | PXLB responsive proposal |
|---|---|---|
| Two-finger pan | Pan canvas | Touch gesture only when not drawing; stylus and mouse alternatives |
| Pinch | Zoom canvas | Pinch zoom with stable centroid anchor |
| Quick pinch | Fit canvas to screen | Optional gesture; also provide visible Fit command |
| Rotate gesture | Rotate canvas | View-only rotation, not pixel transform |
| Two-finger tap | Undo | Optional configurable gesture; never sole undo path |
| Two-finger hold | Rapid undo | Consider excluding from initial release due to accidental activation |
| Three-finger tap | Redo | Optional configurable gesture |
| Three-finger hold | Rapid redo | Consider excluding from initial release |
| One-finger double tap | Finish current tool | Context-specific; must not conflict with browser double-tap zoom |
| Four-finger tap | No-UI mode | Desktop/tablet optional focus mode; mobile may use explicit control |
| Long press canvas | Quick eyedropper | Configurable; show temporary eyedropper state |
| Left swipe | Next frame | Only when pointer is in timeline/canvas gesture region; configurable |
| Pencil double tap/squeeze | Quick tool or palette | Map to supported stylus APIs; fallback control required |
| Drag color onto canvas | Bucket fill | Desktop drag-and-drop and touch long-press; include explicit fill tool |
| Hold preview button | Temporarily inspect 100% zoom | Provide keyboard/button equivalent |
| Three-finger slide | Adjust brush size/opacity | Optional; expose sliders and numeric values regardless |

**Key responsive risk:** gestures compete with browser navigation, page scrolling, text selection, OS gestures, and drawing input. PXLB must define explicit gesture priority by active pointer type, active tool, and interaction region.

## 3. Drawing tool behavior

### 3.1 Brush

Pixquare documentation describes:
- Brush types: regular, spray, spray with opacity.
- Stroke types: round, square, spray, spray with opacity, jumble, blur, custom.
- Pixel-perfect option to reduce jittery pixels.
- Stabilizer to reduce jagged strokes.
- Watercolor behavior for translucent colors; unavailable in indexed mode.
- Pressure sensitivity with configurable pressure curve.
- Contour mode that closes and fills the area.
- Dithering using current color and transparency, with pressure/intensity and presets.

**PXLB requirements**
- Separate brush type from brush tip/stroke behavior.
- Store tool configuration as typed, serializable settings.
- Make pressure optional and capability-detected.
- Provide a no-pressure fallback with predictable output.
- Keep stabilizer latency measurable and user-controllable.
- Test pixel-perfect line output with deterministic fixtures.
- Treat indexed mode as a separate rendering/document concern, not a brush UI toggle.
- Clarify whether brush randomness is seeded for repeatable undo/replay.

### 3.2 Move and transform

Pixquare's Move tool documents:
- Move, resize, rotate, skew, and perspective transform.
- Work with multiple layers of the same type, multiple frames, and folders.
- If a selection exists, transform the selection; otherwise transform all content of selected layers.
- Scale, skew, and perspective modes.
- Snapping rotation to 0/90/180/270 degrees and movement to other layer content boundaries.
- Rotsprite rotation for cleaner pixel-art edges.
- Precise movement via arrow keys.

**PXLB requirements**
- Explicit transform target resolution: active selection vs selected layer content vs selected frames.
- Separate preview from commit/cancel.
- Preserve original pixels until commit.
- Define nearest-neighbor and pixel-art rotation modes; evaluate Rotsprite-like behavior separately.
- Provide keyboard nudging and touch numeric/step controls.
- Ensure handles are large enough for tablet/mobile.

### 3.3 Selection

Pixquare documents five selection types:
- Box.
- Ellipse.
- Lasso.
- Polygon.
- Magic wand.

And five selection modes:
- Replace.
- Add/union.
- Subtract.
- Intersect.
- Exclusive/XOR.

Magic wand has contiguous, tolerance, and sampling-mode options. Selection is represented by an animated dashed boundary; tapping canvas can deselect.

**PXLB requirements**
- Model selection as a mask independent from pixel content.
- Define mask operations with unit tests, especially XOR and intersect.
- Magic wand should reuse well-defined sampling/tolerance semantics.
- Provide visible active-selection state and explicit deselect command.
- Touch UX must support polygon point placement and lasso completion.
- Selection operations must participate in undo/redo.

### 3.4 Fill / bucket

Pixquare documents:
- Contiguous and non-contiguous fill.
- Tolerance.
- Solid, linear gradient, and radial gradient.
- Optional dithering for gradient.
- Perfect-angle snapping for linear gradients.
- Sampling from selected layer, a chosen sampling layer, or visible layers.
- Tolerance compares channel values in RGBA and palette indices in indexed mode.

**PXLB requirements**
- Separate boundary sampling source from destination layer.
- Make fill cancellable for large areas.
- Use worker execution where profiling supports it.
- Define tolerance in the selected color model.
- Gradient preview must be non-destructive until commit.
- Test fill boundaries, transparent pixels, and layer visibility.

### 3.5 Color adjustment

Pixquare documents highlight/midtone/shadow/all tone selection, HSV or RGB adjustment, sliders for hue/saturation/value/R/G/B/alpha, layer scope, frame scope, and live preview. The documentation warns that preview can lag on many layers/frames.

**PXLB adaptation**
- Preview should have a clear performance mode and cancellation path.
- Scope must be explicit: selected layers, visible layers, all layers; selected frames or all frames.
- Prefer non-destructive adjustment objects where feasible, with rasterize/apply command.
- Benchmark large-scope previews before exposing them as default.

## 4. Layer and cel workflow

### 4.1 Layer operations

Official documentation describes:
- Create and duplicate one or multiple layers.
- Alpha lock.
- Layer effects: color overlay, outline, anti-aliasing, pattern overlay; effects can be rasterized.
- Blend modes.
- Masking: cropping and clipping.
- Merge selected layers.
- Copy/cut and paste layers/groups.
- Layer opacity, row color, rename, visibility/lock, reorder and groups.

Pixquare's documented blend modes include Normal, Darken, Multiply, Color Burn, Lighten, Screen, Color Dodge, Overlay, Soft Light, Hard Light, Difference, Exclusion, Hue, Saturation, Color, and Luminosity.

**PXLB requirements**
- Layer effects must have explicit non-destructive/destructive semantics.
- Distinguish alpha lock, clipping mask, and cropping mask; they are not interchangeable.
- Blend modes need visual test fixtures and documented color-space behavior.
- Batch layer operations should be one undo transaction where appropriate.
- Group opacity and group compositing semantics require tests.
- Avoid silently merging masks/effects without warning or reversible history.

### 4.2 Cel model

Pixquare defines a cel as the intersection of one layer and one frame.

Documented cel capabilities:
- Select cel.
- Per-cel opacity, inheriting layer opacity by default.
- Per-cel z-index override.
- Per-cel custom string data.
- Link cels within a layer; editing linked cels affects all linked instances.
- Duplicate-frame behavior can be configured to link or not link new cels.
- Unlink cels.
- Copy/cut/paste multiple cels using drag interaction.

**PXLB requirements**
- The document model should represent frame/layer/cel explicitly.
- Linked cels require shared references and a well-defined edit propagation policy.
- Evaluate copy-on-write to prevent surprising accidental changes.
- Cel opacity must remain distinct from layer opacity.
- Custom metadata needs schema/versioning and size limits.
- Z-index overrides require compositing-order tests.
- Mobile needs a non-drag alternative for copy/cut/link operations.

### 4.3 Frame and animation

Pixquare documents:
- First/previous/play/scrub/next/last controls.
- Add empty frames, duplicate frames, remove frames.
- Frame duration.
- Contextual menu for selected frames.
- Onion skin toggle and extensive settings.
- Optional looping navigation and navigation that ignores tags.

Onion skin settings include backward/forward count, opacity, opacity step, per-layer mode, looping, backward tint, and forward tint.

**PXLB requirements**
- Playback state must be separate from edit selection state.
- Timeline scrubbing must not accidentally draw on canvas.
- Onion skin is an overlay render pass and must never alter saved pixels.
- Frame duration and frame tags must survive native save/load and export.
- Multi-frame operations must be undoable and deterministic.
- Provide a compact mobile timeline with horizontal scrolling and a full-screen editing sheet.

## 5. Color and palette workflow

### 5.1 Color modes

Pixquare documents RGBA and Indexed modes:
- RGBA stores independent color values per pixel; palette is a convenience for choosing colors.
- Indexed stores palette indices per pixel; pixels use palette entries rather than arbitrary RGBA values.
- Palette changes can recolor all pixels referencing an index.
- Pixquare documentation states an indexed palette limit of 254 colors.
- Blend mode and layer opacity remain available in indexed mode.

**PXLB architecture decision**
Indexed mode must be represented in the document/pixel model and export pipeline. It cannot be simulated by merely restricting the color picker. The current PXLB palette limit of 256 needs a deliberate compatibility decision and must not be silently changed.

### 5.2 Color picker and palette

Pixquare documents four picker types: HSV, HSL, wheel, and RGB. It has full-size and compact states, hex entry, color history, and synchronization with the palette panel.

Palette sorting supports ascending/descending by hue, saturation, light, value, red, green, blue, and alpha. In indexed mode, sorting can remap indices to preserve the image's visible colors.

**PXLB requirements**
- Shared color model behind multiple picker presentations.
- Exact hex/RGB entry and validation.
- Palette sorting must preserve image appearance in indexed mode by remapping indices.
- Palette import/export must validate color count and transparency behavior.
- Provide keyboard input and touch-friendly compact picker.

## 6. Reference images and symmetry

### Reference images

Pixquare floating reference images are workspace objects, not canvas layers. Users can import multiple images, choose which are active, reposition/minimize them, and sample colors by long-press-drag.

**PXLB adaptation**
- Keep reference board separate from document layers and exports.
- Support visibility, position, scale, and lock.
- Desktop floating/dockable panel; tablet overlay; mobile reference sheet.
- Make color sampling available without adding the image to the document.

### Symmetry

Pixquare supports symmetry groups composed of multiple intersecting lines, with mirror or rotate mode, position/rotation controls, line count, color, enable/disable, and add/remove operations.

**PXLB adaptation**
- Symmetry guides are view/document assistance, not artwork layers.
- Stroke engine receives symmetry transforms and emits deterministic pixel operations.
- Provide clear visual indication of active symmetry.
- Test symmetry at canvas edges, odd/even dimensions, and non-integer centers.
- Mobile controls should use numeric inputs and drag handles with adequate size.

## 7. Tileset and tilemap workflow

Pixquare documents a dedicated tilemap layer and tileset editor. The tileset panel has tile tools (move, brush, eraser, tile bucket, eyedropper), actions (new, duplicate, remove), multi-tile placement modes (random/in-order), reorder modes (move/swap), auto-new-tiles, tiles-per-row, and grid customization.

It supports importing `.pxts` and image files, exporting `.pxts` and PNG, and converting regular layers to tilemap layers with options such as selected-area-only, keep arrangement, and handling duplicates/empty tiles.

**PXLB requirements**
- Tilemap is a typed document layer, not a standard raster layer with a grid overlay.
- Separate tile definitions/tileset assets from tilemap cell assignments.
- Define stable tile IDs and deterministic reordering.
- Random placement should use reproducible seeds if included in undo/history.
- Convert-layer workflow needs preview and rollback.
- Responsive UI: desktop side-by-side tileset and canvas; tablet collapsible tileset; mobile dedicated full-screen tile browser/editor.

## 8. PXLB Studio Next product decisions from this phase

| ID | Decision | Recommendation | Priority |
|---|---|---|---|
| P2-01 | Responsive panel model | Dock on desktop, collapsible dock/sheet on tablet, drawer/sheet on mobile | P0 |
| P2-02 | Contextual action system | Shared command registry across menu, shortcut, touch sheet | P0 |
| P2-03 | Gesture arbitration | Explicit priority by pointer type, tool, and interaction region | P0 |
| P2-04 | Selection model | Independent mask with 5 operations and tool types after baseline comparison | P1 |
| P2-05 | Transform pipeline | Preview/commit/cancel, explicit target, pixel-art rotation options | P1 |
| P2-06 | Fill sampling | Selected layer / sampling layer / visible composite | P1 |
| P2-07 | Cel representation | First-class layer-frame intersection; linked cels and per-cel properties | P1 |
| P2-08 | Onion skin | Overlay renderer separate from document pixels | P1 |
| P2-09 | Indexed color | True indexed pixel representation; palette remapping | P2 |
| P2-10 | Reference board | Workspace object independent from document layer tree | P1 |
| P2-11 | Symmetry | Transform-aware stroke pipeline, not duplicated UI-only strokes | P2 |
| P2-12 | Tilemap | Separate tilemap and tileset data model | P2 |

## 9. Open verification tasks

The following details are not yet fully verified from public text alone:
1. Exact visual states and controls from screenshots in the docs.
2. Default values and min/max ranges for tool options.
3. Full set of keyboard shortcuts and remapping UX.
4. Exact layer hierarchy drag/drop behavior at all nesting levels.
5. Undo grouping for multi-select layer/cel operations.
6. Precise brush algorithms and pixel-perfect edge cases.
7. Export format compatibility edge cases.
8. Pixquare behavior at different iPad screen sizes and iPhone portrait.
9. Whether any mobile gestures conflict with system/browser gestures in a web implementation.
10. Exact persistence behavior for workspace layout and reference images.

## 10. Source references

- Official Pixquare beginner tutorial: https://www.youtube.com/watch?v=xPD_FRNjTKQ
- Interface: https://docs.pixquare.art/interface-and-gestures/interface
- Gestures and quick actions: https://docs.pixquare.art/interface-and-gestures/gestures-and-quick-actions
- Keyboard shortcuts: https://docs.pixquare.art/interface-and-gestures/keyboard-shortcuts
- Tools overview: https://docs.pixquare.art/tools
- Brush: https://docs.pixquare.art/tools/brush
- Move: https://docs.pixquare.art/tools/move
- Selection: https://docs.pixquare.art/tools/selection
- Color bucket: https://docs.pixquare.art/tools/color-bucket
- Color adjustment: https://docs.pixquare.art/tools/additional-tools/color-adjustment
- Layer operations: https://docs.pixquare.art/timeline-and-layers/layer-operations
- Regular layer operations: https://docs.pixquare.art/timeline-and-layers/layer-operations/regular-layers-operations
- Group operations: https://docs.pixquare.art/timeline-and-layers/layer-operations/groups-operations
- Cel operations: https://docs.pixquare.art/timeline-and-layers/cel-operations
- Frame operations: https://docs.pixquare.art/timeline-and-layers/frame-operations
- Animation settings: https://docs.pixquare.art/settings/animation
- Color modes: https://docs.pixquare.art/misc/color-modes
- Color picker: https://docs.pixquare.art/tools/color-picker
- Palette sorting: https://docs.pixquare.art/palette/palette-sorting
- Reference images: https://docs.pixquare.art/additional-features/reference-images
- Symmetry: https://docs.pixquare.art/additional-features/symmetry
- Tilemap/tileset: https://docs.pixquare.art/misc/tilemap-tileset-system
