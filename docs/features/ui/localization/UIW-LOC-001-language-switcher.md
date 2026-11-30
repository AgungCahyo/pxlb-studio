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
- The translated surface is the settings shell (title, close, dialog name, tabs, language note, theme, layer-panel position) and the main toolbar (gallery, new document, save, export, settings, tools, and the primary tool names).
- `document.documentElement.lang` follows the active language.

## C. User Workflow
1. Open Settings and choose General.
2. Open Language and choose Bahasa Indonesia.
3. The General tab reads Umum, the settings button reads Pengaturan, and the brush tool reads Kuas.
4. Reload the page. Indonesian is still active.
5. Choose English, or System when the browser is English, to return to the English chrome.

## D. Technical Implementation
- `apps/studio-web/src/editor/locale.ts` — language list, browser matching, catalogs, and `translate`.
- `apps/studio-web/src/editor/localeContext.tsx` — provides the active language and sets `lang` on the document.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — the Language menu.
- `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx` — toolbar names.
- `apps/studio-web/src/App.tsx` — resolves System against `navigator.languages`.
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — drops an unknown stored language. Unchanged preferences keep the same object.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/locale.test.ts`, `UIW-LOC-001`): the fourteen language ids, English chrome strings, Indonesian, Japanese, and both Chinese catalogs, browser matching, and preference normalization.
- **Playwright** (`apps/studio-web/e2e/language.spec.ts`, `UIW-LOC-001`): fifteen menu entries, English chrome, Indonesian chrome on the tab, dialog, settings button, brush, note, and `lang`, then the same Indonesian chrome after reload, then English again.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Strings outside this catalog stay English. The catalogs are studio translations of that chrome. They are not a copy of Pixquare's private string tables. A browser page cannot open the operating-system per-app language screen, so the choice lives in this menu.
