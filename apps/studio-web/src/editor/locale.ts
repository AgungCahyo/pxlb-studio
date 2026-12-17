import { EXTRA_EN, type ExtraMessageId } from './locales/extraKeys'
import { DELTA_EN, type DeltaMessageId } from './locales/deltaKeys'
import { PORTAL_EN, type PortalMessageId } from './locales/portalKeys'
import {
  TILEMAP_EN,
  type TilemapMessageId,
  GRID_EN,
  type GridMessageId,
  CLIPBOARD_EN,
  type ClipboardMessageId,
  SELECTION_PANEL_EN,
  type SelectionPanelMessageId,
  LINK_CEL_EN,
  type LinkCelMessageId,
  VIDEO_EXPORT_EN,
  type VideoExportMessageId,
  CONTEXT_MENU_EN,
  type ContextMenuMessageId,
} from './locales/enSubCatalogs'
import { TOOL_SYSTEM_EN, type ToolSystemMessageId } from './locales/toolSystemCatalogs'
import { PRO_CONTROL_EN, type ProControlMessageId } from './locales/proControlCatalogs'

export type { ExtraMessageId }
export type { DeltaMessageId }
export type { PortalMessageId }
export type { ToolSystemMessageId }
export type { ProControlMessageId }

export const STUDIO_LOCALES = [
  { id: 'en', nativeName: 'English', htmlLang: 'en' },
  { id: 'nl', nativeName: 'Nederlands', htmlLang: 'nl' },
  { id: 'fr', nativeName: 'Français', htmlLang: 'fr' },
  { id: 'de', nativeName: 'Deutsch', htmlLang: 'de' },
  { id: 'id', nativeName: 'Bahasa Indonesia', htmlLang: 'id' },
  { id: 'it', nativeName: 'Italiano', htmlLang: 'it' },
  { id: 'ja', nativeName: '日本語', htmlLang: 'ja' },
  { id: 'ko', nativeName: '한국어', htmlLang: 'ko' },
  { id: 'pl', nativeName: 'Polski', htmlLang: 'pl' },
  { id: 'pt', nativeName: 'Português', htmlLang: 'pt' },
  { id: 'zh-Hans', nativeName: '简体中文', htmlLang: 'zh-Hans' },
  { id: 'es', nativeName: 'Español', htmlLang: 'es' },
  { id: 'th', nativeName: 'ไทย', htmlLang: 'th' },
  { id: 'zh-Hant', nativeName: '繁體中文', htmlLang: 'zh-Hant' },
] as const

export type StudioLocale = (typeof STUDIO_LOCALES)[number]['id']

const EN = {
  'settings.title': 'Settings',
  'settings.close': 'Close settings',
  'settings.dialog': 'Workspace settings',
  'settings.tab.general': 'General',
  'settings.tab.canvas': 'Canvas',
  'settings.tab.drawing': 'Drawing',
  'settings.tab.animation': 'Animation',
  'settings.tab.keyboard': 'Keyboard',
  'settings.tab.features': 'Features',
  'settings.language': 'Language',
  'settings.language.system': 'System language',
  'settings.language.note': 'Uses this language for the studio. System follows the browser, then English.',
  'settings.theme': 'Theme',
  'settings.themeAria': 'Studio theme',
  'settings.theme.dark': 'PXLB Dark',
  'settings.theme.classic': 'PXLB Classic Gray',
  'settings.theme.citrus': 'Dark Citrus',
  'settings.theme.custom': 'Custom',
  'settings.theme.colorNote': 'Editing a color switches the theme to Custom. Built-in themes stay unchanged.',
  'settings.theme.resetColors': 'Reset custom colors',
  'theme.color.bg': 'Background',
  'theme.color.viewportBg': 'Viewport',
  'theme.color.panel': 'Panel',
  'theme.color.panelRaised': 'Raised panel',
  'theme.color.bevelHi': 'Highlight',
  'theme.color.bevelLo': 'Shadow',
  'theme.color.border': 'Border',
  'theme.color.text': 'Text',
  'theme.color.muted': 'Muted text',
  'theme.color.accent': 'Accent',
  'theme.color.accentInk': 'Accent ink',
  'theme.color.focusRing': 'Focus',
  'settings.iconPack': 'Icon pack',
  'settings.iconPack.default': 'Default',
  'settings.iconPack.custom': 'Custom',
  'settings.iconPack.importFiles': 'Import image files...',
  'settings.iconPack.importFolder': 'Import folder...',
  'settings.iconPack.importZip': 'Import .zip...',
  'settings.iconPack.exportZip': 'Export .zip',
  'settings.iconPack.searchPlaceholder': 'Filter icons...',
  'settings.iconPack.reset': 'Reset custom icons',
  'settings.iconPack.note': 'Pick PNG/image files named like icons (brush.png, gear.png) or replace any slot below.',
  'settings.iconPack.replace': 'Replace',
  'settings.iconPack.clear': 'Clear',
  'settings.uiFont': 'UI font',
  'settings.uiFont.default': 'Default',
  'settings.uiFont.custom': 'Custom',
  'settings.uiFont.importFile': 'Import .ttf...',
  'settings.uiFont.importFolder': 'Import folder...',
  'settings.uiFont.reset': 'Reset custom font',
  'settings.uiFont.note': 'Pick a .ttf font file or select a Custom/font folder.',
  'settings.layerPanel': 'Layer panel position',
  'settings.layerPanel.bottom': 'Bottom',
  'settings.layerPanel.left': 'Left',
  'settings.layerPanel.right': 'Right',
  'settings.layerOnlyPanel': 'Layer-only panel (hide frames, large thumbnails)',
  'settings.expandedWidthTimeline': 'Expanded width timeline',
  'settings.expandedWidthTimeline.bottomOnly': ' (Bottom dock only)',
  'settings.autoBackup': 'Auto-backup versions',
  'settings.backup.interval': 'Interval',
  'settings.backup.versions': 'Versions',
  'settings.backup.storage': 'Storage',
  'settings.backup.device': 'On this device',
  'settings.backup.icloud': 'iCloud',
  'settings.backup.icloudNote': 'This browser has no iCloud Drive. Versions stay in on-device storage.',
  'settings.autoSave': 'Auto-save to gallery',
  'settings.showToasts': 'Toast notifications',
  'settings.showOpacity': 'Stroke opacity slider',
  'settings.showHistory': 'Undo and redo buttons',
  'settings.indicesZero': 'Indices start at 0 (0-based frames & tiles)',
  'settings.timelapseRecording': 'Record automatic timelapse (.pxtl)',
  'settings.timelapseStorage': 'Timelapse storage',
  'settings.timelapseClear': 'Clear Timelapse Storage',
  'gallery.timelapseClear': 'Clear Timelapse Storage',
  'gallery.timelapseUsage': 'Timelapse storage',
  'gallery.timelapseNone': 'No timelapse frames recorded',
  'settings.stats': 'Artwork Stats',
  'settings.stats.open': 'Stats',
  'settings.stats.generalBack': 'General',
  'settings.stats.timeSpent': 'Time spent',
  'settings.stats.strokeCount': 'Stroke count',
  'settings.stats.undos': 'Undos',
  'settings.stats.redos': 'Redos',
  'settings.stats.note': 'Recorded automatically per artwork and saved inside native .px files and Gallery entries.',
  'settings.localStorage': 'Local Storage',
  'settings.storage.indexeddb': 'IndexedDB (Unlimited)',
  'settings.storage.fallback': 'Browser Fallback',
  'settings.syncFile': 'Sync Project File (.pxlb/.px)',
  'settings.saveCopy': 'Save Copy',
  'settings.canvas.pixelGrid': 'Pixel grid overlay',
  'settings.canvas.gridThreshold': 'Grid zoom threshold',
  'settings.canvas.tiledMode': 'Tiled mode (3×3 preview)',
  'settings.canvas.quickPinchFit': 'Quick pinch to fit canvas',
  'settings.canvas.rotation': 'Two-finger canvas rotation',
  'settings.canvas.flipH': 'Flip H',
  'settings.canvas.flipV': 'Flip V',
  'settings.canvas.resize': 'Resize Canvas',
  'settings.canvas.guidesGrids': 'Guides & Grids',
  'settings.canvas.fxPipeline': 'FX Pipeline',
  'settings.canvas.colorMode': 'Color Mode',
  'settings.canvas.indexed': 'Indexed (256-color palette)',
  'settings.canvas.rgba': 'RGBA (Full 32-bit True Color + Alpha)',
  'settings.canvas.resetLayout': 'Reset workspace layout',
  'settings.drawing.pixelPerfect': 'Pixel-perfect 1px brush',
  'settings.drawing.returnEyedropper': 'Return to previous tool after eyedropper',
  'settings.drawing.sliderQuickTool': 'Slider quick tool',
  'settings.drawing.threeFingerSlide': 'Three-finger slide',
  'settings.drawing.slideSizeOpacity': 'Size / Opacity',
  'settings.drawing.slideFrames': 'Navigate Frames',
  'settings.drawing.slideOff': 'Disabled',
  'settings.drawing.swipeFrames': 'Swipe to navigate frames',
  'settings.drawing.longPressEyedropper': 'Long-press quick eyedropper',
  'settings.drawing.quickShapeLine': 'Hold Quick Shape on Line tool (Poly-line chaining)',
  'settings.drawing.pencilSqueeze': 'Pencil squeeze action',
  'settings.drawing.squeezeTools': 'Tool customization',
  'settings.drawing.squeezePalette': 'Quick palette',
  'settings.drawing.pencilDoubleTap': 'Pencil double-tap',
  'settings.drawing.doubleTapEraser': 'Switch to Eraser',
  'settings.drawing.doubleTapEyedropper': 'Quick Eyedropper',
  'settings.drawing.doubleTapGrid': 'Toggle Pixel Grid',
  'settings.drawing.doubleTapUndo': 'Undo',
  'settings.drawing.pasteOriginal': 'Paste selection at original coordinates',
  'settings.drawing.pressureSize': 'Stylus pressure affects brush size',
  'settings.drawing.pressureDither': 'Pressure-driven dithering density',
  'settings.drawing.pressureCurve': 'Stylus pressure curve',
  'settings.drawing.curveLinear': 'Linear',
  'settings.drawing.curveSoft': 'Soft (Light Touch)',
  'settings.drawing.curveFirm': 'Firm (Heavy Touch)',
  'settings.drawing.curveCustom': 'Custom Gamma',
  'settings.drawing.clearClipboard': 'Clear Saved Clipboard',
  'settings.drawing.clipboardEmpty': 'Saved Clipboard Empty',
  'settings.anim.onionEnabled': 'Enable onion skinning',
  'settings.anim.backwardFrames': 'Backward frames',
  'settings.anim.forwardFrames': 'Forward frames',
  'settings.anim.opacity': 'Onion opacity (%)',
  'settings.anim.backwardTint': 'Backward tint',
  'settings.anim.forwardTint': 'Forward tint',
  'settings.anim.loopWrap': 'Loop-wrap onion skin around first/last frame',
  'settings.features.leftHanded': 'Left-hand mode',
  'settings.features.gesturePad': 'Gesture pad',
  'settings.features.palette': 'Palette',
  'settings.features.timelineLayers': 'Timeline and layers',
  'settings.features.preview': 'Preview',
  'settings.features.symmetry': 'Symmetry guides',
  'settings.features.reference': 'Reference images',
  'settings.features.contextMenu': 'Contextual menu',
  'settings.features.handyJoystick': 'Handy Joystick',
  'settings.features.slot': 'Slot',
  'settings.features.none': 'None',
  'settings.features.resetAfter': 'Reset after',
  'settings.features.resetJoystick': 'Reset joystick slots',
  'settings.features.layerFlash': 'Flash active layer on switch',
  'settings.keyboard.searchPlaceholder': 'Search actions or keys...',
  'settings.keyboard.defaults': 'Defaults (?)',
  'settings.keyboard.reset': 'Reset',
  'settings.keyboard.note': 'Click a binding and press any key combo to customize. Press Escape to cancel, or ? on canvas for the full default list.',
  'settings.keyboard.pressKey': 'Press key...',
  'settings.keyboard.defaultLabel': 'Default:',
  'hud.settings': 'Settings',
  'hud.newDocument': 'New document',
  'hud.save': 'Save project',
  'hud.export': 'Export studio',
  'hud.gallery': 'Open Project Gallery',
  'hud.back': 'Back',
  'hud.tools': 'Tools',
  'hud.additionalTools': 'Additional tools',
  'hud.showUi': 'Show UI',
  'hud.newDoc.name': 'Name',
  'hud.newDoc.width': 'Width',
  'hud.newDoc.height': 'Height',
  'hud.newDoc.color': 'Color',
  'hud.newDoc.indexed': 'Indexed (256)',
  'hud.newDoc.rgba': 'RGBA True Color',
  'hud.newDoc.create': 'Create',
  'hud.more.title': 'PXLB Tools',
  'hud.more.close': 'Close additional tools',
  'hud.more.colorAdjust': 'Color Adjust',
  'hud.more.levels': 'Levels',
  'hud.more.outlineFx': 'Outline FX',
  'hud.more.replaceColor': 'Replace Color',
  'hud.more.textTool': 'Text Tool',
  'hud.more.autoAa': 'Auto AA',
  'hud.more.colorHelper': 'Color Helper',
  'hud.more.colorRemap': 'Color Remap',
  'hud.more.postFx': 'Post-FX',
  'hud.more.modifiers': 'Modifiers',
  'hud.more.resizeCanvas': 'Resize Canvas',
  'hud.more.guidesGrids': 'Guides & Grids',
  'hud.more.presetsBrush': 'Presets / Brush',
  'hud.more.tilesetPanel': 'Tile Brush Palette',
  'hud.more.handyJoystick': 'Handy Joystick',
  'hud.more.quickOutline': 'Quick 1px Out',
  'hud.more.quickReplace': 'Quick Replace',
  'hud.more.flipH': 'Flip H',
  'hud.more.flipV': 'Flip V',
  'hud.more.rotate90': 'Rotate 90°',
  'hud.more.clearCel': 'Clear Cel',
  'tool.move': 'Move',
  'tool.brush': 'Brush',
  'tool.eraser': 'Eraser',
  'tool.line': 'Line',
  'tool.shape': 'Shape',
  'tool.selection': 'Selection',
  'tool.fill': 'Fill',
  'tool.eyedropper': 'Eyedropper',
  'tool.liquify': 'Liquify (Push/Expand/Shrink)',
  'tool.hand': 'Hand',
  'export.close': 'Close export studio',
  'export.tab.image': 'Image',
  'export.tab.sheet': 'Sprite Sheet',
  'export.tab.animation': 'Animation',
  'export.tab.project': 'Project .pxlb',
  'export.format': 'Format',
  'export.scale': 'Scale',
  'export.direction': 'Direction',
  'export.direction.forward': 'Forward',
  'export.direction.reverse': 'Reverse',
  'export.direction.pingPong': 'Ping-Pong',
  'export.frameRange': 'Frame Range',
  'export.watermark': 'Include “Made with PXLB” badge',
  'export.downloadGif': 'Download GIF',
  'export.downloadApng': 'Download APNG',
  'export.downloadMov': 'Download MOV',
  'export.tab.timelapse': 'Timelapse',
  'export.speedMultiplier': 'Speed multiplier',
  'export.downloadTimelapse': 'Export Timelapse Video',
  'gallery.canvas': 'Canvas',
  'gallery.title': 'Gallery',
  'gallery.trashTitle': 'Recently Deleted',
  'gallery.searchPlaceholder': 'Search artworks...',
  'gallery.sort.updated': 'Updated',
  'gallery.sort.created': 'Created',
  'gallery.sort.name': 'Name',
  'gallery.sort.size': 'Canvas Size',
  'gallery.view.grid': 'Grid',
  'gallery.view.list': 'List',
  'gallery.trash': 'Trash',
  'gallery.emptyTrash': 'Empty Trash',
  'gallery.openFile': 'Open .px/.ase/.psd',
  'gallery.newFolder': 'Folder',
  'gallery.newArtwork': 'Artwork',
  'gallery.open': 'Open',
  'gallery.restore': 'Restore',
  'gallery.empty': 'No saved artworks yet.',
  'gallery.trashEmpty': 'Trash is empty.',
  'gallery.createArtwork': 'Create Artwork',
  'gallery.info': 'Artwork info',
  'gallery.noBackups': 'No backups yet.',
  'status.canvas': 'CANVAS',
  'status.pointer': 'POINTER',
  'status.zoom': 'ZOOM',
  'status.tool': 'TOOL',
  'status.active': 'Active',
  'status.fit': 'Fit',
  'status.saveCopy': 'Save Local Copy',
  'status.dismiss': 'Dismiss',
  'recovery.title': 'Crash Recovery',
  'recovery.heading': 'Recover Unsaved Artwork?',
  'recovery.restore': 'Restore Work',
  'recovery.discard': 'Discard',
  'sync.title': 'Local File Sync Conflict',
  'sync.heading': 'File Changed on Disk',
  'sync.keepLocal': 'Overwrite Disk (Keep Local)',
  'sync.useDisk': 'Load Disk Version',
  'sync.cancel': 'Cancel',
} as const

export const LIGHTING_EN = {
  'lightingTool.groupLabel': 'Lighting Tools',
  'tool.lightBrush': 'Light Brush',
  'tool.lightBeam': 'Light Beam',
  'tool.lightStreak': 'Light Streak',
  'tool.lightTrail': 'Light Trail',
  'tool.neonPen': 'Neon Pen',
  'lightingTool.optionsLabel': 'Lighting Tool Options',
  'lightingTool.glowColor': 'Glow Color',
  'lightingTool.useActiveColor': 'Match Active Color',
  'lightingTool.glowRadius': 'Glow Radius',
  'lightingTool.intensity': 'Intensity',
  'lightingTool.spread': 'Beam Spread',
  'lightingTool.falloff': 'Falloff',
  'lightingTool.blendMode': 'Blend',
  'lightingTool.modePixelated': 'Pixelated',
  'lightingTool.modeSmooth': 'Smooth',
  'lightingTool.openEffectsStack': 'Effect Stack',
  'fx.stack.openPanel': 'Open Effect Stack',
  'fx.panelTitle': 'Effects',
  'fx.tab.lighting': 'Lighting',
  'fx.tab.shadows': 'Shadows',
  'fx.tab.stylization': 'Stylization',
  'fx.tab.post': 'Post',
  'fx.tab.stack': 'Effect Stack',
  'fx.presets.label': 'Presets',
  'fx.presets.apply': 'Apply Preset',
  'fx.presets.save': 'Save Preset',
  'fx.presets.savePlaceholder': 'Preset name...',
  'fx.presets.delete': 'Delete Preset',
  'fx.presets.builtIn': 'Built-in',
  'fx.presets.custom': 'Custom',
  'fx.stack.title': 'Active Effect Stack',
  'fx.stack.empty': 'No effects in stack yet. Add an effect from Lighting, Shadows, or Stylization above.',
  'fx.stack.count': '{count} active',
  'fx.stack.clearAll': 'Clear Stack',
  'fx.stack.enable': 'Enable effect',
  'fx.stack.disable': 'Disable effect',
  'fx.stack.moveUp': 'Move effect up',
  'fx.stack.moveDown': 'Move effect down',
  'fx.stack.duplicate': 'Duplicate effect',
  'fx.stack.remove': 'Remove effect',
  'fx.stack.add': 'Add',
  'fx.stack.migrateLegacy': 'Import legacy post-FX into document stack',
  'fx.mode.label': 'Lighting Mode',
  'fx.mode.pixelated': 'Pixelated Lighting',
  'fx.mode.smooth': 'Smooth Lighting',
  'fx.scope.label': 'Scope',
  'fx.scope.composite': 'Composite',
  'fx.scope.layer': 'Layer',
  'fx.scope.targetLayer': 'Target Layer',
  'fx.scope.selectionOnly': 'Selection Only',
  'fx.blend.label': 'Blend Mode',
  'fx.blend.normal': 'Normal',
  'fx.blend.add': 'Add',
  'fx.blend.screen': 'Screen',
  'fx.blend.multiply': 'Multiply',
  'fx.blend.overlay': 'Overlay',
  'fx.falloff.label': 'Falloff',
  'fx.falloff.linear': 'Linear',
  'fx.falloff.exponential': 'Exponential',
  'fx.falloff.inverseSquare': 'Inverse Sq',
  'fx.falloff.stepped': 'Stepped',
  'fx.param.color': 'Color',
  'fx.param.secondColor': 'Secondary Color',
  'fx.param.intensity': 'Intensity',
  'fx.param.radius': 'Radius',
  'fx.param.opacity': 'Opacity',
  'fx.param.spread': 'Spread',
  'fx.param.blur': 'Blur',
  'fx.param.angle': 'Angle',
  'fx.param.distance': 'Distance',
  'fx.param.startOffset': 'Start Offset',
  'fx.param.length': 'Length',
  'fx.param.threshold': 'Threshold',
  'fx.param.frequency': 'Frequency',
  'fx.param.bands': 'Color Bands',
  'fx.param.steps': 'Shadow Steps',
  'fx.param.rays': 'Count',
  'fx.param.positionX': 'Origin X',
  'fx.param.positionY': 'Origin Y',
  'fx.param.scale': 'Scale',
  'fx.param.scanlineOpacity': 'Scanlines',
  'fx.param.chromatic': 'Chromatic Shift',
  'fx.param.roundness': 'Roundness',
  'fx.gradientType.label': 'Gradient Type',
  'fx.gradientType.linear': 'Linear',
  'fx.gradientType.radial': 'Radial',
  'fx.gradientType.reflected': 'Reflected',
  'fx.hint.compositeSilhouette': 'This effect follows transparent edges. In Composite scope over a solid background, switch to Layer scope to see it around your sprite.',
  'fx.hint.useActiveLayer': 'Apply to Active Layer',
  'fx.hint.darkAdditive': 'Near-black colors emit almost no light in Add/Screen blend mode.',
  'fx.hint.switchNormal': 'Switch to Normal',
  'fx.budget.heavy': 'High effect load ({mb} MB scratch) — drag preview uses fast draft quality.',
  'fx.budget.exceeds': 'Heavy stack for {w}x{h} ({mb} MB) — disable unused effects or reduce radius for faster exports.',
  'fx.commit.added': 'Added {name}',
  'fx.commit.removed': 'Removed {name}',
  'fx.commit.updated': 'Updated {name}',
  'fx.commit.reordered': 'Reordered effects',
  'fx.commit.duplicated': 'Duplicated {name}',
  'fx.commit.preset': 'Applied preset: {name}',
  'fx.commit.cleared': 'Cleared effect stack',
  'fx.commit.savedPreset': 'Saved preset: {name}',
  'fx.type.glow': 'Glow',
  'fx.desc.glow': 'Balanced luminous halo around opaque and bright pixels.',
  'fx.type.bloom': 'Bloom',
  'fx.desc.bloom': 'HDR-style thresholded luminance bloom across highlights.',
  'fx.type.innerGlow': 'Inner Glow',
  'fx.desc.innerGlow': 'Luminous edge glow radiating inward from sprite silhouettes.',
  'fx.type.outerGlow': 'Outer Glow',
  'fx.desc.outerGlow': 'Crisp or soft external aura outside layer boundaries.',
  'fx.type.lightBeam': 'Light Beam',
  'fx.desc.lightBeam': 'Directional volumetric spotlight cone from an origin point.',
  'fx.type.lightStreak': 'Light Streak',
  'fx.desc.lightStreak': 'Directional anamorphic glint streaks from bright pixels.',
  'fx.type.lightTrail': 'Light Trail',
  'fx.desc.lightTrail': 'Motion-trailing luminous wake along an angle.',
  'fx.type.neonLine': 'Neon Line',
  'fx.desc.neonLine': 'Hot inner core with vibrant neon gas outer tube halo.',
  'fx.type.lightRays': 'Light Rays',
  'fx.desc.lightRays': 'Radial light shafts occluded by opaque artwork.',
  'fx.type.lensFlare': 'Lens Flare',
  'fx.desc.lensFlare': 'Starburst core with optical iris ghosts along axis.',
  'fx.type.emissive': 'Emissive',
  'fx.desc.emissive': 'Self-illuminated bright zones with surrounding light spill.',
  'fx.type.dropShadow': 'Drop Shadow',
  'fx.desc.dropShadow': 'Directional offset shadow beneath artwork silhouettes.',
  'fx.type.innerShadow': 'Inner Shadow',
  'fx.desc.innerShadow': 'Inset directional shadow carved along inner edges.',
  'fx.type.softShadow': 'Soft Shadow',
  'fx.desc.softShadow': 'Diffused ambient drop shadow with smooth or dithered edge.',
  'fx.type.hardShadow': 'Hard Shadow',
  'fx.desc.hardShadow': 'Crisp, stepped pixel-accurate silhouette shadow.',
  'fx.type.pixelatedGlow': 'Pixelated Glow',
  'fx.desc.pixelatedGlow': 'Zero-AA integer-stepped concentric pixel glow bands.',
  'fx.type.colorGlow': 'Color Glow',
  'fx.desc.colorGlow': 'Rich solid-hue aura saturated independently of source colors.',
  'fx.type.gradientGlow': 'Gradient Glow',
  'fx.desc.gradientGlow': 'Two-stop directional & radial color-blended aura.',
  'fx.type.gradient': 'Gradient',
  'fx.desc.gradient': 'Linear, radial, or reflected two-color gradient overlay across artwork.',
  'fx.type.chromaticGlow': 'Chromatic Glow',
  'fx.desc.chromaticGlow': 'RGB-dispersed prismatic fringe around lit edges.',
  'fx.type.lightDiffusion': 'Light Diffusion',
  'fx.desc.lightDiffusion': 'Dreamy atmospheric veil that softens contrast.',
  'fx.desc.crt': 'Scanlines and subtle horizontal RGB phosphor shift.',
  'fx.desc.vignette': 'Radial edge darkening or tint framing the canvas.',
  'fx.desc.roundPixel': 'Subtle corner softening at isolated pixel silhouettes.',
  'fx.bake.btn': 'Bake',
  'fx.bake.aria': 'Bake {name}',
  'fx.bake.title': 'Bake pixels into target layer across frames and remove effect',
  'fx.includeInExport': 'Include in export',
  'fx.previewOnly': 'Preview only',
  'fx.commit.baked': 'Bake effect into layer',
} as const

export type LightingMessageId = keyof typeof LIGHTING_EN

export const VOLUMETRIC_EN = {
  'vol.modeLabel': '6-View Volumetric',
  'vol.enableAction': 'Switch to 6-View Volumetric',
  'vol.enableHint': 'Draw on 6 orthographic faces (+Z, -Z, +X, -X, +Y, -Y) to sculpt a true volumetric voxel model.',
  'vol.exitAction': 'Exit Volumetric Mode',
  'vol.faceBarAria': 'Six orthographic volumetric faces',
  'vol.face.front': 'Front',
  'vol.face.back': 'Back',
  'vol.face.right': 'Right',
  'vol.face.left': 'Left',
  'vol.face.top': 'Top',
  'vol.face.bottom': 'Bottom',
  'vol.faceShort.front': 'F',
  'vol.faceShort.back': 'B',
  'vol.faceShort.right': 'R',
  'vol.faceShort.left': 'L',
  'vol.faceShort.top': 'T',
  'vol.faceShort.bottom': 'Dn',
  'vol.faceVisible': 'Face visible in reconstruction',
  'vol.faceMirror': 'Mirror opposite face',
  'vol.faceLocked': 'Face is locked',
  'vol.switchTo3d': '3D View',
  'vol.switchTo2dFaces': '2D Faces',
  'vol.statsSummary': '{w}×{h}×{d} · {voxels} voxels · {tris} tris',
  'vol.angle.right': 'Right',
  'vol.angle.left': 'Left',
  'vol.angle.bottom': 'Bottom',
  'vol.axes': 'Axes',
  'vol.modelVisible': 'Model',
  'vol.rotateModel90': 'Rotate 90°',
  'vol.dimensionsTitle': 'Volume Dimensions',
  'vol.dimWidth': 'W',
  'vol.dimHeight': 'H',
  'vol.dimDepth': 'D',
  'vol.reconstructionTitle': 'Six-face volume',
  'vol.enableTitle': 'Copy into the six-face volume',
  'vol.enableLimit':
    'Each volume edge is limited to {max}px. This canvas is {w}×{h} and the front face will be copied at {cw}×{ch}. Later 2D strokes mark the volume stale and do not rebuild it.',
  'vol.enableConfirm': 'Copy front face',
  'vol.enableCancel': 'Stay in 2D',
  'vol.volumeKept': 'The six-face volume stays in this project file.',
  'vol.algorithmLabel': 'Algorithm',
  'vol.alg.visualHull': 'Visual Hull',
  'vol.alg.carveFill': 'Carve & Fill',
  'vol.interiorFillLabel': 'Interior',
  'vol.fill.hollow': 'Hollow',
  'vol.fill.solid': 'Solid',
  'vol.fill.shell': 'Shell',
  'vol.shellThicknessLabel': 'Shell',
  'vol.colorRuleLabel': 'Color Priority',
  'vol.colorRule.nearest': 'Nearest Surface',
  'vol.colorRule.average': 'Average Visible',
  'vol.colorRule.priority': 'Axis Priority',
  'vol.colorRule.front': 'Front Priority',
  'vol.mirrorOmitted': 'Mirror omitted opposite faces',
  'vol.preserveTranslucent': 'Preserve translucent voxels',
  'vol.reconstructNow': 'Reconstruct 3D',
  'vol.sync.cleanEmpty': 'Empty faces — draw on any view',
  'vol.sync.inSync': 'In sync with 2D faces',
  'vol.sync.twoDAhead': '2D edits pending reconstruction',
  'vol.sync.threeDAhead': '3D voxel edits applied',
  'vol.sync.diverged': '2D & 3D diverged (3D preserved)',
  'vol.sync.disjointEmpty': 'Faces do not intersect — 0 voxels reconstructed',
  'vol.emptyHint': 'Paint any of the 6 orthographic faces to reconstruct the 3D voxel model.',
  'vol.disjointEmptyHint': 'Painted face silhouettes do not intersect in 3D space (0 voxels). Align projections across faces or switch to Carve & Fill.',
  'vol.sidePanelTitle': 'Volumetric 3D',
  'vol.notifyEnabled': '6-View Volumetric enabled ({w}×{h}×{d})',
  'vol.notifyDisabled': 'Exited 6-View Volumetric mode',
  'vol.notifyReconstructed': 'Reconstructed 3D volume ({voxels} voxels)',
  'vol.notifyFaceSelected': 'Selected {face} face',
  'vol.crossViewRef': 'Cross-view Onion Skin',
  'vol.crossViewRefShort': 'Onion',
  'vol.onionSkinTitle': 'Onion Skin',
  'vol.onionSkinConfigure': 'Onion Skin options',
  'vol.onionSkinEnable': 'Enable Onion Skin',
  'vol.onionSkinOpacity': 'Opacity',
  'vol.onionSkinGuides': 'Alignment guides',
  'vol.onionSkinRefsHeading': 'Reference views',
  'vol.onionSkinReset': 'Reset',
  'vol.onionPresetAll': 'All',
  'vol.onionPresetOpposite': 'Opposite',
  'vol.onionPresetNone': 'Clear',
  'vol.onionRelation.opposite': 'Opposite',
  'vol.onionRelation.top': 'Top edge',
  'vol.onionRelation.bottom': 'Bottom edge',
  'vol.onionRelation.left': 'Left edge',
  'vol.onionRelation.right': 'Right edge',
  'vol.paintedCountAria': '{count} painted pixels',
  'export.threeD.volumetricSummary': '6-View Volumetric · {w}×{h}×{d} ({voxels} voxels)',
  'export.threeD.volumetricNote': 'Exports the reconstructed 6-view volumetric voxel model as a binary GLB mesh.',
  'vol.canvasesTitle': 'Canvases',
  'vol.minimapTitle': 'Object Map',
  'vol.provenance.drawn': 'Drawn',
  'vol.provenance.autoMirrored': 'Auto mirror',
  'vol.provenance.empty': 'Empty',
  'vol.clearFace': 'Clear',
  'vol.materializeMirror': 'Materialize',
  'vol.onionPresetOff': 'Off',
  'vol.onionPresetAdjacent': 'Adjacent',
  'vol.paletteTitle': 'Palette',
  'vol.mobileSubDraw': 'Draw Surface',
  'vol.mobileSubPreview': '3D Preview',
  'vol.faceVisibleShort': 'Visible',
  'vol.faceMirrorShort': 'Mirror',
  'vol.mirrorOmittedShort': 'Auto-mirror',
  'vol.preserveTranslucentShort': 'Alpha shell',
  'vol.sync.cleanEmptyShort': 'Empty',
  'vol.sync.inSyncShort': 'In sync',
  'vol.sync.twoDAheadShort': '2D pending',
  'vol.sync.threeDAheadShort': '3D ahead',
  'vol.sync.divergedShort': 'Diverged',
  'vol.sync.disjointEmptyShort': '0 voxels',
  'vol.reconstructShort': 'Reconstruct',
  'vol.commit.dimensions': 'Volumetric {w}×{h}×{d}',
  'vol.commit.faceVisibility': 'Toggle {face} face visibility',
  'vol.commit.faceMirror': 'Toggle {face} mirror',
  'vol.commit.reconstruct': 'Reconstruct 3D Volume',
  'vol.commit.algorithm': 'Volumetric Algorithm: {alg}',
  'vol.commit.interior': 'Volumetric Interior: {fill}',
  'vol.commit.shellThickness': 'Volumetric Shell Thickness',
  'vol.commit.colorRule': 'Volumetric Color Priority',
  'vol.commit.mirrorOmitted': 'Volumetric Mirror Omitted',
  'vol.commit.translucent': 'Volumetric Translucent',
} as const

export type VolumetricMessageId = keyof typeof VOLUMETRIC_EN

export type BaseMessageId = keyof typeof EN

export const ALL_EN = {
  ...EN,
  ...EXTRA_EN,
  ...DELTA_EN,
  ...PORTAL_EN,
  ...LIGHTING_EN,
  ...VOLUMETRIC_EN,
  ...TILEMAP_EN,
  ...GRID_EN,
  ...CLIPBOARD_EN,
  ...SELECTION_PANEL_EN,
  ...LINK_CEL_EN,
  ...VIDEO_EXPORT_EN,
  ...CONTEXT_MENU_EN,
  ...TOOL_SYSTEM_EN,
  ...PRO_CONTROL_EN,
} as const

export type MessageId =
  | BaseMessageId
  | ExtraMessageId
  | DeltaMessageId
  | PortalMessageId
  | LightingMessageId
  | VolumetricMessageId
  | TilemapMessageId
  | GridMessageId
  | ClipboardMessageId
  | SelectionPanelMessageId
  | LinkCelMessageId
  | VideoExportMessageId
  | ContextMenuMessageId
  | ToolSystemMessageId
  | ProControlMessageId

export const STUDIO_MESSAGE_IDS = Object.keys(ALL_EN) as readonly MessageId[]

const LOADED_CATALOGS: Partial<Record<StudioLocale, Record<MessageId, string>>> = {
  en: ALL_EN,
}

const LOCALE_LOADERS: Record<Exclude<StudioLocale, 'en'>, () => Promise<Record<MessageId, string>>> = {
  nl: () => import('./locales/bundles/nl').then((m) => m.LOCALE_BUNDLE),
  fr: () => import('./locales/bundles/fr').then((m) => m.LOCALE_BUNDLE),
  de: () => import('./locales/bundles/de').then((m) => m.LOCALE_BUNDLE),
  id: () => import('./locales/bundles/id').then((m) => m.LOCALE_BUNDLE),
  it: () => import('./locales/bundles/it').then((m) => m.LOCALE_BUNDLE),
  ja: () => import('./locales/bundles/ja').then((m) => m.LOCALE_BUNDLE),
  ko: () => import('./locales/bundles/ko').then((m) => m.LOCALE_BUNDLE),
  pl: () => import('./locales/bundles/pl').then((m) => m.LOCALE_BUNDLE),
  pt: () => import('./locales/bundles/pt').then((m) => m.LOCALE_BUNDLE),
  'zh-Hans': () => import('./locales/bundles/zh-Hans').then((m) => m.LOCALE_BUNDLE),
  es: () => import('./locales/bundles/es').then((m) => m.LOCALE_BUNDLE),
  th: () => import('./locales/bundles/th').then((m) => m.LOCALE_BUNDLE),
  'zh-Hant': () => import('./locales/bundles/zh-Hant').then((m) => m.LOCALE_BUNDLE),
}

const inflightLocaleLoads = new Map<StudioLocale, Promise<void>>()
const localeLoadedListeners = new Set<(locale: StudioLocale) => void>()

export function isLocaleLoaded(locale: StudioLocale): boolean {
  return LOADED_CATALOGS[locale] !== undefined
}

export function getLoadedLocaleCatalog(locale: StudioLocale): Record<MessageId, string> | undefined {
  return LOADED_CATALOGS[locale]
}

export function subscribeLocaleLoaded(listener: (locale: StudioLocale) => void): () => void {
  localeLoadedListeners.add(listener)
  return () => {
    localeLoadedListeners.delete(listener)
  }
}

export function ensureLocaleLoaded(locale: StudioLocale): Promise<void> {
  if (LOADED_CATALOGS[locale] !== undefined) {
    return Promise.resolve()
  }
  const existing = inflightLocaleLoads.get(locale)
  if (existing !== undefined) return existing
  const loader = LOCALE_LOADERS[locale as Exclude<StudioLocale, 'en'>]
  if (loader === undefined) return Promise.resolve()
  const promise = loader()
    .then((bundle) => {
      LOADED_CATALOGS[locale] = bundle
      for (const listener of localeLoadedListeners) {
        listener(locale)
      }
    })
    .finally(() => {
      inflightLocaleLoads.delete(locale)
    })
  inflightLocaleLoads.set(locale, promise)
  return promise
}

const LOCALE_IDS = new Set<string>(STUDIO_LOCALES.map((entry) => entry.id))

export function isStudioLocale(value: unknown): value is StudioLocale {
  return typeof value === 'string' && LOCALE_IDS.has(value)
}

export function normalizeUiLanguage(value: unknown): StudioLocale | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (isStudioLocale(value)) return value
  return null
}

export function studioHtmlLang(locale: StudioLocale): string {
  for (const entry of STUDIO_LOCALES) {
    if (entry.id === locale) return entry.htmlLang
  }
  return 'en'
}

function matchNavigatorLanguage(tag: string): StudioLocale | null {
  const lower = tag.trim().toLowerCase().replace(/_/g, '-')
  if (
    lower === 'zh-tw' ||
    lower === 'zh-hk' ||
    lower === 'zh-mo' ||
    lower.startsWith('zh-hant') ||
    lower === 'yue' ||
    lower.startsWith('yue-') ||
    lower.startsWith('zh-yue')
  ) {
    return 'zh-Hant'
  }
  if (
    lower === 'zh' ||
    lower.startsWith('zh-hans') ||
    lower.startsWith('zh-cn') ||
    lower.startsWith('zh-sg')
  ) {
    return 'zh-Hans'
  }
  const primary = lower.split('-')[0]
  if (primary === 'in') return 'id'
  if (primary === 'zh') return 'zh-Hans'
  for (const entry of STUDIO_LOCALES) {
    if (entry.id.toLowerCase() === primary) return entry.id
  }
  return null
}

export function resolveStudioLocale(
  preference: StudioLocale | null | undefined,
  navigatorLanguages: readonly string[],
): StudioLocale {
  if (isStudioLocale(preference)) return preference
  for (const tag of navigatorLanguages) {
    const match = matchNavigatorLanguage(tag)
    if (match !== null) return match
  }
  return 'en'
}

let activeStudioLocale: StudioLocale = 'en'

export function setActiveStudioLocale(locale: StudioLocale): void {
  activeStudioLocale = locale
  if (!isLocaleLoaded(locale)) {
    void ensureLocaleLoaded(locale).catch(() => {
      // Keep instant English fallback if dynamic chunk fails offline
    })
  }
}

export function getActiveStudioLocale(): StudioLocale {
  return activeStudioLocale
}

export function translate(
  locale: StudioLocale,
  id: MessageId,
  vars?: Record<string, string | number>,
): string {
  const catalog = LOADED_CATALOGS[locale]
  let template: string | undefined = catalog ? catalog[id] : undefined
  if (template === undefined) {
    template = ALL_EN[id] ?? id
  }
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const val = vars[key]
    return val !== undefined ? String(val) : match
  })
}

export function translateActive(
  id: MessageId,
  vars?: Record<string, string | number>,
): string {
  return translate(activeStudioLocale, id, vars)
}
