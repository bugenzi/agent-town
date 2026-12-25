import test from 'node:test';
import assert from 'node:assert/strict';
import { PROP_KINDS, VARIANTS, drawProp, isFlat, propDepth, propSprite } from '../../web/art/props.js';
import { fakeContext } from './helpers.js';

const EXPECTED = ['desk', 'chair', 'sofa', 'armchair', 'roundTable', 'meetingTable', 'plant', 'bookshelf', 'rug', 'lamp', 'whiteboard', 'painting', 'window', 'waterCooler', 'coffee', 'cabinet', 'pingpong', 'serverRack', 'container', 'globe', 'aquarium', 'tree', 'rock', 'pond', 'bench', 'sign'];
const opaque = pix => pix.data.filter((v, i) => i % 4 === 3 && v === 255).length;
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

test('every prop kind of the contract has a painter', () => {
  assert.deepEqual([...PROP_KINDS].sort(), [...EXPECTED].sort());
});

for (const kind of EXPECTED) {
  test(`${kind} draws at every size and variant without pure black`, () => {
    for (const variant of VARIANTS[kind] || [undefined]) for (const [w, h] of [[1, 1], [2, 1], [3, 1], [2, 2], [4, 3]]) {
      const { pix } = propSprite({ kind, x: 2, y: 3, w, h, variant });
      assert.ok(opaque(pix) > 40, `${variant} ${w}x${h} is empty`);
      for (let i = 0; i < pix.data.length; i += 4) {
        assert.ok(pix.data[i + 3] < 255 || pix.data[i] + pix.data[i + 1] + pix.data[i + 2] > 60, `${variant} has black`);
      }
    }
  });
}

test('the same prop always looks the same, a neighbour may differ', () => {
  const prop = { kind: 'desk', x: 4, y: 4, w: 3, h: 1, variant: 'monitor' };
  assert.ok(same(propSprite(prop).pix, propSprite({ ...prop }).pix));
  assert.ok([5, 6, 7, 8, 9].some(x => !same(propSprite(prop).pix, propSprite({ ...prop, x }).pix)));
});

test('an unknown kind falls back to a crate and does not throw', () => {
  assert.ok(opaque(propSprite({ kind: 'hologram', x: 0, y: 0, w: 1, h: 1 }).pix) > 40);
});

test('depth: a desk hides who stands behind it and not who sits below it', () => {
  const depth = propDepth({ kind: 'desk', x: 0, y: 5, w: 3, h: 1 });
  assert.ok(depth > 5 && depth < 7);
});

test('depth: a chair or sofa is behind the actor who sits on it, unless its back faces us', () => {
  const seatedAt = 6 + 1;
  assert.ok(propDepth({ kind: 'chair', x: 0, y: 6, w: 1, h: 1 }) < seatedAt);
  assert.ok(propDepth({ kind: 'sofa', x: 0, y: 6, w: 3, h: 1, dir: 'down' }) < seatedAt);
  assert.ok(propDepth({ kind: 'sofa', x: 0, y: 6, w: 3, h: 1, dir: 'up' }) > seatedAt);
});

test('floor and wall pieces are flat, so actors are never hidden by them', () => {
  for (const kind of ['rug', 'pond', 'painting', 'window']) assert.ok(isFlat({ kind }));
  assert.ok(!isFlat({ kind: 'tree' }));
});

test('drawProp places the sprite so that the footprint lands on its tile', () => {
  const ctx = fakeContext();
  const prop = { kind: 'plant', x: 3, y: 5, w: 1, h: 1, variant: 'tall' };
  const { ox, oy } = propSprite(prop);
  drawProp(ctx, prop);
  assert.deepEqual(ctx.calls.map(c => c.args.slice(1)), [[3 * 32 - ox, 5 * 32 - oy]]);
});

test('the pattern of a rug has the same margin on opposite sides', () => {
  for (const [w, h] of [[4, 3], [6, 4], [7, 5], [3, 2]]) {
    const { pix } = propSprite({ kind: 'rug', x: 0, y: 0, w, h, variant: 'cream' });
    const plain = pix.hexAt(13, 12);
    const xs = [], ys = [];
    for (let y = 12; y < pix.h - 12; y++) for (let x = 12; x < pix.w - 12; x++) if (pix.hexAt(x, y) !== plain) { xs.push(x); ys.push(y); }
    const uneven = (list, size) => Math.abs(Math.min(...list) - (size - 1 - Math.max(...list)));
    assert.ok(uneven(xs, pix.w) <= 1, `${w}x${h} sideways`);
    assert.ok(uneven(ys, pix.h) <= 1, `${w}x${h} up and down`);
  }
});
