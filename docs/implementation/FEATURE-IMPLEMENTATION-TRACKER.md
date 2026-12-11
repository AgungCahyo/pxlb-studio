# PXLB Studio — Feature Implementation Tracker (314 Features)

> **Protocol**: Strictly 1 feature per cycle (`IMPLEMENTATION → INTEGRATION → TESTING → DOCUMENTATION → VERIFICATION`). Only `VERIFIED` features with passing automated tests, runtime checks, and completed `docs/features/...` documentation count as finished.

## Progress Summary

| Status | Count | Share |
| --- | ---: | ---: |
| PENDING | 0 | 0.0% |
| IN_PROGRESS | 0 | 0.0% |
| BLOCKED | 0 | 0.0% |
| IMPLEMENTED | 245 | 78.0% |
| VERIFIED | 69 | 22.0% |
| **TOTAL** | **314** | **100.0%** |

## Complete 314-Feature Tracker

| Feature ID | Feature | Priority | Dependency | Status | Documentation | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| `UIW-LAY-001` | Contextual adaptive UI philosophy | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-002` | Three-tier UI element visibility lifecycle | P2 | UIW-LAY-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-003` | Floating panel drag-knob repositioning | P2 | UIW-LAY-002 | IMPLEMENTED | [FXP-UI-003](docs/features/ui/layout/FXP-UI-003-floating-multi-window.md) | `placeFloatingPanel.test.ts`, `floatingStack.test.ts`, `e2e/floating-position.spec.ts`, `e2e/floating-windows.spec.ts`, `e2e/compact-controls.spec.ts`, `e2e/tool-panels.spec.ts` |
| `UIW-LAY-004` | Floating panel corner resize handle | P2 | UIW-LAY-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-005` | Top-right main Toolbox dock | P2 | UIW-LAY-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-006` | Top-left Settings, Back, and Manual Save controls | P2 | GAL-STR-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-007` | Side Size & Opacity sliders and Undo/Redo strip | P2 | UIW-LAY-014, UIW-LAY-015, INP-QAK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-008` | Contextual action bar auto-placement | P2 | INP-ACC-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-009` | Layer panel dock position selection | P1 | UIW-LAY-002 | VERIFIED | [UIW-LAY-009](docs/features/ui/layout/UIW-LAY-009-layer-panel-dock-position.md) | `wave1.test.ts:157`, Playwright `UIW-LAY-009` (`editor.spec.ts:1032`) |
| `UIW-LAY-010` | Layer-only panel mode | P1 | UIW-LAY-009 | VERIFIED | [UIW-LAY-010](docs/features/ui/layout/UIW-LAY-010-layer-only-panel-mode.md) | `wave1.test.ts:180`, `model.test.ts:1618`, Playwright `UIW-LAY-010` (`editor.spec.ts:1227`) |
| `UIW-LAY-011` | Expanded width timeline mode | P2 | UIW-LAY-009 | VERIFIED | [UIW-LAY-011](docs/features/ui/layout/UIW-LAY-011-expanded-width-timeline-mode.md) | `wave1.test.ts:258`, Playwright `UIW-LAY-011` (`editor.spec.ts:1531`) |
| `UIW-LAY-012` | Stateful bottom panels scroll preservation | P2 | UIW-LAY-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-013` | Reset UI layout to defaults | P2 | UIW-LAY-003, UIW-LAY-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-014` | Undo/Redo toolbar buttons visibility toggle | P2 | UIW-LAY-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-015` | Opacity slider visibility toggle | P2 | UIW-LAY-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-016` | On-canvas Export button toggle & Settings fallback | P2 | FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-017` | Toast notification visibility toggle | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-LAY-018` | Contextual menu label display duration | P2 | UIW-LAY-008 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-THM-001` | Dual-entry Theme Settings access | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-THM-002` | Six Pre-built UI Theme Presets | P2 | UIW-THM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `UIW-THM-003` | In-app community theme downloader | P3 | UIW-THM-001 | VERIFIED | [UIW-THM-003](docs/features/ui/themes/UIW-THM-003-community-theme-downloader.md) | `communityThemes.test.ts`, `e2e/community-themes.spec.ts`, `e2e/landing-redesign.spec.ts` |
| `UIW-THM-004` | Custom UI color scheme editor | P2 | UIW-THM-001 | VERIFIED | [UIW-THM-004](docs/features/ui/themes/UIW-THM-004-custom-ui-color-scheme.md) | `themeColors.test.ts`, Playwright `UIW-THM-004` (`e2e/theme-colors.spec.ts`) |
| `UIW-THM-005` | Custom UI icon/image pack replacement via Files app | P2 | GAL-STR-005, UIW-THM-004 | VERIFIED | [UIW-THM-005](docs/features/ui/themes/UIW-THM-005-custom-ui-icon-pack.md) | `icons.test.ts`, Playwright `UIW-THM-005` (`e2e/icon-pack.spec.ts`) |
| `UIW-THM-006` | Custom UI font (.ttf) replacement via Files app | P2 | GAL-STR-005, UIW-THM-004 | VERIFIED | [UIW-THM-006](docs/features/ui/themes/UIW-THM-006-custom-ui-font.md) | `customFont.test.ts`, Playwright `UIW-THM-006` (`e2e/custom-font.spec.ts`) |
| `UIW-THM-007` | Community theme contribution workflow | P3 | UIW-THM-003, UIW-THM-005, UIW-THM-006 | VERIFIED | [UIW-THM-007](docs/features/ui/themes/UIW-THM-007-community-theme-contribution.md) | `communityThemes.test.ts`, Playwright `UIW-THM-007` (`e2e/community-themes.spec.ts`) |
| `UIW-LOC-001` | In-app UI language switcher | P2 | None | VERIFIED | [UIW-LOC-001](docs/features/ui/localization/UIW-LOC-001-language-switcher.md), [UIW-UX-001](docs/features/ui/localization/UIW-UX-001-localization-completeness.md) | `locale.test.ts`, `landingCopy.test.ts`, `e2e/language.spec.ts`, `e2e/landing-redesign.spec.ts` |
| `UIW-LOC-002` | In-app User Guide shortcut | P3 | None | VERIFIED | [UIW-LOC-002](docs/features/ui/localization/UIW-LOC-002-user-guide-shortcut.md) | `userGuide.test.ts`, Playwright `UIW-LOC-002` (`e2e/user-guide.spec.ts`) |
| `UIW-LOC-003` | iOS/iPadOS & Apple Silicon macOS platform support | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-001` | Two-finger pan and pinch-to-zoom canvas navigation | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-002` | Quick pinch fit-to-screen gesture | P2 | INP-GES-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-003` | Two-finger tap & hold Undo gestures | P2 | INP-GES-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-004` | Three-finger tap & hold Redo gestures | P2 | INP-GES-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-005` | Undo/redo gesture toggle & rapid-undo trigger rate | P2 | GAL-TLM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-006` | One-finger double-tap finish current tool | P2 | DRW-LIN-005, SEL-TOL-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-007` | Four-finger tap No-UI distraction-free mode | P2 | UIW-LAY-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-008` | Three-finger slide Brush Size & Opacity adjust | P2 | DRW-BRS-004, DRW-BRS-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-009` | Configurable left-swipe next frame gesture | P2 | INP-PNC-006, ANI-FRM-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-GES-010` | On-screen Gesture Pad touch substitute panel | P2 | INP-QAK-014 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-001` | Apple Pencil double-tap barrel action | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-002` | Apple Pencil Pro Squeeze quick menu (Tools & Palette modes) | P2 | INP-PNC-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-003` | Apple Pencil Pro hold-hover-release fluent selection | P2 | INP-PNC-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-004` | Only draw with Apple Pencil (palm rejection) | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-005` | One-finger Quick Layer Selection (Pencil-only sub-option) | P2 | INP-PNC-004, LYR-ORG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-006` | One-finger 4-direction Swipe Navigation (Pencil-only sub-option) | P2 | INP-PNC-004, ANI-FRM-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-007` | One-finger canvas pan (Pencil-only sub-option) | P2 | INP-PNC-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-008` | Pencil Hover drawing preview & size threshold | P2 | DRW-BRS-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-PNC-009` | Hover cursor dot for external drawing displays | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-001` | Slider Quick Tool configurable square button | P2 | UIW-LAY-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-002` | Long-press canvas Quick Color Picker (Finger/Pencil/Timing/Travel) | P2 | DRW-EYD-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-003` | Select previous tool after Eye Dropper auto-return | P2 | DRW-EYD-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-004` | Size/Opacity Slider Bookmarks (+ / - presets) | P2 | UIW-LAY-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-005` | Color Drop drag-to-fill gesture | P2 | DRW-BCK-001, CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-006` | Hold Preview button for instant 100% zoom | P2 | CNV-VPT-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-007` | Opacity 0% drawing-tool-as-eraser shortcut | P2 | UIW-LAY-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-008` | Quick zoom level popover menu | P2 | CNV-VPT-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-009` | Brush Size Board swipe popover | P2 | UIW-LAY-007, DRW-BRS-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-010` | Finger-tap Quick Shape live modifier (Pencil-only mode) | P2 | INP-PNC-004, DRW-LIN-002, DRW-SHP-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-011` | Hold-to-engage Quick Shape modifiers (per-tool toggles) | P2 | DRW-BRS-007, DRW-LIN-003, DRW-SHP-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-012` | iPadOS external Image Drag-and-Drop routing | P2 | LYR-REF-001, AUX-REF-003, FIO-IMP-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-QAK-013` | Customizable hardware keyboard shortcuts | P1 | None | VERIFIED | [INP-QAK-013](docs/features/input/quick-actions/INP-QAK-013-custom-keyboard-shortcuts.md) | `wave4.test.ts:109`, Playwright `INP-QAK-013` (`editor.spec.ts:1441`) |
| `INP-QAK-014` | Default keyboard shortcut key-binding list | P2 | INP-QAK-013 | VERIFIED | [INP-QAK-014](docs/features/input/quick-actions/INP-QAK-014-default-keyboard-shortcut-list.md) | `wave4.test.ts:210`, Playwright `INP-QAK-014` (`editor.spec.ts:1679`) |
| `INP-ACC-001` | Left-Hand Mode horizontal workspace mirroring | P2 | UIW-LAY-005, UIW-LAY-008 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `INP-ACC-002` | Handy Joystick radial quick-action menu (up to 6 slots) | P2 | None | VERIFIED | [INP-ACC-002](docs/features/input/accessibility/INP-ACC-002-handy-joystick-slots.md) | `wave1.test.ts` (`INP-ACC-002`), Playwright `INP-ACC-002` (`editor.spec.ts`) |
| `INP-ACC-003` | Handy Joystick 'Reset after' & drag repositioning | P2 | INP-ACC-002 | VERIFIED | [INP-ACC-003](docs/features/input/accessibility/INP-ACC-003-handy-joystick-reset-after.md) | `wave1.test.ts` (`INP-ACC-003`), Playwright `INP-ACC-003` (`editor.spec.ts`), `e2e/floating-windows.spec.ts` |
| `INP-ACC-004` | Finger Cursor Mode (on-screen crosshair + mouse pad) | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-VPT-001` | Floating Preview Window mirror | P1 | UIW-LAY-003, UIW-LAY-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-VPT-002` | Preview Window internal pan, zoom & expand toggle | P1 | CNV-VPT-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-VPT-003` | Tap Preview to pan main canvas & Center-Sync toggle | P1 | CNV-VPT-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-VPT-004` | Preview independent animation playback | P1 | CNV-VPT-001, ANI-FRM-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-VPT-005` | Exact x00% zoom snapping | P1 | INP-GES-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GRD-001` | 1px Pixel Grid overlay & zoom threshold | P1 | None | VERIFIED | [CNV-GRD](docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md), [UNIFIED_GRID_SYSTEM.md](docs/architecture/UNIFIED_GRID_SYSTEM.md) | `gridEngine.test.ts`, Playwright `e2e/unified-grid.spec.ts` |
| `CNV-GRD-002` | Per-file checkerboard Canvas Grid customization | P1 | FIO-FMT-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GRD-003` | Canvas outer Border toggle & custom color | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GRD-004` | Rectangular Guide Line overlay | P1 | FIO-FMT-001 | VERIFIED | [CNV-GRD](docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md), [UNIFIED_GRID_SYSTEM.md](docs/architecture/UNIFIED_GRID_SYSTEM.md) | `grid.test.ts`, `gridEngine.test.ts`, Playwright `e2e/unified-grid.spec.ts` |
| `CNV-GRD-005` | Isometric Guide Line overlay | P1 | FIO-FMT-001 | VERIFIED | [CNV-GRD](docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md), [UNIFIED_GRID_SYSTEM.md](docs/architecture/UNIFIED_GRID_SYSTEM.md) | `grid.test.ts`, `gridEngine.test.ts`, Playwright `e2e/unified-grid.spec.ts` |
| `CNV-GRD-006` | Perspective Guide Line overlay (up to 3 vanishing points) | P1 | FIO-FMT-001 | VERIFIED | [CNV-GRD](docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md), [UNIFIED_GRID_SYSTEM.md](docs/architecture/UNIFIED_GRID_SYSTEM.md) | `gridEngine.test.ts`, Playwright `e2e/unified-grid.spec.ts` |
| `CNV-GRD-007` | Show Guide Lines inside Preview window toggle | P1 | CNV-VPT-001, CNV-GRD-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GRD-008` | Snap drawing to Guide Lines & Grid (priority rule) | P1 | CNV-GRD-001, CNV-GRD-004 | VERIFIED | [CNV-GRD](docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md), [UNIFIED_GRID_SYSTEM.md](docs/architecture/UNIFIED_GRID_SYSTEM.md) | `gridEngine.test.ts`, Playwright `e2e/unified-grid.spec.ts` |
| `CNV-TLD-001` | Seamless Tiled Mode preview & wrap-around painting | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-TLD-002` | Tiled mode corner visibility bitmask | P1 | CNV-TLD-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-TLD-003` | Clip Reference Layers to canvas boundaries | P1 | LYR-TYP-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GEO-001` | Canvas Resize numeric Origin X/Y & Size W/H (non-undoable) | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GEO-002` | Canvas Resize alignment presets & interactive drag handles | P1 | CNV-GEO-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GEO-003` | Canvas Resize Rescale Content & Lock Aspect Ratio toggles | P1 | CNV-GEO-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GEO-004` | Global Canvas Flip (Horizontal & Vertical) | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GEO-005` | Non-square Pixel Aspect Ratio (Pixel size X:Y) | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CNV-GEO-006` | Interactive Canvas Viewport Rotation & 90-degree snapping | P1 | INP-GES-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-001` | Regular solid Brush mode | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-002` | Spray brush mode (intensity & spray size) | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-003` | Spray with Opacity brush mode | P1 | DRW-BRS-002 | VERIFIED | [DRW-BRS-003](docs/features/drawing/brush-engine/DRW-BRS-003-spray-with-opacity.md) | `model.test.ts` + Playwright `DRW-BRS-003` |
| `DRW-BRS-004` | Brush Size & Opacity controls | P1 | UIW-LAY-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-005` | Pixel-perfect jitter elimination | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-006` | Stroke Stabilizer smoothing slider | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-007` | Watercolor continuous pigment blending | P1 | CLR-MOD-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-008` | Apple Pencil Pressure Sensitivity & custom curve | P1 | DRW-BRS-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BRS-009` | Contour Brush (lasso-fill freehand stroke) | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-DTH-001` | Dithering Brush pressure-driven pattern painting | P1 | DRW-BRS-008 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-DTH-002` | Dithering Lower/Upper density bounds & pattern presets | P1 | DRW-DTH-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-DTH-003` | Round & Square pixel stroke nibs | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-DTH-004` | Jumble pixel-scatter stroke type | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-DTH-005` | Blur (3x3 radial blur) stroke type | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-CBR-001` | Capture Custom Brush from active selection | P1 | SEL-TOL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-CBR-002` | Custom Brush Regular mode: Aligned vs Continuous spacing | P1 | DRW-CBR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-CBR-003` | Custom Brush Spray & Spray with Opacity modes | P1 | DRW-CBR-001, DRW-BRS-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-CBR-004` | Custom Brush Collections organizer | P1 | DRW-CBR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-CBR-005` | Custom Brush (.pxbr) import & export via Files app | P1 | DRW-CBR-004, GAL-STR-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-ERS-001` | Pixel Eraser with Brush-shared engine options | P1 | DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-ERS-002` | Partial Alpha Erasure (Opacity < 100%) | P1 | DRW-ERS-001, DRW-BRS-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-ERS-003` | Blur stroke type availability on Eraser | P1 | DRW-ERS-001, DRW-DTH-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-LIN-001` | Pixel-perfect Straight Line tool | P1 | DRW-BRS-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-LIN-002` | Perfect Angle isometric line snapping (0/30/45/60/90/...) | P1 | DRW-LIN-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-LIN-003` | Poly-line chaining via Hold Quick Shape | P1 | DRW-LIN-001, INP-QAK-011 | VERIFIED | [DRW-LIN-003](docs/features/drawing/line-curve/DRW-LIN-003-polyline-hold-quick-shape.md) | `wave1.test.ts:238`, `model.test.ts:1654`, Playwright `DRW-LIN-003` (`editor.spec.ts:1353`) |
| `DRW-LIN-004` | 2-Control-Point Cubic/Quadratic Curve tool | P1 | DRW-LIN-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-LIN-005` | Early 1-Control-Point Curve completion | P1 | DRW-LIN-004, INP-GES-006 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-SHP-001` | Polygon primitive generator (sides >= 3) | P1 | DRW-BRS-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-SHP-002` | Ellipse / Circle primitive generator | P1 | DRW-SHP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-SHP-003` | Polygon Corner Radius rounding | P1 | DRW-SHP-001 | VERIFIED | [DRW-SHP-003](docs/features/drawing/shapes/DRW-SHP-003-polygon-corner-radius.md) | `model.test.ts` + Playwright `DRW-SHP-003` |
| `DRW-SHP-004` | Shape Perfect Ratio 1:1 constraint | P1 | DRW-SHP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-SHP-005` | Shape Filled vs Outline-only toggle | P1 | DRW-SHP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-SHP-006` | Shape Drag Mode (Corner-corner vs Center-corner) | P1 | DRW-SHP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-SHP-007` | Live Move & Rotate while dragging Polygon | P1 | DRW-SHP-001 | VERIFIED | [DRW-SHP-007](docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md) | `model.test.ts` + Playwright `DRW-SHP-007` |
| `DRW-BCK-001` | Solid Color Flood Fill | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BCK-002` | Contiguous vs Global Flood Fill & Corner-connection config | P1 | DRW-BCK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BCK-003` | Flood Fill Tolerance (RGBA delta vs Indexed index delta) | P1 | DRW-BCK-001, CLR-MOD-001, CLR-MOD-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BCK-004` | Linear Gradient Bucket Fill with anchor drag vector | P1 | DRW-BCK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BCK-005` | Radial Gradient Bucket Fill | P1 | DRW-BCK-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BCK-006` | Gradient Fill Smooth vs Dithered (Noise / Stripe) modes & 45° snap | P1 | DRW-BCK-004, DRW-BCK-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-BCK-007` | Bucket Sampling Mode (Selected / Sampling / Visible layers) | P1 | DRW-BCK-001, LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-EYD-001` | Eye Dropper pixel sampling with zoomed loupe | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-EYD-002` | Eye Dropper 'Only selected layers' toggle | P1 | DRW-EYD-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-EYD-003` | Eye Dropper 'Palette match' nearest-swatch snap | P1 | DRW-EYD-001, CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `DRW-EYD-004` | Per-tool Tool Presets (save, switch, edit, delete) | P1 | UIW-LAY-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `SEL-TOL-001` | Rectangular Box marquee selection | P1 | None | VERIFIED | [SEL-MOV](docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md) | `selectionMove.test.ts`, `wave4.test.ts`, Playwright `e2e/selection-move-ergonomics.spec.ts`, `e2e/selection-clipboard.spec.ts` |
| `SEL-TOL-002` | Ellipse marquee selection | P1 | SEL-TOL-001 | VERIFIED | [SEL-MOV](docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md) | `selectionMove.test.ts`, Playwright `e2e/selection-move-ergonomics.spec.ts` |
| `SEL-TOL-003` | Freehand Lasso marquee selection | P1 | SEL-TOL-001 | VERIFIED | [SEL-MASK](docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md) | `model.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `SEL-TOL-004` | Polygon point-to-point marquee selection | P1 | SEL-TOL-001, INP-GES-006 | VERIFIED | [SEL-MASK](docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md) | `model.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `SEL-TOL-005` | Magic Wand selection (Contiguous, Tolerance, Sampling mode) | P1 | SEL-TOL-001, DRW-BCK-007 | VERIFIED | [SEL-MASK](docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md) | `model.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `SEL-TOL-006` | Select all non-empty layer content action | P1 | SEL-TOL-001 | VERIFIED | [SEL-MOV](docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md) | Playwright `e2e/selection-move-ergonomics.spec.ts` (`Control+a`) |
| `SEL-MOD-001` | Boolean Selection modes (Replace, Add, Subtract, Intersect, XOR) | P1 | SEL-TOL-001 | VERIFIED | [SEL-MASK](docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md) | `model.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `SEL-MOD-002` | Tap canvas to deselect active selection | P1 | SEL-TOL-001 | VERIFIED | [SEL-MOV](docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md) | Playwright `e2e/selection-move-ergonomics.spec.ts`, `e2e/selection-clipboard.spec.ts` |
| `SEL-MOD-003` | Marching ants border opacity slider | P1 | SEL-TOL-001 | VERIFIED | [SEL-MASK](docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md) | Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `SEL-CLP-001` | Copy & Cut pixel selection or entire layer content | P1 | UIW-LAY-008, SEL-TOL-001 | VERIFIED | [SEL-CLP](docs/features/selection/SEL-CLP-lossless-clipboard-and-floating-paste.md) | `wave3.test.ts`, `wave4.test.ts`, Playwright `e2e/selection-clipboard.spec.ts` |
| `SEL-CLP-002` | Paste clipboard across artworks & Paste-at-original-coord preference | P1 | SEL-CLP-001 | VERIFIED | [SEL-CLP](docs/features/selection/SEL-CLP-lossless-clipboard-and-floating-paste.md) | `wave3.test.ts`, `wave4.test.ts`, Playwright `e2e/selection-clipboard.spec.ts` |
| `SEL-CLP-003` | Clear shared pixel clipboard | P1 | SEL-CLP-001 | VERIFIED | [SEL-CLP](docs/features/selection/SEL-CLP-lossless-clipboard-and-floating-paste.md) | `wave3.test.ts`, Playwright `e2e/selection-clipboard.spec.ts` |
| `TRF-MOV-001` | Selection-scoped or auto-selected Move translation | P2 | None | VERIFIED | [SEL-MOV](docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md) | `model.test.ts:950`, `selectionMove.test.ts`, Playwright `e2e/editor.spec.ts:777`, `e2e/selection-move-ergonomics.spec.ts` |
| `TRF-MOV-002` | Multi-layer, multi-frame & Group simultaneous transform | P2 | TRF-MOV-001, LYR-ORG-001, ANI-FRM-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TRF-MOV-003` | Scaling transform mode (bounding corner/edge handles) | P2 | TRF-MOV-001 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | `pixquareTools.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `TRF-MOV-004` | Skewing (shear) transform mode | P2 | TRF-MOV-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TRF-MOV-005` | Perspective 4-corner warp transform mode | P2 | TRF-MOV-001 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | `pixquareTools.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `TRF-MOV-006` | Custom performant RotSprite pixel rotation | P2 | TRF-MOV-001 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | `pixquareTools.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `TRF-MOV-007` | Transform contextual Flip Vertically, Flip Horizontally & Clear | P2 | TRF-MOV-001, UIW-LAY-008 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `TRF-SNP-001` | Precise Move directional D-pad nudge UI | P2 | TRF-MOV-001 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | Playwright `e2e/klaster1-selection-transform.spec.ts` (`HandyJoystick`) |
| `TRF-SNP-002` | Move 90-degree rotation snapping | P2 | TRF-MOV-006 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TRF-SNP-003` | Move bounds alignment snapping against other layers | P2 | TRF-MOV-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TRF-LIQ-001` | Liquify Push displacement brush | P2 | None | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | `pixquareTools.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `TRF-LIQ-002` | Liquify Expand & Shrink radial warp modes | P2 | TRF-LIQ-001 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | `pixquareTools.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `TRF-LIQ-003` | Liquify Size, distance falloff & Intensity (0-200% Pressure) | P2 | TRF-LIQ-001 | VERIFIED | [TRF-CORE](docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md) | `pixquareTools.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `CLR-PCK-001` | Full-Size Color Picker (HSV, HSL, Wheel, RGB types) | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PCK-002` | Compact sticky floating Color Picker | P1 | CLR-PCK-001, UIW-LAY-003 | IMPLEMENTED | Pending (`docs/features/...`) | `e2e/color-picker.spec.ts`, `e2e/floating-panel-controls.spec.ts` |
| `CLR-PCK-003` | Color Picker Quick Color Selection strip (History & Sub-pickers) | P1 | CLR-PCK-001, CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PCK-004` | Hex Color Code input & numeric channel sliders | P1 | CLR-PCK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PCK-005` | Current vs Previous Color comparison swatches | P1 | CLR-PCK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PCK-006` | Color Picker Customization (... menu: Bigger box, Panel/Sliders, Alpha, Palette Match) | P1 | CLR-PCK-001, CLR-PCK-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PAL-001` | Docked/detachable Palette panel & Load/Save Palette presets | P1 | UIW-LAY-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PAL-002` | Add active color (+) & Re-tap swatch to edit | P1 | CLR-PAL-001, CLR-PCK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PAL-003` | Drag-and-drop Palette swatch reorder (with Indexed remap prompt) | P1 | CLR-PAL-001, CLR-MOD-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PAL-004` | Palette Lock/Unlock deletion protection & Clear all colors | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-PAL-005` | Indexed Palette max capacity discrepancy (254 vs 255 colors) | P1 | CLR-MOD-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-GEN-001` | Palette Gradient Generator (RGB vs HSV space & Inside/Outside hue step) | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-GEN-002` | Gradient Generator 'Ignore source colors' & slot insertion | P1 | CLR-GEN-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-GEN-003` | Shading Ramp setup, manual color add & tap-to-reverse | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-GEN-004` | Drawing tools Shading ramp-shift mode | P1 | CLR-GEN-003, DRW-BRS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-ORG-001` | Palette Sorting (8 attributes, Ascending/Descending + Indexed remap) | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-ORG-002` | Palette Color Placement: Packed vs Anywhere custom board | P1 | CLR-PAL-001 | VERIFIED | [CLR-ORG-002](docs/features/palette/CLR-ORG-002-palette-color-placement.md) | `validation.test.ts:141`, `pixquareTools.test.ts:1139`, Playwright `CLR-ORG-002` (`editor.spec.ts:2336`) |
| `CLR-ORG-003` | Palette Color Reduction slider (palette-only quantization) | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-ORG-004` | Remove unused palette colors cleanup | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-IMP-001` | Lospec palette search by slug, preview & auto-save import | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-IMP-002` | Import Palette from .px & .aseprite artwork files | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-IMP-003` | Import Palette from PNG/JPG images (Files or Photos) | P1 | CLR-IMP-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-IMP-004` | Extract Palette from Current Artwork or Active Selection | P1 | CLR-PAL-001, SEL-TOL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-MOD-001` | RGBA direct-color pixel mode | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-MOD-002` | Indexed color-table mode (live palette recoloring & layer blend/opacity) | P1 | CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `CLR-MOD-003` | Bidirectional RGBA <-> Indexed color mode converter | P1 | CLR-MOD-001, CLR-MOD-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-TYP-001` | Regular pixel raster layer type | P1 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-TYP-002` | Reference non-drawable image/GIF layer type | P1 | LYR-REF-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-TYP-003` | Tilemap grid layer type | P1 | TIL-NEW-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-TYP-004` | Magic procedural 1-frame animation layer type | P1 | LYR-MGC-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-TYP-005` | Layer Group nested folder hierarchy | P1 | LYR-ORG-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-001` | Single & Multi-layer selection (Select/Done + Select All) | P1 | UIW-LAY-008 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-002` | Create New Empty Regular Layer(s) & Duplicate Layer(s) | P1 | LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-003` | Drag-and-drop Layer & Group reordering (preserving relative order) | P1 | LYR-ORG-001, LYR-TYP-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-004` | Create Group (empty or wrapping multi-select) & Merge Group children | P1 | LYR-TYP-005, LYR-ORG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-005` | Layer Removal with safety confirmation alert | P1 | LYR-ORG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-006` | Layer Visibility toggle (single, batch & global header eye) | P1 | LYR-ORG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-007` | Layer Edit Lock toggle (cascades to Group children) | P1 | LYR-TYP-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-008` | Layer Properties dialog (Rename, Opacity slider incl. Groups, Highlight Color) | P1 | LYR-ORG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-009` | Whole-layer Copy, Cut & Paste via drag drop-boxes | P1 | SEL-CLP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-010` | Merge selected Regular layers or masked stack | P1 | LYR-ORG-001, LYR-MSK-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-ORG-011` | Layer Flash brief selection highlight | P1 | LYR-ORG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MSK-001` | Layer Alpha-Lock (contextual & quick row badge toggle) | P1 | LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MSK-002` | 16 Layer Blend Modes | P1 | LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MSK-003` | Cropping Mask (alpha-channel-only non-destructive clip) | P1 | LYR-TYP-001 | VERIFIED | [LYR-MSK-003-cropping-mask.md](../features/layers/masking/LYR-MSK-003-cropping-mask.md) | `model.test.ts` + `e2e/editor.spec.ts` (`LYR-MSK-003`) |
| `LYR-MSK-004` | Clipping Mask (RGB-visible alpha-bounded paint layer) | P1 | LYR-MSK-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-LFX-001` | Dynamic Non-Destructive Layer FX pipeline & Rasterize bake | P1 | LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-LFX-002` | Layer FX: Color Overlay (color + blend mode) | P1 | LYR-LFX-001, LYR-MSK-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-LFX-003` | Layer FX: Dynamic Outline (corners, ignored colors, alignment, watercolor) | P1 | LYR-LFX-001, FXP-GEN-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-LFX-004` | Layer FX: Dynamic Anti-Aliasing (corner sets & intensity) | P1 | LYR-LFX-001, FXP-GEN-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-LFX-005` | Layer FX: Pattern Overlay (bitmap, size, opacity, blend mode) | P1 | LYR-LFX-001, LYR-MSK-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-REF-001` | Import static image or animated GIF as Reference Layer | P1 | LYR-TYP-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-REF-002` | Rasterize Reference Layer (current frame or all frames) | P1 | LYR-REF-001, LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-REF-003` | Reset Reference Layer to 1:1 Original Size | P1 | LYR-REF-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-001` | Magic Layer base behavior (always-linked cels, static props, Frame 1 edit rule) | P1 | LYR-TYP-004, ANI-CEL-007 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-002` | Magic Parallax seamless canvas-wrapping scroll | P1 | LYR-MGC-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-003` | Magic Skewing sine-wave stripe distortion | P1 | LYR-MGC-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-004` | Magic Tween Color interpolation (HSV/HSL/RGB + tone) | P1 | LYR-MGC-001, LYR-MGC-006 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-005` | Magic Tween Motion (Displacement, Scale, Rotation) | P1 | LYR-MGC-001, LYR-MGC-006 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-006` | Magic Tween timing & 7 Easing Curves (Frame count, Auto-reverse, Loop) | P1 | LYR-MGC-004, LYR-MGC-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `LYR-MGC-007` | Magic Wave water ripple displacement | P1 | LYR-MGC-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-001` | Unified Layers × Frames Timeline grid panel | P1 | UIW-LAY-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-002` | Single, Multi-frame Select/Done, Select-All & drag-range selection | P1 | ANI-FRM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-003` | Add Empty Frame(s) after each selected frame | P1 | ANI-FRM-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-004` | Duplicate selected Frame(s) & Remove selected Frame(s) | P1 | ANI-FRM-002, UIW-LAY-008 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-005` | Frame Copy, Cut & Paste via drag drop-boxes | P1 | ANI-FRM-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-006` | Animation Playback Transport Bar (First, Prev, Play, Scrub, Next, Last) | P1 | ANI-FRM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-007` | Frame navigation looping & Manual navigation ignores tags toggles | P1 | ANI-FRM-006, ANI-TAG-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-FRM-008` | 0-based vs 1-based Frame & Tile indices toggle | P2 | ANI-FRM-001 | VERIFIED | [ANI-FRM-008](docs/features/animation/frames/ANI-FRM-008-zero-based-frame-and-tile-indices.md) | `wave1.test.ts:331`, Playwright `ANI-FRM-008` (`editor.spec.ts:1763`) |
| `ANI-TAG-001` | Per-frame Duration editing (ms, FPS calculator, drag-label) | P1 | ANI-FRM-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-TAG-002` | Frame Tagging (Name, Color & Scoped Loop Playback) | P1 | ANI-FRM-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-TAG-003` | Frame Tag Playback Direction (Forward/Backward/Ping-pong) & Loop Count | P1 | ANI-TAG-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-ONI-001` | Timeline Onion Skin quick toggle button | P1 | ANI-FRM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-ONI-002` | Onion Skin Backward/Forward frame counts & Opacity/Step falloff | P1 | ANI-ONI-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-ONI-003` | Onion Skin Per-layer filter, Loop Ends wrap & Backward/Forward Tints | P1 | ANI-ONI-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-001` | Single & Multi-cel Timeline selection | P1 | ANI-FRM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-002` | Per-cel Opacity override & reset to Layer Opacity | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-003` | Shift Cel left/right (Swapping vs Empty-gap mode) | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-004` | Per-cel Custom Z-Index layer-order override ('z' badge) | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-005` | Per-cel Custom Data text metadata attachment | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-006` | Delete Cel with left-shift compaction | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-007` | Manual Cel Linking & Unlinking (shared content buffer) | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-008` | Per-layer Auto-link on duplicate frame toggle | P1 | ANI-CEL-007, ANI-FRM-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `ANI-CEL-009` | Cel Copy, Cut & Paste via drag drop-boxes | P1 | ANI-CEL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-NEW-001` | Create Tilemap layer (existing/new Tileset or .pxts/PNG import) | P2 | LYR-TYP-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-NEW-002` | Convert selected Regular layer or Selection into Tilemap + Tileset | P2 | TIL-NEW-001, LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-NEW-003` | Convert Tilemap layer to Regular pixel layer | P2 | LYR-TYP-003, LYR-TYP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-NEW-004` | Export Tilemap tile-index layout as JSON | P2 | LYR-TYP-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-TLS-001` | 5 Tilemap painting & editing tools (Move, Brush, Eraser, Tile Bucket, Eyedropper) | P2 | LYR-TYP-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-TLS-002` | Tileset Window quick actions (New empty, Duplicate, Remove tiles, Resize) | P2 | TIL-TLS-001, UIW-LAY-004 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-TLS-003` | Multi-tile selection & Placement strategy (Random vs In-order) | P1 | TIL-TLS-001 | VERIFIED | [TIL-TLS-003](docs/features/tileset/TIL-TLS-003-multi-tile-selection-and-placement.md) | `pixquareTools.test.ts:445`, Playwright `TIL-TLS-003` (`editor.spec.ts:1832`) |
| `TIL-TLS-004` | Auto new tiles creation while drawing pixels on Tilemap | P2 | TIL-TLS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-TLS-005` | Hold Tileset button temporary tile-grid toggle & Animatable Tilemaps | P2 | LYR-TYP-003, ANI-FRM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-ORG-001` | Tileset Naming, Packed vs Anywhere layout & Tiles per row | P1 | TIL-TLS-001 | VERIFIED | [TIL-ORG-001](docs/features/tileset/TIL-ORG-001-tileset-naming-layout-and-columns.md) | `validation.test.ts:102`, `pixquareTools.test.ts:577`, Playwright `TIL-ORG-001` (`editor.spec.ts:1911`) |
| `TIL-ORG-002` | Drag-and-drop Tile Reorder (Move vs Swap modes) | P1 | TIL-ORG-001 | VERIFIED | [TIL-ORG-002](docs/features/tileset/TIL-ORG-002-drag-and-drop-tile-reorder.md) | `pixquareTools.test.ts:649`, Playwright `TIL-ORG-002` (`editor.spec.ts:1996`) |
| `TIL-ORG-003` | Remove duplicate tiles (with Tilemap index remap) & Remove empties | P2 | TIL-TLS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-ORG-004` | Custom Tile Grid appearance configuration | P2 | TIL-TLS-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `TIL-IMP-001` | Merge compatible Tilesets (same tile size) | P1 | TIL-ORG-001 | VERIFIED | [TIL-IMP-001](docs/features/tileset/TIL-IMP-001-merge-compatible-tilesets.md) | `pixquareTools.test.ts:990`, Playwright `TIL-IMP-001` (`editor.spec.ts:2269`) |
| `TIL-IMP-002` | Export Tileset (.pxts native, PNG tilesheet, or Individual PNGs) | P1 | TIL-ORG-001 | VERIFIED | [TIL-IMP-002](docs/features/tileset/TIL-IMP-002-export-tileset.md) | `pixquareTools.test.ts:710`, Playwright `TIL-IMP-002` (`editor.spec.ts:2091`) |
| `TIL-IMP-003` | Import Tileset (.pxts, PNG tilesheet, or Individual PNGs) | P1 | TIL-NEW-001 | VERIFIED | [TIL-IMP-003](docs/features/tileset/TIL-IMP-003-import-tileset.md) | `pixquareTools.test.ts:821`, Playwright `TIL-IMP-003` (`editor.spec.ts:2160`) |
| `FXP-CLR-001` | Additional Tools Hub launcher | P2 | UIW-LAY-005 | IMPLEMENTED | [FXP-UI-003](docs/features/ui/layout/FXP-UI-003-floating-multi-window.md) | `e2e/tool-panels.spec.ts`, `e2e/floating-windows.spec.ts` (multi-window Additional Tools) |
| `FXP-CLR-002` | Color Replace (Canvas batch & Live Drawing modes) | P2 | FXP-CLR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-CLR-003` | Color Adjustment (Tone-filtered HSV/RGB + Alpha sliders & Preview) | P2 | FXP-CLR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-CLR-004` | Levels Adjustment (Histogram, RGB/R/G/B/A channels, Gamma/Input/Output) | P2 | FXP-CLR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-CLR-005` | Color Helper harmony & ramp calculator | P2 | FXP-CLR-001, CLR-PCK-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-CLR-006` | Color Remap artwork to Saved Palette (with Color count & palette update) | P2 | FXP-CLR-001, CLR-PAL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-GEN-001` | Outline Generator (Color, Ignored colors, Corners, Alignment, Watercolor, Preview) | P2 | FXP-CLR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-GEN-002` | Text Tool with Built-in fonts & Direct custom font import | P2 | FXP-CLR-001 | VERIFIED | [FXP-TXT](docs/features/drawing/FXP-TXT-text-tool-fonts-preview-and-aa.md) | `textTool.test.ts`, Playwright `e2e/klaster1-selection-transform.spec.ts` |
| `FXP-GEN-003` | Text Size, Color & Zoom-synced Live Preview | P2 | FXP-GEN-002 | VERIFIED | [FXP-TXT](docs/features/drawing/FXP-TXT-text-tool-fonts-preview-and-aa.md) | `textPlacement.test.ts`, `e2e/text-preview.spec.ts`, `e2e/text-manipulation.spec.ts`, `e2e/text-handles.spec.ts` |
| `FXP-GEN-004` | Text Anti-aliasing toggle & Opacity threshold | P2 | FXP-GEN-002 | VERIFIED | [FXP-TXT](docs/features/drawing/FXP-TXT-text-tool-fonts-preview-and-aa.md) | `textTool.test.ts`, `e2e/text-preview.spec.ts`, `e2e/klaster1-selection-transform.spec.ts` |
| `FXP-GEN-005` | Anti-Aliasing (AA) Tool (Canvas & Drawing modes, custom corner masks, Intensity) | P2 | FXP-CLR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-GEN-006` | Custom Objects stamp library (Collections, Capture '+', Insert/Drag) | P2 | FXP-CLR-001, SEL-TOL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-PST-001` | Ordered non-destructive Post-Processing Stack & Pixel-independent unit scaling | P2 | FXP-CLR-001, FIO-EXP-005 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-PST-002` | Post-Processing: CRT scanline & phosphor glow filter | P2 | FXP-PST-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-PST-003` | Post-Processing: Vignette edge darkening filter | P2 | FXP-PST-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-PST-004` | Post-Processing: Bloom glow filter (Threshold, Intensity, Radius) | P2 | FXP-PST-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-PST-005` | Post-Processing: Round Pixel corner rounding (Contiguous, Background color, Intensity) | P2 | FXP-PST-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FXP-MOD-001` | Non-destructive File Modifiers & Animation Speed Multiplier (+ Apply bake) | P2 | FXP-CLR-001, ANI-TAG-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `AUX-REF-001` | Enable Reference Images floating workspace windows | P2 | UIW-LAY-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `AUX-REF-002` | Reference Image Library vs Active display & Edit mode delete | P2 | AUX-REF-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `AUX-REF-003` | Import Reference Image from Files/Photos & long-press Color Pick | P2 | AUX-REF-001, DRW-EYD-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `AUX-SYM-001` | Symmetry Tool multi-group & multi-segment mirroring system | P2 | UIW-LAY-002 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `AUX-SYM-002` | Interactive Canvas Symmetry Origin & Rotation Angle knobs (+ Reset) | P2 | AUX-SYM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `AUX-SYM-003` | Symmetry Mirror vs Rotate modes, per-group Toggle & Line Color | P2 | AUX-SYM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-BRW-001` | Artwork Gallery entry screen & 3 Preview Modes (Icon, Large Icon, List) | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-BRW-002` | Gallery Sorting (Name, Modification Date, File Size; Asc/Desc) | P2 | GAL-BRW-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-FIL-001` | Gallery Multi-Select File Operations (Rename, Copy, Duplicate, Cut, Paste, Delete) | P2 | GAL-BRW-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-FIL-002` | Gallery Export, Share .px, Reveal in Files & Artwork Info ('i') | P2 | GAL-FIL-001, FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-FIL-003` | Gallery Folder creation & Drag-and-drop Move to Folder | P1 | GAL-BRW-001 | VERIFIED | [GAL-FIL-003](docs/features/gallery/GAL-FIL-003-gallery-folders.md) | `galleryFolders.test.ts:51`, Playwright `GAL-FIL-003` (`editor.spec.ts:2430`) |
| `GAL-STR-001` | Local On-Device Storage vs Google Drive Multi-Device Sync | P2 | GAL-BRW-001 | VERIFIED | [GAL-STR-001](docs/features/gallery/GAL-STR-001-storage-location.md) | `projectSync.test.ts`, `e2e/storage-location.spec.ts` |
| `GAL-STR-002` | Auto-Save toggle (and conditional manual Save button) | P2 | UIW-LAY-006 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-STR-003` | Auto-Backup versioned snapshots & Artwork Info restore | P2 | GAL-FIL-002 | VERIFIED | [GAL-STR-003](docs/features/gallery/GAL-STR-003-auto-backup.md) | `backups.test.ts` (`GAL-STR-003`), Playwright `GAL-STR-003` (`editor.spec.ts`) |
| `GAL-STR-004` | Recently Deleted trash folder (3-day retention & recovery) | P2 | GAL-FIL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-STR-005` | iOS Files app integration for local misc directories & .px safety rule | P2 | GAL-STR-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-TLM-001` | Undo/Redo History stack, Optional Items filter & Clear History | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `GAL-TLM-002` | Per-artwork Stats tracker (Time spent, Strokes, Undos, Redos) | P1 | FIO-FMT-001 | VERIFIED | [GAL-TLM-002](docs/features/gallery/GAL-TLM-002-per-artwork-stats.md) | `validation.test.ts`, `stats.test.ts`, Playwright `GAL-TLM-002` (`editor.spec.ts:2546`) |
| `GAL-TLM-003` | Automatic Timelapse (.pxtl) recording & Clear Timelapse Storage | P1 | FIO-FMT-005 | VERIFIED | [GAL-TLM-003](docs/features/gallery/GAL-TLM-003-automatic-timelapse-recording.md) | `timelapseStorage.test.ts`, Playwright `GAL-TLM-003` (`e2e/timelapse-recording.spec.ts`) |
| `FIO-FMT-001` | Native .px Artwork binary specification (64-byte header, zlib frames & full models) | P2 | None | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-FMT-002` | Native .pxpc Custom Object binary format | P2 | FIO-FMT-001, FXP-GEN-006 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-FMT-003` | RAM-tiered Maximum Canvas Dimension limit (800×800 to 3000×3000) | P2 | FIO-IMP-001 | VERIFIED | [FIO-FMT-003](docs/features/file-format/FIO-FMT-003-max-canvas-dimension.md) | `canvasLimits.test.ts`, Playwright `FIO-FMT-003` (`editor.spec.ts`) |
| `FIO-FMT-004` | Dynamic Max Cels memory safety guard (< 10% device RAM) | P2 | FIO-FMT-003, ANI-FRM-003, LYR-ORG-002 | VERIFIED | [FIO-FMT-004](docs/features/file-format/FIO-FMT-004-cel-memory-guard.md) | `canvasLimits.test.ts`, Playwright `FIO-FMT-004` (`editor.spec.ts`) |
| `FIO-FMT-005` | Native .pxtl Timelapse streaming binary format | P1 | FIO-FMT-001 | VERIFIED | [FIO-FMT-005](docs/features/file-format/FIO-FMT-005-pxtl-timelapse.md) | `pxtl.test.ts`, Playwright `FIO-FMT-005` (`editor.spec.ts`) |
| `FIO-IMP-001` | Create New Empty Artwork modal (Name, Dimensions, Presets, Color mode, Palette) | P2 | CLR-MOD-001, FIO-FMT-003 | VERIFIED | [FIO-IMP-001](docs/features/file-format/FIO-IMP-001-create-new-artwork.md) | `numericDraft.test.ts`, `production-workflow.spec.ts` (`CreateProjectPage`), `editor.spec.ts:213` |
| `FIO-IMP-002` | Import Artwork from Photos, Files & Clipboard (.px, PNG/JPG, GIF) | P2 | GAL-BRW-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-IMP-003` | Direct native .aseprite/.ase & .psd editing vs .px conversion | P2 | FIO-IMP-002, GAL-STR-002, GAL-STR-003 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-IMP-004` | Import Sprite Sheet slicer (grid parameters -> 100ms animated frames) | P2 | ANI-FRM-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-001` | Static Raster Image Export (PNG, Indexed PNG, BMP, JPEG) | P2 | UIW-LAY-016 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-002` | PNG Individual Layers & Per-frame PNG sequence export | P2 | FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-003` | Project Interchange Export (.aseprite & .psd) | P2 | FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-004` | Sprite-Sheet Export (Rows/Cols/Packed/Custom, Paddings & JSON Metadata) | P2 | FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-005` | Export Filters (Layers, Frames), Integer Size Multiplier & Animation Direction | P2 | FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-006` | Export 'Only selected area' crop & 'Trimming' transparent edge crop | P2 | FIO-EXP-001, SEL-TOL-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-007` | Export 'Made with Pixquare' Artwork Info Footer & OS Share Sheet | P2 | FIO-EXP-001 | IMPLEMENTED | Pending (`docs/features/...`) | Existing baseline (`vitest` / `e2e`) |
| `FIO-EXP-008` | Timelapse Video Export (24fps constant + Speed multiplier) | P1 | GAL-TLM-003, FIO-EXP-005 | VERIFIED | [FIO-EXP-008](docs/features/file-format/FIO-EXP-008-timelapse-video-export.md) | `timelapseVideo.test.ts`, Playwright `FIO-EXP-008` (`e2e/timelapse-export.spec.ts`) |
| `FIO-EXP-009` | Animated Container & Video Export (GIF, APNG, MOV) | P1 | FIO-EXP-001, ANI-TAG-001 | VERIFIED | [FIO-EXP-009](docs/features/file-format/FIO-EXP-009-animated-container-export.md) | `animatedContainers.test.ts`, Playwright `FIO-EXP-009` (`e2e/animated-export.spec.ts`) |
| `FIO-ECO-001` | URL Deep Link new-file launcher (pixquare://app.pixquare.art/new-file) | P1 | FIO-IMP-001, CLR-IMP-001 | VERIFIED | [FIO-ECO-001](docs/features/file-format/FIO-ECO-001-new-file-deep-link.md) | `deepLink.test.ts`, Playwright `FIO-ECO-001` (`e2e/deep-link.spec.ts`) |
| `FIO-ECO-002` | Community Godot & Unity .px Importer plugins | P3 | FIO-FMT-001 | VERIFIED | [FIO-ECO-002](docs/features/file-format/FIO-ECO-002-godot-unity-px-importers.md) | `integrations/godot-px-importer/`, `integrations/unity-px-importer/`, `pxImporterPlugins.test.ts` |
