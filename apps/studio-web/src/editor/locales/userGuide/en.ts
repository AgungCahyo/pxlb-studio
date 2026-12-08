import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_EN: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Left Slider Rail, Quick Tool & Brush Engine',
      location: 'Top Bar tools · Left Slider Rail · Context Action Rail (above canvas)',
      body: 'Combine direct Size/Opacity sliders on the left rail with specialized brush modes in the Context Action Rail for crisp pixel placement, dithering, watercolor blending, or stamped textures.',
      items: [
        'Size & Opacity Rails: Brush Size spans 1–32px (tap the px readout for Size Bookmarks or swipe horizontally / click the board icon for the full 1–32px Size Board). Opacity spans 0–100%; setting 0% opacity turns Brush into a non-destructive eraser.',
        'Slider Quick Tool: The circular button between Size and Opacity activates your configured quick tool (Eyedropper by default). Tap to toggle tools, or press and hold (>180 ms) for a momentary switch that snaps back on release.',
        '9 Brush Modes: Square, Round, Dither (Bayer 4×4, Diagonal, H-Stripe, V-Stripe, Noise patterns), Spray, Spray with Opacity, Jumble, Contour (freehand lasso-fill stroke), Blur (3×3 radial blur, also supported on Eraser), and Custom (pixel stamp captured from a selection with Aligned or Continuous spacing).',
        'Stroke Refinements: Enable Pixel-Perfect cleanup on 1px brushes to prevent accidental L-corners, adjust the Stabilizer follow slider for smoother curves, or toggle Watercolor mode to blend overlapping strokes cleanly.',
      ],
      steps: [
        'Select Brush (B) in the Top Bar and pick a base size from the Left Slider Rail or Size Board.',
        'Enable Pixel-Perfect in the Context Action Rail when blocking in crisp 1px line art.',
        'To shade quickly with patterns, switch the brush mode to Dither and pick Bayer 4×4 or Diagonal.',
        'To stamp a reusable sprite detail, select pixels with Selection (S), save/capture a Custom brush in Preset Objects/Brushes, and paint in Custom → Aligned or Continuous mode.',
      ],
      tip: 'Hold >180 ms on the Slider Quick Tool between sliders to sample a color with Eyedropper or erase a stray pixel, then lift your finger/pointer to jump right back to your previous tool.',
    },
    {
      heading: 'Lines, Curves, Poly-Lines, Shapes & Bucket Fill',
      location: 'Top Bar (Line, Shape, Fill) · Context Action Rail · Left Rail Shape Modifiers',
      body: 'Construct geometric sprites, isometric tiles, and shaded fills accurately using angle snapping, editable curve handles, and vector-style gradient buckets.',
      items: [
        'Line & Curve Modes: Straight lines with optional Perfect Angle isometric snapping (0°, 26.565° 2:1 isometric, 45°, 63.435° 1:2, and 90°), live 2-handle Bezier Curve mode (double-tap with one point for early straight/single-bend commit), and optional Stroke Auto Anti-Aliasing.',
        'Poly-Line Chaining: Enable Hold Quick Shape in Settings → Input & Tools and pause briefly at the end of a Line stroke to chain connected segments; press Enter / Finish to commit or Escape to cancel.',
        'Shape Tool: Draw Filled or Outline Rectangles, Rounded Rectangles (Corner Radius), Ellipses/Circles, or Polygons (3+ sides). Hold Shift (or toggle 1:1) for Perfect Ratio squares/circles, switch between Corner and Center drag, and hold Alt or use the Left Rail Move/Rotate buttons mid-drag to reposition or tilt.',
        'Bucket Fill & Gradient Fills: Toggle Solid vs Linear/Radial Gradient fill (drag direction vector with optional 45° snap and Bayer 4×4 / Noise / H-Stripe dithering), Contiguous vs Global matching, Corner-connect diagonal leaking, Tolerance (0–64), and Current vs Visible layer sampling.',
      ],
      steps: [
        'Choose Line (L) and turn on Perfect Angle in the Context Action Rail to lay down clean 2:1 isometric brick edges.',
        'Switch to Shape (R), pick Polygon with 6 sides and Filled mode, then hold Alt (or tap Rotate on the Left Rail) while dragging to align a hexagon cleanly.',
        'Pick Bucket Fill (G), switch to Linear Gradient with Bayer 4×4 dither, and drag diagonally across a sky or floor surface to paint an instant dithered ramp.',
      ],
      tip: 'You can also drag either primary/previous color swatch directly from the Top Bar onto any pixel region on the canvas to trigger an instant flood fill.',
    },
    {
      heading: 'Selections, Free Transform, RotSprite & Liquify',
      location: 'Top Bar (Selection S, Move M, Liquify) · Selection Options Bar · Shortcut Mod+T',
      body: 'Isolate regions with boolean selection masks, manipulate pixels with crisp pixel-art rotation, warp silhouettes, or transfer cutouts across artworks.',
      items: [
        '5 Selection Types & 5 Boolean Modes: Choose Box, Ellipse, Freehand Lasso, Polygon (click corners, double-click or Apply to close), or Magic Wand (Contiguous/Global, Tolerance 0–64, Current/All Layers). Combine masks with Replace, Add, Subtract, Intersect, or XOR, and adjust Marching Ants opacity.',
        'Transform (Mod+T): Drag edges/corners for Translate, Scale, or Skew; drag corners in 4-Corner Perspective mode; enable RotSprite pixel-art rotation smoothing; nudge 1px with the on-screen D-pad; Flip H/V; or snap alignment.',
        'Cross-Artwork Clipboard: Copy (Mod+C) or Cut (Mod+X) selections and paste (Mod+V) within the same document or between different Gallery artworks; toggle "Paste at original coordinates" in Settings → Input & Tools when lining up frames or layers.',
        'Liquify Tool: Deform silhouettes organically in Push, Expand, or Shrink modes before refining pixels.',
      ],
      steps: [
        'Pick Selection (S), choose Magic Wand in Replace mode, tap the empty or solid background, and click Invert in the Selection Options Bar to isolate the character.',
        'Press Mod+T to enter Free Transform, enable RotSprite in the options bar, and drag the rotation handle for cleaner sprite angles than raw nearest-neighbor rotation.',
        'Press Enter to commit, or Escape to discard the transform without degrading pixels.',
      ],
      tip: 'Switch on "Paste at original coordinates" under Settings → Input & Tools when copying props or limbs from one frame or layer to keep exact pixel registration.',
    },
    {
      heading: 'More Tools Hub, Adjustments, Effects & View Aids',
      location: 'Top Bar → Additional tools (⋯) · Workspace Panels Manager',
      body: 'Access non-destructive preview effects, color processing, grids, symmetry, text stamping, and cel utilities organized into four functional groups inside Additional tools.',
      items: [
        'Project & Canvas: Project Properties (canvas size + Indexed8/RGBA8 conversion), Resize Canvas (W/H, Origin X/Y, 9-anchor alignment, Rescale toggle, Lock Aspect), and Guides & Grids (Pixel Grid zoom threshold, Rectangular, Isometric, and up to 3-point Perspective grids with snap priority).',
        'Color & Adjustments: Color Adjust (hue/saturation/lightness), Levels (RGB/R/G/B/A histogram), Color Replace, Color Helper (hue-shifted shade/tint analyzer), and Color Remap (re-palette artwork cleanly).',
        'Effects & Finishing: Outline FX (4-way or 8-way, Inside/Outside placement, Ignored Colors), Text Tool (built-in pixel fonts or custom font import with live zoom-synced drag positioning and AA threshold), Auto Anti-Aliasing, Non-destructive Post-Processing Stack (CRT, Vignette, Bloom, Round Pixel), and Modifiers (Animation Speed Multiplier + Bake).',
        'Presets, Workspaces & Cel: Custom Brush/Object Presets, Tileset Workspace & Tilemap Workspace (via Top Bar Editor Mode Switcher), Handy Joystick, Quick Outline, Quick Color Replace (Previous → Active color), Flip H/V Cel, Rotate 90° Cel, Clear Cel, plus Symmetry Panel (multi-group mirror/radial axes), 3×3 Tiled wrap mode, Reference Board, and Floating Preview window.',
      ],
      steps: [
        'Open Additional tools → Guides & Grids, configure a 2:1 Isometric or 2-point Perspective guide, and turn on 3×3 Tiled wrap mode from Workspace Panels when painting seamless game textures.',
        'Open Additional tools → Outline FX, choose Outside with 4-way corners, and preview a clean silhouette border before committing.',
        'Open Post-Processing to test CRT scanlines, Bloom, or Vignette live over your animation without altering underlying cel pixels.',
      ],
      tip: 'Resize Canvas is permanent and cannot be undone once confirmed—save to Gallery or export a .pxlb snapshot before shrinking a canvas.',
    },
  ],
  gestures: [
    {
      heading: 'Touch Navigation & Multi-Finger Shortcuts',
      location: 'Settings → Input & Tools → Gestures & Stylus',
      body: 'Navigate zoomed canvases fluidly with multi-touch gestures while tuning thresholds to fit tablet, trackpad, or desktop touchscreens.',
      items: [
        'Pan, Pinch & Rotate: Two-finger drag pans while pinch zooms between 0.5× and 24×. Enable Quick Pinch Fit to snap the whole canvas into view with a rapid pinch, and toggle Two-Finger Canvas Rotation when sketching at angled strokes.',
        'Multi-Finger Undo / Redo: Two-finger tap triggers Undo and three-finger tap triggers Redo; holding after the tap continuously steps through history.',
        'Three-Finger Slide & Swipe Frame Nav: Assign horizontal three-finger slide to adjust Size & Opacity, scrub Frames, or set it Off. Toggle Swipe Navigation to step frames directly by swiping.',
        'Four-Finger No-UI Mode: Tap with four fingers (or press Tab on a keyboard) to hide all chrome for distraction-free drawing; repeat or click the restore hint to bring panels back.',
      ],
      steps: [
        'Open Settings → Input & Tools → Gestures & Stylus and enable Quick Pinch Fit and Two-Finger Undo / Three-Finger Redo.',
        'Set Three-Finger Slide to "Size & Opacity" so you can scrub brush size without reaching for the left slider rail.',
        'Turn on Four-Finger Tap No-UI Mode when working fullscreen on smaller tablets.',
      ],
      tip: 'If you rest your palm near a tablet edge, enable Pencil-Only modes (or turn off Touch Draw) so finger touches only pan/zoom while stylus strokes paint.',
    },
    {
      heading: 'Stylus Pressure, Pencil Squeeze & Double-Tap',
      location: 'Settings → Input & Tools → Pressure & Clipboard / Gestures & Stylus',
      body: 'Configure Apple Pencil / tablet stylus pressure dynamics and barrel hardware triggers for rapid pixel shading and tool switching.',
      items: [
        'Pressure Mapping: Bind stylus pressure independently to Brush Size and to Pressure Dithering Density (dynamically varying Bayer/pattern density as you press harder).',
        'Pressure Curves: Choose Linear, Soft, Firm, or Custom Gamma (0.30–3.00) with live curve response.',
        'Barrel Actions & Long Press: Assign Pencil Squeeze to open Tool Customization or the Color Palette, set Barrel Double-Tap to switch Eraser, Eyedropper, Grid, or Undo, and toggle Long-Press Eyedropper plus Pencil-Only Quick Layer Select / Pan.',
      ],
      steps: [
        'Open Settings → Input & Tools and enable Pressure → Size or Pressure Dithering depending on whether you shade with solid strokes or dither brushes.',
        'Set Pressure Curve to Firm (or raise Custom Gamma above 1.2) for finer control on small 1px–4px pixel strokes.',
        'Bind Barrel Double-Tap to Eyedropper and Long-Press to Eyedropper for fast shading color transitions.',
      ],
      tip: 'Pressure Dithering Density works best with the Brush tool set to Dither mode—light pressure feathers sparse pixels while firm pressure fills dense checkerboards.',
    },
    {
      heading: 'Gesture Pad, Handy Joystick & Left-Hand Ergonomics',
      location: 'Workspace Panels Manager · Additional tools → Handy Joystick · Settings → Input & Tools / Workspace',
      body: 'Keep high-frequency modifiers, undo/redo, and 6 custom shortcuts right under your non-drawing hand.',
      items: [
        'Dockable Gesture Pad: Provides touch-friendly buttons for Undo, Redo, tool/color toggles, and view resets inside the bottom dock.',
        'Handy Joystick (6 Slots): Open Additional tools → Handy Joystick and configure 6 directional slots in Settings → Input & Tools for instant thumb triggers; enable "Reset after" to snap the stick back after firing an action.',
        'Left-Handed Workspace: Toggle Left-Hand Mode in Settings → Workspace to mirror the studio rail layout cleanly for left-handed stylus artists.',
      ],
      steps: [
        'Open Settings → Input & Tools and assign your 6 most-used actions (for example Eyedropper, Pixel Grid, Flip H, Next Frame, Symmetry, Fit View) to the Handy Joystick slots.',
        'Toggle Handy Joystick on from Additional tools and drag or flick toward a slot whenever you need that action mid-stroke.',
        'For touch-only tablet drawing, show the Gesture Pad panel from Workspace Panels so Undo/Redo stay one thumb tap away.',
      ],
      tip: 'Use Gesture Pad together with the Left Slider Rail Quick Tool button so your dominant hand never leaves the canvas during clean-up.',
    },
  ],
  timeline: [
    {
      heading: '5 Layer Types, Masks, Blend Modes & Non-Destructive Layer FX',
      location: 'Timeline Panel (Layers column & Layer menu)',
      body: 'Structure complex sprites and backgrounds using five specialized layer types, non-destructive layer effects, and per-layer compositing.',
      items: [
        '5 Layer Types: Regular pixel layers, collapsible hierarchical Groups (with optional Group Mask), Reference layers (import image/GIF underlay with scale/position transform, Reset 1:1, Clip, and Rasterize), Tilemap layers, and procedural Magic layers.',
        'Layer Properties & Masks: 16 Blend Modes, per-layer Opacity, Alpha Lock (paint only onto existing opaque pixels), Cropping Masks, Clipping Masks, Color Tags, Visibility/Lock, and Merge Down / Group Merge.',
        'Non-Destructive Layer FX: Stack Color Overlay, Outline, Anti-Aliasing, and Pattern Overlay per layer in real time, then Rasterize FX only when you want baked pixels.',
        'Workspace Modes: Dock Timeline to Bottom, Left, or Right; switch on Expanded Width Timeline for dense animations or Layer-Only Mode for larger layer thumbnails on static illustrations; toggle Active-Layer Flash to briefly highlight which layer you selected.',
      ],
      steps: [
        'Add a Reference layer from the Timeline menu to trace over a sketch or GIF, adjust its scale/opacity, and draw on a Regular layer above it.',
        'Group your character shading layers inside a Group layer and apply a non-destructive Layer FX → Outline to the group or sprite layer so edits automatically keep an intact silhouette border.',
        'Turn on Alpha Lock on your base color layer to paint shadows strictly inside existing sprite pixels without spilling over.',
      ],
      tip: 'The base layer always remains at the bottom of the stack and cannot be deleted, Alpha-Locked, or merged down—create new layers above it for transparent sprite parts.',
    },
    {
      heading: 'Magic Layers (Procedural Animation & Motion)',
      location: 'Timeline Panel → Add Magic Layer · Magic Settings',
      body: 'Animate water ripples, banners, parallax backdrops, or color cycles procedurally on top of static source artwork.',
      items: [
        'Procedural Effects: Configure Parallax scroll, Sine Skew, Wave distortion, and Tween Color or Motion across frames using 7 built-in easing curves.',
        'Single Source Frame: Paint your base graphics on Frame 1 of the Magic layer—PXLB evaluates every subsequent timeline frame dynamically from that source.',
        'Convert & Combine: Keep Magic layers live during export/playback, or rasterize into standard frames when you need hand-tweaked per-frame pixel edits.',
      ],
      steps: [
        'Add a Magic layer in the Timeline panel and select Frame 1 to paint your cloak, water surface, or scrolling background tile.',
        'Open the Magic layer settings popover, choose an effect mode (such as Wave or Parallax) and select one of the 7 Easing options.',
        'Press P to toggle playback and tune amplitude/speed live across your frame count.',
      ],
      tip: 'Remember to switch back to Frame 1 whenever editing the painted pixels of a Magic layer; frames 2+ show its live procedural output.',
    },
    {
      heading: 'Frames, Frame Tags, Cel Z-Index & Onion Skinning',
      location: 'Timeline Panel · Onion Skin Popover · Animation Speed Control',
      body: 'Control exact game animation pacing, looping segments, linked sprite parts, and ghost reference overlays across frames.',
      items: [
        'Frames & Timing: Add, duplicate, cut/copy/paste, reorder, or delete frames; set project FPS or individual per-frame millisecond durations; and organize sequences into colored Frame Tags with Forward, Reverse, or Ping-Pong playback and custom loop counts.',
        'Cel Tools: Link Cels (and toggle Auto-Link on Duplicate Frame) so shared backgrounds or limbs update across multiple frames simultaneously; Unlink to diverge; adjust Per-Cel Opacity; set Per-Cel Custom Z-Index ("z" badge) to reorder depth per frame without duplicating layers; Shift Cels (with Swap or Gap); or attach Cel Custom Data.',
        'Onion Skinning: Open the Timeline Onion Skin popover (or Settings → Workspace for defaults) to configure backward/forward frame count, opacity curve, step spacing, custom before/after tint colors, and loop-wrap visibility across the loop boundary.',
      ],
      steps: [
        'Create 4–8 frames for a walk or idle cycle, then click the Frame Tags bar to create named tags like "Idle" (Ping-Pong) and "Run" (Forward).',
        'Open the Onion Skin popover, enable 1–2 backward frames in blue/red tint and loop-wrap so your last frame smoothly connects back to Frame 1.',
        'If a character’s arm should swing behind the torso on Frame 3 and in front on Frame 6, change that cel’s Custom Z-Index instead of splitting the layer.',
      ],
      tip: 'Press Comma (,) and Period (.) to step backward/forward one frame at a time while checking arcs under Onion Skin, then press P to preview playback.',
    },
    {
      heading: 'Tileset Workspace & Tilemap Workspace',
      location: 'Top Bar Editor Mode Switcher (2D → Tileset / Tilemap) · Timeline Panel (Tilemap layers)',
      body: 'Slice or paint tilesheets with collisions, tags, animations, and 4-edge terrain rules in Tileset Workspace, compose chunked multi-layer maps in Tilemap Workspace, and export PNG, Tiled .tmj/.tsx, or Game-Ready ZIP packages.',
      items: [
        'Tileset Workspace: Create tilesets from imported PNG sheets, blank grids, or Classic 2D artwork; slice with Tile Size, Offset X/Y, Spacing X/Y, Skip Empty, and Color Key transparency; edit tile names, collision boxes (None/Full/Custom), tags & custom properties, 4-edge Terrain rules (N/E/S/W bitmasks), and multi-frame tile animations; reorder, duplicate, or clean unused tiles.',
        'Tilemap Workspace (9 Tools): Paint chunked 16×16 layers using Brush, 4-edge Terrain Brush, Eraser, Rect, Fill, Eyedropper, Select, Move, and Pan; apply Flip H, Flip V, and Rotate 90° cell transforms; toggle live animated tile playback and grid visibility; resize map grids cleanly.',
        'Legacy Migration & Engine Interop: Legacy timeline Tilemap layers remain readable and migrate automatically into the unified Tilemap model; export PNG maps, PXLB JSON, Tiled .tmj/.tsx maps, or the bundled Game-Ready Asset Package (.zip).',
      ],
      steps: [
        'Switch the Top Bar Editor Mode Switcher to Tileset to import or slice a tilesheet (adjusting tile size, offset/spacing, color key, collision shapes, 4-edge terrain rules, and animations).',
        'Switch to Tilemap in the Top Bar Editor Mode Switcher to lay down bricks, water, and autotiled 4-edge terrain across chunked layers with Flip H/V and Rotate 90° transforms.',
        'Use Rect, Bucket Fill, and Select/Move to edit large regions rapidly, then preview animated tiles live in the viewport.',
        'Open Export Studio → Backup / Project (or Tilemap export actions) to download PNG, Tiled .tmj/.tsx, or a complete Game-Ready ZIP package.',
      ],
      tip: 'Assign consistent North/East/South/West edge masks in Tileset Workspace so the 4-edge Terrain Brush automatically stitches borders and corners while painting.',
    },
  ],
  palette: [
    {
      heading: 'Indexed8 vs RGBA8 Color Modes & Live Recoloring',
      location: 'New Document Popover · Additional tools → Project Properties',
      body: 'Choose between authentic 256-color indexed sprites with instant global palette swaps and unrestricted 32-bit RGBA + alpha painting.',
      items: [
        'Indexed8 Mode (Up to 255 Colors + Transparent Index 0): Stores palette slot indices per pixel. Editing a swatch in the palette immediately recolors every pixel using that slot across the artwork.',
        'RGBA8 Mode: Stores full 32-bit RGBA color values per pixel with unlimited colors and gradients; ideal for freeform illustration or post-processing.',
        'Non-Destructive Conversion: Convert an existing project between Indexed8 and RGBA8 anytime inside Project Properties.',
      ],
      steps: [
        'Choose Indexed8 or RGBA8 in the New Document popover (or switch later via Additional tools → Project Properties).',
        'In Indexed8 mode, select a swatch, edit its color in the Color Picker, and watch every frame using that palette slot update simultaneously—ideal for alternate character skins or team colors.',
      ],
      tip: 'If a palette is full (max 256 colors in Indexed8), convert to RGBA8 in Project Properties or run Palette Reduction before importing more swatches.',
    },
    {
      heading: 'Color Pickers, Swatch Fill Drag & Shading Ramps',
      location: 'Top Bar Swatches (Color Picker Popover) · Docked Palette Panel',
      body: 'Sample, blend, and shade pixel art efficiently with multiple color models, drag-to-fill swatches, and automatic highlight/shadow ramps.',
      items: [
        'Color Picker Views: Switch between Color Wheel, HSV sliders, HSL sliders, RGB sliders, exact Hex entry, Recent Color History, and closest Palette Match indicator.',
        'Drag-to-Fill Swatch: Drag either the Active or Previous color swatch from the Top Bar (or palette swatches) straight onto the canvas to flood-fill the target region.',
        'Shading Modes & Ramp Generator: Open the Shading section in the Palette Panel to switch drawing tools between Off, Lighten, and Darken along your active ramp, or generate smooth Inside/Outside RGB/HSV gradients between any two colors.',
        'Packed vs Anywhere Placement & Palette Lock: Arrange swatches tightly in Packed grid view or organize semantic clusters anywhere in a fixed-column grid, then Lock the palette to prevent accidental edits.',
      ],
      steps: [
        'Pick a shadow color and highlight color in the Palette Panel, then run Gradient Generator (HSV mode works great for natural hue-shifting ramps).',
        'Switch Shading Mode to Darken on the Brush tool to glaze shadows along your defined ramp without manually re-picking swatches every stroke.',
        'Switch Palette layout to Anywhere when grouping ramps per character/material (Skin, Armor, Foliage) and toggle Palette Lock once finalized.',
      ],
      tip: 'In Color Picker or Additional tools → Color Helper, generate hue-shifted tints/shades instead of pure white/black mixes to keep pixel art vibrant.',
    },
    {
      heading: 'Lospec Import, Palette Extraction, Sorting & Reduction',
      location: 'Palette Panel Menu · New Document Preset · Export/Import Actions',
      body: 'Bring in community palettes by slug, harvest colors from existing images or layers, and trim color counts with automated clustering.',
      items: [
        'Lospec Direct Fetch: Enter any Lospec palette slug in the Palette Panel or New Document dialog to download and load the exact hex ramp.',
        'Import & Extraction: Import palettes from .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, PNG/JPG images, the current Artwork, or just your active Selection.',
        'Sort, Reduce & Clean: Sort swatches across 8 color attributes (Hue, Saturation, Brightness/Luminance, Red, Green, Blue, Alpha, Usage), run the Reduction slider to quantize large palettes cleanly, or Remove Unused colors, and export back to .hex, .gpl, .pal, or Palette PNG.',
      ],
      steps: [
        'Open the Palette Panel menu, choose Import from Lospec, and type a slug such as "endesga-32" or "resurrect-64".',
        'Or open an imported PNG reference, select Extraction → From Selection, then run Remove Unused and Sort by Hue + Luminance to build a tidy ramp.',
      ],
      tip: 'Combine Color Remap (under Additional tools) with an imported Lospec palette to automatically re-color a full RGBA sprite to match a target retro palette.',
    },
  ],
  export: [
    {
      heading: 'Still Images & Sprite Sheets (With Game-Engine Metadata)',
      location: 'Top Bar → Export Studio (Image & Sprite Sheet tabs)',
      body: 'Render crisp nearest-neighbor pixel exports at exact integer scales alongside structured sprite sheets ready for PXLB, Aseprite, Unity, or Godot.',
      items: [
        'Image Tab: Export PNG, Indexed PLTE PNG (true color-indexed PNG when in Indexed mode), BMP, or JPEG at 1×–16× scale. Filter by Trim transparent borders, Selection-Only bounds, Export Active Layer Only PNG, Export All Frames as ZIP, or apply a custom Watermark.',
        'Sprite Sheet Tab: Choose Horizontal strip, Vertical strip, fixed Grid matrix, or tight Packed atlas with outer padding, inner spacing, 1×–8× scale, and JSON metadata formatted for PXLB, Aseprite, Unity, or Godot.',
        'Sprite Sheet Import Slicer: Import an external sprite sheet PNG with configurable 4–256px tile/cell dimensions to slice frames cleanly into a new PXLB animation.',
      ],
      steps: [
        'Open Export Studio → Image to export a crisp 4× or 8× showcase PNG, enabling Trim if you want tight bounds around the sprite.',
        'Switch to the Sprite Sheet tab, choose Packed or Grid layout with 1–2px padding to prevent texture bleeding, select Unity or Godot JSON format, and download both PNG + JSON.',
      ],
      tip: 'Use Indexed PLTE PNG when targeting strict retro hardware pipelines or ultra-compact files that preserve exact palette slots.',
    },
    {
      heading: 'Animations, Tag Ranges & Timelapse (.pxtl) Recording',
      location: 'Export Studio (Animation & Timelapse tabs) · Settings → Storage & Backups',
      body: 'Share looping animated sprites or speedpaint process videos recorded automatically at the brushstroke level.',
      items: [
        'Animation Tab: Export looping GIF (GIF89a), lossless 32-bit APNG, or lossless MOV video at 1×–8× scale; limit output to a specific frame range or Frame Tag and override playback direction (Forward, Reverse, Ping-Pong).',
        'Timelapse Recording (.pxtl): Records editing strokes continuously in the background when enabled in Settings → Storage & Backups.',
        'Timelapse Export: Render recorded .pxtl sessions to 24fps MOV, APNG, or GIF with configurable playback speed presets and integer scale, or export/import the raw .pxtl timelapse archive itself.',
      ],
      steps: [
        'Open Export Studio → Animation, choose GIF or APNG, select a Frame Tag (such as "Run") and 4× scale so social platforms display sharp pixels without blurry compression.',
        'Open the Timelapse tab after finishing a piece, adjust the speed multiplier to fit a short loop, and export MOV/GIF alongside the raw .pxtl session file.',
      ],
      tip: 'APNG retains full 8-bit alpha translucency without GIF’s 1-bit transparency jaggedness or 256-color cap per frame.',
    },
    {
      heading: 'Game-Ready ZIP, Project Files, Interop & Auto-Backup / Google Drive',
      location: 'Export Studio → Backup / Project tab · Top Bar Save · Gallery · Settings → Storage & Backups',
      body: 'Ship structured engine-ready ZIP bundles, exchange layered project formats across desktop editors, and protect your work with automated local and Google Drive recovery.',
      items: [
        'Game-Ready Asset Package (.zip): One-click export bundling export.json manifest, composited spritesheet PNG + JSON, palette .hex, tileset PNG sheets + Tiled .tsx, Tiled .tmj tilemaps, and 3D .glb models (when volumetric voxels exist) in clean relative folders.',
        'PXLB Project (.pxlb.json) & Gallery: Every Save stores to the in-browser Gallery (supporting Folders, Artwork Stats [i], 3-day Trash recovery, and URL deep links). Export .pxlb.json for full-fidelity portable snapshots preserving layers, cels, tags, tilemaps, and Six-Face 3D data.',
        'Pixel Art Interop: Import and export .px native binary projects, .aseprite / .ase animations (preserving layers, tags, palettes, and tilemap chunks), and layered .psd files.',
        'Auto-Backup & Google Drive Sync: Enable continuous Auto-Save and versioned IndexedDB Auto-Backups with one-click Restore in Settings → Storage & Backups, or connect Google Drive for cross-device sync with conflict resolution.',
      ],
      steps: [
        'Press Save in the Top Bar regularly to update your Gallery entry and trigger an automatic backup checkpoint.',
        'Open Export Studio → Backup / Project and click Download Game-Ready ZIP to package sprites, palettes, tilesets/tilemaps, and optional 3D .glb models in one archive.',
        'To collaborate with teammates using other pixel editors, export .aseprite, .psd, or .px alongside .pxlb.json, or enable Google Drive sync in Settings → Storage & Backups.',
      ],
      tip: 'Deleted projects remain in Gallery Trash for 3 days before permanent purge—open Trash in the Gallery to restore an accidentally deleted artwork.',
    },
  ],
  themes: [
    {
      heading: 'Built-In Presets, 12 Color Tokens & Custom Assets',
      location: 'Settings → Appearance → Theme & Custom Icons & Font',
      body: 'Reskin every panel, bevel highlight, canvas backdrop, icon, and UI font inside PXLB Studio in real time.',
      items: [
        'Presets & Live 12-Token Editor: Pick PXLB Dark, PXLB Classic Gray, Dark Citrus, or switch to Custom to tune bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk, and focus with live preview.',
        'Custom PNG Icon Packs: Replace individual HUD/tool PNG icons using the searchable icon grid, upload PNG/ZIP packs, or inspect missing overrides without leaving Settings.',
        'Custom UI Font (.ttf): Load any TrueType (.ttf) UI font file directly (supports Custom/font/ as well as legacy Pixquare/themes/Custom/ directories inside theme archives).',
      ],
      steps: [
        'Open Settings → Appearance and select a starting preset (for example PXLB Dark), then tweak accent, viewport, and bevelHi tokens until pixel contrast feels comfortable.',
        'Scroll to Custom Icons & Font to upload a custom .ttf pixel UI font or drop in replacement PNG icons from your local folder.',
      ],
      tip: 'Keep strong contrast between panel, border, text, and muted tokens so thin timeline grid lines and active tool outlines remain readable.',
    },
    {
      heading: 'Community Themes Downloader & Full vs Colors-Only',
      location: 'Settings → Appearance → Community themes',
      body: 'Browse curated community themes offline or online, import third-party .zip theme packs, and swap styles safely.',
      items: [
        'Catalog & .zip Import: Filter Community Themes by search query, inspect included assets (Colors, Icons, Font) and dark/light scheme badges, or click Import .zip... to install local theme archives.',
        'Apply vs Colors Only: Click Apply to install the full bundle (colors + custom icons + UI font), or choose Colors Only to adopt the palette tokens while preserving your current icons and font.',
        'Manage Downloaded Packs: Switch cleanly between Downloaded themes or Remove packs you no longer use.',
      ],
      steps: [
        'In Settings → Appearance → Community themes, click Download on any pack in the Catalog tab.',
        'Switch to Downloaded and click Apply (for the complete look) or Colors only (if you prefer PXLB’s default icons).',
      ],
      tip: 'Testing a local theme zip? Click Import .zip... directly—invalid archives that lack theme.json or colors.json are rejected safely without breaking your active workspace.',
    },
    {
      heading: 'Packaging & Contributing Your Own Theme (.zip Bundle)',
      location: 'Settings → Appearance → Community themes → Package & contribute a theme',
      body: 'Bundle your active colors, optional custom icons, and optional .ttf UI font into a validated <id>-theme.zip ready for sharing or community submission.',
      items: [
        'Live Manifest Form & Validation: Enter Theme Name, kebab-case Theme ID Slug, Author, SemVer Version (e.g. 1.0.0), and Description; toggle whether to include loaded Custom Icons and UI Font.',
        'Automatic Preflight Limits: The packager verifies required metadata and ensures the generated archive stays within the 8 MiB bundle limit before export.',
        'Export, Local Save & Submission Channels: Download <id>-theme.zip, Save to Downloaded to test immediately in your local catalog, Copy theme.json manifest, or submit via support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Finalize your 12 color tokens and optional custom icons/font in Settings → Appearance.',
        'Expand "Package & contribute a theme", fill in Theme Name, valid Theme ID slug, Author, and Version (such as 1.0.0), and verify the status indicator shows Ready.',
        'Click "Save to Downloaded" to preview your package live, then click "Download .zip bundle" to export <id>-theme.zip.',
      ],
      tip: 'If the bundle exceeds 8 MiB due to high-res icon PNGs or a multi-megabyte font, uncheck heavy optional assets or optimize icons to crisp 16×16 / 24×24 PNGs.',
    },
  ],
  shortcuts: [
    {
      heading: 'Default Tool, Edit & Navigation Key Bindings',
      location: 'Canvas · Keyboard Shortcuts Reference (?) · Settings → Shortcuts',
      body: 'All primary tools, editing commands, layer stack operations, and playback keys use consistent cross-platform bindings (Mod = Ctrl on Windows/Linux or ⌘ on macOS).',
      items: [
        'Tools: B (Brush), E (Eraser), L (Line), R (Shape), S (Selection), G (Bucket Fill), I (Eyedropper), M or V (Move), H (Hand / Pan). Hold Space anytime on the canvas for temporary Hand panning.',
        'Editing & Selection: Mod+Z (Undo), Mod+Y or Ctrl/⌘+Shift+Z (Redo), Mod+A (Select All), Mod+C (Copy), Mod+X (Cut), Mod+V (Paste), Mod+T (Free Transform), Delete/Backspace (Clear Selection).',
        'Brush & View: [ / ] (Decrease / Increase Brush Size), Q (Quick Action Menu), Tab (Toggle No-UI Mode), Mod+0 (Fit Canvas to View), ? (Open Keyboard Shortcuts Reference).',
        'Shape & Overlay Modifiers: Shift (Constrain 1:1 / 45°), Alt (Rotate in Shape tool), Enter (Commit Curve/Poly-Line/Transform), Escape (Cancel active overlay or modal).',
      ],
      steps: [
        'Press ? anytime on the canvas (or click Keyboard shortcuts in this guide) to view the live cheatsheet reflecting your exact custom bindings.',
        'Use Space + drag to glide around zoomed artwork and [ / ] to step brush size without ever moving your cursor off the pixel.',
      ],
      tip: 'Space holds temporary Pan—animation Play/Pause is bound to P by default, not Space.',
    },
    {
      heading: 'Layers & Timeline Playback Bindings',
      location: 'Timeline Panel · Settings → Shortcuts (Layers & Timeline categories)',
      body: 'Step through layers and frames cleanly with single-key timeline controls and Shift/Alt layer modifiers.',
      items: [
        'Layers: Shift+N (New Layer), Shift+D (Duplicate Layer), Shift+M (Merge Down), Shift+V (Toggle Visibility), Alt+↑ (Select Layer Up), Alt+↓ (Select Layer Down).',
        'Timeline Navigation & Playback: Comma , (Previous Frame), Period . (Next Frame), and P (Play / Pause animation).',
      ],
      steps: [
        'Hold Alt+ArrowUp / Alt+ArrowDown to move between line art and shading layers while watching active-layer flash feedback.',
        'Step frame-by-frame with , and . to inspect sprite arcs, then press P to verify real-time motion.',
      ],
      tip: 'When an active tool overlay (Free Transform, Bezier Curve, or Poly-Line) is open, Enter commits and Escape cancels before tool shortcuts trigger.',
    },
    {
      heading: 'Custom Rebinding & Conflict Handling',
      location: 'Settings → Shortcuts',
      body: 'Remap any of the 30 customizable commands to match your muscle memory or external macropad.',
      items: [
        'Interactive Key Capture: Click any action row in Settings → Shortcuts and press your desired key combination (single keys or Mod/Alt/Shift chords).',
        'Automatic Conflict Resolution: Assigning a key already in use cleanly clears the previous binding and highlights the reassignment so two tools never fight over one key.',
        'Unbind & Reset: Clear an individual shortcut or reset an action back to its PXLB Studio default anytime.',
      ],
      steps: [
        'Open Settings → Shortcuts (or click Keyboard shortcuts at the top of this guide and switch to Settings → Shortcuts).',
        'Select the action you want to remap (for instance changing Playback Toggle or Eyedropper) and press the new key combo.',
        'Return to the canvas and press ? to confirm the updated binding appears in your live cheatsheet.',
      ],
      tip: 'Structural canvas keys (Space hold-to-pan, Shift constrain, Enter commit, Escape cancel, Delete clear) remain reserved so core modal and canvas navigation stays reliable.',
    },
  ],
  workflows3d: [
    {
      heading: 'Classic 2D Primary & Top Bar 2D / 3D Mode Switching',
      location: 'Top Bar Switcher (2D / 3D) · Sub-view Bar (2D Faces / 3D View) · Canvases Panel',
      body: 'PXLB Studio keeps Classic 2D sprite, tileset, and tilemap editing primary while providing an additive Six-Face Pixel-to-3D workspace inside the same ProjectDocument.',
      items: [
        'Feature Flag Gating: Top Bar 2D ↔ 3D switching and .glb export appear only when NEXT_PUBLIC_PXLB_3D_ENABLED is enabled and stay cleanly hidden in pure 2D builds.',
        'Non-Destructive 2D Entry: Switching to 3D prompts to copy your Classic 2D front view (up to 256px per axis) into the Front (+Z) volumetric face while keeping your 2D layers and volumetric model cleanly separated.',
        'Volume Dimensions & Net Minimap: Adjust Width × Height × Depth up to 256px and navigate the 6-face cross net (Front +Z, Back -Z, Right +X, Left -X, Top +Y, Bottom -Y) directly from the Canvases Panel.',
      ],
      steps: [
        'Draw your base front-facing pixel artwork cleanly in Classic 2D view.',
        'Click 3D in the Top Bar switcher and confirm copying the Front (+Z) view into Six-Face Volumetric mode.',
        'Switch between 2D Faces (to draw orthographic views) and 3D View (to inspect and orbit voxels) inside the 3D workspace bar.',
      ],
      tip: 'Leaving 3D or toggling back to 2D preserves your Six-Face volumetric data inside `.pxlb.json` without modifying Classic 2D compositing.',
    },
    {
      heading: 'Six Orthographic Faces, Provenance, Cross-View Onion Skin & Mirroring',
      location: 'Six-Face Switcher Strip · Volumetric Canvases Panel · Onion Skin Popover',
      body: 'Author true multi-view pixel proportions across six orthographic axes with provenance badges, opposite-face mirroring, and editor-only alignment overlays.',
      items: [
        'Provenance & Face Actions: Every face tracks Drawn, Auto-mirrored, or Empty provenance; toggle Visible per face, Mirror opposite face, Materialize an auto-mirrored view into editable pixels, or Clear a face cleanly.',
        'Cross-View Onion Skin & Alignment Guides: Project translucent silhouettes from adjacent or opposite faces (Off, Adjacent, Opposite, All presets) with adjustable Opacity and edge Alignment Guides—strictly editor aids that are never exported.',
        'Symmetry & Alpha Shell: Toggle Mirror missing opposite faces for automatic side/back completion and Preserve translucent to keep semi-transparent boundary voxels intact.',
      ],
      steps: [
        'Paint your front silhouette on Front (+Z), then select Right (+X) or Top (+Y) in the Six-Face Switcher Strip.',
        'Open Onion Skin options, choose the Adjacent or All preset, and align height and depth lines cleanly against projected ghost edges.',
        'Click Materialize on an auto-mirrored face whenever you want asymmetrical back or side details.',
      ],
      tip: 'Cross-View Onion Skin and Alignment Guides are display overlays only—they never contaminate reconstructed voxels or `.glb` exports.',
    },
    {
      heading: 'Reconstruction Algorithms, Explicit Sync & GLB 3D Export',
      location: 'Volumetric 3D Side Controls · 3D Viewport Bar · Export Studio → 3D Model (.glb)',
      body: 'Reconstruct greedy-meshed voxel models using Visual Hull or Carve & Fill with explicit sync status control, 360° viewport inspection, and binary .glb export.',
      items: [
        'Algorithms & Interior Fill: Choose Visual Hull (orthographic silhouette intersection) or Carve & Fill, combined with Hollow, Solid, or Shell (configurable thickness) interior fill modes.',
        'Color Priority Rules: Resolve multi-view color intersections using Nearest surface, Average visible, Priority axis, or Front priority.',
        'Explicit Reconstruct 3D Sync Contract: Watch the sync status indicator (Empty, In sync, 2D pending, 3D ahead, Diverged) and click Reconstruct 3D to rebuild voxel geometry cleanly from painted orthographic faces.',
        '3D Inspection & GLB Export (.glb): Orbit 360°, snap Right/Left/Bottom camera angles, Rotate 90°, toggle Axes/Model visibility, and export binary .glb models from Export Studio → 3D Model (.glb) or inside the Game-Ready ZIP package.',
      ],
      steps: [
        'Select Visual Hull or Carve & Fill, pick Hollow/Solid/Shell fill and a Color Priority rule in Volumetric 3D controls.',
        'Click Reconstruct 3D whenever the status badge shows 2D pending so the voxel mesh reflects your latest face edits.',
        'Inspect all sides using 360° orbit and Right/Left/Bottom angle buttons, then export .glb from Export Studio → 3D Model (.glb) (or Download Game-Ready ZIP) for Godot, Unity, or Blender.',
      ],
      tip: 'Paint at least one orthographic face and run Reconstruct 3D before exporting a .glb file so the exported mesh contains active voxels.',
    },
  ],
}
