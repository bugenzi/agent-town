import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { t, STRINGS } from '../../web/strings.js';

test('fills variables', () => {
  assert.equal(t('indexing.progress', { done: 3, total: 9 }), 'Reading your history: 3 of 9 sessions');
});

test('throws on a missing key or variable', () => {
  assert.throws(() => t('nope.nothing'), /nope\.nothing/);
  assert.throws(() => t('indexing.progress', { done: 1 }), /total/);
});

test('every key used in UI code exists', () => {
  const web = new URL('../../web/', import.meta.url);
  const files = ['main.js', ...readdirSync(new URL('ui/', web)).map(f => `ui/${f}`)];
  const used = files.flatMap(f => [...readFileSync(new URL(f, web), 'utf8').matchAll(/\bt\(\s*'([^']+)'/g)].map(m => m[1]));
  assert.ok(used.length > 30);
  assert.deepEqual([...new Set(used.filter(k => !Object.hasOwn(STRINGS, k)))], []);
});
