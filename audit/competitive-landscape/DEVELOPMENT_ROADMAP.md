# Development roadmap

**Audit date:** 7 December 2026  
**Owner status:** APPROVED, 7 December 2026. Phase 1 and Phase 2 are the accepted sequence. Phase 2 implementation started 7 December 2026.

The phases follow the gap analysis. Items that already exist are marked so they are not rebuilt. The classic 2D stroke path, timeline, and `2d` view stay. New workspaces keep committing `ProjectDocument` values. They do not grow a second editor.

Complexity is a judgment: Low (days), Medium (a few weeks), High (a cycle that touches several subsystems), Very High (a new product surface).

## Phase 1 — Product credibility

Goal: an artist can draw, reload, export, and publish without the app lying about what happened. No new workspace.

### 1.1 Clean pixels for publish and flattened export

| | |
| --- | --- |
| Benefit | A published cover matches the frame the artist thinks they published |
| Prerequisites | `compositeDocument` already exists. `threeDComposite` in `useEditorHistory.ts` already drops onion skin when building a 3D source |
| Complexity | Low |
| Regression risk | Low for drawing. Medium for anyone who liked the accidental ghosted cover. The on-canvas onion skin stays |
| Dependencies | None |
| Acceptance | With two frames and onion skin enabled, the PNG sent to publish matches a composite of the active frame plus effects, and does not contain the neighbor tint. A unit or Playwright test locks that. Effects remain included only when they are enabled. Cel bytes are unchanged |

### 1.2 Stop claiming autotile

| | |
| --- | --- |
| Benefit | The in-app guide matches the code |
| Prerequisites | The English guide string in `userGuide/en.ts`, and the same sentence in the other locales, is the defect. No solver exists |
| Complexity | Low |
| Regression risk | Low. Copy only |
| Dependencies | None. Terrain work is Phase 3 and must not block this |
| Acceptance | Searching the user guide for “autotile” finds no promise of terrain rules. The tileset and tilemap workspaces are described as slicing, painting placements, flip/rotate, and custom JSON/PNG export |

### 1.3 Relabel engine dialects

| | |
| --- | --- |
| Benefit | An artist does not import a custom JSON into Godot and conclude the editor is broken |
| Prerequisites | `buildExtendedSpriteSheetMetadata` and `export.test.ts` |
| Complexity | Low |
| Regression risk | Low if the JSON body stays stable while the label changes, or if a version field is added and the old body remains |
| Dependencies | None. A real Tiled or Godot writer is Phase 2 |
| Acceptance | The export UI does not call the custom Godot object a Godot `SpriteFrames` resource, and does not call the custom Unity object a Unity importer. Tests still parse the bodies. The landing interchange list stays limited to files the codecs actually emit |

### 1.4 One round-trip fixture for the whole document

| | |
| --- | --- |
| Benefit | Guides, effects, a tile workspace map, and a volumetric block survive the save the artist will actually use |
| Prerequisites | JSON gallery codec and `.px` `PXEX` / `PXFX` / `PXVL` / tile chunks already exist. They were not executed in this audit |
| Complexity | Medium |
| Regression risk | Medium. Importers that construct object literals can start failing validation once the fixture is strict. That failure is the point |
| Dependencies | None |
| Acceptance | A fixture document with a raster cel, a guide, one enabled effect, a `TilemapProjectData` with one flipped cell, and a volumetric front face encodes and decodes through JSON and through `.px` with equal pixels, ids, and flip flags. Decode goes through `assertValidDocument`. Canvas edge 1024 is accepted. A file above 3000 is rejected with an error, not clipped |

### 1.5 Run the browser tests that already exist

| | |
| --- | --- |
| Benefit | Tile, volumetric, publish, and responsive regressions become visible before a user sees them |
| Prerequisites | `npm test` (Vitest) and `npm run test:e2e` (Playwright) already exist and are separate. No `.github` workflow was found |
| Complexity | Medium |
| Regression risk | Low for the product. High for the schedule, because the first CI run may be red. Fix the red tests; do not delete them to go green |
| Dependencies | 1.1 through 1.4 should be on that CI, not beside it |
| Acceptance | A pull request runs typecheck, the boundary script, Vitest, and at least `tileset-tilemap.spec.ts`, `volumetric-workflow.spec.ts`, `three-d-production-flag.spec.ts`, and one classic editor spec. `README.md` describes those commands and the current app, replacing the Milestone M1 status |

### 1.6 Leave the classic editor’s behavior alone

| | |
| --- | --- |
| Benefit | The largest body of working product stays the default |
| Prerequisites | The `2d` view, stroke engine, and timeline |
| Complexity | Low, and it is a constraint rather than a feature |
| Regression risk | This item exists to prevent risk |
| Dependencies | All later phases |
| Acceptance | A Phase 1 change does not alter default brush, fill, selection, or frame behavior. New tests cover the classic path they touch |

**Already true, do not rebuild:** local IndexedDB gallery, GIF/APNG helpers, palette tools, timeline, responsive breakpoints, theme packs, the 3D production flag defaulting off.

## Phase 2 — Workflow integration

Goal: workspaces share asset ids. Snapshots are labeled as snapshots. Exports are projections of those ids.

### 2.1 Choose one tile model and migrate

| | |
| --- | --- |
| Benefit | A tile drawn once is the tile on the map, in the file, and in the export |
| Prerequisites | System A (`LayerKind: 'tilemap'`, `Cel.tilemapContent`, `.pxts`) and System B (`document.tilemap`, source images, definitions) both exist. `createTilesetFromClassic2D` is a snapshot |
| Complexity | High |
| Regression risk | High on `useStrokeEngine.ts` and on existing `.pxts` files |
| Dependencies | Phase 1.4, so the chosen model survives `.px` |
| Acceptance | Opening an old classic tilemap layer migrates it into `TilemapProjectData` or displays it through that model without a second source of truth. Editing a definition updates every cell that references it. Capture-from-2D remains available and is labeled as a baked copy. Classic raster drawing on a normal layer is unchanged. The tile workspace e2e still paints, reloads, and exports |

**Recommendation inside the initiative:** keep System B’s ids, flips, rotation, and source image. Retire System A as a peer store after migration. Do not invent a third structure.

### 2.2 Make 2D and the volume a stated relationship

| | |
| --- | --- |
| Benefit | The artist knows whether the mesh is current |
| Prerequisites | `VolumetricSyncState`, `enableVolumetricModeOnDocument`, face surface documents, GLB export. Default `autoReconstructOn2DEdit` is false. Extrusion and character panels are still mounted |
| Complexity | Medium for commands and status. High if both 3D UIs are collapsed into one. Very High for silent live sync, which is out of scope |
| Regression risk | High if classic strokes write voxels. Low if the `2d` view never does |
| Dependencies | Phase 1.5. A product decision on the production flag: either document it as off, or turn it on only after this initiative’s tests pass |
| Acceptance | Enabling 3D copies the active frame into the front face, clamps at 256, and shows that limit before the copy. A later classic stroke marks the volume stale and does not rebuild it. An explicit command rebuilds from the current front face. Face painting still uses the synthetic surface. Disabling 3D explains whether the volume is kept in the file. A test covers stale versus rebuilt. The `2d` tool defaults are unchanged |

**Also decide, in the same initiative:** whether extrusion depth and character parts are a mode of the volume or a separate mesh. If they stay, the UI names them. Two unlabeled 3D results are a failed acceptance test.

### 2.3 Project export manifest

| | |
| --- | --- |
| Benefit | One action produces the files a game repo needs, and the manifest says what each file is |
| Prerequisites | Sprite-sheet writer, tile PNG/JSON writer, GLB writer |
| Complexity | Medium |
| Regression risk | Low if it calls the existing pure functions |
| Dependencies | 2.1 for the map. 2.2 only for the optional GLB |
| Acceptance | A manifest lists sprite sheet, palette, map, and optional GLB. The map writer emits Tiled JSON (`tilesets` and `layers` in Tiled’s documented shape) or the UI does not mention Tiled. Godot `.tres` and Unity assets are absent unless a file has been opened in that editor during acceptance. Frame timing and tile flips from the document appear in the manifest. Raster export of a normal animation still works as it does today |

### 2.4 `.aseprite` groups and slices

| | |
| --- | --- |
| Benefit | Files from Aseprite arrive with their structure |
| Prerequisites | Current codec handles palette, layer, and cel chunks only |
| Complexity | Medium for groups and slices. High for tilemap chunks, which wait on 2.1 |
| Regression risk | Medium on import of files the codec already accepts |
| Dependencies | 2.1 only for the tilemap chunk. Groups and slices can ship first |
| Acceptance | A fixture with a group and a named slice reopens with the hierarchy and the slice bounds. A file with a tilemap chunk warns that tilemaps are skipped until 2.1 is done, and the other layers still open. Export of a PXLB group writes a group chunk or flattens with a warning. Existing layer/cel tests still pass |

**Already true, do not rebuild:** six-face reconstruction, greedy GLB, chunked tile storage, flip and rotation math, collision fields on definitions.

## Phase 3 — Competitive differentiation

Goal: add the production behavior competitors force artists to do in a second app, and only where the Phase 2 asset ids can carry it. Skip occupied specialties.

### 3.1 Terrain rules on the single tile model

| | |
| --- | --- |
| Benefit | Edges and corners place themselves, and the export keeps the bits |
| Prerequisites | 2.1 and the Tiled (or equivalent) writer from 2.3. `terrainMask` is only a string today |
| Complexity | High |
| Regression risk | Medium if the tool is confined to the tile workspace. High if it patches the classic pencil |
| Dependencies | Phase 2 |
| Acceptance | A rectangle map with one terrain paints corners and edges from authored bits. A second terrain is either supported or refused in the UI. Isometric and hex are unsupported until they have tests. The export contains the bits. The user guide may say autotile only after this test exists. Classic raster brushes do not gain a terrain mode |

This is optional. Resprite and Pixelorama already do it. Ship it because the bits live next to the sprite, or do not ship it.

### 3.2 Export-safe effect stack

| | |
| --- | --- |
| Benefit | Glow and shadow stay editable, and the exported frame is the one the artist selected |
| Prerequisites | `DocumentEffect`, Phase 1.1 |
| Complexity | Medium to separate preview from export. High to keyframe parameters. Very High to add a node graph, which is out of scope |
| Regression risk | Medium in `model.ts` compositing |
| Dependencies | Phase 1 |
| Acceptance | Each effect can be included or excluded from export without baking the cel. Applying “bake” writes pixels and removes that effect, including across frames of the target layer. Onion skin never enters the exported buffer. A later keyframe lane is a separate project and is not required for acceptance |

### 3.3 Animated tiles on the timeline clock

| | |
| --- | --- |
| Benefit | A torch on the map animates without a second file |
| Prerequisites | `TileAnimationFrameRef` already exists on definitions and is not what the tileset UI edits |
| Complexity | Medium |
| Regression risk | Low if playback is a workspace overlay and does not rewrite cells |
| Dependencies | 2.1 |
| Acceptance | A definition with two frames and durations advances when the project plays, every cell using that definition shows the same frame, and export records the sequence. The classic cel timeline is still the sprite timeline |

### Explicitly not in Phase 3

- Bones, IK, and mesh weights. PixelOver ships them. Aseprite’s maintainer has argued a frame editor should not.
- A node graph. Pixel Composer ships it.
- Editable vector shapes as the drawing model. Manabit ships them. Raster shape tools stay as they are.
- Assistant painting. Out of scope for this product.
- Native mobile shells.

## Phase 4 — Ecosystem

Goal: continuity and distribution of a project that Phase 2 made real. The community server is outside this repo. Do not pretend a client feature is a server guarantee.

### 4.1 Production Drive configuration and conflict behavior

| | |
| --- | --- |
| Benefit | A signed-in artist can move the JSON project to another browser on purpose |
| Prerequisites | `googleDriveSync.ts` and `googleDriveLifecycle.test.ts`. Production `VITE_FIREBASE_*` values are empty; the client imports a repo JSON. Security rules are not in this repo |
| Complexity | Medium for the client. Unknown for the Firebase project, which this audit could not see |
| Regression risk | High. Sync can overwrite the only copy |
| Dependencies | Phase 1.4. The bytes being synced must be the round-trip document |
| Acceptance | Signed-out drawing never contacts Drive. A conflict keeps both copies and tells the artist which one is local. The production build’s Firebase project is configured outside the source tree, and the repo does not gain a new secret. Quota or offline failure leaves the IndexedDB project intact |

### 4.2 Optional offline cold start

| | |
| --- | --- |
| Benefit | After one successful visit, a later offline visit still opens the editor and the local gallery |
| Prerequisites | No service worker was found. IndexedDB already holds projects once the app is loaded |
| Complexity | Medium |
| Regression risk | Medium. A stale service worker can pin a broken release |
| Dependencies | Phase 1.5, so a bad cache is detectable |
| Acceptance | With the network disabled after a primed load, the editor opens and lists local projects. Drive and publish fail with a message. A new release replaces the cached shell. This item is skippable if the product refuses to promise offline |

### 4.3 Publish the cover, and only later the project

| | |
| --- | --- |
| Benefit | Community posting stays safe while the file format settles |
| Prerequisites | Publish client, Phase 1.1 |
| Complexity | Low to keep the current contract. High to upload a project. Very High to add a marketplace. The server work is not in this repo |
| Regression risk | High if project JSON is uploaded without an explicit control. The local file must remain the source of truth |
| Dependencies | Phase 2, if a published project is supposed to be editable by someone else |
| Acceptance | Default publish remains a PNG plus an optional GLB when 3D is enabled, using clean pixels. The editable document is not in the form body. Marketplace listings, prices, and entitlements are not added. Any future “share editable project” control is off by default and documented as a server feature that this repo cannot verify alone |

### Explicitly not in Phase 4

- Checkout, creator payouts, and asset DRM.
- Replacing pxlb.fun’s server from the editor repo.
- A second cloud beside Drive before Drive’s conflict test exists.

## Sequence

```text
Phase 1 credibility
  clean publish pixels
  honest copy and export labels
  round-trip fixture
  CI including the workspace browser tests
        |
Phase 2 integration
  one tile model
  stated 2D/volume sync
  export manifest and a real map format
  aseprite groups and slices
        |
Phase 3 differentiation
  terrain rules that export
  export-safe effects
  animated tiles
        |
Phase 4 ecosystem
  Drive conflicts
  optional offline shell
  cover publish stays the community contract
```

Phase 3 and Phase 4 items can be dropped without harming the position. Phase 1 and Phase 2 cannot.

## What this roadmap refuses

- Rewriting `model.ts` or `App.tsx` as a goal. Touch them when an acceptance test requires it.
- Implementing every tracker row still marked IMPLEMENTED with no feature note.
- Turning `autoReconstructOn2DEdit` on by default.
- Adding a dependency for a node editor, a physics engine, or a native wrapper.
- Treating this document as confirmation that the current tests pass. They were read, not run.
