# Phase 2 results

Date: 2026-12-06. Approved after the Phase 1 report. Application source was not modified. New files are under `audit/phase2/`. Playwright wrote gitignored `test-results/`.

## What was executed

| Check | Result |
|---|---|
| Community clone | Public `https://github.com/AgungCahyo/PXLAB.git` at `ea38afc` (`feat: enhance community and activity features`). Read outside the Studio repo. Not committed here. |
| `npx vitest run --config audit/phase2/vitest.config.ts` | Exit 0. 4 passed, 0 failed. |
| Playwright `audit/phase2/runtime.spec.ts` | STU-003 passed. STU-004 passed. STU-006/STU-010 passed. An earlier STU-003 attempt timed out in `openEditor` because `e2e/helpers.ts` asks for `create-color-mode` and the page id is `create-project-color-mode`. The rerun omitted that option. |
| `GET https://studio.pxlb.fun/` | 200 from Vercel. Headers below. |
| `GET https://studio.pxlb.fun/assets/index-CGGnTep3.js` | File contains `pxlb.fun`. It does not contain `supabase.co` or `auth/v1/token`. |
| `POST https://pxlb.fun/api/studio/session` | Not sent. A live write to production was not required once the route source was readable. |

The production HTML uses the same chunk names as the local production build from Phase 1, including `geometryBuilder-DOtt_Dn5.js` and `vendor-firebase-gBANRLoO.js`.

## Studio findings that are now runtime-confirmed

### STU-001 — confirmed by execution

`audit/phase2/repro.test.ts` built two 160×160 RGBA buffers. They differ only at byte indexes 1 and 3. `hashBytesFast` returned the same value. With the cache on, bloom of the edited buffer matched bloom of the blank buffer. With `useCache: false`, the edited buffer's bloom differed. A 32×32 pair did not share a hash.

### STU-002 — confirmed by execution

A 600×16 RGBA document with guides was encoded with `encodePxBinary` and decoded with `decodePxBinary`. The decoded canvas was 512×16. Guides were `[]`, `textObjects` was `{}`, and `threeD` was absent. The pixel at x=511 survived.

### STU-003 — confirmed in Node and in Chrome

`compositeWithOnionSkin` on a two-frame document differed from `compositeDocument`. In Chrome, two intercepted `POST /api/studio/publish` bodies were captured, one before `toggle-onion` and one after. The bodies were not equal. The local project was not uploaded as JSON. The dev server mocked the Community response, so this does not prove the live `pxlb.fun` route stored the image.

### STU-004 — confirmed in Chrome

`indexedDB.open('pxlb-studio-db')` was forced to throw. After one pixel edit, `sessionStorage['pxlb.recovery.active']` was set. After reload the editor canvas was back and `recovery-modal` was absent, while the sessionStorage snapshot was still present.

### STU-005 — live headers confirmed, theft not demonstrated

`https://studio.pxlb.fun/` responds with `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and `Strict-Transport-Security`. There is no `Content-Security-Policy`. No XSS sink was found in Phase 1. Token theft was not attempted.

Community `POST /api/studio/session` returns `sessionMode: "access_token_only"` and does not include `refreshToken` (`app/api/studio/session/route.ts` lines 33–36 and 49–58). The refresh-token half of STU-005 is not what this Community revision sends. The access token is still returned to Studio and stored in `sessionStorage`.

### STU-006 — confirmed in Chrome for an unexpired token

Epoch was mocked as HTTP 500. The signed-in chip `community-user` stayed visible. That matches `epochStillValid`: anything other than 401 or an enforced epoch mismatch keeps the session. An expired token is a different path: `verifyCommunitySession` tries to refresh and, with no Supabase URL, drops it. The browser failure on the first expired-token attempt showed that drop. It does not cancel the 500 fail-open result.

### STU-007 — confirmed on the live bundle

The deployed `index-CGGnTep3.js` has no `supabase.co` host and no `/auth/v1/token` string. A build of this revision cannot refresh a Community access token. That matches Community's choice to withhold the refresh token, so the missing env var does not currently enable a second refresh path. Sessions still end when `expiresAt` passes.

### STU-010 — confirmed in Chrome

The mocked publish response `url` was `https://example.invalid/phish`. `community-published-link` used that href.

### STU-013 — confirmed on the live host

`https://studio.pxlb.fun/` modulepreloads `geometryBuilder-DOtt_Dn5.js` (about 2.6 MB) and `vendor-firebase-gBANRLoO.js` on the landing document.

## Community repository (now inspected)

Source of truth: `AgungCahyo/PXLAB` `ea38afc`. This is a code review of that revision. The hosted database was not queried, so a grant or policy changed only in the Supabase dashboard would not appear here.

### What the handoff actually does

1. `GET /api/studio/handoff` requires a logged-in profile. It seals `{ accessToken, refreshToken, user, epoch, context }` with AES-GCM (`lib/studio/handoff.ts` lines 64–77). The key is SHA-256 of the server handoff secret. Studio never sees this blob.
2. The sealed string is inserted into `studio_handoffs` for the current user. The HTML bridge redirects to `https://studio.pxlb.fun/#pxlb_nonce=<uuid>` (`lib/studio/bridge.ts` lines 62–98). The fragment is not sent to Studio's host as a query string.
3. Ticket lifetime in the seal is 60 seconds (`handoff/route.ts` line 159). The table constraint allows at most 2 minutes.
4. `POST /api/studio/session` calls `consume_studio_handoff`. The SQL function updates `consumed_at` only when it is null and `expires_at` is in the future, and returns the sealed text (`20261130120000_studio_handoff.sql` lines 76–96). A second consume gets null. Single-use is in the database, not in Studio.
5. The session JSON gives Studio the access token and `sessionMode: "access_token_only"`. The refresh token stays inside the seal.
6. Logout calls `bump_studio_epoch` and `signOut({ scope: "local" })`. It does not revoke the access token at Supabase. Revocation is the epoch check. `bumpStudioEpoch` swallows errors (`lib/studio/epoch.ts`).
7. Publish uses the bearer user's Supabase client, not a service role (`lib/studio/bearer.ts`). It inserts a `creations` row with `user_id` of that user, uploads the PNG under `{userId}/{creationId}/`, and checks challenge membership and group membership before attaching those. `forkedFrom` must be another published creation. `pixel-creations` storage policies restrict writes to the caller's first path segment and public read to `cover.png` of a published row (`20261116100000_pixel_creations.sql`).

Origin checks on session, epoch, and publish compare the `Origin` header to the Studio allowlist. Browsers enforce that. A non-browser client can set the header. The nonce is the actual ticket secret.

### COM-001 — Studio challenge and group slugs are dropped on publish

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed by reading both repositories. A live publish was not sent. |
| Studio | `apps/studio-web/src/editor/community/publishForm.ts` lines 119–124 set form fields `challengeId` and `groupId` from the launch context. Community handoff puts a slug in `#challenge=` and `#group=` (`lib/studio/bridge.ts` lines 77–82). |
| Community | `app/api/studio/publish/route.ts` lines 103–106 and 257–264. `challengeId` must be a UUID. A slug is parsed as null. The slug field the server accepts is `challengeSlug`, which Studio does not send. The route does not return 400 for a non-UUID `challengeId`. The creation is published and the challenge or group link is skipped. |

User impact: Launching Studio from a challenge or group and publishing with the attach box checked does not enter that challenge or post to that group.

Remediation: Studio should send `challengeSlug` and `groupSlug`, or Community should treat a non-UUID `challengeId` as a slug. Add one contract test that uses `spring-jam` rather than a UUID.

### COM-002 — Publish insert sets `status`, which authenticated is not granted to insert

| | |
|---|---|
| Severity | P1 |
| Status | Confirmed mismatch in the migration and the route. Not executed against the hosted database. |
| Path | `supabase/migrations/20261116030000_creations.sql` lines 85–88. `app/api/studio/publish/route.ts` lines 174–185. |
| Evidence | `status` defaults to `draft`. `authenticated` may update `status`. The insert grant is `user_id, title, type, content, cover_url` plus later grants for category, caption, tags, color usage, png download, and forked_from. `status` is not in any insert grant. The route still sends `status: "draft"` through the user bearer client. |

User impact: If the hosted grants match these files, PostgREST rejects the insert and publish returns `invalid_input` before a cover is stored. If the dashboard granted `status` outside git, this does not apply. That dashboard was not visible.

Remediation: Omit `status` on insert and rely on the default, or `grant insert (status)`. Verify with one publish from a test account.

### COM-003 — `community-covers` allows any authenticated upload and public read

| | |
|---|---|
| Severity | P2 |
| Status | Confirmed in SQL. No TypeScript reference to the bucket was found. Studio publish uses `pixel-creations`. |
| Path | `supabase/migrations/20261130120000_studio_handoff.sql` lines 27–40. |

The insert policy checks only `bucket_id`. Any signed-in user can upload an object at any name. Public select covers the whole bucket. If this migration has been applied, the bucket is a public drop box for authenticated users even though the app code does not use it.

Remediation: Drop the bucket and policies, or constrain the object name to `{auth.uid()}/%` and stop marking the bucket public unless covers are meant to be world-readable.

### COM-004 — `studio_handoff_tokens` stores plaintext tokens and is unused

| | |
|---|---|
| Severity | P3 |
| Status | Confirmed unused by application code. RLS allows only `service_role`. |
| Path | Same migration, lines 2–24. |

No route inserts into this table. The live path is the sealed `studio_handoffs` table. The plaintext table remains a footgun if a later change writes tokens there. Service role bypasses RLS.

## Phase 2 verdict

| ID | After Phase 2 |
|---|---|
| STU-001 | Reproduced |
| STU-002 | Reproduced |
| STU-003 | Reproduced, including the publish body |
| STU-004 | Reproduced in Chrome |
| STU-005 | No CSP on the live host. Access token still goes to `sessionStorage`. Refresh token is not issued by this Community revision. |
| STU-006 | Reproduced for HTTP 500 with an unexpired token |
| STU-007 | Live bundle has no Supabase refresh URL |
| STU-010 | Reproduced |
| STU-013 | Reproduced on `https://studio.pxlb.fun/` |
| COM-001 | New. Challenge and group publish context does not survive the form contract |
| COM-002 | New. Insert privilege for `creations.status` does not match the publish route. Needs one live publish to confirm the hosted grants |

No P0 was confirmed. Publishing, challenge attachment, and logout revocation still need one authorized account on the real hosts before a release sign-off. The Playwright suite of 36 specs was not run as a whole.

## Source control

Studio application source, tests, and config were not edited. `git status` should show `audit/` plus the pre-existing untracked `theme.json`.
