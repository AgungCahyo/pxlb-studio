# PXLB Landing Page — Art Direction Overhaul V2

**Creative Direction**: **Digital Craftsmanship** — independent pixel-craft studio & experimental editorial web architecture.

## 1. Visual Audit of V1 (`1440×900` & `390×844` Before Captures)

Inspected screenshots:
- `docs/implementations/screenshots/v2-before-desktop-1440x900.png`
- `docs/implementations/screenshots/v2-before-desktop-mid.png`
- `docs/implementations/screenshots/v2-before-desktop-lab.png`
- `docs/implementations/screenshots/v2-before-mobile-390x844.png`

Observed visual & architectural defects in V1:
1. **Hero Competing Focal Points & Dark SaaS Template**: Dark navy radial gradient + bottom-right floating tab inspector widget + background Three.js floating voxel islands + floating particle motes competed against the left editorial headline. Islands read more like generic toy blocks than authentic pixel craftsmanship.
2. **Syne Display Wrapping & Narrow Container Rhythm**: Narrow `1220px` framing left excessive dead margins while `Syne` display headings wrapped awkwardly (`Sculpt a / pixel / universe.`), compressing the hero layout.
3. **Repetitive SaaS Card Grids**: Both Vision (`3` boxed white cards) and Community (`3` boxed white cards + `6` theme boxes) relied on identical rounded cards, flattening visual pacing.
4. **Undersized Studio Showcase Media**: In `#studio-engine`, the Studio showcase cropped AI concept art into a small `270px` box instead of showing the real running PXLB Studio application canvas, timeline, color wheel, and split 2D+3D workspace.
5. **Uniform `4:3` Showcase Grid & Cyber Cube Artwork**: `#creative-showcase` placed 4 uniform `4:3` cards on dark indigo, including `cyber-atelier.jpg` (glowing floating cubes aesthetic), instead of mixed-aspect authentic pixel art in an editorial masonry gallery.

---

## 2. Asset Inventory & Triage

### Retain & Use
- **Genuine Studio Captures (captured live from `/new-file?width=24&height=24&name=Crimson%20Paladin&colorDepth=0`)**:
  - `/landing/studio-screen-canvas.png` — Live canvas, sliders, preview window, toolbar, and bottom dock.
  - `/landing/studio-screen-timeline.png` — Multi-frame Layers × Frames timeline with `F3/3` active.
  - `/landing/studio-screen-palette.png` — Floating Color Picker Wheel (`WHEEL` tab, HSV/RGB/Hex sliders, history).
  - `/landing/studio-screen-3d.png` — Live `2D+3D` split mode showing real extruded 3D mesh (`3196 tris`) alongside the 2D sprite canvas and 3D control dock.
- **Kept Handcrafted Pixel Artworks (`4:3`)**:
  - `/landing/character-sprites.jpg` — Flame cloak paladin & emerald slime sprite illustration.
  - `/landing/floating-isle.jpg` — Isometric tile-roofed sky island workshop.
  - `/landing/tileset-world.jpg` — Top-down modular dungeon brick & water pond scene.
- **New Mixed-Aspect Authentic 16-Bit Pixel Artworks**:
  - `/landing/gallery-tall-shrine.jpg` (`3:4`) — Cliffside lantern shrine tower.
  - `/landing/gallery-wide-harbor.jpg` (`16:9`) — Panoramic dusk coastal harbor.
  - `/landing/gallery-square-relic.jpg` (`1:1`) — Isometric antique brass compass & bonsai workbench study.

### Remove / Exclude
- **Drop `/landing/cyber-atelier.jpg`**: Removed from public gallery showcase due to dark neon glowing-cube motif conflicting with warm digital craftsmanship.
- **Exclude `docs/*.webp` (`expectation-interface.webp`, `symetrytool.webp`, `Reference-images.webp`)**: Annotated third-party reference captures; never shipped publicly.
- **Remove Hero Floating Islands & Dust Particles (`buildHeroUniverseScene`)**: Replaced by a single dominant hero artwork transitioning directly between crisp 2D sprite grid and sculpted volumetric 3D form on warm `#fffdf7` Paper.

---

## 3. Section-by-Section V2 Composition Plan

| Section | Action | V2 Composition & Rationale |
|---|---|---|
| Top Navigation (`pxlb-nav-wrap`) | **Rebuild** | Light Paper `#fffdf7` sticky bar with sharp `1px` Ink hairline rule, brand mark, 4 concise anchor links, and auth/dashboard trigger (`<= 58px` desktop height). |
| 1. Hero (`pxlb-hero`) | **Rebuild** | Full-width (`1400px`) Paper `#fffdf7` ground. Oversized `Bricolage Grotesque` headline + CTAs (`Start Creating`, `Explore Community`) on left; **one dominant interactive Three.js 2D-to-3D Crimson Paladin artwork** on right with stage mode toggles (`2D Sprite`, `Relief`, `Volumetric`) and subtle grounded plate shadow. Zero floating islands, zero motes, zero overlay box clutter. |
| 2. Editorial Manifesto (`#vision`) | **Rebuild** | Asymmetric 2-column spread on Paper `#fffdf7`: bold typographic claim on left + 3-row ruled hairline architectural index (`01 CRAFT`, `02 DIMENSION`, `03 COMMONS`) on right. Zero SaaS card boxes. |
| 3. Real Studio Showcase (`#studio-engine`) | **Rebuild** | Warm Sand `#f4efe4` full-bleed band highlighting **genuine running PXLB Studio screenshots** (`canvas`, `timeline`, `palette`, `2D+3D`) at large `16:10` viewport scale with sharp `#282b35` studio frame and clean side specification list. |
| 4. `2D → 3D` Darkroom Bench (`#two-d-meets-three-d`) | **Retain + Refine** | Deep Ink `#282b35` contrast stage featuring interactive Three.js transformation (`2D Grid`, `Extrude`, `Voxel Volume`, `Layer Stack`) across upgraded multi-layer pixel subjects (`Knight`, `Relic Gem`, `Sky Isle`) with wireframe pixel-grid guide + drag-to-orbit + reset. |
| 5. Community Gallery & Themes (`#community-ecosystem`) | **Rebuild** | Asymmetric mixed-aspect masonry gallery (`3:4`, `16:9`, `1:1`, `4:3`) with click-to-inspect lightbox (zoom toggle + interactive hex swatch copy + honest `pxlb.fun` studio specimen attribution — zero fake usernames/stats), followed by horizontal hairline strips for the 6 real Community Theme Packs. |
| 6. Formats & Ecosystem Ledger (`#marketplace-roadmap`) | **Refine** | Clean 2-column architectural specification sheet (`LIVE IN STUDIO` vs `PLANNED MARKETPLACE`) separated by `1px` Ink rules without boxed cards. |
| 7. Final CTA & Footer | **Retain + Harmonize** | Bold `#ff4f00` Flame Orange final action band flowing into preserved `PublicFooter` on `#282b35` Ink with 14-language selector & all 8 legal routes. |
