import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, readdirSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../../server/store.js';
import { user, assistant, text, use, lines, ms, HOME } from './fixtures.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'town-'));
const put = (path, content) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
};

function tree() {
  const root = tmp();
  const p = join(root, '-Users-sam-Documents-shop');
  put(join(p, 's1.jsonl'), lines([
    user(1, 'fix the cart, mail jo@example.org', { sessionId: 's1', entrypoint: 'claude-desktop' }),
    assistant(2, use('u1', 'Agent', { description: 'scout the code', prompt: 'look at everything', subagent_type: 'Explore' }), { sessionId: 's1' }),
  ]));
  put(join(p, 's1', 'custom-title.json'), '{"customTitle":"Cart ENG-7"}');
  const sub = lines([user(3, 'look at everything', { isSidechain: true, sessionId: 's1' }), assistant(4, use('r', 'Read', { file_path: `${HOME}/Documents/shop/a.js` }), { sessionId: 's1' })]);
  put(join(p, 's1', 'subagents', 'agent-c1.jsonl'), sub);
  put(join(p, 's1', 'subagents', 'agent-c1.meta.json'), '{"agentType":"Explore","description":"scout the code","toolUseId":"u1","spawnDepth":1}');
  put(join(p, 's0', 'subagents', 'agent-c1.jsonl'), sub);
  const wf = join(p, 's1', 'subagents', 'workflows', 'wf_9');
  put(join(wf, 'agent-w1.jsonl'), lines([user(5, 'review the diff', { isSidechain: true, sessionId: 's1' })]));
  put(join(wf, 'journal.jsonl'), '{"type":"started","agentId":"w1","label":"review:diff","phase":"Review"}\n');
  return { root, session: join(p, 's1.jsonl'), project: p };
}

const open = async (root, dataDir) => {
  const store = createStore({ root, home: HOME, dataDir });
  await store.index();
  return store;
};

test('indexes sessions, sub-agents and workflow agents into state', async () => {
  const { root } = tree();
  const store = await open(root, tmp());
  const state = store.state();
  assert.deepEqual(state.indexing, { done: 1, total: 1, ready: true });
  const byId = Object.fromEntries(state.agents.map(a => [a.id, a]));
  assert.deepEqual(Object.keys(byId).sort(), ['c1', 's1', 'w1']);
  assert.deepEqual([byId.s1.name, byId.s1.tag], ['Cart ENG-7', 'ENG-7']);
  assert.deepEqual([byId.c1.parentId, byId.c1.place, byId.w1.name, byId.w1.phase], ['s1', 'repo:shop', 'review:diff', 'Review']);
  assert.ok(['special:lounge', 'special:library', 'special:web', 'special:home', 'special:docker', 'repo:shop'].every(id => state.places.some(p => p.id === id)));
  assert.equal(state.places.find(p => p.id === 'repo:shop').weight, 1);
  assert.ok(!JSON.stringify([state, store.events()]).includes('jo@example.org'));
});

test('progress counts sessions, and one is done only when its sub-agents are read too', async () => {
  const { root, project } = tree();
  put(join(project, 's2.jsonl'), lines([user(30, 'a new session', { sessionId: 's2' })]));
  const store = createStore({ root, home: HOME, dataDir: tmp() });
  const seen = [];
  store.on('index', p => seen.push(p));
  let indexing = true;
  const watching = (async () => {
    while (indexing) {
      const read = store.stats.parsed + store.stats.cached;
      if (read < 4) assert.ok(store.indexing().done < 2, `${read} files read`);
      await new Promise(resolve => setImmediate(resolve));
    }
  })();
  await store.index();
  indexing = false;
  await watching;
  assert.deepEqual(seen.at(-1), { done: 2, total: 2, ready: true });
  assert.ok(seen.every(p => p.done <= p.total && p.total <= 3), JSON.stringify(seen));
  put(join(project, 's3.jsonl'), lines([user(40, 'one more', { sessionId: 's3' })]));
  put(join(project, 's1', 'subagents', 'agent-c9.jsonl'), lines([user(41, 'late child', { isSidechain: true, sessionId: 's1' })]));
  await store.scan();
  assert.deepEqual(store.indexing(), { done: 3, total: 3, ready: true });
});

test('the origin of a session survives a restart from the cache', async () => {
  const { root } = tree();
  const dataDir = tmp();
  const origins = store => store.state().agents.map(a => a.via);
  assert.deepEqual(origins(await open(root, dataDir)), ['app', 'app', 'app']);
  const again = await open(root, dataDir);
  assert.equal(again.stats.cached, 3);
  assert.deepEqual(origins(again), ['app', 'app', 'app']);
});

test('a cache written before origins were kept is read again', async () => {
  const { root } = tree();
  const dataDir = tmp();
  await open(root, dataDir);
  for (const name of readdirSync(join(dataDir, 'files'))) {
    const path = join(dataDir, 'files', name);
    const cached = JSON.parse(readFileSync(path, 'utf8'));
    delete cached.data.entrypoint;
    writeFileSync(path, JSON.stringify({ ...cached, v: 1 }));
  }
  const store = await open(root, dataDir);
  assert.deepEqual(store.stats, { parsed: 3, cached: 0 });
  assert.ok(store.state().agents.every(a => a.via === 'app'));
});

test('events can be ranged, limited to the newest and filtered by agent', async () => {
  const store = await open(tree().root, tmp());
  const all = store.events();
  assert.equal(all.truncated, false);
  assert.deepEqual(all.events.map(e => e.k), ['prompt', 'spawn', 'tool', 'spawn']);
  assert.deepEqual(store.events({ from: ms(2), to: ms(4) }).events.map(e => e.k), ['spawn', 'tool']);
  const newest = store.events({ limit: 2 });
  assert.deepEqual([newest.truncated, newest.events.map(e => e.k)], [true, ['tool', 'spawn']]);
  assert.deepEqual(store.events({ agent: 'c1' }).events.map(e => e.k), ['spawn', 'tool']);
  const density = store.density({ buckets: 4 });
  assert.deepEqual([density.from, density.to, density.buckets.length], [ms(1), ms(5), 4]);
  assert.equal(density.buckets.reduce((n, b) => n + b.talk, 0), 2);
});

test('a body is re-read for known events only', async () => {
  const store = await open(tree().root, tmp());
  const [prompt, spawn, , workflow] = store.events().events;
  assert.equal(await store.body(spawn.id), 'look at everything');
  assert.equal(await store.body(prompt.id), 'fix the cart, mail [redacted]');
  assert.equal(await store.body(workflow.id), 'review the diff');
  for (const id of ['s1~1~0', 'nobody~0~0', '../x~0~0', 'w1~0~0', '']) assert.equal(await store.body(id), null, id);
});

test('a restart reuses the cache, which holds no unredacted text', async () => {
  const { root, session } = tree();
  const dataDir = tmp();
  const first = await open(root, dataDir);
  assert.deepEqual(first.stats, { parsed: 3, cached: 0 });
  appendFileSync(session, lines([assistant(9, text('one more'), { sessionId: 's1' })]));
  const second = await open(root, dataDir);
  assert.deepEqual(second.stats, { parsed: 1, cached: 2 });
  assert.equal(second.events().events.at(-1).s, 'one more');
  assert.equal(second.events().events.filter(e => e.k === 'prompt').length, 1);
  const cached = readdirSync(dataDir, { recursive: true }).filter(f => f.endsWith('.json')).map(f => readFileSync(join(dataDir, f), 'utf8')).join('');
  assert.ok(cached.length > 0 && !cached.includes('jo@example.org'));
});

test('polling picks up appended lines, keeps partial ones and finds new files', async () => {
  const { root, session, project } = tree();
  const store = await open(root, tmp());
  const batches = [];
  store.on('batch', b => batches.push(b));
  const line = lines([assistant(20, text('live words'), { sessionId: 's1' })]);
  appendFileSync(session, line.slice(0, 30));
  await store.poll();
  assert.equal(batches.length, 0);
  appendFileSync(session, line.slice(30));
  await store.poll();
  assert.deepEqual(batches[0].events.map(e => e.s), ['live words']);
  assert.deepEqual(batches[0].agents.map(a => a.id), ['s1']);
  put(join(project, 's2.jsonl'), lines([user(30, 'a new session', { sessionId: 's2' })]));
  await store.scan();
  assert.ok(batches.at(-1).agents.some(a => a.id === 's2'));
});

test('a missing root gives an empty, ready town', async () => {
  const store = await open(join(tmp(), 'nothing'), tmp());
  assert.deepEqual(store.state().indexing, { done: 0, total: 0, ready: true });
  assert.equal(store.state().agents.length, 0);
});

test('a scan picks up an old session that was resumed', async () => {
  const { root, session } = tree();
  const old = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  utimesSync(session, old, old);
  const store = await open(root, tmp());
  appendFileSync(session, lines([assistant(40, text('back again'), { sessionId: 's1' })]));
  await store.scan();
  assert.equal(store.events().events.at(-1).s, 'back again');
});
test('an agent is marked as finished as soon as the journal has its result', async () => {
  const { root, project } = tree();
  const path = join(project, 's1', 'subagents', 'workflows', 'wf_9');
  put(join(path, 'agent-w1.jsonl'), lines([{ ...user(5, 'review the diff', { isSidechain: true, sessionId: 's1' }), timestamp: new Date().toISOString() }]));
  const store = await open(root, tmp());
  const ended = () => store.state().agents.find(a => a.id === 'w1').ended;
  assert.equal(ended(), false);
  appendFileSync(join(path, 'journal.jsonl'), '{"type":"result","agentId":"w1","result":{"ok":true}}\n');
  await store.scan();
  assert.equal(ended(), true);
  assert.equal(store.state().agents.find(a => a.id === 'w1').name, 'review:diff');
});
test('a file hand-off can be opened like any other event', async () => {
  const { root, project } = tree();
  const path = `${HOME}/Documents/shop/plan.md`;
  put(join(project, 's1', 'subagents', 'agent-c2.jsonl'), lines([
    user(6, 'write a plan', { isSidechain: true, sessionId: 's1' }), assistant(7, use('w', 'Write', { file_path: path, content: 'x' }), { sessionId: 's1' }),
  ]));
  appendFileSync(join(project, 's1', 'subagents', 'agent-c1.jsonl'), lines([assistant(8, use('r2', 'Read', { file_path: path }), { sessionId: 's1' })]));
  const store = await open(root, tmp());
  const note = store.events().events.find(e => e.k === 'file');
  assert.deepEqual([note.a, note.o, note.s], ['c2', 'c1', 'plan.md']);
  assert.equal(await store.body(note.id), path);
});
