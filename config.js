const DEFAULT_SETTINGS = {
  renderWidth: 320,
  renderHeight: 200,
  interactDistance: 1.5,
  moveSpeed: 3,
  rotSpeed: 2
};

const DEFAULT_NPC_TYPES = {
  goblin: {
    name: "Goblin",
    icon: "sprites/goblin.png",
    phrases: [
      "No broken links in my tunnel.",
      "I saw a page flicker by.",
      "The green screen knows things."
    ]
  }
};

export async function loadConfig(path = "world.json") {
  let response;

  try {
    response = await fetch(path);
  } catch (error) {
    throw new Error(`Could not load config at ${path}: ${error.message}`);
  }

  if (!response.ok) {
    throw new Error(`Could not load config at ${path}: ${response.status} ${response.statusText}`);
  }

  let config;

  try {
    config = await response.json();
  } catch (error) {
    throw new Error(`Could not parse JSON in ${path}: ${error.message}`);
  }

  return normalizeConfig(config);
}

export async function resolveContent(sprite) {
  if (Object.hasOwn(sprite, "content")) {
    return nonEmptyText(sprite.content, "Content field is empty.");
  }

  if (sprite.file) {
    return fetchText(sprite.file);
  }

  if (sprite.url) {
    return fetchText(sprite.url);
  }

  return "No content configured for this page.";
}

function normalizeConfig(config) {
  if (!isObject(config)) {
    throw new Error("Config must be a JSON object.");
  }

  validateMap(config.map);
  validatePlayer(config.player, config.map);

  if (config.textures !== undefined && !Array.isArray(config.textures)) {
    throw new Error("Config field 'textures' must be an array when provided.");
  }

  if (config.sprites !== undefined && !Array.isArray(config.sprites)) {
    throw new Error("Config field 'sprites' must be an array when provided.");
  }

  if (config.npcs !== undefined && !Array.isArray(config.npcs)) {
    throw new Error("Config field 'npcs' must be an array when provided.");
  }

  if (config.npcTypes !== undefined && !isObject(config.npcTypes)) {
    throw new Error("Config field 'npcTypes' must be an object when provided.");
  }

  if (config.doors !== undefined && !Array.isArray(config.doors)) {
    throw new Error("Config field 'doors' must be an array when provided.");
  }

  const sprites = (config.sprites ?? []).map(validateSprite);
  const npcTypes = normalizeNpcTypes(config.npcTypes ?? {});
  const npcs = (config.npcs ?? []).map((npc, index) => validateNpc(npc, index, npcTypes));
  const doors = (config.doors ?? []).map((door, index) => validateDoor(door, index, config.map));

  return {
    ...config,
    textures: config.textures ?? [],
    sprites,
    npcTypes,
    npcs,
    doors,
    settings: {
      ...DEFAULT_SETTINGS,
      ...config.settings
    }
  };
}

function validateMap(map) {
  if (!Array.isArray(map) || map.length === 0) {
    throw new Error("Config field 'map' is required and must be a non-empty 2D array.");
  }

  if (!Array.isArray(map[0]) || map[0].length === 0) {
    throw new Error("Config field 'map' must contain non-empty rows.");
  }

  const width = map[0].length;

  map.forEach((row, y) => {
    if (!Array.isArray(row)) {
      throw new Error(`Map row ${y} must be an array.`);
    }
    if (row.length !== width) {
      throw new Error(`Map row ${y} has length ${row.length}; expected ${width}.`);
    }

    row.forEach((cell, x) => {
      if (!Number.isInteger(cell) || cell < 0) {
        throw new Error(`Map cell (${x}, ${y}) must be an integer >= 0.`);
      }
    });
  });

  warnIfBorderIsOpen(map);
}

function warnIfBorderIsOpen(map) {
  const maxY = map.length - 1;
  const maxX = map[0].length - 1;
  const borderOpen = map.some((row, y) => row.some((cell, x) => {
    const isBorder = x === 0 || y === 0 || x === maxX || y === maxY;
    return isBorder && cell === 0;
  }));

  if (borderOpen) {
    console.warn("world.json map border contains empty cells; rays may escape the intended world.");
  }
}

function validatePlayer(player, map) {
  if (!isObject(player)) {
    throw new Error("Config field 'player' is required and must be an object.");
  }

  if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) {
    throw new Error("Player fields 'x' and 'y' are required numbers.");
  }

  if (player.dir !== undefined && !Number.isFinite(player.dir)) {
    throw new Error("Player field 'dir' must be a number when provided.");
  }

  const cellX = Math.floor(player.x);
  const cellY = Math.floor(player.y);

  if (map[cellY]?.[cellX] !== 0) {
    throw new Error("Player start position must be inside an empty map cell.");
  }
}

function validateSprite(sprite, index) {
  if (!isObject(sprite)) {
    throw new Error(`Sprite ${index} must be an object.`);
  }

  if (!Number.isFinite(sprite.x) || !Number.isFinite(sprite.y)) {
    throw new Error(`Sprite ${index} fields 'x' and 'y' are required numbers.`);
  }

  return {
    ...sprite,
    label: sprite.label ?? `Page ${index + 1}`
  };
}

function normalizeNpcTypes(types) {
  const normalized = { ...DEFAULT_NPC_TYPES };

  for (const [type, definition] of Object.entries(types)) {
    if (!isObject(definition)) {
      throw new Error(`NPC type '${type}' must be an object.`);
    }

    normalized[type] = {
      ...normalized[type],
      ...definition,
      phrases: validateStringArray(definition.phrases ?? normalized[type]?.phrases ?? [], `NPC type '${type}' phrases`)
    };
  }

  return normalized;
}

function validateNpc(npc, index, npcTypes) {
  if (!isObject(npc)) {
    throw new Error(`NPC ${index} must be an object.`);
  }

  if (!Number.isFinite(npc.x) || !Number.isFinite(npc.y)) {
    throw new Error(`NPC ${index} fields 'x' and 'y' are required numbers.`);
  }

  const type = npc.type ?? "npc";
  const npcType = npcTypes[type] ?? {};
  const basePhrases = validateStringArray(npcType.phrases ?? [], `NPC ${index} type phrases`);
  const extraPhrases = validateStringArray(npc.phrases ?? [], `NPC ${index} phrases`);

  return {
    ...npc,
    type,
    name: npc.name ?? npcType.name ?? `NPC ${index + 1}`,
    icon: npc.icon ?? npcType.icon ?? "sprites/npc.png",
    phrases: [...basePhrases, ...extraPhrases],
    path: npc.path === undefined ? undefined : validatePath(npc.path, index)
  };
}

function validateDoor(door, index, map) {
  if (!isObject(door)) {
    throw new Error(`Door ${index} must be an object.`);
  }

  if (!Number.isInteger(door.x) || !Number.isInteger(door.y)) {
    throw new Error(`Door ${index} fields 'x' and 'y' must be integer map coordinates.`);
  }

  if (map[door.y]?.[door.x] === undefined) {
    throw new Error(`Door ${index} coordinates (${door.x}, ${door.y}) are outside the map.`);
  }

  if (map[door.y][door.x] === 0) {
    throw new Error(`Door ${index} must be placed on a non-empty map tile.`);
  }

  if (typeof door.room !== "string" || door.room.trim() === "") {
    throw new Error(`Door ${index} field 'room' is required.`);
  }

  if (!isObject(door.target) || !Number.isFinite(door.target.x) || !Number.isFinite(door.target.y)) {
    throw new Error(`Door ${index} field 'target' must have numeric x and y.`);
  }

  return {
    ...door,
    label: door.label ?? "Door",
    room: door.room,
    target: {
      x: door.target.x,
      y: door.target.y,
      dir: Number.isFinite(door.target.dir) ? door.target.dir : undefined
    }
  };
}

function validateStringArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  value.forEach((phrase, index) => {
    if (typeof phrase !== "string") {
      throw new Error(`${label} entry ${index} must be a string.`);
    }
  });

  return value;
}

function validatePath(path, npcIndex) {
  if (!Array.isArray(path)) {
    throw new Error(`NPC ${npcIndex} path must be an array of coordinates.`);
  }

  return path.map((point, pointIndex) => {
    if (!isObject(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new Error(`NPC ${npcIndex} path point ${pointIndex} must have numeric x and y.`);
    }

    return { x: point.x, y: point.y };
  });
}

async function fetchText(path) {
  try {
    const response = await fetch(path);

    if (!response.ok) {
      return `Could not load ${path}: ${response.status} ${response.statusText}`;
    }

    return nonEmptyText(htmlToText(await response.text()), `No readable text found in ${path}.`);
  } catch (error) {
    return `Could not load ${path}: ${error.message}`;
  }
}

function htmlToText(html) {
  if (typeof DOMParser === "undefined") {
    return html;
  }

  const document = new DOMParser().parseFromString(html, "text/html");
  return document.body.innerText?.trim() || document.body.textContent?.trim() || html;
}

function nonEmptyText(value, fallback) {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
