# FIO-FMT-003 — RAM-tiered Maximum Canvas Dimension

## A. Overview
- **Feature ID**: `FIO-FMT-003`
- **Feature Name**: RAM-tiered Maximum Canvas Dimension limit (800×800 to 3000×3000)
- **System / Subsystem**: File format and hardware limits
- **Purpose**: Stops a new artwork or a canvas resize from exceeding the edge the device RAM can hold.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/limitations.md` ("Canvas size")
- **Dependency**: `FIO-IMP-001` (new artwork modal, already implemented)

## B. Functionality
- The longest canvas edge follows device RAM:
  - under 1.5 GB → 800
  - 1.5 GB up to 2.5 GB → 1200
  - 2.5 GB up to 3.5 GB → 1500
  - 3.5 GB up to 4.5 GB → 1800
  - 4.5 GB up to 6.5 GB → 2000
  - 6.5 GB up to 8.5 GB → 2500
  - 8.5 GB and above → 3000
- The shortest edge stays 8. Width and height must both be integers inside that range.
- New Document, Gallery create, and Resize Canvas show the limit. A size outside it is refused, and the current canvas stays as it is.
- `navigator.deviceMemory` supplies the RAM figure in GB. When the browser does not report it, the studio uses 4 GB, which maps to an 1800 edge.

## C. User Workflow
1. Open **New Document** or Gallery **New artwork**. The note shows the maximum for this device.
2. Enter a width or height above that maximum and press **Create**. The canvas does not change, and the status line states the allowed range.
3. Enter a size inside the range and create it.
4. Open **Resize Canvas**, type an edge above the maximum, and press **Resize Canvas**. The dialog stays open and explains the limit. A size inside the range applies.

## D. Technical Implementation
- `apps/studio-web/src/editor/canvasLimits.ts` — tier table, device RAM read, and the integer range check.
- `packages/document/src/constants.ts` — absolute document ceiling raised to 3000×3000 so a legal tier can be created. Callers still refuse anything above the device tier.
- `useStorageAndFileSync.ts` — new-document and programmatic create both use the tier. A document-engine rejection is shown in the status line.
- `TopHudBar.tsx`, `GalleryOverlay.tsx`, `CanvasToolsDialogs.tsx` — the limit is visible, and resize apply refuses an over-limit size.
- `SecondaryToolsModalStack.tsx` — resize commits only after the same check.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/canvasLimits.test.ts`, `FIO-FMT-003`): every RAM boundary, the unknown-RAM fallback, and rejection of a non-integer or an edge past the tier.
- **Playwright** (`apps/studio-web/e2e/editor.spec.ts`, `FIO-FMT-003`): the New Document note, a refused over-limit size, a 600×600 canvas (above the old 512 cap), a refused resize, and a resize down to 64×64.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Chromium reports `navigator.deviceMemory` in coarse steps and often caps the value at 8, so the 3000 tier is not selected in that browser even when the machine has more RAM. The 3000 tier is still implemented and covered by the unit test when the reported RAM is at least 8.5 GB. Cel-count memory (`FIO-FMT-004`) is a separate limit.
