# SEL-CLP — Lossless Pixel Clipboard v2 & Non-Destructive Floating Paste

## A. Overview
- **Feature IDs**: `SEL-CLP-001`, `SEL-CLP-002`, `SEL-CLP-003`
- **System / Subsystem**: `Selection` / `Clipboard & Floating Paste` (`SEL-CLP`)
- **Purpose**: Provides lossless pixel-level Copy, Cut, Paste, Clear, and Duplicate (`Mod+J`) across both `indexed8` and `rgba8` documents with semi-transparent alpha preservation, off-canvas pixel retention, deterministic OS vs. internal clipboard arbitration, `localStorage` persistence, and a non-destructive interactive floating paste preview session.

## B. Functionality
- **Lossless Clipboard Data Model (`PixelClipboard` v2)**:
  - Stores exact `indexed8` palette indices (`paletteId` + `indices`) alongside full `rgbaData` (retaining semi-transparent alpha `< 255`), optional selection `mask`, `originX`/`originY` coordinates, and `offCanvasPixels`/`offCanvasCoords` (`copySelectionFromWorking`, `pasteClipboardIntoWorking`, `applyClipboardToMaterializedCel`, `verifyCutCopyCompleteness`).
  - Persists v2 payloads safely to `localStorage` (`pxlb.studio.clipboard.v1` via `savePersistedClipboard` / `loadPersistedClipboard`) with graceful `QuotaExceededError` fallback notifications (`msg.quotaClipboardFailed`, `msg.clipboardQuotaFallback`).
  - Clears saved shared clipboard cleanly via `clearSavedClipboard`.
- **Deterministic OS vs. Internal Clipboard Arbitration**:
  - `arbitratePasteCandidate` and `computeRgbaFingerprint` (`useSelectionClipboard.ts`) compare OS clipboard PNG pixels against internal clipboard fingerprints so internal metadata (`indexed8` indices, `mask`, `originX/Y`, `offCanvasPixels`) is preserved whenever the OS clipboard matches the last internal copy/cut, while external OS PNG pastes import cleanly into `rgba8`.
- **Non-Destructive `FloatingPasteSession`**:
  - Activated by Paste or Duplicate Selection (`Mod+J`, `sel-duplicate`, `ctx-sel-duplicate`).
  - Supports pointer/touch drag (`floating-paste-move-area`), affine scale & rotation handles plus optional 4-corner perspective warp (`floating-paste-transform`, `floating-paste-perspective-toggle`), arrow key nudging (`1px` or `Shift+Arrow` `8px`), `Enter` / Apply (`floating-paste-apply`) commit, and `Escape` / Cancel (`floating-paste-cancel`) / `Undo` (`Mod+Z`) clean cancellation.
  - `useEditorCanvasRenderer` (`livePreviewPixelsRef`) preserves live floating paste pixels on canvas across React layout updates, and `ClampedTransformToolbar` keeps the floating action toolbar inside mobile and desktop viewport bounds.

## C. Technical Implementation
- `apps/studio-web/src/editor/model.ts`: `PixelClipboard` v2 copy/paste/apply helpers and off-canvas retention.
- `apps/studio-web/src/editor/persistence.ts`: `PersistedPixelClipboard` v2 base64 serialization and quota-safe storage.
- `apps/studio-web/src/editor/controllers/useSelectionClipboard.ts`: `FloatingPasteSession` lifecycle, `arbitratePasteCandidate`, `computeRgbaFingerprint`, `verifyCutCopyCompleteness`, Copy/Cut/Paste/Duplicate/Clear handlers.
- `apps/studio-web/src/editor/pixquareTools.ts`: `applyClipboardTransformToMaterializedCel`.
- `apps/studio-web/src/editor/components/SelectionOptionsBar.tsx`, `ContextActionRail.tsx`, `CanvasViewportOverlays.tsx`: UI buttons (`sel-copy`, `sel-cut`, `sel-paste`, `sel-duplicate`, `sel-clear`, `ctx-sel-duplicate`, `floating-paste-*`).
- `apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts`: `Mod+J` duplicate, arrow/Shift+arrow nudging, `Enter` commit, `Escape`/`Mod+Z` cancel.
- `apps/studio-web/src/editor/locales/clipboardCatalogs.ts`: 14-language localization parity.

## D. Testing & Verification
- **Unit & Localization Tests**:
  - `apps/studio-web/src/editor/wave3.test.ts` — origin coordinate preservation and in-place paste-after-deselect roundtrip.
  - `apps/studio-web/src/editor/wave4.test.ts` — `Mod+J` (`edit-duplicate`) shortcut registration, polygon dedupe, off-canvas pixel filtering.
  - `apps/studio-web/src/editor/locale.test.ts` — 14-language localization completeness.
- **Playwright E2E (`apps/studio-web/e2e/selection-clipboard.spec.ts`)**:
  - Desktop (`1280×800`): `indexed8` Copy/Cut/Paste/Duplicate (`Mod+J` & buttons)/Clear, `FloatingPasteSession` drag/scale/rotate/perspective handles, arrow/`Shift+Arrow` nudging, `Enter` commit, `Escape`/`Undo` cancel, and `Undo` revert after commit.
  - Desktop (`1280×800`, `rgba8`): 50% opacity semi-transparent alpha roundtrip fidelity and `PersistedPixelClipboard` v2 `localStorage` inspection.
  - Mobile Touch (`390×844`, `hasTouch: true`): touch selection, `sel-duplicate`, viewport-clamped `floating-paste-toolbar`, pointer drag + Apply commit, and tools-sheet `ContextActionRail` controls with zero horizontal overflow.

## E. Completion
- **Status**: `VERIFIED`
