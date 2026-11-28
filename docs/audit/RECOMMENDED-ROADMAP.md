# Studio PXLB — Recommended Remediation & Parity Roadmap

> **Prioritization Framework:** Ordered strictly from reconciled `FEATURE-PARITY-MATRIX.md` & `CRITICAL-GAPS.md` findings and `DEC-01`–`DEC-15` constraints. Zero source code has been altered during this audit.

---

## Priority Tiers

- **P0:** Confirmed `INCORRECT` runtime defects, dead/fake UI controls, state corruption risks, and silent data-loss hazards.
- **P1:** Major workflow discrepancies, architectural `DEC` violations (`DEC-08`, `DEC-02`, `DEC-10`, `DEC-12`), and high-leverage core tool gaps.
- **P2:** Missing/incomplete secondary capabilities (layer hierarchy depth, FX/masks, stylus curves, palette/export formats).
- **P3:** Minor refinements, polish, and ecosystem extensions.

---

## P0 — Confirmed Defects & Data Integrity Fixes (Immediate Sprint)

| ID | Matrix / Ref | Work Item | Key Files | Dependencies | Regression Risk & Mitigation |
|---|---|---|---|---|---|
| **P0-1** | Row 92 & Row 82 | Fix `LayerPropertiesModal` stale `editingName`/`nameDraft` state across layer switches/close; guard `toggleLayerAlphaLock` on `isBaseLayer` | `LayerDialogs.tsx:371-374`, `TimelinePanel.tsx:1909-1925`, `App.tsx:3308-3316` | None | Low; add Vitest + Playwright modal reopen/switch test |
| **P0-2** | Row 101 | Replace fake toast-only `Dedupe` & `Clean Empty` handlers with real tilemap cel cleanup/canonicalization (or disable cleanly until P1-4 explicit tileset store lands) | `TilesetPanel.tsx:170-175`, `App.tsx:6681-6682`, `tileset.ts` | Coordinate with P0-3 / P1-4 | Medium (must push single undoable snapshot & verify composite invariance) |
| **P0-3** | Row 102 | Wire `syncMatchingTilemapCells` into tilemap brush/line/shape/bucket `continueStroke` & `finishStroke`, generalizing from single `originPoint` to all dirty tile cells touched in stroke | `model.ts:3893-3937`, `App.tsx:1545-2060`, `TilesetPanel.tsx:151-160` | None | Medium (multi-tile drag across boundaries can miss cells unless dirty-tile set is tracked from `baseWorking`) |
| **P0-4** | Row 128 | Wire `PreviewWindow` `syncCenter` prop to main canvas `pan`/`zoom`/`viewportSize`, plus independent preview pan when `zoomScale > 1` and Sync is OFF | `FloatingPanels.tsx:38-219`, `App.tsx:5335-5345` | None | Low (keep click-to-focus main canvas working when Sync is ON or OFF) |
| **P0-5** | Row 41 | Implement true interactive 2-stage Bezier Curve state machine for Line tool (baseline drag → draggable `c1`/`c2` handles + 1-CP double-click/`Enter` finish) | `App.tsx:1786-1802,5449-5460`, `pixquareTools.ts:1301-1329` | Overlay handle renderer | Medium (ensure `StrokeCompositor` preview updates smoothly without premature history push; `Escape` aborts cleanly) |
| **P0-6** | Row 57 | Implement genuine circular hue ring + inner SV triangle/square renderer & hit-testing for `ColorPickerModal` `WHEEL` tab | `ColorPickerModal.tsx:70-92,194-283` | None | Low (preserve `Match`, Hex, Compact sticky mode) |
| **P0-7** | Rows 110 & 111 | Extend `snapPointWithGuides` into `snapPointToActiveGuides` supporting `doc.guides` (top priority), `customGrid`, `isometricGrid`, and `perspectiveGuides` rays on `pointerDown` & `pointerMove` | `App.tsx:1722-1731,1789,1825,6547-6567`, `render.ts:167-248` | Persist grid configs cleanly | Medium (avoid unintended snapping when Snap toggle is OFF; keep 2:1 pixel angle compatibility) |
| **P0-8** | Row 126 (`DEC-08` interim) + perf | Surface `localStorage` `QuotaExceededError` warnings instead of silent catch in `persistence.ts:156` (no silent overwrite/drop), and optimize `validation.ts:299-307` dirty-cel scanning | `persistence.ts:153-264`, `packages/document/src/validation.ts:299-307` | Precursor to P1-1 | Medium (verify all 41+ validation & persistence unit tests stay green) |

---

## P1 — Major Workflow & `DEC` Architecture Gaps

| ID | Matrix / Ref | Work Item | Key Files | Dependencies | Regression Risk |
|---|---|---|---|---|---|
| **P1-1** | Row 126 (`DEC-08`) | Implement `WorkingStorageAdapter` (IndexedDB unlimited working gallery + recovery journal) and `ProjectStorageAdapter` (Google Drive `drive.file` sync + conflict modal `keepLocal`/`useRemote`/`branch`/`recover`) | `persistence.ts`, new `storage/` & `integrations/` modules | P0-8 | High (requires Playwright adapter tests + strict boundary checks so engine stays OAuth-free) |
| **P1-2** | Row 52 | Implement Interactive Canvas Transform Handles (corner/edge resize, free rotation w/ RotSprite, skew, perspective) on `.selection-marquee` with live preview & explicit resolution prompt (`DEC-11`) | `App.tsx:5181-5209`, `pixquareTools.ts` | None | High (off-canvas preservation + undo state must match move semantics) |
| **P1-3** | Rows 31, 58, 105, 107 (`DEC-02`) | Expose `RGBA8` editing mode in document creation, Indexed↔RGBA conversion modal (`conversion.ts`), **Watercolor** translucent blending (Brush/Shape/Bucket), and Alpha channel slider in `ColorPickerModal` | `App.tsx:1490`, `model.ts:2907`, `ColorPickerModal.tsx`, `SettingsModal.tsx` | `@pxlb/engine` `rgba8` + `conversion.ts` | High (affects every stroke/fill/render path; keep `indexed8` default & paper-index-0 intact) |
| **P1-4** | Rows 100, 103, 104 | Upgrade Tilemap to true `TilemapFrameContent` (`UInt16` ID matrix + `Tileset` resource), add continuous drag tile-paint, Random/In-Order placement, Move/Swap reorder, grid resize, and revisit P0-2 `Dedupe`/`Clean Empty` | `packages/document/src/types.ts:30-35`, `tileset.ts`, `TilesetPanel.tsx`, `App.tsx:2374-2463` | P0-2, P0-3 | High (document schema migration & linked cel compatibility) |
| **P1-5** | Rows 33–36, 43, 114 | Complete Drawing Parity: wire `App.tsx` to `stampBrush` `tileWrap` for `Tiled Mode` (Row 114); split Spray vs Spray-w/Opacity + intensity/deterministic seed; radial 3×3 Blur; continuous Stabilizer & Contour dither-off; Color Bucket drag-assigned **Sampling Layer** (`DEC-10`), Noise/Stripe dither, 45° snap, corner toggle | `App.tsx`, `model.ts:1747-1855,2740-2880`, `pixquareTools.ts` | P1-3 (for watercolor blur/bucket) | Medium (ensure deterministic `engineVersion` replay where applicable) |
| **P1-6** | Rows 120, 134 | Add native Pixquare `.px` binary parser/writer (`binary-specs.md`) + persistent cross-artwork clipboard (`localStorage`/IDB) with Clear & OS `navigator.clipboard` PNG paste/copy | `ExportModal.tsx`, `App.tsx:541,1085-1203`, `imageDrop.ts` | Schema parity (`UInt16` tilemap in P1-4) | Medium |
| **P1-7** | Rows 129, 130 (`DEC-12`) | Audit & enforce 44 CSS px touch targets on critical editor controls (`mini-button`, `context-btn`, timeline `.dock-height-handle`) and improve timeline expand/resize ergonomics | `styles.css:2621,3086-3099`, `TimelinePanel.tsx` | None | Low (verified visually in Playwright mobile/touch viewport tests) |

---

## P2 — Missing & Incomplete Capabilities

| ID | Matrix / Ref | Work Item | Dependencies | Regression Risk |
|---|---|---|---|---|
| **P2-1** | Row 81 | Remove `MAX_LAYER_GROUP_DEPTH = 1` cap to support nested layer groups with recursive compositor/drag-drop cycle guards | Cycle detection in `document.ts` & `TimelinePanel.tsx` | Medium |
| **P2-2** | Rows 85–91 | Add missing 4 HSL Blend Modes (`hue`, `saturation`, `color`, `luminosity`), Layer Cropping Masks, Group-as-Mask, Color/Pattern/AA Layer FX + Rasterize FX, Reference layer rotate/flip, and Magic per-property Tween curves | P1-3 (`RGBA8` recommended for blend modes & FX AA) | Medium |
| **P2-3** | Rows 46, 75, 132 | Wire `PointerEvent.pressure` + custom Pressure Curve editor for Brush size, pressure-driven Dithering, live per-stroke Auto-AA, and full multi-touch gesture parity | None | Low–Medium |
| **P2-4** | Rows 95, 97, 99 | Timeline Frame drag-to-reorder (distinguished from range select/dropboxes), per-tag `direction` (`forward/reverse/ping-pong`) & `loopCount`, Onion Skin custom forward/backward tint colors & loop wrap | None | Medium |
| **P2-5** | Rows 54, 55, 59, 63–66 | Move tool cross-layer content-boundary snap + multi-layer/multi-frame transform; Palette Anywhere 2D grid with empty gaps/multi-select, `.gpl`/`.pal`/PNG palette export, Chroma sort, and import palettes from images/`.px`/`.aseprite` | P1-2, P1-6 | Medium |
| **P2-6** | Rows 38, 73, 115, 118, 119, 121 | Custom Brush collections + Aligned/Continuous + `.pxbr`; Custom Objects library (`.pxpc`); Individual Layer PNG export; Indexed PNG export; Packed (`n×n`) sprite sheet & Unity/Godot/Aseprite JSON; `.aseprite` / `.psd` import/export | P1-6 | Low–Medium |

---

## P3 — Minor Refinements & Ecosystem Extensions

| ID | Matrix / Ref | Work Item | Notes |
|---|---|---|---|
| **P3-1** | Rows 129, 135, 137 | Dockable Left/Right/Bottom Timeline/Layers split modes, custom keyboard shortcut remapping UI, and JSON Theme + custom icon/TTF font package loader | Web-UX nice-to-have |
| **P3-2** | Rows 117, 122, 138 | APNG & MOV video export, stroke-level Timelapse (`.pxtl`) recording & video export, and URL/protocol Deep Link (`pixquare://`) handler | Browser codec & URL routing constraints apply |
| **P3-3** | Rows 42, 45, 72, 108, 109, 113, 123 | Shape polygon corner radius & mid-drag Move/Rotate HUD buttons; Handy Joystick 6-slot customization + `Reset after`; Reference floating minimize & long-press-drag sample; Symmetry diagonal/preset ergonomics; Legacy `.pxlb` V1–V4 adapter (`M1.4`) | Low regression risk |

---

## Dependency Graph & Execution Sequence

```text
P0-1 (LayerProps + AlphaLock) ──────────────────────┐
P0-4 (PreviewWindow syncCenter) ────────────────────┤
P0-5 (Line Interactive Curve) ──────────────────────┼──► Immediate Bugfix Release (No schema changes)
P0-6 (ColorPicker Wheel) ───────────────────────────┤
P0-7 (Custom Grid / Iso / Perspective Snap) ────────┤
P0-2 (Tileset Dedupe/Clean) ──► P0-3 (Tile AutoSync)┴──► P1-4 (True UInt16 Tileset + Multi-Tile Paint)
P0-8 (Quota Errors + Validation Perf) ──► P1-1 (DEC-08 IndexedDB + Google Drive)
                                          ├──► P1-6 (.px Binary + Cross-Artwork Clipboard)
                                          │         └──► P2-6 (.pxbr / .pxpc / .aseprite)
P1-3 (DEC-02 RGBA8 + Watercolor) ─────────┼──► P2-2 (HSL Blend Modes + Layer FX + Cropping Masks)
P1-2 (Canvas Transform Handles) ──────────┴──► P2-5 (Multi-Layer Move + Anywhere Palette)
```

---

## Mandatory Verification Gates (`DEC-13`)

Every milestone must pass **all three** gates before sign-off (source-grep alone is explicitly prohibited by `DEC-13`):
1. **Typecheck & Lint Gate:** Workspace `npm run build` / `tsc --noEmit` and ESLint pass cleanly.
2. **Engine & Model Unit Suite (`vitest`):** Zero failures in `packages/document`, `packages/engine`, and `apps/studio-web/src/editor/*.test.ts`, plus new deterministic unit tests for every P0/P1 math/buffer change.
3. **Real Browser E2E Suite (`playwright`):** Desktop + mobile/touch tests in `apps/studio-web/e2e/editor.spec.ts` verifying actual rendered pixels, pointer interactions, modal state resets, multi-touch/44px touch targets, undo/redo, and storage/sync failure recovery.
