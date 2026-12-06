# Architecture audit — Studio

Community (`AgungCahyo/PXLAB`) is **NOT AUDITED**. This document covers `studio-engine-pxlb` / `AgungCahyo/pxlb-studio` only. The Studio side of the Community handoff is included because that code lives here.

## Actual architecture

PXLB Studio is a single-page Vite application. `main.tsx` always mounts `App`. `App` reads `window.location.pathname` through `resolveStudioRoute` and conditionally renders the landing page, dashboard, new-project page, legal pages, or the editor. There is no server runtime in this repository. `vercel.json` rewrites every path to `index.html`.

The editable artwork type is `ProjectDocument` in `@pxlb/document` (`packages/document/src/types.ts`, mutated in `packages/document/src/document.ts`). Pixel math that must not depend on React lives in `@pxlb/engine`. The editor adds a second live state object, `EditorSnapshot`, which is the document plus `activeLayerId` (`model.ts`). Selection masks, multi-axis symmetry, tool sessions, zoom, and pan sit in React state and are not fields of the saved document.

Persistence is local-first:

- IndexedDB database `pxlb-studio-db` (projects, trash, recovery, meta, timelapse) in `storage.ts`.
- A `localStorage` gallery mirror written on every IndexedDB save (`storage.ts` `saveProjectToStudioStorage`).
- Optional File System Access sync and optional Google Drive upload from `useStorageAndFileSync.ts`.
- Crash journal: 350ms after an edit, a full JSON snapshot is stored with `dirty: true`. Autosave, when enabled, writes the gallery about 900ms later and then clears recovery.

Rendering has four paths:

1. 2D canvas. `render.ts` uses a 2D context and `putImageData`. The interactive surface is the canvas in `App.tsx`.
2. Effect readback. `webglEffects.ts` runs glow, bloom, and chromatic glow on a hidden WebGL2 canvas when quality is `full`. CPU kernels in `effectKernels.ts` are the fallback and the draft path. Results are pixels, then drawn by the 2D canvas.
3. Editor Three.js viewport. Separate `WebGLRenderer` in `ThreeCanvasViewport.tsx`, mounted only when the 3D flag is on and the view is not `2d`. Meshes are derived from layer pixels. They are not written back into cels.
4. Landing Three.js scene in `PixelParallaxWorld.tsx`. Unrelated to the document.

Community integration is a browser client of another origin. Studio posts a UUID from the URL fragment to `{community}/api/studio/session`, stores the returned bearer material in `sessionStorage`, and posts a PNG to `{community}/api/studio/publish`. This repo contains no `/api/studio/*` implementation and no `crypto.subtle` usage.

## The ten review questions

### 1. Architectural inconsistencies

- Canvas ceilings disagree. `MAX_CANVAS_SIZE` is 3000 (`packages/document/src/constants.ts`). The editor also applies a RAM tier (`canvasLimits.ts`, fallback edge 1800 at 4 GB). `.px`, Aseprite, and PSD import clamp to 512 (`pxFormat.ts` lines 1325–1326, `formats.ts` lines 1299–1300 and 1967–1968). A file this app encodes at full size does not decode at full size.
- `.px` decode builds a document literal with `engineVersion: '2.0.0'` while `DEFAULT_ENGINE_VERSION` is `'0.1.0'`.
- JSON is the gallery format and keeps guides, text, effects, and `threeD`. `.px` decode sets `guides` to `[]`, `textObjects` to `{}`, `selection` to `null`, and omits `threeD` (`pxFormat.ts` lines 2171–2216).
- `ProjectDocument.selection` and `ProjectDocument.symmetry` exist on the schema. The live editor uses different structures and does not write those document fields on save.
- `resolveCommunityResultUrl` accepts any `http:` or `https:` URL (`contract.ts` lines 186–193). `sanitizeCommunityReturnTo` rejects origins other than the community host (lines 148–152). Two URL policies sit next to each other.
- Production 3D is off unless `NEXT_PUBLIC_PXLB_3D_ENABLED` is set (`featureFlags.ts` lines 96–108). `.env.production` does not set it. The production HTML still modulepreloads `geometryBuilder` (about 2.6 MB) because `App.tsx` statically imports `ThreeCanvasViewport.tsx`.
- `npm run lint` does not lint. `guard:boundaries` does not check boundaries.

### 2. Duplicated implementations

- Glow, bloom, and chromatic glow exist as WebGL shaders and as CPU kernels. That split is a fallback, and it is the draft-quality path. It is two implementations that can drift.
- Landing Three.js and editor Three.js each create a renderer, an animation frame loop, and context-loss handlers. They do not share a scene graph. The duplication is real. Merging them would not simplify the editor, because the landing scene is decorative.
- `export3d.ts` is imported statically by the viewport and again via `import()` from publish and export. The build reports `INEFFECTIVE_DYNAMIC_IMPORT`. The second import does not split the bundle.
- Root `package.json` and `apps/studio-web/package.json` both depend on `firebase` and `three`.
- Gallery writes go through IndexedDB and, on the same call, through `saveProjectToGalleryChecked` into `localStorage`.

### 3. Dead code and non-runtime trees

Confirmed unused by the Vite bundle:

- `app/applet/docs/audit` (markdown only).
- Root `src/` (images).
- Root `public/assets/aistudio`.
- `pixquare-reference/` (docs and Python crawlers).
- `scripts/check-boundaries.mjs` (no-op).

`loadRecoverySnapshot` in `storage.ts` (lines 592–600) does read the `sessionStorage` key `pxlb.recovery.active`. The editor startup path does not call it. It calls `initStudioStorage`, which returns `recovery: null` when IndexedDB fails to open (lines 194–201). The fallback writer at lines 562–564 therefore has no reader on the path that shows the recovery dialog. See `STU-004`.

iCloud appears as a backup destination string. The backup timer writes the local library only. See `STU-016`.

### 4. Unused dependencies

`firebase/app` and `firebase/auth` are used by `googleDriveSync.ts`. `three` is used by the editor viewport, the 3D builders, and the landing scene. They are used.

`npm audit` still reports `@firebase/firestore` and `@grpc/grpc-js` because the `firebase` package pulls them in. Studio source does not import Firestore. The built `vendor-firebase` chunk is 98.61 kB, which is consistent with Auth rather than the Firestore SDK. Reachability of the grpc advisory inside this browser app was not demonstrated (`STU-020`).

No ESLint unused-import pass exists, so file-level unused imports were not mechanically listed.

### 5. Circular dependencies

Package direction is one-way: app → engine → document, and app → document. No package cycle was found by reading `package.json` exports and the engine/document indexes.

Intra-app cycles were not computed. The boundary script cannot be cited as evidence that none exist.

### 6. Oversized modules and the engineering impact

Size alone is not the defect. These files are the ones whose size changes how safely the app can be modified:

| File | Approx. lines | Impact |
|---|---|---|
| `model.ts` | 6,700 | Compositing, onion skin, tool helpers, and editor-only types share one module. A composite change can change publish output, because publish receives that composite (`STU-003`). |
| `App.tsx` | 3,300 | Route shell, community launch, and every editor controller are one component. There is no route-level code split, so the landing document loads the editor graph (`STU-013`). |
| `SettingsModal.tsx` | 3,400 | Themes, input, shortcuts, and community theme packaging share one modal. |
| `useStorageAndFileSync.ts` | 2,400 | Gallery, recovery, deep links, disk files, and Drive share one hook. Import paths and recovery cleanup have already diverged (`STU-018`). |
| `pxFormat.ts` / `formats.ts` | ~2,100 each | Decoders construct `ProjectDocument` object literals instead of `createDocument` plus `assertValidDocument`, so they can emit documents the document package would reject. |
| `TimelinePanel.tsx`, `FloatingPanels.tsx`, `TilesetPanel.tsx` | 2,200–2,400 | Panel UI and feature behavior are hard to test without mounting the panel. |

### 7. Tight coupling

- `App.tsx` is the only composition root. Controllers receive setters and document snapshots from it rather than from a narrow store.
- `persistence.ts` is the only JSON codec. Gallery, recovery, backups, and Drive envelopes all call `serializeDocument`. `deserializeDocument` does not call `assertValidDocument` (`STU-009`).
- Community publish is coupled to the viewport composite memo, including onion skin and the effect stack (`useEditorHistory.ts` lines 292–300, `App.tsx` line 2323).
- Drive sync imports `firebase-applet-config.json` from the repo root. Production env leaves `VITE_FIREBASE_*` empty, so the committed JSON is the client config (`STU-019`).
- 3D code is behind a flag at the UI boundary and still statically reachable from `App.tsx`.

### 8. Ownership of application state

There is no Redux, Zustand, or server cache. Ownership is split:

| State | Owner | Saved? |
|---|---|---|
| Cels, layers, frames, palette, effects, guides, text, `threeD` settings | `ProjectDocument` inside `EditorHistory.present` | Yes, via JSON gallery / `.px` (with the `.px` losses above) |
| `activeLayerId` | `EditorSnapshot` only | No. Reopen picks a root layer (`useStorageAndFileSync.ts` around the open path). |
| Selection mask | React state | No |
| Symmetry groups beyond `{x, y, axes}` | `useSymmetryController` | Document stores only `{x, y, axes}` |
| Undo past/future | `history.ts`, max 32 | No |
| Workspace prefs, theme, docks | tool/workspace state, largely `localStorage` | Yes, as preferences, not as part of the artwork |
| Community session | `sessionStorage` key `pxlb.community.session.v1` | Tab session only |
| Drive auth | Firebase Auth, `browserLocalPersistence` first (`googleDriveSync.ts` line 248) | Survives reloads on this origin |

Two writers can update the same project id: the IndexedDB gallery and the `localStorage` mirror. If the mirror hits quota, its error is discarded (`STU-008`). A later IndexedDB failure then boots from the older `localStorage` copy.

### 9. Incomplete abstractions

- `history.ts` lines 4–7 state that the history engine is future work. The implementation is a 32-deep snapshot stack (`STU-015`).
- `guard:boundaries` is a placeholder (`STU-014`).
- Backup destination `'icloud'` is accepted by normalization and explained in Settings as unavailable. The timer never reads it (`STU-016`).
- SVG is not an export format. Dropped `.svg` files are rasterized (`imageDrop.ts`). Viewport `<svg>` nodes are chrome.
- The Community client treats nonce consumption, row ownership, and publish authorization as properties of the other origin. Those properties are not implemented here, and the server that would implement them was not in this audit.

### 10. Maintenance problems that will show up in production work

- A landing-page change is a change to the same module graph as drawing, 3D, and Firebase. The built HTML preloads both the 2.5 MB main chunk and the 2.6 MB geometry chunk.
- Format bugs hide in decoders that skip the document validator. Tests can pass on the JSON codec while `.px` round-trips drop data.
- Session behavior is split across `adoptCommunitySearch` (no expiry refresh) and `verifyCommunitySession` (refresh, then epoch). Publish uses the second. A normal reload uses the first (`STU-006`).
- There is no CI config to run `typecheck`, `test`, or the 36 Playwright specs on a pull request (`STU-014`).
- `README.md` contains 15 null bytes (file length 4120). Tooling that expects clean text will fail to read it (`STU-026`).

## Community architecture

Not inspected. Feed, posts, comments, likes, bookmarks, profiles, search, activity, notifications, groups, challenges, messaging, Next.js middleware, Supabase schema, SQL functions, triggers, foreign keys, indexes, RLS, and storage policies are **BLOCKED**. Existence of a handoff client in Studio is not evidence that those controls exist or are correct.

## Studio ↔ Community trust boundary (what this repo actually does)

Studio enforces locally:

- Nonce shape is a UUID, read only from the URL fragment (`contract.ts` `HANDOFF_NONCE`, `readHandoffNonce`).
- The fragment is stripped with `history.replaceState` before the session POST (`browser.ts` `adoptCommunitySearch`).
- One in-flight exchange promise per page, so StrictMode does not double-post that nonce from the same document.
- Production builds refuse a localhost community origin and fall back to `https://pxlb.fun` (`resolveCommunityOrigin`).
- `return_to` and relative result paths must resolve to the community origin.
- Logout `return_to` is the Studio origin only.
- Publish body is `FormData`: PNG cover, metadata, optional tags, and a GLB only when the 3D flag is on and the output mode is `3d` or `both` (`useCommunityBridge.ts` lines 256–295). The `ProjectDocument` JSON is not a form field.
- Cover dimensions are limited in the publish client before upload.

Studio does not enforce:

- AES-GCM. No decrypt call exists under `apps/studio-web/src`. Studio sends `{ nonce }` and accepts JSON `accessToken` / `refreshToken`.
- Single-use. A second tab that still has the fragment will POST again. Consumption can only happen inside `/api/studio/session`.
- That `expiresAt` is in the future at parse time.
- That `user.role` or `user.id` may publish, or that `projectId`, `challengeId`, `groupId`, and `forkedFrom` belong to that user.
- Epoch freshness when the epoch response is anything other than HTTP 401 or `{ enforced: true, epoch: <different> }` (`epochStillValid`, lines 422–430). Network errors keep the session (`sessionStillCurrent` lines 112–114).

Token storage: `storeCommunitySession` writes the full session, including `accessToken` and `refreshToken`, to `sessionStorage` (`browser.ts` lines 35–38). Any script on `studio.pxlb.fun` can read `pxlb.community.session.v1`. The deployment headers do not set a Content-Security-Policy (`STU-005`).

Refresh, when it runs, calls `{VITE_SUPABASE_URL}/auth/v1/token?grant_type=refresh_token` with the anon key (`browser.ts` lines 75–99). The committed production env file does not define those two variables (`STU-007`). Whether the host injects them at build time was not visible from the repo.
