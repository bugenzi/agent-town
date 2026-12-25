import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plain, paginate, sceneFor } from '../../web/ui/script.js';

test('plain drops markdown marks but keeps the words', () => {
  assert.equal(plain('## Status: **DONE**\n\n- fixed `a.js`\n- see [the plan](x/y.md)'), 'Status: DONE\n\n• fixed a.js\n• see the plan');
});

test('plain shortens code blocks and tables to a marker line', () => {
  assert.equal(plain('Run this:\n```bash\nls -la\ncat x\n```\nok', { code: '[code]' }), 'Run this:\n[code]\nok');
});

test('paginate breaks at sentence ends and loses nothing', () => {
  const text = 'One is here. Two is here. Three is a bit longer than that. Four.';
  const pages = paginate(text, 30);
  assert.ok(pages.every(p => p.length <= 30), JSON.stringify(pages));
  assert.equal(pages.join(' '), text);
});

test('paginate keeps a list on separate lines', () => {
  assert.deepEqual(paginate('Three things:\n• one\n• two is longer\nEnd. Really.', 60), ['Three things:\n• one\n• two is longer\nEnd. Really.']);
  assert.deepEqual(paginate('A first line\nA second line', 14), ['A first line', 'A second line']);
  assert.deepEqual(paginate('One.\n\nTwo.', 40), ['One.\n\nTwo.']);
});

test('paginate cuts a single long word instead of looping', () => {
  assert.deepEqual(paginate('x'.repeat(25), 10), ['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]);
  assert.deepEqual(paginate('', 10), []);
});

test('a scene is the talk between two agents around the chosen event, oldest first', () => {
  const ev = (id, t, a, o, k) => ({ id, t, a, o, k });
  const events = [ev('3', 30, 'kid', 'mum', 'report'), ev('1', 10, 'mum', 'kid', 'spawn'), ev('x', 15, 'mum', 'other', 'spawn'),
    ev('2', 20, 'mum', 'kid', 'msg'), ev('s', 21, 'kid', null, 'say')];
  const scene = sceneFor(events, events[0]);
  assert.deepEqual(scene.lines.map(l => l.id), ['1', '2', '3']);
  assert.deepEqual([scene.left, scene.right, scene.start], ['mum', 'kid', 2]);
});
