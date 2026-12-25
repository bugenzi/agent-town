import { GROUND, TILE, WALL_H } from '../world/layout.js';
import { between, hash, random } from './brush.js';
import { pixToCanvas } from './canvas.js';
import { GROUND_COLORS as BASE, INK, RAMP, WALLS } from './palette.js';
import { Pix, mix } from './pix.js';

const SIZE = 128;
const NAMES = Object.fromEntries(Object.entries(GROUND).map(([name, id]) => [id, name]));

// All textures repeat after 128 px, so four tiles of variety, and wrap around at the border.
const wrap = v => ((v % SIZE) + SIZE) % SIZE;

function boards(base, line, { row, min, max, spread, seed }) {
  const p = new Pix(SIZE, SIZE), rand = random(seed);
  for (let y = 0; y < SIZE; y += row) {
    const shift = between(rand, 0, SIZE - 1);
    for (let x = 0; x < SIZE;) {
      let len = between(rand, min, max);
      if (SIZE - x - len < min) len = SIZE - x;
      const tone = mix(base, rand() < 0.5 ? '#ffffff' : line, rand() * spread);
      for (let i = 0; i < len; i++) p.rect(wrap(x + i + shift), y, 1, row, tone);
      p.rect(wrap(x + shift), y, 1, row, mix(tone, line, 0.75)).rect(wrap(x + shift + 1), y, 1, row - 1, mix(tone, '#ffffff', 0.22));
      x += len;
    }
    p.rect(0, y + row - 1, SIZE, 1, mix(base, line, 0.62));
  }
  return p;
}

// A checker of 16 px blocks whose upright edges are stepped, so the blocks interlock like coarse cloth.
const STEPS = [0, 1, 2, 1, 0, -1, -2, -1];

function weave(light, dark) {
  const p = new Pix(SIZE, SIZE);
  p.rect(0, 0, SIZE, SIZE, light);
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
    const block = Math.floor((i + 32 + STEPS[j % 8]) / 4) + (j >> 1);
    if (block % 2) p.rect(i * 4, j * 4, 4, 4, dark);
  }
  return p;
}

function stripes() {
  const p = new Pix(SIZE, SIZE), c = BASE.carpetStripe, d = '#7e83cb';
  p.rect(0, 0, SIZE, SIZE, c);
  for (let x = 0; x < SIZE; x += 32) p.rect(x + 6, 0, 13, SIZE, d).rect(x + 5, 0, 1, SIZE, mix(c, d, 0.5)).rect(x + 19, 0, 1, SIZE, mix(c, d, 0.5)).rect(x + 27, 0, 1, SIZE, mix(c, '#ffffff', 0.1));
  for (let y = 0; y < SIZE; y += 4) for (let x = y % 8 ? 2 : 0; x < SIZE; x += 4) p.set(x, y, mix(p.hexAt(x, y), '#ffffff', 0.05));
  return p;
}

function lattice() {
  const p = new Pix(SIZE, SIZE), c = BASE.tileLight, l = '#dbe4f3', d = '#cfd9ee';
  p.rect(0, 0, SIZE, SIZE, c);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const a = wrap(x + y) % 32, b = wrap(x - y) % 32;
    if (a === 0 || b === 0) p.set(x, y, d);
    else if (a === 1 || a === 4 || b === 1 || b === 4) p.set(x, y, l);
  }
  for (let y = 16; y < SIZE; y += 32) for (let x = 0; x < SIZE; x += 32) {
    for (let k = -2; k <= 2; k++) p.rect(wrap(x + 16 - 2 + Math.abs(k)), y + k, 5 - Math.abs(k) * 2, 1, '#e3dcf3');
  }
  return p;
}

function damask() {
  const p = new Pix(SIZE, SIZE), c = BASE.carpetGreen, l = '#82b3a4', d = '#5e918c';
  p.rect(0, 0, SIZE, SIZE, c);
  const quarter = ['.......ll', '..lll..ll', '.l...l..l', '.l.ll.l..', '.l..l..l.', '..lll.lll', '....lllld', 'l.....ldl', 'll...l.ll'];
  const motif = (cx, cy) => quarter.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    const dx = 9 - i, dy = 9 - j;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) p.set(wrap(cx + sx * dx - (sx > 0 ? 1 : 0)), wrap(cy + sy * dy - (sy > 0 ? 1 : 0)), ch === 'l' ? l : d);
  }));
  for (let y = 16; y < SIZE; y += 32) for (let x = 16; x < SIZE; x += 32) {
    motif(x, y);
    for (let k = -3; k <= 3; k++) p.rect(wrap(x + 16 - 3 + Math.abs(k)), wrap(y + 16 + k), 7 - Math.abs(k) * 2, 1, mix(c, l, 0.65));
  }
  return p;
}

function meadow() {
  const p = new Pix(SIZE, SIZE), rand = random(11), c = BASE.grass;
  p.rect(0, 0, SIZE, SIZE, c);
  for (let n = 0; n < 7; n++) {
    const x = between(rand, 0, 127), y = between(rand, 0, 127), w = between(rand, 14, 30), h = between(rand, 5, 10);
    for (let j = 0; j < h; j++) { const cut = Math.abs(j - h / 2) * 1.6 | 0; for (let i = cut; i < w - cut; i++) p.set(wrap(x + i), wrap(y + j), '#c9e9cd'); }
  }
  for (let n = 0; n < 11; n++) {
    const x = between(rand, 0, 127), y = between(rand, 0, 127);
    [[0, 0], [0, 1], [1, 2], [2, 1], [2, 2], [3, 2], [4, 0], [4, 1]].forEach(([dx, dy]) => p.set(wrap(x + dx), wrap(y + dy), n % 3 ? '#a9dab2' : '#94cfa4'));
  }
  for (const [x, y, tone] of [[22, 40, '#ffffff'], [92, 14, '#ffdc62'], [70, 101, '#ffbcd6'], [30, 110, '#ffffff']]) {
    p.set(x, y - 1, tone).set(x - 1, y, tone).set(x + 1, y, tone).set(x, y + 1, tone).set(x, y, tone === '#ffdc62' ? '#f47d2f' : '#ffdc62').set(x, y + 2, '#7fc396');
  }
  return p;
}

function flagstones() {
  const p = new Pix(SIZE, SIZE), rand = random(23), c = BASE.path;
  p.rect(0, 0, SIZE, SIZE, '#d9cbb8');
  for (let y = 0; y < SIZE; y += 16) {
    const shift = between(rand, 0, 20);
    for (let x = 0; x < SIZE;) {
      let len = between(rand, 18, 30);
      if (SIZE - x - len < 18) len = SIZE - x;
      const tone = mix(c, rand() < 0.5 ? '#ffffff' : '#cdbba4', rand() * 0.4);
      for (let i = 1; i < len - 1; i++) {
        const cut = i === 1 || i === len - 2 ? 2 : 1;
        const px = wrap(x + i + shift);
        p.rect(px, y + cut, 1, 15 - cut * 2 + 1, tone).set(px, y + cut, mix(tone, '#ffffff', 0.6)).set(px, y + 15 - cut, mix(tone, '#a58f78', 0.45));
      }
      x += len;
    }
  }
  return p;
}

function ripples() {
  const p = new Pix(SIZE, SIZE), rand = random(31);
  p.rect(0, 0, SIZE, SIZE, BASE.water);
  for (let n = 0; n < 46; n++) {
    const x = between(rand, 0, 127), y = between(rand, 0, 127), len = between(rand, 4, 10);
    for (let i = 0; i < len; i++) p.set(wrap(x + i), y, n % 3 ? '#7bd3ee' : '#a8ecf5');
  }
  return p;
}

const PAINTERS = {
  grass: meadow,
  plank: () => boards(BASE.plank, '#dfc8b4', { row: 8, min: 36, max: 60, spread: 0.14, seed: 3 }),
  carpetSlate: () => weave('#98a9ac', '#8c9da0'),
  carpetBlue: () => weave('#8896d6', '#7e86cc'),
  carpetStripe: stripes,
  tileLight: lattice,
  carpetGreen: damask,
  woodDark: () => boards(BASE.woodDark, '#ad7458', { row: 8, min: 40, max: 70, spread: 0.13, seed: 9 }),
  path: flagstones,
  water: ripples,
};

const textures = new Map();
const canvases = new Map();

export function groundTexture(name) {
  if (!textures.has(name)) textures.set(name, PAINTERS[name]());
  return textures.get(name);
}

function textureCanvas(name) {
  if (!canvases.has(name)) canvases.set(name, pixToCanvas(groundTexture(name)));
  return canvases.get(name);
}

export function wallTones(color) {
  if (WALLS[color]) return WALLS[color];
  if (!/^#[0-9a-f]{6}/i.test(color || '')) return WALLS.slate;
  const face = color.slice(0, 7);
  return { cap: mix(face, '#ffffff', 0.42), face, low: mix(face, INK, 0.12), trim: mix(face, INK, 0.45) };
}

// Edge lines where two floors meet: [line on the upper or left side, soft inner line].
const EDGES = {
  carpetSlate: '#7b8c91', carpetBlue: '#6b70b8', carpetStripe: '#6d72bb', tileLight: '#c6cfe4', carpetGreen: '#4c7f7c', woodDark: '#96604a', path: '#b9a68f',
};

function drawEdges(ctx, name, x, y, differs) {
  const line = EDGES[name];
  if (!line) return;
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = line;
  if (differs(x, y - 1)) ctx.fillRect(px, py, TILE, 1);
  if (differs(x, y + 1)) ctx.fillRect(px, py + TILE - 1, TILE, 1);
  if (differs(x - 1, y)) ctx.fillRect(px, py, 1, TILE);
  if (differs(x + 1, y)) ctx.fillRect(px + TILE - 1, py, 1, TILE);
}

function drawTufts(ctx, x, y, toward) {
  const rand = random(hash(`tuft:${x}:${y}:${toward}`));
  ctx.fillStyle = BASE.grass;
  for (let i = 0; i < TILE; i += 4) {
    const depth = 1 + Math.floor(rand() * 3);
    if (toward === 'up') ctx.fillRect(x * TILE + i, y * TILE, 4, depth);
    if (toward === 'down') ctx.fillRect(x * TILE + i, (y + 1) * TILE - depth, 4, depth);
    if (toward === 'left') ctx.fillRect(x * TILE, y * TILE + i, depth, 4);
    if (toward === 'right') ctx.fillRect((x + 1) * TILE - depth, y * TILE + i, depth, 4);
  }
}

function drawWall(ctx, layout, wall) {
  const { cap, face, low, trim } = wallTones(wall.color);
  const x = wall.x * TILE, y = wall.y * TILE;
  const fill = (color, fx, fy, fw, fh) => { ctx.fillStyle = color; ctx.fillRect(fx, fy, fw, fh); };
  const open = (tx, ty) => tx >= 0 && ty >= 0 && tx < layout.w && ty < layout.h && !layout.solid[ty * layout.w + tx];
  if (wall.side === 'top') {
    const w = wall.w * TILE, h = WALL_H * TILE;
    fill(face, x, y, w, h);
    fill(mix(face, '#ffffff', 0.07), x, y + 11, w, h - 34);
    fill(low, x, y + h - 21, w, 17);
    fill(mix(low, trim, 0.4), x, y + h - 22, w, 1);
    fill(mix(face, '#ffffff', 0.2), x, y + h - 21, w, 1);
    fill(mix(trim, face, 0.25), x, y + h - 4, w, 3);
    fill(trim, x, y + h - 1, w, 1);
    fill(mix(face, trim, 0.35), x, y + 7, w, 3);
    fill(trim, x, y, w, 1);
    fill(cap, x, y + 1, w, 5);
    fill(mix(cap, '#ffffff', 0.45), x, y + 1, w, 1);
    fill(trim, x, y + 6, w, 1);
    fill('#2a2d4526', x, y + h, w, 5);
    fill('#2a2d4518', x, y + h + 5, w, 3);
    for (const [at, tile] of [[x, wall.x - 1], [x + w - 5, wall.x + wall.w]]) {
      if (open(tile, wall.y) && open(tile, wall.y + 1)) drawPost(fill, at, y - 2, 5, h + 2);
    }
  } else if (wall.side === 'bottom') {
    const w = wall.w * TILE, by = y + TILE - 8;
    fill(trim, x, by, w, 8);
    fill(cap, x, by + 1, w, 6);
  } else {
    const left = wall.side === 'left' ? x : x + TILE - 8, h = wall.w * TILE;
    if (wall.side === 'left') { fill('#2a2d4522', left + 8, y, 4, h); }
    fill(trim, left, y, 8, h);
    fill(cap, left + 1, y, 6, h);
    fill(mix(cap, '#ffffff', 0.45), left + 1, y, 1, h);
    fill(mix(cap, trim, 0.25), left + 5, y, 2, h);
    if (open(wall.x, wall.y + wall.w)) drawPost(fill, left, y + h - 8, 8, 8);
    if (open(wall.x, wall.y - 1)) drawPost(fill, left, y, 8, 8);
  }
}

function drawPost(fill, x, y, w, h) {
  fill(RAMP.walnut[3], x, y, w, h);
  fill(RAMP.wood[2], x + 1, y + 1, w - 2, h - 2);
  fill(RAMP.wood[0], x + 1, y + 1, 1, h - 2);
}

// Paints floors and walls. `area` is in tiles and defaults to the whole map.
export function drawGround(ctx, layout, area = { x: 0, y: 0, w: layout.w, h: layout.h }) {
  const ponds = layout.props.filter(p => p.kind === 'pond');
  const nameAt = (x, y) => {
    if (x < 0 || y < 0 || x >= layout.w || y >= layout.h) return 'grass';
    if (ponds.some(p => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h)) return 'grass';
    return NAMES[layout.ground[y * layout.w + x]] || 'grass';
  };
  const x1 = area.x + area.w, y1 = area.y + area.h;
  const wrap = tile => (((tile * TILE) % SIZE) + SIZE) % SIZE;
  for (let y = area.y; y < y1; y++) for (let x = area.x; x < x1; x++) {
    const name = nameAt(x, y);
    ctx.drawImage(textureCanvas(name), wrap(x), wrap(y), TILE, TILE, x * TILE, y * TILE, TILE, TILE);
  }
  for (let y = area.y; y < y1; y++) for (let x = area.x; x < x1; x++) {
    const name = nameAt(x, y);
    if (name === 'grass') continue;
    const differs = (i, j) => nameAt(i, j) !== name;
    drawEdges(ctx, name, x, y, differs);
    if (name === 'path') for (const [dx, dy, toward] of [[0, -1, 'up'], [0, 1, 'down'], [-1, 0, 'left'], [1, 0, 'right']]) {
      if (nameAt(x + dx, y + dy) === 'grass') drawTufts(ctx, x, y, toward);
    }
  }
  const near = wall => {
    const tall = wall.side === 'top' ? WALL_H + 1 : wall.side === 'bottom' ? 1 : wall.w;
    const wide = wall.side === 'top' || wall.side === 'bottom' ? wall.w : 1;
    return wall.x <= x1 && wall.x + wide >= area.x && wall.y <= y1 && wall.y + tall >= area.y;
  };
  const walls = layout.walls.filter(near);
  walls.filter(w => w.side === 'top').forEach(w => drawWall(ctx, layout, w));
  walls.filter(w => w.side !== 'top').forEach(w => drawWall(ctx, layout, w));
}
