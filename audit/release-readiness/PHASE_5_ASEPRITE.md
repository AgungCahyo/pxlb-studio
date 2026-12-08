# PHASE 5 AUDIT & IMPLEMENTATION REPORT — ASEPRITE 1.3 TILEMAP INTEROP

**Status**: VERIFIED & COMPLETE  
**Auditor/Implementer**: Senior Software Engineer / Binary Format & Interop  
**Timestamp**: 2026-12-08  
**Scope**: Bidirectional `.aseprite` / `.ase` binary interoperability for Aseprite 1.3 Tilesets (`0x2023`), Tilemap Layers (`0x2004` layerType `2`), and Tilemap Cels (`0x2005` celType `3` with D4 flip/rotation bitmasks).

---

## 1. Executive Summary

Phase 5 completes binary round-trip support for **Aseprite 1.3 Tilemap & Tileset chunks** in `/apps/studio-web/src/editor/formats.ts`:
- `encodeAsepriteBytes` serializes tilesets into chunk `0x2023` (tiles RGBA compressed via zlib, `baseIndex = 1`, flags `2 | 4`), tilemap layers into chunk `0x2004` (`layerType = 2`, trailing `tilesetIndex` `DWORD`), and tilemap grids into chunk `0x2005` (`celType = 3`, 32-bit tile entries encoding tile index + full D4 bijection masks `0x80000000`, `0x40000000`, `0x20000000`).
- `decodeAsepriteDocument` parses chunk `0x2023` (supporting 32-bit RGBA, 16-bit grayscale-alpha, and 8-bit indexed pixel depths), `layerType === 2`, and `celType === 3`, reconstructing `TilesetSourceAsset`, `TilesetAsset`, and `TilemapProjectData` cleanly into PXLB Studio's unified document model.
- Incomplete or malformed `0x2023` tileset chunks and corrupt compressed `celType === 3` payloads are isolated in guarded bounds checks and push diagnostic warnings without crashing import workflows.

---

## 2. Implementation Details

### 2.1 Binary Encoder (`encodeAsepriteBytes`)
- Emits `0x2023` chunks for each `TilesetAsset`, compositing tile definitions onto contiguous `tileCount * tw * th * 4` RGBA strips with `tileIndex = 0` reserved for transparent/empty cells (`baseIndex = 1`).
- Emits `0x2004` layers with `layerType = 2` and `tilesetIndex = 0` after classic raster/group layers.
- Emits `0x2005` `celType = 3` chunks using 32-bit bits-per-tile, explicit tile/flipX/flipY/diagonal bitmasks (`0x1fffffff`, `0x80000000`, `0x40000000`, `0x20000000`), and zlib-compressed grids.
- Maps all 8 elements of the D4 symmetry group bijectively using `flipX`, `flipY`, and `rotation` (encoding 180°/270° via parity inversion + diagonal flag).

### 2.2 Binary Decoder (`decodeAsepriteDocument`)
- Parses `0x2023` headers with strict `b + 34 <= cEnd` bounds validation and optional external-link skip (`tsFlags & 1`).
- Packs decoded tile strips into canonical `TilesetSourceAsset` PNGs and `TilesetAsset` definitions.
- Separates tilemap layers (`layerType === 2`) into `doc.tilemap.layers`, automatically synthesizing a fallback classic `Layer 1` raster layer whenever an imported `.aseprite` file contains exclusively tilemap layers so `assertValidDocument(doc)` succeeds unconditionally.
- Decodes `celType === 3` (`8`, `16`, or `32` bits per tile) using unsigned shifts (`>>> 0`) so sign-bit bitmask `0x80000000` is decoded accurately across all 8 D4 states.
- Emits `/tilemap/i` warnings on truncated headers (`b + 34 > cEnd`) or invalid zlib payloads, maintaining 100% compatibility with existing `phase2Workflow.test.ts` expectations.

---

## 3. Verification Results

1. **Binary Round-Trip Unit Suite** (`apps/studio-web/src/editor/asepriteTilemap.test.ts`):
   - `round-trips tileset pixels, tilemap layers, and all D4 flip/rotation bitmasks`: PASSED.
   - `gracefully warns and skips corrupted tileset chunk 0x2023 without crashing`: PASSED.
   - Verified all 8 D4 cell states (`0°`, `flipX`, `flipY`, `90°`, `180°`, `270°`, `flipX+90°`, `flipX+270°`) and extracted RGBA pixel fidelity.

2. **Workflow Regression Suite**:
   - `apps/studio-web/src/editor/phase2Workflow.test.ts`: 4/4 PASSED (including truncated `0x2023` warning assertion).
   - `apps/studio-web/src/editor/phase3Workflow.test.ts`: 3/3 PASSED.
