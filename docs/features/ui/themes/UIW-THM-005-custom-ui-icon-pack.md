# UIW-THM-005 — Custom UI Icon Pack

## A. Overview
- **Feature ID**: `UIW-THM-005`
- **Feature Name**: Custom UI icon pack
- **System / Subsystem**: Workspace UI, themes
- **Purpose**: Unified 16×16 pixel icon pack across all studio chrome plus user-importable/exportable custom UI icon packs via image files, Files folders, or `.zip` archives.
- **Pixquare Reference**: `docs/audit/_extracted/themes__how-to-use.md` (Images)
- **Dependencies**: `GAL-STR-005` (implemented), `UIW-THM-004` (verified)

## B. Audit
Every interface chrome glyph renders through `Icon` (`apps/studio-web/src/editor/icons.tsx`) using a uniform `16×16` (`viewBox="0 0 16 16"`, `shape-rendering: crispEdges`) pixel grid, including Tileset rename (`edit`) and merge (`merge`) buttons. Keyboard shortcut badges stay text, and canvas vector overlays / Levels histogram curves remain geometric paths.

## C. Functionality
- **Default Pixel Pack**: All `ICON_NAMES` draw cleanly inside the 16×16 grid and render at `currentColor` with `image-rendering: pixelated`.
- **Custom Icon Pack Mode**: Settings -> General -> **Icon pack** switches between `Default` and `Custom`, persisted inside workspace preferences (`pxlb.studio.prefs.v2`) and stored custom raster maps (`pxlb.studio.customIcons.v1`).
- **Import Options**:
  - **Import image files...**: Batch-picks multiple `.png`/`.jpg`/`.webp`/`.gif` files and matches filenames + common aliases (e.g. `brush.png`, `settings.png` -> `gear`, `flip_h.png` -> `flip-h`, `pan.png` -> `hand`, `bucket.png` -> `fill`).
  - **Import folder...**: Picks a theme/images folder (`webkitdirectory`) such as `Pixquare/themes/Custom/images/`, scanning relative paths safely.
  - **Import ZIP...**: Parses `.zip` icon pack archives supporting both stored (`method 0`) and raw RFC-1951 deflate (`method 8`) entries, matching nested `images/<name>.<ext>` files.
  - **Per-slot replacement**: Search/filter any `IconName` slot to replace or clear its custom raster glyph individually.
- **Export ZIP**: **Export ZIP...** bundles customized icon glyphs into `pxlb-custom-icons.zip` under `images/<name>.<ext>`.
- **Validation & Safety Limits**: Rejects path traversal (`..`), absolute/drive paths, control characters, `.svg`/non-raster payloads, oversized entries (`512 KB`), total archive overflow (`8 MB`), entry-count caps (`256`), and non-matching magic bytes; re-rasterizes decoded browser images up to `64×64` PNG data URLs and falls back cleanly to Default SVGs for uncustomized slots.

## D. Coverage
All studio chrome goes through `<Icon name="..." />` inside `<IconPackProvider mode={...} customIcons={...}>`:
- Tool rail (`move`, `brush`, `eraser`, `line`, `rect`, `ellipse`, `selection`, `fill`, `eyedropper`, `liquify`, `hand`).
- Top HUD (`gallery`, `new`, `save`, `export`, `gear`, `undo`, `redo`).
- Additional tools, floating panel grip/close, handy joystick, color picker chrome, timeline, layers, onion skin, palette, context rail, tileset panel (`edit`, `merge`), gallery, and settings.

## E. User Workflow
1. Open **Settings -> General -> Icon pack**.
2. Import named images, pick a custom icon folder, import a `.zip` icon pack, or replace individual slots.
3. The studio switches to **Custom**, updates matching chrome buttons immediately, persists across reloads, and exports via **Export ZIP...** or restores defaults via **Reset custom icons**.

## F. Technical Implementation
- `apps/studio-web/src/editor/icons.tsx` — unified 16×16 glyph table, `ICON_NAMES`, `Icon`, `IconPackProvider`.
- `apps/studio-web/src/editor/iconPacks.ts` — alias matching, safe entry path & magic-byte validation, file/folder/ZIP import, ZIP export, localStorage persistence.
- `apps/studio-web/src/editor/pxFormat.ts` & `apps/studio-web/src/editor/formats.ts` — shared RFC-1951 `deflateRawDecompress` with bounded archive limits in `decodeZipArchive`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — General tab Icon pack manager UI.

## G. Testing
- **Unit** (`apps/studio-web/src/editor/icons.test.ts`): validates 16×16 glyph bounds, filename aliases, path traversal/SVG rejection, Files folder (`webkitRelativePath`) import, raw-deflate & stored ZIP export/import roundtrips, entry limits, and `IconPackProvider` fallback rendering.
- **Playwright** (`apps/studio-web/e2e/icon-pack.spec.ts`): verifies default SVG pack rendering, batch file upload, compressed `.zip` import with unsafe-entry filtering, per-slot replacement, `.zip` export download, reload persistence, Tileset rename/merge icon overrides, mobile horizontal overflow checks, and reset.

## H. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Browser security requires selecting the folder or `.zip` archive explicitly through the file/folder picker rather than silently reading the OS filesystem path without user action.
