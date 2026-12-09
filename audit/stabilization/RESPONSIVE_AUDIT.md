# PXLB Studio — Responsive, Touch & Accessibility Audit

**Audit Date:** 2026-12-09  
**Primary Sources Inspected:**
- `apps/studio-web/src/editor/hooks/useWorkspaceMode.ts`
- `apps/studio-web/src/editor/components/mobile/MobileTopBar.tsx`
- `apps/studio-web/src/editor/components/mobile/MobileToolStrip.tsx`
- `apps/studio-web/src/editor/components/mobile/MobileBottomDock.tsx`
- `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx`
- `apps/studio-web/src/editor/components/workspace/SelectionOptionsBar.tsx`
- `apps/studio-web/src/styles.css` (mobile, landscape, tablet, and HUD responsive breakpoints)
- **Playwright & Live Chromium Viewport Sweep:** 6 viewports (`1280×800`, `768×1024`, `390×844`, `375×667`, `320×568`, `844×390`), `adaptive-desktop-mobile-workspace.spec.ts`, `barless-floating-ui.spec.ts`, `adaptive-workspace-panels.spec.ts`, `compact-workspace.spec.ts`, and `editor.spec.ts`.

---

## 1. Multi-Viewport Quantitative Audit Matrix

Every row below reflects live Playwright/Chromium DOM measurements against rendered PXLB Studio workspaces (`hasTouch` and viewport geometry explicitly configured).

| Viewport Profile | Layout Mode | Horizontal Doc Overflow (`scrollWidth > innerWidth`) | Right-Edge Clipped Controls | Controls `< 44×44px` | Toolstrip Overlap (`...` vs `1px`) | Screenshot / Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`1280×800` Desktop** (`hasTouch: false`) | `.workspace-desktop` | `false` | `0` clipped outside root; `Select` sliced inside `.timeline-toolbar`, `PALETTE` -> `PALE...` | `112 / 112` (expected desktop 24–28px density) | N/A | `screenshots/desktop-1280-baseline.png` | **VERIFIED** (`BUG-UI-003`) |
| **`768×1024` Tablet Portrait** (`hasTouch: true, isMobile: false`) | `.workspace-tablet` | `false` | **`color-picker-toggle`** (`left: 753.8, right: 781.8`), **`layer-blend-select`** (`left: 686, right: 777`), **`prev-frame`** (`left: 757, right: 791`) + Lighting/FX/More clipped | **`97 / 97`** (`24×24px` to `34×34px` despite `hasTouch: true`) | N/A | `screenshots/tablet-768-workspace.png` | **VERIFIED** (`BUG-RS-004`, `BUG-RS-005`) |
| **`390×844` Mobile Portrait** (`hasTouch: true, isMobile: true`) | `.workspace-mobile` | `false` | Selection bar overflows (`scrollWidth: 1111px` vs `374px`), slicing `Wand` (`Wa`) + 9 ops | **`1 / 20`** (`editor-mode-trigger` = `34×36px`) | **`2px`** overlap (`...` vs `1px`) | `screenshots/mobile-390-workspace.png`, `screenshots/mobile-390-selection-bar.png` | **VERIFIED** (`BUG-RS-001`, `BUG-RS-002`, `BUG-TL-002`) |
| **`375×667` Mobile Compact** (`hasTouch: true, isMobile: true`) | `.workspace-mobile` | `false` | Selection bar clipped identically; primary strip right-most slots pushed into overflow container | **`1 / 20`** (`editor-mode-trigger` = `34×36px`) | **`17px`** overlap (`...` vs `1px`) | Live Chromium DOM sweep | **VERIFIED** (`BUG-RS-001`, `BUG-RS-002`) |
| **`320×568` Ultra-Compact** (`hasTouch: true, isMobile: true`) | `.workspace-mobile` | `false` | Title truncates to `U...`, 5th tool clipped, bottom dock `Frames` truncates to `Fram...` | **`1 / 20`** (`editor-mode-trigger` = `34×36px`) | **`72px`** overlap (`...` vs `1px`) | `screenshots/mobile-320-workspace.png` | **VERIFIED** (`BUG-RS-001`, `BUG-RS-002`) |
| **`844×390` Mobile Landscape** (`hasTouch: true, isMobile: true`) | `.workspace-mobile` | `false` | `.mobile-toolstrip-controls` (`1px` quick-size + Color Swatch) pushed completely off-screen/under bottom dock | **`1`** (`editor-mode-trigger` = `34×36px`) | **`44px`** vertical/strip overlap metric (`toolstripOverlapX: 44`) | `screenshots/mobile-landscape-844-workspace.png` | **VERIFIED** (`BUG-RS-003`) |

---

## 2. Interaction, Input Modality & Accessibility Coverage

| Capability Area | Verification Scope | Observed Behavior | Evidence Status |
| :--- | :--- | :--- | :--- |
| **Desktop Mouse Interactions** | Brush, pan (`Space`/Middle mouse), wheel zoom, marquee drag, floating panel dragging | Pointer stroke & zoom pass (`editor.spec.ts` drag/wheel/brush tests); floating panels drag/clamp cleanly inside viewport. | **VERIFIED** |
| **Mobile Touch Gestures** | Single-finger draw, two-finger pinch/pan (`mobile-canvas-gesture-lock`), toolstrip tap (`touch basics` in `editor.spec.ts`) | Single-finger draw and mobile toolstrip selection pass (`touch basics` 19/19 pass); touch target sizing fails exclusively on `editor-mode-trigger` (`34×36px`) on portrait mobile (`BUG-RS-001`), and vertical strip pushes controls off-screen in landscape (`BUG-RS-003`). | **VERIFIED** |
| **Tablet Touch Ergonomics** | `768×1024` (`hasTouch: true, isMobile: false`) | Workspace enters `.workspace-tablet` using desktop HUD layout density (`24–34px` hit areas across all 97 visible controls, `BUG-RS-005`) while clipping right-hand top HUD & bottom dock controls (`BUG-RS-004`). | **VERIFIED** |
| **Keyboard Input Guard** | Single-key tool shortcuts (`B`, `E`, `L`, `Space`) when focus is inside `<input>` (`Untitled` document name) | Typing `"bela"` into document name updates input value (`"Untitledbela"`) without changing active tool (`panStillActive: true`). | **VERIFIED** |
| **Modal & Tablist Keyboard Nav** | `StudioModal` Escape key close, `handleTablistKeyDown` Left/Right/Home/End keys across tabs | Escape closes dialogs and restores focus flow cleanly; `Settings` and `ExportModal` tablists support arrow-key navigation. | **PARTIALLY VERIFIED** *(tested via code inspection + `SettingsModal`/`ExportModal` specs; exhaustive tab-stop order & screen-reader ARIA audit across all sub-drawers remains incomplete)* |
| **Theme & Color Contrast (WCAG)** | Dark (`retro-dark`, `dark-citrus`) vs Light (`pixquare-classic`) input fields and `<select>` dropdowns | Light theme inputs fail WCAG AA (`1.99:1` name input, `4.36:1` numeric input — `BUG-UI-002`); `<select>` chevron hardcodes `#8f98a6` (`BUG-UI-006`). | **VERIFIED** |
| **Focus Visibility & Screen Reader Labels** | `:focus-visible` outlines, `aria-label` / `title` on icon-only controls | Tool buttons carry descriptive `title`/`aria-label` attributes; exhaustive screen-reader announcement testing (NVDA/VoiceOver live regions) not performed in headless Chromium. | **UNVERIFIED** |

---

## 3. Detailed Responsive Defect Records

### BUG-RS-001 — Mobile `editor-mode-trigger` (`2D` / `Tilemap` / `3D`) Fails 44×44px Touch Target Minimum
- **Affected Component / File:** `apps/studio-web/src/styles.css:573-577`, `apps/studio-web/src/editor/components/mobile/MobileTopBar.tsx:292`
- **Reproduction Steps:**
  1. Open `/editor` at `390×844` (or `375×667`, `320×568`, `844×390`).
  2. Measure `getBoundingClientRect()` on `[data-testid="editor-mode-trigger"]`.
- **Expected Behavior:** Touch target measures at least `44×44px` on all `.workspace-mobile` layouts (matching the other 19 mobile HUD controls).
- **Actual Behavior:** Button measures **`34×36px`** across all mobile viewports (`adaptive-desktop-mobile-workspace.spec.ts` & `barless-floating-ui.spec.ts` failures + live sweep `screenshots/mobile-390-workspace.png`).
- **Severity:** High
- **Root Cause:** `.workspace.workspace-mobile .editor-mode-trigger` (`styles.css:573-577`) explicitly sets `min-height: 36px` and omits `min-width: 44px`, overriding global mobile hit-target rules.
- **Proposed Solution:** Set `min-width: 44px; min-height: 44px;` on `.workspace.workspace-mobile .editor-mode-trigger` and adjust `.mobile-doc-title` flex-shrink space to compensate at `320px`.
- **Regression Risks:** Verify `320×568` top bar still fits `menu`, `undo`, `redo`, `editor-mode-trigger`, `sync`, and `zoom` without overflowing `320px`.
- **Verification Method:** Re-run `adaptive-desktop-mobile-workspace.spec.ts` and `barless-floating-ui.spec.ts` + assert `under44Count === 0` on mobile viewports.
- **Evidence Status:** **VERIFIED**

---

### BUG-RS-002 — Mobile Toolstrip Overflow Button (`...`) Overlaps `1px` Quick-Size Button
- **Affected Component / File:** `apps/studio-web/src/styles.css:12774-12815`, `apps/studio-web/src/editor/components/mobile/MobileToolStrip.tsx`
- **Reproduction Steps:**
  1. Open `/editor` at `390×844`, `375×667`, or `320×568` (`hasTouch: true, isMobile: true`).
  2. Inspect bounding boxes of `[data-testid="mobile-tools-overflow"]` and `[data-testid="mobile-quick-size-btn"]`.
- **Expected Behavior:** Primary tools, overflow (`...`), quick brush size (`1px`), and active color swatch align side-by-side with `>= 4px` gap and zero geometric overlap.
- **Actual Behavior:** Overflow button (`...`) overlaps `mobile-quick-size-btn` by **`2px` at `390px`**, **`17px` at `375px`**, and **`72px` at `320px`** (`barless-floating-ui.spec.ts` failure; `screenshots/mobile-390-workspace.png`, `screenshots/mobile-320-workspace.png`).
- **Severity:** High
- **Root Cause:** `.mobile-toolstrip-primary` places 6 `44px` buttons (`284px`) inside an `overflow-x: auto` flex container beside `116px` of right-side controls (`1px` + color swatch + padding/gap) totaling `~400px > 390px`. The overflowing 6th button clips directly behind `mobile-quick-size-btn`, causing hit-box intersection.
- **Proposed Solution:** Pin `mobile-tools-overflow` outside `.mobile-toolstrip-primary` (or reduce visible un-scrolled primary slots to 4 on `< 400px` while keeping `overflow-x: auto` exclusively on primary brushes) so `ovBtn.right <= qsBtn.left` at `320px–390px`.
- **Regression Risks:** Preserve `>= 44×44px` hit areas on every visible toolstrip control.
- **Verification Method:** Re-run `barless-floating-ui.spec.ts` + live overlap assertion `ovRect.right <= qsRect.left`.
- **Evidence Status:** **VERIFIED**

---

### BUG-RS-003 — Mobile Landscape (`844×390`) Clips `1px` Size & Color Swatch Out of Vertical Toolstrip
- **Affected Component / File:** `apps/studio-web/src/styles.css:12961-12994`
- **Reproduction Steps:**
  1. Open `/editor` at `844×390` (`hasTouch: true, isMobile: true`).
  2. Observe the left vertical `.mobile-toolstrip` rail.
- **Expected Behavior:** Active color swatch, `1px` quick-size trigger, and `...` overflow button stay visible and reachable inside the safe rail between top bar and bottom dock.
- **Actual Behavior:** Vertical `.mobile-toolstrip-primary` expands vertically past the `~276px` lane height, pushing `.mobile-toolstrip-controls` (`1px` quick-size and Color Swatch) off-screen behind `.mobile-bottom-dock` (`screenshots/mobile-landscape-844-workspace.png`; `toolstripOverlapX: 44`).
- **Severity:** High
- **Root Cause:** Landscape media query switches `.mobile-toolstrip` to `flex-direction: column` without pinning `.mobile-toolstrip-controls` (`flex-shrink: 0`) or bounding `.mobile-toolstrip-primary` with `flex: 1 1 auto; min-height: 0; overflow-y: auto; max-height: calc(100dvh - var(--mobile-top-inset) - var(--mobile-bottom-inset))`.
- **Proposed Solution:** Constrain `.mobile-toolstrip` height between top and bottom safe insets, make `.mobile-toolstrip-primary` internally vertically scrollable (`min-height: 0; overflow-y: auto`), and pin `.mobile-toolstrip-controls` (`flex-shrink: 0`) so Size + Color remain permanently visible.
- **Regression Risks:** Prevent vertical strip scroll gestures from leaking onto the underlying canvas.
- **Verification Method:** Bounding-box viewport containment check on `color-picker-toggle` and `mobile-quick-size-btn` at `844×390`.
- **Evidence Status:** **VERIFIED**

---

### BUG-RS-004 — Tablet Portrait (`768×1024`) Clips Top Color Swatch, More Tools, & Timeline Controls
- **Affected Component / File:** `apps/studio-web/src/styles.css` (tablet breakpoint), `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx`, `apps/studio-web/src/App.tsx`
- **Reproduction Steps:**
  1. Open `/editor` at `768×1024` (`hasTouch: true, isMobile: false`).
  2. Inspect right edges of `.toolbox` and bottom `.dock-row`.
- **Expected Behavior:** Color swatch, `More Tools (...)`, FX, Layer blend mode, visibility/lock, and frame navigation controls fit within `768px` or wrap cleanly without clipping off-screen.
- **Actual Behavior:** `.toolbox` clips Lighting tools, FX, More (`...`), and `color-picker-toggle` past viewport right edge (`left: 753.8, right: 781.8`); bottom `.layers-panel` clips `layer-blend-select` (`right: 777`) and `prev-frame` (`right: 791`) off-screen (`screenshots/tablet-768-workspace.png`).
- **Severity:** High
- **Root Cause:** `.workspace-tablet` uses the desktop single-row `.toolbox` (17 items) and 3-pane side-by-side bottom dock (`Gesture` + `Palette` + `Timeline & Layers`) whose minimum intrinsic widths exceed `768px`, overflowing past the right edge.
- **Proposed Solution:** Pin `color-picker-toggle` and `additional-tools` (`...`) outside the scrollable `.toolbox` cluster and reorganize the `<= 960px` bottom dock (e.g., collapsible/tabbed Gesture+Palette or 2-tier dock layout) so `clippedRight.length === 0` at `768×1024`.
- **Regression Risks:** Preserve desktop/tablet tests in `editor.spec.ts:707` and `adaptive-desktop-mobile-workspace.spec.ts`.
- **Verification Method:** Live DOM right-edge clipping sweep at `768×1024` and `1024×768` + visual screenshot verification.
- **Evidence Status:** **VERIFIED**

---

### BUG-RS-005 — Tablet (`768×1024` Touch) Uses Desktop `24–34px` Hit Targets Across All 97 Controls
- **Affected Component / File:** `apps/studio-web/src/editor/hooks/useWorkspaceMode.ts`, `apps/studio-web/src/styles.css`
- **Reproduction Steps:**
  1. Open `/editor` at `768×1024` with `hasTouch: true, isMobile: false`.
  2. Measure `getBoundingClientRect()` dimensions on all visible interactive buttons.
- **Expected Behavior:** Touch-capable tablet layout adapts interactive tool and HUD button dimensions for finger usability (`>= 40–44px` on `.workspace-tablet` coarse-pointer devices).
- **Actual Behavior:** **97 of 97** visible buttons measure `24×24px` to `34×34px` (`under44Count: 97`).
- **Severity:** Medium
- **Root Cause:** `studio-tablet` applies `min-height: 34px` only to a narrow subset of controls while inheriting desktop `28×28px` `.tool-button` and `24×24px` `.mini-button` sizing.
- **Proposed Solution:** Apply `@media (pointer: coarse)` / `.workspace-tablet` touch sizing tokens (`>= 40–44px` tool and timeline triggers) in tandem with `BUG-RS-004` HUD wrapping/collapse so enlarged controls fit comfortably at `768px`.
- **Regression Risks:** Increasing button dimensions without addressing `BUG-RS-004` first will worsen horizontal clipping.
- **Verification Method:** Pointer-coarse target sweep at `768×1024` and `820×1180`.
- **Evidence Status:** **VERIFIED**

---

### Cross-Referenced Responsive & Layout Findings

- **`BUG-TL-002` (High, VERIFIED):** At `390×844`, `SelectionOptionsBar` measures `scrollWidth: 1111px` inside a `374px` floating bar, slicing `Wand` in half (`Wa`) and hiding `Replace`, `Add`, `Sub`, `Int`, `Xor`, `Select All`, `Invert`, `Transform`, and `Deselect` off-screen (`screenshots/mobile-390-selection-bar.png`, `barless-floating-ui.spec.ts` failure).
- **`BUG-UI-003` (Medium, VERIFIED):** Even at `1280×800` desktop, `.timeline-toolbar` clips `Select` (`Selec`), `PALETTE` truncates to `PALE...`, and `TilemapWorkspace` sidebar CTAs truncate to `Import Ima...` / `From 2D (b...` (`screenshots/desktop-1280-baseline.png`, `screenshots/workspace-tilemap.png`).
- **`BUG-UI-007` (Low, VERIFIED):** Settings tab `"Storage & Backup"` clips mid-word as `"Storage & B"` inside the fixed-width Settings modal (`screenshots/theme-dark-citrus.png`).
