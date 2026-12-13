# PXLB Studio — Public Development Preview Landing Page & Feedback System

## 1. Purpose & Product Positioning

PXLB Studio's landing page (`/`) has been temporarily refocused into a transparent **Public Development Preview** experience. Rather than presenting PXLB as a finished replacement for established desktop pixel editors, the page invites real users to explore the current browser workspace, evaluate what works today, see clearly where modules remain experimental or incomplete, and send honest feedback without creating an account.

### Key Preservation Decisions
- **Visual Identity & Existing Features Preserved**: The continuous 2.5D Three.js / SVG parallax world, sticky top bar, 4-landmark bottom journey dock, Studio workbench screenshot tabs, Community gallery specimen lightbox, live built-in/community UI theme switcher, and all 14 locales remain intact.
- **No Fabricated Social Proof**: Zero synthetic user counts, fake testimonials, exaggerated claims, or promises of unimplemented features are displayed.
- **Navigation Integrity**: Existing Studio routes (`/dashboard`, `/new`, `/editor`), legal routes (`/privacy`, `/terms`, etc.), and external `pxlb.fun` Community links continue working cleanly alongside new anchor links to `#dev-status` and `#preview-feedback`.

---

## 2. Feature Maturity Breakdown (`#dev-status`)

Capabilities presented on `/` are audited directly against the repository (`apps/studio-web`, `packages/document`, `packages/engine`, `packages/volumetric`):

| Maturity | Included Capabilities |
| --- | --- |
| **Stable** | `Indexed8` & `RGBA8` 2D pixel canvases, 9 brush modes, layers/groups/reference/clipping masks, 16 blend modes, Layers × Frames timeline (onion skinning, linked cels, loop modes), Tilemap & Tileset workflows, Color Wheel/HSV/RGB + Lospec palette import, 6 UI themes + `.zip` custom theme bundles, local IndexedDB persistence, `.px`/`.pxlb.json`/PNG/SpriteSheet+JSON/GIF/APNG/`.aseprite`/`.psd` interchange. |
| **Experimental** | 6-View Pixel-to-3D workspace & 3D mesh export (`NEXT_PUBLIC_PXLB_3D_ENABLED`), Magic procedural/tween animation layers, WebM/MP4 video export (`MediaRecorder`/`VideoEncoder` codec-dependent), Unified grids (`square`, `isometric`, `hexagonal`, `dot`, `triangular`) & multi-point perspective guide refinements. |
| **In Progress** | Optional Google Drive (`drive.file`) sync (volatile RAM OAuth tokens + Google verification), `pxlb.fun` single-use nonce handoff & 1× PNG cover publishing, mobile bottom-sheet & touch/stylus ergonomics. |
| **Planned** | Curated PXLB Creator Marketplace (sprite kits, tilesets, palettes, parallax kits), managed account-backed cloud sync beyond manual Drive reconnects, real-time multi-user collaboration. |

### Known Limitations Disclosed on `/`
1. **Browser IndexedDB Eviction Risk**: Projects live locally by default and can be cleared by OS/browser storage cleanup unless manually exported (`.px` / `.pxlb.json`) or backed up.
2. **Google Drive OAuth Session Scope**: Tokens remain strictly in JS memory per tab (requiring quick reconnect after page reload), and external Google accounts may wait on final OAuth app verification.
3. **Browser Hardware Variance**: 3D preview acceleration and WebM/MP4 export fidelity depend on client WebGL2 and browser media codecs.
4. **Desktop vs. Mobile Trade-Offs**: Compact touchscreens support inspection and quick edits, while deep sprite authoring remains fastest with keyboard + pointer/stylus.

---

## 3. Account-Free Feedback Architecture

### Files Added / Modified
- **Schema & Validation**: `apps/studio-web/src/editor/feedback/feedbackSchema.ts`
- **Firestore Submission Service**: `apps/studio-web/src/editor/feedback/feedbackService.ts`
- **Blueprint & Security Rules**: `firebase-blueprint.json`, `security_spec.md`, `DRAFT_firestore.rules`, `firestore.rules`, `eslint.config.mjs`, `firestore.rules.test.ts`
- **UI & Localization**:
  - `apps/studio-web/src/editor/components/pages/landing/DevStatusSection.tsx`
  - `apps/studio-web/src/editor/components/pages/landing/PreviewFeedbackSection.tsx`
  - `apps/studio-web/src/editor/components/pages/landing/previewFeedbackCopy.ts`
  - `apps/studio-web/src/editor/components/pages/StudioLandingPage.tsx`
  - `apps/studio-web/src/editor/components/pages/landing/landingLocalesCore.ts`, `landingLocalesEu.ts`, `landingLocalesAsia.ts`
  - `apps/studio-web/src/styles/06-pages/landing-world.css`
  - `apps/studio-web/index.html`, `vercel.json`

### Data Model & Attachment Pipeline
- **Zero Account Friction**: Any visitor can submit across 5 categories (`bug`, `feature`, `ux-ui`, `workflow`, `suggestion`), choose a feature area, optionally add repro steps / expected / actual behavior, optionally provide contact info, and opt in/out of a transparent viewport/locale/theme/UA snapshot.
- **Atomic Subcollection Attachments**: Up to **2 attachments** (`image/png`, `image/jpeg`, `image/webp`, `image/gif`, `.txt`, `.log`, `.json`) are supported via browse, drag-and-drop, or clipboard paste. Oversized raster images are automatically resized and compressed in-browser via `<canvas>` to keep each attachment `<= 400 KB` (`<= 420,000` chars dataUrl). Metadata is written to `feedback/{feedbackId}` and attachments to `feedback/{feedbackId}/attachments/{attachmentId}` in a single Firestore `writeBatch`.
- **Privacy Notice & Confirmation**: Displays a clear privacy notice prior to submission, renders a confirmation summary with Reference ID on success, and never fakes success if submission fails.
- **Security Rules (Eight Pillars)**:
  - Unauthenticated users may ONLY `create` well-formed `/feedback/{feedbackId}` documents (`status == 'new'`, `createdAt == request.time`, closed key allowlists, length caps) and atomically linked attachments (`existsAfter` + `getAfter` + `!exists` parent checks).
  - Unauthenticated and non-admin callers are denied all `get`, `list`, `update`, and `delete` operations to isolate optional contact PII and screenshots.
  - Admin triage access requires `email_verified == true` and bootstrapped developer identity or `/admins/{uid}` membership.
  - Validated cleanly with `@firebase/eslint-plugin-security-rules` (0 errors, 0 warnings) and Dirty Dozen assertions in `firestore.rules.test.ts`.
  - Updated `vercel.json` CSP `connect-src` to allow `https://firestore.googleapis.com`.

---

## 4. Remaining Limitations & Operational Note

1. **Firestore Rules Deployment Permission (`pxlbstudio`)**:
   - The app connects to the existing project configuration in `firebase-applet-config.json` (`projectId: "pxlbstudio"`, `firestoreDatabaseId: "ai-studio-pxlbstudio-18c13c2f-26d9-4b32-aa36-f74cc403cb2c"`).
   - Automated rule deployment (`DeployRules` RPC) returned `"The caller does not have permission"` because the current session account lacks GCP IAM permissions on external project `pxlbstudio`.
   - **Action Required by `pxlbstudio` Project Owner**: Deploy the validated `/firestore.rules` file from the Firebase CLI (`firebase deploy --only firestore:rules`) or Firebase Console Rules tab before expecting live anonymous feedback writes to succeed in production.
   - Until rules are deployed, `PreviewFeedbackSection.tsx` detects `permission-denied`, logs structured `FirestoreErrorInfo` diagnostics via `handleFirestoreError`, preserves the user's draft, and provides a local **Download Report Copy (.json)** fallback without faking submission success.
2. **Full-Locale Deep Copy**: Hero preview eyebrows, status section headings/tiers, feedback form labels, category names, privacy notice, and confirmation copy are translated across all 14 supported locales; granular bullet text within `statusSection.columns` and secondary helper hints default gracefully where locale patches stay compact.
