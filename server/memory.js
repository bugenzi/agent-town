import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { redact } from './redact.js';

// Ids are matched against what a directory listing returns, so a query string never becomes a path.
const ITEM_ID = /^([A-Za-z0-9._-]+)~([^/\\~]+\.md)$/;

export function projectName(dir, home) {
  const prefix = (home ?? '').replace(/[^A-Za-z0-9]/g, '-');
  const rest = prefix && dir.startsWith(prefix) ? dir.slice(prefix.length) : dir;
  return rest.replace(/^-+/, '').replace(/^(Documents|Projects|code|dev|src|repos|work)(-|$)/, '') || '~';
}

const list = async dir => {
  try { return await readdir(dir, { withFileTypes: true }); } catch { return []; }
};

const notes = async (root, project) => (await list(join(root, project, 'memory')))
  .filter(e => e.isFile() && e.name.endsWith('.md') && e.name !== 'MEMORY.md')
  .map(e => e.name);

const field = (front, key) => {
  const match = new RegExp(`^[ \\t]*${key}:[ \\t]*(.+)$`, 'm').exec(front);
  return match ? match[1].trim().replace(/^(["'])(.*)\1$/, '$2') : null;
};

function describe(project, file, source, modified) {
  const front = /^---\n([\s\S]*?)\n---/.exec(source);
  const head = front?.[1] ?? '';
  const body = front ? source.slice(front[0].length) : source;
  const clean = (value, max) => redact(value).slice(0, max);
  return {
    id: `${project}~${file}`,
    name: clean(field(head, 'name') ?? file.slice(0, -3), 120),
    description: clean(field(head, 'description') ?? '', 300),
    type: clean(field(head, 'type') ?? 'note', 40),
    modified,
    words: body.split(/\s+/).filter(Boolean).length,
    links: [...new Set([...redact(body).matchAll(/\[\[([^\]\n|]{1,120})(?:\|[^\]\n]*)?\]\]/g)].map(m => m[1].trim()))],
  };
}

export async function readMemory(root, home) {
  const shelves = new Map();
  for (const entry of await list(root)) {
    if (!entry.isDirectory()) continue;
    const items = [];
    for (const file of await notes(root, entry.name)) {
      const path = join(root, entry.name, 'memory', file);
      try {
        items.push(describe(entry.name, file, await readFile(path, 'utf8'), Math.round((await stat(path)).mtimeMs)));
      } catch { /* a note can disappear between the listing and the read */ }
    }
    if (items.length) {
      // A project can have been opened from two folders. Its notes belong together.
      const name = redact(projectName(entry.name, home));
      if (!shelves.has(name)) shelves.set(name, { id: entry.name, name, items: [] });
      shelves.get(name).items.push(...items);
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  const projects = [...shelves.values()].sort(byName);
  for (const project of projects) project.items.sort(byName);
  return { projects };
}

export async function readMemoryItem(root, id) {
  const match = ITEM_ID.exec(id ?? '');
  if (!match) return null;
  const [, project, file] = match;
  if (!(await list(root)).some(e => e.isDirectory() && e.name === project)) return null;
  if (!(await notes(root, project)).includes(file)) return null;
  const source = await readFile(join(root, project, 'memory', file), 'utf8');
  return { id, name: describe(project, file, source, 0).name, text: redact(source).slice(0, 100000) };
}
