# packages/

Packages are created only when they have a clear responsibility and separation rationale (DEC-01).

## Implementation status

| Package | Responsibility | Sub-milestone | Status |
|---|---|---|---|
| `document` (`@pxlb/document`) | canonical document model, IDs, invariants, palette, opaque `PixelBuffer` contract | M1.2 / M1.4 | APPROVED WITH NOTES |
| `engine` (`@pxlb/engine`) | pure pixel operations, working buffers, Indexed8/RGBA8 semantics, region operations, conversion/quantization, compositor, renderer instructions | M1.3 / M2 | M1.3.4 revised; awaiting review |
| `formats` | V1–V4 reader/writer and `.pxlb` | M1.4 | Not started |
| `storage` | adapter contracts, revisions, sync, recovery; no Google SDK | M1.5 | Not started |
| `history` | transactions, command journal, memory budget | M4 | Not started |
| `tools` | tool registry, typed settings, state machine | M3 | Not started |
| `input` | pointer/keyboard/gesture arbitration | M5 | Not started |
| `animation` | frame/cel playback, tags, onion-skin descriptors | M6 | Not started |
| `studio-ui` | React workspace adapter | M5 | Not started |
| `integrations` | IndexedDB, Google Drive, PXLB HostAdapter | M4/M8/M10 | Not started |

Only `document` and `engine` exist at this point. Other entries remain planned boundaries, not empty directories.

## Engine boundary

- Public exports are defined in `packages/engine/src/index.ts`.
- `@pxlb/engine` may depend on `@pxlb/document` types and constructors, but not on React, Next, Supabase, Google SDK, DOM, or browser APIs.
- Immutable `PixelBuffer` values from `@pxlb/document` remain read-only. `WorkingPixelBuffer` is the only mutable representation, and its typed array is private.
- `commit()` copies the working bytes into a detached immutable buffer.
- Indexed8 operations (`readPaletteIndex`, `writePaletteIndex`, `lookupPaletteColor`, `resolveIndexedPixel`, palette-link checks) and RGBA8 operations (`readRgbaPixel`, `writeRgbaPixel`, channel validation) are implemented in M1.3.2.
- Transparency is an engine-level policy: `empty-index-0` (default) or `paper-index-0` for Indexed8; RGBA8 uses the alpha byte only.
- Region operations are implemented in `region.ts` and `region-operations.ts`: geometry, strict/clipped read, write, overlap-safe copy, and explicit clear. Every operation takes a mandatory `reject` or `clip` mode.
- Read operations return detached typed arrays owned by the caller; copy operations snapshot only the source region, never the full buffer.
- Conversion lives in `conversion.ts`: `convertIndexed8ToRgba8` requires an explicit `IndexedTransparencyPolicy`; `convertRgba8ToIndexed8` requires an explicit lossy `RgbaQuantizationPolicy` plus an explicit output `transparencyPolicy`, and returns that policy in `Indexed8ConversionResult`. Both return detached results and never modify the source.
- `empty-index-0` output preserves transparent pixels as index `0`. `paper-index-0` output treats index `0` as opaque Paper and rejects transparent or partial-alpha input; it never silently converts transparency to opacity.
- `npm run bench` runs the region and conversion benchmarks; `npm run bench:conversion` runs conversion only. Indexed8 benchmark inputs are capped at the 256-entry palette limit; the RGBA8→Indexed8 overflow case uses 300 unique RGB colors. Selection/transform tools, compositor, renderer, and history remain deferred.

Boundaries are enforced by `scripts/check-boundaries.mjs` via `npm run guard:boundaries`.
