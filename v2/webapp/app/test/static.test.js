import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, dirname, resolve } from 'node:path';
import { cacheName } from '../tools/stamp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [relative(root, p).replace(/\\/g, '/')];
});
const all = walk(root);
const read = (f) => readFileSync(join(root, f), 'utf8');
const shipped = all.filter((f) => !/^(test|tools)\//.test(f) && !['README.md', 'PLAN.md', 'package.json', 'sw.js'].includes(f));
const texts = all.filter((f) => /\.(js|mjs|json|html|css|md|txt|webmanifest)$/.test(f) && f !== 'PLAN.md');

test('the service worker list equals the shipped files', () => {
  const listed = [...read('sw.js').split('const FILES = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(listed.slice().sort(), shipped.slice().sort());
});

test('relative imports resolve', () => {
  for (const f of all.filter((x) => /\.(js|mjs)$/.test(x))) {
    for (const m of read(f).matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+'(\.[^']+)'/gm)) {
      assert.ok(existsSync(resolve(root, dirname(f), m[1])), `${f} imports ${m[1]}`);
    }
  }
});

test('shipped code imports no test, contract or package module', () => {
  for (const f of all.filter((x) => x.startsWith('src/'))) {
    for (const m of read(f).matchAll(/from\s+'([^']+)'/g)) {
      assert.ok(m[1].startsWith('.') && !m[1].includes('contract'), `${f} imports ${m[1]}`);
    }
  }
});

test('no CR, em dash or en dash', () => {
  const bad = texts.filter((f) => /[\r\u2013\u2014]/.test(read(f)));
  assert.deepEqual(bad, []);
});

test('no external URL is loaded', () => {
  for (const f of shipped.filter((x) => /\.(js|html|css|webmanifest)$/.test(x))) {
    assert.ok(!/(src|href)\s*=\s*["']https?:|url\(\s*["']?https?:|from\s+["']https?:|fetch\(\s*["']https?:/.test(read(f)), f);
  }
});

test('every path is relative, so the app works under a subfolder such as /turnkeep/', () => {
  for (const f of [...shipped.filter((x) => /\.(js|html|css|webmanifest)$/.test(x)), 'sw.js']) {
    assert.doesNotMatch(read(f), /(src|href)\s*=\s*["']\/|url\(\s*["']?\/|(from|fetch\(|register\()\s*["']\/|"(src|start_url|scope)":\s*"\//, f);
  }
});

test('the service worker cache name matches the files (run: node tools/stamp.mjs)', () => {
  assert.match(read('sw.js'), new RegExp(`const CACHE = '${cacheName()}';`));
});

test('the service worker serves one version: no network refresh into a live cache', () => {
  assert.doesNotMatch(read('sw.js'), /cache\.put|skipWaiting|clients\.claim/);
});

test('the SRD attribution is the fixed statement', () => {
  assert.ok(read('src/ui/about.js').includes('This work includes material taken from the System Reference Document 5.1 (\\u201cSRD 5.1\\u201d) by Wizards of the Coast LLC and available at '));
});
