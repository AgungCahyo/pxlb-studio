# FIO-FMT-004 — Dynamic Max Cels Memory Guard

## A. Overview
- **Feature ID**: `FIO-FMT-004`
- **Feature Name**: Dynamic Max Cels memory safety guard (< 10% device RAM)
- **System / Subsystem**: File format and hardware limits
- **Purpose**: Stops the artwork from adding another layer or frame once the estimated cel memory would reach 10% of device RAM.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/limitations.md` ("Number of cels")
- **Dependency**: `FIO-FMT-003` (verified), `ANI-FRM-003`, `LYR-ORG-002` (implemented)

## B. Functionality
- Estimated cel memory is `width × height × 4 × cel-bearing layers × frames`.
- That product must stay strictly under 10% of device RAM in bytes. RAM comes from `navigator.deviceMemory` (GB × 1024³). When the browser does not report it, the studio uses 4 GB, the same fallback as the canvas-size tiers.
- Layer groups do not count. Raster, reference, tilemap, and magic layers do.
- When one more cel-bearing layer would cross the budget, **Add layer** and **Duplicate layer** are greyed out, and the other new-layer types except **Layer Group** are disabled.
- When one more frame would cross the budget, **Add frame** and **Duplicate frame** are greyed out.
- The same check blocks the keyboard shortcuts and paste of layers or frames. A refused add leaves the artwork unchanged and writes "Cel memory limit reached for this device" in the status line.

## C. User Workflow
1. Draw on a canvas whose layer and frame count still fits the device budget. Add layer and Add frame stay available.
2. Keep adding until the next layer or frame would reach 10% of RAM.
3. Those buttons turn grey. Pressing the new-layer shortcut does not add a layer, and the status line explains the limit.

## D. Technical Implementation
- `apps/studio-web/src/editor/canvasLimits.ts` — byte estimate, 10% budget, and the next-layer / next-frame checks.
- `apps/studio-web/src/App.tsx` — passes the two flags into the timeline.
- `apps/studio-web/src/editor/components/TimelinePanel.tsx` and `LayerDialogs.tsx` — disabled buttons.
- `useLayerController.ts` and `useTimelineController.ts` — refuse add, duplicate, and paste that would cross the budget.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/canvasLimits.test.ts`, `FIO-FMT-004`): a 32×32 artwork with 2 layers and 1 frame fits a 0.0001 GB device, and the next layer or frame does not. The same artwork fits a 4 GB device. Group layers are not counted.
- **Playwright** (`apps/studio-web/e2e/editor.spec.ts`, `FIO-FMT-004`): with normal RAM the add buttons work and a layer is created. After reload with `deviceMemory` of 0.0001 GB, both buttons are disabled, and Shift+N does not add a layer.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: The budget is an RGBA estimate (`× 4`), including indexed artworks. Chromium often caps `navigator.deviceMemory` at 8, so the budget follows that reported value. A group can still be created after cel-bearing layers are blocked.
