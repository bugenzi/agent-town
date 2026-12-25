import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, CHUNK } from '../../web/ui/store.js';

const ev = t => ({ id: `a~${t}~0`, t, k: 'tool', a: 'a' });

function fakeApi(all) {
  const calls = [];
  return {
    calls,
    async events({ from, to }) {
      calls.push([from, to]);
      return { events: all.filter(e => e.t >= from && e.t <= to), truncated: false };
    },
  };
}

test('loads whole chunks once and returns a sorted window', async () => {
  const api = fakeApi([ev(5), ev(CHUNK + 5), ev(2 * CHUNK + 5)]);
  const store = createStore(api, () => 100 * CHUNK);
  await store.ensure(0, CHUNK + 10);
  await store.ensure(0, CHUNK + 10);
  assert.equal(api.calls.length, 2);
  assert.deepEqual(store.between(5, CHUNK + 5).map(e => e.t), [CHUNK + 5]);
  assert.deepEqual(store.times(), [5, CHUNK + 5]);
});

test('streamed events merge in order without duplicates', () => {
  const store = createStore(fakeApi([]), () => 100);
  store.add([ev(9), ev(3)]);
  store.add([ev(9), ev(5)]);
  assert.deepEqual(store.between(-1, 100).map(e => e.t), [3, 5, 9]);
});

test('the chunk that holds the present is fetched again', async () => {
  const api = fakeApi([ev(5)]);
  const store = createStore(api, () => 10);
  await store.ensure(0, 10);
  await store.ensure(0, 10);
  assert.equal(api.calls.length, 2);
});
