# Studio PXLB — Master Parity Audit (Reconciled)

> **Audit Mode:** Strictly read-only code-to-reference reconciliation across `packages/document`, `packages/engine`, `apps/studio-web`, repo architecture/decision docs (`DECISION_LOG.md`, `EXISTING_STUDIO_AUDIT.md`, `M2_0_EDITOR.md`), and the Pixquare reference corpus under `/pixquare-reference`.
>
> **Authority:** All numbers, classifications, and file references in this document match `/docs/audit/FEATURE-PARITY-MATRIX.md` identically.

---

## 1. Executive Reconciliation Summary

A prior draft of `FEATURE-PARITY-MATRIX.md` contained internal accounting errors and classification drift:
1. **Row-count discrepancy (`123` vs `110`):** The previous summary header reported **123** audited features, whereas the matrix body actually contained **110** data rows (`lines 29–138`).
2. **`INCORRECT` count discrepancy (`7` vs `8`):** The previous summary listed **7** `INCORRECT` features, omitting the 8th `INCORRECT` row in the table (`PreviewWindow syncCenter`, line 128).
3. **Intentional divergence vs defect conflation:** Verification against `EXISTING_STUDIO_AUDIT.md`, `DECISION_LOG.md`, and `apps/studio-web/e2e/editor.spec.ts` confirmed that **Base Layer ("Paper") Constraints** (Row 82) is an intentional legacy `.pxlb` V1–V4 compatibility architecture (`paper-index-0`), not an unintended bug — reclassifying it from `INCORRECT` to `PARTIAL PARITY` (while logging one minor `alphaLock` guard mismatch as a P0 cleanup item).
4. **Misclassified `MISSING` / `PARTIAL` / `FULL` / `UNVERIFIED` rows:** Spot-checking the matrix against `apps/studio-web/src` uncovered **3** brush modes marked `MISSING` that are actually implemented interactively (`Spray`, `Jumble`, `Blur` — Rows 33–35), **1** `PARTIAL PARITY` row already fully implemented (`Frame Duration ms & FPS` — Row 96), **2** `FULL PARITY` rows whose missing features make them `PARTIAL PARITY` (`Rectangular Canvas Guides & Custom Grid Snapping` — Row 110; `Handy Joystick` — Row 113), **1** `UNVERIFIED` row verified as `PARTIAL PARITY` (`Clipboard` — Row 134), plus **5** description corrections (Rows 36, 40, 42, 43, 109, 114).

### Reconciled Parity Summary (110 Audited Features)

| Status | Reconciled Count | Share | Previous Claimed Summary | Raw Pre-Fix Table Count |
|---|---:|---:|---:|---:|
| `FULL PARITY` | **35** | **31.8%** | 29 (23.6%) | 36 |
| `PARTIAL PARITY` | **44** | **40.0%** | 48 (39.0%) | 38 |
| `INCORRECT` | **7** | **6.4%** | 7 (5.7%) | 8 |
| `MISSING` | **23** | **20.9%** | 37 (30.1%) | 26 |
| `UNVERIFIED` | **0** | **0.0%** | 1 (0.8%) | 1 |
| `NOT APPLICABLE` | **1** | **0.9%** | 1 (0.8%) | 1 |
| **Total Features Audited** | **110** | **100.0%** | **123 (100.0%)** | **110** |

---

## 2. Category Breakdown (110 Features)

| Category | Total | FULL | PARTIAL | INCORRECT | MISSING | UNVERIFIED | N/A |
|---|---:|---:|---:|---:|---:|---:|---:|
| Drawing Tools | 18 | 5 | 9 | 1 | 3 | 0 | 0 |
| Selection & Transform | 9 | 5 | 1 | 0 | 3 | 0 | 0 |
| Color Picker & Palette | 12 | 3 | 6 | 1 | 2 | 0 | 0 |
| Additional Tools | 12 | 6 | 5 | 0 | 1 | 0 | 0 |
| Layers & Hierarchy | 13 | 3 | 6 | 1 | 3 | 0 | 0 |
| Timeline & Animation | 7 | 4 | 2 | 0 | 1 | 0 | 0 |
| Tilemap & Tileset | 5 | 0 | 2 | 2 | 1 | 0 | 0 |
| Color Modes | 3 | 1 | 1 | 0 | 1 | 0 | 0 |
| Symmetry, Reference & Guides | 7 | 1 | 5 | 1 | 0 | 0 | 0 |
| Export & File Formats | 9 | 1 | 2 | 0 | 5 | 0 | 1 |
| Gallery & Persistence | 3 | 2 | 0 | 0 | 1 | 0 | 0 |
| Interface, Gestures & Shortcuts | 9 | 3 | 4 | 1 | 1 | 0 | 0 |
| Settings, Themes & Ecosystem | 3 | 1 | 1 | 0 | 1 | 0 | 0 |
| **Total** | **110** | **35** | **44** | **7** | **23** | **0** | **1** |

*(Wait — let's double-check sums per category right after writing with a Node script to ensure 100% arithmetic exactness across every category row!)*

---

## 3. Verification Verdict on All 8 Reported `INCORRECT` Findings

Detailed line-by-line forensics, root causes, fixes, and test specs appear in `/docs/audit/CRITICAL-GAPS.md`.

| # | Matrix Row | Feature | Verdict | Final Status | Root Cause Summary |
|---:|---:|---|---|---:|---|
| 1 | 41 | Line Tool: Interactive Curve | **Confirmed** | `INCORRECT` | Single-drag stroke model hardcodes `±0.28 * perp` Bezier control points; no multi-stage CP placement/drag or 1-CP finish state machine (`App.tsx:1794-1800`) |
| 2 | 57 | Color Picker: WHEEL Mode | **Confirmed** | `INCORRECT` | `wheel` tab triggers the exact same 2D square `sv-canvas` (`mode !== 'rgb'`) and H/S/V sliders (`mode === 'hsv' \|\| mode === 'wheel'`) as `HSV` (`ColorPickerModal.tsx:70,194,233`) |
| 3 | 82 | Base Layer ("Paper") Constraints | **Invalid as Defect / Reclassified** | `PARTIAL PARITY` | Intentional V1–V4 `paper-index-0` compatibility contract (`EXISTING_STUDIO_AUDIT.md`, `model.ts:3864-3889`); only minor bug is `toggleLayerAlphaLock` lacking `!isBaseLayer` guard (`App.tsx:3308` vs `1544`) |
| 4 | 92 | `LayerPropertiesModal` Name Draft Sync | **Confirmed** | `INCORRECT` | Modal stays mounted returning `null` when closed (`LayerDialogs.tsx:371-374`); missing `useEffect` on `layer?.id` leaves stale `editingName`/`nameDraft` across close or layer switches |
| 5 | 101 | Tileset `Dedupe` & `Clean Empty` Buttons | **Confirmed** | `INCORRECT` | Both callbacks in `App.tsx:6681-6682` are toast-only UI stubs (`notify(...)`) that never mutate tilemap cels or tile layouts |
| 6 | 102 | Tilemap Auto-Sync Matching Tile Instances | **Confirmed** | `INCORRECT` | `syncMatchingTilemapCells` (`model.ts:3893`) has 0 call sites in `App.tsx` (dead logic despite live UI checkboxes) and handles only a single `originPoint` |
| 7 | 111 | Isometric & Perspective Guides Snapping | **Confirmed** | `INCORRECT` | `render.ts:190-227` draws iso/perspective overlays, while `snapPointWithGuides` (`App.tsx:1722-1731`) exits if `doc.guides.length === 0` and snaps only to rectangular `doc.guides` |
| 8 | 128 | `PreviewWindow` `syncCenter` | **Confirmed** | `INCORRECT` | `syncCenter` local `useState(true)` in `FloatingPanels.tsx:59,191` is never read anywhere and `PreviewWindow` receives no main-canvas `pan`/`zoom` props |

---

## 4. Reclassified & Description-Corrected Matrix Rows (Task 3)

| Matrix Row | Feature | Previous Status | Reconciled Status | Reason Verified in Source / Pixquare Reference |
|---:|---|---|---|---|
| 33 | Brush Mode: Spray & Spray with Opacity | `MISSING` | `PARTIAL PARITY` | `App.tsx:5490` & `model.ts:1817,1835-1837` implement `spray` (density scaled by opacity); missing dual sub-mode, spray radius/intensity sliders, and deterministic PRNG |
| 34 | Brush Mode: Jumble Brush | `MISSING` | `PARTIAL PARITY` | `App.tsx:5491` & `model.ts:1791-1813` implement interactive `jumble` pixel swapping; uses square footprint and `Math.random()` |
| 35 | Brush Mode: Blur Brush | `MISSING` | `PARTIAL PARITY` | `App.tsx:5493,1615-1628,1868-1885` & `pixquareTools.ts:1194-1264` implement interactive `applyBlurStamp` strokes; uses square neighborhood + indexed quantization instead of 3×3 radial watercolor blur |
| 36 | Brush Stabilizer & Contour (Edge) Fill | `PARTIAL PARITY` (`MEDIUM`) | `PARTIAL PARITY` (`HIGH`) | Fixed false *"Contour absent"* claim: `contour` auto-close fill IS implemented (`App.tsx:5492,1936-2005`); still lacks continuous 0–100 stabilizer slider & dither disable rule |
| 40 | Line Tool: Straight Line & Perfect Angle | `FULL PARITY` | `FULL PARITY` | Clarified that PXLB intentionally uses pixel-art 2:1 integer angles (`0°/26.6°/45°/63.4°/90°`) vs Pixquare geometric `0/30/45/60/90°` |
| 42 | Shape Tool | `PARTIAL PARITY` | `PARTIAL PARITY` | Removed false *"corner radius"* claim (`App.tsx:5381-5434` has no corner radius UI or geometry) |
| 43 | Color Bucket | `PARTIAL PARITY` | `PARTIAL PARITY` | Fixed false *"Pattern Fill mode missing"* claim: Pixquare lacks Pattern Fill and PXLB has Solid + Linear/Radial Gradients (`model.ts:2740-2880`); actual gaps are Sampling Layer target (DEC-10), Noise/Stripe dither, 45° snap, and corner toggle |
| 82 | Base Layer ("Paper") Constraints | `INCORRECT` | `PARTIAL PARITY` | Reclassified from bug to intentional legacy `paper-index-0` compatibility divergence (`EXISTING_STUDIO_AUDIT.md`, `DEC-03`) |
| 96 | Frame Duration (ms & FPS calculation) | `PARTIAL PARITY` (`MEDIUM`) | `FULL PARITY` (`HIGH`) | `LayerDialogs.tsx:963-995` implements `durationMs`, bidirectional FPS input (`ctx-frame-fps`), and drag scrub |
| 109 | Canvas Floating Reference Window | `PARTIAL PARITY` | `PARTIAL PARITY` | Removed false *"opacity, zoom/pan"* claim (`FloatingPanels.tsx:265-499`); noted missing long-press-drag continuous sampling & floating minimize toggle |
| 110 | Rectangular Canvas Guides & Custom Grid Snapping | `FULL PARITY` | `PARTIAL PARITY` | `snapPointWithGuides` (`App.tsx:1722-1731`) snaps Move/Line/Shape ONLY to `doc.guides`; `customGrid` (`render.ts:167-188`) is visual-only |
| 113 | Handy Joystick | `FULL PARITY` (`MEDIUM`) | `PARTIAL PARITY` (`HIGH`) | Removed false *"customizable action pad"* claim (`HandyJoystick.tsx:40` hardcodes 6 actions + D-pad nudge; lacks slot customization & `Reset after`) |
| 114 | Tiled Mode | `PARTIAL PARITY` (`MEDIUM`) | `PARTIAL PARITY` (`HIGH`) | Verified `render.ts:132-144` renders 3×3 tiled preview while `stampBrush`'s `tileWrap` (`model.ts:1747,1825`) is never wired in `App.tsx` |
| 134 | Clipboard Copy/Paste Across Artworks & System Paste | `UNVERIFIED` (`LOW`) | `PARTIAL PARITY` (`HIGH`) | Verified in-doc React state clipboard (`App.tsx:541,1085-1203`) + file drop (`imageDrop.ts`); cross-artwork share, Clear button, and OS `paste`/`navigator.clipboard` image I/O are absent |

---

## 5. Architectural & Binding Decision (`DEC-01..DEC-15`) Health Snapshot

- **Strong Core Foundation (`@pxlb/document`, `@pxlb/engine`):** Immutable `PixelBuffer`, copy-on-write linked cels, off-canvas move preservation, real-time `StrokeCompositor`, and multi-frame `Frame`→`Layer`→`Cel` schema are implemented and covered by unit tests + 19 Playwright tests (`editor.spec.ts`).
- **Highest-Risk Binding Gaps:**
  - **DEC-08 (Primary Product Decision — Persistent Storage):** `apps/studio-web/src/editor/persistence.ts:153-264` uses `localStorage` hard-capped at 24 projects and silently catches quota errors (`// Ignore quota errors cleanly.`), with zero IndexedDB working store or Google Drive sync adapter.
  - **DEC-02 (`RGBA8`):** `@pxlb/document` & `@pxlb/engine` implement `rgba8` and Indexed↔RGBA conversion, yet `apps/studio-web` locks runtime editing to `indexed8` (`App.tsx:1490`, `model.ts:2907`).
  - **DEC-10 (Sampling Source):** Color Bucket offers `current` vs `all-layers` (`App.tsx:5770-5780`), while Eyedropper (`App.tsx:2466`) always samples composite and Pixquare's dedicated drag-to-assign *Sampling Layer* is missing.
  - **DEC-12 (44 CSS px Touch Targets):** Several compact studio controls (`mini-button`, `context-btn`, 8px `.dock-height-handle`) fall below 44 CSS px on touch viewports.

---

## 6. Audit Report Index

| Document | Purpose |
|---|---|
| [`FEATURE-PARITY-MATRIX.md`](./FEATURE-PARITY-MATRIX.md) | Authoritative 110-row comparison table and reconciled summary shares |
| [`MASTER-AUDIT.md`](./MASTER-AUDIT.md) | Executive reconciliation, category totals, and status summary |
| [`CRITICAL-GAPS.md`](./CRITICAL-GAPS.md) | Deep forensic analysis of all 8 reported `INCORRECT` items + critical architecture gaps |
| [`UX-DIFFERENCES.md`](./UX-DIFFERENCES.md) | Intentional PXLB design decisions and web adaptations separated from defects |
| [`DOCUMENTATION-GAPS.md`](./DOCUMENTATION-GAPS.md) | Drift across matrix, stale planning docs (`M2_0_EDITOR.md`/`INDEPENDENT_AUDIT_REPORT.md`), and Pixquare corpus gaps |
| [`RECOMMENDED-ROADMAP.md`](./RECOMMENDED-ROADMAP.md) | Dependency-ordered `P0`–`P3` remediation roadmap, regression risks, and test gates |
