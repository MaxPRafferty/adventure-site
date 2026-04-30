import { closeOverlay, isOverlayOpen, openOverlay } from "./overlay.js";
import { loadConfig } from "./config.js";

const FOV_PLANE = 0.66;
const MOUSE_SENSITIVITY = 0.0025;
const WALL_SHADE = 0.72;
const DEFAULT_SPRITE_ICON = "sprites/webpage.png";
const DEFAULT_NPC_ICON = "sprites/npc.png";
const MINIMAP_SIZE = 72;
const MINIMAP_PADDING = 8;
const NPC_MOVE_SPEED = 0.8;
const NPC_STEP_INTERVAL = 3.2;
const NPC_SPEECH_DURATION = 3.4;
const NPC_RANDOM_SPEECH_MIN = 6;
const NPC_RANDOM_SPEECH_MAX = 13;

export async function initEngine(canvas, config) {
  const ctx = canvas.getContext("2d");
  const { settings } = config;
  const width = settings.renderWidth;
  const height = settings.renderHeight;
  const keys = new Set();
  const zBuffer = new Float64Array(width);

  canvas.width = width;
  canvas.height = height;
  canvas.style.imageRendering = "pixelated";

  if (isTouchOnlyDevice()) {
    drawMobileGate(ctx, width, height);
    return;
  }

  drawLoading(ctx, width, height);

  let room = await loadRoom(config);
  const player = createPlayer(config.player);
  let roomLoading = false;
  let lastTime = performance.now();
  let mouseDelta = 0;
  let overlayOpen = false;
  let eWasDown = false;
  let fWasDown = false;
  let showFps = false;
  let fps = 0;
  let fpsElapsed = 0;
  let fpsFrames = 0;

  const onKeyDown = (event) => {
    if (event.key === "Escape" && isOverlayOpen()) {
      closeOverlay();
    }

    keys.add(event.key.toLowerCase());
  };
  const onKeyUp = (event) => {
    keys.delete(event.key.toLowerCase());
  };
  const onMouseMove = (event) => {
    if (document.pointerLockElement === canvas && !overlayOpen) {
      mouseDelta += event.movementX;
    }
  };
  const onCanvasClick = () => {
    canvas.requestPointerLock?.();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("click", onCanvasClick);

  function renderScene() {
    drawSkyFloor(ctx, width, height);
    castWalls(ctx, room.map, room.textures, player, width, height, zBuffer);
    renderBillboards(ctx, [...room.sprites, ...room.npcs], player, width, height, zBuffer);
    renderMinimap(ctx, room.map, room.sprites, room.npcs, room.doors, player);
    drawNpcOverlays(ctx, room.npcs, player, width, height);
  }

  function frame(now) {
    const deltaTime = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    overlayOpen = isOverlayOpen();
    if (!roomLoading) {
      updatePlayer(player, room.map, settings, keys, deltaTime, mouseDelta, overlayOpen);
      updateNpcs(room.npcs, room.map, deltaTime, now / 1000);
    }
    mouseDelta = 0;

    const nearbySprite = findNearbySprite(room.sprites, player, settings.interactDistance);
    const nearbyNpc = findNearbyNpc(room.npcs, player, settings.interactDistance);
    const nearbyDoor = findNearbyDoor(room.doors, player, settings.interactDistance);
    const ePressed = keys.has("e");
    const fPressed = keys.has("f");

    if (ePressed && !eWasDown && nearbySprite && !overlayOpen && !roomLoading) {
      openOverlay(nearbySprite);
      overlayOpen = isOverlayOpen();
    } else if (ePressed && !eWasDown && nearbyNpc && !overlayOpen && !roomLoading) {
      npcSay(nearbyNpc, now / 1000);
    } else if (ePressed && !eWasDown && nearbyDoor && !overlayOpen && !roomLoading) {
      enterDoor(nearbyDoor);
    }
    if (fPressed && !fWasDown) {
      showFps = !showFps;
    }

    eWasDown = ePressed;
    fWasDown = fPressed;
    fpsElapsed += deltaTime;
    fpsFrames += 1;
    if (fpsElapsed >= 0.5) {
      fps = Math.round(fpsFrames / fpsElapsed);
      fpsElapsed = 0;
      fpsFrames = 0;
    }

    if (roomLoading) {
      drawLoading(ctx, width, height);
    } else {
      renderScene();
      drawInteractionPrompt(ctx, nearbySprite, nearbyNpc, nearbyDoor, width, height, overlayOpen);
    }
    drawFps(ctx, fps, width, showFps);

    requestAnimationFrame(frame);
  }

  async function enterDoor(door) {
    roomLoading = true;
    keys.clear();
    drawLoading(ctx, width, height);

    try {
      const nextConfig = await loadConfig(door.room);
      room = await loadRoom(nextConfig);
      player.x = door.target.x;
      player.y = door.target.y;

      if (door.target.dir !== undefined) {
        setPlayerDirection(player, door.target.dir);
      }
    } catch (error) {
      console.error(error);
    } finally {
      roomLoading = false;
    }
  }

  renderScene();
  requestAnimationFrame(frame);
}

async function loadRoom(config) {
  const textures = await loadTextures(config.textures ?? []);
  const sprites = await loadSprites(config.sprites ?? []);
  const npcs = await loadNpcs(config.npcs ?? []);

  return {
    map: config.map,
    textures,
    sprites,
    npcs,
    doors: config.doors ?? []
  };
}

function isTouchOnlyDevice() {
  return matchMedia("(pointer: coarse)").matches && !matchMedia("(hover: hover)").matches;
}

function createPlayer(start) {
  const angle = start.dir ?? 0;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  return {
    x: start.x,
    y: start.y,
    dirX,
    dirY,
    planeX: -dirY * FOV_PLANE,
    planeY: dirX * FOV_PLANE
  };
}

function updatePlayer(player, map, settings, keys, deltaTime, mouseDelta, overlayOpen) {
  if (overlayOpen) {
    return;
  }

  const moveStep = settings.moveSpeed * deltaTime;
  const rotateStep = settings.rotSpeed * deltaTime;

  if (keys.has("arrowleft")) {
    rotate(player, -rotateStep);
  }
  if (keys.has("arrowright")) {
    rotate(player, rotateStep);
  }
  if (mouseDelta !== 0) {
    rotate(player, mouseDelta * MOUSE_SENSITIVITY);
  }

  let moveX = 0;
  let moveY = 0;

  if (keys.has("w")) {
    moveX += player.dirX * moveStep;
    moveY += player.dirY * moveStep;
  }
  if (keys.has("s")) {
    moveX -= player.dirX * moveStep;
    moveY -= player.dirY * moveStep;
  }
  if (keys.has("a")) {
    moveX += player.dirY * moveStep;
    moveY -= player.dirX * moveStep;
  }
  if (keys.has("d")) {
    moveX -= player.dirY * moveStep;
    moveY += player.dirX * moveStep;
  }

  moveWithCollision(player, map, moveX, moveY);
}

function moveWithCollision(player, map, moveX, moveY) {
  const nextX = player.x + moveX;
  const nextY = player.y + moveY;

  if (isEmpty(map, nextX, player.y)) {
    player.x = nextX;
  }
  if (isEmpty(map, player.x, nextY)) {
    player.y = nextY;
  }
}

function isEmpty(map, x, y) {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  return map[cellY]?.[cellX] === 0;
}

function rotate(player, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const oldDirX = player.dirX;
  const oldPlaneX = player.planeX;

  player.dirX = player.dirX * cos - player.dirY * sin;
  player.dirY = oldDirX * sin + player.dirY * cos;
  player.planeX = player.planeX * cos - player.planeY * sin;
  player.planeY = oldPlaneX * sin + player.planeY * cos;
}

function setPlayerDirection(player, angle) {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  player.dirX = dirX;
  player.dirY = dirY;
  player.planeX = -dirY * FOV_PLANE;
  player.planeY = dirX * FOV_PLANE;
}

function drawSkyFloor(ctx, width, height) {
  ctx.fillStyle = "#24242a";
  ctx.fillRect(0, 0, width, height / 2);
  ctx.fillStyle = "#111114";
  ctx.fillRect(0, height / 2, width, height / 2);
}

function drawLoading(ctx, width, height) {
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#33ff33";
  ctx.font = "14px Courier New, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("LOADING...", width / 2, height / 2);
}

function drawMobileGate(ctx, width, height) {
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#33ff33";
  ctx.font = "11px Courier New, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("This game requires a keyboard.", width / 2, height / 2 - 8);
  ctx.fillText("Visit on desktop.", width / 2, height / 2 + 8);
}

function castWalls(ctx, map, textures, player, width, height, zBuffer) {
  for (let x = 0; x < width; x++) {
    const cameraX = (2 * x) / width - 1;
    const rayDirX = player.dirX + player.planeX * cameraX;
    const rayDirY = player.dirY + player.planeY * cameraX;
    const hit = traceRay(map, player, rayDirX, rayDirY);
    const wallHeight = Math.floor(height / hit.distance);
    const drawStart = Math.max(0, Math.floor(-wallHeight / 2 + height / 2));
    const drawEnd = Math.min(height - 1, Math.floor(wallHeight / 2 + height / 2));
    const texture = textures[Math.max(0, hit.wallType - 1)] ?? textures[0];
    const textureX = getTextureX(texture, hit, player, rayDirX, rayDirY);

    zBuffer[x] = hit.distance;
    ctx.drawImage(
      texture.source,
      textureX,
      0,
      1,
      texture.height,
      x,
      drawStart,
      1,
      drawEnd - drawStart + 1
    );

    if (hit.side === 1) {
      ctx.fillStyle = `rgba(0, 0, 0, ${1 - WALL_SHADE})`;
      ctx.fillRect(x, drawStart, 1, drawEnd - drawStart + 1);
    }
  }
}

function renderBillboards(ctx, billboards, player, width, height, zBuffer) {
  const invDet = 1 / (player.planeX * player.dirY - player.dirX * player.planeY);
  const sortedBillboards = billboards.slice().sort((a, b) => {
    const distA = (player.x - a.x) ** 2 + (player.y - a.y) ** 2;
    const distB = (player.x - b.x) ** 2 + (player.y - b.y) ** 2;
    return distB - distA;
  });

  for (const billboard of billboards) {
    billboard.visible = false;
    billboard.screenX = null;
    billboard.screenTopY = null;
    billboard.screenBottomY = null;
    billboard.transformY = null;
  }

  for (const billboard of sortedBillboards) {
    const spriteX = billboard.x - player.x;
    const spriteY = billboard.y - player.y;
    const transformX = invDet * (player.dirY * spriteX - player.dirX * spriteY);
    const transformY = invDet * (-player.planeY * spriteX + player.planeX * spriteY);

    if (transformY <= 0) {
      continue;
    }

    const spriteScreenX = Math.floor((width / 2) * (1 + transformX / transformY));
    const spriteHeight = Math.abs(Math.floor(height / transformY));
    const drawStartY = Math.max(0, Math.floor(-spriteHeight / 2 + height / 2));
    const drawEndY = Math.min(height - 1, Math.floor(spriteHeight / 2 + height / 2));
    const spriteWidth = spriteHeight;
    const drawStartX = Math.max(0, Math.floor(-spriteWidth / 2 + spriteScreenX));
    const drawEndX = Math.min(width - 1, Math.floor(spriteWidth / 2 + spriteScreenX));

    billboard.screenX = spriteScreenX;
    billboard.screenTopY = drawStartY;
    billboard.screenBottomY = drawEndY;
    billboard.transformY = transformY;

    for (let stripe = drawStartX; stripe <= drawEndX; stripe++) {
      const textureX = clamp(
        Math.floor(((stripe - (-spriteWidth / 2 + spriteScreenX)) * billboard.texture.width) / spriteWidth),
        0,
        billboard.texture.width - 1
      );

      if (transformY > 0 && stripe >= 0 && stripe < width && transformY < zBuffer[stripe]) {
        ctx.drawImage(
          billboard.texture.source,
          textureX,
          0,
          1,
          billboard.texture.height,
          stripe,
          drawStartY,
          1,
          drawEndY - drawStartY + 1
        );
        billboard.visible = true;
      }
    }
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function findNearbySprite(sprites, player, interactDistance) {
  let nearest = null;
  let nearestDistance = interactDistance ** 2;

  for (const sprite of sprites) {
    const distance = (player.x - sprite.x) ** 2 + (player.y - sprite.y) ** 2;

    if (distance < nearestDistance) {
      nearest = sprite;
      nearestDistance = distance;
    }
  }

  return nearest;
}

function findNearbyNpc(npcs, player, interactDistance) {
  let nearest = null;
  let nearestDistance = interactDistance ** 2;

  for (const npc of npcs) {
    const distance = (player.x - npc.x) ** 2 + (player.y - npc.y) ** 2;

    if (distance < nearestDistance) {
      nearest = npc;
      nearestDistance = distance;
    }
  }

  return nearest;
}

function findNearbyDoor(doors, player, interactDistance) {
  let nearest = null;
  let nearestDistance = interactDistance ** 2;

  for (const door of doors) {
    const centerX = door.x + 0.5;
    const centerY = door.y + 0.5;
    const distance = (player.x - centerX) ** 2 + (player.y - centerY) ** 2;

    if (distance < nearestDistance) {
      nearest = door;
      nearestDistance = distance;
    }
  }

  return nearest;
}

function drawInteractionPrompt(ctx, sprite, npc, door, width, height, overlayOpen) {
  if (overlayOpen) {
    return;
  }

  const text = sprite
    ? `Press E to read: ${sprite.label}`
    : npc
      ? `Press E to talk: ${npc.name}`
      : door
        ? `Press E to enter: ${door.label}`
        : null;

  if (!text) {
    return;
  }

  ctx.save();
  ctx.font = "10px Courier New, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
  ctx.fillRect(22, height - 24, width - 44, 16);
  ctx.strokeStyle = "rgba(51, 255, 51, 0.7)";
  ctx.strokeRect(22.5, height - 23.5, width - 45, 15);
  ctx.fillStyle = "#33ff33";
  ctx.fillText(text, width / 2, height - 12);
  ctx.restore();
}

function updateNpcs(npcs, map, deltaTime, now) {
  for (const npc of npcs) {
    updateNpcSpeech(npc, now);
    updateNpcMovement(npc, map, deltaTime, now);
  }
}

function updateNpcSpeech(npc, now) {
  if (!npc.nextSpeechAt) {
    npc.nextSpeechAt = now + randomBetween(NPC_RANDOM_SPEECH_MIN, NPC_RANDOM_SPEECH_MAX);
  }

  if (now >= npc.nextSpeechAt) {
    if (Math.random() < 0.35) {
      npcSay(npc, now);
    }

    npc.nextSpeechAt = now + randomBetween(NPC_RANDOM_SPEECH_MIN, NPC_RANDOM_SPEECH_MAX);
  }
}

function updateNpcMovement(npc, map, deltaTime, now) {
  if (npc.targetX !== undefined && moveNpcTowardTarget(npc, deltaTime)) {
    npc.nextMoveAt = now + (npc.moveInterval ?? NPC_STEP_INTERVAL);
  }

  if (npc.targetX !== undefined || now < (npc.nextMoveAt ?? 0)) {
    return;
  }

  const target = npc.path?.length ? nextPathPoint(npc) : nextRandomStep(npc, map);

  if (target && isEmpty(map, target.x, target.y)) {
    npc.targetX = target.x;
    npc.targetY = target.y;
  } else {
    npc.nextMoveAt = now + (npc.moveInterval ?? NPC_STEP_INTERVAL);
  }
}

function moveNpcTowardTarget(npc, deltaTime) {
  const dx = npc.targetX - npc.x;
  const dy = npc.targetY - npc.y;
  const distance = Math.hypot(dx, dy);
  const step = (npc.speed ?? NPC_MOVE_SPEED) * deltaTime;

  if (distance <= step) {
    npc.x = npc.targetX;
    npc.y = npc.targetY;
    delete npc.targetX;
    delete npc.targetY;
    return true;
  }

  npc.x += (dx / distance) * step;
  npc.y += (dy / distance) * step;
  return false;
}

function nextPathPoint(npc) {
  npc.pathIndex = npc.pathIndex ?? 0;
  const point = npc.path[npc.pathIndex % npc.path.length];
  npc.pathIndex += 1;
  return point;
}

function nextRandomStep(npc, map) {
  const cellX = Math.floor(npc.x);
  const cellY = Math.floor(npc.y);
  const steps = shuffle([
    { x: cellX + 1.5, y: cellY + 0.5 },
    { x: cellX - 0.5, y: cellY + 0.5 },
    { x: cellX + 0.5, y: cellY + 1.5 },
    { x: cellX + 0.5, y: cellY - 0.5 }
  ]);

  return steps.find((step) => isEmpty(map, step.x, step.y));
}

function npcSay(npc, now) {
  if (!npc.phrases.length) {
    return;
  }

  npc.speech = npc.phrases[Math.floor(Math.random() * npc.phrases.length)];
  npc.speechUntil = now + (npc.speechDuration ?? NPC_SPEECH_DURATION);
  npc.nextSpeechAt = now + randomBetween(NPC_RANDOM_SPEECH_MIN, NPC_RANDOM_SPEECH_MAX);
}

function drawNpcOverlays(ctx, npcs, player, width, height) {
  const lookedAtNpc = findLookedAtNpc(npcs, player);

  for (const npc of npcs) {
    if (!npc.visible || npc.screenX === null) {
      continue;
    }

    if (npc === lookedAtNpc) {
      drawNameTag(ctx, npc, width);
    }

    drawSpeechBubble(ctx, npc, width, height, performance.now() / 1000);
  }
}

function findLookedAtNpc(npcs, player) {
  let best = null;
  let bestDepth = Infinity;

  for (const npc of npcs) {
    if (!npc.visible || npc.transformY <= 0) {
      continue;
    }

    const dx = npc.x - player.x;
    const dy = npc.y - player.y;
    const distance = Math.hypot(dx, dy);
    const dot = (dx / distance) * player.dirX + (dy / distance) * player.dirY;

    if (dot > 0.985 && npc.transformY < bestDepth) {
      best = npc;
      bestDepth = npc.transformY;
    }
  }

  return best;
}

function drawNameTag(ctx, npc, width) {
  const text = npc.name;
  const x = clamp(npc.screenX, 24, width - 24);
  const y = Math.max(8, npc.screenTopY - 10);

  ctx.save();
  ctx.font = "9px Courier New, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const labelWidth = Math.min(width - 12, ctx.measureText(text).width + 10);
  ctx.fillStyle = "rgba(0, 0, 0, 0.74)";
  ctx.fillRect(x - labelWidth / 2, y - 6, labelWidth, 12);
  ctx.fillStyle = "#ffff66";
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSpeechBubble(ctx, npc, width, height, now) {
  if (!npc.speech || now >= npc.speechUntil) {
    return;
  }

  const fade = clamp((npc.speechUntil - now) / 0.8, 0, 1);
  const text = truncateText(npc.speech, 42);
  const x = clamp(npc.screenX, 48, width - 48);
  const y = clamp(npc.screenTopY - 28, 12, height - 34);

  ctx.save();
  ctx.font = "8px Courier New, monospace";
  const bubbleWidth = Math.min(width - 16, Math.max(52, ctx.measureText(text).width + 14));

  ctx.globalAlpha = fade;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
  ctx.fillRect(x - bubbleWidth / 2, y - 10, bubbleWidth, 18);
  ctx.strokeStyle = "rgba(255, 255, 102, 0.85)";
  ctx.strokeRect(x - bubbleWidth / 2 + 0.5, y - 9.5, bubbleWidth - 1, 17);
  ctx.fillStyle = "#ffff66";
  ctx.fillText(text, x, y);
  ctx.restore();
}

function truncateText(text, maxLength) {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}...`;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }

  return items;
}

function drawFps(ctx, fps, width, showFps) {
  if (!showFps) {
    return;
  }

  ctx.save();
  ctx.font = "9px Courier New, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(width - 56, 8, 48, 13);
  ctx.fillStyle = "#ffff66";
  ctx.fillText(`${fps} FPS`, width - 12, 10);
  ctx.restore();
}

function renderMinimap(ctx, map, sprites, npcs, doors, player) {
  const mapWidth = map[0].length;
  const mapHeight = map.length;
  const scale = Math.min(MINIMAP_SIZE / mapWidth, MINIMAP_SIZE / mapHeight);
  const width = mapWidth * scale;
  const height = mapHeight * scale;
  const originX = MINIMAP_PADDING;
  const originY = MINIMAP_PADDING;

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
  ctx.fillRect(originX - 2, originY - 2, width + 4, height + 4);

  for (let y = 0; y < mapHeight; y++) {
    for (let x = 0; x < mapWidth; x++) {
      if (map[y][x] > 0) {
        ctx.fillStyle = "rgba(180, 180, 180, 0.72)";
        ctx.fillRect(originX + x * scale, originY + y * scale, scale, scale);
      } else {
        ctx.fillStyle = "rgba(20, 20, 24, 0.76)";
        ctx.fillRect(originX + x * scale, originY + y * scale, scale, scale);
      }
    }
  }

  ctx.fillStyle = "#33ff33";
  for (const sprite of sprites) {
    ctx.fillRect(originX + sprite.x * scale - 1, originY + sprite.y * scale - 1, 2, 2);
  }

  ctx.fillStyle = "#ff66ff";
  for (const npc of npcs) {
    ctx.fillRect(originX + npc.x * scale - 1, originY + npc.y * scale - 1, 2, 2);
  }

  ctx.fillStyle = "#66ccff";
  for (const door of doors) {
    ctx.fillRect(originX + (door.x + 0.5) * scale - 1, originY + (door.y + 0.5) * scale - 1, 2, 2);
  }

  const playerX = originX + player.x * scale;
  const playerY = originY + player.y * scale;
  ctx.strokeStyle = "#ffff66";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(playerX, playerY);
  ctx.lineTo(playerX + player.dirX * scale * 0.65, playerY + player.dirY * scale * 0.65);
  ctx.stroke();

  ctx.fillStyle = "#ffff66";
  ctx.fillRect(playerX - 1, playerY - 1, 3, 3);
  ctx.restore();
}

function traceRay(map, player, rayDirX, rayDirY) {
  let mapX = Math.floor(player.x);
  let mapY = Math.floor(player.y);
  const deltaDistX = rayDirX === 0 ? Infinity : Math.abs(1 / rayDirX);
  const deltaDistY = rayDirY === 0 ? Infinity : Math.abs(1 / rayDirY);
  const stepX = rayDirX < 0 ? -1 : 1;
  const stepY = rayDirY < 0 ? -1 : 1;
  let sideDistX = rayDirX < 0
    ? (player.x - mapX) * deltaDistX
    : (mapX + 1 - player.x) * deltaDistX;
  let sideDistY = rayDirY < 0
    ? (player.y - mapY) * deltaDistY
    : (mapY + 1 - player.y) * deltaDistY;
  let side = 0;
  let wallType = 0;

  while (wallType === 0) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }

    wallType = map[mapY]?.[mapX] ?? 1;
  }

  const distance = side === 0
    ? (mapX - player.x + (1 - stepX) / 2) / rayDirX
    : (mapY - player.y + (1 - stepY) / 2) / rayDirY;

  return {
    mapX,
    mapY,
    side,
    wallType,
    distance: Math.max(distance, 0.0001)
  };
}

function getTextureX(texture, hit, player, rayDirX, rayDirY) {
  const wallX = hit.side === 0
    ? player.y + hit.distance * rayDirY
    : player.x + hit.distance * rayDirX;
  let textureX = Math.floor((wallX - Math.floor(wallX)) * texture.width);

  if ((hit.side === 0 && rayDirX > 0) || (hit.side === 1 && rayDirY < 0)) {
    textureX = texture.width - textureX - 1;
  }

  return textureX;
}

async function loadTextures(paths) {
  if (paths.length === 0) {
    return [createFallbackTexture()];
  }

  return Promise.all(paths.map(loadTexture));
}

async function loadSprites(spriteConfigs) {
  return Promise.all(
    spriteConfigs.map(async (sprite) => ({
      ...sprite,
      label: sprite.label ?? "Untitled Page",
      texture: await loadTexture(sprite.icon ?? DEFAULT_SPRITE_ICON)
    }))
  );
}

async function loadNpcs(npcConfigs) {
  return Promise.all(
    npcConfigs.map(async (npc) => ({
      ...npc,
      nextMoveAt: 0,
      texture: await loadTexture(npc.icon ?? DEFAULT_NPC_ICON)
    }))
  );
}

function loadTexture(path) {
  return new Promise((resolve) => {
    const image = new Image();

    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight
      });
    };
    image.onerror = () => {
      resolve(createFallbackTexture());
    };
    image.src = path;
  });
}

function createFallbackTexture() {
  const source = document.createElement("canvas");
  source.width = 64;
  source.height = 64;
  const ctx = source.getContext("2d");

  ctx.fillStyle = "#ff00ff";
  ctx.fillRect(0, 0, 64, 64);

  return {
    source,
    width: 64,
    height: 64
  };
}
