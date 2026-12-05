# PXLB Immersive Landing Page Redesign — Visual & Technical Plan

**Date:** 2026-12-05  
**Scope:** Public PXLB Studio Homepage (`/`) — `StudioLandingPage` and supporting modular Three.js & editorial landing components under `apps/studio-web/src/editor/components/pages/`.  
**Explicit Non-Scope:** Studio internal editor workspace, `.px` / `.pxlb.json` document engine, core packages (`@pxlb/document`, `@pxlb/engine`), auth protocols, and legal document routes (`/about`, `/privacy`, `/terms`, `/cookies`, `/community-guidelines`, `/copyright`, `/data-deletion`, `/contact`) remain untouched in behavior.

---

## 1. Repository Inspection Summary

- **Routing & Entry (`apps/studio-web/src/App.tsx`, `routing.ts`)**: SPA routes `/` (`landing`), `/dashboard` and `/projects` (`dashboard`), `/new` (`new-project`), `/editor` (`editor`), and 8 public legal routes. `App.tsx` passes `locale`, `uiLanguage`, `onChangeLanguage`, `communitySession`, `communityHomeUrl`, `communityLoginUrl`, `communityReturnUrl`, `communityReauthRequired`, `communityReauthUrl`, `onLogoutCommunity`, `onStartCreating`, and `savedProjectCount` to `StudioLandingPage`.
- **Rendering & 3D Stack**: React 19 + Vite 8 + native `three@^0.187.0` (`@types/three`). No React Three Fiber or Tailwind CSS is installed; styling is authored in `apps/studio-web/src/styles.css`.
- **Real Implemented Studio Capabilities**:
  - **2D Pixel & Sprite Studio**: Indexed8 & RGBA8 canvases (device-adaptive up to 3000×3000), layer groups, alpha-lock, clipping/cropping masks, non-destructive Layer FX (outline, AA, color/pattern overlay), frame-by-frame animation timeline with tags & onion skin, Magic procedural layers, integrated Tilemap & Tileset studio (`.pxts`), symmetry guides, 9 brush modes, RotSprite/perspective transforms, post-processing filters (CRT, Bloom, Vignette, Round Pixel).
  - **2D-to-3D Volumetric Pipeline** (gated by `NEXT_PUBLIC_PXLB_3D_ENABLED` via `isThreeDEnabled()`): Extrude, Inflate, Lathe, Voxel, and Character Reconstruction generators, multi-level bevels, material finishes, dual-side texture projection, and animated `.glb` export.
  - **Storage & Interoperability**: Local-first IndexedDB (`pxlb-studio-db`), optional user-initiated Google Drive sync (`drive.file`), exports for PNG, GIF, APNG, MOV, sprite sheets + JSON, `.px`, `.pxlb.json`, `.aseprite`, `.psd`, `.pxtl`, `.glb`.
  - **Community Integration**: Real `pxlb.fun` single-use nonce session handoff (`#pxlb_nonce=...`), flattened PNG cover publishing (keeping editable layers private on device/Drive), challenge/group/remix launch contexts, and 6 installable Community Theme Packs in `/public/community-themes/`.
- **Marketplace Reality Check**: Dedicated PXLB Marketplace browsing/purchasing is **not yet live**; the ecosystem currently offers built-in Community Theme Packs and portable creative formats (`.pxts`, `.pxbr`, `.pxpc`, `.px`, `.glb`). The landing page will present Marketplace clearly as the upcoming creative asset layer built on those formats, without fabricated listings, prices, or live counts.

---

## 2. Creative Direction: "PXLB — A Creative Pixel Universe"

### Visual Identity & Palette
- **Primary Brand Tokens**:
  - **Flame Orange**: `#ff4f00` (primary CTAs, active voxel accents, energy focal points)
  - **Warm Paper**: `#fffdf7` (editorial daylight sections, crisp reading contrast)
  - **Deep Ink**: `#282b35` (editorial ink, dark structural bands, typography contrast)
  - **Supporting Pixel Accents**: `#3b82f6` (sky voxel cobalt), `#10b981` (emerald flora), `#f59e0b` (amber highlights), `#fb7185` (coral sprite detail), `#161820` (deep cosmos slate for Hero WebGL stage).
- **Typography**:
  - **Display / Editorial Headline**: `"Syne", "Plus Jakarta Sans", sans-serif` (distinctive geometric creative-tech display character)
  - **Body & UI**: `"Plus Jakarta Sans", "DM Sans", system-ui, sans-serif`
  - **Technical / Pixel Coordinates**: `"JetBrains Mono", ui-monospace, monospace`
  - Loaded cleanly via Google Fonts link in `index.html` with graceful system fallback so offline/local runs never stall.
- **Section Background Rhythm**:
  1. **Top Navigation Bar** — Dark Ink `#191c24` compact 3-zone sticky bar (Brand wordmark · 4 section/ecosystem links · Primary Auth/Studio CTA).
  2. **Hero ("A Creative Pixel Universe")** — Deep Space Ink (`#141720` → `#1e222e`) full-bleed interactive Three.js WebGL diorama with crisp editorial headline, immediate explanation of PXLB, interactive diorama theme/focus switcher, and primary CTAs (`landing-start-creating`, `landing-explore-community`).
  3. **Introduction (The PXLB Vision)** — Warm Paper (`#fffdf7`) high-contrast editorial manifesto pairing bold display type with a clean crisp pixel-grid blueprint diagram.
  4. **Studio (The Creation Engine)** — Soft Sand/Tint (`#f4efe4`) interactive multi-tab workspace showcase highlighting real PXLB Studio tools (Canvas & Layers, Animation & Magic, Tilesets, Multi-Format Export) paired with generated pixel-art artwork visuals.
  5. **2D Meets 3D (Interactive Depth Lab)** — Deep Ink (`#282b35`) split interactive showcase featuring a lazy-loaded interactive Three.js 2D-to-3D voxel/extrude/character sculpture switcher (toggleable between flat 2D sprite grid & volumetric 3D modes, gated cleanly with `isThreeDEnabled()` context note).
  6. **Community (Create & Share on pxlb.fun)** — Crisp Paper (`#fffdf7`) showcase of real community workflows (cover-only publishing with private layers, challenges, remixes, and the 6 real Community Theme Packs fetched/rendered directly from PXLB palette specs).
  7. **Marketplace (Ecosystem Vision & Portable Formats)** — Warm Accent Wash (`#fff3ec` / `#282b35` border framing) distinguishing **Live Today** (portable `.px`, `.pxts`, `.pxbr`, `.pxpc`, `.glb` asset bundles & Community Theme Packs) from **Upcoming Marketplace** (artist-run packs for sprites, palettes, tilesets, brushes, and 3D voxel kits).
  8. **Community Artwork Showcase** — Deep Ink (`#1c1f28`) gallery presenting featured pixel-art showcase pieces created for PXLB's visual universe alongside live interactive theme palette inspection (strictly honest labeling, zero fabricated creator metrics).
  9. **Final CTA & Footer** — Flame Orange (`#ff4f00`) high-impact closing call-to-action band flowing into the Ink (`#181b22`) `PublicFooter` with all legal links and the 14-language selector (`portal-language-select`).

---

## 3. Three.js Interactive Architecture

### A. Hero Scene (`LandingUniverseCanvas.tsx`)
- **Scene Graph**:
  - Three modular procedural voxel islands built cleanly via `THREE.InstancedMesh` (single draw call per island cluster, zero z-fighting, `BoxGeometry` with per-instance sRGB pixel colors) representing:
    1. **Center Floating Citadel Island**: Tiered grass/terracotta voxel island topped with an orange/ink PXLB voxel character mascot, floating pixel crystal, and miniature studio monolith.
    2. **Orbiting Sprite Isle (Left)**: Layered pixel palette blocks & floating pixel paintbrush/tree diorama.
    3. **Orbiting Relic Isle (Right)**: Golden voxel coin, potion flask, and stepped isometric temple cubes.
  - **Ambient Star/Voxel Dust Field**: Subtle low-poly `InstancedMesh` pixel motes drifting gently at varied depths.
- **Lighting & Materials**:
  - `THREE.ACESFilmicToneMapping`, `exposure = 1.08`, `SRGBColorSpace`.
  - Procedural `RoomEnvironment` IBL via `PMREMGenerator` at `scene.environmentIntensity = 0.72` + 3-point rig (warm `#fff1db` key light with soft shadow map, cool `#8fb6ff` fill light, `#ff6b2b` warm orange rim accent).
  - `MeshStandardMaterial` tuned per material group (matte terracotta/grass vs satin voxel glaze vs emissive crystal core).
- **Interactivity & Scroll Choreography**:
  - Smooth pointer parallax nudging camera orbit around the diorama without fighting scroll.
  - Raycaster hover/click on the 3 hero diorama foci ("Voxel Character", "Palette Isle", "Isometric Relic") smoothly eases camera focus and updates a crisp DOM caption overlay.
  - Scroll progress (`IntersectionObserver` + throttled scroll listener) gently tilts & zooms the diorama as the user scrolls past the Hero, pausing updates completely when offscreen.
- **Performance, Mobile & Accessibility**:
  - Respects `window.matchMedia('(prefers-reduced-motion: reduce)')` — renders a composed static hero frame with zero idle animation loop.
  - Mobile (`< 768px` or coarse pointer): caps `pixelRatio` to `Math.min(dpr, 1.5)`, reduces ambient particle instances by 65%, disables shadows on software/mobile WebGL, and uses clean low-cost idle framing.
  - Software WebGL (`SwiftShader`/`llvmpipe`) guard paces renders safely (`>= 32ms`).
  - `webglcontextlost` / `webglcontextrestored` handling + graceful high-craft SVG/CSS layered fallback card when WebGL is unavailable.
  - Proper `.dispose()` cleanup of all geometries, materials, PMREM targets, and renderer on unmount.

### B. Lazy-Loaded "2D Meets 3D" Interactive Lab (`Landing2D3DShowcase.tsx`)
- Uses `IntersectionObserver` (`rootMargin: 240px`) so WebGL context 2 only initializes when scrolled near (and stays lightweight, pausing RAF whenever outside viewport).
- Interactive mode selector:
  - **2D Pixel Grid** (flat single-slice view)
  - **Extrude Depth** (stepped crisp pixel-extrusion layers)
  - **Voxel Volume** (layered volumetric diorama character/prop assembly)
  - **3D Layer Stack** (exploded Z-separation showing Foreground / Body / Backdrop layer roles)
- Users can toggle **Sprite Subject** (Hero Knight, Arcade Gem, Sky Island) and drag/rotate to inspect depth directly on desktop & touch, with an accessible keyboard-selectable mode tablist and SVG fallback if WebGL is unsupported.

---

## 4. Compatibility, Localization & Testing Plan

- **Preserved Contracts**:
  - Keep all `StudioLandingPageProps`, auth buttons (`landing-auth-user`, `landing-signin`, `landing-logout`, `landing-open-dashboard`, `landing-return-community`, `landing-reauth`), primary CTAs (`landing-start-creating`, `landing-explore-community`), and `PublicFooter` (`public-footer`, `portal-language-select`, `footer-link-*`).
  - Keep existing English/Japanese/Indonesian values of `landing.startCreating` (`Start Creating` / `制作を始める` / `Mulai Berkarya`) unchanged so `e2e/language.spec.ts` passes without breaking existing localization expectations.
  - Add new `landing.*` message keys in `portalKeys.ts` and all 14 `portal*.ts` locale files so `locale.test.ts` (all 14 catalogs + placeholder parity) passes 100%.
- **Responsive & Accessibility Verification**:
  - Desktop (`1440×900` & `1280×800`), Tablet (`768×1024`), Mobile (`390×844`): zero horizontal overflow, `>= 44px` mobile touch targets, clear keyboard `:focus-visible` outlines, semantic landmarks (`<header>`, `<main>`, `<section>`, `<footer>`).
  - Run `npm run check`, `npm run build`, `compile_applet`, `lint_applet`, and Playwright E2E (`language.spec.ts`, `production-workflow.spec.ts`, `deep-link.spec.ts`, plus a dedicated landing redesign E2E test verifying Three.js hero render/fallback, 2D-3D interaction, reduced-motion, and mobile layout).
