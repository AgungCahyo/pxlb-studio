# PXLB Studio — Prioritized Stabilization Roadmap

**Audit Baseline:** 2026-12-09  
**Total Tracked Issues:** 26 (`8 High`, `13 Medium`, `5 Low`) across State/Workflow, CSS/Theme UI, Drawing Tools, Pixel-to-3D, and Responsive Layout.  
**Verification Baseline:** `npm run typecheck` PASS; `npm test` PASS (85 files / 517 tests); 32 of 41 Playwright E2E spec files PASS, 9 spec areas with confirmed failures.

---

## 1. Non-Negotiable Technical Constraints

Every stabilization PR/phase **must** enforce the following constraints verified during the audit:

1. **Architecture First:** Modify only root-cause modules identified in `BUG_INVENTORY.md` without structural rewrites.
2. **Preserve `ProjectDocument` Schema:** Zero breaking schema changes to `@pxlb/document` layers, palettes, tilesets, frames, or volumetric buffers.
3. **Preserve Undo/Redo Integrity:** Never mutate `history.present` directly (`BUG-3D-002`); always route through `commitDocument` / `commitSurfaceDocument` with accurate `CommitDocumentOptions` (`BUG-ST-001`) and strict `2d` vs `3d` history isolation.
4. **No Duplicated State Management:** Lift transient UI flags into existing hooks (`useToolAndWorkspaceState`, `SecondaryToolsModalStack`) rather than adding parallel stores.
5. **Preserve Working Implementations:** Do not alter Tilemap flood/auto-tile, Volumetric voxel reconstruction math, or GLB binary serialization where tests already pass.
6. **Protect Classic 2D Drawing Algorithms:** Zero changes to `@pxlb/engine` rasterizer, brush/eraser, Pixel Perfect, Dither, Flood Fill, Gradient, or Symmetry engines (all verified passing).
7. **Never Auto-Activate 3D:** Creating or opening a 2D project must cleanly enter `'2d'` view without forcing `vol-enable-gate` (`BUG-3D-001`).
8. **Preserve Project & Export Compatibility:** Maintain `.pxlb`, `.pxtl`, `.aseprite`, PNG, SVG, and GLB binary formats intact.
9. **Zero Unnecessary Dependencies:** Resolve all CSS, React state, and layout issues using existing packages and browser primitives.
10. **Strict Feature Freeze:** Ship zero new user-facing features during Phases 0–3.

---

## 2. Phased Remediation Sequence

### Phase 0 — Critical Data Integrity, History, Modals & Navigation Traps
*Target: Fix state corruption, lost stroke telemetry, history bypasses, modal state resets, and blocking 3D project-switch traps.*

| Order | Bug ID | Severity | Primary File(s) | Root Fix Strategy | Regression Risks | Verification Gate |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **0.1** | **`BUG-ST-001`** | High | `apps/studio-web/src/App.tsx:468-492` | Update `commitSurfaceDocument(next, label, options?: CommitDocumentOptions)` to forward `options` on 2D commits and merge `{ ...options, context: '3d' }` on 3D face commits. | Verify 3D face edits never leak `'2d'` undo entries or corrupt volumetric projections. | `editor.spec.ts --grep GAL-TLM-002` + `PX3D-001`/`002` |
| **0.2** | **`BUG-3D-001`** | High | `apps/studio-web/src/App.tsx` (doc create/load handlers) | Reset `ws.setActiveView('2d')` whenever creating a new 2D document or loading a project without `document.volumetric`. | Preserved volumetric projects must still open into 3D smoothly when selected. | `adaptive-workspace-panels.spec.ts` |
| **0.3** | **`BUG-3D-002`** | High | `apps/studio-web/src/App.tsx:630-639` | Replace direct `setHistory(...)` overwrite in `handleConfirmVolumetricCopy` with `commitDocument(..., 'Enable Volumetric 3D', { context: '3d' })`. | Keep `'2d'` undo stack isolated from `'3d'` initialization/face edits. | Live check: `undo` isolation + `volumetric-workflow.spec.ts` |
| **0.4** | **`BUG-ST-002`** | High | `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx:793`, `ExportModal.tsx` | Lift `exportTab` state above `<ExportModal>` mount lifecycle (or keep mounted with `open={exportModalOpen}` once lazy-loaded), clearing back to `'png'` only when switching documents or if `'3d'` becomes unavailable. | Ensure inactive `'3d'` tab auto-falls back to `'png'` on non-3D projects. | `timelapse-recording.spec.ts` + `editor.spec.ts --grep FIO-FMT-005` |
| **0.5** | **`BUG-ST-003`** | Medium | `apps/studio-web/src/App.tsx` (mount `fitView` / deep-link init) | Pass `{ silent: true }` to automatic mount-time `fitView` resets so deep-link creation/palette status messages are not overwritten by `"View reset"`. | Manual user Fit View (`Mod+0` / Reset button) must still report `"View reset"`. | `deep-link.spec.ts` (all 5 tests pass) |

---

### Phase 1 — Shared CSS Architecture, Active States, Contrast & Stacking Ladder
*Target: Eliminate cross-workspace CSS cascade bugs, WCAG contrast failures on light themes, and fragile literal `z-index` values at their shared root.*

| Order | Bug ID | Severity | Primary File(s) | Root Fix Strategy | Regression Risks | Verification Gate |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1.1** | **`BUG-UI-001`** | High | `apps/studio-web/src/styles.css:3477-3493` | Qualify rule as `.mini-button:has(> .icon:only-child):not(.active)` (or lower specificity with `:where(...)`) so `.mini-button.active` at line 671 wins everywhere (Tilemap tool rail, grid toggle, Tileset tools, Timeline/Layer toggles). | Ensure inactive icon-only mini-buttons remain flat/borderless until hovered or active. | Live check + computed border/color on `tm-ws-tool-brush` & `tm-ws-grid-toggle` |
| **1.2** | **`BUG-UI-002`** | High | `apps/studio-web/src/styles.css:49-62,160-171`, `themeColors.ts` | Introduce semantic `--input-bg` token (`#101318` dark / `#ffffff` or `#eef1f5` `pixquare-classic` / contrast-checked derived value in `themeColors.ts`) and replace `background: var(--bevel-lo)` on inputs/numeric fields. | Validate custom user/community theme contrast >= `4.5:1` for input text. | `theme-colors.spec.ts` + live WCAG contrast check >= 4.5:1 on `pixquare-classic` |
| **1.3** | **`BUG-UI-006`** | Low | `apps/studio-web/src/styles.css:144-158` | Replace hardcoded `#8f98a6` SVG data URI chevron with CSS `mask-image` + `background: var(--muted)` and widen `padding-right: 26px` + `text-overflow: ellipsis` on compact `<select>` fields. | Confirm native select dropdown clicks and keyboard selection across Chromium/WebKit. | Visual inspection across `pixquare-classic`, `retro-dark`, `dark-citrus` |
| **1.4** | **`BUG-UI-005`** | Medium | `apps/studio-web/src/styles.css` (all stacking contexts), `floatingStack.ts` | Replace ~40 hardcoded numeric `z-index` values (`2, 6, 8, 15, 25, 35, 40, 42, 90`) with semantic `--z-*` ladder (`canvas < hud < rail < dock < floating < popover < drawer < modal < context < toast`). | Bound `floatingStack.ts` dynamic panel ceiling strictly below `--z-modal`. | Static grep verification + modal-over-drawer / popover-over-dock E2E check |

---

### Phase 2 — Responsive Breakpoints, Touch Targets & Mobile/Tablet Layout Integrity
*Target: Achieve zero off-screen clipping, zero overlapping controls, and >= 44×44px touch targets on mobile & coarse-pointer tablet viewports.*

| Order | Bug ID | Severity | Primary File(s) | Root Fix Strategy | Regression Risks | Verification Gate |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **2.1** | **`BUG-RS-001`** | High | `apps/studio-web/src/styles.css:573-577`, `MobileTopBar.tsx` | Set `min-width: 44px; min-height: 44px;` on `.workspace.workspace-mobile .editor-mode-trigger` while letting `.mobile-doc-title` flex-shrink cleanly at `320px`. | Ensure top bar keeps zero horizontal overflow at `320×568`. | `adaptive-desktop-mobile-workspace.spec.ts` + `barless-floating-ui.spec.ts` |
| **2.2** | **`BUG-RS-002`** | High | `apps/studio-web/src/styles.css:12774-12815`, `MobileToolStrip.tsx` | Pin `mobile-tools-overflow` outside `.mobile-toolstrip-primary` (or limit visible un-scrolled slots to 4 on `< 420px`) so `ovBtn.right <= qsBtn.left` with `>= 4px` gap across `320–390px`. | All visible buttons in toolstrip must remain `>= 44×44px`. | `barless-floating-ui.spec.ts` + DOM gap sweep at `390`, `375`, `320` |
| **2.3** | **`BUG-RS-003`** | High | `apps/studio-web/src/styles.css:12961-12994` | Bound landscape `.mobile-toolstrip` between `--mobile-top-inset` and `--mobile-bottom-inset`, scroll `.mobile-toolstrip-primary` internally (`min-height: 0; overflow-y: auto`), and pin `.mobile-toolstrip-controls` (`flex-shrink: 0`). | Prevent strip scrolling from cancelling or triggering canvas strokes. | Live bounding-box containment check at `844×390` |
| **2.4** | **`BUG-TL-002`** | High | `apps/studio-web/src/styles.css:13470-13505`, `SelectionOptionsBar.tsx` | Refactor mobile `SelectionOptionsBar` to display the 5 shape modes (`Box..Wand`) cleanly on one fitting row while wrapping or moving boolean/action controls into a secondary chip row / `ContextActionRail` without slicing `Wand`. | Keep vertical footprint compact enough for `375×667` drawing headroom. | `barless-floating-ui.spec.ts` + visual check at `390×844` |
| **2.5** | **`BUG-RS-004` & `BUG-RS-005`** | High / Med | `apps/studio-web/src/styles.css` (tablet breakpoint), `TopHudBar.tsx`, `useWorkspaceMode.ts` | Pin `color-picker-toggle` & `additional-tools` outside `.toolbox` horizontal scroller below `1024px`; wrap/re-stack `Gesture` + `Palette` + `Timeline & Layers` below `900px`; scale coarse-pointer `.workspace-tablet` tool/HUD hit targets to `>= 40–44px`. | Verify existing `editor.spec.ts` tablet layout assertions (`lines 707+`) continue passing. | Live sweep at `768×1024` & `1024×768`: `clippedRight.length === 0` |

---

### Phase 3 — Desktop Ergonomics, Tool Discoverability, 3D Sync UX & E2E Stabilization
*Target: Clean up desktop clipping, align FX/Settings/Tilemap IA, synchronize 3D yaw camera feedback, and resolve remaining test timeouts.*

| Order | Bug ID | Severity | Primary File(s) | Root Fix Strategy | Regression Risks | Verification Gate |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **3.1** | **`BUG-UI-003`** | Medium | `apps/studio-web/src/styles.css` (`.timeline-toolbar`, `.palette-panel`, `.tile-ws-sidebar`) | Tighten `.timeline-toolbar` spacing / iconize `Select` button (`title="Multi-select layers"`), preserve `PALETTE` title min-width, and adjust Tilemap sidebar CTAs to fit cleanly without ellipsis at `1280×800`. | Verify bottom dock stays `<= 1280px` total width. | Screenshot + `scrollWidth <= clientWidth` at `1280×800` |
| **3.2** | **`BUG-UI-007`** | Low | `SettingsModal.tsx`, `apps/studio-web/src/styles.css` | Expand `.settings-dialog` max-width on desktop to `min(520px, calc(100vw - 24px))` or tighten tab padding/label `"Storage"` so all 5 tabs fit unclipped. | Keep Settings modal clean without horizontal overflow at `320px`. | Screenshot verification at `1280×800` & `320×568` |
| **3.3** | **`BUG-UI-004` & `BUG-TL-003`** | Med / Low | `TextPreviewOverlay.tsx`, `AdditionalToolsModal.tsx`, `styles.css` | Offset `.text-preview-label` cleanly above top dashed border (`translateY(calc(-100% - 6px))`, clamped near top edge) and position default `AdditionalToolsModal` away from active canvas/Preview overlap. | Preserve manual dragged floating panel coordinates. | `text-preview.spec.ts` + `text-handles.spec.ts` |
| **3.4** | **`BUG-ST-004` & `BUG-ST-005`** | Med / Low | `EffectsPanel.tsx:216`, `SettingsModal.tsx` | Allow FX entry triggers to pass/surface Post-FX presets (`+ CRT`) directly (or remember last category), and auto-expand Custom Assets disclosure when a custom font/pack is active. | Keep default clean when unconfigured on small screens. | `compact-controls.spec.ts` + `custom-font.spec.ts` |
| **3.5** | **`BUG-TL-001`** | Medium | `apps/studio-web/src/editor/config/keyboardShortcuts.ts` | Add `ShortcutActionId` bindings for `tool-liquify` and the 5 lighting tools (customizable via Shortcut settings without colliding with existing `B/E/L/R/S/G/I/M/V/H/P/Q`). | Re-validate zero key conflicts in `keyboardShortcuts.test.ts`. | `keyboardShortcuts.test.ts` + `INP-QAK-013` |
| **3.6** | **`BUG-WS-001`** | Medium | `apps/studio-web/src/App.tsx:2930-2933`, `editor.spec.ts` | Unify/reconcile Classic `Tile Brush Palette` vs `TilemapWorkspace` IA expectation (`TIL-ORG-001`) so saved tilemap projects retain direct Tileset/Arrangement organization controls cleanly after reload. | Avoid exposing redundant tilemap editors when editing classic pixel layers. | `editor.spec.ts --grep TIL-ORG-001` + `tileset-tilemap.spec.ts` |
| **3.7** | **`BUG-3D-003` & `BUG-3D-004`** | Medium | `ThreeCanvasViewport.tsx:303`, `PixelTo3dContextualBar.tsx` | Rotate `CAMERA_PRESET_DIRS` by `modelYawQuarterTurns * 90°` around Y so face camera presets follow `Rotate 90°`; add non-intrusive diagnostic hint when `anyFaceDrawn && occupiedVoxelCount === 0` (`"Silhouettes do not overlap in 3D"`). | Keep `3/4` hero framing and empty-canvas (`0` faces drawn) placeholder unchanged. | Visual check with rotated model + disjoint-face repro |
| **3.8** | **`BUG-3D-005`** *(plus perf check for `compact-workspace.spec.ts`)* | Low | `reconstructVolume.ts`, `ThreeCanvasViewport.tsx` | Profile `reconstructDocumentVolumetric` synchronous calls on continuous multi-drag 3D face edits and check software-WebGL overhead in desktop `volumetric-workflow.spec.ts` & multi-viewport `compact-workspace.spec.ts`. | Never delay visible 3D mesh update beyond 1 animation frame after stroke release. | `volumetric-workflow.spec.ts` & `compact-workspace.spec.ts` pass within `< 20s` per test |

---

## 3. Master Verification & Regression Gate Checklist

After completing **each phase**, execute the following automated verification gate before moving to the next phase:

1. **Static & Unit Gate:**
   - `npm run typecheck` (must remain 0 errors)
   - `npm test` (must remain 85/85 files, 517+ tests passing)
2. **Phase-Specific E2E Gate:**
   - **After Phase 0:** `GAL-TLM-002`, `FIO-FMT-005`, `timelapse-recording.spec.ts`, `deep-link.spec.ts`, `adaptive-workspace-panels.spec.ts`, `PX3D-001`, `PX3D-002`.
   - **After Phase 1:** `theme-colors.spec.ts`, `tileset-tilemap.spec.ts`, live CSS contrast (`>= 4.5:1`) & `.mini-button.active` computed style audit.
   - **After Phase 2:** `adaptive-desktop-mobile-workspace.spec.ts`, `barless-floating-ui.spec.ts`, `compact-workspace.spec.ts`, live DOM clipping & `>= 44×44px` sweep across all 6 viewports.
   - **After Phase 3:** Full 41-spec Playwright suite (`npm run test:e2e`) passing with zero regressions across Classic 2D (`DRW`, `LYR`, `ANI`, `CLR`, `FIO`), Tilemap, Pixel-to-3D, and Responsive workflows.
