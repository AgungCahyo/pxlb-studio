# UIW-LOC-001 — In-app UI Language Switcher

## A. Overview
- **Feature ID**: `UIW-LOC-001`
- **Feature Name**: In-app UI language switcher
- **System / Subsystem**: Workspace UI, localization
- **Purpose**: Lets the studio use a chosen interface language instead of only the browser language.
- **Pixquare Reference**: `pixquare-reference/pixquare-knowledge-base/documentation/settings/general.md` (`### 11. Languages`)
- **Dependencies**: None

## B. Functionality
- Settings → General → Language lists System plus the fourteen languages on the Pixquare App Store listing: English, Dutch, French, German, Indonesian, Italian, Japanese, Korean, Polish, Portuguese, Simplified Chinese, Spanish, Thai, and Traditional Chinese.
- System follows the browser language list. Traditional Chinese matches `zh-TW`, `zh-HK`, and `zh-MO`. Simplified Chinese matches `zh`, `zh-CN`, and `zh-SG`. An unsupported browser language uses English.
- Choosing a language overrides the browser. The choice is saved with the other workspace preferences and still applies after reload.
- The translated surface spans the full studio workspace (`UIW-UX-001`): Settings, main toolbar, corner toggles, side rails, Floating Panels, Additional Tools, Color Picker, Export Studio, Gallery, Timeline, Tileset, Layer/Canvas dialogs, Keyboard Shortcuts, Handy Joystick, Quick Action Menu, and runtime toast/status/history notifications.
- `document.documentElement.lang` follows the active language.

## C. User Workflow
1. Open Settings and choose General.
2. Open Language and choose Bahasa Indonesia.
3. The General tab reads Umum, the settings button reads Pengaturan, and the brush tool reads Kuas.
4. Reload the page. Indonesian is still active.
5. Choose English, or System when the browser is English, to return to the English chrome.

## D. Technical Implementation
- `apps/studio-web/src/editor/locale.ts` — merges core, `EXTRA_*` (`locales/extraKeys.ts` + 13 `extra*.ts`), and `DELTA_*` (`locales/deltaKeys.ts` + 13 `delta*.ts`) catalogs across all 14 languages (2,079 total keys), browser matching, `translate`, and `translateActive`.
- `apps/studio-web/src/editor/localeContext.tsx` — provides `LocaleProvider`, `useStudioText`, and synchronizes `setActiveStudioLocale` and `<html lang>`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — the Language menu.
- `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx` and the full studio component/controller tree (`UIW-UX-001`).
- `apps/studio-web/src/App.tsx` — resolves System against `navigator.languages`.
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — drops an unknown stored language. Unchanged preferences keep the same object.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/locale.test.ts`, `UIW-LOC-001`): the fourteen language ids, English chrome strings, complete non-empty translation & placeholder parity across all 2,079 keys and 14 languages, variable interpolation, browser matching, and preference normalization.
- **Playwright** (`apps/studio-web/e2e/language.spec.ts`, `UIW-LOC-001`): fifteen menu entries, English chrome, Indonesian chrome across Settings tabs, Canvas tab, New Document, Export Studio, Gallery, corner toggles, Selection Options Bar, and `.toast-banner`, reload persistence, Thai (`th`) and Traditional Chinese (`zh-Hant`) checks, then English again.

## F. Completion
- **Status**: `VERIFIED` (expanded studio-wide via `docs/features/ui/localization/UIW-UX-001-localization-completeness.md`)
- **Known limitations**: Internal sentinels (`'Document opened'`), internal parser throws, `deepLink.ts` error strings tested by `deepLink.test.ts`, and the `'Made with PXLB'` export watermark (`FIO-EXP-007`) remain English. The catalogs are studio translations, not a copy of Pixquare's private string tables. A browser page cannot open the operating-system per-app language screen, so the choice lives in this menu.
