import test from 'node:test';
import assert from 'node:assert/strict';
import { HAIR_STYLES, avatarPix, lookFor, poseOf } from '../../web/art/avatar.js';

const session = (id, extra = {}) => ({ id, rootId: id, parentId: null, kind: 'session', type: null, depth: 0, ...extra });
const child = (id, rootId, type) => ({ id, rootId, parentId: rootId, kind: 'subagent', type, depth: 1 });
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

test('a look depends only on the agent, not on when it is asked for', () => {
  assert.deepEqual(lookFor(session('s-1')), lookFor(session('s-1')));
});

test('there are at least eight hair styles and a crowd uses all of them', () => {
  assert.ok(HAIR_STYLES.length >= 8);
  const used = new Set(Array.from({ length: 400 }, (_, i) => lookFor(session(`s-${i}`)).hair));
  assert.equal(used.size, HAIR_STYLES.length);
});

test('sub-agents wear the top colour of their family at any depth', () => {
  const parent = lookFor(session('root-a'));
  assert.equal(lookFor(child('x1', 'root-a', 'Explore')).topColor, parent.topColor);
  assert.equal(lookFor({ ...child('x2', 'root-a', 'Plan'), parentId: 'x1', depth: 2 }).topColor, parent.topColor);
});

test('sub-agents carry a badge and a hat for their type, sessions do not', () => {
  assert.equal(lookFor(session('s-2')).job, null);
  const explore = lookFor(child('a', 'r', 'Explore'));
  assert.ok(explore.badge);
  assert.equal(explore.job, lookFor(child('b', 'r', 'Explore')).job);
  assert.notEqual(explore.job, lookFor(child('c', 'r', 'code-reviewer')).job);
  assert.ok(lookFor(child('d', 'r', null)).job);
});

test('the walk cycle has two different strides around the standing pose', () => {
  assert.equal(poseOf({ step: 0, moving: true, seated: false }), 'stand');
  assert.equal(poseOf({ step: 1.4, moving: true, seated: false }), 'strideA');
  assert.equal(poseOf({ step: 2, moving: true, seated: false }), 'stand');
  assert.equal(poseOf({ step: 7, moving: true, seated: false }), 'strideB');
  assert.equal(poseOf({ step: 3, moving: false, seated: false }), 'stand');
  assert.equal(poseOf({ step: 3, moving: true, seated: true }), 'sit');
});

test('left is the mirror of right', () => {
  const agent = session('s-3');
  const right = avatarPix(agent, 'right', 'strideA'), left = avatarPix(agent, 'left', 'strideA');
  for (let y = 0; y < right.h; y++) for (let x = 0; x < right.w; x++) assert.equal(right.has(x, y), left.has(right.w - 1 - x, y));
});

test('every hair style, direction and pose draws a figure of about 22 by 34 pixels', () => {
  for (const hair of HAIR_STYLES) for (const dir of ['down', 'up', 'left', 'right']) for (const pose of ['stand', 'strideA', 'strideB', 'sit']) {
    const p = avatarPix(session('s-4'), dir, pose, { hair });
    const xs = [], ys = [];
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y)) { xs.push(x); ys.push(y); }
    const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    assert.ok(w >= 16 && w <= 28, `${hair} ${dir} ${pose} is ${w} wide`);
    assert.ok(h >= 28 && h <= 42, `${hair} ${dir} ${pose} is ${h} tall`);
  }
});

test('the back view shows no face', () => {
  const agent = session('s-5');
  assert.ok(!same(avatarPix(agent, 'down', 'stand'), avatarPix(agent, 'up', 'stand')));
  assert.ok(same(avatarPix(agent, 'up', 'stand', { blink: true }), avatarPix(agent, 'up', 'stand')));
  assert.ok(!same(avatarPix(agent, 'down', 'stand', { blink: true }), avatarPix(agent, 'down', 'stand')));
});

test('sub-agents are drawn about 0.85 as tall as sessions', () => {
  const height = p => { let top = p.h, end = 0; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y)) { top = Math.min(top, y); end = Math.max(end, y); } return end - top + 1; };
  const look = { hair: 'swept', job: null, extra: null };
  const ratio = height(avatarPix(child('k', 'r', 'Plan'), 'down', 'stand', look)) / height(avatarPix(session('k'), 'down', 'stand', look));
  assert.ok(ratio > 0.8 && ratio < 0.92, `ratio ${ratio}`);
});

test('brightly dyed hair never comes with a beard in the same colour', () => {
  const looks = Array.from({ length: 2000 }, (_, i) => lookFor(session(`b-${i}`)));
  assert.ok(looks.some(look => look.beard));
  assert.ok(looks.some(look => look.hairColor > 6));
  assert.ok(looks.every(look => !(look.beard && look.hairColor > 6)));
});
