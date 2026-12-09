# PXLB Studio — Drawing Tools & Tool Rail Audit

**Scope:** All 15 `ToolId` tools (`model.ts`), modal/panel tools (`AdditionalToolsModal`, `EffectsPanel`, `Transform`), desktop/mobile tool rails, pointer/touch/keyboard synchronization, and undo/redo integrity.

---

## 1. Drawing Tools Verification Matrix (`ToolId` + Secondary Tools)

| Tool ID | Location | Activation / Rail Sync | Shortcut | Functional Pixel Behavior | Undo / Redo Integration | Issues / Notes | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `brush` | `TopHudBar`, `MobileToolStrip` | Yes (`aria-pressed`) | `B` | Paints 1px–32px, opacity, pixel-perfect, spray, contour, dithering, watercolor, custom brush/object | Undoes & redoes cleanly | **`BUG-ST-001`**: `strokeCount` stays `0` (`commitSurfaceDocument` drops `options`) | **VERIFIED** (`editor.spec.ts`, live) |
| `eraser` | `TopHudBar`, `MobileToolStrip` | Yes | `E` | Restores base layer Paper / clears upper layer alpha; live preview during drag | Restores pre-erase pixels on undo | Same `BUG-ST-001` stats drop | **VERIFIED** (`editor.spec.ts`, live) |
| `line` | `TopHudBar`, `MobileOverflow` | Yes | `L` | Straight line + `Shift` snap + Curve (Bezier) & Poly-line modes pass E2E | Single undo step per line/polyline | Clean (`line-curve-mode.spec.ts`, `DRW-LIN-003`) | **VERIFIED** (live + E2E) |
| `rect` (Shape) | `TopHudBar`, `MobileOverflow` | Yes (reflects rect/ellipse icon) | `R` | Rect, Ellipse, Polygon, Rounded corners, Move/Rotate drag modifiers pass | Undoes & redoes cleanly | Clean (`DRW-SHP-003`, `DRW-SHP-007`, live) | **VERIFIED** (live + E2E) |
| `selection` | `TopHudBar`, `MobileToolStrip` | Yes | `S` | Box, Ellipse, Lasso, Polygon, Wand + Replace/Add/Sub/Int/Xor + Transform | Selection ops & Transform undo cleanly | **`BUG-TL-002`**: Mobile bar clips `Wand` + 9 actions at 390px | **VERIFIED** (`barless-floating-ui`, live) |
| `fill` | `TopHudBar`, `MobileToolStrip` | Yes | `G` | Contiguous flood fill + tolerance/fill-selected options; respects selection mask | Restores region on undo | Clean | **VERIFIED** (`editor.spec.ts`, live) |
| `eyedropper` | `TopHudBar`, `MobileToolStrip` | Yes | `I` | Samples composite color accurately; updates `activeColor` | N/A (read-only) | Clean | **VERIFIED** (`editor.spec.ts`, live) |
| `move` | `TopHudBar`, `MobileOverflow` | Yes | `M` (alt `V`) | Moves active cel or active selection mask; preserves off-canvas pixels | Moves & restores cleanly (`editor.spec.ts:777`) | Note: dragging a single pixel inside active layer worked once selection/drag threshold cleared | **VERIFIED** (`editor.spec.ts:777`) |
| `liquify` | `TopHudBar`, `MobileOverflow` | Yes (`aria-pressed`) | **None** (`BUG-TL-001`) | Push/smudge brush operates on existing painted pixels; pushes undo when modified | Restores untouched pixels if no-op or after smudge | **No default shortcut** (`BUG-TL-001`); single-pass drag smudge radius subtle at 1px | **VERIFIED** (code + live activation/undo) |
| `pan` | `TopHudBar`, `MobileOverflow` | Yes | `H` (+ `Space` hold) | Pans viewport cleanly without altering pixels (`touch` 2-finger pan also passes) | N/A (viewport) | Clean | **VERIFIED** (`editor.spec.ts`, live) |
| `light-brush` | `Lighting` popover, `MobileOverflow` | Parent trigger `.active` | **None** (`BUG-TL-001`) | Renders additive radial light glow & updates composite | Undoes & redoes cleanly | Hidden behind `tool-lighting-menu` popover; no shortcut | **VERIFIED** (live draw + undo) |
| `light-beam` | `Lighting` popover, `MobileOverflow` | Parent trigger `.active` | **None** (`BUG-TL-001`) | Renders directional beam; live drag updates | Undoes & redoes cleanly | No shortcut | **VERIFIED** (live draw + undo) |
| `light-streak` | `Lighting` popover, `MobileOverflow` | Parent trigger `.active` | **None** (`BUG-TL-001`) | Renders light streak | Undoes & redoes cleanly | No shortcut | **VERIFIED** (live draw + undo) |
| `light-trail` | `Lighting` popover, `MobileOverflow` | Parent trigger `.active` | **None** (`BUG-TL-001`) | Renders tapered light trail | Undoes & redoes cleanly | No shortcut | **VERIFIED** (live draw + undo) |
| `neon-pen` | `Lighting` popover, `MobileOverflow` | Parent trigger `.active` | **None** (`BUG-TL-001`) | Renders glowing neon core + halo | Undoes & redoes cleanly | No shortcut | **VERIFIED** (live draw + undo) |
| **Text Tool** (`AdditionalToolsModal`) | `More Tools` -> Text | Tabbed floating panel | None | Live canvas handles, drag/resize, stamp onto active cel (`text-handles.spec.ts` 5/5) | Stamp commits undo entry | **`BUG-UI-004`** badge overlaps `'P'`; **`BUG-TL-003`** panel covers canvas/Preview | **VERIFIED** (E2E + screenshot) |
| **FX Stack** (`EffectsPanel`) | `TopHudBar` FX icon, `More Tools` | Tabbed floating panel | None | Effects stack + baking + live preview | Commits effect change to undo | **`BUG-ST-004`**: Defaults to `'lighting'` tab instead of `'post'` (`+ CRT` hidden) | **VERIFIED** (`compact-controls.spec.ts`) |
| **Tilemap Tools** (`9 tools`) | `TilemapWorkspace` bar | **BROKEN CSS** (`BUG-UI-001`) | `1–9`/`B/E/G/I/S/M/H` in workspace | Brush, Terrain, Eraser, Rect, Fill, Eyedropper, Select, Move, Pan all function (`tileset-tilemap.spec.ts` 4/4) | `context: 'tilemap'` undo/redo works | **`BUG-UI-001`**: Active `.mini-button` highlight stripped by `:has(> .icon:only-child)` | **VERIFIED** (E2E + `workspace-tilemap.png`) |

---

## 2. Keyboard Shortcut & Input Guard Audit (`VERIFIED`)

- **Editable Input Guard (`useKeyboardShortcuts.ts`):** Verified live in Chromium — focusing `new-name` and typing `"bela"` does **not** trigger `B` (Brush), `E` (Eraser), `L` (Line), or `A` (Select All).
- **Default Bindings Sync (`keyboardShortcuts.ts:159-194`):**
  - Bound tools (9): `B` Brush, `E` Eraser, `L` Line, `R` Shape, `S` Selection, `G` Fill, `I` Eyedropper, `M` (alt `V`) Move, `H` Hand/Pan.
  - **Missing from `ShortcutActionId` (6):** `liquify`, `light-brush`, `light-beam`, `light-streak`, `light-trail`, `neon-pen` (`BUG-TL-001`).
  - Rebinding, conflict resolution, reload persistence, and reset-to-defaults pass `INP-QAK-013` and `INP-QAK-014` in `editor.spec.ts`.

---

## 3. Desktop & Mobile Tool Rail Synchronization Audit

### 3.1 Desktop Tool Navigation (`TopHudBar`, `LeftSliderRail`, `ContextActionRail`)
- **Ordering & Grouping:** Clean logical order (`move`, `brush`, `eraser`, `line`, `rect`, `selection`, `fill`, `eyedropper`, `liquify`, `pan`, `[lighting group]`, `[FX]`, `|` divider, `[More ...]`, `[Color]`).
- **Slider Rail & Context Action Rail:** Brush Size (`1–32px`), Opacity (`0–100%`), Shape/Brush/Symmetry/Shading/Dithering/Line/Eraser toggles synchronize cleanly with active tool (`stabilizer-rail.spec.ts` 5/5 pass, `M2.1` opacity slider pass).
- **Regression at Tablet (`768px`):** Desktop `.toolbox` uses `overflow-x: auto` with hidden scrollbar, pushing Lighting menu, FX, More (`...`), and the Active Color swatch off the right edge (`BUG-RS-004`, `screenshots/tablet-768-workspace.png`).

### 3.2 Mobile Tool Navigation (`MobileToolStrip`, `MobileContextualDock`)
- **Primary Strip:** Shows 5 primary tools (`brush`, `eraser`, `fill`, `eyedropper`, `selection`) + Overflow (`...`, displaying active secondary icon) + Quick Size (`1px`) + Color Swatch (`44×44px`).
- **Critical Responsive Defects:**
  - `MobileToolStrip` primary + controls overflow `390px`, `375px`, and `320px` widths, causing `...` to visually overlap `1px` by `2px–72px` (`BUG-RS-002`).
  - Landscape (`844×390`) vertical `.mobile-toolstrip` pushes `1px` and Color Swatch off the bottom behind `.mobile-bottom-dock` (`BUG-RS-003`).
  - `SelectionOptionsBar` clips `Wand` + 9 action controls at `390px` (`BUG-TL-002`).
  - `MobileTopBar`'s `EditorModeSwitch` (`editor-mode-trigger`) is only `34×36px` (`BUG-RS-001`).

---

## 4. Workspace Integrity & State Transitions (`VERIFIED`)

| Transition Tested | Result | Findings |
| :--- | :--- | :--- |
| `2D (selection + 2 frames + paint)` -> `Tilemap` -> `2D` | **PASS** | Active selection box (`selCountBefore: 1 -> selCountAfter: 1`), pixel buffers, and frames are preserved cleanly across workspace transitions. |
| `2D` -> `3D` (`vol-enable-gate` confirm) -> `2D` | **PASS (with caveats)** | Classic 2D isolation preserved; `"volumeKept"` toast shown returning to 2D. **Caveat (`BUG-3D-001`)**: Creating a *new* 2D project while `activeView === '3d'` leaves `activeView: '3d'` and traps the UI behind `vol-enable-gate`. |
| Undo / Redo Context Isolation (`2d` vs `tilemap` vs `3d`) | **PASS (with caveat)** | Edits in `tilemap` (`context: 'tilemap'`) and `3d` (`context: '3d'`) maintain isolated undo stacks (`canUndo(history, activeHistoryContext)`). **Caveat (`BUG-3D-002`)**: Initial 3D confirmation bypasses undo history via direct `setHistory`. |
| Classic `TIL-ORG-001` Tile Brush Palette Reload | **FAIL** (`BUG-WS-001`) | Reloading and clicking `additional-tools` no longer shows `Tile Brush Palette` in `More Tools` due to IA consolidation gating. |
