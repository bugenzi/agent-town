import { GROUND, TILE } from '../world/layout.js';
import { newCanvas } from './canvas.js';
import { statusColor } from './labels.js';
import { GROUND_COLORS } from './palette.js';
import { mix } from './pix.js';

const NAMES = Object.fromEntries(Object.entries(GROUND).map(([name, id]) => [id, name]));
const NIGHT = '#1b1c22';
const FLOORS = Object.fromEntries(Object.entries(GROUND_COLORS).map(([name, color]) => [name, mix(color, NIGHT, name === 'grass' ? 0.88 : name === 'plank' ? 0.76 : 0.55)]));

// One pixel per tile, scaled up when drawn.
function baseMap(layout) {
  const base = newCanvas(layout.w, layout.h), ctx = base.getContext('2d');
  for (let y = 0; y < layout.h; y++) for (let x = 0; x < layout.w; x++) {
    ctx.fillStyle = FLOORS[NAMES[layout.ground[y * layout.w + x]]] || NIGHT;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = '#5a5f78';
  for (const wall of layout.walls) {
    const flat = wall.side === 'top' || wall.side === 'bottom';
    ctx.fillRect(wall.x, wall.y, flat ? wall.w : 1, flat ? 1 : wall.w);
  }
  return base;
}

const bases = new WeakMap();

export function paintMinimap(canvas, layout, sim, camera, view, selectedId) {
  const ratio = globalThis.devicePixelRatio || 1;
  if (canvas.clientWidth && canvas.width !== Math.round(canvas.clientWidth * ratio)) {
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
  }
  if (!bases.has(layout)) bases.set(layout, baseMap(layout));
  const ctx = canvas.getContext('2d'), { width, height } = canvas;
  const scale = Math.min(width / layout.w, height / layout.h);
  const ox = (width - layout.w * scale) / 2, oy = (height - layout.h * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = FLOORS.grass;
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bases.get(layout), ox, oy, layout.w * scale, layout.h * scale);
  const dot = Math.max(2, Math.round(width / 85));
  const mark = (actor, size, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (actor.x + 0.5) * scale, oy + (actor.y + 0.5) * scale, size, 0, 7);
    ctx.fill();
  };
  const actors = [...sim.actors.values()].filter(a => a.alpha > 0.3);
  for (const status of ['idle', 'working', 'talking']) for (const a of actors) if (a.status === status) mark(a, dot, status === 'idle' ? '#ffffff' : statusColor(status));
  const selected = selectedId && sim.actors.get(selectedId);
  if (selected) { mark(selected, dot * 2, '#ffffff'); mark(selected, dot * 1.4, '#6d6cf0'); }
  const w = view.w / (camera.zoom * TILE) * scale, h = view.h / (camera.zoom * TILE) * scale;
  ctx.strokeStyle = '#ffffffc0';
  ctx.lineWidth = Math.max(1, ratio);
  ctx.strokeRect(ox + camera.x * scale - w / 2, oy + camera.y * scale - h / 2, w, h);
}
