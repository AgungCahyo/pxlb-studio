# INP-ACC-003 — Handy Joystick Reset After and Drag Repositioning

## A. Overview
- **Feature ID**: `INP-ACC-003`
- **Feature Name**: Handy Joystick 'Reset after' and drag repositioning
- **System / Subsystem**: Input, Gestures & Shortcuts / Accessibility & Assist Modes
- **Purpose**: Lets a joystick action stay active only while it is held, and lets the artist drag the joystick header to move the panel out of the way.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/additional-features/handy-joystick.md` ("Some actions have the Reset after option, when this is enabled, releasing the joystick will revert the effect of the action and vice versa. To reposition this joystick, long-press on it and then drag it to the desired position.")
- **Dependency**: `INP-ACC-002`

## B. Functionality
- **Reset after**: Each of the six slots has a **Reset after** checkbox in Settings → Features. Empty slots disable the checkbox. While the box is checked, pressing the action applies it and releasing it reverts it.
  - Tool actions restore the tool that was active before the press.
  - Undo reverts with Redo, and Redo reverts with Undo, only when that history step was available.
  - Flip horizontal and Flip vertical revert with Undo.
  - Fit View restores the zoom, pan, and canvas rotation from before the press.
  - With Reset after off, the action remains after release.
- **Reposition**: Drag the joystick header (not the d-pad or action buttons) to move the panel. The drag starts immediately, like other floating windows. The new position stays inside the viewport and is stored with workspace preferences. Collapse and close still click immediately. The joystick participates in the shared floating stacking order, so dragging or clicking it brings it in front of other windows.

## C. User Workflow
1. Enable **Handy Joystick** and choose an action for a slot.
2. Check **Reset after** on that slot.
3. Press and hold the action on the joystick. Release to return to the previous tool, view, or history state.
4. Leave **Reset after** unchecked when the action should stick.
5. Drag the joystick header. The position remains after reload.

## D. Technical Implementation
- `apps/studio-web/src/editor/config/joystickSlots.ts` — reset-after flags, position clamp, and `joystickRepositionGesture` (`pending` / `cancel` / `reposition`).
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — `joystickResetAfter` and `joystickPosition` on workspace preferences.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — per-slot Reset after checkboxes (`joystick-reset-after-0` … `5`).
- `apps/studio-web/src/editor/components/HandyJoystick.tsx` — press/release on action buttons and immediate header drag on `joystick-drag-handle`.
- `apps/studio-web/src/editor/components/floatingStack.ts` — shared stacking order used by the joystick and Additional Tools windows.
- `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx` — applies an action and stores the matching revert.
- `apps/studio-web/src/App.tsx` — passes the active tool, zoom, pan, and canvas rotation into that stack.
- `apps/studio-web/src/styles.css` — `.joystick-slot-row`.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/wave1.test.ts`, describe `Handy joystick reset-after and reposition (INP-ACC-003)`): flag normalization, position fallback, viewport clamp, hold-versus-slop gesture, and visible slots paired with their reset flags.
- **Playwright** (`apps/studio-web/e2e/editor.spec.ts`, `INP-ACC-003`): hold Eraser with Reset after and return to Brush on release; leave Eraser selected when Reset after is off; drag the header immediately and keep that position across reload. `e2e/floating-windows.spec.ts` also covers mouse/touch header drag, joystick controls after a move, and drag-without-canvas-pan.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: The center pad button is still a permanent Fit View control and does not use Reset after. Nudge buttons are not reset-after actions. Keyboard activation of a slot applies the action without the hold-to-revert behavior.
