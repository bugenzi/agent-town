// Chooses what the camera should show, like a live TV director. Pure: it reads the sim and returns shots.

const KIND_SCORE = { msg: 4, report: 3, spawn: 2 };
const REPEAT_PENALTY = 5;
const MEMORY = 6;

const pairKey = talk => [talk.from, talk.to].sort().join('|');
const visible = actor => actor && actor.alpha > 0.2;

export function createDirector({ minShotMs = 5000, maxShotMs = 12000 } = {}) {
  let current = null;
  let since = 0;
  let recentPairs = [];
  let visited = [];

  const score = (talk, actors) => {
    const from = actors.get(talk.from).agent;
    const to = actors.get(talk.to).agent;
    const betweenSessions = from.kind === 'session' && to.kind === 'session';
    const seen = recentPairs.includes(pairKey(talk)) ? REPEAT_PENALTY : 0;
    return (KIND_SCORE[talk.kind] || 0) + (betweenSessions ? 3 : 0) + Math.min(1, talk.text.length / 200) - seen;
  };

  const frameTalk = (talk, { actors }) => {
    const a = actors.get(talk.from);
    const b = actors.get(talk.to);
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    return {
      kind: 'talk', talkId: talk.id, ids: [talk.from, talk.to],
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      zoom: Math.max(0.6, Math.min(2.2, 22 / Math.max(10, distance))),
      caption: { from: talk.from, to: talk.to, kind: talk.kind, text: talk.text },
    };
  };
  const frameAgent = (id, { actors }) => {
    const a = actors.get(id);
    return { kind: 'agent', talkId: null, ids: [id], x: a.x, y: a.y, zoom: 1.6, caption: null };
  };
  const frameWide = ({ w, h }) => ({ kind: 'wide', talkId: null, ids: [], x: w / 2, y: h / 2, zoom: null, caption: null });

  const stillValid = world => {
    if (!current) return false;
    if (current.kind === 'talk') return world.talks.some(t => t.id === current.talkId) && current.ids.every(id => visible(world.actors.get(id)));
    if (current.kind === 'agent') return visible(world.actors.get(current.ids[0]));
    return true;
  };
  const reframe = world => {
    if (current.kind === 'talk') {
      const talk = world.talks.find(t => t.id === current.talkId);
      if (talk) return frameTalk(talk, world);
    }
    if (current.kind === 'agent' && world.actors.has(current.ids[0])) return frameAgent(current.ids[0], world);
    return current;
  };

  const choose = world => {
    const talks = world.talks.filter(t => visible(world.actors.get(t.from)) && visible(world.actors.get(t.to)));
    if (talks.length) {
      const best = talks.reduce((a, b) => (score(b, world.actors) > score(a, world.actors) ? b : a));
      recentPairs = [pairKey(best), ...recentPairs].slice(0, MEMORY);
      return frameTalk(best, world);
    }
    const next = [...world.actors.values()].find(a => a.status === 'working' && visible(a) && !visited.includes(a.id));
    if (next) {
      visited.push(next.id);
      return frameAgent(next.id, world);
    }
    visited = [];
    return frameWide(world);
  };

  return {
    // world: { actors, talks, w, h }. Returns the shot for this frame.
    update(nowMs, world) {
      const age = nowMs - since;
      const someoneTalks = world.talks.some(t => t.id !== current?.talkId);
      const due = !stillValid(world) ? age >= (current?.kind === 'talk' ? Math.min(minShotMs, 2500) : 0)
        : age >= maxShotMs || (age >= minShotMs && someoneTalks);
      if (!current || due) {
        current = choose(world);
        since = nowMs;
      } else {
        current = reframe(world);
      }
      return current;
    },
    reset() { current = null; since = 0; recentPairs = []; visited = []; },
  };
}
