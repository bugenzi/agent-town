import { mix } from '../pix.js';
import { INK, RAMP, SHADOW } from '../palette.js';
import { between, bookRow, leaf, pick, pot, random, screenPix, sheet, softInk } from '../brush.js';

const BEZEL = { dark: ['#5b6480', '#3d435e', INK], light: ['#ffffff', '#ccd3e3', '#6f8199'], pink: ['#ffc4dc', '#f8689f', '#9d3069'] };

// Items stand on the desk. (cx, by) is their bottom centre in sprite pixels.
function flatScreen(p, cx, by, w, h, ui, rand, tone = 'dark') {
  const [shine, body, edge] = BEZEL[tone];
  p.rect(cx - 2, by - 6, 4, 5, body).rect(cx - 2, by - 6, 1, 5, shine);
  p.box(cx - 7, by - 3, 14, 3, body, edge, 1);
  const x = cx - (w >> 1), y = by - 5 - h;
  p.box(x, y, w, h, body, edge, 1);
  p.rect(x + 2, y + 1, w - 4, 1, shine);
  p.blit(screenPix(w - 4, h - 6, ui, rand), x + 2, y + 3);
  p.set(cx, y + h - 2, shine);
}

function angledScreen(p, x, by, w, h, slope, ui, rand, tone = 'dark') {
  const [shine, body, edge] = BEZEL[tone];
  const ui2 = screenPix(w - 4, h - 5, ui, rand);
  for (let i = 0; i < w; i++) {
    const y = by - h - Math.round((slope > 0 ? w - 1 - i : i) * Math.abs(slope));
    const rim = i === 0 || i === w - 1;
    p.rect(x + i, y, 1, h, rim ? edge : body);
    p.set(x + i, y, edge);
    p.set(x + i, y + h - 1, edge);
    if (!rim) p.set(x + i, y + 1, shine);
    if (i >= 2 && i < w - 2) for (let j = 0; j < h - 5; j++) p.set(x + i, y + 3 + j, ui2.hexAt(i - 2, j));
  }
}

function keyboard(p, cx, by, tone = 'dark') {
  const [shine, body, edge] = BEZEL[tone];
  p.box(cx - 10, by - 7, 20, 7, body, edge, 1);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) p.set(cx - 8 + i * 2 + j % 2, by - 5 + j * 2, tone === 'dark' ? '#8a94b3' : '#94a5ba');
  p.rect(cx - 8, by - 6, 16, 1, shine);
}

function mouse(p, cx, by, tone = 'dark') {
  const [shine, body, edge] = BEZEL[tone];
  p.box(cx - 3, by - 7, 6, 7, body, edge, 2);
  p.set(cx - 1, by - 6, shine);
}

export const items = {
  mug(p, cx, by, rand) {
    const r = RAMP[pick(rand, ['purple', 'red', 'teal', 'yellow', 'blue'])];
    p.box(cx - 4, by - 8, 7, 8, r[2], softInk(r), 1).rect(cx - 3, by - 7, 5, 2, '#5b3a3c').rect(cx - 3, by - 4, 2, 3, r[1]);
    p.rect(cx + 3, by - 6, 2, 1, softInk(r)).rect(cx + 4, by - 5, 1, 2, softInk(r)).rect(cx + 3, by - 3, 1, 1, softInk(r));
   
  },
  cactus(p, cx, by, rand) {
    pot(p, cx, by, 8, 5, pick(rand, [RAMP.white, RAMP.clay]));
    p.box(cx - 4, by - 17, 8, 12, RAMP.leaf[3], RAMP.leaf[4], 2).rect(cx - 2, by - 15, 1, 8, RAMP.leaf[1]).rect(cx + 1, by - 15, 1, 8, RAMP.leaf[4]);
    p.rect(cx - 2, by - 18, 4, 2, RAMP.pink[1]).set(cx - 1, by - 19, RAMP.pink[0]);
  },
  sprout(p, cx, by, rand) {
    const r = RAMP.leaf;
    [[-6, -13], [6, -14], [-3, -17], [4, -18], [0, -19], [-7, -9], [7, -9]].forEach(([dx, dy]) => leaf(p, cx, by - 6, cx + dx, by + dy, 5, r));
    pot(p, cx, by, 9, 6, pick(rand, [RAMP.white, RAMP.clay, RAMP.slate]));
  },
  aloe(p, cx, by) {
    [[-7, -14], [7, -14], [-4, -18], [4, -18], [0, -20]].forEach(([dx, dy]) => leaf(p, cx, by - 5, cx + dx, by + dy, 4, RAMP.pine, { rib: false }));
    pot(p, cx, by, 9, 5, RAMP.clay);
  },
  papers(p, cx, by) {
    p.box(cx - 6, by - 11, 11, 10, '#dfe5f1', '#94a5ba', 0).box(cx - 4, by - 13, 11, 11, '#ffffff', '#94a5ba', 0);
    for (let i = 0; i < 4; i++) p.rect(cx - 2, by - 11 + i * 2, i === 3 ? 4 : 7, 1, '#a9b4ce');
  },
  book(p, cx, by, rand) {
    const r = RAMP[pick(rand, ['purple', 'blue', 'red', 'teal'])];
    p.box(cx - 5, by - 13, 11, 13, r[2], softInk(r), 1).rect(cx - 4, by - 12, 9, 1, r[1]).rect(cx - 2, by - 9, 5, 1, r[0]).rect(cx - 2, by - 7, 5, 1, r[0]);
    p.rect(cx - 4, by - 3, 9, 1, '#ffffff').rect(cx - 4, by - 2, 9, 1, '#ccd3e3');
  },
  stack(p, cx, by, rand) {
    ['blue', 'coral', 'yellow'].forEach((name, i) => {
      const r = RAMP[name], dx = between(rand, -1, 1);
      p.box(cx - 7 + dx, by - 5 - i * 4, 14, 5, r[2], softInk(r), 0).rect(cx - 6 + dx, by - 4 - i * 4, 12, 1, r[1]).rect(cx + 2 + dx, by - 3 - i * 4, 4, 1, '#ffffff');
    });
  },
  lamp(p, cx, by) {
    const r = RAMP.orange;
    p.box(cx - 5, by - 3, 10, 3, r[3], softInk(r), 1);
    p.rect(cx - 1, by - 9, 2, 6, r[3]);
    p.poly([[cx - 4, by - 18], [cx + 4, by - 18], [cx + 7, by - 9], [cx - 7, by - 9]], RAMP.yellow[1]);
    p.poly([[cx - 4, by - 18], [cx, by - 18], [cx - 3, by - 9], [cx - 7, by - 9]], RAMP.yellow[0]);
    p.rect(cx - 7, by - 10, 14, 1, r[2]).rect(cx - 4, by - 19, 8, 1, r[2]);
    p.line(cx - 5, by - 18, cx - 8, by - 10, softInk(r)).line(cx + 4, by - 18, cx + 7, by - 10, softInk(r));
  },
  duck(p, cx, by) {
    const r = RAMP.yellow;
    p.art(cx - 5, by - 10, ['...ee.....', '..eyye....', '..eyie....', '.oyyyye..e', '.oeyyeeeee', '...eyyyyye', '...eyydyye', '...eyyyyye', '....eeeee.'], { e: softInk(r), y: r[1], d: r[2], i: INK, o: RAMP.orange[2] });
  },
  phone(p, cx, by) {
    p.box(cx - 4, by - 11, 7, 11, '#3d435e', INK, 1).rect(cx - 3, by - 9, 5, 7, RAMP.sky[2]).rect(cx - 2, by - 8, 2, 2, '#ffffff');
  },
  tower(p, cx, by) {
    p.box(cx - 6, by - 25, 12, 25, '#4c546f', INK, 1).rect(cx - 5, by - 24, 10, 3, '#7d88a0').rect(cx - 5, by - 20, 3, 18, '#5f6985');
    p.rect(cx - 1, by - 18, 5, 1, INK).rect(cx - 1, by - 15, 5, 1, INK).rect(cx, by - 7, 3, 3, RAMP.sky[2]).set(cx + 3, by - 10, RAMP.leaf[1]);
  },
  photo(p, cx, by, rand) {
    p.box(cx - 6, by - 11, 12, 11, RAMP.wood[1], softInk(RAMP.wood), 0).rect(cx - 4, by - 9, 8, 7, pick(rand, [RAMP.sky[1], RAMP.blossom[1], RAMP.leaf[0]]));
    p.rect(cx - 4, by - 5, 8, 3, RAMP.leaf[2]).rect(cx - 2, by - 7, 2, 3, RAMP.coral[2]).rect(cx + 1, by - 6, 2, 2, RAMP.indigo[2]);
  },
  headphones(p, cx, by) {
    p.ellipse(cx - 7, by - 12, 14, 13, RAMP.purple[3]).ellipse(cx - 5, by - 10, 10, 11, '#fbfbff');
    p.box(cx - 8, by - 7, 5, 7, RAMP.purple[1], softInk(RAMP.purple), 1).box(cx + 3, by - 7, 5, 7, RAMP.purple[2], softInk(RAMP.purple), 1);
  },
  vinyl(p, cx, by) {
    p.box(cx - 9, by - 17, 18, 17, RAMP.white[2], RAMP.steel[4], 1).ellipse(cx - 7, by - 15, 13, 13, INK).ellipse(cx - 5, by - 13, 9, 9, '#4c546f').ellipse(cx - 3, by - 11, 5, 5, RAMP.coral[2]).set(cx - 1, by - 9, '#ffffff');
    p.line(cx + 6, by - 14, cx + 3, by - 6, RAMP.steel[3]);
  },
  snack(p, cx, by) {
    p.ellipse(cx - 7, by - 7, 14, 7, RAMP.steel[4]).ellipse(cx - 6, by - 7, 12, 6, '#ffffff').ellipse(cx - 4, by - 7, 5, 4, RAMP.orange[1]).ellipse(cx, by - 8, 5, 5, RAMP.red[2]).set(cx + 1, by - 7, RAMP.red[0]).rect(cx + 2, by - 9, 1, 1, RAMP.leaf[3]);
  },
  trophy(p, cx, by) {
    const r = RAMP.yellow;
    p.box(cx - 4, by - 4, 8, 4, RAMP.walnut[2], softInk(RAMP.walnut), 0).rect(cx - 1, by - 8, 2, 4, r[3]).box(cx - 5, by - 16, 10, 9, r[1], softInk(r), 2).rect(cx - 3, by - 14, 2, 5, r[0]).rect(cx + 2, by - 14, 1, 5, r[3]);
  },
};

const SMALL = ['mug', 'cactus', 'phone', 'duck', 'book', 'photo', 'snack', 'papers', 'headphones'];
const LARGE = ['sprout', 'aloe', 'lamp', 'stack', 'vinyl', 'trophy', 'tower', 'cactus', 'book', 'papers'];

const TOPS = {
  white: { top: '#fbfbff', lit: '#ffffff', back: '#dfe5f1', front: RAMP.white[3], edge: '#8390ad', leg: '#4c546f' },
  wood: { top: '#fbd59c', lit: '#ffe6bb', back: '#efbd80', front: RAMP.wood[3], edge: '#8a5647', leg: RAMP.walnut[3] },
  mint: { top: '#8fe6d0', lit: '#c4f7e9', back: '#6fd1bb', front: RAMP.teal[3], edge: '#2c6a70', leg: '#4c546f' },
  rose: { top: '#ff94bd', lit: '#ffc4dc', back: '#f97fae', front: RAMP.pink[3], edge: '#8e3565', leg: '#6d3f73' },
  walnut: { top: '#c98a65', lit: '#dfa781', back: '#b57653', front: RAMP.walnut[3], edge: '#553235', leg: RAMP.walnut[4] },
};

export function deskTop(p, x, y, w, depth, look, floor) {
  p.behind(() => p.rect(x + 1, floor - 3, w - 2, 4, SHADOW));
  p.rect(x + 1, y + depth, w - 2, floor - y - depth - 1, '#2a2d4566');
  for (const lx of [x + 1, x + w - 6]) p.rect(lx, y + depth, 5, floor - y - depth, look.leg).rect(lx, y + depth, 1, floor - y - depth, mix(look.leg, '#ffffff', 0.25));
  p.box(x, y, w, depth + 3, look.top, look.edge, 1);
  p.rect(x + 1, y + 1, w - 2, 2, look.back).rect(x + 1, y + 3, 1, depth - 4, look.lit);
  p.rect(x + 1, y + depth - 2, w - 2, 1, look.lit).rect(x + 1, y + depth - 1, w - 2, 3, look.front).rect(x + 1, y + depth + 1, w - 2, 1, mix(look.front, look.edge, 0.4));
}

const grain = (p, x, y, w, h, look) => {
  p.rect(x + 8, y + 7, w - 30, 1, look.back).rect(x + w - 18, y + 7, 9, 1, look.back).rect(x + 14, y + 14, w - 26, 1, look.back).rect(x + 4, y + h - 5, 12, 1, look.back);
};

export function desk({ w, h, variant, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 34);
  const depth = 28 + (h - 1) * 32;
  const top = oy - 9, floor = oy + H - 1;
  const wooden = variant === 'plants' || variant === 'retro';
  const look = TOPS[wooden ? pick(rand, ['wood', 'wood', 'walnut']) : pick(rand, ['white', 'white', 'white', 'wood', 'white', 'mint', 'rose'])];
  deskTop(p, 0, top, W, depth, look, floor);
  if (look === TOPS.wood || look === TOPS.walnut) grain(p, 0, top, W, depth, look);

  const mid = W >> 1, back = top + 14, front = top + depth - 4;
  const ui = () => pick(rand, ['code', 'mail', 'night', 'term', 'chart', 'code']);
  const light = rand() < 0.3 ? 'light' : 'dark';
  let taken = 22;
  if (variant === 'dual') {
    angledScreen(p, mid - 27, back + 1, 26, 20, -0.16, ui(), rand, light);
    angledScreen(p, mid + 1, back + 1, 26, 20, 0.16, ui(), rand, light);
    p.box(mid - 6, back + 1, 12, 3, '#4c546f', INK, 1);
    keyboard(p, mid - 2, front, light);
    mouse(p, mid + 14, front, light);
    taken = 30;
  } else if (variant === 'laptop') {
    p.box(mid - 11, front - 17, 22, 13, RAMP.steel[1], RAMP.steel[4], 1).blit(screenPix(18, 9, ui(), rand), mid - 9, front - 15);
    p.box(mid - 12, front - 5, 24, 6, RAMP.steel[0], RAMP.steel[4], 1).rect(mid - 9, front - 3, 18, 1, RAMP.steel[2]).rect(mid - 9, front - 2, 14, 1, RAMP.steel[2]);
    mouse(p, mid + 17, front, 'light');
  } else if (variant === 'retro') {
    p.box(mid - 14, back - 22, 28, 26, '#e8dcc3', '#6b5b57', 2).rect(mid - 12, back - 21, 24, 2, '#fff6e2').box(mid - 11, back - 18, 22, 16, '#2b3b3a', '#6b5b57', 1);
    p.blit(screenPix(20, 13, 'term', rand), mid - 10, back - 16);
    p.rect(mid - 10, back, 8, 1, '#a08f80').rect(mid + 7, back, 3, 1, RAMP.leaf[2]);
    p.box(mid - 12, front - 7, 24, 8, '#e8dcc3', '#6b5b57', 1);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 10; i++) p.set(mid - 9 + i * 2, front - 5 + j * 2, '#a08f80');
    mouse(p, mid + 18, front, 'light');
    taken = 24;
  } else {
    flatScreen(p, mid, back + 3, 34, 24, ui(), rand, light);
    keyboard(p, mid - 3, front, light);
    mouse(p, mid + 13, front, light);
  }

  const room = mid - taken;
  if (room >= 14) {
    const sides = variant === 'plants' ? ['sprout', 'aloe', 'sprout', 'cactus'] : LARGE;
    const spots = room >= 24 ? [taken + room * 0.35, taken + room * 0.78] : [taken + room * 0.5];
    for (const side of [-1, 1]) spots.forEach((d, i) => {
      if (variant !== 'plants' && rand() < 0.3) return;
      const cx = Math.max(11, Math.min(W - 11, Math.round(mid + side * d)));
      const deep = i % 2 === 0;
      items[deep ? pick(rand, sides) : pick(rand, SMALL)](p, cx, deep ? back + 3 : front - between(rand, 0, 5), rand);
    });
  } else if (W >= 48) {
    items[pick(rand, SMALL)](p, W - 9, front - 1, rand);
    if (rand() < 0.6) items[variant === 'plants' ? 'sprout' : pick(rand, SMALL)](p, 9, front - 6, rand);
  }
  return { pix: p, ox, oy };
}

export function meetingTable({ w, h, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 12);
  const look = TOPS[pick(rand, ['wood', 'white', 'wood'])];
  const depth = H - 6;
  deskTop(p, 0, oy - 8, W, depth, look, oy + H - 1);
  if (look === TOPS.wood) grain(p, 0, oy - 8, W, depth, look);
  const top = oy - 8;
  const seats = Math.max(1, Math.floor(W / 34));
  for (let i = 0; i < seats; i++) {
    const cx = Math.round((i + 0.5) * W / seats);
    if (rand() < 0.6) {
      p.box(cx - 8, top + depth - 17, 16, 9, RAMP.steel[1], RAMP.steel[4], 1).box(cx - 9, top + depth - 9, 18, 5, RAMP.steel[0], RAMP.steel[4], 1);
      p.blit(screenPix(12, 6, pick(rand, ['mail', 'code', 'chart']), rand), cx - 6, top + depth - 15);
    }
    if (depth > 34 && rand() < 0.8) items[pick(rand, ['papers', 'mug', 'book', 'snack', 'mug'])](p, cx + between(rand, -4, 4), top + 18, rand);
  }
  if (depth > 34) items.sprout(p, W >> 1, top + (depth >> 1) + 6, rand);
  return { pix: p, ox, oy };
}

export function coffee({ w, h, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 30);
  counter(p, 0, oy - 4, W, H + 3, rand);
  const cx = Math.min(16, W >> 1), by = oy + 9;
  p.box(cx - 11, by - 25, 22, 25, '#4c546f', INK, 1).rect(cx - 10, by - 24, 20, 4, '#7d88a0').rect(cx - 8, by - 17, 16, 10, INK);
  p.rect(cx - 3, by - 17, 6, 3, RAMP.steel[1]).box(cx - 4, by - 11, 7, 6, RAMP.white[1], RAMP.steel[4], 1).rect(cx - 1, by - 14, 1, 3, '#7b4a3a');
  p.rect(cx - 9, by - 5, 18, 2, RAMP.steel[2]).set(cx + 7, by - 22, RAMP.red[1]).set(cx + 5, by - 22, RAMP.leaf[1]);
  if (W >= 64) {
    items.mug(p, 38, by + 1, rand);
    items.mug(p, 50, by - 2, rand);
    if (W >= 96) { items.snack(p, 68, by + 1); items.sprout(p, W - 12, by, rand); }
  }
  return { pix: p, ox, oy };
}

export function counter(p, x, y, w, h, rand) {
  const top = 15;
  p.behind(() => p.rect(x + 1, y + h - 1, w - 2, 3, SHADOW));
  p.box(x, y, w, h, '#4c546f', INK, 1);
  p.box(x, y, w, top, '#f6f6fd', '#8390ad', 1).rect(x + 1, y + 1, w - 2, 1, '#ffffff').rect(x + 1, y + top - 3, w - 2, 2, '#ccd3e3');
  const doors = Math.max(1, Math.round(w / 30));
  for (let i = 0; i < doors; i++) {
    const dx = x + 1 + Math.round(i * (w - 2) / doors), dw = Math.round((w - 2) / doors);
    p.frame(dx + 1, y + top + 1, dw - 2, h - top - 4, '#3b4159').rect(dx + 2, y + top + 2, dw - 4, 1, '#636d87').rect(dx + (dw >> 1) - 3, y + top + 5, 6, 2, '#b9c6d6');
  }
  p.rect(x + 1, y + h - 3, w - 2, 2, INK);
  return rand;
}

export function cabinet({ w, h, variant, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 30);
  if (variant === 'tall' || (!variant && seed % 3 === 0)) {
    const y = oy - 26;
    p.behind(() => p.rect(2, oy + H - 1, W - 3, 3, SHADOW));
    p.box(1, y, W - 2, H + 25, '#3b4159', INK, 1).rect(2, y + 1, W - 4, 11, '#636d87').rect(2, y + 1, W - 4, 1, '#94a5ba').rect(2, y + 12, W - 4, 1, INK);
    p.rect(W >> 1, y + 13, 1, H + 10, INK).rect(3, y + 14, 1, H + 6, '#4c546f').rect((W >> 1) + 2, y + 14, 1, H + 6, '#4c546f');
    p.rect((W >> 1) - 4, y + 28, 2, 6, '#b9c6d6').rect((W >> 1) + 3, y + 28, 2, 6, '#b9c6d6');
    return { pix: p, ox, oy };
  }
  const units = Math.max(1, Math.round(W / 32));
  p.behind(() => p.rect(1, oy + H - 1, W - 2, 3, SHADOW));
  for (let i = 0; i < units; i++) {
    const x = Math.round(i * W / units), dw = Math.round(W / units), r = RAMP.steel;
    p.box(x, oy - 8, dw, H + 7, r[2], r[4], 1).rect(x + 1, oy - 7, dw - 2, 12, r[1]).rect(x + 1, oy - 7, dw - 2, 1, r[0]).rect(x + 1, oy + 5, dw - 2, 1, r[4]);
    for (let k = 0; k < 2; k++) {
      const y = oy + 7 + k * Math.floor((H - 9) / 2), dh = Math.floor((H - 11) / 2);
      p.box(x + 2, y, dw - 4, dh, r[2], r[3], 0).rect(x + 3, y + 1, dw - 6, 1, r[1]).rect(x + (dw >> 1) - 4, y + (dh >> 1) - 1, 8, 2, r[4]).rect(x + (dw >> 1) - 4, y + (dh >> 1) - 1, 8, 1, r[0]);
    }
    items[pick(rand, ['papers', 'sprout', 'stack', 'trophy', 'aloe', 'book'])](p, x + (dw >> 1), oy + 3, rand);
  }
  return { pix: p, ox, oy };
}

export function bookshelf({ w, h, seed }) {
  const rand = random(seed);
  const up = 34;
  const { p, ox, oy, W, H } = sheet(w, h, up + 18);
  const r = pick(rand, [RAMP.walnut, RAMP.walnut, RAMP.wood]);
  const edge = softInk(RAMP.walnut), top = oy - up + 2, full = H + up - 3;
  p.behind(() => p.rect(2, oy + H - 1, W - 3, 3, SHADOW));
  p.box(0, top, W, full, r[2], edge, 1).rect(1, top + 1, W - 2, 6, r[1]).rect(1, top + 1, W - 2, 1, r[0]).rect(1, top + 7, W - 2, 1, r[4]);
  const rows = Math.max(3, Math.floor((full - 12) / 13)), rh = Math.floor((full - 11) / rows);
  for (let i = 0; i < rows; i++) {
    const y = top + 9 + i * rh;
    p.rect(3, y, W - 6, rh - 3, mix(r[4], INK, 0.45)).rect(3, y, W - 6, 1, mix(r[4], INK, 0.7));
    bookRow(p, 4, y + 1, W - 8, rh - 4, rand, [...BOOK_TONES]);
    p.rect(1, y + rh - 3, W - 2, 1, r[0]).rect(1, y + rh - 2, W - 2, 1, r[1]).rect(1, y + rh - 1, W - 2, 1, r[3]);
  }
  if (rand() < 0.7) items[pick(rand, ['sprout', 'aloe', 'stack', 'trophy'])](p, between(rand, 12, W - 12), top + 5, rand);
  return { pix: p, ox, oy };
}

const BOOK_TONES = [RAMP.blue[2], RAMP.teal[2], RAMP.red[2], RAMP.sky[3], RAMP.yellow[2], RAMP.indigo[2], RAMP.coral[2], RAMP.leaf[3], RAMP.white[3], RAMP.sky[1]];
