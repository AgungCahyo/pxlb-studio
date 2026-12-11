# PXLB / Pixquare `.px` Importer for Unity

Community Unity Package Manager (`UPM`) `ScriptedImporter` for importing `.px` pixel-art and animation files created in **PXLB Studio** or Pixquare directly as pixel-crisp `Texture2D`, sliced `Sprite` sub-assets, and `AnimationClip` assets.

## Features
- Native `[ScriptedImporter(1, "px")]` integration: dropping any `.px` file into `Assets/` imports it immediately without manual PNG exports.
- Parses `.px` binary headers, layer trees, groups, opacity, blend modes, clipping/cropping masks, and RFC 1950 `zlib` cel buffers (`DeflateStream`).
- Supports both `RGBA8` (with unpremultiplication) and `Indexed8` palette-indexed artwork with configurable `baseIndex0Transparent`.
- Slices multi-frame `.px` animations into per-frame `Sprite` assets and generates `AnimationClip` assets from timeline `Tags` preserving exact `durationMs` frame timing.

## Installation
1. Open **Window -> Package Manager** in Unity (`2021.3+`).
2. Click **+ -> Add package from disk...** and select `integrations/unity-px-importer/package.json`.
3. Drag `.px` files into `Assets/` and tune `Pixels Per Unit`, `Filter Mode`, or `Import Mode` in the Inspector.
