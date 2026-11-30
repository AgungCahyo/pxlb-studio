# FXP-UI-003 — Floating Panels: Multi-Window, Z-Index & Responsive UX

## A. Overview
- **Feature ID**: `FXP-UI-003`
- **Feature Name**: Floating Panels: Multi-Window, Z-Index & Responsive UX
- **System / Subsystem**: `UI & Workspace` / Additional Tools floating windows
- **Purpose**: Let several Additional Tools windows stay open at once, stack them like desktop windows, drag the Handy Joystick from its header, and keep every window inside the viewport on desktop, tablet, and mobile.
- **Enhances**: `UIW-LAY-003`, `FXP-CLR-001`, `INP-ACC-003`

## B. Functionality
- Opening Text, then Outline, then Levels keeps all three windows open. Opening another tool never closes the ones already open.
- Each tool keeps its own settings while its window is open or closed. Shared hooks still live in `AdditionalToolsModal`.
- Clicking or dragging a window brings it to the front through `floatingStack.ts`. Z-index is `FLOATING_Z_BASE + stack index`, not a hardcoded collision-prone number.
- Escape closes only the front Additional Tools window.
- Stamp Text closes the Text window only.
- The Handy Joystick header drags immediately (mouse and touch). The d-pad and action buttons are not drag handles. Dragging the header does not pan the canvas.
- Narrow viewports (`max-width: 620px`) still use bottom sheets. Multiple sheets may overlap; the active one stays on top. Panel bodies scroll; headers stay reachable.

## C. User Workflow
1. Open **Pixquare Tools → Text Tool**, type text, then open **Outline FX** and **Levels**. All three stay on screen.
2. Click a window in the back. It comes forward.
3. Drag a header to move and activate that window. It stays inside the viewport.
4. Open **Handy Joystick** and drag its header. Nudge and action buttons still work.

## D. Technical Implementation
- `apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts` — `openAdditionalTools: AdditionalToolTab[]`; `openAdditionalTool` moves a tab to the end; `closeAdditionalTool` removes one tab.
- `apps/studio-web/src/editor/components/AdditionalToolsModal.tsx` — one `FloatingToolPanel` per open tab.
- `apps/studio-web/src/editor/components/floatingStack.ts` — `bringFloatingSurface` / `useFloatingLayer`.
- `apps/studio-web/src/editor/components/FloatingToolPanel.tsx` — cascade placement, `closeOnEscape` on the front window, pointer-down activation.
- `apps/studio-web/src/editor/components/HandyJoystick.tsx` — immediate header drag + shared stack.
- `apps/studio-web/src/editor/components/placeFloatingPanel.ts` — cascade offset and remembered first place.
- `apps/studio-web/src/styles.css` — HUD `z-index: 47`, color picker `50`, joystick `touch-action: none`.

## E. Testing
- Unit: `floatingStack.test.ts`, `placeFloatingPanel.test.ts` (cascade).
- Playwright: `e2e/floating-windows.spec.ts`, `e2e/tool-panels.spec.ts`, `e2e/floating-position.spec.ts`, `e2e/floating-panel-controls.spec.ts`, `e2e/compact-controls.spec.ts`, `e2e/editor.spec.ts` (`INP-ACC-003`).

## F. Completion
- **Status**: `IMPLEMENTED`
- **Known limitations**: `allFrames` remains one checkbox shared across the tools that show it. Color picker stays at CSS z-index 50, above the window stack. Positions last for the page session only.
