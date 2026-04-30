let overlayOpen = false;

export function openOverlay(sprite) {
  overlayOpen = false;
  console.info(`Overlay placeholder opened for: ${sprite.label}`);
}

export function closeOverlay() {
  overlayOpen = false;
}

export function isOverlayOpen() {
  return overlayOpen;
}
