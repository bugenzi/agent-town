import test from 'node:test';
import assert from 'node:assert/strict';
import { toolRef, buildContext, placeFor, placeInfo, SPECIAL_PLACES } from '../../server/places.js';

const home = '/Users/sam';
const d = p => `${home}/Documents/${p}`;
const ctx = buildContext([
  d('acme/shop'), d('acme/billing'), d('acme/mail'), d('acme/shop'),
  d('solo'), d('solo/src'), d('solo/test'), d('solo/docs'),
  d('other/shop'), d('other/x1'), d('other/x2'), d('canvas'), d('canvas-translations'),
], home);
const at = p => placeFor(`p:${p}`, ctx);

test('a folder of repos is a container and the repo is the next segment', () => {
  assert.equal(at(d('acme/shop/src/a.js')), 'repo:shop');
  assert.equal(at(d('acme')), 'repo:acme');
  assert.equal(placeInfo('repo:shop', ctx).district, 'acme');
  assert.equal(at(d('acme/new-thing/a.js')), 'repo:new-thing');
});
test('in-repo folder names do not make a container', () => {
  assert.equal(at(d('solo/src/a.js')), 'repo:solo');
  assert.equal(placeInfo('repo:solo', ctx).district, null);
});
test('common code folders after home are dropped', () => {
  assert.equal(at(`${home}/code/tool/x.js`), 'repo:tool');
  assert.equal(at('~/Projects/tool'), 'repo:tool');
});
test('memory is the library, other scratch paths keep the agent where it is', () => {
  assert.equal(at(`${home}/.claude/projects/-x/memory/note.md`), 'special:library');
  for (const p of [`${home}/.claude/settings.json`, '/tmp/a', '/private/tmp/a', '/var/x', '/dev/null', '/usr/bin/env']) assert.equal(at(p), null, p);
});
test('home itself and personal folders are home', () => {
  assert.equal(at(home), 'special:home');
  assert.equal(at(`${home}/Downloads/a.pdf`), 'special:home');
  assert.equal(placeFor(toolRef('Read', { file_path: d('notes.md') }, ''), ctx), 'special:home');
});
test('worktrees fold into the base repo', () => {
  assert.equal(at(d('acme/shop/.claude/worktrees/wt-1/src')), 'repo:shop');
  assert.equal(at(d('acme/.worktrees/shop-fix-thing')), 'repo:shop');
  assert.equal(at(d('.worktrees/unknown-branch')), 'repo:unknown-branch');
  for (const n of ['shop-int-123', 'shop-eng42', 'shop-1234-cleanup', 'shop-x-wt', 'shop-y-worktree', 'shop-main-wt', 'shop-pr-7']) {
    assert.equal(at(d(`acme/${n}`)), 'repo:shop', n);
  }
  assert.equal(at(d('canvas-translations/a')), 'repo:canvas-translations');
});
test('the same repo name in two containers is one place in the busier district', () => {
  assert.equal(at(d('other/shop')), 'repo:shop');
  assert.equal(placeInfo('repo:shop', ctx).district, 'acme');
});
test('file tools use their path', () => {
  assert.equal(toolRef('Read', { file_path: d('acme/shop/a.js') }, d('acme')), `p:${d('acme/shop')}`);
  assert.equal(placeFor(toolRef('Grep', { pattern: 'x' }, d('acme/mail')), ctx), 'repo:mail');
  assert.equal(placeFor(toolRef('Glob', { path: 'billing' }, d('acme')), ctx), 'repo:billing');
});
test('bash picks gh, docker, a path, then cwd', () => {
  const run = (command, cwd = d('acme/mail')) => placeFor(toolRef('Bash', { command }, cwd), ctx);
  assert.equal(run('gh pr view 1'), 'service:github');
  assert.equal(run('cd /tmp && gh api x'), 'service:github');
  assert.equal(run('docker compose up'), 'special:docker');
  assert.equal(run(`cd ${d('acme/shop')} && npm test`), 'repo:shop');
  assert.equal(run('git -C ~/Documents/acme/billing status'), 'repo:billing');
  assert.equal(run('cat /dev/null; ls'), 'repo:mail');
  assert.equal(run('ls', '/tmp'), null);
});
test('web tools and browser servers are the web room, other MCP are services', () => {
  assert.equal(toolRef('WebFetch', {}, ''), 'special:web');
  assert.equal(toolRef('mcp__Claude_Browser__navigate', {}, ''), 'special:web');
  assert.equal(toolRef('mcp__claude-in-chrome__computer', {}, ''), 'special:web');
  assert.equal(placeFor(toolRef('mcp__sentry__whoami', {}, ''), ctx), 'service:sentry');
  const named = buildContext([], home, new Map([['1a2b3c4d-0000-0000-0000-000000000000', 'Linear']]));
  assert.equal(placeFor(toolRef('mcp__1a2b3c4d-0000-0000-0000-000000000000__List', {}, ''), named), 'service:linear');
  assert.equal(placeInfo('service:linear', named).name, 'Linear');
});
test('internal tools and servers are nowhere', () => {
  for (const n of ['mcp__ccd_session__x', 'mcp__visualize__x', 'mcp__terminal__x', 'mcp__easel__chart', 'Skill', 'TodoWrite', 'TaskUpdate', 'StructuredOutput']) {
    assert.equal(toolRef(n, {}, d('solo')), null, n);
  }
});
test('the special places always exist', () => {
  assert.deepEqual(SPECIAL_PLACES.map(p => p.id).sort(), ['special:docker', 'special:home', 'special:library', 'special:lounge', 'special:web']);
});
test('shell variables and globs in commands are not repo names', () => {
  const run = command => placeFor(toolRef('Bash', { command }, d('acme/mail')), ctx);
  for (const c of ['cd $S && ls', 'cd ~/Documents/acme/$repo', 'cat ~/Documents/{shop,billing}/a', 'ls ~/Documents/*/src', 'cd -- && ls']) assert.equal(run(c), 'repo:mail', c);
  assert.equal(run(`cat ${d('acme/shop')}. `), 'repo:shop');
});
test('repos seen only through file paths let their ticket copies fold', () => {
  const seen = buildContext([d('canvas')], home, new Map(), [d('canvas-translations/a'), d('canvas-translations-int-12')]);
  assert.equal(placeFor(`p:${d('canvas-translations-int-12')}`, seen), 'repo:canvas-translations');
  assert.equal(placeFor(`p:${d('canvas-translations')}`, seen), 'repo:canvas-translations');
});
test('a folder name that encodes a path is no repo', () => {
  assert.equal(placeFor(`p:${d('acme/-Users-sam-Documents-shop')}`, ctx), null);
  assert.equal(placeFor(`p:${home}/-Users-sam-Documents-shop\n${d('acme/shop')}`, ctx), 'repo:shop');
});
test('the tools of the app itself are nowhere, and a connector has one room under both of its names', () => {
  assert.equal(toolRef('mcp__t3-code__preview_open', {}, d('solo')), null);
  assert.equal(placeFor(toolRef('mcp__claude_ai_Linear__list_issues', {}, ''), ctx), 'service:linear');
  assert.equal(placeInfo('service:claude-artifacts', ctx).name, 'Claude Artifacts');
});
