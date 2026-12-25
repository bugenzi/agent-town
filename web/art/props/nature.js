import { Pix } from '../pix.js';
import { INK, RAMP, SHADOW } from '../palette.js';
import { between, leaf, pick, pot, puff, random, shadow, sheet, softInk } from '../brush.js';

export function plant({ w, h, variant, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 34, 6);
  const cx = ox + (W >> 1), by = oy + H - 4;
  const pots = [RAMP.white, RAMP.clay, RAMP.slate, RAMP.steel];
  if (variant === 'bamboo') return bamboo(p, ox, oy, W, H, rand);
  if (variant === 'shrub' || variant === 'wildflowers') return garden(p, ox, oy, cx, by, variant, rand);
  shadow(p, cx - 12, by - 5, 25, 10);
  if (variant === 'cactus') {
    const r = RAMP.pine, e = r[4];
    p.box(cx - 5, by - 34, 11, 26, r[1], e, 3).box(cx - 13, by - 27, 7, 12, r[1], e, 2).rect(cx - 8, by - 18, 4, 3, r[2]).box(cx + 6, by - 31, 7, 13, r[1], e, 2).rect(cx + 5, by - 21, 4, 3, r[2]);
    p.rect(cx - 3, by - 32, 1, 22, r[0]).rect(cx, by - 32, 1, 23, r[3]).rect(cx + 3, by - 31, 1, 22, r[3]).rect(cx - 11, by - 25, 1, 7, r[0]).rect(cx + 8, by - 29, 1, 8, r[0]);
    for (let i = 0; i < 9; i++) p.set(cx - 4 + between(rand, 0, 8), by - 30 + between(rand, 0, 18), '#f3ffe6');
    p.ellipse(cx - 3, by - 38, 7, 5, RAMP.pink[2]).rect(cx - 1, by - 38, 3, 2, RAMP.pink[0]).ellipse(cx + 7, by - 34, 5, 4, RAMP.pink[1]);
    pot(p, cx, by, 15, 10, RAMP.clay);
  } else if (variant === 'flower') {
    const petals = pick(rand, [RAMP.pink, RAMP.yellow, RAMP.purple, RAMP.coral]);
    for (let i = 0; i < 9; i++) leaf(p, cx, by - 10, cx + between(rand, -12, 12), by - between(rand, 14, 24), 6, RAMP.leaf);
    [[-8, -26], [7, -28], [0, -33], [-3, -21], [10, -20]].forEach(([dx, dy]) => {
      p.line(cx, by - 11, cx + dx, by + dy, RAMP.leaf[4]);
      const x = cx + dx - 3, y = by + dy - 3;
      p.art(x, y, ['..aa...', '.abba..', 'abccba.', 'abcdba.', '.abba..', '..ee...'], { a: petals[3], b: petals[1], c: petals[0], d: RAMP.yellow[2], e: petals[4] });
    });
    pot(p, cx, by, 15, 10, pick(rand, pots));
  } else if (variant === 'bush') {
    p.rect(cx - 1, by - 18, 3, 10, RAMP.walnut[3]).rect(cx - 1, by - 18, 1, 10, RAMP.walnut[1]);
    puff(p, cx, by - 27, 12, 11, RAMP.leaf, rand);
    pot(p, cx, by, 14, 10, pick(rand, [RAMP.clay, RAMP.slate]));
  } else {
    const tones = pick(rand, [RAMP.leaf, RAMP.leaf, RAMP.pine]);
    const lower = [tones[1], tones[2], tones[3], tones[4]];
    const fan = [[-17, -18, 10], [17, -19, 10], [-14, -29, 10], [15, -30, 10], [-6, -38, 9], [8, -37, 9], [0, -30, 9], [-10, -13, 7], [10, -13, 7]];
    fan.forEach(([dx, dy, size], i) => {
      const one = new Pix(p.w, p.h);
      leaf(one, cx + dx * 0.15, by - 10 + dy * 0.2, cx + dx + between(rand, -1, 1), by + dy + between(rand, -2, 1), size, i % 3 === 1 ? lower : tones);
      p.blit(one.outline(tones[4]), 0, 0);
    });
    pot(p, cx, by, 16, 11, pick(rand, pots));
  }
  return { pix: p, ox, oy };
}

// Plants that grow in the ground, for the park.
function garden(p, ox, oy, cx, by, variant, rand) {
  p.behind(() => p.ellipse(cx - 14, by - 6, 29, 11, '#2f7a5a30'));
  if (variant === 'shrub') {
    const r = rand() < 0.5 ? RAMP.leaf : RAMP.pine;
    puff(p, cx - 6, by - 8, 9, 8, r, rand);
    puff(p, cx + 6, by - 8, 10, 9, r, rand);
    puff(p, cx, by - 13, 10, 9, r, rand);
    if (rand() < 0.6) for (let i = 0; i < 6; i++) p.rect(cx - 9 + between(rand, 0, 18), by - 5 - between(rand, 0, 13), 2, 2, RAMP.red[1]);
    return { pix: p, ox, oy };
  }
  for (let i = 0; i < 10; i++) leaf(p, cx - 9 + i * 2, by, cx - 13 + i * 3, by - between(rand, 5, 11), 3, RAMP.leaf, { rib: false });
  for (let i = 0; i < 6; i++) {
    const r = pick(rand, [RAMP.pink, RAMP.yellow, RAMP.white, RAMP.purple]), x = cx - 12 + i * 5, y = by - between(rand, 7, 15);
    p.rect(x, y, 1, by - y, RAMP.leaf[3]);
    p.art(x - 2, y - 2, ['.aba.', 'abcba', 'bcdcb', 'abcba', '.aba.'], { a: r[3], b: r[1], c: r[0], d: RAMP.orange[1] });
  }
  return { pix: p, ox, oy };
}

function bamboo(p, ox, oy, W, H, rand) {
  const r = RAMP.leaf, bottom = oy + H - 3;
  p.behind(() => p.rect(ox + 1, bottom, W - 2, 3, SHADOW));
  for (let x = ox + 5; x < ox + W - 4; x += 5) {
    const top = oy - between(rand, 18, 30);
    p.rect(x, top, 3, bottom - top - 12, r[2]).rect(x, top, 1, bottom - top - 12, r[0]).rect(x + 2, top, 1, bottom - top - 12, r[4]);
    for (let y = top + 4; y < bottom - 14; y += 8) p.rect(x, y, 3, 1, r[4]);
    for (let y = top; y < bottom - 18; y += 7) {
      const s = rand() < 0.5 ? -1 : 1;
      leaf(p, x + 1, y + 3, x + 1 + s * between(rand, 5, 8), y - between(rand, 0, 4), 4, r, { rib: false });
    }
  }
  p.box(ox, bottom - 16, W, 17, '#4c546f', INK, 1).rect(ox + 1, bottom - 15, W - 2, 3, '#7d88a0').rect(ox + 3, bottom - 14, W - 6, 2, '#9aa6bd').rect(ox + 1, bottom - 2, W - 2, 1, '#3b4159');
  return { pix: p, ox, oy };
}

const CROWN = { oak: RAMP.leaf, blossom: RAMP.blossom, autumn: RAMP.autumn };

export function tree({ w, h, variant, seed }) {
  const rand = random(seed);
  const side = Math.max(4, Math.round((92 - w * 32) / 2)), up = Math.max(8, 104 - h * 32);
  const { p, ox, oy, W, H } = sheet(w, h, up, side, 8);
  const cx = ox + (W >> 1), by = oy + H - 3;
  const pine = variant === 'pine';
  p.behind(() => p.ellipse(cx - 19, by - 8, 40, 14, '#2f7a5a30'));
  const bark = pine ? RAMP.walnut : seed % 4 === 0 && variant === 'oak' ? RAMP.white : RAMP.walnut;
  const trunk = pine ? 9 : 12, high = pine ? 16 : 46;
  for (let j = 0; j < high; j++) {
    const flare = j < 4 ? 4 - j : 0, tw = trunk + flare;
    p.rect(cx - (tw >> 1), by - j, tw, 1, bark[2]).rect(cx - (tw >> 1), by - j, 3, 1, bark[1]).rect(cx - (tw >> 1) + tw - 3, by - j, 3, 1, bark[3]);
    p.set(cx - (tw >> 1) - 1, by - j, softInk(bark)).set(cx - (tw >> 1) + tw, by - j, softInk(bark));
  }
  p.rect(cx - (trunk >> 1) - 1, by + 1, trunk + 4, 1, softInk(bark));
  for (let i = 0; i < 5; i++) p.rect(cx - 3 + between(rand, 0, 4), by - 4 - i * 5, 3, 1, bark === RAMP.white ? INK : bark[4]);
  if (pine) layeredPine(p, cx, by - 12, rand);
  else {
    // Four crowns, from a small round one to a wide one, mirrored at random.
    const r = CROWN[variant] || CROWN.oak, s = rand() < 0.5 ? -1 : 1;
    const crowns = [
      [[20, -50, 21, 18], [-20, -52, 22, 19], [1, -72, 27, 22], [3, -44, 23, 16]],
      [[17, -44, 18, 15], [-15, -46, 18, 16], [0, -60, 23, 19]],
      [[-22, -44, 20, 16], [22, -50, 20, 17], [-9, -64, 22, 19], [14, -70, 19, 16], [2, -46, 22, 15]],
      [[0, -52, 26, 24], [-13, -40, 17, 13], [14, -42, 16, 13]],
    ];
    p.line(cx - 3, by - 28, cx - 14, by - 42, bark[3]).line(cx + 3, by - 28, cx + 14, by - 40, bark[3]);
    pick(rand, crowns).forEach(([dx, dy, rx, ry]) => puff(p, cx + dx * s, by + dy, rx, ry, r, rand));
    if (variant === 'blossom' || variant === 'autumn') for (let i = 0; i < 7; i++) {
      const x = cx + between(rand, -26, 26), gy = by + between(rand, -4, 4);
      p.set(x, gy, r[1]).set(x + 1, gy, r[2]);
    }
  }
  return { pix: p, ox, oy };
}

function layeredPine(p, cx, base, rand) {
  const r = RAMP.pine;
  const tiers = rand() < 0.4 ? [[25, 24], [20, 21], [14, 19]] : [[31, 28], [26, 25], [20, 22], [13, 20]];
  let bottom = base;
  tiers.forEach(([half, tall], t) => {
    for (let j = 0; j < tall; j++) {
      const reach = half * Math.pow(j / tall, 0.85) + 1;
      const y = bottom - tall + j;
      for (let x = -Math.ceil(reach); x <= reach; x++) {
        const tooth = Math.abs(((x + 60 + t * 3) % 8) - 4);
        if (j > tall - 5 && tooth > tall - j) continue;
        const v = j / tall + x / half * 0.28 + (tooth / 4) * 0.22;
        const rim = Math.abs(x) > reach - 1.4 || (j > tall - 6 && tooth + 1.2 > tall - j);
        p.set(cx + x, y, rim ? r[4] : v < 0.42 ? r[0] : v < 0.78 ? r[1] : v < 1.02 ? r[2] : r[3]);
      }
    }
    for (let i = 0; i < half / 3; i++) {
      const x = cx + between(rand, -half * 0.5, half * 0.35), y = bottom - between(rand, 7, tall * 0.55);
      if (p.has(x, y) && p.has(x + 2, y + 1)) p.set(x, y, r[0]).set(x + 1, y + 1, r[0]).set(x + 2, y, r[0]);
    }
    bottom -= tall - 12;
  });
  p.rect(cx - 1, bottom - 13, 3, 3, r[0]);
}

export function rock({ w, h, seed }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 4);
  const count = w * h > 1 ? 3 + w : 2;
  shadow(p, 2, oy + H - 12, W - 3, 12);
  for (let i = 0; i < count; i++) {
    const rw = between(rand, 14, 20) + (w > 1 ? 4 : 0), rh = Math.round(rw * 0.75);
    boulder(p, Math.min(W - rw - 1, 1 + Math.round(i * (W - rw - 2) / Math.max(1, count - 1))), oy + H - 4 - rh - (i % 2) * between(rand, 0, 6), rw, rh);
  }
  return { pix: p, ox, oy };
}

export function boulder(p, x, y, w, h) {
  const r = RAMP.stone;
  p.ellipse(x, y, w, h, softInk(r)).ellipse(x + 1, y + 1, w - 2, h - 2, r[3]).ellipse(x + 1, y + 1, w - 3, h - 4, r[2]).ellipse(x + 2, y + 1, Math.round(w * 0.6), Math.round(h * 0.5), r[1]).rect(x + (w >> 2) + 1, y + 2, Math.max(2, w >> 2), 1, r[0]);
}

// Round-cornered water with a stone rim, koi and lily pads. Baked into the ground.
export function pond({ w, h, seed, frame = 0 }) {
  const rand = random(seed);
  const { p, ox, oy, W, H } = sheet(w, h, 6, 4, 6);
  const c = ['#a8ecf5', '#6fd3ec', '#46b6de', '#3498c8', '#2a7bab'];
  const wet = (x, y, pad) => {
    const dx = Math.abs((x + 0.5 - ox) / W * 2 - 1) * (1 + pad / W), dy = Math.abs((y + 0.5 - oy) / H * 2 - 1) * (1 + pad / H);
    return Math.pow(dx, 3.2) + Math.pow(dy, 3.2) + Math.sin(x / 9 + seed % 7) * 0.05 + Math.cos(y / 11) * 0.05 < 0.86;
  };
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (!wet(x, y, 0)) continue;
    const deep = wet(x, y - 8, 24) && wet(x, y, 34);
    p.set(x, y, !wet(x, y - 5, 0) ? c[4] : deep ? c[2] : c[1]);
  }
  for (let i = 0; i < W * H / 420; i++) {
    const x = between(rand, ox + 10, ox + W - 22), y = between(rand, oy + 10, oy + H - 10) + (frame + i) % 2;
    if (wet(x, y, 20) && wet(x + 8, y, 20)) p.rect(x, y, between(rand, 4, 9), 1, i % 3 ? c[1] : c[0]);
  }
  for (let i = 0; i < Math.max(2, W * H / 4200); i++) {
    const x = between(rand, ox + 16, ox + W - 28), y = between(rand, oy + 14, oy + H - 20), tone = i % 2 ? RAMP.orange : RAMP.coral;
    if (!wet(x, y, 40) || !wet(x + 12, y + 5, 40)) continue;
    p.rect(x + 1, y + 4, 10, 2, '#2a7bab80');
    p.art(x + frame % 2, y, ['..aaa...b', '.aacaa.bb', 'aaaaacab.', '.adaaa.bb', '..aaa...b'], { a: tone[1], b: tone[2], c: '#ffffff', d: INK });
  }
  for (let i = 0; i < Math.max(2, W * H / 3200); i++) {
    const x = between(rand, ox + 12, ox + W - 26), y = between(rand, oy + 12, oy + H - 18);
    if (!wet(x, y, 36) || !wet(x + 12, y + 7, 36)) continue;
    p.ellipse(x, y + 1, 12, 8, '#2a7bab').ellipse(x, y, 12, 8, RAMP.leaf[3]).ellipse(x + 1, y, 10, 6, RAMP.leaf[1]).line(x + 6, y + 3, x + 10, y + 1, RAMP.leaf[3]);
    if (i % 2) p.art(x + 2, y - 3, ['..a..', '.aba.', 'abcba', '.aaa.'], { a: RAMP.pink[1], b: RAMP.pink[0], c: RAMP.yellow[1] });
  }
  const rim = [];
  for (let a = 0; a < 360; a += 3) {
    const rad = a * Math.PI / 180;
    for (let d = Math.max(W, H); d > 4; d--) {
      const x = Math.round(ox + W / 2 + Math.cos(rad) * d), y = Math.round(oy + H / 2 + Math.sin(rad) * d);
      if (wet(x, y, 0)) { rim.push([x, y]); break; }
    }
  }
  let last = null;
  rim.sort((a, b) => a[1] - b[1]).filter(([x, y]) => {
    const near = last && last.some(([lx, ly]) => Math.hypot(lx - x, ly - y) < 11);
    if (near) return false;
    (last ||= []).push([x, y]);
    return true;
  }).forEach(([x, y]) => {
    const s = between(rand, 12, 17);
    boulder(p, Math.max(0, Math.min(p.w - s, x - (s >> 1))), Math.max(0, Math.min(p.h - 12, y - 6)), s, Math.round(s * 0.76));
  });
  return { pix: p, ox, oy };
}
