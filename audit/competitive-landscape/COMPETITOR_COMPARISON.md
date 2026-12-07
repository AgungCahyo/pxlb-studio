# Competitor comparison

**Audit date:** 7 December 2026  
**Owner status:** APPROVED, 7 December 2026, as part of the landscape pack. This approval does not authorize implementation.  
**Companion documents:** `MARKET_LANDSCAPE.md` (sources), `PXLB_CAPABILITY_AUDIT.md` (repository evidence).

Same feature names are not the same capability. A tileset panel that stores thumbnails is not Pyxel Edit. A JSON file whose `resourceType` is `SpriteFrames` is not a Godot resource. A glow stack applied at composite time is not Pixel Composer.

## Status words

**For PXLB**, the words are defined in the capability audit:

| Word | Meaning in this audit |
| --- | --- |
| VERIFIED | Implementation and a dedicated automated test were both read. The suite was not re-run on 7 December 2026 |
| IMPLEMENTED | The behavior is in the editor source and is reachable. A dedicated test was not read, or the test only covers a helper |
| PARTIAL | A real subset exists, and a production user will hit the missing half |
| MISSING | No implementation was found, or the only hit was marketing copy |
| NOT APPLICABLE | The capability is outside the product decision recorded here |

**For competitors:**

| Word | Meaning |
| --- | --- |
| Native | Current shipping product, from a doc or changelog |
| Partial | Shipped, with a limit the source itself states |
| Absent | Docs, maintainer, or changelog say it is missing, or the reviewed docs never describe it and the product’s model makes it a different tool |
| Roadmap | The vendor lists it as not shipped |
| Unmerged | Code existed in a closed or unexposed change |
| Reported | Vendor marketing or a manual, not confirmed against a file |
| Unknown | Reviewed sources do not establish it |

## Summary matrix

Rows are production jobs. Columns are products. PXLB’s cell is the audit classification, not the 314-row feature tracker.

| Job | PXLB | Aseprite | LibreSprite | Pixelorama | Manabit | Pixel Composer | Pixquare | Resprite | Pyxel Edit | Pro Motion NG | PixelOver | Novaboard | Bitstitch |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Frame animation, onion skin, tags | IMPLEMENTED | Native | Native | Native | Native | Native (parameter keys) | Reported | Reported | Native, secondary to tiles | Native | Native | Native, plus tween | Reported |
| Linked cels | IMPLEMENTED | Native | Native | Native | Unknown | Absent as a cel model | Reported | Unknown | Unknown | Unknown | Absent (it is a rig tool) | Unknown | Reported |
| Non-destructive look | PARTIAL | Absent as a stack | Absent | Native, and keyframable in 1.2 | Native, color and outline | Native, the whole product | Unknown | Reported, stroke and shadow | Absent | Partial, layer mask | Native, shaders | Unknown | Absent |
| Editable vectors | MISSING | Roadmap talk only | Absent | Absent | Native | Partial, path nodes | Absent | Absent | Absent | Absent | Native, Bézier | Absent | Absent |
| Tile pixels linked to placements | PARTIAL, two models | Native since 1.3 | Absent | Native | Partial, capture and replace | Absent | Reported | Native | Native, this is the product | Native | Absent | Unknown | Absent |
| Autotile / terrain rules | MISSING | Absent | Absent | Native, one terrain | Absent | Absent | Unknown | Native, rect and iso | Absent | Unknown | Absent | Unknown | Absent |
| Bones / IK | MISSING | Absent | Absent | Unmerged | Absent | Absent | Absent | Absent | Absent | Absent | Native | Absent | Absent |
| 2D-to-3D | PARTIAL | Absent | Absent | Partial, 3D layers, experimental draw | Partial, cube/floor paint | Native, 3D nodes | Absent | Absent | Absent | Absent | Native, the product | Absent | Absent |
| Six-face voxel reconstruction | IMPLEMENTED, flag off in production | Absent | Absent | Absent | Absent | Absent | Absent | Absent | Absent | Absent | Absent | Absent | Absent |
| Desktop app | Browser SPA | Native | Native | Native | Windows app plus browser | Native | Absent | Reported | Native | Native | Native | Browser | Mac and Windows |
| Tablet / phone | PARTIAL, responsive browser | Absent | Android 1.2 called pre-release | Unknown here | Tablet browsers; phones called small | Absent | iPad and iPhone | iPad, iPhone, Android | Absent | Absent | Absent | Browser, untested here on touch | Absent |
| Offline | PARTIAL | Native | Native | Desktop builds | Partial | Native | Native on device | Native on device | Native | Native | Native | Homepage says yes | Native |
| Cloud project sync | PARTIAL, optional Drive | Absent | Absent | Absent | Native, with quotas | Absent | Unknown | Unknown | Absent | Absent | Absent | Homepage says data stays local | Absent |
| Open `.aseprite` layers, frames, tags | PARTIAL | Native | Native, with losses | Unknown in the pages read | Reported | Native, layers and tags | Reported | Reported | Unknown | Unknown | Native since 0.19.2 | Homepage claim | Reported, including slices |
| Open `.aseprite` tilemaps and slices | MISSING in the codec that was read | Native | Drops both | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Slices reported; tilemaps not claimed |
| Engine-ready export | PARTIAL | PNG, GIF, JSON, CLI | PNG, GIF, JSON | Godot TileSet native; TileMapLayer unexposed | PNG, GIF, strips | Node file-out nodes | PNG and `.pxts` | Image and Tiled, reported | Tileset and level data | Generic engine files | Sprite sheets, turnarounds | PNG, GIF, MP4, sheets | Godot and Unity, reported |
| Public marketplace | MISSING, landing roadmap | Absent | Absent | Absent | Absent | Steam Workshop for nodes | Absent | Absent | Absent | Absent | Absent | Absent | Absent |

## Where the same name hides a different product

### Non-destructive editing

| Product | What the artist can change later without repainting |
| --- | --- |
| Aseprite, LibreSprite, Bitstitch | Layer visibility, blend, opacity, linked cel contents. A filter is a pixel edit |
| Manabit | Hue, saturation, lightness, contrast, opacity, and an outline of 1–8 px, on a layer or a named slice, across that layer’s frames. Bake is explicit |
| Pixelorama 1.2 | Layer effects and layer opacity, with keyframes and interpolation. Custom Godot shaders can be effects |
| Resprite | Stroke and hard-edged shadow styles, as described on the homepage |
| Pro Motion NG 8.0.11 | A layer mask that hides pixels without deleting them |
| PixelOver | Indexation, dithering, outlines, lights, and deformation stay live until export |
| Pixel Composer | Every operation is a node. The Aseprite file can stay untouched |
| PXLB | A document effect list (glow, shadow, stylization, a few post effects) composited for display and export, plus a few layer fields (`fxOutline`, `fxColorOverlay`, `fxPattern`, `fxAntiAlias`). Pixels in the cel stay put until something bakes them. There is no keyframe track for those effects, no vector source, and no node graph |

PXLB’s stack is real and closer to Manabit-plus-lighting than to “no effects”. It is not a reason to claim parity with Pixel Composer or Pixelorama 1.2’s animated effects.

### Editable vector shapes

Manabit and PixelOver ship editable geometry that becomes pixels later. PXLB’s shape tools (polygon, ellipse, corner radius, live move) commit into the cel. `ProjectDocument.textObjects` stores an id, a layer, a frame, and a string. That is not a vector document. **PXLB: MISSING** for editable vectors. Shape drawing itself is IMPLEMENTED as a raster tool.

### Tiles

| Behavior | Who has it | PXLB |
| --- | --- | --- |
| Index grid, shared tile image | Aseprite, Pixelorama, Pixquare, Resprite, Pyxel Edit, Pro Motion | Two implementations. Classic layers use `Cel.tilemapContent` and `TilesetAsset.tiles`. The Tileset and Tilemap workspaces use `document.tilemap` chunks plus `TilesetTileDefinition` rectangles on a source image |
| Edit the tile, every placement updates | Pyxel Edit, Aseprite draw-pixels, Resprite’s linked source | Classic mode has `syncMatchingTiles`. The workspace path edits definitions on a sliced source. They are not one pipeline |
| Flip and rotate a placement | Pyxel Edit, Resprite, PXLB’s workspace cell (`flipX`, `flipY`, `rotation`) | Workspace model only. Classic `TilemapContent` is an index array |
| Terrain rules that pick the tile | Resprite; Pixelorama 1.2 for one terrain | `terrainMask?: string` can be stored on a definition. No solver and no bit-editing UI were found. The in-app user guide still says “autotile sets” |
| Stamp a captured brush, then replace matches | Manabit | Not the same feature. PXLB can slice a sheet and paint indices |

### Animation

Aseprite, LibreSprite, Pixquare, and Bitstitch are flipbooks: frames, cels, tags, onion skin. Pixel Composer and PixelOver animate properties. Pixelorama 1.2 does both for effects, and animates 3D object properties separately from the keyframe panel. Novaboard adds tweening and embedded drawings. PXLB’s classic timeline is a flipbook, with an extra “magic” layer that can scroll, wave, or tween a whole layer procedurally. There is no bone, no IK, and no per-property keyframe lane for effects.

### 2D-to-3D

| Product | Pipeline |
| --- | --- |
| PixelOver | Import a mesh or build a rig, pixelate with shaders, export rotations |
| Pixel Composer | 3D nodes inside the graph, rendered back to pixels |
| Pixelorama | 3D objects live on a layer; v1.2 shares them across cels; drawing on the mesh is experimental |
| Manabit | Paint a selection onto a floor, billboard, or cube |
| PXLB | Two mechanisms in one flagged workspace. `enableVolumetricModeOnDocument` copies the current frame into a front face, clamps the volume to 256 on each axis, and reconstructs voxels. `Project3DSettings` still drives extrusion depth, bevel, and a character-part mode in the 3D side panel. GLB export of the volumetric mesh exists |

None of the other twelve products reconstruct a voxel hull from six orthographic pixel paintings. That is a real difference. It is also off unless `NEXT_PUBLIC_PXLB_3D_ENABLED` is set, because production builds default the flag to false (`featureFlags.ts`, and `.env.production` does not set it).

### Files and engines

| Export | What an engine can do with it |
| --- | --- |
| Aseprite CLI sheet plus JSON, including slices and tilesets | Godot, Unity, and a dozen importers already know this shape |
| Pixelorama Godot `TileSet` | Opens as a Godot resource, including terrain bits |
| Resprite Tiled export | Reported. Tiled is itself the usual bridge into engines |
| Bitstitch Godot `SpriteFrames` and Unity | Reported. Not inspected |
| PXLB sprite-sheet metadata | `buildExtendedSpriteSheetMetadata` writes four JSON dialects: `pxlb`, `aseprite` (hash layout), `unity` (a custom rect list with a flipped Y), `godot` (a custom object whose `resourceType` is `SpriteFrames`). Unit coverage is in `export.test.ts`. A Godot editor will not import that JSON as a `SpriteFrames` resource without a new importer |
| PXLB tile workspace | `format: "pxlb-tileset"` and `format: "pxlb-tilemap"`. Same conclusion |
| PXLB `.aseprite` writer | Palette chunk `0x2019`, layer chunk `0x2004`, cel chunk `0x2005`. Groups are flattened. No slice chunk `0x2022` and no tileset chunk `0x2023` appear in `formats.ts` |

### Devices, offline, cloud

| Product | Continuity |
| --- | --- |
| Aseprite, LibreSprite, Pyxel Edit, Pro Motion, PixelOver, Pixel Composer, Bitstitch | A file on disk. Offline. Move the file yourself |
| Pixquare, Resprite | Device apps. File exchange is the continuity story visible in the docs. Resprite’s device list is the widest |
| Manabit | The only reviewed product with documented cloud projects, quotas, and a Windows app of the same editor |
| Novaboard | Browser, local, no account, homepage says offline |
| PXLB | Browser. IndexedDB gallery. Optional Google Drive through Firebase Auth, `drive.file` scope, folder name `PXLB Studio`. Production `VITE_FIREBASE_*` values are empty strings; the client imports `firebase-applet-config.json`. No service worker was found. Community publish posts a PNG and an optional GLB to `https://pxlb.fun`. It does not upload the project |

## PXLB advantages that survive a skeptical reading

These are advantages only where the implementation is real and the competitor cell is actually empty.

1. **One browser document type that already has slots for sprites, both tile models, effect parameters, and a volumetric block.** Competitors split these across apps. The slot existing is not the workflow being unified. See the capability audit.
2. **Six-face reconstruction into a voxel volume and a GLB**, behind a production flag. PixelOver does not do this. Pixelorama’s 3D layer does not do this.
3. **A community handoff that can attach a cover PNG and a GLB** to an external site, without making the editor a social network. The server is not in this repository. Publish currently uses the classic composite, which includes onion skin when onion skin is on.
4. **No install, and a phone-width layout** (`useWorkspaceMode.ts`: phone portrait at or below 640 px, phone landscape at or below 960×480). Pixquare and Resprite are better tablet products. Aseprite is not a phone product at all.

## PXLB advantages that do not survive

| Claim that is easy to make | Why it is not a lead |
| --- | --- |
| “We have tilemaps, so we match Aseprite and Pyxel Edit” | Two models, and autotile is copy in the user guide |
| “We export Godot and Unity” | Custom JSON. The feature tracker’s Godot/Unity `.px` importer row is still `PENDING` |
| “We have non-destructive editing” | A display stack, not a graph, not animated parameters, not editable vectors |
| “We are an Aseprite alternative” | The codec drops the 1.3 tilemap and slice chunks that make modern Aseprite files modern |
| “314 features, 87% implemented” | The tracker’s IMPLEMENTED column usually cites “existing baseline” tests. That is not evidence per feature |
| “Marketplace” | Landing copy marks it `ROADMAP` |

## How to read a “win” on the matrix

A row is a competitive opportunity only when all three are true:

- The job is one indie developers already split across two tools.
- PXLB’s document can hold the data without a second file format.
- A named competitor has not already made that row their whole product.

Under that test:

- **Worth pursuing:** one tile model that round-trips, honest engine packages, a deliberate 2D/3D sync, reliable `.aseprite` for the chunks artists actually use, and a classic editor that does not surprise people on save or publish.
- **Already owned elsewhere:** bones (PixelOver), node graphs (Pixel Composer), terrain rules (Resprite and Pixelorama), live tile editing as a specialty (Pyxel Edit), cloud projects (Manabit), assistant review (Bitstitch).
- **Do not build to fill a blank cell.** A blank cell is not a requirement.
