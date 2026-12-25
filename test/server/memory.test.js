import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readMemory, readMemoryItem, projectName } from '../../server/memory.js';

const root = mkdtempSync(join(tmpdir(), 'town-mem-'));
const dir = join(root, '-Users-sam-Documents-shop', 'memory');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'MEMORY.md'), '- [index](a.md)');
writeFileSync(join(dir, 'a.md'), '---\nname: cart-rules\ndescription: "How the cart works, ask jo@example.org"\nmetadata:\n  node_type: memory\n  type: project\n---\n\nSee [[deploy-steps]] and [[deploy-steps]]. password=hunter2hunter2\n');
writeFileSync(join(dir, 'b.md'), 'no frontmatter here');

test('project names drop the home prefix and Documents', () => {
  assert.equal(projectName('-Users-sam-Documents-shop', '/Users/sam'), 'shop');
  assert.equal(projectName('-Users-sam', '/Users/sam'), '~');
});
test('lists notes with frontmatter and links, without the index file', async () => {
  const { projects } = await readMemory(root, '/Users/sam');
  assert.equal(projects.length, 1);
  assert.equal(projects[0].name, 'shop');
  assert.deepEqual(projects[0].items.map(i => i.name), ['b', 'cart-rules']);
  const item = projects[0].items[1];
  assert.equal(item.type, 'project');
  assert.equal(item.description, 'How the cart works, ask [redacted]');
  assert.deepEqual(item.links, ['deploy-steps']);
  assert.ok(item.words > 3 && item.modified > 0);
});
test('serves a note by its listed id only, redacted', async () => {
  const { projects } = await readMemory(root, '/Users/sam');
  const item = await readMemoryItem(root, projects[0].items[1].id);
  assert.ok(item.text.includes('[[deploy-steps]]') && !item.text.includes('hunter2'));
  for (const id of ['../../etc/passwd', '..~a.md', '-Users-sam-Documents-shop~MEMORY.md', '-Users-sam-Documents-shop~../a.md', 'x~y.md', '']) {
    assert.equal(await readMemoryItem(root, id), null, id);
  }
});

test('two folders of the same project share one shelf', async () => {
  const twice = mkdtempSync(join(tmpdir(), 'town-mem-'));
  for (const [folder, file] of [['-Users-sam-shop', 'b.md'], ['-Users-sam-Documents-shop', 'a.md']]) {
    mkdirSync(join(twice, folder, 'memory'), { recursive: true });
    writeFileSync(join(twice, folder, 'memory', file), 'a note');
  }
  const { projects } = await readMemory(twice, '/Users/sam');
  assert.deepEqual(projects.map(p => [p.name, p.items.map(i => i.name)]), [['shop', ['a', 'b']]]);
  for (const item of projects[0].items) assert.equal((await readMemoryItem(twice, item.id)).text, 'a note');
});
