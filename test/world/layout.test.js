import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLayout, GROUND, TILE, WALL_H } from '../../web/world/layout.js';
import { SPECIALS, repo, service, special, town } from './town.js';

const SIZES = [0, 1, 5, 26, 60];
const KINDS = new Set(['desk', 'chair', 'sofa', 'armchair', 'roundTable', 'meetingTable', 'plant', 'bookshelf', 'rug', 'lamp',
  'whiteboard', 'painting', 'window', 'waterCooler', 'coffee', 'cabinet', 'pingpong', 'serverRack', 'container', 'globe',
  'aquarium', 'tree', 'rock', 'pond', 'bench', 'sign']);
const VARIANTS = {
  desk: ['monitor', 'dual', 'laptop', 'plants', 'retro'],
  plant: ['tall', 'bush', 'cactus', 'flower', 'bamboo'],
  tree: ['oak', 'pine', 'blossom', 'autumn'],
};
const FLAT = new Set(['rug', 'window', 'painting']);
const SEATING = new Set(['chair', 'sofa', 'armchair']);

const at = (layout, x, y) => y * layout.w + x;
const plain = layout => JSON.stringify({ ...layout, ground: [...layout.ground], solid: [...layout.solid] });
const covers = (p, x, y) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h;
const kindsIn = (layout, id) => new Set(layout.props.filter(p => p.room === id).map(p => p.kind));
const desksIn = room => room.seats.filter(s => s.kind === 'desk').length;
const spots = layout => layout.rooms.flatMap(r => [...r.seats, ...r.stands]);

function reach(layout, from, allowed = () => true) {
  const seen = new Uint8Array(layout.w * layout.h);
  const queue = [from];
  seen[at(layout, from.x, from.y)] = 1;
  for (const { x, y } of queue) {
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= layout.w || ny >= layout.h) continue;
      const i = at(layout, nx, ny);
      if (seen[i] || layout.solid[i] || !allowed(nx, ny)) continue;
      seen[i] = 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

test('tiles are 32 px and the grounds have distinct numbers', () => {
  assert.equal(TILE, 32);
  const names = ['grass', 'plank', 'carpetSlate', 'carpetBlue', 'carpetStripe', 'tileLight', 'carpetGreen', 'woodDark', 'path', 'water'];
  assert.deepEqual(Object.keys(GROUND), names);
  assert.equal(new Set(Object.values(GROUND)).size, names.length);
});

for (const n of SIZES) {
  test(`every seat and stand is reachable from the entrance with ${n} places`, () => {
    const layout = buildLayout(town(n));
    const seen = reach(layout, layout.entrance);
    for (const room of layout.rooms) {
      for (const s of [...room.seats, ...room.stands]) {
        assert.ok(seen[at(layout, s.x, s.y)], `${room.id} ${s.x},${s.y}`);
        assert.ok(covers(room, s.x, s.y), `${room.id} ${s.x},${s.y} lies outside its room`);
      }
      assert.ok(room.seats.length >= 2, `${room.id} has ${room.seats.length} seats`);
      assert.ok(room.stands.length >= 2, `${room.id} has ${room.stands.length} stands`);
    }
  });

  test(`furniture is known, inside the map and never stacked with ${n} places`, () => {
    const layout = buildLayout(town(n));
    const owner = new Map();
    for (const p of layout.props) {
      assert.ok(KINDS.has(p.kind), p.kind);
      if (VARIANTS[p.kind]) assert.ok(VARIANTS[p.kind].includes(p.variant), `${p.kind} ${p.variant}`);
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= layout.w && p.y + p.h <= layout.h, `${p.kind} leaves the map`);
      if (FLAT.has(p.kind)) continue;
      for (let y = p.y; y < p.y + p.h; y++) {
        for (let x = p.x; x < p.x + p.w; x++) {
          const key = `${x},${y}`;
          assert.ok(!owner.has(key), `${p.kind} on top of ${owner.get(key)} at ${key}`);
          owner.set(key, p.kind);
        }
      }
    }
    for (const s of spots(layout)) {
      const under = owner.get(`${s.x},${s.y}`);
      assert.ok(under === undefined || SEATING.has(under), `${under} on a seat at ${s.x},${s.y}`);
      assert.equal(layout.solid[at(layout, s.x, s.y)], 0);
    }
  });

  test(`seats and stands are all different tiles with ${n} places`, () => {
    const keys = spots(buildLayout(town(n))).map(s => `${s.x},${s.y}`);
    assert.equal(new Set(keys).size, keys.length);
  });

  test(`walled rooms have a door gap of 2 tiles or more with ${n} places`, () => {
    const layout = buildLayout(town(n));
    for (const room of layout.rooms.filter(r => r.walled)) {
      const inside = reach(layout, room.seats[0], (x, y) => covers(room, x, y));
      const crossing = (x, y, nx, ny) => covers(room, x, y) && inside[at(layout, x, y)] && !covers(room, nx, ny)
        && !layout.solid[at(layout, nx, ny)];
      let widest = 0;
      const scan = (length, open) => {
        for (let i = 0, run = 0; i < length; i++) {
          run = open(i) ? run + 1 : 0;
          widest = Math.max(widest, run);
        }
      };
      scan(room.w, i => crossing(room.x + i, room.y, room.x + i, room.y - 1));
      scan(room.w, i => crossing(room.x + i, room.y + room.h - 1, room.x + i, room.y + room.h));
      scan(room.h, i => crossing(room.x, room.y + i, room.x - 1, room.y + i));
      scan(room.h, i => crossing(room.x + room.w - 1, room.y + i, room.x + room.w, room.y + i));
      assert.ok(widest >= 2, `${room.id} has a gap of ${widest}`);
    }
  });

  test(`rooms never overlap and open areas keep 3 tiles of corridor with ${n} places`, () => {
    const { rooms } = buildLayout(town(n));
    for (const [i, a] of rooms.entries()) {
      for (const b of rooms.slice(i + 1)) {
        const dx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
        const dy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
        const gap = Math.max(dx, dy);
        assert.ok(gap >= (a.walled && b.walled ? 0 : 3), `${a.id} and ${b.id} are ${gap} apart`);
      }
    }
  });
}

test('the same places give the same map in any order', () => {
  const places = town(24);
  assert.equal(plain(buildLayout([...places].reverse())), plain(buildLayout(places)));
});

test('a small weight change moves nothing', () => {
  const places = town(24);
  const grown = places.map((p, i) => (i % 3 ? p : { ...p, weight: p.weight * 1.01 }));
  assert.equal(plain(buildLayout(grown)), plain(buildLayout(places)));
});

test('the five special places always exist', () => {
  const layout = buildLayout([]);
  assert.deepEqual(layout.rooms.map(r => r.id).sort(), [...SPECIALS].sort());
});

test('a special place from the server keeps its name and is not doubled', () => {
  const layout = buildLayout([special('special:lounge', 'Lounge'), repo('atlas')]);
  assert.deepEqual(layout.rooms.filter(r => r.id === 'special:lounge').map(r => r.name), ['Lounge']);
});

test('places over the limit fold into home, the lightest first', () => {
  const layout = buildLayout(town(60), { maxRooms: 26 });
  assert.equal(layout.rooms.length, 26);
  assert.equal(layout.roomFor('repo:harbor').id, 'repo:harbor');
  const folded = town(60).at(-1).id;
  assert.equal(layout.roomFor(folded).id, 'special:home');
});

test('an unknown or missing place is home', () => {
  const layout = buildLayout(town(5));
  assert.equal(layout.roomFor('repo:nowhere').id, 'special:home');
  assert.equal(layout.roomFor(null).id, 'special:home');
});

test('heavier repos get more desks, from 2 to 12', () => {
  const layout = buildLayout([repo('atlas', 9000), repo('harbor', 2000), repo('quill', 5)]);
  const [big, middle, small] = ['atlas', 'harbor', 'quill'].map(n => desksIn(layout.roomFor(`repo:${n}`)));
  assert.equal(big, 12);
  assert.ok(middle > small && middle < big);
  assert.equal(small, 2);
});

test('whoever sits at a desk sits below it and faces up', () => {
  const layout = buildLayout(town(26));
  const desks = layout.props.filter(p => p.kind === 'desk');
  for (const seat of layout.rooms.flatMap(r => r.seats).filter(s => s.kind === 'desk')) {
    assert.equal(seat.dir, 'up');
    assert.ok(desks.some(d => covers(d, seat.x, seat.y - 1)), `no desk above ${seat.x},${seat.y}`);
  }
});

test('repos are open areas, services and special rooms have walls, the lounge is open', () => {
  for (const room of buildLayout(town(26)).rooms) {
    assert.equal(room.walled, room.kind !== 'repo' && room.id !== 'special:lounge', room.id);
  }
});

test('the lounge is the largest open area and lies in the middle', () => {
  const layout = buildLayout(town(26));
  const lounge = layout.roomFor('special:lounge');
  for (const r of layout.rooms.filter(r => r.kind === 'repo')) assert.ok(r.w * r.h < lounge.w * lounge.h, r.id);
  assert.ok(Math.abs(lounge.x + lounge.w / 2 - layout.w / 2) <= 3);
  assert.ok(Math.abs(lounge.y + lounge.h / 2 - layout.h / 2) <= layout.h / 5);
});

test('special rooms hold the furniture that explains them', () => {
  const layout = buildLayout(town(12));
  const needs = {
    'special:lounge': ['sofa', 'armchair', 'roundTable', 'rug', 'pingpong'],
    'special:library': ['bookshelf', 'lamp', 'meetingTable'],
    'special:docker': ['container', 'serverRack', 'desk'],
    'special:web': ['globe', 'painting', 'desk'],
    'special:home': ['desk', 'sofa'],
  };
  for (const [id, kinds] of Object.entries(needs)) {
    const present = kindsIn(layout, id);
    for (const kind of kinds) assert.ok(present.has(kind), `${id} has no ${kind}`);
  }
  const web = layout.props.filter(p => p.room === 'special:web');
  assert.ok(web.some(p => p.kind === 'painting' && p.variant === 'map'));
  assert.ok(web.some(p => p.kind === 'globe' && p.variant === 'telescope'));
});

test('the building stands in a park with trees, a pond and a path to the entrance', () => {
  const layout = buildLayout(town(12));
  const kinds = new Set(layout.props.map(p => p.kind));
  for (const kind of ['tree', 'pond', 'rock', 'bench']) assert.ok(kinds.has(kind), kind);
  assert.equal(layout.ground[at(layout, layout.entrance.x, layout.entrance.y)], GROUND.path);
  assert.equal(layout.ground[0], GROUND.grass);
});

test('windows and paintings hang on wall faces', () => {
  const layout = buildLayout(town(12));
  const faces = layout.walls.filter(w => w.side === 'top');
  for (const p of layout.props.filter(p => p.kind === 'window' || p.kind === 'painting')) {
    assert.ok(faces.some(f => p.y >= f.y && p.y + p.h <= f.y + WALL_H && p.x >= f.x && p.x + p.w <= f.x + f.w), `${p.kind} at ${p.x},${p.y}`);
  }
});

test('the town is varied: pods differ in width, floor and furniture', () => {
  const repos = buildLayout(town(26)).rooms.filter(r => r.kind === 'repo');
  assert.ok(new Set(repos.map(r => r.w)).size >= 4);
  assert.ok(new Set(repos.map(r => r.style)).size >= 3);
});

test('any mix of repos and services builds a town that works', () => {
  for (let i = 0; i < 40; i++) {
    const places = [
      ...Array.from({ length: (i * 7) % 23 }, (_, k) => repo(`r${k}`, 3 ** ((k * i) % 9))),
      ...Array.from({ length: (i * 5) % 17 }, (_, k) => service(`s${k}`, 2 ** ((k * i) % 7))),
    ];
    const layout = buildLayout(places);
    const seen = reach(layout, layout.entrance);
    assert.equal(layout.rooms.length, Math.min(26, places.length + 5), `mix ${i}`);
    for (const s of spots(layout)) assert.ok(seen[at(layout, s.x, s.y)], `mix ${i}: ${s.x},${s.y}`);
  }
});
