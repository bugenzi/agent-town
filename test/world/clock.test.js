import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../../web/world/clock.js';

const NOON = 1_700_000_000_000;
const MINUTE = 60_000;

function clockAt(real = NOON) {
  const time = { real };
  return { time, clock: createClock({ realNow: () => time.real }) };
}

function run(clock, realMs, step = 16) {
  for (let left = realMs; left > 0; left -= step) clock.tick(Math.min(step, left));
}

test('a new clock is live, playing, and shows the real time', () => {
  const { clock, time } = clockAt();
  assert.deepEqual([clock.mode, clock.playing, clock.speed, clock.now()], ['live', true, 1, NOON]);
  time.real += 5000;
  clock.tick(5000);
  assert.equal(clock.now(), NOON + 5000);
});

test('seek switches to replay at that moment and keeps playing', () => {
  const { clock } = clockAt();
  clock.seek(NOON - 60 * MINUTE);
  assert.deepEqual([clock.mode, clock.playing, clock.now()], ['replay', true, NOON - 60 * MINUTE]);
  clock.tick(1000);
  assert.equal(clock.now(), NOON - 60 * MINUTE + 1000);
});

test('replay runs at the chosen speed', () => {
  const { clock } = clockAt();
  clock.seek(NOON - 600 * MINUTE);
  clock.setSpeed(60);
  clock.tick(1000);
  assert.equal(clock.now(), NOON - 600 * MINUTE + MINUTE);
});

test('only the four replay speeds are accepted', () => {
  const { clock } = clockAt();
  clock.seek(NOON - MINUTE * 600);
  clock.setSpeed(10);
  clock.setSpeed(7);
  clock.setSpeed(NaN);
  assert.equal(clock.speed, 10);
});

test('live time always runs at speed 1, the chosen speed is for the next replay', () => {
  const { clock } = clockAt();
  clock.setSpeed(300);
  assert.equal(clock.speed, 1);
  clock.seek(NOON - 600 * MINUTE);
  assert.equal(clock.speed, 300);
});

test('pause stops replay time and play resumes it', () => {
  const { clock } = clockAt();
  clock.seek(NOON - 60 * MINUTE);
  clock.pause();
  clock.tick(5000);
  assert.deepEqual([clock.playing, clock.now()], [false, NOON - 60 * MINUTE]);
  clock.play();
  clock.tick(5000);
  assert.equal(clock.now(), NOON - 60 * MINUTE + 5000);
});

test('pausing live freezes the current moment as a replay', () => {
  const { clock, time } = clockAt();
  clock.pause();
  time.real += 10_000;
  assert.deepEqual([clock.mode, clock.playing, clock.now()], ['replay', false, NOON]);
});

test('goLive returns to the real time', () => {
  const { clock } = clockAt();
  clock.seek(NOON - 60 * MINUTE);
  clock.pause();
  clock.goLive();
  assert.deepEqual([clock.mode, clock.playing, clock.now()], ['live', true, NOON]);
});

test('a replay that reaches the present stays a replay until goLive, so the caller can load what is new', () => {
  const { clock } = clockAt();
  clock.seek(NOON - 1000);
  clock.setSpeed(10);
  clock.tick(200);
  assert.equal(clock.mode, 'replay');
  assert.ok(clock.now() >= NOON);
});

test('seeking to the future is live', () => {
  const { clock } = clockAt();
  clock.seek(NOON + 1);
  assert.equal(clock.mode, 'live');
});

test('a long stretch without events is skipped to 2 s before the next event', () => {
  const { clock } = clockAt();
  const first = NOON - 300 * MINUTE;
  const next = first + 40 * MINUTE;
  clock.setGaps([next, first]);
  clock.seek(first);
  run(clock, 3000);
  assert.equal(clock.now(), next - 2000);
  clock.tick(500);
  assert.equal(clock.now(), next - 1500);
});

test('the last event stays on screen for 3 s of play time before the skip', () => {
  const { clock } = clockAt();
  const first = NOON - 300 * MINUTE;
  clock.setGaps([first, first + 40 * MINUTE]);
  clock.seek(first);
  run(clock, 2900);
  assert.ok(clock.now() < first + 3000);
});

test('the skip never jumps over an event', () => {
  const { clock } = clockAt();
  const first = NOON - 900 * MINUTE;
  const times = [first, first + 90 * MINUTE, first + 90 * MINUTE + 1000, first + 300 * MINUTE];
  clock.setGaps(times);
  clock.setSpeed(300);
  clock.seek(first - 10);
  let before = clock.now();
  let largest = 0;
  for (let i = 0; i < 3000 && clock.now() < times[3]; i++) {
    clock.tick(16);
    const passed = times.filter(t => t > before && t <= clock.now());
    if (passed.length) largest = Math.max(largest, clock.now() - passed[0]);
    before = clock.now();
  }
  assert.ok(largest <= 16 * 300, `an event was passed by ${largest} ms`);
});

test('a stretch that plays in under 30 s is not skipped', () => {
  const { clock } = clockAt();
  const first = NOON - 300 * MINUTE;
  clock.setGaps([first, first + 29 * MINUTE]);
  clock.setSpeed(60);
  clock.seek(first);
  run(clock, 10_000);
  assert.equal(Math.round((clock.now() - first) / MINUTE), 10);
});

test('seeking into the middle of a long gap skips right away', () => {
  const { clock } = clockAt();
  const first = NOON - 300 * MINUTE;
  clock.setGaps([first, first + 40 * MINUTE]);
  clock.seek(first + 10 * MINUTE);
  clock.tick(16);
  assert.equal(clock.now(), first + 40 * MINUTE - 2000);
});

test('live time and paused time never skip', () => {
  const { clock } = clockAt();
  clock.setGaps([NOON - 300 * MINUTE, NOON - 10 * MINUTE]);
  clock.tick(16);
  assert.equal(clock.now(), NOON);
  clock.seek(NOON - 200 * MINUTE);
  clock.pause();
  clock.tick(16);
  assert.equal(clock.now(), NOON - 200 * MINUTE);
});

test('without a known earlier event only the way to the next one counts as quiet', () => {
  const { clock } = clockAt();
  const start = NOON - 300 * MINUTE;
  clock.seek(start);
  clock.setGaps([start + 10_000]);
  clock.tick(16);
  assert.equal(clock.now(), start + 16);
  clock.setGaps([start + 40 * MINUTE]);
  clock.tick(16);
  assert.equal(clock.now(), start + 40 * MINUTE - 2000);
});
