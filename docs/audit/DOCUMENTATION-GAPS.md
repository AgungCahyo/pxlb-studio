# Studio PXLB — Documentation, Audit & Reference Gaps

> **Purpose:** Catalog factual errors inside the previous parity matrix, severe drift between early M0–M2.0 planning/audit documents and current `apps/studio-web` code, DEC compliance doc gaps, and ambiguities in the Pixquare reference corpus.

---

## 1. Internal Drift Fixed in `FEATURE-PARITY-MATRIX.md`

| Issue Type | Prior Document Claim | Verified Reality | Action Taken |
|---|---|---|---|
| Total row count error | Summary claimed `123` features | Table contained `110` rows (`lines 29–138`) | Reconciled summary total to **110** |
| `INCORRECT` count error | Summary reported `7 INCORRECT` | Table had `8 INCORRECT` rows (`PreviewWindow syncCenter` line 128 was omitted) | Reconciled both table & summary (`7` confirmed defects after reclassifying Row 82) |
| False `MISSING` Brush Modes | Rows 33, 34, 35 marked `Spray`, `Jumble`, `Blur` as `MISSING` | All 3 exist interactively (`App.tsx:5490-5493`, `model.ts:1791-1837`, `pixquareTools.ts:1194-1264`) | Reclassified Rows 33–35 → `PARTIAL PARITY` |
| False `Contour` omission | Row 36 claimed *"Contour auto-close fill mode absent"* | `contour` polygon-fill mode IS implemented (`App.tsx:5492,1547,1936-2005`) | Updated Row 36 description (`PARTIAL PARITY`, `HIGH`) |
| False `corner radius` claim | Row 42 claimed Shape Tool supports `"corner radius"` | No corner-radius UI or geometry exists (`App.tsx:5381-5434`, `pixquareTools.ts:1331-1395`) | Removed false claim from Row 42 |
| False `Pattern Fill` claim | Row 43 claimed Color Bucket lacks *"Pattern Fill mode"* | Pixquare `color-bucket.md` has Solid/Linear/Radial (no Pattern Fill); PXLB implements Solid + Linear/Radial Gradients (`model.ts:2740-2880`) | Updated Row 43 title & gaps (`Sampling Layer`, `Noise/Stripe`, `45°` snap, corners) |
| Intentional decision marked `INCORRECT` | Row 82 marked Base Layer constraints `INCORRECT` | Intentional V1–V4 `paper-index-0` contract (`EXISTING_STUDIO_AUDIT.md`, `model.ts:3864-3889`) | Reclassified Row 82 → `PARTIAL PARITY` |
| False missing FPS input | Row 96 claimed *"FPS-to-duration calculator/input missing"* | `FrameContextMenuPopover` implements `ctx-frame-fps` + scrub (`LayerDialogs.tsx:963-995`) | Reclassified Row 96 → `FULL PARITY` |
| False Reference `opacity, zoom/pan` | Row 109 claimed Reference window has `opacity, zoom/pan` | `FloatingPanels.tsx:265-499` has import/pin/drag/resize/color-pick, zero opacity or zoom/pan | Corrected Row 109 description |
| False `Custom Grid Snapping` | Row 110 claimed Custom Grid snapping (`FULL PARITY`) | `snapPointWithGuides` (`App.tsx:1722-1731`) snaps only to `doc.guides`, not `customGrid` | Reclassified Row 110 → `PARTIAL PARITY` |
| False `customizable` Joystick | Row 113 claimed customizable action pad (`FULL PARITY`) | `HandyJoystick.tsx:40` hardcodes 6 actions + D-pad nudge; lacks slot config & `Reset after` | Reclassified Row 113 → `PARTIAL PARITY` |
| Stale `UNVERIFIED` / `MEDIUM` flags | Rows 114 (`Tiled Mode`) & 134 (`Clipboard`) unverified | Verified `tileWrap` unwired (`App.tsx`) & clipboard single-doc React state (`App.tsx:541,1085-1203`) | Upgraded Row 114 (`HIGH`), reclassified Row 134 → `PARTIAL PARITY` (`HIGH`) |

---

## 2. Outdated Repo Planning & Audit Documents vs Current Code

A large Post-M2 feature sprint landed directly inside `apps/studio-web` while the top-level markdown architecture/audit docs remained frozen at M1/M2.0 snapshots:

| Repo Document | Frozen Claim / Spec | Current Codebase Reality |
|---|---|---|
| `M2_0_EDITOR.md` | Describes single-frame M2.0 editor without persistence, timeline, or advanced tools | `apps/studio-web` now has multi-frame timeline, onion skin, frame tags, linked cels, tilemaps, magic/ref layers, 8 brush modes, Additional Tools modal, and `localStorage` gallery (`persistence.ts`) |
| `INDEPENDENT_AUDIT_REPORT.md` | Claims `drawEditorCanvas` allocates scratch canvases per frame; claims `setCelBuffer` breaks linked cel editing (`packages/document/src/document.ts`) | `render.ts:1-45` now caches `cachedSourceCanvas` + `checkerPatternCache`; `packages/document/src/document.ts:847-854` unlinks dependent cels on direct `setCelBuffer` while `model.ts:3942+` implements `syncLinkedCelBuffer` |
| `SYSTEM_ARCHITECTURE.md` & `packages/README.md` | Plans modular packages (`document`, `engine`, `tools`, `input`, `history`, `formats`, `storage`, `integrations`, `ui`) | Only `@pxlb/document` and `@pxlb/engine` exist under `/packages/`; all tools (`pixquareTools.ts`, `tileset.ts`), input (`App.tsx`), history (`history.ts`), export (`export.ts`), and `localStorage` persistence (`persistence.ts`) live inside `apps/studio-web/src/editor/` |
| `IMPLEMENTATION_ROADMAP.md` | Tracks M0→M6 sequential milestones (`M1.4` formats, `M6` animation) | Animation, tilemaps, symmetry, reference boards, and post-FX were built ahead of `M1.4` (`.pxlb` V1–V4 adapter) and `DEC-08` (IndexedDB + Drive) |
| **Still Accurate Findings** | `INDEPENDENT_AUDIT_REPORT.md` flagged `validateProjectDocument` scanning every `indexed8` byte on mutation | Still true at `packages/document/src/validation.ts:299-307`; needs dirty-buffer / structural split before scaling canvas sizes & animation lengths |

---

## 3. Binding Decision (`DEC-01`..`DEC-15`) Compliance Gaps

- **`DEC-01` (Package Boundary):** Core editor/tool/history/export logic inside `apps/studio-web/src/editor/` should be documented as intentionally deferred extraction or refactored per roadmap, because `SYSTEM_ARCHITECTURE.md` currently misrepresents workspace layout.
- **`DEC-02` (`RGBA8`):** Engine support exists in `packages/engine/src/rgba8.ts` & `conversion.ts`, but zero UI/documentation explains why `apps/studio-web` locks editing to `indexed8` or when `RGBA8` editing lands.
- **`DEC-08` (IndexedDB + Google Drive):** Marked **Primary Product Decision** in `DECISION_LOG.md:12,52`, yet absent from `apps/studio-web` (`localStorage` 24-cap interim store in `persistence.ts:181,205,261` risks silent data loss).
- **`DEC-10` (Sampling Source):** Partially implemented on Color Bucket & Magic Wand (`Current` vs `All Layers`); missing drag-assigned `Sampling Layer` and Eyedropper source selector (`Current` vs `Composite`).
- **`DEC-12` (44 CSS px Touch Targets):** Needs formal viewport audit documentation for compact rail/popover controls (`mini-button`, `context-btn`, 8px `.dock-height-handle` in `styles.css:2621,3086-3099`).

---

## 4. Ambiguities & Missing Details in the Pixquare Reference Corpus

The scraped documentation under `/pixquare-reference/pixquare-knowledge-base/documentation/` leaves several exact implementation parameters unspecified (requiring explicit design choices in `P0`–`P2` specs):
1. **Isometric & Perspective Snap Exact Geometry (`settings/drawing.md:174`, `guide-line.md:99-103`):** Reference states touches snap to guide-line corners/grid with guide lines taking priority over canvas grid, but does not specify snap radius in screen vs pixel space, or tie-breaking priority between Isometric edges vs intersections and multi-vanishing-point Perspective intersections.
2. **Line Curve Tap-Zone & 1-CP Finish on Mouse/Desktop (`tools/line.md:111-117`):** Reference defines finger double-tap / tap-same-point on iPadOS; desktop web requires explicit `double-click` / `Enter` / handle drag UX conventions.
3. **Color Bucket Indexed Tolerance Metric (`tools/color-bucket.md:120`):** Reference notes Indexed tolerance compares *"indices in the palette"* rather than Euclidean RGB distance — PXLB currently compares RGB color distance across both modes.
4. **Binary Specs vs Behavior (`binary-specs/`):** `.px`, `.pxts`, `.pxbr`, `.pxpc`, `.pxtl`, and JSON theme schemas are documented structurally, while exact runtime interpolation defaults (e.g., Pressure curve default bezier, Blur 3×3 kernel weights) are visual/empirical in Pixquare iOS.
