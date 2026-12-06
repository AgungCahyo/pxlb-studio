# PXLB Studio — Tileset & Tilemap Architecture Audit (Phase 1)

**Status:** Phase 1 Read-Only Audit Complete (Awaiting Approval Before Implementation)  
**Scope:** Monorepo inspection of `@pxlb/document`, `@pxlb/engine`, `@pxlb/volumetric`, `apps/studio-web`, serialization formats (`.pxlb.json`, `.px`, `.pxts`), and monorepo boundary guards (`scripts/check-boundaries.mjs`).

---

## 1. Existing Architecture Findings

### 1.1 Monorepo & Boundary Rules
PXLB Studio is organized as an NPM workspace monorepo with strict dependency boundaries enforced by `scripts/check-boundaries.mjs` (`npm run guard:boundaries`):
- **`packages/document` (`@pxlb/document`)**: Pure immutable TypeScript document schema, validation (`assertValidDocument`), pixel buffers (`PixelBuffer`), palette operations, document effects, and volumetric schema. Forbidden from importing `@pxlb/engine`, `@pxlb/studio-web`, React, Three.js, Firebase, or browser globals (`window`, `localStorage`, `sessionStorage`, `indexedDB`).
- **`packages/engine` (`@pxlb/engine`)**: Pure TypeScript pixel-buffer operations (`WorkingPixelBuffer`, `indexed8`, `rgba8`, `region-operations`, `conversion`, `transparency`). Same strict no-UI / no-browser-global guard.
- **`packages/volumetric` (`@pxlb/volumetric`)**: Pure domain logic + binary codec (`encodeVolumetricBinary` / `decodeVolumetricBinary`) for the Pixel-to-3D workflow.
- **`apps/studio-web` (`@pxlb/studio-web`)**: React UI, viewport interaction, Canvas 2D compositing/rendering, Three.js 3D viewport, IndexedDB/localStorage persistence, file format codecs (`.px`, `.pxts`, `.pxtl`, `.ase`, `.psd`, PNG/GIF/APNG/MOV/ZIP), and 14-locale localization.

### 1.2 Document & Project Model (`@pxlb/document`)
- Root entity is `ProjectDocument` (`packages/document/src/types.ts`), mutated via pure functions in `packages/document/src/document.ts` that clone the document shell, update `meta.updatedAt`, and run `assertValidDocument(next)` (`packages/document/src/validation.ts`).
- `ProjectDocument` stores:
  - `canvas`: single fixed `width × height` (`8..3000`, `MAX_CANVAS_AREA` bounded) and `background` (`'paper' | 'checker' | 'ink'`).
  - `colorMode`: `'indexed8' | 'rgba8'` + `palette`.
  - `rootLayerIds`, `layers: Record<Id, LayerNode>`, `frames: Frame[]`, `activeFrameId`, `cels: Record<Id, Cel>`.
  - `tilesets?: Readonly<Record<Id, TilesetAsset>>` (already present!).
  - `volumetric?: VolumetricProjectData` (optional subsystem attached to `ProjectDocument` without polluting classic raster layers).
- **Important existing constraint**: `canvasLimits.ts` enforces `CANVAS_MIN_EDGE = 8`, `CANVAS_MAX_EDGE_CEILING = 3000`, and `celMemoryWithinBudget(width, height, layerCount, frameCount)` (`width * height * 4 * layers * frames < 10% RAM`). Every `Cel` for `raster`, `tilemap`, and `magic` layers must allocate a full `width × height` `PixelBuffer` matching `doc.canvas` (`validation.ts` lines 462–464).

### 1.3 Existing Sprite / Image Asset Representation
- Raster artwork lives inside `Cel.buffer` (`PixelBuffer` backed by `ImmutablePixelBytes` in `rgba8` or `indexed8`), optional `Cel.offCanvasPixels`, and `Cel.linkedFrom`.
- Standalone imported images for references live in `LayerNode.referenceConfig.frames[]` as `{ width, height, dataUrl, rgbaBase64? }`.
- There is **no shared document-level image/spritesheet asset registry** yet (`ImageAsset` / `TilesetSourceAsset`).
- **Existing `TilesetAsset` (`packages/document/src/types.ts:109-127`)**:
  - `TilesetTile`: `{ id: number, pixels: string, signature?: string }` where `id` must be `0..65534` (`UNASSIGNED_TILE_INDEX = 0xffff`), and `pixels` stores base64-encoded raw per-tile bytes (`indexed8` palette indices or `rgba8` RGBA bytes) **copied into every tile**.
  - `TilesetAsset`: `{ id, name, tileWidth, tileHeight, tiles, tilesPerRow?, arrangement?: 'packed' | 'anywhere', layoutSlots?, gridColor? }`.
  - There is **no source image reference**, **no source `(x, y, width, height)` coordinates**, **no per-tile `name`**, **no collision/custom metadata**, and **numeric `tile.id` is compact/mutable** on cleanup/dedupe/reorder (`tileset.ts` remaps `oldToNew`).

### 1.4 Existing Layer System & Partial Inline Tilemap Support
- `LayerKind = 'raster' | 'group' | 'reference' | 'tilemap' | 'magic'`.
- A `tilemap` layer in Classic 2D has:
  - `layer.tilesetId?: Id` (1 tileset per layer).
  - `layer.tilemapConfig?: { tileWidth, tileHeight, wrapEdges, syncMatchingTiles }`.
  - Per-frame `Cel` owning **both** a full canvas `PixelBuffer` (`cel.buffer`) and optional `cel.tilemapContent?: { tileWidth, tileHeight, columns, rows, tileIndices: number[] }` (`UNASSIGNED_TILE_INDEX = 0xffff` for empty cells).
- **Coupling Limitation**:
  - Classic 2D `tilemap` layers paint baked pixels directly into `cel.buffer` via `stampTileIntoWorking` / `eraseTileInWorking` (`apps/studio-web/src/editor/tileset.ts`) and sync matching pixel patterns when `syncMatchingTiles` is enabled (`syncMatchingTilemapCells` in `model.ts`).
  - Rendering (`renderLeafLayerRgba` in `model.ts:1318`) reads **only `cel.buffer`**, NOT `cel.tilemapContent`. Updating a tile definition does not automatically re-render cell placements unless pixel-copied, and `TilemapContent` has no `tilesetId` per cell, no flip (`flipX`, `flipY`), and no rotation (`0 | 90 | 180 | 270`).
  - Map dimensions (`columns`, `rows`) are forced to `Math.ceil(canvas.width / tileWidth) × Math.ceil(canvas.height / tileHeight)`, and `resizeDocument` (`packages/document/src/document.ts:1472-1495`) truncates or wipes `tileIndices` on rescale.

### 1.5 Canvas Rendering Pipeline (`model.ts`, `render.ts`, `useEditorHistory.ts`)
- `useEditorCanvasRenderer` (`useEditorHistory.ts`) calls `compositeDocument(documentModel, activeFrameId)` to produce a flattened `width × height × 4` `Uint8ClampedArray` on commit, then passes it to `drawEditorCanvas` (`render.ts`).
- `drawEditorCanvas` enforces crisp nearest-neighbor rendering (`context.imageSmoothingEnabled = false` + CSS `image-rendering: pixelated`), caps backing store at `MAX_BACKING_DIMENSION = 8192` / `MAX_BACKING_AREA = 4_194_304`, renders checker background, optional `tiledMode`, pixel grid, custom grid, isometric grid, perspective guides, and `options.tileGrid` (dashed overlay when active layer is `tilemap`).
- During live pointer drags, `createStrokeCompositor` (`model.ts`) caches the static backdrop below/above the active layer and composites only the working buffer preview.

### 1.6 Drawing Tools, Selection, Transform & Input Handling
- Active tool state lives in `useToolAndWorkspaceState.ts`: `ToolId` (`brush`, `eraser`, `line`, `rect`, `selection`, `fill`, `eyedropper`, `move`, `pan`, plus lighting tools), plus tile sub-state (`tileToolMode`: `'pixel' | 'tile-brush' | 'tile-eraser' | 'tile-eyedropper' | 'tile-bucket'`, `tilePlacementMode`: `'single' | 'random' | 'order'`, `activeTile`, `selectedTileIds`).
- `usePointerAndGestureController.ts` (lines 941–1103, 1567–1652, 1866–1894) intercepts pointer events when `activeLayer.kind === 'tilemap' && tileToolMode !== 'pixel'` and uses `stepTileGridCells` (Bresenham stepping in tile coordinates) to paint/erase/fill/eyedrop tiles onto `WorkingPixelBuffer` + record `applyTilemapCellAssignments`.
- **Missing Tilemap Tool Capabilities**:
  - No Tile Rectangle Fill tool (`rect` on tile grid).
  - No Tile Cell Marquee Selection / Move / Transform Selection (only pixel-mask selection via `EditorSelection` exists).
  - No cell-level Flip H / Flip V / Rotate 90° / Reset Transform, nor cell Copy/Paste.
  - Presets in `LayerDialogs.tsx` & `TilesetPanel.tsx` only list `[4, 8, 12, 16, 32]` (missing `24×24`, `48×48`, `64×64`).

### 1.7 Undo / Redo & History (`history.ts`, `useEditorHistory.ts`)
- `EditorHistory` stores immutable full-document snapshots: `{ past: EditorSnapshot[], present: EditorSnapshot, future: EditorSnapshot[], lastLabel }` capped at `MAX_HISTORY_STEPS = 32`.
- Structural sharing preserves unchanged `PixelBuffer` instances across snapshots (`cloneShell` in `packages/document/src/document.ts`), so small raster edits are cheap, **but** if large tilemaps stored baked RGBA buffers per layer or duplicated huge `Uint16Array`/JSON arrays per brush dab, memory would spike quickly. Using immutable typed/copy-on-write cell layers or compact chunked buffers keeps snapshot history lightweight and strictly within the existing `useEditorHistory` stack.

### 1.8 Import / Export & Serialization Pipelines (`pxFormat.ts`, `persistence.ts`, `storage.ts`, `tileset.ts`, `export.ts`)
- **`.pxlb.json`** (`persistence.ts`): JSON serialization of `ProjectDocument` with `cel.buffer` base64-encoded and `volumetric` serialized via `serializeVolumetricProjectData` / `deserializeVolumetricProjectData`. Preserves `doc.tilesets` and `cel.tilemapContent` automatically, stored locally in IndexedDB (`pxlb-studio-db`) with localStorage mirror/fallback.
- **`.px` Binary** (`pxFormat.ts`):
  - Native binary sections already encode/decode `Tilesets` (`id`, `name`, `tileWidth`, `tileHeight`, compressed tile pixel bytes, `tilesPerRow`, `gridColor`, `arrangement`, `layoutSlots`) and `TilemapLayers` + `TilemapFrameContents` (`tileWidth`, `tileHeight`, `tileIndices` u16).
  - Trailing Magic-Tag extensions (`PXPL`, `PXFX`, `PXEX`, `PXVL` — lines 1286–1330 / 1893–1963) provide forward- and backward-compatible structured storage (`magic + u32 byteLength + payload`)! Unknown/trailing extensions safely stop/skip without corrupting core artwork.
- **`.pxts` Native Tileset Format** (`tileset.ts` lines 1609–1730): Standalone binary (`PXTS` header + zlib-compressed tiles + `tilesPerRow`, `arrangement`, `layoutSlots`).
- **PNG / ZIP / SpriteSheet** (`tileset.ts`, `export.ts`, `useExportImportController.ts`): Pure-TS PNG encoder (`encodePng`, `encodeIndexedPngBlob`), ZIP builder/reader, PNG spritesheet slicer (`sliceTilesetRgbaGrid` with `offsetX/Y`, `padX/Y`, `skipEmpty`, `skipDuplicates`), and padded/scaled tilesheet exporter (`composeTilesetSheetRgba`).

### 1.9 Workspace & Panel Management (`App.tsx`, `TopHudBar.tsx`, `bottomDockLayout.ts`, `SecondaryToolsModalStack.tsx`)
- `App.tsx` manages top-level routes (`/`, `/dashboard`, `/create`, `/editor`, legal pages) and in-editor workspace views via `WorkspaceViewMode = '2d' | '3d'` (`ws.activeView`), toggled in `TopHudBar` (`2D | 3D`) and backed by per-profile layout persistence (`workspaceProfiles['2d']`, `workspaceProfiles['3d']` in `bottomDockLayout.ts`).
- Pixel-to-3D (`activeView === '3d'`) demonstrates the established pattern for an **integrated secondary studio workspace**: dedicated canvas/viewport panels (Left canvases/palette pane, Center 2D/canvas pane, Right 3D viewport/inspector pane) inside the same shell, sharing `TopHudBar`, theme tokens (`themeColors.ts`), undo/redo (`useEditorHistory`), project save/load, and localization (`LocaleProvider`, 14 languages in `apps/studio-web/src/editor/locales/`).
- Currently, Tileset UI is only a compact draggable floating `.tileset-window` (`TilesetPanel.tsx`) opened inside Classic 2D when an active layer has `kind === 'tilemap'`, with no dedicated Tilemap canvas or Tileset slicing canvas.

---

## 2. Reusable Components and Systems

The following existing modules should be reused and extended rather than rewritten:

| System | Existing Module / Symbol | Reuse Strategy |
| :--- | :--- | :--- |
| Document validation & cloning | `@pxlb/document` (`document.ts`, `validation.ts`, `ids.ts`) | Extend `ProjectDocument` with optional `tilesetSources` & `tilemap` fields (same pattern as `volumetric`), extending `cloneShell` and `validateDocument`. |
| Pure pixel buffers & conversion | `@pxlb/engine` (`WorkingPixelBuffer`, `indexed8`, `rgba8`, `conversion`) | Reuse for decoding source images, cropping tiles from source rects, and blitting transformed tiles (flip H/V, 90° rotate). |
| Binary/JSON serialization | `persistence.ts`, `pxFormat.ts`, `storage.ts` | Reuse `.pxlb.json` hooks and add a `PXTM` trailing zlib/JSON extension chunk in `encodePxBinary` / `decodePxBinary` so old `.px` files open untouched and new tilemap/source metadata round-trips cleanly. |
| Tileset slicing, dedupe, `.pxts`, ZIP | `apps/studio-web/src/editor/tileset.ts` | Reuse `sliceTilesetRgbaGrid`, `composeTilesetSheetRgba`, `encodeTilesetPxtsBytes` / `decodeTilesetPxtsBytes`, `exportTilesetIndividualPngsZipBlob`, `stepTileGridCells`, and `UNASSIGNED_TILE_INDEX`. |
| Pixel-perfect canvas & zoom/pan | `render.ts` (`drawEditorCanvas`, `computeBackingStoreSize`), `useViewportZoomPan.ts` | Reuse backing-store capping, `imageSmoothingEnabled = false`, checker background, tile grid overlay rendering, and Space+drag / wheel / pinch zoom-pan mechanics. |
| Undo / Redo & autosave | `history.ts`, `useEditorHistory.ts`, `useStorageAndFileSync.ts` | Reuse immutable `EditorHistory` stack (`commitDocument`, Ctrl+Z / Ctrl+Y) and recovery snapshot autosave. |
| Export encoders | `export.ts`, `formats.ts` (`encodePng`, `encodeIndexedPngBlob`, `downloadBlob`) | Reuse PNG binary encoding for native-pixel tilemap export, tileset sheet export, and JSON metadata download. |
| Workspace chrome, themes & i18n | `TopHudBar.tsx`, `StudioModal.tsx`, `NumericInput.tsx`, `themeColors.ts`, `locale.ts`, `locales/*`, `keyboardShortcuts.ts`, `icons.tsx` | Reuse CSS bevel-panel tokens, theme CSS variables, 14-locale key structure, modal focus/dismiss behavior, and shortcut registry. |
| Test infrastructure | `vitest` unit suite + `playwright` (`apps/studio-web/e2e/editor.spec.ts`) | Preserve existing `TIL-*` tests and add unit + E2E tests in the same harnesses. |

---

## 3. Required Architectural Changes

### 3.1 Workspace Integration Model (Classic 2D + Dedicated Tileset & Tilemap Workspaces)
- **Preserve Classic 2D & Inline `tilemap` Layers**: Existing `LayerNode.kind === 'tilemap'` and `TilesetPanel.tsx` must remain intact so existing projects, `.px` imports, and `TIL-*` workflows do not break.
- **Introduce Top-Level Workspace Modes**: Extend `WorkspaceViewMode` (in `bottomDockLayout.ts` and `TopHudBar.tsx`) cleanly from `'2d' | '3d'` to `'2d' | 'tileset' | 'tilemap' | '3d'` (respecting `isThreeDEnabled()` so `'3d'` remains gated when disabled while `'2d' | 'tileset' | 'tilemap'` are always available).
  - **Tileset Workspace (`'tileset'`)**: Three-zone layout matching existing studio theme/bevel panels:
    - **Left**: Tileset selector (multi-tileset creation/switching/renaming/deletion) + searchable/filterable Tile Library grid + tile reorder/duplicate/delete actions.
    - **Center**: Interactive Spritesheet Canvas with zoom/pan, slicing grid overlay (`8×8`, `16×16`, `24×24`, `32×32`, `48×48`, `64×64`, custom W×H, offset, spacing/padding), transparent background, hover highlight, single-click & Shift/drag multi-select tile boundaries.
    - **Right**: Tile Properties & Slicing Inspector (source image import/link, tile ID, tile name, source `(x, y, w, h)` coordinates, optional collision flag/shape & custom metadata JSON/tags, export PNG + metadata JSON).
  - **Tilemap Workspace (`'tilemap'`)**: Dedicated three-zone layout isolated from Classic 2D sprite layers:
    - **Left**: Multi-Tileset Palette (switch/filter across all project tilesets, search tiles, tile size badge, active brush tile(s) + quick transform preview).
    - **Center**: Dedicated Tilemap Canvas with independent map dimensions (`columns × rows` + map `tileWidth × tileHeight`), zoom/pan, tile grid & chunk/map boundary guides, crisp nearest-neighbor rendering, live hover stamp preview (reflecting active flip/rotate), marquee cell selection overlay, and mobile/touch support.
    - **Right**: Map Properties & Independent Tilemap Layer Stack (map width/height in tiles, tile size, visibility, lock, opacity, rename, reorder, add/delete/duplicate layer, active cell transform state, export actions).
  - **Bridge Between Editors**: Users can also send Classic 2D artwork/layers directly into a Tileset source image ("Create Tileset from Canvas / Layer") and open/edit any project tileset seamlessly from Tilemap Editor into Tileset Editor.

### 3.2 Source-Reference Tileset Architecture (Single Image Reference, Zero Pixel Duplication)
- Currently, `TilesetAsset` copies base64 pixel data into every `TilesetTile`.
- **Required Change**: Introduce document-level `tilesetSources?: Record<Id, TilesetSourceAsset>` storing each spritesheet image **once** (`pngBase64` / `dataUrl` or `PixelBuffer`-compatible RGBA dimensions + content hash).
- Each modern `TilesetAsset` (`version: 2` or optional `sourceAssetId`) stores **lightweight tile definitions** referencing `(sourceAssetId, x, y, width, height)` with:
  - **Stable unique `tileId: string`** (never re-indexed when tiles are reordered, cleaned, or deleted) alongside optional `legacyIndex?: number` for `.px` binary compatibility.
  - User-editable `name`, `order`, `collision`, `tags`, and extensible `animation` / `autotile` hooks.
- **Lazy Tile Pixel Cache**: Runtime maintains an in-memory WeakMap/LRU `ImageBitmap` / `Uint8ClampedArray` tile slice cache keyed by `(sourceRevision, tileId, flipX, flipY, rotation)` so slicing, palette thumbnails, and map compositing never duplicate source pixel storage in `ProjectDocument` or history snapshots.
- **Backward Compatibility**: Legacy `TilesetTile.pixels` (`.px` imports & inline Classic 2D tilesets) remains readable via a unified tile pixel resolver (`resolveTileRgba(doc, tileset, tileDef)`). Missing source assets render an explicit crisp "missing tile" checkerboard/glyph placeholder without crashing or wiping cell references (`tileId` + `tilesetId` preserved!).

### 3.3 Independent Multi-Layer & Multi-Tileset Tilemap Architecture
- Add optional `tilemap?: TilemapProjectData` on `ProjectDocument` (cleanly separated from `doc.layers` / `doc.cels`, identical in isolation strategy to `doc.volumetric`).
- Support:
  - **Multiple independent `TilemapLayer` entries** (`id`, `name`, `visible`, `locked`, `opacity`, `blend`, `order`/array order).
  - **Multi-tileset placement per layer**: Every non-empty cell references `(tilesetId, tileId)` rather than assuming 1 tileset per layer.
  - **Cell transforms**: Each cell stores `flipX: boolean`, `flipY: boolean`, `rotation: 0 | 90 | 180 | 270`.
  - **Compact Cell Storage for Large Maps & Cheap Undo/Redo**: Store each layer's cells in a compact **palette-indexed packed format** or **chunked sparse map** (`16×16` cell chunks or typed `Uint32Array` cell-table index per layer) rather than arrays of thousands of JS heap objects. Editing 1–100 tiles only clones the modified layer (and affected `16×16` chunk(s)), keeping `EditorHistory` (32 steps) tiny in memory even for `256×256`+ maps!

### 3.4 Tilemap Rendering Pipeline & Large-Map Performance
- Do **not** route the dedicated Tilemap Editor canvas through Classic 2D `compositeDocument()` (which allocates a full `width × height × 4` RGBA pixel buffer and runs per-pixel blend loops for every raster cel).
- Instead, build a dedicated **Viewport-Culled Tilemap Canvas Renderer** (`tilemapRenderer.ts`):
  - Resolves visible tile bounds `(minCol..maxCol, minRow..maxRow)` from the current viewport pan/zoom.
  - Blits cached transformed tile `HTMLCanvasElement` / `ImageBitmap` stamps directly onto a visible-region Canvas 2D backing store with `imageSmoothingEnabled = false` (or `OffscreenCanvas` / cached `16×16`-tile layer chunks for very large zoomed-out maps).
  - Composites layers bottom-to-top with layer `opacity` and `visible` flags, then draws crisp grid lines, map border, selection marquee, paste/move ghost, and hover stamp preview cleanly at device pixel clarity.
  - For **Native PNG Export**, renders offscreen at exact `columns * tileWidth × rows * tileHeight` pixels (using `Uint8ClampedArray` nearest-neighbor blit + `encodePng`), independent of viewport zoom/culling.

### 3.5 Tilemap Tools & Selection/Clipboard Pipeline
Implement a focused `TilemapToolId` state cleanly isolated inside the Tilemap workspace (sharing global Undo/Redo `useEditorHistory` and keyboard shortcut dispatch):
1. **Tile Brush (`tile-brush`)**: Single click + continuous Bresenham grid-line drag (`stepTileGridCells`), stamping active tile(s) with current `(flipX, flipY, rotation)`.
2. **Tile Eraser (`tile-eraser`)**: Single click + continuous drag clearing cells to empty (`null`).
3. **Rectangle Fill (`tile-rect`)**: Click-drag marquee rectangle preview; releases to fill all cells in `[x0..x1, y0..y1]` with active tile/pattern & transform.
4. **Bucket Fill (`tile-bucket`)**: Contiguous BFS flood fill in tile space matching `(tilesetId, tileId, flipX, flipY, rotation)` (safe bounded queue).
5. **Tile Eyedropper (`tile-eyedropper`)**: Samples cell's `(tilesetId, tileId, flipX, flipY, rotation)`, activates that tile & transform, and switches back to Tile Brush (optional or sticky).
6. **Tile Selection (`tile-selection`)**: Rectangular marquee selection over tile coordinates (with Shift add / Alt subtract / Clear / Select All `Mod+A`).
7. **Move / Transform Selection (`tile-move` / transform commands)**:
   - Drag selected cell block across the map with live ghost preview (committing atomic clear-source + stamp-destination on drop).
   - Flip Horizontal (`H` / button), Flip Vertical (`V` / button), Rotate 90° CW (`R` / `[`/`]` or button), Reset Transform (`0`) — applies either to the **active brush stamp** (when no selection or placing) or **transforms the active cell selection in-place** (including rotating/flipping the block layout + updating each cell's `flipX/flipY/rotation`!).
   - **Copy (`Mod+C`) / Cut (`Mod+X`) / Paste (`Mod+V`) / Delete (`Delete`/`Backspace`)**: Tile-cell clipboard storing `{ widthCols, heightRows, cells }`, independent of Classic 2D pixel clipboard.

---

## 4. Proposed Data Structures (Aligned with `@pxlb/document`)

All types below follow `@pxlb/document` readonly conventions, `Id` string identifiers, and zero browser/DOM dependencies:

```ts
// Packages: @pxlb/document/src/tilemap.ts (re-exported from @pxlb/document)

export type TileRotation = 0 | 90 | 180 | 270

export type TileSizePreset = 8 | 16 | 24 | 32 | 48 | 64

export interface TilesetSourceAsset {
  readonly id: Id
  readonly name: string
  readonly width: number
  readonly height: number
  /** Content-hash for deduplication & cache invalidation */
  readonly contentHash: string
  /** Lossless PNG base64 (data URL or raw PNG base64) stored once per source sheet */
  readonly pngBase64: string
  readonly createdAt: string
}

export interface TileCollisionSpec {
  readonly solid: boolean
  readonly shape?: 'full' | 'rect' | 'polygon' | 'custom'
  /** Normalized or pixel-space bounds inside tile (0..width, 0..height) */
  readonly bounds?: Rect
  readonly tags?: readonly string[]
}

export interface TileAnimationFrameRef {
  readonly tileId: Id
  readonly durationMs: number
}

export interface TilesetTileDefinition {
  /** Stable unique identifier (survives reorder, rename, slicing updates) */
  readonly id: Id
  /** Human-editable label (defaults to "Tile 0" or grid coordinate) */
  readonly name: string
  /** Source rectangle inside TilesetAsset.sourceAssetId */
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** Optional collision / gameplay metadata */
  readonly collision?: TileCollisionSpec
  readonly customData?: Readonly<Record<string, string | number | boolean>>
  /** Future readiness: animated tiles & autotile bitmask/terrain metadata */
  readonly animation?: readonly TileAnimationFrameRef[]
  readonly terrainMask?: string
  /** Optional bridge to legacy numeric index for Classic 2D / .px compatibility */
  readonly legacyTileIndex?: number
}

export interface TilesetSlicingRule {
  readonly tileWidth: number
  readonly tileHeight: number
  readonly offsetX: number
  readonly offsetY: number
  readonly spacingX: number
  readonly spacingY: number
  readonly skipEmpty: boolean
}

/**
 * Extension of existing TilesetAsset:
 * - Legacy Classic 2D inline tilesets continue using `tiles: TilesetTile[]`.
 * - Modern source-referenced tilesets populate `sourceAssetId`, `slicing`, and `definitions`.
 */
export interface TilesetAsset {
  readonly id: Id
  readonly name: string
  readonly tileWidth: number
  readonly tileHeight: number
  readonly tiles: readonly TilesetTile[] // legacy / Classic 2D pixel tiles
  readonly tilesPerRow?: number
  readonly arrangement?: TilesetArrangement
  readonly layoutSlots?: readonly (number | null)[]
  readonly gridColor?: string
  // --- New Source-Reference Model ---
  readonly sourceAssetId?: Id
  readonly slicing?: TilesetSlicingRule
  readonly definitions?: readonly TilesetTileDefinition[]
  readonly transparentColor?: string | null
}

export interface TilemapCell {
  readonly tilesetId: Id
  readonly tileId: Id
  readonly flipX: boolean
  readonly flipY: boolean
  readonly rotation: TileRotation
}

/**
 * Compact chunked storage (16x16 tiles per chunk) for O(edited-chunks) structural sharing
 * in EditorHistory and fast culling on large maps.
 */
export const TILEMAP_CHUNK_SIZE = 16 as const

export interface TilemapChunk {
  readonly cx: number
  readonly cy: number
  /**
   * Fixed 256-slot palette-indexed table per chunk:
   * index `0` = empty cell; `1..N` maps into `palette` entries in this chunk (or packed u32).
   * Keeps history snapshots tiny and avoids allocating 65k JS objects for a 256x256 map.
   */
  readonly palette: readonly TilemapCell[]
  readonly indices: readonly number[] // length === TILEMAP_CHUNK_SIZE * TILEMAP_CHUNK_SIZE
}

export interface TilemapLayer {
  readonly id: Id
  readonly name: string
  readonly visible: boolean
  readonly locked: boolean
  readonly opacity: number // 0..100
  readonly blend: BlendMode
  /** Sparse map keyed by `${cx},${cy}` (missing chunks are completely empty) */
  readonly chunks: Readonly<Record<string, TilemapChunk>>
}

export interface TilemapProjectData {
  readonly formatVersion: 1
  readonly columns: number
  readonly rows: number
  readonly tileWidth: number
  readonly tileHeight: number
  readonly activeLayerId: Id
  /** Ordered bottom-to-top */
  readonly layers: readonly TilemapLayer[]
  readonly activeTilesetId?: Id | null
  readonly gridVisible?: boolean
  readonly chunkSize?: number
}

// On ProjectDocument:
export interface ProjectDocument {
  // ...existing fields untouched...
  readonly tilesets?: Readonly<Record<Id, TilesetAsset>>
  readonly tilesetSources?: Readonly<Record<Id, TilesetSourceAsset>>
  readonly tilemap?: TilemapProjectData
}
```

### Persistence Compatibility (`.pxlb.json`, `.px`, `.pxts`)
1. **`.pxlb.json`** (`persistence.ts`):
   - `serializeDocument` / `deserializeDocument` automatically carry `tilesetSources` and `tilemap` (with normalization/validation in `@pxlb/document/src/validation.ts`).
   - Old `.pxlb.json` files without `tilesetSources` or `tilemap` validate cleanly with `undefined`.
2. **`.px` Binary** (`pxFormat.ts`):
   - Append a new magic extension chunk **`PXTM`** after `PXVL` (`'PXTM' + u32 byteLen + zlibCompress(JSON/binary payload)`), storing `tilesetSources`, `TilesetAsset` `sourceAssetId`/`slicing`/`definitions`, and `doc.tilemap`.
   - In `decodePxBinary`, parse `'PXTM'` cleanly if present; legacy `.px` decoders stop/ignore unknown trailing tags cleanly, and `.px` files exported prior to this feature continue decoding identically.
3. **`.pxts` Binary** (`tileset.ts`):
   - Keep `PXTS` v1 intact for Classic 2D; optionally add trailing metadata block or separate JSON sidecar export (`{ format: 'pxlb-tileset', tileset, source, definitions }`) so both `.pxts` and `.png + .json` export workflows work seamlessly.

---

## 5. Risks to Existing Functionality

| Risk | Affected Area | Severity | Mitigation |
| :--- | :--- | :--- | :--- |
| **Breaking existing Classic 2D `tilemap` layers & `TIL-IMP-*` tests** | `TilesetPanel.tsx`, `tileset.ts`, `pxFormat.ts`, `editor.spec.ts` | High | Keep `LayerNode.kind === 'tilemap'`, `TilesetTile`, `TilemapContent`, and `TilesetPanel.tsx` intact; add new fields as optional (`sourceAssetId?`, `slicing?`, `definitions?`, `tilemap?`). Validate with full `pixquareTools.test.ts` and `editor.spec.ts` suites. |
| **Memory bloat & undo/redo lag on large maps** | `useEditorHistory.ts`, `storage.ts`, `celMemoryWithinBudget` | High | Do NOT allocate per-layer full-pixel `PixelBuffer`s for `TilemapProjectData`; use sparse `16×16` `TilemapChunk` records with structural sharing (only touched chunks clone on edit) and keep Tilemap layers independent of `celMemoryWithinBudget`. |
| **Canvas backing-store & UI lag on large maps (`128×128+` tiles)** | Rendering & pointer drag | High | Implement viewport-culled tile rendering + cached transformed tile bitmaps in `tilemapRenderer.ts`; never call `compositeDocument()` for the Tilemap viewport. |
| **Package boundary violation (`guard:boundaries`)** | `@pxlb/document`, `@pxlb/engine` | Medium | Keep DOM/Canvas/`HTMLImageElement`/`ImageBitmap` decoding strictly in `apps/studio-web/src/editor/...`; keep pure chunk/cell/grid/slicing math in `@pxlb/document` / `@pxlb/engine`; run `npm run guard:boundaries` every phase. |
| **Pixel-to-3D (`'3d'` view) & `FEATURE_FLAG` regressions** | `App.tsx`, `TopHudBar.tsx`, `featureFlags.ts`, `bottomDockLayout.ts` | Medium | Update `resolveAllowedWorkspaceView` and `workspaceProfiles` normalization cleanly so `'tileset'` and `'tilemap'` profiles exist alongside `'2d'` and `'3d'`, while `'3d'` remains strictly gated by `NEXT_PUBLIC_PXLB_3D_ENABLED`. |
| **Incomplete localization across 14 locales** | `locale.ts`, `locales/extra*.ts` | Medium | Register every new Tileset & Tilemap UI label, tooltip, shortcut, and toast in `extraKeys.ts` + all 14 locale catalogs (`en`, `de`, `es`, `fr`, `id`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `th`, `zh-Hans`, `zh-Hant`) and verify with `locale.test.ts`. |
| **Missing / deleted source spritesheet asset crashes Tilemap** | Tilemap renderer & palette | Medium | Resolve tiles defensively; if `tilesetSources[sourceAssetId]` or `definition` is missing, render a crisp labeled fallback tile indicator while preserving `(tilesetId, tileId, flipX, flipY, rotation)` in data so relinking restores the map non-destructively. |

---

## 6. Recommended Implementation Phases

### Phase 2 — Tileset Data Model, Persistence & Tileset Editor Workspace
- Add pure document schemas & mutations (`tilesetSources`, `TilesetTileDefinition`, `TilesetSlicingRule`, `TilemapProjectData`, `TilemapLayer`, `TilemapChunk`) and validation in `@pxlb/document`, plus pure unit tests.
- Add `.pxlb.json` & `.px` (`PXTM` chunk) round-trip support in `persistence.ts` and `pxFormat.ts`.
- Build source-image cache & slicing helpers (`tileBitmapCache.ts`, extending `tileset.ts` with `8/16/24/32/48/64` + custom grid presets, offset, spacing, empty-skip, stable tile IDs).
- Add `'tileset'` view to `WorkspaceViewMode`, `TopHudBar`, `bottomDockLayout.ts`, and `App.tsx`.
- Build the 3-zone **Tileset Editor**:
  - Left: Multi-tileset list + searchable Tile Library.
  - Center: Zoomable/pannable Spritesheet Canvas with slicing grid overlay, transparency checker, click & multi-select boundaries.
  - Right: Tile Properties (ID, name, source rect, dims, collision/metadata, rename/duplicate/delete/reorder, PNG + JSON export, "Create Tileset from Classic 2D Canvas").

### Phase 3 — Tilemap Editor Core Workspace & Drawing Tools
- Add `'tilemap'` view to `WorkspaceViewMode`, `TopHudBar`, and `App.tsx` with independent map creation/resize dialog (`columns × rows`, `tileWidth × tileHeight`, presets).
- Build viewport-culled `tilemapRenderer.ts` with nearest-neighbor crispness, grid overlay, map bounds, hover stamp preview, and missing-asset fallback rendering.
- Implement core **Tilemap Tools** wired to `useEditorHistory` undo/redo:
  - Tile Brush (click + Bresenham drag)
  - Tile Eraser (click + drag)
  - Rectangle Fill Tool
  - Bucket Fill Tool
  - Tile Eyedropper Tool
  - Keyboard shortcuts (`B`, `E`, `R`, `G`, `I`, etc.) scoped cleanly to active workspace.

### Phase 4 — Multi-Layer Tilemap, Cell Transforms, Selection & Clipboard
- Implement independent **Tilemap Layer Stack** (add, delete, duplicate, rename, reorder up/down/drag, visibility toggle, lock toggle, opacity slider) in the right inspector without affecting Classic 2D sprite layers.
- Implement **Cell Transformations**: Flip H (`H`), Flip V (`V`), Rotate 90° (`R` / button), Reset Transform — working on both active brush placement and selected cell regions.
- Implement **Tile Selection Tool**, **Move Selection Tool** (drag with ghost preview), **Copy / Cut / Paste / Delete** cell selections (`Mod+C`, `Mod+X`, `Mod+V`, `Mod+A`, `Delete`).

### Phase 5 — Export, Round-Trip Polish, Localization & Accessibility
- Implement native-pixel **Tilemap PNG Export** (full composite of visible layers, `imageSmoothingEnabled = false`, 1× and scaled options) and **Tilemap JSON Export** (map dimensions, layers, tileset refs, per-cell IDs + transforms + tile metadata).
- Complete 14-locale translations for all Tileset & Tilemap UI copy and verify `locale.test.ts`.
- Responsive polish & verification at desktop (`1440×900`, `1024×768`) and mobile/tablet (`768×1024`, `390×844`) viewports.

### Phase 6 — Regression Audit & Final Implementation Report
- Run full `npm run typecheck`, `npm run guard:boundaries`, `npm test`, `npm run build`, and Playwright E2E regression tests covering Classic 2D, inline `TIL-*` tilesets, Pixel-to-3D, `.px`/`.pxlb.json` persistence, and new Tileset/Tilemap workflows.
- Produce `audit/tileset-tilemap/IMPLEMENTATION_REPORT.md` using verified status classifications (`IMPLEMENTED`, `TESTED`, `VERIFIED`, `PARTIALLY VERIFIED`, `BLOCKED`, `NOT IMPLEMENTED`).
