const DEFAULT_SETTINGS = {
  renderWidth: 320,
  renderHeight: 200,
  interactDistance: 1.5,
  moveSpeed: 3,
  rotSpeed: 2
};

export async function loadConfig(path = "world.json") {
  const response = await fetch(path);

  if (!response.ok) {
    throw new Error(`Could not load config at ${path}: ${response.status} ${response.statusText}`);
  }

  const config = await response.json();

  return {
    ...config,
    sprites: config.sprites ?? [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...config.settings
    }
  };
}

export async function resolveContent(sprite) {
  if (sprite.content) {
    return sprite.content;
  }

  if (sprite.file) {
    const response = await fetch(sprite.file);
    return response.ok
      ? htmlToText(await response.text())
      : `Could not load ${sprite.file}: ${response.status} ${response.statusText}`;
  }

  if (sprite.url) {
    const response = await fetch(sprite.url);
    return response.ok
      ? htmlToText(await response.text())
      : `Could not load ${sprite.url}: ${response.status} ${response.statusText}`;
  }

  return "No content configured for this page.";
}

function htmlToText(html) {
  if (typeof DOMParser === "undefined") {
    return html;
  }

  const document = new DOMParser().parseFromString(html, "text/html");
  return document.body.innerText.trim() || html;
}
