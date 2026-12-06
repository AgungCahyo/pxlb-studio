# Technical debt

Debt here is structure that raises the cost or risk of the next production change. Defects with direct user impact are specified in `RISK_REGISTER.md`. IDs match that register.

## Release process

`STU-014`. There is no CI workflow. `npm run lint` is `tsc`. `scripts/check-boundaries.mjs` exits 0. The 36 Playwright specs are not part of `npm test`. A green `npm run check` does not mean boundaries, lint rules, or browser flows were examined. Unit tests (450) and `tsc` did pass on this tree. That result is real and narrow.

Two lockfiles are tracked (`package-lock.json`, `bun.lock`) (`STU-024`). The commands in this audit used npm. A Bun install can resolve a different tree than the lockfile CI would use, if CI is added later without choosing one installer.

## Module shape

`STU-021`. `App.tsx`, `model.ts`, `SettingsModal.tsx`, and `useStorageAndFileSync.ts` each own several product areas. The practical cost is that publish pixels, routing, and tool controllers change in the same component, and import/recovery behavior has already forked (`STU-018`: JSON and sprite-sheet import replace history without the recovery clear that the gallery-open path performs).

Decoders in `pxFormat.ts` and `formats.ts` construct document literals instead of going through `assertValidDocument`. The validator exists (`packages/document/src/validation.ts`) and is used by document mutations. The import boundary skips it (`STU-009` for JSON, `STU-002` for binary).

## Persistence model

The saved artwork and the editing session are different objects. `EditorSnapshot` stores `activeLayerId`. Selection masks and symmetry groups live in React state. Reopening a project does not restore the active layer, the selection, or in-progress tool sessions. That is coherent if it is treated as session UI. It is debt if artists expect those to survive a reload.

Undo is a 32-deep chain of document snapshots (`STU-015`). `cloneShell` shares unchanged pixel buffers, so unchanged cels are not copied on every step. A changed cel is copied. A 3000×3000 RGBA cel is 36 MB per distinct buffer. Combined with JSON recovery and gallery serialization (`serializeDocument` base64-copies every cel), a large canvas pays for history, a recovery string, and a gallery string at once.

`saveProjectToStudioStorage` writes IndexedDB and then always mirrors the full gallery JSON to `localStorage`, ignoring the mirror's `StorageWriteResult` (`STU-008`). The comment above the call says the mirror is for small payloads. The code does not check size. `localStorage` quota is a few megabytes. The mirror will fail for real galleries while IndexedDB still succeeds, and the next IndexedDB outage will boot the stale mirror.

## Rendering and packaging

`STU-013`. Production turns 3D UI off by default and still puts the geometry builder on the critical path. `dist/index.html` modulepreloads `geometryBuilder` (2,591 kB, gzip 734 kB) and Firebase (98.61 kB) beside the main chunk (2,483 kB, gzip 712 kB). `ThreeCanvasViewport.tsx` statically imports `export3d.ts`, which defeats the dynamic imports in the publish and export controllers. The worker chunk (2,263 kB) is created with `new Worker` and is not in the preload list. It still ships in `dist`.

`STU-001`. The effect cache key samples a stride once a buffer exceeds 65,536 bytes. That is a correctness bug, and it is also debt: the cache and the CPU/WebGL dual implementation of three effects can disagree without a test that changes a single unsampled pixel.

`STU-012`. The 3D viewport's context-restore handler calls `requestRender` only. The landing scene disposes and can rebuild more completely. The editor probe canvas in `detectSoftwareWebGL` never calls `WEBGL_lose_context`, while the landing probe does.

## Identity and integration

`STU-005`, `STU-006`, `STU-007`, `STU-010`, `STU-011`. Community session state is a hand-rolled client. Tokens sit in `sessionStorage`. Epoch failure keeps the session. Reload and publish do not share one session check. Result links and return links use different sanitizers. The fragment is deleted before the network call. None of this is covered by a test against `https://pxlb.fun`.

`STU-019`. Drive uses a committed Firebase web config because production `VITE_FIREBASE_*` values are empty strings. Security rules for that Firebase project are not in this repo. Google auth prefers local persistence, so a Drive sign-in outlives the tab.

## Formats

`STU-002` and `STU-017`. The native editor ceiling is 3000. Importers clamp to 512. `.px` drops guides, text, selection, and 3D settings and stamps `engineVersion: '2.0.0'` plus `sourceAttribution: 'Pixquare .px binary import'` (`STU-028`). PSD export writes the active frame. These are compatibility debts that look like successful imports.

## Left-behind trees

`STU-023`. `app/`, root `src/`, root `public/`, and `pixquare-reference/` are not on the Vite graph. They still sit in the git root next to the real app, including Python crawlers and a second `public` directory. `README.md` contains 15 null bytes (`STU-026`).

`STU-022` and `STU-025`. Root and app `package.json` both list `firebase` and `three`. `vercel-output.mjs` copies `dist` to a nested `apps/studio-web/apps/studio-web/dist` as well as the repo-root `dist` that `vercel.json` publishes.

## What is not debt

The package split between `@pxlb/document` and `@pxlb/engine` is a real boundary. The engine does not own documents. The document package does not import React. Collapsing them would not fix the findings above.

Large panels (`TimelinePanel`, `TilesetPanel`, `FloatingPanels`) are costly to change. Splitting them is justified only when a change needs an isolated test or a smaller bundle. This audit does not recommend a rewrite of the 2D editor.
