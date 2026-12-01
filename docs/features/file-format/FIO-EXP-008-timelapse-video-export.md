# FIO-EXP-008 — Timelapse Video Export (24fps Constant + Speed Multiplier)

## A. Overview
- **Feature ID**: `FIO-EXP-008`
- **Feature Name**: Timelapse Video Export (24fps constant + Speed multiplier)
- **System / Subsystem**: File format, export (`FIO-EXP`)
- **Purpose**: Renders an artwork's recorded `.pxtl` timelapse history into a downloadable animated video at a constant 24 fps, repeating or skipping frames according to the selected speed multiplier.
- **Pixquare Reference**: `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/exporting.md` (`Timelapse exporting`, `Size multiplier`, `Speed multiplier`, `Pixquare footer`)
- **Dependencies**: `GAL-TLM-003` (`VERIFIED`), `FIO-EXP-005` (`IMPLEMENTED`)

## B. Functionality
- **Constant 24 fps Resampling (`timelapseVideo.ts`)**:
  - Decodes the active project's recorded `.pxtl` stream (`decodeTimelapse`) after flushing pending IndexedDB writes (`flushTimelapseQueue`), falling back cleanly to a 1-frame active composite snapshot when no automatic frames are stored.
  - Supports **Speed multiplier** presets `0.25×`, `0.5×`, `1×`, `2×`, `4×`, `8×`, `16×` (`normalizeTimelapseSpeed` clamps valid multipliers to `[0.25, 16]`).
  - Preserves constant **24 fps** frame cadence:
    - Below `1×` (`0.25×`, `0.5×`): repeats source frames evenly across `Math.round(sourceCount / speed)` output frames.
    - At `1×`: preserves every recorded frame 1:1 at 24 fps.
    - Above `1×` (`2×`, `4×`, `8×`, `16×`): skips intermediate frames evenly while preserving both the opening state and final artwork state whenever 2+ frames are emitted (or final frame when collapsed to 1).
  - Normalizes mixed-dimension `.pxtl` frames recorded across canvas resizes (`normalizeTimelapseFrameToCanvas`) onto the latest recorded canvas dimensions.
- **Constant-FPS Container Encoders (`animatedContainers.ts`)**:
  - **MOV (`.mov`, default)**: `encodeConstantFpsMov` writes QuickTime `raw ` 32-bit ARGB video with `timescale = 24` in `mvhd`/`mdhd` and `stts` `delta = 1` (`duration = frameCount`), yielding an exact `24/1` fps stream verified with `ffprobe` and `ffmpeg`.
  - **APNG (`.png`)**: `encodeConstantFpsApng` sets exact `fcTL` frame delay fraction `delay_num = 1`, `delay_den = 24` per frame.
  - **GIF (`.gif`)**: `encodeAnimatedGif` writes 24 fps cadence rounded to GIF centiseconds (`40ms` per frame).
  - Applies integer nearest-neighbor scaling (`1×`–`8×`) before optional post-scale `"Made with PXLB"` footer stamping (`watermark`).
- **Export Studio UI & Localization (`ExportModal.tsx`, `useExportImportController.ts`, `locale.ts`)**:
  - Adds a dedicated **Timelapse** tab (`export-tab-timelapse`) to Export Studio showing stored `.pxtl` frame/byte counts (`export-timelapse-meta`), Format (`MOV` default / `APNG` / `GIF`), Speed multiplier (`export-timelapse-speed`), Scale (`export-timelapse-scale`), badge checkbox (`export-timelapse-watermark`), live constant-24fps output readout (`export-timelapse-preview`), and **Export Timelapse Video** button (`export-timelapse-download`).
  - Localized across all 14 supported studio languages in `locale.ts`.

## C. User Workflow
1. Paint edits on a native project (automatic `.pxtl` frames are recorded by `GAL-TLM-003`).
2. Open **Export Studio** and switch to the **Timelapse** tab.
3. Choose the output format (**MOV**, **APNG**, or **GIF**), select **Speed multiplier** (`0.25×`–`16×`), choose integer pixel **Scale** (`1×`–`8×`), and optionally enable the **Made with PXLB** badge.
4. Click **Export Timelapse Video** to download `<title>-timelapse.<ext>`.

## D. Technical Implementation
- **Resampling & Export Coordinator**: `apps/studio-web/src/editor/timelapseVideo.ts`
- **Constant-FPS Container Encoders**: `apps/studio-web/src/editor/animatedContainers.ts` (`TIMELAPSE_VIDEO_FPS`, `encodeConstantFpsMov`, `encodeConstantFpsApng`)
- **Controller & Wiring**: `apps/studio-web/src/editor/controllers/useExportImportController.ts` (`handleExportTimelapseVideo`), `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`, `apps/studio-web/src/App.tsx`
- **Export Studio UI & i18n**: `apps/studio-web/src/editor/components/ExportModal.tsx`, `apps/studio-web/src/editor/locale.ts`

## E. Testing
- **Unit (`apps/studio-web/src/editor/timelapseVideo.test.ts`)**:
  - Speed multiplier resampling (`0.25×`, `0.5×`, `1×`, `2×`, `16×`) with start/end preservation and invalid-speed normalization.
  - Constant-24fps QuickTime MOV (`mvhd`/`mdhd` timescale `24`, `stts` count/delta `1`, scaled ARGB samples) and APNG (`fcTL` `1/24` delay fraction).
  - Full `.pxtl` encode → decode → mixed canvas resize normalization → post-scale watermark → MOV/APNG/GIF output and preview summary computation.
- **Playwright E2E (`apps/studio-web/e2e/timelapse-export.spec.ts`)**:
  - Paints 4 distinct strokes, opens **Export Studio → Timelapse**, verifies recorded metadata and 24fps preview, downloads `1×` MOV (`timescale = 24`, `4` frames), `2×` MOV (`timescale = 24`, `2` frames), and `0.5×` watermarked `2×` APNG (`8` frames, `64×78`, `1/24` `fcTL`), verifying status messages and downloaded file headers.
- **Container Validation**:
  - Validated `encodeTimelapseVideo` MOV output via `ffprobe` (`codec_name=rawvideo`, `pix_fmt=argb`, `r_frame_rate=24/1`, `avg_frame_rate=24/1`, `duration=0.125000`, `nb_frames=3`) and `ffmpeg -v error -i ... -f null -`.

## F. Completion
- **Status**: `VERIFIED`
- **Known Limitations**: MOV output uses uncompressed 32-bit ARGB (`raw `) in-browser without WebCodecs/FFmpeg H.264 transcoding, matching `FIO-EXP-009` container semantics; browser HTML `<video>` players typically require desktop players (QuickTime/VLC/FFmpeg) for `raw ` ARGB, whereas APNG and GIF options play directly in browsers. Speed multiplier presets cap at `[0.25×, 16×]` and per-project streams follow `GAL-TLM-003` recording caps (`5000` frames / `32 MiB`).
