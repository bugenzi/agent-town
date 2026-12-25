const mean = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0);
const median = list => {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};
const bump = (map, key, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n);

// `events` are those of the asked range, ascending. An agent is in the range when its lifetime overlaps it.
export function buildInsights({ events, agents, placeName, from = -Infinity, to = Infinity }) {
  const count = { spawn: 0, msg: 0, report: 0 };
  const pairs = new Map();
  const prompts = [];
  const reportSizes = [];
  const hours = new Array(24).fill(0);
  const children = new Map();
  const siblingTalk = new Set();
  const peerPairs = new Set();
  const chat = new Map();
  const talked = new Map();
  const sent = new Map();
  const received = new Map();
  const visited = new Map();
  const places = new Map();
  const reported = new Set();
  const handoffs = { n: 0, siblings: 0, down: 0, up: 0 };
  let direct = 0;
  let peerMessages = 0;

  const typeOf = a => (a.kind === 'session' ? 'session' : a.type ?? 'unknown');
  for (const e of events) {
    const a = agents.get(e.a);
    const o = e.o ? agents.get(e.o) : null;
    hours[new Date(e.t).getHours()]++;
    if (e.k === 'tool' && e.p) {
      bump(places, e.p);
      (visited.get(e.a) ?? visited.set(e.a, new Set()).get(e.a)).add(e.p);
    }
    if (e.k === 'file' && a && o) {
      handoffs.n++;
      handoffs[o.parentId === a.id || a.kind === 'session' ? 'down' : a.parentId === o.id || o.kind === 'session' ? 'up' : 'siblings']++;
    }
    if (!(e.k in count)) continue;
    count[e.k]++;
    if (e.k === 'spawn') prompts.push(e.n);
    if (e.k === 'report') { reportSizes.push(e.n); reported.add(e.a); }
    if (e.k === 'msg') { bump(sent, e.a); if (e.o) bump(received, e.o); }
    if (e.k === 'report') { bump(sent, e.a); if (e.o) bump(received, e.o); }
    if (!a || !o) continue;
    bump(pairs, `${typeOf(a)}\n${typeOf(o)}\n${e.k}`);
    if (e.k === 'spawn') (children.get(e.a) ?? children.set(e.a, []).get(e.a)).push(e.o);
    const key = e.a < e.o ? `${e.a}\n${e.o}` : `${e.o}\n${e.a}`;
    bump(chat, key);
    if (!talked.has(key)) talked.set(key, [e.a, e.o]);
    if (e.k !== 'msg') continue;
    if (a.kind === 'subagent' && o.kind === 'subagent') { direct++; siblingTalk.add(key); }
    if (a.kind === 'session' && o.kind === 'session') { peerMessages++; peerPairs.add(key); }
  }

  const viaParent = [...children.values()].filter(list => list.length >= 2 &&
    !list.some((x, i) => list.slice(i + 1).some(y => siblingTalk.has(x < y ? `${x}\n${y}` : `${y}\n${x}`)))).length;

  const inRange = [...agents.values()].filter(a => a.last >= from && a.start <= to);
  const subs = inRange.filter(a => a.kind === 'subagent');
  const byRoot = new Map();
  for (const a of subs) {
    const list = byRoot.get(a.rootId) ?? byRoot.set(a.rootId, []).get(a.rootId);
    list.push([Math.max(a.start, from), 1], [Math.min(a.last, to), -1]);
  }
  const parallel = { max: 0, at: 0, rootId: null, rootName: null };
  for (const [rootId, list] of byRoot) {
    list.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
    let alive = 0;
    for (const [t, step] of list) {
      alive += step;
      if (alive > parallel.max) Object.assign(parallel, { max: alive, at: t, rootId, rootName: agents.get(rootId)?.name ?? null });
    }
  }

  const depth = {};
  for (const a of subs) depth[a.depth] = (depth[a.depth] ?? 0) + 1;
  const ended = subs.filter(a => a.ended);
  const name = id => agents.get(id)?.name ?? null;
  const talkers = new Map();
  for (const id of new Set([...sent.keys(), ...received.keys()])) if (agents.has(id)) talkers.set(id, (sent.get(id) ?? 0) + (received.get(id) ?? 0));
  const longest = top(chat, 1)[0];

  return {
    totals: {
      sessions: inRange.length - subs.length, subagents: subs.length, events: events.length,
      spawns: count.spawn, messages: count.msg, reports: count.report,
      tokensOut: inRange.reduce((sum, a) => sum + a.tokensOut, 0),
    },
    typePairs: top(pairs, 40).map(([key, n]) => { const [a, b, k] = key.split('\n'); return { from: a, to: b, k, n }; }),
    size: { promptAvg: mean(prompts), promptMedian: median(prompts), reportAvg: mean(reportSizes), reportMedian: median(reportSizes) },
    siblings: { direct, viaParent },
    handoffs,
    peers: { messages: peerMessages, pairs: peerPairs.size },
    parallel,
    depth,
    silent: { n: ended.filter(a => !reported.has(a.id)).length, of: ended.length },
    hours,
    chattiest: top(talkers, 8).map(([id]) => ({ id, name: name(id), sent: sent.get(id) ?? 0, received: received.get(id) ?? 0 })),
    wanderers: top(new Map([...visited].filter(([id]) => agents.has(id)).map(([id, set]) => [id, set.size])), 8)
      .map(([id, n]) => ({ id, name: name(id), places: n })),
    longestChat: longest ? (([a, b]) => ({ a, b, aName: name(a), bName: name(b), n: longest[1] }))(talked.get(longest[0])) : null,
    topPlaces: top(places, 10).map(([id, n]) => ({ id, name: placeName(id), n })),
  };
}
