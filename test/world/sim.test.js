import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLayout } from '../../web/world/layout.js';
import { findPath } from '../../web/world/path.js';
import { createSim } from '../../web/world/sim.js';
import { town } from './town.js';

const START = 1_700_000_000_000;
const MINUTE = 60_000;

const session = (id, place = 'repo:harbor') => ({ id, kind: 'session', parentId: null, rootId: id, name: id, tag: id, type: null, place, ended: false, last: START });
const child = (id, parentId, place = 'repo:atlas') => ({ ...session(id, place), kind: 'subagent', parentId, rootId: parentId, type: 'Explore' });

// A small stage: `send` applies an event at the current time, `run` lets world time pass.
function stage(agents, { places = town(8), layout = buildLayout(places) } = {}) {
  const people = new Map(agents.map(a => [a.id, a]));
  const sim = createSim({ layout, getAgent: id => people.get(id) });
  const s = {
    sim, layout, people, now: START, count: 0,
    actor: id => sim.actors.get(id),
    send(k, a, more = {}, options) {
      sim.apply({ id: `e${s.count++}`, t: s.now, a, k, p: null, s: '', o: null, tool: null, n: 0, ...more }, options);
    },
    run(seconds, { speed = 1, dt = 1 / 30, each } = {}) {
      for (let left = seconds; left > 1e-9; left -= dt) {
        s.now += dt * 1000 * speed;
        sim.tick(dt, s.now, speed);
        each?.();
      }
    },
    skip(ms) {
      s.now += ms;
      sim.tick(1 / 30, s.now, 1);
    },
    settle(...ids) {
      for (let i = 0; i < 3000 && ids.some(id => !s.actor(id)?.seated); i++) s.run(1 / 30);
    },
  };
  return s;
}

const inRoom = (layout, actor, id) => {
  const r = layout.roomFor(id);
  return actor.x >= r.x && actor.x < r.x + r.w && actor.y >= r.y && actor.y < r.y + r.h;
};
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const SILENT = { animate: false };

test('a session comes in through the entrance, walks to the area of its tool and sits down at a desk', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas', s: 'Edit a file' });
  assert.deepEqual([s.actor('ann').x, s.actor('ann').y], [s.layout.entrance.x, s.layout.entrance.y]);
  s.run(1);
  assert.deepEqual([s.actor('ann').moving, s.actor('ann').seated], [true, false]);
  s.settle('ann');
  const ann = s.actor('ann');
  const seat = s.layout.roomFor('repo:atlas').seats.find(t => t.x === ann.x && t.y === ann.y);
  assert.equal(seat.kind, 'desk');
  assert.deepEqual([ann.room, ann.dir, ann.status, ann.moving, ann.alpha, ann.scale], ['repo:atlas', 'up', 'working', false, 1, 1]);
});

test('actors walk over free tiles only, at about 5 tiles per second', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas' });
  s.run(1);
  const ann = s.actor('ann');
  let before = { x: ann.x, y: ann.y };
  let distance = 0;
  s.run(2, { each: () => {
    assert.equal(s.layout.solid[Math.round(ann.y) * s.layout.w + Math.round(ann.x)], 0);
    distance += Math.abs(ann.x - before.x) + Math.abs(ann.y - before.y);
    before = { x: ann.x, y: ann.y };
  } });
  assert.ok(distance > 9 && distance < 11, `walked ${distance} tiles in 2 s`);
});

test('fast replay walks faster, but at most 4 times', () => {
  const walked = speed => {
    const s = stage([session('ann')]);
    s.send('tool', 'ann', { p: 'repo:atlas' });
    s.run(0.5, { speed });
    const from = { ...s.actor('ann') };
    s.run(0.5, { speed });
    return Math.abs(s.actor('ann').x - from.x) + Math.abs(s.actor('ann').y - from.y);
  };
  const slow = walked(1);
  assert.ok(walked(60) > slow * 1.8);
  assert.ok(walked(300) <= slow * 4.2);
});

test('another tool in the same area keeps the seat', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas' });
  s.settle('ann');
  const { x, y } = s.actor('ann');
  s.send('tool', 'ann', { p: 'repo:atlas' });
  s.send('say', 'ann', { p: 'repo:atlas', s: 'Looks fine' });
  s.send('tool', 'ann', { p: null });
  s.run(3);
  assert.deepEqual([s.actor('ann').x, s.actor('ann').y, s.actor('ann').seated], [x, y, true]);
});

test('a tool in another area moves the actor there and frees the old seat', () => {
  const crowd = Array.from({ length: 40 }, (_, i) => session(`a${i}`));
  const s = stage([session('ann'), ...crowd]);
  s.send('tool', 'ann', { p: 'service:tickets' }, SILENT);
  const old = { x: s.actor('ann').x, y: s.actor('ann').y };
  s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
  assert.ok(inRoom(s.layout, s.actor('ann'), 'repo:atlas'));
  for (const a of crowd) s.send('tool', a.id, { p: 'service:tickets' }, SILENT);
  assert.ok(crowd.some(a => s.actor(a.id).x === old.x && s.actor(a.id).y === old.y));
});

test('two actors never share a seat: seats first, then stands, then free floor', () => {
  const crowd = Array.from({ length: 30 }, (_, i) => session(`a${i}`));
  const s = stage(crowd);
  const room = s.layout.roomFor('service:tickets');
  for (const a of crowd) s.send('tool', a.id, { p: 'service:tickets' }, SILENT);
  const spots = crowd.map(a => `${s.actor(a.id).x},${s.actor(a.id).y}`);
  assert.equal(new Set(spots).size, crowd.length);
  for (const a of crowd) assert.ok(inRoom(s.layout, s.actor(a.id), 'service:tickets'));
  const seats = new Set(room.seats.map(t => `${t.x},${t.y}`));
  const first = spots.slice(0, room.seats.length);
  assert.ok(first.every(key => seats.has(key)));
  assert.equal(crowd.filter(a => s.actor(a.id).seated).length, room.seats.length);
});

test('a seat stays taken until its owner has stood up', () => {
  const crowd = Array.from({ length: 40 }, (_, i) => session(`a${i}`));
  const s = stage([session('ann'), child('kid', 'ann'), ...crowd]);
  s.send('tool', 'ann', { p: 'service:tickets' }, SILENT);
  s.run(0.1);
  s.send('spawn', 'ann', { o: 'kid' });
  s.send('tool', 'ann', { p: 'repo:atlas' });
  for (const a of crowd) s.send('tool', a.id, { p: 'service:tickets' }, SILENT);
  s.run(0.5);
  const ann = s.actor('ann');
  assert.equal(ann.seated, true);
  assert.ok(crowd.every(a => s.actor(a.id).x !== ann.x || s.actor(a.id).y !== ann.y));
  s.run(40);
  assert.ok(ann.seated && inRoom(s.layout, ann, 'repo:atlas'));
});

test('a place that is not on the map is home', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:nowhere' }, SILENT);
  assert.equal(s.actor('ann').room, 'special:home');
});

test('a spawned child pops up beside its parent, hears its task and then goes to its own area', () => {
  const s = stage([session('ann'), child('kid', 'ann', 'repo:lantern')]);
  s.send('tool', 'ann', { p: 'repo:harbor' });
  s.settle('ann');
  s.send('spawn', 'ann', { o: 'kid', s: 'Read the docs' });
  const kid = s.actor('kid');
  assert.ok(apart(kid, s.actor('ann')) <= 2.3);
  assert.equal(kid.scale, 0);
  assert.equal(s.layout.solid[kid.y * s.layout.w + kid.x], 0);
  s.run(1);
  const [talk] = s.sim.talks;
  assert.deepEqual([talk.from, talk.to, talk.kind, talk.text], ['ann', 'kid', 'spawn', 'Read the docs']);
  assert.ok(talk.progress > 0.2 && talk.progress < 0.5);
  assert.deepEqual([s.actor('ann').status, kid.status, kid.scale], ['talking', 'talking', 0.85]);
  s.settle('kid');
  assert.equal(s.sim.talks.length, 0);
  assert.ok(inRoom(s.layout, kid, 'repo:lantern'));
});

test('a child never pops up behind a wall', () => {
  const parents = Array.from({ length: 12 }, (_, i) => session(`p${i}`));
  const s = stage([...parents, ...parents.flatMap(p => [0, 1, 2, 3, 4].map(i => child(`${p.id}-${i}`, p.id)))]);
  for (const room of s.layout.rooms.filter(r => r.walled)) {
    s.sim.reset();
    for (const p of parents) s.send('tool', p.id, { p: room.id }, SILENT);
    s.run(0.1);
    for (const p of parents) {
      for (const i of [0, 1, 2, 3, 4]) {
        s.send('spawn', p.id, { o: `${p.id}-${i}` });
        const kid = s.actor(`${p.id}-${i}`);
        assert.ok(findPath(s.layout, s.actor(p.id), kid).length <= 10, `${kid.id} is cut off from its parent in ${room.id}`);
      }
    }
  }
});

test('children of one fan-out all stand on different tiles', () => {
  const kids = Array.from({ length: 12 }, (_, i) => child(`k${i}`, 'ann'));
  const s = stage([session('ann'), ...kids]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  for (const k of kids) s.send('spawn', 'ann', { o: k.id });
  assert.equal(new Set(kids.map(k => `${s.actor(k.id).x},${s.actor(k.id).y}`)).size, kids.length);
  assert.equal(s.sim.talks.length, kids.length);
});

function twoColleagues() {
  const s = stage([session('ann'), session('bob'), session('eve')]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  s.send('tool', 'bob', { p: 'repo:harbor' }, SILENT);
  s.run(0.1);
  return s;
}

test('a message makes the sender walk over, both talk for about 3 s, and the sender returns to its seat', () => {
  const s = twoColleagues();
  const seat = { x: s.actor('ann').x, y: s.actor('ann').y };
  s.send('msg', 'ann', { o: 'bob', s: 'The API is ready' });
  let talked = 0;
  let last = 0;
  s.run(30, { each: () => {
    const [talk] = s.sim.talks;
    if (!talk) return;
    talked += 1 / 30;
    assert.ok(talk.progress >= last && talk.progress <= 1);
    last = talk.progress;
    assert.equal(talk.walk, true);
    assert.ok(apart(s.actor('ann'), s.actor('bob')) <= 1.5);
    assert.deepEqual([s.actor('ann').status, s.actor('bob').status], ['talking', 'talking']);
    assert.equal(s.actor('ann').bubble.text, 'The API is ready');
  } });
  assert.ok(talked > 2.5 && talked < 3.5, `talked for ${talked} s`);
  assert.deepEqual([s.actor('ann').x, s.actor('ann').y, s.actor('ann').seated, s.actor('ann').status], [seat.x, seat.y, true, 'working']);
});

test('in fast replay the message flies and nobody leaves the seat', () => {
  const s = twoColleagues();
  const seat = { x: s.actor('ann').x, y: s.actor('ann').y };
  s.run(0.1, { speed: 300 });
  s.send('msg', 'ann', { o: 'bob' });
  s.run(0.1, { speed: 300 });
  assert.equal(s.sim.talks[0].walk, false);
  s.run(2, { speed: 300, each: () => assert.deepEqual([s.actor('ann').x, s.actor('ann').y], [seat.x, seat.y]) });
  assert.equal(s.sim.talks.length, 0);
});

test('a message to somebody more than 45 tiles away flies', () => {
  const s = stage([session('ann'), session('bob')]);
  const from = s.layout.roomFor('special:docker');
  s.send('tool', 'ann', { p: 'special:docker' }, SILENT);
  const far = s.layout.rooms.reduce((a, b) => (Math.abs(b.x - from.x) + Math.abs(b.y - from.y) > Math.abs(a.x - from.x) + Math.abs(a.y - from.y) ? b : a));
  s.send('tool', 'bob', { p: far.id }, SILENT);
  s.run(0.1);
  s.send('msg', 'ann', { o: 'bob' });
  s.run(0.5);
  assert.equal(s.sim.talks[0].walk, false);
});

test('at most 3 talks wait per actor, the oldest is dropped', () => {
  const s = twoColleagues();
  s.run(0.1, { speed: 300 });
  s.send('msg', 'ann', { o: 'bob', s: 'm0' });
  s.run(0.1, { speed: 300 });
  for (let i = 1; i <= 5; i++) s.send('msg', 'ann', { o: 'bob', s: `m${i}` });
  const heard = new Set();
  s.run(20, { speed: 300, each: () => s.sim.talks.forEach(t => heard.add(t.text)) });
  assert.deepEqual([...heard], ['m0', 'm3', 'm4', 'm5']);
});

test('a message to an unknown receiver is a bubble, not a talk', () => {
  const s = twoColleagues();
  s.send('msg', 'ann', { o: null, s: 'Anyone there?' });
  s.run(0.5);
  assert.equal(s.sim.talks.length, 0);
  assert.equal(s.actor('ann').bubble.text, 'Anyone there?');
});

test('a receiver that is not on the map yet appears in its own area', () => {
  const s = stage([session('ann'), session('bob', 'repo:lantern')]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  s.run(0.1);
  s.send('msg', 'ann', { o: 'bob' });
  assert.ok(inRoom(s.layout, s.actor('bob'), 'repo:lantern'));
});

test('a report is told to the parent, then the child walks to the lounge, waits 12 s and fades out', () => {
  const s = stage([session('ann'), child('kid', 'ann', 'repo:harbor')]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  s.send('tool', 'kid', { p: 'repo:harbor' }, SILENT);
  s.run(0.1);
  s.send('report', 'kid', { o: 'ann', s: 'All tests pass' });
  let told = false;
  let waited = 0;
  let faded = false;
  s.run(60, { each: () => {
    const kid = s.actor('kid');
    told ||= s.sim.talks.some(t => t.kind === 'report' && t.from === 'kid' && t.to === 'ann');
    if (!kid) return;
    if (told && !kid.moving && kid.room === 'special:lounge' && inRoom(s.layout, kid, 'special:lounge') && kid.alpha === 1) waited += 1 / 30;
    faded ||= kid.alpha > 0 && kid.alpha < 1;
  } });
  assert.ok(told);
  assert.ok(waited > 11 && waited < 13, `waited ${waited} s`);
  assert.ok(faded);
  assert.equal(s.actor('kid'), undefined);
  assert.ok(s.actor('ann'));
});

test('trailing text after the report does not keep the child, new work does', () => {
  const s = stage([session('ann'), child('kid', 'ann'), child('pip', 'ann')]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  for (const id of ['kid', 'pip']) {
    s.send('tool', id, { p: 'repo:harbor' }, SILENT);
    s.run(0.1);
    s.send('report', id, { o: 'ann' });
    s.send('say', id, { s: 'Done', p: 'repo:harbor' });
    s.send('done', id);
  }
  s.run(12);
  s.send('tool', 'pip', { p: 'repo:atlas' });
  s.run(60);
  assert.equal(s.actor('kid'), undefined);
  assert.ok(inRoom(s.layout, s.actor('pip'), 'repo:atlas'));
  assert.equal(s.actor('pip').alpha, 1);
});

test('a sub-agent that stopped without a report also leaves', () => {
  const s = stage([session('ann'), { ...child('kid', 'ann'), ended: true }]);
  s.send('tool', 'kid', { p: 'repo:harbor' }, SILENT);
  s.run(0.1);
  s.send('done', 'kid');
  s.run(60);
  assert.equal(s.actor('kid'), undefined);
});

test('a finished turn is idle, and after 90 s the session walks to the lounge until the next prompt', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
  s.run(0.1);
  s.send('done', 'ann');
  s.run(1);
  assert.deepEqual([s.actor('ann').status, s.actor('ann').room], ['idle', 'repo:atlas']);
  s.skip(91_000);
  s.run(40);
  assert.ok(inRoom(s.layout, s.actor('ann'), 'special:lounge'));
  assert.equal(s.actor('ann').status, 'idle');
  s.send('prompt', 'ann', { s: 'One more thing' });
  s.run(40);
  assert.ok(inRoom(s.layout, s.actor('ann'), 'repo:atlas'));
  assert.equal(s.actor('ann').status, 'working');
});

test('an actor whose first event is the end of a turn goes to its area', () => {
  const s = stage([session('ann', 'repo:lantern')]);
  s.send('done', 'ann');
  s.settle('ann');
  assert.ok(inRoom(s.layout, s.actor('ann'), 'repo:lantern'));
  assert.equal(s.actor('ann').status, 'idle');
});

test('a tool without a follow-up counts as working for 15 minutes', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
  s.skip(14 * MINUTE);
  assert.equal(s.actor('ann').status, 'working');
  s.skip(1.1 * MINUTE);
  assert.equal(s.actor('ann').status, 'idle');
});

test('after 45 minutes without events an actor leaves through the entrance', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
  s.skip(44 * MINUTE);
  s.skip(1.1 * MINUTE);
  assert.ok(s.actor('ann'));
  let last;
  s.run(40, { each: () => { if (s.actor('ann')) last = { x: s.actor('ann').x, y: s.actor('ann').y }; } });
  assert.equal(s.actor('ann'), undefined);
  assert.deepEqual(last, { x: s.layout.entrance.x, y: s.layout.entrance.y });
});

test('a bubble shows what was said, for a few seconds of real time at any speed', () => {
  for (const speed of [1, 60]) {
    const s = stage([session('ann')]);
    s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
    s.run(0.1, { speed });
    s.send('say', 'ann', { s: 'Looking at the parser' });
    s.run(2, { speed, each: () => {
      assert.deepEqual([s.actor('ann').bubble.text, s.actor('ann').bubble.kind], ['Looking at the parser', 'say']);
      assert.ok(s.actor('ann').bubble.until > s.now);
    } });
    s.run(6, { speed });
    assert.equal(s.actor('ann').bubble, null);
  }
});

test('animate:false puts everyone in the right room at once, without talks', () => {
  const s = stage([session('ann'), session('bob'), child('kid', 'ann')]);
  s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
  s.send('tool', 'bob', { p: 'special:web' }, SILENT);
  s.send('spawn', 'ann', { o: 'kid' }, SILENT);
  s.send('tool', 'kid', { p: 'repo:lantern' }, SILENT);
  s.send('msg', 'bob', { o: 'ann' }, SILENT);
  s.sim.tick(0, s.now, 1);
  for (const [id, place] of [['ann', 'repo:atlas'], ['bob', 'special:web'], ['kid', 'repo:lantern']]) {
    const a = s.actor(id);
    assert.ok(inRoom(s.layout, a, place), id);
    assert.deepEqual([a.seated, a.moving, a.alpha, a.scale], [true, false, 1, id === 'kid' ? 0.85 : 1]);
  }
  assert.equal(s.sim.talks.length, 0);
});

test('the first tick after a silent load drops who left, and seats the idle in the lounge', () => {
  const s = stage([session('ann'), session('bob'), session('eve'), child('kid', 'ann')]);
  s.send('tool', 'eve', { p: 'repo:atlas' }, SILENT);
  s.now += 50 * MINUTE;
  s.send('tool', 'ann', { p: 'repo:atlas' }, SILENT);
  s.send('tool', 'kid', { p: 'repo:atlas' }, SILENT);
  s.send('report', 'kid', { o: 'ann' }, SILENT);
  s.send('tool', 'bob', { p: 'repo:atlas' }, SILENT);
  s.send('done', 'bob', {}, SILENT);
  s.now += 5 * MINUTE;
  s.sim.tick(0, s.now, 1);
  assert.deepEqual([...s.sim.actors.keys()].sort(), ['ann', 'bob']);
  assert.ok(inRoom(s.layout, s.actor('bob'), 'special:lounge'));
  assert.ok(inRoom(s.layout, s.actor('ann'), 'repo:atlas'));
});

for (const [what, minutes] of [['moved to the lounge', 10], ['left', 120]]) {
  test(`after a silent load whoever is active gets a desk, not those who have since ${what}`, () => {
    const early = Array.from({ length: 30 }, (_, i) => session(`a${i}`));
    const s = stage([...early, session('ann')]);
    for (const a of early) {
      s.send('tool', a.id, { p: 'repo:pebble' }, SILENT);
      s.send('done', a.id, {}, SILENT);
    }
    s.now += minutes * MINUTE;
    s.send('tool', 'ann', { p: 'repo:pebble' }, SILENT);
    s.run(0.1);
    const { x, y } = s.actor('ann');
    assert.equal(s.layout.roomFor('repo:pebble').seats.find(t => t.x === x && t.y === y)?.kind, 'desk');
  });
}

test('with animate:false during playback, for reduced motion, talks still show and nobody walks', () => {
  const s = twoColleagues();
  s.send('msg', 'ann', { o: 'bob' }, SILENT);
  s.run(0.5);
  assert.equal(s.sim.talks[0].walk, false);
  s.send('tool', 'ann', { p: 'repo:lantern' }, SILENT);
  s.run(0.1, { each: () => assert.equal(s.actor('ann').moving, false) });
  assert.ok(inRoom(s.layout, s.actor('ann'), 'repo:lantern'));
  s.send('tool', 'eve', { p: 'repo:lantern' }, SILENT);
  s.send('done', 'eve', {}, SILENT);
  s.run(1);
  s.skip(2 * MINUTE);
  s.run(1, { each: () => assert.equal(s.actor('eve').moving, false) });
  assert.ok(inRoom(s.layout, s.actor('eve'), 'special:lounge'));
});

test('a jump in the middle of a walk to somebody does not swallow the message', () => {
  const s = stage([session('ann'), session('bob')]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  s.send('tool', 'bob', { p: 'repo:atlas' }, SILENT);
  s.run(0.1);
  s.send('msg', 'ann', { o: 'bob', s: 'Found it' });
  s.run(0.3);
  assert.equal(s.actor('ann').moving, true);
  s.send('tool', 'ann', { p: 'repo:lantern' }, SILENT);
  s.run(0.3);
  assert.deepEqual(s.sim.talks.map(t => [t.from, t.to, t.text]), [['ann', 'bob', 'Found it']]);
});

test('a flying message does not stop somebody who is walking', () => {
  const s = stage([session('ann'), session('bob')]);
  s.send('tool', 'bob', { p: 'repo:harbor' }, SILENT);
  s.run(0.1, { speed: 300 });
  s.send('tool', 'ann', { p: 'repo:atlas' });
  s.run(0.1, { speed: 300 });
  s.send('msg', 'ann', { o: 'bob' });
  s.run(0.3, { speed: 300, each: () => assert.equal(s.actor('ann').moving, true) });
  assert.equal(s.sim.talks.length, 1);
});

test('a new layout in the middle of a talk turns it into a flying message', () => {
  const s = twoColleagues();
  s.send('msg', 'ann', { o: 'bob' });
  for (let i = 0; i < 900 && !s.sim.talks.length; i++) s.run(1 / 30);
  assert.equal(s.sim.talks[0].walk, true);
  s.sim.setLayout(buildLayout(town(20)));
  assert.equal(s.sim.talks[0].walk, false);
  s.run(5);
  assert.equal(s.sim.talks.length, 0);
  assert.ok(s.actor('ann').seated);
});

test('a new layout keeps everyone in their area on a valid tile', () => {
  const places = town(8);
  const crowd = Array.from({ length: 20 }, (_, i) => session(`a${i}`));
  const s = stage(crowd, { places });
  crowd.forEach((a, i) => s.send('tool', a.id, { p: places[i % places.length].id }));
  s.run(2);
  const next = buildLayout(town(20));
  s.sim.setLayout(next);
  const spots = new Set();
  crowd.forEach((a, i) => {
    const actor = s.actor(a.id);
    assert.ok(inRoom(next, actor, places[i % places.length].id));
    assert.equal(next.solid[actor.y * next.w + actor.x], 0);
    spots.add(`${actor.x},${actor.y}`);
  });
  assert.equal(spots.size, crowd.length);
});

test('reset empties the same map and list that the caller holds', () => {
  const s = twoColleagues();
  const { actors, talks } = s.sim;
  s.send('msg', 'ann', { o: 'bob' });
  s.run(5);
  s.sim.reset();
  assert.equal(s.sim.actors, actors);
  assert.equal(s.sim.talks, talks);
  assert.deepEqual([actors.size, talks.length], [0, 0]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  assert.equal(actors.size, 1);
});

test('events of agents nobody knows are ignored', () => {
  const s = stage([session('ann')]);
  s.send('tool', 'ghost', { p: 'repo:atlas' });
  s.send('spawn', 'ann', { o: 'ghost' });
  s.send('msg', 'ann', { o: 'ghost' });
  s.run(1);
  assert.deepEqual([...s.sim.actors.keys()], ['ann']);
  assert.equal(s.sim.talks.length, 0);
});

test('every talk has both of its actors on the map', () => {
  const kids = Array.from({ length: 10 }, (_, i) => child(`k${i}`, 'ann', ['repo:atlas', 'repo:lantern'][i % 2]));
  const s = stage([session('ann'), ...kids]);
  s.send('tool', 'ann', { p: 'repo:harbor' });
  for (let round = 0; round < 6; round++) {
    for (const k of kids) {
      s.send(round ? 'tool' : 'spawn', round ? k.id : 'ann', round ? { p: k.place } : { o: k.id });
      if (round > 1) s.send('report', k.id, { o: 'ann' });
      s.run(1.5, { speed: 300, each: () => s.sim.talks.forEach(t => assert.ok(s.actor(t.from) && s.actor(t.to))) });
    }
  }
});

test('200 walking actors take under 4 ms per tick', () => {
  const places = town(24);
  const crowd = Array.from({ length: 200 }, (_, i) => session(`a${i}`));
  const s = stage(crowd, { places });
  crowd.forEach((a, i) => s.send('tool', a.id, { p: places[i % places.length].id }, SILENT));
  s.run(0.1);
  const samples = [];
  for (let round = 1; round <= 4; round++) {
    crowd.forEach((a, i) => s.send('tool', a.id, { p: places[(i + round * 7) % places.length].id }));
    for (let i = 0; i < 60; i++) {
      s.now += 16;
      const t = performance.now();
      s.sim.tick(0.016, s.now, 1);
      samples.push(performance.now() - t);
    }
  }
  assert.ok(crowd.some(a => s.actor(a.id).moving));
  samples.sort((a, b) => a - b);
  const median = samples[samples.length >> 1];
  assert.ok(median < 4, `median tick took ${median.toFixed(2)} ms`);
});

test('a file that is passed on flies between two people who are here, and brings nobody back', () => {
  const s = stage([session('ann'), child('kid', 'ann'), child('pip', 'ann')]);
  for (const id of ['ann', 'kid']) s.send('tool', id, { p: 'repo:harbor' }, SILENT);
  s.run(0.1);
  s.send('file', 'kid', { o: 'ann', s: 'plan.md' });
  assert.deepEqual(s.sim.talks.map(t => [t.kind, t.from, t.to, t.walk]), [['file', 'kid', 'ann', false]]);
  s.run(10);
  s.send('file', 'pip', { o: 'ann', s: 'plan.md' });
  assert.equal(s.actor('pip'), undefined);
  assert.equal(s.sim.talks.length, 0);
});

test('a file whose writer has left is shown at the desk of its reader, over the step that reads it', () => {
  const s = stage([session('ann'), child('kid', 'ann'), child('pip', 'ann')]);
  s.send('tool', 'ann', { p: 'repo:harbor' }, SILENT);
  s.run(0.1);
  s.send('file', 'pip', { o: 'ann', s: 'plan.md' });
  s.send('tool', 'ann', { p: 'repo:harbor', s: 'Read plan.md' });
  assert.deepEqual([s.actor('ann').bubble.kind, s.actor('ann').bubble.text], ['file', 'plan.md']);
  s.run(10);
  assert.equal(s.actor('ann').bubble, null);
  s.send('file', 'ann', { o: 'kid', s: 'plan.md' });
  assert.deepEqual([s.actor('kid'), s.actor('ann').bubble], [undefined, null]);
});
