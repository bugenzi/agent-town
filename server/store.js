import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { open, readdir, readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createFileData, createSeen, parseChunk, bodyAt, short } from './parse.js';
import { linkFamily, learnLocalIds, FINAL_REPORT, WORKFLOW_SPAWN, FILE_NOTE } from './link.js';
import { buildContext, placeInfo, SPECIAL_PLACES } from './places.js';
import { buildInsights } from './insights.js';
import { redact } from './redact.js';

const CACHE_VERSION = 4;
const CHUNK = 4 * 1024 * 1024;
const HOT_MS = 2 * 24 * 3600 * 1000;
const FLUSH_MS = 1500;
const MAX_BODY = 12000;
const EVENT_ID = /^([A-Za-z0-9._-]{1,100})~(\d{1,12})~(\d{1,5})$/;

const tick = () => new Promise(resolve => setImmediate(resolve));
const list = async dir => {
  try { return await readdir(dir, { withFileTypes: true }); } catch { return []; }
};
const readJson = async path => {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return null; }
};
const statOf = async path => {
  try { return await stat(path); } catch { return null; }
};

// Reads [from, to) of a file and hands `use` buffers that start on a line; `use` returns the offset it consumed up to.
async function readLines(path, from, to, use) {
  const handle = await open(path, 'r');
  try {
    let at = from;
    let base = from;
    let parts = [];
    while (at < to) {
      const chunk = Buffer.allocUnsafe(Math.min(CHUNK, to - at));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, at);
      if (!bytesRead) break;
      at += bytesRead;
      const got = chunk.subarray(0, bytesRead);
      // A line longer than a chunk is collected in pieces and joined once.
      if (got.indexOf(10) < 0) { parts.push(got); continue; }
      const buf = parts.length ? Buffer.concat([...parts, got]) : got;
      const next = use(buf, base);
      parts = next - base < buf.length ? [Buffer.from(buf.subarray(next - base))] : [];
      base = next;
      await tick();
    }
    return base;
  } finally {
    await handle.close();
  }
}

async function readHead(path) {
  const handle = await open(path, 'r');
  try {
    const out = { cwd: null, sessionId: null };
    for (const size of [64 * 1024, 1024 * 1024]) {
      const buf = Buffer.allocUnsafe(size);
      const { bytesRead } = await handle.read(buf, 0, size, 0);
      const text = buf.toString('utf8', 0, bytesRead);
      out.cwd = /"cwd":"((?:[^"\\]|\\.){1,500})"/.exec(text)?.[1] ?? null;
      out.sessionId = /"sessionId":"([^"\\]{1,100})"/.exec(text)?.[1] ?? null;
      if (out.cwd || bytesRead < size) break;
    }
    return out;
  } catch {
    return { cwd: null, sessionId: null };
  } finally {
    await handle.close();
  }
}

const readLine = async (path, offset) => {
  const handle = await open(path, 'r');
  try {
    const parts = [];
    for (let at = offset, total = 0; total < 32 * CHUNK;) {
      const chunk = Buffer.allocUnsafe(256 * 1024);
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, at);
      const nl = chunk.subarray(0, bytesRead).indexOf(10);
      parts.push(chunk.subarray(0, nl < 0 ? bytesRead : nl));
      if (nl >= 0 || !bytesRead) break;
      at += bytesRead;
      total += bytesRead;
    }
    return Buffer.concat(parts).toString();
  } finally {
    await handle.close();
  }
};

async function discover(root) {
  const found = [];
  const journals = [];
  for (const project of await list(root)) {
    if (!project.isDirectory()) continue;
    const dir = join(root, project.name);
    for (const entry of await list(dir)) {
      if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        const id = entry.name.slice(0, -6);
        found.push({ id, kind: 'session', rootId: id, path: join(dir, entry.name), folder: dir, workflow: null });
      } else if (entry.isDirectory() && entry.name !== 'memory') {
        const agents = async (sub, workflow) => {
          for (const file of await list(sub)) {
            if (file.isFile() && file.name.startsWith('agent-') && file.name.endsWith('.jsonl')) {
              found.push({ id: file.name.slice(6, -6), kind: 'subagent', rootId: entry.name, path: join(sub, file.name), folder: dir, workflow });
            } else if (file.isFile() && file.name === 'journal.jsonl') journals.push(join(sub, file.name));
          }
        };
        const subagents = join(dir, entry.name, 'subagents');
        await agents(subagents, null);
        for (const run of await list(join(subagents, 'workflows'))) {
          if (run.isDirectory()) await agents(join(subagents, 'workflows', run.name), run.name);
        }
      }
    }
  }
  return { found, journals };
}

function mergeByTime(a, b) {
  const out = new Array(a.length + b.length);
  let i = 0;
  let j = 0;
  for (let k = 0; k < out.length; k++) out[k] = j >= b.length || (i < a.length && a[i].t <= b[j].t) ? a[i++] : b[j++];
  return out;
}

const lowerBound = (events, t) => {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

export function createStore({ root, home, dataDir, now = Date.now }) {
  const store = new EventEmitter();
  const files = new Map();
  const families = new Map();
  const agents = new Map();
  const dirty = new Set();
  const cwds = new Set();
  const connectors = new Map();
  const journal = new Map();
  const sessions = new Set();
  const interned = new Map();
  let events = [];
  let localIds = new Map();
  let ctx = buildContext([], home, connectors);
  let paths = [];
  let derived = null;
  // Progress is told in sessions: one is done when its own transcript and those of its sub-agents are read.
  const unread = new Map();
  let total = 0;
  let ready = false;
  let timers = [];
  let busy = Promise.resolve();
  let cacheOk = true;
  store.stats = { parsed: 0, cached: 0 };

  const exclusive = task => (busy = busy.then(task, task));
  const intern = s => (s === null ? null : interned.get(s) ?? (interned.set(s, s), s));
  const cachePath = file => join(dataDir, 'files', `${createHash('sha1').update(relative(root, file.path)).digest('hex')}.json`);
  const options = file => ({ sessionId: file.kind === 'session' ? file.id : null, sessionExists: id => sessions.has(id) });
  const markAll = () => { for (const f of files.values()) dirty.add(f.rootId); };

  async function loadCache(file) {
    const cached = await readJson(cachePath(file));
    if (cached?.v !== CACHE_VERSION || cached.id !== file.id || cached.size > file.size) return null;
    for (const e of cached.data.events) { e.tool = intern(e.tool); e.ref = intern(e.ref); }
    return cached;
  }

  async function saveCache(file) {
    file.unsaved = false;
    if (!cacheOk) return;
    const path = cachePath(file);
    const body = JSON.stringify({ v: CACHE_VERSION, id: file.id, size: file.size, mtime: file.mtime, offset: file.offset, data: file.data });
    try {
      await writeFile(`${path}.tmp`, body);
      await rename(`${path}.tmp`, path);
    } catch {
      cacheOk = false;
      console.error('cache is not writable, the next start will index again');
    }
  }

  async function readAppended(file) {
    const known = file.data.connectors.length;
    file.seen ??= createSeen(file.data);
    const before = file.offset;
    file.offset = await readLines(file.path, file.offset, file.size, (buf, base) => parseChunk(file.data, buf, base, options(file), file.seen));
    for (const [id, name] of file.data.connectors.slice(known)) learnConnector(id, name);
    return file.offset !== before;
  }

  function learnConnector(id, name) {
    if (connectors.get(id) === name) return;
    connectors.set(id, name);
    markAll();
  }

  async function load(file) {
    const info = await statOf(file.path);
    if (!info) return false;
    file.size = info.size;
    file.mtime = info.mtimeMs;
    const cached = await loadCache(file);
    if (cached) {
      file.data = cached.data;
      file.offset = cached.offset;
      for (const [id, name] of file.data.connectors) learnConnector(id, name);
      if (cached.size === file.size) { store.stats.cached++; return true; }
    } else {
      file.data = createFileData();
      file.offset = 0;
    }
    try {
      await readAppended(file);
    } catch {
      console.error('a transcript could not be read and was skipped');
      return false;
    }
    file.seen = null;
    store.stats.parsed++;
    await saveCache(file);
    return true;
  }

  async function readSidecars(file) {
    if (file.kind === 'session') {
      const title = (await readJson(join(file.folder, file.id, 'custom-title.json')))?.customTitle;
      const next = title ? short(title, 200) : null;
      if (next !== file.title) { file.title = next; dirty.add(file.rootId); }
      return;
    }
    if (!file.meta.agentType) {
      const meta = await readJson(file.path.replace(/\.jsonl$/, '.meta.json'));
      if (meta) { file.meta = meta; dirty.add(file.rootId); }
    }
  }

  async function readJournals(paths) {
    for (const path of paths) {
      const info = await statOf(path);
      if (!info || journal.get(path) === info.size) continue;
      journal.set(path, info.size);
      try {
        for (const line of (await readFile(path, 'utf8')).split('\n')) {
          const started = line.startsWith('{"type":"started"');
          if (!started && !line.startsWith('{"type":"result"')) continue;
          const entry = JSON.parse(line);
          const known = journal.get(`agent:${entry.agentId}`) ?? { label: null, phase: null, finished: false };
          journal.set(`agent:${entry.agentId}`, started
            ? { ...known, label: entry.label ? short(entry.label, 200) : null, phase: entry.phase ? short(entry.phase, 60) : null }
            : { ...known, finished: true });
        }
      } catch { /* a journal being written ends in a partial line */ }
    }
    for (const file of files.values()) {
      const entry = file.workflow && journal.get(`agent:${file.id}`);
      if (entry && (file.label !== entry.label || file.phase !== entry.phase || !!file.finished !== entry.finished)) {
        Object.assign(file, entry);
        dirty.add(file.rootId);
      }
    }
  }

  // The same sub-agent can be copied into several session folders: one copy is indexed.
  async function register(found) {
    for (const file of found) if (file.kind === 'session') sessions.add(file.id);
    const fresh = new Map();
    for (const file of found) {
      if (files.has(file.id)) continue;
      (fresh.get(file.id) ?? fresh.set(file.id, []).get(file.id)).push(file);
    }
    const added = [];
    let grew = false;
    for (const copies of fresh.values()) {
      for (const copy of copies) copy.head = await readHead(copy.path);
      const file = copies.find(c => c.head.sessionId === c.rootId) ?? copies[0];
      Object.assign(file, { meta: {}, label: null, phase: null, title: null, data: createFileData(), size: 0, mtime: 0, offset: 0, seen: null });
      files.set(file.id, file);
      added.push(file);
      if (file.head.cwd && !cwds.has(file.head.cwd)) { cwds.add(file.head.cwd); grew = true; }
    }
    if (grew) {
      const next = buildContext(cwds, home, connectors, paths);
      const shape = c => JSON.stringify([[...c.containers].sort(), [...c.repos].sort(), [...c.districts].sort()]);
      if (shape(next) !== shape(ctx)) markAll();
      ctx = next;
    }
    return added;
  }

  // A repo that was never a working directory is still known once tools point into it often enough.
  function referencedRepos() {
    const uses = new Map();
    for (const f of files.values()) {
      for (const e of f.data.events) {
        if (e.ref?.startsWith('p:') && !e.ref.includes('\n')) uses.set(e.ref.slice(2), (uses.get(e.ref.slice(2)) ?? 0) + 1);
      }
    }
    return [...uses].filter(([, n]) => n >= 3).map(([path]) => path);
  }

  function flush(announce) {
    const learned = learnLocalIds(files.values());
    const changed = new Set([...learned].filter(([k, v]) => localIds.get(k) !== v).map(([k]) => k));
    localIds = learned;
    if (changed.size) {
      for (const f of files.values()) if (f.data.events.some(e => e.k === 'msg' && changed.has(e.x.to))) dirty.add(f.rootId);
    }
    if (!dirty.size) return;
    const byRoot = new Map([...dirty].map(id => [id, []]));
    for (const f of files.values()) byRoot.get(f.rootId)?.push(f);
    dirty.clear();

    const stale = new Set();
    const oldIds = new Set();
    const before = new Map();
    let added = [];
    for (const [rootId, members] of byRoot) {
      const old = families.get(rootId);
      for (const e of old?.events ?? []) { stale.add(e); oldIds.add(e.id); }
      for (const a of old?.agents ?? []) { before.set(a.id, JSON.stringify(a)); agents.delete(a.id); }
      const next = linkFamily(members, { ctx, localIds, now: now() });
      families.set(rootId, next);
      for (const a of next.agents) agents.set(a.id, a);
      for (const e of next.events) added.push(e);
    }
    added.sort((a, b) => a.t - b.t);
    events = mergeByTime(stale.size ? events.filter(e => !stale.has(e)) : events, added);
    derived = null;
    if (!announce) return;
    const newEvents = added.filter(e => !oldIds.has(e.id));
    const { agents: views, places } = view();
    const newAgents = views.filter(a => byRoot.has(a.rootId) && before.get(a.id) !== JSON.stringify(agents.get(a.id)));
    if (!newEvents.length && !newAgents.length) return;
    const touched = new Set([...newEvents.map(e => e.p), ...newAgents.map(a => a.place)]);
    store.emit('batch', { events: newEvents, agents: newAgents, places: places.filter(p => touched.has(p.id)) });
  }

  function view() {
    if (derived) return derived;
    const places = new Map(SPECIAL_PLACES.map(p => [p.id, { ...p, weight: 0, last: 0 }]));
    const place = id => places.get(id) ?? places.set(id, { ...placeInfo(id, ctx), weight: 0, last: 0 }).get(id);
    const sent = new Map();
    const received = new Map();
    for (const e of events) {
      if (e.p) {
        const p = place(e.p);
        p.weight++;
        p.last = Math.max(p.last, e.t);
      }
      if (e.k !== 'msg' && e.k !== 'report') continue;
      sent.set(e.a, (sent.get(e.a) ?? 0) + 1);
      if (e.o) received.set(e.o, (received.get(e.o) ?? 0) + 1);
    }
    for (const a of agents.values()) place(a.place);
    for (const p of places.values()) p.name = redact(p.name);
    derived = {
      places: [...places.values()],
      agents: [...agents.values()].map(a => ({ ...a, sent: sent.get(a.id) ?? 0, received: received.get(a.id) ?? 0 })),
    };
    return derived;
  }

  const sessionCount = list => new Set(list.map(f => f.rootId)).size;
  const expect = added => { for (const file of added) unread.set(file.rootId, (unread.get(file.rootId) ?? 0) + 1); };
  const wasRead = file => {
    const left = unread.get(file.rootId) - 1;
    if (left) unread.set(file.rootId, left);
    else unread.delete(file.rootId);
  };
  store.indexing = () => ({ done: total - unread.size, total, ready });
  const progress = () => store.emit('index', store.indexing());

  store.index = () => exclusive(async () => {
    if (dataDir) await mkdir(join(dataDir, 'files'), { recursive: true }).catch(() => { cacheOk = false; });
    else cacheOk = false;
    const { found, journals } = await discover(root);
    expect(found);
    total = sessionCount(found);
    progress();
    const added = await register(found);
    // Copies in other session folders were left out, so the count starts again from what is really read.
    unread.clear();
    expect(added);
    total = sessionCount(added);
    for (const file of added) file.order = (await statOf(file.path))?.mtimeMs ?? 0;
    added.sort((a, b) => b.order - a.order);
    progress();
    let flushed = Date.now();
    for (const file of added) {
      await readSidecars(file);
      if (await load(file)) dirty.add(file.rootId);
      wasRead(file);
      if (Date.now() - flushed > FLUSH_MS) {
        flush(false);
        progress();
        flushed = Date.now();
      }
      await tick();
    }
    await readJournals(journals);
    paths = referencedRepos();
    ctx = buildContext(cwds, home, connectors, paths);
    markAll();
    ready = true;
    flush(false);
    progress();
  });

  async function refresh(file) {
    const info = await statOf(file.path);
    if (!info || (info.size === file.size && info.mtimeMs === file.mtime)) return;
    if (info.size < file.offset) {
      file.data = createFileData();
      file.offset = 0;
      file.seen = null;
    }
    file.size = info.size;
    file.mtime = info.mtimeMs;
    try {
      if (await readAppended(file)) {
        dirty.add(file.rootId);
        file.unsaved = true;
      }
    } catch {
      console.error('a transcript could not be read');
    }
  }

  store.poll = () => exclusive(async () => {
    for (const file of files.values()) if (now() - file.mtime < HOT_MS) await refresh(file);
    flush(true);
  });

  store.scan = () => exclusive(async () => {
    const { found, journals } = await discover(root);
    const added = await register(found);
    expect(added);
    total = sessionCount([...files.values()]);
    for (const file of added) {
      await readSidecars(file);
      if (await load(file)) dirty.add(file.rootId);
      wasRead(file);
    }
    // Polling covers recent files only, so this is where a resumed old session is noticed.
    for (const file of files.values()) {
      await refresh(file);
      if (now() - file.mtime < HOT_MS) await readSidecars(file);
      if (file.unsaved) await saveCache(file);
    }
    await readJournals(journals);
    flush(true);
  });

  // "ended" and the closing report of a workflow agent depend on how long it has been quiet.
  store.settle = () => exclusive(async () => {
    for (const a of agents.values()) if (a.kind === 'subagent' && !a.ended) dirty.add(a.rootId);
    flush(true);
  });

  store.start = async () => {
    await store.index();
    const every = (ms, task) => {
      let running = false;
      const timer = setInterval(async () => {
        if (running) return;
        running = true;
        try { await task(); } catch { console.error('refreshing transcripts failed'); }
        running = false;
      }, ms);
      timers.push(timer);
    };
    every(1500, store.poll);
    every(10000, store.scan);
    every(60000, store.settle);
  };
  store.stop = () => { timers.forEach(clearInterval); timers = []; };

  store.state = () => ({ now: now(), indexing: store.indexing(), places: view().places, agents: view().agents });

  const range = (from, to) => events.slice(
    Number.isFinite(from) ? lowerBound(events, from) : 0,
    Number.isFinite(to) ? lowerBound(events, to + 1) : events.length,
  );

  store.events = ({ from, to, limit = 20000, agent } = {}) => {
    let out = range(from, to);
    if (agent) out = out.filter(e => e.a === agent || e.o === agent);
    const max = Math.min(Math.max(1, Math.floor(limit) || 20000), 50000);
    return { events: out.slice(-max), truncated: out.length > max };
  };

  store.density = ({ from, to, buckets = 120 } = {}) => {
    const start = Number.isFinite(from) ? from : events[0]?.t ?? 0;
    const end = Number.isFinite(to) ? to : events.at(-1)?.t ?? start;
    const count = Math.min(Math.max(1, Math.floor(buckets) || 120), 600);
    const out = Array.from({ length: count }, () => ({ n: 0, talk: 0 }));
    const width = Math.max(1, end - start);
    for (const e of range(start, end)) {
      const bucket = out[Math.min(count - 1, Math.floor(((e.t - start) / width) * count))];
      bucket.n++;
      if (e.k === 'spawn' || e.k === 'msg' || e.k === 'report') bucket.talk++;
    }
    return { from: start, to: end, buckets: out };
  };

  store.insights = ({ from, to } = {}) => buildInsights({
    events: range(from, to), agents: new Map(view().agents.map(a => [a.id, a])),
    placeName: id => redact(placeInfo(id, ctx).name),
    from: Number.isFinite(from) ? from : -Infinity, to: Number.isFinite(to) ? to : Infinity,
  });

  // Only offsets the parser turned into an event can be read back.
  store.body = async id => {
    const match = EVENT_ID.exec(id ?? '');
    if (!match) return null;
    const [, agentId, offset, index] = [match[0], match[1], Number(match[2]), Number(match[3])];
    const file = files.get(agentId);
    if (!file) return null;
    const known = index === WORKFLOW_SPAWN
      ? file.workflow && file.data.head?.off === offset
      : file.data.events.some(e => e.off === offset && (e.idx === index || (e.k === 'say' && e.idx + FINAL_REPORT === index) || (e.x?.file && e.idx + FILE_NOTE === index)));
    if (!known) return null;
    try {
      const record = JSON.parse(await readLine(file.path, offset));
      return redact(bodyAt(record, index % FINAL_REPORT)).slice(0, MAX_BODY);
    } catch {
      return null;
    }
  };

  return store;
}
