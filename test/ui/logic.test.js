import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFeed } from '../../web/ui/feed.js';
import { asEvent, buildThreads, canListen, filterThreads, threadTitle } from '../../web/ui/threads.js';
import { insightCards, typeMatrix } from '../../web/ui/insight-text.js';
import { rangeBounds, timeToX, xToTime, busiestWindow, adjacentTalk, bucketCount, watched } from '../../web/ui/range.js';
import { keyAction } from '../../web/ui/keys.js';
import { callName, livingIn, officeList, originsOf, sessionsByDay } from '../../web/ui/people.js';
import { parseNote, searchNotes } from '../../web/ui/notes.js';

const ev = (t, k, a, extra = {}) => ({ id: `${a}~${t}~0`, t, k, a, o: null, p: null, s: `${k}${t}`, tool: null, n: 1, ...extra });
const agents = new Map([
  ['s1', { id: 's1', kind: 'session', parentId: null, name: 'Alpha', start: 1, last: 50, place: 'repo:x' }],
  ['s2', { id: 's2', kind: 'session', parentId: null, name: 'Beta', start: 2, last: 90, place: 'repo:x' }],
  ['c1', { id: 'c1', kind: 'subagent', parentId: 's1', rootId: 's1', name: 'Child', start: 3, last: 9, place: 'repo:x' }],
  ['c2', { id: 'c2', kind: 'subagent', parentId: 'c1', rootId: 's1', name: 'Grandchild', start: 4, last: 8, place: 'repo:x' }],
]);

test('feed is newest first and folds consecutive tool uses in one place into one group', () => {
  const feed = buildFeed([
    ev(1, 'prompt', 's1'), ev(2, 'tool', 's1', { p: 'repo:x' }), ev(3, 'tool', 's1', { p: 'repo:x' }),
    ev(4, 'msg', 'c1', { o: 's1' }), ev(5, 'tool', 's1', { p: 'repo:y' }), ev(6, 'tool', 's2'), ev(7, 'done', 's1'),
  ], 's1');
  assert.deepEqual(feed.map(i => i.type), ['activity', 'talk', 'activity', 'prompt']);
  assert.equal(feed[1].otherId, 'c1');
  assert.equal(feed[1].incoming, true);
  assert.deepEqual(feed[2].events.map(e => e.t), [3, 2]);
});

test('threads pair both directions, sort newest first and keep an unknown receiver', () => {
  const threads = buildThreads([
    ev(1, 'spawn', 's1', { o: 'c1' }), ev(2, 'msg', 'c1', { o: 's1' }), ev(3, 'msg', 's2'),
    ev(4, 'msg', 's2', { o: 's1' }), ev(5, 'report', 'c1', { o: 's1' }), ev(6, 'say', 's1'),
  ]);
  assert.deepEqual(threads.map(x => [x.a, x.b, x.events.length]), [['s1', 'c1', 3], ['s2', 's1', 1], ['s2', null, 1]]);
  assert.deepEqual(filterThreads(threads, 'reports', agents).map(x => x.events.map(e => e.k)), [['report']]);
  assert.deepEqual(filterThreads(threads, 'peer', agents).map(x => x.b), ['s1']);
  assert.equal(filterThreads(threads, 'messages', agents).length, 3);
  assert.equal(filterThreads(threads, 'all', agents).length, 3);
});

test('a thread names both sides, and says so when the receiver was never found', () => {
  assert.equal(threadTitle({ a: 's1', b: 'c1' }, agents), 'Alpha and Child');
  assert.equal(threadTitle({ a: 's2', b: null }, agents), 'Beta to an unknown receiver');
});

test('only a talk between two known agents can be listened to', () => {
  assert.equal(canListen(ev(1, 'msg', 's1', { o: 's2' }), agents), true);
  assert.equal(canListen(ev(1, 'msg', 's1'), agents), false);
  assert.equal(canListen(ev(1, 'msg', 's1', { o: 'gone' }), agents), false);
});

test('people are called by their ticket or their full name, never by a cut-off phrase', () => {
  assert.equal(callName({ tag: 'ENG-1234', name: 'ENG-1234 Fix the cart' }), 'ENG-1234');
  assert.equal(callName({ tag: 'Find how the', name: 'Find how the tracking page works' }), 'Find how the tracking page works');
});

const insights = {
  totals: { sessions: 2, subagents: 2, events: 30, spawns: 2, messages: 3, reports: 1, tokensOut: 1200 },
  typePairs: [{ from: 'session', to: 'Explore', k: 'spawn', n: 4 }, { from: 'Explore', to: 'session', k: 'report', n: 3 },
    { from: 'session', to: 'Explore', k: 'msg', n: 1 }],
  size: { promptAvg: 900, promptMedian: 800, reportAvg: 300, reportMedian: 200 },
  siblings: { direct: 3, viaParent: 212 }, handoffs: { n: 9, siblings: 6, down: 2, up: 1 }, peers: { messages: 5, pairs: 2 },
  parallel: { max: 4, at: 1000, rootId: 's1', rootName: 'Alpha' }, depth: { 1: 3, 2: 1 },
  silent: { n: 1, of: 4 }, hours: Array.from({ length: 24 }, (_, h) => (h === 14 ? 9 : 0)),
  chattiest: [{ id: 's1', name: 'Alpha', sent: 5, received: 6 }], wanderers: [{ id: 's1', name: 'Alpha', places: 7 }],
  longestChat: { a: 's1', b: 's2', aName: 'Alpha', bName: 'Beta', n: 12 }, topPlaces: [{ id: 'repo:x', name: 'x', n: 9 }],
};

test('insight cards are full sentences built from the numbers', () => {
  const cards = insightCards(insights);
  assert.ok(cards.length >= 6 && cards.length <= 8, String(cards.length));
  const title = id => cards.find(c => c.id === id).title;
  assert.equal(title('siblings'), 'Sub-agents almost never talk to each other: 3 direct messages against 212 fan-outs');
  assert.match(title('size'), /4\.0 times/);
  assert.match(title('hours'), /14:00/);
  assert.match(title('longest'), /Alpha and Beta.*12/);
});

test('insight cards stay truthful on empty history', () => {
  const zero = {
    ...insights, typePairs: [], size: { promptAvg: 0, promptMedian: 0, reportAvg: 0, reportMedian: 0 },
    siblings: { direct: 0, viaParent: 0 }, handoffs: { n: 0, siblings: 0, down: 0, up: 0 }, parallel: { max: 0, at: 0, rootId: null, rootName: '' },
    silent: { n: 0, of: 0 }, hours: Array(24).fill(0), wanderers: [], longestChat: null, depth: {},
  };
  for (const card of insightCards(zero)) {
    assert.doesNotMatch(card.title, /NaN|Infinity|undefined|null/);
  }
});

test('type matrix sums every kind per pair', () => {
  const m = typeMatrix(insights.typePairs);
  assert.deepEqual(m.types, ['session', 'Explore']);
  assert.deepEqual(m.cells, [[0, 5], [3, 0]]);
  assert.equal(m.max, 5);
});

test('ranges end now, and all starts at the earliest event', () => {
  assert.deepEqual(rangeBounds('1h', 10_000_000, 0), { from: 10_000_000 - 3_600_000, to: 10_000_000 });
  assert.deepEqual(rangeBounds('all', 10_000_000, 4000), { from: 4000, to: 10_000_000 });
  assert.equal(xToTime(timeToX(2500, { from: 0, to: 10_000 }, 200), { from: 0, to: 10_000 }, 200), 2500);
  assert.equal(xToTime(-5, { from: 0, to: 100 }, 200), 0);
  assert.equal(bucketCount(100_000), 600);
});

test('busiest window is the fullest hour, the most recent on a tie', () => {
  const density = { from: 0, to: 4 * 3_600_000, buckets: [{ n: 5 }, { n: 1 }, { n: 5 }, { n: 0 }] };
  assert.deepEqual(busiestWindow(density), { from: 2 * 3_600_000, to: 3 * 3_600_000 });
  assert.equal(busiestWindow({ from: 0, to: 100, buckets: [{ n: 0 }] }), null);
});

test('conversation jump finds the neighbouring talk event', () => {
  const events = [ev(10_000, 'spawn', 's1'), ev(20_000, 'tool', 's1'), ev(30_000, 'msg', 's1')];
  assert.equal(adjacentTalk(events, 10_000, 1).t, 30_000);
  assert.equal(adjacentTalk(events, 30_000, -1).t, 10_000);
  assert.equal(adjacentTalk(events, 30_000, 1), null);
});

test('keys map to actions and typing is left alone', () => {
  const act = (key, extra) => keyAction({ key, ...extra });
  assert.equal(act(' '), 'playpause');
  assert.equal(act('ArrowLeft'), 'pan-left');
  assert.equal(act('+'), 'zoom-in');
  assert.equal(act('-'), 'zoom-out');
  assert.equal(act('l'), 'live');
  assert.equal(act('Escape'), 'close');
  assert.equal(act('f', { metaKey: true }), 'search');
  assert.equal(act('l', { metaKey: true }), null);
  assert.equal(act(' ', { inInput: true }), null);
  assert.equal(act(' ', { onControl: true }), null);
  assert.equal(act('Escape', { inInput: true }), 'close');
});

test('office list indents sub-agents under their session and search keeps the family head', () => {
  const list = officeList([...agents.values()], '');
  assert.deepEqual(list.map(r => [r.agent.id, r.indent]), [['s2', 0], ['s1', 0], ['c1', 1], ['c2', 2]]);
  assert.deepEqual(officeList([...agents.values()], 'grand').map(r => r.agent.id), ['s1', 'c1', 'c2']);
});

test('the office can be narrowed to where the sessions were started', () => {
  const list = [{ id: 'a', via: 'app' }, { id: 't', via: 'terminal' }, { id: 'c', via: 'terminal', parentId: 't' }];
  assert.deepEqual(originsOf(list), ['terminal', 'app']);
  assert.deepEqual(originsOf([list[0]]), []);
  assert.deepEqual(originsOf([...list, { id: 'x', via: 'other' }]), ['terminal', 'app', 'other']);
  const rows = list.map(a => ({ ...a, name: a.id, start: 0, last: 0 }));
  assert.deepEqual(officeList(rows, '', 'terminal').map(r => r.agent.id), ['t', 'c']);
  assert.deepEqual(officeList(rows, 'a', 'terminal'), []);
  assert.equal(officeList(rows, '', null).length, 3);
});

test('the card names the area where someone is at that moment', () => {
  const past = [ev(1, 'tool', 's1', { p: 'repo:x' }), ev(2, 'tool', 'c1', { p: 'repo:z' }), ev(3, 'say', 's1')];
  assert.equal(livingIn({ id: 's1', place: 'repo:y' }, past), 'repo:x');
  assert.equal(livingIn({ id: 's1', place: 'repo:y' }, []), 'repo:y');
});

test('sessions group by local day, newest first, with sub-agent counts', () => {
  const day = 86_400_000;
  const groups = sessionsByDay([
    { id: 'a', kind: 'session', start: 10 * day + 43_200_000, last: 10 * day + 43_260_000 },
    { id: 'b', kind: 'session', start: 12 * day + 43_200_000, last: 12 * day + 43_200_000 },
    { id: 'c', kind: 'subagent', rootId: 'a', start: 1, last: 2 },
  ]);
  assert.deepEqual(groups.map(g => g.rows.map(r => [r.agent.id, r.subagents, r.duration])), [[['b', 0, 0]], [['a', 1, 60_000]]]);
});

test('notes parse into blocks with wiki links and drop the frontmatter', () => {
  const blocks = parseNote('---\nname: x\n---\n# Title\n\nSee [[other-note]] now.\n\n- one\n- two\n\n```\n[[not a link]]\n```\n');
  assert.deepEqual(blocks.map(b => b.type), ['heading', 'paragraph', 'list', 'code']);
  assert.deepEqual(blocks[1].parts, [{ text: 'See ' }, { link: 'other-note', text: 'other-note' }, { text: ' now.' }]);
  assert.equal(blocks[3].text, '[[not a link]]');
});

test('notes show bold and code as such, and a link can have its own words', () => {
  const [{ parts }] = parseNote('**Why:** run `npm ci` first, see [[setup-notes|the setup]].');
  assert.deepEqual(parts, [{ text: 'Why:', style: 'strong' }, { text: ' run ' }, { text: 'npm ci', style: 'code' }, { text: ' first, see ' },
    { link: 'setup-notes', text: 'the setup' }, { text: '.' }]);
  assert.deepEqual(parseNote('2 ** 3 and `open')[0].parts, [{ text: '2 ** 3 and `open' }]);
});

test('note search looks in name and description', () => {
  const projects = [{ id: 'p', name: 'P', items: [{ name: 'abc', description: 'zebra' }, { name: 'def', description: '' }] }];
  assert.equal(searchNotes(projects, 'ZEB')[0].items.length, 1);
  assert.deepEqual(searchNotes(projects, 'nothing'), []);
});

test('steps without a place of their own join the group next to them', () => {
  const feed = buildFeed([ev(1, 'tool', 's1'), ev(2, 'tool', 's1', { p: 'repo:x' }), ev(3, 'tool', 's1'), ev(4, 'prompt', 's1'), ev(5, 'tool', 's1')], 's1');
  assert.deepEqual(feed.map(i => [i.type, i.place]), [['activity', null], ['prompt', undefined], ['activity', 'repo:x']]);
  assert.deepEqual(feed[2].events.map(e => e.t), [3, 2, 1]);
});

test('a file passed on is part of a conversation, but there is nothing to listen to', () => {
  const file = ev(3, 'file', 'c1', { o: 'c2', s: 'plan.md' });
  const threads = buildThreads([ev(1, 'spawn', 's1', { o: 'c1' }), file]);
  assert.deepEqual(filterThreads(threads, 'files', agents).map(x => [x.a, x.b]), [['c1', 'c2']]);
  assert.equal(canListen(file, agents), false);
  const talk = { id: 'x', from: 'c1', to: 'c2', kind: 'file', text: 'plan.md' };
  assert.equal(canListen(asEvent(talk), agents), false);
  assert.equal(canListen(asEvent({ ...talk, kind: 'msg' }), agents), true);
  assert.deepEqual([watched(file), watched(ev(1, 'spawn', 's1', { o: 'c1' }))], ['c2', 's1']);
  assert.deepEqual(buildFeed([file], 'c2').map(i => [i.type, i.incoming, i.otherId]), [['talk', true, 'c1']]);
});

test('sub-agents that never write but pass on files are told as exactly that', () => {
  const quiet = { ...insights, siblings: { direct: 0, viaParent: 153 }, handoffs: { n: 307, siblings: 196, down: 98, up: 13 } };
  const card = insightCards(quiet).find(c => c.id === 'siblings');
  assert.equal(card.title, 'Sub-agents never message each other, but they read 196 files that another one wrote');
  assert.equal(card.data.handoffs.siblings, 196);
});
