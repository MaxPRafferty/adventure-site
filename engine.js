export async function initEngine(canvas, config) {
  const ctx = canvas.getContext("2d");
  const width = config.settings?.renderWidth ?? canvas.width;
  const height = config.settings?.renderHeight ?? canvas.height;

  canvas.width = width;
  canvas.height = height;

  ctx.fillStyle = "#151515";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#33ff33";
  ctx.font = "12px Courier New, monospace";
  ctx.textAlign = "center";
  ctx.fillText("Adventure Site", width / 2, height / 2 - 8);
  ctx.fillText("Phase 1 scaffold loaded", width / 2, height / 2 + 10);
}
