import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUND } from '../../web/world/layout.js';
import { drawGround, groundTexture, wallTones } from '../../web/art/tiles.js';
import { fakeContext, smallLayout } from './helpers.js';

test('every ground has its own opaque texture', () => {
  const seen = new Set();
  for (const name of Object.keys(GROUND)) {
    const p = groundTexture(name);
    assert.equal(p.w % 32, 0);
    for (let i = 3; i < p.data.length; i += 4) assert.equal(p.data[i], 255);
    seen.add(Buffer.from(p.data).toString('base64'));
  }
  assert.equal(seen.size, Object.keys(GROUND).length);
});

test('drawGround paints every tile of the asked area once and nothing outside', () => {
  const layout = smallLayout();
  const ctx = fakeContext();
  drawGround(ctx, layout, { x: 2, y: 1, w: 4, h: 3 });
  const tiles = ctx.calls.filter(c => c.name === 'drawImage' && c.args.length === 9).map(c => `${c.args[5] / 32},${c.args[6] / 32}`);
  assert.equal(tiles.length, 12);
  assert.equal(new Set(tiles).size, 12);
  assert.ok(tiles.every(t => { const [x, y] = t.split(',').map(Number); return x >= 2 && x < 6 && y >= 1 && y < 4; }));
});

test('wall colours accept a palette name and any hex value', () => {
  assert.ok(wallTones('purple').face);
  const custom = wallTones('#4488cc');
  assert.equal(custom.face, '#4488cc');
  assert.notEqual(custom.cap, custom.face);
  assert.deepEqual(wallTones('nonsense'), wallTones('slate'));
});

test('the ground beyond the map is meadow, so the map has no visible end', () => {
  const layout = smallLayout();
  const ctx = fakeContext();
  drawGround(ctx, layout, { x: -2, y: 12, w: 4, h: 4 });
  const tiles = ctx.calls.filter(c => c.name === 'drawImage' && c.args.length === 9);
  assert.equal(tiles.length, 16);
  assert.ok(tiles.every(c => c.args[1] >= 0 && c.args[2] >= 0));
  const meadow = tiles.filter(c => c.args[5] < 0 || c.args[6] >= 14 * 32).map(c => c.args[0]);
  assert.equal(new Set(meadow).size, 1);
  assert.notEqual(meadow[0], tiles.find(c => c.args[5] === 0 && c.args[6] === 12 * 32).args[0]);
});
