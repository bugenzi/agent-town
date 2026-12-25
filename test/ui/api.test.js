import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../web/api.js';

test('server mode builds the query strings and surfaces the server error message', async () => {
  const urls = [];
  const api = createApi({
    fetcher: async url => {
      urls.push(url);
      return url.startsWith('/api/body')
        ? { ok: false, status: 404, json: async () => ({ error: 'no such event' }) }
        : { ok: true, json: async () => ({}) };
    },
  });
  await api.events({ from: 1, to: 2, limit: 3 });
  await api.memoryItem('p/a b');
  await api.insights({});
  await assert.rejects(api.body('x~1~0'), /no such event/);
  assert.deepEqual(urls, ['/api/events?from=1&to=2&limit=3', '/api/memory/item?id=p%2Fa+b', '/api/insights', '/api/body?id=x%7E1%7E0']);
});

test('demo mode answers every call without the network', async () => {
  const api = createApi({ demo: true, fetcher: () => assert.fail('network used') });
  const state = await api.state();
  assert.equal(state.indexing.ready, true);
  assert.equal(state.places.length, 20);
  const some = await api.events({ limit: 10 });
  assert.equal(some.events.length, 10);
  assert.equal(some.truncated, true);
  const one = await api.events({ agent: 'demo-a03' });
  assert.ok(one.events.every(e => e.a === 'demo-a03' || e.o === 'demo-a03'));
  const talk = (await api.events({})).events.find(e => e.k === 'msg');
  assert.ok((await api.body(talk.id)).text);
  assert.equal((await api.density({ buckets: 10 })).buckets.length, 10);
  assert.ok((await api.memory()).projects.length);
  assert.match((await api.memoryItem('parcel/map-marker-easing')).text, /marker/i);
  assert.ok((await api.insights({})).totals.events);
  assert.equal(typeof api.stream({}), 'function');
});

test('spoken text loses its markdown marks, commands stay as they are', async () => {
  const events = [
    { id: '1', k: 'say', s: '## Result **All `9` pass.** 2 ** 3, and **cut of' },
    { id: '2', k: 'tool', s: 'Bash echo `date` **' },
    { id: '3', k: 'done' },
  ];
  const api = createApi({ fetcher: async () => ({ ok: true, json: async () => ({ events, truncated: false }) }) });
  assert.deepEqual((await api.events({})).events.map(e => e.s), ['Result All 9 pass. 2 ** 3, and cut of', 'Bash echo `date` **', undefined]);
});
