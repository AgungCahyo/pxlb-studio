# PXLB Studio

Browser pixel editor. The classic 2D canvas, timeline, tileset workspace, tilemap workspace, and optional six-face volume share one `ProjectDocument`. Production builds keep 3D off unless `NEXT_PUBLIC_PXLB_3D_ENABLED` is set.

The competitive landscape in `audit/competitive-landscape/` is approved. Phase 1 is in place: clean export pixels, honest labels, a full-document round trip, and CI. Phase 2 connects the workspaces: classic tilemap layers migrate into the tile workspace on open, the six-face volume stays stale until you rebuild it, and export can write a project manifest plus a Tiled map.

## Commands

```bash
npm run typecheck
npm run guard:boundaries
npm test
npm run check
npm run dev
npm run build:web
npm run test:e2e
```

`npm run check` runs typecheck, the package boundary script, and Vitest. `npm run dev` serves the editor at `http://127.0.0.1:3000`. `npm run test:e2e` starts that server and runs Playwright against installed Google Chrome.

Pull requests run `.github/workflows/check.yml`: typecheck, boundaries, Vitest, and a focused Playwright set (`tileset-tilemap`, volumetric workflow, the 3D production flag, and the classic brush spec).

## Packages

- `@pxlb/document` — immutable `ProjectDocument`: frames, layers, cels, palette, guides, effects, tile workspace data, and volumetric data.
- `@pxlb/engine` — pixel buffers and region operations. It does not own documents or React.
- `@pxlb/volumetric` — six-face projection, voxel reconstruction, and meshing.
- `@pxlb/studio-web` — the Vite/React editor, file codecs, and browser storage.

The engine never mutates an immutable project snapshot. A `WorkingPixelBuffer` is a separate mutable object. `commit()` creates a detached immutable `PixelBuffer`.

## What the editor saves

IndexedDB holds the gallery. JSON (`.pxlb.json`) and `.px` are the project files. Publish sends a PNG of the active frame with effects and without onion skin. The on-canvas preview can still show onion skin. Sprite-sheet JSON labeled for Unity or Godot is a PXLB layout, not a native engine resource.
