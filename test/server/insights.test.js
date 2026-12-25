import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInsights } from '../../server/insights.js';

const ag = (id, kind, extra = {}) => ({ id, name: `n-${id}`, kind, type: kind === 'session' ? null : 'Explore', rootId: 's1', depth: kind === 'session' ? 0 : 1, start: 0, last: 100, ended: true, tokensOut: 5, ...extra });
const agents = new Map([
  ag('s1', 'session'), ag('s2', 'session', { rootId: 's2' }),
  ag('a', 'subagent', { start: 10, last: 50 }), ag('b', 'subagent', { start: 20, last: 60 }), ag('c', 'subagent', { start: 70, last: 80, ended: false }),
].map(a => [a.id, a]));
let n = 0;
const ev = (t, k, a, o = null, extra = {}) => ({ id: `e${n++}`, t, k, a, o, p: null, s: '', n: 0, tool: null, ...extra });
const events = [
  ev(10, 'spawn', 's1', 'a', { n: 100 }), ev(20, 'spawn', 's1', 'b', { n: 300 }), ev(30, 'msg', 'a', 's1'), ev(31, 'msg', 's1', 'a'),
  ev(40, 'msg', 's1', 's2'), ev(41, 'msg', 's2', 's1'), ev(42, 'msg', 's2', null),
  ev(45, 'tool', 'a', null, { p: 'repo:x' }), ev(46, 'tool', 'a', null, { p: 'repo:y' }), ev(50, 'report', 'a', 's1', { n: 80 }),
];
const run = () => buildInsights({ events, agents, placeName: id => id.slice(5) });

test('totals and pairs by agent type', () => {
  const out = run();
  assert.deepEqual(out.totals, { sessions: 2, subagents: 3, events: 10, spawns: 2, messages: 5, reports: 1, tokensOut: 25 });
  assert.deepEqual(out.typePairs.find(p => p.k === 'spawn'), { from: 'session', to: 'Explore', k: 'spawn', n: 2 });
});
test('sizes of prompts and reports', () => assert.deepEqual(run().size, { promptAvg: 200, promptMedian: 200, reportAvg: 80, reportMedian: 80 }));
test('siblings that only talk through the parent are counted as fan-outs', () => {
  assert.deepEqual(run().siblings, { direct: 0, viaParent: 1 });
  const direct = buildInsights({ events: [...events, ev(55, 'msg', 'a', 'b')], agents, placeName: String });
  assert.deepEqual(direct.siblings, { direct: 1, viaParent: 0 });
});
test('session to session messages', () => assert.deepEqual(run().peers, { messages: 2, pairs: 1 }));
test('most sub-agents alive at once, depth and silent ones', () => {
  const out = run();
  assert.deepEqual(out.parallel, { max: 2, at: 20, rootId: 's1', rootName: 'n-s1' });
  assert.deepEqual(out.depth, { 1: 3 });
  assert.deepEqual(out.silent, { n: 1, of: 2 });
});
test('hours, chattiest, wanderers, longest chat and top places', () => {
  const out = run();
  assert.equal(out.hours.length, 24);
  assert.equal(out.hours.reduce((a, b) => a + b), 10);
  assert.equal(out.chattiest[0].id, 's1');
  assert.deepEqual(out.wanderers[0], { id: 'a', name: 'n-a', places: 2 });
  assert.deepEqual(out.longestChat, { a: 's1', b: 'a', aName: 'n-s1', bName: 'n-a', n: 4 });
  assert.deepEqual(out.topPlaces[0], { id: 'repo:x', name: 'x', n: 1 });
});
test('an empty range is all zeroes', () => {
  const out = buildInsights({ events: [], agents, placeName: String, from: 1000, to: 2000 });
  assert.equal(out.totals.events, 0);
  assert.equal(out.longestChat, null);
  assert.equal(out.parallel.max, 0);
});
test('file hand-offs are counted by who passed them on', () => {
  const list = [ev(51, 'file', 'a', 'b'), ev(52, 'file', 'b', 'c'), ev(53, 'file', 's1', 'a'), ev(54, 'file', 'a', 's1')];
  const out = buildInsights({ events: list, agents, placeName: String });
  assert.deepEqual(out.handoffs, { n: 4, siblings: 2, down: 1, up: 1 });
  assert.equal(out.longestChat, null);
});
