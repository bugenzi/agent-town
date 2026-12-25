// Syntax check for every source file plus the project rules a parser cannot see.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RULES = [
  [/\bdebugger\b/, 'debugger statement'],
  [/\.innerHTML\s*[+=]/, 'innerHTML write: build DOM nodes with textContent'],
  [/\beval\(|new Function\(/, 'dynamic code'],
  [/https?:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org)/, 'external URL: the app must work offline'],
];
const files = ['server', 'web', 'test', 'scripts'].flatMap(dir =>
  readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')).map(f => join(dir, f)));
let bad = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (e) {
    bad++;
    console.error(`${file}: ${String(e.stderr).split('\n').slice(0, 5).join('\n')}`);
  }
  if (file.startsWith('test') || file.startsWith('scripts')) continue;
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const [re, why] of RULES) if (re.test(line)) { bad++; console.error(`${file}:${i + 1} ${why}`); }
  });
}
console.log(`${files.length} files checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
