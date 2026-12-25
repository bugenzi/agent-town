import test from 'node:test';
import assert from 'node:assert/strict';
import { bubbleLines, clip, declutter, keepInView, labelText, partLabels, statusColor } from '../../web/art/labels.js';

const width = text => text.length * 7;

test('a tag is shown whole up to 18 characters and cut with an ellipsis after that', () => {
  assert.equal(labelText({ tag: 'ABC-123', name: 'Long title' }), 'ABC-123');
  assert.equal(labelText({ tag: 'x'.repeat(30) }), `${'x'.repeat(17)}…`);
  assert.equal(labelText({ tag: '', name: 'Fix the login page now' }), 'Fix the login pag…');
});

test('clip shortens to the pixel width it is given', () => {
  assert.equal(clip('delivery', 100, width), 'delivery');
  const cut = clip('delivery-stack-with-a-name', 70, width);
  assert.ok(width(cut) <= 70);
  assert.ok(cut.endsWith('…'));
});

test('a speech bubble shows the first 60 characters on at most two lines', () => {
  const lines = bubbleLines('one two three four five six seven eight nine ten eleven twelve thirteen fourteen', 200, width);
  assert.ok(lines.length <= 2);
  assert.ok(lines.join(' ').length <= 61);
  assert.ok(lines.at(-1).endsWith('…'));
  assert.deepEqual(bubbleLines('Hi there', 200, width), ['Hi there']);
});

test('a single very long word still fits the bubble', () => {
  assert.ok(bubbleLines('a'.repeat(80), 200, width).every(line => width(line) <= 200));
});

test('declutter keeps the more important of two overlapping labels', () => {
  const kept = declutter([
    { id: 'low', x: 0, y: 0, w: 50, h: 20, priority: 1 },
    { id: 'high', x: 10, y: 5, w: 50, h: 20, priority: 5 },
    { id: 'far', x: 300, y: 0, w: 50, h: 20, priority: 0 },
  ]);
  assert.deepEqual([...kept].sort(), ['far', 'high']);
});

test('declutter finds overlaps across the borders of its search grid', () => {
  const kept = declutter([
    { id: 'a', x: 120, y: 60, w: 60, h: 20, priority: 2 },
    { id: 'b', x: 170, y: 70, w: 60, h: 20, priority: 1 },
  ]);
  assert.deepEqual([...kept], ['a']);
});

test('status colours: green working, amber talking, grey idle', () => {
  assert.equal(new Set(['working', 'talking', 'idle'].map(statusColor)).size, 3);
  assert.equal(statusColor('unknown'), statusColor('idle'));
});

test('a label at the edge of the view slides inwards, and keeps its pointer', () => {
  assert.equal(keepInView({ x: -30, w: 100 }, { x: 20 }, 800).x, 6);
  assert.equal(keepInView({ x: 740, w: 100 }, { x: 790 }, 800).x, 702);
  assert.equal(keepInView({ x: 300, w: 100 }, { x: 350 }, 800).x, 300);
  const { x } = keepInView({ x: -47, w: 100 }, { x: 3 }, 800);
  assert.ok(x <= 3 && x + 100 > 3, String(x));
  assert.equal(keepInView({ x: -80, w: 100 }, { x: -30 }, 800).x, -80);
});

test('the names of two people side by side move apart until both can be read', () => {
  const left = { at: { x: 100, y: 50 }, box: { x: 55, y: 20, w: 90, h: 22 } };
  const right = { at: { x: 130, y: 54 }, box: { x: 70, y: 25, w: 120, h: 19 } };
  partLabels(right, left);
  assert.ok(left.box.x + left.box.w < right.box.x);
  for (const { at, box } of [left, right]) assert.ok(at.x > box.x + 8 && at.x < box.x + box.w - 8);
  assert.equal(declutter([{ id: 'l', ...left.box, priority: 1 }, { id: 'r', ...right.box, priority: 1 }]).size, 2);
});

test('names that do not touch, or stand above each other, stay where they are', () => {
  const at = (x, y) => ({ at: { x, y: y + 28 }, box: { x: x - 40, y, w: 80, h: 22 } });
  for (const [a, b] of [[at(100, 0), at(300, 0)], [at(100, 0), at(130, 60)], [at(100, 0), at(104, 10)]]) {
    const before = [a.box.x, b.box.x];
    partLabels(a, b);
    assert.deepEqual([a.box.x, b.box.x], before);
  }
});
