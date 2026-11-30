# FIO-FMT-005 — Native .pxtl Timelapse Stream

## A. Overview
- **Feature ID**: `FIO-FMT-005`
- **Feature Name**: Native .pxtl Timelapse streaming binary format
- **System / Subsystem**: File format
- **Purpose**: Reads and writes a `.pxtl` file as a sequence of timelapse frames that can be appended without rewriting earlier frames.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/binary-specs/timelapse-specs-.pxtl-file.md`
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/binary-specs.md` (`Size`, `ARGBColor`, little-endian)
- **Dependency**: `FIO-FMT-001` (implemented)

## B. Functionality
- A `.pxtl` file is `TimelapseFrame` records one after another.
- Each frame is little-endian: signature `0xffffffff`, canvas width, canvas height, compressed byte length, then zlib-compressed color data.
- Decompressed colors are `ARGBColor` bytes in R, G, B, A order. Channels are stored premultiplied and restored to straight RGBA on read.
- A signature other than `0xffffffff` is a legacy frame. The file is ignored.
- A truncated record, a color buffer that does not match the size, or a size above the 3000 ceiling is rejected.
- Export Studio → **Project .pxlb** → **Download .pxtl timelapse snapshot** writes the current composite as one frame. **Read .pxtl timelapse** reports how many frames are in the file and the first frame's size. It does not replace the open artwork.

## C. User Workflow
1. Open **Export Studio** and the **Project .pxlb** tab.
2. Download a `.pxtl` snapshot of the canvas.
3. Read that file back. The status line reports the frame count and size. The open canvas stays as it was.

## D. Technical Implementation
- `apps/studio-web/src/editor/pxtl.ts` — encode, append, and decode.
- `apps/studio-web/src/editor/pxFormat.ts` — existing zlib compress and decompress.
- `useExportImportController.ts`, `ExportModal.tsx`, `SecondaryToolsModalStack.tsx`, `App.tsx` — snapshot download and file read.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/pxtl.test.ts`, `FIO-FMT-005`): two-frame append, opaque and fully transparent pixels, the `0xffffffff` header, and rejection of a legacy signature, an empty file, and a truncated header.
- **Playwright** (`apps/studio-web/e2e/editor.spec.ts`, `FIO-FMT-005`): a painted canvas downloads `untitled.pxtl` with signature `0xffffffff` and size 32×32, then reading that file reports one 32×32 frame and leaves the painted pixel in place.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: This is the file format and a one-frame snapshot. Automatic stroke recording (`GAL-TLM-003`) and timelapse video export (`FIO-EXP-008`) are separate features. Legacy frames are ignored rather than converted.
