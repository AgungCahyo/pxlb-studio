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

## Verification
- **Typecheck, Boundaries & Unit Tests** (`npm run check` at `/app/applet`): **56 test files / 378 tests passed** (including `locale.test.ts` validating key and placeholder parity across all 14 locales).
- **Playwright E2E Suite** (`apps/studio-web/e2e`):
  - `language.spec.ts`, `production-workflow.spec.ts`, `storage-location.spec.ts`: **11/11 passed** after final code/CSS edits.
  - `editor.spec.ts`: **57/57 passed**.
  - `panel-interactions.spec.ts`: **3/3 passed**.
  - `animated-export`, `bottom-dock-customization`, `color-picker`, `compact-controls`, `compact-workspace`, `custom-font`, `deep-link`, `floating-panel-controls`, `floating-position`, `floating-windows`, `icon-pack`, `numeric-input`: **34/34 passed** (Batch 1).
  - `reference-rendering`, `stabilizer-rail`, `text-handles`, `text-manipulation`, `text-preview`, `theme-colors`, `timelapse-export`, `timelapse-recording`, `tool-panels`: **25/25 passed** (Batch 2).
- **Visual Verification**: Inspected headless Chromium screenshots across desktop (`1440×900`) and mobile (`390×844`) for Landing, Legal (Japanese), Create Project, Editor Settings/Layer Properties, and Dashboard (desktop & mobile), adjusting `.dashboard-recent-grid` `minmax(285px, 1fr)` to eliminate timestamp truncation before removing all temporary screenshot files.
