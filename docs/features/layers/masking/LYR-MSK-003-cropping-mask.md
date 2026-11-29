# LYR-MSK-003 — Cropping Mask (Alpha-Channel-Only Non-Destructive Clip)

## A. Overview
- **Feature ID**: `LYR-MSK-003`
- **Feature Name**: Cropping Mask (Alpha-Channel-Only Non-Destructive Clip)
- **System / Subsystem**: `Layers` / `Masking` (`LYR-MSK`)
- **Purpose**: Allows any non-base layer or group to act as a non-destructive cropping mask on the sibling layer directly beneath it, discarding the mask layer's own RGB channels and multiplying the underlying layer's alpha by the mask layer's alpha before blending onto lower canvas layers.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/timeline-and-layers/layer-operations/concepts.md` (`### Masking`)
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/binary-specs.md` (`Regular Layer` / `Group` `[Entry] Cropping masks`)

## B. Functionality
- **Alpha-Only Non-Destructive Clipping**:
  - When `croppingMask === true`, a layer's RGB color values are ignored during compositing; only its effective alpha channel (`celAlpha * layerOpacity * FX`) multiplies the underlying base node's alpha channel (`Math.round(baseAlpha * maskAlpha / 255)`).
  - Underlying background layers (including the base `Paper Base` layer) remain untouched where the cropped layer becomes transparent.
- **Stacking & Mask Chaining**:
  - Multiple consecutive `croppingMask` siblings multiply sequentially against the base layer/group's alpha (intersecting their alpha regions).
  - A `croppingMask` can be chained with subsequent `clippingMask` siblings on the same base node: cropping masks narrow the base alpha first, and subsequent clipping masks paint RGB clipped against that cropped base alpha.
  - Hiding a cropping mask (`visible: false`) or setting its opacity to `0%` disables the crop without destroying mask pixels.
- **Mutual Exclusivity & Base Layer Guard**:
  - A layer cannot be both a `clippingMask` and a `croppingMask` simultaneously (`setLayerCroppingMask` clears `clippingMask`, and `setLayerClippingMask` clears `croppingMask`).
  - The base Paper layer (`isBaseLayer`) cannot be converted into a cropping mask.
- **Destructive Bake / Merge & Persistence**:
  - `mergeLayerDown`, `mergeSelectedLayers`, and `mergeGroupInDocument` bake cropping mask alpha into the merged result cleanly (both `indexed8` and `rgba8`).
  - `duplicateLayerInDocument` and layer copy/paste clipboard preserve `croppingMask`.
  - `.px` binary serialization (`encodePxBinary` / `decodePxBinary`) encodes and restores attached `[Entry] Cropping masks` per Pixquare binary specs.

## C. User Workflow
1. Select any non-base layer above a target layer in the Timeline / Layers panel.
2. **Toggle via Context Menu**: Tap/click the active layer row to open the Layer Context Menu, then select **Cropping Mask** (or **Disable Cropping Mask**).
3. **Toggle via Layer Properties**: Open **Properties** from the layer context menu and toggle **Cropping Mask (alpha-only crop to layer below)**.
4. **Visual Indicator**: Cropping mask rows display an amber **`CROP`** badge (`layer-mask-badge`) next to the layer name in the timeline.
5. **Expected Result**: Painted pixels on the cropping mask crop the layer below by alpha without painting the mask's own color onto the canvas.

## D. Technical Implementation
- **Document Model (`packages/document`)**:
  - `packages/document/src/types.ts`: Added `readonly croppingMask?: boolean` to `LayerNode`.
  - `packages/document/src/document.ts`: Added `croppingMask` to `AddLayerOptions`, `addLayer`, `setLayerMetadata`, mutual-exclusion logic in `setLayerClippingMask`, and new `setLayerCroppingMask(doc, layerId, croppingMask)`.
- **Compositing & Operations (`apps/studio-web/src/editor/model.ts`)**:
  - Added `blendRgbaBufferInto`, `applyCroppingMaskAlpha`, `renderNodeRgba`, and `compositeSiblingListInto` so base nodes + consecutive mask siblings (`croppingMask` / `clippingMask`) compose cleanly before blending onto `output`.
  - Updated `compositeDocument`, `createStrokeCompositor` (live stroke preview when painting on base or cropping mask), `mergeLayerDown`, `mergeSelectedLayers`, `mergeGroupInDocument` (including `canDirectIndexedMerge` guard), `duplicateLayerInDocument`, and `pasteLayersFromClipboard`.
- **Binary I/O (`apps/studio-web/src/editor/pxFormat.ts`)**:
  - Updated `encodePxBinary` and `decodePxBinary` to read/write `[Entry]` cropping and clipping mask arrays on regular layers and groups and restore mask sibling placement + flags on import.
- **Controller & UI**:
  - `apps/studio-web/src/editor/controllers/useLayerController.ts`: Added `handleToggleCroppingMask` with base-layer protection and undo/redo history commit.
  - `apps/studio-web/src/App.tsx`: Passed `onToggleCroppingMask={handleToggleCroppingMask}` to `TimelinePanel`.
  - `apps/studio-web/src/editor/components/TimelinePanel.tsx`: Added `onToggleCroppingMask` prop forwarding and `CROP` / `CLIP` / `MASK` timeline badges.
  - `apps/studio-web/src/editor/components/LayerDialogs.tsx`: Added Cropping Mask controls to `LayerContextMenuPopover` (`data-testid="ctx-layer-cropping-mask"`) and `LayerPropertiesModal` (`data-testid="layer-props-cropping-mask"`).
  - `apps/studio-web/src/styles.css`: Styled `.layer-mask-badge`, `.layer-mask-badge.cropping`, and `.layer-mask-badge.clipping`.

## E. Testing
- **Unit & Integration Tests (`apps/studio-web/src/editor/model.test.ts`)**:
  - Added comprehensive test case covering: alpha-only cropping ignoring mask RGB, Paper background preservation, mutual exclusivity with `clippingMask`, visibility toggle behavior, chaining with `clippingMask`, `duplicateLayerInDocument`, `copyLayersToClipboard` / `pasteLayersFromClipboard`, `mergeLayerDown`, `mergeSelectedLayers`, `mergeGroupInDocument`, and `.px` binary encode/decode roundtrip.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean, Vitest **30 test files / 230 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly).
  - Playwright E2E (`apps/studio-web/e2e/editor.spec.ts` — `LYR-MSK-003` & `group operations`): **PASSED** (2/2 tests passed; verified pixel-level canvas output, `layer-props-cropping-mask`, `layer-mask-badge-0` showing `CROP`, and context-menu disable restoring cropped pixels).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — full document schema, engine compositing, live stroke preview, merge/duplicate/clipboard, `.px` binary roundtrip, UI controls, automated unit + E2E pixel verification, and documentation complete.
