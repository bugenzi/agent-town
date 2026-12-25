import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../../server/http.js';

const base = mkdtempSync(join(tmpdir(), 'town-web-'));
const webRoot = join(base, 'web');
mkdirSync(join(webRoot, 'ui'), { recursive: true });
writeFileSync(join(webRoot, 'index.html'), '<title>town</title>');
writeFileSync(join(webRoot, 'ui', 'a.js'), 'export {};');
writeFileSync(join(base, 'secret.txt'), 'outside');

const calls = [];
const store = Object.assign(new EventEmitter(), {
  state: () => ({ now: 1, indexing: { done: 0, total: 0, ready: true }, places: [], agents: [] }),
  indexing: () => ({ done: 0, total: 0, ready: true }),
  events: q => { calls.push(q); return { events: [], truncated: false }; },
  density: q => { calls.push(q); return { from: 0, to: 0, buckets: [] }; },
  insights: q => { calls.push(q); return { totals: {} }; },
  body: async id => (id === 'a~0~0' ? 'full' : null),
});
const server = createServer(store, { webRoot, claudeRoot: join(base, 'none'), home: '/Users/sam', batchMs: 20 });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
test.after(() => { server.closeAllConnections(); server.close(); });

const get = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
  http.request({ host: '127.0.0.1', port, path, headers, method }, res => {
    let body = '';
    res.on('data', d => (body += d));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  }).on('error', reject).end();
});

test('only localhost and 127.0.0.1 are accepted as Host', async () => {
  for (const host of ['localhost', `localhost:${port}`, '127.0.0.1', '127.0.0.1:4321']) assert.equal((await get('/healthz', { host })).status, 200, host);
  for (const host of ['evil.test', 'localhost.evil.test', '127.0.0.1.evil.test:80', '[::1]']) assert.equal((await get('/api/state', { host })).status, 403, host);
});
test('API answers are uncached JSON with a strict policy and no CORS', async () => {
  const res = await get('/api/state');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.match(res.headers['content-type'], /^application\/json/);
  assert.equal(res.headers['content-security-policy'], "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'");
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.deepEqual(JSON.parse(res.body).agents, []);
  assert.deepEqual(JSON.parse((await get('/healthz')).body), { ok: true });
});
test('query numbers are parsed and junk is dropped', async () => {
  calls.length = 0;
  await get('/api/events?from=5&to=9&limit=3&agent=abc');
  await get('/api/density?from=x&buckets=');
  await get('/api/insights?to=7');
  assert.deepEqual(calls, [{ from: 5, to: 9, limit: 3, agent: 'abc' }, { from: undefined, to: undefined, buckets: undefined }, { from: undefined, to: 7 }]);
});
test('bodies, memory and errors', async () => {
  assert.deepEqual(JSON.parse((await get('/api/body?id=a~0~0')).body), { text: 'full' });
  const missing = await get('/api/body?id=zzz');
  assert.equal(missing.status, 404);
  assert.deepEqual(Object.keys(JSON.parse(missing.body)), ['error']);
  assert.deepEqual(JSON.parse((await get('/api/memory')).body), { projects: [] });
  assert.equal((await get('/api/memory/item?id=x~y.md')).status, 404);
  assert.equal((await get('/api/nope')).status, 404);
  assert.equal((await get('/api/state', {}, 'POST')).status, 405);
});
test('static files are served with their types and nothing outside the web folder', async () => {
  const index = await get('/');
  assert.equal(index.body, '<title>town</title>');
  assert.match(index.headers['content-type'], /^text\/html/);
  assert.match((await get('/ui/a.js?v=1')).headers['content-type'], /^text\/javascript/);
  for (const path of ['/../secret.txt', '/ui/../../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/ui/..%5c..%5csecret.txt', '/%00', '/%']) {
    const res = await get(path);
    assert.ok(res.status === 403 || res.status === 404 || res.status === 400, `${path} ${res.status}`);
    assert.ok(!res.body.includes('outside'));
  }
  assert.equal((await get('/ui')).status, 404);
});
test('the stream sends index progress and coalesced batches', async () => {
  const seen = await new Promise((resolve, reject) => {
    let text = '';
    const req = http.get({ host: '127.0.0.1', port, path: '/api/stream' }, res => {
      assert.match(res.headers['content-type'], /^text\/event-stream/);
      res.on('data', d => {
        text += d;
        if (text.includes('event: batch')) { req.destroy(); resolve(text); }
      });
      store.emit('index', { done: 1, total: 2, ready: false });
      store.emit('batch', { events: [{ id: '1' }], agents: [{ id: 'a', tools: 1 }], places: [] });
      store.emit('batch', { events: [{ id: '2' }], agents: [{ id: 'a', tools: 2 }], places: [{ id: 'p' }] });
    });
    req.on('error', reject);
  });
  assert.ok(seen.includes('event: index\ndata: {"done":1,"total":2,"ready":false}'));
  const batch = JSON.parse(seen.split('event: batch\ndata: ')[1].split('\n')[0]);
  assert.deepEqual(batch, { events: [{ id: '1' }, { id: '2' }], agents: [{ id: 'a', tools: 2 }], places: [{ id: 'p' }] });
});
