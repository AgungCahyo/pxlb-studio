# PXLB Studio Next — Feature Inventory

**Document:** `FEATURE_INVENTORY.md`  
**Version:** 0.1  
**Status:** Reference research draft  
**Research basis:** Public Pixquare App Store listing and official Pixquare documentation  
**Research date:** 27 November 2026

## 1. Purpose

This inventory translates publicly documented Pixquare capabilities into a structured reference catalogue for PXLB Studio Next.

It is not a claim that every item has been independently tested. Each item is labelled:

- **PUBLICLY DOCUMENTED** — explicitly listed in Pixquare's public product listing or official documentation.
- **DETAIL TO VERIFY** — the capability is documented, but exact interaction, edge cases, limits, or responsive behavior require hands-on observation.
- **PXLB BASELINE KNOWN** — capability already identified in prior PXLB Studio audit/context; verify against the current repository before planning implementation.
- **PROPOSED** — a target or adaptation for PXLB Studio Next, not a claim about Pixquare.

## 2. Product-level capability inventory

| Domain | Pixquare reference capability | Evidence status | PXLB Studio Next direction |
|---|---|---|---|
| Platform | iPad and iPhone support | PUBLICLY DOCUMENTED | Responsive web experience for desktop, tablet, and mobile; do not assume native touch behavior transfers directly |
| Workspace | Customizable interface, left-hand mode, custom themes | PUBLICLY DOCUMENTED | Responsive workspace with movable/resizable panels where practical; left/right-handed layout |
| Input | Apple Pencil support, gestures, sensitivity, touch rejection | PUBLICLY DOCUMENTED | Pointer Events abstraction; pressure where supported; stylus/touch/mouse input; browser capability fallbacks |
| Shortcuts | Keyboard shortcuts, gesture pad, joystick | PUBLICLY DOCUMENTED | Keyboard command system plus touch-first quick-action surface; optional on-screen controls |
| Save | Manual and auto-save modes | PUBLICLY DOCUMENTED | Explicit save state, background autosave/recovery policy, conflict-safe persistence |
| Color mode | RGB and Indexed Color | PUBLICLY DOCUMENTED | Document color-mode abstraction; indexed mode is an advanced milestone |
| Tiles | Tileset and tilemap system | PUBLICLY DOCUMENTED | Dedicated tilemap document/layer model; do not treat tilemaps as ordinary raster layers |
| Timelapse | Timelapse recording | PUBLICLY DOCUMENTED | Evaluate browser recording cost, privacy, and export workflow |
| Import/export | Aseprite compatibility, GIF import, PNG/GIF/MOV/sprite-sheet export | PUBLICLY DOCUMENTED | Format adapter architecture; compatibility test fixtures; exact supported subsets documented |
| Learning | Learn panel (appears in version history) | PUBLICLY DOCUMENTED | Optional contextual help/onboarding; validate whether it belongs in initial web scope |

## 3. Tool inventory

| Category | Pixquare capabilities listed publicly | Detail to verify | PXLB baseline known |
|---|---|---|---|
| Brush | Standard brush, spray, pixel-perfect, pressure sensitivity, contour, dithering, custom brush, jumble, blur | Brush spacing, stabilization, shape presets, pressure curves, pixel-perfect algorithm, per-tool settings | Existing drawing tools are present; exact brush parity requires repository audit |
| Eraser | Eraser, pixel-perfect, pressure sensitivity, dithering | Whether eraser shares brush engine; alpha behavior; indexed mode behavior | Verify current implementation |
| Move / transform | Move, transformation, snapping | Transform handles, pivot, rotate/flip, interpolation, selection interaction | Verify current implementation |
| Line | Straight and curve modes, perfect angle | Curve algorithm, angle constraints, preview and commit behavior | Existing shape/fill tools known; line details require audit |
| Shape | Ellipse, rectangle, filled mode, perfect ratio | Outline/fill modes, modifier keys, live preview | Shape tool known to exist |
| Selection | Five selection types and five modes | Exact types/modes, feathering, mask behavior, move/copy/delete semantics | Five selection shapes (`box`, `ellipse`, `lasso`, `polygon`, `wand`) and five boolean combine modes (`replace`, `add`, `subtract`, `intersect`, `xor`) implemented; Copy/Cut/Paste/Duplicate/Clear clipboard workflow `VERIFIED` (`e2e/selection-clipboard.spec.ts`) |
| Clipboard & Duplicate | Pixel Copy, Cut, Paste, Clear, Duplicate (`Mod+J`), cross-artwork clipboard | Lossless `indexed8` & `rgba8` alpha preservation, off-canvas retention, OS vs. internal arbitration, non-destructive transform before commit | `PixelClipboard` v2 & `FloatingPasteSession` implemented and `VERIFIED` across 14 locales: lossless `indexed8`/`rgba8` semi-transparent roundtrips, off-canvas pixel retention, deterministic `arbitratePasteCandidate` / `computeRgbaFingerprint`, quota-safe `localStorage` persistence, pointer/touch drag, affine & perspective handles, arrow/`Shift+Arrow` nudging, `Enter`/`Escape`/`Undo` (`wave3.test.ts`, `wave4.test.ts`, `locale.test.ts`, `e2e/selection-clipboard.spec.ts`) |
| Fill | Solid/gradient fill, contiguous/non-contiguous | Tolerance, reference scope, gap closing, indexed color rules | Fill tool known to exist |
| Color picker | HSV, HSL, wheel, RGB; history; drag-to-fill | Sampling source (active layer/visible composite/reference), preview, palette matching | Composite eyedropper known to exist |
| Additional tools | Color replace, color adjustment, outline, text with font import, custom object | Exact controls, destructive/non-destructive behavior, rasterization | Text tool status must be checked in repository |
| Shading | Shading options across tools | Shading modes, palette constraints, interaction model | Not yet confirmed in PXLB baseline |

## 4. Layer, frame, and cel inventory

Pixquare's official documentation identifies regular, reference, and tilemap layer types. Its layer/timeline panel combines layer and frame management.

| Capability | Reference description | Evidence status | PXLB Studio Next direction |
|---|---|---|---|
| Regular layer | Drawable raster layer | PUBLICLY DOCUMENTED | Core document primitive |
| Reference layer | Non-drawing image reference; can be rasterized | PUBLICLY DOCUMENTED | Separate non-destructive reference object/layer |
| Tilemap layer | Tilemap-specific layer type | PUBLICLY DOCUMENTED | Tilemap-aware document model |
| Layer grouping | Group layers | PUBLICLY DOCUMENTED | Hierarchical layer tree |
| Multi-selection | Select multiple layers/frames/cels | PUBLICLY DOCUMENTED | Batch operations and clear selection states |
| Visibility and lock | Toggle visibility and editing lock | PUBLICLY DOCUMENTED | Core layer controls |
| Blending modes | Layer blending modes | PUBLICLY DOCUMENTED | Explicit compositing support matrix |
| Alpha lock | Lock transparent pixels | PUBLICLY DOCUMENTED | Pixel-level alpha constraint |
| Clipping mask | Clip content to another layer | PUBLICLY DOCUMENTED | Define compositing semantics and dependency behavior |
| Frame tagging | Tag ranges/frames | PUBLICLY DOCUMENTED | Animation organization and export ranges |
| Frame duration | Per-frame duration | PUBLICLY DOCUMENTED | Timeline metadata |
| Cel opacity | Per-cel opacity | PUBLICLY DOCUMENTED | Cel-level property, distinct from layer opacity |
| Linked cels | Reuse cel content across frames | PUBLICLY DOCUMENTED | Shared cel references with copy-on-write semantics to be evaluated |
| Onion skin | Previous/next frames, tint, opacity, per-layer and looping options | PUBLICLY DOCUMENTED | Configurable overlay renderer; must not mutate document pixels |
| Bulk operations | Operations on multiple layers/frames/cels | PUBLICLY DOCUMENTED | Batch commands and undo transactions |

## 5. Color and palette inventory

| Capability | Reference | Evidence status | PXLB Studio Next direction |
|---|---|---|---|
| Palette editing | Add, remove, reorder colors | PUBLICLY DOCUMENTED | Palette manager |
| Palette import/export | Palette files and image-derived palettes | PUBLICLY DOCUMENTED | Format adapters and validation |
| External palettes | Lospec palette support | PUBLICLY DOCUMENTED | Optional provider adapter; avoid hard dependency |
| Color ramps | Generate gradients/ramps | PUBLICLY DOCUMENTED | Palette ramp generator |
| Color history | Recent colors | PUBLICLY DOCUMENTED | Per-document and/or workspace history policy |
| Color models | HSV, HSL, wheel, RGB picker | PUBLICLY DOCUMENTED | Multiple picker presentations over shared color model |
| Indexed color | Indexed mode | PUBLICLY DOCUMENTED | Palette-index pixel representation and conversion rules |
| Gradient | Solid and gradient fill; stripe gradient appears in version history | PUBLICLY DOCUMENTED | Gradient tool as a distinct operation; define dithering and indexed-mode behavior |

## 6. Canvas, navigation, and workspace inventory

| Capability | Reference | Evidence status | PXLB Studio Next direction |
|---|---|---|---|
| Collapsible UI | Many panels can collapse or hide | Official docs | Keep canvas dominant at all breakpoints |
| Resizable panels | Panels can be resized | Official docs | Desktop/tablet docking and resizing; mobile uses sheets/drawers |
| Draggable panels | Some components can be dragged | Official docs | Support where pointer and screen size make it useful |
| Preview panel | Separate preview, zoom/pan, sync with canvas, independent animation playback | Official docs | Navigator/preview panel with viewport sync |
| Contextual menu | Actions appear based on current canvas state | Official docs | Context-sensitive actions, discoverable and keyboard accessible |
| Symmetry | Horizontal/vertical and additional axes; customizable | App listing and docs | Symmetry manager and live guides |
| Reference images | Floating reference images within workspace | Official docs and listing | Reference board/panel; mobile-friendly placement |
| Guidelines | Guides and snapping references | App listing/version history | Guides, horizon/perspective presets (`1-Point`, `2-Point`, `3-Point`, `Custom`), interactive canvas VP/horizon handles (`Edit Guides`), and unified non-destructive snapping (`VERIFIED` via Vitest `gridEngine.test.ts` & Playwright `unified-grid.spec.ts`) |
| Unified Grid System | Square, isometric, hexagonal, diamond, dot, triangular, and custom grids with configurable cell size, spacing, origin/offset/rotation, snap targets, 1×1 pixel grid alignment, optional `pixelSnap`, and persistence | PXLB Studio (`@pxlb/studio-next`) | Implemented & `VERIFIED` for core geometry, pixel grid boundary alignment, `pixelSnap`, perspective presets & edit handles, persistence, and responsive `Grid & Guides` UI across 14 locales (`gridEngine.test.ts`, `locale.test.ts`, `unified-grid.spec.ts`); live non-square Tilemap visual assertions & 3D tinting `PARTIALLY VERIFIED` (see `docs/architecture/UNIFIED_GRID_SYSTEM.md`) |
| Canvas rotation | Canvas rotation | App listing | View transform separate from pixel data transform |
| Left-hand mode | Repositions controls for left-handed use | App listing/docs | Workspace handedness preference |
| Gesture pad / joystick | Configurable quick actions | App listing/docs | Optional touch command pad, not a mandatory mobile UI |

## 7. File and project management inventory

| Capability | Reference | Evidence status | PXLB Studio Next direction |
|---|---|---|---|
| Project/gallery browser | Finder-like file system | App listing | Standalone project browser and recent files |
| Manual save | Save button when autosave is disabled | Official docs | Explicit save state and save-as |
| Autosave | Manual and auto-save modes | App listing | Debounced autosave plus crash recovery; user-configurable |
| Aseprite | Import/export compatibility | App listing | Compatibility scope must be tested; do not promise full compatibility prematurely |
| GIF | Import with all frames; GIF export | App listing | Frame timing and palette/dithering tests |
| PNG | Export | App listing | Single-frame and flattened composite export |
| MOV | Export | App listing | Browser codec/container feasibility research |
| Sprite sheet | Export with layer/frame/size/animation options | App listing | Configurable atlas layout and metadata export |
| Recently deleted | Recently deleted folder appears in version history | App Store version history | Optional project recovery feature |
| Timelapse | Recording of creation process | App listing | Evaluate command/event capture vs screen recording |

## 8. Known PXLB Studio baseline — do not assume these are missing

The following capabilities have been identified in prior PXLB Studio audit context. They must be checked against the current repository and the current baseline audit before any duplication or migration decision:

- Minimap.
- Desktop undo/redo.
- Composite eyedropper.
- Gradient preview.
- Layers and groups.
- Fill, shape, and selection tools.
- Existing canvas and drawing workflow.
- Existing project persistence and Supabase integration.

The existing Studio has also been documented with canvas constraints of 8–1024 pixels and a usable area up to 512×512, palette limit of 256 colors, explicit save behavior, and existing source versions. Treat these as baseline facts to verify, not universal limits for Studio Next.

**Important:** A feature being listed in Pixquare does not automatically mean PXLB should implement it. Compare actual user value, technical cost, responsive usability, and existing PXLB capability first.

## 9. Research gaps requiring hands-on validation

1. Exact tool names, icons, grouping, and tool-specific option panels.
2. Exact five selection types and five selection modes.
3. Gesture mappings and conflict resolution between drawing, canvas navigation, and browser gestures.
4. Layer/frame/cel operation menus and batch semantics.
5. Brush stabilization, pixel-perfect behavior, pressure response, and custom brush editor.
6. Tilemap authoring workflow and tileset editor behavior.
7. Text tool font import, editing, and rasterization behavior.
8. Indexed color editing and conversion behavior.
9. Autosave timing, recovery, and file conflict handling.
10. Export configuration and exact file compatibility.
11. iPhone-specific layout and controls.
12. iPad split/windowed layout and keyboard/trackpad behavior.

## 10. Source references

- Pixquare App Store listing (Indonesia): https://apps.apple.com/id/app/pixquare-pixel-art-studio/id1659428179
- Official interface documentation: https://docs.pixquare.art/interface-and-gestures/interface
- Official timeline and layers overview: https://docs.pixquare.art/timeline-and-layers/overview
- Official layer types: https://docs.pixquare.art/timeline-and-layers/layer-types
- Official animation settings: https://docs.pixquare.art/settings/animation
- Official reference layer operations: https://docs.pixquare.art/timeline-and-layers/layer-operations/reference-layers-operations
- Pixquare beginner tutorial: https://www.youtube.com/watch?v=xPD_FRNjTKQ

## 11. Evidence policy

Do not mark an interaction as observed merely because a marketing listing mentions the feature. Use these labels in future revisions:

- `PUBLICLY DOCUMENTED`
- `OBSERVED — SCREENSHOT`
- `OBSERVED — HANDS-ON`
- `INFERRED`
- `NOT VERIFIED`
- `NOT APPLICABLE TO WEB`
