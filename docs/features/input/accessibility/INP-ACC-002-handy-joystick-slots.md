# INP-ACC-002 — Handy Joystick Radial Quick-Action Menu (up to 6 slots)

## A. Overview
- **Feature ID**: `INP-ACC-002`
- **Feature Name**: Handy Joystick radial quick-action menu (up to 6 slots)
- **System / Subsystem**: Input, Gestures & Shortcuts / Accessibility & Assist Modes
- **Purpose**: Gives the floating Handy Joystick up to six user-chosen quick actions so one-thumb or stylus use can invoke tools and edits without leaving the canvas.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/additional-features/handy-joystick.md` ("After enabling it, we'll see the list of actions. We can add up to 6 actions to the joystick.")

## B. Functionality
- **Slot model (`joystickSlots.ts`)**: Six slots. Each slot is one catalog action or empty (`None`). Factory slots are Undo, Redo, Eyedropper, Eraser, Flip H, and Fit View. Missing prefs restore that factory list. An explicit array is trimmed or padded to six entries, and unknown values become empty slots.
- **Action catalog**: Undo, Redo, Brush, Eraser, Eyedropper, Line, Fill, Selection, Move, Pan, Flip H, Flip V, and Fit View. These map to existing editor commands.
- **Settings → Features**: Enabling **Handy Joystick** reveals the six slot menus and **Reset joystick slots**.
- **On-canvas wheel**: The joystick action row shows only filled slots, in order. The existing nudge pad stays available. Its center button remains Fit View. Collapsing the radial row still hides the action buttons.

## C. User Workflow
1. Open **Settings → Features** and enable **Handy Joystick**, or open **Additional tools → Handy Joystick**.
2. With the joystick enabled, set each of the six slots to an action or **None**.
3. Use the action buttons on the floating joystick. Empty slots are omitted.
4. Click **Reset joystick slots** to restore the factory six actions. The choice is stored with the other workspace preferences and survives reload.

## D. Technical Implementation
- `apps/studio-web/src/editor/config/joystickSlots.ts` — catalog, factory slots, `normalizeJoystickSlots`, `activeJoystickActions`.
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — `WorkspacePreferences` normalization and `DEFAULT_PREFS.joystickSlots`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — Features tab slot editors (`joystick-slot-0` … `joystick-slot-5`, `joystick-slots-reset`).
- `apps/studio-web/src/editor/components/HandyJoystick.tsx` — renders the filled slots.
- `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx` — dispatches each action to undo, redo, tool selection, fit view, or horizontal/vertical cel flip.
- `apps/studio-web/src/styles.css` — `.joystick-slot-config`.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/wave1.test.ts`, describe `Handy joystick quick-action slots (INP-ACC-002)`): factory defaults, unknown/extra entry cleanup, empty explicit list, and `normalizeWorkspacePrefs` identity for untouched defaults.
- **Playwright** (`apps/studio-web/e2e/editor.spec.ts`, `INP-ACC-002`): default six buttons, live reassignment of slot 1 to Brush and slot 6 to None, Brush activation from the wheel, reload persistence, and reset back to Undo / Fit View.
- **Regression**: `e2e/panel-interactions.spec.ts` still closes and collapses the joystick.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Drag-to-reposition already exists. The per-action **Reset after** behavior is `INP-ACC-003` and is not part of this feature. The nudge-pad center button stays Fit View and is separate from the six slots. Joystick visibility itself is session state; only the slot list is persisted.
