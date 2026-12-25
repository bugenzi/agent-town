import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileData, parseChunk } from '../../server/parse.js';
import { linkFamily, learnLocalIds, tagFor } from '../../server/link.js';
import { buildContext } from '../../server/places.js';
import { user, assistant, text, use, result, lines, ms, HOME } from './fixtures.js';

const ctx = buildContext([`${HOME}/Documents/shop`], HOME);
const file = (id, records, extra = {}) => {
  const data = createFileData();
  const rootId = extra.rootId ?? id;
  parseChunk(data, Buffer.from(lines(records)), 0, { sessionId: rootId === id ? id : null, sessionExists: () => false });
  return { id, rootId, kind: rootId === id ? 'session' : 'subagent', meta: {}, workflow: null, phase: null, label: null, title: null, data, ...extra };
};
const child = (id, records, meta, extra = {}) => file(id, records, { rootId: 'main1', meta, ...extra });
const link = (files, more = {}) => linkFamily(files, { ctx, localIds: new Map(), now: ms(100000), ...more });
const of = (out, k) => out.events.filter(e => e.k === k);
const agent = (out, id) => out.agents.find(a => a.id === id);

test('short map labels prefer the ticket id', () => {
  assert.equal(tagFor('fix the cart ENG-1234 quickly'), 'ENG-1234');
  assert.equal(tagFor('Investigate the flaky checkout test'), 'Investigate the flaky');
  assert.equal(tagFor('Agent visualization POC'), 'Agent visualization');
  assert.equal(tagFor('a'.repeat(40)).length, 22);
});

test('spawns link to children, also below a sub-agent', () => {
  const out = link([
    file('main1', [user(1, 'go'), assistant(2, use('u1', 'Agent', { description: 'first', prompt: 'p', subagent_type: 'Explore' }))]),
    child('c1', [assistant(3, use('u2', 'Task', { description: 'second', prompt: 'p' }))], { toolUseId: 'u1', agentType: 'Explore', description: 'first' }),
    child('c2', [assistant(4, text('hi'))], { toolUseId: 'u2', agentType: 'general', description: 'second' }),
    child('c3', [assistant(5, text('hi'))], { toolUseId: 'missing', description: 'third' }),
  ]);
  assert.deepEqual(of(out, 'spawn').map(e => [e.a, e.o]), [['main1', 'c1'], ['c1', 'c2']]);
  assert.deepEqual(['c1', 'c2', 'c3'].map(id => [agent(out, id).parentId, agent(out, id).depth, agent(out, id).rootId]),
    [['main1', 1, 'main1'], ['c1', 2, 'main1'], ['main1', 1, 'main1']]);
  assert.equal(agent(out, 'c1').type, 'Explore');
  assert.equal(agent(out, 'main1').name, 'go');
});

test('each report is emitted once, preferring the handback, then the result, then the notification', () => {
  const spawn = (n, id) => assistant(n, use(id, 'Agent', { description: id, prompt: 'p' }));
  const done = (n, id, agentId) => user(n, [result(id, `result ${id}`)], { toolUseResult: { status: 'completed', agentId } });
  const note = (n, id, agentId) => user(n, `<task-notification><task-id>${agentId}</task-id><tool-use-id>${id}</tool-use-id><result>note ${id}</result></task-notification>`, { origin: { kind: 'task-notification' } });
  const out = link([
    file('main1', [spawn(1, 'u1'), spawn(2, 'u2'), spawn(3, 'u3'), done(5, 'u1', 'c1'), note(6, 'u1', 'c1'), done(7, 'u2', 'c2'), note(8, 'u2', 'c2'), note(9, 'u3', 'c3'), note(10, 'bash-use', 'b123')]),
    child('c1', [assistant(4, use('h', 'SubagentHandback', { message: 'handed' }))], { toolUseId: 'u1' }),
    child('c2', [assistant(4, text('x'))], { toolUseId: 'u2' }),
    child('c3', [assistant(4, text('x'))], { toolUseId: 'u3' }),
  ]);
  assert.deepEqual(of(out, 'report').map(e => [e.a, e.o, e.s]), [['c1', 'main1', 'handed'], ['c2', 'main1', 'result u2'], ['c3', 'main1', 'note u3']]);
  assert.match(of(out, 'report')[1].id, /^main1~\d+~0$/);
  assert.ok(agent(out, 'c1').ended);
});

test('workflow children get a spawn from the session and report their structured output or final text', () => {
  const wf = extra => ({ workflow: 'wf_1', phase: 'Review', ...extra });
  const out = link([
    file('main1', [user(1, 'go')]),
    child('w1', [user(2, 'check a', { isSidechain: true }), assistant(3, use('o', 'StructuredOutput', { ok: true }))], {}, wf({ label: 'check a' })),
    child('w2', [user(4, 'check b', { isSidechain: true }), assistant(5, text('all fine'), {}, { stop_reason: 'end_turn' })], {}, wf({ label: 'check b' })),
  ]);
  assert.deepEqual(of(out, 'spawn').map(e => [e.a, e.o, e.t, e.n]), [['main1', 'w1', ms(2), 7], ['main1', 'w2', ms(4), 7]]);
  assert.deepEqual(of(out, 'report').map(e => [e.a, e.o, e.s]), [['w1', 'main1', 'ok: true'], ['w2', 'main1', 'all fine']]);
  assert.equal(new Set(out.events.map(e => e.id)).size, out.events.length);
  assert.deepEqual([agent(out, 'w1').name, agent(out, 'w1').phase, agent(out, 'w1').workflow], ['check a', 'Review', 'wf_1']);
});

test('structured output outside a workflow is not a report', () => {
  const out = link([file('main1', [user(1, 'go')]), child('c1', [assistant(2, use('o', 'StructuredOutput', { ok: 1 }))], {})]);
  assert.equal(of(out, 'report').length, 0);
});

test('messages resolve main, an agent id, an agent name, or stay unknown', () => {
  const send = (n, to) => assistant(n, use(`s${n}`, 'SendMessage', { to, message: `message number ${n}` }));
  const out = link([
    file('main1', [assistant(1, use('u1', 'Agent', { description: 'd', prompt: 'p', name: 'scout' })), send(2, 'c1'), send(3, 'scout'), send(4, 'local_nobody'), send(5, 'stranger')]),
    child('c1', [send(6, 'main')], { toolUseId: 'u1' }),
  ]);
  assert.deepEqual(of(out, 'msg').map(e => e.o), ['c1', 'c1', null, null, 'main1']);
});

test('local ids are learned from matching bodies and then apply to every message', () => {
  const body = 'the migration is merged, please rebase your branch now';
  const a = file('sess-a', [assistant(1, use('m1', 'SendMessage', { to: 'local_b', message: body })), assistant(5, use('m2', 'SendMessage', { to: 'local_b', message: 'and a second, different note' }))]);
  const b = file('sess-b', [
    user(2, 'w', { isMeta: true, origin: { kind: 'peer', from: 'local_a', body } }),
    assistant(3, use('m3', 'SendMessage', { to: 'local_a', message: 'ok' })),
  ]);
  const localIds = learnLocalIds([a, b]);
  assert.deepEqual([...localIds].sort(), [['local_a', 'sess-a'], ['local_b', 'sess-b']]);
  assert.deepEqual(of(link([a], { localIds }), 'msg').map(e => e.o), ['sess-b', 'sess-b']);
  assert.deepEqual(of(link([b], { localIds }), 'msg').map(e => e.o), ['sess-a']);
});

test('agents carry their last place, and events carry where they happen', () => {
  const out = link([file('main1', [
    assistant(1, use('a', 'Read', { file_path: `${HOME}/Documents/shop/a.js` })),
    assistant(2, use('b', 'WebSearch', { query: 'q' })),
    assistant(3, use('c', 'TodoWrite', {})),
  ])]);
  assert.deepEqual(of(out, 'tool').map(e => e.p), ['repo:shop', 'special:web', null]);
  assert.equal(agent(out, 'main1').place, 'special:web');
  assert.deepEqual([agent(out, 'main1').start, agent(out, 'main1').last, agent(out, 'main1').tools], [ms(1), ms(3), 3]);
});

test('agents carry where their session was started, and sub-agents take the value of their session', () => {
  const via = (entrypoint, own = {}) => {
    const out = link([file('main1', [user(1, 'go', { entrypoint })]), child('c1', [assistant(2, text('x'), own)], {})]);
    return [agent(out, 'main1').via, agent(out, 'c1').via];
  };
  assert.deepEqual(via('cli'), ['terminal', 'terminal']);
  assert.deepEqual(via('claude-desktop'), ['app', 'app']);
  assert.deepEqual(via('t3-code', { entrypoint: 'cli' }), ['t3', 't3']);
  assert.deepEqual(via(undefined), ['other', 'other']);
  assert.deepEqual(via('constructor'), ['other', 'other']);
});

test('a sub-agent whose session is gone falls back to its own origin', () => {
  const out = link([child('c1', [assistant(1, text('x'), { entrypoint: 'cli' })], {})]);
  assert.equal(agent(out, 'c1').via, 'terminal');
});

test('a file with no conversation is not an agent', () => {
  assert.equal(link([file('main1', [{ type: 'custom-title', customTitle: 'x' }])]).agents.length, 0);
});

test('a quiet sub-agent counts as ended, a busy one does not', () => {
  const files = [child('c1', [assistant(1, text('x'))], {})];
  assert.equal(link(files, { now: ms(20) }).agents[0].ended, false);
  assert.equal(link(files, { now: ms(2000) }).agents[0].ended, true);
});

test('a workflow agent the journal calls finished has ended and reported, however recent it is', () => {
  const records = [user(1, 'check'), assistant(2, text('all fine'))];
  const wf = { workflow: 'wf_1', label: 'check a' };
  const files = extra => [file('main1', [user(1, 'go')]), child('w1', records, {}, { ...wf, ...extra })];
  const busy = link(files({}), { now: ms(3) });
  assert.deepEqual([agent(busy, 'w1').ended, of(busy, 'report').length], [false, 0]);
  const done = link(files({ finished: true }), { now: ms(3) });
  assert.deepEqual([agent(done, 'w1').ended, of(done, 'report').map(e => e.s)], [true, ['all fine']]);
});

test('a file one agent writes and another in the family reads is a hand-off between them', () => {
  const doc = `${HOME}/Documents/shop/notes/plan.md`;
  const write = (t, id, path = doc) => assistant(t, use(id, 'Write', { file_path: path, content: 'x' }));
  const read = (t, id, path = doc) => assistant(t, use(id, 'Read', { file_path: path }));
  const out = link([
    file('main1', [user(1, 'go'), read(30, 'm1')]),
    child('c1', [write(2, 'a1'), read(3, 'a2'), write(20, 'a3')], {}),
    child('c2', [read(1.5, 'b0'), read(4, 'b1'), read(5, 'b2'), read(6, 'b3', `${HOME}/Documents/shop/other.md`), read(3 * 86400, 'b4')], {}),
  ]);
  assert.deepEqual(of(out, 'file').map(e => [e.a, e.o, e.s, e.t]), [['c1', 'c2', 'plan.md', ms(4)], ['c1', 'main1', 'plan.md', ms(30)]]);
  assert.equal(new Set(out.events.map(e => e.id)).size, out.events.length);
  assert.ok(!JSON.stringify(out.events).includes('/notes/'));
});
