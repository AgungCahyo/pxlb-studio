# PXLB Studio — Major Pixel to 3D Workspace Migration Report

**Project:** PXLB Studio  
**Scope:** Two-Workspace Migration (`Classic 2D` & `Pixel to 3D`), Shared Volumetric Document Workflow, Contextual Onion Skin & Reconstruction Controls, Legacy Procedural 3D Removal  
**Status Summary:** Architecture overhaul **IMPLEMENTED**, unit/typecheck/boundary suite **VERIFIED**, production bundle build **VERIFIED**, Playwright E2E volumetric & workspace suites **VERIFIED** (`PLAYWRIGHT_3D_EXPECT_DISABLED=1` production build check **PARTIALLY VERIFIED** — dev branch verified; disabled-flag rebuild not run).

---

## 1. Architecture Before vs. After

### Before
- Three top-level modes: `'2d' | 'split' | '3d'`.
- Standalone `'3d'` hid the drawing canvas (`contextOpen: false`), relied on `ThreeSidePanel` / `ThreeBottomBar` / `VolumetricSideControls` and procedural 2D-to-3D extrusions (`geometryBuilder.ts`, `bevel.ts`, `inflate.ts`, `lathe.ts`, `characterBuilder.ts`, worker pipeline), and leaked `threeDRoles` badges inside Classic 2D layer items.

### After (`VERIFIED`)
- **Two Workspaces Only**: `WorkspaceViewMode = '2d' | '3d'` (`apps/studio-web/src/editor/config/bottomDockLayout.ts`, `featureFlags.ts`). Legacy `'split'` deep links or saved state normalize safely to `'3d'` when 3D is enabled or `'2d'` when disabled.
- **Classic 2D (`'2d'`)**:
  - Preserves traditional pixel-art editor (canvas, layers, timeline, palette, effects, selections, `.pxlb`/`.px` I/O).
  - Completely isolates all Pixel to 3D UI (`px3d-canvases-panel`, `px3d-minimap`, `px3d-contextual-bar`, `px3d-palette-bar`, `three-preview-pane`, Onion Skin overlay) and avoids loading the lazy `ThreeCanvasViewport` chunk.
  - Removed `threeDRoles` / `.layer-three-badge` indicators from Classic 2D `TimelinePanel.tsx`.
  - Preserves existing `documentModel.volumetric` data non-destructively across `2d <-> 3d` transitions.
- **Pixel to 3D (`'3d'`) — Chickxel-Inspired 3-Zone Authoring Environment**:
  - **Left (`PixelTo3dCanvasesPanel.tsx`)**: All 6 orthographic faces (`Front`, `Back`, `Left`, `Right`, `Top`, `Bottom`) rendered from `documentModel.volumetric` with live `<canvas>` thumbnails (`extractVolumetricFacePreviewRgba`), axis + resolution labels, plain-text provenance (`Drawn`, `Auto mirror`, `Empty`), an interactive SVG unfolded-net **Mini-map** (`px3d-minimap`), and shared `W × H × D` `NumericInput`s (`vol-dim-width`, `vol-dim-height`, `vol-dim-depth`).
  - **Center (Shared Drawing Engine)**: Reuses `#editor-canvas`, floating tool/context rails (`contextOpen: true` in `'3d'`), selection/fill/shape/brush/undo/redo tools, Multi-View Onion Skin overlay (`volumetric-cross-view-overlay`), and compact palette bar (`px3d-palette-bar`). Drawing mutates only the active volumetric face buffer without modifying Classic 2D layers/frames.
  - **Right (`ThreeCanvasViewport.tsx`)**: Single Three.js WebGL preview consuming `documentModel.volumetric` via `meshVoxelModelGreedy` + `buildThreeGroupFromDualPass`, supporting raycast click-to-select faces (`rayNormalToVolumetricFaceId`), camera angle presets, perspective/ortho toggle, grid, axes, model toggle, 90° rotation, auto-rotate, wireframe, surface finish presets (`matte/satin/gloss/metallic`), stats (`three-preview-stats`), and `.glb` export.
  - **Bottom (`PixelTo3dContextualBar.tsx`)**: Active face actions (`Visible`, `Mirror`, `Materialize`, `Clear`), Onion Skin toggle + quick presets (`Off`, `Adjacent`, `Opposite`, `All`, `X/5 ▾` portal popover with opacity slider `10..75%`, alignment guides toggle, per-face visibility checkboxes), and reconstruction controls (`Visual Hull` / `Carve & Fill`, `Hollow` / `Solid` / `Shell` + thickness, `colorConflictRule`, `Auto-mirror`, `Alpha shell`, sync status readout, `Reconstruct`).
  - **Mobile (`390×844`)**: `px3d-mobile-submode` toggles between `Draw Surface` (with compact `SixFaceSwitcherStrip` `is-mobile`) and full-viewport `3D Preview`, with portal popovers kept within viewport bounds.

---

## 2. Key Modified, Added & Removed Files

### Added
- `apps/studio-web/src/editor/volumetric/components/PixelTo3dCanvasesPanel.tsx` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/editor/volumetric/components/PixelTo3dContextualBar.tsx` (`IMPLEMENTED`, `VERIFIED`)

### Modified Core Architecture & Styling
- `apps/studio-web/src/editor/config/bottomDockLayout.ts`, `featureFlags.ts`, `workspaceProfiles.test.ts` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/App.tsx`, `apps/studio-web/src/styles.css` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx`, `mobile/MobileTopBar.tsx`, `TimelinePanel.tsx`, `ThreeCanvasViewport.tsx`, `components/usePopoverDismiss.ts` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/editor/volumetric/faceCanvasBridge.ts`, `crossViewOverlay.ts`, `SixFaceSwitcherStrip.tsx`, `faceCanvasBridge.test.ts`, `crossViewOverlay.test.ts` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/editor/locale.ts`, `locales/extraKeys.ts` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/editor/three/export3d.ts`, `controllers/useExportImportController.ts`, `community/useCommunityBridge.ts`, `components/ExportModal.tsx` (`IMPLEMENTED`, `VERIFIED`)
- `apps/studio-web/src/editor/components/pages/landing/landingCopy.ts` (exported `HeroStageId`) (`IMPLEMENTED`, `VERIFIED`)

### Deleted Legacy Procedural 3D Modules (16 files)
- `apps/studio-web/src/editor/components/workspace/ThreeSidePanel.tsx`
- `apps/studio-web/src/editor/components/workspace/ThreeBottomBar.tsx`
- `apps/studio-web/src/editor/components/workspace/CharacterReconstructionSection.tsx`
- `apps/studio-web/src/editor/volumetric/components/VolumetricSideControls.tsx`
- `apps/studio-web/src/editor/three/geometryBuilder.ts` & `geometryBuilder.test.ts`
- `apps/studio-web/src/editor/three/snapshotBuilder.ts`
- `apps/studio-web/src/editor/three/threeWorker.ts` & `threeWorkerClient.ts`
- `apps/studio-web/src/editor/three/characterAnalysis.ts`, `characterBuilder.ts`, & `characterReconstruction.test.ts`
- `apps/studio-web/src/editor/three/bevel.ts`, `inflate.ts`, `lathe.ts`, `colorMath.ts`
- *Retained intentionally*: `baseLayerDetection.ts` (consumed by `faceCanvasBridge.ts`) and `settings.ts` / `settings.test.ts` (legacy `.pxlb` deserialization normalization).

### Updated E2E Suites
- `apps/studio-web/e2e/volumetric-workflow.spec.ts`
- `apps/studio-web/e2e/volumetric-onion-visual.spec.ts`
- `apps/studio-web/e2e/three-d-production-flag.spec.ts`
- `apps/studio-web/e2e/ia-consolidation.spec.ts`
- `apps/studio-web/e2e/adaptive-workspace-panels.spec.ts`
- `apps/studio-web/e2e/editor.spec.ts` (`PX3D-001`, `PX3D-002`)

---

## 3. Issues Found & Resolved During Verification
1. **ContextActionRail Visibility in Pixel to 3D**: `bottomDockLayout.ts` previously initialized `contextOpen: !is3d` from the old inspect-only 3D mode, hiding shape/brush sub-tools (`shape-mode-ellipse-filled`, etc.). Updated to `contextOpen: true` for both workspaces (desktop `.view-3d` reserves `--px3d-right-rail: 48px`).
2. **Onion Skin Popover Dismiss & Slider Scale**: `PixelTo3dContextualBar.tsx` initially gated `createPortal` on non-null `popoverPos` while `usePopoverDismiss.ts` cached `popoverRef.current` on initial open commit, causing outside-click dismissal on inner clicks. Mounted the portal immediately, read `popoverRef.current` dynamically in `usePopoverDismiss.ts`, and aligned the opacity slider scale (`10..75%`, step `5`) with `SixFaceSwitcherStrip.tsx`.
3. **1280px Contextual Bar Horizontal Clipping**: Long checkbox labels (`Mirror omitted opposite faces`, `Preserve translucent voxels`) and button padding initially pushed the right-most `Reconstruct` button partially past `1280px` width. Shortened display labels with full `title`/`aria-label` attributes and tightened `.px3d-contextual-bar` spacing so all controls remain unclipped at `1280px`.

---

## 4. Verification Results

| Check / Suite | Command / Scope | Outcome | Status |
|---|---|---|---|
| Typecheck, Boundary Guard & Unit Tests | `npm run check` (`tsc` monorepo + web, `guard:boundaries`, `vitest run`) | **76 files / 477 tests passed** | `VERIFIED` |
| Production Build | `npm run build` (`vite build && node scripts/vercel-output.mjs`) | **262 modules built in 1.10s** | `VERIFIED` |
| Volumetric Workflow & Visual E2E | `volumetric-workflow.spec.ts`, `volumetric-onion-visual.spec.ts` | **4 / 4 passed** (desktop & mobile `390×844`) | `VERIFIED` |
| Production Flag E2E (dev branch) | `three-d-production-flag.spec.ts` (against live dev server) | **1 / 1 passed** (dev assertions) | `PARTIALLY VERIFIED` (`PLAYWRIGHT_3D_EXPECT_DISABLED=1` production flag build not separately executed) |
| Workspace IA & Adaptive Panels E2E | `ia-consolidation.spec.ts`, `adaptive-workspace-panels.spec.ts` | **7 / 7 passed** | `VERIFIED` |
| Classic 2D + Pixel to 3D Editor E2E | `editor.spec.ts -g "places the ten workspace areas\|during mouse drag\|flood fill\|PX3D-"` | **5 / 5 passed** (remaining unrelated `editor.spec.ts` tests not run) | `VERIFIED` (scoped) |
| Visual Inspection | Screenshots reviewed: `desktop-pixel-to-3d.png`, `mobile-390x844.png`, `right-all-refs.png` | Clean 3-zone alignment, unclipped contextual bar, Onion Skin projection & mobile submodes | `VERIFIED` |
