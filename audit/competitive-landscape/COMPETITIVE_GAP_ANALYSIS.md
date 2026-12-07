# Competitive gap analysis

**Audit date:** 7 December 2026  
**Question this file answers:** which gaps are worth closing, in what order, and which blanks should stay blank.

Classifications for PXLB come from `PXLB_CAPABILITY_AUDIT.md`. Competitor facts come from `MARKET_LANDSCAPE.md`. A missing competitor feature is not a PXLB requirement.

## Central finding

PXLB can become a unified pixel production environment only if “unified” means one project whose sprite, tiles, map, and optional volume stay in sync and export honestly. The repository has already paid for most of the surface: a classic editor, two tile implementations, an effect stack, a six-face reconstructor, a Drive client, and a community publish client. The production value is still fragmented inside `ProjectDocument`.

The market does not have an empty throne. Aseprite owns interchange. Pyxel Edit owns live tiles. Resprite and Pixelorama own terrain rules. PixelOver owns rigs and turnarounds. Pixel Composer owns the node graph. Manabit owns editable vectors plus cloud projects. Bitstitch owns reviewed assistant edits. PXLB’s open seat is the browser project that connects jobs those tools leave in separate files, starting with sprite, tileset, and map, and only then a volume.

That seat is not credible today. A credible version is a smaller promise: the classic editor is reliable, there is one tile model, exports say what engines can actually open, and 3D is either on and explained or off and not advertised.

## Gap list, ranked

Rank is by user value for an indie who currently hops between a sprite editor and a map tool, then by whether PXLB can do it without injuring the classic editor. Feasibility and cost are judgments, marked as such.

### 1. One tile pipeline

| | |
| --- | --- |
| PXLB today | PARTIAL. Classic tilemap layers and the tile workspace do not share placements |
| Competitors | Aseprite, Pyxel Edit, Pixelorama, Resprite, and Pro Motion each have one model |
| User value | High. Two tile buttons that disagree will erase trust faster than a missing brush |
| Differentiation | Medium until they are one model. High after that, because the same document already holds the sprite |
| Feasibility | Medium. Both models are already on `ProjectDocument`. The work is a migration and a UI decision, not a new engine |
| Cost | High. Stroke engine, `.pxts`, workspace chunks, and `.px` chunks all touch tiles |
| Regression risk | High on the classic tilemap layer and on `useStrokeEngine.ts` |
| Dependencies | None outside the repo. Blocks honest autotile and engine map export |
| Impact on classic 2D | Must stay opt-in. Raster layers and the existing tilemap layer have to keep opening |

**Recommendation:** pick the workspace model (`TilemapProjectData` plus source-backed definitions) as the project’s tile asset, and make the classic tilemap layer a view or a migration into it. Do not keep both as peer features.

### 2. Export that an engine can open, described accurately

| | |
| --- | --- |
| PXLB today | PARTIAL. PNG, GIF, APNG, sheet JSON dialects, custom tile JSON, GLB. Godot and Unity labels are custom JSON. `FIO-ECO-002` plugins are pending |
| Competitors | Aseprite’s JSON is the de facto standard. Pixelorama writes a Godot `TileSet`. Resprite reports Tiled |
| User value | High. “Game-ready” is the phrase that makes a production studio different from a drawing toy |
| Differentiation | High if one package contains the sheet, the map, the palette, and frame timing. Low if it is another dialect |
| Feasibility | Medium for Tiled JSON and for Aseprite-compatible sheet JSON that already exists. High for a real Godot `.tres` writer. A plugin is a second repo |
| Cost | Medium for a Tiled map plus an honest rename of the Godot/Unity sprite JSON. High for in-engine importers |
| Regression risk | Low if new exporters are pure functions next to `export.test.ts`. Medium if the export modal starts hiding working PNG paths |
| Dependencies | Gap 1, if the map export is supposed to include tileset identity |
| Impact on classic 2D | None if export stays a read-only projection of the document |

**Recommendation:** ship Tiled JSON and an Aseprite-layout sheet from the one tile model. Rename or relabel the current Godot and Unity sprite JSON so it cannot be mistaken for a native resource. Defer engine plugins until a file has been opened in Godot and Unity by a person.

### 3. Aseprite files that keep the chunks artists use

| | |
| --- | --- |
| PXLB today | PARTIAL. Palette, layers, and cels. Groups flattened. No slice chunk `0x2022`, no tileset chunk `0x2023` |
| Competitors | LibreSprite also drops groups, slices, and tilemaps, and it says so. Bitstitch claims slices. PixelOver imports layers, frames, and tags into its own scene |
| User value | High. `.aseprite` is how projects arrive |
| Differentiation | Low as a feature, high as a credibility tax. Failing it makes every other claim look like a clone checklist |
| Feasibility | Medium. The format is documented. Tilemap chunks are the hard part and depend on gap 1 |
| Cost | Medium for slices and groups. High for tilemaps |
| Regression risk | Medium. A decoder that accepts more chunks must not corrupt files it already opens |
| Dependencies | Gap 1 for tilemaps. Slices can proceed alone |
| Impact on classic 2D | Imported files become ordinary documents. Drawing behavior should not change |

**Recommendation:** slices and group hierarchy first. Tilemap chunks only after there is one internal tile model to receive them. Warn on skipped chunks instead of succeeding silently.

### 4. Explicit 2D / volume sync, with the classic canvas left intact

| | |
| --- | --- |
| PXLB today | PARTIAL. Enabling volumetric mode copies the current frame into the front face, clamps to 256, and reconstructs. `autoReconstructOn2DEdit` defaults to false. Extrusion and character-part controls still sit in the 3D panels |
| Competitors | Nobody else reconstructs six orthographic faces into voxels. PixelOver, Pixel Composer, and Pixelorama solve different 3D problems |
| User value | Medium until the flag is on for real users. High for the people who came for this feature |
| Differentiation | High, and easy to destroy by making 2D edits silently rebuild a volume |
| Feasibility | Medium. Sync states already exist on the volumetric block (`2d-ahead`, `3d-ahead`, `diverged`) |
| Cost | Medium for an explicit “update front from 2D” and “rebuild volume” action. Very high for live two-way sync |
| Regression risk | High if classic strokes start writing face buffers. Low if sync stays a command |
| Dependencies | A product decision to turn the production flag on, or to stop talking about 3D in production |
| Impact on classic 2D | The `2d` view must remain the cel timeline. Face painting should keep using the synthetic surface document |

**Recommendation:** commands and a visible sync state. Do not turn on `autoReconstructOn2DEdit` by default. Decide whether extrusion/character mode and the six-face volume are one workflow or two. Two unlabeled 3D models is the same mistake as two tile models.

### 5. Classic-editor credibility: publish pixels, reload, and a test that runs

| | |
| --- | --- |
| PXLB today | IMPLEMENTED editor. PARTIAL trust. Classic community publish still receives the onion-skin composite. No `.github` workflow was found. Playwright is outside `npm test`. `README.md` describes a milestone that the app has left behind |
| Competitors | Aseprite and Pyxel Edit are judged on whether the file that reopens is the file that was saved |
| User value | High. Every advanced workspace inherits this trust |
| Differentiation | None. This is the entry fee |
| Feasibility | High for the onion-skin publish fix and for CI. Medium for a full round-trip fixture of `.px` |
| Cost | Low for the publish pixel source. Medium for CI and fixtures |
| Regression risk | Low if the fix is “pass the clean frame”, which `threeDComposite` already computes for another reason |
| Dependencies | None |
| Impact on classic 2D | The on-canvas onion skin stays. Only the pixels handed to publish and, by the same rule, to a flattened export, change |

**Recommendation:** this is Phase 1, ahead of new tools. Also correct the user-guide sentence that claims autotile. That is a one-line credibility bug.

### 6. Non-destructive stack that matches the animation

| | |
| --- | --- |
| PXLB today | PARTIAL. `DocumentEffect` is stored and composited. It is not keyframed. Layer `fx*` fields are a second mechanism. Onion skin is mixed into the same buffer |
| Competitors | Manabit bakes on request and covers every frame of a layer. Pixelorama 1.2 keyframes effect parameters. Pixel Composer is a graph. PixelOver’s shaders stay live |
| User value | Medium. High for anyone who already uses the glow stack and then exports a dirty frame |
| Differentiation | Medium if effects can be toggled per tag and excluded from export cleanly. Low if the next step is a node editor |
| Feasibility | Medium. The effect record already has scope and params |
| Cost | Medium to separate preview composite from export composite, and to apply a stack across frames without baking. High to keyframe params |
| Regression risk | Medium. `model.ts` compositing feeds publish |
| Dependencies | Gap 5. Do not animate effects before the still frame is trustworthy |
| Impact on classic 2D | Preview can stay rich. Export needs an explicit “bake effects” choice |

**Recommendation:** Phase 3, after the composite used for export is defined. Do not start a node graph. Pixel Composer already is that product.

### 7. Terrain rules, after one tile model exists

| | |
| --- | --- |
| PXLB today | MISSING. `terrainMask` is an optional string. The user guide claims autotile sets |
| Competitors | Resprite ships Corner, Edge, and Mixed rules on rectangle and isometric maps. Pixelorama 1.2 ships one terrain and exports bits toward Godot. Both vendors describe the limits |
| User value | High for map-heavy games. Zero for portrait and animation work |
| Differentiation | Low if it is a thin copy of Resprite. Medium if the rules live in the same project as the sprite and the Tiled export |
| Feasibility | Medium once gap 1 has a single definition id to attach bits to. Low if both tile systems have to learn it |
| Cost | High for a good solver. A bad solver is more expensive because artists will fight it |
| Regression risk | Medium, confined to the tile workspace if the classic brush is untouched |
| Dependencies | Gaps 1 and 2 |
| Impact on classic 2D | None if terrain painting is a tile-workspace tool |

**Recommendation:** important opportunity, not a critical gap. Ship it only when the bits round-trip through the Tiled or Godot export. Until then, delete the autotile claim from the guide.

### 8. Cross-device continuity of the project, not of a PNG

| | |
| --- | --- |
| PXLB today | PARTIAL. IndexedDB on one browser profile. Drive client exists and production Firebase env vars are empty. Publish uploads a flattened image. No service worker |
| Competitors | Manabit documents cloud projects and quotas. Desktop tools use the filesystem. Novaboard advertises local offline data |
| User value | Medium. High for the tablet story the responsive layout is reaching for |
| Differentiation | Medium against Aseprite, low against Manabit until quotas, conflict behavior, and offline cold start are real |
| Feasibility | Medium. The Drive adapter and the JSON envelope already exist |
| Cost | Medium to make production Firebase configuration explicit and to test conflict copies. High to promise phone-to-desktop continuity |
| Regression risk | Medium. A bad sync can destroy the only copy of a project |
| Dependencies | Gap 5. Do not sync a document whose `.px` and JSON forms disagree |
| Impact on classic 2D | Local drawing must keep working signed out |

**Recommendation:** Phase 4. Fix the production configuration and document the failure mode before adding a second cloud.

### 9. Editable vectors and bones

| | |
| --- | --- |
| PXLB today | MISSING. Shape tools rasterize. No armature types |
| Competitors | Manabit and PixelOver ship vectors. PixelOver ships bones and IK. Aseprite’s maintainer has argued against building armatures into a frame editor. Pixelorama’s bone pull request was closed |
| User value | Medium for a subset of animation. Low for tiles and pixel illustration |
| Differentiation | Negative if it makes the classic canvas feel like a rigging tool. The six-face volume is a sharper difference than a late bone editor |
| Feasibility | Low without a second document model for paths and weights |
| Cost | Very high |
| Regression risk | Very high if shapes stop committing to pixels |
| Dependencies | A stable classic editor and a reason artists cannot stay in PixelOver for this job |
| Impact on classic 2D | Severe if the pencil is no longer the default |

**Recommendation:** long-term experiment. Do not schedule it. If vector guides are ever added, keep them non-printing and rasterize on an explicit commit, the way Manabit separates the path from the pixels.

### 10. Marketplace and a full ecosystem

| | |
| --- | --- |
| PXLB today | MISSING. Landing copy labels kits, shared palettes, and one-click import as roadmap. Themes and PNG/GLB publish are the live community surface. The server is not in this repo |
| Competitors | None of the twelve is a store. Pixel Composer has a Steam Workshop for nodes. Selling art happens on itch and similar sites |
| User value | Low until creators trust the editor with a file they would sell |
| Differentiation | High only after the file format is the thing being sold. A store of PNGs does not need this editor |
| Feasibility | Unknown. The community backend was not audited |
| Cost | Very high, and mostly outside this repository |
| Regression risk | High if publish starts uploading project JSON that artists thought was local |
| Dependencies | Gaps 5, 2, and 8. A sellable asset is a round-tripping project plus a license, not a cover image |
| Impact on classic 2D | Publish must remain optional |

**Recommendation:** leave it on the landing roadmap. Do not build listing, checkout, or asset entitlements in the editor repo.

## Three buckets

### Critical product gaps

These block the sentence “unified production environment”:

1. One tile pipeline.
2. Engine export that is either real or honestly named.
3. `.aseprite` chunks that match the files people have (slices and groups now, tilemaps after the tile model).
4. A 2D/volume relationship an artist can predict, plus a decision about the production 3D flag.
5. Publish, reload, and automated browser tests for the classic editor.

### Important competitive opportunities

Worth doing after the critical list, because a competitor already does the narrow version well and PXLB’s advantage is the connection:

6. Effect stack separated from onion skin and from accidental baking.
7. Terrain rules that export with the map.
8. Drive or another sync path that moves the project, with conflict behavior tested.

### Long-term experiments

Do not staff these to fill a matrix cell:

9. Bones, IK, and editable vector shapes.
10. Marketplace transactions.
11. A Pixel Composer-style node graph.
12. Native iOS and Android shells. The responsive layout is the current product. Pixquare and Resprite already spent years on pencil input.
13. Assistant-authored pixels. Bitstitch’s review card is a different product. Nothing in this repo should paint from a model.

## What PXLB should not count as a win

| Observation | Why it is not an advantage yet |
| --- | --- |
| `terrainMask` exists | A string field without a solver |
| Godot and Unity options in the sprite-sheet menu | Custom JSON with those names |
| 314 tracker rows | Pixquare checklist, mostly undocumented |
| Six faces plus extrusion plus character parts | Three 3D ideas visible at once |
| Community publish | A cover image, and the classic path can include onion skin |
| Capture from 2D into a tileset | A snapshot. Pyxel Edit’s bar is a live link |

## Assumptions

- Indie game art, not print craft, is the audience. Novaboard’s cross-stitch export is noted and ignored as a strategy.
- A small team cannot pass PixelOver on rigs and Pixel Composer on nodes in the same year it unifies tiles. That is a judgment about focus, not a measurement of headcount. The repo itself shows one SPA and no CI, which is evidence of a single-product team rather than a platform team.
- The community server stays out of scope until its repository is audited.
