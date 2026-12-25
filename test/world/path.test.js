import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPath } from '../../web/world/path.js';

function grid(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const solid = new Uint8Array(w * h);
  const slow = new Uint8Array(w * h);
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '#') solid[y * w + x] = 1;
    if (c === '~') slow[y * w + x] = 1;
  }));
  return { w, h, solid, slow };
}

function assertWalkable(layout, path) {
  path.forEach((p, i) => {
    assert.equal(layout.solid[p.y * layout.w + p.x], 0, `tile ${p.x},${p.y} is solid`);
    if (i) assert.equal(Math.abs(p.x - path[i - 1].x) + Math.abs(p.y - path[i - 1].y), 1);
  });
}

test('the path runs from the start tile to the target tile, both included', () => {
  const path = findPath(grid(['....', '....']), { x: 0, y: 0 }, { x: 3, y: 1 });
  assert.deepEqual(path[0], { x: 0, y: 0 });
  assert.deepEqual(path.at(-1), { x: 3, y: 1 });
  assert.equal(path.length, 5);
});

test('it takes the shortest way around a wall', () => {
  const layout = grid([
    '.....',
    '.###.',
    '...#.',
    '.#.#.',
  ]);
  const path = findPath(layout, { x: 2, y: 2 }, { x: 4, y: 3 });
  assertWalkable(layout, path);
  assert.equal(path.length, 12);
});

test('it returns null when the target is walled off, solid or outside the map', () => {
  const layout = grid(['..#.', '..#.']);
  assert.equal(findPath(layout, { x: 0, y: 0 }, { x: 3, y: 0 }), null);
  assert.equal(findPath(layout, { x: 0, y: 0 }, { x: 2, y: 0 }), null);
  assert.equal(findPath(layout, { x: 0, y: 0 }, { x: 9, y: 0 }), null);
});

test('start equal to target is a path of one tile', () => {
  assert.deepEqual(findPath(grid(['..']), { x: 1, y: 0 }, { x: 1, y: 0 }), [{ x: 1, y: 0 }]);
});

test('float positions count as the nearest tile', () => {
  const path = findPath(grid(['....']), { x: 0.4, y: 0 }, { x: 2.6, y: 0 });
  assert.deepEqual(path, [0, 1, 2, 3].map(x => ({ x, y: 0 })));
});

test('an actor that ends up on a solid tile can still walk off it', () => {
  assert.equal(findPath(grid(['#..']), { x: 0, y: 0 }, { x: 2, y: 0 }).length, 3);
});

test('it walks around chairs and sofas unless one of them is the target', () => {
  const layout = grid(['.....', '.~~~.', '.....']);
  const around = findPath(layout, { x: 0, y: 1 }, { x: 4, y: 1 });
  assert.ok(around.every(p => !layout.slow[p.y * layout.w + p.x]));
  assert.ok(findPath(layout, { x: 0, y: 1 }, { x: 2, y: 1 }));
});

test('open floor gives a path with a single corner', () => {
  const path = findPath(grid(Array(8).fill('........')), { x: 0, y: 0 }, { x: 7, y: 7 });
  let turns = 0;
  for (let i = 2; i < path.length; i++) {
    if ((path[i].x === path[i - 1].x) !== (path[i - 1].x === path[i - 2].x)) turns++;
  }
  assert.equal(turns, 1);
});

test('consecutive searches on maps of different size do not disturb each other', () => {
  const small = grid(['...', '.#.', '...']);
  const large = grid(Array(20).fill('.'.repeat(30)));
  const first = findPath(small, { x: 0, y: 0 }, { x: 2, y: 2 });
  assert.equal(findPath(large, { x: 0, y: 0 }, { x: 29, y: 19 }).length, 49);
  assert.deepEqual(findPath(small, { x: 0, y: 0 }, { x: 2, y: 2 }), first);
});

test('a worst case search on a 120 by 90 map takes under 5 ms', () => {
  const w = 120;
  const h = 90;
  const solid = new Uint8Array(w * h);
  for (let x = 4; x < w; x += 6) {
    const gapAtTop = (x / 6 | 0) % 2 === 0;
    for (let y = 0; y < h; y++) if (gapAtTop ? y > 2 : y < h - 3) solid[y * w + x] = 1;
  }
  const layout = { w, h, solid };
  const run = () => findPath(layout, { x: 0, y: 45 }, { x: w - 1, y: 45 });
  assert.ok(run().length > 1000);
  let best = Infinity;
  for (let i = 0; i < 40; i++) {
    const t = performance.now();
    run();
    best = Math.min(best, performance.now() - t);
  }
  assert.ok(best < 5, `best run took ${best.toFixed(2)} ms`);
});
