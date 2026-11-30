# Stabilizer performance and theme

## Delay

`advanceStabilizer` uses the existing factor: `alpha = 1 - min(95, value) / 100`. The UI range stays `0–100`, step `5`, default `0`.

The old `stabilizePoint` path rounded after every step. At value 100 the step is 5% of the remaining gap, so a gap under about 10px rounded back to the same pixel and the brush stopped. Repeated calls from `(0,0)` toward `(8,0)` at value 100 stayed at `(0,0)`. The stroke engine now stores the fractional position on the active stroke and rounds only when choosing the next pixel. If that pixel is the one already stamped, `continueStroke` returns before brush-size work, stamp options, `stampBrush`, and `renderPreview`.

Pointer moves still take one step immediately. If the pointer then stays still for 32ms while the button is down, the same step repeats once per animation frame until the filtered point is within 0.5px of the pointer. A new pointer sample replaces that scheduled step, so a moving pointer is not stepped twice in the same turn. `finishStroke` cancels the follow. The committed stroke is the filtered position at release.

### Measured, same 200-sample path

Cursor advances 1px per sample. Math time is only `advanceStabilizer`. The 40px column is a separate held target, counted in steps of the same function.

| Value | Stamped pixels | Unchanged samples | End x | Math | Steps to close 40px |
| --- | --- | --- | --- | --- | --- |
| 0 | 200 | 0 | 200 | 0.054ms | 1 |
| 25 | 200 | 0 | 200 | 0.042ms | 4 |
| 50 | 199 | 1 | 199 | 0.069ms | 7 |
| 75 | 197 | 3 | 197 | 0.054ms | 16 |
| 100 | 181 | 19 | 181 | 0.041ms | 86 |

The trail (19px at value 100 on this path) and the 86-step close are the stabilizer. They are not extra arithmetic. Stamping the 19 unchanged samples on a 32×32 buffer with an 8px square brush measured 2.113ms. That stamp, and the preview render that used to follow it, is skipped when the rounded pixel does not change. The 2.113ms figure does not include `renderPreview`.

## Theme

The popover used `createPortal(..., document.body)`, so it did not inherit `.studio.theme-*` variables and stayed on the `:root` dark panel. The portal target is `.studio`, with `document.body` only if that node is missing. Background, text, border, and slider accent already referenced `--panel`, `--text`, `--border`, and `--accent`. `.theme-pixquare-classic` now sets `color-scheme: light` so the native range track follows the light theme. Dark themes keep the dark scheme from `:root`.

## Checks

- `npm test`: 32 files, 247 tests
- `npm run typecheck`
- `npm run build`
- Playwright `apps/studio-web/e2e/stabilizer-rail.spec.ts`: 4 passed, including theme tokens for Classic, Dark Citrus, and Pixquare Dark, and a held stabilizer-100 stroke reaching pixel `(18,12)`

## Limits

Follow-up stops when the pointer is released. The 95 clamp is unchanged, so value 100 still takes many frames to close a long gap. The stamp figure is not a full compositor benchmark. The full Playwright suite was not re-run.
