import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../../web/', import.meta.url));
const read = path => readFileSync(join(web, path), 'utf8');
const IMPORT = /^(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|^import\s*['"]([^'"]+)['"]/gm;

function loadedBy(page) {
  const html = read(page);
  const queue = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => normalize(m[1]));
  const seen = new Set(queue);
  for (const path of queue) {
    for (const [, from, bare] of read(path).matchAll(IMPORT)) {
      const next = normalize(join(dirname(path), from ?? bare));
      if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  const styles = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g)].map(m => normalize(m[1]));
  return { scripts: seen, styles: new Set(styles) };
}

const files = end => readdirSync(web, { recursive: true }).filter(f => f.endsWith(end));

test('the app loads every UI and world module, and every style sheet', () => {
  const { scripts, styles } = loadedBy('index.html');
  assert.deepEqual(files('.js').filter(f => /^(ui|world)\//.test(f) && !scripts.has(f)), []);
  assert.deepEqual(files('.css').filter(f => !styles.has(f)), []);
});

test('no module is left out of both pages', () => {
  const used = new Set([...loadedBy('index.html').scripts, ...loadedBy('art-preview.html').scripts]);
  assert.deepEqual(files('.js').filter(f => !used.has(f)), []);
});
