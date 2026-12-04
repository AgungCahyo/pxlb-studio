# Adaptive Workspace & Panel Management Implementation Report

## Summary
PXLB Studio previously featured persistent bottom dock panels (`gesture`, `palette`, `timeline`) that could be collapsed and reordered, but their visibility, layout configuration, and workspace view modes (2D vs 3D) were tightly coupled. This update evolves the workspace into a modular, adaptive panel management system without introducing a redundant second docking system.

---

## 1. Architectural Highlights

### A. Independent Panel Visibility vs. Collapse State
- Visibility (`show` / `hide` / `restore`) is cleanly separated from collapse state (`collapsedPanels`).
- Hidden panels are completely unmounted from the DOM rather than remaining collapsed.
- When all bottom panels are hidden, `.workspace` receives `.no-bottom-dock` and `--dock-effective-height: 0px`, reclaiming 100% of the canvas/viewport area.
- When a panel is unhidden, its previous collapsed state is preserved.

### B. Independent 2D and 3D Workspace Layout Profiles
- Two independent layout profiles (`'2d'` and `'3d'`) are stored under `WorkspacePreferences.workspaceProfiles` (`WORKSPACE_PROFILES_VERSION = 2`).
- `'split'` dual-view inherits the 2D editing layout profile.
- **2D Defaults**: `gesture`, `palette`, and `timeline` visible and open; `reference` hidden; `previewOpen: null` (responsive auto: desktop visible, mobile hidden); `contextOpen: true`.
- **3D Defaults**: Clean 3D viewport — `gesture`, `palette`, `timeline`, and `reference` hidden; `previewOpen: false`; `contextOpen: false`.
- Any panel customizations made in 3D (e.g. enabling Floating Preview, Symmetry, or Timeline above the 3D stage) remain isolated to the 3D profile and do not pollute the 2D workspace.
- Per-profile Reset action restores the active profile defaults without affecting other profiles.

### C. Workspace Clutter Reorganization
- Consolidated legacy redundant toggles:
  - Removed 3 permanent `.corner-toggle` floating buttons from `App.tsx` (`toggle-symmetry`, `app.openPreviewAria`, `toggle-reference`).
  - Removed duplicate Preview toggle from the right Context Action rail (`ContextActionRail.tsx`).
- Created a single unified trigger in the Top HUD (`data-testid="workspace-panels-btn"`) opening `WorkspacePanelsPopover` (`data-testid="workspace-panel-manager"`).
- Keyboard accessible reorder controls (`panel-move-up-*`, `panel-move-down-*`), collapse toggles (`panel-collapse-*`), and visibility toggles (`panel-vis-*`).

### D. Strict Project Data Isolation
- Panel layout, visibility, and profiles are persisted in `localStorage` (`pxlb.studio.prefs.v1`) under `WorkspacePreferences`.
- Zero UI state is serialized into `.pxlb` project files or `ProjectDocument`. Project documents remain strictly pixel and layer data.

---

## 2. Localization Parity
Added 18 new localization keys under `panelManager.*` across all 14 supported languages with exact `{panel}` and `{profile}` placeholder interpolation:
- English (`en`), Dutch (`nl`), French (`fr`), German (`de`), Indonesian (`id`), Italian (`it`), Japanese (`ja`), Korean (`ko`), Polish (`pl`), Portuguese (`pt`), Simplified Chinese (`zh-Hans`), Spanish (`es`), Thai (`th`), Traditional Chinese (`zh-Hant`).

---

## 3. Responsive Touch & Viewport Verification
- **Desktop (1440×900, 1280×800)**: Clean consolidated HUD, floating panels float cleanly above canvas and 3D stage with proper z-indices (`preview: 9`, `reference: 10`, `popover: 50`).
- **Tablet (768×1024)**: Reclaimed top/bottom offsets, dock handles do not overlap controls, zero horizontal overflow.
- **Mobile (390×844)**:
  - Single column dock when non-timeline panels are hidden.
  - Panel manager action buttons styled with crisp bevel buttons and touch targets `>= 44px`.
  - Stacking index `z-index: 50` sits above toast banners.

---

## 4. Verification Evidence
- `npm run check`: **Passed** (TypeScript typecheck across root & `@pxlb/studio-web`, boundaries check, **62 test files, 441 tests** passed).
- `npm run build:web`: **Passed** (Vite production bundle built cleanly in 1.32s).
- `adaptive-workspace-panels.spec.ts`, `community-themes.spec.ts`, `ia-consolidation.spec.ts`, `interaction-polish.spec.ts`, `numeric-input.spec.ts`: **Passed** (16/16 tests green).
- Full Playwright E2E suite across all 30 spec files (`editor.spec.ts` 64/64 tests plus all feature and regression specs including `text-handles`, `text-manipulation`, `text-preview`, `bottom-dock-customization`, `compact-workspace`, `panel-interactions`, `language`, `tool-panels`): **Passed**.
