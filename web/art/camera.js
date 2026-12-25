import { TILE } from '../world/layout.js';

// Camera maths. `x` and `y` are the tile in the middle of the view, `zoom` is CSS pixels per art pixel.

export const toTile = (camera, view, sx, sy) => ({
  x: camera.x + (sx - view.w / 2) / (camera.zoom * TILE),
  y: camera.y + (sy - view.h / 2) / (camera.zoom * TILE),
});

export const toScreen = (camera, view, tx, ty) => ({
  x: (tx - camera.x) * TILE * camera.zoom + view.w / 2,
  y: (ty - camera.y) * TILE * camera.zoom + view.h / 2,
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function zoomAt(camera, view, factor, sx, sy, { min, max }) {
  const zoom = clamp(camera.zoom * factor, min, max);
  const tile = toTile(camera, view, sx, sy);
  return {
    x: tile.x - (sx - view.w / 2) / (zoom * TILE),
    y: tile.y - (sy - view.h / 2) / (zoom * TILE),
    zoom,
  };
}

export function fitCamera(layout, view, margin = 12) {
  const zoom = Math.min((view.w - margin * 2) / (layout.w * TILE), (view.h - margin * 2) / (layout.h * TILE));
  return { x: layout.w / 2, y: layout.h / 2, zoom: Math.max(0.05, zoom) };
}

// Something covers the bottom of the view. The camera looks lower, so its tile lands in the middle of what is left.
export const above = (camera, covered) => ({ ...camera, y: camera.y + covered / (2 * camera.zoom * TILE) });

export const clampCamera = (camera, layout) => ({ x: clamp(camera.x, 0, layout.w), y: clamp(camera.y, 0, layout.h), zoom: camera.zoom });

// Exponential easing: independent of how the time is cut into frames.
export const approach = (from, to, dt, rate) => to + (from - to) * Math.exp(-rate * dt);
