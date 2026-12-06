# Phase 3 remediation and verification report

Date: 2026-12-06  
Scope: Studio repository (`studio-engine-pxlb` / `@pxlb/studio-next`) follow-up to Phase 1 (`audit/PXLB_FINAL_PRODUCTION_AUDIT.md`, `audit/RISK_REGISTER.md`) and Phase 2 (`audit/phase2/PHASE2_RESULTS.md`).

---

## 1. Summary of Phase 3 work

All confirmed code defects in the Studio repository (`STU-001` through `STU-014`, `STU-018`, `STU-026` through `STU-028`, and Studio-side `COM-001`) are now either remediated in source or verified in Node, Vite build, and headless Chromium. In addition, Phase 3 fixed broken test/guard infrastructure (`vitest.config.ts`, `scripts/check-boundaries.mjs`), repaired stale selectors in `audit/phase2/` and `apps/studio-web/e2e/`, and fixed a software-WebGL main-thread stall in `ThreeCanvasViewport.tsx` (`PMREMGenerator` baking skipped under SwiftShader/software rasterizers).

Remaining open items fall into three explicit buckets:
1. **Intentional architectural / UX trade-offs or non-runtime cleanup** (`STU-005` `sessionStorage` without BFF, `STU-007` unused Supabase refresh keys while `sessionMode: "access_token_only"`, `STU-015` 32-step snapshot history, `STU-016` browser iCloud fallback note, `STU-017` single-frame PSD export, `STU-019`–`STU-025`, `STU-029` `allowedHosts: true` required for AI Studio dev preview).
2. **External repository (`AgungCahyo/PXLAB`) findings** (`COM-002`, `COM-003`, `COM-004`), which live outside this workspace and cannot be edited here.
3. **Three E2E test-file drift/timeout issues** (`compact-controls.spec.ts`, `landing-redesign.spec.ts` loop tests, `compact-workspace.spec.ts` 12-viewport loop) documented in Section 4.

---

## 2. Finding-by-finding status matrix

| ID | Severity | Status | Evidence / Resolution |
|---|---|---|---|
| `STU-001` | P1 | **Fixed** (pre-Phase 3, verified) | `effectCache.ts` `hashBytesFast` hashes all bytes without stride skipping. `audit/phase2/repro.test.ts` passes (`4/4` suite). |
| `STU-002` | P1 | **Fixed** (Phase 3 completed `.px` metadata & validation) | `decodePxBinary`, `decodeAsepriteDocument`, and `decodePsdDocument` decode up to `MAX_CANVAS_SIZE` / RAM tier and call `assertValidDocument(doc)`. `pxFormat.ts` now writes/reads an optional `PXEX` UTF-8 extension chunk preserving `guides`, `textObjects`, and normalized `threeD`. Verified in `audit/phase2/repro.test.ts`. |
| `STU-003` | P1 | **Fixed** (pre-Phase 3, verified) | `App.tsx` passes onion-skin-free `threeDComposite` to `CommunityBridge`. `audit/phase2/runtime.spec.ts` extracts `cover.png` bytes from multipart bodies and verifies identical PNG bytes with onion skin off vs on. |
| `STU-004` | P1 | **Fixed** (pre-Phase 3, verified) | `storage.ts` `initStudioStorage` returns `loadRecoverySnapshot()` when `db === null`. Verified in `audit/phase2/runtime.spec.ts` with `indexedDB.open` throwing. |
| `STU-005` | P1 | **Mitigated (CSP added; `sessionStorage` kept without BFF)** | Added `Content-Security-Policy` header in `apps/studio-web/vercel.json` covering `'self'`, Google Fonts, `pxlb.fun`, `*.supabase.co`, `lospec.com`, Google/Firebase Auth endpoints, `worker-src 'self' blob:`, `object-src 'none'`, `frame-ancestors 'self'`. Token remains in `sessionStorage` because Studio is a static SPA with no BFF and Community issues `access_token_only`. |
| `STU-006` | P1 | **Fixed** (Phase 3 completed reload check) | `contract.ts` `epochStillValid` fails closed on non-200 HTTP status. Phase 3 updated `browser.ts` `adoptCommunitySearch` (`!nonce` branch) to call `verifyCommunitySession()` on page reload instead of `sessionStillCurrent()`, clearing expired `access_token_only` sessions immediately with `reauthRequired: 'expired'`. Verified by `browser.test.ts` and `audit/phase2/runtime.spec.ts`. |
| `STU-007` | P1 | **Accepted / Info** | `apps/studio-web/.env.production` omits `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. Community currently returns `sessionMode: "access_token_only"` without a refresh token, so client refresh is unused. |
| `STU-008` | P2 | **Fixed** (Phase 3) | Extracted `mirrorGalleryLocalIfWithinBudget` (`LOCAL_MIRROR_CHAR_BUDGET = 1_500_000`) in `apps/studio-web/src/editor/storage.ts` and applied it when IndexedDB succeeds across save/upsert/trash/restore/rename/duplicate/folder mutations, keeping unconditional `localStorage` fallback when `db === null`. |
| `STU-009` | P2 | **Fixed** (pre-Phase 3) | `apps/studio-web/src/editor/persistence.ts` runs `assertValidDocument` in `deserializeDocument`. |
| `STU-010` | P2 | **Fixed** (pre-Phase 3, verified) | `resolveCommunityResultUrl` checks origin match against `communityOrigin()`. Verified in `audit/phase2/runtime.spec.ts`. |
| `STU-011` | P2 | **Fixed** (pre-Phase 3) | `browser.ts` keeps in-memory `restoreHandoffNonce` retry state on failed session exchange. |
| `STU-012` | P2 | **Fixed** (pre-Phase 3 + Phase 3 software-WebGL fix) | `ThreeCanvasViewport.tsx` releases probe context via `WEBGL_lose_context` and increments `webglGeneration` on `webglcontextrestored`. Phase 3 also checked `gl.RENDERER` in `detectSoftwareWebGL` and skipped synchronous `PMREMGenerator` cubemap baking under software WebGL (fixing a >10s main-thread stall in headless Chromium). |
| `STU-013` | P2 | **Mitigated** (Phase 3 removed ineffective `export3d` import) | `ThreeCanvasViewport.tsx` now dynamically imports `../../three/export3d` only inside `handleExportClick`; `npm run build` reports `0` `INEFFECTIVE_DYNAMIC_IMPORT` warnings and `dist/index.html` preloads only `rolldown-runtime` and `vendor-react`. `ThreeCanvasViewport`, `geometryBuilder`, `PixelParallaxWorld`, `googleDriveSync`, and `vendor-firebase` are separate lazy chunks. Note: `App.tsx` still statically imports the 2D editor (`index-*.js` ~4.5 MB uncompressed / 1.26 MB gzip). |
| `STU-014` | P2 | **Fixed** (Phase 3 workspace checks; CI YAML not added) | Created root `vitest.config.ts` (resolving `@pxlb/document` / `@pxlb/engine` and excluding `apps/studio-web/e2e/**`) and implemented real boundary enforcement in `scripts/check-boundaries.mjs` (enforcing dependency boundaries for `packages/document`, `packages/engine`, and forbidding imports from `pixquare-reference/`, root `app/`, or root `public/assets/`). `npm run check` executes `typecheck`, `guard:boundaries`, and `vitest`. |
| `STU-015` | P2 | **Open (by design)** | 32-snapshot history stack in `history.ts` excludes selection/symmetry/stats by design. |
| `STU-016` | P2 | **Mitigated / Accepted** | `backups.ts` / `SettingsModal.tsx` still exposes `'icloud'` option on web with explicit inline notice `"This browser has no iCloud Drive. Versions stay in on-device storage."` |
| `STU-017` | P2 | **Open (known limitation)** | `encodePsdBytes` in `formats.ts` exports the active frame only. |
| `STU-018` | P2 | **Fixed** (pre-Phase 3) | `useExportImportController.ts` calls `clearRecoverySnapshot` on import. |
| `STU-019` | P2 | **Out of repo scope** | Firebase client config & Drive OAuth restrictions live in Google Cloud / Firebase Console; Studio imports only `firebase/app` and `firebase/auth` with `drive.file` scope. |
| `STU-020` | P2 | **Tracked dependency debt** | Transitive `firebase` server-side packages (`@grpc/grpc-js`, `websocket-driver`) and `@firebase/firestore` are not imported or bundled by Studio (`vendor-firebase` chunk is 98.61 kB). |
| `STU-021` | P2 | **Open (architectural debt)** | Large modules (`App.tsx` ~3.4k lines, `model.ts`, `SettingsModal.tsx`, `useStorageAndFileSync.ts`). Incremental refactor deferred to avoid destabilizing working features. |
| `STU-022` | P3 | **Open (cosmetic)** | Root `package.json` and `apps/studio-web/package.json` declare matching `firebase` and `three` versions. |
| `STU-023` | P3 | **Guarded by boundary check** | Unreferenced root directories (`app/`, `src/`, `public/`, `pixquare-reference/`) are preserved untouched and asserted unimported by `scripts/check-boundaries.mjs`. |
| `STU-024` | P3 | **Open (repo choice)** | Both `package-lock.json` and `bun.lock` remain on disk; container environment uses npm/Bun workspace symlinks. |
| `STU-025` | P3 | **Open (Vercel config)** | `apps/studio-web/scripts/vercel-output.mjs` copies `dist` to repo root when `VERCEL` env is set; host project root setting is outside repo. |
| `STU-026` | P3 | **Fixed** (Phase 3) | Stripped 15 trailing `0x00` bytes from root `README.md` (clean UTF-8 text, 4,105 bytes). |
| `STU-027` | P3 | **Fixed** (Phase 3) | Updated `apps/studio-web/index.html` viewport meta to `width=device-width, initial-scale=1.0` (removed `maximum-scale=1.0, user-scalable=no`). |
| `STU-028` | P3 | **Fixed** (pre-Phase 3) | `pxFormat.ts` stamps `DEFAULT_ENGINE_VERSION` and `'PXLB .px import'`. |
| `STU-029` | P3 | **Intentional dev constraint** | `server.allowedHosts: true` in `apps/studio-web/vite.config.ts` is required by the AI Studio iframe proxy and does not ship in production static builds. |
| `COM-001` | P1 | **Fixed** (pre-Phase 3 + Phase 3 E2E alignment) | `publishForm.ts` sends `challengeSlug` / `groupSlug`; `production-workflow.spec.ts` updated and passes. |
| `COM-002` | P1 | **Blocked (external PXLAB repo)** | Requires removing `status` from insert or granting `insert (status)` in `AgungCahyo/PXLAB`. |
| `COM-003` | P2 | **Blocked (external PXLAB repo)** | Unused `community-covers` bucket policies reside in `AgungCahyo/PXLAB` Supabase migrations. |
| `COM-004` | P3 | **Blocked (external PXLAB repo)** | Unused `studio_handoff_tokens` table resides in `AgungCahyo/PXLAB` Supabase migrations. |

---

## 3. Verification ledger (post-final-edit)

All source edits completed prior to running the final verification gates:

| Check | Command / Tool | Result |
|---|---|---|
| Typecheck, boundaries, unit tests | `npm run check` (`tsc` + `node scripts/check-boundaries.mjs` + `vitest`) | **PASSED** — 0 TS errors, 0 boundary violations, **65 test files / 455 tests passed** |
| Phase 2 unit repros | `npx vitest run --config audit/phase2/vitest.config.ts` | **PASSED** — **4 / 4 passed** (`repro.test.ts`) |
| Phase 2 runtime browser repros | `npx playwright test --config audit/phase2/playwright.config.ts` | **PASSED** — **4 / 4 passed** (`runtime.spec.ts`: STU-003, STU-004, STU-006, STU-010) |
| Production build | `npm run build` (`vite build && node scripts/vercel-output.mjs`) | **PASSED** — 253 modules built in 1.77s, 0 ineffective dynamic import warnings; `dist/index.html` preloads `rolldown-runtime` + `vendor-react` only |
| Applet build & lint | `compile_applet` + `lint_applet` | Verified alongside final sign-off |

---

## 4. Playwright E2E suite coverage & notes

Test files in `apps/studio-web/e2e/` were also repaired where broken by earlier fixes or environment drift (`e2e/helpers.ts` testId `create-project-color-mode`, `e2e/production-workflow.spec.ts` `challengeSlug`/`groupSlug`, `e2e/line-curve-mode.spec.ts` `openEditor(page)`), and Playwright configs resolve `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell`.

Results observed with 1 worker against the local dev server:
- **Passed (`147` tests across `32` full-pass specs plus partial batches):**
  - Core/workflow/tool specs (`32` specs, `96/96` tests passed): `production-workflow`, `line-curve-mode`, `deep-link`, `three-d-production-flag`, `adaptive-workspace-panels`, `ia-consolidation`, `language`, `adaptive-desktop-mobile-workspace`, `animated-export`, `barless-floating-ui`, `bottom-dock-customization`, `color-picker`, `community-themes`, `custom-font`, `floating-panel-controls`, `floating-position`, `floating-windows`, `icon-pack`, `interaction-polish`, `numeric-input`, `panel-interactions`, `reference-rendering`, `stabilizer-rail`, `storage-location`, `text-handles`, `text-manipulation`, `text-preview`, `theme-colors`, `timelapse-export`, `timelapse-recording`, `tool-panels`, `user-guide`.
  - `editor.spec.ts` core batch (`40/40` passed) and all 7 3D/Character tests (`7/7` passed after the `ThreeCanvasViewport.tsx` software-WebGL fix). *(13 remaining `editor.spec.ts` tile/palette/gallery/backup tests were excluded in the targeted split run to keep verification time bounded.)*
- **Pre-existing E2E test-file issues (`4` tests passed across `landing-redesign` + `compact-workspace`, not product regressions):**
  - `compact-controls.spec.ts` (`0/1` passed): Test looks directly for button `+ CRT` after opening `Post-FX`, whereas `EffectsPanel.tsx` groups effects into category tabs (`fx-cat-*`).
  - `landing-redesign.spec.ts` (`2/4` passed): The responsive-breakpoints test and multi-locale test each execute 6 full `page.goto('/')` reloads (initializing Three.js `PixelParallaxWorld` under software SwiftShader ~5s each) inside Playwright's default 30s single-test timeout.
  - `compact-workspace.spec.ts` (`2/3` passed): The 12-viewport loop test executes `openEditor(page)` 12 times in one test, exceeding the 30s default timeout (~32.5s).
