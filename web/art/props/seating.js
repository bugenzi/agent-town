import { mix } from '../pix.js';
import { INK, RAMP, SHADOW } from '../palette.js';
import { pick, random, shadow, sheet, softInk } from '../brush.js';

const CLOTH = { blue: RAMP.blue, coral: RAMP.coral, orange: RAMP.orange, purple: RAMP.purple, teal: RAMP.teal, pink: RAMP.pink, sand: RAMP.wood, slate: RAMP.slate, red: RAMP.red, green: RAMP.leaf, yellow: RAMP.yellow };
const cloth = (variant, rand, names) => CLOTH[variant] || CLOTH[pick(rand, names)];

export function chair({ w, h, variant, seed, dir }) {
  const rand = random(seed);
  const { p, ox, oy } = sheet(w, h, 14, 2);
  const cx = ox + (w * 32 >> 1);
  if (variant === 'wood') return { pix: woodChair(p, cx, oy, dir, rand), ox, oy };
  const r = cloth(variant, rand, ['slate']);
  const edge = INK;
  shadow(p, cx - 12, oy + 14, 24, 12);
  if (dir === 'left' || dir === 'right') {
    const s = dir === 'right' ? 1 : -1, at = (dx, dw) => (s > 0 ? cx + dx : cx - dx - dw);
    p.rect(cx - 1, oy + 15, 3, 5, r[4]).box(cx - 8, oy + 19, 17, 4, r[3], edge, 1);
    p.box(at(-9, 19), oy + 9, 19, 8, r[2], edge, 2).rect(at(-7, 15), oy + 10, 15, 2, r[1]);
    p.box(at(-11, 7), oy - 9, 7, 22, r[2], edge, 2).rect(at(-9, 2), oy - 7, 2, 16, r[1]);
    p.box(at(-4, 11), oy + 5, 11, 4, r[1], edge, 1);
  } else if (dir === 'down') {
    p.rect(cx - 1, oy + 16, 3, 5, r[4]).box(cx - 9, oy + 19, 18, 4, r[3], edge, 1);
    p.box(cx - 10, oy - 9, 20, 19, r[2], edge, 3).round(cx - 7, oy - 7, 14, 12, r[1], 2).rect(cx - 5, oy - 7, 10, 1, r[0]);
    p.box(cx - 11, oy + 7, 22, 11, r[2], edge, 2).rect(cx - 9, oy + 8, 18, 4, r[1]);
    p.box(cx - 14, oy + 3, 5, 10, r[3], edge, 1).box(cx + 9, oy + 3, 5, 10, r[3], edge, 1).rect(cx - 13, oy + 4, 3, 2, r[1]).rect(cx + 10, oy + 4, 3, 2, r[1]);
  } else {
    p.rect(cx - 1, oy + 15, 3, 5, r[4]).box(cx - 9, oy + 18, 18, 5, r[3], edge, 1).rect(cx - 7, oy + 19, 4, 1, r[1]).rect(cx + 3, oy + 19, 4, 1, r[1]);
    p.box(cx - 13, oy + 1, 5, 11, r[3], edge, 1).box(cx + 8, oy + 1, 5, 11, r[3], edge, 1).rect(cx - 12, oy + 2, 3, 2, r[1]).rect(cx + 9, oy + 2, 3, 2, r[1]);
    p.box(cx - 10, oy - 2, 20, 18, r[2], edge, 3).round(cx - 8, oy, 16, 13, r[3], 2).round(cx - 7, oy + 1, 14, 5, r[2], 1).rect(cx - 6, oy - 1, 12, 1, r[0]);
    p.rect(cx - 5, oy + 8, 10, 1, r[4]).rect(cx - 5, oy + 10, 10, 1, r[4]);
  }
  return { pix: p, ox, oy };
}

function woodChair(p, cx, oy, dir, rand) {
  const r = RAMP.wood, e = softInk(RAMP.walnut), c = cloth(null, rand, ['blue', 'coral', 'teal']);
  shadow(p, cx - 11, oy + 15, 22, 10);
  if (dir === 'left' || dir === 'right') {
    const s = dir === 'right' ? 1 : -1, at = (dx, dw) => (s > 0 ? cx + dx : cx - dx - dw);
    p.box(at(-9, 4), oy + 14, 4, 9, r[3], e, 0).box(at(7, 4), oy + 14, 4, 9, r[3], e, 0);
    p.box(at(-10, 21), oy + 6, 21, 10, r[2], e, 1).rect(at(-8, 17), oy + 7, 17, 5, c[2]).rect(at(-8, 17), oy + 7, 17, 1, c[1]);
    p.box(at(-11, 5), oy - 10, 5, 26, r[2], e, 1).rect(at(-10, 1), oy - 9, 1, 23, r[0]);
  } else if (dir === 'down') {
    p.box(cx - 10, oy + 14, 4, 9, r[3], e, 0).box(cx + 6, oy + 14, 4, 9, r[3], e, 0);
    p.box(cx - 10, oy - 10, 20, 18, r[2], e, 2).rect(cx - 7, oy - 7, 14, 5, r[3]).rect(cx - 7, oy, 14, 4, r[3]).rect(cx - 8, oy - 9, 16, 1, r[0]);
    p.box(cx - 11, oy + 6, 22, 10, r[2], e, 1).rect(cx - 9, oy + 7, 18, 5, c[2]).rect(cx - 9, oy + 7, 18, 1, c[1]);
  } else {
    p.box(cx - 10, oy + 13, 4, 10, r[3], e, 0).box(cx + 6, oy + 13, 4, 10, r[3], e, 0);
    p.box(cx - 11, oy - 2, 22, 18, r[2], e, 2).rect(cx - 9, oy - 1, 18, 1, r[0]).rect(cx - 8, oy + 3, 16, 3, r[3]).rect(cx - 8, oy + 8, 16, 4, r[3]);
  }
  return p;
}

// A sofa seen from the front, from behind or from the side, for any footprint.
export function sofa({ w, h, variant, seed, dir }, names = ['coral', 'blue', 'sand', 'teal']) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 14);
  const r = cloth(variant, rand, names);
  const e = softInk(r), bottom = oy + H - 2;
  p.behind(() => p.rect(2, bottom - 1, W - 4, 4, SHADOW));
  const cushions = Math.max(1, Math.round((W - 14) / 27));
  const inner = W - 14;
  if (dir === 'left' || dir === 'right') sideSofa(p, r, e, W, H, oy, dir);
  else if (dir === 'up') {
    // Kept low, so the heads of the people on it stay visible above the back rest.
    const low = oy + H + 1, top = low - 20;
    for (const x of [4, W - 8]) p.rect(x, low - 1, 4, 3, INK);
    p.box(5, top, W - 10, 12, r[1], e, 2).rect(7, top + 1, W - 14, 1, r[0]);
    for (let i = 1; i < cushions; i++) p.rect(7 + Math.round(i * inner / cushions), top + 1, 1, 4, r[3]);
    p.box(1, top + 5, W - 2, 15, r[2], e, 2).rect(3, top + 6, W - 6, 2, r[1]).rect(3, low - 4, W - 6, 2, r[3]);
    p.box(0, top + 1, 8, 18, r[2], e, 2).box(W - 8, top + 1, 8, 18, r[2], e, 2).rect(2, top + 2, 4, 3, r[0]).rect(W - 6, top + 2, 4, 3, r[0]);
  } else {
    const top = oy - 9, seat = top + 15;
    for (const x of [4, W - 8]) p.rect(x, bottom - 2, 4, 3, INK);
    p.box(4, top, W - 8, 24, r[2], e, 2);
    for (let i = 0; i < cushions; i++) {
      const x = 7 + Math.round(i * inner / cushions), cw = Math.round(inner / cushions);
      p.box(x - (i ? 1 : 0), top + 1, cw + (i ? 1 : 0), 16, r[2], r[3], 2).rect(x + 2, top + 2, cw - 5, 2, r[1]);
      for (let k = 6; k < cw - 4; k += 6) p.set(x + k, top + 7, r[3]).set(x + k, top + 11, r[3]);
      p.box(x - (i ? 1 : 0), seat, cw + (i ? 1 : 0), bottom - seat - 5, r[1], r[3], 2).rect(x + 2, seat + 1, cw - 5, 2, r[0]);
    }
    p.rect(3, bottom - 7, W - 6, 4, r[2]).rect(3, bottom - 4, W - 6, 1, r[3]).rect(3, bottom - 3, W - 6, 1, e);
    for (const x of [0, W - 8]) {
      p.box(x, top + 7, 8, bottom - top - 9, r[2], e, 2).rect(x + 2, top + 8, 4, 9, r[1]).rect(x + 2, top + 8, 4, 1, r[0]).rect(x + 1, bottom - 7, 6, 4, r[3]);
    }
    if (W >= 60) {
      const pillow = pick(rand, [RAMP.yellow, RAMP.indigo, RAMP.teal, RAMP.pink].filter(x => x !== r));
      const px = pick(rand, [8, W - 21]);
      p.box(px, seat - 7, 13, 13, pillow[1], softInk(pillow), 2).rect(px + 3, seat - 5, 7, 1, pillow[0]).line(px + 3, seat + 2, px + 9, seat - 3, pillow[2]);
    }
  }
  return { pix: p, ox, oy };
}

function sideSofa(p, r, e, W, H, oy, dir) {
  const flip = dir === 'left', at = (x, w) => (flip ? W - x - w : x);
  const top = oy - 8, bottom = oy + H - 2;
  for (const y of [bottom - 2]) for (const x of [4, W - 8]) p.rect(x, y, 4, 3, INK);
  p.box(at(1, W - 3), top + 6, W - 3, bottom - top - 8, r[2], e, 2);
  const count = Math.max(1, Math.round(H / 32)), span = (bottom - top - 26) / count;
  for (let i = 0; i < count; i++) p.box(at(10, W - 13), Math.round(top + 14 + i * span), W - 13, Math.round(span) + 1, r[1], r[3], 2).rect(at(13, W - 19), Math.round(top + 15 + i * span), W - 19, 2, r[0]);
  p.box(at(0, 11), top, 11, bottom - top - 3, r[2], e, 3).rect(at(2, 3), top + 2, 3, bottom - top - 8, r[1]).rect(at(2, 7), top + 1, 7, 1, r[0]);
  p.box(at(4, W - 6), top + 7, W - 6, 8, r[2], e, 2).rect(at(6, W - 10), top + 8, W - 10, 2, r[0]);
  p.box(at(4, W - 6), bottom - 13, W - 6, 11, r[2], e, 2).rect(at(6, W - 10), bottom - 12, W - 10, 2, r[0]).rect(at(5, W - 8), bottom - 6, W - 8, 3, r[3]);
}

export const armchair = spec => (spec.variant === 'beanbag' ? beanbag(spec) : sofa(spec, ['orange', 'teal', 'purple', 'yellow', 'pink']));

function beanbag({ w, h, seed }) {
  const rand = random(seed);
  const { p, ox, oy } = sheet(w, h, 6);
  const r = cloth(null, rand, ['blue', 'pink', 'purple', 'teal', 'orange']);
  shadow(p, 3, oy + 16, 27, 14);
  p.ellipse(3, oy, 26, 26, softInk(r)).ellipse(4, oy + 1, 24, 24, r[3]).ellipse(4, oy + 1, 23, 20, r[2]).ellipse(6, oy + 2, 16, 11, r[1]).ellipse(12, oy + 7, 9, 6, r[3]).ellipse(12, oy + 6, 8, 5, r[2]);
  return { pix: p, ox, oy };
}

export function bench({ w, h, seed, dir }) {
  const { p, ox, oy, W, H } = sheet(w, h, 8);
  const r = RAMP.wood, e = softInk(RAMP.walnut), bottom = oy + H - 6;
  p.behind(() => p.rect(3, bottom + 1, W - 6, 3, SHADOW));
  for (const x of [4, W - 9]) p.box(x, bottom - 9, 5, 11, r[3], e, 0);
  const slats = y => p.box(1, y, W - 2, 6, r[2], e, 1).rect(2, y + 1, W - 4, 1, r[0]).box(1, y + 7, W - 2, 6, r[2], e, 1).rect(2, y + 8, W - 4, 1, r[1]);
  if (dir !== 'up') slats(oy - 5);
  p.box(0, bottom - 16, W, 11, r[1], e, 1).rect(1, bottom - 15, W - 2, 1, r[0]).rect(1, bottom - 11, W - 2, 1, r[3]).rect(1, bottom - 7, W - 2, 1, r[3]);
  for (let x = 6 + seed % 9; x < W - 8; x += 17) p.rect(x, bottom - 13, 5, 1, mix(r[1], r[3], 0.4));
  if (dir === 'up') slats(bottom - 14);
  return { pix: p, ox, oy };
}
