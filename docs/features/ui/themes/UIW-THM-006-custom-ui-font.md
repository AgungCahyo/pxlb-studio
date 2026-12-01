# UIW-THM-006 — Custom UI Font (.ttf) Replacement

## A. Overview
- **Feature ID**: `UIW-THM-006`
- **Feature Name**: Custom UI font (.ttf) replacement via Files app
- **System / Subsystem**: Workspace UI, themes
- **Purpose**: Lets users replace the studio interface typeface with a custom `.ttf` font file or a `Pixquare/themes/Custom/font` folder without affecting Text tool fonts or icon packs.
- **Pixquare Reference**: `docs/audit/_extracted/themes__how-to-use.md` (Font)
- **Dependencies**: `GAL-STR-005` (implemented), `UIW-THM-004` (verified)

## B. Functionality
- **Settings → General → UI font**: Provides `Default` and `Custom` modes persisted in `pxlb.studio.prefs.v1` (`uiFontMode`), alongside `Import .ttf...`, `Import folder...`, and `Reset custom font`.
- **File & Folder Import**:
  - **Import .ttf...** accepts a `.ttf` TrueType font file directly.
  - **Import folder...** accepts a folder selection (such as `Files > Pixquare > themes > Custom > font/`), skips OS metadata (`.DS_Store`, `__MACOSX`, `._*`) and non-`.ttf` entries, rejects unsafe paths (`..`, absolute/drive paths, control chars), and prefers `.ttf` entries inside a `font/` directory.
- **Validation & Persistence**:
  - Checks `.ttf` extension, 3 MB size bound (`MAX_CUSTOM_FONT_BYTES`), TrueType/sfnt magic bytes (`0x00010000`, `true`, `OTTO`), and browser `FontFace.load()` validation before accepting.
  - Stores normalized `{ name, fileName, dataUrl }` in `localStorage` (`pxlb.studio.customUiFont.v1`).
- **Scope & Isolation**:
  - Registers and cleans up the custom font under the isolated `FontFace` family `'PXLB-Custom-UI-Font'`, applied via `--ui-font` on `.studio` (`App.tsx` and `styles.css`).
  - Completely independent from Text tool custom fonts (`AdditionalToolsModal.tsx`) and custom icon packs (`UIW-THM-005`).
  - Switching back to `Default` restores the stock UI stack (`"DM Sans", "Plus Jakarta Sans", ...`) while preserving the saved custom font; **Reset custom font** removes the stored font and reverts to `Default`.

## C. User Workflow
1. Open **Settings → General → UI font**.
2. Click **Import .ttf...** to select a `.ttf` font file, or **Import folder...** to choose `Pixquare/themes/Custom/font`.
3. The studio switches **UI font** to `Custom`, updates interface chrome immediately, persists across reloads, and can switch between `Default` and `Custom` or clear via **Reset custom font**.

## D. Technical Implementation
- `apps/studio-web/src/editor/customFont.ts` — validation, path/magic-byte checks, file/folder import, `localStorage` persistence, `syncCustomUiFontFace` race-guarded `FontFace` synchronization, and `customUiFontStyle`.
- `apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts` — `customUiFont` state, persistence, and reactive `FontFace` loading.
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — `uiFontMode` normalization inside `normalizeWorkspacePrefs`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — General tab **UI font** dropdown, `.ttf` file/folder inputs, status text, and reset control.
- `apps/studio-web/src/App.tsx` & `apps/studio-web/src/styles.css` — `--ui-font` CSS custom property applied on `.studio` and inherited across buttons/inputs/selects/textareas.
- `apps/studio-web/src/editor/locale.ts` — `settings.uiFont*` translations across all 14 studio languages.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/customFont.test.ts`): magic-byte validation, path traversal and metadata filtering, `Custom/font` priority in folder import, `localStorage` persistence & sanitization, `normalizeWorkspacePrefs`, and isolated `--ui-font` token generation.
- **Playwright** (`apps/studio-web/e2e/custom-font.spec.ts`): rejects invalid `.ttf`, imports valid `.ttf`, verifies `document.fonts` loaded `PXLB-Custom-UI-Font` and computed `fontFamily` on studio chrome, verifies Text tool font dropdown remains independent, checks `Default`/`Custom` toggle and reload persistence, verifies mobile `390×844` overflow `<= 1`, and tests **Reset custom font**.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: Browser file security requires picking the `.ttf` file or `Pixquare/themes/Custom/font` directory through the file/folder dialog rather than reading local OS paths silently. Font binary storage in `localStorage` is bounded to 3 MB.
