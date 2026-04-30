import { resolveContent } from "./config.js";

let overlayOpen = false;
let overlayEl;
let titleEl;
let contentEl;

export async function openOverlay(sprite) {
  ensureOverlay();
  overlayOpen = true;

  document.exitPointerLock?.();
  titleEl.textContent = sprite.label ?? "Untitled Page";
  contentEl.textContent = "LOADING...";
  overlayEl.hidden = false;
  contentEl.focus();

  try {
    contentEl.textContent = await resolveContent(sprite);
  } catch (error) {
    contentEl.textContent = `Could not load page content.\n${error.message}`;
  }
}

export function closeOverlay() {
  if (!overlayOpen) {
    return;
  }

  overlayOpen = false;
  overlayEl.hidden = true;
  contentEl.textContent = "";
}

export function isOverlayOpen() {
  return overlayOpen;
}

function ensureOverlay() {
  if (overlayEl) {
    return;
  }

  injectStyles();

  overlayEl = document.createElement("div");
  overlayEl.className = "crt-overlay";
  overlayEl.hidden = true;
  overlayEl.innerHTML = `
    <div class="crt-screen" role="dialog" aria-modal="true" aria-labelledby="crt-title">
      <header class="crt-header">
        <h1 id="crt-title"></h1>
        <span>Press ESC to close</span>
      </header>
      <pre class="crt-content" tabindex="0"></pre>
    </div>
  `;

  document.body.append(overlayEl);
  titleEl = overlayEl.querySelector("#crt-title");
  contentEl = overlayEl.querySelector(".crt-content");
  window.addEventListener("keydown", handleKeyDown);
}

function handleKeyDown(event) {
  if (event.key === "Escape" && overlayOpen) {
    event.preventDefault();
    closeOverlay();
  }
}

function injectStyles() {
  if (document.querySelector("#crt-overlay-styles")) {
    return;
  }

  const style = document.createElement("style");
  style.id = "crt-overlay-styles";
  style.textContent = `
    .crt-overlay {
      position: fixed;
      inset: 0;
      z-index: 10;
      display: grid;
      place-items: center;
      padding: clamp(14px, 4vw, 44px);
      box-sizing: border-box;
      background: rgba(0, 0, 0, 0.84);
      color: #33ff33;
      font-family: "Courier New", Courier, monospace;
    }

    .crt-overlay[hidden] {
      display: none;
    }

    .crt-screen {
      position: relative;
      width: min(920px, 100%);
      height: min(680px, 100%);
      min-height: 280px;
      display: grid;
      grid-template-rows: auto 1fr;
      overflow: hidden;
      box-sizing: border-box;
      border: 2px solid #1fbf3a;
      border-radius: 8px;
      background: #000;
      box-shadow:
        inset 0 0 42px rgba(51, 255, 51, 0.16),
        0 0 30px rgba(51, 255, 51, 0.18);
      text-shadow: 0 0 5px #33ff33, 0 0 10px rgba(51, 255, 51, 0.72);
    }

    .crt-screen::after {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        repeating-linear-gradient(
          to bottom,
          rgba(51, 255, 51, 0.08) 0,
          rgba(51, 255, 51, 0.08) 1px,
          rgba(0, 0, 0, 0) 3px,
          rgba(0, 0, 0, 0) 5px
        );
      mix-blend-mode: screen;
      animation: crt-scan 7s linear infinite;
    }

    .crt-screen::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(ellipse at center, rgba(51, 255, 51, 0.06) 0%, rgba(0, 0, 0, 0) 54%, rgba(0, 0, 0, 0.42) 100%);
    }

    .crt-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 18px 10px;
      border-bottom: 1px solid rgba(51, 255, 51, 0.4);
    }

    .crt-header h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      line-height: 1.2;
      letter-spacing: 0;
    }

    .crt-header span {
      flex: 0 0 auto;
      font-size: 12px;
      opacity: 0.82;
    }

    .crt-content {
      margin: 0;
      padding: 18px;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: #33ff33;
      background: transparent;
      border: 0;
      outline: 0;
      font: 15px/1.55 "Courier New", Courier, monospace;
      letter-spacing: 0;
    }

    @keyframes crt-scan {
      from {
        transform: translateY(0);
      }
      to {
        transform: translateY(5px);
      }
    }
  `;

  document.head.append(style);
}
