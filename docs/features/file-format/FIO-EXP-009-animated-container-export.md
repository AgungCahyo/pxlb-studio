# FIO-EXP-009 — Animated Container Export (GIF, APNG, MOV)

## A. Overview
- **Feature ID**: `FIO-EXP-009`
- **Feature Name**: Animated Container & Video Export (GIF, APNG, MOV)
- **System / Subsystem**: File format, export
- **Purpose**: Exports the selected timeline frames as a looping GIF, a lossless APNG, or a QuickTime MOV.
- **Pixquare Reference**: `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/exporting.md` (`File extension`, `Animation direction`, `Frames`)
- **Dependencies**: `FIO-EXP-001` (implemented), `ANI-TAG-001` (implemented)

## B. Functionality
- Export Studio → **Animation** chooses GIF (`.gif`), APNG (`.png`), or MOV (`.mov`).
- Scale is 1×, 2×, 4×, 6×, or 8×, nearest-neighbor.
- Direction is forward, reverse, or ping-pong. Ping-pong does not repeat the first or last frame.
- The frame range defaults to the whole timeline when Export Studio opens.
- Each frame keeps its timeline duration, divided by the animation speed multiplier. Delays shorter than 20ms are stored as 20ms.
- GIF is GIF89a with a Netscape infinite loop. Delays are centiseconds, so they round to the nearest 10ms, and the file holds at most 256 colors with one transparent index.
- APNG is lossless RGBA. `num_plays` is 0 (infinite). The first frame is a normal PNG image, so a viewer that ignores animation shows that frame. The file extension is `.png`.
- MOV is a QuickTime file with one `raw ` video track. Pixels are 32-bit ARGB and the timescale is 1000, so each sample delta is the delay in milliseconds.

## C. User Workflow
1. Open **Export Studio** and choose **Animation**.
2. Choose GIF, APNG, or MOV.
3. Set scale, direction, and the frame range.
4. Download. The status line reports the container, the frame count, and the scale.

## D. Technical Implementation
- `apps/studio-web/src/editor/export.ts` — existing GIF89a encoder, nearest scale, and `orderFramesByDirection`.
- `apps/studio-web/src/editor/animatedContainers.ts` — APNG and QuickTime encoders, `finalizeAnimatedFrames` (applies nearest-neighbor scaling first and optional post-scale watermark bar afterward so container dimensions always stay exact), file extension, and MIME type.
- `apps/studio-web/src/editor/components/ExportModal.tsx` — Animation tab. Opening the dialog sets the range to every current frame.
- `apps/studio-web/src/editor/controllers/useExportImportController.ts` — composites the selected frames, applies the speed multiplier, delegates post-scale watermarking + timing normalization to `finalizeAnimatedFrames`, then encodes the chosen container.
- Frames are ordered before encoding, so direction applies to GIF, APNG, and MOV alike.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/animatedContainers.test.ts`, `FIO-EXP-009`): direction ordering; GIF centisecond delays and the 20ms floor; APNG signature, infinite loop, two frame delays, both frames' pixels, and 2× scale; MOV `ftyp`/`qt  `, `raw ` size, timescale 1000, a 0ms delay stored as 20ms, ARGB samples, and `finalizeAnimatedFrames` post-scale watermark bar sizing.
- **Playwright** (`apps/studio-web/e2e/animated-export.spec.ts`, `FIO-EXP-009`): a two-frame document downloads `untitled.gif` (`GIF89a`), `untitled.png` (APNG, 32×32, two frames, infinite loop), and `untitled.mov` (`ftyp` / `qt  ` / `raw `).
- **Container validation**: Verified `encodeAnimatedMov` output with `ffprobe` and `ffmpeg -f null -` (`codec_name=rawvideo`, `pix_fmt=argb`) on both even (`16×16`) and odd watermarked (`45×45`) streams.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: GIF color is quantized. MOV uses uncompressed 32-bit ARGB (`raw `), so HTML `<video>` playback depends on QuickTime/VLC/FFmpeg codec support rather than browser H.264 decoders. The shared scale control stops at 8×. A delay above 65535ms is clamped. Timelapse video export remains `FIO-EXP-008`.
