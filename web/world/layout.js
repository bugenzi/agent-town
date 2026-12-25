// Builds the town map from the list of places. Pure and deterministic: all variety comes from a hash of the place ids.
//
// A prop's x, y, w, h is its footprint in tiles. Its picture may rise above the footprint, never below or beside it.
// A 'top' wall is a face WALL_H tiles tall that starts at row y. Side walls run w tiles down from y along the outer
// edge of column x, and that whole column is solid. Windows and paintings hang on the lower row of a face.

export const TILE = 32;
export const WALL_H = 2;
export const GROUND = Object.freeze({
  grass: 0, plank: 1, carpetSlate: 2, carpetBlue: 3, carpetStripe: 4, tileLight: 5, carpetGreen: 6, woodDark: 7, path: 8, water: 9,
});

const FOOTPRINT = {
  desk: [3, 1], chair: [1, 1], sofa: [3, 1], armchair: [1, 1], roundTable: [2, 1], meetingTable: [4, 2], plant: [1, 1],
  bookshelf: [3, 1], rug: [4, 3], lamp: [1, 1], whiteboard: [2, 1], painting: [2, 1], window: [3, 1], waterCooler: [1, 1],
  coffee: [3, 1], cabinet: [2, 1], pingpong: [2, 3], serverRack: [1, 1], container: [3, 2], globe: [2, 1], aquarium: [2, 1],
  tree: [3, 1], rock: [1, 1], pond: [8, 5], bench: [2, 1], sign: [1, 1],
};
const SEATING = new Set(['chair', 'sofa', 'armchair']);
const FLAT = new Set(['rug', 'painting', 'window']);
const TALL = new Set(['desk', 'bookshelf', 'cabinet', 'whiteboard', 'coffee', 'waterCooler', 'serverRack', 'aquarium', 'plant', 'lamp']);

const SPECIALS = ['special:lounge', 'special:library', 'special:web', 'special:home', 'special:docker'];
const DESKS_BY_SHARE = [[0.24, 12], [0.11, 8], [0.055, 6], [0.02, 4], [0.008, 3], [0, 2]];
const POD = {
  2: { rows: [1, 1], minWidth: 5 }, 3: { rows: [2, 1], minWidth: 7 }, 4: { rows: [2, 2], minWidth: 7 },
  6: { rows: [3, 3], minWidth: 10 }, 8: { rows: [4, 4], minWidth: 13 }, 12: { rows: [6, 6], minWidth: 21 },
};
const POD_STYLES = ['carpetSlate', 'carpetBlue', 'carpetGreen', 'carpetSlate', 'carpetBlue', 'woodDark'];
const ROOM_LOOKS = [
  ['purple', 'carpetSlate'], ['teal', 'tileLight'], ['blue', 'carpetBlue'], ['orange', 'plank'], ['purple', 'tileLight'],
  ['slate', 'woodDark'], ['pink', 'tileLight'], ['green', 'carpetGreen'], ['cream', 'carpetBlue'],
];
const ROOM_PLANS = ['round', 'boss', 'meeting', 'bench', 'den'];
const SOFA_SETS = [
  { sofa: 'coral', armchair: 'purple', rug: 'cream' }, { sofa: 'blue', armchair: 'orange', rug: 'indigo' },
  { sofa: 'sand', armchair: 'orange', rug: 'teal' }, { sofa: 'teal', armchair: 'beanbag', rug: 'coral' },
];

const PARK = { left: 7, right: 7, top: 5, bottom: 6 };
const SIDE_W = 11;
const BAND_H = 7;
const AISLE = 3;
const LOUNGE_H = BAND_H * 2 + AISLE;
const TOP_FLOOR = 6;
const HOME_FLOOR = 7;
const FLEX = 3;
const NOOK_W = 7;

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function dice(text) {
  let a = hash(text);
  const roll = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  roll.pick = list => list[Math.floor(roll() * list.length)];
  roll.chance = p => roll() < p;
  roll.int = (lo, hi) => lo + Math.floor(roll() * (hi - lo + 1));
  return roll;
}

const sum = list => list.reduce((a, b) => a + b, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- places

function choosePlaces(places, maxRooms) {
  const byId = new Map(places.map(p => [p.id, p]));
  const specials = SPECIALS.map(id => byId.get(id) ?? { id, kind: 'special', name: id.slice(id.indexOf(':') + 1), weight: 0 });
  const total = { repo: 0, service: 0 };
  const rest = [...byId.values()].filter(p => !SPECIALS.includes(p.id));
  for (const p of rest) total[p.kind === 'service' ? 'service' : 'repo'] += p.weight || 0;
  const sized = rest.map(p => {
    const kind = p.kind === 'service' ? 'service' : 'repo';
    const share = total[kind] ? (p.weight || 0) / total[kind] : 0;
    return { ...p, kind, desks: DESKS_BY_SHARE.find(([least]) => share >= least)[1] };
  });
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1);
  const bySize = (a, b) => b.desks - a.desks || (a.kind === b.kind ? 0 : a.kind === 'repo' ? -1 : 1) || byName(a, b);
  const kept = sized.sort(bySize).slice(0, Math.max(0, maxRooms - SPECIALS.length));
  return { specials, repos: kept.filter(p => p.kind === 'repo'), services: kept.filter(p => p.kind === 'service') };
}

// ---------------------------------------------------------------- floor plan

const podWidth = pod => (pod.nook ? NOOK_W : POD[pod.desks].minWidth);
const packedWidth = pods => sum(pods.map(podWidth)) + AISLE * Math.max(0, pods.length - 1);

function pack(repos, bins) {
  for (const repo of repos) {
    const fitting = bins.filter(b => packedWidth([...b.pods, repo]) <= b.width);
    if (!fitting.length) return null;
    fitting.reduce((a, b) => (b.width - packedWidth(b.pods) > a.width - packedWidth(a.pods) ? b : a)).pods.push(repo);
  }
  return bins;
}

function planFor(repos, services, loungeW, cell, extraRows) {
  const hallW = loungeW + AISLE * 2 + (cell ? (cell + AISLE) * 2 : 0);
  const cells = cell ? Array.from({ length: 4 }, () => ({ width: cell, pods: [] })) : [];
  const rows = Array.from({ length: extraRows }, () => ({ width: hallW - AISLE * 2, pods: [] }));
  const nooks = Array.from({ length: Math.floor(repos.length / 6) }, (_, i) => ({ id: `nook:${i}`, nook: true }));
  if (!pack([...repos, ...nooks], [...cells, ...rows])) return null;

  const hallH = 4 + LOUNGE_H + extraRows * (BAND_H + AISLE) + AISLE;
  const buildingW = hallW + SIDE_W * 2;
  const w = buildingW + PARK.left + PARK.right;
  const h = PARK.top + WALL_H + TOP_FLOOR + WALL_H + hallH + WALL_H + HOME_FLOOR + WALL_H + PARK.bottom;
  const perSide = Math.floor((hallH + WALL_H) / (TOP_FLOOR + WALL_H));
  const libraryW = clamp(Math.round(buildingW * 0.22), 17, 22);
  const webW = clamp(Math.round(buildingW * 0.2), 16, 20);
  const topRooms = Math.max(0, Math.floor((buildingW - libraryW - webW - 11) / 12));
  const bottomRooms = hallW >= 48 ? 2 : 0;
  if (topRooms + perSide * 2 - 1 + bottomRooms < services.length) return null;

  const bins = [...cells, ...rows];
  const waste = bins.length ? sum(bins.map(b => b.width - packedWidth(b.pods))) / sum(bins.map(b => b.width)) : 0;
  const cost = Math.abs(Math.log(w / h / 1.5)) * 1.2 + Math.log(w * h) * 0.7 + waste;
  return { cost, w, h, hallW, hallH, buildingW, loungeW, cell, cells, rows, perSide, libraryW, webW, topRooms, bottomRooms };
}

function choosePlan(repos, services) {
  let best = null;
  for (const loungeW of [22, 24, 26]) {
    for (let cell = 0; cell <= 50; cell += cell ? 1 : 7) {
      for (let extraRows = 0; extraRows <= 7; extraRows++) {
        const plan = planFor(repos, services, loungeW, cell, extraRows);
        if (plan && (!best || plan.cost < best.cost - 1e-9)) best = plan;
      }
    }
  }
  return best;
}

const WALL_DECOR = {
  inside(length) {
    const items = [];
    for (let left = length, i = 0; left >= 3; i++) {
      const item = i % 2 && left < 12 ? ['painting', 2, 'art'] : ['window', left >= 10 ? 4 : 3, null];
      items.push(item);
      left -= item[1] + 1;
    }
    return items;
  },
  gallery: length => Array(length < 4 ? 0 : Math.max(1, Math.floor(length / 7))).fill(['painting', 2, 'art']),
  outside: length => (length < 3 ? [] : length < 5 ? [['window', 3, null]] : Array(Math.floor((length + 1) / 6) || 1).fill(['window', 4, null])),
};

// ---------------------------------------------------------------- building site: tiles, walls and furniture

function createSite(w, h) {
  const ground = new Uint8Array(w * h);
  const solid = new Uint8Array(w * h);
  const slow = new Uint8Array(w * h);
  const busy = new Uint8Array(w * h);
  const indoor = new Uint8Array(w * h);
  const wallFace = new Uint8Array(w * h);
  const hung = new Uint8Array(w * h);
  const walls = [];
  const props = [];

  const paint = (map, x, y, pw, ph, value) => {
    for (let j = Math.max(0, y); j < Math.min(h, y + ph); j++) map.fill(value, j * w + Math.max(0, x), j * w + Math.min(w, x + pw));
  };
  const every = (x, y, pw, ph, test) => {
    if (x < 0 || y < 0 || x + pw > w || y + ph > h) return false;
    for (let j = y; j < y + ph; j++) for (let i = x; i < x + pw; i++) if (!test(j * w + i)) return false;
    return true;
  };
  const isFree = i => !solid[i] && !busy[i];

  const site = {
    w, h, ground, solid, slow, walls, props,
    floor(x, y, pw, ph, kind) {
      paint(ground, x, y, pw, ph, GROUND[kind]);
      paint(indoor, x, y, pw, ph, 1);
    },
    outside(x, y, pw, ph, kind) { paint(ground, x, y, pw, ph, GROUND[kind]); },
    keepFree(x, y, pw, ph) { paint(busy, x, y, pw, ph, 1); },
    free: (x, y, pw = 1, ph = 1) => every(x, y, pw, ph, isFree),
    openAir: (x, y, pw, ph) => every(x, y, pw, ph, i => !indoor[i] && isFree(i) && ground[i] === GROUND.grass),

    // Returns whether the prop found room, so plans can offer more furniture than a small room holds.
    put(kind, x, y, { w: pw = FOOTPRINT[kind][0], h: ph = FOOTPRINT[kind][1], variant = null, dir = null, room = null } = {}) {
      const prop = { kind, x, y, w: pw, h: ph, variant, room: room?.id ?? null, ...(dir && { dir }) };
      if (kind === 'rug') {
        if (!every(x, y, pw, ph, i => !solid[i])) return false;
      } else if (FLAT.has(kind)) {
        if (!every(x, y - 1, pw, WALL_H, i => wallFace[i] && !hung[i])) return false;
        paint(hung, x, y - 1, pw, WALL_H, 1);
      } else {
        if (!every(x, y, pw, ph, isFree)) return false;
        paint(busy, x, y, pw, ph, 1);
        paint(SEATING.has(kind) ? slow : solid, x, y, pw, ph, 1);
        if (TALL.has(kind) && y >= WALL_H && wallFace[(y - 1) * w + x]) paint(hung, x, y - WALL_H, pw, WALL_H, 1);
      }
      props.push(prop);
      return true;
    },

    // `gap` is a door as [first tile, width].
    face(x, y, length, color, gap = [x + length, 0]) {
      paint(indoor, x, y, length, WALL_H, 1);
      const after = gap[0] + gap[1];
      for (const [from, run] of [[x, gap[0] - x], [after, x + length - after]]) {
        if (run <= 0) continue;
        walls.push({ x: from, y, w: run, side: 'top', color });
        paint(solid, from, y, run, WALL_H, 1);
        paint(wallFace, from, y, run, WALL_H, 1);
      }
    },
    sideWall(side, x, y, length, color, gap = [y + length, 0]) {
      const after = gap[0] + gap[1];
      for (const [from, run] of [[y, gap[0] - y], [after, y + length - after]]) {
        if (run <= 0) continue;
        walls.push({ x, y: from, w: run, side, color });
        paint(solid, x, from, 1, run, 1);
      }
    },

    // Decorates the parts of a face that no tall furniture covers. style: 'inside' mixes windows and paintings,
    // 'gallery' hangs a painting now and then, 'outside' is the evenly spaced window front seen from the park.
    hang(x, y, length, style, room = null) {
      const open = i => i < x + length && wallFace[y * w + i] && !hung[y * w + i];
      for (let i = x; i < x + length; i++) {
        if (!open(i)) continue;
        let end = i;
        while (open(end)) end++;
        const items = WALL_DECOR[style](end - i);
        const loose = end - i - sum(items.map(it => it[1]));
        let used = 0;
        items.forEach(([kind, width, variant], k) => {
          site.put(kind, i + used + Math.round(loose * (k + 1) / (items.length + 1)), y + 1, { w: width, variant, room });
          used += width;
        });
        i = end;
      }
    },
  };
  return site;
}

function newRoom(place, x, y, w, h, walled, style) {
  return {
    id: place.id, name: place.name, kind: place.kind, x, y, w, h, walled, style,
    seats: [], stands: [], label: { x: x + w / 2, y: walled ? y : y - 1 },
  };
}

// Puts a chair, sofa or armchair and registers its tiles as seats. `room` is null for furniture that nobody uses.
function seat(site, room, kind, x, y, dir, variant = null) {
  if (!site.put(kind, x, y, { room, dir, variant })) return false;
  if (room) for (let i = 0; i < FOOTPRINT[kind][0]; i++) room.seats.push({ x: x + i, y, dir, kind: kind === 'sofa' ? 'sofa' : 'chair' });
  return true;
}

function deskWithSeat(site, room, x, y, variant) {
  if (!site.free(x, y, 3, 1) || !site.free(x + 1, y + 1)) return false;
  site.put('desk', x, y, { room, variant });
  site.put('chair', x + 1, y + 1, { room, dir: 'up', variant: 'office' });
  room?.seats.push({ x: x + 1, y: y + 1, dir: 'up', kind: 'desk' });
  return true;
}

function cafeTable(site, room, x, y, chairs = 'wood') {
  if (!site.put('roundTable', x, y, { w: 1, room })) return;
  seat(site, room, 'chair', x, y - 1, 'down', chairs);
  seat(site, room, 'chair', x, y + 1, 'up', chairs);
  seat(site, room, 'chair', x - 1, y, 'right', chairs);
  seat(site, room, 'chair', x + 1, y, 'left', chairs);
}

function longTable(site, room, x, y, w, chairs = 'blue') {
  if (!site.put('meetingTable', x, y, { w, room })) return;
  for (let i = 0; i < w; i += 2) {
    seat(site, room, 'chair', x + i, y - 1, 'down', chairs);
    seat(site, room, 'chair', x + i, y + 2, 'up', chairs);
  }
  seat(site, room, 'chair', x - 1, y, 'right', chairs);
  seat(site, room, 'chair', x + w, y, 'left', chairs);
}

// Two sofas and two armchairs around a table, 7 by 5 tiles.
function sofaGroup(site, room, x, y, set) {
  site.put('rug', x, y, { w: 7, h: 5, room, variant: set.rug });
  seat(site, room, 'sofa', x + 2, y, 'down', set.sofa);
  site.put('roundTable', x + 2, y + 2, { w: 3, room });
  seat(site, room, 'sofa', x + 2, y + 4, 'up', set.sofa);
  seat(site, room, 'armchair', x, y + 2, 'right', set.armchair);
  seat(site, room, 'armchair', x + 6, y + 2, 'left', set.armchair);
}

// Two armchairs with a small table between them, 3 tiles wide.
function chatCorner(site, room, x, y, set) {
  seat(site, room, 'armchair', x, y, 'right', set.armchair);
  site.put('roundTable', x + 1, y, { w: 1, room });
  seat(site, room, 'armchair', x + 2, y, 'left', set.armchair);
}

// Standing spots: scattered free tiles, at least one tile apart.
function addStands(site, room, reachable, limit) {
  const spots = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (reachable[y * site.w + x] && site.free(x, y)) spots.push({ x, y, order: hash(`${room.id}:${x - room.x}:${y - room.y}`) });
    }
  }
  spots.sort((a, b) => a.order - b.order);
  for (const gap of [2, 1]) {
    for (const { x, y } of spots) {
      if (room.stands.length >= limit) return;
      if (room.stands.every(s => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) >= gap)) room.stands.push({ x, y });
    }
    if (room.stands.length >= 4) return;
  }
}

function flood(site, from) {
  const seen = new Uint8Array(site.w * site.h);
  const queue = [from.y * site.w + from.x];
  seen[queue[0]] = 1;
  for (const i of queue) {
    const x = i % site.w;
    for (const next of [x > 0 ? i - 1 : -1, x < site.w - 1 ? i + 1 : -1, i - site.w, i + site.w]) {
      if (next < 0 || next >= seen.length || seen[next] || site.solid[next]) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

// ---------------------------------------------------------------- open areas

const PLANTS = ['tall', 'bush', 'flower', 'tall', 'bamboo', 'cactus'];
const DESK_LOOKS = {
  carpetSlate: ['monitor', 'dual', 'laptop', 'plants', 'dual'], carpetBlue: ['monitor', 'laptop', 'plants', 'monitor', 'retro'],
  carpetGreen: ['plants', 'laptop', 'monitor', 'plants'], woodDark: ['retro', 'laptop', 'monitor', 'retro'],
};

// A strip of decor beside or between the desks.
function decorStrip(site, room, x, y, w, h, roll) {
  const last = y + h - 1;
  if (w <= 0) return;
  if (w === 1) {
    site.put(...roll.pick([
      ['plant', x, y, { variant: 'tall', room }], ['plant', x, y, { variant: 'bamboo', room }], ['waterCooler', x, y, { room }],
      ['cabinet', x, y, { w: 1, variant: 'drawers', room }],
    ]));
    if (roll.chance(0.4)) site.put('lamp', x, last, { variant: 'shade', room });
    else site.put('plant', x, last, { variant: roll.pick(PLANTS), room });
    return;
  }
  if (w === 2) {
    site.put(...roll.pick([
      ['bookshelf', x, y, { w: 2, room }], ['cabinet', x, y, { variant: 'drawers', room }], ['whiteboard', x, y, { room }],
      ['aquarium', x, y, { room }], ['cabinet', x, y, { variant: 'tall', room }],
    ]));
    const side = roll.int(0, 1);
    const low = roll.int(0, 3);
    if (low < 2) site.put('plant', x + side, last, { variant: roll.pick(PLANTS), room });
    if (low === 1) site.put('lamp', x + 1 - side, last, { variant: 'bulbs', room });
    if (low === 2) for (const i of [0, 1]) site.put('plant', x + i, last, { variant: 'bush', room });
    if (low === 3) seat(site, room, 'armchair', x + side, last, 'up', 'beanbag');
    return;
  }
  const mid = x + Math.floor((w - 3) / 2);
  const set = roll.pick(SOFA_SETS);
  site.put('rug', mid, y + 2, { w: 3, h: h - 3, room, variant: set.rug });
  if (roll.chance(0.6)) site.put('bookshelf', mid, y, { room });
  else {
    site.put('whiteboard', mid, y, { room });
    site.put('plant', mid + 2, y, { variant: 'tall', room });
  }
  if (roll.chance(0.4)) chatCorner(site, room, mid, y + 3, set);
  else {
    seat(site, room, 'sofa', mid, y + 2, 'down', set.sofa);
    site.put('roundTable', mid + 1, y + 4, { w: 1, room });
  }
  if (w > 3) site.put('plant', x + w - 1, y, { variant: 'bamboo', room });
  site.put('plant', x, last, { variant: roll.pick(PLANTS), room });
}

function buildPod(site, repo, x, bandY, w, neighbours) {
  const roll = dice(repo.id);
  const [topDesks, bottomDesks] = POD[repo.desks].rows;
  const h = repo.desks >= 6 || roll.chance(0.4) ? BAND_H : BAND_H - 1;
  const y = bandY + (h < BAND_H && roll.chance(0.5) ? 1 : 0);
  const near = new Set(neighbours.filter(n => Math.max(n.x - x - w, x - n.x - n.w) < 6 && Math.max(n.y - y - h, y - n.y - n.h) < 6).map(n => n.style));
  const first = roll.int(0, POD_STYLES.length - 1);
  const styles = POD_STYLES.map((_, i) => POD_STYLES[(first + i) % POD_STYLES.length]);
  const style = styles.find(s => !near.has(s)) ?? styles[0];
  const room = newRoom(repo, x, y, w, h, false, style);
  site.floor(x, y, w, h, style);

  const spare = w - topDesks * 3;
  const aisle = topDesks > 4 ? Math.min(spare, spare >= 5 ? 3 : 2) : 0;
  const margin = spare - aisle;
  const left = margin >= 4 ? 1 : aisle ? Math.floor(margin / 2) : roll.chance(0.5) ? margin : 0;
  const half = aisle ? topDesks / 2 : topDesks;
  const deskX = i => x + left + i * 3 + (i >= half ? aisle : 0);
  const looks = DESK_LOOKS[style];
  const shift = roll.int(0, looks.length - 1);
  for (let i = 0; i < topDesks; i++) deskWithSeat(site, room, deskX(i), y, looks[(i + shift) % looks.length]);
  const lowerShift = roll.chance(0.5) ? topDesks - bottomDesks : 0;
  for (let i = 0; i < bottomDesks; i++) deskWithSeat(site, room, deskX(i + lowerShift), y + h - 2, looks[(i * 2 + shift + 1) % looks.length]);
  if (bottomDesks < topDesks) {
    const cx = deskX(lowerShift ? 0 : topDesks - 1);
    const set = roll.pick(SOFA_SETS);
    site.put('rug', cx, y + h - 3, { w: 3, h: 3, room, variant: spare < 3 ? set.rug : 'round' });
    if (spare < 3) chatCorner(site, room, cx, y + h - 2, set);
    else for (const [dx, dir] of [[0, 'right'], [2, 'left']]) seat(site, room, 'armchair', cx + dx, y + h - 2, dir, 'beanbag');
  }
  decorStrip(site, room, x, y, left, h, roll);
  decorStrip(site, room, x + left + topDesks * 3 + aisle, y, margin - left, h, roll);
  if (aisle) decorStrip(site, room, deskX(half) - aisle, y, aisle, h, roll);
  for (const s of room.seats.filter(s => s.kind === 'desk')) {
    if (roll.chance(0.25)) site.put(...roll.pick([['plant', s.x + 1, s.y, { variant: 'cactus', room }], ['cabinet', s.x + 1, s.y, { w: 1, variant: 'drawers', room }], ['plant', s.x - 1, s.y, { variant: 'flower', room }]]));
  }
  return room;
}

const NOOKS = ['garden', 'meeting', 'reading', 'cafe'];

// Shared corners between the pods. They belong to no place.
function buildNook(site, kind, x, y, w, h, roll) {
  const cx = x + Math.floor(w / 2);
  if (kind === 'garden') {
    site.floor(x, y, w, h, 'grass');
    for (let i = 0; i < w; i++) if (i < 2 || i >= w - 2) site.put('plant', x + i, y, { variant: 'bush' });
    for (const px of [x, x + w - 1]) site.put('plant', px, y + 1, { variant: 'bamboo' });
    site.put('tree', cx - 1, y + 3, { variant: roll.pick(['blossom', 'autumn']) });
    if (w >= 9) site.put('tree', x, y + h - 2, { variant: 'blossom' });
    site.put('bench', cx - 1, y + h - 2, { dir: 'down' });
    for (const px of [x, x + w - 1]) site.put('plant', px, y + h - 1, { variant: 'flower' });
    site.put('rock', x + w - 1, y + h - 3, {});
  } else if (kind === 'meeting') {
    site.floor(x, y, w, h, 'tileLight');
    const tw = w >= 9 ? 6 : 4;
    longTable(site, null, x + Math.floor((w - tw) / 2), y + 3, tw, 'red');
    site.put('whiteboard', cx - 1, y, {});
    site.put('plant', x, y, { variant: 'tall' });
    site.put('plant', x + w - 1, y, { variant: 'tall' });
    site.put('plant', x + w - 1, y + h - 1, { variant: 'bush' });
    site.put('plant', x, y + h - 1, { variant: 'bush' });
  } else if (kind === 'reading') {
    site.floor(x, y, w, h, 'carpetGreen');
    for (let i = x; i + 3 < x + w; i += 3) site.put('bookshelf', i, y, {});
    site.put('lamp', x + w - 1, y, { variant: 'shade' });
    site.put('rug', cx - 2, y + 2, { w: 5, h: 4, variant: 'cream' });
    chatCorner(site, null, cx - 1, y + 3, SOFA_SETS[1]);
    seat(site, null, 'sofa', cx - 1, y + 5, 'up', 'blue');
    site.put('plant', x, y + h - 1, { variant: 'tall' });
    site.put('plant', x + w - 1, y + h - 1, { variant: 'flower' });
  } else {
    site.floor(x, y, w, h, 'woodDark');
    site.put('coffee', x, y, {});
    site.put('waterCooler', x + 3, y, {});
    site.put('plant', x + w - 1, y, { variant: 'bamboo' });
    for (let i = x + 1; i < x + w - 1; i += 4) cafeTable(site, null, i, y + 4);
  }
}

// Fills one row of the hall: pods in a mixed order, spare width goes to a nook, wider pods and wider aisles.
function buildRow(site, bin, x, y, nooks, rooms) {
  const order = [...bin.pods].sort((a, b) => hash(`row:${a.id}`) - hash(`row:${b.id}`));
  const blocks = order.map(pod => ({ ...(pod.nook ? { nook: nooks.next() } : { repo: pod }), w: podWidth(pod) }));
  const roll = dice(`row:${order.map(r => r.id).join()}:${x}:${y}`);
  let spare = bin.width - packedWidth(bin.pods);
  while (spare >= (blocks.length ? AISLE + 5 : 5)) {
    const gap = blocks.length ? AISLE : 0;
    const most = Math.min(9, spare - gap);
    const w = spare - gap - most > 0 && spare - gap - most < AISLE + 5 ? Math.max(5, Math.min(most, spare - gap - FLEX)) : most;
    blocks.splice(roll.int(0, blocks.length), 0, { nook: nooks.next(), w });
    spare -= w + gap;
  }
  for (let turn = 0; spare > 0 && turn < blocks.length * FLEX; turn++) {
    blocks[turn % blocks.length].w++;
    spare--;
  }
  let at = x;
  blocks.forEach((block, i) => {
    if (block.repo) rooms.push(buildPod(site, block.repo, at, y, block.w, rooms.filter(r => r.kind === 'repo')));
    else buildNook(site, block.nook, at, y, block.w, BAND_H, roll);
    const gaps = blocks.length - 1 - i;
    const extra = gaps ? Math.ceil(spare / gaps) : 0;
    spare -= extra;
    at += block.w + AISLE + extra;
  });
}

function buildLounge(site, place, x, y, w) {
  const h = LOUNGE_H;
  const room = newRoom(place, x, y, w, h, false, 'carpetStripe');
  const half = Math.floor((w - 2) / 2);
  const rx = x + w - half;
  const low = y + BAND_H + AISLE;
  site.floor(x, y, w, h, 'carpetStripe');
  site.floor(x, y, half, BAND_H + 1, 'tileLight');
  site.floor(rx, low - 1, half, BAND_H + 1, 'tileLight');

  const sofas = (sx, sy, set) => {
    const inner = sx + Math.floor((half - 7) / 2);
    sofaGroup(site, room, inner, sy + 1, set);
    site.put('plant', inner, sy + 1, { variant: 'flower', room });
    site.put('plant', inner + 6, sy + 1, { variant: 'tall', room });
    site.put('plant', inner, sy + 5, { variant: 'bush', room });
    site.put('lamp', inner + 6, sy + 5, { variant: 'shade', room });
  };
  sofas(x, y, SOFA_SETS[0]);
  site.put('bookshelf', x, y, { w: 2, room });
  site.put('bookshelf', x + half - 2, y, { w: 2, room });
  sofas(rx, low, SOFA_SETS[1]);

  site.put('plant', rx, y, { variant: 'bamboo', room });
  site.put('plant', rx + 1, y, { variant: 'bamboo', room });
  site.put('pingpong', rx + 2, y + 2, { room });
  site.put('aquarium', rx + half - 4, y, { room });
  site.put('plant', rx + half - 1, y, { variant: 'tall', room });
  cafeTable(site, room, rx + half - 3, y + 3);
  seat(site, room, 'armchair', rx + half - 1, y + 6, 'left', 'beanbag');
  seat(site, room, 'armchair', rx + half - 3, y + 6, 'right', 'beanbag');

  site.put('coffee', x, low, { room });
  site.put('waterCooler', x + 3, low, { room });
  site.put('cabinet', x + 4, low, { variant: 'drawers', room });
  site.put('plant', x + half - 1, low, { variant: 'tall', room });
  cafeTable(site, room, x + 2, low + 4);
  cafeTable(site, room, x + half - 3, low + 3);
  site.put('plant', x, low + BAND_H - 1, { variant: 'bush', room });
  site.put('plant', x + half - 1, low + BAND_H - 1, { variant: 'flower', room });
  return room;
}

// ---------------------------------------------------------------- walled rooms

function furnish(site, room, plan, x, y, w, h, roll) {
  const cx = x + Math.floor(w / 2);
  const right = x + w;
  const set = roll.pick(SOFA_SETS);
  if (plan === 'round') {
    const chairs = roll.pick(['blue', 'wood', 'red']);
    const centers = w >= 9 ? [x + 2, right - 3] : [cx];
    for (const tx of centers) {
      site.put('rug', tx - 1, y + 2, { w: 3, h: 3, room, variant: 'round' });
      cafeTable(site, room, tx, y + 3, chairs);
    }
    site.put('whiteboard', x + 1, y, { room });
    site.put('cabinet', right - 3, y, { variant: 'drawers', room });
  } else if (plan === 'boss') {
    const dx = w >= 11 ? x + 2 : cx - 1;
    site.put('rug', dx - 1, y + 1, { w: 5, h: 4, room, variant: set.rug });
    site.put('desk', dx, y + 2, { room, variant: roll.pick(['laptop', 'plants']) });
    seat(site, room, 'chair', dx + 1, y + 1, 'down', 'office');
    for (const i of [0, 1, 2]) seat(site, room, 'chair', dx + i, y + 3, 'up', 'red');
    if (w >= 11) {
      seat(site, room, 'sofa', right - 4, y + 1, 'down', set.sofa);
      site.put('roundTable', right - 3, y + 3, { w: 1, room });
      seat(site, room, 'armchair', right - 1, y + 3, 'left', set.armchair);
    }
    site.put('bookshelf', x, y, { room });
    site.put('cabinet', right - 2, y, { variant: 'tall', room });
  } else if (plan === 'meeting') {
    const tw = w >= 11 ? 6 : 4;
    const tx = cx - Math.floor(tw / 2);
    site.put('rug', tx - 1, y + 1, { w: tw + 2, h: 4, room, variant: 'teal' });
    longTable(site, room, tx, y + 2, tw, roll.pick(['blue', 'red']));
    site.put('whiteboard', cx - 1, y, { room });
    site.put('waterCooler', right - 2, y, { room });
  } else if (plan === 'bench') {
    const desks = Math.min(3, Math.floor(w / 3));
    const kit = roll.chance(0.5) ? ['dual', 'monitor', 'retro'] : ['monitor', 'laptop', 'plants'];
    for (let i = 0; i < desks; i++) deskWithSeat(site, room, x + i * 3, y, kit[i]);
    site.put('waterCooler', x + desks * 3, y, { room });
    site.put('rug', x + 1, y + h - 4, { w: 5, h: 4, room, variant: set.rug });
    seat(site, room, 'sofa', x + 2, y + h - 1, 'up', set.sofa);
    site.put('roundTable', x + 2, y + h - 3, { w: 3, room });
    if (w >= 11) {
      seat(site, room, 'armchair', right - 2, y + h - 2, 'left', set.armchair);
      site.put('bookshelf', right - 3, y, { w: 2, room });
    }
  } else {
    site.put('rug', x, y + 1, { w: 6, h: 4, room, variant: set.rug });
    seat(site, room, 'sofa', x + 1, y + 1, 'down', set.sofa);
    site.put('roundTable', x + 1, y + 3, { w: 3, room });
    seat(site, room, 'armchair', x + 5, y + 3, 'left', set.armchair);
    seat(site, room, 'armchair', x, y + 3, 'right', set.armchair);
    if (w >= 11) cafeTable(site, room, right - 3, y + 3);
    site.put('aquarium', right - 3, y, { room });
    site.put('lamp', x + 5, y, { variant: 'bulbs', room });
  }
  const corners = [[right - 1, y, 'tall'], [x, y, 'tall'], [x, y + h - 1, 'bush'], [right - 1, y + h - 1, roll.pick(PLANTS)]];
  for (const [px, py, variant] of corners) site.put('plant', px, py, { variant, room });
}

function furnishLibrary(site, room, x, y, w, h) {
  for (let i = 0; i < Math.floor((w - 1) / 3); i++) if (i !== 2) site.put('bookshelf', x + i * 3, y, { room });
  site.put('plant', x + 7, y, { variant: 'tall', room });
  site.put('plant', x + w - 1, y, { variant: 'tall', room });
  site.put('bookshelf', x, y + 2, { room });
  site.put('bookshelf', x, y + 4, { room });
  site.put('rug', x + 5, y + 1, { w: 6, h: 4, room, variant: 'cream' });
  longTable(site, room, x + 6, y + 2, 4, 'wood');
  const rx = x + w - 4;
  site.put('rug', rx, y + 1, { w: 3, h: 3, room, variant: 'coral' });
  chatCorner(site, room, rx, y + 2, SOFA_SETS[1]);
  site.put('lamp', x + w - 1, y + 2, { variant: 'shade', room });
  site.put('lamp', x + 4, y + 1, { variant: 'shade', room });
  site.put('plant', x + w - 1, y + h - 1, { variant: 'bush', room });
}

function furnishWeb(site, room, x, y, w, h) {
  site.put('painting', x + 2, y - 1, { w: 3, variant: 'map', room });
  site.put('plant', x, y, { variant: 'tall', room });
  site.put('rug', x, y + 1, { w: 7, h: 4, room, variant: 'indigo' });
  site.put('globe', x + 2, y + 2, { variant: 'globe', room });
  seat(site, room, 'armchair', x, y + 3, 'right', 'orange');
  seat(site, room, 'armchair', x + 5, y + 3, 'left', 'orange');
  const desks = Math.min(3, Math.floor((w - 8) / 3));
  for (let i = 0; i < desks; i++) deskWithSeat(site, room, x + w - desks * 3 + i * 3, y, ['dual', 'monitor', 'dual'][i]);
  site.put('globe', x + 6, y, { w: 1, variant: 'telescope', room });
  site.put('globe', x + 8, y + h - 2, { w: 1, variant: 'telescope', room });
  deskWithSeat(site, room, x + w - 3, y + 3, 'laptop');
  site.put('plant', x + w - 1, y + h - 1, { variant: 'bush', room });
  site.put('plant', x, y + h - 1, { variant: 'cactus', room });
}

// The door is on the left, so the containers stand along the right wall.
function furnishDocker(site, room, x, y, w, h) {
  for (let i = 0; i < 5; i++) site.put('serverRack', x + i, y, { room });
  site.put('whiteboard', x + 6, y, { room });
  const colors = ['blue', 'orange', 'teal'];
  for (let i = 0; i * 2 + 4 <= h; i++) site.put('container', x + w - 3, y + 2 + i * 2, { variant: colors[i], room });
  deskWithSeat(site, room, x + 2, y + 2, 'dual');
  deskWithSeat(site, room, x + 2, y + (h > 6 ? h - 2 : 4), 'monitor');
  site.put('plant', x, y + h - 1, { variant: 'cactus', room });
}

function furnishHome(site, room, x, y, w, h, [gateX, gateW]) {
  site.put('rug', gateX, y, { w: gateW, h, room, variant: 'coral' });
  const desks = Math.floor((gateX - x - 1) / 3);
  for (let i = 0; i < desks; i++) {
    deskWithSeat(site, room, x + i * 3, y, ['laptop', 'monitor', 'plants'][i % 3]);
    deskWithSeat(site, room, x + i * 3, y + 4, ['monitor', 'retro', 'laptop'][i % 3]);
  }
  site.put('plant', gateX - 1, y, { variant: 'tall', room });
  site.put('plant', gateX - 1, y + h - 1, { variant: 'bush', room });
  site.put('plant', gateX + gateW, y, { variant: 'tall', room });
  site.put('sign', gateX + gateW, y + h - 1, { room });
  const rx = gateX + gateW + 1;
  sofaGroup(site, room, rx + Math.max(0, Math.floor((x + w - rx - 7) / 2)), y + 1, SOFA_SETS[2]);
  site.put('cabinet', rx, y, { variant: 'drawers', room });
  site.put('coffee', x + w - 4, y, { room });
  site.put('plant', x + w - 1, y + h - 1, { variant: 'flower', room });
}

// The open kitchen between the rooms along the top wall. A hedge with gaps parts it from the corridor.
function furnishKitchen(site, x, y, w) {
  const counters = [
    at => { site.put('coffee', at, y, {}); site.put('waterCooler', at + 3, y, {}); site.put('cabinet', at + 4, y, { variant: 'drawers' }); },
    at => { site.put('aquarium', at + 1, y, {}); site.put('plant', at + 3, y, { variant: 'tall' }); },
    at => { site.put('plant', at, y, { variant: 'bamboo' }); seat(site, null, 'sofa', at + 1, y, 'down', 'sand'); site.put('plant', at + 4, y, { variant: 'bamboo' }); },
    at => { site.put('cabinet', at + 1, y, { variant: 'tall' }); site.put('bookshelf', at + 3, y, { w: 2 }); },
  ];
  const zones = Math.max(1, Math.floor(w / 9));
  const step = w / zones;
  for (let i = 0; i < zones; i++) {
    const from = x + Math.round(step * i);
    counters[i % counters.length](from + Math.max(0, Math.floor((step - 6) / 2)));
    const tx = from + Math.floor(step / 2);
    if (i % 2) longTable(site, null, tx - 2, y + 3, 4, 'wood');
    else for (const dx of step >= 9 ? [-2, 2] : [0]) cafeTable(site, null, tx + dx, y + 3);
    for (let j = 0; j < 5; j++) site.put('plant', tx - 2 + j, y + TOP_FLOOR + 1, { variant: j % 2 ? 'flower' : 'bush' });
  }
}

// ---------------------------------------------------------------- outside

function buildPark(site, { right, gate, entrance }) {
  const roll = dice(`park:${site.w}:${site.h}`);
  site.outside(gate[0], entrance.y, gate[1], site.h - entrance.y, 'path');
  site.keepFree(gate[0], entrance.y, gate[1], site.h - entrance.y);

  const pondX = right - 8;
  const pondY = entrance.y - 1;
  const walk = pondX - 1 - gate[0] - gate[1];
  site.outside(gate[0] + gate[1], pondY + 2, walk, 2, 'path');
  site.keepFree(gate[0] + gate[1], pondY + 2, walk, 2);
  site.put('pond', pondX, pondY, {});
  site.outside(pondX + 1, pondY, 6, 5, 'water');
  site.outside(pondX, pondY + 1, 8, 3, 'water');
  for (const [dx, dy] of [[-1, 1], [8, 1], [8, 4], [2, 5], [-1, 4]]) site.put('rock', pondX + dx, pondY + dy, {});
  for (const [dx, dy] of [[1, -2], [5, -2], [4, 6]]) site.put('bench', pondX + dx, pondY + dy, {});
  for (const [dx, dy] of [[-2, 0], [9, 3], [0, 6]]) site.put('plant', pondX + dx, pondY + dy, { variant: 'flower' });

  site.put('sign', gate[0] - 2, entrance.y + 1, {});
  for (const dx of [-1, gate[1]]) site.put('plant', gate[0] + dx, entrance.y, { variant: 'bush' });

  // A tree is drawn up to three rows above its trunk, so that much sky has to be open.
  const phase = roll() * 6;
  for (let y = 1; y < site.h; y += 2) {
    for (let x = roll.int(-2, 0); x < site.w - 2; x += 3) {
      const tx = x + roll.int(0, 1);
      const ty = y + roll.int(0, 1);
      const rise = Math.min(3, ty);
      if (tx < 0 || ty >= site.h || !site.openAir(tx, ty - rise, 3, rise + 1)) continue;
      const density = Math.sin(tx / 6 + phase) + Math.cos(ty / 5 + phase) + (Math.min(tx, site.w - 3 - tx) < 3 ? 0.5 : 0);
      if (!roll.chance(density > 0.7 ? 0.75 : density > -0.3 ? 0.3 : 0.07)) continue;
      const pines = Math.sin(tx / 9 - phase) + Math.sin(ty / 7) > 0.2;
      site.put('tree', tx, ty, { variant: roll.chance(0.07) ? roll.pick(['blossom', 'autumn']) : pines ? 'pine' : 'oak' });
    }
  }
  for (let i = 0; i < site.w * site.h / 90; i++) {
    const x = roll.int(0, site.w - 1);
    const y = roll.int(0, site.h - 1);
    if (site.openAir(x, y, 1, 1)) site.put(...(roll.chance(0.3) ? ['rock', x, y, {}] : ['plant', x, y, { variant: roll.pick(['flower', 'bush']) }]));
  }
}

// ---------------------------------------------------------------- the town

function cycle(list) {
  let i = 0;
  return { next: () => list[i++ % list.length] };
}

export function buildLayout(places, { maxRooms = 26 } = {}) {
  const { specials, repos, services } = choosePlaces(places, maxRooms);
  const special = Object.fromEntries(specials.map(p => [p.id.slice(p.id.indexOf(':') + 1), p]));
  let plan = choosePlan(repos, services);
  while (!plan) {
    (services.length ? services : repos).pop();
    plan = choosePlan(repos, services);
  }
  const site = createSite(plan.w, plan.h);
  const rooms = [];

  const left = PARK.left;
  const hallX = left + SIDE_W;
  const hallEnd = hallX + plan.hallW;
  const right = hallEnd + SIDE_W;
  const top = PARK.top;
  const hallY = top + WALL_H + TOP_FLOOR + WALL_H;
  const hallBottom = hallY + plan.hallH;
  site.floor(hallX, hallY, plan.hallW, plan.hallH, 'plank');

  const slots = assignSlots(services, plan);
  slots.right.unshift(special.docker);
  const nooks = cycle(NOOKS);
  const looks = cycle(ROOM_LOOKS);
  const plans = cycle(ROOM_PLANS);

  buildTopRow();
  buildHall();
  buildSide(slots.left, 'left');
  buildSide(slots.right, 'right');
  const gate = buildBottom();
  const entrance = { x: gate[0] + Math.floor(gate[1] / 2), y: hallBottom + WALL_H + HOME_FLOOR + WALL_H };
  buildPark(site, { right, gate, entrance });

  const reachable = flood(site, entrance);
  for (const room of rooms) addStands(site, room, reachable, room.id === 'special:lounge' ? 40 : room.id === 'special:home' ? 24 : 12);
  const byId = new Map(rooms.map(r => [r.id, r]));
  return {
    w: site.w, h: site.h, ground: site.ground, solid: site.solid, slow: site.slow, walls: site.walls, props: site.props,
    rooms, roomFor: id => byId.get(id) ?? byId.get('special:home'), entrance,
  };

  function buildTopRow() {
    const y = top + WALL_H;
    const mid = plan.buildingW - plan.libraryW - plan.webW;
    const widths = slots.top.map(s => (s.desks >= 8 ? 14 : 12));
    while (widths.length && mid - sum(widths) < 11) widths[widths.indexOf(Math.max(...widths))]--;
    const kitchenW = mid - sum(widths);
    const before = Math.ceil(slots.top.length / 2);
    const blocks = [{ special: special.library, w: plan.libraryW }];
    slots.top.forEach((service, i) => {
      if (i === before) blocks.push({ kitchen: true, w: kitchenW });
      blocks.push({ service, w: widths[i] });
    });
    if (slots.top.length <= before) blocks.push({ kitchen: true, w: kitchenW });
    blocks.push({ special: special.web, w: plan.webW });

    let x = left;
    for (const block of blocks) {
      const last = x + block.w === right;
      const place = block.special ?? block.service;
      const [color, style] = block.kitchen ? ['slate', 'plank'] : block.special === special.library ? ['green', 'carpetGreen']
        : block.special === special.web ? ['blue', 'woodDark'] : looks.next();
      const height = WALL_H + TOP_FLOOR + WALL_H;
      site.floor(x, y, block.w, TOP_FLOOR + (block.kitchen ? WALL_H : 0), style);
      site.face(x, top, block.w, color);
      site.sideWall('left', x, top, height, block.kitchen ? 'slate' : color);
      if (last) site.sideWall('right', right - 1, top, height, color);
      const innerW = block.w - 1 - (last ? 1 : 0);
      if (block.kitchen) {
        furnishKitchen(site, x + 1, y, innerW);
        site.hang(x + 1, top, innerW, 'inside');
        x += block.w;
        continue;
      }
      const room = newRoom(place, x, top, block.w, WALL_H + TOP_FLOOR, true, style);
      const own = dice(place.id);
      const from = Math.max(x + 2, hallX + 1);
      const to = Math.min(x + block.w - 5, hallEnd - 4);
      const door = block.special ? (block.special === special.library ? to - 1 : from + 1) : own.int(from, to);
      site.floor(door, y + TOP_FLOOR, 3, WALL_H, style);
      site.face(x, y + TOP_FLOOR, block.w, color, [door, 3]);
      site.keepFree(door, y + TOP_FLOOR - 1, 3, WALL_H + 2);
      if (block.special === special.library) furnishLibrary(site, room, x + 1, y, innerW, TOP_FLOOR);
      else if (block.special === special.web) furnishWeb(site, room, x + 1, y, innerW, TOP_FLOOR);
      else furnish(site, room, plans.next(), x + 1, y, innerW, TOP_FLOOR, own);
      site.hang(x + 1, top, innerW, 'inside', room);
      if (door - 1 >= hallX) site.put('plant', door - 1, hallY, { variant: own.pick(['tall', 'flower']) });
      if (door + 3 < hallEnd) site.put('plant', door + 3, hallY, { variant: own.pick(['tall', 'bush']) });
      const faceFrom = Math.max(x + 1, hallX);
      site.hang(faceFrom, y + TOP_FLOOR, Math.min(x + block.w, hallEnd) - faceFrom, 'gallery');
      rooms.push(room);
      x += block.w;
    }
  }

  function buildHall() {
    const above = Math.floor(plan.rows.length / 2);
    let y = hallY + 4;
    const x = hallX + AISLE;
    plan.rows.slice(0, above).forEach(row => { buildRow(site, row, x, y, nooks, rooms); y += BAND_H + AISLE; });
    const loungeX = plan.cell ? x + plan.cell + AISLE : x;
    rooms.push(buildLounge(site, special.lounge, loungeX, y, plan.loungeW));
    plan.cells.forEach((cell, i) => {
      buildRow(site, cell, i % 2 ? loungeX + plan.loungeW + AISLE : x, y + (i > 1 ? BAND_H + AISLE : 0), nooks, rooms);
    });
    y += LOUNGE_H + AISLE;
    plan.rows.slice(above).forEach(row => { buildRow(site, row, x, y, nooks, rooms); y += BAND_H + AISLE; });
  }

  // Rooms stacked below the corner of the top row. `null` in the list is a shared meeting room.
  function buildSide(list, side) {
    const x = side === 'left' ? left : hallEnd;
    const inner = side === 'left' ? left + SIDE_W - 1 : hallEnd;
    const outer = side === 'left' ? left : right - 1;
    const innerSide = side === 'left' ? 'right' : 'left';
    const innerX = x + 1;
    const innerW = SIDE_W - 2;
    const spare = plan.hallH - (list.length * (TOP_FLOOR + WALL_H) - WALL_H);
    let y = hallY - WALL_H;
    list.forEach((place, i) => {
      const extra = clamp(Math.floor(spare / list.length) + (i < spare % list.length ? 1 : 0), 0, 2);
      const h = TOP_FLOOR + extra;
      const isDocker = place === special.docker;
      const [color, style] = isDocker ? ['orange', 'carpetSlate'] : looks.next();
      const own = dice(place ? place.id : `shared:${side}:${i}`);
      const room = place ? newRoom(place, x, y, SIDE_W, WALL_H + h, true, style) : null;
      site.floor(x, y + WALL_H, SIDE_W, h, style);
      if (i > 0) site.face(x, y, SIDE_W, color);
      else if (room) Object.assign(room, { y: y + WALL_H, h });
      const door = [y + WALL_H + h - 4, 3];
      site.sideWall(side, outer, y, WALL_H + h, color);
      site.sideWall(innerSide, inner, y, WALL_H + h, color, door);
      site.keepFree(side === 'left' ? inner - 1 : inner, door[0], 3, door[1]);
      if (isDocker) furnishDocker(site, room, innerX, y + WALL_H, innerW, h);
      else furnish(site, room, plans.next(), innerX, y + WALL_H, innerW, h, own);
      site.hang(innerX, y, innerW, 'gallery', room);
      if (room) rooms.push(room);
      y += WALL_H + h;
    });
    site.face(x, y, SIDE_W, 'slate');
    site.hang(x + 1, y, SIDE_W - 2, 'outside');
    const rest = hallBottom - y;
    if (rest > 0) site.sideWall(innerSide, inner, y + WALL_H, rest, 'slate');
  }

  function buildBottom() {
    const y = hallBottom + WALL_H;
    const sideW = plan.bottomRooms ? 13 : 0;
    const homeW = Math.min(30, plan.hallW - 2 - sideW * 2);
    const total = homeW + sideW * 2;
    const start = hallX + Math.floor((plan.hallW - total) / 2);
    const homeX = start + sideW;
    const gateX = homeX + Math.floor((homeW - 4) / 2);
    const blocks = [
      ...(sideW ? [{ x: start, w: sideW, place: slots.bottom[0] ?? null }] : []),
      { x: homeX, w: homeW, place: special.home },
      ...(sideW ? [{ x: homeX + homeW, w: sideW, place: slots.bottom[1] ?? null }] : []),
    ];
    site.face(hallX, hallBottom, start - hallX, 'slate');
    site.face(start + total, hallBottom, hallEnd - start - total, 'slate');
    site.hang(hallX, hallBottom, start - hallX, 'outside');
    site.hang(start + total, hallBottom, hallEnd - start - total, 'outside');
    for (const [i, block] of blocks.entries()) {
      const isHome = block.place === special.home;
      const last = i === blocks.length - 1;
      const own = dice(block.place ? block.place.id : `shared:bottom:${i}`);
      const [color, style] = isHome ? ['cream', 'plank'] : looks.next();
      const door = isHome ? [gateX, 4] : [own.int(block.x + 2, block.x + block.w - 5), 3];
      const room = block.place ? newRoom(block.place, block.x, hallBottom, block.w, WALL_H + HOME_FLOOR, true, style) : null;
      site.floor(block.x, hallBottom, block.w, WALL_H + HOME_FLOOR, style);
      site.face(block.x, hallBottom, block.w, color, door);
      site.sideWall('left', block.x, hallBottom, WALL_H + HOME_FLOOR + WALL_H, color);
      if (last) site.sideWall('right', block.x + block.w - 1, hallBottom, WALL_H + HOME_FLOOR + WALL_H, color);
      site.keepFree(door[0], hallBottom - 1, door[1], WALL_H + 2);
      const innerW = block.w - 1 - (last ? 1 : 0);
      if (isHome) {
        site.keepFree(gateX, y, 4, HOME_FLOOR);
        furnishHome(site, room, block.x + 1, y, innerW, HOME_FLOOR, [gateX, 4]);
      } else furnish(site, room, plans.next(), block.x + 1, y, innerW, HOME_FLOOR, own);
      site.hang(block.x + 1, hallBottom, innerW, 'gallery', room);
      if (room) rooms.push(room);
    }
    const south = y + HOME_FLOOR;
    site.floor(gateX, south, 4, WALL_H, 'plank');
    site.face(start, south, total, 'slate', [gateX, 4]);
    site.keepFree(gateX, south, 4, WALL_H);
    for (const block of blocks) site.hang(block.x + 1, south, block.w - 2, 'outside');
    return [gateX, 4];
  }
}

// Which service gets which room. The left column always holds at least one room, so the hall never looks cut off.
function assignSlots(services, plan) {
  const queue = [...services];
  const slots = { top: [], left: [], right: [], bottom: [] };
  const space = { top: plan.topRooms, left: plan.perSide, right: plan.perSide - 1, bottom: plan.bottomRooms };
  const order = ['top', 'left', 'top', 'right', 'top', 'left', 'bottom', 'top', 'right', 'bottom'];
  for (let i = 0; queue.length; i++) {
    const wing = order[i % order.length];
    if (slots[wing].length < space[wing]) slots[wing].push(queue.shift());
  }
  if (!slots.left.length) slots.left.push(null);
  return slots;
}
