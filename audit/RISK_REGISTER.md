# Risk register

Scope: Studio repository `studio-engine-pxlb` (`AgungCahyo/pxlb-studio`) at `7c855e5`, 2026-12-06.

Community server risks are not listed as findings. That repository was not available. They are listed once as `BLOCKED` at the end.

Counts: **P0 = 0, P1 = 7, P2 = 14, P3 = 8.** Total 29.

No finding is marked verified in production. "Confirmed" means the source or build artifact shows the behavior. "Potential" means exploitation or user-visible failure still depends on a condition this audit did not run.

---

## P1

### STU-001 — Effect cache key ignores most pixels on large canvases

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed code defect. A wrong frame was not rendered during this audit. |
| Module | Effects |
| Path | `apps/studio-web/src/editor/effects/effectCache.ts` |
| Location | `hashBytesFast` lines 57–72; `buildEffectCacheKey` lines 74–86. Consumer: `applyEffectStack.ts` lines 69–72 and 115–117. |

Evidence: For `len > 65536`, `step = Math.floor(len / 4096)` and the loop hashes `bytes[i]` at that stride, then the last byte. A 256×256 RGBA buffer is 262,144 bytes, so `step` is 64. Bytes off that stride do not affect the key. On a hit, `applyEffectStack` returns a copy of the cached pixels.

Explanation: The cache treats a sample as the identity of the image. Two different frames of the same size and effect stack can share a key. Edits that miss the stride keep the previous effect output.

User impact: With document effects enabled on a canvas whose RGBA buffer exceeds 64 KB (roughly above 128×128), a small stroke can leave stale glow, bloom, or other stacked effects on screen. Publish uses that composite (`STU-003`'s pixel source), so the uploaded PNG can contain the stale effect pass. Stored cel bytes are not overwritten by the cache.

Remediation: Key the cache with a hash of every byte, or include a document revision that changes on every cel edit. Add a test that flips one pixel off the old stride and expects a cache miss.

Verification: Unit test with two buffers of equal size that differ only at an unsampled index. Then a browser check on a 256×256 document with bloom enabled.

### STU-002 — Binary import clamps to 512 and `.px` drops document fields

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed. |
| Module | Import |
| Path | `apps/studio-web/src/editor/pxFormat.ts`, `apps/studio-web/src/editor/formats.ts`, `apps/studio-web/src/editor/controllers/useExportImportController.ts` |
| Location | `decodePxBinary` lines 1325–1326 and 2171–2216. `decodeAsepriteDocument` lines 1299–1300. PSD decode lines 1954–1968. Sprite-sheet clamp in the export/import controller. |

Evidence: Width and height are passed through `Math.min(512, …)`. The document ceiling is `MAX_CANVAS_SIZE = 3000` (`packages/document/src/constants.ts`). `.px` encode writes the real canvas size (lines 1308–1309). Decode then forces `guides: []`, `selection: null`, `textObjects: {}`, and does not set `threeD`.

Explanation: The editor can create and JSON-save a canvas larger than 512. The binary decoders silently clip. `.px` is lossy for several fields the JSON codec keeps.

User impact: Opening a large `.px`, Aseprite, or PSD file discards pixels outside 512×512 without a hard error. Re-importing this app's own `.px` export of a larger document, or of a document with guides or text, drops that data. JSON gallery save is the path that keeps those fields.

Remediation: Decode at the document ceiling (and the RAM tier), or reject oversize files with an explicit error. Build the decoded document through `createDocument` and `assertValidDocument`. Round-trip tests at 1024 and with guides/text.

Verification: Encode a 1024×64 document to `.px`, decode, compare dimensions and a pixel past x=512. Repeat for guides and text objects.

### STU-003 — Publish uploads the onion-skin composite

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed wiring. A live publish was not sent. |
| Module | Community publish, compositing |
| Path | `apps/studio-web/src/App.tsx`, `apps/studio-web/src/editor/state/useEditorHistory.ts`, `apps/studio-web/src/editor/model.ts` |
| Location | `App.tsx` line 2323 `pixels={composite}`. `useEditorHistory.ts` lines 292–294. `compositeWithOnionSkin` lines 1681–1687. |

Evidence: The memo sets `base` from `compositeWithOnionSkin(effectiveDocument, prefs.onionSkin)` and then runs the effect stack. `compositeWithOnionSkin` returns the clean frame only when onion skin is off or there is a single frame. Otherwise it tints and blends neighbor frames into the buffer. A separate `threeDComposite` memo removes onion skin. Publish does not use that memo.

Explanation: The publish client encodes `input.pixels` with `encodePng` (`useCommunityBridge.ts` line 256). Those pixels are the viewport composite.

User impact: Publishing an animation while onion skin is enabled uploads a PNG that contains ghost frames and their tint. The local project is unchanged. Effects are also baked into that PNG, which is expected for a flattened cover. Onion skin is not.

Remediation: Pass the onion-free composite (`compositeDocument` of the active frame, then effects) into `CommunityBridge`.

Verification: Two-frame document, onion skin on, intercept `POST /api/studio/publish`, compare the PNG with a render that has onion skin off.

### STU-004 — IndexedDB failure drops the crash-recovery prompt

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed on the startup path. |
| Module | Storage |
| Path | `apps/studio-web/src/editor/storage.ts`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts` |
| Location | `initStudioStorage` lines 194–201. `writeRecoverySnapshot` lines 562–564. `loadRecoverySnapshot` lines 592–600. Startup effect lines 1045–1051. |

Evidence: When `openStudioDb()` returns null, init returns `recovery: null`. The writer, in that same situation, stores `pxlb.recovery.active` in `sessionStorage`. `loadRecoverySnapshot` reads that key, but the editor mount uses `res.recovery` from init and never calls `loadRecoverySnapshot` for the dialog. (`IndexedDbWorkingStorageAdapter.readWorking` does call `loadRecoverySnapshot`. That is the sync adapter, not the dialog.)

Explanation: The fallback store and the fallback reader are not on the same call path as the UI that offers restore.

User impact: If IndexedDB is unavailable, edits can be journaled to `sessionStorage` and the editor still opens as if nothing crashed. The user is not prompted. A later successful save can move on without that journal.

Remediation: When init has no database, set `recovery` from `loadRecoverySnapshot()`.

Verification: Stub `indexedDB` open failure, write a dirty snapshot, reload `/editor`, expect the recovery dialog.

### STU-005 — Community tokens are in sessionStorage and the site has no CSP

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed storage and headers. No XSS sink was found, so theft is potential. |
| Module | Community session, hosting |
| Path | `apps/studio-web/src/editor/community/browser.ts`, `vercel.json` |
| Location | `storeCommunitySession` lines 35–38. `CommunitySession.accessToken` and `refreshToken` in `contract.ts` lines 25–29. `vercel.json` headers. |

Evidence: `JSON.stringify(session)` is written to `sessionStorage` key `pxlb.community.session.v1`. Searches of `apps/studio-web/src` found no `dangerouslySetInnerHTML`, `eval`, or `new Function`. `vercel.json` sets COOP, `nosniff`, Referrer-Policy, and Permissions-Policy. It does not set Content-Security-Policy. The built `index.html` loads Google Fonts from `fonts.googleapis.com`.

Explanation: `sessionStorage` is readable by every script on the Studio origin. It is not an `HttpOnly` cookie. A CSP would limit which scripts can run. Today the app relies on there being no injected script.

User impact: A script injected on `studio.pxlb.fun` (compromised dependency, future DOM bug, malicious extension is out of scope) can read the access token and the refresh token and call Community as that user until the refresh token is revoked. This audit did not find such a script.

Remediation: Keep tokens in memory if the product can tolerate re-auth on reload, or use a cookie the Studio JS cannot read (that requires a Studio backend, which this repo does not have). Add a CSP that blocks unexpected script sources. Pin font loading or self-host the fonts.

Verification: Confirm response headers on `https://studio.pxlb.fun`. Attempt to read the session key from the page context after a real sign-in (authorized test account).

### STU-006 — Epoch checks fail open, and reload skips expiry refresh

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed client behavior. Whether Community revokes on logout was not visible. |
| Module | Community session |
| Path | `apps/studio-web/src/editor/community/contract.ts`, `browser.ts`, `useCommunityBridge.ts` |
| Location | `epochStillValid` lines 422–430. `sessionStillCurrent` lines 102–114. `adoptCommunitySearch` lines 157–165. `verifyCommunitySession` lines 117–134. Poll starts in `useCommunityBridge.ts` lines 157–187 and does not run once before the first interval. |

Evidence: `epochStillValid` returns true unless status is 401 or (`200` and `enforced` and a mismatched epoch). The `catch` in `sessionStillCurrent` returns the existing session. On load without a nonce, `adoptCommunitySearch` calls `sessionStillCurrent` only. It does not call `refreshCommunitySession`. `verifyCommunitySession` refreshes when `expiresAt` is inside 60 seconds, then checks the epoch. Publish uses `verifyCommunitySession`. A plain reload does not.

Explanation: Transport errors, HTTP 500, and `{ enforced: false }` all leave the bearer in place. An already-expired access token remains the in-memory session until focus, visibility, the 45s poll, or Publish.

User impact: After Community logout or epoch bump, Studio can keep publishing until a check returns 401 or an enforced mismatch. If the epoch endpoint is down, logout does not clear the Studio tab. A token that is already expired still looks signed-in until one of those later checks.

Remediation: Treat network failure and non-200 epoch responses as "unknown", and require a successful check before publish. On load, call the same `verifyCommunitySession` path. Fail closed when `enforced` is absent only if Community always sends it; that half is **BLOCKED** on the Community repo.

Verification: Mock `/api/studio/epoch` with 500, offline, and `{ enforced: false }` and attempt publish. Reload with `expiresAt` in the past and record whether the UI shows a session before the first poll.

### STU-007 — Committed production env cannot refresh Community tokens

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed in the repository. The live host's dashboard env is **BLOCKED**. |
| Module | Community session, config |
| Path | `apps/studio-web/.env.production`, `apps/studio-web/src/editor/community/browser.ts` |
| Location | `.env.production` defines `VITE_COMMUNITY_ORIGIN` and empty `VITE_FIREBASE_*` only. `refreshCommunitySession` lines 79–81. |

Evidence: Refresh returns the current session only when `expiresAt` is more than 15 seconds ahead if `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is empty. Otherwise it POSTs to Supabase `/auth/v1/token?grant_type=refresh_token`. Vite inlines env at build time. This file is what `vite build` loads unless the host injects the same names.

Explanation: A build that uses only the committed production env will not refresh. Sessions die at `expiresAt` and the user must hand off again. If the host does inject the keys, this finding does not apply to that deployment. This audit did not read the hosting project.

User impact: If production was built from this file alone, publish and the signed-in chip stop working when the access token expires, even if the refresh token was issued. Local projects stay on device.

Remediation: Confirm the production build's env. If refresh is required, set the public Supabase URL and anon key in the host env (never a service-role key). Add a startup log or debug build stamp that reports whether refresh is configured, without printing the key.

Verification: On an authorized production session, wait until `expiresAt` and confirm whether `/auth/v1/token` is called. Inspect the built bundle for the Supabase host string.

---

## P2

### STU-008 — localStorage gallery mirror ignores failure and size

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed. |
| Module | Storage |
| Path | `apps/studio-web/src/editor/storage.ts` |
| Location | `saveProjectToStudioStorage` lines 274–277. `writeGalleryList` in `persistence.ts` lines 203–215 catches quota errors and returns `{ ok: false }`. |

Evidence: After a successful `idbPut`, the function calls `saveProjectToGalleryChecked` and discards the result. The comment says the mirror is only for small payloads. There is no size check.

Explanation: IndexedDB can hold the new document while `localStorage` keeps an older gallery or fails entirely. `initStudioStorage` uses that `localStorage` gallery when IndexedDB later fails to open.

User impact: After an IndexedDB outage, the gallery can show stale artwork. Shared computers also keep full document JSON, including pixels, in persistent `localStorage` whenever the mirror fits.

Remediation: Mirror only under a byte budget, and surface `writeResult` when the mirror is the sole copy. When IndexedDB is healthy, skip the mirror or store metadata only.

Verification: Save a project large enough to exceed `localStorage` quota, confirm IndexedDB has the new version, then force `openStudioDb` to return null and compare the gallery the UI loads.

### STU-009 — JSON deserialize does not validate the document

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed. |
| Module | Persistence |
| Path | `apps/studio-web/src/editor/persistence.ts` |
| Location | `deserializeDocument` lines 90–143. `assertValidDocument` is exported from `packages/document/src/validation.ts` and is not called here. |

Evidence: The function JSON-parses, rebuilds cel buffers, normalizes stats, 3D settings, and effects, and returns the rest of the object with a cast. `projectVersion` is not checked.

Explanation: Gallery, recovery, and Drive envelopes all use this function. A truncated or hand-edited file can enter React state and throw later inside document operations or the error boundary.

User impact: A bad file can blank the editor via `StudioErrorBoundary` or produce a document that fails on the next stroke. It is data parsing, not script execution. `JSON.parse` does not run code.

Remediation: Run `assertValidDocument` before returning. Reject mismatched `projectVersion` with a visible error.

Verification: Feed a JSON document with `projectVersion: 99` and a missing layer id. Expect a null or error result, not a mounted history.

### STU-010 — Publish result URLs are not pinned to the community origin

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed client gap. Exploit requires the publish API to return an off-origin URL (not demonstrated). |
| Module | Community publish |
| Path | `apps/studio-web/src/editor/community/contract.ts`, `useCommunityBridge.ts`, `CommunityBridge.tsx` |
| Location | `resolveCommunityResultUrl` lines 169–193. Setters at `useCommunityBridge.ts` lines 321–335. Anchors in `CommunityBridge.tsx` around lines 244–265. |

Evidence: Relative URLs are resolved against the community origin and rejected if the origin changes. Absolute `http:` and `https:` URLs are returned from any host. `sanitizeCommunityReturnTo` does the origin check the result helper skips. The bridge assigns that string to `publishedUrl`.

Explanation: The response comes from `communityOrigin()`. If that API echoes a stored URL an attacker can influence, the success link navigates away from `pxlb.fun`.

User impact: A publish success link can point at an arbitrary website. Local artwork is not modified.

Remediation: Apply the same origin check used for `return_to`.

Verification: Mock publish JSON `{ url: "https://example.invalid/phish" }` and assert the anchor is absent or rewritten to `https://pxlb.fun`.

### STU-011 — A failed handoff cannot be retried on the same page

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed. |
| Module | Community handoff |
| Path | `apps/studio-web/src/editor/community/browser.ts` |
| Location | `adoptCommunitySearch` lines 149–179. |

Evidence: `replaceCommunitySearch()` runs before `exchangeHandoffNonce`. On throw, the session is cleared and the function returns null. The fragment is already removed from history.

Explanation: The UUID never reaches the server on a network failure, or the server returns an error, and the page no longer has the ticket. Single-use enforcement, if it exists, is on the server and was not inspected.

User impact: A blip during sign-in leaves Studio logged out. The user has to start from Community again. If the server consumed the nonce before the response was lost, the same ticket cannot be reused. That second case is **BLOCKED** on Community.

Remediation: Strip the fragment only after a successful parse, or keep the nonce in a module variable until success so a retry button can post it once.

Verification: Throttle `POST /api/studio/session` to fail, load `/#pxlb_nonce=<uuid>`, confirm the fragment is gone and a second attempt needs a new Community redirect.

### STU-012 — 3D context loss is not recovered, and the probe context is leaked

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed in source. Relevant only when 3D is enabled. Production default is off. |
| Module | 3D viewport |
| Path | `apps/studio-web/src/editor/components/workspace/ThreeCanvasViewport.tsx` |
| Location | `detectSoftwareWebGL` lines 66–84. `onContextRestored` lines 633–635. |

Evidence: The probe creates a WebGL context and returns without `WEBGL_lose_context`. The landing probe in `PixelParallaxWorld.tsx` does lose its probe context. On restore, the editor calls `requestRender()` and does not rebuild the renderer, PMREM target, or meshes.

Explanation: Browsers cap live WebGL contexts. An extra probe context on each 3D mount increases the chance of losing the real one. After a loss, `render` is scheduled on a context whose programs are gone.

User impact: With 3D on, the viewport can go blank after a context loss until remount. The 2D document is unaffected.

Remediation: Lose the probe context before returning. On `webglcontextrestored`, rebuild the renderer resources the same way mount does.

Verification: Call `WEBGL_lose_context` on the viewport canvas with 3D enabled and confirm the mesh returns without a reload.

### STU-013 — Production HTML preloads 3D and Firebase on every route

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed by `npm run build` (exit 0) and `apps/studio-web/dist/index.html`. |
| Module | Build, routing |
| Path | `apps/studio-web/src/App.tsx`, `ThreeCanvasViewport.tsx`, `vite.config.ts`, built `dist/index.html` |
| Location | Static import of `ThreeCanvasViewport` in `App.tsx`. Static import of `export3d.ts` and `geometryBuilder` from the viewport and `threeWorkerClient.ts`. Preload links in `dist/index.html` for `geometryBuilder-DOtt_Dn5.js` (2,591.26 kB, gzip 734.02 kB) and `vendor-firebase-gBANRLoO.js`. Main chunk `index-CGGnTep3.js` is 2,482.77 kB (gzip 711.98 kB). |

Evidence: Vite warned that chunks exceed 900 kB and that the dynamic import of `export3d.ts` is ineffective because of the static import. `featureFlags.ts` leaves 3D off when the flag is unset in production. `.env.production` does not set the flag.

Explanation: One `App` module graph serves `/` and `/editor`. The 3D flag hides UI. It does not remove the modules from the initial graph. Firebase is pulled in because `useStorageAndFileSync.ts` statically imports `googleDriveSync.ts`.

User impact: First load of the marketing page downloads the editor, the mesh builder, and the Firebase Auth chunk before interaction. On a slow mobile network this delays time to interactive. 3D features stay hidden.

Remediation: `React.lazy` the editor, the 3D viewport, and Drive sync so `/` does not preload them. Keep `export3d.ts` on the dynamic path only.

Verification: Rebuild and confirm `index.html` no longer preloads `geometryBuilder` or `vendor-firebase`. Repeat with the 3D flag on and confirm `/editor` still loads the viewport.

### STU-014 — Lint, boundary, and CI checks do not exist

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed. |
| Module | Tooling |
| Path | `package.json`, `scripts/check-boundaries.mjs`, repository root |
| Location | `"lint": "npm run typecheck"`. Boundary script body is `process.exit(0)`. No `.github/` directory. |

Evidence: `npm run guard:boundaries` exited 0. `npm run typecheck` exited 0 and is a real `tsc` run. `npm test` is real and excludes `apps/studio-web/e2e` (36 specs).

Explanation: The release script names imply checks the files do not perform. Nothing in-repo runs those scripts on a push.

User impact: Regressions in the browser suite and in import boundaries can ship without a failing check. This audit's unit and typecheck results would not have caught `STU-001` through `STU-004` unless a test had been written for them.

Remediation: Add CI for `typecheck`, `test`, and a browser subset. Either implement the boundary script or stop calling it from `check`. Add ESLint only if the team will keep it; an empty lint alias should not stay.

Verification: Open a pull request that breaks a unit test and confirm CI fails. Today that signal does not exist.

### STU-015 — Undo is 32 snapshots and skips session state

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed. Memory exhaustion was not measured. |
| Module | History |
| Path | `apps/studio-web/src/editor/history.ts`, `useEditorHistory.ts` |
| Location | `history.ts` lines 4–7 and 15–35. Stats rewrite on undo in `useEditorHistory.ts` (undo/redo handlers). |

Evidence: `commitHistory` pushes the previous `EditorSnapshot` and slices to 32. The snapshot is `{ document, activeLayerId }`. The file comment says a full history engine is future work. Undo/redo reapply live artwork stats onto the restored document.

Explanation: Pixel undo works for committed document edits, with structural sharing of unchanged buffers. Selection, symmetry groups, view state, and stats do not travel with the snapshot. Each committed cel edit retains the previous buffer until it ages out of the 32.

User impact: Undo will not restore a selection or a symmetry setup. Stroke counters stay at the live values. A large canvas can hold many copies of edited cels in memory (a 3000×3000 RGBA cel is 36 MB per distinct buffer, up to 32 steps).

Remediation: Document the limit in the user guide if it is intentional. If large canvases are in scope, move to patches or a byte budget. Include selection in the snapshot if undo of a selection move is required.

Verification: Select, undo, and confirm the mask. Fill a 1024 canvas 32 times and record heap. Both were not run here.

### STU-016 — iCloud backup is a label

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed. |
| Module | Backups |
| Path | `apps/studio-web/src/editor/backups.ts`, backup timer in `useStorageAndFileSync.ts` |
| Location | `normalizeBackupDestination` accepts `'icloud'`. The timer writes the local backup library. |

Evidence: Settings can describe iCloud as unavailable in this browser. The scheduled backup path does not read a cloud destination.

User impact: Choosing or seeing iCloud does not copy artwork off device. Local interval backups (default 15 minutes, max 5) still run when that path is active.

Remediation: Remove the destination until a File System or Drive folder is actually selected, or wire it to an explicit directory handle.

Verification: Set destination to iCloud, change pixels, wait for the backup interval, and confirm no off-device write exists. Code inspection is sufficient to say the timer never branches to iCloud.

### STU-017 — PSD export writes the active frame only

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed by reading `encodePsdBytes`. |
| Module | Export |
| Path | `apps/studio-web/src/editor/formats.ts` |
| Location | `encodePsdBytes` uses `doc.activeFrameId` and skips groups. |

Evidence: Encode path does not iterate frames. Import already rejects non-8-bit and non RGB/grayscale files.

User impact: An animation exported as PSD comes back as one frame. Groups are omitted. Users who expect a layered animation file lose frames.

Remediation: Document PSD as a single-frame export, or write frames as layers/groups and test a round trip.

Verification: Two-frame document, export PSD, decode, expect one frame today.

### STU-018 — Some imports leave the previous recovery snapshot in place

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed by comparing call sites. |
| Module | Import, recovery |
| Path | `apps/studio-web/src/editor/controllers/useExportImportController.ts`, `hooks/useStorageAndFileSync.ts` |
| Location | `handleImportProjectJson` and `handleImportSpriteSheet` call `setHistory(createHistory(...))` and do not call `clearRecoverySnapshot`. The gallery open path does (around lines 1628–1629 in the storage hook). |

Evidence: Two open implementations. Only one clears the crash journal.

User impact: Import a file, crash before the next autosave, and the recovery dialog can offer the pre-import document.

Remediation: Clear recovery at every history replacement, including import.

Verification: Save dirty recovery, import JSON, reload before autosave, see which document is offered.

### STU-019 — Production Drive config is the committed Firebase web client

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed config fallback. Firebase rules and OAuth restrictions were not reviewed (not in this repo). |
| Module | Google Drive |
| Path | `firebase-applet-config.json`, `apps/studio-web/.env.production`, `integrations/googleDriveSync.ts` |
| Location | Import of the JSON at line 15. `setPersistence(..., browserLocalPersistence)` at line 248. Production env values for `VITE_FIREBASE_*` are empty. |

Evidence: The JSON contains `projectId` `pxlbstudio`, a web `apiKey`, an `authDomain`, a storage bucket, and an OAuth client id. Those values are client identifiers. The file is tracked. This report does not repeat the key. Studio source uses Firebase Auth, not Firestore. Rules for that project are outside the repo.

Explanation: Empty Vite variables fall through to the JSON, so production bundles this config unless the host overrides them. Local persistence keeps the Google user on the machine. `drive.file` scope limits Drive access to files the app creates, which is the right scope if the token requests only that. The token request was not captured live.

User impact: Anyone with the bundle can see which Firebase project Studio uses. Account safety depends on Google Cloud API restrictions and Firebase Auth settings that this audit could not open. A signed-in Drive session remains after the browser restarts.

Remediation: Restrict the API key and OAuth client to `studio.pxlb.fun`. Confirm Auth authorized domains. Prefer session persistence if Drive login should end with the tab. Do not commit a service account. None is present in the files inspected.

Verification: Authorized check of Google Cloud key restrictions and a sign-in on production that records the requested scope.

### STU-020 — npm audit reports five high advisories

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed advisory list. Runtime reachability in the browser bundle was not shown. |
| Module | Dependencies |
| Path | Lockfile / `firebase` dependency tree |
| Location | `npm audit` on 2026-12-06. |

Evidence: 5 high, 0 critical, 0 moderate, 0 low. Names: `firebase`, `@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js` (certificate and status-message issues in server configurations), `websocket-driver` (server crash and memory exhaustion). Studio imports `firebase/app` and `firebase/auth` only. The built firebase chunk is 98.61 kB.

Explanation: The grpc and websocket-driver issues describe servers. This app does not run a grpc server. Firestore is not imported by Studio source. The advisories still sit in the installed tree because `firebase` depends on them.

User impact: No demonstrated client exploit from this audit. Leaving them unpatched is supply-chain debt if a future import pulls Firestore into the bundle.

Remediation: Upgrade `firebase` when a release drops the vulnerable transitive range, then rebuild and confirm the chunk list. Do not treat `npm audit` high as a proven site vulnerability without a reachable call.

Verification: `npm ls @grpc/grpc-js websocket-driver` and a bundle search for `firestore` after the upgrade.

### STU-021 — Editor behavior is concentrated in a few modules

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed structure. Not, by itself, a functional bug. |
| Module | App composition |
| Path | `apps/studio-web/src/App.tsx`, `editor/model.ts`, `editor/hooks/useStorageAndFileSync.ts`, `editor/components/SettingsModal.tsx` |
| Location | Whole modules. Approximate line counts: 3,300; 6,700; 2,400; 3,400. |

Evidence: `App.tsx` imports the controllers, the 3D viewport, community, landing, and legal pages, and passes the viewport composite into publish. `model.ts` owns compositing used by that path.

Explanation: A change to onion skin, effects, or routing is a change to the publish input and the landing bundle (`STU-003`, `STU-013`). Review load is high enough that the binary-import and recovery bugs can land beside unrelated UI work.

User impact: Indirect. Defects cost more to isolate. Users feel the bundle size and the coupled bugs, not the line count.

Remediation: Split by the next change that needs it: route-level lazy loading first, then a single document-open function shared by gallery and import. A wholesale rewrite is not warranted.

Verification: After a split, the findings above should move with their call sites and the landing preload list should shrink.

---

## P3

### STU-022 — Root package.json repeats firebase and three

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed. |
| Module | Dependencies |
| Path | `package.json`, `apps/studio-web/package.json` |
| Location | `dependencies` in both files. |

Evidence: Both declare `firebase` `^13.4.0` and `three` `^0.187.0`. The app is the importer.

User impact: None while versions match. They can diverge later.

Remediation: Keep the libraries on the workspace that imports them.

Verification: `npm ls firebase three --depth=1` shows one version.

### STU-023 — Unreferenced trees sit beside the app

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed they are not workspaces and not imported by `main.tsx`. |
| Module | Repository hygiene |
| Path | `app/`, `src/`, `public/`, `pixquare-reference/` |
| Location | `app/applet/docs/audit` markdown. Root `src` images. Root `public/assets/aistudio`. `pixquare-reference` Python crawlers and sitemaps. |

Evidence: npm workspaces are only `packages/*` and `apps/*`. Vite root is `apps/studio-web`.

User impact: None in the bundle. People edit the wrong `public` or treat reference crawlers as product code.

Remediation: Move reference material out of the app root when someone next touches layout. Do not delete during an audit.

Verification: `git grep` from `apps/studio-web/src` for those directories returns no imports.

### STU-024 — npm and Bun lockfiles are both tracked

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed. |
| Module | Dependencies |
| Path | `package-lock.json`, `bun.lock` |
| Location | Repository root. Both are in `git ls-files`. |

User impact: Installs can differ by tool. This audit used npm.

Remediation: Pick one installer and drop the other lockfile in a dedicated change.

Verification: Fresh install from the chosen lockfile, then `npm test`.

### STU-025 — Vercel dist copy includes a nested path

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed script. This local build did not run the copy (`VERCEL` was unset, script exits 0 immediately). Live deploy path was not watched. |
| Module | Deploy |
| Path | `apps/studio-web/scripts/vercel-output.mjs`, `vercel.json` |
| Location | Copy targets: `join(cwd, 'apps/studio-web/dist')` and `join(cwd, '..', '..', 'dist')` when cwd is the package. `outputDirectory` is `dist`. |

Explanation: The parent `dist` matches the root config. The nested `apps/studio-web/apps/studio-web/dist` does not. If Vercel sets the project root to the package, both the formula and `outputDirectory` need another look. That host setting was not available.

User impact: A mis-rooted project can publish an empty or stale site. This audit cannot say the current production host is broken.

Remediation: Log the resolved output directory in the Vercel build, and delete the nested copy if the root `dist` is the one that ships.

Verification: Read the production deployment build log for the copy lines and the published output directory.

### STU-026 — README.md contains null bytes

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed. |
| Module | Docs |
| Path | `README.md` |
| Location | File length 4120 bytes, 15 zero bytes. Leading bytes are ASCII `# PXLB`. |

User impact: Readers and tools can fail to open the project readme. The running app does not load this file.

Remediation: Rewrite the file as UTF-8 text without nulls.

Verification: Read the file as text and confirm zero null bytes.

### STU-027 — The shell disables pinch zoom

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed in the built HTML. |
| Module | Shell |
| Path | `apps/studio-web/index.html` (emitted in `dist/index.html`) |
| Location | Viewport meta: `maximum-scale=1.0, user-scalable=no`. |

User impact: Mobile users cannot pinch-zoom the page, including legal text. The editor has its own zoom. This meta applies to every route.

Remediation: Drop `user-scalable=no` and `maximum-scale=1` on non-editor routes. If the editor needs it, set it only there.

Verification: Load `/privacy` on a phone-sized viewport and pinch.

### STU-028 — `.px` import stamps a Pixquare attribution and engine version 2.0.0

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed. |
| Module | Import |
| Path | `apps/studio-web/src/editor/pxFormat.ts` |
| Location | Lines 2177 and 2185. `DEFAULT_ENGINE_VERSION` in `packages/document/src/constants.ts` is `'0.1.0'`. |

Evidence: Decoded documents set `engineVersion: '2.0.0'` and `sourceAttribution: 'Pixquare .px binary import'`.

User impact: Imported files carry another product's name in metadata and a version the rest of the app does not use. Combined with `STU-002`, the file is also incomplete.

Remediation: Use `DEFAULT_ENGINE_VERSION` and an attribution string that names PXLB import.

Verification: Decode a fixture and read `meta.sourceAttribution` and `engineVersion`.

### STU-029 — Dev server allows any Host header

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed for the Vite dev server only. |
| Module | Dev config |
| Path | `apps/studio-web/vite.config.ts` |
| Location | `server.allowedHosts: true`, `host: '0.0.0.0'`, port 3000. |

Explanation: Production is a static bundle behind `vercel.json`. This setting does not ship as a runtime server. It does make a machine running `npm run dev` accept any `Host` header.

User impact: Limited to developers who expose port 3000. DNS rebinding against a dev session is the relevant story, and it was not attempted.

Remediation: Set `allowedHosts` to localhost and the LAN names you use.

Verification: `vite build` output does not include a dev server. Confirm production responses come from the static host.

---

## Blocked — Community repository

`BLK-001`. `AgungCahyo/PXLAB` was not on disk. The following were not reviewed and must not be treated as passed or failed:

- Next.js routes, middleware, server actions, and `/api/studio/handoff`, `/api/studio/session`, `/api/studio/epoch`, `/api/studio/publish`, `/api/studio/logout`.
- AES-GCM seal format, nonce storage, single-use consumption, and ticket expiry.
- Supabase schema, migrations, SQL functions, triggers, foreign keys, indexes.
- RLS and storage policies for profiles, posts, creations, messages, and the pixel-creations bucket.
- Whether publish checks the bearer user against `projectId`, `challengeId`, `groupId`, and `forkedFrom`.
- Whether logout revokes the refresh token or only redirects with `pxlb_logged_out=1`.

Studio findings `STU-005`, `STU-006`, `STU-007`, `STU-010`, and `STU-011` are the client half of that boundary. They do not clear the server half.
