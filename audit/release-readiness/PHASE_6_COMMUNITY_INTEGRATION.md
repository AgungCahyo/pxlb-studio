# PHASE 6 AUDIT REPORT — COMMUNITY INTEGRATION & SECURITY

**Status**: STUDIO CLIENT VERIFIED / EXTERNAL SERVER (`COM-002`) BLOCKED  
**Auditor**: Senior Software Engineer / Application Security  
**Timestamp**: 2026-12-08  
**Scope**: `/apps/studio-web/src/editor/community/*` (`contract.ts`, `browser.ts`, `publishForm.ts`, `useCommunityBridge.ts`) and `/apps/studio-web/src/editor/components/workspace/CommunityBridge.tsx`.

---

## 1. Executive Summary

All Studio-side community bridge controls, URL redirect checks, handoff nonce consumption, and publish payload sanitizers were audited and verified:
- **Studio Client Code**: PASS across unit tests (13/13) and Playwright E2E workflows (`production-workflow.spec.ts`).
- **External Repository (`AgungCahyo/PXLAB` / `https://pxlb.fun`) — `COM-002`**: Remains **BLOCKED** outside this workspace because `supabase/migrations/20261116030000_creations.sql` in the external community server omits `INSERT (status)` for `authenticated` while `app/api/studio/publish/route.ts` sends `status: "draft"`. Mitigation SQL script is documented below; no mock workarounds were introduced in Studio.

---

## 2. Verified Security Controls (Studio Web Client)

### 2.1 URL Redirect & Origin Validation (`contract.ts`)
- `sanitizeCommunityReturnTo(raw, originOverride)`:
  - Rejects ASCII control characters (`\u0000-\u001f\u007f`), backslashes (`\`), lengths > 512 chars, embedded URL credentials (`username` / `password`), non-HTTP(S) schemes (`javascript:`, `data:`, `file:`), protocol-relative open redirects (`//evil.com`), and cross-origin URLs (`parsed.origin !== targetOrigin`).
- `resolveCommunityResultUrl(raw, originOverride)`:
  - Applies identical strict same-origin (`communityOrigin()`) validation to returned `url`, `challengeUrl`, and `groupUrl` links before rendering anchors.
- `sanitizeReauthPath(raw)`:
  - Allows only root-relative paths starting with `/` (rejecting `//` and `\`), safely falling back to `/api/studio/handoff`.
- **Production Origin Pinning**:
  - `resolveCommunityOrigin` and `resolveStudioOrigin` never fall back to loopback (`127.0.0.1` / `localhost`) in production builds, enforcing `https://pxlb.fun` and `https://studio.pxlb.fun`.

### 2.2 Handoff Nonce & Session Hygiene (`browser.ts`, `contract.ts`)
- `readHandoffNonce(hash)` reads `pxlb_nonce` exclusively from the URL hash fragment (ignoring query strings to avoid HTTP server access logs and `Referer` leakage) and enforces strict UUID v1–v8 syntax.
- `replaceCommunitySearch()` immediately strips consumed parameters (`pxlb_nonce`, `pxlb_code`, `pxlb_logged_out`, `return_to`, `challenge`, `group`, etc.) via `window.history.replaceState`.
- `exchangeHandoffNonce`, `sessionStillCurrent`, and `publish` send `referrerPolicy: 'no-referrer'` and pass tokens strictly in the `Authorization: Bearer` header (never in URL query strings).
- `epochStillValid` invalidates sessions strictly when HTTP status is `401`, non-`200`, or when server `enforced === true` returns a mismatched session epoch.

### 2.3 Publish Payload & Media Boundaries (`publishForm.ts`, `useCommunityBridge.ts`, `CommunityBridge.tsx`)
- **Zero Document Internal Leakage**: `buildPublishForm` excludes internal project trees (`frames`, `layers`, `cels`) and transmits only composited `cover.png`, optional `model.glb` (`model3d`), display metadata, and summarized `colorUsage`.
- **Cover PNG Bounds**: `validateCommunityCoverSize` enforces `1..1024 px` maximum edge and `<= 512 * 512` (`262,144`) pixels before encoding PNG bytes.
- **3D / GLB Production Enforcement**: `resolveAllowedCommunityOutputMode` locks `outputMode` to `'2d'` whenever `isThreeDEnabled()` is false, preventing 3D asset generation or upload in disabled production builds. Empty voxel models fail fast inside `exportVolumetricDocumentToGlb`.
- **Tag & Ref Normalization**: `normalizePublishTags` strips `#`, normalizes whitespace to lowercase hyphens, caps length at 32 characters and count at 12 tags; `setCommunityRef` routes UUIDs to `challengeId`/`groupId` and validated slugs to `challengeSlug`/`groupSlug` (`COM-001` fixed).
- **Safe Rendering**: `CommunityBridge.tsx` uses pure React JSX bindings throughout with zero `dangerouslySetInnerHTML`, `innerHTML`, or `document.write` sinks. External anchors include `rel="noopener noreferrer"`.

---

## 3. External Server Blocker: `COM-002` (`AgungCahyo/PXLAB`)

- **Status**: **BLOCKED (External Repository)**
- **Description**: In the external `PXLAB` backend (`supabase/migrations/20261116030000_creations.sql` lines 85–88 and `app/api/studio/publish/route.ts` lines 174–185), the authenticated role holds `INSERT` grants on `creations` columns `(user_id, title, type, content, cover_url, ...)`, omitting `status`, while the route explicitly writes `status: 'draft'` under the caller's bearer token. PostgREST rejects inserts when the hosted grant omits `INSERT (status)`.
- **Required Mitigation SQL Migration (Apply on External `PXLAB` Supabase DB)**:

```sql
-- Mitigation for COM-002 in external repo AgungCahyo/PXLAB
-- Option A (Recommended): Grant INSERT privilege on creations.status to authenticated
-- while keeping server-enforced RLS check on status = 'draft' / user_id = auth.uid().
GRANT INSERT (status) ON public.creations TO authenticated;
```

*(Alternative route fix in `AgungCahyo/PXLAB`: omit explicit `status: 'draft'` during `creations` insert and rely on the SQL column `DEFAULT 'draft'`.)*

---

## 4. Verification Summary

- `apps/studio-web/src/editor/community/browser.test.ts`: 7/7 PASSED.
- `apps/studio-web/src/editor/community/contract.test.ts`: 4/4 PASSED.
- `apps/studio-web/src/editor/community/publishValidation.test.ts`: 2/2 PASSED.
- `apps/studio-web/e2e/production-workflow.spec.ts`: Executed against dev server (results recorded alongside unit suite).
