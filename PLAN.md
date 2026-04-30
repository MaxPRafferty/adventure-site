# Adventure Site — Build Plan

A Doom-style web browser adventure. Walk around a raycasted 3D space, encounter webpages rendered as retro CRT text overlays. The entire world is defined in a single JSON config file.

## Architecture

```
world.json ──→ config.js ──→ engine.js ──→ Canvas (320×200)
 (ES module)    (ES module)   (ES module)
                  │              │
                  │         game loop (rAF)
                  │          ├── input (WASD + E + mouse)
                  │          │   ├── [overlayOpen?] → skip movement
                  │          │   └── collision: map[newY][newX] === 0?
                  │          ├── raycaster (DDA, 320 rays)
                  │          │   └── zBuffer[column] for sprite clipping
                  │          ├── sprites (z-sorted + per-column z-buffer clip)
                  │          │   └── proximity check → "Press E" prompt
                  │          └── minimap (optional)
                  │
                  └──→ overlay.js ──→ DOM overlay (CRT CSS)
                   (ES module)
                        ├── resolve: content → file → url
                        ├── fetch + DOMParser → innerText
                        ├── show error on fetch failure
                        └── Escape to close → overlayOpen = false
```

## File Structure

```
adventure-site/
  index.html          — entry point, loads engine + config
  engine.js           — raycaster + game loop
  overlay.js          — CRT text overlay
  config.js           — config loader + content resolver
  world.json          — world definition
  room.json           — optional additional room with same structure
  textures/           — wall textures (64x64 PNGs)
    brick.png
    stone.png
  sprites/            — sprite images
    webpage.png       — default webpage sprite icon
    goblin.png        — example NPC sprite
  pages/              — optional local HTML pages
    welcome.html
  config.test.js      — tests for config loader
  PLAN.md
  PROGRESS.md
```

## Key Decisions

- **ES modules** (`type="module"`) — clean imports, no globals, no bundler
- **Canvas 2D raycasting** — DDA algorithm, Permadi/Lode style, not WebGL
- **Intentionally low resolution** — 320x200 canvas scaled up for chunky pixel aesthetic
- **Per-column z-buffer** — wall distances stored per screen column, sprites clipped against them
- **Painter's algorithm** — sprites sorted by distance each frame for correct draw order
- **Wall collision** — grid-based check (`map[newY][newX] === 0`) before moving player
- **Input state flag** — `overlayOpen` boolean disables WASD while reading
- **Content resolution order** — `content` (inline) → `file` (local) → `url` (remote)
- **Magenta fallback textures** — Image onerror handlers render magenta for missing textures
- **Texture rendering** — `drawImage()` with source clipping, never `getImageData`/`putImageData`
- **Targeted tests** — config loader + content resolver only, via `node --test`
- **Build order** — raycaster engine first, then layer features on top

## Build Steps

### Phase 1: Scaffold

- [x] **1.1** Create `index.html` with a `<canvas>` element (320x200, scaled to fill viewport via CSS `image-rendering: pixelated`) and `<script type="module">` entry point
- [x] **1.2** Create empty module stubs: `engine.js`, `overlay.js`, `config.js` with placeholder exports
- [x] **1.3** Create `world.json` with the example config from the design doc (8x7 map, 4 sprites, player start position, settings)
- [x] **1.4** Create `textures/` directory with two placeholder 64x64 PNG textures (brick, stone) — can be simple pixel art or solid colors initially
- [x] **1.5** Create `sprites/webpage.png` — a simple 64x64 icon representing a webpage (monitor shape, or a document icon)
- [x] **1.6** Create `pages/welcome.html` — a simple HTML page with some text content for the "Welcome" sprite

### Phase 2: Raycaster Engine (engine.js)

- [x] **2.1** Implement canvas setup: get 2D context, set canvas dimensions to `settings.renderWidth` x `settings.renderHeight`, apply CSS scaling with `image-rendering: pixelated`
- [x] **2.2** Implement player state: position (x, y), direction vector (dirX, dirY), camera plane vector (planeX, planeY)
- [x] **2.3** Implement input handling: keydown/keyup listeners tracking WASD + E + Escape state in a `keys` object. Mouse movement for look (pointer lock API)
- [x] **2.4** Implement player movement: forward/back (W/S) along direction vector, strafe (A/D) perpendicular to direction. Apply `moveSpeed * deltaTime`
- [x] **2.5** Implement wall collision: before moving, check `map[Math.floor(newY)][Math.floor(newX)] === 0`. Only move if target cell is empty. Check X and Y axes independently for wall sliding
- [x] **2.6** Implement mouse/arrow look: rotate direction vector and camera plane by `rotSpeed * deltaTime`. Use rotation matrix: `newDirX = dirX * cos(angle) - dirY * sin(angle)`, etc.
- [x] **2.7** Implement DDA raycasting loop: for each screen column (0 to renderWidth), calculate ray direction, step through grid cells using DDA algorithm, detect wall hit, calculate perpendicular wall distance
- [x] **2.8** Implement textured wall rendering: for each ray hit, calculate which column of the wall texture was hit (texture X coordinate). Calculate wall strip height from distance. Use `drawImage()` to draw a 1-pixel-wide vertical strip from the texture to the screen column
- [x] **2.9** Implement z-buffer: allocate `Float64Array(renderWidth)`, store perpendicular wall distance for each column after raycasting. This array is used later for sprite clipping
- [x] **2.10** Implement texture loading: load all images from `config.textures[]` as `Image` objects. Wait for all to load before starting game loop. On load error, create a 64x64 magenta canvas as fallback texture
- [x] **2.11** Implement sky/floor: fill top half with dark gray (sky), bottom half with darker gray (floor) before drawing walls. Simple solid colors, no texture mapping
- [x] **2.12** Implement game loop: `requestAnimationFrame` callback that calculates deltaTime, processes input, clears canvas, draws sky/floor, runs raycaster, renders sprites, renders minimap. Track FPS for debugging
- [ ] **2.13** Verify: WASD movement, mouse look, textured walls render correctly, collision works, no clipping through walls

### Phase 3: Sprite Rendering (engine.js)

- [x] **3.1** Implement sprite data structure: load sprite positions and icon images from config. Each sprite has world position (x, y), a loaded Image for the icon, and metadata (label, content source)
- [x] **3.2** Implement sprite icon loading: load each sprite's `icon` image (or default `sprites/webpage.png`). On error, create a 64x64 magenta fallback canvas
- [x] **3.3** Implement sprite transform: for each sprite, translate position relative to player, then transform to camera space using inverse camera matrix: `transformX = invDet * (dirY * spriteX - dirX * spriteY)`, `transformY = invDet * (-planeY * spriteX + planeX * spriteY)`
- [x] **3.4** Implement sprite sorting: each frame, sort sprites array by distance from player (descending, farthest first) before rendering. `sprites.sort((a, b) => distB - distA)`
- [x] **3.5** Implement sprite screen projection: calculate sprite screen X position, sprite height and width on screen from `transformY` (distance). Calculate start/end X and Y draw coordinates, clamp to screen bounds
- [x] **3.6** Implement per-column sprite drawing: for each visible column of the sprite, check `zBuffer[column]` — only draw if sprite's `transformY` is less than the wall distance at that column. Use `drawImage()` to draw vertical strip from sprite texture
- [x] **3.7** Implement proximity detection: each frame, calculate distance from player to each sprite. If distance < `settings.interactDistance`, mark that sprite as "nearby" and store reference to it
- [x] **3.8** Implement interaction prompt: if a sprite is nearby and overlay is not open, draw "Press E to read: [label]" text on the canvas (or as a DOM element overlay)
- [x] **3.9** Implement E key handler: if E is pressed and a sprite is nearby and overlay is not open, call `openOverlay(nearbySprite)`
- [ ] **3.10** Verify: sprites render as billboards, sort correctly from all angles, clip behind walls, proximity prompt appears/disappears at correct distance, E key triggers overlay

### Phase 4: CRT Overlay (overlay.js)

- [x] **4.1** Create overlay DOM structure: an absolutely-positioned full-screen `<div>` with `display: none` by default. Contains a scrollable content area and a close hint ("Press ESC to close")
- [x] **4.2** Implement CRT CSS styling: monospace font (Courier New or similar), green text on black (`#33ff33` on `#000`), `text-shadow` for phosphor glow (`0 0 5px #33ff33, 0 0 10px #33ff33`), slight `border-radius` for screen curvature
- [x] **4.3** Implement scanline effect: CSS `::after` pseudo-element with repeating-linear-gradient creating horizontal lines every 2-3px at low opacity. Optionally animate with a slow vertical scroll for CRT flicker
- [x] **4.4** Implement `openOverlay(sprite)`: set `overlayOpen = true`, show the overlay div, call `resolveContent(sprite)` to get text, populate the content area. Disable pointer lock
- [x] **4.5** Implement `closeOverlay()`: set `overlayOpen = false`, hide the overlay div, clear content. Re-enable pointer lock
- [x] **4.6** Implement Escape key handler: if overlay is open and Escape is pressed, call `closeOverlay()`
- [x] **4.7** Implement scroll behavior: overlay content area should be scrollable with arrow keys or mouse wheel while overlay is open
- [ ] **4.8** Verify: overlay opens with CRT aesthetic, text is readable, scanlines look authentic, scrolling works, Escape closes cleanly, movement resumes after close

### Phase 5: Config Loader (config.js)

- [x] **5.1** Implement `loadConfig(path)`: fetch the JSON file, parse it, validate required fields (map, player). Return parsed config object. Throw descriptive error on missing fields or malformed JSON
- [x] **5.2** Implement map validation: check map is a 2D array, all rows same length, all values are integers >= 0, border cells are walls (optional but helpful warning)
- [x] **5.3** Implement `resolveContent(sprite)`: check for `content` field first (return directly), then `file` (fetch local file, return text), then `url` (fetch remote, parse with DOMParser, return innerText). Return error message string on any failure (never throw, never return empty)
- [x] **5.4** Implement default merging: if `settings` is missing fields, fill in defaults (renderWidth: 320, renderHeight: 200, interactDistance: 1.5, moveSpeed: 3, rotSpeed: 2). If `sprites` is missing, default to empty array
- [x] **5.5** Wire config into engine: `index.html` entry point calls `loadConfig('world.json')`, passes result to engine init, which sets up the map, loads textures, positions sprites, places player
- [x] **5.6** Implement config load error display: if config fails to load/parse, show a plain DOM error message instead of a blank screen. Include the error details so the user knows what to fix in world.json
- [ ] **5.7** Verify: edit world.json (add a sprite, change player start, modify map), reload browser, confirm changes appear in-game

### Phase 6: Tests (config.test.js)

- [x] **6.1** Set up test file using Node built-in test runner (`import { test, describe } from 'node:test'`)
- [x] **6.2** Test `loadConfig()`: valid JSON with all fields parses correctly
- [x] **6.3** Test `loadConfig()`: missing optional fields (icon, settings) still load with defaults
- [x] **6.4** Test `loadConfig()`: missing required fields (map, player) throws descriptive error
- [x] **6.5** Test `loadConfig()`: non-rectangular map throws error
- [x] **6.6** Test `resolveContent()`: sprite with `content` field returns content directly
- [x] **6.7** Test `resolveContent()`: sprite with `file` field fetches and returns text
- [x] **6.8** Test `resolveContent()`: sprite with only `url` field fetches and extracts innerText via DOMParser
- [x] **6.9** Test `resolveContent()`: sprite with both `content` and `url` returns content (resolution order)
- [x] **6.10** Test `resolveContent()`: fetch failure returns error message string, does not throw
- [x] **6.11** Verify: `node --test config.test.js` passes all tests

### Phase 7: Minimap (engine.js, optional)

- [x] **7.1** Implement minimap renderer: draw the 2D map grid in a corner of the screen (e.g., top-left, 100x100px). Wall cells filled, empty cells transparent/dark
- [x] **7.2** Draw player position and direction arrow on minimap
- [x] **7.3** Draw sprite positions as colored dots on minimap
- [ ] **7.4** Verify: minimap updates in real-time as player moves, matches 3D view

### Phase 8: Polish

- [x] **8.1** Add "Press E to read" interaction prompt with retro-styled text
- [x] **8.2** Add a loading screen / splash while textures load ("LOADING..." in retro font)
- [x] **8.3** Refine CRT overlay: tune scanline opacity, glow intensity, screen curvature, typing sound (optional)
- [x] **8.4** Add mobile detection gate: if touch device, show "This game requires a keyboard. Visit on desktop." message instead of game
- [x] **8.5** Populate world.json with 5-6 interesting pages using `file` and `content` sources
- [x] **8.6** Create `pages/` content: 2-3 local HTML pages with fun/interesting text content
- [x] **8.7** Pixel art pass: improve wall textures and sprite icon if initial placeholders are too rough
- [x] **8.8** Add FPS counter (toggleable with F key) for debugging
- [ ] **8.9** Final playtest: walk the entire map, interact with every sprite, verify no visual glitches

### Phase 9: Deploy

- [ ] **9.1** Create GitHub repo
- [ ] **9.2** Push code to main
- [ ] **9.3** Enable GitHub Pages on main branch
- [ ] **9.4** Verify live site works: load, walk, read, close overlay, no console errors
- [ ] **9.5** Share the URL

## Config Format Reference

```json
{
  "map": [[1,1,1],[1,0,1],[1,1,1]],
  "textures": ["textures/brick.png"],
  "sprites": [
    {"x": 1.5, "y": 1.5, "label": "Example", "content": "Hello world"},
    {"x": 1.5, "y": 1.5, "label": "Local", "file": "pages/welcome.html"},
    {"x": 1.5, "y": 1.5, "label": "Remote", "url": "https://example.com"}
  ],
  "npcTypes": {
    "goblin": {
      "name": "Goblin",
      "icon": "sprites/goblin.png",
      "phrases": ["No broken links in my tunnel."]
    }
  },
  "npcs": [
    {
      "x": 2.5,
      "y": 2.5,
      "type": "goblin",
      "name": "Grib",
      "phrases": ["Extra instance phrase."],
      "path": [{"x": 2.5, "y": 2.5}, {"x": 3.5, "y": 2.5}]
    }
  ],
  "doors": [
    {
      "x": 1,
      "y": 0,
      "label": "Door",
      "room": "room.json",
      "target": {"x": 1.5, "y": 1.5, "dir": 1.57}
    }
  ],
  "player": {"x": 1.5, "y": 1.5, "dir": 0},
  "settings": {
    "renderWidth": 320,
    "renderHeight": 200,
    "interactDistance": 1.5,
    "moveSpeed": 3,
    "rotSpeed": 2
  }
}
```

- Map value 0 = empty. Map value N = `textures[N-1]`.
- Sprite `icon` defaults to `sprites/webpage.png` if omitted.
- NPC `icon` defaults to its `npcTypes[type].icon`, then `sprites/npc.png` if omitted.
- NPC `phrases` are the type phrases plus any instance phrases.
- NPCs wander randomly by default; a `path` array makes the NPC cycle through those coordinates instead.
- NPC `name` appears when the player looks at the NPC.
- Door entries use integer map coordinates and must sit on a non-empty map tile.
- Door `room` points to any `world.json`-shaped room file; `target` places the player after loading.
- Content resolved in order: `content` → `file` → `url`. First match wins.
- Missing textures render as magenta (64x64 solid fallback).

## Success Criteria

- Someone can edit world.json, add a page at X,Y, reload, and walk up to read it
- Raycaster runs at 60fps in a modern browser
- CRT overlay looks authentically retro
- Total JS under 800 lines (excluding boilerplate)
- Serve via `python -m http.server` and it works. No build step.

## NOT in Scope (V1)

- Seed URL mode (dynamic room generation from links)
- Audio / sound effects
- Mobile / touch controls (gate only, no degraded experience)
- CORS proxy integration
- Multiple worlds via URL parameter
- Floor/ceiling texture mapping
