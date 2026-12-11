# FXP-TXT — Text Tool Fonts, Zoom-Synced Live Preview & Anti-Aliasing Threshold

## A. Overview
- **Feature IDs**: `FXP-GEN-002`, `FXP-GEN-003`, `FXP-GEN-004`
- **System / Subsystem**: `FX & Procedural Tools` (`FXP-GEN`)
- **Purpose**: Rasterizes pixel-crisp or anti-aliased multi-line text onto `indexed8` and `rgba8` cels using built-in font families or imported `.ttf`/`.otf`/`.woff`/`.woff2` `FontFace` binaries, complete with an interactive zoom-synced live canvas preview and configurable opacity threshold cutoff.

## B. Functionality
- **Built-in & Custom Font Import (`FXP-GEN-002`)**:
  - `text-font-select` switches between `monospace`, `sans-serif`, `serif`, and user-imported fonts.
  - `text-font-upload` loads `.ttf`/`.otf`/`.woff`/`.woff2` files via the browser `FontFace` API into `document.fonts`, auto-selects valid loaded fonts, and displays `text-font-error` cleanly when an invalid font binary fails to parse.
- **Zoom-Synced Live Preview & Placement (`FXP-GEN-003`)**:
  - `TextPreviewOverlay` (`data-testid="text-preview"`) renders exact pixel parity against `applyTextCoverageToWorking`, tracks zoom/pan transforms (`zoom-value`), supports canvas drag repositioning and corner size handles, and commits onto the active cel without residual overlay leakage.
- **Anti-Aliasing Toggle & Opacity Threshold (`FXP-GEN-004`)**:
  - `text-aa-toggle` switches between smooth sub-pixel anti-aliased alpha coverage (`rgba8`) and hard thresholded pixel edges (`text-alpha-threshold` range `16..240`).

## C. Technical Implementation
- `apps/studio-web/src/editor/components/AdditionalToolsModal.tsx` — Text tool controls (`text-font-select`, `text-font-upload`, `text-font-error`, `text-preview-toggle`, `text-aa-toggle`, `text-alpha-threshold`, live `FontFace` loader).
- `apps/studio-web/src/editor/components/TextPreviewOverlay.tsx` — interactive zoom-synced preview canvas overlay and drag/scale handles.
- `apps/studio-web/src/editor/pixquareTools.ts` — `canvasFontShorthand`, `renderTextStampPreview`, `applyTextCoverageToWorking`.

## D. Testing & Verification
- **Unit Tests**:
  - `apps/studio-web/src/editor/textTool.test.ts` & `textPlacement.test.ts` — verify `canvasFontShorthand`, `indexedTextSample`, `renderTextStampPreview`, threshold cutoff behavior, and placement coordinate transforms.
- **Playwright E2E (`e2e/text-preview.spec.ts`, `e2e/text-manipulation.spec.ts`, `e2e/text-handles.spec.ts`, `e2e/klaster1-selection-transform.spec.ts`)**:
  - Verifies live preview zoom parity & exact preview-vs-stamped pixel parity across both `indexed8` and `rgba8` (AA on/off), text dragging/resizing handles, built-in font switching, invalid font rejection + real `.ttf` `FontFace` import, and alpha threshold modulation.

## E. Completion
- **Status**: `VERIFIED`
