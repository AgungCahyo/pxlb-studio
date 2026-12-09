# PXLB Studio — Master Bug Inventory

Every defect below adheres to the mandatory 10-field audit schema and carries a strict verification status (`VERIFIED`, `PARTIALLY VERIFIED`, `UNVERIFIED`, or `BLOCKED`).

---

## Summary Index

| ID | Category | Severity | Status | Summary |
| :--- | :--- | :--- | :--- | :--- |
| BUG-ST-001 | State / Stats | High | VERIFIED | `commitSurfaceDocument` drops `options` (`countAsStroke: true`) |
| BUG-ST-002 | Modals / Export | High | VERIFIED | `ExportModal` unmounts on close, resetting tab state & breaking `.pxtl` import flow |
| BUG-ST-003 | Routing / Status | Medium | VERIFIED | Deep-link `/new-file` & `?lospec=` status overwritten by `"View reset"` |
| BUG-ST-004 | Modals / FX | Medium | VERIFIED | `EffectsPanel` defaults to `'lighting'` tab even when opened for Post FX (`+ CRT`) |
| BUG-ST-005 | Settings UI | Low | VERIFIED | `SettingsModal` custom assets toggle resets/hides font picker across reopen |
| BUG-WS-001 | Workspace IA | Medium | VERIFIED | `TIL-ORG-001` regression: `Tile Brush Palette` hidden after Tilemap IA consolidation |
| BUG-UI-001 | CSS Cascade | High | VERIFIED | `.mini-button:has(> .icon:only-child)` overrides `.mini-button.active` |
| BUG-UI-002 | Theme Contrast | High | VERIFIED | Light theme `pixquare-classic` renders near-black text on dark `--bevel-lo` inputs (`1.99:1`) |
| BUG-UI-003 | Layout / Clip | Medium | VERIFIED | Desktop `1280×800` clips Timeline `Select` (`Selec`), `PALETTE` (`PALE...`), & Tilemap CTAs |
| BUG-UI-004 | Canvas Overlay | Medium | VERIFIED | `TextPreviewOverlay` `"Preview — not stamped"` badge overlaps top-left glyph (`P`) |
| BUG-UI-005 | CSS Architecture | Medium | VERIFIED | ~40 hardcoded numeric `z-index` values bypass `--z-*` tokens |
| BUG-UI-006 | Theme Tokens | Low | VERIFIED | `<select>` chevron SVG hardcodes `#8f98a6` and text overlaps chevron in narrow selects |
| BUG-UI-007 | Dialog Clipping | Low | VERIFIED | Settings dialog tab `"Storage & Backup"` clips at `"Storage & B"` |
| BUG-TL-001 | Shortcuts | Medium | VERIFIED | 6 of 15 `ToolId` tools (`liquify` + 5 lighting tools) have no default keyboard shortcuts |
| BUG-TL-002 | Selection UX | Medium | VERIFIED | Mobile `SelectionOptionsBar` clips `Wand` + 9 selection controls off-screen at 390px |
| BUG-TL-003 | Text Tool UX | Low | VERIFIED | `TextTool` floating panel (`TEXT`) overlaps right half of canvas & Preview window at `1280×800` |
| BUG-3D-001 | 3D Workflow | High | VERIFIED | Creating new 2D project while in `3d` view triggers `vol-enable-gate` modal trap |
| BUG-3D-002 | 3D Undo | High | VERIFIED | `handleConfirmVolumetricCopy` mutates history directly (`setHistory`) without undo entry |
| BUG-3D-003 | 3D Camera Sync | Medium | VERIFIED | Camera presets (`Front`/`Back`/etc.) ignore `modelYawQuarterTurns` after `Rotate 90°` |
| BUG-3D-004 | 3D Feedback | Medium | VERIFIED | Disjoint 6-face strokes produce `0 voxels · 0 tris` while UI still reports `"In sync"` |
| BUG-3D-005 | 3D Layout Perf | Low | PARTIALLY VERIFIED | `volumetric-workflow.spec.ts` desktop test exceeds 30s timeout during multi-step flow |
| BUG-RS-001 | Mobile Target | High | VERIFIED | `editor-mode-trigger` measures `34×36px` (< 44×44px) on all mobile viewports |
| BUG-RS-002 | Mobile Overlap | High | VERIFIED | `.mobile-tools-overflow` overlaps `.mobile-quick-size-btn` (`2px` at 390px, `72px` at 320px) |
| BUG-RS-003 | Mobile Landscape | High | VERIFIED | At `844×390` landscape, `mobile-toolstrip-controls` (size + color) clip below viewport/dock |
| BUG-RS-004 | Tablet Clipping | High | VERIFIED | At `768×1024`, top `.toolbox` clips Lighting/FX/More/Color swatch & Timeline clips controls |
| BUG-RS-005 | Tablet Touch | Medium | VERIFIED | Tablet `768×1024` (`hasTouch: true`) renders all 97 controls at `24–34px` (< 44×44px) |

---

## Detailed Defect Records

### BUG-ST-001 — `commitSurfaceDocument` Drops `CommitDocumentOptions` (`countAsStroke` & `baselineDocument`)
- **Affected Component / File:** `apps/studio-web/src/App.tsx:468-492` (`commitSurfaceDocument`), `apps/studio-web/src/editor/state/useEditorHistory.ts:134-180`
- **Reproduction Steps:**
  1. Open `/editor` on a new 32×32 canvas.
  2. Draw 2 brush strokes with `#e5484d`.
  3. Open `More Tools (...)` -> `Project Properties`.
  4. Inspect `stats-stroke-count`.
- **Expected Behavior:** `stats-stroke-count` displays `"2"` and `CommitDocumentOptions` (`countAsStroke`, `baselineDocument`) propagate from stroke/overlay engines to `commitDocument`.
- **Actual Behavior:** `stats-stroke-count` displays `"0"` (verified both in Playwright E2E `GAL-TLM-002` and live Chromium audit `statsRepro: { strokeCount: "0" }`).
- **Severity:** High
- **Root Cause:** `commitSurfaceDocument` (`App.tsx:468-492`) accepts only `(next, label)` and calls `commitDocument(next, label)` (2D) or `commitDocument(..., label, { context: '3d' })` (3D), dropping the 3rd `options?: CommitDocumentOptions` parameter supplied by `useStrokeEngine.ts:1592`, `useOverlaySessions.ts:396`, and `usePointerAndGestureController.ts:1884`.
- **Proposed Solution:** Update `commitSurfaceDocument` signature to `(next, label, options?: CommitDocumentOptions)` and forward `options` on the 2D branch (`commitDocument(next, label, options)`) and merge `{ ...options, context: '3d' }` on the 3D branch (translating `baselineDocument` if applicable).
- **Regression Risks:** Must ensure 3D face edits never overwrite `context: '3d'` with `'2d'`; verify `undo`/`redo` isolation in 2D vs 3D.
- **Verification Method:** Re-run `GAL-TLM-002` in `editor.spec.ts` and assert `stats-stroke-count` increments on 2D strokes and 3D face strokes.
- **Evidence Status:** **VERIFIED** (`editor.spec.ts:2601` failure + live repro).

---

### BUG-ST-002 — `ExportModal` Unmounts on Close, Resetting Tab State and Breaking `.pxtl` Re-Open Flow
- **Affected Component / File:** `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx:793`, `apps/studio-web/src/editor/components/ExportModal.tsx:131,925-928,963`
- **Reproduction Steps:**
  1. Draw a stroke on `/editor`.
  2. Click `export-studio`, select tab `"Project .pxlb"`, click `export-pxtl-btn` (closes modal).
  3. Click `export-studio` again and inspect DOM for `data-testid="import-pxtl"`.
- **Expected Behavior:** Either `ExportModal` preserves last active tab or provides direct access/re-mount state matching `timelapse-recording.spec.ts:33` & `FIO-FMT-005`.
- **Actual Behavior:** Re-opening `ExportModal` resets `tab` to `'png'`, unmounting `import-pxtl`; both `timelapse-recording.spec.ts:33` and `editor.spec.ts:2961` (`FIO-FMT-005`) time out after 30s.
- **Severity:** High
- **Root Cause:** `SecondaryToolsModalStack.tsx:793` wraps `<ExportModal>` in `{exportModalOpen ? (<Suspense><ExportModal .../></Suspense>) : null}`. Closing the modal unmounts it and wipes `useState<'png' | ...>('png')`, whereas `export-pxtl-btn` calls `onClose()` (`ExportModal.tsx:927`).
- **Proposed Solution:** Lift `exportModalTab` state into `useToolAndWorkspaceState` / `SecondaryToolsModalStack` (default `'png'`, optionally preserved across reopen during the same document session) OR keep `<ExportModal>` mounted once opened via `open={exportModalOpen}` after lazy mount.
- **Regression Risks:** Ensure 3D tab fallback still resets `tab` to `'png'` if switching to a document/environment where `threeDAllowed === false`.
- **Verification Method:** Run `timelapse-recording.spec.ts` and `editor.spec.ts --grep FIO-FMT-005`.
- **Evidence Status:** **VERIFIED** (Both E2E specs failed identically at `import-pxtl` timeout).

---

### BUG-ST-003 — Deep-Link `/editor?new-file=1` and `?lospec=` Creation Status Overwritten by `"View reset"`
- **Affected Component / File:** `apps/studio-web/src/App.tsx` (deep-link init & initial fit/view reset status message), `apps/studio-web/e2e/deep-link.spec.ts`
- **Reproduction Steps:**
  1. Navigate to `/editor?new-file=1&w=16&h=24&mode=rgba8`.
  2. Read `[data-testid="status-message"]`.
- **Expected Behavior:** `status-message` retains `"New 16×24 RGBA document"` (or Indexed / Lospec palette import message).
- **Actual Behavior:** `status-message` reads `"View reset"` after mount (`deep-link.spec.ts` 2/5 tests failed).
- **Severity:** Medium
- **Root Cause:** Initial viewport `fitView()` / reset effect fires after the deep-link initializer sets the status text, overwriting `status-message` with `"View reset"`.
- **Proposed Solution:** Pass `{ silent: true }` (or suppress `setStatus('View reset')`) on automatic mount-time `fitView` calls while preserving user-triggered reset status updates.
- **Regression Risks:** Explicit user Fit View action (`Mod+0` or zoom fit button) must still update status/announce feedback.
- **Verification Method:** Run `apps/studio-web/e2e/deep-link.spec.ts` (all 5 tests).
- **Evidence Status:** **VERIFIED** (`deep-link.spec.ts` failed 2/5 tests).

---

### BUG-ST-004 — `EffectsPanel` Defaults to `'lighting'` Tab Even When Opened for Post-FX (`+ CRT`)
- **Affected Component / File:** `apps/studio-web/src/editor/components/EffectsPanel.tsx:216`
- **Reproduction Steps:**
  1. Click `open-effects-panel` (FX icon in top HUD) on desktop or mobile.
  2. Look for `[data-testid="fx-add-crt"]` (`+ CRT`).
- **Expected Behavior:** Post-processing effects (`+ CRT`, bloom/dither, etc.) are accessible immediately when opening Post-Processing / FX, or `compact-controls` displays expected quick actions.
- **Actual Behavior:** `EffectsPanel.tsx:216` hardcodes `useState<EffectCategory>('lighting')`, hiding `+ CRT` under the `'post'` category (`compact-controls.spec.ts` times out waiting for `+ CRT`).
- **Severity:** Medium
- **Root Cause:** Category consolidation moved `CRT` into `'post'`, while `EffectsPanel` initializes to `'lighting'` with no category prop/entry hint.
- **Proposed Solution:** Allow `AdditionalToolsModal` / `EffectsPanel` to accept an optional initial category or group common quick-add presets cleanly without hiding `'post'` presets from Post-Processing triggers.
- **Regression Risks:** Preserve user's selected category while the FX tab remains open.
- **Verification Method:** Run `apps/studio-web/e2e/compact-controls.spec.ts`.
- **Evidence Status:** **VERIFIED** (`compact-controls.spec.ts` failed + live DOM `crtVisibleImmediately: false`).

---

### BUG-ST-005 — Custom Assets Section Collapse State Resets When Reopening Settings Modal
- **Affected Component / File:** `apps/studio-web/src/editor/components/SettingsModal.tsx` (`settings-custom-assets-toggle`, `settings-ui-font`)
- **Reproduction Steps:**
  1. Open Settings -> Appearance -> expand `settings-custom-assets-toggle` -> upload/select font -> close Settings.
  2. Reopen Settings -> Appearance.
- **Expected Behavior:** Font selector remains accessible or custom-assets disclosure state is intuitive/consistent.
- **Actual Behavior:** Local disclosure state resets to collapsed on reopen, hiding `settings-ui-font` (`custom-font.spec.ts:94` fails).
- **Severity:** Low
- **Root Cause:** Disclosure toggle uses local unpersisted component state inside `SettingsModal` when remounted or closed.
- **Proposed Solution:** Auto-expand the Custom Assets section when a custom font/pack is already active, or keep active font selector visible outside the collapsed advanced drawer.
- **Regression Risks:** Keep Appearance tab compact on mobile/small viewports when no custom assets exist.
- **Verification Method:** Run `apps/studio-web/e2e/custom-font.spec.ts`.
- **Evidence Status:** **VERIFIED** (`custom-font.spec.ts` failed at line 94).

---

### BUG-WS-001 — `Tile Brush Palette` Missing From `AdditionalTools` When Reloaded After Tilemap Workspace Usage
- **Affected Component / File:** `apps/studio-web/src/App.tsx:2930-2933`, `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx`
- **Reproduction Steps:**
  1. Create/edit tilemap artwork, reload page, reopen artwork from Gallery, select the tilemap layer row, click `additional-tools` (`...`).
  2. Attempt to open `"Tile Brush Palette"`.
- **Expected Behavior:** Tilemap organization / brush palette remains reachable across reload when editing a tilemap project/layer.
- **Actual Behavior:** `showTilePalette` (`App.tsx:2930`) only evaluates `true` when `ws.activeView === '2d' && activeLayer.kind === 'tilemap'`, while IA consolidation migrated tilemap authoring to `TilemapWorkspace` (`view-mode-tilemap`), causing `TIL-ORG-001` (`editor.spec.ts:2040`) to time out waiting for `Tile Brush Palette`.
- **Severity:** Medium
- **Root Cause:** Classic `TilesetPanel` entry in `More Tools` is gated off outside classic tilemap layers while `TIL-ORG-001` still targets classic `Tile Brush Palette` flow (`migrateClassicTilemapLayers` interaction / IA consolidation).
- **Proposed Solution:** Clarify and unify `Tile Brush Palette` vs `TilemapWorkspace` access (either migrate legacy `TIL-ORG-001` entry assertions or ensure `TilesetPanel` / `TilesetWorkspace` exposes the same `tileset-name`, `tileset-tiles-per-row`, `tileset-arrangement-*` controls cleanly).
- **Regression Risks:** Avoid resurrecting duplicate tileset editors on Classic 2D when not on a tilemap layer.
- **Verification Method:** Run `editor.spec.ts --grep TIL-ORG-001` and `tileset-tilemap.spec.ts`.
- **Evidence Status:** **VERIFIED** (`editor.spec.ts:1969` `TIL-ORG-001` timed out at line 2040).

---

### BUG-UI-001 — `.mini-button:has(> .icon:only-child)` Overrides `.mini-button.active` Across Workspaces
- **Affected Component / File:** `apps/studio-web/src/styles.css:671` vs `apps/studio-web/src/styles.css:3477-3493`
- **Reproduction Steps:**
  1. Switch to Tilemap Workspace (`editor-mode-trigger` -> `Tilemap`).
  2. Observe the 9 tool buttons (`.tile-ws-tool-rail .mini-button`, where Brush has `.active`) and `tm-ws-grid-toggle` (`showGrid = true`, `.active`).
- **Expected Behavior:** Active icon-only `.mini-button` controls display `--accent` border, tinted background, and `--accent` icon color.
- **Actual Behavior:** All icon-only `.mini-button.active` controls render flat/transparent with `--muted` icon color (`screenshots/workspace-tilemap.png`).
- **Severity:** High
- **Root Cause:** `.mini-button:has(> .icon:only-child)` (`styles.css:3477`, specificity `(0,2,0)`) appears after `.mini-button.active` (`styles.css:671`, specificity `(0,2,0)`) and resets `border-color: transparent; background: transparent; box-shadow: none; color: var(--muted);`.
- **Proposed Solution:** Scope line 3477 to `:not(.active)` (`...mini-button:has(> .icon:only-child):not(.active)` or wrap base in `:where(...)`), so `.active` rules always win regardless of source order.
- **Regression Risks:** Verify inactive icon buttons in `.dock-head`, `.layer-order`, and `.tileset-toolbar` stay borderless until hovered or active.
- **Verification Method:** Visual inspection in Tilemap Workspace + computed `borderColor` check on `tm-ws-tool-brush` and `tm-ws-grid-toggle`.
- **Evidence Status:** **VERIFIED** (`screenshots/workspace-tilemap.png` + CSS line inspection).

---

### BUG-UI-002 — Light Theme (`pixquare-classic`) Text/Numeric Inputs Render Low-Contrast Dark-on-Dark
- **Affected Component / File:** `apps/studio-web/src/styles.css:49-62,160-171`
- **Reproduction Steps:**
  1. Open `Settings -> Appearance -> Theme -> Pixquare Classic (Light)`.
  2. Open `New Document` popover (`new-document`) or inspect Timeline `ms` numeric input.
- **Expected Behavior:** Text inputs and numeric fields use a light inset surface with >= 4.5:1 text contrast against `--text` (`#16181c`).
- **Actual Behavior:** Global rule (`styles.css:165`) sets `background: var(--bevel-lo)`. In `.theme-pixquare-classic`, `--bevel-lo` is `#24262a` (dark shadow bevel) and `--text` is `#16181c`, producing dark gray backgrounds (`rgb(122, 126, 134)`) with `nameContrast = 1.99:1` and `widthContrast = 4.36:1` (`screenshots/theme-pixquare-classic-inputs.png`).
- **Severity:** High
- **Root Cause:** Semantic misuse of shadow bevel token `--bevel-lo` as an input background surface token. `--bevel-lo` must be dark for 3D outset/inset borders in light mode, making it invalid for input fill.
- **Proposed Solution:** Introduce an explicit `--input-bg` / `--field-bg` theme token (e.g., `#101318` in dark themes, `#eef1f5` or `#ffffff` in `pixquare-classic`, computed safely in `themeColors.ts` for custom themes) and update `styles.css:165`.
- **Regression Risks:** Check custom/community themes from `themeColors.ts` to ensure computed `--input-bg` maintains >= 4.5:1 contrast with `--text`.
- **Verification Method:** Re-run `theme-colors.spec.ts` + live WCAG contrast check across `retro-dark`, `pixquare-classic`, and `dark-citrus`.
- **Evidence Status:** **VERIFIED** (`screenshots/theme-pixquare-classic-inputs.png` + contrast audit `1.99:1`).

---

### BUG-UI-003 — Desktop `1280×800` Clips Timeline `Select`, Truncates `PALETTE`, and Truncates Tilemap CTAs
- **Affected Component / File:** `apps/studio-web/src/styles.css` (`.timeline-toolbar`, `.palette-panel`, `.tile-ws-sidebar`), `TilemapWorkspace.tsx`
- **Reproduction Steps:**
  1. Open `/editor` at `1280×800` desktop viewport.
  2. Observe Palette dock header (`PALE...`), Timeline toolbar (`Select` button clipped as `Selec`), and Tilemap sidebar CTAs (`Import Ima...`, `From 2D (b...`).
- **Expected Behavior:** Core dock headers and primary toolbar action buttons fit without mid-word clipping or truncation at `1280×800`.
- **Actual Behavior:** `Select` button is visually sliced to `Selec`, `PALETTE` truncates to `PALE...` (`screenshots/desktop-1280-baseline.png`), and Tilemap sidebar wraps buttons into `Import Ima...` / `From 2D (b...` (`screenshots/workspace-tilemap.png`).
- **Severity:** Medium
- **Root Cause:** Fixed/cramped horizontal dock allocation (`--dock-base` / `.timeline-toolbar` `gap` + `padding` + uncollapsed icon cluster) combined with `scrollbar-width: none; overflow-x: auto;` hiding overflow quietly.
- **Proposed Solution:** Tighten `.timeline-toolbar` spacing / switch `Select` button to compact icon+tooltip or allow wrapping/collapsible overflow; give Palette title `min-width` priority over secondary badge; stack or widen Tilemap CTA row in `240px` pane.
- **Regression Risks:** Must not widen bottom dock beyond `1280px` total width.
- **Verification Method:** Screenshot + DOM `scrollWidth <= clientWidth` check at `1280×800`.
- **Evidence Status:** **VERIFIED** (`screenshots/desktop-1280-baseline.png`, `screenshots/workspace-tilemap.png`).

---

### BUG-UI-004 — `TextPreviewOverlay` Badge Overlaps Previewed Glyph on Canvas
- **Affected Component / File:** `apps/studio-web/src/editor/components/TextPreviewOverlay.tsx`, `apps/studio-web/src/styles.css`
- **Reproduction Steps:**
  1. Open `More Tools (...)` -> `Text` -> enter `"PIXEL"`.
  2. Observe `"Preview — not stamped"` badge above the bounding box.
- **Expected Behavior:** The floating hint sits cleanly above the dashed text box without obscuring pixels of the previewed glyph.
- **Actual Behavior:** Badge sits directly on top of the top-left of `'P'` (`rect.top: 160.7, bottom: 179, left: 473`, overlapping pixel row; `screenshots/text-tool-overlay.png`).
- **Severity:** Medium
- **Root Cause:** Badge vertical offset places it flush inside/overlapping the top border of the preview box rather than clear above `-margin` (`bottom: 100%; margin-bottom: 4px`).
- **Proposed Solution:** Offset `.text-preview-label` / badge above the top handle with `transform: translateY(calc(-100% - 6px))` (clamped inside viewport if near top edge).
- **Regression Risks:** Check behavior when text is placed at `y = 0` near top of zoomed canvas.
- **Verification Method:** Run `text-preview.spec.ts` & `text-handles.spec.ts` + bounding-box overlap assertion.
- **Evidence Status:** **VERIFIED** (`screenshots/text-tool-overlay.png`).

---

### BUG-UI-005 — Z-Index Architecture Mixing Tokens (`--z-*`) with ~40 Hardcoded Literals
- **Affected Component / File:** `apps/studio-web/src/styles.css` (lines 27–38 vs ~40 rules between lines 600–16900)
- **Reproduction Steps:**
  1. Inspect `styles.css` CSS variables `--z-hud`..`--z-toast` vs explicit `z-index` declarations across popovers, drawers, and workspace panels.
- **Expected Behavior:** Every stacking layer uses centralized `--z-*` tokens to guarantee predictable layering across workspaces and modals.
- **Actual Behavior:** `--z-*` tokens (`33–42`) coexist with hardcoded values (`2`, `6`, `8`, `15`, `16`, `25`, `35`, `40`, `42`, `90`), e.g. `TilesetSlicerDrawer` (`z-index: 90`) vs `--z-modal`.
- **Severity:** Medium
- **Root Cause:** Incremental workspace additions introduced hardcoded integers instead of extending the root `--z-*` scale.
- **Proposed Solution:** Normalize all non-local stacking rules in `styles.css` to a single ordered `--z-*` token ladder (`canvas < hud < rail < dock < popover < drawer < modal < context-menu < toast`).
- **Regression Risks:** Floating tool panels (`floatingStack.ts`) dynamically increment `z-index` on focus; keep floating stack ceiling strictly below `--z-modal`.
- **Verification Method:** Static grep audit + modal/popover/drawer overlap test in Playwright.
- **Evidence Status:** **VERIFIED** (Static CSS grep).

---

### BUG-UI-006 — Hardcoded Select Dropdown Arrow Color & Text/Chevron Collision in `pixquare-classic`
- **Affected Component / File:** `apps/studio-web/src/styles.css:144-158`
- **Reproduction Steps:**
  1. Switch to `pixquare-classic` light theme.
  2. Open `New Document` (`new-document`) and inspect the `COLOR` `<select>` dropdown (`Indexed (256)`).
- **Expected Behavior:** Dropdown arrow contrasts clearly with surface and text truncates with ellipsis before reaching the right chevron padding.
- **Actual Behavior:** Arrow SVG hardcodes `fill='%238f98a6'` (`rgb(143,152,166)`) while `--bevel-lo` / `--panel-raised` tint blends into `#7a7e86` (`pixquare-classic`), and `"Indexed (25..."` abuts the arrow (`screenshots/theme-pixquare-classic-inputs.png`).
- **Severity:** Low
- **Root Cause:** Data-URI SVG cannot read CSS custom properties (`var(--muted)`), and `<select>` lacks `text-overflow: ellipsis` / adequate right padding or width.
- **Proposed Solution:** Use CSS `mask-image` + `background-color: var(--muted)` (or `currentColor` icon span) for `<select>` chevron and increase `min-width`/`padding-right: 24px`.
- **Regression Risks:** Verify `<select>` native hit-area and keyboard navigation remain intact across browsers.
- **Verification Method:** Visual check in `pixquare-classic`, `retro-dark`, and `dark-citrus`.
- **Evidence Status:** **VERIFIED** (`screenshots/theme-pixquare-classic-inputs.png` + CSS line 148).

---

### BUG-UI-007 — Settings Tab `"Storage & Backup"` Clipped in 420px Dialog
- **Affected Component / File:** `apps/studio-web/src/editor/components/SettingsModal.tsx`, `apps/studio-web/src/styles.css`
- **Reproduction Steps:**
  1. Open `Settings` on desktop `1280×800`.
  2. Observe the right-most tab in `.settings-tabs`.
- **Expected Behavior:** All 5 Settings tab labels are cleanly visible or clearly scrollable.
- **Actual Behavior:** `"Storage & Backup"` clips mid-word as `"Storage & B"` (`screenshots/theme-dark-citrus.png`).
- **Severity:** Low
- **Root Cause:** 5 tabs inside the narrow fixed Settings dialog overflow `.settings-tabs` horizontally with no flex shrink/wrap or compact label.
- **Proposed Solution:** Slightly widen `.settings-dialog` (e.g., `min(520px, calc(100vw - 24px))`) or use concise `"Storage"` tab label matching `Storage & Backups` panel header.
- **Regression Risks:** Verify Settings modal still fits comfortably without horizontal scroll at `320px–390px` mobile.
- **Verification Method:** Visual check + `scrollWidth <= clientWidth` on `.settings-tabs` at desktop & mobile.
- **Evidence Status:** **VERIFIED** (`screenshots/theme-dark-citrus.png`).

---

### BUG-TL-001 — Six Active `ToolId` Drawing Tools Lack Default Keyboard Shortcuts
- **Affected Component / File:** `apps/studio-web/src/editor/config/keyboardShortcuts.ts:5-36,159-194`
- **Reproduction Steps:**
  1. Inspect `ToolId` in `model.ts` (15 tools) vs `SHORTCUT_DESCRIPTORS` in `keyboardShortcuts.ts` (9 tools).
  2. Open `Keyboard Shortcuts` modal (`?`).
- **Expected Behavior:** All primary/lighting/liquify drawing tools either have sensible default or assignable shortcut slots.
- **Actual Behavior:** `liquify` and all 5 lighting tools (`light-brush`, `light-beam`, `light-streak`, `light-trail`, `neon-pen`) are absent from `ShortcutActionId` and cannot be bound via keyboard shortcuts.
- **Severity:** Medium
- **Root Cause:** Shortcuts map was created before Liquify and the 5 Lighting tools were added and never expanded.
- **Proposed Solution:** Add optional `ShortcutActionId` entries for `tool-liquify` and lighting tools (defaulting to unbound `''` or non-conflicting keys like `J`/`K` if desired, configurable in Settings -> Shortcuts).
- **Regression Risks:** Ensure defaults do not collide with `P` (Playback), `Q` (Quick Menu), `Tab` (Hide UI), or existing `B/E/L/R/S/G/I/M/V/H`.
- **Verification Method:** Unit test `keyboardShortcuts.test.ts` + E2E `INP-QAK-013`.
- **Evidence Status:** **VERIFIED** (`keyboardShortcuts.ts:5-36` + live audit).

---

### BUG-TL-002 — Mobile `SelectionOptionsBar` Clips `Wand` and Selection Operations Off-Screen at `390px`
- **Affected Component / File:** `apps/studio-web/src/styles.css:13470-13505`, `apps/studio-web/src/editor/components/workspace/SelectionOptionsBar.tsx`
- **Reproduction Steps:**
  1. Open `/editor` at `390×844` mobile viewport.
  2. Tap the Selection tool (`tool-selection`).
- **Expected Behavior:** All selection shapes (`Box`, `Ellipse`, `Lasso`, `Polygon`, `Wand`) and operations (`Replace`, `Add`, `Sub`, `Transform`, `Deselect`) are cleanly discoverable without hidden right-edge clipping.
- **Actual Behavior:** `.selection-options-bar` forces `flex-wrap: nowrap; overflow-x: auto;` (`scrollWidth: 1111px` in `374px` bar), slicing `Wand` in half (`Wa`) and clipping 9 action buttons off-screen (`barless-floating-ui.spec.ts` failure + `screenshots/mobile-390-selection-bar.png`).
- **Severity:** High
- **Root Cause:** Single horizontal nowrap scroller with `44px+` buttons overflows mobile viewport width by ~3x with no scroll cue or segmented 2-row/collapsible grouping.
- **Proposed Solution:** Split shape modes and boolean/action controls into either a wrapping 2-row compact bar (or move secondary actions into mobile `ContextActionRail` sheet while keeping `Box/Ellipse/Lasso/Polygon/Wand` cleanly visible on one fitting row).
- **Regression Risks:** Keep height compact so canvas viewport above the bar remains unobstructed on `667px` height mobile devices.
- **Verification Method:** Re-run `barless-floating-ui.spec.ts` + live DOM bounding-box check at `390×844` and `320×568`.
- **Evidence Status:** **VERIFIED** (`barless-floating-ui.spec.ts` + `screenshots/mobile-390-selection-bar.png`).

---

### BUG-TL-003 — `Text` Tool Dialog Obscures Active Canvas & Preview Window at `1280×800`
- **Affected Component / File:** `apps/studio-web/src/editor/components/AdditionalToolsModal.tsx`, `apps/studio-web/src/editor/components/FloatingToolPanel.tsx`
- **Reproduction Steps:**
  1. On `1280×800` desktop, open `More Tools` -> `Text Tool` and type `"PIXEL"`.
- **Expected Behavior:** `Text` tool dialog docks cleanly beside the canvas without hiding the live preview glyphs or colliding with the Preview floating panel.
- **Actual Behavior:** Initial floating coordinates place `TEXT` directly over the right side of the 32×32 canvas (`E`/`L` of `"PIXEL"`) and overlap the `PREVIEW` window (`screenshots/text-tool-overlay.png`).
- **Severity:** Low
- **Root Cause:** Default `AdditionalToolsModal` floating panel `x`/`y` offset centers near `(right-center)` regardless of canvas/Preview window rect.
- **Proposed Solution:** Anchor default `AdditionalToolsModal` position to the left of `Preview` or bottom-left/top-left clearance zone, or nudge `Preview` / auto-clamp away from active canvas center.
- **Regression Risks:** Respect user-dragged custom window positions once persisted.
- **Verification Method:** Visual screenshot verification at `1280×800` and `1440×900`.
- **Evidence Status:** **VERIFIED** (`screenshots/text-tool-overlay.png`).

---

### BUG-3D-001 — Creating a New 2D Project While `activeView === '3d'` Traps UI Behind `vol-enable-gate`
- **Affected Component / File:** `apps/studio-web/src/App.tsx` (`handleCreateDocument` / `ws.activeView` reset on document switch), `apps/studio-web/e2e/adaptive-workspace-panels.spec.ts:203`
- **Reproduction Steps:**
  1. Switch to `3D` view and confirm volumetric mode.
  2. Open Gallery or New Document and create a new 2D project.
  3. Attempt to click `view-mode-2d` in the top HUD.
- **Expected Behavior:** Creating or opening a non-volumetric project resets `activeView` back to `'2d'` cleanly (Technical Constraint #7: do not activate 3D automatically on 2D projects).
- **Actual Behavior:** `activeView` remains `'3d'`, immediately raising blocking `vol-enable-gate` (`modal-backdrop`) over the new 2D project and intercepting clicks to `view-mode-2d` (`adaptive-workspace-panels.spec.ts:203` fails).
- **Severity:** High
- **Root Cause:** New document creation & project load paths do not reset `ws.setActiveView('2d')` when the target document has `volumetric === undefined`.
- **Proposed Solution:** On document creation or opening a project without `document.volumetric`, reset `ws.setActiveView('2d')` (unless caller explicitly targets 3D).
- **Regression Risks:** Opening a saved project that *already* has `volumetric` data should still allow entering 3D without gate friction.
- **Verification Method:** Re-run `apps/studio-web/e2e/adaptive-workspace-panels.spec.ts`.
- **Evidence Status:** **VERIFIED** (`adaptive-workspace-panels.spec.ts:203` failed).

---

### BUG-3D-002 — Enabling 3D Volumetric Copy (`handleConfirmVolumetricCopy`) Bypasses Undo History
- **Affected Component / File:** `apps/studio-web/src/App.tsx:630-639`
- **Reproduction Steps:**
  1. Draw pixels in 2D, switch to `3D` -> click `vol-enable-confirm`.
  2. Inspect `undo` button state immediately after confirmation.
- **Expected Behavior:** Either enabling volumetric mode records an undoable history step (`context: '3d'`) or cleanly preserves 2D history separation without silently mutating `present`.
- **Actual Behavior:** `handleConfirmVolumetricCopy` calls `setHistory((prev) => ({ ...prev, present: { ...prev.present, document: nextDoc } }))` directly, bypassing `commitDocument` (`undoDisabledRightAfterConfirm: true` verified live; cannot undo volumetric initialization).
- **Severity:** High
- **Root Cause:** `setHistory` overwrites `present` in place rather than committing or maintaining distinct initialization state.
- **Proposed Solution:** Commit volumetric initialization via `commitDocument({ ...current, document: nextDoc }, label, { context: '3d' })` OR ensure `volumetric` initialization is undoable/reversible via `Disable Volumetric` without mutating past 2D snapshots.
- **Regression Risks:** Must keep `context: '2d'` vs `context: '3d'` undo isolation intact (`activeHistoryContext`).
- **Verification Method:** Live check: `undo` enabled/isolated appropriately + `volumetric-workflow.spec.ts` passes.
- **Evidence Status:** **VERIFIED** (Code inspection + live audit `undoDisabledRightAfterConfirm: true`).

---

### BUG-3D-003 — Camera Presets (`Front`/`Back`/`Left`/`Right`) Ignore `modelYawQuarterTurns` After `Rotate 90°`
- **Affected Component / File:** `apps/studio-web/src/editor/components/workspace/ThreeCanvasViewport.tsx:284-328,695,994-1004`
- **Reproduction Steps:**
  1. Enter Pixel-to-3D workspace with distinct colors on `Front` (red) and `Left` (blue).
  2. Click `Rotate 90°` (`three-rotate-model-btn`).
  3. Click `Front` camera preset pill.
- **Expected Behavior:** Either `Rotate 90°` updates camera presets to track the rotated model axes OR clearly indicates world camera angle vs model yaw so clicking `Front` does not aim at the `Left` face while labeling it `Front`.
- **Actual Behavior:** `applyCameraPreset` always uses static world `CAMERA_PRESET_DIRS[preset]` (`front = +Z`), showing the blue `Left` face while bottom-left badge reads `Front` (`screenshots/volumetric-3d-populated-rotated.png`).
- **Severity:** Medium
- **Root Cause:** `modelGroupRef.current.rotation.y` rotates the geometry independently of `CAMERA_PRESET_DIRS` and the camera preset HUD label.
- **Proposed Solution:** Rotate preset camera vector by `(modelYawQuarterTurns * Math.PI) / 2` around Y when selecting face presets (`Front`/`Back`/`Left`/`Right`), or reset `modelYawQuarterTurns` / label world vs model view explicitly.
- **Regression Risks:** Keep `3/4` hero framing consistent regardless of yaw.
- **Verification Method:** Visual & camera direction check after `Rotate 90°` + clicking `Front` camera preset.
- **Evidence Status:** **VERIFIED** (`ThreeCanvasViewport.tsx:303,695` + `screenshots/volumetric-3d-populated-rotated.png`).

---

### BUG-3D-004 — Disjoint 6-Face Silhouettes Produce `0 voxels · 0 tris` While Status Reports `"In sync"`
- **Affected Component / File:** `packages/volumetric/src/reconstruction/reconstructVolume.ts:384-427`, `apps/studio-web/src/editor/components/workspace/PixelTo3dContextualBar.tsx`
- **Reproduction Steps:**
  1. Enter 3D on a transparent 32×32×32 canvas.
  2. Paint top-left corner pixels at `(0..1, 0..1)` on `Left` and `Right` (on `Left`, `u=0` maps to `z=0`; on `Right`, `u=0` maps to `z=31`, so their silhouettes never overlap in `z`).
  3. Inspect 3D viewport and contextual bar.
- **Expected Behavior:** When `activeAxisPairCount > 0` and all faces show `Drawn`, if `occupiedVoxelCount === 0` due to non-intersecting silhouettes, show an actionable inline hint explaining why the hull carved to 0 voxels.
- **Actual Behavior:** Left rail marks all 6 faces `Drawn`, bottom bar displays green/checked `"In sync"`, yet 3D viewport renders `0 voxels · 0 tris` with generic empty message `"Paint any of the 6 orthographic faces to reconstruct the 3D voxel model."` (`screenshots/volumetric-3d-six-views.png`), and `.glb` export fails with `"Paint one or more orthographic views before exporting a 3D GLB model."`.
- **Severity:** Medium
- **Root Cause:** Strict axis intersection (`hullCount === 0`) returns 0 voxels cleanly, but UI equates `sync.status === 'in-sync'` with valid geometry instead of surfacing empty-intersection diagnostics.
- **Proposed Solution:** Display a non-intrusive diagnostic state in `ThreeCanvasViewport` / `PixelTo3dContextualBar` when `anyFaceDrawn && occupiedVoxelCount === 0` (e.g., `"Silhouettes do not overlap in 3D — align face projections or enable Carve/Single-axis"`).
- **Regression Risks:** Keep empty-canvas placeholder unchanged when zero faces have opaque pixels.
- **Verification Method:** Paint non-overlapping pixels on `Front` & `Left` and confirm actionable message appears.
- **Evidence Status:** **VERIFIED** (`screenshots/volumetric-3d-six-views.png` + `reconstructVolume.ts:419-426`).

---

### BUG-3D-005 — Desktop `volumetric-workflow.spec.ts` Exceeds 30s Single-Test Timeout
- **Affected Component / File:** `apps/studio-web/e2e/volumetric-workflow.spec.ts:64-305`, `ThreeCanvasViewport.tsx` / `reconstructVolume.ts`
- **Reproduction Steps:**
  1. Run `npm run test:e2e -- apps/studio-web/e2e/volumetric-workflow.spec.ts`.
- **Expected Behavior:** Desktop 6-view + onion skin + resize + GLB workflow completes well within the 30s test budget.
- **Actual Behavior:** Mobile test passes, desktop test times out at 30s near line 296 during multi-step strokes, reconstruction toggles, resize, and GLB verification. (Note: shorter E2E tests `PX3D-001` and `PX3D-002` in `editor.spec.ts` both pass.)
- **Severity:** Low
- **Root Cause:** Compound E2E test combines full onboarding, multiple multi-drag face fills, resize, Settings overflow audit, and WebGL SwiftShader software rendering within one 30s timeout (plus repeated eager `reconstructDocumentVolumetric` synchronous rebuilds).
- **Proposed Solution:** Profile/debounce eager volumetric reconstruction on continuous drags or mark/optimize hot loop in `reconstructVolume.ts`; verify test performance under software WebGL.
- **Regression Risks:** Must not delay visible preview updates beyond 1 frame after stroke release.
- **Verification Method:** Run `volumetric-workflow.spec.ts` under 1 worker and measure runtime.
- **Evidence Status:** **PARTIALLY VERIFIED** (`volumetric-workflow.spec.ts` desktop timed out at 30s; core 3D workflows passed in `PX3D-001`/`PX3D-002` & live audit).

---

### BUG-RS-001 — Mobile `editor-mode-trigger` (`2D` / `Tilemap` / `3D`) Fails 44×44px Touch Target Minimum
- **Affected Component / File:** `apps/studio-web/src/styles.css:573-577`, `apps/studio-web/src/editor/components/mobile/MobileTopBar.tsx:292`
- **Reproduction Steps:**
  1. Open `/editor` at `390×844` (or `375×667`, `320×568`, `844×390`).
  2. Measure `getBoundingClientRect()` on `[data-testid="editor-mode-trigger"]`.
- **Expected Behavior:** Touch target measures at least `44×44px`.
- **Actual Behavior:** Button measures **`34×36px`** across all mobile viewports (`adaptive-desktop-mobile-workspace.spec.ts` & `barless-floating-ui.spec.ts` failures + live sweep).
- **Severity:** High
- **Root Cause:** `.workspace.workspace-mobile .editor-mode-trigger` (`styles.css:573-577`) overrides `min-height: 36px` and omits `min-width: 44px`.
- **Proposed Solution:** Set `min-width: 44px; min-height: 44px;` on `.workspace.workspace-mobile .editor-mode-trigger` and adjust `.mobile-doc-title` flex-shrink space to compensate.
- **Regression Risks:** Check `320px` top bar spacing so undo/redo/sync buttons remain >= `44px` without overflow.
- **Verification Method:** Re-run `adaptive-desktop-mobile-workspace.spec.ts` and `barless-floating-ui.spec.ts`.
- **Evidence Status:** **VERIFIED** (2 failing E2E specs + live sweep `34×36px`).

---

### BUG-RS-002 — Mobile Toolstrip Overflow Button (`...`) Overlaps `1px` Quick-Size Button
- **Affected Component / File:** `apps/studio-web/src/styles.css:12774-12815`, `apps/studio-web/src/editor/components/mobile/MobileToolStrip.tsx`
- **Reproduction Steps:**
  1. Open `/editor` on `390×844`, `375×667`, or `320×568`.
  2. Compare bounding boxes of `[data-testid="mobile-tools-overflow"]` and `[data-testid="mobile-quick-size-btn"]`.
- **Expected Behavior:** All visible toolstrip buttons sit cleanly side-by-side with `gap >= 4px` and zero bounding-box overlap.
- **Actual Behavior:** Overflow button (`...`) overlaps `mobile-quick-size-btn` by **`2px` at 390px**, **`17px` at 375px**, and **`72px` at 320px** (`barless-floating-ui.spec.ts` failure + `screenshots/mobile-390-workspace.png`, `screenshots/mobile-320-workspace.png`).
- **Severity:** High
- **Root Cause:** `.mobile-toolstrip-primary` puts 6 `44px` buttons (`6×44 + 5×4 = 284px`) inside an `overflow-x: auto` flex child next to `116px` of controls (`44px` size + `44px` swatch + gaps/padding), totaling ~`400px > 390px`. The scrollable primary container clips the right edge of the 6th button right against `mobile-quick-size-btn`, and Playwright rect queries report clipped/overlapping geometry.
- **Proposed Solution:** Either move `mobile-tools-overflow` outside the scrollable strip or reduce primary slot count to 4 + Overflow (or shrink horizontal gap/padding appropriately while maintaining `>= 44×44px` targets so 5+1+2 controls fit cleanly at 390px, and add explicit scroll fading/arrow on 320px).
- **Regression Risks:** Must keep all visible touch targets `>= 44×44px`.
- **Verification Method:** Re-run `barless-floating-ui.spec.ts` + live overlap check `ovBtn.right <= qsBtn.left`.
- **Evidence Status:** **VERIFIED** (`screenshots/mobile-390-workspace.png`, `screenshots/mobile-320-workspace.png`, live sweep).

---

### BUG-RS-003 — Mobile Landscape (`844×390`) Clips `1px` Size & Color Swatch Out of Vertical Toolstrip
- **Affected Component / File:** `apps/studio-web/src/styles.css:12961-12994`
- **Reproduction Steps:**
  1. Open `/editor` at `844×390` (`hasTouch: true, isMobile: true`).
  2. Inspect the vertical left `.mobile-toolstrip`.
- **Expected Behavior:** Active Color swatch, quick brush-size button, and Overflow tools are all reachable without clipping behind `.mobile-bottom-dock`.
- **Actual Behavior:** Vertical `.mobile-toolstrip-primary` pushes `.mobile-toolstrip-controls` (`1px` and Color Swatch) completely off-screen/behind the bottom dock (`screenshots/mobile-landscape-844-workspace.png`; `toolstripOverlapX: 44`).
- **Severity:** High
- **Root Cause:** Landscape `.mobile-toolstrip` converts the strip to `flex-direction: column`, but `height` constraints between `--mobile-top-inset` and `--mobile-bottom-inset` (~`276px` tall) cannot fit 8×`44px` stacked buttons (`~380px`), pushing `.mobile-toolstrip-controls` out of view/under the bottom dock.
- **Proposed Solution:** Pin `.mobile-toolstrip-controls` (`1px` + Color Swatch) as `flex-shrink: 0` inside a bounded max-height container (`max-height: calc(100dvh - var(--mobile-top-inset) - var(--mobile-bottom-inset))`) with scrollable `.mobile-toolstrip-primary` (`overflow-y: auto`), OR move Size/Color to top-right cluster in landscape.
- **Regression Risks:** Verify vertical scroll on `.mobile-toolstrip-primary` doesn't capture canvas pointer events.
- **Verification Method:** Bounding-box & visibility check of `color-picker-toggle` and `mobile-quick-size-btn` at `844×390`.
- **Evidence Status:** **VERIFIED** (`screenshots/mobile-landscape-844-workspace.png`).

---

### BUG-RS-004 — Tablet Portrait (`768×1024`) Clips Top Color Swatch, More Tools, & Timeline Controls
- **Affected Component / File:** `apps/studio-web/src/styles.css` (tablet breakpoint `~768px–1024px`), `apps/studio-web/src/App.tsx`
- **Reproduction Steps:**
  1. Open `/editor` at `768×1024` (`hasTouch: true, isMobile: false`).
  2. Observe the top HUD bar and bottom dock.
- **Expected Behavior:** Color picker swatch, More Tools (`...`), FX, and Timeline layer/playback controls remain visible and accessible without clipping off the viewport right edge.
- **Actual Behavior:** `.toolbox` clips Lighting tools, FX, More (`...`), and `color-picker-toggle` off-screen (`left: 753.8, right: 781.8`); bottom `.layers-panel` clips `layer-blend-select` (`right: 777`), visibility/lock, and `prev-frame` (`right: 791`) off the right edge (`screenshots/tablet-768-workspace.png`).
- **Severity:** High
- **Root Cause:** At `768px`, desktop layout places 3 bottom modules (`Gesture`, `Palette`, `Timeline & Layers`) side-by-side in one row and 17 HUD items in one top row, exceeding `768px` width and overflowing off-screen.
- **Proposed Solution:** Wrap or collapse secondary HUD clusters cleanly below `960px` (or enable tablet adaptive layout with pinned `color-picker-toggle` + `more` outside scrollable `.toolbox`, and wrap/tab `Gesture`/`Palette` above or inside compact dock at `<= 900px`).
- **Regression Risks:** Preserve tablet tests in `editor.spec.ts:707` and `adaptive-desktop-mobile-workspace.spec.ts`.
- **Verification Method:** Live `clippedRight.length === 0` check at `768×1024` and `1024×768`.
- **Evidence Status:** **VERIFIED** (`screenshots/tablet-768-workspace.png` + live DOM sweep).

---

### BUG-RS-005 — Tablet (`768×1024` Touch) Uses Desktop `24–34px` Hit Targets Across All 97 Controls
- **Affected Component / File:** `apps/studio-web/src/editor/hooks/useWorkspaceMode.ts`, `apps/studio-web/src/styles.css`
- **Reproduction Steps:**
  1. Open `/editor` at `768×1024` with `hasTouch: true, isMobile: false`.
  2. Measure visible interactive buttons.
- **Expected Behavior:** Touch-capable tablet layout meets usable touch ergonomics (`>= 36–44px` minimum hit targets for primary tools & HUD buttons).
- **Actual Behavior:** 97 of 97 visible buttons measure `24×24px` to `34×34px` (`under44Count: 97`).
- **Severity:** Medium
- **Root Cause:** `studio-tablet` applies only `min-height: 34px` selectively to a handful of elements while inheriting desktop `28×28px` `.tool-button` / `.icon-button` dimensions.
- **Proposed Solution:** Provide touch-scaled (`>= 40–44px` on `.workspace-tablet` coarse pointer) tool/action buttons or route narrow touch tablets (`<= 820px` coarse pointer) to mobile touch sizing.
- **Regression Risks:** Larger buttons on `768px` increase horizontal crowding unless paired with `BUG-RS-004` wrapping/pinning fixes.
- **Verification Method:** Pointer-coarse + touch target sweep at `768×1024` and `820×1180`.
- **Evidence Status:** **VERIFIED** (Live sweep at `768×1024`).
