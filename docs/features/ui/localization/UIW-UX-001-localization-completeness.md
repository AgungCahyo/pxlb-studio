# UIW-UX-001 — Studio-Wide Localization Completeness (14 Languages)

## A. Overview
- **Feature ID**: `UIW-UX-001`
- **Feature Name**: Studio-wide localization completeness across all 14 supported languages
- **System / Subsystem**: Workspace UI, localization, dialogs, controllers, and runtime messaging
- **Purpose**: Extends `UIW-LOC-001` from the Settings shell and main toolbar to the full studio surface—modals, floating panels, timeline, tileset, palette, color picker, gallery, export studio, keyboard shortcuts, joystick, notifications, status readouts, and undo history commit labels—across all 14 Pixquare languages (`en`, `nl`, `fr`, `de`, `id`, `it`, `ja`, `ko`, `pl`, `pt`, `zh-Hans`, `es`, `th`, `zh-Hant`).
- **Related Feature**: `UIW-LOC-001` (`docs/features/ui/localization/UIW-LOC-001-language-switcher.md`)
- **Dependencies**: `UIW-LOC-001`

## B. Functionality
- Wires the modular translation catalog into `apps/studio-web/src/editor/locale.ts`, merging `262` core keys, `873` `EXTRA_*` keys (`locales/extraKeys.ts` + 13 `extra*.ts` catalogs including newly completed `extraTh.ts` and `extraZhHant.ts`), and `944` `DELTA_*` keys (`locales/deltaKeys.ts` + 13 `delta*.ts` catalogs) for **2,079** keys × **14** locales (**29,106** localized entries).
- Localizes every user-visible component, modal, tooltip, `aria-label`, `title`, placeholder, validation banner, toast notification (`.toast-banner`), status message (`status-message`), and history commit label via `useStudioText()` (React context) and `translateActive()` / `translate()` (non-React controllers, hooks, interaction engines, and config helpers).
- Synchronizes `setActiveStudioLocale(locale)` inside `LocaleProvider` (`localeContext.tsx`) during render and `useEffect` so imperative callers (`translateActive`) always resolve the active studio language immediately on switch and across reload.
- Preserves E2E-expected English strings (`'Timelapse file: {count} {unit}, {width}×{height}'`, `'Preview quick toggle'`, `'Text color'`) while still translating them for all non-English locales.

## C. User Workflow
1. Open **Settings → General → Language** and choose any of the 14 languages (e.g., `Bahasa Indonesia`, `ไทย`, `繁體中文`) or `System language`.
2. Open the main toolbar, corner toggles (`toggle-symmetry`, `toggle-reference`), `SelectionOptionsBar`, `TimelinePanel`, `TilesetPanel`, `FloatingPanels`, `AdditionalToolsModal`, `ColorPickerModal`, `ExportModal`, `GalleryOverlay`, `LayerDialogs`, `CanvasToolsDialogs`, `HandyJoystick`, `QuickActionMenu`, or `KeyboardShortcutsModal`.
3. Every visible label, ARIA name, placeholder, and toast/status notification reflects the chosen locale and persists across reloads.

## D. Technical Implementation
- **Catalogs & Locale Engine**:
  - `apps/studio-web/src/editor/locale.ts` — merges `EN`/locale base catalogs with `EXTRA_*` and `DELTA_*`, exposes `translate`, `translateActive`, `setActiveStudioLocale`, `getActiveStudioLocale`, `STUDIO_MESSAGE_IDS`, and `CATALOGS`.
  - `apps/studio-web/src/editor/locales/extraKeys.ts` + `extra{De,Es,Fr,Id,It,Ja,Ko,Nl,Pl,Pt,Th,ZhHans,ZhHant}.ts` (added `extraTh.ts` and `extraZhHant.ts`).
  - `apps/studio-web/src/editor/locales/deltaKeys.ts` + `delta{De,Es,Fr,Id,It,Ja,Ko,Nl,Pl,Pt,Th,ZhHans,ZhHant}.ts` (newly created studio delta catalogs covering remaining dialogs, rails, controllers, interaction engines, `pxtl.ts`, tileset slice-offset ARIA labels, and `'addTools.text.colorAria'`).
  - `apps/studio-web/src/editor/localeContext.tsx` — `LocaleProvider` and `useStudioText()`.
- **UI Components & Modals** (25+ files wired with `useStudioText` / `translateActive`):
  - `apps/studio-web/src/App.tsx`, `AdditionalToolsModal.tsx`, `CanvasToolsDialogs.tsx`, `ColorPickerModal.tsx`, `ExportModal.tsx`, `FloatingPanels.tsx`, `FloatingToolPanel.tsx`, `GalleryOverlay.tsx`, `HandyJoystick.tsx`, `KeyboardShortcutsModal.tsx`, `LayerDialogs.tsx`, `QuickActionMenu.tsx`, `SelectionOptionsBar.tsx`, `SettingsModal.tsx`, `SliderPopovers.tsx`, `TextPreviewOverlay.tsx`, `TilesetPanel.tsx`, `TimelinePanel.tsx`, plus workspace modules (`CanvasViewportOverlays.tsx`, `CommunityBridge.tsx`, `ContextActionRail.tsx`, `LeftSliderRail.tsx`, `SecondaryToolsModalStack.tsx`, `StatusBarAndPopovers.tsx`, `TopHudBar.tsx`, `WorkspaceModals.tsx`).
- **Controllers, Hooks, Config & Format Helpers**:
  - `workspaceDefaults.ts`, `keyboardShortcuts.ts`, `joystickSlots.ts`, `canvasLimits.ts`, `customFont.ts`, `pxtl.ts`, `numericDraft.ts`, `useToolAndWorkspaceState.ts`, `useEditorHistory.ts`, `usePaletteController.ts`, `useReferenceBoardController.ts`, `useExportImportController.ts`, `useSelectionClipboard.ts`, `useTimelineController.ts`, `useLayerController.ts`, `useStorageAndFileSync.ts`, `useViewportZoomPan.ts`, `useOverlaySessions.ts`, `useStrokeEngine.ts`, `usePointerAndGestureController.ts`, `useCommunityBridge.ts`.

## E. Testing & Verification Results
- **Unit & Static Checks (`npm run check && npm run build`)**:
  - `tsc`: 0 errors (`tsconfig.json` and `apps/studio-web/tsconfig.json`).
  - `guard:boundaries`: 0 violations (`packages/document`, `packages/engine`).
  - **Vitest**: **51 test files / 355 tests passed**, including `apps/studio-web/src/editor/locale.test.ts` verifying all 14 languages have non-empty translations for all **2,079** message keys and matching `{var}` placeholders between `en` and every other locale.
  - **Production Build**: `vite build` clean (751ms).
  - **Applet Compile & Lint**: `compile_applet` and `lint_applet` co-executed and passed cleanly.
- **Playwright E2E Suite (115 tests across all 23 `.spec.ts` files)**:
  - `e2e/language.spec.ts` (`UIW-LOC-001` / `UIW-UX-001`): **1/1 passed** (covers `en`, `id`, `th`, `zh-Hant`, Settings tabs, Canvas tab, New Document, Export Studio, Gallery, corner toggles, `SelectionOptionsBar`, `.toast-banner`, reload persistence, and return to `en`).
  - `e2e/editor.spec.ts`: **57/57 passed** (Part 1: 29/29; Part 2: 28/28, including `FIO-FMT-005`).
  - Remaining 21 spec files (Batches A & B, plus re-verification of `floating-panel-controls.spec.ts` 4/4 and `language.spec.ts` 1/1 after final fix): **57/57 passed** (`115/115` total across all 23 spec files).

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**:
  - Internal history initialization sentinel `'Document opened'` (`history.ts` / `useEditorHistory.ts`), internal parser `Error` throws, `deepLink.ts` error strings asserted by `deepLink.test.ts`, and the export watermark badge literal `'Made with PXLB'` (`FIO-EXP-007`) remain intentionally fixed in English.
