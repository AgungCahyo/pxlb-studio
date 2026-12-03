# Dual Output 2D & 3D System — Implementation Report

## Summary of Implemented Work

1. **Backward-Compatible Document Metadata (`packages/document/src/types.ts`, `apps/studio-web/src/editor/three/settings.ts`, `apps/studio-web/src/editor/persistence.ts`)**:
   - Added optional `Project3DSettings` (`threeD`) on `ProjectDocument` with `normalizeProject3DSettings` and material finish presets (`matte`, `satin`, `gloss`, `metallic`).
   - Preserved full backward compatibility in `deserializeDocument` for existing saved documents and cloud sync payloads.

2. **True Pixel-Driven 3D Geometry Engine (`apps/studio-web/src/editor/three/geometryBuilder.ts`)**:
   - Implemented greedy-meshed extruded solids, per-layer Z-depth stacks (`extractVisibleLayersFor3D`), and face-culled/beveled voxel grids from actual `ProjectDocument` RGBA buffers (`alpha === 0` yields zero geometry, linear-sRGB vertex colors, opaque + translucent passes).

3. **Non-Destructive Dual Workspace & Interactive 3D Preview (`App.tsx`, `TopHudBar.tsx`, `ThreeCanvasViewport.tsx`, `styles.css`)**:
   - Preserved the mounted `<main className="viewport">` and `<canvas data-testid="editor-canvas">` across all view modes (`2d`, `split`, `3d`).
   - Added live artwork synchronization, Perspective/Orthographic toggle, OrbitControls, `RoomEnvironment` studio lighting, software-WebGL protection + fallback UI, frame playback, and collapsible Studio-themed 3D controls.

4. **Independent 3D `.glb` Export & Community Dual-Output Publishing (`export3d.ts`, `useExportImportController.ts`, `ExportModal.tsx`, `publishForm.ts`, `useCommunityBridge.ts`, `CommunityBridge.tsx`)**:
   - Added independent `.glb` glTF 2.0 binary export in both the 3D viewport HUD and Export Modal's `3D Model (.glb)` tab.
   - Added `2D` / `2D + 3D` / `3D` output selection in the Community Publish dialog, attaching `model3d` (`.glb`) and normalized `threeDSettings` while preserving strict 2D payload compatibility.

5. **Localization & Verification**:
   - Localized all HUD, 3D preview, export, and Community dual-output strings across all 14 supported Studio languages.
   - Added unit tests (`geometryBuilder.test.ts`, `settings.test.ts`, `contract.test.ts`, `locale.test.ts`) and Playwright E2E coverage (`DUAL-2D3D-001`, `DUAL-2D3D-002`, `BEVEL-ML-001`, `HYBRID-2D3D-001`, `THREE-UX-001` in `editor.spec.ts`).

6. **Viewport-First Workspace Simplification**:
   - Replaced the earlier crowded multi-row 3D control dock with `ThreeBottomBar.tsx` (compact 2-row Primary dock) and `ThreeSidePanel.tsx` (collapsible Character/Parts Inspector + hidden-by-default Advanced Technical drawer). See `docs/implementations/3D-WORKSPACE-SIMPLIFICATION-REPORT.md` and `docs/architecture/PXLB-STUDIO-3D-OUTPUT-ARCHITECTURE.md`.

7. **Volumetric 2D-to-3D Character Reconstruction**:
   - Added additive `CharacterReconstructionConfig` schema & layer-cleanup rules (`@pxlb/document`, `settings.ts`).
   - Built `characterAnalysis.ts` (single-layer and multi-layer anatomical segmentation for Hat, Head, Eyes, Nose, Mustache, Mouth, Torso, Arms, Legs, Shoes, plus uniform paper detection and the 32x32 Explorer benchmark sprite) and `characterBuilder.ts` (canonical head-scaled proportions, overhanging Hat brim, forward Shoe toes, `+Z` Nose/Mustache protrusions, front-only Eyes, non-mirrored side/back colors, and continuous trim bands).
   - Added the guided Character & Parts inspector (`CharacterReconstructionSection.tsx`) with interactive 2D segmentation map, style presets (`Rounded Toy`, `Blocky Toy`, `Voxel Hero`), per-part controls, and the `Back` (`360°`) camera angle preset across all 14 locales, verified with `characterReconstruction.test.ts` and `CHAR-3D-001`.
