# UIW-THM-004 — Custom UI Color Scheme

## A. Overview
- **Feature ID**: `UIW-THM-004`
- **Feature Name**: Custom UI color scheme editor
- **System / Subsystem**: Workspace UI, themes
- **Purpose**: Lets a color edit become a Custom theme without changing the built-in presets.
- **Pixquare Reference**: `docs/audit/_extracted/themes__how-to-use.md` (Colors)
- **Dependencies**: `UIW-THM-001` (implemented)

## B. Functionality
- Settings → General → Theme lists Pixquare Dark, Pixquare Classic Gray, Dark Citrus, and Custom.
- The color panel under the dropdown edits background, viewport, panel, raised panel, highlight, shadow, border, text, muted text, accent, accent ink, and focus.
- Editing a color on a built-in theme copies that theme into Custom and switches the dropdown to Custom. The built-in theme is unchanged.
- Choosing a built-in theme again restores its colors. Choosing Custom returns the saved custom colors.
- Choosing Custom before any color has been edited copies the theme that is currently selected.
- Reset custom colors, shown while Custom is active, copies Pixquare Dark and stays on Custom.
- Custom colors and the active theme are saved with the other workspace preferences.
- A custom theme with dark text uses a light color scheme and a light canvas checker. Light text uses the dark scheme and the dark checker. Pixquare Classic Gray keeps its light checker.

## C. User Workflow
1. Open Settings and choose General.
2. Change Accent. The theme becomes Custom and the studio accent updates.
3. Choose Pixquare Classic Gray. The classic colors return.
4. Change Panel. Custom now starts from classic, with that panel color replaced.
5. Choose Pixquare Dark, then Custom. The edited classic copy is still there.
6. Reload the page. Custom is still active.
7. Reset custom colors to return to the dark palette while staying on Custom.

## D. Technical Implementation
- `apps/studio-web/src/editor/themeColors.ts` — built-in token maps, cloning, normalization, color scheme, and inline custom properties.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — theme dropdown and color editor.
- `apps/studio-web/src/App.tsx` — applies the custom properties on `.studio` only while the theme is Custom.
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — keeps invalid stored themes and partial color maps usable. Unchanged preferences keep the same object.
- `apps/studio-web/src/editor/utils/pixelOps.ts` — light checker for classic and for a custom theme with dark text.
- Built-in themes stay in CSS. Custom does not add a stylesheet class that overrides them.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/themeColors.test.ts`, `UIW-THM-004`): preset tokens, cloning, a single custom edit, theme selection, text luminance, reset, and preference normalization.
- **Playwright** (`apps/studio-web/e2e/theme-colors.spec.ts`, `UIW-THM-004`): an accent edit switches to Custom; classic stays intact; editing classic clones classic; reload keeps Custom; reset restores the dark tokens; dark text sets a light color scheme.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Icon packs and a custom font are separate features. This editor does not download community themes. The three built-in color sets are the ones already in the studio stylesheet.
