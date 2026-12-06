# Repository structure

Inspection date: 2026-12-06. Evidence is the working tree at `7c855e5`.

## Identity

| Item | Value |
|---|---|
| Folder | `studio-engine-pxlb` |
| Git root | `C:/Users/cahyo/OneDrive/Desktop/Cuy/studio-engine-pxlb` |
| Remote | `https://github.com/AgungCahyo/pxlb-studio.git` (`origin`, fetch and push) |
| Branch | `main` tracking `origin/main` |
| npm name | `@pxlb/studio-next` `0.0.0`, private, `"type": "module"` |
| Workspaces | `packages/*`, `apps/*` |
| Node engines | `>=22` (commands ran on Node `v26.3.0`) |
| Community repo `AgungCahyo/PXLAB` | **NOT AUDITED.** Not present on disk. |

The folder name in the audit brief (`studio-engine-pxlb`) matches this checkout. The GitHub repository name is `pxlb-studio`, not `studio-engine-pxlb`.

## Top level

| Path | Role in the running app |
|---|---|
| `apps/studio-web` | Vite + React client. The only application workspace. |
| `packages/document` | `@pxlb/document`. Canonical `ProjectDocument` types, validation, and structural edits. Source is consumed directly (`exports` point at `./src/index.ts`). |
| `packages/engine` | `@pxlb/engine`. Pixel-buffer operations. Depends on `@pxlb/document`. No dependency back onto the app. |
| `apps/studio-web/e2e` | Playwright specs (36 files). Not part of `vitest` `npm test`. |
| `scripts/check-boundaries.mjs` | Stub. Exits 0. |
| `vercel.json` | Static hosting: Vite build, SPA rewrite to `index.html`, a short header set. |
| `package-lock.json` and `bun.lock` | Both present and tracked. |
| `firebase-applet-config.json` | Default Firebase web client config imported by Drive sync. Tracked. |
| `.env.example` | Template only. |
| `apps/studio-web/.env.production` | Tracked production Vite env. Community origin is set. Firebase keys are empty. Supabase keys are absent. |
| `apps/studio-web/.env.development` | Tracked. Contains only `VITE_COMMUNITY_ORIGIN=http://127.0.0.1:3001`. |
| `tsconfig.json` | Typechecks `packages/*/src/**/*.ts` with `noEmit`. |
| `apps/studio-web/tsconfig.json` | Typechecks the web app. `npm run typecheck` runs both. |
| `vitest.config.ts` | Includes `packages/**/*.test.ts` and `apps/**/*.test.ts`. Excludes `e2e`. |
| `app/` | `app/applet/docs/audit` markdown only. Not a workspace. Not imported by the app. |
| `src/` | Image assets only. The Vite app does not use this directory as its source root. |
| `public/` | Notes under `public/assets/aistudio`. Not the Vite public directory. Vite public files live in `apps/studio-web/public`. |
| `pixquare-reference/` | Reference catalogs and crawler scripts (`crawler.py`, sitemaps). Not compiled into the Studio bundle. |
| `docs/` | Feature notes, implementation write-ups, screenshots. Not runtime. |
| Root `*.md` specs | `SYSTEM_ARCHITECTURE.md`, `DRAWING_ENGINE_SPEC.md`, `HISTORY_SYSTEM_SPEC.md`, `IMPLEMENTATION_ROADMAP.md`, and several earlier audit reports. Treated as claims, not as proof of behavior. |

`.gitignore` ignores `node_modules/`, `dist/`, `coverage/`, `.vitest/`, `playwright-report/`, `test-results/`, and logs. It does not ignore `.env` files. The tracked env files inspected do not contain service-role keys.

## Application entry

| Piece | Path |
|---|---|
| HTML shell | `apps/studio-web/index.html` (built copy inspected at `apps/studio-web/dist/index.html`) |
| Bootstrap | `apps/studio-web/src/main.tsx` mounts `<App />` inside `StrictMode` and `StudioErrorBoundary` |
| Composition root | `apps/studio-web/src/App.tsx` (about 3,300 lines) |
| Routes | `apps/studio-web/src/editor/routing.ts`. History API paths. No React Router package. Unknown paths fall through to the landing route. |
| Vite config | `apps/studio-web/vite.config.ts`. Port 3000, `host: 0.0.0.0`, `allowedHosts: true`, `envPrefix` includes `VITE_` and `NEXT_PUBLIC_`. |

## Route table (`resolveStudioRoute`)

| Path | Route id |
|---|---|
| `/` | `landing` |
| `/dashboard`, `/projects` | `dashboard` |
| `/new` | `new-project` |
| `/editor`, `/editor/3d`, `/editor/split`, `/new-file` | `editor` |
| `/about`, `/privacy`, `/terms`, `/cookies`, `/community-guidelines`, `/copyright`, `/data-deletion`, `/contact` | matching legal page |
| anything else | `landing` |

`/editor/3d` and `/editor/split` are rewritten to `/editor` when the 3D flag is off (`sanitizeDisabledThreeDLocation` in `routing.ts`).

## `apps/studio-web/src/editor` ownership

| Area | Main files |
|---|---|
| Document session and compositing | `model.ts` (about 6,700 lines) |
| Undo | `history.ts`, `state/useEditorHistory.ts` |
| Tools and workspace prefs | `state/useToolAndWorkspaceState.ts` |
| Pointer, strokes, overlays | `interaction/usePointerAndGestureController.ts`, `useStrokeEngine.ts`, `useOverlaySessions.ts` |
| Layers, frames, palette, symmetry, clipboard, export | `controllers/*` |
| Persistence | `persistence.ts`, `storage.ts`, `hooks/useStorageAndFileSync.ts`, `storage/projectSyncService.ts` |
| Binary formats | `pxFormat.ts`, `formats.ts` |
| Effects | `effects/effectKernels.ts`, `webglEffects.ts`, `applyEffectStack.ts`, `effectCache.ts`, `lightingTools.ts` |
| 2D draw | `render.ts` |
| 3D | `three/*`, `components/workspace/ThreeCanvasViewport.tsx`, `ThreeSidePanel.tsx` |
| Community client | `community/contract.ts`, `browser.ts`, `useCommunityBridge.ts`, `publishForm.ts`, `components/workspace/CommunityBridge.tsx` |
| Drive | `integrations/googleDriveSync.ts` |
| UI surfaces | `components/SettingsModal.tsx`, `TimelinePanel.tsx`, `FloatingPanels.tsx`, `TilesetPanel.tsx`, `EffectsPanel.tsx`, `GalleryOverlay.tsx`, landing and legal pages |
| Copy | `locale.ts` and `locales/*` (14 locales plus user-guide sets) |

## Package graph

```
@pxlb/studio-web
  -> @pxlb/document
  -> @pxlb/engine
       -> @pxlb/document
  -> react, react-dom, firebase, three
```

`@pxlb/document` does not import the engine or the app. There is no package-level cycle. `scripts/check-boundaries.mjs` does not check this. Cycles inside `apps/studio-web/src` were not exhaustively computed.

## External dependencies that ship in the client

Declared by `@pxlb/studio-web`: `react`, `react-dom`, `firebase`, `three`, plus the two workspace packages.

The root `package.json` also depends on `firebase`, `three`, and `@types/three`. The app package declares the same libraries again. Root `devDependencies` are TypeScript `^7.0.2`, Vitest `^5.1.2`, Playwright, and `@types/node`.

There is no ESLint, Prettier, or Biome config in the tree. `"lint"` in the root `package.json` is an alias of `typecheck`.

There is no `.github` workflow directory. Release automation is not in this repository.

## Build and deploy shape

`vercel.json` sets `framework: vite`, `buildCommand` to the studio-web workspace build, `outputDirectory: dist`, and an SPA rewrite. Security headers set on `/(.*)` are `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a Permissions-Policy that disables camera, microphone, and geolocation. There is no `Content-Security-Policy` header.

`apps/studio-web/scripts/vercel-output.mjs` runs only when `VERCEL=1`. It copies the package `dist` to `apps/studio-web/apps/studio-web/dist` and to the repository-root `dist`. The second copy matches `outputDirectory`. The first copy is a nested path the root config does not publish.
