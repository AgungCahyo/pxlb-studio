# FIO-ECO-001 — URL Deep Link for a New File

## A. Overview
- **Feature ID**: `FIO-ECO-001`
- **Feature Name**: URL Deep Link new-file launcher
- **System / Subsystem**: File format, ecosystem
- **Purpose**: Opens a new artwork from a URL, with an optional name, color mode, size, and Lospec palette.
- **Pixquare Reference**: `pixquare-reference/pixquare-knowledge-base/documentation/misc/deep-link.md`
- **Dependencies**: `FIO-IMP-001` (implemented), `CLR-IMP-001` (implemented)

## B. Functionality
- `pixquare://app.pixquare.art/new-file` and `http(s)://<host>/new-file` use the same query.
- Parameters are optional: `name`, `colorDepth` (`0` RGBA, `1` indexed), `width`, `height`, `lospecSlug`.
- Missing values use Untitled, indexed color, and 32×32. A Lospec slug replaces the studio palette. The fetch is the existing Lospec loader, which also accepts a palette-list URL.
- A size outside 8–3000, a non-integer size, a color depth other than 0 or 1, or a slug that cannot be read is rejected. The default canvas stays open and the status line says why.
- A size inside 8–3000 still has to fit the device canvas limit.
- After the link is read, the address bar returns to `/`, so a reload does not create another file.
- Other pages, including `/?name=...`, are left alone. A `pixquare://` link for a host other than `app.pixquare.art` is ignored.

## C. User Workflow
1. Open `/new-file?name=Link%20Study&colorDepth=0&width=16&height=24`.
2. The editor shows that title, a 16×24 RGBA canvas, and the status line for the new document.
3. The address no longer contains `new-file`. Painting uses the new canvas.

A browser cannot register the `pixquare://` scheme. Lospec-style launchers should use the studio's `/new-file` URL with the same query. The parser still accepts the original scheme when that string is what the page loaded.

## D. Technical Implementation
- `apps/studio-web/src/editor/deepLink.ts` — parse the scheme and the web path.
- `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts` — on startup, create the document through the same new-file path as the New Document dialog. A Lospec slug uses `fetchLospecPalette`.
- Production already rewrites every path to `index.html`, so `/new-file` loads the studio.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/deepLink.test.ts`, `FIO-ECO-001`): the pixquare scheme, optional parameters, `colorDepth` 0 and 1, a Lospec URL slug, ignored hosts and pages, and rejected depth, size, and slug.
- **Playwright** (`apps/studio-web/e2e/deep-link.spec.ts`, `FIO-ECO-001`): a 16×24 RGBA file named "Link Study" can be painted; a stubbed Lospec slug yields four palette colors on an 8×8 indexed file; width 3 keeps the 32×32 canvas; `/?name=Nope` does not create a file.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: The operating system is not registered as a handler for `pixquare://`. If the Lospec request fails and the slug is not in the curated list, the new file still opens with the studio palette and the status line says the palette did not load.
