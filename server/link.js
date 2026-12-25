import { placeFor } from './places.js';
import { redact } from './redact.js';
import { short } from './parse.js';

const QUIET_MS = 10 * 60 * 1000;
const TAG_LENGTH = 22;
const TICKET = /\b[A-Z]{2,5}-\d+\b/;
const ORIGINS = new Map([['cli', 'terminal'], ['claude-desktop', 'app'], ['t3-code', 't3']]);
// Event ids carry a content block index. Offsets of this size keep derived events unique while bodyAt reads index % 1000.
export const FINAL_REPORT = 1000;
export const WORKFLOW_SPAWN = 2000;
export const FILE_NOTE = 3000;
const NOTE_MS = 24 * 60 * 60 * 1000;

export function tagFor(name) {
  const ticket = TICKET.exec(name);
  if (ticket) return ticket[0];
  let out = '';
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const next = out ? `${out} ${word}` : word;
    if (next.length > TAG_LENGTH) return out || next.slice(0, TAG_LENGTH);
    out = next;
  }
  return out;
}

// A desktop id has no other link to a transcript than a message body seen on both sides.
export function learnLocalIds(files) {
  const sent = new Map();
  const got = new Map();
  const put = (map, key, agent, local) => (map.get(key) ?? map.set(key, new Map()).get(key)).set(`${agent}\n${local}`, [agent, local]);
  for (const f of files) {
    for (const e of f.data.events) if (e.k === 'msg' && e.x.key && e.x.to.startsWith('local_')) put(sent, e.x.key, f.id, e.x.to);
    for (const [from, key] of f.data.peers) put(got, key, f.id, from);
  }
  const ids = new Map();
  for (const [key, receivers] of got) {
    const senders = sent.get(key);
    if (senders?.size !== 1 || receivers.size !== 1) continue;
    const [sender, toLocal] = [...senders.values()][0];
    const [receiver, fromLocal] = [...receivers.values()][0];
    ids.set(toLocal, receiver);
    ids.set(fromLocal, sender);
  }
  return ids;
}

// `files` are every transcript of one session folder: the session and its sub-agents.
export function linkFamily(files, { ctx, localIds, now }) {
  const live = files.filter(f => f.data.start !== null);
  const byId = new Map(live.map(f => [f.id, f]));
  const childByUse = new Map();
  for (const f of live) if (f.meta.toolUseId) childByUse.set(f.meta.toolUseId, f.id);
  const callerByUse = new Map();
  const named = new Map();
  for (const f of live) {
    for (const e of f.data.events) {
      if (e.k !== 'spawn') continue;
      callerByUse.set(e.x.use, f.id);
      if (e.x.name && childByUse.has(e.x.use)) named.set(e.x.name, childByUse.get(e.x.use));
    }
  }

  const parents = new Map();
  for (const f of live) {
    if (f.kind !== 'subagent') continue;
    const found = [callerByUse.get(f.meta.toolUseId), f.meta.parentAgentId, f.rootId].find(id => id && id !== f.id && byId.has(id));
    parents.set(f.id, found ?? null);
  }
  const depthOf = f => {
    if (f.kind === 'session') return 0;
    if (f.meta.spawnDepth > 0) return f.meta.spawnDepth;
    let depth = 1;
    for (let id = parents.get(f.id); parents.get(id) && depth < 8; id = parents.get(id)) depth++;
    return depth;
  };

  const events = [];
  const reports = new Map();
  const make = (holder, e, fields, idx = e.idx) => ({
    id: `${holder}~${e.off}~${idx}`, t: e.t, a: holder, k: e.k, p: null, s: e.s, o: null, tool: e.tool, n: e.n, ...fields,
  });
  const candidate = (childId, form, event) => (reports.get(childId) ?? reports.set(childId, []).get(childId)).push({ form, event });

  const target = (f, to) => {
    let id = null;
    if (byId.has(to)) id = to;
    else if (to === 'main') id = parents.get(f.id) ?? null;
    else if (to.startsWith('local_')) id = localIds.get(to) ?? null;
    else id = named.get(to) ?? null;
    return id === f.id ? null : id;
  };

  for (const f of live) {
    for (const e of f.data.events) {
      if (e.k === 'tool') events.push(make(f.id, e, { p: placeFor(e.ref, ctx) }));
      else if (e.k === 'spawn') {
        const childId = childByUse.get(e.x.use);
        events.push(byId.has(childId) ? make(f.id, e, { o: childId }) : make(f.id, e, { k: 'tool' }));
      } else if (e.k === 'msg') events.push(make(f.id, e, { o: target(f, e.x.to) }));
      else if (e.k === 'report') {
        const { form, use, agent } = e.x;
        if (form === 4 && !f.workflow) events.push(make(f.id, e, { k: 'tool' }));
        else if (form === 1 || form === 4) {
          if (f.kind === 'subagent') candidate(f.id, form, make(f.id, e, { o: parents.get(f.id) }));
        } else {
          const childId = byId.has(childByUse.get(use)) ? childByUse.get(use) : agent;
          if (byId.get(childId)?.kind === 'subagent') candidate(childId, form, make(f.id, e, { a: childId, o: f.id }));
        }
      } else events.push(make(f.id, e, {}));
    }
  }

  const spawned = new Set(events.filter(e => e.k === 'spawn').map(e => e.o));
  for (const f of live) {
    if (!f.workflow || f.kind !== 'subagent') continue;
    const root = byId.has(f.rootId) ? f.rootId : null;
    if (root && !spawned.has(f.id) && f.data.head) {
      events.push({
        id: `${f.id}~${f.data.head.off}~${WORKFLOW_SPAWN}`, t: f.data.start, a: root, k: 'spawn', p: null,
        s: short(f.label ?? f.data.head.s), o: f.id, tool: 'Workflow', n: f.data.head.n,
      });
    }
    if (reports.has(f.id)) continue;
    const say = f.data.events.findLast(e => e.k === 'say');
    const finished = say && (f.finished || f.data.events.at(-1).k === 'done' || now - f.data.last > QUIET_MS);
    if (finished) candidate(f.id, 1, make(f.id, say, { k: 'report', o: parents.get(f.id) }, say.idx + FINAL_REPORT));
  }

  for (const list of reports.values()) {
    const handed = list.filter(r => r.form === 1);
    const structured = list.filter(r => r.form === 4);
    const results = list.filter(r => r.form === 2);
    const chosen = handed.length ? handed : structured.length ? structured.slice(-1) : results.length ? results : list;
    const seen = new Set();
    for (const { event } of chosen) {
      const key = `${event.n}\n${event.s}`;
      if (!seen.has(key)) events.push(event);
      seen.add(key);
    }
  }
  // One agent writes a file, another one reads it: that is a note passed on, once per file and pair.
  const lastWrite = new Map();
  const passed = new Set();
  const touches = live.flatMap(f => f.data.events.filter(e => e.k === 'tool' && e.x?.file).map(e => ({ f, e })));
  for (const { f, e } of touches.sort((x, y) => x.e.t - y.e.t)) {
    if (e.x.wrote) { lastWrite.set(e.x.file, { by: f.id, t: e.t }); continue; }
    const write = lastWrite.get(e.x.file);
    const key = `${e.x.file}\n${write?.by}\n${f.id}`;
    if (!write || write.by === f.id || e.t - write.t > NOTE_MS || passed.has(key)) continue;
    passed.add(key);
    events.push(make(f.id, e, { a: write.by, k: 'file', s: e.x.name, o: f.id, tool: null, n: 0 }, e.idx + FILE_NOTE));
  }
  events.sort((x, y) => x.t - y.t);

  const lastPlace = new Map();
  for (const e of events) if (e.k === 'tool' && e.p) lastPlace.set(e.a, e.p);

  const agents = live.map(f => {
    const { data, meta } = f;
    const session = f.kind === 'session';
    const fallback = session ? f.title ?? data.title ?? data.firstPrompt : f.label ?? meta.description ?? meta.agentType;
    const name = redact(String(fallback || f.id.slice(0, 8))).replace(/\s+/g, ' ').slice(0, 200);
    const last = data.last;
    return {
      id: f.id, kind: f.kind, parentId: parents.get(f.id) ?? null, rootId: f.rootId, name, tag: tagFor(name),
      type: session ? null : short(meta.agentType ?? '', 60) || null, model: data.model,
      place: lastPlace.get(f.id) ?? placeFor(data.lastCwd ? `p:${data.lastCwd}` : null, ctx) ?? 'special:home',
      start: data.start, last, depth: depthOf(f), tools: data.tools, sent: 0, received: 0, tokensOut: data.tokensOut,
      workflow: f.workflow, phase: f.phase ? short(f.phase, 60) : null,
      via: ORIGINS.get((byId.get(f.rootId) ?? f).data.entrypoint) ?? 'other',
      ended: !session && (reports.has(f.id) || !!f.finished || !!meta.finished || !!meta.stoppedByUser || now - last > QUIET_MS),
    };
  });
  return { agents, events };
}
