# Adventure Site — Progress

## Current Status: Phase 8 Polish Implemented

All design and engineering review work is done. The raycaster, sprite rendering, CRT overlay, config loader validation, config tests, minimap, and polish pass are in place.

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

### Phase 1 Scaffold — 2026-04-30

Created the first implementation files:

- `index.html` with a 320x200 pixelated canvas and ES module entry point
- `engine.js`, `overlay.js`, and `config.js` placeholder module exports
- `world.json` with an 8x7 map, two textures, four sprites, player start, and settings
- `textures/brick.png` and `textures/stone.png` placeholder 64x64 PNG wall textures
- `sprites/webpage.png` placeholder 64x64 PNG webpage icon
- `pages/welcome.html` local content page for the Welcome sprite

### Phase 2 Raycaster Engine — 2026-04-30

Implemented the core `engine.js` renderer:

- Canvas setup from config render dimensions
- Player position, direction vector, and camera plane
- WASD movement, arrow-key look, pointer-lock mouse look
- Axis-separated wall collision for sliding along walls
- DDA raycasting over the configured map
- Per-column textured wall strips using `drawImage()`
- Per-column z-buffer for later sprite clipping
- Texture loading with 64x64 magenta fallback textures
- Solid sky/floor pass and requestAnimationFrame game loop

### Phase 3 Sprite Rendering — 2026-04-30

Implemented sprite rendering in `engine.js`:

- Sprite config loading with default `sprites/webpage.png` icons
- Shared image loading and magenta fallback handling for sprite icons
- Camera-space sprite transform and distance sorting
- Billboard projection with per-column z-buffer clipping behind walls
- Nearest-sprite proximity detection using `settings.interactDistance`
- Canvas interaction prompt for nearby sprites
- Debounced E-key handler wired to `openOverlay(nearbySprite)`

### Phase 4 CRT Overlay — 2026-04-30

Implemented the reading overlay in `overlay.js`:

- Lazy-created full-screen DOM overlay with dialog semantics
- CRT styling with green monospace text, glow, dark screen, rounded screen edge, and scanlines
- `openOverlay(sprite)` sets overlay state, exits pointer lock, resolves sprite content, and focuses the scrollable text area
- `closeOverlay()` hides and clears the overlay
- Escape key closes the overlay and engine movement pauses while it is open
- Local and remote HTML content now resolves to readable text via `DOMParser`

### Phase 5 Config Loader — 2026-04-30

Implemented config loading and validation in `config.js`:

- Fetch and JSON parse errors include the config path and underlying failure
- Required `map` and `player` fields are validated before engine startup
- Map validation enforces non-empty rectangular rows and integer cells >= 0
- Open border cells log a warning because rays can escape the intended world
- Player start must be numeric and inside an empty map cell
- Optional `textures`, `sprites`, and `settings` are normalized with defaults
- Sprite positions are validated and labels get a fallback
- `resolveContent()` preserves content/file/url priority, extracts HTML text, and returns readable error strings instead of throwing

### Phase 6 Config Tests — 2026-04-30

Added `config.test.js` with Node built-in test coverage:

- Valid full config loading
- Optional field defaults
- Missing required map failure
- Non-rectangular map failure
- Inline content priority
- Local file content fetch and text extraction
- Remote URL content fetch and text extraction
- Content-over-URL resolution order
- Fetch failure returning an error string instead of throwing

### Phase 7 Minimap — 2026-04-30

Added the optional minimap in `engine.js`:

- Top-left scaled 2D map overlay
- Wall and empty-cell rendering
- Sprite position dots
- Player position marker and direction line

### Phase 8 Polish — 2026-04-30

Implemented polish items:

- Retro-styled bordered interaction prompt
- Initial `LOADING...` canvas splash before image assets finish
- Desktop keyboard gate for coarse-pointer touch devices
- Toggleable FPS counter with the F key
- CRT overlay scanline motion and screen vignette tuning
- Six configured page sprites in `world.json`
- Added `pages/design-brief.html` and `pages/build-log.html`
- Refreshed brick, stone, and webpage placeholder pixel art

### NPC Config Type — 2026-04-30

Added first-class NPC config support:

- `world.json` now supports `npcTypes` plus an `npcs` array alongside readable page `sprites`
- Config validation normalizes NPC names/icons/phrases and validates NPC coordinates and path points
- Instance NPC phrases are appended to base type phrases
- NPCs randomly wander by default, or cycle through an instance `path` override
- Engine renders NPCs as billboards with separate minimap dots
- NPCs speak random phrases infrequently and when interacted with
- Speech bubbles fade after a few seconds
- NPC names appear when the player looks at them
- Added example goblin NPC with `sprites/goblin.png`

### Multi-Room Doors — 2026-04-30

Expanded the world model:

- Any `world.json`-shaped JSON file can now be loaded as a room
- Added `doors` config entries for integer map tiles
- Door interaction loads the target room and moves the player to the target coordinate
- Door target can optionally set player direction
- Added `room.json` as a second room example
- Added `textures/door.png` and used map tile value `3` for visible door tiles

## What Has NOT Been Done

- No git remote configured
- No GitHub Pages deployment

## Artifacts

| Artifact | Location |
|----------|----------|
| Design doc (approved) | `~/.gstack/projects/adventure-site/maxrafferty-unknown-design-20260429-233510.md` |
| Test plan | `~/.gstack/projects/adventure-site/maxrafferty-unknown-eng-review-test-plan-20260430-000155.md` |
| Build plan | `PLAN.md` (this repo) |
| Progress log | `PROGRESS.md` (this repo) |

## Next Step

Run final Phase 8 playtest, then continue to Phase 9 deploy.
