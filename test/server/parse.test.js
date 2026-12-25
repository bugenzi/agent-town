import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileData, parseChunk, bodyAt } from '../../server/parse.js';
import { user, assistant, text, use, result, lines, ms, at, relayed, computed } from './fixtures.js';

const parse = (records, opts = { sessionId: 's1', sessionExists: () => false }) => {
  const data = createFileData();
  const buf = Buffer.from(lines(records));
  parseChunk(data, buf, 0, opts);
  return data;
};
const kinds = d => d.events.map(e => e.k);
const sub = { sessionId: null };

test('human prompts are cleaned of injected tags', () => {
  const d = parse([
    user(1, '<system-reminder>secret rules</system-reminder>\n<pasted_content id="a">Fix   the cart</pasted_content>'),
    user(2, '<command-message>plan</command-message>\n<command-name>/plan</command-name>\n<command-args>the cart</command-args>', { origin: { kind: 'human' } }),
    user(3, 'spoken words', { origin: { kind: 'voice-call' } }),
  ]);
  assert.deepEqual(d.events.map(e => [e.k, e.s, e.t]), [['prompt', 'Fix the cart', ms(1)], ['prompt', '/plan the cart', ms(2)], ['prompt', 'spoken words', ms(3)]]);
  assert.equal(d.firstPrompt, 'Fix the cart');
});
test('meta, peer, coordinator, notification, tool result and sidechain records are not prompts', () => {
  const d = parse([
    user(1, 'a', { isMeta: true }), user(2, 'b', { origin: { kind: 'coordinator' } }),
    user(3, 'c', { origin: { kind: 'auto-continuation' } }), user(4, [result('t', 'out')]),
    user(5, 'd', { isSidechain: true }), user(6, 'e', { isCompactSummary: true }),
    user(7, '<local-command-stdout>ok</local-command-stdout>'),
  ]);
  assert.deepEqual(kinds(d), []);
});
test('assistant text, tools and turn end', () => {
  const d = parse([
    assistant(1, text('Looking now')),
    assistant(2, use('t1', 'Edit', { file_path: '/Users/sam/Documents/shop/web/layout.js' })),
    assistant(3, text('Done'), {}, { stop_reason: 'end_turn' }),
  ]);
  assert.deepEqual(d.events.map(e => [e.k, e.s, e.tool]), [['say', 'Looking now', null], ['tool', 'Edit layout.js', 'Edit'], ['say', 'Done', null], ['done', '', null]]);
  assert.equal(d.events[1].ref, 'p:/Users/sam/Documents/shop/web');
  assert.equal(d.tools, 1);
});
test('tokens are counted once per message id and the synthetic model is ignored', () => {
  const same = { id: 'm1', usage: { output_tokens: 40 } };
  const d = parse([
    assistant(1, text('a'), {}, same), assistant(2, use('t', 'Read', {}), {}, same), user(3, [result('t', 'x')]),
    assistant(4, use('u', 'Read', {}), {}, same), assistant(5, text('b'), {}, { id: 'm2', model: '<synthetic>', usage: { output_tokens: 2 } }),
  ]);
  assert.equal(d.tokensOut, 42);
  assert.equal(d.model, 'claude-test');
});
test('token count survives a tail read in a second chunk', () => {
  const data = createFileData();
  const same = { id: 'm1', usage: { output_tokens: 40 } };
  const first = Buffer.from(lines([assistant(1, text('a'), {}, same)]));
  const used = parseChunk(data, first, 0, sub);
  parseChunk(data, Buffer.from(lines([assistant(2, text('b'), {}, same)])), used, sub);
  assert.equal(data.tokensOut, 40);
});
test('a partial last line is left for the next read and offsets are bytes', () => {
  const data = createFileData();
  const whole = lines([assistant(1, text('héllo wörld'))]);
  const next = lines([assistant(2, text('second'))]);
  const used = parseChunk(data, Buffer.from(whole + next.slice(0, 20)), 0, sub);
  assert.equal(used, Buffer.byteLength(whole));
  parseChunk(data, Buffer.from(next), used, sub);
  assert.deepEqual(data.events.map(e => e.off), [0, Buffer.byteLength(whole)]);
});
test('spawn, message and the three report forms', () => {
  const d = parse([
    assistant(1, use('toolu_a', 'Agent', { description: 'Find the bug', prompt: 'x'.repeat(500), subagent_type: 'Explore' })),
    assistant(2, use('toolu_m', 'SendMessage', { to: 'main', message: 'status is all green now', summary: 'green' })),
    user(3, [result('toolu_a', 'the report body')], { toolUseResult: { status: 'completed', agentId: 'abc' } }),
    user(4, [result('toolu_b', 'sent')], { toolUseResult: { status: 'completed', agentId: 'def', handback: 'send' } }),
    user(5, [result('toolu_c', 'launched')], { toolUseResult: { status: 'async_launched', agentId: 'ghi' } }),
    user(6, '<task-notification>\n<task-id>ghi</task-id>\n<tool-use-id>toolu_c</tool-use-id>\n<result>late report</result>\n</task-notification>', { origin: { kind: 'task-notification' } }),
  ]);
  const [spawn, msg, r2, r3] = d.events;
  assert.deepEqual(kinds(d), ['spawn', 'msg', 'report', 'report']);
  assert.deepEqual([spawn.s, spawn.n, spawn.x.use, spawn.x.type], ['Find the bug', 500, 'toolu_a', 'Explore']);
  assert.deepEqual([msg.s, msg.n, msg.x.to], ['green', 23, 'main']);
  assert.ok(msg.x.key);
  assert.deepEqual([r2.x.form, r2.x.use, r2.s], [2, 'toolu_a', 'the report body']);
  assert.deepEqual([r3.x.form, r3.x.use, r3.x.agent, r3.s], [3, 'toolu_c', 'ghi', 'late report']);
});
test('handback and structured output are reports from the child', () => {
  const d = parse([
    user(1, 'Do the thing', { isSidechain: true }),
    assistant(2, use('h', 'SubagentHandback', { message: 'finished' })),
    assistant(3, use('o', 'StructuredOutput', { passed: true })),
  ], sub);
  assert.deepEqual(d.events.map(e => e.x.form), [1, 4]);
  assert.deepEqual([d.head.off, d.head.n, d.head.s], [0, 12, 'Do the thing']);
});
test('peer records keep the sender and a hash that matches the sent body', () => {
  const body = 'please rebase the branch before you continue, thanks a lot. '.repeat(3);
  const sent = parse([assistant(1, use('m', 'SendMessage', { to: 'local_r', message: body }))]);
  const got = parse([user(2, 'wrapped', { isMeta: true, origin: { kind: 'peer', from: 'local_s', body: body.slice(0, 120) } })]);
  assert.equal(got.peers[0][0], 'local_s');
  assert.equal(got.peers[0][1], sent.events[0].x.key);
  assert.ok(!JSON.stringify([sent.events[0].x, got.peers]).includes('rebase'));
});
test('connector names are learned even from lines that are otherwise skipped', () => {
  const d = parse([{ type: 'attachment', text: '## 1a2b3c4d-1111-2222-3333-444455556666\nThis connector is named "Linear", whatever.' }]);
  assert.deepEqual(d.connectors, [['1a2b3c4d-1111-2222-3333-444455556666', 'Linear']]);
});
test('the entrypoint is where the session was started, not where it was resumed', () => {
  const d = parse([user(1, 'go', { entrypoint: 'claude-desktop' }), assistant(2, text('ok'), { entrypoint: 'cli' })]);
  assert.equal(d.entrypoint, 'claude-desktop');
  assert.equal(parse([user(1, 'go')]).entrypoint, null);
});
test('custom title and agent name lines are kept', () => {
  const d = parse([{ type: 'custom-title', customTitle: 'Cart work' }, { type: 'agent-name', agentName: 'cart' }]);
  assert.equal(d.title, 'cart');
});
test('copies from another session are skipped only when that session exists', () => {
  const copied = user(1, 'copied', { sessionId: 'other' });
  const own = user(2, 'own', { sessionId: 's1' });
  assert.deepEqual(parse([copied, own], { sessionId: 's1', sessionExists: id => id === 'other' }).events.map(e => e.s), ['own']);
  assert.equal(parse([copied, own]).events.length, 2);
});
test('a repeated uuid inside one file counts once', () => {
  const r = user(1, 'again');
  assert.equal(parse([r, r]).events.length, 1);
});
test('stored text is redacted and cut to 160 characters', () => {
  const d = parse([user(1, `token=abcdefgh12345678 ${'long '.repeat(100)}`)]);
  assert.ok(d.events[0].s.startsWith('token=[redacted]'));
  assert.equal(d.events[0].s.length, 160);
});
test('bodyAt returns the full text of each kind of event and nothing else', () => {
  assert.equal(bodyAt(assistant(1, text('full text')), 0), 'full text');
  assert.equal(bodyAt(assistant(1, use('a', 'Agent', { prompt: 'the prompt' })), 0), 'the prompt');
  assert.equal(bodyAt(assistant(1, use('a', 'SendMessage', { message: 'the message' })), 0), 'the message');
  assert.equal(bodyAt(assistant(1, use('a', 'Write', { file_path: '/f', content: 'file body' })), 0), '/f');
  assert.equal(bodyAt(user(1, [result('a', 'report')]), 0), 'report');
  assert.equal(bodyAt(user(1, '<result>r</result>', { origin: { kind: 'task-notification' } }), 0), 'r');
  assert.equal(bodyAt(user(1, '<system-reminder>x</system-reminder>hi'), 0), 'hi');
  assert.equal(bodyAt({ type: 'attachment', timestamp: at(1) }, 0), '');
});
test('a workflow agent starts at its own task, not at the relayed request', () => {
  const task = computed(50, 'Read the cart.\nChange nothing.');
  const d = parse([relayed(1, 'build me a shop'), task, assistant(52, text('ok'))], sub);
  assert.equal(d.start, ms(50));
  assert.deepEqual([d.head.s, d.head.n], ['Read the cart. Change nothing.', 'Read the cart.\nChange nothing.'.length]);
  assert.equal(bodyAt(task, 0), 'Read the cart.\nChange nothing.');
  const direct = parse([task, assistant(52, text('ok'))], sub);
  assert.deepEqual([direct.start, direct.head.s], [ms(50), 'Read the cart. Change nothing.']);
});
test('a structured report reads as words, and its body stays complete', () => {
  const said = input => parse([assistant(1, use('o', 'StructuredOutput', input))], sub).events[0].s;
  assert.equal(said({ repo: 'shop', summary: 'Two carts were merged.' }), 'Two carts were merged.');
  assert.equal(said({ target_passed: true, passed: false, output_tail: 'x', problems: ['lint fails', 'one test is red'] }), 'target passed: true, passed: false, problems: lint fails; one test is red');
  assert.equal(said({ verdict: 'fix', findings: [{ file: 'a.js' }, { file: 'b.js' }] }), 'verdict: fix, findings: 2');
  assert.equal(said({ facts: [], worktrees: [{ path: '/x' }] }), 'facts: 0, worktrees: 1');
  const record = assistant(1, use('o', 'StructuredOutput', { verdict: 'fix' }));
  assert.equal(bodyAt(record, 0), '{\n "verdict": "fix"\n}');
});
