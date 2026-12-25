// Turns events into people that walk, sit and talk. World time comes in through event.t and tick(), never from a
// real clock. x and y are tile positions: an actor at x 3, y 4 stands on tile (3, 4).

import { findPath } from './path.js';

const WALK_SPEED = 5;               // tiles per real second
const STEPS_PER_TILE = 2;
const CHILD_SCALE = 0.85;
const POP_S = 0.35;
const FADE_IN_S = 0.4;
const FADE_OUT_S = 1;
const TALK_S = 3;
const TALK_REACH = 45;              // longest walk to a talk, in tiles
const TALK_WALK_SPEED = 60;         // above this replay speed nobody walks to a talk
const TALK_QUEUE = 3;
const FAREWELL_S = 12;
const WORK_MS = 15 * 60_000;
const LOUNGE_MS = 90_000;
const GONE_MS = 45 * 60_000;
const TOOL_BUBBLE_SPEED = 10;       // above this replay speed tool bubbles would only flicker
const PATHS_PER_TICK = 12;
const BUBBLE_S = { prompt: 6, say: 5, tool: 2.5, msg: 4, file: 5 };
const BUBBLE_TAIL_S = 0.3;
const LOUNGE = 'special:lounge';


function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Movement gets up to 4 times faster in fast replay.
const paceAt = speed => Math.min(4, 1 + 1.25 * Math.log10(Math.max(1, speed)));

function facing(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

export function createSim({ layout: firstLayout, getAgent }) {
  const actors = new Map();
  const talks = [];
  const minds = new Map();          // what an actor intends to do, by agent id
  const taken = new Map();          // tile index -> agent id
  let layout = firstLayout;
  let now = null;                   // null until the first tick, so a silent load can be told from playback
  let speed = 1;
  let pathBudget = 0;

  const tileOf = p => Math.round(p.y) * layout.w + Math.round(p.x);
  const inside = (x, y) => x >= 0 && y >= 0 && x < layout.w && y < layout.h;
  const at = (a, p) => a.x === p.x && a.y === p.y;

  // ------------------------------------------------------------ places to stand and sit

  function reserve(roomId, id) {
    const room = layout.roomFor(roomId);
    const start = hash(id);
    const pick = spots => {
      for (let i = 0; i < spots.length; i++) {
        const s = spots[(start + i) % spots.length];
        if (!taken.has(tileOf(s))) return s;
      }
      return null;
    };
    const seat = pick(room.seats.filter(s => s.kind === 'desk')) ?? pick(room.seats.filter(s => s.kind !== 'desk'));
    const spot = seat ?? pick(room.stands) ?? pick(floorOf(room)) ?? room.stands[start % room.stands.length];
    if (!taken.has(tileOf(spot))) taken.set(tileOf(spot), id);
    return { x: spot.x, y: spot.y, dir: seat ? seat.dir : 'down', seated: Boolean(seat), room: room.id };
  }

  function floorOf(room) {
    const tiles = [];
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) if (!layout.solid[y * layout.w + x]) tiles.push({ x, y });
    }
    return tiles;
  }

  function release(id, spot) {
    if (spot && taken.get(tileOf(spot)) === id) taken.delete(tileOf(spot));
  }

  // Free tiles that can be walked to from `center` within `reach`, nearest first, chairs last.
  function freeTiles(center, reach) {
    const cx = Math.round(center.x);
    const cy = Math.round(center.y);
    const occupied = new Set([...actors.values()].filter(a => Math.abs(a.x - cx) <= reach + 1 && Math.abs(a.y - cy) <= reach + 1).map(tileOf));
    const seen = new Set([cy * layout.w + cx]);
    const tiles = [{ x: cx, y: cy }];
    for (const { x, y } of tiles) {
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y + 1], [x, y - 1]]) {
        const i = ny * layout.w + nx;
        if (!inside(nx, ny) || Math.abs(nx - cx) > reach || Math.abs(ny - cy) > reach || seen.has(i) || layout.solid[i]) continue;
        seen.add(i);
        tiles.push({ x: nx, y: ny });
      }
    }
    const free = tiles.filter(p => !taken.has(tileOf(p)) && !occupied.has(tileOf(p)));
    const isChair = p => layout.slow?.[tileOf(p)] === 1;
    return [...free.filter(p => !isChair(p)), ...free.filter(isChair)];
  }

  // ------------------------------------------------------------ actors

  function enter(id, t, spotNear, silent) {
    const agent = getAgent(id);
    if (!agent) return null;
    const start = spotNear ?? layout.entrance;
    const isChild = agent.kind === 'subagent';
    const scale = isChild ? CHILD_SCALE : 1;
    const pops = isChild && !silent;
    const actor = {
      id, get agent() { return getAgent(id) ?? agent; },
      x: start.x, y: start.y, dir: 'down', moving: false, step: 0, seated: false, room: null,
      status: 'working', bubble: null, alpha: silent || pops ? 1 : 0, scale: pops ? 0 : scale,
    };
    actors.set(id, actor);
    minds.set(id, {
      id, scale, place: null, work: null, spot: null, leftSpot: null, path: null, leg: 0, walked: 0, jump: silent, unsettled: silent && now === null,
      queue: [], errand: null, flying: null, held: 0, talking: 0,
      lastT: t, idle: false, idleT: 0, reported: false, finished: false, finishedT: 0, leaving: false, waited: 0, fading: false,
      bubbleLeft: 0, bubbleT: null,
    });
    return actor;
  }

  function send(mind, placeId) {
    const actor = actors.get(mind.id);
    mind.place = placeId;
    const roomId = layout.roomFor(placeId).id;
    if (mind.spot?.room !== roomId) {
      const back = mind.leftSpot?.room === roomId ? mind.leftSpot : null;
      if (back) mind.leftSpot = null;
      giveUpSpot(actor, mind);
      mind.spot = back ?? reserve(roomId, mind.id);
      if (!mind.errand) mind.path = null;
    }
    actor.room = roomId;
    if (mind.jump) place(actor, mind);
  }

  // Whoever is still on the tile, talking for example, keeps it until the first step away.
  function giveUpSpot(actor, mind) {
    if (mind.spot && !mind.leftSpot && at(actor, mind.spot)) mind.leftSpot = mind.spot;
    else release(mind.id, mind.spot);
    mind.spot = null;
  }

  function standUp(actor, mind) {
    actor.seated = false;
    release(mind.id, mind.leftSpot);
    mind.leftSpot = null;
  }

  function place(actor, mind) {
    postponeErrand(mind);
    standUp(actor, mind);
    Object.assign(actor, { x: mind.spot.x, y: mind.spot.y, dir: mind.spot.dir, seated: mind.spot.seated, moving: false });
    mind.path = null;
  }

  function remove(id) {
    const mind = minds.get(id);
    release(id, mind.spot);
    release(id, mind.leftSpot);
    if (mind.errand) release(id, mind.errand.tile);
    for (const running of live.filter(r => r.talk.from === id || r.talk.to === id)) endTalk(running);
    minds.delete(id);
    actors.delete(id);
  }

  function wake(mind, t) {
    mind.lastT = t;
    mind.idle = false;
    mind.leaving = false;
    mind.finished = false;
    mind.fading = false;
    mind.waited = 0;
  }

  function finish(mind, t) {
    mind.finished = true;
    mind.finishedT = t;
    mind.waited = 0;
    mind.idle = true;
    mind.idleT = t;
    send(mind, LOUNGE);
  }

  function leave(mind) {
    mind.leaving = true;
    giveUpSpot(actors.get(mind.id), mind);
    mind.spot = { ...layout.entrance, dir: 'down', seated: false, room: null };
    mind.path = null;
  }

  function say(mind, text, kind, seconds, t = null) {
    // The step that reads a file comes with the news that it was passed on, and says less.
    if (!text || (kind === 'tool' && actors.get(mind.id).bubble?.kind === 'file')) return;
    actors.get(mind.id).bubble = { text, kind, until: (t ?? now ?? 0) + seconds * 1000 * speed };
    mind.bubbleLeft = seconds;
    mind.bubbleT = t;
  }

  // ------------------------------------------------------------ talks

  const live = [];                  // running talks: { talk, seconds, holds }

  function startTalk({ id, from, to, kind, text }, { walk, holds = [] }) {
    const seconds = speed > TALK_WALK_SPEED ? TALK_S / 2 : TALK_S;
    const talk = { id, from, to, kind, text, progress: 0, walk };
    talks.push(talk);
    live.push({ talk, seconds, holds });
    for (const id of [from, to]) minds.get(id).talking++;
    for (const id of holds) minds.get(id).held++;
    say(minds.get(from), text, kind, seconds + BUBBLE_TAIL_S);
    return talk;
  }

  function endTalk(running) {
    talks.splice(talks.indexOf(running.talk), 1);
    live.splice(live.indexOf(running), 1);
    for (const id of [running.talk.from, running.talk.to]) minds.get(id).talking--;
    for (const id of running.holds) minds.get(id).held--;
    const mind = minds.get(running.talk.from);
    if (mind.flying === running.talk) mind.flying = null;
    if (mind.errand?.talk === running.talk) {
      release(mind.id, mind.errand.tile);
      mind.errand = null;
      mind.path = null;
    }
  }

  // The way to the receiver was cut short, so the message is told later instead of being lost.
  function postponeErrand(mind) {
    if (!mind.errand || mind.errand.talk) return;
    release(mind.id, mind.errand.tile);
    mind.queue.unshift(mind.errand.item);
    mind.errand = null;
  }

  function queueTalk(mind, item) {
    mind.queue.push(item);
    if (mind.queue.length > TALK_QUEUE) mind.queue.shift();
  }

  function beginErrand(actor, mind) {
    pathBudget--;
    const item = mind.queue.shift();
    const receiver = actors.get(item.to);
    if (!receiver) return;
    if (!mind.jump && speed <= TALK_WALK_SPEED && !minds.get(item.to).leaving) {
      const other = minds.get(item.to);
      const meet = other.path ? other.path.at(-1) : receiver;
      const tiles = freeTiles(meet, 1).sort((a, b) => distance(actor, a) - distance(actor, b));
      const path = tiles.length ? findPath(layout, actor, tiles[0]) : null;
      if (path && path.length - 1 <= TALK_REACH) {
        taken.set(tileOf(tiles[0]), mind.id);
        mind.errand = { item, tile: tiles[0], talk: null };
        mind.path = path;
        mind.leg = 0;
        return;
      }
    }
    mind.flying = startTalk(item, { walk: false });
  }

  const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  function meet(actor, mind) {
    const { item } = mind.errand;
    const receiver = actors.get(item.to);
    if (!receiver) {
      release(mind.id, mind.errand.tile);
      mind.errand = null;
      return;
    }
    const together = Math.max(Math.abs(actor.x - receiver.x), Math.abs(actor.y - receiver.y)) <= 1.5;
    if (together) {
      actor.dir = facing(actor, receiver);
      if (!receiver.seated) receiver.dir = facing(receiver, actor);
    }
    mind.errand.talk = startTalk(item, { walk: together, holds: together ? [item.to] : [] });
  }

  // ------------------------------------------------------------ events

  function apply(event, { animate = true } = {}) {
    const { a: id, k: kind, t } = event;
    if (!getAgent(id)) return;
    if (kind === 'file') return passFile(event, animate);
    const silent = !animate;
    const actor = actors.get(id) ?? arrive(id, t, silent);
    const mind = minds.get(id);
    mind.jump = silent;
    if (silent && now === null) mind.unsettled = true;
    mind.lastT = Math.max(mind.lastT, t);

    if (kind === 'done') return turnEnded(mind, t);
    if (kind === 'spawn') spawn(event, actor, silent);
    if (kind === 'msg' || kind === 'report') tell(event, mind, silent);
    if (kind === 'report') {
      mind.reported = true;
      if (actor.agent.kind === 'subagent') return retire(mind, t);
    }
    // Text after the report is the tail of the finished turn. Only new work brings a child back from the lounge.
    if (kind !== 'say' || !mind.finished) {
      wake(mind, t);
      if (event.p || !mind.spot) send(mind, event.p ?? actor.agent.place);
      else if (mind.spot.room !== actor.room || actor.room === LOUNGE) backToWork(mind, actor);
      if (event.p) mind.work = event.p;
    }
    if (kind === 'prompt' || kind === 'say' || (kind === 'tool' && speed <= TOOL_BUBBLE_SPEED)) say(mind, event.s, kind, BUBBLE_S[kind], silent ? t : null);
    showStatus(actor, mind);
  }

  // A file is read long after it was written, so its writer is often gone. Then only the reader shows it.
  function passFile({ id, a: from, o: to, s: text }, animate) {
    if (!animate || now === null || !actors.has(to)) return;
    if (!actors.has(from)) return say(minds.get(to), text, 'file', BUBBLE_S.file);
    startTalk({ id, from, to, kind: 'file', text }, { walk: false });
  }

  // Sessions come in through the entrance. A child appears next to its parent.
  function arrive(id, t, silent) {
    const agent = getAgent(id);
    const parent = agent.kind === 'subagent' ? actors.get(agent.parentId) : null;
    return enter(id, t, parent && !silent ? freeTiles(parent, 3)[0] : null, silent);
  }

  function backToWork(mind, actor) {
    send(mind, mind.work ?? actor.agent.place);
  }

  function turnEnded(mind, t) {
    const actor = actors.get(mind.id);
    const { kind, ended, last } = actor.agent;
    if (!mind.idle) {
      mind.idle = true;
      mind.idleT = t;
    }
    if (!mind.spot) send(mind, actor.agent.place);
    if (kind === 'subagent' && !mind.finished && (mind.reported || (ended && t >= last))) retire(mind, t);
    showStatus(actor, mind);
  }

  const retired = [];               // children that finished during a silent load, oldest first

  function retire(mind, t) {
    finish(mind, t);
    showStatus(actors.get(mind.id), mind);
    if (now !== null) return;
    // A silent load can pass hundreds of finished children. They must not fill the lounge.
    retired.push({ id: mind.id, t });
    while (retired.length && retired[0].t < t - FAREWELL_S * 1000) {
      const { id, t: finishedT } = retired.shift();
      const old = minds.get(id);
      if (old?.finished && old.finishedT === finishedT) remove(id);
    }
  }

  function spawn(event, parent, silent) {
    const { o: childId, t } = event;
    if (!childId || !getAgent(childId)) return;
    const known = actors.has(childId);
    const child = actors.get(childId) ?? enter(childId, t, silent ? null : freeTiles(parent, 3)[0] ?? parent, silent);
    const mind = minds.get(childId);
    mind.jump = silent;
    if (!known || mind.finished) {
      wake(mind, t);
      send(mind, child.agent.place);
    }
    if (silent && now === null) return;
    const near = Math.max(Math.abs(child.x - parent.x), Math.abs(child.y - parent.y)) <= 3;
    startTalk({ id: event.id, from: event.a, to: childId, kind: 'spawn', text: event.s }, { walk: near, holds: near ? [event.a, childId] : [] });
    if (near && !parent.seated) parent.dir = facing(parent, child);
    if (near) child.dir = facing(child, parent);
    showStatus(child, mind);
  }

  function tell(event, mind, silent) {
    const { o: receiverId, t } = event;
    if (!receiverId || !getAgent(receiverId)) {
      if (event.k === 'msg') say(mind, event.s, 'msg', BUBBLE_S.msg, silent ? t : null);
      return;
    }
    if (!actors.has(receiverId)) {
      const receiver = enter(receiverId, t, null, true);
      const other = minds.get(receiverId);
      send(other, receiver.agent.place);
      other.jump = silent;
      if (!silent) receiver.alpha = 0;
    }
    minds.get(receiverId).lastT = t;
    if (silent && now === null) return;
    queueTalk(mind, { id: event.id, from: event.a, to: receiverId, kind: event.k, text: event.s });
  }

  // ------------------------------------------------------------ time

  function tick(dt, nowMs, replaySpeed = 1) {
    const first = now === null;
    now = nowMs;
    speed = replaySpeed;
    if (first) settleAll();
    pathBudget = PATHS_PER_TICK;
    const pace = paceAt(speed);
    for (const running of [...live]) {
      running.talk.progress = Math.min(1, running.talk.progress + dt / running.seconds);
      if (running.talk.progress >= 1) endTalk(running);
    }
    for (const mind of [...minds.values()]) {
      const actor = actors.get(mind.id);
      watchTheClock(mind, actor);
      act(actor, mind, dt, pace);
      if (fade(actor, mind, dt)) continue;
      if (actor.scale < mind.scale) actor.scale = Math.min(mind.scale, actor.scale + mind.scale * dt / POP_S);
      ageBubble(actor, mind, dt);
      showStatus(actor, mind);
    }
  }

  // After a silent load: what would have happened by now has happened, without anybody walking. Seats are handed out
  // again at the end, because people who are gone by now held them during the load.
  function settleAll() {
    const loaded = [...minds.values()].filter(mind => mind.unsettled);
    loaded.forEach(settle);
    const present = loaded.filter(mind => minds.has(mind.id));
    for (const mind of present) release(mind.id, mind.spot);
    for (const mind of present) {
      mind.spot = reserve(mind.place, mind.id);
      place(actors.get(mind.id), mind);
    }
  }

  function settle(mind) {
    mind.unsettled = false;
    const gone = mind.finished ? now - mind.finishedT > FAREWELL_S * 1000 : now - mind.lastT > GONE_MS;
    if (gone) return remove(mind.id);
    mind.jump = true;
    watchTheClock(mind, actors.get(mind.id));
    mind.jump = false;
    if (mind.bubbleT !== null) mind.bubbleLeft -= (now - mind.bubbleT) / 1000 / speed;
  }

  function watchTheClock(mind, actor) {
    if (mind.finished || mind.leaving) return;
    const quiet = now - mind.lastT;
    if (!mind.idle && quiet > WORK_MS) {
      mind.idle = true;
      mind.idleT = mind.lastT + WORK_MS;
    }
    if (quiet > GONE_MS) leave(mind);
    else if (mind.idle && now - mind.idleT > LOUNGE_MS && actor.agent.kind === 'session' && actor.room !== LOUNGE) send(mind, LOUNGE);
  }

  function act(actor, mind, dt, pace) {
    actor.moving = false;
    if (mind.held) return;
    if (!mind.errand && !mind.flying && mind.queue.length && actor.scale === mind.scale && pathBudget) beginErrand(actor, mind);
    if (mind.errand?.talk) return;
    if (mind.path) return walk(actor, mind, dt * WALK_SPEED * pace);
    if (!mind.spot) return;
    if (at(actor, mind.spot)) return rest(actor, mind, dt * pace);
    if (mind.jump) return place(actor, mind);
    if (!pathBudget) return;
    pathBudget--;
    mind.path = findPath(layout, actor, mind.spot);
    mind.leg = 0;
    if (!mind.path) place(actor, mind);
  }

  function walk(actor, mind, reach) {
    const { path } = mind;
    let left = reach;
    standUp(actor, mind);
    while (mind.leg < path.length) {
      const to = path[mind.leg];
      const gap = distance(actor, to);
      if (gap > 0) actor.dir = facing(actor, to);
      if (gap > left) {
        // The first leg can start between two tiles, so one axis is finished before the other.
        const alongX = Math.min(Math.abs(to.x - actor.x), left);
        actor.x += Math.sign(to.x - actor.x) * alongX;
        actor.y += Math.sign(to.y - actor.y) * (left - alongX);
        left = 0;
        break;
      }
      left -= gap;
      actor.x = to.x;
      actor.y = to.y;
      mind.leg++;
    }
    mind.walked += reach - left;
    actor.step = Math.floor(mind.walked * STEPS_PER_TILE) % 4;
    actor.moving = mind.leg < path.length;
    if (actor.moving) return;
    mind.path = null;
    if (mind.errand) meet(actor, mind);
    else if (at(actor, mind.spot)) rest(actor, mind, 0);
  }

  function rest(actor, mind, seconds) {
    actor.dir = mind.spot.dir;
    actor.seated = mind.spot.seated;
    if (mind.leaving) mind.fading = true;
    if (!mind.finished) return;
    mind.waited += seconds;
    if (mind.waited >= FAREWELL_S) mind.fading = true;
  }

  function fade(actor, mind, dt) {
    if (!mind.fading) {
      if (actor.alpha < 1) actor.alpha = Math.min(1, actor.alpha + dt / FADE_IN_S);
      return false;
    }
    actor.alpha = Math.max(0, actor.alpha - dt / FADE_OUT_S);
    if (actor.alpha > 0 || mind.talking) return false;
    remove(mind.id);
    return true;
  }

  function ageBubble(actor, mind, dt) {
    if (!actor.bubble) return;
    mind.bubbleLeft -= dt;
    if (mind.bubbleLeft <= 0) actor.bubble = null;
    else actor.bubble.until = now + mind.bubbleLeft * 1000 * speed;
  }

  function showStatus(actor, mind) {
    actor.status = mind.talking ? 'talking' : mind.idle ? 'idle' : 'working';
  }

  // ------------------------------------------------------------ new map, new start

  function setLayout(next) {
    layout = next;
    taken.clear();
    for (const talk of talks) talk.walk = false;
    for (const [id, mind] of minds) {
      const actor = actors.get(id);
      if (mind.errand) mind.errand.tile = null;
      mind.path = null;
      mind.spot = null;
      mind.leftSpot = null;
      if (mind.leaving) leave(mind);
      else {
        mind.spot = reserve(mind.place, id);
        actor.room = mind.spot.room;
      }
      place(actor, mind);
    }
  }

  function reset() {
    actors.clear();
    minds.clear();
    taken.clear();
    talks.length = 0;
    live.length = 0;
    retired.length = 0;
    now = null;
    speed = 1;
  }

  return { actors, talks, apply, tick, setLayout, reset };
}
