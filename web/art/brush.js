import { Pix, mix } from './pix.js';
import { INK, RAMP, SHADOW } from './palette.js';

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (rand, list) => list[Math.floor(rand() * list.length)];

export const between = (rand, min, max) => min + Math.floor(rand() * (max - min + 1));

// A sprite buffer for a prop: `up` pixels stick out above the footprint, `side` on both sides.
export function sheet(w, h, up = 0, side = 0, down = 4) {
  const p = new Pix(w * 32 + side * 2, h * 32 + up + down);
  return { p, ox: side, oy: up, W: w * 32, H: h * 32 };
}

export const shadow = (p, x, y, w, h) => p.behind(() => p.ellipse(x, y, w, h, SHADOW));

export const softInk = ramp => mix(ramp[4], INK, 0.55);

// Box seen from the front and slightly above: lit top, shaded front, one outline.
export function block(p, x, y, w, h, top, ramp, edge = softInk(ramp), cut = 1) {
  p.box(x, y, w, h, ramp[2], edge, cut);
  p.rect(x + 1, y + 1, w - 2, top, ramp[1]);
  p.rect(x + 1 + cut, y + 1, w - 2 - cut * 2, 1, ramp[0]);
  p.rect(x + 1, y + 1 + top, w - 2, 1, ramp[3]);
  p.rect(x + 1 + cut, y + h - 2, w - 2 - cut * 2, 1, ramp[3]);
  return p;
}

// Leaf along a line. It is widest a third of the way in and has a lit upper half and a mid rib.
export function leaf(p, x0, y0, x1, y1, width, ramp, { rib = true } = {}) {
  const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
  const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  const steps = Math.ceil(len * 2);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const half = width / 2 * Math.sin(Math.PI * Math.pow(t, 0.72));
    for (let k = -half; k <= half; k += 0.5) {
      const up = ny < 0 ? k : -k;
      p.set(Math.round(x0 + (x1 - x0) * t + nx * k), Math.round(y0 + (y1 - y0) * t + ny * k),
        up > half * 0.45 ? ramp[0] : up > -half * 0.3 ? ramp[1] : ramp[2]);
    }
  }
  if (rib) for (let s = 0; s <= steps * 0.8; s++) {
    p.set(Math.round(x0 + (x1 - x0) * s / steps), Math.round(y0 + (y1 - y0) * s / steps), ramp[3]);
  }
}

// One fluffy ball of leaves. Tone borders are scalloped so they read as leaf clusters.
export function puff(p, cx, cy, rx, ry, ramp, rand) {
  const phase = rand() * 6;
  const scallop = (x, y) => Math.abs(((x + (Math.floor(y / 5) % 2) * 3 + 600 + phase) % 7) - 3.5) / 3.5;
  for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    const angle = Math.atan2(dy, dx);
    const edge = 1 + 0.035 * Math.abs(Math.sin(angle * Math.round((rx + ry) / 4) + phase)) * 2 - 0.03;
    const r = Math.hypot(dx, dy);
    if (r > edge) continue;
    const v = dy + dx * 0.32 + scallop(x, y) * 0.24;
    p.set(x, y, r > edge - 1.15 / Math.min(rx, ry) ? ramp[v > -0.35 ? 4 : 3]
      : v < -0.02 ? ramp[1] : v < 0.42 ? ramp[2] : v < 0.86 ? ramp[3] : ramp[4]);
  }
  for (let i = 0; i < rx * ry / 34; i++) {
    const a = rand() * 6.28, d = Math.sqrt(rand()) * 0.72;
    const x = Math.round(cx + Math.cos(a) * d * rx), y = Math.round(cy + Math.sin(a) * d * ry);
    const v = (y - cy) / ry + (x - cx) / rx * 0.32;
    const tone = v < -0.25 ? ramp[0] : v < 0.3 ? ramp[1] : ramp[2];
    p.set(x, y, tone);
    p.set(x + 1, y, tone);
    p.set(x + 2, y + 1, tone);
    p.set(x - 1, y + 1, tone);
  }
}

// Pot with an ellipse of soil. (cx, by) is the bottom centre.
export function pot(p, cx, by, w, h, ramp) {
  const x = cx - (w >> 1), edge = softInk(ramp);
  for (let j = 0; j <= h; j++) {
    const inset = Math.round(Math.pow(Math.min(j, h - 1) / h, 1.6) * w * 0.2);
    p.rect(x + inset - (j < h ? 1 : 0), by - h + j, w - inset * 2 + (j < h ? 2 : 0), 1, edge);
  }
  p.round(x - 2, by - h - 3, w + 4, 6, edge, 1);
  for (let j = 0; j < h; j++) {
    const inset = Math.round(Math.pow(j / h, 1.6) * w * 0.2);
    p.rect(x + inset, by - h + j, w - inset * 2, 1, ramp[2]);
    p.rect(x + inset, by - h + j, Math.max(2, w >> 2), 1, ramp[1]);
    p.rect(x + w - inset - Math.max(2, w >> 2), by - h + j, Math.max(2, w >> 2), 1, ramp[3]);
  }
  p.round(x - 1, by - h - 2, w + 2, 4, ramp[1], 1);
  p.rect(x + 1, by - h - 1, w - 2, 2, '#6b4540');
  p.rect(x, by - h + 2, w, 1, ramp[3]);
}

const UI = {
  code: ['#2b3050', ['#ff8fa8', '#8fd8ff', '#ffd76a', '#a5ef9c', '#c7b5ff']],
  mail: ['#7fdcf7', ['#ffffff', '#ffffff', '#3390e0', '#d8f6ff']],
  night: ['#3a3d86', ['#ff94bd', '#b5efff', '#ffdc62', '#939df0']],
  term: ['#23263b', ['#ff9f4c', '#dfe7f0', '#75d966', '#dfe7f0']],
  chart: ['#fbfbff', ['#6d76d8', '#f8689f', '#4cc1ad', '#ffc64f']],
};

export const SCREENS = Object.keys(UI);

// Paints app windows as a small buffer, so that angled screens can shear it.
export function screenPix(w, h, kind, rand) {
  const p = new Pix(w, h);
  const [bg, tones] = UI[kind];
  p.rect(0, 0, w, h, bg);
  if (kind === 'chart') {
    p.rect(1, 1, w - 2, 1, '#ccd3e3');
    for (let x = 2, i = 0; x < w - 3; x += 4, i++) {
      const bar = between(rand, 2, Math.max(2, h - 5));
      p.rect(x, h - 1 - bar, 3, bar, tones[i % tones.length]);
    }
  } else if (kind === 'mail' || kind === 'night') {
    p.rect(0, 0, w, 1, mix(bg, '#ffffff', 0.45));
    const half = Math.floor(w * 0.46);
    p.rect(2, 3, half, h - 6, tones[0]).rect(half + 4, 2, w - half - 6, Math.ceil(h / 3), tones[1]);
    p.rect(3, 5, half - 3, 1, tones[2]).rect(3, 7, half - 5, 1, bg);
    p.rect(half + 4, h - 5, w - half - 7, 2, tones[2]);
  } else {
    for (let y = 2; y < h - 1; y += 2) {
      let x = 2 + (kind === 'code' ? between(rand, 0, 2) * 2 : 0);
      for (let n = between(rand, 1, 3); n > 0 && x < w - 3; n--) {
        const len = Math.min(between(rand, 2, 7), w - 2 - x);
        p.rect(x, y, len, 1, pick(rand, tones));
        x += len + 1;
      }
    }
  }
  p.inside(() => { for (let k = 0; k < 3; k++) p.line(w - 5 + k, 0, w - 5 + k - Math.min(4, h), Math.min(4, h), '#ffffff30'); });
  return p;
}

export function bookRow(p, x, y, w, h, rand, tones) {
  for (let i = x; i < x + w - 1;) {
    if (rand() < 0.09) { i += 2; continue; }
    const bw = Math.min(between(rand, 2, 4), x + w - i);
    const bh = h - between(rand, 0, Math.min(3, h - 3));
    const tone = pick(rand, tones);
    p.rect(i, y + h - bh, bw, bh, tone);
    p.rect(i, y + h - bh, 1, bh, mix(tone, '#ffffff', 0.35));
    if (bw > 2) p.rect(i, y + h - bh + 2, bw, 1, mix(tone, '#ffffff', 0.55));
    p.rect(i + bw - 1, y + h - bh + 1, 1, bh - 1, mix(tone, INK, 0.3));
    i += bw;
  }
}

