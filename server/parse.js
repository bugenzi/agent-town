import { createHash } from 'node:crypto';
import { redact } from './redact.js';
import { toolRef } from './places.js';

// Attachment and request lines are most of the bytes, so lines are tested before they are decoded.
const MARKERS = ['"type":"user"', '"type":"assistant"', '"type":"custom-title"', '"type":"agent-name"'].map(m => Buffer.from(m));
const CONNECTOR_MARK = Buffer.from('This connector is named');
const CONNECTOR = /## ([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\\+n)+This connector is named \\+"([^"\\]{1,60})\\+"/g;
const HUMAN = new Set(['human', 'voice-call']);
const SPAWNERS = new Set(['Agent', 'Task']);
const WRITERS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
// A workflow agent is first shown the user's request, with the time it was typed, and then gets its own task.
const RELAYED = '[Workflow harness — user request]';
const COMPUTED = /^\[Workflow harness — computed task\][\s\S]*?The computed task text follows:\n/;

export const createFileData = () => ({
  events: [], peers: [], connectors: [], seen: [], head: null, cwd: null, lastCwd: null, model: null,
  tools: 0, tokensOut: 0, start: null, last: null, title: null, firstPrompt: null, entrypoint: null, msgId: null, msgOut: 0, doneId: null,
});

const taskText = text => (COMPUTED.test(text) ? text.replace(COMPUTED, '').replace(/^ {2}/gm, '') : text);

export function cleanPrompt(text) {
  return taskText(text)
    .replace(/<(system-reminder|local-command-stdout|local-command-stderr|local-command-caveat|ide_opened_file|ide_selection|command-message|task-notification)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<command-(name|args)>([\s\S]*?)<\/command-\1>/g, '$2 ')
    .replace(/<\/?pasted_content\b[^>]*>/g, ' ')
    .trim();
}

export const short = (text, max = 160) => redact(String(text ?? '').slice(0, 4000)).replace(/\s+/g, ' ').trim().slice(0, max);

const bodyKey = text => {
  const start = String(text ?? '').trim().slice(0, 80);
  return start.length < 16 ? null : createHash('sha1').update(start).digest('base64url').slice(0, 12);
};

const textOf = content => {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(b => b?.type === 'text').map(b => b.text).join('\n');
};

const tag = (text, name) => {
  const open = text.indexOf(`<${name}>`);
  if (open < 0) return null;
  const close = text.lastIndexOf(`</${name}>`);
  return close < 0 ? null : text.slice(open + name.length + 2, close).trim();
};

const messageText = input => {
  const value = input?.message ?? input?.content ?? '';
  return typeof value === 'string' ? value : JSON.stringify(value);
};

// One line for a report that is an object: its own summary when it has one, else its fields. Repo and raw output say little.
function gist(input) {
  for (const key of ['summary', 'message', 'text']) if (typeof input[key] === 'string' && input[key].trim()) return input[key];
  const parts = [];
  for (const [key, value] of Object.entries(input)) {
    if (key === 'repo' || key === 'output_tail' || value === null) continue;
    const list = Array.isArray(value);
    if (!list && typeof value === 'object') continue;
    const shown = !list ? value : value.length && value.every(v => typeof v === 'string') ? value.join('; ') : value.length;
    parts.push(`${key.replace(/_/g, ' ')}: ${shown}`);
  }
  return parts.join(', ') || JSON.stringify(input);
}

const basename = path => String(path).replace(/\/+$/, '').split('/').pop();

function activity(name, input) {
  const shown = name.startsWith('mcp__') ? name.split('__').slice(2).join('__') : name;
  let detail = '';
  const path = input?.file_path ?? input?.notebook_path;
  if (path) detail = basename(path);
  else if (name === 'Bash') detail = input?.description || input?.command || '';
  else if (name === 'WebFetch') detail = String(input?.url ?? '').replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0];
  else detail = input?.pattern ?? input?.query ?? input?.skill ?? input?.subject ?? '';
  return { tool: short(shown, 60), s: short(`${shown} ${String(detail).slice(0, 300)}`, 80) };
}

// The path itself stays out of the index. The hash is enough to see that two agents touched the same file.
function touched(name, input) {
  const path = input?.file_path ?? input?.notebook_path;
  if (typeof path !== 'string' || !path || (name !== 'Read' && !WRITERS.has(name))) return null;
  return { file: createHash('sha1').update(path).digest('base64url').slice(0, 12), wrote: WRITERS.has(name), name: short(basename(path), 80) };
}

export function bodyAt(record, index) {
  const content = record?.message?.content;
  if (record?.type === 'user') {
    const block = Array.isArray(content) ? content[index] : null;
    if (block?.type === 'tool_result') return textOf(block.content);
    const text = textOf(content);
    return record.origin?.kind === 'task-notification' ? tag(text, 'result') ?? tag(text, 'summary') ?? '' : cleanPrompt(text);
  }
  if (record?.type !== 'assistant' || !Array.isArray(content)) return '';
  const block = content[index];
  if (block?.type === 'text') return block.text;
  if (block?.type !== 'tool_use') return '';
  const input = block.input ?? {};
  if (block.name === 'SendMessage' || block.name === 'SubagentHandback') return messageText(input);
  if (SPAWNERS.has(block.name)) return String(input.prompt ?? '');
  if (block.name === 'StructuredOutput') return JSON.stringify(input, null, 1);
  return String(input.command ?? input.file_path ?? input.notebook_path ?? input.pattern ?? input.query ?? input.url ?? input.description ?? '');
}

function add(data, t, k, off, idx, fields = {}) {
  data.events.push({ t, k, off, idx, s: '', n: 0, tool: null, ref: null, x: null, ...fields });
}

function onUser(data, r, t, off, opts) {
  const content = r.message?.content;
  const kind = r.origin?.kind;
  const blocks = Array.isArray(content) ? content : [];
  const results = blocks.some(b => b?.type === 'tool_result');

  if (!data.head) {
    const raw = textOf(content);
    if (raw && !results) data.head = { off, n: taskText(raw).length, s: short(cleanPrompt(raw)) };
  }
  if (kind === 'peer') {
    const from = String(r.origin.from ?? '');
    const key = bodyKey(r.origin.body);
    if (from.startsWith('local_') && key) data.peers.push([from, key, t]);
    return;
  }
  if (kind === 'task-notification') {
    const text = textOf(content);
    const use = tag(text, 'tool-use-id');
    if (!use) return;
    const body = tag(text, 'result') ?? tag(text, 'summary') ?? '';
    add(data, t, 'report', off, 0, { s: short(body), n: body.length, x: { form: 3, use, agent: tag(text, 'task-id') } });
    return;
  }
  if (results) {
    const done = r.toolUseResult;
    if (done?.status !== 'completed' || done.handback === 'send' || !done.agentId) return;
    blocks.forEach((b, i) => {
      if (b?.type !== 'tool_result') return;
      const body = textOf(b.content);
      add(data, t, 'report', off, i, { s: short(body), n: body.length, x: { form: 2, use: b.tool_use_id, agent: String(done.agentId) } });
    });
    return;
  }
  if (!opts.sessionId || r.isSidechain || r.isCompactSummary) return;
  if (kind ? !HUMAN.has(kind) : r.isMeta) return;
  const text = cleanPrompt(textOf(content));
  if (!text) return;
  const s = short(text);
  data.firstPrompt ??= s;
  add(data, t, 'prompt', off, 0, { s, n: text.length });
}

function onAssistant(data, r, t, off) {
  const m = r.message ?? {};
  if (m.model && m.model !== '<synthetic>') data.model = short(m.model, 60);
  const out = m.usage?.output_tokens ?? 0;
  if (!m.id || m.id !== data.msgId) {
    data.tokensOut += out;
    data.msgId = m.id ?? null;
    data.msgOut = out;
  } else if (out > data.msgOut) {
    data.tokensOut += out - data.msgOut;
    data.msgOut = out;
  }
  const blocks = Array.isArray(m.content) ? m.content : [];
  blocks.forEach((b, i) => {
    if (b?.type === 'text') {
      if (b.text?.trim()) add(data, t, 'say', off, i, { s: short(b.text), n: b.text.length });
      return;
    }
    if (b?.type !== 'tool_use') return;
    data.tools++;
    const input = b.input ?? {};
    if (SPAWNERS.has(b.name)) {
      add(data, t, 'spawn', off, i, {
        s: short(input.description ?? input.prompt), n: String(input.prompt ?? '').length, tool: b.name,
        x: { use: b.id, name: input.name ? short(input.name, 80) : null, type: input.subagent_type ? short(input.subagent_type, 60) : null },
      });
    } else if (b.name === 'SendMessage') {
      const body = messageText(input);
      const to = short(input.to ?? input.recipient, 120);
      add(data, t, 'msg', off, i, { s: short(input.summary || body), n: body.length, tool: b.name, x: { to, key: bodyKey(body) } });
    } else if (b.name === 'SubagentHandback' || b.name === 'StructuredOutput') {
      const body = bodyAt(r, i);
      const own = b.name === 'SubagentHandback';
      add(data, t, 'report', off, i, { s: short(own ? body : gist(input)), n: body.length, tool: b.name, x: { form: own ? 1 : 4 } });
    } else {
      add(data, t, 'tool', off, i, { ...activity(b.name, input), ref: toolRef(b.name, input, r.cwd ?? data.lastCwd), x: touched(b.name, input) });
    }
  });
  if (m.stop_reason === 'end_turn' && (!m.id || data.doneId !== m.id)) {
    data.doneId = m.id ?? null;
    add(data, t, 'done', off, blocks.length);
  }
}

export function createSeen(data) {
  return new Set(data.seen);
}

function parseLine(data, line, off, opts, seen) {
  if (line.includes(CONNECTOR_MARK)) {
    for (const [, id, name] of line.toString().matchAll(CONNECTOR)) {
      if (!data.connectors.some(c => c[0] === id)) data.connectors.push([id, short(name, 60)]);
    }
  }
  if (!MARKERS.some(m => line.includes(m))) return;
  let r;
  try { r = JSON.parse(line.toString()); } catch { return; }
  if (opts.sessionId && r.sessionId && r.sessionId !== opts.sessionId && opts.sessionExists(r.sessionId)) return;
  if (r.type === 'custom-title' || r.type === 'agent-name') {
    const title = r.customTitle ?? r.agentName;
    if (title) data.title = short(title, 200);
    return;
  }
  if (r.type !== 'user' && r.type !== 'assistant') return;
  const t = Date.parse(r.timestamp);
  if (!Number.isFinite(t)) return;
  if (!opts.sessionId && r.type === 'user' && textOf(r.message?.content).startsWith(RELAYED)) return;
  if (r.uuid) {
    const id = parseInt(r.uuid.slice(0, 8) + r.uuid.slice(-8), 16);
    if (seen.has(id)) return;
    seen.add(id);
    data.seen.push(id);
  }
  if (r.cwd) { data.cwd ??= r.cwd; data.lastCwd = r.cwd; }
  if (r.entrypoint) data.entrypoint ??= short(r.entrypoint, 40);
  data.start = data.start === null ? t : Math.min(data.start, t);
  data.last = data.last === null ? t : Math.max(data.last, t);
  if (r.type === 'user') onUser(data, r, t, off, opts);
  else onAssistant(data, r, t, off);
}

// Parses the complete lines of `buf`, which starts at byte `base` of the file, and returns the offset after the last one.
export function parseChunk(data, buf, base, opts, seen = createSeen(data)) {
  let start = 0;
  for (let nl; (nl = buf.indexOf(10, start)) >= 0; start = nl + 1) {
    parseLine(data, buf.subarray(start, nl), base + start, opts, seen);
  }
  return base + start;
}
