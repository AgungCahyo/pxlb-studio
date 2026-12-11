# PXLB / Pixquare `.px` Importer for Godot 4

Community Godot 4 `EditorImportPlugin` for importing `.px` pixel-art projects created in **PXLB Studio** or Pixquare directly as crisp `SpriteFrames` animations or `Texture2D` assets.

## Features
- Parses `.px` binary headers, layer hierarchy, groups, visibility, blend modes, cel opacity, and clipping/cropping masks.
- Decodes RFC 1950 `zlib`-compressed cel buffers across both `RGBA8` (unpremultiplied) and `Indexed8` palette-indexed artwork.
- Preserves frame durations (`durationMs`) and timeline `Tags` as named animations inside `SpriteFrames`.
- Supports importing as animated `SpriteFrames`, horizontal `Texture2D` spritesheet, or single first-frame `Texture2D`.

## Installation
1. Copy `addons/pxlb_px_importer` into your Godot 4 project's `res://addons/` folder.
2. Open **Project -> Project Settings -> Plugins** and enable **PXLB / Pixquare .px Importer**.
3. Drop any `.px` file into `res://` — Godot automatically imports it. Configure import mode (`SpriteFrames`, `Spritesheet`, or `First Frame`) in the **Import** dock and click **Reimport**.
