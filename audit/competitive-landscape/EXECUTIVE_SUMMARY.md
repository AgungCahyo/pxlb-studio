# Executive summary

**Audit date:** 7 December 2026  
**Owner status:** APPROVED, 7 December 2026. The findings, internal position B, and the Phase 1–2 sequence are the working decision. This approval does not authorize implementation.  
**Repository reviewed:** `studio-engine-pxlb`  
**Market sources:** official docs, changelogs, and vendor pages for Aseprite, LibreSprite, Pixelorama, Manabit, Pixel Composer, Pixquare, Resprite, Pyxel Edit, Pro Motion NG, PixelOver, Novaboard, and Bitstitch. No competitor was installed. The PXLB test suite was not executed. Details and citations are in the six companion files in this folder.

## Answer

PXLB Studio can realistically become a unified pixel art production environment. It is not that environment yet, and it should not use the claim in public until two things are true: the classic editor is trustworthy on save, reload, and publish, and the sprite, the tileset, and the map are one asset graph with an export an engine can open.

The opportunity is real because the market is fragmented by job, not because it lacks editors. Aseprite (and LibreSprite, Pixquare, Bitstitch) own the flipbook and the `.aseprite` social standard. Pyxel Edit owns tiles that stay live after placement. Resprite and Pixelorama own terrain rules. PixelOver owns rigs and pixelated turnarounds. Pixel Composer owns the non-destructive node graph. Manabit owns editable vectors, a small modifier stack, and actual cloud projects. None of them is a browser project that keeps a sprite, a referenced tileset, a map, and an optional orthographic volume together.

PXLB has already built most of the pieces of that project, inside one `ProjectDocument`. The pieces are not connected tightly enough to be a workflow. Two tile systems sit side by side. Enabling 3D copies the current frame into a front face once, clamps the volume to 256, and does not follow later 2D edits. Sprite-sheet options labeled for Godot and Unity are custom JSON. The in-app guide promises autotile sets, and there is no autotile solver. Community publish sends a PNG, and in the classic editor that PNG is taken from a composite that includes onion skin when onion skin is on. Production builds hide 3D unless `NEXT_PUBLIC_PXLB_3D_ENABLED` is set. `.env.production` does not set it.

The goal is not the longest feature list. The 314-row tracker is a Pixquare parity catalog: 274 rows are marked IMPLEMENTED, usually with “existing baseline” tests and no feature note. That number is not a competitive advantage. Thirty-nine rows have a named test. One row, Godot and Unity `.px` importer plugins, is still pending.

## What must be true before the positioning is credible

1. **Publish and flattened export use the clean frame.** Onion skin stays on the canvas and stays out of the file the artist posts.
2. **A project round-trips.** JSON and `.px` keep guides, effects, the tile workspace, and the volume, and they go through document validation. The root `README.md` still describes an early milestone with no project format and no timeline. The code has moved on. The README has to follow.
3. **Browser tests run on change.** Vitest and Playwright already exist and are separate scripts. No GitHub workflow was found. The tile and volumetric specs are the evidence those workspaces are wired. They do not protect anyone until they run.
4. **One tile model.** Classic tilemap layers (`Cel.tilemapContent`, `.pxts`) and the Tileset/Tilemap workspaces (`document.tilemap`, sliced source images, flips and rotation) must stop being peer products. Capture-from-2D can remain as a labeled snapshot.
5. **Export names match the bytes.** Tiled JSON, or another format a tool already opens, is the map target. The current Godot and Unity sprite JSON should be renamed until a file has been opened in those editors. Aseprite import should keep groups and slices, and should warn on tilemap chunks it still skips.
6. **2D and the volume have a visible contract.** Stale is an acceptable state. Silent rebuild of the classic canvas is not. Extrusion, character parts, and the six-face volume need to be one named workflow or two named workflows. The production flag is either on, with that contract tested, or off and absent from the product sentence.
7. **The guide stops saying autotile** until terrain rules exist and export their bits. Resprite and Pixelorama already ship this. A string field named `terrainMask` is not a reason to say it.

Bones, a node graph, native mobile shells, and a marketplace are not on that list. PixelOver, Pixel Composer, Pixquare, Resprite, and itch already cover them. The landing page already marks the marketplace as roadmap. That honesty should be the standard for the rest of the copy.

## Recommended position

**Internal north star:** an all-in-one pixel art production studio (position B).

**External claim until the seven conditions above hold:** a local-first browser pixel editor with separate workspaces on one document.

Position A, “a more complete Aseprite”, makes the classic editor the whole company and loses to the format Aseprite defines. Position C, Studio plus Community plus Marketplace, needs a server this repository does not contain and a project file other people can trust. Community publish of a cover image can stay. It is not the product.

“Unified underneath, modular on the surface” fits the code’s shape: framework-free document and engine packages, and workspaces that hide the classic canvas instead of replacing its tools. It fits the behavior only after workspaces share asset ids. A shared TypeScript type with optional blobs is the starting point, not the achievement.

## Largest gaps, in order

| Rank | Gap | Bucket |
| --- | --- | --- |
| 1 | Two tile systems | Critical |
| 2 | Engine export is a dialect | Critical |
| 3 | `.aseprite` drops slices, groups, and tilemaps | Critical |
| 4 | 2D/volume sync is a one-shot copy, and 3D is off in production | Critical |
| 5 | Publish composite, stale README, tests not wired to CI | Critical |
| 6 | Effect stack is real and not export-safe or keyframed | Opportunity, later |
| 7 | Terrain rules | Opportunity, only after one tile model and a real map export |
| 8 | Drive sync of the project | Ecosystem, after round-trip |
| 9 | Vectors and bones | Experiment. Do not schedule |
| 10 | Marketplace | Experiment. The landing page is already right |

## Facts, assumptions, recommendations

**Verified in this pass:** the document schema, the two tile paths, volumetric enable/copy/clamp behavior, the effect-cache full-buffer hash, Aseprite chunk coverage in `formats.ts`, the Godot/Unity JSON builders, the production 3D flag, the publish pixel source, the absence of a service worker and of a marketplace implementation, and the competitor claims cited in `MARKET_LANDSCAPE.md`.

**Not re-proven:** that Vitest or Playwright is currently green; every older risk-register bug; Firebase security rules; the pxlb.fun server; competitor apps by using them.

**Assumption:** the team building this repo is the team that can maintain one SPA. A larger team elsewhere would not change the technical order. It would only make position C easier to staff too early.

**Recommendation:** spend the next cycle on Phase 1 and the tile-model decision. Preserve the classic 2D editor. Do not add a dependency, a rig, or a store to make the matrix look full.
