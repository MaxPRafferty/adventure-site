import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { loadConfig, resolveContent } from "./config.js";

const originalFetch = globalThis.fetch;
const originalDOMParser = globalThis.DOMParser;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.DOMParser = originalDOMParser;
});

describe("loadConfig", () => {
  test("valid JSON with all fields parses correctly", async () => {
    mockJsonFetch({
      map: closedMap(),
      textures: ["textures/brick.png"],
      sprites: [{ x: 1.5, y: 1.5, label: "Example", content: "Hello world" }],
      npcs: [{ x: 1.5, y: 1.5, name: "Goblin", icon: "sprites/goblin.png" }],
      doors: [{ x: 1, y: 0, label: "Door", room: "room.json", target: { x: 1.5, y: 1.5, dir: 1 } }],
      player: { x: 1.5, y: 1.5, dir: 0.25 },
      settings: { renderWidth: 160, moveSpeed: 4 }
    });

    const config = await loadConfig("world.json");

    assert.equal(config.map.length, 3);
    assert.deepEqual(config.textures, ["textures/brick.png"]);
    assert.equal(config.sprites[0].label, "Example");
    assert.equal(config.npcs[0].name, "Goblin");
    assert.equal(config.npcs[0].icon, "sprites/goblin.png");
    assert.equal(config.doors[0].room, "room.json");
    assert.deepEqual(config.doors[0].target, { x: 1.5, y: 1.5, dir: 1 });
    assert.equal(config.player.dir, 0.25);
    assert.equal(config.settings.renderWidth, 160);
    assert.equal(config.settings.renderHeight, 200);
    assert.equal(config.settings.moveSpeed, 4);
  });

  test("missing optional fields still load with defaults", async () => {
    mockJsonFetch({
      map: closedMap(),
      player: { x: 1.5, y: 1.5 }
    });

    const config = await loadConfig("minimal.json");

    assert.deepEqual(config.textures, []);
    assert.deepEqual(config.sprites, []);
    assert.deepEqual(config.npcs, []);
    assert.deepEqual(config.doors, []);
    assert.deepEqual(config.settings, {
      renderWidth: 320,
      renderHeight: 200,
      interactDistance: 1.5,
      moveSpeed: 3,
      rotSpeed: 2
    });
  });

  test("missing required fields throws descriptive error", async () => {
    mockJsonFetch({
      player: { x: 1.5, y: 1.5 }
    });

    await assert.rejects(
      () => loadConfig("missing-map.json"),
      /map.*required.*2D array/
    );
  });

  test("non-rectangular map throws error", async () => {
    mockJsonFetch({
      map: [
        [1, 1, 1],
        [1, 0],
        [1, 1, 1]
      ],
      player: { x: 1.5, y: 1.5 }
    });

    await assert.rejects(
      () => loadConfig("bad-map.json"),
      /Map row 1 has length 2; expected 3/
    );
  });

  test("npc entries get defaults and validate coordinates", async () => {
    mockJsonFetch({
      map: closedMap(),
      player: { x: 1.5, y: 1.5 },
      npcs: [{ x: 1.5, y: 1.5 }]
    });

    const config = await loadConfig("npc.json");

    assert.equal(config.npcs[0].name, "NPC 1");
    assert.equal(config.npcs[0].icon, "sprites/npc.png");

    mockJsonFetch({
      map: closedMap(),
      player: { x: 1.5, y: 1.5 },
      npcs: [{ x: 1.5 }]
    });

    await assert.rejects(
      () => loadConfig("bad-npc.json"),
      /NPC 0 fields 'x' and 'y' are required numbers/
    );
  });

  test("npc type phrases merge with instance phrases and path coordinates normalize", async () => {
    mockJsonFetch({
      map: closedMap(),
      player: { x: 1.5, y: 1.5 },
      npcTypes: {
        goblin: {
          name: "Goblin",
          icon: "sprites/goblin.png",
          phrases: ["Base phrase"]
        }
      },
      npcs: [{
        x: 1.5,
        y: 1.5,
        type: "goblin",
        name: "Grib",
        phrases: ["Extra phrase"],
        path: [{ x: 1.5, y: 1.5 }, { x: 1.5, y: 1.5 }]
      }]
    });

    const config = await loadConfig("typed-npc.json");

    assert.equal(config.npcs[0].name, "Grib");
    assert.equal(config.npcs[0].icon, "sprites/goblin.png");
    assert.deepEqual(config.npcs[0].phrases, ["Base phrase", "Extra phrase"]);
    assert.deepEqual(config.npcs[0].path, [{ x: 1.5, y: 1.5 }, { x: 1.5, y: 1.5 }]);
  });

  test("door entries validate map tile and target room", async () => {
    mockJsonFetch({
      map: closedMap(),
      player: { x: 1.5, y: 1.5 },
      doors: [{ x: 1, y: 0, room: "room.json", target: { x: 1.5, y: 1.5 } }]
    });

    const config = await loadConfig("door.json");

    assert.equal(config.doors[0].label, "Door");
    assert.equal(config.doors[0].room, "room.json");
    assert.deepEqual(config.doors[0].target, { x: 1.5, y: 1.5, dir: undefined });

    mockJsonFetch({
      map: closedMap(),
      player: { x: 1.5, y: 1.5 },
      doors: [{ x: 1, y: 1, room: "room.json", target: { x: 1.5, y: 1.5 } }]
    });

    await assert.rejects(
      () => loadConfig("bad-door.json"),
      /Door 0 must be placed on a non-empty map tile/
    );
  });
});

describe("resolveContent", () => {
  test("sprite with content field returns content directly", async () => {
    const content = await resolveContent({ content: "Hello world" });

    assert.equal(content, "Hello world");
  });

  test("sprite with file field fetches and returns text", async () => {
    installDOMParser();
    mockTextFetch("<h1>Welcome</h1><p>Read me.</p>");

    const content = await resolveContent({ file: "pages/welcome.html" });

    assert.equal(content, "Welcome Read me.");
  });

  test("sprite with only url fetches and extracts innerText", async () => {
    installDOMParser();
    mockTextFetch("<html><body><h1>Remote</h1><p>Page text</p></body></html>");

    const content = await resolveContent({ url: "https://example.com" });

    assert.equal(content, "Remote Page text");
  });

  test("sprite with both content and url returns content", async () => {
    globalThis.fetch = async () => {
      throw new Error("fetch should not be called");
    };

    const content = await resolveContent({
      content: "Inline wins",
      url: "https://example.com"
    });

    assert.equal(content, "Inline wins");
  });

  test("fetch failure returns error message string and does not throw", async () => {
    globalThis.fetch = async () => {
      throw new Error("network down");
    };

    const content = await resolveContent({ file: "missing.html" });

    assert.match(content, /Could not load missing\.html: network down/);
  });
});

function closedMap() {
  return [
    [1, 1, 1],
    [1, 0, 1],
    [1, 1, 1]
  ];
}

function mockJsonFetch(json) {
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => json
  });
}

function mockTextFetch(text) {
  globalThis.fetch = async () => ({
    ok: true,
    text: async () => text
  });
}

function installDOMParser() {
  globalThis.DOMParser = class {
    parseFromString(html) {
      const text = html
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      return {
        body: {
          innerText: text,
          textContent: text
        }
      };
    }
  };
}
