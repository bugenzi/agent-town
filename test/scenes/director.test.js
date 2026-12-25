import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDirector } from '../../web/world/director.js';

const actor = (id, x, y, extra = {}) => ({ id, x, y, status: 'working', alpha: 1, agent: { id, kind: 'session', parentId: null }, ...extra });
const world = (actors, talks = []) => ({ actors: new Map(actors.map(a => [a.id, a])), talks, w: 80, h: 60 });
const talk = (id, from, to, kind = 'msg', text = 'hello') => ({ id, from, to, kind, text, progress: 0 });

test('cuts to a conversation and frames both speakers', () => {
  const d = createDirector();
  const shot = d.update(0, world([actor('a', 10, 10), actor('b', 14, 10)], [talk('t1', 'a', 'b')]));
  assert.equal(shot.kind, 'talk');
  assert.deepEqual([shot.x, shot.y], [12, 10]);
  assert.deepEqual(shot.caption, { from: 'a', to: 'b', kind: 'msg', text: 'hello' });
});

test('zooms out when the speakers are far apart', () => {
  const near = createDirector().update(0, world([actor('a', 10, 10), actor('b', 12, 10)], [talk('t', 'a', 'b')]));
  const far = createDirector().update(0, world([actor('a', 5, 5), actor('b', 60, 40)], [talk('t', 'a', 'b')]));
  assert.ok(near.zoom > far.zoom);
});

test('holds a shot for its minimum time even when a better talk starts', () => {
  const d = createDirector({ minShotMs: 5000 });
  const people = [actor('a', 1, 1), actor('b', 2, 1), actor('c', 30, 30), actor('d', 31, 30)];
  d.update(0, world(people, [talk('t1', 'a', 'b', 'spawn')]));
  const both = [talk('t1', 'a', 'b', 'spawn'), talk('t2', 'c', 'd', 'msg')];
  assert.equal(d.update(2000, world(people, both)).talkId, 't1');
  assert.equal(d.update(6000, world(people, both)).talkId, 't2');
});

test('session to session beats a report, and a report beats a spawn', () => {
  const people = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => actor(id, i * 5, 1));
  people[2].agent = { id: 'c', kind: 'subagent', parentId: 'd' };
  people[4].agent = { id: 'e', kind: 'session', parentId: null };
  people[5].agent = { id: 'f', kind: 'subagent', parentId: 'e' };
  const talks = [talk('spawn', 'e', 'f', 'spawn'), talk('report', 'c', 'd', 'report'), talk('peer', 'a', 'b', 'msg')];
  assert.equal(createDirector().update(0, world(people, talks)).talkId, 'peer');
  assert.equal(createDirector().update(0, world(people, talks.slice(0, 2))).talkId, 'report');
});

test('prefers a pair it has not just shown', () => {
  const d = createDirector({ minShotMs: 1000 });
  const people = [actor('a', 1, 1), actor('b', 2, 1), actor('c', 30, 30), actor('d', 31, 30)];
  d.update(0, world(people, [talk('t1', 'a', 'b')]));
  const next = d.update(2000, world(people, [talk('t2', 'a', 'b'), talk('t3', 'c', 'd')]));
  assert.equal(next.talkId, 't3');
});

test('with nobody talking it visits working agents in turn, then shows the whole town', () => {
  const d = createDirector({ minShotMs: 1000, maxShotMs: 1000 });
  const w = world([actor('a', 1, 1), actor('b', 20, 20)]);
  const kinds = [0, 1500, 3000].map(t => { const s = d.update(t, w); return s.kind === 'agent' ? s.ids[0] : s.kind; });
  assert.deepEqual(kinds.slice(0, 2).sort(), ['a', 'b']);
  assert.equal(kinds[2], 'wide');
});

test('ignores talks whose speakers are not on the map and an empty town', () => {
  const d = createDirector();
  assert.equal(d.update(0, world([], [talk('t', 'x', 'y')])).kind, 'wide');
});

test('follows speakers as they walk', () => {
  const d = createDirector();
  const a = actor('a', 10, 10), b = actor('b', 14, 10);
  const w = world([a, b], [talk('t1', 'a', 'b')]);
  d.update(0, w);
  a.x = 12;
  assert.equal(d.update(100, w).x, 13);
});
