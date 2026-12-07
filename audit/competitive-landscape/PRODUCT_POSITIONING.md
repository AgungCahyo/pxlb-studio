# Product positioning

**Audit date:** 7 December 2026  
**Decision this file recommends:** aim at position B, and refuse to use that name in public until Phase 1 and Phase 2 of the roadmap are true. Position A is a weaker business. Position C is a later product that this repository does not contain.

## The sentence under test

“Unified underneath, modular on the surface.”

**Verdict:** the sentence is the right architecture, and the repository has the right kind of underneath (`ProjectDocument` plus framework-free packages). It does not yet have the behavior the sentence describes.

Modular on the surface is already true. Classic 2D, Tileset, Tilemap, and 3D are separate views (`EditorModeSwitch.tsx`). The classic canvas is hidden rather than rewritten when a workspace opens. Face painting reuses the classic tools through a temporary surface document. That is the correct way to add a workspace.

Unified underneath is only half true. There is one saved type. There are two tile graphs, two 3D graphs (`volumetric` and `threeD`), a flipbook timeline that does not drive either workspace, and export dialects that are not the engines they are named after. A shared TypeScript interface with optional blobs is a place to put unification. It is not unification.

The rule that keeps the slogan honest:

- Workspaces may have their own tools and panels.
- They must read and write the same asset ids.
- A workspace that needs a private copy must say it is a snapshot, the way capture-from-2D already behaves, and must not be labeled as a live link.
- Export is a projection of those ids, not a fifth model.

## Three positions

### A. A more complete Aseprite alternative

**What it would mean:** beat or match Aseprite on frame animation, layers, indexed color, tilemap layers, slices, sprite-sheet JSON, CLI or batch export, and file fidelity, in the browser.

**What the repo already gives this position:** a large classic editor whose feature names track Pixquare, which itself tracks Aseprite. Palette, timeline, linked cels, onion skin, `.aseprite` layer and cel chunks, GIF, and sheet JSON exist.

**Why it is the wrong primary position:**

- Aseprite is the file format the rest of the market opens. Competing as “Aseprite, but more complete” requires winning on the format Aseprite defines. PXLB’s writer currently flattens groups and does not write slice or tileset chunks.
- LibreSprite already occupies “free and close enough” on desktop. Pixquare and Resprite already occupy “Aseprite-class tools on a tablet”.
- Completeness here is the 314-row tracker. That tracker is a parity list. Parity lists do not create a reason to switch.
- The browser is a real advantage Aseprite does not have, and it is not “more complete”. It is a different product.

**Keep from A:** file fidelity and the classic drawing loop. Those are credibility, not the identity.

### B. An all-in-one pixel art production studio

**What it would mean:** one project that can carry a sprite, its palette, a tileset referenced by a map, optional orthographic faces and a mesh, and a game-directed export, without a second app and without a surprise on reload.

**What the repo already gives this position:** the document slots, the classic editor, a tested tile workspace, a tested volumetric package, GLB export, and local persistence. The seams between those slots are the gap analysis, items 1 through 5.

**Why it is the realistic destination:**

- No reviewed competitor owns sprite plus live tiles plus a volume in one browser project. Each of those jobs has an owner. The combination does not.
- The six-face reconstructor is the only differentiator that is both implemented and unoccupied. It stays a differentiator only if classic 2D remains the place art is drawn and the volume is an explicit derivation.
- The cost is integration and honesty, which is expensive, and it is still cheaper than out-drawing Aseprite and out-rigging PixelOver.

**Why it is not credible this quarter:**

- Two tile systems.
- Export names that over-claim Godot and Unity.
- 3D hidden in production unless the flag is set.
- Autotile claimed in the user guide and absent in the code.
- Publish can upload onion skin from the classic composite.
- No CI was found that runs the browser tests those workspaces depend on.

Use B as the internal north star. Public language should stay narrower until the critical gaps are closed: “pixel editor with tiles and an optional volume in one local project”.

### C. A broader ecosystem of Studio, Community, and Marketplace

**What it would mean:** the editor is the creation client of a network where work is published, remixed, licensed, and sold.

**What the repo already gives this position:** a handoff client, theme zip import, and a landing page that distinguishes live community features from a future marketplace. Production community origin is `https://pxlb.fun`.

**Why it is not the current position:**

- The community server is not in this repository. Its auth, storage, and abuse controls were not audited.
- Publish sends a PNG and an optional GLB, not the editable project.
- Marketplace line items are roadmap copy in `landingLocalesCore.ts`. Building the store before the file is trustworthy sells covers, or it sells files that will not round-trip.
- Manabit’s cloud is the closest shipping analogue, and it is storage with a free-tier quota, not a marketplace. None of the twelve editors is a store. The market has not asked an editor to be one.

C is a coherent second product after B’s file is something a stranger can open. It is a distraction as the identity of this codebase.

## Trade-offs

| Choice | Gains | Costs |
| --- | --- | --- |
| Lead with A | Easy to explain. The classic editor is the largest body of code | Permanent comparison with Aseprite on Aseprite’s format. The 3D and tile work looks like bloat |
| Lead with B before the seams are closed | Aspirational demos | Every seam becomes a public bug. The user-guide autotile line is already that bug |
| Lead with B after Phase 1 and 2 | A reason to switch that is not “more brushes” | Says no to bones, nodes, and a store for a while. Some tracker rows stay unfinished on purpose |
| Lead with C | A story about community | Depends on another codebase and on trust the editor has not earned. Regression risk moves into accounts and payments |
| Turn 3D on in production now | The differentiator is visible | Support load for a 256-edge volume, two 3D control models, and a one-shot copy from 2D |
| Leave 3D off | Classic users are protected. The flag test already encodes this | The unoccupied market seat stays invisible. Marketing must not show it as a default |

## Who the position is for, and who it is not for

**For:** an indie or a hobby team that draws sprites and tiles in the browser, wants the project on one origin, and will accept PNG, GIF, a Tiled map, and an optional GLB.

**Not for, yet:** a studio standardizing on `.aseprite` tilemaps, a rigger who needs IK, a VFX artist who needs a node graph, a Pixel Composer user, or a creator who wants to sell packs inside the app.

**Not the migration target:** Pixquare’s entire gesture and Pencil surface. Those rows can stay where they are. They are not the reason to pick B.

## What “unified” must include, and what it must leave modular

| Shared underneath | Modular on the surface |
| --- | --- |
| Asset ids for cels, tileset definitions, and map cells | Toolbars and panels per workspace |
| One palette | Classic brush presets versus tile brush |
| One undo stack that records document commits, which the workspaces already do through `onCommitDocument` | Viewport and zoom state |
| One export manifest that lists what was projected | Per-format options |
| A sync state when a derived volume or a snapshot tileset is stale | The command that refreshes it |

| Must not be unified | Why |
| --- | --- |
| Classic pixel strokes and voxel edits in one gesture | Destroys the 2D editor |
| Onion skin and the exported frame | Already a bug |
| Community identity and the local file | Artists have to be able to draw signed out |
| A node graph and the layer stack | Different product |

## Recommendation

**Internal position: B. External claim, until Phase 2 acceptance criteria pass: a local-first browser pixel editor with workspaces, not yet a production studio.**

Position A is the quality bar for the classic view, not the company description. Position C waits until a project file is safe to hand to another person. The marketplace section on the landing page is already written at the right level of honesty. The user guide and the export labels are not.

## Assumptions

- The team will keep one web app rather than split out native shells. Nothing in the repo suggests a second client.
- “Resources” means the current SPA, its packages, and no community backend in-tree. If a larger team exists outside this repo, C becomes more plausible and this file should be revised with that team’s capacity. That capacity is not visible here.
