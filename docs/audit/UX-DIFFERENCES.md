# Studio PXLB — Intentional UX & Architectural Differences

> **Purpose:** Separate **intentional PXLB design decisions and web-native adaptations** from genuine bugs so engineering does not accidentally regress deliberate behavior (`DEC-01`–`DEC-15`, `.pxlb` V1–V4 compatibility, or desktop/browser ergonomics).

---

## 1. Base Layer ("Paper") Legacy Compatibility (`paper-index-0`) vs Pixquare Uniform Layer Stack
- **Pixquare (`regular-layers-operations.md`):** Uniform layer stack where every regular layer supports delete, reorder, group, rename, clipping masks, alpha lock, and FX equally.
- **PXLB Choice (`EXISTING_STUDIO_AUDIT.md:57,108,180`, `M2_0_EDITOR.md:17,30,39`, `DEC-03`):** `rootLayerIds[0]` is a protected bottom raster layer (`PAPER_INDEX_0`, where palette index `0` paints opaque `#ffffff` paper rather than alpha `0`), while upper layers use `EMPTY_INDEX_0`.
- **Rationale:** Preserves backward pixel semantics and export output for PXLB Studio V1–V4 files. Moving `rootLayerIds[0]` above upper layers would occlude artwork behind opaque paper.
- **Boundary / Rule:** Keep `isBaseLayer` structural protections unless `DEC-03` introduces an explicit migration toggle; only fix the `toggleLayerAlphaLock` UI guard mismatch (`App.tsx:3308` vs `App.tsx:1544`).

## 2. Pixel-Art 2:1 Perfect Angles (`0°/26.6°/45°/63.4°/90°`) vs Geometric `0°/30°/45°/60°/90°`
- **Pixquare (`tools/line.md:110`):** Perfect Angle snaps to exact geometric multiples `0°, 30°, 45°, 60°, 90°...`
- **PXLB Choice (`pixquareTools.ts:1281-1282`, `App.tsx:5441`):** `snapPointToPixelAngle` snaps to `[0, atan2(1, 2), π/4, atan2(2, 1), π/2]` (`0°, 26.565°, 45°, 63.435°, 90°`).
- **Rationale:** Standard 2:1 integer step slope produces clean, stair-step-uniform pixel-art isometric lines (`2px horizontal : 1px vertical`), avoiding the uneven 1-2-2-1 dither jitter of true `30°` (`tan(30°) ≈ 0.577`) on pixel grids.
- **Boundary / Rule:** Preserve 2:1 pixel-art snapping as PXLB's default behavior (optionally expose a secondary `Geometric 30°/60°` toggle only as a P3 enhancement, never replacing 2:1).

## 3. Palette Cap at 256 Colors (`DEC-06`) vs Pixquare 254 Colors
- **Pixquare (`misc/color-modes.md`):** Reserves 2 slots / caps Indexed palettes at 254 entries.
- **PXLB Choice (`DEC-06`, `packages/document/src/constants.ts`):** Maintains **256** palette entries (`0` reserved for paper/transparent, `1..255` usable).
- **Rationale:** Preserves exact `.pxlb` V1–V4 palette capacity and 8-bit index alignment.

## 4. Single Active Color Default (`DEC-15`) vs Dual FG/BG Swatch
- **Pixquare / Aseprite:** Emphasizes dual FG/BG color workflow in several tools.
- **PXLB Choice (`DEC-15`, `DECISION_LOG.md:89-91`):** Single active color remains the primary workspace default; secondary color (`secondaryColor`) is available cleanly for Gradient Bucket fills and ramps without cluttering the main HUD.

## 5. Offline-First Web Persistence (`DEC-08`) vs iPad Files / iCloud Drive
- **Pixquare (`gallery/storage-location.md`):** Native iPadOS app storing `.px` files in local Files app / iCloud Drive folders.
- **PXLB Choice (`DEC-08`, `DECISION_LOG.md:52-66`):** Web architecture mandates IndexedDB local working storage + user-owned Google Drive (`drive.file` scope) persistent project storage + Supabase auth/community metadata, with non-destructive conflict resolution (`keepLocal`, `useRemote`, `branch`, `recover`). *(Note: current code only implements a `localStorage` interim cache — see `CRITICAL-GAPS.md`.)*

## 6. Combined Bottom Timeline/Layer Dock vs Dockable Split Panels
- **Pixquare (`settings/general.md`, `interface.md`):** Lets iPad users dock Timeline/Layers to Left, Right, or Bottom and show a Layers-only panel.
- **PXLB Choice (`TimelinePanel.tsx:833-893`, `App.tsx`):** Fixed bottom dock combining layer hierarchy (left column) and frame/cel grid (right column) optimized for wide desktop/tablet web viewports, paired with `prefs.leftHanded` mirroring (`SettingsModal.tsx:441-448`) and a clean HUD top/side rail.

## 7. Web Input Priority (`Mouse + Keyboard + Optional Touch`) vs Apple Pencil iPadOS
- **Pixquare (`gestures-and-quick-actions.md`, `tools/line.md`):** Relies heavily on iPadOS Pencil-vs-Finger differentiation (`Only draw with pencil`), Pencil hover/squeeze/double-tap, and 2/3-finger canvas gestures.
- **PXLB Choice (`DEC-09`, `App.tsx:1268-1390`, `2130-2300`):** Treats desktop keyboard shortcuts (`B/E/L/R/S/G/I/M/H/Q/Tab/Ctrl+Z`) and wheel zoom + Space pan as first-class alongside pointer-events touch gestures, `Q` radial Quick Menu, and `HandyJoystick`.

## 8. `HandyJoystick` 4-Way Pixel Nudge D-Pad
- **Pixquare (`handy-joystick.md`):** 6 user-customizable modifier/action buttons with `Reset after` hold-revert.
- **PXLB Choice (`HandyJoystick.tsx:99-141`):** Adds a 4-way **1-px Selection/Cel Nudge D-pad** + center Fit View alongside 6 quick action buttons (`undo`, `redo`, `eyedropper`, `eraser`, `flip-h`, `fit-view`), ideal for browser/mouse/touch fine pixel nudging without arrow keys. *(Missing customization & `Reset after` are documented separately as `PARTIAL PARITY` gaps.)*

## 9. `SettingsModal` 5th `Features` Tab & Web-Adapted Chrome
- **Pixquare (`settings/overview.md`):** 4 core settings sections (`General`, `Canvas`, `Drawing`, `Animation`) with Features toggles grouped separately.
- **PXLB Choice (`SettingsModal.tsx:8, 99-455`):** Mirrors all 4 core tabs cleanly and adds a dedicated 5th `Features` tab for toggling optional floating windows (`Preview`, `Symmetry`, `Reference`, `Handy Joystick`, `Palette`) in one place.
