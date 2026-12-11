# SEL-MOV — Context-Aware Selection Move, Clone-Drag & Direct Arrow Nudge

## A. Overview
- **Feature IDs**: `SEL-TOL-001`, `SEL-TOL-002`, `SEL-TOL-006`, `SEL-MOD-002`, `TRF-MOV-001`
- **System / Subsystem**: `Selection` & `Transform` (`SEL-MOV`)
- **Purpose**: Eliminates tool-switching friction when manipulating active selections so dragging inside an active selection moves (or `Alt+Drag` clones) pixels non-destructively on desktop, touch devices retain safe canvas re-selection paired with an explicit `>= 44×44px` move handle, and arrow keys nudge active selections directly with 1-Undo grouping.

## B. Functionality
- **Context-Aware Drag-Inside-Selection Move & Clone-Drag (Desktop / Mouse / Pen)**:
  - When `tool === 'selection'` with `selection !== null` (across `box`, `ellipse`, `lasso`, `wand`, and committed `polygon` shapes), `selectionMode === 'replace'`, and no boolean modifier keys (`!ctrlKey && !metaKey`) are held:
    - Hovering inside the active pixel mask (`isPointInEditorSelection`) updates the canvas cursor to `move` (`.selection-move-hover`), while non-rectangular outer corners (such as ellipse corners) remain `crosshair`.
    - Dragging from inside the active selection runs `applySelectionMoveToMaterializedCel` and `shiftEditorSelectionMask` live across both `indexed8` and `rgba8` cels, preserving semi-transparent alpha, clearing vacated pixels cleanly, retaining pixels dragged off-canvas until commit, and synchronizing `livePreviewPixelsRef` without flicker.
    - Holding `Alt` (`Alt+Drag`) activates clone-drag (`{ clone: true }`), leaving source pixels intact at the original location and moving a copy cleanly.
    - A stationary click inside (`dx === 0 && dy === 0`) keeps the selection active and appends zero Undo entries.
    - Clicking outside an active selection deselects (`SEL-MOD-002`), and dragging from outside redraws a new selection.
- **Mobile & Touch Selection Safety (`data-testid="selection-move-handle"`)**:
  - Direct touch canvas drags (`pointerType === 'touch'`) continue redrawing/replacing the selection safely even when starting inside existing bounds so fingers do not accidentally displace artwork.
  - `ClampedSelectionMoveHandle` (`CanvasViewportOverlays.tsx`) renders a draggable move handle (`>= 44×44px` touch hit target on mobile, suppressed in distraction-free `.no-ui` mode) that lets touch and mouse users drag selected pixels cleanly via `onStartSelectionMoveHandleDrag`.
- **Direct Arrow Nudge on Active Selection (`useSelectionNudge.ts`)**:
  - Whenever `selection !== null` (including right after `Mod+A` / `Ctrl+A` non-empty layer content select-all) and `floatingPasteSession` / `transformSession` are inactive, pressing `ArrowLeft`/`Right`/`Up`/`Down` nudges selected pixels by `1px` (`Shift+Arrow` = `8px`).
  - Successive arrow presses group into a single `SelectionNudgeSession` (restoring from base snapshot before applying net `(dx, dy)` and committing `1` Undo step on `Enter`, pointer interaction, tool switch, layer/frame/cel change, clipboard operation, or deselect).
  - `Escape` or `Mod+Z` cancels an uncommitted nudge cleanly without adding a stale Undo step.
  - `isArrowKeyBlockedTarget` blocks canvas nudging whenever focus is inside `INPUT`, `TEXTAREA`, `SELECT`, `contentEditable`, dialogs (`[role="dialog"]`, `[aria-modal="true"]`), range sliders (`[role="slider"]` / marching ants slider), tablists, listboxes, or menus, or when any modal is open.
- **Cross-Tool Lifecycle Consistency**:
  - `Space` hold-to-pan, `pointercancel`, and 2-finger pinch gestures restore pre-drag states cleanly without leaving stale move or selection previews behind.

## C. Technical Implementation
- `apps/studio-web/src/editor/model.ts`: `isPointInEditorSelection`, `{ clone?: boolean }` support in `applySelectionMoveToMaterializedCel`, `shiftEditorSelectionMask`, and `packRgbaU32` alpha retention.
- `apps/studio-web/src/editor/controllers/useSelectionNudge.ts`: `SelectionNudgeSession` state, ref-stabilized `commitSelectionNudgeSession` & `cancelSelectionNudgeSession`, single-entry Undo grouping.
- `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts`: context-aware hover detection (`canDragInsideSelection`), `startSelectionMoveAt`, `onStartSelectionMoveHandleDrag`, live mask shifting, touch-vs-mouse split, `pointercancel`/pinch cleanup.
- `apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts`: `isArrowKeyBlockedTarget`, modal guard, arrow nudge priority (`FloatingPaste` → `Transform` → `SelectionNudge`), `Enter`/`Escape`/`edit-undo` handling.
- `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx`: `ClampedSelectionMoveHandle` (`data-testid="selection-move-handle"`).
- `apps/studio-web/src/styles/04-editor/rails-and-viewport.css`, `02-layout/mobile-shell.css`, `02-layout/resizers-and-modes.css`: `.selection-move-hover`, `.selection-move-handle`, `.no-ui` suppression.
- `apps/studio-web/src/editor/locales/clipboardCatalogs.ts`: localized handle & clone messages across all 14 languages.
- `apps/studio-web/src/App.tsx`: `useSelectionNudge` wiring and ref-stabilized `commitSelectionNudgeSessionRef` lifecycle integration.

## D. Testing & Verification
- **Unit & Regression Tests**:
  - `apps/studio-web/src/editor/selectionMove.test.ts` — 4 tests verifying ellipse mask hit-testing, `indexed8` standard & `Alt+Drag` clone-move with off-canvas retention, `rgba8` semi-transparent alpha preservation, and `isArrowKeyBlockedTarget` focus guards.
  - `apps/studio-web/src/editor/model.test.ts` — selection-scoped move off-canvas/restore & linked-cel integrity.
  - `apps/studio-web/src/editor/locale.test.ts` — 14-language localization completeness.
- **Playwright E2E (`apps/studio-web/e2e/selection-move-ergonomics.spec.ts`, `selection-clipboard.spec.ts`, `editor.spec.ts`)**:
  - Desktop (`1280×800`, `indexed8`): hover `move` cursor inside mask vs boolean `Add` & ellipse corner exclusion, stationary click 0-Undo check, drag-inside move + single Undo, `Alt+Drag` clone-drag + Undo, click-outside deselect.
  - Desktop (`1280×800`, `rgba8`): `Ctrl+A` (`Mod+A`) select-all non-empty pixels + 50%-opacity `Arrow` (`1px`) / `Shift+Arrow` (`8px`) nudge, `Escape` cancel, marching-ants slider focus guard, `Enter` commit + 1-step Undo group revert.
  - Mobile Touch (`390×844`, `hasTouch: true`): direct canvas touch drag safely redraws selection without displacing pixels, while `selection-move-handle` (`>= 44×44px`, zero horizontal overflow) touch-drags selected pixels cleanly.

## E. Completion
- **Status**: `VERIFIED`
