# UIW-THM-007 — Community Theme Contribution Workflow

## A. Overview
- **Feature ID**: `UIW-THM-007`
- **Feature Name**: Community theme contribution workflow
- **System / Subsystem**: Workspace UI, themes, custom icon packs, custom UI fonts, Settings
- **Purpose**: Enables creators to package their active studio theme colors along with optional custom icons and custom `.ttf` UI font into a validated `.zip` theme bundle (`<id>-theme.zip`), test it immediately in Downloaded themes, copy its manifest/catalog metadata, and share it with **PXLB Community** (`https://pxlb.fun` / `support@pxlb.fun`).
- **Historical Feature Spec Reference**: Originally adapted from theme bundling conventions (`theme.json` + `colors.json` + optional `images/` + optional `font/`), rebranded cleanly to PXLB Studio channels (`support@pxlb.fun`, `https://pxlb.fun`, and in-app `UserGuideModal` Themes section).
- **Dependencies**: `UIW-THM-003` (`VERIFIED`), `UIW-THM-005` (`VERIFIED`), `UIW-THM-006` (`VERIFIED`)

## B. Functionality
- **Contribution Preflight & Metadata Validation (`validateCommunityThemeContribution`)**:
  - Reads the active resolved theme palette (`resolveThemeColors(prefs.theme, prefs.customThemeColors)`), currently loaded custom icons (`customIcons`), and custom UI font (`customUiFont`).
  - Validates required metadata in real time before allowing export: non-empty theme `name`, valid sanitized kebab/snake slug `id` (auto-derived from `name` when blank), non-empty `author`, valid semantic `version` (`x.y.z`), complete 12-token hex palette, and bounded estimated bundle size (`<= 8 MiB`).
  - Automatically computes light/dark `colorScheme` (`themeColorScheme`), bundled asset counts (`iconCount`, `hasFont`), and lists actionable missing fields in the UI banner when validation is incomplete.
- **Standards-Compliant Theme Bundle Packager (`buildCommunityThemeContributionArchive`)**:
  - Generates a `.zip` archive (`<id>-theme.zip`) compatible with `importCommunityThemeZip` (`UIW-THM-003`):
    - `<id>/theme.json` (schema v1 manifest with id, name, author, description, version, colorScheme, icon/font flags, and 12 color tokens)
    - `<id>/colors.json` (standalone 12-token color map)
    - `<id>/images/<iconName>.<ext>` (optional raster custom UI icons)
    - `<id>/font/<fileName>.ttf` (optional custom TrueType UI font)
    - `<id>/README.md` (contributor summary + PXLB submission instructions via `support@pxlb.fun` or `https://pxlb.fun` + `catalogEntrySnippet`)
- **In-App Contribution UI (`SettingsModal.tsx`)**:
  - Adds a compact single-level `DisclosureGroup` (**Package & contribute a theme**, `community-theme-contribute-toggle` / `community-theme-contribute-panel`) inside Settings → Appearance → Community themes, automatically indexed and expanded by Global Settings Search.
  - Displays 2×2 swatch preview + Light/Dark scheme badge, metadata fields (Name, ID slug, Author, Version, Description), optional toggles for bundling custom icons and custom `.ttf` font, live preflight validation banner, and three actions:
    1. **Download .zip bundle** (`contribute-theme-download-zip`) — triggers browser download of `<id>-theme.zip`.
    2. **Save to Downloaded** (`contribute-theme-save-local`) — saves the generated bundle directly into `downloadedThemes` (`localStorage`) so creators can preview/test Apply and Colors-only switching immediately.
    3. **Copy theme.json** (`contribute-theme-copy-json`) — copies formatted `theme.json` manifest to clipboard with safe fallback messaging when clipboard access is unavailable.
- **Submission Channels & In-App Spec Guide (`buildCommunityThemeSubmissionMailto`)**:
  - Displays the expected `<id>/{theme.json, colors.json, images/, font/, README.md}` tree and provides:
    1. **Structure guide** (`contribute-theme-spec-link`) — button opening the built-in PXLB Studio User Guide (`UserGuideModal`) directly at the **Themes** section (`user-guide-section-themes`, showing `user-guide-theme-tree`).
    2. **Email bundle** (`contribute-theme-email-link`) — pre-populated `mailto:support@pxlb.fun?subject=...&body=...` link.
    3. **PXLB Community** (`contribute-theme-community-link`) — external portal link (`https://pxlb.fun`, `target="_blank" rel="noopener noreferrer"`).
- **14-Language Localization & Responsive Mobile Layout**:
  - All `settings.communityThemes.contribute*` strings and placeholders (`{count}`, `{name}`, `{id}`, `{scheme}`, `{assets}`, `{issues}`, `{file}`) are translated across all 14 supported studio languages (`contributeLinkGithub` / `contributeLinkDiscord` replaced with `contributeLinkCommunity`).
  - `.contribute-theme-*` CSS rules collapse the 2-column form grid to 1 column at `<= 620px` / coarse pointers and enforce `>= 44px` minimum touch targets with zero horizontal overflow.

## C. User Workflow
1. Customize theme colors in **Settings → Appearance** (and optionally import custom icons or a `.ttf` font under **Custom Icons & Font**).
2. Expand **Package & contribute a theme** at the bottom of **Community themes** (or locate it via Global Settings Search with `"PXLB Community"` or `"contribute"`).
3. Fill in Theme name, optional Theme ID slug, Author, Version (`1.0.0`), and optional Description; toggle whether to bundle loaded custom icons or `.ttf` font.
4. Once the preflight status shows **Ready to package**:
   - Click **Save to Downloaded** to test your pack right inside the Downloaded themes list.
   - Click **Download .zip bundle** to export `<id>-theme.zip` (cleanly re-importable via **Import .zip...**).
   - Click **Copy theme.json** if preparing a manifest manually.
5. Open **Structure guide** (in-app User Guide → Themes), **Email bundle** (`support@pxlb.fun`), or **PXLB Community** (`https://pxlb.fun`) under **Submit to the community**.

## D. Technical Implementation
- `apps/studio-web/src/editor/communityThemes.ts` — Exported PXLB submission constants (`COMMUNITY_THEME_PORTAL_URL = 'https://pxlb.fun'`, `COMMUNITY_THEME_SUBMISSION_EMAIL = 'support@pxlb.fun'`), `isValidCommunityThemeVersion`, `validateCommunityThemeContribution`, `buildCommunityThemeContributionArchive`, `buildCommunityThemeSubmissionMailto`, and contribution result/preflight types.
- `apps/studio-web/public/community-themes/catalog.json` & `packs/*.json` — Catalog packs attributed cleanly to `PXLB Community`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — Added contribution packager state, `DisclosureGroup` UI inside `community-themes-section`, `.zip` download/local-stage/clipboard actions, in-app Structure guide button + PXLB submission links, and Global Settings Search keyword indexing.
- `apps/studio-web/src/styles.css` — Added `.contribute-theme-*` styles and `@media (max-width: 620px), (pointer: coarse)` responsive grid and `>= 44px` touch target rules.
- `apps/studio-web/src/editor/locales/deltaKeys.ts` & all 13 `delta*.ts` catalogs — Localized `settings.communityThemes.contribute*` keys (including `contributeLinkCommunity`) across all 14 locales.

## E. Testing & Verification Results
- **Unit Tests (`apps/studio-web/src/editor/communityThemes.test.ts`, `userGuide.test.ts`, & `locale.test.ts`)**:
  - `communityThemes.test.ts` (8 tests): validates `validateCommunityThemeContribution`, `buildCommunityThemeContributionArchive` structure + round-trip verification back through `importCommunityThemeZip`, colors-only archive build, and `buildCommunityThemeSubmissionMailto` targeting `support@pxlb.fun` and `https://pxlb.fun`.
  - `userGuide.test.ts`: confirms `catalog.json` and localized contribution hints contain `PXLB Community` and zero Pixquare branding across all 14 locales.
  - `locale.test.ts`: confirms all keys and placeholders match identically across all 14 languages.
- **Full Check (`npm run check`)**: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, 65 Vitest files / 459 tests passed).
- **Production Build (`npm run build`)**: **PASS** (`vite build` + `vercel-output.mjs` succeeded).
- **Playwright E2E (`apps/studio-web/e2e/community-themes.spec.ts` + regression suite)**: **PASS** (`13/13` passed across `community-themes.spec.ts`, `user-guide.spec.ts`, `theme-colors.spec.ts`, `icon-pack.spec.ts`, `custom-font.spec.ts`, `language.spec.ts`, and `ia-consolidation.spec.ts`):
  - Specifically verified in `UIW-THM-003` & `UIW-THM-007`: catalog attribution to `PXLB Community`, custom brush icon inclusion, preflight blocking when Author is empty, filling metadata & auto-slug, saving to Downloaded list & applying, downloading `solar-amber-theme.zip` & round-trip re-importing, clicking **Structure guide** to open `user-guide-modal` at `user-guide-section-themes`, verifying `mailto:support@pxlb.fun` and `https://pxlb.fun`, Global Settings Search expansion via `"PXLB Community"`, and `390×844` mobile zero-overflow & `>= 44px` touch targets.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Packaging and validation run purely client-side; creators share exported `.zip` bundles via `support@pxlb.fun` or PXLB Community (`https://pxlb.fun`).
