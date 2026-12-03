# PXLB Studio — 3D Workspace Simplification & Configuration Refactoring Report

## A. Architecture

The monolithic 3D control dock inside `ThreeCanvasViewport.tsx` was decomposed into focused, viewport-first UI modules while keeping the underlying `@pxlb/document` schema, `.pxlb` persistence, Web Worker geometry compiler (`geometryBuilder.ts`), and `.glb` exporter (`export3d.ts`) intact:

- **`apps/studio-web/src/editor/components/workspace/ThreeCanvasViewport.tsx`**:
  - Retains WebGL stage lifecycle (`OrbitControls`, `RoomEnvironment`, `PerspectiveCamera` / `OrthographicCamera`, shadow/grid helpers), Web Worker async geometry builds (`buildDocument3DModelAsync`), fast material-only updates (`roughness`, `metalness`, `wireframe`), undo/redo coalesced setting handlers, and `.glb` download trigger.
  - Renders an unboxed frosted telemetry readout (`three-stats-readout`), viewport angle preset strip (`three-angle-hero | front | side | top`), and translucent action strip (`Reset View`, `Persp/Ortho`, `Auto-Rotate`, `Grid`, `Export .glb`, and `Panel` toggle `three-controls-toggle`) directly on `.three-stage-wrap`.
- **`apps/studio-web/src/editor/components/workspace/ThreeBottomBar.tsx`**:
  - Compact 2-row bottom control dock (`data-testid="three-control-dock"`).
  - Houses only Primary controls (Workflow, 3D Style / Base Style, Depth, single contextual style parameter, Finish, Bevel enable toggle, Hide Base toggle, conditional multi-frame Playback + `F{current}/{total}` counter) and Progressive-Disclosure triggers (`Parts` in Object mode, `Advanced`).
- **`apps/studio-web/src/editor/components/workspace/ThreeSidePanel.tsx`**:
  - Collapsible contextual inspector & advanced drawer (`data-testid="three-side-panel"`).
  - Docks right (`282px`) in desktop `3D` view and stacks cleanly below `.three-stage-wrap` in `2D+3D` split mode and narrow viewports (`<= 960px`).
  - Sections inside `.three-side-panel-scroll`:
    1. **Character & Parts Inspector** (`data-testid="three-roles-panel"`): `Auto-Detect Parts`, `Reset Parts`, layer role chip strip (`three-role-select-*`), and contextual `three-part-inspector` showing only fields relevant to the selected role (`part`, `surface-detail`, `exclude`, or `inherit`).
    2. **Object Panel Hint**: Quick navigation to `Parts` or `Advanced` if opened manually in Object mode before either sub-drawer is enabled.
    3. **Advanced Drawer** (`data-testid="three-advanced-panel"`, hidden by default): `Surface & Material`, `Bevel Geometry` (including `Bevel+` multi-level cards & Custom Curve SVG editor), contextual `Generator Parameters` (`Inflate` / `Lathe`), and contextual `Part Transform` (`Offset X`, `Offset Y`, `Tilt`).
- **Localization**: Added 13 `three.*` keys across `apps/studio-web/src/editor/locales/extraKeys.ts` and all 13 translated locale files (`extraDe.ts` through `extraZhHant.ts`), verified by `locale.test.ts` (`UIW-LOC-001`).

---

## B. UX & Progressive Disclosure

1. **Viewport-First Defaults**:
   - **Object Workflow (`workflow === 'object'`)**: Opens with `sidePanelOpen = false` and `advancedTechOpen = false`, leaving only the 2-row bottom bar below the 3D canvas. Measured in Playwright (`THREE-UX-001`) at `1280×800`, `.three-webgl-stage` occupies **> 65%** of `.three-preview-pane` height.
   - **Character Workflow (`workflow === 'character'`)**: Automatically opens `.three-side-panel` showing layer parts and the contextual Part Inspector while keeping the Technical Advanced drawer hidden until explicitly requested.
2. **Contextual Part Inspector Filtering**:
   - Selecting `part` reveals: `Shape` (`extruded | inflate | lathe | voxels`), `Z Offset`, `Thickness` (`depthScale`), `Back Side` (`backSourceLayerId`), and `Mirror X`.
   - Selecting `surface-detail` reveals: `Attach To` (`targetLayerId`) and `Projection` (`front-only | both | back-only`).
   - Selecting `exclude` displays an exclusion hint with zero geometry/projection clutter.
   - Selecting `inherit` displays an inheritance hint and one-click `Make 3D Part` (`three-promote-part-*`).
3. **Responsive Layout (`apps/studio-web/src/styles.css`)**:
   - Below `680px` (mobile), `.three-bottom-row` keeps Row 1 and Row 2 as two single-line horizontally scrollable rows (`flex-wrap: nowrap; overflow-x: auto; justify-content: flex-start`) instead of wrapping into 5+ stacked vertical rows, preserving generous mobile 3D stage height while `.three-btn-label-hide-sm` compresses top-overlay icon actions to icons.

---

## C. Configuration Reference (`Project3DSettings`, `BevelSettings`, `Layer3DRoleConfig`)

| Setting Path | Type | Default | UI Location / Tier | Visibility Condition |
|---|---|---|---|---|
| `workflow` | `'object' \| 'character'` | `'object'` | Bottom Bar Row 1 (`three-workflow-*`) | Always |
| `generator` / `mode` | `'extruded' \| 'inflate' \| 'lathe' \| 'voxels' \| 'layered'` | `'extruded'` | Bottom Bar Row 1 (`three-mode-*`) | Always |
| `extrusionDepth` | `number` (`0.2..6.0`) | `1.5` | Bottom Bar Row 1 (`three-depth-slider`) | Always |
| `layerSpacing` | `number` (`0.1..3.0`) | `0.7` | Bottom Bar Row 1 (`three-layer-spacing-slider`) | `generator === 'layered'` |
| `inflateCurve` | `'sphere' \| 'pillow' \| 'dome'` | `'sphere'` | Bottom Bar Row 1 (`three-inflate-curve-*`) | `generator === 'inflate'` |
| `latheAxisX` | `number \| null` | `null` | Bottom Bar Row 1 (`three-lathe-axis-*`) & Side Panel Advanced (`three-lathe-axis-slider`) | Axis Center/Mirror in Bottom Bar when `generator === 'lathe'`; numeric slider in Advanced when Lathe/Mirror active |
| `finish` | `'matte' \| 'satin' \| 'gloss' \| 'metallic'` | `'satin'` | Bottom Bar Row 2 (`three-finish-*`) | Always |
| `bevel` / `bevelSettings.enabled` | `boolean` | `true` | Bottom Bar Row 2 (`three-bevel-toggle`) | `generator` in `'extruded' \| 'layered' \| 'voxels'` |
| `excludePaperBackground` | `boolean` | `false` | Bottom Bar Row 2 (`three-exclude-base-toggle`) | Always |
| `surfaceMode` | `'vertex' \| 'texture'` | `'vertex'` | Side Panel → Advanced (`three-surface-mode-*`) | Advanced open |
| `roughness` | `number` (`0..1`) | `0.56` (`satin`) | Side Panel → Advanced (`three-roughness-slider`) | Advanced open |
| `metalness` | `number` (`0..1`) | `0.04` (`satin`) | Side Panel → Advanced (`three-metalness-slider`) | Advanced open |
| `bevelSettings.mode` | `'pixel' \| 'smooth'` | `'pixel'` | Side Panel → Advanced (`three-bevel-mode-*`) | Advanced open & Bevel active |
| `bevelSettings.levelPreset` | `'single' \| 'double' \| 'triple' \| 'custom'` | `'single'` | Side Panel → Advanced (`three-bevel-level-*`) | Advanced open & Bevel active |
| `bevelSettings.profile` | `'chamfer' \| 'rounded' \| 'concave' \| 'convex' \| 'custom'` | `'chamfer'` | Side Panel → Advanced (`three-bevel-profile-*`) | Advanced open & Bevel active |
| `bevelSettings.width` | `number` (`0.08..1.8`) | `0.36` | Side Panel → Advanced (`three-bevel-width-slider`) | Advanced open & Bevel active |
| `bevelSettings.depth` | `number` (`0.08..0.85`) | `0.38` | Side Panel → Advanced (`three-bevel-depth-slider`) | Advanced open & Bevel active |
| `bevelSettings.segments` | `number` (`1..12`) | `2` | Side Panel → Advanced (`three-bevel-segments-slider`) | Advanced open & Bevel active |
| `bevelSettings.previewQuality` | `'draft' \| 'balanced' \| 'high'` | `'balanced'` | Side Panel → Advanced (`three-bevel-quality-*`) | Advanced open & Bevel active |
| `bevelSettings.levels` / `customCurve` | `BevelLevelConfig[]` / `BevelCurvePoint[]` | 1 level / 5 pts | Side Panel → Advanced → `Customize Bevel...` (`three-bevel-advanced-panel`) | Bevel+ sub-drawer expanded |
| `inflateSmoothness` | `number` (`0..1`) | `0.35` | Side Panel → Advanced (`three-inflate-smoothness`) | Advanced open & Inflate active |
| `inflateBothSides` | `boolean` | `true` | Side Panel → Advanced (`three-inflate-both-sides`) | Advanced open & Inflate active |
| `backFaceMode` | `'mirror' \| 'solid-edge'` | `'mirror'` | Side Panel → Advanced (`three-backface-*`) | Advanced open & Inflate active |
| `latheSegments` | `number` (`6..48`) | `24` | Side Panel → Advanced (`three-lathe-segments`) | Advanced open & Lathe/MirrorX active |
| `layerRoles[id].role` | `'inherit' \| 'part' \| 'surface-detail' \| 'exclude'` | `'inherit'` | Side Panel → Parts (`three-role-select-*`) | Character mode or Parts open |
| `layerRoles[id].generator` | `ThreeDGeneratorKind \| undefined` | `undefined` | Side Panel → Part Inspector (`three-part-generator-*`) | Selected layer `role === 'part'` |
| `layerRoles[id].zOffset` | `number` (`-2.0..2.0`) | `0` | Side Panel → Part Inspector (`three-role-zoffset-*`) | Selected layer `role === 'part'` |
| `layerRoles[id].depthScale` | `number` (`0.3..2.2`) | `1.0` | Side Panel → Part Inspector (`three-role-depthscale-*`) | Selected layer `role === 'part'` |
| `layerRoles[id].backSourceLayerId` | `Id \| undefined` | `undefined` | Side Panel → Part Inspector (`three-part-backsource-*`) | Selected layer `role === 'part'` |
| `layerRoles[id].mirrorX` | `boolean` | `false` | Side Panel → Part Inspector (`three-part-mirrorx-*`) | Selected layer `role === 'part'` |
| `layerRoles[id].targetLayerId` | `Id \| undefined` | `undefined` | Side Panel → Part Inspector (`three-detail-target-*`) | Selected layer `role === 'surface-detail'` |
| `layerRoles[id].projectionSide` | `'front-only' \| 'both' \| 'back-only'` | `'front-only'` | Side Panel → Part Inspector (`three-detail-side-*`) | Selected layer `role === 'surface-detail'` |
| `layerRoles[id].offsetX` | `number` (`-4..4`) | `0` | Side Panel → Advanced → Part Transform (`three-part-offsetx-*`) | Advanced open & Character + `role === 'part'` |
| `layerRoles[id].offsetY` | `number` (`-4..4`) | `0` | Side Panel → Advanced → Part Transform (`three-part-offsety-*`) | Advanced open & Character + `role === 'part'` |
| `layerRoles[id].tiltDeg` | `number` (`-45..45`) | `0` | Side Panel → Advanced → Part Transform (`three-part-tilt-*`) | Advanced open & Character + `role === 'part'` |
| Ephemeral Preview State (`wireframe`, `autoRotate`, `showGrid`, `cameraMode`, `cameraPreset`) | Local React state | `false / false / true / 'perspective' / 'hero'` | Viewport Top Overlay (`three-top-overlay`) & Advanced (`three-wireframe-toggle`) | Not stored on `ProjectDocument` |

---

## D. Compatibility & Hidden-Value Preservation

- **Format Version**: `PROJECT_FORMAT_VERSION` remains `1`.
- **Legacy v1 Documents**: `deserializeDocument` passes `parsed.threeD` through `normalizeProject3DSettings`, cleanly backfilling defaults for documents created before `generator`, `workflow`, `surfaceMode`, `bevelSettings`, `inflate*`, `lathe*`, or `layerRoles` existed while honoring legacy `mode` and `bevel: false`.
- **No Hidden Reset on UI Switching**:
  - `syncSettingsWithGenerator(settings, generator)` updates only `generator` and coarse `mode`, preserving `bevelSettings`, `inflateCurve`, `inflateSmoothness`, `inflateBothSides`, `latheSegments`, `latheAxisX`, `backFaceMode`, `surfaceMode`, `roughness`, `metalness`, and `layerRoles`.
  - Switching between `'object'` and `'character'` workflows changes only `workflow`, preserving customized `layerRoles` across reloads and `.pxlb` roundtrips.
  - Verified directly by unit tests in `apps/studio-web/src/editor/three/settings.test.ts` and E2E test `THREE-UX-001` in `apps/studio-web/e2e/editor.spec.ts`.

---

## E. Verification Summary

- `npm run check`: **PASS** (`tsc` clean across root & `apps/studio-web`, boundary guard `0` violations, **59 Vitest files / 421 tests passed** including `settings.test.ts`, `geometryBuilder.test.ts`, and `locale.test.ts`).
- `compile_applet` & `lint_applet`: **PASS**.
- `npm run build:web`: **PASS** (`vite build` + Vercel output build succeeded cleanly).
- Playwright 3D E2E Suite (`DUAL-2D3D-001`, `DUAL-2D3D-002`, `BEVEL-ML-001`, `HYBRID-2D3D-001`, `THREE-UX-001` in `apps/studio-web/e2e/editor.spec.ts`): **5/5 PASS**.
- Visual audit screenshots verified at `1280×800` (Object, Character, Advanced) and `390×844` (Mobile).
