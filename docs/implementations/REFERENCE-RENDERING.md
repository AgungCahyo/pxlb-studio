# Reference image rendering

## Root cause

Floating reference images (`ReferenceBoard` in `FloatingPanels.tsx`) display the original file through a blob URL. Import does not decode, resize, or compress that file. Color sampling draws the image at `naturalWidth` × `naturalHeight` and reads one source pixel.

The panel and floating board then scale that `<img>` with CSS (`width: 100%`, `object-fit: contain`, and a board width default of 180px). Those rules did not set `image-rendering`, so the browser used smooth interpolation. That is display scaling, not a low-resolution copy of the file.

Measured on the rendered element:

| Source | Display |
| --- | --- |
| 8×8 pixel PNG | 232×165 CSS px manager box. The square is fit to the 165px side, about 20 CSS px per source pixel. `image-rendering` was `auto` before the fix. |
| Same 8×8, floating board after a resize drag | 262 CSS px wide |
| Same 8×8, 390×844 viewport, device pixel ratio 2 | 282 CSS px wide, screenshot 564 device px (ratio 2) |
| 80×20 gradient | Upscaled in the same manager box |

Device pixel ratio was already handled by the browser for `<img>`. No intermediate bitmap and no `imageSmoothingEnabled` path is involved in this feature. The artwork canvas still uses `imageSmoothingEnabled = false` and `image-rendering: pixelated`; that path was not changed.

## Rendering change

Each reference image has `sampling: 'nearest' | 'bilinear'`. New images default to `nearest`. The manager preview, filmstrip, and floating board use `image-rendering: pixelated` for Sharp and `auto` for Smooth. Smooth is the browser's own bilinear scaling. The app has no bicubic resampler, so none was added. The original blob URL is unchanged. Position, opacity (the images are fully opaque elements), rotation (reference boards are not rotated), size, and drag behavior are unchanged.

The first CSS attempt lost to `.reference-window > img { image-rendering: auto }` because that selector is more specific than a class. The sharp rule is `.reference-window > img.reference-nearest` and the matching board and thumb selectors.

## Visual checks

`apps/studio-web/e2e/reference-rendering.spec.ts` screenshots the rendered image and reads those pixels:

- Sharp, 8×8 enlarged: source pixels (1,1), (5,1), and (1,5) stayed pure red, green, and blue (channel above 240, the other color channels below 16).
- Smooth, same image: 13 pixels around the red/green seam contained both red and green above 40.
- 80×20 gradient: 79 sampled colors in Sharp, 114 in Smooth.
- Transparent quadrant of the 8×8 PNG matched the panel background instead of an opaque fill.
- Floating board resize to 262 CSS px kept the red source pixel pure in Sharp.
- Phone viewport at device pixel ratio 2: screenshot was 564 px wide for a 282 CSS px element, and the red source pixel stayed pure.
- The artwork canvas computed style stayed `pixelated`.

`npm run typecheck` passed. The full unit suite and the full Playwright suite were not re-run.

## Files

- `apps/studio-web/src/editor/components/FloatingPanels.tsx`
- `apps/studio-web/src/editor/controllers/useReferenceBoardController.ts`
- `apps/studio-web/src/App.tsx`
- `apps/studio-web/src/styles.css`
- `apps/studio-web/e2e/reference-rendering.spec.ts`

## Limits

Reference layers still go through `decodeImageFileToReferenceFrames`, which nearest-neighbor fits the file into the document canvas and stores that bitmap. That is separate from the floating reference board, and it was left in place so existing projects and the main canvas composite stay as they are. Smooth mode is browser `image-rendering: auto`, not a custom bicubic kernel. A photograph left on Sharp will look blocky when scaled; switch that image to Smooth.
