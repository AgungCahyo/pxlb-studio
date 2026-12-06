# PXLB final production audit — Phase 1

Date: 2026-12-06  
Mode: read-only. No application source was modified.  
HEAD: `7c855e5` on `main`.

Companion files in this directory: `REPOSITORY_STRUCTURE.md`, `ARCHITECTURE_AUDIT.md`, `FEATURE_IMPLEMENTATION_AUDIT.md`, `TECHNICAL_DEBT.md`, `RISK_REGISTER.md`, `AUDIT_EXECUTION_LOG.md`.

Phase 2 was run after approval (`phase2/PHASE2_RESULTS.md`), followed by Phase 3 remediation and verification (`phase3/PHASE3_REMEDIATION_AND_VERIFICATION.md`). The sections below are the Phase 1 record; where Phase 2 or Phase 3 updated a conclusion or status, the newer report wins.

## 1. Executive summary

The checkout that is actually on disk is PXLB Studio, a Vite and React editor published toward `https://studio.pxlb.fun`. The 2D editor is a real application: drawing, layers, timeline, palette, effects, tiles, text, JSON save, and IndexedDB recovery are wired into `App.tsx` and covered by a unit suite that passed (450 tests). That suite does not make the product production-verified. This audit did not open the site in a browser and did not call `pxlb.fun`.

No P0 defect was confirmed in this repository. Seven P1 issues were confirmed in source: an effect cache that can reuse another frame's pixels on large canvases, binary importers that silently clip to 512 pixels, publish uploading the onion-skin preview, crash recovery that disappears when IndexedDB fails, Community tokens stored in `sessionStorage` without a Content-Security-Policy, session revocation that fails open, and a committed production env that cannot refresh those tokens unless the host injects extra variables.

The Community repository `AgungCahyo/PXLAB` is **NOT AUDITED**. Database rules, nonce consumption, and publish authorization live there. Studio encryption cannot be praised or blamed: Studio never decrypts a handoff.

3D view, character and object meshes, and GLB export exist in code and stay off in a production build unless `NEXT_PUBLIC_PXLB_3D_ENABLED` is set. The production HTML still preloads the 2.6 MB geometry chunk.

Phase 2 should start with the Community repository and with browser checks of the seven P1 items. Do not start that work until this report is reviewed.

## 2. Repository identification

| Product | Expected repo | What was available |
|---|---|---|
| Studio | `studio-engine-pxlb`, production `https://studio.pxlb.fun` | Audited. Folder name matches. Git remote is `https://github.com/AgungCahyo/pxlb-studio.git`. |
| Community | `AgungCahyo/PXLAB`, production `https://pxlb.fun` | Not on disk. Not cloned. **NOT AUDITED.** |

npm package name: `@pxlb/studio-next`. Workspaces: `@pxlb/document`, `@pxlb/engine`, `@pxlb/studio-web`.

## 3. Actual architecture overview

Studio is a static SPA. `main.tsx` mounts one `App`. Routes are pathname strings in `routing.ts` (`/`, `/dashboard`, `/new`, `/editor`, and legal pages). Unknown paths render the landing page. Hosting rewrites every URL to `index.html`.

Artwork state is `ProjectDocument` in `@pxlb/document`. Pixel operations that are independent of React are in `@pxlb/engine`. The editor session adds `activeLayerId`, selection masks, and symmetry in React state. Those session fields are not what the gallery JSON saves, except the document itself.

Pixels reach the screen through a 2D canvas. Three effects can run on a hidden WebGL2 context and are read back as pixels. A Three.js viewport builds meshes from those pixels when the 3D flag is on. It does not write meshes back into cels. The landing page has a separate Three.js scene.

Save path: IndexedDB gallery, a `localStorage` mirror, a 350 ms recovery journal, optional autosave, optional disk file, optional Google Drive. Community publish sends a flattened PNG, not the layer document.

There is no application server, no ESLint, no CI workflow, and no real import-boundary check in this repo.

Detail: `ARCHITECTURE_AUDIT.md`, `REPOSITORY_STRUCTURE.md`.

## 4. Feature implementation status

Nothing in this audit is marked **VERIFIED**. Unit tests that passed are **TESTED** or **PARTIALLY VERIFIED**. Browser and production hosts were not exercised.

Implemented and present on the default 2D path: drawing tools (curve is a line mode), selection and transforms, layers, timeline, palette, indexed and RGBA modes, canvas resize, 32-step undo, JSON save/load, autosave and recovery when IndexedDB opens, effects and lighting brushes, tileset, text, floating panels, workspace profiles, and the Community publish/handoff **client**.

Implemented with a confirmed functional gap: `.px` / Aseprite / PSD import (512 clamp and `.px` field loss), PSD export (active frame), effect rendering on large canvases (cache key), publish (onion skin), recovery without IndexedDB.

Implemented only when the 3D flag is on (off in the committed production env): 3D view, character and object meshes, GLB export, 3D publish attachment.

Not implemented: SVG export, iCloud backup, an in-app marketplace, AES-GCM inside Studio, single-use nonce enforcement inside Studio.

Blocked: every Community server and database control, live Drive sign-in, live handoff against `pxlb.fun`.

Full table: `FEATURE_IMPLEMENTATION_AUDIT.md`.

## 5. Architectural weaknesses

- One module graph serves the marketing page and the editor, so production preloads 3D mesh code that the flag hides (`STU-013`, `STU-021`).
- Importers bypass `assertValidDocument` and use a smaller canvas limit than the document model (`STU-002`, `STU-009`).
- Two session checks exist. Reload uses the lenient one. Publish uses the stricter one (`STU-006`).
- Gallery state is written twice, and the second write's failure is ignored (`STU-008`).
- The boundary script and the lint script report success without inspecting the issues above (`STU-014`).

## 6. Technical debt

The expensive debt is concentration of behavior in `App.tsx`, `model.ts`, and `useStorageAndFileSync.ts`, a snapshot undo stack that the history module itself calls temporary, dual lockfiles, unreferenced trees (`app/`, root `src/`, root `public/`, `pixquare-reference/`), and a Firebase client config committed because production env overrides are blank.

Line count is not the reason to split those files. The reason is that publish pixels, landing weight, and recovery cleanup already move together.

Detail: `TECHNICAL_DEBT.md`.

## 7. Security concerns from static inspection

Confirmed in Studio, with exploitation limits stated:

- Access and refresh tokens are plaintext in `sessionStorage`. No Content-Security-Policy is configured. No DOM XSS sink was found in `apps/studio-web/src` (`STU-005`).
- Epoch polling treats errors, non-200 responses, and `enforced: false` as "session still valid" (`STU-006`).
- Publish success links accept any `https` URL (`STU-010`).
- The committed Firebase web config (project `pxlbstudio`) is the production fallback. It is a client config, not a service-account key. Restrictions on that key were not visible (`STU-019`).
- `npm audit`: 5 high, 0 critical. They trace through Firebase's server-oriented transitive packages. Studio source imports Auth only. Reachability was not shown (`STU-020`).
- `.gitignore` does not ignore `.env`, but the tracked env files do not contain a service-role key. `.env.development` only sets a local community origin.

Not established, because Community was not readable: RLS, storage policies, nonce single-use, ticket decryption, and whether publish authorizes `challengeId` / `groupId` / `forkedFrom`. Absence of an AES call in Studio is not evidence that the server path is safe.

## 8. Performance concerns

`npm run build` succeeded and emitted:

| Chunk | Size |
|---|---|
| Main `index-*.js` | 2,482.77 kB (gzip 711.98 kB) |
| `geometryBuilder-*.js` | 2,591.26 kB (gzip 734.02 kB), modulepreloaded from `index.html` |
| `threeWorker-*.js` | 2,263.48 kB, loaded when a worker is constructed |
| Firebase chunk | 98.61 kB (gzip 29.90 kB), modulepreloaded |
| CSS | 238.06 kB (gzip 37.22 kB) |

The HTML shell also pulls Google Fonts from `fonts.googleapis.com`. Undo retains up to 32 document snapshots. Recovery and gallery saves each base64-copy every cel. Effect caching is bounded (24 entries, 32 MB) but its key is wrong for large buffers (`STU-001`), so it can both save work and show the wrong work.

## 9. Integration risks

Studio's handoff client:

1. Reads `#pxlb_nonce=<uuid>` only from the fragment.
2. Deletes that fragment immediately.
3. POSTs `{ nonce }` to `https://pxlb.fun/api/studio/session` in production (origin from `VITE_COMMUNITY_ORIGIN`, localhost rejected when `import.meta.env.PROD`).
4. Stores whatever access and refresh tokens the JSON body contains.
5. Polls `POST /api/studio/epoch` every 45 seconds.
6. Publishes with `Authorization: Bearer` to `/api/studio/publish`.

Refresh targets Supabase directly when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist. The committed production env does not define them (`STU-007`).

Project ids in the hash open a local gallery row or offer to create a local document with that id. Studio does not check that the Community user owns that id. Cross-user writes would require the Community publish route to ignore the bearer. That route was not in this audit.

A failed redeem cannot be retried (`STU-011`). Publish can include onion-skin ghosts (`STU-003`). A GLB is attached only when the 3D flag is on and the user picks `3d` or `both`. With the flag off, output is forced to `2d`.

Return navigation for `return_to` is origin-pinned. Logout sends the user to `/api/studio/logout` on the community origin. What that route does to the refresh token is **BLOCKED**.

## 10. Build and test results

| Check | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | No type errors. |
| `npm test` (Vitest 5.1.2) | 0 | 64 files, 450 passed, 0 failed. No skipped count printed. |
| `npm run guard:boundaries` | 0 | Stub. Not a real check. |
| `npm run build` | 0 | 252 modules. Chunk-size warnings and one ineffective dynamic import. |
| `npm audit` | 0 | 5 high, 0 critical. |
| Playwright (`npm run test:e2e`, 36 specs) | not run | Would start the dev server. |

Node `v26.3.0`. npm printed `Unknown env config "devdir"`. Vitest printed an experimental `localStorage` warning. Command log: `AUDIT_EXECUTION_LOG.md`.

## 11. Prioritized findings

| Severity | Count | IDs |
|---|---|---|
| P0 | 0 | — |
| P1 | 7 | STU-001 effect cache, STU-002 import clip, STU-003 onion-skin publish, STU-004 recovery fallback, STU-005 sessionStorage tokens and no CSP, STU-006 epoch fail-open, STU-007 refresh env missing from committed production file |
| P2 | 14 | STU-008 through STU-021 |
| P3 | 8 | STU-022 through STU-029 |

Detail, file paths, and remediation: `RISK_REGISTER.md`.

## 12. Areas requiring runtime verification

- Draw, undo, save, reload, and recovery on `/editor` with IndexedDB available and with IndexedDB blocked.
- Effect stack on a 256×256 canvas after a one-pixel edit.
- Import of a `.px` wider than 512, then a JSON round trip of the same document.
- Publish with onion skin on and off, against a test Community account.
- Handoff from `pxlb.fun`: fragment stripped, session stored, logout, expired token, epoch endpoint failure.
- Whether the live production build contains a Supabase URL.
- Response headers on `https://studio.pxlb.fun`, especially CSP.
- First-load transfer size of `/`.
- Drive sign-in scope and persistence.
- The entire Community server, schema, and RLS program.
- The 36 Playwright specs.

## 13. Recommended Phase 2 testing plan

Do not treat this as permission to start. Wait for review.

1. Obtain `AgungCahyo/PXLAB` and audit RLS, storage policies, handoff SQL, nonce single-use, and publish authorization before any Studio security sign-off. Studio findings do not substitute for that.
2. Reproduce STU-001, STU-002, STU-003, and STU-004 in a browser. They are the functional P1s that do not need Community data to demonstrate.
3. With a test account, run the handoff, publish, logout, and expiry cases for STU-005, STU-006, STU-007, STU-010, and STU-011. Record the production env actually baked into the bundle.
4. Measure the `/` network waterfall against STU-013.
5. Run the Playwright suite and file failures separately. Do not edit tests to make them pass as part of the audit.
6. Only after those results, decide which P1 fixes to schedule. This phase did not change product code.

## Confirmation

No application source, test, migration, or configuration file was modified. New files are the seven documents in `audit/`. `npm run build` wrote gitignored `dist` output.
