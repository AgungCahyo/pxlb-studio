# UIW-THM-003 — In-App Community Theme Downloader

## A. Overview
- **Feature ID**: `UIW-THM-003`
- **Feature Name**: In-app community theme downloader
- **System / Subsystem**: Workspace UI, themes, icons, custom fonts
- **Purpose**: Lets users browse, search, download, locally import (`.zip`), apply (full bundle or colors only), and remove community-contributed UI theme bundles directly inside Settings → General without leaving the editor.
- **Pixquare Reference**: `docs/audit/_extracted/themes__overview.md`, `docs/audit/_extracted/themes__how-to-use.md`
- **Dependencies**: `UIW-THM-001` (`IMPLEMENTED`), integrates with `UIW-THM-004` (`VERIFIED`), `UIW-THM-005` (`VERIFIED`), `UIW-THM-006` (`VERIFIED`)

## B. Functionality
- **Catalog Browser & Pack Downloads**:
  - Fetches the curated static catalog manifest from `/community-themes/catalog.json` containing 6 ready-to-install community theme packs (`elegance`, `lavender-blossom`, `minimal-modern`, `gameboy-pocket`, `nordic-slate`, `sakura-paper`).
  - Displays swatch previews (2×2 grid of `bg`, `panel`, `accent`, `text`), author, scheme (`Dark` / `Light`), and bundled asset indicators (`Colors`, plus optional `Icons` and `Font`).
  - Downloads pack manifests (`/community-themes/packs/*.json`) via `fetch` with strict URL safety validation (`isSafeCommunityPackUrl` — relative paths or HTTP(S) only), strict 12-token color validation (`parseThemeColorTokensStrict`), bounded storage (`MAX_DOWNLOADED_THEMES = 24`, `MAX_COMMUNITY_PACK_BYTES = 10 MiB`), and atomic `localStorage` persistence (`pxlb.studio.communityThemes.v1`).
- **Local `.zip` Bundle Import**:
  - Allows importing local `.zip` theme archives (`Import .zip...`) containing `theme.json` or `colors.json`, optional custom raster icon overrides under `images/*.png|webp|gif|bmp`, and an optional UI font under `font/*.ttf`.
  - Validates required color tokens and archive structure cleanly, displaying localized validation errors (`settings.communityThemes.invalidArchive`) without mutating existing preferences when invalid.
- **Downloaded Themes Management**:
  - Lists all downloaded/imported themes in Settings → General (`downloaded-themes-list`) with an explicit **Active** tag for the currently applied pack (`activeCommunityThemeId`).
  - **Apply**: Applies all bundled layers simultaneously — updates `customThemeColors` + switches `theme: 'custom'` + sets `activeCommunityThemeId`, optionally applies normalized custom icons (`customIconPack`), and optionally installs the bundled TTF (`customUiFont`).
  - **Colors only**: Applies only the theme's 12 color tokens (`customThemeColors`, `theme: 'custom'`, `activeCommunityThemeId`) while leaving the user's current `customIconPack` and `customUiFont` untouched.
  - **Remove**: Removes the downloaded pack from local storage cleanly; if the removed pack was active, clears `activeCommunityThemeId`.
- **Search, Refresh & Error States**:
  - Instant search filtering (`community-themes-search`) across theme name, author, summary, and ID across both Downloaded and Catalog lists, with an accessible empty state (`settings.communityThemes.noMatch`).
  - Explicit Refresh (`community-themes-refresh`), loading indicator (`community-themes-loading`), and catalog fetch failure alert (`community-themes-error`) with working **Retry** button (`community-themes-retry`).
  - Changing the built-in theme selector, editing an individual custom color, or clicking Reset custom colors automatically clears `activeCommunityThemeId` to `null`.
- **Localization & Responsive Touch Layout**:
  - All 27 `settings.communityThemes*` UI strings, button labels, badges, errors, and toasts are localized across all 14 supported languages (`en`, `de`, `es`, `fr`, `id`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `th`, `zh-Hans`, `zh-Hant`).
  - Mobile and coarse-pointer layouts stack row content cleanly and enforce `>= 44px` minimum touch targets without horizontal overflow.

## C. User Workflow
1. Open **Settings → General**.
2. Scroll to the **Community themes** section (`community-themes-section`) where Downloaded packs (if any) and the Available Catalog load automatically.
3. Optionally search by theme name, author, or style in `community-themes-search`, or click **Refresh**.
4. Click **Download** on a catalog entry (for example *Gameboy Pocket* with custom icons, or *Lavender Blossom* / *Nordic Slate* / *Sakura Paper*).
5. The downloaded pack appears under **Downloaded (`{count}`)**:
   - Click **Apply** to switch UI colors (plus bundled icons/font when present).
   - Click **Colors only** to apply only the theme's UI color palette without altering existing icons or font.
   - Click **Remove** to delete the downloaded theme from local storage.
6. Optionally click **Import .zip...** to load a custom local `.zip` bundle (`theme.json`/`colors.json` + optional `images/*` + optional `font/*.ttf`).
7. Reload the page to confirm downloaded packs, active theme marker, colors, icons, and font persist across sessions.

## D. Technical Implementation
- `apps/studio-web/src/editor/communityThemes.ts` — Core schema types, constants (`COMMUNITY_THEME_CATALOG_URL`, `DOWNLOADED_THEMES_STORAGE_KEY`, `MAX_DOWNLOADED_THEMES`, `MAX_COMMUNITY_PACK_BYTES`), `sanitizeCommunityThemeId`, `isSafeCommunityPackUrl`, `parseThemeColorTokensStrict`, `parseCommunityCatalog`, `parseCommunityThemePack`, `fetchCommunityThemeCatalog`, `downloadCommunityThemePack`, `importCommunityThemeZip`, `normalizeDownloadedThemes`, `loadDownloadedThemes`, `saveDownloadedThemes`, `upsertDownloadedTheme`, `removeDownloadedTheme`, `buildApplyCommunityThemeResult`.
- `apps/studio-web/public/community-themes/catalog.json` & `apps/studio-web/public/community-themes/packs/{elegance,lavender-blossom,minimal-modern,gameboy-pocket,nordic-slate,sakura-paper}.json` — Curated static catalog manifest and 6 downloadable theme pack JSON files (including embedded 16×16 raster icons on `gameboy-pocket.json`).
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — Added normalized `activeCommunityThemeId` to `normalizeWorkspacePrefs` while preserving referential identity on `DEFAULT_PREFS`.
- `apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts` — Manages `downloadedThemes` state initialized from `loadDownloadedThemes()` and persisted via `saveDownloadedThemes()`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — Renders the inline `.community-themes-section` inside `settings-section-app` (General tab), handles catalog loading/retry, `.zip` upload, filtering, Apply / Colors only / Remove actions, and clears `activeCommunityThemeId` on manual theme/color edits.
- `apps/studio-web/src/App.tsx` — Connects `downloadedThemes` and `setDownloadedThemes` from `ws` into `<SettingsModal />`.
- `apps/studio-web/src/styles.css` — Styles `.community-themes-section`, `.community-theme-row`, 2×2 `.community-theme-swatches`, actions, empty/error states, and `@media (max-width: 620px), (pointer: coarse)` mobile rules (`min-height: 44px`).
- `apps/studio-web/src/editor/locales/deltaKeys.ts` & `delta{De,Es,Fr,Id,It,Ja,Ko,Nl,Pl,Pt,Th,ZhHans,ZhHant}.ts` — Added all 27 `settings.communityThemes*` keys across all 14 locales.

## E. Testing & Verification Results
- **Unit Tests (`apps/studio-web/src/editor/communityThemes.test.ts` & `locale.test.ts`)**:
  - `communityThemes.test.ts` (6 tests): strict color validation & XSS/unsafe URL rejection, catalog & pack manifest parsing, `.zip` archive extraction (`theme.json`, `images/*.png`, `font/*.ttf`, plus invalid archive rejection), `localStorage` load/save normalization & capacity bounds, full vs colors-only application behavior (`buildApplyCommunityThemeResult`), and safe `normalizeWorkspacePrefs` fallback.
  - `locale.test.ts`: verifies all 27 `settings.communityThemes*` keys exist and match `{count}`, `{query}`, `{name}` placeholders across all 14 languages.
- **Full Check (`npm run check`)**: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations across 2 packages / 32 files, 62 Vitest files / 440 tests passed).
- **Playwright E2E (`apps/studio-web/e2e/community-themes.spec.ts`)**: **PASS** (`1/1` passed in `7.0s`): verifies catalog load & retry error recovery, live search & empty state, downloading packs (`gameboy-pocket`, `lavender-blossom`), applying full pack (colors + light scheme + custom icons), applying colors-only mode without clobbering existing icons, importing a local `.zip` bundle (`theme.json` + PNG icon + TTF font), persistence across page reload, removing downloaded packs cleanly, and `>= 44px` touch target / zero overflow checks on mobile `375×667`.
- **Related Regressions**: `e2e/theme-colors.spec.ts`, `e2e/icon-pack.spec.ts`, `e2e/custom-font.spec.ts`, `e2e/interaction-polish.spec.ts`, `e2e/compact-workspace.spec.ts` all passed (`12/12`; one unrelated selector assertion in `e2e/language.spec.ts:46` fails due to `ExportModal` tabs using `role="tab"` from prior polish audit).
- **Build & Lint (`compile_applet` + `lint_applet`)**: **PASS** (`vite build` compiled cleanly and `tsc` exited 0).

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Packs are sourced from the bundled static `/community-themes/` catalog or user-provided `.zip` archives rather than a remote server upload registry (live theme publishing/sharing belongs to `UIW-THM-007`). `Settings` displays downloaded themes locally without executing remote scripts or external SVG HTML injections.
