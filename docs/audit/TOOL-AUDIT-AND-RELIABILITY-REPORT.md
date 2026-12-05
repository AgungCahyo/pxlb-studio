# PXLB Studio — Tool Reliability & Functional Audit Report

**Audit Date:** 2026-12-05  
**Milestone:** MILESTONE: Tool Reliability & Functional Audit  
**Scope:** Comprehensive functional verification and cross-tool integration audit of all existing tools across `apps/studio-web`, `packages/document`, and `packages/engine`.

---

## 1. Complete Tool Inventory & Classification

Every implemented tool and subsystem was audited across intended behavior, actual implementation, input handling (mouse, touch, pen), layer/frame integration, undo/redo parity, settings persistence, edge cases, and automated test coverage.

### Category Classification Summary

| Tool / Workflow | Classification | Severity | Verification Evidence |
|---|---|---|---|
| **Drawing: Solid Brush & Nib Shapes (Square, Round)** | VERIFIED | — | `useStrokeEngine.ts`, `model.test.ts`, `editor.spec.ts:61`, `editor.spec.ts:527` |
| **Drawing: Pixel-Perfect Jitter Elimination** | VERIFIED | — | `filterPixelPerfect`, `model.test.ts:45`, `editor.spec.ts:61` |
| **Drawing: Spray & Spray with Opacity** | VERIFIED | — | `stampBrush` spray modes, `model.test.ts:1401`, `editor.spec.ts:934, 990` |
| **Drawing: Dithering Nib (Bayer Matrix / Custom Density)** | VERIFIED | — | `ditherNib`, `stabilizerFollow.test.ts`, `editor.spec.ts:147` |
| **Drawing: Stroke Stabilizer & Follow Smoothing** | VERIFIED | — | `stabilizePoint`, `stabilizerFollow.test.ts`, `stabilizer-rail.spec.ts` |
| **Drawing: Contour Brush (Lasso-Fill Freehand)** | VERIFIED | — | `contourBrush`, `pixquareTools.test.ts:320`, `tool-panels.spec.ts` |
| **Drawing: Pixel Eraser (Full & Partial Alpha)** | VERIFIED | — | `eraseSegment`, `toolInteractions.test.ts:108`, `editor.spec.ts:76, 380` |
| **Shape: Straight Line & Angle Snap (15°/30°/45°/90°)** | VERIFIED | — | `linePoints`, `pixquareTools.test.ts:337`, `editor.spec.ts:472` |
| **Shape: Poly-line Chaining via Hold Quick Shape** | VERIFIED | — | `LinePolylineSession`, `wave1.test.ts:238`, `editor.spec.ts:1404` |
| **Shape: 2-Control-Point Cubic / Quadratic Bezier Curve** | VERIFIED | — | `cubicBezierPoints`, `CanvasViewportOverlays.tsx`, `pixquareTools.test.ts:340` |
| **Shape: Rect / Ellipse / Polygon (Filled & Outline)** | VERIFIED | — | `rasterizeShapePoints`, `model.test.ts:1543`, `editor.spec.ts:502` |
| **Shape: Corner Radius Rounding (Polygon & Rect)** | VERIFIED | — | `roundedRectPoints`, `model.test.ts:1543`, `editor.spec.ts:1053` |
| **Shape: Live Move & Rotate Modifiers During Drag** | VERIFIED | — | `DRW-SHP-007`, `model.test.ts:1581`, `editor.spec.ts:1081` |
| **Fill: Solid Color Flood Fill (Contiguous & Global)** | VERIFIED | — | `floodFill`, `model.test.ts:48`, `editor.spec.ts:446` |
| **Fill: Linear & Radial Gradient Bucket (Smooth & Dithered)** | VERIFIED | — | `applyAdvancedBucketFill`, `model.test.ts:17`, `editor.spec.ts:446` |
| **Fill: Quick Color Replace (Indexed8 & RGBA8)** | VERIFIED (Fix 5) | P2 (fixed) | `useLayerController.ts:replaceIndexedHexColorInWorking`, `wave3.test.ts:128` |
| **Color: Eyedropper with 9x9 Loupe & Palette Match** | VERIFIED | — | `sampleComposite`, `model.test.ts:24`, `editor.spec.ts:76` |
| **Color: Color Picker (HSV, HSL, Wheel, RGB, Compact/Sheet)** | VERIFIED (Fix 4) | P2 (fixed) | `ColorPickerModal.tsx`, `color-picker.spec.ts`, `floating-panel-controls.spec.ts` |
| **Color: Palette Management (Packed & Anywhere Boards)** | VERIFIED | — | `palettePlacement.ts`, `pixquareTools.test.ts:1139`, `editor.spec.ts:2394` |
| **Selection: Box, Ellipse, Lasso, Polygon, Magic Wand** | VERIFIED | — | `createSelectionMaskFromShape`, `model.test.ts:36`, `editor.spec.ts:92` |
| **Selection: Boolean Modes (Replace, Add, Subtract, Intersect, XOR)** | VERIFIED | — | `combineEditorSelections`, `model.test.ts:26`, `editor.spec.ts:92` |
| **Selection: Clipboard (Copy, Cut, In-Session Paste-in-Place)** | VERIFIED (Fix 2) | P1 (fixed) | `model.ts:PixelClipboard`, `useSelectionClipboard.ts`, `wave3.test.ts:87` |
| **Transform: Move with Off-Canvas Pixel Preservation** | VERIFIED | — | `applySelectionMoveToMaterializedCel`, `editor.spec.ts:777` |
| **Transform: Scale, Skew, 4-Corner Warp, RotSprite** | VERIFIED (Fix 3) | P1 (fixed) | `rotateWorkingBufferAngle`, `pixquareTools.test.ts:1248`, `editor.spec.ts:1081` |
| **Transform: Masked Flip H/V & Non-Square Rotate 90°** | VERIFIED (Fix 3) | P1/P2 (fixed) | `flipWorkingBuffer`, `rotateWorkingBuffer90`, `model.test.ts:1857` |
| **Transform: Liquify (Push, Expand, Shrink with Pressure)** | VERIFIED | — | `applyLiquifyBrush`, `pixquareTools.test.ts:327`, `editor.spec.ts:291` |
| **Layers: Raster, Tilemap, Reference, Magic, Groups** | VERIFIED | — | `useLayerController.ts`, `editor.spec.ts:838`, `editor.spec.ts:1890` |
| **Layers: Alpha-Lock, 16 Blend Modes, Cropping Mask** | VERIFIED | — | `LYR-MSK-003`, `model.test.ts:1800`, `editor.spec.ts:891` |
| **Layers: Layer FX (Color, Outline, AA, Pattern Overlay)** | VERIFIED | — | `rasterizeLayerFxInDocument`, `model.test.ts:61`, `editor.spec.ts:838` |
| **Animation: Timeline Grid, Frames, Cels, Linked Cels** | VERIFIED | — | `TimelinePanel.tsx`, `linked-cel.test.ts`, `editor.spec.ts:1819` |
| **Animation: Playback Transport, Scoped Tag Loops, Onion Skin** | VERIFIED | — | `usePlaybackEngine.ts`, `compositeWithOnionSkin`, `ia-consolidation.spec.ts:103` |
| **Advanced: Text Tool (Preview/Commit Parity & Opacity)** | VERIFIED (Fix 5) | P2 (fixed) | `renderTextStampPreview`, `textTool.test.ts:164`, `text-preview.spec.ts:84` |
| **Advanced: Symmetry Multi-Group (Mirror, Rotate, Angle Snap)** | VERIFIED (Fix 4) | P2 (fixed) | `SymmetryPanel`, `FloatingPanels.tsx`, `model.test.ts:20` |
| **Input: Touch 2-Finger Pan/Zoom & Gesture Cancellation** | VERIFIED (Fix 4) | P2 (fixed) | `usePointerAndGestureController.ts:beginGesture`, `interaction-polish.spec.ts:161` |
| **Input: Quick-Eyedropper Pointer Cancellation Recovery** | VERIFIED (Fix 4) | P2 (fixed) | `LeftSliderRail.tsx:onLostPointerCapture`, `interaction-polish.spec.ts:161` |
| **Codecs: Image Drop Import as Layer (RGBA8 & Indexed8)** | VERIFIED (Fix 1) | P1 (fixed) | `imageDrop.ts:quantizeRgbaIntoCel`, `wave3.test.ts:62` |
| **Codecs: Native .pxlb JSON & .px Binary Roundtrip** | VERIFIED | — | `serializeDocument`, `decodePxBinary`, `toolInteractions.test.ts:153` |
| **Codecs: ASEPRITE, PSD, GIF, APNG, WebM, MP4, MOV, PXTL, PXTS** | VERIFIED | — | `formats.ts`, `export.test.ts`, `animated-export.spec.ts`, `timelapse-export.spec.ts` |

---

## 2. Confirmed Bugs, Root Causes & Fixes Completed

### Fix 1 — BUG [P1]: RGBA8 Image Drop Import Failed Silently
- **Symptom**: Dropping an image file onto an RGBA8 document created an empty, completely blank layer.
- **Root Cause**: `quantizeRgbaIntoCel` (`apps/studio-web/src/editor/imageDrop.ts`) immediately early-returned `if (cel === null || cel.buffer.kind !== 'indexed8') return doc`. When `doc.colorMode === 'rgba8'`, `addLayer` generates an `rgba8` cel, which caused the function to return unmodified without writing any pixel bytes.
- **Fix**: Added native `rgba8` branch in `quantizeRgbaIntoCel` utilizing `readRgbaPixel` and `writeRgbaPixel`. Properly blends partial opacity over base layer or preserves straight RGBA bytes on upper layers.
- **Verification**: Regression test in `wave3.test.ts:62` (`quantizeRgbaIntoCel preserves RGBA pixels on rgba8 layers without dropping data`) passed.

### Fix 2 — BUG [P1]: In-Session Paste-in-Place Dropped Copied Origin When Deselected
- **Symptom**: Copying or cutting a selection in-session, deselecting (`selection === null`), and pasting with `pasteAtOriginalCoord: true` pasted at `(0, 0)` instead of the copied rectangle origin.
- **Root Cause**: `useSelectionClipboard.ts` only loaded `originX`/`originY` from `loadPersistedClipboard()` when `clipboard === null`. In-session clipboard was in memory (`clipboard !== null`), so `persisted` was null, causing fallback to `selection?.rect.x ?? 0`.
- **Fix**: Added `originX?: number` and `originY?: number` to `PixelClipboard` in `model.ts`, populated them during `copySelectionFromWorking`, and added pure helper `resolveClipboardPasteOrigin(clipboard, selectionRect, pasteAtOriginalCoord)`.
- **Verification**: Regression test in `wave3.test.ts:87` (`preserves copied selection origin for in-session paste-in-place after deselecting`) passed.

### Fix 3 — BUG [P1/P2]: Selection Mask Leakage & Broken Non-Square/Selected Rotate 90°
- **Symptom**:
  1. Flipping horizontally/vertically with a non-rectangular marquee (lasso, ellipse, wand) mirrored unselected pixels inside the bounding box.
  2. Rotating 90° ignored active selections and on non-square canvases (`width !== height`) only rotated a centered square leaving perimeter pixels stale.
  3. Angle rotation clobbered unselected background pixels inside bounding box.
  4. Transform uniform scaling diagonal check used `event.shiftKey` instead of `shiftLock`.
- **Root Cause**: `flipWorkingBuffer` and `rotateWorkingBuffer90` in `model.ts` and `rotateWorkingBufferAngle` in `pixquareTools.ts` lacked `mask?: Uint8Array | null` support. `rotateWorkingBuffer90` used hardcoded `Math.min(width, height)`.
- **Fix**:
  - `flipWorkingBuffer`: Accepts `mask?: Uint8Array | null`, clears only masked pixels in source, and writes only masked pixels to destination. Updated all callers (`ContextActionRail`, `TopHudBar`, `MobileToolStrip`, `SecondaryToolsModalStack`).
  - `rotateWorkingBuffer90`: Accepts `region?: SelectionRect | null, mask?: Uint8Array | null`, clears entire region/canvas, rotates around center `(cx, cy) = ((rw - 1) / 2, (rh - 1) / 2)` (`nx = Math.round(cx - (y - cy))`, `ny = Math.round(cy + (x - cx))`), and writes only within document bounds.
  - `rotateWorkingBufferAngle`: Accepts `mask?: Uint8Array | null` to isolate RotSprite / Scale2x upsample.
  - `usePointerAndGestureController.ts:1506`: Consolidated `const shiftLock = event.shiftKey || shiftKeyRef.current` across scaleX and scaleY.
- **Verification**: Regression tests in `model.test.ts:1857` and `pixquareTools.test.ts:1248` passed.

### Fix 4 — BUG [P2]: Touch Gesture Interruption & Pointer Cancellation State Leaks
- **Symptom**: Starting a two-finger pinch-zoom or receiving a `pointercancel` while dragging a selection, moving cels, dragging bucket fill, or holding quick-eyedropper left stale drag sessions and trapped the user in wrong tools.
- **Root Cause**: `beginGesture` in `usePointerAndGestureController.ts` only nulled `strokeRef` and `panRef`, leaving `selectionStartRef`, `moveSessionRef`, `bucketDragRef`, and `tileStrokeSessionRef` active. `LeftSliderRail.tsx` quick-eyedropper lacked pointer capture and `onLostPointerCapture` cleanup. Floating panel drag handles lacked `onPointerCancel`.
- **Fix**:
  - `beginGesture`: Aborts all active tool drag sessions (`moveSessionRef`, `bucketDragRef`, `tileStrokeSessionRef`, `selectionStartRef`, `curveHandleDragRef`, `transformDragRef`, `symKnobDragRef`), restores previous selection if user had dragged selection marquee, and redraws clean composite.
  - `handlePointerUp(event, cancelled)`: Restores `baseSelectionRef.current` on cancel.
  - `LeftSliderRail.tsx`: Captures pointer on pointerDown, releases on pointerUp/Cancel, and restores previous tool on `onPointerCancel` and `onLostPointerCapture`.
  - Added `onPointerCancel` handlers across `TopHudBar`, `MobileToolStrip`, `ColorPickerModal`, `MobileContextualDock`, and `FloatingPanels`.
- **Verification**: Playwright test in `e2e/interaction-polish.spec.ts:161` (`pointercancel and multi-touch gesture cancel active tool states cleanly and allow resumed drawing`) passed.

### Fix 5 — BUG [P2]: Quick Color Replace Palette Pollution & Text Preview Opacity Scale
- **Symptom**:
  1. Triggering Color Replace in Indexed8 mode when zero pixels matched the previous color (or when previous color equaled active color) appended the color into the document palette, consuming palette slots.
  2. `renderTextStampPreview` clamped `layer.opacity` (which is stored on `0..100` scale) directly with `Math.min(1, layer.opacity)`, treating all layers with opacity >= 1 as 100% opaque in the text tool live preview.
- **Root Cause**: `useLayerController.ts:handleColorReplace` called `resolveColorIndex` before checking if the layer contained matching pixels. `pixquareTools.ts:2379` did not divide `layer.opacity` by 100.
- **Fix**:
  - Extracted pure `replaceIndexedHexColorInWorking` that checks for identical colors, scans cel for matching pixels, and only resolves active color index when matching pixels exist.
  - Fixed `renderTextStampPreview` to compute `layer ? Math.max(0, Math.min(1, layer.opacity / 100)) : 1`.
- **Verification**: Regression tests in `textTool.test.ts:164` and `wave3.test.ts:128` passed.

---

## 3. Regression Testing Suite & Actual Executed Results

### Cross-Tool Workflows Tested in `apps/studio-web/src/editor/toolInteractions.test.ts`
1. **Drawing → Undo → Redo**: Commits brush strokes to history, verifies pixel state at each step, and cleanly restores without cel fragmentation.
2. **Drawing → Change Layer → Continue Drawing**: Ensures cel buffers and active layer targets remain completely isolated.
3. **Selection → Transform → Undo**: Tests non-rectangular selection mask with horizontal flip, 90° rotation, history commit, and full restoration on undo.
4. **Eraser → Undo → Redo**: Erases pixels to empty 0 on upper layers, tracks history, and restores color on undo.
5. **Create Frame → Edit Frame → Playback Compositing**: Adds frame, paints distinct pixels on frame 2, and verifies `compositeDocument` produces correct independent frame composites.
6. **.pxlb JSON & .px Binary Roundtrip Compatibility**: Serializes multi-frame document to `.pxlb` JSON and `.px` binary formats, deserializes, and verifies canvas dimensions, frame counts, and pixel data remain 100% byte-for-byte intact.

### Exact Automated Test Execution Results

| Test Suite | Total Executed | Passed | Failed | Status |
|---|---:|---:|---:|---|
| **Typecheck (`npm run typecheck`)** | Entire Workspace | All files | 0 | **PASS** |
| **Boundary Guard (`npm run guard:boundaries`)** | 2 packages, 32 files | All rules | 0 | **PASS** |
| **Unit Tests (`vitest run`)** | **66 test files / 472 tests** | **472** | **0** | **PASS** |
| **Production Build (`npm run build`)** | Vite + Rolldown | Production bundle | 0 | **PASS** |
| **Playwright E2E Suite (35 spec files)** | **126 tests** | **126** | **0** | **PASS** |

*All 35 Playwright E2E test files were executed against the running dev server and verified passing.*
