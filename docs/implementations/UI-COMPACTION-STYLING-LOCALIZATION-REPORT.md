# PXLB Studio — Full UI Compaction, Styling & 14-Locale Localization Report

## Summary
Completed a full-application UI compaction, component styling alignment, and 14-locale localization pass spanning all portal routes (`/`, `/dashboard`, `/new`, `/about`, `/privacy`, `/terms`, `/cookies`, `/community-guidelines`, `/copyright`, `/data-deletion`, `/contact`), Dashboard & Recent Projects, embedded/modal Gallery, and remaining editor dialogs/menus.

## Key Changes

### 1. 14-Locale Portal & Dialog Translation Coverage
- Added typed portal catalogs for all 14 locales (`en`, `nl`, `fr`, `de`, `id`, `it`, `ja`, `ko`, `pl`, `pt`, `zh-Hans`, `es`, `th`, `zh-Hant`) via `/apps/studio-web/src/editor/locales/portalKeys.ts` and `portal*.ts`, merged into `/apps/studio-web/src/editor/locale.ts`.
- Exported `useStudioLocale()` in `/apps/studio-web/src/editor/localeContext.tsx`.
- Localized all 8 legal pages via 14-locale `getLegalDocument()` in `/apps/studio-web/src/editor/components/pages/portalCopy.ts` (preserving `December 1, 2026` dates) plus `LegalPages.tsx`, `StudioLandingPage.tsx`, `CreateProjectPage.tsx`, and `OnboardingModal.tsx`.
- Added a real-time `<select data-testid="portal-language-select">` workspace language switcher in `/apps/studio-web/src/editor/components/pages/PublicFooter.tsx` wired to `App.tsx` preferences.
- Localized `CommunityBridge.tsx`, `WorkspaceModals.tsx` (`missingProjectId` and `unsavedChangesOpen`), `StudioErrorBoundary.tsx` (using `translateActive()` and theme CSS classes instead of inline styles), `LayerDialogs.tsx` (`layerKind.*`, `layerBlend.*`, `layerColorTag.*`), and `TimelinePanel.tsx` (`layerBlend.*`, `layerKind.*`).

### 2. Compact Dashboard, Recent Projects & Gallery Integration
- Redesigned `/apps/studio-web/src/editor/components/pages/StudioDashboardPage.tsx` with a compact header summary bar, concise action strip, and up to 6 interactive `.dashboard-recent-card` items featuring `44×44` checkerboard thumbnails, localized relative timestamps (`formatProjectTimestamp`), subtle Drive sync status text, flat `.dashboard-recent-title-btn` openers, inline rename inputs, and compact `.mini-button` Rename/Duplicate/Delete controls.
- Updated `/apps/studio-web/src/editor/components/GalleryOverlay.tsx` with localized timestamps, consistent `.button` / `.mini-button` styling on preset chips and folder/backup actions, and compacted the embedded `.gallery-backdrop.gallery-embedded` styling in `/apps/studio-web/src/styles.css`.
- Standardized missing button classes on `CreateProjectPage.tsx`, `CanvasToolsDialogs.tsx` (`button full-width-btn`), and `TilesetPanel.tsx` modal cancel buttons.

### 3. Routing & Community Context Isolation Fix
- Fixed `CommunityBridge.tsx` unconditionally calling a duplicate `useCommunityBridge()` hook when an external `bridge` controller was supplied, and ensured `useCommunityBridge.ts` ignores the internal `/editor?project=` query parameter so normal local projects never populate `pxlb.community.context.v1` and redirect `/` back to `/editor?project=...`.

### 4. Google Drive Persistence & Authorization Lifecycle

#### A. Root Causes of Disconnection on Browser Refresh
Investigation into the application reload behavior identified four root causes for Google Drive disconnections:
1. **OAuth Token In-Memory Isolation vs. Firebase Session Restoration**: Following strict client-side security guidelines, raw OAuth access tokens are held exclusively in JavaScript module memory (`cachedAccessToken`) and are never written to `localStorage`, `sessionStorage`, IndexedDB, cookies, or `BroadcastChannel`. On page refresh or hard reload, JavaScript memory is completely wiped. While Firebase Authentication restored `auth.currentUser` via `browserLocalPersistence`, Firebase Auth does not persist or auto-refresh third-party Google Drive access tokens. Previously, `initDriveAuth()` treated `user !== null && cachedToken === null` as an unrecoverable failure, wiping `driveUserEmail = null` and regressing the UI to `not-connected` (requiring manual interactive sign-in on every reload).
2. **Absence of Silent GIS Token Reacquisition**: Although Google Identity Services (`oAuthClientId`) was configured in `firebase-applet-config.json`, the client had no mechanism to silently request an updated OAuth token via GIS (`google.accounts.oauth2.initTokenClient({ prompt: '' })`) when an active Firebase session was restored.
3. **Startup Race Condition between IndexedDB Metadata & Drive Initialization**: In `useStorageAndFileSync.ts`, `storageInitialized = true` was previously asserted before `loadCloudSyncMetaRaw()` settled. If a Drive sync fired immediately upon authentication, the `ProjectSyncManager` lacked remote file ID bindings, risking duplicate file creations or false conflict states.
4. **Drive API Error Misclassification & Infinite Loops**: Drive API errors (such as 401 token expiry, 403 insufficient scope, 403 access not configured, or 5xx backend outages) were previously handled generically, causing background queue flushes to loop indefinitely on unrecoverable authentication errors.

#### B. Architecture & State Machine
The storage and synchronization subsystem now operates under an 8-state deterministic state machine:
- `not-connected`: No authenticated session or stored session hint exists. The app operates in local-first IndexedDB mode.
- `restoring`: A valid session hint (`pxlb.studio.driveSession.v1`) or Firebase user exists upon page reload. Silent GIS token acquisition is actively executing in the background without user interaction.
- `connected`: Authenticated session restored with a valid in-memory OAuth access token and matching user summary.
- `syncing`: In-flight bi-directional delta synchronization between IndexedDB working storage and Google Drive.
- `permission-required`: The user's Google Drive grant was revoked, lacks the `drive.file` scope, or requires interactive re-consent (`consent_required`, `insufficient_scope`). User email is preserved.
- `auth-expired`: The OAuth access token expired and silent acquisition failed with `interaction_required`. User email is preserved and explicit "Reconnect Google Drive" controls are rendered.
- `access-denied`: Google Drive API is not enabled in the Google Cloud project (`accessNotConfigured`). Infinite auto-retry is halted; user is presented with diagnostic status.
- `temporarily-unavailable`: Transient network drop (`navigator.onLine === false`) or Drive 5xx error. Handled with bounded backoff retry (2s, 5s) before pausing.

#### C. Token Isolation & Multi-Tab Synchronization
- **Strict In-Memory Token Isolation**: Raw OAuth tokens exist only in module-scoped memory (`cachedAccessToken`). Only a non-sensitive session hint `{ uid: string, connectedAt: string }` is stored under `pxlb.studio.driveSession.v1` in `localStorage` to distinguish returning users from first-time guests.
- **Multi-Tab Coordination without Token Leaks**: Tab synchronization is implemented via `BroadcastChannel('pxlb-drive-auth-sync')`. Broadcast messages carry only `{ type: 'signed-out' }`, `{ type: 'auth-error', state, reason }`, and non-sensitive `{ type: 'auth-updated', uid, email, displayName }`. Raw tokens are never transmitted across channels.
- **Account Switching Remote Binding Isolation**: Calling `clearAccountRemoteBindings()` unbinds `remoteFileId` and `lastSyncedRevision` from local project metadata when switching accounts, ensuring the new account creates its own remote files in its dedicated folder without deleting or overwriting local IndexedDB projects.

#### D. 14-Locale UI Compaction & Reconnection Controls
All Drive lifecycle states are fully localized across all 14 languages (`en`, `nl`, `fr`, `de`, `id`, `it`, `ja`, `ko`, `pl`, `pt`, `zh-Hans`, `es`, `th`, `zh-Hant`) in both `portal*.ts` and `delta*.ts`:
- **Settings Modal (`SettingsModal.tsx`)**: Renders compact status badges, preserved user email ("Connected as {email}"), official Google sign-in button when disconnected, primary "Reconnect Google Drive" action when expired/permission-required, and "Sign out" action.
- **Dashboard (`StudioDashboardPage.tsx`)**: Header status summary displays active storage mode (`Google Drive ({email})`), inline sync status, and reconnect indicator when attention is required.
- **Gallery (`GalleryOverlay.tsx`)**: Compact Drive storage bar displays current user, real-time sync state, and quick "Sync now" / "Reconnect" actions.

## Verification
- **Typecheck, Boundaries & Unit Tests** (`npm run check` at `/app/applet`): **57 test files / 390 tests passed** (including `googleDriveLifecycle.test.ts` verifying all 12 persistence scenarios, and `locale.test.ts` validating key and placeholder parity across all 14 locales).
- **Drive Persistence Lifecycle Unit Suite** (`apps/studio-web/src/editor/googleDriveLifecycle.test.ts`): **12/12 passed**:
  - Scenario 1: Restores session across reload via silent GIS refresh with in-memory token isolation (zero tokens in localStorage/sessionStorage).
  - Scenario 2: Transitions to `auth-expired` on `interaction_required` while preserving user email, enabling successful interactive reconnect.
  - Scenario 3: Maintains non-sensitive session hint for browser reopen restoration.
  - Scenario 4: Syncs auth states across tabs via `BroadcastChannel` with zero token broadcast.
  - Scenario 5: Recovers from mid-session 401 token expiry via silent refresh retry.
  - Scenario 6: Classifies revoked permissions into `permission-required` and halts infinite queue flushes.
  - Scenario 7: Account switching clears cached remote file bindings without modifying local IndexedDB data.
  - Scenario 8: Explicit sign-out clears session hint and token while preserving local projects.
  - Scenario 9: Isolates transient network failure into `temporarily-unavailable` without data loss.
  - Scenario 10: Classifies `accessNotConfigured` into `access-denied` and halts retry queue.
  - Scenario 11: Local IndexedDB editing remains 100% accessible and editable across all Drive failure states.
  - Scenario 12: Drive API error classifications prevent duplicate folder and file creation.
- **Playwright E2E Suite** (`apps/studio-web/e2e`):
  - `storage-location.spec.ts`: **3/3 passed** (including `GAL-STR-001` local default, switcher, token isolation, offline queue, conflict resolution, confirmed delete, mobile touch targets, and `GAL-STR-002` reload persistence, silent restoration, auth-expired reconnect, and token memory isolation).
  - `production-workflow.spec.ts`: **7/7 passed** (including guest onboarding, zero fake projects, solid/transparent backgrounds, beforeunload guards, community nonce auth handoff, and mobile responsiveness).
- **Environment Context**: Automated test runs simulate Google Identity Services token responses and Google Drive REST endpoints via structured test harnesses. Live Google consent screens and interactive OAuth redirects require user interaction with Google's OAuth servers in production.

