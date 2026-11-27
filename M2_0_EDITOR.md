# M2_0_EDITOR.md — First Usable Editor

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** IMPLEMENTED — AWAITING OWNER REVIEW.

Owner re-prioritized M2.0 as **first usable editor**. The older roadmap defines M2 as engine parity; that milestone remains unstarted. This document records the delivered vertical slice and the deviations from the older design docs. DEC-01–DEC-15 are unchanged.

## 1. What was built

`apps/studio-web/` is a React 19 + TypeScript strict + Vite application. It consumes only the public APIs of `@pxlb/document` and `@pxlb/engine`; no core package was changed and no placeholder `history`, `tools`, `input`, `formats`, or `storage` package was introduced.

Included in this slice:

- Expectation-interface shell: Settings cluster (top left), toolbox with active color (top right), vertical size/opacity/undo rail (left), canvas viewport, contextual action column (right), bottom dock with gesture pad, palette and layers, plus independent preview and hideable symmetry/reference windows.
- Document creation: title, width, height, default base + upper raster layers.
- Brush, eraser, eyedropper, and hand tools, including keyboard shortcuts (`B`, `E`, `I`, `H`), Space-pan, wheel zoom, two-finger pan, and pinch zoom.
- Active color picker; new colors are appended to the document palette as part of the same undoable stroke.
- Layer selection, visibility, add, delete, and reorder. The first root layer is always kept as the base.
- Undo/redo with bounded immutable document snapshots (32 steps).
- Composite display and PNG export of visible raster cels only.
- Pointer/touch handling with pointer capture and a neutral status area.
- Unit tests for the editor adapter and history, plus Playwright tests against installed Google Chrome.

## 2. Architecture decisions forced by the current source

| Topic | Current source/spec state | M2.0 decision |
|---|---|---|
| Roadmap M2 | Older roadmap says “engine parity”, not a usable editor | Follow owner re-prioritization; record old M2 as deferred. |
| `Engine.apply`, renderer instructions, compositor, tool/history/input packages | Do not exist in source | Implement the minimal vertical slice as app-local adapters; do not create empty core packages. |
| `activeLayerId` / `activeCelId` | Absent from `ProjectDocument` | Kept in React view state; never written into the document. |
| Base/upper semantics | Document has no field for it | First root layer is base by convention; upper layers are the rest. Base uses `paper-index-0`; uppers use `empty-index-0`. |
| Eyedropper source | Specs conflict on active layer vs composite | Samples the visible composite; this is the one documented M2.0 behavior. |
| Input precedence | Specs conflict on modifiers vs active tool session | Space/Alt-style modifiers outrank the selected tool; an active gesture wins over a new tool action. |
| Two-finger gesture | Specs are ambiguous | Two-finger drag pans; pinch changes zoom around the gesture midpoint. |
| Opacity units | Specs use both `0..100` and `0..1` | Document opacity stays `0..100`; display/export converts to `0..1`. |
| `PIXEL_TILE_SIZE` | Specified but absent from source | No tile constant is invented for M2.0. |
| History | No history engine exists | App-local full snapshots, bounded to 32 entries; no patches, transactions, budgets, or persistence. |
| PNG/image encoding | No core encoder exists | Browser canvas adapter exports pixels only, never UI chrome. |

`transparencyPolicyFor(document, layerId)` in `apps/studio-web/src/editor/model.ts` is the single mapping from the base-layer convention to the explicit engine policy. The document model itself is untouched.

## 3. Deferred work and risks

- **M1.4 (formats/fixtures)** and **M1.5 (storage contracts)** remain not started. There is no `.pxlb` project file, V1–V4 migration, checksum, IndexedDB draft recovery, or Drive/Supabase integration. Closing/reopening the app discards work.
- The M2.0 editor is single-frame and Indexed8-only. RGBA8 display is produced by explicit conversion; editing RGBA8 cels is not supported.
- Blend modes other than `normal` are not interpreted by the compositor. Layer opacity is applied as source-over alpha.
- The palette supports appending colors only; there is no palette editor, reordering, remapping, or removal.
- There is no selection mask, floating selection, alpha lock UI, advanced brush settings, animation timeline, collaboration, or legacy project import. Symmetry guides and reference windows are UI shells only: strokes are not mirrored, reference images are not sampled by long-press, and only one reference window is shown at a time.
- History snapshots are simple and app-local. They do not provide command labels, transactions, multi-cel batching, memory budgets, autosave, conflict resolution, or crash recovery.
- Input handling is app-local. The planned `input` arbitrator, keymap service, and 8-gesture matrix remain future work.
- The PNG adapter uses the browser 2D canvas and exports only the active frame composite. It is not a core format package.

## 4. Dependencies

- App dependencies: `react`, `react-dom`, `@pxlb/document`, `@pxlb/engine`; dev dependencies: `vite`, `@vitejs/plugin-react`, React type packages.
- Root dev dependency: `@playwright/test` for real browser tests. The config uses `channel: 'chrome'`, so it drives the installed Google Chrome and does not download a separate browser binary.
- No browser, Next.js, Supabase, Google SDK, or OAuth dependency was added to core packages.

## 5. Verification

Commands:

```bash
npm run check
npm run bench
npm run build:web
npm run test:e2e
npm ls --depth=0
npm run guard:boundaries
```

`npm run dev` starts the app at `http://127.0.0.1:4173`. Playwright starts the same dev server automatically for `npm run test:e2e`.

Result on 27 November 2026: typecheck and boundary guard pass; 17 unit-test files / 119 tests pass; 12 real-browser tests pass in installed Chrome; production web build succeeds; dependency tree resolves with no browser binary download. The screenshot is written under `apps/studio-web/test-results/` by the boot test. `The Commons` remains unchanged.

## 6. M2.0-R1 Remediation

Following the Independent Technical Audit and P0 Verification Audit, milestone M2.0-R1 resolved the two confirmed P0 defects:

1. **Linked Cel Integrity (`packages/document/src/document.ts`):**
   - Corrected `setCelBuffer` so that when a source cel is edited, all direct dependent cels (`candidate.linkedFrom === celId`) are automatically unlinked (`linkedFrom = null`) while retaining their existing immutable buffer.
   - Prevents stale provenance references and satisfies link graph invariants without propagating mutations.
   - Verified by 4 new regression tests in `packages/document/src/linked-cel.test.ts` (9 tests passing).
2. **Live Stroke Rendering (`apps/studio-web/src/App.tsx`, `apps/studio-web/src/editor/render.ts`, `apps/studio-web/src/editor/model.ts`):**
   - Implemented `StrokeCompositor` to pre-composite lower layers into a cached backdrop and render temporary brush/eraser previews directly to the canvas on active pointer movements (mouse and touch).
   - Preserves immutable document model and history semantics: exactly one history step is committed on pointer release.
   - Cleanly restores uncommitted visual state on cancellation (`pointercancel` / gesture interruption).
   - Verified by 4 new Playwright browser automation tests in `apps/studio-web/e2e/editor.spec.ts` (16 tests passing).

Verification suite on M2.0-R1 completion:
- `npm run check`: 17 test files, 123 unit tests pass; TypeScript typecheck and boundary guard pass.
- `npm run build:web`: Production bundle built cleanly (259.59 kB JS / 7.12 kB CSS).
- `npm run test:e2e`: 16/16 browser tests pass in real Chromium/Chrome, asserting live pixel rendering during drag prior to release.

## 7. Expectation-interface shell

The workspace now follows the annotated Pixquare still as an **interaction map**, not a pixel copy:

- Permanent: toolbox, settings cluster, size/opacity sliders, eyedropper shortcut, undo/redo.
- Collapsible: gesture pad, palette, layers, and the independent preview window.
- Hideable: symmetry guides, reference images, and the contextual action column.

Settings owns module visibility; the contextual column toggles preview and PNG export; the bottom corners reveal symmetry and reference. The canvas keeps the full workspace as its pointer surface, and floating windows stop pointer events so they cannot paint on the canvas. Responsive CSS collapses the dock and narrows the rails on small viewports.

Out of scope here: drag-resize handles, left-hand mirroring, customizable gestures, mirrored strokes, multi-window references, and the full settings/timeline feature list in `docs/UI_COMPONENT_INVENTORY.md`.

Verification after this change: `npm run check`, `npm run build:web`, and 24/24 Playwright browser tests pass, including two shell tests for area placement and reveal/collapse behavior.

## 8. Stop condition

M2.0-R1 plus the expectation-interface shell stops here for owner review. No later milestone, cloud sync, animation, advanced tools, or commit is included.
