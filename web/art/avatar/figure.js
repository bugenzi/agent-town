import { Pix, mix } from '../pix.js';
import { RAMP } from '../palette.js';
import { HAIR } from './hair.js';
import { HAIR_COLORS, SKIN } from './look.js';

export const CELL = { w: 32, h: 48, cx: 16, foot: 44 };

const EDGE = '#1e1c30';
const EYE = '#2b2540';

// Fits the skull: half widths of the hair cap per row, counted from the crown.
const CAP = [4, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 6];

function paintHair(p, mask, tones, { top, band, wavy, round, tight }) {
  const [light, base, dark] = tones;
  const is = (x, y) => mask.has(x, y);
  for (let y = 0; y < mask.h; y++) for (let x = 0; x < mask.w; x++) {
    if (!is(x, y)) continue;
    const mark = mask.hexAt(x, y);
    if (mark === '#0000ff') { p.set(x, y, band); continue; }
    if (mark === '#ff0000') { p.set(x, y, dark); continue; }
    let tone = base;
    const wave = wavy ? Math.round(Math.sin(y / 2.2) * 1.2) : 0;
    const strand = (x + wave + 40) % 4;
    if (round) {
      const curl = (x + (y >> 1) * 3) % 5;
      tone = curl === 0 && y % 2 === 0 ? dark : curl === 2 && y % 2 && x + y < 34 ? light : base;
    } else if (y >= top + 3 && y <= top + 5 && x > 9 && x < 19 && (x + y) % 5 !== 0) tone = light;
    else if (y > top + 5 && strand === 0) tone = dark;
    if (tight && tone === dark) tone = base;
    if (x >= 22 || !is(x, y + 1) || !is(x + 1, y)) tone = dark;
    p.set(x, y, tone);
  }
}

function maskFromRows(style) {
  const m = new Pix(CELL.w, CELL.h);
  return m.art(6, style.top, style.front, { h: '#00ff00', k: '#ff0000', b: '#0000ff' });
}

function backMask(style) {
  const m = new Pix(CELL.w, CELL.h);
  const front = maskFromRows(style);
  for (let y = 0; y < CELL.h; y++) {
    let from = 99, to = -1;
    for (let x = 0; x < CELL.w; x++) if (front.has(x, y)) { from = Math.min(from, x); to = Math.max(to, x); }
    if (to < 0) continue;
    const isBand = front.hexAt(15, y) === '#0000ff';
    const split = style.tails && y > style.nape;
    if (y <= style.nape || (style.length && !split)) {
      const narrow = y >= style.nape - 1 && !style.length ? 1 : 0;
      m.rect(from + narrow, y, to - from + 1 - narrow * 2, 1, isBand ? '#0000ff' : '#00ff00');
    } else if (split) m.withMode('over', () => { for (let x = 0; x < CELL.w; x++) if (front.has(x, y)) m.set(x, y, front.hexAt(x, y)); });
  }
  const last = Math.max(...style.front.map((r, i) => style.top + i));
  for (let y = last + 1; y <= style.nape; y++) {
    const inset = y >= style.nape - 1 ? 2 + (y - style.nape + 1) : y >= style.nape - 3 ? 1 : 0;
    m.rect(8 + inset, y, 16 - inset * 2, 1, '#00ff00');
  }
  if (style.length && !style.tails) for (let x = 9; x < 23; x += 3) m.set(x, style.length, '#00ff00');
  return m;
}

function sideMask(style) {
  const m = new Pix(CELL.w, CELL.h);
  const green = '#00ff00';
  const crown = style.bun ? 11 : style.round ? 8 : style.quiff ? 10 : style.spiky ? 11 : 11;
  const grow = style.round ? 2 : 0;
  CAP.forEach((half, i) => {
    const y = crown + i;
    if (y < 18) m.rect(16 - half - grow, y, half * 2 + grow + (style.round ? 1 : 0), 1, green);
  });
  for (let y = 18; y <= style.nape; y++) {
    const down = y - 18;
    const front = down < style.fringe ? 23 - down * 2 : down < style.fringe + 3 ? 16 : style.side ? 14 : 13;
    const inset = y > style.nape - 2 ? y - style.nape + 2 : 0;
    m.rect(8 - grow + inset, y, Math.max(2, front - 8 + grow - inset), 1, green);
  }
  if (style.fringe > 2) m.rect(21, 18, 3, 1, green);
  if (style.side) for (let y = 21; y <= style.nape; y++) m.rect(7, y, 8, 1, green);
  if (style.length && !style.tails) for (let y = style.nape; y <= style.length - 1; y++) m.rect(7 + (y > style.length - 3 ? 1 : 0), y, 7 - (y > style.length - 3 ? 1 : 0), 1, green);
  if (style.tails) for (let y = 24; y <= style.length - 1; y++) m.rect(9 + ((y >> 1) % 2), y, 4, 1, y === style.length - 3 ? '#0000ff' : green);
  if (style.bun) m.ellipse(6, 5, 9, 8, green).rect(10, 11, 4, 2, '#0000ff');
  if (style.quiff) m.rect(14, 8, 8, 2, green).rect(17, 7, 6, 4, green).rect(22, 9, 3, 6, green).rect(8, 20, 6, style.nape - 20, '#ff0000');
  if (style.spiky) [[8, 10], [12, 9], [17, 8], [21, 10], [6, 15], [6, 20], [7, 25]].forEach(([x, y]) => m.rect(x, y, 2, 3, green));
  return m;
}

const swing = { stand: 0, strideA: 1, strideB: -1, sit: 0 };

function legs(p, look, view, pose, lift) {
  const b = look.bottom, s = look.shoes;
  const shoe = (x, y, w) => p.rect(x, y, w, 2, s[1]).rect(x, y + 1, w, 1, s[3]).set(x, y, s[0]);
  if (view === 'side') {
    if (pose === 'sit') {
      p.rect(12, 37, 11, 4, b[2]).rect(13, 37, 9, 1, b[1]).rect(12, 40, 8, 1, b[3]).rect(20, 40, 3, 2, b[3]);
      return shoe(20, 42, 5);
    }
    const bare = look.skirt ? SKIN[look.skin] : null;
    const leg = (reach, tone, raise) => {
      const color = bare ? bare[tone - 1] : b[tone];
      for (let k = 0; k < 6 - raise; k++) p.rect(14 + Math.round(reach * k / 5), 36 + k, 4, 1, color);
      shoe(14 + reach, 42 - raise, 5);
    };
    if (lift) { leg(-lift * 4, 3, lift > 0 ? 1 : 0); leg(lift * 4, 2, lift > 0 ? 0 : 1); } else leg(0, 2, 0);
    p.rect(12, 36, 8, 1, b[2]);
    if (look.skirt) p.rect(12, 36, 8, 2, b[1]).rect(11, 38, 10, 2, b[2]).rect(11, 39, 10, 1, b[3]);
    return p;
  }
  if (pose === 'sit') {
    p.rect(11, 38, 10, 3, b[2]).rect(11, 38, 10, 1, b[1]);
    if (view === 'back') return p.rect(12, 41, 8, 2, b[3]);
    p.rect(11, 40, 4, 2, b[3]).rect(17, 40, 4, 2, b[3]);
    shoe(11, 42, 4); shoe(17, 42, 4);
    return p;
  }
  const raised = { left: lift > 0 ? 2 : 0, right: lift < 0 ? 2 : 0 };
  const bare = look.skirt ? SKIN[look.skin][1] : null;
  for (const [x, up] of [[12, raised.left], [17, raised.right]]) {
    p.rect(x, 37, 3, 5 - up, bare || b[2]).rect(x + 2, 37, 1, 5 - up, bare ? SKIN[look.skin][2] : b[3]);
    shoe(x - (x === 12 ? 1 : 0), 42 - up, 4);
  }
  p.rect(12, 36, 8, 2, b[2]).rect(15, 38, 2, 1, b[4]);
  if (look.skirt) p.rect(11, 36, 10, 2, b[1]).rect(10, 38, 12, 2, b[2]).rect(10, 39, 12, 1, b[3]);
  return p;
}

function torso(p, look, view, pose, lift, oy) {
  const t = RAMP[look.topColor], skin = SKIN[look.skin], y = 29 + oy;
  const inner = look.top === 'overalls' ? RAMP.white : t;
  if (view === 'side') {
    p.rect(12, y, 8, 8, inner[2]).rect(12, y, 2, 8, inner[3]).rect(18, y + 1, 2, 6, inner[1]);
    if (look.top === 'overalls') p.rect(12, y + 3, 8, 5, t[2]).rect(12, y + 3, 2, 5, t[3]).rect(17, y, 2, 3, t[2]);
    if (look.top === 'stripes') for (let k = 1; k < 8; k += 3) p.rect(12, y + k, 8, 1, '#fbfbff');
    if (look.top === 'hoodie') p.rect(10, y - 1, 4, 3, t[1]).rect(10, y + 1, 4, 1, t[3]);
    const reach = pose === 'sit' ? null : lift * -3;
    if (reach === null) p.rect(14, y + 2, 4, 3, inner[1]).rect(16, y + 4, 5, 2, inner[1]).rect(16, y + 5, 5, 1, inner[3]).rect(21, y + 4, 2, 2, skin[1]);
    else {
      for (let k = 0; k < 6; k++) p.rect(14 + Math.round(reach * k / 5), y + 1 + k, 3, 1, k > 4 ? skin[1] : inner[1]).set(14 + Math.round(reach * k / 5), y + 1 + k, k > 4 ? skin[2] : inner[3]);
    }
    return p;
  }
  p.rect(11, y, 10, 9, inner[2]).rect(11, y, 3, 8, inner[1]).rect(19, y + 1, 2, 8, inner[3]).rect(11, y + 8, 10, 1, inner[3]);
  const front = view === 'front';
  if (look.top === 'stripes') for (let k = 2; k < 8; k += 3) p.rect(11, y + k, 10, 1, '#fbfbff');
  if (look.top === 'overalls') {
    p.rect(12, y + 3, 8, 6, t[2]).rect(12, y + 3, 8, 1, t[1]).rect(12, y, 2, 3, t[2]).rect(18, y, 2, 3, t[2]);
    if (front) p.set(13, y + 3, RAMP.yellow[1]).set(18, y + 3, RAMP.yellow[1]).rect(14, y + 5, 4, 2, t[3]);
  }
  if (look.top === 'jacket' && front) p.rect(14, y, 4, 8, '#fbfbff').rect(17, y, 1, 8, '#ccd3e3').rect(13, y, 1, 8, t[3]).rect(18, y, 1, 8, t[3]);
  if (look.top === 'shirt' && front) p.rect(13, y, 6, 1, '#fbfbff').set(14, y + 1, '#fbfbff').set(17, y + 1, '#fbfbff').set(15, y + 3, t[4]).set(15, y + 5, t[4]).rect(16, y + 1, 1, 7, t[3]);
  if (look.top === 'hoodie') {
    if (front) p.rect(12, y, 8, 1, t[3]).set(14, y + 1, '#fbfbff').set(14, y + 2, '#fbfbff').set(17, y + 1, '#fbfbff').set(17, y + 2, '#fbfbff').rect(13, y + 5, 6, 2, t[3]).rect(13, y + 5, 6, 1, t[1]);
    else p.rect(12, y, 8, 4, t[1]).rect(12, y + 4, 8, 1, t[3]);
  }
  if (look.top === 'sweater') p.rect(11, y + 4, 10, 1, t[0]).set(12, y + 3, t[0]).set(15, y + 3, t[0]).set(18, y + 3, t[0]).set(13, y + 5, t[0]).set(16, y + 5, t[0]).set(19, y + 5, t[0]);
  const armUp = { left: lift < 0 ? 1 : 0, right: lift > 0 ? 1 : 0 };
  if (pose === 'sit') {
    const dir = front ? 2 : 0;
    p.rect(9, y + 1, 2, 5, inner[1]).rect(21, y + 1, 2, 5, inner[3]).rect(9 + dir, y + 6, 2, 2, skin[1]).rect(21 - dir, y + 6, 2, 2, skin[1]);
    if (front) p.rect(9, y + 5, 3, 1, inner[3]).rect(20, y + 5, 3, 1, inner[3]);
    return p;
  }
  p.rect(9, y + 1, 2, 5 - armUp.left, inner[1]).rect(9, y + 6 - armUp.left, 2, 2, skin[1]).set(10, y + 5 - armUp.left, inner[3]).rect(11, y + 2, 1, 5, inner[3]);
  p.rect(21, y + 1, 2, 5 - armUp.right, inner[2]).rect(21, y + 6 - armUp.right, 2, 2, skin[2]).rect(20, y + 2, 1, 5, inner[4]);
  return p;
}

function face(p, look, view, oy, blink) {
  const [lit, skin, low] = SKIN[look.skin], y = 17 + oy;
  const blush = mix(skin, '#ff6f7d', 0.42);
  if (view === 'side') {
    p.round(9, y - 1, 14, 14, skin, 3).rect(17, y + 2, 5, 7, lit).rect(10, y + 11, 10, 1, low).set(23, y + 7, skin).set(23, y + 6, skin);
    p.rect(13, y + 5, 3, 4, skin).rect(13, y + 6, 1, 2, low).set(14, y + 6, lit);
    if (blink) p.rect(19, y + 6, 3, 1, EYE);
    else p.rect(19, y + 4, 3, 1, EYE).rect(20, y + 5, 2, 2, EYE).rect(19, y + 5, 1, 2, '#ffffff');
    p.rect(18, y + 8, 3, 1, blush).set(21, y + 10, low);
    return;
  }
  p.round(9, y - 1, 14, 14, skin, 3).rect(8, y + 5, 1, 3, skin).rect(23, y + 5, 1, 3, low);
  if (view === 'back') return;
  p.rect(12, y + 1, 7, 8, lit).rect(11, y + 11, 10, 1, low).rect(21, y + 3, 1, 7, low);
  for (const [x, white] of [[11, 11], [18, 20]]) {
    if (blink) { p.rect(x, y + 6, 3, 1, EYE); continue; }
    p.rect(x, y + 4, 3, 1, EYE).rect(x, y + 5, 3, 2, EYE).rect(white, y + 5, 1, 2, '#ffffff');
  }
  p.rect(10, y + 8, 2, 1, blush).rect(20, y + 8, 2, 1, blush).rect(15, y + 9, 2, 1, mix(low, '#a03a45', 0.4));
}

function beard(p, look, view, oy) {
  const [, base, dark] = HAIR_COLORS[look.hairColor], y = 17 + oy;
  if (view === 'back') return;
  const side = view === 'side';
  if (look.beard === 'moustache') p.rect(side ? 19 : 13, y + 8, side ? 4 : 6, 1, base).rect(side ? 19 : 13, y + 9, 1, 1, dark);
  else {
    const tone = look.beard === 'stubble' ? mix(SKIN[look.skin][1], base, 0.45) : base;
    if (side) p.rect(14, y + 8, 3, 4, tone).rect(15, y + 9, 8, 3, tone).rect(16, y + 12, 6, 1, tone).set(21, y + 10, dark);
    else {
      p.rect(9, y + 7, 2, 4, tone).rect(21, y + 7, 2, 4, tone).rect(10, y + 9, 12, 3, tone).rect(12, y + 12, 8, 1, tone).rect(13, y + 8, 6, 1, tone);
      p.rect(15, y + 10, 2, 1, mix(SKIN[look.skin][2], '#a03a45', 0.4));
    }
  }
}

function glasses(p, look, view, oy) {
  const y = 17 + oy;
  if (view === 'back') return;
  const c = look.glasses === 'shades' ? EDGE : look.glasses === 'round' ? '#8a5a44' : '#33365a';
  const lens = (x, w) => (look.glasses === 'shades' ? p.rect(x, y + 4, w, 3, c).rect(x + 1, y + 4, 1, 1, '#8a94b3') : p.frame(x, y + 3, w, 5, c, look.glasses === 'round' ? 1 : 0));
  if (view === 'side') { lens(18, 5); p.rect(12, y + 4, 6, 1, c); return; }
  lens(10, 5); lens(17, 5);
  p.rect(15, y + 5, 2, 1, c);
}

function hat(p, name, look, view, oy) {
  const t = RAMP[look.topColor], y = 11 + oy, side = view === 'side', front = view === 'front';
  const dome = (r, top, h, from = 8, w = 16) => {
    for (let j = 0; j < h; j++) {
      const inset = Math.max(0, [4, 2, 1][j] ?? 0);
      p.rect(from + inset, top + j, w - inset * 2, 1, r[2]).rect(from + inset, top + j, Math.max(1, 5 - inset), 1, r[1]).rect(from + w - inset - 3, top + j, 3, 1, r[3]);
    }
    p.rect(from + 5, top + 1, 4, 1, r[0]);
  };
  if (name === 'cap') {
    dome(t, y - 1, 7);
    p.rect(8, y + 5, 16, 1, t[3]);
    if (front) p.rect(8, y + 6, 16, 2, t[2]).rect(9, y + 6, 14, 1, t[1]).rect(8, y + 7, 16, 1, t[4]).rect(14, y + 1, 4, 3, '#fbfbff');
    if (side) p.rect(17, y + 6, 11, 2, t[2]).rect(17, y + 7, 11, 1, t[4]);
    p.rect(15, y - 2, 2, 1, t[1]);
  } else if (name === 'beanie') {
    dome(t, y - 1, 6);
    p.rect(7, y + 4, 18, 3, t[1]).rect(7, y + 6, 18, 1, t[3]);
    for (let x = 8; x < 25; x += 3) p.rect(x, y + 4, 1, 3, t[3]);
    p.ellipse(13, y - 5, 6, 5, '#fbfbff').rect(16, y - 2, 2, 1, '#ccd3e3');
  } else if (name === 'hardhat') {
    const r = RAMP.yellow;
    dome(r, y - 1, 7);
    p.rect(14, y - 2, 4, 7, r[1]).rect(17, y - 2, 1, 7, r[3]);
    p.rect(side ? 8 : 6, y + 5, 20, 2, r[1]).rect(side ? 8 : 6, y + 6, 20, 1, r[3]);
  } else if (name === 'explorer') {
    const r = RAMP.wood;
    dome(r, y - 1, 6);
    p.rect(8, y + 3, 16, 2, RAMP.walnut[3]).rect(5, y + 5, 22, 2, r[1]).rect(5, y + 6, 22, 1, r[3]).rect(6, y + 7, 3, 1, r[3]).rect(23, y + 7, 3, 1, r[3]);
  } else if (name === 'beret') {
    p.ellipse(6, y - 2, 20, 9, t[3]).ellipse(6, y - 2, 19, 7, t[2]).ellipse(8, y - 1, 9, 4, t[1]).rect(15, y - 3, 2, 2, t[3]).rect(8, y + 5, 16, 1, t[4]);
  } else if (name === 'visor') {
    const r = RAMP.teal;
    p.rect(8, y + 3, 16, 3, '#fbfbff').rect(8, y + 5, 16, 1, '#ccd3e3');
    if (front) p.rect(8, y + 6, 16, 2, `${r[2]}d0`).rect(9, y + 6, 14, 1, r[0]);
    if (side) p.rect(18, y + 6, 9, 2, `${r[2]}d0`).rect(18, y + 6, 9, 1, r[0]);
  } else if (name === 'scholar') {
    dome(RAMP.slate, y + 1, 5);
    p.poly([[16, y - 5], [28, y], [16, y + 5], [4, y]], '#4c546f').poly([[16, y - 4], [25, y], [16, y + 3], [7, y]], '#636d87');
    p.rect(view === 'back' ? 7 : 24, y, 1, 7, RAMP.yellow[2]).rect(view === 'back' ? 6 : 23, y + 6, 3, 3, RAMP.yellow[1]);
  } else if (name === 'headset' || name === 'headphones') {
    const r = name === 'headset' ? RAMP.slate : RAMP.red;
    const pads = side ? [13] : [6, 23];
    p.rect(10, y - 1, 12, 1, r[1]).rect(8, y, 3, 1, r[2]).rect(21, y, 3, 1, r[2]);
    if (!side) p.rect(7, y + 1, 1, 9, r[2]).rect(24, y + 1, 1, 9, r[2]);
    else p.rect(14, y, 2, 9, r[2]);
    pads.forEach(x => p.rect(x, y + 9, 3, 5, r[2]).rect(x, y + 9, 1, 5, r[1]));
    if (name === 'headset' && view !== 'back') p.rect(side ? 15 : 8, y + 14, side ? 6 : 4, 1, r[1]).rect(side ? 21 : 12, y + 14, 2, 1, RAMP.leaf[1]);
  } else if (name === 'bow') {
    const x = side ? 9 : 17;
    p.art(x, y - 2, ['aa...aa', 'abacaba', 'abbcbba', 'aa.c.aa'], { a: RAMP.pink[2], b: RAMP.pink[1], c: RAMP.pink[3] });
  } else if (name === 'flower') {
    p.art(side ? 12 : 20, y + 3, ['.aa.', 'abba', 'abba', '.aa.'], { a: '#ffffff', b: RAMP.yellow[2] });
  } else if (name === 'scarf') {
    const r = RAMP.coral;
    p.rect(10, 28 + oy, 12, 3, r[2]).rect(10, 28 + oy, 12, 1, r[1]).rect(side ? 12 : 17, 31 + oy, 3, 5, r[2]).rect(side ? 12 : 17, 35 + oy, 3, 1, r[0]);
  }
}

// Sub-agents are shorter. Scaling the sprite would break its pixels, so rows of the body are taken out instead.
function squash(p, rows) {
  const out = new Pix(p.w, p.h);
  let to = p.h - 1;
  for (let y = p.h - 1; y >= 0; y--) {
    if (rows.includes(y)) continue;
    for (let x = 0; x < p.w; x++) if (p.has(x, y)) out.set(x, to, p.hexAt(x, y));
    to--;
  }
  return out;
}

const COVERS_CROWN = new Set(['cap', 'beanie', 'hardhat', 'explorer', 'beret', 'scholar']);

// dir is down, up or right. Left is mirrored by the caller.
export function drawFigure(look, dir, pose, { blink = false } = {}) {
  const p = new Pix(CELL.w, CELL.h);
  const view = dir === 'down' ? 'front' : dir === 'up' ? 'back' : 'side';
  const lift = swing[pose];
  const oy = pose === 'sit' ? 3 : lift ? -1 : 0;
  const style = HAIR[look.hair];
  const tones = HAIR_COLORS[look.hairColor];
  const topper = look.job || look.extra;
  const covered = COVERS_CROWN.has(topper);

  legs(p, look, view, pose, lift);
  const long = style.length && !style.tails;
  if (long && view === 'front') p.rect(9, 27 + oy, 14, 6, tones[2]);
  torso(p, look, view, pose, lift, oy);
  if (look.badge && view !== 'back') {
    const x = view === 'side' ? 18 : 17;
    p.rect(x, 32 + oy, 3, 3, '#ffffff').rect(x, 34 + oy, 3, 1, '#ccd3e3').set(x + 1, 31 + oy, RAMP.yellow[2]).set(x + 1, 32 + oy, RAMP.blue[2]);
  }

  const head = new Pix(CELL.w, CELL.h);
  face(head, look, view, 0, blink);
  if (look.beard && !style.length) beard(head, look, view, 0);
  let mask = view === 'front' ? maskFromRows(style) : view === 'back' ? backMask(style) : sideMask(style);
  if (covered) {
    const kept = new Pix(CELL.w, CELL.h);
    for (let y = 14; y < CELL.h; y++) for (let x = 0; x < CELL.w; x++) if (mask.has(x, y)) kept.set(x, y, mask.hexAt(x, y));
    mask = kept;
  }
  if (view !== 'back') for (let y = 14; y < 24; y++) for (let x = 8; x < 24; x++) {
    if (mask.has(x, y) && !mask.has(x, y + 1) && head.has(x, y + 1) && y + 1 < 21) head.set(x, y + 1, SKIN[look.skin][2]);
  }
  const cropped = style.tight ? tones.map(c => mix(c, SKIN[look.skin][2], 0.28)) : tones;
  paintHair(head, mask, cropped, { ...style, top: Math.max(style.top, 9), band: RAMP[look.topColor][1] });
  if (look.glasses) glasses(head, look, view, 0);
  p.blit(head, 0, oy);
  if (topper) hat(p, topper, look, view, oy);
  return (look.badge ? squash(p, pose === 'sit' ? [35, 38, 40] : [32, 34, 38, 39]) : p).outline(EDGE);
}
