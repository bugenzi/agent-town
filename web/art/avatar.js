import { hash } from './brush.js';
import { newCanvas, pixToCanvas } from './canvas.js';
import { CELL, drawFigure } from './avatar/figure.js';
import { lookFor } from './avatar/look.js';
import { Pix } from './pix.js';

export { HAIR_STYLES } from './avatar/hair.js';
export { lookFor, CELL };

const MAX_AGENTS = 400;
const sheets = new Map();

export function poseOf({ step = 0, moving = false, seated = false }) {
  if (seated) return 'sit';
  if (!moving) return 'stand';
  return ['stand', 'strideA', 'stand', 'strideB'][Math.floor(step) % 4];
}

export function avatarPix(agent, dir, pose, { blink = false, halo = null, ...changes } = {}) {
  const pix = drawFigure({ ...lookFor(agent), ...changes }, dir === 'left' ? 'right' : dir, pose, { blink });
  if (halo) pix.outline(halo);
  return dir === 'left' ? new Pix(pix.w, pix.h).blit(pix, 0, 0, { flip: true }) : pix;
}

// Frames are painted on first use. The least recently used agents are dropped, so that a long
// replay over thousands of agents does not keep all their sprites.
function frameFor(agent, dir, pose, blink, halo) {
  const key = `${agent.id}|${agent.rootId}|${agent.type}`;
  let sheet = sheets.get(key);
  if (sheet) sheets.delete(key);
  else sheet = new Map();
  sheets.set(key, sheet);
  if (sheets.size > MAX_AGENTS) sheets.delete(sheets.keys().next().value);
  const name = `${dir}|${pose}|${blink}|${halo}`;
  if (!sheet.has(name)) sheet.set(name, pixToCanvas(avatarPix(agent, dir, pose, { blink, halo })));
  return sheet.get(name);
}

// (x, y) is the point between the feet, in the pixels of ctx.
export function drawAvatar(ctx, agent, { dir = 'down', step = 0, moving = false, seated = false, blink = false, halo = null }, x, y, scale = 1) {
  const image = frameFor(agent, dir, poseOf({ step, moving, seated }), blink, halo);
  ctx.drawImage(image, Math.round(x - CELL.cx * scale), Math.round(y - CELL.foot * scale), Math.round(CELL.w * scale), Math.round(CELL.h * scale));
}

const BACKDROPS = ['#d9ddff', '#ffdfe9', '#d4f1e6', '#ffe9c9', '#e6dcff', '#d3edff', '#ffe0d2'];

// Head and shoulders. Art pixels keep a whole-number size, so the crop changes a little with sizePx.
export function portrait(agent, sizePx) {
  const canvas = newCanvas(sizePx, sizePx);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BACKDROPS[hash(`family:${agent.rootId}`) % BACKDROPS.length];
  ctx.fillRect(0, 0, sizePx, sizePx);
  const scale = Math.max(1, Math.round(sizePx / 31));
  const middle = agent.kind === 'subagent' ? 27 : 24;
  const image = frameFor(agent, 'down', 'stand', false, null);
  ctx.drawImage(image, Math.round(sizePx / 2 - CELL.cx * scale), Math.round(sizePx / 2 - middle * scale), CELL.w * scale, CELL.h * scale);
  return canvas;
}
