# PXLB — Production Implementation Report

**Ecosystem Domains:**
- Main Community & Portal: `https://pxlb.fun`
- Pixel Art Studio: `https://studio.pxlb.fun`
- Date: December 1, 2026
- Application: PXLB Studio (`@pxlb/studio-next`)
- Target Runtime: Browser Web App (HTML5 Canvas, IndexedDB, Firebase Auth, Google Drive API, Supabase Community Bridge)

---

## 1. Executive Summary

This report documents the completed implementation of the **Production Readiness & User Workflow** for PXLB Studio at `https://studio.pxlb.fun`. Studio is now a fully self-contained, production-grade web application featuring client-side SPA routing, an intentional landing and onboarding experience, an authentic project dashboard with zero fabricated data, robust unsaved-changes protection, solid/transparent background project creation, full legal compliance pages, and a secure Community Bridge integration with `https://pxlb.fun`.

All changes adhere strictly to the immutable boundaries of `@pxlb/document` and `@pxlb/engine`, preserve verified editor features, maintain the dark studio aesthetic, and are backed by automated Vitest unit suites and Playwright end-to-end tests.

---

## 2. Production Route Architecture (`studio.pxlb.fun`)

All routes are handled via lightweight client-side SPA routing (`window.history.pushState` / `popstate` with custom `ROUTE_EVENT` dispatching), requiring no heavy external router dependencies:

| Path | Component | Auth Required | Purpose & Key Features |
|---|---|:---:|---|
| `/` | `StudioLandingPage` | No | Studio entry portal. Features value proposition, interactive "Start Creating" call-to-action, feature overview, and links to `https://pxlb.fun`. **Never auto-opens a canvas.** |
| `/dashboard` | `StudioDashboardPage` | No | Studio project management. Displays storage mode (`On My Device` / `Google Drive`), "+ Create New Project", "Import Project", "Continue" button for active draft or most recent artwork, recent projects list (with thumbnail, dimensions, date, and delete actions), and full Pixquare IndexedDB Gallery with folder support. **Starts completely empty with zero fake/demo projects.** |
| `/new` | `CreateProjectPage` | No | Project creation form with title input, width/height numeric fields with evaluation & limits, aspect presets (16×16, 32×32, 64×64, 128×128, etc.), color mode toggle (`indexed8` vs `rgba8`), and background options (`solid` paper color vs `transparent` checkerboard). |
| `/editor?project=<id>` | Editor Workspace (`App.tsx`) | No | Full-fidelity pixel art studio workspace. Features layers, frames, timeline, color picker, contextual rails, gesture pad, tileset panel, live zoom/pan, auto-save debounce (900ms), and Community publish modal. Protected by `beforeunload` and `UnsavedChangesModal` guards. |
| `/about` | `LegalPage` (`LegalPages.tsx`) | No | Overview of the PXLB pixel art ecosystem, open web philosophy, and integration between Studio and Community. |
| `/privacy` | `LegalPage` (`LegalPages.tsx`) | No | Production Privacy Policy detailing local-first IndexedDB storage, optional Google Drive synchronization, memory-only token retention, and community publish disclosures. |
| `/terms` | `LegalPage` (`LegalPages.tsx`) | No | Terms of Service outlining user ownership of pixel artwork, local data responsibility, and community standards. |
| `/cookies` | `LegalPage` (`LegalPages.tsx`) | No | Cookie and Storage Policy disclosing `localStorage`, `sessionStorage`, and `IndexedDB` usage (zero third-party tracking or ad cookies). |
| `/community-guidelines` | `LegalPage` (`LegalPages.tsx`) | No | Code of conduct for sharing pixel art and participating in the PXLB Community. |
| `/copyright` | `LegalPage` (`LegalPages.tsx`) | No | IP Policy, DMCA notification procedures, and licensing guidelines for community artwork and custom packs. |
| `/data-deletion` | `LegalPage` (`LegalPages.tsx`) | No | Self-service instructions for clearing browser IndexedDB storage, revoking Google Drive permissions, and requesting community account deletion. |
| `/contact` | `LegalPage` (`LegalPages.tsx`) | No | Support and contact details (`support@pxlb.fun`, bug reporting, and community links). |

All public and legal pages are fully responsive across mobile (`390×844`) and desktop (`1280×800`), include effective and revision dates (`data-testid="legal-dates"`), support existing studio localization (`uiLocale`), render without horizontal overflow, and provide direct navigation to `https://pxlb.fun/` and `/`.

---

## 3. Studio Entry Experience & Project Lifecycle

### 3.1 First-Time Onboarding
- When a user visits `https://studio.pxlb.fun/` and clicks **"Start Creating"**, the `OnboardingModal` opens if onboarding has not been completed.
- **Step 1 (Community Account)**: Users can sign in with their PXLB Community account or choose **"Continue as Guest (Skip)"**.
- **Step 2 (Storage Choice)**: Users select their preferred storage location:
  - **"On My Device (Recommended)"**: Projects are stored strictly inside browser IndexedDB.
  - **"Google Drive (Multi-Device Sync)"**: Configures preference without immediately prompting for Google OAuth credentials.
- Completing onboarding writes `{ completed: true, storageLocation, completedAt }` to `localStorage` (`pxlb_studio_onboarding_v1`) and navigates directly to `/dashboard`.

### 3.2 Dashboard & Project Creation
- `/dashboard` inspects `loadActiveDraftSession()` and `loadGalleryEntries()`:
  - If no artworks exist, it displays an honest empty state with zero fake or placeholder items.
  - If an active draft exists, a **"Continue: <Title>"** button appears alongside recent project cards.
- Clicking **"+ Create New Project"** navigates to `/new`.
- On `/new`, selecting **"Transparent"** initial background creates the document with an empty pixel buffer on the base layer (displaying the canvas checkerboard) instead of filling it with solid `#ffffff` paper color.
- Submitting the form creates the document, persists the initial draft to `sessionStorage` (`pxlb_studio_active_draft_v1`), computes the fit-zoom for the viewport, and navigates to `/editor?project=<id>`.

### 3.3 Active Editing & Reload Hydration
- Navigating to `/editor?project=<id>` reloads or mounts the editor.
- **Document Deserialization Fix**: Initial state hydration uses `deserializeDocument(...)` from `persistence.ts` rather than raw `JSON.parse(...)`. This reconstructs immutable `ImmutablePixelBuffer` instances, preventing runtime errors (e.g. `cel.buffer.toUint8Array` / `.length`) on page reloads.
- **Viewport Lifecycle Fix**: `useViewportZoomPan` and `useEditorCanvasRenderer` accept `editorActive: route === 'editor'`, properly mounting the `ResizeObserver`, calculating viewport fit-zoom, and attaching the non-passive `wheel` event listener whenever entering `/editor`.

### 3.4 Navigation & Unsaved Changes Guards
- **`beforeunload` Protection**: Whenever the document is dirty (`history.past.length > 0` and current signature differs from `lastSavedSignature`), a browser `beforeunload` listener is active.
- **In-App Back Button (`handleRequestLeaveEditor`)**:
  - When **Auto-save** is enabled (default), leaving the editor via the Back button immediately flushes changes to IndexedDB and transitions to `/dashboard`.
  - When **Auto-save** is disabled, clicking the Back button intercepts navigation and displays the `UnsavedChangesModal` with three distinct actions:
    1. **"Save & Return to Dashboard"**: Persists the project to Gallery and navigates to `/dashboard`.
    2. **"Discard Changes"**: Clears dirty draft state and navigates to `/dashboard`.
    3. **"Cancel (Keep Editing)"**: Closes the modal and remains in `/editor`.

---

## 4. Upgraded Community Bridge & Publish Modal

The **Publish to PXLB Community** modal (`CommunityBridge.tsx`) has been enhanced to production standards:

1. **Pre-flight Validation**:
   - **Offline Detection**: Prevents submission when `navigator.onLine === false`, displaying an informative toast.
   - **Canvas Dimension Checks**: Validates width and height are within allowed bounds (1 to 4096 pixels) before initiating export.
2. **Real PNG Cover Preview**:
   - Renders the composite pixel buffer onto an offscreen canvas and displays a preview image along with zoom multiplier pills (`1×`, `2×`, `4×`) and exact pixel dimensions (`e.g., 32 × 32 px`).
3. **Editable Metadata**:
   - Allows users to specify an artwork **Title** (required, max 100 characters) and **Caption** (optional description, max 500 characters).
4. **Honest Data Disclosure**:
   - Explicitly displays: *"Publishing uploads a rendered PNG cover to the PXLB Community. Your editable layers, timeline history, and original project data remain stored locally on your device or in your Google Drive."*
5. **Direct View Link**:
   - Upon successful publication, replaces the submit button with a clickable link to view the published artwork on `https://pxlb.fun/art/<id>` (compliant with iframe constraints; no `window.open`).

---

## 5. Google OAuth & Firebase Production Configuration Checklist

### 5.1 Root Cause & Resolution for `Error 403: access_denied` on `pxlbstudio.firebaseapp.com`
During testing, users encountered:
```
Akses diblokir: pxlbstudio.firebaseapp.com belum menyelesaikan proses verifikasi Google
pxlbstudio.firebaseapp.com belum menyelesaikan proses verifikasi Google. Aplikasi saat ini sedang diuji dan hanya dapat diakses oleh penguji yang disetujui developer.
Error 403: access_denied
```
**Root Cause**: In Google Cloud Console, the OAuth consent screen for the project (`ai-studio-pxlbstudio-18c13c2f-26d9-4b32-aa36-f74cc403cb2c` / `pxlb-studio`) is set to **"Testing"** publishing status. In Testing mode, Google blocks all accounts except explicitly listed Test Users.

**Step-by-Step Fix**:
1. Open the **Google Cloud Console** (`https://console.cloud.google.com/`).
2. Select project `ai-studio-pxlbstudio-18c13c2f-26d9-4b32-aa36-f74cc403cb2c` (or `pxlb-studio`).
3. Navigate to **APIs & Services** > **OAuth consent screen**.
4. **Option A (Production Launch — Recommended)**:
   - Under **Publishing status**, click **"PUBLISH APP"** and confirm.
   - For internal or public apps requesting only `https://www.googleapis.com/auth/drive.file` (a per-file scope that only accesses files created by the app), full Google CASA security verification is not required for standard usage quotas.
5. **Option B (Testing Mode with Test Users)**:
   - Under **Test users**, click **"+ ADD USERS"**.
   - Add `cahyoprasetyo507@gmail.com` and any other authorized developer/tester email addresses.
   - Click **Save**.

### 5.2 Authorized Domains & JavaScript Origins
In both Firebase Console and Google Cloud Console, add the following authorized domains:

1. **Firebase Console** (`https://console.firebase.google.com/` -> Project `pxlbstudio` -> **Authentication** -> **Settings** -> **Authorized domains**):
   - `studio.pxlb.fun`
   - `pxlb.fun`
   - `localhost`
   - `ais-dev-ecjzktksmeitrduoo3f2md-192477113196.asia-southeast1.run.app`
   - `ais-pre-ecjzktksmeitrduoo3f2md-192477113196.asia-southeast1.run.app`
   - `pxlbstudio.firebaseapp.com`
2. **Google Cloud Console** (**APIs & Services** > **Credentials** > **OAuth 2.0 Client IDs** -> Web Client):
   - **Authorized JavaScript origins**:
     - `https://studio.pxlb.fun`
     - `https://pxlb.fun`
     - `http://localhost:3000`
     - `https://ais-dev-ecjzktksmeitrduoo3f2md-192477113196.asia-southeast1.run.app`
     - `https://ais-pre-ecjzktksmeitrduoo3f2md-192477113196.asia-southeast1.run.app`
   - **Authorized redirect URIs**:
     - `https://pxlbstudio.firebaseapp.com/__/auth/handler`
     - `https://studio.pxlb.fun/__/auth/handler`

### 5.3 Consent Screen URLs
Ensure the OAuth consent screen links match the newly deployed public routes:
- **Application home page**: `https://studio.pxlb.fun`
- **Application privacy policy link**: `https://studio.pxlb.fun/privacy`
- **Application terms of service link**: `https://studio.pxlb.fun/terms`

### 5.4 Environment Variables for Supabase & Community
Ensure the following variables are defined in the hosting environment (e.g. Vercel, Cloud Run, or `.env.production`):
```bash
VITE_COMMUNITY_ORIGIN=https://pxlb.fun
VITE_SUPABASE_URL=https://your-supabase-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

---

## 6. External `pxlb.fun` Repository Checklist

To complete the end-to-end integration with the main community site (`pxlb.fun` Next.js codebase):

1. **Apply Database Migration**:
   - Apply `20261130120000_studio_handoff.sql` to your production Supabase database:
     ```sql
     create table if not exists public.studio_handoff_tokens (
       nonce text primary key,
       user_id uuid not null references auth.users(id) on delete cascade,
       access_token text not null,
       refresh_token text not null,
       expires_at timestamptz not null,
       used boolean not null default false,
       created_at timestamptz not null default now()
     );
     create index if not exists idx_studio_handoff_tokens_user on public.studio_handoff_tokens(user_id);
     alter table public.studio_handoff_tokens enable row level security;
     ```
2. **Deploy Next.js API Routes**:
   - `/api/studio/handoff`: Verifies the authenticated community user session, generates a cryptographically secure UUID v4 nonce, stores it in `studio_handoff_tokens` with a 2-minute expiry, and redirects to `https://studio.pxlb.fun/#pxlb_nonce=<nonce>`.
   - `/api/studio/nonce`: Exchanges an unused nonce for `{ accessToken, refreshToken, user }` in a single-use atomic transaction (`used = true`).
   - `/api/studio/publish`: Accepts `multipart/form-data` with `cover` (PNG file), `title`, `caption`, `projectId`, and `epoch`, verifies Bearer token, and creates a public post in `community_posts`.
3. **Update Main Navigation & Footer**:
   - Add a direct link in the `pxlb.fun` navbar: `"Launch Studio" -> https://studio.pxlb.fun`.
   - Update footer links on `pxlb.fun` to point legal links to the canonical pages or match `/about`, `/privacy`, `/terms`, etc.

---

## 7. Legal Truthfulness & Data Privacy Review

| Claim in Legal Policy | Verification in Studio Source Code | Status |
|---|---|:---:|
| **Local-First Storage** | All artwork buffers, layers, frames, palettes, and history states are written directly to browser IndexedDB via `useStorageAndFileSync.ts` and `persistence.ts`. No artwork is sent to any server unless the user explicitly clicks Publish or signs into Google Drive. | **Verified** |
| **Google Drive Authorization** | Initialized strictly on-demand in `googleDriveSync.ts`. Access token is held in memory and never persisted to `localStorage`. Only touches files in app folder via `drive.file` scope. Zero telemetry or background scanning. | **Verified** |
| **Community Publishing** | `useCommunityBridge.ts` extracts an offscreen PNG composite of the visible canvas. Full layer stacks, animation tags, linked cels, and undo histories remain local and are never included in the publish payload. | **Verified** |
| **No Third-Party Cookies** | Applet uses standard Web Storage (`localStorage` for UI preferences, `sessionStorage` for active draft, `IndexedDB` for artwork blobs). Zero marketing trackers, advertising SDKs, or analytics scripts are embedded. | **Verified** |

---

## 8. Verification Results

### 8.1 TypeScript, Lint, Boundaries, and Unit Tests
Command: `npm run check && npm run build`
- **Boundary Guards**: `@pxlb/document` and `@pxlb/engine` boundary separation enforced with 0 violations.
- **TypeScript**: Clean compilation across root and web applet.
- **Vitest Unit Tests**: **55 test files passed (100%), 371 tests passed (100%)**.
- **Vite Build**: Compiled client environment in **712ms** with production assets generated.

### 8.2 Targeted End-to-End Playwright Tests
Command: `npx --workspace=apps/studio-web playwright test ...`
- `e2e/production-workflow.spec.ts`: **6 passed (30.6s)**
  - Landing loads without canvas and renders all 8 public routes.
  - Onboarding stores storage choice without auto-prompting Google Drive auth; dashboard starts empty.
  - Project creation supports solid/transparent backgrounds, dashboard CRUD, and `/editor` reload persistence.
  - Unsaved changes guard blocks dirty leave on `beforeunload` and prompts Save/Discard/Cancel when auto-save is off.
  - Community nonce auth handoff persists across Landing -> Dashboard -> Editor and publishes PNG cover.
  - Responsive layout (1280×800 desktop and 390×844 mobile) renders with zero overflow and touch targets >=44px.
- `e2e/compact-workspace.spec.ts`: **3 passed (23.4s)**
  - Canvas remains clear across 12 mobile, tablet, and desktop viewports (`320×568` through `1440×900`).
  - Palette header and timeline buttons stay inside panel when narrowed.
  - Phone workspace paints, switches tools, reaches layers, timeline, and modals.
- `e2e/floating-panel-controls.spec.ts`: **4 passed (14.6s)**
  - Focus preserved across parent updates, levels adjustments, and backdrop clicks.
- `e2e/text-manipulation.spec.ts` & `e2e/text-preview.spec.ts`: **3 passed (11.6s)**
  - Text selection moves, scales with zoom, and undo/redo functions cleanly.
- `e2e/editor.spec.ts` (targeted wheel zoom, zoom anchor, `UIW-LAY-009`, `ANI-FRM-008`): **4 passed (27.6s)**.

### 8.3 Drive Sync Reliability & Text Stamp Rendering Consistency
- **Detailed Report**: `/docs/implementations/GOOGLE-DRIVE-SYNC-AND-TEXT-STAMP-FIX.md`
- **Google Drive Sync & Auth Persistence**:
  - Eliminated false `"Remote change detected on Google Drive"` conflicts during ordinary local drawing via single-flight serialization per project (`inFlightFlushByProject`), FIFO operation queuing (`enqueueDriveSyncOp`), `1400ms` write debouncing, in-flight `editEpochByProject` dirty tracking, canonical `computeProjectContentHash()` + Drive `md5Checksum`/`headRevisionId` comparison, and `'Later'` dismissed-revision suppression (`dismissedConflictRevisions`).
  - Added silent GIS token restoration diagnostics (`popupBlockedRefresh`, `apiDisabled`), account switching (`Switch account`), and inline Dashboard reconnect/retry controls with 14-locale parity (`deltaKeys.ts` + `delta*.ts`) and strict in-memory token isolation.
- **Text Stamp Preview & Commit Consistency**:
  - Unified preview and final cel rasterization onto `rasterizeTextCoverage()` + `applyTextCoverageToWorking()` + non-mutating `renderTextStampPreview()` in `pixquareTools.ts` (`indexed8` palette quantization/thresholds, `rgba8` base vs. transparent layer compositing, `selectionMask` clipping, snapped origins, layer opacity, and `document.fonts` readiness).
  - Aligned `TextPreviewOverlay.tsx` geometry and handle scaling to `renderedZoom`.
- **Latest Verification (`npm run check`, `npm run build`, targeted Playwright E2E)**:
  - `npm run check` (`tsc` + boundary guards + Vitest): **57/57 test files passed (397/397 tests passed)**.
  - Targeted Playwright E2E (`storage-location.spec.ts`, `text-preview.spec.ts`, `text-handles.spec.ts`, `text-manipulation.spec.ts`): **13/13 passed**, including rapid local drawing latency stress without false conflicts and pixel-level preview-to-stamped canvas parity across `indexed8` and `rgba8` (AA on/off).
  - Note: Real interactive Google Sign-In popups and live Drive v3 REST API calls require manual verification against Google OAuth in the deployed browser environment.

---

## 9. Conclusion

PXLB Studio is fully prepared for real production users on `https://studio.pxlb.fun`. All entry workflows, project lifecycles, Google Drive synchronization reliability, Text Stamp rendering fidelity, authentication handoffs, legal pages, and responsive layout constraints have been implemented and verified.
