import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemo, demoDensity, demoInsights } from '../../web/demo.js';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const demo = createDemo({ now: NOW });
const byId = new Map(demo.agents.map(a => [a.id, a]));
const places = new Set(demo.places.map(p => p.id));

test('has about 20 places including the special ones, 6 sessions, 14 sub-agents, 400 events', () => {
  assert.equal(demo.places.length, 20);
  for (const id of ['lounge', 'library', 'web', 'home', 'docker']) assert.ok(places.has(`special:${id}`), id);
  assert.equal(demo.agents.filter(a => a.kind === 'session').length, 6);
  assert.equal(demo.agents.filter(a => a.kind === 'subagent').length, 14);
  assert.ok(demo.events.length >= 380 && demo.events.length <= 420, String(demo.events.length));
});

test('is deterministic for a given now', () => {
  assert.deepEqual(createDemo({ now: NOW }), demo);
});

test('records carry every contract field and every reference resolves', () => {
  for (const a of demo.agents) {
    for (const f of ['id', 'kind', 'parentId', 'rootId', 'name', 'tag', 'type', 'model', 'place', 'start', 'last',
      'depth', 'via', 'tools', 'sent', 'received', 'tokensOut', 'workflow', 'phase', 'ended']) assert.ok(f in a, f);
    assert.ok(a.tag.length <= 18, a.tag);
    assert.ok(places.has(a.place), a.place);
    assert.ok(byId.has(a.rootId));
  }
  let prev = 0;
  const ids = new Set();
  for (const e of demo.events) {
    assert.ok(e.t >= prev && e.t >= NOW - 2 * 3600e3 && e.t <= NOW);
    prev = e.t;
    assert.match(e.id, /^[\w-]+~\d+~\d+$/);
    ids.add(e.id);
    assert.ok(e.s.length <= 160);
    assert.ok(byId.has(e.a));
    assert.ok(e.o === null || byId.has(e.o));
    assert.ok(e.p === null || places.has(e.p));
    assert.ok(Number.isInteger(e.n));
    assert.ok('tool' in e);
  }
  assert.equal(ids.size, demo.events.length);
});

test('each sub-agent is spawned by its parent before its own first event', () => {
  for (const a of demo.agents.filter(x => x.kind === 'subagent')) {
    const spawn = demo.events.findIndex(e => e.k === 'spawn' && e.o === a.id);
    assert.ok(spawn >= 0, a.id);
    assert.equal(demo.events[spawn].a, a.parentId);
    assert.ok(spawn < demo.events.findIndex(e => e.a === a.id), a.id);
  }
});

test('covers the conversation shapes the views filter on', () => {
  const msgs = demo.events.filter(e => e.k === 'msg');
  const sub = id => byId.get(id)?.kind === 'subagent';
  assert.ok(demo.agents.some(a => a.depth === 2));
  assert.ok(msgs.some(e => e.o && sub(e.a) && sub(e.o) && byId.get(e.a).parentId === byId.get(e.o).parentId), 'sibling');
  assert.ok(msgs.some(e => e.o && !sub(e.a) && !sub(e.o)), 'peer');
  assert.ok(msgs.some(e => e.o && sub(e.a) && byId.get(e.a).parentId === e.o), 'child to parent');
  assert.ok(msgs.some(e => e.o && byId.get(e.o).parentId === e.a), 'parent to child');
  assert.ok(msgs.some(e => e.o === null), 'unknown receiver');
  const reported = new Set(demo.events.filter(e => e.k === 'report').map(e => e.a));
  assert.ok(demo.agents.some(a => a.kind === 'subagent' && a.ended && !reported.has(a.id)), 'silent');
});

test('talk events have a full body and memory links resolve inside their project', () => {
  for (const e of demo.events.filter(x => ['spawn', 'msg', 'report'].includes(x.k))) {
    assert.ok(demo.bodies[e.id]?.length >= e.s.replace(/…$/, '').length, e.id);
    assert.equal(e.n, demo.bodies[e.id].length);
  }
  assert.ok(demo.memory.projects.length >= 2);
  for (const p of demo.memory.projects) {
    const names = new Set(p.items.map(i => i.name));
    for (const i of p.items) {
      assert.ok(demo.memoryTexts[i.id], i.id);
      for (const link of i.links) assert.ok(names.has(link), link);
    }
  }
});

test('density counts every event and the talk subset', () => {
  const d = demoDensity(demo, { buckets: 24 });
  assert.equal(d.buckets.length, 24);
  assert.equal(d.buckets.reduce((s, b) => s + b.n, 0), demo.events.length);
  assert.equal(d.buckets.reduce((s, b) => s + b.talk, 0),
    demo.events.filter(e => ['spawn', 'msg', 'report'].includes(e.k)).length);
});

test('insights have the server shape', () => {
  const i = demoInsights(demo, {});
  assert.equal(i.totals.sessions, 6);
  assert.equal(i.totals.subagents, 14);
  assert.equal(i.hours.length, 24);
  assert.equal(i.silent.n, 1);
  assert.ok(i.parallel.max >= 2 && i.parallel.rootName);
  assert.ok(i.longestChat.n >= 2 && i.longestChat.aName);
  assert.ok(i.typePairs.every(p => p.from && p.to && p.k && p.n));
  assert.ok(i.siblings.direct >= 1 && i.siblings.viaParent >= 1);
  assert.ok(i.handoffs.siblings >= 1 && i.handoffs.n >= i.handoffs.siblings);
});
