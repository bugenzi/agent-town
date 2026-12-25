import test from 'node:test';
import assert from 'node:assert/strict';
import { hash, random, pick } from '../../web/art/brush.js';

test('hash is stable and spreads similar ids apart', () => {
  assert.equal(hash('agent-1'), hash('agent-1'));
  const buckets = new Set(Array.from({ length: 40 }, (_, i) => hash(`agent-${i}`) % 10));
  assert.equal(buckets.size, 10);
});

test('random gives the same sequence for the same seed', () => {
  const a = random(7), b = random(7);
  const first = [a(), a(), a()];
  assert.deepEqual(first, [b(), b(), b()]);
  assert.ok(first.every(n => n >= 0 && n < 1));
});

test('pick always returns an element of the list', () => {
  const rand = random(3);
  for (let i = 0; i < 50; i++) assert.ok(['a', 'b', 'c'].includes(pick(rand, ['a', 'b', 'c'])));
});
