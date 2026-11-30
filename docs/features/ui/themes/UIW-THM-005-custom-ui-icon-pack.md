# UIW-THM-005 — Custom UI Icon Pack

## A. Overview
- **Feature ID**: `UIW-THM-005`
- **Feature Name**: Custom UI icon pack
- **System / Subsystem**: Workspace UI, themes
- **Purpose**: One pixel icon pack for the studio chrome, with one size and one renderer.
- **Pixquare Reference**: `docs/audit/_extracted/themes__how-to-use.md` (Images)
- **Dependencies**: `GAL-STR-005` (implemented), `UIW-THM-004` (verified)

## B. Audit
There is no third-party icon library. Every interface glyph goes through `Icon` in `apps/studio-web/src/editor/icons.tsx`.

Before this change the pack was split:

- A 16×16 filled pixel grid for the main tools and a few chrome marks. CSS drew those at 18px, so the grid was scaled.
- A 24×24 rounded stroke set (`stroke-width: 1.7`, round caps) for arrows, panels, timeline, layers, export, folders, and most dialogs.
- Extra CSS sizes of 8, 10, 11, 12, 13, and 15 pixels.

Keyboard shortcuts stay text. Tooltips and accessibility names stay on the buttons. Canvas outlines, selection ants, and other drawing strokes are not icons.

## C. Functionality
- Every `IconName` is a 16×16 pixel glyph. The component always renders `svg.icon.pixel-icon` with `viewBox="0 0 16 16"`, `shape-rendering: crispEdges`, and `aria-hidden`.
- The default CSS size is 16×16, filled with `currentColor`, with no stroke. `image-rendering: pixelated` keeps a half-size slot crisp. The 8px layer grip, document badge, and drop-box marks are the half-size slots. The other chrome slots use 16px.
- Tool symbols stay distinct: brush, eraser, hand, selection, fill, and the rest of the rail do not share a glyph. Export, merge, undo, and redo stay different. The close chevron stays a shallow mark so the existing 180° rotation still reads as close.
- Buttons keep their labels, tooltips, and keyboard behavior.

## D. Coverage
Updated through the shared component, so call sites did not change:

- Tool rail, including move, brush, eraser, line, shape, selection, fill, eyedropper, hand, and liquify.
- Gallery, new, save, export, settings, undo, and redo.
- Additional tools, floating panel grip and close, handy joystick, color picker chrome.
- Layers, timeline, frames, onion skin, palette, context rail, tileset, export and import dialogs, gallery, and settings.

## E. User Workflow
1. Open the editor. The tool rail, settings, save, and export marks are the same 16-pixel style.
2. Paint with the brush. The tool still paints.
3. Open Additional tools. Its marks use the same pack, and Close still closes the panel.
4. Resize from a desktop window to a phone. The toolbar stays inside the page.

## F. Technical Implementation
- `apps/studio-web/src/editor/icons.tsx` — glyph table, `ICON_NAMES`, `iconRects`, and `Icon`.
- `apps/studio-web/src/styles.css` — one icon size rule and integer slot sizes.
- No tool, canvas, document, undo, import, export, theme-color, or locale logic changed.

## G. Testing
- **Unit** (`apps/studio-web/src/editor/icons.test.ts`, `UIW-THM-005`): every glyph stays inside the 16 grid, tool glyphs differ, and the brush svg is a 16-pixel icon without a stroke.
- **Playwright** (`apps/studio-web/e2e/icon-pack.spec.ts`, `UIW-THM-005`): rail, settings, export, save, undo, and redo icons fit their buttons; brush still paints; Additional tools still opens and closes; onion skin and play use the pack; desktop, small desktop, tablet, phone portrait, and phone landscape do not widen the page.

## H. Completion
- **Status**: `VERIFIED`
- **Known limitations**: This is the studio's own pixel pack. It does not load replacement PNGs from an iOS Files folder (`Pixquare/themes/Custom/images`). A browser page cannot open that folder. Keyboard shortcut badges stay text. The liquify control's accessible name stays "Liquify (Push/Expand/Shrink)".
