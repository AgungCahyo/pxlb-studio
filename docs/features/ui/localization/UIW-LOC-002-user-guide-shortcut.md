# UIW-LOC-002 — In-App PXLB Studio User Guide

## A. Overview
- **Feature ID**: `UIW-LOC-002`
- **Feature Name**: In-app User Guide shortcut & built-in documentation modal
- **System / Subsystem**: Workspace UI, Help & Documentation, Settings, Keyboard Shortcuts Reference
- **Purpose**: Provides a self-contained, built-in **PXLB Studio User Guide** (`UserGuideModal`) accessible directly from **Settings → Appearance → Interface & Comfort** and the **Keyboard Shortcuts Reference** (`?`), eliminating any external dependency on `docs.pixquare.art` while documenting verified PXLB Studio capabilities.
- **Historical Feature Spec Reference**: Originally modeled on help entry points in Settings; redesigned into a native in-app PXLB Studio guide during the Product Identity & Documentation Cleanup milestone.
- **Dependencies**: None

## B. Functionality
- **Settings Entry Block (`Settings → Appearance → Interface & Comfort`)**:
  - Displays a **User guide** block (`settings-user-guide-block`) with concise PXLB Studio summary copy, primary **Open User Guide** button (`settings-user-guide-link`), direct **Keyboard shortcuts** trigger (`settings-user-guide-shortcuts`), and 8 topic quick-jump buttons (`settings-user-guide-topic-{id}`) opening `UserGuideModal` directly to that topic on the same origin.
- **Built-in PXLB Studio User Guide Modal (`UserGuideModal` + `USER_GUIDE_TOPICS`)**:
  - Covers 8 verified PXLB Studio sections, each containing multiple deeply structured articles (`3–4` articles per topic, **26 articles total**) with **UI entry locations** (`location`), exhaustive capability specifications (`items`), step-by-step **real workflows** (`steps` `<ol>`), and practical **tips / caveats** (`tip`):
    1. **Tools** (`tools`): Left Slider Rail (`1–32px` size / Size Board / Bookmarks / `0–100%` opacity / Slider Quick Tool `>180 ms` momentary hold), 9 brush modes (`Square`, `Round`, `Dither` patterns, `Spray`, `Spray with Opacity`, `Jumble`, `Contour`, `Blur`, `Custom`), Lines/Curves/Poly-Lines/Shapes/Gradient Bucket, 5 Selections + 5 booleans + `Mod+T` Transform (`RotSprite`, Perspective) + Liquify, and `Additional tools` (`Project Properties`, `Resize Canvas`, `Guides & Grids`, `Color Adjust`/`Levels`/`Remap`, `Outline FX`, `Text Tool`, `Auto-AA`, `Post-Processing Stack`, `Modifiers`, `Symmetry`, `3×3 Tiled`, `Reference Board`, `Floating Preview`).
    2. **Gestures** (`gestures`): Multi-touch zoom/pan (`0.5×–24×`, Quick Pinch Fit, Rotation), Multi-finger Undo/Redo/Slide & Four-Finger No-UI, Stylus Pressure (`Size` + `Dithering Density`, `Linear`/`Soft`/`Firm`/`Custom Gamma 0.30–3.00`, Pencil Squeeze & Barrel Double-Tap), Gesture Pad, 6-slot Handy Joystick, and Left-Hand Mode.
    3. **Timeline & Layers** (`timeline`): 5 Layer Types (`Regular`, `Group`, `Reference`, `Tilemap`, `Magic` with Frame 1 source art & 7 easings), 16 Blend Modes, Cropping/Clipping/Layer FX, Frames & Ping-Pong/Forward/Reverse Tags, Cel Linking & Per-Cel Custom Z-Index, Onion Skinning popover, and full Tilemap/Tileset Studio (`.pxts`, deduplication, random multi-tile brush).
    4. **Palettes** (`palette`): `Indexed8` (255 colors + live global recolor) vs `RGBA8`, Color Pickers + Swatch Drag-to-Fill + `Off/Lighten/Darken` Shading Ramps + Gradient Generator, Packed vs Anywhere layout, Lospec slug fetch, `.hex`/`.gpl`/`.pal`/image extraction, 8-attribute Sort, and Reduction.
    5. **Export & Files** (`export`): Still/Indexed `PLTE PNG`/BMP/JPEG (`1×–16×`), Sprite Sheets (`PXLB`/`Aseprite`/`Unity`/`Godot` JSON + Import Slicer `4–256px`), Animations (`GIF`/`APNG`/`MOV` `1×–8×`), Timelapse (`.pxtl` 24fps), `.pxlb.json`/`.px`/`.aseprite`/`.psd` interop, Gallery Folders/Stats/Trash, Auto-Backup, and Google Drive sync.
    6. **Themes** (`themes`): Presets + live 12-token editor, Custom PNG Icon Packs & `.ttf` Fonts (`Custom/font` + legacy `Pixquare/themes/Custom/`), Community Themes (`Apply` Full vs `Colors only`, local `.zip` import), and Theme Contribution packager (`<= 8 MiB` preflight, `<id>-theme.zip`, `theme.json`, `support@pxlb.fun`, `https://pxlb.fun`).
    7. **Keyboard Shortcuts** (`shortcuts`): Accurate default tool/edit/brush/view keys (`Space` temporary Hand pan, `P` Play/Pause toggle, `,`/`.` frame step, `[`/`]` size, `Q` Quick Menu, `Tab` No-UI, `Mod+T` Transform, `?` cheatsheet), Layers & Timeline chords, and interactive conflict-resolving rebinding across 30 actions in `Settings → Shortcuts`.
    8. **2D & 3D Workflows** (`workflows3d`): Dynamic `NEXT_PUBLIC_PXLB_3D_ENABLED` status banner (`user-guide-3d-status`), `2D`/`Split`/`3D` view profiles, Object Workflow (`Extruded`/`Inflate`/`Lathe`/`Voxels`/`Layered`, 4 finishes, Multi-Level Bevel `Single`/`Double`/`Triple`/`Custom` + Custom Bezier Curve + Layer 3D Roles), and Volumetric Character Reconstruction (`Toy Rounded`/`Toy Block`/`Voxel Hero`, Spatial Base Background Exclusion, Part Inspector, `.glb` & Animated `.glb` Export).
- **In-Topic Section Jump Strip, Article-Level Live Search & Two-Way Shortcuts Cross-Link**:
  - When browsing a topic, an in-topic quick-jump strip (`user-guide-toc-{topicId}`) scrolls directly to any section (`user-guide-toc-btn-{topicId}-{idx}`).
  - Live search input (`user-guide-search`) filters across localized topic titles, summaries, and article locations, bodies, bullets, workflow steps, and tips (`filterUserGuideTopics` + `articleMatchesUserGuideQuery`), narrowing matching topics to matching articles with a clear button (`user-guide-search-clear`) and localized empty state (`user-guide-empty`).
  - Bidirectional navigation with `KeyboardShortcutsModal`: clicking **Keyboard shortcuts** inside the User Guide (`user-guide-open-shortcuts` or `user-guide-section-shortcuts-btn`) opens `KeyboardShortcutsModal`, and clicking **User guide** (`shortcuts-ref-user-guide`) inside `KeyboardShortcutsModal` opens `UserGuideModal` at the `shortcuts` section.
- **Global Settings Search, 14-Language Localization & Mobile Touch Targets**:
  - Indexed in `SettingsModal` Global Settings Search under `appearance-comfort`.
  - All `settings.userGuide.*` and `userGuide.*` chrome keys (33 keys total, including `userGuide.article.{where,workflow,tip,sectionsAria}`) AND all 26 User Guide article payloads (`heading`, `location`, `body`, `items`, `steps`, `tip`) are natively localized across all 14 supported studio languages (`en`, `de`, `es`, `fr`, `id`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `th`, `zh-Hans`, `zh-Hant`) via `locales/userGuide/` and `useStudioLocale()` with strict `{query}` placeholder parity and localized search matching.
  - Responsive `@media (max-width: 620px), (pointer: coarse)` CSS collapses the sidebar into a wrap-row and enforces `>= 44px` minimum touch target heights on all buttons, close icon button (`.user-guide-modal-header .mini-button:has(> .icon:only-child)`), toolbar actions, in-topic TOC pills (`.user-guide-toc-btn`), and nav pills with zero horizontal overflow.

## C. User Workflow
1. Open **Settings → Appearance** and scroll to **Interface & Comfort** (or type `"User guide"` into **Search all settings...**), or press `?` and click **User guide** in the Keyboard Shortcuts modal.
2. Click **Open User Guide** or any quick-jump topic pill (**Tools**, **Gestures**, **Timeline & Layers**, **Palettes**, **Export & Files**, **Themes**, **Keyboard Shortcuts**, **2D & 3D Workflows**) to open `UserGuideModal` within PXLB Studio.
3. Switch sections via the sidebar, jump between articles inside a topic using the section jump strip, follow numbered **Workflow** guides, or search any tool/command across all topics.

## D. Technical Implementation
- `apps/studio-web/src/editor/config/userGuide.ts` — Defines `UserGuideTopic`, `getUserGuideTopics(locale)`, `USER_GUIDE_TOPICS`, `isValidUserGuideTopicId`, `resolveUserGuideTopic(..., locale)`, `articleMatchesUserGuideQuery`, `filterUserGuideTopics(..., locale)`, and `getUserGuideThreeDStatus`.
- `apps/studio-web/src/editor/locales/userGuide/{types,index,en,nl,fr,de,id,it,ja,ko,pl,pt,zhHans,es,th,zhHant}.ts` — Complete synchronous 14-locale dictionary mapping every `StudioLocale` to all 8 topics / 26 detailed articles (`USER_GUIDE_CONTENT_BY_LOCALE`).
- `apps/studio-web/src/editor/components/UserGuideModal.tsx` — Self-contained in-app documentation modal rendered via `StudioModal` using `useStudioLocale()` for live language switching across sidebar, active topics, quick-jump strip, workflows, tips, and search results.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — Renders `settings-user-guide-block` as native buttons triggering `onOpenUserGuide(topic)` and indexes search keywords under `appearance-comfort`.
- `apps/studio-web/src/editor/components/KeyboardShortcutsModal.tsx` — Converts `shortcuts-ref-user-guide` to a button calling `onOpenUserGuide`.
- `apps/studio-web/src/App.tsx` — Manages `userGuideOpen` and `userGuideTopic` state and connects `SettingsModal`, `KeyboardShortcutsModal`, and `UserGuideModal`.
- `apps/studio-web/src/styles.css` — Styles `.user-guide-*` modal layout, `.user-guide-article-toc`, `.user-guide-article-location`, `.user-guide-workflow`, `.user-guide-tip`, code block, and mobile `>= 44px` touch targets.
- `apps/studio-web/src/editor/locales/deltaKeys.ts` & all 13 `delta*.ts` files — Localized `settings.userGuide.*` and `userGuide.*` chrome keys (including `userGuide.article.*`) across all 14 locales.

## E. Testing & Verification Results
- **Unit Tests (`apps/studio-web/src/editor/config/userGuide.test.ts` & `locale.test.ts`)**:
  - `userGuide.test.ts` (6 tests): validates all 14 localized datasets (8 topics / 26 articles each with `location`, `items`, `steps`, and `tip`, zero English fallback headings/bodies in non-English locales), code-verified binding & range accuracy (`1–32px` brush slider rail, `P` play/pause vs `Space` pan), localized search filtering across all 14 languages, `getUserGuideThreeDStatus(true/false)`, and zero Pixquare leaks across all 14 datasets, `catalog.json`, and branding keys.
  - `locale.test.ts`: confirms key and `{placeholder}` parity across all 14 languages.
- **Full Check (`npm run check`)**: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, 65 Vitest files / 461 tests passed).
- **Production Build (`npm run build`)**: **PASS** (`vite build` + `vercel-output.mjs` succeeded cleanly).
- **Playwright E2E (`apps/studio-web/e2e/user-guide.spec.ts` + core regression specs)**: **PASS** (`9/9` passed across `user-guide.spec.ts`, `community-themes.spec.ts`, `language.spec.ts`, `ia-consolidation.spec.ts`) verifying deep workflow blocks, in-topic TOC jumps, article search filtering, bidirectional Shortcuts cross-linking, full Japanese (`ja`) & Indonesian (`id`) article/workflow/search translation, and `390×844` mobile zero-overflow + `>= 44px` touch target height.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: None; documentation lives offline inside the PXLB Studio web bundle and evolves alongside studio releases.
