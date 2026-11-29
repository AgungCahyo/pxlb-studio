# INDEPENDENT TECHNICAL AUDIT REPORT — PXLB STUDIO NEXT

**Auditor:** Independent Technical Auditor (Antigravity)  
**Date:** 27 November 2026  
**Audit Target:** `studio-engine-pxlb` (Root monorepo, packages, web application, test infrastructure, documentation)  
**Audit Policy:** Strict READ-ONLY audit. Zero source code modifications, zero bug fixes, zero configuration edits, zero dependency alterations.  
**Baseline Reference Commit/Status:** Post M0, M1.1–M1.3.4, and M2.0 delivery reports.

---

## 1. Executive Summary

This independent technical audit was conducted to verify the actual implementation status, architectural integrity, correctness, performance, and test quality of **PXLB Studio Next**. Prior milestone reports claimed successful completion of M0, M1.1–M1.3.3, M1.3.4 (revised), and M2.0 (First Usable Editor).

### Key Takeaways

1. **Monorepo & Boundary Hygiene:**
   - The workspace structure is clean and strict TypeScript configuration passes (`npm run typecheck`).
   - Boundary enforcement (`scripts/check-boundaries.mjs`) is functioning for core packages: no React, Next.js, Supabase, Google SDK, or browser globals leak into `packages/document` or `packages/engine`.
   - However, only **2 packages** actually exist (`@pxlb/document` and `@pxlb/engine`). The other 8 planned packages (`formats`, `storage`, `history`, `tools`, `input`, `animation`, `studio-ui`, `integrations`) do not exist.

2. **Core Engine & Document Model Integrity:**
   - Core pixel operations, immutability of `PixelBuffer`, and region operations with explicit bounds/clipping work reliably.
   - **Critical Bug Discovered:** Linked cels fail copy-on-write invariants when the *source* cel is edited (`document.ts`). The link graph desynchronizes silently while corrupting cel integrity.
   - **Critical Bug Discovered:** The RGBA8 → Indexed8 quantization algorithm (`conversion.ts`) has a flawed color map initialization that introduces duplicate black entries and corrupts `paper-index-0` palette allocations.
   - **Performance Flaw Discovered:** Document validation runs a full $O(N)$ byte-by-byte scan of all cel buffers on *every single mutation* (including layer renames and visibility toggles), which will degrade performance exponentially on larger multi-frame projects.

3. **M2.0 Web Application Usability:**
   - `apps/studio-web` boots and successfully passes Playwright browser automation when network/socket access is permitted.
   - **Critical UX Flaw Discovered:** The editor has **zero live stroke feedback**. The brush and eraser mutate an in-memory working buffer during pointer drag without triggering canvas re-renders; the painted stroke only pops into view upon pointer release (`pointerup`).
   - **Zoom/Pan Coordinate Drift:** Canvas zoom uses a viewport-relative calculation that conflicts with CSS flexbox centering, causing the canvas to drift away from the mouse cursor during wheel zoom.
   - **Mobile Layout Breakage:** The "New Document" modal dialog overflows horizontally on viewports narrower than 480px, making the Create button inaccessible. Multiple interactive buttons violate the DEC-12 44px touch target specification.
   - **Zero Persistence:** M1.4 and M1.5 were skipped. There is no project file format (`.pxlb`), no IndexedDB autosave, and no Google Drive synchronization. Reloading the browser immediately destroys all user artwork.

4. **Overall Verdict:** **FAIL (Not Ready for Next Development Phase without Remediation)**. While the baseline foundations are well-typed and structured, critical functional bugs in cel linkage, quantization, drawing feedback, and severe architectural shortcuts prevent this version from being trusted as a production foundation.

---

## 2. Project Inventory

### 2.1 Package & Application Reality Check

| Package / App | Documented Path | Actual State | Architectural Conformance | Status |
|---|---|---|---|---|
| `root` | `/` | Present | Valid npm workspaces, Vitest, Playwright, TS | **VERIFIED** |
| `@pxlb/document` | `packages/document` | Present (13 files) | Pure TS, no UI/browser leaks, immutable contracts | **VERIFIED** |
| `@pxlb/engine` | `packages/engine` | Present (19 files) | Pure TS, no UI/browser leaks, working buffers | **VERIFIED** |
| `@pxlb/studio-web` | `apps/studio-web` | Present (React 19 + Vite) | Monolithic application slice; lacks package separation | **VERIFIED WITH LIMITATIONS** |
| `formats` | `packages/formats` | **NON-EXISTENT** | Planned only; no code written | **UNVERIFIED (PLANNED)** |
| `storage` | `packages/storage` | **NON-EXISTENT** | Planned only; no contracts or adapters written | **UNVERIFIED (PLANNED)** |
| `history` | `packages/history` | **NON-EXISTENT** | Implemented as ad-hoc 66-line helper in `apps/studio-web` | **PARTIALLY VERIFIED (IN APP)** |
| `tools` | `packages/tools` | **NON-EXISTENT** | Implemented ad-hoc in `App.tsx` and `model.ts` | **PARTIALLY VERIFIED (IN APP)** |
| `input` | `packages/input` | **NON-EXISTENT** | Implemented ad-hoc in `App.tsx` | **PARTIALLY VERIFIED (IN APP)** |
| `animation` | `packages/animation`| **NON-EXISTENT** | Planned only; M2.0 is strictly single-frame | **UNVERIFIED (PLANNED)** |
| `studio-ui` | `packages/studio-ui` | **NON-EXISTENT** | UI is monolithic inside `apps/studio-web/src/App.tsx` | **FAILED (CONFORMANCE)** |
| `integrations` | `packages/integrations`| **NON-EXISTENT** | Planned only; no Drive/IndexedDB code | **UNVERIFIED (PLANNED)** |

### 2.2 Boundary Check Audit
- Command executed: `npm run guard:boundaries` (`scripts/check-boundaries.mjs`).
- Result: Scanned 2 core packages (`document`, `engine`), 32 source files. 0 boundary violations found.
- **Limitation:** `scripts/check-boundaries.mjs` only audits packages inside `packages/` that match `STRICT_CORE` or `STORAGE`. It does **not** audit `apps/studio-web/`. As a consequence, `apps/studio-web` directly contains engine logic (e.g. Bresenham lines, compositing, color parsing, and history snapshots) which violates Principle 3 ("UI adalah adapter, bukan owner logika").

---

## 3. M0–M1 Verification

### 3.1 M0 — Decision Log & Baseline
- **Artifacts:** `DECISION_LOG.md`, `DECISION_REVIEW.md`, `M0_BASELINE.md` exist and are well structured.
- **Verification:** Decisions DEC-01 through DEC-15 are documented as "APPROVED WITH NOTES". Baseline constants and fixture candidates are indexed.
- **Status:** **VERIFIED**.

### 3.2 M1.1 — Workspace Foundation
- TypeScript strict mode, Vitest unit runner, boundary script, and clean directory layout.
- `npm run typecheck` passes with zero errors.
- `npm test` runs 119 unit tests across 17 test files and passes cleanly in ~2.0s.
- **Status:** **VERIFIED**.

### 3.3 M1.2 — Document Model (`@pxlb/document`)
- **Document, Frame, Layer, Cel Hierarchy:** Fully specified in `packages/document/src/types.ts` and `document.ts`.
- **PixelBuffer Immutability:** `PixelBytes` encapsulates typed arrays in frozen closures; `toUint8Array()` returns defensive copies.
- **Palette Representation:** Validated hex colors, capped at `MAX_PALETTE_COLORS = 256`.
- **Invariant Validation:** `validateDocument` validates dimensions, layer hierarchy, cycle detection, opacity range, cel mapping, and tag ranges.
- **Linked Cel Implementation Flaw:**
  - `duplicateFrame(..., { link: true })` creates shared cel references where `cel.linkedFrom = sourceCel.id`.
  - When editing a linked child cel via `setCelBuffer(doc, childCel.id, buffer)`, the child unlinks properly (`linkedFrom: null`).
  - **DEFECT:** When editing the *source* cel via `setCelBuffer(doc, sourceCel.id, buffer)`, the function modifies `sourceCel.buffer`, but leaves all linked cels untouched with their old buffers and stale `linkedFrom` references pointing to the modified source.
  - **DEFECT:** `validateDocument` never asserts that `cel.buffer === source.buffer` or checks payload identity for linked cels.
- **Status:** **PARTIALLY VERIFIED (CRITICAL DEFECT IN LINKED CEL UPDATE)**.

### 3.4 M1.3.1 — Core Pixel Operations (`@pxlb/engine`)
- `WorkingPixelBuffer` provides a safe mutable buffer wrapping private typed arrays.
- `commit()` produces a detached immutable `PixelBuffer`.
- Byte-level allocation, read, write, copy, clear, fill, and clone verified.
- **Status:** **VERIFIED**.

### 3.5 M1.3.2 — Indexed8 & RGBA8 Semantics
- Indexed8: `readPaletteIndex`, `writePaletteIndex`, `lookupPaletteColor`, `resolveIndexedColor`.
- RGBA8: `readRgbaPixel`, `writeRgbaPixel`, `immutableReadRgbaPixel`, channel range validation.
- Palette-buffer link validation (`assertBufferPaletteLink`) works correctly.
- Transparency policies (`empty-index-0` vs `paper-index-0`) defined.
- **Status:** **VERIFIED**.

### 3.6 M1.3.3 — Region Operations
- Region geometry: `[x, x + width) × [y, y + height)`, non-negative integers.
- Strict rejection mode (`reject`) and clipping mode (`clip`) implemented and enforced across all region operations (`readRegion`, `writeRegion`, `copyRegionWithinWorking`, `clearRegion`).
- Overlapping copy uses an intermediate snapshot to guarantee safety.
- Detached memory return verified.
- Initial benchmark `region-operations.perf.test.ts` executes in ~678ms.
- **Status:** **VERIFIED**.

### 3.7 M1.3.4 — Conversion (`packages/engine/src/conversion.ts`)
- `convertIndexed8ToRgba8`: Correctly expands Indexed8 pixels to RGBA8 using palette lookup and transparency policy.
- `convertRgba8ToIndexed8`: Deterministic lossy quantization with `empty-index-0` and `paper-index-0`.
- **DEFECT:** In `convertRgba8ToIndexed8`:
  ```ts
  const colors: string[] = ['#000000']
  const keyToIndex = new Map<number, number>()
  ```
  `keyToIndex` is empty at start. When an opaque black pixel `(0, 0, 0, 255)` is processed, it cannot find key `0`, so it adds a duplicate `#000000` at index 1.
  In `paper-index-0`, index 0 is permanently fixed to `#000000` (instead of paper color), no pixel can ever be mapped to index 0, and `nearestOpaqueColorIndex` explicitly begins iteration at index 1 (`for (let index = 1; ...)`), permanently starving index 0.
- **Status:** **VERIFIED WITH LIMITATIONS (DEFECT IN QUANTIZATION LOGIC)**.

---

## 4. M2.0 Application Audit (`apps/studio-web`)

### 4.1 Verification Matrix of User Capabilities

| Feature | Audit Method | Real Browser Test Result | Operational Assessment | Status |
|---|---|---|---|---|
| Document Creation | Playwright / Unit | Creates canvas at specified size | Inputs and dialog work; UI breaks on narrow screens | **VERIFIED WITH LIMITATIONS** |
| Brush Tool | Playwright / Unit | Draws active color to active cel | **NO LIVE DRAWING FEEDBACK**. Only updates on mouse up | **PARTIALLY VERIFIED** |
| Eraser Tool | Playwright / Unit | Writes 0 to cel; Paper on base, empty on upper | Functions correctly at data level; no live drag preview | **PARTIALLY VERIFIED** |
| Eyedropper | Playwright / Unit | Samples composite RGBA and sets active color | Works; ignores partial alpha | **VERIFIED** |
| Color Picker | Playwright / Manual | Appends new color to document palette | Dynamically expands palette up to 256 colors | **VERIFIED** |
| Layer Creation | Playwright / Unit | Appends raster layer to document | Correctly adds layer and updates UI stack | **VERIFIED** |
| Layer Deletion | Playwright / Unit | Deletes active layer; blocks base layer | Base layer deletion blocked; cels purged correctly | **VERIFIED** |
| Layer Reorder | Playwright / Unit | Moves layers up/down; base layer locked | Visual stack properly mapped and updated | **VERIFIED** |
| Layer Visibility | Playwright / Unit | Toggles visibility eye icon | Excluded from composite and display | **VERIFIED** |
| Active Layer | Playwright / Unit | Switches active editing layer | Painting is isolated to selected layer cel | **VERIFIED** |
| Undo / Redo | Playwright / Unit | 32-step snapshot history | Reverts document state and active layer safely | **VERIFIED** |
| Zoom (Wheel / Pinch) | Playwright / Unit | Integer zoom clamping (1x–16x) | **Coordinate drift** during zoom due to flexbox center | **VERIFIED WITH LIMITATIONS** |
| Pan (Hand / Space / Drag) | Playwright / CDP | Translates `.canvas-surface` | Updates CSS translate properly | **VERIFIED** |
| Touch Input & Gestures | Playwright CDP | 1-finger draw, 2-finger pan/pinch | Works via CDP; touch 1 draws stroke aborted by touch 2 | **VERIFIED WITH LIMITATIONS** |
| PNG Export | Playwright / Unit | Encodes visible composite to PNG blob | Produces valid PNG; transparent if base layer hidden | **VERIFIED** |

### 4.2 Browser Testing Execution Details
- Playwright E2E suite (`apps/studio-web/playwright.config.ts`) was executed against Google Chrome.
- When run inside standard sandbox mode, network socket binding was prevented by sandbox policy. When executed with network/socket permission (`BypassSandbox: true`), all **12 tests passed in 14.1s**.
- Screenshot artifact verified: `apps/studio-web/test-results/editor-boots-the-dark-stud-e5919-e-and-captures-a-screenshot/editor-ready.png`.

### 4.3 Detailed Behavioral Audit

#### 1. Live Drawing Feedback Defect
- In `apps/studio-web/src/App.tsx`:
  - `handlePointerDown` -> `beginStroke`: creates `strokeRef.current = { working, ... }`.
  - `handlePointerMove` -> `continueStroke`: writes palette indices to `session.working`.
  - **Nothing triggers a render.** The canvas is only drawn via `useEffect` depending on `composite`.
  - `composite` is memoized on `documentModel`.
  - `documentModel` is **only updated in `finishStroke` on pointer release (`handlePointerUp`)**.
  - **Verdict:** When drawing with mouse or stylus, the user sees **nothing on the canvas** while dragging. Pixels appear only when the button/stylus is released. This is unacceptable for an interactive pixel art editor.

#### 2. Zoom & Coordinate Mapping
- Clicking on a pixel directly maps correctly because `documentPoint()` uses `canvasRef.current.getBoundingClientRect()`.
- However, `zoomAt()` calculates pan adjustment assuming the canvas top-left is positioned at `pan.x, pan.y` within `.viewport`.
- Because `.viewport` has CSS `display: flex; align-items: center; justify-content: center;`, the canvas element is dynamically centered. Zooming in or out via mouse wheel introduces an offset error, causing the canvas to jump away from the cursor.

#### 3. Export Transparency & Hidden Layers
- `compositeDocument()` in `apps/studio-web/src/editor/model.ts` checks `layer.visible`. Hidden layers are completely omitted from the composited byte array.
- If the Base layer is visible, its background is rendered opaque Paper (`STUDIO_PALETTE[0] = #ffffff`, alpha 255).
- If the Base layer is toggled hidden, upper layers retain `EMPTY_INDEX_0` (alpha 0 for index 0), producing an exported PNG with full transparency.

#### 4. Mobile Viewport Usability
- On viewports < 760px, `.topbar` hides text labels and reveals the layers toggle button.
- However, clicking "New" opens the `.new-document` dialog. The dialog has `display: flex; gap: 12px;` with three `110px` inputs. On a standard 375px or 390px mobile viewport, this modal overflows the viewport, pushing the "Create" button off-screen.
- The layer up/down buttons (`.mini-button`) have a touch target of $24 \times 22\text{px}$, severely failing the DEC-12 44px touch target requirement.

---

## 5. Architecture Findings (DEC-01 – DEC-15)

| Decision | Mandate | Implementation Reality | Assessment |
|---|---|---|---|
| **DEC-01** | Package separation for core, UI, integrations | Only `document` and `engine` exist. Tools, input, history, and rendering logic are embedded inside `studio-web`. | **PARTIALLY COMPLIANT** (Deferred to M3-M5) |
| **DEC-02** | Indexed8 default, RGBA8 alternative, explicit conversion | Implemented. Conversion functions are explicit and non-destructive. | **COMPLIANT** |
| **DEC-03** | `.pxlb` native format, V1–V4 reader/writer | **0% implemented.** M1.4 was not started. | **DEFERRED / UNVERIFIED** |
| **DEC-04** | Frame/layer/cel model from M1 | Implemented in `@pxlb/document`. Editor only exposes single frame. | **COMPLIANT** |
| **DEC-05** | Linked cel shared reference + COW | Implemented, but **broken when editing source cel**. | **NON-COMPLIANT (BUG)** |
| **DEC-06** | 256 color palette maximum | Enforced by constants and validation. | **COMPLIANT** |
| **DEC-07** | Workspace global color history | Single active color in editor state; dynamic palette append. | **COMPLIANT** |
| **DEC-08** | Google Drive persistent storage + IndexedDB local | **0% implemented.** Work is lost on browser refresh. | **DEFERRED / UNVERIFIED** |
| **DEC-09** | Recommended gesture matrix | Basic 2-finger pan and pinch zoom implemented in app. | **COMPLIANT** |
| **DEC-10** | Sampling source defaults to active layer | Editor samples visible composite instead of active layer. | **DEVIATION RECORDED IN M2_0_EDITOR.md** |
| **DEC-11** | Transform resolution | Deferred. | **DEFERRED** |
| **DEC-12** | 44 CSS px touch target for critical controls | Violated: general buttons 36px, mini-buttons 22px. | **NON-COMPLIANT** |
| **DEC-13** | Real browser testing for UI interactions | Implemented with Playwright driving Chrome. | **COMPLIANT** |
| **DEC-14** | Integration & rollback drills | Pre-production stage. | **DEFERRED** |
| **DEC-15** | Single active color default | Implemented. | **COMPLIANT** |

### Coupling & Extensibility Assessment
- **Mobile Application Portability:** Severe coupling. Because brush rendering, line interpolation (Bresenham), eyedropper, gestures, and history are written inside React components and DOM canvas helpers in `apps/studio-web`, none of this logic can be reused in a mobile app (React Native / Flutter).
- **The Commons Integration:** Currently poor. There is no exportable editor component or package (`@pxlb/studio-ui`); everything is bundled in the standalone application shell `App.tsx`.
- **Animation Timeline:** `@pxlb/document` is ready for animation, but the UI is strictly hardcoded to `activeFrameId` with no multi-frame playback or frame management controls.

---

## 6. Test Quality Findings

### 6.1 Test Suite Metrics
- Total Unit Test Files: 17
- Total Unit Tests: 119 (100% passing)
- E2E Browser Tests: 12 (100% passing)
- Boundary Scans: 32 files (100% passing)

### 6.2 Critical Test Gaps & False Confidence Examples

1. **False Confidence in Stroke Drawing (`apps/studio-web/e2e/editor.spec.ts:121`)**:
   - The test `dragging produces a contiguous stroke` calls `dragPixels()`.
   - `dragPixels()` moves the mouse down, moves across 12 steps, and immediately executes `page.mouse.up()` before asserting pixels.
   - The test passes because pixels are written to `session.working` and committed upon `mouse.up()`.
   - The test **failed to detect that during the drag, the screen displays zero live pixels**.

2. **False Confidence in Linked Cel COW (`packages/document/src/linked-cel.test.ts:37`)**:
   - The test `copies only the edited cel and keeps other links intact` only tested mutating the *child/target* linked cel (`setCelBuffer(second, linked.id, replacement)`).
   - The test **never tested mutating the source cel**. If it had called `setCelBuffer(second, source.id, replacement)`, it would have exposed that linked child cels do not update and are left desynchronized.

3. **Incomplete Edge Case Coverage in RGBA8 Quantization (`packages/engine/src/conversion.test.ts`)**:
   - Tests verified quantization of palettes with transparent pixels or non-black colors.
   - The tests failed to test an input image containing both transparent pixels and opaque pure black `(0, 0, 0, 255)` pixels, missing the duplicate `#000000` palette bug.
   - Tests failed to verify whether `paper-index-0` preserves the canvas background paper color.

4. **Benchmark Validity (`conversion.perf.test.ts`)**:
   - Benchmarks accurately measure conversion iterations with warm-up cycles.
   - However, memory measurements using `process.memoryUsage().heapUsed` inside Vitest multi-worker runs are acknowledged as noisy in the logs (`sampled heap delta 137968 bytes (noisy; use buffer sizes for capacity planning)`).

---

## 7. Performance & Resource Audit

### 7.1 Memory Leaks & Allocation Hotspots

1. **Temporary Canvas Allocations in Display Renderer (`apps/studio-web/src/editor/render.ts:32`)**:
   - On every composite render, `drawEditorCanvas` executes:
     ```ts
     const source = document.createElement('canvas')
     sourceContext.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
     context.drawImage(source, 0, 0, width * zoom, height * zoom)
     ```
   - Creating off-DOM canvas elements and copying typed arrays on every render produces heavy garbage collection pressure. A reusable offscreen canvas or cached ImageData must be used instead.

2. **$O(N)$ Cel Buffer Scan in Document Invariant Validation (`packages/document/src/validation.ts:294`)**:
   - `validateDocument` iterates every byte of every cel buffer:
     ```ts
     for (let index = 0; index < cel.buffer.data.length; index += 1) {
       const value = cel.buffer.data.byteAt(index)
       ...
     }
     ```
   - This function is called synchronously on every document mutation via `finalize(next)`.
   - In a 512×512 project with 20 frames and 4 layers (80 cels), a single layer rename or visibility toggle requires **20,971,520 closure method calls** (`byteAt`), freezing the JavaScript event loop.

3. **History Growth & Budgeting**:
   - History is capped at `MAX_HISTORY_STEPS = 32`.
   - Because `ProjectDocument` uses structural sharing for unchanged cels, memory growth is bounded (~8MB for 32 snapshots of a 512×512 canvas).
   - However, there is no byte-size budget or memory-pressure eviction strategy as originally outlined in `HISTORY_SYSTEM_SPEC.md`.

---

## 8. Documentation Mismatches

1. **Planned vs Actual Packages**:
   - `SYSTEM_ARCHITECTURE.md` (§2) describes 10 packages (`document`, `engine`, `history`, `tools`, `input`, `animation`, `formats`, `storage`, `studio-ui`, `integrations`).
   - Only 2 packages exist. The documentation notes this in `packages/README.md`, but `SYSTEM_ARCHITECTURE.md` diagrams still present them as active layers.

2. **Eyedropper Sampling Source**:
   - DEC-10 in `DECISION_LOG.md` stipulates: "Active layer menjadi default dengan pilihan sumber sampling lainnya."
   - `App.tsx` and `model.ts` only implement sampling the visible composite (`sampleComposite`), with no option to sample the active layer.

3. **Touch Targets**:
   - DEC-12 specifies 44 CSS px for critical controls.
   - Actual CSS styles specify 36px for buttons and 22px for mini-buttons.

4. **Persistence & Formats**:
   - `IMPLEMENTATION_ROADMAP.md` marks M1.4 and M1.5 as unstarted, but `SYSTEM_ARCHITECTURE.md` describes the active storage flow as writing to IndexedDB and syncing to Google Drive. In reality, zero storage code exists.

---

## 9. Critical Bugs

### BUG-01: Desynchronization & Broken Invariant on Linked Cel Source Mutation
- **File:** `packages/document/src/document.ts`
- **Function:** `setCelBuffer` (lines 641–655)
- **Concrete Proof:**
  When `setCelBuffer(doc, celId, buffer)` is invoked on a cel that serves as `linkedFrom` for other cels, it mutates `next.cels[celId].buffer`, but does **not** update the buffers of dependent cels (`other.linkedFrom === celId`), nor does it break their links. Dependent cels are left pointing to the stale buffer while their metadata still asserts they are linked to the mutated source cel.
- **Impact:** Corrupts animation frames sharing linked cels. Changes made to a master frame fail to propagate to linked frames.
- **Reproduction:**
  1. Create document with Frame 1 and Frame 2.
  2. Duplicate Frame 1 to Frame 2 with `{ link: true }`.
  3. Update Frame 1 cel buffer using `setCelBuffer`.
  4. Inspect Frame 2 cel buffer: it retains the old buffer, yet `linkedFrom` remains pointing to Frame 1.
- **Priority:** **P0 (Critical)**

### BUG-02: Palette Index Corruption in RGBA8 → Indexed8 Quantization
- **File:** `packages/engine/src/conversion.ts`
- **Function:** `convertRgba8ToIndexed8` (lines 189–227)
- **Concrete Proof:**
  `colors` is initialized with `['#000000']`, but `keyToIndex` is initialized empty (`new Map()`). When an opaque black pixel `(0, 0, 0, 255)` is encountered, `keyToIndex.get(0)` returns `undefined`, pushing an identical `#000000` to index 1. In `paper-index-0`, index 0 is hardcoded to black (instead of paper color) and is permanently bypassed during quantization because `nearestOpaqueColorIndex` begins iteration at index 1.
- **Impact:** Corrupts palette generation; duplicates black entries; prevents index 0 from representing paper color; reduces palette capacity to 255 colors.
- **Priority:** **P0 (Critical)**

### BUG-03: Zero Live Feedback During Drawing / Erasing Strokes
- **File:** `apps/studio-web/src/App.tsx`
- **Component / Functions:** `App`, `continueStroke`, `useEffect` (lines 176–180, 346–371)
- **Concrete Proof:**
  `continueStroke()` mutates the ref `strokeRef.current.working`, but emits no state updates or canvas redraw calls. The canvas only redraws when `documentModel` updates in `finishStroke()` on `pointerup`.
- **Impact:** User draws completely blind during any continuous drag stroke. The stroke only renders after mouse/finger release.
- **Reproduction:** Open editor in browser, press mouse down and drag a line across the canvas. Observe that no pixels appear until mouse up.
- **Priority:** **P0 (Critical)**

---

## 10. Major Issues

### MAJ-01: Synchronous $O(N)$ Cel Buffer Scan in Document Invariant Validation
- **File:** `packages/document/src/validation.ts`
- **Function:** `validateDocument` (lines 294–302)
- **Impact:** Running a byte-by-byte loop over all cels on every document mutation causes severe UI freezing on canvases $\ge 256\times 256$ with multiple frames.
- **Priority:** **P1 (Major)**

### MAJ-02: Canvas Pan / Zoom Anchor Drift on Wheel Zoom
- **File:** `apps/studio-web/src/App.tsx` (lines 206–220) & `apps/studio-web/src/styles.css` (lines 288–290)
- **Impact:** Zooming via mouse wheel drifts away from cursor position due to unhandled flexbox centering offsets.
- **Priority:** **P1 (Major)**

### MAJ-03: Temporary Canvas Garbage Collection Pressure in Display Renderer
- **File:** `apps/studio-web/src/editor/render.ts`
- **Function:** `drawEditorCanvas` (lines 32–38)
- **Impact:** Creating and discarding `HTMLCanvasElement` and `ImageData` on every frame triggers frequent garbage collection pauses.
- **Priority:** **P1 (Major)**

### MAJ-04: Total Lack of Persistence (Zero Data Safety)
- **Scope:** Entire application
- **Impact:** M1.4 and M1.5 were omitted. No `.pxlb` export/import exists. No IndexedDB autosave exists. Closing or refreshing the browser tab permanently discards all user artwork.
- **Priority:** **P1 (Major)**

---

## 11. Minor Issues

### MIN-01: Mobile Dialog Overflow
- **File:** `apps/studio-web/src/styles.css` (lines 180–207)
- **Impact:** "New Document" modal overflows horizontally on screens $< 480\text{px}$, cutting off the Create button.
- **Priority:** **P2 (Medium)**

### MIN-02: DEC-12 Touch Target Non-Compliance
- **File:** `apps/studio-web/src/styles.css` (lines 38, 428–442)
- **Impact:** Layer up/down buttons ($24\times 22\text{px}$) and toolbar buttons ($36\text{px}$) violate the mandated 44px touch target rule.
- **Priority:** **P2 (Medium)**

### MIN-03: Missing Active Layer Eyedropper Sampling
- **File:** `apps/studio-web/src/App.tsx` (lines 436–446)
- **Impact:** Eyedropper only samples composite pixels; active-layer sampling mandated by DEC-10 is missing.
- **Priority:** **P3 (Low)**

---

## 12. Unverified Claims

1. **Claim: "First Usable Editor Delivered" (`M2_0_EDITOR.md`)**
   - **Verdict:** **PARTIALLY VERIFIED WITH CRITICAL LIMITATIONS**.
   - While the editor compiles, boots, and exports PNGs, the lack of live stroke rendering during pointer drag means it does not meet the basic criteria of a usable drawing tool. Furthermore, the absence of any persistence means artwork cannot be saved or reopened.

2. **Claim: "M1.3.4 Quantization & Transparency Contract Fully Implemented"**
   - **Verdict:** **FAILED**.
   - The palette generation logic corrupts pure black index mapping and fails the paper-index-0 background contract.

3. **Claim: "Linked Cel Copy-On-Write Fully Verified"**
   - **Verdict:** **FAILED**.
   - Copy-on-write was only verified on child cels. Source cel mutations break linkage invariants and desynchronize the document model.

---

## 13. Recommended Remediation Priority

```mermaid
flowchart TD
    A["P0: Fix Live Stroke Drawing Feedback (App.tsx)"] --> B["P0: Fix Linked Cel Source Mutation (document.ts)"]
    B --> C["P0: Fix RGBA8->Indexed8 Palette Quantization (conversion.ts)"]
    C --> D["P1: Optimize Document Invariant Validation (validation.ts)"]
    D --> E["P1: Cache Offscreen Canvas in Display Renderer (render.ts)"]
    E --> F["P1: Fix Wheel Zoom Flexbox Coordinate Drift (App.tsx)"]
    F --> G["P1: Implement M1.4 & M1.5 (Persistence / Local Storage)"]
    G --> H["P2: Fix Mobile Dialog CSS & 44px Touch Targets (styles.css)"]
```

### Remediation Steps
1. **Live Stroke Rendering:** Introduce a live stroke canvas overlay or render the working buffer during `handlePointerMove` using `requestAnimationFrame`.
2. **Linked Cel Integrity:** Update `setCelBuffer` to either unlink all dependent cels or propagate the new buffer to all cels in the link set, and add invariant checks in `validateDocument`.
3. **Quantization Correction:** Initialize `keyToIndex` properly, handle `paper-index-0` by mapping index 0 to the target paper color, and prevent duplicate palette additions.
4. **Validation Performance:** Remove full buffer iteration from `validateDocument` during general metadata edits; only validate buffer contents when a buffer is explicitly modified.
5. **Renderer Optimization:** Cache a single offscreen canvas and `ImageData` instance per canvas dimension rather than instantiating new DOM elements on every render call.
6. **Zoom Fix:** Factor in the flexbox centering offset `((viewportWidth - canvasWidth) / 2)` in `zoomAt()`.
7. **Storage & Formats:** Implement M1.4 (`.pxlb` serialization) and M1.5 (IndexedDB autosave) before expanding further feature work.

---

## 14. Final Audit Verdict

### Evaluation of Core Criteria

- **Is the engine trustworthy?**  
  **NO.** While core region operations and working buffers are solid, the quantization engine corrupts palette mapping, and the engine lacks an official apply/compositor pipeline.

- **Is the document model trustworthy?**  
  **NO.** The linked cel implementation suffers from a critical desynchronization defect when source cels are edited, and document validation imposes an $O(N)$ full-buffer performance trap.

- **Is the web editor genuinely usable?**  
  **NO.** Drawing has zero live visual feedback while dragging, wheel zoom drifts away from the cursor, mobile dialogs overflow, and there is zero persistence (reloading the browser loses everything).

- **Is the package architecture maintainable?**  
  **PARTIALLY.** Boundary checking is solid for the 2 existing core packages, but 8 packages were deferred, causing engine and history logic to be dumped directly into the React UI layer.

- **Is the project ready for the next development phase?**  
  **NO.** Proceeding to tools (M3), history (M4), or animation (M6) on top of a broken linked-cel contract, corrupted quantization logic, and a blind-drawing canvas will compound technical debt.

---

### VERDICT: **FAIL**

**Reason:**  
The project has critical functional defects in linked cel updates (P0), palette quantization (P0), and interactive stroke feedback (P0), alongside major performance and coordinate drift flaws. The previous milestone claims of "usable editor" and "verified linked cels" cannot be accepted in their current state.

*Audit complete. Standing by for Owner instructions.*
