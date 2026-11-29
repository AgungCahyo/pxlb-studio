# PXLB Studio Next — Product Specification

**Document:** `PRODUCT_SPEC.md`  
**Version:** 0.1  
**Status:** Product direction draft — not implementation authorization  
**Product scope:** Full professional pixel-art creation environment  
**Architecture direction:** Hybrid standalone application + reusable modular packages  
**Experience priority:** Responsive desktop, tablet, and mobile  
**Reference method:** Reference-driven Pixquare teardown  
**Date:** 27 November 2026

## 1. Product summary

PXLB Studio Next is a responsive, professional pixel-art creation environment designed to operate independently while remaining integrable into the PXLB creator ecosystem.

It will provide a coherent workflow for creating, editing, organizing, animating, importing, and exporting pixel-art documents. It takes product and workflow inspiration from established pixel-art software, including Pixquare, but uses original implementation, interaction design, visual identity, and code.

PXLB Studio Next is not simply a redesigned canvas. It is a complete creative application with a reusable editing engine.

## 2. Product vision

**Vision:** Make professional pixel-art creation accessible through a responsive web-based studio without sacrificing precision, control, or creative depth.

### Product principles

1. **Canvas-first:** The artwork remains the primary focus.
2. **Progressive disclosure:** Advanced controls are available without overwhelming beginners.
3. **Precision by default:** Pixel coordinates, transforms, color values, and export results are deterministic.
4. **Responsive by design:** Desktop, tablet, and mobile each receive deliberate interaction patterns.
5. **Non-destructive where possible:** Preview, references, guides, selections, and adjustments should not unexpectedly mutate source pixels.
6. **Reliable documents:** Save, recovery, versioning, and import/export are first-class concerns.
7. **Modular engineering:** Rendering, document state, tools, animation, UI, and integrations remain separable.
8. **PXLB-native ecosystem:** Publishing and cloud storage are integrations, not hard dependencies of the core editor.

## 3. Target users

### Primary users

- Pixel-art beginners who need a clear and approachable workspace.
- Intermediate pixel artists creating sprites, icons, tiles, and illustrations.
- Advanced pixel artists who need precise tools, palettes, layers, and animation.
- Game-asset creators who need sprite sheets, tilesets, and predictable export.

### Secondary users

- PXLB community creators who publish work to The Commons.
- Challenge participants who create work against a prompt or constraint.
- Educators and tutorial creators who demonstrate pixel-art workflows.

## 4. Jobs to be done

Users should be able to:

1. Start a new pixel-art document with exact dimensions and color settings.
2. Draw and edit pixels with predictable tool behavior.
3. Organize complex artwork using layers and groups.
4. Select, transform, recolor, and refine artwork.
5. Manage colors and palettes consistently.
6. Use references, guides, symmetry, and snapping while drawing.
7. Create frame-based animation and preview it.
8. Build reusable tilesets and tilemaps.
9. Save, reopen, recover, import, and export projects.
10. Publish finished artwork to PXLB without rebuilding or flattening the source project unnecessarily.

## 5. Product boundaries

### In scope

- Standalone responsive web editor.
- Reusable rendering and document engine.
- Drawing tools and pixel-level operations.
- Layers, groups, frames, and cels.
- Palette and color management.
- Selection and transform workflows.
- Animation and timeline.
- Reference images, symmetry, guides, and preview.
- Tileset/tilemap capabilities.
- Project persistence and recovery.
- Import/export adapters.
- Workspace customization.
- PXLB integration adapter for identity, storage, and publishing.

### Out of scope for initial foundation

- Real-time collaborative editing.
- Multiplayer cursors, presence, or live shared strokes.
- Full native desktop application packaging.
- Cloud rendering as a requirement for basic drawing.
- Marketplace or asset-commerce functionality inside the editor.
- Copying Pixquare's source code, proprietary assets, branding, or exact UI artwork.

Real-time collaboration remains a separate product decision and is not implied by this specification.

## 6. Experience and responsive requirements

Responsive is a core product requirement.

### Desktop

- Full workspace with central canvas.
- Persistent primary tool access.
- Dockable/resizable inspector and timeline panels where appropriate.
- Keyboard shortcuts and pointer/trackpad support.
- Optional preview/minimap and reference panels.

### Tablet

- Canvas remains dominant.
- Panels can collapse into compact docks or sheets.
- Touch and stylus input are first-class.
- Keyboard shortcuts work when a keyboard is connected.
- Tool controls remain reachable without covering the artwork.

### Mobile

- Focused canvas mode.
- Touch-first tool access.
- Bottom sheets or drawers for complex panels.
- Compact timeline and layer management.
- No hover-only interactions.
- Clear separation between drawing gestures and navigation gestures.
- Support smaller viewports without pretending the desktop layout can simply shrink.

### Responsive acceptance criteria

- No horizontal page overflow at supported viewport sizes.
- No critical action depends on hover.
- Touch targets are comfortably sized; target 44 CSS px where practical.
- The user can draw, undo, change tools, manage colors, and save on touch devices.
- Panels can be opened and dismissed without losing tool state.
- Viewport changes do not corrupt document state.
- Canvas remains usable in portrait and landscape orientations.

## 7. Functional requirements

Priority definitions:
- **P0:** required for a usable first editor foundation.
- **P1:** required for professional workflow.
- **P2:** advanced capability after the core is stable.

### 7.1 Document and project

| ID | Requirement | Priority |
|---|---|---|
| DOC-01 | Create document with explicit width, height, color mode, and background | P0 |
| DOC-02 | Stable IDs for documents, layers, frames, and cels | P0 |
| DOC-03 | Save and reopen native project without data loss | P0 |
| DOC-04 | Versioned document schema and migrations | P0 |
| DOC-05 | Autosave/recovery strategy with visible save status | P0 |
| DOC-06 | Project browser, recent files, rename, duplicate, delete/recover | P1 |
| DOC-07 | Document metadata and project settings | P1 |
| DOC-08 | Optional timelapse data/recording | P2 |

### 7.2 Rendering and canvas

| ID | Requirement | Priority |
|---|---|---|
| REN-01 | Pixel-accurate rendering at arbitrary zoom levels | P0 |
| REN-02 | Zoom, pan, fit-to-screen, and reset view | P0 |
| REN-03 | Checkerboard transparency background | P0 |
| REN-04 | Separate view transforms from document pixel transforms | P0 |
| REN-05 | Preview overlays for tools and selections | P0 |
| REN-06 | Minimap/navigator with viewport synchronization | P1 |
| REN-07 | Canvas rotation as a view operation | P1 |
| REN-08 | Performance instrumentation and benchmark fixtures | P0 |

### 7.3 Drawing tools

| ID | Requirement | Priority |
|---|---|---|
| TLS-01 | Pencil and eraser | P0 |
| TLS-02 | Brush size, opacity, and color controls | P0 |
| TLS-03 | Line, rectangle, ellipse, and fill tools | P0 |
| TLS-04 | Eyedropper with documented sampling modes | P0 |
| TLS-05 | Selection and move/transform tools | P0 |
| TLS-06 | Contiguous and non-contiguous fill modes | P1 |
| TLS-07 | Pixel-perfect drawing and line constraints | P1 |
| TLS-08 | Dithering, spray, blur, and advanced brush behaviors | P1 |
| TLS-09 | Custom brush creation and presets | P1 |
| TLS-10 | Color replace, outline, adjustment, and liquify tools | P2 |
| TLS-11 | Text with font import and rasterization workflow | P2 |
| TLS-12 | Reusable custom objects | P2 |

### 7.4 Layers and document composition

| ID | Requirement | Priority |
|---|---|---|
| LAY-01 | Multiple raster layers | P0 |
| LAY-02 | Layer visibility, lock, rename, reorder | P0 |
| LAY-03 | Layer groups | P1 |
| LAY-04 | Layer opacity and supported blend modes | P1 |
| LAY-05 | Alpha lock | P1 |
| LAY-06 | Reference layer type | P1 |
| LAY-07 | Clipping masks | P2 |
| LAY-08 | Multi-select and batch operations | P1 |
| LAY-09 | Clear distinction between layer opacity and cel opacity | P1 |
| LAY-10 | Tilemap layer type | P2 |

### 7.5 Color and palette

| ID | Requirement | Priority |
|---|---|---|
| COL-01 | Foreground/background colors | P0 |
| COL-02 | Palette creation and editing | P0 |
| COL-03 | Color history | P1 |
| COL-04 | HSV, HSL, RGB, and wheel picker presentations | P1 |
| COL-05 | Palette import/export | P1 |
| COL-06 | Color ramp generator | P2 |
| COL-07 | Indexed color mode | P2 |
| COL-08 | Indexed PNG import/export where supported | P2 |

### 7.6 Selection and transform

| ID | Requirement | Priority |
|---|---|---|
| SEL-01 | Rectangular selection | P0 |
| SEL-02 | Additional selection types and modes | P1 |
| SEL-03 | Move, resize, rotate, flip, and transform | P1 |
| SEL-04 | Copy, cut, paste, clear, invert, and expand/contract where supported | P1 |
| SEL-05 | Selection preview and marching-ants overlay | P1 |
| SEL-06 | Transform preview, commit, and cancel | P0 |

Exact selection types and modes must be finalized after reference observation.

### 7.7 Animation

| ID | Requirement | Priority |
|---|---|---|
| ANI-01 | Multiple frames | P1 |
| ANI-02 | Timeline with frame navigation and reorder | P1 |
| ANI-03 | Per-frame duration | P1 |
| ANI-04 | Onion skin with configurable previous/next frames | P1 |
| ANI-05 | Playback preview | P1 |
| ANI-06 | Frame tags and named ranges | P2 |
| ANI-07 | Linked cels and copy-on-write behavior | P2 |
| ANI-08 | GIF and sprite-sheet export | P1 |
| ANI-09 | Independent preview playback | P2 |

### 7.8 Workspace and input

| ID | Requirement | Priority |
|---|---|---|
| UX-01 | Responsive workspace modes | P0 |
| UX-02 | Keyboard shortcut registry | P0 |
| UX-03 | Contextual actions based on current selection/tool | P1 |
| UX-04 | Collapsible panels | P1 |
| UX-05 | Resizable desktop/tablet panels | P1 |
| UX-06 | Left/right-handed workspace preference | P1 |
| UX-07 | Touch gesture mapping and conflict management | P0 |
| UX-08 | Stylus pressure where supported | P1 |
| UX-09 | Optional gesture pad/quick-action surface | P2 |
| UX-10 | Custom themes and workspace presets | P2 |

### 7.9 Import and export

| ID | Requirement | Priority |
|---|---|---|
| IO-01 | PNG import/export | P0 |
| IO-02 | Native project import/export | P0 |
| IO-03 | GIF import/export | P1 |
| IO-04 | Sprite-sheet export | P1 |
| IO-05 | Aseprite import compatibility | P1 |
| IO-06 | Aseprite export compatibility | P2 |
| IO-07 | MOV export feasibility and implementation | P2 |
| IO-08 | Export settings preview and validation | P1 |

Compatibility must be stated as a tested subset, not an unqualified promise.

## 8. Non-functional requirements

### Performance

- Drawing feedback should feel immediate under normal supported document sizes.
- Long-running operations must be cancellable where feasible.
- Large operations must not freeze the entire workspace.
- Rendering and document mutations must be measurable with repeatable benchmarks.
- Avoid repeated full-canvas pixel reads/writes when a dirty-region strategy is practical.
- Use workers for suitable CPU-heavy operations after profiling.
- Memory use must be tracked for large documents, many layers, and animation frames.

### Reliability

- Native project save/load must be round-trip tested.
- Schema migrations must preserve document content.
- Failed imports must not partially overwrite an open document.
- Undo/redo must restore exact pixel and structural state.
- Autosave/recovery must not silently overwrite newer work.
- Exported output must be validated against source dimensions and expected frame count.

### Accessibility and usability

- All primary actions have keyboard or accessible alternatives.
- Focus order is predictable.
- Tool state is communicated without relying on color alone.
- Touch controls have sufficient hit area.
- Dialogs and panels are operable with keyboard and screen reader semantics where practical.

### Browser support

- Define a supported browser/device matrix before release.
- Detect optional APIs such as pressure input and OffscreenCanvas.
- Provide fallbacks where a capability is unavailable.
- Do not assume all browsers support identical codecs or file-system APIs.

## 9. Architecture constraints

The architecture direction is a hybrid monorepo:

- Standalone web application for independent development and testing.
- Reusable packages for engine, document model, tools, animation, UI, formats, and integrations.
- Core editing must run without PXLB authentication or cloud storage.
- PXLB integration must be implemented through host adapters.
- Rendering and document logic must not depend on React components.
- UI state and document state must be clearly separated.
- Import/export formats must be adapters around a stable internal document model.

### Provisional package map

```text
apps/
  studio-web/

packages/
  engine/
  document/
  tools/
  animation/
  studio-ui/
  formats/
  integrations/
```

The exact package boundaries and framework choices must be confirmed after repository-independent technical spikes and dependency review.

## 10. PXLB integration contract

The editor should expose host capabilities rather than directly importing PXLB application internals.

Conceptual host responsibilities:

- Resolve current user/session.
- Load and save projects.
- Upload binary assets.
- Publish artwork to The Commons.
- Report permission and network errors.
- Provide project metadata and source attribution.

Standalone mode uses a local host adapter. PXLB mode uses a server-validated integration adapter.

Security requirements:

- Never expose Supabase service-role credentials in browser code.
- Validate permissions server-side.
- Treat uploaded project files as untrusted input.
- Enforce file size, type, and resource limits.
- Keep publication and storage authorization outside the rendering engine.

## 11. Native project format direction

A versioned native project format is required.

Provisional direction:
- A manifest describing document metadata, color mode, layers, frames, cels, and references.
- Binary pixel payloads stored separately from manifest metadata.
- Stable IDs and explicit references.
- Compression selected based on measured file size and decode speed.
- Schema version and migration strategy.
- Atomic save strategy and recovery journal.

A ZIP-based `.pxlb` container is a candidate, not yet a final commitment. Benchmark it against simpler alternatives before freezing the format.

## 12. Milestones and exit criteria

| Milestone | Scope | Exit criteria |
|---|---|---|
| M0 — Product and technical discovery | Reference teardown, baseline audit, architecture validation | Feature inventory, observation matrix, baseline comparison, approved architecture decisions |
| M1 — Repository foundation | Monorepo, build, tests, package boundaries | Standalone app boots; packages build; CI and tests pass |
| M2 — Canvas foundation | Pixel buffer, viewport, input, rendering | Pixel-accurate drawing and navigation at target breakpoints |
| M3 — Core tools | Pencil, eraser, line, shapes, fill, eyedropper, selection | Core drawing workflow passes tool and undo tests |
| M4 — Document and layers | Layers, groups, serialization, history, save/recovery | Round-trip project tests and recovery tests pass |
| M5 — Professional workspace | Responsive panels, shortcuts, palette, references, symmetry | Desktop/tablet/mobile workflow acceptance passes |
| M6 — Animation | Frames, cels, timeline, onion skin, playback | Animation authoring and export tests pass |
| M7 — Advanced pixel art | Indexed color, tilemaps, advanced brushes, format compatibility | Feature-specific correctness and performance tests pass |
| M8 — PXLB integration | Auth, storage, publishing, gradual swap | Staging integration, data compatibility, rollback plan approved |

Milestones can be re-ordered based on technical dependencies. A milestone is not complete merely because the UI exists; its behavior and tests must pass.

## 13. Release strategy and swap plan

1. Develop Studio Next independently.
2. Keep the existing PXLB Studio operational.
3. Use test projects and export fixtures to compare output.
4. Integrate through an adapter in a staging environment.
5. Run a limited internal rollout.
6. Keep a reversible feature flag or route switch.
7. Migrate project data only after compatibility tests.
8. Swap the primary entry point after acceptance.
9. Retain rollback capability until the new editor is stable.

Do not delete the existing Studio or its data model during early development.

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Rebuilding existing PXLB features unnecessarily | Baseline audit and feature-by-feature reuse/refine/rebuild decisions |
| Overfitting to Pixquare's mobile UI | Translate workflows to responsive web patterns, not pixel-perfect copying |
| Canvas performance issues | Early benchmark suite and profiling |
| Complex document format | Versioned schema and test fixtures |
| Undo history memory growth | Command history, checkpoints, and memory budgets |
| Indexed color complexity | Treat as a document-model milestone, not a picker-only feature |
| Browser codec differences | Capability detection and tested export formats |
| Mobile gesture conflicts | Explicit gesture arbitration and device testing |
| Integration lock-in | Host adapters and standalone mode |
| Scope expansion | Priority levels and milestone exit criteria |

## 15. Product success measures

Initial success should be measured by workflow quality rather than feature count:

- A new user can create and export a simple artwork without assistance.
- An experienced user can complete a multi-layer workflow efficiently.
- A user can create, preview, and export a short animation.
- The editor remains usable across supported desktop, tablet, and mobile viewports.
- No artwork is lost during save, reload, or recovery tests.
- Core drawing interactions remain responsive under agreed benchmark documents.
- Existing PXLB workflows and published works remain compatible during swap.

Numeric performance budgets and supported device specifications must be set after baseline benchmarking.

## 16. Decisions still open

1. Final framework/build stack and package manager.
2. Exact supported viewport/device/browser matrix.
3. Canvas rendering backend and worker strategy.
4. Native project container and binary pixel encoding.
5. Exact selection types and modes.
6. Indexed color representation and conversion behavior.
7. Aseprite compatibility subset.
8. Autosave and local recovery policy relative to current PXLB explicit-save behavior.
9. Touch gesture defaults and customization model.
10. Which advanced Pixquare features should be adapted, deferred, or excluded.

## 17. Reference sources

- Pixquare App Store listing: https://apps.apple.com/id/app/pixquare-pixel-art-studio/id1659428179
- Official interface documentation: https://docs.pixquare.art/interface-and-gestures/interface
- Official layers/timeline documentation: https://docs.pixquare.art/timeline-and-layers/overview
- Official layer types: https://docs.pixquare.art/timeline-and-layers/layer-types
- Official animation settings: https://docs.pixquare.art/settings/animation
- Official reference layer operations: https://docs.pixquare.art/timeline-and-layers/layer-operations/reference-layers-operations
- Pixquare beginner tutorial: https://www.youtube.com/watch?v=xPD_FRNjTKQ

---

**Status note:** This is a product specification draft based on public references. It is not a final technical design, implementation ticket list, or authorization to modify the current PXLB repository. The next gate is to verify observations and audit the existing Studio baseline before finalizing requirements.
