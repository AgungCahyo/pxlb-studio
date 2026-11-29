# INP-QAK-014 — Default Keyboard Shortcut Key-Binding List

## A. Overview
- **Feature ID**: `INP-QAK-014`
- **Feature Name**: Default keyboard shortcut key-binding list
- **System / Subsystem**: `Input & Gestures` / `Quick Actions & Hardware Keyboard` (`INP-QAK`)
- **Purpose**: Provides a complete, out-of-the-box hardware keyboard shortcut set covering tools, edit/selection, **layer actions**, brush/view controls, timeline/playback, and fixed structural canvas modifiers—alongside a searchable **Default Keyboard Shortcuts** reference overlay (`?`) and per-row factory-default comparison & single-action restore in **Settings → Keyboard**.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/interface-and-gestures/keyboard-shortcuts.md` ("To access the full list of available shortcuts, go to Settings/Keyboard.")

## B. Functionality
- **Complete 30-Action Customizable Default Registry (`keyboardShortcuts.ts`)**:
  - Expands the `SHORTCUT_DESCRIPTORS` registry from 24 to **30** unique out-of-the-box bindings across `SHORTCUT_CATEGORY_ORDER` (`['tools', 'edit', 'layers', 'view', 'timeline']`):
    - **Tools (`tools`, 9)**: Brush (`B`), Eraser (`E`), Line (`L`), Shape (`R`), Selection (`S`), Color bucket (`G`), Eyedropper (`I`), Move (`M`), Hand / Pan (`H`).
    - **Edit & Selection (`edit`, 7)**: Undo (`Ctrl/⌘ + Z`), Redo (`Ctrl/⌘ + Y`), Select all (`Ctrl/⌘ + A`), Copy (`Ctrl/⌘ + C`), Cut (`Ctrl/⌘ + X`), Paste (`Ctrl/⌘ + V`), Free transform (`Ctrl/⌘ + T`).
    - **Layers (`layers`, 6)**: New layer (`Shift + N`), Duplicate active layer (`Shift + D`), Merge layer down (`Shift + M`), Toggle active layer visibility (`Shift + V`), Select layer above (`Alt + ↑`), Select layer below (`Alt + ↓`).
    - **Brush & View (`view`, 5)**: Decrease brush size (`[`), Increase brush size (`]`), Toggle quick menu (`Q`), Toggle No-UI mode (`Tab`), Fit canvas to screen (`Ctrl/⌘ + 0`).
    - **Timeline & Playback (`timeline`, 3)**: Previous frame (`,`), Next frame (`.`), Play / Pause animation (`P`).
  - Formats directional arrow tokens (`ArrowUp` → `↑`, `ArrowDown` → `↓`, `ArrowLeft` → `←`, `ArrowRight` → `→`) consistently in `formatShortcutForDisplay`.
- **Fixed Canvas & Structural Key Registry (`STRUCTURAL_SHORTCUTS`)**:
  - Documents all 9 built-in non-remappable structural/modifier shortcuts: `Space` (temporary Hand/Pan & live shape move), `Shift` (angle/1:1/add constraint), `Alt` (live shape rotate), `Enter` (overlay/polygon commit), `Escape` (cancel/clear/close/exit No-UI), `Delete / Backspace` (clear selection), `V` (alternate Move when Move is `M`), `Ctrl/⌘ + Shift + Z` (alternate Redo when Redo is `Ctrl/⌘ + Y`), and `?` (Default Keyboard Shortcuts reference toggle).
- **Default Keyboard Shortcuts Reference Overlay (`KeyboardShortcutsModal.tsx`)**:
  - Opened anytime on the canvas via `?` (unless overridden by a custom shortcut) or via the **Defaults (?)** button in **Settings → Keyboard**.
  - Displays all 5 customizable categories side-by-side (**Active** vs **Default** keycaps, highlighting customized rows with a **Modified** badge) plus **Canvas & Structural Keys (Fixed)**, live search filtering across action names/keys/categories, **Customize in Settings** navigation, **Reset Defaults**, and capture-phase `Escape` dismissal even while the search input is focused.
- **Per-Row Default Hint & Single-Action Restore + Dynamic Tooltips (`SettingsModal.tsx`, `TopHudBar.tsx`)**:
  - **Settings → Keyboard** displays the new **Layers** category, shows a `Default: <key>` hint beneath any customized or cleared binding alongside a 1-click **↺** restore-default button (`shortcut-restore-${id}`), and dynamically updates `TopHudBar` tool tooltips (e.g., `Brush (B)` → `Brush (K)` when rebound).

## C. User Workflow
1. Press `?` while working on the canvas (or open **Settings → Keyboard** and click **Defaults (?)**) to inspect the full out-of-the-box **Default Keyboard Shortcuts** list across Tools, Edit & Selection, Layers, Brush & View, Timeline & Playback, and Fixed Canvas Keys.
2. Filter actions, keys, or categories in the search box, or press `Escape` to close the reference dialog cleanly.
3. Use out-of-the-box layer shortcuts directly on the canvas (`Shift + N` to add a layer, `Shift + V` to toggle layer visibility, `Alt + ↑` / `Alt + ↓` to step between layers, `Shift + D` to duplicate, `Shift + M` to merge down).
4. In **Settings → Keyboard**, rebind any shortcut; inspect the `Default: ...` indicator next to modified bindings, click **↺** to restore an individual shortcut to its factory default, or click **Reset** / **Reset Defaults** to restore all 30 bindings.

## D. Technical Implementation
- **Registry & Structural List (`apps/studio-web/src/editor/config/keyboardShortcuts.ts:1-166,374-392`)**:
  - Extended `ShortcutCategory` / `ShortcutActionId` with `'layers'` (`layer-new`, `layer-duplicate`, `layer-merge-down`, `layer-toggle-visibility`, `layer-up`, `layer-down`), exported `SHORTCUT_CATEGORY_ORDER`, `StructuralShortcutDescriptor`, and `STRUCTURAL_SHORTCUTS`, and updated `formatShortcutForDisplay` for arrow glyphs.
- **Reference Modal (`apps/studio-web/src/editor/components/KeyboardShortcutsModal.tsx:1-206`)**:
  - Implemented `KeyboardShortcutsModal` with search filtering, Active vs Default dual keycaps, structural key section, Reset Defaults, Customize in Settings switch, and window capture `Escape` dismissal.
- **Runtime Dispatch (`apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts:103-107,119,214,240-245,333-356`)**:
  - Dispatches `layer-new`, `layer-duplicate`, `layer-merge-down`, `layer-toggle-visibility`, `layer-up`, `layer-down`, toggles `shortcutsReferenceOpen` on `?`, and closes `shortcutsReferenceOpen` on `Escape`.
- **Settings, HUD Tooltips & App Integration (`SettingsModal.tsx`, `TopHudBar.tsx`, `App.tsx`, `styles.css`)**:
  - Added `stepEditorLayer` in `App.tsx:565-582` (visual stack traversal using `flattenVisibleLayerTree` / `getAllLayerIdsBottomToTop`), wired layer handlers + `<KeyboardShortcutsModal>` + `requestedTab` tab switching, updated `TopHudBar.tsx:110-198` tooltips, and added `.shortcut-default-hint`, `.shortcut-restore-btn`, and `.shortcuts-ref-*` rules in `styles.css:541-720`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave4.test.ts:210-257`)**:
  - `Default keyboard shortcut key-binding list (INP-QAK-014)`: verifies all 5 categories (`tools`, `edit`, `layers`, `view`, `timeline`) and uniqueness across all 30 factory defaults, validates layer shortcut defaults (`Shift+N`, `Shift+D`, `Shift+M`, `Shift+V`, `Alt+ArrowUp`, `Alt+ArrowDown`), arrow display formatting (`Alt + ↑` / `Alt + ↓`), `matchCustomShortcutAction`, and `STRUCTURAL_SHORTCUTS` coverage.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1679-1759`)**:
  - `INP-QAK-014: default keyboard shortcut reference list, out-of-the-box layer shortcuts, and default-restore hints work end-to-end`: opens the reference modal via `?`, verifies all 5 customizable categories + structural section, searches inside the modal, closes via `Escape` even with search focused, executes `Shift+N` (new layer), paints pixels, toggles visibility (`Shift+V`), steps layers (`Alt+ArrowDown` / `Alt+ArrowUp`), duplicates (`Shift+D`), merges down (`Shift+M`), switches to Settings → Keyboard via **Customize in Settings**, rebinds Brush to `K`, verifies dynamic `TopHudBar` tooltip `Brush (K)` + `Default: B` badge + active/default diff in the reference modal, and restores Brush via `shortcut-restore-tool-brush`.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 246 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly in `603ms`, `dist/assets/index-DWJTYpRn.js` `1,226.72 kB`, `index-bsm0Nds4.css` `77.64 kB`).
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**43 passed (2.3m)**, including `INP-QAK-014` (`5.4s`) and `INP-QAK-013` (`5.2s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — complete 30-action out-of-the-box default key-binding set including layer actions (`Shift+N`, `Shift+D`, `Shift+M`, `Shift+V`, `Alt+↑`, `Alt+↓`), fixed structural shortcuts list (`Space`, `Shift`, `Alt`, `Enter`, `Escape`, `Delete/Backspace`, `V`, `Ctrl/⌘+Shift+Z`, `?`), searchable `?` Default Keyboard Shortcuts reference overlay, dynamic HUD tooltips, per-row `Default:` hints & 1-click restore in Settings → Keyboard, passing unit + Playwright E2E verification, and complete feature documentation.
