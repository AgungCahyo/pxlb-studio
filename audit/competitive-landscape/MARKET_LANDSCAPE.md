# Market landscape — pixel art production tools

**Audit date:** 7 December 2026  
**Owner status:** APPROVED, 7 December 2026, as part of the landscape pack. This approval does not authorize implementation.  
**Scope:** Public product documentation, changelogs, release notes, and vendor pages for the twelve named products. No competitor binary was installed or clicked through for this audit.  
**Evidence labels:** **Verified** means a primary page or changelog states it. **Reported** means a vendor marketing page states it and this audit did not see a changelog or file-format spec. **Unknown** means the reviewed sources do not establish it.

This document describes the market. It does not score PXLB. PXLB evidence is in `PXLB_CAPABILITY_AUDIT.md`.

## How the market is actually split

Pixel artists and indie developers do not lack editors. They lack a single project that survives the whole job.

The work usually breaks into separate tools:

| Job | Tools that currently own it |
| --- | --- |
| Frame-by-frame sprite editing and `.aseprite` interchange | Aseprite, then LibreSprite, Bitstitch, Pixquare, Resprite |
| Live tiles that stay linked to a level | Pyxel Edit, Aseprite 1.3 tilemap layers, Pixelorama tilemap layers, Resprite, Pro Motion NG |
| Terrain / autotile painting | Resprite (terrain rules), Pixelorama 1.2 (one terrain, bits exported toward Godot) |
| Non-destructive look changes | Pixel Composer (node graph), Manabit (color and outline modifiers), PixelOver (shaders), Pixelorama (layer effects, keyframable since 1.2), Resprite (stroke and hard shadow styles), Pro Motion NG (layer mask effect) |
| Editable vectors that rasterize later | Manabit. PixelOver has Bézier shapes. Aseprite has discussed vector layers for a future 1.4 and has not shipped them |
| Bones and inverse kinematics | PixelOver. Pixelorama’s bone-layer pull request was closed and is not in v1.2. Aseprite’s maintainer has said armatures are not planned for the current line |
| Pixel-styled 3D or turnaround renders | PixelOver, Pixel Composer’s 3D nodes, Pixelorama’s 3D layers. These are three different jobs |
| Orthographic six-face reconstruction into voxels | Not a category any reviewed competitor occupies |
| Engine-native resources | Pixelorama’s Godot `TileSet` export. Bitstitch claims Godot `SpriteFrames` and Unity export. Everyone else mostly emits PNG, GIF, and JSON |
| Cross-device project continuity | Manabit (explicit cloud projects). The others are local files, with browser apps depending on the browser staying loaded |
| Publishing and selling the art | Outside the editor: itch, community sites, stores. Novaboard and Bitstitch are editors, not marketplaces. Manabit’s cloud is storage, not a store |

The fragmentation is real. It is also specialized. A product that lists every row will still lose if each row is a weaker copy of the tool that already owns that row.

## 1. Aseprite

**Position:** The interchange standard for frame-based pixel art. Proprietary desktop editor. Source is public; builds are paid (Steam and the developer’s store). A free trial cannot save.

**Verified from official docs** ([layers](https://aseprite.org/docs/layers/), [tilemap](https://aseprite.org/docs/tilemap/), [exporting](https://aseprite.org/docs/exporting/), [slices](https://aseprite.org/docs/slices/), [CLI](https://aseprite.org/docs/cli/)):

- Layers, groups, visibility, lock, opacity, blend modes, per-frame cels, linked/continuous cels.
- Timeline tags, per-frame duration, onion skin, frame-by-frame animation. Tag repeat counts exist in the 1.3 line (cited by the LibreSprite 1.3 comparison below; the core docs page reviewed here describes tags less completely).
- Tilemap layers and tilesets since v1.3. Draw-pixels modes: Manual, Auto, Stack. Draw-tiles mode places indices. Empty tile index is 0. A tilemap layer references one tileset.
- Slices with names, pivots, and 9-slice centers. Sprite-sheet JSON can include them. CLI can split by slice, layer, tag, and tileset.
- Export: GIF, PNG sequence, sprite sheet plus JSON, scale on export, animation direction, pixel-aspect option.
- Lua scripting and an extension ecosystem (native, not a third-party host).

**Absent in the shipping product, from the maintainer and docs reviewed:**

- No built-in skeletal editor. David Capello, 16 October 2020: no armature plans at that time; maybe only in a far-future 1.4 if tweening arrives. Community consensus on the same thread: skeletal rotation fights pixel art and a frame editor. [Thread](https://community.aseprite.org/t/create-armature-to-easily-animate/7194).
- Vector/path layers are listed as a far-future 1.4 idea on that same thread. They are not in the current layer docs.
- No non-destructive modifier stack. Filters change pixels. Non-destructive behavior is limited to layer structure, linked cels, and not baking until export.
- No 3D workspace, no bones, no autotile/Wang solver in the tilemap docs. Tilemap “Auto” mode deduplicates tiles while drawing. That is not terrain autotiling.
- Desktop (Windows, macOS, Linux). No official mobile app in the comparison sources. No cloud project sync in the docs reviewed.
- Offline by nature of a desktop install.

**Version note:** A November 2026 LibreSprite comparison names Aseprite 1.3.18.6. This audit did not open Steam. Treat 1.3 as the feature generation, not a build this audit executed.

## 2. LibreSprite

**Position:** GPLv2 fork of Aseprite’s last GPL commit (`03be4aa`, August 2016). A free desktop sprite editor, not a current-Aseprite clone.

**Verified from the LibreSprite 1.3 documentation site** (checked against 1.3, pages updated 1 November 2026): [comparison](https://libresprite.dev/libresprite-vs-aseprite/), [layers](https://libresprite.dev/docs/layers/), [animation](https://libresprite.dev/docs/animation/), [tileset guide](https://libresprite.dev/guides/tileset/).

- Layers, blend modes, opacity, linked cels, frames, onion skin, tags (forward, reverse, ping-pong), per-frame durations, GIF and sprite-sheet JSON, JavaScript scripting (QuickJS).
- Symmetry, including modes added in 1.3. Pixel-perfect strokes. Tiled preview mode for seamless tiles.
- Opens current `.ase` / `.aseprite` files. Groups are flattened with a warning. Slices are skipped. Tilemap data does not survive as tilemaps.
- Windows, macOS, Linux. An Android 1.2 APK is described as pre-release. Offline desktop app.

**Absent:** layer groups, tilemap layers, reference layers, slices, gradient tool, Aseprite’s newer tag repeat counts. Tilesets are painted as ordinary images and consumed by Tiled, Godot, or Unity. No bones, no 3D, no non-destructive modifier stack, no cloud sync.

LibreSprite’s own docs are explicit that “make a tileset” means Tiled Mode plus a grid, then a PNG. Calling that a tilemap workflow would be a category error.

## 3. Pixelorama

**Position:** Free, open-source editor built in Godot. The closest shipping “sprite plus tiles plus a bit of 3D” tool, with a Godot-shaped export path.

**Verified from the project changelog and the v1.2 announcement:**

- [CHANGELOG v1.2.4, 3 November 2026](https://github.com/Orama-Interactive/Pixelorama/blob/master/CHANGELOG.md): cels may extend outside the canvas; older Pixelorama versions cannot load pxo files from this version. Rectangular tilemap cels are included; isometric and hexagonal move is called out as broken for that change.
- [v1.2, 29 July 2026](https://pixelorama.org/blog/pixelorama-1.2/): keyframe timeline for layer opacity and layer effects, with interpolation. Autotiling on tilemap layers via a Tiles Property tool. One terrain only; multiple terrains are planned. Godot `TileSet` export includes terrain bits and tile probability. 3D layers rewritten so objects are shared across cels and can be animated (transform, mesh, material). glTF scene import. Experimental pencil drawing on 3D objects. 3D layer data from before v1.2 does not load.
- [v1.1, 28 March 2025](https://www.oramainteractive.com/blog/pixelorama-1.1-is-out/): tilemap layers shipped. Skeletal animation was listed as future work, not as a feature.
- Bone layers: [PR #1314](https://github.com/Orama-Interactive/Pixelorama/pull/1314) is **closed**, not merged. Inverse kinematics was implemented inside that unmerged branch. It is not a Pixelorama 1.2 feature.
- Godot `TileMapLayer` node export: a method was added on 13 August 2026 and the commit message says it is **not exposed in the UI**. [Commit](https://github.com/Orama-Interactive/Pixelorama/commit/f1c9e14898e44e3255db4479515754ab31891968).

**Also true, with less detail in the pages read here:** pxo is the native project format. Desktop builds are offline. A browser build exists as part of the project’s distribution; this audit did not retest the hosted editor. No marketplace and no project cloud sync in the sources reviewed.

Pixelorama is the competitor that already started the “one editor, several production jobs” idea. Its limits are equally important: autotile is one terrain, 3D drawing is experimental, bones are not shipped, and the Godot map-node export is a proof of concept.

## 4. Manabit

**Position:** Browser pixel editor, plus a Windows desktop app of the same editor. The differentiation is editable vectors, a small non-destructive modifier stack, and a map builder that stays inside the drawing project.

**Verified from official docs and FAQ** ([features](https://manabit.app/docs/features/), [modifiers](https://manabit.app/docs/features/modifiers/), [map builder](https://manabit.app/docs/panels/map-builder/), [FAQ](https://manabit.app/about/faq/), [sync](https://manabit.app/docs/features/cloud-sync/)):

- Vector paths and preset shapes stay editable, then rasterize. Quick Lines apply straight segments without a tool switch.
- Modifiers: non-destructive Color (hue, saturation, lightness, contrast, opacity) and Outline (outer, center, inner; width 1–8). They apply to a layer, a selection slice, or the current selection, stack in order, and affect every frame of that layer. Apply bakes them.
- Map Builder captures a selection as a tile and stamps it on a grid. Per-layer tile libraries. Random stamp, flip, rotate, replace-all-matching. The FAQ says this is not a Tiled or LDtk replacement: collision layers, entity markers, and engine-specific map files are out of scope.
- 3D Painter: preview pixel art on floor, billboard, and cube faces and paint selections onto those surfaces. This is projection painting, not a voxel reconstructor and not a rig.
- Frames per layer can differ. GIF, Aseprite, and PSD import are claimed on the features page. Export named there: PNG, GIF, animation strips.
- Platforms: current Chromium, Firefox, and Safari on desktop and tablet. Phones are supported and described as too small for long sessions. Windows desktop app from itch.io. One purchase unlocks browser and Windows app.
- Offline: local projects can work after the app has loaded, subject to browser storage. The Windows app is described as more offline-capable. Cloud save needs a network.
- Accounts: sign-in required to save. Free plan is 1 local project and 1 cloud project, 25 MB cloud. Pro raises project count and storage. Cloud sync is Supabase auth (Google or email). This is storage sync, not a public marketplace.

**Absent in the docs reviewed:** autotile/terrain solver, bones, sprite-sheet JSON dialects for Godot or Unity, six-face reconstruction.

## 5. Pixel Composer

**Position:** A node-based, non-destructive pixel VFX compositor that can also draw. It is not a sprite editor that added nodes. It is a graph that can ingest Aseprite files.

**Verified:**

- Steam page: Windows, macOS, and Linux. Non-destructive graph, timeline on any property, particles, rigid bodies, fluids, 3D animation, Aseprite import that keeps layers and tags so effects can be added without altering the source art. [Steam](https://store.steampowered.com/app/2299510/Pixel_Composer/).
- itch.io, reviewed 7 December 2026: Windows, macOS, and Linux downloads. Stable 1.22.0.5 and beta 1.22.4.1 were listed. Status: in development. [itch](https://makham.itch.io/pixel-composer).
- 1.22 stable notes (about 57 days before this audit) include a Canvas node with brush, line, and shape tools. Drawing exists inside the graph. [Devlog](https://makham.itch.io/pixel-composer/devlog/1680206/122-stable).
- Official site describes 300+ nodes, keyframes, curves, expressions, and 3D import with lighting and camera. [pixel-composer.com](https://pixel-composer.com/). The Steam page says “over 200+ nodes”. The count is marketing. The architecture is not.

**Absent from the pages reviewed:** tilemap or autotile workflow, bones as a character rig, mobile, cloud sync, a community marketplace. Offline desktop app. Steam Workshop shares node collections.

Artists who want a pencil and a timeline will find this tool hostile. Artists who already finished the sprite in Aseprite and want a procedural pass will not get that from a conventional editor.

## 6. Pixquare

**Position:** Commercial pixel editor for iPad and iPhone. The public site does not present a Windows, Android, or browser editor.

**Verified from the product site and tilemap docs** ([home](https://www.pixquare.art/), [tilemap](https://docs.pixquare.art/misc/tilemap-tileset-system)):

- Combined layer/frame timeline: groups, visibility, edit lock, alpha lock, reference layers, blend modes, frame duration, multi-selection, linked cels, tags, onion skin.
- Tilemap layers. Tileset operations documented: merge, export, reorder (move or swap), multi-tile placement (random or in order), packed versus anywhere arrangement, tiles per row, auto-create tiles while drawing, remove duplicates, remove empties, PNG and `.pxts` import/export, convert a regular layer to a tilemap layer, animate a tilemap layer like a regular layer.
- Drawing tools: pencil, eraser, move, line, shape, selection, bucket, eyedropper, dithering, pixel-perfect, watercolor, symmetry, custom brushes, Lospec palettes, indexed mode, timelapse, Aseprite compatibility. Several of these are marked as paid-tier on the homepage.
- Apple Pencil and gesture-heavy input are part of the product’s reason to exist.

**Unknown from the pages reviewed:** autotile solver, bones, editable vectors, 3D, Godot/Unity importers, whether `.px` round-trips every documented feature, cloud sync beyond device files. Do not treat a feature grid on a marketing page as a file-format guarantee.

Pixquare matters to PXLB for a specific reason recorded in the capability audit: a large part of PXLB’s feature catalog uses Pixquare’s names and file extensions. That is a parity target, not an independent position.

## 7. Resprite

**Position:** Commercial pixel editor on iPad, iPhone, Android, and desktop. The strongest shipping terrain-tilemap editor in this set.

**Verified from the product site and tilemap manual** ([home](https://resprite.fengeon.com/), [tiles](https://resprite.fengeon.com/docs/drawing/tilemaps-and-tilesets)):

- Rectangular, isometric, and hexagonal tilemap layers. Tilesets from an image, a library item, or a linked source layer. Margin, spacing, and tiles that overhang their cell.
- Painting changes placements, not the source image, until the artist uses the linked-tileset edit path.
- Terrain rules: Corner, Edge, or Mixed. Painting selects edge, corner, and connection tiles. Rectangular and isometric only. Hexagonal maps use ordinary placement. This is real autotiling, native, not a plugin.
- Per-tile animation sequences that follow the project timeline.
- Export path named in the manual: save `.resprite`, export an image, or export a Tiled map.
- Also claimed on the homepage: pixel-perfect lines, alpha lock, dithering, custom brush library, gradients, symmetry, tiled preview, layer styles for non-destructive stroke and hard-edged shadow, Aseprite, PSD, GIF, and sprite-sheet exchange, palette tools, Apple Pencil.

**Unknown from the pages reviewed:** bones, a 3D workspace, a node graph, cloud project sync, whether the Tiled export preserves terrain rules. The homepage is marketing; the tilemap chapter is specific enough to trust for grid types and terrain rules.

## 8. Pyxel Edit

**Position:** Desktop editor built around tiles that remain editable after they are placed. Not abandoned.

**Verified from the developer’s changelog and about page:**

- [0.4.96, 24 October 2026](https://pyxeledit.com/etc/changelog.php): high-DPI canvas, native Apple Silicon universal build, a long list of crash fixes around tiles, groups, resize, and save. The previous feature release on that page is 0.4.95 (22 January 2022). Development is slow and, as of October 2026, active.
- [About](https://pyxeledit.com/about.php): place tiles, edit a tile and see every use update, flip and rotate placements while they stay linked. Animations export as sprite sheets or GIF. Adobe AIR. Mac and Windows. Linux is “reported” under Wine, not a first-party build.
- A 2021 forum reply from the developer (Daniel Kvarfordt) said work was slow because of time, not because the product was cancelled. That reply is historical. The 2026 changelog supersedes “discontinued”.

**Unknown / not claimed in the pages read:** autotile solver, bones, non-destructive modifiers, 3D, cloud, mobile. The tile model is the product. Animation is secondary to tiles, which is the inverse of Aseprite.

Anyone evaluating PXLB’s tile workspace should treat Pyxel Edit’s “edit the tile, the map updates” behavior as the usability bar, not the existence of a tileset panel.

## 9. Pro Motion NG

**Position:** Long-running commercial desktop pixel, sprite, and tile-map editor from cosmigo. Free edition is feature-limited; a license unlocks the full build.

**Verified:**

- [Product page](https://www.cosmigo.com/pixel_animation_software): animation and image layers, groups, effects, blend modes, floating selections across layers and frames, transform (rotate, skew, scale), custom brushes including multi-frame brushes, key frames, symmetry, pixel-perfect drawing, onion skin, gradients with dithering, bitmap fonts, a tile-map editor, palette tools, hardware-GFX constraints, pen pressure. Export targets are described as ordinary engine formats rather than a single plugin.
- [Downloads](https://www.cosmigo.com/pixel_animation_software/downloads): latest installer listed as 8.0.12.0. Windows 7 through 11 are first-class. Mac and Linux builds exist as separate packages; the changelog’s historical note says those builds are Wine-based.
- [Changelog](https://www.cosmigo.com/pixel_animation_software/changelog): the newest heading visible in the fetch was 8.0.11.1 (18 February 2025), a layer-group crash fix. 8.0.11 (16 February 2025) added automatic tileset writing on save, Lospec palette loading, replace/swap colors, and a non-destructive layer-mask effect. This audit did not find a public note that lists what 8.0.12.0 changed. Do not invent 8.0.12 features.

**Absent from the pages reviewed:** bones, a 3D scene, autotile terrain rules comparable to Resprite, cloud sync. A community thread (2022) says Pro Motion’s tile system is less robust than Pyxel Edit’s and that tile-block animation playback like Pyxel Edit’s is missing. That is a user report, not a vendor spec. Treat it as a hint, not a proof.

## 10. PixelOver

**Position:** Pixel-art animation and rendering tool. Drawing exists. The product’s center is non-destructive pixelation, rigs, and 3D turnarounds.

**Verified from the manual and roadmap** ([intro](https://docs.pixelover.io/manual/introduction/), [roadmap](https://pixelover.io/roadmap/), [home](https://pixelover.io/)):

- Import images, GIF, sprite sheets, and 3D scenes (meshes, materials, animations, bones).
- Real-time indexation, dithering, pixel-perfect lines, palette matching, color cycling, particles.
- Keyframes on object properties, with per-key easing. Bones, rest pose, inverse kinematics, mesh deformation, parent-child hierarchy.
- 3D cameras, lights, materials, and automatic rotation export to sprite sheets.
- Built-in pencil, eraser, bucket, and selection, including splitting art into rig pieces. Drawing is a supporting tool.
- Shipped in 2026, from the roadmap: Bézier shapes (0.19, August 2026), animation save/load and a graph editor (0.18.1, February 2026), Aseprite import flattened or per layer, in 2D or 3D, with tags becoming animations (0.19.2, September 2026), cameras (0.19.4, November 2026), copy-transform constraint (0.19.3).
- Still on the roadmap, so **not shipped** as of 28 November 2026: PSD import, native SVG, bone-structure JSON export, audio tracks, fluid simulation.

**Unknown from the pages reviewed:** tilemaps, autotile, mobile, cloud. Offline desktop app. No generative-AI claim; the homepage says the pixelation is deterministic.

PixelOver is the wrong comparison for “does PXLB have enough brushes”. It is the right comparison for “does a 2D-to-3D pixel pipeline mean a rig, a camera, and a turnaround sheet”.

## 11. Novaboard

**Position:** Free browser editor aimed at characters, tilesets, and animation in one workspace, with craft exports as a side path. Local-first.

**Verified:**

- [Homepage](https://novaboard.app/): no account, data stays local, works offline, tweening between keyframes, embedded drawings that update everywhere, visual history with branches, import of Aseprite, PSD, ORA, and VOX (“nearly 30 formats” is a homepage count this audit did not enumerate), batch export to PNG, GIF, MP4, or sprite sheets.
- [0.10.0, 3 March 2026](https://novaboard.app/changelog/0.10.0/): dockable panels, timeline redesign, dodge/burn, text with BDF pixel fonts, slices and nine-slice preview, native `.nova` files that store undo history, cross-stitch PDF with DMC matching, VOX import/export.
- [Import and export docs](https://novaboard.app/docs/import-export/): craft palettes (DMC, Anchor, Madeira, beads) matched in CIELAB. That is a craft workflow, not a game workflow.

**Unknown from the pages reviewed:** autotile rules, bones, a 3D viewport, engine-specific JSON, cloud sync. “Tilesets” on the homepage is not evidence of a Tiled-compatible map editor. This audit did not find a terrain-rule chapter.

Novaboard’s relevant lesson is packaging: one browser workspace, a real project file, and honesty about local data. Its tween and embed model is closer to Manabit than to Aseprite.

## 12. Bitstitch

**Position:** A new desktop pixel editor (Mac and Windows) whose unusual feature is an MCP server so an external coding assistant can propose pixel edits. The artist accepts frames or regions. The assistant does not paint directly.

**Reported by the vendor, 26 November 2026.** This audit did not run the app. [Product page](https://www.strayspark.studio/bitstitch), [blog](https://www.strayspark.studio/blog/bitstitch-pixel-art-editor-for-ai-assistants).

- Drawing: pencil, eraser, line, rectangle, ellipse, fill, three selection tools, pixel-perfect strokes, symmetry, tiled preview.
- Layers, frames, linked cels, tags (forward and ping-pong), onion skin, indexed and RGBA, Lospec fetch, ramps in OKLCH.
- Opens and saves `.aseprite` (layers, frames, tags, slices). Vendor says 28 files were tested. Native project extension `.bitstitch`.
- Export: PNG, PNG sequence, GIF, Aseprite-format sprite-sheet JSON, Godot `SpriteFrames`, and Unity. The pages do not show a sample `.tres` or a Unity `.meta`, so “Godot SpriteFrames” should be treated as a vendor claim until a file is inspected.
- Pixel checks: stray pixels, islands, palette violations, half-transparent pixels, open outlines. Provenance of which pixels an assistant drew.
- Crash recovery to the last change. Offline desktop app.
- Permission modes for the assistant: off, read-only, ask, allow. Replacing a file or deleting a painted layer always asks.

**Not claimed on the pages reviewed:** tilemap layers, autotile, bones, 3D, mobile, cloud, a marketplace.

Bitstitch is not an embroidery tool. The name collides with stitch crafts. Novaboard is the product in this list that actually exports cross-stitch patterns.

## Cross-cutting findings

1. **`.aseprite` is the social standard.** Even tools that are not Aseprite clones advertise that they open it. A partial decoder that drops tilemaps and slices is a compatibility bug, not a footnote.
2. **Tile editing and terrain painting are different features.** Aseprite and Pyxel Edit link tile pixels to placements. Resprite and Pixelorama add rules that choose which tile to place. Manabit stamps captured brushes and can replace matching art. A panel of thumbnails is the weakest of these.
3. **“Non-destructive” covers at least four products that do not compete with each other:** layer structure (Aseprite), a short effect stack (Manabit, Pixelorama, Resprite), a shader/rig stack (PixelOver), and a node graph (Pixel Composer).
4. **Bones are a niche, and the niche is already occupied by PixelOver.** Aseprite’s maintainer and working pixel artists have argued, in public, that skeletal rotation is a poor default for pixel art.
5. **2D-to-3D is also several products.** PixelOver renders and rigs. Pixel Composer shades and simulates. Pixelorama places 3D objects in a pixel document and can draw on them experimentally. None of the reviewed tools reconstruct a volume from six orthographic pixel faces.
6. **Engine integration that ships is narrow.** Pixelorama’s Godot tileset export is the clearest native example. Its map-node export is hidden. Most tools stop at PNG plus JSON and expect Tiled, Godot, or Unity to slice the sheet.
7. **Cloud sync is rare.** Manabit documents it with quotas. Everyone else is a file, or a browser database.
8. **Offline is the default for desktop tools and a cache problem for browser tools.** A browser app with no service worker is offline only until the next cold load on a dead network.
9. **No reviewed editor is a marketplace.** Publishing and selling art is still a second product.

## What this research did not do

- Install, license, or click through any competitor.
- Diff Aseprite’s `gui.xml` or Pixelorama’s Godot scripts beyond the changelog, the closed pull request, and the unexposed-export commit.
- Confirm Resprite’s Tiled writer, Bitstitch’s Godot resource, or Pixquare’s `.px` binary against sample files.
- Survey prices beyond what a page stated in passing. Price was not used as a capability.

## Source list

| Product | Primary sources used |
| --- | --- |
| Aseprite | aseprite.org docs for layers, tilemap, exporting, slices, CLI; community thread with the maintainer on armatures |
| LibreSprite | libresprite.dev comparison, layers, animation, tileset guide, marked as checked on LibreSprite 1.3, 1 November 2026 |
| Pixelorama | GitHub CHANGELOG through v1.2.4; pixelorama.org v1.2 post; Orama v1.1 post; PR 1314; commit f1c9e14 |
| Manabit | manabit.app feature, modifier, map-builder, FAQ, and sync docs |
| Pixel Composer | Steam store page, itch.io file listing, 1.22 stable devlog, pixel-composer.com |
| Pixquare | pixquare.art homepage, docs.pixquare.art tilemap chapter |
| Resprite | resprite.fengeon.com homepage and tilemap manual |
| Pyxel Edit | pyxeledit.com changelog through 0.4.96 and about page |
| Pro Motion NG | cosmigo.com product, downloads (8.0.12.0), changelog through 8.0.11.1 |
| PixelOver | docs.pixelover.io introduction, pixelover.io homepage and roadmap through 0.19.4.1 |
| Novaboard | novaboard.app homepage, 0.10.0 changelog, import/export docs |
| Bitstitch | strayspark.studio product page and 26 November 2026 post |
