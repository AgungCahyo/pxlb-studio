# PXLB Studio — Information Architecture Audit & Consolidation Proposal

**Milestone:** Studio-Wide Information Architecture Audit & Consolidation  
**Repository:** `studio-engine-pxlb` (`apps/studio-web`, `packages/document`, `packages/engine`)  
**Stages Covered:** Stage 1 (Complete UI Inventory), Stage 2 (Proposed Information Architecture & Boundaries), Stage 3 (Review Gate before Stage 4–9 Implementation)

---

## Executive Summary

PXLB Studio currently distributes **150+ distinct settings, modes, actions, and panel toggles** across a single monolithic `WorkspacePreferences` interface (`localStorage: pxlb.studio.prefs.v1`), a 3,049-line 6-tab `SettingsModal`, a persistent `ContextActionRail` mixed with canvas/export buttons, two competing Selection option bars, two competing 3D character part models, and a 3-deep nested disclosure chain inside the 3D Advanced drawer.

### Core Diagnosis
1. **Broken Configuration Boundaries:** `WorkspacePreferences` mixes global **Application** settings (language, theme, community themes, custom icons, shortcuts, Drive/backup defaults), profile-scoped **Workspace** layout (`2d` vs `3d` panels, dock order, grid/tile toggles), **Tool** parameters (`pixelPerfect`, `sliderQuickTool`, `sizeBookmarks`), and **Project**-level commands (`colorMode`, Flip Canvas H/V, Resize/Guides/FX launchers, Artwork Stats, Sync/Save Copy).
2. **Bloated & Misleading `SettingsModal`:** The `general` tab combines 3 incompatible scopes (`settings-section-app`, `settings-section-workspace`, `settings-section-project`), `features` duplicates panel visibility already owned by `WorkspacePanelsPopover` and `general`, and `canvas` places destructive cel flips (`Flip H/V`) alongside view toggles and project `colorMode`. Only the Keyboard tab is searchable.
3. **Control Duplication:** At least **9 control groups** appear in 2–4 places simultaneously (panel visibility in 3 places; Flip H/V in 3 places; Pixel Grid & Tiled Mode in 2 places; Pixel Perfect in 2 places; Storage Location / Google Drive in 3 places; Color Mode in 4 places; Selection type/combine/All/Invert in both `ContextActionRail` and `SelectionOptionsBar`; `excludePaperBackground` in both `ThreeBottomBar` and `CharacterReconstructionSection`; Animation Speed hidden inside `AdditionalToolsModal > modifiers` instead of `TimelinePanel`).
4. **3D & Character Mental Model Split:**
   - In 3D **Character** mode (`ThreeSidePanel`), users face **two separate part lists stacked vertically**: `CharacterReconstructionSection` (`threeDSettings.character.parts` region boxes) AND `three-roles-panel` (`threeDSettings.layerRoles` per-layer roles).
   - `ThreeSidePanel` stacks **3 disclosure levels** (`Advanced` bottom button → `three-advanced-drawer` → `three-bevel-advanced-toggle` → `three-bevel-custom-svg`).
   - Internal engine terminology (`generator`, `surfaceMode: vertex|texture`, `backFaceMode`, `zOffset`, `samplingMode`) surfaces as primary labels instead of user-intent grouping (**Shape**, **Geometry**, **Appearance**, **Transform**, **Advanced**).

---

## 1. Phase 1 — Complete UI Inventory

> Legend: **Scope** = `Application` | `Workspace` | `Project` | `Tool` | `Object/Part` | `Session`  
> **Context** = `2D` | `3D` | `Shared`  
> **Frequency** = `Frequent` | `Occasional` | `Rare`

### 1.1 Navigation, Portal Pages & Document Lifecycle

| Name | Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| Landing Hero / Enter Studio / Docs & Legal Links | `StudioLandingPage` (`/`) | Application | Shared | Rare | `portalCopy`, routing | Keep at `/` (Portal) |
| Dashboard Project Grid / Search / Sort / Filter | `StudioDashboardPage`, `GalleryOverlay` | Application / Project | Shared | Frequent | IndexedDB + Drive sync | Keep in Dashboard & Gallery (`GalleryOverlay`) |
| Quick Start / Gallery / Trash Actions | `StudioDashboardPage`, `GalleryOverlay` | Project | Shared | Frequent | Storage adapter | Keep in Dashboard & Gallery |
| Storage Location Toggle (`Device` vs `Google Drive`) & Auth | `OnboardingModal`, `GalleryOverlay`, `SettingsModal > general` | Application | Shared | Occasional | `driveAuth`, `googleDriveSync` | **Primary:** `SettingsModal > Storage & Sync` + Onboarding; **Status/Quick Switch only** in Gallery header |
| Create Project Page (Title, Presets, W×H, Color Mode) | `CreateProjectPage` (`/new`) | Project | Shared | Frequent | `currentMaxCanvasEdge`, `colorMode` | Keep at `/new` |
| New Document Popover (Name, W, H, Color Mode) | `TopHudBar` (`new-document-popover`) | Project | Shared | Frequent | `NewDocumentDraft` | Keep in Top HUD (`New`) |
| Workspace Crash Recovery / Sync Conflict / Drive Conflict / Missing Project / Leave Guard | `WorkspaceModals` | Session / Project | Shared | Rare | Autosave, File System Handle, Drive | Keep as modal guards |
| Unsaved Save & Gallery Back | `TopHudBar` (`save-project`, `back`) | Project | Shared | Frequent | `App.tsx` persistence | Keep in Top HUD |
| View Mode Switcher (`2D` / `Split` / `3D`) | `TopHudBar` (`toggle-3d-view`) | Workspace | Shared | Frequent | `activeView`, `workspaceProfiles` | Keep in Top HUD |

### 1.2 Top HUD, Left Rail, Context Rail & 2D Viewport Overlays

| Name | Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| Tool Selector (Move, Brush, Eraser, Line, Shape, Selection, Fill, Eyedropper, Liquify, Hand) | `TopHudBar` (`toolbox`) | Tool | 2D | Frequent | `tool`, `keyboardShortcuts` | Keep in Top HUD Toolbox |
| Active / Previous Color Swatch & Picker Trigger | `TopHudBar` (`color-picker-toggle`, `active-color`) | Tool | 2D | Frequent | `ColorPickerModal`, `PalettePanel` | Keep in Top HUD + `ColorPickerModal` |
| Color Picker (Wheel/Rect/Sliders/Hex/Opacity/Palette) | `ColorPickerModal` | Tool | 2D | Frequent | `activeColor`, `brushOpacity` | Keep as modal/popover |
| More Tools Popover (21 flat mixed actions) | `TopHudBar` (`more-tools-popover`) | Mixed | 2D | Occasional | Canvas, FX, Panels, Cel ops | **Regroup into semantic sections**: **Adjustments & FX**, **Canvas & Guides**, **Tools & Panels**, **Layer/Cel Actions**; move Animation Modifiers access to Timeline too |
| Brush Size Slider & Bookmarks & Brush Size Board | `LeftSliderRail`, `SliderPopovers` | Tool | 2D | Frequent | `brushSize`, `sizeBookmarks` | Keep in Left Slider Rail |
| Brush Opacity Slider & Bookmarks | `LeftSliderRail`, `SliderPopovers` | Tool | 2D | Frequent | `brushOpacity`, `opacityBookmarks`, `showOpacity` | Keep in Left Slider Rail |
| Slider Quick Tool Hold-Button (`quick-eyedropper`) | `LeftSliderRail` | Tool | 2D | Frequent | `sliderQuickTool` | Keep in Left Rail; configure `sliderQuickTool` in `SettingsModal > Input & Tools` |
| Undo / Redo Buttons | `LeftSliderRail` (`showHistoryButtons`) | Project | Shared | Frequent | `EditorHistory` | Keep in Left Rail (visible by default; toggle in `SettingsModal > Workspace`) |
| Live Shape Drag Modifiers (Move / Rotate while drawing) | `LeftSliderRail` (`shape-live-modifiers`) | Tool | 2D | Frequent | `shapeDragActive` | Keep contextual in Left Rail during shape drag |
| Brush Mode (Square, Round, Dither, Spray, Spray Alpha, Jumble, Contour, Blur, Custom) | `ContextActionRail` (`tool=brush`) | Tool | 2D | Frequent | `brushMode` | Keep in `ContextActionRail` (2D Tool Inspector) |
| Brush Dither Pattern / Spray Mode & Intensity / Watercolor / Pixel Perfect / Auto AA / Stabilizer | `ContextActionRail` (`tool=brush`) | Tool | 2D | Frequent/Occasional | `prefs.pixelPerfect`, `stabilizer`, `strokeAutoAa` | Keep in `ContextActionRail`; **remove `pixelPerfect` duplicate from `SettingsModal > drawing`** (or mark as Tool default) |
| Eraser Shape (Square, Round, Spray, Spray Alpha, Density, Pixel Perfect) | `ContextActionRail` (`tool=eraser`) | Tool | 2D | Frequent | `brushMode`, `prefs.pixelPerfect` | Keep in `ContextActionRail` |
| Line Options (Perfect Angle, Curve Mode, Auto AA) | `ContextActionRail` (`tool=line`) | Tool | 2D | Frequent | `perfectAngle`, `lineCurveMode`, `strokeAutoAa` | Keep in `ContextActionRail` |
| Shape Options (Rect/Ellipse/Polygon Outline/Filled, Polygon Sides, Corner Radius, Constrain, Center Origin, Auto AA) | `ContextActionRail` (`tool=rect`) | Tool | 2D | Frequent | `shapeMode`, `polygonSides`, `polygonCornerRadius` | Keep in `ContextActionRail` |
| Liquify Mode (Push, Expand, Shrink) | `ContextActionRail` (`tool=liquify`) | Tool | 2D | Frequent | `liquifyMode` | Keep in `ContextActionRail` |
| Fill Options (Contiguous/Global, Solid/Linear/Radial Gradient, Tolerance, 4/8-way Diagonal, Sampling Layer, Gradient Dither) | `ContextActionRail` (`tool=fill`) | Tool | 2D | Frequent | `bucketOptions` | Keep in `ContextActionRail` |
| Move Quick Actions (Flip H, Flip V, Rotate 90°, Free Angle Cycle/Apply, Clear Cel) | `ContextActionRail` (`tool=move`) | Tool / Cel | 2D | Frequent | `selection`, `rotAngleDeg` | Keep in `ContextActionRail` (`tool=move`) & `More Tools > Layer Actions`; **remove Flip H/V from `SettingsModal`** |
| Selection Type / Combine / Select All / Invert / Copy / Clear | `ContextActionRail` (`tool=selection`) **AND** `SelectionOptionsBar` | Tool | 2D | Frequent | `selectionType`, `selectionMode`, `selection` | **Consolidate:** `SelectionOptionsBar` owns Wand options, Polygon Commit/Cancel, Transform toggle, Deselect, Marching Ants Opacity + Type/Mode; `ContextActionRail` shows compact contextual selection actions (Copy, Clear, Invert, Deselect) without repeating all 5 type + 5 combine buttons |
| Canvas View & Quick Export Strip (Pixel Grid, Tiled Mode, Fit View, Export PNG) | `ContextActionRail` (`.context-group-canvas`) | Workspace | 2D | Frequent | `showPixelGrid`, `tiledMode` | Keep accessible in 2D viewport bar/footer (`StatusBar` + `WorkspacePanelsPopover`) or clearly separated bottom group in `ContextActionRail`, **NOT mixed with tool properties**; remove Grid/Tile toggle duplication from `SettingsModal > canvas` (keep only `gridThreshold` numeric config in Workspace/Canvas prefs) |
| Bezier / Polyline / Polygon / Symmetry Handles & Transform Box Toolbar (Flip H/V, Rot CW/CCW, Apply/Cancel) | `CanvasViewportOverlays` | Tool | 2D | Frequent | Active draft geometry | Keep on canvas overlay |
| Zoom Readout & Presets (`50%–1600%`, Fit, Actual), Canvas Dimensions, Cursor `(x, y)` & Preview Hint | `StatusBarAndPopovers` | Workspace | 2D | Frequent | Viewport camera | Keep in bottom Status Bar |

### 1.3 Dockable & Floating Panels, Layers, Timeline & Tileset

| Name | Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| Workspace Panels & View Manager (Order, Collapse, Show/Hide Gesture/Palette/Timeline/Reference, Preview/Symmetry/Context toggles, Reset Profile Layout) | `TopHudBar` → `WorkspacePanelsPopover` | Workspace | Shared | Frequent | `workspaceProfiles['2d' \| '3d']` | **Single Source of Truth** for Panel Visibility, Ordering, Collapse, View HUD toggles, and Profile Reset (replaces `SettingsModal > features` duplication) |
| Gesture Pad (Pan / Zoom / Undo / Redo touch pad) | `FloatingPanels > GesturePadPanel` | Workspace | 2D | Frequent | `bottomDockOrder`, `gestureDockWidth/Height` | Keep as dockable/floating panel |
| Palette Panel (Swatches, Sort Chroma, Packed/Anywhere Placement, 2D Grid Cols, Multi-Swatch Ramp/Delete, Import/Export `.gpl/.pal/.png`) | `FloatingPanels > PalettePanel` + Placement Modal | Project / Workspace | 2D | Frequent | `documentModel.palette`, `paletteDockWidth/Height` | Keep in Palette Panel |
| Layers Tree (Groups, Reorder, Visibility, Lock, Alpha Lock, Opacity, Blend Mode, Reference, New Layer/Group/Ref) | `TimelinePanel` + `LayerDialogs` (`LayerPropertiesModal`, `LayerContextMenuPopover`) | Project | Shared | Frequent | `documentModel.layers` | Keep in Timeline/Layers Panel & Layer Dialogs |
| Animation Timeline (Frame Grid, Add/Duplicate/Delete Frame, Play/Pause, Loop Mode, FPS, Onion Skin Quick Toggle, Tags, Cel Duration) | `TimelinePanel` + `LayerDialogs` (`FrameContextMenuPopover`, `FrameTagPopover`, `CelContextMenuPopover`) | Project / Workspace | Shared | Frequent | `frames`, `fps`, `tags`, `onionSkin` | Keep in Timeline Panel; add **Onion Skin Settings popover/link** & **Animation Speed (Modifiers)** entry directly in Timeline |
| Preview Window (Play, Mini Zoom, Fit, Center Sync, Pop-out) | `FloatingPanels > PreviewWindow` | Workspace | 2D | Occasional | Viewport, frames | Keep as floating panel |
| Reference Board (Load Image, Opacity, Flip, Zoom, Pan, Color Pick Sampling) | `FloatingPanels > ReferenceBoard` | Project / Workspace | 2D | Occasional | Reference asset | Keep as floating panel |
| Symmetry Panel (Off/H/V/4-way/Radial, Segments, Lock Axis, Center, Opacity) | `FloatingPanels > SymmetryPanel` | Project | 2D | Occasional | Canvas symmetry state | Keep as floating panel |
| Tileset Panel (Tile Paint/Erase/Replace/Select, Grid W×H, Auto-Tiling/Flip/Rotate, Import/Export Sheet, Merge, Conflicts) | `TilesetPanel` | Project | 2D | Occasional | Tileset layer data | Keep in Tileset Panel |
| Handy Joystick (Floating Radial Quick Actions + 4-Slot Config Trigger) | `HandyJoystick` | Workspace | Shared | Occasional | `joystickSlots`, `joystickResetAfter`, `joystickPosition` | Keep floating; configure slots in `SettingsModal > Input & Gestures` |
| Quick Action Menu (Apple Pencil Squeeze Radial: Tools vs Palette) | `QuickActionMenu` | Tool | 2D | Occasional | `pencilSqueezeMode` | Keep radial menu; configure in `SettingsModal > Input & Gestures` |
| Resize Canvas Dialog (W, H, Anchor 3×3, Interpolation/Scale Content) | `CanvasToolsDialogs > CanvasResizeDialog` | Project | Shared | Occasional | `documentModel` | Launch from `TopHudBar > More Tools > Canvas & Guides` and `StatusBar` canvas size badge (clickable!) |
| Guides & Grids Dialog (Grid Snap, Pixel Grid Spacing/Color, Custom Guide Lines) | `CanvasToolsDialogs > GuideLinesGridsDialog` | Project | 2D | Occasional | `documentModel.guides` / editor | Launch from `TopHudBar > More Tools > Canvas & Guides` (and StatusBar) |
| Tool Presets Popover (Brush & Shape/Object Presets Save/Apply/Delete) | `CanvasToolsDialogs > ToolPresetsPopover` | Application / Tool | 2D | Occasional | `localStorage` presets | Launch from `TopHudBar > More Tools` & `ContextActionRail` (Brush/Shape quick access) |

### 1.4 Additional Tools Modal (`AdditionalToolsModal`)

| Name | Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| Color Adjustment (Brightness/Contrast/Hue/Sat/Lightness/Invert/Grayscale, All Frames) | `AdditionalToolsModal` (`color-adjustment`) | Project / Cel | 2D | Occasional | Active cel / frames | Keep in `AdditionalToolsModal` (under Image Adjustments group) |
| Levels (Histogram + Shadows/Midtones/Highlights/Channel) | `AdditionalToolsModal` (`levels`) | Project / Cel | 2D | Occasional | Active cel | Keep in `AdditionalToolsModal` |
| Outline FX (Thickness, Inside/Outside, Corners, Color) | `AdditionalToolsModal` (`outline`) | Project / Cel | 2D | Occasional | Active cel | Keep in `AdditionalToolsModal` |
| Color Replace (From/To/Tolerance/All Frames) | `AdditionalToolsModal` (`color-replace`) | Project / Cel | 2D | Occasional | Palette / cel | Keep in `AdditionalToolsModal` |
| Text Tool (Font, Size, Weight, Align, Spacing, Preview Placement) | `AdditionalToolsModal` (`text`) + `TextPreviewOverlay` | Tool / Cel | 2D | Occasional | Font catalog | Keep in `AdditionalToolsModal` (and `More Tools`) |
| Auto Anti-Aliasing (Corners/Intensity) | `AdditionalToolsModal` (`anti-aliasing`) | Project / Cel | 2D | Rare | Edge pixels | Keep in `AdditionalToolsModal` |
| Color Helper (Color Harmonies & Swatch Append) | `AdditionalToolsModal` (`color-helper`) | Tool / Palette | 2D | Occasional | `paletteColors` | Keep in `AdditionalToolsModal` & link from `PalettePanel` |
| Color Remap (Palette Quantize / Remap Target Count) | `AdditionalToolsModal` (`color-remap`) | Project / Cel | 2D | Rare | `paletteColors` | Keep in `AdditionalToolsModal` |
| Post-Processing FX Pipeline (Stack Effects + Order/Enable) | `AdditionalToolsModal` (`post-processing`) | Project | 2D | Occasional | `postProcessing` stack | Keep in `AdditionalToolsModal`; **remove duplicate launcher from `SettingsModal`** |
| Animation Modifiers (Speed Multiplier + Bake Timing) | `AdditionalToolsModal` (`modifiers`) | Project / Animation | 2D | Occasional | `frameDurations` | Keep tab in `AdditionalToolsModal`, **and expose direct link inside `TimelinePanel` playback/FPS area** |

### 1.5 Settings Modal (`SettingsModal` — Current 6 Tabs)

| Name | Current Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| `uiLanguage` (14 languages + system) | `SettingsModal > general > settings-section-app` | Application | Shared | Rare | `localeContext` | `SettingsModal > Appearance` |
| `theme` (Dark/Light/System/Community), `customThemeColors` (12 tokens), Community Theme Browser & Zip Import | `SettingsModal > general > settings-section-app` | Application | Shared | Occasional | `themeColors`, `communityThemes` | `SettingsModal > Appearance` |
| `iconPack` (Built-in / Custom Zip / Per-icon Rasterizer for all `ICON_NAMES`) | `SettingsModal > general > settings-section-app` | Application | Shared | Rare | `iconPacks` | `SettingsModal > Appearance` (inside collapsible "Custom Assets: Icons & Fonts") |
| `uiFontMode` & Custom UI Font Upload | `SettingsModal > general > settings-section-app` | Application | Shared | Rare | `customFont` | `SettingsModal > Appearance` (inside collapsible "Custom Assets: Icons & Fonts") |
| `layerPanelPosition` (`bottom`/`left`/`right`), `layerOnlyPanel`, `expandedWidthTimeline`, `bottomDockOrder`, Presets, `bottomDockAlignment`, `bottomDockGap`, `timelineRowPlacement`, 6 Dock Width/Height Numerics | `SettingsModal > general > settings-section-workspace` | Workspace | Shared | Occasional | `workspaceProfiles['2d' \| '3d']`, `bottomDockLayout` | `SettingsModal > Workspace` (profile-badged `'2D'` / `'3D'`) |
| `showOpacity`, `showHistoryButtons`, `showToasts`, `indicesStartAtZero` | `SettingsModal > general > settings-section-project` *(MISPLACED!)* | Workspace (`showOpacity`, `showHistoryButtons`) / App (`showToasts`, `indicesStartAtZero`) | Shared | Occasional | `LeftSliderRail`, `TimelinePanel`, Toasts | Split properly: `showOpacity`, `showHistoryButtons` → `SettingsModal > Workspace`; `showToasts`, `indicesStartAtZero` → `SettingsModal > Interface & Behavior` |
| `autoSave`, `backupEnabled`, `backupIntervalMinutes`, `backupMaxCount`, `backupDestination` | `SettingsModal > general > settings-section-project` | Application | Shared | Occasional | `backups.ts` | `SettingsModal > Storage & Backups` |
| `timelapseEnabled` + Timelapse Recording Stats | `SettingsModal > general > settings-section-project` | Application / Project | 2D | Occasional | `timelapseStorage` | `SettingsModal > Storage & Backups` (Default Recording) + `ExportModal > Timelapse` |
| Artwork Stats Sub-panel (Time Spent, Strokes, Undos, Redos) | `SettingsModal > general > settings-section-project` (`statsOpen`) | Project | Shared | Rare | `artworkStats` | Move to **Project Info / Document Stats** trigger in Top HUD (`document-title` popover or `More Tools > Project Info`) + accessible read-only card in `SettingsModal > Storage & Backups` only if current doc open — **not** buried in global `general` |
| `storageLocation` (`device` vs `google-drive`), Drive Auth/Sync Now/Switch Account, IndexedDB Backend Info, `Sync Project File`, `Save Copy` | `SettingsModal > general > settings-section-project` | Application (`storageLocation`, Drive auth) / Project File (`Sync File`, `Save Copy`) | Shared | Occasional | `driveAuth`, File System API | Auth/Default Storage/Backups → `SettingsModal > Storage & Backups`; Project File Sync / Save Copy → `TopHudBar` Save menu / `ExportModal > Backup & File` |
| `showPixelGrid`, `tiledMode` | `SettingsModal > canvas` **AND** `ContextActionRail` | Workspace | 2D | Frequent | Viewport rendering | **Remove from `SettingsModal`**, keep single-click toggles in `ContextActionRail` / `WorkspacePanelsPopover` (or only keep `gridThreshold` numeric threshold in `SettingsModal > Workspace`) |
| `gridThreshold` (min zoom px threshold) | `SettingsModal > canvas` | Workspace | 2D | Rare | `showPixelGrid` | `SettingsModal > Workspace` (Grid & Canvas View) |
| `quickPinchFit`, `canvasRotationEnabled` | `SettingsModal > canvas` | Application / Input | 2D | Rare | Touch viewport | `SettingsModal > Input & Gestures` |
| `Flip Canvas H / V` | `SettingsModal > canvas` **AND** `TopHudBar > moreTools` **AND** `ContextActionRail (move)` | Cel Operation | 2D | Occasional | `onFlipCanvas` | **REMOVE from `SettingsModal`** (destructive canvas op does not belong in Preferences!) |
| `Resize Canvas`, `Guides & Grids`, `FX Pipeline` Buttons | `SettingsModal > canvas` **AND** `TopHudBar > moreTools` | Project | 2D | Occasional | Dialog launchers | **REMOVE from `SettingsModal`** (live in `TopHudBar > More Tools` & `StatusBar`) |
| `colorMode` (`indexed8` vs `rgba8`) + Quantize Warning | `SettingsModal > canvas` | Project | Shared | Rare | `documentModel.colorMode` | Move to **Project Properties** (accessible from `More Tools > Project Properties` / `document-title` click) + keep clear Project-scoped badge if linked from Canvas/Project dialog |
| `Reset Workspace Layout` | `SettingsModal > canvas` **AND** `WorkspacePanelsPopover` | Workspace | Shared | Rare | `workspaceProfiles` | Keep in `WorkspacePanelsPopover` + `SettingsModal > Workspace` (remove from `canvas` tab) |
| `pixelPerfect` | `SettingsModal > drawing` **AND** `ContextActionRail` (`brush`/`eraser`) | Tool | 2D | Frequent | Brush/Eraser stroke | Keep live toggle in `ContextActionRail`; remove duplicate checkbox from `SettingsModal > drawing` (or label clearly if default) |
| `returnAfterEyedropper`, `sliderQuickTool`, `quickShapeHoldLine` | `SettingsModal > drawing` | Tool Behavior | 2D | Occasional | `LeftSliderRail`, Eyedropper, Line/Shape | `SettingsModal > Tools & Input` |
| `threeFingerSlide`, `swipeNavigateFrames`, `longPressEyedropper`, `pencilSqueezeMode`, `pencilDoubleTapAction` | `SettingsModal > drawing` | Application / Hardware Input | 2D | Rare | Touch & Apple Pencil | `SettingsModal > Input & Gestures` |
| `pressureSizeEnabled`, `pressureDitherEnabled`, `pressureCurve`, `pressureCurveGamma` | `SettingsModal > drawing` | Application / Stylus Input | 2D | Occasional | Pen pressure | `SettingsModal > Input & Gestures` |
| `pasteAtOriginalCoord`, `Clear Saved Clipboard` | `SettingsModal > drawing` | Tool / Session | 2D | Rare | Clipboard | `SettingsModal > Tools & Input` (Paste behavior); Clear Clipboard also near Edit/Paste |
| `onionSkin` (`enabled`, `backward`, `forward`, `opacity`, `backwardColor`, `forwardColor`, `loopWrap`) | `SettingsModal > animation` + `TimelinePanel` toggle | Workspace / Animation View | 2D | Occasional | `TimelinePanel` | **SettingsModal:** `Workspace > Animation View` (or Onion Skin Defaults) **AND** direct **Onion Skin Popover** on `TimelinePanel`! |
| `leftHanded`, `layerFlashEnabled` | `SettingsModal > features` | Application / Workspace | Shared | Rare | Root shell `.left-handed`, Layer flash | `leftHanded` → `SettingsModal > Appearance & Accessibility`; `layerFlashEnabled` → `SettingsModal > Workspace` |
| Panel Visibility (`gestureOpen`, `paletteOpen`, `layersOpen`, `previewOpen`, `symmetryOpen`, `referenceOpen`, `contextOpen`) | `SettingsModal > features` **AND** `WorkspacePanelsPopover` **AND** `general > workspace` | Workspace | Shared | Frequent | `workspaceProfiles` | **REMOVE from `SettingsModal > features`!** Owned by `WorkspacePanelsPopover` (+ `SettingsModal > Workspace`) |
| `handyJoystickOpen`, `joystickSlots[0..3]`, `joystickResetAfter[0..3]`, `Reset Joystick` | `SettingsModal > features` **AND** `HandyJoystick` gear | Workspace / Input | Shared | Occasional | `HandyJoystick` | `SettingsModal > Input & Gestures` (Handy Joystick section; visibility toggle stays in `WorkspacePanelsPopover` / `More Tools`) |
| `keyboardShortcuts` (Search, Bind, Restore Default, Clear, Reset All, Defaults Modal) | `SettingsModal > keyboard` + `KeyboardShortcutsModal` | Application | Shared | Occasional | `SHORTCUT_DESCRIPTORS` | Keep dedicated `SettingsModal > Shortcuts` tab + standalone `KeyboardShortcutsModal` (`?`) |

### 1.6 Export Modal (`ExportModal`)

| Name | Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| PNG / WebP / JPEG Export (Scale, Format, Indexed, Trim, Selection Only, Watermark, Export Active Layer) | `ExportModal > png` | Export | 2D | Frequent | Selection, frame | Keep in `ExportModal > Image` |
| Sprite Sheet Export + Sheet Import Slice | `ExportModal > sheet` | Export / Import | 2D | Frequent | Frames, metadata | Keep in `ExportModal > Sprite Sheet` |
| Animated GIF / WebP / APNG Export (Scale, Format, Direction, Range, Watermark) | `ExportModal > gif` | Export | 2D | Frequent | Frames | Keep in `ExportModal > Animation` |
| Timelapse Video Export (.MOV/.MP4/.WebM, Speed, Scale, Clear Recording) | `ExportModal > timelapse` | Export | 2D | Occasional | `timelapseStorage` | Keep in `ExportModal > Timelapse` |
| 3D Model (.GLB) Export + Animated GLB Toggle + Local Copy of 3D Settings (`glbOpts`) | `ExportModal > 3d` | Export / Project 3D | 3D | Occasional | `threeDSettings` | Keep `.GLB` export & Animated toggle in `ExportModal > 3D (.GLB)`, **replace duplicated full settings copy with summary of current Project 3D Style/Finish + "Edit in 3D View" shortcut or synchronized export overrides clearly marked as Export-only** |
| Project Backup & Interchange (`.pxlb` JSON Export/Import, `.pxtl` Timelapse Package, `.px`, `.ase/.aseprite`, `.psd`) | `ExportModal > backup` | Project Interchange | Shared | Occasional | Export/Import engines | Keep in `ExportModal > Formats & Backup` |

### 1.7 3D Viewport, Bottom Dock, Object Inspector & Character Inspector

| Name | Location | Scope | Context | Frequency | Dependencies | Proposed location |
|---|---|---|---|---|---|---|
| Stage Stats (`W×H`, Triangle Count) | `ThreeCanvasViewport` top-left | Session | 3D | Frequent | Scene mesh | Keep in 3D Stage Overlay |
| Camera Angle Presets (`Hero`, `Front`, `Side`, `Back`, `Top`) | `ThreeCanvasViewport` top-left | Workspace | 3D | Frequent | Orbit camera | Keep in 3D Stage Overlay |
| Stage View Actions (`Reset View`, `Persp/Ortho`, `Auto-Rotate`, `Floor Grid`, `Export .GLB`, `Inspector Toggle`) | `ThreeCanvasViewport` top-right | Workspace / Export | 3D | Frequent | Three.js viewport | Keep in 3D Stage Overlay |
| Workflow Mode (`Object` vs `Character`) | `ThreeBottomBar` | Project (3D) | 3D | Frequent | `threeDSettings.workflow` | Keep in `ThreeBottomBar` & Inspector header |
| Base Form / 3D Style (`Extruded`, `Inflate`, `Lathe`, `Voxels`, `Layered`) | `ThreeBottomBar` | Project (3D) | 3D | Frequent | `threeDSettings.generator` | Keep in `ThreeBottomBar` + Inspector **Shape** section |
| Extrusion Depth Slider (`0.2×–6.0×`) | `ThreeBottomBar` | Project (3D) | 3D | Frequent | `threeDSettings.extrusionDepth` | Keep in `ThreeBottomBar` + Inspector **Geometry** section |
| Contextual Style Param (`Layer Spacing`, `Inflate Curve: Sphere/Pillow/Dome`, `Lathe Axis: Center/Mirror`) | `ThreeBottomBar` Row 1 | Project (3D) | 3D | Frequent | `effectiveGenerator` | Keep in `ThreeBottomBar` Row 1 + Inspector **Shape / Geometry** |
| Surface Finish Preset (`Matte`, `Satin`, `Gloss`, `Metallic`) | `ThreeBottomBar` Row 2 | Project (3D) | 3D | Frequent | `threeDSettings.finish` | Keep in `ThreeBottomBar` Row 2 + Inspector **Appearance** |
| Bevel Toggle (`Bevel`) & Hide Base Toggle (`Exclude Base`) | `ThreeBottomBar` Row 2 (`Hide Paper` also in `CharacterReconstructionSection`) | Project (3D) | 3D | Frequent | `bevel`, `excludePaperBackground` | Keep in `ThreeBottomBar`; **remove duplicate `three-char-hide-paper` or convert to contextual tip pointing to single toggle** |
| Frame Playback Inline (`Play/Pause`, `F cur/tot`) | `ThreeBottomBar` Row 2 | Session | 3D | Frequent | `frameCount > 1` | Keep in `ThreeBottomBar` |
| Parts / Advanced Inspector Triggers | `ThreeBottomBar` Row 2 (`three-roles-toggle`, `three-advanced-toggle`) | Workspace | 3D | Frequent | `ThreeSidePanel` | Replace ambiguous `Parts` + `Advanced` triggers with clear **Object / Parts** + **Inspector** controls mapped cleanly to `ThreeSidePanel` sections |
| Surface Mapping (`Vertex` vs `Texture`), `Roughness`, `Metalness`, `Wireframe` | `ThreeSidePanel > three-advanced-drawer` | Object / Workspace | 3D | Occasional | `surfaceMode`, `roughness`, `metalness`, `wireframe` | Consolidate into **Appearance** section (rename "Color Detail: Crisp Pixel Colors / Smooth Texture" instead of `Vertex`/`Texture` jargon!) |
| Bevel Mode (`Pixel`/`Smooth`), Levels (`Single`/`Double`/`Triple`/`Custom`), Profile, Width, Depth, Segments, Preview Quality | `ThreeSidePanel > three-bevel-controls` | Object (3D) | 3D | Occasional | `activeBevel` | Consolidate into **Edge Bevel** (`Geometry` section) with **single-level** "Custom Multi-Level & Curve" disclosure (`three-bevel-advanced-panel` promoted to peer level inside Inspector, NOT 3-deep) |
| Custom Bevel Presets, Per-Level Cards (Add/Remove/Width/Depth/Profile/Transition), Interactive SVG Curve Editor | `ThreeSidePanel > three-bevel-advanced-panel` | Object (3D) | 3D | Rare | `activeBevel.levels`, `customCurve` | Single-level collapsible section inside **Geometry > Edge Bevel** |
| Inflate Smoothness, Both Sides, Back Face (`Mirror`/`Solid Edge`), Lathe Segments, Lathe Axis X | `ThreeSidePanel > Advanced Generator` | Object (3D) | 3D | Rare | `effectiveGenerator` | Group into **Advanced Geometry** (`Advanced` collapsible section) with human labels ("Back Appearance: Mirrored Artwork / Solid Color") |
| Layer-Based 3D Roles (`inherit`/`part`/`surface-detail`/`exclude`, `generator`, `zOffset`, `depthScale`, `backSourceLayerId`, `mirrorX`, `targetLayerId`, `projectionSide`, `offsetX`, `offsetY`, `tiltDeg`) | `ThreeSidePanel > three-roles-panel` + `Advanced Transform` | Object / Part (3D) | 3D | Occasional | `layerRoles`, `allLayers` | **In Object mode:** **Layer Parts & Details** section; **In Character mode:** Unify presentation cleanly below/beside Auto-Detected Regions as explicit **"Layer Overrides (Advanced)"** disclosure rather than two competing primary part lists! Transform (`offsetX`, `offsetY`, `tiltDeg`) grouped into **Position & Transform** section on the selected part rather than stranded at bottom of `Advanced`. |
| Character Reconstruction (Analyze, Add Part, Style Preset `Toy Rounded/Toy Block/Voxel Hero`, 144×144 Clickable Map, Part Chips, Kind, Form, Depth Ratio, Protrude Z, Bounds X/Y/W/H, Side/Back Color, Back Layer Source, Enabled) | `CharacterReconstructionSection` | Character Part (3D) | 3D | Frequent / Occasional | `threeDSettings.character` | Reorganize Part Inspector into **single-level** sections: **Primary** (Analyze, Style Preset, Interactive Map, Part Selector, Part Type, Form, Depth, Protrusion), **Secondary/Collapsible** (**Position & Bounds** `X/Y/W/H`, **Side & Back Surface** colors + back layer + enabled), and **Advanced** (Manual Pixel Layer Overrides) |

---

## 2. Phase 2 — Established Configuration Boundaries

Every configuration key across PXLB Studio belongs to exactly **one** primary scope. Persistent backward compatibility with existing `localStorage` (`pxlb.studio.prefs.v1`) and `.pxlb` documents (`ProjectDocument`) is maintained through adapter/normalizer projections without breaking existing schemas.

### A. Application Settings (`ApplicationPreferences` — global across all projects)
*Persisted globally in browser storage (`pxlb.studio.prefs.v1` app slice); never embedded in `.pxlb` files.*
- **Appearance & Accessibility:** `uiLanguage`, `theme`, `customThemeColors`, `activeCommunityThemeId`, `iconPack`, `uiFontMode`, `leftHanded`, `showToasts`, `indicesStartAtZero`.
- **Keyboard Shortcuts:** `keyboardShortcuts` overrides + defaults reference.
- **Touch, Stylus & Hardware Input:** `quickPinchFit`, `canvasRotationEnabled`, `threeFingerSlide`, `swipeNavigateFrames`, `longPressEyedropper`, `pencilSqueezeMode`, `pencilDoubleTapAction`, `pressureSizeEnabled`, `pressureDitherEnabled`, `pressureCurve`, `pressureCurveGamma`, `joystickSlots`, `joystickResetAfter`.
- **Storage, Sync & Backup Defaults:** `storageLocation` (`'device' | 'google-drive'`), Google Drive connection state, `autoSave`, `backupEnabled`, `backupIntervalMinutes`, `backupMaxCount`, `backupDestination`, `timelapseEnabled` (default recording preference).
- **Clipboard & Tool Defaults:** `pasteAtOriginalCoord`, `returnAfterEyedropper`, `sliderQuickTool`, `quickShapeHoldLine`.

### B. Workspace Preferences (`WorkspacePreferences` — editing environment, profile-isolated `'2d'` / `'3d'`)
*Controls layout and viewport chrome; separated from artwork pixels/layers (`ProjectDocument`).*
- **Profile Layout (`workspaceProfiles['2d' | '3d']`):** `visiblePanels` (`gesture`, `palette`, `timeline`, `reference`), `collapsedPanels`, `previewOpen`, `contextOpen`, `layerPanelPosition`, `layerOnlyPanel`, `expandedWidthTimeline`, `sideDockWidth`, `bottomDockOrder`, `bottomDockAlignment`, `bottomDockGap`, `timelineRowPlacement`, `gestureDockWidth/Height`, `paletteDockWidth/Height`, `timelineDockWidth/Height`, `timelineDockHeightCustomized`.
- **HUD Chrome Toggles:** `showOpacity`, `showHistoryButtons`, `layerFlashEnabled`, `joystickPosition`, `handyJoystickOpen` (ephemeral/session).
- **Canvas & Animation View Aids:** `showPixelGrid`, `gridThreshold`, `tiledMode`, `onionSkin` (`enabled`, `backward`, `forward`, `opacity`, `backwardColor`, `forwardColor`, `loopWrap`). *(Note: `showPixelGrid` and `tiledMode` live in viewport/HUD chrome, NOT inside SettingsModal checkboxes; `gridThreshold` and `onionSkin` styling live in `Workspace` / `Timeline` popover).*

### C. Project Settings (`ProjectDocument` — saved in `.pxlb`)
*Describes the artwork itself; serialized cleanly inside `.pxlb`.*
- **Document Identity & Canvas:** `title`, `width`, `height`, `colorMode` (`'indexed8' | 'rgba8'`), `palette`, `palettePlacement`.
- **Canvas Guides & Grids:** Pixel grid spacing/color, reference guide lines.
- **Animation Timing:** `frames`, `fps`, `tags`, `animationSpeedMultiplier`.
- **Project Effects & 3D Configuration:** `postProcessing`, `threeD` (`Project3DSettings`), `artworkStats`, `tileset` metadata.

### D. Tool Properties (Contextual — active tool state & presets)
*Appears contextually in `LeftSliderRail`, `ContextActionRail`, `SelectionOptionsBar`, and `ToolPresetsPopover`.*
- **Stroke & Brush:** `tool`, `brushSize`, `brushOpacity`, `sizeBookmarks`, `opacityBookmarks`, `brushMode`, `ditherPattern`, `sprayMode`, `sprayIntensity`, `watercolorMode`, `pixelPerfect`, `strokeAutoAa`, `stabilizer`.
- **Line & Shape:** `shapeMode`, `polygonSides`, `polygonCornerRadius`, `shapePerfectRatio`, `shapeCenterOrigin`, `perfectAngle`, `lineCurveMode`.
- **Fill & Selection:** `bucketOptions` (`contiguous`, `fillMode`, `tolerance`, `diagonal`, `samplingMode`, `samplingLayerId`, `ditherPattern`), `selectionType`, `selectionMode`, `wandOptions`, `marchingAntsOpacity`.
- **Transform / Liquify / Text:** `liquifyMode`, `rotAngleDeg`, `TextToolParams`.

### E. Object and Character Properties (Contextual — 3D Viewport & Inspector)
*Bound to `documentModel.threeD` and the currently selected 3D object, layer role, or character part.*
- **3D Object (`workflow: 'object'`):** `generator`, `extrusionDepth`, `layerSpacing`, `inflateCurve`, `latheAxisX`, `bevel` & `BevelSettings`, `finish`, `roughness`, `metalness`, `surfaceMode`, `excludePaperBackground`, `inflateSmoothness`, `inflateBothSides`, `backFaceMode`, `latheSegments`, `layerRoles`.
- **Character Parts (`workflow: 'character'`):** `character.preset`, `character.parts[]` (`kind`, `form`, `depthRatio`, `protrudeZ`, `bounds`, `sideColor`, `backColor`, `backSourceLayerId`, `enabled`), plus optional per-layer overrides (`layerRoles`).

### Duplicate Control Elimination Plan
1. **Panel Visibility (`gesture`, `palette`, `timeline`, `reference`, `preview`, `symmetry`, `context`, `handyJoystick`):** Owned exclusively by `WorkspacePanelsPopover` (`workspace-panel-manager`) + `SettingsModal > Workspace` layout-only controls. **Remove** the duplicated checkboxes from `SettingsModal > features`.
2. **Canvas Flip H / V:** Owned by `ContextActionRail` (`tool=move`), `TopHudBar > More Tools > Layer Actions`, and Transform Bar. **Remove** from `SettingsModal`.
3. **Pixel Grid & Tiled Mode:** Owned by `ContextActionRail` / 2D quick-view controls. **Remove** duplicate checkboxes from `SettingsModal` (keep only `gridThreshold` numeric threshold in `SettingsModal > Workspace`).
4. **Resize Canvas / Guides & Grids / FX Pipeline buttons:** Owned by `TopHudBar > More Tools` (+ StatusBar canvas dimensions click). **Remove** modal launcher buttons from `SettingsModal`.
5. **Pixel Perfect:** Owned by `ContextActionRail` (`brush`, `eraser`) where the user is actively drawing. **Remove** duplicate checkbox from `SettingsModal` (or keep only in `ContextActionRail` with tooltip).
6. **Selection Options Dual Bar:** Unify so `SelectionOptionsBar` handles full selection tool configuration (`Type`, `Combine Mode`, `Wand`, `Polygon`, `Marching Ants`, `All / Invert / Transform / Deselect`) and `ContextActionRail` exposes only non-redundant contextual selection actions (`Copy`, `Clear`, `Flip H/V`, `Rotate 90`) when `selection !== null` or `tool === 'selection'`.
7. **3D `excludePaperBackground`:** Keep single primary toggle in `ThreeBottomBar` (`three-exclude-base-toggle`); in `CharacterReconstructionSection`, remove duplicate toggle button and show a non-redundant inline hint only when uniform base paper is detected and hidden state is off (clicking focuses or activates the single source toggle, or remove if redundant).
8. **3D Export Settings Snapshot:** In `ExportModal > 3D (.GLB)`, show a concise read-only/quick-override summary of Project 3D Style/Finish + `"Using current 3D Scene settings"` with optional export-only style override collapsed under `<details>` / disclosure instead of silently maintaining a second unlinked copy of `Project3DSettings`.

---

## 3. Phase 3 — Reorganized `SettingsModal` Architecture

Instead of 6 overloaded tabs (`general`, `canvas`, `drawing`, `animation`, `keyboard`, `features`) with 3 scopes stuffed into `general` and duplicated panel toggles in `features`, reorganize `SettingsModal` into **5 clean, scope-pure categories** with a **persistent Global Settings Search bar** across all categories!

### Proposed Category Navigation (Left Rail on Desktop / Compact Scrollable Tabs on Mobile)
1. **`Appearance`** *(Application Scope)*
   - **Language & Localization:** `uiLanguage` (14 languages + system)
   - **Theme & Colors:** `theme`, `customThemeColors` (12 tokens), Community Theme Library & Zip Import
   - **Custom Icons & Font** *(collapsed by default)*: `iconPack` (Built-in / Custom + per-icon rasterizer), `uiFontMode` (Custom UI Font upload)
   - **Interface Comfort:** `leftHanded` (Left-handed HUD flip), `showToasts`, `indicesStartAtZero` (0-based vs 1-based frame/palette numbers)
2. **`Workspace`** *(Workspace Profile Scope — badged `2D Layout` / `3D Layout`)*
   - **Panel Docking & Timeline Layout:** `layerPanelPosition`, `layerOnlyPanel`, `expandedWidthTimeline`, `layerFlashEnabled`
   - **Left Rail Chrome:** `showOpacity` slider visibility, `showHistoryButtons` undo/redo visibility
   - **Bottom Dock Arranger:** Presets, Panel Order & Visibility, Alignment, Gap, Width/Height dimensions, **Reset Active Profile Layout**
   - **Canvas & Animation View Aids:** `gridThreshold` (auto pixel grid zoom threshold), Onion Skin defaults (`backward`, `forward`, `opacity`, `backwardColor`, `forwardColor`, `loopWrap`) — *with note that live toggles live in the Viewport / Timeline*
3. **`Input & Tools`** *(Application Input & Tool Defaults)*
   - **Stylus & Pressure:** `pressureSizeEnabled`, `pressureDitherEnabled`, `pressureCurve`, `pressureCurveGamma`
   - **Touch & Apple Pencil Gestures:** `quickPinchFit`, `canvasRotationEnabled`, `threeFingerSlide`, `swipeNavigateFrames`, `longPressEyedropper`, `pencilSqueezeMode`, `pencilDoubleTapAction`
   - **Tool Behavior Defaults:** `sliderQuickTool`, `returnAfterEyedropper`, `quickShapeHoldLine`, `pasteAtOriginalCoord`, `Clear Saved Clipboard`
   - **Handy Joystick Mapping:** 4-Slot quick-action assigner, `resetAfter` toggles, `Reset Joystick Slots`
4. **`Shortcuts`** *(Application Scope)*
   - Dedicated searchable shortcut binder (`SHORTCUT_CATEGORY_ORDER`), Conflict/Restore/Clear actions, Reset All, Open Reference Sheet
5. **`Storage & Backups`** *(Application Sync & Backup Defaults)*
   - **Cloud & Local Storage Mode:** `storageLocation` (`This Device` vs `Google Drive`), Drive account connect/switch/sign-out/sync-now, IndexedDB engine status
   - **Autosave & Local Backups:** `autoSave`, `backupEnabled`, `backupIntervalMinutes`, `backupMaxCount`, `backupDestination`
   - **Timelapse Recording:** `timelapseEnabled` default toggle + local storage usage summary

### Global Search & UX Improvements inside `SettingsModal`
- **Global Search Input** at top of `SettingsModal`: Filters settings across **all 5 categories** simultaneously when non-empty, highlighting matching sections & category badges, with an explicit **empty state** (`"No settings match '{query}'"`) and one-click clear.
- **Clear Descriptions:** Non-obvious settings (`indicesStartAtZero`, `gridThreshold`, `pressureDitherEnabled`, `quickShapeHoldLine`, `pasteAtOriginalCoord`, `layerFlashEnabled`) get concise 1-line helper descriptions directly beneath the label.
- **Project-Specific Separation:** `colorMode` (`indexed8` vs `rgba8`), `Flip Canvas H/V`, `Resize Canvas`, `Guides & Grids`, `FX Pipeline`, and `Artwork Stats` are removed from `SettingsModal` and placed in **Project / Document context** (`TopHudBar > More Tools` & `Project Info / Properties` popover).

*(Backward Compatibility Note: Keep `SettingsTab` adapter mapping `'general' -> 'appearance'`, `'canvas' -> 'workspace'`, `'drawing' -> 'input'`, `'animation' -> 'workspace'`, `'features' -> 'workspace' | 'input'`, `'keyboard' -> 'shortcuts'`, and preserve existing `data-testid` attributes or alias cleanly where E2E/unit tests rely on them.)*

---

## 4. Phase 4 — Consolidated Contextual Inspectors

### 4.1 2D Contextual Inspection & Tool Access
1. **2D Tool Inspector (`ContextActionRail`):**
   - Strictly shows **Active Tool Properties** for the selected tool (`brush`, `eraser`, `line`, `rect`, `liquify`, `fill`, `move`, `selection`).
   - **Canvas View & Export strip (`.context-group-canvas`)**: Visually separated with clear divider/label (`View & Quick Export`) or moved out of the "Tool Options" semantic block so users never confuse active brush settings with `Pixel Grid` / `Tiled Mode` / `Fit View` / `Export`.
2. **Unified Selection Bar (`SelectionOptionsBar` + `ContextActionRail`):**
   - Keep `SelectionOptionsBar` as the rich **Selection Tool Inspector** (Shape: Box/Ellipse/Lasso/Polygon/Wand + Combine Mode + Wand Tolerance/Contiguous/Sampling + Polygon Commit/Cancel + All/Invert/Transform/Deselect + Marching Ants Opacity).
   - Remove the redundant duplicate 5-shape + 5-combine-mode buttons from `ContextActionRail` when `tool === 'selection'`, leaving only compact quick selection actions (`Copy`, `Clear`, `Select All`, `Invert`) when a selection exists or on narrow screens.
3. **Structured `More Tools` Menu (`TopHudBar > more-tools-popover`):**
   - Replace the undifferentiated 21-button grid with **4 clearly labeled visual groups**:
     - **Project & Canvas:** Project Properties (`Color Mode`, `Artwork Stats`), `Resize Canvas`, `Guides & Grids`, `Tileset Panel`
     - **Color & Adjustments:** `Color Adjustment`, `Levels`, `Color Replace`, `Color Helper`, `Color Remap`, `Text Tool`
     - **Effects & Finishing:** `Outline FX`, `Auto Anti-Aliasing`, `FX Pipeline` (Post-Processing), `Quick Outline`, `Quick Replace`
     - **Cel & Workspace Actions:** `Brush & Object Presets`, `Handy Joystick`, `Flip H`, `Flip V`, `Rotate 90°`, `Clear Cel`
   - Move **Animation Speed / Modifiers** launcher into `TimelinePanel`'s animation controls header (while keeping its tab inside `AdditionalToolsModal` so existing keyboard/tab flows remain intact).
4. **Timeline Animation Controls (`TimelinePanel`):**
   - Add direct **Onion Skin Settings** quick popover button right next to the Onion Skin toggle (backward/forward count, opacity, loop wrap), plus **Timing / Speed Modifiers** button near FPS.

### 4.2 3D Object Inspector (`ThreeBottomBar` + `ThreeSidePanel`)
Reorganize around **user intent** with **no 3-level nested drawers** (max 1 disclosure level inside sections):

- **`ThreeBottomBar` (Immediate Primary 3D Controls):**
  - Row 1: **Workflow** (`Object` / `Character`), **Shape Style** (`Extruded` / `Inflate` / `Lathe` / `Voxels` / `Layered`), **Depth**, + single contextual shape control (`Layer Spacing` / `Roundness Profile: Sphere, Pillow, Dome` / `Rotation Axis: Center, Mirror`).
  - Row 2: **Material Finish** (`Matte` / `Satin` / `Gloss` / `Metallic`), **Edge Bevel** toggle, **Hide Canvas Background** toggle, **Animation Playback** (if >1 frame), and single clear Inspector mode toggles (**Parts** when multi-layer + **Customize / Inspector**).

- **`ThreeSidePanel` (Object Mode — 5 Intent Sections using shared `InspectorSection` / `DisclosureGroup`):**
  1. **Shape & Parts (`Object Structure`)** — *shown when Parts active or multi-layer*:
     - Layer list with plain-language roles (`Auto / Inherit`, `Independent Part`, `Surface Detail`, `Hide from 3D`), plus selected layer **Part Shape Override** (`Match Object` / `Extruded` / `Inflate` / `Lathe` / `Voxels`), **Depth Scale**, **Front/Back Shift**, **Mirror Symmetry**, **Back Artwork Layer** (or **Attach to Part** + **Projection Side** for Surface Detail).
  2. **Geometry & Edges (`Edge Bevel`):**
     - Bevel Style (`Crisp Pixel` vs `Smooth`), Depth Levels (`Single`, `Double`, `Triple`, `Custom`), Edge Profile (`Chamfer`, `Rounded`, `Concave`, `Convex`, `Custom Curve`), Width, Depth, Smoothness Segments, Preview Quality (`Draft`, `Balanced`, `High`).
     - **Single-level disclosure** (`Custom Multi-Level & Curve`): Quick Edge Presets (`Crisp Pixel`, `Stepped Coin`, `Rounded Pill`, `Coved Frame`, `Triple Crown`), per-level Width/Depth/Profile/Transition cards, and interactive **Custom Bevel Curve** SVG editor — **only 1 disclosure click deep** inside `ThreeSidePanel`!
  3. **Appearance (`Material & Surface`):**
     - **Color Detail Mode** *(replaces `Vertex`/`Texture` jargon)*: `Crisp Pixel Colors` (`vertex`) vs `Smooth Surface Texture` (`texture`), **Roughness %**, **Metalness %**, and **Wireframe Overlay** toggle.
  4. **Position & Alignment (`Transform`):** *(available directly when editing a layer/part instead of hidden inside global Advanced!)*
     - Horizontal Offset (`X`), Vertical Offset (`Y`), Tilt Angle (`°`).
  5. **Advanced (`Shape & Back-Face Options`)** *(collapsed by default for `inflate` / `lathe`)*:
     - Inflate: Smoothness %, Inflate Both Sides, **Back-Side Fill** (`Mirrored Artwork` vs `Solid Edge Color`).
     - Lathe: Lathe Smoothness Segments (`6–48`), Custom Axis `X`.

### 4.3 Character Reconstruction Inspector (`CharacterReconstructionSection` + `ThreeSidePanel`)
Resolve the current split between `CharacterReconstructionSection` and `three-roles-panel`:
1. **Unified Workflow Presentation:**
   - Primary body of the Character Inspector focuses on **Character Reconstruction** (`Analyze Character`, `Add Part`, **Character Style** `Toy Rounded` / `Toy Block` / `Voxel Hero`, Interactive 144×144 Clickable Map, Active Part Chips).
   - **Do NOT stack a full competing `three-roles-panel` below it by default!** Instead, place optional **Pixel Layer Overrides** inside a collapsed **single-level** disclosure section (`Advanced > Layer Assignments & Auto-Detect`) at the bottom of the Character Inspector so users understand the primary model (Region-based Body Parts) without visual confusion.
2. **Selected Character Part Inspector (Intent-Grouped):**
   - **Primary (Always Visible):** Part Type (`Head`, `Eyes`, `Torso`, `Arms`, etc.), 3D Form (`Rounded` / `Block`), Thickness (`Depth Ratio`), Forward Protrusion (`Protrude Z`), Remove Part.
   - **Secondary (Collapsible `DisclosureGroup`: `Bounds & Alignment`):** Region Box `X`, `Y`, `W`, `H` numeric inputs + Part Offset/Tilt if layer-linked.
   - **Secondary (Collapsible `DisclosureGroup`: `Side & Back Surface`):** Side Color, Back Color, Back Source Layer, Include Part in 3D (`enabled`).

### 4.4 Shared Inspector Primitives to Introduce
Create lightweight reusable primitives under `apps/studio-web/src/editor/components/inspector/`:
- `InspectorSection`: Consistent section header, optional scope/count badge, clean vertical rhythm.
- `DisclosureGroup`: Single-level accessible `<button aria-expanded>` + body container (enforces max 1 nested disclosure level inside drawers).
- `PropertySliderRow`: Unified label + tabular value readout + range slider with pointer/keyboard commit callbacks.
- `SegmentedControl`: Accessible `role="group"` segmented switcher adhering to zero-pill rectangular bevel tokens.

---

## 5. Phase 5 — Progressive Disclosure Matrix

| Area | Primary (Always Visible) | Secondary (Expandable / Inspector Section) | Advanced (Collapsed Disclosure / Dedicated Sub-Section) |
|---|---|---|---|
| **2D Canvas & Drawing** | Top HUD Tools, Active Color, Left Rail Size & Opacity & Undo/Redo, Active Tool Core Options (`ContextActionRail`) | Pen Stabilizer, Spray Density, Polygon Sides/Radius, Dither Pattern, Selection Bar (`SelectionOptionsBar`), Guides/Symmetry/Palette Panels | Auto AA, Levels, Color Remap, Post-FX Pipeline, Custom Brush Presets, Stylus Pressure Gamma Curve, Handy Joystick Slot Config |
| **Animation & Timeline** | Frame Grid, Play/Pause, FPS, Add Frame, Onion Skin On/Off | Frame Tags, Cel Duration, Loop Mode (Forward/Reverse/PingPong), Onion Skin Popover | Animation Speed Multiplier & Timing Bake (`Modifiers`) |
| **3D Object** | Workflow (`Object`/`Character`), Style (`Extruded`/`Inflate`/`Lathe`/`Voxels`/`Layered`), Depth, Finish (`Matte`/`Satin`/`Gloss`/`Metallic`), Bevel & Hide Base toggles | **Geometry & Bevel** (Mode/Levels/Profile/Width/Depth/Segments), **Appearance** (Color Detail/Roughness/Metalness/Wireframe), **Layer Parts & Transform** | **Custom Multi-Level Bevel Curve SVG**, Inflate Smoothness / Back-Side Fill, Lathe Segments & Custom Axis |
| **3D Character** | Analyze Character, Style Preset (`Toy Rounded`/`Toy Block`/`Voxel Hero`), Clickable Map, Part Chips, Selected Part Kind/Form/Depth/Protrude | **Bounds & Alignment** (`X/Y/W/H`), **Side & Back Surface** (`Side Color`, `Back Color`, `Back Layer`, `Enabled`) | **Pixel Layer Overrides** (Auto-Detect Layers, per-layer Role/Generator/Offset/Tilt) |
| **Settings Modal** | 5 Scoped Categories + Global Search Bar + Core Controls (Language, Theme, Docking, Stylus, Cloud Mode, Shortcuts) | Custom Theme 12 Color Tokens, Dock Dimensions & Ordering, Backup Schedule, Handy Joystick 4 Slots | Custom Icon Pack Per-Icon Rasterizer, Custom UI Font Upload, Custom Pressure Gamma Curve |

---

## 6. Phase 6 — User Intent Discoverability Matrix

| # | User Question | Single Clear Answer (Where Users Find It) | Secondary Contextual Entry |
|---|---|---|---|
| 1 | *"Where do I change the canvas size?"* | **`Top HUD > More Tools (...) > Project & Canvas > Resize Canvas`** | Clicking the **`W × H` dimensions badge** in the bottom Status Bar |
| 2 | *"Where do I adjust tool brush opacity?"* | **Left Slider Rail > Opacity vertical slider** *(with numeric `%` bookmark popover)* | Color Picker Modal alpha slider (for color opacity) |
| 3 | *"Where do I adjust 3D object extrusion depth?"* | **3D Bottom Bar > Depth slider** (`0.2×–6.0×`) | 3D Inspector (`ThreeSidePanel`) > Geometry section |
| 4 | *"Where do I adjust 3D bevel curves?"* | **3D Inspector (`ThreeSidePanel`) > Edge Bevel > Custom Multi-Level & Curve** *(1 disclosure click)* | Triggered automatically when selecting `Custom` Bevel Profile or Level |
| 5 | *"Where do I change 3D character head depth?"* | **3D View (`Character` workflow) > Click `Head` on map or part chip > `Depth Ratio` slider** | — (single canonical location) |
| 6 | *"Where do I configure keyboard shortcuts?"* | **`Settings > Shortcuts`** *(searchable binder)* | Press `?` / Keyboard Reference Modal → "Customize Shortcuts" |
| 7 | *"Where do I dock or hide panels?"* | **`Top HUD > Workspace Panels` button** (show/hide, collapse, reorder, HUD toggles) | **`Settings > Workspace`** for docking side (`Bottom`/`Left`/`Right`) & panel sizes |
| 8 | *"Where do I change theme or language?"* | **`Settings > Appearance > Language & Theme`** | — (single canonical location) |
| 9 | *"Where do I configure export defaults?"* | **Last-used image/sheet/GIF/video options in `ExportModal`**, and **Storage / Auto-Backup / Timelapse recording defaults in `Settings > Storage & Backups`** | Export modal remembers format options per session; project 3D output reads directly from Project 3D Settings |

---

## 7. Controlled Implementation Roadmap (Stages 4–9)

| Stage | Scope of Work | Verification Gate |
|---|---|---|
| **Stage 4 — Configuration Boundaries** | Split typed projections (`ApplicationPreferences`, `WorkspacePreferences`, `ProjectSettings`, `ToolProperties`, `Object3DProperties`) in `workspaceDefaults.ts` while maintaining 100% migration/compatibility for `pxlb.studio.prefs.v1` and `.pxlb` documents. Add Project Properties dialog/popover for `colorMode` + `ArtworkStats` + `Sync/Save Copy`. | `npm run check` (boundaries + unit tests) |
| **Stage 5 — Reorganize `SettingsModal`** | Refactor `SettingsModal` to 5 clean categories (`Appearance`, `Workspace`, `Input & Tools`, `Shortcuts`, `Storage & Backups`), add Global Search + empty state + descriptions, remove duplicated `features`/canvas flip/modal-launcher clutter, update all 14 locale catalogs (`locale*.ts`). | `locale.test.ts` + Vitest + Settings E2E |
| **Stage 6 — Consolidate Contextual Inspectors** | Introduce `inspector/` shared primitives (`InspectorSection`, `DisclosureGroup`, `PropertySliderRow`, `SegmentedControl`). Refactor `ThreeBottomBar`, `ThreeSidePanel`, and `CharacterReconstructionSection` (eliminate 3-deep nesting and Character dual-list collision). Group `TopHudBar > more-tools-popover`, declutter `ContextActionRail` vs `SelectionOptionsBar`, add StatusBar resize trigger & Timeline onion/speed access. | Vitest + 3D / Selection / Tool E2E |
| **Stage 7 — Responsive Layout Verification** | Verify desktop (`1440×900`) and mobile (`390×844`) layouts, `>=44px` touch targets, drawer scrolling, and zero clipping across 2D, Split, and 3D views. | Visual / Playwright viewport checks |
| **Stage 8 — Full Regression Suite** | Run `npm run check`, `npm run build`, and Playwright E2E regression tests; update any stale selectors cleanly. | Zero errors / warnings |
| **Stage 9 — Final Documentation** | Record final implemented IA changelog & verify `.pxlb` / migration behavior. | Complete milestone delivery |

---

## 8. Implementation Changelog & Verification Summary

### Completed Changes
1. **Configuration Boundaries (`workspaceDefaults.ts`, `workspaceProfiles.test.ts`):**
   - Defined disjoint typed projections `ApplicationPreferences` and `WorkspaceEnvironmentPreferences` with `extractApplicationPreferences()` and `extractWorkspacePreferences()`, keeping environment settings decoupled from `.pxlb` documents while preserving full `pxlb.studio.prefs.v1` compatibility.
2. **Project Properties & Top HUD Grouping (`CanvasToolsDialogs.tsx`, `TopHudBar.tsx`, `StatusBarAndPopovers.tsx`, `SecondaryToolsModalStack.tsx`):**
   - Added `ProjectPropertiesDialog` (`project-properties-dialog`) consolidating canvas dimensions, Resize & Guides links, Color Mode conversion (`indexed8`/`rgba8` + quantization warning), Artwork Statistics (`artwork-stats-panel`), and Sync File / Save Copy actions.
   - Grouped `More Tools` (`more-tools-popover`) into 4 semantic sections (`Project & Canvas`, `Color & Adjustments`, `Effects & Finishing`, `Cel & Workspace Actions`).
   - Made bottom Status Bar `status-size` (`CANVAS W × H`) an interactive trigger opening Resize Canvas directly.
3. **Scoped `SettingsModal` & Global Search (`SettingsModal.tsx`):**
   - Consolidated 6 fragmented tabs into 5 scoped categories (`Appearance`, `Workspace`, `Input & Tools`, `Shortcuts`, `Storage & Backups`) with legacy tab normalization via `normalizeSettingsCategory()`.
   - Added cross-category live search (`settings-search`) with match counts, clear button, and localized empty state, plus concise descriptions (`settings.desc.*`) for non-obvious settings.
   - Removed duplicated view/project/module toggles (Pixel Grid, Tiled Mode, Color Mode, Artwork Stats link, module checkboxes) now owned by `WorkspacePanelsPopover` and `ProjectPropertiesDialog`.
   - Placed Custom Icons & Font inside a single-level collapsible `DisclosureGroup` (`settings-custom-assets-toggle`, freely collapsible in both Default and Custom modes) and fixed community theme catalog loading so React effect dependencies do not self-cancel on status transitions.
4. **Contextual Inspectors (`inspector/InspectorPrimitives.tsx`, `ContextActionRail.tsx`, `TimelinePanel.tsx`, `CharacterReconstructionSection.tsx`, `ThreeSidePanel.tsx`, `ExportModal.tsx`):**
   - Introduced shared `InspectorSection`, `DisclosureGroup`, `PropertySliderRow`, and `SegmentedControl` primitives enforcing zero-pill bevel styling and max 1 disclosure nesting level.
   - Removed duplicate selection shape/combine controls from `ContextActionRail` (keeping `SelectionOptionsBar` as owner while preserving quick `Select All` / `Invert` actions).
   - Added portal-rendered contextual Onion Skin settings popover (`timeline-onion-popover`) and Animation Speed & Timing button (`timeline-anim-speed-btn`) directly in `TimelinePanel`.
   - Unified `ThreeSidePanel` & `CharacterReconstructionSection`: replaced jargon (`Vertex`/`Texture` → `Color Detail: Crisp Pixels / Smooth Texture`), moved Character layer overrides into a collapsed 1-level `DisclosureGroup` (`three-char-layer-overrides-toggle`), co-located `Position & Alignment` inside inspected part cards, and replaced the duplicate Character `Hide Paper` button with a tip pointing to the `Hide Base` toggle.
   - Added live preview note (`export-3d-live-note`) and collapsed export-only overrides inside `DisclosureGroup` (`export-3d-overrides-toggle`) in `ExportModal` 3D tab.
5. **14-Language Localization & Responsive Touch Targets (`locales/delta*.ts`, `styles.css`):**
   - Added and translated 55 IA consolidation keys across all 14 locales (`en`, `nl`, `fr`, `de`, `id`, `it`, `ja`, `ko`, `pl`, `pt`, `zh-Hans`, `es`, `th`, `zh-Hant`) with full `{var}` interpolation parity.
   - Enforced `>= 44px` mobile (`<= 620px`) touch targets and zero horizontal overflow across Settings, More Tools, and 3D Side Panel.

### Verification Results
- **Typecheck, Boundaries & Unit Tests (`npm run check`):** Passed cleanly (`62` Vitest files, `441` tests including `locale.test.ts` and `workspaceProfiles.test.ts`).
- **Production Build (`npm run build`):** Passed cleanly.
- **Playwright E2E Suite:** Passed all updated existing specs (`editor.spec.ts` shell, layer docking, shortcuts, stats, joystick, auto-backup, 3D/Character tests; `language.spec.ts`; `interaction-polish.spec.ts`; `icon-pack.spec.ts`; `custom-font.spec.ts`; `community-themes.spec.ts`; `theme-colors.spec.ts`; `storage-location.spec.ts`; `bottom-dock-customization.spec.ts`; `timelapse-recording.spec.ts`; `color-picker.spec.ts`; `tool-panels.spec.ts`; `stabilizer-rail.spec.ts`; `production-workflow.spec.ts`; `animated-export.spec.ts`) plus the new `ia-consolidation.spec.ts` covering desktop and `390×844` mobile viewports.

