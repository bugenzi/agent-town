export const SPECIAL_PLACES = [
  ['lounge', 'Lounge'], ['library', 'Library'], ['web', 'Web'], ['home', 'Home'], ['docker', 'Docker'],
].map(([k, name]) => ({ id: `special:${k}`, kind: 'special', name, district: null }));

const CODE_DIRS = new Set(['Documents', 'Projects', 'code', 'dev', 'src', 'repos', 'work']);
const PERSONAL = new Set(['Downloads', 'Desktop', 'Library', 'Movies', 'Music', 'Pictures', 'Applications', 'Public']);
const IN_REPO = new Set(['client', 'server', 'src', 'functions', 'docs', 'test', 'tests', 'scripts', 'lib', 'packages', 'apps', 'app',
  'web', 'api', 'infra', 'config', 'dist', 'build', 'tools', 'examples', 'public', 'node_modules', 'suites']);
const FILE_TOOLS = new Set(['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'NotebookRead', 'Glob', 'Grep', 'LS']);
const WEB_SERVERS = new Set(['claude-in-chrome', 'Claude_Browser', 'Claude_Preview', 'Control_Chrome', 'computer-use']);
const INTERNAL_SERVER = /^(ccd_|visualize$|terminal$|scheduled-tasks$|mcp-registry$|easel$|t3-code$)/;
const SERVICE_NAMES = { github: 'GitHub', linear: 'Linear', sentry: 'Sentry', figma: 'Figma', trello: 'Trello', 'claude-artifacts': 'Claude Artifacts' };
const MAX_SEGMENTS = 10;

const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function join(cwd, path) {
  if (path.startsWith('/') || path === '~' || path.startsWith('~/')) return path;
  return cwd ? `${cwd}/${path}` : null;
}

function shorten(path) {
  const out = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
    else if (!part && !out.length) out.push('');
  }
  return out.slice(0, MAX_SEGMENTS).join('/');
}

// The last segment of a file path is not a folder, so it must never become a repo name.
const dirOf = path => (/\/[^/]*\.[A-Za-z0-9]{1,8}$/.test(path) && !/\/\.worktrees\/[^/]+$/.test(path) ? path.slice(0, path.lastIndexOf('/')) || '/' : path);

const ref = paths => {
  const list = [...new Set(paths.filter(Boolean).map(p => shorten(dirOf(p))))].filter(Boolean);
  return list.length ? `p:${list.join('\n')}` : null;
};

function bashRef(command, cwd) {
  const text = command.slice(0, 4000);
  const commands = text.split(/&&|\|\||;|\n|\|/).map(c => c.trim().replace(/^(?:[A-Za-z_]\w*=\S*\s+)+/, ''));
  if (commands.some(c => /^gh(\s|$)/.test(c))) return 'service:github';
  if (commands.some(c => /^docker(-compose)?(\s|$)/.test(c))) return 'special:docker';
  const found = [];
  const re = /(?:^|\s)(?:(?:cd|-C)\s+["']?([^\s"';&|<>()]+)|["'=]?((?:~\/|\/(?!\/))[^\s"';&|<>()]+))/g;
  for (let m; (m = re.exec(text)) && found.length < 4;) {
    const path = (m[1] ?? m[2]).replace(/[.,:]+$/, '');
    // Unexpanded variables and globs name no real folder.
    if (path && !path.startsWith('-') && !/[$`{}*?[\]\\]/.test(path)) found.push(join(cwd, path));
  }
  return ref([...found, cwd && `${cwd}/`]);
}

export function toolRef(name, input, cwd) {
  if (name === 'WebFetch' || name === 'WebSearch') return 'special:web';
  if (name.startsWith('mcp__')) {
    const server = name.split('__')[1] ?? '';
    if (WEB_SERVERS.has(server)) return 'special:web';
    return !server || INTERNAL_SERVER.test(server) ? null : `m:${server}`;
  }
  if (name === 'Bash') return typeof input?.command === 'string' ? bashRef(input.command, cwd) : null;
  if (!FILE_TOOLS.has(name)) return null;
  const path = input?.file_path ?? input?.path ?? input?.notebook_path;
  if (typeof path !== 'string' || !path) return ref([cwd && `${cwd}/`]);
  return ref([join(cwd, path)]);
}

function segmentsUnderHome(path, home) {
  let rest;
  if (path === '~' || path.startsWith('~/')) rest = path.slice(1);
  else if (home && (path === home || path.startsWith(`${home}/`))) rest = path.slice(home.length);
  else return null;
  const parts = rest.split('/').filter(Boolean);
  if (CODE_DIRS.has(parts[0])) parts.shift();
  return parts;
}

function foldName(name, repos) {
  let best = null;
  for (const repo of repos) {
    if (!name.startsWith(`${repo}-`) || (best && best.length >= repo.length)) continue;
    const rest = name.slice(repo.length);
    if (/^-(int|eng|org|pr|ctr|dat|doc)-?\d+/i.test(rest) || /^-\d{3,}(-|$)/.test(rest) || /(-wt|-worktree|-main-wt)$/.test(rest)) best = repo;
  }
  return best;
}

function resolve(path, ctx) {
  if (/\/\.claude\/projects\/[^/]+\/memory(\/|$)/.test(path)) return { id: 'special:library' };
  const worktree = path.indexOf('/.claude/worktrees/');
  if (worktree >= 0) path = path.slice(0, worktree);
  if (/(^|\/)\.claude(\/|$)/.test(path) || /^\/(private\/)?(tmp|var)(\/|$)/.test(path)) return null;
  const parts = segmentsUnderHome(path, ctx.home);
  if (!parts) return null;
  const at = parts.indexOf('.worktrees');
  if (at >= 0 && parts[at + 1]) {
    const name = parts[at + 1];
    let base = null;
    for (const repo of ctx.repos) if ((name === repo || name.startsWith(`${repo}-`)) && repo.length > (base?.length ?? 0)) base = repo;
    return repoPlace(base ?? name, ctx);
  }
  if (!parts.length || PERSONAL.has(parts[0]) || parts[0].startsWith('.')) return { id: 'special:home' };
  const contained = ctx.containers.has(parts[0]) && parts[1] && !parts[1].startsWith('.');
  const name = contained ? parts[1] : parts[0];
  // A path written as one folder name, the way transcripts are stored.
  if (name.startsWith('-')) return null;
  return { ...repoPlace(foldName(name, ctx.repos) ?? name, ctx), container: contained ? parts[0] : null };
}

function repoPlace(name) {
  return { id: `repo:${name}` };
}

export function buildContext(cwds, home, connectors = new Map(), paths = []) {
  home = (home ?? '').replace(/\/+$/, '');
  const ctx = { home, connectors, containers: new Set(), repos: new Set(), districts: new Map() };
  const children = new Map();
  const list = [];
  for (const cwd of cwds) {
    const worktree = cwd.indexOf('/.claude/worktrees/');
    const parts = segmentsUnderHome(worktree >= 0 ? cwd.slice(0, worktree) : cwd, home);
    if (!parts?.length) continue;
    list.push(cwd);
    const [top, child] = parts;
    if (child && !child.startsWith('.') && !IN_REPO.has(child)) {
      if (!children.has(top)) children.set(top, new Set());
      children.get(top).add(child);
    }
  }
  for (const [top, set] of children) if (set.size >= 3 && !PERSONAL.has(top) && !top.startsWith('.')) ctx.containers.add(top);

  // Known repos must exist before worktree copies can fold, so names are collected before districts.
  for (const cwd of list) {
    const found = resolve(cwd, ctx);
    if (found?.id.startsWith('repo:')) ctx.repos.add(found.id.slice(5));
  }
  // Shortest first, so that a ticket copy folds into its base before it could be taken for a repo.
  const named = paths.map(path => resolve(path, ctx)).filter(f => f?.id.startsWith('repo:')).map(f => f.id.slice(5));
  for (const name of named.sort((a, b) => a.length - b.length)) if (!foldName(name, ctx.repos)) ctx.repos.add(name);
  const votes = new Map();
  for (const cwd of list) {
    const found = resolve(cwd, ctx);
    if (!found?.container) continue;
    const byDistrict = votes.get(found.id) ?? votes.set(found.id, new Map()).get(found.id);
    byDistrict.set(found.container, (byDistrict.get(found.container) ?? 0) + 1);
  }
  for (const [id, byDistrict] of votes) ctx.districts.set(id, [...byDistrict].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]);
  return ctx;
}

export function placeFor(value, ctx) {
  if (!value) return null;
  if (value.startsWith('p:')) {
    for (const path of value.slice(2).split('\n')) {
      const found = resolve(path, ctx);
      if (found) return found.id;
    }
    return null;
  }
  if (value.startsWith('m:')) {
    const server = value.slice(2);
    const name = ctx.connectors.get(server) ?? (/^[0-9a-f]{8}-/.test(server) ? server.slice(0, 8) : server);
    return `service:${slug(name.replace(/^claude[_-]ai[_-]/i, ''))}`;
  }
  return value;
}

export function placeInfo(id, ctx) {
  const special = SPECIAL_PLACES.find(p => p.id === id);
  if (special) return { ...special };
  const cut = id.indexOf(':');
  const kind = id.slice(0, cut);
  const key = id.slice(cut + 1);
  if (kind === 'repo') return { id, kind, name: key, district: ctx.districts.get(id) ?? null };
  const connector = [...ctx.connectors.values()].find(n => slug(n) === key);
  return { id, kind, name: connector ?? SERVICE_NAMES[key] ?? key, district: null };
}
