# Audit execution log

Date: 2026-12-06  
Mode: read-only inspection of the working tree, plus non-destructive commands.  
Auditor workspace: `C:\Users\cahyo\OneDrive\Desktop\Cuy\studio-engine-pxlb`  
HEAD at inspection: `7c855e5` (`feat: add gradient effect and update bloom kernels`) on `main`, tracking `origin/main`.

No application source, migration, test, or configuration file was edited. The production build wrote `apps/studio-web/dist`, which `.gitignore` already excludes. New files are only under `audit/`.

Prior markdown audits in the repo (`PRODUCTION-READINESS-AUDIT.md`, `INDEPENDENT_AUDIT_REPORT.md`, `docs/implementations/AGENT-HANDOFF-REPORT.md`, and similar) were not used as evidence.

## Repository access

| Repository | Result |
|---|---|
| Studio folder `studio-engine-pxlb`, git remote `https://github.com/AgungCahyo/pxlb-studio.git` | Audited |
| Community `AgungCahyo/PXLAB` (`https://pxlb.fun`) | Not on disk. Sibling search under `C:\Users\cahyo\OneDrive\Desktop\Cuy` and a name search for `PXLAB` did not find it. **NOT AUDITED.** |

## Commands

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `git rev-parse`, `git remote -v`, `git status -sb`, `git log -5 --oneline` | 0 | Root is this Studio repo. Remote is `AgungCahyo/pxlb-studio`. Pre-existing untracked file: `theme.json`. |
| 2 | Directory listing of `apps`, `packages`, `src`, `app` | 0 | Runtime app is `apps/studio-web` plus `packages/document` and `packages/engine`. |
| 3 | `npm run typecheck` (`tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`) | 0 | No type errors printed. Node `v26.3.0`. npm printed `Unknown env config "devdir"`. |
| 4 | `npm test` (`vitest run`) | 0 | Vitest 5.1.2. **64 files, 450 tests, 450 passed, 0 failed.** Output did not report skipped tests. Duration 16.72s. Warning: `ExperimentalWarning: localStorage is not available because --localStorage-file was not provided.` |
| 5 | `npm run guard:boundaries` | 0 | `scripts/check-boundaries.mjs` is a stub that calls `process.exit(0)`. It does not analyze imports. |
| 6 | `npm run build` (`vite build && node scripts/vercel-output.mjs`) | 0 | Vite 8.4.0, 252 modules, built in 1.73s. Warnings below. `vercel-output.mjs` exits immediately when `VERCEL` is not `1`, so this local build did not copy `dist`. |
| 7 | `npm audit` | 0 | 5 high, 0 critical, 0 moderate, 0 low. Details in the risk register (`STU-020`). |
| 8 | Playwright `npm run test:e2e` | not run | 36 spec files under `apps/studio-web/e2e`. The config starts `npm run dev` and writes `test-results`. Left for Phase 2. |

## Build output (command 6)

| Asset | Size |
|---|---|
| `dist/index.html` | 3.52 kB (gzip 1.12 kB) |
| `dist/assets/index-D90uI-7k.css` | 238.06 kB (gzip 37.22 kB) |
| `dist/assets/rolldown-runtime-DRW34idl.js` | 0.29 kB |
| `dist/assets/vendor-firebase-gBANRLoO.js` | 98.61 kB (gzip 29.90 kB) |
| `dist/assets/vendor-react-Cm2vDcyR.js` | 218.23 kB (gzip 68.14 kB) |
| `dist/assets/index-CGGnTep3.js` | 2,482.77 kB (gzip 711.98 kB) |
| `dist/assets/geometryBuilder-DOtt_Dn5.js` | 2,591.26 kB (gzip 734.02 kB) |
| `dist/assets/threeWorker-DbNp-r-i.js` | 2,263.48 kB (gzip not printed) |

`dist/index.html` modulepreloads `geometryBuilder-DOtt_Dn5.js` and `vendor-firebase-gBANRLoO.js` on every document, including `/`.

Warnings:

- Chunks larger than 900 kB: `index-CGGnTep3.js`, `geometryBuilder-DOtt_Dn5.js`, `threeWorker-DbNp-r-i.js`.
- `INEFFECTIVE_DYNAMIC_IMPORT`: `src/editor/three/export3d.ts` is dynamically imported by `useCommunityBridge.ts` and `useExportImportController.ts`, and statically imported by `ThreeCanvasViewport.tsx`, so the dynamic import does not create a separate chunk.

## What was not executed

- No browser session against `https://studio.pxlb.fun` or `https://pxlb.fun`.
- No Supabase, Firebase, or Google Drive live calls.
- No Playwright suite.
- No dependency install or upgrade.
- No mutation of Community data. Community SQL, RLS, storage policies, and API routes were not available to read.
