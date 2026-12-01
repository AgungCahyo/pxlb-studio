# PXLB Studio — Phase 0 Production Readiness Audit

**Audit Date:** 2026-12-01  
**Target Domains:**
- Main Website / Community: `https://pxlb.fun` (external Next.js repository `the commons`, NOT present in this workspace)
- Studio: `https://studio.pxlb.fun` (this repository: `apps/studio-web`, Vite + React + TypeScript)

---

## 1. Repository & Domain Boundary Audit

### 1.1 Monorepo Scope
This repository (`studio-engine-pxlb`) contains three workspaces:
- `packages/document` (`@pxlb/document`) — immutable project schema and helpers
- `packages/engine` (`@pxlb/engine`) — deterministic pixel rendering, quantized/RGBA conversions, compositing
- `apps/studio-web` (`@pxlb/studio-web`) — Vite + React web application deployed for `https://studio.pxlb.fun`

The PXLB Community website (`https://pxlb.fun`, Next.js app referred to in `/docs/architecture/PXLB-COMMUNITY-STUDIO-INTEGRATION.md` as `the commons`) lives in a **separate external repository** and runs on port `3001` in local development (`http://127.0.0.1:3001`).

**Audit Implications:**
- Routes and homepage source files for `https://pxlb.fun` (`/`, `/about`, `/privacy`, `/terms`, `/cookies`, `/community-guidelines`, `/copyright`, `/data-deletion`, `/contact`, `/api/studio/*`) cannot be directly inspected or edited from this repository.
- Consequently, all public information and legal routes (`/about`, `/privacy`, `/terms`, `/cookies`, `/community-guidelines`, `/copyright`, `/data-deletion`, `/contact`) must be served directly on `https://studio.pxlb.fun` inside `apps/studio-web` (without requiring authentication), and the corresponding `pxlb.fun` cross-repo integration must be explicitly documented as an external deployment dependency.

### 1.2 Current Application Entry & Routing (`apps/studio-web`)
Currently, `apps/studio-web/src/App.tsx` does not perform client-side pathname routing beyond startup deep-link checks:
- **Opening `/` (`studio.pxlb.fun/`)** immediately boots the full pixel editor (`useEditorHistory` initializes a `32×32` `Untitled` canvas via `createEditorDocument(32, 32, 'Untitled')` on initial mount) with no landing page, no onboarding flow, no project dashboard entry page, and no public legal/info footer or routes.
- **CSS viewport lock (`apps/studio-web/src/styles.css:62-69`)**: `html, body, #root` enforce `height: 100%; overflow: hidden;`. Scrollable landing, dashboard, project creation, and legal pages must establish dedicated scrollable view containers so content does not clip on desktop or mobile while leaving the locked editor workspace intact.
- **`/new-file` deep link (`FIO-ECO-001`)**: `apps/studio-web/src/editor/deepLink.ts` and `useStorageAndFileSync.ts:804-881` parse `/new-file?...` parameters and replace the URL with `/`. Once `/` becomes the Studio Landing Page and `/editor` becomes the editor workspace route, `/new-file` should transition to `/editor` cleanly so reloads stay inside the editor without re-triggering document creation.

---

## 2. Authentication & Session Handoff Audit

### 2.1 Existing Community Auth Integration (`pxlb.fun` ↔ `studio.pxlb.fun`)
Source files inspected:
- `apps/studio-web/src/editor/community/contract.ts`
- `apps/studio-web/src/editor/community/browser.ts`
- `apps/studio-web/src/editor/community/useCommunityBridge.ts`
- `apps/studio-web/src/editor/community/publishForm.ts`
- `apps/studio-web/src/editor/components/workspace/CommunityBridge.tsx`
- `docs/architecture/PXLB-COMMUNITY-STUDIO-INTEGRATION.md`

**Verified Mechanism:**
1. Studio does **not** maintain its own user account database; `https://pxlb.fun` is the identity authority.
2. **Sign-in initiation**: `communityLoginUrl()` routes to `${communityOrigin()}/en/login?next=%2Fapi%2Fstudio%2Fhandoff` (`https://pxlb.fun/en/login?next=/api/studio/handoff` in production).
3. **Nonce-only URL fragment handoff**: Community `/api/studio/handoff` redirects back to Studio with `#pxlb_nonce=<uuid>` (query-string `pxlb_code` is intentionally rejected).
4. **Immediate stripping & exchange**: `adoptCommunitySearch()` reads the UUID fragment nonce, immediately calls `replaceCommunitySearch()` (`history.replaceState`) to strip `#pxlb_nonce` and `pxlb_logged_out`, then `POST`s `{ nonce }` to `${communityOrigin()}/api/studio/session` with `referrerPolicy: 'no-referrer'`.
5. **Session storage**: Parsed `CommunitySession` (`user: { id, username, displayName, avatarUrl, role }`, `accessToken`, `refreshToken`, `expiresAt`, `epoch`) is stored in **`sessionStorage`** under key `pxlb.community.session.v1`.
6. **Epoch validation & refresh**:
   - `sessionStillCurrent()` queries `POST ${communityOrigin()}/api/studio/epoch` with bearer auth; a `401` or mismatched enforced `epoch` clears the session. Note: if the epoch endpoint is unreachable (network error), the existing session stays cached locally until expiry (`contract.ts` / `browser.ts:79-81`).
   - `refreshCommunitySession()` requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; if absent, Studio falls back to clearing the session when `expiresAt <= Date.now() + 15_000`.
7. **Logout**: `leaveToCommunityLogout()` clears `sessionStorage` and navigates to `${communityOrigin()}/api/studio/logout?return_to=<origin>`.

**Production Gaps Found:**
- `CommunityBridge.tsx` currently sits only inside the in-editor top HUD; there is no account/auth entry flow on Studio Landing or Studio Dashboard.
- `.env.production` sets `VITE_COMMUNITY_ORIGIN=https://pxlb.fun` and `VITE_STUDIO_ORIGIN=https://studio.pxlb.fun`, while `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must be configured in Vercel environment variables for production token refresh.
- Per `PXLB-COMMUNITY-STUDIO-INTEGRATION.md`, the external Supabase migration `20261130120000_studio_handoff.sql` on `pxlb.fun` must be applied in production or `/api/studio/handoff` returns `503`.

---

## 3. Storage & Google Drive Integration Audit (`GAL-STR-001`)

Source files inspected:
- `apps/studio-web/src/editor/storage.ts` & `persistence.ts`
- `apps/studio-web/src/editor/backups.ts` & `timelapseStorage.ts`
- `apps/studio-web/src/editor/storage/storageContracts.ts` & `projectSyncService.ts`
- `apps/studio-web/src/editor/integrations/googleDriveSync.ts`
- `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`
- `docs/features/gallery/GAL-STR-001-storage-location.md`

**Verified Mechanism:**
1. **Default Storage (`device`)**:
   - Projects, trash entries, gallery folders, auto-backup history, recovery snapshots, cloud sync metadata, and `.pxtl` timelapse recordings are stored locally in browser **IndexedDB** (`pxlb-studio-db`), with `localStorage` fallback.
   - Workspace preferences (`pxlb.studio.prefs.v1`), custom brushes, objects, tool presets, palette grids, custom icon packs, and custom UI fonts stay on-device in browser storage.
2. **Optional Google Drive Sync (`google-drive`)**:
   - Implemented via Firebase Authentication (`GoogleAuthProvider`, `signInWithPopup`) configured for Firebase project **`pxlbstudio`** (`firebase-applet-config.json`: `authDomain: "pxlbstudio.firebaseapp.com"`, `oAuthClientId: "617708649622-epre8r3dqd8i3n1907igmlgvfohvaden.apps.googleusercontent.com"`).
   - Requests strictly the minimum Drive scope: `https://www.googleapis.com/auth/drive.file`.
   - **Token security**: The Google OAuth access token is held **strictly in module memory** (`cachedAccessToken`) and never written to `localStorage`, `sessionStorage`, URLs, or project documents. Reloading the browser clears the in-memory token cleanly (`driveNeedsAuth = true`) until the user clicks Sign In again.
   - Creates/reuses a Drive folder named `PXLB Studio` (`appProperties: { pxlbRoot: 'true' }`) and syncs `<title>--<projectId>.pxlb.json` project envelopes (`pxlbProjectKind: 'artwork'`).
   - Supports offline queuing (`navigator.onLine === false` -> `offline` / `queued` badge + replay on `online`), revision mismatch conflict resolution modal (`keepLocal` confirmed, `useRemote` with pre-backup, `branch`, `recover`), and explicit confirmation modal before permanent remote deletion.

**Production Gaps Found:**
- **No first-run Storage Onboarding experience**: New users never see the Local Device vs optional Google Drive explanation or browser-storage durability warning (clearing browser site data deletes local IndexedDB projects unless exported or synced).
- **Google OAuth `Error 403: access_denied` blocker (External Google Cloud Console)**: Reported by the user on `pxlbstudio.firebaseapp.com`. Because the `pxlbstudio` Google Auth Platform OAuth consent screen is currently in **Testing** mode (unverified/unpublished), non-test users are blocked with `403: access_denied`. Moving to production requires either adding approved test users during staging or publishing the OAuth consent screen (`In production`) with public Privacy Policy (`/privacy`) and Terms (`/terms`) URLs plus Google verification if `drive.file` sensitive scope verification is required by Trust & Safety.
- **Hosting Domain Authorization**: `studio.pxlb.fun` must be added to **Firebase Authentication -> Settings -> Authorized domains** and the OAuth client's **Authorized JavaScript origins** (`https://studio.pxlb.fun`).
- **Missing unsaved-changes navigation guard**: While crash recovery writes dirty snapshots every 350ms, leaving `/editor` or closing the tab when `autoSave` is disabled or during pending debounce lacks `beforeunload` / in-app unsaved warning UX.

---

## 4. Publishing Workflow Audit

Source files inspected:
- `apps/studio-web/src/editor/community/publishForm.ts`
- `apps/studio-web/src/editor/community/useCommunityBridge.ts`
- `apps/studio-web/src/editor/components/workspace/CommunityBridge.tsx`

**Verified Mechanism:**
- Publishing sends `multipart/form-data` (`title`, `caption`, `projectId`, `epoch`, `cover` PNG bytes) via `POST https://pxlb.fun/api/studio/publish` with `Authorization: Bearer <token>` and `referrerPolicy: 'no-referrer'`.
- Editable `.pxlb.json` / `.px` source files, layers, cels, and frames are **never** uploaded to PXLB Community.

**Production Gaps Found:**
- `CommunityBridge.tsx` uses a minimal unstyled floating form with only a Caption `<input>` — no artwork cover preview, no editable artwork title review, no dimension/size compatibility feedback before submitting, no disclosure that only the flattened PNG cover is published, and it relies on `window.open(payload.url, '_blank', 'noopener')` which violates iframe/popup constraints and gives no post-publish confirmation card with a clickable link.

---

## 5. Legal & Privacy Truthfulness Audit (Code-Verified Facts)

Any Privacy Policy, Terms of Service, Cookie Policy, Community Guidelines, Copyright Policy, and Data Deletion page published for PXLB must strictly match actual code behavior:
1. **Local Storage & Browser Persistence**: Drawings, layers, frames, palettes, Trash, backups, `.pxtl` timelapse frames, and studio preferences are stored locally in IndexedDB (`pxlb-studio-db`) and `localStorage` (`pxlb.studio.*`). No tracking cookies or third-party analytics SDKs are loaded by `apps/studio-web`.
2. **PXLB Community Session**: Authentication occurs on `https://pxlb.fun`; Studio stores the received `CommunitySession` (`id`, `username`, `displayName`, `avatarUrl`, `role`, tokens, `epoch`) in `sessionStorage` (`pxlb.community.session.v1`) solely to authenticate publish/epoch requests.
3. **Google Drive Sync**: Opt-in only via Firebase Authentication + Google OAuth `drive.file` scope. Access tokens remain strictly in-memory during the browser session. Studio accesses only the `PXLB Studio` folder and `.pxlb.json` files created by Studio.
4. **External API Calls**:
   - `https://pxlb.fun` (`/api/studio/session`, `/api/studio/epoch`, `/api/studio/publish`, `/en/login`, `/api/studio/logout`)
   - Google Identity / Firebase Auth (`pxlbstudio.firebaseapp.com`, `googleapis.com/drive/v3`) when the user opts into Google Drive sync
   - `https://lospec.com/palette-list/<slug>.json` only when the user requests a Lospec palette fetch or `/new-file?lospecSlug=...`
   - Configured Supabase token endpoint (`VITE_SUPABASE_URL`) when refreshing an active Community session
5. **Data Deletion Reality**: Local data can be deleted immediately from browser settings / Trash / Clear Timelapse Storage. Google Drive files and permissions can be deleted/revoked via Google Drive (`PXLB Studio` folder) and `https://myaccount.google.com/permissions`. Because `apps/studio-web` does not own backend Community database tables (`profiles`, `creations`), PXLB Community account deletion must be completed through PXLB Community account settings or support contact on `/data-deletion` and `/contact` (no fabricated one-click backend deletion button in Studio).

---

## 6. Baseline Automated Verification (Phase 0)

Ran in `/app/applet` prior to making any application changes for the workflow update:
- `npm run check` (`npm run typecheck && npm run guard:boundaries && npm test`):
  - TypeScript typecheck (`document`, `engine`, `studio-web`): **PASSED**
  - Boundary guard (`npm run guard:boundaries`): **PASSED**
  - Vitest unit suite: **52 files passed, 362 tests passed**
- Playwright baseline (`deep-link.spec.ts`, `storage-location.spec.ts`, `editor.spec.ts`) initiated for baseline regression tracking (results recorded cleanly during final verification).

---

## 7. Implementation Plan Summary

1. **Phase 1**: Client-side router (`apps/studio-web/src/editor/routing.ts`), 8 unauthenticated public legal/info routes (`/about`, `/privacy`, `/terms`, `/cookies`, `/community-guidelines`, `/copyright`, `/data-deletion`, `/contact`), shared `PublicFooter`, `sitemap.xml` updates, and scrollable page CSS matching dark bevel tokens.
2. **Phase 2**: `StudioLandingPage` on `/` (canvas never auto-opened on `/`), Community Auth Check + Guest Local entry, and first-run `OnboardingModal` / flow choosing `On My Device` vs optional `Google Drive`.
3. **Phase 3**: `StudioDashboardPage` on `/dashboard` (Recent Projects, All Projects, Folders, Trash, Create New Project, Import Project, Continue Editing, Account Menu, Storage Status, Artwork Info/Backups, Legal Footer), `CreateProjectPage` on `/new` (Name, W×H validated against `currentMaxCanvasEdge()`, Transparent vs Solid Color background, Color Mode & Palette Preset), and `/editor` route with `beforeunload` & in-app Back unsaved-changes guard + `/new-file` deep-link transition to `/editor`.
4. **Phase 4**: Reusable Storage Onboarding & Dashboard Storage controls wired to `GAL-STR-001` (`useStorageAndFileSync`), keeping `drive.file` opt-in, offline queue/replay, and conflict modals working identically.
5. **Phase 5**: Production Publish Modal in `CommunityBridge` with PNG artwork preview, editable Title, Caption, dimension/cover disclosure, and clickable published URL card (no `window.open` popup blocker dependency).
6. **Phase 6**: Full unit + Playwright E2E coverage (desktop & 390×844 mobile), `PRODUCTION-IMPLEMENTATION-REPORT.md` (including OAuth & cross-repo `pxlb.fun` checklist), and updated `FEATURE-IMPLEMENTATION-TRACKER.md`.
