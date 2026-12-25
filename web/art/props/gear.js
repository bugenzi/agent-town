import { mix } from '../pix.js';
import { INK, RAMP, SHADOW } from '../palette.js';
import { between, leaf, pick, random, screenPix, shadow, sheet, softInk } from '../brush.js';
import { items } from './desk.js';

export function roundTable({ w, h, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 8);
  const r = pick(rand, [RAMP.wood, RAMP.wood, RAMP.white]), e = softInk(r === RAMP.white ? RAMP.steel : RAMP.walnut);
  const tw = W - 4, th = Math.round(Math.min(H * 0.82, tw * 0.72)), y = oy + ((H - th) >> 1) - 6;
  shadow(p, 4, y + 10, W - 8, th + 2);
  const leg = r === RAMP.white ? RAMP.steel : RAMP.walnut;
  for (const x of [Math.round(W * 0.26), Math.round(W * 0.7)]) p.rect(x, y + th - 5, 4, 10, leg[3]).rect(x, y + th - 5, 1, 10, leg[2]);
  p.ellipse(2, y + 3, tw, th, e).ellipse(3, y + 2, tw - 2, th - 1, r[3]).ellipse(2, y, tw, th, e).ellipse(3, y + 1, tw - 2, th - 2, r[1]);
  p.inside(() => p.ellipse(6, y + 2, tw - 10, th - 7, mix(r[1], r[0], 0.5)));
  if (r !== RAMP.white) p.rect(tw * 0.3 | 0, y + (th * 0.42 | 0), tw * 0.3 | 0, 1, r[2]).rect(tw * 0.48 | 0, y + (th * 0.66 | 0), tw * 0.28 | 0, 1, r[2]);
  const cy = y + Math.round(th * 0.62);
  if (W >= 56) {
    items.mug(p, Math.round(W * 0.66), cy - 2, rand);
    items[pick(rand, ['book', 'papers', 'snack', 'sprout'])](p, Math.round(W * 0.36), cy + 4, rand);
  } else items[pick(rand, ['mug', 'snack', 'sprout'])](p, W >> 1, cy + 2, rand);
  return { pix: p, ox, oy };
}

export function lamp({ w, h, variant, seed }) {
  const { p, ox, oy, H } = sheet(w, h, 34, 4);
  const cx = ox + 16, by = oy + H - 5, r = RAMP.orange, e = softInk(RAMP.slate);
  shadow(p, cx - 9, by - 4, 19, 8);
  p.ellipse(cx - 8, by - 5, 16, 7, e).ellipse(cx - 7, by - 5, 14, 5, RAMP.slate[1]);
  p.rect(cx - 1, by - 46, 3, 43, RAMP.slate[2]).rect(cx - 1, by - 46, 1, 43, RAMP.slate[0]);
  if (variant === 'bulbs' || (!variant && seed % 2)) {
    [[-8, -52], [7, -48], [-7, -38], [9, -35], [0, -57], [-6, -25], [7, -23]].forEach(([dx, dy]) => {
      p.line(cx, by + dy + 7, cx + dx, by + dy + 2, RAMP.slate[2]);
      p.behind(() => p.ellipse(cx + dx - 6, by + dy - 6, 13, 13, '#ffe9a840'));
      p.ellipse(cx + dx - 3, by + dy - 3, 7, 7, RAMP.yellow[3]).ellipse(cx + dx - 2, by + dy - 2, 5, 5, '#fff3c4').set(cx + dx - 1, by + dy - 1, '#ffffff');
    });
  } else {
    p.behind(() => p.ellipse(cx - 18, by - 60, 37, 34, '#ffe9a838'));
    for (let j = 0; j < 15; j++) {
      const half = 6 + Math.round(j * 0.42);
      p.rect(cx - half, by - 58 + j, half * 2 + 1, 1, r[1]).rect(cx - half, by - 58 + j, half, 1, RAMP.yellow[1]).rect(cx - half + 2, by - 58 + j, 3, 1, RAMP.yellow[0]);
      p.set(cx - half - 1, by - 58 + j, softInk(r)).set(cx + half + 1, by - 58 + j, softInk(r));
    }
    p.rect(cx - 6, by - 59, 13, 1, softInk(r)).rect(cx - 12, by - 43, 25, 1, softInk(r)).rect(cx - 11, by - 44, 23, 1, r[2]);
  }
  return { pix: p, ox, oy };
}

export function whiteboard({ w, h, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 14);
  const y = oy - 11, bh = Math.min(34, H + 4);
  for (const x of [5, W - 8]) p.rect(x, y + bh - 2, 3, H - bh + 11, RAMP.steel[3]).rect(x, y + bh - 2, 1, H - bh + 11, RAMP.steel[1]);
  p.behind(() => p.rect(3, oy + H - 4, W - 6, 3, SHADOW));
  p.box(1, y, W - 2, bh, '#fbfbff', RAMP.steel[4], 1).frame(2, y + 1, W - 4, bh - 2, RAMP.steel[1]);
  const tones = [RAMP.blue[2], RAMP.red[2], RAMP.leaf[3], RAMP.purple[2]];
  p.frame(7, y + 6, 12, 7, tones[0]).line(19, y + 9, 26, y + 9, tones[1]).line(24, y + 7, 26, y + 9, tones[1]).line(24, y + 11, 26, y + 9, tones[1]);
  p.frame(28, y + 5, Math.min(13, W - 34), 9, tones[2]);
  for (let i = 0; i < 4; i++) p.rect(8, y + 17 + i * 3, between(rand, 8, Math.max(9, (W >> 1) - 10)), 1, i ? '#94a5ba' : tones[3]);
  for (let i = 0; i < Math.floor(W / 24); i++) p.rect(W - 14 - i * 11, y + 18 + (i % 2) * 3, 7, 7, pick(rand, [RAMP.yellow[1], RAMP.pink[1], RAMP.sky[1], RAMP.leaf[0]])).rect(W - 13 - i * 11, y + 20 + (i % 2) * 3, 5, 1, '#6f8199');
  p.box((W >> 1) - 10, y + bh - 2, 20, 4, RAMP.steel[1], RAMP.steel[4], 0).rect((W >> 1) - 7, y + bh - 2, 4, 1, tones[0]).rect((W >> 1), y + bh - 2, 4, 1, tones[1]);
  return { pix: p, ox, oy };
}

const SCENES = { map: ['map'], landscape: ['hills', 'sunset'], abstract: ['shapes', 'waves'], botanical: ['fern'], ship: ['sea'] };

export function painting({ w, h, variant, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 10);
  const big = h > 1;
  const ph = big ? 38 : Math.min(H + 2, 30), pw = W - (big ? 12 : 6), x = (W - pw) >> 1, y = big ? oy + 11 : oy - 4;
  const frame = pick(rand, [RAMP.wood, RAMP.walnut, RAMP.slate]);
  p.behind(() => p.rect(x + 2, y + ph - 1, pw - 2, 3, SHADOW));
  p.box(x, y, pw, ph, frame[2], softInk(frame), 0).rect(x + 1, y + 1, pw - 2, 1, frame[0]).rect(x + 1, y + 1, 1, ph - 2, frame[1]);
  const ix = x + 3, iy = y + 3, iw = pw - 6, ih = ph - 6;
  const kind = pick(rand, SCENES[variant] || ['hills', 'shapes', 'sea', 'sunset', 'waves', 'fern']);
  p.rect(ix, iy, iw, ih, '#fbfbff');
  const clip = (cx, cy, cw, ch, c) => {
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const dx = (i + 0.5) / cw * 2 - 1, dy = (j + 0.5) / ch * 2 - 1;
      const X = cx + i, Y = cy + j;
      if (dx * dx + dy * dy <= 1 && X >= ix && X < ix + iw && Y >= iy && Y < iy + ih) p.set(X, Y, c);
    }
  };
  if (kind === 'map') {
    worldMap(p, ix, iy, iw, ih);
  } else if (kind === 'hills') {
    p.rect(ix, iy, iw, ih, RAMP.sky[1]);
    clip(ix + iw - 10, iy + 2, 7, 7, RAMP.yellow[1]);
    clip(ix - 6, iy + (ih * 0.4 | 0), iw * 0.8 | 0, ih * 1.4 | 0, RAMP.indigo[1]);
    clip(ix + (iw * 0.4 | 0), iy + (ih * 0.55 | 0), iw * 0.9 | 0, ih * 1.4 | 0, RAMP.teal[2]);
    clip(ix - 8, iy + (ih * 0.7 | 0), iw, ih, RAMP.leaf[2]);
  } else if (kind === 'fern') {
    p.rect(ix, iy, iw, ih, '#fff4e2');
    const fx = ix + (iw >> 1), fy = iy + ih - 2;
    for (const [dx, dy] of [[-7, -9], [7, -10], [-6, -17], [6, -18], [0, -23]]) leaf(p, fx, fy + Math.round(dy * 0.35), fx + dx, Math.max(iy + 1, fy + dy), 6, RAMP.pine);
    p.rect(fx, fy - 8, 1, 8, RAMP.pine[4]);
  } else if (kind === 'shapes') {
    clip(ix - 4, iy + (ih >> 1), 18, 18, RAMP.orange[1]);
    clip(ix + iw - 12, iy + 2, 9, 9, RAMP.indigo[2]);
    p.rect(ix + (iw >> 1) - 2, iy + 3, 5, 5, RAMP.pink[1]).rect(ix + iw - 10, iy + ih - 5, 8, 1, INK).rect(ix + iw - 10, iy + ih - 3, 5, 1, INK);
  } else if (kind === 'sea') {
    p.rect(ix, iy, iw, ih, RAMP.sky[0]).rect(ix, iy + (ih * 0.55 | 0), iw, Math.ceil(ih * 0.45), RAMP.blue[2]).rect(ix, iy + (ih * 0.55 | 0), iw, 1, RAMP.blue[0]);
    const bx = ix + (iw >> 1);
    p.poly([[bx, iy + 3], [bx + 7, iy + (ih * 0.55 | 0)], [bx, iy + (ih * 0.55 | 0)]], '#ffffff').poly([[bx - 1, iy + 6], [bx - 1, iy + (ih * 0.55 | 0)], [bx - 5, iy + (ih * 0.55 | 0)]], RAMP.coral[1]).rect(bx - 6, iy + (ih * 0.55 | 0) + 1, 14, 3, RAMP.walnut[2]);
  } else if (kind === 'sunset') {
    for (let j = 0; j < ih; j++) p.rect(ix, iy + j, iw, 1, mix(RAMP.purple[1], RAMP.yellow[1], j / ih));
    clip(ix + (iw >> 1) - 6, iy + (ih * 0.42 | 0), 12, 12, '#fff6d8');
    p.rect(ix, iy + (ih * 0.78 | 0), iw, Math.ceil(ih * 0.22), RAMP.purple[4]);
  } else {
    [RAMP.sky[1], RAMP.sky[2], RAMP.blue[2], RAMP.blue[3]].forEach((c, k) => {
      for (let i = 0; i < iw; i++) { const t = Math.round((0.18 + k * 0.22) * ih + Math.sin(i / 4 + k * 1.7) * 2); p.rect(ix + i, iy + Math.max(0, t), 1, ih - Math.max(0, t), c); }
    });
  }
  return { pix: p, ox, oy };
}

// Rough continents on a 40 x 16 grid, stretched to the frame.
const EARTH = [
  '..........###...........................',
  '..#######.####......##...##########.....',
  '.##########.#.....###############.####..',
  '..########..#....################.##....',
  '....######.......####.###########.#.....',
  '.....#####.......##.#..##########.......',
  '.....###........######..########........',
  '......##.#......#######.###.##..#.......',
  '........##.....#########.#...#..........',
  '.........####...########......#.##......',
  '.........######...#####........#.###....',
  '..........#####....####..........##.....',
  '..........####.....####.#.......#####...',
  '..........###.......##.#........######..',
  '..........##........#............###.#..',
  '..........#.............................',
];

function worldMap(p, x, y, w, h) {
  p.rect(x, y, w, h, RAMP.sky[1]);
  const land = (i, j) => EARTH[Math.floor(j * 16 / h)]?.[Math.floor(i * 40 / w)] === '#';
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (land(i, j)) p.set(x + i, y + j, land(i, j - 1) ? RAMP.leaf[1] : RAMP.leaf[0]);
    else if (land(i, j - 1)) p.set(x + i, y + j, RAMP.sky[3]);
  }
  for (const [u, v] of [[0.2, 0.3], [0.5, 0.25], [0.74, 0.36], [0.86, 0.72], [0.3, 0.66]]) {
    const px = x + Math.round(u * w), py = y + Math.round(v * h);
    p.rect(px - 1, py - 4, 3, 3, RAMP.red[2]).set(px, py - 1, RAMP.red[3]).set(px, py, RAMP.red[4]).set(px - 1, py - 4, RAMP.red[0]);
  }
}

export function windowPane({ w, h, seed }) {
  const { p, ox, oy, W, H } = sheet(w, h, 12);
  const rand = random(seed);
  const y = h > 1 ? oy + 9 : oy - 8, wh = h > 1 ? 42 : Math.min(H + 4, 36);
  p.box(1, y, W - 2, wh, '#3d435e', INK, 1).rect(2, y + 1, W - 4, 1, '#7d88a0');
  const cols = Math.max(1, Math.round(W / 26)), cw = (W - 4) / cols;
  for (let c = 0; c < cols; c++) for (const [ry, rh] of [[3, 10], [15, wh - 18]]) {
    const x0 = Math.round(3 + c * cw), x1 = Math.round(3 + (c + 1) * cw) - 2;
    for (let j = 0; j < rh; j++) p.rect(x0, y + ry + j, x1 - x0, 1, mix('#7fdcf7', '#c9f6f5', (ry + j) / wh));
    for (let k = 0; k < 4; k++) for (let j = 0; j < rh; j++) {
      const x = x0 + ((x1 - x0) >> 1) + k + 3 - j;
      if (x >= x0 && x < x1) p.set(x, y + ry + j, '#ffffff66');
    }
    p.rect(x0, y + ry, x1 - x0, 1, '#4fb8e2');
    if (rh > 12 && rand() < 0.6) p.rect(x0 + 2, y + ry + rh - 6, 7, 2, '#ffffffb0').rect(x0 + 4, y + ry + rh - 8, 4, 2, '#ffffffb0');
  }
  p.box(0, y + wh - 2, W, 4, '#ccd3e3', '#6f8199', 0).rect(1, y + wh - 1, W - 2, 1, '#ffffff');
  return { pix: p, ox, oy };
}

export function waterCooler({ w, h }) {
  const { p, ox, oy, H } = sheet(w, h, 22);
  const cx = 16, by = oy + H - 4, b = RAMP.blue;
  shadow(p, cx - 11, by - 4, 23, 8);
  p.box(cx - 10, by - 24, 20, 24, RAMP.white[2], RAMP.steel[4], 1).rect(cx - 9, by - 23, 18, 3, '#ffffff').rect(cx - 9, by - 23, 3, 22, '#fbfbff').rect(cx + 6, by - 20, 3, 19, RAMP.white[3]);
  p.box(cx - 6, by - 17, 12, 8, '#4c546f', INK, 0).rect(cx - 4, by - 16, 2, 3, b[1]).rect(cx + 2, by - 16, 2, 3, RAMP.red[1]).rect(cx - 5, by - 10, 10, 1, '#7d88a0');
  p.box(cx - 9, by - 46, 18, 23, b[1], b[4], 3).ellipse(cx - 7, by - 46, 14, 6, RAMP.sky[1]).rect(cx - 7, by - 41, 3, 15, RAMP.sky[0]).rect(cx + 5, by - 41, 3, 15, b[2]);
  p.rect(cx - 8, by - 36, 16, 1, b[2]).rect(cx - 8, by - 30, 16, 1, b[2]).set(cx + 1, by - 34, '#ffffff').set(cx + 3, by - 38, '#ffffff').rect(cx - 4, by - 25, 8, 3, b[3]);
  return { pix: p, ox, oy };
}

export function pingpong({ w, h }) {
  const { p, ox, oy, W, H } = sheet(w, h, 10, 4);
  const g = RAMP.leaf, x = ox + 2, y = oy - 5, tw = W - 4, th = H - 4, floor = oy + H - 1;
  p.behind(() => p.rect(x + 1, floor - 1, tw, 4, SHADOW));
  p.rect(x + 2, y + th, tw - 4, floor - y - th, '#2a2d4570');
  for (const lx of [x + 4, x + tw - 8]) p.rect(lx, y + th, 4, floor - y - th + 1, RAMP.walnut[3]);
  p.box(x, y, tw, th + 3, '#fbfbff', softInk(RAMP.steel), 1).rect(x + 1, y + th - 1, tw - 2, 3, '#a4aec8');
  p.rect(x + 3, y + 3, tw - 6, th - 7, '#3f9d72').rect(x + 3, y + 3, tw - 6, 2, '#59b888').rect(x + 3, y + 3, 1, th - 7, '#59b888');
  if (w > h) {
    p.rect(x + 3, y + (th >> 1) - 2, tw - 6, 1, '#fbfbff');
    const nx = x + (tw >> 1) - 1;
    p.rect(nx - 1, y - 4, 4, th + 5, INK).rect(nx, y - 3, 2, th + 3, '#dfe5f1');
    for (let j = 0; j < th; j += 2) p.set(nx + 1, y - 2 + j, '#94a5ba');
  } else {
    p.rect(x + (tw >> 1), y + 3, 1, th - 7, '#fbfbff');
    const ny = y + (th >> 1) - 5;
    p.rect(x - 3, ny - 1, tw + 6, 9, '#3d435ecc').rect(x - 3, ny - 2, tw + 6, 2, '#fbfbff');
    for (let i = 0; i < tw + 4; i += 2) for (let j = 0; j < 6; j += 2) p.set(x - 2 + i, ny + 1 + j, '#94a5ba');
    p.rect(x - 4, ny - 3, 3, 13, INK).rect(x + tw + 1, ny - 3, 3, 13, INK);
  }
  p.ellipse(x + 7, y + 8, 9, 9, RAMP.red[4]).ellipse(x + 8, y + 9, 7, 7, RAMP.red[2]).line(x + 14, y + 15, x + 17, y + 18, RAMP.wood[3]);
  p.rect(x + tw - 14, y + th - 17, 3, 3, '#ffffff').set(x + tw - 12, y + th - 14, '#2a6e55');
  return { pix: p, ox, oy };
}

export function serverRack({ w, h, seed, frame = 0 }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 30);
  p.behind(() => p.rect(2, oy + H - 1, W - 3, 3, SHADOW));
  const units = Math.max(1, Math.round(W / 32));
  for (let u = 0; u < units; u++) {
    const x = Math.round(u * W / units), dw = Math.round(W / units), y = oy - 27, full = H + 25;
    p.box(x, y, dw, full, '#3b4159', INK, 1).rect(x + 1, y + 1, dw - 2, 7, '#636d87').rect(x + 1, y + 1, dw - 2, 1, '#94a5ba');
    p.rect(x + 3, y + 10, dw - 6, full - 14, '#23263b');
    for (let j = 0; j < Math.floor((full - 15) / 7); j++) {
      const sy = y + 11 + j * 7;
      p.rect(x + 4, sy, dw - 8, 6, j % 3 === 2 ? '#5f6985' : '#4c546f').rect(x + 4, sy, dw - 8, 1, '#7d88a0');
      for (let k = 0; k < 3; k++) {
        const on = (between(rand, 0, 5) + frame) % 3 !== 0;
        p.rect(x + 6 + k * 3, sy + 2, 2, 2, on ? pick(rand, [RAMP.leaf[1], RAMP.leaf[1], RAMP.sky[2], RAMP.orange[1]]) : '#2f3349');
      }
      for (let k = x + 17; k < x + dw - 6; k += 2) p.rect(k, sy + 2, 1, 3, '#2f3349');
    }
  }
  return { pix: p, ox, oy };
}

export function container({ w, h, variant, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 20);
  const r = RAMP[RAMP[variant] ? variant : pick(rand, ['blue', 'teal', 'orange', 'red', 'indigo'])], e = softInk(r);
  const y = oy - 16, top = 13;
  p.behind(() => p.rect(2, oy + H - 1, W - 3, 4, SHADOW));
  p.box(0, y, W, H + 15, r[2], e, 1).rect(1, y + 1, W - 2, top, r[1]).rect(1, y + 1, W - 2, 1, r[0]).rect(1, y + top + 1, W - 2, 2, r[3]);
  for (let x = 5; x < W - 4; x += 6) p.rect(x, y + 3, 2, top - 4, mix(r[1], r[2], 0.6)).rect(x, y + top + 4, 3, H - 6, r[3]).rect(x, y + top + 4, 1, H - 6, r[4]).rect(x + 3, y + top + 4, 1, H - 6, r[1]);
  p.rect(1, oy + H - 6, W - 2, 3, r[3]);
  for (const x of [1, W - 5]) for (const cy of [y + top + 2, oy + H - 6]) p.rect(x, cy, 4, 4, r[4]).rect(x + 1, cy + 1, 1, 1, r[0]);
  if (W >= 60) {
    const cx = W >> 1, cy = y + top + 8;
    p.box(cx - 13, cy, 26, 13, '#fbfbff', e, 1);
    for (let i = 0; i < 3; i++) p.rect(cx - 8 + i * 5, cy + 6, 4, 4, r[2]);
    for (let i = 0; i < 2; i++) p.rect(cx - 3 + i * 5, cy + 2, 4, 3, r[1]);
  }
  return { pix: p, ox, oy };
}

export function globe({ w, h, variant, seed, frame = 0 }) {
  if (variant === 'telescope') return telescope({ w, h });
  const { p, ox, oy, W, H } = sheet(w, h, 22);
  const cx = W >> 1, by = oy + H - 4, size = Math.min(40, W - 2), r = RAMP.walnut, y = by - 12 - size;
  shadow(p, cx - 12, by - 5, 25, 9);
  p.ellipse(cx - 9, by - 6, 18, 7, softInk(r)).ellipse(cx - 8, by - 6, 16, 5, r[1]).rect(cx - 2, by - 14, 4, 10, r[3]).rect(cx - 2, by - 14, 1, 10, r[1]);
  p.ellipse(cx - (size >> 1) - 1, y - 1, size + 2, size + 2, softInk(RAMP.yellow)).ellipse(cx - (size >> 1), y, size, size, RAMP.yellow[2]);
  const gs = size - 4, gx = cx - (gs >> 1), gy = y + 2;
  p.ellipse(gx, gy, gs, gs, RAMP.blue[4]);
  const lands = [[2, 5, 9, 7], [8, 12, 6, 9], [17, 3, 9, 8], [18, 12, 7, 6], [28, 6, 8, 10], [36, 2, 8, 7], [35, 14, 8, 8]];
  for (let j = 1; j < gs - 1; j++) for (let i = 1; i < gs - 1; i++) {
    const dx = (i + 0.5) / gs * 2 - 1, dy = (j + 0.5) / gs * 2 - 1;
    if (dx * dx + dy * dy > 0.92) continue;
    const u = (i + dy * 3 + frame * 2 + seed % 30) % 44, v = j * 24 / gs;
    const land = lands.some(([a, b, c, d]) => ((u - a - c / 2) / c * 2) ** 2 + ((v - b - d / 2) / d * 2) ** 2 < 1);
    const lit = dx * 0.6 + dy < -0.35, dark = dx * 0.6 + dy > 0.55, tone = lit ? 1 : dark ? 3 : 2;
    p.set(gx + i, gy + j, land ? RAMP.leaf[tone] : RAMP.blue[tone]);
  }
  p.ellipse(gx + 4, gy + 3, 6, 4, '#ffffff70');
  return { pix: p, ox, oy };
}

function telescope({ w, h }) {
  const { p, ox, oy, W, H } = sheet(w, h, 26);
  const cx = W >> 1, by = oy + H - 4, r = RAMP.steel;
  shadow(p, cx - 13, by - 5, 27, 9);
  for (const dx of [-11, 0, 11]) p.line(cx, by - 22, cx + dx, by, RAMP.walnut[4]).line(cx + 1, by - 22, cx + dx + 1, by, RAMP.walnut[2]);
  for (let i = 0; i < 26; i++) {
    const x = cx - 13 + i, y = by - 22 - Math.round(i * 0.7), t = i < 5 ? 5 : i > 19 ? 11 : 8;
    const c = i < 5 || i > 19 ? RAMP.yellow : r;
    p.rect(x, y - (t >> 1) - 1, 1, t + 2, INK).rect(x, y - (t >> 1), 1, t, c[2]).rect(x, y - (t >> 1), 1, 2, c[0]).rect(x, y + (t >> 1) - 1, 1, 1, c[3]);
  }
  p.box(cx - 3, by - 28, 7, 7, RAMP.slate[1], INK, 1);
  return { pix: p, ox, oy };
}

export function aquarium({ w, h, seed, frame = 0 }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 16);
  const y = oy - 13, glass = H + 1;
  p.behind(() => p.rect(2, oy + H - 1, W - 3, 3, SHADOW));
  p.box(0, y, W, H + 12, '#3d435e', INK, 1).rect(1, y + 1, W - 2, 1, '#7d88a0');
  p.rect(3, y + 3, W - 6, 7, RAMP.teal[1]).rect(3, y + 3, W - 6, 1, RAMP.teal[0]).rect(6, y + 6, W >> 2, 1, '#ffffff');
  p.rect(3, y + 13, W - 6, glass - 17, RAMP.sky[2]);
  for (let j = 0; j < glass - 17; j++) p.rect(3, y + 13 + j, W - 6, 1, mix(RAMP.sky[1], RAMP.blue[2], j / (glass - 17)));
  const sand = y + glass - 8;
  p.rect(3, sand, W - 6, 4, RAMP.yellow[1]).rect(3, sand, W - 6, 1, RAMP.yellow[0]);
  for (let x = 6; x < W - 6; x += between(rand, 7, 12)) leaf(p, x, sand, x + between(rand, -2, 2), sand - between(rand, 5, 10), 3, RAMP.leaf, { rib: false });
  for (let i = 0; i < Math.max(2, W / 24); i++) {
    const r = pick(rand, [RAMP.orange, RAMP.pink, RAMP.yellow]), flip = rand() < 0.5;
    const x = 6 + (between(rand, 0, W - 20) + frame * (flip ? -1 : 1) + W) % Math.max(1, W - 20), fy = between(rand, y + 15, sand - 7);
    const rows = ['.aa..b', 'acaabb', 'aaaab.', '.aa..b'].map(s => (flip ? s : [...s].reverse().join('')));
    p.art(x, fy, rows, { a: r[1], b: r[2], c: INK });
  }
  p.line(W - 9, y + 14, W - 14, y + 19, '#ffffff90').set(W >> 1, y + 16 + frame % 3, '#ffffff').set((W >> 1) + 3, y + 21 - frame % 3, '#ffffff');
  p.rect(1, oy + H - 7, W - 2, 1, '#636d87').rect(4, oy + H - 1, 4, 2, INK).rect(W - 8, oy + H - 1, 4, 2, INK);
  return { pix: p, ox, oy };
}

export function sign({ w, h }) {
  const { p, ox, oy, W, H } = sheet(w, h, 14);
  const cx = W >> 1, by = oy + H - 4, r = RAMP.wood, e = softInk(RAMP.walnut);
  shadow(p, cx - 9, by - 3, 19, 7);
  p.box(cx - 3, by - 34, 6, 35, r[3], e, 1).rect(cx - 2, by - 33, 1, 32, r[1]);
  p.poly([[cx - 13, by - 32], [cx + 9, by - 32], [cx + 14, by - 26], [cx + 9, by - 20], [cx - 13, by - 20]], e).poly([[cx - 12, by - 31], [cx + 9, by - 31], [cx + 13, by - 26], [cx + 9, by - 21], [cx - 12, by - 21]], r[1]);
  p.rect(cx - 9, by - 28, 14, 1, e).rect(cx - 9, by - 25, 10, 1, e).rect(cx - 12, by - 31, 20, 1, r[0]);
  for (let i = 0; i < 4; i++) leaf(p, cx - 4 + i * 3, by + 1, cx - 8 + i * 6, by - 5, 3, RAMP.leaf, { rib: false });
  return { pix: p, ox, oy };
}

const RUGS = {
  coral: ['#f2b9a4', '#dc917d', '#fbe6d8'], teal: ['#a3d9cb', '#6fb8aa', '#e8f7f1'], indigo: ['#a3a9e6', '#7a80cd', '#e4e6fb'], cream: ['#f9ecd9', '#dfc6a8', '#e9a78f'], pink: ['#f3c3d3', '#db96b0', '#fdeef4'],
};

export function rug({ w, h, variant, seed }) {
  const { p, ox, oy, W, H } = sheet(w, h, 0, 0, 0);
  const [body, line, light] = RUGS[variant] || RUGS[Object.keys(RUGS)[seed % 5]];
  if (variant === 'round') {
    const tones = [line, light, body, light, body];
    tones.forEach((c, i) => p.ellipse(2 + i * 6, 2 + i * 5, W - 4 - i * 12, H - 4 - i * 10, c));
    return { pix: p, ox, oy };
  }
  for (let y = 5; y < H - 4; y += 3) p.rect(0, y, 3, 1, light).rect(W - 3, y, 3, 1, light);
  p.round(3, 2, W - 6, H - 4, line, 1).rect(5, 4, W - 10, H - 8, body).frame(8, 7, W - 16, H - 14, light).frame(10, 9, W - 20, H - 18, line);
  const across = Math.floor((W - 36) / 16) + 1, down = Math.floor((H - 36) / 16) + 1;
  const left = Math.round((W - 1 - (across - 1) * 16) / 2), top = Math.round((H - 1 - (down - 1) * 16) / 2);
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const x = left + i * 16, y = top + j * 16, odd = (i + j) % 2;
    for (let k = 0; k < 4; k++) p.rect(x - k, y - 3 + k, k * 2 + 1, 1, odd ? light : line).rect(x - k, y + 3 - k, k * 2 + 1, 1, odd ? light : line);
    p.rect(x, y - 1, 1, 3, body);
  }
  return { pix: p, ox, oy };
}

export function crate({ w, h }) {
  const { p, ox, oy, W, H } = sheet(w, h, 8);
  const r = RAMP.wood, e = softInk(RAMP.walnut);
  p.behind(() => p.rect(3, oy + H - 3, W - 5, 4, SHADOW));
  p.box(2, oy - 6, W - 4, H + 3, r[2], e, 1).rect(3, oy - 5, W - 6, 9, r[1]).rect(3, oy - 5, W - 6, 1, r[0]).rect(3, oy + 4, W - 6, 1, e);
  p.frame(5, oy + 7, W - 10, H - 13, r[3]).line(6, oy + 8, W - 7, oy + H - 8, r[3]);
  return { pix: p, ox, oy };
}
