# DRW-BRS-003 — Spray with Opacity Brush Mode

## A. Overview
- **Feature ID**: `DRW-BRS-003`
- **Feature Name**: Spray with Opacity Brush Mode
- **System / Subsystem**: `Drawing` / `Brush Engine` (`DRW-BRS`)
- **Purpose**: Extends the Spray brush mode so each scattered pixel/spot within the circular brush footprint receives an independently randomized opacity in addition to random spatial scatter, producing soft textured dithering/airbrush-style pixel spray on both `RGBA8` and `Indexed8` canvases and when erasing.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/tools/brush.md` (`### Brush types → #### Spray with opacity`, `### Stroke types → #### Spray and spray with opacity`)
  - `pixquare-reference/pixquare-knowledge-base/documentation/tools/eraser.md`

## B. Functionality
- **First-Class Brush & Eraser Mode (`'spray-opacity'`)**:
  - Selectable directly in the Brush contextual rail (`data-testid="brush-mode-spray-opacity"`) and synchronized bidirectionally with the `SprSize` / `SprAlpha` toggle pill (`data-testid="spray-mode"`), as well as available as a Spray with Opacity tip on the Eraser tool.
- **Spatial Scattering + Randomized Per-Spot Opacity**:
  - Applies density-based scatter within the brush radius scaled by `sprayIntensity` (`10%`–`100%`) using a seeded deterministic PRNG.
  - Uses an independent seeded opacity PRNG (`baseSeed ^ 0x9e3779b9`) with subtle radial falloff so each sprayed pixel receives randomized `localOpacity` bounded within `[5, 100]` proportional to the active stroke `opacity`.
- **Full Color Mode, Blending & Undo/Redo Parity**:
  - **`RGBA8` Layers**: Writes true variable alpha per scattered pixel and supports both direct replacement and `Watercolor` accumulation across repeated passes.
  - **`Indexed8` Layers**: Automatically allocates `StrokeOpacityBlendContext` in `useStrokeEngine` even when brush opacity is `100%`, resolving variable-opacity blends against backdrop/paper colors into the document palette cleanly.
  - **Eraser Mode**: Reduces existing pixel opacity/alpha variably across scattered spots (or reveals Paper on base layers).
  - **Tool Presets**: `ToolPreset` persists and restores `sprayMode` and `sprayIntensity`.

## C. User Workflow
1. Select the **Brush** tool (or **Eraser** tool) in the right toolbox.
2. In the contextual action rail, click **Spray with opacity brush** (`brush-mode-spray-opacity`) — or select **Spray brush** and toggle `SprSize` to `SprAlpha`.
3. Adjust **Brush Size** (spray area radius), **Opacity**, and the **Sp** (`spray-intensity`) slider (`10%`–`100%`).
4. Tap or drag on the canvas to scatter pixels with randomized per-spot opacity.
5. Toggle `SprAlpha` / `SprSize` anytime to switch cleanly between uniform-opacity **Spray** and **Spray with Opacity**, or save/apply a Tool Preset to reuse the exact configuration.

## D. Technical Implementation
- **Engine & Types (`apps/studio-web/src/editor/model.ts`)**:
  - Extended `BrushMode` union with `'spray-opacity'`.
  - Updated `stampBrush` to apply `rng()` scatter density consistently for both `'spray'` and `'spray-opacity'` (`isSpray`), and when `isSprayOpacity` (`shape === 'spray-opacity' || (shape === 'spray' && sprayMode === 'opacity')`) compute randomized per-spot `localOpacity` using an independent `opacityRng`.
- **Stroke Session Integration (`apps/studio-web/src/editor/interaction/useStrokeEngine.ts`)**:
  - Preserved `'spray'` and `'spray-opacity'` in `activeBrushMode` for Eraser strokes.
  - Updated `needsBlendCtx` to enable `createStrokeOpacityBlendContext` whenever `isSprayOpacityMode` is active so `Indexed8` layers blend randomized per-pixel opacity even at `100%` master brush opacity.
- **UI & Presets**:
  - `apps/studio-web/src/editor/icons.tsx`: Added `'spray-opacity'` icon (`IconName` & SVG `PATHS`).
  - `apps/studio-web/src/editor/components/workspace/ContextActionRail.tsx`: Added `brush-mode-spray-opacity` button, `data-testid="brush-mode-${modeId}"`, synchronized `SprSize`/`SprAlpha` toggle, and Eraser spray/spray-opacity tip buttons + `eraser-spray-intensity` slider.
  - `apps/studio-web/src/App.tsx`: Updated `onSelectBrushMode` to synchronize `sprayMode` and display `"Spray with opacity brush"` feedback toast; forwarded `sprayMode`/`sprayIntensity` props to `SecondaryToolsModalStack`.
  - `apps/studio-web/src/editor/components/CanvasToolsDialogs.tsx` & `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`: Extended `ToolPreset` with optional `sprayMode` and `sprayIntensity` persistence.

## E. Testing
- **Unit & Integration Tests (`apps/studio-web/src/editor/model.test.ts`)**:
  - Verified `DRW-BRS-003` across `RGBA8`, `Indexed8` (with `StrokeOpacityBlendContext`), and `actingAsEraser`: confirmed scatter density vs solid circle, identical spatial scatter between `spray` and `spray-opacity` with the same seed, uniform `255` alpha on regular `spray` vs varied multi-level alpha on `spray-opacity`, intensity scaling (`20` vs `95`), variable-alpha erasure, and palette-blended `Indexed8` tints.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean, Vitest **30 test files / 231 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly).
  - Playwright E2E (`apps/studio-web/e2e/editor.spec.ts`): **PASSED** (`3 passed (6.6s)` covering `DRW-BRS-003`, `brush opacity slider`, and `eyedropper` / `eraser` regression).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — engine scatter + per-spot opacity randomization on `RGBA8`, `Indexed8`, and Eraser, synchronized UI controls, preset persistence, unit + Playwright E2E pixel verification, and complete feature documentation.
