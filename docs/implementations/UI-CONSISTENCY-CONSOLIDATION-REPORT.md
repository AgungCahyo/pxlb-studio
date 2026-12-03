# PXLB Studio — UI Consistency & Workspace Consolidation Report

**Milestone:** UI/UX Consistency & Compaction  
**Scope:** `apps/studio-web` (2D Pixel Workspace, 3D Workspace, Modals, Settings, Color Pickers, Pages)  
**Status:** Implemented & Verified  

---

## Phase 1 — UI Consistency Audit Findings

### Priority P0 — Stacking Contexts, Modals & Portals
1. **`SettingsModal` trapped inside `<TopHudBar>` (`App.tsx`)**:
   - **Resolved**: Decoupled `<SettingsModal>` out of `<TopHudBar>` in `App.tsx`, portaled via `getStudioPortalTarget()` with fixed anchor positioning, topmost Escape dismissal, and trigger focus restoration while preserving `getByTestId('settings')` toggle behavior.
2. **Blocking dialogs without root portals or unified modal lifecycle**:
   - **Resolved**: Added `StudioModal.tsx` (`getStudioPortalTarget()`, LIFO Escape stack, backdrop click handling, initial focus, and trigger focus restoration) and migrated `ExportModal`, `CanvasToolsDialogs`, `KeyboardShortcutsModal`, `OnboardingModal`, `LayerDialogs`, `WorkspaceModals`, `GalleryOverlay` (modal mode), and `TilesetPanel` sub-modals.
3. **Scattered ad-hoc `z-index` scale (`styles.css`)**:
   - **Resolved**: Unified strict CSS custom property layering (`--z-canvas` through `--z-drag`: `--z-backdrop: 90`, `--z-modal: 100`, `--z-color-picker: 120`, `--z-toast: 140`, `--z-drag: 150`) and preserved `.three-preview-pane` below 2D/3D floating overlays (`--z-canvas + 4`).

### Priority P1 — Color Picker Unification & Browser Native Elimination
4. **Native `<input type="color">` UI in 3D Character & Create Project flows**:
   - **Resolved**: Replaced interactive native color inputs in `CharacterReconstructionSection.tsx` and `CreateProjectPage.tsx` with `StudioColorField` (retaining `.hidden-color-input` with `pointer-events: none` on `create-bg-color` for automated test `.fill()` compatibility).
5. **`ColorPickerModal` capability gaps**:
   - **Resolved**: Portaled via `getStudioPortalTarget()`, isolated nested Escape handling in capture phase with focus return, added editable numeric RGB inputs (spinner-free `.channel-number-input`), native `EyeDropper` sampling button when supported, and deduplicated palette quick-swatches.

### Priority P1 — Settings Consolidation & Information Hierarchy
6. **`SettingsModal.tsx` defaults & grouping**:
   - **Resolved**: Changed initial tab to `'general'` and structured `General`, `Canvas`, and `Features` tabs using scoped `.studio-section` blocks (`App`, `Workspace Profile`, `Project`) with `.studio-scope-tag` badges; fixed `.icon-pack-search` column-flex sizing.

### Priority P2 — Shared Components & Cross-Workspace Visual Cohesion
7. **Duplicate danger button & modal header classes**:
   - **Resolved**: Unified spacing/radii/height tokens, consolidated `.button-danger` / `.danger-btn`, replaced `backdrop-filter: blur(6px)` on 3D HUD bars with crisp bevel panel surfaces, aligned `.three-side-panel-header` with `.dock-head`, clamped `.tileset-export-dialog` height, and visually verified desktop (`1440x900`) and mobile (`390x844`) layouts.

---

## Implementation Checklist
- [x] Phase 1: Complete Studio UI audit and report
- [x] Phase 2: Unify design tokens and layering scale (`styles.css`)
- [x] Phase 3: Build centralized modal and portal layer (`StudioModal.tsx`, decoupled `SettingsModal`, blocking dialogs)
- [x] Phase 4: Upgrade PXLB color picker everywhere (`ColorPickerModal`, `StudioColorField`, 3D Character & Create Project)
- [x] Phase 5: Consolidate settings and workspace hierarchy (`SettingsModal`)
- [x] Phase 6: Unify buttons, headers, and responsive layout (`styles.css`, 2D/3D controls)
- [x] Phase 7: Verify builds, E2E suites, and visual states

---

## Verification Summary
- **Static & Unit Suite**: `npm run check && npm run build` (`tsc`, `guard:boundaries`, 61 Vitest files / 434 tests including 14-locale parity, Vite production build).
- **Playwright E2E**:
  - Passed 18/18 across `color-picker.spec.ts`, `compact-workspace.spec.ts`, `floating-panel-controls.spec.ts`, `panel-interactions.spec.ts`, `language.spec.ts`, `theme-colors.spec.ts`, and `adaptive-workspace-panels.spec.ts` (3/3 after z-index layering alignment).
  - Passed 27/27 across `adaptive-workspace-panels.spec.ts`, `icon-pack.spec.ts`, `custom-font.spec.ts`, `bottom-dock-customization.spec.ts`, `production-workflow.spec.ts`, `compact-controls.spec.ts`, `tool-panels.spec.ts`, and `floating-windows.spec.ts`.
  - Passed 4/4 in `storage-location.spec.ts`.
  - Passed 13/14 targeted tests in `editor.spec.ts` (`DUAL-2D3D-001`, `DUAL-2D3D-002`, `BEVEL-ML-001`, `THREE-UX-001`, `CHAR-3D-001`, `CHAR-3D-002`, `INP-QAK-014`, `UIW-LAY-009`, `UIW-LAY-011`, `GAL-TLM-002`, `INP-ACC-002`, `TIL-IMP-002`, responsive layout; pre-existing `HYBRID-2D3D-001` worker poll race when switching Lathe->Inflate left untouched outside UI scope).
- **Visual Inspection**: Verified desktop (`1440x900`) and mobile (`390x844`) states across 2D workspace, RGB color picker, Settings modal, Workspace Panels popover, 3D Object Inspector, 3D Character Color Picker, and Export modal with zero console/page errors and zero horizontal overflow.
