# PXLB Studio Next — Observation Matrix

**Document:** `OBSERVATION_MATRIX.md`  
**Version:** 0.1  
**Status:** Reference research draft  
**Method:** Reference-driven  
**Target experience:** Responsive web — desktop, tablet, mobile  
**Research date:** 27 November 2026

## 1. How to use this matrix

This matrix prevents assumptions from turning into requirements.

- **Public evidence** records what Pixquare's public listing or official documentation says.
- **Observation task** identifies what must be inspected in screenshots, documentation, or hands-on use.
- **Responsive translation** describes a possible web adaptation, not a claim about Pixquare.
- **Decision** remains provisional until the observation is complete.
- **Confidence** indicates confidence in the evidence, not implementation feasibility.

Confidence levels:
- **High:** explicitly described in official documentation or current App Store listing.
- **Medium:** mentioned publicly but detailed behavior is not described.
- **Low:** inferred from screenshots, marketing language, or incomplete references.

## 2. Workspace and navigation

| ID | Area | Public evidence | Observation task | Responsive translation for PXLB | Decision / open question | Confidence |
|---|---|---|---|---|---|---|
| WS-01 | Persistent controls | Interface docs describe permanent UI elements | Identify which controls remain visible at each screen size | Keep only essential actions persistently visible | Which controls are essential on narrow screens? | High |
| WS-02 | Collapsible panels | Most UI areas can collapse or hide | Record default open/closed state and reopen affordance | Desktop: dock/collapse; tablet: collapsible side panels; mobile: drawers/sheets | Avoid hiding core actions behind too many layers | High |
| WS-03 | Resizable panels | Panels can be resized | Record resize handles, minimum sizes, persistence | Desktop/tablet resize; mobile use fixed-height sheets or draggable sheet detents | Which panels justify resizing on touch? | High |
| WS-04 | Draggable panels | Some UI elements can be dragged | Determine docking vs free-floating behavior | Desktop drag; tablet constrained drag; mobile avoid free-floating clutter | Is full docking necessary for v1? | High |
| WS-05 | Left-hand mode | Left-hand mode documented | Identify which controls move and which remain fixed | Mirror tool placement and quick controls | Must not mirror semantic icon direction accidentally | High |
| WS-06 | Contextual menu | Menu appears according to canvas state | Capture states: no selection, selection, transform, text, layer | Contextual action bar or bottom sheet based on viewport | What actions are state-specific? | High |
| WS-07 | Preview | Separate preview can zoom/pan and sync with canvas | Inspect resize, sync, independent animation playback | Desktop floating/docked panel; tablet collapsible panel; mobile preview overlay | Is preview always available or optional? | High |
| WS-08 | Theme | Custom themes listed | Inspect theme editor scope and saved settings | CSS-token-based theme system | Theme customization after core usability | Medium |

## 3. Input, gestures, and shortcuts

| ID | Area | Public evidence | Observation task | Responsive translation for PXLB | Decision / open question | Confidence |
|---|---|---|---|---|---|---|
| IN-01 | Touch gestures | Gestures and quick actions documented | List each gesture, context, timing, and conflict | Pointer Events with explicit gesture arbitration | Browser pinch/scroll must not steal canvas gestures | High |
| IN-02 | Gesture pad | Configurable gesture pad listed | Inspect location, actions, customization | Optional on-screen command pad on touch devices | Can it be user-configurable without overwhelming UI? | High |
| IN-03 | Joystick | Joystick shortcut option listed | Inspect use cases and available commands | Optional floating directional control | May be unnecessary on desktop | Medium |
| IN-04 | Keyboard shortcuts | Shortcut options listed | Build complete shortcut map and remapping behavior | Central command registry; keyboard and menu share commands | Shortcut conflicts with browser and OS | High |
| IN-05 | Stylus pressure | Apple Pencil sensitivity and touch rejection listed | Inspect pressure curves, supported tools, palm rejection | Pressure API where available; fallback to fixed-size pointer | Browser/device support varies | High |
| IN-06 | Quick actions | Quick actions referenced in interface docs | Inspect hold, squeeze, tap, and gesture mappings | Contextual shortcut surface with accessible alternatives | Which actions deserve one-step access? | Medium |
| IN-07 | Left/right hand | Left-hand mode listed | Test all controls, popovers, and contextual menus | Workspace handedness preference | Must apply consistently across breakpoints | High |

## 4. Canvas and drawing tools

| ID | Area | Public evidence | Observation task | Responsive translation for PXLB | Decision / open question | Confidence |
|---|---|---|---|---|---|---|
| CV-01 | Canvas navigation | Canvas rotation and preview navigation listed | Inspect zoom anchors, pan, rotation, reset, fit | Dedicated viewport transform independent from document pixels | Define trackpad, mouse, touch, stylus behavior | Medium |
| CV-02 | Pixel-perfect brush | Listed in brush capabilities | Inspect algorithm, corners, diagonals, speed | Deterministic pixel pipeline with test fixtures | Must be pixel-grid consistent at every zoom | High |
| CV-03 | Stabilizer | Version history mentions stabilizer improvements | Inspect smoothing modes and latency | Optional stroke stabilization with low-latency preview | Balance smoothing vs input lag | High |
| CV-04 | Dithering | Brush and eraser dithering listed | Inspect pattern presets and scaling | Pattern engine with stable document-space coordinates | Dither pattern must not shift with zoom | High |
| CV-05 | Spray / blur / jumble | Listed as brush options | Record controls, presets, random seed behavior | Modular brush behaviors | Is deterministic replay required for history? | Medium |
| CV-06 | Line and curve | Straight and curve modes listed | Inspect curve construction and editing | Tool preview + committed raster operation | Which curve model is most usable on touch? | High |
| CV-07 | Shapes | Rectangle/ellipse, filled, ratio constraint | Inspect modifiers and preview | Pointer/keyboard modifier abstraction | Touch users need visible constraint controls | High |
| CV-08 | Selection | Five types and five modes listed | Identify all types, modes, mask operations | Selection engine independent from UI | Exact semantics are a research blocker | High |
| CV-09 | Fill | Solid/gradient, contiguous/non-contiguous | Inspect tolerance, reference scope, gaps | Worker-capable fill algorithm for large areas | Define cancellation and progress feedback | High |
| CV-10 | Transform | Move, transform, snapping | Inspect pivot, handles, interpolation, commit/cancel | Responsive transform handles and contextual controls | Avoid tiny handles on touch | High |
| CV-11 | Color adjustment | Listed as additional tool | Inspect adjustments and destructive behavior | Command-based adjustment operations | Define reversible vs destructive operations | Medium |
| CV-12 | Liquify | Recent version history lists push/expand/shrink | Inspect exact behavior, boundaries, undo | Advanced optional deformation tool | High performance and pixel-art quality risk | Medium |
| CV-13 | Text | Text with font import listed | Inspect editability, font loading, rasterization | Text object or editable overlay, rasterize on demand | Font licensing and browser font loading | High |
| CV-14 | Custom object | Listed | Inspect creation, reuse, and insertion behavior | Reusable asset/object library | Define whether object remains editable | Medium |

## 5. Layers, frames, cels, and animation

| ID | Area | Public evidence | Observation task | Responsive translation for PXLB | Decision / open question | Confidence |
|---|---|---|---|---|---|---|
| LF-01 | Combined panel | Layers and frames share one panel | Inspect panel layout in static vs animation projects | Unified timeline/layer panel with compact mobile modes | Keep layer and frame concepts unified in document model | High |
| LF-02 | Layer types | Regular, reference, tilemap | Inspect each layer's controls and restrictions | Typed layer nodes | Do not force tilemap into raster layer abstraction | High |
| LF-03 | Layer groups | Listed | Inspect nesting, collapse, drag reorder | Tree-based layer hierarchy | Define maximum nesting and performance behavior | High |
| LF-04 | Multi-select | Listed for layers/frames/cels | Inspect selection gestures and bulk commands | Shift/Ctrl + touch selection alternatives | Clear selected-state affordance | High |
| LF-05 | Linked cels | Listed | Inspect edit propagation and unlink semantics | Shared cel references with explicit unlink | Copy-on-write likely; verify expected behavior | High |
| LF-06 | Cel opacity | Listed | Inspect interaction and compositing order | Cel-level property in document model | Separate from layer opacity | High |
| LF-07 | Clipping mask | Listed | Inspect base layer rules and group behavior | Explicit clip relationships | Define invalidation and rendering dependencies | High |
| LF-08 | Frame tags | Listed | Inspect creation, range, naming, playback/export | Timeline markers and named ranges | Useful for animation and sprite-sheet export | High |
| LF-09 | Onion skin | Extensive options documented | Record default count, tint, opacity, per-layer, loop | Overlay render pass; configurable panel | Keep onion skin out of committed pixel data | High |
| LF-10 | Timeline gestures | Frame navigation documented via swipe | Inspect drag, scrub, reorder, duplicate | Touch-friendly timeline with horizontal scroll | Avoid accidental canvas drawing while scrubbing | Medium |
| LF-11 | Playback preview | Separate preview can play independently | Inspect playback controls and timing | Playback engine separate from editor frame selection | Must remain responsive under heavy documents | High |

## 6. Color, palette, references, and guides

| ID | Area | Public evidence | Observation task | Responsive translation for PXLB | Decision / open question | Confidence |
|---|---|---|---|---|---|---|
| CL-01 | Color picker | HSV, HSL, wheel, RGB | Inspect picker switching and numeric input | Responsive color picker dialog/panel | Preserve exact values and keyboard entry | High |
| CL-02 | Color history | Listed | Inspect count, persistence, scope | Recent colors per document/workspace | Define persistence policy | Medium |
| CL-03 | Palette | Add/remove/reorder, import/export | Inspect drag ordering and palette limits | Responsive palette grid and manager | Existing PXLB palette limit is 256; evaluate compatibility | High |
| CL-04 | Color ramp | Listed | Inspect ramp endpoints, steps, interpolation | Ramp generator tool | Define color-space interpolation | Medium |
| CL-05 | Indexed color | Listed | Inspect palette index editing and conversion | Indexed pixel storage model | Major architecture decision; not a UI-only feature | High |
| CL-06 | Reference images | Floating references documented | Inspect move/scale/opacity/lock/visibility | Desktop floating reference; tablet/mobile reference drawer | Do not block canvas gestures | High |
| CL-07 | Reference layers | Documented and rasterizable | Inspect rasterize current frame vs all frames | Separate reference layer type and rasterize command | Preserve source image until rasterization | High |
| CL-08 | Symmetry | Multiple axes documented/listed | Inspect add/remove/move/color and unlimited axis behavior | Overlay guides + mirrored stroke generation | Define maximum practical axis count | High |
| CL-09 | Guides and snapping | Guideline and snap options listed | Inspect grid, isometric guides, snapping thresholds | Document/view guide system | Guides must not alter exported pixels | Medium |

## 7. Project, save, and export

| ID | Area | Public evidence | Observation task | Responsive translation for PXLB | Decision / open question | Confidence |
|---|---|---|---|---|---|---|
| PR-01 | Gallery/file browser | Finder-like file system | Inspect folders, sorting, batch operations | Standalone project browser | Keep local project management separate from cloud host | Medium |
| PR-02 | Autosave/manual save | Both modes listed | Inspect save triggers, indicators, recovery | Save state machine and recovery journal | PXLB existing explicit-save behavior must be reconciled | High |
| PR-03 | Aseprite | Import/export compatibility | Test fixtures for layers, frames, tags, tiles | Dedicated compatibility adapter | Define supported version/features precisely | High |
| PR-04 | GIF import | All frames listed | Inspect frame timing and disposal handling | Import pipeline with frame normalization | Preserve timing where format allows | High |
| PR-05 | PNG export | Listed | Inspect transparency, scale, DPI, color mode | Export presets and preview | Indexed PNG behavior must be verified | High |
| PR-06 | GIF/MOV export | Listed | Inspect frame timing, palette, quality, codec | Worker-based encoding where feasible | Browser codec support is a platform constraint | High |
| PR-07 | Sprite sheet export | Options for layers, frames, size, animation | Inspect packing, padding, JSON metadata | Export configuration wizard | Need deterministic layout and metadata | High |
| PR-08 | Timelapse | Listed | Inspect recording model, file size, playback | Event-based or recording-based approach | Privacy and storage cost review | Medium |
| PR-09 | Recovery | Recently deleted appears in version history | Inspect deleted project recovery and retention | Local recovery bin; cloud policy handled by host | Separate undo history from deleted project recovery | Medium |

## 8. Responsive behavior matrix

This section defines PXLB Studio Next targets. It is not a description of Pixquare's exact responsive behavior.

| Workspace area | Desktop | Tablet landscape | Tablet portrait | Mobile |
|---|---|---|---|---|
| Main canvas | Dominant center workspace | Dominant center workspace | Full-width focus mode | Full-screen focus mode |
| Primary toolbar | Persistent vertical rail | Compact rail or edge toolbar | Collapsible rail | Bottom/side tool drawer |
| Inspector | Docked right panel | Collapsible right panel | Sheet or collapsible panel | Bottom sheet |
| Layers/timeline | Docked bottom/right, resizable | Collapsible dock | Dedicated panel view | Full-height sheet with tabs |
| Palette | Visible compact panel | Collapsible panel | Palette drawer | Bottom sheet / compact strip |
| Preview/minimap | Optional docked/floating panel | Collapsible panel | Overlay | Overlay, on demand |
| Context actions | Contextual toolbar/menu | Contextual toolbar | Bottom action bar | Bottom action sheet |
| Shortcuts | Keyboard + pointer | Keyboard + touch/stylus | Touch + optional keyboard | Touch-first |
| Panel resizing | Full resizing | Constrained resizing | Preset sizes/detents | Drag sheet detents |
| Gestures | Mouse, trackpad, pen | Touch, pen, keyboard | Touch, pen | Touch |
| Left-hand mode | Mirror control placement | Mirror control placement | Mirror primary controls | Mirror primary controls |
| Workspace persistence | Full layout preferences | Layout preset | Simplified preset | Focus-mode preference |

### Responsive acceptance principles

- No critical action may be reachable only by hover.
- Touch targets should be comfortably usable; target at least 44 CSS px where practical.
- Canvas gestures must not accidentally trigger page scroll or browser navigation.
- Panels must not permanently consume the canvas on narrow viewports.
- Keyboard shortcuts must have visible menu equivalents.
- Tool state must remain visible when panels collapse.
- Switching viewport modes must not reset document or lose unsaved changes.
- Mobile is a supported creation experience, not merely a read-only fallback.

## 9. Current PXLB baseline comparison checklist

Prior PXLB Studio context indicates these capabilities already exist or have existed. Verify each in the current repository:

| Capability | Known prior baseline | Current repo verification | Decision |
|---|---|---|---|
| Minimap | Present | Pending | Reuse/refine if healthy |
| Desktop undo/redo | Present | Pending | Audit history model |
| Composite eyedropper | Present | Pending | Compare sampling modes |
| Gradient preview | Present | Pending | Compare with gradient tool workflow |
| Layers/groups | Present | Pending | Compare layer types and operations |
| Fill tool | Present | Pending | Compare modes and performance |
| Shape tool | Present | Pending | Compare constraints and preview |
| Selection | Present | Pending | Compare selection types/modes |
| Explicit save | Existing behavior | Pending | Decide autosave/recovery policy without breaking expectations |
| Palette max 256 | Existing documented constraint | Pending | Evaluate compatibility and indexed mode |

## 10. Required evidence capture template

For every observed feature, record:

```text
Observation ID:
Feature:
Pixquare version/device:
Viewport/orientation:
Starting state:
Action sequence:
Visible response:
Available settings:
Keyboard/touch/stylus behavior:
Undo/redo behavior:
Save/persistence behavior:
Edge cases:
Screenshot/video reference:
Confidence:
PXLB decision:
Open questions:
```

## 11. Research source index

- Official interface docs: https://docs.pixquare.art/interface-and-gestures/interface
- Timeline/layers overview: https://docs.pixquare.art/timeline-and-layers/overview
- Layer types: https://docs.pixquare.art/timeline-and-layers/layer-types
- Animation settings: https://docs.pixquare.art/settings/animation
- Reference layer operations: https://docs.pixquare.art/timeline-and-layers/layer-operations/reference-layers-operations
- App Store feature listing and version history: https://apps.apple.com/id/app/pixquare-pixel-art-studio/id1659428179
- Beginner tutorial: https://www.youtube.com/watch?v=xPD_FRNjTKQ


---

# Phase 2 findings supplement (v0.2)

This supplement records deeper behavior discovered in official Pixquare documentation. It supersedes assumptions where more specific behavior is now documented.

## Confirmed interaction findings

| Area | Finding | PXLB implication |
|---|---|---|
| Contextual menu | Changes with canvas state and appears at screen edge | Shared contextual command registry |
| Gesture system | Pan, pinch, rotate, undo/redo, finish tool, frame navigation, eyedropper, no-UI mode | Gesture arbitration and non-gesture alternatives |
| Brush | Regular/spray/spray-opacity; multiple stroke types; pixel-perfect, stabilizer, watercolor, pressure, contour, dithering | Separate brush type, tip behavior, and stroke modifiers |
| Move | Scale, rotate, skew, perspective; active selection takes precedence; otherwise selected layer content | Explicit transform target and preview/commit/cancel |
| Selection | Box, ellipse, lasso, polygon, magic wand; replace, union, subtract, intersect, exclusive | Independent selection mask and tested boolean operations |
| Fill | Contiguous, tolerance, solid/linear/radial gradient, dithering, selected/sampling/visible layer modes | Separate sampling source from destination |
| Layers | Alpha lock, blend modes, layer effects, cropping/clipping masks, merge, batch copy/cut | Explicit layer effect and mask semantics |
| Cels | Per-cel opacity, z-index, custom data, linking/unlinking, copy/cut/paste | First-class cel model and shared-content semantics |
| Animation | Frame add/duplicate/remove, duration, scrubbing, onion skin settings | Separate playback state and overlay renderer |
| Indexed color | Pixels store palette indices, not RGBA values | True indexed document representation |
| Reference images | Floating workspace images, not document layers | Independent reference-board model |
| Symmetry | Multiple symmetry groups, mirror/rotate modes | Symmetry-aware stroke pipeline |
| Tilemap | Dedicated layer and tileset editor with tile-specific tools and assignments | Separate tilemap/tileset data model |

## Additional observation IDs

| ID | Area | Finding / observation task | Confidence |
|---|---|---|---|
| P2-01 | Gestures | Documented two-finger pan, pinch zoom, quick pinch fit, rotate, two/three-finger undo/redo, long-press eyedropper, frame swipe | High |
| P2-02 | Brush | Three brush types and multiple stroke types; pressure curve, stabilizer, watercolor, contour, dithering | High |
| P2-03 | Transform | Move tool supports scale, rotate, skew, perspective; selection precedence; multi-layer/frame/folder operations | High |
| P2-04 | Selection | Five types and five modes explicitly enumerated | High |
| P2-05 | Fill | Sampling scope can be selected layer, chosen sampling layer, or visible layers | High |
| P2-06 | Layer effects | Color overlay, outline, anti-aliasing, pattern overlay; rasterize option | High |
| P2-07 | Masks | Cropping mask and clipping mask have different alpha/compositing semantics | High |
| P2-08 | Cels | Cel is layer-frame intersection; per-cel opacity, z-index, custom data, linking | High |
| P2-09 | Onion skin | Backward/forward count, opacity/step, per-layer, looping, tints | High |
| P2-10 | Indexed mode | Pixel data stores palette indices; palette change recolors matching pixels | High |
| P2-11 | Tilemap | Dedicated tile tools, multi-tile placement, reorder, auto-new-tiles, import/export | High |
| P2-12 | Reference images | Floating workspace objects separate from canvas layers | High |

## Important distinction

A feature being publicly documented is not the same as having observed every UI state or tested its edge cases. The official tutorial chapters provide a roadmap for further visual inspection; detailed behavior above is sourced primarily from official documentation.
