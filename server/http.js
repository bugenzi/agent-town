import { createServer as createHttpServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { readMemory, readMemoryItem } from './memory.js';

const HOST = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;
const PING_MS = 20000;
const MAX_BACKLOG = 8 * 1024 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};
const HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
  'cache-control': 'no-store',
};

const send = (res, status, type, body) => {
  res.writeHead(status, { ...HEADERS, 'content-type': type, 'content-length': Buffer.byteLength(body) });
  res.end(body);
};
const json = (res, value, status = 200) => send(res, status, TYPES['.json'], JSON.stringify(value));
const fail = (res, status, message) => json(res, { error: message }, status);

const number = (query, key) => {
  const value = query.get(key);
  const n = value ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

async function serveFile(res, webRoot, rawPath) {
  let path;
  try { path = decodeURIComponent(rawPath); } catch { return fail(res, 400, 'bad path'); }
  if (path.includes('\0') || path.includes('\\') || path.split('/').includes('..')) return fail(res, 403, 'path not allowed');
  const file = join(webRoot, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(webRoot + sep)) return fail(res, 403, 'path not allowed');
  try {
    send(res, 200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch {
    fail(res, 404, 'not found');
  }
}

function createStream(store, batchMs) {
  const clients = new Set();
  let pending = null;
  let timer = null;
  const write = chunk => {
    for (const res of clients) {
      // A client that stopped reading is dropped, and reconnects by itself.
      if (res.writableLength > MAX_BACKLOG) res.destroy();
      else res.write(chunk);
    }
  };
  const emit = (event, data) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const flush = () => {
    timer = null;
    const batch = pending;
    pending = null;
    if (batch) emit('batch', { events: batch.events, agents: [...batch.agents.values()], places: [...batch.places.values()] });
  };
  store.on('index', progress => { if (clients.size) emit('index', progress); });
  store.on('batch', batch => {
    if (!clients.size) return;
    pending ??= { events: [], agents: new Map(), places: new Map() };
    for (const e of batch.events) pending.events.push(e);
    for (const a of batch.agents) pending.agents.set(a.id, a);
    for (const p of batch.places) pending.places.set(p.id, p);
    timer ??= setTimeout(flush, batchMs).unref();
  });
  setInterval(() => write(': ping\n\n'), PING_MS).unref();
  return (req, res) => {
    res.writeHead(200, { ...HEADERS, 'content-type': 'text/event-stream; charset=utf-8', connection: 'keep-alive' });
    res.write('retry: 2000\n\n');
    res.write(`event: index\ndata: ${JSON.stringify(store.indexing())}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
  };
}

export function createServer(store, { webRoot, claudeRoot, home, batchMs = 500 }) {
  const root = resolve(webRoot);
  const stream = createStream(store, batchMs);

  const routes = {
    '/healthz': (req, res) => json(res, { ok: true }),
    '/api/state': (req, res) => json(res, store.state()),
    '/api/events': (req, res, q) => json(res, store.events({
      from: number(q, 'from'), to: number(q, 'to'), limit: number(q, 'limit'), agent: q.get('agent') || undefined,
    })),
    '/api/density': (req, res, q) => json(res, store.density({ from: number(q, 'from'), to: number(q, 'to'), buckets: number(q, 'buckets') })),
    '/api/insights': (req, res, q) => json(res, store.insights({ from: number(q, 'from'), to: number(q, 'to') })),
    '/api/body': async (req, res, q) => {
      const text = await store.body(q.get('id'));
      return text === null ? fail(res, 404, 'no such event') : json(res, { text });
    },
    '/api/memory': async (req, res) => json(res, await readMemory(claudeRoot, home)),
    '/api/memory/item': async (req, res, q) => {
      const item = await readMemoryItem(claudeRoot, q.get('id'));
      return item ? json(res, item) : fail(res, 404, 'no such note');
    },
    '/api/stream': stream,
  };

  return createHttpServer(async (req, res) => {
    try {
      if (!HOST.test(req.headers.host ?? '')) return fail(res, 403, 'host not allowed');
      if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'only GET is supported');
      // The raw path is used on purpose: parsing it as a URL would fold "..", which must be refused.
      const cut = req.url.indexOf('?');
      const path = cut < 0 ? req.url : req.url.slice(0, cut);
      const query = new URLSearchParams(cut < 0 ? '' : req.url.slice(cut + 1));
      if (routes[path]) return await routes[path](req, res, query);
      if (path.startsWith('/api/')) return fail(res, 404, 'not found');
      await serveFile(res, root, path);
    } catch {
      console.error('a request failed');
      if (!res.headersSent) fail(res, 500, 'request failed');
      else res.destroy();
    }
  });
}
