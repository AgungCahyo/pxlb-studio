# INP-QAK-013 — Customizable Hardware Keyboard Shortcuts

## A. Overview
- **Feature ID**: `INP-QAK-013`
- **Feature Name**: Customizable hardware keyboard shortcuts
- **System / Subsystem**: `Input & Gestures` / `Quick Actions & Hardware Keyboard` (`INP-QAK`)
- **Purpose**: Enables artists using a hardware keyboard to inspect, search, customize, clear, conflict-resolve, persist, and reset all core workspace, tool, edit, view, and timeline keyboard shortcuts inside **Settings → Keyboard**.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/interface-and-gestures/keyboard-shortcuts.md` ("Pixquare supports a fully customizable keyboard shortcut system. To access the full list of available shortcuts, go to Settings/Keyboard.")

## B. Functionality
- **Customizable Shortcut Registry (`keyboardShortcuts.ts`)**:
  - Defines **24** customizable `ShortcutActionId` entries grouped into 4 categories (`tools`, `edit`, `view`, `timeline`):
    - **Tools (`tools`)**: Brush (`B`), Eraser (`E`), Line (`L`), Shape (`R`), Selection (`S`), Color bucket (`G`), Eyedropper (`I`), Move (`M`), Hand / Pan (`H`).
    - **Edit & Selection (`edit`)**: Undo (`Mod+Z`), Redo (`Mod+Y`), Select all (`Mod+A`), Copy (`Mod+C`), Cut (`Mod+X`), Paste (`Mod+V`), Free transform (`Mod+T`).
    - **Brush & View (`view`)**: Decrease brush size (`[`), Increase brush size (`]`), Toggle quick menu (`Q`), Toggle No-UI mode (`Tab`), Fit canvas to screen (`Mod+0`).
    - **Timeline & Playback (`timeline`)**: Previous frame (`,`), Next frame (`.`), Play / Pause animation (`P`).
  - Canonicalizes modifier tokens (`Ctrl`/`Control`/`Cmd`/`Meta` → `Mod`, `Alt`, `Shift`) in `Mod+Alt+Shift+<Key>` order, normalizes single letters to uppercase, maps `'+'` safely to `'Plus'` internally, and renders human-readable labels via `formatShortcutForDisplay` (`Mod` → `Ctrl/⌘`, `Plus` → `+`, `''` → `Unassigned`).
  - Rejects modifier-only keys (`Shift`, `Control`, `Alt`, `Meta`, `AltGraph`, `CapsLock`) and reserved bare structural keys (`Escape`, `Enter`, `Space`, `Backspace`, `Delete`) via `shortcutFromKeyboardEvent` / `normalizeShortcutBinding`.
- **Conflict Resolution & Minimal Override Storage (`keyboardShortcuts.ts`, `workspaceDefaults.ts`)**:
  - `assignShortcutBinding` prevents duplicate assignments across actions by automatically clearing any conflicting action to `''` (`Unassigned`) and returning `clearedActionId` so the UI notifies the artist.
  - `extractShortcutOverrides` and `normalizeKeyboardShortcutsPref` store only non-default overrides (including `''` when a default shortcut is explicitly cleared) under `WorkspacePreferences.keyboardShortcuts`, keeping `DEFAULT_PREFS.keyboardShortcuts = {}` compact and resilient against malformed persisted values via `normalizeWorkspacePrefs`.
- **Settings → Keyboard UI & Key Capture (`SettingsModal.tsx`, `styles.css`)**:
  - Adds a **Keyboard** tab (`data-testid="settings-tab-keyboard"`) and `[data-testid="settings-keyboard-panel"]` inside `SettingsModal` with live action/key search (`data-testid="shortcuts-search"`), global **Reset** button (`data-testid="shortcuts-reset-all"`), categorized rows (`shortcut-row-${id}`), interactive keycap capture buttons (`shortcut-bind-${id}` showing `Press key...`), and per-action **Clear** (`×`) buttons (`shortcut-clear-${id}`).
  - Uses a capture-phase `window` `keydown` listener while capturing (`capturingActionId !== null`) alongside `onCaptureStateChange(true)` so `Escape` cancels key capture cleanly without closing the Settings modal and captured key combos never fire underlying canvas tools or undo/redo actions.
- **Runtime Shortcut Dispatch & Playback Wiring (`useKeyboardShortcuts.ts`, `App.tsx`)**:
  - `matchCustomShortcutAction(event, shortcutMap)` resolves pressed key combos against `resolveKeyboardShortcuts(prefs.keyboardShortcuts)`.
  - Preserves legacy convenience aliases (`V` → `tool-move`, `Mod+Shift+Z` → `edit-redo`) only while `tool-move` (`M`) and `edit-redo` (`Mod+Y`) remain on their factory defaults, preventing phantom alias hits once customized or cleared.
  - Suppresses global shortcut/paste dispatch whenever `shortcutCaptureActive` is active, keeps structural canvas controls (`Escape`, `Enter` overlay commit, selection `Delete`/`Backspace`, `Space` pan/move modifier, `Alt` live shape rotate) intact, and adds customizable `playback-toggle` (`onTogglePlayback`) support.

## C. User Workflow
1. Open **Settings** from the top-left HUD and switch to the **Keyboard** tab.
2. Browse actions by category (**Tools**, **Edit & Selection**, **Brush & View**, **Timeline & Playback**) or filter by action name or key name in the **Search actions or keys...** input.
3. Click an action's keycap button (for example `B` on **Brush tool**) until it displays **`Press key...`**, then press the desired key or modifier combo (or press `Escape` to cancel without changing anything).
4. If the chosen combo already belongs to another action (such as assigning `E` to **Brush tool**), the conflicting action (**Eraser tool**) is automatically cleared to **`Unassigned`** with a toast notice.
5. Click `×` next to any row to unassign a shortcut, or click **Reset** at the top of the Keyboard tab to restore all factory defaults; custom bindings persist across reloads in `localStorage` workspace preferences.

## D. Technical Implementation
- **Shortcut Schema, Parser & Conflict Helpers (`apps/studio-web/src/editor/config/keyboardShortcuts.ts:1-326`)**:
  - `ShortcutCategory`, `ShortcutActionId`, `SHORTCUT_DESCRIPTORS`, `SHORTCUT_CATEGORY_LABELS`, `DEFAULT_KEYBOARD_SHORTCUTS`, `normalizeShortcutBinding`, `shortcutFromKeyboardEvent`, `formatShortcutForDisplay`, `resolveKeyboardShortcuts`, `extractShortcutOverrides`, `normalizeKeyboardShortcutsPref`, `findShortcutAction`, and `assignShortcutBinding`.
- **Workspace Preferences Normalization (`apps/studio-web/src/editor/config/workspaceDefaults.ts:10-11,201-227,252`)**:
  - `normalizeWorkspacePrefs` sanitizes `prefs.keyboardShortcuts` via `normalizeKeyboardShortcutsPref`; sets `DEFAULT_PREFS.keyboardShortcuts = {}`.
- **Settings → Keyboard Tab & Capture Modal (`apps/studio-web/src/editor/components/SettingsModal.tsx:3-20,54,90-91,120-179,210,835-930`)**:
  - `WorkspacePreferences.keyboardShortcuts`, capture-phase keydown handler, search filtering, per-row bind/clear buttons, and reset control.
- **Global Shortcut Hook (`apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts:10-18,67-86,115,146-359`)**:
  - `matchCustomShortcutAction`, `UseKeyboardShortcutsParams` (`keyboardShortcuts`, `shortcutCaptureActive`, `onTogglePlayback`), capture guard in `onPaste`/`onKeyDown`, and resolved `switch (action)` dispatch across all 24 customizable actions.
- **App Integration (`apps/studio-web/src/App.tsx:96,564-565,595,984-985`)**:
  - Holds `shortcutCaptureActive` state, connects `ws.prefs.keyboardShortcuts` and `setIsPlaying` to `useKeyboardShortcuts`, and passes `onCaptureStateChange={setShortcutCaptureActive}` and `onNotify={ws.notify}` to `<SettingsModal>`.
- **Styles (`apps/studio-web/src/styles.css:426-565`)**:
  - Widened `.settings-popover` (`min(352px, calc(100vw - 16px))`) for 6 tabs plus `.shortcuts-toolbar`, `.shortcuts-search`, `.shortcuts-category*`, `.shortcut-row`, `.shortcut-keycap` (`.capturing` / `.unassigned`), and `.shortcut-clear-btn`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave4.test.ts:109-209`)**:
  - `Customizable hardware keyboard shortcuts (INP-QAK-013)`: verifies uniqueness of all 24 factory defaults, modifier/plus normalization & display formatting, `KeyboardEvent` combo extraction + rejection of bare modifiers & reserved structural keys, automatic conflict clearing (`assignShortcutBinding`), minimal override extraction & invalid pref sanitization (`normalizeWorkspacePrefs`), runtime action matching (`matchCustomShortcutAction`), and legacy `V` / `Mod+Shift+Z` fallback suppression after explicit rebinds.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1441-1529`)**:
  - `INP-QAK-013: custom hardware keyboard shortcuts rebind, resolve conflicts, persist across reload, clear, and reset to defaults`: opens Settings → Keyboard, verifies factory keycaps & live search filtering, rebinds Brush to `e` (verifying Eraser becomes `Unassigned` and active tool Eyedropper does not change during capture), verifies `Escape` cancels capture without closing Settings, clears Line (`Unassigned`), rebinds Undo to `Alt+z`, confirms unbound keys no longer fire while `e` activates Brush and `Alt+z` undoes a painted pixel (`Control+z` ignored), reloads the page to confirm persistence, clicks **Reset** to restore defaults, and verifies `e` switches back to Eraser.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 242 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly in `692ms`, `dist/assets/index-eo8sQel4.js` `1,213.91 kB`).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**41 passed (2.3m)**, including `INP-QAK-013` (`5.9s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — Settings → Keyboard tab with searchable categorized shortcut list (`24` actions), live keycap capture with Escape cancel & reserved-key protection, automatic conflict clearing & toast feedback, per-action clear (`Unassigned`) and Reset to defaults, legacy fallback guarding (`V` / `Mod+Shift+Z`), `localStorage` persistence across reloads, unit + Playwright E2E verification, and complete feature documentation.
