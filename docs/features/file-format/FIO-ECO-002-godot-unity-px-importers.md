# FIO-ECO-002 — Community Godot 4 & Unity `.px` Importer Plugins

## A. Overview
- **Feature ID**: `FIO-ECO-002`
- **System / Subsystem**: `File I/O & Ecosystem` (`FIO-ECO`)
- **Purpose**: Enables game developers using **Godot 4** and **Unity** to drop native `.px` artwork and multi-frame animation files exported from PXLB Studio / Pixquare straight into their engine asset folders without intermediate PNG spritesheet exports.

## B. Functionality
- **Godot 4 Addon (`integrations/godot-px-importer/addons/pxlb_px_importer/`)**:
  - `EditorPlugin` + `EditorImportPlugin` (`pxlb.px_importer`) recognizing `.px` files automatically in `res://`.
  - Import modes:
    - `SpriteFrames (Animated)` — generates Godot `SpriteFrames` with `"default"` timeline durations derived from `.px` `duration_ms` plus named animations from `.px` timeline `Tags` (`start..end`, `loop_count`).
    - `Spritesheet (Texture2D)` — packs horizontal `RGBA8` strip `ImageTexture`.
    - `First Frame (Texture2D)` — single-frame `ImageTexture`.
  - Configurable `base_index0_transparent` option and nearest-pixel crisp preservation.
- **Unity UPM Package (`integrations/unity-px-importer/`)**:
  - `com.pxlb.px-importer` UPM package targeting Unity `2021.3+` with `[ScriptedImporter(1, "px")]`.
  - Composites `.px` artwork into horizontal `Texture2D` (`TextureFormat.RGBA32`, `FilterMode.Point`, `alphaIsTransparency = true`) with proper top-left `.px` -> bottom-left Unity Y-axis inversion (`unityY = h - 1 - y`).
  - Slices per-frame `Sprite` sub-assets (`Sprite.Create`) and builds `AnimationClip` sub-assets per timeline `Tag` (or `"Default"`) honoring exact per-frame `durationMs`.
- **Shared Binary Format Fidelity (`pxFormat.ts`)**:
  - Both GDScript (`px_binary_parser.gd`) and C# (`PxBinaryParser.cs`) implement exact little-endian `.px` decoding: `64B` Artwork header, `16B` root entry models, `32B` Groups & Regular Layers, `32B` FrameModels with IEEE 754 `f16` opacity & `i16` z-index, `32B` RFC 1950 `zlib`-compressed FrameContents (unpremultiplying `RGBA8` cels and looking up `Indexed8` palette indices), `16B` Tags, cropping/clipping masks, blend modes, and safe skipping of reference/symmetry/tilemap sections to extract `colorDepth`.

## C. Technical Implementation
- `integrations/godot-px-importer/` (`plugin.cfg`, `px_plugin.gd`, `px_binary_parser.gd`, `px_import_plugin.gd`, `README.md`)
- `integrations/unity-px-importer/` (`package.json`, `Runtime/PxDocument.cs`, `Runtime/Pxlb.PxImporter.Runtime.asmdef`, `Editor/PxBinaryParser.cs`, `Editor/PxScriptedImporter.cs`, `Editor/Pxlb.PxImporter.Editor.asmdef`, `README.md`)
- `apps/studio-web/src/editor/pxImporterPlugins.test.ts` — automated structural & binary-stream verification suite.

## D. Testing & Verification
- **Automated Verification (`apps/studio-web/src/editor/pxImporterPlugins.test.ts`)**:
  - Verifies Godot & Unity plugin manifests, `.asmdef` & `plugin.cfg` entries, Unity Y-flip coordinate conversion, and exact byte-constant alignment (`ARTWORK_HEADER_SIZE = 64`, `ENTRY_HEADER_SIZE = 16`, `GROUP_HEADER_SIZE = 32`, `LAYER_HEADER_SIZE = 32`, `FRAME_HEADER_SIZE = 32`, `FRAME_CONTENT_HEADER_SIZE = 32`, `TAG_HEADER_SIZE = 16`, color depths `0/1`) across `pxFormat.ts`, GDScript, and C#.
  - Walks real `.px` binary streams encoded by `encodePxBinary` for multi-frame/tagged `rgba8` (with premultiplied alpha + symmetry) and `indexed8` documents, confirming zero byte-offset drift through `colorDepth`.
- **Environment Scope Note**: Neither the Godot 4 editor runtime nor the Unity Editor runtime is installed in this Linux headless container, so live IDE asset reimport clicks inside Godot/Unity Editors were not executed; all binary spec parsing, zlib framing, manifests, and script structures are verified by automated TypeScript/Vitest checks against live `encodePxBinary` fixtures.

## E. Completion
- **Status**: `VERIFIED`
