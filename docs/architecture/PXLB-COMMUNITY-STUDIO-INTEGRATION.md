# PXLB Community and Studio Next integration

**Date:** 2026-11-30
**Status:** Implemented in both repositories. Contract tests and the Studio navigation chrome passed. A live Google OAuth session and a live publish against Supabase were not executed in this environment.

## Selected architecture

PXLB Community (`the commons`, Next.js) stays the primary application and the source of identity. PXLB Studio Next (`studio-engine-pxlb`, Vite) stays a separate application. There is no monorepo merge and no copy of the Studio source into Next.js.

Local ports:

- Community: `http://127.0.0.1:3001` (`npx next dev -p 3001`). Studio already binds port 3000 with `strictPort`, and Playwright uses that origin.
- Studio: `http://127.0.0.1:3000`.

Production hostnames, configured in the repo and not yet verified on DNS:

- Community: `https://pxlb.fun`
- Studio Next: `https://studio.pxlb.fun`

Community reads `STUDIO_ORIGINS`. Studio reads `VITE_COMMUNITY_ORIGIN`. Both stay allowlists. In production, a missing value resolves to those hostnames, and `localhost` / `127.0.0.1` entries are dropped. Development still defaults to Community `http://127.0.0.1:3001` and Studio `http://127.0.0.1:3000` plus `http://localhost:3000`. The first allowlisted Studio origin is the handoff destination. Logout `return_to` is the Studio page origin, so a session opened on `https://studio.pxlb.fun` returns there. Auth email and OAuth redirects use `NEXT_PUBLIC_SITE_URL` when it is not a local origin; otherwise production uses `https://pxlb.fun`. Cookies are not shared across the two hostnames.

The legacy pixel playground on Community `/create` remains. Studio Next is an additional entry point, not a replacement that deletes the playground.

## Authentication

Logged-in Community `GET /api/studio/handoff` calls `getUser`, loads the profile, and refuses users who still need onboarding. It seals this payload with AES-GCM (12-byte random IV, SHA-256 of `STUDIO_HANDOFF_SECRET` as the key):

- version, expiry (60 seconds), nonce
- user id, username, display name, avatar, role
- access token, refresh token, expiry
- session epoch

The seal is stored server-side. The browser receives an HTML page with `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. That page runs `location.replace` to the first allowlisted Studio origin with `#pxlb_nonce=<uuid>` only. The fragment is not sent to Studio's server, is not a Referer on the next cross-origin request, and is removed with `history.replaceState` before Studio redeems it. Access and refresh tokens are not placed in the URL, the Location header, or the HTML body.

Studio `POST`s `{ nonce }` to `/api/studio/session` with `referrerPolicy: no-referrer`. The route allows only origins that parse as `http:` or `https:` with no userinfo, path, query, or hash. It consumes the ticket once, decrypts it, and returns the tokens in the JSON body. A seal is rejected when it is expired, when its expiry is more than 90 seconds ahead, when the nonce is not a UUID, or when it has already been opened in this process. Error bodies are `invalid_code` and do not echo the ticket. Responses that carry tokens use `Cache-Control: no-store`.

Durable single-use lives in `supabase/migrations/20261130120000_studio_handoff.sql`. The authenticated handoff inserts a row. `consume_studio_handoff` is `security definer`, granted to `anon`, and updates `consumed_at` only when the row is unused and unexpired. The Next.js app calls it with the anon key. There is no select policy on the sealed column. This migration was written and reviewed. It was not applied to a live database in this session.

Until that migration is applied, production handoff returns 503 `handoff_store_unavailable`. Development, and only development, keeps the sealed blob in process memory so one local server can still redeem the nonce. A second instance or a restart cannot redeem it. Memory is not used after a successful database insert, so a ticket cannot be redeemed twice by falling back to memory.

`STUDIO_HANDOFF_SECRET` must be at least 32 characters. In `NODE_ENV=development` a fixed dev secret is used when the variable is missing. In production a missing secret returns 503 `handoff_not_configured`.

Studio stores the session in `sessionStorage` under `pxlb.community.session.v1` and any incoming launch context under `pxlb.community.context.v1`. Sessions returned from `POST /api/studio/session` support `sessionMode: "access_token_only"` (with `refreshToken: null` and `reauthPath`, defaulting to `"/api/studio/handoff"`) as well as legacy `refresh_token` sessions when Supabase client env vars are configured. Studio polls `POST /api/studio/epoch` periodically (every 45 seconds) and on `window` `focus` / `visibilitychange`. When an epoch mismatch, `401`, or expired access token occurs, Studio clears the stored session non-destructively—keeping IndexedDB artwork edits completely intact—and displays inline/modal **Re-auth** prompts linking to `reauthPath` with the preserved launch context.

Incoming launch fragments from Community (`#pxlb_nonce=...&challenge=...&group=...&canvas=...&palette=...&theme=...&return_to=...&project=...&remix_from=...`, plus `session.context`) are parsed by `readCommunityLaunchContext` and stripped cleanly from browser history while preserving unrelated fragment parameters (such as `#panel=1`). Creation context parameters auto-configure the initial canvas dimensions, title, and palette preset (with Lospec slug fallback) and launch the editor; `#project=<id>` locates the project in IndexedDB or presents the **Project Recovery Modal** (`project-recovery-modal`) offering Google Drive sync recovery, crash-snapshot restore, fresh canvas creation with the target `projectId`, or Dashboard navigation. `return_to` is strictly sanitized against `communityOrigin()` (same-origin URLs or `/` paths without `//`) and surfaces `← Back to PXLB` return links across the Landing, Dashboard, HUD, and Publish Success views.

Logout from Studio navigates to `GET /api/studio/logout?return_to={studio origin}`. `return_to` must be an allowlisted origin with no path. Community bumps `studio_session_epoch` when the function exists, signs out locally, and redirects back with `?pxlb_logged_out=1`. Studio clears `sessionStorage` before and after that navigation. Community logout, sign-out of other devices, and sign-out everywhere call the same epoch bump.

Existing Community login and the Google OAuth callback are unchanged. The Studio login link goes to Community `/en/login?next=/api/studio/handoff`.

## Identity

The Community `profiles` row is the identity source. Studio does not create a user table. The bridge shows the username, display name, or a short user id.

## Navigation

Community desktop nav (`data-testid="nav-studio"`) and mobile menu (`data-testid="nav-studio-mobile"`) point at `/api/studio/handoff` for a member, and at login with that path as `next` for a guest. The create page also links to Studio Next. The legacy New Artwork dialog stays.

Studio HUD (`data-testid="community-bridge"`) links home to the Community origin, shows `← Back to PXLB` when `return_to` is present, displays active `Challenge:`/`Group:` chips and `Re-auth` prompts when revoked/expired, and offers Sign in, the signed-in name, Publish, and Log out.

## Publishing

Publishing is an explicit HUD action. Studio sends a 1× flattened PNG cover plus public metadata: `title`, `caption`, `projectId`, `epoch`, `colorUsage` (extracted from opaque pixels), `allowPngDownload`, and optional `tags`, `forkedFrom`, `challengeId`, and `groupId`. Returned `url`, `challengeUrl`, and `groupUrl` values are resolved while preserving cache-busting query strings (e.g. `?v=...`). Studio never sends the IndexedDB `ProjectDocument`, frames, layers, or cels.

Community `POST /api/studio/publish`:

- requires an allowlisted `Origin` and `Authorization: Bearer` access token
- resolves the user with a user-scoped Supabase client (`persistSession: false`) and `getUser(token)`
- accepts a PNG whose dimensions fit the existing Community canvas rules (edge 8..1024, area at most 512×512, file at most the existing PNG byte cap)
- writes a pixel creation whose `content.source_path` is `studio-next/{projectId}`
- checks `studio_session_epoch` when that table exists and rejects a mismatched epoch with `session_revoked`
- inserts `status: draft` when no owned pixel row has that `source_path`, uploads `cover.pending.png` (not publicly served), updates the owned row to `published`, then uploads `cover.png`
- deletes a creation it just inserted when a later step fails, so a new publish does not stay published without a cover
- on a unique conflict for the same owner and `source_path`, reloads that row instead of inserting another
- reuses the existing row on a later publish of the same project

The unique index is in the same migration as the handoff table. Until it is applied, two concurrent first publishes can still insert two rows. User A cannot write `user_id` for User B: the bearer client is the caller's JWT, RLS requires `user_id = auth.uid()`, and the update and delete filters repeat that id. Covers stay on `/api/pixel-cover/{id}`. A failed republish can leave the previous cover in place after the caption update has already been saved. The client still shows a failure, and the next attempt retries.

The editable project stays in IndexedDB (`pxlb-studio-db`). Nothing uploads it automatically. Google Drive is not part of this integration.

A published Studio artwork does not upload `source.json`. The legacy Community editor treats a non-empty `source_path` as a downloadable playground source, so opening that row in the legacy editor will not reconstruct the Studio document. The gallery uses `cover_url` (`/api/pixel-cover/{id}`).

Studio canvases larger than the Community limit are rejected with `invalid_cover`. Studio Next still allows larger documents for local editing.

## Files

Community (`the commons`):

- `lib/studio/origins.ts`, `handoff.ts`, `handoff-store.ts`, `bridge.ts`, `epoch.ts`, `handoff.test.ts`, `publish.ts`, `bearer.ts`
- `app/api/studio/handoff/route.ts`, `session/route.ts`, `logout/route.ts`, `publish/route.ts`, `epoch/route.ts`
- `supabase/migrations/20261130120000_studio_handoff.sql`
- `features/auth/actions.ts` (epoch bump on logout)
- `components/layout/SiteNav.tsx`, `components/layout/MobileMenuSheet.tsx`
- `app/[lang]/(member)/create/page.tsx`, `lib/copy.ts`, `.env.example`

Studio Next:

- `apps/studio-web/src/editor/community/contract.ts`, `contract.test.ts`, `browser.ts`, `browser.test.ts`, `publishForm.ts`, `useCommunityBridge.ts`
- `apps/studio-web/src/editor/components/workspace/{CommunityBridge,WorkspaceModals}.tsx`
- `apps/studio-web/src/editor/components/pages/{StudioLandingPage,StudioDashboardPage,CreateProjectPage}.tsx`
- `apps/studio-web/src/App.tsx`, `apps/studio-web/src/editor/model.ts`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/styles.css`, `apps/studio-web/src/vite-env.d.ts`
- `apps/studio-web/e2e/editor.spec.ts` (bridge chrome), `apps/studio-web/e2e/production-workflow.spec.ts` (handoff, context launch, publish, epoch revocation, missing-project recovery)
- `apps/studio-web/.env.example`

## Verification on 2026-11-30

Automated local:

- Community `npm run typecheck` passed.
- Community `npm test` passed 110 files except two failures on the first full run: the handoff nonce fixture was shorter than a UUID, and `lib/pixel-layers-v3.test.ts` timed out at 5 seconds while the suite was loaded. Both files passed on an isolated rerun (22 tests). Launch gates passed in the full run.
- Community `npm run typecheck` and `npm run build` passed after `POST /api/studio/epoch` (Next.js 16.4.6, 85 routes, including that route).
- Studio `npm run typecheck` and `npm run build` passed after the epoch recheck.
- Studio `npm test`: 34 files, 253 tests passed. That includes the fragment nonce, refresh rotation, refresh failure, expiry without Supabase env, logout flag, epoch mismatch on reopen, and the publish form keys.
- Playwright `community bridge offers PXLB sign-in without changing the canvas` passed in 2.1s after the epoch recheck.

Mocked integration, not a live Supabase project: seal and open, expiry, replay, origin parsing, nonce-only HTML, memory consume versus durable consume, epoch match, and the publish request shape.

Not live Supabase verification. Not Google OAuth verification. No logged-in browser completed a handoff, refresh, logout, or publish against the hosted database. The migration was not applied.

## Production domains and Vercel

These files set the production origins. DNS was not changed, and neither hostname was checked from this session. `https://studio.pxlb.fun` is not claimed to be serving traffic.

| App | File | Value |
| --- | --- | --- |
| Community | `the commons/.env.production` | `NEXT_PUBLIC_SITE_URL=https://pxlb.fun`, `STUDIO_ORIGINS=https://studio.pxlb.fun` |
| Studio | `apps/studio-web/.env.production` | `VITE_COMMUNITY_ORIGIN=https://pxlb.fun` |

`.env.example` and Studio `.env.development` keep the local ports. Community `.gitignore` ignores `.env*` except `.env.example` and `.env.production`.

Vercel needs two projects. Do not point DNS from the repo.

Community project (`the commons`, Next.js):

- Domain to attach in the dashboard: `pxlb.fun`. `www` only if that hostname is also intended.
- Framework preset Next.js. No `vercel.json` was added.
- Production env: `NEXT_PUBLIC_SITE_URL=https://pxlb.fun`, `STUDIO_ORIGINS=https://studio.pxlb.fun`, `STUDIO_HANDOFF_SECRET` (32+ characters), `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The committed `.env.production` already has the two public origins. The secret and Supabase values stay in the Vercel dashboard.
- Supabase Auth Site URL `https://pxlb.fun` and redirect `https://pxlb.fun/auth/callback`. Keep the local callback for development. Google's authorized redirect stays the Supabase callback; the JavaScript origin for Community is `https://pxlb.fun`.

Studio project (`studio-engine-pxlb`):

- Root `vercel.json` installs from the repository root and builds `@pxlb/studio-web`. `outputDirectory` is `dist`, relative to the package Vercel detects (`apps/studio-web`). Do not set the dashboard Output Directory to `apps/studio-web/dist`; Vercel appends that path again and then reports that `dist` is missing. Leave Root Directory as the repository root so the workspace packages install. If it is already `apps/studio-web`, `apps/studio-web/vercel.json` uses the same `dist` output.
- Domain to attach: `studio.pxlb.fun`. This deploy has not been confirmed on that hostname.
- `VITE_COMMUNITY_ORIGIN=https://pxlb.fun` is in `.env.production` and is baked in at build time. Also set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the dashboard before building, or refresh will not run.
- The rewrite sends unknown paths to `index.html` after static files are served.

Apply `supabase/migrations/20261130120000_studio_handoff.sql` before expecting production handoff to succeed. Without it, `GET /api/studio/handoff` returns 503.

## Remaining risks

- The handoff migration is not on the live database. Production handoff fails closed until it is applied. Development still uses process memory.
- The unique publish index is in that same migration. Concurrent first publishes can duplicate rows until then.
- A failed republish can save the new caption before the replacement `cover.png` upload finishes. The previous cover remains. The new creation path deletes its row instead.
- Community local logout does not revoke a Studio refresh token by itself. The epoch check does that only after the migration is applied. Until then, Studio can keep refreshing.
- An epoch request that fails because Community is unreachable leaves the existing Studio session in place.
- Proxy or application logs can still record `GET /api/studio/handoff`. That response no longer contains the seal. The nonce is in the HTML body for the moment before `location.replace`. A debug proxy that stores response bodies would see the nonce, not the tokens. The nonce dies at consume or at 60 seconds.
- Studio documents above the Community canvas limit still cannot be published.
- The legacy playground remains. It cannot reconstruct a Studio project from a publication that has no `source.json`.
