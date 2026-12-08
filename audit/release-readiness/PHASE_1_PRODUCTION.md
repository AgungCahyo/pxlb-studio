# Phase 1 — Production Configuration & Credibility Report

**Audit & Verification Date:** 2026-12-08  
**Status:** **VERIFIED** (code & CSP tested in live headless Chromium; Firebase Authorized Domains outside repo noted)

---

## 1. Vercel Configuration & CSP Unification

### Defect Found
Root `/vercel.json` and `/apps/studio-web/vercel.json` had diverged:
- `/apps/studio-web/vercel.json` defined `Content-Security-Policy`, whereas `/vercel.json` omitted `Content-Security-Policy` entirely.
- Both used a broad `https://*.googleapis.com` wildcard in `connect-src`.

### Remediation Applied
- Synchronized identical `headers` and `rewrites` across both `/vercel.json` and `/apps/studio-web/vercel.json`.
- Tightened `connect-src` from `https://*.googleapis.com` to explicit Google/Firebase Auth & Drive origins:
  - `'self'`
  - `https://pxlb.fun` & `https://*.supabase.co` (Community publishing & themes)
  - `https://lospec.com` (Lospec palette fetch)
  - `https://www.googleapis.com` (Google Drive v3 REST & upload API)
  - `https://identitytoolkit.googleapis.com` & `https://securetoken.googleapis.com` (Firebase Auth token exchange)
  - `https://accounts.google.com`, `https://apis.google.com`, `https://www.gstatic.com`, `https://*.firebaseapp.com` (Google OAuth & Firebase Auth handler)
- Kept `script-src 'self' https://apis.google.com https://accounts.google.com https://www.gstatic.com` and `frame-src 'self' https://accounts.google.com https://apis.google.com https://*.firebaseapp.com`.

### Live Verification
- Served production `apps/studio-web/dist/` with exact `/vercel.json` headers in headless Chromium:
  - `cspEqual: true` (root and `apps/studio-web` identical)
  - `cspViolations: 0`
  - `popupOpened: true` (`https://pxlbstudio.firebaseapp.com/__/auth/handler?...&scopes=profile,https://www.googleapis.com/auth/drive.file`)
- **External Domain Note (Non-repo configuration):** `identitytoolkit.googleapis.com/v1/projects/pxlbstudio/config` currently authorizes `localhost`, `pxlbstudio.firebaseapp.com`, `pxlbstudio.web.app`, and `studio.pxlb.fun`. Any Vercel preview (`*.vercel.app`) or AI Studio preview host requires adding that domain under Firebase Authentication → Settings → Authorized domains.

---

## 2. Environment Variables Audit (`NEXT_PUBLIC_` vs `VITE_`)

- **Confirmed Mechanism:** `apps/studio-web/vite.config.ts` line 8 configures `envPrefix: ['VITE_', 'NEXT_PUBLIC_']`.
- `apps/studio-web/src/editor/config/featureFlags.ts` reads `NEXT_PUBLIC_PXLB_3D_ENABLED` (covered by `featureFlags.test.ts` and `three-d-production-flag.spec.ts`), returning `false` in production when unset and `true` in development/test.
- **No Premature Flag Change:** `NEXT_PUBLIC_PXLB_3D_ENABLED` remains unset in `apps/studio-web/.env.production` during Phase 1 and will only be evaluated for production activation after all Phase 4 Six-Face 3D checks pass.
- All Firebase optional overrides (`VITE_FIREBASE_*`) and Community origin overrides (`VITE_COMMUNITY_ORIGIN`, `VITE_STUDIO_ORIGIN`) remain cleanly typed in `apps/studio-web/src/vite-env.d.ts` and documented in `.env.example` (with zero secrets).

---

## 3. CI/CD Hardening (`.github/workflows/check.yml` & `playwright.config.ts`)

### Issues Identified
- `.github/workflows/check.yml` ran `npm ci || npm install` (masking lockfile drift), skipped `npm run build:web` in unit checks, and ran `npx playwright install chrome` without `--with-deps`.
- `apps/studio-web/playwright.config.ts` forced `channel: 'chrome'` whenever container shell was absent, breaking bundled Playwright Chromium on CI runners.

### Fixes Applied
- `unit` job now runs strict `npm ci`, `npm run check` (`typecheck`, `guard:boundaries`, 83 Vitest files), and `npm run build:web`.
- `e2e` job runs `npm ci`, `npm run build:web` (ensuring `dist/` exists for PWA cold-start tests), `npx playwright install --with-deps chromium`, and executes E2E across `tileset-tilemap.spec.ts`, `volumetric-workflow.spec.ts`, `three-d-production-flag.spec.ts`, `storage-location.spec.ts`, `offline-pwa.spec.ts`, and `editor.spec.ts`.
- `playwright.config.ts` falls back to bundled Playwright Chromium with Linux sandbox flags whenever `process.env.CI` is set (unless `PLAYWRIGHT_CHANNEL=chrome` or container executable is present).
