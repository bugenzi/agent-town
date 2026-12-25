import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.js';
import { talkCourse, trailDots } from '../../web/art/overlay.js';

const from = { x: 0, y: 0 };
const targets = [{ x: 300, y: 40 }, { x: 20, y: 400 }, { x: 60, y: 0 }, { x: 0, y: 200 }, { x: 0, y: -200 }, { x: -120, y: -300 }];
const apart = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

test('the dots of a talk are evenly spaced from one head to the other', () => {
  for (const to of targets) {
    const dots = trailDots(from, to, 80, 9);
    const gaps = dots.slice(1).map((dot, i) => apart(dot, dots[i]));
    assert.deepEqual([dots[0].x, dots[0].y, dots[0].t], [0, 0, 0]);
    assert.ok(gaps.every(gap => gap > 6.5 && gap < 11.5), `to ${to.x},${to.y}: ${gaps.map(g => g.toFixed(1)).join(' ')}`);
    assert.ok(apart(dots.at(-1), to) < 11.5);
  }
});

test('the trail of a talk never runs back over itself', () => {
  for (const to of targets) {
    const dots = trailDots(from, to, 80, 9);
    dots.forEach((dot, i) => dots.slice(i + 2).forEach(other => assert.ok(apart(dot, other) > 9, `to ${to.x},${to.y}`)));
  }
});

test('the trail between two people side by side arches upwards', () => {
  assert.ok(trailDots(from, { x: 200, y: 0 }, 80, 9).every(dot => dot.y <= 0));
  assert.ok(trailDots(from, { x: -200, y: 0 }, 80, 9).every(dot => dot.y <= 0));
});

test('two people on the same spot still give a finite trail', () => {
  assert.ok(trailDots(from, { x: 0, y: 0 }, 26, 9).every(dot => Number.isFinite(dot.x) && Number.isFinite(dot.y)));
});

test('a talk between neighbours runs below their feet, clear of name tags and bubbles', () => {
  const near = talkCourse({ head: { x: 100, y: 100 }, feet: { x: 100, y: 136 } }, { head: { x: 130, y: 104 }, feet: { x: 130, y: 136 } });
  const dots = trailDots(near.from, near.to, near.lift, 9);
  assert.ok(dots.length >= 3 && dots.every(dot => dot.y >= 136), JSON.stringify(dots));
  assert.ok(Math.max(...dots.map(dot => dot.y)) > 146);
});

test('a talk across the room still flies from head to head', () => {
  const far = talkCourse({ head: { x: 100, y: 100 }, feet: { x: 100, y: 136 } }, { head: { x: 500, y: 100 }, feet: { x: 500, y: 136 } });
  assert.deepEqual([far.from, far.to], [{ x: 100, y: 100 }, { x: 500, y: 100 }]);
  assert.ok(far.lift > 0);
});
