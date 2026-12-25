// Synthetic history for an invented parcel-delivery product, in the same shapes the server sends.

const MIN = 60_000;
const SPAN = 120 * MIN;
const TALK = new Set(['spawn', 'msg', 'report']);

const REPOS = ['parcel-api', 'parcel-web', 'parcel-mobile', 'route-planner', 'billing-worker', 'design-kit',
  'infra-deploy', 'docs-site', 'courier-bot'];
const SERVICES = [['linear', 'Linear'], ['sentry', 'Sentry'], ['github', 'GitHub'], ['figma', 'Figma'],
  ['slack', 'Slack'], ['trello', 'Trello']];
const SPECIAL = [['lounge', 'Lounge'], ['library', 'Library'], ['web', 'Web'], ['home', 'Home'], ['docker', 'Docker']];

// [id, title, tag, home place, start minute, end minute, side places, model]
const SESSIONS = [
  ['demo-s1', 'PAR-142 Live courier map on the tracking page', 'PAR-142', 'repo:parcel-web', 1, 120,
    ['repo:design-kit', 'service:figma', 'service:linear'], 'claude-opus-4-8'],
  ['demo-s2', 'PAR-157 Retry failed webhook deliveries', 'PAR-157', 'repo:parcel-api', 3, 119,
    ['service:sentry', 'special:docker', 'service:github'], 'claude-sonnet-5'],
  ['demo-s3', 'Route planner is slow in big cities', 'Route planner', 'repo:route-planner', 6, 116,
    ['special:docker', 'special:web'], 'claude-opus-4-8'],
  ['demo-s4', 'PAR-163 Invoice totals are off by one cent', 'PAR-163', 'repo:billing-worker', 12, 110,
    ['service:linear', 'service:slack', 'repo:parcel-api'], 'claude-sonnet-5'],
  ['demo-s5', 'Dark mode for the courier app', 'Dark mode for', 'repo:parcel-mobile', 30, 118,
    ['repo:design-kit', 'service:figma'], 'claude-sonnet-5'],
  ['demo-s6', 'Write the on-call guide', 'On-call guide', 'repo:docs-site', 44, 104,
    ['special:library', 'repo:infra-deploy', 'service:trello'], 'claude-haiku-4-5'],
];

// [id, parent, title, type, place, start, end, workflow, phase, spawn prompt, report or null]
const SUBS = [
  ['demo-a01', 'demo-s1', 'Find how the tracking page gets positions', 'Explore', 'repo:parcel-web', 5, 19, null, null,
    'Look through the tracking page and tell me where courier positions come from today. I need the data flow from the API call to the pin on screen, and anything that polls.',
    'Positions come from GET /deliveries/:id every 30 s. There is no socket. The pin is moved in TrackingMap without easing, so it jumps.'],
  ['demo-a02', 'demo-s1', 'Check the design kit for a map pin', 'Explore', 'repo:design-kit', 8, 22, null, null,
    'Check whether the design kit already has a map pin or marker component we can reuse for the courier.',
    'No marker component. There is an Avatar with a status ring that works as a pin at 32 px.'],
  ['demo-a03', 'demo-s1', 'Build the moving courier marker', 'general-purpose', 'repo:parcel-web', 26, 62, null, null,
    'Build a CourierMarker that eases between the last two positions over the polling interval. Reuse the design kit Avatar. Write the test first.',
    'CourierMarker is in place and eases over 30 s. Tests pass. It stops at the last known point when the courier has been quiet for two polls.'],
  ['demo-a04', 'demo-a03', 'Review the marker animation', 'code-reviewer', 'repo:parcel-web', 50, 59, null, null,
    'Review my marker animation for leaks and for behaviour in a background tab.',
    'One real issue: the animation frame is never cancelled on unmount. Everything else reads fine.'],
  ['demo-a05', 'demo-s2', 'Trace the webhook failures in Sentry', 'Explore', 'service:sentry', 9, 25, null, null,
    'Pull the webhook delivery errors from the last week and group them by cause. Tell me which ones a retry would actually fix.',
    'Three causes: receiver timeouts (71 percent), 502 from the receiver (22 percent), bad TLS certificates (7 percent). A retry helps the first two only.'],
  ['demo-a06', 'demo-s2', 'Plan the retry queue', 'Plan', 'repo:parcel-api', 27, 41, null, null,
    'Plan a retry queue with backoff for webhook deliveries. Keep it inside the existing job runner, no new service.',
    'Plan: five attempts, exponential backoff from 30 s with jitter, then park the delivery. Two files change and one column is added.'],
  ['demo-a07', 'demo-s2', 'Write the retry tests', 'tester', 'repo:parcel-api', 45, 80, null, null,
    'Write tests for the backoff schedule, the give-up rule and the case where the receiver comes back on the third attempt.',
    'Nine tests written, all green. The jitter needed an injected random source to be testable.'],
  ['demo-a08', 'demo-s3', 'Profile route planning for 400 stops', 'general-purpose', 'repo:route-planner', 14, 38, 'wf_routes', 'measure',
    'Profile a 400 stop plan and report where the time goes. Numbers, not guesses.',
    '78 percent of the time is the distance matrix, rebuilt on every swap. The solver itself takes 1.1 s.'],
  ['demo-a09', 'demo-s3', 'Survey caching options for distances', 'general-purpose', 'special:web', 14, 36, 'wf_routes', 'measure',
    'Find sensible ways to cache a road distance matrix between nearby stops. Note the memory cost of each.',
    'Cache per street segment pair with a 24 h lifetime. About 60 MB for the largest city we serve.'],
  ['demo-a10', 'demo-s3', 'Cache the distance matrix', 'general-purpose', 'repo:route-planner', 42, 74, 'wf_routes', 'fix',
    'Add the distance cache from the survey and measure the 400 stop plan again.',
    'Planning 400 stops went from 6.4 s to 1.6 s. Memory peak is 71 MB.'],
  ['demo-a11', 'demo-a10', 'Verify the cache never goes stale', 'code-reviewer', 'repo:route-planner', 60, 72, null, null,
    'Check the invalidation when a road closure arrives. Try to make the cache return a closed road.',
    'I could: closures update the graph but not the cache. Evict the affected segment pairs on each closure.'],
  ['demo-a12', 'demo-s4', 'Find every place money is rounded', 'Explore', 'repo:billing-worker', 18, 34, null, null,
    'List every place in billing where an amount is rounded, with the rounding mode used.',
    'Four places. Three round half-even, the invoice total rounds half-up after summing rounded lines. That is the cent.'],
  ['demo-a13', 'demo-s5', 'Collect hardcoded colors in the app', 'Explore', 'repo:parcel-mobile', 36, 55, null, null,
    'Find every hardcoded color in the courier app and map each to a design kit token.',
    '63 literals, 58 map cleanly to tokens. Five map tiles need a dark variant from design.'],
  ['demo-a14', 'demo-s6', 'Gather the alerts from infra config', 'general-purpose', 'repo:infra-deploy', 52, 70, null, null,
    'List every alert defined in the deploy config with its threshold and who it pages.', null],
];

// [minute, from, to or null, text]
// Minute of the read, who wrote the file, who read it, and its path.
const HANDOFFS = [
  [16, 'demo-a01', 'demo-a02', 'notes/tracking-data-flow.md'],
  [31, 'demo-a06', 'demo-s2', 'plans/retry-queue.md'],
  [44, 'demo-a09', 'demo-a10', 'notes/distance-cache.md'],
  [47, 'demo-a06', 'demo-a07', 'plans/retry-queue.md'],
  [52, 'demo-a03', 'demo-a04', 'src/CourierMarker.tsx'],
];

const MESSAGES = [
  [12, 'demo-s1', 'demo-a01', 'Also check whether the mobile app already listens for position pushes.'],
  [15, 'demo-a01', 'demo-s1', 'It does not. Mobile polls the same endpoint, every 60 s.'],
  [20, 'demo-s1', 'demo-s2', 'I want to add a position webhook for the live map. Does your retry work cover new webhook types?'],
  [23, 'demo-s2', 'demo-s1', 'Yes, the queue is keyed by delivery, not by type. New types get retries for free.'],
  [30, 'demo-s3', 'demo-a08', 'Use the Lisbon sample city, it has the ugliest one-way streets.'],
  [34, 'demo-a08', 'demo-a09', 'Heads up: the matrix is the bottleneck, so weigh your options by rebuild cost.'],
  [35, 'demo-a09', 'demo-a08', 'Good. That rules out anything that recomputes on read.'],
  [39, 'demo-s4', 'demo-s2', 'Invoices double when a payment webhook is retried. Is delivery at-least-once after your change?'],
  [43, 'demo-s2', 'demo-s4', 'At-least-once, yes. Please make the handler idempotent on the event id.'],
  [47, 'demo-s4', 'demo-s2', 'Done on my side. A duplicate event id is now ignored.'],
  [57, 'demo-s1', 'demo-a03', 'The courier can go offline. Freeze the marker and grey it out after two missed polls.'],
  [61, 'demo-a03', 'demo-s1', 'Added. Grey marker plus a "last seen" time.'],
  [68, 'demo-s5', 'demo-s1', 'Which pin colors did you pick? I need dark variants for the same ones.'],
  [71, 'demo-s1', 'demo-s5', 'Indigo for the courier, green for the door. Both are design kit tokens.'],
  [76, 'demo-a07', 'demo-s2', 'The give-up test is flaky near midnight. I am pinning the clock.'],
  [88, 'demo-s6', null, 'Is anyone still looking at the alert thresholds? I need them for the guide.'],
  [95, 'demo-s3', 'demo-s4', 'The planner now returns distances in metres, not kilometres. Billing reads that field.'],
  [99, 'demo-s4', 'demo-s3', 'Thanks for the warning, I will convert at the boundary.'],
];

const PROMPTS = [
  [1, 'demo-s1', 'Customers should see the courier move on the tracking page, not a pin that jumps every half minute.'],
  [3, 'demo-s2', 'PAR-157: failed webhooks are just dropped. Add retries, but no new service.'],
  [6, 'demo-s3', 'Planning a big city takes forever. Find out why before you change anything.'],
  [12, 'demo-s4', 'A customer says the invoice total is one cent more than the sum of the lines. Please look.'],
  [30, 'demo-s5', 'Couriers drive at night. Give the app a dark mode.'],
  [44, 'demo-s6', 'Write a short on-call guide: what pages, what to do first, who to wake.'],
  [64, 'demo-s1', 'Looks great. What happens when the courier loses signal in a tunnel?'],
  [82, 'demo-s2', 'Ship it behind a flag and show me the diff.'],
];

const SAYS = [
  'Reading the existing code before I change it.',
  'The failing test reproduces it. Now the fix.',
  'That was not the cause. Checking the next guess.',
  'Tests are green. Running lint.',
  'Found it. The value is computed twice.',
  'Keeping the change small and inside this module.',
];

const FILES = {
  'repo:parcel-api': ['webhooks.ts', 'queue.ts', 'delivery.ts'],
  'repo:parcel-web': ['TrackingMap.tsx', 'CourierMarker.tsx', 'useDelivery.ts'],
  'repo:parcel-mobile': ['theme.ts', 'MapScreen.tsx', 'StopList.tsx'],
  'repo:route-planner': ['matrix.py', 'solver.py', 'closures.py'],
  'repo:billing-worker': ['invoice.py', 'rounding.py', 'events.py'],
  'repo:design-kit': ['tokens.ts', 'Avatar.tsx'],
  'repo:infra-deploy': ['alerts.yaml', 'service.yaml'],
  'repo:docs-site': ['on-call.md', 'runbook.md'],
};
const SERVICE_ACTS = {
  'service:linear': ['Read the issue', 'Update the issue state'],
  'service:sentry': ['Search errors', 'Read an error trace'],
  'service:github': ['Check the pull request', 'Read review comments'],
  'service:figma': ['Read the map screen design'],
  'service:slack': ['Read the billing thread'],
  'service:trello': ['Read the ops board'],
  'special:docker': ['docker compose up', 'docker logs'],
  'special:web': ['Search: distance matrix caching', 'Read a mapping library page'],
  'special:library': ['Read a memory note'],
};

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const clip = text => (text.length <= 160 ? text : `${text.slice(0, 159)}…`);

function activity(place, rnd) {
  const pick = list => list[Math.floor(rnd() * list.length)];
  if (FILES[place]) {
    const [verb, tool] = pick([['Read', 'Read'], ['Edit', 'Edit'], ['Edit', 'Edit'], ['Search in', 'Grep'], ['Run tests for', 'Bash']]);
    return { s: `${verb} ${pick(FILES[place])}`, tool };
  }
  const tool = place === 'special:docker' ? 'Bash' : place === 'special:web' ? 'WebSearch' : place === 'special:library' ? 'Read' : 'mcp';
  return { s: pick(SERVICE_ACTS[place] ?? ['Look around']), tool };
}

function memoryNotes() {
  const note = (project, name, type, description, links, body, age) => ({ project, name, type, description, links, body, age });
  return [
    note('parcel', 'courier-positions-are-polled', 'project', 'Courier positions come from polling, there is no socket', ['map-marker-easing'], 'The tracking page polls every 30 s.\n\nSee [[map-marker-easing]].', 1),
    note('parcel', 'map-marker-easing', 'reference', 'How the courier marker moves between two polls', ['courier-positions-are-polled'], 'Ease from the previous point to the new one over the polling interval. Related: [[courier-positions-are-polled]].', 2),
    note('parcel', 'test-first-always', 'feedback', 'Write the failing test before the fix', [], 'Asked twice in review. A fix without a red test first gets sent back.', 6),
    note('parcel', 'no-new-services', 'feedback', 'Prefer the existing job runner over a new service', ['webhook-retry-schedule'], 'Operations cost matters more than a clean boundary. See [[webhook-retry-schedule]].', 9),
    note('parcel', 'webhook-retry-schedule', 'project', 'Five attempts with backoff, then park', ['idempotent-handlers'], '30 s, 1 min, 2 min, 4 min, 8 min with jitter. Receivers must follow [[idempotent-handlers]].', 3),
    note('parcel', 'idempotent-handlers', 'reference', 'Every webhook handler ignores a repeated event id', [], 'Delivery is at-least-once.', 3),
    note('parcel', 'likes-short-answers', 'user', 'Short answers first, details only when asked', [], 'Lead with the result. One paragraph is enough.', 20),
    note('planner', 'distance-matrix-is-the-bottleneck', 'project', 'Most planning time was the distance matrix', ['closures-evict-cache'], 'Profiled with 400 stops: 78 percent in the matrix. Cache it, and remember [[closures-evict-cache]].', 4),
    note('planner', 'closures-evict-cache', 'project', 'A road closure must evict cached segment pairs', ['distance-matrix-is-the-bottleneck'], 'Found in review. Without eviction the cache serves closed roads. Background: [[distance-matrix-is-the-bottleneck]].', 2),
    note('planner', 'sample-city', 'reference', 'Use the Lisbon sample for hard routing cases', [], 'One-way streets and hills.', 12),
    note('planner', 'measure-before-changing', 'feedback', 'Profile first, then change', ['distance-matrix-is-the-bottleneck'], 'Guessing cost a day once. See [[distance-matrix-is-the-bottleneck]].', 30),
    note('billing', 'round-once-on-the-total', 'project', 'Round half-even once, never sum rounded lines', [], 'The one cent difference came from rounding twice.', 1),
    note('billing', 'planner-distances-in-metres', 'reference', 'The planner sends metres', [], 'Convert at the boundary.', 1),
    note('billing', 'never-touch-sent-invoices', 'feedback', 'A sent invoice is corrected, never edited', [], 'Issue a correction document.', 40),
  ];
}

export function createDemo({ now = Date.now() } = {}) {
  const end = now - (now % MIN);
  const start = end - SPAN;
  const at = minute => start + Math.round(minute * MIN);
  const rnd = random(7);
  const bodies = {};
  const raw = [];
  const add = (t, k, a, extra = {}) => raw.push({ t, k, a, o: null, p: null, s: '', tool: null, n: 0, ...extra });
  const talk = (t, k, a, o, text) => add(t, k, a, { o, s: clip(text), n: text.length, body: text, tool: k === 'msg' ? 'SendMessage' : k === 'spawn' ? 'Agent' : null });

  const agents = new Map();
  const make = (fields) => agents.set(fields.id, {
    parentId: null, type: null, workflow: null, phase: null, depth: 0, tools: 0, sent: 0, received: 0,
    tokensOut: 0, ended: false, rootId: fields.id, ...fields,
  });
  const origins = ['terminal', 'app', 't3', 'terminal', 'app', 'terminal'];
  for (const [i, [id, name, tag, place, from, to, , model]] of SESSIONS.entries()) {
    make({ id, kind: 'session', name, tag, model, place, start: at(from), last: at(to), via: origins[i] });
  }
  for (const [id, parentId, name, type, place, from, to, workflow, phase] of SUBS) {
    const parent = agents.get(parentId);
    make({ id, kind: 'subagent', parentId, rootId: parent.rootId, depth: parent.depth + 1, name,
      tag: tagOf(name), type, model: type === 'Explore' ? 'claude-haiku-4-5' : 'claude-sonnet-5',
      place, workflow, phase, start: at(from), last: at(to), ended: true, via: parent.via });
  }

  for (const [minute, a, text] of PROMPTS) {
    add(at(minute), 'prompt', a, { s: clip(text), n: text.length, body: text });
  }
  for (const [id, parentId, , , , from, to, , , prompt, report] of SUBS) {
    talk(at(from), 'spawn', parentId, id, prompt);
    if (report) talk(at(to), 'report', id, parentId, report);
    add(at(to) + 2000, 'done', id);
  }
  for (const [minute, a, o, text] of MESSAGES) talk(at(minute) + 500, 'msg', a, o, text);
  for (const [minute, a, o, path] of HANDOFFS) add(at(minute) + 700, 'file', a, { o, s: path.split('/').pop(), body: path });
  for (const [id, , , , , to] of SESSIONS) if (to < 119) add(at(to), 'done', id);

  const workers = [
    ...SESSIONS.map(([id, , , home, from, to, sides]) => ({ id, home, from, to, sides })),
    ...SUBS.map(([id, , , , home, from, to]) => ({ id, home, from, to, sides: [] })),
  ];
  const fill = 400 - raw.length;
  const total = workers.reduce((sum, w) => sum + w.to - w.from, 0);
  let carried = 0;
  for (const w of workers) {
    carried += (w.to - w.from) * fill / total;
    const count = Math.round(carried);
    carried -= count;
    let place = w.home;
    for (let i = 0; i < count; i++) {
      const minute = w.from + 0.2 + (w.to - w.from - 0.4) * (i + rnd() * 0.8) / count;
      // Agents stay a few steps in one place so walking across town stays occasional.
      if (rnd() < 0.22) place = w.sides.length && rnd() < 0.55 ? w.sides[Math.floor(rnd() * w.sides.length)] : w.home;
      if (rnd() < 0.13) add(at(minute), 'say', w.id, { p: place, s: SAYS[Math.floor(rnd() * SAYS.length)] });
      else add(at(minute), 'tool', w.id, { p: place, ...activity(place, rnd) });
    }
  }

  const rank = { prompt: 0, spawn: 1, msg: 3, tool: 2, say: 2, report: 4, done: 5 };
  raw.sort((x, y) => x.t - y.t || rank[x.k] - rank[y.k]);
  const offsets = new Map();
  const events = raw.map(({ body, ...e }) => {
    const offset = (offsets.get(e.a) ?? 0) + 100;
    offsets.set(e.a, offset);
    const event = { id: `${e.a}~${offset}~0`, t: e.t, a: e.a, k: e.k, p: e.p, s: e.s, o: e.o, tool: e.tool, n: e.n || e.s.length };
    if (body) bodies[event.id] = body;
    const agent = agents.get(e.a);
    if (e.k === 'tool') agent.tools++;
    if (e.k === 'msg' || e.k === 'report') {
      agent.sent++;
      if (e.o) agents.get(e.o).received++;
    }
    if (e.k === 'tool' || e.k === 'say') {
      agent.tokensOut += 200 + Math.floor(rnd() * 1400);
      agent.place = e.p;
    }
    return event;
  });

  const lastSeen = new Map();
  const weights = new Map();
  for (const e of events) {
    if (!e.p) continue;
    weights.set(e.p, (weights.get(e.p) ?? 0) + 1);
    lastSeen.set(e.p, e.t);
  }
  const place = (id, kind, name, district = null) => ({ id, kind, name, district, weight: weights.get(id) ?? 0, last: lastSeen.get(id) ?? start });
  const places = [
    ...REPOS.map(r => place(`repo:${r}`, 'repo', r, 'parcelpost')),
    ...SERVICES.map(([slug, name]) => place(`service:${slug}`, 'service', name)),
    ...SPECIAL.map(([slug, name]) => place(`special:${slug}`, 'special', name)),
  ];

  const notes = memoryNotes();
  const memoryTexts = {};
  const projects = [['parcel', 'parcelpost'], ['planner', 'route-planner'], ['billing', 'billing-worker']].map(([id, name]) => ({
    id,
    name,
    items: notes.filter(n => n.project === id).map(n => {
      const itemId = `${id}/${n.name}`;
      memoryTexts[itemId] = `---\nname: ${n.name}\ndescription: ${n.description}\ntype: ${n.type}\n---\n\n${n.body}\n`;
      return { id: itemId, name: n.name, description: n.description, type: n.type, modified: end - n.age * 24 * 60 * MIN, words: n.body.split(/\s+/).length, links: n.links };
    }),
  }));

  return { now, places, agents: [...agents.values()], events, bodies, memory: { projects }, memoryTexts };
}

function tagOf(name) {
  const ticket = name.match(/\b[A-Z]{2,5}-\d+\b/);
  if (ticket) return ticket[0];
  let tag = '';
  for (const word of name.split(' ')) {
    if (`${tag} ${word}`.trim().length > 18) break;
    tag = `${tag} ${word}`.trim();
  }
  return tag || name.slice(0, 18);
}

export function demoDensity(demo, { from, to, buckets = 120 } = {}) {
  from ??= demo.events[0].t;
  to ??= demo.events.at(-1).t;
  const count = Math.max(1, Math.min(600, buckets));
  const out = Array.from({ length: count }, () => ({ n: 0, talk: 0 }));
  const width = Math.max(1, to - from) / count;
  for (const e of demo.events) {
    if (e.t < from || e.t > to) continue;
    const bucket = out[Math.min(count - 1, Math.floor((e.t - from) / width))];
    bucket.n++;
    if (TALK.has(e.k)) bucket.talk++;
  }
  return { from, to, buckets: out };
}

const average = list => (list.length ? Math.round(list.reduce((s, n) => s + n, 0) / list.length) : 0);
const median = list => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

export function demoInsights(demo, { from = -Infinity, to = Infinity } = {}) {
  const events = demo.events.filter(e => e.t >= from && e.t <= to);
  const byId = new Map(demo.agents.map(a => [a.id, a]));
  const active = new Set(events.map(e => e.a));
  const agents = demo.agents.filter(a => active.has(a.id));
  const subs = agents.filter(a => a.kind === 'subagent');
  const of = k => events.filter(e => e.k === k);
  const spawns = of('spawn');
  const messages = of('msg');
  const reports = of('report');
  const typeOf = a => (a.kind === 'session' ? 'session' : a.type);

  const pairs = new Map();
  const chats = new Map();
  for (const e of [...spawns, ...messages, ...reports]) {
    if (!e.o) continue;
    bump(pairs, [typeOf(byId.get(e.a)), typeOf(byId.get(e.o)), e.k].join('|'));
    if (e.k === 'msg') bump(chats, [e.a, e.o].sort().join('|'));
  }
  const kids = new Map();
  for (const e of spawns) bump(kids, e.a);
  const siblingTalk = new Set();
  let direct = 0;
  const peers = new Set();
  let peerMessages = 0;
  for (const e of messages) {
    if (!e.o) continue;
    const a = byId.get(e.a);
    const b = byId.get(e.o);
    if (a.kind === 'subagent' && b.kind === 'subagent' && a.parentId !== b.id && b.parentId !== a.id) {
      direct++;
      if (a.parentId === b.parentId) siblingTalk.add(a.parentId);
    }
    if (a.kind === 'session' && b.kind === 'session') {
      peerMessages++;
      peers.add([a.id, b.id].sort().join('|'));
    }
  }

  const handoffs = { n: 0, siblings: 0, down: 0, up: 0 };
  for (const e of of('file')) {
    const [a, b] = [byId.get(e.a), byId.get(e.o)];
    handoffs.n++;
    handoffs[b.parentId === a.id ? 'down' : a.parentId === b.id ? 'up' : 'siblings']++;
  }

  const parallel = { max: 0, at: 0, rootId: null, rootName: '' };
  for (const sub of subs) {
    const together = subs.filter(o => o.rootId === sub.rootId && o.start <= sub.start && o.last > sub.start);
    if (together.length > parallel.max) {
      Object.assign(parallel, { max: together.length, at: sub.start, rootId: sub.rootId, rootName: byId.get(sub.rootId).name });
    }
  }
  const depth = {};
  for (const sub of subs) depth[sub.depth] = (depth[sub.depth] ?? 0) + 1;
  const reported = new Set(reports.map(e => e.a));
  const ended = subs.filter(a => a.ended);
  const hours = Array(24).fill(0);
  for (const e of events) hours[new Date(e.t).getHours()]++;
  const visited = new Map();
  const counts = new Map();
  for (const e of events) {
    if (!e.p) continue;
    if (!visited.has(e.a)) visited.set(e.a, new Set());
    visited.get(e.a).add(e.p);
    bump(counts, e.p);
  }
  const top = [...chats].sort((a, b) => b[1] - a[1])[0];
  let longestChat = null;
  if (top) {
    const [a, b] = top[0].split('|');
    longestChat = { a, b, aName: byId.get(a).name, bName: byId.get(b).name, n: top[1] };
  }
  const sizes = list => list.map(e => e.n);

  return {
    totals: {
      sessions: agents.length - subs.length, subagents: subs.length, events: events.length,
      spawns: spawns.length, messages: messages.length, reports: reports.length,
      tokensOut: agents.reduce((s, a) => s + a.tokensOut, 0),
    },
    typePairs: [...pairs].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([key, n]) => {
      const [f, t, k] = key.split('|');
      return { from: f, to: t, k, n };
    }),
    size: {
      promptAvg: average(sizes(spawns)), promptMedian: median(sizes(spawns)),
      reportAvg: average(sizes(reports)), reportMedian: median(sizes(reports)),
    },
    siblings: { direct, viaParent: [...kids].filter(([id, n]) => n >= 2 && !siblingTalk.has(id)).length },
    handoffs,
    peers: { messages: peerMessages, pairs: peers.size },
    parallel,
    depth,
    silent: { n: ended.filter(a => !reported.has(a.id)).length, of: ended.length },
    hours,
    chattiest: [...agents].sort((a, b) => b.sent + b.received - a.sent - a.received).slice(0, 5)
      .map(a => ({ id: a.id, name: a.name, sent: a.sent, received: a.received })),
    wanderers: [...visited].sort((a, b) => b[1].size - a[1].size).slice(0, 5)
      .map(([id, set]) => ({ id, name: byId.get(id).name, places: set.size })),
    longestChat,
    topPlaces: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([id, n]) => ({ id, name: demo.places.find(p => p.id === id).name, n })),
  };
}
