# Adventure Site — Progress

## Current Status: Planning Complete, Implementation Not Started

All design and engineering review work is done. The repo is initialized and ready for code.

## What Has Been Done

### Design Phase (/office-hours) — 2026-04-29

Ran a full office hours session to define the project:

- **Problem defined:** Doom-style web browser adventure. Walk a raycasted 3D space, encounter webpages as retro CRT text overlays. Entire world configurable via JSON.
- **Mode:** Builder (fun/learning project)
- **Aesthetic locked:** Canvas 2D raycasting, 320x200 intentionally low-res, Wolfenstein/Doom look. The retro aesthetic is the star.
- **Tech approach chosen:** Minimal purpose-built raycaster (~300 lines, DDA algorithm). Not a fork of an existing engine, not Three.js, not Phaser. Every line serves the project.
- **Config format designed:** JSON file with map (2D integer array), textures, sprites (with content/file/url sources), player start, and settings. Human-readable, hand-editable.
- **CORS strategy resolved:** Golden path is local files (`file`) and inline text (`content`). Remote `url` fetching is nice-to-have.
- **Cross-model second opinion obtained:** Independent Claude subagent proposed "seed URL" mode (V2 candidate) and identified the config format as the most interesting design element.
- **Design doc written and approved:** `~/.gstack/projects/adventure-site/maxrafferty-unknown-design-20260429-233510.md`. Passed 2 rounds of adversarial review, 7 issues found and fixed, quality score 8/10.

### Engineering Review (/plan-eng-review) — 2026-04-30

Full 4-section review of the design:

**Architecture (2 issues, resolved):**
1. ES modules (`type="module"`) chosen over script tags — clean imports, no globals
2. Sprite z-sorting via painter's algorithm (sort by distance each frame)

**Code Quality (1 issue, resolved):**
3. Input state flag — `overlayOpen` boolean disables WASD during reading

**Test Strategy (1 issue, resolved):**
4. Targeted tests for config.js only (config loader + content resolver) via `node --test`. Rendering bugs are visually obvious; config bugs are silent.

**Performance (0 issues):**
- 320x200 canvas with 320 rays/frame is trivially fast. Use `drawImage()` for textures, never `getImageData`.

**Outside Voice (Claude subagent, 3 tension points):**
5. Wall collision detection — added to plan. Grid-based check, ~5 lines.
6. Per-column z-buffer for sprite-wall clipping — added to plan. ~10 lines, standard technique.
7. Build order debate — user chose raycaster-first over vertical slice. Respected.
8. Magenta fallback textures for missing images — added to V1 scope. ~10 lines.

**Final status:** CLEARED. 8 issues found, all resolved. 0 unresolved decisions. 0 critical gaps.

## What Has NOT Been Done

- No code written yet (all files in PLAN.md are unimplemented)
- No git remote configured
- No textures or sprite art created
- No GitHub Pages deployment

## Artifacts

| Artifact | Location |
|----------|----------|
| Design doc (approved) | `~/.gstack/projects/adventure-site/maxrafferty-unknown-design-20260429-233510.md` |
| Test plan | `~/.gstack/projects/adventure-site/maxrafferty-unknown-eng-review-test-plan-20260430-000155.md` |
| Build plan | `PLAN.md` (this repo) |
| Progress log | `PROGRESS.md` (this repo) |

## Next Step

Phase 1: Scaffold — create index.html, module stubs, world.json, placeholder textures, and sprite icon.
