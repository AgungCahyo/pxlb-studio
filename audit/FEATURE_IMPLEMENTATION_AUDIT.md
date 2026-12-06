# Feature implementation audit — Studio

Community product features (feed, posts, comments, likes, bookmarks, profiles, search, activity, notifications, groups, challenges, messaging, and the Community publishing server) are **BLOCKED**. The Community repository was not available. Status below is the Studio client only.

## How status is assigned

| Status | Meaning in this audit |
|---|---|
| IMPLEMENTED | A code path exists and is referenced from the editor UI or from a controller `App.tsx` mounts. Runtime behavior was not exercised in a browser. |
| TESTED | Unit tests covering that module passed in `npm test` on 2026-12-06. This is not production verification. |
| PARTIALLY VERIFIED | Automated tests cover a slice (often with mocks). The production path was not executed. |
| VERIFIED | Not used. This audit did not drive the running app or the production hosts. |
| BLOCKED | The deciding code or service is outside this repository, or a live credentialed session would be required. |
| NOT IMPLEMENTED | No encoder, control, or state transition performs the feature. |

A previous handoff report is not evidence. A component file is not evidence unless a caller wires it.

## Feature table

| Feature | Status | Evidence |
|---|---|---|
| Brush, eraser, fill, line, shapes | IMPLEMENTED. Tool behavior has unit coverage in `toolInteractions.test.ts` and `pixquareTools.test.ts` (suite passed). Browser: not verified. | `ToolId` in `model.ts`. Strokes commit in `useStrokeEngine.ts`. Pointer entry in `usePointerAndGestureController.ts`. |
| Curve | IMPLEMENTED as a mode of the line tool, not a separate tool. | `useStrokeEngine.ts` curve mode. `e2e/line-curve-mode.spec.ts` exists and was **not** run. |
| Selection and transforms | IMPLEMENTED. Unit tests cover parts of transform math. | Selection kinds in `model.ts`. Move and transform commit through `usePointerAndGestureController.ts` and `useOverlaySessions.ts` into `pixquareTools.ts`. |
| Layers | IMPLEMENTED | `useLayerController.ts`, mounted from `App.tsx`. |
| Animation timeline | IMPLEMENTED | `useTimelineController.ts`, `TimelinePanel.tsx`. |
| Palette | IMPLEMENTED and TESTED for several palette file paths | `usePaletteController.ts`, `PalettePanel` in `FloatingPanels.tsx`. |
| Indexed and RGBA color modes | IMPLEMENTED | New-document choice in `TopHudBar.tsx`. Paint branches on `colorMode` in `useStrokeEngine.ts`. |
| Canvas resize | IMPLEMENTED | `resizeDocument` in `packages/document/src/document.ts`, called from `SecondaryToolsModalStack.tsx`. RAM tier caps the edge below the absolute 3000 ceiling. |
| Undo / redo | IMPLEMENTED and TESTED (`history.test.ts` passed). The stack is not a production-complete history system. | `history.ts` `MAX_HISTORY_STEPS = 32`. Selection, symmetry, and stats are outside the snapshot. See `STU-015`. |
| Save / load (gallery JSON) | IMPLEMENTED and TESTED at the codec (`model.test.ts` and the passing persistence tests). | `serializeDocument` / IndexedDB `saveProjectToStudioStorage`. |
| Autosave and recovery when IndexedDB opens | IMPLEMENTED. Recovery UI is wired to `initStudioStorage().recovery`. | `useStorageAndFileSync.ts` lines 1028–1052 and 1220–1264. |
| Recovery when IndexedDB cannot open | NOT IMPLEMENTED on the prompt path. A `sessionStorage` write exists and is not what startup reads. | `STU-004`. |
| `.px` import/export | IMPLEMENTED and lossy above 512 px and for guides, text, selection, and 3D settings. | `STU-002`. |
| Aseprite import | IMPLEMENTED, clamped to 512, groups skipped on encode. | `formats.ts` `decodeAsepriteDocument`. |
| PSD import | IMPLEMENTED for 8-bit RGB and grayscale only. Clamped to 512. | `formats.ts` lines 1954–1968. |
| PSD export | IMPLEMENTED for the active frame only. | `STU-017`. |
| Sprite-sheet import | IMPLEMENTED, clamped, frame count capped in the import controller. | `useExportImportController.ts`. |
| Raster drop (png, jpeg, gif, webp, bmp, svg-as-bitmap) | IMPLEMENTED | `imageDrop.ts`. |
| SVG export | NOT IMPLEMENTED | No SVG encoder. Dropped SVG files are drawn to a bitmap. Viewport SVG nodes are overlays. |
| Effects and lighting brushes | IMPLEMENTED. `effects.test.ts` and `lightingTools.test.ts` passed. Cache identity for large buffers is defective. | `EffectsPanel.tsx`, `applyEffectStack.ts`, `STU-001`. |
| Tileset | IMPLEMENTED | `tileset.ts`, `TilesetPanel.tsx`. |
| Text tool | IMPLEMENTED. `textTool.test.ts` passed. | Rasterize path in `SecondaryToolsModalStack.tsx` / `pixquareTools.ts`. |
| Floating panels | IMPLEMENTED. Placement unit tests passed. | `FloatingPanels.tsx`. |
| Workspace profiles | IMPLEMENTED. Profile tests passed. 3D profile is forced to `2d` when the flag is off. | `workspaceDefaults.ts`, `featureFlags.ts`. |
| 2D/3D view, character meshes, object meshes, GLB export | IMPLEMENTED in source. Hidden in production builds unless `NEXT_PUBLIC_PXLB_3D_ENABLED` is set. `.env.production` does not set it. Unit tests for flags, geometry, and character reconstruction passed. Production UI was not opened. | `featureFlags.ts` lines 96–108. `geometryBuilder.ts`, `characterBuilder.ts`, `export3d.ts` (`GLTFExporter`, `binary: true`). |
| Google Drive | IMPLEMENTED as a client. Live OAuth was not run. | `googleDriveSync.ts`. Firebase persistence prefers `browserLocalPersistence`. Production env leaves `VITE_FIREBASE_*` empty and the code imports `firebase-applet-config.json`. |
| Community handoff client | PARTIALLY VERIFIED. Contract and browser unit tests passed with mocks. Live `pxlb.fun` was not called. AES-GCM and single-use nonce consumption are **BLOCKED** (not in this repo). | `community/contract.ts`, `browser.ts`. |
| Publish client | IMPLEMENTED as a PNG upload, optional GLB when 3D is on. Server authorization **BLOCKED**. Onion-skin bug: `STU-003`. | `useCommunityBridge.ts`. |
| iCloud backup | NOT IMPLEMENTED | Destination label only. `STU-016`. |
| Marketplace | NOT IMPLEMENTED as a purchase or catalog flow in this repo. Landing copy describes a marketplace as later roadmap. That string was not treated as a shipped feature. | No checkout or catalog module in `apps/studio-web/src`. |

## Documented claims that the code does not support

These are mismatches found while reading code, not a line-by-line review of every doc.

| Claim seen in repo docs or UI copy | What the code does |
|---|---|
| Handoff descriptions that say Studio decrypts an AES-GCM payload | Studio posts a fragment UUID to `/api/studio/session` and stores the JSON tokens it gets back. There is no `crypto.subtle` call in `apps/studio-web/src`. |
| `guard:boundaries` as an architecture check (`npm run check` includes it) | The script exits 0 without reading source. |
| iCloud as a backup destination | Local library only. |
| `.px` as a full artwork file | Decode clamps to 512 and drops guides, text objects, selection, and `threeD`. |
| 3D as part of the default production editor | Flag default is off in production. The mesh code is still downloaded (`STU-013`). |
| `history.ts` as the history system described in `HISTORY_SYSTEM_SPEC.md` | The file itself says the full engine is future work. Spec text was not used as implementation evidence. |

## Mock and fake behavior

- Community unit tests and `e2e/production-workflow.spec.ts` mock `fetch` or Playwright routes. They do not prove `/api/studio/session` or `/api/studio/publish`.
- Landing gallery specimens are local images with attribution copy. They are not a live feed from `pxlb.fun`.
- No `throw new Error('not implemented')` stubs were found in `apps/studio-web/src`.
- `dangerouslySetInnerHTML`, `eval`, and `new Function` were not found in `apps/studio-web/src`.

## Edge cases the implementation does not support

- Importing a `.px`, `.ase`, or `.psd` wider or taller than 512 pixels without clipping.
- Re-decoding guides, text, selection, or 3D settings from `.px`.
- PSD files that are not 8-bit RGB or grayscale.
- Crash recovery UI when IndexedDB fails to open.
- Refreshing a Community access token from the committed production env (Supabase URL and anon key are absent). A host-level env var could still supply them. That host was not inspected.
- Retrying a handoff after a failed `POST /api/studio/session` on the same page load. The fragment is already gone (`STU-011`).
- Publishing the current frame without onion-skin ghosts while onion skin is enabled (`STU-003`).
- Correct effect output after a small edit on a buffer longer than 65,536 bytes (`STU-001`).
- Restoring a lost WebGL context in the 3D viewport by rebuilding programs and the environment map (`STU-012`).
