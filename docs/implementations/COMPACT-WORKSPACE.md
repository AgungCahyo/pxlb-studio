# Compact workspace

UI-only pass on the studio shell. Drawing tools, project data, and the pixel engine are unchanged. `FIO-EXP-009` was not part of this work, and the feature tracker has no row for this pass.

## What was crowded

- Width `<=820px` wrapped the toolbox under the settings cluster, adding a second header row.
- Width `<=620px` stacked the open gesture pad, palette, and timeline, then lifted that stack `46px` for the corner toggles. Canvas padding reserved only `156px`, which is shorter than that stack.
- The phone slider rail used a fixed `388px` clearance, and the `max-height: 540px` rule also matched narrow landscape phones.

## What changed

- `<=820px`: one horizontally scrolling tool row. Tablet dock height is `128px` when the viewport is taller than `540px`.
- `<=620px`: dock height follows `--dock-effective-height`, and the canvas padding uses that same variable. Symmetry, preview, and reference sit in the status row instead of a second strip over the canvas. Settings, the new-document form, additional tools, and the color picker are fixed inside the viewport. A fresh load at this width starts with preview closed.
- `<=700×420`: gesture, palette, and timeline share one dock row so a landscape phone keeps a drawable canvas.

Desktop widths above `820px` keep the previous dock. `1280×720` still uses the existing short-height rule.

A follow-up made the palette header and timeline toolbar follow panel resize. Dock columns use `minmax(0, var(--palette-width))` instead of fixed tracks at `1080px` and `820px`. Palette actions scroll inside the header. Timeline buttons scroll in the bottom dock and wrap in a side dock.

## Checks

See `docs/implementations/AGENT-HANDOFF-REPORT.md` section I for the viewport table and command results. Geometry is covered by `apps/studio-web/e2e/compact-workspace.spec.ts`.
