# UIW-LAY-010 — Layer-Only Panel Mode

## A. Overview
- **Feature ID**: `UIW-LAY-010`
- **Feature Name**: Layer-only panel mode
- **System / Subsystem**: `UI & Workspace` / `Workspace Layout` (`UIW-LAY`)
- **Purpose**: Provides a Procreate-style side-docked Layers panel mode for static illustration workflows that hides animation frames, playback controls, and cel columns while rendering larger live pixel thumbnails and layer metadata per row.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/settings/general.md` (§5.1 Layer-only panel)

## B. Functionality
- **Settings Toggle (`SettingsModal.tsx`)**:
  - Adds **Layer-only panel (hide frames, large thumbnails)** (`data-testid="settings-layer-only-panel"`) under **Settings → General**, immediately below **Layer panel position**.
- **Workspace Preference & Automatic Side-Dock Placement (`workspaceDefaults.ts`, `App.tsx`)**:
  - Defaults `layerOnlyPanel` to `false` in `DEFAULT_PREFS` and validates boolean inputs via `normalizeLayerOnlyPanel` and `normalizeWorkspacePrefs`.
  - Resolves panel placement via `resolveEffectiveLayerDockPosition(prefs)`:
    - When `layerOnlyPanel` is `false`, returns the stored `layerPanelPosition` (`'bottom' | 'left' | 'right'`).
    - When `layerOnlyPanel` is `true` and `layerPanelPosition` is `'bottom'`, automatically docks to `'right'` (or `'left'` when `leftHanded` is `true`) without overwriting the stored `layerPanelPosition`, so disabling Layer-only mode restores the prior Bottom dock.
    - When `layerOnlyPanel` is `true` and the artist explicitly selected `'left'` or `'right'`, honors that side edge.
  - **Reset workspace layout** under **Settings → Canvas** resets `layerOnlyPanel: false` alongside `layerPanelPosition: 'bottom'`.
- **Streamlined Layer-Only Panel UI (`TimelinePanel.tsx`, `styles.css`)**:
  - Sets `data-layer-only="true"` and `.layer-only` on `.layers-panel` (plus `.layer-only-mode` on `.workspace`), changes the dock header title to **`Layers`**, and hides the frame subcount (`F#/#`), `.frames-bar` playback/frame transport controls, `.frames-column` timeline grid, `layer-autolink-btn`, and frame/cel context popovers.
  - Renders `LayerThumbnail` (`38×38` checkerboard-backed wrapper on desktop/tablet, `32×32` at `<= 620px`, with pixelated `36px` scaled `<canvas data-testid="layer-thumb-${visualIndex}">`) using `renderLayerThumbnailRgba(documentModel, layerId, activeFrameId)`.
  - Renders per-layer status summary (`data-testid="layer-only-meta-${visualIndex}"`) showing `{blend} · {opacity}%` plus `· α` (alpha lock) and `· FX` (active layer effects) when applicable.
  - Single-column full-height matrix CSS (`.layers-panel.layer-only .timeline-matrix { grid-template-columns: 1fr }`) with mobile override `grid-template-rows: minmax(0, 1fr)` ensures no phantom empty frame row or viewport overflow across desktop (`1280×800`), tablet (`768×1024`), and mobile (`375×667`).
- **Live Per-Layer Thumbnail Renderer (`model.ts`)**:
  - Exports `renderLayerThumbnailRgba(document, layerId, frameId)` rendering leaf layers (raster, tilemap, magic, reference) at full visibility (`visible: true`, `opacity: 100`, `blend: 'normal'`) so hidden or low-opacity layers remain clearly identifiable in their thumbnails, and compositing group layers from their child stack via `compositeSiblingListInto`.

## C. User Workflow
1. Open **Settings** from the top-left HUD and switch to the **General** tab.
2. Enable **Layer-only panel (hide frames, large thumbnails)**.
3. Close Settings — if docked Bottom, the panel automatically moves to the Right edge (or Left edge in Left-Hand Mode), hides frame transport and timeline columns, shows the **`Layers`** header, and renders crisp checkerboard-backed pixel thumbnails alongside blend/opacity metadata for every layer.
4. Optionally switch **Layer panel position** between **Left** and **Right** while keeping Layer-only mode active; drag or double-click `dock-width-handle` to resize width.
5. Reload the studio to confirm persistence in `localStorage`, uncheck **Layer-only panel** to restore the previous Bottom timeline dock, or click **Reset workspace layout** under **Settings → Canvas**.

## D. Technical Implementation
- **Per-Layer Thumbnail Compositor (`apps/studio-web/src/editor/model.ts:1538-1569`)**:
  - `renderLayerThumbnailRgba(document, layerId, frameId)` isolates single leaf buffers at full visibility/opacity/normal blend or composites group children cleanly without bleeding other layers.
- **Preferences & Placement Helper (`apps/studio-web/src/editor/config/workspaceDefaults.ts:153-185`)**:
  - `normalizeLayerOnlyPanel`, `resolveEffectiveLayerDockPosition`, `normalizeWorkspacePrefs`, and `DEFAULT_PREFS.layerOnlyPanel = false`.
- **Settings Control (`apps/studio-web/src/editor/components/SettingsModal.tsx:18,181-189`)**:
  - `WorkspacePreferences.layerOnlyPanel` and `<input type="checkbox" data-testid="settings-layer-only-panel" />`.
- **Panel Rendering (`apps/studio-web/src/editor/components/TimelinePanel.tsx:211-265,1079-1883`)**:
  - `LayerThumbnail` with module-level reusable offscreen source canvas (`imageSmoothingEnabled = false`), `layerOnly` prop, conditional hiding of frame/cel chrome, and `.layer-only-row` thumbnail + metadata rendering.
- **Workspace Integration (`apps/studio-web/src/App.tsx:687,700-701,798,939`)**:
  - Computes `effectiveLayerDockPosition`, passes `layerOnly={ws.prefs.layerOnlyPanel}` to `<TimelinePanel>`, applies `.layer-only-mode` on `.workspace`, and resets `layerOnlyPanel: false` in `onResetLayout`.
- **Responsive Styling (`apps/studio-web/src/styles.css:1503-1565,2828-2830,3032-3055`)**:
  - `.layers-panel.layer-only` checkerboard wrappers (including `.theme-pixquare-classic`), hidden-layer dimming, single-column layout, and `<= 820px` / `<= 620px` overrides.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave1.test.ts:180-235`)**:
  - `Workspace Layer-only panel mode preferences (UIW-LAY-010)`: verifies `DEFAULT_PREFS.layerOnlyPanel === false`, `normalizeLayerOnlyPanel`, `normalizeWorkspacePrefs` invalid-input fallback, and `resolveEffectiveLayerDockPosition` for `layerOnlyPanel` ON/OFF, Left-Hand Mode, and explicit Left/Right dock selections.
- **Unit Tests (`apps/studio-web/src/editor/model.test.ts:1618-1650`)**:
  - `renders per-layer and group preview thumbnails at full visibility for Layer-only mode (UIW-LAY-010)`: verifies `renderLayerThumbnailRgba` renders painted pixels on hidden/dimmed raster layers at full visibility, keeps base paper solid without upper-layer bleed, composites group thumbnails, and returns an empty buffer for missing layer IDs.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1227-1340`)**:
  - `UIW-LAY-010: layer-only panel mode hides frames, renders large live layer thumbnails on side dock, and persists`: verifies baseline frame tabs/cel grid visibility, toggling Layer-only mode ON while docked Bottom (auto-docking to `right`, title `Layers`, zero frame/cel/playback buttons), live thumbnail pixel verification across painted (`layer-thumb-0`), empty (`layer-thumb-1`), and base paper (`layer-thumb-2`) layers + metadata text, switching explicitly to `left`, `page.reload()` persistence, tablet (`768×1024`) & mobile (`375×667`) non-overflow and non-overlap geometry, and `Reset workspace layout` restoration to `bottom` timeline mode.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 237 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly in `619ms`).
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**39 passed (2.0m)**, including `UIW-LAY-010` (`5.8s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — Procreate-style Layer-only panel mode in Settings → General, automatic side-docking with preserved bottom preference & Left-Hand Mode compatibility, hidden animation frame/cel/transport UI, live pixelated checkerboard-backed layer & group thumbnails with metadata, responsive tablet/mobile geometry, `localStorage` persistence & reset support, unit + Playwright E2E verification, and complete feature documentation.
