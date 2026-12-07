# PXLB Studio capability audit

**Audit date:** 7 December 2026  
**Owner status:** APPROVED, 7 December 2026, as the evidence base for the landscape pack. This approval does not authorize implementation.  
**Repository:** `studio-engine-pxlb` (this workspace)  
**Method:** Read current TypeScript, tests, environment files, and in-app copy. Prior markdown audits and the 314-row feature tracker were treated as claims. Several of those claims are now false. The test suite and Playwright suite were **not executed** in this audit. “VERIFIED” here means the implementation and a dedicated test were both read.

## What this repository is

PXLB Studio is a Vite/React single-page app (`apps/studio-web`) on top of two framework-free packages:

- `@pxlb/document` — immutable `ProjectDocument`, validation, palettes, tile data, volumetric data.
- `@pxlb/engine` — pixel buffers and region operations. It does not own documents, tools, or files.
- `@pxlb/volumetric` — face projection, voxel volumes, reconstruction, greedy meshing, serialization.

`package.json` version is `0.0.0`. `npm run dev` serves the web editor. There is no server runtime in this repo. `vercel.json` is a static rewrite. Community APIs live on another origin (`VITE_COMMUNITY_ORIGIN`, production value `https://pxlb.fun` in `apps/studio-web/.env.production`).

The root `README.md` still describes Milestone M1 and says M1.4–M1.5 are not started, that there is no project format, and that M2.0 has no Google Drive and no timeline. **That README does not describe the current tree.** It is a stale status page. Do not use it for planning.

## Evidence rule used below

| Label | Rule applied |
| --- | --- |
| VERIFIED | Source behavior and a test that asserts it were both read |
| IMPLEMENTED | Reachable product code. Tests may exist; a dedicated assertion was not the evidence used |
| PARTIAL | The happy path exists and a documented or structural hole remains |
| MISSING | Searched, not found, or found only in copy |
| NOT APPLICABLE | Not a goal of this codebase |

## Tracker versus code

`docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` lists 314 rows: 274 IMPLEMENTED, 39 VERIFIED, 1 PENDING (`FIO-ECO-002`, Godot and Unity `.px` importer plugins).

The IMPLEMENTED column usually says “Existing baseline (`vitest` / `e2e`)” and “Documentation: Pending”. That sentence does not identify a test. The 39 VERIFIED rows are the ones with a named test and a feature note. This audit does not promote the other 274 rows to IMPLEMENTED one by one. Where this document says IMPLEMENTED, it is because the editor source was read.

The tracker is also a **Pixquare parity catalog**. Row names, `.px`, `.pxts`, `.pxbr`, `.pxpc`, `.pxtl`, magic layers, and Apple Pencil rows match Pixquare’s public feature language. That explains the surface area. It is not evidence that each row is production-quality, and it is not a strategy.

## Stale findings from the 6 December 2026 audits

These were re-checked because they would change the roadmap if still true.

| Earlier claim | Current code, read on 7 December 2026 |
| --- | --- |
| Effect cache hashes every 64th byte above 64 KB (`STU-001`) | `hashBytesFast` in `effectCache.ts` walks every byte. `effects.test.ts` expects a one-byte edit on a wide buffer to change the hash. The stride bug is **not in the current function** |
| `.px`, Aseprite, and PSD import clamp to 512 (`STU-002`) | `decodeAsepriteDocument` uses `importedCanvasEdge`, which throws above `MAX_CANVAS_SIZE` (3000) instead of clipping to 512. This audit did not re-read every PSD path |
| `.px` drops guides, text, and 3D | Encode writes `PXEX`, `PXFX`, and `PXVL` chunks. Decode reads those magics and restores guides, text objects, effects, and volumetric bytes. **Those particular fields are no longer hard-dropped.** This audit did not run a binary round trip |
| `guard:boundaries` is a no-op | `scripts/check-boundaries.mjs` now rejects forbidden imports in `@pxlb/document` and starts the same class of check for `@pxlb/engine`. It was not executed here |
| Publish always uploads onion skin (`STU-003`) | Still true for the classic editor. `useEditorHistory.ts` builds `composite` from `compositeWithOnionSkin`. `App.tsx` sets `realComposite` to a clean `compositeDocument` only when `isVolumetric`. `CommunityBridge` receives `realComposite`. Classic publish can still include onion-skin ghosts |

Anything in `audit/RISK_REGISTER.md` or `audit/TECHNICAL_DEBT.md` that this file does not re-state should be treated as **unconfirmed** until re-read. Those files are one day older than a moving tree.

## 1. Core document architecture

**Status: IMPLEMENTED, with session state outside the document.**

`ProjectDocument` (`packages/document/src/types.ts`) is the saved artwork:

- Canvas, `indexed8` or `rgba8`, palette (packed or anywhere layout).
- Layer tree. `LayerKind = 'raster' | 'group' | 'reference' | 'tilemap' | 'magic'`.
- Frames with durations and tags (`forward`, `reverse`, `ping-pong`, optional `loopCount`).
- Cels: buffer, opacity, `zIndexOverride`, `linkedFrom`, offsets, optional `tilemapContent`, optional custom data.
- Guides, a simple `SymmetryConfig` (`x`, `y`, `axes`), `textObjects`, optional `stats`.
- Optional `effects`, `threeD`, `volumetric`, `tilesets`, `tilesetSources`, `tilemap`.
- `createDocument` calls `assertValidDocument`. Importers that build object literals can bypass that. The `.aseprite` and `.px` codecs live in the app, not in the document package.

`@pxlb/engine` exposes working buffers, indexed/RGBA conversion, and clipped region copy. Tool strokes in the app are not required to go through it. A large amount of pixel behavior lives in `apps/studio-web/src/editor/model.ts`.

**Not in the saved document:** the active layer id lives on `EditorSnapshot`. Selection masks and the richer symmetry session live in React state. Undo is an app snapshot stack (`history.test.ts` exists). Reopening a project restores the artwork, not the in-progress marquee.

**Limitation:** one TypeScript type is not one workflow. A tilemap layer and `document.tilemap` are different structures stored side by side. So are `threeD` and `volumetric`.

## 2. Classic 2D editor

**Status: IMPLEMENTED as the primary surface. Preserve it.**

The editor route paints with the classic canvas unless the view is `tileset`, `tilemap`, or `3d`. The 3D and tile workspaces mount beside that canvas and hide it (`tileset-tilemap.spec.ts` expects `editor-canvas` to be hidden in the tileset workspace). They do not replace the stroke engine.

Reachable from source that was read, or from test files confirmed to exist:

- Brush, eraser, line, curve, polygon and ellipse, bucket, eyedropper, selection, transform helpers, symmetry preferences, tiled view mode, onion skin, timeline.
- Indexed and RGBA modes, palette placement. The tracker names `validation.test.ts` and a Playwright case for `CLR-ORG-002`.
- Shape corner radius and live move/rotate rasterize into the cel. They are not live vectors.
- Text has `textTool.test.ts`, `textPlacement.test.ts`, and Playwright specs for preview and handles. `TextObject` in the document schema is only `{ id, layerId, frameId, text }`. Treat live text as IMPLEMENTED in the UI and PARTIAL as a saved vector object.

**Regression rule:** new workspaces must keep calling the classic stroke path for the `2d` view. `enableVolumetricModeOnDocument` already builds a temporary surface document so the same tools can hit a face buffer (`faceCanvasBridge.ts`). That pattern is worth keeping. Silent changes to `model.ts` compositing are not.

## 3. Layers

**Status: IMPLEMENTED for the classic stack. PARTIAL for anything that shares data with other workspaces.**

`LayerNode` fields in the schema: parent, children, visibility, lock, opacity, blend (typed as `string`), alpha lock, clipping and cropping flags, group mask, color tag, link-on-duplicate, outline / color overlay / pattern / antialias fields, and per-kind configs for tilemap, magic, and reference.

Magic layers (`static`, `float`, `bounce`, `scroll-x`, `scroll-y`, `shake`, `wave`, `skew`, `tween`) are a small procedural animation system on one layer. That is native code, not a plugin. It is not skeletal animation.

Reference layers store image frames as data URLs plus optional base64.

**Gap:** the tilemap workspace has its own layer list (`TilemapLayer`: visibility, lock, opacity, blend, chunks) that does not reuse `LayerNode`.

## 4. Animation and timeline

**Status: IMPLEMENTED for flipbook animation. MISSING for bones and for property keyframes.**

Present in the schema and in the timeline UI: frames, per-frame duration, tags and direction, cel opacity, z-index override, custom cel data, linked cels, onion skin preferences. Playback drives the classic composite.

`ANI-FRM-008` (0-based versus 1-based indices) is one of the tracker’s VERIFIED rows, with `wave1.test.ts` and a Playwright case named in the tracker.

No bone, armature, IK, mesh weight, or skeletal export type was found in `packages/` or the editor search. **MISSING.**

There is no keyframe lane for effect parameters. Magic-layer tween is a preset, not a dopesheet.

The tilemap workspace and the volumetric faces do not share the frame timeline as their source of truth. A tile definition may store `animation?: TileAnimationFrameRef[]`. The tileset workspace UI that was read edits collision and tags, not that animation list.

## 5. Non-destructive effects

**Status: PARTIAL.**

`packages/document/src/effects.ts` defines a real effect record: lighting types (glow, bloom, flares, rays), shadow types, stylization types, and legacy post types (`crt`, `vignette`, `round-pixel`). Each effect has enabled, scope (`composite` or `layer`), blend, and numeric params. `effects.test.ts` and `lightingTools.test.ts` exist.

`useEditorHistory.ts` applies the stack after the onion-skin composite when effects are active. Export and publish consume pixels that have been through that composite. The cel buffer is not rewritten by the stack. That is non-destructive in the narrow, true sense.

Limits:

- Not a node graph.
- Not keyframed over time.
- The classic composite mixes onion skin in before effects, so a preview with onion skin on is not the clean frame.
- Layer `fx*` fields are a second, smaller mechanism beside `DocumentEffect`.

## 6. Tileset and tilemap — two systems

**Status: PARTIAL. This is the main architectural split in the repo.**

### System A — classic tilemap layer

- `LayerKind` includes `'tilemap'`.
- `TilemapLayerConfig`: tile width, tile height, `wrapEdges`, `syncMatchingTiles`.
- `Cel.tilemapContent`: columns, rows, and a flat `tileIndices` array.
- `TilesetAsset.tiles`: `{ id, pixels, signature? }[]`, plus arrangement, columns, layout slots.
- The stroke engine (`useStrokeEngine.ts`) branches when the active layer kind is `tilemap`.
- UI copy and `pixquareTools.test.ts` cover `.pxts`, merge, reorder, and multi-tile placement. The tracker marks several of those VERIFIED. The test file exists. Individual assertions were not all re-read.
- This system resembles Pixquare’s documented tilemap layer.

### System B — Tileset and Tilemap workspaces

- `document.tilesets` can point at a `TilesetSourceAsset` (PNG base64 plus a content hash) and `TilesetTileDefinition` rectangles (name, collision, custom data, optional animation, optional `terrainMask` string).
- `document.tilemap` is `TilemapProjectData`: chunked layers, per-cell tileset id, tile id, flip, and rotation. Grid limits in code: tile size 1–256, map up to 1024 on a side, chunk size 16.
- `TilesetWorkspace.tsx` and `TilemapWorkspace.tsx` are separate canvases with their own tools (brush, eraser, rect, fill, eyedropper, select, move, pan).
- `createTilesetFromClassic2D` composites the current frame, or one layer, into a source image and slices it. Later strokes on the classic canvas do not update that source. The e2e test clicks “capture from 2D” and expects a tileset item. That is a snapshot, and the test treats it as a snapshot.
- Export from this system is PNG plus `format: "pxlb-tileset"` and `format: "pxlb-tilemap"` (`tilemapEngine.ts`). Collision and definition metadata are included in the tileset JSON. There is no Tiled, LDtk, Godot `TileSet`, or Unity tilemap writer on this path.
- `e2e/tileset-tilemap.spec.ts` is one long test: capture from 2D, slice a 32×32 sheet, paint, transform, export, reload. It is the best evidence that System B is wired. It was not re-run.

### What is not shared

- Painting a classic tilemap layer does not write `document.tilemap` chunks.
- `terrainMask` is a field and a patch argument. No autotile solver, Wang-set evaluator, or terrain brush was found in TypeScript. The English user guide still says: “Build retro game levels, autotile sets, and RPG maps…” (`userGuide/en.ts`). **That sentence is false.** Autotile is MISSING. The guide is a defect.
- Animated tiles exist on the definition type and are not the timeline.

**Usable today:** an artist can slice a sheet and paint a chunked map in the tile workspace, or use a Pixquare-style tilemap layer on the classic timeline. They should not expect those two results to be the same asset.

## 7. 3D workspace and six-view reconstruction

**Status: IMPLEMENTED in code and covered by unit tests plus an e2e spec. PARTIAL as a production workflow, because the production flag defaults off and sync is one-shot.**

### Volumetric pipeline

`packages/document/src/volumetric.ts`:

- Six faces: front, back, right, left, top, bottom.
- Algorithms: `visual-hull` and `carve-and-fill`. Interior: hollow, solid, shell.
- Sparse 16³ chunks. Max edge `MAX_VOLUMETRIC_SIZE = 256`.
- Sync status values include `in-sync`, `2d-ahead`, `3d-ahead`, `diverged`.
- Default `autoReconstructOn2DEdit` is **false**.

`enableVolumetricModeOnDocument` (`faceCanvasBridge.ts`):

- If `doc.volumetric` already exists, it returns the same document.
- It clamps width, height, and depth to 256.
- It composites the **current frame** into the front face only.
- It reconstructs immediately.
- `disableVolumetricModeOnDocument` detaches the volumetric block.

The classic painting is copied once. Further classic edits do not move the volume unless some other call reconstructs. Face edits go through `applySurfaceEditToVolumetricDocument`, using synthetic layer ids `__vol_face_*`, so the classic tool path can paint a face without becoming the 3D tool path.

`packages/volumetric` has unit tests for coordinates, voxels, reconstruction, meshing, and serialization. `volumetricExport.test.ts` and `e2e/volumetric-workflow.spec.ts` exercise the workspace, six-face provenance, and GLB. **VERIFIED as “code plus dedicated tests exist”.** Not verified as “re-run on this date” or “on in production”.

### Second 3D path still in the UI

`Project3DSettings` includes extrusion, inflate, lathe, voxels, layered mode, bevel levels, material finish, layer roles, and character parts. `ThreeBottomBar.tsx` and `ThreeSidePanel.tsx` still expose workflow mode `object` versus `character` and an extrusion-depth slider.

GLB export (`export3d.ts`) meshes the volumetric document with the greedy mesher and uses `GLTFExporter`. `exportGroupToGlb` accepts optional animation clips. This audit did not find a skeletal authoring UI, so that argument is an export hook, not a rig.

### Feature flag

`resolveThreeDEnabled`: an explicit env value wins; otherwise production is **false** and development is **true**. `apps/studio-web/.env.production` does not set `NEXT_PUBLIC_PXLB_3D_ENABLED`. `e2e/three-d-production-flag.spec.ts` asserts that a disabled build hides the 3D toggle, the GLB tab, and the 3D publish option, and that the workspace stays on 2D.

**Production users do not see the differentiator unless the deploy sets the flag.** That is currently the safe default. It has to be an explicit decision before any “2D and 3D studio” claim.

## 8. Project persistence

**Status: IMPLEMENTED for a local gallery. PARTIAL for “the file I downloaded is the whole project”.**

- IndexedDB usage is in `apps/studio-web/src/editor/storage.ts` (`saveProjectToStudioStorage`). Gallery folders, backups, and timelapse have their own tests (`galleryFolders.test.ts`, `backups.test.ts`, `timelapseStorage.test.ts`).
- JSON project envelopes are the rich save. `.px` is a binary with PXLB extension chunks for effects, guides, text, 3D settings, volumetric data, and tile workspace payloads (`pxFormat.ts`). Round-trip equality was not executed here.
- Autosave and recovery are wired through `useStorageAndFileSync.ts`. This audit did not re-prove the IndexedDB-failure path.
- A previous audit said every IndexedDB save also mirrors the full gallery into `localStorage` and ignores quota errors. **That function was not re-read in this pass.** Do not treat the mirror bug as confirmed today.
- Selection, active layer, and undo are not the saved artwork. That is acceptable if the product says so.

## 9. Import and export

**Status: PARTIAL. The menu is wide. The guarantees are narrow.**

| Path | What the code does | Status |
| --- | --- | --- |
| PNG, indexed PNG, BMP, JPEG helpers | Encoders in `formats.ts` / `export.ts` | IMPLEMENTED |
| GIF, APNG, animated containers | `animatedContainers.test.ts`, `e2e/animated-export.spec.ts` | VERIFIED at the helper and e2e level |
| Sprite sheet plus JSON | `pxlb`, `aseprite`, `unity`, and `godot` dialects. `export.test.ts` parses all four | VERIFIED as JSON shape, not as an engine import |
| Godot dialect | Custom JSON, `resourceType: "SpriteFrames"`, one animation named `default` | PARTIAL. Not a `.tres` |
| Unity dialect | Custom sprite rects, Y flipped against sheet height, pivot 0.5 | PARTIAL. Not a Unity importer |
| `.aseprite` read/write | Palette `0x2019`, layers `0x2004`, cels `0x2005`. Groups flattened on write. No slice chunk `0x2022` and no tileset chunk `0x2023` in `formats.ts` | PARTIAL |
| PSD read/write | `encodePsdBytes`, `decodePsdDocument` exist | IMPLEMENTED as a codec. Fidelity not re-tested |
| `.px` | Extension chunks listed above | PARTIAL until a round-trip test covers guides, effects, volumetric data, and both tile models together |
| `.pxts`, `.pxbr`, `.pxpc` | Classic tileset panel and preset code, with `pixquareTools` tests for tilesets | IMPLEMENTED on the classic path. Not the workspace JSON |
| Tile workspace | `pxlb-tileset`, `pxlb-tilemap`, PNG | IMPLEMENTED, custom |
| GLB | Volumetric greedy mesh | IMPLEMENTED behind the 3D flag |
| SVG as vectors | No vector export was found | MISSING |
| Tiled, LDtk, Godot TileSet, Unity Tilemap | Not found | MISSING |
| Engine plugins | Tracker row `FIO-ECO-002` is PENDING | MISSING |

The landing page says interchange for `.aseprite`, `.psd`, PNG sheets, GIF, and APNG is available now (`landingLocalesCore.ts`). That is true as “a file downloads”. It is not true as “an Aseprite 1.3 tilemap round-trips” or “Godot opens the JSON”.

## 10. Offline operation

**Status: PARTIAL.**

No `serviceWorker`, web manifest registration, or Workbox usage was found under `apps/studio-web`. After the SPA is loaded, IndexedDB can keep projects without a network. A cold load on an offline machine is not implemented. Google Drive and community publish need a network. Local drawing does not.

## 11. Responsive desktop and mobile

**Status: IMPLEMENTED as a responsive browser layout. PARTIAL as a tablet product.**

`useWorkspaceMode.ts`:

- Mobile portrait: width ≤ 640.
- Mobile landscape: height ≤ 480 and width ≤ 960.
- Tablet is a third category up to 960.
- `useWorkspaceMode.test.ts` checks 1440, 1024, and 768 as non-mobile and a phone-sized set as mobile.

`App.tsx` switches `studio-mobile` / `studio-desktop`, uses a compact editor-mode menu, and gives the 3D workspace a mobile submode. Tile workspaces take an `isMobileWorkspace` prop.

There is no native iOS or Android shell in this repo. Apple Pencil rows in the feature tracker are browser pointer events, not a confirmed Pencil implementation. This audit did not run a phone or a stylus.

`e2e/adaptive-desktop-mobile-workspace.spec.ts` exists and was not re-run.

## 12. Community and Studio integration

**Status: PARTIAL. A client of another site, not an ecosystem.**

`useCommunityBridge.ts`:

- Session from a URL fragment nonce, stored in `sessionStorage`.
- Publish `POST {origin}/api/studio/publish` with a PNG from `encodePng(input.pixels)` and, when the 3D flag and the output mode allow it, a GLB from `exportVolumetricDocumentToGlb`.
- The project JSON is not the publish body.

Theme catalog download and zip import exist (`communityThemes.test.ts`, `e2e/community-themes.spec.ts`). Landing copy separates “live today” (themes, publish, formats) from “upcoming marketplace”. **There is no marketplace implementation.** A landing anchor named `marketplace-roadmap` is not a store.

The community server, its auth rules, and its storage are **out of this repository**. This audit cannot say whether publish is authorized, rate-limited, or durable.

## 13. Google Drive

**Status: IMPLEMENTED as a client. PARTIAL as a production setting.**

`googleDriveSync.ts` uses Firebase Auth, a Google sign-in popup, and the Drive API with scope `drive.file`. Files are JSON in a folder named `PXLB Studio`. `googleDriveLifecycle.test.ts` exists.

Production env leaves every `VITE_FIREBASE_*` value empty. The module imports `firebase-applet-config.json` from the repo root. This audit did not open that JSON and does not repeat its contents. Security rules for that Firebase project are not in this repository.

Drive is file sync for people who sign in. It is not required to draw.

## 14. Features that exist and are not integrated

| Feature A | Feature B | Actual relationship |
| --- | --- | --- |
| Classic cels | Volumetric faces | One composite of the active frame is copied into `front` when volumetric mode is enabled. Default config does not reconstruct on later 2D edits |
| Classic tilemap layer | Tilemap workspace | Different data. Capture-from-2D bakes pixels into a sliced source |
| Classic timeline | Tile definition animation | The field exists. The workspace UI that was read does not edit it |
| Document effects | Timeline | Effects are not keyframed. Onion skin is folded into the same composite |
| Sprite-sheet “Godot” / “Unity” JSON | Those engines | Dialects with those names. No plugin in-repo (`FIO-ECO-002` pending) |
| `.pxts` | Workspace tileset JSON | Classic path versus `pxlb-tileset` |
| Community publish | Project file | PNG and optional GLB. Local project stays local |
| 3D UI | Production build | Hidden unless the flag is set |
| User guide “autotile” | Terrain code | Copy only |
| Landing “marketplace” | Code | Explicitly marked roadmap in the same component |
| `README.md` milestones | The app | The README is behind the app |

## 15. Technical debt that still matters

Confirmed by reading structure, not by re-running a linter:

- `App.tsx` is still the composition root (the file extends past 4,000 lines). Route, community, 2D, 3D, and both tile workspaces meet there.
- `model.ts` still owns a large share of classic compositing and tool helpers. Publish pixels are derived from that composite.
- Format codecs live in the app and can construct documents without `createDocument`.
- No `.github` workflow directory was found. `npm test` does not include Playwright (`package.json`: `test` is Vitest; `test:e2e` is separate). A green unit run would not prove the tile or volumetric browser tests.
- `README.md` will mislead the next contributor.
- The feature tracker’s IMPLEMENTED rate will mislead a roadmap that treats it as coverage.

## 16. What is in good shape

These are reasons not to rewrite the editor:

- The document/engine split is real. The boundary script now checks package imports.
- Classic drawing, timeline, palette, and local gallery are a coherent product even if every advanced workspace is ignored.
- The volumetric package is a library with tests, not a comment in a React component.
- The tile workspace e2e, if it passes, is a paint, export, and reload story on one document.
- The landing page already tells the truth about the marketplace. The user guide does not tell the truth about autotile. Follow the landing page’s standard.

## Classification rollup

| Area | Classification |
| --- | --- |
| Document model | IMPLEMENTED |
| Classic 2D drawing and timeline | IMPLEMENTED |
| Layers, groups, masks, magic layers | IMPLEMENTED |
| Non-destructive effect stack | PARTIAL |
| Editable vectors | MISSING |
| Classic tilemap layer | IMPLEMENTED |
| Tile workspace | IMPLEMENTED |
| One tile pipeline | PARTIAL |
| Autotile | MISSING |
| Bones | MISSING |
| Six-face volumetric reconstruction and GLB | IMPLEMENTED, production-flagged off |
| Live 2D/3D sync | PARTIAL |
| Local persistence | IMPLEMENTED |
| Full-project file fidelity | PARTIAL |
| Aseprite layers and cels | PARTIAL |
| Aseprite slices and tilemaps | MISSING |
| Engine-native export | PARTIAL |
| Offline cold start | MISSING |
| Responsive layout | IMPLEMENTED |
| Native mobile apps | NOT APPLICABLE for this repo |
| Community publish client | PARTIAL |
| Marketplace | MISSING |
| Drive sync client | IMPLEMENTED, production config incomplete |
